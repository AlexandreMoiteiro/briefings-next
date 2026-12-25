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
  const points = [z, r, to, ld].map((s) =>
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
    a.drawCircle({ ...v, size: 2.4, color: i === 2 ? red : blue });
  });
  put(b, 241, 91, date);
  put(b, 480, 91, reg);
  columns.forEach((col, i) =>
    col.forEach((v, j) =>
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
  return doc.save();
}
