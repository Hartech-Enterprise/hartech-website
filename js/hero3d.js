/* Hero 3D background: the same story as the SVG drawing, as a 3D scene the camera flies through.
   Loaded by js/scroll-fx.js only when WebGL works and reduced motion is off (otherwise the SVG drawing stays).
   scroll-fx.js passes the scroll progress (0 to 1) through setProgress(); everything here is a function of it,
   so scrolling back up rewinds the story.
   Three.js is self-hosted in js/vendor (MIT licence, see js/vendor/three.LICENSE.txt). */
import * as THREE from "./vendor/three.module.min.js";

const PALETTES = {
  light: {
    bg: 0xf3f6fa, ground: 0xe8eef5, grid: 0xc9d6e6, road: 0xdbe3ee, lane: 0x9fb0c6,
    body: 0xffffff, roof: 0xdfe7f1, ink: 0x0a1424, edge: 0.42, glass: 0xc9def5, panel: 0x2f7dd6,
    accent: 0x1a8fff, car: 0xb9c8da, crate: 0xe2b462, tree: 0x45c776, trunk: 0xa99372, dark: 0x5d6b80,
    wall: 0xf1f4f9, floor: 0xdfe6ef, screenOff: 0x2a3547, sky: 0xffffff, hemi: 2.2, sun: 1.6
  },
  dark: {
    bg: 0x060b14, ground: 0x08111d, grid: 0x14233a, road: 0x0b1626, lane: 0x2b3b52,
    body: 0x16243b, roof: 0x111d31, ink: 0xcfe0f5, edge: 0.5, glass: 0x10284a, panel: 0x1c5cab,
    accent: 0x3aa0ff, car: 0x22344d, crate: 0x8a6526, tree: 0x1f9b55, trunk: 0x4a3d2c, dark: 0x02050a,
    wall: 0x111e32, floor: 0x0b1626, screenOff: 0x050a12, sky: 0xb8cdf0, hemi: 1.6, sun: 1.1
  }
};
const AMBER = 0xffb020;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeBack = (t) => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function createHeroScene(host) {
  // host covers the whole hero; view is the screen-sized window onto the scene (sticky on laptops, see css)
  const view = document.createElement("div");
  view.className = "hero__view";
  host.appendChild(view);
  const canvas = document.createElement("canvas");
  view.appendChild(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 400);

  /* ---------- Materials (colours follow the site theme) ---------- */
  const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.85, metalness: 0 }, o));
  const basic = (o) => new THREE.MeshBasicMaterial(o);
  const M = {
    ground: std({}), road: std({}), body: std({}), roof: std({}), glass: std({ roughness: 0.3 }),
    panel: std({ roughness: 0.35, metalness: 0.35 }), car: std({ roughness: 0.5 }), crate: std({}),
    tree: std({ flatShading: true }), trunk: std({}), wall: std({ side: THREE.BackSide }), floor: std({}),
    dark: basic({}), lane: basic({ transparent: true, opacity: 0.55 }),
    power: basic({ color: AMBER }), accent: basic({}), red: basic({ color: 0xef4444 }), green: basic({ color: 0x22c55e }),
    lamp: basic({ color: 0xfff3d6 }), sun: basic({ color: AMBER, fog: false }),
    edge: new THREE.LineBasicMaterial({ transparent: true }),
    edgeAccent: new THREE.LineBasicMaterial({ transparent: true, opacity: 0.9 })
  };
  const litMat = () => basic({ color: AMBER, transparent: true, opacity: 0, depthWrite: false });
  const glowMat = () => basic({ color: AMBER, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const coneMat = () => basic({ transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const cones = [], screens = [], themed = [], recs = [];

  /* ---------- Helpers ---------- */
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  function mesh(geo, mat, x, y, z, parent, edge) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    (parent || scene).add(m);
    if (edge !== false) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), edge || M.edge));
    return m;
  }
  function plane(w, h, mat, x, y, z, ry, parent) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z);
    if (ry) m.rotation.y = ry;
    (parent || scene).add(m);
    return m;
  }
  // A line of power/network cable made of straight bars that can grow from its start.
  function cable(points, thick, mat, parent) {
    const bars = [];
    let total = 0;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], dir = new THREE.Vector3().subVectors(points[i], a), len = dir.length();
      const g = B(len, thick, thick); g.translate(len / 2, 0, 0);
      const m = new THREE.Mesh(g, mat);
      m.position.copy(a);
      m.quaternion.setFromUnitVectors(V(1, 0, 0), dir.normalize());
      (parent || scene).add(m);
      bars.push({ m, start: total, len });
      total += len;
    }
    return (t) => bars.forEach((b) => {
      const s = clamp((t * total - b.start) / b.len, 0, 1);
      b.m.visible = s > 0;
      b.m.scale.x = Math.max(s, 1e-4);
    });
  }
  // Timeline: fn(t) runs every frame with t = eased progress between a and b.
  const timeline = [];
  const at = (a, b, fn, linear) => timeline.push({ a, b, fn, linear });
  function prism(halfDepth, height, length) {   // gable roof: ridge runs along x, slopes face front and back
    const s = new THREE.Shape([new THREE.Vector2(-halfDepth, 0), new THREE.Vector2(halfDepth, 0), new THREE.Vector2(0, height)]);
    const g = new THREE.ExtrudeGeometry(s, { depth: length, bevelEnabled: false });
    g.rotateY(Math.PI / 2);
    g.translate(-length / 2, 0, 0);
    return g;
  }

  /* ---------- Lights, sky, ground ---------- */
  const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  const sunLight = new THREE.DirectionalLight(0xffffff, 1);
  sunLight.position.set(-40, 60, 40);
  scene.add(hemi, sunLight);
  scene.fog = new THREE.Fog(0xffffff, 90, 240);
  const sun = mesh(new THREE.SphereGeometry(7, 24, 16), M.sun, -70, 80, -190, scene, false);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 400), M.ground);
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
  const grid = new THREE.GridHelper(700, 175);
  grid.material.vertexColors = false;
  grid.material.transparent = true;
  grid.material.opacity = 0.7;
  grid.position.y = 0.01;
  scene.add(grid);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(700, 4.8), M.road);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.02, 11.5);
  scene.add(road);
  const dashes = new THREE.InstancedMesh(B(2.2, 0.02, 0.18), M.lane, 120);
  const dm = new THREE.Matrix4();
  for (let i = 0; i < 120; i++) dashes.setMatrixAt(i, dm.makeTranslation(-150 + i * 4, 0.04, 11.5));
  scene.add(dashes);

  // Distant skyline (fades into the fog) and trees
  [[-110, 14], [-90, 22], [-70, 12], [-50, 26], [-30, 16], [-10, 22], [10, 13], [30, 18], [50, 28], [70, 18], [90, 24], [110, 15], [130, 22], [150, 12]]
    .forEach(([x, h], i) => mesh(B(9 + (i % 3) * 3, h * 0.6, 9), M.body, x, h * 0.3, -120 - (i % 2) * 14));
  function tree(x, z, s) {
    mesh(new THREE.CylinderGeometry(0.14 * s, 0.2 * s, 1.4 * s, 6), M.trunk, x, 0.7 * s, z, scene, false);
    mesh(new THREE.IcosahedronGeometry(1.35 * s, 0), M.tree, x, 2.2 * s, z);
  }
  [[4, -2, 1], [-53, -3, 1.1], [-29.5, -5, 0.9], [-7.5, -5, 1], [16, -4, 1.2], [53, -2, 1.2], [59, -7, 1],
    [66, 0, 1.1], [72, -5, 0.9], [112, -3, 1.1], [-60, 3, 1]].forEach((t) => tree(t[0], t[1], t[2]));

  /* ---------- 1. Five homes ---------- */
  const roofG = prism(3.5, 2.4, 7.6), slope = Math.atan2(2.4, 3.5);
  [-46, -35, -24, -13, -2].forEach((hx, i) => {
    mesh(B(7, 4, 6), M.body, hx, 2, 0);
    mesh(roofG, M.roof, hx, 4, 0);
    mesh(B(1.2, 2.2, 0.1), M.glass, hx - 2, 1.1, 3.03);
    mesh(B(2, 1.4, 0.08), M.glass, hx + 1.4, 2.3, 3.03);
    mesh(B(0.08, 1.4, 2), M.glass, hx + 3.53, 2.3, 0);
    const lit = litMat();
    plane(2, 1.4, lit, hx + 1.4, 2.3, 3.09);
    plane(2, 1.4, lit, hx + 3.59, 2.3, 0, Math.PI / 2);
    // Rooftop panels drop in
    const panels = new THREE.Group();
    scene.add(panels);
    [-1.6, 1.6].forEach((dx) => {
      const p = mesh(B(2.8, 0.1, 1.9), M.panel, hx + dx, 4 + 1.2 + 0.1 * Math.cos(slope), 1.75 + 0.1 * Math.sin(slope), panels, M.edgeAccent);
      p.rotation.x = slope;
    });
    const a = 0.03 + i * 0.018;
    at(a, a + 0.035, (t) => { panels.visible = t > 0; panels.position.y = (1 - t) * 9; });
    // Power runs from the panels down into the home, then the windows light up
    const feed = cable([V(hx, 4.05, 3.13), V(hx, 2.3, 3.13), V(hx + 0.4, 2.3, 3.13)], 0.14, M.power);
    at(a + 0.02, a + 0.05, feed);
    at(a + 0.045, a + 0.065, (t) => { lit.opacity = t * 0.85; });
    // Later: from each home down to the street line
    const drop = cable([V(hx, 2.3, 3.13), V(hx, 0.07, 3.13), V(hx, 0.07, 5.2)], 0.14, M.power);
    at(0.172, 0.2, drop);
  });

  /* ---------- 2. The power line runs to the building; streetlights switch on as it passes ---------- */
  at(0.195, 0.275, cable([V(-46, 0.07, 5.2), V(20, 0.07, 5.2), V(20, 0.07, 6.15), V(20, 1.2, 6.15)], 0.16, M.power));
  [[7, 0.245], [13, 0.255]].forEach(([x, a]) => {
    mesh(new THREE.CylinderGeometry(0.07, 0.1, 5, 8), M.body, x, 2.5, 6.2);
    mesh(B(0.12, 0.12, 1.2), M.body, x, 5, 6.75, scene, false);
    mesh(B(0.7, 0.18, 0.5), M.lamp, x, 4.95, 7.3, scene, false);
    const g = glowMat();
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.7, 4.8, 24, 1, true), g);
    cone.position.set(x, 4.85 - 2.4, 7.3);
    scene.add(cone);
    at(a, a + 0.015, (t) => { g.opacity = t * 0.2; });
  });

  /* ---------- Office building (x 19..33, z -6..6, five floors of 4.4) ---------- */
  mesh(B(14, 22, 12), M.body, 26, 11, 0);
  mesh(B(14.4, 0.5, 12.4), M.roof, 26, 22.25, 0);
  for (let f = 1; f < 5; f++) mesh(B(14.25, 0.16, 12.25), M.roof, 26, 4.4 * f, 0);
  mesh(B(5, 3.2, 0.12), M.glass, 26, 1.6, 6.04);
  const floorLit = [];
  for (let f = 0; f < 5; f++) {
    const lit = litMat(), y = 4.4 * f + 2.4;
    floorLit.push(lit);
    [-4.5, -1.5, 1.5, 4.5].forEach((dx) => {
      if (f === 0 && Math.abs(dx) < 2) return;   // entrance
      mesh(B(2.2, 2.4, 0.1), M.glass, 26 + dx, y, 6.03);
      plane(2.2, 2.4, lit, 26 + dx, y, 6.1);
    });
    [-3.5, 0, 3.5].forEach((dz) => {
      mesh(B(0.1, 2.4, 2.2), M.glass, 33.03, y, dz);
      plane(2.2, 2.4, lit, 33.1, y, dz, Math.PI / 2);
    });
    at(0.335 + f * 0.015, 0.355 + f * 0.015, (t) => { lit.opacity = t * 0.85; });
  }
  // Antenna
  mesh(new THREE.CylinderGeometry(0.06, 0.08, 5, 6), M.body, 31, 25, -3, scene, false);
  mesh(new THREE.SphereGeometry(0.22, 12, 8), M.accent, 31, 27.6, -3, scene, false);
  // Rooftop solar drops in, then feeds down the corner to the EV charger
  [21.5, 25.5, 29.5].forEach((x, i) => {
    const g = new THREE.Group();
    scene.add(g);
    const p = mesh(B(3.4, 0.12, 2.6), M.panel, x, 23.4, 1.2, g, M.edgeAccent);
    p.rotation.x = 0.35;
    const a = 0.285 + i * 0.015;
    at(a, a + 0.03, (t) => { g.visible = t > 0; g.position.y = (1 - t) * 10; });
  });
  at(0.335, 0.37, cable([V(29.5, 22.6, 2.6), V(32.6, 22.6, 2.6), V(32.6, 22.6, 5.8), V(33.15, 22.6, 5.8),
    V(33.15, 0.07, 5.8), V(35.6, 0.07, 5.8), V(35.6, 0.07, 7)], 0.14, M.power));
  mesh(B(0.8, 2.4, 0.6), M.body, 35.6, 1.2, 7.3);
  mesh(B(0.5, 0.5, 0.04), M.accent, 35.6, 1.8, 7.62, scene, false);

  /* ---------- 3. Security: cameras go up, watch the car park and pick up an arriving car ---------- */
  [[33.2, 6.2, V(42, 0, 9), 0.43], [18.8, 6.2, V(11, 0, 10), 0.44]].forEach(([x, z, target, a]) => {
    const cam = new THREE.Group();
    cam.position.set(x, 19.4, z);
    scene.add(cam);
    cam.lookAt(target);
    mesh(B(0.5, 0.5, 1.2), M.body, 0, 0, 0, cam);
    recs.push(mesh(new THREE.SphereGeometry(0.09, 8, 6), M.red, 0.18, 0.28, 0.4, cam, false));
    const g = coneMat();
    const geo = new THREE.ConeGeometry(1, 1, 32, 1, true);
    geo.translate(0, -0.5, 0);
    geo.rotateX(-Math.PI / 2);
    const cone = new THREE.Mesh(geo, g);
    cone.position.copy(cam.position);
    const len = cam.position.distanceTo(target);
    cone.scale.set(len * 0.18, len * 0.18, len);
    scene.add(cone);
    cones.push({ cone, base: target, phase: a * 40 });
    themed.push(() => g.color.set(pal.accent));
    at(a, a + 0.025, (t, raw) => { cam.visible = raw > 0; cam.scale.setScalar(Math.max(easeBack(raw), 1e-3)); });
    at(a + 0.025, a + 0.05, (t) => { g.opacity = t * 0.13; cone.visible = t > 0; });
  });
  const dome = mesh(new THREE.SphereGeometry(0.45, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.body, 26, 3.55, 6.2);
  dome.rotation.x = Math.PI;
  at(0.45, 0.475, (t, raw) => { dome.visible = raw > 0; dome.scale.setScalar(Math.max(easeBack(raw), 1e-3)); });
  // Car park lines and the car
  [38, 44, 50].forEach((x) => mesh(B(0.14, 0.02, 3), M.lane, x, 0.04, 8, scene, false));
  const car = new THREE.Group();
  scene.add(car);
  mesh(B(4.2, 1, 1.9), M.car, 0, 0.85, 0, car);
  mesh(B(2.3, 0.8, 1.7), M.car, 0.1, 1.75, 0, car);
  plane(2.1, 0.6, M.glass, 0.1, 1.8, 0.86, 0, car);
  [-1.35, 1.35].forEach((x) => [-0.95, 0.95].forEach((z) => {
    const w = mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 14), M.dark, x, 0.42, z, car, false);
    w.rotation.x = Math.PI / 2;
  }));
  at(0.47, 0.53, (t) => car.position.set(lerp(90, 41, t), 0, 8.2));
  const detectMat = new THREE.LineBasicMaterial({ transparent: true, opacity: 0 });
  const detect = new THREE.LineSegments(new THREE.EdgesGeometry(B(5.4, 2.8, 2.9)), detectMat);
  detect.position.set(41, 1.4, 8.2);
  scene.add(detect);
  themed.push(() => detectMat.color.set(pal.accent));
  at(0.53, 0.55, (t) => { detectMat.opacity = t; detect.scale.setScalar(lerp(1.3, 1, t)); });

  /* ---------- 4. Inside the third floor: the office ---------- */
  const room = new THREE.Group();
  scene.add(room);
  mesh(B(13.6, 4.2, 11.6), M.wall, 26, 11, 0, room);
  const roomLight = new THREE.PointLight(0xffffff, 60, 18, 1.6);
  roomLight.position.set(26, 12.6, 0);
  room.add(roomLight);
  const fl = plane(13.6, 11.6, M.floor, 26, 8.92, 0, 0, room);
  fl.rotation.x = -Math.PI / 2;
  [[22.5], [28.6]].forEach(([x]) => {
    mesh(B(4.4, 0.12, 1.7), M.body, x, 9.72, -2.2, room);
    [[-2, -0.7], [2, -0.7], [-2, 0.7], [2, 0.7]].forEach(([dx, dz]) => mesh(B(0.1, 0.8, 0.1), M.roof, x + dx, 9.3, -2.2 + dz, room, false));
    [-1, 1].forEach((dx) => {   // chairs
      mesh(B(0.8, 0.1, 0.8), M.roof, x + dx, 9.4, -0.8, room);
      mesh(B(0.8, 0.8, 0.1), M.roof, x + dx, 9.85, -0.4, room);
    });
  });
  // Monitors and a laptop; their screens switch on one by one
  function screen(x, y, z, w, h, tilt) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.x = tilt || 0;
    room.add(g);
    mesh(B(w, h, 0.08), M.dark, 0, 0, 0, g);
    const sm = basic({});
    plane(w - 0.12, h - 0.12, sm, 0, 0, 0.045, 0, g);
    screens.push(sm);
    return sm;
  }
  [[21.3, 0.635], [27.7, 0.655], [29.5, 0.665]].forEach(([x, a]) => {
    mesh(B(0.1, 0.4, 0.1), M.dark, x, 9.98, -2.6, room, false);
    const sm = screen(x, 10.62, -2.6, 1.6, 1, 0);
    at(a, a + 0.015, (t) => sm.color.set(pal.screenOff).lerp(new THREE.Color(pal.accent), t));
  });
  mesh(B(1.2, 0.05, 0.8), M.dark, 23.6, 9.81, -2.0, room);
  const lap = screen(23.6, 10.2, -2.42, 1.2, 0.78, -0.25);
  at(0.645, 0.66, (t) => lap.color.set(pal.screenOff).lerp(new THREE.Color(pal.accent), t));
  // Server rack with blinking lights
  mesh(B(1.4, 3.6, 1.2), M.dark, 31.6, 10.72, -4.2, room);
  const leds = [];
  for (let r = 0; r < 7; r++) {
    mesh(B(1.1, 0.02, 0.02), M.roof, 31.6, 9.3 + r * 0.45, -3.59, room, false);
    leds.push(mesh(B(0.12, 0.08, 0.03), M.green, 32.05, 9.45 + r * 0.45, -3.58, room, false));
  }
  // Wi-Fi access point and ceiling lights
  mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.08, 18), M.body, 26, 13.04, -1, room);
  [[22, -2], [30, -2], [26, 2.5]].forEach(([x, z]) => {
    const l = plane(2.4, 0.5, M.lamp, x, 13.08, z, 0, room);
    l.rotation.x = Math.PI / 2;
  });
  // Network cables from each desk to the rack
  [[21.3, -3.05, 0.67], [23.6, -3.15, 0.675], [27.7, -3.25, 0.68], [29.5, -3.35, 0.685]].forEach(([x, z, a]) => {
    at(a, a + 0.02, cable([V(x, 9.72, -2.9), V(x, 8.96, -2.9), V(x, 8.96, z), V(30.9, 8.96, z), V(30.9, 9.5, z)], 0.06, M.accent, room));
  });

  /* ---------- 5. Warehouse, loading and the delivery truck ---------- */
  mesh(B(22, 9, 14), M.body, 96, 4.5, -1);
  mesh(prism(7.2, 2.2, 22.4), M.roof, 96, 9, -1);
  plane(5, 6, M.dark, 90, 4, 6.02);
  mesh(B(5, 6, 0.15), M.roof, 101.5, 4, 6.1);
  const doorG = B(5, 6, 0.15);
  doorG.translate(0, -3, 0);
  const door = mesh(doorG, M.roof, 90, 7, 6.12);
  at(0.81, 0.835, (t) => { door.scale.y = Math.max(1 - t, 0.02); });
  mesh(B(7, 1, 6), M.roof, 88.5, 0.5, 9);
  [[105, 0.55, 8], [106.2, 0.55, 8.2], [105.5, 1.65, 8]].forEach(([x, y, z]) => mesh(B(1.1, 1.1, 1.1), M.crate, x, y, z));
  // Boxes slide out of the door and into the back of the truck
  [[90, 0.835], [91.2, 0.84], [89.1, 0.845]].forEach(([x, a]) => {
    const box = mesh(B(1.1, 1.1, 1.1), M.crate, x, 1.55, 5.3);
    at(a, a + 0.025, (t) => {
      const zt = clamp(t * 2, 0, 1), xt = clamp(t * 2 - 1, 0, 1);
      box.position.set(lerp(x, 84.3, xt), 1.55, lerp(5.3, 11.5, zt));
    });
    at(0.87, 0.88, (t) => { box.visible = t < 1; });
  });
  const truck = new THREE.Group();
  scene.add(truck);
  mesh(B(6.6, 3, 2.6), M.body, 1.6, 2.1, 0, truck);
  mesh(B(2.2, 2.3, 2.5), M.body, -2.9, 1.65, 0, truck);
  plane(2.1, 0.95, M.glass, -4.02, 2.2, 0, -Math.PI / 2, truck);
  mesh(B(8.8, 0.3, 2.3), M.dark, 0.2, 0.6, 0, truck, false);
  const logoCanvas = document.createElement("canvas");
  logoCanvas.width = 512; logoCanvas.height = 96;
  const logoTex = new THREE.CanvasTexture(logoCanvas);
  logoTex.colorSpace = THREE.SRGBColorSpace;
  plane(5.4, 1.01, basic({ map: logoTex, transparent: true }), 1.6, 2.2, 1.31, 0, truck);
  themed.push(() => {
    const c = logoCanvas.getContext("2d");
    c.clearRect(0, 0, 512, 96);
    c.fillStyle = "#" + new THREE.Color(pal.accent).getHexString();
    c.font = "700 64px ui-monospace, Consolas, monospace";
    c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText("HARTECH", 256, 50);
    logoTex.needsUpdate = true;
  });
  const wheels = [];
  [-2.9, 2.6, 3.9].forEach((x) => [-1.2, 1.2].forEach((z) => {
    const w = mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.35, 16), M.dark, x, 0.5, z, truck, false);
    w.rotation.x = Math.PI / 2;
    wheels.push(w);
  }));
  const TRUCK_FROM = 80, TRUCK_TO = -85, TRUCK_Z = 11.5;
  truck.position.set(TRUCK_FROM, 0, TRUCK_Z);
  at(0.875, 0.98, (t) => {
    truck.position.x = lerp(TRUCK_FROM, TRUCK_TO, t);
    wheels.forEach((w) => { w.rotation.y = (truck.position.x - TRUCK_FROM) / 0.5; });
  }, true);

  /* ---------- Camera path ---------- */
  const K = (p, pos, look, follow) => ({ p, pos, look, follow });
  const keys = [
    K(0, V(-6, 17, 44), V(-27, 1, -2)),                // the five homes
    K(0.17, V(0, 15, 40), V(-19, 1.5, 0)),
    K(0.27, V(6, 13, 36), V(22, 7, 0)),                // along the power line to the building
    K(0.4, V(8, 21, 50), V(26, 10, 0)),
    K(0.44, V(64, 18, 46), V(36, 7, 4)),               // round the corner to the car park
    K(0.555, V(66, 16, 42), V(37, 5, 6)),
    K(0.61, V(24.5, 11.2, 10), V(24.5, 11.2, 0)),      // up to a third-floor window
    K(0.65, V(24.5, 11.8, 5), V(27.5, 9.7, -4)),       // inside the office
    K(0.72, V(23, 11.6, 4.6), V(28.5, 9.9, -4)),
    K(0.75, V(24.5, 11.2, 10), V(24.5, 11.2, 0)),      // back out of the window
    K(0.775, V(22, 16, 44), V(30, 9, 0)),
    K(0.81, V(90, 9, 32), V(87, 3, 6)),                // the warehouse
    K(0.875, V(90, 9, 32), V(87, 3, 6)),
    K(0.965, null, null, true),                        // follow the truck past the building and the homes
    K(1, V(-8, 15, 40), V(-28, 1.5, 0))
  ];
  const followFrom = { pos: V(10, 9, 20.5), look: V(7, 3, -5.5) }, followTo = { pos: V(18, 10, 26), look: V(12, 2, -6) };
  function followAt(t) {
    const base = truck.position;
    return {
      pos: base.clone().add(followFrom.pos.clone().lerp(followTo.pos, t)),
      look: base.clone().add(followFrom.look.clone().lerp(followTo.look, t))
    };
  }
  function keyPose(k) { return k.follow ? followAt(1) : k; }
  function cameraAt(p) {
    let i = 1;
    while (i < keys.length - 1 && p > keys[i].p) i++;
    const a = keys[i - 1], b = keys[i];
    const raw = b.p > a.p ? clamp((p - a.p) / (b.p - a.p), 0, 1) : 1;
    if (b.follow) {   // camera rides along with the truck
      const f = followAt(raw);
      place(f.pos, f.look);
      return;
    }
    const t = easeIO(raw), A = keyPose(a);
    place(A.pos.clone().lerp(b.pos, t), A.look.clone().lerp(b.look, t));
  }
  // Tall (phone) screens see less width, so the camera stands further back (except inside the office).
  function place(pos, look) {
    const back = room.visible && pos.z < 7 ? 1 : camera.aspect < 1 ? 1.55 : fit;   // never inside the office
    camera.position.copy(look).add(pos.sub(look).multiplyScalar(back));
    camera.lookAt(look);
  }

  /* ---------- Theme ---------- */
  let pal = PALETTES.light;
  function applyTheme() {
    pal = PALETTES[document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light"];
    scene.background = new THREE.Color(pal.bg);
    scene.fog.color.set(pal.bg);
    hemi.color.set(pal.sky); hemi.groundColor.set(pal.bg); hemi.intensity = pal.hemi;
    sunLight.intensity = pal.sun;
    ["ground", "road", "body", "roof", "glass", "panel", "car", "crate", "tree", "trunk", "wall", "floor", "dark"].forEach((k) => M[k].color.set(pal[k]));
    M.lane.color.set(pal.lane);
    M.accent.color.set(pal.accent);
    M.edge.color.set(pal.ink); M.edge.opacity = pal.edge;
    M.edgeAccent.color.set(pal.accent);
    grid.material.color.set(pal.grid);
    themed.forEach((fn) => fn());
    dirty = true;
  }

  /* ---------- Size: keep the subject clear of the headline ---------- */
  // Laptops/desktops: the picture is centred in the free space to the right of the headline, measured on every
  // resize, and the camera stands further back when that space is narrow for its height (so any window size works).
  // Phones/tablets: the scene has its own band above the copy, so it stays centred.
  const wide = window.matchMedia("(min-width: 981px)");
  const copy = host.closest(".hero") && host.closest(".hero").querySelector(".hero__copy");
  const FREE_RATIO = 1.4;    // height / free width above which the camera stands further back
  let fit = 1;
  function resize() {
    const w = view.clientWidth, h = view.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 1 ? 60 : 38;
    fit = 1;
    if (wide.matches) {
      const v = view.getBoundingClientRect();
      const textRight = copy ? copy.getBoundingClientRect().right - v.left : w * 0.45;
      const left = clamp(textRight, w * 0.3, w * 0.6);   // where the free space starts
      const free = w - left;
      camera.setViewOffset(w, h, -((left + free / 2) - w / 2), 0, w, h);
      fit = clamp(FREE_RATIO * h / free, 1, 1.8);
    } else {
      camera.clearViewOffset();
    }
    camera.updateProjectionMatrix();
    dirty = true;
  }

  /* ---------- Loop: runs only while the hero is on screen ---------- */
  let progress = 0, dirty = true, raf = 0, onScreen = true;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const s = now / 1000;
    if (dirty) {
      timeline.forEach((f) => {
        const raw = clamp((progress - f.a) / (f.b - f.a), 0, 1);
        f.fn(f.linear ? raw : easeIO(raw), raw);
      });
      room.visible = progress > 0.55 && progress < 0.78;
      cameraAt(progress);
      dirty = false;
    }
    // Always-on details: power pulses, cameras sweep, lights blink
    M.power.color.setHex(AMBER).multiplyScalar(0.85 + 0.15 * Math.sin(s * 5));
    cones.forEach((c) => c.cone.lookAt(c.base.x + Math.sin(s * 0.8 + c.phase) * 3.5, 0, c.base.z + Math.cos(s * 0.6 + c.phase) * 1.5));
    leds.forEach((l, i) => { l.visible = Math.sin(s * 3 + i * 1.7) > -0.3; });
    recs.forEach((r) => { r.visible = Math.floor(s * 1.6) % 2 === 0; });
    renderer.render(scene, camera);
  }
  function setRunning(on) {
    if (on && !raf) raf = requestAnimationFrame(frame);
    if (!on && raf) { cancelAnimationFrame(raf); raf = 0; }
  }

  applyTheme();
  resize();
  new ResizeObserver(resize).observe(view);
  wide.addEventListener && wide.addEventListener("change", resize);
  new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  new IntersectionObserver((e) => { onScreen = e[0].isIntersecting; setRunning(onScreen); }).observe(view);
  setRunning(true);

  return {
    setProgress(p) { if (p !== progress) { progress = p; dirty = true; } }
  };
}
