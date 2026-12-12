// The Develop panel: the four filter sliders, the mask row, and — while the
// brush is armed — the brush's own settings. Sliders write the paramBag by
// qualified key and commit on release; Alt/Ctrl-drag previews reuse core's
// sharpenViz modes (chroma reveal for the colour knobs, luminance for
// Luminance). Generic controls come from api.ui; text stays selectable.

import { clearMask, hasMask } from "./persistence";
import { api, h } from "./runtime";
import type { BrushSetting } from "./safelight";
import { EXT_ID, KNOBS, PARAM, snapKnob, type Knob } from "./stage";
import { store } from "./store";
import { ARMED_BUTTON, BRUSH_BOX, LABEL_SWAP } from "./styles";

export { BRUSH_BOX };

/** The dock tab's title; core's Panel under the same title draws no header of
 *  its own and gives the content core's panel inset. */
export const PANEL_TITLE = "Moiré Reduction";

type Where = "whole" | "painted";

/** The Paint button's tooltip: what pressing it does, its shortcut when it has
 *  one, and where the reduction acts now. */
const PAINT_TITLES: Readonly<Record<"paint" | "stop", Readonly<Record<Where, { bare: string; keyed: string }>>>> = {
  paint: {
    whole: {
      bare: "Paint moiré mask: the reduction covers the whole image until you paint",
      keyed: "Paint moiré mask ({combo}): the reduction covers the whole image until you paint",
    },
    painted: {
      bare: "Paint moiré mask: the reduction acts only in the painted area",
      keyed: "Paint moiré mask ({combo}): the reduction acts only in the painted area",
    },
  },
  stop: {
    whole: {
      bare: "Stop painting: the reduction covers the whole image until you paint",
      keyed: "Stop painting ({combo}): the reduction covers the whole image until you paint",
    },
    painted: {
      bare: "Stop painting: the reduction acts only in the painted area",
      keyed: "Stop painting ({combo}): the reduction acts only in the painted area",
    },
  },
};

export function MoirePanel() {
  const a = api();
  const { Panel, Slider } = a.components;
  const { Button, Toggle, Row, Stack } = a.ui;
  const dev = a.stores.useDevelopStore;
  const react = a.react;
  const t = a.i18n.useT();

  const armed = store()((s) => s.armed);
  const paramBag = dev((s) => s.paramBag);
  const brushSize = store()((s) => s.brushSize);
  const brushFeather = store()((s) => s.brushFeather);
  const brushOpacity = store()((s) => s.brushOpacity);
  const brushFlow = store()((s) => s.brushFlow);
  const brushErase = store()((s) => s.brushErase);
  const held = a.develop.useCanvasToolHeld();
  const painted = hasMask(paramBag);
  const combo = a.keybindings.getBinding(`${EXT_ID}.paint`);
  const titles = PAINT_TITLES[armed ? "stop" : "paint"][painted ? "painted" : "whole"];
  const paintTitle = combo ? t(titles.keyed, { combo }) : t(titles.bare);

  // Another tool took the canvas (crop, masks, heal): the brush goes off.
  react.useEffect(() => {
    if (armed && !held) store().getState().setArmed(false);
  }, [armed, held]);

  const knobRow = (knob: Knob) => {
    const qk = PARAM[knob.key];
    const raw = paramBag[qk];
    const value = typeof raw === "number" ? snapKnob(knob, raw) : knob.default;
    return h(Slider, {
      key: knob.key,
      label: t(knob.label),
      value,
      min: knob.min,
      max: knob.max,
      step: knob.step,
      defaultValue: knob.default,
      onChange: (v: number) => dev.getState().setDynParam(qk, snapKnob(knob, v)),
      onCommit: () => void dev.getState().commitEdit(`Moiré ${knob.label}`),
      onModifierPreview: (active: boolean) => dev.getState().setSharpenViz(active ? knob.viz : 0),
    });
  };

  // Brush settings, shown as percentages like the masking panel does.
  const brushSlider = (
    label: string,
    value: number,
    min: number,
    max: number,
    setting: BrushSetting,
    set: (v: number) => void,
  ) =>
    h(Slider, {
      key: label,
      label: t(label),
      value: Math.round(value * 100),
      min,
      max,
      step: 1,
      defaultValue: Math.round(a.develop.brush.defaults[setting] * 100),
      onChange: (v: number) => {
        set(v / 100);
        store().getState().setBrushPreview(true);
      },
      onCommit: () => store().getState().setBrushPreview(false),
    });

  const d = store().getState();
  return h(
    Panel,
    { id: PANEL_TITLE, title: t(PANEL_TITLE) },
    h(
      Stack,
      { gap: 8 },
      h(Stack, { gap: 2 }, KNOBS.map(knobRow)),
      h(
        Row,
        { gap: 6 },
        h(
          Button,
          {
            size: "sm",
            active: armed,
            className: armed ? ARMED_BUTTON : undefined,
            title: paintTitle,
            onClick: () => store().getState().toggleArmed(),
          },
          h(
            "span",
            { className: LABEL_SWAP },
            h("span", { "aria-hidden": armed }, t("Paint mask")),
            h("span", { "aria-hidden": !armed }, t("Done")),
          ),
        ),
        h(
          Button,
          {
            size: "sm",
            disabled: !painted,
            title: t("Return the reduction to the whole image"),
            onClick: () => void clearMask(),
          },
          t("Clear mask"),
        ),
      ),
      armed
        ? h(
            "div",
            { className: BRUSH_BOX },
            h(
              Stack,
              { gap: 6 },
              h(
                Stack,
                { gap: 2 },
                brushSlider("Size", brushSize, 1, 50, "size", (v) => d.setBrushSize(v)),
                brushSlider("Feather", brushFeather, 0, 100, "feather", (v) => d.setBrushFeather(v)),
                brushSlider("Opacity", brushOpacity, 1, 100, "opacity", (v) => d.setBrushOpacity(v)),
                brushSlider("Flow", brushFlow, 1, 100, "flow", (v) => d.setBrushFlow(v)),
              ),
              h(
                "div",
                { title: t("Hold Alt while painting to erase") },
                h(Toggle, { checked: brushErase, onChange: (v: boolean) => d.setBrushErase(v), label: t("Erase") }),
              ),
            ),
          )
        : null,
    ),
  );
}
