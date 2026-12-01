// The neighbourhood: a dreamlike, painterly 3D street with the Bank on it.
// You drift as a ghostly figure among other ghosts. Step into the Bank, visit
// Cashier 2, and you're handed seven bank notes telling the "Point of panic"
// case study, shown in close-up.
//
// How it looks: the scene is drawn normally, then passed through an "oil paint"
// filter (a Kuwahara filter) with a slow wet-paint shimmer. The same final pass
// does the swirl between places and the ripples where you tap.
//
// Accessibility: the canvas is decorative (aria-hidden). The header has a
// "Skip to the money" button, every note's text is in the page, the text
// version is always one link away, and reduced-motion turns off the swirl,
// ripples, trails, floating and shimmer.

import * as THREE from 'three';
import { caseStudy, notes } from './bank-content.js';

const root = document.querySelector('[data-world]');
const base = root.dataset.base.endsWith('/') ? root.dataset.base : `${root.dataset.base}/`;
const caseUrl = `${base}${caseStudy.path}`;
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const $ = (selector) => root.querySelector(selector);

const COLORS = {
  ink: '#1d1b26',
  muted: '#4f4a5c',
  white: '#f7f5f0',
  mist: '#dfe6ea',
  greyBlue: '#9fb3c1',
  deepBlue: '#2c5f8a',
  yellow: '#f2c94c',
  peach: '#f2b8a0',
};
const SPEED = 3.6; // metres per second
const RADIUS = 0.3; // how wide the player is, for bumping into things
const NOTE_W = 1.9;
const NOTE_H = 1.0;
const FOV = 50;
let maxAniso = 1;
const materials = new Map(); // shared materials, one per colour
const ghostTime = { value: 0 }; // shared clock for the ghosts' shimmer

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

function start() {
  const viewport = $('[data-viewport]');
  const toast = $('[data-status]');
  const guideBtn = $('[data-guide]');
  const skipBtn = $('[data-skip]');
  const noteUi = $('[data-note-ui]');
  const prevBtn = $('[data-prev]');
  const nextBtn = $('[data-next]');
  const countEl = $('[data-count]');
  const textToggle = $('[data-text-toggle]');
  const textEl = $('[data-text]');
  const textLink = $('[data-text-link]');
  const closeBtn = $('[data-close]');

  // ---------- Renderer, paint filter and camera ----------
  const renderer = new THREE.WebGLRenderer({ antialias: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  viewport.appendChild(renderer.domElement);
  maxAniso = renderer.capabilities.getMaxAnisotropy();

  const post = makePaintFilter(renderer);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 200);
  const lookAt = new THREE.Vector3();

  // ---------- Places ----------
  const street = buildStreet();
  const bank = buildBank();
  const money = buildMoney();

  // ---------- The player: a warm, glowing ghost with a fading trail ----------
  const player = makeGhost({ color: '#e3a21a', opacity: 1 });
  const trail = makeTrail('#f2b632');
  const pointMaterials = [trail.material, street.specks.material, bank.specks.material];

  const me = { x: 0, z: 0, vx: 0, vz: 0, target: null, spawnTimer: 0 };
  let world = null;
  let mode = 'walk'; // 'walk' or 'notes'
  let busy = false; // true during a swirl, so triggers don't fire twice

  function enter(place, spawn) {
    if (world) world.scene.remove(player.group, trail.points);
    world = place;
    world.scene.add(player.group, trail.points);
    me.x = spawn.x;
    me.z = spawn.z;
    me.vx = 0;
    me.vz = 0;
    me.target = null;
    keys.clear();
    trail.clear();
    for (const t of world.triggers) t.inside = Math.hypot(t.x - me.x, t.z - me.z) < t.r;
    moveCamera(0, true);
    updateGuide();
  }

  // ---------- Messages (visible, and read by screen readers) ----------
  let toastTimer;
  function say(message) {
    clearTimeout(toastTimer);
    toast.textContent = '';
    setTimeout(() => {
      toast.textContent = message;
    }, 30); // a short pause so repeated messages are announced
    toastTimer = setTimeout(() => {
      toast.textContent = '';
    }, 6000);
  }

  // ---------- The swirl between places (like water down a drain) ----------
  const swirl = { phase: null, t: 0, then: null };
  function transition(then) {
    busy = true;
    if (reduceMotion.matches) {
      then();
      busy = false;
      return;
    }
    Object.assign(swirl, { phase: 'in', t: 0, then });
  }
  function updateSwirl(dt) {
    if (swirl.phase === 'in') {
      swirl.t = Math.min(1, swirl.t + dt / 0.9);
      if (swirl.t === 1) {
        swirl.then();
        swirl.phase = 'out';
      }
    } else if (swirl.phase === 'out') {
      swirl.t = Math.max(0, swirl.t - dt / 0.9);
      if (swirl.t === 0) {
        swirl.phase = null;
        busy = false;
      }
    }
    post.uniforms.uSwirl.value = easeInOut(swirl.t);
  }

  // ---------- Moving between places ----------
  function goInside() {
    transition(() => {
      enter(bank, bank.spawn);
      say("You're inside the Bank. Cashier 2 is free.");
    });
  }

  function goOutside() {
    transition(() => {
      enter(street, { x: 0, z: 3.4 });
      say("You're back on the street.");
    });
  }

  function receiveMoney() {
    if (mode === 'notes') return;
    me.target = null;
    keys.clear();
    say('The cashier hands you seven notes.');
    transition(openNotes);
  }

  function skipToMoney() {
    if (mode === 'notes') return;
    if (world !== bank) enter(bank, { x: 0, z: -2.6 });
    receiveMoney();
  }

  // ---------- Guide button: the next step, for anyone who'd rather not steer ----------
  function updateGuide() {
    if (mode === 'notes') return;
    guideBtn.textContent = world === street ? 'Go to the Bank' : 'Go to Cashier 2';
  }
  guideBtn.addEventListener('click', () => {
    if (world === street) walkTo(street.door.x, street.door.z);
    else walkTo(bank.cashier.x, bank.cashier.z);
  });
  skipBtn.addEventListener('click', skipToMoney);

  // ---------- Keyboard ----------
  const keys = new Set();
  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
  };
  const isControl = (el) => el instanceof Element && el.closest('a, button, input, textarea, select, [contenteditable]');

  window.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (mode === 'notes') {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeNotes();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        turnNote(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        turnNote(-1);
      }
      return;
    }
    if (isControl(e.target)) return;
    const action = KEYMAP[e.code];
    if (!action) return;
    e.preventDefault();
    keys.add(action);
    me.target = null;
  });
  window.addEventListener('keyup', (e) => keys.delete(KEYMAP[e.code]));
  window.addEventListener('blur', () => keys.clear());

  // ---------- Click or tap to drift; swipe between notes ----------
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitPoint = new THREE.Vector3();
  let press = null;

  viewport.addEventListener('pointerdown', (e) => {
    press = { x: e.clientX, y: e.clientY };
  });
  viewport.addEventListener('pointerup', (e) => {
    if (!press) return;
    const dx = e.clientX - press.x;
    const dy = e.clientY - press.y;
    press = null;
    if (mode === 'notes') {
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) turnNote(dx < 0 ? 1 : -1);
      return;
    }
    if (Math.hypot(dx, dy) < 10) tap(e.clientX, e.clientY);
  });
  viewport.addEventListener('pointercancel', () => {
    press = null;
  });

  function tap(clientX, clientY) {
    const rect = viewport.getBoundingClientRect();
    const u = (clientX - rect.left) / rect.width;
    const v = (clientY - rect.top) / rect.height;
    if (!reduceMotion.matches) post.uniforms.uRipple.value.set(u, 1 - v, 0);
    pointer.set(u * 2 - 1, -v * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(world.clickables, true)[0];
    if (hit) {
      let node = hit.object;
      while (node && !node.userData.action) node = node.parent;
      if (node) {
        walkTo(node.userData.action.target.x, node.userData.action.target.z);
        return;
      }
    }
    if (raycaster.ray.intersectPlane(groundPlane, hitPoint)) walkTo(hitPoint.x, hitPoint.z);
  }

  function walkTo(x, z) {
    const b = world.bounds;
    me.target = { x: clamp(x, b.minX, b.maxX), z: clamp(z, b.minZ, b.maxZ) };
  }

  // ---------- Drifting ----------
  function update(dt, t) {
    // Where do we want to go?
    let wx = 0;
    let wz = 0;
    const kx = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
    const kz = (keys.has('down') ? 1 : 0) - (keys.has('up') ? 1 : 0);
    if (kx || kz) {
      const l = Math.hypot(kx, kz);
      wx = (kx / l) * SPEED;
      wz = (kz / l) * SPEED;
    } else if (me.target) {
      const dx = me.target.x - me.x;
      const dz = me.target.z - me.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.05) {
        me.target = null;
      } else {
        const s = SPEED * Math.min(1, d / 1.2); // ease in to a gentle stop
        wx = (dx / d) * s;
        wz = (dz / d) * s;
      }
    }

    // Drift: velocity eases towards where we want to go, so starts and stops are soft.
    const ease = Math.min(1, dt * (reduceMotion.matches ? 12 : 4));
    me.vx += (wx - me.vx) * ease;
    me.vz += (wz - me.vz) * ease;
    const nx = me.x + me.vx * dt;
    const nz = me.z + me.vz * dt;
    let blockedBoth = true;
    if (!world.blocked(nx, me.z)) {
      me.x = nx;
      blockedBoth = false;
    } else me.vx = 0;
    if (!world.blocked(me.x, nz)) {
      me.z = nz;
      blockedBoth = false;
    } else me.vz = 0;
    if (blockedBoth && me.target) me.target = null;

    const speed = Math.hypot(me.vx, me.vz);
    const hover = reduceMotion.matches ? 0.12 : 0.12 + Math.sin(t * 1.6) * 0.06;
    player.group.position.set(me.x, hover, me.z);
    player.group.rotation.z = reduceMotion.matches ? 0 : clamp(-me.vx * 0.04, -0.15, 0.15);
    player.group.rotation.x = reduceMotion.matches ? 0 : clamp(me.vz * 0.04, -0.15, 0.15);

    // A trail of fading light while moving.
    if (!reduceMotion.matches && speed > 0.4) {
      me.spawnTimer -= dt;
      if (me.spawnTimer <= 0) {
        me.spawnTimer = 0.035;
        trail.spawn(me.x + (Math.random() - 0.5) * 0.3, 0.3 + Math.random() * 1.3, me.z + (Math.random() - 0.5) * 0.3);
      }
    }
    trail.update(dt);

    if (!busy) {
      for (const tr of world.triggers) {
        const inside = Math.hypot(tr.x - me.x, tr.z - me.z) < tr.r;
        const entered = inside && !tr.inside;
        tr.inside = inside;
        if (entered) {
          tr.onEnter();
          if (busy) break;
        }
      }
    }
    updateCrowd(world.crowd, dt, t, me);
    moveCamera(dt, false);
  }

  function moveCamera(dt, snap) {
    const o = world.cameraOffset;
    const k = snap ? 1 : 1 - Math.exp(-dt * 3);
    camera.position.lerp(new THREE.Vector3(me.x + o.x, o.y, me.z + o.z), k);
    lookAt.lerp(new THREE.Vector3(me.x, 1.1, me.z - o.lookAhead), k);
    camera.lookAt(lookAt);
  }

  // ---------- Notes (close-up of the money) ----------
  let noteIndex = 0;
  let textOpen = false;

  function openNotes() {
    mode = 'notes';
    root.dataset.mode = 'notes';
    noteUi.hidden = false;
    noteIndex = 0;
    layoutNotes(true);
    setTextOpen(textOpen);
    updateNoteUi();
    nextBtn.focus({ preventScroll: true });
  }

  function closeNotes() {
    transition(() => {
      mode = 'walk';
      root.dataset.mode = 'walk';
      noteUi.hidden = true;
      enter(bank, { x: 0, z: -2.5 });
      say("You're back in the Bank. Drift out to the street whenever you're ready.");
      guideBtn.focus({ preventScroll: true });
    });
  }

  function turnNote(direction) {
    const next = clamp(noteIndex + direction, 0, notes.length - 1);
    if (next === noteIndex) return;
    noteIndex = next;
    layoutNotes(reduceMotion.matches);
    updateNoteUi();
  }

  // Read notes are turned over to the left like pages; the rest stay stacked.
  function layoutNotes(snap) {
    money.notes.forEach((n, k) => {
      const read = k < noteIndex;
      const rel = k - noteIndex;
      n.target = read
        ? { angle: Math.PI, x: -NOTE_W / 2, z: 0, y: 0.02 + 0.004 * k, jitter: 0 }
        : { angle: 0, x: -NOTE_W / 2 + rel * 0.035, z: -rel * 0.03, y: 0.004 * (notes.length - rel), jitter: rel === 0 ? 0 : n.jitter };
      if (snap) Object.assign(n.now, n.target);
    });
  }

  function updateNotes(dt, t) {
    const k = 1 - Math.exp(-dt * 6);
    for (const n of money.notes) {
      for (const key of ['angle', 'x', 'z', 'y', 'jitter']) n.now[key] += (n.target[key] - n.now[key]) * k;
      n.pivot.position.set(n.now.x, n.now.y + Math.sin(n.now.angle) * 0.15, n.now.z);
      n.pivot.rotation.set(0, n.now.jitter, n.now.angle);
    }
    // The whole stack floats gently.
    if (!reduceMotion.matches) {
      money.stack.position.y = Math.sin(t * 0.9) * 0.03;
      money.stack.rotation.x = Math.sin(t * 0.6) * 0.02;
      money.stack.rotation.z = Math.sin(t * 0.45) * 0.015;
    }
  }

  function updateNoteUi() {
    const n = notes[noteIndex];
    countEl.textContent = `Note ${noteIndex + 1} of ${notes.length}: £${n.value}, ${n.title}`;
    prevBtn.setAttribute('aria-disabled', String(noteIndex === 0));
    nextBtn.setAttribute('aria-disabled', String(noteIndex === notes.length - 1));
    textLink.href = `${caseUrl}#${n.anchor}`;

    textEl.replaceChildren();
    const h = document.createElement('h2');
    h.textContent = n.title;
    textEl.appendChild(h);
    if (n.stats) {
      const ul = document.createElement('ul');
      for (const s of n.stats) {
        const li = document.createElement('li');
        const strong = document.createElement('strong');
        strong.textContent = s.value;
        li.append(strong, ` ${s.label}`);
        ul.appendChild(li);
      }
      textEl.appendChild(ul);
    } else {
      const p = document.createElement('p');
      p.textContent = n.body;
      textEl.appendChild(p);
    }
  }

  function setTextOpen(open) {
    textOpen = open;
    textEl.classList.toggle('visually-hidden', !open);
    textToggle.setAttribute('aria-expanded', String(open));
    textToggle.textContent = open ? 'Hide text' : 'Show text';
  }

  prevBtn.addEventListener('click', () => turnNote(-1));
  nextBtn.addEventListener('click', () => turnNote(1));
  closeBtn.addEventListener('click', closeNotes);
  textToggle.addEventListener('click', () => setTextOpen(!textOpen));

  // ---------- Place-specific triggers ----------
  street.triggers.push(
    { ...street.door, r: 0.8, onEnter: goInside },
    { x: -15.2, z: 1.8, r: 1.5, onEnter: () => say("The Doughnut Shop isn't open yet. Its story is coming soon.") },
    { x: 17.5, z: 1.8, r: 1.8, onEnter: () => say('The billboards are going up soon, with feedback from colleagues.') },
  );
  bank.triggers.push(
    { ...bank.cashier, r: 0.8, onEnter: receiveMoney },
    { x: 0, z: 7.3, r: 1.0, onEnter: goOutside },
  );

  // ---------- Resize and render loop ----------
  const bufferSize = new THREE.Vector2();
  function resize() {
    const w = viewport.clientWidth;
    const h = viewport.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    renderer.getDrawingBufferSize(bufferSize);
    post.setSize(bufferSize.x, bufferSize.y);
    post.uniforms.uBrush.value = w < 700 ? 1.3 : 1.8;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    money.frame(w / h);
    if (mode === 'notes') layoutNotes(true);
    const scale = bufferSize.y / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
    for (const m of pointMaterials) m.uniforms.uScale.value = scale;
  }
  new ResizeObserver(resize).observe(viewport);

  enter(street, { x: 0, z: 14.5 });
  resize();

  const clock = new THREE.Clock();
  let calmTime = 0; // a clock that stands still when reduced motion is on
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    if (!reduceMotion.matches) calmTime += dt;
    ghostTime.value = calmTime;
    post.uniforms.uTime.value = calmTime;
    for (const m of pointMaterials) m.uniforms.uTime.value = calmTime;
    const ripple = post.uniforms.uRipple.value;
    ripple.z += dt;

    updateSwirl(dt);
    if (!reduceMotion.matches) {
      street.animate(calmTime);
      bank.animate(calmTime);
    }

    let scene;
    let cam;
    if (mode === 'notes') {
      updateNotes(dt, calmTime);
      post.uniforms.uPaint.value = 0; // keep the notes crisp and readable
      scene = money.scene;
      cam = money.camera;
    } else {
      update(dt, calmTime);
      post.uniforms.uPaint.value = 1;
      scene = world.scene;
      cam = camera;
    }
    renderer.setRenderTarget(post.target);
    renderer.render(scene, cam);
    post.render();
  });
}

// =====================================================================
// The paint filter: oil-paint look, wet shimmer, swirl and ripples
// =====================================================================
function makePaintFilter(renderer) {
  const target = new THREE.WebGLRenderTarget(1, 1, { samples: 4 });
  const uniforms = {
    tScene: { value: target.texture },
    uRes: { value: new THREE.Vector2(1, 1) },
    uAspect: { value: 1 },
    uTime: { value: 0 },
    uPaint: { value: 1 },
    uBrush: { value: 1.8 },
    uSwirl: { value: 0 },
    uRipple: { value: new THREE.Vector3(0.5, 0.5, 10) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tScene;
      uniform vec2 uRes;
      uniform float uAspect;
      uniform float uTime;
      uniform float uPaint;
      uniform float uBrush;
      uniform float uSwirl;
      uniform vec3 uRipple;
      varying vec2 vUv;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

      // Kuwahara filter: picks the calmest of four neighbourhoods,
      // which flattens detail into brush-like patches of colour.
      vec3 paint(vec2 uv) {
        vec2 px = uBrush / uRes;
        vec3 m0 = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0), m3 = vec3(0.0);
        vec3 s0 = vec3(0.0), s1 = vec3(0.0), s2 = vec3(0.0), s3 = vec3(0.0);
        for (int j = 0; j <= 4; j++) {
          for (int i = 0; i <= 4; i++) {
            vec2 o = vec2(float(i), float(j)) * px;
            vec3 c;
            c = texture2D(tScene, uv + vec2(-o.x, -o.y)).rgb; m0 += c; s0 += c * c;
            c = texture2D(tScene, uv + vec2( o.x, -o.y)).rgb; m1 += c; s1 += c * c;
            c = texture2D(tScene, uv + vec2( o.x,  o.y)).rgb; m2 += c; s2 += c * c;
            c = texture2D(tScene, uv + vec2(-o.x,  o.y)).rgb; m3 += c; s3 += c * c;
          }
        }
        m0 /= 25.0; m1 /= 25.0; m2 /= 25.0; m3 /= 25.0;
        vec3 v0 = abs(s0 / 25.0 - m0 * m0);
        vec3 v1 = abs(s1 / 25.0 - m1 * m1);
        vec3 v2 = abs(s2 / 25.0 - m2 * m2);
        vec3 v3 = abs(s3 / 25.0 - m3 * m3);
        float a0 = v0.r + v0.g + v0.b;
        float a1 = v1.r + v1.g + v1.b;
        float a2 = v2.r + v2.g + v2.b;
        float a3 = v3.r + v3.g + v3.b;
        vec3 result = m0;
        float best = a0;
        if (a1 < best) { best = a1; result = m1; }
        if (a2 < best) { best = a2; result = m2; }
        if (a3 < best) { best = a3; result = m3; }
        return result;
      }

      void main() {
        vec2 d = vUv - 0.5;
        d.x *= uAspect;

        // Swirl, like water spiralling down a drain.
        if (uSwirl > 0.001) {
          float r = length(d);
          float ang = uSwirl * uSwirl * 10.0 * exp(-r * 1.8);
          float s = sin(ang);
          float c = cos(ang);
          d = mat2(c, -s, s, c) * d;
          d *= 1.0 + 1.2 * uSwirl * uSwirl;
        }

        // A ripple spreading out from where you tapped.
        if (uRipple.z < 1.8) {
          vec2 rp = uRipple.xy - 0.5;
          rp.x *= uAspect;
          vec2 rd = d - rp;
          float rr = length(rd);
          float front = uRipple.z * 0.35;
          float w = exp(-pow((rr - front) * 18.0, 2.0)) * (1.0 - uRipple.z / 1.8);
          d += (rd / max(rr, 0.0001)) * w * 0.014;
        }

        // Wet paint: a slow wobble.
        if (uPaint > 0.0) {
          float t = uTime * 0.2;
          d += uPaint * 0.0022 * vec2(
            sin(vUv.y * 22.0 + t * 2.0) + sin(vUv.x * 9.0 - t),
            cos(vUv.x * 19.0 - t * 1.6) + cos(vUv.y * 11.0 + t)
          );
        }

        d.x /= uAspect;
        vec2 uv = d + 0.5;
        vec3 col = uPaint > 0.0 ? paint(uv) : texture2D(tScene, uv).rgb;

        // Wash into pale paint at the height of the swirl.
        col = mix(col, vec3(0.92, 0.91, 0.88), smoothstep(0.35, 1.0, uSwirl) * 0.92);

        // Soft pale edges and a little canvas grain.
        float edge = smoothstep(0.42, 0.85, length(vUv - 0.5) * 1.2);
        col = mix(col, vec3(0.93, 0.93, 0.91), edge * 0.35 * uPaint);
        col += (hash(vUv * uRes + fract(uTime)) - 0.5) * 0.03 * uPaint;

        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  return {
    target,
    uniforms,
    setSize(w, h) {
      target.setSize(w, h);
      uniforms.uRes.value.set(w, h);
      uniforms.uAspect.value = w / h;
    },
    render() {
      renderer.setRenderTarget(null);
      renderer.render(scene, cam);
    },
  };
}

// =====================================================================
// Ghosts: see-through figures that glow at the edges and fade at the feet
// =====================================================================
const GHOST_PROFILE = [
  [0.14, 0.0], [0.2, 0.25], [0.24, 0.55], [0.23, 0.9], [0.19, 1.12], [0.23, 1.32], [0.27, 1.44],
  [0.25, 1.5], [0.12, 1.55], [0.07, 1.6], [0.1, 1.66], [0.125, 1.74], [0.115, 1.84], [0.07, 1.92], [0.0, 1.95],
].map(([r, y]) => new THREE.Vector2(r, y));
const GHOST_GEO = new THREE.LatheGeometry(GHOST_PROFILE, 28);

function makeGhost({ color, opacity = 0.7, scale = 1, seated = false }) {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
      uTime: ghostTime,
    },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vN;
      varying vec3 vV;
      varying float vY;
      void main() {
        vN = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vV = normalize(-mv.xyz);
        vY = position.y;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec3 vN;
      varying vec3 vV;
      varying float vY;
      void main() {
        float rim = 1.0 - abs(dot(normalize(vN), normalize(vV)));
        float a = 0.55 + 0.45 * pow(rim, 1.2);
        a *= smoothstep(0.0, 0.6, vY);                    // fade away towards the ground
        a *= 0.85 + 0.15 * sin(vY * 14.0 - uTime * 2.2);  // gentle shimmer
        vec3 col = mix(uColor, vec3(1.0), rim * 0.3);
        gl_FragColor = vec4(col, a * uOpacity);
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(GHOST_GEO, material);
  const group = new THREE.Group();
  group.add(mesh);
  mesh.scale.set(scale, seated ? scale * 0.72 : scale, scale);
  if (seated) mesh.position.y = 0.3;
  return { group, material, opacity };
}

// Ghosts that wander, sit or wait. They pause and fade as you come close.
function addCrowd(scene, specs) {
  return specs.map((s, i) => {
    const ghost = makeGhost({ color: s.color, opacity: s.opacity ?? 0.8, scale: s.scale ?? 1, seated: s.seated });
    ghost.group.position.set(s.x, 0, s.z);
    scene.add(ghost.group);
    return {
      ...s,
      ghost,
      phase: i * 1.7,
      tx: s.x,
      tz: s.z,
      pause: Math.random() * 3,
      speed: 0.5 + Math.random() * 0.5,
    };
  });
}

function updateCrowd(crowd, dt, t, me) {
  for (const c of crowd) {
    const g = c.ghost.group;
    const near = Math.hypot(g.position.x - me.x, g.position.z - me.z);
    if (c.area && near > 3) {
      if (c.pause > 0) {
        c.pause -= dt;
      } else {
        const dx = c.tx - g.position.x;
        const dz = c.tz - g.position.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.1) {
          c.tx = c.area.minX + Math.random() * (c.area.maxX - c.area.minX);
          c.tz = c.area.minZ + Math.random() * (c.area.maxZ - c.area.minZ);
          c.pause = 1 + Math.random() * 3;
        } else {
          const step = Math.min(d, c.speed * dt);
          g.position.x += (dx / d) * step;
          g.position.z += (dz / d) * step;
        }
      }
    }
    g.position.y = reduceMotion.matches ? 0.1 : 0.1 + Math.sin(t * 1.3 + c.phase) * 0.05;
    const goal = c.ghost.opacity * clamp((near - 0.8) / 1.8, 0.1, 1);
    const u = c.ghost.material.uniforms.uOpacity;
    u.value += (goal - u.value) * Math.min(1, dt * 3);
  }
}

// A pool of soft points of light that fade out behind the player.
function makeTrail(color) {
  const N = 90;
  const positions = new Float32Array(N * 3);
  const life = new Float32Array(N).fill(1);
  const size = new Float32Array(N);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aLife', new THREE.BufferAttribute(life, 1));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const material = pointMaterial(color, /* glsl */ `
    float a = smoothstep(0.5, 0.0, d) * (1.0 - vLife) * 0.6;
  `);
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  let next = 0;
  return {
    points,
    material,
    spawn(x, y, z) {
      positions.set([x, y, z], next * 3);
      life[next] = 0;
      size[next] = 0.12 + Math.random() * 0.18;
      next = (next + 1) % N;
    },
    update(dt) {
      for (let i = 0; i < N; i++) {
        if (life[i] >= 1) continue;
        life[i] = Math.min(1, life[i] + dt / 1.4);
        positions[i * 3 + 1] += dt * 0.25;
      }
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.aLife.needsUpdate = true;
      geometry.attributes.aSize.needsUpdate = true;
    },
    clear() {
      life.fill(1);
      geometry.attributes.aLife.needsUpdate = true;
    },
  };
}

// Specks of paint drifting in the air.
function makeSpecks(count, box, seed) {
  const rand = rng(seed);
  const positions = new Float32Array(count * 3);
  const life = new Float32Array(count);
  const size = new Float32Array(count);
  const colors = [COLORS.white, COLORS.yellow, COLORS.greyBlue, COLORS.peach, COLORS.deepBlue].map((c) => new THREE.Color(c));
  const tint = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = box.minX + rand() * (box.maxX - box.minX);
    positions[i * 3 + 1] = box.minY + rand() * (box.maxY - box.minY);
    positions[i * 3 + 2] = box.minZ + rand() * (box.maxZ - box.minZ);
    life[i] = rand(); // used as a random phase
    size[i] = 0.05 + rand() * 0.1;
    const c = colors[Math.floor(rand() * colors.length)];
    tint.set([c.r, c.g, c.b], i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aLife', new THREE.BufferAttribute(life, 1));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geometry.setAttribute('aTint', new THREE.BufferAttribute(tint, 3));
  const material = pointMaterial(COLORS.white, /* glsl */ `
    float a = smoothstep(0.5, 0.1, d) * 0.55;
  `, true);
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return { points, material };
}

function pointMaterial(color, alphaGlsl, drifting = false) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uScale: { value: 400 },
      uTime: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute float aLife;
      attribute float aSize;
      ${drifting ? 'attribute vec3 aTint;' : ''}
      uniform float uScale;
      uniform float uTime;
      varying float vLife;
      varying vec3 vTint;
      void main() {
        vLife = aLife;
        vec3 p = position;
        ${drifting
          ? `p += vec3(sin(uTime * 0.3 + aLife * 6.28) * 0.6, sin(uTime * 0.2 + aLife * 3.1) * 0.4, cos(uTime * 0.25 + aLife * 4.7) * 0.6);
             vTint = aTint;`
          : 'vTint = vec3(1.0);'}
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * uScale * ${drifting ? '1.0' : '(1.0 + aLife * 1.5)'} / -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying float vLife;
      varying vec3 vTint;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        ${alphaGlsl}
        gl_FragColor = vec4(uColor * vTint, a);
        #include <colorspace_fragment>
      }
    `,
  });
}

// =====================================================================
// The street
// =====================================================================
function buildStreet() {
  const scene = new THREE.Scene();
  scene.background = skyTexture();
  scene.fog = new THREE.Fog(0xeceeec, 38, 100);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9c6cf, 1.7));
  const sun = new THREE.DirectionalLight(0xfff1d6, 1.7);
  sun.position.set(-18, 26, 22);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 34, bottom: -34, near: 1, far: 90 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);

  const obstacles = [];
  const solid = (minX, maxX, minZ, maxZ) => obstacles.push({ minX, maxX, minZ, maxZ });
  const clickables = [];

  // --- Painted ground, road, pavements and a zebra crossing ---
  const groundTex = paintedTexture({
    base: '#eceeec',
    colors: ['#ffffff', '#ffffff', COLORS.mist, '#c7d3da', COLORS.greyBlue, COLORS.yellow, COLORS.peach],
    strokes: 1400,
    flow: (u, v) => Math.sin(v * 12.57) * 0.7 + Math.cos(u * 6.28) * 0.5,
    seed: 3,
  });
  groundTex.repeat.set(10, 10);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.MeshStandardMaterial({ map: groundTex, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const roadTex = paintedTexture({
    base: '#aab3bb',
    colors: ['#9aa5ae', '#b8c0c7', '#c4ccd2', '#8e99a3'],
    strokes: 900,
    flow: () => 0.05,
    widthRange: [4, 14],
    len: [60, 220],
    seed: 5,
  });
  roadTex.repeat.set(8, 1);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(100, 7), new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.95 }));
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.02, 9.5);
  scene.add(road);
  flat(scene, 100, 6, 0, 0.03, 3, '#e8e4dc');
  flat(scene, 100, 3, 0, 0.03, 14.5, '#e8e4dc');
  box(scene, 100, 0.14, 0.25, 0, 0.07, 6.0, '#d4cfc5');
  box(scene, 100, 0.14, 0.25, 0, 0.07, 13.0, '#d4cfc5');
  for (let x = -46; x <= 46; x += 4) if (Math.abs(x) > 3) box(scene, 2, 0.02, 0.16, x, 0.04, 9.5, '#fbfaf6');
  for (let z = 6.6; z <= 12.5; z += 0.9) box(scene, 3.2, 0.02, 0.45, 0, 0.045, z, '#fbfaf6');
  // Belisha beacons either side of the crossing.
  for (const [x, z] of [[2.4, 5.4], [-2.4, 13.6]]) {
    cyl(scene, 0.06, 3, x, 1.5, z, '#2b2b30');
    for (let y = 0.4; y < 3; y += 0.5) cyl(scene, 0.065, 0.25, x, y, z, '#f7f5f0');
    const globe = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 20, 14),
      new THREE.MeshStandardMaterial({ color: '#f2b632', emissive: '#f2a51c', emissiveIntensity: 0.9 }),
    );
    globe.position.set(x, 3.15, z);
    scene.add(globe);
    solid(x - 0.1, x + 0.1, z - 0.1, z + 0.1);
  }

  // --- The Bank: a neoclassical building with a glowing doorway ---
  const bankG = new THREE.Group();
  scene.add(bankG);
  const stone = '#ece8e0';
  box(bankG, 16, 8, 12, 0, 4, -6, stone);
  box(bankG, 16.4, 0.8, 12.4, 0, 0.4, -6, '#dcd6cb');
  box(bankG, 16.8, 0.5, 12.8, 0, 8.2, -6, '#f4f1ea');
  box(bankG, 16, 0.8, 12, 0, 8.85, -6, stone);
  box(bankG, 10, 0.18, 3.2, 0, 0.09, 1.6, '#dcd6cb');
  box(bankG, 9.4, 0.18, 2.6, 0, 0.27, 1.3, '#e2ddd3');
  box(bankG, 8.8, 0.18, 2.0, 0, 0.45, 1.0, '#e8e3da');
  for (const x of [-4.2, -1.6, 1.6, 4.2]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.4, 6, 16), mat('#f7f4ee', { flatShading: true }));
    col.position.set(x, 0.54 + 3, 1.0);
    bankG.add(col);
    box(bankG, 1.0, 0.3, 1.0, x, 6.7, 1.0, '#f4f1ea');
    box(bankG, 1.0, 0.25, 1.0, x, 0.66, 1.0, '#f4f1ea');
    solid(x - 0.4, x + 0.4, 0.6, 1.4);
  }
  box(bankG, 10.4, 1.0, 2.6, 0, 7.35, 0.9, '#f4f1ea');
  const bankSign = sign(7.5, 0.7, (ctx, w, h) => {
    ctx.fillStyle = '#f4f1ea';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2c3e55';
    ctx.font = '700 64px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('T H E   B A N K', w / 2, h / 2 + 3);
  });
  bankSign.position.set(0, 7.35, 2.21);
  bankG.add(bankSign);
  const pediment = new THREE.Shape();
  pediment.moveTo(-5.4, 0);
  pediment.lineTo(5.4, 0);
  pediment.lineTo(0, 2.0);
  pediment.closePath();
  const ped = new THREE.Mesh(new THREE.ExtrudeGeometry(pediment, { depth: 2.6, bevelEnabled: false }), mat('#f4f1ea'));
  ped.position.set(0, 7.85, -0.4);
  bankG.add(ped);
  // The doorway glows, inviting you in.
  const doorway = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 3.6), new THREE.MeshBasicMaterial({ color: '#fbe3a1' }));
  doorway.position.set(0, 0.54 + 1.8, 0.03);
  bankG.add(doorway);
  box(bankG, 2.8, 0.3, 0.25, 0, 4.5, 0.12, '#dcd6cb');
  for (const side of [-1, 1]) {
    for (const y of [2.4, 5.6]) windowPane(bankG, side * 6.3, y, 0.02, 1.4, 2.2, true);
  }
  solid(-8, 8, -12, 0.2);
  bankG.userData.action = { target: { x: 0, z: 1.6 } };
  clickables.push(bankG);

  // --- The Doughnut Shop (coming soon) ---
  const shopG = new THREE.Group();
  scene.add(shopG);
  box(shopG, 9, 9, 8, -18, 4.5, -4, '#f3dfd4');
  box(shopG, 9.3, 0.35, 8.3, -18, 9.1, -4, '#e6cfc3');
  windowPane(shopG, -19.6, 1.7, 0.02, 5.2, 2.4, true, '#ffe3c2');
  box(shopG, 1.4, 2.6, 0.12, -15.0, 1.3, 0.06, '#7d4a5a');
  const stripes = canvasTexture(512, 128, (ctx) => {
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = i % 2 ? '#fbf7f2' : COLORS.peach;
      ctx.fillRect(i * 32, 0, 32, 128);
    }
  });
  const awning = new THREE.Mesh(
    new THREE.PlaneGeometry(9, 1.8),
    new THREE.MeshStandardMaterial({ map: stripes, side: THREE.DoubleSide, roughness: 0.9 }),
  );
  awning.position.set(-18, 3.3, 0.8);
  awning.rotation.x = -1.0;
  shopG.add(awning);
  const shopSign = sign(7, 0.8, (ctx, w, h) => {
    ctx.fillStyle = '#fbf7f2';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#8a3b55';
    ctx.font = '700 50px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('The Doughnut Shop · opening soon', w / 2, h / 2 + 2);
  });
  shopSign.position.set(-18, 4.4, 0.03);
  shopG.add(shopSign);
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) windowPane(shopG, -21 + col * 3, 6 + row * 2.2, 0.02, 1.2, 1.6, (row + col) % 2 === 0);
  }
  box(shopG, 0.12, 0.12, 1.2, -13.6, 5.0, 0.6, '#3a3640');
  const doughnut = new THREE.Group();
  doughnut.add(new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.22, 16, 40), mat('#e0b07a')));
  doughnut.add(new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.235, 16, 40, Math.PI), mat('#f4b6c8')));
  doughnut.position.set(-13.6, 4.2, 1.1);
  shopG.add(doughnut);
  solid(-22.5, -13.5, -8, 0.2);
  shopG.userData.action = { target: { x: -15.2, z: 1.8 } };
  clickables.push(shopG);

  // --- The billboards (coming soon) ---
  const boardsG = new THREE.Group();
  scene.add(boardsG);
  const boards = [
    { x: 14.2, z: -2, h: 3.4, rot: 0.3, bg: COLORS.deepBlue, fg: '#fbf7f2', lines: ['What', 'colleagues say'] },
    { x: 17.8, z: -4.5, h: 5.2, rot: 0, bg: COLORS.yellow, fg: COLORS.ink, lines: ['Coming', 'soon'] },
    { x: 21.4, z: -2, h: 3.8, rot: -0.3, bg: COLORS.peach, fg: COLORS.ink, lines: ['Feedback', 'square'] },
  ];
  for (const b of boards) {
    cyl(boardsG, 0.12, b.h, b.x, b.h / 2, b.z, '#3a3640');
    const frame = box(boardsG, 3.9, 2.3, 0.15, b.x, b.h + 1, b.z - 0.09, '#3a3640');
    frame.rotation.y = b.rot;
    const board = sign(3.6, 2, (ctx, w, h) => {
      ctx.fillStyle = b.bg;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = b.fg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 104px Georgia, "Times New Roman", serif';
      b.lines.forEach((line, i) => ctx.fillText(line, w / 2, h / 2 + (i - 0.5) * 130));
    });
    board.position.set(b.x, b.h + 1, b.z);
    board.rotation.y = b.rot;
    boardsG.add(board);
    solid(b.x - 0.2, b.x + 0.2, b.z - 0.2, b.z + 0.2);
  }
  boardsG.userData.action = { target: { x: 17.5, z: 1.8 } };
  clickables.push(boardsG);

  // --- Terraced houses either side, with lit windows ---
  const terraces = [
    { x: -27.5, w: 6, h: 9, c: '#efe6dc' }, { x: -34, w: 7, h: 11, c: '#e4e8ea' }, { x: -40.5, w: 6, h: 8, c: '#f1dfd3' },
    { x: 27.5, w: 6, h: 10, c: '#e6e9e4' }, { x: 34, w: 7, h: 8, c: '#f0e2d6' }, { x: 40.5, w: 6, h: 11, c: '#e2e6ec' },
  ];
  const lit = rng(11);
  for (const t of terraces) {
    box(scene, t.w - 0.1, t.h, 8, t.x, t.h / 2, -4, t.c);
    box(scene, t.w + 0.1, 0.3, 8.3, t.x, t.h, -4, '#dcd6cb');
    box(scene, 0.8, 1.4, 0.8, t.x + t.w / 4, t.h + 0.7, -5, '#c9b8ab');
    box(scene, 1.2, 2.3, 0.1, t.x, 1.15, 0.03, '#4a5566');
    const cols = Math.floor(t.w / 2);
    const rows = Math.floor((t.h - 2.5) / 2.4);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        windowPane(scene, t.x - t.w / 2 + 1 + c * ((t.w - 2) / Math.max(1, cols - 1)), 3.6 + r * 2.4, 0.02, 1.0, 1.5, lit() > 0.55);
      }
    }
    solid(t.x - t.w / 2, t.x + t.w / 2, -8, 0.1);
  }
  // A hazy skyline behind.
  for (const [x, h] of [[-36, 16], [-22, 20], [-8, 14], [6, 18], [20, 22], [34, 15]]) box(scene, 10, h, 6, x, h / 2, -28, '#d9dee2');

  // --- Trees, lamps and benches ---
  for (const x of [-10.5, 10.5, -22.5, 22.5]) {
    cyl(scene, 0.2, 2.4, x, 1.2, 4.9, '#7b6a5c');
    const leaf = rng(Math.abs(x) * 7);
    for (let i = 0; i < 4; i++) {
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9 + leaf() * 0.4, 1), mat(i % 2 ? '#b9c7b4' : '#a9bcb3'));
      crown.position.set(x + (leaf() - 0.5) * 1.2, 2.9 + leaf() * 0.9, 4.9 + (leaf() - 0.5) * 1.2);
      scene.add(crown);
    }
    solid(x - 0.4, x + 0.4, 4.5, 5.3);
  }
  for (const x of [-5.5, 5.5, -16, 16]) {
    cyl(scene, 0.08, 3.8, x, 1.9, 5.5, '#33363d');
    box(scene, 0.4, 0.5, 0.4, x, 4.0, 5.5, '#ffe7b0', { emissive: '#ffd98a', emissiveIntensity: 0.8 });
    solid(x - 0.15, x + 0.15, 5.35, 5.65);
  }
  for (const x of [-8, 8]) {
    box(scene, 1.8, 0.08, 0.5, x, 0.45, 5.1, '#6d5a4a');
    box(scene, 1.8, 0.5, 0.06, x, 0.75, 4.86, '#6d5a4a');
    for (const s of [-0.8, 0.8]) box(scene, 0.06, 0.45, 0.45, x + s, 0.22, 5.1, '#33363d');
    solid(x - 0.95, x + 0.95, 4.8, 5.4);
  }

  // --- People: ghosts walking, sitting and looking ---
  const north = { minX: -24, maxX: 24, minZ: 3.6, maxZ: 5.8 };
  const south = { minX: -24, maxX: 24, minZ: 13.7, maxZ: 15.3 };
  const pale = ['#7f9bb3', '#9a8fb8', '#c48f7c', '#7fa598', '#6f8797'];
  const crowd = addCrowd(scene, [
    ...[-20, -12, -3, 6, 15, 21].map((x, i) => ({ x, z: i % 2 ? 4.5 : 5.2, area: north, color: pale[i % 5], scale: 0.92 + (i % 3) * 0.05 })),
    ...[-16, -6, 4, 12, 20].map((x, i) => ({ x, z: 14.5, area: south, color: pale[(i + 2) % 5], scale: 0.95 + (i % 2) * 0.06 })),
    { x: -8.4, z: 5.1, seated: true, color: '#c48f7c' },
    { x: -7.6, z: 5.1, seated: true, color: '#7f9bb3', scale: 0.9 },
    { x: 8.3, z: 5.1, seated: true, color: '#9a8fb8' },
    { x: 16.6, z: 2.2, color: '#7fa598' },
    { x: 19.1, z: 2.7, color: '#6f8797', scale: 0.9 },
    { x: -19.8, z: 1.4, color: '#c48f7c' },
  ]);

  const specks = makeSpecks(150, { minX: -30, maxX: 30, minY: 0.5, maxY: 9, minZ: -4, maxZ: 18 }, 21);
  scene.add(specks.points);
  shadows(scene);

  const bounds = { minX: -25.5, maxX: 25.5, minZ: 0.5, maxZ: 15.6 };
  return {
    scene,
    clickables,
    crowd,
    specks,
    triggers: [],
    bounds,
    door: { x: 0, z: 1.6 },
    cameraOffset: { x: 0, y: 9, z: 14, lookAhead: 4 },
    blocked: makeBlocked(bounds, obstacles),
    animate(t) {
      doughnut.rotation.y = Math.sin(t * 0.6) * 0.6;
    },
  };
}

// =====================================================================
// Inside the Bank: cashiers, a queue and a waiting area
// =====================================================================
function buildBank() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e9e6df');
  scene.fog = new THREE.Fog(0xe9e6df, 18, 40);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xc9bfb3, 1.8));
  const light = new THREE.DirectionalLight(0xfff3dd, 1.3);
  light.position.set(6, 14, 8);
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  Object.assign(light.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 40 });
  light.shadow.normalBias = 0.03;
  scene.add(light);

  const obstacles = [];
  const solid = (minX, maxX, minZ, maxZ) => obstacles.push({ minX, maxX, minZ, maxZ });
  const clickables = [];

  // Marble floor and a swirl rug in the middle.
  const marble = paintedTexture({
    base: '#f3f1ec',
    colors: ['#ffffff', '#e6e9ea', '#cfd8dd', COLORS.greyBlue, '#e9dfd6'],
    strokes: 900,
    flow: (u, v) => 0.6 + Math.sin(u * 9 + v * 4) * 0.8,
    widthRange: [3, 12],
    seed: 8,
  });
  marble.repeat.set(3, 3);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(22, 18), new THREE.MeshStandardMaterial({ map: marble, roughness: 0.6 }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const rug = new THREE.Mesh(
    new THREE.CircleGeometry(2.2, 64),
    new THREE.MeshStandardMaterial({ map: swirlTexture(9), roughness: 1 }),
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0, 0.02, 1.8);
  scene.add(rug);

  // Walls with pilasters and tall arched windows (the front is open so you can see in).
  const wall = '#efe9e0';
  box(scene, 20.6, 6, 0.3, 0, 3, -8.15, wall);
  box(scene, 0.3, 6, 16, -10.15, 3, 0, wall);
  box(scene, 0.3, 6, 16, 10.15, 3, 0, wall);
  box(scene, 20.6, 0.9, 0.36, 0, 0.45, -8.1, '#d8d0c4');
  box(scene, 0.36, 0.9, 16, -10.1, 0.45, 0, '#d8d0c4');
  box(scene, 0.36, 0.9, 16, 10.1, 0.45, 0, '#d8d0c4');
  for (const x of [-8.5, -3, 3, 8.5]) box(scene, 0.6, 6, 0.3, x, 3, -7.9, '#f6f2eb');
  for (const [x, rot] of [[-9.98, Math.PI / 2], [9.98, -Math.PI / 2]]) {
    for (const z of [-4.5, 5.2]) {
      const win = archWindow();
      win.position.set(x, 1.6, z);
      win.rotation.y = rot;
      scene.add(win);
    }
  }
  box(scene, 8.4, 0.8, 0.3, -5.8, 0.4, 8.0, wall);
  box(scene, 8.4, 0.8, 0.3, 5.8, 0.4, 8.0, wall);
  // Hanging lights.
  for (const x of [-5, 0, 5]) {
    cyl(scene, 0.015, 1.4, x, 5.3, -1, '#6a6470');
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.35, 20, 14), new THREE.MeshBasicMaterial({ color: '#fff1cf' }));
    globe.position.set(x, 4.4, -1);
    scene.add(globe);
  }

  // Cashiers' counter with glass screens and brass rail.
  const counterG = new THREE.Group();
  scene.add(counterG);
  box(counterG, 16, 1.1, 1, 0, 0.55, -5, '#2c4a6e');
  box(counterG, 16.2, 0.08, 1.2, 0, 1.14, -5, '#f4f1ea');
  box(counterG, 16.2, 0.05, 0.05, 0, 1.0, -4.45, COLORS.yellow);
  for (const x of [-8, -2.5, 2.5, 8]) box(counterG, 0.08, 1.6, 0.08, x, 1.98, -5.3, '#d9b44a');
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 1.5),
    new THREE.MeshStandardMaterial({ color: '#dceef5', transparent: true, opacity: 0.18, side: THREE.DoubleSide }),
  );
  glass.position.set(0, 1.95, -5.3);
  counterG.add(glass);
  const cashierSign = sign(16, 0.6, (ctx, w, h) => {
    ctx.fillStyle = '#2c3e55';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f7e7bf';
    ctx.font = '600 48px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    [0.1875, 0.5, 0.8125].forEach((f, i) => ctx.fillText(`Cashier ${i + 1}`, w * f, h / 2 + 2));
  }, 2048);
  cashierSign.position.set(0, 3.1, -5.3);
  counterG.add(cashierSign);
  solid(-8.2, 8.2, -5.6, -4.4);
  counterG.userData.action = { target: { x: 0, z: -3.7 } };
  clickables.push(counterG);

  const bubble = new THREE.Sprite(
    new THREE.SpriteMaterial({
      transparent: true,
      map: canvasTexture(512, 160, (ctx) => {
        ctx.fillStyle = 'rgba(255,253,248,0.92)';
        roundRect(ctx, 8, 8, 496, 120, 40);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(230, 126);
        ctx.lineTo(256, 156);
        ctx.lineTo(282, 126);
        ctx.fill();
        ctx.fillStyle = COLORS.ink;
        ctx.font = 'italic 600 54px Georgia, "Times New Roman", serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Next, please', 256, 70);
      }),
    }),
  );
  bubble.scale.set(2.6, 0.8, 1);
  bubble.position.set(0, 2.75, -6.1);
  scene.add(bubble);

  const spot = new THREE.Mesh(
    new THREE.RingGeometry(0.4, 0.55, 40),
    new THREE.MeshBasicMaterial({ color: COLORS.yellow, transparent: true, opacity: 0.85 }),
  );
  spot.rotation.x = -Math.PI / 2;
  spot.position.set(0, 0.03, -3.7);
  scene.add(spot);

  // "Now serving" display and a clock.
  const display = sign(4.2, 1, (ctx, w, h) => {
    ctx.fillStyle = '#1d1b26';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = COLORS.yellow;
    ctx.font = '700 44px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('NOW SERVING', w / 2, h * 0.32);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('A042 → CASHIER 2', w / 2, h * 0.7);
  });
  display.position.set(-5.7, 4.3, -7.98);
  scene.add(display);
  const clockFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.6, 40),
    new THREE.MeshBasicMaterial({
      map: canvasTexture(256, 256, (ctx) => {
        ctx.fillStyle = '#fbf8f2';
        ctx.beginPath();
        ctx.arc(128, 128, 124, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#2c3e55';
        ctx.lineWidth = 10;
        ctx.stroke();
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(128, 128);
        ctx.lineTo(128, 50);
        ctx.moveTo(128, 128);
        ctx.lineTo(180, 150);
        ctx.stroke();
      }),
    }),
  );
  clockFace.position.set(5.7, 4.4, -7.98);
  scene.add(clockFace);

  // Waiting area: two long benches facing the counter.
  for (const z of [1.6, 3.4]) {
    box(scene, 5, 0.1, 0.6, -6.5, 0.45, z, '#c98f7a');
    box(scene, 5, 0.6, 0.08, -6.5, 0.8, z + 0.28, '#c98f7a');
    for (const x of [-8.8, -6.5, -4.2]) box(scene, 0.08, 0.4, 0.5, x, 0.2, z, '#5a4a57');
  }
  solid(-9.1, -3.9, 1.25, 3.75);
  const waitSign = sign(3.2, 0.9, (ctx, w, h) => {
    ctx.fillStyle = COLORS.deepBlue;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 46px Georgia, "Times New Roman", serif';
    ctx.fillText('Waiting area', w / 2, h * 0.36);
    ctx.font = 'italic 400 32px Georgia, "Times New Roman", serif';
    ctx.fillText('Please take a seat', w / 2, h * 0.72);
  });
  waitSign.position.set(-9.97, 2.9, 1.0);
  waitSign.rotation.y = Math.PI / 2;
  scene.add(waitSign);

  // Plants, ticket machine and queue ropes.
  for (const [x, z] of [[-9.2, -3.6], [9.2, -3.6], [9.2, 6.8]]) {
    cyl(scene, 0.35, 0.7, x, 0.35, z, '#b38f78');
    const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(0.75, 1), mat('#a9bcb3'));
    leaves.position.set(x, 1.25, z);
    scene.add(leaves);
    solid(x - 0.5, x + 0.5, z - 0.5, z + 0.5);
  }
  box(scene, 0.6, 1.4, 0.5, 3.4, 0.7, 6.2, '#5a4a57');
  box(scene, 0.4, 0.3, 0.02, 3.4, 1.15, 5.94, '#cfe3ee');
  solid(3.05, 3.75, 5.9, 6.5);
  for (const x of [-2.6, 2.6]) {
    for (const z of [-4.0, -1.8]) {
      cyl(scene, 0.06, 1, x, 0.5, z, '#d9b44a');
      solid(x - 0.1, x + 0.1, z - 0.1, z + 0.1);
    }
    const rope = cyl(scene, 0.035, 2.2, x, 0.9, -2.9, COLORS.deepBlue);
    rope.rotation.x = Math.PI / 2;
  }

  const wayOut = sign(2.4, 1, (ctx, w, h) => {
    ctx.fillStyle = '#2c4a6e';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f7e7bf';
    ctx.font = '600 64px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Way out ↓', w / 2, h / 2);
  });
  wayOut.rotation.x = -Math.PI / 2;
  wayOut.position.set(0, 0.03, 7.2);
  scene.add(wayOut);

  // People: cashiers, a queue, people waiting, a guard and a couple drifting about.
  const warm = '#d6a65a';
  const crowd = addCrowd(scene, [
    { x: -5, z: -6.3, color: warm, opacity: 0.7 },
    { x: 0, z: -6.3, color: '#d89a3c', opacity: 0.8 },
    { x: 5, z: -6.3, color: warm, opacity: 0.7 },
    { x: -5, z: -3.4, color: '#7f9bb3' },
    { x: -5.1, z: -2.3, color: '#9a8fb8', scale: 0.92 },
    { x: 5, z: -3.4, color: '#7fa598' },
    { x: -8.4, z: 1.6, seated: true, color: '#c48f7c' },
    { x: -6.9, z: 1.6, seated: true, color: '#7f9bb3', scale: 0.9 },
    { x: -5.0, z: 1.6, seated: true, color: '#6f8797' },
    { x: -7.6, z: 3.4, seated: true, color: '#9a8fb8' },
    { x: -5.6, z: 3.4, seated: true, color: '#7fa598', scale: 0.92 },
    { x: 2.2, z: 6.6, color: '#5f7c94', opacity: 0.7 },
    { x: 6, z: 2, area: { minX: 4, maxX: 9, minZ: -2, maxZ: 6 }, color: '#6f8797' },
    { x: 7.5, z: 4.5, area: { minX: 4, maxX: 9, minZ: -2, maxZ: 6 }, color: '#c48f7c', scale: 0.9 },
  ]);
  const tellers = crowd.slice(0, 3);

  const specks = makeSpecks(70, { minX: -9, maxX: 9, minY: 0.5, maxY: 5.5, minZ: -7, maxZ: 7 }, 33);
  scene.add(specks.points);
  shadows(scene);

  const bounds = { minX: -9.6, maxX: 9.6, minZ: -7.5, maxZ: 7.7 };
  return {
    scene,
    clickables,
    crowd,
    specks,
    triggers: [],
    bounds,
    cashier: { x: 0, z: -3.7 },
    spawn: { x: 0, z: 5.9 },
    cameraOffset: { x: 0, y: 7.5, z: 9.5, lookAhead: 2.5 },
    blocked: makeBlocked(bounds, obstacles),
    animate(t) {
      tellers.forEach((teller, i) => {
        teller.ghost.group.rotation.y = Math.sin(t * 0.8 + i * 2) * 0.2;
      });
      bubble.position.y = 2.75 + Math.sin(t * 2) * 0.05;
      const s = 1 + Math.sin(t * 3) * 0.08;
      spot.scale.set(s, s, s);
    },
  };
}

// =====================================================================
// The money: seven notes resting on a painted swirl, seen close up
// =====================================================================
function buildMoney() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#efeee9');
  const table = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshBasicMaterial({ map: swirlTexture(4, 2048) }));
  table.rotation.x = -Math.PI / 2;
  scene.add(table);

  const stack = new THREE.Group();
  scene.add(stack);
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x2a3440, transparent: true, opacity: 0.18, depthWrite: false });
  const list = notes.map((note, i) => {
    // Each note hinges on its left edge, so it can be turned over like a page.
    const pivot = new THREE.Group();
    const front = new THREE.Mesh(
      new THREE.PlaneGeometry(NOTE_W, NOTE_H),
      new THREE.MeshBasicMaterial({ map: noteTexture(note, i, notes.length) }),
    );
    front.rotation.x = -Math.PI / 2;
    front.position.x = NOTE_W / 2;
    const back = new THREE.Mesh(
      new THREE.PlaneGeometry(NOTE_W, NOTE_H),
      new THREE.MeshBasicMaterial({ map: noteBackTexture(note) }),
    );
    back.rotation.x = Math.PI / 2;
    back.position.set(NOTE_W / 2, -0.001, 0);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(NOTE_W + 0.06, NOTE_H + 0.06), shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(NOTE_W / 2 + 0.04, -0.002, 0.05);
    pivot.add(shadow, back, front);
    stack.add(pivot);
    const jitter = [0.05, -0.04, 0.03, -0.06, 0.04, -0.03, 0.05][i % 7];
    const rest = { angle: 0, x: -NOTE_W / 2, z: 0, y: 0, jitter: 0 };
    return { pivot, jitter, now: { ...rest }, target: { ...rest } };
  });

  const cam = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  return {
    scene,
    stack,
    camera: cam,
    notes: list,
    // Fit the note on screen, leaving room for the arrows and the bottom bar.
    frame(aspect) {
      cam.aspect = aspect;
      const t = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
      const d = Math.max(NOTE_H / (0.62 * 2 * t), NOTE_W / (0.76 * 2 * t * aspect));
      cam.position.set(0, d, d * 0.12);
      cam.lookAt(0, 0, 0);
      cam.updateProjectionMatrix();
    },
  };
}

function noteTexture(note, index, total) {
  const W = 2048;
  const H = 1078;
  return canvasTexture(W, H, (ctx) => {
    const col = note.color;
    const deep = mix(col, '#000000', 0.3);
    drawNotePaper(ctx, W, H, col);

    // Bank name and value.
    ctx.fillStyle = deep;
    ctx.font = '700 60px Georgia, "Times New Roman", serif';
    ctx.fillText('THE BANK', 110, 165);
    ctx.fillStyle = col;
    ctx.textAlign = 'right';
    ctx.font = '700 110px Georgia, "Times New Roman", serif';
    ctx.fillText(`£${note.value}`, W - 110, 185);
    ctx.textAlign = 'left';
    ctx.font = '800 150px Georgia, "Times New Roman", serif';
    ctx.fillText(`£${note.value}`, 110, H - 110);

    drawWindow(ctx, 420, 540, 240, col);

    // The story.
    const x0 = 800;
    const maxW = W - 120 - x0;
    let y = 260;
    ctx.fillStyle = deep;
    ctx.font = '600 38px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillText(`${caseStudy.title.toUpperCase()} · NOTE ${index + 1} OF ${total}`, x0, y);
    const titleSize = note.title.length > 22 ? 70 : 84;
    ctx.fillStyle = COLORS.ink;
    ctx.font = `700 ${titleSize}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    for (const line of wrap(ctx, note.title, maxW)) {
      y += titleSize * 1.12;
      ctx.fillText(line, x0, y);
    }
    y += 34;

    const bottom = H - 175;
    if (note.stats) {
      const colW = maxW / 2;
      const rows = Math.ceil(note.stats.length / 2);
      const rowH = (bottom - y) / rows;
      note.stats.forEach((s, i) => {
        const sx = x0 + (i % 2) * colW;
        const sy = y + Math.floor(i / 2) * rowH;
        ctx.fillStyle = deep;
        ctx.font = '700 70px system-ui, -apple-system, "Segoe UI", sans-serif';
        ctx.fillText(s.value, sx, sy + 66);
        ctx.fillStyle = COLORS.muted;
        ctx.font = '400 34px system-ui, -apple-system, "Segoe UI", sans-serif';
        wrap(ctx, s.label, colW - 30).forEach((line, j) => ctx.fillText(line, sx, sy + 112 + j * 40));
      });
    } else {
      let size = 52;
      let lines;
      do {
        ctx.font = `400 ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
        lines = wrap(ctx, note.body, maxW);
        if (lines.length * size * 1.36 <= bottom - y) break;
        size -= 2;
      } while (size > 28);
      ctx.fillStyle = COLORS.ink;
      lines.forEach((line, i) => ctx.fillText(line, x0, y + size + i * size * 1.36));
    }

    // Small print and serial number.
    ctx.fillStyle = COLORS.muted;
    ctx.font = '600 30px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillText('NOT LEGAL TENDER · A NOTE FROM LARA MOSELEY', x0, H - 105);
    ctx.fillStyle = deep;
    ctx.textAlign = 'right';
    ctx.font = '500 38px ui-monospace, Menlo, monospace';
    ctx.fillText(`PP ${String(index + 1).padStart(6, '0')}`, W - 110, H - 105);
    ctx.textAlign = 'left';
  });
}

// The back of a note, seen once it has been turned over.
function noteBackTexture(note) {
  const W = 1024;
  const H = 539;
  return canvasTexture(W, H, (ctx) => {
    // Turned over, the back is seen upside down, so draw it rotated.
    ctx.translate(W / 2, H / 2);
    ctx.rotate(Math.PI);
    ctx.translate(-W / 2, -H / 2);
    drawNotePaper(ctx, W, H, note.color, 0.5);
    drawWindow(ctx, W / 2, H / 2, 150, note.color);
    ctx.fillStyle = note.color;
    ctx.font = '700 56px Georgia, "Times New Roman", serif';
    ctx.fillText(`£${note.value}`, 60, 100);
    ctx.textAlign = 'right';
    ctx.fillText('THE BANK', W - 60, H - 60);
  });
}

function drawNotePaper(ctx, W, H, col, scale = 1) {
  ctx.fillStyle = mix(col, '#ffffff', 0.85);
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.strokeStyle = col;
  ctx.globalAlpha = 0.12;
  ctx.lineWidth = 2 * scale;
  for (let k = 0; k < 46; k++) {
    ctx.beginPath();
    for (let x = 0; x <= W; x += 12 * scale) {
      const y = (k / 45) * H + Math.sin((x / W) * Math.PI * 4 + k * 0.5) * 22 * scale + Math.sin((x / W) * Math.PI * 11 + k) * 6 * scale;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = col;
  ctx.lineWidth = 12 * scale;
  roundRect(ctx, 28 * scale, 28 * scale, W - 56 * scale, H - 56 * scale, 36 * scale);
  ctx.stroke();
  ctx.lineWidth = 3 * scale;
  roundRect(ctx, 52 * scale, 52 * scale, W - 104 * scale, H - 104 * scale, 24 * scale);
  ctx.stroke();
}

// A round window on the note: a sun over water (no portraits).
function drawWindow(ctx, cx, cy, r, col) {
  const horizon = cy + r * 0.2;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  const sky = ctx.createLinearGradient(0, cy - r, 0, horizon);
  sky.addColorStop(0, '#dfe6ea');
  sky.addColorStop(1, '#fbf3df');
  ctx.fillStyle = sky;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  ctx.fillStyle = COLORS.yellow;
  ctx.beginPath();
  ctx.arc(cx, horizon, r * 0.36, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.deepBlue;
  ctx.fillRect(cx - r, horizon, r * 2, r * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = r / 40;
  for (let k = 0; k < 6; k++) {
    ctx.beginPath();
    const y0 = horizon + r * 0.09 + k * r * 0.13;
    for (let x = cx - r; x <= cx + r; x += 8) {
      const y = y0 + Math.sin((x - cx) / (r / 9) + k) * (r / 34);
      if (x === cx - r) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = col;
  ctx.lineWidth = r / 24;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
}

// =====================================================================
// Paint: textures made of brushstrokes
// =====================================================================
function paintedTexture({ size = 1024, base, colors, strokes = 900, flow, widthRange = [6, 26], alpha = [0.08, 0.3], len = [40, 160], seed = 1 }) {
  const texture = canvasTexture(size, size, (ctx) => {
    const rand = rng(seed);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);
    ctx.lineCap = 'round';
    for (let i = 0; i < strokes; i++) {
      let x = rand() * size;
      let y = rand() * size;
      ctx.strokeStyle = colors[Math.floor(rand() * colors.length)];
      ctx.globalAlpha = alpha[0] + rand() * (alpha[1] - alpha[0]);
      ctx.lineWidth = widthRange[0] + rand() * (widthRange[1] - widthRange[0]);
      ctx.beginPath();
      ctx.moveTo(x, y);
      const steps = Math.ceil((len[0] + rand() * (len[1] - len[0])) / 8);
      for (let s = 0; s < steps; s++) {
        const a = flow(x / size, y / size);
        x += Math.cos(a) * 8;
        y += Math.sin(a) * 8;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

// Brushstrokes spiralling into the middle, like water into a drain.
function swirlTexture(seed, size = 1024) {
  const k = size / 1024;
  return paintedTexture({
    size,
    base: '#f3f2ee',
    colors: ['#ffffff', '#ffffff', '#ffffff', COLORS.mist, '#c7d3da', COLORS.greyBlue, '#6f8797', COLORS.yellow, COLORS.deepBlue, COLORS.peach],
    strokes: 1600,
    flow: (u, v) => Math.atan2(v - 0.5, u - 0.5) + Math.PI / 2 + 0.35,
    widthRange: [8 * k, 34 * k],
    len: [80 * k, 260 * k],
    alpha: [0.12, 0.45],
    seed,
  });
}

function skyTexture() {
  return canvasTexture(1024, 512, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#c9d6de');
    g.addColorStop(0.55, '#eef0ee');
    g.addColorStop(1, '#f7f4ec');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1024, 512);
    const rand = rng(17);
    ctx.lineCap = 'round';
    const palette = ['#ffffff', '#ffffff', '#dfe6ea', COLORS.greyBlue, COLORS.yellow, COLORS.deepBlue, COLORS.peach];
    for (let i = 0; i < 260; i++) {
      let x = rand() * 1024;
      let y = rand() * 340;
      ctx.strokeStyle = palette[Math.floor(rand() * palette.length)];
      ctx.globalAlpha = 0.08 + rand() * 0.25;
      ctx.lineWidth = 8 + rand() * 30;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let s = 0; s < 30; s++) {
        const a = Math.sin(x / 160 + y / 90) * 0.6 - 0.2;
        x += Math.cos(a) * 10;
        y += Math.sin(a) * 10;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  });
}

// =====================================================================
// Building blocks
// =====================================================================
function mat(color, extra = {}) {
  const key = color + JSON.stringify(extra);
  if (!materials.has(key)) materials.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...extra }));
  return materials.get(key);
}

function box(parent, w, h, d, x, y, z, color, extra) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, extra));
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

function cyl(parent, r, h, x, y, z, color) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20), mat(color));
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

function flat(parent, w, d, x, y, z, color) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(color));
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

// A window on a wall facing the street: glass in a frame, sometimes lit.
function windowPane(parent, x, y, z, w, h, lit, glow = '#ffe9bf') {
  box(parent, w + 0.2, h + 0.2, 0.08, x, y, z, '#f7f4ee');
  box(parent, w, h, 0.1, x, y, z + 0.01, lit ? glow : '#b9c9d3', lit ? { emissive: glow, emissiveIntensity: 0.55 } : {});
}

// A tall arched window, glowing with daylight.
function archWindow() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.8, 0);
  shape.lineTo(0.8, 0);
  shape.lineTo(0.8, 2.4);
  shape.absarc(0, 2.4, 0.8, 0, Math.PI, false);
  shape.lineTo(-0.8, 0);
  return new THREE.Mesh(new THREE.ShapeGeometry(shape, 24), new THREE.MeshBasicMaterial({ color: '#fdf7e8' }));
}

// A flat sign (w × h metres) drawn on a canvas W pixels wide.
function sign(w, h, draw, W = 1024) {
  const H = Math.max(32, Math.round((W * h) / w));
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: canvasTexture(W, H, draw) }));
}

function canvasTexture(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAniso;
  return texture;
}

// Solid things cast and catch soft shadows; ghosts, glass and signs don't.
function shadows(scene) {
  scene.traverse((o) => {
    if (o.isMesh && o.material.isMeshStandardMaterial && !o.material.transparent) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
}

function makeBlocked(bounds, obstacles) {
  return (x, z) => {
    if (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ) return true;
    return obstacles.some(
      (o) => x > o.minX - RADIUS && x < o.maxX + RADIUS && z > o.minZ - RADIUS && z < o.maxZ + RADIUS,
    );
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrap(ctx, text, maxWidth) {
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) {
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

// A small seeded random number generator, so the painting is the same every visit.
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Mix two hex colours: t = 0 gives a, t = 1 gives b.
function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (p, s) => (p >> s) & 255;
  const c = (s) => Math.round(ch(pa, s) + (ch(pb, s) - ch(pa, s)) * t);
  return `#${((c(16) << 16) | (c(8) << 8) | c(0)).toString(16).padStart(6, '0')}`;
}

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
}

// Start once everything above is defined.
if (webglAvailable()) {
  start();
} else {
  $('[data-fallback]').hidden = false;
  for (const selector of ['[data-viewport]', '[data-bottom]', '[data-skip]']) {
    const node = $(selector);
    if (node) node.hidden = true;
  }
}
