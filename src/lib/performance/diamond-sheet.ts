import { drawSplitField } from "../pdf/split-alternate";
import { formatFuelTime, formatFuelLiters } from "./fuel-planning";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { Diamond } from "../diamond";
import type { Inputs, plan } from "./diamond";

export async function sheet(
  template: ArrayBuffer,
  m: Diamond,
  reg: string,
  date: string,
  x: Inputs,
  p: ReturnType<typeof plan>,
  columns: (string | number)[][],
  estimated = false,
) {
  if (
    p.issues.length ||
    p.stages.some((s) => !s.available || !s.ok) ||
    columns.length !== 4 ||
    columns.some(
      (c) =>
        c.length !== 13 ||
        c.some((value) =>
          typeof value === "number" ? !Number.isFinite(value) : !value?.trim(),
        ),
    ) ||
    !date ||
    !reg
  )
    throw new Error("Incomplete performance data");
  const doc = await PDFDocument.load(template),
    font = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const [a, b] = doc.getPages(),
    red = rgb(0.78, 0.08, 0.08),
    black = rgb(0, 0, 0);
  const put = (
    page: typeof a,
    cx: number,
    cy: number,
    s: string,
    size = 10,
    color = black,
  ) => {
    const width = font.widthOfTextAtSize(s, size);
    if (cy > 75 && cy < 767 && width > 90) size *= 90 / width;
    page.drawText(s, {
      x: cx - font.widthOfTextAtSize(s, size) / 2,
      y: 842 - cy - size * 0.34,
      size,
      font,
      color,
    });
  };
  for (const page of [a, b]) {
    put(
      page,
      298,
      17,
      "DRAFT - NOT FOR FLIGHT   /   " +
        reg +
        "   /   " +
        date +
        (estimated ? "   /   ESTIMATED FUEL" : ""),
      11,
      red,
    );
  }
  const twin = m === "DA42";
  function row(
    i: number,
    mass: number,
    arm: number,
    showArm = false,
    total = mass * arm,
  ) {
    const y = twin
      ? 138 + i * 23.85
      : [141, 172, 202, 233, 263, 294, 325, 355, 388, 419, 450][i];
    put(a, 298, y, mass.toFixed(2));
    if (showArm) put(a, 401, y, arm.toFixed(3));
    put(a, 504, y, total.toFixed(2));
  }
  p.loads.forEach(([w, arm], i) => row(i, w, arm, i === 0));
  // Unused loading stations in the standard configuration carry no mass or moment.
  for (const i of twin ? [6, 7, 8, 11, 15] : [4, 5, 6, 7]) row(i, 0, 0);
  const [z, r, to, ld] = p.stages;
  function sum(i: number, s: typeof z) {
    row(i, s.weight, s.cg, true, s.total);
  }
  sum(twin ? 9 : 8, z);
  row(twin ? 10 : 9, x.ramp * x.density, 2.63);
  sum(twin ? 12 : 10, r);
  if (twin) {
    row(13, -p.fuel[0] * x.density, 2.63);
    sum(14, to);
    row(16, -p.fuel[4] * x.density, 2.63);
    sum(17, ld);
    put(a, 298, 567, ld.litres.toFixed(1) + " L");
    put(a, 504, 567, (ld.litres * x.density).toFixed(1) + " kg");
  }
  // The DA40 template uses moment, while the DA42 NG plot uses arm.
  // Read the printed axes from the top left of each A4 template.
  const points = p.stages.map((s) =>
    twin
      ? {
          x: 65 + (s.cg - 2.35) * 1207,
          y: 842 - 782 + (s.weight - 1450) * 0.245,
        }
      : {
          x: 155 + (s.total - 2200) * 0.265,
          y: 842 - 745 + (s.weight - 900) * 0.542,
        },
  );
  // Mark the flight phases on the original envelope. Both alternates branch from LDG.
  const labels = ["ZFM", "RAMP", "TO", "LDG", "ALT 1", "ALT 2"];
  const ordered = points
    .map((_, i) => i)
    .sort((i, j) => points[j].y - points[i].y);
  const bottom = twin ? 66 : 103,
    top = twin ? 190 : 313;
  const lines: number[] = [];
  ordered.forEach((i, j) => {
    lines[j] = Math.min(
      j === 0 ? top : lines[j - 1] - 9,
      Math.max(bottom + 9 * (ordered.length - j - 1), points[i].y),
    );
  });
  points.forEach((v, i) => {
    if (i)
      a.drawLine({
        start: points[i >= 4 ? 3 : i - 1],
        end: v,
        thickness: 1.05,
        color: black,
      });
  });
  const labelRight = Math.max(...points.map((v) => v.x)) < (twin ? 192 : 385);
  const anchor = labelRight
    ? Math.max(...points.map((v) => v.x)) + 10
    : Math.min(...points.map((v) => v.x)) - 10;
  ordered.forEach((i, j) => {
    const v = points[i],
      s = p.stages[i];
    const tag = labels[i] + (i >= 2 ? " " + s.weight.toFixed(1) + " kg" : "");
    const width = font.widthOfTextAtSize(tag, 5.6);
    const x = labelRight ? anchor + 2 : anchor - width - 2;
    a.drawLine({
      start: v,
      end: { x: anchor, y: lines[j] },
      thickness: 0.45,
      color: black,
    });
    a.drawRectangle({
      x: x - 0.8,
      y: lines[j] - 3.6,
      width: width + 1.6,
      height: 7.2,
      color: rgb(1, 1, 1),
      opacity: 0.92,
    });
    a.drawText(tag, { x, y: lines[j] - 2, size: 5.6, font, color: black });
  });
  for (const v of points)
    a.drawCircle({
      ...v,
      size: 2.1,
      color: rgb(1, 1, 1),
      borderColor: black,
      borderWidth: 0.9,
    });
  put(b, 241, 91, date.split("-").reverse().join("/"), 9);
  put(b, 480, 91, reg, 9);
  // Same split as P2008, with the Diamond template's printed row boundaries.
  const split = (
    y: number,
    left: string | number,
    right: string | number,
    header = false,
  ) =>
    drawSplitField(
      b,
      { x: 420, y: 842 - y - 11, width: 120, height: 22 },
      left,
      right,
      header ? font : regular,
    );
  split(112.5, "Alternate 1", "Alternate 2", true);
  const centers = [
    134.5, 179, 201, 223, 245, 267, 289, 311, 356, 378, 400, 422, 444,
  ];
  centers.forEach((y, j) => {
    put(b, 241, y, String(columns[0][j]), 8.5);
    put(b, 359, y, String(columns[1][j]), 8.5);
    split(y, columns[2][j], columns[3][j]);
  });
  const times = [...p.minutes];
  const trip = times[4]!;
  times[5] = Math.round(trip * 0.05);
  times[8] =
    x.taxi + trip + times[5] + Math.max(x.alternate, x.alternate2) + 45;
  times[9] = Math.round((Math.max(0, p.fuel[9]) * 60) / x.flow);
  times[10] = times[8] + times[9];
  const fuelY = [488, 510, 532, 554, 584, 614, 636, 658, 687, 717, 747];
  p.fuel.forEach((l, i) => {
    put(b, 359, fuelY[i], formatFuelTime(times[i]!), 9);
    put(b, 480, fuelY[i], formatFuelLiters(l), 9);
  });
  doc.setTitle(m + " NG " + reg + " M&B and Performance");
  doc.setCreator("Briefings");
  return doc.save();
}
