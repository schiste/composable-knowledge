// SPDX-FileCopyrightText: 2026 Christophe Henner and Composable Knowledge contributors
// SPDX-License-Identifier: MIT

const assert = require("node:assert/strict");
const test = require("node:test");
const journey = require("./journey.js");

test("the traveller crosses the antimeridian the short way", () => {
  const fiji = { longitude: 178, latitude: -18 };
  const samoa = { longitude: -172, latitude: -14 };
  const project = journey.projection([fiji, samoa]);
  const [start] = journey.alongLink(project, fiji, samoa, 0);
  const [middle, latitude] = journey.alongLink(project, fiji, samoa, .5);
  const [end] = journey.alongLink(project, fiji, samoa, 1);
  assert.equal(end - start, 10);
  assert.equal(middle - start, 5);
  assert.equal(latitude, -16);
});

test("only a step to a neighbouring checkpoint travels along its link", () => {
  const links = [{ index: 1 }, { index: 3 }];
  assert.deepEqual(journey.legBetween(links, 0, 1), { link: links[0], forward: true });
  assert.deepEqual(journey.legBetween(links, 3, 2), { link: links[1], forward: false });
  assert.equal(journey.legBetween(links, 1, 2), undefined);
  assert.equal(journey.legBetween(links, 0, 3), undefined);
});
