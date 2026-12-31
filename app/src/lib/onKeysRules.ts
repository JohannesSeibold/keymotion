// "On the keys now": what the view says about the features' lights, from
// what the device part reports (src-tauri/src/on_keys.rs). Pure:
// `tools/on-keys.test.mjs` runs it under Node.

import type { LightLayer } from "../bindings/LightLayer";
import type { OnKeys } from "../bindings/OnKeys";
import type { RecentLight } from "../bindings/RecentLight";

/** Lights that cover the whole keyboard: nothing below one shows
 *  (on_keys.rs `whole`). */
const WHOLE: ReadonlySet<LightLayer> = new Set(["timer", "game", "music", "gauges", "profile"]);
export const isWhole = (l: LightLayer) => WHOLE.has(l);

/** Short signals that say something: under a light that covers the whole
 *  keyboard they are missed. */
export const SIGNALS: readonly LightLayer[] = ["nudges", "reminders", "alerts", "agent"];

/** Who is on the keys: the light that covers the keyboard (`main`), and the
 *  short ones shown over it. `main` null: the light saved on the keyboard,
 *  with `over` on top. */
export interface Showing {
  main: LightLayer | null;
  over: LightLayer[];
  /** On, but not showing. */
  waiting: LightLayer[];
}

export function showing(s: OnKeys): Showing {
  const shown = s.lights.filter((l) => !l.hidden).map((l) => l.light);
  return {
    main: shown.find(isWhole) ?? null,
    over: shown.filter((l) => !isWhole(l)),
    waiting: s.lights.filter((l) => l.hidden).map((l) => l.light),
  };
}

/** `light` moved to place `to` (0 is the top); the others keep their order. */
export function moved(order: readonly LightLayer[], light: LightLayer, to: number): LightLayer[] {
  const rest = order.filter((l) => l !== light);
  const at = Math.max(0, Math.min(rest.length, to));
  return [...rest.slice(0, at), light, ...rest.slice(at)];
}

/** The signals `light` hides while it shows, in this order: those below it,
 *  when it covers the whole keyboard. */
export function hides(order: readonly LightLayer[], light: LightLayer): LightLayer[] {
  if (!isWhole(light)) return [];
  return order.slice(order.indexOf(light) + 1).filter((l) => SIGNALS.includes(l));
}

/** What a move newly hides: the signals `after` hides and `before` didn't,
 *  each with the topmost light that hides it. */
export function newlyHidden(before: readonly LightLayer[], after: readonly LightLayer[]): { signal: LightLayer; by: LightLayer }[] {
  const out: { signal: LightLayer; by: LightLayer }[] = [];
  for (const signal of SIGNALS) {
    const over = (o: readonly LightLayer[]) => o.slice(0, o.indexOf(signal)).filter(isWhole);
    const by = over(after).find((l) => !over(before).includes(l));
    if (by) out.push({ signal, by });
  }
  return out;
}

/** How long a light showed, in whole seconds (at least 1); null while it
 *  still shows. */
export const seconds = (r: RecentLight): number | null => (r.untilMs === null ? null : Math.max(1, Math.round((r.untilMs - r.fromMs) / 1000)));

/** An agent's light, `claude-code:done`: the agent and the kind of signal. */
export function agentAbout(about: string | null): { agent: string; kind: string } | null {
  if (!about) return null;
  const i = about.lastIndexOf(":");
  return i < 0 ? null : { agent: about.slice(0, i), kind: about.slice(i + 1) };
}
