{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtH = n => n ? n.toLocaleString('sk-SK') + ' m' : '— m';
const fmtD = s => { if(!s) return ''; const [y,m,d] = s.split('-'); return (+d)+'. '+(+m)+'. '+y };
const people = s => String(s||'').split(/[,;\n]+/).map(x=>x.trim()).filter(Boolean);
const img = id => '/api/foto/' + encodeURIComponent(id);

let kopce = [], loaded = false, openId = null, editing = false, busy = false;
let pin = ''; try { pin = sessionStorage.getItem('kopce-pin') || '' } catch(e) {}
let sort = 'vyska'; try { sort = localStorage.getItem('kopce-sort') || 'vyska' } catch(e) {}

function toast(t, ms=2800){ const e=$('toast'); e.textContent=t; e.style.display='block'; clearTimeout(toast.t); toast.t=setTimeout(()=>e.style.display='none', ms) }
let pending=null;
function ask(t, fn){ $('dlgt').textContent=t; pending=fn; $('dlg').classList.add('on'); $('dyes').focus() }
$('dno').onclick=()=>{ $('dlg').classList.remove('on'); pending=null };
$('dyes').onclick=()=>{ $('dlg').classList.remove('on'); const f=pending; pending=null; f&&f() };

function sorted(){
  const a = kopce.slice();
  if(sort==='nazov') a.sort((x,y)=>x.nazov.localeCompare(y.nazov,'sk'));
  else if(sort==='datum') a.sort((x,y)=>(y.datum||'').localeCompare(x.datum||''));
  else a.sort((x,y)=>(y.vyska||0)-(x.vyska||0));
  return a;
}

function render(){
  const can = !!pin;
  const max = Math.max(1, ...kopce.map(k=>k.vyska||0));
  const top = kopce.reduce((a,k)=>(k.vyska||0)>(a?.vyska||0)?k:a, null);
  const nf = kopce.reduce((s,k)=>s+(k.fotky||[]).length,0);
  $('stats').innerHTML = `<div><b>${kopce.length}</b>kopcov</div>
    <div><b>${top?fmtH(top.vyska):'—'}</b>${top?'najvyšší: '+esc(top.nazov):'najvyšší'}</div>
    <div><b>${nf}</b>fotiek</div>`;
  $('sort').value = sort;
  $('pinrow').innerHTML = can
    ? '<button class="ghost" id="setbg">Zmeniť pozadie</button><button class="ghost" id="logout">Ukončiť úpravy</button>'
    : '<input type="password" id="pin" inputmode="numeric" placeholder="PIN" aria-label="PIN"><button class="ghost" id="login">Upravovať</button>';

  const cards = sorted().map(k=>{
    const f = (k.fotky||[])[0];
    const r = (k.vyska||0)/max;               // 0..1 relative height
    const py = Math.round(48 - r*40);          // peak y in % (8%..48%)
    return `<button class="peak" data-open="${esc(k.id)}" style="--px:52%;--py:${py}%">
      <div class="sil"><div class="m"${f?` style="background-image:linear-gradient(rgb(0 0 0/.05),rgb(0 0 0/.25)),url('${img(f.id)}')"`:''}></div>${f?'':'<div class="snow"></div>'}
      ${(k.fotky||[]).length?`<span class="cnt">${k.fotky.length} ${k.fotky.length===1?'fotka':k.fotky.length<5?'fotky':'fotiek'}</span>`:''}</div>
      <div class="pb"><h3>${esc(k.nazov)}</h3><span class="h">${fmtH(k.vyska)}</span>
      <span class="who">${people(k.kto).length?esc(people(k.kto).join(', ')):'Zatiaľ nikto nezapísaný'}</span></div></button>`;
  });
  if(can) cards.push('<button class="peak add" id="newk">+ Pridať kopec</button>');
  $('grid').innerHTML = cards.length ? cards.join('')
    : `<div class="empty">${loaded ? 'Zatiaľ tu nie je žiadny kopec. Zadajte PIN a pridajte prvý.' : 'Načítavam…'}</div>`;
  if(openId) renderSheet();
}

function renderSheet(){
  const k = kopce.find(x=>x.id===openId);
  const can = !!pin;
  if(!k && openId!=='new'){ closeSheet(); return }
  if(editing || openId==='new'){
    const v = k || {nazov:'',vyska:'',kto:'',datum:'',pohorie:''};
    $('box').innerHTML = `<div class="bh"><h2>${k?'Upraviť kopec':'Nový kopec'}</h2><button class="ghost" data-close>Zavrieť</button></div>
      <div class="bb"><form class="ed" id="edf">
        <label>Názov kopca<input name="nazov" required maxlength="80" value="${esc(v.nazov)}" placeholder="napr. Volovec"></label>
        <div class="two">
          <label>Výška (m)<input name="vyska" type="number" min="0" max="9000" inputmode="numeric" value="${esc(v.vyska)}" placeholder="2063"></label>
          <label>Dátum výstupu<input name="datum" type="date" value="${esc(v.datum)}"></label>
          <label>Pohorie<input name="pohorie" maxlength="60" value="${esc(v.pohorie)}" placeholder="Západné Tatry"></label>
        </div>
        <label>Kto tam bol (oddeľte čiarkou)<textarea name="kto" maxlength="600" placeholder="Milan, Jana, Peter">${esc(v.kto)}</textarea></label>
        <div class="tools"><button class="go" type="submit">Uložiť</button>${k?'<button type="button" id="cancelEd">Zrušiť</button>':''}</div>
      </form></div>`;
    $('edf').nazov.focus();
    return;
  }
  const ps = people(k.kto), fs = k.fotky||[];
  $('box').innerHTML = `<div class="bh"><div><h2>${esc(k.nazov)}</h2>
      <div class="meta">${fmtH(k.vyska)}${k.pohorie?' · '+esc(k.pohorie):''}${k.datum?' · '+fmtD(k.datum):''}</div></div>
      <button class="ghost" data-close>Zavrieť</button></div>
    <div class="bb">
      <p class="lbl">Kto tam bol</p>
      <div class="chips">${ps.length?ps.map(p=>`<span class="chip">${esc(p)}</span>`).join(''):'<span style="color:var(--mut)">Zatiaľ nikto nezapísaný</span>'}</div>
      <p class="lbl">Fotky (${fs.length})</p>
      <div class="gal">${fs.length?fs.map((f,i)=>`<div class="ph"><img loading="lazy" src="${img(f.id)}" alt="Fotka z ${esc(k.nazov)}" data-lb="${i}">${can?`<button class="x" data-delf="${esc(f.id)}" aria-label="Zmazať fotku">×</button>`:''}</div>`).join(''):'<span style="color:var(--mut)">Zatiaľ žiadne fotky.</span>'}</div>
      <div class="prog" id="prog"></div>
      ${can?`<div class="tools"><button class="go" id="addf">Pridať fotky</button><button id="edit">Upraviť údaje</button><button id="delk" style="color:#b3261e">Zmazať kopec</button></div>`:''}
    </div>`;
}

function openSheet(id){ openId=id; editing=false; renderSheet(); $('sheet').classList.add('on'); document.body.style.overflow='hidden' }
function closeSheet(){ openId=null; editing=false; $('sheet').classList.remove('on'); document.body.style.overflow='' }

async function load(){
  if(busy) return;
  try{
    const r = await fetch('/api/kopce',{cache:'no-store'});
    if(!r.ok) throw 0;
    kopce = (await r.json()).kopce || []; loaded = true;
    if(!editing) render();
  }catch(e){ if(!loaded) toast('Nepodarilo sa načítať kopce.') }
}

function authFail(){ pin=''; try{sessionStorage.removeItem('kopce-pin')}catch(e){} editing=false; render(); toast('Nesprávny PIN.') }

async function post(body){
  busy = true;
  try{
    const r = await fetch('/api/kopce',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,pin})});
    if(r.status===401){ authFail(); return false }
    if(!r.ok) throw 0;
    kopce = (await r.json()).kopce || kopce; return true;
  }catch(e){ toast('Uloženie zlyhalo, skúste znova.'); return false }
  finally{ busy = false }
}

// pozadie
function loadBg(bust){
  const u = '/api/foto/pozadie' + (bust ? '?v=' + Date.now() : '');
  const i = new Image();
  i.onload = () => document.querySelector('.hero').style.setProperty('--bgimg', `url("${u}")`);
  i.src = u;
}
async function uploadBg(file){
  toast('Nahrávam pozadie…', 10000);
  try{
    const {blob} = await shrink(file, 2200);
    const r = await fetch('/api/foto?pozadie=1',{method:'POST',headers:{'Content-Type':'image/jpeg','x-pin':pin},body:blob});
    if(r.status===401){ authFail(); return }
    if(!r.ok) throw 0;
    loadBg(true); toast('Pozadie zmenené.');
  }catch(e){ toast('Pozadie sa nepodarilo nahrať.') }
}

// zmenší fotku na max 1800 px, aby sa rýchlo nahrala aj z mobilu
async function shrink(file, maxPx=1800){
  const url = URL.createObjectURL(file);
  try{
    const im = await new Promise((ok,ko)=>{ const i=new Image(); i.onload=()=>ok(i); i.onerror=ko; i.src=url });
    const s = Math.min(1, maxPx/Math.max(im.naturalWidth, im.naturalHeight));
    const w = Math.round(im.naturalWidth*s), h = Math.round(im.naturalHeight*s);
    const c = document.createElement('canvas'); c.width=w; c.height=h;
    c.getContext('2d').drawImage(im,0,0,w,h);
    const blob = await new Promise(ok=>c.toBlob(ok,'image/jpeg',0.82));
    return {blob,w,h};
  } finally { URL.revokeObjectURL(url) }
}

async function upload(files){
  const id = openId; busy = true; let ok = 0;
  for(const [i,f] of [...files].entries()){
    if($('prog')) $('prog').textContent = `Nahrávam ${i+1} z ${files.length}…`;
    try{
      const {blob,w,h} = await shrink(f);
      const r = await fetch('/api/foto?kopec='+encodeURIComponent(id),{method:'POST',headers:{'Content-Type':'image/jpeg','x-pin':pin,'x-w':w,'x-h':h},body:blob});
      if(r.status===401){ busy=false; authFail(); return }
      if(!r.ok) throw 0;
      kopce = (await r.json()).kopce || kopce; ok++;
    }catch(e){ toast('Fotku „'+f.name+'“ sa nepodarilo nahrať.') }
  }
  busy = false; render();
  toast(ok ? `Pridané fotky: ${ok}` : 'Nepodarilo sa nahrať žiadnu fotku.');
}

async function login(){
  const v = ($('pin')?.value||'').trim(); if(!v) return;
  const r = await fetch('/api/kopce',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'check',pin:v})}).catch(()=>null);
  if(r && r.ok){ pin=v; try{sessionStorage.setItem('kopce-pin',v)}catch(e){} render(); toast('Môžete pridávať kopce a fotky.') }
  else toast('Nesprávny PIN.');
}

// lightbox
let lbList = [], lbI = 0;
function lbShow(){ $('lbi').src = img(lbList[lbI].id) }
function lbOpen(list,i){ lbList=list; lbI=i; lbShow(); $('lb').classList.add('on') }
$('lbx').onclick=()=>$('lb').classList.remove('on');
$('lbp').onclick=()=>{ lbI=(lbI-1+lbList.length)%lbList.length; lbShow() };
$('lbn').onclick=()=>{ lbI=(lbI+1)%lbList.length; lbShow() };
$('lb').onclick=e=>{ if(e.target.id==='lb') $('lb').classList.remove('on') };

document.addEventListener('keydown', e=>{
  if(e.key==='Enter' && e.target.id==='pin') login();
  if(e.key==='Escape'){ if($('lb').classList.contains('on')) $('lb').classList.remove('on'); else if(openId) closeSheet() }
  if($('lb').classList.contains('on')){ if(e.key==='ArrowLeft') $('lbp').click(); if(e.key==='ArrowRight') $('lbn').click() }
});

document.addEventListener('click', e=>{
  const t = e.target;
  if(t.id==='login') return login();
  if(t.id==='logout'){ pin=''; try{sessionStorage.removeItem('kopce-pin')}catch(x){} editing=false; render(); return }
  if(t.id==='newk'){ openSheet('new'); return }
  if(t.id==='setbg'){ $('bgfile').click(); return }
  const o = t.closest('[data-open]'); if(o){ openSheet(o.dataset.open); return }
  if(t.closest('[data-close]') || t.id==='sheet'){ closeSheet(); return }
  if(t.id==='edit'){ editing=true; renderSheet(); return }
  if(t.id==='cancelEd'){ editing=false; renderSheet(); return }
  if(t.id==='addf'){ $('file').click(); return }
  const lbx = t.closest('[data-lb]');
  if(lbx){ const k=kopce.find(x=>x.id===openId); lbOpen(k.fotky, +lbx.dataset.lb); return }
  const df = t.closest('[data-delf]');
  if(df){ ask('Zmazať túto fotku?', async()=>{ if(await post({action:'delfoto',kopec:openId,foto:df.dataset.delf})) render() }); return }
  if(t.id==='delk'){ const k=kopce.find(x=>x.id===openId); ask(`Zmazať kopec „${k.nazov}“ aj so všetkými fotkami?`, async()=>{ if(await post({action:'del',id:openId})){ closeSheet(); render(); toast('Kopec zmazaný.') } }); return }
});

document.addEventListener('submit', async e=>{
  if(e.target.id!=='edf') return;
  e.preventDefault();
  const f = e.target, isNew = openId==='new';
  const before = new Set(kopce.map(k=>k.id));
  const ok = await post({action:'save',kopec:{id:isNew?null:openId,nazov:f.nazov.value,vyska:f.vyska.value,datum:f.datum.value,pohorie:f.pohorie.value,kto:f.kto.value}});
  if(!ok) return;
  if(isNew){ const n = kopce.find(k=>!before.has(k.id)); openId = n ? n.id : null }
  editing=false; render(); if(!openId) closeSheet();
  toast(isNew?'Kopec pridaný. Teraz môžete pridať fotky.':'Uložené.');
});

$('file').onchange = e=>{ const fs=e.target.files; if(fs&&fs.length&&openId) upload(fs); e.target.value='' };
$('sort').onchange = e=>{ sort=e.target.value; try{localStorage.setItem('kopce-sort',sort)}catch(x){} render() };

$('bgfile').onchange = e=>{ const f=e.target.files?.[0]; if(f) uploadBg(f); e.target.value='' };

render(); load(); loadBg();
setInterval(()=>{ if(!openId) load() }, 30000);
document.addEventListener('visibilitychange', ()=>{ if(!document.hidden && !openId) load() });
}
