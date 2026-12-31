// 3D表示(見た目だけ。判定は core/geometry.js の数値で行う)
import * as T from '../vendor/three/three.module.min.js';
import { torsoPoint, torsoSize, torsoFromX, ribY, CLAV, MCL_X, AAL, MAL, armSize, armTop, VEINS, nearVein, lerp, clamp, icsY } from './core/geometry.js';
const V = (x, y, z) => new T.Vector3(x, y, z);
const hash = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
/** 断面をつないで筒を作る。f(u:0-1 周, v:0-1 長さ) → 点 */
function loft(f, nu, nv, col) {
  const p = [], c = [], ix = [], q = new T.Color(); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = f(i / nu, j / nv); p.push(a.x, a.y, a.z); col?.(q, a, i / nu, j / nv); if (col) c.push(q.r, q.g, q.b); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); if (col) g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setIndex(ix); g.computeVertexNormals();
  const n = g.attributes.normal; for (let j = 0; j <= nv; j++) { const a = j * (nu + 1), b = a + nu; const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), L = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / L, y / L, z / L); n.setXYZ(b, x / L, y / L, z / L); }
  return g;
}
const tube = (pts, r, col, op = 1) => new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 40, r, 8), new T.MeshBasicMaterial({ color: col, transparent: op < 1, opacity: op }));
/** 手足: [中心, 半径x, 半径z] の列 */
function limbGeo(rows, col) { return loft((u, v) => { const k = v * (rows.length - 1), i = Math.min(rows.length - 2, Math.floor(k)), t = k - i, s = t * t * (3 - 2 * t), A = rows[i], B = rows[i + 1], a = u * Math.PI * 2; return V(lerp(A[0], B[0], t) + Math.sin(a) * lerp(A[3], B[3], s), lerp(A[1], B[1], t), lerp(A[2], B[2], t) + Math.cos(a) * lerp(A[4], B[4], s)); }, 28, 60, col); }
export class Stage3D {
  constructor(el) {
    this.el = el; this.r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false }); this.r.setPixelRatio(Math.min(devicePixelRatio, matchMedia('(pointer: coarse)').matches ? 1.5 : 2)); el.prepend(this.r.domElement); this.r.domElement.className = 'gl';
    this.r.toneMapping = T.ACESFilmicToneMapping; this.r.toneMappingExposure = 1.12; this.cam = new T.PerspectiveCamera(30, 1, 10, 9000); this.ray = new T.Raycaster(); this.goal = { p: V(0, 0, 900), l: V(0, 0, 0), up: V(0, 1, 0) }; this.look = V(0, 0, 0);
    this.scenes = {}; this.resize(); new ResizeObserver(() => this.resize()).observe(el);
  }
  resize() { const w = this.el.clientWidth || 1, h = this.el.clientHeight || 1; this.r.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.w = w; this.h = h; }
  light(s) { s.background = new T.Color('#cfdde4'); s.add(new T.HemisphereLight('#f3f8ff', '#a08c80', 1.5)); const k = new T.DirectionalLight('#fff3e6', 2.3); k.position.set(-500, 900, 900); s.add(k); const f = new T.DirectionalLight('#cfe4ff', .7); f.position.set(800, 100, 500); s.add(f); }
  /** 視点。面に w×h(mm)が必ず収まる距離を取る */
  view(c, dir, w, h, up, snap) { const t = Math.tan(this.cam.fov * Math.PI / 360), d = Math.max(h / 2 / t, w / 2 / t / this.cam.aspect); this.goal = { l: V(...c), p: V(...c).add(V(...dir).normalize().multiplyScalar(d)), up: V(...up) }; if (snap) { this.cam.position.copy(this.goal.p); this.look.copy(this.goal.l); this.cam.up.copy(this.goal.up); this.cam.lookAt(this.look); this.cam.updateMatrixWorld(); } }
  use(name) { if (!this.scenes[name]) this.scenes[name] = this['make_' + name](); this.cur = this.scenes[name]; return this.cur; }
  render(dt) { if (!this.cur) return; const k = 1 - Math.exp(-dt * 6); this.cam.position.lerp(this.goal.p, k); this.look.lerp(this.goal.l, k); this.cam.up.lerp(this.goal.up, k).normalize(); this.cam.lookAt(this.look); this.cam.updateMatrixWorld(); this.r.render(this.cur.scene, this.cam); }
  get moving() { return this.cam.position.distanceTo(this.goal.p) > 3; }
  project(p) { const v = V(p.x, p.y, p.z).project(this.cam); return { x: (v.x + 1) / 2 * this.w, y: (1 - v.y) / 2 * this.h }; }
  pick(x, y, mesh) { this.ray.setFromCamera(new T.Vector2(x / this.w * 2 - 1, 1 - y / this.h * 2), this.cam); const h = this.ray.intersectObject(mesh, false)[0]; return h && { x: h.point.x, y: h.point.y, z: h.point.z }; }
  plane(x, y, h) { this.ray.setFromCamera(new T.Vector2(x / this.w * 2 - 1, 1 - y / this.h * 2), this.cam); const o = this.ray.ray.origin, d = this.ray.ray.direction, t = (h - o.y) / d.y; return { x: o.x + d.x * t, z: o.z + d.z * t }; }

  /* ---------- 心電図: 全身 ---------- */
  make_ecg() {
    const scene = new T.Scene(); this.light(scene); const skin = new T.MeshStandardMaterial({ vertexColors: true, roughness: .62 }), plain = new T.MeshStandardMaterial({ color: '#dba583', roughness: .62, side: T.DoubleSide }), cloth = new T.MeshStandardMaterial({ color: '#41607a', roughness: .95, side: T.DoubleSide });
    const base = new T.Color('#dba583'), dark = new T.Color('#b87b5e'), rose = new T.Color('#a5604f');
    const relief = (y, phi) => { // 鎖骨・大胸筋・肋骨の起伏(見た目)
      const p = torsoPoint(y, phi), ax = Math.abs(p.x), front = Math.max(0, Math.cos(phi)); let h = 0;
      if (ax > 15 && ax < 165 && front > .1) { const cy = lerp(CLAV.y0, CLAV.y1, (ax - 18) / 142); h += 7 * Math.exp(-((y - cy) ** 2) / 55) - 4 * Math.exp(-((y - cy - 17) ** 2) / 90); }
      h += 9 * front * Math.exp(-((ax - 85) ** 2) / 2600 - ((y + 95) ** 2) / 2600) - 3.5 * Math.exp(-(p.x ** 2) / 260) * front * (y < -25 && y > -230 ? 1 : 0);
      if (y < -95 && y > -245 && ax > 95) for (let n = 4; n < 8; n++) h += 1.6 * Math.exp(-((y - ribY(n, p.x)) ** 2) / 50);
      if (Math.abs(y + 50) < 14 && ax < 19) h += 2.4 * Math.exp(-((y + 50) ** 2) / 22); if (front > .5) h -= 5 * Math.exp(-(p.x ** 2 + (y + 420) ** 2) / 60); return h; };
    const torso = new T.Mesh(loft((u, v) => { const y = lerp(-585, 60, v), a = u * Math.PI * 2 - Math.PI, p = torsoPoint(y, a), h = relief(y, a), L = Math.hypot(p.x, p.z) || 1; return V(p.x + p.x / L * h, y, p.z + p.z / L * h); }, 160, 220, (c, p) => {
      c.copy(base); const ax = Math.abs(p.x); c.lerp(dark, .25 * Math.exp(-(p.x ** 2) / 90) * (p.z > 0 && p.y < -30 && p.y > -230 ? 1 : 0)); const nd = Math.hypot(ax - 97, p.y + 122); if (p.z > 0) c.lerp(rose, .75 * Math.exp(-((nd / 8.5) ** 4))); if (p.z > 0 && Math.hypot(p.x, p.y + 420) < 7) c.lerp(rose, .6); c.multiplyScalar(.985 + .03 * hash(Math.round(p.x), Math.round(p.y))); }), skin);
    scene.add(torso);
    const armL = new T.Group(); scene.add(armL); let to = scene; const add = (g, m) => { const o = new T.Mesh(g, m); to.add(o); return o; };
    for (const s of [-1, 1]) { to = s > 0 ? armL : scene;
      add(limbGeo([[s * 150, 8, -6, 40, 44], [s * 196, -45, -4, 50, 52], [s * 212, -160, -2, 43, 48], [s * 226, -290, 4, 36, 40], [s * 244, -420, 12, 34, 34], [s * 262, -555, 18, 24, 19], [s * 268, -610, 20, 36, 17], [s * 272, -660, 22, 38, 15], [s * 273, -690, 24, 28, 10]]), plain);
      for (let i = 0; i < 4; i++) { const f = add(new T.CapsuleGeometry(8.5, 62 - Math.abs(i - 1.4) * 9, 6, 12), plain); f.position.set(s * (272 + (i - 1.5) * 17), -722 + Math.abs(i - 1.4) * 7, 27); f.rotation.x = -.12; }
      const th = add(new T.CapsuleGeometry(10, 50, 6, 12), plain); th.position.set(s * 230, -655, 36); th.rotation.z = -s * .45; to = scene;
      add(limbGeo([[s * 88, -560, 0, 88, 92], [s * 92, -700, 4, 78, 82], [s * 95, -900, 4, 56, 58], [s * 96, -980, 4, 52, 54], [s * 97, -1100, -6, 54, 56], [s * 98, -1300, -2, 31, 35], [s * 98, -1370, 4, 34, 46], [s * 98, -1395, 20, 36, 60]]), plain);
      const ft = add(new T.SphereGeometry(1, 24, 16), plain); ft.scale.set(40, 30, 105); ft.position.set(s * 102, -1395, 60);
      add(limbGeo([[s * 84, -545, 0, 100, 106], [s * 90, -650, 4, 94, 98], [s * 93, -760, 4, 84, 88]]), cloth);
    }
    add(loft((u, v) => { const y = lerp(-590, -470, v), a = u * Math.PI * 2, p = torsoPoint(y, a); return V(p.x * 1.05, y, p.z * 1.06); }, 60, 10), cloth);
    const head = add(loft((u, v) => { const a = u * Math.PI * 2, t = lerp(-.98, 1, v), y = 178 + t * 118, r = Math.sqrt(Math.max(0, 1 - t * t)), jaw = t < 0 ? 1 - .22 * -t : 1; let z = Math.cos(a) * 92 * r; if (Math.cos(a) > .2) z += 16 * Math.exp(-((t + .12) ** 2) / .012 - (Math.sin(a) ** 2) / .012) - 5 * Math.exp(-((t - .12) ** 2) / .008 - ((Math.abs(Math.sin(a)) - .36) ** 2) / .02); return V(Math.sin(a) * 74 * r * jaw, y, z + 8); }, 80, 80), plain);
    add(loft((u, v) => { const [w, d] = [lerp(66, 56, v), lerp(62, 58, v)], a = u * Math.PI * 2; return V(Math.sin(a) * w, lerp(20, 118, v), Math.cos(a) * d - 4); }, 40, 10), plain);
    const hair = add(new T.SphereGeometry(1, 40, 24, 0, Math.PI * 2, 0, Math.PI * .5), new T.MeshStandardMaterial({ color: '#2d2522', roughness: .9 })); hair.scale.set(81, 88, 100); hair.position.set(0, 214, -4); hair.rotation.x = -.35;
    for (const s of [-1, 1]) { const e = add(new T.SphereGeometry(1, 12, 8), new T.MeshStandardMaterial({ color: '#3a2b26' })); e.scale.set(13, 2, 5); e.position.set(s * 27, 190, 89); const er = add(new T.SphereGeometry(1, 12, 10), plain); er.scale.set(9, 24, 14); er.position.set(s * 75, 178, 4); }
    const li = add(new T.SphereGeometry(1, 16, 8), new T.MeshStandardMaterial({ color: '#b46a5c' })); li.scale.set(21, 4.5, 6); li.position.set(0, 119, 78);
    const bed = add(new T.BoxGeometry(900, 2100, 60), new T.MeshStandardMaterial({ color: '#eaf1f3', roughness: 1 })); bed.position.set(0, -560, -150); const pil = add(new T.BoxGeometry(440, 260, 50), new T.MeshStandardMaterial({ color: '#c3d6de', roughness: 1 })); pil.position.set(0, 215, -112);
    // 練習用の目印
    const guide = new T.Group(), L = (y, x) => { const p = torsoFromX(y, x), h = 6 + relief(y, Math.asin(clamp(x / torsoSize(y).w, -1, 1))); return V(p.x, p.y, p.z + h); };
    for (let n = 2; n < 8; n++) for (const s of [-1, 1]) { const pts = []; for (let x = 20; x <= 150; x += 10) pts.push(L(ribY(n, x), s * x)); guide.add(tube(pts, 4.2, '#fff7e4', .5)); }
    { const pts = []; for (let y = -4; y >= -200; y -= 14) pts.push(L(y, 0)); const o = tube(pts, 16, '#fff7e4', .28); o.scale.z = 1; guide.add(o); guide.add(tube([L(-50, -20), L(-50, 0), L(-50, 20)], 3.5, '#e4572e')); }
    { const a = [], b = [], c = []; for (let y = 5; y >= -240; y -= 15) a.push(L(y, MCL_X)); for (let y = -70; y >= -260; y -= 15) { const p = torsoPoint(y, AAL), q = torsoPoint(y, MAL); b.push(V(p.x * 1.03, y, p.z * 1.03)); c.push(V(q.x * 1.03, y, q.z)); } guide.add(tube(a, 1.4, '#1c7c9c'), tube(b, 1.4, '#1c7c9c'), tube(c, 1.4, '#1c7c9c')); const y = icsY(5, MCL_X), h = []; for (let f = .5; f <= 1.7; f += .1) { const p = torsoPoint(y, f); h.push(V(p.x * 1.03, y, p.z * 1.03)); } guide.add(tube(h, 1.4, '#e4572e')); }
    scene.add(guide); const marks = new T.Group(); scene.add(marks); return { scene, torso, guide, marks, armL };
  }
  electrode(color, big) { const g = new T.Group(), a = new T.Mesh(new T.CylinderGeometry(big ? 24 : 12, big ? 24 : 12, 1.6, 32), new T.MeshStandardMaterial({ color: '#f7f7f4', roughness: .8 })), b = new T.Mesh(new T.CylinderGeometry(big ? 13 : 6.5, big ? 14 : 7, big ? 9 : 5, 24), new T.MeshStandardMaterial({ color, roughness: .4 })); b.position.y = big ? 5 : 3; g.add(a, b); return g; }
  putElectrode(g, p, out) { g.position.set(p.x, p.y, p.z); g.quaternion.setFromUnitVectors(V(0, 1, 0), V(...out).normalize()); }

  /* ---------- 採血: 腕 ---------- */
  make_arm() {
    const scene = new T.Scene(); this.light(scene); const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: .58 }), plain = new T.MeshStandardMaterial({ color: '#dba583', roughness: .6 });
    const base = new T.Color('#e0ad8c'), blue = new T.Color('#6f8fa6'), crease = new T.Color('#b9785c');
    const surf = (x, a) => { const { ry, rz } = armSize(x); return V(x, Math.cos(a) * ry, Math.sin(a) * rz); };
    const geo = loft((u, v) => { const x = lerp(-230, 262, v), k = u * 2 - 1, a = Math.sign(k) * Math.abs(k) ** 1.5 * Math.PI; return surf(x, a); }, 200, 330, (c) => c.copy(base)); const arm = new T.Mesh(geo, mat); scene.add(arm);
    const p = geo.attributes.position, col = geo.attributes.color, y0 = Float32Array.from({ length: p.count }, (_, i) => p.getY(i)), c = new T.Color();
    const paint = (eng, wet = 0, site) => { // eng: 怒張 0-1
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); c.copy(base); let y = y0[i];
        if (y > 0) { const n = nearVein(x, z), r = VEINS[n.id].r, w = Math.exp(-(n.d ** 2) / (2 * (r + 1) ** 2)); c.lerp(blue, w * (.13 + .42 * eng) * (n.id === 'basilic' ? .75 : 1)); y += w * 1.5 * eng;
          const cr = Math.exp(-((x + 3 - .004 * z * z) ** 2) / 1.6) + .7 * Math.exp(-((x + 12 + .003 * z * z) ** 2) / 1.4); if (Math.abs(z) < 40) { c.lerp(crease, .45 * Math.min(1, cr)); y -= .7 * Math.min(1, cr); }
          if (wet && site) { const d = Math.hypot(x - site.x, z - site.z); if (d < 24) c.lerp(new T.Color('#f7ddcf'), .5 * wet); } }
        c.multiplyScalar(.985 + .03 * hash(Math.round(x), Math.round(z))); p.setY(i, y); col.setXYZ(i, c.r, c.g, c.b); }
      p.needsUpdate = col.needsUpdate = true; geo.computeVertexNormals(); }; paint(0);
    const add = (g, m = plain) => { const o = new T.Mesh(g, m); scene.add(o); return o; };
    const rot = o => { o.rotation.z = Math.PI / 2; return o; };
    const palm = add(new T.SphereGeometry(1, 40, 24)); palm.scale.set(56, 16, 43); palm.position.set(305, 0, 0); const thenar = add(new T.SphereGeometry(1, 24, 16)); thenar.scale.set(36, 14, 19); thenar.position.set(292, 7, 25);
    for (let i = 0; i < 4; i++) { const f = rot(add(new T.CapsuleGeometry(9, 66 - Math.abs(i - 1.6) * 9, 8, 16))); f.position.set(388 - Math.abs(i - 1.6) * 7, 4, 28 - i * 19); }
    const th = add(new T.CapsuleGeometry(10.5, 50, 8, 16)); th.position.set(330, 8, 58); th.rotation.set(0, -.65, Math.PI / 2);
    const sheet = add(new T.BoxGeometry(1400, 20, 900), new T.MeshStandardMaterial({ color: '#dfeaed', roughness: 1 })); sheet.position.y = -68; const pil = add(new T.SphereGeometry(1, 40, 20), new T.MeshStandardMaterial({ color: '#7fa3b0', roughness: 1 })); pil.scale.set(140, 26, 120); pil.position.set(10, -46, 0);
    const slv = add(loft((u, v) => { const x = lerp(-420, -150, v), a = u * Math.PI * 2, { ry, rz } = armSize(x); return V(x, Math.cos(a) * (ry + 9 + 2 * Math.sin(x * .13)), Math.sin(a) * (rz + 9 + 2 * Math.sin(x * .13))); }, 40, 40), new T.MeshStandardMaterial({ color: '#4d6f88', roughness: 1, side: T.DoubleSide })); slv.position.x = -10;
    const band = new T.Group(); band.visible = false; scene.add(band); const bm = new T.MeshStandardMaterial({ color: '#2f6fb5', roughness: .5, side: T.DoubleSide });
    const setBand = x => { band.clear(); band.add(new T.Mesh(loft((u, v) => { const X = x + lerp(-11, 11, v), a = u * Math.PI * 2, { ry, rz } = armSize(X); return V(X, Math.cos(a) * (ry + 2.4), Math.sin(a) * (rz + 2.4)); }, 60, 6), bm)); const k = new T.Mesh(new T.BoxGeometry(15, 6, 18), bm); k.position.set(x, armTop(x, 8) + 5, 8); band.add(k); const t = new T.Mesh(new T.BoxGeometry(9, 1.5, 36), bm); t.position.set(x - 9, armTop(x, 26) + 5, 26); t.rotation.set(.5, .45, 0); band.add(t); band.visible = true; };
    const guide = new T.Group(), names = { median: '#1f9d8b', cephalic: '#2d79b8', basilic: '#d2553f' }; for (const k in VEINS) guide.add(tube(VEINS[k].pts.map(([x, z]) => V(x, armTop(x, z) + 1.5, z)), .7, names[k], .85)); scene.add(guide);
    const dyn = new T.Group(); scene.add(dyn); return { scene, arm, paint, band, setBand, guide, dyn };
  }
  disc(r, col, op) { const m = new T.Mesh(new T.CircleGeometry(r, 40), new T.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false })); m.rotation.x = -Math.PI / 2; return m; }
  holder() { const g = new T.Group(), M = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: .35, ...o }), n = new T.Mesh(new T.CylinderGeometry(.42, .42, 26, 10), M('#c8d0d6', { metalness: .8 })), h = new T.Mesh(new T.CylinderGeometry(2.6, 2.2, 9, 16), M('#3f9a5f')), b = new T.Mesh(new T.CylinderGeometry(8.5, 8.5, 42, 28, 1, true), M('#eef6fa', { transparent: true, opacity: .55, side: T.DoubleSide }));
    for (const [o, x] of [[n, 13], [h, 30], [b, 55]]) { o.rotation.z = -Math.PI / 2; o.position.x = x; g.add(o); } return g; }
}
export { V, T };
