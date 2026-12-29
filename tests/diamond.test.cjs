// Run with node --test tests/diamond.test.cjs
const ts = require("typescript");
const fs = require("node:fs");
const test = require("node:test");
const assert = require("node:assert/strict");
require.extensions[".ts"] = (mod, file) =>
  mod._compile(
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
    file,
  );
const {
  plan,
  defaults,
  runway,
  limits,
} = require("../src/lib/performance/diamond.ts");
const { sheet } = require("../src/lib/performance/diamond-sheet.ts");
const { PDFDocument } = require("pdf-lib");
for (const [model, reg, weight, to, ld, roc, capacity] of [
  ["DA40", "PH-TSG", 1280, 630, 650, 615, 106],
  ["DA42", "PH-TSZ", 1900, 760, 630, 1050, 189.2],
]) {
  const x = { ...defaults(model, reg), front: 145, ramp: capacity };
  test(model + " AFM reference, 20 C SL and no wind", () => {
    assert.deepEqual(runway(model, weight, 0, 20, 0, 0), { to, ld, roc });
    assert.deepEqual(runway(model, weight, 0, 20, 12, 0), { to, ld, roc });
    assert.ok(runway(model, weight, 0, 20, -3, 0).to > to);
    assert.equal(runway(model, weight, 10000, 50, 0, 0), null);
    assert.equal(runway(model, weight + 1, 0, 10, 0, 0), null);
  });
  test(model + " fuel, mass, CG and out-of-range inputs", () => {
    const p = plan(model, x);
    assert.deepEqual(p.issues, []);
    assert.equal(p.stages[0].weight, x.mass + 145);
    assert.ok(
      Math.abs(
        p.stages[3].weight -
          (x.mass + 145 + 0.84 * (capacity - p.fuel[0] - p.fuel[4])),
      ) < 1e-6,
    );
    assert.equal(p.fuel[7], model === "DA42" ? 36.75 : 18.75);
    assert.equal(p.fuel[5], p.fuel[4] * 0.05);
    for (const patch of [
      { ramp: 0 },
      { ramp: capacity + 0.1 },
      { arm: 2 },
      { bag: 31 },
      { mass: NaN },
      { front: -1 },
      { front: 540 },
    ])
      assert.ok(plan(model, { ...x, ...patch }).issues.length);
  });
  test(model + " draft sheet", async () => {
    const b = await sheet(
      fs.readFileSync("public/diamond/" + model.toLowerCase() + ".pdf"),
      model,
      reg,
      "2026-12-25",
      x,
      plan(model, x),
      Array(4).fill([
        "LPSO",
        "03 / 26",
        390,
        1013,
        20,
        "0 / 0",
        390,
        1100,
        1800,
        to,
        1800,
        ld,
        roc,
      ]),
    );
    assert.equal((await PDFDocument.load(b)).getPageCount(), 2);
    if (process.env.DIAMOND_RENDER)
      fs.writeFileSync(process.env.DIAMOND_RENDER + "/" + model + ".pdf", b);
  });
}
test("Interpolation and envelope corners", () => {
  assert.equal(runway("DA40", 1240, 0, 15, 0, 0).to, 588);
  assert.deepEqual(limits("DA40", 1280), [2.46, 2.53]);
  assert.deepEqual(limits("DA42", 1900), [2.418, 2.48]);
});
for (const [model, reg] of [
  ["DA40", "PH-TSG"],
  ["DA42", "PH-TSZ"],
]) {
  test(model + " never displays negative-fuel phase estimates", () => {
    const x = defaults(model, reg);
    assert.ok(plan(model, x).stages.every((s) => !s.available));
    x.front = 145;
    const p = plan(model, x);
    assert.deepEqual(
      p.stages.map((s) => s.available),
      [true, false, false, false, false, false],
    );
    assert.ok(
      p.stages
        .slice(1)
        .every((s) => !Number.isFinite(s.weight) && !Number.isFinite(s.cg)),
    );
    const partial = plan(model, { ...x, ramp: p.fuel[0] + 1 });
    assert.deepEqual(
      partial.stages.map((s) => s.available),
      [true, true, true, false, false, false],
    );
    assert.ok(partial.issues.includes("Insufficient ramp fuel."));
  });
}
for (const [model, reg, capacity] of [
  ["DA40", "PH-TSG", 106],
  ["DA42", "PH-TSZ", 189.2],
]) {
  test(
    model +
      " destination and alternate use separate remaining fuel, mass, moment and CG",
    () => {
      const x = { ...defaults(model, reg), front: 145, ramp: capacity };
      const p = plan(model, x);
      const [z, , to, ld, alt] = p.stages;
      const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8);
      close(ld.weight, to.weight - p.fuel[4] * x.density);
      close(alt.weight, ld.weight - p.diversions[0] * x.density);
      close(alt.total, ld.total - p.diversions[0] * x.density * 2.63);
      for (const point of [ld, alt]) {
        close(point.total, z.total + point.litres * x.density * 2.63);
        close(point.cg, point.total / point.weight);
      }
      const shorter = plan(model, { ...x, alternate: 0 }).stages;
      close(shorter[4].weight, ld.weight);
      close(shorter[3].cg, ld.cg);
    },
  );
}
for (const [model, reg, ramp] of [
  ["DA40", "PH-TSG", 106],
  ["DA42", "PH-TSZ", 189.2],
]) {
  test(model + " two independent alternates and governing fuel", () => {
    const x = {
      ...defaults(model, reg),
      front: 145,
      ramp,
      alternate: 30,
      alternate2: 40,
    };
    const a = plan(model, x),
      b = plan(model, { ...x, alternate: 40, alternate2: 30 });
    assert.equal(a.stages.length, 6);
    assert.equal(a.fuel[6], (40 * x.flow) / 60);
    assert.equal(a.fuel[8], b.fuel[8]);
    assert.equal(a.stages[4].weight, b.stages[5].weight);
    assert.equal(a.stages[5].weight, b.stages[4].weight);
    assert.ok(
      Math.abs(
        a.stages[5].weight - a.stages[3].weight + a.diversions[1] * x.density,
      ) < 1e-8,
    );
    assert.equal(a.stages[5].cg, a.stages[5].total / a.stages[5].weight);
  });
}

test("Zero minutes and litres are printed, including rounded zeros", () => {
  const {
    formatFuelTime,
    formatFuelLiters,
  } = require("../src/lib/performance/fuel-planning.ts");
  for (const n of [0, 0.01, 0.4]) {
    assert.equal(formatFuelTime(n), "0");
    assert.equal(formatFuelLiters(n), "0");
  }
  assert.equal(formatFuelTime(75), "01:15");
  assert.equal(formatFuelLiters(12.6), "13");
});

const { buildNavlogCalculation } = require("../src/lib/navlog-engine.ts");
const { navlogRouteTimes } = require("../src/lib/navlog-route-times.ts");
for (const [aircraftType, fuelFlowLh, cruiseTas] of [
  ["Diamond DA40 NG", 25, 120],
  ["Diamond DA42 NG", 49, 145],
]) {
  test(
    aircraftType + " retains fuel across short legs, a hold and diversion",
    () => {
      const setup = {
        aircraftType,
        fuelFlowLh,
        cruiseTas,
        startEfob: 90.5,
        taxiMin: 20,
        startClock: "12:00",
        windFrom: 0,
        windKt: 0,
        magVar: 0,
        magDirection: "W",
      };
      const fixes = Array.from({ length: 26 }, (_, i) => ({
        id: String(i),
        point: { code: "WP" + i, lat: 39 + i / 40, lon: -8, src: "VFR" },
        altitudeFt: 3000,
        stopMin: i === 18 ? 3 : 0,
        useGlobalWind: true,
      }));
      const { legs } = buildNavlogCalculation(setup, fixes, null);
      assert.equal(legs.length, 25);
      assert.ok(legs.every((l) => l.burnL > 0 && l.eteSec > 0));
      const t = navlogRouteTimes(legs, "18", setup.taxiMin);
      assert.ok(t.alternateTimeSec > 0);
      const remaining = (sec) => setup.startEfob - (sec * fuelFlowLh) / 3600;
      assert.ok(
        Math.abs(remaining(t.blockTimeSec) - t.destinationEfobL) < 1e-8,
      );
      assert.ok(
        Math.abs(remaining(t.blockPlusAlternateSec) - legs.at(-1).efobEndL) <
          1e-8,
      );
    },
  );
}
