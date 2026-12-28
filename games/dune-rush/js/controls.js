// التحكم: سحب بالإصبع على النص الشمال (توجيه نسبي)، زراير فرامل/نيترو، وميل اختياري.
import { clamp } from './util.js';

export class Controls {
  constructor(appEl) {
    this.state = { steer: 0, brake: false, nitro: false, tilt: false };
    this.tiltValue = 0;
    this.keys = {};
    this._pointerId = null;
    this._startX = 0;
    this._active = false;
    this._dragSteer = 0;
    this._btnBrake = false;
    this._btnNitro = false;

    const zone = appEl.querySelector('#steerHint');
    const brake = appEl.querySelector('#btnBrake');
    const nitro = appEl.querySelector('#btnNitro');

    const start = (e) => {
      const t = e.changedTouches ? e.changedTouches[0] : e;
      this._pointerId = t.identifier ?? 'mouse';
      this._startX = t.clientX;
      this._active = true;
    };
    const move = (e) => {
      if (!this._active) return;
      let t;
      if (e.changedTouches) {
        t = [...e.changedTouches].find((x) => (x.identifier ?? 'mouse') === this._pointerId);
      } else t = e;
      if (!t) return;
      const dx = t.clientX - this._startX;
      // نسبي: ٨٠ بكسل = أقصى لفّة، ومنطقة ميتة صغيرة في النص
      const dead = 5;
      const v = Math.abs(dx) <= dead ? 0 : (dx - Math.sign(dx) * dead) / 80;
      this._dragSteer = clamp(v, -1, 1);
    };
    const end = () => { this._active = false; this._pointerId = null; this._dragSteer = 0; };

    zone.addEventListener('touchstart', start, { passive: true });
    zone.addEventListener('touchmove', move, { passive: true });
    zone.addEventListener('touchend', end, { passive: true });
    zone.addEventListener('touchcancel', end, { passive: true });
    zone.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') start(e); });
    window.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && this._active) move(e); });
    window.addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse') end(); });

    const press = (el, set) => {
      const on = (e) => { if (e.cancelable) e.preventDefault(); set(true); el.classList.add('on'); };
      const off = () => { set(false); el.classList.remove('on'); };
      el.addEventListener('touchstart', on, { passive: false });
      el.addEventListener('touchend', off, { passive: true });
      el.addEventListener('touchcancel', off, { passive: true });
      el.addEventListener('mousedown', on);
      el.addEventListener('mouseup', off);
      el.addEventListener('mouseleave', off);
    };
    press(brake, (v) => { this._btnBrake = v; });
    press(nitro, (v) => { this._btnNitro = v; });

    // كيبورد للتجربة على الكمبيوتر
    window.addEventListener('keydown', (e) => {
      this.keys[e.key] = true;
      if (e.key === ' ') e.preventDefault();
    });
    window.addEventListener('keyup', (e) => { this.keys[e.key] = false; });

    this._tiltHandler = (e) => {
      if (!this.state.tilt) return;
      const angle = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
      let v = 0;
      if (angle === 90) v = e.beta || 0;
      else if (angle === 270 || angle === -90) v = -(e.beta || 0);
      else v = e.gamma || 0;
      this.tiltValue = clamp(v / 22, -1, 1);
    };
  }

  enableTilt(on) {
    this.state.tilt = on;
    if (on) {
      if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) {
        DeviceOrientationEvent.requestPermission().catch(() => {});
      }
      window.addEventListener('deviceorientation', this._tiltHandler);
    } else {
      window.removeEventListener('deviceorientation', this._tiltHandler);
      this.tiltValue = 0;
    }
  }

  update() {
    const k = this.keys;
    let steer = this._active ? this._dragSteer : 0;
    if (k.ArrowLeft || k.a || k.A) steer = -1;
    else if (k.ArrowRight || k.d || k.D) steer = 1;
    this.state.steer = steer;
    this.state.brake = this._btnBrake || !!(k.ArrowDown || k.s || k.S);
    this.state.nitro = this._btnNitro || !!k.Shift;
    if (this.state.tilt && Math.abs(this.tiltValue) > 0.06) this.state.steer = this.tiltValue;
    return this.state;
  }
}
