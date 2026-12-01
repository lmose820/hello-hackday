// The Bank: a rough, explorable 3D hall for the "Point of panic" case study.
// Rough prototype: simple shapes and placeholder colours until the design step.
//
// Accessibility: the canvas is decorative (aria-hidden). Everything on the walls
// is also in the exhibit list and info card below the world, and in the text version.

import * as THREE from 'three';
import { caseStudy, exhibits, comingSoon } from './bank-content.js';

const root = document.querySelector('[data-world]');
const base = root.dataset.base.endsWith('/') ? root.dataset.base : `${root.dataset.base}/`;
const caseUrl = `${base}${caseStudy.path}`;
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const COLORS = {
  ink: '#1d1b26',
  muted: '#4f4a5c',
  paper: '#fffaf5',
  accent: '#b23a26',
  sea: '#1f5c7a',
};

// Hall size in metres: x from -HALL.x to HALL.x, z from -HALL.z to HALL.z.
const HALL = { x: 9, z: 14, height: 6 };
const EYE = 1.6;
const START = { x: 0, z: 12.6, yaw: 0 };

if (webglAvailable()) {
  start();
} else {
  root.querySelector('[data-fallback]').hidden = false;
  root.querySelector('[data-viewport]').hidden = true;
  root.querySelector('#world-help').hidden = true;
}

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

function start() {
  const viewport = root.querySelector('[data-viewport]');
  const infoEl = root.querySelector('[data-info]');
  const listEl = root.querySelector('[data-exhibits]');

  // ---------- Renderer, scene, camera ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.domElement.setAttribute('aria-hidden', 'true');
  viewport.appendChild(renderer.domElement);
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const scene = new THREE.Scene();
  scene.background = skyTexture();
  scene.fog = new THREE.Fog(0xf3c9a8, 22, 48);

  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 100);
  camera.rotation.order = 'YXZ';

  scene.add(new THREE.HemisphereLight(0xfff4e8, 0xb89a8a, 2.4));
  const sun = new THREE.DirectionalLight(0xffd2a6, 1.4);
  sun.position.set(6, 12, 10);
  scene.add(sun);

  // ---------- The hall ----------
  const stone = new THREE.MeshStandardMaterial({ color: 0xe9dccb, roughness: 0.9 });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xf4e6d6, roughness: 1 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x7a4b5c, roughness: 0.8 });
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x2f7a99, roughness: 0.4, metalness: 0.1 });

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALL.x * 2, HALL.z * 2), stone);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  // A strip of "water" down the middle: placeholder for the wave motif.
  const runner = new THREE.Mesh(new THREE.PlaneGeometry(2.4, HALL.z * 2 - 4), waterMat);
  runner.rotation.x = -Math.PI / 2;
  runner.position.y = 0.01;
  scene.add(runner);

  const box = (w, h, d, x, y, z, mat = wallMat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  };
  const H = HALL.height;
  box(0.3, H, HALL.z * 2, -HALL.x, H / 2, 0); // left wall
  box(0.3, H, HALL.z * 2, HALL.x, H / 2, 0); // right wall
  box(HALL.x * 2, H, 0.3, 0, H / 2, -HALL.z); // back wall
  box(HALL.x - 2, H, 0.3, -(HALL.x + 2) / 2, H / 2, HALL.z); // front wall, left of door
  box(HALL.x - 2, H, 0.3, (HALL.x + 2) / 2, H / 2, HALL.z); // front wall, right of door
  box(4, H - 3.4, 0.3, 0, 3.4 + (H - 3.4) / 2, HALL.z); // above the door
  box(HALL.x * 2, 0.3, 0.4, 0, H, -HALL.z + 0.2, trimMat); // cornice
  box(0.4, 0.3, HALL.z * 2, -HALL.x + 0.2, H, 0, trimMat);
  box(0.4, 0.3, HALL.z * 2, HALL.x - 0.2, H, 0, trimMat);

  // Columns (also obstacles).
  const obstacles = [];
  const columnGeo = new THREE.CylinderGeometry(0.4, 0.45, H, 20);
  for (const [x, z] of [[-4, 11], [4, 11], [-4, -11], [4, -11]]) {
    const c = new THREE.Mesh(columnGeo, wallMat);
    c.position.set(x, H / 2, z);
    scene.add(c);
    obstacles.push({ minX: x - 0.45, maxX: x + 0.45, minZ: z - 0.45, maxZ: z + 0.45 });
  }

  // Welcome sign hanging above the entrance end of the hall.
  const sign = textPanel(
    { kicker: 'Welcome to', title: 'The Bank', body: 'An invented bank holding case studies by Lara Moseley. Walk in, or choose an exhibit below.' },
    5,
    1.8,
  );
  sign.position.set(0, 3.3, 8.5);
  scene.add(sign);

  // ---------- Exhibits ----------
  const N = exhibits.length;
  const placed = exhibits.map((ex, i) => {
    const w = ex.large ? 4.6 : 3.2;
    const h = ex.large ? 2.9 : 2.4;
    const mesh = textPanel(
      {
        kicker: `${caseStudy.title} · ${i + 1} of ${N}`,
        title: ex.title,
        body: ex.body,
        stats: ex.stats,
      },
      w,
      h,
    );

    let view;
    if (ex.side === 'left') {
      mesh.position.set(-HALL.x + 0.25, 2.2, ex.at);
      mesh.rotation.y = Math.PI / 2;
      view = { x: -HALL.x + 3.1, z: ex.at, yaw: Math.PI / 2 };
    } else if (ex.side === 'right') {
      mesh.position.set(HALL.x - 0.25, 2.2, ex.at);
      mesh.rotation.y = -Math.PI / 2;
      view = { x: HALL.x - 3.1, z: ex.at, yaw: -Math.PI / 2 };
    } else {
      mesh.position.set(ex.at, 2.5, -HALL.z + 0.25);
      view = { x: ex.at, z: -HALL.z + 4.2, yaw: 0 };
    }
    scene.add(mesh);

    // A marker on the floor showing where to stand.
    const marker = new THREE.Mesh(
      new THREE.RingGeometry(0.35, 0.5, 32),
      new THREE.MeshBasicMaterial({ color: COLORS.accent }),
    );
    marker.rotation.x = -Math.PI / 2;
    marker.position.set(view.x, 0.02, view.z);
    scene.add(marker);

    return { ...ex, number: i + 1, view, marker };
  });

  // Locked vault doors for future case studies.
  for (const door of comingSoon) {
    const vault = textPanel({ kicker: door.label, title: 'Coming soon', body: 'This vault is still locked.' }, 2.6, 3.2, {
      background: '#5a4a57',
      ink: '#fffaf5',
      muted: '#f1e3ea',
      accent: '#f7b267',
    });
    vault.position.set(door.at, 1.75, -HALL.z + 0.25);
    scene.add(vault);
  }

  // ---------- Exhibit list and info card (the accessible layer) ----------
  const buttons = new Map();
  for (const ex of placed) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = `${ex.number}. ${ex.title}`;
    btn.addEventListener('click', () => goTo(ex));
    li.appendChild(btn);
    listEl.appendChild(li);
    buttons.set(ex.id, btn);
  }

  let active = undefined;
  function setActive(ex) {
    if (ex === active) return;
    active = ex;
    for (const [id, btn] of buttons) {
      if (ex && id === ex.id) btn.setAttribute('aria-current', 'true');
      else btn.removeAttribute('aria-current');
    }
    for (const p of placed) p.marker.material.color.set(p === ex ? COLORS.sea : COLORS.accent);
    renderInfo(ex);
  }

  function renderInfo(ex) {
    infoEl.replaceChildren();
    const kicker = el('p', 'eyebrow');
    const title = el('h2');
    if (!ex) {
      kicker.textContent = 'The Bank';
      title.textContent = caseStudy.title;
      const p = el('p');
      p.textContent = 'Walk up to an exhibit on the walls to read it here, or choose one from the list.';
      infoEl.append(kicker, title, p);
      return;
    }
    kicker.textContent = `Exhibit ${ex.number} of ${N}`;
    title.textContent = ex.title;
    infoEl.append(kicker, title);
    if (ex.stats) {
      const ul = el('ul');
      for (const s of ex.stats) {
        const li = el('li');
        const strong = el('strong');
        strong.textContent = s.value;
        li.append(strong, ` ${s.label}`);
        ul.appendChild(li);
      }
      infoEl.appendChild(ul);
    } else {
      const p = el('p');
      p.textContent = ex.body;
      infoEl.appendChild(p);
    }
    const more = el('p');
    const a = el('a');
    a.href = `${caseUrl}#${ex.anchor}`;
    a.textContent = 'Read this part in the text version';
    more.appendChild(a);
    infoEl.appendChild(more);
  }
  renderInfo(undefined);

  // ---------- Movement ----------
  const state = { x: START.x, z: START.z, yaw: START.yaw, pitch: 0 };
  let glide = null;

  function goTo(ex) {
    const to = { x: ex.view.x, z: ex.view.z, yaw: ex.view.yaw, pitch: 0 };
    setActive(ex);
    if (reduceMotion.matches) {
      Object.assign(state, to);
      glide = null;
      return;
    }
    // Turn the shortest way round.
    let dYaw = to.yaw - state.yaw;
    dYaw = Math.atan2(Math.sin(dYaw), Math.cos(dYaw));
    glide = { from: { ...state }, to: { ...to, yaw: state.yaw + dYaw }, t: 0, duration: 1.2 };
  }

  const keys = new Set();
  const KEYMAP = {
    ArrowUp: 'forward', KeyW: 'forward',
    ArrowDown: 'back', KeyS: 'back',
    ArrowLeft: 'turnLeft', ArrowRight: 'turnRight',
    KeyA: 'left', KeyD: 'right',
  };
  viewport.addEventListener('keydown', (e) => {
    const action = KEYMAP[e.code];
    if (!action || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    keys.add(action);
    glide = null;
  });
  viewport.addEventListener('keyup', (e) => keys.delete(KEYMAP[e.code]));
  viewport.addEventListener('blur', () => keys.clear());

  // Drag (mouse, pen or touch) to look around.
  let drag = null;
  viewport.addEventListener('pointerdown', (e) => {
    viewport.focus({ preventScroll: true });
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
    viewport.setPointerCapture(e.pointerId);
  });
  viewport.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    // A mouse with no button held isn't dragging (guards against a missed release).
    if (e.pointerType === 'mouse' && !(e.buttons & 1)) {
      drag = null;
      return;
    }
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    drag.x = e.clientX;
    drag.y = e.clientY;
    state.yaw += dx * 0.005;
    state.pitch = clamp(state.pitch + dy * 0.004, -0.6, 0.6);
    glide = null;
  });
  const endDrag = (e) => {
    if (drag && e.pointerId === drag.id) drag = null;
  };
  viewport.addEventListener('pointerup', endDrag);
  viewport.addEventListener('pointercancel', endDrag);
  viewport.addEventListener('lostpointercapture', endDrag);

  const RADIUS = 0.35;
  function blocked(x, z) {
    if (Math.abs(x) > HALL.x - 0.5 || Math.abs(z) > HALL.z - 0.5) return true;
    return obstacles.some(
      (o) => x > o.minX - RADIUS && x < o.maxX + RADIUS && z > o.minZ - RADIUS && z < o.maxZ + RADIUS,
    );
  }

  function update(dt) {
    if (glide) {
      glide.t = Math.min(1, glide.t + dt / glide.duration);
      const k = easeInOut(glide.t);
      for (const key of ['x', 'z', 'yaw', 'pitch']) {
        state[key] = glide.from[key] + (glide.to[key] - glide.from[key]) * k;
      }
      if (glide.t === 1) glide = null;
      return;
    }

    const turn = 1.9 * dt;
    if (keys.has('turnLeft')) state.yaw += turn;
    if (keys.has('turnRight')) state.yaw -= turn;

    const f = (keys.has('forward') ? 1 : 0) - (keys.has('back') ? 1 : 0);
    const s = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
    if (f || s) {
      const speed = 3.2 * dt;
      const sin = Math.sin(state.yaw);
      const cos = Math.cos(state.yaw);
      const nx = state.x + (-sin * f + cos * s) * speed;
      const nz = state.z + (-cos * f - sin * s) * speed;
      if (!blocked(nx, state.z)) state.x = nx;
      if (!blocked(state.x, nz)) state.z = nz;
    }

    // The nearest exhibit within reach becomes the active one.
    let nearest;
    let best = 3;
    for (const ex of placed) {
      const d = Math.hypot(ex.view.x - state.x, ex.view.z - state.z);
      if (d < best) {
        best = d;
        nearest = ex;
      }
    }
    setActive(nearest);
  }

  // ---------- Resize and render loop ----------
  function resize() {
    const { clientWidth: w, clientHeight: h } = viewport;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(viewport);
  resize();

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    update(dt);
    camera.position.set(state.x, EYE, state.z);
    camera.rotation.set(state.pitch, state.yaw, 0);
    renderer.render(scene, camera);
  });

  // ---------- Helpers that need the renderer ----------
  function textPanel(content, w, h, palette = {}) {
    const colors = { ...COLORS, background: COLORS.paper, ...palette };
    const W = 1024;
    const Hpx = Math.round((W * h) / w);
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = Hpx;
    const ctx = canvas.getContext('2d');
    const font = (weight, size) => `${weight} ${size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
    const pad = 64;
    const maxW = W - pad * 2;

    ctx.fillStyle = colors.background;
    ctx.fillRect(0, 0, W, Hpx);
    const band = ctx.createLinearGradient(0, 0, W, 0);
    band.addColorStop(0, '#f7b267');
    band.addColorStop(0.45, '#f4845f');
    band.addColorStop(1, '#c0587e');
    ctx.fillStyle = band;
    ctx.fillRect(0, 0, W, 16);

    let y = pad + 36;
    ctx.textBaseline = 'alphabetic';
    if (content.kicker) {
      ctx.fillStyle = colors.accent;
      ctx.font = font(600, 30);
      ctx.fillText(content.kicker.toUpperCase(), pad, y);
      y += 30;
    }

    ctx.fillStyle = colors.ink;
    const titleSize = content.title.length > 24 ? 56 : 68;
    ctx.font = font(700, titleSize);
    for (const line of wrap(ctx, content.title, maxW)) {
      y += titleSize * 1.15;
      ctx.fillText(line, pad, y);
    }
    y += 24;

    if (content.stats) {
      const cols = 2;
      const colW = maxW / cols;
      const rowH = (Hpx - y - pad / 2) / Math.ceil(content.stats.length / cols);
      content.stats.forEach((s, i) => {
        const cx = pad + (i % cols) * colW;
        const cy = y + Math.floor(i / cols) * rowH;
        ctx.fillStyle = colors.sea;
        ctx.font = font(700, 64);
        ctx.fillText(s.value, cx, cy + 64);
        ctx.fillStyle = colors.muted;
        ctx.font = font(400, 30);
        wrap(ctx, s.label, colW - 32).forEach((line, j) => ctx.fillText(line, cx, cy + 104 + j * 36));
      });
    } else if (content.body) {
      // Shrink the body text until it fits the panel.
      let size = 40;
      let lines;
      const room = Hpx - y - pad / 2;
      do {
        ctx.font = font(400, size);
        lines = wrap(ctx, content.body, maxW);
        if (lines.length * size * 1.4 <= room) break;
        size -= 2;
      } while (size > 22);
      ctx.fillStyle = colors.muted;
      lines.forEach((line, i) => ctx.fillText(line, pad, y + size + i * size * 1.4));
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = maxAniso;

    const group = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, h + 0.16, 0.08), trimMat);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texture }));
    face.position.z = 0.045;
    group.add(frame, face);
    return group;
  }
}

function skyTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#5b4a8a');
  g.addColorStop(0.45, '#c0587e');
  g.addColorStop(0.75, '#f4845f');
  g.addColorStop(1, '#f7b267');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 2, 512);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function wrap(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function el(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
}
