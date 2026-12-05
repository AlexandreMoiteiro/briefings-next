import { NextResponse } from "next/server";
import type { NotamApiResponse, PlotNotam } from "@/lib/notams";
import { belongsToPortugal, normalizeNotam, validityWindow, type NotacResult } from "@/lib/notac-shared";
import { readDeltaMap } from "@/lib/notac-delta-workflow";

type NotacPage = { next?: unknown; results?: unknown };

const DEFAULT_BASE_URL = "https://notac.aero/api/v1";
const MAX_PAGES_PER_FEED = 30;
const NOTAM_CACHE_SECONDS = 60 * 60 * 12;
function feedQuery(
  filter: { countryCode?: string; fir?: string },
  validFrom: string,
  validTo: string
) {
  const params = new URLSearchParams({
    status: "any",
    sort: "location",
    valid_from: validFrom,
    valid_to: validTo,
  });

  if (filter.countryCode) params.set("country_code", filter.countryCode);
  if (filter.fir) params.set("fir", filter.fir);

  return params.toString();
}

async function fetchNotamFeed({
  baseUrl,
  token,
  query,
}: {
  baseUrl: string;
  token: string;
  query: string;
}) {
  let nextUrl: string | null = `${baseUrl}/notam/?${query}`;
  const notices: PlotNotam[] = [];
  let page = 0;
  let truncated = false;

  while (nextUrl && page < MAX_PAGES_PER_FEED) {
    const response = await fetch(nextUrl, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
      next: { revalidate: NOTAM_CACHE_SECONDS },
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.warn(
        "NOTAM provider request failed",
        response.status,
        detail.slice(0, 500)
      );
      throw new Error(`provider:${response.status}`);
    }

    const payload = (await response.json()) as NotacPage;
    const results = Array.isArray(payload.results)
      ? (payload.results as NotacResult[])
      : [];

    for (const row of results) {
      const notice = normalizeNotam(row);
      if (notice) notices.push(notice);
    }

    nextUrl =
      typeof payload.next === "string" && payload.next ? payload.next : null;
    page += 1;
  }

  if (nextUrl) truncated = true;

  return { notices, truncated };
}

export async function GET() {
  const snapshot = await readDeltaMap();
  if (snapshot) return NextResponse.json(snapshot.body, {
    status: snapshot.status,
    headers: { "Cache-Control": "no-store" },
  });
  const provider =
    process.env.NOTAM_PROVIDER?.trim().toLowerCase() || "notac";

  if (provider !== "notac") {
    return NextResponse.json(
      { error: `Unsupported NOTAM provider: ${provider}` },
      { status: 500 }
    );
  }

  const token = process.env.NOTAC_API_TOKEN?.trim();
  const baseUrl = (
    process.env.NOTAM_API_BASE_URL?.trim() || DEFAULT_BASE_URL
  ).replace(/\/$/, "");

  if (!token) {
    const response: NotamApiResponse = {
      configured: false,
      provider: "NOTAC",
      notices: [],
      total: 0,
      plotted: 0,
      truncated: false,
      fetchedAt: new Date().toISOString(),
      message: "Live NOTAM source is not configured yet.",
    };

    return NextResponse.json(response, {
      headers: { "Cache-Control": "no-store" },
    });
  }

  try {
    const { validFrom, validTo } = validityWindow();
    const [countryFeed, firFeed] = await Promise.all([
      fetchNotamFeed({
        baseUrl,
        token,
        query: feedQuery({ countryCode: "PT" }, validFrom, validTo),
      }),
      fetchNotamFeed({
        baseUrl,
        token,
        query: feedQuery({ fir: "LPPC,LPPO" }, validFrom, validTo),
      }),
    ]);

    const combined = [...countryFeed.notices, ...firFeed.notices]
      .filter(belongsToPortugal)
      .filter((notice) => notice.status.toLowerCase() !== "cancelled");

    const unique = Array.from(
      new Map(combined.map((notice) => [notice.id, notice])).values()
    );

    const response: NotamApiResponse = {
      configured: true,
      provider: "NOTAC",
      notices: unique,
      total: unique.length,
      plotted: unique.length,
      truncated: countryFeed.truncated || firFeed.truncated,
      fetchedAt: new Date().toISOString(),
    };

    return NextResponse.json(response, {
      headers: {
        "Cache-Control":
          "public, s-maxage=43200, stale-while-revalidate=3600",
      },
    });
  } catch (error) {
    console.error("NOTAM API failed", error);
    const providerStatus =
      error instanceof Error && error.message.startsWith("provider:")
        ? Number(error.message.split(":")[1])
        : undefined;

    return NextResponse.json(
      {
        error: "Could not load live NOTAMs.",
        ...(providerStatus ? { providerStatus } : {}),
      },
      { status: 502 }
    );
  }
}
