// واجهة اللوبي: عدّاد الحدث اليومي + تفاعل الأزرار
const $ = (s) => document.querySelector(s);

const timerEl = $('#lbTimer');
function tickTimer() {
  if (!timerEl) return;
  const now = new Date();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0);
  let d = Math.max(0, Math.floor((end - now) / 1000));
  const h = String(Math.floor(d / 3600)).padStart(2, '0');
  const m = String(Math.floor((d % 3600) / 60)).padStart(2, '0');
  const s = String(d % 60).padStart(2, '0');
  timerEl.textContent = `${h}:${m}:${s}`;
}
tickTimer();
setInterval(tickTimer, 1000);

let toastT = 0;
function toast(msg) {
  const el = $('#lbToast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove('on'), 1600);
}

// أزرار اللوبي اللي لسه مش مبنية
document.querySelectorAll('#screen-start [data-t]').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (btn.classList.contains('lb-mi')) {
      document.querySelectorAll('.lb-mi').forEach((b) => b.classList.remove('on'));
      btn.classList.add('on');
    }
    if (btn.classList.contains('lb-tab')) {
      document.querySelectorAll('.lb-tab').forEach((b) => b.classList.remove('on'));
      btn.classList.add('on');
    }
    toast(`«${btn.dataset.t}» جاية في التحديث الجاي`);
  });
});
