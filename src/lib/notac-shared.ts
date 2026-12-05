import type { PlotNotam } from "./notams";

const PORTUGUESE_FIRS = new Set(["LPPC", "LPPO"]);

type NotacReading = {
  short?: unknown;
  long?: unknown;
};

export type NotacResult = {
  id?: unknown;
  number?: unknown;
  status?: unknown;
  location_code?: unknown;
  affected_fir?: unknown;
  q_code?: unknown;
  effective_start?: unknown;
  effective_end?: unknown;
  schedule?: unknown;
  lower_limit?: unknown;
  upper_limit?: unknown;
  minimum_fl?: unknown;
  maximum_fl?: unknown;
  text?: unknown;
  readings?: unknown;
  category?: unknown;
  geography?: unknown;
};

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function finiteNumber(value: unknown) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function normalizeNotam(row: NotacResult): PlotNotam | null {
  const geography =
    row.geography && typeof row.geography === "object"
      ? (row.geography as Record<string, unknown>)
      : null;
  const latitude = finiteNumber(geography?.latitude);
  const longitude = finiteNumber(geography?.longitude);
  if (latitude === null || longitude === null) return null;

  const category =
    row.category && typeof row.category === "object"
      ? (row.category as Record<string, unknown>)
      : null;
  const readings = Array.isArray(row.readings)
    ? (row.readings as NotacReading[])
    : [];
  const firstReading = readings[0];

  return {
    id: text(row.id) || `${text(row.number)}-${latitude}-${longitude}`,
    number: text(row.number) || "NOTAM",
    status: text(row.status) || "active",
    locationCode: text(row.location_code),
    affectedFir: text(row.affected_fir),
    qCode: text(row.q_code),
    category: text(category?.label) || text(category?.code) || "NOTAM",
    text: text(row.text),
    shortReading: text(firstReading?.short) || text(firstReading?.long),
    effectiveStart: text(row.effective_start) || null,
    effectiveEnd: text(row.effective_end) || null,
    schedule: text(row.schedule),
    latitude,
    longitude,
    radiusNm: Math.max(0, finiteNumber(geography?.radius_nm) ?? 0),
    lowerLimit: text(row.lower_limit),
    upperLimit: text(row.upper_limit),
    minimumFl: text(row.minimum_fl),
    maximumFl: text(row.maximum_fl),
  };
}

export function validityWindow(now = new Date(), daysAhead = 8) {
  const utcDayStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );

  const from = new Date(utcDayStart);
  from.setUTCDate(from.getUTCDate() - 1);

  const to = new Date(utcDayStart);
  to.setUTCDate(to.getUTCDate() + daysAhead);

  return {
    validFrom: from.toISOString(),
    validTo: to.toISOString(),
  };
}

export function belongsToPortugal(notice: PlotNotam) {
  const location = notice.locationCode.toUpperCase();
  const fir = notice.affectedFir.toUpperCase();

  return location.startsWith("LP") || PORTUGUESE_FIRS.has(fir);
}

