// إدارة الجودة: ٤ مستويات صريحة، كشف أول تشغيل، وتعديل ذاتي أثناء اللعب.
// كل حاجة هنا بتتغيّر «وهي شغالة» من غير إعادة تحميل: دقة الرسم، عدد الجزيئات،
// دقة الانعكاس وعدد مرات تحديثه، خطوات الغبار الحجمي، الظلال، كثافة النخيل/العشب،
// خطوات محاكاة القماش، وعدد شظايا الصخر. أما مقاس شبكة الأرض فبيتحدد أول مرة بس.

export const PRESETS = {
  low: {
    key: 'low', label: 'منخفض', en: 'LOW',
    pixelRatio: 0.62, shadows: true, shadowSize: 512, shadowRadius: 2,
    terrainSegs: 96, particles: 600, reflSize: 128, reflEvery: 3, dustSteps: 10,
    palms: 12, fronds: 5, grass: 0, rocks: 20, flagCols: 7, flagRows: 5, clothIter: 2,
    cells: 8, scorpions: 1, terrainDetail: 1, rippleRepeat: 1,
  },
  medium: {
    key: 'medium', label: 'متوسط', en: 'MED',
    pixelRatio: 1.0, shadows: true, shadowSize: 1024, shadowRadius: 2,
    terrainSegs: 128, particles: 1400, reflSize: 224, reflEvery: 2, dustSteps: 16,
    palms: 18, fronds: 6, grass: 160, rocks: 28, flagCols: 9, flagRows: 6, clothIter: 3,
    cells: 10, scorpions: 2, terrainDetail: 2, rippleRepeat: 1,
  },
  high: {
    key: 'high', label: 'عالي', en: 'HIGH',
    pixelRatio: 1.35, shadows: true, shadowSize: 1536, shadowRadius: 2,
    terrainSegs: 160, particles: 2600, reflSize: 384, reflEvery: 1, dustSteps: 24,
    palms: 24, fronds: 8, grass: 320, rocks: 34, flagCols: 11, flagRows: 7, clothIter: 4,
    cells: 12, scorpions: 2, terrainDetail: 2, rippleRepeat: 1,
  },
  ultra: {
    key: 'ultra', label: 'أقصى', en: 'ULTRA',
    pixelRatio: 2.0, shadows: true, shadowSize: 2048, shadowRadius: 2,
    terrainSegs: 200, particles: 4200, reflSize: 512, reflEvery: 1, dustSteps: 32,
    palms: 30, fronds: 9, grass: 520, rocks: 40, flagCols: 13, flagRows: 9, clothIter: 5,
    cells: 14, scorpions: 2, terrainDetail: 3, rippleRepeat: 1,
  },
};
export const ORDER = ['low', 'medium', 'high', 'ultra'];

export class Quality {
  constructor(renderer, apply) {
    this.renderer = renderer;
    this.apply = apply;          // (preset, level, isInitial) => void
    this.level = 'medium';
    this.preset = PRESETS.medium;
    this.auto = true;            // لسه بيتعلّم من الجهاز
    this.ceiling = 'ultra';
    this.listeners = new Set();
    this._fpsHist = [];
    this._lowFor = 0;
    this._highFor = 0;
    this._cool = 0;
    this.fps = 60;
    this.detectInfo = null;
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  _emit() { for (const fn of this.listeners) fn(this); }

  // كشف أول تشغيل: نوع كارت الرسم + عدد الأنوية + دقة الشاشة
  detect() {
    let renderer = 'unknown', vendor = '';
    try {
      const gl = this.renderer.getContext();
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) {
        renderer = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || 'unknown';
        vendor = gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) || '';
      }
    } catch (e) { /* تجاهل */ }
    const cores = navigator.hardwareConcurrency || 2;
    const dpr = window.devicePixelRatio || 1;
    const area = Math.max(window.innerWidth, window.innerHeight) * Math.min(window.innerWidth, window.innerHeight);
    const r = renderer.toLowerCase();
    let guess = 'medium';
    const weak = /mali-4|mali-t|adreno \(tm\) [345]|powervr sgx|intel.*(hd|uhd) graphics (2|3|4|5)\d\d/.test(r);
    const strong = /apple|mali-g[7-9]|adreno \(tm\) (6[5-9]|[7-9]\d\d)|rtx|radeon rx|geforce (gtx|rtx)/.test(r);
    const software = /swiftshader|software|llvmpipe/.test(r);
    if (software) guess = 'medium';
    else if (weak || cores <= 4) guess = 'low';
    else if (strong && cores >= 6 && dpr >= 2) guess = 'high';
    else if (cores >= 8 && dpr >= 2.5 && area > 900000) guess = 'high';
    this.ceiling = guess === 'low' ? 'medium' : 'ultra';   // سقف الترقية التلقائية
    this.detectInfo = { renderer, vendor, cores, dpr, guess, software };
    return guess;
  }

  set(level, { manual = true, initial = false } = {}) {
    if (!PRESETS[level]) return;
    const changed = level !== this.level;
    this.level = level;
    this.preset = PRESETS[level];
    if (manual) this.auto = false;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.preset.pixelRatio));
    this.apply(this.preset, level, initial);
    this._lowFor = 0; this._highFor = 0; this._cool = initial ? 3 : 6;
    if (changed || initial) this._emit();
  }

  // بيرجع 'down' / 'up' / null لو غيّر المستوى بنفسه
  update(dt) {
    this._fpsHist.push(dt);
    if (this._fpsHist.length > 45) this._fpsHist.shift();
    if (this._fpsHist.length < 20) return null;
    let sum = 0;
    for (const d of this._fpsHist) sum += d;
    this.fps = this._fpsHist.length / sum;
    this._cool -= dt;
    if (!this.auto || this._cool > 0) return null;

    const i = ORDER.indexOf(this.level);
    if (this.fps < 46) { this._lowFor += dt; this._highFor = 0; }
    else if (this.fps > 57) { this._highFor += dt; this._lowFor = 0; }
    else { this._lowFor = Math.max(0, this._lowFor - dt); this._highFor = Math.max(0, this._highFor - dt); }

    if (this._lowFor > 2.6 && i > 0) {
      this.set(ORDER[i - 1], { manual: false });
      this._lowFor = 0; this._cool = 4;
      return 'down';
    }
    if (this._highFor > 9 && i < ORDER.indexOf(this.ceiling)) {
      this.set(ORDER[i + 1], { manual: false });
      this._highFor = 0; this._cool = 8;
      return 'up';
    }
    return null;
  }

  summary() {
    const p = this.preset;
    return `جودة ${p.label}: دقة ${p.pixelRatio}× · جزيئات ${p.particles} · انعكاس ${p.reflSize}px/${p.reflEvery} · غبار ${p.dustSteps} خطوة · ظل ${p.shadowSize} · نخيل ${p.palms} · عشب ${p.grass}`;
  }
}
