// 7,000-particle background that morphs into a new shape for every section.
// Each <section> names its shape (data-shape), where the shape sits (data-side)
// and how bright it should be behind the text (data-dim).
import * as THREE from 'three';

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
// fewer particles on phones and low-power laptops so scrolling stays smooth
const lowPower = innerWidth < 760 || (navigator.hardwareConcurrency || 8) <= 4;
const N = lowPower ? 4000 : 7000;

// people who turned on "reduce motion" get no automatic drifting; scroll and mouse still move the shapes
const still = reduceMotion;
const rnd = () => Math.random();
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const clamp01 = x => Math.max(0, Math.min(1, x));

// ---------- shapes ----------
const make = fn => { const a = new Float32Array(N * 3); for (let i = 0; i < N; i++) a.set(fn(i), i * 3); return a; };

const SHAPES = {
  galaxy: make(() => {
    const arm = (Math.random() * 3) | 0, r = Math.pow(rnd(), .7) * 6.2;
    const a = arm * 2.094 + r * .95 + (rnd() - .5) * .5;
    return [Math.cos(a) * r, (rnd() - .5) * .35 * (1.4 - r / 6.2), Math.sin(a) * r];
  }),
  sphere: make(i => {
    const y = 1 - (i / (N - 1)) * 2, rr = Math.sqrt(1 - y * y), th = i * 2.39996;
    return [Math.cos(th) * rr * 3.1, y * 3.1, Math.sin(th) * rr * 3.1];
  }),
  net: (() => {
    const layers = [5, 8, 8, 3], nodes = [];
    layers.forEach((n, l) => { for (let j = 0; j < n; j++) nodes.push([l * 2.4 - 3.6, (j - (n - 1) / 2) * .85]); });
    return make(i => {
      if (i < N * .45) {
        const [x, y] = nodes[i % nodes.length], r = .15 * Math.cbrt(rnd()), a = rnd() * 7, b = rnd() * 7;
        return [x + r * Math.cos(a) * Math.sin(b), y + r * Math.sin(a) * Math.sin(b), r * Math.cos(b)];
      }
      const l = i % 3, s0 = layers.slice(0, l).reduce((p, q) => p + q, 0), s1 = s0 + layers[l];
      const A = nodes[s0 + (i % layers[l])], B = nodes[s1 + ((i * 7) % layers[l + 1])], u = rnd();
      return [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u, 0];
    });
  })(),
  chip: make(i => {
    if (i < N * .7) { const g = 70; return [(i % g) / g * 4.4 - 2.2, (Math.floor(i / g) % g) / g * 4.4 - 2.2, (rnd() - .5) * .15]; }
    const s = i % 4, k = (i % 20) / 19 * 4 - 2, d = 2.5 + rnd() * .7;
    const [x, y] = [[k, d], [k, -d], [d, k], [-d, k]][s];
    return [x, y, 0];
  }),
  wave: make(i => { const cols = 140, rows = Math.ceil(N / cols); return [(i % cols) / cols * 12 - 6, 0, Math.floor(i / cols) / rows * 6 - 3]; }),
  torus: make(() => {
    const u = rnd() * Math.PI * 2, v = rnd() * Math.PI * 2, R = 2.8, r = .9;
    return [(R + r * Math.cos(v)) * Math.cos(u), r * Math.sin(v), (R + r * Math.cos(v)) * Math.sin(u)];
  }),
  lattice: make(i => {
    const g = 19;
    if (i < g * g * g) { const x = i % g, y = Math.floor(i / g) % g, z = Math.floor(i / (g * g)); return [x / (g - 1) * 4 - 2, y / (g - 1) * 4 - 2, z / (g - 1) * 4 - 2]; }
    return [(rnd() - .5) * 4, (rnd() - .5) * 4, (rnd() - .5) * 4];
  }),
  helix: make(i => {
    const t = (i / N) * Math.PI * 8, x = (i / N) * 10 - 5, strand = i % 3;
    if (strand === 2) { const u = rnd(); const a = Math.round(t / .8) * .8; return [x, Math.cos(a) * 1.3 * (2 * u - 1), Math.sin(a) * 1.3 * (2 * u - 1)]; }
    const off = strand ? Math.PI : 0;
    return [x, Math.cos(t + off) * 1.3, Math.sin(t + off) * 1.3];
  }),
  atom: make(i => {
    if (i < N * .12) { const r = .5 * Math.cbrt(rnd()), a = rnd() * 7, b = Math.acos(2 * rnd() - 1); return [r * Math.sin(b) * Math.cos(a), r * Math.sin(b) * Math.sin(a), r * Math.cos(b)]; }
    const ring = i % 3, a = rnd() * Math.PI * 2, R = 3 + (rnd() - .5) * .12;
    let x = Math.cos(a) * R, y = Math.sin(a) * R * .38, z = 0;
    const tilt = ring * Math.PI / 3, c = Math.cos(tilt), sn = Math.sin(tilt);
    return [x * c - y * sn, x * sn + y * c, z + Math.sin(a) * R * .3 * (ring - 1)];
  }),
  disc: make(() => {
    const ring = 1 + ((Math.random() * 7) | 0), a = rnd() * Math.PI * 2, r = ring * .48 + (rnd() - .5) * .05;
    return [Math.cos(a) * r, (rnd() - .5) * .06, Math.sin(a) * r];
  }),
};

// ---------- scene ----------
const canvas = document.getElementById('scene');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); }
catch (e) { document.body.classList.add('no-webgl'); throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, .1, 100);

const geo = new THREE.BufferGeometry();
const pos = new Float32Array(N * 3);
geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
const col = new Float32Array(N * 3), c1 = new THREE.Color(0xb69cff), c2 = new THREE.Color(0x5ee7ff), tmp = new THREE.Color();
for (let i = 0; i < N; i++) { tmp.lerpColors(c1, c2, rnd()); col.set([tmp.r, tmp.g, tmp.b], i * 3); }
geo.setAttribute('color', new THREE.BufferAttribute(col, 3));

const sprite = document.createElement('canvas'); sprite.width = sprite.height = 64;
const sg = sprite.getContext('2d'), grad = sg.createRadialGradient(32, 32, 0, 32, 32, 32);
grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(.4, 'rgba(255,255,255,.6)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
sg.fillStyle = grad; sg.fillRect(0, 0, 64, 64);
const mat = new THREE.PointsMaterial({ size: .07, map: new THREE.CanvasTexture(sprite), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
const points = new THREE.Points(geo, mat);
scene.add(points);

// ---------- scroll → section index ----------
const sections = [...document.querySelectorAll('section[data-shape]')];
let anchors = [];
const measure = () => {
  anchors = sections.map(s => {
    const r = s.getBoundingClientRect(), top = r.top + scrollY;
    // the shape should be fully formed once the section's top third reaches the middle of the screen
    return Math.max(0, top - innerHeight * .45);
  });
};
const sectionFloat = () => {
  const y = scrollY;
  if (y <= anchors[0]) return 0;
  for (let i = 0; i < anchors.length - 1; i++) {
    if (y < anchors[i + 1]) {
      const u = (y - anchors[i]) / (anchors[i + 1] - anchors[i]);
      // hold each shape for a while, then morph in the last stretch before the next section
      return i + ease(clamp01((u - .45) / .55));
    }
  }
  return anchors.length - 1;
};

const fit = () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  camera.position.z = innerWidth < 760 ? 17 : 11.5;
  measure();
};
addEventListener('resize', fit);
addEventListener('load', measure);
fit();

const mouse = { x: 0, y: 0 };
addEventListener('pointermove', e => { mouse.x = e.clientX / innerWidth - .5; mouse.y = e.clientY / innerHeight - .5; });

const sideX = s => (innerWidth < 760 ? 0 : s === 'right' ? 3.4 : s === 'left' ? -3.4 : 0);
let f = 0, px = 0, dim = 1;
const clock = new THREE.Clock();

(function frame() {
  const t = still ? 0 : clock.getElapsedTime();
  f += (sectionFloat() - f) * .08;
  const i0 = Math.min(sections.length - 2, Math.floor(f)), u = clamp01(f - i0);
  const sa = sections[i0].dataset, sb = sections[i0 + 1].dataset;
  const A = SHAPES[sa.shape], B = SHAPES[sb.shape];

  for (let i = 0; i < N * 3; i += 3) {
    const ax = A[i], az = A[i + 2], bx = B[i], bz = B[i + 2];
    let ay = A[i + 1], by = B[i + 1];
    if (A === SHAPES.wave) ay = Math.sin(ax * 1.3 + t * 1.6) * .6 + Math.sin(az * 2 + t) * .25;
    if (B === SHAPES.wave) by = Math.sin(bx * 1.3 + t * 1.6) * .6 + Math.sin(bz * 2 + t) * .25;
    pos[i] = ax + (bx - ax) * u;
    pos[i + 1] = ay + (by - ay) * u;
    pos[i + 2] = az + (bz - az) * u;
  }
  geo.attributes.position.needsUpdate = true;

  const wantX = sideX(sa.side) + (sideX(sb.side) - sideX(sa.side)) * u;
  px += (wantX - px) * .06;
  const wantDim = (+sa.dim || 1) + ((+sb.dim || 1) - (+sa.dim || 1)) * u;
  dim += ((innerWidth < 760 ? wantDim * .55 : wantDim) - dim) * .06;
  mat.opacity = dim;

  points.position.x = px;
  points.position.y = innerWidth < 760 && f < .5 ? 1.5 : 0;
  points.rotation.y = mouse.x * .5 + Math.sin(t * .2) * .2;
  points.rotation.x = .25 + mouse.y * .3;
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
})();
document.body.classList.add('webgl-ready');
