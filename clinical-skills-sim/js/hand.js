// webカメラのハンドトラッキング(MediaPipe Hand Landmarker)。映像は端末内だけで処理し、保存も送信もしない。
import { DEG } from './core/geometry.js';
const LINKS = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
/** 21点から操作に使う値を取り出す。鏡像・縦横比補正済みの座標を渡す */
export function readHand(L, aspect) {
  const P = L.map(p => ({ x: (1 - p.x) * aspect, y: p.y })), d = (a, b) => Math.hypot(P[a].x - P[b].x, P[a].y - P[b].y), size = Math.max(d(0, 9), d(5, 17), .001);
  const tip = { x: (P[4].x + P[8].x) / 2, y: (P[4].y + P[8].y) / 2 }, dx = Math.abs(P[0].x - tip.x), up = tip.y - P[0].y;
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
  constructor() { this.state = { present: false }; this.offset = 0; this.main = 'Right'; this.color = null; this.c = document.createElement('canvas'); this.c.width = 160; this.g = this.c.getContext('2d', { willReadFrequently: true }); }
  async start(video, stream) {
    this.video = video;
    const { FilesetResolver, HandLandmarker } = await import('../vendor/mediapipe/vision_bundle.mjs');
    const base = new URL('../vendor/mediapipe/', import.meta.url).href;
    if (!this.lm) {
      const fs = { wasmLoaderPath: base + 'wasm/vision_wasm_internal.js', wasmBinaryPath: base + 'wasm/vision_wasm_internal.wasm' };
      const opt = d => ({ baseOptions: { modelAssetPath: base + 'hand_landmarker.task', delegate: d }, runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: .5, minTrackingConfidence: .5 });
      try { this.lm = await HandLandmarker.createFromOptions(fs, opt('GPU')); } catch { this.lm = await HandLandmarker.createFromOptions(fs, opt('CPU')); }
    }
    this.stream = stream || await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' }, audio: false });
    video.srcObject = this.stream; await video.play(); this.on = true; this.last = -1;
  }
  stop() { this.on = false; this.stream?.getTracks().forEach(t => t.stop()); this.state = { present: false }; }
  tick(view) {
    const v = this.video; if (!this.on || v.readyState < 2 || v.currentTime === this.last) return; this.last = v.currentTime;
    const aspect = v.videoWidth / v.videoHeight, res = this.lm.detectForVideo(v, performance.now()), H = res.landmarks;
    let h = null;
    if (H.length) { // 鏡像でない映像では左右の表示が逆になるため、利き手と反対のラベルを探す
      const want = this.main === 'Right' ? 'Left' : 'Right', hd = res.handedness || res.handednesses || []; let i = H.length > 1 ? hd.findIndex(k => k[0].categoryName === want) : 0; if (i < 0) i = 0;
      h = readHand(H[i], aspect); const was = this.state.pinch; h.pinch = was ? h.pinchRatio < .48 : h.pinchRatio < .33; h.rawRoll = h.roll; h.roll -= this.offset; h.present = true;
      h.two = H.length > 1 && Math.hypot((H[0][9].x - H[1][9].x) * aspect, H[0][9].y - H[1][9].y) < h.size * 2.2; h.count = H.length;
    }
    const tool = this.color && this.track(aspect); if (tool && h) { h.roll = tool.roll; h.x = tool.x; h.y = tool.y; h.tool = true; }
    const miss = performance.now(); if (h) { this.state = h; this.seen = miss; } else if (miss - (this.seen || 0) > 350) this.state = { present: false };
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
  draw(cv, H, tool) { const g = cv.getContext('2d'), w = cv.width, h = cv.height; g.save(); g.translate(w, 0); g.scale(-1, 1); g.drawImage(this.video, 0, 0, w, h); g.fillStyle = 'rgba(10,25,40,.25)'; g.fillRect(0, 0, w, h);
    for (const L of H) { g.strokeStyle = '#7fe0d0'; g.lineWidth = 2; g.beginPath(); for (const [a, b] of LINKS) { g.moveTo(L[a].x * w, L[a].y * h); g.lineTo(L[b].x * w, L[b].y * h); } g.stroke(); g.fillStyle = '#ffd34d'; for (const i of [4, 8]) { g.beginPath(); g.arc(L[i].x * w, L[i].y * h, 4, 0, 7); g.fill(); } }
    g.restore(); if (tool) { const r = tool.roll * DEG, x = tool.x * w, y = tool.y * h; g.strokeStyle = '#ff7a59'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(r) * 90, y - Math.sin(r) * 90); g.stroke(); } }
}
