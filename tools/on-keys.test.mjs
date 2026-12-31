// node --test tools/on-keys.test.mjs
// Who is on the keys, and what a new order hides (app/src/lib/onKeysRules.ts).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { agentAbout, hides, isWhole, moved, newlyHidden, seconds, showing, SIGNALS } from "../app/src/lib/onKeysRules.ts";

const ORDER = ["nudges", "reminders", "alerts", "agent", "timer", "game", "music", "gauges", "profile"];
const on = (light, hidden = null) => ({ light, hidden });

test("the same lights and order as the device part", () => {
  const rust = readFileSync(new URL("../app/src-tauri/src/on_keys.rs", import.meta.url), "utf8");
  const list = rust.match(/DEFAULT_ORDER: \[LightLayer; \d+\] = \[([^\]]+)\]/)[1].match(/LightLayer::(\w+)/g);
  assert.deepEqual(list.map((l) => l.slice(12).toLowerCase()), ORDER);
  const whole = rust.match(/matches!\(self, ([^)]+)\)/)[1].match(/Self::(\w+)/g).map((l) => l.slice(6).toLowerCase());
  assert.deepEqual(ORDER.filter(isWhole).sort(), whole.sort());
  assert.deepEqual([...ORDER.filter((l) => !isWhole(l))], [...SIGNALS]);
});

test("who shows, over what, and who waits", () => {
  const s = { lights: [on("agent"), on("music"), on("gauges", { by: "light", light: "music" })] };
  assert.deepEqual(showing(s), { main: "music", over: ["agent"], waiting: ["gauges"] });
  assert.deepEqual(showing({ lights: [on("alerts")] }), { main: null, over: ["alerts"], waiting: [] });
  assert.deepEqual(showing({ lights: [] }), { main: null, over: [], waiting: [] });
});

test("a move keeps the others in their order", () => {
  assert.deepEqual(moved(ORDER, "music", 0), ["music", "nudges", "reminders", "alerts", "agent", "timer", "game", "gauges", "profile"]);
  assert.deepEqual(moved(ORDER, "nudges", 99).at(-1), "nudges");
  assert.deepEqual(moved(ORDER, "game", ORDER.indexOf("game")), ORDER);
});

test("what a new order hides is said once, with what hides it", () => {
  const up = moved(ORDER, "music", 2);
  assert.deepEqual(newlyHidden(ORDER, up), [
    { signal: "alerts", by: "music" },
    { signal: "agent", by: "music" },
  ]);
  assert.deepEqual(hides(up, "music"), ["alerts", "agent"]);
  assert.deepEqual(newlyHidden(up, moved(up, "music", 1)), [{ signal: "reminders", by: "music" }]);
  assert.deepEqual(newlyHidden(ORDER, moved(ORDER, "gauges", 4)), [], "above the timer, below every signal");
  assert.deepEqual(newlyHidden(up, ORDER), [], "back to the default hides nothing");
  assert.deepEqual(hides(ORDER, "agent"), []);
});

test("times and agents", () => {
  assert.equal(seconds({ fromMs: 0, untilMs: null }), null);
  assert.equal(seconds({ fromMs: 0, untilMs: 200 }), 1);
  assert.equal(seconds({ fromMs: 1000, untilMs: 5200 }), 4);
  assert.deepEqual(agentAbout("claude-code:done"), { agent: "claude-code", kind: "done" });
  assert.deepEqual(agentAbout(":try"), { agent: "", kind: "try" });
  assert.equal(agentAbout(null), null);
});
