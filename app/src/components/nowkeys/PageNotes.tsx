// What a feature's page says about the others: that its light is on but
// covered now, with the way to bring it forward, and its place in the order.

import { ListOrdered } from "lucide-react";
import { useState } from "react";
import type { LightLayer } from "../../bindings/LightLayer";
import { useFocusOnMount } from "../../lib/focus";
import { useT } from "../../lib/i18n";
import { useOnKeys } from "../../lib/onKeys";
import { movedAbove } from "../../lib/onKeysRules";
import { useNowPanel } from "../../lib/nowPanel";
import { useApp, type PageId } from "../../lib/store";
import { InfoBar, Row } from "../controls";
import { LIGHT_OF_PAGE, useLightSwitches } from "./lights";
import { useStatus } from "./OrderStep";
import { Said } from "./parts";
import { moveText, nameOf, useHiddenBy, useMusicKeepsKeys, useNow } from "./useNow";

/** On, but another light covers it. Brought forward from here, it says what
 *  that hides, with the way back. */
export function CoveredNote({ page }: { page: PageId }) {
  const light = LIGHT_OF_PAGE[page];
  const by = useHiddenBy(light);
  const [done, setDone] = useState<{ text: string; back: LightLayer[] | null } | null>(null);
  if (!light) return null;
  if (by) return <Covered light={light} by={by} onDone={setDone} />;
  return done ? <Brought {...done} onUndone={() => setDone(null)} /> : null;
}

function Brought({ text, back, onUndone }: { text: string; back: LightLayer[] | null; onUndone: () => void }) {
  const t = useT();
  const setOrder = useOnKeys((s) => s.setOrder);
  const [failed, setFailed] = useState(false);
  const focus = useFocusOnMount<HTMLButtonElement>();
  return (
    <InfoBar
      tone={failed ? "error" : "ok"}
      live
      data="brought-forward"
      actions={
        <button
          ref={focus}
          type="button"
          className="btn-secondary"
          onClick={() =>
            setOrder(back).then(onUndone, (e) => {
              console.error(e);
              setFailed(true);
            })
          }
          data-covered-undo
        >
          {t("now.undo")}
        </button>
      }
    >
      {failed ? t("now.fail") : text}
    </InfoBar>
  );
}

function Covered({ light, by, onDone }: { light: LightLayer; by: LightLayer; onDone: (done: { text: string; back: LightLayer[] | null }) => void }) {
  const t = useT();
  const locale = useApp((s) => s.locale);
  const now = useNow();
  const switches = useLightSwitches();
  const keepsKeys = useMusicKeepsKeys();
  const showOrder = useNowPanel((s) => s.showOrder);
  const setOrder = useOnKeys((s) => s.setOrder);
  const [failed, setFailed] = useState(false);
  if (!now) return null;
  const front = () => {
    const before = now.state.order;
    const after = movedAbove(before, light, by);
    const text = moveText(light, before, after, (l) => switches[l].on, { t, locale, keepsKeys });
    onDone({ text, back: now.state.defaultOrder ? null : before });
    setOrder(after).catch((e) => {
      console.error(e);
      setFailed(true);
    });
  };
  return (
    <InfoBar
      title={t("now.note.title")}
      live
      data="covered"
      actions={
        <>
          <button type="button" className="btn-secondary" onClick={front} data-covered-front>
            {t("now.front")}
          </button>
          <button type="button" className="btn-subtle" onClick={() => showOrder(light)} data-now-open>
            {t("now.note.order")}
          </button>
        </>
      }
    >
      {failed ? t("now.fail") : now.main === by ? <Said text={now.said.say.replace(/<\/?b>/g, "")} /> : `${t("now.behind", { names: nameOf(by, t) })}.`}
    </InfoBar>
  );
}

/** The feature's place among the lights, at the end of its page. */
export function PlaceRow({ page }: { page: PageId }) {
  const light = LIGHT_OF_PAGE[page];
  return light ? <Place light={light} /> : null;
}

function Place({ light }: { light: LightLayer }) {
  const t = useT();
  const now = useNow();
  const switches = useLightSwitches();
  const status = useStatus(now, switches, now?.state.order ?? []);
  const showOrder = useNowPanel((s) => s.showOrder);
  if (!now || now.away === "lacks") return null;
  return (
    <div className="rows mt-6" data-now-open>
      <Row icon={ListOrdered} title={t("now.place", { place: now.state.order.indexOf(light) + 1 })} desc={status(light).text} onOpen={() => showOrder(light)} data="light-order" />
    </div>
  );
}
