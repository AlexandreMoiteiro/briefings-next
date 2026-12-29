"use client";
import { useState } from "react";
import { fleet, type Diamond } from "@/lib/diamond";
import {
  defaults,
  limits,
  plan,
  runway,
  type Inputs,
} from "@/lib/performance/diamond";
import {
  evaluatePerformanceLeg,
  type PerformanceLegInput,
} from "@/lib/performance/aerodrome-performance";
import { PERFORMANCE_ICAOS } from "@/lib/performance/aerodromes";
import { fetchOpenMeteoForLeg } from "@/lib/performance/open-meteo";
import { PerformanceUsageTracker } from "./performance-usage-tracker";

const box =
  "rounded-2xl border border-zinc-200 bg-white p-5 space-y-4 shadow-sm";
const grid = "grid grid-cols-2 gap-3 md:grid-cols-4";
const control =
  "block mt-1 rounded-lg border border-zinc-300 w-full p-2 text-base text-zinc-950 font-semibold bg-white";
const button =
  "rounded-xl bg-orange-600 px-4 py-3 text-white font-semibold disabled:opacity-40";
const roles = ["Departure", "Arrival", "Alternate", "Alternate 2"] as const;
const labels = [
  "Start & taxi",
  "Climb",
  "Enroute",
  "Descent",
  "Trip",
  "Contingency 5%",
  "Alternate",
  "Reserve 45 min",
  "Required ramp",
  "Extra",
  "Total ramp",
];
const fmt = (v: number, n = 1) => (Number.isFinite(v) ? v.toFixed(n) : "—");

function numberField(
  label: string,
  value: number,
  set: (n: number) => void,
  min = 0,
  max?: number,
) {
  return (
    <label className="text-sm text-zinc-600">
      <span>{label}</span>
      <input
        className={control}
        type="number"
        step="any"
        min={min}
        max={max}
        value={Number.isFinite(value) ? value : ""}
        onChange={(e) => set(e.target.valueAsNumber)}
      />
    </label>
  );
}

export function DiamondClient({ model: m }: { model: Diamond }) {
  const twin = m === "DA42",
    f = fleet[m],
    regs = Object.keys(f.aircraft);
  const [reg, select] = useState(regs[0]),
    [x, set] = useState(() => defaults(m, regs[0]));
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [legs, update] = useState(() =>
    roles.map((role, i) => ({
      role,
      icao: ["LPSO", "LPSO", "LPEV", "LPCB"][i],
      forecastHourUtc: 9 + i,
      tempC: 15,
      windKt: 0,
      windFrom: 0,
      qnhHpa: 1013,
      rwy: "",
    })),
  );
  const [busy, wait] = useState(false),
    [message, notify] = useState(""),
    [verified, verify] = useState(false);
  const [autoRamp, setAutoRamp] = useState(true);
  const manual = plan(m, x);
  const required = Math.ceil(manual.fuel[8] * 10) / 10;
  const inputs = autoRamp ? { ...x, ramp: required } : x;
  const p = autoRamp ? plan(m, inputs) : manual,
    issues = [...p.issues];
  if (legs[2].icao === legs[3].icao)
    issues.push("Choose two distinct alternate airfields.");
  function field(k: keyof Inputs, label: string) {
    return numberField(label, x[k], (v) => set({ ...x, [k]: v }));
  }
  function change(
    i: number,
    patch: Partial<PerformanceLegInput> & { rwy?: string },
  ) {
    notify("Manual inputs · verify weather for this date and time.");
    update((old) =>
      old.map((l, j) =>
        j === i
          ? {
              ...l,
              ...patch,
              role: l.role,
              forecastHourUtc: patch.forecastHourUtc ?? l.forecastHourUtc,
            }
          : l,
      ),
    );
  }
  async function weather() {
    wait(true);
    notify("");
    try {
      const forecasts = await Promise.all(
        legs.map((l) => fetchOpenMeteoForLeg(l, date)),
      );
      update((old) => old.map((l, i) => ({ ...l, ...forecasts[i] })));
      notify(
        forecasts
          .map(
            (w, i) =>
              roles[i] +
              " " +
              (w?.label ?? "unavailable, previous values retained"),
          )
          .join(" · "),
      );
    } catch {
      notify("Forecast unavailable. Check manual values.");
    } finally {
      wait(false);
    }
  }
  const columns: (number | string)[][] = [];
  const cards = legs.map((l, i) => {
    const {
      aerodrome: ad,
      bestRunway,
      pressureAltitudeFt: pa,
    } = evaluatePerformanceLeg(l);
    const r = ad?.runways.find((r) => r.id === l.rwy) ?? bestRunway;
    if (!ad || !r) {
      issues.push("No runway for " + l.icao);
      return null;
    }
    const da = Math.round(pa + 120 * (l.tempC - (15 - 0.00198 * pa)));
    const angle = ((l.windFrom - r.qfu) * Math.PI) / 180,
      head = l.windKt * Math.cos(angle);
    const valid =
      [l.qnhHpa, l.tempC, l.windKt, l.windFrom, l.forecastHourUtc].every(
        Number.isFinite,
      ) &&
      l.qnhHpa >= 900 &&
      l.qnhHpa <= 1100 &&
      l.windFrom >= 0 &&
      l.windFrom <= 360 &&
      l.windKt >= 0 &&
      Number.isInteger(l.forecastHourUtc) &&
      l.forecastHourUtc >= 0 &&
      l.forecastHourUtc <= 23;
    const v =
      p.stages[i + 2].available && valid && r.paved !== false
        ? runway(m, p.stages[i + 2].weight, pa, l.tempC, head, r.slope_pc ?? 0)
        : null;
    if (!p.stages[i + 2].available)
      issues.push(l.role + " requires loading and fuel data.");
    else if (!v)
      issues.push(l.role + " outside supported weather or runway data.");
    else if (i === 0 ? v.to > r.toda : v.ld > r.lda)
      issues.push(l.role + " distance exceeds available runway.");
    if (v)
      columns.push([
        l.icao,
        r.id + " / " + Math.round(r.qfu),
        ad.elev_ft,
        l.qnhHpa,
        l.tempC,
        String(Math.round(l.windFrom)).padStart(3, "0") +
          " / " +
          Math.round(l.windKt),
        Math.round(pa),
        da,
        r.toda,
        v.to,
        r.lda,
        v.ld,
        v.roc,
      ]);
    return (
      <div key={l.role} className="rounded-2xl bg-zinc-50 p-4 space-y-3">
        <h3 className="font-bold">
          {i === 2 ? "Alternate 1" : l.role} · {fmt(p.stages[i + 2].weight)} kg
        </h3>
        <div className="grid grid-cols-2 gap-2">
          <label>
            <span>Airfield</span>
            <select
              className={control}
              value={l.icao}
              onChange={(e) => change(i, { icao: e.target.value, rwy: "" })}
            >
              {PERFORMANCE_ICAOS.map((id) => (
                <option key={id}>{id}</option>
              ))}
            </select>
          </label>
          <label>
            Runway
            <select
              className={control}
              value={l.rwy}
              onChange={(e) => change(i, { rwy: e.target.value })}
            >
              <option value="">Auto {r.id}</option>
              {ad.runways.map((a) => (
                <option key={a.id}>{a.id}</option>
              ))}
            </select>
          </label>
          {numberField(
            "UTC hour",
            l.forecastHourUtc,
            (v) => change(i, { forecastHourUtc: v }),
            0,
            23,
          )}
          {numberField(
            "QNH hPa",
            l.qnhHpa,
            (v) => change(i, { qnhHpa: v }),
            900,
            1100,
          )}
          {numberField(
            "Temperature °C",
            l.tempC,
            (v) => change(i, { tempC: v }),
            -50,
          )}
          {numberField(
            "Wind from °",
            l.windFrom,
            (v) => change(i, { windFrom: v }),
            0,
            360,
          )}
          {numberField("Wind kt", l.windKt, (v) => change(i, { windKt: v }))}
        </div>
        <p>
          RWY {r.id} · PA {fmt(pa, 0)} · DA {fmt(da, 0)} ft
          <br />
          Headwind {fmt(head)} · Crosswind{" "}
          {fmt(Math.abs(l.windKt * Math.sin(angle)))} kt
        </p>
        {v ? (
          <div className="border-t pt-2 tabular-nums">
            TODR / TODA · {v.to} / {r.toda} m<br />
            LDR / LDA · {v.ld} / {r.lda} m<br />· ROC {v.roc} ft/min
          </div>
        ) : (
          <p>
            {p.stages[i + 2].available
              ? "Outside table or missing inputs"
              : "Awaiting loading and fuel data"}
          </p>
        )}
      </div>
    );
  });
  async function download() {
    if (issues.length || !verified || !date || busy) return;
    wait(true);
    try {
      const { sheet } = await import("@/lib/performance/diamond-sheet");
      const res = await fetch("/diamond/" + m.toLowerCase() + ".pdf");
      if (!res.ok) throw Error();
      const bytes = await sheet(
        await res.arrayBuffer(),
        m,
        reg,
        date,
        inputs,
        p,
        columns,
        autoRamp,
      );
      const link = document.createElement("a");
      link.href = URL.createObjectURL(
        new Blob([new Uint8Array(bytes)], { type: "application/pdf" }),
      );
      link.download =
        "Performance-" + m + "-" + reg + "-" + date + "-DRAFT.pdf";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch {
      window.alert("Could not generate the draft PDF.");
    } finally {
      wait(false);
    }
  }
  return (
    <PerformanceUsageTracker aircraft={f.name} registration={reg}>
      <div
        className="space-y-5 text-sm text-zinc-900"
        onChangeCapture={() => verify(false)}
      >
        <div className="rounded-xl bg-amber-50 p-4 text-amber-950">
          <strong>Preview · Not for flight.</strong> Check the current weighing
          report and aircraft configuration. Standard tanks · no auxiliary fuel
          or de-icing · base mass limits.{" "}
          {twin
            ? "PH-TSZ values from the 2020 G-CTSZ weighing report."
            : "Empty values supplied by email."}
        </div>
        <section className={box}>
          <h2 className="text-lg font-bold">Aircraft &amp; loading</h2>
          <div className={grid}>
            <label>
              Registration
              <select
                className={control}
                value={reg}
                onChange={(e) => {
                  select(e.target.value);
                  set(defaults(m, e.target.value));
                  setAutoRamp(true);
                }}
              >
                {regs.map((id) => (
                  <option key={id}>{id}</option>
                ))}
              </select>
            </label>
            <label>
              <span>Flight date</span>
              <input
                type="date"
                className={control}
                value={date}
                disabled={busy}
                onChange={(e) => {
                  setDate(e.target.value);
                  notify("Date changed. Update weather.");
                }}
              />
            </label>
            {field("mass", "Empty mass · kg")}
            {field("arm", "Empty arm · m")}
            {field("front", "Front seats · kg")}
            {field("rear", "Rear seats · kg")}
            {twin && field("nose", "Nose · max 30 kg")}
            {field("bag", twin ? "Cabin · max 30 kg" : "Baggage · max 30 kg")}
            {twin && field("extension", "Extension · max 18 kg")}
          </div>
        </section>
        <section className={box}>
          <h2 className="text-lg font-bold">Fuel planning</h2>
          <p>
            AFM §5.3.2 · Total L/h {twin ? "for both engines" : ""}. Planning
            assumptions at 92% climb, 75% cruise, 50% descent. Taxi, alternate
            and reserve use cruise flow by default. Verify actual density and
            allowances.
          </p>
          <div className={grid}>
            {field("taxi", "Taxi · min")}
            {field("climb", "Climb · min")}
            {field("cruise", "Enroute · min")}
            {field("descent", "Descent · min")}
            {field("taxiFlow", "Taxi · L/h")}
            {field("climbFlow", "Climb · L/h")}
            {field("flow", "Cruise · L/h")}
            {field("descentFlow", "Descent · L/h")}
            {field("alternate", "ALT 1 · min")}
            {field("alternate2", "ALT 2 · min")}
            {field("density", "Density · kg/L")}
            {numberField(
              "Ramp · max " + f.capacity + " L",
              inputs.ramp,
              (v) => {
                setAutoRamp(false);
                set({ ...x, ramp: v });
              },
            )}
          </div>
          <div className="rounded-xl bg-sky-50 px-4 py-3 text-sm text-sky-950">
            <p>
              ALT 1 · {legs[2].icao} · {fmt(p.diversions[0], 2)} L &nbsp; /
              &nbsp; ALT 2 · {legs[3].icao} · {fmt(p.diversions[1], 2)} L
            </p>
            <p>
              The larger diversion burn is included once. Each alternate starts
              at destination landing mass.
            </p>
            {autoRamp ? (
              <strong>
                Estimated ramp fuel · rounded up to 0.1 L. Enter fuel on board
                to replace the estimate.
              </strong>
            ) : (
              <button
                type="button"
                className="mt-1 underline"
                onClick={() => {
                  verify(false);
                  setAutoRamp(true);
                }}
              >
                Use calculated ramp fuel · {fmt(required)} L
              </button>
            )}
          </div>
          <div className="grid gap-x-6 md:grid-cols-2">
            {[0, 6].map((start) => (
              <table key={start} className="w-full tabular-nums">
                <tbody>
                  {p.fuel.slice(start, start + 6).map((v, j) => {
                    const i = start + j;
                    return (
                      <tr
                        key={i}
                        data-standard-fuel-row={
                          i === 8
                            ? "required"
                            : i === 9
                              ? "extra"
                              : i === 10
                                ? "total"
                                : undefined
                        }
                        className="border-b"
                      >
                        <td className="py-2">{labels[i]}</td>
                        <td className="text-right font-bold">{fmt(v, 2)} L</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ))}
          </div>
        </section>
        <Balance model={m} stages={p.stages} estimated={autoRamp} />
        <section className={box}>
          <h2 className="text-lg font-bold">Aerodrome performance</h2>
          <p>
            Dry paved only · Normal take-off, landing flaps LDG, all engines
            operating. No headwind credit. {twin ? "" : "No wheel fairings. "}
            Below {twin ? 1700 : 1100} kg the lowest tabulated mass is used.
            Negative PA uses sea level. Verify wind limits and runway data
            separately.
          </p>
          <fieldset
            disabled={busy}
            className="grid gap-3 md:grid-cols-2 xl:grid-cols-4"
          >
            {cards}
          </fieldset>
          <button
            className={button}
            disabled={busy || !date}
            onClick={() => {
              verify(false);
              void weather();
            }}
          >
            Update weather
          </button>
          <p role="status">{message}</p>
        </section>
        <section className={box}>
          <h2 className="text-lg font-bold">Performance PDF</h2>
          <p>Departure, Arrival, Alternate 1 and Alternate 2 are included.</p>
          {issues.map((s) => (
            <p className="text-red-700" key={s}>
              {s}
            </p>
          ))}
          <label className="block">
            <input
              type="checkbox"
              checked={verified}
              onChange={(e) => verify(e.target.checked)}
            />{" "}
            I checked the loading, configuration and weather for this draft.
          </label>
          <button
            className={button}
            disabled={!verified || busy || !!issues.length || !date}
            onClick={download}
          >
            Export PDF
          </button>
        </section>
      </div>
    </PerformanceUsageTracker>
  );
}

function Balance({
  model: m,
  stages,
  estimated,
}: {
  estimated: boolean;
  model: Diamond;
  stages: ReturnType<typeof plan>["stages"];
}) {
  const f = fleet[m],
    twin = m === "DA42";
  const [selected, select] = useState(2);
  const active = stages[selected].available
    ? selected
    : stages.findIndex((s) => s.available);
  const current = stages[active];
  const rows = stages.filter((s) => s.available);
  const low = Math.min(f.min, ...rows.map((s) => s.weight)),
    high = Math.max(f.tom, ...rows.map((s) => s.weight));
  const step = Math.max(50, Math.ceil((high - low) / 300) * 50);
  const bottom = Math.floor(low / step) * step,
    top = Math.ceil(high / step) * step;
  const left =
    Math.floor(Math.min(twin ? 2.34 : 2.39, ...rows.map((s) => s.cg)) * 100) /
    100;
  const right =
    Math.ceil(Math.max(twin ? 2.49 : 2.54, ...rows.map((s) => s.cg)) * 100) /
    100;
  const X = (cg: number) => 48 + (320 * (cg - left)) / (right - left);
  const Y = (kg: number) => 202 - (174 * (kg - bottom)) / (top - bottom);
  const masses = [f.min, ...(twin ? [1468, 1700] : [1080]), f.tom];
  const polygon = [
    ...masses.map((w) => [X(limits(m, w)[0]), Y(w)]),
    ...masses.reverse().map((w) => [X(limits(m, w)[1]), Y(w)]),
  ].join(" ");
  const ticks = Array.from(
    { length: Math.round((top - bottom) / step) + 1 },
    (_, i) => bottom + i * step,
  );
  const [lo, hi] = current ? limits(m, current.weight) : [0, 0];
  const colors = [
    "#64748b",
    "#7c3aed",
    "#0369a1",
    "#0f766e",
    "#c2410c",
    "#be185d",
  ];
  const ink = (i: number) => (stages[i].ok ? colors[i] : "#be123c");
  const xTicks = Array.from(
    { length: 6 },
    (_, i) => left + ((right - left) * i) / 5,
  );
  return (
    <section className={box}>
      <h2 className="text-lg font-bold">Mass &amp; balance</h2>
      {estimated && (
        <p className="text-sm text-sky-800">
          Estimated using required ramp fuel · verify fuel on board.
        </p>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="min-w-0">
          <div className="grid grid-cols-[1fr_auto_auto] items-center gap-x-3 gap-y-1 tabular-nums text-right text-[13px] sm:text-sm">
            <div className="py-2 pl-2 text-left font-semibold text-zinc-500">
              Phase
            </div>
            <div className="text-xs font-semibold text-zinc-500">
              Mass / limit (kg)
            </div>
            <div className="pr-2 text-xs font-semibold text-zinc-500">
              CG (m)
            </div>
            {stages.map((s, i) => (
              <button
                type="button"
                key={s.name}
                disabled={!s.available}
                aria-pressed={i === active}
                onClick={() => select(i)}
                className={
                  "col-span-3 grid grid-cols-subgrid items-center rounded-lg border py-3 text-right tabular-nums transition-colors focus-visible:outline-sky-600 " +
                  (!s.available
                    ? "border-transparent text-zinc-400"
                    : (i === active
                        ? "border-sky-200 bg-sky-50 "
                        : "border-transparent hover:bg-zinc-50 ") +
                      (s.ok ? "text-zinc-900" : "text-rose-700"))
                }
              >
                <span className="flex items-center gap-2 pl-2 text-left font-semibold">
                  <span
                    aria-hidden
                    className="size-2 shrink-0 rounded-full"
                    style={{ background: s.available ? ink(i) : "#d4d4d8" }}
                  />
                  {s.name}
                </span>
                <span>
                  {s.available ? fmt(s.weight) : "—"}{" "}
                  <span className="text-zinc-500">/ {s.max}</span>
                </span>
                <span className="pr-2 font-semibold">
                  {s.available ? fmt(s.cg, 3) : "—"}
                </span>
              </button>
            ))}
          </div>
          <p className="mt-3 text-xs leading-5 text-zinc-600">
            {rows.length < 6
              ? "Complete loading and add enough ramp fuel to show the remaining phases."
              : "Select a phase to highlight it on the chart."}
          </p>
        </div>
        <div className="min-w-0 rounded-xl border border-zinc-200 p-3">
          <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
            <strong className="text-sm">CG envelope</strong>
            {current && (
              <span className="font-semibold" style={{ color: ink(active) }}>
                {current.name} ·{" "}
                {!current.ok ? "Check limits" : fmt(current.litres) + " L"}
              </span>
            )}
          </div>
          <svg
            role="img"
            aria-label="Mass in kilograms by centre of gravity in metres"
            viewBox="0 0 392 246"
            className="mx-auto block w-full max-w-[500px] text-[13px] sm:text-[11px]"
            fill="#52525b"
          >
            <text x="8" y="13" fontWeight="600">
              Mass (kg)
            </text>
            {ticks.map((w) => (
              <g key={w}>
                <line x1="48" x2="368" y1={Y(w)} y2={Y(w)} stroke="#e4e4e7" />
                <text x="39" y={Y(w) + 4} textAnchor="end">
                  {w}
                </text>
              </g>
            ))}
            {xTicks.map((cg) => (
              <g key={cg}>
                <line x1={X(cg)} x2={X(cg)} y1="28" y2="202" stroke="#e4e4e7" />
                <text x={X(cg)} y="220" textAnchor="middle">
                  {fmt(cg, 2)}
                </text>
              </g>
            ))}
            <text x="208" y="241" textAnchor="middle" fontWeight="600">
              Centre of gravity (m)
            </text>
            <polygon
              points={polygon}
              fill="#bae6fd"
              fillOpacity=".42"
              stroke="#0284c7"
              strokeWidth="1.5"
            />
            {current && (
              <path
                d={`M48 ${Y(current.weight)} H${X(current.cg)} V202`}
                fill="none"
                stroke={ink(active)}
                strokeDasharray="3 3"
              />
            )}
            <polyline
              points={stages
                .slice(0, 4)
                .filter((s) => s.available)
                .map((s) => [X(s.cg), Y(s.weight)])
                .join(" ")}
              stroke="#334155"
              strokeWidth="1.5"
              fill="none"
            />
            {stages
              .slice(4)
              .map((s, i) =>
                s.available && stages[3].available ? (
                  <line
                    key={i}
                    x1={X(stages[3].cg)}
                    y1={Y(stages[3].weight)}
                    x2={X(s.cg)}
                    y2={Y(s.weight)}
                    stroke={ink(i + 4)}
                    strokeDasharray="3 2"
                  />
                ) : null,
              )}
            {stages.map((s, i) => {
              if (!s.available) return null;
              const right = X(s.cg) < 208;
              const labelX = right ? 331 : 85;
              const labelY =
                42 +
                [...rows].sort((a, b) => b.weight - a.weight).indexOf(s) * 29;
              return (
                <g
                  key={s.name}
                  onClick={() => select(i)}
                  className="cursor-pointer"
                >
                  <path
                    d={`M${X(s.cg)} ${Y(s.weight)} L${labelX + (right ? -25 : 25)} ${labelY}`}
                    stroke={ink(i)}
                    opacity={active === i ? 1 : 0.5}
                    fill="none"
                  />
                  <rect
                    x={labelX - 25}
                    y={labelY - 9}
                    width="50"
                    height="18"
                    rx="4"
                    fill={i === active ? ink(i) : "white"}
                    stroke={ink(i)}
                  />
                  <text
                    x={labelX}
                    y={labelY + 3.5}
                    textAnchor="middle"
                    fontWeight="600"
                    fontSize="11"
                    fill={i === active ? "white" : ink(i)}
                  >
                    {["ZFM", "Ramp", "T/O", "LDG", "ALT 1", "ALT 2"][i]}
                  </text>
                </g>
              );
            })}
            {stages.map((s, i) =>
              s.available && i !== active ? (
                <circle
                  key={i}
                  cx={X(s.cg)}
                  cy={Y(s.weight)}
                  r="4"
                  fill={ink(i)}
                  stroke="white"
                >
                  <title>{s.name}</title>
                </circle>
              ) : null,
            )}
            {current && (
              <circle
                cx={X(current.cg)}
                cy={Y(current.weight)}
                r="5.5"
                stroke="white"
                strokeWidth="2"
                fill={ink(active)}
              />
            )}
          </svg>
          <div className="mb-3 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs tabular-nums">
            {[3, 4, 5].map((i) => {
              const s = stages[i];
              return (
                <div key={s.name} className="rounded-lg bg-zinc-50 p-2">
                  <strong style={{ color: s.available ? ink(i) : "#71717a" }}>
                    {i === 3 ? "LDG" : s.name} ·{" "}
                    {s.available ? fmt(s.weight) + " kg" : "—"}
                  </strong>
                  <div className="mt-1 text-zinc-600">
                    {s.available
                      ? fmt(s.litres) + " L remaining"
                      : "Awaiting inputs"}
                  </div>
                </div>
              );
            })}
          </div>
          <div
            aria-live="polite"
            className="border-t border-zinc-100 pt-2 text-center text-xs tabular-nums text-zinc-600"
          >
            {!current
              ? "Enter loading data"
              : current.weight < f.min || current.weight > current.max
                ? "Mass outside phase limits"
                : "CG limits at " +
                  fmt(current.weight) +
                  " kg · " +
                  fmt(lo, 3) +
                  " – " +
                  fmt(hi, 3) +
                  " m"}
          </div>
        </div>
      </div>
    </section>
  );
}
