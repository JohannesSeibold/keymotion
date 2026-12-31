import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hidFromCode } from "../app/src/lib/hidCodes.ts";
import { DEFAULTS, GLOW_TIMES, SPEEDS, stationary, TH99_ISO_DE, th99Key, WATER_DROP, WaterDrops } from "../app/src/lib/waterDrop.ts";

const geometry = new URL(`../app/src/bindings/geometry-${TH99_ISO_DE}.json`, import.meta.url);
const { keys } = JSON.parse(readFileSync(geometry, "utf8"));
const key = (code) => th99Key(keys, hidFromCode(code) ?? code);
const catalog = JSON.parse(readFileSync(new URL("../app/src/bindings/lighting-catalog.json", import.meta.url), "utf8"));
const effects = [WATER_DROP, ...catalog.map((f) => f.id).filter(Boolean)];
const distance = (a, b) => Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2);

test("the TH99 uses physical positions, including German ISO and the separate numpad", () => {
  assert.equal(keys.length, 103);
  assert.equal(new Set(keys.map((k) => k.led)).size, 103);
  for (const [code, label, led] of [
    ["KeyG", "G", 60], ["KeyY", "Z", 43], ["KeyZ", "Y", 74],
    ["Semicolon", "Ö", 65], ["Quote", "Ä", 66], ["BracketLeft", "Ü", 48],
    ["IntlBackslash", "<", 111], ["Backslash", "#", 110], ["IntlHash", "#", 110],
    ["Digit1", "1", 20], ["Numpad1", "1", 86],
    ["AudioVolumeMute", "Mute", 16], ["AudioVolumeDown", "Vol−", 15],
    ["AudioVolumeUp", "Vol+", 14], ["LaunchApp2", "Calc", 109],
  ]) {
    assert.equal(key(code).led, led);
    assert.equal(key(code).label, label);
  }
  assert.equal(key("Unidentified"), undefined);
});

test("water drop starts in the chosen color and never adds white while fading", () => {
  const source = key("KeyG");
  for (const [color, r, g, b] of [
    ["#139FFF", 19, 159, 255], ["#FF4400", 255, 68, 0],
    ["#0000FF", 0, 0, 255], ["#00FF00", 0, 255, 0],
    ["#010203", 1, 2, 3], ["#FFFFFF", 255, 255, 255],
  ]) {
    const drops = new WaterDrops(keys);
    drops.pulse(source, 0, WATER_DROP, { ...DEFAULTS, color });
    assert.deepEqual(drops.frame(0), [{ led: source.led, r, g, b }]);
    for (let t = 0; t <= 560; t += 10) {
      for (const p of drops.frame(t)) {
        assert.ok(p.r <= r && p.g <= g && p.b <= b, color + " at " + t);
      }
    }
  }
  const dark = new WaterDrops(keys);
  dark.pulse(source, 0, WATER_DROP, { ...DEFAULTS, color: "#000000" });
  assert.deepEqual(dark.frame(0), []);
});

test("all 103 water drop origins reach exactly the selected neighbors at every speed", () => {
  for (const source of keys) {
    for (const radius of [1, 2, 3]) {
      const expected = new Set(keys.filter((other) => distance(source, other) <= radius).map((k) => k.led));
      for (const speed of SPEEDS) {
        const drops = new WaterDrops(keys);
        drops.pulse(source, 0, WATER_DROP, { ...DEFAULTS, radius, speed });
        assert.deepEqual(drops.frame(0).map((k) => k.led), [source.led]);
        const lit = new Set();
        for (let time = 0; time < 1000 * radius / speed + DEFAULTS.glowMs; time += 40) {
          for (const pixel of drops.frame(time)) lit.add(pixel.led);
        }
        assert.deepEqual(lit, expected, source.id + " / " + radius + " / " + speed);
        assert.deepEqual(drops.frame(1000 * radius / speed + DEFAULTS.glowMs), []);
        assert.equal(drops.active, false);
      }
    }
  }
});

test("travel time and local lifetime are independent for all combinations on G", () => {
  const neighbor = key("KeyH").led;
  for (const speed of SPEEDS) {
    for (const glowMs of GLOW_TIMES) {
      const drops = new WaterDrops(keys);
      drops.pulse(key("KeyG"), 0, WATER_DROP, { ...DEFAULTS, speed, glowMs });
      const arrival = 1000 / speed;
      const lit = (t) => drops.frame(t).some((p) => p.led === neighbor);
      assert.equal(lit(arrival - 0.1), false);
      assert.equal(lit(arrival), true);
      assert.equal(lit(arrival + 0.8 * glowMs), true);
      assert.equal(lit(arrival + glowMs), false);
    }
  }
});

test("every live variation responds to both controls and expires within the local area", () => {
  const source = key("KeyG");
  const near = new Set(keys.filter((k) => distance(source, k) <= 3).map((k) => k.led));
  const run = (effect, speed, glowMs) => {
    const drops = new WaterDrops(keys);
    drops.pulse(source, 0, effect, { ...DEFAULTS, speed, glowMs, radius: 30 });
    const trace = [];
    for (let t = 0; t < 7000 && drops.active; t += 20) {
      for (const p of drops.frame(t)) {
        assert.ok(near.has(p.led), "outside the radius");
        assert.ok([p.r, p.g, p.b].every((v) => Number.isInteger(v) && v >= 0 && v <= 255));
        trace.push([t, p.led, p.r, p.g, p.b]);
      }
    }
    assert.equal(drops.active, false);
    return trace;
  };
  assert.equal(effects.length, 20);
  for (const effect of effects) {
    const slow = run(effect, 2, 180);
    const fast = run(effect, 20, 180);
    const long = run(effect, 20, 800);
    assert.ok(slow.length && fast.length && long.length);
    assert.notDeepEqual(slow, fast, "speed changes the animation for " + effect);
    if (!stationary(effect)) assert.ok(slow.at(-1)[0] > fast.at(-1)[0], "spread for " + effect);
    assert.ok(long.at(-1)[0] > fast.at(-1)[0], "duration for " + effect);
  }
  assert.deepEqual(run(0, 8, 180), []);
});

test("two simultaneous drops, explicit cancellation and silence after release", () => {
  const drops = new WaterDrops(keys);
  drops.pulse(key("KeyG"), 0, WATER_DROP, DEFAULTS);
  drops.pulse(key("Numpad1"), 0, WATER_DROP, DEFAULTS);
  assert.deepEqual(drops.frame(0).map((p) => p.led), [60, 86]);
  drops.clear();
  assert.deepEqual(drops.frame(30), []);
});
