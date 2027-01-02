// 3D lamb candles: the lamb outline extruded into a thick, rounded candle.
//   createPreview(el)  one candle you can turn, for the builder
//   createParade(el)   everyone's candles in a row, for the viewer
// Both fall back to flat SVG when WebGL or three.js is unavailable.

import { LAMB_PATH, BOX } from './lamb-path.js';
import { faceSVG, lambSVG, candleScale, sampleJump, JUMP_MS } from './candle.js';

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
const FLAME_URL = new URL('../assets/flame.png', import.meta.url).href;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

let threePromise = null;
function loadThree() {
  if (!threePromise) {
    threePromise = (async () => {
      const probe = document.createElement('canvas');
      if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) return null;
      return import(THREE_URL);
    })().catch(err => { console.warn('3D unavailable:', err); return null; });
  }
  return threePromise;
}

// ---------- shared pieces ----------

/** SVG path (M L H V C Z only) -> THREE shapes, flipping y so the lamb stands upright. */
function pathToShapes(THREE, d) {
  const tokens = d.match(/[MLHVCZ]|-?\d*\.?\d+(?:e-?\d+)?/g);
  const shapes = [], Y = v => BOX.h - v;
  let i = 0, cmd = '', shape = null, x = 0, y = 0;
  const num = () => +tokens[i++];
  while (i < tokens.length) {
    if (/[MLHVCZ]/.test(tokens[i])) cmd = tokens[i++];
    switch (cmd) {
      case 'M': shape = new THREE.Shape(); shapes.push(shape); x = num(); y = num(); shape.moveTo(x, Y(y)); cmd = 'L'; break;
      case 'L': x = num(); y = num(); shape.lineTo(x, Y(y)); break;
      case 'H': x = num(); shape.lineTo(x, Y(y)); break;
      case 'V': y = num(); shape.lineTo(x, Y(y)); break;
      case 'C': {
        const x1 = num(), y1 = num(), x2 = num(), y2 = num(); x = num(); y = num();
        shape.bezierCurveTo(x1, Y(y1), x2, Y(y2), x, Y(y));
        break;
      }
      case 'Z': shape?.closePath(); cmd = ''; break;
      default: i++;
    }
  }
  return shapes;
}

const kits = new WeakMap();
/** Geometry, flame texture and face-texture cache, built once per THREE module. */
function kit(THREE) {
  if (kits.has(THREE)) return kits.get(THREE);
  const geometry = new THREE.ExtrudeGeometry(pathToShapes(THREE, LAMB_PATH), {
    depth: 14, bevelEnabled: true, bevelThickness: 4, bevelSize: 2.4, bevelSegments: 5, curveSegments: 24,
  });
  geometry.computeBoundingBox();
  const bb = geometry.boundingBox;
  const cx = (bb.min.x + bb.max.x) / 2, floor = bb.min.y;
  geometry.translate(-cx, -floor, -7);        // origin: between the feet
  const height = bb.max.y - bb.min.y;
  const flamePos = { x: 96.5 - cx, y: BOX.h - 21 - floor };   // flame centre in Figma coords

  const flameTexture = new THREE.TextureLoader().load(FLAME_URL);
  flameTexture.colorSpace = THREE.SRGBColorSpace;

  const faces = new Map();
  function faceTexture(c) {
    const key = [c.p, c.c, c.size, c.lw, c.px, c.pos].join('|');
    if (faces.has(key)) return faces.get(key);
    const canvas = document.createElement('canvas');
    canvas.width = BOX.w * 4; canvas.height = BOX.h * 4;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.repeat.set(1 / BOX.w, 1 / BOX.h);     // cap UVs are in Figma units
    tex.anisotropy = 4;
    const img = new Image();
    img.onload = () => { canvas.getContext('2d').drawImage(img, 0, 0); tex.needsUpdate = true; };
    img.src = `data:image/svg+xml,${encodeURIComponent(faceSVG(c))}`;
    if (faces.size > 60) faces.delete(faces.keys().next().value);
    faces.set(key, tex);
    return tex;
  }

  const k = { geometry, height, flamePos, flameTexture, faceTexture };
  kits.set(THREE, k);
  return k;
}

/** One candle: outer group (position/scale), roll group, spin group (yaw) with mesh and flame. */
function makeCandle(THREE, c) {
  const { geometry, flamePos, flameTexture, faceTexture } = kit(THREE);
  const face = new THREE.MeshStandardMaterial({ map: faceTexture(c), roughness: .6, transparent: true });
  const side = new THREE.MeshStandardMaterial({ color: c.c, roughness: .5, transparent: true });
  const mesh = new THREE.Mesh(geometry, [face, side]);
  const flame = new THREE.Sprite(new THREE.SpriteMaterial({
    map: flameTexture, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
  }));
  flame.position.set(flamePos.x, flamePos.y, 0);
  const spin = new THREE.Group(); spin.add(mesh, flame);
  const roll = new THREE.Group(); roll.add(spin);
  const root = new THREE.Group(); root.add(roll);
  return {
    root, roll, spin, mesh, flame,
    materials: [face, side, flame.material],
    phase: Math.random() * Math.PI * 2,
    yaw: 0, vel: 0,
    setCandle(next) { face.map = faceTexture(next); side.color.set(next.c); face.needsUpdate = true; },
    setOpacity(o) { this.materials.forEach(m => { m.opacity = o; }); root.visible = o > .01; },
    flicker(t) {
      const f = reduceMotion ? 1 : 1 + Math.sin(t * 9 + this.phase) * .04 + Math.sin(t * 13.7 + this.phase) * .03;
      flame.scale.set(30 * (2 - f), 38 * f, 1);
    },
    dispose() { face.dispose(); side.dispose(); flame.material.dispose(); },
  };
}

function makeRenderer(THREE, container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff4ea, 0x3a2a24, 2.2));
  const key = new THREE.DirectionalLight(0xffffff, 1.5);
  key.position.set(-.5, .8, 1);
  scene.add(key);
  return { renderer, scene };
}

/** Tilt a candle around the middle of its body (not its feet), so a somersault stays in place. */
function setRoll(item, angle, height) {
  const pivot = height * .45;
  item.roll.rotation.z = angle;
  item.roll.position.set(Math.sin(angle) * pivot, (1 - Math.cos(angle)) * pivot, 0);
}

/** Horizontal drag turns a candle; it keeps some momentum when let go. */
function dragToTurn(el, pick) {
  let drag = null;
  el.addEventListener('pointerdown', e => {
    const item = pick(e); if (!item) return;
    drag = { item, x: e.clientX, start: item.yaw };
    item.vel = 0;
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', e => {
    if (!drag) return;
    const next = drag.start + (e.clientX - drag.x) * .012;
    drag.item.vel = next - drag.item.yaw;
    drag.item.yaw = next;
  });
  const end = () => { drag = null; };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  return item => drag?.item === item;
}

/** Run fn every frame while el is on screen. */
function loopWhileVisible(el, fn) {
  let visible = false, raf = 0;
  const tick = now => { fn(now / 1000); raf = requestAnimationFrame(tick); };
  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && !visible) { visible = true; raf = requestAnimationFrame(tick); }
    if (!entry.isIntersecting && visible) { visible = false; cancelAnimationFrame(raf); }
  }).observe(el);
}

// ---------- builder preview ----------

export async function createPreview(container) {
  const THREE = await loadThree();
  if (!THREE) return flatPreview(container);

  const { renderer, scene } = makeRenderer(THREE, container);
  const { height } = kit(THREE);
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 5000);
  const glow = new THREE.PointLight(0xffd59a, 1, 0, 0);
  scene.add(glow);

  let candle = null, jump = null;
  const MAX = candleScale(1);

  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    // the biggest candle fills ~72% of the height and never overflows the width
    const viewH = Math.max(height * MAX / .72, (BOX.w * MAX / .7) / (w / h));
    // phone: feet sit 15% above the bottom of the dark stage.
    // tall stage (desktop): the width is the limit, so centre candle and flame instead,
    // and let the canvas bleed past the stage so a somersault is not cut off.
    const tall = viewH > height * MAX / .72 * 1.05;
    const centre = tall ? height * .62 : viewH * .35;
    const bx = tall ? 48 : 0, by = tall ? 96 : 0, cw = w + 2 * bx, ch = h + 2 * by;
    Object.assign(renderer.domElement.style, { left: `${-bx}px`, top: `${-by}px`, width: `${cw}px`, height: `${ch}px` });
    renderer.setSize(cw, ch, false);
    camera.aspect = cw / ch;
    camera.position.set(0, centre, viewH * ch / h / 2 / Math.tan(15 * Math.PI / 180));
    camera.lookAt(0, centre, 0);
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(container);
  resize();

  const isDragging = dragToTurn(container, () => candle);

  loopWhileVisible(container, t => {
    if (!candle) return;
    if (!isDragging(candle)) { candle.vel *= .94; candle.yaw += candle.vel; }
    let lift = 0, roll = 0, sx = 1, sy = 1, turn = 0;
    if (jump) {
      const p = (performance.now() - jump.start) / JUMP_MS;
      if (p >= 1) jump = null;
      else ({ lift, roll, sx, sy, turn } = sampleJump(jump.mood, p));
    }
    const sway = reduceMotion ? 0 : Math.sin(t * .7) * .5;
    candle.spin.rotation.y = candle.yaw + sway + turn;
    candle.spin.rotation.x = reduceMotion ? 0 : Math.sin(t * .45) * .06;
    setRoll(candle, -roll * Math.PI / 180, height);
    candle.roll.scale.set(sx, sy, 1);
    candle.root.position.y = -lift / 147 * height * .45;
    candle.flicker(t);
    glow.position.set(30, height * 1.1 + candle.root.position.y, 40);
    glow.intensity = 1.2;
    renderer.render(scene, camera);
  });

  return {
    update(c) {
      if (!candle) { candle = makeCandle(THREE, c); scene.add(candle.root); }
      else candle.setCandle(c);
      candle.root.scale.setScalar(candleScale(c.len));
    },
    jump(mood) { if (!reduceMotion) jump = { mood, start: performance.now() }; },
  };
}

function flatPreview(container) {
  const el = document.createElement('div');
  el.className = 'flat-lamb';
  container.appendChild(el);
  return {
    update(c) { el.innerHTML = lambSVG(c); el.style.height = `${70 * candleScale(c.len) / candleScale(1)}%`; },
    jump() {},
  };
}

// ---------- viewer parade ----------

const easeInOut = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

export async function createParade(container) {
  const THREE = await loadThree();
  if (!THREE) return flatParade(container);

  const { renderer, scene } = makeRenderer(THREE, container);
  const { height: LAMB_H } = kit(THREE);
  const camera = new THREE.PerspectiveCamera(30, 1, 10, 20000);
  const items = new Map();       // id -> candle object
  let list = [], index = 0;      // candles in order, and which one is in the middle
  let W = 0, H = 0, head = 0, base = 1, side = 1;
  let anim = null;

  function resize() {
    W = container.clientWidth; H = container.clientHeight;
    if (!W || !H) return;
    // the canvas reaches up over the title, so a jump is not cut off at the edge
    head = Math.max(0, Math.round(container.getBoundingClientRect().top + scrollY));
    const full = H + head, canvas = renderer.domElement;
    canvas.style.top = `${-head}px`;
    canvas.style.height = `${full}px`;
    renderer.setSize(W, full, false);
    camera.aspect = W / full;
    // world units = CSS pixels on the z=0 plane; feet sit 12% above the bottom
    const centre = full / 2 - H * .12;
    camera.position.set(0, centre, full / 2 / Math.tan(15 * Math.PI / 180));
    camera.lookAt(0, centre, 0);
    camera.updateProjectionMatrix();
    // height of a full-size middle lamb; wide screens leave more air for the jump
    const centreH = Math.min(H * (W > H * 1.6 ? .54 : .6), W * .42 * LAMB_H / BOX.w);
    base = centreH / LAMB_H / candleScale(1) * 1.15;
    side = Math.max(centreH * .95, Math.min(W * .3, centreH * 1.4));
    layout();
  }

  // slot o: 0 = middle, o > 0 waiting on the left, o < 0 already seen on the right
  const visibleSides = () => Math.min(6, 1 + Math.ceil((W / 2 - side) / (side * .72)));
  function slot(o, c) {
    const a = Math.abs(o), n = visibleSides();
    const s = (o === 0 ? 1 : .73 * Math.pow(.9, a - 1)) * base * candleScale(c.len);
    const x = o === 0 ? 0 : -Math.sign(o) * (side + (a - 1) * side * .72);
    const alpha = o === 0 ? 1 : (a <= n ? .5 * Math.pow(.75, a - 1) : 0);
    return { x, s, alpha };
  }

  /** How much of the full jump height fits under the top of the page (1 = all of it). */
  function jumpRoom(s) {
    const top = LAMB_H * s * 1.35, highest = 155 / 147 * LAMB_H * s;
    return Math.min(1, Math.max(.3, (H * .88 + head - top) / highest));
  }

  function itemFor(c) {
    let item = items.get(c.id);
    if (!item) { item = makeCandle(THREE, c); item.id = c.id; items.set(c.id, item); scene.add(item.root); }
    return item;
  }
  function place(item, p) {
    item.root.position.set(p.x, p.y || 0, 0);
    item.root.scale.setScalar(p.s);
    item.setOpacity(p.alpha);
  }
  function inWindow(i, centre) { return Math.abs(i - centre) <= visibleSides() + 1; }

  /** Put every candle in its slot for the current index, dropping ones far away. */
  function layout() {
    if (anim) return;
    const keep = new Set();
    list.forEach((c, i) => {
      if (!inWindow(i, index)) return;
      const item = itemFor(c); keep.add(c.id);
      setRoll(item, 0, LAMB_H); item.roll.scale.set(1, 1, 1);
      place(item, slot(i - index, c));
    });
    for (const [id, item] of items) if (!keep.has(id)) { scene.remove(item.root); item.dispose(); items.delete(id); }
  }

  addEventListener('resize', resize);          // the space above can change on its own
  new ResizeObserver(resize).observe(container);
  resize();

  // drag the candle under the finger (or the middle one) to turn it
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const isDragging = dragToTurn(container, e => {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const meshes = [...items.values()].filter(it => it.root.visible).map(it => it.mesh);
    const hit = ray.intersectObjects(meshes, false)[0];
    if (hit) return [...items.values()].find(it => it.mesh === hit.object);
    const middle = list[index];
    return middle ? items.get(middle.id) : null;
  });

  loopWhileVisible(container, t => {
    if (anim) stepAnimation();
    for (const item of items.values()) {
      if (!isDragging(item)) { item.vel *= .94; item.yaw += item.vel; }
      const sway = reduceMotion ? 0 : Math.sin(t * .6 + item.phase) * .35;
      item.spin.rotation.y = item.yaw + sway + (item.turn || 0);
      item.spin.rotation.x = reduceMotion ? 0 : Math.sin(t * .45 + item.phase) * .05;
      item.flicker(t);
    }
    renderer.render(scene, camera);
  });

  function stepAnimation() {
    const p = Math.min(1, (performance.now() - anim.start) / anim.duration);
    const e = easeInOut(p);
    for (const m of anim.moves) {
      const { item, from, to, jumper } = m;
      if (jumper) {
        const j = sampleJump(m.mood, p);
        place(item, {
          x: from.x + (to.x - from.x) * j.progress,
          y: -j.lift / 147 * LAMB_H * from.s * m.room,
          s: from.s + (to.s - from.s) * j.progress,
          alpha: from.alpha + (to.alpha - from.alpha) * j.progress,
        });
        setRoll(item, -j.roll * m.sign * Math.PI / 180, LAMB_H);   // nose up at take-off
        item.roll.scale.set(j.sx, j.sy, 1);
        item.turn = j.turn * m.sign;
      } else {
        const hop = Math.abs(Math.sin(e * Math.PI * 2)) * 6;
        place(item, {
          x: from.x + (to.x - from.x) * e,
          y: hop,
          s: from.s + (to.s - from.s) * e,
          alpha: from.alpha + (to.alpha - from.alpha) * e,
        });
      }
    }
    if (p >= 1) {
      anim.moves.forEach(m => { m.item.turn = 0; setRoll(m.item, 0, LAMB_H); m.item.roll.scale.set(1, 1, 1); });
      const done = anim.resolve; anim = null; layout(); done();
    }
  }

  return {
    /** Replace the candles and the middle index without animating. */
    set(nextList, nextIndex) { list = nextList; index = nextIndex; layout(); },
    /** Move one step: dir 1 = next (middle lamb jumps off to the right), -1 = back. */
    go(dir) {
      const target = index + dir;
      if (anim || target < 0 || target > list.length) return Promise.resolve();
      const jumperIndex = dir > 0 ? index : index - 1;
      const moves = [];
      list.forEach((c, i) => {
        if (!inWindow(i, index) && !inWindow(i, target)) return;
        const item = itemFor(c);
        const jumper = i === jumperIndex;
        moves.push({
          item, jumper, mood: c.mood, sign: dir > 0 ? 1 : -1,
          from: slot(i - index, c), to: slot(i - target, c),
          room: jumper ? jumpRoom(slot(i - index, c).s) : 1,
        });
      });
      index = target;
      if (reduceMotion) { layout(); return Promise.resolve(); }
      return new Promise(resolve => { anim = { start: performance.now(), duration: JUMP_MS, moves, resolve }; });
    },
  };
}

function flatParade(container) {
  const el = document.createElement('div');
  el.className = 'flat-lamb';
  container.appendChild(el);
  let list = [], index = 0;
  const show = () => { const c = list[index]; el.innerHTML = c ? lambSVG(c) : ''; };
  return {
    set(nextList, nextIndex) { list = nextList; index = nextIndex; show(); },
    go(dir) { index = Math.max(0, Math.min(list.length, index + dir)); show(); return Promise.resolve(); },
  };
}
