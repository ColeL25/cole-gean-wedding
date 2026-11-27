/* =========================================================
   Edit your details here — every [data-bind] element updates.
   ========================================================= */
const CONFIG = {
  p1: "Cole",
  p2: "GeAn",
  date: "2027-07-18T16:00:00-05:00", // ceremony start, Central Daylight Time
  // Google Apps Script "Web app URL" that receives RSVPs and song requests
  // (see google-apps-script.gs). Leave empty until it's set up.
  replyUrl: "https://script.google.com/macros/s/AKfycby_FH8IoMtitOvfrK3XuuG1nPNu8GakS68qgvpbr6EDuRQj1-F4pYelHkhIE7iTmR6C/exec",

  // The guest list lives privately in the Google Sheet ("Guests" tab), not here.
  // Names that always open the site:
  couple: ["Cole", "GeAn"]
};
CONFIG.i1 = CONFIG.p1.charAt(0);
CONFIG.i2 = CONFIG.p2.charAt(0);

document.querySelectorAll("[data-bind]").forEach(el => {
  const v = CONFIG[el.dataset.bind];
  if (v) el.textContent = v;
});

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const range = (v, start, len) => clamp((v - start) / len);
const f1 = n => n.toFixed(1);
const smooth = t => t * t * (3 - 2 * t);

/* =========================================================
   Botanical pen drawings
   Each stroke gets pathLength=1 and its own time window, so a
   drawing inks itself in order: stems, then leaves, then blooms.
   ========================================================= */
const NS = "http://www.w3.org/2000/svg";

/* =========================================================
   White anemones and vines, blind-embossed into the paper:
   every petal, leaf, vine and tendril is raised in the paper's
   own tone, lit above-left and shadowed below-right (#emboss).
   As you scroll, vines grow, leaves unfurl and flowers bloom.
   ========================================================= */
class Scene {
  constructor(svg, viewBox) {
    this.svg = svg;
    this.items = [];
    this.t = -1;
    svg.innerHTML = "";
    if (viewBox) svg.setAttribute("viewBox", viewBox);
  }
  el(tag, attrs = {}, parent = this.svg) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    parent.appendChild(e);
    return e;
  }
  anim(start, dur, fn) { this.items.push({ start, dur, fn, k: -1 }); }
  set(t) {
    if (Math.abs(t - this.t) < .002) return;
    this.t = t;
    for (const it of this.items) {
      const k = smooth(clamp((t - it.start) / it.dur));
      if (k !== it.k) { it.k = k; it.fn(k); }
    }
  }
}

function seeded(seed) {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const deg = a => f1(a * 180 / Math.PI);
const pt = p => `${f1(p[0])} ${f1(p[1])}`;

function bez(P0, P1, P2, P3) {
  const B = t => [0, 1].map(k => (1 - t) ** 3 * P0[k] + 3 * (1 - t) ** 2 * t * P1[k] + 3 * (1 - t) * t * t * P2[k] + t ** 3 * P3[k]);
  const D = t => [0, 1].map(k => 3 * (1 - t) ** 2 * (P1[k] - P0[k]) + 6 * (1 - t) * t * (P2[k] - P1[k]) + 3 * t * t * (P3[k] - P2[k]));
  return { B, ang: t => { const [a, b] = D(t); return Math.atan2(b, a); }, d: `M${pt(P0)} C ${pt(P1)} ${pt(P2)} ${pt(P3)}` };
}

/* ---------------------------------------------------------
   Gilded vines: wavy champagne-gold stems, curling tendrils
   and realistic leaves (rippled edges, a gentle curve and
   twist, a lit half and a shaded half along the midrib).
   Colours come from CSS (--vine-*), so black is one switch.
   --------------------------------------------------------- */

/* sample a curve, then let it undulate gently along its length */
function wavePoints(base, n, amp, waves, phase) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, [x, y] = base(t), [x2, y2] = base(Math.min(1, t + .001)), [x1, y1] = base(Math.max(0, t - .001));
    const a = Math.atan2(y2 - y1, x2 - x1);
    const off = amp * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.1)), .6) * Math.sin(Math.PI * 2 * waves * t + phase);
    pts.push([x - Math.sin(a) * off, y + Math.cos(a) * off]);
  }
  const at = t => pts[Math.round(clamp(t) * n)];
  const angAt = t => {
    const i = Math.round(clamp(t) * n), p = pts[Math.max(0, i - 1)], q = pts[Math.min(n, i + 1)];
    return Math.atan2(q[1] - p[1], q[0] - p[0]);
  };
  return { pts, at, angAt, d: "M" + pts.map(pt).join(" L") };
}

/* a vine that grows along its wave: a gold stroke with a fine highlight */
function vineFrom(sc, w, start, dur, wide = 2, parent) {
  const g = sc.el("g", { class: "vine-g" }, parent);
  const base = sc.el("path", { d: w.d, class: "vstem", "stroke-width": wide, pathLength: 1 }, g);
  const hi = sc.el("path", { d: w.d, class: "vstem-hi", "stroke-width": wide * .35, pathLength: 1, transform: `translate(${f1(-wide * .25)} ${f1(-wide * .2)})` }, g);
  sc.anim(start, dur, k => { base.style.strokeDashoffset = hi.style.strokeDashoffset = 1 - k; });
  return w;
}

/* a wavy vine from a to b */
function stem(sc, a, b, bow, start, dur, wide = 2, parent, amp, waves = 1.5) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
  const c = bez(a, [a[0] + dx * .33 + nx * bow, a[1] + dy * .33 + ny * bow], [a[0] + dx * .7 + nx * bow * .6, a[1] + dy * .7 + ny * bow * .6], b);
  const w = wavePoints(c.B, 56, amp ?? Math.min(12, L * .05), waves, (a[0] + b[1]) % 6);
  return vineFrom(sc, w, start, dur, wide, parent);
}

/* a curling tendril that spirals out as it grows */
function tendril(sc, x, y, ang, len, dir, start, dur, parent) {
  let h = ang, px = x, py = y, d = `M${f1(px)} ${f1(py)}`;
  const n = 44, seg = len / n;
  for (let i = 1; i <= n; i++) {
    const u = i / n;
    h += dir * (.02 + .62 * u * u * u);
    const s = seg * (1 - .55 * u);
    px += Math.cos(h) * s; py += Math.sin(h) * s;
    d += ` L${f1(px)} ${f1(py)}`;
  }
  const p = sc.el("path", { d, class: "tendril", pathLength: 1 }, parent);
  sc.anim(start, dur, k => { p.style.strokeDashoffset = 1 - k; });
}

/* a realistic leaf: rippled margin, curved midrib, a slight twist that
   narrows one half, lit and shaded halves, fine veins. It unfurls from the stem. */
function leaf(sc, rnd, x, y, ang, L, start, dur, kind = "lance", parent) {
  const outer = sc.el("g", { transform: `translate(${f1(x)} ${f1(y)}) rotate(${deg(ang)})` }, parent);
  const g = sc.el("g", { filter: "url(#emboss)" }, outer);
  const W = L * (kind === "round" ? .46 : .27);
  const curve = (rnd() - .5) * .7, ph = rnd() * 6, twist = .62 + rnd() * .3, flip = rnd() > .5;
  const N = 26;
  const C = s => [s * L, curve * L * .22 * Math.sin(Math.PI * s)];
  const hw = s => W * Math.pow(Math.sin(Math.PI * Math.pow(s, kind === "round" ? 1 : .82)), kind === "round" ? .7 : .9) * (1 + .08 * Math.sin(s * Math.PI * 6 + ph));
  const up = [], lo = [], mid = [];
  for (let i = 0; i <= N; i++) {
    const s = i / N, [cx, cy] = C(s), h = hw(s);
    mid.push([cx, cy]);
    up.push([cx, cy - h * (flip ? twist : 1)]);
    lo.push([cx, cy + h * (flip ? 1 : twist)]);
  }
  const half = side => "M" + side.map(pt).join(" L") + " L" + mid.slice().reverse().map(pt).join(" L") + " Z";
  sc.el("path", { d: half(up), fill: `url(#${flip ? "leafDark" : "leafLight"})` }, g);
  sc.el("path", { d: half(lo), fill: `url(#${flip ? "leafLight" : "leafDark"})` }, g);
  sc.el("path", { d: "M" + up.map(pt).join(" L") + " L" + lo.slice().reverse().map(pt).join(" L") + " Z", class: "leaf-edge" }, g);
  sc.el("path", { d: "M" + mid.map(pt).join(" L"), class: "leaf-rib" }, g);
  let v = "";
  for (let k = 1; k <= 6; k++) {
    const s = k / 7.5, [cx, cy] = C(s), s2 = Math.min(1, s + .14), [ex, ey] = C(s2), h2 = hw(s2);
    v += `M${f1(cx)} ${f1(cy)} Q ${f1((cx + ex) / 2)} ${f1(cy - h2 * .45)} ${f1(ex)} ${f1(ey - h2 * .85 * (flip ? twist : 1))} `;
    v += `M${f1(cx)} ${f1(cy)} Q ${f1((cx + ex) / 2)} ${f1(cy + h2 * .45)} ${f1(ex)} ${f1(ey + h2 * .85 * (flip ? 1 : twist))} `;
  }
  sc.el("path", { d: v, class: "leaf-vein" }, g);
  const turn = (rnd() > .5 ? 1 : -1) * 35;
  sc.anim(start, dur, k => {
    g.setAttribute("transform", `rotate(${f1((1 - k) * turn)}) scale(${(.04 + .96 * k).toFixed(3)} ${(.02 + .98 * k * k).toFixed(3)})`);
    g.style.opacity = Math.min(1, k * 2);
  });
}

/* dress a vine with leaves and the odd tendril */
function dress(sc, rnd, w, { leaves = 6, size = 26, start = 0, dur = .4, tendrils = 1, from = .12, round = false }) {
  for (let i = 0; i < leaves; i++) {
    const t = from + (1 - from - .06) * i / Math.max(1, leaves - 1) + (rnd() - .5) * .03;
    const side = i % 2 ? 1 : -1, [x, y] = w.at(t);
    const L = size * (1.45 - .55 * t) * (.85 + rnd() * .3);
    leaf(sc, rnd, x, y, w.angAt(t) + side * (.5 + rnd() * .35), L, start + dur * t * .9, .16, round && i % 3 === 1 ? "round" : "lance");
  }
  for (let i = 0; i < tendrils; i++) {
    const t = .35 + .4 * (tendrils > 1 ? i / (tendrils - 1) : .5), [x, y] = w.at(t), side = i % 2 ? -1 : 1;
    tendril(sc, x, y, w.angAt(t) + side * .9, size * (1.4 + rnd() * .6), side, start + dur * t + .03, .2);
  }
}

/* one satin petal; base at the origin, opening toward -y */
function petalShape(rnd, w, h) {
  const phiMax = .92, seedA = rnd() * 6, rip = .02 + rnd() * .03, skew = (rnd() - .5) * .22;
  const E = u => {
    const phi = u * phiMax + skew * (1 - u * u);
    const rho = h * (.9 + .1 * Math.cos(u * Math.PI * .9)) * (1 + rip * Math.sin(u * 6 + seedA));
    return [rho * Math.sin(phi) * (w / h) * 1.3, -rho * Math.cos(phi)];
  };
  const L = E(-1), R = E(1);
  let d = `M0 0 C ${f1(-w * .2)} ${f1(-h * .05)}, ${f1(L[0] * .95)} ${f1(L[1] * .4)}, ${pt(L)}`;
  for (let u = -.95; u <= 1.001; u += .05) d += ` L${pt(E(u))}`;
  d += ` C ${f1(R[0] * .95)} ${f1(R[1] * .4)}, ${f1(w * .2)} ${f1(-h * .05)}, 0 0 Z`;
  let v = "";
  for (let i = 0; i < 7; i++) {
    const u = -.75 + 1.5 * i / 6, e = E(u);
    v += `M${f1(u * w * .03)} ${f1(-h * .05)} Q ${f1(e[0] * .45)} ${f1(e[1] * .55)} ${f1(e[0] * .82)} ${f1(e[1] * .82)} `;
  }
  return { d, v };
}

function petal(sc, rnd, parent, a, w, h, start, dur, open = 1) {
  const outer = sc.el("g", { transform: `rotate(${deg(a)})` }, parent);
  const g = sc.el("g", {}, outer);
  const { d, v } = petalShape(rnd, w, h);
  sc.el("path", { d, fill: "url(#petalGrad)", filter: "url(#emboss)" }, g);
  sc.el("path", { d, fill: `url(#${rnd() > .5 ? "shadeL" : "shadeR"})` }, g);
  sc.el("path", { d: v, class: "petal-vein" }, g);
  sc.el("path", { d, class: "petal-edge" }, g);
  const dir = rnd() > .5 ? 1 : -1;
  sc.anim(start, dur, k => {
    const kk = k * open;
    g.setAttribute("transform", `rotate(${f1((1 - k) * dir * 30)}) scale(${(.22 + .78 * kk).toFixed(3)} ${(.15 + .85 * kk).toFixed(3)})`);
    g.style.opacity = Math.min(1, k * 2.2);
  });
}

/* the heart: a raised collar of stamen beads around a domed center */
function heart(sc, rnd, parent, R, start, dur) {
  const g = sc.el("g", { filter: "url(#emboss)" }, parent);
  // a dense, fuzzy collar of short stamens around the dome
  let fil = "", dots = "";
  const n = R < 30 ? 90 : 160;
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, r1 = R * (.19 + rnd() * .1), r0 = R * (.12 + rnd() * .03);
    fil += `M${f1(Math.cos(a) * r0)} ${f1(Math.sin(a) * r0)} L${f1(Math.cos(a) * r1)} ${f1(Math.sin(a) * r1)} `;
    const dr0 = R * (.01 + rnd() * .01);
    dots += `M${f1(Math.cos(a) * r1 - dr0)} ${f1(Math.sin(a) * r1)} a${f1(dr0)} ${f1(dr0)} 0 1 0 ${f1(dr0 * 2)} 0 a${f1(dr0)} ${f1(dr0)} 0 1 0 ${f1(-dr0 * 2)} 0 `;
  }
  sc.el("path", { d: fil, class: "filament" }, g);
  sc.el("path", { d: dots, class: "anther" }, g);
  sc.el("circle", { r: f1(R * .155), fill: "url(#dome)" }, g);
  sc.el("ellipse", { cx: f1(-R * .045), cy: f1(-R * .05), rx: f1(R * .05), ry: f1(R * .035), class: "dome-hi" }, g);
  sc.anim(start, dur, k => {
    g.setAttribute("transform", `scale(${(.4 + .6 * k).toFixed(3)})`);
    g.style.opacity = k;
  });
}

/* an open white anemone, tilted toward the viewer */
function anemone(sc, rnd, o) {
  const { cx, cy, R, start = 0, dur = .5, rot = 0, tilt = .8, parent } = o;
  const g = sc.el("g", { transform: `translate(${f1(cx)} ${f1(cy)})` }, parent);
  const gt = sc.el("g", { transform: `scale(1 ${tilt})` }, g);
  const n = rnd() > .4 ? 6 : 5, ps = [];
  for (let j = 0; j < n; j++) ps.push({ a: rot + j * Math.PI * 2 / n + (rnd() - .5) * .25, w: R * (.66 + rnd() * .14), h: R * (.92 + rnd() * .16), l: 0 });
  for (let j = 0; j < 3; j++) ps.push({ a: rot + (j * 2 + .5) * Math.PI / 3 + (rnd() - .5) * .3, w: R * .54, h: R * .8, l: 1 });
  ps.sort((p, q) => p.l - q.l || Math.sin(p.a - Math.PI / 2) - Math.sin(q.a - Math.PI / 2));
  ps.forEach((p, i) => petal(sc, rnd, gt, p.a, p.w, p.h, start + dur * i * .05, dur * .5));
  heart(sc, rnd, gt, R, start + dur * .5, dur * .5);
}

/* a half-open anemone in profile, cupped toward `ang` */
function cupAnemone(sc, rnd, o) {
  const { x, y, ang, size: s, start = 0, dur = .45, parent } = o;
  const g = sc.el("g", { transform: `translate(${f1(x)} ${f1(y)}) rotate(${deg(ang + Math.PI / 2)})` }, parent);
  petal(sc, rnd, g, -.14, s * .44, s * .95, start, dur * .5, .9);
  petal(sc, rnd, g, .2, s * .42, s * .9, start + dur * .05, dur * .5, .9);
  // a glimpse of the dark stamens inside the cup
  const peek = sc.el("g", {}, g);
  let dots = "";
  for (let i = 0; i < 14; i++) {
    const px = (rnd() - .5) * s * .4, py = -s * (.5 + rnd() * .14), r = s * .022;
    dots += `M${f1(px - r)} ${f1(py)} a${f1(r)} ${f1(r)} 0 1 0 ${f1(r * 2)} 0 a${f1(r)} ${f1(r)} 0 1 0 ${f1(-r * 2)} 0 `;
  }
  sc.el("path", { d: dots, class: "anther" }, peek);
  sc.anim(start + dur * .3, dur * .4, k => { peek.style.opacity = k; });
  petal(sc, rnd, g, -.68, s * .42, s * .85, start + dur * .15, dur * .5, .9);
  petal(sc, rnd, g, .62, s * .42, s * .84, start + dur * .2, dur * .5, .9);
  petal(sc, rnd, g, -.04, s * .5, s * .68, start + dur * .3, dur * .5, .9);
}

/* compositions */
const COMPOSE = {
  corner(svg, seed) {
    const sc = new Scene(svg, "0 0 320 320"), r = seeded(seed);
    const s1 = stem(sc, [92, 92], [300, 58], -14, 0, .4, 1.8, undefined, 8, 2);
    const s2 = stem(sc, [92, 98], [58, 300], 14, .03, .4, 1.8, undefined, 8, 2);
    const s3 = stem(sc, [100, 100], [208, 176], -8, .08, .32, 1.4, undefined, 5, 1.2);
    dress(sc, r, s1, { leaves: 7, size: 30, start: .12, dur: .4, tendrils: 1 });
    dress(sc, r, s2, { leaves: 7, size: 30, start: .14, dur: .4, tendrils: 1, round: true });
    dress(sc, r, s3, { leaves: 2, size: 22, start: .2, dur: .3, tendrils: 0 });
    tendril(sc, ...s1.at(1), s1.angAt(1), 34, 1, .5, .2);
    tendril(sc, ...s2.at(1), s2.angAt(1), 34, -1, .52, .2);
    cupAnemone(sc, r, { x: 208, y: 176, ang: .6, size: 40, start: .45, dur: .4 });
    anemone(sc, r, { cx: 84, cy: 82, R: 64, start: .32, dur: .62, rot: r() * 6, tilt: .78 });
    return sc;
  },
  side(svg, seed) {
    const sc = new Scene(svg, "0 0 260 480"), r = seeded(seed);
    const main = stem(sc, [140, 478], [130, 112], 10, 0, .42, 2.4, undefined, 8, 2.2);
    stem(sc, main.at(.4), [192, 262], -10, .1, .28, 1.8);
    stem(sc, main.at(.25), [84, 310], 12, .08, .28, 1.8);
    stem(sc, main.at(.72), [62, 178], 16, .16, .26, 1.5);
    stem(sc, main.at(.12), [206, 380], -8, .06, .24, 1.5);
    const curlL = stem(sc, main.at(.05), [20, 400], 30, .06, .34, 1.4, undefined, 7, 1.6);
    const curlR = stem(sc, main.at(.5), [252, 160], -24, .18, .34, 1.3, undefined, 6, 1.4);
    dress(sc, r, main, { leaves: 6, size: 30, start: .1, dur: .42, tendrils: 1, from: .05 });
    dress(sc, r, curlL, { leaves: 5, size: 24, start: .12, dur: .34, tendrils: 1, round: true });
    dress(sc, r, curlR, { leaves: 4, size: 22, start: .22, dur: .32, tendrils: 1 });
    tendril(sc, ...curlL.at(1), curlL.angAt(1), 30, -1, .45, .2);
    tendril(sc, ...curlR.at(1), curlR.angAt(1), 28, 1, .52, .2);
    cupAnemone(sc, r, { x: 206, y: 380, ang: -1.05, size: 40, start: .36, dur: .36 });
    anemone(sc, r, { cx: 84, cy: 310, R: 62, start: .4, dur: .5, rot: r() * 6, tilt: .74 });
    anemone(sc, r, { cx: 192, cy: 262, R: 58, start: .48, dur: .5, rot: r() * 6, tilt: .82 });
    cupAnemone(sc, r, { x: 62, y: 178, ang: -2.55, size: 50, start: .56, dur: .38 });
    anemone(sc, r, { cx: 130, cy: 106, R: 72, start: .6, dur: .4, rot: r() * 6, tilt: .72 });
    return sc;
  },
  wreath(svg, seed) {
    const sc = new Scene(svg, "0 0 360 360"), r = seeded(seed);
    const c = 180, R = 128;
    const arc = (a0, a1) => t => { const a = a0 + (a1 - a0) * t; return [c + R * Math.cos(a), c + R * Math.sin(a)]; };
    const branch = (a0, a1, t0, dir) => {
      const w = vineFrom(sc, wavePoints(arc(a0, a1), 60, 5, 3, a0), t0, .5, 1.6);
      dress(sc, r, w, { leaves: 9, size: 26, start: t0, dur: .5, tendrils: 2, round: true });
      tendril(sc, ...w.at(1), w.angAt(1), 32, dir, t0 + .5, .2);
    };
    branch(Math.PI * .6, Math.PI * 1.44, 0, -1);
    branch(Math.PI * .4, -Math.PI * .44, .04, 1);
    cupAnemone(sc, r, { x: c - 34, y: c + R - 4, ang: -2.4, size: 30, start: .52, dur: .35 });
    cupAnemone(sc, r, { x: c + 34, y: c + R - 4, ang: -.75, size: 30, start: .55, dur: .35 });
    anemone(sc, r, { cx: c, cy: c + R, R: 40, start: .5, dur: .48, rot: r() * 6, tilt: .8 });
    return sc;
  }
};

const drawings = []; // { dr, el, kind }
$$("[data-bot]").forEach(svg => {
  const dr = COMPOSE[svg.dataset.bot](svg, +svg.dataset.seed || 7);
  drawings.push({ dr, el: svg, card: svg.classList.contains("card-bot") });
});

/* progress of an element moving up through the viewport */
function viewProgress(el, startAt = .95, span = .55) {
  const r = el.getBoundingClientRect(), vh = window.innerHeight;
  return clamp((vh * startAt - r.top) / (vh * span));
}

/* =========================================================
   Timeline vine — rebuilt to fit the list, drawn by scroll
   ========================================================= */
const vineBox = $(".vine-tl");
const vineSvg = $(".vine");
const tlItems = $$(".tl-item");
let vine = null, vineNodes = [];

function buildVine() {
  const W = vineBox.clientWidth, H = vineBox.clientHeight;
  const narrow = window.innerWidth <= 700;
  const cx = narrow ? 28 : W / 2;
  const sc = new Scene(vineSvg, `0 0 ${W} ${H}`);
  const r = seeded(13);
  const w = vineFrom(sc, wavePoints(t => [cx, t * H], Math.max(60, Math.round(H / 8)), narrow ? 9 : 16, H / 260, 0), 0, 1, 2);

  // leaves unfurl, and now and then a tendril curls, as the vine grows
  const n = Math.floor(H / 58);
  for (let i = 1; i < n; i++) {
    const t = i / n, [x, y] = w.at(t), side = i % 2 ? 1 : -1;
    leaf(sc, r, x, y, w.angAt(t) + side * (.75 + r() * .3), (narrow ? 20 : 26) * (.85 + r() * .3), t - .01, .05, i % 4 === 2 ? "round" : "lance");
    if (i % 3 === 0) tendril(sc, x, y, w.angAt(t) - side * .9, narrow ? 26 : 34, -side, t, .05);
  }

  // an anemone blooms at each event
  vineNodes = tlItems.map(item => {
    const y = item.offsetTop + 30, at = y / H, [x] = w.at(at);
    anemone(sc, r, { cx: x, cy: y, R: narrow ? 24 : 32, start: at - .03, dur: .1, rot: r() * 6, tilt: .84 });
    return { item, at };
  });
  vine = sc;
}

function updateVine() {
  if (!vine) return;
  const rect = vineBox.getBoundingClientRect();
  const p = reduceMotion ? 1 : clamp((window.innerHeight * .62 - rect.top) / rect.height);
  vine.set(p);
  vineNodes.forEach(n => n.item.classList.toggle("in", p >= n.at - .03));
}

/* =========================================================
   Opening: seal → flap → card slides out → card becomes page
   ========================================================= */
const opening = $(".opening");
const stage = $(".stage");
const envelope = $(".envelope");
const card = $("#card");
const flap = $(".flap");
const seal = $(".seal");
const intro = $(".intro");
const hint = $(".open-hint");
const envParts = [".env-back", ".pocket", ".pocket-grain"].map(s => $(s));
const nav = $("#nav");

function updateOpening() {
  const r = opening.getBoundingClientRect();
  const q = reduceMotion ? 1 : clamp(-r.top / (r.height - window.innerHeight));

  const ew = envelope.offsetWidth, eh = envelope.offsetHeight;
  const sw = stage.clientWidth, sh = stage.clientHeight;

  hint.style.opacity = 1 - range(q, 0, .06);
  const fadeIntro = range(q, .2, .14);
  intro.style.opacity = 1 - fadeIntro;
  intro.style.transform = `translateY(${-fadeIntro * 30}px)`;

  // 1. flap lifts; the seal rides on its tip and disappears past the fold
  const f = ease(range(q, .04, .22));
  const angle = f * 180;
  const cos = Math.cos(angle * Math.PI / 180);
  seal.style.opacity = angle > 88 ? 0 : 1;
  seal.style.transform = `translate(-50%, -55%) translateY(${eh * .6 * (cos - 1)}px) scaleY(${Math.max(cos, 0)})`;
  flap.classList.toggle("behind", angle > 90);

  // 2. card slides up out of the pocket
  const rise = ease(range(q, .26, .2));
  // 3. card grows to fill the screen
  const e = ease(range(q, .48, .32));
  card.classList.toggle("front", e > 0);

  const toCenter = sh / 2 - (envelope.offsetTop + eh / 2);
  const y = lerp(eh * .04 - rise * eh * .66, toCenter, e);
  card.style.width = lerp(ew * .9, sw, e) + "px";
  card.style.height = lerp(eh * .86, sh, e) + "px";
  card.style.transform = `translate(-50%, calc(-50% + ${y}px))`;
  card.style.borderRadius = (1 - e) * 2 + "px";
  const lift = rise * (1 - e);
  card.style.boxShadow = `0 ${2 + lift * 18}px ${4 + lift * 40}px -${lift * 8}px rgba(30,22,12,${.18 + lift * .2})`;

  const drop = `translateY(${e * 40}vh)`;
  envParts.forEach(el => { el.style.opacity = 1 - e; el.style.transform = drop; });
  // (opacity < 1 flattens 3D, so only set it once the card takes over)
  flap.style.opacity = e > 0 ? 1 - e : "";
  flap.style.transform = `translateY(${e * 40}vh) rotateX(${angle}deg)`;

  // flowers ink themselves into the card's corners as it opens up
  drawings.forEach(o => { if (o.card) o.dr.set(reduceMotion ? 1 : range(q, .62, .34)); });

  nav.classList.toggle("show", q > .97 || r.bottom < window.innerHeight);
}

/* =========================================================
   Scroll loop
   ========================================================= */
const bar = $(".progress span");
const venueArt = $(".venue-art");
/* the illustration draws itself smoothly toward the scroll position */
let devTarget = 0, devNow = 0, developing = false, devLast = 0;
function develop(now) {
  // time-based easing: settles in about half a second at any frame rate
  const dt = devLast ? Math.min(.5, (now - devLast) / 1000) : .016;
  devLast = now;
  devNow += (devTarget - devNow) * (1 - Math.exp(-dt / .15));
  if (Math.abs(devTarget - devNow) < .0008) devNow = devTarget;
  venueArt.style.setProperty("--p", devNow.toFixed(4));
  developing = devNow !== devTarget;
  if (developing) requestAnimationFrame(develop); else devLast = 0;
}
const root = document.documentElement;
let ticking = false;
function onScroll() {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => {
    updateOpening();
    updateVine();
    drawings.forEach(o => {
      if (!o.card) o.dr.set(reduceMotion ? 1 : viewProgress(o.el));
    });
    // draw the mansion illustration as it scrolls into view
    if (venueArt && !reduceMotion) {
      devTarget = viewProgress(venueArt, 1, .62);
      if (!developing) { developing = true; requestAnimationFrame(develop); }
    }
    const max = root.scrollHeight - window.innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? window.scrollY / max : 0})`;
    if (!reduceMotion) root.style.setProperty("--sheen", (20 + (window.scrollY / 12) % 80).toFixed(1));
    ticking = false;
  });
}

/* =========================================================
   Pieces of stationery settle onto the page
   ========================================================= */
const io = new IntersectionObserver(entries => {
  entries.forEach(en => {
    if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
  });
}, { threshold: .15, rootMargin: "0px 0px -8% 0px" });
$$(".piece, .reveal").forEach(el => io.observe(el));

/* =========================================================
   Countdown
   ========================================================= */
const target = new Date(CONFIG.date).getTime();
const cd = { d: $("#cd-d"), h: $("#cd-h"), m: $("#cd-m"), s: $("#cd-s") };
function tick() {
  let diff = Math.max(0, target - Date.now());
  const d = Math.floor(diff / 864e5); diff -= d * 864e5;
  const h = Math.floor(diff / 36e5); diff -= h * 36e5;
  const m = Math.floor(diff / 6e4); diff -= m * 6e4;
  const s = Math.floor(diff / 1e3);
  cd.d.textContent = String(d).padStart(3, "0");
  cd.h.textContent = String(h).padStart(2, "0");
  cd.m.textContent = String(m).padStart(2, "0");
  cd.s.textContent = String(s).padStart(2, "0");
}
tick();
setInterval(tick, 1000);

/* =========================================================
   Mobile nav
   ========================================================= */
const toggle = $(".nav-toggle");
toggle.addEventListener("click", () => {
  const open = nav.classList.toggle("open");
  toggle.setAttribute("aria-expanded", open);
});
$$(".nav-links a").forEach(a => a.addEventListener("click", () => {
  nav.classList.remove("open");
  toggle.setAttribute("aria-expanded", "false");
}));

/* =========================================================
   Map links: on computers they open in a new tab; on phones and
   tablets they open directly, so the device can hand off to the
   Apple Maps or Google Maps app.
   ========================================================= */
if (window.matchMedia("(pointer: coarse)").matches) {
  $$(".map-links a, a.addr").forEach(a => a.removeAttribute("target"));
}

/* Registry and honeymoon fund always open in a new tab, so guests keep the site open.
   (An explicit window.open also covers in-app browsers that ignore target="_blank".) */
$$(".registry-links a").forEach(a => a.addEventListener("click", e => {
  const w = window.open(a.href, "_blank");
  if (w) { w.opener = null; e.preventDefault(); }   // if a popup blocker stops it, the normal link still works
}));

const esc = s => String(s).replace(/[<>&"]/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]));

/* =========================================================
   RSVP — replies go to your Google Sheet (CONFIG.replyUrl),
   which also emails you a summary of each one.
   ========================================================= */
const rsvp = $("#rsvpForm");
const guestSelect = $("#guestName");
const partyBox = $("#party");
const partyList = partyBox.querySelector(".party-list");
const inkTick = document.querySelector(".boxes i").innerHTML;   // reuse the fountain-pen checkmark
let household = null;                                          // set once the guest is let in

/* Fill the RSVP card with just this guest's household. */
function setupRsvp(guest) {
  household = guest.household || null;
  const card = $(".reply-card");
  if (!household) {
    // Cole or GeAn: the couple sees a note instead of a form
    rsvp.hidden = true;
    card.querySelector(".rsvp-couple")?.removeAttribute("hidden");
    return;
  }
  while (guestSelect.options.length > 1) guestSelect.remove(1);
  household.main.forEach(n => guestSelect.add(new Option(n, n)));
  // pre-select the guest themselves if they reply for the household, otherwise the first adult
  guestSelect.value = household.main.includes(guest.name) ? guest.name : household.main[0];
  showParty();
}
function showParty() {
  const me = guestSelect.value;
  const party = household && me ? household.members.filter(n => n !== me) : [];
  const declining = document.querySelector('input[name="attending"][value="no"]').checked;
  partyList.innerHTML = "";
  party.forEach(n => {
    const label = document.createElement("label");
    const box = Object.assign(document.createElement("input"), { type: "checkbox", name: "party", value: n });
    const tick = document.createElement("i");
    tick.innerHTML = inkTick;
    label.append(box, tick, " " + n);
    partyList.append(label);
  });
  partyBox.hidden = !party.length || declining;
}
guestSelect.addEventListener("change", showParty);
document.querySelectorAll('input[name="attending"]').forEach(r => r.addEventListener("change", () => {
  const keep = [...partyList.querySelectorAll("input:checked")].map(i => i.value);
  showParty();
  partyList.querySelectorAll("input").forEach(i => (i.checked = keep.includes(i.value)));
}));
/* Sends a reply to the Google Sheet. Uses a "simple" request (no-cors, plain text)
   so browsers don't need a pre-flight; it resolves once the reply has been sent. */
async function sendReply(payload) {
  if (!CONFIG.replyUrl) {
    console.warn("CONFIG.replyUrl is not set yet, so this reply was not sent anywhere.", payload);
    return true;
  }
  await fetch(CONFIG.replyUrl, {
    method: "POST", mode: "no-cors",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(payload),
  });
  return true;
}

rsvp.addEventListener("submit", async e => {
  e.preventDefault();
  const msg = rsvp.querySelector(".form-msg");
  const btn = rsvp.querySelector("button[type=submit]");
  if (!rsvp.checkValidity()) {
    msg.textContent = "Please choose your name, add your email, and say whether you’ll attend.";
    return;
  }
  const fd = new FormData(rsvp);
  const d = Object.fromEntries(fd);
  const payload = {
    type: "rsvp", name: d.name, email: d.email.trim(), attending: d.attending,
    party: d.attending === "yes" ? fd.getAll("party") : [], note: (d.note || "").trim(), website: d.website || "",
  };
  btn.disabled = true; btn.textContent = "Sending…"; msg.textContent = "";
  try {
    await sendReply(payload);
  } catch (err) {
    btn.disabled = false; btn.textContent = "Send reply";
    msg.textContent = "Sorry — your reply didn’t go through. Please check your connection and try again.";
    return;
  }
  const first = d.name.trim().split(/\s|&/)[0];
  rsvp.innerHTML = `
    <div class="rsvp-done">
      <p class="thanks">Thank you, ${esc(first)}</p>
      <p>${d.attending === "yes"
        ? "We can’t wait to celebrate with you at the Van Dusen Mansion."
        : "You’ll be missed. Thank you for letting us know."}</p>
    </div>`;
});

/* =========================================================
   Song requests — sent to the same Google Sheet (and emailed);
   the guest also sees their own requests listed here.
   ========================================================= */
const songForm = $("#songForm");
const songList = $(".song-list");
const SONG_KEY = "cg-song-requests";
let songs = [];
try { songs = JSON.parse(localStorage.getItem(SONG_KEY)) || []; } catch (_) {}
function renderSongs() {
  songList.innerHTML = songs.map(s =>
    `<li><span><span class="t">${esc(s.title)}</span> <span class="a">— ${esc(s.artist)}</span></span><span class="by">${esc(s.from || "")}</span></li>`
  ).join("");
}
songForm.addEventListener("submit", async e => {
  e.preventDefault();
  if (!songForm.checkValidity()) { songForm.reportValidity(); return; }
  const d = Object.fromEntries(new FormData(songForm));
  const btn = songForm.querySelector("button[type=submit]");
  const song = { title: d.title.trim(), artist: d.artist.trim(), from: d.from.trim() };
  btn.disabled = true; btn.textContent = "Adding…";
  try {
    await sendReply({ type: "song", ...song, website: d.website || "" });
  } catch (err) {
    btn.disabled = false; btn.textContent = "Add to playlist";
    alert("Sorry — your song request didn’t go through. Please check your connection and try again.");
    return;
  }
  btn.disabled = false; btn.textContent = "Add to playlist";
  songs.push(song);
  try { localStorage.setItem(SONG_KEY, JSON.stringify(songs)); } catch (_) {}
  renderSongs();
  songForm.reset();
});
renderSongs();

/* =========================================================
   Welcome gate — the site opens only for invited guests.
   The typed name is checked privately by the Google script against
   the "Guests" tab; Cole and GeAn always get in. A device remembers
   the guest so they only enter their name once.
   ========================================================= */
const GUEST_KEY = "cg-guest";
const gate = $("#gate");
const gateForm = $("#gateForm");
const normName = s => String(s).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
  .replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

function letIn(guest, remember) {
  if (remember) { try { localStorage.setItem(GUEST_KEY, JSON.stringify(guest)); } catch (_) {} }
  setupRsvp(guest);
  const who = $(".signed-in");
  if (who) { who.querySelector("b").textContent = guest.name; who.hidden = false; }
  document.body.classList.remove("locked");
  gate.classList.add("leaving");
  setTimeout(() => gate.remove(), 900);
  window.scrollTo(0, 0);
  onResize();                                  // measure the page now that it is visible
}

gateForm.addEventListener("submit", async e => {
  e.preventDefault();
  const typed = gateForm.guest.value;
  const msg = gateForm.querySelector(".gate-msg");
  const btn = gateForm.querySelector("button");
  const n = normName(typed);
  if (!n) { msg.textContent = "Please enter your first and last name."; return; }
  if (CONFIG.couple.some(c => normName(c) === n)) {
    letIn({ name: CONFIG.couple.find(c => normName(c) === n), couple: true }, true);
    return;
  }
  if (!n.includes(" ")) { msg.textContent = "Please enter both your first and last name — for example, “Jane Smith.”"; return; }
  btn.disabled = true; btn.textContent = "Checking…"; msg.textContent = "";
  try {
    const res = await fetch(CONFIG.replyUrl + "?name=" + encodeURIComponent(typed.trim()));
    const data = await res.json();
    if (data.ok) { letIn({ name: data.name, household: data.household }, true); return; }
    msg.textContent = "We couldn’t find that name. Please enter your first and last name as they appear on your invitation.";
  } catch (err) {
    msg.textContent = "Sorry — we couldn’t check your name just now. Please check your connection and try again.";
  }
  btn.disabled = false; btn.textContent = "Enter";
});

// "Not you?" — forget this device's guest and show the welcome card again
$(".signed-in a")?.addEventListener("click", e => {
  e.preventDefault();
  try { localStorage.removeItem(GUEST_KEY); } catch (_) {}
  location.reload();
});

/* =========================================================
   Init
   ========================================================= */
if (reduceMotion) opening.style.height = "100vh";
function onResize() {
  buildVine();
  onScroll();
}
window.addEventListener("scroll", onScroll, { passive: true });
window.addEventListener("resize", onResize);
// fonts change layout, so measure the timeline after they load
(document.fonts ? document.fonts.ready : Promise.resolve()).then(onResize);

// a returning guest on this device goes straight in
try {
  const saved = JSON.parse(localStorage.getItem(GUEST_KEY));
  if (saved && saved.name) letIn(saved, false);
  else gateForm.guest.focus();
} catch (_) { gateForm.guest.focus(); }
onResize();
