// SPDX-FileCopyrightText: 2026 Christophe Henner and Composable Knowledge contributors
// SPDX-License-Identifier: MIT

(() => {
  "use strict";

  const overviewState = () => ({ date_range: null, event_id: null, place_id: null });
  const active = (state) => Boolean(state.date_range || state.event_id || state.place_id);

  function changeSelection(state, action, value) {
    switch (action) {
      case "date": return { ...overviewState(), date_range: value };
      case "event": return { ...overviewState(), event_id: value };
      case "place": return { ...state, place_id: value };
      case "clear-place": return { ...state, place_id: null };
      case "reset": return overviewState();
      default: return state;
    }
  }

  function dateMatch(date, range) {
    if (!range) return date ? "documented" : "unknown";
    if (!date || date.from > range.through || date.through < range.from) return null;
    if (date.from < range.from || date.through > range.through) return "possible";
    return "documented";
  }

  function visibleRecords(view, state) {
    const withinPlace = (record) => !state.place_id || record.place_ids.includes(state.place_id);
    const events = view.events.filter((record) => withinPlace(record) && (
      state.event_id ? record.id === state.event_id : dateMatch(record.date, state.date_range)
    ));
    const media = view.media.filter((record) => withinPlace(record) && (
      state.event_id ? record.event_ids.includes(state.event_id) : dateMatch(record.date, state.date_range)
    ));
    events.sort((left, right) => {
      if (!left.date) return right.date ? 1 : 0;
      if (!right.date) return -1;
      return left.date.from.localeCompare(right.date.from);
    });
    const placeIds = new Set([...events, ...media].flatMap((record) => record.place_ids));
    const places = view.places.filter((place) => !active(state) || (
      placeIds.has(place.id) && (!state.place_id || state.place_id === place.id)
    ));
    const claims = new Set([...events, ...media].flatMap((record) => record.claim_ids || []));
    const narrative = view.narrative.filter((block) =>
      !active(state) || (block.claim_ids.length && block.claim_ids.every((claim) => claims.has(claim))));
    return { events, media, places, narrative };
  }

  function sceneForSelection(scenes, eventIds) {
    return (scenes || []).find((scene) => eventIds.includes(scene.event_id));
  }

  function sourceURL(value) {
    try {
      const url = new URL(value);
      return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password ? url.href : null;
    } catch {
      return null;
    }
  }

  function previewURL(value) {
    return typeof value === "string" && /^data:image\/(?:png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/i.test(value)
      ? value
      : null;
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { changeSelection, dateMatch, overviewState, visibleRecords, sceneForSelection, sourceURL, previewURL };
  }
  if (typeof document === "undefined") return;

  const byId = (id) => document.getElementById(id);
  const el = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const button = (text, className) => {
    const node = el("button", text, className);
    node.type = "button";
    return node;
  };

  let view;
  let state;
  let formatDate;
  let sourceById;
  let components;
  let opener;
  let hostCanOpenLinks = false;
  let labelsLanguage;
  let narrativeLanguage;
  let sendLink;
  let unmountMission;
  const dialog = byId("source-dialog");
  const dateFilter = byId("date-filter");
  const from = dateFilter.elements.namedItem("from");
  const through = dateFilter.elements.namedItem("through");

  function languageTag(value) {
    try {
      return new Intl.Locale(value).toString();
    } catch {
      return "en";
    }
  }

  function day(iso) {
    return formatDate.format(new Date(iso + "T00:00:00Z"));
  }

  function rangeLabel({ from, through }) {
    return from === through ? day(from) : formatDate.formatRange(
      new Date(from + "T00:00:00Z"),
      new Date(through + "T00:00:00Z"),
    );
  }

  function dateLabel(date, range) {
    if (!date) return "Date unknown";
    const label = rangeLabel(date);
    if (dateMatch(date, range) === "possible") return "Possible match · documented " + label;
    return ["day", "exact", "range", "interval"].includes(date.precision) ? label : "Approximate date · " + label;
  }

  function externalLink(value, label) {
    const url = sourceURL(value);
    if (!url) return null;
    const link = el("a", label);
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.addEventListener("click", (event) => {
      if (!hostCanOpenLinks) return;
      event.preventDefault();
      sendLink(url, link);
    });
    return link;
  }

  function addRights(container, record) {
    if (record.rights_status) {
      container.append(el("p", "Rights status · " + roleLabel(record.rights_status), "detail"));
    }
    if (record.rights_note) container.append(el("p", record.rights_note, "detail"));
    const terms = externalLink(record.terms_url, "View terms");
    if (terms) {
      const row = el("p", "", "detail");
      row.append(terms);
      container.append(row);
    }
  }

  function openSource(reference, trigger, asset) {
    const source = sourceById.get(reference.source_id);
    if (!source) return;
    if (!dialog.open || !dialog.contains(trigger)) opener = trigger;
    const title = byId("source-title");
    title.textContent = source.title;
    title.lang = labelsLanguage;
    const details = byId("source-details");
    details.replaceChildren();
    if (reference.locator) details.append(el("p", reference.locator));
    const credit = asset?.credit || source.credit;
    if (credit) details.append(el("p", credit));
    if (source.version) details.append(el("p", "Record version " + source.version, "detail"));
    if (source.retrieved_on) details.append(el("p", "Retrieved " + source.retrieved_on, "detail"));
    addRights(details, asset || source);
    const link = externalLink(source.url, "Open original record");
    if (link) details.append(link);
    if (!dialog.open) dialog.showModal();
    else dialog.querySelector(".dialog-close button").focus();
  }

  dialog.addEventListener("close", () => {
    if (opener?.isConnected) opener.focus();
    opener = null;
  });

  function references(record) {
    const cited = record.evidence || [];
    const represented = new Set(cited.map((reference) => reference.source_id));
    return [...cited, ...(record.source_ids || [])
      .filter((source_id) => !represented.has(source_id))
      .map((source_id) => ({ source_id }))];
  }

  function sourceButton(reference) {
    const source = sourceById.get(reference.source_id);
    if (!source) return null;
    const node = button(source.title);
    node.lang = labelsLanguage;
    if (reference.locator) node.setAttribute("aria-label", source.title + ", " + reference.locator);
    node.addEventListener("click", () => openSource(reference, node));
    return node;
  }

  function inspectEvidence(record, trigger) {
    const cited = references(record);
    if (cited.length === 1) {
      openSource(cited[0], trigger, record.rights_status ? record : undefined);
      return;
    }
    opener = trigger;
    byId("source-title").textContent = "Checkpoint sources";
    const details = byId("source-details");
    details.replaceChildren();
    const list = el("ul", "", "source-list");
    const unique = new Map(cited.map((reference) => [JSON.stringify(reference), reference]));
    for (const reference of unique.values()) {
      const button = sourceButton(reference);
      if (!button) continue;
      const item = el("li");
      item.append(button);
      if (reference.locator) item.append(el("p", reference.locator, "detail"));
      list.append(item);
    }
    if (list.childElementCount) details.append(list);
    if (!dialog.open) dialog.showModal();
  }

  function addEvidence(container, record) {
    const list = el("div", "", "evidence");
    for (const reference of references(record)) {
      const node = sourceButton(reference);
      if (node) list.append(node);
    }
    if (list.childElementCount) container.append(list);
  }

  function account(text, record, language = labelsLanguage) {
    const node = el("div", "", "account");
    const paragraph = el("p", text);
    paragraph.lang = language;
    node.append(paragraph);
    addEvidence(node, record);
    return node;
  }

  function sceneEvidence(text, record, className = "scene-source") {
    if (!references(record).length) return null;
    const node = button(text, className);
    node.addEventListener("click", () => inspectEvidence(record, node));
    return node;
  }

  function buildSceneReading(scene, includeQuestion = true) {
    const node = el("div", "", "scene-reading");
    if (includeQuestion) {
      const title = el("p", scene.title, "scene-kicker");
      const question = el("h2", scene.question, "scene-question");
      title.lang = narrativeLanguage;
      question.lang = narrativeLanguage;
      node.append(title, question);
    }
    const answer = el("p", scene.answer.text, "scene-answer");
    answer.lang = narrativeLanguage;
    node.append(answer);
    const evidence = sceneEvidence("Sources for this answer", scene.answer);
    if (evidence) node.append(evidence);
    return node;
  }

  function buildSceneReadout(readout) {
    const node = el("section", "", "scene-readout");
    const measured = el("dl");
    const amount = [readout.value, readout.unit].filter(Boolean).join(" ");
    measured.append(el("dt", readout.label), el("dd", amount));
    node.append(measured);
    const evidence = sceneEvidence("Measurement source", readout);
    if (evidence) node.append(evidence);
    return node;
  }

  function buildSceneMedia(item, role) {
    const node = el("figure", "", "scene-media");
    const imageURL = mediaPreview(item);
    const missing = () => el("p", "Preview unavailable. The catalogue record describes the image.", "scene-preview-note");
    if (imageURL) {
      const image = el("img");
      image.alt = item.alt || item.caption;
      image.decoding = "async";
      image.addEventListener("error", () => image.replaceWith(missing()));
      image.src = imageURL;
      node.append(image);
    } else {
      node.append(missing());
    }
    const caption = el("figcaption");
    if (role === "archival_context") caption.append(el("p", "Archival context", "scene-kicker"));
    caption.append(el("p", item.caption, "scene-caption"), el("p", dateLabel(item.date, null), "detail"));
    if (item.credit) caption.append(el("p", item.credit, "detail"));
    addRights(caption, item);
    const source = sceneEvidence("Photo record", item);
    if (source) caption.append(source);
    const catalogue = externalLink(item.url, "Open catalogue record");
    if (catalogue) caption.append(catalogue);
    node.append(caption);
    return node;
  }

  let featuredId;
  let featuredDepth = 0;
  let renderedReadout;
  const featuredControls = byId("featured-depth").closest(".featured-depth");

  function setFeaturedDepth(value) {
    featuredDepth = value;
    const featured = byId("featured-scene");
    featured.style.setProperty("--scene-depth", String(value / 100));
    const input = byId("featured-depth");
    input.value = String(value);
    input.setAttribute("aria-valuetext", value === 0 ? "Story" : value === 100 ? "Engineering" : value + "% detail");
    if (renderedReadout) renderedReadout.hidden = value < 60;
  }

  function renderFeaturedScene(records) {
    const scene = sceneForSelection(view.scenes, records.events.map((event) => event.id));
    const featured = byId("featured-scene");
    featured.hidden = !scene;
    if (featuredId === scene?.id) return;
    featuredId = scene?.id;
    const content = byId("featured-scene-content");
    content.replaceChildren();
    renderedReadout = undefined;
    if (!scene) return;
    const article = el("div", "", "featured-scene-reading");
    const reading = buildSceneReading(scene);
    article.append(reading, featuredControls);
    if (scene.readout) {
      renderedReadout = buildSceneReadout(scene.readout);
      reading.querySelector(".scene-answer").before(renderedReadout);
    }
    content.append(article);
    const item = view.media.find((item) => item.id === scene.media?.media_id);
    if (item) content.append(buildSceneMedia(item, scene.media.role));
    featured.classList.toggle("featured-with-media", Boolean(item));
    featuredControls.hidden = !scene.readout;
    setFeaturedDepth(featuredDepth);
  }

  function selectRecord(record, action, label, style) {
    const node = button(label, style);
    node.lang = labelsLanguage;
    node.dataset.selection = action + ":" + record.id;
    node.setAttribute("aria-pressed", String(state[action + "_id"] === record.id));
    node.addEventListener("click", () => update(action, record.id));
    return node;
  }

  function renderTimeline(events) {
    const list = byId("event-list");
    list.replaceChildren();
    if (!events.length) list.append(el("li", "No events in this selection.", "detail"));
    for (const event of events) {
      const record = el("li");
      record.append(el("p", dateLabel(event.date, state.date_range), "detail"));
      record.append(selectRecord(event, "event", event.label, "record-button"));
      addEvidence(record, event);
      list.append(record);
    }
  }

  function plotted(place) {
    const point = place.coordinates;
    return point && Number.isFinite(point.longitude) && Number.isFinite(point.latitude)
      && Math.abs(point.longitude) <= 180 && Math.abs(point.latitude) <= 90;
  }

  function renderMap(places) {
    const map = byId("map");
    map.replaceChildren();
    map.hidden = !components.has("map@0.1");
    if (map.hidden) return;
    const mapped = places.filter(plotted);
    if (!mapped.length) {
      map.append(el("p", "No documented map points in this selection.", "detail"));
      return;
    }

    const plot = el("div", "", "map-plot");
    plot.setAttribute("role", "group");
    plot.setAttribute("aria-label", "Map of documented points, north at top");
    const lons = mapped.map((place) => place.coordinates.longitude);
    const lats = mapped.map((place) => place.coordinates.latitude);
    const minLon = Math.min(...lons);
    const maxLat = Math.max(...lats);
    const lonSpan = Math.max(...lons) - minLon;
    const latSpan = maxLat - Math.min(...lats);

    mapped.forEach((place, index) => {
      const pin = selectRecord(place, "place", String(index + 1), "pin");
      pin.dataset.selection = "map:" + place.id;
      pin.style.left = (lonSpan ? 12 + 76 * (place.coordinates.longitude - minLon) / lonSpan : 50) + "%";
      pin.style.top = (latSpan ? 12 + 76 * (maxLat - place.coordinates.latitude) / latSpan : 50) + "%";
      const point = place.coordinates;
      let markerLabel = place.label + ", " + roleLabel(point.role || place.role);
      if (point.precision) markerLabel += ", " + roleLabel(point.precision);
      pin.setAttribute("aria-label", markerLabel);
      pin.title = place.label;
      plot.append(pin);
    });
    map.append(plot, el("p", "Documented points · north at top", "detail map-note"));
  }

  function roleLabel(role) {
    return String(role || "").replaceAll("_", " ");
  }

  function renderPlaces(places) {
    renderMap(places);
    const list = byId("place-list");
    list.replaceChildren();
    if (!places.length) list.append(el("li", "No documented places in this selection.", "detail"));
    let marker = 0;
    for (const place of places) {
      const record = el("li");
      const label = components.has("map@0.1") && plotted(place) ? ++marker + " · " + place.label : place.label;
      record.append(selectRecord(place, "place", label, "record-button"));
      if (place.role) record.append(el("p", roleLabel(place.role), "detail"));
      if (place.coordinates?.role && place.coordinates.role !== place.role && components.has("map@0.1")) {
        record.append(el("p", "Map point · " + roleLabel(place.coordinates.role), "detail"));
      }
      if (place.geometry_note) record.append(el("p", place.geometry_note, "detail"));
      addEvidence(record, place);
      list.append(record);
    }
  }

  function mediaPreview(item) {
    const bundled = globalThis.ckBundledPreviews?.[item.id];
    return components.get("media@0.1")?.mode === "preview"
      ? previewURL(item.preview_url ?? bundled)
      : null;
  }

  function renderMedia(media) {
    const list = byId("media-list");
    list.replaceChildren();
    if (!media.length) list.append(el("p", "No media in this selection.", "detail"));
    for (const item of media) {
      const figure = el("figure");
      const preview = mediaPreview(item);
      if (preview) {
        const image = el("img");
        image.alt = item.alt || item.caption;
        image.referrerPolicy = "no-referrer";
        image.addEventListener("error", () => image.replaceWith(el("p", "Preview unavailable.", "detail")));
        image.src = preview;
        figure.append(image);
      } else {
        figure.append(el("p", "Preview unavailable.", "detail"));
      }
      const caption = el("figcaption");
      const captionText = el("p", item.caption);
      captionText.lang = labelsLanguage;
      caption.append(captionText, el("p", dateLabel(item.date, state.date_range), "detail"));
      if (item.credit) caption.append(el("p", item.credit, "detail"));
      addRights(caption, item);
      const link = externalLink(item.url, "Open media catalogue record");
      if (link) caption.append(link);
      addEvidence(caption, item);
      figure.append(caption);
      list.append(figure);
    }
  }

  function renderSourceList(records) {
    const list = byId("source-list");
    list.replaceChildren();
    const available = new Map();
    for (const reference of records.flatMap(references)) {
      available.set(JSON.stringify([reference.source_id, reference.locator || ""]), reference);
    }
    for (const reference of available.values()) {
      const node = sourceButton(reference);
      if (!node) continue;
      const item = el("li", "", "evidence");
      item.append(node);
      if (reference.locator) item.append(el("span", reference.locator, "detail"));
      list.append(item);
    }
    byId("sources").hidden = !components.has("source-inspector@0.1") || !list.childElementCount;
  }

  function renderExplanation(records) {
    const container = byId("explanation-content");
    container.replaceChildren(...records.narrative.map((block) => account(block.text, block, narrativeLanguage)));
    if (active(state)) {
      const shownClaims = new Set(records.narrative.flatMap((block) => block.claim_ids));
      for (const event of records.events) {
        if (!event.claim_ids.length || event.claim_ids.some((claim) => !shownClaims.has(claim))) {
          container.append(account(event.description || event.label, event));
        }
      }
      if (!records.events.length) {
        for (const item of records.media) container.append(account(item.caption, item));
      }
    }
    byId("explanation").hidden = !active(state) || !container.childElementCount;
  }

  function describeSelection({ events, media, places }) {
    const eventLabel = view.events.find((event) => event.id === state.event_id)?.label;
    const placeLabel = view.places.find((place) => place.id === state.place_id)?.label;
    const scope = [state.date_range && rangeLabel(state.date_range), eventLabel, placeLabel].filter(Boolean).join(" · ");
    if (scope && !events.length && !media.length && !places.length) return "No records in this collection match " + scope + ".";
    const count = (items, singular, plural) => items.length + " " + (items.length === 1 ? singular : plural);
    return [
      scope || "Collection overview",
      count(events, "event", "events"),
      count(places, "place", "places"),
      count(media, "media record", "media records"),
    ].join(" · ");
  }

  function render() {
    const focusKey = document.activeElement?.dataset.selection;
    const records = visibleRecords(view, state);
    const isOverview = !active(state);
    renderFeaturedScene(records);
    byId("overview").hidden = !isOverview || !view.narrative.length;
    byId("collection-overview").hidden = !isOverview || !view.scenes?.length || !view.narrative.length;
    byId("clear-place").hidden = !state.place_id;
    byId("selection-status").textContent = describeSelection(records);
    renderExplanation(records);
    renderTimeline(records.events);
    renderPlaces(records.places);
    renderMedia(records.media);
    renderSourceList([...records.narrative, ...records.events, ...records.places, ...records.media]);
    if (focusKey) {
      const replacement = [...document.querySelectorAll("[data-selection]")]
        .find((node) => node.dataset.selection === focusKey && !node.closest("[hidden]"));
      (replacement || byId("reset")).focus();
    }
  }

  function update(action, value) {
    state = changeSelection(state, action, value);
    from.value = state.date_range?.from || "";
    through.value = state.date_range?.through || "";
    through.setCustomValidity("");
    render();
  }

  function clearMission() {
    featuredId = undefined;
    featuredDepth = 0;
    renderedReadout = undefined;
    byId("featured-scene-content").replaceChildren();
    unmountMission?.();
    unmountMission = undefined;
    document.documentElement.classList.remove("ck-mission");
  }

  function setView(data) {
    if (dialog.open) dialog.close();
    clearMission();
    view = data;
    state = { ...overviewState(), ...view.initial_state };
    sourceById = new Map(view.sources.map((source) => [source.id, source]));
    components = new Map(view.components.map((component) => [component.type, component]));
    labelsLanguage = languageTag(view.labels_language);
    narrativeLanguage = languageTag(view.language);
    formatDate = new Intl.DateTimeFormat(labelsLanguage, { dateStyle: "long", timeZone: "UTC" });
    document.title = view.title;
    unmountMission = globalThis.ckMission?.mount(byId("mission-experience"), view, {
      inspect: inspectEvidence,
      sourceDialog: dialog,
      preview: mediaPreview,
      dateLabel: (date) => date ? dateLabel(date, null) : null,
      reading: buildSceneReading,
      readout: buildSceneReadout,
      media: buildSceneMedia,
    });
    if (unmountMission) {
      document.documentElement.classList.add("ck-mission");
      byId("app-status").hidden = true;
      byId("experience").hidden = true;
      return;
    }
    byId("title").lang = labelsLanguage;
    byId("title").textContent = view.title;
    byId("scope").textContent = view.scope_note || "";
    byId("scope").hidden = !view.scope_note;
    const overview = byId("overview");
    const hasScenes = Boolean(view.scenes?.length);
    byId("experience").classList.toggle("has-scenes", hasScenes);
    byId("collection-overview").hidden = !hasScenes || !view.narrative.length;
    const frame = hasScenes ? byId("collection-overview") : byId("title").parentElement;
    frame.append(overview);
    overview.replaceChildren(...view.narrative.map((block) => account(block.text, block, narrativeLanguage)));
    byId("timeline").hidden = !components.has("timeline@0.1");
    byId("places").hidden = !components.has("place-list@0.1") && !components.has("map@0.1");
    byId("media").hidden = !components.has("media@0.1");
    byId("controls").hidden = ["timeline", "places", "media"].every((id) => byId(id).hidden);
    from.value = state.date_range?.from || "";
    through.value = state.date_range?.through || "";
    through.setCustomValidity("");
    byId("app-status").hidden = true;
    byId("experience").hidden = false;
    render();
  }

  byId("featured-depth").addEventListener("input", (event) => setFeaturedDepth(Number(event.currentTarget.value)));
  for (const stop of document.querySelectorAll("[data-scene-depth]")) {
    stop.addEventListener("click", () => setFeaturedDepth(Number(stop.dataset.sceneDepth)));
  }

  dateFilter.addEventListener("submit", (event) => {
    event.preventDefault();
    if (from.value > through.value) {
      through.setCustomValidity("Choose an end date on or after the start date.");
      through.reportValidity();
      return;
    }
    update("date", { from: from.value, through: through.value });
  });
  dateFilter.addEventListener("input", () => through.setCustomValidity(""));
  byId("reset").addEventListener("click", () => update("reset"));
  byId("clear-place").addEventListener("click", () => {
    update("clear-place");
    byId("reset").focus();
  });

  function fallback(text) {
    clearMission();
    byId("experience").hidden = true;
    const status = byId("app-status");
    status.textContent = text || "Use the text result in the conversation to read the collection.";
    status.hidden = false;
  }

  function startBridge() {
    let nextId = 2;
    let initialized = false;
    let hostOrigin = "*";
    let hostCanDownload = false;
    const pending = new Map();
    const post = (body) => window.parent.postMessage({ jsonrpc: "2.0", ...body }, hostOrigin);
    const theme = (context) => {
      if (["light", "dark"].includes(context?.theme)) document.documentElement.dataset.theme = context.theme;
    };

    let lastSize;
    const resize = new ResizeObserver(() => {
      if (!initialized) return;
      const height = Math.ceil(document.body.getBoundingClientRect().height);
      if (height === lastSize) return;
      lastSize = height;
      post({ method: "ui/notifications/size-changed", params: { height } });
    });

    const request = (method, params, timeout) => new Promise((resolve, reject) => {
      const id = nextId++;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error("Host request timed out."));
      }, timeout);
      pending.set(id, { timer, resolve, reject });
      post({ id, method, params });
    });

    sendLink = (url, link) => {
      request("ui/open-link", { url }, 5000).catch(() => {
        if (!link.nextElementSibling?.classList.contains("link-fallback")) {
          link.after(el("p", url, "detail link-fallback"));
        }
      });
    };

    function setDownload(html) {
      const controls = byId("export-controls");
      const download = byId("download");
      const status = byId("export-status");
      const supported = typeof html === "string" && Boolean(html) && hostCanDownload;
      controls.hidden = typeof html !== "string" || !html;
      download.hidden = !supported;
      download.onclick = null;
      status.textContent = "";
      if (controls.hidden) return;
      if (!supported) {
        status.textContent = "This host does not offer a download. Export is available through the command line.";
        return;
      }
      download.onclick = async () => {
        download.disabled = true;
        status.textContent = "";
        try {
          await request("ui/download-file", {
            contents: [{
              type: "resource",
              resource: {
                uri: "file:///composable-knowledge.html",
                mimeType: "text/html",
                text: html,
              },
            }],
          }, 60000);
        } catch {
          status.textContent = "The download did not complete. Export is available through the command line.";
        } finally {
          download.disabled = false;
        }
      };
    }

    window.addEventListener("message", (event) => {
      if (event.source !== window.parent || (hostOrigin !== "*" && event.origin !== hostOrigin)) return;
      const message = event.data;
      if (message?.jsonrpc !== "2.0") return;
      if (message.id === 1 && !initialized) {
        if (!message.result?.protocolVersion) {
          fallback();
          return;
        }
        initialized = true;
        hostOrigin = event.origin === "null" ? "*" : event.origin;
        hostCanOpenLinks = Boolean(message.result.hostCapabilities?.openLinks);
        hostCanDownload = Boolean(message.result.hostCapabilities?.downloadFile);
        theme(message.result.hostContext);
        post({ method: "ui/notifications/initialized" });
        resize.observe(document.body);
        return;
      }
      if (!initialized) return;
      const response = pending.get(message.id);
      if (response) {
        clearTimeout(response.timer);
        pending.delete(message.id);
        if (message.error || message.result?.isError) response.reject(new Error("Host request failed."));
        else response.resolve(message.result);
        return;
      }
      switch (message.method) {
        case "ui/notifications/host-context-changed":
          theme(message.params);
          break;
        case "ui/notifications/tool-result": {
          const result = message.params;
          const data = result?.structuredContent?.view;
          setDownload(result?.isError ? null : result?._meta?.export_html);
          const text = result?.content?.find((item) => item.type === "text")?.text;
          if (!result?.isError && data) setView(data);
          else fallback(text);
          break;
        }
        case "ui/notifications/tool-cancelled":
          setDownload(null);
          fallback();
          break;
        case "ui/resource-teardown":
          resize.disconnect();
          post({ id: message.id, result: {} });
          break;
      }
    });

    setTimeout(() => {
      if (!initialized) fallback();
    }, 12000);
    post({
      id: 1,
      method: "ui/initialize",
      params: {
        appInfo: { name: "Composable Knowledge", version: "0.1.0" },
        appCapabilities: {},
        protocolVersion: "2026-01-26",
      },
    });
  }

  let embedded = null;
  try {
    embedded = JSON.parse(byId("view-data").textContent);
  } catch {
    fallback("This collection could not be loaded.");
  }
  if (embedded) {
    setView(embedded);
  } else if (window.parent !== window) {
    startBridge();
  } else {
    fallback();
  }
})();
