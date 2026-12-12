"use client";

import { C152_REGISTRATIONS, C152_STANDARD_USABLE_FUEL_GAL, type C152Registration } from "@/lib/c152-operational-presets";

import { useState } from "react";
import { resolveEmptyData, type C152EmptyDataFormat } from "@/lib/performance/c152-empty-data";
import {
  C152_CS_AVC,
} from "@/lib/performance/c152-performance";
import { C152ClientV3 } from "./c152-client-v3";
import { PerformanceUsageTracker } from "./performance-usage-tracker";

function ManualC152Performance({ registration }: { registration: Exclude<C152Registration, "CS-AVC"> }) {
  const [emptyWeightText, setEmptyWeightText] = useState("");
  const [emptyMomentText, setEmptyMomentText] = useState("");

  const [emptyFormat, setEmptyFormat] = useState<C152EmptyDataFormat>("full");
  const { weight: emptyWeightLb, moment: emptyMomentLbIn, cg: emptyCgIn, valid: emptyDataValid } =
    resolveEmptyData(emptyWeightText, emptyMomentText, emptyFormat, C152_CS_AVC.maxTakeoffWeightLb);
  const momentLabel = emptyFormat === "arm" ? "Basic empty CG arm (in)" : emptyFormat === "thousands" ? "Basic empty moment / 1000" : "Basic empty moment (lb·in)";
  return (
      <div className="space-y-5">
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">
              {registration} · Cessna 152
            </p>
            <h2 className="mt-2 text-lg font-bold text-zinc-950">
              Aircraft-specific weight and balance data required
            </h2>
            <p className="mt-2 text-sm leading-6 text-amber-950">
              Enter this aircraft&apos;s current basic empty weight and moment or CG arm from its latest
              weighing / weight-and-balance record. Select the units shown on that record. Do not copy values from another airframe.
            </p>
            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              <label className="space-y-1.5">
                <span className="block text-xs font-semibold text-zinc-700">Basic empty weight (lb)</span>
                <input
                  type="number"
                  min={800}
                  max={1670}
                  step="any"
                  value={emptyWeightText}
                  onChange={(event) => setEmptyWeightText(event.target.value)}
                  placeholder="From weighing sheet"
                  className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2.5 text-sm"
                />
              </label>
              <div className="space-y-2">
                <label className="block space-y-1">
                  <span className="block text-xs font-semibold text-zinc-700">Moment / CG input format</span>
                  <select value={emptyFormat} onChange={(event) => {
                    setEmptyFormat(event.target.value as C152EmptyDataFormat);
                    setEmptyMomentText("");
                  }} className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2.5 text-sm">
                    <option value="full">Full moment (lb·in)</option>
                    <option value="thousands">Moment / 1000</option>
                    <option value="arm">CG arm (in)</option>
                  </select>
                </label>
                <label className="block space-y-1">
                <span className="block text-xs font-semibold text-zinc-700">{momentLabel}</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={emptyMomentText}
                  onChange={(event) => setEmptyMomentText(event.target.value)}
                  placeholder={emptyFormat === "arm" ? "CG arm from record" : "Moment from record"}
                  className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2.5 text-sm"
                />
                </label>
              </div>
              <div>
                <p className="text-xs font-semibold text-zinc-700">Fuel tanks</p>
                <p className="mt-2 text-sm text-zinc-900">Standard · {C152_STANDARD_USABLE_FUEL_GAL} US gal usable</p>
              </div>
            </div>
            {emptyWeightText || emptyMomentText ? (
              <p className={`mt-3 text-xs ${emptyDataValid ? "text-zinc-600" : "text-amber-800"}`}>
                {emptyDataValid
                  ? `Calculated basic empty CG: ${emptyCgIn.toFixed(2)} in · full moment: ${emptyMomentLbIn.toFixed(2)} lb·in.`
                  : "Check the weight, selected input format and calculated CG against the current aircraft record."}
              </p>
            ) : null}
            <p role="status" className={`mt-4 rounded-xl border px-3 py-2 text-sm font-medium ${emptyDataValid ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-amber-300 bg-white text-amber-950"}`}>
              {emptyDataValid
                ? "✓ Aircraft data entered. Review the loading and fuel checks below; a draft PDF is available if any check fails."
                : "The full Performance form is available below. Enter the basic empty weight and moment or CG arm to enable Mass & Balance and PDF export. Check the selected units: the calculated empty CG must be within the 29–40 in input sanity range."}
            </p>
            <p className="mt-3 text-xs leading-5 text-amber-900">
              Shared C152 performance tables are provided for planning; always verify
              the applicable aircraft POH, supplements, tank capacity and limitations before flight.
            </p>
          </section>

          <C152ClientV3
            registration={registration}
            basicEmptyWeightLb={emptyDataValid ? emptyWeightLb : null}
            basicEmptyMomentLbIn={emptyDataValid ? emptyMomentLbIn : null}
            usableFuelCapacityGal={C152_STANDARD_USABLE_FUEL_GAL}
          />
      </div>
  );
}

export function C152RegistrationClient() {
  const [registration, setRegistration] = useState<C152Registration>("CS-AVC");

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-zinc-950">Aircraft registration</h2>
            <p className="mt-1 text-sm text-zinc-500">Select the Cessna 152 whose loading data will be used.</p>
          </div>
          <select
            aria-label="Registration"
            value={registration}
            onChange={(event) => setRegistration(event.target.value as C152Registration)}
            className="rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
          >
            {C152_REGISTRATIONS.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </div>
      </section>
      {/* Each aircraft owns independent state, retained on selection changes. */}
      {C152_REGISTRATIONS.map((option) => (
        <div key={option} hidden={registration !== option}>
          <PerformanceUsageTracker aircraft="Cessna 152" registration={option}>
            {option === "CS-AVC" ? <C152ClientV3 /> : <ManualC152Performance registration={option} />}
          </PerformanceUsageTracker>
        </div>
      ))}
    </div>
  );
}
