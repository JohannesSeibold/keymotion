import { useEffect, useEffectEvent, useState } from "react";
import type { GeometryInfo } from "../bindings/GeometryInfo";
import type { KeyboardInfo } from "../bindings/KeyboardInfo";
import { KeyboardView } from "../components/KeyboardView";
import { ColorPicker, InfoBar, Row, Rows, Steps, Toggle } from "../components/controls";
import { useWriteBlock } from "../lib/aa";
import { openGuide, useGuide } from "../lib/aaGuide";
import { hidFromCode } from "../lib/hidCodes";
import { useT } from "../lib/i18n";
import { setLiveFrame } from "../lib/ipc";
import type { ColorMap } from "../lib/lighting";
import { useApp } from "../lib/store";
import { DURATIONS, th99Key, WaterDrops } from "../lib/waterDrop";

export function WaterDropPanel({ kb, geometry }: { kb: KeyboardInfo; geometry: GeometryInfo }) {
  const t = useT();
  const shown = useApp((s) => s.windowShown);
  const blocked = useWriteBlock(kb, "lighting.preview");
  const guideOpen = useGuide((s) => s.open);
  const reason = kb.featureStates.find((f) => f.id === "lighting.preview")?.reason;
  const ready = reason === null;
  const [enabled, setEnabled] = useState(false);
  const [failed, setFailed] = useState(false);
  const [radius, setRadius] = useState(3);
  const [speed, setSpeed] = useState(2);
  const [brightness, setBrightness] = useState(5);
  const [color, setColor] = useState("#139FFF");
  const [colors, setColors] = useState<ColorMap>({});
  const [waves] = useState(() => new WaterDrops(geometry.keys));
  const live = enabled && shown && ready && !blocked;

  const frame = useEffectEvent(() => {
    const pixels = waves.frame(performance.now(), { color, radius, duration: DURATIONS[speed - 1] ?? 540 });
    const map: ColorMap = {};
    for (const { led, r, g, b } of pixels) {
      map[led] = "#" + ((r << 16) | (g << 8) | b).toString(16).padStart(6, "0");
    }
    setColors(map);
    return { pixels, brightness };
  });
  const press = useEffectEvent((event: KeyboardEvent) => {
    if (event.repeat || event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target instanceof Element) {
      if (event.target.closest("input:not([type=range]), textarea, select, [contenteditable], [role=dialog]")) return;
      if (event.target.closest("button, a") && ["Enter", "NumpadEnter", "Space"].includes(event.code)) return;
    }
    const key = th99Key(geometry.keys, hidFromCode(event.code) ?? event.code);
    if (key) waves.pulse(key, performance.now());
  });

  useEffect(() => {
    if (enabled && !live) setEnabled(false);
  }, [enabled, live]);

  useEffect(() => {
    let ended = false;
    let sent = false;
    const release = () => {
      if (!sent) return;
      sent = false;
      void setLiveFrame("lighting.preview", null).catch(() => {
        if (!ended) setFailed(true);
      });
    };
    const stop = () => {
      waves.clear();
      setColors({});
      setEnabled(false);
      release();
    };
    const focused = () => shown && !document.hidden && document.hasFocus();
    const onVisibility = () => { if (!focused()) stop(); };
    const onKey = (e: KeyboardEvent) => {
      if (!focused()) return;
      if (e.code === "Escape") stop();
      else press(e);
    };
    const timer = window.setInterval(() => {
      if (!focused() || (!waves.active && (!live || sent))) return;
      const { pixels, brightness: level } = frame();
      if (!live) return;
      sent = true;
      void setLiveFrame("lighting.preview", pixels, level).catch(() => {
        if (!ended) {
          setFailed(true);
          stop();
        }
      });
    }, 40);
    window.addEventListener("keydown", onKey);
    window.addEventListener("blur", stop);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      ended = true;
      window.clearInterval(timer);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("blur", stop);
      document.removeEventListener("visibilitychange", onVisibility);
      waves.clear();
      release();
    };
  }, [live, shown, waves]);

  return (
    <section className="flex flex-col gap-4" data-water-drop>
      <div className="dev">
        <div className="dev-plate relative overflow-hidden">
          <KeyboardView
            geometry={geometry}
            battery={null}
            connection={kb.connection}
            colors={colors}
            onKeyAction={(led, action) => {
              const key = geometry.keys.find((k) => k.led === led);
              if (key && action === "press") waves.pulse(key, performance.now());
            }}
          />
        </div>
      </div>
      {(!ready || blocked || failed) && (
        <InfoBar
          tone="warn"
          title={failed ? t("light.drop.error") : blocked ?? t("light.drop.locked")}
          actions={reason === "untested" && !guideOpen && (
            <button type="button" className="btn-secondary" onClick={() => openGuide("live")} data-drop-guide>
              {t("guide.open")}
            </button>
          )}
        />
      )}
      <Rows>
        <Row title={t("light.drop.live")} desc={t("light.drop.stop")}>
          <Toggle
            label={t("light.drop.live")}
            checked={live}
            disabled={!ready || !!blocked || !shown}
            onChange={(on) => {
              setFailed(false);
              setColors({});
              setEnabled(on);
            }}
          />
        </Row>
        <Row title={t("light.drop.radius")}>
          <div className="flex items-center gap-2">
            {[1, 2, 3].map((n) => (
              <button
                type="button"
                key={n}
                aria-pressed={n === radius}
                className={n === radius ? "btn-primary" : "btn-secondary"}
                onClick={() => setRadius(n)}
              >
                {n}
              </button>
            ))}
          </div>
        </Row>
        <div className="row row-tall">
          <span className="row-title">{t("light.color")}</span>
          <ColorPicker label={t("light.color")} value={color} onChange={setColor} />
        </div>
        <div className="row row-tall">
          <span className="row-title">{t("light.speed")}</span>
          <Steps label={t("light.speed")} min={1} max={3} value={speed} onChange={setSpeed} />
        </div>
        <div className="row row-tall">
          <span className="row-title">{t("light.brightness")}</span>
          <Steps label={t("light.brightness")} min={1} max={5} value={brightness} onChange={setBrightness} />
        </div>
      </Rows>
    </section>
  );
}
