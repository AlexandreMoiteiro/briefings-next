import { getRegistrationsForAircraft } from "./navlog";
import { choice, diamondModels, fleet } from "./diamond";

const models = [
  { value: "P2006T", name: "Tecnam P2006T", imageSrc: "/aircraft/p2006.png" },
  { value: "P2008", name: "Tecnam P2008", imageSrc: "/aircraft/p2008.png" },
  { value: "PA28", name: "Piper PA-28", imageSrc: "/aircraft/pa28.png" },
  { value: "C152", name: "Cessna 152", imageSrc: "/aircraft/c152.png" },
  ...diamondModels.map((value) => ({
    value,
    ...choice(value),
    name: fleet[value].name,
  })),
] as const;

export const catalogue = models.map((model) => {
  const registrations = getRegistrationsForAircraft(model.name);
  return {
    ...model,
    registrations: registrations.join(" · "),
    tails: registrations,
  };
});
export type AircraftCode = (typeof catalogue)[number]["value"];
