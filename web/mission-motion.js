// SPDX-FileCopyrightText: 2026 Christophe Henner and Composable Knowledge contributors
// SPDX-License-Identifier: MIT

(() => {
  "use strict";

  const CENTER = { x: 480, y: 175 };
  const EARTH = { x: 111, y: 251, radius: 87 };
  const MOON = { x: 783, y: 157, radius: 55 };
  const OVERVIEW = { x: CENTER.x, y: CENTER.y, zoom: 1 };
  // Framing in chart units. Close views separate the stops that crowd together near each body.
  const FRAMES = {
    launch: { x: 235, y: 168, zoom: 1.5 },
    earth_orbit: { x: 270, y: 165, zoom: 1.45 },
    moon_burn: { x: 310, y: 155, zoom: 1.35 },
    outbound: OVERVIEW,
    lunar_orbit: { x: 745, y: 135, zoom: 1.6 },
    lunar_descent: { x: 790, y: 130, zoom: 2 },
    landing: { x: 795, y: 125, zoom: 2.3 },
    moonwalk: { x: 795, y: 125, zoom: 2.3 },
    lunar_ascent: { x: 805, y: 130, zoom: 1.9 },
    earth_burn: { x: 790, y: 165, zoom: 1.35 },
    reentry: { x: 270, y: 235, zoom: 1.35 },
    splashdown: { x: 205, y: 245, zoom: 1.7 },
  };
  // Earth turns once per sidereal day, so its rotation shows how much time a leg took.
  const SIDEREAL_DAY = 86164;
  const RADIANS = Math.PI / 180;

  const mix = (from, to, amount) => from + (to - from) * amount;
  const turnBetween = (from, to) => ((to - from) % 360 + 540) % 360 - 180;

  function frameAt(phase, upcoming, amount, narrow = false) {
    const from = FRAMES[phase] || OVERVIEW;
    const to = FRAMES[upcoming] || from;
    const zoom = mix(from.zoom, to.zoom, amount);
    return {
      x: mix(from.x, to.x, amount),
      y: mix(from.y, to.y, amount),
      zoom: narrow ? 1 + (zoom - 1) * 1.9 : zoom,
    };
  }

  // The view starts over the Americas for liftoff and tilts north for the Pacific recovery.
  function earthView(elapsed, duration) {
    return { longitude: -98 - 360 * elapsed / SIDEREAL_DAY, latitude: mix(-28, 24, elapsed / duration) };
  }

  // The shared outline is stored for SVG, where y grows southward.
  function parseLand(data) {
    return data.split("Z").filter(Boolean).map((ring) => ring.replace("M", "").trim().split(" ").map((pair) => {
      const [longitude, south] = pair.split(",").map((value) => Number(value) * RADIANS);
      return { longitude, sin: Math.sin(-south), cos: Math.cos(south) };
    }));
  }

  // Orthographic projection. Where a coast passes behind the limb, the outline follows the limb.
  function globePath(rings, view, { x, y, radius }) {
    const sinView = Math.sin(view.latitude * RADIANS);
    const cosView = Math.cos(view.latitude * RADIANS);
    const center = view.longitude * RADIANS;
    const place = (east, north) => `${(x + east * radius).toFixed(1)} ${(y - north * radius).toFixed(1)}`;
    const limb = ({ east, north }) => {
      const length = Math.hypot(east, north) || 1;
      return { east: east / length, north: north / length };
    };
    let path = "";
    for (const ring of rings) {
      const points = ring.map((point) => {
        const angle = point.longitude - center;
        return {
          east: point.cos * Math.sin(angle),
          north: cosView * point.sin - sinView * point.cos * Math.cos(angle),
          visible: sinView * point.sin + cosView * point.cos * Math.cos(angle) > 0,
        };
      });
      const start = points.findIndex((point) => point.visible);
      if (start < 0) continue;
      path += `M${place(points[start].east, points[start].north)}`;
      let last = points[start];
      let hidden = false;
      for (let offset = 1; offset <= points.length; offset += 1) {
        const point = points[(start + offset) % points.length];
        if (!point.visible) {
          hidden = true;
          continue;
        }
        if (hidden) {
          const exit = limb(last);
          const entry = limb(point);
          const clockwise = exit.east * entry.north - exit.north * entry.east < 0 ? 1 : 0;
          path += `L${place(exit.east, exit.north)}A${radius} ${radius} 0 0 ${clockwise} ${place(entry.east, entry.north)}`;
          hidden = false;
        }
        path += `L${place(point.east, point.north)}`;
        last = point;
      }
      path += "Z";
    }
    return path;
  }

  function orbitAt(turns) {
    const angle = turns * 2 * Math.PI;
    const along = 82 * Math.cos(angle);
    const across = 27 * Math.sin(angle);
    const x = MOON.x + along * .94 + across * .34;
    const y = MOON.y - along * .34 + across * .94;
    const hidden = Math.sin(angle) < 0 && Math.hypot(x - MOON.x, y - MOON.y) < MOON.radius;
    return { x, y, hidden };
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { FRAMES, frameAt, earthView, parseLand, globePath, orbitAt, turnBetween };
  }
  if (typeof document === "undefined") return;

  function create(scene, { still, narrow, onMove }) {
    const query = (selector) => scene.querySelector(selector);
    const camera = query(".mission-camera");
    const starfield = query(".mission-starfield");
    const pointer = query(".mission-pointer");
    const land = query(".mission-earth-land");
    const module = query(".mission-orbiting-module");
    const rings = parseLand(globalThis.ckJourneyLand);
    const current = { ...OVERVIEW, longitude: -98, latitude: -28 };
    let target;
    let drawnView;
    let frame = 0;
    let last;

    function draw() {
      const { x, y, zoom, craft } = current;
      camera.setAttribute("transform", `translate(${(CENTER.x - x * zoom).toFixed(2)} ${(CENTER.y - y * zoom).toFixed(2)}) scale(${zoom.toFixed(4)})`);
      // Distant stars shift less than the scene.
      const depth = 1.12 + .06 * (zoom - 1);
      starfield.setAttribute("transform", `translate(${(CENTER.x - (CENTER.x + (x - CENTER.x) * .1) * depth).toFixed(2)} ${(CENTER.y - (CENTER.y + (y - CENTER.y) * .1) * depth).toFixed(2)}) scale(${depth.toFixed(4)})`);
      scene.style.setProperty("--zoom", zoom.toFixed(3));
      const size = zoom ** -.45;
      pointer.setAttribute("transform", `translate(${craft.x.toFixed(2)} ${craft.y.toFixed(2)}) scale(${size.toFixed(3)})`);
      const orbit = orbitAt(current.orbit);
      module.setAttribute("transform", `translate(${orbit.x.toFixed(2)} ${orbit.y.toFixed(2)}) scale(${size.toFixed(3)})`);
      module.classList.toggle("mission-behind-moon", orbit.hidden);
      const view = `${current.longitude.toFixed(1)} ${current.latitude.toFixed(1)}`;
      if (view !== drawnView) {
        land.setAttribute("d", globePath(rings, current, EARTH));
        drawnView = view;
      }
      onMove({
        x: CENTER.x + (craft.x - x) * zoom,
        y: CENTER.y + (craft.y - y) * zoom,
        size: size * zoom,
      });
    }

    function approach(seconds) {
      const gentle = 1 - Math.exp(-seconds * 4.2);
      const close = 1 - Math.exp(-seconds * (target.direct ? 40 : 7));
      let remaining = 0;
      for (const [key, precision] of [["x", 1], ["y", 1], ["zoom", 100], ["latitude", 1], ["orbit", 100]]) {
        const distance = target[key] - current[key];
        current[key] += distance * (key === "orbit" ? close : gentle);
        remaining = Math.max(remaining, Math.abs(distance) * precision);
      }
      const turn = turnBetween(current.longitude, target.longitude);
      current.longitude += turn * gentle;
      for (const axis of ["x", "y"]) {
        const distance = target.craft[axis] - current.craft[axis];
        current.craft[axis] += distance * close;
        remaining = Math.max(remaining, Math.abs(distance));
      }
      return Math.max(remaining, Math.abs(turn));
    }

    function step(now) {
      const remaining = approach(last === undefined ? 1 / 60 : Math.min(now - last, 100) / 1000);
      last = now;
      if (remaining < .05) {
        settle();
        return;
      }
      draw();
      frame = requestAnimationFrame(step);
    }

    function settle() {
      cancelAnimationFrame(frame);
      frame = 0;
      last = undefined;
      Object.assign(current, target, { craft: { ...target.craft } });
      draw();
    }

    return {
      aim({ phase, upcoming, amount, craft, elapsed, duration, orbit, follow, direct }) {
        const view = follow ? frameAt(phase, upcoming, amount, narrow.matches) : OVERVIEW;
        target = { ...view, ...earthView(elapsed, duration), craft, orbit, direct };
        current.craft ||= { ...craft };
        current.orbit ??= orbit;
        if (still.matches) settle();
        else if (!frame) frame = requestAnimationFrame(step);
      },
      stop: () => cancelAnimationFrame(frame),
    };
  }

  globalThis.ckMissionMotion = { create };
})();
