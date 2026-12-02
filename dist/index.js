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
//#region src/filter.ts
var s = 4096, c = 1.5, l = 1.5, u = .04, d = 1.5, f = Math.sqrt(85), p = 1e-4, m = .07, h = "moire-reduction", g = `${h}.reduce`, _ = [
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
function v(e, t) {
	return Math.min(e.max, Math.max(e.min, Math.round((t - e.min) / e.step) * e.step + e.min));
}
var y = {
	amount: 0,
	luminance: 0,
	pattern: 50,
	edge: 50
}, b = {
	amount: `${g}.amount`,
	luminance: `${g}.luminance`,
	pattern: `${g}.pattern`,
	edge: `${g}.edge`,
	maskOn: `${g}.maskOn`,
	mask: `${g}.mask`
}, x = (e) => ({
	key: e.key,
	glslType: "float",
	default: e.default,
	range: {
		min: e.min,
		max: e.max,
		step: e.step
	},
	label: e.label
}), S = {
	key: "maskOn",
	glslType: "float",
	default: 0
}, C = (e) => Number.isInteger(e) ? `${e}.0` : String(e), w = "float b3w(int d) { d = d < 0 ? -d : d; return d == 0 ? 0.375 : (d == 1 ? 0.25 : 0.0625); }", T = `
{
  vec2 res = 1.0 / uTexel;
  float anchor = max(res.x, res.y) / ${C(s)};
  float sigmaRef = ${C(c)} * pow(${C(16)}, clamp(pattern, 0.0, 100.0) / 100.0);
  float stride = sigmaRef * anchor / ${C(f)} * exp2(float(uPassIndex));
  float sL = ${C(l)} * pow(${C(u)}, clamp(edge, 0.0, 100.0) / 100.0);
  float sC = ${C(d)} * sL;
  float Lc = max(luma(max(c, 0.0)), ${C(p)});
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
      float Ls = max(luma(max(s, 0.0)), ${C(p)});
#else
      vec3 s = max(readPrev(vUv + vec2(float(dx), float(dy)) * stride * uTexel), 0.0);
      float Ls = max(luma(s), ${C(p)});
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
}`, E = `
float cov = maskOn > 0.5 ? mask(srcUv) : 1.0;
float ca = clamp(amount, 0.0, 100.0) / 100.0 * cov;
float la = clamp(luminance, 0.0, 100.0) / 100.0 * cov;
if (ca > 0.0005 || la > 0.0005) {
#if SL_PROCESS_VERSION >= 2
  // Signed lin (RAW outside sRGB), and the smoothed colour carrying it, can
  // have luma near or below zero: floor both at the share of the peak channel
  // any non-negative colour keeps (no-op there).
  float L0 = max(luma(lin), max(1e-6, ${C(m)} * max(abs(lin.r), max(abs(lin.g), abs(lin.b)))));
  float Ls = max(luma(stageResult), max(1e-6, ${C(m)} * max(abs(stageResult.r), max(abs(stageResult.g), abs(stageResult.b)))));
#else
  float L0 = max(luma(lin), 1e-6);
  float Ls = max(luma(stageResult), 1e-6);
#endif
  lin = mix(lin / L0, stageResult / Ls, ca) * mix(L0, Ls, la);
}`;
function D() {
	let [e, t, n, r] = _.map(x);
	return {
		id: g,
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
			S
		],
		textures: [{
			key: "mask",
			kind: "coverage"
		}],
		passes: [{
			glsl: T,
			helpers: w,
			iterations: 4,
			uniforms: [n, r]
		}],
		glsl: E
	};
}
//#endregion
//#region src/brush.ts
var O = .25;
function k(e, t, n) {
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
function A(e, t, n) {
	return Math.hypot((t.x - e.x) * n, t.y - e.y);
}
function ee(e, t, n, r) {
	return A(e, t, r) >= n.brushSize * O;
}
function te(e, t, n, r, i) {
	let a = Math.max(1, Math.ceil(A(e, t, r) / (n.brushSize * O))), o = [];
	for (let r = 1; r <= a; r++) {
		let s = r / a;
		o.push(k({
			x: e.x + (t.x - e.x) * s,
			y: e.y + (t.y - e.y) * s
		}, n, i));
	}
	return o;
}
//#endregion
//#region src/persistence.ts
var j = (e) => typeof e == "number" && Number.isFinite(e);
function M(e) {
	if (typeof e != "object" || !e) return !1;
	let t = e;
	return j(t.x) && j(t.y) && j(t.radius) && j(t.feather) && j(t.opacity) && j(t.flow) && typeof t.erase == "boolean";
}
function ne(e) {
	return Array.isArray(e) && e.every(M);
}
function N(e) {
	let t = e[b.mask];
	return ne(t) ? t : [];
}
function P(e) {
	return {
		[b.mask]: e,
		[b.maskOn]: +(e.length > 0)
	};
}
function F() {
	return n().stores.useDevelopStore.getState();
}
function I(e) {
	let t = F();
	t.setDynParams(P([...N(t.paramBag), ...e]));
}
function L(e) {
	return N(e).length > 0;
}
async function R() {
	let e = F();
	e.setDynParams(P([])), await e.commitEdit("Clear Moiré Mask");
}
async function z() {
	let e = F();
	e.setDynParams({
		[b.amount]: y.amount,
		[b.luminance]: y.luminance,
		[b.pattern]: y.pattern,
		[b.edge]: y.edge,
		...P([])
	}), await e.commitEdit("Reset Moiré Reduction");
}
//#endregion
//#region src/wash.ts
var B = "230, 64, 64", V = .5;
function H(e, t) {
	let n = t.radiusToScreen(e.radius);
	if (n < .3) return null;
	let { x: r, y: i } = t.toScreen(e.x, e.y);
	return {
		x: r,
		y: i,
		r: n
	};
}
function U(e, t, n, r, i) {
	e.setTransform(1, 0, 0, 1, 0, 0), e.globalCompositeOperation = "source-over", e.clearRect(0, 0, r, i);
	for (let r of t) {
		let t = H(r, n);
		if (!t) continue;
		let i = Math.max(0, Math.min(1, 1 - r.feather)), a = Math.max(0, Math.min(1, r.flow * (r.erase ? 1 : r.opacity))), o = e.createRadialGradient(t.x, t.y, 0, t.x, t.y, t.r);
		o.addColorStop(0, `rgba(255,255,255,${a})`), o.addColorStop(i, `rgba(255,255,255,${a})`), o.addColorStop(1, "rgba(255,255,255,0)"), e.globalCompositeOperation = r.erase ? "destination-out" : "source-over", e.fillStyle = o, e.beginPath(), e.arc(t.x, t.y, t.r, 0, Math.PI * 2), e.fill();
	}
	e.globalCompositeOperation = "source-in", e.fillStyle = `rgba(${B}, ${V})`, e.fillRect(0, 0, r, i), e.globalCompositeOperation = "source-over";
}
//#endregion
//#region src/Overlay.ts
var W = {
	size: "brushSize",
	feather: "brushFeather",
	opacity: "brushOpacity",
	flow: "brushFlow"
};
function G(e) {
	let { brushSize: t, brushFeather: n, brushOpacity: r, brushFlow: i, brushErase: a } = e;
	return {
		brushSize: t,
		brushFeather: n,
		brushOpacity: r,
		brushFlow: i,
		brushErase: a
	};
}
function K() {
	let e = n().react, t = n().stores.useDevelopStore, i = o()((e) => e.armed), a = t((e) => e.photoId), s = o()((e) => e.brushSize), c = o()((e) => e.brushFeather), l = o()((e) => e.brushErase), u = o()((e) => e.brushPreview), d = t((e) => e.paramBag[b.mask]), { rect: f, imageRect: p, nonce: m, toImage: h, toScreen: g, radiusToScreen: _ } = n().develop.useDevelopOverlay(), [v, y] = e.useState(!1), [x, S] = e.useState(null), C = e.useRef(null), w = e.useRef(null), T = e.useRef(null), E = e.useRef(null), D = i && !!f && !!a && !!h && !!g && !!_, O = p && p.h > 0 ? p.w / p.h : 1;
	return e.useEffect(() => {
		if (!D) return;
		let e = w.current, n = C.current;
		if (!e || !n || !g || !_) return;
		let r = Math.max(1, Math.round(n.clientWidth)), i = Math.max(1, Math.round(n.clientHeight));
		(e.width !== r || e.height !== i) && (e.width = r, e.height = i);
		let a = e.getContext("2d");
		a && U(a, N(t.getState().paramBag), {
			toScreen: g,
			radiusToScreen: _
		}, r, i);
	}, [
		D,
		m,
		d,
		g,
		_,
		t
	]), D ? r("div", {
		ref: C,
		onPointerDown: (e) => {
			if (!D || e.button !== 0 || !h) return;
			let t = n().develop.framePoint(e.currentTarget, e.clientX, e.clientY), r = h(t.x, t.y);
			e.preventDefault(), e.stopPropagation(), e.currentTarget.setPointerCapture(e.pointerId);
			let i = G(o().getState());
			I(e.shiftKey && E.current ? te(E.current, r, i, O, e.altKey) : [k(r, i, e.altKey)]), E.current = r, T.current = { last: r }, S(t);
		},
		onPointerMove: (e) => {
			if (!D || !h) return;
			let t = n().develop.framePoint(e.currentTarget, e.clientX, e.clientY);
			S(t), y(e.altKey);
			let r = T.current;
			if (!r) return;
			let i = h(t.x, t.y), a = G(o().getState());
			ee(r.last, i, a, O) && (I([k(i, a, e.altKey)]), r.last = i, E.current = i);
		},
		onPointerUp: (e) => {
			T.current && (T.current = null, e.currentTarget.releasePointerCapture(e.pointerId), t.getState().commitEdit("Moiré Mask"));
		},
		onPointerLeave: () => {
			T.current || S(null);
		},
		style: {
			position: "absolute",
			inset: 0,
			touchAction: "none",
			cursor: n().cursors.resolve("crosshair"),
			overflow: "hidden"
		}
	}, r("canvas", {
		ref: w,
		style: {
			position: "absolute",
			inset: 0,
			pointerEvents: "none"
		}
	}), r(n().develop.BrushCursor, {
		at: u ? "centre" : x,
		size: s,
		feather: c,
		erase: v || l
	})) : null;
}
function q(e, t) {
	let r = o().getState(), i = n().develop.brush.step(e, {
		size: r.brushSize,
		feather: r.brushFeather,
		opacity: r.brushOpacity,
		flow: r.brushFlow
	});
	return i ? (t && o().setState({ [W[i.key]]: i.value }), !0) : !1;
}
var re = {
	overlay: K,
	zoomable: !0,
	onEscape: () => o().getState().setArmed(!1),
	onAction: (e) => q(e, !0),
	wants: (e) => q(e, !1)
}, J = `${h}.styles`, Y = `${h}-brush`, X = `${h}-armed`, Z = `${h}-label-swap`, ie = (e, t) => `color-mix(in srgb, ${e} ${t}%, transparent)`;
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
var Q = "Moiré Reduction";
function oe() {
	let e = n(), { Panel: t, Slider: i } = e.components, { Button: a, Toggle: s, Row: c, Stack: l } = e.ui, u = e.stores.useDevelopStore, d = e.react, f = o()((e) => e.armed), p = u((e) => e.paramBag), m = o()((e) => e.brushSize), g = o()((e) => e.brushFeather), y = o()((e) => e.brushOpacity), x = o()((e) => e.brushFlow), S = o()((e) => e.brushErase), C = e.develop.useCanvasToolHeld(), w = L(p), T = e.keybindings.getBinding(`${h}.paint`), E = f ? "Stop painting" : "Paint moiré mask", D = [T ? `${E} (${T})` : E, w ? "the reduction acts only in the painted area" : "the reduction covers the whole image until you paint"].join(": ");
	d.useEffect(() => {
		f && !C && o().getState().setArmed(!1);
	}, [f, C]);
	let O = (e) => {
		let t = b[e.key], n = p[t], a = typeof n == "number" ? v(e, n) : e.default;
		return r(i, {
			key: e.key,
			label: e.label,
			value: a,
			min: e.min,
			max: e.max,
			step: e.step,
			defaultValue: e.default,
			onChange: (n) => u.getState().setDynParam(t, v(e, n)),
			onCommit: () => void u.getState().commitEdit(`Moiré ${e.label}`),
			onModifierPreview: (t) => u.getState().setSharpenViz(t ? e.viz : 0)
		});
	}, k = (t, n, a, s, c, l) => r(i, {
		key: t,
		label: t,
		value: Math.round(n * 100),
		min: a,
		max: s,
		step: 1,
		defaultValue: Math.round(e.develop.brush.defaults[c] * 100),
		onChange: (e) => {
			l(e / 100), o().getState().setBrushPreview(!0);
		},
		onCommit: () => o().getState().setBrushPreview(!1)
	}), A = o().getState();
	return r(t, { title: Q }, r(l, { gap: 8 }, r(l, { gap: 2 }, _.map(O)), r(c, { gap: 6 }, r(a, {
		size: "sm",
		active: f,
		className: f ? X : void 0,
		title: D,
		onClick: () => o().getState().toggleArmed()
	}, r("span", { className: Z }, r("span", { "aria-hidden": f }, "Paint mask"), r("span", { "aria-hidden": !f }, "Done"))), r(a, {
		size: "sm",
		disabled: !w,
		title: "Return the reduction to the whole image",
		onClick: () => void R()
	}, "Clear mask")), f ? r("div", { className: Y }, r(l, { gap: 6 }, r(l, { gap: 2 }, k("Size", m, 1, 50, "size", (e) => A.setBrushSize(e)), k("Feather", g, 0, 100, "feather", (e) => A.setBrushFeather(e)), k("Opacity", y, 1, 100, "opacity", (e) => A.setBrushOpacity(e)), k("Flow", x, 1, 100, "flow", (e) => A.setBrushFlow(e))), r("div", { title: "Hold Alt while painting to erase" }, r(s, {
		checked: S,
		onChange: (e) => A.setBrushErase(e),
		label: "Erase"
	})))) : null));
}
//#endregion
//#region src/index.ts
var $ = null;
function se(e) {
	t(e), a(), e.registerStylesheet({
		id: J,
		css: ae(e.ui.tokens)
	}), e.registerProcessingStage(D()), $ = o().subscribe((t, n) => {
		t.armed !== n.armed && e.develop.setCanvasTool(t.armed ? re : null);
	}), e.registerKeybinding({
		id: `${h}.paint`,
		label: "Paint moiré mask",
		category: "Develop",
		defaultCombo: "Shift+M",
		handler: () => {
			e.navigation.current() === "develop" && e.stores.useDevelopStore.getState().photoId && o().getState().toggleArmed();
		}
	}), e.registerPanel({
		id: `${h}.panel`,
		title: Q,
		component: oe,
		defaultDock: {
			module: "develop",
			direction: "right",
			order: 8,
			width: 250
		},
		modules: ["develop"],
		onReset: () => void z()
	});
}
function ce() {
	try {
		o().getState().setArmed(!1), $?.(), $ = null, n().develop.setCanvasTool(null), n().unregisterProcessingStage(g), n().unregisterStylesheet(J);
	} catch {}
}
//#endregion
export { se as activate, ce as deactivate };

//# sourceMappingURL=index.js.map