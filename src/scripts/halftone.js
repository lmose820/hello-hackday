// Dot-matrix artwork for the static site: the hero's waves and the work cards'
// pictures (the Bank, a doughnut, billboards), drawn as glowing dots.
// Purely decorative: every canvas is aria-hidden. The hero moves slowly unless
// the visitor prefers reduced motion; it pauses when scrolled out of view.

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const RAMP = ['#2c5f8a', '#4f7896', '#6f8797', '#9fb3c1', '#dfe6ea', '#f7f5f0'];
const YELLOW = '#f2c94c';
const PEACH = '#f2b8a0';

const hash = (i, j) => {
  const h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return h - Math.floor(h);
};
const smooth = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
// 1 inside a box, 0 outside, with soft edges.
const inBox = (X, Y, x0, x1, y0, y1, soft = 0.012) =>
  smooth(x0 - soft, x0 + soft, X) * (1 - smooth(x1 - soft, x1 + soft, X)) * smooth(y0 - soft, y0 + soft, Y) * (1 - smooth(y1 - soft, y1 + soft, Y));

// Each shape sets out.b (brightness 0–1) and optionally out.accent (a colour).
// x runs 0..aspect across, y runs 0..1 down; X/Y are a centred unit square.
const SHAPES = {
  // A sun setting over a dotted wave: the PRD's sunset-and-water mood.
  waves(x, y, t, i, j, out, aspect) {
    const cx = aspect / 2;
    const surface = 0.66 + 0.06 * Math.sin(x * 1.8 + t * 0.4) + 0.03 * Math.sin(x * 4.3 - t * 0.55);
    const depth = y - surface;
    let b = 0;
    out.accent = null;
    if (depth > -0.03) {
      const crest = Math.exp(-((depth / 0.022) ** 2));
      const swell = depth > 0 ? Math.exp(-depth * 3) * (0.42 + 0.28 * Math.sin(depth * 40 - x * 2.5 + t * 0.8)) : 0;
      b = Math.max(crest, swell);
      if (crest > 0.6 && hash(i, j) > 0.9) out.accent = PEACH;
    } else {
      // The sun, low behind the water, glowing yellow into peach.
      const r = Math.hypot(x - cx, y - 0.64);
      const sun = 1 - smooth(0.33, 0.36, r);
      if (sun > 0.05) {
        b = sun * (0.55 + 0.35 * smooth(0.36, 0, r));
        out.accent = y < 0.48 ? YELLOW : PEACH;
      }
    }
    out.b = b * smooth(0, 0.35, x) * smooth(0, 0.35, aspect - x);
  },

  bank(x, y, t, i, j, out, aspect) {
    const X = x - aspect / 2 + 0.5;
    const Y = y;
    const roof = Y > 0.16 && Y < 0.32 && Math.abs(X - 0.5) < ((Y - 0.16) / 0.16) * 0.34 ? 1 : 0;
    let b = Math.max(
      roof,
      inBox(X, Y, 0.15, 0.85, 0.32, 0.39),
      inBox(X, Y, 0.13, 0.87, 0.77, 0.81),
      inBox(X, Y, 0.09, 0.91, 0.81, 0.86),
    );
    for (const cx of [0.24, 0.4, 0.6, 0.76]) b = Math.max(b, inBox(X, Y, cx - 0.032, cx + 0.032, 0.41, 0.76));
    const door = inBox(X, Y, 0.46, 0.54, 0.52, 0.76);
    out.b = Math.max(b * (0.7 + 0.3 * (1 - Y)), door, 0.06);
    out.accent = door > 0.5 ? YELLOW : null;
  },

  doughnut(x, y, t, i, j, out, aspect) {
    const X = x - aspect / 2 + 0.5;
    const r = Math.hypot(X - 0.5, y - 0.5);
    const ring = 1 - smooth(0.1, 0.14, Math.abs(r - 0.27));
    const icing = ring > 0.5 && r > 0.22 && r < 0.36 && Math.sin(Math.atan2(y - 0.5, X - 0.5) * 7) * 0.02 + r < 0.35;
    out.b = Math.max(ring * 0.85, 0.06);
    out.accent = icing ? (hash(i, j) > 0.86 ? (hash(j, i) > 0.5 ? YELLOW : '#9fb3c1') : PEACH) : null;
  },

  billboards(x, y, t, i, j, out, aspect) {
    const X = x - aspect / 2 + 0.5;
    const boards = [
      [0.02, 0.36, 0.3, 0.52, 0.62, '#2c5f8a'],
      [0.34, 0.66, 0.14, 0.36, 0.78, YELLOW],
      [0.7, 1.0, 0.24, 0.44, 0.68, PEACH],
    ];
    let b = 0.06;
    out.accent = null;
    for (const [x0, x1, y0, y1, poleEnd, colour] of boards) {
      const board = inBox(X, y, x0, x1, y0, y1);
      const pole = inBox(X, y, (x0 + x1) / 2 - 0.012, (x0 + x1) / 2 + 0.012, y1, poleEnd + 0.2);
      if (board > 0.5) {
        const line = Math.sin(((y - y0) / (y1 - y0)) * Math.PI * 7) > 0.2 && X > x0 + 0.04 && X < x1 - 0.04;
        b = line ? 1 : 0.7;
        out.accent = line ? colour : null;
      }
      b = Math.max(b, pole * 0.6);
    }
    out.b = b;
  },
};

function setup(canvas) {
  const shape = SHAPES[canvas.dataset.halftone];
  if (!shape) return;
  const ctx = canvas.getContext('2d');
  const animated = canvas.hasAttribute('data-animate');
  const gap = Number(canvas.dataset.gap || 8);
  const out = { b: 0, accent: null };
  let visible = true;
  let start = performance.now();

  function draw(t) {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const aspect = w / h;
    const bins = new Map();
    const cols = Math.ceil(w / gap);
    const rows = Math.ceil(h / gap);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const cx = (i + 0.5) * gap;
        const cy = (j + 0.5) * gap;
        shape(cx / h, cy / h, t, i, j, out, aspect);
        if (out.b < 0.04) continue;
        const colour = out.accent || RAMP[Math.min(RAMP.length - 1, Math.floor(out.b * RAMP.length))];
        let list = bins.get(colour);
        if (!list) bins.set(colour, (list = []));
        list.push(cx, cy, Math.sqrt(out.b) * gap * 0.46);
      }
    }
    for (const [colour, list] of bins) {
      ctx.fillStyle = colour;
      ctx.beginPath();
      for (let k = 0; k < list.length; k += 3) {
        ctx.moveTo(list[k] + list[k + 2], list[k + 1]);
        ctx.arc(list[k], list[k + 1], list[k + 2], 0, Math.PI * 2);
      }
      ctx.fill();
    }
  }

  let last = 0;
  function frame(now) {
    if (!visible || reduceMotion.matches) return;
    if (now - last > 33) {
      last = now;
      draw((now - start) / 1000);
    }
    requestAnimationFrame(frame);
  }
  function play() {
    if (animated && visible && !reduceMotion.matches) requestAnimationFrame(frame);
    else draw(0);
  }

  new ResizeObserver(() => draw((performance.now() - start) / 1000)).observe(canvas);
  if (animated) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) play();
    }).observe(canvas);
    reduceMotion.addEventListener('change', play);
  }
  play();
}

document.querySelectorAll('canvas[data-halftone]').forEach(setup);
