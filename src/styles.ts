// The panel's own CSS, plain and from the theme's tokens (the app's Tailwind
// build never scans an extension). `:where()` drops each rule to zero
// specificity, so a stylesheet that restyles the panel wins over it.

import type { UITokens } from "./safelight";
import { EXT_ID } from "./stage";

export const STYLESHEET_ID = `${EXT_ID}.styles`;
export const BRUSH_BOX = `${EXT_ID}-brush`;
export const ARMED_BUTTON = `${EXT_ID}-armed`;
export const LABEL_SWAP = `${EXT_ID}-label-swap`;

const tint = (color: string, percent: number) => `color-mix(in srgb, ${color} ${percent}%, transparent)`;

// The brush box is the one Masking draws around its brush settings.
// Core's active button look has no border while the secondary look has a 1 px
// one, so the armed toggle would sit a border short of Clear mask; the armed
// class gives it a transparent one only while armed, since unlayered rules beat
// the kit's utilities and would otherwise recolour the at-rest border.
// The toggle's two labels share one grid cell, so it keeps the wider one's
// width and Clear mask doesn't shift when the label changes.
export function moireCss(t: UITokens): string {
  return [
    `:where(.${BRUSH_BOX}) { border-radius: 0.25rem; background-color: ${tint(t.surface2, 50)}; padding: 0.375rem; }`,
    `:where(.${ARMED_BUTTON}) { border-width: 1px; border-style: solid; border-color: transparent; }`,
    `:where(.${LABEL_SWAP}) { display: inline-grid; justify-items: center; }`,
    `:where(.${LABEL_SWAP}) > * { grid-area: 1 / 1; }`,
    `:where(.${LABEL_SWAP}) > [aria-hidden="true"] { visibility: hidden; }`,
    "",
  ].join("\n");
}
