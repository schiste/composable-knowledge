// SPDX-FileCopyrightText: 2026 Christophe Henner and Composable Knowledge contributors
// SPDX-License-Identifier: MIT

const assert = require("node:assert/strict");
const test = require("node:test");
const { changeSelection, dateMatch, overviewState, visibleRecords, sceneForSelection, sourceURL, previewURL } = require("./view.js");

const {
  checkpoints, clockString, replayPoint, detailLayers, actForPhase, linkedCheckpoint, unrepeatedMeasurements,
} = require("./mission.js");
const journey = require("./journey.js");

const day = (date) => ({ from: "1910-01-" + date, through: "1910-01-" + date, precision: "day" });
const event = (id, label, date, place_ids, claim_ids) => ({ id, label, date, place_ids, claim_ids });
const view = {
  title: "The January 1910 Paris flood",
  language: "en-GB",
  scope_note: "This collection covers January 1910 in Paris.",
  narrative: [
    { id: "navigation-stopped", text: "Navigation on the Seine stopped in Paris on 20 January.", claim_ids: ["navigation-stopped"] },
    { id: "station-flooded", text: "Flooding at Saint-Lazare station interrupted suburban trains.", claim_ids: ["station-flooded"] },
    { id: "gauge-peak", text: "The reading was 8.62 m at Pont d’Austerlitz.", claim_ids: ["gauge-peak"], evidence: [{ source_id: "archives", locator: "Page 1, 28 January entry" }] },
    { id: "combined", text: "The station flooded before the flood peak.", claim_ids: ["station-flooded", "gauge-peak"] },
  ],
  events: [
    event("navigation", "Navigation stopped", day("20"), [], ["navigation-stopped"]),
    event("station", "Saint-Lazare station flooded", day("26"), ["saint-lazare"], ["station-flooded"]),
    event("peak", "Flood peak at Austerlitz gauge", day("28"), ["austerlitz"], ["gauge-peak"]),
  ],
  places: [
    { id: "saint-lazare", label: "Saint-Lazare station", role: "event_site" },
    { id: "austerlitz", label: "Pont d’Austerlitz", role: "measurement_site", coordinates: { latitude: 48.844, longitude: 2.365 } },
    { id: "grands-augustins", label: "Quai des Grands-Augustins", role: "depicted_place", coordinates: { latitude: 48.854, longitude: 2.345 } },
  ],
  media: [{
    id: "quai-photo", date: day("28"), place_ids: ["grands-augustins"], event_ids: [],
    caption: "Quai des Grands-Augustins on 28 January", credit: "Agence Rol / BnF",
    url: "https://catalogue.bnf.fr/ark:/12148/cb40479361t",
    preview_url: "https://example.test/unavailable.jpg",
  }],
  sources: [{ id: "archives", title: "Archives de Paris chronology", url: "https://archives.paris.fr/" }],
  components: ["timeline", "place-list", "map", "media", "explanation", "source-inspector"]
    .map((type) => ({ type: type + "@0.1", mode: type === "media" ? "preview" : null })),
  initial_state: overviewState(),
};

function expectRecords(state, events, places, media) {
  const records = visibleRecords(view, state);
  const ids = (records) => records.map((record) => record.id);
  assert.deepEqual(ids(records.events), events);
  assert.deepEqual(ids(records.places), places);
  assert.deepEqual(ids(records.media), media);
  return records;
}

test("Paris overview, date, event, place and reset share one linked selection", () => {
  let state = overviewState();
  expectRecords(state, ["navigation", "station", "peak"], ["saint-lazare", "austerlitz", "grands-augustins"], ["quai-photo"]);
  state = changeSelection(state, "date", day("20"));
  expectRecords(state, ["navigation"], [], []);
  state = changeSelection(state, "date", day("28"));
  const records = expectRecords(state, ["peak"], ["austerlitz", "grands-augustins"], ["quai-photo"]);
  assert.deepEqual(records.narrative.map((record) => record.id), ["gauge-peak"]);
  const eventState = changeSelection(state, "event", "peak");
  assert.equal(eventState.date_range, null);
  expectRecords(eventState, ["peak"], ["austerlitz"], []);
  state = changeSelection(state, "place", "grands-augustins");
  expectRecords(state, [], ["grands-augustins"], ["quai-photo"]);
  const cleared = changeSelection(state, "clear-place");
  expectRecords(cleared, ["peak"], ["austerlitz", "grands-augustins"], ["quai-photo"]);
  state = changeSelection(state, "date", day("26"));
  assert.equal(state.place_id, null);
  expectRecords(state, ["station"], ["saint-lazare"], []);
  state = changeSelection(state, "date", day("27"));
  expectRecords(state, [], [], []);
  assert.deepEqual(changeSelection(state, "reset"), overviewState());
});

test("date matching preserves uncertainty and excludes unknown dates from filtering", () => {
  const interval = { from: "1910-01-25", through: "1910-01-28", precision: "approximate" };
  assert.equal(dateMatch(interval, day("28")), "possible");
  assert.equal(dateMatch(interval, day("27")), "possible");
  assert.equal(dateMatch(interval, day("26")), "possible");
  assert.equal(dateMatch(interval, day("20")), null);
  assert.equal(dateMatch(interval, { from: "1910-01-25", through: "1910-01-28" }), "documented");
  assert.equal(dateMatch(null, day("28")), null);
  assert.equal(dateMatch(null, null), "unknown");
});

test("explicit event relation can include undated media independently of a calendar date", () => {
  const linked = { ...view, media: [{ ...view.media[0], date: null, event_ids: ["peak"] }] };
  assert.equal(visibleRecords(linked, changeSelection(overviewState(), "event", "peak")).media[0].id, "quai-photo");
  assert.equal(visibleRecords(linked, changeSelection(overviewState(), "date", day("28"))).media.length, 0);
});

test("sources are web URLs and exported previews are local raster data", () => {
  assert.equal(sourceURL("javascript:alert(1)"), null);
  assert.equal(sourceURL("https://user:pass@example.com/"), null);
  assert.equal(sourceURL("https://example.com/record#locator"), "https://example.com/record#locator");
  assert.equal(previewURL("data:image/svg+xml;base64,YQ=="), null);
  assert.equal(previewURL("data:image/png;base64,YQ=="), "data:image/png;base64,YQ==");
  assert.equal(previewURL("https://example.com/photo.jpg"), null);
});

module.exports = view;


test("mission replay orders selected events by their clock and preserves date or place filters via the standard view", () => {
  const pack = require("../data/packs/apollo11/v2.json");
  const selected = [pack.events.at(-1), pack.events[0], pack.events[6]];
  const mission = {
    presentation: pack.presentation,
    initial_state: {},
    components: [{ type: "timeline@0.1" }],
    events: selected,
  };
  assert.deepEqual(checkpoints(mission).map((event) => event.id), ["launch", "landing", "splashdown"]);
  assert.equal(clockString(pack.events.at(-1).flight_checkpoint.elapsed_seconds), "195:18:35");
  assert.deepEqual(checkpoints({ ...mission, initial_state: { date_range: pack.scope } }), []);
  assert.deepEqual(checkpoints({ ...mission, initial_state: { place_id: "tranquility" } }), []);
  assert.deepEqual(checkpoints({ ...mission, presentation: undefined }), []);
});


test("mission replay keeps fractional progress between documented checkpoints", () => {
  assert.deepEqual(replayPoint(6.5, 11), { index: 6, offset: 0.5 });
  assert.deepEqual(replayPoint(7, 11), { index: 7, offset: 0 });
  assert.deepEqual(replayPoint(-1, 11), { index: 0, offset: 0 });
  assert.deepEqual(replayPoint(11.9, 11), { index: 11, offset: 0 });
});


test("mission depth reveals separate data layers across the range", () => {
  assert.deepEqual(detailLayers(0, 4), {
    clock: false, mechanics: false, onboard: false, engineering: false, interval: false, measurements: 0,
  });
  assert.equal(detailLayers(18, 4).clock, true);
  assert.equal(detailLayers(29, 4).measurements, 1);
  assert.equal(detailLayers(45, 4).mechanics, true);
  assert.equal(detailLayers(59, 4).onboard, true);
  assert.equal(detailLayers(59, 4).engineering, false);
  assert.equal(detailLayers(75, 4).measurements, 3);
  assert.equal(detailLayers(75, 4).interval, false);
  assert.deepEqual(detailLayers(100, 4), {
    clock: true, mechanics: true, onboard: true, engineering: true, interval: true, measurements: 4,
  });
  assert.equal(detailLayers(100, 0).measurements, 0);
  assert.equal(detailLayers(100, 0).onboard, false);
  assert.equal(detailLayers(0, 4, false).measurements, 4);
});


test("portable scenes follow the visible event and don't widen the ordinary media results", () => {
  const peak = { id: "reading", event_id: "peak", media: { media_id: "context-photo", role: "archival_context" } };
  const sceneIn = (state) => sceneForSelection([peak], visibleRecords(view, state).events.map((event) => event.id));
  const state = overviewState();
  assert.equal(sceneIn(state), peak);
  assert.equal(sceneIn(changeSelection(state, "date", day("28"))), peak);
  assert.equal(sceneIn(changeSelection(state, "date", day("26"))), undefined);
  const event = changeSelection(state, "event", "peak");
  assert.equal(sceneIn(event), peak);
  assert.deepEqual(visibleRecords(view, event).media, []);
});

test("a shared address opens only a checkpoint of this mission", () => {
  const events = [{ id: "launch" }, { id: "landing" }];
  assert.equal(linkedCheckpoint(events, "#landing"), 1);
  assert.equal(linkedCheckpoint(events, "#mission-record"), -1);
  assert.equal(linkedCheckpoint(events, ""), -1);
  assert.equal(linkedCheckpoint(events, "#%E0%A4%A"), -1);
});

test("a headline readout replaces its own measurement and keeps the rest", () => {
  const measurements = [{ quantity: "Alarms" }, { quantity: "Height" }];
  assert.deepEqual(unrepeatedMeasurements(measurements, { quantity: "Alarms" }), [{ quantity: "Height" }]);
  assert.deepEqual(unrepeatedMeasurements(measurements, { label: "Cutoff" }), measurements);
  assert.deepEqual(unrepeatedMeasurements(measurements, undefined), measurements);
});

test("flight checkpoints span four acts with stable boundary phases", () => {
  assert.deepEqual(
    ["launch", "moon_burn", "outbound", "lunar_orbit", "landing", "moonwalk", "lunar_ascent", "splashdown"].map(actForPhase),
    [0, 0, 0, 1, 1, 2, 3, 3],
  );
  assert.equal(actForPhase("missing"), -1);
});

test("a generic journey orders usable events and preserves an explicitly filtered initial view", () => {
  const data = {
    ...view,
    topic_id: "any-topic",
    presentation: "checkpoint-journey@0.1",
    events: [view.events[2], { ...view.events[0], id: "unknown", date: null }, ...view.events.slice(0, 2)],
  };
  const ids = (data) => journey.checkpoints(data).map((event) => event.id);
  assert.deepEqual(ids(data), ["navigation", "station", "peak"]);
  assert.deepEqual(ids({ ...data, initial_state: { event_id: "peak" } }), ids(data));
  assert.deepEqual(ids({ ...data, initial_state: { event_id: "unknown" } }), []);
  assert.deepEqual(ids({ ...data, initial_state: { date_range: day("28") } }), []);
  assert.deepEqual(ids({ ...data, initial_state: { place_id: "austerlitz" } }), []);
  assert.deepEqual(ids({ ...data, presentation: "apollo11-flight@0.1" }), []);
  assert.deepEqual(ids({ ...data, components: [] }), []);
  assert.deepEqual(ids({ ...data, events: data.events.slice(0, 2) }), []);
});

test("journey links only consecutive checkpoints with one documented point each", () => {
  const site = (id, longitude) => ({ id, coordinates: { longitude, latitude: 0 } });
  const a = site("a", 179);
  const b = site("b", -178);
  const c = site("c", 120);
  assert.deepEqual(journey.checkpointLinks([[a], [b], [], [c], [a, b], [c], [c]]), [
    { from: a.coordinates, to: b.coordinates, index: 1 },
  ]);
  const project = journey.projection([a.coordinates, b.coordinates]);
  assert.equal(project.width, 12);
  const [ax] = project.point(a.coordinates);
  const [bx] = project.point(b.coordinates);
  assert.equal(Math.round(bx - ax), 250);
  assert.match(journey.mapLink(project, a.coordinates, b.coordinates), new RegExp(`L${bx},225`));
});

test("nearby journey markers move apart while keeping their documented anchors", () => {
  const first = journey.markerPosition([500, 300], []);
  const second = journey.markerPosition([503, 301], [first]);
  assert.deepEqual(first, [500, 300]);
  assert.ok(Math.hypot(second[0] - first[0], second[1] - first[1]) >= 70);
  assert.deepEqual(journey.markerPosition([0, 450], []), [28, 422]);
});
