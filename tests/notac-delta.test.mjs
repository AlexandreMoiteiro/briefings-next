// Run with Node 24+: node --test tests/notac-delta.test.mjs
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { stripTypeScriptTypes } from "node:module";

const shared = await readFile(new URL("../src/lib/notac-shared.ts", import.meta.url), "utf8");
const delta = await readFile(new URL("../src/lib/notac-delta.ts", import.meta.url), "utf8");
const data = (source) => "data:text/javascript;base64," + Buffer.from(stripTypeScriptTypes(source)).toString("base64");
const { buildSnapshot, createMeteredClient, isFresh, withinWindow } =
  await import(data(delta.replaceAll('"./notac-shared"', '"' + data(shared) + '"')));

const now = new Date("2026-12-05T06:00:00Z");
const as_of = now.toISOString();
const active = {
  id: "shared", status: "active", location_code: "LPCB", affected_fir: "LPPC",
  effective_start: "2026-12-12T10:00:00Z", effective_end: "2026-12-14T11:00:00Z",
  record_updated_at: "2026-12-04T06:00:00Z",
};

async function bootstrap() {
  const calls = [];
  const snapshot = await buildSnapshot({ previous: null, now, getPage: async (url, cost) => {
    calls.push({ url, cost });
    if (cost === 2) return { next: null, results: [active] };
    return { next: null, next_cursor: calls.length === 3 ? "PT-1" : "FIR-1", as_of, results: [] };
  } });
  return { calls, snapshot };
}

test("bootstraps both filters with future coverage and de-duplicates", async () => {
  const { calls, snapshot } = await bootstrap();
  assert.equal(calls.length, 4);
  assert.equal(calls[0].url.searchParams.get("country_code"), "PT");
  assert.equal(calls[1].url.searchParams.get("fir"), "LPPC,LPPO");
  assert.equal(calls[0].url.searchParams.get("valid_to"), "2026-12-22T00:00:00.000Z");
  assert.equal(calls[2].url.searchParams.get("since"), "2026-12-05T05:59:00.000Z");
  assert.deepEqual(snapshot.cursors, ["PT-1", "FIR-1"]);
  assert.deepEqual(snapshot.records.map(([id]) => id), ["shared"]);
  assert.equal(withinWindow(active, "2026-12-04T00:00:00Z", "2026-12-13T00:00:00Z"), true);
  assert.equal(withinWindow(active, "2026-12-04T00:00:00Z", "2026-12-09T00:00:00Z"), false);
});

test("replays idempotently and drops a withdrawn overlapping notice", async () => {
  const { snapshot } = await bootstrap();
  const changedAt = new Date("2026-12-05T17:59:00Z").toISOString();
  const nextNow = new Date("2026-12-05T18:00:00Z");
  const results = [
    { id: "shared", status: "cancelled", record_updated_at: changedAt, record_archived_at: changedAt },
    { ...active, record_updated_at: changedAt },
  ];
  const changed = await buildSnapshot({ previous: snapshot, now: nextNow, getPage: async (url) => ({
    next: null, next_cursor: url.searchParams.get("cursor") + "-v2",
    as_of: nextNow.toISOString(),
    results: [results[url.searchParams.has("country_code") ? 0 : 1]],
  }) });
  assert.equal(changed.records[0][1].notice, null);
  assert.deepEqual(changed.cursors, ["PT-1-v2", "FIR-1-v2"]);
  assert.equal(snapshot.records[0][1].notice.id, "shared");
  assert.equal(isFresh(changed, new Date("2026-12-06T21:00:00Z")), false);
});

test("a failed page does not alter prior cursors or accept redirects", async () => {
  const { snapshot } = await bootstrap();
  await assert.rejects(buildSnapshot({ previous: snapshot, now, getPage: async () => ({
    next: "https://example.com/api/v1/notam/delta/", results: [],
  }) }), /Unexpected NOTAC/);
  assert.deepEqual(snapshot.cursors, ["PT-1", "FIR-1"]);
  await assert.rejects(buildSnapshot({ previous: snapshot, now, getPage: async () => ({
    next: null, results: [],
  }) }), /Missing NOTAC delta checkpoint/);
});

test("credit guard stops before another request when the shared account is near its floor", async () => {
  let count = 0;
  const client = createMeteredClient("mock-token", 100, async () => {
    count++;
    return Response.json({}, { headers: { "X-Credits-Cost": "3", "X-Credits-Remaining": "41" } });
  });
  const url = new URL("https://notac.aero/api/v1/notam/delta/");
  await client.getPage(url, 3);
  await assert.rejects(client.getPage(url, 3), /credit guard/);
  assert.equal(count, 1);
  assert.equal(client.spent(), 3);
});
