// SPDX-FileCopyrightText: 2026 Christophe Henner and Composable Knowledge contributors
// SPDX-License-Identifier: MIT

(() => {
  "use strict";

  const WIDTH = 1000;
  const HEIGHT = 450;
  const PLAYBACK_INTERVAL = 5600;
  const TRAVEL_TIME = 1300;
  const mod = (value, divisor) => ((value % divisor) + divisor) % divisor;
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

  function checkpoints(view) {
    const { date_range, place_id, event_id } = view.initial_state || {};
    if (view.presentation !== "checkpoint-journey@0.1" || date_range || place_id ||
      !view.components.some((component) => component.type === "timeline@0.1")) return [];
    const dated = view.events.filter((event) => event.date?.from && event.date?.through)
      .sort((left, right) => left.date.from.localeCompare(right.date.from));
    if (dated.length < 2 || (event_id && !dated.some((event) => event.id === event_id))) return [];
    return dated;
  }

  function plotted(place) {
    const point = place.coordinates;
    return point && Number.isFinite(point.longitude) && Number.isFinite(point.latitude) &&
      Math.abs(point.longitude) <= 180 && Math.abs(point.latitude) <= 90;
  }

  function projection(points) {
    const longitudes = points.map((point) => point.longitude).sort((a, b) => a - b);
    let gap = -1;
    let start = longitudes[0];
    for (let index = 0; index < longitudes.length; index += 1) {
      const next = index === longitudes.length - 1 ? longitudes[0] + 360 : longitudes[index + 1];
      if (next - longitudes[index] > gap) {
        start = next;
        gap = next - longitudes[index];
      }
    }
    const longitudeSpan = 360 - gap;
    const latitudes = points.map((point) => point.latitude);
    const minLat = Math.min(...latitudes);
    const maxLat = Math.max(...latitudes);
    const width = Math.min(360, Math.max(12, longitudeSpan * 1.45, (maxLat - minLat) * 2.85));
    const height = Math.min(180, Math.max(width * HEIGHT / WIDTH, (maxLat - minLat) * 1.12));
    const horizontalCenter = mod(start + longitudeSpan / 2 + 180, 360) - 180;
    const west = horizontalCenter - width / 2;
    const north = clamp((minLat + maxLat) / 2 + height / 2, -90 + height, 90);
    const scale = WIDTH / width;
    const verticalScale = HEIGHT / height;
    const longitude = (value) => horizontalCenter + mod(value - horizontalCenter + 180, 360) - 180;
    const x = (value) => (value - west) * scale;
    const y = (value) => (north - value) * verticalScale;
    const point = ({ longitude: lon, latitude: lat }) => [x(longitude(lon)), y(lat)];
    return { point, longitude, x, y, west, north, width, height, scale, verticalScale };
  }

  function checkpointLinks(pointsByEvent) {
    return pointsByEvent.slice(1).flatMap((points, index) => {
      const previous = pointsByEvent[index];
      if (previous.length !== 1 || points.length !== 1 || previous[0].id === points[0].id) return [];
      return [{ from: previous[0].coordinates, to: points[0].coordinates, index: index + 1 }];
    });
  }

  // Links take the short way around the globe. Each is drawn three times so it shows on either side of a wrapped map.
  function mapLink(project, from, to, amount = 1) {
    const left = project.longitude(from.longitude);
    const [right, latitude] = alongLink(project, from, to, amount);
    return [-360, 0, 360].map((shift) =>
      `M${project.x(left + shift)},${project.y(from.latitude)} L${project.x(right + shift)},${project.y(latitude)}`
    ).join(" ");
  }

  function alongLink(project, from, to, amount) {
    const left = project.longitude(from.longitude);
    const span = mod(to.longitude - left + 180, 360) - 180;
    return [left + span * amount, from.latitude + (to.latitude - from.latitude) * amount];
  }

  // Only a step to a neighbouring checkpoint is a journey. Any other change is a jump.
  function legBetween(links, previous, index) {
    const link = links.find((item) => item.index === Math.max(previous, index));
    if (!link || Math.abs(index - previous) !== 1) return undefined;
    return { link, forward: index > previous };
  }

  function markerPosition(anchor, previous) {
    const offsets = [[0, 0], [76, 0], [-76, 0], [0, -76], [0, 76], [55, -55], [-55, -55], [55, 55], [-55, 55]];
    const options = offsets.map(([x, y]) => [clamp(anchor[0] + x, 28, WIDTH - 28), clamp(anchor[1] + y, 28, HEIGHT - 28)]);
    return options.find(([x, y]) => previous.every(([px, py]) => Math.hypot(x - px, y - py) >= 70)) || options[0];
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { checkpoints, checkpointLinks, projection, mapLink, alongLink, legBetween, markerPosition };
  }
  if (typeof document === "undefined") return;

  const el = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const button = (text, className) => Object.assign(el("button", text, className), { type: "button" });
  const svgEl = (tag, attributes) => {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    return node;
  };
  const markCurrent = (node, current) => {
    if (current) node.setAttribute("aria-current", "step");
    else node.removeAttribute("aria-current");
  };
  const padded = (number) => String(number).padStart(2, "0");
  const readableRole = (role) => role?.replaceAll("_", " ");

  function drawMap(host, events, placesByEvent, orientation, onSelect, services) {
    const groups = new Map();
    const pointsByEvent = placesByEvent.map((places, index) => places.filter(plotted).map((place) => {
      if (!groups.has(place.id)) groups.set(place.id, { place, indices: [] });
      groups.get(place.id).indices.push(index);
      return place;
    }));
    if (!groups.size) return { show() {}, stop() {} };

    const project = projection([...groups.values()].map(({ place }) => place.coordinates));
    const chart = host.querySelector(".journey-map-chart");
    const drawing = svgEl("svg", { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, "aria-hidden": "true", focusable: "false" });
    const grid = svgEl("g", { class: "journey-map-grid" });
    const interval = project.width > 180 ? 30 : project.width > 60 ? 15 : project.width > 30 ? 10 : 5;
    for (let x = Math.ceil(project.west / interval) * interval; x < project.west + project.width; x += interval) {
      grid.append(svgEl("line", { x1: project.x(x), x2: project.x(x), y1: 0, y2: HEIGHT }));
    }
    for (let y = Math.floor(project.north / interval) * interval; y > project.north - project.height; y -= interval) {
      grid.append(svgEl("line", { x1: 0, x2: WIDTH, y1: project.y(y), y2: project.y(y) }));
    }
    drawing.append(grid);
    for (const shift of [-360, 0, 360]) {
      drawing.prepend(svgEl("path", {
        class: "journey-map-land", d: globalThis.ckJourneyLand,
        transform: `translate(${project.x(shift)} ${project.y(0)}) scale(${project.scale} ${project.verticalScale})`,
      }));
    }
    const lines = svgEl("g", { class: "journey-map-links" });
    const links = checkpointLinks(pointsByEvent).map(({ from, to, index }) => {
      const path = svgEl("path", { d: mapLink(project, from, to) });
      lines.append(path);
      return { path, index, from, to };
    });
    const trail = svgEl("path", { class: "journey-map-trail" });
    lines.append(trail);
    drawing.append(lines);
    for (const place of orientation.filter(plotted)) {
      const [x, y] = project.point(place.coordinates);
      drawing.append(svgEl("rect", {
        x: x - 4, y: y - 4, width: 8, height: 8,
        class: "journey-map-orientation", transform: `rotate(45 ${x} ${y})`,
      }));
    }
    chart.append(drawing);

    const used = [];
    const markers = [...groups.values()].map(({ place, indices }) => {
      const [x, y] = project.point(place.coordinates);
      const [left, top] = markerPosition([x, y], used);
      used.push([left, top]);
      if (left !== x || top !== y) {
        drawing.append(svgEl("line", { class: "journey-map-leader", x1: x, y1: y, x2: left, y2: top }));
      }
      drawing.append(svgEl("circle", { class: "journey-map-anchor", cx: x, cy: y, r: 4 }));
      const marker = button("", "journey-map-marker");
      marker.style.left = `${100 * left / WIDTH}%`;
      marker.style.top = `${100 * top / HEIGHT}%`;
      marker.title = indices.length === 1 ? place.label : `${place.label}, checkpoints ${indices.map((index) => index + 1).join(", ")}`;
      marker.lang = services.labelsLanguage;
      chart.append(marker);
      return { indices, marker, place };
    });
    const traveller = svgEl("g", { class: "journey-map-traveller" });
    for (const shift of [-360, 0, 360]) traveller.append(svgEl("circle", { cx: shift * project.scale, r: 8 }));
    drawing.append(traveller);

    let selected;
    let frame = 0;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");

    function settle(index) {
      cancelAnimationFrame(frame);
      frame = 0;
      traveller.classList.remove("is-moving");
      trail.removeAttribute("d");
      for (const link of links) link.path.classList.toggle("is-past", link.index <= index);
    }

    // The dotted trail grows with the traveller, so a reader sees which stop leads to which.
    function travel({ link, forward }, index) {
      for (const other of links) other.path.classList.toggle("is-past", other.index < link.index);
      let started;
      const step = (time) => {
        started ??= time;
        const share = Math.min(1, (time - started) / TRAVEL_TIME);
        const eased = share < .5 ? 2 * share ** 2 : 1 - 2 * (1 - share) ** 2;
        const amount = forward ? eased : 1 - eased;
        const [longitude, latitude] = alongLink(project, link.from, link.to, amount);
        trail.setAttribute("d", mapLink(project, link.from, link.to, amount));
        traveller.setAttribute("transform", `translate(${project.x(longitude)} ${project.y(latitude)})`);
        traveller.classList.add("is-moving");
        if (share < 1) frame = requestAnimationFrame(step);
        else {
          settle(index);
          arrive(index);
        }
      };
      frame = requestAnimationFrame(step);
    }

    function arrive(index) {
      if (still.matches) return;
      for (const { indices, marker } of markers) {
        if (!indices.includes(index)) continue;
        marker.animate([{ boxShadow: "0 0 0 0 rgb(246 207 147 / .75)" }, { boxShadow: "0 0 0 22px rgb(246 207 147 / 0)" }],
          { duration: 800, easing: "ease-out" });
      }
    }

    for (const { marker, indices } of markers) {
      marker.addEventListener("click", () => onSelect(indices[(indices.indexOf(selected) + 1) % indices.length]));
    }
    const caption = host.querySelector("figcaption");
    const key = links.length ? "Dotted lines show checkpoint order. Paths between stops are schematic." : "Markers show documented checkpoint locations.";
    caption.append(el("span", key + (orientation.length ? " Diamonds mark modern city references." : "")));
    const base = services.link("https://www.naturalearthdata.com/", "Modern land from Natural Earth");
    if (base) caption.append(base);
    host.hidden = false;

    const show = (index) => {
      const leg = selected === undefined || still.matches ? undefined : legBetween(links, selected, index);
      const moved = selected !== undefined && selected !== index;
      selected = index;
      settle(index);
      if (leg) travel(leg, index);
      else if (moved) arrive(index);
      for (const { indices, marker, place } of markers) {
        const active = indices.includes(index);
        const next = indices[(indices.indexOf(index) + 1) % indices.length];
        marker.textContent = padded((active ? index : indices[0]) + 1);
        marker.setAttribute("aria-label", place.label + ", open checkpoint " + (next + 1) + ": " + events[next].label);
        markCurrent(marker, active);
      }
    };
    return { show, stop: () => cancelAnimationFrame(frame) };
  }

  function mount(root, view, services) {
    const events = checkpoints(view);
    if (!events.length) return undefined;
    const surface = document.getElementById("journey-template").content.firstElementChild.cloneNode(true);
    const find = (selector) => surface.querySelector(selector);
    const title = find(".journey-title");
    title.textContent = view.title;
    title.lang = services.labelsLanguage;
    const scope = find(".journey-scope");
    scope.textContent = view.scope_note || "";
    scope.hidden = !view.scope_note;
    scope.lang = services.narrativeLanguage;

    const previous = find(".journey-previous");
    const next = find(".journey-next");
    const playButton = find(".journey-play");
    const progress = find("#journey-scrub");
    const status = find(".journey-status");
    const list = find(".journey-index ol");
    const account = find(".journey-account");
    const level = find(".journey-level");
    const slider = find("#journey-depth");
    const levels = [...surface.querySelectorAll("[data-journey-depth]")];
    const places = new Map(view.places.map((place) => [place.id, place]));
    const scenes = new Map((view.scenes || []).map((scene) => [scene.event_id, scene]));
    const mediaById = new Map(view.media.map((record) => [record.id, record]));
    const placesByEvent = events.map((event) => event.place_ids.map((id) => places.get(id)).filter(Boolean));
    const last = events.length - 1;
    let index = 0;
    let depth = 0;
    let playing = false;
    let timer;
    let recap;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    surface.style.setProperty("--interval", `${PLAYBACK_INTERVAL}ms`);

    function setDepth(value) {
      depth = value;
      slider.value = String(value);
      const name = value < 30 ? "Story" : value < 75 ? "Detail" : "Evidence";
      slider.setAttribute("aria-valuetext", `${name}, ${value} percent`);
      for (const stop of levels) stop.setAttribute("aria-pressed", String(Number(stop.dataset.journeyDepth) === value));
      for (const layer of account.querySelectorAll("[data-depth]")) layer.hidden = value < Number(layer.dataset.depth);
    }

    function layer(heading, minimum, content) {
      const wrapper = el("div", "", "journey-layer");
      wrapper.dataset.depth = minimum;
      wrapper.append(el("h3", heading), ...content);
      account.append(wrapper);
    }

    function renderRecap() {
      const summary = index === last && services.recap((id) => select(events.findIndex((event) => event.id === id)));
      recap.replaceChildren(...(summary ? [summary] : []));
    }

    function read(event, sites) {
      const scene = scenes.get(event.id);
      const records = services.visibleForEvent(event.id);
      const heading = el("h2", scene?.question || event.label);
      heading.id = "journey-account-title";
      heading.lang = scene ? services.narrativeLanguage : services.labelsLanguage;
      const context = el("p", "", "journey-context");
      const contextTitle = scene?.title || sites.map((site) => site.label).join(", ");
      if (contextTitle) {
        const label = el("span", contextTitle);
        label.lang = scene ? services.narrativeLanguage : services.labelsLanguage;
        context.append(label);
      }
      const date = el("span", services.dateLabel(event.date));
      date.lang = services.labelsLanguage;
      context.append(date);
      account.replaceChildren(context, heading);
      const summary = event.description || records.narrative[0]?.text;
      if (scene) account.append(services.reading(scene, false));
      else if (summary) {
        const text = el("p", summary);
        text.lang = event.description ? services.labelsLanguage : services.narrativeLanguage;
        account.append(text);
      }
      recap = el("div", "", "journey-recap");
      account.append(recap);
      renderRecap();
      const source = services.sourceButton("Checkpoint sources", event);
      if (source && !scene) account.append(source);

      const details = records.narrative.filter((record) => record.text !== (scene?.answer.text || summary))
        .map((record) => services.account(record.text, record, services.narrativeLanguage));
      if (scene && event.description && event.description !== scene.answer.text &&
        !records.narrative.some((record) => record.text === event.description)) {
        details.unshift(services.account(event.description, event, services.labelsLanguage));
      }
      if (scene?.readout) details.push(services.readout(scene.readout));
      if (details.length) layer("Checkpoint details", 30, details);

      if (sites.length) {
        const list = el("ul", "", "journey-sites");
        for (const site of sites) {
          const item = el("li");
          item.append(el("p", site.label));
          const role = readableRole(site.role);
          const pointRole = readableRole(site.coordinates?.role);
          const precision = readableRole(site.coordinates?.precision);
          if (role) item.append(el("p", role, "detail"));
          const point = [pointRole, precision].filter(Boolean).join(", ");
          if (point) item.append(el("p", `Map point (${point})`, "detail"));
          if (site.geometry_note) item.append(el("p", site.geometry_note, "detail"));
          services.addEvidence(item, site);
          list.append(item);
        }
        layer("Documented places", 30, [list]);
      }
      const attached = mediaById.get(scene?.media?.media_id);
      const media = records.media.filter((item) => item.id !== attached?.id)
        .map((item) => services.media(item, "event_evidence"));
      if (attached) media.unshift(services.media(attached, scene.media.role));
      if (media.length) layer("Archive records", 55, media);
      const evidence = services.sourceItems([event, scene?.answer, scene?.readout, attached,
        ...records.media, ...sites].filter(Boolean));
      if (evidence.length) {
        const list = el("ul", "", "source-list");
        list.append(...evidence);
        layer("Source records", 75, [list]);
      }
      level.hidden = !account.querySelector("[data-depth]");
      setDepth(depth);
    }

    const select = (value) => {
      pause();
      show(value);
    };
    const map = view.components.some((component) => component.type === "map@0.1")
      ? drawMap(find(".journey-map"), events, placesByEvent, view.orientation_places || [], select, services)
      : { show() {}, stop() {} };
    const buttons = events.map((event, position) => {
      const item = el("li");
      const step = button("", "journey-step");
      const number = el("span", padded(position + 1), "journey-step-number");
      number.setAttribute("aria-hidden", "true");
      const name = el("span", event.label, "journey-step-label");
      const date = el("span", services.dateLabel(event.date), "journey-step-date");
      name.lang = date.lang = services.labelsLanguage;
      step.append(number, name, date);
      step.addEventListener("click", () => select(position));
      item.append(step);
      list.append(item);
      return step;
    });

    function syncTransport() {
      surface.classList.toggle("is-playing", playing);
      playButton.textContent = playing ? "Pause" : index === last ? "Replay" : "Play";
    }

    function show(value) {
      const moved = clamp(value, 0, last) !== index;
      index = clamp(value, 0, last);
      const event = events[index];
      status.textContent = `Checkpoint ${index + 1} of ${events.length}`;
      const announcement = el("span", `, ${event.label}`, "journey-visually-hidden");
      status.append(announcement);
      progress.value = String(index + 1);
      progress.setAttribute("aria-valuetext", `${index + 1} of ${events.length}, ${event.label}, ${services.dateLabel(event.date)}`);
      previous.disabled = index === 0;
      next.disabled = index === last;
      buttons.forEach((step, position) => markCurrent(step, position === index));
      const viewport = list.getBoundingClientRect();
      const item = buttons[index].getBoundingClientRect();
      if (item.right > viewport.right) list.scrollLeft += item.right - viewport.right;
      if (item.left < viewport.left) list.scrollLeft += item.left - viewport.left;
      if (item.bottom > viewport.bottom) list.scrollTop += item.bottom - viewport.bottom;
      if (item.top < viewport.top) list.scrollTop += item.top - viewport.top;
      map.show(index);
      read(event, placesByEvent[index]);
      if (moved && !still.matches) {
        account.animate([{ opacity: .15 }, { opacity: 1 }], { duration: 420, easing: "ease-out" });
      }
      syncTransport();
    }

    function pause() {
      clearTimeout(timer);
      playing = false;
      syncTransport();
    }

    function advance() {
      if (document.hidden || services.sourceDialog.open) {
        pause();
        return;
      }
      show(index + 1);
      if (index === last || services.waiting(scenes.get(events[index].id))) pause();
      else timer = setTimeout(advance, PLAYBACK_INTERVAL);
    }

    const onVisibilityChange = () => { if (document.hidden) pause(); };
    document.addEventListener("visibilitychange", onVisibilityChange);
    account.addEventListener("focusin", pause);
    account.addEventListener("ck-practice", () => {
      pause();
      renderRecap();
    });
    progress.max = String(events.length);
    progress.addEventListener("input", () => select(Number(progress.value) - 1));
    previous.addEventListener("click", () => select(index - 1));
    next.addEventListener("click", () => select(index + 1));
    playButton.addEventListener("click", () => {
      if (playing) {
        pause();
        return;
      }
      if (index === last) show(0);
      playing = true;
      syncTransport();
      timer = setTimeout(advance, PLAYBACK_INTERVAL);
    });
    slider.addEventListener("input", () => setDepth(Number(slider.value)));
    for (const stop of levels) stop.addEventListener("click", () => setDepth(Number(stop.dataset.journeyDepth)));

    root.replaceChildren(surface);
    root.hidden = false;
    show(Math.max(0, events.findIndex((event) => event.id === view.initial_state?.event_id)));
    return () => {
      pause();
      map.stop();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      root.replaceChildren();
      root.hidden = true;
    };
  }

  globalThis.ckJourney = { mount };
})();
