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
    columns.some((c) => c.length !== 13)
  )
    throw new Error("Incomplete performance data");
  const doc = await PDFDocument.load(template),
    font = await doc.embedFont(StandardFonts.HelveticaBold);
  const extra = doc.addPage([595, 842]);
  const [a, b] = doc.getPages(),
    red = rgb(0.78, 0.08, 0.08),
    blue = rgb(0.03, 0.24, 0.55);
  const put = (
    page: typeof a,
    cx: number,
    cy: number,
    s: string,
    size = 10,
    color = blue,
  ) => {
    const width = font.widthOfTextAtSize(s, size);
    if (page !== extra && cy > 75 && cy < 767 && width > 90) size *= 90 / width;
    page.drawText(s, {
      x: cx - font.widthOfTextAtSize(s, size) / 2,
      y: 842 - cy - size * 0.34,
      size,
      font,
      color,
    });
  };
  for (const page of [a, b, extra]) {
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
    if (page !== a)
      put(
        page,
        298,
        827,
        "PREVIEW ONLY  -  VERIFY LOADING, WEATHER AND PERFORMANCE WITH CURRENT AFM",
        9,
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
  const [z, r, to, ld] = p.stages;
  const governing = p.diversions[1] > p.diversions[0] ? 3 : 2;
  const alt = p.stages[governing + 2];
  const primary = [columns[0], columns[1], columns[governing]];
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
  const phases = ["ZFM", "RAMP", "T/O", "LDG", "ALT 1", "ALT 2"];
  const colors = [
    rgb(0.28, 0.33, 0.41),
    rgb(0.49, 0.23, 0.93),
    rgb(0.01, 0.41, 0.63),
    rgb(0.02, 0.46, 0.43),
    rgb(0.76, 0.25, 0.04),
    rgb(0.74, 0.09, 0.36),
  ];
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
  points.forEach((v, i) => {
    if (i)
      a.drawLine({
        start: points[i >= 4 ? 3 : i - 1],
        end: v,
        thickness: 1,
        color: blue,
      });
  });
  points.forEach((v, i) => {
    // Concentric rings keep coincident phases visible at zero burn.
    const coincident = points
      .slice(i + 1)
      .filter((q) => Math.hypot(q.x - v.x, q.y - v.y) < 0.8).length;
    a.drawCircle({
      ...v,
      size: 1.75 + coincident * 1.25,
      color: colors[i],
      borderColor: rgb(1, 1, 1),
      borderWidth: 0.4,
    });
    const cx = 65 + 93 * i,
      stage = p.stages[i];
    put(
      a,
      cx,
      822,
      phases[i] + "  " + stage.weight.toFixed(1) + " kg",
      8.5,
      colors[i],
    );
    put(a, cx, 833, "CG " + stage.cg.toFixed(3) + " m", 7.5, colors[i]);
  });
  // Put the actual mass alongside each airport used for interpolation.
  [to, ld, alt].forEach((s, i) =>
    put(
      b,
      [241, 359, 480][i],
      135,
      String(primary[i][0]) + " / " + s.weight.toFixed(1) + " kg",
      9,
    ),
  );
  put(b, 241, 91, date);
  put(b, 480, 91, reg);
  primary.forEach((col, i) =>
    col.forEach(
      (v, j) =>
        j > 0 &&
        put(
          b,
          [241, 359, 480][i],
          [135, 179, 201, 223, 245, 267, 289, 311, 356, 378, 400, 422, 444][j],
          String(v),
        ),
    ),
  );
  p.fuel.forEach((l, i) => {
    const y = [488, 510, 532, 554, 584, 614, 636, 658, 687, 717, 747][i];
    const t = p.minutes[i];
    if (t !== null) put(b, 359, y, t + " min");
    put(b, 480, y, l.toFixed(2) + " L");
  });
  put(
    b,
    298,
    779,
    "Dry paved   /   Standard tanks   /   " +
      x.density +
      " kg/L   /   All engines operating",
    9,
  );
  put(
    b,
    298,
    792,
    "LDG " +
      ld.weight.toFixed(1) +
      " kg / " +
      ld.litres.toFixed(1) +
      " L      ALT " +
      (governing - 1) +
      " " +
      alt.weight.toFixed(1) +
      " kg / " +
      alt.litres.toFixed(1) +
      " L",
    9,
  );

  const navy = rgb(0.07, 0.15, 0.25),
    muted = rgb(0.28, 0.35, 0.45);
  const band = (y: number, h: number, fill = rgb(0.94, 0.96, 0.98)) =>
    extra.drawRectangle({
      x: 34,
      y: 842 - y - h,
      width: 527,
      height: h,
      color: fill,
    });
  const text = (x: number, y: number, v: string, size = 10, color = navy) =>
    extra.drawText(v, { x, y: 842 - y - size * 0.34, font, size, color });
  text(
    34,
    52,
    (twin ? "DA42 NG" : "DA40 NG") + "   /   Performance supplement",
    18,
  );
  text(
    34,
    77,
    "Dry paved   /   All engines operating   /   Alternate " +
      (governing - 1) +
      " used on the primary sheet",
    10,
    muted,
  );
  const centres = [207, 304, 401, 498];
  band(98, 26, navy);
  text(43, 111, "Aerodrome", 10, rgb(1, 1, 1));
  const names = ["Departure", "Arrival", "Alternate 1", "Alternate 2"];
  const fields = [
    "ICAO",
    "RWY / QFU",
    "Elevation (ft)",
    "QNH (hPa)",
    "OAT (C)",
    "Wind (deg / kt)",
    "Pressure alt (ft)",
    "Density alt (ft)",
    "TODA (m)",
    "TODR (m)",
    "LDA (m)",
    "LDR (m)",
    "ROC (ft/min)",
    "Mass (kg)",
    "CG (m)",
    "Fuel remaining (L)",
  ];
  fields.forEach((label, j) => {
    const y = 135 + j * 19;
    if (j % 2 === 0) band(y - 9, 19);
    text(43, y, label, 9, muted);
    columns.forEach((col, i) => {
      const s = p.stages[i + 2];
      const v = [
        ...col,
        s.weight.toFixed(1),
        s.cg.toFixed(3),
        s.litres.toFixed(1),
      ][j];
      put(extra, centres[i], y, String(v), 9, j >= 13 ? colors[i + 2] : navy);
    });
  });
  names.forEach((name, i) =>
    put(extra, centres[i], 111, name, 10, rgb(1, 1, 1)),
  );
  text(34, 463, "Mass and CG by phase", 14);
  text(
    34,
    483,
    "Detail view of plotted points only. See page 1 for the full envelope.",
    9,
    muted,
  );
  const weights = p.stages.map((s) => s.weight),
    arms = p.stages.map((s) => s.cg);
  const scale = (list: number[], v: number) =>
    (v - Math.min(...list)) / (Math.max(...list) - Math.min(...list) || 1);
  band(499, 182);
  const coords = p.stages.map((s) => ({
    x: 60 + 182 * scale(arms, s.cg),
    y: 842 - 662 + 146 * scale(weights, s.weight),
  }));
  coords.forEach((v, i) => {
    if (i)
      extra.drawLine({
        start: coords[i >= 4 ? 3 : i - 1],
        end: v,
        thickness: 1,
        color: colors[i],
      });
  });
  put(extra, 332, 514, "Phase", 9, muted);
  put(extra, 423, 514, "Mass (kg)", 9, muted);
  put(extra, 510, 514, "CG (m)", 9, muted);
  const sorted = weights
    .map((_, i) => i)
    .sort((a, b) => weights[b] - weights[a]);
  sorted.forEach((i, j) => {
    const y = 539 + j * 24,
      v = coords[i],
      s = p.stages[i];
    extra.drawLine({
      start: v,
      end: { x: 304, y: 842 - y },
      color: colors[i],
      thickness: 0.65,
    });
    extra.drawCircle({
      ...v,
      size: 3.3,
      color: colors[i],
      borderColor: rgb(1, 1, 1),
      borderWidth: 0.6,
    });
    put(extra, 332, y, phases[i], 10, colors[i]);
    put(extra, 423, y, s.weight.toFixed(1), 10, navy);
    put(extra, 510, y, s.cg.toFixed(3), 10, navy);
  });
  text(34, 707, "Diversion options from " + columns[1][0], 13);
  p.diversions.forEach((burn, i) => {
    const s = p.stages[i + 4];
    text(
      34,
      732 + i * 21,
      "ALT " +
        (i + 1) +
        "   /   " +
        columns[i + 2][0] +
        "     " +
        (i ? x.alternate2 : x.alternate) +
        " min     " +
        burn.toFixed(2) +
        " L burn     " +
        s.litres.toFixed(2) +
        " L remaining     " +
        s.weight.toFixed(1) +
        " kg",
      10,
      colors[i + 4],
    );
  });
  text(
    34,
    783,
    "The fuel plan includes the larger diversion burn once. The two routes are independent.",
    9,
    muted,
  );
  return doc.save();
}
