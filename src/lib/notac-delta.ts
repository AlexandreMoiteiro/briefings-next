import type { NotacResult } from "./notac-shared";
import { validityWindow } from "./notac-shared";

export const NAV_BRIEFING_URL = "https://fplbriefing.nav.pt/login";
export const MAX_AGE_MS = 26 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;
const FILTERS: ReadonlyArray<Record<string, string>> = [{ country_code: "PT" }, { fir: "LPPC,LPPO" }];
const ORIGIN = "https://notac.aero";
const PREFIX = "/api/v1/notam/";
const MAX_PAGES = 30;
const ACCOUNT_RESERVE = 40;

type FeedRow = NotacResult & { record_updated_at?: unknown; record_archived_at?: unknown };
type RecordState = { version: number; notice: FeedRow | null };
export type Snapshot = {
  records: Array<[string, RecordState]>;
  cursors: [string, string];
  fetchedAt: string;
  seededAt: string;
  coverageUntil: string;
};

function stamp(value: unknown): number | undefined {
  if (typeof value !== "string") return undefined;
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : undefined;
}

export function withdrawn(row: FeedRow) {
  return Boolean(row.record_archived_at) ||
    (typeof row.status === "string" && row.status.toLowerCase() === "cancelled");
}

export function withinWindow(row: NotacResult, lower: string, upper: string) {
  const start = stamp(row.effective_start);
  const end = stamp(row.effective_end);
  return !((start !== undefined && start > Date.parse(upper)) ||
    (end !== undefined && end < Date.parse(lower)));
}

export function isFresh(snapshot: Snapshot, now: Date) {
  const fetched = Date.parse(snapshot.fetchedAt);
  return Number.isFinite(fetched) && fetched <= now.getTime() + 60_000 &&
    now.getTime() - fetched <= MAX_AGE_MS &&
    Date.parse(snapshot.coverageUntil) >= Date.parse(validityWindow(now).validTo);
}

function merge(records: Map<string, RecordState>, rows: FeedRow[], delta: boolean) {
  for (const row of rows) {
    if (!row || typeof row.id !== "string" || !row.id) throw new Error("Missing NOTAC record ID");
    const isGone = withdrawn(row);
    const versionTime = stamp(row.record_updated_at);
    if (delta && versionTime === undefined) throw new Error("Missing NOTAC change timestamp");
    const version = Math.max(versionTime ?? 0, stamp(row.record_archived_at) ?? 0);
    const old = records.get(row.id);
    if (old && (old.version > version || (old.version === version && old.notice === null))) continue;
    records.set(row.id, { version, notice: isGone ? null : row });
  }
}

function providerUrl(path: string, params: URLSearchParams) {
  return new URL(path + "?" + params, ORIGIN);
}

function readNext(value: unknown, path: string) {
  if (value === null) return null;
  if (typeof value !== "string" || !value) throw new Error("Invalid NOTAC pagination field");
  const url = new URL(value, ORIGIN);
  if (url.origin !== ORIGIN || url.pathname !== path || url.username || url.password) {
    throw new Error("Unexpected NOTAC pagination URL");
  }
  return url;
}

export async function buildSnapshot({
  previous, now, getPage,
}: {
  previous: Snapshot | null;
  now: Date;
  getPage: (url: URL, cost: number) => Promise<Record<string, unknown>>;
}): Promise<Snapshot> {
  const reseed = !previous || now.getTime() - Date.parse(previous.seededAt) >= 7 * DAY_MS ||
    Date.parse(previous.coverageUntil) < Date.parse(validityWindow(now).validTo);
  const records = new Map(reseed ? [] : previous.records);
  const seededAt = reseed ? now.toISOString() : previous.seededAt;
  // Wider bootstrap horizon keeps already-published future notices when the
  // public map's window advances, even if NOTAC emits no new change for them.
  const window = validityWindow(now, 17);
  const coverageUntil = reseed ? window.validTo : previous.coverageUntil;
  const cursors: string[] = [];
  const sourceTimes: number[] = [];

  async function walk(initial: URL, path: string, delta: boolean) {
    let url: URL | null = initial;
    const visited = new Set<string>();
    for (let n = 0; url && n < MAX_PAGES; n += 1) {
      if (visited.has(url.href)) throw new Error("NOTAC pagination loop");
      visited.add(url.href);
      const page = await getPage(url, delta ? 3 : 2);
      if (!Array.isArray(page.results)) throw new Error("Invalid NOTAC results");
      merge(records, page.results as FeedRow[], delta);
      url = readNext(page.next, path);
      if (!url && delta) {
        const source = stamp(page.as_of);
        if (typeof page.next_cursor !== "string" || !page.next_cursor || source === undefined) {
          throw new Error("Missing NOTAC delta checkpoint");
        }
        cursors.push(page.next_cursor);
        sourceTimes.push(source);
      }
    }
    if (url) throw new Error("NOTAC page cap reached");
  }

  if (reseed) {
    for (const filter of FILTERS) {
      const params = new URLSearchParams({
        ...filter, status: "any", sort: "location",
        valid_from: window.validFrom, valid_to: window.validTo,
      });
      await walk(providerUrl(PREFIX, params), PREFIX, false);
    }
  }

  const deltaPath = PREFIX + "delta/";
  for (let i = 0; i < FILTERS.length; i += 1) {
    // Replay from before the search to cover changes concurrent with bootstrap.
    const params = new URLSearchParams({ ...FILTERS[i], ...(reseed
      ? { since: new Date(now.getTime() - 60_000).toISOString() }
      : { cursor: previous.cursors[i] ?? "" }) });
    await walk(providerUrl(deltaPath, params), deltaPath, true);
  }
  if (cursors.length !== 2 || records.size > 9000) throw new Error("Incomplete NOTAC snapshot");
  const fetchedAt = new Date(Math.min(...sourceTimes)).toISOString();
  const next = { records: [...records], cursors: [cursors[0], cursors[1]] as [string, string],
    fetchedAt, seededAt, coverageUntil };
  if (!isFresh(next, now) || (previous && Date.parse(fetchedAt) < Date.parse(previous.fetchedAt))) {
    throw new Error("NOTAC source time is stale or moved backwards");
  }
  return next;
}

export function createMeteredClient(token: string, reservation = 100, transport = fetch) {
  let spent = 0;
  let remaining: number | undefined;
  const signal = AbortSignal.timeout(48_000);
  return {
    spent: () => spent,
    getPage: async (url: URL, cost: number): Promise<Record<string, unknown>> => {
      if (spent + cost > reservation ||
          (remaining !== undefined && remaining - cost < ACCOUNT_RESERVE)) {
        throw new Error("NOTAC credit guard stopped synchronization");
      }
      spent += cost; // Charge a conservative estimate even on failed calls.
      const res = await transport(url, {
        headers: { Authorization: "Bearer " + token, Accept: "application/json" },
        cache: "no-store", redirect: "error", signal,
      });
      if (!res.ok) throw new Error("NOTAC returned HTTP " + res.status);
      const balanceHeader = res.headers.get("X-Credits-Remaining");
      const costHeader = res.headers.get("X-Credits-Cost");
      if (balanceHeader === null || costHeader === null ||
          !/^\d+$/.test(balanceHeader) || !/^\d+$/.test(costHeader)) {
        throw new Error("Missing NOTAC billing headers");
      }
      spent += Math.max(0, Number(costHeader) - cost);
      remaining = Number(balanceHeader);
      return await res.json() as Record<string, unknown>;
    },
  };
}
