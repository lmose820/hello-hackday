// The neighbourhood: a rough, explorable 3D street with the Bank on it.
// Walk into the Bank, go to the cashier, and you're handed seven bank notes
// that tell the "Point of panic" case study, shown in close-up.
//
// Rough prototype: simple shapes and placeholder colours until the design step.
// Accessibility: the canvas is decorative (aria-hidden). The header has a
// "Skip to the money" button, every note's text is in the page, and the
// text version of the case study is always one link away.

import * as THREE from 'three';
import { caseStudy, notes } from './bank-content.js';

const root = document.querySelector('[data-world]');
const base = root.dataset.base.endsWith('/') ? root.dataset.base : `${root.dataset.base}/`;
const caseUrl = `${base}${caseStudy.path}`;
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const $ = (selector) => root.querySelector(selector);

const PALETTE = {
  ink: '#1d1b26',
  muted: '#4f4a5c',
  paper: '#fffaf5',
  accent: '#b23a26',
  sea: '#1f5c7a',
  plum: '#5a4a57',
};
const SPEED = 4.2; // metres per second
const RADIUS = 0.3; // how wide the player is, for bumping into things
const NOTE_W = 1.9;
const NOTE_H = 1.0;
let maxAniso = 1;
const materials = new Map(); // shared materials, one per colour

if (webglAvailable()) {
  start();
} else {
  $('[data-fallback]').hidden = false;
  for (const selector of ['[data-viewport]', '[data-bottom]', '[data-skip]']) {
    const node = $(selector);
    if (node) node.hidden = true;
  }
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
  const viewport = $('[data-viewport]');
  const toast = $('[data-status]');
  const guideBtn = $('[data-guide]');
  const fadeEl = $('[data-fade]');
  const skipBtn = $('[data-skip]');
  const noteUi = $('[data-note-ui]');
  const prevBtn = $('[data-prev]');
  const nextBtn = $('[data-next]');
  const countEl = $('[data-count]');
  const textToggle = $('[data-text-toggle]');
  const textEl = $('[data-text]');
  const textLink = $('[data-text-link]');
  const closeBtn = $('[data-close]');

  // ---------- Renderer and camera ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.domElement.setAttribute('aria-hidden', 'true');
  viewport.appendChild(renderer.domElement);
  maxAniso = renderer.capabilities.getMaxAnisotropy();

  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
  const lookAt = new THREE.Vector3();

  // ---------- Places ----------
  const street = buildStreet();
  const bank = buildBank();
  const money = buildMoney();

  // ---------- The player ----------
  const player = makePerson({ shirt: PALETTE.sea, hair: '#2b1d18' });
  const marker = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.42, 32),
    new THREE.MeshBasicMaterial({ color: PALETTE.accent, transparent: true, opacity: 0.9 }),
  );
  marker.rotation.x = -Math.PI / 2;
  marker.visible = false;

  const me = { x: 0, z: 0, facing: Math.PI, target: null, walkT: 0 };
  let world = null;
  let mode = 'walk'; // 'walk' or 'notes'
  let busy = false; // true during a fade, so triggers don't fire twice

  function enter(place, spawn) {
    if (world) world.scene.remove(player.group, marker);
    world = place;
    world.scene.add(player.group, marker);
    me.x = spawn.x;
    me.z = spawn.z;
    me.facing = spawn.facing;
    me.target = null;
    marker.visible = false;
    keys.clear();
    for (const t of world.triggers) t.inside = Math.hypot(t.x - me.x, t.z - me.z) < t.r;
    placePlayer(0);
    moveCamera(0, true);
    updateGuide();
  }

  // ---------- Messages (visible toast, also read by screen readers) ----------
  let toastTimer;
  function say(message) {
    clearTimeout(toastTimer);
    toast.textContent = '';
    // A short pause so screen readers announce repeated messages.
    setTimeout(() => {
      toast.textContent = message;
    }, 30);
    toastTimer = setTimeout(() => {
      toast.textContent = '';
    }, 6000);
  }

  function fade(then) {
    busy = true;
    if (reduceMotion.matches) {
      then();
      busy = false;
      return;
    }
    fadeEl.classList.add('is-on');
    setTimeout(() => {
      then();
      fadeEl.classList.remove('is-on');
      setTimeout(() => {
        busy = false;
      }, 300);
    }, 300);
  }

  // ---------- Moving between places ----------
  function goInside() {
    fade(() => {
      enter(bank, bank.spawn);
      say("You're inside the Bank. Cashier 2 is free.");
    });
  }

  function goOutside() {
    fade(() => {
      enter(street, { x: 0, z: 3.4, facing: 0 });
      say("You're back on the street.");
    });
  }

  function receiveMoney() {
    if (mode === 'notes') return;
    me.target = null;
    keys.clear();
    say('The cashier hands you seven notes.');
    fade(() => openNotes());
  }

  function skipToMoney() {
    if (mode === 'notes') return;
    if (world !== bank) enter(bank, { x: 0, z: -2.6, facing: Math.PI });
    receiveMoney();
  }

  // ---------- Guide button: the next step, for anyone who'd rather not steer ----------
  function updateGuide() {
    if (mode === 'notes') return;
    guideBtn.textContent = world === street ? 'Walk to the Bank' : 'Go to Cashier 2';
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
    marker.visible = false;
  });
  window.addEventListener('keyup', (e) => keys.delete(KEYMAP[e.code]));
  window.addEventListener('blur', () => keys.clear());

  // ---------- Click or tap to walk; swipe between notes ----------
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
    pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(world.clickables, true)[0];
    if (hit) {
      let node = hit.object;
      while (node && !node.userData.action) node = node.parent;
      if (node) {
        const { target, message } = node.userData.action;
        walkTo(target.x, target.z);
        if (message) say(message);
        return;
      }
    }
    if (raycaster.ray.intersectPlane(groundPlane, hitPoint)) walkTo(hitPoint.x, hitPoint.z);
  }

  function walkTo(x, z) {
    const b = world.bounds;
    me.target = { x: clamp(x, b.minX, b.maxX), z: clamp(z, b.minZ, b.maxZ) };
    marker.position.set(me.target.x, 0.03, me.target.z);
    marker.visible = true;
  }

  // ---------- Walking ----------
  function update(dt) {
    let vx = 0;
    let vz = 0;
    let step = SPEED * dt;
    const kx = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
    const kz = (keys.has('down') ? 1 : 0) - (keys.has('up') ? 1 : 0);
    if (kx || kz) {
      const l = Math.hypot(kx, kz);
      vx = kx / l;
      vz = kz / l;
    } else if (me.target) {
      const dx = me.target.x - me.x;
      const dz = me.target.z - me.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.05) {
        me.target = null;
        marker.visible = false;
      } else {
        vx = dx / d;
        vz = dz / d;
        step = Math.min(step, d);
      }
    }

    let moved = false;
    if (vx || vz) {
      const nx = me.x + vx * step;
      const nz = me.z + vz * step;
      if (!world.blocked(nx, me.z)) {
        me.x = nx;
        moved = true;
      }
      if (!world.blocked(me.x, nz)) {
        me.z = nz;
        moved = true;
      }
      if (!moved && me.target) {
        me.target = null; // stuck against something: stop
        marker.visible = false;
      }
      me.facing = Math.atan2(vx, vz);
    }
    placePlayer(dt, moved);

    if (!busy) {
      for (const t of world.triggers) {
        const inside = Math.hypot(t.x - me.x, t.z - me.z) < t.r;
        const entered = inside && !t.inside;
        t.inside = inside;
        if (entered) {
          t.onEnter();
          if (busy) break;
        }
      }
    }
    moveCamera(dt, false);
  }

  function placePlayer(dt, moving = false) {
    if (moving && !reduceMotion.matches) me.walkT += dt * 11;
    else me.walkT = 0;
    player.group.position.set(me.x, Math.abs(Math.sin(me.walkT)) * 0.07, me.z);
    let diff = me.facing - player.group.rotation.y;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    player.group.rotation.y += dt ? diff * Math.min(1, dt * 12) : diff;
  }

  function moveCamera(dt, snap) {
    const o = world.cameraOffset;
    const k = snap ? 1 : 1 - Math.exp(-dt * 5);
    camera.position.lerp(new THREE.Vector3(me.x + o.x, o.y, me.z + o.z), k);
    lookAt.lerp(new THREE.Vector3(me.x, 1.1, me.z - o.lookAhead), k);
    camera.lookAt(lookAt);
  }

  // ---------- Notes (close-up of the money) ----------
  let noteIndex = 0;
  let textOpen = false; // the note's text as a panel, for anyone who wants it larger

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
    fade(() => {
      mode = 'walk';
      root.dataset.mode = 'walk';
      noteUi.hidden = true;
      enter(bank, { x: 0, z: -2.5, facing: 0 });
      say("You're back in the Bank. Walk out to the street whenever you're ready.");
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

  function layoutNotes(snap) {
    money.notes.forEach((n, k) => {
      const rel = k - noteIndex;
      if (rel < 0) {
        n.target = { x: -money.offscreenX, z: 0.2, rz: 0.3, y: 0.02 };
      } else {
        n.target = {
          x: rel * 0.035,
          z: -rel * 0.03,
          rz: rel === 0 ? 0 : n.jitter,
          y: 0.004 * (notes.length - rel),
        };
      }
      if (snap) Object.assign(n.now, n.target);
    });
  }

  function updateNotes(dt) {
    const k = 1 - Math.exp(-dt * 9);
    for (const n of money.notes) {
      for (const key of ['x', 'z', 'rz', 'y']) n.now[key] += (n.target[key] - n.now[key]) * k;
      n.group.position.set(n.now.x, n.now.y, n.now.z);
      n.group.rotation.set(0, n.now.rz, 0);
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
    { x: -15.2, z: 1.6, r: 1.4, onEnter: () => say("The Doughnut Shop isn't open yet. Its story is coming soon.") },
    { x: 17, z: 1.6, r: 1.8, onEnter: () => say('The billboards are going up soon, with feedback from colleagues.') },
  );
  bank.triggers.push(
    { ...bank.cashier, r: 0.8, onEnter: receiveMoney },
    { x: 0, z: 7.3, r: 1.0, onEnter: goOutside },
  );

  // ---------- Resize and render loop ----------
  function resize() {
    const w = viewport.clientWidth;
    const h = viewport.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    money.frame(w / h);
    if (mode === 'notes') layoutNotes(true);
  }
  new ResizeObserver(resize).observe(viewport);

  enter(street, { x: 0, z: 14.5, facing: Math.PI });
  resize();

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    const t = clock.elapsedTime;
    if (!reduceMotion.matches) {
      street.animate(t);
      bank.animate(t);
    }
    if (mode === 'notes') {
      updateNotes(dt);
      renderer.render(money.scene, money.camera);
    } else {
      update(dt);
      renderer.render(world.scene, camera);
    }
  });
}

// =====================================================================
// The street
// =====================================================================
function buildStreet() {
  const scene = new THREE.Scene();
  scene.background = skyTexture();
  scene.fog = new THREE.Fog(0xf0b08f, 40, 95);
  scene.add(new THREE.HemisphereLight(0xfff0e0, 0x7d8a6a, 2.2));
  const sun = new THREE.DirectionalLight(0xffc896, 1.6);
  sun.position.set(-20, 18, 25);
  scene.add(sun);

  const obstacles = [];
  const solid = (minX, maxX, minZ, maxZ) => obstacles.push({ minX, maxX, minZ, maxZ });
  const clickables = [];

  // Ground: grass, pavements and the road.
  flat(scene, 220, 220, 0, 0, 0, '#a9c48a');
  flat(scene, 90, 6, 0, 0.02, 3, '#ddd2c6'); // north pavement, z 0..6
  flat(scene, 90, 7, 0, 0.02, 9.5, '#4d4659'); // road, z 6..13
  flat(scene, 90, 3, 0, 0.02, 14.5, '#ddd2c6'); // south pavement, z 13..16
  for (let x = -42; x <= 42; x += 4) box(scene, 2, 0.02, 0.18, x, 0.04, 9.5, '#fffaf5');
  box(scene, 90, 0.6, 0.4, 0, 0.3, 16.3, '#6f8f5a'); // hedge

  // --- The Bank ---
  const bankG = new THREE.Group();
  scene.add(bankG);
  const stone = '#efe3d3';
  box(bankG, 14, 6.4, 12, 0, 3.2, -6, stone);
  box(bankG, 14.4, 0.4, 12.4, 0, 6.6, -6, '#e2d5c4');
  box(bankG, 9, 0.15, 2.6, 0, 0.075, 1.3, '#e2d5c4');
  box(bankG, 8, 0.3, 1.6, 0, 0.15, 0.8, '#e8dccd');
  for (const x of [-5, -1.8, 1.8, 5]) {
    cyl(bankG, 0.35, 5.6, x, 3.1, 1.0, '#fbf4ea');
    solid(x - 0.35, x + 0.35, 0.65, 1.35);
  }
  box(bankG, 13, 1, 2.4, 0, 6.4, 0.8, stone);
  const bankSign = sign(9, 0.8, (ctx, w, h) => {
    ctx.fillStyle = '#3a2f3f';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f7d9a8';
    ctx.font = '700 58px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('T H E   B A N K', w / 2, h / 2 + 2);
  });
  bankSign.position.set(0, 6.4, 2.01);
  bankG.add(bankSign);
  const pediment = new THREE.Shape();
  pediment.moveTo(-6.7, 0);
  pediment.lineTo(6.7, 0);
  pediment.lineTo(0, 2.3);
  pediment.closePath();
  const ped = new THREE.Mesh(new THREE.ExtrudeGeometry(pediment, { depth: 2.4, bevelEnabled: false }), mat(stone));
  ped.position.set(0, 6.9, -0.4);
  bankG.add(ped);
  box(bankG, 2.4, 3.5, 0.1, 0, 2.05, 0.05, '#4a2f2a'); // door
  box(bankG, 2.8, 0.25, 0.2, 0, 3.9, 0.1, '#c9a68a'); // door lintel
  for (const x of [-3.4, 3.4]) box(bankG, 1.3, 2.2, 0.1, x, 2.8, 0.05, '#9cc3d5');
  solid(-7, 7, -12, 0.2);
  bankG.userData.action = { target: { x: 0, z: 1.6 } };
  clickables.push(bankG);

  // --- The Doughnut Shop (coming soon) ---
  const shopG = new THREE.Group();
  scene.add(shopG);
  box(shopG, 8, 4.4, 7, -17, 2.2, -3.5, '#f6d3dc');
  box(shopG, 8.4, 0.25, 1.4, -17, 3.4, 0.6, '#d9527a');
  box(shopG, 3, 1.8, 0.1, -19, 1.6, 0.05, '#9cc3d5');
  box(shopG, 1.4, 2.6, 0.1, -15.2, 1.3, 0.05, '#7a3e52');
  const shopSign = sign(6.4, 0.8, (ctx, w, h) => {
    ctx.fillStyle = PALETTE.paper;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#a3264f';
    ctx.font = '700 46px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('THE DOUGHNUT SHOP · OPENING SOON', w / 2, h / 2 + 2);
  });
  shopSign.position.set(-17, 4.0, 0.02);
  shopG.add(shopSign);
  const doughnut = new THREE.Group();
  doughnut.add(new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.6, 20, 48), mat('#d9a066')));
  const icing = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.63, 20, 48, Math.PI), mat('#f08bb0'));
  doughnut.add(icing);
  doughnut.position.set(-17, 6.6, -3);
  shopG.add(doughnut);
  solid(-21, -13, -7, 0.2);
  shopG.userData.action = { target: { x: -15.2, z: 1.6 } };
  clickables.push(shopG);

  // --- The billboards (coming soon) ---
  const boardsG = new THREE.Group();
  scene.add(boardsG);
  const boards = [
    { x: 13.8, z: -2, h: 3.2, rot: 0.3, color: '#6b4391', lines: ['WHAT', 'COLLEAGUES SAY'] },
    { x: 17.5, z: -4.5, h: 5, rot: 0, color: '#c0587e', lines: ['COMING', 'SOON'] },
    { x: 21.2, z: -2, h: 3.6, rot: -0.3, color: '#227a76', lines: ['FEEDBACK', 'SQUARE'] },
  ];
  for (const b of boards) {
    cyl(boardsG, 0.12, b.h, b.x, b.h / 2, b.z, '#3a2f3f');
    const board = sign(3.6, 2, (ctx, w, h) => {
      ctx.fillStyle = b.color;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#fffaf5';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '800 96px system-ui, sans-serif';
      b.lines.forEach((line, i) => ctx.fillText(line, w / 2, h / 2 + (i - (b.lines.length - 1) / 2) * 120));
    });
    board.position.set(b.x, b.h + 1, b.z);
    board.rotation.y = b.rot;
    boardsG.add(board);
    solid(b.x - 0.2, b.x + 0.2, b.z - 0.2, b.z + 0.2);
  }
  boardsG.userData.action = { target: { x: 17, z: 1.6 } };
  clickables.push(boardsG);

  // --- Neighbours, skyline, trees and lamps ---
  const houses = [
    { x: -28, color: '#e8c9a8' },
    { x: 28, color: '#c9d8e0' },
  ];
  for (const hse of houses) {
    box(scene, 7, 4, 6, hse.x, 2, -3.5, hse.color);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(5.2, 2.4, 4), mat('#8a5a5a'));
    roof.position.set(hse.x, 5.2, -3.5);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1, 1, 0.85);
    scene.add(roof);
    box(scene, 1.2, 2.2, 0.1, hse.x, 1.1, -0.45, '#6a4a3a');
    solid(hse.x - 3.5, hse.x + 3.5, -6.5, -0.5);
  }
  const skyline = [
    [-34, 10, '#7b6382'], [-24, 14, '#8d6f8c'], [-12, 9, '#7b6382'], [-3, 12, '#93768f'],
    [8, 15, '#7b6382'], [18, 10, '#8d6f8c'], [29, 13, '#7b6382'], [38, 9, '#93768f'],
  ];
  for (const [x, h, color] of skyline) box(scene, 8, h, 6, x, h / 2, -24, color);

  for (const x of [-10, 10, -24, 24]) {
    cyl(scene, 0.18, 1.6, x, 0.8, 4.8, '#6b4a35');
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.2, 1), mat('#5f8f4e', { flatShading: true }));
    crown.position.set(x, 2.4, 4.8);
    scene.add(crown);
    solid(x - 0.4, x + 0.4, 4.4, 5.2);
  }
  for (const x of [-4.5, 4.5, -20, 20]) {
    cyl(scene, 0.08, 3.6, x, 1.8, 5.4, '#3a2f3f');
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.25, 16, 12),
      new THREE.MeshStandardMaterial({ color: '#ffe2a8', emissive: '#ffcf7a', emissiveIntensity: 0.8 }),
    );
    lamp.position.set(x, 3.7, 5.4);
    scene.add(lamp);
    solid(x - 0.15, x + 0.15, 5.25, 5.55);
  }

  const bounds = { minX: -25.5, maxX: 25.5, minZ: 0.5, maxZ: 15.6 };
  return {
    scene,
    clickables,
    triggers: [],
    bounds,
    door: { x: 0, z: 1.6 },
    cameraOffset: { x: 0, y: 9, z: 14, lookAhead: 4 },
    blocked: makeBlocked(bounds, obstacles),
    animate(t) {
      doughnut.rotation.y = Math.sin(t * 0.6) * 0.5;
    },
  };
}

// =====================================================================
// Inside the Bank: cashiers' counter and a waiting area
// =====================================================================
function buildBank() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#2e2533');
  scene.add(new THREE.HemisphereLight(0xfff3e6, 0x9a8070, 2.2));
  const light = new THREE.DirectionalLight(0xfff0dd, 1.3);
  light.position.set(4, 12, 8);
  scene.add(light);

  const obstacles = [];
  const solid = (minX, maxX, minZ, maxZ) => obstacles.push({ minX, maxX, minZ, maxZ });
  const clickables = [];

  // Floor and walls (the front is open, like a dolls' house, so you can see in).
  const floorTex = canvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = '#efe3d3';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#e0c7b5';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillRect(128, 128, 128, 128);
  });
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(10, 8);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 16), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.7 }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const wall = '#f3e2d0';
  box(scene, 20.6, 5, 0.3, 0, 2.5, -8.15, wall);
  box(scene, 0.3, 5, 16, -10.15, 2.5, 0, wall);
  box(scene, 0.3, 5, 16, 10.15, 2.5, 0, wall);
  box(scene, 20.6, 1.2, 0.34, 0, 0.6, -8.12, '#c9a68a');
  box(scene, 0.34, 1.2, 16, -10.12, 0.6, 0, '#c9a68a');
  box(scene, 0.34, 1.2, 16, 10.12, 0.6, 0, '#c9a68a');
  box(scene, 8.4, 0.8, 0.3, -5.8, 0.4, 8.0, wall); // low front walls either side of the door
  box(scene, 8.4, 0.8, 0.3, 5.8, 0.4, 8.0, wall);

  // Cashiers' counter with glass screens.
  const counterG = new THREE.Group();
  scene.add(counterG);
  box(counterG, 16, 1.1, 1, 0, 0.55, -5, '#7a4b5c');
  box(counterG, 16.2, 0.08, 1.2, 0, 1.14, -5, '#e9dccb');
  for (const x of [-8, -2.5, 2.5, 8]) box(counterG, 0.08, 1.6, 0.08, x, 1.98, -5.3, '#c9a68a');
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 1.5),
    new THREE.MeshStandardMaterial({ color: '#bfe0ee', transparent: true, opacity: 0.2, side: THREE.DoubleSide }),
  );
  glass.position.set(0, 1.95, -5.3);
  counterG.add(glass);
  const cashierSign = sign(16, 0.6, (ctx, w, h) => {
    ctx.fillStyle = '#3a2f3f';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f7d9a8';
    ctx.font = '700 48px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    [0.1875, 0.5, 0.8125].forEach((f, i) => ctx.fillText(`CASHIER ${i + 1}`, w * f, h / 2 + 2));
  }, 2048);
  cashierSign.position.set(0, 3.1, -5.3);
  counterG.add(cashierSign);
  solid(-8.2, 8.2, -5.6, -4.4);

  // Tellers behind the counter.
  const tellers = ['#227a76', '#c0587e', '#b5601f'].map((shirt, i) => {
    const t = makePerson({ shirt, hair: ['#4a3426', '#1d1b26', '#8a5a3c'][i] });
    t.group.position.set((i - 1) * 5, 0, -6.3);
    counterG.add(t.group);
    return t;
  });
  const bubble = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: canvasTexture(512, 160, (ctx) => {
        ctx.fillStyle = '#fffaf5';
        roundRect(ctx, 8, 8, 496, 120, 40);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(230, 126);
        ctx.lineTo(256, 156);
        ctx.lineTo(282, 126);
        ctx.fill();
        ctx.fillStyle = PALETTE.ink;
        ctx.font = '700 52px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Next, please!', 256, 70);
      }),
    }),
  );
  bubble.scale.set(2.4, 0.75, 1);
  bubble.position.set(0, 2.55, -6.1);
  scene.add(bubble);
  counterG.userData.action = { target: { x: 0, z: -3.7 } };
  clickables.push(counterG);

  const spot = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.5, 32), new THREE.MeshBasicMaterial({ color: PALETTE.accent }));
  spot.rotation.x = -Math.PI / 2;
  spot.position.set(0, 0.02, -3.7);
  scene.add(spot);

  // "Now serving" display and a clock on the back wall.
  const display = sign(4.2, 1, (ctx, w, h) => {
    ctx.fillStyle = '#1d1b26';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f7b267';
    ctx.font = '700 44px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('NOW SERVING', w / 2, h * 0.32);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('A042 → CASHIER 2', w / 2, h * 0.7);
  });
  display.position.set(-6.2, 3.6, -7.98);
  scene.add(display);
  const clockFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.55, 40),
    new THREE.MeshBasicMaterial({
      map: canvasTexture(256, 256, (ctx) => {
        ctx.fillStyle = '#fffaf5';
        ctx.beginPath();
        ctx.arc(128, 128, 124, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#3a2f3f';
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
  clockFace.position.set(6.2, 3.7, -7.98);
  scene.add(clockFace);

  // Waiting area: two rows of chairs facing the counter, with customers waiting.
  for (const z of [1.5, 3.3]) {
    for (let i = 0; i < 5; i++) {
      const x = -8.6 + i * 1.1;
      box(scene, 0.7, 0.42, 0.6, x, 0.21, z, PALETTE.plum);
      box(scene, 0.9, 0.12, 0.8, x, 0.48, z, '#c0587e');
      box(scene, 0.9, 0.8, 0.1, x, 0.9, z + 0.4, '#c0587e');
    }
  }
  solid(-9.2, -3.9, 0.95, 3.85);
  const waiting = [
    { x: -8.6, z: 1.5, shirt: '#94701c', hair: '#1d1b26' },
    { x: -6.4, z: 1.5, shirt: '#2f7a45', hair: '#c9a06a' },
    { x: -7.5, z: 3.3, shirt: '#6b4391', hair: '#4a3426' },
    { x: -4.2, z: 3.3, shirt: '#25578f', hair: '#8a5a3c' },
  ];
  for (const w of waiting) {
    const p = makePerson({ shirt: w.shirt, hair: w.hair, seated: true });
    p.group.position.set(w.x, 0, w.z);
    p.group.rotation.y = Math.PI;
    scene.add(p.group);
  }
  const waitSign = sign(3, 0.9, (ctx, w, h) => {
    ctx.fillStyle = PALETTE.sea;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 46px system-ui, sans-serif';
    ctx.fillText('WAITING AREA', w / 2, h * 0.36);
    ctx.font = '400 32px system-ui, sans-serif';
    ctx.fillText('Please take a seat', w / 2, h * 0.72);
  });
  waitSign.position.set(-9.98, 2.6, 2.4);
  waitSign.rotation.y = Math.PI / 2;
  scene.add(waitSign);

  // Plants, a ticket machine and a queue line.
  for (const [x, z] of [[-9.2, -3.6], [9.2, -3.6], [9.2, 6.8]]) {
    cyl(scene, 0.35, 0.7, x, 0.35, z, '#8a5a3c');
    const leaves = new THREE.Mesh(new THREE.IcosahedronGeometry(0.7, 1), mat('#5f8f4e', { flatShading: true }));
    leaves.position.set(x, 1.2, z);
    scene.add(leaves);
    solid(x - 0.5, x + 0.5, z - 0.5, z + 0.5);
  }
  box(scene, 0.6, 1.4, 0.5, 2.6, 0.7, 6.2, PALETTE.plum);
  box(scene, 0.4, 0.3, 0.02, 2.6, 1.15, 5.94, '#9cc3d5');
  solid(2.25, 2.95, 5.9, 6.5);
  for (const z of [-3, -1, 1]) {
    cyl(scene, 0.06, 1, 3.2, 0.5, z, '#c9a68a');
    solid(3.1, 3.3, z - 0.1, z + 0.1);
  }
  for (const z of [-2, 0]) {
    const rope = cyl(scene, 0.035, 2, 3.2, 0.9, z, PALETTE.accent);
    rope.rotation.x = Math.PI / 2;
  }

  // Door mat at the way out.
  const mat2 = sign(2.4, 1, (ctx, w, h) => {
    ctx.fillStyle = '#7a4b5c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f7d9a8';
    ctx.font = '700 64px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('WAY OUT ↓', w / 2, h / 2);
  });
  mat2.rotation.x = -Math.PI / 2;
  mat2.position.set(0, 0.02, 7.2);
  scene.add(mat2);

  const bounds = { minX: -9.6, maxX: 9.6, minZ: -7.5, maxZ: 7.7 };
  return {
    scene,
    clickables,
    triggers: [],
    bounds,
    cashier: { x: 0, z: -3.7 },
    spawn: { x: 0, z: 5.9, facing: Math.PI },
    cameraOffset: { x: 0, y: 6.8, z: 8.5, lookAhead: 2.5 },
    blocked: makeBlocked(bounds, obstacles),
    animate(t) {
      tellers.forEach((teller, i) => {
        teller.group.rotation.y = Math.sin(t * 0.8 + i * 2) * 0.15;
      });
      bubble.position.y = 2.55 + Math.sin(t * 2) * 0.05;
      const s = 1 + Math.sin(t * 3) * 0.08;
      spot.scale.set(s, s, s);
    },
  };
}

// =====================================================================
// The money: seven notes lying on the counter, seen close up
// =====================================================================
function buildMoney() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#2b2230');
  scene.add(new THREE.HemisphereLight(0xfff3e6, 0x6a5040, 2.4));

  const woodTex = canvasTexture(512, 512, (ctx) => {
    ctx.fillStyle = '#7d5238';
    ctx.fillRect(0, 0, 512, 512);
    let seed = 7;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < 90; i++) {
      ctx.strokeStyle = rand() > 0.5 ? 'rgba(60,35,22,0.25)' : 'rgba(170,120,80,0.18)';
      ctx.lineWidth = 1 + rand() * 4;
      const y = rand() * 512;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(170, y + rand() * 16 - 8, 340, y + rand() * 16 - 8, 512, y);
      ctx.stroke();
    }
  });
  woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping;
  woodTex.repeat.set(3, 3);
  const table = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshBasicMaterial({ map: woodTex }));
  table.rotation.x = -Math.PI / 2;
  scene.add(table);

  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false });
  const list = notes.map((note, i) => {
    const group = new THREE.Group();
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(NOTE_W, NOTE_H),
      new THREE.MeshBasicMaterial({ map: noteTexture(note, i, notes.length) }),
    );
    face.rotation.x = -Math.PI / 2;
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(NOTE_W + 0.04, NOTE_H + 0.04), shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(0.03, -0.001, 0.04);
    group.add(shadow, face);
    scene.add(group);
    const jitter = [0.05, -0.04, 0.03, -0.06, 0.04, -0.03, 0.05][i % 7];
    return { group, jitter, now: { x: 0, y: 0, z: 0, rz: 0 }, target: { x: 0, y: 0, z: 0, rz: 0 } };
  });

  const cam = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  const money = {
    scene,
    camera: cam,
    notes: list,
    offscreenX: 6,
    // Fit the note on screen, leaving room for the arrows and the bottom bar.
    frame(aspect) {
      cam.aspect = aspect;
      const t = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
      const d = Math.max(NOTE_H / (0.62 * 2 * t), NOTE_W / (0.76 * 2 * t * aspect));
      cam.position.set(0, d, d * 0.12);
      cam.lookAt(0, 0, 0);
      cam.updateProjectionMatrix();
      money.offscreenX = d * t * aspect + NOTE_W * 1.5;
    },
  };
  return money;
}

function noteTexture(note, index, total) {
  const W = 2048;
  const H = 1078;
  return canvasTexture(W, H, (ctx) => {
    const col = note.color;
    const deep = mix(col, '#000000', 0.3);

    // Paper and wave pattern.
    ctx.fillStyle = mix(col, '#ffffff', 0.85);
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.12;
    ctx.lineWidth = 2;
    for (let k = 0; k < 46; k++) {
      ctx.beginPath();
      for (let x = 0; x <= W; x += 12) {
        const y = (k / 45) * H + Math.sin((x / W) * Math.PI * 4 + k * 0.5) * 22 + Math.sin((x / W) * Math.PI * 11 + k) * 6;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();

    // Borders.
    ctx.strokeStyle = col;
    ctx.lineWidth = 12;
    roundRect(ctx, 28, 28, W - 56, H - 56, 36);
    ctx.stroke();
    ctx.lineWidth = 3;
    roundRect(ctx, 52, 52, W - 104, H - 104, 24);
    ctx.stroke();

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

    // Round window: a sunset over water (no portraits).
    const cx = 420;
    const cy = 540;
    const r = 240;
    const horizon = cy + r * 0.2;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    const sky = ctx.createLinearGradient(0, cy - r, 0, horizon);
    sky.addColorStop(0, '#5b4a8a');
    sky.addColorStop(0.6, '#c0587e');
    sky.addColorStop(1, '#f4845f');
    ctx.fillStyle = sky;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.fillStyle = '#f7b267';
    ctx.beginPath();
    ctx.arc(cx, horizon, r * 0.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1f5c7a';
    ctx.fillRect(cx - r, horizon, r * 2, r * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 6;
    for (let k = 0; k < 6; k++) {
      ctx.beginPath();
      const y0 = horizon + 22 + k * 32;
      for (let x = cx - r; x <= cx + r; x += 8) {
        const y = y0 + Math.sin((x - cx) / 26 + k) * 7;
        if (x === cx - r) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = col;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    // The story.
    const x0 = 800;
    const maxW = W - 120 - x0;
    let y = 260;
    ctx.fillStyle = deep;
    ctx.font = '600 38px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillText(`${caseStudy.title.toUpperCase()} · NOTE ${index + 1} OF ${total}`, x0, y);
    const titleSize = note.title.length > 22 ? 70 : 84;
    ctx.fillStyle = PALETTE.ink;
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
        ctx.fillStyle = PALETTE.muted;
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
      ctx.fillStyle = PALETTE.ink;
      lines.forEach((line, i) => ctx.fillText(line, x0, y + size + i * size * 1.36));
    }

    // Small print and serial number.
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '600 30px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillText('NOT LEGAL TENDER · A NOTE FROM LARA MOSELEY', x0, H - 105);
    ctx.fillStyle = deep;
    ctx.textAlign = 'right';
    ctx.font = '500 38px ui-monospace, Menlo, monospace';
    ctx.fillText(`PP ${String(index + 1).padStart(6, '0')}`, W - 110, H - 105);
    ctx.textAlign = 'left';
  });
}

// =====================================================================
// Building blocks
// =====================================================================
function mat(color, extra = {}) {
  const key = color + JSON.stringify(extra);
  if (!materials.has(key)) materials.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra }));
  return materials.get(key);
}

function box(parent, w, h, d, x, y, z, color) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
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

// A flat sign (w × h metres) drawn on a canvas.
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

function makePerson({ shirt, skin = '#e8b9a0', hair = '#3b2a24', seated = false }) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, seated ? 0.3 : 0.62, 4, 12), mat(shirt));
  body.position.y = seated ? 0.95 : 0.76;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 16), mat(skin));
  head.position.y = 1.62;
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.255, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(hair));
  hairCap.position.y = 1.64;
  hairCap.rotation.x = -0.25;
  group.add(body, head, hairCap);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), mat('#1d1b26'));
    eye.position.set(side * 0.085, 1.65, 0.21);
    group.add(eye);
  }
  if (seated) box(group, 0.5, 0.2, 0.55, 0, 0.58, 0.3, '#3b3346');
  const blob = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18, depthWrite: false }),
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.03;
  group.add(blob);
  return { group, body, head };
}

function makeBlocked(bounds, obstacles) {
  return (x, z) => {
    if (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ) return true;
    return obstacles.some(
      (o) => x > o.minX - RADIUS && x < o.maxX + RADIUS && z > o.minZ - RADIUS && z < o.maxZ + RADIUS,
    );
  };
}

function skyTexture() {
  return canvasTexture(2, 512, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#5b4a8a');
    g.addColorStop(0.45, '#c0587e');
    g.addColorStop(0.75, '#f4845f');
    g.addColorStop(1, '#f7b267');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 2, 512);
  });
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
