/* اقتصاد المعاينة — وحدة مستقلة تُحمَّل مع اللعبة، بلا أي تعديل على حزمة اللعبة.
   تقرأ قائمة مدنك من حفظ اللعبة (قراءة فقط)، وتحفظ حالتها في مفتاح خاص بها. */
(function(){
'use strict';
const ORD=['labor','money','oil','parts','research'];
const NAME={labor:'عمالة',money:'فلوس',oil:'نفط',parts:'قطع غيار',research:'بحث'};
const BASE={labor:20,money:30,oil:10,parts:5,research:2};
const START={labor:200,money:300,oil:100,parts:130,research:80};
const BLDS=[
  {id:'factory', name:'مصنع', note:'بينتج قطع غيار.'},
  {id:'recruit', name:'مكتب تجنيد', note:'بينتج عمالة.'},
  {id:'military',name:'قاعدة عسكرية', note:'بينتج فلوس.'},
  {id:'lab',     name:'مختبر تجارب', note:'بينتج بحث.'},
  {id:'air',     name:'قاعدة جوية', note:'بينتج نفط.'},
  {id:'naval',   name:'قاعدة بحرية', note:'بينتج فلوس ونفط · ساحلية بس.', coast:1}
];
const T={
 factory:[
  {c:[140,150,70,0,40],h:3,hp:12,b:{parts:10},bo:12,e:{parts:11.2}},
  {c:[220,240,120,50,70],h:4.5,hp:16,b:{parts:16},bo:18,e:{parts:18.9}},
  {c:[320,380,190,80,100],h:7,hp:22,b:{parts:26},bo:24,e:{parts:32.2}},
  {c:[460,560,280,120,150],h:11,hp:30,b:{parts:41},bo:30,e:{parts:53.3}},
  {c:[690,830,420,190,230],h:17,hp:40,b:{parts:66},bo:36,e:{parts:89.8}}],
 recruit:[
  {c:[90,180,40,80,30],h:.5,hp:10,b:{labor:8},bo:10,e:{labor:8.8}},
  {c:[140,290,60,130,50],h:1,hp:14,b:{labor:13},bo:15,e:{labor:15}},
  {c:[210,440,90,210,80],h:1.5,hp:18,b:{labor:20},bo:20,e:{labor:24}},
  {c:[310,660,140,320,120],h:2.5,hp:25,b:{labor:33},bo:25,e:{labor:41.3}},
  {c:[450,980,230,480,180],h:4,hp:33,b:{labor:52},bo:30,e:{labor:67.6}}],
 military:[
  {c:[170,130,110,130,60],h:6,hp:25,b:{money:12},bo:8,e:{money:13}},
  {c:[260,200,180,210,90],h:9.5,hp:35,b:{money:19},bo:12,e:{money:21.3}},
  {c:[390,310,270,320,140],h:14.5,hp:49,b:{money:31},bo:16,e:{money:36}},
  {c:[570,470,410,480,220],h:22.5,hp:69,b:{money:49},bo:20,e:{money:58.8}},
  {c:[850,690,620,730,320],h:35,hp:96,b:{money:79},bo:24,e:{money:98}}],
 lab:[
  {c:[110,220,90,110,0],h:5,hp:11,b:{research:4},bo:14,e:{research:4.6}},
  {c:[170,350,140,170,40],h:7.5,hp:15,b:{research:6},bo:21,e:{research:7.3}},
  {c:[260,530,220,260,60],h:12,hp:20,b:{research:10},bo:28,e:{research:12.8}},
  {c:[390,800,340,400,90],h:18.5,hp:27,b:{research:16},bo:35,e:{research:21.6}},
  {c:[590,1200,560,620,140],h:29,hp:36,b:{research:26},bo:42,e:{research:36.9}}],
 air:[
  {c:[150,160,60,190,70],h:4,hp:14,b:{oil:6},bo:11,e:{oil:6.7}},
  {c:[230,250,90,300,100],h:6,hp:19,b:{oil:10},bo:16,e:{oil:11.6}},
  {c:[340,390,140,460,160],h:9.5,hp:26,b:{oil:15},bo:21,e:{oil:18.2}},
  {c:[500,590,220,670,240],h:15,hp:35,b:{oil:25},bo:26,e:{oil:31.5}},
  {c:[740,870,340,990,350],h:23,hp:48,b:{oil:39},bo:31,e:{oil:51.1}}],
 naval:[
  {c:[160,190,80,160,70],h:5.5,hp:16,b:{money:10,oil:5},bo:12,e:{money:11.2,oil:5.6}},
  {c:[240,310,120,260,110],h:8.5,hp:22,b:{money:15,oil:8},bo:17,e:{money:17.6,oil:9.4}},
  {c:[360,470,190,390,180],h:13,hp:31,b:{money:23,oil:13},bo:22,e:{money:28.1,oil:15.9}},
  {c:[540,690,290,590,270],h:20.5,hp:44,b:{money:34,oil:21},bo:27,e:{money:43.2,oil:26.7}},
  {c:[810,1020,450,890,400],h:32,hp:61,b:{money:51,oil:33},bo:32,e:{money:67.3,oil:43.6}}]
};
const KEY='eg-econ-preview-v1';
const CAP_HOURS=72;            // أقصى مدة تُحسب وهي مقفولة
const now=()=>Date.now();

/* ---------- الحالة ---------- */
let S=load();
function blank(){return {v:1,res:{...START},city:null,levels:{},timers:{},t:now()};}
function load(){
  try{const raw=localStorage.getItem(KEY);if(raw){const d=JSON.parse(raw);if(d&&d.v===1){d.res={...START,...d.res};d.levels=d.levels||{};d.timers=d.timers||{};return d;}}}catch(e){}
  return blank();
}
function save(){try{S.t=now();localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}}

/* ---------- مدنك من حفظ اللعبة (قراءة فقط) ---------- */
function gameCities(){
  try{
    let best=null;
    for(let i=0;i<localStorage.length;i++){
      const k=localStorage.key(i); const v=localStorage.getItem(k);
      if(!v||v.length<200||v[0]!=='{')continue;
      let d;try{d=JSON.parse(v)}catch(e){continue}
      const G=d&&(d.G||d);
      if(G&&G.owner&&G.player!==undefined){ if(!best||v.length>best.len) best={len:v.length,G}; }
    }
    if(!best)return [];
    const G=best.G, out=[];
    for(const id in (G.owner||{})) if(G.owner[id]===G.player) out.push(id);
    return out;
  }catch(e){return []}
}

/* ---------- الإنتاج ---------- */
let coastalKnown=null;   // لا بيانات ساحلية من الحفظ بعد: null = القاعدة البحرية متاحة
function level(city,b){ return (S.levels[city]&&S.levels[city][b])||0 }
function rateFor(city){
  const r={...BASE};
  BLDS.forEach(b=>{
    if(b.coast&&city&&coastalKnown&&!coastalKnown[city])return;
    const L=level(city,b.id); if(!L)return;
    const row=T[b.id][L-1]; for(const k in row.e) r[k]+=row.e[k];
  });
  ORD.forEach(k=>r[k]=Math.round(r[k]*10)/10);
  return r;
}
function contributors(city,k){
  const out=[];
  BLDS.forEach(b=>{const L=level(city,b.id); if(!L)return; const row=T[b.id][L-1]; if(row.e[k])out.push({name:b.name,lv:L,v:row.e[k]})});
  return out;
}

/* ---------- الوقت: إنتاج وتوقيتات ---------- */
function advance(){
  const t=now();
  let dt=(t-(S.t||t))/3600000;          // ساعات
  if(!(dt>0))dt=0;
  const capped=Math.min(dt,CAP_HOURS);
  if(capped>0){
    const r=rateFor(S.city);
    ORD.forEach(k=>{ S.res[k]=Math.round((S.res[k]+r[k]*capped)*10)/10 });
  }
  // إنهاء ما اكتمل وقته
  let done=false;
  for(const city in S.timers){
    for(const b in S.timers[city]){
      if(S.timers[city][b]<=t){
        S.levels[city]=S.levels[city]||{}; S.levels[city][b]=(S.levels[city][b]||0)+1;
        delete S.timers[city][b]; done=true;
      }
    }
    if(!Object.keys(S.timers[city]).length) delete S.timers[city];
  }
  S.t=t; save(); if(done) render();
}

/* ---------- ترقية ---------- */
function canUpgrade(city,b){
  const L=level(city,b); if(L>=5)return {ok:false,why:'أقصى مستوى'};
  if(S.timers[city]&&S.timers[city][b])return {ok:false,why:'قيد البناء'};
  const cost=T[b][L].c, missing=[];
  ORD.forEach((k,i)=>{ if(cost[i]>0 && S.res[k]+1e-9<cost[i]) missing.push({k,need:cost[i],have:S.res[k]}) });
  if(missing.length)return {ok:false,why:'ناقص: '+missing.map(m=>NAME[m.k]+' '+Math.ceil(m.need-m.have)).join(' · '),missing};
  return {ok:true,cost};
}
function upgrade(city,b){
  const r=canUpgrade(city,b); if(!r.ok)return r;
  const L=level(city,b);
  ORD.forEach((k,i)=>{ S.res[k]=Math.round((S.res[k]-r.cost[i])*10)/10 });
  S.timers[city]=S.timers[city]||{};
  S.timers[city][b]=now()+T[b][L].h*3600000;
  save(); render(); return {ok:true};
}

/* ---------- واجهة ---------- */
const ICON={
  labor:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3a3.2 3.2 0 0 1 3.2 3.2V7H8.8v-.8A3.2 3.2 0 0 1 12 3zM4.5 20c0-3.6 3.4-5.6 7.5-5.6s7.5 2 7.5 5.6z"/></svg>',
  money:'<svg viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd"><path d="M2.5 6h19v12h-19zm9.5 2.3a3.7 3.7 0 1 0 0 7.4 3.7 3.7 0 0 0 0-7.4z"/></svg>',
  oil:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.4c4.1 5.3 6.1 8 6.1 10.6a6.1 6.1 0 1 1-12.2 0C5.9 10.4 7.9 7.7 12 2.4z"/></svg>',
  parts:'<svg viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd"><path d="M12 1.8l1.8 2.8 3.2-.5.5 3.2 2.8 1.8-1.7 2.8 1.7 2.8-2.8 1.8-.5 3.2-3.2-.5L12 22.2l-1.8-2.8-3.2.5-.5-3.2-2.8-1.8L5.4 12 3.7 9.2l2.8-1.8.5-3.2 3.2.5zM12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6z"/></svg>',
  research:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M9 2h6v2h-1v3.1l4.2 8.7A2.6 2.6 0 0 1 15.8 20H8.2a2.6 2.6 0 0 1-2.4-4.2L10 7.1V4H9z"/></svg>'
};
const css=`
.eg-resbar{flex-wrap:nowrap}
.eg-money .ec-treas{font-style:normal;font-size:8.5px;color:#9fb6c9;margin-inline-end:2px}
.eg-rescell.ec-cell{display:inline-flex;align-items:center;gap:4px;padding:0 5px;font-variant-numeric:tabular-nums}
.eg-rescell.ec-cell .ec-ic{display:flex;color:#f2cc6b}
.eg-rescell.ec-cell .ec-ic svg{width:14px;height:14px}
.eg-rescell.ec-cell b{font-weight:700}
.eg-rescell.ec-cell em{font-style:normal;font-size:9.5px;color:#6fdc9a}
@media (max-width:460px){
  .eg-rescell.ec-cell{padding:0 3px;gap:3px}
  .eg-rescell.ec-cell .ec-ic svg{width:12px;height:12px}
  .eg-rescell.ec-cell em{font-size:8.5px}
}
.ec-panel{position:fixed;inset:auto 0 0 0;max-height:70vh;overflow:auto;z-index:99995;background:#07131ef7;
  border-top:1px solid rgba(226,196,128,.28);padding:12px;direction:rtl;
  font:13px "Segoe UI",system-ui,"Noto Kufi Arabic",Tahoma,sans-serif;color:#eef5fb;display:none}
.ec-panel.on{display:block}
.ec-panel h3{margin:0 0 8px;font-size:14px;color:#f2cc6b}
.ec-panel .row{display:flex;justify-content:space-between;align-items:center;gap:8px;border:1px solid rgba(226,196,128,.18);border-radius:10px;padding:8px;margin-bottom:6px}
.ec-panel .row small{display:block;color:#9fb6c9;font-size:11px}
.ec-panel button{background:#12283b;color:#eef5fb;border:1px solid rgba(226,196,128,.28);border-radius:8px;padding:6px 10px;font:12px system-ui;cursor:pointer}
.ec-panel button:disabled{opacity:.45;cursor:not-allowed}
.ec-toast{position:fixed;left:50%;transform:translateX(-50%);top:96px;z-index:99999;background:#3a2b18;color:#f3e2c2;
  padding:8px 12px;border-radius:9px;font:12px system-ui;display:none;direction:rtl}
`;
function el(t,c){const e=document.createElement(t); if(c)e.className=c; return e}
function fmt(v){v=Math.round(v*10)/10;return v>=1000?(v/1000).toFixed(1).replace(/\.0$/,'')+'k':String(v)}
function n1(v){return (Math.round(v*10)/10).toFixed(1).replace(/\.0$/,'')}
function toast(msg){let t=document.querySelector('.ec-toast'); if(!t){t=el('div','ec-toast');document.body.appendChild(t)}
 t.textContent=msg; t.style.display='block'; clearTimeout(t._h); t._h=setTimeout(()=>t.style.display='none',2200);}

/* اللعبة شغّالة بس لما يكون شريط الموارد بتاع اللعبة نفسه موجود */
function inGame(){ return !!document.querySelector('.eg-resbar'); }

/* نستبدل محتوى خلايا الشريط اللي اللعبة بترسمه، بنفس كلاساتها، من غير شريط تاني */
function mountBar(){
  const bar=document.querySelector('.eg-resbar'); if(!bar)return;
  const money=bar.querySelector('.eg-money');
  // الخزينة: رقم اللعبة الأصلي (للجواسيس وشراء الذكاء) — نسمّيه حتى لا يُقرأ كعملة ثانية
  if(money && !money.querySelector('.ec-treas')){
    money.title='خزينة الدولة — تُستخدم للجواسيس ولشراء الذكاء';
    const tag=document.createElement('i'); tag.className='ec-treas'; tag.textContent='خزينة';
    money.insertBefore(tag, money.firstChild);
  }
  // اشيل خلايا الموارد القديمة (مش زرار المال ولا زراير «بقية الموارد»)
  [...bar.querySelectorAll('.eg-rescell:not(.eg-resmore)')].forEach(e=>e.remove());
  const sig=ORD.map(k=>k+':'+fmt(S.res[k])+':'+n1(rateFor(S.city)[k])).join('|');
  if(bar.dataset.ecsig===sig && bar.querySelectorAll('.ec-cell').length===ORD.length) return;
  [...bar.querySelectorAll('.ec-cell')].forEach(e=>e.remove());
  const r=rateFor(S.city);
  ORD.forEach(k=>{
    const cell=el('div','eg-rescell ec-cell');
    cell.title=NAME[k];
    cell.innerHTML='<span class="ec-ic">'+ICON[k]+'</span><b>'+fmt(S.res[k])+'</b><em>+'+n1(r[k])+'</em>';
    cell.onclick=()=>breakdown(k);
    if(money && money.nextSibling) bar.insertBefore(cell, money.nextSibling);
    else bar.insertBefore(cell, bar.firstChild);
  });
  bar.dataset.ecsig=sig;
}
function unmountBar(){
  [...document.querySelectorAll('.ec-cell')].forEach(e=>e.remove());
  const p=document.querySelector('.ec-panel'); if(p)p.classList.remove('on');
}
function render(){
  const chips=document.getElementById('ec-chips'); if(!chips)return;
  const r=rateFor(S.city);
  chips.innerHTML='';
  ORD.forEach(k=>{
    const b=el('button','ec-chip');
    b.innerHTML='<span class="c-ico">'+ICON[k]+'</span><b>'+fmt(S.res[k])+'</b><em>+'+n1(r[k])+'/س</em>';
    b.onclick=e=>{e.stopPropagation();breakdown(k)};
    chips.appendChild(b);
  });
}

function breakdown(k){
  const c=contributors(S.city,k), r=rateFor(S.city)[k];
  openPanel('تفصيل '+NAME[k]+' — '+n1(r)+'/س',
    '<div class="row"><div>إنتاج المدينة الأساسي<small>'+n1(BASE[k])+'/س</small></div></div>'+
    (c.length?c.map(x=>'<div class="row"><div>'+x.name+' مستوى '+x.lv+'<small>+'+n1(x.v)+'/س</small></div></div>').join('')
            :'<div class="row"><div>لا مباني تنتج هذا المورد بعد</div></div>')+
    '<div class="row"><div>مباني المدينة<small>ارفع مستوى المباني لترفع المعدل</small></div><button id="ec-tobld">مباني</button></div>');
  const b=document.getElementById('ec-tobld'); if(b)b.onclick=()=>openPanel();
}

function openPanel(title,html){
  let p=document.querySelector('.ec-panel');
  if(!p){p=el('div','ec-panel');document.body.appendChild(p)}
  if(!title){
    const cities=gameCities();
    const city=S.city||cities[0]||'capital';
    S.city=city; save();
    const rows=BLDS.map(b=>{
      const L=level(city,b.id), nx=L<5?T[b.id][L]:null;
      const timer=S.timers[city]&&S.timers[city][b.id];
      const st=timer?('قيد البناء · ينتهي بعد '+Math.max(1,Math.round((timer-now())/60000))+' د'):(L>=5?'مكتمل':'مستوى '+L+' → '+(L+1));
      const cost=nx?('تكلفة: '+nx.c.map((v,i)=>v?NAME[ORD[i]]+' '+v:null).filter(Boolean).join(' · ')+' · '+nx.h+' س'):'';
      return '<div class="row"><div><b>'+b.name+'</b><small>'+b.note+'</small><small>'+st+'</small><small>'+cost+'</small></div>'+
             '<button data-b="'+b.id+'" '+(timer||L>=5?'disabled':'')+'>ترقية</button></div>';
    }).join('');
    html='<h3>مباني المدينة</h3>'+(cities.length>1?'<div class="row"><div>المدينة<small>'+cities.length+' مدينة مملوكة</small></div><select id="ec-city">'+cities.map(c=>'<option '+(c===city?'selected':'')+'>'+c+'</option>').join('')+'</select></div>':'')+rows;
    title='المباني';
  }
  p.innerHTML='<button class="x" id="ec-close">×</button><h3>'+title+'</h3>'+html;
  p.classList.add('on');
  const close=document.getElementById('ec-close'); if(close)close.onclick=()=>p.classList.remove('on');
  p.querySelectorAll('button[data-b]').forEach(btn=>{
    btn.onclick=()=>{const res=upgrade(S.city||gameCities()[0]||'capital',btn.dataset.b);
      if(!res.ok){toast(res.why);return}
      toast('تم الخصم · البناء بدأ'); openPanel();};
  });
  const sel=document.getElementById('ec-city');
  if(sel)sel.onchange=()=>{S.city=sel.value;save();render();openPanel()};
}

/* ---------- تشغيل ---------- */
const BACKUP_KEY='eg-econ-backup-v1';
/* نسخة من موارد الحفظ القديمة قبل أي ترحيل — قراءة فقط من حفظ اللعبة */
function backupOnce(){
  try{
    if(localStorage.getItem(BACKUP_KEY))return;
    let best=null;
    for(let i=0;i<localStorage.length;i++){
      const k=localStorage.key(i), v=localStorage.getItem(k);
      if(!v||v.length<200||v[0]!=='{')continue;
      let d;try{d=JSON.parse(v)}catch(e){continue}
      const G=d&&(d.G||d);
      if(G&&G.res&&G.owner){ if(!best||v.length>best.len) best={len:v.length,k,G}; }
    }
    if(best) localStorage.setItem(BACKUP_KEY,JSON.stringify({at:new Date().toISOString(),from:best.k,res:best.G.res}));
  }catch(e){}
}
function boot(){
  const st=el('style'); st.textContent=css; document.head.appendChild(st);
  backupOnce();
  const cities=gameCities();
  if(!S.city) S.city=cities[0]||'capital';
  advance();
  const sync=()=>{ backupOnce();
    const cs=gameCities();
    if(cs.length && (!S.city || S.city==='capital' || !cs.includes(S.city))){ S.city=cs[0]; save(); }
    if(inGame()){ mountBar(); render(); } else { unmountBar(); } };
  sync();
  setInterval(sync,800);
  setInterval(()=>{ if(inGame()){advance(); render();} },15000);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot); else boot();
window.__econ={state:()=>S,rate:()=>rateFor(S.city),upgrade,canUpgrade,reset:()=>{localStorage.removeItem(KEY);S=blank();render()}};
})();
