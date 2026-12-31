// どちらの手技でも使う操作: 選択、複数選択、手指衛生、長押し
import { clamp } from '../core/geometry.js';
export const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
export function label(g, t, x, y, o = {}) { g.font = `${o.bold === false ? 500 : 700} ${o.size || 15}px system-ui,"Hiragino Sans","Noto Sans JP",sans-serif`; const w = g.measureText(t).width + 18, h = (o.size || 15) + 13; x = clamp(x - (o.left ? 0 : w / 2), 6, g.canvas.cssW - w - 6); y = clamp(y - h / 2, 6, g.canvas.cssH - h - 6); g.fillStyle = o.bg || 'rgba(15,34,48,.88)'; g.beginPath(); g.roundRect(x, y, w, h, 7); g.fill(); g.fillStyle = o.fg || '#fff'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(t, x + 9, y + h / 2 + 1); }
export const ring = (g, x, y, r, p, col = '#0e8f83', w = 5) => { g.lineWidth = w; g.strokeStyle = 'rgba(15,34,48,.18)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); g.strokeStyle = col; g.beginPath(); g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(p, 0, .9999)); g.stroke(); };
const click = (e, i) => ({ el: e, down: !i.down }); // 自動実演: 要素の上で押して離す

export function choice(ctx, st) {
  const box = el('div', 'ask'), res = { tries: 0, first: '' }; box.append(el('p', 'q', st.q)); let answered = false, next;
  const btns = st.opts.map(([t, ok, why]) => { const b = el('button', 'opt', `<span>${t}</span>`); b.onclick = () => {
    if (answered || b.disabled) return; res.tries++; if (!res.first) res.first = t; ctx.S.log('choice', { step: st.id, ok: !!ok, text: t });
    if (!ctx.guided) { b.classList.add('picked'); answered = true; res.ok = !!ok; if (!ok) res.tries = 2; setTimeout(() => ctx.done(res), 250); return; }
    b.classList.add(ok ? 'good' : 'bad'); b.append(el('small', '', why)); b.disabled = true; ctx.sfx(ok ? 'ok' : 'no');
    if (ok) { answered = true; res.ok = true; next = el('button', 'go', '次へ'); next.onclick = () => ctx.done(res); box.append(next); } }; box.append(b); return b; });
  ctx.ui.append(box);
  return { cover: true, auto: i => click(next || btns[st.opts.findIndex(o => o[1])], i) };
}
export function multi(ctx, st) {
  const box = el('div', 'ask'), sel = new Set(), n = st.opts.filter(o => o[1]).length; box.append(el('p', 'q', st.q)); const gr = el('div', 'grid'); box.append(gr); let locked = false;
  const btns = st.opts.map(([t], k) => { const b = el('button', 'opt chk', `<span>${t}</span>`); b.setAttribute('aria-pressed', 'false'); b.onclick = () => { if (locked) return; sel.has(k) ? sel.delete(k) : sel.add(k); b.setAttribute('aria-pressed', sel.has(k)); }; gr.append(b); return b; });
  const go = el('button', 'go', '決定'); box.append(go); let res; go.onclick = () => {
    if (res) return ctx.done(res); const hit = st.opts.filter((o, k) => o[1] && sel.has(k)).length, bad = st.opts.filter((o, k) => !o[1] && sel.has(k)), miss = st.opts.filter((o, k) => o[1] && !sel.has(k));
    res = { score: clamp((hit - bad.length) / n, 0, 1), detail: miss.length || bad.length ? [miss.length && '不足: ' + miss.map(o => o[0]).join('、'), bad.length && '不適切: ' + bad.map(o => o[0]).join('、')].filter(Boolean).join(' / ') : 'すべて適切に選べました' }; locked = true;
    if (!ctx.guided) return ctx.done(res); btns.forEach((b, k) => { const ok = st.opts[k][1]; b.classList.add(ok ? (sel.has(k) ? 'good' : 'miss') : sel.has(k) ? 'bad' : 'dim'); }); box.append(el('p', 'note', res.detail)); box.append(go); go.textContent = '次へ'; ctx.sfx(res.score === 1 ? 'ok' : 'no'); };
  ctx.ui.append(box);
  return { cover: true, auto: i => { const k = st.opts.findIndex((o, k) => o[1] && !sel.has(k)); return click(res || k < 0 ? go : btns[k], i); } };
}
const RUB = ['手のひら', '手の甲', '指先・爪', '指の間', '親指', '手首'];
export function rub(ctx, st) {
  let sec = 0, act = 0, lx = null, ly = 0, spd = 0, ph = 0; const btn = el('button', 'go float', '手指衛生を終える'); if (!ctx.guided) { ctx.ui.append(btn); btn.onclick = () => ctx.done({ sec }); }
  ctx.hint(ctx.hand ? 'カメラの前で、両手をこすり合わせてください' : 'ポインターを左右に動かし続けて、手をこすります');
  return { update(dt, i) { // 動いている時間だけを数える(停止は数えない)
      if (i.present) { if (lx !== null && dt > 0) spd = Math.hypot(i.x - lx, i.y - ly) / dt; lx = i.x; ly = i.y; if (spd > 110) act = .6; } else if (act > 0 && ctx.hand) act = Math.max(act, .3); // 両手が重なって見失っても少し待つ
      if (act > 0) { act -= dt; const d = dt * ctx.speed; sec += d; ph += dt * 9; } if (sec >= (ctx.guided ? st.sec : 30)) ctx.done({ sec }); },
    draw(g, w, h) { g.fillStyle = '#e8f1f3'; g.fillRect(0, 0, w, h); const x = w / 2, y = h * .46, o = act > 0 ? Math.sin(ph) * 26 : 0; ring(g, x, y, Math.min(170, h * .3), ctx.guided ? sec / st.sec : 0, '#0e8f83', 10);
      for (const s of [-1, 1]) { g.save(); g.translate(x + s * 24, y + s * o); g.rotate(s * .12); g.fillStyle = s < 0 ? '#dba583' : '#e6b896'; g.strokeStyle = '#a86f52'; g.lineWidth = 1.5; g.beginPath(); g.roundRect(-34, -8, 68, 76, 24); g.fill(); g.stroke(); for (let k = 0; k < 4; k++) { g.beginPath(); g.roundRect(-33 + k * 17, -74 + Math.abs(k - 1.4) * 9, 15, 84, 8); g.fill(); g.stroke(); } g.beginPath(); g.save(); g.translate(s * 36, 24); g.rotate(s * .6); g.roundRect(-8, -40, 16, 52, 8); g.fill(); g.stroke(); g.restore(); g.restore(); }
      if (act > 0) for (let k = 0; k < 9; k++) { g.fillStyle = 'rgba(255,255,255,.8)'; g.strokeStyle = 'rgba(80,150,170,.5)'; g.beginPath(); g.arc(x + Math.sin(k * 2.4 + ph * .1) * 90, y + Math.cos(k * 1.7 + ph * .13) * 70, 5 + k % 4 * 2, 0, 7); g.fill(); g.stroke(); }
      if (ctx.guided) label(g, `${Math.floor(sec)} / ${st.sec} 秒 ${RUB[Math.min(5, Math.floor(sec / st.sec * 6))]}`, x, y + Math.min(205, h * .37), { size: 17 }); },
    auto: () => sec > 21 && !ctx.guided ? { el: btn, down: true } : { x: ctx.w / 2 + (Math.floor(ctx.now * 2.5) % 2 ? 150 : -150), y: ctx.h * .45, down: false } };
}
export function hold(ctx, st) {
  let t = 0; ctx.hint(`円の中で${ctx.hand ? 'つまんだまま' : '押したまま'}2秒`); const R = 120; const on = i => i.present && i.down && Math.hypot(i.x - ctx.w / 2, i.y - ctx.h * .45) < R;
  return { update(dt, i) { t = on(i) ? t + dt : Math.max(0, t - dt * 2); if (t >= st.sec) ctx.done({ ok: true }); },
    draw(g, w, h) { g.fillStyle = '#e8f1f3'; g.fillRect(0, 0, w, h); const x = w / 2, y = h * .45; ring(g, x, y, R, t / st.sec, '#0e8f83', 12); const p = st.id === 'glove' ? t / st.sec : 1 - t / st.sec;
      const hand = c => { g.fillStyle = c; g.beginPath(); g.roundRect(x - 34, y - 8, 68, 78, 22); g.fill(); for (let k = 0; k < 4; k++) { g.beginPath(); g.roundRect(x - 33 + k * 17, y - 72 + Math.abs(k - 1.4) * 9, 15, 84, 8); g.fill(); } g.save(); g.translate(x + 38, y + 24); g.rotate(.6); g.beginPath(); g.roundRect(-8, -40, 16, 52, 8); g.fill(); g.restore(); };
      hand('#dba583'); g.save(); g.beginPath(); g.rect(0, y + 75 - 155 * p, w, h); g.clip(); hand('#4a90c8'); g.restore(); label(g, st.label, x, y + 160, { size: 17 }); },
    auto: () => ({ x: ctx.w / 2, y: ctx.h * .45, down: true }) };
}
