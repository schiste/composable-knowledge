/* SPDX-FileCopyrightText: 2026 Christophe Henner and Composable Knowledge contributors */
/* SPDX-License-Identifier: MIT */

(() => {
  const phases = {
    launch: { art: "saturn", burn: true },
    earth_orbit: { art: "upper" },
    moon_burn: { art: "upper", burn: true },
    outbound: { art: "docked" },
    lunar_orbit: { art: "docked", burn: true },
    lunar_descent: { art: "eagle", burn: true },
    landing: { art: "eagle" },
    moonwalk: { art: "eagle" },
    lunar_ascent: { art: "ascent", burn: true },
    earth_burn: { art: "csm", burn: true },
    reentry: { art: "capsule", burn: true },
    splashdown: { art: "parachute" },
  };
  const phaseOrder = Object.keys(phases);
  const acts = [
    { label: "Earth to Moon", from: "launch", key: ["Saturn V", "S-IVB upper stage", "Columbia and Eagle"] },
    { label: "Lunar orbit and descent", from: "lunar_orbit", key: ["Columbia · lunar orbit", "Eagle · powered descent"] },
    { label: "On the surface", from: "moonwalk", key: ["Eagle ascent stage", "Eagle descent stage and landing legs"] },
    { label: "Return", from: "lunar_ascent", key: ["Eagle ascent stage · rendezvous in lunar orbit", "Columbia command and service modules · departure for Earth", "Columbia command module · reentry and recovery"] },
  ];

  function actForPhase(phase) {
    const index = phaseOrder.indexOf(phase);
    return acts.findLastIndex((act) => phaseOrder.indexOf(act.from) <= index);
  }

  const svgNS = "http://www.w3.org/2000/svg";
  const checkpointDuration = 6200;
  function detailLayers(depth, measurementCount, hasGuide = true) {
    if (!hasGuide) return { clock: true, mechanics: false, onboard: false, engineering: false, interval: false, measurements: measurementCount };
    const measurements = depth < 24 || !measurementCount ? 0
      : Math.min(measurementCount, 1 + Math.floor((depth - 24) * (measurementCount - 1) / 70));
    return {
      clock: depth >= 18,
      mechanics: depth >= 32,
      onboard: depth >= 51 && measurements > 0,
      engineering: depth >= 68,
      interval: depth >= 84,
      measurements,
    };
  }

  const clockString = (seconds) => [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((part, index) => String(part).padStart(index === 0 ? 3 : 2, "0")).join(":");

  function replayPoint(value, last) {
    const cursor = Math.min(last, Math.max(0, value));
    const index = Math.floor(cursor);
    return { index, offset: cursor - index };
  }

  // A shared address such as #landing opens that checkpoint. Other fragments are page anchors.
  function linkedCheckpoint(events, hash) {
    let id;
    try {
      id = decodeURIComponent(hash.replace(/^#/, ""));
    } catch {
      return -1;
    }
    return events.findIndex((event) => event.id === id);
  }

  // The headline readout already shows its own quantity.
  function unrepeatedMeasurements(measurements, readout) {
    return readout?.quantity ? measurements.filter((entry) => entry.quantity !== readout.quantity) : measurements;
  }

  // Between checkpoints the clock is interpolated, so only an exact stop shows an unmarked time.
  function clockBetween(current, following, amount) {
    if (!following || amount <= 0) {
      return { seconds: current.elapsed_seconds, approximate: current.approximate };
    }
    const span = following.elapsed_seconds - current.elapsed_seconds;
    return { seconds: Math.round(current.elapsed_seconds + span * amount), approximate: true };
  }

  function checkpoints(view) {
    if (view.presentation !== "apollo11-flight@0.1") return [];
    if (!view.components.some((component) => component.type === "timeline@0.1")) return [];
    if (view.initial_state.place_id || view.initial_state.date_range) return [];
    if (!view.events.every((event) => Object.hasOwn(phases, event.flight_checkpoint?.phase))) return [];
    return [...view.events].sort((a, b) => a.flight_checkpoint.elapsed_seconds - b.flight_checkpoint.elapsed_seconds);
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      checkpoints, clockString, replayPoint, detailLayers, actForPhase, linkedCheckpoint, unrepeatedMeasurements,
      clockBetween,
    };
  }
  if (typeof document === "undefined") return;

  const textElement = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  };

  function seedStars(container) {
    // Stable positions make exported and embedded versions of the flight chart equivalent.
    let state = 19690716;
    const random = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    };
    for (let index = 0; index < 238; index += 1) {
      const star = document.createElementNS(svgNS, "circle");
      star.setAttribute("cx", (random() * 960).toFixed(1));
      star.setAttribute("cy", (random() * 570 - 110).toFixed(1));
      star.setAttribute("r", index % 17 === 0 ? "1.35" : "0.6");
      star.setAttribute("opacity", (0.18 + random() * 0.62).toFixed(2));
      if (index % 11 === 0) {
        star.setAttribute("class", "mission-twinkle");
        star.style.setProperty("--delay", `${-(index % 7) * .6}s`);
      }
      container.append(star);
    }
  }

  function mount(root, view, services) {
    const events = checkpoints(view);
    if (events.length < 2) return null;
    const template = document.getElementById("mission-template");
    root.replaceChildren(template.content.cloneNode(true));
    root.hidden = false;

    const query = (selector) => root.querySelector(selector);
    const queryAll = (selector) => [...root.querySelectorAll(selector)];
    const layout = query(".mission");
    const scene = query(".mission-scene");
    const sceneCredit = query(".mission-texture-credit");
    const portable = query(".mission-portable");
    const recap = query(".mission-recap");
    const craftLabel = query(".mission-craft-label");
    const vehicleKey = query(".mission-vehicle-key");
    const scenes = new Map((view.scenes || []).map((scene) => [scene.event_id, scene]));
    let sceneReadout;
    const instruments = query(".mission-instruments");
    const chartMeasure = query(".mission-chart-measure");
    const legTime = query(".mission-leg-time");
    const telemetry = query(".mission-telemetry");
    const reading = query(".mission-reading");
    const story = query(".mission-story");
    const mechanics = query(".mission-explainer");
    const engineering = query(".mission-engineering");
    const flightClock = query(".mission-flight-clock");
    const elapsedFill = query(".mission-elapsed-fill");
    const elapsedNow = query(".mission-elapsed-now");
    const follow = query(".mission-follow");
    const range = query("#mission-range");
    const milestoneList = query(".mission-milestones");
    const live = query(".mission-live");
    const prev = query(".mission-prev");
    const next = query(".mission-next");
    const play = query(".mission-play");
    const reset = query(".mission-reset");
    const citation = query(".mission-brief-links .mission-citation");
    const depthControl = query("#mission-depth");
    const depthStops = queryAll("[data-depth]");
    const insight = query(".mission-insight");
    const flightTrace = query(".mission-flight-trace");
    const replaySpeed = query("#mission-speed");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const motion = globalThis.ckMissionMotion.create(scene, {
      still: reducedMotion,
      narrow: window.matchMedia("(max-width: 690px)"),
      onMove: placeCraftLabel,
    });
    const duration = events.at(-1).flight_checkpoint.elapsed_seconds;
    const lang = view.labels_language;
    const number = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 });
    const date = new Intl.DateTimeFormat(lang, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
    const paths = new Map(queryAll("[data-arrival]").map((path) => [
      path.dataset.arrival, { path, length: path.getTotalLength() },
    ]));
    const rawPositions = new Map([["launch", { x: 134, y: 165 }]]);
    for (const [phase, { path, length }] of paths) rawPositions.set(phase, path.getPointAtLength(length));
    let selected = Math.max(0, events.findIndex((event) => event.id === view.initial_state.event_id));
    const initial = selected;
    const linked = services.linkable ? linkedCheckpoint(events, location.hash) : -1;
    if (linked >= 0) selected = linked;
    const waiting = () => services.waiting(scenes.get(events[selected].id));
    let playing = !reducedMotion.matches && linked < 0 && !waiting();
    let scrubbing = false;
    let traceLength = 0;
    let progress = 0;
    let frame = 0;
    let lastFrame;
    let lastArt;
    let depth = 0;
    let readingEvidence = [];
    let following = true;
    let arrivalTimer;
    let entrances = [];

    seedStars(query(".mission-stars"));
    const moonPhoto = view.media.find((item) => item.id === "moon-return-photo");
    const moonTexture = moonPhoto && services.preview(moonPhoto);
    if (moonTexture) {
      query(".mission-moon-texture").setAttribute("href", moonTexture);
      sceneCredit.hidden = false;
      sceneCredit.addEventListener("click", () => inspect(moonPhoto, sceneCredit));
    }

    function setText(selector, text) {
      query(selector).textContent = text;
    }

    function inspect(record, trigger) {
      services.inspect(record, trigger);
      syncPlayback();
    }

    function recordButton(label, record, className = "mission-citation") {
      const button = textElement("button", label, className);
      button.type = "button";
      button.addEventListener("click", () => inspect(record, button));
      return button;
    }

    const actNav = query(".mission-acts ol");
    const actButtons = acts.map((act, index) => {
      const first = events.findIndex((event) => actForPhase(event.flight_checkpoint.phase) === index);
      if (first < 0) return null;
      const scene = events.findIndex((event) => actForPhase(event.flight_checkpoint.phase) === index && scenes.has(event.id));
      const item = textElement("li");
      const node = textElement("button", act.label);
      node.type = "button";
      node.addEventListener("click", () => seek(scene >= 0 ? scene : first));
      item.append(node);
      actNav.append(item);
      return node;
    });

    const milestones = events.map((event, index) => {
      const item = textElement("li");
      const node = textElement("button", "", "mission-milestone");
      node.type = "button";
      node.append(
        textElement("span", String(index + 1).padStart(2, "0"), "mission-milestone-number"),
        textElement("span", event.label, "mission-milestone-label"),
      );
      node.addEventListener("click", () => seek(index));
      item.append(node);
      milestoneList.append(item);
      return node;
    });
    const points = events.map((event, index) => {
      const position = rawPositions.get(event.flight_checkpoint.phase);
      const marker = document.createElementNS(svgNS, "g");
      marker.setAttribute("transform", `translate(${position.x} ${position.y})`);
      const node = document.createElementNS(svgNS, "circle");
      node.setAttribute("r", index === 0 ? "4" : "3.4");
      const hitArea = document.createElementNS(svgNS, "circle");
      hitArea.setAttribute("class", "mission-hit-area");
      hitArea.setAttribute("r", "10");
      const label = document.createElementNS(svgNS, "title");
      label.textContent = event.label;
      marker.append(node, hitArea, label);
      // Each graphical stop has a full-size, keyboard-operable timeline button.
      marker.addEventListener("click", () => seek(index));
      query(".mission-nodes").append(marker);
      return node;
    });
    range.max = String(events.length - 1);

    // The control above spaces stops evenly. This scale keeps their documented times.
    const share = (seconds) => `${(100 * seconds / duration).toFixed(3)}%`;
    const ticks = events.map((event) => {
      const tick = textElement("span", "", "mission-elapsed-tick");
      tick.style.left = share(event.flight_checkpoint.elapsed_seconds);
      return tick;
    });
    query(".mission-elapsed-scale").append(...ticks);
    for (let day = 0; day * 86400 < duration; day += 1) {
      const label = textElement("span", String(day));
      label.style.left = share(day * 86400);
      query(".mission-elapsed-days").append(label);
    }

    const narrative = query(".mission-narrative");
    for (const block of view.narrative) {
      const account = textElement("div", "", "mission-account-block");
      const prose = textElement("p", block.text);
      prose.lang = view.language;
      account.append(prose);
      if (block.source_ids?.length) account.append(recordButton("Sources", block));
      narrative.append(account);
    }
    const sourceList = query(".mission-source-index ul");
    for (const source of view.sources) {
      const item = textElement("li");
      item.append(recordButton(source.title, { source_ids: [source.id] }));
      sourceList.append(item);
    }

    function renderArchive(event) {
      const photos = query(".mission-photos");
      const radio = query(".mission-radio");
      photos.replaceChildren();
      radio.replaceChildren();
      const scene = scenes.get(event.id);
      const bound = view.media.find((item) => item.id === scene?.media?.media_id);
      const linked = bound || view.media.find((item) => item.event_ids.includes(event.id));
      const transmission = event.flight_checkpoint.transmission;
      photos.hidden = !linked;
      if (linked) photos.append(services.media(linked, bound ? scene.media.role : "event_evidence"));
      else if (!transmission) {
        photos.hidden = false;
        photos.append(textElement("p", "No photograph or radio excerpt is linked to this checkpoint.", "mission-empty"));
      }
      if (transmission) {
        const quote = textElement("blockquote");
        const spoken = textElement("p");
        `“${transmission.text}”`.split(" ").forEach((word, index) => {
          const node = textElement("span", word, "mission-word");
          node.style.setProperty("--word", index);
          spoken.append(node, " ");
        });
        quote.append(spoken);
        const get = Number.isFinite(transmission.elapsed_seconds) ? ` · ${clockString(transmission.elapsed_seconds)} GET` : "";
        radio.append(
          textElement("p", "Air-to-ground excerpt", "mission-label"),
          quote,
          textElement("p", transmission.speaker + get, "mission-credit"),
          recordButton("Transcript source", { evidence: [transmission.evidence] }),
        );
      }
      updateArchive(event);
    }

    function updateArchive(event) {
      const radio = query(".mission-radio");
      const available = !!event.flight_checkpoint.transmission;
      radio.hidden = !available || depth < 44;
      const hint = query(".mission-transcript-note");
      hint.hidden = !available || depth >= 44 || !query(".mission-photos").hidden;
    }

    function placeCraftLabel({ x, y, size }) {
      const width = Number(craftLabel.firstElementChild.getAttribute("width"));
      const left = x > 640 ? x - width - 42 * size : x + 42 * size;
      const top = y < 60 ? y + 21 : y - 52;
      craftLabel.setAttribute("transform", `translate(${Math.min(950 - width, Math.max(10, left)).toFixed(2)} ${top.toFixed(2)})`);
    }

    function paintActs() {
      acts.forEach((act, index) => {
        const stops = events.flatMap((event, stop) => actForPhase(event.flight_checkpoint.phase) === index ? [stop] : []);
        if (!stops.length) return;
        const complete = selected === events.length - 1;
        const amount = complete ? 1 : (selected + progress - stops[0]) / stops.length;
        actButtons[index].style.setProperty("--act-progress", Math.min(1, Math.max(0, amount)).toFixed(3));
      });
    }

    // Effects play during replay and briefly after a direct jump, then rest.
    function showArrival() {
      clearTimeout(arrivalTimer);
      scene.dataset.live = "true";
      arrivalTimer = setTimeout(() => { scene.dataset.live = scene.dataset.playing; }, 2800);
    }

    function enter() {
      for (const entrance of entrances) entrance.cancel();
      const rise = [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }];
      const image = query(".mission-photos img");
      entrances = reducedMotion.matches ? [] : [
        query("#mission-phase-title").animate(rise, { duration: 380, easing: "cubic-bezier(.2,.7,.2,1)" }),
        ...[portable, reading].map((node) => node.animate(rise,
          { duration: 420, delay: 90, fill: "backwards", easing: "cubic-bezier(.2,.7,.2,1)" })),
        ...(image ? [image.animate(
          [{ opacity: .2, transform: "scale(1.05)" }, { opacity: 1, transform: "none" }],
          { duration: 900, easing: "cubic-bezier(.2,.7,.2,1)" })] : []),
      ];
    }

    function paintProgress() {
      const phase = events[selected].flight_checkpoint.phase;
      const upcoming = events[selected + 1]?.flight_checkpoint.phase;
      // Ease into and out of each documented checkpoint on the schematic path.
      const amount = reducedMotion.matches ? 0 : progress * progress * (3 - 2 * progress);
      const position = traceLength
        ? flightTrace.getPointAtLength(traceLength * amount)
        : rawPositions.get(phase);
      range.value = String(selected + progress);
      range.style.setProperty("--mission-progress", `${Number(range.value) * 100 / (events.length - 1)}%`);
      flightTrace.style.strokeDashoffset = String(1 - amount);
      const current = events[selected].flight_checkpoint;
      const time = clockBetween(current, events[selected + 1]?.flight_checkpoint, amount);
      flightClock.textContent = `${time.approximate ? "≈" : ""}${clockString(time.seconds)}`;
      elapsedFill.style.width = elapsedNow.style.left = share(time.seconds);
      ticks.forEach((tick, index) => tick.classList.toggle("mission-tick-reached", index <= selected));
      paintActs();
      motion.aim({
        phase, upcoming, amount, craft: { x: position.x, y: position.y },
        elapsed: time.seconds, duration, orbit: selected + amount, follow: following,
        direct: playing || scrubbing,
      });
      let art = phases[phase].art;
      const staging = phase === "launch" && upcoming === "earth_orbit" && amount > .16;
      if (staging && amount > .84) art = "upper";
      scene.classList.toggle("mission-staging-one", staging);
      scene.classList.toggle("mission-staging-two", staging && amount > .66);
      if (lastArt !== art) {
        scene.dataset.art = art;
        lastArt = art;
      }
    }

    function adaptedStory(event) {
      return view.narrative.find((block) => block.lineage === "adapted_from_claims"
        && block.claim_ids?.some((id) => event.claim_ids.includes(id)));
    }

    function updateTextLayer(element, note) {
      element.hidden = !note;
      if (!note) return;
      element.querySelector("h3").textContent = note.title;
      element.querySelector(".mission-layer-text").textContent = note.text;
    }

    function formatMeasurement(entry) {
      return `${number.format(entry.value)} ${entry.unit}`;
    }

    function renderDepth(event) {
      const guide = event.mission_reading;
      const scene = scenes.get(event.id);
      const layers = detailLayers(depth, event.measurements.length, !!guide);
      const atEngineering = depth >= 68;
      if (sceneReadout) {
        sceneReadout.hidden = !atEngineering;
        if (atEngineering && portable.firstElementChild !== sceneReadout) portable.prepend(sceneReadout);
        if (!atEngineering && portable.lastElementChild !== sceneReadout) portable.append(sceneReadout);
      }
      vehicleKey.hidden = !layers.mechanics;
      layout.style.setProperty("--depth", String(depth / 100));
      if (layout.classList.contains("mission-technical") !== layers.engineering) {
        layout.classList.toggle("mission-technical", layers.engineering);
        if (layers.engineering) reading.prepend(engineering, telemetry);
        else reading.append(engineering, telemetry);
      }
      query(".mission-depth").hidden = !guide && !scene?.readout;
      depthControl.value = String(depth);
      depthControl.style.setProperty("--mission-progress", `${depth}%`);
      depthControl.setAttribute("aria-valuetext", `${depth}% detail${depth === 0 ? ", Story" : depth === 100 ? ", Engineering" : ""}`);
      setText(".mission-depth-value", `${depth}%`);

      const flight = layers.mechanics ? guide?.flight : undefined;
      const technical = layers.engineering ? guide?.engineering : undefined;
      updateTextLayer(mechanics, flight);
      updateTextLayer(engineering, technical);
      const clock = event.flight_checkpoint;
      const next = events[selected + 1];
      const withInterval = layers.interval && !!next;
      const recorded = atEngineering ? unrepeatedMeasurements(event.measurements, scene?.readout) : event.measurements;
      const visible = recorded.slice(0, layers.measurements);
      const technicalReadout = !scene?.readout && technical && guide.engineering_readout;
      const onboard = !technicalReadout && layers.onboard ? visible.shift() : undefined;
      instruments.hidden = !layers.clock && !event.mission_reading?.insight;
      query(".mission-clock").hidden = !layers.clock;
      chartMeasure.hidden = !onboard && !technicalReadout;
      if (technicalReadout || onboard) {
        chartMeasure.querySelector("dt").textContent = technicalReadout ? technicalReadout.label : onboard.quantity;
        chartMeasure.querySelector("dd").textContent = technicalReadout ? technicalReadout.value : formatMeasurement(onboard);
      }
      legTime.hidden = !withInterval;
      instruments.querySelector("dl").hidden = !layers.clock && !withInterval && chartMeasure.hidden;
      if (withInterval) {
        const following = next.flight_checkpoint;
        const approximate = clock.approximate || following.approximate ? "≈" : "";
        legTime.querySelector("dt").textContent = `Interval to ${next.label}`;
        legTime.querySelector("dd").textContent = approximate + clockString(following.elapsed_seconds - clock.elapsed_seconds);
      }
      telemetry.hidden = !visible.length;
      query(".mission-measurement-gap").hidden = !atEngineering || Boolean(scene?.readout || technicalReadout || visible.length || onboard);
      telemetry.replaceChildren(...visible.map((entry) => {
        const measure = textElement("div");
        measure.append(textElement("dt", entry.quantity), textElement("dd", formatMeasurement(entry)));
        return measure;
      }));
      const narrative = scene?.answer || adaptedStory(event) || guide?.story;
      readingEvidence = [narrative, flight, technical, scene?.readout, withInterval ? next : undefined]
        .flatMap(record => record?.evidence || []);
      updateArchive(event);
    }

    function renderReading(event) {
      const adapted = adaptedStory(event);
      const authored = event.mission_reading?.story;
      const scene = scenes.get(event.id);
      story.hidden = Boolean(scene);
      portable.replaceChildren();
      sceneReadout = undefined;
      if (scene) {
        portable.append(services.reading(scene, false));
        if (scene.readout) {
          sceneReadout = services.readout(scene.readout);
          portable.append(sceneReadout);
        }
      }
      const title = story.querySelector("h3");
      const description = story.querySelector("p");
      title.hidden = !!adapted || !authored;
      title.textContent = authored?.title || "";
      description.textContent = adapted?.text || authored?.text || event.description || "";
      description.lang = adapted ? view.language : lang;
      renderDepth(event);
      renderRecap();
    }

    function renderRecap() {
      const summary = selected === events.length - 1 && services.recap((id) => {
        const index = events.findIndex((event) => event.id === id);
        seek(index);
        renderReading(events[index]);
      });
      recap.replaceChildren(...(summary ? [summary] : []));
    }

    function announceCheckpoint(event, timestamp) {
      live.textContent = `${event.label}. Ground elapsed time ${timestamp}. ${event.flight_checkpoint.stage}.`;
    }

    function renderCheckpoint(announce = true) {
      const current = events[selected];
      const data = current.flight_checkpoint;
      const timestamp = `${data.approximate ? "≈" : ""}${clockString(data.elapsed_seconds)}`;
      const chapter = actForPhase(data.phase);
      const sourceScene = scenes.get(current.id);
      setText(".mission-step", sourceScene?.title || acts[chapter].label);
      query(".mission-step").lang = (sourceScene ? view.language : lang) || "en";
      actButtons.forEach((element, index) => {
        if (element) element.setAttribute("aria-current", index === chapter ? "step" : "false");
      });
      const key = vehicleKey.querySelector("ul");
      key.replaceChildren(...acts[chapter].key.map((label) => textElement("li", label)));
      setText(".mission-craft-act", acts[chapter].label);
      const compact = current.label.length > 29 ? current.label.slice(0, 27) + "…" : current.label;
      setText(".mission-craft-step", compact);
      craftLabel.firstElementChild.setAttribute("width", String(Math.max(142, 6.7 * compact.length + 36, 7.8 * acts[chapter].label.length + 24)));
      const eventDate = query(".mission-date");
      eventDate.dateTime = current.date?.from || "";
      eventDate.textContent = current.date ? `${date.format(new Date(`${current.date.from}T00:00:00Z`))} UTC` : "";
      setText("#mission-phase-title", sourceScene?.question || current.label);
      query("#mission-phase-title").lang = (sourceScene ? view.language : lang) || "en";
      setText(".mission-flight-checkpoint", current.label);
      setText(".mission-clock strong", timestamp);
      setText(".mission-vehicle strong", data.stage);
      renderArchive(current);
      renderReading(current);
      if (announce) enter();
      const fieldNote = current.mission_reading?.insight;
      insight.hidden = !fieldNote;
      setText(".mission-insight summary strong", fieldNote?.title || "");
      setText(".mission-insight p", fieldNote?.text || "");
      scene.dataset.burn = String(!!phases[data.phase].burn);
      scene.dataset.phase = data.phase;
      range.setAttribute("aria-valuetext", `${current.label}, checkpoint ${selected + 1} of ${events.length}`);
      prev.setAttribute("aria-disabled", String(selected === 0));
      next.setAttribute("aria-disabled", String(selected === events.length - 1));
      const selectedPhase = phaseOrder.indexOf(data.phase);
      for (const [phase, { path }] of paths) {
        const reached = phaseOrder.indexOf(phase);
        path.classList.toggle("mission-reached", reached <= selectedPhase);
      }
      const upcoming = events[selected + 1]?.flight_checkpoint.phase;
      const nextPath = phaseOrder.indexOf(upcoming) === selectedPhase + 1 ? paths.get(upcoming)?.path : null;
      let trace = nextPath?.getAttribute("d") || "";
      if (upcoming && !nextPath) {
        const start = rawPositions.get(data.phase);
        const end = rawPositions.get(upcoming);
        trace = `M${start.x} ${start.y} L${end.x} ${end.y}`;
      }
      flightTrace.setAttribute("d", trace);
      traceLength = trace ? flightTrace.getTotalLength() : 0;
      milestones.forEach((milestone, index) => {
        milestone.setAttribute("aria-current", index === selected ? "step" : "false");
        points[index].classList.toggle("mission-point-active", index === selected);
      });
      const selectedButton = milestones[selected];
      const clip = milestoneList.getBoundingClientRect();
      const item = selectedButton.getBoundingClientRect();
      if (item.left < clip.left) milestoneList.scrollLeft -= clip.left - item.left;
      if (item.right > clip.right) milestoneList.scrollLeft += item.right - clip.right;
      if (announce) announceCheckpoint(current, timestamp);
      paintProgress();
    }

    function syncPlayback() {
      cancelAnimationFrame(frame);
      lastFrame = undefined;
      const complete = selected === events.length - 1;
      const advancing = playing && !complete && !scrubbing && !document.hidden && !services.sourceDialog.open;
      const status = complete ? "Mission complete" : scrubbing ? "Seeking" : advancing ? "Playing" : waiting() ? "Your turn to guess" : "Paused";
      scene.dataset.playing = String(advancing);
      clearTimeout(arrivalTimer);
      scene.dataset.live = String(advancing);
      scene.dataset.complete = String(complete);
      setText(".mission-playback-status", status);
      setText(".mission-play-icon", complete ? "↻" : playing ? "Ⅱ" : "▶");
      setText(".mission-play-label", complete ? "Replay" : playing ? "Pause" : "Play");
      if (advancing) frame = requestAnimationFrame(tick);
    }

    function pause() {
      playing = false;
      syncPlayback();
    }

    function setPosition(value, announce) {
      const next = replayPoint(value, events.length - 1);
      const changed = selected !== next.index;
      selected = next.index;
      progress = next.offset;
      if (changed) renderCheckpoint(announce);
      else paintProgress();
    }

    // Record deliberate stops only, so playback leaves the address alone.
    function shareCheckpoint() {
      if (services.linkable) history.replaceState(null, "", `#${encodeURIComponent(events[selected].id)}`);
    }

    function seek(index) {
      if (index < 0 || index >= events.length) return;
      playing = false;
      setPosition(index, true);
      syncPlayback();
      if (!reducedMotion.matches) showArrival();
      shareCheckpoint();
    }

    function followLink() {
      const index = linkedCheckpoint(events, location.hash);
      if (index >= 0) seek(index);
    }

    function tick(now) {
      if (lastFrame !== undefined) {
        const elapsed = Math.min(now - lastFrame, 100);
        const from = selected;
        setPosition(selected + progress + elapsed * Number(replaySpeed.value) / checkpointDuration, true);
        // Arriving at an open guess hands over to the reader. Play moves on without an answer.
        if (selected !== from && waiting()) {
          setPosition(selected, true);
          pause();
          showArrival();
          return;
        }
      }
      lastFrame = now;
      if (selected === events.length - 1) {
        pause();
        showArrival();
      } else frame = requestAnimationFrame(tick);
    }

    play.addEventListener("click", () => {
      if (playing) {
        pause();
        shareCheckpoint();
        return;
      }
      if (selected === events.length - 1) setPosition(0, true);
      playing = true;
      syncPlayback();
    });
    prev.addEventListener("click", () => seek(selected - 1));
    next.addEventListener("click", () => seek(selected + 1));
    reset.addEventListener("click", () => seek(initial));
    follow.addEventListener("click", () => {
      following = !following;
      follow.setAttribute("aria-pressed", String(following));
      paintProgress();
    });
    range.addEventListener("input", () => {
      playing = false;
      scrubbing = true;
      setPosition(Number(range.value), false);
      syncPlayback();
    });
    function endScrub() {
      if (!scrubbing) return;
      scrubbing = false;
      if (selected === events.length - 1) playing = false;
      announceCheckpoint(events[selected], query(".mission-clock strong").textContent);
      syncPlayback();
      shareCheckpoint();
    }
    for (const event of ["change", "pointercancel", "blur"]) range.addEventListener(event, endScrub);
    range.addEventListener("keydown", (event) => {
      const stops = { ArrowLeft: selected - 1, ArrowDown: selected - 1,
        ArrowRight: selected + 1, ArrowUp: selected + 1, Home: 0, End: events.length - 1 };
      if (!Object.hasOwn(stops, event.key)) return;
      event.preventDefault();
      seek(stops[event.key]);
    });
    function changeDepth(level) {
      if (playing) pause();
      depth = level;
      renderDepth(events[selected]);
    }
    depthControl.addEventListener("input", () => changeDepth(Number(depthControl.value)));
    for (const stop of depthStops) stop.addEventListener("click", () => changeDepth(Number(stop.dataset.depth)));
    insight.querySelector("summary").addEventListener("click", () => { if (!insight.open) pause(); });
    insight.querySelector("button").addEventListener("click", (event) => {
      const note = events[selected].mission_reading?.insight;
      if (note) inspect(note, event.currentTarget);
    });
    layout.addEventListener("ck-practice", () => {
      pause();
      renderRecap();
    });
    citation.addEventListener("click", () => {
      const event = events[selected];
      inspect({ evidence: [...event.evidence, ...readingEvidence] }, citation);
    });
    for (const selector of [".mission-archive", ".mission-brief", ".mission-milestones", ".mission-acts", ".mission-instruments"]) {
      query(selector).addEventListener("focusin", () => {
        if (playing && !services.sourceDialog.open) pause();
      });
    }
    const applyMotionPreference = () => {
      if (reducedMotion.matches) pause();
      paintProgress();
    };
    document.addEventListener("visibilitychange", syncPlayback);
    services.sourceDialog.addEventListener("close", syncPlayback);
    reducedMotion.addEventListener("change", applyMotionPreference);
    if (services.linkable) window.addEventListener("hashchange", followLink);
    renderCheckpoint(false);
    if (selected === events.length - 1) playing = false;
    syncPlayback();
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(arrivalTimer);
      motion.stop();
      document.removeEventListener("visibilitychange", syncPlayback);
      services.sourceDialog.removeEventListener("close", syncPlayback);
      reducedMotion.removeEventListener("change", applyMotionPreference);
      window.removeEventListener("hashchange", followLink);
      root.replaceChildren();
      root.hidden = true;
    };
  }

  globalThis.ckMission = { mount };
})();
