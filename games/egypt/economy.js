/* مصرف اللعبة — جلد بصري فوق اقتصاد اللعبة الحقيقي.
   مفيش اقتصاد خاص هنا: الأرقام من حالة اللعبة نفسها، والخصم بيتعمل جوه الباندل
   عبر window.__egRecruit / window.__egBuild (بأسعار جداول اللعبة الأصلية).
   الموديول ميكتبش أي حفظ للعبة. */
(function(){
'use strict';
const OLD='eg-econ-preview-v1';
try{ localStorage.removeItem(OLD) }catch(e){}          // اقتصادنا القديم اتشال خالص
const NAMES={"ARE-c1": "أبو ظبي", "ARE-c2": "دبي", "ARE-city1": "أبو ظبي", "ARE-city2": "دبي", "DJI-c1": "جيبوتي", "DJI-city1": "جيبوتي", "EGY-c1": "القاهرة", "EGY-c2": "الإسكندرية", "EGY-c3": "أسوان", "EGY-c4": "العريش", "EGY-c5": "حلايب وشلاتين", "EGY-c6": "الأقصر", "EGY-city1": "القاهرة", "EGY-city2": "الإسكندرية", "EGY-city3": "أسوان", "EGY-city4": "العريش", "EGY-city5": "حلايب وشلاتين", "EGY-city6": "الأقصر", "ERI-c1": "أسمرة", "ERI-c2": "مصوع", "ERI-city1": "أسمرة", "ERI-city2": "مصوع", "ETH-c1": "أديس أبابا", "ETH-c2": "دير داوا", "ETH-c3": "مكيلي", "ETH-c4": "غوندر", "ETH-c5": "بحر دار", "ETH-c6": "جيما", "ETH-city1": "أديس أبابا", "ETH-city2": "دير داوا", "ETH-city3": "مكيلي", "ETH-city4": "غوندر", "ETH-city5": "بحر دار", "ETH-city6": "جيما", "IRN-c1": "طهران", "IRN-c2": "مشهد", "IRN-c3": "أصفهان", "IRN-c4": "تبريز", "IRN-c5": "شيراز", "IRN-c6": "الأهواز", "IRN-city1": "طهران", "IRN-city2": "مشهد", "IRN-city3": "أصفهان", "IRN-city4": "تبريز", "IRN-city5": "شيراز", "IRN-city6": "الأهواز", "IRQ-c1": "بغداد", "IRQ-c2": "البصرة", "IRQ-c3": "الموصل", "IRQ-c4": "أربيل", "IRQ-c5": "النجف", "IRQ-c6": "كربلاء", "IRQ-city1": "بغداد", "IRQ-city2": "البصرة", "IRQ-city3": "الموصل", "IRQ-city4": "أربيل", "IRQ-city5": "النجف", "IRQ-city6": "كربلاء", "ISR-c1": "تل أبيب", "ISR-city1": "تل أبيب", "JOR-c1": "عمّان", "JOR-c2": "إربد", "JOR-city1": "عمّان", "JOR-city2": "إربد", "KWT-c1": "مدينة الكويت", "KWT-city1": "مدينة الكويت", "LBN-c1": "بيروت", "LBN-city1": "بيروت", "LBY-c1": "طرابلس", "LBY-c2": "بنغازي", "LBY-c3": "مصراتة", "LBY-c4": "سبها", "LBY-city1": "طرابلس", "LBY-city2": "بنغازي", "LBY-city3": "مصراتة", "LBY-city4": "سبها", "OMN-c1": "مسقط", "OMN-c2": "صلالة", "OMN-c3": "صحار", "OMN-city1": "مسقط", "OMN-city2": "صلالة", "OMN-city3": "صحار", "PSE-c1": "القدس الشرقية", "PSE-city1": "القدس الشرقية", "QAT-c1": "الدوحة", "QAT-city1": "الدوحة", "SAU-c1": "الرياض", "SAU-c3": "مكة", "SAU-c4": "المدينة", "SAU-c5": "الدمام", "SAU-c6": "أبها", "SAU-c7": "حقل", "SAU-city1": "الرياض", "SAU-city2": "مكة", "SAU-city3": "المدينة", "SAU-city4": "الدمام", "SAU-city5": "أبها", "SAU-city6": "حقل", "SDN-c1": "الخرطوم", "SDN-c2": "بورسودان", "SDN-c3": "الأبيض", "SDN-c4": "نيالا", "SDN-city1": "الخرطوم", "SDN-city2": "بورسودان", "SDN-city3": "الأبيض", "SDN-city4": "نيالا", "SOM-c1": "مقديشو", "SOM-c2": "هرجيسا", "SOM-c3": "بوصاصو", "SOM-c4": "كيسمايو", "SOM-c5": "بربرة", "SOM-city1": "مقديشو", "SOM-city2": "هرجيسا", "SOM-city3": "بوصاصو", "SOM-city4": "كيسمايو", "SOM-city5": "بربرة", "SYR-c1": "دمشق", "SYR-c2": "حلب", "SYR-c3": "حمص", "SYR-c4": "حماة", "SYR-c5": "اللاذقية", "SYR-city1": "دمشق", "SYR-city2": "حلب", "SYR-city3": "حمص", "SYR-city4": "حماة", "SYR-city5": "اللاذقية", "TUR-c1": "أنقرة", "TUR-c2": "اسطانبول", "TUR-c3": "إزمير", "TUR-c4": "بورصة", "TUR-c5": "أنطاليا", "TUR-c6": "أضنة", "TUR-city1": "أنقرة", "TUR-city2": "اسطانبول", "TUR-city3": "إزمير", "TUR-city4": "بورصة", "TUR-city5": "أنطاليا", "TUR-city6": "أضنة", "YEM-c1": "صنعاء", "YEM-c2": "عدن", "YEM-c3": "تعز", "YEM-c4": "الحديدة", "YEM-c5": "المكلا", "YEM-city1": "صنعاء", "YEM-city2": "عدن", "YEM-city3": "تعز", "YEM-city4": "الحديدة", "YEM-city5": "المكلا"};
function pname(id){try{const n=window.__egName&&window.__egName(id);if(n&&n!==String(id))return n}catch(e){} return NAMES[id]||String(id).replace(/^[A-Z]{3}-/,"مقاطعة ")}
const RES=['wood','iron','food','oil'];
const NAME={wood:'خشب',iron:'حديد',food:'غذاء',oil:'نفط'};
const ICON={
  wood:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 19h13a3 3 0 0 0 0-6H8a3 3 0 0 1 0-6h11"/><path d="M17 4l3 3-3 3"/></svg>',
  iron:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M3 9l4-4h10l4 4-9 12z"/><path d="M3 9h18"/></svg>',
  food:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M12 21V9"/><path d="M12 9c0-3 2-6 5-6 0 3-2 6-5 6z"/><path d="M12 13c0-2.5-1.8-5-4.5-5 0 2.5 1.8 5 4.5 5z"/></svg>',
  oil:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M12 3c3.5 4.4 5.2 6.7 5.2 8.9a5.2 5.2 0 1 1-10.4 0C6.8 9.7 8.5 7.4 12 3z"/></svg>'
};
const css=`
.eg-resbar{flex-wrap:nowrap}
.eg-rescell.ec-cell{display:inline-flex;align-items:center;gap:4px;padding:0 5px;font-variant-numeric:tabular-nums}
.eg-rescell.ec-cell .ec-ic{display:flex;color:#f2cc6b}
.eg-rescell.ec-cell .ec-ic svg{width:14px;height:14px}
.ec-btn-army{position:fixed;right:10px;z-index:99990;display:flex;align-items:center;gap:6px;
  background:#12283b;color:#f2cc6b;border:1px solid rgba(226,196,128,.45);border-radius:999px;
  padding:8px 12px;font:12px "Segoe UI",system-ui,"Noto Kufi Arabic",Tahoma,sans-serif;direction:rtl;cursor:pointer}
.ec-btn-army svg{width:16px;height:16px}
.ec-panel{position:fixed;inset:auto 0 0 0;max-height:min(70vh,calc(100vh - 92px));overflow:auto;z-index:99995;background:#07131ef7;
  border-top:1px solid rgba(226,196,128,.28);padding:12px;direction:rtl;
  font:13px "Segoe UI",system-ui,"Noto Kufi Arabic",Tahoma,sans-serif;color:#eef5fb;display:none}
.ec-panel.on{display:block}
@media (orientation: landscape){ .ec-panel{max-width:640px;margin:0 auto;left:0;right:0;border-radius:14px 14px 0 0} }
.ec-head{position:sticky;top:-12px;z-index:3;display:flex;align-items:center;justify-content:space-between;
  gap:10px;background:#07131ef7;padding:8px 0 6px;margin-top:-6px}
.ec-head h3{margin:0;font-size:14px;color:#f2cc6b}
.ec-head button{background:#ffffff14;border:0;border-radius:8px;width:26px;height:26px;color:#eef5fb;font:16px system-ui;cursor:pointer}
.ec-panel h4{margin:10px 0 6px;font-size:12px;color:#9fb6c9}
.ec-tax{display:flex;flex-direction:column;gap:3px;border:1px solid rgba(226,196,128,.22);border-radius:10px;padding:8px;margin-bottom:8px}
.ec-taxrow{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px;line-height:1.5}
.ec-taxrow b{font-weight:600}
.ec-delta{color:#f2cc6b}
#ec-tax{width:100%;accent-color:#f2cc6b;margin:2px 0 4px}
#ec-tax-ok{margin-top:4px;background:#f2cc6b;color:#12283b;border:0;border-radius:8px;padding:7px 10px;font:600 13px "Segoe UI",system-ui,Tahoma,sans-serif;cursor:pointer}
.ec-ledger{margin-bottom:8px}
.ec-ledger summary{cursor:pointer;font-size:12px;color:#9fb6c9;padding:4px 0}
.ec-ledger[open] summary{color:#f2cc6b}
.ec-panel .row{display:flex;justify-content:space-between;align-items:center;gap:8px;
  border:1px solid rgba(226,196,128,.18);border-radius:10px;padding:8px;margin-bottom:6px}
.ec-panel .row small{display:block;color:#9fb6c9;font-size:11px}
.ec-panel button{background:#12283b;color:#eef5fb;border:1px solid rgba(226,196,128,.28);border-radius:8px;
  padding:6px 10px;font:12px system-ui;cursor:pointer}
.ec-panel button:disabled{opacity:.45;cursor:not-allowed}

/* شاشة الجيش: ترتيب سطر المعلومات بدل الزحمة */
.eg-panel-head{min-height:34px;align-items:center;gap:10px}
.eg-panel-line{margin-top:3px}
.eg-panel-line{display:flex!important;flex-wrap:wrap;gap:2px 6px!important;justify-content:flex-start!important;
  align-items:center;padding:7px 12px!important;font-size:11.5px;line-height:1.6}
.eg-panel-line>span,.eg-panel-line>b{white-space:nowrap}
.eg-panel-line>span:not(:first-child){margin-inline-start:14px}
.eg-panel-line>b{margin-inline-end:8px;color:#2a2318}
.ec-toast{position:fixed;left:50%;transform:translateX(-50%);top:96px;z-index:99999;background:#3a2b18;color:#f3e2c2;
  padding:8px 12px;border-radius:9px;font:12px system-ui;display:none;direction:rtl}
`;
function el(t,c){const e=document.createElement(t); if(c)e.className=c; return e}
function fmt(v){v=Math.round(v||0);var ar=true;try{ar=(localStorage.getItem('unite-egypt.lang')||'ar')!=='en'}catch(e){}
  var s=v>=1000?(v/1000).toFixed(1).replace(/\.0$/,'')+(ar?' ألف':'k'):String(v);
  if(ar)s=s.replace(/[0-9]/g,function(d){return '٠١٢٣٤٥٦٧٨٩'[+d]}).replace(/\./g,'٫');
  return s}
function toast(m){let t=document.querySelector('.ec-toast'); if(!t){t=el('div','ec-toast');document.body.appendChild(t)}
  t.textContent=m; t.style.display='block'; clearTimeout(t._h); t._h=setTimeout(()=>t.style.display='none',2200);}
const sfx=n=>{try{window.__sfx&&window.__sfx.play(n)}catch(e){}};
function state(){ return window.__egState||null }
function inGame(){ return !!document.querySelector('.eg-resbar') }
/* الشريط: نفس خلايا اللعبة، بأرقام اللعبة */
function mountBar(){
  const bar=document.querySelector('.eg-resbar'); if(!bar)return;
  const G=state(); if(!G||!G.res)return;
  const sig=RES.map(k=>k+':'+fmt(G.res[k])).join('|')+':'+fmt(G.gold);
  if(bar.dataset.ecsig===sig && bar.querySelectorAll('.ec-cell').length===RES.length) return;
  [...bar.querySelectorAll('.ec-cell')].forEach(e=>e.remove());
  [...bar.querySelectorAll('.eg-rescell:not(.eg-resmore):not(.ec-cell)')].forEach(e=>e.remove());
  const money=bar.querySelector('.eg-money');
  if(money&&!money.querySelector('.ec-treas')){ money.title='خزينة الدولة'; const i=document.createElement('i'); i.className='ec-treas'; i.textContent='خزينة'; money.insertBefore(i,money.firstChild); }
  RES.forEach(k=>{
    const cell=el('div','eg-rescell ec-cell');
    cell.title=NAME[k];
    cell.innerHTML='<span class="ec-ic">'+ICON[k]+'</span><b>'+fmt(G.res[k])+'</b>';
    bar.insertBefore(cell, money&&money.nextSibling?money.nextSibling:bar.firstChild);
  });
  bar.dataset.ecsig=sig;
}
function unmountBar(){ [...document.querySelectorAll('.ec-cell')].forEach(e=>e.remove()); const p=document.querySelector('.ec-panel'); if(p)p.classList.remove('on'); }
/* زر شاشة الجيش/المصرف */
function panelOpen(){ return !!document.querySelector('.ec-panel.on, .eg-panel') }
function armyButton(){
  if(document.querySelector('.ec-btn-army')||!inGame())return;
  const b=el('button','ec-btn-army');
  b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v6c0 4.2-2.9 7.6-7 9-4.1-1.4-7-4.8-7-9V6z"/></svg> الجيش والمصرف';
  b.onclick=()=>{ sfx('open');
    if(window.__egPanel){ try{ window.__egPanel('army'); return }catch(e){} }
    openPanel(); };
  b.style.bottom='196px';
  document.body.appendChild(b);
  const p2=el('button','ec-btn-army');
  p2.style.background='#3a2b18'; p2.textContent='المصرف';
  p2.style.bottom='150px';
  p2.onclick=()=>{ sfx('open'); openPanel() };
  document.body.appendChild(p2);
}

function arNum(n){var v=Number(n||0);try{var t=v.toLocaleString('ar-EG');t=t.replace(/[\u061C\u200E\u200F]/g,'');if(v<0)t=t.replace(/^-/,'\u2212');return t}catch(e){return String(v)}}
function econOf(st){try{return window.__egEcon?window.__egEcon(st):null}catch(e){return null}}
function taxBlock(){
  const G=state(); if(!G)return '';
  if(!window.__egEcon)return '';
  const cur=Number(G.tax||0), sel=(window.__econ&&window.__econ.taxSel!=null)?window.__econ.taxSel:cur;
  const now=econOf(G)||{}, nxt=econOf(Object.assign({},G,{tax:sel}))||{};
  const tgt=Math.round(72-(sel-10)*2.6), tgtNow=Math.round(72-(cur-10)*2.6);
  const d=(nxt.net||0)-(now.net||0), sgn=v=>(v>=0?'+':'')+arNum(v);
  const red=t=>'<span style="color:#ff8a8a">'+t+'</span>';
  const rows=[['ضرائب',nxt.taxes],['تجارة',nxt.trade],['سياحة',nxt.tourism],['صناعة',nxt.industry],
    ['وزارات',-(nxt.ministries||0)],['صيانة',-(nxt.upkeep||0)]]
    .map(r=>'<div class="ec-taxrow"><span>'+r[0]+'</span><b>'+arNum(r[1])+'</b></div>').join('');
  return '<h4>الضرائب</h4>'+
    '<div class="ec-tax">'+
      '<div class="ec-taxrow"><b>نسبة الضريبة</b><b>'+arNum(sel)+'٪</b></div>'+
      '<input id="ec-tax" type="range" min="0" max="40" step="5" value="'+sel+'">'+
      '<div class="ec-taxrow"><span>صافي الخزينة في اليوم</span><b>'+sgn(nxt.net)+'</b></div>'+
      '<div class="ec-taxrow"><span>الرضا هيستقر عند</span><b>'+(tgt<30?red(arNum(tgt)):arNum(tgt))+'</b></div>'+
      (sel!==cur?'<div class="ec-taxrow ec-delta"><span>التغيير</span><b>'+sgn(d)+' في اليوم · رضا '+sgn(tgt-tgtNow)+'</b></div>'+
        '<button id="ec-tax-ok">طبّق ضريبة '+arNum(sel)+'٪</button>':'')+
    '</div>'+
    '<details class="ec-ledger"><summary>كشف الحساب اليومي</summary>'+rows+
      '<div class="ec-taxrow" style="border-top:1px solid rgba(226,196,128,.35);margin-top:4px;padding-top:4px"><b>الصافي</b><b>'+sgn(nxt.net)+'</b></div></details>';
}
let selTarget=null; let send={};
function panelHTML(){
  const G=state(); if(!G)return '';
  const T=window.__egTables||{units:{},buildings:[]};
  const prov=G.capital, me=G.player;
  const units=Object.keys(T.units||{}).map(k=>{
    const u=T.units[k];
    const have=((G.units||{})[prov]||{})[k]||0;
    const canG=(G.gold||0)>=(u.gold||0), canI=((G.res||{}).iron||0)>=(u.iron||0);
    const price=[u.gold?('ذهب '+u.gold):null, u.iron?('حديد '+u.iron):null].filter(Boolean).join(' · ');
    return '<div class="row"><div><b>'+u.ar+'</b><small>'+price+' · عندك '+have+'</small></div>'+
      '<button data-u="'+k+'" '+((canG&&canI)?'':'disabled')+'>تجنيد</button></div>';
  }).join('');
  const blds=(T.buildings||[]).map(b=>{
    const have=((G.bld||{})[prov]||{})[b.id]||0;
    const price=[b.gold?('ذهب '+b.gold):null, b.cost&&b.cost.wood?('خشب '+b.cost.wood):null, b.cost&&b.cost.iron?('حديد '+b.cost.iron):null].filter(Boolean).join(' · ');
    const canG=(G.gold||0)>=(b.gold||0), canW=((G.res||{}).wood||0)>=((b.cost&&b.cost.wood)||0), canI=((G.res||{}).iron||0)>=((b.cost&&b.cost.iron)||0);
    return '<div class="row"><div><b>'+b.ar+'</b><small>'+price+' · عندك '+have+'</small></div>'+
      '<button data-b="'+b.id+'" '+((canG&&canW&&canI)?'':'disabled')+'>بناء</button></div>';
  }).join('');
  const owned=Object.keys(G.owner||{}).filter(id=>G.owner[id]===G.player);
  const opts=[];
  owned.forEach(id=>{ (window.__egTargets?window.__egTargets(id):[]).forEach(t=>opts.push({from:id,to:t.id,garrison:t.garrison})) });
  const targets=opts.slice(0,12).map(t=>{
    const sel=(selTarget&&selTarget.from===t.from&&selTarget.to===t.to);
    return '<div class="row"><div><b>'+pname(t.from)+' ← '+pname(t.to)+'</b><small>حامية '+fmt(t.garrison)+'</small></div>'+
      '<button data-t="'+t.from+'|'+t.to+'">'+(sel?'مختار':'استهدف')+'</button></div>';
  }).join('') || '<div class="row"><div>مفيش محافظة معادية مجاورة</div></div>';
  let attack='';
  if(selTarget){
    const rows=Object.keys(T.units||{}).map(k=>{
      const u=T.units[k], av=window.__egAvail?window.__egAvail(selTarget.from,k):0;
      if(!av)return '';
      const n=send[k]||0;
      return '<div class="row"><div><b>'+u.ar+'</b><small>متاح '+av+' · هتبعت '+n+' ('+fmt(n*(u.men||0))+' رجل)</small></div>'+
        '<div><button data-dec="'+k+'">−</button> <button data-inc="'+k+'">+</button></div></div>';
    }).join('');
    const total=Object.keys(send).reduce((a,k)=>a+(send[k]||0),0);
    attack='<h4>هجوم '+pname(selTarget.from)+' ← '+pname(selTarget.to)+'</h4>'+rows+
      '<div class="row"><div>إجمالي الوحدات المرسلة<small>'+total+'</small></div><button data-go="1" '+(total?'':'disabled')+'>أرسل الجيش</button></div>';
  }
  return '<div class="ec-head"><h3>المصرف</h3><button id="ec-close" aria-label="إغلاق">×</button></div>'+
    '<div class="row"><div>المحافظة<small>'+pname(prov)+'</small></div><div>خزينة '+fmt(G.gold)+' · حديد '+fmt((G.res||{}).iron)+' · خشب '+fmt((G.res||{}).wood)+'</div></div>'+
    taxBlock()+'<h4>الوحدات</h4>'+units+'<h4>المباني</h4>'+blds+'<h4>الهجوم</h4>'+targets+attack;
}
function paint(p){
  p.innerHTML=panelHTML();
  const close=document.getElementById('ec-close'); if(close)close.onclick=()=>{p.classList.remove('on');selTarget=null;sfx('close')};
  const G=state()||{}; const prov=G.capital;
  const tr=p.querySelector('#ec-tax');
  if(tr){ tr.oninput=()=>{ window.__econ.taxSel=Number(tr.value); paint(p) };
          tr.onchange=()=>{ window.__econ.taxSel=Number(tr.value); paint(p) }; }
  const tok=p.querySelector('#ec-tax-ok');
  if(tok)tok.onclick=()=>{
    const v=window.__econ.taxSel; const set=window.__egSet;
    if(!set){toast('مفيش لعبة شغالة');return}
    set(prev=>prev&&Object.assign({},prev,{tax:v}));
    window.__econ.taxSel=null; sfx('build'); toast('الضريبة بقت '+arNum(v)+'٪');
    setTimeout(()=>paint(p),150);
  };
  p.querySelectorAll('button[data-u]').forEach(b=>b.onclick=()=>{
    const r=window.__egRecruit?window.__egRecruit(prov,b.dataset.u):{ok:false,why:'المصرف مش متاح'};
    if(!r.ok){sfx('error');toast(r.why||'مش متاح');return}
    sfx('build'); toast('اتجنّد'); setTimeout(()=>paint(p),120);
  });
  p.querySelectorAll('button[data-b]').forEach(b=>b.onclick=()=>{
    const r=window.__egBuild?window.__egBuild(prov,b.dataset.b):{ok:false,why:'المصرف مش متاح'};
    if(!r.ok){sfx('error');toast(r.why||'مش متاح');return}
    sfx('build'); toast('اتبنى'); setTimeout(()=>paint(p),120);
  });
  p.querySelectorAll('button[data-t]').forEach(b=>b.onclick=()=>{const [f,t]=b.dataset.t.split('|');selTarget={from:f,to:t};send={};paint(p)});
  p.querySelectorAll('button[data-inc]').forEach(b=>b.onclick=()=>{
    const k=b.dataset.inc, av=window.__egAvail?window.__egAvail(selTarget.from,k):0;
    send[k]=Math.min(av,(send[k]||0)+1); paint(p);
  });
  p.querySelectorAll('button[data-dec]').forEach(b=>b.onclick=()=>{
    const k=b.dataset.dec; send[k]=Math.max(0,(send[k]||0)-1); paint(p);
  });
  const go=p.querySelector('button[data-go]');
  if(go)go.onclick=()=>{
    const r=window.__egAttack?window.__egAttack(selTarget.from,selTarget.to,send):{ok:false,why:'الهجوم مش متاح'};
    if(!r.ok){sfx('error');toast(r.why||'مش متاح');return}
    sfx('build'); toast('الجيش اتحرك'); selTarget=null; send={}; setTimeout(()=>paint(p),150);
  };
}
function openPanel(){
  const G=state(); if(!G){toast('مفيش لعبة شغالة');return}
  let p=document.querySelector('.ec-panel');
  if(!p){p=el('div','ec-panel');document.body.appendChild(p)}
  p.classList.add('on'); paint(p);
}
function boot(){
  const st=el('style'); st.textContent=css; document.head.appendChild(st);
  const sync=()=>{
    if(inGame()){ mountBar(); armyButton(); }
    else { unmountBar(); document.querySelectorAll('.ec-btn-army').forEach(b=>b.remove()); }
  };
  sync(); setInterval(sync,800);
  setInterval(()=>{ const open=panelOpen(); document.querySelectorAll('.ec-btn-army').forEach(b=>{ b.style.display=open?'none':'' }); },400);
  setInterval(()=>{ const p=document.querySelector('.ec-panel');
    if(p&&p.classList.contains('on')){ const sig=JSON.stringify(state()&&state().res||{})+(state()||{}).gold; if(p._sig!==sig){p._sig=sig; paint(p);} }
  },600);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot); else boot();
window.__econ={state:()=>state(),open:openPanel,taxSel:null};
})();
