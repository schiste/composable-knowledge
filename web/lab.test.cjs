// SPDX-FileCopyrightText: 2026 Christophe Henner and Composable Knowledge contributors
// SPDX-License-Identifier: MIT

const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const math = require("./lab-math.js");
const lab = require("./lab.js");

const read = (name) => JSON.parse(readFileSync(join(__dirname, "../data/packs/bootstrapping", name), "utf8"));
const pack = read("v1.json");
const values = Object.fromEntries(pack.lab.datasets.map((dataset) => [dataset.id, dataset.values]));
const near = (actual, expected, tolerance) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not within ${tolerance} of ${expected}`);

function resample(data, statistic, count, seed = 7) {
  const random = math.randomFrom(seed);
  return Array.from({ length: count }, () => math.replicate(data, statistic, random));
}

test("the bootstrap standard error of a mean matches its exact value", () => {
  const data = values.waits;
  const replicates = resample(data, "mean", 20000);
  const center = math.mean(data);
  const exact = Math.sqrt(math.mean(data.map((value) => (value - center) ** 2)) / data.length);
  near(math.deviation(replicates.map((item) => item.value)), exact, .04);
});

test("Newcomb's median reproduces the published percentile interval", () => {
  const data = values.newcomb;
  assert.equal(data.length, 66);
  const replicates = resample(data, "median", 10000);
  assert.deepEqual(
    math.interval("percentile", { values: data, statistic: "median", replicates, confidence: .95 }),
    [26, 28.5],
  );
});

test("each interval method keeps its defining relationship", () => {
  const data = values.waits;
  const replicates = resample(data, "mean", 10000);
  const estimate = math.mean(data);
  const of = (method, statistic = "mean") => math.interval(method, { values: data, statistic, replicates, confidence: .95 });
  const percentile = of("percentile");
  const basic = of("basic");
  near(basic[0], 2 * estimate - percentile[1], 1e-9);
  near(basic[1], 2 * estimate - percentile[0], 1e-9);
  // The sample has a long right tail, so both corrections reach further that way.
  assert.ok(of("studentized")[1] > percentile[1]);
  assert.ok(of("corrected")[1] > percentile[1]);
  assert.equal(of("studentized", "median"), null);
});

test("normal quantiles match published values", () => {
  near(math.normalQuantile(.975), 1.959964, 1e-4);
  near(math.normalQuantile(.5), 0, 1e-6);
  near(math.normalShare(1), .841345, 1e-6);
});

test("coverage collapses for a heavy tail and holds for a bell shape", () => {
  const coverage = (population) => {
    const random = math.randomFrom(11);
    const settings = { population, size: 20, method: "percentile", resamples: 200, confidence: .95 };
    const runs = Array.from({ length: 300 }, () => math.experiment(settings, random));
    return runs.filter((run) => run.covered).length / runs.length;
  };
  const normal = coverage("normal");
  assert.ok(normal > .87 && normal < .98, String(normal));
  assert.ok(coverage("heavy") < normal - .08);
});

test("histogram bars span whole steps of the possible values", () => {
  const step = lab.spacing("mean", values.waits);
  assert.equal(step, 1 / 8);
  assert.equal(lab.spacing("deviation", values.waits), 0);
  const bins = lab.binning([2, 18], step);
  near(bins.width / step, Math.round(bins.width / step), 1e-9);
  const possible = Array.from({ length: 8 * 16 }, (_, index) => 2 + index * step);
  const counts = lab.histogram(possible, bins);
  assert.equal(counts.reduce((total, count) => total + count, 0), possible.length);
  assert.equal(new Set(counts.slice(1, -2)).size, 1);
});

test("the lab opens only when all five levels are present", () => {
  const view = { presentation: pack.presentation, lab: pack.lab, scenes: read("scenes-v1.json").scenes };
  assert.deepEqual(lab.lessons(view).map((lesson) => lesson.level),
    ["New to this", "Learner", "Practitioner", "Advanced", "Expert"]);
  assert.deepEqual(lab.lessons({ ...view, scenes: view.scenes.slice(1) }), []);
  assert.deepEqual(lab.lessons({ ...view, presentation: undefined }), []);
});
