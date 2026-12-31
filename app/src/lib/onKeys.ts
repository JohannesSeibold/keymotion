// Who is on the keys now, from the device part (src-tauri/src/on_keys.rs):
// the lights that are on, what hides those that don't show, their order and
// what showed a moment ago. Followed from the start: every page says it.

import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { create } from "zustand";
import type { HiddenBy } from "../bindings/HiddenBy";
import type { LightLayer } from "../bindings/LightLayer";
import type { LightNow } from "../bindings/LightNow";
import type { OnKeys } from "../bindings/OnKeys";
import { follow } from "./follow";
import { inTauri } from "./ipc";
import { isWhole } from "./onKeysRules";

const EVENT = "on-keys";
const mockOn = import.meta.env.DEV && !inTauri;

interface OnKeysStore {
  state: OnKeys | null;
  /** Put the lights in this order, the top one first (null: as they come). */
  setOrder: (order: LightLayer[] | null) => Promise<void>;
}

export const useOnKeys = create<OnKeysStore>((set) => ({
  state: null,
  setOrder: async (order) => set({ state: await saveOrder(order) }),
}));

const read = (): Promise<OnKeys> => (mockOn ? Promise.resolve(mockState()) : invoke<OnKeys>("on_keys_state"));

function saveOrder(order: LightLayer[] | null): Promise<OnKeys> {
  if (!mockOn) return invoke<OnKeys>("on_keys_order", { order });
  if (new URLSearchParams(location.search).get("keysFail") !== null) return Promise.reject("light order not saved: test");
  mock.order = order ?? [...MOCK_ORDER];
  return Promise.resolve(mockState());
}

/** Follow it while the app runs. Returns the stop function. */
export const followOnKeys = (): (() => void) =>
  follow<OnKeys>(
    read,
    (cb) => {
      if (mockOn) {
        mock.tell = cb;
        return Promise.resolve(() => {
          mock.tell = null;
        });
      }
      return listen<OnKeys>(EVENT, (e) => cb(e.payload));
    },
    (state) => useOnKeys.setState({ state }),
  );

// The browser stand-in: `?keys=music` (the music over the gauges), `=nudge`
// (a reminder's wave comes now and then), `=agent`, `=preview`, `=game`
// (a game wants quiet), `=none`. The switches of the features' own pages
// don't change it there.
const MOCK_ORDER: LightLayer[] = ["nudges", "reminders", "alerts", "agent", "timer", "game", "music", "gauges", "profile"];

const mock = {
  order: [...MOCK_ORDER],
  on: new Set<LightLayer>(),
  tell: null as ((s: OnKeys) => void) | null,
  started: false,
};

function mockStart() {
  if (mock.started) return;
  mock.started = true;
  const p = new URLSearchParams(location.search).get("keys");
  if (p === "none" || p === null) return;
  mock.on = new Set<LightLayer>(p === "agent" ? ["agent", "music", "gauges"] : ["music", "gauges"]);
  if (p !== "nudge") return;
  window.setInterval(() => {
    mock.on.add("nudges");
    mock.tell?.(mockState());
    window.setTimeout(() => {
      mock.on.delete("nudges");
      mock.tell?.(mockState());
    }, 3500);
  }, 9000);
}

function mockState(): OnKeys {
  mockStart();
  const p = new URLSearchParams(location.search).get("keys");
  let cover: LightLayer | null = null;
  const lights: LightNow[] = mock.order
    .filter((l) => mock.on.has(l))
    .map((light) => {
      let hidden: HiddenBy | null = null;
      if (p === "preview") hidden = { by: "preview" };
      else if (p === "game") hidden = { by: "game" };
      else if (cover) hidden = { by: "light", light: cover };
      else if (isWhole(light)) cover = light;
      return { light, hidden };
    });
  const now = Date.now();
  const minute = 60_000;
  return {
    order: [...mock.order],
    defaultOrder: mock.order.every((l, i) => l === MOCK_ORDER[i]),
    lights,
    preview: p === "preview" ? "lighting.preview" : null,
    recent:
      p === "none" || p === null
        ? []
        : [
            ...(mock.on.has("nudges") ? [{ light: "nudges" as const, about: "Drink water", fromMs: now, untilMs: null }] : []),
            { light: "agent", about: "claude-code:done", fromMs: now - 3 * minute, untilMs: now - 3 * minute + 2000 },
            { light: "nudges", about: "Stand up", fromMs: now - 24 * minute, untilMs: now - 24 * minute + 4000 },
            { light: "music", about: null, fromMs: now - 26 * minute, untilMs: null },
          ],
  };
}
