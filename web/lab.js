// SPDX-FileCopyrightText: 2026 Christophe Henner and Composable Knowledge contributors
// SPDX-License-Identifier: MIT

(() => {
  "use strict";

  const BINS = 48;
  const DOT_LIMIT = 40;
  // Interval edges are noisy with fewer replicates, so the interval levels start from this many.
  const READY = 2000;
  const TRIALS = 100;
  const FILL_TIME = 800;
  const TRIAL_RESAMPLES = 400;
  const LEVEL = { idea: 0, repeat: 1, interval: 2, compare: 3, limits: 4 };
  const METHODS = [
    ["percentile", "Percentile", "The middle of the pile"],
    ["basic", "Basic", "The pile’s edges, reflected around your estimate"],
    ["studentized", "Bootstrap-t", "Each resample scaled by its own standard error"],
    ["corrected", "BCa", "Percentiles shifted for bias and skewness"],
  ];

  // The lab needs its five levels in order. Any other draft reads as linked records.
  function lessons(view) {
    if (view.presentation !== "resampling-lab@0.1" || !view.lab) return [];
    const scenes = new Map((view.scenes || []).map((scene) => [scene.id, scene]));
    const found = view.lab.lessons.filter((lesson) => scenes.has(lesson.scene_id) && Object.hasOwn(LEVEL, lesson.scene_id));
    return found.length === Object.keys(LEVEL).length
      ? found.sort((a, b) => LEVEL[a.scene_id] - LEVEL[b.scene_id]).map((lesson) => ({ ...lesson, scene: scenes.get(lesson.scene_id) }))
      : [];
  }

  // Averages of n whole numbers fall on multiples of 1/n, and medians on halves.
  // Bars that span a whole number of those steps avoid gaps and spikes that are not in the data.
  function spacing(statistic, values) {
    if (!values.every(Number.isInteger)) return 0;
    return { mean: 1 / values.length, median: .5 }[statistic] || 0;
  }

  function binning([low, high], step, limit = BINS) {
    const ideal = (high - low) / limit;
    if (!step) return { low, width: ideal, count: limit };
    const width = Math.ceil(ideal / step) * step;
    const start = Math.floor(low / step) * step - step / 2;
    return { low: start, width, count: Math.ceil((high - start) / width) };
  }

  const binOf = (value, bins) => Math.min(bins.count - 1, Math.max(0, Math.floor((value - bins.low) / bins.width)));

  function histogram(values, bins) {
    const counts = new Array(bins.count).fill(0);
    for (const value of values) counts[binOf(value, bins)] += 1;
    return counts;
  }

  function niceTicks(low, high, count) {
    const rough = (high - low) / count;
    const power = 10 ** Math.floor(Math.log10(rough));
    const step = [1, 2, 5, 10].map((unit) => unit * power).find((unit) => unit >= rough);
    const ticks = [];
    for (let tick = Math.ceil(low / step) * step; tick <= high + step * 1e-9; tick += step) ticks.push(Number(tick.toPrecision(10)));
    return ticks;
  }

  if (typeof module !== "undefined" && module.exports) module.exports = { lessons, spacing, binning, histogram, niceTicks };
  if (typeof document === "undefined") return;

  const math = globalThis.ckLabMath;
  const learn = globalThis.ckLearn;
  const el = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const button = (text, className) => Object.assign(el("button", text, className), { type: "button" });
  const svg = (tag, attributes, text) => {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    if (text) node.textContent = text;
    return node;
  };

  function mount(root, view, services) {
    const levels = lessons(view);
    if (!levels.length) return undefined;
    const surface = document.getElementById("lab-template").content.firstElementChild.cloneNode(true);
    const find = (selector) => surface.querySelector(selector);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const random = Math.random;
    const number = new Intl.NumberFormat(services.labelsLanguage, { maximumFractionDigits: 2 });
    const datasets = new Map(view.lab.datasets.map((dataset) => [dataset.id, dataset]));
    const names = { mean: "average", median: "median", deviation: "standard deviation" };

    let level = 0;
    let dataset = view.lab.datasets[0];
    let statistic = "mean";
    let confidence = .95;
    let replicates = [];
    let bins;
    let domain;
    let drawing;
    let filling = 0;
    let trials = [];
    let trialFrame = 0;
    // Single draws made at this level, and the last resample or experiment the reader opened.
    let draws = 0;
    let opened;
    let marked;
    let shownCase;
    let sketch;
    const activities = [];

    const levelInput = find("#lab-level");
    const status = find(".lab-status");
    const chart = find(".lab-chart");
    const trialChart = find(".lab-trials");
    const describe = (value) => `${number.format(value)}`;
    const estimate = () => math.statistics[statistic](dataset.values);

    find(".lab-title").textContent = view.title;
    find(".lab-title").lang = services.labelsLanguage;
    levelInput.max = String(levels.length - 1);
    const stops = levels.map((lesson, index) => {
      const item = el("li");
      const stop = button(lesson.level);
      stop.addEventListener("click", () => openLevel(index, true));
      item.append(stop);
      find(".lab-levels").append(item);
      return stop;
    });
    for (const item of datasets.values()) find(".lab-dataset").append(new Option(item.label, item.id));
    find(".lab-dataset").append(new Option("Your own numbers", "own"));

    function counter(value, index) {
      const node = el("li", String(value), "lab-counter");
      node.style.setProperty("--hue", `var(--counter-${index % 8})`);
      return node;
    }

    const isSmall = () => dataset.values.length <= 12;

    function resetData() {
      stopWork();
      replicates = [];
      draws = 0;
      opened = marked = undefined;
      const pilot = math.ascending(Array.from({ length: 1500 }, () => math.replicate(dataset.values, statistic, random).value));
      const small = isSmall();
      // A small sample shares the axis with its resamples, so readers can compare the two spreads.
      const shown = small && statistic !== "deviation" ? math.ascending([...pilot, ...dataset.values]) : pilot;
      const margin = (shown.at(-1) - shown[0]) * .05 || 1;
      bins = binning([shown[0] - margin, shown.at(-1) + margin], spacing(statistic, dataset.values));
      domain = [bins.low, bins.low + bins.width * bins.count];
      find(".lab-bag").hidden = !small;
      find(".lab-dataset-note").textContent = `${[dataset.label, dataset.unit].filter(Boolean).join(", in ")}. ${dataset.note}`;
      if (small) {
        find(".lab-sample").replaceChildren(...dataset.values.map(counter));
        for (const list of surface.querySelectorAll(".lab-counters")) list.style.setProperty("--columns", dataset.values.length);
        emptyResample();
        find(".lab-sample-result").textContent = `${names[statistic]} ${describe(estimate())}`;
      }
      drawChart();
    }

    function stopWork() {
      drawing?.();
      drawing = undefined;
      cancelAnimationFrame(filling);
      filling = 0;
      cancelAnimationFrame(trialFrame);
      trialFrame = 0;
    }

    function emptyResample() {
      for (const node of find(".lab-sample").children) node.classList.remove("lab-drawn");
      find(".lab-resample").replaceChildren(...dataset.values.map(() => el("li", "", "lab-slot")));
      find(".lab-resample-name").textContent = "Latest resample";
      find(".lab-resample-result").textContent = "";
    }

    // What the guided steps and guesses can ask about.
    function state() {
      const settings = trialSettings();
      return {
        draws, opened, statistic,
        resamples: replicates.length,
        dataset: dataset.id,
        confidence: Math.round(confidence * 100),
        experiments: trials.length,
        population: settings.population, size: settings.size, method: settings.method,
      };
    }

    function progress() {
      const activity = activities[level];
      if (!activity || drawing || filling || trialFrame) return;
      const current = state();
      activity.steps.update(current);
      const { guess, lesson } = activity;
      if (guess.stage !== "open" && guess.result === undefined && learn.met(lesson.guess.settled_by, current)) {
        guess.reveal(math.measure(lesson.guess.target, { values: dataset.values, statistic, replicates, trials }));
        redraw();
      }
      if (level === levels.length - 1) drawRecap();
    }

    // Results stay covered until the reader has guessed or chosen to skip.
    const covered = () => activities[level]?.guess.stage === "open";

    function redraw() {
      if (level === LEVEL.limits) drawTrials();
      else drawChart();
    }

    // Bring the bench to a goal, using the same controls as the reader.
    function perform(goal) {
      const choose = (selector, value) => {
        const control = find(selector);
        if (value === undefined || control.value === String(value)) return false;
        control.value = value;
        return true;
      };
      const trial = [choose(".lab-population", goal.population), choose(".lab-size", goal.size), choose(".lab-method", goal.method)];
      if (trial.includes(true)) resetTrials();
      const data = [choose(".lab-dataset", goal.dataset), choose(".lab-statistic", goal.statistic)];
      if (data.includes(true)) changeData();
      if (goal.confidence) setConfidence(goal.confidence);
      if (goal.experiments) runTrials();
      if (goal.draws > draws) drawQuickly(goal.draws - draws);
      if (goal.resamples > replicates.length) addMany(goal.resamples - replicates.length);
      if (["miss", "hit"].includes(goal.opened)) openCase(goal.opened);
      else if (goal.opened) openResample(goal.opened);
      progress();
      const bench = find(".lab-bench").getBoundingClientRect();
      if (bench.top > innerHeight * .6 || bench.bottom < innerHeight * .3) {
        find(".lab-bench").scrollIntoView({ behavior: still.matches ? "auto" : "smooth", block: "start" });
      }
    }

    function drawQuickly(count) {
      drawing?.();
      while (count > 1) {
        replicates.push(math.replicate(dataset.values, statistic, random));
        draws += 1;
        count -= 1;
      }
      drawOne();
    }

    // Put any one resample back on the bench, to show which observations produced its result.
    function openResample(kind, index) {
      drawing?.();
      if (!isSmall()) return;
      if (!replicates.length) addMany(level === LEVEL.idea ? 5 : 1000, true);
      marked = index ?? math.pick(replicates, kind);
      opened = kind;
      const { indices, value } = replicates[marked];
      const sources = [...find(".lab-sample").children];
      sources.forEach((node, position) => node.classList.toggle("lab-drawn", indices.includes(position)));
      find(".lab-resample").replaceChildren(...[...indices].sort((left, right) => left - right)
        .map((position) => counter(dataset.values[position], position)));
      find(".lab-resample-name").textContent = kind === "chosen" ? "This resample" : `${kind[0].toUpperCase()}${kind.slice(1)} result`;
      find(".lab-resample-result").textContent = `${names[statistic]} ${describe(value)}`;
      announce(`${listed(indices)} give ${statistic === "mean" ? "an" : "a"} ${names[statistic]} of ${describe(value)}.`);
      drawChart();
      progress();
    }

    function listed(indices) {
      const list = math.ascending(indices.map((index) => dataset.values[index])).map((value) => describe(value));
      return new Intl.ListFormat(services.labelsLanguage).format(list);
    }

    // Draw one by one so the reader sees repeats appear and counters go missing.
    function drawOne() {
      drawing?.();
      const values = dataset.values;
      const indices = math.drawIndices(values.length, random);
      const resample = indices.map((index) => values[index]);
      const slots = [...find(".lab-resample").children];
      const sources = [...find(".lab-sample").children];
      const small = !find(".lab-bag").hidden;
      const timers = [];
      const place = (position) => {
        const node = counter(values[indices[position]], indices[position]);
        slots[position].replaceWith(node);
        slots[position] = node;
        sources[indices[position]].classList.add("lab-drawn");
        return node;
      };
      const finish = () => {
        timers.forEach(clearTimeout);
        drawing = undefined;
        if (small) {
          slots.forEach((slot, position) => { if (slot.classList.contains("lab-slot")) place(position); });
        }
        const value = math.statistics[statistic](resample);
        const error = statistic === "mean" ? math.deviation(resample) / Math.sqrt(resample.length) : null;
        replicates.push({ value, error, indices });
        draws += 1;
        opened = marked = undefined;
        const missing = values.length - new Set(indices).size;
        find(".lab-resample-result").textContent = `${names[statistic]} ${describe(value)}`;
        announce(`This resample’s ${names[statistic]} is ${describe(value)}. ${missing} of ${values.length} observations never came up.`);
        drawChart(true);
        progress();
      };
      find(".lab-resample-name").textContent = "Latest resample";
      if (!small) {
        finish();
        return;
      }
      sources.forEach((node) => node.classList.remove("lab-drawn"));
      slots.forEach((slot, position) => {
        const empty = el("li", "", "lab-slot");
        slot.replaceWith(empty);
        slots[position] = empty;
      });
      find(".lab-resample-result").textContent = "";
      drawing = finish;
      if (still.matches) {
        finish();
        return;
      }
      indices.forEach((index, position) => timers.push(setTimeout(() => {
        const from = sources[index].getBoundingClientRect();
        const node = place(position);
        const to = node.getBoundingClientRect();
        node.animate([
          { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)` },
          { transform: `translate(${(from.left - to.left) * .4}px, ${(from.top - to.top) * .75}px) scale(1.12)`, offset: .5 },
          { transform: "none" },
        ], { duration: 340, easing: "cubic-bezier(.3,.6,.3,1)" });
        if (position === indices.length - 1) timers.push(setTimeout(finish, 360));
      }, position * 170)));
    }

    function addMany(count, atOnce = still.matches) {
      drawing?.();
      cancelAnimationFrame(filling);
      const first = replicates.length;
      const goal = first + count;
      const started = performance.now();
      const keep = isSmall();
      const step = () => {
        // Follow the clock, so the pile fills in the same time on any machine.
        const share = atOnce ? 1 : Math.min(1, (performance.now() - started + 16) / FILL_TIME);
        const stop = first + Math.ceil(count * share);
        while (replicates.length < stop) {
          const { indices, ...result } = math.replicate(dataset.values, statistic, random);
          replicates.push(keep ? { ...result, indices } : result);
        }
        filling = replicates.length < goal ? requestAnimationFrame(step) : 0;
        drawChart();
        if (!filling) {
          announce(summary(), true);
          progress();
        }
      };
      step();
    }

    // Bulk draws repeat what the figures below the chart show, so only screen readers hear them.
    function announce(text, quiet = false) {
      status.classList.toggle("lab-quiet", quiet);
      status.textContent = text;
    }

    function summary() {
      const spread = math.deviation(replicates.map((item) => item.value));
      if (covered()) return `${number.format(replicates.length)} resamples.`;
      return `${number.format(replicates.length)} resamples. The standard error is ${describe(spread)}.`;
    }

    function readouts(target, entries) {
      target.replaceChildren(...entries.map(([label, value]) => {
        const item = el("div");
        item.append(el("dt", label), el("dd", value));
        return item;
      }));
    }

    function drawChart(highlight = false) {
      const width = chart.clientWidth || 640;
      const strip = level >= LEVEL.interval && isSmall() && statistic !== "deviation" ? 20 : 0;
      const height = (level === LEVEL.idea ? 170 : 250) + strip;
      const base = height - 34 - strip;
      const x = (value) => 12 + (value - domain[0]) / (domain[1] - domain[0]) * (width - 24);
      const values = replicates.map((item) => item.value);
      const counts = histogram(values, bins);
      const binWidth = (width - 24) / bins.count;
      const hidden = covered();
      const { guess } = activities[level];
      const wide = level === LEVEL.repeat ? guess.value ?? (guess.stage === "open" ? sketch : undefined) : undefined;
      // Leave room above the pile for the guess.
      const head = wide === undefined ? 34 : 66;
      const band = level >= LEVEL.interval && !hidden && replicates.length >= 100
        ? math.interval("percentile", { values: dataset.values, statistic, replicates, confidence }) : null;
      chart.setAttribute("viewBox", `0 0 ${width} ${height}`);
      const parts = [];
      if (band) parts.push(svg("rect", { class: "lab-band", x: x(band[0]), y: 18, width: Math.max(1, x(band[1]) - x(band[0])), height: base - 18 }));
      if (values.length <= DOT_LIMIT) {
        const piled = new Array(bins.count).fill(0);
        const radius = Math.min(7, Math.max(4, binWidth * .46));
        values.forEach((value, index) => {
          const bin = binOf(value, bins);
          const stack = Math.min(piled[bin]++, Math.floor((base - 30) / (2 * radius)) - 1);
          const newest = highlight && index === values.length - 1;
          parts.push(svg("circle", {
            class: newest ? "lab-dot lab-dot-new" : "lab-dot",
            cx: 12 + (bin + .5) * binWidth, cy: base - radius - 1 - stack * radius * 2, r: radius,
          }));
        });
      } else {
        const tallest = Math.max(...counts);
        counts.forEach((count, bin) => {
          if (!count) return;
          const middle = bins.low + (bin + .5) * bins.width;
          const tall = count / tallest * (base - head);
          const outside = band && (middle < band[0] || middle > band[1]);
          parts.push(svg("rect", {
            class: outside ? "lab-bar lab-bar-tail" : "lab-bar",
            x: 12 + bin * binWidth + .5, y: base - tall, width: Math.max(1, binWidth - 1), height: tall, rx: 1.5,
          }));
        });
      }
      parts.push(svg("line", { class: "lab-axis", x1: 12, x2: width - 12, y1: base, y2: base }));
      for (const tick of niceTicks(...domain, width < 460 ? 5 : 8)) {
        parts.push(svg("line", { class: "lab-axis", x1: x(tick), x2: x(tick), y1: base, y2: base + 5 }),
          svg("text", { class: "lab-tick", x: x(tick), y: base + 20, "text-anchor": "middle" }, number.format(tick)));
      }
      const center = x(estimate());
      parts.push(svg("line", { class: "lab-estimate", x1: center, x2: center, y1: 18, y2: base }),
        svg("text", { class: "lab-estimate-label", x: center, y: 12, "text-anchor": "middle" }, `your ${names[statistic]}, ${describe(estimate())}`));
      const bracket = (spread, y, className) => {
        const [left, right] = [x(estimate() - spread), x(estimate() + spread)];
        return svg("path", { class: className, d: `M${left} ${y - 4}v8M${left} ${y}H${right}M${right} ${y - 4}v8` });
      };
      if (level === LEVEL.repeat) {
        if (wide !== undefined) {
          parts.push(bracket(wide, 50, "lab-spread lab-spread-guess"),
            svg("text", { class: "lab-tick", x: Math.min(x(estimate() + wide) + 8, width - 70), y: 54 }, "your guess"));
        }
        if (!hidden && values.length >= 100) parts.push(bracket(math.deviation(values), 32, "lab-spread"));
      }
      if (level >= LEVEL.interval && isSmall() && statistic !== "deviation") {
        dataset.values.forEach((value, index) => parts.push(svg("circle", {
          class: band && (value < band[0] || value > band[1]) ? "lab-observation lab-observation-out" : "lab-observation",
          cx: x(value), cy: base + 34, r: 6, style: `fill: var(--counter-${index % 8})`,
        })));
      }
      if (marked !== undefined) {
        const at = x(replicates[marked].value);
        parts.push(svg("path", { class: "lab-opened", d: `M${at} ${base}V${base - 26}M${at - 5} ${base - 33}h10l-5 8z` }));
      }
      chart.replaceChildren(...parts);

      find(".lab-chart-title").textContent = `The ${names[statistic]} of each resample${dataset.unit ? `, in ${dataset.unit}` : ""}.${strip ? " The dots underneath are your sample." : ""}`;
      find(".lab-open").hidden = !isSmall() || values.length < 2;
      const entries = [["Resamples", number.format(values.length)]];
      if (level >= LEVEL.repeat && !hidden && values.length >= 2) entries.push(["Bootstrap standard error", describe(math.deviation(values))]);
      if (level >= LEVEL.interval && !hidden && statistic === "mean") {
        entries.push(["Formula, s/√n", describe(math.deviation(dataset.values) / Math.sqrt(dataset.values.length))]);
      }
      if (band) entries.push([`${Math.round(confidence * 100)}% percentile interval`, `${describe(band[0])} to ${describe(band[1])}`]);
      readouts(find(".lab-readouts"), entries);
      if (level === LEVEL.compare && !filling) drawMethods();
    }

    function drawMethods() {
      const host = find(".lab-methods");
      if (covered()) {
        host.replaceChildren(el("p", "Lock in your guess, or skip it, to compare the intervals."));
        return;
      }
      if (replicates.length < 100) {
        host.replaceChildren(el("p", "Add 1,000 resamples to compare the intervals."));
        return;
      }
      const rows = METHODS.map(([id, name, note]) => ({
        name, note, range: math.interval(id, { values: dataset.values, statistic, replicates, confidence }),
      }));
      // The guess is about the average of the first dataset, so it only shows there.
      const made = dataset === view.lab.datasets[0] && statistic === "mean" ? activities[level].guess.value : undefined;
      const ends = rows.flatMap((row) => row.range || []);
      if (made !== undefined) ends.push(made);
      const [low, high] = [Math.min(...ends), Math.max(...ends)];
      const share = (value) => `${3 + 94 * (value - low) / (high - low || 1)}%`;
      host.style.setProperty("--estimate", share(estimate()));
      host.replaceChildren(...rows.map(({ name, note, range }) => {
        const row = el("div", "", "lab-method-row");
        const label = el("p");
        label.append(el("strong", name), el("span", note));
        const track = el("div", "", "lab-track");
        if (range) {
          const bar = el("span", "", "lab-range");
          bar.style.left = share(range[0]);
          bar.style.right = `calc(100% - ${share(range[1])})`;
          track.append(bar);
        }
        if (made !== undefined && name === "Bootstrap-t") {
          const mark = el("span", "", "learn-mark lab-guess-mark");
          mark.style.left = share(made);
          mark.title = `Your guess, ${describe(made)}`;
          track.append(mark);
        }
        const text = range ? `${describe(range[0])} to ${describe(range[1])}` : `Needs a standard error formula for the ${names[statistic]}`;
        row.append(label, track, el("p", text, "lab-range-text"));
        return row;
      }));
    }

    function trialSettings() {
      return {
        population: find(".lab-population").value,
        size: Number(find(".lab-size").value),
        method: find(".lab-method").value,
        resamples: TRIAL_RESAMPLES,
        confidence: .95,
      };
    }

    function drawTrials() {
      const { population } = trialSettings();
      const truth = math.populations[population].mean;
      const width = trialChart.clientWidth || 640;
      const height = 260;
      const range = population === "heavy" ? [0, 9] : population === "skewed" ? [0, 24] : [5, 15];
      const y = (value) => height - 12 - (Math.min(range[1], Math.max(range[0], value)) - range[0]) / (range[1] - range[0]) * (height - 24);
      const step = (width - 20) / TRIALS;
      trialChart.setAttribute("viewBox", `0 0 ${width} ${height}`);
      trialChart.replaceChildren(
        ...trials.map((trial, index) => {
          const x = 10 + (index + .5) * step;
          return svg("line", {
            class: `lab-trial-line${trial.covered ? "" : " lab-trial-miss"}${trial === shownCase ? " lab-trial-open" : ""}`,
            x1: x, x2: x, y1: y(trial.low), y2: y(trial.high), "stroke-width": Math.max(1.5, step * .5),
          });
        }),
        svg("line", { class: "lab-truth", x1: 0, x2: width, y1: y(truth), y2: y(truth) }),
      );
      find(".lab-clipped").hidden = !trials.some((trial) => trial.high > range[1]);
      find(".lab-truth-value").textContent = String(truth);
      const held = trials.filter((trial) => trial.covered).length;
      for (const node of surface.querySelectorAll("[data-case]")) node.disabled = !trials.length;
      readouts(find(".lab-trial-readouts"), [
        ["Experiments", number.format(trials.length)],
        ["Contain the true mean", trials.length ? `${Math.round(100 * held / trials.length)}%` : "–"],
        ["Should be about", "95%"],
      ]);
    }

    // Show the sample behind one interval, so a miss has a visible cause.
    function openCase(kind, index) {
      if (!trials.length) return;
      const found = index === undefined ? trials.filter((trial) => trial.covered === (kind === "hit")) : [trials[index]];
      if (!found.length) {
        announce(`None of these experiments is a ${kind}. Run them again.`);
        return;
      }
      const next = found[(found.indexOf(shownCase) + 1) % found.length];
      shownCase = next;
      opened = next.covered ? "hit" : "miss";
      drawTrials();
      drawCase();
      progress();
    }

    function drawCase() {
      find(".lab-case").hidden = !shownCase;
      if (!shownCase) return;
      const { values: sample, low, high, center, covered: held } = shownCase;
      const truth = math.populations[trialSettings().population].mean;
      const target = find(".lab-case-chart");
      const width = target.clientWidth || 640;
      const ends = math.ascending([...sample, low, high, truth]);
      const margin = (ends.at(-1) - ends[0]) * .04;
      const [from, to] = [ends[0] - margin, ends.at(-1) + margin];
      const x = (value) => 10 + (value - from) / (to - from) * (width - 20);
      target.setAttribute("viewBox", `0 0 ${width} 92`);
      target.replaceChildren(
        svg("rect", { class: held ? "lab-case-bar" : "lab-case-bar lab-case-miss", x: x(low), y: 20, width: Math.max(2, x(high) - x(low)), height: 8, rx: 4 }),
        ...sample.map((value) => svg("circle", { class: "lab-case-dot", cx: x(value), cy: 48, r: 5 })),
        svg("line", { class: "lab-truth", x1: x(truth), x2: x(truth), y1: 8, y2: 60 }),
        svg("line", { class: "lab-axis", x1: 10, x2: width - 10, y1: 64, y2: 64 }),
        ...niceTicks(from, to, width < 460 ? 4 : 8).map((tick) =>
          svg("text", { class: "lab-tick", x: x(tick), y: 82, "text-anchor": "middle" }, number.format(tick))),
      );
      const verdict = held ? `contains the true mean of ${truth}` : `lies entirely ${high < truth ? "below" : "above"} the true mean of ${truth}`;
      find(".lab-case-text").textContent =
        `This sample averages ${describe(center)} and its largest value is ${describe(Math.max(...sample))}. Its interval, ${describe(low)} to ${describe(high)}, ${verdict}.`;
    }

    function clearCase() {
      shownCase = undefined;
      opened = undefined;
      drawCase();
    }

    function runTrials() {
      cancelAnimationFrame(trialFrame);
      clearCase();
      trials = [];
      const settings = trialSettings();
      const step = () => {
        // Work inside a time budget so the page stays responsive on slow machines.
        const started = performance.now();
        do trials.push(math.experiment(settings, random));
        while (trials.length < TRIALS && performance.now() - started < 14);
        drawTrials();
        trialFrame = trials.length < TRIALS ? requestAnimationFrame(step) : 0;
        if (!trialFrame) {
          progress();
          const missed = trials.filter((trial) => !trial.covered).length;
          announce(`${missed} of ${TRIALS} intervals missed the true mean. A 95% interval should miss about 5.`);
        }
      };
      step();
    }

    function resetTrials() {
      cancelAnimationFrame(trialFrame);
      trialFrame = 0;
      trials = [];
      clearCase();
      announce("");
      drawTrials();
    }

    function sourceButton(label, record) {
      const node = button(label, "lab-source");
      node.addEventListener("click", () => services.inspect(record, node));
      return node;
    }

    // Each level keeps its own guess, steps and question, so coming back shows what was done.
    function activityOf(index) {
      if (activities[index]) return activities[index];
      const lesson = levels[index];
      const activity = { lesson, tries: 0, right: false };
      activities[index] = activity;
      activity.guess = learn.guess(lesson.guess, {
        format: describe,
        onChange: (value) => {
          sketch = value;
          if (level === LEVEL.repeat) drawChart();
        },
        onSettle: () => {
          redraw();
          progress();
        },
        onShow: () => perform(lesson.guess.settled_by),
      });
      activity.steps = learn.steps(lesson.steps, { onShow: perform });
      ask(activity);
      return activity;
    }

    function ask(activity) {
      const { check } = activity.lesson.scene;
      activity.check = check && services.check(check, ({ right, tries }) => {
        activity.tries = tries;
        activity.right ||= right;
        drawStops();
        if (level === levels.length - 1) drawRecap();
      });
    }

    function drawRecap() {
      const rows = levels.map((lesson, index) => ({
        title: lesson.level, spec: lesson.guess, guess: activities[index]?.guess,
        tries: activities[index]?.tries, right: activities[index]?.right,
      }));
      find(".lab-recap div").replaceChildren(learn.recap(rows, {
        format: describe,
        onAgain: (index) => {
          if (activities[index]?.right) ask(activities[index]);
          openLevel(index, true);
          const heading = find(".lab-check");
          heading.scrollIntoView({ behavior: still.matches ? "auto" : "smooth", block: "center" });
          heading.querySelector("button")?.focus({ preventScroll: true });
        },
      }));
    }

    function drawStops() {
      stops.forEach((stop, index) => {
        const done = Boolean(activities[index]?.right);
        stop.classList.toggle("lab-passed", done);
        stop.setAttribute("aria-label", `${levels[index].level}${done ? ", question answered" : ""}`);
        if (index === level) stop.setAttribute("aria-current", "step");
        else stop.removeAttribute("aria-current");
      });
    }

    function openLevel(value, moved) {
      stopWork();
      level = value;
      const lesson = levels[level];
      const { scene } = lesson;
      surface.dataset.level = String(level);
      levelInput.value = String(level);
      levelInput.style.setProperty("--level", `${100 * level / (levels.length - 1)}%`);
      levelInput.setAttribute("aria-valuetext", `${lesson.level}: ${scene.title}`);
      find(".lab-lesson-title").textContent = scene.title;
      find("#lab-question").textContent = scene.question;
      for (const node of [find(".lab-lesson-title"), find("#lab-question")]) node.lang = services.narrativeLanguage;
      find(".lab-answer").replaceChildren(services.reading(scene, false, false));
      const activity = activityOf(level);
      sketch = undefined;
      draws = 0;
      opened = marked = undefined;
      find(".lab-guess").replaceChildren(activity.guess.node);
      find(".lab-steps").replaceChildren(activity.steps.node);
      find(".lab-check").replaceChildren(...(activity.check ? [activity.check] : []));
      find(".lab-recap").hidden = level !== levels.length - 1;
      drawStops();
      const next = levels[level + 1];
      find(".lab-next").hidden = !next;
      if (next) find(".lab-next").textContent = `Continue to ${next.level}`;

      find(".lab-options").hidden = level < LEVEL.interval || level === LEVEL.limits;
      find(".lab-pile").hidden = level === LEVEL.limits;
      find(".lab-compare").hidden = level !== LEVEL.compare;
      find(".lab-trial").hidden = level !== LEVEL.limits;
      find(".lab-dataset-note").hidden = level === LEVEL.limits;
      find(".lab-own").hidden = level < LEVEL.interval || level === LEVEL.limits || find(".lab-dataset").value !== "own";
      for (const node of surface.querySelectorAll("[data-draw]")) node.hidden = level === LEVEL.idea && node.dataset.draw !== "1";
      announce("");
      // Every level starts from the small sample, because its answer and guess refer to it.
      setConfidence(95);
      if (dataset !== view.lab.datasets[0] || statistic !== "mean" || find(".lab-dataset").value !== dataset.id) {
        dataset = view.lab.datasets[0];
        statistic = "mean";
        find(".lab-dataset").value = dataset.id;
        find(".lab-statistic").value = statistic;
        find(".lab-own").hidden = true;
        resetData();
      } else {
        emptyResample();
      }
      if (level === LEVEL.limits) {
        find(".lab-bag").hidden = true;
        drawTrials();
      } else {
        find(".lab-bag").hidden = !isSmall();
        drawChart();
        if (level >= LEVEL.interval && replicates.length < READY) addMany(READY - replicates.length);
      }
      progress();
      if (moved && !still.matches) {
        for (const node of [find(".lab-lesson"), find(".lab-practice")]) {
          node.animate([{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }],
            { duration: 300, easing: "ease-out" });
        }
      }
      if (moved && services.linkable) history.replaceState(null, "", `#${encodeURIComponent(lesson.scene_id)}`);
    }

    function changeData() {
      const wanted = find(".lab-dataset").value;
      find(".lab-own").hidden = wanted !== "own";
      if (!datasets.has(wanted)) {
        find("#lab-own-values").focus();
        return;
      }
      dataset = datasets.get(wanted);
      statistic = find(".lab-statistic").value;
      resetData();
      addMany(READY);
    }

    function useOwnNumbers(event) {
      event.preventDefault();
      const { values: own, error } = math.parseNumbers(find("#lab-own-values").value);
      find("#lab-own-error").textContent = error || "";
      find("#lab-own-values").setAttribute("aria-invalid", String(Boolean(error)));
      if (error) return;
      datasets.set("own", { id: "own", label: `Your ${own.length} numbers`, unit: "", note: "", values: own });
      changeData();
    }

    const milestones = find(".lab-history ol");
    for (const event of [...view.events].sort((a, b) => (a.date?.from || "").localeCompare(b.date?.from || ""))) {
      const item = el("li");
      const text = el("p", event.label);
      text.lang = services.labelsLanguage;
      item.append(el("span", event.date?.from.slice(0, 4), "lab-year"), text, sourceButton("Sources", event));
      milestones.append(item);
    }
    for (const source of view.sources) {
      const item = el("li");
      item.append(sourceButton(source.title, { source_ids: [source.id] }));
      find(".lab-history ul").append(item);
    }

    levelInput.addEventListener("input", () => openLevel(Number(levelInput.value), true));
    for (const node of surface.querySelectorAll("[data-draw]")) {
      const count = Number(node.dataset.draw);
      node.addEventListener("click", () => (count === 1 ? drawOne() : addMany(count)));
    }
    find(".lab-clear").addEventListener("click", () => {
      announce("");
      resetData();
      progress();
    });
    find(".lab-own").addEventListener("submit", useOwnNumbers);
    for (const node of surface.querySelectorAll("[data-open]")) node.addEventListener("click", () => openResample(node.dataset.open));
    for (const node of surface.querySelectorAll("[data-case]")) node.addEventListener("click", () => openCase(node.dataset.case));
    // Pointing at a chart is a shortcut. The buttons above reach the same information.
    const across = (event, target) => {
      const box = target.getBoundingClientRect();
      return (event.clientX - box.left) / box.width * target.viewBox.baseVal.width;
    };
    chart.addEventListener("click", (event) => {
      if (!isSmall() || !replicates.length || filling || drawing) return;
      const at = domain[0] + (across(event, chart) - 12) / (chart.viewBox.baseVal.width - 24) * (domain[1] - domain[0]);
      const far = (index) => Math.abs(replicates[index].value - at);
      openResample("chosen", replicates.reduce((best, _, index) => (far(index) < far(best) ? index : best), 0));
    });
    trialChart.addEventListener("click", (event) => {
      if (trialFrame) return;
      const index = Math.floor((across(event, trialChart) - 10) / ((trialChart.viewBox.baseVal.width - 20) / TRIALS));
      if (trials[index]) openCase(undefined, index);
    });
    find(".lab-dataset").addEventListener("change", changeData);
    find(".lab-statistic").addEventListener("change", changeData);
    const confidenceInput = find(".lab-confidence");
    function setConfidence(share) {
      confidenceInput.value = share;
      confidence = share / 100;
      find(".lab-confidence-value").textContent = `${share}%`;
      if (bins) drawChart();
    }
    confidenceInput.addEventListener("input", () => {
      setConfidence(Number(confidenceInput.value));
      progress();
    });
    setConfidence(95);
    find(".lab-run").addEventListener("click", runTrials);
    for (const selector of [".lab-population", ".lab-size", ".lab-method"]) find(selector).addEventListener("change", resetTrials);
    find(".lab-next").addEventListener("click", () => {
      openLevel(level + 1, true);
      find(".lab-header").scrollIntoView({ behavior: still.matches ? "auto" : "smooth" });
      stops[level].focus({ preventScroll: true });
    });

    const linked = () => levels.findIndex((lesson) => `#${encodeURIComponent(lesson.scene_id)}` === location.hash);
    const follow = () => { if (linked() >= 0) openLevel(linked(), false); };
    let width;
    const resize = new ResizeObserver(() => {
      if (surface.clientWidth === width) return;
      width = surface.clientWidth;
      redraw();
      drawCase();
    });

    root.replaceChildren(surface);
    root.hidden = false;
    activityOf(level);
    resetData();
    const focused = levels.findIndex((lesson) => lesson.scene.event_id === view.initial_state?.event_id);
    openLevel(services.linkable && linked() >= 0 ? linked() : Math.max(0, focused), false);
    resize.observe(surface);
    if (services.linkable) window.addEventListener("hashchange", follow);
    return () => {
      stopWork();
      resize.disconnect();
      window.removeEventListener("hashchange", follow);
      root.replaceChildren();
      root.hidden = true;
    };
  }

  globalThis.ckLab = { mount };
})();
