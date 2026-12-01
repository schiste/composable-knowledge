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

  function checkpoints(view) {
    if (view.presentation !== "apollo11-flight@0.1") return [];
    if (!view.components.some((component) => component.type === "timeline@0.1")) return [];
    if (view.initial_state.place_id || view.initial_state.date_range) return [];
    if (!view.events.every((event) => Object.hasOwn(phases, event.flight_checkpoint?.phase))) return [];
    return [...view.events].sort((a, b) => a.flight_checkpoint.elapsed_seconds - b.flight_checkpoint.elapsed_seconds);
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { checkpoints, clockString, replayPoint, detailLayers };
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
    for (let index = 0; index < 146; index += 1) {
      const star = document.createElementNS(svgNS, "circle");
      star.setAttribute("cx", (random() * 960).toFixed(1));
      star.setAttribute("cy", (random() * 350).toFixed(1));
      star.setAttribute("r", index % 17 === 0 ? "1.35" : "0.6");
      star.setAttribute("opacity", (0.18 + random() * 0.62).toFixed(2));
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
    const scenePhoto = query(".mission-scene-photo");
    const sceneCredit = query(".mission-texture-credit");
    const instruments = query(".mission-instruments");
    const chartMeasure = query(".mission-chart-measure");
    const legTime = query(".mission-leg-time");
    const telemetry = query(".mission-telemetry");
    const reading = query(".mission-reading");
    const story = query(".mission-story");
    const mechanics = query(".mission-explainer");
    const engineering = query(".mission-engineering");
    const pointer = query(".mission-pointer");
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
    let playing = !reducedMotion.matches;
    let scrubbing = false;
    let traceLength = 0;
    let progress = 0;
    let frame = 0;
    let lastFrame;
    let lastArt;
    let depth = 0;
    let readingEvidence = [];
    let sceneImage;
    let readingFade;
    let imageFade;

    seedStars(query(".mission-stars"));
    const previews = new Map(view.media.map((item) => [item.id, services.preview(item)]));
    scenePhoto.addEventListener("error", () => {
      scenePhoto.hidden = true;
      showSceneCredit();
    });
    const moonPhoto = view.media.find((item) => item.id === "moon-return-photo");
    const moonTexture = moonPhoto && previews.get(moonPhoto.id);
    if (moonTexture) query(".mission-moon-texture").setAttribute("href", moonTexture);
    function activeSceneCredit() {
      return (depth < 70 && sceneImage && !scenePhoto.hidden) ? sceneImage : moonTexture && moonPhoto;
    }
    function showSceneCredit() {
      const credit = activeSceneCredit();
      sceneCredit.hidden = !credit;
      sceneCredit.textContent = credit === sceneImage ? "Archival image source" : "Moon texture source";
    }
    sceneCredit.addEventListener("click", () => {
      const credit = activeSceneCredit();
      if (credit) inspect(credit, sceneCredit);
    });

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

    function renderScenePhoto(event) {
      sceneImage = view.media.find((item) => item.event_ids.includes(event.id) && previews.get(item.id));
      const preview = sceneImage && previews.get(sceneImage.id);
      scenePhoto.hidden = !preview;
      if (preview) scenePhoto.src = preview;
      else scenePhoto.removeAttribute("src");
    }

    function renderArchive(event) {
      const photos = query(".mission-photos");
      const radio = query(".mission-radio");
      const archive = query(".mission-archive");
      photos.replaceChildren();
      radio.replaceChildren();
      const available = view.media.filter((item) => item.event_ids.includes(event.id));
      const transmission = event.flight_checkpoint.transmission;
      archive.classList.toggle("mission-with-photo", !!available.length);
      archive.classList.toggle("mission-with-radio", !!transmission);
      photos.hidden = !available.length;
      radio.hidden = !transmission;
      if (!available.length && !transmission) {
        photos.hidden = false;
        photos.append(textElement("p", "No photograph or radio excerpt is linked to this checkpoint.", "mission-empty"));
      }
      for (const item of available) {
        const figure = textElement("figure");
        const preview = previews.get(item.id);
        if (preview) {
          const photo = textElement("img");
          photo.alt = item.alt || item.caption;
          photo.src = preview;
          photo.decoding = "async";
          photo.addEventListener("error", () => photo.replaceWith(textElement("p", "Photograph preview unavailable.", "mission-empty")));
          figure.append(photo);
        } else {
          figure.append(textElement("p", "Photograph preview unavailable. Open its catalogue record for details.", "mission-empty"));
        }
        const caption = textElement("figcaption");
        const details = textElement("div");
        details.append(textElement("p", item.caption, "mission-photo-title"));
        const recorded = services.dateLabel(item.date);
        const credit = [item.credit, recorded && `${recorded} UTC`].filter(Boolean).join(" · ");
        if (credit) details.append(textElement("p", credit, "mission-credit"));
        caption.append(details, recordButton("Photo record", item));
        figure.append(caption);
        photos.append(figure);
      }
      imageFade?.cancel();
      if (!reducedMotion.matches && available.length) {
        imageFade = photos.animate([{ opacity: .7 }, { opacity: 1 }], { duration: 200, easing: "ease-out" });
      }
      if (transmission) {
        const quote = textElement("blockquote");
        quote.append(textElement("p", `“${transmission.text}”`));
        radio.append(
          textElement("p", "Air-to-ground excerpt", "mission-label"),
          quote,
          textElement("p", transmission.speaker, "mission-credit"),
          recordButton("Transcript", { evidence: [transmission.evidence] }),
        );
      }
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
      pointer.setAttribute("transform", `translate(${position.x.toFixed(2)} ${position.y.toFixed(2)})`);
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
      const layers = detailLayers(depth, event.measurements.length, !!guide);
      layout.style.setProperty("--depth", String(depth / 100));
      if (layout.classList.contains("mission-technical") !== layers.engineering) {
        layout.classList.toggle("mission-technical", layers.engineering);
        if (layers.engineering) reading.prepend(engineering, telemetry);
        else reading.append(engineering, telemetry);
      }
      query(".mission-depth").hidden = !guide;
      depthControl.value = String(depth);
      depthControl.style.setProperty("--mission-progress", `${depth}%`);
      depthControl.setAttribute("aria-valuetext", `${depth}% detail${depth === 0 ? ", Story" : depth === 100 ? ", Engineering" : ""}`);
      setText(".mission-depth-value", `${depth}%`);

      const flight = layers.mechanics ? guide.flight : undefined;
      const technical = layers.engineering ? guide.engineering : undefined;
      updateTextLayer(mechanics, flight);
      updateTextLayer(engineering, technical);
      const clock = event.flight_checkpoint;
      const next = events[selected + 1];
      const withInterval = layers.interval && !!next;
      const visible = event.measurements.slice(0, layers.measurements);
      const technicalReadout = technical && guide.engineering_readout;
      const onboard = !technicalReadout && layers.onboard ? visible.shift() : undefined;
      instruments.hidden = !layers.clock;
      chartMeasure.hidden = !onboard && !technicalReadout;
      if (technicalReadout || onboard) {
        chartMeasure.querySelector("dt").textContent = technicalReadout ? technicalReadout.label : onboard.quantity;
        chartMeasure.querySelector("dd").textContent = technicalReadout ? technicalReadout.value : formatMeasurement(onboard);
      }
      legTime.hidden = !withInterval;
      if (withInterval) {
        const following = next.flight_checkpoint;
        const approximate = clock.approximate || following.approximate ? "≈" : "";
        legTime.querySelector("dt").textContent = `Interval to ${next.label}`;
        legTime.querySelector("dd").textContent = approximate + clockString(following.elapsed_seconds - clock.elapsed_seconds);
      }
      telemetry.hidden = !visible.length;
      telemetry.replaceChildren(...visible.map((entry) => {
        const measure = textElement("div");
        measure.append(textElement("dt", entry.quantity), textElement("dd", formatMeasurement(entry)));
        return measure;
      }));
      const narrative = adaptedStory(event) || guide?.story;
      readingEvidence = [narrative, flight, technical, withInterval ? next : undefined].flatMap(record => record?.evidence || []);
      showSceneCredit();
    }

    function renderReading(event, animate = true) {
      const adapted = adaptedStory(event);
      const authored = event.mission_reading?.story;
      const title = story.querySelector("h3");
      const description = story.querySelector("p");
      title.hidden = !!adapted || !authored;
      title.textContent = authored?.title || "";
      description.textContent = adapted?.text || authored?.text || event.description || "";
      description.lang = adapted ? view.language : lang;
      renderDepth(event);
      readingFade?.cancel();
      if (animate && !reducedMotion.matches) {
        readingFade = reading.animate(
          [{ opacity: .7, transform: "translateY(3px)" }, { opacity: 1, transform: "translateY(0)" }],
          { duration: 170, easing: "ease-out" },
        );
      }
    }

    function announceCheckpoint(event, timestamp) {
      live.textContent = `${event.label}. Ground elapsed time ${timestamp}. ${event.flight_checkpoint.stage}.`;
    }

    function renderCheckpoint(announce = true) {
      const current = events[selected];
      const data = current.flight_checkpoint;
      const timestamp = `${data.approximate ? "≈" : ""}${clockString(data.elapsed_seconds)}`;
      setText(".mission-step", `Checkpoint ${String(selected + 1).padStart(2, "0")} / ${String(events.length).padStart(2, "0")}`);
      const eventDate = query(".mission-date");
      eventDate.dateTime = current.date?.from || "";
      eventDate.textContent = current.date ? `${date.format(new Date(`${current.date.from}T00:00:00Z`))} UTC` : "";
      setText("#mission-phase-title", current.label);
      setText(".mission-flight-checkpoint", current.label);
      setText(".mission-clock strong", timestamp);
      setText(".mission-vehicle strong", data.stage);
      renderScenePhoto(current);
      renderReading(current, announce);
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
      renderArchive(current);
      paintProgress();
    }

    function syncPlayback() {
      cancelAnimationFrame(frame);
      lastFrame = undefined;
      const complete = selected === events.length - 1;
      const advancing = playing && !complete && !scrubbing && !document.hidden && !services.sourceDialog.open;
      const status = complete ? "Mission complete" : scrubbing ? "Seeking" : advancing ? "Playing" : "Paused";
      scene.dataset.playing = String(advancing);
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

    function seek(index) {
      if (index < 0 || index >= events.length) return;
      setPosition(index, true);
      if (selected === events.length - 1) playing = false;
      syncPlayback();
    }

    function tick(now) {
      if (lastFrame !== undefined) {
        const elapsed = Math.min(now - lastFrame, 100);
        setPosition(selected + progress + elapsed * Number(replaySpeed.value) / checkpointDuration, true);
      }
      lastFrame = now;
      if (selected === events.length - 1) pause();
      else frame = requestAnimationFrame(tick);
    }

    play.addEventListener("click", () => {
      if (playing) {
        pause();
        return;
      }
      if (selected === events.length - 1) setPosition(0, true);
      playing = true;
      syncPlayback();
    });
    prev.addEventListener("click", () => seek(selected - 1));
    next.addEventListener("click", () => seek(selected + 1));
    reset.addEventListener("click", () => seek(initial));
    range.addEventListener("input", () => {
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
    citation.addEventListener("click", () => {
      const event = events[selected];
      inspect({ evidence: [...event.evidence, ...readingEvidence] }, citation);
    });
    query(".mission-archive").addEventListener("focusin", () => { if (playing && !services.sourceDialog.open) pause(); });
    query('a[href="#mission-archive-title"]').addEventListener("click", pause);
    const applyMotionPreference = () => {
      if (reducedMotion.matches) pause();
      paintProgress();
    };
    document.addEventListener("visibilitychange", syncPlayback);
    services.sourceDialog.addEventListener("close", syncPlayback);
    reducedMotion.addEventListener("change", applyMotionPreference);
    renderCheckpoint(false);
    if (selected === events.length - 1) playing = false;
    syncPlayback();
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", syncPlayback);
      services.sourceDialog.removeEventListener("close", syncPlayback);
      reducedMotion.removeEventListener("change", applyMotionPreference);
      root.replaceChildren();
      root.hidden = true;
    };
  }

  globalThis.ckMission = { mount };
})();
