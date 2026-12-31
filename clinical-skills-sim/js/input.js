// 入力を1か所に集める。マウス・指・カメラの手・自動実演が、同じ形のデータを返す。
// x,y: ステージ内の画素, down: つかむ/押す, roll: 道具の傾き(度, 0=水平, +=手元側が高い), flip: 手の裏表(±1, 不明は0)
import { OneEuro, clamp } from './core/geometry.js';
export class Input {
  constructor(stage) {
    this.stage = stage; this.source = 'mouse'; this.hand = null; this.auto = null; this.rollMouse = 20;
    this.s = { x: 0, y: 0, down: false, roll: 20, flip: 0, present: false, two: false }; this.m = { x: 0, y: 0, down: false, present: false };
    this.fx = new OneEuro(1.4, .012); this.fy = new OneEuro(1.4, .012); this.fr = new OneEuro(.9, .01); this.prev = false; this.still = { x: 0, y: 0, t: 0 }; this.dwell = false; this.latched = false;
    const pos = e => { const r = stage.getBoundingClientRect(); this.m.x = e.clientX - r.left; this.m.y = e.clientY - r.top; this.m.present = true; };
    this.ac = new AbortController(); const signal = this.ac.signal; addEventListener('pointermove', pos, { passive: true, signal });
    stage.addEventListener('pointerdown', e => { pos(e); if (e.button === 0 && !e.target.closest('button,input,label')) { this.m.down = true; this.pulse = true; } });
    addEventListener('pointerup', e => { pos(e); this.m.down = false; }, { signal }); addEventListener('pointercancel', () => { this.m.down = false; }, { signal });
    stage.addEventListener('wheel', e => { e.preventDefault(); this.turn(-Math.sign(e.deltaY) * 2); }, { passive: false });
    addEventListener('keydown', e => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (e.key === 'q' || e.key === 'ArrowUp') this.turn(2); else if (e.key === 'e' || e.key === 'ArrowDown') this.turn(-2); else return; e.preventDefault(); }, { signal });
  }
  dispose() { this.ac.abort(); }
  turn(d) { this.rollMouse = clamp(this.rollMouse + d, -60, 80); this.onturn?.(this.rollMouse); }
  setSource(s) { this.source = s; this.fx.reset(); this.fy.reset(); this.fr.reset(); this.prev = false; this.latched = false; }
  /** 毎フレーム1回。押した瞬間/離した瞬間も返す */
  poll(dt) {
    const s = this.s, W = this.stage.clientWidth, H = this.stage.clientHeight;
    if (this.auto) { const a = this.auto; Object.assign(s, { x: a.x, y: a.y, down: a.down, roll: a.roll, flip: a.flip || 0, present: true, two: true }); }
    else if (this.source === 'mouse') { Object.assign(s, { x: this.m.x, y: this.m.y, down: this.m.down || this.pulse, roll: this.rollMouse, flip: 0, present: this.m.present, two: false }); this.pulse = false; }
    else {
      const h = this.hand?.state;
      if (h?.present) { // 画面中央の約70%の範囲を、ステージ全体に対応させる
        const mx = h.portrait ? .22 : .15; s.x = this.fx.push(clamp((h.x - mx) / (1 - 2 * mx), 0, 1) * W, dt); s.y = this.fy.push(clamp((h.y - .15) / .65, 0, 1) * H, dt); s.roll = this.fr.push(h.roll, dt); s.flip = h.flip; s.two = h.two; s.present = true;
        if (this.dwell) { // 静止0.9秒で「つかむ/放す」を切り替える(実物の道具を握ったままの操作用)
          const st = this.still; if (Math.hypot(s.x - st.x, s.y - st.y) > 16) { st.x = s.x; st.y = s.y; st.t = 0; st.used = false; } else st.t += dt;
          this.dwellP = st.used ? 0 : clamp(st.t / .9, 0, 1); if (st.t > .9 && !st.used) { this.latched = !this.latched; st.used = true; } s.down = this.latched;
        } else s.down = h.pinch;
      } else { s.present = false; if (!this.dwell) s.down = false; }
    }
    const o = { ...s, justDown: s.down && !this.prev, justUp: !s.down && this.prev, source: this.auto ? 'auto' : this.source }; this.prev = s.down; return o;
  }
}
