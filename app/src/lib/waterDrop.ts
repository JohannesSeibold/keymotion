import type { KeyGeo } from "../bindings/KeyGeo";
import type { LedColor } from "../bindings/LedColor";

export const TH99_ISO_DE = "epomaker-th99-iso-de";
export const DURATIONS = [900, 540, 360] as const;
export type DropSettings = { radius: number; duration: number; color: string };

// The effect only needs the position of a light and the time it fired.
// No text, device paths or key history are written to the lighting store.
type Drop = { x: number; y: number; start: number };
const center = (k: KeyGeo) => ({ x: k.x + k.w / 2, y: k.y + k.h / 2 });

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

export class WaterDrops {
  private waves: Drop[] = [];
  private readonly lights: Array<{ x: number; y: number; led: number; wide: boolean }>;

  constructor(keys: readonly KeyGeo[]) {
    this.lights = keys.map((k) => ({ ...center(k), led: k.led, wide: k.id === "space" }));
  }

  pulse(key: KeyGeo, now: number) {
    if (this.waves.length >= 24) this.waves.shift();
    this.waves.push({ ...center(key), start: now });
  }

  clear() {
    this.waves = [];
  }

  get active() {
    return this.waves.length > 0;
  }

  frame(now: number, settings: DropSettings): LedColor[] {
    const radius = Math.max(1, Math.min(3, settings.radius));
    const duration = Math.max(1, settings.duration);
    const color = parseInt(settings.color.slice(1), 16);
    this.waves = this.waves.filter((d) => now - d.start < duration);
    const frame: LedColor[] = [];
    for (const light of this.lights) {
      let r = 0, g = 0, b = 0;
      for (const pulse of this.waves) {
        const d = Math.hypot(light.x - pulse.x, light.y - pulse.y);
        if (d > radius || pulse.start > now) continue;
        const phase = Math.max(0, ((now - pulse.start) / duration - 0.085) / 0.915);
        const delta = phase * (radius + 1.05) - d;
        const u = 1 - Math.abs(delta) / (delta > 0 ? 1.05 : 0.87);
        if (u <= 0) continue;
        let intensity = u * u * (3 - 2 * u) * (1 - 0.56 * d / radius);
        if (light.wide && d > 0) intensity *= 0.5;
        const channel = (shift: number) => {
          const c = (color >> shift) & 255;
          return Math.round((c + (d === 0 ? (255 - c) * 0.39 : 0)) * intensity);
        };
        r = Math.max(r, channel(16));
        g = Math.max(g, channel(8));
        b = Math.max(b, channel(0));
      }
      if (r || g || b) frame.push({ led: light.led, r, g, b });
    }
    return frame;
  }
}
