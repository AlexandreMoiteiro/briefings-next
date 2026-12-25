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
) {
  if (
    p.issues.length ||
    p.stages.some((s) => !s.available || !s.ok) ||
    columns.length !== 3 ||
    columns.some((c) => c.length !== 13)
  )
    throw new Error("Incomplete performance data");
  const doc = await PDFDocument.load(template),
    font = await doc.embedFont(StandardFonts.HelveticaBold);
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
      "DRAFT - NOT FOR FLIGHT   /   " + reg + "   /   " + date,
      11,
      red,
    );
    if (page === b)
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
  const [z, r, to, ld, alt] = p.stages;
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
  const phases = ["ZFM", "RAMP", "T/O", "LDG", "ALT"];
  const colors = [
    rgb(0.28, 0.33, 0.41),
    rgb(0.49, 0.23, 0.93),
    rgb(0.01, 0.41, 0.63),
    rgb(0.02, 0.46, 0.43),
    rgb(0.76, 0.25, 0.04),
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
      a.drawLine({ start: points[i - 1], end: v, thickness: 1, color: blue });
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
    const cx = 85 + 106 * i,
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
      String(columns[i][0]) + " / " + s.weight.toFixed(1) + " kg",
      9,
    ),
  );
  put(b, 241, 91, date);
  put(b, 480, 91, reg);
  columns.forEach((col, i) =>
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
      alt.weight.toFixed(1) +
      " kg / " +
      alt.litres.toFixed(1) +
      " L",
    9,
  );
  return doc.save();
}
