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
/* أسماء الخانات: مدينة باسمها، ومقاطعة برقمها — بدل معرّفات EGY-city2 */
const CITYNAME={"ARE-c1": "أبو ظبي", "ARE-c2": "دبي", "ARE-city1": "أبو ظبي", "ARE-city2": "دبي", "DJI-c1": "جيبوتي", "DJI-city1": "جيبوتي", "EGY-c1": "القاهرة", "EGY-c2": "الإسكندرية", "EGY-c3": "أسوان", "EGY-c4": "العريش", "EGY-c5": "حلايب وشلاتين", "EGY-c6": "الأقصر", "EGY-city1": "القاهرة", "EGY-city2": "الإسكندرية", "EGY-city3": "أسوان", "EGY-city4": "العريش", "EGY-city5": "حلايب وشلاتين", "EGY-city6": "الأقصر", "ERI-c1": "أسمرة", "ERI-c2": "مصوع", "ERI-city1": "أسمرة", "ERI-city2": "مصوع", "ETH-c1": "أديس أبابا", "ETH-c2": "دير داوا", "ETH-c3": "مكيلي", "ETH-c4": "غوندر", "ETH-c5": "بحر دار", "ETH-c6": "جيما", "ETH-city1": "أديس أبابا", "ETH-city2": "دير داوا", "ETH-city3": "مكيلي", "ETH-city4": "غوندر", "ETH-city5": "بحر دار", "ETH-city6": "جيما", "IRN-c1": "طهران", "IRN-c2": "مشهد", "IRN-c3": "أصفهان", "IRN-c4": "تبريز", "IRN-c5": "شيراز", "IRN-c6": "الأهواز", "IRN-city1": "طهران", "IRN-city2": "مشهد", "IRN-city3": "أصفهان", "IRN-city4": "تبريز", "IRN-city5": "شيراز", "IRN-city6": "الأهواز", "IRQ-c1": "بغداد", "IRQ-c2": "البصرة", "IRQ-c3": "الموصل", "IRQ-c4": "أربيل", "IRQ-c5": "النجف", "IRQ-c6": "كربلاء", "IRQ-city1": "بغداد", "IRQ-city2": "البصرة", "IRQ-city3": "الموصل", "IRQ-city4": "أربيل", "IRQ-city5": "النجف", "IRQ-city6": "كربلاء", "ISR-c1": "تل أبيب", "ISR-city1": "تل أبيب", "JOR-c1": "عمّان", "JOR-c2": "إربد", "JOR-city1": "عمّان", "JOR-city2": "إربد", "KWT-c1": "مدينة الكويت", "KWT-city1": "مدينة الكويت", "LBN-c1": "بيروت", "LBN-city1": "بيروت", "LBY-c1": "طرابلس", "LBY-c2": "بنغازي", "LBY-c3": "مصراتة", "LBY-c4": "سبها", "LBY-city1": "طرابلس", "LBY-city2": "بنغازي", "LBY-city3": "مصراتة", "LBY-city4": "سبها", "OMN-c1": "مسقط", "OMN-c2": "صلالة", "OMN-c3": "صحار", "OMN-city1": "مسقط", "OMN-city2": "صلالة", "OMN-city3": "صحار", "PSE-c1": "القدس الشرقية", "PSE-city1": "القدس الشرقية", "QAT-c1": "الدوحة", "QAT-city1": "الدوحة", "SAU-c1": "الرياض", "SAU-c3": "مكة", "SAU-c4": "المدينة", "SAU-c5": "الدمام", "SAU-c6": "أبها", "SAU-c7": "حقل", "SAU-city1": "الرياض", "SAU-city2": "مكة", "SAU-city3": "المدينة", "SAU-city4": "الدمام", "SAU-city5": "أبها", "SAU-city6": "حقل", "SDN-c1": "الخرطوم", "SDN-c2": "بورسودان", "SDN-c3": "الأبيض", "SDN-c4": "نيالا", "SDN-city1": "الخرطوم", "SDN-city2": "بورسودان", "SDN-city3": "الأبيض", "SDN-city4": "نيالا", "SOM-c1": "مقديشو", "SOM-c2": "هرجيسا", "SOM-c3": "بوصاصو", "SOM-c4": "كيسمايو", "SOM-c5": "بربرة", "SOM-city1": "مقديشو", "SOM-city2": "هرجيسا", "SOM-city3": "بوصاصو", "SOM-city4": "كيسمايو", "SOM-city5": "بربرة", "SYR-c1": "دمشق", "SYR-c2": "حلب", "SYR-c3": "حمص", "SYR-c4": "حماة", "SYR-c5": "اللاذقية", "SYR-city1": "دمشق", "SYR-city2": "حلب", "SYR-city3": "حمص", "SYR-city4": "حماة", "SYR-city5": "اللاذقية", "TUR-c1": "أنقرة", "TUR-c2": "اسطانبول", "TUR-c3": "إزمير", "TUR-c4": "بورصة", "TUR-c5": "أنطاليا", "TUR-c6": "أضنة", "TUR-city1": "أنقرة", "TUR-city2": "اسطانبول", "TUR-city3": "إزمير", "TUR-city4": "بورصة", "TUR-city5": "أنطاليا", "TUR-city6": "أضنة", "YEM-c1": "صنعاء", "YEM-c2": "عدن", "YEM-c3": "تعز", "YEM-c4": "الحديدة", "YEM-c5": "المكلا", "YEM-city1": "صنعاء", "YEM-city2": "عدن", "YEM-city3": "تعز", "YEM-city4": "الحديدة", "YEM-city5": "المكلا"};
function cityLabel(id){ if(!id)return '—'; if(CITYNAME[id])return CITYNAME[id];
  const d=/-d(\d+)$/.exec(id); if(d)return 'مقاطعة '+d[1]; return id; }
/* خانات ساحلية (محسوبة من الإحداثيات: مركز الخانة على ٢٥ كم من البحر) */
const COAST={"ARE-c1": 1, "ARE-c2": 1, "ARE-city1": 1, "ARE-city2": 1, "DJI-c1": 1, "DJI-city1": 1, "EGY-c2": 1, "EGY-c4": 1, "EGY-c5": 1, "EGY-city2": 1, "EGY-city4": 1, "EGY-city5": 1, "EGY-d1": 1, "EGY-d10": 1, "EGY-d39": 1, "EGY-d43": 1, "EGY-d5": 1, "ERI-c2": 1, "ERI-city2": 1, "ERI-d11": 1, "ERI-d12": 1, "ERI-d13": 1, "ERI-d3": 1, "ERI-d5": 1, "ERI-d6": 1, "IRN-d1": 1, "IRN-d16": 1, "IRN-d19": 1, "IRN-d33": 1, "IRN-d36": 1, "IRN-d57": 1, "IRN-d62": 1, "IRN-d65": 1, "IRN-d79": 1, "IRN-d94": 1, "IRN-d95": 1, "IRQ-d32": 1, "ISR-c1": 1, "ISR-city1": 1, "KWT-c1": 1, "KWT-city1": 1, "LBY-c1": 1, "LBY-c2": 1, "LBY-c3": 1, "LBY-city1": 1, "LBY-city2": 1, "LBY-city3": 1, "LBY-d104": 1, "LBY-d33": 1, "LBY-d39": 1, "LBY-d60": 1, "LBY-d77": 1, "LBY-d79": 1, "LBY-d82": 1, "OMN-c1": 1, "OMN-c2": 1, "OMN-c3": 1, "OMN-city1": 1, "OMN-city2": 1, "OMN-city3": 1, "OMN-d18": 1, "OMN-d19": 1, "OMN-d21": 1, "OMN-d27": 1, "OMN-d28": 1, "OMN-d33": 1, "OMN-d34": 1, "OMN-d7": 1, "QAT-c1": 1, "QAT-city1": 1, "SAU-c5": 1, "SAU-city4": 1, "SAU-d114": 1, "SAU-d118": 1, "SAU-d119": 1, "SAU-d120": 1, "SAU-d122": 1, "SAU-d124": 1, "SAU-d20": 1, "SAU-d28": 1, "SAU-d30": 1, "SAU-d31": 1, "SAU-d57": 1, "SDN-c2": 1, "SDN-city2": 1, "SDN-d34": 1, "SDN-d39": 1, "SDN-d42": 1, "SOM-c1": 1, "SOM-c3": 1, "SOM-c4": 1, "SOM-c5": 1, "SOM-city1": 1, "SOM-city3": 1, "SOM-city4": 1, "SOM-city5": 1, "SOM-d1": 1, "SOM-d13": 1, "SOM-d2": 1, "SOM-d27": 1, "SOM-d34": 1, "SOM-d36": 1, "SOM-d43": 1, "SOM-d47": 1, "SOM-d48": 1, "SOM-d6": 1, "SYR-c5": 1, "SYR-city5": 1, "SYR-d2": 1, "TUR-c2": 1, "TUR-c3": 1, "TUR-c4": 1, "TUR-c5": 1, "TUR-c6": 1, "TUR-city2": 1, "TUR-city3": 1, "TUR-city4": 1, "TUR-city5": 1, "TUR-city6": 1, "TUR-d1": 1, "TUR-d15": 1, "TUR-d21": 1, "TUR-d23": 1, "TUR-d26": 1, "TUR-d33": 1, "TUR-d36": 1, "TUR-d39": 1, "TUR-d49": 1, "TUR-d50": 1, "TUR-d51": 1, "TUR-d52": 1, "TUR-d53": 1, "TUR-d8": 1, "YEM-c2": 1, "YEM-c4": 1, "YEM-c5": 1, "YEM-city2": 1, "YEM-city4": 1, "YEM-city5": 1, "YEM-d16": 1, "YEM-d21": 1, "YEM-d28": 1, "YEM-d30": 1, "YEM-d39": 1, "YEM-d44": 1, "YEM-d45": 1, "YEM-d46": 1, "YEM-d47": 1};
const isCoastal=id=>!!COAST[id];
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
    if(b.coast&&city&&!isCoastal(city))return;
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
  const B=BLDS.find(x=>x.id===b);
  if(B&&B.coast&&!isCoastal(city))return {ok:false,why:'القاعدة البحرية على المدن الساحلية بس'};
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
const ICONB={
 factory:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 20h18"/><path d="M4 20V10l5 3V10l5 3V10l5 3v7"/><path d="M16 10V5h2.4v5"/><path d="M16.6 3.2c1 .2 1.2.9.9 1.7"/></svg>',
 recruit:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 20h18"/><path d="M5 20V6h9v14"/><path d="M14 20V9h5v11"/><path d="M8 9h3M8 12.5h3M8 16h3"/><path d="M17 12h1.5M17 15.5h1.5"/></svg>',
 military:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 20h18"/><path d="M12 4 5 12h14z"/><path d="M12 4v8"/><path d="M9.6 20v-4h4.8v4"/></svg>',
 lab:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6"/><path d="M10.2 3v6.2L5.6 17.4A2 2 0 0 0 7.3 20.5h9.4a2 2 0 0 0 1.7-3.1L13.8 9.2V3"/><path d="M7.6 15.2h8.8"/></svg>',
 air:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 14.5 12 10l9.5 4.5"/><path d="M12 3.5 13.6 10 12 14.2 10.4 10z"/><path d="M6 18.5h12"/></svg>',
 naval:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5.2" r="1.8"/><path d="M12 7v13"/><path d="M8.2 10h7.6"/><path d="M4.5 13.5a7.5 7.5 0 0 0 15 0"/></svg>'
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
.ec-panel{position:fixed;inset:auto 0 0 0;max-height:70vh;overflow:auto;z-index:99995;background:var(--ec-panel-bg,#07131ef7);
  border-top:1px solid rgba(226,196,128,.28);padding:12px;direction:rtl;
  font:13px "Segoe UI",system-ui,"Noto Kufi Arabic",Tahoma,sans-serif;color:#eef5fb;display:none}
.ec-panel.on{display:block}
.ec-panel h3{margin:0 0 8px;font-size:14px;color:#f2cc6b}
.ec-panel .row{display:flex;justify-content:space-between;align-items:center;gap:8px;border:1px solid rgba(226,196,128,.18);border-radius:10px;padding:8px;margin-bottom:6px}
.ec-panel .row small{display:block;color:#9fb6c9;font-size:11px}
.ec-panel button{background:#12283b;color:#eef5fb;border:1px solid rgba(226,196,128,.28);border-radius:8px;padding:6px 10px;font:12px system-ui;cursor:pointer}
.ec-panel button:disabled{opacity:.45;cursor:not-allowed}
.ec-panel .row{gap:10px}
.ec-panel .ec-bic{display:flex;align-items:center;justify-content:center;width:34px;height:34px;flex:0 0 34px;
  border-radius:9px;background:#ffffff10;border:1px solid rgba(226,196,128,.22);color:#f2cc6b}
.ec-panel .ec-bic svg{width:21px;height:21px}
.ec-panel .ec-btxt{flex:1;min-width:0}
.ec-panel .ec-btxt b{display:block;font-size:13px}
.ec-panel .ec-badge{font-style:normal;font-size:9.5px;color:#9fb6c9;border:1px solid rgba(226,196,128,.3);
  border-radius:6px;padding:0 4px;margin-inline-start:5px;vertical-align:middle}
.ec-panel .row.ec-off{opacity:.6}
.ec-panel select{background:#12283b;color:#eef5fb;border:1px solid rgba(226,196,128,.28);border-radius:8px;padding:6px;font:12px system-ui}
.ec-theme{position:fixed;left:50%;transform:translateX(-50%);bottom:78px;z-index:99998;display:flex;gap:4px;
  background:#07131ef2;border:1px solid rgba(226,196,128,.3);border-radius:999px;padding:3px;direction:rtl}
.ec-theme button{background:transparent;border:0;color:#cfd8e2;font:10.5px system-ui;padding:4px 7px;border-radius:999px;cursor:pointer;white-space:nowrap}
.ec-theme button.on{background:#f2cc6b;color:#1a1408;font-weight:700}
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
      const coastBlocked=b.coast&&!isCoastal(city);
      const st=timer?('قيد البناء · ينتهي بعد '+Math.max(1,Math.round((timer-now())/60000))+' د')
                   :(coastBlocked?'ساحلية بس — مش متاحة هنا':(L>=5?'مكتمل':'مستوى '+L+' → '+(L+1)));
      const cost=nx&&!coastBlocked?('تكلفة: '+nx.c.map((v,i)=>v?NAME[ORD[i]]+' '+v:null).filter(Boolean).join(' · ')+' · '+nx.h+' س'):'';
      const badge=b.coast?'<i class="ec-badge">ساحلي</i>':'';
      return '<div class="row'+(coastBlocked?' ec-off':'')+'"><span class="ec-bic">'+(ICONB[b.id]||'')+'</span>'+
             '<div class="ec-btxt"><b>'+b.name+badge+'</b><small>'+b.note+'</small><small>'+st+'</small><small>'+cost+'</small></div>'+
             '<button data-b="'+b.id+'" '+(timer||L>=5||coastBlocked?'disabled':'')+'>ترقية</button></div>';
    }).join('');
    const cur=cityLabel(city);
    html='<h3>مباني المدينة · '+cur+'</h3>'+(cities.length>1?'<div class="row"><div>المدينة<small>'+cities.length+' خانة مملوكة</small></div><select id="ec-city">'+cities.map(c=>'<option value="'+c+'" '+(c===city?'selected':'')+'>'+cityLabel(c)+'</option>').join('')+'</select></div>':'')+rows;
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


/* ---------- الثيم: (أ) الكحلي الحالي · (ب) كحلي مغمّق #1A1A2E · (ج) فحمي #1A1A1A ---------- */
const THEME_KEY='eg-theme-v1';
const THEMES={
  navy:    {label:'كحلي حالي #08141F', ink:'#08141f', base:[8,20,31],  neutral:false, panel:'rgba(7,19,30,.90)',  panel2:'rgba(12,28,43,.94)'},
  deep:    {label:'كحلي أفتح #1A1A2E', ink:'#1a1a2e', base:[26,26,46], neutral:false, panel:'rgba(34,34,58,.92)', panel2:'rgba(40,40,66,.95)'},
  charcoal:{label:'رمادي فحمي #1A1A1A',ink:'#1a1a1a', base:[26,26,26], neutral:true,  panel:'rgba(38,38,38,.92)', panel2:'rgba(44,44,44,.95)'}
};
const OFFWHITE='#e9e6df', MUTED='#b8b2a6';
const hex=c=>'#'+c.map(v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,'0')).join('');
function parseTok(t){
  if(!t)return null;
  t=t.trim().toLowerCase();
  if(t[0]==='#'){
    let h=t.slice(1); if(h.length===3)h=h.split('').map(c=>c+c).join('');
    if(h.length!==6&&h.length!==8)return null;
    const n=parseInt(h.slice(0,6),16); if(!isFinite(n))return null;
    return [(n>>16)&255,(n>>8)&255,n&255, h.length===8?parseInt(h.slice(6),16)/255:1];
  }
  const m=/^rgba?\(([^)]+)\)$/.exec(t); if(!m)return null;
  const p=m[1].split(',').map(x=>parseFloat(x));
  if(p.length<3||p.some(x=>!isFinite(x)))return null;
  return [p[0],p[1],p[2], p.length>3?p[3]:1];
}
function lum(c){return .2126*c[0]+.7152*c[1]+.0722*c[2]}
function remapTok(c,th){
  const base=th.base, d=[c[0]-8, c[1]-20, c[2]-31];
  if(th.neutral){ const v=lum(base)+ (lum(c)-lum([8,20,31])); return [v,v,v,c[3]] }
  return [base[0]+d[0], base[1]+d[1], base[2]+d[2], c[3]];
}
function tokMap(th){
  const map={}, seen=new Set();
  const add=(raw)=>{
    const key=raw.toLowerCase().replace(/\s+/g,'');
    if(seen.has(key))return; seen.add(key);
    const c=parseTok(key); if(!c)return;
    const isNavy = c[2]>c[0]+4 && lum(c)<105;
    if(key==='#eef5fb'||key==='#eaf3ff'){map[key]=OFFWHITE;return}
    if(key==='#9fb6c9'){map[key]=MUTED;return}
    if(!isNavy)return;
    const n=remapTok(c,th);
    map[key]= n[3]>=1 ? hex(n) : 'rgba('+Math.round(n[0])+','+Math.round(n[1])+','+Math.round(n[2])+','+(Math.round(n[3]*100)/100)+')';
  };
  for(const sheet of document.styleSheets){
    let rules; try{rules=sheet.cssRules}catch(e){continue}
    if(!rules)continue;
    const walk=(list)=>{ for(const r of list){
      if(r.cssRules&&r.cssRules.length&&!r.style){ walk(r.cssRules); continue }
      const t=r.cssText||'';
      const re=/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g; let m;
      while((m=re.exec(t))) add(m[0]);
    }};
    walk(rules);
  }
  /* ألوان بتتكتب من الجافاسكربت نفسه (SVG / inline) */
  const re2=/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g;
  document.querySelectorAll('[style],[fill],[stroke],[stop-color]').forEach(e=>{
    let t=(e.getAttribute('style')||'');
    for(const a of ['fill','stroke','stop-color']) t+=' '+(e.getAttribute(a)||'');
    let m; while((m=re2.exec(t))) add(m[0]);
  });
  return map;
}
let themeMap=null, themeNow='navy';
const origVals=new WeakMap();
function repaintSvg(map){
  document.querySelectorAll('[fill],[stroke],[stop-color],[style]').forEach(e=>{
    let o=origVals.get(e);
    if(!o){ o={}; for(const a of ['fill','stroke','stop-color','style']){ const v=e.getAttribute(a); if(v!=null)o[a]=v; } origVals.set(e,o); }
    for(const a of ['fill','stroke','stop-color']){
      if(o[a]==null)continue;
      const k=o[a].toLowerCase().replace(/\s+/g,'');
      const v=(map&&map[k])||o[a];
      if(e.getAttribute(a)!==v)e.setAttribute(a,v);
    }
    if(o.style!=null){
      const st=o.style.replace(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g,t=>{const k=t.toLowerCase().replace(/\s+/g,'');return (map&&map[k])||t});
      if(e.getAttribute('style')!==st)e.setAttribute('style',st);
    }
  });
}
let savedRules=null;
function allRules(){
  const list=[];
  const walk=(rules)=>{ for(const r of rules){ if(r.cssRules&&r.cssRules.length&&!r.style){ walk(r.cssRules); continue } if(r.style) list.push(r) } };
  for(const sheet of document.styleSheets){ let rules; try{rules=sheet.cssRules}catch(e){continue} if(rules) walk(rules) }
  return list;
}
function applyTheme(name){
  const th=THEMES[name]||THEMES.navy; themeNow=name;
  if(!savedRules) savedRules=allRules().map(r=>({r, t:r.cssText}));
  let st=document.getElementById('ec-theme');
  if(name==='navy'){
    if(st)st.remove();
    themeMap=null;
    savedRules.forEach(({r,t})=>{ try{ if(r.cssText!==t) r.cssText=t }catch(e){} });
    repaintSvg(null);
  } else {
    themeMap=tokMap(th);
    const sub=(t)=>t.replace(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g,x=>{const k=x.toLowerCase().replace(/\s+/g,'');return themeMap[k]||x});
    savedRules.forEach(({r,t})=>{ const n=sub(t); if(n!==t){ try{ r.cssText=n }catch(e){} } });
    if(!st){st=document.createElement('style');st.id='ec-theme';document.head.appendChild(st)}
    st.textContent=':root{--ink:'+th.ink+';--panel:'+th.panel+';--panel-2:'+th.panel2+';--text:'+OFFWHITE+';--muted:'+MUTED+'}\n.ec-panel{--ec-panel-bg:'+th.panel+'}\n';
    repaintSvg(themeMap);
  }
  document.documentElement.setAttribute('data-ectheme',name);
  try{localStorage.setItem(THEME_KEY,name)}catch(e){}
  document.querySelectorAll('.ec-theme button').forEach(b=>b.classList.toggle('on',b.dataset.t===name));
  return {theme:name, tokens:themeMap?Object.keys(themeMap).length:0};
}
function themeBar(){
  if(document.querySelector('.ec-theme'))return;
  const bar=el('div','ec-theme');
  Object.keys(THEMES).forEach(k=>{
    const b=el('button'); b.dataset.t=k;
    b.innerHTML=THEMES[k].label.replace(/(#[0-9A-Fa-f]{6})/,'<span dir="ltr" style="unicode-bidi:isolate">$1</span>');
    b.onclick=()=>applyTheme(k); bar.appendChild(b);
  });
  document.body.appendChild(bar);
  document.querySelectorAll('.ec-theme button').forEach(b=>b.classList.toggle('on',b.dataset.t===themeNow));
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
  const q=new URLSearchParams(location.search).get('theme');
  let saved='navy'; try{saved=localStorage.getItem(THEME_KEY)||'navy'}catch(e){}
  themeNow=THEMES[q]?q:saved;
  applyTheme(themeNow); themeBar();
  backupOnce();
  const cities=gameCities();
  if(!S.city) S.city=cities[0]||'capital';
  advance();
  const sync=()=>{ backupOnce();
    const cs=gameCities();
    if(cs.length && (!S.city || S.city==='capital' || !cs.includes(S.city))){ S.city=cs[0]; save(); }
    if(inGame()){ mountBar(); render(); } else { unmountBar(); }
    if(themeMap) repaintSvg(themeMap); };
  sync();
  setInterval(sync,800);
  setInterval(()=>{ if(inGame()){advance(); render();} },15000);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot); else boot();
window.__econ={theme:applyTheme,label:cityLabel,coastal:isCoastal,state:()=>S,rate:()=>rateFor(S.city),upgrade,canUpgrade,reset:()=>{localStorage.removeItem(KEY);S=blank();render()}};
})();
