import { timingSafeEqual } from "node:crypto";
import type { NotamApiResponse } from "./notams";
import { belongsToPortugal, normalizeNotam, validityWindow } from "./notac-shared";
import { buildSnapshot, createMeteredClient, isFresh, MAX_AGE_MS, NAV_BRIEFING_URL, withinWindow, type Snapshot } from "./notac-delta";

type Mode = "legacy" | "fixture" | "delta" | "disabled";

function mode(): Mode {
  const value = process.env.NOTAM_SYNC_MODE?.trim();
  if (process.env.VERCEL_ENV === "preview" && value !== "delta") return "fixture";
  if (value === "delta") {
    if (process.env.VERCEL_ENV === "preview" && process.env.NOTAM_DELTA_ISOLATED_PREVIEW !== "1") {
      return "fixture";
    }
    return "delta";
  }
  if (value === "fixture") return process.env.VERCEL_ENV === "production" ? "disabled" : "fixture";
  return value ? "disabled" : "legacy";
}

async function storage(path: string, body?: object): Promise<unknown> {
  const rawUrl = process.env.NOTAM_DELTA_SUPABASE_URL?.trim();
  const key = process.env.NOTAM_DELTA_SUPABASE_SERVICE_KEY?.trim();
  const url = rawUrl ? new URL(rawUrl) : null;
  if (!url || url.protocol !== "https:" || !url.hostname.endsWith(".supabase.co") ||
      url.username || url.password || !key) throw new Error("Delta storage not configured");
  const res = await fetch(new URL("/rest/v1/" + path, url.origin), {
    method: body ? "POST" : "GET",
    headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw new Error("Delta storage HTTP " + res.status);
  return res.json();
}

const FALLBACK = "NOTAM data unavailable or out of date. Use the official NAV Portugal briefing.";
const empty = (message: string): NotamApiResponse => ({
  configured: false, provider: "NOTAC", notices: [], total: 0, plotted: 0,
  truncated: false, fetchedAt: "", message, officialBriefingUrl: NAV_BRIEFING_URL,
});

export async function readDeltaMap(): Promise<{ body: NotamApiResponse; status: number } | null> {
  const kind = mode();
  if (kind === "legacy") return null;
  if (kind === "disabled") return { body: empty(FALLBACK), status: 200 };

  const now = new Date();
  const window = validityWindow(now);
  try {
    let snapshot: Snapshot | null;
    if (kind === "fixture") {
      const fixtureTime = now.toISOString();
      snapshot = {
        records: [["preview-demo-lpcb", { version: 1, notice: {
          id: "preview-demo-lpcb", number: "DEMO — NOT FOR FLIGHT", status: "active",
          location_code: "LPCB", affected_fir: "LPPC", effective_start: window.validFrom,
          effective_end: window.validTo, text: "Synthetic preview example. Not a real NOTAM.",
          geography: { latitude: 39.8438, longitude: -7.4411, radius_nm: 2 },
        } }]],
        cursors: ["fixture", "fixture"], fetchedAt: fixtureTime,
        seededAt: fixtureTime, coverageUntil: window.validTo,
      };
    } else {
      const rows = await storage("notac_delta_state?singleton=eq.true&select=snapshot") as { snapshot: Snapshot | null }[];
      snapshot = rows[0]?.snapshot ?? null;
    }
    if (!snapshot || !isFresh(snapshot, now)) return { body: empty(FALLBACK), status: 200 };
    const notices = snapshot.records.flatMap(([, value]) => {
      if (!value.notice || !withinWindow(value.notice, window.validFrom, window.validTo)) return [];
      const notice = normalizeNotam(value.notice);
      return notice && belongsToPortugal(notice) ? [notice] : [];
    });
    return { status: 200, body: {
      configured: true,
      provider: kind === "fixture" ? "Synthetic preview" : "NOTAC",
      notices, total: notices.length, plotted: notices.length, truncated: false,
      fetchedAt: snapshot.fetchedAt,
      sourceSynchronizedAt: kind === "delta" ? snapshot.fetchedAt : undefined,
      sourceExpiresAt: kind === "delta"
        ? new Date(Date.parse(snapshot.fetchedAt) + MAX_AGE_MS).toISOString()
        : undefined,
      officialBriefingUrl: NAV_BRIEFING_URL,
      message: kind === "fixture" ? "Preview with synthetic data only. Do not use for flight." : undefined,
    } };
  } catch {
    return { body: empty(FALLBACK), status: 200 };
  }
}

function authorized(candidate: string | null, secret: string) {
  const a = Buffer.from(candidate ?? "");
  const b = Buffer.from("Bearer " + secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function runDeltaSync(request: Request) {
  if (mode() !== "delta") return Response.json({ error: "Sync disabled" }, { status: 404 });
  const secret = process.env.NOTAM_DELTA_SYNC_SECRET?.trim();
  const token = process.env.NOTAM_DELTA_NOTAC_TOKEN?.trim();
  if (!secret || !authorized(request.headers.get("authorization"), secret)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!token) return Response.json({ error: "Sync not configured" }, { status: 503 });

  const leaseId = crypto.randomUUID();
  let allowance = 0;
  let spent = 0;
  try {
    const lease = await storage("rpc/notac_delta_acquire", { p_id: leaseId }) as {
      reason?: string; allowance?: number; snapshot?: Snapshot | null;
    };
    if (!lease.allowance) return Response.json({ skipped: lease.reason ?? "unavailable" });
    allowance = lease.allowance;
    const client = createMeteredClient(token, allowance);
    let next: Snapshot;
    try {
      next = await buildSnapshot({
        previous: lease.snapshot ?? null, now: new Date(), getPage: client.getPage,
      });
    } finally {
      spent = client.spent();
    }
    const committed = await storage("rpc/notac_delta_finish", {
      p_id: leaseId, p_snapshot: next, p_allowance: allowance, p_spent: spent,
    });
    if (committed !== true) throw new Error("NOTAM sync lease expired");
    return Response.json({ syncedAt: next.fetchedAt, chargedCredits: spent });
  } catch (error) {
    // All reads retry from the prior committed cursor. Preserve the old snapshot,
    // but account for requests already made; no provider credentials/body logged.
    if (allowance) await storage("rpc/notac_delta_finish", {
      p_id: leaseId, p_snapshot: null, p_allowance: allowance, p_spent: spent,
    }).catch(() => undefined);
    console.warn("NOTAM delta synchronization did not commit", error instanceof Error ? error.message : "unknown failure");
    return Response.json({ error: "NOTAM snapshot did not update" }, { status: 502 });
  }
}
