// SPDX-FileCopyrightText: 2026 Christophe Henner and Composable Knowledge contributors
// SPDX-License-Identifier: MIT

(() => {
  "use strict";

  const BINS = 48;
  const DOT_LIMIT = 40;
  // Interval edges are noisy with fewer replicates, so the interval levels start from this many.
  const READY = 2000;
  const TRIALS = 100;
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
    const passed = new Set();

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

    function counter(value, index) {
      const node = el("li", String(value), "lab-counter");
      node.style.setProperty("--hue", `var(--counter-${index % 8})`);
      return node;
    }

    function resetData() {
      stopWork();
      replicates = [];
      const pilot = math.ascending(Array.from({ length: 1500 }, () => math.replicate(dataset.values, statistic, random).value));
      const margin = (pilot.at(-1) - pilot[0]) * .08 || 1;
      bins = binning([pilot[0] - margin, pilot.at(-1) + margin], spacing(statistic, dataset.values));
      domain = [bins.low, bins.low + bins.width * bins.count];
      const small = dataset.values.length <= 12;
      find(".lab-bag").hidden = !small;
      find(".lab-data-note").textContent = `${dataset.label}, in ${dataset.unit}. ${dataset.note}`;
      if (small) {
        find(".lab-sample").replaceChildren(...dataset.values.map(counter));
        find(".lab-resample").replaceChildren(...dataset.values.map(() => el("li", "", "lab-slot")));
        find(".lab-sample-result").textContent = `${names[statistic]} ${describe(estimate())}`;
        find(".lab-resample-result").textContent = "";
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
        replicates.push({ value, error });
        const missing = values.length - new Set(indices).size;
        find(".lab-resample-result").textContent = `${names[statistic]} ${describe(value)}`;
        announce(`This resample’s ${names[statistic]} is ${describe(value)}. ${missing} of ${values.length} observations never came up.`);
        drawChart(true);
      };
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

    function addMany(count) {
      drawing?.();
      cancelAnimationFrame(filling);
      const goal = replicates.length + count;
      const batch = Math.ceil(count / (still.matches ? 1 : 50));
      const step = () => {
        const stop = Math.min(goal, replicates.length + batch);
        while (replicates.length < stop) replicates.push(math.replicate(dataset.values, statistic, random));
        drawChart();
        if (replicates.length < goal) filling = requestAnimationFrame(step);
        else {
          filling = 0;
          announce(summary(), true);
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
      const height = level === LEVEL.idea ? 170 : 250;
      const base = height - 34;
      const x = (value) => 12 + (value - domain[0]) / (domain[1] - domain[0]) * (width - 24);
      const values = replicates.map((item) => item.value);
      const counts = histogram(values, bins);
      const binWidth = (width - 24) / bins.count;
      const band = level >= LEVEL.interval && replicates.length >= 100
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
          const tall = count / tallest * (base - 34);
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
      if (level === LEVEL.repeat && values.length >= 100) {
        const spread = math.deviation(values);
        const [left, right] = [x(estimate() - spread), x(estimate() + spread)];
        parts.push(svg("path", { class: "lab-spread", d: `M${left} 32v8M${left} 36H${right}M${right} 32v8` }));
      }
      chart.replaceChildren(...parts);

      find(".lab-chart-title").textContent = `The ${names[statistic]} of each resample, in ${dataset.unit}`;
      const entries = [["Resamples", number.format(values.length)]];
      if (level >= LEVEL.repeat && values.length >= 2) entries.push(["Bootstrap standard error", describe(math.deviation(values))]);
      if (level >= LEVEL.interval && statistic === "mean") {
        entries.push(["Formula, s/√n", describe(math.deviation(dataset.values) / Math.sqrt(dataset.values.length))]);
      }
      if (band) entries.push([`${Math.round(confidence * 100)}% percentile interval`, `${describe(band[0])} to ${describe(band[1])}`]);
      readouts(find(".lab-readouts"), entries);
      if (level === LEVEL.compare && !filling) drawMethods();
    }

    function drawMethods() {
      const host = find(".lab-methods");
      if (replicates.length < 100) {
        host.replaceChildren(el("p", "Add 1,000 resamples to compare the intervals."));
        return;
      }
      const rows = METHODS.map(([id, name, note]) => ({
        name, note, range: math.interval(id, { values: dataset.values, statistic, replicates, confidence }),
      }));
      const ends = rows.flatMap((row) => row.range || []);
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
            class: trial.covered ? "lab-trial-line" : "lab-trial-line lab-trial-miss",
            x1: x, x2: x, y1: y(trial.low), y2: y(trial.high), "stroke-width": Math.max(1.5, step * .5),
          });
        }),
        svg("line", { class: "lab-truth", x1: 0, x2: width, y1: y(truth), y2: y(truth) }),
      );
      find(".lab-clipped").hidden = !trials.some((trial) => trial.high > range[1]);
      find(".lab-truth-value").textContent = String(truth);
      const covered = trials.filter((trial) => trial.covered).length;
      readouts(find(".lab-trial-readouts"), [
        ["Experiments", number.format(trials.length)],
        ["Contain the true mean", trials.length ? `${Math.round(100 * covered / trials.length)}%` : "–"],
        ["Should be about", "95%"],
      ]);
    }

    function runTrials() {
      cancelAnimationFrame(trialFrame);
      trials = [];
      const settings = trialSettings();
      const step = () => {
        // Work inside a time budget so the page stays responsive on slow machines.
        const started = performance.now();
        do trials.push(math.experiment(settings, random));
        while (trials.length < TRIALS && performance.now() - started < 14);
        drawTrials();
        if (trials.length < TRIALS) trialFrame = requestAnimationFrame(step);
        else {
          trialFrame = 0;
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
      announce("");
      drawTrials();
    }

    function sourceButton(label, record) {
      const node = button(label, "lab-source");
      node.addEventListener("click", () => services.inspect(record, node));
      return node;
    }

    function drawCheck(lesson) {
      const { check } = lesson;
      find("#lab-check-question").textContent = check.question;
      const feedback = find(".lab-feedback");
      feedback.replaceChildren();
      const choices = check.options.map((option, index) => {
        const choice = button(option, "lab-choice");
        choice.addEventListener("click", () => {
          const right = index === check.answer;
          choices.forEach((other) => other.classList.remove("lab-right", "lab-wrong"));
          choice.classList.add(right ? "lab-right" : "lab-wrong");
          feedback.replaceChildren(el("p", right ? `Yes. ${check.explanation}` : "Not quite. Try the bench again, then pick another answer."));
          if (!right) return;
          feedback.append(sourceButton("Source for this explanation", lesson));
          passed.add(lesson.scene_id);
          drawStops();
        });
        return choice;
      });
      find(".lab-choices").replaceChildren(...choices);
    }

    function drawStops() {
      stops.forEach((stop, index) => {
        const done = passed.has(levels[index].scene_id);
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
      find(".lab-answer").replaceChildren(services.reading(scene, false));
      find(".lab-task span").textContent = lesson.task;
      drawCheck(lesson);
      drawStops();
      const next = levels[level + 1];
      find(".lab-next").hidden = !next;
      if (next) find(".lab-next").textContent = `Continue to ${next.level}`;

      // The first two levels keep one small sample, so only the drawing changes.
      find(".lab-options").hidden = level < LEVEL.interval || level === LEVEL.limits;
      find(".lab-pile").hidden = level === LEVEL.limits;
      find(".lab-compare").hidden = level !== LEVEL.compare;
      find(".lab-trial").hidden = level !== LEVEL.limits;
      find(".lab-data-note").hidden = level === LEVEL.limits;
      for (const node of surface.querySelectorAll("[data-draw]")) node.hidden = level === LEVEL.idea && node.dataset.draw !== "1";
      announce("");
      if (level < LEVEL.interval && (dataset !== view.lab.datasets[0] || statistic !== "mean")) {
        dataset = view.lab.datasets[0];
        statistic = "mean";
        find(".lab-dataset").value = dataset.id;
        find(".lab-statistic").value = statistic;
        resetData();
      }
      if (level === LEVEL.limits) {
        find(".lab-bag").hidden = true;
        drawTrials();
      } else {
        find(".lab-bag").hidden = dataset.values.length > 12;
        drawChart();
        if (level >= LEVEL.interval && replicates.length < READY) addMany(READY - replicates.length);
      }
      if (moved && !still.matches) {
        find(".lab-lesson").animate([{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }],
          { duration: 300, easing: "ease-out" });
      }
      if (moved && services.linkable) history.replaceState(null, "", `#${encodeURIComponent(lesson.scene_id)}`);
    }

    function changeData() {
      dataset = datasets.get(find(".lab-dataset").value);
      statistic = find(".lab-statistic").value;
      resetData();
      addMany(READY);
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
    });
    find(".lab-dataset").addEventListener("change", changeData);
    find(".lab-statistic").addEventListener("change", changeData);
    const confidenceInput = find(".lab-confidence");
    const showConfidence = () => {
      confidence = Number(confidenceInput.value) / 100;
      find(".lab-confidence-value").textContent = `${confidenceInput.value}%`;
    };
    confidenceInput.addEventListener("input", () => {
      showConfidence();
      drawChart();
    });
    showConfidence();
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
      if (level === LEVEL.limits) drawTrials();
      else drawChart();
    });

    root.replaceChildren(surface);
    root.hidden = false;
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
