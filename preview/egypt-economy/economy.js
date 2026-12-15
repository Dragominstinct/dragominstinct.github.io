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
let coastalKnown=null;
const css=`
#ec-bar{position:fixed;left:0;right:0;top:0;z-index:99990;display:flex;gap:6px;justify-content:center;
 background:#0b1220ee;border-bottom:1px solid #24384f;padding:6px 8px;font:12px system-ui,Tahoma,sans-serif;direction:rtl}
#ec-bar .r{display:flex;flex-direction:column;align-items:center;min-width:56px;color:#e8f0f8;cursor:pointer;padding:2px 4px;border-radius:8px}
#ec-bar .r:hover{background:#16263a}
#ec-bar .r b{font-size:13px}
#ec-bar .r span{color:#8fb0c9;font-size:10px}
#ec-more{position:fixed;top:44px;left:8px;z-index:99990;background:#0d1b2b;color:#f6e3b0;border:1px solid #3b536c;border-radius:10px;padding:8px 10px;font:12px system-ui,Tahoma,sans-serif;cursor:pointer;direction:rtl}
#ec-panel{position:fixed;inset:auto 0 0 0;max-height:70vh;overflow:auto;z-index:99995;background:#0b1220f7;border-top:1px solid #2c4560;padding:12px;direction:rtl;font:13px system-ui,Tahoma,sans-serif;color:#e8f0f8;display:none}
#ec-panel.on{display:block}
#ec-panel h3{margin:0 0 8px;font-size:14px;color:#f6e3b0}
#ec-panel .row{display:flex;justify-content:space-between;align-items:center;gap:8px;border:1px solid #22364b;border-radius:10px;padding:8px;margin-bottom:6px}
#ec-panel .row small{display:block;color:#8fb0c9;font-size:11px}
#ec-panel button{background:#1b3350;color:#e8f0f8;border:1px solid #3b536c;border-radius:8px;padding:6px 10px;font:12px system-ui;cursor:pointer}
#ec-panel button:disabled{opacity:.45;cursor:not-allowed}
#ec-toast{position:fixed;left:50%;transform:translateX(-50%);top:52px;z-index:99999;background:#3a2b18;color:#f3e2c2;padding:8px 12px;border-radius:9px;font:12px system-ui,Tahoma,sans-serif;display:none;direction:rtl}
#ec-panel .x{position:sticky;top:0;float:left;background:none;border:0;color:#8fb0c9;font-size:18px;cursor:pointer}
`;
function el(t,c){const e=document.createElement(t); if(c)e.className=c; return e}
function fmt(v){v=Math.round(v*10)/10;return v>=1000?(v/1000).toFixed(1).replace(/\.0$/,'')+'k':String(v)}
function toast(msg){let t=document.getElementById('ec-toast'); if(!t){t=el('div');t.id='ec-toast';document.body.appendChild(t)}
 t.textContent=msg; t.style.display='block'; clearTimeout(t._h); t._h=setTimeout(()=>t.style.display='none',2200);}

function render(){
  let bar=document.getElementById('ec-bar');
  if(!bar){bar=el('div');bar.id='ec-bar';document.body.appendChild(bar)}
  const r=rateFor(S.city);
  bar.innerHTML='';
  ORD.forEach(k=>{
    const d=el('div','r');
    d.innerHTML='<b>'+NAME[k]+'</b><span>'+fmt(S.res[k])+'</span><span>+'+fmt(r[k])+'/س</span>';
    d.onclick=()=>breakdown(k);
    bar.appendChild(d);
  });
  const b=el('div','r'); b.innerHTML='<b>مباني</b><span>'+((gameCities().length)||1)+' مدينة</span>';
  b.onclick=()=>openPanel(); bar.appendChild(b);
}

function breakdown(k){
  const c=contributors(S.city,k);
  const r=rateFor(S.city)[k];
  openPanel('تفصيل '+NAME[k]+' — '+fmt(r)+'/س',
    '<div class="row"><div>إنتاج المدينة الأساسي<small>'+fmt(BASE[k])+'/س</small></div></div>'+
    (c.length?c.map(x=>'<div class="row"><div>'+x.name+' مستوى '+x.lv+'<small>+'+fmt(x.v)+'/س</small></div></div>').join(''):'<div class="row"><div>لا مباني تنتج هذا المورد بعد<small>ابدأ من «مباني»</small></div></div>'));
}

function openPanel(title,html){
  let p=document.getElementById('ec-panel');
  if(!p){p=el('div');p.id='ec-panel';document.body.appendChild(p)}
  if(!title){ // لوحة المباني
    const cities=gameCities();
    const city=S.city||cities[0]||'capital';
    S.city=city;
    const rows=BLDS.map(b=>{
      const L=level(city,b.id);
      const nx=L<5?T[b.id][L]:null;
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
    btn.onclick=()=>{
      const res=upgrade(S.city||gameCities()[0]||'capital',btn.dataset.b);
      if(!res.ok){toast(res.why);return}
      toast('تم الخصم · البناء بدأ');
      openPanel();
    };
  });
  const sel=document.getElementById('ec-city');
  if(sel)sel.onchange=()=>{S.city=sel.value;save();render();openPanel()};
}

/* ---------- تشغيل ---------- */
function boot(){
  const st=el('style'); st.textContent=css; document.head.appendChild(st);
  const cities=gameCities();
  if(!S.city) S.city=cities[0]||'capital';
  coastalKnown=null;                       // الساحل غير معروف من الحفظ هنا: القاعدة البحرية متاحة في المعاينة
  advance();
  render();
  setInterval(advance,15000);
  setInterval(()=>{render()},15000);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot); else boot();
window.__econ={state:()=>S,rate:()=>rateFor(S.city),upgrade,canUpgrade,reset:()=>{localStorage.removeItem(KEY);S=blank();render()}};
})();
