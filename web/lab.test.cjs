// SPDX-FileCopyrightText: 2026 Christophe Henner and Composable Knowledge contributors
// SPDX-License-Identifier: MIT

const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const math = require("./lab-math.js");
const lab = require("./lab.js");
const learn = require("./learn.js");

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

test("each guess can be settled and lands inside its slider", () => {
  const random = math.randomFrom(3);
  const data = values.waits;
  const replicates = resample(data, "mean", 3000);
  const settings = { population: "heavy", size: 20, method: "percentile", resamples: 200, confidence: .95 };
  const trials = Array.from({ length: 100 }, () => math.experiment(settings, random));
  const expected = { idea: [2.75, .1], repeat: [2.03, .1], interval: [3, 0], compare: [17, 1], limits: [35, 15] };
  for (const { scene_id: id, guess } of pack.lab.lessons) {
    const result = math.measure(guess.target, { values: data, statistic: "mean", replicates, trials });
    near(result, ...expected[id]);
    assert.ok(guess.low <= result && result <= guess.high, id);
    assert.ok(guess.low <= guess.start && guess.start <= guess.high, id);
  }
});

test("goals treat numbers as minimums and words as exact", () => {
  assert.ok(learn.met({ resamples: 1000, statistic: "mean" }, { resamples: 1500, statistic: "mean" }));
  assert.ok(!learn.met({ resamples: 1000 }, { resamples: 999 }));
  assert.ok(!learn.met({ opened: "miss" }, { opened: undefined }));
  assert.ok(!learn.met({ draws: 1 }, {}));
});

test("terms split an answer without losing text", () => {
  const terms = [{ term: "last" }, { term: "first" }, { term: "absent" }];
  const parts = learn.splitTerms("the first and the last, then first again", terms);
  assert.deepEqual(parts, ["the ", terms[1], " and the ", terms[0], ", then first again"]);
  assert.deepEqual(learn.splitTerms("plain", []), ["plain"]);
});

test("pasted numbers are read or explained", () => {
  assert.deepEqual(math.parseNumbers("12, 15\n9.5;-2").values, [12, 15, 9.5, -2]);
  assert.match(math.parseNumbers("12 fish 4").error, /fish/);
  assert.match(math.parseNumbers("1 2").error, /three/);
  assert.match(math.parseNumbers("4 4 4").error, /different/);
  assert.match(math.parseNumbers("1 ".repeat(501)).error, /500/);
});

test("an opened resample rebuilds its own result", () => {
  const replicates = resample(values.waits, "mean", 200);
  const at = (kind) => replicates[math.pick(replicates, kind)];
  assert.ok(at("lowest").value <= at("typical").value && at("typical").value <= at("highest").value);
  for (const kind of ["lowest", "typical", "highest"]) {
    near(math.mean(at(kind).indices.map((index) => values.waits[index])), at(kind).value, 1e-9);
  }
});

test("a recap row reports a guess, a question or both", () => {
  const format = (value) => String(value);
  const spec = { unit: "kg" };
  const row = { spec, guess: { value: 50, result: 21.55 }, tries: 2, right: true };
  assert.equal(learn.outcome(row, format, "the record says"), "You guessed 50, and the record says 21.55 kg. Question right on try 2.");
  assert.equal(learn.outcome({ ...row, asked: false }, format, "the record says"), "You guessed 50, and the record says 21.55 kg.");
  assert.equal(learn.outcome({ tries: 1, right: true }, format, "the record says"), "Question right first time.");
  assert.equal(learn.outcome({ spec, guess: {}, tries: 0 }, format, "the bench measured"), "No result yet. Question still open.");
  assert.equal(learn.outcome({ spec, guess: { result: 5 }, asked: false }, format, "the record says"), "No guess, and the record says 5 kg.");
});
