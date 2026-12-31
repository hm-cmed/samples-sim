import test from 'node:test'; import assert from 'node:assert/strict';
import * as G from '../js/core/geometry.js'; import { ecgSample } from '../js/core/ecgmodel.js'; import { Session, evaluate, toCSV } from '../js/core/session.js'; import veni from '../js/procedures/venipuncture.js'; import ecg, { placeScore } from '../js/procedures/ecg.js'; import { readHand, axisOf, pickHand } from '../js/hand.js'; import { SRC } from '../js/core/sources.js';
test('胸部電極: 目標位置の触感と高さ', () => { for (const k of ['V1', 'V2']) { const p = G.palpate(G.CHEST[k]); assert.equal(p.kind, 'ics'); assert.equal(p.n, 4); } assert.equal(G.palpate(G.CHEST.V4).n, 5); assert.equal(G.CHEST.V4.y, G.CHEST.V5.y); assert.equal(G.CHEST.V5.y, G.CHEST.V6.y); assert.ok(G.CHEST.V6.x > G.CHEST.V5.x && G.CHEST.V5.x > G.CHEST.V4.x); });
test('体表座標は往復で一致', () => { for (const k in G.CHEST) { const p = G.CHEST[k], q = G.torsoPoint(p.y, G.phiOf(p)); assert.ok(G.dist3(p, q) < .5, k); } });
test('ずれの向き', () => { const p = G.torsoFromX(G.CHEST.V4.y + 20, G.CHEST.V4.x); const e = G.electrodeError('V4', p); assert.ok(e.up > 19 && e.mm > 19); assert.equal(placeScore(19), .85); assert.equal(placeScore(20), .35); });
test('針先: 20度なら血管内、横にずれると外れる', () => { const v = G.VEINS.median; assert.equal(G.tipZone(G.needleTip(11.4, 20, 0, 0), v), 'lumen'); assert.equal(G.tipZone(G.needleTip(11.4, 20, 3, 0), v), 'tissue'); assert.equal(G.tipZone(G.needleTip(20, 20, 3, 0), v), 'beside'); assert.equal(G.tipZone(G.needleTip(20, 45, 0, 0), v), 'through'); });
test('角度の採点は30度を上限にする', () => { assert.equal(G.angleScore(30), 1); assert.ok(G.angleScore(31) < 1); assert.equal(G.angleScore(45), 0); });
test('心電図モデル: 左右の手の逆でI誘導が反転、胸部は右から左へR波が増える', () => { const at = .246, n = ecgSample(at), s = ecgSample(at, { RA: 'LA', LA: 'RA' }); assert.ok(n.I > .3 && n.II > .3 && n.aVR < 0); assert.ok(s.I < -.3); const pk = k => { let m = -9, l = 9; for (let t = 0; t < .86; t += .002) { const v = ecgSample(t)[k]; if (t < .4) { m = Math.max(m, v); l = Math.min(l, v); } } return m / (m - l); }; assert.ok(pk('V1') < pk('V3') && pk('V3') < pk('V5')); });
const full = (p, res, t = 1) => { const S = new Session(p, 'exam'); for (const s of p.steps) { S.begin(s.id); S.tick(t); S.finish(s.id, res[s.id] || {}); } return S; };
const one = { tries: 1, ok: true }, multi = { score: 1, detail: '' }, rub = { sec: 20 };
const goodV = { greet: one, ident: one, pre: one, label: one, press: one, history: multi, equip: multi, finish: multi, hyg1: rub, hyg2: rub, select: { vein: 'median' }, tq: { cm: 8 }, clean: { cover: 1 }, anchor: { cm: 2.5 }, puncture: { ok: true, attempts: 1, angle: 20, head: 2, dry: 32, through: false, maxDepth: 4 }, tubes: { order: ['a'], orderOk: true, fill: [1, 1, 1, 1], inv: [5, 5, 5, 5] }, withdraw: { gauze: true, pressed: true, delay: 1, tqOn: false }, sharps: { where: 'box', device: true, sec: 5 } };
test('採血: 完璧なら100点、重大な誤りで不合格', () => { const S = full(veni, goodV); S.f.tqMax = 50; const E = evaluate(S); assert.equal(E.total, 100); assert.ok(E.pass); S.critical('recap', ''); const F = evaluate(S); assert.ok(F.total <= 59 && !F.pass); });
test('採血: 45度・駆血100秒は減点', () => { const S = full(veni, { ...goodV, puncture: { ...goodV.puncture, angle: 45 } }); S.f.tqMax = 100; const E = evaluate(S); assert.ok(E.total < 95); assert.ok(E.improve[0].text.includes('30度')); });
test('何もせず終えても順序・時間の点は付かない', () => { const E = evaluate(new Session(veni, 'exam')); assert.equal(E.total, 0); });
test('順序: 手指衛生の前の手袋は誤り', () => { const S = new Session(veni, 'exam'); S.begin('glove'); assert.equal(S.orderErr.length, 1); assert.deepEqual(S.blocked('puncture'), ['select']); });
test('心電図: 完璧なら100点、左右の手の逆は四肢項目0点', () => { const err = Object.fromEntries(Object.keys(G.CHEST).map(k => [k, { mm: 5, up: 0, left: 0 }])); const good = { ident: one, position: one, settle: one, record: one, quality: { ...one, answer: '' }, explain: multi, privacy: multi, equip: multi, finish: multi, hyg1: rub, hyg2: rub, skin: { done: 6 }, limb: { map: { RA: 'RA', LA: 'LA', RL: 'RL', LL: 'LL' } }, landmark: { wrong: 0 }, chest: { err } }; assert.equal(evaluate(full(ecg, good)).total, 100); const E = evaluate(full(ecg, { ...good, limb: { map: { RA: 'LA', LA: 'RA', RL: 'RL', LL: 'LL' } } })); assert.equal(E.items.find(i => i.step === 'limb').score, 0); });
test('定義の整合: 前提と根拠が実在し、手順の並びが前提を満たす', () => { for (const p of [veni, ecg]) { const seen = new Set(); for (const s of p.steps) { for (const k of [...(s.hard || []), ...(s.after || [])]) assert.ok(seen.has(k), `${p.id}:${s.id}<-${k}`); assert.ok(SRC[s.src]); if (s.act === 'choice' && s.opts) assert.equal(s.opts.filter(o => o[1]).length, 1); seen.add(s.id); } for (const i of p.items) assert.ok(seen.has(i.step)); } });
test('CSV: 数式は無害化し、負の数値は保つ', () => { const c = toCSV([['=1+1', -3, 'a"b']]); assert.ok(c.includes(`"'=1+1","-3","a""b"`)); });
test('道具の軸: 20度の棒を測れる', () => { const P = []; for (let s = 0; s < 80; s += .5) for (let w = -2; w <= 2; w++) P.push([20 + s * Math.cos(20 * G.DEG) + w * Math.sin(20 * G.DEG), 90 - s * Math.sin(20 * G.DEG) + w * Math.cos(20 * G.DEG)]); const a = axisOf(P); assert.ok(Math.abs(a.roll - 20) < 1); assert.ok(a.x < 25); assert.equal(axisOf(P.slice(0, 10)), null); });
test('手の読み取り: つまみ比', () => { const L = Array.from({ length: 21 }, () => ({ x: .5, y: .5 })); L[0] = { x: .5, y: .8 }; L[9] = { x: .5, y: .5 }; L[4] = { x: .5, y: .45 }; L[8] = { x: .51, y: .45 }; assert.ok(readHand(L, 4 / 3).pinchRatio < .1); });
test('1ユーロフィルタはフレームレートで結果が大きく変わらない', () => { const run = fps => { const f = new G.OneEuro(); let v; for (let t = 0; t <= 1; t += 1 / fps) v = f.push(t * 100, 1 / fps); return v; }; assert.ok(Math.abs(run(30) - run(60)) < 4); });

test('利き手の選択: 右利きは右手、反対の手だけなら使わない', () => {
  const R = { label: 'Right', wrist: { x: .3, y: .5 }, size: .2 }, L = { label: 'Left', wrist: { x: .9, y: .5 }, size: .2 };
  assert.equal(pickHand([L, R], 'Right').i, 1); assert.equal(pickHand([L, R], 'Left').i, 0);
  assert.deepEqual(pickHand([L], 'Right'), { i: -1, other: true }); assert.equal(pickHand([L], 'Right', { any: true }).i, 0);
  assert.equal(pickHand([{ ...R, label: 'Left' }], 'Right', { prev: { x: .31, y: .5 } }).i, 0); // 判定が一瞬ゆれても同じ手を追う
  assert.equal(pickHand([L], 'Right', { prev: { x: .3, y: .5 } }).i, -1);
});
test('手の角度: 手首側が高いと+で、左右の手で同じ向き', () => {
  const hand = (wx, wy) => { const L = Array.from({ length: 21 }, () => ({ x: .5, y: .5 })); L[0] = { x: wx, y: wy }; return L; };
  assert.ok(Math.abs(readHand(hand(.3, .4), 1, 1).roll - 26.6) < .1); // 右手: 鏡像の画面で手首が右
  assert.ok(Math.abs(readHand(hand(.7, .4), 1, -1).roll - 26.6) < .1); assert.ok(readHand(hand(.3, .6), 1, 1).roll < 0);
  assert.ok(readHand(hand(.51, .3), 1, 1).roll > 90); // 垂直を越えても角度が折り返さない
});
