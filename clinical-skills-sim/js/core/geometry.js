// 身体の形と判定用の座標(純粋関数)。単位は mm。寸法はすべて教材用の仮の成人モデル。
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const DEG = Math.PI / 180;
export function table(rows, x) { // 区分補間 rows=[[x,...値]]
  if (x <= rows[0][0]) return rows[0].slice(1);
  for (let i = 1; i < rows.length; i++) if (x <= rows[i][0]) {
    let t = (x - rows[i - 1][0]) / (rows[i][0] - rows[i - 1][0]); t = t * t * (3 - 2 * t);
    return rows[i].slice(1).map((v, k) => lerp(rows[i - 1][k + 1], v, t));
  }
  return rows[rows.length - 1].slice(1);
}
export const dist3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/* ===== 胸郭: x=患者の左(+), y=頭側(+), z=前(+)。原点は胸骨上切痕の高さの体軸 ===== */
const TORSO = [ // y, 半幅, 半厚
  [-600, 168, 98], [-520, 172, 102], [-400, 146, 94], [-300, 150, 100], [-200, 166, 112],
  [-120, 174, 112], [-60, 178, 100], [-20, 168, 82], [10, 120, 66], [30, 70, 58], [60, 58, 57]];
const N = 2.35;
export function torsoSize(y) { const [w, d] = table(TORSO, y); return { w, d }; }
export function torsoPoint(y, phi) { // phi: 0=正面, +90°=患者の左側面
  const { w, d } = torsoSize(y), s = Math.sin(phi), c = Math.cos(phi), e = 2 / N;
  return { x: w * Math.sign(s) * Math.abs(s) ** e, y, z: d * Math.sign(c) * Math.abs(c) ** e };
}
export function torsoFromX(y, x) { // 前面で横位置 x になる点
  const { w } = torsoSize(y); return torsoPoint(y, Math.asin(Math.sign(x) * clamp(Math.abs(x) / w, 0, 1) ** (N / 2)));
}
export function phiOf(p) { const { w, d } = torsoSize(p.y);
  return Math.atan2(Math.sign(p.x) * (Math.abs(p.x) / w) ** (N / 2), Math.sign(p.z) * (Math.abs(p.z) / d) ** (N / 2)); }

const RIB0 = { 1: -20, 2: -50, 3: -84, 4: -118, 5: -152, 6: -185, 7: -215, 8: -243 };
export const ribY = (n, x) => RIB0[n] - 0.12 * Math.max(0, Math.abs(x) - 25);
export const icsY = (n, x) => (ribY(n, x) + ribY(n + 1, x)) / 2;
export const STERNAL_HALF = 19, CLAV = { x0: 18, y0: -6, x1: 160, y1: 22 }, MCL_X = (18 + 160) / 2;
export const AAL = 60 * DEG, MAL = 90 * DEG;
const v4y = icsY(5, MCL_X), v1 = torsoFromX(icsY(4, 26), -26), v2 = torsoFromX(icsY(4, 26), 26), v4 = torsoFromX(v4y, MCL_X);
const mid = torsoFromX((v2.y + v4.y) / 2, (v2.x + v4.x) / 2);
export const CHEST = { V1: v1, V2: v2, V3: mid, V4: v4, V5: torsoPoint(v4y, AAL), V6: torsoPoint(v4y, MAL) };
export const LIMB = { RA: { x: -262, y: -560, z: 28 }, LA: { x: 262, y: -560, z: 28 }, RL: { x: -98, y: -1330, z: 45 }, LL: { x: 98, y: -1330, z: 45 } };

/** 指で触れた場所の触感。評価では番号を伏せ、触感だけを返す */
export function palpate(p) {
  const { x, y } = p, ax = Math.abs(x);
  if (ax >= CLAV.x0 && ax <= CLAV.x1) {
    const cy = lerp(CLAV.y0, CLAV.y1, (ax - CLAV.x0) / (CLAV.x1 - CLAV.x0));
    if (Math.abs(y - cy) < 9) return { kind: 'clavicle', feel: '硬い(鎖骨)', name: '鎖骨' };
  }
  if (ax < STERNAL_HALF && y < 0 && y > -205) {
    if (Math.abs(y + 50) < 9) return { kind: 'angle', feel: '横に走る隆起がある', name: '胸骨角(Louis角)' };
    return { kind: 'sternum', feel: '硬く平ら(胸骨)', name: '胸骨' };
  }
  if (y < -20 && y > -243 && p.z > -20) for (let n = 1; n < 8; n++) {
    if (Math.abs(y - ribY(n, x)) <= 8.5) return { kind: 'rib', n, feel: '硬い(肋骨)', name: `第${n}肋骨` };
    if (y < ribY(n, x) && y > ribY(n + 1, x) && Math.abs(y - ribY(n + 1, x)) > 8.5) return { kind: 'ics', n, feel: 'くぼむ(肋間)', name: `第${n}肋間` };
  }
  return { kind: 'soft', feel: 'やわらかい', name: '' };
}
/** 電極のずれ。up:頭側へ+, lateral:患者の左へ+ */
export function electrodeError(lead, p) {
  const t = CHEST[lead]; return { mm: dist3(t, p), up: p.y - t.y, left: (phiOf(p) - phiOf(t)) * (torsoSize(t.y).w + torsoSize(t.y).d) / 2 };
}

/* ===== 腕: x=末梢(+), y=上(皮膚側), z=外側(橈側,+)。患者の右腕・手のひら上。原点は肘窩 ===== */
const ARM = [[-230, 47, 52], [-120, 44, 48], [-40, 40, 47], [0, 37, 50], [70, 40, 49], [160, 30, 37], [240, 19, 28], [262, 17, 28]];
export const armSize = x => { const [ry, rz] = table(ARM, x); return { ry, rz }; };
export const armTop = (x, z) => { const { ry, rz } = armSize(x); return ry * Math.sqrt(Math.max(0, 1 - (z / rz) ** 2)); };
export const VEINS = {
  median: { name: '肘正中皮静脈', r: 1.9, depth: 3.9, pts: [[-42, -12.6], [48, 14.4]], rank: 1 },
  cephalic: { name: '橈側皮静脈', r: 1.6, depth: 4.2, pts: [[-120, 27], [-30, 27], [48, 25], [170, 20]], rank: 2 },
  basilic: { name: '尺側皮静脈', r: 2.2, depth: 5.6, pts: [[-120, -27], [-42, -24], [60, -28], [170, -20]], rank: 3 },
};
export function nearVein(x, z, id) { // 最寄りの静脈までの距離と走行角
  let best = null;
  for (const k of id ? [id] : Object.keys(VEINS)) { const P = VEINS[k].pts;
    for (let i = 1; i < P.length; i++) {
      const [ax, az] = P[i - 1], [bx, bz] = P[i], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / L, 0, 1), px = ax + dx * t, pz = az + dz * t, len = Math.sqrt(L);
      const lat = ((x - ax) * -dz + (z - az) * dx) / len, d = Math.hypot(x - px, z - pz);
      if (!best || d < best.d) best = { id: k, d, lat, dir: Math.atan2(dz, dx) / DEG, x: px, z: pz };
    } }
  return best;
}
/** 針先の位置。s:刺入長, angle:刺入角(度), lat0:入口の横ずれ, headErr:走行とのずれ(度), roll:固定不足による静脈の逃げ */
export function needleTip(s, angle, lat0, headErr, slip = 0) {
  return { depth: s * Math.sin(angle * DEG), along: s * Math.cos(angle * DEG), lat: lat0 + s * Math.cos(angle * DEG) * Math.sin(headErr * DEG) + slip };
}
export function tipZone(tip, vein) {
  const R2 = vein.r ** 2 - tip.lat ** 2, half = R2 > 0 ? Math.sqrt(R2) : 0;
  if (tip.depth <= 0) return 'out';
  if (half && Math.abs(tip.depth - vein.depth) <= half) return 'lumen';
  if (tip.depth > vein.depth + (half || vein.r)) return half ? 'through' : 'beside';
  return 'tissue';
}
export function angleScore(a) { // 上限30度は指針(ALM 2025)。下限側と段階づけは仮
  if (a > 35 || a < 5) return 0; if (a > 30) return .5; if (a >= 15) return 1; if (a >= 10) return .8; return .3;
}
/** 1ユーロフィルタ(手ぶれ低減)。dt を使うのでフレームレートに依存しにくい */
export class OneEuro { constructor(min = 1.2, beta = .02) { this.min = min; this.beta = beta; this.x = null; this.dx = 0; }
  a(c, dt) { const r = 2 * Math.PI * c * dt; return r / (r + 1); }
  push(v, dt) { if (this.x === null || dt > .5) { this.x = v; this.dx = 0; return v; } dt = Math.max(dt, .001);
    this.dx += this.a(1, dt) * ((v - this.x) / dt - this.dx); this.x += this.a(this.min + this.beta * Math.abs(this.dx), dt) * (v - this.x); return this.x; }
  reset() { this.x = null; } }
