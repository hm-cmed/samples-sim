// 1回の実施の記録と採点。DOM・乱数・描画に依存しない(テスト可能)
import { clamp } from './geometry.js';
export const CAT = {
  comm: { name: '患者への配慮', w: 15 }, safety: { name: '準備・感染対策・安全', w: 25 },
  tech: { name: '手技の正確さ', w: 40 }, order: { name: '順序', w: 10 }, time: { name: '時間', w: 10 },
};
export const PASS = 80; // 合格点(仮)
export class Session {
  constructor(proc, mode) { this.proc = proc; this.mode = mode; this.t = 0; this.r = {}; this.events = []; this.orderErr = []; this.crit = []; this.done = new Set(); this.f = {}; this.assisted = false; }
  tick(dt) { this.t += dt; }
  log(type, data = {}) { this.events.push({ t: +this.t.toFixed(2), type, ...data }); }
  /** 物理的に実施できない前提条件の未実施を返す */
  blocked(id) { return (this.step(id).hard || []).filter(h => !this.done.has(h)); }
  step(id) { return this.proc.steps.find(s => s.id === id); }
  begin(id) {
    const s = this.step(id); this.cur = id;
    const miss = (s.after || []).filter(h => !this.done.has(h));
    if (miss.length && !this.done.has(id)) { this.orderErr.push({ id, miss }); this.log('order_error', { step: id, missing: miss.join('|') }); }
    this.r[id] = { ...(this.r[id] || {}), t0: this.r[id]?.t0 ?? this.t }; this.log('step_start', { step: id });
  }
  finish(id, res = {}) { Object.assign(this.r[id], res, { t1: this.t }); this.done.add(id); this.log('step_end', { step: id }); this.cur = null; }
  critical(id, text) { if (!this.crit.some(c => c.id === id)) { this.crit.push({ id, text }); this.log('critical', { id }); } }
}
export function evaluate(S) {
  const P = S.proc, items = P.items.map(it => {
    const did = S.done.has(it.step); let j = did ? it.judge(S.r[it.step], S) : { score: 0, detail: '実施していません' };
    if (typeof j === 'boolean') j = { score: j ? 1 : 0 };
    return { ...it, judge: undefined, score: clamp(j.score || 0, 0, 1), detail: j.detail || '' };
  });
  const cats = {};
  for (const c of ['comm', 'safety', 'tech']) { const L = items.filter(i => i.cat === c), W = L.reduce((a, i) => a + i.w, 0); cats[c] = W ? L.reduce((a, i) => a + i.w * i.score, 0) / W : 1; }
  const missed = P.steps.filter(s => !S.done.has(s.id));
  // 未実施が多いのに「順序が正しい・速い」とは評価しない
  const cover = 1 - missed.length / P.steps.length;
  cats.order = clamp(1 - .2 * S.orderErr.length, 0, 1) * cover;
  cats.time = clamp(2 - S.t / P.targetSec, 0, 1) * cover;
  let total = Object.keys(CAT).reduce((a, c) => a + CAT[c].w * cats[c], 0);
  if (S.crit.length) total = Math.min(total, 59);
  total = Math.round(total);
  const pass = total >= PASS && !S.crit.length;
  const grade = S.crit.length ? '要再練習' : total >= 90 ? '優' : total >= PASS ? '良' : total >= 65 ? 'あと少し' : '要再練習';
  // 改善の優先順位: 重大な誤り → 失点の大きい項目
  const improve = items.filter(i => i.score < .99).map(i => ({ ...i, loss: CAT[i.cat].w * i.w * (1 - i.score) / items.filter(x => x.cat === i.cat).reduce((a, x) => a + x.w, 0) })).sort((a, b) => b.loss - a.loss);
  const good = items.filter(i => i.score >= .99).sort((a, b) => b.w - a.w);
  return { items, cats, total, pass, grade, improve, good, missed, crit: S.crit, orderErr: S.orderErr, time: S.t };
}
/** 式として実行されうるセル(= + - @ で始まる)を無害化してCSVにする */
export function toCSV(rows) {
  return '\ufeff' + rows.map(r => r.map(v => { let s = String(v ?? ''); if (typeof v !== 'number' && /^[=+\-@\t]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }).join(',')).join('\r\n');
}
