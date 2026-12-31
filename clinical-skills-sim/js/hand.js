// webカメラのハンドトラッキング(MediaPipe Hand Landmarker)。映像は端末内だけで処理し、保存も送信もしない。
import { DEG } from './core/geometry.js';
export const MOBILE = globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;
const LINKS = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
/** 使う手を選ぶ。鏡像にしていないカメラ映像では、認識の Left/Right は本人の左右と一致する(写真で確認済み)。
 *  hands: [{label, wrist:{x,y}, size, pinch}], prev: 直前に使った手首の位置。戻り値は {i, other}。i<0 は使う手なし */
export function pickHand(hands, main, { any = false, prev = null } = {}) {
  if (!hands.length) return { i: -1, other: false };
  const own = hands.map((h, i) => ({ ...h, i })).filter(h => h.label === main), far = h => prev ? Math.hypot(h.wrist.x - prev.x, h.wrist.y - prev.y) : 0;
  if (any) { const p = hands.findIndex(h => h.pinch); return { i: p >= 0 ? p : own[0]?.i ?? 0, other: false }; }
  if (own.length) return { i: own.sort((a, b) => far(a) - far(b))[0].i, other: false };
  const near = prev ? hands.findIndex(h => far(h) < h.size * .6) : -1; // 握り方によって左右の判定が一瞬ゆれても、同じ手を追い続ける
  return near >= 0 ? { i: near, other: false } : { i: -1, other: true };
}
/** 21点から操作に使う値を取り出す。鏡像にする前の座標を渡し、中で鏡像と縦横比を補正する。
 *  roll は手首側が指先より高いと+。side は鏡像の画面で手首が指先のどちら側にあるか(右手=1, 左手=-1) */
export function readHand(L, aspect, side = 1) {
  const P = L.map(p => ({ x: (1 - p.x) * aspect, y: p.y })), d = (a, b) => Math.hypot(P[a].x - P[b].x, P[a].y - P[b].y), size = Math.max(d(0, 9), d(5, 17), .001);
  const tip = { x: (P[4].x + P[8].x) / 2, y: (P[4].y + P[8].y) / 2 }, dx = (P[0].x - tip.x) * side, up = tip.y - P[0].y;
  const cross = (P[5].x - P[0].x) * (P[17].y - P[0].y) - (P[5].y - P[0].y) * (P[17].x - P[0].x);
  return { x: tip.x / aspect, y: tip.y, pinchRatio: d(4, 8) / size, roll: Math.atan2(up, dx) / DEG, flip: Math.abs(cross) > .12 * size * size ? Math.sign(cross) : 0, size };
}
/** 色画素の主軸から、棒状の道具の傾きと先端(画面左側の端)を求める */
export function axisOf(pts) {
  const n = pts.length; if (n < 25) return null; let mx = 0, my = 0; for (const p of pts) { mx += p[0]; my += p[1]; } mx /= n; my /= n;
  let a = 0, b = 0, c = 0; for (const p of pts) { const x = p[0] - mx, y = p[1] - my; a += x * x; b += x * y; c += y * y; }
  const th = .5 * Math.atan2(2 * b, a - c), l1 = (a + c) / 2 + Math.hypot((a - c) / 2, b), l2 = Math.max((a + c) / 2 - Math.hypot((a - c) / 2, b), 1e-6);
  if (l1 / l2 < 6) return null; // 細長くないものは道具とみなさない
  const ux = Math.cos(th), uy = Math.sin(th), pr = pts.map(p => (p[0] - mx) * ux + (p[1] - my) * uy).sort((p, q) => p - q), lo = pr[Math.floor(n * .02)];
  return { roll: -th / DEG, x: mx + ux * lo, y: my + uy * lo };
}
export class HandTracker {
  constructor() { this.state = { present: false }; this.offset = 0; this.main = 'Right'; this.any = false; this.force = false; this.prev = null; this.color = null; this.c = document.createElement('canvas'); this.c.width = 160; this.g = this.c.getContext('2d', { willReadFrequently: true }); }
  /** カメラ→認識の順に準備する(スマホでは、ボタンを押した直後にカメラを求める必要がある)。onstage に進み具合を渡す */
  async start(video, stream, onstage = () => {}) {
    this.video = video; this.error = null; onstage('camera');
    this.stream = stream || await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }, audio: false });
    video.srcObject = this.stream; try { await video.play(); } catch (e) { this.stop(); throw Object.assign(new Error('video.play: ' + e.message), { name: 'PlayError' }); }
    try { onstage('model'); if (!this.lm) await this.load('GPU'); } catch (e) { this.stop(); throw e; }
    this.on = true; this.last = -1; this.ran = 0; this.ms = 0; this.fps = 0; this.found = 0; this.t0 = performance.now();
  }
  /** GPU から始め、失敗したら CPU を試す(スマホの機種によっては GPU が正しく動かない) */
  async load(mode) {
    const { FilesetResolver, HandLandmarker } = await import('../vendor/mediapipe/vision_bundle.mjs');
    if (!await FilesetResolver.isSimdSupported()) throw Object.assign(new Error('WebAssembly SIMD なし'), { name: 'OldBrowser' });
    const base = new URL('../vendor/mediapipe/', import.meta.url).href, fs = { wasmLoaderPath: base + 'wasm/vision_wasm_internal.js', wasmBinaryPath: base + 'wasm/vision_wasm_internal.wasm' };
    const make = d => HandLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: base + 'hand_landmarker.task', delegate: d }, runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: .5, minTrackingConfidence: .5 });
    const old = this.lm; this.lm = null; try { old?.close(); } catch { /* 壊れた状態でも作り直す */ }
    try { this.lm = await make(mode); this.mode = mode; } catch { const o = mode === 'GPU' ? 'CPU' : 'GPU'; this.lm = await make(o); this.mode = o; }
  }
  /** 認識の方式を切り替える */
  async swap() { if (this.busy) return; this.busy = true; try { await this.load(this.mode === 'GPU' ? 'CPU' : 'GPU'); this.error = null; this.found = 0; this.t0 = performance.now(); } catch (e) { this.error = e; } finally { this.busy = false; } }
  get info() { const v = this.video; return `映像 ${v?.videoWidth || 0}×${v?.videoHeight || 0}・方式 ${this.mode || '—'}・毎秒${this.fps ? this.fps.toFixed(0) : 0}回${this.error ? '・エラー ' + String(this.error.message || this.error).slice(0, 120) : ''}`; }
  /** 認識を1回実行する。スマホの CPU 方式では、縮小した画像を渡して軽くする */
  detect(v, now) {
    let src = v; if (MOBILE && this.mode === 'CPU') { const k = Math.min(1, 480 / Math.max(v.videoWidth, v.videoHeight)); this.ic ??= document.createElement('canvas'); const w = Math.round(v.videoWidth * k), h = Math.round(v.videoHeight * k); if (this.ic.width !== w || this.ic.height !== h) { this.ic.width = w; this.ic.height = h; } this.ic.getContext('2d').drawImage(v, 0, 0, w, h); src = this.ic; }
    return this.lm.detectForVideo(src, now);
  }
  stop() { this.on = false; this.stream?.getTracks().forEach(t => t.stop()); this.state = { present: false }; }
  tick(view) {
    const v = this.video, t = performance.now(); if (!this.on || this.busy || !this.lm || v.readyState < 2 || !v.videoWidth) return;
    if (v.currentTime === this.last ? t - this.ran < 200 : MOBILE && t - this.ran < 45) return; // 再生位置が進まない機種でも、間隔をあけて読む
    if (this.ran) this.fps = this.fps * .9 + 100 / Math.max(1, t - this.ran); this.last = v.currentTime; this.ran = t;
    const aspect = v.videoWidth / v.videoHeight; let res; try { res = this.detect(v, t); } catch (e) { console.warn(e); if (!this.retried) { this.retried = true; this.swap(); } else this.error = e; return; } const H = res.landmarks; if (H.length) this.found++;
    let h = null;
    const now = performance.now(), hd = res.handedness || res.handednesses || [], side = this.main === 'Right' ? 1 : -1, all = H.map((L, i) => { const q = readHand(L, aspect, side); return { label: hd[i]?.[0]?.categoryName, wrist: { x: L[0].x * aspect, y: L[0].y }, size: q.size, pinch: q.pinchRatio < .4, q }; });
    if (now - (this.seen || 0) > 350) this.prev = null;
    const pick = pickHand(all, this.main, { any: this.any || this.force, prev: this.prev }); this.other = pick.other; this.used = pick.i;
    if (pick.i >= 0) {
      h = all[pick.i].q; this.prev = this.any ? null : all[pick.i].wrist; const was = this.state.pinch; h.pinch = was ? h.pinchRatio < .48 : h.pinchRatio < .33; h.rawRoll = h.roll; h.roll = ((h.roll - this.offset + 540) % 360) - 180; h.present = true; h.portrait = aspect < 1;
      h.two = H.length > 1 && Math.hypot((H[0][9].x - H[1][9].x) * aspect, H[0][9].y - H[1][9].y) < h.size * 2.2; h.count = H.length;
    }
    const tool = this.color && this.track(aspect); if (tool && h) { h.roll = tool.roll; h.x = tool.x; h.y = tool.y; h.tool = true; }
    if (h) { this.state = h; this.seen = now; } else if (now - (this.seen || 0) > 350) this.state = { present: false };
    if (view) this.draw(view, H, tool);
  }
  frame(aspect) { this.c.height = Math.round(160 / aspect); this.g.drawImage(this.video, 0, 0, 160, this.c.height); return this.g.getImageData(0, 0, 160, this.c.height); }
  static hsv(r, g, b) { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0; if (d) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, mx ? d / mx : 0, mx / 255]; }
  /** プレビュー上(鏡像)の位置 0-1 の色を登録 */
  sample(u, v) { const a = this.video.videoWidth / this.video.videoHeight, im = this.frame(a), X = Math.round((1 - u) * 159), Y = Math.round(v * (im.height - 1)); let r = 0, g = 0, b = 0, n = 0;
    for (let y = Y - 1; y <= Y + 1; y++) for (let x = X - 1; x <= X + 1; x++) { const i = (Math.min(im.height - 1, Math.max(0, y)) * 160 + Math.min(159, Math.max(0, x))) * 4; r += im.data[i]; g += im.data[i + 1]; b += im.data[i + 2]; n++; }
    const c = HandTracker.hsv(r / n, g / n, b / n); this.color = c[1] > .3 && c[2] > .15 ? c : null; return this.color; }
  track(aspect) { const im = this.frame(aspect), D = im.data, pts = []; const [h0, s0] = this.color;
    for (let y = 0; y < im.height; y++) for (let x = 0; x < 160; x++) { const i = (y * 160 + x) * 4, [h, s, v] = HandTracker.hsv(D[i], D[i + 1], D[i + 2]); if (s > Math.max(.28, s0 * .55) && v > .15 && Math.abs((h - h0 + 540) % 360 - 180) < 14) pts.push([159 - x, y]); }
    const a = axisOf(pts); return a && { roll: a.roll, x: a.x / 159, y: a.y / im.height }; }
  draw(cv, H, tool) { const vh = Math.round(cv.width * this.video.videoHeight / this.video.videoWidth); if (cv.height !== vh) cv.height = vh; const g = cv.getContext('2d'), w = cv.width, h = cv.height; g.save(); g.translate(w, 0); g.scale(-1, 1); g.drawImage(this.video, 0, 0, w, h); g.fillStyle = 'rgba(10,25,40,.25)'; g.fillRect(0, 0, w, h);
    for (const [n, L] of H.entries()) { g.globalAlpha = n === this.used ? 1 : .35; g.strokeStyle = '#7fe0d0'; g.lineWidth = 2; g.beginPath(); for (const [a, b] of LINKS) { g.moveTo(L[a].x * w, L[a].y * h); g.lineTo(L[b].x * w, L[b].y * h); } g.stroke(); g.fillStyle = '#ffd34d'; for (const i of [4, 8]) { g.beginPath(); g.arc(L[i].x * w, L[i].y * h, 4, 0, 7); g.fill(); } }
    g.restore(); if (tool) { const r = tool.roll * DEG, x = tool.x * w, y = tool.y * h; g.strokeStyle = '#ff7a59'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(r) * 90, y - Math.sin(r) * 90); g.stroke(); } }
}
