// 電極の実際の位置から波形を作る簡易双極子モデル(教材用。診断用ではない)
import { CHEST } from './geometry.js';
const G = (t, m, s) => Math.exp(-((t - m) ** 2) / (2 * s * s));
const HEART = { x: 22, y: -165, z: 25 };
function dipole(t) { // 1拍0.86秒。x:左, y:頭側, z:前
  t %= .86; const p = G(t, .1, .022), q = G(t, .222, .008), r = G(t, .246, .0125), s = G(t, .272, .010), T = G(t, .5, .042) + .35 * G(t, .44, .04);
  return { x: .10 * p - .10 * q + 1.0 * r - .10 * s + .24 * T, y: -.10 * p + .05 * q - .95 * r + .12 * s - .20 * T, z: .03 * p + .35 * q - .38 * r - .25 * s + .16 * T };
}
const LIMBV = { RA: [-.87, .5], LA: [.87, .5], LL: [.12, -1], RL: [-.12, -1] };
export const LEADS = ['I', 'II', 'III', 'aVR', 'aVL', 'aVF', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6'];
/** limbs: {RA:'LA',...} 電極→実際に貼った部位, chest:{V1:{x,y,z}} , noise:皮膚前処理不足 */
export function ecgSample(t, limbs = {}, chest = {}, noise = 0) {
  const D = dipole(t), site = k => { const v = LIMBV[limbs[k] || k]; return .62 * (D.x * v[0] + D.y * v[1]); };
  const RA = site('RA'), LA = site('LA'), LL = site('LL'), W = (RA + LA + LL) / 3, o = {};
  o.I = LA - RA; o.II = LL - RA; o.III = LL - LA; o.aVR = RA - (LA + LL) / 2; o.aVL = LA - (RA + LL) / 2; o.aVF = LL - (RA + LA) / 2;
  for (const k of ['V1', 'V2', 'V3', 'V4', 'V5', 'V6']) {
    const p = chest[k] || CHEST[k], x = p.x - HEART.x, y = p.y - HEART.y, z = p.z - HEART.z, R = Math.hypot(x, y, z);
    o[k] = 1.5 * (D.x * x + D.y * y + D.z * z) / R * (100 / R) ** 1.3 - W;
  }
  if (noise) LEADS.forEach((k, i) => { o[k] += noise * (.10 * Math.sin(t * 2.1 + i) + .05 * Math.sin(t * 314 + i * 2) + .03 * Math.sin(t * 171 + i)); });
  return o;
}
