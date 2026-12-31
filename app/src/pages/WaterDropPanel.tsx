import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import type { GeometryInfo } from "../bindings/GeometryInfo";
import type { KeyboardInfo } from "../bindings/KeyboardInfo";
import { KeyboardView } from "../components/KeyboardView";
import { ColorPicker, InfoBar, Row, Rows, Steps, Toggle } from "../components/controls";
import { useWriteBlock } from "../lib/aa";
import { openGuide, useGuide } from "../lib/aaGuide";
import { hidFromCode } from "../lib/hidCodes";
import { useT, type MessageKey } from "../lib/i18n";
import { setLiveFrame } from "../lib/ipc";
import type { ColorMap } from "../lib/lighting";
import { useApp } from "../lib/store";
import catalog from "../bindings/lighting-catalog.json";
import { GLOW_TIMES, SPEEDS, stationary, th99Key, WATER_DROP, WaterDrops, type DropSettings } from "../lib/waterDrop";

type Props = {
  kb: KeyboardInfo;
  geometry: GeometryInfo;
  effect: number;
  onEffect?: (id: number) => void;
  gallery?: ReactNode;
  settings: DropSettings;
  onSettings: (patch: Partial<DropSettings>) => void;
};

export function WaterDropPanel({ kb, geometry, effect, onEffect, gallery, settings, onSettings }: Props) {
  const t = useT();
  const shown = useApp((s) => s.windowShown);
  const blocked = useWriteBlock(kb, "lighting.preview");
  const guideOpen = useGuide((s) => s.open);
  const reason = kb.featureStates.find((f) => f.id === "lighting.preview")?.reason;
  const ready = reason === null;
  const [enabled, setEnabled] = useState(false);
  const [failed, setFailed] = useState(false);
  const { speed, glowMs, radius, brightness, color } = settings;
  const rateLabel = t(stationary(effect) ? "light.drop.rise" : "light.drop.speed");
  const plate = useRef<HTMLDivElement>(null);
  const refresh = useRef(false);
  const [colors, setColors] = useState<ColorMap>({});
  const [waves] = useState(() => new WaterDrops(geometry.keys));
  const live = enabled && shown && ready && !blocked;

  const frame = useEffectEvent(() => {
    const pixels = waves.frame(performance.now());
    const map: ColorMap = {};
    // Match the USB brightness levels without dimming the USB frame twice.
    const level = ([0, 191, 382, 573, 764, 1016][brightness] ?? 1016) / 1016;
    const dim = (c: number) => Math.round(c * level);
    for (const { led, r, g, b } of pixels) {
      map[led] = "#" + ((dim(r) << 16) | (dim(g) << 8) | dim(b)).toString(16).padStart(6, "0");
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
    if (key) waves.pulse(key, performance.now(), effect, settings);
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
      if (!focused() || (!refresh.current && !waves.active && (!live || sent))) return;
      refresh.current = false;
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

  const enableLabel = t(gallery ? "light.drop.use" : "light.drop.live");
  const controls = (
    <>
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
        <Row title={enableLabel} desc={t("light.drop.stop")}>
          <Toggle
            label={enableLabel}
            checked={live}
            disabled={!ready || !!blocked || !shown}
            onChange={(on) => {
              setFailed(false);
              setColors({});
              setEnabled(on);
            }}
          />
        </Row>
        <div className="row row-tall" data-drop-speed>
          <span className="flex items-baseline justify-between gap-3">
            <span className="row-title">{rateLabel}</span>
            <span className="num text-[13px] text-ink-2">
              {stationary(effect) ? `${SPEEDS.indexOf(speed) + 1} / ${SPEEDS.length}` : `${speed} ${t("light.drop.unit")}`}
            </span>
          </span>
          <Steps
            label={rateLabel}
            min={1}
            max={SPEEDS.length}
            value={SPEEDS.indexOf(speed) + 1}
            onChange={(n) => onSettings({ speed: SPEEDS[n - 1] ?? speed })}
          />
        </div>
        <div className="row row-tall" data-drop-glow>
          <span className="flex items-baseline justify-between gap-3">
            <span className="row-title">{t("light.drop.glow")}</span>
            <span className="num text-[13px] text-ink-2">{glowMs} ms</span>
          </span>
          <Steps
            label={t("light.drop.glow")}
            min={1}
            max={GLOW_TIMES.length}
            value={GLOW_TIMES.indexOf(glowMs) + 1}
            onChange={(n) => onSettings({ glowMs: GLOW_TIMES[n - 1] ?? glowMs })}
          />
        </div>
        {effect !== 2 && (
          <Row title={t("light.drop.radius")}>
            <div className="flex items-center gap-2">
              {[1, 2, 3].map((n) => (
                <button
                  type="button"
                  key={n}
                  aria-pressed={n === radius}
                  className={n === radius ? "btn-primary" : "btn-secondary"}
                  onClick={() => onSettings({ radius: n })}
                >
                  {n}
                </button>
              ))}
            </div>
          </Row>
        )}
        {effect !== 6 && effect !== 8 && (
          <div className="row row-tall">
            <span className="row-title">{t("light.color")}</span>
            <ColorPicker label={t("light.color")} value={color} onChange={(value) => onSettings({ color: value })} />
          </div>
        )}
        <div className="row row-tall">
          <span className="row-title">{t("light.brightness")}</span>
          <Steps
            label={t("light.brightness")}
            min={1}
            max={5}
            value={brightness}
            onChange={(value) => onSettings({ brightness: value })}
          />
        </div>
      </Rows>
    </>
  );

  return (
    <section className="flex flex-col gap-4" data-water-drop>
      {onEffect && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <select
            data-live-effect
            className="h-9 min-w-[200px] rounded-md border border-line bg-bg-raise px-2.5 text-[14px]"
            value={effect}
            aria-label={t("light.drop.tab")}
            onChange={(e) => {
              waves.clear();
              setColors({});
              refresh.current = true;
              onEffect(Number(e.target.value));
              plate.current?.focus({ preventScroll: true });
            }}
          >
            <option value={WATER_DROP}>{t("light.drop.title")}</option>
            {catalog.filter((item) => item.id > 0).map((item) => (
              <option key={item.id} value={item.id}>{t(`fx.${item.id}` as MessageKey)}</option>
            ))}
          </select>
          <span className="text-[13px] text-ink-2">{t("light.drop.try")}</span>
        </div>
      )}
      <div className="dev focus:outline-none" tabIndex={-1} ref={plate}>
        <div className="dev-plate relative overflow-hidden">
          <KeyboardView
            geometry={geometry}
            battery={null}
            connection={kb.connection}
            colors={colors}
            onKeyAction={(led, action) => {
              const key = geometry.keys.find((k) => k.led === led);
              if (key && action === "press") waves.pulse(key, performance.now(), effect, settings);
            }}
          />
        </div>
      </div>
      {gallery ? (
        <div className="grid grid-cols-1 items-start gap-4 @3xl:grid-cols-[minmax(0,1fr)_336px]">
          {gallery}
          <section className="order-first @3xl:order-last @3xl:sticky @3xl:top-4" data-effect-settings>
            <h2 className="section-title">
              <span>{t("light.settings")}</span>
              <span className="text-[13px] font-normal text-ink-2">{t("light.drop.title")}</span>
            </h2>
            {controls}
          </section>
        </div>
      ) : controls}
    </section>
  );
}
