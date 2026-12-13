"use client";
import { useState } from "react";

type AircraftChoice<T extends string> = {
  value: T;
  name: string;
  registrations?: string;
  imageSrc?: string;
  imageAlt?: string;
  badge?: string;
};

type AircraftPickerProps<T extends string> = {
  title?: string;
  choices: readonly AircraftChoice<T>[];
  onSelect: (value: T) => void;
};

function GenericAircraftArtwork() {
  return (
    <div className="flex h-full w-full items-center justify-center">
      <div className="flex h-24 w-24 items-center justify-center rounded-full border border-zinc-200 bg-white text-5xl text-zinc-400 shadow-sm">
        ✈
      </div>
    </div>
  );
}

export function AircraftPicker<T extends string>({
  title = "Choose aircraft",
  choices,
  onSelect,
}: AircraftPickerProps<T>) {
  const [query, setQuery] = useState("");
  const normalize = (s:string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const matches = choices.filter(a => [a.name,a.value,...(a.registrations || "").split("·")].some(v=>normalize(v).includes(normalize(query))));
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
        <input type="search" className="w-full rounded-lg border border-zinc-200 bg-white px-4 py-2 text-sm sm:w-80" aria-label="Filter by model or registration" placeholder="Model or registration" value={query} onChange={e=>setQuery(e.target.value)}/>
      </div>
      {!matches.length && <p role="status">No matching aircraft. <button type="button" className="underline" onClick={()=>setQuery("")}>Show all</button></p>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4 xl:grid-cols-8">
        {matches.map(choice => {
          return (
            <button
              key={choice.value}
              type="button"
              onClick={() => onSelect(choice.value)}
              className={[
                "group grid grid-cols-[32%_1fr] items-center overflow-hidden sm:block rounded-3xl border border-zinc-200 bg-white text-left shadow-sm transition hover:-translate-y-0.5 hover:border-zinc-400 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 focus-visible:ring-offset-2 sm:col-span-2 xl:col-span-2",
              ].join(" ")}
            >
              <div className="relative flex h-28 sm:h-40 items-center justify-center overflow-hidden border-b border-zinc-100 bg-gradient-to-b from-white to-zinc-50 p-2 sm:p-5">
                {choice.badge ? (
                  <span className="absolute right-3 top-3 rounded-full border border-zinc-200 bg-white/90 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-500 backdrop-blur">
                    {choice.badge}
                  </span>
                ) : null}
                {choice.imageSrc ? (
                  <img
                    src={choice.imageSrc}
                    alt={choice.imageAlt || choice.name}
                    className="max-h-full max-w-full object-contain transition duration-200 group-hover:scale-[1.02]"
                  />
                ) : (
                  <GenericAircraftArtwork />
                )}
              </div>

              <div className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-lg font-semibold tracking-tight text-zinc-950">
                    {choice.name}
                  </h3>
                  <span className="text-lg text-zinc-300 transition group-hover:translate-x-1 group-hover:text-zinc-700">
                    →
                  </span>
                </div>
                {choice.registrations ? (
                  <p className="mt-2 text-xs leading-5 text-zinc-500">
                    {choice.registrations}
                  </p>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export type { AircraftChoice };
