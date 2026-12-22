// SPDX-FileCopyrightText: 2026 Christophe Henner and Composable Knowledge contributors
// SPDX-License-Identifier: MIT

(() => {
  "use strict";

  // A small seeded generator (mulberry32) keeps tests repeatable.
  function randomFrom(seed) {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
      mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
      return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
    };
  }

  const ascending = (values) => [...values].sort((left, right) => left - right);
  const mean = (values) => values.reduce((total, value) => total + value, 0) / values.length;

  function deviation(values) {
    const center = mean(values);
    return Math.sqrt(values.reduce((total, value) => total + (value - center) ** 2, 0) / (values.length - 1));
  }

  // Linear interpolation between order statistics, the default in R and NumPy.
  function quantile(sorted, share) {
    const position = (sorted.length - 1) * Math.min(1, Math.max(0, share));
    const lower = Math.floor(position);
    const upper = Math.min(lower + 1, sorted.length - 1);
    return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
  }

  const statistics = {
    mean,
    median: (values) => quantile(ascending(values), .5),
    deviation,
  };

  const drawIndices = (count, random) => Array.from({ length: count }, () => Math.floor(random() * count));

  // One bootstrap replicate. A standard error is known by formula only for the mean.
  function replicate(values, statistic, random) {
    const indices = drawIndices(values.length, random);
    const resample = indices.map((index) => values[index]);
    return {
      indices,
      value: statistics[statistic](resample),
      error: statistic === "mean" ? deviation(resample) / Math.sqrt(values.length) : null,
    };
  }

  function normalShare(z) {
    // Zelen and Severo's approximation, accurate to about 1e-7.
    const t = 1 / (1 + .2316419 * Math.abs(z));
    const tail = Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI) *
      t * (.31938153 + t * (-.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    return z >= 0 ? 1 - tail : tail;
  }

  function normalQuantile(share) {
    let low = -8;
    let high = 8;
    for (let step = 0; step < 60; step += 1) {
      const middle = (low + high) / 2;
      if (normalShare(middle) < share) low = middle;
      else high = middle;
    }
    return (low + high) / 2;
  }

  // Bias correction from the replicates and acceleration from leaving out one observation at a time.
  function corrections(values, statistic, sorted) {
    const estimate = statistics[statistic](values);
    let below = 0;
    for (const value of sorted) below += value < estimate ? 1 : value === estimate ? .5 : 0;
    const share = Math.min(1 - .5 / sorted.length, Math.max(.5 / sorted.length, below / sorted.length));
    const left = values.map((_, skipped) => statistics[statistic](values.filter((_, index) => index !== skipped)));
    const center = mean(left);
    const squares = left.reduce((total, value) => total + (center - value) ** 2, 0);
    const cubes = left.reduce((total, value) => total + (center - value) ** 3, 0);
    return { bias: normalQuantile(share), acceleration: squares ? cubes / (6 * squares ** 1.5) : 0 };
  }

  const methods = {
    percentile: ({ sorted, tail }) => [quantile(sorted, tail), quantile(sorted, 1 - tail)],
    basic: ({ sorted, tail, estimate }) => [
      2 * estimate - quantile(sorted, 1 - tail), 2 * estimate - quantile(sorted, tail),
    ],
    studentized: ({ values, statistic, replicates, tail, estimate }) => {
      if (statistic !== "mean") return null;
      const ratios = ascending(replicates.filter((item) => item.error > 0)
        .map((item) => (item.value - estimate) / item.error));
      const error = deviation(values) / Math.sqrt(values.length);
      return [estimate - quantile(ratios, 1 - tail) * error, estimate - quantile(ratios, tail) * error];
    },
    corrected: ({ values, statistic, sorted, tail }) => {
      const { bias, acceleration } = corrections(values, statistic, sorted);
      return [tail, 1 - tail].map((share) => {
        const shifted = bias + normalQuantile(share);
        return quantile(sorted, normalShare(bias + shifted / (1 - acceleration * shifted)));
      });
    },
  };

  function interval(method, { values, statistic, replicates, confidence }) {
    return methods[method]({
      values, statistic, replicates,
      sorted: ascending(replicates.map((item) => item.value)),
      tail: (1 - confidence) / 2,
      estimate: statistics[statistic](values),
    });
  }

  const populations = {
    normal: { mean: 10, draw: (random) => 10 + 3 * Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random()) },
    skewed: { mean: 10, draw: (random) => -10 * Math.log(1 - random()) },
    // A Pareto distribution with exponent 1.5 has a finite mean and an infinite variance.
    heavy: { mean: 3, draw: (random) => (1 - random()) ** (-1 / 1.5) },
  };

  // One experiment where the truth is known: sample, bootstrap, then see whether the interval holds it.
  function experiment({ population, size, method, resamples, confidence }, random) {
    const { mean: truth, draw } = populations[population];
    const values = Array.from({ length: size }, () => draw(random));
    const replicates = Array.from({ length: resamples }, () => replicate(values, "mean", random));
    const [low, high] = interval(method, { values, statistic: "mean", replicates, confidence });
    return { values, low, high, center: mean(values), covered: low <= truth && truth <= high };
  }

  // Read a pasted list. Commas separate values, so decimals need a point.
  function parseNumbers(text) {
    const parts = text.split(/[\s,;]+/).filter(Boolean);
    const values = parts.map(Number);
    const wrong = parts.find((_, index) => !Number.isFinite(values[index]));
    if (wrong) return { error: `“${wrong}” is not a number.` };
    if (values.length < 3) return { error: "Add at least three numbers." };
    if (values.length > 500) return { error: "Use at most 500 numbers." };
    if (new Set(values).size < 2) return { error: "Add at least two different numbers, or every resample will look the same." };
    return { values };
  }

  // The position of the replicate that shows how an extreme or ordinary result comes about.
  function pick(replicates, kind) {
    const order = replicates.map((_, index) => index).sort((left, right) => replicates[left].value - replicates[right].value);
    return order[{ lowest: 0, typical: Math.floor(order.length / 2), highest: order.length - 1 }[kind]];
  }

  // The results a reader can guess before the bench shows them.
  const measures = {
    "missing-counters": ({ values, replicates }) => mean(replicates.map(({ indices }) => values.length - new Set(indices).size)),
    "standard-error": ({ replicates }) => deviation(replicates.map((item) => item.value)),
    "observations-inside": (bench) => {
      const [low, high] = interval("percentile", bench);
      return bench.values.filter((value) => low <= value && value <= high).length;
    },
    "studentized-upper": (bench) => interval("studentized", bench)[1],
    misses: ({ trials }) => trials.filter((trial) => !trial.covered).length,
  };
  const measure = (target, bench) => measures[target]({ ...bench, confidence: .95 });

  const api = {
    randomFrom, ascending, mean, deviation, quantile, statistics, drawIndices, replicate,
    normalShare, normalQuantile, interval, populations, experiment, parseNumbers, pick, measure,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  globalThis.ckLabMath = api;
})();
