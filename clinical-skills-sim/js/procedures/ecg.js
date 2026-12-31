const multi = r => ({ score: r.score, detail: r.detail });
const one = r => ({ score: r.tries === 1 ? 1 : r.ok ? .3 : 0, detail: r.tries === 1 ? '適切な方法を選べました' : `最初の選択: 「${r.first}」` });
export const CHEST_COL = { V1: ['赤', '#d23b33'], V2: ['黄', '#e8bf20'], V3: ['緑', '#2f9a57'], V4: ['茶', '#8a5a36'], V5: ['黒', '#2a2a2e'], V6: ['紫', '#7b4aa8'] };
export const LIMB_COL = { RA: ['赤', '#d23b33', '右手'], LA: ['黄', '#e8bf20', '左手'], RL: ['黒', '#2a2a2e', '右足'], LL: ['緑', '#2f9a57', '左足'] };
/** 19mm以内=許容(文献)。10mm以内を満点、19〜30mmを部分点とするのは仮 */
export const placeScore = mm => mm == null ? 0 : mm <= 10 ? 1 : mm <= 19 ? .85 : mm <= 30 ? .35 : 0;
export function errText(e) { if (!e) return '貼られていません'; const a = []; if (Math.abs(e.up) > 6) a.push(`${Math.abs(e.up).toFixed(0)}mm ${e.up > 0 ? '頭側' : '足側'}`); if (Math.abs(e.left) > 6) a.push(`${Math.abs(e.left).toFixed(0)}mm ${e.left > 0 ? '左外側' : '右側'}`); return `ずれ ${e.mm.toFixed(0)}mm${a.length ? '(' + a.join('・') + 'へ)' : ''}`; }
const POS = { V1: '第4肋間・胸骨右縁', V2: '第4肋間・胸骨左縁', V3: 'V2とV4の中点', V4: '第5肋間・左鎖骨中線', V5: 'V4と同じ高さ・左前腋窩線', V6: 'V4と同じ高さ・左中腋窩線' };
export const CHEST_POS = POS;
export default {
  id: 'ecg', title: '12誘導心電図の電極装着', sub: '四肢4・胸部6電極(IEC色)', targetSec: 400,
  goal: '患者に配慮しながら、胸骨角から肋間を数えて10個の電極を正しい位置に貼り、判読できる記録を得る。',
  steps: [
    { id: 'ident', ph: '準備', name: '挨拶と患者の確認', act: 'choice', src: 'EDU', why: '別の患者の心電図は、誤った診断と治療につながります。',
      q: '最初にどう声をかけますか。', opts: [
        ['「○○と申します。お名前と生年月日を教えてください」と聞き、依頼と照合する', 1, '名乗ったうえで、2つの識別情報を本人から聞いています。'], ['「鈴木さんですね、始めます」', 0, '「はい」で済む聞き方は取り違えを見逃します。'], ['依頼票だけを見て始める', 0, '本人と照合していません。']] },
    { id: 'explain', ph: '準備', name: '説明と同意', act: 'multi', src: 'EDU', after: ['ident'], why: '不安や寒さによる筋肉の緊張は、波形の乱れにもなります。',
      q: '検査の前に伝えること・聞くことを、すべて選んでください。', opts: [
        ['心臓の電気を記録する検査で、痛みや電気が流れる感じはないこと', 1], ['胸・手首・足首を出す必要があること', 1], ['テープやアルコールでかぶれたことがあるか', 1], ['検査を行ってよいか(同意)', 1], ['検査中は深呼吸を続けること', 0], ['結果は必ず正常であること', 0]] },
    { id: 'privacy', ph: '準備', name: '環境とプライバシー', act: 'multi', src: 'EDU', after: ['explain'], why: '露出は必要な時間と範囲だけにします。寒さによるふるえは筋電図の混入を招きます。',
      q: '環境を整えます。適切なものをすべて選んでください。', opts: [
        ['カーテンを閉める', 1], ['寒くない室温にする', 1], ['タオルをかけ、必要な所だけ露出する', 1], ['希望があれば付き添いや同性の担当者に配慮する', 1], ['服の上から電極を貼る', 0], ['扉を開けたままにする', 0]] },
    { id: 'position', ph: '準備', name: '体位', act: 'choice', src: 'EDU', after: ['explain'], why: '体位が変わると波形も変わります。仰臥位が難しいときは、とった体位を記録に残します。',
      q: '標準的な体位はどれですか。', opts: [
        ['左側を下にした側臥位', 0, '側臥位では心臓の位置が変わり、波形が変化します。'], ['仰臥位で、腕は体の横、手足の力を抜く', 1, '力が抜けた仰臥位が標準です。'], ['座って腕を組む', 0, '腕の緊張で筋電図が混入します。']] },
    { id: 'equip', ph: '準備', name: '物品の準備', act: 'multi', src: 'EDU', why: '乾いた電極は接触不良の原因です。期限と密封を確かめます。',
      q: '準備するものをすべて選んでください。', opts: [
        ['心電計と10本の誘導コード', 1], ['期限内の電極10枚と予備', 1], ['アルコール綿・ガーゼ', 1], ['タオル', 1], ['乾いた使用済み電極', 0], ['除細動パッド', 0]] },
    { id: 'hyg1', ph: '準備', name: '手指衛生(実施前)', act: 'rub', sec: 20, src: 'EDU', why: '患者に触れる前に行います。' },
    { id: 'skin', ph: '装着', name: '皮膚の前処理', act: 'skin', src: 'EDU', after: ['hyg1', 'privacy'], why: '汗や皮脂を拭くと接触抵抗が下がり、基線の揺れと雑音が減ります。' },
    { id: 'limb', ph: '装着', name: '四肢電極の装着', act: 'limb', src: 'AHA', after: ['skin', 'position'], why: '右手 赤・左手 黄・右足 黒・左足 緑。左右を逆にするとI誘導が反転し、誤診を招きます。' },
    { id: 'landmark', ph: '装着', name: '胸骨角から肋間を数える', act: 'landmark', src: 'ACC', after: ['hyg1', 'privacy'], why: '胸骨角の横が第2肋骨です。そのすぐ下が第2肋間で、そこから第4肋間まで数えます。V1・V2を高く貼る誤りが最も多く報告されています。' },
    { id: 'chest', ph: '装着', name: '胸部電極の装着', act: 'chest', src: 'AHA', after: ['skin', 'landmark'], why: 'V1 → V2 → V4 → V3 → V5 → V6 の順なら、V3を中点に、V5・V6をV4の高さにそろえられます。' },
    { id: 'settle', ph: '記録', name: '記録前の声かけ', act: 'choice', src: 'EDU', after: ['chest', 'limb'], why: '体動・会話・力みは、基線の揺れと筋電図の原因です。',
      q: '記録の直前に、何と伝えますか。', opts: [
        ['「大きく深呼吸を続けてください」', 0, '深呼吸は基線の揺れを起こします。'], ['「力を抜いて、普段どおりの呼吸で、少しの間動かず話さずにいてください」', 1, '雑音の少ない記録が得られます。'], ['「手をしっかり握っていてください」', 0, '筋電図が混入します。']] },
    { id: 'record', ph: '記録', name: '記録条件', act: 'choice', src: 'AHA', hard: ['limb', 'chest'], why: '25mm/秒・10mm/mVが標準です。変えたときは記録に明記します。',
      q: '標準の記録条件はどれですか。', opts: [
        ['紙送り 50mm/秒、感度 5mm/mV', 0, '波形の幅と高さが標準と変わります。'], ['紙送り 25mm/秒、感度 10mm/mV', 1, '標準条件です。'], ['条件は毎回自由に決める', 0, '前回との比較ができなくなります。']] },
    { id: 'quality', ph: '記録', name: '波形の点検', act: 'quality', src: 'AHA', hard: ['record'], why: '印刷して終わりにせず、電極を外す前に、つけ間違いと雑音を点検します。' },
    { id: 'finish', ph: '片づけ', name: '終了とラベル', act: 'multi', src: 'EDU', after: ['quality'], why: '体位や電極位置を変えたときに記録がないと、次の比較で誤ります。',
      q: '終了時に行うことを、すべて選んでください。', opts: [
        ['記録に患者名・日時・症状の有無を残す', 1], ['標準と違う位置や体位なら、その内容を書く', 1], ['電極をやさしくはがし、皮膚の発赤を見る', 1], ['衣服を整え、終了を伝える', 1], ['使った電極を次の患者に使う', 0]] },
    { id: 'hyg2', ph: '片づけ', name: '手指衛生(実施後)', act: 'rub', sec: 20, src: 'EDU', after: ['finish'], why: '患者に触れた後にも行います。' },
  ],
  items: [
    { step: 'ident', cat: 'safety', w: 4, text: '2つの識別情報で患者を確認した', judge: one, fix: '名前と生年月日を、本人に言ってもらいます。' },
    { step: 'explain', cat: 'comm', w: 2, text: '検査を説明し、同意とかぶれの有無を確認した', judge: multi, fix: '「痛くない・どこを出すか・かぶれ・同意」の4点を伝えます。' },
    { step: 'privacy', cat: 'comm', w: 3, text: 'プライバシーと室温に配慮した', judge: multi, fix: 'カーテン・室温・タオルを、露出の前に整えます。' },
    { step: 'position', cat: 'tech', w: 1, text: '力の抜けた仰臥位にした', judge: one, fix: '仰臥位で腕を体の横に置き、力を抜いてもらいます。' },
    { step: 'equip', cat: 'safety', w: 2, text: '必要物品を準備した', judge: multi, fix: '電極の期限と密封も確認します。' },
    { step: 'hyg1', cat: 'safety', w: 3, text: '実施前に手指衛生をした', judge: r => ({ score: r.sec / 20, detail: `こすった時間 ${r.sec.toFixed(0)}秒(目標20秒)` }), fix: '20秒以上、指先と親指までこすります。' },
    { step: 'skin', cat: 'safety', w: 2, text: '電極を貼る部位の皮膚を拭いた', judge: r => ({ score: r.done / 6, detail: `拭いた部位 ${r.done}/6` }), fix: '貼る6か所すべてを拭き、乾かします。' },
    { step: 'limb', cat: 'tech', w: 5, text: '四肢電極を正しい手足に貼った', judge: r => { const bad = Object.keys(LIMB_COL).filter(k => r.map[k] !== k); return { score: bad.length ? 0 : 1, detail: bad.length ? '違う手足: ' + bad.map(k => `${LIMB_COL[k][0]}→${LIMB_COL[r.map[k]]?.[2] || '未装着'}`).join('、') : '4つとも正しい位置' }; }, fix: '貼った後に「右手 赤、左手 黄、右足 黒、左足 緑」と指さし確認します。' },
    { step: 'landmark', cat: 'tech', w: 4, text: '胸骨角から第4肋間までを触れて数えた', judge: r => ({ score: r.wrong === 0 ? 1 : r.wrong <= 2 ? .6 : .2, detail: `数え違い ${r.wrong}回` }), fix: '胸骨の上を指でたどり、横に走る隆起(胸骨角)を必ず出発点にします。' },
    ...Object.keys(POS).map(k => ({ step: 'chest', cat: 'tech', w: 3, lead: k, text: `${k} を ${POS[k]} に貼った`, judge: r => ({ score: placeScore(r.err[k]?.mm), detail: errText(r.err[k]) }),
      fix: { V1: '高く貼る誤りが多い部位です。胸骨角から数え直します。', V2: 'V1と同じ第4肋間です。左右の高さをそろえます。', V3: '先にV4を貼り、V2と結ぶ線の真ん中に貼ります。', V4: '鎖骨の両端を触れて中点を決め、第5肋間まで下ろします。乳房があるときは下に貼ります。', V5: '肋間を追わず、V4から水平に外側へ進みます。', V6: '腋窩の中央から下ろした線と、V4の高さの交点です。側面から確かめます。' }[k] })),
    { step: 'settle', cat: 'comm', w: 1, text: '安静を保つ声かけをした', judge: one, fix: '「力を抜いて、普段の呼吸で、話さずに」と伝えます。' },
    { step: 'record', cat: 'tech', w: 1, text: '標準の記録条件を選んだ', judge: one, fix: '25mm/秒・10mm/mV を記録の端で確認します。' },
    { step: 'quality', cat: 'tech', w: 3, text: '波形を点検し、問題を正しく見分けた', judge: r => ({ score: r.tries === 1 ? 1 : .3, detail: `正しい判断: ${r.answer}` }), fix: 'I誘導が下向きでaVRが上向きなら、まず左右の手のつけ間違いを疑います。' },
    { step: 'finish', cat: 'safety', w: 2, text: '記録・皮膚・衣服を確認して終えた', judge: multi, fix: '「記録・皮膚・衣服・声かけ」の順に確認します。' },
    { step: 'hyg2', cat: 'safety', w: 2, text: '実施後に手指衛生をした', judge: r => ({ score: r.sec / 20, detail: `こすった時間 ${r.sec.toFixed(0)}秒(目標20秒)` }), fix: '終わったら必ず行います。' },
  ],
};
