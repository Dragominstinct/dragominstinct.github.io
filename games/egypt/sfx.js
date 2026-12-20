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
/* التوقيع الصوتي بيتحمّل من أول ما الصفحة تفتح في <audio> لوحده، ويتشغل لحظة أول لمسة.
   قبل كده كان بيتنزّل ويتفك ترميزه بعد اللمسة وبعدين ندوّر عليه كل 150 مللي — فكان بيتأخر. */
const sig=new Audio(BASE+'signature.mp3');
sig.preload='auto'; sig.setAttribute('playsinline',''); sig.volume=1;
try{ sig.load() }catch(e){}
let sigPlayed=false;
function playSig(){
  if(sigPlayed||!isOn())return;
  sigPlayed=true;
  try{
    sig.currentTime=0;
    const p=sig.play();
    if(p&&p.then)p.then(()=>log.push({name:'signature-el',at:Date.now()})).catch(()=>{ sigPlayed=false; log.push({name:'signature-el-blocked',at:Date.now()}); fallbackSig() });
    else log.push({name:'signature-el',at:Date.now()});
  }catch(e){ sigPlayed=false; fallbackSig() }
}
function fallbackSig(){
  let tries=0;
  const trySig=()=>{
    if(buffers.signature){ play('signature'); return }
    if(tries++<40) setTimeout(trySig,150);
  };
  trySig();
}
/* الصوت مايشتغلش غير بعد لمسة المستخدم (سياسة الموبايل) */
function unlock(){
  if(unlocked)return; unlocked=true;
  const c=init(); if(!c)return;
  if(c.state!=='running'&&c.resume)c.resume();
  loadAll();
  playSig();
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
/* النقرة: أي زرار، وأي مقاطعة أو مدينة على الخريطة (المقاطعات والمدن عناصر SVG مش أزرار،
   فكانت من غير صوت خالص). وبنحاول نشغّل الصوت تاني مع كل لمسة، لأن المتصفح بيعلّقه. */
let lastTap=0;
function tapTarget(e){
  const t=e.target;
  if(!t||!t.closest)return null;
  return t.closest('button,.eg-rescell,.eg-menu-row,[data-prov],[data-city],[data-baked-city],[data-atlas-city],.eg-citymark,.eg-citybtn');
}
document.addEventListener('pointerdown',e=>{
  const c=init();
  if(c&&c.state!=='running'&&c.resume){ try{c.resume()}catch(_){} }
  if(!tapTarget(e))return;
  const now=Date.now();
  if(now-lastTap<60)return;
  lastTap=now;
  play('tap');
},{passive:true});
/* صوت فتح وغلق شاشة المقاطعة/المدينة */
let hadSheet=false;
function watchSheets(){
  const has=!!document.querySelector('.eg-sheet');
  if(has!==hadSheet){ hadSheet=has; play(has?'open':'close') }
}
try{ new MutationObserver(watchSheets).observe(document.documentElement,{childList:true,subtree:true}) }catch(e){}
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
window.__sfx={play,setOn,isOn,playSig,sig:()=>({rs:sig.readyState,net:sig.networkState,paused:sig.paused,ct:+sig.currentTime.toFixed(2),src:sig.currentSrc,played:sigPlayed}),log:()=>log.slice(),
  state:()=>({unlocked,ctx:ctx?ctx.state:null,loaded:Object.keys(buffers),on:isOn(),
    bytes:Object.keys(buffers).reduce((a,k)=>a+buffers[k].length,0)})};
try{ document.documentElement.setAttribute('data-sfx', isOn()?'on':'off') }catch(e){}
})();
