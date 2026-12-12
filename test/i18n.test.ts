/// <reference types="vite/client" />
// Moiré Reduction in the interface's language (Safelight 3.2.11, #326). Its
// text is keyed by the English: the panel reads it through api.i18n, and what
// it registers (the panel's title, the shortcut's name) Safelight translates
// under the same keys. Every locale file translates every key the extension
// shows. As in panel.test.ts, h builds plain elements, so a test reads the
// props the panel hands each control without rendering React.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { activate, deactivate } from "../src/index";
import { MoirePanel } from "../src/Panel";
import { PARAM } from "../src/stage";
import { store } from "../src/store";
import type {
  BrushSettings,
  DevelopStoreState,
  KeyActionContribution,
  PanelContribution,
  SafelightAPI,
  SliderProps,
  StateCreator,
  StoreApi,
  UIStoreState,
  UITokens,
} from "../src/safelight";
import type { Dab } from "../src/brush";
import manifest from "../safelight.json";

const LOCALES = Object.fromEntries(
  Object.entries(import.meta.glob<Record<string, string>>("../locales/*.json", { eager: true, import: "default" })).map(([path, table]) => [
    path.replace(/^.*\/(.+)\.json$/, "$1"),
    table,
  ]),
);
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

function fakeStore<T extends object>(init: StateCreator<T> | T): StoreApi<T> {
  let state: T;
  const listeners = new Set<(s: T, prev: T) => void>();
  const set = (partial: Partial<T> | ((s: T) => Partial<T>)) => {
    const prev = state;
    state = { ...state, ...(typeof partial === "function" ? partial(state) : partial) };
    for (const l of listeners) l(state, prev);
  };
  const get = () => state;
  state = typeof init === "function" ? (init as StateCreator<T>)(set, get) : init;
  const hook = ((selector?: (s: T) => unknown) => (selector ? selector(state) : state)) as StoreApi<T>;
  hook.getState = get;
  hook.setState = set;
  hook.subscribe = (l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  };
  return hook;
}

interface Built {
  type: unknown;
  props: Record<string, unknown> & { children: ReactNode[] };
}

const isElement = (node: unknown): node is Built => typeof node === "object" && node !== null && "type" in node && "props" in node;

function all(node: unknown, out: Built[] = []): Built[] {
  if (Array.isArray(node)) for (const n of node) all(n, out);
  else if (isElement(node)) {
    out.push(node);
    all(node.props.children, out);
  }
  return out;
}

const texts = (node: unknown): string[] =>
  typeof node === "string" ? [node] : Array.isArray(node) ? node.flatMap(texts) : isElement(node) ? texts(node.props.children) : [];

const BRUSH_DEFAULTS: BrushSettings = { size: 0.12, feather: 0.4, opacity: 0.7, flow: 0.9 };
const dab: Dab = { x: 0.5, y: 0.5, radius: 0.08, erase: false, feather: 0.5, opacity: 1, flow: 1 };
const Slider = (_: SliderProps) => null;
const marker = () => null;
const TOKENS = { surface2: "var(--color-surface-2)" } as Partial<UITokens> as UITokens;

let develop: StoreApi<DevelopStoreState>;
let bindings: Record<string, string>;
let messages: Record<string, string>;
let asked: Set<string>;
let commits: string[];

const t = (key: string, values?: Readonly<Record<string, string | number>>): string => {
  asked.add(key);
  return (messages[key] ?? key).replace(/\{(\w+)\}/g, (token, name: string) => String(values?.[name] ?? token));
};

// Only the members the panel and its store read.
const host = {
  react: { useEffect: () => {} },
  components: { Panel: marker, Slider },
  ui: { Button: marker, Toggle: marker, Row: marker, Stack: marker },
  i18n: { useT: () => t },
  stores: {
    create: fakeStore,
    get useDevelopStore() {
      return develop;
    },
  },
  keybindings: { getBinding: (id: string) => bindings[id] ?? "" },
  develop: { useCanvasToolHeld: () => true, brush: { defaults: BRUSH_DEFAULTS } },
};

vi.mock("../src/runtime", () => ({
  api: () => host,
  initRuntime: () => {},
  h: (type: unknown, props: Record<string, unknown> | null, ...children: ReactNode[]): Built => ({ type, props: { ...props, children } }),
}));

/** Runs activate on what it touches, and returns what it registered. */
function activated(): { panels: PanelContribution[]; keys: KeyActionContribution[] } {
  const panels: PanelContribution[] = [];
  const keys: KeyActionContribution[] = [];
  activate({
    registerProcessingStage: () => {},
    unregisterProcessingStage: () => {},
    registerPanel: (c: PanelContribution) => void panels.push(c),
    registerKeybinding: (c: KeyActionContribution) => void keys.push(c),
    registerStylesheet: () => {},
    unregisterStylesheet: () => {},
    ui: { tokens: TOKENS } as Partial<SafelightAPI["ui"]> as SafelightAPI["ui"],
    stores: { create: fakeStore, useDevelopStore: develop, useUIStore: fakeStore<UIStoreState>({ activeModule: "develop" }) } as Partial<
      SafelightAPI["stores"]
    > as SafelightAPI["stores"],
    develop: { setCanvasTool: () => {} } as Partial<SafelightAPI["develop"]>,
  } as Partial<SafelightAPI> as SafelightAPI);
  return { panels, keys };
}

beforeEach(() => {
  develop = fakeStore<DevelopStoreState>({
    photoId: "p1",
    paramBag: {},
    setDynParam: (key: string, value: unknown) => develop.setState({ paramBag: { ...develop.getState().paramBag, [key]: value } }),
    commitEdit: async (label: string) => void commits.push(label),
  } as Partial<DevelopStoreState> as DevelopStoreState);
  bindings = {};
  messages = {};
  asked = new Set();
  commits = [];
});
afterEach(() => deactivate());

/** Every key the extension shows: what it registers, and what the panel asks
 *  for armed and not, painted and not, with its shortcut bound and not. */
function shownKeys(): Set<string> {
  const { panels, keys: shortcuts } = activated();
  const keys = new Set<string>([manifest.name, ...panels.map((p) => p.title), ...shortcuts.map((k) => k.label)]);
  for (const combo of ["", "Shift+M"]) {
    bindings["moire-reduction.paint"] = combo;
    for (const armed of [false, true]) {
      for (const mask of [[], [dab]]) {
        store().getState().setArmed(armed);
        develop.setState({ paramBag: { [PARAM.mask]: mask } });
        MoirePanel();
      }
    }
  }
  for (const k of asked) keys.add(k);
  return keys;
}

describe("Moiré Reduction in other languages", () => {
  it("declares the languages it ships, and needs the Safelight that reads them", () => {
    expect([...manifest.languages.available].sort()).toEqual(Object.keys(LOCALES).sort());
    expect(manifest.minAppVersion).toBe("3.2.11");
  });

  it("translates every key it shows, in every language, with the same placeholders", () => {
    const keys = [...shownKeys()].sort();
    expect(keys).toContain("Erase");
    for (const code of manifest.languages.available) {
      const table = LOCALES[code];
      expect(keys.filter((k) => !(k in table)), `${code} is missing`).toEqual([]);
      expect(Object.keys(table).filter((k) => !keys.includes(k)), `${code} has unused`).toEqual([]);
      for (const k of keys) expect(placeholders(table[k]), `${code} ${k}`).toEqual(placeholders(k));
    }
  });

  it("labels the panel in the language in use, and keeps Undo's step names in English", () => {
    const fr = LOCALES.fr;
    messages = fr;
    activated();
    bindings["moire-reduction.paint"] = "Shift+M";
    const elements = all(MoirePanel());
    const sliders = elements.filter((e) => e.type === Slider);
    expect(sliders.map((s) => s.props.label)).toContain(fr.Pattern);
    expect(sliders.map((s) => s.props.label)).not.toContain("Pattern");
    const paint = elements.find((e) => "active" in e.props && texts(e.props.children).includes(fr["Paint mask"]));
    expect(paint?.props.title).toBe(fr["Paint moiré mask ({combo}): the reduction covers the whole image until you paint"].replace("{combo}", "Shift+M"));
    const commit = sliders[0].props.onCommit;
    if (typeof commit === "function") commit();
    expect(commits).toEqual(["Moiré Amount"]);
  });
});
