import type { C152Registration } from "@/lib/c152-operational-presets";
export type BriefingAircraftOverride = {
  enabled: boolean;
  aircraftType: "Tecnam P2006T" | "Cessna 152";
  registration: "CS-EAQ" | "CS-EBX" | "D-GSEV" | C152Registration;
};

let missionObjectivesPdf: File | null = null;
let aircraftOverride: BriefingAircraftOverride | null = null;

export function setMissionObjectivesPdf(file: File | null) {
  missionObjectivesPdf = file;
}

export function getMissionObjectivesPdf() {
  return missionObjectivesPdf;
}

export function setBriefingAircraftOverride(
  value: BriefingAircraftOverride | null
) {
  aircraftOverride = value;
}

export function getBriefingAircraftOverride() {
  return aircraftOverride;
}
