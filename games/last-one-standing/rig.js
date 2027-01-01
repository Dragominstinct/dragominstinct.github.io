// ريج إجرائي للشخصيات اللي مالهاش كليبات (موديلات حمو)
// الفكرة: بنحدد اتجاه كل عظمة في مساحة الشخصية (يمين/فوق/قدام) وبنلفها
// من وضعها الأصلي للاتجاه المطلوب — كده مبنحتاجش نعرف محاور العظام نفسها.
import * as THREE from 'three';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

// GLTFLoader بينضّف أسماء العقد (النقطة والمسافة بتبقى _) — فبنطابق على الاسم المنضّف
const norm = (n) => (n || '').toLowerCase().replace(/[^a-z0-9]+/g, '');

const ROLE_PATTERNS = [
  ['hips', [/^bone00501$/, /^hips/, /^quadril/]],
  ['spine', [/^sprine01/, /^spine065$/, /^spine$/, /^coluna/]],
  ['chest', [/^sprine03/, /^sprine02001/, /^chest/, /^peito/]],
  ['neck', [/^neck06$/, /^neck0100$/, /^neck/, /^pescoco/]],
  ['head', [/^head07$/, /^head0101$/, /^head/, /^cabeca/]],
  ['uaL', [/^arm1l/, /^leftarm/, /^bracoe/]],
  ['faL', [/^arm2l/, /^leftelbow/, /^antebracoe/]],
  ['uaR', [/^arm1r/, /^rightarm/, /^bracod/]],
  ['faR', [/^arm2r/, /^rightelbow/, /^antebracod/]],
  ['thL', [/^leg1l/, /^leftleg/, /^coxae/]],
  ['shL', [/^leg2l/, /^leftknee/, /^canelae/]],
  ['thR', [/^leg1r/, /^rightleg/, /^coxad/]],
  ['shR', [/^leg2r/, /^rightknee/, /^canelad/]],
  ['ftL', [/^footl/, /^leftankle/, /^pee$/]],
  ['ftR', [/^footr/, /^rightankle/, /^ped$/]],
];

// ترتيب الأب قبل الابن
const ORDER = ['hips', 'spine', 'chest', 'neck', 'head', 'uaL', 'faL', 'uaR', 'faR', 'thL', 'shL', 'ftL', 'thR', 'shR', 'ftR'];

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _q3 = new THREE.Quaternion();
const _m1 = new THREE.Matrix4();

export class Rig {
  constructor(model) {
    this.model = model;
    this.ok = false;
    model.updateMatrixWorld(true);
    const rootQ = new THREE.Quaternion();
    model.getWorldQuaternion(rootQ).invert();

    const all = [];
    model.traverse((o) => { if (o.isBone) all.push(o); });

    const pick = (pats) => {
      for (const re of pats) {
        const hit = all.find((b) => re.test(norm(b.name)));
        if (hit) return hit;
      }
      return null;
    };

    this.bones = {};
    for (const [role, pats] of ROLE_PATTERNS) {
      const b = pick(pats);
      if (b) this.bones[role] = b;
    }
    // لازم على الأقل فخدين ودراعين
    this.missing = ['thL','thR','uaR','faR','shL','shR'].filter((r) => !this.bones[r]);
    if (this.missing.length) return;

    this.info = {};
    for (const role of ORDER) {
      const b = this.bones[role];
      if (!b) continue;
      const bindLocal = b.quaternion.clone();
      b.getWorldQuaternion(_q1);
      const bindChar = rootQ.clone().multiply(_q1);           // اتجاه العظمة في مساحة الشخصية
      // اتجاه العظمة = من العظمة لحد أول ابن عظمة (أو +Y لو مفيش)
      const child = b.children.find((c) => c.isBone);
      if (child) {
        b.getWorldPosition(_v1);
        child.getWorldPosition(_v2);
        _v2.sub(_v1);
      } else {
        _v2.set(0, 1, 0);
      }
      if (_v2.lengthSq() < 1e-8) _v2.set(0, 1, 0);
      const bindDir = _v2.normalize().clone();
      // أقرب أب متحرك
      let anc = null;
      let p = b.parent;
      while (p && p !== model) {
        for (const r of ORDER) if (this.bones[r] === p) { anc = r; break; }
        if (anc) break;
        p = p.parent;
      }
      // اتجاه الأب في مساحة الشخصية وقت الوضع الأصلي
      let parentBindChar = new THREE.Quaternion();
      if (b.parent) b.parent.getWorldQuaternion(_q2), parentBindChar.copy(rootQ).multiply(_q2);
      this.info[role] = {
        bone: b, bindLocal, bindChar, bindDir, anc, parentBindChar,
        acc: new THREE.Quaternion(),          // الدوران المتراكم من الوضع الأصلي
        curDir: bindDir.clone(),
        target: bindDir.clone(),
      };
    }
    this.ok = !!(this.info.thL && this.info.uaR);
    this.phase = 0;
    this.t = 0;
    this.aimK = 0;
    this.deadK = 0;
  }

  // اتجاه في مساحة الشخصية: x يمين، y فوق، z قدام
  static dir(x, y, z) { return new THREE.Vector3(x, y, z).normalize(); }

  // وضع العظمة على اتجاه مطلوب (في مساحة الشخصية)
  _aim(role, target) {
    const inf = this.info[role];
    if (!inf) return;
    const parentAcc = inf.anc ? this.info[inf.anc].acc : _q3.identity();
    // اتجاه العظمة الحالي بعد دوران الأب
    _v1.copy(inf.bindDir).applyQuaternion(parentAcc);
    const qd = _q1.setFromUnitVectors(_v1, target);   // دوران من الحالي للمطلوب
    inf.acc.copy(qd).multiply(parentAcc);
  }

  _apply() {
    for (const role of ORDER) {
      const inf = this.info[role];
      if (!inf) continue;
      // اتجاه الأب الحالي في مساحة الشخصية = دوران الأب المتراكم × اتجاهه الأصلي
      const parentChar = _q2.copy(inf.anc ? this.info[inf.anc].acc : _q3.identity()).multiply(inf.parentBindChar);
      // local = parentChar⁻¹ · acc · parentBindChar · bindLocal
      const local = _q1.copy(parentChar).invert()
        .multiply(inf.acc).multiply(inf.parentBindChar).multiply(inf.bindLocal);
      inf.bone.quaternion.copy(local);
    }
  }

  /**
   * st: { speed, aiming, shootT, hitT, dead, deadT, ads }
   */
  update(dt, st) {
    if (!this.ok) return;
    this.t += dt;
    const sp = st.speed || 0;
    const runK = clamp((sp - 1.6) / 2.8, 0, 1);
    const moveK = clamp(sp / 1.2, 0, 1);
    this.phase += dt * (2.6 + sp * 2.35);
    const p = this.phase;
    this.aimK = lerp(this.aimK, st.aiming ? 1 : 0, clamp(dt * 9, 0, 1));
    const aim = this.aimK;
    const deadK = st.dead ? 1 : 0;
    this.deadK = lerp(this.deadK, deadK, clamp(dt * 6, 0, 1));

    // سعة الخطوة
    const amp = (0.30 + 0.42 * runK) * moveK;
    const swing = Math.sin(p);
    const swing2 = Math.sin(p + Math.PI);

    // ---- الأرجل ----
    const kneeL = Math.max(0, Math.sin(p + 1.9));
    const kneeR = Math.max(0, Math.sin(p + 1.9 + Math.PI));
    const thighL = Rig.dir(0.06, -0.98, swing * amp);
    const thighR = Rig.dir(0.06, -0.98, swing2 * amp);
    this._aim('thL', thighL.normalize());
    this._aim('thR', thighR.normalize());
    // السمانة: تنثني لما الرجل ترفع
    const shinBendL = 0.10 + kneeL * (0.55 + 0.75 * runK);
    const shinBendR = 0.10 + kneeR * (0.55 + 0.75 * runK);
    this._aim('shL', Rig.dir(0.04, -Math.cos(shinBendL), -Math.sin(shinBendL)));
    this._aim('shR', Rig.dir(0.04, -Math.cos(shinBendR), -Math.sin(shinBendR)));
    // القدم تفضل أفقية
    this._aim('ftL', Rig.dir(0.02, -0.12, 1));
    this._aim('ftR', Rig.dir(0.02, -0.12, 1));

    // ---- الجسم ----
    const lean = 0.06 + 0.16 * runK + (st.aiming ? 0.05 : 0);
    const breathe = Math.sin(this.t * 1.9) * 0.012;
    this._aim('hips', Rig.dir(0, 1, -lean * 0.25));
    this._aim('spine', Rig.dir(0, 1, -lean * 0.5 + breathe));
    this._aim('chest', Rig.dir(0, 1, -lean * 0.35 + breathe * 0.6));
    // الرقبة/الراس: يفضلوا مستقيمين والراس في اتجاه التصويب
    this._aim('neck', Rig.dir(0, 1, 0.06 * (1 - aim) + 0.02));
    this._aim('head', Rig.dir(0, 1, 0.10 - 0.16 * aim));

    // ---- الدراعات ----
    // وقوف/جري: دراعات جنب الجسم مع تأرجح عكسي
    const sw = Math.sin(p) * (0.35 + 0.5 * runK) * moveK;
    // تصويب: الدراع اليمين قدام واليسار بيحضن البندقية
    const idleUaR = Rig.dir(0.30, -0.90, 0.10 + sw * 0.9);
    const idleFaR = Rig.dir(0.18, -0.72, 0.55 + sw * 0.5);
    const idleUaL = Rig.dir(-0.30, -0.90, 0.10 - sw * 0.9);
    const idleFaL = Rig.dir(-0.18, -0.72, 0.55 - sw * 0.5);
    const aimUaR = Rig.dir(0.26, -0.42, 0.86);
    const aimFaR = Rig.dir(0.10, 0.02, 0.99);
    const aimUaL = Rig.dir(-0.10, -0.55, 0.83);
    const aimFaL = Rig.dir(0.34, 0.06, 0.94);
    // ارتداد الطلقة
    const kick = st.shootT > 0 ? Math.min(1, st.shootT / 0.12) : 0;
    const mix = (a, b, k) => a.clone().lerp(b, k).normalize();
    const uaR = mix(idleUaR, aimUaR, aim);
    const faR = mix(idleFaR, aimFaR, aim);
    const uaL = mix(idleUaL, aimUaL, aim);
    const faL = mix(idleFaL, aimFaL, aim);
    if (kick > 0) {
      uaR.y += 0.12 * kick; uaR.normalize();
      faR.y += 0.30 * kick; faR.normalize();
      faL.y += 0.22 * kick; faL.normalize();
    }
    // لحظة الإصابة: الجسم يتلوّى
    if (st.hitT > 0) {
      const hk = Math.min(1, st.hitT / 0.2);
      this._aim('spine', Rig.dir(0, 1, 0.30 * hk));
      this._aim('chest', Rig.dir(0.10 * hk, 1, 0.22 * hk));
    }
    this._aim('uaR', uaR);
    this._aim('faR', faR);
    this._aim('uaL', uaL);
    this._aim('faL', faL);

    // ---- الموت: الرجلين تنثني والجسم يقع ----
    if (this.deadK > 0.01) {
      const k = this.deadK;
      this._aim('thL', Rig.dir(0.10, -0.75, 0.62 * k));
      this._aim('thR', Rig.dir(-0.10, -0.85, 0.35 * k));
      this._aim('shL', Rig.dir(0.05, -0.55, -0.80));
      this._aim('shR', Rig.dir(0.05, -0.75, -0.60));
      this._aim('uaL', Rig.dir(-0.55, -0.72, 0.35));
      this._aim('uaR', Rig.dir(0.55, -0.72, 0.35));
      this._aim('faL', Rig.dir(-0.45, -0.80, 0.30));
      this._aim('faR', Rig.dir(0.45, -0.80, 0.30));
    }

    this._apply();
  }

  // بعد أنيميشن الموديل: نرفع الدراعين لوضع حمل السلاح (0 = زي الأنيميشن، 1 = على الكتف)
  poseUpper(aimK) {
    if (!this.bones || !this.bones.uaR) return;
    const wq = this.model.getWorldQuaternion(new THREE.Quaternion());
    const aims = {
      uaR: Rig.dir(0.26, -0.42, 0.86),
      faR: Rig.dir(0.10, 0.02, 0.99),
      uaL: Rig.dir(-0.10, -0.55, 0.83),
      faL: Rig.dir(0.34, 0.06, 0.94),
    };
    for (const role of ['uaR', 'faR', 'uaL', 'faL']) {
      const b = this.bones[role];
      if (!b || !b.parent) continue;
      const t = aims[role].clone().applyQuaternion(wq);
      const p0 = new THREE.Vector3(); b.getWorldPosition(p0);
      const child = b.children.find((c) => c.isBone);
      let d;
      if (child) { const p1 = new THREE.Vector3(); child.getWorldPosition(p1); d = p1.sub(p0).normalize(); }
      else { d = new THREE.Vector3(0, 1, 0).applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion())).normalize(); }
      if (d.lengthSq() < 1e-6) continue;
      const target = d.clone().lerp(t, aimK);
      if (target.lengthSq() < 1e-6) continue;
      target.normalize();
      const qd = new THREE.Quaternion().setFromUnitVectors(d, target);
      const pq = b.parent.getWorldQuaternion(new THREE.Quaternion());
      b.quaternion.copy(pq.clone().invert().multiply(qd).multiply(pq).multiply(b.quaternion));
      b.updateWorldMatrix(false, true);
    }
  }

  // ===== IK بسيط لعضمتين: نثبّت الإيد على نقطة في السلاح =====
  _aimWorld(role, targetDirWorld) {
    const b = this.bones[role];
    if (!b || !b.parent) return false;
    const p0 = new THREE.Vector3(); b.getWorldPosition(p0);
    const child = b.children.find((c) => c.isBone);
    let d;
    if (child) { const p1 = new THREE.Vector3(); child.getWorldPosition(p1); d = p1.sub(p0).normalize(); }
    else d = new THREE.Vector3(0, 1, 0).applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion())).normalize();
    if (d.lengthSq() < 1e-6 || targetDirWorld.lengthSq() < 1e-6) return false;
    const qd = new THREE.Quaternion().setFromUnitVectors(d, targetDirWorld.clone().normalize());
    const pq = b.parent.getWorldQuaternion(new THREE.Quaternion());
    b.quaternion.copy(pq.clone().invert().multiply(qd).multiply(pq).multiply(b.quaternion));
    b.updateWorldMatrix(false, true);
    return true;
  }

  // الإيد اليمين على المقبض والشمال على المقدمة (نقاط في مساحة الشخصية)
  ikHands(rightChar, leftChar) {
    if (!this.bones || !this.bones.uaR || !this.bones.faR) return;
    const wq = this.model.getWorldQuaternion(new THREE.Quaternion());
    const base = new THREE.Vector3(); this.model.getWorldPosition(base);
    const toWorld = (v) => v.clone().applyQuaternion(wq).add(base);
    const down = new THREE.Vector3(0, -1, 0).applyQuaternion(wq);
    this._arm(this.bones.uaR, this.bones.faR, toWorld(rightChar), down, 1);
    this._arm(this.bones.uaL, this.bones.faL, toWorld(leftChar), down, -1);
  }

  _arm(ua, fa, T, downWorld, side) {
    if (!ua || !fa) return;
    const S = new THREE.Vector3(); ua.getWorldPosition(S);
    const E0 = new THREE.Vector3(); fa.getWorldPosition(E0);
    const L1 = S.distanceTo(E0) || 0.28;
    const hand = fa.children.find((c) => c.isBone);
    const H0 = new THREE.Vector3();
    if (hand) hand.getWorldPosition(H0); else H0.copy(E0).add(new THREE.Vector3(0, -0.26, 0));
    const L2 = E0.distanceTo(H0) || 0.26;
    const toT = T.clone().sub(S);
    let d = toT.length();
    if (d < 1e-4) return;
    d = Math.min(Math.max(d, Math.abs(L1 - L2) + 0.02), L1 + L2 - 0.02);
    const v = toT.normalize();
    const cosA = Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)));
    const a = Math.acos(cosA);
    // الكوع لتحت ولبرة: نلف اتجاه الكتف→الهدف حوالين محور عمودي على (الاتجاه × تحت)
    let axis = new THREE.Vector3().crossVectors(v, downWorld);
    if (axis.lengthSq() < 1e-5) axis.set(0, 0, 1).applyQuaternion(this.model.getWorldQuaternion(new THREE.Quaternion()));
    axis.normalize().multiplyScalar(side);
    const upperDir = v.clone().applyAxisAngle(axis, a);
    this._aimWorld(ua === this.bones.uaR ? 'uaR' : 'uaL', upperDir);
    // الكوع الجديد
    const E = new THREE.Vector3(); fa.getWorldPosition(E);
    const foreDir = T.clone().sub(E);
    this._aimWorld(ua === this.bones.uaR ? 'faR' : 'faL', foreDir);
  }

  report() {
    if (!this.info) return { missing: this.missing || ['none'] };
    const out = {};
    for (const r of ORDER) out[r] = this.info[r] ? this.info[r].bone.name : null;
    return out;
  }
}
