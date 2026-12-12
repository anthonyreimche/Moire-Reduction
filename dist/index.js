//#region src/runtime.ts
var e = null;
function t(t) {
	e = t;
}
function n() {
	if (!e) throw Error("[moire-reduction] api() called before activate()");
	return e;
}
function r(e, t, ...r) {
	return n().react.createElement(e, t, ...r);
}
//#endregion
//#region src/store.ts
var i = null;
function a() {
	let { defaults: e } = n().develop.brush;
	return i = n().stores.create((t) => ({
		armed: !1,
		brushSize: e.size,
		brushFeather: e.feather,
		brushOpacity: e.opacity,
		brushFlow: e.flow,
		brushErase: !1,
		brushPreview: !1,
		setArmed: (e) => t({ armed: e }),
		toggleArmed: () => t((e) => ({ armed: !e.armed })),
		setBrushSize: (e) => t({ brushSize: e }),
		setBrushFeather: (e) => t({ brushFeather: e }),
		setBrushOpacity: (e) => t({ brushOpacity: e }),
		setBrushFlow: (e) => t({ brushFlow: e }),
		setBrushErase: (e) => t({ brushErase: e }),
		setBrushPreview: (e) => t({ brushPreview: e })
	})), i;
}
function o() {
	if (!i) throw Error("[moire-reduction] store used before activate()");
	return i;
}
//#endregion
//#region src/brush.ts
var s = .25;
function c(e, t, n) {
	return {
		x: e.x,
		y: e.y,
		radius: t.brushSize,
		erase: n || t.brushErase,
		feather: t.brushFeather,
		opacity: t.brushOpacity,
		flow: t.brushFlow
	};
}
function l(e, t, n) {
	return Math.hypot((t.x - e.x) * n, t.y - e.y);
}
function u(e, t, n, r) {
	return l(e, t, r) >= n.brushSize * s;
}
function d(e, t, n, r, i) {
	let a = Math.max(1, Math.ceil(l(e, t, r) / (n.brushSize * s))), o = [];
	for (let r = 1; r <= a; r++) {
		let s = r / a;
		o.push(c({
			x: e.x + (t.x - e.x) * s,
			y: e.y + (t.y - e.y) * s
		}, n, i));
	}
	return o;
}
var f = (e) => typeof e == "number" && Number.isFinite(e);
function p(e) {
	if (typeof e != "object" || !e) return !1;
	let t = e;
	return f(t.x) && f(t.y) && f(t.radius) && f(t.feather) && f(t.opacity) && f(t.flow) && typeof t.erase == "boolean";
}
function m(e) {
	return Array.isArray(e) && e.every(p);
}
//#endregion
//#region src/filter.ts
var h = 4096, g = 1.5, _ = 1.5, v = .04, y = 1.5, b = Math.sqrt(85), x = 1e-4, S = .07, C = "moire-reduction", w = `${C}.reduce`, T = [
	{
		key: "amount",
		label: "Amount",
		min: 0,
		max: 100,
		step: 1,
		default: 0,
		viz: 4
	},
	{
		key: "luminance",
		label: "Luminance",
		min: 0,
		max: 100,
		step: 1,
		default: 0,
		viz: 3
	},
	{
		key: "pattern",
		label: "Pattern",
		min: 0,
		max: 100,
		step: 1,
		default: 50,
		viz: 4
	},
	{
		key: "edge",
		label: "Edges",
		min: 0,
		max: 100,
		step: 1,
		default: 50,
		viz: 4
	}
];
function E(e, t) {
	return Math.min(e.max, Math.max(e.min, Math.round((t - e.min) / e.step) * e.step + e.min));
}
var D = {
	amount: 0,
	luminance: 0,
	pattern: 50,
	edge: 50
}, O = {
	amount: `${w}.amount`,
	luminance: `${w}.luminance`,
	pattern: `${w}.pattern`,
	edge: `${w}.edge`,
	maskOn: `${w}.maskOn`,
	mask: `${w}.mask`
}, k = (e) => ({
	key: e.key,
	glslType: "float",
	default: e.default,
	range: {
		min: e.min,
		max: e.max,
		step: e.step
	},
	label: e.label
}), A = {
	key: "maskOn",
	glslType: "float",
	default: 0,
	computed: !0
}, j = (e) => Number.isInteger(e) ? `${e}.0` : String(e), ee = "float b3w(int d) { d = d < 0 ? -d : d; return d == 0 ? 0.375 : (d == 1 ? 0.25 : 0.0625); }", M = `
{
  vec2 res = 1.0 / uTexel;
  float anchor = max(res.x, res.y) / ${j(h)};
  float sigmaRef = ${j(g)} * pow(${j(16)}, clamp(pattern, 0.0, 100.0) / 100.0);
  float stride = sigmaRef * anchor / ${j(b)} * exp2(float(uPassIndex));
  float sL = ${j(_)} * pow(${j(v)}, clamp(edge, 0.0, 100.0) / 100.0);
  float sC = ${j(y)} * sL;
  float Lc = max(luma(max(c, 0.0)), ${j(x)});
  float accL = 0.0;
  float wL = 0.0;
  vec3 accR = vec3(0.0);
  float wC = 0.0;
  for (int dy = -2; dy <= 2; dy++) {
    for (int dx = -2; dx <= 2; dx++) {
#if SL_PROCESS_VERSION >= 2
      vec3 s = readPrev(vUv + vec2(float(dx), float(dy)) * stride * uTexel);
      // Clipped for the luma alone, which the log weights need positive; the
      // ratio keeps the sign, so colours outside sRGB survive the smoothing.
      float Ls = max(luma(max(s, 0.0)), ${j(x)});
#else
      vec3 s = max(readPrev(vUv + vec2(float(dx), float(dy)) * stride * uTexel), 0.0);
      float Ls = max(luma(s), ${j(x)});
#endif
      float sp = b3w(dx) * b3w(dy);
      float dl = log(Ls / Lc);
      float eL = exp(-(dl * dl) / (sL * sL));
      float eC = exp(-(dl * dl) / (sC * sC));
      accL += Ls * sp * eL;
      wL += sp * eL;
#if SL_PROCESS_VERSION >= 2
      // The ratio averages by the luma squared, so each colour counts by its
      // own light: a dark signed colour over its floored luma is a ratio many
      // times a grey's, and at a plain weight would tint its brighter neighbours.
      float wS = Ls * sp * eC;
      accR += s * wS;
      wC += Ls * wS;
#else
      accR += (s / Ls) * sp * eC;
      wC += sp * eC;
#endif
    }
  }
  c = (accR / wC) * (accL / wL);
}`, N = `
float cov = maskOn > 0.5 ? mask(srcUv) : 1.0;
float ca = clamp(amount, 0.0, 100.0) / 100.0 * cov;
float la = clamp(luminance, 0.0, 100.0) / 100.0 * cov;
if (ca > 0.0005 || la > 0.0005) {
#if SL_PROCESS_VERSION >= 2
  // Signed lin (RAW outside sRGB), and the smoothed colour carrying it, can
  // have luma near or below zero: floor both at the share of the peak channel
  // any non-negative colour keeps (no-op there).
  float L0 = max(luma(lin), max(1e-6, ${j(S)} * max(abs(lin.r), max(abs(lin.g), abs(lin.b)))));
  float Ls = max(luma(stageResult), max(1e-6, ${j(S)} * max(abs(stageResult.r), max(abs(stageResult.g), abs(stageResult.b)))));
#else
  float L0 = max(luma(lin), 1e-6);
  float Ls = max(luma(stageResult), 1e-6);
#endif
  lin = mix(lin / L0, stageResult / Ls, ca) * mix(L0, Ls, la);
}`;
function te() {
	let [e, t, n, r] = T.map(k);
	return {
		id: w,
		name: "Moiré Reduction",
		phase: "decode",
		priority: 50,
		presetScope: "per-image",
		dormantWhen: {
			amount: 0,
			luminance: 0
		},
		uniforms: [
			e,
			t,
			n,
			r,
			A
		],
		textures: [{
			key: "mask",
			kind: "coverage"
		}],
		passes: [{
			glsl: M,
			helpers: ee,
			iterations: 4,
			uniforms: [n, r]
		}],
		glsl: N,
		computeUniforms: ({ paramBag: e }) => {
			let t = e[O.mask];
			return { maskOn: m(t) && t.length > 0 ? 1 : 0 };
		}
	};
}
//#endregion
//#region src/persistence.ts
function P(e) {
	let t = e[O.mask];
	return m(t) ? t : [];
}
function F(e) {
	return {
		[O.mask]: e,
		[O.maskOn]: +(e.length > 0)
	};
}
function I() {
	return n().stores.useDevelopStore.getState();
}
function L(e) {
	let t = I();
	t.setDynParams(F([...P(t.paramBag), ...e]));
}
function R(e) {
	return P(e).length > 0;
}
async function z() {
	let e = I();
	e.setDynParams(F([])), await e.commitEdit("Clear Moiré Mask", { detail: "Mask cleared" });
}
async function B() {
	let e = I();
	e.setDynParams({
		[O.amount]: D.amount,
		[O.luminance]: D.luminance,
		[O.pattern]: D.pattern,
		[O.edge]: D.edge,
		...F([])
	}), await e.commitEdit("Reset Moiré Reduction", { detail: "Defaults" });
}
//#endregion
//#region src/wash.ts
var V = "230, 64, 64", H = .5;
function U(e, t) {
	let n = t.radiusToScreen(e.radius);
	if (n < .3) return null;
	let { x: r, y: i } = t.toScreen(e.x, e.y);
	return {
		x: r,
		y: i,
		r: n
	};
}
function W(e, t, n, r, i) {
	e.setTransform(1, 0, 0, 1, 0, 0), e.globalCompositeOperation = "source-over", e.clearRect(0, 0, r, i);
	for (let r of t) {
		let t = U(r, n);
		if (!t) continue;
		let i = Math.max(0, Math.min(1, 1 - r.feather)), a = Math.max(0, Math.min(1, r.flow * (r.erase ? 1 : r.opacity))), o = e.createRadialGradient(t.x, t.y, 0, t.x, t.y, t.r);
		o.addColorStop(0, `rgba(255,255,255,${a})`), o.addColorStop(i, `rgba(255,255,255,${a})`), o.addColorStop(1, "rgba(255,255,255,0)"), e.globalCompositeOperation = r.erase ? "destination-out" : "source-over", e.fillStyle = o, e.beginPath(), e.arc(t.x, t.y, t.r, 0, Math.PI * 2), e.fill();
	}
	e.globalCompositeOperation = "source-in", e.fillStyle = `rgba(${V}, ${H})`, e.fillRect(0, 0, r, i), e.globalCompositeOperation = "source-over";
}
//#endregion
//#region src/Overlay.ts
var G = {
	size: "brushSize",
	feather: "brushFeather",
	opacity: "brushOpacity",
	flow: "brushFlow"
};
function K(e) {
	let { brushSize: t, brushFeather: n, brushOpacity: r, brushFlow: i, brushErase: a } = e;
	return {
		brushSize: t,
		brushFeather: n,
		brushOpacity: r,
		brushFlow: i,
		brushErase: a
	};
}
function ne() {
	let e = n().react, t = n().stores.useDevelopStore, i = o()((e) => e.armed), a = t((e) => e.photoId), s = o()((e) => e.brushSize), l = o()((e) => e.brushFeather), f = o()((e) => e.brushErase), p = o()((e) => e.brushPreview), m = t((e) => e.paramBag[O.mask]), { rect: h, imageRect: g, nonce: _, toImage: v, toScreen: y, radiusToScreen: b } = n().develop.useDevelopOverlay(), [x, S] = e.useState(!1), [C, w] = e.useState(null), T = e.useRef(null), E = e.useRef(null), D = e.useRef(null), k = e.useRef(null), A = i && !!h && !!a && !!v && !!y && !!b, j = g && g.h > 0 ? g.w / g.h : 1;
	return e.useEffect(() => {
		if (!A) return;
		let e = E.current, n = T.current;
		if (!e || !n || !y || !b) return;
		let r = Math.max(1, Math.round(n.clientWidth)), i = Math.max(1, Math.round(n.clientHeight));
		(e.width !== r || e.height !== i) && (e.width = r, e.height = i);
		let a = e.getContext("2d");
		a && W(a, P(t.getState().paramBag), {
			toScreen: y,
			radiusToScreen: b
		}, r, i);
	}, [
		A,
		_,
		m,
		y,
		b,
		t
	]), A ? r("div", {
		ref: T,
		onPointerDown: (e) => {
			if (!A || e.button !== 0 || !v) return;
			let t = n().develop.framePoint(e.currentTarget, e.clientX, e.clientY), r = v(t.x, t.y);
			e.preventDefault(), e.stopPropagation(), e.currentTarget.setPointerCapture(e.pointerId);
			let i = K(o().getState());
			L(e.shiftKey && k.current ? d(k.current, r, i, j, e.altKey) : [c(r, i, e.altKey)]), k.current = r, D.current = { last: r }, w(t);
		},
		onPointerMove: (e) => {
			if (!A || !v) return;
			let t = n().develop.framePoint(e.currentTarget, e.clientX, e.clientY);
			w(t), S(e.altKey);
			let r = D.current;
			if (!r) return;
			let i = v(t.x, t.y), a = K(o().getState());
			u(r.last, i, a, j) && (L([c(i, a, e.altKey)]), r.last = i, k.current = i);
		},
		onPointerUp: (e) => {
			D.current && (D.current = null, e.currentTarget.releasePointerCapture(e.pointerId), t.getState().commitEdit("Moiré Mask", { detail: "Brush stroke" }));
		},
		onPointerLeave: () => {
			D.current || w(null);
		},
		style: {
			position: "absolute",
			inset: 0,
			touchAction: "none",
			cursor: n().cursors.resolve("crosshair"),
			overflow: "hidden"
		}
	}, r("canvas", {
		ref: E,
		style: {
			position: "absolute",
			inset: 0,
			pointerEvents: "none"
		}
	}), r(n().develop.BrushCursor, {
		at: p ? "centre" : C,
		size: s,
		feather: l,
		erase: x || f
	})) : null;
}
function q(e, t) {
	let r = o().getState(), i = n().develop.brush.step(e, {
		size: r.brushSize,
		feather: r.brushFeather,
		opacity: r.brushOpacity,
		flow: r.brushFlow
	});
	return i ? (t && o().setState({ [G[i.key]]: i.value }), !0) : !1;
}
var re = {
	overlay: ne,
	zoomable: !0,
	onEscape: () => o().getState().setArmed(!1),
	onAction: (e) => q(e, !0),
	wants: (e) => q(e, !1)
}, J = `${C}.styles`, Y = `${C}-brush`, X = `${C}-armed`, Z = `${C}-label-swap`, ie = (e, t) => `color-mix(in srgb, ${e} ${t}%, transparent)`;
function ae(e) {
	return [
		`:where(.${Y}) { border-radius: 0.25rem; background-color: ${ie(e.surface2, 50)}; padding: 0.375rem; }`,
		`:where(.${X}) { border-width: 1px; border-style: solid; border-color: transparent; }`,
		`:where(.${Z}) { display: inline-grid; justify-items: center; }`,
		`:where(.${Z}) > * { grid-area: 1 / 1; }`,
		`:where(.${Z}) > [aria-hidden="true"] { visibility: hidden; }`,
		""
	].join("\n");
}
//#endregion
//#region src/Panel.ts
var Q = "Moiré Reduction", oe = {
	paint: {
		whole: {
			bare: "Paint moiré mask: the reduction covers the whole image until you paint",
			keyed: "Paint moiré mask ({combo}): the reduction covers the whole image until you paint"
		},
		painted: {
			bare: "Paint moiré mask: the reduction acts only in the painted area",
			keyed: "Paint moiré mask ({combo}): the reduction acts only in the painted area"
		}
	},
	stop: {
		whole: {
			bare: "Stop painting: the reduction covers the whole image until you paint",
			keyed: "Stop painting ({combo}): the reduction covers the whole image until you paint"
		},
		painted: {
			bare: "Stop painting: the reduction acts only in the painted area",
			keyed: "Stop painting ({combo}): the reduction acts only in the painted area"
		}
	}
};
function se() {
	let e = n(), { Panel: t, Slider: i } = e.components, { Button: a, Toggle: s, Row: c, Stack: l } = e.ui, u = e.stores.useDevelopStore, d = e.react, f = e.i18n.useT(), p = o()((e) => e.armed), m = u((e) => e.paramBag), h = o()((e) => e.brushSize), g = o()((e) => e.brushFeather), _ = o()((e) => e.brushOpacity), v = o()((e) => e.brushFlow), y = o()((e) => e.brushErase), b = e.develop.useCanvasToolHeld(), x = R(m), S = e.keybindings.getBinding(`${C}.paint`), w = oe[p ? "stop" : "paint"][x ? "painted" : "whole"], D = S ? f(w.keyed, { combo: S }) : f(w.bare);
	d.useEffect(() => {
		p && !b && o().getState().setArmed(!1);
	}, [p, b]);
	let k = (e) => {
		let t = O[e.key], n = m[t], a = typeof n == "number" ? E(e, n) : e.default;
		return r(i, {
			key: e.key,
			label: f(e.label),
			value: a,
			min: e.min,
			max: e.max,
			step: e.step,
			defaultValue: e.default,
			onChange: (n) => u.getState().setDynParam(t, E(e, n)),
			onCommit: () => void u.getState().commitEdit(`Moiré ${e.label}`),
			onModifierPreview: (t) => u.getState().setSharpenViz(t ? e.viz : 0)
		});
	}, A = (t, n, a, s, c, l) => r(i, {
		key: t,
		label: f(t),
		value: Math.round(n * 100),
		min: a,
		max: s,
		step: 1,
		defaultValue: Math.round(e.develop.brush.defaults[c] * 100),
		onChange: (e) => {
			l(e / 100), o().getState().setBrushPreview(!0);
		},
		onCommit: () => o().getState().setBrushPreview(!1)
	}), j = o().getState();
	return r(t, {
		id: Q,
		title: f(Q)
	}, r(l, { gap: 8 }, r(l, { gap: 2 }, T.map(k)), r(c, { gap: 6 }, r(a, {
		size: "sm",
		active: p,
		className: p ? X : void 0,
		title: D,
		onClick: () => o().getState().toggleArmed()
	}, r("span", { className: Z }, r("span", { "aria-hidden": p }, f("Paint mask")), r("span", { "aria-hidden": !p }, f("Done")))), r(a, {
		size: "sm",
		disabled: !x,
		title: f("Return the reduction to the whole image"),
		onClick: () => void z()
	}, f("Clear mask"))), p ? r("div", { className: Y }, r(l, { gap: 6 }, r(l, { gap: 2 }, A("Size", h, 1, 50, "size", (e) => j.setBrushSize(e)), A("Feather", g, 0, 100, "feather", (e) => j.setBrushFeather(e)), A("Opacity", _, 1, 100, "opacity", (e) => j.setBrushOpacity(e)), A("Flow", v, 1, 100, "flow", (e) => j.setBrushFlow(e))), r("div", { title: f("Hold Alt while painting to erase") }, r(s, {
		checked: y,
		onChange: (e) => j.setBrushErase(e),
		label: f("Erase")
	})))) : null));
}
//#endregion
//#region src/index.ts
var $ = null;
function ce(e) {
	t(e), a(), e.registerStylesheet({
		id: J,
		css: ae(e.ui.tokens)
	}), e.registerProcessingStage(te()), $ = o().subscribe((t, n) => {
		t.armed !== n.armed && e.develop.setCanvasTool(t.armed ? re : null);
	}), e.registerKeybinding({
		id: `${C}.paint`,
		label: "Paint moiré mask",
		category: "Develop",
		defaultCombo: "Shift+M",
		handler: () => {
			e.navigation.current() === "develop" && e.stores.useDevelopStore.getState().photoId && o().getState().toggleArmed();
		}
	}), e.registerPanel({
		id: `${C}.panel`,
		title: Q,
		component: se,
		defaultDock: {
			module: "develop",
			direction: "right",
			order: 8,
			width: 250
		},
		modules: ["develop"],
		onReset: () => void B()
	});
}
function le() {
	try {
		o().getState().setArmed(!1), $?.(), $ = null, n().develop.setCanvasTool(null), n().unregisterProcessingStage(w), n().unregisterStylesheet(J);
	} catch {}
}
//#endregion
export { ce as activate, le as deactivate };

//# sourceMappingURL=index.js.map