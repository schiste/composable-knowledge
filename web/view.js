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
  let formatNumber;
  let sourceById;
  let components;
  let opener;
  let hostCanOpenLinks = false;
  let labelsLanguage;
  let narrativeLanguage;
  let sendLink;
  let unmountMission;
  let unmountJourney;
  let unmountLab;
  let practices;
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

  function addReuseTerms(container, record) {
    const terms = el("details", "", "reuse-terms");
    terms.append(el("summary", "Rights and reuse"));
    addRights(terms, record);
    if (terms.childElementCount > 1) container.append(terms);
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
    byId("source-title").textContent = "Sources";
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

  // Each scene keeps its guess and question, so a reader who comes back finds them as they were.
  function practiceOf(scene) {
    if (!scene.guess && !scene.check) return undefined;
    if (practices.has(scene.id)) return practices.get(scene.id);
    const practice = { tries: 0, right: false };
    practices.set(scene.id, practice);
    if (scene.guess) {
      practice.guess = globalThis.ckLearn.guess(scene.guess, {
        format: formatNumber,
        found: "The record says",
        evidence: sceneEvidence,
        onSettle: ({ node }) => {
          tellAnswer(practice);
          practice.told.focus({ preventScroll: true });
          announcePractice(node);
        },
      });
      practice.guess.node.lang = narrativeLanguage;
    }
    if (scene.check) askQuestion(scene, practice);
    return practice;
  }

  function askQuestion(scene, practice) {
    Object.assign(practice, { tries: 0, right: false });
    practice.check = buildSceneCheck(scene.check, ({ right, tries }) => {
      Object.assign(practice, { right, tries });
      announcePractice(practice.check);
    });
  }

  // Layouts listen for this to pause playback and refresh the recap.
  function announcePractice(node) {
    node.dispatchEvent(new CustomEvent("ck-practice", { bubbles: true }));
  }

  // An open guess covers the answer, and the stylesheet covers the readout beside it.
  function tellAnswer(practice) {
    const waiting = practice.guess?.stage === "open";
    practice.told.hidden = waiting;
    practice.told.parentElement.toggleAttribute("data-waiting", waiting);
  }

  const sceneWaiting = (scene) => Boolean(scene) && practiceOf(scene)?.guess?.stage === "open";

  function buildRecap(onOpen) {
    const scenes = (view.scenes || []).filter((scene) => scene.guess || scene.check);
    if (!scenes.length) return null;
    const node = el("section", "", "learn-summary");
    const rows = scenes.map((scene) => {
      const { guess, tries, right } = practiceOf(scene);
      return { title: scene.title, spec: scene.guess, guess, asked: Boolean(scene.check), tries, right };
    });
    node.append(el("h3", "What you worked out"), globalThis.ckLearn.recap(rows, {
      format: formatNumber,
      found: "the record says",
      onAgain: (index) => {
        const scene = scenes[index];
        const practice = practiceOf(scene);
        if (practice.right) askQuestion(scene, practice);
        onOpen(scene.event_id);
        const target = sceneWaiting(scene) ? practice.guess.node : practice.check;
        target.scrollIntoView({ block: "center" });
        target.querySelector("input, button").focus({ preventScroll: true });
      },
    }));
    return node;
  }

  function buildSceneReading(scene, includeQuestion = true, includePractice = true) {
    const node = el("div", "", "scene-reading");
    if (includeQuestion) {
      const title = el("p", scene.title, "scene-kicker");
      const question = el("h2", scene.question, "scene-question");
      title.lang = narrativeLanguage;
      question.lang = narrativeLanguage;
      node.append(title, question);
    }
    const answer = el("p", "", "scene-answer");
    const meaning = globalThis.ckLearn.explain(answer, scene.answer.text, scene.terms || [], sceneEvidence);
    for (const part of [answer, meaning]) part.lang = narrativeLanguage;
    const told = el("div", "", "scene-told");
    told.tabIndex = -1;
    told.append(answer, meaning);
    const evidence = sceneEvidence("Sources for this answer", scene.answer);
    if (evidence) told.append(evidence);
    const practice = includePractice ? practiceOf(scene) : undefined;
    if (practice?.guess) node.append(practice.guess.node);
    node.append(told);
    if (practice?.check) told.append(practice.check);
    if (practice) {
      practice.told = told;
      tellAnswer(practice);
    }
    return node;
  }

  function buildSceneCheck(check, onAnswer) {
    return globalThis.ckLearn.check(check, { evidence: sceneEvidence, language: narrativeLanguage, onAnswer });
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
    addReuseTerms(caption, item);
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

  // Projected from the giCentre Paris tutorial data. © OpenStreetMap contributors (ODbL).
  const parisWater = "M458,332 456,327 455,324 453,314 453,312 453,311 453,311 453,310 453,306 451,301 448,298 433,290 432,289 431,289 424,285 413,280 413,279 412,279 409,278 405,274 397,269 388,263 388,263 387,262 382,259M415,309 405,305 402,304 395,301 395,301 395,301 394,301 390,299 380,294 375,291 374,290 374,290 372,289 366,285 365,284 364,284 364,283 363,283 361,282 360,282 354,279 354,279 351,277 349,276 348,275 344,273 338,268 333,262 328,255 325,253 325,252 323,251 313,242 310,239 303,236 302,236 302,236 296,234 290,231M570,465 568,463 567,462 567,462 563,457 548,436 547,435 547,434 547,434 547,434 546,434 546,433 533,416 531,413 511,390 510,389 509,389 509,388 509,388 502,380 501,380 501,380 501,380 498,376 490,367 490,367 489,366 488,365 484,361 479,354 478,353 474,349 460,334 458,332M458,332 451,328 449,327 445,324 437,319 436,319 436,319 435,318 432,316 421,311 420,311 419,310 415,309M415,309 412,306 408,304 408,303 404,299 402,290 402,290 402,289 400,283 399,280 398,277 393,269 388,264 387,264 387,263 382,259M382,259 378,257 376,257 375,256 375,256 374,256 371,255 364,252 363,251 363,251 362,251 353,247 331,240 320,236 318,236 304,233 303,233 303,233 303,233 300,233 297,232 290,231M290,231 274,226 274,225 273,225 273,225 271,225 263,222 254,217 253,217 253,216 237,208 229,204 226,202 220,200 220,200 220,200 220,199 219,199 214,197 191,187 190,187 187,186 186,186 185,185 178,182 161,183 151,183 147,183 137,183 128,183 127,183 127,183 126,183 76,185 72,185 71,185 70,185 69,185 57,186 43,191 41,192 40,192 39,192 39,193 31,196 25,200 22,202 22,203 8,218 8,219 7,220 6,220 6,221 0,228";
  const parisParks = "M80,286 79,287 78,288 77,289 76,290 74,292 74,293 73,293 72,294 70,292 68,295 67,294 66,293 61,288 43,271 34,273 32,271 31,270 31,270 30,269 32,260 20,247 19,247 19,247 16,250 16,250 6,240 9,237 10,236 15,231 16,231 16,230 18,228 19,228 19,227 24,222 25,221 25,220 28,217 38,227 39,228 36,231 49,244 58,242 59,242 59,243 60,243 58,253 69,263 77,271 84,278 84,278 83,278 81,280 83,282 83,283 82,284 82,284 80,286ZM474,372 474,372 474,373 474,373 474,374 474,374 474,374 474,374 474,374 474,374 474,375 474,376 475,376 475,376 475,376 475,377 475,377 475,377 475,377 475,377 476,378 476,378 476,378 476,379 477,379 475,383 475,383 475,383 474,383 474,384 473,384 472,385 468,386 468,386 462,388 458,390 458,390 456,391 456,391 453,392 444,395 443,396 440,397 439,397 431,400 430,401 426,402 425,403 424,403 424,403 423,402 423,401 423,401 423,400 423,400 421,392 420,389 420,389 418,382 417,379 417,379 417,379 417,379 417,378 418,378 418,378 418,378 418,378 419,377 419,377 419,377 420,376 420,376 421,376 422,375 422,375 424,373 424,373 425,372 426,372 428,370 429,369 429,369 429,369 430,368 430,368 431,368 434,365 435,365 436,365 436,366 436,366 436,368 436,369 436,370 435,370 434,370 434,370 433,371 433,372 432,372 432,373 433,373 433,374 433,374 434,374 434,374 434,374 434,375 434,375 436,373 437,372 437,372 437,372 437,371 438,371 438,372 438,372 438,372 437,373 436,374 437,376 440,374 441,374 441,374 442,374 443,374 444,374 445,374 446,374 447,374 447,375 451,373 452,373 468,367 468,367 468,367 468,367 471,366 474,369 474,369 474,369 474,370 474,370 474,371 474,371 474,372ZM254,204 254,205 255,205 254,206 254,206 254,207 254,207 254,207 225,193 225,193 224,193 224,192 223,192 222,192 211,186 200,180 200,180 200,179 200,179 200,179 204,169 205,169 205,168 206,167 206,167 206,166 206,166 206,166 210,158 211,157 211,157 211,157 211,157 213,156 213,156 216,157 216,156 216,157 216,157 216,157 217,157 217,157 217,157 217,157 217,157 217,157 218,157 224,161 266,181 265,181 265,182 265,182 264,185 260,192 259,192 259,192 259,192 259,193 259,194 258,195 258,195 258,195 258,196 258,196 254,204ZM297,338 297,338 306,338 306,338 306,338 307,338 307,338 307,337 307,337 308,337 308,336 308,336 308,336 308,334 308,331 308,326 309,326 309,327 309,327 310,327 310,327 311,328 311,328 312,329 312,329 312,329 313,330 313,331 318,340 319,342 320,342 320,342 320,343 320,343 320,344 321,345 321,346 321,346 321,347 321,348 321,348 321,348 321,349 321,349 321,350 321,351 320,351 320,353 319,354 319,355 318,358 313,356 312,356 312,356 312,356 312,356 311,356 311,356 311,356 311,356 310,356 310,357 310,357 310,357 310,359 309,359 304,363 304,367 304,372 304,372 304,372 304,373 304,373 303,373 303,373 303,372 303,372 303,372 303,372 303,372 302,372 302,371 301,371 298,371 298,371 298,371 297,372 297,372 297,372 297,372 297,372 297,372 296,372 296,372 296,372 285,372 285,372 285,372 273,372 273,371 273,371 273,371 270,368 270,367 270,367 270,367 270,367 270,367 270,366 270,365 270,362 270,361 271,359 271,347 271,346 271,345 271,335 271,335 271,334 272,334 272,333 273,334 273,333 273,333 273,332 273,331 273,331 273,330 278,328 279,328 280,328 282,327 286,326 286,327 286,327 286,327 286,328 286,328 286,328 286,328 286,329 286,329 286,330 286,330 286,330 286,330 286,330 287,330 287,330 288,330 288,330 289,330 289,330 290,330 291,330 292,330 291,328 292,328 292,328 295,327 295,328 295,328 295,328 295,328 295,329 295,329 295,330 295,332 294,332 294,332 294,332Z";

  function parisBasemap() {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 650 465.3");
    svg.setAttribute("aria-hidden", "true");
    for (const [layer, geometry] of [["parks", parisParks], ["river", parisWater]]) {
      const path = document.createElementNS(svg.namespaceURI, "path");
      path.setAttribute("class", "paris-" + layer);
      path.setAttribute("d", geometry);
      svg.append(path);
    }
    const label = document.createElementNS(svg.namespaceURI, "text");
    label.setAttribute("x", "95");
    label.setAttribute("y", "360");
    label.textContent = "Seine";
    svg.append(label);
    return svg;
  }

  function renderMap(places) {
    const map = byId("map");
    map.replaceChildren();
    map.hidden = !components.has("map@0.1");
    if (map.hidden) return;
    const mapped = places.filter(plotted);
    const paris = view.topic_id === "paris1910";
    if (!mapped.length && !paris) {
      map.append(el("p", "No documented map points in this selection.", "detail"));
      return;
    }

    const plot = el("div", "", "map-plot");
    if (paris) {
      plot.classList.add("paris-map");
      plot.append(parisBasemap());
    }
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
      if (paris) {
        pin.style.left = (point.longitude - 2.2909) * 1000 + "%";
        pin.style.top = (48.882 - point.latitude) / .047 * 100 + "%";
        const label = el("span", place.label, "paris-pin-label");
        if (point.longitude > 2.35) label.classList.add("paris-pin-label-left");
        pin.append(label);
      }
      pin.title = place.label;
      plot.append(pin);
    });
    map.append(plot);
    if (paris) {
      const note = el("p", "Modern geography for orientation. North is up. ", "detail map-note");
      note.append(externalLink("https://www.openstreetmap.org/copyright", "© OpenStreetMap contributors (ODbL)"),
        document.createTextNode(" via "),
        externalLink("https://github.com/gicentre/data/tree/master/geoTutorials/paris", "giCentre"));
      map.append(note);
      if (!mapped.length) map.append(el("p", "No documented map points in this selection.", "detail"));
    } else {
      map.append(el("p", "Documented points · north at top", "detail map-note"));
    }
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
    const bundled = globalThis.ckBundledPreviews?.[item.preview_key];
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

  function sourceItems(records) {
    const available = new Map();
    for (const reference of records.flatMap(references)) {
      available.set(JSON.stringify([reference.source_id, reference.locator || ""]), reference);
    }
    const items = [];
    for (const reference of available.values()) {
      const node = sourceButton(reference);
      if (!node) continue;
      const item = el("li", "", "evidence");
      item.append(node);
      if (reference.locator) item.append(el("span", reference.locator, "detail"));
      items.push(item);
    }
    return items;
  }

  function renderSourceList(records) {
    const list = byId("source-list");
    list.replaceChildren(...sourceItems(records));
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
    renderSourceList([...records.narrative, ...records.events, ...records.places, ...records.media,
      ...(view.orientation_places || [])]);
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

  function renderOrientation(places) {
    const list = byId("orientation-list");
    list.replaceChildren();
    for (const place of places) {
      const item = el("li");
      item.append(el("h3", place.label));
      if (place.geometry_note) item.append(el("p", place.geometry_note, "detail"));
      addEvidence(item, place);
      list.append(item);
    }
    byId("orientation-context").hidden = !list.childElementCount;
  }

  function clearExperience() {
    featuredId = undefined;
    featuredDepth = 0;
    renderedReadout = undefined;
    byId("featured-scene-content").replaceChildren();
    unmountMission?.();
    unmountMission = undefined;
    unmountJourney?.();
    unmountJourney = undefined;
    unmountLab?.();
    unmountLab = undefined;
    const records = byId("journey-records");
    if (records.contains(byId("experience"))) records.after(byId("experience"));
    records.hidden = true;
    records.open = false;
    document.documentElement.classList.remove("ck-mission", "ck-journey", "ck-lab");
  }

  function setView(data, linkable = false) {
    if (dialog.open) dialog.close();
    clearExperience();
    view = data;
    state = { ...overviewState(), ...view.initial_state };
    sourceById = new Map(view.sources.map((source) => [source.id, source]));
    components = new Map(view.components.map((component) => [component.type, component]));
    labelsLanguage = languageTag(view.labels_language);
    narrativeLanguage = languageTag(view.language);
    formatDate = new Intl.DateTimeFormat(labelsLanguage, { dateStyle: "long", timeZone: "UTC" });
    const numbers = new Intl.NumberFormat(labelsLanguage, { maximumFractionDigits: 2 });
    formatNumber = (value) => numbers.format(value);
    practices = new Map();
    document.title = view.title;
    renderOrientation(view.orientation_places || []);
    unmountMission = globalThis.ckMission?.mount(byId("mission-experience"), view, {
      inspect: inspectEvidence,
      sourceDialog: dialog,
      preview: mediaPreview,
      linkable,
      dateLabel: (date) => date ? dateLabel(date, null) : null,
      reading: buildSceneReading,
      waiting: sceneWaiting,
      recap: buildRecap,
      readout: buildSceneReadout,
      media: buildSceneMedia,
    });
    if (unmountMission) {
      document.documentElement.classList.add("ck-mission");
      byId("app-status").hidden = true;
      byId("experience").hidden = true;
      return;
    }
    unmountLab = globalThis.ckLab?.mount(byId("lab-experience"), view, {
      inspect: inspectEvidence,
      reading: buildSceneReading,
      check: buildSceneCheck,
      linkable,
      labelsLanguage,
      narrativeLanguage,
    });
    if (unmountLab) {
      document.documentElement.classList.add("ck-lab");
      byId("app-status").hidden = true;
      byId("experience").hidden = true;
      return;
    }
    unmountJourney = globalThis.ckJourney?.mount(byId("journey-experience"), view, {
      sourceDialog: dialog,
      dateLabel: (date) => dateLabel(date, null),
      reading: buildSceneReading,
      waiting: sceneWaiting,
      recap: buildRecap,
      readout: buildSceneReadout,
      media: buildSceneMedia,
      sourceButton: sceneEvidence,
      sourceItems,
      addEvidence,
      account,
      link: externalLink,
      labelsLanguage,
      narrativeLanguage,
      visibleForEvent: (id) => visibleRecords(view, changeSelection(overviewState(), "event", id)),
    });
    if (unmountJourney) {
      document.documentElement.classList.add("ck-journey");
      const records = byId("journey-records");
      records.append(byId("experience"));
      records.hidden = false;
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
    clearExperience();
    renderOrientation([]);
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
    setView(embedded, true);
  } else if (window.parent !== window) {
    startBridge();
  } else {
    fallback();
  }
})();
