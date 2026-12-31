import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hidFromCode } from "../app/src/lib/hidCodes.ts";
import { DURATIONS, TH99_ISO_DE, th99Key, WaterDrops } from "../app/src/lib/waterDrop.ts";

const geometry = new URL(`../app/src/bindings/geometry-${TH99_ISO_DE}.json`, import.meta.url);
const { keys } = JSON.parse(readFileSync(geometry, "utf8"));
const key = (code) => th99Key(keys, hidFromCode(code) ?? code);
const defaults = { color: "#139FFF", radius: 3, duration: 540 };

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

test("every key, radius and speed: center first, no wrap-around, silent after expiry", () => {
  for (const source of keys) {
    for (const radius of [1, 2, 3]) {
      const expected = new Set(keys.filter((other) =>
        Math.hypot(source.x + source.w / 2 - other.x - other.w / 2,
          source.y + source.h / 2 - other.y - other.h / 2) <= radius).map((k) => k.led));
      for (const duration of DURATIONS) {
        const drops = new WaterDrops(keys);
        const opts = { ...defaults, radius, duration };
        drops.pulse(source, 0);
        const centers = drops.frame(0, opts).map((k) => k.led);
        assert.deepEqual(centers, [source.led]);
        const lit = new Set();
        for (let time = 0; time < duration; time += 40) {
          for (const pixel of drops.frame(time, opts)) lit.add(pixel.led);
        }
        assert.deepEqual(lit, expected, source.id + " / " + radius + " / " + duration);
        assert.deepEqual(drops.frame(duration, opts), []);
        assert.equal(drops.active, false);
      }
    }
  }
});

test("two simultaneous drops, explicit cancellation and a hard three-key limit", () => {
  const drops = new WaterDrops(keys);
  drops.pulse(key("KeyG"), 0);
  drops.pulse(key("Numpad1"), 0);
  assert.deepEqual(drops.frame(0, defaults).map((p) => p.led), [60, 86]);
  drops.clear();
  assert.deepEqual(drops.frame(30, defaults), []);
  drops.pulse(key("KeyG"), 100);
  const far = key("KeyL").led;
  for (let t = 100; t < 650; t += 10) {
    assert.ok(!drops.frame(t, { ...defaults, radius: 10 }).some((p) => p.led === far));
  }
});
