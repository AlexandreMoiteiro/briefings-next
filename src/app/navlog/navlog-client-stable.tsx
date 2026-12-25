"use client";

import { C152_REGISTRATIONS } from "@/lib/c152-operational-presets";

import { useEffect, useState, type MouseEvent as ReactMouseEvent } from "react";
import type { User } from "@supabase/supabase-js";
import {
  AircraftPicker,
  type AircraftChoice,
} from "@/components/aircraft-picker";
import { ExportBlockedDialog } from "@/components/export-blocked-dialog";
import { PilotDownloadCard } from "@/components/pilot-download-card";
import { PreparationPageHeader } from "@/components/preparation-page-header";
import { SelectedAircraftCard } from "@/components/selected-aircraft-card";
import { checkExportAccess } from "@/lib/export-access";
import type { NavlogAircraftType } from "@/lib/navlog";
import { supabase } from "@/lib/supabase/client";
import { NavlogAccountPanel } from "./navlog-account-panel";
import { NavlogStudio } from "./navlog-studio";

import {choice, diamondModels, fleet} from "@/lib/diamond";
type Aircraft = NavlogAircraftType;

const AIRCRAFT_CHOICES: readonly AircraftChoice<Aircraft>[] = [
  {
    value: "Tecnam P2006T",
    name: "Tecnam P2006T",
    registrations: "CS-EAQ · CS-EBX · D-GSEV",
    imageSrc: "/aircraft/p2006.png",
  },
  {
    value: "Tecnam P2008",
    name: "Tecnam P2008",
    registrations: "CS-DHS · CS-DHT · CS-DHU · CS-DHV · CS-DHW · CS-ECC · CS-ECD",
    imageSrc: "/aircraft/p2008.png",
  },
  {
    value: "Piper PA-28",
    name: "Piper PA-28",
    registrations: "OE-KPD · OE-KPE · OE-KPJ · OE-KPP · OE-KPG · OE-KPF · OE-KPH",
    imageSrc: "/aircraft/pa28.png",
  },
  {
    value: "Cessna 152",
    name: "Cessna 152",
    registrations: C152_REGISTRATIONS.join(" · "),
    imageSrc: "/aircraft/c152.png",
  },
  ...diamondModels.map(m=>({value:fleet[m].name,...choice(m)})),
  {
    value: "Custom aircraft",
    name: "Custom aircraft",
    registrations: "Enter the aircraft data manually",
    badge: "Generic",
  },
];

const PILOT_STORAGE_KEY = "briefings_performance_pilot_name";
const NAVLOG_SESSION_SELECTION_KEY = "briefings_navlog_selection_v1";
const PAGE_DESCRIPTION =
  "Compose the route on one planning surface, verify it on the map, then review the calculated NavLog before the final Briefing.";

function normalize(value: string | null | undefined) {
  return String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

function aircraftChoice(value: Aircraft) {
  return AIRCRAFT_CHOICES.find((choice) => choice.value === value)!;
}

export function NavlogClientStable() {
  const [aircraft, setAircraft] = useState<Aircraft>("Tecnam P2006T");
  const [started, setStarted] = useState(false);
  const [showPicker, setShowPicker] = useState(true);
  const [pilotName, setPilotName] = useState("");
  const [blockedDialogOpen, setBlockedDialogOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [accountInitialMode, setAccountInitialMode] = useState<"login" | "signup">("login");
  const [accountUser, setAccountUser] = useState<User | null>(null);
  const [accountReady, setAccountReady] = useState(!supabase);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("account") !== "signup") return;
    url.searchParams.delete("account");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    const frame = window.requestAnimationFrame(() => {
      setAccountInitialMode("signup");
      setAccountOpen(true);
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    // Pilot name is an optional browser preference, read after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPilotName(window.localStorage.getItem(PILOT_STORAGE_KEY) ?? "");
    try {
      const previous = JSON.parse(window.sessionStorage.getItem(NAVLOG_SESSION_SELECTION_KEY) ?? "null") as { aircraft?: Aircraft } | null;
      if (previous?.aircraft && AIRCRAFT_CHOICES.some((choice) => choice.value === previous.aircraft)) {
        setAircraft(previous.aircraft);
        setStarted(true);
        setShowPicker(false);
      }
    } catch {
      // Invalid browser data should never block route planning.
    }
  }, []);

  useEffect(() => {
    if (started) {
      window.sessionStorage.setItem(NAVLOG_SESSION_SELECTION_KEY, JSON.stringify({ aircraft }));
    }
  }, [started, aircraft]);

  useEffect(() => {
    if (!supabase) return;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setAccountUser(session?.user ?? null);
      setAccountReady(true);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!accountOpen) return;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setAccountOpen(false); };
    window.addEventListener("keydown", onEscape);
    return () => {
      document.body.style.overflow = oldOverflow;
      window.removeEventListener("keydown", onEscape);
    };
  }, [accountOpen]);

  function updatePilotName(value: string) {
    setPilotName(value);
    window.localStorage.setItem(PILOT_STORAGE_KEY, value);
  }

  function handleClickCapture(event: ReactMouseEvent<HTMLDivElement>) {
    const button = (event.target as HTMLElement).closest("button");
    if (!(button instanceof HTMLButtonElement) || button.disabled) return;
    if (normalize(button.textContent) !== "export navlog pdf") return;

    if (button.dataset.briefingsAccessAllowed === "1") {
      delete button.dataset.briefingsAccessAllowed;
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    if (!pilotName.trim()) {
      window.alert("Enter your real name before downloading the NavLog PDF.");
      return;
    }

    if (button.dataset.briefingsAccessChecking === "1") return;
    button.dataset.briefingsAccessChecking = "1";

    void checkExportAccess().then(({ allowed }) => {
      delete button.dataset.briefingsAccessChecking;
      if (!allowed) {
        setBlockedDialogOpen(true);
        return;
      }
      button.dataset.briefingsAccessAllowed = "1";
      button.click();
    });
  }

  function choose(next: Aircraft) {
    setAircraft(next);
    setStarted(true);
    setShowPicker(false);
  }

  const selected = aircraftChoice(aircraft);
  return (
    <div className="space-y-5" onClickCapture={handleClickCapture}>
      {showPicker ? (
        <div className="space-y-6">
          <PreparationPageHeader step={2} title="NavLog" description={PAGE_DESCRIPTION} />
          <AircraftPicker choices={AIRCRAFT_CHOICES} onSelect={choose} />
        </div>
      ) : null}

      {started ? (
        <div className={showPicker ? "hidden" : "space-y-5"}>
          <PreparationPageHeader step={2} title="NavLog" description={PAGE_DESCRIPTION} />

          <SelectedAircraftCard
            name={selected.name}
            registrations={selected.registrations}
            imageSrc={selected.imageSrc}
            onChange={() => setShowPicker(true)}
          />

          <PilotDownloadCard
            value={pilotName}
            onChange={updatePilotName}
            documentLabel="NavLog"
          />

          <NavlogStudio aircraftType={aircraft} onOpenAccount={() => { setAccountInitialMode("login"); setAccountOpen(true); }} />
        </div>
      ) : null}

      <ExportBlockedDialog
        open={blockedDialogOpen}
        pilotName={pilotName}
        onPilotNameChange={updatePilotName}
        onClose={() => setBlockedDialogOpen(false)}
      />
      {accountOpen ? (
        <div className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-zinc-950/60 p-4 pt-[8vh] sm:items-center sm:pt-4"
          onMouseDown={(event) => { if (event.currentTarget === event.target) setAccountOpen(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="navlog-account-dialog-title" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl sm:p-8">
            <div className="mb-5 flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Briefings · NavLog</p>
                <h2 id="navlog-account-dialog-title" className="mt-1 text-2xl font-semibold tracking-tight text-zinc-950">{accountUser ? "My account" : "Your NavLog account"}</h2>
              </div>
              <button type="button" onClick={() => setAccountOpen(false)} aria-label="Close sign-in window" className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xl leading-none text-zinc-600 hover:bg-zinc-50">×</button>
            </div>
            <NavlogAccountPanel user={accountUser} ready={accountReady} onClose={() => setAccountOpen(false)} initialMode={accountInitialMode} />
          </section>
        </div>
      ) : null}
    </div>
  );
}

