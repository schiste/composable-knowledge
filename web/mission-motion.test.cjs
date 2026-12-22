// SPDX-FileCopyrightText: 2026 Christophe Henner and Composable Knowledge contributors
// SPDX-License-Identifier: MIT

const assert = require("node:assert/strict");
const test = require("node:test");
const motion = require("./mission-motion.js");
const { clockBetween } = require("./mission.js");

test("the camera frames each phase and moves between them without a jump", () => {
  assert.deepEqual(motion.frameAt("landing", "moonwalk", 0), motion.FRAMES.landing);
  const middle = motion.frameAt("launch", "earth_orbit", .5);
  assert.ok(middle.zoom < motion.FRAMES.launch.zoom && middle.zoom > motion.FRAMES.earth_orbit.zoom);
  assert.deepEqual(motion.frameAt("unknown", undefined, .5), motion.FRAMES.outbound);
  assert.ok(motion.frameAt("landing", undefined, 0, true).zoom > motion.FRAMES.landing.zoom);
});

test("Earth turns once for each sidereal day of mission time", () => {
  const start = motion.earthView(0, 700000).longitude;
  assert.equal(motion.earthView(86164, 700000).longitude, start - 360);
  assert.equal(motion.turnBetween(350, 10), 20);
  assert.equal(motion.turnBetween(10, 350), -20);
});

test("the globe hides land behind the limb and keeps the rest on the disc", () => {
  const square = motion.parseLand("M-10,-10 10,-10 10,10 -10,10Z");
  const disc = { x: 100, y: 100, radius: 50 };
  assert.equal(motion.globePath(square, { longitude: 180, latitude: 0 }, disc), "");
  const facing = motion.globePath(square, { longitude: 0, latitude: 0 }, disc);
  assert.match(facing, /^M91\.\d 91\.\d/);
  // At the limb the outline follows the edge of the disc instead of crossing it.
  assert.match(motion.globePath(square, { longitude: 90, latitude: 0 }, disc), /A50 50/);
});

test("the flight clock marks interpolated times as approximate", () => {
  const launch = { elapsed_seconds: 0, approximate: false };
  const orbit = { elapsed_seconds: 720, approximate: false };
  assert.deepEqual(clockBetween(launch, orbit, 0), { seconds: 0, approximate: false });
  assert.deepEqual(clockBetween(launch, orbit, .5), { seconds: 360, approximate: true });
  assert.deepEqual(clockBetween(orbit, undefined, .5), { seconds: 720, approximate: false });
});
