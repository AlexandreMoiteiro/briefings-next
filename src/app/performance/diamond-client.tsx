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
const roles = ["Departure", "Arrival", "Alternate"] as const;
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
      icao: i === 2 ? "LPEV" : "LPSO",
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
  const p = plan(m, x),
    issues = [...p.issues];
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
      valid && r.paved !== false
        ? runway(m, p.stages[i + 2].weight, pa, l.tempC, head, r.slope_pc ?? 0)
        : null;
    if (!v) issues.push(l.role + " outside supported weather or runway data.");
    else if (i === 0 ? v.to > r.toda : v.ld > r.lda)
      issues.push(l.role + " distance exceeds available runway.");
    if (v)
      columns.push([
        l.icao,
        r.id + " / " + r.qfu,
        ad.elev_ft,
        l.qnhHpa,
        l.tempC,
        l.windFrom + " / " + l.windKt,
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
          {l.role} · {fmt(p.stages[i + 2].weight)} kg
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
          <p>Outside table or missing inputs</p>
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
        x,
        p,
        columns,
      );
      const link = document.createElement("a");
      link.href = URL.createObjectURL(
        new Blob([new Uint8Array(bytes)], { type: "application/pdf" }),
      );
      link.download = reg + "-" + date + "-DRAFT.pdf";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    } catch {
      window.alert("Could not generate the draft PDF.");
    } finally {
      wait(false);
    }
  }
  const point = (cg: number, w: number) => [
    40 + (270 * (cg - (twin ? 2.33 : 2.38))) / 0.17,
    160 - (135 * (w - f.min)) / (f.tom - f.min),
  ];
  const masses = [f.min, ...(twin ? [1468, 1700] : [1080]), f.tom];
  const polygon = [
    ...masses.map((w) => point(limits(m, w)[0], w)),
    ...masses.reverse().map((w) => point(limits(m, w)[1], w)),
  ].join(" ");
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
            {field("alternate", "Alternate · min")}
            {field("density", "Density · kg/L")}
            {field("ramp", "Ramp · max " + f.capacity + " L")}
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
        <section className={box}>
          <h2 className="text-lg font-bold">M&amp;B + performance</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <table className="w-full text-right tabular-nums">
              <thead>
                <tr>
                  <th>Phase</th>
                  <th>kg / max</th>
                  <th>CG · m</th>
                </tr>
              </thead>
              <tbody>
                {p.stages.map((s) => (
                  <tr key={s.name} className={s.ok ? "" : "text-red-700"}>
                    <td>{s.name}</td>
                    <td>
                      {fmt(s.weight)} / {s.max}
                    </td>
                    <td>{fmt(s.cg, 3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <svg viewBox="0 0 340 190" aria-label="Flight CG envelope">
              <polygon points={polygon} fill="#e0f2fe" stroke="#0369a1" />
              <text x="0" y="30">
                {f.tom}
              </text>
              <text x="0" y="160">
                {f.min}
              </text>
              <text x="120" y="183">
                CG (m) · mass (kg)
              </text>
              {p.stages.map((s, i) => {
                const [cx, cy] = point(s.cg, s.weight);
                return Number.isFinite(cx + cy) ? (
                  <circle
                    key={i}
                    cx={cx}
                    cy={cy}
                    r="4"
                    fill={s.ok ? "#075985" : "#b91c1c"}
                  >
                    <title>
                      {s.name} · {fmt(s.cg, 3)} m
                    </title>
                  </circle>
                ) : null;
              })}
            </svg>
          </div>
        </section>
        <section className={box}>
          <h2 className="text-lg font-bold">Aerodrome performance</h2>
          <p>
            Dry paved only · Normal take-off, landing flaps LDG, all engines
            operating. No headwind credit. {twin ? "" : "No wheel fairings. "}
            Below {twin ? 1700 : 1100} kg the lowest tabulated mass is used.
            Negative PA uses sea level. Verify wind limits and runway data
            separately.
          </p>
          <fieldset disabled={busy} className="grid gap-3 lg:grid-cols-3">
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
          <h2 className="text-lg font-bold">PDF downloads</h2>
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
