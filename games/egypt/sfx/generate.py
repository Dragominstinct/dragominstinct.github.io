#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""يولّد كل أصوات اللعبة من الصفر (synthesis) — مفيش أي عيّنة جاهزة ولا مكتبة أصوات.
الخامات: حجر، رمل، بردي، نحاس، وطبلة صغيرة. التوقيع على مقام حجاز.

التشغيل:
    python3 generate.py            # يكتب WAV في نفس المجلد
ثم التحويل لـmp3 بمعدل 64kbps (شفته في CREDITS.md).

البذرة ثابتة (SEED) فالناتج نفسه كل مرة.
"""
import numpy as np
from scipy import signal
import wave, struct, os

SR = 44100
SEED = 20261215
rng = np.random.default_rng(SEED)
OUT = os.path.dirname(os.path.abspath(__file__))

# ---------- أدوات ----------
def t_(dur):
    return np.arange(int(SR * dur)) / SR

def noise(n):
    return rng.standard_normal(n)

def bp(x, lo, hi, order=2):
    sos = signal.butter(order, [lo, hi], btype='bandpass', fs=SR, output='sos')
    return signal.sosfilt(sos, x)

def lp(x, f, order=2):
    sos = signal.butter(order, f, btype='low', fs=SR, output='sos')
    return signal.sosfilt(sos, x)

def hp(x, f, order=2):
    sos = signal.butter(order, f, btype='high', fs=SR, output='sos')
    return signal.sosfilt(sos, x)

def env_exp(n, attack=0.002, tau=0.05):
    """غلاف: صعود سريع + هبوط أسي."""
    a = int(SR * attack)
    e = np.ones(n)
    if a > 0:
        e[:a] = np.linspace(0, 1, a)
    e *= np.exp(-np.arange(n) / (SR * tau))
    return e

def norm(x, peak=0.9):
    m = np.max(np.abs(x)) or 1.0
    return x / m * peak

def fade(x, ms=4):
    k = int(SR * ms / 1000)
    if k * 2 >= len(x):
        return x
    w = np.linspace(0, 1, k)
    x[:k] *= w
    x[-k:] *= w[::-1]
    return x

def save(name, x):
    x = np.clip(fade(norm(x)), -1, 1)
    p = os.path.join(OUT, name + '.wav')
    with wave.open(p, 'w') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(b''.join(struct.pack('<h', int(v * 32767)) for v in x))
    print('كتبت', p, len(x) / SR, 'ث')

# ---------- الخامات ----------
def stone_click(dur=0.05, tone=2500.0, tau=0.012, bright=1.0):
    """نقرة حجر: تشويش مفلتر + رنين قصير."""
    n = int(SR * dur)
    body = bp(noise(n), tone * 0.7, tone * 2.4) * env_exp(n, 0.0008, tau)
    ring = np.sin(2 * np.pi * tone * t_(dur)) * env_exp(n, 0.0008, tau * 1.6) * 0.35 * bright
    ring += np.sin(2 * np.pi * tone * 1.94 * t_(dur)) * env_exp(n, 0.001, tau) * 0.18 * bright
    return lp(body + ring, 8000)

def papyrus(dur=0.36):
    """بردي بيتفرد: تشويش ناعم مركزه الترددي بيطلع، مع طقطقة ورق خفيفة."""
    n = int(SR * dur)
    x = noise(n)
    out = np.zeros(n)
    # تقسيم لأجزاء وكل جزء بفلتر مختلف (المتوسط بيتحرك لفوق)
    seg = 8
    L = n // seg
    for i in range(seg):
        lo = 250 + i * 190
        hi = 1200 + i * 700
        s = slice(i * L, (i + 1) * L if i < seg - 1 else n)
        out[s] = bp(x[s], lo, hi)
    amp = np.linspace(0.15, 1.0, n) ** 0.6
    crackle = (rng.random(n) > 0.995).astype(float)
    crackle = np.convolve(crackle, np.exp(-np.arange(60) / 18), 'same')
    out = out * amp + crackle * bp(noise(n), 1200, 4200) * 0.35
    out = lp(out, 6500)
    return out * env_exp(n, 0.03, dur * 0.55)

def stone_latch():
    """حجر بيتقفل: نقرتين قريبتين، التانية أغمق."""
    a = stone_click(0.045, 2200, 0.010)
    b = stone_click(0.05, 1500, 0.014)
    gap = int(SR * 0.035)
    out = np.zeros(gap + len(b))
    out[:len(a)] += a
    out[gap:gap + len(b)] += b * 0.85
    return lp(out, 8000)

def build_hit(dur=0.55):
    """طرق على حجر + رنة نحاس خفيفة."""
    n = int(SR * dur)
    t = t_(dur)
    hammer = bp(noise(n), 900, 3800) * env_exp(n, 0.001, 0.018)
    thud = np.sin(2 * np.pi * 95 * t) * env_exp(n, 0.002, 0.07) * 0.7
    copper = np.zeros(n)
    for f, a in ((520, 0.30), (1180, 0.18), (2140, 0.10)):
        copper += np.sin(2 * np.pi * f * t) * env_exp(n, 0.004, 0.16) * a
    copper *= (1 + 0.15 * np.sin(2 * np.pi * 6 * t))   # رعشة خفيفة
    out = np.zeros(n)
    out[:] += hammer + thud + copper
    return out

def drum(dur=0.5):
    """طبلة صغيرة بدون pitch واضح: نغمة بتهبط بسرعة + نقرة جلد."""
    n = int(SR * dur)
    t = t_(dur)
    f = 150 * np.exp(-t * 12) + 62
    phase = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(phase) * env_exp(n, 0.0015, 0.10)
    skin = bp(noise(n), 300, 2500) * env_exp(n, 0.0008, 0.02) * 0.6
    return body + skin

def dry_error(dur=0.13):
    """ناشف: تشويش قصير + نغمة واطية مكتومة، من غير رنين."""
    n = int(SR * dur)
    t = t_(dur)
    thud = np.sin(2 * np.pi * 180 * t) * env_exp(n, 0.001, 0.02) * 0.5
    grit = lp(noise(n), 1800) * env_exp(n, 0.0008, 0.012) * 0.7
    return lp(thud + grit, 7000)

# ---------- التوقيع: مقام حجاز على D ----------
def pluck(freq, dur, decay=0.9962, bright=0.55):
    """وتر مقروص (Karplus-Strong) — صوت قريب من العود."""
    N = max(2, int(SR / freq))
    # بداية الوتر: تشويش مفلتر واطي (مش تشويش أبيض) عشان النغمة تبان مش طقطقة
    exc = lp(rng.standard_normal(N * 6), 1500.0)[:N]
    buf = exc / (np.max(np.abs(exc)) or 1.0) * bright
    n = int(SR * dur)
    out = np.empty(n)
    idx = 0
    for i in range(n):
        out[i] = buf[idx]
        nxt = decay * 0.5 * (buf[idx] + buf[(idx + 1) % N])
        buf[idx] = nxt
        idx = (idx + 1) % N
    return out

def signature(dur=2.0):
    """٢ ثانية على مقام حجاز (D): D Eb F# G A Bb C D — خفيف، من غير زحمة."""
    n = int(SR * dur)
    out = np.zeros(n + SR)
    D4, Eb4, Fs4, G4, A4, Bb4, C5, D5 = 293.66, 311.13, 369.99, 392.00, 440.00, 466.16, 523.25, 587.33
    # (وقت البداية، التردد، المدة، الجهارة)
    notes = [(0.00, D4, 0.9, 0.85), (0.22, Fs4, 0.5, 0.62), (0.40, G4, 0.5, 0.60),
             (0.58, A4, 0.6, 0.66), (0.80, Bb4, 0.5, 0.58), (0.98, A4, 0.4, 0.50),
             (1.14, G4, 0.4, 0.48), (1.30, Fs4, 0.4, 0.46), (1.46, D4, 1.1, 0.90),
             (1.52, D5, 0.9, 0.22)]                      # أوكتاف خفيف في الخلفية
    for start, f, d, amp in notes:
        s = int(SR * start)
        v = pluck(f, d + 0.35) * amp
        out[s:s + len(v)] += v[:max(0, len(out) - s)]
    # طبلة إطار خفيفة على الضربات
    for start, amp in ((0.0, 0.55), (0.78, 0.35), (1.46, 0.5)):
        s = int(SR * start)
        d = drum(0.45) * amp
        out[s:s + len(d)] += d[:max(0, len(out) - s)]
    out = out[:n]
    # صدى بسيط يدي مساحة
    d = int(SR * 0.11)
    wet = np.zeros_like(out)
    wet[d:] = out[:-d] * 0.22
    out = out + wet
    out = hp(out, 70)
    out = lp(out, 4500)          # تنعيم: من غير حدة
    return out * env_exp(n, 0.01, dur * 1.6)

if __name__ == '__main__':
    save('tap', stone_click(0.045, 2600, 0.011))
    save('open', papyrus(0.36))
    save('close', stone_latch())
    save('build', build_hit(0.55))
    save('done', drum(0.5))
    save('error', dry_error(0.13))
    save('signature', signature(2.0))
