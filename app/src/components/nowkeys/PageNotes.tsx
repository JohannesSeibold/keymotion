// What a feature's page says about the others: that its light is on but
// covered now, with the way to bring it forward, and its place in the order.

import { ListOrdered } from "lucide-react";
import { useState } from "react";
import type { LightLayer } from "../../bindings/LightLayer";
import { useT } from "../../lib/i18n";
import { useOnKeys } from "../../lib/onKeys";
import { movedAbove } from "../../lib/onKeysRules";
import { useNowPanel } from "../../lib/nowPanel";
import type { PageId } from "../../lib/store";
import { InfoBar, Row } from "../controls";
import { LIGHT_OF_PAGE, useLightSwitches } from "./lights";
import { useStatus } from "./OrderStep";
import { Said } from "./parts";
import { nameOf, useHiddenBy, useNow } from "./useNow";

/** On, but another light covers it. */
export function CoveredNote({ page }: { page: PageId }) {
  const light = LIGHT_OF_PAGE[page];
  const by = useHiddenBy(light);
  return light && by ? <Covered light={light} by={by} /> : null;
}

function Covered({ light, by }: { light: LightLayer; by: LightLayer }) {
  const t = useT();
  const now = useNow();
  const showOrder = useNowPanel((s) => s.showOrder);
  const setOrder = useOnKeys((s) => s.setOrder);
  const [failed, setFailed] = useState(false);
  if (!now) return null;
  return (
    <InfoBar
      className="mb-5"
      title={t("now.note.title")}
      live
      data="covered"
      actions={
        <>
          <button
            type="button"
            className="btn-secondary"
            onClick={() =>
              setOrder(movedAbove(now.state.order, light, by)).catch((e) => {
                console.error(e);
                setFailed(true);
              })
            }
            data-covered-front
          >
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
