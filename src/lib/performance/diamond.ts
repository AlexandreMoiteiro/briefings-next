import { fleet, type Diamond } from "../diamond";
import { tables } from "./diamond-tables";

export function limits(m: Diamond, w: number) {
  return m === "DA40"
    ? [2.4 + (0.06 * Math.max(0, w - 1080)) / 200, 2.53]
    : [
        2.35 + (0.068 * Math.max(0, w - 1468)) / 432,
        2.454 + 0.026 * Math.min(1, (w - 1450) / 250),
      ];
}
export function defaults(m: Diamond, reg: string) {
  const f = fleet[m],
    [mass, arm] = (f.aircraft as Record<string, readonly number[]>)[reg];
  return {
    mass,
    arm,
    front: 0,
    rear: 0,
    nose: 0,
    bag: 0,
    extension: 0,
    density: 0.84,
    taxi: 20,
    climb: 10,
    cruise: 60,
    descent: 10,
    alternate: 30,
    alternate2: 40,
    taxiFlow: f.cruise,
    climbFlow: f.climb,
    flow: f.cruise,
    descentFlow: f.descent,
    ramp: 0,
  };
}
export type Inputs = ReturnType<typeof defaults>;
export function plan(m: Diamond, x: Inputs) {
  const f = fleet[m],
    twin = m === "DA42",
    issues: string[] = [];
  const {
    mass,
    arm,
    front,
    rear,
    nose,
    bag,
    extension,
    density,
    taxi,
    climb,
    cruise,
    descent,
    alternate,
    taxiFlow,
    climbFlow,
    flow,
    descentFlow,
    ramp,
  } = x;
  if (
    Object.values(x).some((v) => !Number.isFinite(v) || v < 0) ||
    ![mass, arm, front, climbFlow, flow, descentFlow, taxiFlow].every(
      (v) => v > 0,
    ) ||
    density < 0.7 ||
    density > 1 ||
    climb + cruise + descent <= 0
  )
    issues.push("Check loading, density and fuel inputs.");
  if (
    nose > 30 ||
    bag > 30 ||
    extension > 18 ||
    bag + extension > 45 ||
    (!twin && (nose || extension))
  )
    issues.push("Baggage limits exceeded.");
  const times = [taxi, climb, cruise, descent],
    burns = times.map(
      (t, i) => (t * [taxiFlow, climbFlow, flow, descentFlow][i]) / 60,
    );
  const trip = burns[1] + burns[2] + burns[3],
    alt1 = (alternate * flow) / 60,
    alt2 = (x.alternate2 * flow) / 60,
    alt = Math.max(alt1, alt2),
    reserve = (45 * flow) / 60;
  const required = burns[0] + trip * 1.05 + alt + reserve;
  if (ramp < required - 1e-8) issues.push("Insufficient ramp fuel.");
  if (ramp > f.capacity) issues.push("Standard tank capacity exceeded.");
  const fuel = [
    ...burns,
    trip,
    trip * 0.05,
    alt,
    reserve,
    required,
    ramp - required,
    ramp,
  ];
  const minutes = [
    ...times,
    climb + cruise + descent,
    null,
    Math.max(alternate, x.alternate2),
    45,
    null,
    null,
    null,
  ];
  const loads = [
    [mass, arm],
    [front, 2.3],
    [rear, 3.25],
    ...(twin
      ? [
          [nose, 0.6],
          [bag, 3.89],
          [extension, 4.54],
        ]
      : [[bag, 3.65]]),
  ];
  const empty = loads.reduce((s, [w]) => s + w, 0),
    moment = loads.reduce((s, [w, a]) => s + w * a, 0);
  const takeoff = ramp - burns[0],
    landing = takeoff - trip;
  const stages = [
    0,
    ramp,
    takeoff,
    landing,
    landing - alt1,
    landing - alt2,
  ].map((litres, i) => {
    const name = ["ZFM", "Ramp", "Take-off", "Landing", "ALT 1", "ALT 2"][i],
      available =
        litres >= 0 &&
        (i === 0 || ramp > 0) &&
        front > 0 &&
        mass > 0 &&
        arm > 0 &&
        density > 0 &&
        [litres, empty, moment, density].every(Number.isFinite),
      weight = available ? empty + litres * density : NaN,
      total = available ? moment + litres * density * 2.63 : NaN,
      cg = total / weight;
    const [lo, hi] = limits(m, weight),
      max = [f.zfm, f.tom, f.tom, f.ldg, f.ldg, f.ldg][i];
    const ok =
      weight >= f.min && weight <= max && cg >= lo && cg <= hi && litres >= 0;
    if (available && !ok)
      issues.push(name + " outside mass, CG or fuel limits.");
    return { available, name, weight, cg, total, max, ok, litres };
  });
  return { loads, stages, fuel, minutes, issues, diversions: [alt1, alt2] };
}
type Grid = (typeof tables.DA40)[1280];
function interpolate(index: number, at: (i: number) => number) {
  const a = Math.floor(index),
    b = Math.ceil(index);
  return a === b ? at(a) : at(a) + (at(b) - at(a)) * (index - a);
}
export function runway(
  m: Diamond,
  mass: number,
  pa: number,
  temp: number,
  head: number,
  slope: number,
) {
  const grids: Record<number, Grid> = tables[m],
    weights = Object.keys(grids)
      .map(Number)
      .sort((a, b) => a - b);
  const top = weights.find((w) => w >= mass),
    bottom = weights.filter((w) => w <= mass).pop() ?? weights[0];
  if (
    !top ||
    mass < fleet[m].min ||
    pa > 10000 ||
    temp < 0 ||
    temp > 50 ||
    head < -5 ||
    Math.abs(slope) > 2
  )
    return null;
  function lookup(key: keyof Grid) {
    const read = (w: number) =>
      interpolate(Math.max(pa, 0) / (key === "climb" ? 2000 : 1000), (i) =>
        interpolate(temp / 10, (j) => grids[w][key][i]?.[j] ?? NaN),
      );
    return bottom === top
      ? read(bottom)
      : read(bottom) +
          ((read(top!) - read(bottom)) * (mass - bottom)) / (top! - bottom);
  }
  // No headwind credit. DA40 without wheel fairings. Dry paved only.
  const twin = m === "DA42",
    tail = Math.max(0, -head);
  const to = Math.ceil(
    (lookup("takeoff") +
      (twin ? 0 : 30) +
      (lookup("takeoffRoll") + (twin ? 0 : 20)) *
        Math.max(0, slope) *
        (twin ? 0.12 : 0.15)) *
      (1 + (0.1 * tail) / (twin ? 3 : 2)),
  );
  const ld = Math.ceil(
    (lookup("landing") +
      lookup("landingRoll") * Math.max(0, -slope) * (twin ? 0.09 : 0.1)) *
      (1 + (0.1 * tail) / 3),
  );
  const roc = Math.floor(lookup("climb") - (twin ? 0 : 20));
  return [to, ld, roc].every(Number.isFinite) ? { to, ld, roc } : null;
}
