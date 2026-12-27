// الواجهة: تحديث الأرقام والعدادات والأزرار.
import { fmtTime } from './util.js';

export class Hud {
  constructor() {
    this.el = {
      hud: document.getElementById('hud'),
      lap: document.getElementById('lapVal'),
      time: document.getElementById('timeVal'),
      best: document.getElementById('bestVal'),
      bestStart: document.getElementById('bestStart'),
      speed: document.getElementById('speedVal'),
      nitro: document.getElementById('nitroBar'),
      nitroWrap: document.getElementById('nitroWrap'),
      arrow: document.getElementById('arrow'),
      dist: document.getElementById('distVal'),
      q: document.getElementById('qVal'),
      fps: document.getElementById('fpsVal'),
      fpsChip: document.getElementById('fpsChip'),
      countdown: document.getElementById('countdown'),
      finish: document.getElementById('finishScreen'),
      finishBody: document.getElementById('finishBody'),
      start: document.getElementById('startScreen'),
      settings: document.getElementById('settings'),
      howTo: document.getElementById('howTo'),
      credits: document.getElementById('credits'),
      autoNote: document.getElementById('autoNote'),
      perfNote: document.getElementById('perfNote'),
      qualityOpts: document.getElementById('qualityOpts'),
      loading: document.getElementById('loading'),
      loadBar: document.getElementById('loadBar'),
    };
    this._lastSpeed = -1;
  }

  show(v, id) { this.el[id].classList.toggle('hidden', !v); }

  setLoading(p, text) {
    if (text) this.el.loading.firstElementChild.firstChild.textContent = text;
    this.el.loadBar.style.width = `${Math.round(p * 100)}%`;
    if (p >= 1) setTimeout(() => this.el.loading.classList.add('hidden'), 220);
  }

  setBest(ms) {
    const txt = ms ? fmtTime(ms * 1000) : '—';
    this.el.best.textContent = txt;
    this.el.bestStart.textContent = txt;
  }

  update(s) {
    const spd = Math.round(s.speedKmh);
    if (spd !== this._lastSpeed) {
      this.el.speed.innerHTML = `${spd}<small>كم/س</small>`;
      this._lastSpeed = spd;
    }
    this.el.lap.textContent = `${Math.min(s.lap, 3)}/3`;
    this.el.time.textContent = fmtTime(s.lapTime * 1000);
    this.el.nitro.style.width = `${Math.round(s.nitro * 100)}%`;
    this.el.nitroWrap.classList.toggle('low', s.nitro < 0.25);
    this.el.arrow.style.transform = `rotate(${s.arrow}rad)`;
    this.el.dist.textContent = Math.round(s.dist);
    if (s.fps !== undefined) this.el.fps.textContent = Math.round(s.fps);
  }

  setQuality(label, key) {
    this.el.q.textContent = label;
    for (const o of this.el.qualityOpts.children) o.classList.toggle('sel', o.dataset.q === key);
  }

  countdown(text, isGo = false) {
    const c = this.el.countdown;
    if (!text) { c.classList.add('hidden'); c.textContent = ''; return; }
    c.classList.remove('hidden');
    c.innerHTML = isGo ? '<span class="go">GO</span>' : text;
  }

  finish(total, bestLap, isRecord) {
    const rows = [
      `الزمن الكلي: <b>${fmtTime(total * 1000)}</b>`,
      `أفضل لفة: <b>${fmtTime(bestLap * 1000)}</b>`,
    ];
    if (isRecord) rows.push('<b style="color:#f6d998">رقم قياسي جديد 🏆</b>');
    this.el.finishBody.innerHTML = rows.join('<br>');
    this.show(true, 'finish');
  }
}
