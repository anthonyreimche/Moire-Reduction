// The panel's element tree against a stand-in API: h builds plain elements
// and the kit components are inert markers, so a test reads the props the
// panel hands each control without rendering React.

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { BRUSH_BOX, MoirePanel, PANEL_TITLE } from "../src/Panel";
import { initStore, store } from "../src/store";
import { KNOBS, PARAM } from "../src/stage";
import { ARMED_BUTTON, LABEL_SWAP, moireCss } from "../src/styles";
import type {
  BrushSettings,
  ButtonProps,
  DevelopStoreState,
  PanelProps,
  RowProps,
  SliderProps,
  StackProps,
  StateCreator,
  StoreApi,
  ToggleProps,
  UITokens,
} from "../src/safelight";
import type { Dab } from "../src/brush";

function fakeStore<T extends object>(init: StateCreator<T> | T): StoreApi<T> {
  let state: T;
  const set = (partial: Partial<T> | ((s: T) => Partial<T>)) => {
    state = { ...state, ...(typeof partial === "function" ? partial(state) : partial) };
  };
  const get = () => state;
  state = typeof init === "function" ? (init as StateCreator<T>)(set, get) : init;
  const hook = ((selector?: (s: T) => unknown) => (selector ? selector(state) : state)) as StoreApi<T>;
  hook.getState = get;
  hook.setState = set;
  hook.subscribe = () => () => {};
  return hook;
}

interface Built {
  type: unknown;
  props: Record<string, unknown> & { children: ReactNode[] };
}

const Panel = (_: PanelProps) => null;
const Slider = (_: SliderProps) => null;
const Button = (_: ButtonProps) => null;
const Toggle = (_: ToggleProps) => null;
const Row = (_: RowProps) => null;
const Stack = (_: StackProps) => null;

const BRUSH_DEFAULTS: BrushSettings = { size: 0.12, feather: 0.4, opacity: 0.7, flow: 0.9 };
const dab: Dab = { x: 0.5, y: 0.5, radius: 0.08, erase: false, feather: 0.5, opacity: 1, flow: 1 };

let develop: StoreApi<DevelopStoreState>;
let bindings: Record<string, string>;

// Only the members the panel and its store read.
const host = {
  react: { useEffect: () => {} },
  components: { Panel, Slider },
  ui: { Button, Toggle, Row, Stack },
  stores: {
    create: fakeStore,
    get useDevelopStore() {
      return develop;
    },
  },
  keybindings: { getBinding: (id: string) => bindings[id] ?? "" },
  i18n: { useT: () => (key: string, values?: Readonly<Record<string, string | number>>) => key.replace(/\{(\w+)\}/g, (token, name: string) => String(values?.[name] ?? token)) },
  develop: {
    useCanvasToolHeld: () => true,
    brush: { defaults: BRUSH_DEFAULTS },
  },
};

vi.mock("../src/runtime", () => ({
  api: () => host,
  h: (type: unknown, props: Record<string, unknown> | null, ...children: ReactNode[]): Built => ({
    type,
    props: { ...props, children },
  }),
}));

beforeEach(() => {
  develop = fakeStore<DevelopStoreState>({
    photoId: "p1",
    paramBag: {},
    setDynParam: (key: string, value: unknown) => develop.setState({ paramBag: { ...develop.getState().paramBag, [key]: value } }),
  } as Partial<DevelopStoreState> as DevelopStoreState);
  bindings = { "moire-reduction.paint": "Shift+M" };
  initStore();
});

function isElement(node: unknown): node is Built {
  return typeof node === "object" && node !== null && "type" in node && "props" in node;
}

function all(node: unknown, out: Built[] = []): Built[] {
  if (Array.isArray(node)) for (const n of node) all(n, out);
  else if (isElement(node)) {
    out.push(node);
    all(node.props.children, out);
  }
  return out;
}

function texts(node: unknown): string[] {
  if (typeof node === "string") return [node];
  if (Array.isArray(node)) return node.flatMap(texts);
  return isElement(node) ? texts(node.props.children) : [];
}

const render = () => MoirePanel();
const css = moireCss({ surface2: "var(--color-surface-2)" } as Partial<UITokens> as UITokens);
const button = (label: string) => all(render()).find((e) => e.type === Button && texts(e.props.children).includes(label));
const slider = (label: string) => all(render()).find((e) => e.type === Slider && e.props.label === label);

describe("panel frame", () => {
  it("renders inside core's Panel under the dock's title, so the inset is core's", () => {
    const root = render() as unknown as Built;
    expect(root.type).toBe(Panel);
    expect(root.props.title).toBe(PANEL_TITLE);
  });

  it("styles no element inline", () => {
    store().getState().setArmed(true);
    develop.setState({ paramBag: { [PARAM.mask]: [dab] } });
    expect(all(render()).filter((e) => e.props.style !== undefined)).toEqual([]);
  });
});

describe("mask row", () => {
  it("tells where the reduction acts in the Paint button's tooltip, not a caption", () => {
    expect(button("Paint mask")?.props.title).toBe(
      "Paint moiré mask (Shift+M): the reduction covers the whole image until you paint",
    );
    develop.setState({ paramBag: { [PARAM.mask]: [dab] } });
    expect(button("Paint mask")?.props.title).toBe("Paint moiré mask (Shift+M): the reduction acts only in the painted area");
    expect(texts(render())).not.toContain("Painted area");
    expect(texts(render())).not.toContain("Whole image");
  });

  it("says what Done does while the brush is armed", () => {
    store().getState().setArmed(true);
    expect(button("Done")?.props.title).toBe(
      "Stop painting (Shift+M): the reduction covers the whole image until you paint",
    );
    develop.setState({ paramBag: { [PARAM.mask]: [dab] } });
    expect(button("Done")?.props.title).toBe("Stop painting (Shift+M): the reduction acts only in the painted area");
  });

  it("draws both buttons in one variant, so they share a height", () => {
    expect(button("Clear mask")?.props.variant).toBe(button("Paint mask")?.props.variant);
  });

  it("keeps a border on the armed button, which core's active look drops, so it stays Clear mask's height", () => {
    const toggle = () => all(render()).find((e) => e.type === Button && e.props.active !== undefined);
    expect(String(toggle()?.props.className ?? "")).not.toContain(ARMED_BUTTON);
    store().getState().setArmed(true);
    expect(String(toggle()?.props.className)).toContain(ARMED_BUTTON);
    expect(css).toContain(`:where(.${ARMED_BUTTON}) { border-width: 1px; border-style: solid; border-color: transparent; }`);
  });

  it("holds the toggle at its wider label, so Clear mask doesn't move when the brush is armed", () => {
    const shown = (e: Built | undefined) => {
      const swap = all(e).find((c) => c.props.className === LABEL_SWAP);
      const labels: Built[] = swap ? swap.props.children.flatMap((c) => (isElement(c) ? [c] : [])) : [];
      return labels.map((c) => ({ text: texts(c).join(""), hidden: c.props["aria-hidden"] === true }));
    };
    expect(shown(button("Paint mask"))).toEqual([
      { text: "Paint mask", hidden: false },
      { text: "Done", hidden: true },
    ]);
    store().getState().setArmed(true);
    expect(shown(button("Done"))).toEqual([
      { text: "Paint mask", hidden: true },
      { text: "Done", hidden: false },
    ]);
    expect(css).toContain(`:where(.${LABEL_SWAP}) { display: inline-grid; justify-items: center; }`);
    expect(css).toContain(`:where(.${LABEL_SWAP}) > * { grid-area: 1 / 1; }`);
    expect(css).toContain(`:where(.${LABEL_SWAP}) > [aria-hidden="true"] { visibility: hidden; }`);
  });

  it("leaves the shortcut out of the tooltip when it is unbound", () => {
    bindings = {};
    expect(button("Paint mask")?.props.title).toBe("Paint moiré mask: the reduction covers the whole image until you paint");
  });
});

describe("filter sliders", () => {
  it("show a stored value snapped to the slider's step and range", () => {
    develop.setState({ paramBag: { [PARAM.amount]: 37.4, [PARAM.luminance]: 120, [PARAM.pattern]: -3 } });
    expect(slider("Amount")?.props.value).toBe(37);
    expect(slider("Luminance")?.props.value).toBe(100);
    expect(slider("Pattern")?.props.value).toBe(0);
    expect(slider("Edges")?.props.value).toBe(50);
  });

  it("store a typed value snapped to the step and held to the range, as they show it", () => {
    const type = (label: string, v: number) => (slider(label)?.props.onChange as (v: number) => void)(v);
    type("Amount", 250);
    type("Luminance", -5);
    type("Pattern", 33.6);
    expect(develop.getState().paramBag).toEqual({ [PARAM.amount]: 100, [PARAM.luminance]: 0, [PARAM.pattern]: 34 });
    expect(slider("Amount")?.props.value).toBe(100);
    expect(slider("Luminance")?.props.value).toBe(0);
    expect(slider("Pattern")?.props.value).toBe(34);
  });

  it("keep labels that fit core's slider label column on one line", () => {
    // Core's Slider gives the label a fixed 80 px; its own longest labels
    // ("Smoothness", "Highlights") are ten characters.
    for (const k of KNOBS) expect(k.label.length).toBeLessThanOrEqual(10);
    expect(slider("Edges")).toBeDefined();
  });

  it("sit in a two-pixel stack", () => {
    const group = all(render()).find(
      (e) => e.type === Stack && e.props.children.flat().some((c) => isElement(c) && c.props.label === "Amount"),
    );
    expect(group?.props.gap).toBe(2);
  });
});

describe("brush sliders", () => {
  it("sit in the brush box Masking draws, with the Erase tooltip", () => {
    store().getState().setArmed(true);
    const box = all(render()).find((e) => e.props.className === BRUSH_BOX);
    const labels = all(box).filter((e) => e.type === Slider).map((e) => e.props.label);
    expect(labels).toEqual(["Size", "Feather", "Opacity", "Flow"]);
    const erase = all(box).find((e) => e.type === Toggle);
    expect(all(box).find((e) => all(e).includes(erase as Built) && e.props.title)?.props.title).toBe(
      "Hold Alt while painting to erase",
    );
  });

  it("reset to the official brush's defaults", () => {
    store().getState().setArmed(true);
    expect(slider("Size")?.props.defaultValue).toBe(12);
    expect(slider("Feather")?.props.defaultValue).toBe(40);
    expect(slider("Opacity")?.props.defaultValue).toBe(70);
    expect(slider("Flow")?.props.defaultValue).toBe(90);
  });
});
