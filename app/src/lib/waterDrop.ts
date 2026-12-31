import type { KeyGeo } from "../bindings/KeyGeo";
import type { LedColor } from "../bindings/LedColor";

export const TH99_ISO_DE = "epomaker-th99-iso-de";
const mediaKeys: Readonly<Record<string, string>> = {
  AudioVolumeMute: "mute",
  AudioVolumeDown: "volume-down",
  AudioVolumeUp: "volume-up",
  LaunchApp2: "calculator",
};

export function th99Key(keys: readonly KeyGeo[], hid: number | string): KeyGeo | undefined {
  if (typeof hid === "string") return keys.find((k) => k.id === mediaKeys[hid]);
  // On German ISO, Windows reports the # key next to Enter as Backslash.
  return keys.find((k) => k.hid === (hid === 0x31 ? 0x32 : hid));
}

// The ids 1–19 follow lighting-catalog.json. These are local, key-triggered
// interpretations. No firmware effect packet accepts a per-key glow time.
export const WATER_DROP = -1;
export const SPEEDS = [2, 3, 4, 5, 6, 8, 10, 12, 16, 20];
export const GLOW_TIMES = [100, 140, 180, 220, 280, 360, 450, 600, 800, 1000, 1500, 2000, 3000];
export const DEFAULTS = { radius: 3, speed: 8, glowMs: 180, brightness: 5, color: "#139FFF" };
export type DropSettings = typeof DEFAULTS;
export const stationary = (effect: number) => effect === 1 || effect === 2 || effect === 3;

const center = (k: KeyGeo) => ({ x: k.x + k.w / 2, y: k.y + k.h / 2 });
const smooth = (v: number) => v * v * (3 - 2 * v);

type Light = { x: number; y: number; led: number; wide: boolean };
type Flash = { led: number; start: number; r: number; g: number; b: number };
type Wave = { effect: number; glowMs: number; speed: number; end: number; flashes: Flash[] };

// Path length in key spacings. The speed controls only the arrival time.
// Local coordinates keep the whole pattern inside the selected circle.
function path(effect: number, x: number, y: number, d: number, radius: number, seed: number, top: boolean) {
  const turn = (Math.atan2(y, x) / (Math.PI * 2) + 1) % 1;
  switch (effect) {
    case 1: return 0; // Static patch
    case 2: return d === 0 ? 0 : null;
    case 3: return d === 0 ? null : 0; // Dark center
    case 4: return seed * radius * 2;
    case 5: return d * (0.25 + 0.9 * seed);
    case 6: return (x + radius) / 2 + seed;
    case 7: return d * 0.5;
    case 8: return (y + radius) / 2;
    case 9: return Math.max(Math.abs(x), Math.abs(y));
    case 10: return y + radius;
    case 11: return x + radius;
    case 12: return d === 0 ? 0 : turn * radius * 2;
    case 13: return Math.abs(y) < 0.5 ? Math.abs(x) : null;
    case 14: return top ? -y + Math.abs(x) : y <= 0 && Math.abs(x) <= 0.65 ? -y : null;
    case 16: {
      const row = Math.round(y + radius);
      return row + (radius + (row % 2 ? -x : x)) / (2 * radius);
    }
    case 17: return d * 0.75;
    case 18: return (x + y) / Math.SQRT2 + radius;
    case 19: return radius - Math.abs(x);
    default: return d; // Water drop and Ripples
  }
}

function intensity(effect: number, age: number, speed: number) {
  // For a stationary light, speed controls the rise within the same lifetime.
  if (stationary(effect)) {
    const rise = 0.05 + 0.75 * (20 - speed) / 18;
    return age < rise ? smooth(age / rise) : age < 0.8 ? 1 : smooth((1 - age) / 0.2);
  }
  if (effect === 7) return Math.sin(Math.PI * age) ** 2;
  if (effect === 17) return (0.15 + 0.85 * Math.cos(1.5 * Math.PI * age) ** 2) * (1 - age ** 4);
  if (effect === 4 || effect === 13) return (1 - age) ** 2;
  if (effect === 5) return Math.sin(Math.PI * age) * (0.65 + 0.35 * Math.cos(Math.PI * 4 * age));
  return 1 - smooth(Math.max(0, (age - 0.15) / 0.85));
}

export class WaterDrops {
  private waves: Wave[] = [];
  private readonly lights: Light[];

  constructor(keys: readonly KeyGeo[]) {
    this.lights = keys.map((k) => ({ ...center(k), led: k.led, wide: k.id === "space" }));
  }

  pulse(key: KeyGeo, now: number, effect: number, settings: DropSettings) {
    if (effect === 0) return;
    const radius = Math.max(1, Math.min(3, settings.radius));
    const speed = Math.max(2, Math.min(20, settings.speed));
    const glowMs = Math.max(100, Math.min(3000, settings.glowMs));
    const color = parseInt(settings.color.slice(1), 16);
    const origin = center(key);
    const flashes: Flash[] = [];
    let end = now;
    for (const light of this.lights) {
      const x = light.x - origin.x, y = light.y - origin.y;
      const d = Math.hypot(x, y);
      if (d > radius) continue;
      const seed = ((light.led * 73 + Math.floor(now / 40) * 29) % 127) / 127;
      const distance = path(effect, x, y, d, radius, seed, light.y < 1);
      if (distance === null) continue;
      const start = now + Math.max(0, distance) * 1000 / speed;
      const hue = effect === 6 ? seed : (x + radius) / (2 * radius + 1);
      const gain = (effect === WATER_DROP ? 1 - 0.56 * d / radius : 1) * (light.wide && d > 0 ? 0.5 : 1);
      const channel = (shift: number) => {
        if (effect === 6 || effect === 8) {
          return gain * 255 * (0.5 + 0.5 * Math.cos(2 * Math.PI * (hue - (16 - shift) / 24)));
        }
        const c = (color >> shift) & 255;
        return gain * (c + (effect === WATER_DROP && d === 0 ? (255 - c) * 0.39 : 0));
      };
      flashes.push({ led: light.led, start, r: channel(16), g: channel(8), b: channel(0) });
      end = Math.max(end, start + glowMs);
    }
    if (!flashes.length) return;
    // Keep only transient LED envelopes, never text or a history of keys.
    if (this.waves.length >= 128) this.waves.shift();
    this.waves.push({ effect, speed, glowMs, end, flashes });
  }

  clear() {
    this.waves = [];
  }

  get active() {
    return this.waves.length > 0;
  }

  frame(now: number): LedColor[] {
    this.waves = this.waves.filter((w) => now < w.end);
    const pixels = new Map<number, LedColor>();
    for (const wave of this.waves) {
      for (const { led, start, r, g, b } of wave.flashes) {
        const age = (now - start) / wave.glowMs;
        if (age < 0 || age >= 1) continue;
        const level = Math.min(1, Math.max(0, intensity(wave.effect, age, wave.speed)));
        const prev = pixels.get(led);
        const pixel = {
          led,
          r: Math.max(prev?.r ?? 0, Math.round(level * r)),
          g: Math.max(prev?.g ?? 0, Math.round(level * g)),
          b: Math.max(prev?.b ?? 0, Math.round(level * b)),
        };
        if (pixel.r || pixel.g || pixel.b) pixels.set(led, pixel);
      }
    }
    return [...pixels.values()];
  }
}
