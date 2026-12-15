/* مؤثرات صوتية — ملف منفصل يتحمّل بعد ما اللعبة تفتح، مش جوّه الباندل.
   كل الملفات CC0 (Kenney، بدون إسناد إجباري) — المصدر والرخصة في sfx/CREDITS.md */
(function(){
'use strict';
const KEY='eg-sfx-on';                 // إعداد الصوت محفوظ هنا (1 = مفتوح)
const BASE='./sfx/';
const FILES={tap:'tap.mp3',open:'open.mp3',close:'close.mp3',build:'build.mp3',done:'done.mp3',error:'error.mp3',signature:'signature.mp3'};
let ctx=null, master=null, buffers={}, loading=false, unlocked=false;
const log=[];
function isOn(){ try{const v=localStorage.getItem(KEY); return v===null?true:v==='1'}catch(e){return true} }
function setOn(v){ v=!!v; try{localStorage.setItem(KEY, v?'1':'0')}catch(e){}
  if(master)master.gain.value=v?1:0;
  document.documentElement.setAttribute('data-sfx', v?'on':'off');
  return v; }
function init(){
  if(ctx)return ctx;
  const AC=window.AudioContext||window.webkitAudioContext; if(!AC)return null;
  try{ ctx=new AC() }catch(e){ return null }
  master=ctx.createGain(); master.gain.value=isOn()?1:0; master.connect(ctx.destination);
  return ctx;
}
function loadAll(){
  if(loading||!ctx)return; loading=true;
  Object.keys(FILES).forEach(k=>{
    fetch(BASE+FILES[k],{cache:'force-cache'})
      .then(r=>r.ok?r.arrayBuffer():Promise.reject())
      .then(b=>new Promise((res,rej)=>ctx.decodeAudioData(b,res,rej)))
      .then(buf=>{ buffers[k]=buf })
      .catch(()=>{});
  });
}
/* الصوت مايشتغلش غير بعد لمسة المستخدم (سياسة الموبايل) */
function unlock(){
  if(unlocked)return; unlocked=true;
  const c=init(); if(!c)return;
  if(c.state!=='running'&&c.resume)c.resume();
  loadAll();
  // التوقيع الصوتي أول ما الصفحة تتفتح (شاشة البداية) — بعد ما الملف يتحمّل
  let tries=0;
  const trySig=()=>{
    if(buffers.signature){ play('signature'); return }
    if(tries++<40) setTimeout(trySig,150);
  };
  setTimeout(trySig,250);
}
function play(name){
  if(!isOn())return false;
  if(!ctx||ctx.state!=='running')return false;
  const b=buffers[name]; if(!b)return false;
  try{
    const s=ctx.createBufferSource(); s.buffer=b; s.connect(master); s.start();
    log.push({name, at:Date.now()}); if(log.length>200)log.shift();
    return true;
  }catch(e){ return false }
}
['pointerdown','touchstart','keydown'].forEach(t=>window.addEventListener(t,unlock,{once:true,passive:true}));
/* نقرة على أي زرار في اللعبة */
document.addEventListener('pointerdown',e=>{
  const el=e.target&&e.target.closest&&e.target.closest('button,.eg-rescell,.eg-menu-row');
  if(el)play('tap');
},{passive:true});
/* زرار الصوت في الإعدادات: هو الحكم، وإحنا بنحفظ قيمته */
document.addEventListener('click',e=>{
  const seg=e.target&&e.target.closest&&e.target.closest('.eg-menu-toggle .eg-seg');
  if(!seg)return;
  const row=seg.closest('.eg-menu-toggle');
  if(!row||!/الصوت|Sound/.test(row.textContent))return;
  setTimeout(()=>{
    const btns=[...row.querySelectorAll('.eg-seg')];
    const idx=btns.findIndex(b=>b.classList.contains('on'));
    if(idx>=0)setOn(idx===0);
  },60);
},true);

/* خلي زرار اللعبة يعكس القيمة المحفوظة عندنا (اللعبة نفسها مش بتحفظها) */
function syncPanel(){
  const row=[...document.querySelectorAll('.eg-menu-toggle')].find(r=>/الصوت|Sound/.test(r.textContent));
  if(!row||row.dataset.sfxSynced)return;
  const btns=[...row.querySelectorAll('.eg-seg')];
  const idx=btns.findIndex(b=>b.classList.contains('on'));
  const want=isOn()?0:1;
  if(idx>=0&&idx!==want&&btns[want]){ row.dataset.sfxSynced='1'; btns[want].click(); }
}
try{ new MutationObserver(syncPanel).observe(document.documentElement,{childList:true,subtree:true}) }catch(e){}
window.__sfx={play,setOn,isOn,log:()=>log.slice(),
  state:()=>({unlocked,ctx:ctx?ctx.state:null,loaded:Object.keys(buffers),on:isOn(),
    bytes:Object.keys(buffers).reduce((a,k)=>a+buffers[k].length,0)})};
try{ document.documentElement.setAttribute('data-sfx', isOn()?'on':'off') }catch(e){}
})();
