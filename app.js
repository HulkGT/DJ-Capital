
const MONTHS=['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];
function uid(){return Math.random().toString(36).slice(2,10)}
function pad(n){return String(n).padStart(2,'0')}
function normIban(s){return String(s||'').replace(/\s+/g,'').toUpperCase()}
function nrm(s){return String(s||'').toLowerCase().replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue').replace(/ß/g,'ss').replace(/đ/g,'d').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ')}
function iso(y,m,d){if(m<1||m>12||d<1||d>31)return null;return y+'-'+pad(m)+'-'+pad(d)}
function todayISO(){const d=new Date();return iso(d.getFullYear(),d.getMonth()+1,d.getDate())}
function monthOf(d){return String(d).slice(0,7)}
function addMonth(ym,n){let y=+ym.slice(0,4),m=+ym.slice(5,7)-1+n;y+=Math.floor(m/12);m=((m%12)+12)%12;return y+'-'+pad(m+1)}
const MON3=MONTHS.map(m=>m.slice(0,3));
function monthLabel(ym){return MONTHS[+ym.slice(5,7)-1]+' '+ym.slice(0,4)}
/* „1.200“ und „250.000“ sind Tausender, „12.50“ ist ein Komma-Betrag. dec=true (Zählerstände, Prozent): ein Punkt trennt immer Nachkommastellen */
function parseDE(s,dec){
  if(s==null)return NaN;let t=String(s).trim().replace(/EUR|€|\s/gi,'');if(!t)return NaN;
  let neg=false;
  if(/^\(.*\)$/.test(t)){neg=true;t=t.slice(1,-1)}
  if(t.endsWith('-')){neg=true;t=t.slice(0,-1)}
  if(t.startsWith('−')||t.startsWith('–')){neg=true;t=t.slice(1)}
  if(t.startsWith('-')){neg=true;t=t.slice(1)}
  if(t.startsWith('+'))t=t.slice(1);
  if(t.includes(',')&&t.includes('.')){
    if(t.lastIndexOf(',')>t.lastIndexOf('.'))t=t.replace(/\./g,'').replace(',','.');else t=t.replace(/,/g,'');
  }else if(t.includes(','))t=t.replace(',','.');
  else if((t.match(/\./g)||[]).length>1||(!dec&&/^[1-9]\d{0,2}\.\d{3}$/.test(t)))t=t.replace(/\./g,'');
  if(!/^\d*\.?\d+$|^\d+\.$/.test(t))return NaN;
  const n=parseFloat(t);return isNaN(n)?NaN:(neg?-n:n);
}
const zahl=(n,eins,viele)=>n+' '+(n===1?eins:viele);
const numDE=s=>{const n=parseDE(s);return isNaN(n)?0:n};
function parseDate(s){
  s=String(s||'').trim();let m;
  if((m=s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})/))){let y=+m[3];if(y<100)y+=2000;return iso(y,+m[2],+m[1])}
  if((m=s.match(/^(\d{4})-(\d{2})-(\d{2})/)))return iso(+m[1],+m[2],+m[3]);
  if((m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/)))return iso(+m[3],+m[2],+m[1]);
  return null;
}
function detectDelim(text){
  const lines=text.split(/\r?\n/).slice(0,12);const cands=[';',',','\t'];const score={';':0,',':0,'\t':0};
  for(const l of lines){let q=false;for(const c of l){if(c==='"')q=!q;else if(!q&&score[c]!==undefined)score[c]++}}
  return cands.sort((a,b)=>score[b]-score[a])[0];
}
function splitRows(text,d){
  const rows=[];let row=[],f='',q=false;
  for(let i=0;i<text.length;i++){const c=text[i];
    if(q){if(c==='"'){if(text[i+1]==='"'){f+='"';i++}else q=false}else f+=c}
    else if(c==='"')q=true;
    else if(c===d){row.push(f);f=''}
    else if(c==='\n'){row.push(f.replace(/\r$/,''));rows.push(row);row=[];f=''}
    else f+=c;
  }
  if(f!==''||row.length){row.push(f.replace(/\r$/,''));rows.push(row)}
  return rows.filter(r=>r.some(x=>String(x).trim()!==''));
}
function parseCSV(text){
  text=text.replace(/^﻿/,'');const d=detectDelim(text);const rows=splitRows(text,d);
  let h=-1;
  for(let i=0;i<Math.min(rows.length,40);i++){
    const j=rows[i].map(x=>String(x).toLowerCase()).join('|');
    if(rows[i].length>=3&&/betrag|amount|umsatz/.test(j)&&/datum|buchung|date|valuta/.test(j)){h=i;break}
  }
  if(h<0)h=0;
  return {delim:d,rows,headerIdx:h,headers:(rows[h]||[]).map(x=>String(x).trim()),data:rows.slice(h+1)};
}
function guessCols(headers){
  const L=headers.map(x=>nrm(x).trim());
  const find=(...res)=>{for(const re of res){const i=L.findIndex(x=>re.test(x));if(i>=0)return i}return -1};
  const names=[];
  L.forEach((x,i)=>{if(/iban|bic|konto|glaeubiger|mandat|kundenreferenz/.test(x))return;
    if(/beguenstigt|zahlungspflichtig|zahlungsempf|auftraggeber|empfaenger|zahlungsbeteiligt|^name|counterparty|payee|payer|beneficiary/.test(x))names.push(i)});
  let iban=-1;
  L.forEach((x,i)=>{if(iban<0&&/iban/.test(x)&&!/auftragskonto|eigene|own/.test(x))iban=i});
  return {
    date:find(/^(buchungstag|buchungsdatum|buchung|datum|booking date|date)$/,/buchungstag|buchungsdatum|datum|date/,/valuta|wert/),
    amount:find(/^betrag|^umsatz$|^amount/,/betrag|amount|umsatz/),
    sign:find(/soll\/haben|^s\/h$|^soll haben/),
    names,iban,
    purpose:find(/verwendungszweck/,/zahlungsreferenz|zweck|referenz|buchungstext|beschreibung|description/)
  };
}
function rowsToTx(rows,map){
  const out=[];
  for(const r of rows){
    const d=parseDate(r[map.date]);const a=parseDE(r[map.amount]);if(!d||isNaN(a))continue;
    let amt=a;
    if(map.sign>=0){const s=String(r[map.sign]||'').trim().toUpperCase();
      if(s==='S'||s==='D'||s==='SOLL'||s==='DEBIT')amt=-Math.abs(a);else if(s==='H'||s==='C'||s==='HABEN'||s==='CREDIT')amt=Math.abs(a)}
    let names=[...new Set((map.names||[]).map(i=>String(r[i]||'').trim()).filter(Boolean))].join(' / ');
    let iban=map.iban>=0?normIban(r[map.iban]):'';
    if(map.purpose>=0&&(!names||!iban)){const g=cpFromText(String(r[map.purpose]||''));if(!names)names=g.name;if(!iban)iban=g.iban}
    const purpose=map.purpose>=0?String(r[map.purpose]||'').replace(/\s+/g,' ').trim():'';
    out.push({date:d,amount:Math.round(amt*100)/100,name:names,iban:/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban)?iban:'',purpose});
  }
  return out;
}
/* Gegenseite aus dem Verwendungszweck lesen (z. B. Santander-CSV: alles in einer Spalte) */
function cpFromText(raw){const t=String(raw||'');let iban='';const m=t.match(/IBAN\s*:?\s*([A-Z]{2}\d{2}(?:\s?[A-Z0-9]){10,30})/);if(m)iban=normIban(m[1]).replace(/BIC.*$/,'');
  let name='';const seg=t.split(/\s{2,}/).map(x=>x.trim()).filter(Boolean);
  const pre=/^(SEPA-LASTSCHRIFT VON|SEPA-UEBERWEISUNG AN|SEPA-ÜBERWEISUNG AN|ÜBERWEISUNG AN|ÜBERWEISUNG VON|UEBERWEISUNG AN|UEBERWEISUNG VON|ECHTZEIT-ÜBERWEISUNG AN|ECHTZEIT-ÜBERWEISUNG VON|GUTSCHRIFT VON|LASTSCHRIFT VON|DAUERAUFTRAG AN)\b\s*/i;
  for(let i=0;i<seg.length;i++){if(pre.test(seg[i])){let rest=seg[i].replace(pre,'').trim();if(!rest&&seg[i+1])rest=seg[i+1];
    rest=rest.split(/\s+/).filter(w=>!/\d{6,}|^IBAN$|^BIC$/i.test(w)).join(' ');const cut=rest.search(/\s(IBAN|BIC|EREF|MREF|CRED|SVWZ)\b/i);name=(cut>0?rest.slice(0,cut):rest).replace(/\s+-\s*$/,'').trim();break}}
  return {name:name.slice(0,80),iban:/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban)?iban:''}}
function txKey(t){return [t.date,t.amount.toFixed(2),t.iban,nrm(t.name),nrm(t.purpose)].join('|')}
function unitMatches(u,hay){
  const ex=(u.keywords||'').split(',').map(s=>nrm(s).trim()).filter(Boolean);
  if(ex.length)return ex.some(k=>hay.includes(k));
  const toks=nrm(u.tenant).split(/[\s,]+/).filter(x=>x.length>=4);
  return toks.length>0&&toks.every(k=>hay.includes(k));
}
function pickUnit(cands,amount){return cands.find(u=>Math.abs((u.rent||0)+(+u.nk||0)-amount)<0.005)||cands.find(u=>Math.abs((u.rent||0)-amount)<0.005)||cands[0]||null}
function autoAssign(tx,S){
  const hay=nrm(tx.name+' '+tx.purpose);
  if(tx.amount>0){
    let c=tx.iban?S.units.filter(u=>u.iban&&normIban(u.iban)===tx.iban):[];
    if(!c.length)c=S.units.filter(u=>unitMatches(u,hay));
    const u=pickUnit(c,tx.amount);
    if(u){tx.type='rent';tx.unitId=u.id;return true}
  }else{
    const r=(S.rules||[]).find(r=>r.keyword&&hay.includes(nrm(r.keyword)));
    if(r){tx.type='expense';tx.category=r.category||'';tx.propertyId=r.propertyId||'';return true}
  }
  tx.type='open';return false;
}
function rentStatus(unit,ym,txs,today){
  if(unit.start&&ym<unit.start)return null;if(unit.end&&ym>unit.end)return null;
  const exp=(rentAt(unit,ym)||0)+(nkAt(unit,ym)||0);if(exp<=0)return {exp:0,got:0,st:'none',missing:0};
  const got=txs.filter(t=>t.type==='rent'&&t.unitId===unit.id&&(t.forMonth||monthOf(t.date))===ym).reduce((s,t)=>s+t.amount-(+t.dep||0),0);
  const due=ym+'-'+pad(Math.min(Math.max(unit.dueDay||3,1),28));
  let st;
  if(exp>0&&got>=exp-0.005)st=got>exp+0.005?'over':'paid';
  else if(got>0.005)st='partial';
  else st=today>due?'late':'pending';
  return {exp,got,st,missing:Math.max(0,exp-got)};
}

/* ---------- Zustand & Migration ---------- */
const EXP_CATS=['Lebensmittel','Wohnen & Nebenkosten','Auto & Tanken','Versicherung','Handy, Internet & Abos','Familie & Kinder','Freizeit & Restaurant','Gesundheit','Kleidung','Reisen','Steuern','Kredit & Zinsen','Firma','Reparatur & Instandhaltung','Komunalna naknada','Müllabfuhr','HRT','Klima-Service','Sonstiges'];
const INC_CATS=['Firma','Gehalt','Zinsen & Dividenden','Erstattung','Sonstige Einnahmen'];
const ACC_TYPES={bank:'Bankkonto',bar:'Bargeld',depot:'Depot',krypto:'Krypto',sonst:'Sonstiges'};
const cryptoOn=()=>!!(S&&S.settings&&S.settings.crypto===true);
const accsVis=()=>S.accounts.filter(a=>a.type!=='krypto'||cryptoOn());
const LSKEY='jozic-v3';
let S=null;
function dedupeEbid(s){const seen={},drop=new Set();const score=t=>(t.type&&t.type!=='open'?4:0)+(t.receipt?2:0)+(t.propertyId?1:0);
  (s.txs||[]).forEach(t=>{if(!t||!t.ebid)return;const o=seen[t.ebid];if(!o){seen[t.ebid]=t;return}if(score(t)>score(o)){drop.add(o.id);seen[t.ebid]=t}else drop.add(t.id)});
  if(drop.size)s.txs=s.txs.filter(t=>!drop.has(t.id));return drop.size}
function migrate(s){
  ['props','units','txs','rules','accounts','plans','fixcosts','devices','meterDevs','notes','reminders','wishes','docs','credits','repairs','trash'].forEach(k=>s[k]=s[k]||[]);
  s.trash=s.trash.filter(x=>x&&Date.now()-x.at<5*864e5);s.gone=goneMerge(s.gone,{});
  if(!(s.settings&&s.settings.balV>=2)){s.accounts.forEach(ac=>balClean(ac));s.settings=s.settings||{};s.settings.balV=2}
  if(!s.cats||!s.cats.length)s.cats=EXP_CATS.slice();
  (s.notes||[]).forEach(n=>{if(n&&!n.id)n.id=uid()});
  dedupeEbid(s);
  if(!s.icats||!s.icats.length)s.icats=INC_CATS.slice();
  if((s.v||0)<10){
    ['Werbung & Marketing (Firma)','Mobilität','Kreditkarte','Fitness & Sport','Online-Shopping'].forEach(c=>{if(!s.cats.includes(c))s.cats.push(c)});
    ['Kindergeld','Krankenkasse','Steuererstattung'].forEach(c=>{if(!s.icats.includes(c))s.icats.push(c)});
    if(s.meters){s.meterDevs=s.meterDevs.concat(s.meters.map(m=>({id:m.id,propertyId:m.propertyId,kind:'Wasser',number:'',place:m.title||'',readings:m.value?[{date:m.date,value:m.value}]:[]})));delete s.meters}
    s.accounts=s.accounts.filter(a=>a.type!=='krypto');
    s.v=10;
  }
  s.taxRate=s.taxRate||{base:0.7,rate:0.12};s.settings=s.settings||{remind:true};
  return s;
}
/* ---------- Speichern (auf dem Gerät) ---------- */
const DBN='djcapital',KV='kv',RC='receipts';
let dbP=null;
function idb(){if(!dbP)dbP=new Promise((res,rej)=>{const r=indexedDB.open(DBN,1);r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains(KV))d.createObjectStore(KV);if(!d.objectStoreNames.contains(RC))d.createObjectStore(RC)};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});return dbP}
async function idbGet(st,k){const d=await idb();return new Promise((res,rej)=>{const q=d.transaction(st).objectStore(st).get(k);q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)})}
async function idbSet(st,k,v){const d=await idb();return new Promise((res,rej)=>{const t=d.transaction(st,'readwrite');t.objectStore(st).put(v,k);t.oncomplete=()=>res();t.onerror=()=>rej(t.error)})}
async function idbAll(st){const d=await idb();return new Promise((res,rej)=>{const o={},t=d.transaction(st),c=t.objectStore(st).openCursor();c.onsuccess=()=>{const x=c.result;if(x){o[x.key]=x.value;x.continue()}else res(o)};c.onerror=()=>rej(c.error)})}
function blankState(){return {v:10,props:[],units:[],txs:[],rules:[],cats:EXP_CATS.slice(),icats:INC_CATS.slice(),accounts:[],plans:[],reserve:null,fixcosts:[],devices:[],meterDevs:[],repairs:[],taxRate:{base:0.7,rate:0.12},notes:[],reminders:[],settings:{remind:true,owner:''}}}
async function loadState(){let s=null;try{s=await idbGet(KV,'state')}catch(e){}if(!s||!s.v)s=blankState();s.settings=s.settings||{remind:true};return migrate(s)}
let saveT=null;
function setStatus(t,c){const el=document.getElementById('savest');if(el){el.textContent=t;el.className='savest '+(c||'')}}
function save(){setStatus('Nicht gespeichert','wait');clearTimeout(saveT);saveT=setTimeout(()=>{saveT=null;doSave()},60)}
async function doSave(){try{await idbSet(KV,'state',S);setStatus('Gespeichert','ok')}catch(e){setStatus('Fehler beim Speichern','bad');toast('Speichern fehlgeschlagen. Bitte unter „Mehr“ ein Backup speichern.')}}
window.addEventListener('pagehide',()=>{if(saveT){clearTimeout(saveT);doSave()}});
function dlBlob(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000)}
async function shrink(file){try{const bmp=await createImageBitmap(file);const k=Math.min(1,1400/Math.max(bmp.width,bmp.height));const c=document.createElement('canvas');c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);return c.toDataURL('image/jpeg',0.75)}catch(e){return await new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(file)})}}
async function recSrc(ref){if(!ref)return '';if(ref.startsWith('local:')){try{return await idbGet(RC,ref.slice(6))||''}catch(e){return ''}}return ''}
/* ---------- Fingerabdruck-Sperre ---------- */
const b64=a=>btoa(String.fromCharCode(...new Uint8Array(a))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'==='.slice((s.length+3)%4)),c=>c.charCodeAt(0));
async function lockAvailable(){try{return !!(window.PublicKeyCredential&&await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())}catch(e){return false}}
async function lockEnable(){const c=await navigator.credentials.create({publicKey:{challenge:crypto.getRandomValues(new Uint8Array(32)),rp:{name:'DJ Capital'},user:{id:crypto.getRandomValues(new Uint8Array(16)),name:'djcapital',displayName:'DJ Capital'},pubKeyCredParams:[{type:'public-key',alg:-7},{type:'public-key',alg:-257}],authenticatorSelection:{authenticatorAttachment:'platform',userVerification:'required',residentKey:'discouraged'},timeout:60000}});S.settings.lock=b64(c.rawId);await doSave()}
async function lockVerify(){await navigator.credentials.get({publicKey:{challenge:crypto.getRandomValues(new Uint8Array(32)),allowCredentials:[{type:'public-key',id:unb64(S.settings.lock)}],userVerification:'required',timeout:60000}})}
let locked=false,hiddenAt=0;
/* Neu laden (z. B. nach unten ziehen) innerhalb einer Minute fragt nicht erneut */
function markUnlocked(){try{localStorage.setItem('djc-unl',String(Date.now()))}catch(e){}}
function recentUnlock(){try{return Date.now()-(+localStorage.getItem('djc-unl')||0)<60000}catch(e){return false}}
setInterval(()=>{if(!locked&&!document.hidden&&S&&S.settings&&S.settings.lock)markUnlocked()},15000);
window.addEventListener('pagehide',()=>{if(!locked&&S&&S.settings&&S.settings.lock&&!document.hidden)markUnlocked()});
function showLock(){locked=true;closeModal();$('#root').innerHTML='<div class="lock"><div class="logo big" aria-hidden="true"><span>DJ</span></div><h2>DJ Capital</h2><p class="hint">Gesperrt. Entsperre mit Fingerabdruck oder Gesichtserkennung.</p><button class="primary" data-act="unlock">Entsperren</button></div>';autoUnlock()}
let unlocking=false;
function autoUnlock(){const go=()=>{if(locked&&!unlocking&&!document.hidden)unlock(true)};if(document.hasFocus())setTimeout(go,150);else window.addEventListener('focus',()=>setTimeout(go,150),{once:true})}
async function unlock(auto){if(unlocking)return;unlocking=true;try{await lockVerify();locked=false;markUnlocked();render();if(showRecoveryCode.code)showRecoveryCode(showRecoveryCode.code,showRecoveryCode.after);else runGo()}catch(e){if(!auto)toast('Entsperren abgebrochen. Bitte erneut versuchen.')}finally{unlocking=false}}
document.addEventListener('visibilitychange',()=>{if(document.hidden){hiddenAt=Date.now();if(!locked&&S&&S.settings&&S.settings.lock)markUnlocked()}else if(S&&S.settings&&S.settings.lock&&!locked&&Date.now()-hiddenAt>60000)showLock()});
/* ---------- Hilfen ---------- */
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const sel=c=>c?' selected':'';
const eur=n=>{n=n||0;return n.toLocaleString('de-DE',{style:'currency',currency:'EUR',maximumFractionDigits:Math.round(n)===n?0:2})};
const eurK=n=>Math.abs(n)>=10000?(n/1000).toLocaleString('de-DE',{maximumFractionDigits:0})+' Tsd. €':eur(Math.round(n));
const dfmt=d=>d?d.slice(8,10)+'.'+d.slice(5,7)+'.'+d.slice(0,4):'';
const propOf=id=>S.props.find(p=>p.id===id);
const unitOf=id=>S.units.find(u=>u.id===id);
const accOf=id=>S.accounts.find(a=>a.id===id);
const unitLabel=u=>{const p=propOf(u.propertyId);const s=p?p.name.split(/[\s,]+/)[0]:'';return (s&&s!==u.name?s+' ':'')+u.name};
/* Meldungen bleiben umso länger stehen, je mehr es zu lesen gibt (4,5 bis 12 Sekunden) */
function toast(t){const el=$('#toast');el.textContent=t;el.classList.toggle('warn',/^(Bitte|Das ist kein)|keine gültige|konnten? nicht|nicht geklappt|nicht erreichbar|blockiert|abgebrochen/.test(t));el.hidden=true;void el.offsetWidth;el.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>el.hidden=true,arguments[1]||Math.min(12000,Math.max(4500,2200+70*String(t).length)))}
function modal(html){const m=$('#modal');m.innerHTML='<div class="mbox" role="dialog" aria-modal="true">'+html+'</div>';m.hidden=false;const bx=m.firstElementChild;bx.tabIndex=-1;try{bx.focus({preventScroll:true})}catch(e){}modal.nofocus=false}
function closeModal(){const m=$('#modal');m.hidden=true;m.innerHTML=''}
let pendingFn=null;
function ask(msg,ok,fn){pendingFn=fn;modal('<h3>Bitte bestätigen</h3><p>'+esc(msg)+'</p><div class="mact"><button data-act="close">Abbrechen</button><button class="primary" data-act="confirmOk">'+esc(ok)+'</button></div>')}
const ui={month:monthOf(todayISO()),year:+todayISO().slice(0,4),filter:'open',q:'',limit:100,geld:'monat'};
try{const u=JSON.parse(sessionStorage.getItem('jui3')||'null');if(u)Object.assign(ui,u)}catch(e){}
function saveUi(){try{sessionStorage.setItem('jui3',JSON.stringify(ui))}catch(e){}}
const LBL={paid:'Bezahlt',late:'Überfällig',partial:'Teilweise',over:'Mehr bezahlt',pending:'Offen',none:'Keine Miete'};
const pill=st=>'<span class="pill '+st+'">'+LBL[st]+'</span>';
const ICON={
 home:'<svg viewBox="0 0 24 24"><path d="M3 12l9-8 9 8M5 10v10h14V10"/></svg>',
 geld:'<svg viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
 immo:'<svg viewBox="0 0 24 24"><path d="M4 21V5l8-3v19M12 21h8V9l-8-3"/><path d="M7 8h2M7 12h2M7 16h2M15 12h2M15 16h2"/></svg>',
 konten:'<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10h18M7 15h4"/></svg>',
 priv:'<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.6"/><path d="M4.5 20c.8-4 3.8-6 7.5-6s6.7 2 7.5 6"/></svg>',
 firma:'<svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/></svg>',
 more:'<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>',
 up:'<svg viewBox="0 0 24 24"><path d="M12 16V4M6 10l6-6 6 6M4 20h16"/></svg>',
 pay:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18v12H3zM3 10h18M7 15h4"/></svg>',
 bill:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12v20l-3-2-3 2-3-2-3 2zM9 7h6M9 11h6M9 15h4"/></svg>'};
/* ---------- Berechnungen ---------- */
const accPendL=(a,d)=>S.txs.filter(t=>t.src==='manual'&&!t.ebid&&t.accountId&&t.accountId===a.id&&t.type!=='ignore'&&t.date>=(d||''));
const accValue=a=>{const h=(a.history||[]).slice().sort((x,y)=>x.date.localeCompare(y.date)),l=h.length?h[h.length-1]:null,P=accPendL(a,l&&l.date);if(!P.length)return l;const ps=Math.round(P.reduce((s,t)=>s+t.amount,0)*100)/100;return {date:l?l.date:todayISO(),value:(l?l.value:0)+ps,pend:ps}};
const accValueAt=(a,d)=>{let v=0;(a.history||[]).forEach(h=>{if(h.date<=d)v=h.value});const f=(a.history||[]).filter(h=>h.date<=d).sort((x,y)=>x.date.localeCompare(y.date));return f.length?f[f.length-1].value:0};
const propTotal=()=>0;
const accTotal=()=>accsVis().reduce((s,a)=>s+((accValue(a)||{}).value||0),0);
/* 1.37.1: fehlt einem Konto ein früher Stand, zählt sein erster bekannter Stand statt 0 */
function accValueAtB(a,d){const H=(a.history||[]).slice().sort((x,y)=>x.date.localeCompare(y.date));if(!H.length)return 0;let v=H[0].value;H.forEach(h=>{if(h.date<=d)v=h.value});return v}
function accsNoStart(){const y0=(+todayISO().slice(0,4)-1)+'-12-31';return accsVis().filter(a=>(a.history||[]).length&&!(a.history||[]).some(h=>h.date<=y0))}
function yearStartTotal(){const d=(+todayISO().slice(0,4)-1)+'-12-31',A=accsVis();if(!A.some(a=>(a.history||[]).length))return null;return A.reduce((t,a)=>t+accValueAtB(a,d),0)+propTotal()}
function worthSeries(bf){
  const A=accsVis(),dates=[...new Set(A.flatMap(a=>(a.history||[]).map(h=>h.date)))].sort();
  return dates.map(d=>({date:d,value:A.reduce((s,a)=>s+(bf?accValueAtB(a,d):accValueAt(a,d)),0)+propTotal()}));
}
const isInc=t=>t.type==='rent'||t.type==='income';
const monthTx=ym=>S.txs.filter(t=>(t.type==='rent'?(t.forMonth||monthOf(t.date)):monthOf(t.date))===ym);
function monthSums(ym){const l=monthTx(ym);const inc=l.filter(isInc).reduce((s,t)=>s+t.amount,0);const out=-l.filter(t=>t.type==='expense').reduce((s,t)=>s+t.amount,0);return {inc,out,l}}
function byCat(list){const m={};list.forEach(t=>{const c=t.category||'Ohne Kategorie';m[c]=(m[c]||0)+Math.abs(t.amount)});return Object.entries(m).sort((a,b)=>b[1]-a[1])}
/* ---------- Erinnerungen ---------- */
const daysTo=d=>Math.round((Date.parse(d)-Date.parse(todayISO()))/864e5);
function remindItems(){
  const T=todayISO(),out=[];
  S.units.forEach(u=>{
    if(u.rpo==='open'){const d0=(u.start||monthOf(T))+'-01',dl=new Date(Date.parse(d0)+8*864e5).toISOString().slice(0,10);out.push({date:dl,t:'Mietvertrag melden '+unitLabel(u),s:'Über ePorezna → Zahtjevi → RPO, Vertrag als Anhang. Frist 8 Tage ab Mietbeginn. Tippe auf „Erledigt“, sobald er gemeldet ist.',lvl:daysTo(dl)<0?'late':'partial',done:'rpo:'+u.id})}
    const ce=curEnd(u),nk=noticeBy(u);
    if(u.end&&daysTo(ce)<=60&&daysTo(ce)>=-30)out.push({date:ce,t:'Auszug '+unitLabel(u),s:'Übergabe, Zählerstände ablesen, Schlüssel, Kaution prüfen',lvl:'partial',act:'immo'});
    if(ce&&nk){const k=nk;const d=daysTo(k);
      if(d<=120&&ce>=T)out.push({date:k,t:'Kündigungsfrist '+unitLabel(u),s:d<0?'Frist vorbei, Vertrag läuft bis '+dfmt(ce):'Spätestens bis '+dfmt(k)+' kündigen, sonst verlängert sich der Vertrag',lvl:d<0?'late':d<=30?'partial':'pending'})}
    if(ce&&!u.end&&!(+u.renew)&&daysTo(ce)<=120&&ce>=T)out.push({date:ce,t:'Vertragsende '+unitLabel(u),s:'Läuft am '+dfmt(ce)+' aus',lvl:'partial'});
    [monthOf(T),addMonth(monthOf(T),-1)].forEach(m=>{const s=rentStatus(u,m,S.txs,T);if(s&&(s.st==='late'||s.st==='partial'))out.push({date:m+'-'+pad(u.dueDay||5),t:'Miete '+unitLabel(u)+' '+monthLabel(m),s:s.st==='late'?'Noch nicht eingegangen ('+eur(s.exp)+')':'Es fehlen '+eur(s.missing),lvl:'late',act:'immo'})});
    if(u.cl&&u.cl.kind){const L=CL[u.cl.kind],n=L.filter(x=>u.cl.done&&u.cl.done[x[0]]).length;if(n<L.length)out.push({date:u.cl.started||T,t:(u.cl.kind==='auszug'?'Auszug ':'Einzug ')+unitLabel(u),s:n+' von '+L.length+' Aufgaben erledigt',lvl:'pending',act:'cl:'+u.id})}
  });
  const cy=+T.slice(0,4);
  (S.plans||[]).filter(p=>p.status==='In Arbeit').forEach(p=>out.push({date:todayISO(),t:p.title,s:'In Arbeit, noch nicht abgeschlossen'+((propOf(p.propertyId)||{}).name?' · '+propOf(p.propertyId).name:''),lvl:'pending',act:'plan:'+p.id}));
  (S.plans||[]).filter(p=>p.status!=='Erledigt'&&p.status!=='In Arbeit'&&p.year&&p.year<=cy).forEach(p=>out.push({date:p.year+'-12-31',t:p.title,s:(p.year<cy?'Überfällig, geplant für ':'Geplant für ')+p.year+((propOf(p.propertyId)||{}).name?' · '+propOf(p.propertyId).name:''),lvl:p.year<cy?'late':'pending',act:'plan:'+p.id}));
  (S.reminders||[]).forEach(r=>{const d=daysTo(r.date);if(d<=(r.lead||30))out.push({date:r.date,t:r.title,s:(d<0?'Fällig seit '+dfmt(r.date):d===0?'Heute fällig':'Fällig am '+dfmt(r.date))+(r.time?' um '+r.time:'')+(r.alert==='loud'?' · 🔔':r.alert==='quiet'?' · 🔕':'')+((propOf(r.propertyId)||{}).name?' · '+propOf(r.propertyId).name:'')+(r.repeat&&r.repeat!=='none'?' · wiederholt sich '+(r.repeat==='yearly'?'jährlich':'monatlich'):''),lvl:d<0?'late':d<=7?'partial':'pending',rid:r.id})});
  (S.bills||[]).filter(b=>b.status==='open'&&b.due).forEach(b=>{const d=daysTo(b.due);if(d<=14)out.push({date:b.due,t:tr('Rechnung')+' '+(b.payee||''),s:(d<0?'Fällig seit '+dfmt(b.due):d===0?'Heute fällig':'Fällig am '+dfmt(b.due))+(b.amount!=null?' · '+eur(b.amount):''),lvl:d<0?'late':d<=3?'partial':'pending',act:'bill:'+b.id,app:1})});
  return out.sort((a,b)=>a.date.localeCompare(b.date));
}
function remAllDlg(){const L=remindItems();if(!L.length)return;modal('<div class="mhead"><div><h3>Demnächst</h3></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div><div class="rems">'+L.map(remRow).join('')+'</div>')}
const LVL={late:'Dringend',partial:'Bald',pending:'Geplant'};
const remRow=x=>'<div class="rem '+x.lvl+'"><span class="it"><strong>'+esc(x.t)+'</strong><small>'+esc(x.s)+'</small></span>'+(x.rid?'<button class="small" data-act="remDone" data-id="'+x.rid+'">Erledigt</button>':x.done?'<button class="small primary" data-act="remSys" data-v="'+esc(x.done)+'">Erledigt</button>':x.act?'<button class="small" data-act="remGo" data-v="'+esc(x.act)+'">Öffnen</button>':'')+'</div>';
function remindCard(){if(S.settings&&S.settings.remind===false)return '';const L=remindItems();if(!L.length)return '';
  return '<section class="card accent ay"><div class="h2row"><h3><span class="hic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0"/></svg></span>Demnächst</h3>'+(L.length>3?'<button class="small" data-act="remAll">Alle ('+L.length+')</button>':'')+'</div><div class="rems">'+L.slice(0,3).map(remRow).join('')+'</div></section>'}
/* ---------- Monatsvergleich ---------- */
function unusual(ym){
  const cur=byCat(monthTx(ym).filter(t=>t.type==='expense')),prev={};
  [1,2,3].forEach(i=>monthTx(addMonth(ym,-i)).filter(t=>t.type==='expense').forEach(t=>{const c=t.category||'Ohne Kategorie';prev[c]=(prev[c]||0)+Math.abs(t.amount)/3}));
  const has=[1,2,3].some(i=>monthTx(addMonth(ym,-i)).some(t=>t.type==='expense'&&t.src!=='excel'));if(!has)return [];
  return cur.map(([c,v])=>({c,v,p:prev[c]||0,d:v-(prev[c]||0)})).filter(x=>x.d>=50&&(x.p===0||x.d/x.p>=0.3)&&!/reparatur/i.test(x.c)).sort((a,b)=>b.d-a.d).slice(0,3);
}
function unusualCard(ym){const L=unusual(ym);if(!L.length)return '';
  return '<section class="card"><h3>Auffällig in '+esc(MONTHS[+ym.slice(5)-1])+'</h3><div class="rems">'+L.map(x=>'<button class="rem partial btnrow" data-act="catList" data-p="m:'+ym+'" data-c="'+esc(x.c)+'"><span class="it"><strong>'+esc(x.c)+'</strong><small>'+(x.p?eur(Math.round(x.d))+' mehr als im Schnitt der letzten 3 Monate ('+eur(Math.round(x.p))+')':'Neu diesen Monat')+'</small></span><span class="num neg">'+eur(Math.round(x.v))+' ›</span></button>').join('')+'</div></section>'}
/* ---------- Mieterwechsel ---------- */
const CL={
 auszug:[['kuend','Kündigung erhalten und schriftlich bestätigt'],['termin','Übergabetermin mit dem Mieter vereinbart'],['zaehler','Zählerstände Wasser und Strom am Auszugstag abgelesen und in der App eingetragen'],['pruef','Wohnung geprüft, Schäden mit Fotos dokumentiert'],['schluessel','Schlüssel zurück, Smart-Lock-Codes geändert'],['kaution','Kaution abgerechnet und zurückgezahlt'],['eporezna','Raskid ugovora in ePorezna gemeldet (Zahtjevi → RPO → Prilog)'],['versorger','HEP und Vodovod umgemeldet'],['app','Mietende in der App eingetragen']],
 einzug:[['vertrag','Mietvertrag unterschrieben (ggf. beim Notar beglaubigt)'],['kaution','Kaution erhalten'],['miete','Erste Miete erhalten'],['protokoll','Übergabeprotokoll mit Fotos gemacht'],['zaehler','Zählerstände am Einzugstag abgelesen und eingetragen'],['schluessel','Schlüssel und Smart-Lock-Code übergeben'],['eporezna','Vertrag in ePorezna gemeldet (Zahtjevi → RPO → Ugovor o najmu)'],['versorger','HEP und Vodovod umgemeldet'],['app','Mieter, Miete, IBAN und Vertragsende in der App eingetragen']]};
function clDlg(id,kind){const u=unitOf(id);if(!u)return;kind=kind||(u.cl&&u.cl.kind)||'auszug';const st=(u.cl&&u.cl.kind===kind)?u.cl:{kind,done:{}};const L=CL[kind],n=L.filter(x=>st.done[x[0]]).length;
  modal('<div class="mhead"><div><h3>Mieterwechsel '+esc(unitLabel(u))+'</h3><small>'+n+' von '+L.length+' erledigt</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div><div class="seg"><button data-act="clKind" data-id="'+id+'" data-v="auszug"'+(kind==='auszug'?' class="on"':'')+'>Auszug</button><button data-act="clKind" data-id="'+id+'" data-v="einzug"'+(kind==='einzug'?' class="on"':'')+'>Einzug</button></div><div class="meter"><i style="width:'+(n/L.length*100)+'%"></i></div><div class="cl">'+L.map(([k,t])=>'<label class="chk clrow'+(st.done[k]?' done':'')+'"><input type="checkbox" data-cl="'+k+'" data-id="'+id+'" data-k="'+kind+'"'+(st.done[k]?' checked':'')+'><span>'+esc(t)+(st.done[k]?'<small> · '+dfmt(st.done[k])+'</small>':'')+'</span></label>').join('')+'</div><div class="mact"><button data-act="clReset" data-id="'+id+'">Liste zurücksetzen</button><button class="primary" data-act="close">Fertig</button></div>')}
/* ---------- Belege ---------- */
let samP=null,assP=null,dlP=null;
const cap=(n)=>Promise.resolve(n==='downloads'?{save:async r=>{dlBlob(new Blob([r.data],{type:/\.html$/.test(r.filename)?'text/html':'application/octet-stream'}),r.filename);return {status:'saved'}}}:null);
const getSample=()=>samP||(samP=cap('sample'));const getAssets=()=>assP||(assP=cap('assets'));const getDl=()=>dlP||(dlP=cap('downloads'));
const receiptBtn=()=>'<button class="receipt" data-act="pickReceipt"><svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg><span><strong>Beleg fotografieren</strong><small>Foto speichern und Ausgabe eintragen</small></span></button>';
let rec=null;
async function handleReceipt(file){
  rec={file,url:URL.createObjectURL(file),data:{},assetId:'',status:'Wird gelesen …'};recDlg();
  const [assets,sample]=await Promise.all([getAssets(),getSample()]);
  {const rid=uid();rec.assetId='local:'+rid;shrink(file).then(u=>idbSet(RC,rid,u)).catch(()=>{})}
  if(!sample){rec.status='Foto ist gespeichert. Bitte Betrag und Datum eintragen.';recDlg();return}
  try{
    const prompt='Das Bild ist ein Kassenbon, eine Rechnung oder ein Beleg. Lies ihn aus und antworte nur mit JSON: {"date":"YYYY-MM-DD oder leer","amount":Gesamtbetrag als Zahl in EUR (Brutto, positiv),"vendor":"Händler oder Firma","description":"was gekauft wurde, kurz auf Deutsch, max. 60 Zeichen","category":"eine aus der Liste"}. Kategorien: '+S.cats.join(' | ')+'. Wenn etwas nicht lesbar ist, lass das Feld leer. Heute ist '+todayISO()+'.';
    const d=await sample.json(prompt,{images:[file],modelTier:'quick'});
    rec.data=d||{};rec.status=d&&d.amount?'Erkannt. Bitte prüfen und zuordnen.':'Nicht alles erkannt. Bitte ergänzen.';
  }catch(e){rec.status=e&&e.code==='not_granted'?'Automatisches Lesen wurde nicht erlaubt. Bitte Betrag und Datum eintragen.':'Der Beleg konnte nicht gelesen werden. Bitte Betrag und Datum eintragen.'}
  if(rec)recDlg();
}
/* Wofür ist die Ausgabe? '' privat, 'firma' oder die Immobilie */
const forOpts=cur=>'<option value="">Privat</option>'+(firmaOn()||cur==='firma'?'<option value="firma"'+sel(cur==='firma')+'>Firma</option>':'')+S.props.filter(p=>immoOn()||p.id===cur).map(p=>'<option value="'+p.id+'"'+sel(p.id===cur)+'>Immobilie: '+esc(p.name)+'</option>').join('');
const catFirma=()=>{if(!S.cats.includes('Firma'))S.cats.push('Firma')};
const isFirmaAcc=id=>!!id&&accArea(accOf(id))==='firma';
/* bei „Firma“ gleich die Kategorie Firma vorwählen und die Einheit ausblenden */
document.addEventListener('change',e=>{const t=e.target;if(t.id!=='f-bprop'&&t.id!=='f-eprop'||!t.closest('[data-for]'))return;const F=t.value==='firma',c=$(t.id==='f-bprop'?'#f-bcat':'#f-ecat'),u=$('#f-bunit');
  if(u){if(F)u.value='';u.closest('label').hidden=F}if($('#f-bfil'))$('#f-bfil').hidden=!F;
  if(c){if(F&&c.value!=='Firma'){c.dataset.old=c.value;c.value='Firma'}else if(!F&&c.value==='Firma'&&c.dataset.old!=null)c.value=c.dataset.old}});
function recMatches(){const a=parseDE(String(rec.data.amount||$('#f-bamt')&&$('#f-bamt').value||''));const d=rec.data.date||todayISO();if(isNaN(a)||!a)return [];
  return S.txs.filter(t=>t.amount<0&&Math.abs(Math.abs(t.amount)-Math.abs(a))<0.01&&Math.abs(daysTo(t.date)-daysTo(d))<=14&&!t.receipt).slice(0,3)}
function recDlg(){if(!rec)return;const d=rec.data||{};const cats=S.cats.slice();if(d.category&&!cats.includes(d.category))cats.unshift(d.category);if(firmaOn()&&!cats.includes('Firma'))cats.push('Firma');
  const m=recMatches();
  modal('<div class="mhead"><div><h3>Beleg</h3><small>'+esc(rec.status)+'</small></div><button class="ic" data-act="recCancel" aria-label="Schließen">×</button></div><img class="recimg" src="'+rec.url+'" alt="Foto des Belegs">'
  +(m.length?'<div class="tips"><div class="tip done"><b>Passende Buchung gefunden</b><span>'+m.map(t=>esc(dfmt(t.date)+' · '+(t.name||'')+' · '+eur(t.amount))).join('<br>')+'</span><button data-act="recAttach" data-id="'+m[0].id+'">Beleg an diese Buchung hängen</button></div></div><p class="hint">Oder als neue Ausgabe speichern:</p>':'')
  +'<div class="grid2"><label>Datum<input id="f-bdate" type="date" value="'+esc(d.date||todayISO())+'"></label><label>Betrag (€)<input id="f-bamt" inputmode="decimal" value="'+esc(d.amount?String(d.amount).replace('.',','):'')+'"></label><label>Händler<input id="f-bven" value="'+esc(d.vendor||'')+'"></label><label>Kategorie<select id="f-bcat">'+cats.map(c=>'<option'+sel(c===d.category)+'>'+esc(c)+'</option>').join('')+'</select></label><label data-for>Wofür<select id="f-bprop">'+forOpts('')+'</select></label><label>Einheit (optional)<select id="f-bunit"><option value="">–</option>'+S.units.map(u=>'<option value="'+u.id+'">'+esc(unitLabel(u))+'</option>').join('')+'</select></label></div><label>Beschreibung<input id="f-bdesc" value="'+esc(d.description||'')+'"></label>'+(filNew()?'<p class="hint" id="f-bfil" hidden>Der Beleg kommt als PDF in Google Drive, in den Monat vom Datum oben.</p>':'')+'<div class="mact"><button data-act="recCancel">Abbrechen</button><button class="primary" data-act="recSave">Als Ausgabe speichern</button></div>')}
function receiptView(id){const t=S.txs.find(x=>x.id===id);if(!t||!t.receipt)return;modal('<div class="mhead"><div><h3>Beleg</h3><small>'+esc(dfmt(t.date)+' · '+(t.name||'')+' · '+eur(t.amount))+'</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div><img class="recimg" id="recv" alt="Beleg">');recSrc(t.receipt).then(u=>{const i=$('#recv');if(i){if(u)i.src=u;else i.replaceWith(Object.assign(document.createElement('p'),{className:'hint',textContent:'Dieses Foto wurde in der alten Version gespeichert und ist hier nicht verfügbar.'}))}})}
const recChip=t=>t.receipt?' <button class="small link clip" data-act="receiptView" data-id="'+t.id+'" aria-label="Beleg ansehen"><svg viewBox="0 0 24 24"><path d="M8 12l6-6a3 3 0 0 1 4 4l-8 8a5 5 0 0 1-7-7l7-7"/></svg></button>':'';
/* ---------- Jahresbericht ---------- */
function reportHtml(y){y=String(y);
  const inY=t=>(t.type==='rent'?(t.forMonth||t.date):t.date).startsWith(y),L=S.txs.filter(inY);
  const e=s=>esc(s),E=n=>eur(Math.round(n*100)/100);
  let h='<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><title>Jahresbericht '+y+'</title><style>body{font-family:Arial,Helvetica,sans-serif;color:#111;max-width:820px;margin:30px auto;padding:0 20px;font-size:13px}h1{font-size:24px;margin:0 0 4px}h2{font-size:17px;margin:28px 0 8px;border-bottom:2px solid #ff5b2e;padding-bottom:4px}h3{font-size:14px;margin:16px 0 6px}table{border-collapse:collapse;width:100%;margin:4px 0 10px}td,th{padding:5px 8px;border-bottom:1px solid #ddd;text-align:left;vertical-align:top}td.r,th.r{text-align:right;white-space:nowrap}tr.sum td{font-weight:bold;border-top:2px solid #111}.muted{color:#666}@media print{h2{break-after:avoid}}</style></head><body><h1>Jahresbericht '+y+'</h1><div class="muted">'+e((S.settings&&S.settings.owner)||'')+' · erstellt am '+dfmt(todayISO())+' mit DJ Capital</div>';
  const tr=S.taxRate||{base:.7,rate:.12};let totInc=0,totOut=0;
  const IO=immoOn();if(IO)h+='<h2>Immobilien</h2>';
  (IO?S.props:[]).forEach(p=>{const units=S.units.filter(u=>u.propertyId===p.id);const rent=L.filter(t=>t.type==='rent'&&(unitOf(t.unitId)||{}).propertyId===p.id);const ex=L.filter(t=>t.type==='expense'&&t.propertyId===p.id);
    const ri=rent.reduce((s,t)=>s+t.amount,0),eo=-ex.reduce((s,t)=>s+t.amount,0);totInc+=ri;totOut+=eo;
    h+='<h3>'+e(p.name)+'</h3><table><tr><th>Einheit</th><th>Mieter</th><th class="r">Monate bezahlt</th><th class="r">Mieteinnahmen</th></tr>'+units.map(u=>{const r=rent.filter(t=>t.unitId===u.id);const ms=new Set(r.map(t=>t.forMonth||monthOf(t.date))).size;return r.length?'<tr><td>'+e(u.name)+'</td><td>'+e(u.tenant||'')+'</td><td class="r">'+ms+'</td><td class="r">'+E(r.reduce((s,t)=>s+t.amount,0))+'</td></tr>':''}).join('')+'<tr class="sum"><td colspan="3">Summe Mieten</td><td class="r">'+E(ri)+'</td></tr></table>';
    if(ex.length)h+='<table><tr><th>Datum</th><th>Ausgabe</th><th>Kategorie</th><th class="r">Betrag</th></tr>'+ex.sort((a,b)=>a.date.localeCompare(b.date)).map(t=>'<tr><td>'+dfmt(t.date)+'</td><td>'+e(t.purpose||t.name)+(t.receipt?' (Beleg in der App)':'')+'</td><td>'+e(t.category||'')+'</td><td class="r">'+E(-t.amount)+'</td></tr>').join('')+'<tr class="sum"><td colspan="3">Summe Ausgaben</td><td class="r">'+E(eo)+'</td></tr></table>';
    const tax=rent.reduce((s,t)=>s+taxable(t),0)*tr.base*tr.rate;h+='<table><tr><td>Ergebnis vor Steuer</td><td class="r"><b>'+E(ri-eo)+'</b></td></tr><tr><td class="muted">Steuer geschätzt ('+Math.round(tr.rate*100)+' % auf '+Math.round(tr.base*100)+' % der Miete)</td><td class="r muted">'+E(tax)+'</td></tr></table>'});
  if(IO)h+='<table><tr class="sum"><td>Immobilien gesamt: Einnahmen '+E(totInc)+' · Ausgaben '+E(totOut)+'</td><td class="r">'+E(totInc-totOut)+'</td></tr></table>';
  const inc=L.filter(t=>t.type==='income'),pex=L.filter(t=>t.type==='expense'&&(!IO||!propOf(t.propertyId)));
  const grp=(l)=>{const m={};l.forEach(t=>{const c=t.category||'Ohne Kategorie';m[c]=(m[c]||0)+Math.abs(t.amount)});return Object.entries(m).sort((a,b)=>b[1]-a[1])};
  h+='<h2>Weitere Einnahmen</h2><table>'+grp(inc).map(([c,v])=>'<tr><td>'+e(c)+'</td><td class="r">'+E(v)+'</td></tr>').join('')+'<tr class="sum"><td>Summe</td><td class="r">'+E(inc.reduce((s,t)=>s+t.amount,0))+'</td></tr></table>';
  h+='<h2>'+(IO?'Private Ausgaben nach Kategorie':'Ausgaben nach Kategorie')+'</h2><table>'+grp(pex).map(([c,v])=>'<tr><td>'+e(c)+'</td><td class="r">'+E(v)+'</td></tr>').join('')+'<tr class="sum"><td>Summe</td><td class="r">'+E(-pex.reduce((s,t)=>s+t.amount,0))+'</td></tr></table>';
  const lo=loans().filter(o=>o.l.some(inY));if(lo.length)h+='<h2>Verliehenes Geld</h2><table>'+lo.map(o=>'<tr><td>'+e(o.p)+'</td><td class="r">'+(Math.abs(o.open)<0.01?'zurückgezahlt':'offen '+E(o.open))+'</td></tr>').join('')+'</table>';
  h+='<h2>Kontostände</h2><table>'+S.accounts.map(a=>{const v=(a.history||[]).filter(x=>x.date<=y+'-12-31').sort((p,q)=>p.date.localeCompare(q.date)).pop();return '<tr><td>'+e(a.name)+'</td><td class="muted">'+(v?'Stand '+dfmt(v.date):'')+'</td><td class="r">'+(v?E(v.value):'–')+'</td></tr>'}).join('')+'</table>';
  if(IO)h+='<p class="muted">Die Steuerwerte sind eine Schätzung aus der App und ersetzen keine Steuerberatung.</p></body></html>';
  return h;
}
async function saveReport(){const y=+$('#f-ry').value;const dl=await getDl();const html=trHtml(reportHtml(y));
  if(!dl){modal('<h3>Jahresbericht '+y+'</h3><p class="hint">Speichern ist hier nicht möglich. Kopiere den Bericht und speichere ihn als .html-Datei.</p><textarea class="big" readonly>'+esc(html)+'</textarea><div class="mact"><button data-act="close">Schließen</button></div>');return}
  try{await dl.save({filename:tr('Jahresbericht').replace(/ /g,'_')+'_'+y+'.html',data:html});closeModal();toast('Jahresbericht gespeichert. Öffnen, dann „Drucken → Als PDF speichern“.')}catch(e){if(e&&e.code!=='declined')toast('Speichern hat nicht geklappt.')}}
/* ---------- Automatische Erkennung ---------- */
const DICT=[
 [/meta platforms|facebook|instagram|google ads|linkedin ads/,'Werbung & Marketing (Firma)'],
 [/rewe|edeka|aldi|lidl|penny|netto|kaufland|tegut|alnatura|spar |konzum|plodine|tommy|studenac/,'Lebensmittel'],
 [/aral|shell|esso|tankstelle|jet tank|total energies|ina d\.d|petrol|tank & rast/,'Auto & Tanken'],
 [/verkehrsverbund|rmv|deutsche bahn|db vertrieb|flixbus|uber|bolt|miles mobility|share now/,'Mobilität'],
 [/vodafone|telekom|o2 |telefonica|1&1|congstar|netflix|spotify|disney|amazon prime|apple\.com|icloud|youtube|a1 hrvatska|hrvatski telekom/,'Handy, Internet & Abos'],
 [/fitseveneleven|fit711|mcfit|fitness|gym|urban sports/,'Fitness & Sport'],
 [/booking\.com|airbnb|ryanair|lufthansa|eurowings|croatia airlines|hotel/,'Reisen'],
 [/temu|amazon|zalando|ebay|otto |shein|aliexpress/,'Online-Shopping'],
 [/kartenabrechnung|kreditkarte|hanseatic/,'Kreditkarte'],
 [/allianz|huk|axa|ergo|generali|versicherung|osiguranje/,'Versicherung'],
 [/apotheke|ljekarna|arzt|zahnarzt/,'Gesundheit'],
 [/restaurant|lieferando|wolt|mcdonald|burger king|cafe|bistro/,'Freizeit & Restaurant'],
 [/finanzamt|porezna/,'Steuern'],
 [/\bmiete\b|hausverwaltung|treuverwaltung|nebenkosten|stadtwerke|mainova|strom|gas /,'Wohnen & Nebenkosten']
];
const IDICT=[[/familienkasse|kindergeld/,'Kindergeld'],[/finanzamt.*erstatt|steuererstatt/,'Steuererstattung'],[/aok|krankenkasse|tk |barmer|dak /,'Krankenkasse']];
function dictAssign(tx,hay){
  const D=tx.amount<0?DICT:IDICT,C=tx.amount<0?S.cats:S.icats;
  for(const [re,c] of D){if(re.test(hay)){if(!C.includes(c))C.push(c);tx.type=tx.amount<0?'expense':'income';tx.category=c;return true}}
  return false;
}
/* ---------- Darlehen ---------- */
function loans(){const m={};S.txs.filter(t=>t.type==='loan').forEach(t=>{const p=t.person||t.name||'Unbekannt',k=nrm(p);(m[k]=m[k]||{p,l:[],open:0}).l.push(t);m[k].open-=t.amount});return Object.values(m)}
/* ---------- Ampel & Empfehlungen ---------- */
function last3(){const cm=monthOf(todayISO()),ms=[1,2,3].map(i=>addMonth(cm,-i));const l=S.txs.filter(t=>ms.includes(t.type==='rent'?(t.forMonth||monthOf(t.date)):monthOf(t.date)));
  const inc=l.filter(isInc).reduce((s,t)=>s+t.amount,0)/3,out=-l.filter(t=>t.type==='expense').reduce((s,t)=>s+t.amount,0)/3;return {l,inc,out,ms}}
function ampel(){const b=wishBase(),a={inc:b.inc,out:b.out};if(!b.has||(!a.inc&&!a.out))return {c:'grey',t:'Noch zu wenig Daten',d:'Lade Kontoauszüge der letzten Monate hoch, dann zeigt die Ampel deinen Stand.',a};
  if(!a.inc)return {c:'grey',t:'Keine regelmäßige Einnahme erkannt',d:'Tippe auf „Berechnung ansehen“ und wähle, welche Einnahmen jeden Monat kommen.',a};
  const r=a.inc?(a.inc-a.out)/a.inc:-1;
  if(r>=0.4)return {c:'green',t:'Läuft gut',d:'Du gibst im Schnitt '+Math.round((1-r)*100)+' % deiner Einnahmen aus. Es bleiben etwa '+eur(Math.round(a.inc-a.out))+' im Monat übrig.',a};
  if(r>=0)return {c:'yellow',t:'Knapp',d:'Es bleiben nur etwa '+eur(Math.round(a.inc-a.out))+' im Monat übrig ('+Math.round(r*100)+' % der Einnahmen). Grün gibt es ab 40 %.',a};
  return {c:'red',t:'Achtung',d:'Du gibst im Schnitt '+eur(Math.round(a.out-a.inc))+' mehr aus, als reinkommt.',a};
}
function ampelCard(){const x=ampel();
  return '<section class="card ampel '+x.c+'"><div class="alight" aria-hidden="true"><i class="r"></i><i class="y"></i><i class="g"></i></div><div class="atext"><div class="hl">Dein Stand · üblicher Monat</div><strong>'+x.t+'</strong><p>'+esc(x.d)+' <button class="lnk" data-act="wishRate" data-from="amp">Berechnung ansehen</button></p><div class="form"><button data-act="wishPlan">Wo kann ich sparen?</button><button data-act="tipsCash">Was tun mit dem Geld?</button></div></div></section>';
}
const mkey=t=>nrm(t.name||'').replace(/^paypal: /,'').replace(/[^a-z ]/g,' ').trim().split(/\s+/).slice(0,2).join(' ');
function saveTips(){
  const x=ampel(),a=last3(),ex=a.l.filter(t=>t.type==='expense'&&!propOf(t.propertyId)),g={};
  ex.forEach(t=>{const k=mkey(t);if(!k)return;(g[k]=g[k]||{name:(t.name||'').replace(/^PayPal: /,''),cat:t.category,l:[]}).l.push(t)});
  const tips=[];
  Object.values(g).forEach(o=>{const sum=-o.l.reduce((s,t)=>s+t.amount,0),months=new Set(o.l.map(t=>monthOf(t.date))).size,avg=sum/3;
    if(o.l.length>=5&&sum/o.l.length<30)tips.push({v:avg,h:o.name+': '+o.l.length+' kleine Zahlungen',d:'Zusammen etwa '+eur(Math.round(avg))+' im Monat. Viele kleine Beträge fallen kaum auf. Prüfe, ob sich das lohnt'+(/werbung/i.test(o.cat||'')?' und ob die Werbung Kunden bringt.':'.')});
    else if(months>=2&&o.l.length<=months+1&&/abo|handy|fitness|internet/i.test(o.cat||''))tips.push({v:avg,h:o.name+': regelmäßige Zahlung',d:'Etwa '+eur(Math.round(avg))+' im Monat. Brauchst du das noch, oder gibt es einen günstigeren Tarif?'})});
  const cats=byCat(ex).slice(0,3);const tot=-ex.reduce((s,t)=>s+t.amount,0)||1;
  cats.forEach(([c,v])=>{if(v/tot>0.25&&!/wohnen|steuer|versicherung|kreditkarte/i.test(c))tips.push({v:v/3,h:c+' ist dein größter Posten',d:Math.round(v/tot*100)+' % deiner privaten Ausgaben, etwa '+eur(Math.round(v/3))+' im Monat. Hier lohnt sich ein genauer Blick.'})});
  const kk=ex.filter(t=>t.category==='Kreditkarte');if(kk.length)tips.push({v:-kk.reduce((s,t)=>s+t.amount,0)/3,h:'Kreditkarte',d:'Die Kreditkartenabrechnung zeigt nicht, wofür das Geld ausgegeben wurde. Schau in die Abrechnung, dort stecken oft Abos und Spontankäufe.'});
  tips.sort((p,q)=>q.v-p.v);
  const head=x.c==='green'&&!tips.length?'<p class="okline">Dein Cashflow ist gerade gut. Es gibt keine auffälligen Posten.</p>':x.c==='green'?'<p class="hint">Dein Cashflow ist gut. Das hier sind trotzdem die Posten, bei denen sich Sparen am ehesten lohnt:</p>':'<p class="hint">Diese Posten bringen am meisten, wenn du sie reduzierst:</p>';
  modal('<div class="mhead"><div><h3>Wo kann ich sparen?</h3><small>Private Ausgaben der letzten 3 Monate</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div>'+head+(tips.length?'<div class="tips">'+tips.slice(0,6).map(t=>'<div class="tip"><b>'+esc(t.h)+'</b><span>'+esc(t.d)+'</span></div>').join('')+'</div>':'')+'<p class="hint">Die Hinweise rechnet die App aus deinen Buchungen. Ob eine Ausgabe sinnvoll ist, weißt nur du.</p>');
}
function cashTips(){
  const a=last3(),cash=accTotal(),outM=Math.max(a.out,1),buf=outM*6,free=cash-buf;
  const r=S.reserve||{},cy=+todayISO().slice(0,4);
  const due=(S.plans||[]).filter(p=>p.status!=='Erledigt'&&p.year&&p.year<=cy+1);const dueSum=due.reduce((s,p)=>s+(+p.est||0),0);
  const lent=loans().reduce((s,o)=>s+Math.max(0,o.open),0);
  const items=[];
  items.push({h:'1. Notgroschen',ok:cash>=buf,d:'Empfohlen sind 3 bis 6 Monatsausgaben auf dem Tagesgeld- oder Girokonto. Bei dir sind das etwa '+eur(Math.round(buf))+'. Du hast '+eur(Math.round(cash))+'.'});
  if(r.target)items.push({h:'2. Rücklage für die Häuser',ok:false,d:'Ziel '+eur(r.target)+' als 10-Jahres-Puffer, geplant mit '+eur(r.yearly)+' im Jahr ab '+r.startYear+'. Ein Teil des freien Geldes kann die Rücklage schneller auffüllen.'});
  if(due.length)items.push({h:'3. Fällige Modernisierungen',ok:false,d:zahl(due.length,'Maßnahme','Maßnahmen')+' bis '+(cy+1)+' für etwa '+eur(dueSum)+': '+due.map(p=>p.title).join(', ')+'. Was den Mietwert erhöht oder Reparaturen vermeidet, zuerst.'});
  if(lent>0)items.push({h:'Verliehenes Geld',ok:false,d:eur(lent)+' sind noch nicht zurückgezahlt.'});
  items.push({h:'Danach: anlegen',ok:null,d:'Übliche Möglichkeiten für Geld, das du länger nicht brauchst: Tagesgeld oder Festgeld (sicher, wenig Zinsen), breit gestreute ETFs (langfristig, schwankt), Sondertilgung eines Kredits (sicherer „Zins“ in Höhe des Kreditzinses). Was zu dir passt, hängt von deinen Zielen und deinem Risiko ab.'});
  modal('<div class="mhead"><div><h3>Was tun mit dem Geld?</h3><small>'+(free>0?'Etwa '+eur(Math.round(free))+' über dem Notgroschen':'Der Notgroschen ist noch nicht voll')+'</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div><div class="tips">'+items.map(i=>'<div class="tip'+(i.ok===true?' done':'')+'"><b>'+(i.ok===true?'✓ ':'')+esc(i.h)+'</b><span>'+esc(i.d)+'</span></div>').join('')+'</div><p class="hint">Das ist eine Reihenfolge, wie sie in Ratgebern üblich ist, keine Anlageberatung. Für größere Beträge lohnt sich ein unabhängiger Honorarberater.</p>');
}
/* ---------- Wunschliste & Sparplan ---------- */
const SAVE_FIX=/wohnen|steuer|versicherung|kredit|gesundheit|firma|komunalna|müll|hrt|familie|reparatur|klima/i;
function saveRule(c,mode,l){const ag=mode==='a',n=l.length,sum=-l.reduce((s,t)=>s+t.amount,0),avg=sum/3;
  if(/kreditkarte/i.test(c))return null;
  if(/restaurant|freizeit/i.test(c)){if(!ag)return {cut:avg*0.3,how:'Etwa ein Drittel weniger: seltener essen gehen, öfter zu Hause kochen.'};
    const one=Math.min(avg,sum/Math.max(n,1));return {cut:Math.max(0,avg-one),how:'Zu Hause kochen. Höchstens 1-mal im Monat ins Restaurant (etwa '+eur(Math.round(one))+').'}}
  if(/abo|handy|internet/i.test(c))return ag?{cut:avg*0.5,how:'Alle Abos kündigen oder pausieren, die du nicht täglich brauchst. Handy- und Internettarif auf den günstigsten umstellen.'}:{cut:avg*0.15,how:'Abos durchgehen: Was du seit einem Monat nicht benutzt hast, kündigen.'};
  if(/kleidung|shopping/i.test(c))return ag?{cut:avg*0.9,how:'Kaufstopp, bis der Wunsch erfüllt ist. Nur ersetzen, was kaputt ist.'}:{cut:avg*0.3,how:'Nur gezielt kaufen, keine Spontankäufe. 24 Stunden warten, bevor du bestellst.'};
  if(/reise/i.test(c))return ag?{cut:avg*0.8,how:'Urlaub verschieben oder günstig bei Familie verbringen.'}:{cut:avg*0.25,how:'Früher buchen, Nebensaison, kürzere Reisen.'};
  if(/lebensmittel/i.test(c))return ag?{cut:avg*0.15,how:'Wochenplan und Einkaufszettel, Eigenmarken, nichts wegwerfen. Mehr als 15 % ist hier kaum drin, weil du öfter zu Hause kochst.'}:{cut:avg*0.05,how:'Einkaufszettel schreiben und Angebote nutzen.'};
  if(/auto|tanken/i.test(c))return ag?{cut:avg*0.2,how:'Kurze Wege zu Fuß oder mit dem Rad, Fahrten zusammenlegen.'}:{cut:avg*0.05,how:'Günstig tanken (abends), Reifendruck prüfen.'};
  return ag?{cut:avg*0.5,how:'Auf das Nötigste beschränken, bis der Wunsch erfüllt ist.'}:{cut:avg*0.15,how:'Jede Ausgabe kurz prüfen: brauche ich das wirklich?'}}
function wishBase(){const cm=monthOf(todayISO()),ms=[1,2,3,4,5,6].map(i=>addMonth(cm,-i));const mOf=t=>t.type==='rent'?(t.forMonth||monthOf(t.date)):monthOf(t.date);
  const all=S.txs.filter(t=>ms.includes(mOf(t))&&(isInc(t)||t.type==='expense')&&!isOwnTransfer(t));
  const have=ms.filter(m=>all.some(t=>mOf(t)===m)),nM=have.length;
  const med=v=>{if(!v.length)return 0;const s=v.slice().sort((x,y)=>x-y),h=s.length>>1;return s.length%2?s[h]:(s[h-1]+s[h])/2};
  const nm=t=>{const n=payerKey(String(t.name||'').replace(/^PayPal: /i,''));return n&&n!=='von hand'&&n!=='–'&&n!=='-'?n:''};
  const srcKey=t=>t.type==='rent'?'r:'+(t.unitId||''):'i:'+(nm(t)?'n:'+nm(t):t.iban?'b:'+t.iban:(learnKey(t)||'c:'+nrm(t.category||'')));
  const g={};all.filter(isInc).forEach(t=>{const k=srcKey(t);const o=g[k]=g[k]||{k,name:t.type==='rent'?('Miete '+((unitOf(t.unitId)&&unitLabel(unitOf(t.unitId)))||'')):(t.name||t.category||'Einnahme'),cat:t.type==='rent'?'Miete':(t.category||''),pm:{},l:[]};if(!t.xr)o.pm[mOf(t)]=(o.pm[mOf(t)]||0)+t.amount;o.l.push(t)});
  const ov=S.wishInc||{};const accFirst={};S.txs.forEach(t=>{const k=t.accountId||'';const m=monthOf(t.date);if(!accFirst[k]||m<accFirst[k])accFirst[k]=m});
  const src=Object.values(g).map(o=>{const n=Object.keys(o.pm).length;o.xn=o.l.filter(t=>t.xr).length;let amt=med(Object.values(o.pm));
    const first=o.l.reduce((s,t)=>{const f=t.type==='rent'?ms[5]:(accFirst[t.accountId||'']||ms[5]);return f<s?f:s},'9999-99');const el=Math.max(1,ms.filter(m=>m>=first&&have.includes(m)).length),need=Math.max(2,Math.ceil(el*2/3));o.el=el;if(n<el)amt=!n?0:Object.values(o.pm).reduce((s,v)=>s+v,0)/el;const auto=n>=(o.cat==='Firma'?2:need);const on=n>0&&(ov[o.k]!=null?!!ov[o.k]:auto);return Object.assign(o,{n,amt,auto,on})}).sort((p,q)=>(q.on-p.on)||q.amt-p.amt);
  const inc=src.filter(s=>s.on).reduce((s,o)=>s+o.amt,0);
  const out=med(have.map(m=>-all.filter(t=>t.type==='expense'&&mOf(t)===m).reduce((s,t)=>s+t.amount,0)));
  const auto=inc-out,man=S.settings&&S.settings.saveRate,manual=man!=null&&man!=='';
  return {src,nM,inc,out,auto,manual,rate:manual?+man:auto,has:nM>0}}
function wishRateDlg(){const b=wishBase();const row=s=>'<div class="erow"><span><button class="lnk" data-act="wishSrc" data-k="'+esc(s.k)+'">'+esc(s.name)+' ›</button><small>'+(s.cat?esc(s.cat)+' · ':'')+s.l.length+(s.l.length===1?' Buchung':' Buchungen')+(s.xn?', '+s.xn+' davon '+(s.xn===1?'zählt':'zählen')+' nicht':'')+' · in '+s.n+' von '+s.el+(s.el===1?' Monat':' Monaten')+'</small></span><span class="form" style="margin:0;flex-direction:column;align-items:flex-end;gap:6px;flex:none"><span class="num '+(s.on?'pos':'')+'">'+eur(Math.round(s.amt))+'</span><button class="small" data-act="wishInc" data-k="'+esc(s.k)+'" data-v="'+(s.on?0:1)+'">'+(s.on?'Rausnehmen':'Mitzählen')+'</button></span></div>';
  const reg=b.src.filter(s=>s.on),one=b.src.filter(s=>!s.on);
  modal('<div class="mhead"><div><h3>Was bleibt im Monat übrig?</h3><small>Regelmäßige Einnahmen minus übliche Ausgaben</small></div><button class="ic" data-act="'+(ui.wrFrom==='amp'?'close':'wishPlan')+'" aria-label="'+(ui.wrFrom==='amp'?'Schließen':'Zurück')+'">×</button></div>'
    +'<h3 class="gt lh">Regelmäßige Einnahmen · '+eur(Math.round(b.inc))+' im Monat</h3>'+(reg.length?'<div class="elist kvs">'+reg.map(row).join('')+'</div>':'<p class="hint">Die App hat noch keine regelmäßige Einnahme erkannt. Tippe unten bei deinem Gehalt auf „Mitzählen“.</p>')
    +(one.length?'<h3 class="gt lh">Einmalig oder unregelmäßig · zählt nicht mit</h3><div class="elist kvs">'+one.map(row).join('')+'</div>':'')
    +'<p class="hint">Als regelmäßig gilt, was in den meisten Monaten vom selben Absender kam, zum Beispiel Gehalt oder Miete. Gezählt werden nur Monate, für die das Konto schon Daten hat. Gerechnet wird mit dem üblichen Monatsbetrag. Tippe auf einen Namen, um die einzelnen Buchungen zu sehen. Mit dem Knopf rechts änderst du, was zählt.</p>'
    +'<div class="erow"><span><b>Übliche Ausgaben</b><small>mittlerer Monat der letzten sechs Monate</small></span><span class="num neg">−'+eur(Math.round(b.out))+'</span></div>'
    +'<div class="erow"><span><b>Bleibt im Monat</b></span><span class="num">'+eur(Math.round(b.auto))+'</span></div>'
    +'<label>Oder eigener Betrag pro Monat (€)<input id="f-wr" inputmode="decimal" value="'+(b.manual?String(b.rate).replace('.',','):'')+'" placeholder="leer = automatisch"></label>'
    +'<div class="mact"><button data-act="'+(ui.wrFrom==='amp'?'close':'wishPlan')+'">'+(ui.wrFrom==='amp'?'Schließen':'Zurück')+'</button><button class="primary" data-act="wishRateSave">Speichern</button></div>');if(document.activeElement&&document.activeElement.id==='f-wr')document.activeElement.blur();const mb=$('#modal .mbox');if(mb)mb.scrollTop=0;$('#modal').scrollTop=0}
function wishSrcDlg(k,keep){const b=wishBase(),s=b.src.find(x=>x.k===k);if(!s){wishRateDlg();return}const mOf=t=>t.type==='rent'?(t.forMonth||monthOf(t.date)):monthOf(t.date);
  const old=keep&&$('#modal .mbox')?$('#modal .mbox').scrollTop:0,old2=keep?$('#modal').scrollTop:0;
  const months=[...new Set(s.l.map(mOf))].sort().reverse();const sum=l=>Math.round(l.reduce((x,t)=>x+t.amount,0)*100)/100;
  modal('<div class="mhead"><div><h3>'+esc(s.name)+'</h3><small>'+s.l.length+(s.l.length===1?' Buchung':' Buchungen')+(s.xn?', '+s.xn+' davon '+(s.xn===1?'zählt':'zählen')+' nicht':'')+' · in '+s.n+' von '+s.el+(s.el===1?' Monat':' Monaten')+' · üblich '+eur(Math.round(s.amt))+' im Monat</small></div><button class="ic" data-act="wishRate" aria-label="Zurück">×</button></div>'
    +'<p class="hint">'+(s.on?'Zählt als regelmäßige Einnahme mit.':s.n?'Zählt nicht mit.':'Keine Buchung ist ausgewählt.')+(s.n&&s.auto!==s.on?' Von dir so eingestellt.':'')+(s.n&&s.n<s.el?' In '+(s.el-s.n)+(s.el-s.n===1?' Monat':' Monaten')+' kam nichts, deshalb ist „üblich“ der Durchschnitt über alle '+s.el+' Monate.':'')+'</p>'
    +'<div class="form">'+(s.n?'<button class="primary" data-act="wishInc" data-k="'+esc(s.k)+'" data-v="'+(s.on?0:1)+'" data-back="src">'+(s.on?'Alle rausnehmen':'Mitzählen')+'</button>':'')+'<button data-act="wishRate">Zurück</button></div>'
    +'<p class="hint">Mit dem Haken wählst du bei jeder Buchung, ob sie zum regelmäßigen Einkommen gehört. Einmalige Rechnungen nimmst du so heraus.</p>'
    +months.map(m=>{const L=s.l.filter(t=>mOf(t)===m).sort((x,y)=>y.date.localeCompare(x.date)),c=L.filter(t=>!t.xr);return '<h3 class="gt lh">'+esc(monthLabel(m))+' · '+eur(sum(c))+(c.length<L.length?' von '+eur(sum(L)):'')+'</h3><div class="elist kvs">'+L.map(t=>'<label class="erow xrow'+(t.xr?' off':'')+'"><input type="checkbox" data-xr="'+t.id+'" data-k="'+esc(s.k)+'"'+(t.xr?'':' checked')+' aria-label="Zählt mit"><span><b>'+esc(t.name||t.category||'–')+'</b><small>'+dfmt(t.date)+(accOf(t.accountId)?' · '+esc(accOf(t.accountId).name):'')+(t.category?' · '+esc(t.category):'')+(t.purpose?'<br>'+esc(t.purpose):'')+'</small></span><span class="num '+(t.xr?'':'pos')+'">'+eur(t.amount)+'</span></label>').join('')+'</div>'}).join(''));
  if(keep){const mb=$('#modal .mbox');if(mb)mb.scrollTop=old;$('#modal').scrollTop=old2}}
function wishCalc(mode){const a=last3(),keep=S.wishKeep||[];const ex=a.l.filter(t=>t.type==='expense'&&!propOf(t.propertyId)),g={};
  ex.forEach(t=>{const c=t.category||'Ohne Kategorie';(g[c]=g[c]||[]).push(t)});
  const rows=[];Object.entries(g).forEach(([c,l])=>{const avg=-l.reduce((s,t)=>s+t.amount,0)/3;if(avg<5)return;const fix=SAVE_FIX.test(c),kept=keep.includes(c);
    const r=fix?null:saveRule(c,mode,l);rows.push({c,avg,fix,kept,cut:r&&!kept?Math.round(r.cut):0,how:r?r.how:'',unknown:/kreditkarte/i.test(c)})});
  rows.sort((p,q)=>q.cut-p.cut||q.avg-p.avg);
  const wb=wishBase(),base=wb.rate,extra=rows.reduce((s,r)=>s+r.cut,0);return {a,rows,base,extra,wb,has:wb.has||wb.manual}}
/* 1.56.0: Welches Geld zählt für welchen Wunsch? w.acc = gewählte Konten, fehlt es: alle. w.how='man' = Betrag von Hand (w.saved).
   Jeder Euro zählt nur einmal: zuerst Wünsche mit eigener Kontenwahl, dann die mit allen Konten, jeweils in der Reihenfolge der Liste */
const wishAcc=w=>Array.isArray(w.acc)?w.acc:null,wishMan=w=>w.how==='man',wishOpen=()=>(S.wishes||[]).filter(w=>!w.done);
function wishPool(L,X){const left={},out=new Map();X=X||accFree();X.A.forEach(a=>{left[a.id]=X.free(a.id)});const man=w=>wishMan(w)||!X.A.length,sum=(ids,f)=>ids.reduce((s,id)=>s+f(id),0);
  const run=w=>{const ids=(wishAcc(w)||Object.keys(left)).filter(id=>id in left),all=sum(ids,X.free),now=sum(ids,id=>left[id]),got=Math.max(0,Math.min(+w.price||0,now)),pos=sum(ids,id=>Math.max(0,left[id]));
    out.set(w,{got,all,used:Math.max(0,all-now),ca:ids.some(id=>X.why[id].has('firma')),ids});if(got>0&&pos>0)ids.forEach(id=>{left[id]-=got*Math.max(0,left[id])/pos})};
  L.filter(w=>!man(w)&&wishAcc(w)).forEach(run);L.filter(w=>!man(w)&&!wishAcc(w)).forEach(run);L.filter(man).forEach(w=>out.set(w,{got:Math.max(0,Math.min(+w.price||0,+w.saved||0)),man:1,ids:[]}));return out}
function wishEta(rate,L,P){L=L||wishOpen();P=P||wishPool(L);let left=0;const cm=monthOf(todayISO());return L.map(w=>{const g=P.get(w),miss=Math.max(0,(+w.price||0)-g.got),o={w,g,got:g.got,miss};if(miss<0.5)return Object.assign(o,{m:0});left+=miss;
  if(rate<=0)return Object.assign(o,{m:null});const m=Math.max(1,Math.ceil(left/rate));return Object.assign(o,{m,ym:addMonth(cm,m)})})}
const etaIn=m=>{const y=Math.floor(m/12),r=m%12;return m<24?m+(m===1?' Monat':' Monaten'):y+' Jahren'+(r?' und '+r+(r===1?' Monat':' Monaten'):'')};
const etaText=e=>e.m==null?'so nicht erreichbar':e.m<=0?'schon möglich':monthLabel(e.ym)+' (in '+etaIn(e.m)+')';
const wishEur=(v,ca)=>ca&&Math.abs(v)>=100?'ca.\u00a0'+eur(near(v)):eur(Math.round(v)),wishPct=e=>Math.max(0,Math.min(100,Math.floor(e.got/(+e.w.price||1)*100)));
const wishHave=e=>e.miss<0.5?'Das Geld ist da':wishEur(e.got,e.g.ca)+(e.g.man?' gespart':' verfügbar')+', es fehlen '+wishEur(e.miss,e.g.ca);
const wishFrom=e=>{if(e.g.man)return 'Von Hand eingetragen';if(!wishAcc(e.w))return 'Alle Konten';const N=e.g.ids.map(id=>(accOf(id)||{}).name).filter(Boolean);return N.length?N.slice(0,3).join(', ')+(N.length>3?' +'+(N.length-3):''):'Kein Konto gewählt'};
function wishCard(){const W=wishOpen(),mode=(S.settings&&S.settings.saveMode)||'n';const x=wishCalc(mode),P=wishPool(W),E0=wishEta(x.base,W,P),E=wishEta(x.base+x.extra,W,P);
  const when=(a,b)=>a.m===0?'schon möglich':!x.has?'Noch zu wenig Daten':a.m==null&&b.m!=null?'Mit Sparplan: '+etaText(b):etaText(a);
  return '<section class="card wish accent av"><div class="h2row"><h3><span class="hic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-2-4-6-4-6-1.5S9 7 12 7c3 0 6-1 6-1.5S14 3 12 7"/></svg></span>Wunschliste</h3><button class="small" data-act="wishAdd">+ Wunsch</button></div>'
    +(W.length?'<div class="elist">'+E0.map((e,i)=>'<button class="erow btnrow" data-act="wishPlan"><span><b>'+esc(e.w.title)+'</b><small>'+esc(when(e,E[i]))+'</small>'+(e.miss<0.5?'':'<small>'+esc(wishHave(e))+'</small>')+'<span class="wbar"><i style="width:'+wishPct(e)+'%"></i></span></span><span class="num">'+eur(+e.w.price||0)+'</span></button>').join('')+'</div>'
      +'<button class="primary" data-act="wishPlan">Sparplan ansehen · '+(mode==='a'?'aggressiv':'normal')+'</button>'
      :'<p class="hint">Was möchtest du dir kaufen? Trag es ein, dann rechnet die App aus, wann du es dir leisten kannst und wo du dafür sparen kannst.</p>')+'</section>'}
/* „300k“ und „1,5 Mio“ gehen auch */
function wishNum(v){const m=/^\s*([\d.,]+)\s*(k|tsd\.?|mio\.?)\s*€?\s*$/i.exec(v||'');if(!m)return parseDE(v);const n=parseDE(m[1].replace(/\.(?=\d{1,2}$)/,','));return n*(/^m/i.test(m[2])?1e6:1e3)}
function wishDlg(id){const w=id?(S.wishes||[]).find(x=>x.id===id):{title:'',price:'',saved:''};if(!w)return;const n=v=>v===''||v==null||v===0?'':String(v).replace('.',','),X=accFree(),man=wishMan(w)||!X.A.length,on=wishAcc(w);
  const why=a=>{const f=X.why[a.id].has('firma'),k=X.why[a.id].has('immo');return X.cut[a.id]>0.5?'Stand '+eur(Math.round(X.bal[a.id]))+', davon '+(f?'ca. '+eur(near(X.cut[a.id])):eur(Math.round(X.cut[a.id])))+' für '+(f&&k?'Steuern und Kautionen':k?'Kautionen':'Steuern'):''},ca=X.A.some(a=>X.why[a.id].has('firma'));
  const row=(k,c,t,sm,v)=>'<label class="mgr"><input type="checkbox" data-wa="'+k+'"'+(c?' checked':'')+'><span class="it"><strong>'+t+'</strong>'+(sm?'<small>'+sm+'</small>':'')+'</span><b class="num">'+v+'</b></label>';
  modal('<h3>'+(id?'Wunsch bearbeiten':'Neuer Wunsch')+'</h3><label>Was möchtest du kaufen?<input id="f-wt" value="'+esc(w.title)+'" placeholder="z. B. Neues Auto"></label><label>Preis (€)<input id="f-wp" inputmode="decimal" value="'+n(w.price)+'" placeholder="z. B. 15000"></label>'
    +(X.A.length?'<fieldset class="wfs wacc" id="f-wab"'+(man?' hidden':'')+'><legend>Welche Konten zählen dafür?</legend>'+row('*',!on,'Alle Konten zusammen','',wishEur(X.A.reduce((s,a)=>s+X.free(a.id),0),ca))
      +X.A.map(a=>row(a.id,!on||on.includes(a.id),esc(a.name),why(a),wishEur(X.free(a.id),X.why[a.id].has('firma')))).join('')+'</fieldset>':'')
    +'<label id="f-wmb"'+(man?'':' hidden')+'>Schon gespart (€)<input id="f-ws" inputmode="decimal" value="'+n(w.saved)+'" placeholder="optional"></label>'
    +'<section class="wsum" id="wishsum" data-id="'+(id||'')+'" aria-live="polite"></section>'
    +(X.A.length?'<button class="lnk" data-act="wishHow">'+(man?'Lieber die Konten zählen lassen':'Lieber selbst einen Betrag eintragen')+'</button>':'')
    +'<div class="mact">'+(id?'<button class="danger" data-act="wishDel" data-id="'+id+'">Löschen</button>':'')+'<button data-act="close">Abbrechen</button><button class="primary" data-act="wishSave" data-id="'+(id||'')+'">Speichern</button></div>');
  winTop().hold=1;wishSum(true)}
/* was gerade im Formular steht */
function wishForm(){const C=[...document.querySelectorAll('#modal [data-wa]')],man=!$('#f-wmb').hidden,all=C.find(c=>c.dataset.wa==='*'),sv=$('#f-ws').value.trim();
  return {title:$('#f-wt').value.trim(),price:wishNum($('#f-wp').value),saved:sv===''?0:wishNum(sv),how:man?'man':'',acc:man||!all||all.checked?null:C.filter(c=>c.dataset.wa!=='*'&&c.checked).map(c=>c.dataset.wa)}}
/* Ergebnis unter dem Formular, rechnet bei jeder Änderung mit */
function wishSum(fresh){const el=$('#wishsum');if(!el)return;/* nicht #wsum: so heißt schon die Vorschau in „Wer zahlt?“ */if(fresh||!wishSum.x)wishSum.x=wishCalc((S.settings&&S.settings.saveMode)||'n');
  const x=wishSum.x,F=wishForm(),old=(S.wishes||[]).find(w=>w.id===el.dataset.id),T=Object.assign({},old||{},F,{price:F.price>0?F.price:0}),L=old?wishOpen().map(w=>w===old?T:w):wishOpen().concat(T);if(!L.includes(T))L.push(T);
  const P=wishPool(L),g=P.get(T),kv=(a,b,c)=>'<span class="kv"><span>'+a+'</span><b class="num'+(c||'')+'">'+b+'</b></span>',none=F.acc&&!F.acc.length;let h='';
  if(none){el.innerHTML='<p class="hint">Bitte mindestens ein Konto wählen.</p>';return}
  if(!g.man){h+=kv('Verfügbar',wishEur(g.all,g.ca));if(g.used>0.5)h+=kv('Schon für andere Wünsche eingeplant','− '+wishEur(g.used,g.ca))+'<p class="hint">Soll dieser Wunsch zuerst dran sein, zieh ihn im Sparplan nach oben.</p>'}
  if(!(F.price>0))h+='<p class="hint">Trag den Preis ein, dann siehst du, wann es so weit ist.</p>';
  else{const a=wishEta(x.base,L,P).find(e=>e.w===T),b=wishEta(x.base+x.extra,L,P).find(e=>e.w===T),line=(t,e)=>'<span class="wl"><small>'+t+'</small><b>'+esc(etaText(e))+'</b></span>';
    h+=kv('Es fehlen noch',a.miss<0.5?eur(0):wishEur(a.miss,g.ca))+'<span class="wbar big"><i style="width:'+wishPct(a)+'%"></i></span>';
    if(a.m===0)h+='<span class="wl"><b class="pos">Das Geld ist da</b></span>';
    else if(!x.has)h+='<p class="hint">Noch zu wenig Daten. Sobald Umsätze aus drei Monaten da sind, rechnet die App den Plan aus.</p>';
    else h+=line('So wie jetzt',a)+(b.m!=null&&(a.m==null||b.m<a.m)?line('Mit Sparplan',b):'')+'<small class="wr">Im Monat bleiben etwa <span class="num">'+eur(Math.round(x.base))+'</span> übrig. <button class="lnk" data-act="wishRate" data-from="amp">Berechnung ansehen ›</button></small>'}
  el.innerHTML=h}
document.addEventListener('input',e=>{if(e.target&&/^f-w[ps]$/.test(e.target.id||''))wishSum()});
document.addEventListener('change',e=>{const t=e.target;if(!t.dataset||!t.dataset.wa)return;const C=[...document.querySelectorAll('#modal [data-wa]')],all=C.find(c=>c.dataset.wa==='*'),O=C.filter(c=>c!==all);
  if(t===all)O.forEach(c=>{c.checked=all.checked});else all.checked=O.every(c=>c.checked);wishSum()});
document.addEventListener('click',e=>{const b=e.target.closest('[data-act="wishHow"]');if(!b)return;const man=!$('#f-wmb').hidden;$('#f-wmb').hidden=man;$('#f-wab').hidden=!man;b.textContent=tr(man?'Lieber selbst einen Betrag eintragen':'Lieber die Konten zählen lassen');wishSum()});
/* ---------- Icons Modernisierung ---------- */
const PICON=[
 [/glasfaser|internet|wlan/,'<path d="M5 12a10 10 0 0 1 14 0M8 15a6 6 0 0 1 8 0"/><circle cx="12" cy="18" r="1.3"/><path d="M2 9a14 14 0 0 1 20 0"/>'],
 [/sprechanlage|klingel|intercom/,'<rect x="7" y="3" width="10" height="18" rx="2"/><circle cx="12" cy="8" r="2"/><path d="M10 13h4M10 16h4"/>'],
 [/rollo|jalousie/,'<rect x="4" y="3" width="16" height="4" rx="1"/><path d="M6 7v10h12V7M6 10h12M6 13h12M12 17v3"/>'],
 [/sonne|segel|beschattung/,'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'],
 [/lüftung|lueftung|ventil/,'<circle cx="12" cy="12" r="2"/><path d="M12 10c0-4 2-6 4-5s0 5-4 5M14 12c4 0 6 2 5 4s-5 0-5-4M12 14c0 4-2 6-4 5s0-5 4-5M10 12c-4 0-6-2-5-4s5 0 5 4"/>'],
 [/dusche|bad|wc/,'<path d="M5 21V8a4 4 0 0 1 8 0"/><path d="M10 11h6M11 14v1M13 15v1M15 14v1M12 17v1M14 18v1"/>'],
 [/boiler|bojler|heizung|warmwasser/,'<rect x="7" y="3" width="10" height="18" rx="3"/><path d="M10 15c0-2 2-2 2-4 0 2 2 2 2 4a2 2 0 0 1-4 0z"/>'],
 [/dach|krov/,'<path d="M3 12l9-7 9 7"/><path d="M6 10v10h12V10"/>'],
 [/fenster|prozor/,'<rect x="5" y="4" width="14" height="16" rx="1"/><path d="M12 4v16M5 12h14"/>'],
 [/klima/,'<path d="M12 3v18M4 7.5l16 9M20 7.5l-16 9"/>'],
 [/maler|farbe|streichen/,'<rect x="4" y="3" width="13" height="6" rx="1"/><path d="M17 6h3v5h-8v3M11 14h2v7h-2z"/>'],
 [/solar|photovoltaik/,'<path d="M3 18l3-10h12l3 10z"/><path d="M4.5 13h15M9 8l-1 10M15 8l1 10"/>']];
const DEF_ICON='<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.4 2.4-2.6-.4-.4-2.6z"/>';
const planIcon=t=>{const n=nrm(t);const f=PICON.find(([re])=>re.test(n));return '<span class="picon" aria-hidden="true"><svg viewBox="0 0 24 24">'+(f?f[1]:DEF_ICON)+'</svg></span>'};
/* ---------- Zähler ---------- */
const MKIND={Wasser:'blue',Strom:'yellow',Gas:'red',Heizung:'red'};
function metersBlock(){
  const L=S.meterDevs||[];
  return '<details class="obj"><summary><span class="it"><strong>Zähler</strong><small>'+L.length+' Zähler für Wasser, Strom und Gas</small></span><span class="chev">›</span></summary><div class="elist">'+L.map(m=>{const r=(m.readings||[]).slice().sort((a,b)=>b.date.localeCompare(a.date))[0];
    return '<button class="erow mrow" data-act="meter" data-id="'+m.id+'"><span><b><i class="mk '+(MKIND[m.kind]||'')+'"></i>'+esc(m.kind)+' · '+esc(m.place||'')+'</b><small>'+esc((propOf(m.propertyId)||{}).name||'')+(m.number?' · Nr. '+esc(m.number):' · Zählernummer fehlt')+(r?' · zuletzt '+dfmt(r.date):'')+'</small></span><span class="num">'+(r?esc(r.value):'–')+' ›</span></button>'}).join('')+'</div><div class="form pad"><button data-act="addMeterDev">+ Zähler</button></div></details>';
}
function meterDlg(id){const m=(S.meterDevs||[]).find(x=>x.id===id);if(!m)return;const R=(m.readings||[]).slice().sort((a,b)=>b.date.localeCompare(a.date));
  modal('<div class="mhead"><div><h3>'+esc(m.kind)+' · '+esc(m.place||'')+'</h3><small>'+esc((propOf(m.propertyId)||{}).name||'')+(m.account?' · Šifra potrošača '+esc(m.account):'')+(m.kind==='Wasser'&&m.code?' · Mjerno mjesto '+esc(m.code):'')+(m.omm?' · OMM '+esc(m.omm):'')+(m.number?' · Zähler-Nr. '+esc(m.number):'')+(m.kind!=='Wasser'&&m.code?' · Šifra '+esc(m.code):'')+(m.note?'<br>'+esc(m.note):'')+'</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div><div class="kv"><span>Letzter Stand</span><b class="num">'+(R[0]?esc(R[0].value)+' <small class="muted">am '+dfmt(R[0].date)+'</small>':'noch keiner')+'</b></div><div class="grid2"><label>Neuer Stand<input id="f-rv" inputmode="decimal"></label><label>Datum<input id="f-rd" type="date" value="'+todayISO()+'"></label></div><button class="primary" data-act="addReading" data-id="'+m.id+'">Stand speichern</button>'
  +(R.length?'<div class="kvs">'+R.map((r,i)=>'<div class="kv"><span>'+dfmt(r.date)+'</span><b class="num">'+esc(r.value)+(i<R.length-1&&!isNaN(parseDE(r.value,true))&&!isNaN(parseDE(R[i+1].value,true))?' <small class="muted">(+'+(parseDE(r.value,true)-parseDE(R[i+1].value,true)).toLocaleString('de-DE')+')</small>':'')+' <button class="small link" data-act="delReading" data-id="'+m.id+'" data-d="'+r.date+'" aria-label="Löschen">×</button></b></div>').join('')+'</div>':'')
  +'<div class="mact"><button class="danger" data-act="delMeterDev" data-id="'+m.id+'">Zähler löschen</button><button data-act="editMeterDev" data-id="'+m.id+'">Bearbeiten</button></div>')}
function meterDevDlg(id){if(!id&&!S.props.length){toast('Lege zuerst ein Objekt an.');return}const m=id?(S.meterDevs||[]).find(x=>x.id===id):{propertyId:S.props[0]&&S.props[0].id,kind:'Wasser',number:'',place:''};
  modal('<h3>'+(id?'Zähler bearbeiten':'Neuer Zähler')+'</h3><div class="grid2"><label>Objekt<select id="f-zp">'+S.props.map(p=>'<option value="'+p.id+'"'+sel(p.id===m.propertyId)+'>'+esc(p.name)+'</option>').join('')+'</select></label><label>Art<select id="f-zk">'+Object.keys(MKIND).map(k=>'<option'+sel(k===m.kind)+'>'+k+'</option>').join('')+'</select></label><label>Zählernummer<input id="f-zn" value="'+esc(m.number)+'"></label><label>Wo / welche Einheit<input id="f-zo" value="'+esc(m.place)+'" placeholder="z. B. 1. Kat, Keller"></label><label>OMM (Messstelle, Strom)<input id="f-zomm" value="'+esc(m.omm||'')+'"></label><label>Vertragskonto / Šifra potrošača<input id="f-zacc" value="'+esc(m.account||'')+'"></label><label>Code / Mjerno mjesto<input id="f-zcode" value="'+esc(m.code||'')+'"></label><label>Notiz<input id="f-znote" value="'+esc(m.note||'')+'"></label></div>'+(id?'':'<div class="grid2"><label>Erster Stand (optional)<input id="f-zv" inputmode="decimal"></label><label>Datum<input id="f-zd" type="date" value="'+todayISO()+'"></label></div>')+'<div class="mact"><button data-act="close">Abbrechen</button><button class="primary" data-act="saveMeterDev" data-id="'+(id||'')+'">Speichern</button></div>')}
/* Eigene Umbuchung: Gegenkonto ist eines der eigenen Konten, oder Gegenseite heißt wie der Inhaber (Mehr → Profil) */
function isOwnTransfer(tx){if(tx.iban&&S.accounts.some(a=>a.iban&&normIban(a.iban)===tx.iban))return true;
  const on=nrm((S.settings&&S.settings.owner)||'').trim();if(on.length<5||!tx.name)return false;const nn=nrm(tx.name);
  const parts=on.split(/\s+/);return parts.length>1&&parts.every(p=>nn.includes(p))}
/* Einmalig: früher wurden Überweisungen an einen festen Namen als Umbuchung versteckt. Jetzt nur noch eigene Konten. */
function mig11(){if(S.mig11)return;let n=0;S.txs.forEach(t=>{if(t.type!=='ignore')return;const hay=nrm((t.name||'')+' '+(t.purpose||''));if(/vlastiti ra|umbuchung|uebertrag eigenes/.test(hay))return;
  const g=cpFromText(t.purpose||'');const ib=t.iban||g.iban;if(!ib||S.accounts.some(a=>a.iban&&normIban(a.iban)===ib))return;if(!t.iban)t.iban=ib;if(!t.name&&g.name)t.name=g.name;t.type='open';autoAssign2(t);n++});S.mig11=1;if(n)save()}
/* Gelernte Zuordnungen: Empfänger (oder Händler aus dem Zweck) → Kategorie */
const L_STOP=/^(pos|kartica|karticom|visa|mastercard|maestro|kupnja|kupovina|placanje|plaćanje|zahlung|kartenzahlung|lastschrift|sepa|paypal|debit|kreditkarte|girocard|ec|nr|br|ref|www|http|https|the|und|von)$/;
const L_CHAIN=/^(ina|konzum|lidl|kaufland|plodine|spar|interspar|tifon|petrol|crodux|dm|muller|mueller|müller|rewe|aldi|edeka|penny|netto|rossmann|ikea|tommy|studenac|bauhaus|pevex|hofer|billa|shell|aral|omv|mcdonalds|amazon)$/;
function learnKey(tx){const sg=tx.amount<0?'-':'+';const n=payeeKey(String(tx.name||'').replace(/^PayPal: /i,''));if(n&&n!=='–'&&n!=='-')return sg+'n:'+n;
  const tok=nrm(tx.purpose||'').split(/\s+/).map(w=>w.replace(/^[^a-z0-9čćžšđäöüß]+|[^a-z0-9čćžšđäöüß.]+$/g,'')).map(w=>w.replace(/-[a-z]?\d+$/,'')).filter(w=>w&&!/^\d+$/.test(w)&&!L_STOP.test(w));
  if(!tok.length)return '';return sg+'p:'+(L_CHAIN.test(tok[0])?tok[0]:tok.slice(0,2).join(' '))}
function learnLabel(k){return k.slice(3)+(k[1]==='p'?' (im Zweck)':'')}
function learnApply(tx,v){tx.unitId='';tx.forMonth='';tx.category='';tx.propertyId='';tx.creditId='';
  if(v.t==='rent'){if(!unitOf(v.u))return false;tx.type='rent';tx.unitId=v.u;tx.forMonth=monthOf(tx.date)}
  else if(v.t==='expense'){tx.type='expense';tx.category=v.c||'';tx.propertyId=v.p&&propOf(v.p)?v.p:'';if(v.k&&creditOf(v.k))tx.creditId=v.k}
  else if(v.t==='income'){tx.type='income';tx.category=v.c||''}
  else if(v.t==='ignore')tx.type='ignore';else return false;return true}
function learnFrom(tx){const k=learnKey(tx);if(!k)return 0;S.learn=S.learn||{};
  if(tx.type==='open'){delete S.learn[k];return 0}
  if(!['rent','expense','income','ignore'].includes(tx.type))return 0;
  const v={t:tx.type};if(tx.type==='rent')v.u=tx.unitId;else if(tx.type!=='ignore'){v.c=tx.category||'';if(tx.propertyId)v.p=tx.propertyId;if(tx.creditId)v.k=tx.creditId}
  S.learn[k]=v;let n=0;S.txs.forEach(o=>{if(o!==tx&&o.type==='open'&&learnKey(o)===k&&learnApply(o,v)){n++;if(o.type==='rent')dedupeExcel(o)}});return n}
function learnSection(){const E=Object.entries(S.learn||{});const what=v=>v.t==='rent'?'Miete '+((unitOf(v.u)&&unitLabel(unitOf(v.u)))||''):v.t==='ignore'?'Umbuchung / ignorieren':(v.c||'')+(v.p&&propOf(v.p)?' · '+propOf(v.p).name:'');
  return '<section class="group"><h3>Gelernte Zuordnungen</h3><p class="hint">Ordnest du einen Umsatz zu, merkt sich die App den Empfänger. Alle offenen und alle neuen Umsätze von ihm werden genauso einsortiert.</p>'
    +(E.length?'<div class="list">'+E.sort((p,q)=>p[0].slice(3).localeCompare(q[0].slice(3))).map(([k,v])=>'<div class="item static"><span class="it"><strong>'+esc(learnLabel(k))+'</strong><small>'+esc(what(v))+'</small></span><button class="ic" data-act="delLearn" data-k="'+esc(k)+'" aria-label="Zuordnung vergessen">×</button></div>').join('')+'</div>':'<p class="hint">Noch nichts gelernt.</p>')+'</section>'}
function autoAssign2(tx){
  const hay=nrm(tx.name+' '+tx.purpose);
  if(/vlastiti ra|umbuchung|uebertrag eigenes/.test(hay)||isOwnTransfer(tx)){tx.type='ignore';return true}
  if(tx.amount>0&&DEP_RE.test(hay)&&!RENT_RE.test(hay)){let c=tx.iban?S.units.filter(u=>u.iban&&normIban(u.iban)===tx.iban):[];if(!c.length)c=S.units.filter(u=>unitMatches(u,hay));if(c.length){depMark(tx,c[0]);return true}}
  {const lv=S.learn&&S.learn[learnKey(tx)];if(lv&&learnApply(tx,lv))return true}
  if(tx.amount<0){const hay=nrm((tx.name||'')+' '+(tx.purpose||''));const c=(S.credits||[]).find(c=>c.keyword&&hay.includes(nrm(c.keyword)));if(c){tx.type='expense';tx.category='Kredit & Zinsen';tx.creditId=c.id;tx.propertyId=c.propertyId||'';return true}}
  if(tx.amount>0&&/kamat|habenzins|zinsgutschrift/.test(hay)&&S.icats.includes('Zinsen & Dividenden')){tx.type='income';tx.category='Zinsen & Dividenden';return true}
  if(tx.amount>0){
    let c=tx.iban?S.units.filter(u=>u.iban&&normIban(u.iban)===tx.iban):[];
    if(!c.length)c=S.units.filter(u=>u.rent>0&&unitMatches(u,hay));
    const u=pickUnit(c,tx.amount);if(u){tx.type='rent';tx.unitId=u.id;tx.forMonth=monthOf(tx.date);if(DEP_RE.test(hay)&&u.rent>0&&tx.amount>uDue(u)+0.005)tx.dep=Math.round((tx.amount-uDue(u))*100)/100;return true}
  }
  for(const r of S.rules){if(!r.keyword||!hay.includes(nrm(r.keyword)))continue;
    if(tx.amount<0&&S.cats.includes(r.category)){tx.type='expense';tx.category=r.category;tx.propertyId=r.propertyId||'';return true}
    if(tx.amount>0&&S.icats.includes(r.category)){tx.type='income';tx.category=r.category;return true}}
  if(dictAssign(tx,hay))return true;
  tx.type='open';return false;
}
/* ---------- Rahmen ---------- */
const TABS=[['start','Übersicht','home'],['geld','Ausgaben','geld'],['immo','Immobilien','immo'],['firma','Firma','firma'],['privat','Privat','priv'],['konten','Konten','konten'],['mehr','Mehr','more']];
const immoOn=()=>!(S&&S.settings&&S.settings.immo===false);
function curTab(){const t=(location.hash||'#start').slice(1).split('/')[0];return TABS.some(x=>x[0]===t)&&(t!=='immo'||immoOn())&&(t!=='firma'||firmaOn())?t:'start'}
function render(){if(locked||authOpen)return;document.body.classList.toggle('hide',!!ui.hide);
  const cur=curTab(),openN=S.txs.filter(t=>t.type==='open').length;
  const nav=TABS.filter(t=>t[0]!=='geld'&&t[0]!=='konten'&&(t[0]!=='immo'||immoOn())&&(t[0]!=='firma'||firmaOn())).map(t=>'<a href="#'+t[0]+'"'+(t[0]===cur?' class="on" aria-current="page"':'')+'>'+ICON[t[2]]+'<span>'+t[1]+'</span>'+(t[0]==='geld'&&openN?'<b class="badge">'+openN+'</b>':'')+'</a>').join('');
  const V={start:vStart,geld:vGeld,immo:vImmo,firma:vFirma,privat:vPrivat,konten:vKonten,mehr:vMehr};
  $('#root').innerHTML='<header class="top"><div class="logo" aria-hidden="true"><span>DJ</span></div><div class="brand">My Capital<small>by DJ Capital</small></div><span class="savest" id="savest" aria-live="polite"></span><button class="ic eye'+(ui.hide?' on':'')+'" data-act="hide" aria-pressed="'+(ui.hide?'true':'false')+'" aria-label="'+(ui.hide?'Beträge zeigen':'Beträge verstecken')+'" title="'+(ui.hide?'Beträge zeigen':'Beträge verstecken')+'">'+(ui.hide?'<svg viewBox="0 0 24 24"><path d="M3 3l18 18M10.6 6.1A9.9 9.9 0 0 1 12 6c5 0 9 6 9 6a17 17 0 0 1-2.7 3.3M6.2 7.6A17 17 0 0 0 3 12s4 6 9 6a9 9 0 0 0 3.9-.9"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>':'<svg viewBox="0 0 24 24"><path d="M3 12s4-6 9-6 9 6 9 6-4 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="3"/></svg>')+'</button></header><main class="stack v-'+cur+(cur==='immo'?' iv-'+(ui.immo||'miete'):'')+(cur==='mehr'&&mehrSub()?' ms-'+mehrSub():'')+'">'+V[cur]()+'</main><nav class="bar" aria-label="Bereiche">'+nav+'</nav><input type="file" id="f-file" accept=".csv,.txt,.pdf,text/csv,application/pdf" multiple hidden><input type="file" id="f-receipt" accept="image/*" capture="environment" hidden>';wideLayout(cur);
}
const monthBar=()=>'<div class="mbar"><button class="ic" data-act="prevMonth" aria-label="Vorheriger Monat">‹</button><strong>'+esc(monthLabel(ui.month))+'</strong><button class="ic" data-act="nextMonth" aria-label="Nächster Monat">›</button></div>';
const uploadBtn=()=>'<button class="upload" data-act="pickFile">'+ICON.up+'<span><strong>Kontoauszug hochladen</strong><small>PDF oder CSV aus dem Online-Banking</small></span></button>';
function chart(series){
  if(series.length<2)return '';
  const W=320,H=90,P=4,vals=series.map(s=>s.value),mn=Math.min(...vals),mx=Math.max(...vals),rg=mx-mn||1;
  const t0=Date.parse(series[0].date),t1=Date.parse(series[series.length-1].date)||t0+1;
  const pts=series.map(s=>[P+(Date.parse(s.date)-t0)/(t1-t0||1)*(W-2*P),P+(1-(s.value-mn)/rg)*(H-2*P)]);
  const line=pts.map(p=>p[0].toFixed(1)+','+p[1].toFixed(1)).join(' ');
  const last=pts[pts.length-1];
  return '<svg class="chart" viewBox="0 0 '+W+' '+(H+18)+'" role="img" aria-label="Verlauf des Vermögens"><defs><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".45"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs><polygon points="'+P+','+H+' '+line+' '+last[0]+','+H+'" fill="url(#ga)"/><polyline points="'+line+'" fill="none" stroke="var(--accent2)" stroke-width="2.5" stroke-linejoin="round"/><circle cx="'+last[0]+'" cy="'+last[1]+'" r="4.5" fill="var(--accent2)"/><text x="'+P+'" y="'+(H+15)+'" class="ct">'+series[0].date.slice(0,4)+'</text><text x="'+(W-P)+'" y="'+(H+15)+'" class="ct" text-anchor="end">heute</text></svg>';
}
/* ---------- Übersicht ---------- */
function vStart(){
  const total=accTotal()+propTotal(),ser=worthSeries();
  const ys=yearStartTotal(),prevY=ys==null?null:{value:ys};
  const diff=prevY?total-prevY.value:null;
  const yr=ui.per==='y';let m;if(yr){const y=String(ui.year),l=S.txs.filter(t=>(t.type==='rent'?(t.forMonth||t.date):t.date).startsWith(y));m={l,inc:l.filter(isInc).reduce((s,t)=>s+t.amount,0),out:-l.filter(t=>t.type==='expense').reduce((s,t)=>s+t.amount,0)}}else m=monthSums(ui.month);const rest=m.inc-m.out;
  const cats=byCat(m.l.filter(t=>t.type==='expense')).slice(0,4),cmax=cats.length?cats[0][1]:1;
  const openN=S.txs.filter(t=>t.type==='open').length;
  return (openN?'<a class="notice" href="#geld" data-act="goOpen">'+zahl(openN,'Umsatz wartet','Umsätze warten')+' auf Zuordnung <span>›</span></a>':'')
  +installCard()+'<section class="hero whero"><div class="hl">Gesamtvermögen</div><div class="hv num">'+eur(Math.round(total))+'</div>'+(diff!=null?'<div class="hsub '+(diff>=0?'pos':'neg')+'">'+(diff>=0?'▲ +':'▼ −')+eur(Math.abs(Math.round(diff)))+(prevY&&prevY.value>0?' ('+(Math.abs(diff)/prevY.value*100).toFixed(1).replace('.',',')+' %)':'')+' seit Jahresbeginn</div>':'')+freeHero()+creditHero(total)+'<div class="wchart">'+heroChart(ser,total)+'</div>'+(accsNoStart().length?'<p class="hint">Stand vom 31.12.'+(+todayISO().slice(0,4)-1)+' fehlt bei: '+esc(accsNoStart().map(a=>a.name).join(', '))+'. Bis du ihn unter Konten nachträgst, rechnet die App dort mit dem ersten bekannten Stand.</p>':'')+areaChips()+'<div class="hbtn"><button class="pillb" data-act="upAuszug">'+ICON.up+'Kontoauszug</button><button class="pillb" data-act="upBeleg">'+ICON.up+'Beleg</button></div>'
  +'</section>'+billCard()+ampelCard()+wishCard()+remindCard()
  +'<div class="seg"><button data-act="per" data-v="m"'+(yr?'':' class="on"')+'>Monat</button><button data-act="per" data-v="y"'+(yr?' class="on"':'')+'>Jahr</button></div>'
  +(yr?'<div class="mbar"><button class="ic" data-act="yearPrev" aria-label="Vorjahr">‹</button><strong>'+ui.year+'</strong><button class="ic" data-act="yearNext" aria-label="Nächstes Jahr">›</button></div>':monthBar())
  +'<section class="tiles3"><button class="tilebtn" data-act="perList" data-k="inc" data-p="'+(yr?'y:'+ui.year:'m:'+ui.month)+'"><span>Einnahmen ›</span><b class="num pos">'+eur(Math.round(m.inc))+'</b></button><button class="tilebtn" data-act="perList" data-k="out" data-p="'+(yr?'y:'+ui.year:'m:'+ui.month)+'"><span>Ausgaben ›</span><b class="num neg">'+eur(Math.round(m.out))+'</b></button><div><span>Übrig</span><b class="num">'+eur(Math.round(rest))+'</b></div></section>'
  +(yr?'':unusualCard(ui.month))+(cats.length?'<section class="card"><div class="h2row"><h3>Wofür ging das Geld?</h3><a class="lnk" href="#geld">Alle ›</a></div>'+bars(cats,cmax,yr?'y:'+ui.year:'m:'+ui.month)+'</section>':'<div class="empty">'+(yr?'In diesem Jahr':'In diesem Monat')+' gibt es noch keine Ausgaben. Lade einen Kontoauszug hoch.</div>');
}
const bars=(cats,max,pk)=>'<div class="bars">'+cats.map(([c,v])=>'<button class="barrow" data-act="catList" data-p="'+esc(pk||'')+'" data-c="'+esc(c)+'"><div class="bl"><span>'+esc(c)+'</span><b class="num">'+eur(Math.round(v))+' ›</b></div><div class="bt"><i style="width:'+Math.max(3,v/max*100)+'%"></i></div></button>').join('')+'</div>';
function periodTx(pk){const i=pk.indexOf(':'),k=pk.slice(0,i),v=pk.slice(i+1);if(k==='y')return S.txs.filter(t=>(t.type==='rent'?(t.forMonth||t.date):t.date).startsWith(v));const l=monthTx(v);return k==='mp'?l.filter(t=>!propOf(t.propertyId)):l}
const periodLabel=pk=>{const v=pk.slice(pk.indexOf(':')+1);return v.length===4?'Jahr '+v:monthLabel(v)};
function txSource(t){if(t.type==='rent'){const u=unitOf(t.unitId);return 'Miete '+(u?unitLabel(u):'')}return t.category||'Ohne Kategorie'}
let LIST_PK='',PAYEE_IN=false;
const payeeKey=s=>nrm(String(s||'')).replace(/\s+/g,' ').trim();
function payeeDlg(name,mode,anchor){const k=payeeKey(name);const all=S.txs.filter(t=>t.type!=='ignore'&&payeeKey(t.name)===k);
  const sel_=t=>mode==='a'?true:t.date.startsWith(anchor);const l=all.filter(sel_).sort((a,b)=>b.date.localeCompare(a.date));
  const tot=Math.round(l.reduce((s,t)=>s+t.amount,0)*100)/100;
  const lab=mode==='m'?monthLabel(anchor):mode==='y'?anchor:'Alle Zahlungen';
  const nav=mode==='a'?'':'<div class="mbar"><button class="ic" data-act="payeeStep" data-v="-1" aria-label="Zurück">‹</button><strong>'+esc(lab)+'</strong><button class="ic" data-act="payeeStep" data-v="1" aria-label="Weiter">›</button></div>';
  const months=mode==='y'?new Set(l.map(t=>t.date.slice(0,7))).size:0;
  PAYEE_IN=true;let rows;try{rows=l.map(txRow).join('')}finally{PAYEE_IN=false}
  modal('<div class="mhead"><div><h3>'+esc(name)+'</h3><small>'+l.length+(l.length===1?' Zahlung · ':' Zahlungen · ')+eur(Math.abs(tot))+(mode==='y'&&months>1?' · Ø '+eur(Math.abs(Math.round(tot/12*100)/100))+' pro Monat':'')+'</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div>'
    +'<div class="seg" role="tablist">'+[['m','Monat'],['y','Jahr'],['a','Alles']].map(([v,t])=>'<button data-act="payeeMode" data-v="'+v+'"'+(v===mode?' class="on" aria-selected="true"':'')+'>'+t+'</button>').join('')+'</div>'+nav
    +(l.length?'<div class="elist kvs">'+rows+'</div>':'<div class="empty sm">Keine Zahlungen in diesem Zeitraum.</div>'));
  payeeDlg.cur={name,mode,anchor}}
function payeeOpen(name,date){const pk=LIST_PK||'';let mode='m',anchor=(date||todayISO()).slice(0,7);
  if(pk.startsWith('y:')){mode='y';anchor=pk.slice(2)}else if(/^m?p?:\d{4}-\d{2}/.test(pk)){anchor=pk.slice(pk.indexOf(':')+1,pk.indexOf(':')+8)}
  payeeDlg(name,mode,anchor)}
function payeeStep(d){const c=payeeDlg.cur;if(!c)return;let a=c.anchor;
  if(c.mode==='y')a=String(+a+d);else{const [y,m]=a.split('-').map(Number);const t=new Date(y,m-1+d,1);a=t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')}
  payeeDlg(c.name,c.mode,a)}
function payeeMode(v){const c=payeeDlg.cur;if(!c)return;let a=c.anchor;if(v==='y')a=a.slice(0,4);else if(v==='m'&&c.mode!=='m'){const last=S.txs.filter(t=>payeeKey(t.name)===payeeKey(c.name)&&(c.mode==='a'||t.date.startsWith(a))).map(t=>t.date).sort().pop();a=(last||todayISO()).slice(0,7)}payeeDlg(c.name,v,a)}
/* „Beide behalten“ und „Nicht doppelt“ gelten in beiden Fenstern, egal in welcher Reihenfolge */
const dupKept=(p,q)=>{const L=S.dupOk||[];return L.includes(p.id+'~'+q.id)||L.includes(q.id+'~'+p.id)};
function dupPairs(){const g={},out=[];S.txs.forEach(t=>{if(!t.amount||t.type==='ignore'||t.type==='loan')return;(g[t.amount.toFixed(2)]=g[t.amount.toFixed(2)]||[]).push(t)});
  const same=(p,q)=>p.name&&q.name?nameSim(p.name,q.name):(!p.name&&!q.name&&(p.accountId||'')===(q.accountId||'')&&nrm(p.purpose||'').slice(0,20)===nrm(q.purpose||'').slice(0,20)&&!!p.purpose);
  Object.values(g).forEach(l=>{if(l.length<2)return;l.sort((p,q)=>p.date.localeCompare(q.date));const hit=new Set();
    for(let i=0;i<l.length;i++)for(let k=i+1;k<l.length;k++){const p=l[i],q=l[k];if(Date.parse(q.date)-Date.parse(p.date)>2*864e5)break;if(hit.has(p.id)||hit.has(q.id))continue;
      if(same(p,q)&&!dupKept(p,q)){out.push([p,q]);hit.add(p.id);hit.add(q.id)}}});
  return out.sort((x,y)=>y[1].date.localeCompare(x[1].date))}
function txPairDlg(){const P=dupPairs();PAYEE_IN=true;let h;try{h=P.map(([p,q])=>'<div class="elist kvs" style="margin-bottom:10px">'+txRow(p)+txRow(q)+'<div class="erow"><span class="form" style="margin:0;flex-direction:row;flex-wrap:wrap"><button class="small primary" data-act="dupDel" data-id="'+p.id+'">Obere löschen</button><button class="small primary" data-act="dupDel" data-id="'+q.id+'">Untere löschen</button><button class="small" data-act="dupKeep" data-k="'+p.id+'~'+q.id+'">Beide behalten</button></span></div></div>').join('')}finally{PAYEE_IN=false}
  modal('<div class="mhead"><div><h3>Doppelte prüfen</h3><small>Gleicher Betrag und Absender innerhalb von 2 Tagen</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div>'+(P.length?'<p class="hint">Vergleiche mit deinem Konto bei der Bank. Steht die Zahlung dort nur einmal, lösche eine.</p>'+h:'<p class="okline">Keine doppelten Umsätze gefunden.</p>'))}
/* Liste hinter einer Kategorie ('cat'), den Einnahmen ('inc') oder den Ausgaben ('out') eines Zeitraums */
function txListDlg(kind,pk,c){LIST_PK=pk;const L=periodTx(pk);if(kind==='cat')listDlg(c,(pk.startsWith('mp:')?'Privat · ':'')+periodLabel(pk),L.filter(t=>t.type==='expense'&&(t.category||'Ohne Kategorie')===c),false);
  else{const inc=kind==='inc';listDlg(inc?'Einnahmen':'Ausgaben',periodLabel(pk),L.filter(t=>inc?isInc(t):t.type==='expense'),true)}}
function listDlg(title,sub,l,group){
  l=l.slice().sort((a,b)=>b.date.localeCompare(a.date));const tot=l.reduce((s,t)=>s+t.amount,0);
  let body='';
  if(group){const g={};l.forEach(t=>{const k=txSource(t);(g[k]=g[k]||[]).push(t)});body=Object.entries(g).sort((a,b)=>Math.abs(b[1].reduce((s,t)=>s+t.amount,0))-Math.abs(a[1].reduce((s,t)=>s+t.amount,0))).map(([k,a])=>'<h3 class="gt lh">'+esc(k)+' · '+eur(Math.abs(Math.round(a.reduce((s,t)=>s+t.amount,0)*100)/100))+'</h3><div class="elist kvs">'+a.map(txRow).join('')+'</div>').join('')}
  else body='<div class="elist kvs">'+l.map(txRow).join('')+'</div>';
  modal('<div class="mhead"><div><h3>'+esc(title)+'</h3><small>'+(sub?esc(sub)+' · ':'')+zahl(l.length,'Buchung','Buchungen')+' · '+eur(Math.abs(Math.round(tot*100)/100))+'</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div>'+(l.length?body:'<div class="empty sm">Keine Buchungen.</div>'));
}
const txRow=t=>{const acc=accOf(t.accountId),p=propOf(t.propertyId);return '<div class="erow"><span><b>'+nwTag(t)+(t.name&&!PAYEE_IN?'<button class="lnk" data-act="payee" data-n="'+esc(t.name)+'" data-d="'+t.date+'">'+esc(t.name)+'</button>':esc(t.name||'–'))+recChip(t)+'</b><small>'+dfmt(t.date)+nwLater(t)+(t.purpose?' · '+esc(t.purpose.slice(0,80)):'')+(p?' · '+esc(p.name):'')+(acc?' · '+esc(acc.name):'')+'</small></span><span class="num '+(t.amount<0?'neg':'pos')+'">'+eur(t.amount)+'</span></div>'};
/* ---------- Ausgaben / Umsätze ---------- */
function vGeld(){
  const seg='<div class="seg"><button data-act="geld" data-v="monat"'+(ui.geld==='monat'?' class="on"':'')+'>Monat</button><button data-act="geld" data-v="umsaetze"'+(ui.geld==='umsaetze'?' class="on"':'')+'>Umsätze</button><button data-act="geld" data-v="jahr"'+(ui.geld==='jahr'?' class="on"':'')+'>Jahr</button></div>';
  if(ui.geld==='umsaetze')return '<div class="h2row"><h2>Umsätze</h2><button class="primary" data-act="pickFile">Hochladen</button></div>'+seg+vTx();
  if(ui.geld==='jahr')return '<div class="h2row"><h2>Ausgaben</h2></div>'+seg+vYear();
  const m=monthSums(ui.month),ex=m.l.filter(t=>t.type==='expense');
  const IO=immoOn(),priv=ex.filter(t=>!IO||!propOf(t.propertyId)),imm=IO?ex.filter(t=>propOf(t.propertyId)):[];
  const cats=byCat(priv),max=cats.length?cats[0][1]:1;
  return '<div class="h2row"><h2>Ausgaben</h2></div>'+seg+monthBar()
  +'<section class="tiles3'+(IO?'':' two')+'"><div><span>'+(IO?'Privat':'Ausgaben')+'</span><b class="num neg">'+eur(Math.round(-priv.reduce((s,t)=>s+t.amount,0)))+'</b></div>'+(IO?'<div><span>Immobilien</span><b class="num neg">'+eur(Math.round(-imm.reduce((s,t)=>s+t.amount,0)))+'</b></div>':'')+'<div><span>Einnahmen</span><b class="num pos">'+eur(Math.round(m.inc))+'</b></div></section>'
  +(cats.length?'<section class="card"><h3>'+(IO?'Privat nach Kategorie':'Ausgaben nach Kategorie')+'</h3>'+bars(cats,max,'mp:'+ui.month)+'</section>':'<div class="empty">Keine privaten Ausgaben in diesem Monat.</div>')
  +(imm.length?'<details class="obj"><summary><span class="it"><strong>Ausgaben für Immobilien</strong><small>'+zahl(imm.length,'Buchung','Buchungen')+'</small></span><span class="chev">›</span></summary>'+expDetail(imm)+'</details>':'');
}
function vYear(){
  const y=String(ui.year),L=S.txs.filter(t=>(t.type==='rent'?(t.forMonth||t.date):t.date).startsWith(y));
  const incAll=L.filter(isInc).reduce((s,t)=>s+t.amount,0),refund=L.filter(t=>t.type==='income'&&REFUND_CATS.includes(t.category)).reduce((s,t)=>s+t.amount,0),inc=incAll-refund,out=-L.filter(t=>t.type==='expense').reduce((s,t)=>s+t.amount,0);
  const mon=[];for(let i=1;i<=12;i++){const ym=y+'-'+pad(i);const s=monthSums(ym);mon.push([ym,s.inc,s.out])}
  const mx=Math.max(1,...mon.map(x=>Math.max(x[1],x[2])));
  const cats=byCat(L.filter(t=>t.type==='expense')),cm=cats.length?cats[0][1]:1;
  return '<div class="mbar"><button class="ic" data-act="yearPrev" aria-label="Vorjahr">‹</button><strong>'+y+'</strong><button class="ic" data-act="yearNext" aria-label="Nächstes Jahr">›</button></div>'
  +'<section class="tiles3"><div><span>Einnahmen</span><b class="num pos">'+eurK(inc)+'</b></div><div><span>Ausgaben</span><b class="num neg">'+eurK(out)+'</b></div><div><span>Übrig</span><b class="num">'+eurK(inc-out)+'</b></div></section>'+(refund?'<p class="hint">Einnahmen = Mieten, Firma und Sonstiges. Nicht dabei: <b class="num">'+eurK(refund)+'</b> Erstattungen (Finanzamt, Stadt) und Krankenkasse.</p>':'')
  +'<section class="card"><h3>Monate</h3><div class="cols">'+mon.map(([ym,i,o])=>'<div class="col" title="'+esc(monthLabel(ym)+': +'+eur(i)+' / −'+eur(o))+'"><div class="cb"><i class="ci" style="height:'+(i/mx*100)+'%"></i><i class="co" style="height:'+(o/mx*100)+'%"></i></div><span>'+MON3[+ym.slice(5)-1]+'</span></div>').join('')+'</div><p class="legend"><span class="sw pos"></span>Einnahmen <span class="sw neg"></span>Ausgaben</p></section>'
  +(cats.length?'<section class="card"><h3>Alle Ausgaben nach Kategorie</h3>'+bars(cats,cm,'y:'+y)+'</section>':'');
}
function assignSelect(t){
  const v=t.type==='rent'?'rent:'+t.unitId:t.type==='expense'&&t.creditId&&creditOf(t.creditId)?'cr:'+t.creditId:t.type==='expense'?'exp:'+t.category:t.type==='income'?'inc:'+t.category:t.type;
  const og=(lab,arr,pre)=>'<optgroup label="'+lab+'">'+arr.map(c=>'<option value="'+pre+esc(c)+'"'+sel(v===pre+c)+'>'+esc(c)+'</option>').join('')+'</optgroup>';
  const rent=!immoOn()&&t.type!=='rent'?'':'<optgroup label="Miete von">'+S.units.filter(u=>u.rent>0).map(u=>'<option value="rent:'+u.id+'"'+sel(v==='rent:'+u.id&&!(+t.dep))+'>'+esc(unitLabel(u))+'</option>').join('')+'</optgroup>'+(t.amount>0?'<optgroup label="Miete + Kaution von">'+S.units.filter(u=>u.rent>0).map(u=>'<option value="rentdep:'+u.id+'"'+sel(v==='rent:'+u.id&&+t.dep>0)+'>'+esc(unitLabel(u))+(t.amount>u.rent?' ('+eur(u.rent)+' Miete + '+eur(Math.round((t.amount-u.rent)*100)/100)+' Kaution)':'')+'</option>').join('')+'</optgroup>':'');
  const cats=S.cats.slice();if(t.type==='expense'&&t.category&&!cats.includes(t.category))cats.push(t.category);
  const ic=S.icats.slice();if(t.type==='income'&&t.category&&!ic.includes(t.category))ic.push(t.category);
  return '<select data-tx="'+t.id+'" data-f="assign" aria-label="Zuordnung"><option value="open"'+sel(v==='open')+'>Nicht zugeordnet</option>'+(t.amount>0?rent+og('Einnahme',ic,'inc:')+og('Ausgabe (Rückbuchung)',cats,'exp:'):og('Ausgabe',cats,'exp:')+(creditOn()&&(S.credits||[]).length?'<optgroup label="Kreditrate">'+S.credits.map(c=>'<option value="cr:'+c.id+'"'+sel(v==='cr:'+c.id)+'>'+esc(c.name)+'</option>').join('')+'</optgroup>':'')+og('Einnahme',ic,'inc:')+rent)+'<option value="loan"'+sel(v==='loan')+'>Geld verliehen / zurückbekommen</option><option value="ignore"'+sel(v==='ignore')+'>Umbuchung / ignorieren</option></select>';
}
/* Auswahl für eine Buchung. Auf dem Firmenkonto ist ohnehin alles Firma, sonst ist „Firma“ eine eigene Wahl (biz) */
const txForOn=t=>(t.type==='expense'||(t.type==='open'&&t.amount<0))&&((immoOn()&&S.props.length>0)||!!t.propertyId||!!t.biz||(firmaOn()&&!isFirmaAcc(t.accountId)));
const txForOpts=t=>'<option value="">'+({firma:'Firma (kein Objekt)',immo:'Kein bestimmtes Objekt'}[accArea(accOf(t.accountId))]||'Privat (kein Objekt)')+'</option>'+(t.biz||(firmaOn()&&!isFirmaAcc(t.accountId))?'<option value="firma"'+sel(!!t.biz)+'>Firma</option>':'')+S.props.filter(p=>immoOn()||p.id===t.propertyId).map(p=>'<option value="'+p.id+'"'+sel(!t.biz&&p.id===t.propertyId)+'>Immobilie: '+esc(p.name)+'</option>').join('');
function txCard(t){
  const extra=txForOn(t)?'<select data-tx="'+t.id+'" data-f="propertyId" aria-label="Wofür">'+txForOpts(t)+'</select>':'';
  const acc=accOf(t.accountId);
  return '<div class="tx '+t.type+'"><div class="txt"><div class="txh"><strong>'+nwTag(t)+esc(t.name||'–')+recChip(t)+'</strong><span class="num '+(t.amount<0?'neg':'pos')+'">'+eur(t.amount)+'</span></div><small>'+dfmt(t.date)+nwLater(t)+(acc?' · '+esc(acc.name):'')+(t.purpose?' · '+esc(t.purpose):'')+(t.type==='rent'&&+t.dep?' · <b>davon Kaution '+eur(t.dep)+'</b>':'')+'</small></div><div class="txa">'+assignSelect(t)+extra+(t.src==='manual'&&!t.ebid?'<select data-tx="'+t.id+'" data-f="accountId" aria-label="Konto"><option value="">Bar / ohne Konto</option>'+(S.accounts||[]).map(a=>'<option value="'+a.id+'"'+sel(a.id===t.accountId)+'>Konto: '+esc(a.name)+'</option>').join('')+'</select>':'')+(txHand(t)?'<button class="small" data-act="txDel" data-id="'+t.id+'">Löschen</button>':'')+'</div></div>';
}
let KEEP_TX='';
function filtered(){const q=nrm(ui.q);return S.txs.filter(t=>(ui.filter==='all'||t.type===ui.filter||(ui.filter==='open'&&t.id===KEEP_TX)||(ui.filter==='income'&&t.type==='rent'))&&(!q||nrm(t.name+' '+t.purpose+' '+t.amount+' '+(t.category||'')).includes(q))).sort((a,b)=>b.date.localeCompare(a.date))}
function txList(){const all=filtered(),l=all.slice(0,ui.limit);if(!all.length)return '<div class="empty">'+(ui.filter==='open'?'Alles zugeordnet.':'Keine Umsätze gefunden.')+'</div>';return l.map(txCard).join('')+(all.length>l.length?'<button class="more" data-act="showMore">Mehr anzeigen ('+(all.length-l.length)+')</button>':'')}
function vTx(){
  const f=[['open','Offen'],['expense','Ausgaben'],['income','Einnahmen'],['all','Alle']];
  return '<div class="chips">'+f.map(x=>'<button class="chipb'+(ui.filter===x[0]?' on':'')+'" data-act="filter" data-v="'+x[0]+'">'+x[1]+'</button>').join('')+'</div>'+(ui.filter==='open'&&S.txs.some(t=>t.type==='open')?'<button data-act="reassignOpen">Automatisch zuordnen</button>':'')+(dupPairs().length?'<button data-act="dupFind">Doppelte prüfen ('+dupPairs().length+')</button>':'')+'<input type="search" id="txq" placeholder="Suchen" value="'+esc(ui.q)+'"><div id="txlist" class="txs">'+txList()+'</div>';
}
function expDetail(list){
  if(!list.length)return '<div class="empty sm">Keine Ausgaben.</div>';
  return '<div class="elist">'+list.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(t=>'<button class="erow mrow" data-act="txEdit" data-id="'+t.id+'"><span><b>'+esc(t.purpose||t.name)+'</b><small>'+dfmt(t.date)+' · '+esc(t.name||'')+' · '+esc(t.category||'Ohne Kategorie')+'</small></span><span class="num">'+eur(-t.amount)+' ›</span></button>').join('')+'</div>';
}
/* ---------- Immobilien ---------- */
function vImmo(){
  const v=ui.immo||'miete',head='<div class="h2row"><h2>Immobilien</h2></div>';
  if(v==='akte')return head+immoSeg()+vAkte();if(v==='plan')return head+immoSeg()+vPlan();if(v==='ruecklage')return head+immoSeg()+vReserve();if(v==='infos')return head+immoSeg()+vInfos();if(v==='zaehler')return head+immoSeg()+vZaehler();
  const today=todayISO();
  const rows=S.units.map(u=>({u,s:rentStatus(u,ui.month,S.txs,today)})).filter(r=>r.s&&r.s.st!=='none');
  const exp=rows.reduce((a,r)=>a+r.s.exp,0),got=rows.reduce((a,r)=>a+r.s.got,0),miss=rows.reduce((a,r)=>a+r.s.missing,0),pct=exp?Math.min(100,Math.round(got/exp*100)):0;
  const order={late:0,partial:1,pending:2,over:3,paid:4};rows.sort((a,b)=>order[a.s.st]-order[b.s.st]);
  const others=S.units.filter(u=>!rows.some(r=>r.u.id===u.id));
  const y=String(ui.year),ex=S.txs.filter(t=>t.type==='expense'&&t.date.startsWith(y));
  const objs=S.props.map(p=>{const inc=S.txs.filter(t=>t.type==='rent'&&(t.forMonth||t.date).startsWith(y)&&(unitOf(t.unitId)||{}).propertyId===p.id).reduce((a,t)=>a+t.amount-(+t.dep||0),0);const out=-ex.filter(t=>t.propertyId===p.id).reduce((a,t)=>a+t.amount,0);return {p,inc,out}});
  return '<div class="h2row"><h2>Immobilien</h2><button class="primary" data-act="addUnit">+ Einheit</button></div>'+immoSeg()+monthBar()
  +'<section class="hero" data-act="nettoDlg" role="button" tabindex="0" aria-label="Brutto und Netto der Mieten anzeigen"><div class="hl">Miete eingegangen <small class="hint" style="margin:0">· tippen für Netto ›</small></div><div class="hv num">'+eur(got)+' <span>von '+eur(exp)+'</span></div><div class="meter"><i style="width:'+pct+'%"></i></div><div class="hsub">'+(miss>0.005?'<span class="neg">Noch offen: '+eur(miss)+'</span>':(exp?'<span class="pos">Alle Mieten sind da</span>':'Keine Miete fällig'))+'</div></section>'
  +'<div class="list" data-sort="units">'+rows.map(r=>'<button class="item" data-act="unit" data-id="'+r.u.id+'"><span class="it"><strong>'+esc(unitLabel(r.u))+'</strong><small>'+esc(r.u.tenant||'–')+'</small></span><span class="ir"><span class="num">'+eur(r.s.got)+' / '+eur(r.s.exp)+'</span>'+pill(r.s.st)+'</span></button>').join('')
  +others.map(u=>'<button class="item dim" data-act="unit" data-id="'+u.id+'"><span class="it"><strong>'+esc(unitLabel(u))+'</strong><small>'+esc(u.tenant||'Leer')+'</small></span><span class="ir">'+pill('none')+'</span></button>').join('')+'</div>'
  +'<div class="h2row" style="margin-top:8px"><h3>Ergebnis '+y+'</h3><div class="mbar sm"><button class="ic" data-act="yearPrev" aria-label="Vorjahr">‹</button><button class="ic" data-act="yearNext" aria-label="Nächstes Jahr">›</button></div></div>'
  +objs.map(o=>'<details class="obj"><summary><span class="it"><strong>'+esc(o.p.name)+'</strong><small>Miete '+eur(o.inc)+' · Ausgaben '+eur(o.out)+'</small></span><span class="num big '+(o.inc-o.out<0?'neg':'pos')+'">'+eur(o.inc-o.out)+'</span></summary>'+expDetail(ex.filter(t=>t.propertyId===o.p.id))+'</details>').join('')
  +(S.props.length?'':'<div class="h2row" style="margin-top:8px"><h3>Objekte</h3><button data-act="addProp">+ Objekt</button></div>');
}
/* ---------- Verträge & Dokumente: Ende-zu-Ende verschlüsselt, getrennt vom Datenstand ---------- */
function docSection(u){const L=(S.docs||[]).filter(d=>d.unitId===u.id).sort((x,y)=>(y.date||'').localeCompare(x.date||''));
  return '<div class="h2row" style="margin-top:10px"><h3>Verträge & Dokumente</h3><button class="small" data-act="docAdd" data-id="'+u.id+'">+ Vertrag</button></div>'
    +(L.length?'<div class="elist kvs">'+L.map(d=>'<div class="erow"><span><button class="lnk" data-act="docOpen" data-id="'+d.id+'">'+esc(d.title||d.name)+'</button><small>'+docTag(d,L)+dfmt(d.date)+' · '+(d.size>1048576?(d.size/1048576).toFixed(1).replace('.',',')+' MB':Math.max(1,Math.round(d.size/1024))+' KB')+(d.rpo==='open'&&u.rpo==='open'?' · <span class="neg">noch bei Porezna melden</span>':'')+'</small></span><button class="ic" data-act="docDel" data-id="'+d.id+'" aria-label="Dokument löschen">×</button></div>').join('')+'</div>'
    :'<p class="hint">Lade den Mietvertrag als PDF oder Foto hoch. Er wird verschlüsselt gespeichert, nur du kannst ihn öffnen.</p>')}
function docPick(unitId,pre){if(pre){docModal(unitId,pre.files,pre);return}const inp=document.createElement('input');inp.type='file';inp.accept='application/pdf,image/*';inp.multiple=true;
  inp.onchange=async()=>{const F=[...inp.files];if(!F.length)return;
    docModal(unitId,F)};
  inp.click()}
function docModal(unitId,F,pre){
    modal('<h3>'+(pre?'Vertrag hochladen':'Dokument speichern')+'</h3>'+(pre?'<label>Für welche Einheit?<select id="f-dunit">'+S.props.map(p=>'<optgroup label="'+esc(p.name)+'">'+S.units.filter(u=>u.propertyId===p.id).map(u=>'<option value="'+u.id+'"'+sel(u.id===unitId)+'>'+esc(u.name)+(u.tenant?' · '+esc(u.tenant):'')+'</option>').join('')+'</optgroup>').join('')+'</select></label>'+(pre.guess?'<p class="hint ok">Die App hat die Einheit am Vertrag erkannt. Bitte kurz prüfen.</p>':'<p class="hint">Die Einheit war im Vertrag nicht eindeutig. Bitte wählen.</p>'):'')+'<label>Bezeichnung<input id="f-dt" value="'+esc(F.length===1?F[0].name.replace(/\.[a-z0-9]+$/i,''):'Mietvertrag')+'"></label><label>Datum<input id="f-dd" type="date" value="'+todayISO()+'"></label><label>Bei der Porezna gemeldet?<select id="f-drpo"><option value="ok">Ja, erledigt oder vom Notar</option><option value="open">Nein, muss ich noch einreichen</option><option value="na">Betrifft nicht (kein Mietvertrag)</option></select></label><div id="ctrbox"></div><p class="hint">'+F.length+(F.length===1?' Datei':' Dateien')+'. Fotos werden verkleinert, PDFs bis 5 MB.</p><div class="mact"><button data-act="close">Abbrechen</button><button class="primary" data-act="docSave">Speichern</button></div>');
    docPick.pending={unitId,files:F};if(pre){docPick.pending.ctr=pre.ctr;$('#f-dt').value=pre.title||'Mietvertrag';const u=unitOf(unitId);if(u)$('#ctrbox').innerHTML=pre.ctr?ctrBox(u,pre.ctr):'';if(pre.ctr&&pre.ctr.start)$('#f-dd').value=pre.ctr.start;if(pre.ctr&&pre.ctr.notar)$('#f-drpo').value='ok';['#f-dt','#f-dd'].concat(pre.ctr&&pre.ctr.notar?['#f-drpo']:[]).forEach(s=>{const l=$(s)&&$(s).closest('label');if(l)l.hidden=true})}else ctrScan(unitId,F)}
async function docShrink(f){if(!/^image\//.test(f.type))return {buf:new Uint8Array(await f.arrayBuffer()),type:f.type||'application/pdf'};
  const img=await createImageBitmap(f);const m=Math.min(1,2000/Math.max(img.width,img.height));const c=document.createElement('canvas');c.width=Math.round(img.width*m);c.height=Math.round(img.height*m);c.getContext('2d').drawImage(img,0,0,c.width,c.height);
  const bl=await new Promise(r=>c.toBlob(r,'image/jpeg',.82));return {buf:new Uint8Array(await bl.arrayBuffer()),type:'image/jpeg'}}
async function docSave(){const p=docPick.pending;if(!p)return;if($('#f-dunit'))p.unitId=$('#f-dunit').value;const title=$('#f-dt').value.trim()||'Dokument',date=$('#f-dd').value||todayISO(),rpo=$('#f-drpo').value,nC=ctrApply(p.unitId);closeModal();if(nC)save();
  let n=0;for(const f of p.files){try{const {buf,type}=await docShrink(f);if(buf.length>5*1048576){toast(f.name+' ist größer als 5 MB.');continue}
    const id=uid();toast('Wird verschlüsselt gespeichert …');await docPut(id,buf);S.docs=S.docs||[];S.docs.push({id,unitId:p.unitId,title:p.files.length>1?title+' ('+(n+1)+')':title,name:f.name,type,size:buf.length,date,rpo});n++}
    catch(e){toast('Speichern fehlgeschlagen: '+(e.code==='QUOTA'?'Speicher voll.':e.code==='NETWORK'?'keine Verbindung.':'bitte erneut versuchen.'))}}
  if(n){if(rpo==='open'){const u=unitOf(p.unitId);if(u)u.rpo='open'}save();toast(nC&&n===1?'Dokument gespeichert. '+zahl(nC,'Angabe','Angaben')+' übernommen.':n===1?'Dokument gespeichert.':n+' Dokumente gespeichert.');unitDetail(p.unitId)}else if(nC){render();unitDetail(p.unitId)}docPick.pending=null}
async function docKey(){if(loggedIn())return await getMK();let k=await idbGet(KV,'doc-key');if(!k){k=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);await idbSet(KV,'doc-key',k)}return k}
async function docPut(id,buf){const ct=await gcmEnc(await docKey(),buf);
  if(!loggedIn()){await idbSet(KV,'doc:'+id,ct);return}
  let r;try{r=await fetch(SRV+'/file/'+id,{method:'PUT',headers:{'Content-Type':'application/octet-stream',Authorization:'Bearer '+acct.token},body:ct})}catch(e){throw {code:'NETWORK'}}
  if(!r.ok){let j={};try{j=await r.json()}catch(e){}throw {code:j.error||'HTTP'}}}
async function docGet(id){let ct;if(!loggedIn())ct=await idbGet(KV,'doc:'+id);
  else{const r=await fetch(SRV+'/file/'+id,{headers:{Authorization:'Bearer '+acct.token}});if(!r.ok)throw {code:r.status===404?'NOT_FOUND':'HTTP'};ct=new Uint8Array(await r.arrayBuffer())}
  if(!ct)throw {code:'NOT_FOUND'};return await gcmDec(await docKey(),new Uint8Array(ct))}
async function docOpen(id){const d=(S.docs||[]).find(x=>x.id===id);if(!d)return;const w=window.open('','_blank');toast('Wird geladen …');
  try{const bl=new Blob([await docGet(id)],{type:d.type||'application/pdf'}),url=URL.createObjectURL(bl);
    if(w){w.location.href=url}else{const a=document.createElement('a');a.href=url;a.download=(d.title||'Dokument')+(d.type==='image/jpeg'?'.jpg':'.pdf');document.body.appendChild(a);a.click();a.remove()}setTimeout(()=>URL.revokeObjectURL(url),120000)}
  catch(e){if(w)w.close();toast(e.code==='NOT_FOUND'?'Datei nicht gefunden. Sie liegt evtl. nur auf einem anderen Gerät.':'Öffnen fehlgeschlagen.')}}
function docDel(id){const d=(S.docs||[]).find(x=>x.id===id);if(d)ask('Dokument „'+(d.title||d.name)+'“ löschen?','Löschen',()=>docDelGo(d))}
async function docDelGo(d){const id=d.id;S.docs=S.docs.filter(x=>x.id!==id);save();render();
  try{if(loggedIn())await fetch(SRV+'/file/'+id,{method:'DELETE',headers:{Authorization:'Bearer '+acct.token}});else{const db=await idb();await new Promise(r=>{const t=db.transaction(KV,'readwrite');t.objectStore(KV).delete('doc:'+id);t.oncomplete=r;t.onerror=r})}}catch(e){}}
function unitDetail(id){
  const u=unitOf(id);if(!u)return;ui.unitOpen=id;const today=todayISO();
  const months=[];for(let i=-11;i<=0;i++)months.push(addMonth(monthOf(today),i));
  const strip=u.rent>0?'<div class="strip">'+months.map(m=>{const s=rentStatus(u,m,S.txs,today);return '<span class="dot '+(s?s.st:'out')+'" title="'+esc(monthLabel(m)+': '+(s?LBL[s.st]:'nicht vermietet'))+'">'+MON3[+m.slice(5)-1]+'</span>'}).join('')+'</div><p class="legend"><span class="dot paid"></span>bezahlt <span class="dot partial"></span>teilweise <span class="dot late"></span>überfällig</p>':'';
  let warn='';{const k=noticeBy(u);if(k&&k>=today)warn='<div class="kv"><span>Kündigung spätestens</span><b>'+dfmt(k)+'</b></div>'}
  const kv=(l,v)=>v?'<button class="kv kvb" data-act="editUnit" data-id="'+u.id+'"><span>'+l+'</span><b>'+v+'</b></button>':'';
  modal('<div class="mhead"><div><h3>'+esc(unitLabel(u))+'</h3><small>'+esc(u.tenant||'Kein Mieter')+'</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div>'+rentBox(u)+whoBox(u)+strip+'<div class="kvs">'+kv('Fällig am',u.rent?u.dueDay+'. des Monats':'')+kv('Kaution',u.deposit?eur(u.deposit)+(u.depNote?' · '+esc(u.depNote):''):'')+kv('Vertrag bis',dfmt(curEnd(u)))+warn+kv('Verlängert sich um',+u.renew?zahl(+u.renew,'Monat','Monate'):'')+kv('Beglaubigt',u.notar==='ja'?'Ja':u.notar==='nein'?'Nein':'')+kv('Rücklage pro Monat',+u.puffer?eur(+u.puffer):'')+kv('IBAN',esc(u.iban))+'</div>'+(u.note?'<p class="note">'+esc(u.note)+'</p>':'')+unitMoney(u)+unitRepairs(u)+docSection(u)+'<button class="wide" data-act="checklist" data-id="'+u.id+'">Mieterwechsel-Checkliste ›</button><div class="mact"><button class="danger" data-act="delUnit" data-id="'+u.id+'">Löschen</button><button class="primary" data-act="editUnit" data-id="'+u.id+'">Bearbeiten</button></div>');
}
/* ---------- Immobilien: Unterbereiche ---------- */
const IMMO_SEG=[['miete','Miete','g','<path d="M3 7h18v10H3zM7 12h.01M17 12h.01"/><circle cx="12" cy="12" r="2.2"/>'],['zaehler','Zähler','c','<path d="M4 16a8 8 0 1 1 16 0M12 16l4-5M3 20h18"/>'],['akte','Objekt-Akte','b','<path d="M4 5a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM8 12h8M8 16h5"/>'],['plan','Modernisierung','o','<path d="M14 6l4 4-9 9H5v-4zM13 7l4 4M4 4l4 4M4 8l4-4"/>'],['ruecklage','Rücklagen','v','<path d="M4 12a7 5.5 0 0 1 14-1.5l2 .5v3l-2 .8a7 5.5 0 0 1-2 2.2V19h-3v-1.5h-2V19H8v-2a6 5 0 0 1-4-5zM9 8.5h3"/>'],['infos','Infos','i','<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>']];
const MICON={Wasser:'<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"/>',Strom:'<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',Gas:'<path d="M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 3-6 1 2 2 3 3 3 0-3-1-5 0-8z"/>',Heizung:'<path d="M5 20V8M9 20V8M13 20V8M17 20V8M3 20h18M3 8h18"/>'};
function vZaehler(){const L=S.meterDevs||[];
  return '<div class="h2row"><h3>Zähler für Wasser, Strom und Gas</h3><button class="primary" data-act="addMeterDev">+ Zähler</button></div><p class="hint">Tippe auf einen Zähler, um einen neuen Stand einzutragen.</p>'
  +(L.length?S.props.map(p=>{const all=L.filter(m=>m.propertyId===p.id);if(!all.length)return '';
    return Object.keys(MKIND).map(kind=>{const l=all.filter(m=>m.kind===kind).sort((a,b)=>(a.place||'').localeCompare(b.place||'','de',{numeric:true}));if(!l.length)return '';
    return '<section class="group"><h3 class="gt">'+esc(p.name)+' · '+kind+'</h3><div class="list">'+l.map(m=>{const r=(m.readings||[]).slice().sort((a,b)=>b.date.localeCompare(a.date))[0];
      return '<button class="item plan" data-act="meter" data-id="'+m.id+'"><span class="picon mk-'+(MKIND[m.kind]||'')+'" aria-hidden="true"><svg viewBox="0 0 24 24">'+(MICON[m.kind]||MICON.Wasser)+'</svg></span><span class="it"><strong>'+esc(m.kind)+' · '+esc(m.place||'')+'</strong><small>'+((m.kind==='Wasser'?[m.account?'Šifra potrošača '+esc(m.account):'',m.code?'Mjerno mjesto '+esc(m.code):'',m.number?'Zähler-Nr. '+esc(m.number):'',m.omm?'OMM '+esc(m.omm):'']:[m.account?'Šifra potrošača '+esc(m.account):'',m.omm?'OMM '+esc(m.omm):'',m.number?'Zähler-Nr. '+esc(m.number):'',m.code?'Šifra '+esc(m.code):'']).filter(Boolean).join(' · ')||(m.note?esc(m.note):'Zählernummer fehlt'))+'</small></span><span class="ir"><span class="num big">'+(r?esc(r.value):'–')+'</span><small class="lnk">Stand eintragen ›</small></span></button>'}).join('')+'</div></section>'}).join('')}).join(''):'<div class="empty">Noch keine Zähler. Lege mit „+ Zähler“ deinen ersten Wasser- oder Stromzähler an.</div>');
}
const immoSeg=()=>'<div class="itabs" role="tablist">'+IMMO_SEG.map(x=>'<button role="tab" data-act="immo" data-v="'+x[0]+'"'+((ui.immo||'miete')===x[0]?' class="on" aria-selected="true"':'')+'><span class="tic t'+x[2]+'"><svg viewBox="0 0 24 24" aria-hidden="true">'+x[3]+'</svg></span><span>'+x[1]+'</span></button>').join('')+'</div>';
const propExp=(pid,y)=>-S.txs.filter(t=>t.type==='expense'&&t.propertyId===pid&&t.date.startsWith(String(y))).reduce((s,t)=>s+t.amount,0);
const allImmoExp=y=>-S.txs.filter(t=>t.type==='expense'&&propOf(t.propertyId)&&t.date.startsWith(String(y))).reduce((s,t)=>s+t.amount,0);
const PRIO={Hoch:'late',Mittel:'partial',Niedrig:'pending'};
function vPlan(){
  const cur=+todayISO().slice(0,4);
  return '<div class="h2row"><h3>Modernisierungsplan</h3><button class="primary" data-act="addPlan">+ Maßnahme</button></div>'+S.props.map(p=>{
    const l=(S.plans||[]).filter(x=>x.propertyId===p.id).sort((a,b)=>(a.status==='Erledigt')-(b.status==='Erledigt')||(b.status==='In Arbeit')-(a.status==='In Arbeit')||(a.year||9999)-(b.year||9999));const nW=l.filter(x=>x.status==='In Arbeit').length;
    const sum=l.filter(x=>x.status!=='Erledigt').reduce((s,x)=>s+(+x.est||0),0);
    return '<section class="group"><div class="gh"><h3 class="gt">'+esc(p.name)+'</h3><small>'+(nW?'<b class="wip">'+nW+' in Arbeit</b> · ':'')+'offen geschätzt '+eur(sum)+'</small></div><div class="list">'+(l.length?l.map(x=>{const w=x.status==='In Arbeit',late=x.status!=='Erledigt'&&!w&&x.year&&x.year<cur;
      return '<button class="item plan'+(x.status==='Erledigt'?' dim':'')+(w?' wip':'')+'" data-act="plan" data-id="'+x.id+'">'+planIcon(x.title)+'<span class="it"><strong>'+esc(x.title)+'</strong><small>'+(x.status==='Erledigt'?'Erledigt':w?'In Arbeit'+(x.year?' · geplant für '+x.year:''):(x.year?(late?'Überfällig, geplant ':'Geplant für ')+x.year:'Ohne Termin'))+(x.est?' · ca. '+eur(+x.est):'')+(x.act?' · bezahlt '+eur(+x.act):'')+'</small></span><span class="ir">'+(x.status==='Erledigt'?'<span class="pill paid">Erledigt</span>':w?'<span class="pill over">In Arbeit</span>':'<span class="pill '+(PRIO[x.prio]||'pending')+'">'+esc(x.prio||'–')+'</span>')+'</span></button>'}).join(''):'<div class="empty sm">Keine Maßnahmen geplant.</div>')+'</div></section>'}).join('');
}
function planDlg(id){if(!id&&!S.props.length){toast('Lege zuerst ein Objekt an.');return}const x=id?(S.plans||[]).find(p=>p.id===id):{propertyId:S.props[0]&&S.props[0].id,title:'',prio:'Mittel',year:+todayISO().slice(0,4)+1,est:'',act:'',status:'Geplant',note:''};
  const n=v=>v==null||v===''?'':String(v).replace('.',',');
  modal('<h3>'+(id?'Maßnahme bearbeiten':'Neue Maßnahme')+'</h3><label>Maßnahme<input id="f-ptitle" value="'+esc(x.title)+'"></label><div class="grid2"><label>Objekt<select id="f-pprop">'+S.props.map(p=>'<option value="'+p.id+'"'+sel(p.id===x.propertyId)+'>'+esc(p.name)+'</option>').join('')+'</select></label><label>Geplant für (Jahr)<input id="f-pyear" type="number" min="2000" max="2100" value="'+esc(x.year||'')+'"></label><label>Priorität<select id="f-pprio">'+['Hoch','Mittel','Niedrig'].map(v=>'<option'+sel(v===x.prio)+'>'+v+'</option>').join('')+'</select></label><label>Status<select id="f-pstat">'+['Geplant','In Arbeit','Erledigt'].map(v=>'<option'+sel(v===x.status)+'>'+v+'</option>').join('')+'</select></label><label>Kosten geschätzt (€)<input id="f-pest" inputmode="decimal" value="'+n(x.est)+'"></label><label>Kosten tatsächlich (€)<input id="f-pact" inputmode="decimal" value="'+n(x.act)+'"></label></div><label>Notiz<textarea id="f-pnote2" rows="2">'+esc(x.note)+'</textarea></label><div class="mact">'+(id?'<button class="danger" data-act="delPlan" data-id="'+id+'">Löschen</button>':'')+'<button data-act="close">Abbrechen</button><button class="primary" data-act="savePlan" data-id="'+(id||'')+'">Speichern</button></div>')}
function vReserve(){
  const r=S.reserve||{startYear:+todayISO().slice(0,4),yearly:0,target:0,special:{}};const yrs=[];let bal=0;
  for(let i=0;i<4;i++){const y=r.startYear+i,sp=+(r.special||{})[y]||0,cost=allImmoExp(y);const a=bal;bal=a+(+r.yearly||0)+sp-cost;yrs.push({y,a,sp,cost,e:bal})}
  const cy=+todayISO().slice(0,4),now=yrs.find(x=>x.y===cy)||yrs[0],pct=r.target?Math.max(0,Math.min(100,now.e/r.target*100)):0;
  return '<div class="h2row"><h3>Rücklagen</h3><button data-act="editReserve">Bearbeiten</button></div>'
  +'<section class="hero"><div class="hl">Rücklage Ende '+now.y+'</div><div class="hv num">'+eur(Math.round(now.e))+' <span>von '+eur(Math.round(r.target||0))+'</span></div><div class="meter"><i style="width:'+pct+'%"></i></div><div class="hsub">'+(now.e>=r.target?'<span class="pos">Ziel erreicht</span>':'<span class="muted">Noch '+eur(Math.round((r.target||0)-now.e))+' bis zum 10-Jahres-Puffer</span>')+'</div></section>'
  +'<section class="tiles3 two"><div><span>Einzahlung / Jahr</span><b class="num">'+eur(+r.yearly||0)+'</b></div><div><span>pro Monat</span><b class="num">'+eur(Math.round((+r.yearly||0)/12))+'</b></div></section>'
  +'<section class="card"><h3>Verlauf</h3><div class="elist">'+yrs.map(x=>'<div class="erow"><span><b>'+x.y+'</b><small>Start '+eur(Math.round(x.a))+' · + '+eur(+r.yearly||0)+(x.sp?' · Sonderzahlung '+eur(x.sp):'')+' · − Reparaturen '+eur(Math.round(x.cost))+'</small></span><span class="num '+(x.e<0?'neg':'')+'">'+eur(Math.round(x.e))+'</span></div>').join('')+'</div><p class="hint">Reparaturen werden automatisch aus den Ausgaben für die Immobilien abgezogen.</p></section>'
  +resUnits()+(r.note?'<p class="note">'+esc(r.note)+'</p>':'');
}
function reserveDlg(){const r=S.reserve||{startYear:+todayISO().slice(0,4),yearly:0,target:0,special:{}};
  modal('<h3>Rücklagen</h3><div class="grid2"><label>Start (Jahr)<input id="f-rstart" type="number" value="'+esc(r.startYear)+'"></label><label>Einzahlung pro Jahr (€)<input id="f-ryear" inputmode="decimal" value="'+esc(String(r.yearly||'').replace('.',','))+'"></label><label>Ziel (€)<input id="f-rtarget" inputmode="decimal" value="'+esc(String(Math.round(r.target||0)))+'"></label><label>Sonderzahlung im Jahr<input id="f-rspy" type="number" placeholder="z. B. 2027"></label><label>Sonderzahlung (€)<input id="f-rspv" inputmode="decimal"></label></div><label>Notiz<textarea id="f-rnote" rows="3">'+esc(r.note)+'</textarea></label><div class="mact"><button data-act="close">Abbrechen</button><button class="primary" data-act="saveReserve">Speichern</button></div>')}
function vInfos(){
  const today=todayISO();
  const fix=S.props.map(p=>{const l=(S.fixcosts||[]).filter(f=>f.propertyId===p.id);const y=fxYear(p.id);
    return '<details class="obj"><summary><span class="it"><strong>Fixkosten '+esc(p.name)+'</strong><small>'+eur(Math.round(y))+' im Jahr</small></span><span class="num big">'+eur(Math.round(y/12))+'<small> /Mt.</small></span></summary><div class="elist">'+l.map(f=>'<button class="erow ebtn" data-act="fixEdit" data-id="'+f.id+'"><span><b>'+esc(f.title)+'</b><small>'+eur(f.amount)+' '+(f.perYear===12?'monatlich':f.perYear===1?'jährlich':f.perYear+'× im Jahr')+fxLbl(f)+' · '+(f.unitId&&unitOf(f.unitId)?'nur '+esc(unitOf(f.unitId).name):'auf alle vermieteten verteilt')+'</small></span><span class="num">'+eur(Math.round(f.amount*f.perYear))+'<small class="pyr"> im Jahr</small> ›</span></button>').join('')+'</div><div class="form pad"><button data-act="addFix" data-id="'+p.id+'">+ Fixkosten</button></div></details>'}).join('');
  const dev=S.units.map(u=>{const L=(S.devices||[]).filter(d=>d.unitId===u.id);return '<details class="obj"><summary><span class="it"><strong>Geräte '+esc(unitLabel(u))+'</strong><small>'+(L.length?L.length+(L.length===1?' Eintrag':' Einträge'):'Noch keine – z. B. Herd, Boiler, Klimaanlage')+'</small></span><span class="chev">›</span></summary><div class="elist">'+L.map(d=>'<button class="erow ebtn" data-act="devEdit" data-id="'+d.id+'"><span><b>'+esc(d.name)+'</b></span><span class="num">'+esc(d.year)+' ›</span></button>').join('')+'</div><div class="form pad"><button data-act="addDev" data-id="'+u.id+'">+ Gerät</button></div></details>'}).join('');
  const met='';
  const tr=S.taxRate||{base:.7,rate:.12};
  const ren=S.props.map(p=>rendCard(p,tr,today)).join('');
  (S.notes||[]).forEach(n=>{if(!n.id)n.id=uid()});const notes=(S.notes||[]).map(n=>'<details class="obj"><summary><span class="it"><strong>'+esc(n.title)+'</strong></span><span class="chev">›</span></summary><p class="ntext">'+esc(n.text).replace(/\n/g,'<br>')+'</p><div class="form pad"><button class="small" data-act="editNote" data-id="'+n.id+'">Bearbeiten</button></div></details>').join('');
  return '<h3>Rendite</h3>'+(S.props.length?ren+'<p class="hint">Steuer gerechnet mit '+Math.round(tr.base*100)+' % der Miete × '+String(Math.round(tr.rate*1000)/10).replace('.',',')+' % · <button class="lnk" data-act="taxDlg">ändern</button>. Eine Schätzung, keine Steuerberatung.</p>':'<p class="hint">Lege zuerst ein Objekt an.</p>')
    +'<div class="h2row" style="margin-top:6px"><h3>Notizen & Unterlagen</h3><button class="small" data-act="editNote">+ Notiz</button></div>'+(notes||'<p class="hint">Hier notierst du z. B. Steuernummern, Ansprechpartner bei Behörden oder wo Unterlagen liegen.</p>');
}
function rendCard(p,tr,today){const price=(p.buy||[]).reduce((s,b)=>s+(+b.price||0),0)*(1-ownFrac(p));const rentM=S.units.filter(u=>u.propertyId===p.id&&(!u.end||u.end>=monthOf(today))).reduce((s,u)=>s+(+u.rent||0),0);
  const fixM=fxYear(p.id)/12,taxM=rentM*tr.base*tr.rate,net=rentM+S.units.filter(u=>u.propertyId===p.id&&(!u.end||u.end>=monthOf(today))).reduce((s,u)=>s+(+u.nk||0),0)-fixM-taxM;
  if(!price)return '<div class="rend"><div class="h2row"><b>'+esc(p.name)+'</b><button class="small" data-act="editProp" data-id="'+p.id+'">Kaufpreis eintragen</button></div><small class="hint">Ohne Kaufpreis kann die App keine Rendite rechnen.</small></div>';
  const br=rentM*12/price*100,nr=net*12/price*100,lv=nr<3?['neg','schwach','Unter 3 % netto: Das Geld wäre anderswo oft ähnlich gut angelegt. Prüfe Miete und Fixkosten.']:nr<5?['warn','solide','3–5 % netto: ein ordentlicher Wert für vermietete Wohnungen.']:['pos','gut','Über 5 % netto: ein guter Wert.'];
  const pct=v=>v.toFixed(1).replace('.',',')+' %';
  const V=pvalR(p),cr=V?net*12/V*100:null,lc=cr==null?lv:cr<3?['neg','schwach','Auf den heutigen Wert unter 3 % netto: Verkaufen und anders anlegen könnte ähnlich viel bringen.']:cr<5?['warn','solide','Auf den heutigen Wert 3–5 % netto: ein ordentlicher Wert für vermietete Wohnungen.']:['pos','gut','Auf den heutigen Wert über 5 % netto: ein guter Wert.'];
  return '<div class="rend"><div class="h2row"><b>'+esc(p.name)+'</b><span class="pill '+lc[0]+'">'+lc[1]+'</span></div>'+(V?'<div class="rnow"><div><span>Rendite heute</span><b class="'+lc[0]+'">'+pct(cr)+'</b><small>netto auf den heutigen Wert'+(ownFrac(p)?', ohne selbst genutzte Wohnung':'')+'</small></div><div><span>Auf den Kaufpreis</span><b>'+pct(nr)+'</b><small>netto, '+(ownFrac(p)?'vermieteter Anteil ':'Kauf ')+eur(Math.round(price))+'</small></div></div>':'')+mvalBtn(p)
    +'<div class="rgrid"><div><span>Brutto</span><b>'+pct(br)+'</b></div><div><span>Netto</span><b class="'+lv[0]+'">'+pct(nr)+'</b></div><div><span>Überschuss</span><b>'+eur(Math.round(net))+'<small>/Mt.</small></b></div><div><span>Amortisiert</span><b>'+(net>0?'ca. '+Math.round(price/(net*12))+' J.':'–')+'</b></div></div>'
    +'<small class="hint">Kaufpreis '+eur(Math.round(price))+' · Miete '+eur(rentM)+' · Fixkosten '+eur(Math.round(fixM))+' · Steuer ca. '+eur(Math.round(taxM))+' im Monat. '+lc[2]+'</small>'
    +(pvalR(p)?(()=>{const g=pvalR(p)-price,gp=g/price*100,cr=net*12/(pvalR(p))*100;return '<div class="kvs"><div class="kv"><span>Heutiger Wert'+(+p.value?(p.valueDate?' ('+monthLabel(p.valueDate)+')':''):' (geschätzt)')+'</span><b>'+eur(pvalR(p))+'</b></div><div class="kv"><span>Wertzuwachs seit Kauf</span><b class="'+(g>=0?'pos':'neg')+'">'+(g>=0?'+':'')+eur(Math.round(g))+' ('+(g>=0?'+':'')+gp.toFixed(0)+'\u00a0%)</b></div><div class="kv"><span>Netto-Rendite auf heutigen Wert</span><b>'+cr.toFixed(1).replace('.',',')+' %</b></div></div><small class="hint">Die Rendite auf den heutigen Wert zeigt, was dein Geld bringt, wenn du jetzt verkaufen könntest. Liegt sie deutlich unter der Kauf-Rendite, ist das Objekt vor allem im Wert gestiegen.</small>'})():'<small class="hint"><button class="lnk" data-act="editProp" data-id="'+p.id+'">Heutigen Wert eintragen</button> – dann siehst du Wertzuwachs und Rendite auf den aktuellen Wert.</small>')
    +creditRend(p,price,net)
    +rendUnits(p,price,fixM,tr,today)
    +'<details class="rhelp"><summary>Was bedeuten die Zahlen?</summary><p class="hint"><b>Brutto:</b> Jahresmiete geteilt durch Kaufpreis. <b>Netto:</b> nach Fixkosten und geschätzter Steuer. <b>Überschuss:</b> was im Monat übrig bleibt. <b>Amortisiert:</b> nach so vielen Jahren hat das Objekt den Kaufpreis wieder eingespielt. Kredite, Leerstand und Wertsteigerung sind nicht eingerechnet. Die Ampel-Grenzen (3 % und 5 %) sind übliche Faustregeln.</p></details></div>'}
function rendUnits(p,price,fixM,tr,today){const U=S.units.filter(u=>u.propertyId===p.id&&!u.own&&(!u.end||u.end>=monthOf(today)));if(U.length<2)return '';
  const byM=U.every(u=>+u.sqm>0),W=u=>byM?+u.sqm:(+u.rent||0),rentAll=U.reduce((s,u)=>s+W(u),0),own=U.reduce((s,u)=>s+(+u.buyShare||0),0),noOwn=U.filter(u=>!(+u.buyShare)),restRent=noOwn.reduce((s,u)=>s+W(u),0),rest=Math.max(0,price-own);
  const pct=v=>v.toFixed(1).replace('.',',')+' %';
  const rows=U.map(u=>{const r=+u.rent||0,share=rentAll?W(u)/rentAll:1/U.length,pr=+u.buyShare||(restRent?rest*W(u)/restRent:rest/Math.max(1,noOwn.length)),fx=fixM*share,tx=r*tr.base*tr.rate,net=r+(+u.nk||0)-fx-tx,nr=pr?net*12/pr*100:0,nv=pvalR(p)&&price&&pr?net*12/(pr/price*pvalR(p))*100:nr,c=nv<3?'neg':nv<5?'warn':'pos';
    if(!r)return '<div class="erow"><span><b>'+esc(u.name||unitLabel(u))+'</b><small>Nicht vermietet oder selbst genutzt'+(+u.sqm?' · '+String(+u.sqm).replace('.',',')+' m²':'')+'<br>Anteil Kaufpreis '+eur(Math.round(pr))+(pvalR(p)&&price?' · heutiger Wert anteilig '+eur(Math.round(pr/price*p.value)):'')+'<br>Fixkosten-Anteil '+eur(Math.round(fx))+'/Mt.</small></span><span class="num">–</span></div>';
    return '<div class="erow"><span><b>'+esc(u.name||unitLabel(u))+'</b><small>'+(u.tenant?esc(u.tenant)+' · ':'')+'Miete '+eur(r)+' · Anteil Kaufpreis '+eur(Math.round(pr))+(+u.buyShare?'':' (geschätzt)')+(pvalR(p)&&price?'<br>Heutiger Wert anteilig '+eur(Math.round(pr/price*p.value))+' · Netto darauf '+pct(net*12/(pr/price*p.value)*100):'')+(+u.sqm?'<br>'+String(+u.sqm).replace('.',',')+' m²'+(r?' · Miete '+(r/u.sqm).toFixed(2).replace('.',',')+' €/m²':''):'')+'<br>Überschuss '+eur(Math.round(net))+'/Mt. · Brutto '+(pr?pct(r*12/pr*100):'–')+(net>0&&pr?' · amortisiert ca. '+Math.round(pr/(net*12))+' J.':'')+'</small></span><span class="num '+c+'">'+(pvalR(p)&&price&&pr?pct(net*12/(pr/price*pvalR(p))*100):pr?pct(nr):'–')+'</span></div>'}).join('');
  return '<details class="rhelp"><summary>Pro Wohnung ('+U.length+')</summary><div class="elist kvs">'+rows+'</div><p class="hint">Kaufpreis'+(pvalR(p)?', heutiger Wert':'')+' und Fixkosten sind '+(byM?'nach Wohnfläche (m²)':'nach Miethöhe')+' auf die Wohnungen verteilt.'+(byM?'':' Trägst du bei allen Wohnungen die m² ein, verteilt die App nach Fläche.')+' '+(pvalR(p)?'Die Prozentzahl rechts ist die Rendite auf den heutigen Wert.':'Die Prozentzahl rechts bezieht sich auf den Kaufpreis.')+' Kennst du den echten Anteil einer Wohnung, trag ihn unter Wohnung → Bearbeiten → „Anteil am Kaufpreis“ ein.</p></details>'}
function taxDlg(){const tr=S.taxRate||{base:.7,rate:.12};const f=v=>String(Math.round(v*1000)/10).replace('.',',');
  modal('<h3>Steuer auf Mieteinnahmen</h3><p class="hint">Die App rechnet: Miete × versteuerter Anteil × Steuersatz. Nur eine Schätzung für die Rendite.</p><div class="form"><button class="small" data-act="taxPreset" data-v="hr">Kroatien (70 % × 12 %)</button><button class="small" data-act="taxPreset" data-v="de">Deutschland (100 % × 30 %)</button></div>'
    +'<div class="grid2"><label>Versteuerter Anteil (%)<input id="f-tb" inputmode="decimal" value="'+f(tr.base)+'"></label><label>Steuersatz (%)<input id="f-tr" inputmode="decimal" value="'+f(tr.rate)+'"></label></div>'
    +'<p class="hint">Kroatien: 30 % der Miete gelten pauschal als Kosten; der Satz hängt von deiner Gemeinde ab. Deutschland: Trage deinen persönlichen Grenzsteuersatz ein; der Anteil sinkt, wenn du Abschreibung und Werbungskosten berücksichtigst.</p>'
    +'<div class="mact"><button data-act="close">Abbrechen</button><button class="primary" data-act="taxSave">Speichern</button></div>')}
function noteDlg(id){const n=id?(S.notes||[]).find(x=>x.id===id):{title:'',text:''};
  modal('<h3>'+(id?'Notiz bearbeiten':'Neue Notiz')+'</h3><label>Titel<input id="f-nt" value="'+esc(n.title)+'" placeholder="z. B. Porezna uprava Pula"></label><label>Text<textarea id="f-nx" rows="6">'+esc(n.text)+'</textarea></label><div class="mact">'+(id?'<button class="danger" data-act="delNote" data-id="'+id+'">Löschen</button>':'')+'<button data-act="close">Abbrechen</button><button class="primary" data-act="saveNote" data-id="'+(id||'')+'">Speichern</button></div>')}
/* ---------- Konten ---------- */
function vKonten(){
  const groups=Object.keys(ACC_TYPES).map(k=>[k,accsVis().filter(a=>(a.type||'sonst')===k)]).filter(g=>g[1].length);
  return '<div class="h2row"><h2>Konten</h2><button class="primary" data-act="addAcc">+ Konto</button></div>'
  +'<div class="kline"><span>Guthaben gesamt</span><b class="num">'+eur(Math.round(accTotal()))+'</b></div>'+(creditTotal()>0?'<div class="kline"><span>Kredite</span><b class="num neg">−'+eur(Math.round(creditTotal()))+'</b></div><div class="kline"><span>Netto</span><b class="num">'+eur(Math.round(accTotal()-creditTotal()))+'</b></div>':'')
  +(groups.length?groups.map(([k,l])=>'<section class="group"><h3 class="gt">'+ACC_TYPES[k]+'</h3><div class="list" data-sort="accounts">'+l.map(a=>{const v=accValue(a);return '<button class="item bk" style="'+bankStyle(a)[1]+'" data-act="acc" data-id="'+a.id+'"><span class="blg" style="'+bankStyle(a)[2]+'">'+bankStyle(a)[0]+'</span><span class="it"><strong>'+esc(a.name)+'</strong><small>'+(v?'Stand '+dfmt(v.date)+(v.pend?' · inkl. '+eur(v.pend)+' von Hand, Bank hat noch nicht bestätigt':''):'Noch kein Stand')+'</small></span><span class="ir"><span class="num big">'+eur(v?v.value:0)+'</span></span></button>'}).join('')+'</div></section>').join(''):'<div class="empty">Noch kein Konto angelegt.</div>')
  +creditSection()+loanSection()
  +'<p class="hint">'+(S.bank&&S.bank.conns&&S.bank.conns.length?'Kontostände verbundener Banken kommen automatisch. Andere Konten antippen und den Stand eintragen.':'Tippe auf ein Konto, um den aktuellen Stand einzutragen.')+'<br><span>'+(S.accounts.length>1?'Zum Sortieren lange gedrückt halten und ziehen.':'')+'</span></p>';
}
const BANKS=[[/raiffeisen|\brba\b/i,'RBA','255,230,0','#ffe600','#1a1a1a'],[/\bdkb\b|kreditbank/i,'DKB','27,143,224','#1b8fe0','#fff'],[/santander/i,'S','236,0,0','#ec0000','#fff'],[/sparkasse/i,'S','255,0,0','#ff1a1a','#fff'],[/erste/i,'E','42,100,200','#2a64c8','#fff'],[/\bpbz\b|privredna/i,'PBZ','0,150,90','#00965a','#fff'],[/zaba|zagrebačka|zagrebacka/i,'Z','226,0,26','#e2001a','#fff'],[/paypal/i,'P','0,48,135','#003087','#fff'],[/otp/i,'OTP','82,174,50','#52ae32','#fff'],[/addiko/i,'A','0,160,175','#00a0af','#fff'],[/commerz/i,'C','255,204,0','#ffcc00','#1a1a1a'],[/deutsche bank/i,'DB','0,24,168','#0018a8','#fff'],[/\bing\b/i,'ING','255,98,0','#ff6200','#fff'],[/n26/i,'N26','54,161,139','#36a18b','#fff'],[/revolut/i,'R','90,100,255','#5a64ff','#fff']];
function bankStyle(a){const conn=(bk().conns||[]).find(c=>c.accounts.some(x=>x.accId===a.id));const txt=[a.name,a.bank,conn&&conn.aspsp&&conn.aspsp.name].filter(Boolean).join(' ');
  let m=BANKS.find(b=>b[0].test(txt));if(!m){if(a.type==='bar')m=[0,'€','61,220,151','#3ddc97','#0b2a1d'];else if(a.type==='depot')m=[0,'D','167,139,250','#a78bfa','#1a1033'];else m=[0,(a.name||'?').trim().slice(0,2).toUpperCase(),'144,153,173','#3a4252','#fff']}
  return [esc(m[1]),'border-color:rgba('+m[2]+',.45);background:linear-gradient(90deg,rgba('+m[2]+',.13),var(--surface) 70%)','background:'+m[3]+';color:'+m[4]]}
/* ---------- Kredite (Bankdarlehen) ---------- */
const creditOn=()=>{const v=S&&S.settings&&S.settings.credit;return v===true||(v==null&&(S.credits||[]).length>0)};
const creditOf=id=>(S.credits||[]).find(c=>c.id===id);
function creditProj(bal,r,pay){let m=0,ti=0;if(bal<=0.005)return {months:0,ti:0,never:false};while(bal>0.005&&m<720){const i=bal*r/12;if(pay<=i+0.005)return {months:null,ti:null,never:true};ti+=i;bal=bal+i-pay;m++}return {months:m,ti,never:m>=720&&bal>0.005}}
function creditCalc(c){const r=(+c.rate||0)/100,pay=+c.payment||0,d0=c.balanceDate||todayISO(),T=todayISO();let bal=+c.balance||0,mode='plan',n=0;
  const L=S.txs.filter(t=>t.creditId===c.id&&t.date>d0&&t.amount<0).sort((a,b)=>a.date.localeCompare(b.date));
  if(L.length){mode='tx';let last=d0;for(const t of L){const days=Math.max(0,(Date.parse(t.date)-Date.parse(last))/864e5);bal=bal+bal*r*days/365+t.amount;last=t.date;n++}}
  else{const [y0,m0,dd0]=d0.split('-').map(Number),[y1,m1,dd1]=T.split('-').map(Number);let k=(y1-y0)*12+(m1-m0)-(dd1<dd0?1:0);for(let i=0;i<k&&bal>0.005;i++){bal=bal+bal*r/12-pay;n++}}
  bal=Math.max(0,Math.round(bal*100)/100);const intM=bal*r/12,p=creditProj(bal,r,pay);
  return {bal,intM,tilM:Math.max(0,pay-intM),pay,r,mode,n,L,months:p.months,ti:p.ti,never:p.never,endYm:p.months!=null?addMonth(monthOf(T),p.months):''}}
const creditTotal=()=>creditOn()?(S.credits||[]).reduce((s,c)=>s+creditCalc(c).bal,0):0;
function creditHero(total){const d=creditTotal();return d>0?'<div class="hsub muted">Kredite −'+eur(Math.round(d))+' · Netto <b class="num">'+eur(Math.round(total-d))+'</b></div>':''}
function creditSection(){if(!creditOn())return '';const L=S.credits||[];
  return '<section class="group"><div class="h2row"><h3 class="gt">Kredite</h3><button class="small" data-act="creditAdd">+ Kredit</button></div>'
    +(L.length?'<div class="list">'+L.map(c=>{const x=creditCalc(c);return '<button class="item bk" style="border-color:rgba(255,107,107,.4);background:linear-gradient(90deg,rgba(255,107,107,.10),var(--surface) 70%)" data-act="credit" data-id="'+c.id+'"><span class="blg" style="background:#ff6b6b;color:#2a0a0a">%</span><span class="it"><strong>'+esc(c.name)+'</strong><small>Rate '+eur(x.pay)+' · '+(x.bal<=0?'abbezahlt':x.never?'Rate deckt die Zinsen nicht':'abbezahlt '+monthLabel(x.endYm))+'</small></span><span class="ir"><span class="num big neg">−'+eur(Math.round(x.bal))+'</span></span></button>'}).join('')+'</div>'
      :'<p class="hint">Trag deine Bankkredite ein, z. B. Immobilien- oder Autokredit. Die App rechnet Restschuld, Zins und Tilgung und zeigt dein Vermögen nach Abzug der Schulden.</p>')+'</section>'}
function creditDlg(id){const c=id?creditOf(id):{name:'',bank:'',principal:'',balance:'',balanceDate:todayISO(),rate:'',payment:'',fixedUntil:'',propertyId:'',keyword:''};const n=v=>v===''||v==null?'':String(v).replace('.',',');
  modal('<h3>'+(id?'Kredit bearbeiten':'Neuer Kredit')+'</h3><div class="grid2"><label>Bezeichnung<input id="f-cn" value="'+esc(c.name)+'" placeholder="z. B. Hauskredit"></label><label>Bank<input id="f-cb" value="'+esc(c.bank||'')+'"></label></div>'
    +'<div class="grid2"><label>Restschuld (€)<input id="f-cbal" inputmode="decimal" value="'+n(c.balance)+'"></label><label>Stand am<input id="f-cbd" type="date" value="'+esc(c.balanceDate||todayISO())+'"></label></div>'
    +'<div class="grid2"><label>Zinssatz (% im Jahr)<input id="f-cr" inputmode="decimal" value="'+n(c.rate)+'" placeholder="z. B. 3,5"></label><label>Rate im Monat (€)<input id="f-cp" inputmode="decimal" value="'+n(c.payment)+'"></label></div>'
    +'<div class="grid2"><label>Ursprüngliche Summe (€)<input id="f-cpr" inputmode="decimal" value="'+n(c.principal)+'" placeholder="optional"></label><label>Zinsbindung bis<input id="f-cfu" type="month" value="'+esc(c.fixedUntil||'')+'"></label></div>'
    +(immoOn()&&S.props.length?'<label>Gehört zu<select id="f-cprop"><option value="">Privat</option>'+S.props.map(p=>'<option value="'+p.id+'"'+sel(p.id===c.propertyId)+'>Immobilie: '+esc(p.name)+'</option>').join('')+'</select></label>':'')
    +'<label>Suchwort im Umsatz<input id="f-ckw" value="'+esc(c.keyword||'')+'" placeholder="optional, z. B. Darlehen 4711"></label><p class="hint">Restschuld und Stand findest du im Kontoauszug oder Jahresauszug der Bank. Mit dem Suchwort erkennt die App die Rate im Bankabruf und rechnet die Restschuld selbst weiter.</p>'
    +'<div class="mact">'+(id?'<button class="danger" data-act="creditDel" data-id="'+id+'">Löschen</button>':'')+'<button data-act="close">Abbrechen</button><button class="primary" data-act="creditSave" data-id="'+(id||'')+'">Speichern</button></div>')}
function creditDetail(id){const c=creditOf(id);if(!c)return;const x=creditCalc(c),p=propOf(c.propertyId);const kv=(l,v,cl)=>'<div class="kv"><span>'+l+'</span><b class="num '+(cl||'')+'">'+v+'</b></div>';
  modal('<div class="mhead"><div><h3>'+esc(c.name)+'</h3><small>'+esc([c.bank,p&&p.name].filter(Boolean).join(' · ')||'Kredit')+'</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div>'
    +'<div class="kvs">'+kv('Restschuld heute','−'+eur(x.bal),'neg')+kv('Rate im Monat',eur(x.pay))+kv('davon Zinsen',eur(Math.round(x.intM*100)/100))+kv('davon Tilgung',eur(Math.round(x.tilM*100)/100),'pos')
      +kv('Abbezahlt',x.bal<=0?'ja':x.never?'so nie':monthLabel(x.endYm)+' ('+(x.months>=24?Math.round(x.months/12)+' Jahre':zahl(x.months,'Monat','Monate'))+')')+(x.ti!=null?kv('Zinsen bis dahin',eur(Math.round(x.ti))):'')+(c.fixedUntil?kv('Zinsbindung bis',monthLabel(c.fixedUntil)):'')+'</div>'
    +(x.never?'<p class="hint neg">Die Rate ist nicht höher als die Zinsen. So wird der Kredit nie kleiner. Prüfe Zinssatz und Rate.</p>':'')
    +'<p class="hint">'+(x.mode==='tx'?'Gerechnet aus '+x.n+(x.n===1?' erkannten Rate':' erkannten Raten')+' seit '+dfmt(c.balanceDate)+'.':'Gerechnet nach Plan seit '+dfmt(c.balanceDate)+' (eine Rate pro Monat). Ordnest du die Raten im Umsatz diesem Kredit zu, rechnet die App mit den echten Zahlungen.')+' Kleine Abweichungen zur Bank sind normal. Korrigiere die Restschuld einmal im Jahr über „Bearbeiten“.</p>'
    +(x.bal>0&&!x.never?'<h3 class="gt lh">Sondertilgung</h3><div class="form"><input id="f-cx" inputmode="decimal" placeholder="Betrag, z. B. 5000"><button data-act="creditExtra" data-id="'+c.id+'">Berechnen</button></div><div id="cxout"></div>':'')
    +'<div class="mact">'+(x.L.length?'<button data-act="creditTx" data-id="'+c.id+'">Raten ansehen</button>':'')+'<button class="primary" data-act="creditEdit" data-id="'+c.id+'">Bearbeiten</button></div>')}
function creditRend(p,price,net){if(!creditOn())return '';const C=(S.credits||[]).filter(c=>c.propertyId===p.id);if(!C.length)return '';const X=C.map(creditCalc);
  const pay=X.reduce((s,x)=>s+x.pay,0),intM=X.reduce((s,x)=>s+x.intM,0),bal=X.reduce((s,x)=>s+x.bal,0),pr=C.reduce((s,c)=>s+(+c.principal||0),0),eq=pr?price-pr:0,cf=net-pay;
  return '<div class="kvs"><div class="kv"><span>Kreditrate im Monat</span><b class="num">'+eur(Math.round(pay))+'</b></div><div class="kv"><span>Überschuss nach Rate</span><b class="num '+(cf<0?'neg':'pos')+'">'+eur(Math.round(cf))+'</b></div><div class="kv"><span>Restschuld</span><b class="num neg">−'+eur(Math.round(bal))+'</b></div>'
    +(eq>0?'<div class="kv"><span>Eigenkapital eingesetzt</span><b class="num">'+eur(Math.round(eq))+'</b></div><div class="kv"><span>Rendite auf Eigenkapital</span><b class="num">'+((net-intM)*12/eq*100).toFixed(1).replace('.',',')+' %</b></div>':'')+'</div>'
    +'<small class="hint">'+(eq>0?'Rendite auf Eigenkapital: Überschuss minus Kreditzinsen, geteilt durch dein eigenes Geld im Objekt. Die Tilgung zählt nicht als Kosten, weil sie deine Schulden senkt.':pr?'Der Kredit ist so hoch wie der Kaufpreis oder höher, deshalb gibt es keine Eigenkapital-Rendite.':'Trag beim Kredit die ursprüngliche Summe ein, dann rechnet die App die Rendite auf dein Eigenkapital.')+'</small>'}
function creditAsk(){if(!S||locked||authOpen)return;S.settings=S.settings||{};if(S.settings.credit!=null)return;if((S.credits||[]).length){S.settings.credit=true;return}
  if(!$('#modal')||!$('#modal').hidden||BK_CB)return;
  modal('<h3>Hast du Kredite bei einer Bank?</h3><p class="hint">Dann zeigt die App unter Konten deine Restschuld, Zins und Tilgung und dein Vermögen nach Abzug der Schulden. Du kannst das später unter Mehr → Konto, Sicherheit & Backup ändern.</p><div class="mact"><button data-act="creditAsk" data-v="0">Nein</button><button class="primary" data-act="creditAsk" data-v="1">Ja</button></div>')}
/* ---------- Verliehenes Geld: von Hand ---------- */
function loanSection(){const LA=loans(),LO=LA.filter(o=>Math.abs(o.open)>=0.01),LD=LA.filter(o=>Math.abs(o.open)<0.01),LS=ui.showRepaid?LA:LO;
  return '<section class="group"><div class="h2row"><h3 class="gt">Verliehenes Geld</h3><button class="small" data-act="lendAdd">+ Verliehen</button></div>'
    +(LS.length?'<div class="list">'+LS.map(o=>'<button class="item loan" data-act="loanList" data-k="'+esc(nrm(o.p))+'"><span class="it"><strong>'+esc(o.p)+'</strong><small>'+(Math.abs(o.open)<0.01?'Komplett zurückgezahlt':o.open>0?'Schuldet dir noch':'Du schuldest')+' · '+o.l.length+(o.l.length===1?' Buchung':' Buchungen')+'</small></span><span class="ir"><span class="num big '+(Math.abs(o.open)<0.01?'pos':'')+'">'+eur(Math.abs(Math.round(o.open*100)/100))+'</span></span></button>').join('')+'</div>'
      :'<p class="hint">'+(LD.length?'Alles zurückgezahlt.':'Hast du jemandem Geld geliehen? Trag es hier ein, auch Bargeld. Die App merkt sich, was noch offen ist.')+'</p>')
    +(LD.length?'<button class="small link" data-act="toggleRepaid">'+(ui.showRepaid?'Zurückgezahlte ausblenden':'Zurückgezahlte anzeigen ('+LD.length+')')+'</button>':'')+'</section>'}
function loanDlg(k){const o=loans().find(x=>nrm(x.p)===k);if(!o){closeModal();return}const open=Math.round(o.open*100)/100;const l=o.l.slice().sort((a,b)=>b.date.localeCompare(a.date));
  modal('<div class="mhead"><div><h3>'+esc(o.p)+'</h3><small>'+(Math.abs(open)<0.01?'Komplett zurückgezahlt':open>0?'Schuldet dir noch '+eur(open):'Du schuldest '+eur(-open))+'</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div>'
    +'<div class="form"><button class="primary" data-act="lendBack" data-k="'+esc(k)+'">Rückzahlung eintragen</button><button data-act="lendMore" data-k="'+esc(k)+'">Weiter verliehen</button></div>'
    +'<div class="elist kvs">'+l.map(t=>'<div class="erow"><span><b>'+(t.amount<0?'Verliehen':'Zurückbekommen')+'</b><small>'+dfmt(t.date)+(t.src==='manual'?' · von Hand':accOf(t.accountId)?' · '+esc(accOf(t.accountId).name):'')+(t.purpose?' · '+esc(t.purpose):'')+'</small></span><span class="num '+(t.amount<0?'neg':'pos')+'">'+eur(Math.abs(t.amount))+(t.src==='manual'?' <button class="small link" data-act="lendDel" data-id="'+t.id+'" data-k="'+esc(k)+'" aria-label="Eintrag löschen">×</button>':'')+'</span></div>').join('')+'</div>')}
function lendDlg(kind,k){const o=k?loans().find(x=>nrm(x.p)===k):null;
  modal('<h3>'+(kind==='back'?'Rückzahlung eintragen':'Geld verliehen')+'</h3><label>Person<input id="f-lp" value="'+esc(o?o.p:'')+'"'+(o?' readonly':'')+' placeholder="Name"></label><div class="grid2"><label>Betrag (€)<input id="f-la" inputmode="decimal" value="'+(kind==='back'&&o&&o.open>0?String(Math.round(o.open*100)/100).replace('.',','):'')+'"></label><label>Datum<input id="f-ld" type="date" value="'+todayISO()+'"></label></div><label>Notiz<input id="f-ln" placeholder="optional, z. B. bar"></label>'
    +'<div class="mact"><button data-act="'+(k?'loanList':'close')+'" data-k="'+esc(k||'')+'">Abbrechen</button><button class="primary" data-act="lendSave" data-v="'+kind+'">Speichern</button></div>')}
function accDetail(id){
  const a=accOf(id);if(!a)return;const h=(a.history||[]).slice().sort((x,y)=>y.date.localeCompare(x.date));
  modal('<div class="mhead"><div><h3>'+esc(a.name)+'</h3><small>'+esc(ACC_TYPES[a.type]||'')+'</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div>'
  +'<div class="grid2"><label>Neuer Stand (€)<input id="f-val" inputmode="decimal" placeholder="z. B. 14.250,00"></label><label>Datum<input id="f-vdate" type="date" value="'+todayISO()+'"></label></div><button class="primary" data-act="addVal" data-id="'+a.id+'">Stand speichern</button>'
  +(h.length?'<div class="kvs">'+h.map((x,i)=>'<div class="kv"><span>'+dfmt(x.date)+'</span><b class="num">'+eur(x.value)+' <button class="small link" data-act="delVal" data-id="'+a.id+'" data-d="'+x.date+'" aria-label="Eintrag löschen">×</button></b></div>').join('')+'</div>':'')
  +(a.note?'<p class="note">'+esc(a.note)+'</p>':'')
  +'<div class="mact"><button class="danger" data-act="delAcc" data-id="'+a.id+'">Löschen</button><button data-act="editAcc" data-id="'+a.id+'">Umbenennen</button></div>');
}
function editAcc(id){const a=id?accOf(id):{name:'',type:'bank',note:''};
  modal('<h3>'+(id?'Konto bearbeiten':'Neues Konto')+'</h3><label>Name<input id="f-aname" value="'+esc(a.name)+'" placeholder="z. B. Sparkasse, Bitcoin, Bargeld"></label><label>Art<select id="f-atype">'+Object.entries(ACC_TYPES).filter(([k])=>k!=='krypto'||cryptoOn()||a.type==='krypto').map(([k,v])=>'<option value="'+k+'"'+sel(k===a.type)+'>'+v+'</option>').join('')+'</select></label><label>Bereich<select id="f-aarea">'+Object.entries(AREAS).map(([k,v])=>'<option value="'+k+'"'+sel(k===accArea(a))+'>'+v+'</option>').join('')+'</select></label>'+(id?'':'<label>Aktueller Stand (€)<input id="f-aval" inputmode="decimal"></label>')+'<label>IBAN (damit Auszüge automatisch dem Konto zugeordnet werden)<input id="f-aiban" value="'+esc(a.iban||'')+'"></label><label>Notiz<input id="f-anote" value="'+esc(a.note)+'"></label><div class="mact"><button data-act="close">Abbrechen</button><button class="primary" data-act="saveAcc" data-id="'+(id||'')+'">Speichern</button></div>')}
/* ---------- Mehr ---------- */
const MI={
 bank:'<path d="M3 10h18M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18M12 3l9 5H3z"/>',
 pen:'<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>',
 bell:'<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0"/>',
 wand:'<path d="M4 20 16 8M14 4v2M20 10h-2M18.5 5.5 17 7M15 3l1 1M21 9l-1-1"/>',
 file:'<path d="M14 3H6v18h12V7zM14 3v4h4M9 13h6M9 17h6"/>',
 lock:'<path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>',
 eye:'<path d="M3 12s4-6 9-6 9 6 9 6-4 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="3"/>',
 immo:'<path d="M4 21V5l8-3v19M12 21h8V9l-8-3M7 8h2M7 12h2M7 16h2M15 12h2M15 16h2"/>',
 globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
 user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
 cloud:'<path d="M7 18a4 4 0 0 1-.5-8A6 6 0 0 1 18 9a4.5 4.5 0 0 1 0 9zM9.5 13.5l2 2 3.5-4"/>',
 firma:'<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>',
 pct:'<path d="M6 18 18 6"/><circle cx="7.5" cy="7.5" r="2.2"/><circle cx="16.5" cy="16.5" r="2.2"/>',
 coin:'<circle cx="12" cy="12" r="9"/><path d="M10 7.5v9M10 7.5h3a2.2 2.2 0 0 1 0 4.4h-3M10 12h3.6a2.2 2.2 0 0 1 0 4.5H10"/>',
 add:'<path d="M14 3H6v18h12V7zM14 3v4h4M12 11v6M9 14h6"/>',
 dup:'<path d="M9 8h11v12H9zM5 16H4V4h11v1"/>'};
const mic=(k,c)=>'<span class="mic '+c+'"><svg viewBox="0 0 24 24" aria-hidden="true">'+(MI[k]||MI.file)+'</svg></span>';
const MEHR_SUB={bank:'Bankverbindungen',bills:'Rechnungen',remind:'Erinnerungen',rules:'Regeln & Kategorien',report:'Jahresbericht',acct:'Konto, Sicherheit & Backup'};
function mehrSub(){const s=(location.hash.split('/')[1]||'');return MEHR_SUB[s]?s:''}
const hm=t=>{const d=new Date(t);return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
function bkNextRun(){const H=(bkSched.hours||[9,14,18]).slice().sort((x,y)=>x-y),n=new Date();for(const h of H){if(n.getHours()<h)return String(h).padStart(2,'0')+':00'}return 'morgen '+String(H[0]).padStart(2,'0')+':00'}
function mehrStatus(){const b=bk(),n=b.conns.length,LI=loggedIn();let h='<section class="mstat">';
  if(bkReady()&&n){const errC=b.conns.filter(c=>c.err==='expired'||c.lastErr);
    h+='<a class="mstat-top" href="#mehr/bank">'+mic('bank','c1')+'<span><b>Bank · '+n+' verbunden</b><small>'+(b.lastFetch?'Zuletzt '+(new Date(b.lastFetch).toDateString()===new Date().toDateString()?'heute':dfmt(new Date(b.lastFetch).toISOString().slice(0,10)))+' '+hm(b.lastFetch)+(b.lastNew!=null?' · '+b.lastNew+' neu':''):'Noch nicht abgerufen')+'</small>'
      +(LI&&bkSched.active?'<small>Nächster Abruf '+bkNextRun()+'</small>':'')+(errC.length?'<small class="neg">'+esc(errC.map(c=>c.aspsp.name).join(', '))+': '+(errC.some(c=>c.err==='expired')?'neu verbinden':'Fehler beim letzten Abruf')+'</small>':'')+'</span><span class="chev">›</span></a>'}
  else if(LI&&!acct.bank)h+='';
  else h+='<a class="mstat-top" href="#mehr/bank">'+mic('bank','c1')+'<span><b>Bank verbinden</b><small>Umsätze kommen dann automatisch</small></span><span class="chev">›</span></a>';
  return h+'<div class="form"><button data-act="addManual" data-v="expense">+ Ausgabe</button><button data-act="addManual" data-v="income">+ Einnahme</button></div></section>'}
function vMehr(){const s=mehrSub();
  if(s)return '<div class="subhead"><a class="back" href="#mehr" aria-label="Zurück zu Mehr">‹</a><h2>'+MEHR_SUB[s]+'</h2></div>'+MEHR_P[s]();
  const rc=remindItems().length,b=bk();
  const row=(k,ic,c,t,x)=>'<a class="mrow" href="#mehr/'+k+'">'+mic(ic,c)+'<span>'+t+'</span>'+(x?'<em>'+x+'</em>':'')+'<span class="chev">›</span></a>';
  return '<h2>Mehr</h2>'+mehrStatus()+'<nav class="mlist">'
    +'<a class="mrow" href="#geld"'+(nwList().length?' data-act="nwGo"':'')+'>'+mic('file','c2')+'<span>Ausgaben & Umsätze</span>'+(nwList().length?'<em class="nwem">'+nwList().length+' neu</em>':'')+(S.txs.filter(t=>t.type==='open').length?'<em>'+S.txs.filter(t=>t.type==='open').length+' offen</em>':'')+'<span class="chev">›</span></a>'+row('bills','file','c1','Rechnungen',(S.bills||[]).filter(b=>b.status==='open').length||'')+row('remind','bell','c2','Erinnerungen',rc||'')+row('rules','wand','c3','Regeln & Kategorien',S.rules.length||'')
    +row('report','file','c4','Jahresbericht','')+row('acct','lock','c5','Konto, Sicherheit & Backup','')+'</nav>'}
const MEHR_P={
 bills:()=>billPage(),
 bank:()=>bkSection().replace('<h3>Bankverbindung</h3>','')+bkSchedInfo(),
 report:()=>'<section class="group"><p class="hint">Alle Zahlen eines Jahres als Datei, zum Ausdrucken oder für den Steuerberater.</p><button data-act="report">Jahresbericht erstellen</button></section>',
 remind:()=>remPage(),
 rules:()=>'<section class="group"><h3>Automatische Regeln</h3><p class="hint">Steht das Stichwort im Umsatz, wird er beim Abruf oder Hochladen automatisch einsortiert.</p><div class="list">'+S.rules.map((r,i)=>'<div class="item static"><span class="it"><strong>'+esc(r.keyword)+'</strong><small>'+esc(r.category)+(r.propertyId?' · '+esc((propOf(r.propertyId)||{}).name||''):'')+'</small></span><button class="ic" data-act="delRule" data-i="'+i+'" aria-label="Regel löschen">×</button></div>').join('')+'</div>'
  +'<div class="form"><input id="f-rkw" placeholder="Stichwort, z. B. REWE"><select id="f-rcat"><optgroup label="Ausgabe">'+S.cats.map(c=>'<option>'+esc(c)+'</option>').join('')+'</optgroup><optgroup label="Einnahme">'+S.icats.map(c=>'<option>'+esc(c)+'</option>').join('')+'</optgroup></select>'+(immoOn()?'<select id="f-rprop"><option value="">Privat</option>'+S.props.map(p=>'<option value="'+p.id+'">Immobilie: '+esc(p.name)+'</option>').join('')+'</select>':'')+'<button data-act="addRule">Regel hinzufügen</button></div></section>'+learnSection()
  +'<section class="group"><h3>Kategorien für Ausgaben</h3><div class="chips">'+S.cats.map((c,i)=>'<span class="chip">'+esc(c)+'<button data-act="delCat" data-i="'+i+'" aria-label="'+esc(c)+' entfernen">×</button></span>').join('')+'</div><div class="form"><input id="f-cat" placeholder="Neue Kategorie"><button data-act="addCat">Hinzufügen</button></div></section>',
 acct:()=>acctPage()
};
/* ---------- Formulare ---------- */
function editProp(id){const p=id?propOf(id):{name:'',address:'',country:tr('Kroatien'),value:'',valueNote:''};
  modal('<h3>'+(id?'Objekt bearbeiten':'Neues Objekt')+'</h3><label>Name<input id="f-name" value="'+esc(p.name)+'"></label><label>Adresse<input id="f-addr" value="'+esc(p.address)+'"></label><label>Land<input id="f-country" list="cl" value="'+esc(p.country)+'"></label><datalist id="cl"><option>Kroatien</option><option>Deutschland</option></datalist><div class="grid2"><label>Heutiger Wert (€, optional)<input id="f-pval" inputmode="decimal" value="'+(p.value?String(p.value).replace('.',','):'')+'" placeholder="z. B. Schätzung Makler"></label><label>Stand<input id="f-pvd" type="month" value="'+esc(p.valueDate||'')+'"></label></div><h3 class="gt lh">Objekt-Infos</h3><div class="grid2"><label>Baujahr<input id="f-pbuilt" inputmode="numeric" maxlength="4" value="'+esc(p.built||'')+'"></label><label>Kaufdatum<input id="f-pbdate" type="date" value="'+esc(p.buyDate||'')+'"></label><label>Fläche gesamt (m²)<input id="f-psqm" inputmode="decimal" value="'+(p.sqm?String(p.sqm).replace('.',','):'')+'" placeholder="'+(id&&pSqm(p)?esc(String(Math.round(pSqm(p)*100)/100).replace('.',',')):'')+'"></label></div><h3 class="gt lh">Kauf und Investitionen</h3><p class="hint">Für die Rendite. Z. B. Kauf 2015 und später ein Ausbau.</p>'+Array.from({length:Math.max(3,(p.buy||[]).length+1)},(_,i)=>i).map(i=>{const b=(p.buy||[])[i]||{};return '<div class="grid3"><label>Jahr<input id="f-by'+i+'" inputmode="numeric" value="'+esc(b.year||'')+'"></label><label>Betrag (€)<input id="f-bp'+i+'" inputmode="decimal" value="'+(b.price?String(b.price).replace('.',','):'')+'"></label><label>Was<input id="f-bw'+i+'" value="'+esc(b.what||(i?'':tr('Kauf')))+'"></label></div>'}).join('')+'<div class="mact">'+(id?'<button class="danger" data-act="delProp" data-id="'+id+'">Löschen</button>':'')+'<button data-act="close">Abbrechen</button><button class="primary" data-act="saveProp" data-id="'+(id||'')+'">Speichern</button></div>')}
function editUnit(id){
  if(!S.props.length){toast('Lege zuerst ein Objekt an.');return}
  const u=id?unitOf(id):{propertyId:S.props[0].id,name:'',tenant:'',rent:'',dueDay:5,iban:'',keywords:'',start:monthOf(todayISO()),end:'',deposit:'',contractEnd:'',noticeMonths:3,note:''};
  const n=v=>v===''||v==null||v===0?'':String(v).replace('.',',');
  modal('<h3>'+(id?'Einheit bearbeiten':'Neue Einheit')+'</h3><div class="grid2"><label>Objekt<select id="f-prop">'+S.props.map(p=>'<option value="'+p.id+'"'+sel(p.id===u.propertyId)+'>'+esc(p.name)+'</option>').join('')+'</select></label><label>Bezeichnung<input id="f-name" value="'+esc(u.name)+'"></label><label>Mieter<input id="f-tenant" value="'+esc(u.tenant)+'"></label><label>Miete / Monat (€)<input id="f-rent" inputmode="decimal" value="'+n(u.rent)+'"></label><label>Fällig am Tag<input id="f-due" type="number" min="1" max="28" value="'+esc(u.dueDay||5)+'"></label><label>Kaution (€)<input id="f-dep" inputmode="decimal" value="'+n(u.deposit)+'"></label><label>Vertrag bis<input id="f-cend" type="date" value="'+esc(u.contractEnd)+'"></label><label>Kündigungsfrist (Monate)<input id="f-notice" type="number" min="0" max="24" value="'+esc(u.noticeMonths||3)+'"></label><label>Verlängert sich um (Monate)<input id="f-renew" type="number" min="0" max="60" value="'+esc(u.renew||'')+'" placeholder="leer = endet"></label><label>Notiz zur Kaution<input id="f-depn" value="'+esc(u.depNote||'')+'"></label><label>Notariell beglaubigt?<select id="f-notar"><option value=""'+sel(!u.notar)+'>Unbekannt</option><option value="ja"'+sel(u.notar==='ja')+'>Ja</option><option value="nein"'+sel(u.notar==='nein')+'>Nein</option></select></label><label>Rücklage pro Monat (€)<input id="f-puf" inputmode="decimal" value="'+n(u.puffer)+'"></label><label>Miete ab<input id="f-start" type="month" value="'+esc(u.start)+'"></label><label>Mietende (leer = läuft)<input id="f-end" type="month" value="'+esc(u.end)+'"></label><label>IBAN des Mieters<input id="f-iban" value="'+esc(u.iban)+'"></label><label>Suchwort im Umsatz<input id="f-kw" value="'+esc(u.keywords)+'" placeholder="z. B. Nachname"></label></div><label>Notiz<textarea id="f-note" rows="2">'+esc(u.note)+'</textarea></label><label class="chk"><input type="checkbox" id="f-own"'+(u.own?' checked':'')+'> Selbst genutzt (keine Miete, zählt nicht zur Rendite)</label><label>Wohnfläche (m², optional)<input id="f-sqm" inputmode="decimal" value="'+n(u.sqm)+'"></label><label>Anteil am Kaufpreis (€, optional)<input id="f-bshare" inputmode="decimal" value="'+n(u.buyShare)+'" placeholder="leer = automatisch"></label><label style="grid-column:1/-1">Vertrag bei der Porezna gemeldet?<select id="f-rpo"><option value="ok"'+sel(u.rpo!=='open')+'>Ja, erledigt oder vom Notar</option><option value="open"'+sel(u.rpo==='open')+'>Nein, muss ich noch einreichen</option></select></label><p class="hint">Kroatien: Mietvertrag innerhalb von 8 Tagen über <a href="https://e-porezna.porezna-uprava.hr" target="_blank" rel="noopener">ePorezna</a> → Zahtjevi → RPO mit Vertrag als Anhang. Bei Beglaubigung oder Solemnisierung meldet der Notar ihn selbst.</p><div class="mact"><button data-act="close">Abbrechen</button><button class="primary" data-act="saveUnit" data-id="'+(id||'')+'">Speichern</button></div>');
}
function manualDlg(kind){
  const cats=(kind==='income'?S.icats:S.cats).slice();if(kind!=='income'&&firmaOn()&&!cats.includes('Firma'))cats.push('Firma');
  modal('<h3>'+(kind==='income'?'Einnahme':'Ausgabe')+' eintragen</h3><div class="grid2"><label>Datum<input id="f-date" type="date" value="'+todayISO()+'"></label><label>Betrag (€)<input id="f-amt" inputmode="decimal" placeholder="z. B. 120,00"></label><label>Kategorie<select id="f-ecat">'+cats.map(c=>'<option>'+esc(c)+'</option>').join('')+'</select></label>'+(kind==='income'||!(immoOn()&&S.props.length||firmaOn())?'':'<label data-for>Wofür<select id="f-eprop">'+forOpts('')+'</select></label>')+'</div><label>Auf welches Konto?<select id="f-macc"><option value="">Bar / ohne Konto</option>'+(S.accounts||[]).map(a=>'<option value="'+a.id+'">'+esc(a.name)+'</option>').join('')+'</select></label><p class="hint">Wählst du ein Konto, zählt der Betrag sofort im Kontostand mit. Kommt die Buchung später über die Bank, legt die App beide zusammen.</p><label>Beschreibung<input id="f-desc"></label><div class="mact"><button data-act="close">Abbrechen</button><button class="primary" data-act="saveManual" data-v="'+kind+'">Speichern</button></div>');
}
/* ---------- PDF ---------- */
const PDFJS='./lib/';
let pdfjsP=null;
function loadScript(src){return new Promise((res,rej)=>{const s=document.createElement('script');s.src=src;s.onload=res;s.onerror=()=>rej(new Error('load'));document.head.appendChild(s)})}
function loadPdfjs(){if(!pdfjsP)pdfjsP=loadScript(PDFJS+'pdf.worker.min.js').then(()=>loadScript(PDFJS+'pdf.min.js')).then(()=>{const L=window.pdfjsLib;L.GlobalWorkerOptions.workerSrc=PDFJS+'pdf.worker.min.js';return L});pdfjsP.catch(()=>{pdfjsP=null});return pdfjsP}
// shared: build lines from pdf.js textContent
async function pdfToLines(pdf){
  const out=[];
  for(let p=1;p<=pdf.numPages;p++){
    const page=await pdf.getPage(p);const tc=await page.getTextContent();
    const its=tc.items.filter(i=>i.str!==undefined&&i.str!=='').map(i=>({x:i.transform[4],y:i.transform[5],w:i.width,fs:Math.hypot(i.transform[2],i.transform[3])||10,s:i.str}));
    its.sort((a,b)=>b.y-a.y||a.x-b.x);
    const rows=[];
    for(const it of its){let r=rows.find(r=>Math.abs(r.y-it.y)<2.5);if(!r){r={y:it.y,items:[]};rows.push(r)}r.items.push(it)}
    rows.sort((a,b)=>b.y-a.y);
    for(const r of rows){
      r.items.sort((a,b)=>a.x-b.x);
      const cells=[];let cur=null;
      for(const it of r.items){
        if(cur){const gap=it.x-(cur.x2);
          if(gap>it.fs*1.2){cells.push(cur);cur=null}
          else{cur.t+=(gap>it.fs*0.28&&!/\s$/.test(cur.t)&&!/^\s/.test(it.s)?' ':'')+it.s;cur.x2=it.x+it.w;continue}}
        cur={x:it.x,x2:it.x+it.w,t:it.s};
      }
      if(cur)cells.push(cur);
      const cl=cells.map(c=>({x:Math.round(c.x),t:c.t.replace(/\s+/g,' ').trim()})).filter(c=>c.t);
      if(cl.length)out.push({page:p,cells:cl,text:cl.map(c=>c.t).join('  ')});
    }
  }
  return out;
}
/*PDFPARSE*/
function fixSpaced(s){let p;do{p=s;s=s.replace(/([ao123]) (?=[a-z0-9.,äöüß])/g,'$1')}while(s!==p);return s}
const pdfNum=s=>parseDE(String(s).replace(/\s+/g,''));
function cleanName(s){return s.replace(/\s+/g,' ').trim()}
function parseBankPdf(lines){
  const all=lines.map(l=>l.text).join('\n');
  if(/Deutsche Kreditbank/i.test(all))return pdfDKB(lines);
  if(/IZVADAK/i.test(all)&&/rba\.hr|Raiffeisen/i.test(all))return pdfRBA(lines);
  if(/SCFBDE|Santander|openbank|ALTER SALDO/i.test(all.replace(/ /g,'')))return pdfSAN(lines);
  return null;
}
function pdfDKB(lines){
  const out=[];let cur=null,start=null,end=null;
  const close=()=>{if(cur){const d=cur.desc;let name=(d[0]||'').replace(/\s\d{6,}.*$/,'').trim();cur.name=name||cur.kind;cur.purpose=(cur.kind+' · '+d.join(' ')).replace(/\s+/g,' ').trim();cur.iban='';delete cur.desc;delete cur.kind;out.push(cur);cur=null}};
  for(const l of lines){
    const c0=l.cells[0],t=l.text;let m;
    if((m=c0.t.match(/^(\d\d\.\d\d\.\d{4}) (.+)$/))&&l.cells.length>1){close();const amt=pdfNum(l.cells[l.cells.length-1].t);if(isNaN(amt))continue;cur={date:parseDate(m[1]),amount:amt,kind:m[2].trim(),desc:[]};continue}
    if((m=t.match(/^Kontostand am (\d\d\.\d\d\.\d{4}).*?(-?[\d.]+,\d\d)$/))){close();const v={date:parseDate(m[1]),value:pdfNum(m[2])};if(!start)start=v;else end=v;continue}
    if(cur&&c0.x>100&&c0.x<200)cur.desc.push(t);else close();
  }
  close();return {bank:'DKB',txs:out,start,end};
}
function pdfRBA(lines){
  const out=[];let cur=null,prev=null,start=null,end=null;
  const close=()=>{if(cur){cur.purpose=cur.desc.join(' ').replace(/\s+/g,' ').trim();delete cur.desc;out.push(cur);cur=null}};
  for(const l of lines){
    const t=l.text.replace(/\s+/g,' ').trim(),c0=l.cells[0];let m;
    if((m=t.match(/POČETNO STANJE (-?[\d,]+\.\d\d)\s*EUR/))){prev=pdfNum(m[1]);continue}
    if((m=t.match(/^(\d\d\.\d\d\.\d{4})\. (.*?) (-?[\d,]+\.\d\d) (-?[\d,]+\.\d\d)\s*EUR$/))){
      close();const amt=pdfNum(m[3]),bal=pdfNum(m[4]);let sign=1;
      if(prev!=null)sign=bal<prev-0.004?-1:1;else if(/isplata/i.test(t))sign=-1;
      if(start==null&&prev!=null)start={value:prev};
      prev=bal;cur={date:parseDate(m[1]),amount:sign*amt,name:cleanName(m[2]),iban:'',desc:[]};continue}
    if((m=t.match(/STANJE NA DAN (\d\d\.\d\d\.\d{4})\.? (-?[\d,]+\.\d\d)/))){close();end={date:parseDate(m[1]),value:pdfNum(m[2])};continue}
    if(cur&&c0.x>60&&c0.x<120){
      if(/^Referenca:/i.test(t))continue;
      const ib=t.match(/\b([A-Z]{2}\d{2}[A-Z0-9]{10,30})$/);
      if(ib){if(!cur.iban)cur.iban=ib[1];const rest=t.slice(0,-ib[1].length).trim();if(rest)cur.desc.push(rest);continue}
      cur.desc.push(t);continue}
    if(cur&&(c0.x<60))close();
  }
  close();return {bank:'RBA',txs:out,start,end};
}
function pdfSAN(lines){
  const L=lines.map(l=>({cells:l.cells.map(c=>({x:c.x,t:fixSpaced(c.t)}))})).map(l=>Object.assign(l,{text:l.cells.map(c=>c.t).join('  ')}));
  const all=L.map(l=>l.text).join('\n');
  let y1=+todayISO().slice(0,4),m1=12;const pm=all.match(/UMSÄTZE VOM\s*\d\d\.\d\d\.\d{4}\s*BIS\s*\d\d\.(\d\d)\.(\d{4})/);if(pm){m1=+pm[1];y1=+pm[2]}
  const out=[];let cur=null,start=null,end=null;
  const close=()=>{if(!cur)return;let d=cur.desc.join(' ').replace(/\s+/g,' ').trim();
    let m=d.match(/^(.*?\b(?:VON|AN))\s+(.*)$/);let kind=m?m[1]:'',rest=m?m[2]:d;
    let name=rest.replace(/\s*\d[\d ]{6,}.*$/,'').replace(/\s+(IBAN|EREF|MREF|SVWZ|CRED)\b.*$/,'').trim();
    const ib=d.match(/IBAN ([A-Z]{2}\d{2}[A-Z0-9]{10,30})/);cur.iban=ib?ib[1]:'';
    const sv=d.match(/SVWZ\+(.*)$/);let purpose=sv?sv[1]:rest;
    const shop=d.match(/Ihr Einkauf bei (.+?)(?:,? Inc\.?)?$/i);if(/paypal/i.test(name)&&shop)name='PayPal: '+shop[1].replace(/,\s*$/,'').trim();
    cur.name=name||kind;cur.purpose=((kind?kind+' · ':'')+purpose.replace(/^[\d ./A-Z]{6,}\/\.?\s*/,'')).trim();delete cur.desc;out.push(cur);cur=null};
  for(const l of L){
    const c0=l.cells[0],t=l.text;let m;
    if(/^\d\d\.\d\d\.$/.test(c0.t)&&l.cells.length>=3){close();
      const amtCell=l.cells.find(c=>c.x>150&&c.x<280),txtCell=l.cells.find(c=>c.x>=280);
      const amt=amtCell?pdfNum(amtCell.t):NaN;if(isNaN(amt))continue;
      const dd=+c0.t.slice(0,2),mm=+c0.t.slice(3,5);const yy=mm>m1?y1-1:y1;
      cur={date:iso(yy,mm,dd),amount:amt,desc:txtCell?[txtCell.t]:[]};continue}
    if((m=t.match(/^(-?[\d.]+,\d\d\s*-?)\s+(ALTER SALDO|NEUER SALDO)/))){close();const v=pdfNum(m[1]);if(m[2]==='ALTER SALDO')start={value:v};else end={value:v};continue}
    if(/ZWISCHENSALDO|ÜBERTRAG/.test(t))continue;
    if(cur&&c0.x>=280&&!/Wichtige Hinweise|SOLL-ZINSEN/.test(t)){cur.desc.push(t);continue}
    if(cur&&/SOLL-ZINSEN|Wichtige Hinweise/.test(t))close();
  }
  close();if(end&&!end.date){const pd=all.match(/Auszug-Datum\s*(\d\d\.\d\d\.\d{4})/);if(pd)end.date=parseDate(pd[1])}
  return {bank:'Santander',txs:out,start,end};
}
/*ENDPDFPARSE*/

const BANK_ACC={DKB:/dkb|kreditbank/,RBA:/rba|raiffeisen/,Santander:/santander/};
async function handlePdf(buf,name){
  toast('PDF wird gelesen …');
  let L;try{L=await loadPdfjs()}catch(e){toast('Der PDF-Leser konnte nicht geladen werden. Prüfe die Internetverbindung.');return}
  let lines;try{const pdf=await L.getDocument({data:new Uint8Array(buf),isEvalSupported:false}).promise;lines=await pdfToLines(pdf)}catch(e){toast('Die PDF konnte nicht gelesen werden.');return}
  if(!lines.length){toast('In der PDF ist kein Text. Ein eingescannter Auszug oder ein Foto geht leider nicht.');return}
  const r=parseBankPdf(lines);
  if(!r){toast('Diese Bank kennt die App noch nicht. Nimm stattdessen die CSV-Datei aus deinem Onlinebanking.');return}
  if(!r.txs.length){toast('In dieser PDF wurden keine Buchungen gefunden.');return}
  const flat=lines.map(l=>l.text).join(' ').replace(/\s+/g,'');const re=BANK_ACC[r.bank];const acc=(S.accounts.find(a=>a.iban&&flat.includes(a.iban))||S.accounts.find(a=>re&&re.test(nrm(a.name)))||{}).id||'';
  imp={file:name,pdf:r,acc};showImport();
}
function showPdfImport(){
  const r=imp.pdf,sum=r.txs.reduce((s,t)=>s+t.amount,0);
  const ok=r.start&&r.end?Math.abs(r.start.value+sum-r.end.value)<0.01:null;
  modal('<h3>Kontoauszug '+esc(r.bank)+'</h3><p class="hint">'+esc(imp.file)+'</p><label>Konto<select id="f-iacc"><option value="">Nicht angeben</option>'+S.accounts.filter(a=>a.type==='bank').map(a=>'<option value="'+a.id+'"'+sel(a.id===imp.acc)+'>'+esc(a.name)+'</option>').join('')+'</select></label><div id="imppv">'+impPreview()+'</div>'
  +(ok===true?'<p class="okline">✓ Alle Buchungen erkannt, die Summe passt zum Saldo auf dem Auszug.</p>':ok===false?'<p class="neg">Achtung: Die Summe passt nicht zum Saldo auf dem Auszug. Vielleicht fehlt eine Buchung.</p>':'')
  +(r.end&&r.end.value!=null?'<label class="chk"><input type="checkbox" id="f-setbal" checked> Kontostand '+eur(r.end.value)+(r.end.date?' vom '+dfmt(r.end.date):'')+' übernehmen</label>':'')
  +'<div class="mact"><button data-act="close">Abbrechen</button><button class="primary" data-act="doImport">Übernehmen</button></div>');
}
/* ---------- Import ---------- */
let imp=null;
async function handleFile(file){
  const buf=await file.arrayBuffer();let text;
  if(/\.pdf$/i.test(file.name)||file.type==='application/pdf'){await handlePdf(buf,file.name);return}try{text=new TextDecoder('utf-8',{fatal:true}).decode(buf)}catch(e){text=new TextDecoder('windows-1252').decode(buf)}
  const parsed=parseCSV(text);if(!parsed.data.length){toast('In der Datei wurden keine Zeilen gefunden.');return}
  const fn=nrm(file.name);const guess=(S.accounts.find(a=>a.type==='bank'&&fn.includes(nrm(a.name).split(/[\s(]/)[0]))||{}).id||ui.lastAcc||'';
  imp={file:file.name,parsed,map:guessCols(parsed.headers),acc:guess};showImport();
}
function altKey(t){return [t.date,(+t.amount).toFixed(2),nrm(t.purpose||'').replace(/\s+/g,' ').slice(0,120)].join('|')}
function altCounts(){const c={};S.txs.forEach(t=>{const k=altKey(t);c[k]=(c[k]||0)+1});return c}
function keyCounts(){const c={};S.txs.forEach(t=>{const k=t.key||txKey(t);c[k]=(c[k]||0)+1});return c}
const impList=()=>imp.pdf?imp.pdf.txs:rowsToTx(imp.parsed.data,imp.map);
function impPreview(){const list=impList(),ex=keyCounts(),ea=altCounts(),seen={},sa={};let neu=0,dup=0;list.forEach(t=>{const k=txKey(t),a=altKey(t);seen[k]=(seen[k]||0)+1;sa[a]=(sa[a]||0)+1;if((ex[k]||0)>=seen[k]||(t.purpose&&(ea[a]||0)>=sa[a]))dup++;else neu++});
  if(!list.length)return '<p class="neg">Es wurde keine Buchung erkannt. Öffne „Spalten prüfen“ und wähle Datum und Betrag.</p>';
  return '<section class="tiles3 two"><div><span>Neu</span><b class="num">'+neu+'</b></div><div><span>Schon vorhanden</span><b class="num">'+dup+'</b></div></section><div class="elist">'+list.slice(0,3).map(t=>'<div class="erow"><span><b>'+esc(t.name||'–')+'</b><small>'+dfmt(t.date)+' · '+esc(t.purpose.slice(0,50))+'</small></span><span class="num '+(t.amount<0?'neg':'pos')+'">'+eur(t.amount)+'</span></div>').join('')+'</div>'}
function showImport(){if(imp.pdf)return showPdfImport();
  const h=imp.parsed.headers,m=imp.map;const opt=(cur,none)=>'<option value="-1">'+none+'</option>'+h.map((x,i)=>'<option value="'+i+'"'+sel(cur===i)+'>'+esc(x||('Spalte '+(i+1)))+'</option>').join('');
  modal('<h3>Kontoauszug hochladen</h3><p class="hint">'+esc(imp.file)+'</p><label>Von welchem Konto?<select id="f-iacc"><option value="">Nicht angeben</option>'+S.accounts.filter(a=>a.type==='bank').map(a=>'<option value="'+a.id+'"'+sel(a.id===imp.acc)+'>'+esc(a.name)+'</option>').join('')+'</select></label><div id="imppv">'+impPreview()+'</div><details class="cols"><summary>Spalten prüfen</summary><div class="grid2"><label>Datum<select data-imp="date">'+opt(m.date,'–')+'</select></label><label>Betrag<select data-imp="amount">'+opt(m.amount,'–')+'</select></label><label>Verwendungszweck<select data-imp="purpose">'+opt(m.purpose,'keine')+'</select></label><label>IBAN Gegenseite<select data-imp="iban">'+opt(m.iban,'keine')+'</select></label><label>Soll/Haben<select data-imp="sign">'+opt(m.sign,'keine')+'</select></label></div><div class="hint">Name der Gegenseite</div><div class="chips">'+h.map((x,i)=>'<label class="chip"><input type="checkbox" data-imp="name" value="'+i+'"'+(m.names.includes(i)?' checked':'')+'> '+esc(x||('Spalte '+(i+1)))+'</label>').join('')+'</div></details><div class="mact"><button data-act="close">Abbrechen</button><button class="primary" data-act="doImport">Übernehmen</button></div>');
}
function dedupeExcel(tx){const m=tx.forMonth||monthOf(tx.date);const i=S.txs.findIndex(x=>x.src==='excel'&&x.type==='rent'&&x.unitId===tx.unitId&&x.forMonth===m);if(i>=0)S.txs.splice(i,1)}
function doImport(){
  const acc=$('#f-iacc').value;ui.lastAcc=acc;const list=impList(),ex=keyCounts(),ea=altCounts(),sa={},seen={};let added=0,dup=0,auto=0;
  const bused=new Set();
  for(const t of list){const k=txKey(t),ak=altKey(t);seen[k]=(seen[k]||0)+1;sa[ak]=(sa[ak]||0)+1;if((ex[k]||0)>=seen[k]||(t.purpose&&(ea[ak]||0)>=sa[ak])){dup++;continue}
    {const m=typeof bkFuzzy==='function'&&bkFuzzy(acc,t.amount,t.date,bused,y=>!!y.ebid&&!y.pdfMatched);if(m){bused.add(m.id);m.pdfMatched=1;dup++;continue}
     const mm=acc&&bkFuzzy(acc,t.amount,t.date,bused,y=>y.src==='manual'&&!y.ebid);if(mm){bused.add(mm.id);manMerge(mm,t,'');dup++;continue}}
    const tx={id:uid(),key:k,date:t.date,amount:t.amount,name:t.name,iban:t.iban,purpose:t.purpose,type:'open',unitId:'',propertyId:'',category:'',forMonth:'',accountId:acc};
    if(autoAssign2(tx)){auto++;if(tx.type==='rent')dedupeExcel(tx)}S.txs.push(tx);added++}
  const sb=$('#f-setbal');if(imp.pdf&&sb&&sb.checked&&acc&&imp.pdf.end){const ac=accOf(acc),d=imp.pdf.end.date||todayISO();balPut(ac,d,imp.pdf.end.value,true)}
  closeModal();ui.filter='open';ui.geld='umsaetze';saveUi();save();
  if(location.hash!=='#geld')location.hash='#geld';else render();
  toast(added+' neu, davon '+auto+' automatisch zugeordnet. '+zahl(dup,'war','waren')+' schon da.');
}
/* ---------- Aktionen ---------- */
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act,id=b.dataset.id,i=+b.dataset.i;const go=()=>{save();render()};
  switch(a){
  case 'close':closeModal();return;
  case 'confirmOk':{const f=pendingFn;pendingFn=null;winDone(f);return}
  case 'prevMonth':case 'nextMonth':ui.month=addMonth(ui.month,a==='prevMonth'?-1:1);saveUi();render();return;
  case 'yearPrev':case 'yearNext':ui.year+=a==='yearPrev'?-1:1;saveUi();render();return;
  case 'geld':ui.geld=b.dataset.v;saveUi();render();return;
  case 'goOpen':ui.geld='umsaetze';ui.filter='open';saveUi();return;
  case 'filter':ui.filter=b.dataset.v;ui.limit=100;saveUi();render();return;
  case 'showMore':ui.limit+=100;$('#txlist').innerHTML=txList();return;
  case 'pickFile':{const f=$('#f-file');f.value='';f.click();return}
  case 'unit':unitDetail(id);return;
  case 'addProp':editProp();return;case 'editProp':editProp(id);return;
  case 'addUnit':editUnit();return;case 'editUnit':editUnit(id);return;
  case 'acc':accDetail(id);return;case 'addAcc':editAcc();return;case 'editAcc':editAcc(id);return;
  case 'addManual':manualDlg(b.dataset.v);return;
  case 'saveManual':{const amt=parseDE($('#f-amt').value);if(isNaN(amt)||amt===0){toast('Bitte einen Betrag eingeben.');return}const inc=b.dataset.v==='income',fv=inc?'':($('#f-eprop')||{}).value||'',F=fv==='firma',ma=($('#f-macc')||{}).value||'';if(F)catFirma();
    S.txs.push({id:uid(),date:$('#f-date').value||todayISO(),amount:inc?Math.abs(amt):-Math.abs(amt),name:'Von Hand',purpose:$('#f-desc').value.trim(),iban:'',type:inc?'income':'expense',category:$('#f-ecat').value,propertyId:F?'':fv,unitId:'',forMonth:'',src:'manual',accountId:ma,...(F&&!isFirmaAcc(ma)?{biz:1}:{})});closeModal();go();toast(F?'Gespeichert. Die Ausgabe zählt bei der Firma.':'Gespeichert.');return}
  case 'saveAcc':{const name=$('#f-aname').value.trim();if(!name){toast('Bitte einen Namen eingeben.');return}
    const v={name,type:$('#f-atype').value,area:$('#f-aarea').value,note:$('#f-anote').value.trim(),iban:normIban($('#f-aiban').value)};
    if(id)Object.assign(accOf(id),v);else{const x=Object.assign({id:uid(),history:[]},v);const val=parseDE($('#f-aval').value);if(!isNaN(val))x.history.push({date:todayISO(),value:val});S.accounts.push(x)}
    closeModal();go();return}
  case 'addVal':{const val=parseDE($('#f-val').value);if(isNaN(val)){toast('Bitte einen Betrag eingeben.');return}const d=$('#f-vdate').value||todayISO();const ac=accOf(id);ac.history=(ac.history||[]).filter(h=>h.date!==d);ac.history.push({date:d,value:val});balYE(ac);save();render();accDetail(id);toast('Stand gespeichert.');return}
  case 'delVal':{const ac=accOf(id);ac.history=ac.history.filter(h=>h.date!==b.dataset.d);save();render();accDetail(id);return}
  case 'delAcc':{const ac=accOf(id);ask('Konto „'+ac.name+'“ löschen?','Löschen',()=>{S.accounts=S.accounts.filter(x=>x.id!==id);S.txs.forEach(t=>{if(t.accountId===id)t.accountId=''});go()});return}
  case 'saveProp':{const name=$('#f-name').value.trim();if(!name){toast('Bitte einen Namen eingeben.');return}const pvs=$('#f-pval').value.trim(),pv=pvs===''?0:parseDE(pvs);if(isNaN(pv)){toast('Heutiger Wert ist keine gültige Zahl.');return}
    const v={name,address:$('#f-addr').value.trim(),country:$('#f-country').value.trim(),value:pv,valueDate:$('#f-pvd').value||(pv?monthOf(todayISO()):''),valueNote:id?(propOf(id).valueNote||''):''};
    const bj=$('#f-pbuilt').value.trim(),qs=$('#f-psqm').value.trim(),qm=qs===''?0:parseDE(qs);if(bj&&!/^(1[5-9]|20)\d\d$/.test(bj)){toast('Baujahr bitte mit vier Ziffern, z. B. 2015.');return}if(isNaN(qm)||qm<0){toast('Fläche ist keine gültige Zahl.');return}
    Object.assign(v,{built:bj,buyDate:$('#f-pbdate').value,sqm:qm});
    const buy=[];for(let i=0;$('#f-by'+i);i++){const y=$('#f-by'+i).value.trim(),pr=$('#f-bp'+i).value.trim();if(!pr)continue;const n=parseDE(pr);if(isNaN(n)){toast('Betrag in Zeile '+(i+1)+' ist keine gültige Zahl.');return}buy.push({year:y,price:n,what:$('#f-bw'+i).value.trim()})}v.buy=buy;if(id)Object.assign(propOf(id),v);else S.props.push(Object.assign({id:uid()},v));closeModal();go();return}
  case 'saveUnit':{const name=$('#f-name').value.trim();if(!name){toast('Bitte eine Bezeichnung eingeben.');return}
    const num=s=>s.trim()===''?0:parseDE(s);const rent=num($('#f-rent').value),dep=num($('#f-dep').value);if(isNaN(rent)||isNaN(dep)){toast('Miete oder Kaution ist keine gültige Zahl.');return}
    const v={propertyId:$('#f-prop').value,name,tenant:$('#f-tenant').value.trim(),rent,deposit:dep,dueDay:Math.min(28,Math.max(1,parseInt($('#f-due').value,10)||5)),contractEnd:$('#f-cend').value,noticeMonths:parseInt($('#f-notice').value,10)||0,start:$('#f-start').value,end:$('#f-end').value,iban:normIban($('#f-iban').value),keywords:$('#f-kw').value.trim(),note:$('#f-note').value.trim(),rpo:$('#f-rpo').value,buyShare:num($('#f-bshare').value),sqm:num($('#f-sqm').value),renew:parseInt($('#f-renew').value,10)||0,depNote:$('#f-depn').value.trim(),notar:$('#f-notar').value,puffer:num($('#f-puf').value)||0,own:!!($('#f-own')&&$('#f-own').checked)};if(isNaN(v.sqm)){toast('Wohnfläche ist keine gültige Zahl.');return}if(isNaN(v.buyShare)){toast('Anteil am Kaufpreis ist keine gültige Zahl.');return}
    if(id){Object.assign(unitOf(id),v);rpoSync()}else S.units.push(Object.assign({id:uid()},v));closeModal();go();return}
  case 'delProp':{const p=propOf(id);ask('„'+p.name+'“ mit allen Einheiten löschen? Die Umsätze bleiben erhalten.','Löschen',()=>{const ids=S.units.filter(u=>u.propertyId===id).map(u=>u.id);S.txs.forEach(t=>{if(t.type==='rent'&&ids.includes(t.unitId)){t.type='open';t.unitId=''}if(t.propertyId===id)t.propertyId=''});S.units=S.units.filter(u=>u.propertyId!==id);S.props=S.props.filter(x=>x.id!==id);go()});return}
  case 'delUnit':{const u=unitOf(id);ask('„'+unitLabel(u)+'“ löschen? Zugeordnete Mieten werden wieder offen.','Löschen',()=>{S.txs.forEach(t=>{if(t.type==='rent'&&t.unitId===id){t.type='open';t.unitId=''}});S.units=S.units.filter(x=>x.id!==id);go()});return}
  case 'immo':ui.immo=b.dataset.v;saveUi();render();return;
  case 'plan':planDlg(id);return;case 'addPlan':planDlg();return;
  case 'savePlan':{const title=$('#f-ptitle').value.trim();if(!title){toast('Bitte die Maßnahme eingeben.');return}const num=s=>s.trim()===''?null:parseDE(s);
    const v={title,propertyId:$('#f-pprop').value,year:parseInt($('#f-pyear').value,10)||null,prio:$('#f-pprio').value,status:$('#f-pstat').value,est:num($('#f-pest').value),act:num($('#f-pact').value),note:$('#f-pnote2').value.trim()};
    S.plans=S.plans||[];if(id)Object.assign(S.plans.find(x=>x.id===id),v);else S.plans.push(Object.assign({id:uid()},v));closeModal();go();return}
  case 'delPlan':ask('Maßnahme löschen?','Löschen',()=>{S.plans=S.plans.filter(x=>x.id!==id);go()});return;
  case 'editReserve':reserveDlg();return;
  case 'saveReserve':{const r=S.reserve=S.reserve||{special:{}};r.startYear=parseInt($('#f-rstart').value,10)||r.startYear;const yv=parseDE($('#f-ryear').value);if(!isNaN(yv))r.yearly=yv;const tv=parseDE($('#f-rtarget').value);if(!isNaN(tv))r.target=tv;const sy=parseInt($('#f-rspy').value,10),sv=parseDE($('#f-rspv').value);r.special=r.special||{};if(sy&&!isNaN(sv))r.special[sy]=(+r.special[sy]||0)+sv;r.note=$('#f-rnote').value.trim();closeModal();go();return}
  case 'addFix':fixDlg(id);return;
  case 'addFixOld':modal('<h3>Fixkosten</h3><label>Bezeichnung<input id="f-ftitle" placeholder="z. B. Wasser Grundgebühr"></label><div class="grid2"><label>Betrag (€)<input id="f-famt" inputmode="decimal"></label><label>Wie oft<select id="f-fper"><option value="12">monatlich</option><option value="4">vierteljährlich</option><option value="1">jährlich</option></select></label></div><div class="mact"><button data-act="close">Abbrechen</button><button class="primary" data-act="saveFix" data-id="'+id+'">Speichern</button></div>');return;
  case 'saveFix':{const t=$('#f-ftitle').value.trim(),am=parseDE($('#f-famt').value);if(!t||isNaN(am)){toast('Bitte Bezeichnung und Betrag eingeben.');return}S.fixcosts=S.fixcosts||[];const fid=b.dataset.f,v={title:t,amount:am,perYear:+$('#f-fper').value,unitId:($('#f-funit')||{}).value||'',from:($('#f-ffrom')||{}).value||'',to:($('#f-fto')||{}).value||''};if(fid)Object.assign(S.fixcosts.find(x=>x.id===fid)||{},v);else S.fixcosts.push(Object.assign({id:uid(),propertyId:id},v));closeModal();go();return}
  case 'fixEdit':{const f=(S.fixcosts||[]).find(x=>x.id===id);if(f)fixDlg(f.propertyId,f.id);return}
  case 'delFix':{const f=S.fixcosts.find(x=>x.id===id);if(f)ask('Fixkosten „'+f.title+'“ löschen?','Löschen',()=>{S.fixcosts=S.fixcosts.filter(x=>x.id!==id);go()});return}
  case 'addDev':modal('<h3>Gerät</h3><div class="grid2"><label>Gerät<input id="f-dname" placeholder="z. B. Klimaanlage"></label><label>Gekauft (Jahr)<input id="f-dyear"></label></div><div class="mact"><button data-act="close">Abbrechen</button><button class="primary" data-act="saveDev" data-id="'+id+'">Speichern</button></div>');return;
  case 'saveDev':{const n=$('#f-dname').value.trim();if(!n){toast('Bitte das Gerät eingeben.');return}S.devices=S.devices||[];const did=b.dataset.d;if(did)Object.assign(S.devices.find(x=>x.id===did)||{},{name:n,year:$('#f-dyear').value.trim()});else S.devices.push({id:uid(),unitId:id,name:n,year:$('#f-dyear').value.trim()});closeModal();go();return}
  case 'devEdit':{const d=(S.devices||[]).find(x=>x.id===id);if(!d)return;modal('<h3>Gerät bearbeiten</h3><div class="grid2"><label>Gerät<input id="f-dname" value="'+esc(d.name)+'"></label><label>Gekauft (Jahr)<input id="f-dyear" value="'+esc(d.year||'')+'"></label></div><div class="mact"><button class="danger" data-act="delDev" data-id="'+d.id+'">Löschen</button><button data-act="close">Abbrechen</button><button class="primary" data-act="saveDev" data-id="'+d.unitId+'" data-d="'+d.id+'">Speichern</button></div>');return}
  case 'delDev':{const d=S.devices.find(x=>x.id===id);if(d)ask('Gerät „'+d.name+'“ löschen?','Löschen',()=>{S.devices=S.devices.filter(x=>x.id!==id);go()});return}
  case 'per':ui.per=b.dataset.v;saveUi();render();return;
  case 'hide':ui.hide=!ui.hide;saveUi();render();toast(ui.hide?'Beträge versteckt':'Beträge sichtbar');return;
  case 'payee':payeeOpen(b.dataset.n,b.dataset.d);return;
  case 'payeeStep':payeeStep(+b.dataset.v);return;
  case 'payeeMode':payeeMode(b.dataset.v);return;
  case 'catList':if(b.dataset.p)txListDlg('cat',b.dataset.p,b.dataset.c);return;
  case 'perList':txListDlg(b.dataset.k,b.dataset.p);return;
  case 'tipsSave':saveTips();return;
  case 'wishPlan':wishPlanDlg();return;
  case 'wishRate':if(b.dataset.from)ui.wrFrom=b.dataset.from;wishRateDlg();return;
  case 'wishInc':{S.wishInc=S.wishInc||{};S.wishInc[b.dataset.k]=b.dataset.v==='1';save();render();if(b.dataset.back==='src')wishSrcDlg(b.dataset.k);else wishRateDlg();return}
  case 'wishSrc':wishSrcDlg(b.dataset.k);return;
  case 'wishRateSave':{const v=$('#f-wr').value.trim();S.settings=S.settings||{};if(v==='')delete S.settings.saveRate;else{const n=parseDE(v);if(isNaN(n)){toast('Bitte einen gültigen Betrag eingeben.');return}S.settings.saveRate=n}save();render();if(ui.wrFrom==='amp'){closeModal();toast('Gespeichert.')}else wishPlanDlg();return}
  case 'wishAdd':wishDlg();return;case 'wishEdit':wishDlg(id);return;
  case 'wishMode':S.settings=S.settings||{};S.settings.saveMode=b.dataset.v;save();render();wishPlanDlg();return;
  case 'wishKeep':{S.wishKeep=S.wishKeep||[];const c=b.dataset.c,i=S.wishKeep.indexOf(c);if(i>=0)S.wishKeep.splice(i,1);else S.wishKeep.push(c);save();render();wishPlanDlg();return}
  case 'wishSave':{const F=wishForm(),t=F.title,p=F.price,sv=F.saved;if(!t){toast('Bitte eingeben, was du kaufen möchtest.');return}if(isNaN(p)||p<=0||isNaN(sv)||sv<0){toast('Bitte einen gültigen Betrag eingeben.');return}if(F.acc&&!F.acc.length){toast('Bitte mindestens ein Konto wählen.');return}
    S.wishes=S.wishes||[];let w=id&&S.wishes.find(x=>x.id===id);if(!w){w={id:uid()};S.wishes.push(w)}Object.assign(w,{title:t,price:p,saved:sv});if(F.how)w.how=F.how;else{delete w.how;if(F.acc)w.acc=F.acc;else delete w.acc}closeModal();go();toast('Gespeichert.');return}
  case 'wishDel':{const w=(S.wishes||[]).find(x=>x.id===id);if(w)ask('Wunsch „'+w.title+'“ löschen?','Löschen',()=>{S.wishes=S.wishes.filter(x=>x.id!==id);go()});return}
  case 'wishDone':{const w=(S.wishes||[]).find(x=>x.id===id);if(w)ask('„'+w.title+'“ gekauft? Der Wunsch verschwindet dann aus der Liste.','Ja, gekauft',()=>{w.done=true;go();toast('Glückwunsch! Wunsch erfüllt.')});return}
  case 'tipsCash':cashTips();return;
  case 'toggleRepaid':ui.showRepaid=!ui.showRepaid;saveUi();render();return;
  case 'loanList':loanDlg(b.dataset.k);return;
  case 'lendAdd':lendDlg('lend');return;case 'lendMore':lendDlg('lend',b.dataset.k);return;case 'lendBack':lendDlg('back',b.dataset.k);return;
  case 'lendSave':{const p=$('#f-lp').value.trim(),am=parseDE($('#f-la').value);if(!p){toast('Bitte einen Namen eingeben.');return}if(isNaN(am)||am<=0){toast('Bitte einen gültigen Betrag eingeben.');return}
    S.txs.push({id:uid(),date:$('#f-ld').value||todayISO(),amount:b.dataset.v==='back'?Math.abs(am):-Math.abs(am),name:p,person:p,purpose:$('#f-ln').value.trim(),iban:'',type:'loan',category:'',propertyId:'',unitId:'',forMonth:'',src:'manual'});save();render();loanDlg(nrm(p));toast('Gespeichert.');return}
  case 'lendDel':S.txs=S.txs.filter(t=>t.id!==id);save();render();loanDlg(b.dataset.k);return;
  case 'creditAdd':creditDlg();return;case 'creditEdit':creditDlg(id);return;case 'credit':creditDetail(id);return;
  case 'creditTx':{const c=creditOf(id);if(c)listDlg('Raten '+c.name,'',creditCalc(c).L,false);return}
  case 'creditSave':{const g=(x,dec)=>{const s=$(x).value.trim();return s===''?'':parseDE(s,dec)};const name=$('#f-cn').value.trim(),bal=g('#f-cbal'),rate=g('#f-cr',true),pay=g('#f-cp'),pr=g('#f-cpr');
    if(!name){toast('Bitte eine Bezeichnung eingeben.');return}if(bal===''||isNaN(bal)||bal<0){toast('Bitte die Restschuld eingeben.');return}if(rate===''||isNaN(rate)||rate<0||rate>30){toast('Bitte einen gültigen Zinssatz eingeben.');return}if(pay===''||isNaN(pay)||pay<=0){toast('Bitte die Monatsrate eingeben.');return}if(pr!==''&&isNaN(pr)){toast('Ursprüngliche Summe ist keine gültige Zahl.');return}
    const v={name,bank:$('#f-cb').value.trim(),balance:bal,balanceDate:$('#f-cbd').value||todayISO(),rate,payment:pay,principal:pr,fixedUntil:$('#f-cfu').value||'',propertyId:$('#f-cprop')?$('#f-cprop').value:(id?creditOf(id).propertyId||'':''),keyword:$('#f-ckw').value.trim()};
    S.credits=S.credits||[];S.settings=S.settings||{};S.settings.credit=true;let cid=id;if(id)Object.assign(creditOf(id),v);else{cid=uid();S.credits.push(Object.assign({id:cid},v))}save();render();creditDetail(cid);return}
  case 'creditDel':{if(!confirm(tr('Diesen Kredit löschen?')))return;S.credits=(S.credits||[]).filter(c=>c.id!==id);S.txs.forEach(t=>{if(t.creditId===id)t.creditId=''});closeModal();go();return}
  case 'creditExtra':{const c=creditOf(id),e=parseDE($('#f-cx').value);if(!c||isNaN(e)||e<=0){toast('Bitte einen Betrag eingeben.');return}const x=creditCalc(c),nb=Math.max(0,x.bal-e),q=creditProj(nb,x.r,x.pay);
    $('#cxout').innerHTML='<div class="kvs"><div class="kv"><span>Zinsen gespart</span><b class="num pos">'+eur(Math.round(x.ti-q.ti))+'</b></div><div class="kv"><span>Früher fertig</span><b class="num pos">'+(x.months-q.months)+(x.months-q.months===1?' Monat':' Monate')+'</b></div><div class="kv"><span>Neu abbezahlt</span><b class="num">'+(q.months?monthLabel(addMonth(monthOf(todayISO()),q.months)):'sofort')+'</b></div></div><p class="hint">Gerechnet mit gleicher Rate. Prüfe im Kreditvertrag, ob und wie viel Sondertilgung erlaubt ist und ob die Bank dafür eine Gebühr verlangt.</p>';return}
  case 'creditAsk':S.settings=S.settings||{};S.settings.credit=b.dataset.v==='1';closeModal();go();if(b.dataset.v==='1')toast('Kredite findest du unter Konten.');return;
  case 'toggleCrypto':S.settings=S.settings||{};S.settings.crypto=!cryptoOn();go();toast(cryptoOn()?'Krypto ist eingeschaltet. Du findest es unter Konten.':'Krypto ist ausgeblendet. Deine Daten bleiben gespeichert.');return;
  case 'toggleCredit':S.settings=S.settings||{};S.settings.credit=!creditOn();go();toast(creditOn()?'Kredite sind eingeschaltet. Du findest sie unter Konten.':'Kredite sind ausgeblendet. Deine Daten bleiben gespeichert.');return;
  case 'meter':meterDlg(id);return;
  case 'addMeterDev':meterDevDlg();return;case 'editMeterDev':meterDevDlg(id);return;
  case 'saveMeterDev':{S.meterDevs=S.meterDevs||[];const v={propertyId:$('#f-zp').value,kind:$('#f-zk').value,number:$('#f-zn').value.trim(),place:$('#f-zo').value.trim(),omm:$('#f-zomm').value.trim(),account:$('#f-zacc').value.trim(),code:$('#f-zcode').value.trim(),note:$('#f-znote').value.trim()};
    if(id)Object.assign(S.meterDevs.find(x=>x.id===id),v);else{const m=Object.assign({id:uid(),readings:[]},v);const fv=$('#f-zv').value.trim();if(fv)m.readings.push({date:$('#f-zd').value||todayISO(),value:fv});S.meterDevs.push(m)}closeModal();go();return}
  case 'delMeterDev':ask('Zähler mit allen Ständen löschen?','Löschen',()=>{S.meterDevs=S.meterDevs.filter(x=>x.id!==id);go()});return;
  case 'addReading':{const v=$('#f-rv').value.trim();if(!v){toast('Bitte einen Stand eingeben.');return}const m=S.meterDevs.find(x=>x.id===id),d=$('#f-rd').value||todayISO();m.readings=(m.readings||[]).filter(r=>r.date!==d);m.readings.push({date:d,value:v});save();render();meterDlg(id);toast('Stand gespeichert.');return}
  case 'delReading':ask('Stand vom '+dfmt(b.dataset.d)+' löschen?','Löschen',()=>{const m=S.meterDevs.find(x=>x.id===id);if(m)m.readings=m.readings.filter(r=>r.date!==b.dataset.d);go()});return;
  case 'reassignOpen':{let n=0;S.txs.forEach(t=>{if(t.type==='open'&&autoAssign2(t))n++});go();toast(n?zahl(n,'Umsatz','Umsätze')+' zugeordnet.':'Es passt keine Regel. Bitte von Hand zuordnen.');return}
  case 'remAll':remAllDlg();return;
  case 'remGo':{const v=b.dataset.v;if(v.startsWith('cl:')){clDlg(v.slice(3));return}closeModal(true);if(v.startsWith('bill:')){location.hash='#mehr/bills';return}if(v==='immo'){ui.immo='miete';saveUi();location.hash='#immo'}else if(v.startsWith('plan:')){ui.immo='plan';saveUi();location.hash='#immo';render();planDlg(v.slice(5))}return}
  case 'remDone':{const r=(S.reminders||[]).find(x=>x.id===id);if(!r)return;ask('„'+r.title+'“ als erledigt abhaken?','Abhaken',()=>{trashPush('rem',r);if(r.repeat==='yearly'||r.repeat==='monthly'){const o=r.date;r.date=remStep(r,o);if(+o.slice(8)>+r.date.slice(8))r.dom=r.dom||+o.slice(8)}else S.reminders=S.reminders.filter(x=>x.id!==id);closeModal();go();toast(r.repeat&&r.repeat!=='none'?'Erledigt. Nächster Termin: '+dfmt(r.date):'Erledigt. 5 Tage lang im Papierkorb unter Erinnerungen.')});return}
  case 'addRem':remDlg();return;
  case 'remAkte':remDlg(null,{propertyId:id});return;
  case 'nettoDlg':nettoDlg();return;
  case 'saveRem':{const t=$('#f-rt').value.trim();if(!t){toast('Bitte eingeben, woran erinnert werden soll.');return}S.reminders=S.reminders||[];const v={title:t,date:$('#f-rdt').value||todayISO(),repeat:$('#f-rrep').value,lead:isNaN(parseInt($('#f-rlead').value,10))?7:parseInt($('#f-rlead').value,10),time:($('#f-rtime')&&$('#f-rtime').value)||'09:00',alert:remAlertVal(),propertyId:($('#f-rprop')&&$('#f-rprop').value)||''};const ex=id&&S.reminders.find(x=>x.id===id);if(ex){if(ex.date!==v.date)delete ex.dom;Object.assign(ex,v)}else S.reminders.push(Object.assign({id:uid()},v));closeModal();go();if(v.alert!=='app'){if(!loggedIn())toast('Gespeichert. Für Mitteilungen aufs Handy melde dich unter Mehr → Konto an.');else if(!localStorage.getItem('djc-push')||(window.Notification&&Notification.permission!=='granted'))pushOn();else toast('Gespeichert. Du bekommst am '+dfmt(v.date)+' um '+v.time+' eine Mitteilung.')}return}
  case 'delRem':{const r=(S.reminders||[]).find(x=>x.id===id);if(!r)return;ask('Erinnerung „'+r.title+'“ wirklich löschen?','Löschen',()=>{trashPush('rem',r);S.reminders=S.reminders.filter(x=>x.id!==id);go();toast('Gelöscht. 5 Tage lang im Papierkorb unter Erinnerungen.')});return}
  case 'toggleImmo':S.settings=S.settings||{};S.settings.immo=!immoOn();go();toast(immoOn()?'Immobilien sind eingeschaltet.':'Immobilien sind ausgeblendet. Deine Daten bleiben gespeichert.');return;
  case 'immoAsk':S.settings=S.settings||{};S.settings.immo=b.dataset.v==='1';closeModal();go();setTimeout(creditAsk,500);return;
  case 'dupFind':txPairDlg();return;
  case 'dupDel':S.txs=S.txs.filter(t=>t.id!==id);save();render();txPairDlg();return;
  case 'dupKeep':S.dupOk=S.dupOk||[];S.dupOk.push(b.dataset.k);save();render();txPairDlg();return;
  case 'taxDlg':taxDlg();return;
  case 'taxPreset':{const v=b.dataset.v==='de'?[100,30]:[70,12];$('#f-tb').value=v[0];$('#f-tr').value=v[1];return}
  case 'taxSave':{const bs=parseDE($('#f-tb').value,true),rt=parseDE($('#f-tr').value,true);if(isNaN(bs)||isNaN(rt)||bs<0||bs>100||rt<0||rt>60){toast('Bitte gültige Prozentwerte eingeben.');return}S.taxRate={base:bs/100,rate:rt/100};closeModal();go();return}
  case 'editNote':noteDlg(id);return;
  case 'saveNote':{const t=$('#f-nt').value.trim(),x=$('#f-nx').value;if(!t){toast('Bitte einen Titel eingeben.');return}S.notes=S.notes||[];if(id)Object.assign(S.notes.find(n=>n.id===id),{title:t,text:x});else S.notes.push({id:uid(),title:t,text:x});closeModal();go();return}
  case 'delNote':{const n=(S.notes||[]).find(x=>x.id===id);if(n)ask('Notiz „'+n.title+'“ löschen?','Löschen',()=>{S.notes=S.notes.filter(x=>x.id!==id);go()});return}
  case 'docAdd':docPick(id);return;case 'docSave':docSave();return;case 'docOpen':docOpen(id);return;case 'docDel':docDel(id);return;
  case 'delLearn':ask('Zuordnung für „'+learnLabel(b.dataset.k)+'“ vergessen?','Vergessen',()=>{if(S.learn)delete S.learn[b.dataset.k];go()});return;
  case 'toggleRemind':S.settings=S.settings||{};S.settings.remind=S.settings.remind===false;go();return;
  case 'checklist':clDlg(id);return;
  case 'clKind':clDlg(id,b.dataset.v);return;
  case 'clReset':{const u=unitOf(id),f=()=>{u.cl=null;go()};if(u.cl&&Object.keys(u.cl.done||{}).length)ask('Alle Haken dieser Liste entfernen?','Zurücksetzen',f);else{f();clDlg(id)}return}
  case 'pickReceipt':{const f=$('#f-receipt');f.value='';f.click();return}
  case 'recCancel':rec=null;closeModal();return;
  case 'recAttach':{const t=S.txs.find(x=>x.id===id);if(t&&rec){if(!rec.assetId){toast('Das Foto wird noch gespeichert, bitte kurz warten.');return}t.receipt=rec.assetId;if(!t.category&&t.type==='expense')t.category=$('#f-bcat').value;if(t.biz||isFirmaAcc(t.accountId))filMark(t,rec.pdf||rec.file)}rec=null;closeModal();go();toast('Beleg angehängt.');return}
  case 'recSave':{const amt=parseDE($('#f-bamt').value);if(isNaN(amt)||!amt){toast('Bitte den Betrag eintragen.');return}const ven=$('#f-bven').value.trim(),u=$('#f-bunit').value;let pid=$('#f-bprop').value;const F=pid==='firma';if(F){pid='';catFirma()}else if(u&&!pid)pid=(unitOf(u)||{}).propertyId||'';
    const T0={id:uid(),date:$('#f-bdate').value||todayISO(),amount:-Math.abs(amt),name:ven||'Beleg',purpose:[$('#f-bdesc').value.trim(),u&&!F?unitLabel(unitOf(u)):''].filter(Boolean).join(' · '),iban:'',type:'expense',category:$('#f-bcat').value,propertyId:pid,unitId:'',forMonth:'',src:'receipt',receipt:rec&&rec.assetId||'',...(F?{biz:1}:{})};S.txs.push(T0);if(F)filMark(T0,rec&&(rec.pdf||rec.file));
    rec=null;closeModal();go();toast(!F?'Ausgabe mit Beleg gespeichert.':T0.fil&&filNew()?'Beleg gespeichert. Er zählt bei der Firma und kommt in Google Drive in den '+monthLabel(T0.date)+'.':'Beleg gespeichert. Die Ausgabe zählt bei der Firma.');return}
  case 'receiptView':receiptView(id);return;
  case 'report':modal('<h3>Jahresbericht</h3><p class="hint">Mieten, Ausgaben und Ergebnis pro Objekt, weitere Einnahmen, private Ausgaben und Kontostände. Die Datei öffnest du im Browser und speicherst sie über „Drucken“ als PDF.</p><label>Jahr<select id="f-ry">'+[...new Set(S.txs.map(t=>t.date.slice(0,4)).concat(todayISO().slice(0,4)))].sort().reverse().map(y=>'<option'+sel(+y===+todayISO().slice(0,4))+'>'+y+'</option>').join('')+'</select></label><div class="mact"><button data-act="close">Abbrechen</button><button class="primary" data-act="saveReport">Bericht speichern</button></div>');return;
  case 'saveReport':saveReport();return;
  case 'unlock':unlock();return;
  case 'saveOwner':S.settings.owner=$('#f-owner').value.trim();closeModal();go();toast('Gespeichert.');return;
  case 'toggleLock':{(async()=>{if(S.settings.lock){S.settings.lock='';go();toast('Sperre ausgeschaltet.');return}if(!await lockAvailable()){toast('Dein Gerät bietet keinen Fingerabdruck für Web-Apps an.');return}try{await lockEnable();render();toast('Sperre eingeschaltet.')}catch(e){toast('Einrichten abgebrochen.')}})();return}
  case 'doImport':doImport();return;
  case 'addCat':{const v=$('#f-cat').value.trim();if(!v){toast('Bitte einen Namen eingeben.');return}if(S.cats.some(c=>nrm(c)===nrm(v))){toast('Diese Kategorie gibt es schon.');return}S.cats.push(v);go();toast('Kategorie hinzugefügt.');return}
  case 'delCat':{const c=S.cats[i];ask('Kategorie „'+c+'“ entfernen?','Entfernen',()=>{S.cats.splice(i,1);go()});return}
  case 'addRule':{const k=$('#f-rkw').value.trim();if(!k){toast('Bitte ein Stichwort eingeben.');return}S.rules.push({keyword:k,category:$('#f-rcat').value,propertyId:($('#f-rprop')||{}).value||''});let n=0;S.txs.forEach(t=>{if(t.type==='open'&&autoAssign2(t))n++});go();toast(n?zahl(n,'offener Umsatz','offene Umsätze')+' zugeordnet.':'Regel gespeichert.');return}
  case 'delRule':{const r=S.rules[i];if(r)ask('Regel „'+r.keyword+'“ löschen?','Löschen',()=>{S.rules=S.rules.filter(x=>x!==r);go()});return}
  case 'copyBackup':{(async()=>{let rc={};try{rc=await idbAll(RC)}catch(e){}dlBlob(new Blob([JSON.stringify({app:'DJ Capital',date:todayISO(),state:S,receipts:rc})],{type:'application/json'}),'DJ-Capital-Backup-'+todayISO()+'.json');S.settings=S.settings||{};S.settings.lastBackup=todayISO();save();render();toast('Backup gespeichert. Hebe die Datei gut auf.')})();return}
  case 'restoreDlg':modal('<h3>Backup einspielen</h3><p class="hint">Das ersetzt alle jetzigen Daten. Wähle eine Backup-Datei oder füge den Backup-Text aus der alten Version ein.</p><input type="file" id="f-bkfile" accept=".json,application/json,text/plain"><textarea class="big" id="f-bk" placeholder="Oder Backup-Text hier einfügen"></textarea><div class="mact"><button data-act="close">Abbrechen</button><button class="primary" data-act="restoreOk">Wiederherstellen</button></div>');return;
  case 'restoreOk':{(async()=>{try{const f=$('#f-bkfile').files[0];const txt=f?await f.text():$('#f-bk').value;let x=JSON.parse(txt);let rc=null;if(x&&x.state&&x.app){rc=x.receipts;x=x.state}if(!x||!Array.isArray(x.props))throw 0;S=migrate(x);S.settings=S.settings||{remind:true};if(rc)for(const k of Object.keys(rc))await idbSet(RC,k,rc[k]);await doSave();closeModal();render();toast('Backup eingespielt.')}catch(err){toast('Das ist kein gültiges Backup.')}})();return}
  }
});
document.addEventListener('change',e=>{if(e.target&&e.target.id==='f-lang'){setLang(e.target.value);return}
  const t=e.target;
  if(t.id==='f-file'){if(t.files&&t.files[0]){closeModal(true);FILEQ=[...t.files].slice(1);FILEN=t.files.length;handleFile(t.files[0])}return}
  if(t.id==='f-receipt'){if(t.files&&t.files[0]){closeModal(true);handleReceipt(t.files[0])}return}
  if(t.dataset.xr){const tx=S.txs.find(x=>x.id===t.dataset.xr);if(tx){if(t.checked)delete tx.xr;else tx.xr=true;save();render();wishSrcDlg(t.dataset.k,true)}return}
  if(t.dataset.cl){const u=unitOf(t.dataset.id),k=t.dataset.k;if(!u.cl||u.cl.kind!==k)u.cl={kind:k,started:todayISO(),done:{}};if(t.checked)u.cl.done[t.dataset.cl]=todayISO();else delete u.cl.done[t.dataset.cl];save();clDlg(u.id,k);return}
  if(t.dataset.imp){const k=t.dataset.imp;if(k==='name')imp.map.names=[...document.querySelectorAll('[data-imp=name]')].filter(x=>x.checked).map(x=>+x.value);else imp.map[k]=+t.value;$('#imppv').innerHTML=impPreview();return}
  if(t.dataset.tx){const tx=S.txs.find(x=>x.id===t.dataset.tx);if(!tx)return;
    if(t.dataset.f==='assign'){let v=t.value;tx.unitId='';tx.forMonth='';tx.creditId='';delete tx.dep;if(v.startsWith('rentdep:')){const u=unitOf(v.slice(8));v='rent:'+v.slice(8);if(u&&tx.amount>uDue(u)+0.005)tx.dep=Math.round((tx.amount-uDue(u))*100)/100;else{toast('Der Betrag ist nicht höher als die Miete, also keine Kaution enthalten.')}}if(!v.startsWith('exp:'))tx.propertyId='';tx.category='';
      if(v.startsWith('cr:')){const c=creditOf(v.slice(3));tx.type='expense';tx.category='Kredit & Zinsen';tx.creditId=c?c.id:'';tx.propertyId=(c&&c.propertyId)||''}else
      if(v.startsWith('rent:')){tx.type='rent';tx.unitId=v.slice(5);tx.forMonth=monthOf(tx.date);dedupeExcel(tx)}else if(v.startsWith('exp:')){tx.type='expense';tx.category=v.slice(4)}else if(v.startsWith('inc:')){tx.type='income';tx.category=v.slice(4)}else{tx.type=v;if(v==='loan'&&!tx.person)tx.person=(tx.name||'').replace(/^PayPal: /,'')}
      const more=learnFrom(tx);if(more)toast('Gemerkt. '+more+(more===1?' weiterer offener Umsatz':' weitere offene Umsätze')+' von diesem Empfänger wurde'+(more===1?'':'n')+' gleich mit zugeordnet.');
      save();if(t.closest('#modal')){render();winRefresh();if(!more)toast('Gespeichert.');return}if(ui.filter==='open'&&tx.type==='expense'&&immoOn()&&!tx.propertyId&&S.props.length){KEEP_TX=tx.id;$('#txlist').innerHTML=txList();toast('Gehört das zu einer Immobilie? Dann rechts das Objekt wählen.')}else if(ui.filter==='open'&&tx.type!=='open'){t.closest('.tx').classList.add('done');setTimeout(render,450)}else if(more)render();else $('#txlist').innerHTML=txList();return}
    if(t.dataset.f==='propertyId'){if(t.value==='firma'){tx.biz=1;tx.propertyId='';tx.unitId='';catFirma();if(tx.receipt)filMark(tx);if(tx.type==='open'){tx.type='expense';tx.category='Firma'}save();if(!t.closest('#modal'))render();return}delete tx.biz}
    const old=tx[t.dataset.f];tx[t.dataset.f]=t.value;
    if(t.dataset.f==='propertyId'&&tx.type==='expense'){const k=learnKey(tx);if(k){S.learn=S.learn||{};const v={t:'expense',c:tx.category||''};if(tx.propertyId)v.p=tx.propertyId;S.learn[k]=v;
      S.txs.forEach(o=>{if(o!==tx&&o.type==='expense'&&(o.category||'')===(tx.category||'')&&(o.propertyId||'')===(old||'')&&learnKey(o)===k)o.propertyId=tx.propertyId})}}
    save()}
});
document.addEventListener('input',e=>{if(e.target.id==='txq'){ui.q=e.target.value;ui.limit=100;saveUi();$('#txlist').innerHTML=txList()}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#modal').hidden)closeModal()});
document.addEventListener('keydown',e=>{const t=e.target;if((e.key==='Enter'||e.key===' ')&&t&&t.matches&&t.matches('[role="button"][data-act]:not(button)')&&!/^(taxSim|fyChart)$/.test(t.dataset.act)){e.preventDefault();t.click()}});
{let downOnBg=false;$('#modal').addEventListener('pointerdown',e=>{downOnBg=e.target.id==='modal'});$('#modal').addEventListener('click',e=>{if(e.target.id==='modal'&&downOnBg)closeModal();downOnBg=false})}
window.addEventListener('hashchange',()=>{render();window.scrollTo(0,0)});
let S0=null;(async()=>{S=await loadState();applyLang();mig11();S.txs.forEach(t=>{if(t.type==='open')autoAssign2(t)});if(needAuth())showAuth('login');else if(S.settings.lock&&!recentUnlock())showLock();else{render();runGo()}try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(e){}})();
try{const y=+sessionStorage.getItem('scrollY');if(y)window.scrollTo(0,y);sessionStorage.removeItem('scrollY')}catch(e){}

/* ---------- Sprachen: [Deutsch, English, Hrvatski] ---------- */
const I18N=[
['Übersicht','Overview','Pregled'],['Ausgaben','Expenses','Troškovi'],['Immobilien','Properties','Nekretnine'],['Konten','Accounts','Računi'],['Mehr','More','Više'],
['Bereiche','Sections','Odjeljci'],['by DJ Capital','by DJ Capital','by DJ Capital'],
['Kontoauszug hochladen','Upload bank statement','Učitaj izvadak'],['PDF oder CSV aus dem Online-Banking','PDF or CSV from online banking','PDF ili CSV iz internetskog bankarstva'],
['Beleg fotografieren','Photograph receipt','Fotografiraj račun'],['Foto speichern und Ausgabe eintragen','Save photo and enter expense','Spremi fotografiju i unesi trošak'],['Betrag und Datum werden automatisch erkannt','Amount and date are recognised automatically','Iznos i datum prepoznaju se automatski'],
['{n} Umsätze warten auf Zuordnung','{n} transactions waiting to be assigned','{n} transakcija čeka na razvrstavanje'],
['Gesamtvermögen','Total assets','Ukupna imovina'],['{n} seit Jahresbeginn','{n} since start of year','{n} od početka godine'],['Verlauf des Vermögens','Asset history','Kretanje imovine'],['heute','today','danas'],
['Dein Stand · letzte {n} Monate','Your status · last {n} months','Tvoje stanje · zadnja {n} mjeseca'],['Läuft gut','Going well','Ide dobro'],['Knapp','Tight','Tijesno'],['Achtung','Warning','Pažnja'],['Noch zu wenig Daten','Not enough data yet','Još premalo podataka'],
['Lade Kontoauszüge der letzten Monate hoch, dann zeigt die Ampel deinen Stand.','Upload statements from recent months and the traffic light will show your status.','Učitaj izvatke zadnjih mjeseci, onda semafor pokazuje tvoje stanje.'],
['Du gibst im Schnitt {n} deiner Einnahmen aus. Es bleiben etwa {n} im Monat übrig.','On average you spend {n} of your income. About {n} per month is left over.','U prosjeku trošiš {n} svojih prihoda. Ostaje oko {n} mjesečno.'],
['Es bleiben nur etwa {n} im Monat übrig ({n} der Einnahmen). Grün gibt es ab {n}.','Only about {n} per month is left over ({n} of income). Green starts at {n}.','Ostaje samo oko {n} mjesečno ({n} prihoda). Zeleno je od {n}.'],
['Du gibst im Schnitt {n} mehr aus, als reinkommt.','On average you spend {n} more than comes in.','U prosjeku trošiš {n} više nego što dolazi.'],
['Wo kann ich sparen?','Where can I save?','Gdje mogu uštedjeti?'],['Was tun mit dem Geld?','What to do with the money?','Što s novcem?'],
['Demnächst','Coming up','Uskoro'],['Alle ({n})','All ({n})','Sve ({n})'],['Öffnen','Open','Otvori'],['Erledigt','Done','Gotovo'],
['Monat','Month','Mjesec'],['Jahr','Year','Godina'],['Vorheriger Monat','Previous month','Prethodni mjesec'],['Nächster Monat','Next month','Sljedeći mjesec'],['Vorjahr','Previous year','Prethodna godina'],['Nächstes Jahr','Next year','Sljedeća godina'],
['Einnahmen','Income','Prihodi'],['Einnahmen ›','Income ›','Prihodi ›'],['Ausgaben ›','Expenses ›','Troškovi ›'],['Übrig','Left over','Preostalo'],
['Wofür ging das Geld?','Where did the money go?','Kamo je otišao novac?'],['Alle ›','All ›','Sve ›'],['Auffällig in {m}','Unusual in {m}','Neuobičajeno u {m}'],['Neu diesen Monat','New this month','Novo ovaj mjesec'],
['{n} mehr als im Schnitt der letzten {n} Monate ({n})','{n} more than the average of the last {n} months ({n})','{n} više od prosjeka zadnja {n} mjeseca ({n})'],
['In diesem Monat gibt es noch keine Ausgaben. Lade einen Kontoauszug hoch.','No expenses this month yet. Upload a bank statement.','Ovaj mjesec još nema troškova. Učitaj izvadak.'],
['In diesem Jahr gibt es noch keine Ausgaben. Lade einen Kontoauszug hoch.','No expenses this year yet. Upload a bank statement.','Ove godine još nema troškova. Učitaj izvadak.'],
['Privat','Private','Privatno'],['Privat nach Kategorie','Private by category','Privatno po kategoriji'],['Keine privaten Ausgaben in diesem Monat.','No private expenses this month.','Ovaj mjesec nema privatnih troškova.'],['Ausgaben für Immobilien','Property expenses','Troškovi nekretnina'],['{n} Buchungen','{n} transactions','{n} transakcija'],
['Monate','Months','Mjeseci'],['Alle Ausgaben nach Kategorie','All expenses by category','Svi troškovi po kategoriji'],
['Umsätze','Transactions','Transakcije'],['Hochladen','Upload','Učitaj'],['Offen','Open','Otvoreno'],['Alle','All','Sve'],['Suchen','Search','Traži'],['Automatisch zuordnen','Assign automatically','Razvrstaj automatski'],
['Alles zugeordnet.','Everything assigned.','Sve je razvrstano.'],['Keine Umsätze gefunden.','No transactions found.','Nema pronađenih transakcija.'],['Mehr anzeigen ({n})','Show more ({n})','Prikaži više ({n})'],
['Zuordnung','Assignment','Razvrstavanje'],['Nicht zugeordnet','Not assigned','Nije razvrstano'],['Miete von','Rent from','Najamnina od'],['Einnahme','Income','Prihod'],['Ausgabe','Expense','Trošak'],['Ausgabe (Rückbuchung)','Expense (refund)','Trošak (povrat)'],
['Geld verliehen / zurückbekommen','Money lent / paid back','Posuđeno / vraćeno'],['Umbuchung / ignorieren','Transfer / ignore','Prijenos / zanemari'],['Wofür','For what','Za što'],
['Miete','Rent','Najam'],['Zähler','Meters','Brojila'],['Modernisierung','Modernisation','Modernizacija'],['Rücklagen','Reserves','Pričuva'],['Infos','Info','Info'],
['+ Einheit','+ Unit','+ Jedinica'],['+ Objekt','+ Property','+ Objekt'],['+ Konto','+ Account','+ Račun'],['+ Maßnahme','+ Measure','+ Mjera'],['+ Zähler','+ Meter','+ Brojilo'],['+ Fixkosten','+ Fixed cost','+ Fiksni trošak'],['+ Gerät','+ Appliance','+ Uređaj'],['+ Erinnerung','+ Reminder','+ Podsjetnik'],['+ Ausgabe','+ Expense','+ Trošak'],['+ Einnahme','+ Income','+ Prihod'],
['Miete eingegangen','Rent received','Primljena najamnina'],['von {n}','of {n}','od {n}'],['Noch offen: {n}','Still open: {n}','Još otvoreno: {n}'],['Alle Mieten sind da','All rents received','Sve najamnine su stigle'],['Keine Miete fällig','No rent due','Nema dospjele najamnine'],
['Bezahlt','Paid','Plaćeno'],['Überfällig','Overdue','Kasni'],['Teilweise','Partial','Djelomično'],['Mehr bezahlt','Overpaid','Preplaćeno'],['Keine Miete','No rent','Bez najma'],['Leer','Vacant','Prazno'],
['Ergebnis {n}','Result {n}','Rezultat {n}'],['Miete {n} · Ausgaben {n}','Rent {n} · Expenses {n}','Najam {n} · Troškovi {n}'],['Keine Ausgaben.','No expenses.','Nema troškova.'],['Objekte','Properties','Objekti'],
['Kein Mieter','No tenant','Nema najmoprimca'],['Miete / Monat','Rent / month','Najam / mjesec'],['Fällig am','Due on','Dospijeće'],['{n}. des Monats','day {n} of the month','{n}. u mjesecu'],['Kaution','Deposit','Polog'],['Vertrag bis','Contract until','Ugovor do'],['Kündigung spätestens','Notice by','Otkaz najkasnije do'],['IBAN','IBAN','IBAN'],
['bezahlt','paid','plaćeno'],['teilweise','partial','djelomično'],['überfällig','overdue','kasni'],['nicht vermietet','not rented','nije iznajmljeno'],
['Löschen','Delete','Obriši'],['Bearbeiten','Edit','Uredi'],['Speichern','Save','Spremi'],['Abbrechen','Cancel','Odustani'],['Schließen','Close','Zatvori'],['Fertig','Done','Gotovo'],['Entfernen','Remove','Ukloni'],['Hinzufügen','Add','Dodaj'],['Übernehmen','Import','Preuzmi'],['Umbenennen','Rename','Preimenuj'],['Bitte bestätigen','Please confirm','Molim potvrdi'],
['Mieterwechsel-Checkliste ›','Tenant change checklist ›','Popis za promjenu najmoprimca ›'],['Auszug','Move-out','Iseljenje'],['Einzug','Move-in','Useljenje'],['{n} von {n} erledigt','{n} of {n} done','{n} od {n} gotovo'],['Liste zurücksetzen','Reset list','Resetiraj popis'],
['Kündigung erhalten und schriftlich bestätigt','Notice received and confirmed in writing','Otkaz primljen i pisano potvrđen'],['Übergabetermin mit dem Mieter vereinbart','Handover date agreed with tenant','Dogovoren termin primopredaje'],['Zählerstände Wasser und Strom am Auszugstag abgelesen und in der App eingetragen','Water and electricity readings taken on move-out day and entered in the app','Očitana brojila vode i struje na dan iseljenja i unesena u aplikaciju'],['Wohnung geprüft, Schäden mit Fotos dokumentiert','Flat inspected, damage documented with photos','Stan pregledan, oštećenja dokumentirana fotografijama'],['Schlüssel zurück, Smart-Lock-Codes geändert','Keys returned, smart lock codes changed','Ključevi vraćeni, kodovi pametne brave promijenjeni'],['Kaution abgerechnet und zurückgezahlt','Deposit settled and returned','Polog obračunat i vraćen'],['Raskid ugovora in ePorezna gemeldet (Zahtjevi → RPO → Prilog)','Termination reported in ePorezna (Zahtjevi → RPO → Prilog)','Raskid ugovora prijavljen u ePoreznoj (Zahtjevi → RPO → Prilog)'],['HEP und Vodovod umgemeldet','HEP and Vodovod transferred','HEP i Vodovod prepisani'],['Mietende in der App eingetragen','End of tenancy entered in the app','Kraj najma unesen u aplikaciju'],
['Mietvertrag unterschrieben (ggf. beim Notar beglaubigt)','Lease signed (notarised if needed)','Ugovor o najmu potpisan (po potrebi ovjeren kod javnog bilježnika)'],['Kaution erhalten','Deposit received','Polog primljen'],['Erste Miete erhalten','First rent received','Prva najamnina primljena'],['Übergabeprotokoll mit Fotos gemacht','Handover report with photos done','Zapisnik o primopredaji s fotografijama napravljen'],['Zählerstände am Einzugstag abgelesen und eingetragen','Meter readings taken on move-in day and entered','Brojila očitana na dan useljenja i unesena'],['Schlüssel und Smart-Lock-Code übergeben','Keys and smart lock code handed over','Ključevi i kod pametne brave predani'],['Vertrag in ePorezna gemeldet (Zahtjevi → RPO → Ugovor o najmu)','Contract reported in ePorezna (Zahtjevi → RPO → Ugovor o najmu)','Ugovor prijavljen u ePoreznoj (Zahtjevi → RPO → Ugovor o najmu)'],['Mieter, Miete, IBAN und Vertragsende in der App eingetragen','Tenant, rent, IBAN and contract end entered in the app','Najmoprimac, najam, IBAN i kraj ugovora uneseni u aplikaciju'],
['Neue Einheit','New unit','Nova jedinica'],['Einheit bearbeiten','Edit unit','Uredi jedinicu'],['Objekt','Property','Objekt'],['Bezeichnung','Name','Naziv'],['Mieter','Tenant','Najmoprimac'],['Miete / Monat (€)','Rent / month (€)','Najam / mjesec (€)'],['Fällig am Tag','Due on day','Dospijeće na dan'],['Kaution (€)','Deposit (€)','Polog (€)'],['Kündigungsfrist (Monate)','Notice period (months)','Otkazni rok (mjeseci)'],['Miete ab','Rent from','Najam od'],['Mietende (leer = läuft)','End of tenancy (empty = ongoing)','Kraj najma (prazno = traje)'],['IBAN des Mieters','Tenant IBAN','IBAN najmoprimca'],['Suchwort im Umsatz','Keyword in transaction','Ključna riječ u transakciji'],['z. B. Nachname','e.g. surname','npr. prezime'],['Notiz','Note','Bilješka'],
['Neues Objekt','New property','Novi objekt'],['Objekt bearbeiten','Edit property','Uredi objekt'],['Name','Name','Naziv'],['Adresse','Address','Adresa'],['Land','Country','Država'],['Kroatien','Croatia','Hrvatska'],['Deutschland','Germany','Njemačka'],
['Zähler für Wasser, Strom und Gas','Meters for water, electricity and gas','Brojila za vodu, struju i plin'],['Tippe auf einen Zähler, um einen neuen Stand einzutragen.','Tap a meter to enter a new reading.','Dodirni brojilo za unos novog stanja.'],['Stand eintragen ›','Enter reading ›','Unesi stanje ›'],['Zählernummer fehlt','Meter number missing','Nedostaje broj brojila'],['noch kein Stand','no reading yet','još nema stanja'],['abgelesen {n}','read {n}','očitano {n}'],
['Wasser','Water','Voda'],['Strom','Electricity','Struja'],['Gas','Gas','Plin'],['Heizung','Heating','Grijanje'],['Neuer Zähler','New meter','Novo brojilo'],['Zähler bearbeiten','Edit meter','Uredi brojilo'],['Art','Type','Vrsta'],['Zählernummer','Meter number','Broj brojila'],['Wo / welche Einheit','Where / which unit','Gdje / koja jedinica'],['OMM (Messstelle, Strom)','OMM (metering point, electricity)','OMM (obračunsko mjerno mjesto)'],['Vertragskonto / Šifra potrošača','Contract account / Šifra potrošača','Ugovorni račun / Šifra potrošača'],['Code / Mjerno mjesto','Code / Mjerno mjesto','Šifra / Mjerno mjesto'],['Erster Stand (optional)','First reading (optional)','Prvo stanje (opcionalno)'],['Neuer Stand','New reading','Novo stanje'],['Stand speichern','Save reading','Spremi stanje'],['Zähler löschen','Delete meter','Obriši brojilo'],['Zähler mit allen Ständen löschen?','Delete meter with all readings?','Obrisati brojilo sa svim stanjima?'],
['Modernisierungsplan','Modernisation plan','Plan modernizacije'],['offen geschätzt {n}','open, estimated {n}','otvoreno, procjena {n}'],['Geplant für {n}','Planned for {n}','Planirano za {n}'],['Geplant für {n} · ca. {n}','Planned for {n} · approx. {n}','Planirano za {n} · oko {n}'],['Überfällig, geplant {n}','Overdue, planned {n}','Kasni, planirano {n}'],['Ohne Termin','No date','Bez termina'],['Keine Maßnahmen geplant.','No measures planned.','Nema planiranih mjera.'],
['Hoch','High','Visok'],['Mittel','Medium','Srednji'],['Niedrig','Low','Nizak'],['Geplant','Planned','Planirano'],['In Arbeit','In progress','U tijeku'],
['Neue Maßnahme','New measure','Nova mjera'],['Maßnahme bearbeiten','Edit measure','Uredi mjeru'],['Maßnahme','Measure','Mjera'],['Geplant für (Jahr)','Planned for (year)','Planirano za (godina)'],['Priorität','Priority','Prioritet'],['Status','Status','Status'],['Kosten geschätzt (€)','Estimated cost (€)','Procijenjeni trošak (€)'],['Kosten tatsächlich (€)','Actual cost (€)','Stvarni trošak (€)'],['Maßnahme löschen?','Delete measure?','Obrisati mjeru?'],
['Rücklage Ende {n}','Reserve end of {n}','Pričuva krajem {n}'],['Ziel erreicht','Target reached','Cilj postignut'],['Noch {n} bis zum {n}-Jahres-Puffer','{n} to go until the {n}-year buffer','Još {n} do pričuve za {n} godina'],['Einzahlung / Jahr','Contribution / year','Uplata / godina'],['pro Monat','per month','mjesečno'],['Verlauf','History','Tijek'],['Start {n} · + {n} · − Reparaturen {n}','Start {n} · + {n} · − repairs {n}','Početak {n} · + {n} · − popravci {n}'],['Reparaturen werden automatisch aus den Ausgaben für die Immobilien abgezogen.','Repairs are deducted automatically from property expenses.','Popravci se automatski oduzimaju od troškova nekretnina.'],
['Start (Jahr)','Start (year)','Početak (godina)'],['Einzahlung pro Jahr (€)','Contribution per year (€)','Uplata godišnje (€)'],['Ziel (€)','Target (€)','Cilj (€)'],['Sonderzahlung im Jahr','Extra payment in year','Izvanredna uplata u godini'],['Sonderzahlung (€)','Extra payment (€)','Izvanredna uplata (€)'],
['Kosten & Ausstattung','Costs & equipment','Troškovi i oprema'],['{n} im Jahr','{n} per year','{n} godišnje'],['/Mt.','/mo.','/mj.'],['{n} monatlich','{n} monthly','{n} mjesečno'],['{n} jährlich','{n} yearly','{n} godišnje'],['{n} {n} im Jahr','{n} {n} per year','{n} {n} godišnje'],['{n} Einträge','{n} entries','{n} unosa'],['Gerät','Appliance','Uređaj'],['Gekauft (Jahr)','Bought (year)','Kupljeno (godina)'],['z. B. Klimaanlage','e.g. air conditioner','npr. klima uređaj'],['Wie oft','How often','Koliko često'],['monatlich','monthly','mjesečno'],['vierteljährlich','quarterly','tromjesečno'],['jährlich','yearly','godišnje'],['z. B. Wasser Grundgebühr','e.g. water base fee','npr. osnovna naknada za vodu'],
['Rendite & Steuer','Yield & tax','Prinos i porez'],['aus Kaufpreis, Miete und Fixkosten','from purchase price, rent and fixed costs','iz kupovne cijene, najma i fiksnih troškova'],['Steuer gerechnet wie in der Excel: {n} auf {n} der Miete.','Tax calculated as in the Excel: {n} on {n} of rent.','Porez izračunat kao u Excelu: {n} na {n} najma.'],['Steuern & Behörden','Taxes & authorities','Porezi i uprava'],
['Guthaben gesamt','Total balance','Ukupno stanje'],['Bank und Bargeld','Bank and cash','Banka i gotovina'],['Bankkonto','Bank account','Bankovni račun'],['Bargeld','Cash','Gotovina'],['Depot','Securities account','Depo'],['Stand {n}','Balance {n}','Stanje {n}'],['Noch kein Stand','No balance yet','Još nema stanja'],
['Tippe auf ein Konto, um den aktuellen Stand einzutragen. Die App darf keine Kurse oder Kontostände aus dem Internet holen.','Tap an account to enter the current balance.','Dodirni račun za unos trenutnog stanja.'],
['Verliehenes Geld','Money lent','Posuđeni novac'],['Komplett zurückgezahlt · {n} Buchungen','Fully repaid · {n} transactions','Potpuno vraćeno · {n} transakcija'],['Schuldet dir noch · {n} Buchungen','Still owes you · {n} transactions','Još ti duguje · {n} transakcija'],['Du schuldest · {n} Buchungen','You owe · {n} transactions','Ti duguješ · {n} transakcija'],
['Neues Konto','New account','Novi račun'],['Konto bearbeiten','Edit account','Uredi račun'],['z. B. Sparkasse, Bitcoin, Bargeld','e.g. Sparkasse, cash','npr. Erste, gotovina'],['Aktueller Stand (€)','Current balance (€)','Trenutno stanje (€)'],['IBAN (damit Auszüge automatisch dem Konto zugeordnet werden)','IBAN (so statements are matched to the account automatically)','IBAN (da se izvaci automatski povežu s računom)'],['Neuer Stand (€)','New balance (€)','Novo stanje (€)'],['Datum','Date','Datum'],['Eintrag löschen','Delete entry','Obriši unos'],
['Von Hand eintragen','Enter manually','Unesi ručno'],['Für Barzahlungen oder alles, was nicht im Kontoauszug steht.','For cash payments or anything not on the statement.','Za gotovinska plaćanja ili sve što nije na izvatku.'],['Ausgabe eintragen','Enter expense','Unesi trošak'],['Einnahme eintragen','Enter income','Unesi prihod'],['Betrag (€)','Amount (€)','Iznos (€)'],['Kategorie','Category','Kategorija'],['Beschreibung','Description','Opis'],
['Profil & Sicherheit','Profile & security','Profil i sigurnost'],['Dein Name (für den Jahresbericht)','Your name (for the annual report)','Tvoje ime (za godišnji izvještaj)'],['Vor- und Nachname','First and last name','Ime i prezime'],['Name speichern','Save name','Spremi ime'],['Fingerabdruck-Sperre','Fingerprint lock','Zaključavanje otiskom'],['Aus · einschalten','Off · turn on','Isključeno · uključi'],['An · ausschalten','On · turn off','Uključeno · isključi'],
['Beim Öffnen und nach einer Minute im Hintergrund fragt die App nach Fingerabdruck oder Gesichtserkennung. Die Sperre schützt vor neugierigen Blicken, ersetzt aber nicht die Displaysperre deines Handys.','When opening and after one minute in the background, the app asks for fingerprint or face unlock. It protects against curious eyes but does not replace your phone lock.','Pri otvaranju i nakon minute u pozadini aplikacija traži otisak prsta ili prepoznavanje lica. Štiti od znatiželjnih pogleda, ali ne zamjenjuje zaključavanje mobitela.'],
['Sprache','Language','Jezik'],['Sprache · Language · Jezik','Sprache · Language · Jezik','Sprache · Language · Jezik'],['Automatisch','Automatic','Automatski'],
['Jahresbericht','Annual report','Godišnji izvještaj'],['Alle Zahlen eines Jahres als Datei, zum Ausdrucken oder für den Steuerberater.','All figures for a year as a file, for printing or your tax adviser.','Sve brojke jedne godine kao datoteka, za ispis ili poreznog savjetnika.'],['Jahresbericht erstellen','Create annual report','Izradi godišnji izvještaj'],['Bericht speichern','Save report','Spremi izvještaj'],
['Mieten, Ausgaben und Ergebnis pro Objekt, weitere Einnahmen, private Ausgaben und Kontostände. Die Datei öffnest du im Browser und speicherst sie über „Drucken“ als PDF.','Rents, expenses and result per property, other income, private expenses and balances. Open the file in your browser and save it as PDF via “Print”.','Najamnine, troškovi i rezultat po objektu, ostali prihodi, privatni troškovi i stanja. Datoteku otvori u pregledniku i spremi kao PDF preko „Ispis“.'],
['Erinnerungen','Reminders','Podsjetnici'],['Auf Übersicht ausblenden','Hide on overview','Sakrij na pregledu'],['Auf Übersicht zeigen','Show on overview','Prikaži na pregledu'],
['Kündigungsfristen, fehlende Mieten und geplante Modernisierungen erkennt die App selbst. Hier legst du eigene Termine an, zum Beispiel Versicherungen oder Komunalna naknada.','The app detects notice deadlines, missing rents and planned modernisations itself. Add your own dates here, e.g. insurance payments.','Otkazne rokove, nedostajuće najamnine i planirane modernizacije aplikacija prepoznaje sama. Ovdje dodaj vlastite termine, npr. osiguranje ili komunalnu naknadu.'],
['Neue Erinnerung','New reminder','Novi podsjetnik'],['Woran?','What about?','Na što?'],['Wiederholen','Repeat','Ponavljaj'],['Einmalig','Once','Jednokratno'],['Monatlich','Monthly','Mjesečno'],['Jährlich','Yearly','Godišnje'],['Vorher anzeigen (Tage)','Show in advance (days)','Prikaži unaprijed (dana)'],['Erinnerung löschen','Delete reminder','Obriši podsjetnik'],
['Automatische Regeln','Automatic rules','Automatska pravila'],['Steht das Stichwort im Umsatz, wird er beim Hochladen automatisch einsortiert.','If the keyword appears in a transaction, it is sorted automatically on upload.','Ako se ključna riječ nalazi u transakciji, automatski se razvrstava pri učitavanju.'],['Stichwort, z. B. REWE','Keyword, e.g. REWE','Ključna riječ, npr. Konzum'],['Regel hinzufügen','Add rule','Dodaj pravilo'],['Regel löschen','Delete rule','Obriši pravilo'],
['Kategorien für Ausgaben','Expense categories','Kategorije troškova'],['Neue Kategorie','New category','Nova kategorija'],
['Backup','Backup','Sigurnosna kopija'],['Backup speichern','Save backup','Spremi kopiju'],['Backup einspielen','Restore backup','Vrati kopiju'],['Die Daten liegen nur auf diesem Gerät. Speichere regelmäßig ein Backup, zum Beispiel in Google Drive.','Data is stored only on this device. Save a backup regularly, e.g. to Google Drive.','Podaci su samo na ovom uređaju. Redovito spremaj kopiju, npr. na Google Drive.'],
['Das ersetzt alle jetzigen Daten. Wähle eine Backup-Datei oder füge den Backup-Text aus der alten Version ein.','This replaces all current data. Choose a backup file or paste the backup text from the old version.','Ovo zamjenjuje sve trenutne podatke. Odaberi datoteku kopije ili zalijepi tekst kopije iz stare verzije.'],['Oder Backup-Text hier einfügen','Or paste backup text here','Ili zalijepi tekst kopije ovdje'],['Wiederherstellen','Restore','Vrati'],
['Gespeichert','Saved','Spremljeno'],['Nicht gespeichert','Not saved','Nije spremljeno'],['Fehler beim Speichern','Error saving','Greška pri spremanju'],['Beträge verstecken','Hide amounts','Sakrij iznose'],['Beträge zeigen','Show amounts','Prikaži iznose'],['Beträge versteckt','Amounts hidden','Iznosi sakriveni'],['Beträge sichtbar','Amounts visible','Iznosi vidljivi'],
['Gesperrt. Entsperre mit Fingerabdruck oder Gesichtserkennung.','Locked. Unlock with fingerprint or face.','Zaključano. Otključaj otiskom prsta ili licem.'],['Entsperren','Unlock','Otključaj'],
['Kontoauszug {s}','Statement {s}','Izvadak {s}'],['Konto','Account','Račun'],['Nicht angeben','Not specified','Nije navedeno'],['Neu','New','Novo'],['Schon vorhanden','Already there','Već postoji'],['✓ Alle Buchungen erkannt, die Summe passt zum Saldo auf dem Auszug.','✓ All transactions recognised, the total matches the statement balance.','✓ Sve transakcije prepoznate, zbroj odgovara saldu na izvatku.'],['Achtung: Die Summe passt nicht zum Saldo auf dem Auszug. Vielleicht fehlt eine Buchung.','Warning: the total does not match the statement balance. A transaction may be missing.','Pažnja: zbroj ne odgovara saldu na izvatku. Možda nedostaje transakcija.'],['Kontostand {n} vom {n} übernehmen','Use balance {n} from {n}','Preuzmi stanje {n} od {n}'],['Spalten prüfen','Check columns','Provjeri stupce'],
['Beleg','Receipt','Račun'],['Beleg ansehen','View receipt','Prikaži račun'],['Händler','Merchant','Trgovac'],['Einheit (optional)','Unit (optional)','Jedinica (opcionalno)'],['Als Ausgabe speichern','Save as expense','Spremi kao trošak'],['Passende Buchung gefunden','Matching transaction found','Pronađena odgovarajuća transakcija'],['Beleg an diese Buchung hängen','Attach receipt to this transaction','Priloži račun ovoj transakciji'],['Oder als neue Ausgabe speichern:','Or save as a new expense:','Ili spremi kao novi trošak:'],['Wird gelesen …','Reading …','Čitam …'],['Foto ist gespeichert. Bitte Betrag und Datum eintragen.','Photo saved. Please enter amount and date.','Fotografija je spremljena. Unesi iznos i datum.'],['Erkannt. Bitte prüfen und zuordnen.','Recognised. Please check and assign.','Prepoznato. Provjeri i razvrstaj.'],
['Private Ausgaben der letzten {n} Monate','Private expenses of the last {n} months','Privatni troškovi zadnja {n} mjeseca'],['Dein Cashflow ist gerade gut. Es gibt keine auffälligen Posten.','Your cash flow is good. Nothing stands out.','Tvoj novčani tok je dobar. Ništa ne odskače.'],['Dein Cashflow ist gut. Das hier sind trotzdem die Posten, bei denen sich Sparen am ehesten lohnt:','Your cash flow is good. These are still the items where saving pays off most:','Tvoj novčani tok je dobar. Ovo su ipak stavke na kojima se štednja najviše isplati:'],['Diese Posten bringen am meisten, wenn du sie reduzierst:','These items help most if you reduce them:','Ove stavke najviše pomažu ako ih smanjiš:'],['Die Hinweise rechnet die App aus deinen Buchungen. Ob eine Ausgabe sinnvoll ist, weißt nur du.','The app calculates these hints from your transactions. Only you know whether an expense makes sense.','Aplikacija računa savjete iz tvojih transakcija. Samo ti znaš ima li trošak smisla.'],
['Die Kreditkartenabrechnung zeigt nicht, wofür das Geld ausgegeben wurde. Schau in die Abrechnung, dort stecken oft Abos und Spontankäufe.','The credit card statement does not show what the money was spent on. Check it, subscriptions and impulse buys often hide there.','Izvadak kreditne kartice ne pokazuje na što je novac potrošen. Pogledaj ga, tamo se često kriju pretplate i spontane kupnje.'],
['Etwa {n} über dem Notgroschen','About {n} above your emergency fund','Oko {n} iznad rezerve za nuždu'],['Der Notgroschen ist noch nicht voll','Emergency fund not yet full','Rezerva za nuždu još nije puna'],['{n}. Notgroschen','{n}. Emergency fund','{n}. Rezerva za nuždu'],['✓ {n}. Notgroschen','✓ {n}. Emergency fund','✓ {n}. Rezerva za nuždu'],
['Empfohlen sind {n} bis {n} Monatsausgaben auf dem Tagesgeld- oder Girokonto. Bei dir sind das etwa {n}. Du hast {n}.','{n} to {n} months of expenses in an instant-access or current account are recommended. For you that is about {n}. You have {n}.','Preporučuje se {n} do {n} mjesečnih troškova na štednom ili tekućem računu. Kod tebe je to oko {n}. Imaš {n}.'],
['{n}. Rücklage für die Häuser','{n}. Reserve for the properties','{n}. Pričuva za nekretnine'],['{n}. Fällige Modernisierungen','{n}. Modernisations due','{n}. Dospjele modernizacije'],['Danach: anlegen','Then: invest','Zatim: ulaganje'],
['Übliche Möglichkeiten für Geld, das du länger nicht brauchst: Tagesgeld oder Festgeld (sicher, wenig Zinsen), breit gestreute ETFs (langfristig, schwankt), Sondertilgung eines Kredits (sicherer „Zins“ in Höhe des Kreditzinses). Was zu dir passt, hängt von deinen Zielen und deinem Risiko ab.','Common options for money you will not need for a while: instant-access or fixed-term savings (safe, low interest), broadly diversified ETFs (long term, fluctuates), extra loan repayment (a safe “return” equal to the loan rate). What suits you depends on your goals and risk.','Uobičajene mogućnosti za novac koji ti dulje ne treba: štednja po viđenju ili oročena štednja (sigurno, niske kamate), široko diverzificirani ETF-ovi (dugoročno, oscilira), izvanredna otplata kredita (siguran „prinos“ u visini kamate). Što ti odgovara ovisi o ciljevima i riziku.'],
['Das ist eine Reihenfolge, wie sie in Ratgebern üblich ist, keine Anlageberatung. Für größere Beträge lohnt sich ein unabhängiger Honorarberater.','This is an order commonly found in guides, not investment advice. For larger amounts an independent fee-based adviser is worthwhile.','Ovo je redoslijed uobičajen u savjetnicima, a ne savjet o ulaganju. Za veće iznose isplati se neovisni savjetnik.'],
['Verliehenes Geld','Money lent','Posuđeni novac'],
['Speichern fehlgeschlagen. Bitte unter „Mehr“ ein Backup speichern.','Saving failed. Please save a backup under “More”.','Spremanje nije uspjelo. Spremi kopiju pod „Više“.'],['Backup gespeichert. Hebe die Datei gut auf.','Backup saved. Keep the file safe.','Kopija spremljena. Dobro čuvaj datoteku.'],['Backup eingespielt.','Backup restored.','Kopija vraćena.'],['Das ist kein gültiges Backup.','This is not a valid backup.','Ovo nije valjana kopija.'],
['Ausgabe mit Beleg gespeichert.','Expense with receipt saved.','Trošak s računom spremljen.'],['Beleg angehängt.','Receipt attached.','Račun priložen.'],['Gespeichert.','Saved.','Spremljeno.'],['Stand gespeichert.','Reading saved.','Stanje spremljeno.'],['Sperre eingeschaltet.','Lock turned on.','Zaključavanje uključeno.'],['Sperre ausgeschaltet.','Lock turned off.','Zaključavanje isključeno.'],['Einrichten abgebrochen.','Setup cancelled.','Postavljanje otkazano.'],['Entsperren abgebrochen. Bitte erneut versuchen.','Unlock cancelled. Please try again.','Otključavanje otkazano. Pokušaj ponovno.'],['Dein Gerät bietet keinen Fingerabdruck für Web-Apps an.','Your device does not offer fingerprint unlock for web apps.','Tvoj uređaj ne nudi otisak prsta za web aplikacije.'],
['Bitte einen Betrag eingeben.','Please enter an amount.','Unesi iznos.'],['Bitte den Betrag eintragen.','Please enter the amount.','Unesi iznos.'],['Bitte einen Namen eingeben.','Please enter a name.','Unesi naziv.'],['Bitte eine Bezeichnung eingeben.','Please enter a name.','Unesi naziv.'],['Bitte ein Stichwort eingeben.','Please enter a keyword.','Unesi ključnu riječ.'],['Bitte einen Stand eingeben.','Please enter a reading.','Unesi stanje.'],['Bitte das Gerät eingeben.','Please enter the appliance.','Unesi uređaj.'],['Bitte die Maßnahme eingeben.','Please enter the measure.','Unesi mjeru.'],['Bitte Bezeichnung und Betrag eingeben.','Please enter name and amount.','Unesi naziv i iznos.'],['Bitte eingeben, woran erinnert werden soll.','Please enter what to remind you of.','Unesi na što te treba podsjetiti.'],['Lege zuerst ein Objekt an.','Create a property first.','Najprije dodaj objekt.'],['Miete oder Kaution ist keine gültige Zahl.','Rent or deposit is not a valid number.','Najam ili polog nije valjani broj.'],
['PDF wird gelesen …','Reading PDF …','Čitam PDF …'],['Die PDF konnte nicht gelesen werden.','The PDF could not be read.','PDF se nije mogao pročitati.'],['In der PDF ist kein Text. Ein eingescannter Auszug oder ein Foto geht leider nicht.','The PDF contains no text. Scanned statements or photos do not work.','PDF ne sadrži tekst. Skenirani izvadak ili fotografija nažalost ne rade.'],['Diese Bank kennt die App noch nicht. Nimm stattdessen die CSV-Datei aus deinem Onlinebanking.','The app does not know this bank yet. Use the CSV file from your online banking instead.','Aplikacija još ne poznaje ovu banku. Umjesto toga uzmi CSV datoteku iz internetskog bankarstva.'],['In dieser PDF wurden keine Buchungen gefunden.','No transactions found in this PDF.','U ovom PDF-u nema transakcija.'],['In der Datei wurden keine Zeilen gefunden.','No rows found in the file.','U datoteci nema redaka.'],['Der PDF-Leser konnte nicht geladen werden. Prüfe die Internetverbindung.','The PDF reader could not be loaded. Check your internet connection.','PDF čitač nije učitan. Provjeri internetsku vezu.'],
['{n} neu, davon {n} automatisch zugeordnet. {n} waren schon da.','{n} new, {n} assigned automatically. {n} were already there.','{n} novih, od toga {n} automatski razvrstano. {n} je već postojalo.'],['{n} Umsätze zugeordnet.','{n} transactions assigned.','{n} transakcija razvrstano.'],['{n} offene Umsätze zugeordnet.','{n} open transactions assigned.','{n} otvorenih transakcija razvrstano.'],
['Jahresbericht gespeichert. Öffnen, dann „Drucken → Als PDF speichern“.','Annual report saved. Open it, then “Print → Save as PDF”.','Godišnji izvještaj spremljen. Otvori ga, zatim „Ispis → Spremi kao PDF“.'],['Speichern hat nicht geklappt.','Saving did not work.','Spremanje nije uspjelo.'],
['Spätestens bis {n} kündigen, sonst verlängert sich der Vertrag','Give notice by {n}, otherwise the contract renews','Otkaži najkasnije do {n}, inače se ugovor produljuje'],['Frist vorbei, Vertrag läuft bis {n}','Deadline passed, contract runs until {n}','Rok je prošao, ugovor traje do {n}'],['Läuft am {n} aus','Expires on {n}','Ističe {n}'],['Noch nicht eingegangen ({n})','Not received yet ({n})','Još nije stiglo ({n})'],['Es fehlen {n}','{n} missing','Nedostaje {n}'],['{n} von {n} Aufgaben erledigt','{n} of {n} tasks done','{n} od {n} zadataka gotovo'],['Fällig am {n}','Due on {n}','Dospijeva {n}'],['Fällig seit {n}','Due since {n}','Dospjelo od {n}'],['Heute fällig','Due today','Dospijeva danas'],
['Lebensmittel','Groceries','Namirnice'],['Wohnen & Nebenkosten','Housing & utilities','Stanovanje i režije'],['Auto & Tanken','Car & fuel','Auto i gorivo'],['Versicherung','Insurance','Osiguranje'],['Handy, Internet & Abos','Phone, internet & subscriptions','Mobitel, internet i pretplate'],['Familie & Kinder','Family & children','Obitelj i djeca'],['Freizeit & Restaurant','Leisure & restaurants','Slobodno vrijeme i restorani'],['Gesundheit','Health','Zdravlje'],['Kleidung','Clothing','Odjeća'],['Reisen','Travel','Putovanja'],['Steuern','Taxes','Porezi'],['Steuer','Tax','Porez'],['Kredit & Zinsen','Loans & interest','Krediti i kamate'],['Firma','Business','Tvrtka'],['Reparatur & Instandhaltung','Repairs & maintenance','Popravci i održavanje'],['Müllabfuhr','Waste collection','Odvoz smeća'],['Klima-Service','AC service','Servis klime'],['Sonstiges','Other','Ostalo'],['Werbung & Marketing (Firma)','Advertising & marketing (business)','Oglašavanje i marketing (tvrtka)'],['Mobilität','Mobility','Mobilnost'],['Kreditkarte','Credit card','Kreditna kartica'],['Fitness & Sport','Fitness & sport','Fitness i sport'],['Online-Shopping','Online shopping','Online kupnja'],
['Gehalt','Salary','Plaća'],['Zinsen & Dividenden','Interest & dividends','Kamate i dividende'],['Erstattung','Refund','Povrat'],['Sonstige Einnahmen','Other income','Ostali prihodi'],['Kindergeld','Child benefit','Dječji doplatak'],['Krankenkasse','Health insurance','Zdravstveno osiguranje'],['Steuererstattung','Tax refund','Povrat poreza'],['Ohne Kategorie','Uncategorised','Bez kategorije'],['Allgemein','General','Općenito'],
['Kühlschrank','Fridge','Hladnjak'],['Ofen','Oven','Pećnica'],['Kochfeld','Hob','Ploča za kuhanje'],['Boiler','Water heater','Bojler'],['Waschmaschine','Washing machine','Perilica rublja'],['Spülmaschine','Dishwasher','Perilica posuđa'],['Wasserpumpe','Water pump','Pumpa za vodu'],['Neue Dusche','New shower','Novi tuš'],['Smart-Lock-Schlüssel','Smart lock keys','Ključevi pametne brave'],['TV','TV','TV'],['{n} Stück','{n} pcs','{n} kom'],
['Glasfaser ans Haus anschließen','Connect the house to fibre','Spojiti kuću na optiku'],['Neue Sprechanlage (Tuya)','New intercom (Tuya)','Novi interfon (Tuya)'],['Sonnenschutzsegel über dem Hof','Shade sail over the courtyard','Jedro za sjenu iznad dvorišta'],['Lüftung (unten Eingangsbereich, Waschküche/WC oben)','Ventilation (entrance below, laundry/WC above)','Ventilacija (dolje ulaz, praonica/WC gore)'],['Rollos auf Elektro umrüsten (Tuya)','Convert blinds to electric (Tuya)','Rolete na električne (Tuya)'],
['My Capital','My Capital','My Capital']
];
const PREFIX=[['Kündigungsfrist ','Notice deadline ','Otkazni rok '],['Vertragsende ','Contract end ','Kraj ugovora '],['Mieterwechsel ','Tenant change ','Promjena najmoprimca '],['Fixkosten ','Fixed costs ','Fiksni troškovi '],['Geräte ','Appliances ','Uređaji '],['Immobilie: ','Property: ','Nekretnina: '],['Darlehen ','Loan ','Zajam '],['Miete ','Rent ','Najam '],['Auszug ','Move-out ','Iseljenje '],['Einzug ','Move-in ','Useljenje '],['Offen ','Open ','Otvoreno '],['Privat · ','Private · ','Privatno · '],['Rollos auf Elektro umrüsten (Tuya), ','Convert blinds to electric (Tuya), ','Rolete na električne (Tuya), ']];
I18N.push(['Jahresbericht {n}','Annual report {n}','Godišnji izvještaj {n}'],['Einheit','Unit','Jedinica'],['Monate bezahlt','Months paid','Plaćeni mjeseci'],['Mieteinnahmen','Rental income','Prihod od najma'],['Summe Mieten','Total rent','Ukupno najam'],['Summe Ausgaben','Total expenses','Ukupno troškovi'],['Betrag','Amount','Iznos'],['Ergebnis vor Steuer','Result before tax','Rezultat prije poreza'],['Steuer geschätzt ({n} auf {n} der Miete)','Estimated tax ({n} on {n} of rent)','Procijenjeni porez ({n} na {n} najma)'],['Immobilien gesamt: Einnahmen {n} · Ausgaben {n}','Properties total: income {n} · expenses {n}','Nekretnine ukupno: prihodi {n} · troškovi {n}'],['Weitere Einnahmen','Other income','Ostali prihodi'],['Summe','Total','Ukupno'],['Private Ausgaben nach Kategorie','Private expenses by category','Privatni troškovi po kategoriji'],['zurückgezahlt','repaid','vraćeno'],['offen {n}','open {n}','otvoreno {n}'],['Kontostände','Account balances','Stanja računa'],['Die Steuerwerte sind eine Schätzung aus der App und ersetzen keine Steuerberatung.','Tax figures are an estimate from the app and do not replace tax advice.','Porezni iznosi su procjena aplikacije i ne zamjenjuju porezno savjetovanje.'],[' (Beleg in der App)',' (receipt in app)',' (račun u aplikaciji)']);
PREFIX.push(['Auffällig in ','Unusual in ','Neuobičajeno u '],['Kontoauszug ','Statement ','Izvadak '],['Stand ','Balance ','Stanje '],['offen ','open ','otvoreno ']);
I18N.push(['Fixkosten','Fixed costs','Fiksni troškovi'],['z. B. 1. Kat, Keller','e.g. 1st floor, basement','npr. 1. kat, podrum'],['z. B. Gebäudeversicherung zahlen','e.g. pay building insurance','npr. platiti osiguranje zgrade'],
['Zusammen etwa {n} im Monat. Viele kleine Beträge fallen kaum auf. Prüfe, ob sich das lohnt.','Together about {n} per month. Many small amounts go unnoticed. Check whether it is worth it.','Ukupno oko {n} mjesečno. Mnogi mali iznosi jedva se primijete. Provjeri isplati li se.'],
['Zusammen etwa {n} im Monat. Viele kleine Beträge fallen kaum auf. Prüfe, ob sich das lohnt und ob die Werbung Kunden bringt.','Together about {n} per month. Many small amounts go unnoticed. Check whether it is worth it and whether the ads bring customers.','Ukupno oko {n} mjesečno. Mnogi mali iznosi jedva se primijete. Provjeri isplati li se i donosi li oglašavanje kupce.'],
['Etwa {n} im Monat. Brauchst du das noch, oder gibt es einen günstigeren Tarif?','About {n} per month. Do you still need it, or is there a cheaper plan?','Oko {n} mjesečno. Treba li ti to još ili postoji jeftinija tarifa?'],
['{n} deiner privaten Ausgaben, etwa {n} im Monat. Hier lohnt sich ein genauer Blick.','{n} of your private expenses, about {n} per month. Worth a closer look.','{n} tvojih privatnih troškova, oko {n} mjesečno. Vrijedi pogledati pobliže.'],
['Ziel {n} als {n}-Jahres-Puffer, geplant mit {n} im Jahr ab {n}. Ein Teil des freien Geldes kann die Rücklage schneller auffüllen.','Target {n} as a {n}-year buffer, planned with {n} per year from {n}. Part of the spare money can fill the reserve faster.','Cilj {n} kao pričuva za {n} godina, planirano {n} godišnje od {n}. Dio slobodnog novca može brže napuniti pričuvu.'],
['{n} sind noch nicht zurückgezahlt.','{n} not yet repaid.','{n} još nije vraćeno.'],
['Miete {n} · Fixkosten {n} · Steuer ca. {n} = {n} im Monat','Rent {n} · fixed costs {n} · tax approx. {n} = {n} per month','Najam {n} · fiksni troškovi {n} · porez oko {n} = {n} mjesečno'],
['Bruttorendite {n} · Nettorendite {n} · Amortisation ca. {n} Jahre','Gross yield {n} · net yield {n} · payback approx. {n} years','Bruto prinos {n} · neto prinos {n} · povrat oko {n} godina'],
['Bruttorendite {n} · Nettorendite {n}','Gross yield {n} · net yield {n}','Bruto prinos {n} · neto prinos {n}'],
['{n} Buchungen · {n}','{n} transactions · {n}','{n} transakcija · {n}'],['{n} · Miete als bezahlt markiert','{n} · Rent marked as paid','{n} · Najam označen kao plaćen'],['Miete als bezahlt markiert','Rent marked as paid','Najam označen kao plaćen'],['Verträge','Contracts','Ugovori']);
PREFIX.push(['Kauf ','Purchase ','Kupnja ']);
const RX=[[/^(.+): (\d+) kleine Zahlungen$/,(m,L)=>m[1]+': '+m[2]+(L==='en'?' small payments':' malih plaćanja')],[/^(.+): regelmäßige Zahlung$/,(m,L)=>m[1]+(L==='en'?': regular payment':': redovito plaćanje')],[/^(.+) ist dein größter Posten$/,(m,L)=>(L==='en'?'Biggest item: ':'Najveća stavka: ')+(TMAP.get(m[1])||m[1])],
[/^(\d+) Maßnahmen bis (\d+) für etwa (.+?): (.+)\. Was den Mietwert erhöht oder Reparaturen vermeidet, zuerst\.$/,(m,L)=>L==='en'?m[1]+' measures by '+m[2]+' for about '+m[3]+': '+m[4]+'. Do whatever raises rental value or prevents repairs first.':m[1]+' mjera do '+m[2]+' za oko '+m[3]+': '+m[4]+'. Najprije ono što povećava vrijednost najma ili sprječava popravke.']];
/* ---------- Übersetzungs-Maschine ---------- */
const MONTHS_L={de:MONTHS.slice(),en:['January','February','March','April','May','June','July','August','September','October','November','December'],hr:['Siječanj','Veljača','Ožujak','Travanj','Svibanj','Lipanj','Srpanj','Kolovoz','Rujan','Listopad','Studeni','Prosinac']};
/* Zeichen im Wörterbuch: {n} Zahl oder Betrag, {q} Name in „…“, {s} beliebiger Text (bleibt so), {l} ebenso, aber im Kroatischen klein (Monatsnamen),
   {t} Text, der selbst übersetzt wird. Nur in der Übersetzung: {1}, {2} … feste Stelle, {eins|wenige|viele} (en: {eins|viele}) passend zur Zahl davor, am Satzanfang und mit > zur nächsten Zahl */
const NUMSRC='[−+\\-]?\\d(?:[\\d.,]*\\d)?(?:\\s?(?:Tsd\\.\\s)?€)?(?:\\s?%)?×?',NUMRE=new RegExp(NUMSRC,'g'),QNRE=new RegExp('„([^“]*)“|'+NUMSRC,'g');
let LANG='de',TMAP=null,TPAT=[],TCACHE=new Map(),PRUL=null;const TRDONE=new WeakMap();
function langPref(){try{return (S&&S.settings&&S.settings.lang)||localStorage.getItem('djc-lang')||'auto'}catch(e){return 'auto'}}
function resolveLang(p){if(p==='de'||p==='en'||p==='hr')return p;const n=((navigator.languages&&navigator.languages[0])||navigator.language||'de').slice(0,2).toLowerCase();return n==='de'?'de':['hr','bs','sr','sh','me'].includes(n)?'hr':'en'}
function trPat(k,t){const V=[],q=x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');let re='^',z=0,m,lit='';const R=/\{([nqstl])\}/g;
  const add=x=>{re+=q(x);if(x.length>lit.length)lit=x};
  while(m=R.exec(k)){add(k.slice(z,m.index));V.push(m[1]);re+=m[1]==='n'?'('+NUMSRC+')':m[1]==='q'?'([^“]*)':'((?:\\d\\.(?=\\s)|[^.!?]|[.!?](?!\\s[A-ZÄÖÜ]))+?)';/* nicht über ein Satzende hinweg */z=R.lastIndex}
  add(k.slice(z));return {re:new RegExp(re+'$'),t,V,lit}}
function applyLang(){LANG=resolveLang(langPref());MONTHS.splice(0,12,...MONTHS_L[LANG]);MON3.splice(0,12,...MONTHS.map(m=>m.slice(0,3)));document.documentElement.lang=LANG;
  const i=LANG==='en'?1:2;TMAP=new Map();TPAT=[];TCACHE=new Map();if(LANG==='de')return;
  try{PRUL=new Intl.PluralRules(LANG)}catch(e){PRUL=null}
  const fx=x=>LANG==='hr'&&x?x.replace(/“/g,'”'):x;/* kroatische Anführungszeichen: „…” */
  I18N.forEach(r=>{if(/\{[stl]\}/.test(r[0])||(/\{n\}/.test(r[0])&&/\d/.test(r[0]))/* feste Zahl im Satz */)TPAT.push(trPat(r[0],fx(r[i])));else TMAP.set(r[0],fx(r[i]))});TPAT.sort((a,b)=>b.lit.length-a.lit.length)}
/* Übersetzung mit den gefundenen Werten füllen. V = [[Art, Wert], …] */
const trNum=x=>+x.replace(/[^\d,]/g,'').replace(',','.')||0;
function trFill(t,V){const c={};let num=null;
  return t.replace(/\{(\d|[nqstl])\}|\{([^{}|]*)\|([^{}|]*)(?:\|([^{}|]*))?\}/g,(m,p,a,b,d)=>{
    if(p==null){let z=num;if(num==null||a[0]==='>'){const v=V.filter(x=>x[0]==='n')[c.n||0];z=v?trNum(v[1]):0;if(a[0]==='>')a=a.slice(1)}const f=PRUL?PRUL.select(z):z===1?'one':'other';return f==='one'?a:f==='few'||d==null?b:d}
    const v=/\d/.test(p)?V[p-1]:V.filter(x=>x[0]===p)[(c[p]=(c[p]||0)+1)-1];if(!v)return '';
    if(v[0]==='n'){num=trNum(v[1]);return v[1].replace('Tsd.',LANG==='en'?'k':'tis.')}
    if(v[0]==='t'){const r=trCore(v[1]);return r==null?v[1]:r}
    return v[0]==='l'&&LANG==='hr'?v[1].toLowerCase():v[1]})}
/* Monatsnamen im kroatischen Satz: klein und gebeugt (u prosincu, od prosinca, za veljaču) */
const HR_MON={gen:['siječnja','veljače','ožujka','travnja','svibnja','lipnja','srpnja','kolovoza','rujna','listopada','studenoga','prosinca'],loc:['siječnju','veljači','ožujku','travnju','svibnju','lipnju','srpnju','kolovozu','rujnu','listopadu','studenome','prosincu']};
const HR_MRE=/(\S+)(\s+\(?)(siječanj|veljača|ožujak|travanj|svibanj|lipanj|srpanj|kolovoz|rujan|listopad|studeni|prosinac)(?![a-zčćžšđ])/gi;
function hrMon(t){return t.replace(HR_MRE,(m,w,sp,mo)=>{if(/[.!?·›–]$/.test(w))return m;const x=mo.toLowerCase(),i=MONTHS_L.hr.findIndex(y=>y.toLowerCase()===x),p=w.toLowerCase().replace(/^[„(]/,'');
  return w+sp+(p==='u'?HR_MON.loc[i]:/^(od|do|iz|prije|nakon|poslije|oko)$/.test(p)?HR_MON.gen[i]:p==='za'&&i===1?'veljaču':x)})}
const hasTx=x=>/[A-Za-zÄÖÜäöüß]{2}/.test(x);
/* mehrere Teile: nur gültig, wenn jeder Teil mit Text übersetzt werden kann */
function trAll(P){const R=[];for(const x of P){if(!hasTx(x)){R.push(x);continue}const r=trCore(x);if(r==null)return null;R.push(r)}return R}
function trCore(s){if(TCACHE.has(s))return TCACHE.get(s);if(TCACHE.size>5000)TCACHE.clear();TCACHE.set(s,null);const r=trFind(s);TCACHE.set(s,r);return r}
function trFind(s){let V=[],m,r;const get=k=>TMAP.has(k)?trFill(TMAP.get(k),V):null;
  if((r=get(s))!=null)return r;
  let k=s.replace(NUMRE,x=>{V.push(['n',x]);return '{n}'});if(V.length&&(r=get(k))!=null)return r;
  if(!/[.!?…]$/.test(s)&&(r=get(k+'.'))!=null)return r.replace(/\.$/,'');/* Satz ohne Punkt am Ende */
  if(s.includes('„')){V=[];k=s.replace(QNRE,(x,q)=>{if(q!=null){V.push(['q',q]);return '„{q}“'}V.push(['n',x]);return '{n}'});if((r=get(k))!=null)return r;
    V=[];k=s.replace(/„([^“]*)“/g,(x,q)=>{V.push(['n',q]);return '„{n}“'});if((r=get(k))!=null)return r}/* ältere Einträge mit „{n}“ */
  for(const p of TPAT)if(s.includes(p.lit)&&(m=s.match(p.re)))return trFill(p.t,p.V.map((x,j)=>[x,m[j+1]]));
  for(const [re,f] of RX)if(m=s.match(re))return f(m,LANG);
  /* mehrere Sätze */
  const P=s.split(/([.!?…])\s+(?=[A-ZÄÖÜ„✓(\d])/);if(P.length>1){const L=[];
    for(let j=0;j<P.length;j+=2){const x=P[j]+(P[j+1]||''),l=L[L.length-1]||'';/* „ca. 5 €“ und „14. Oktober“ sind kein Satzende */
      if(/(^|[\s(])(ca|z|B|Nr|inkl|bzw|max|mind)\.$/.test(l)||(/\d\.$/.test(l)&&MONTHS_L.de.some(m=>x.startsWith(m))))L[L.length-1]+=' '+x;else L.push(x)}
    if(L.length>1&&(r=trAll(L)))return r.join(' ')}
  const i=LANG==='en'?1:2;
  for(const p of PREFIX)if(s.startsWith(p[0])&&s.length>p[0].length&&(p[0].includes(' · ')||!s.includes(' · '))){const x=s.slice(p[0].length),y=hasTx(x)?trCore(x.trim()):null;return p[i]+(y==null?x:x.match(/^\s*/)[0]+y)}
  if(m=s.match(/^(.+) entfernen$/))return (LANG==='en'?'Remove ':'Ukloni ')+(TMAP.get(m[1])||m[1]);
  /* Aufzählungen mit Punkt oder Doppelpunkt: einzelne Teile dürfen bleiben (Namen) */
  for(const sep of [' · ',': '])if(s.includes(sep)){let ch=false;const P=s.split(sep).map(x=>{const y=trCore(x);if(y!=null){ch=true;return y}return x});if(ch)return P.join(sep)}
  /* Zeichen davor und dahinter */
  if((m=s.match(/^([·,;:.(–−+=→•✓✕✗×🔒↻↓↑▲▼✎]+\s*)(.+)$/u))&&hasTx(m[2])&&(r=trCore(m[2]))!=null)return m[1]+r;
  for(let e=s;m=e.match(/^(.*?\S)(\s*[›….:,;)!?·→(])$/);){e=m[1];if((r=trCore(e))!=null)return r+s.slice(e.length)}
  if(m=s.match(/^(.+?) \(([^()]+)\)$/)){const x=trCore(m[1]),y=trCore(m[2]);if(x!=null||y!=null)return (x==null?m[1]:x)+' ('+(y==null?m[2]:y)+')'}
  if(s.includes(', ')&&(r=trAll(s.split(', '))))return r.join(', ');
  if(/Tsd\. €/.test(s))return s.replace(/Tsd\. €/g,LANG==='en'?'k €':'tis. €');
  return null}
function tr(s){if(LANG==='de'||!s)return s;const a=s.match(/^\s*/)[0],b=s.match(/\s*$/)[0],c=s.trim();if(!c||!/[A-Za-zÄÖÜäöüß]/.test(c))return s;const r=trCore(c);return r==null?s:(/^[.,;:!?)]/.test(r)?'':a)+(LANG==='hr'?hrMon(r):r)+b}
const TR_ATTR=['placeholder','aria-label','title'];
function trNode(root){if(LANG==='de'||!root)return;
  const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;const L=[];while(n=w.nextNode())L.push(n);
  L.forEach(t=>{const p=t.parentNode;if(!p||p.nodeName==='SCRIPT'||p.nodeName==='STYLE'||p.nodeName==='TEXTAREA')return;if(TRDONE.get(t)===t.nodeValue)return;const o=t.nodeValue,r=tr(o);
    if(r!==o){if(p.nodeName==='OPTION'&&!p.hasAttribute('value')&&p.parentNode&&p.parentNode.nodeName!=='DATALIST')p.setAttribute('value',o.trim());t.nodeValue=r}TRDONE.set(t,t.nodeValue)});
  if(root.querySelectorAll)[root,...root.querySelectorAll('[placeholder],[aria-label],[title]')].forEach(el=>{if(!el.getAttribute)return;TR_ATTR.forEach(a=>{const v=el.getAttribute(a);if(v){const r=tr(v);if(r!==v)el.setAttribute(a,r)}})})}
function trHtml(html){if(LANG==='de')return html;const d=new DOMParser().parseFromString(html,'text/html');trNode(d.body);d.title=tr(d.title);d.documentElement.lang=LANG;return '<!DOCTYPE html>'+d.documentElement.outerHTML}
let trBusy=false;const trObs=new MutationObserver(ms=>{if(trBusy||LANG==='de')return;trBusy=true;try{ms.forEach(m=>{if(m.type==='characterData')trNode(m.target.parentNode);else trNode(m.target)})}finally{trObs.takeRecords();trBusy=false}});
function trStart(){['root','modal','toast'].forEach(id=>{const el=document.getElementById(id);if(el){trObs.observe(el,{childList:true,subtree:true,characterData:true});trNode(el)}})}
function setLang(v){S.settings=S.settings||{};S.settings.lang=v;try{localStorage.setItem('djc-lang',v)}catch(e){}save();applyLang();render();toast(tr('Gespeichert.'))}
RX.push([new RegExp('^Miete (.+) ('+MONTHS_L.hr.concat(MONTHS_L.en).join('|')+') (\\d{4})$'),(m,L)=>L==='en'?'Rent '+m[1]+' for '+m[2]+' '+m[3]:'Najam '+m[1]+' za '+m[2]+' '+m[3]]);
applyLang();trStart();

/* ---------- Schnellbefehle (langes Drücken aufs App-Symbol) ---------- */
let GO=null;try{const q=new URLSearchParams(location.search);GO=q.get('go');if(GO)history.replaceState(null,'',location.pathname+location.hash)}catch(e){}
function runGo(){const g=GO;GO=null;if(!g)return;
  if(g==='miete'&&immoOn()){ui.immo='miete';saveUi();if(location.hash!=='#immo')location.hash='#immo';else render();return}
  if(location.hash&&location.hash!=='#start'){location.hash='#start'}
  setTimeout(()=>{
    if(g==='ausgabe')manualDlg('expense');
    else if(g==='upload')modal('<h3>Kontoauszug hochladen</h3><p class="hint">PDF oder CSV aus dem Online-Banking</p><div class="mact"><button data-act="close">Abbrechen</button><button class="primary" data-act="pickFile">Datei auswählen</button></div>');
    else if(g==='beleg')modal('<h3>Beleg fotografieren</h3><p class="hint">Foto speichern und Ausgabe eintragen</p><div class="mact"><button data-act="close">Abbrechen</button><button class="primary" data-act="pickReceipt">Kamera öffnen</button></div>');
  },80)}
I18N.push(['Datei auswählen','Choose file','Odaberi datoteku'],['Kamera öffnen','Open camera','Otvori kameru']);

/* ---------- Bankverbindung (Enable Banking über eigenen Cloudflare-Vermittler) ---------- */
const BK_CB=(()=>{try{const q=new URLSearchParams(location.search);if(q.get('code')||q.get('error')){const r={code:q.get('code'),state:q.get('state'),error:q.get('error'),desc:q.get('error_description')};history.replaceState(null,'',location.pathname+location.hash);return r}}catch(e){}return null})();
let bkBusy=false;
const bk=()=>{S.bank=S.bank||{url:'',key:'',conns:[],lastFetch:0};S.bank.conns=S.bank.conns||[];return S.bank};
const bkReady=()=>{if(loggedIn())return !!acct.bank;const b=bk();return !!(b.url&&b.key)};
const bkRedirect=()=>location.origin+location.pathname.replace(/index\.html$/,'');
async function bkApi(path,opt){const b=bk();let r;const li=loggedIn();
  try{r=await fetch((li?SRV:b.url.replace(/\/+$/,''))+path,Object.assign({},opt||{},{headers:li?{Authorization:'Bearer '+acct.token,'Content-Type':'application/json'}:{'X-DJC-Key':b.key,'Content-Type':'application/json'}}))}catch(e){throw {code:'NETWORK'}}
  let j={};try{j=await r.json()}catch(e){}
  if(!r.ok)throw {code:j.error||('HTTP_'+r.status),msg:j.message||'',status:r.status};return j}
function bkErrText(e){const c=e&&e.code;
  if(c==='NETWORK')return 'Der Vermittler ist nicht erreichbar. Prüfe die Adresse und die Internetverbindung.';
  if(c==='WRONG_KEY')return 'Der Zugangsschlüssel passt nicht zu dem bei Cloudflare.';
  if(c==='FORBIDDEN_ORIGIN')return 'Der Vermittler erlaubt diese App-Adresse nicht (ALLOWED_ORIGIN).';
  if(c==='NOT_CONFIGURED')return 'Beim Vermittler fehlen EB_APP_ID, EB_KEY oder ACCESS_KEY.';
  if(c==='NO_SESSION')return 'Bitte melde dich erneut an.';
  if(c==='BANK_NOT_ALLOWED')return 'Bankverbindung ist für dein Konto nicht freigeschaltet.';
  if(c==='EXPIRED_SESSION')return 'Die Freigabe der Bank ist abgelaufen. Bitte neu verbinden.';
  return 'Fehler von der Bank-Schnittstelle'+(c?' ('+c+')':'')+'.'}
function bkSection(){const b=bk();const T=todayISO();const LI=loggedIn();if(LI&&!acct.bank)return '<section class="group"><h3>Bankverbindung</h3><p class="hint">Bankverbindung ist für dein Konto nicht freigeschaltet.</p></section>';
  const conns=b.conns.map((c,i)=>{const until=(c.valid_until||'').slice(0,10),d=until?daysTo(until):999,exp=c.err==='expired'||d<0;
    return '<div class="erow"><span><b>'+esc(c.aspsp.name)+'</b><small>'+(exp?'Abgelaufen, bitte neu verbinden':'Verbunden bis '+dfmt(until))+' · <span>'+c.accounts.length+(c.accounts.length===1?' Konto':' Konten')+'</span></small></span><span class="form" style="margin:0;flex-wrap:nowrap;flex-shrink:0;align-items:center">'+(exp||d<=14?'<button class="small primary" data-act="bkRenew" data-i="'+i+'">Neu verbinden</button>':'')+'<button class="small" data-act="bkRemove" data-i="'+i+'" aria-label="Entfernen">×</button></span></div>'}).join('');
  return '<section class="group"><h3>Bankverbindung</h3>'
    +(bkReady()?(b.conns.length?'<div class="elist">'+conns+'</div>':'<p class="hint">Noch keine Bank verbunden.</p>')
      +'<div class="form"><button data-act="bkConnect">+ Bank verbinden</button>'+(LI?'':'<button data-act="bkFetch">Jetzt abrufen</button>')+'</div>'
      +(b.lastFetch&&!LI?'<p class="hint">Zuletzt abgerufen: '+dfmt(new Date(b.lastFetch).toISOString().slice(0,10))+' '+new Date(b.lastFetch).toTimeString().slice(0,5)+'</p>':'')
      +(LI?'':'<details class="bkset"'+(b.conns.length?'':' open')+'><summary>Einstellungen</summary>'+bkSetupForm()+'</details>')
      :'<p class="hint">Holt Umsätze und Kontostände direkt von der Bank. Dafür brauchst du einmalig ein kostenloses Konto bei Enable Banking und einen eigenen Vermittler bei Cloudflare.</p>'+bkSetupForm())
    +'</section>'}
function bkSetupForm(){const b=bk();return '<label>Adresse des Vermittlers<input id="f-bkurl" value="'+esc(b.url||'')+'" placeholder="https://djc-bank.….workers.dev" inputmode="url"></label>'
  +'<label>Zugangsschlüssel<input id="f-bkkey" value="'+esc(b.key||'')+'" autocomplete="off" spellcheck="false"></label>'
  +'<div class="form"><button data-act="bkGenKey">Schlüssel erzeugen</button><button data-act="bkCopyKey">Schlüssel kopieren</button><button class="primary" data-act="bkSave">Speichern & testen</button></div>'
  +'<p class="hint">Den Zugangsschlüssel trägst du bei Cloudflare als ACCESS_KEY ein. Er steht nur hier in der App und in deinem Backup.</p>'}
function bkGenKey(){const a=new Uint8Array(24);crypto.getRandomValues(a);return Array.from(a,x=>x.toString(16).padStart(2,'0')).join('')}
async function bkSaveSetup(){const b=bk();b.url=$('#f-bkurl').value.trim().replace(/\/+$/,'');b.key=$('#f-bkkey').value.trim();
  if(b.url&&!/^https:\/\//.test(b.url)&&!/^http:\/\/localhost/.test(b.url)){toast('Die Adresse muss mit https:// beginnen.');return}
  save();render();if(!bkReady()){toast('Gespeichert.');return}
  try{await bkApi('/ping');toast('Verbindung zum Vermittler klappt.')}catch(e){toast(bkErrText(e))}}
const BK_COUNTRIES=[['DE','Deutschland'],['HR','Kroatien'],['AT','Österreich']];
function bkConnectDlg(country){country=country||'DE';
  modal('<div class="mhead"><div><h3>Bank verbinden</h3><small>Du meldest dich gleich direkt bei deiner Bank an.</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div>'
    +'<label>Land<select id="f-bkc">'+BK_COUNTRIES.map(([v,t])=>'<option value="'+v+'"'+sel(v===country)+'>'+t+'</option>').join('')+'</select></label>'
    +'<label>Bank suchen<input id="f-bkq" placeholder="z. B. DKB, Santander, Raiffeisen"></label><div id="bklist" class="elist"><p class="hint">Wird geladen …</p></div>');
  bkLoadList(country)}
let bkList=[];
async function bkLoadList(c){const el=$('#bklist');try{const j=await bkApi('/aspsps?country='+c);bkList=j.aspsps||[];bkRenderList()}catch(e){if(el)el.innerHTML='<p class="neg">'+esc(tr(bkErrText(e)))+'</p>'}}
function bkRenderList(){const el=$('#bklist');if(!el)return;const q=nrm(($('#f-bkq')||{}).value||'');const L=bkList.filter(a=>!q||nrm(a.name).includes(q)).slice(0,40);
  el.innerHTML=L.length?L.map(a=>'<button class="erow btnrow" data-act="bkStart" data-v="'+esc(a.name)+'" data-c="'+esc(a.country)+'"><span><b>'+esc(a.name)+'</b></span><span>›</span></button>').join(''):'<p class="hint">Keine Bank gefunden.</p>'}
async function bkStart(name,country){const st=bkGenKey();try{localStorage.setItem('djc-bstate',JSON.stringify({st,name,country,t:Date.now()}))}catch(e){}
  toast('Weiter zur Bank …');
  try{const j=await bkApi('/auth',{method:'POST',body:JSON.stringify({name,country,state:st,redirect_url:bkRedirect()})});save();setTimeout(()=>{location.href=j.url},50)}catch(e){toast(bkErrText(e))}}
async function bkCallback(cb){let st=null;try{st=JSON.parse(localStorage.getItem('djc-bstate')||'null')}catch(e){}
  if(cb.error){toast('Die Bank hat die Freigabe abgebrochen.');return}
  if(!st||st.st!==cb.state){toast('Die Rückmeldung der Bank passt nicht zu dieser App. Bitte erneut verbinden.');return}
  try{localStorage.removeItem('djc-bstate')}catch(e){}
  if(!bkReady()){toast('Bitte zuerst den Vermittler unter „Mehr“ einrichten.');return}
  toast('Bank wird verbunden …');
  let j;try{j=await bkApi('/session',{method:'POST',body:JSON.stringify({code:cb.code})})}catch(e){toast(bkErrText(e));return}
  const b=bk();const name=(j.aspsp&&j.aspsp.name)||st.name,country=(j.aspsp&&j.aspsp.country)||st.country;
  const old=b.conns.filter(c=>c.aspsp.name===name&&c.aspsp.country===country);
  const accounts=(j.accounts||[]).map(a=>{const iban=normIban(a.iban);let acc=iban&&S.accounts.find(x=>normIban(x.iban)===iban);
    if(!acc){acc={id:uid(),name:name+(a.name?' '+a.name:iban?' …'+iban.slice(-4):''),type:'bank',iban,history:[],note:''};S.accounts.push(acc)}
    const prev=old.flatMap(c=>c.accounts).find(x=>x.iban&&x.iban===iban);
    return {uid:a.uid,iban,name:a.name||'',accId:acc.id,last:prev?prev.last:''}});
  b.conns=b.conns.filter(c=>!old.includes(c));
  b.conns.push({sid:j.session_id,aspsp:{name,country},valid_until:j.valid_until||'',accounts,err:''});
  save();render();
  if(!accounts.length){toast('Verbunden, aber die Bank hat keine Konten geliefert. Ist das Konto bei Enable Banking freigeschaltet (Linked Accounts)?');return}
  await bkFetch(true);bkSchedPush(true).then(()=>render())}
function nameSim(x,y){const A=payeeKey(x).split(' ').filter(w=>w.length>1),B=payeeKey(y).split(' ').filter(w=>w.length>1);if(!A.length||!B.length)return false;const [s,l]=A.length<=B.length?[A,B]:[B,A];return s.length>=2?s.every(w=>l.includes(w)):(l.length<=2&&l.includes(s[0]))}
const txSig=(acc,t)=>[acc||'',t.amount.toFixed(2),nrm(t.name||''),nrm(t.purpose||'')].join('|');
function bkIngest(a,txs,bals,T){let added=0,auto=0,dup=0;const used=new Set();
  const inc=txs.filter(x=>x.status!=='PDNG'&&x.status!=='PNDG').map(bkMap);
  /* 1.46.6: zwei gleiche Buchungen am selben Tag (gleicher Betrag, Absender, Text) ohne Bank-ID bekamen dieselbe ID – die zweite fiel als „doppelt“ raus. Jetzt bekommt jede Wiederholung eine laufende Nummer. */
  {const seen={};for(const t of inc){const n=seen[t.ebid]=(seen[t.ebid]||0)+1;if(n>1)t.ebid+='#'+(n-1)}}
  const incIds=new Set(inc.map(t=>t.ebid));
  for(const t of inc){if(!t.amount)continue;
    if(S.txs.some(y=>y.ebid===t.ebid&&Math.abs(y.amount-t.amount)<0.005)){dup++;continue}
    if(S.txs.some(y=>y.ebid===t.ebid))t.ebid+='|'+t.amount.toFixed(2);
    {const sg=txSig(a.accId,t),d0=Date.parse(t.date),long=(t.name+t.purpose).length>=6;
      const tw=S.txs.find(y=>y.ebid&&!incIds.has(y.ebid)&&!used.has(y.id)&&(y.accountId||'')===(a.accId||'')&&txSig(y.accountId,y)===sg&&Math.abs(Date.parse(y.date)-d0)<=(long?2:0)*864e5);
      if(tw){used.add(tw.id);dup++;continue}
      const cx=t.name&&S.txs.find(y=>!used.has(y.id)&&(y.accountId||'')!==(a.accId||'')&&y.type!=='ignore'&&y.date===t.date&&Math.abs(y.amount-t.amount)<0.005&&(!y.ebid||!incIds.has(y.ebid))&&nameSim(y.name,t.name));
      if(cx){used.add(cx.id);dup++;continue}}
    const m=bkFuzzy(a.accId,t.amount,t.date,used,y=>!y.ebid);if(m){used.add(m.id);if(m.src==='manual')manMerge(m,t,t.ebid);else m.ebid=t.ebid;dup++;continue}
    const tx={id:uid(),key:txKey(t),ebid:t.ebid,src:'bank',date:t.date,amount:t.amount,name:t.name,iban:t.iban,purpose:t.purpose,type:'open',unitId:'',propertyId:'',category:'',forMonth:'',accountId:a.accId};
    if(autoAssign2(tx)){auto++;if(tx.type==='rent')dedupeExcel(tx)}if(a.last)tx.nw=Date.now();/* 1.49.0: der erste Abruf eines Kontos (89 Tage) zählt nicht als neu */S.txs.push(tx);added++}
  const L=bals||[];const pick=BK_BAL.map(k=>L.find(z=>z.balance_type===k)).find(Boolean)||L[0];
  if(pick&&pick.balance_amount){const ac=accOf(a.accId);if(ac){const v=Math.round(parseFloat(pick.balance_amount.amount)*100)/100;if(isFinite(v))balPut(ac,T,v)}}
  else if(!L.length){/* 1.39.0: Bank lieferte keinen Stand (Raiffeisen spart Abrufe) – Stand = letzter Stand + neuere Buchungen */
    const ac=accOf(a.accId);if(ac&&(ac.history||[]).length){balSort(ac);const H=ac.history,l=H[H.length-1];if(l.date<T){const sum=S.txs.filter(t=>t.accountId===ac.id&&(t.ebid||t.src==='bank')&&t.date>l.date&&t.date<=T).reduce(/* 1.49.0: vorgemerkte Buchungen erst am Buchungstag, sonst täglich erneut abgezogen */(x,t)=>x+t.amount,0);balPut(ac,T,Math.round((l.value+sum)*100)/100)}}}
  if(!a.last||a.last<T)a.last=T;return {added,auto,dup}}
/* ---------- Automatischer Abruf (Worker-Zeitplan 9/14/18 Uhr, Ende-zu-Ende verschlüsselt) ---------- */
let bkSched={active:false,hours:[9,14,18],last_run:0,ok:null};
const b64d=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function bkKeys(){const b=bk();if(b.ek&&b.ek.priv&&b.ek.pub)return b.ek;
  const k=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveKey']);
  const pub=await crypto.subtle.exportKey('jwk',k.publicKey),priv=await crypto.subtle.exportKey('jwk',k.privateKey);
  b.ek={pub:{kty:'EC',crv:'P-256',x:pub.x,y:pub.y},priv};save();return b.ek}
async function bkOpenBlob(blob){const o=JSON.parse(blob),ek=bk().ek;if(!ek)throw new Error('nokey');
  const priv=await crypto.subtle.importKey('jwk',ek.priv,{name:'ECDH',namedCurve:'P-256'},false,['deriveKey']);
  const pub=await crypto.subtle.importKey('jwk',o.epk,{name:'ECDH',namedCurve:'P-256'},false,[]);
  const key=await crypto.subtle.deriveKey({name:'ECDH',public:pub},priv,{name:'AES-GCM',length:256},false,['decrypt']);
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b64d(o.iv)},key,b64d(o.ct))))}
async function bkSchedPush(force){if(!loggedIn()||!acct.bank)return;const b=bk();
  const acc=b.conns.filter(c=>c.err!=='expired').flatMap(c=>c.accounts.map(a=>{const o={uid:a.uid,last:a.last||''};if(/raiffeisen|rba/i.test((c.aspsp&&c.aspsp.name)||''))o.lim=1;return o}));
  let ek=null;if(acc.length)ek=await bkKeys();
  const body={pub:ek?JSON.stringify(ek.pub):'',accounts:acc},sig=JSON.stringify([ek&&ek.pub.x,acc.map(a=>a.uid+(a.lim?'!':''))]);
  let prev=null;try{prev=JSON.parse(localStorage.getItem('djc-sched')||'null')}catch(e){}
  try{if(force||!prev||prev.sig!==sig||Date.now()-prev.t>12*3600e3){const j=await bkApi('/sched',{method:'PUT',body:JSON.stringify(body)});bkSched.active=!!j.active;if(j.hours)bkSched.hours=j.hours;try{localStorage.setItem('djc-sched',JSON.stringify({sig,t:Date.now()}))}catch(e){}}
    const g=await bkApi('/sched');Object.assign(bkSched,g,{ok:true})}
  catch(e){bkSched.ok=false;bkSched.active=false}}
let bkInboxBusy=false,bkInboxT=0;
async function bkInbox(){if(bkInboxBusy||!loggedIn()||!acct.bank||!bk().ek)return;bkInboxBusy=true;bkInboxT=Date.now();
  try{const j=await bkApi('/inbox');const items=j.items||[];if(!items.length)return;const b=bk();let added=0,auto=0,ids=[],last=0;
    for(const it of items){let p;try{p=await bkOpenBlob(it.blob)}catch(e){continue}ids.push(it.id);const T=new Date(p.at||it.created).toISOString().slice(0,10);last=Math.max(last,p.at||it.created);
      for(const r of p.results||[]){const c=b.conns.find(c=>c.accounts.some(a=>a.uid===r.uid));if(!c)continue;const a=c.accounts.find(a=>a.uid===r.uid);
        if(r.err){if(r.err==='EXPIRED_SESSION')c.err='expired';else{c.lastErr=r.err;c.lastMsg=r.msg||''}continue}
        const x=bkIngest(a,r.transactions||[],r.balances||[],T);added+=x.added;auto+=x.auto;c.lastErr='';c.lastMsg=''}}
    if(!ids.length)return;
    if(last>(b.lastFetch||0)){b.lastFetch=last;b.lastNew=added}save();render();
    await bkApi('/inbox/ack',{method:'POST',body:JSON.stringify({ids})});
    if(added)nwToast(added)}
  catch(e){}finally{bkInboxBusy=false}}
function bkSchedInfo(){if(!loggedIn()||!acct.bank||!bk().conns.length)return '';const b=bk();
  const errs=b.conns.filter(c=>c.lastErr&&c.err!=='expired');
  return '<section class="group"><h3>Automatischer Abruf</h3>'+(bkSched.active?'<p class="hint">Die Umsätze werden täglich um '+(bkSched.hours||[]).map(h=>h+':00').join(', ')+' Uhr abgerufen und verschlüsselt für dich bereitgelegt. Nächster Abruf: '+bkNextRun()+'.</p>'
    :bkSched.ok===false?'<p class="hint">Der Server unterstützt den automatischen Abruf noch nicht. Bis dahin ruft die App beim Öffnen ab.</p>':(localStorage.getItem('djc-sched')?'<p class="hint">Automatischer Abruf ist eingerichtet. Uhrzeiten werden geladen …</p>':'<p class="hint">Wird eingerichtet …</p>'))
    +errs.map(c=>'<p class="hint neg">'+esc(c.aspsp.name)+': '+(c.lastErr==='NETWORK'?'Beim letzten Abruf brach die Verbindung zum Server ab.':'Beim letzten Abruf kam ein Fehler von der Bank ('+esc(c.lastErr)+(c.lastMsg?': '+esc(c.lastMsg):'')+'). Meist ist das vorübergehend.')+'</p>').join('')
    +'</section>'}
function bkFuzzy(accId,amount,date,used,pred){const d0=Date.parse(date);
  return S.txs.find(t=>!used.has(t.id)&&pred(t)&&(t.accountId||'')===(accId||'')&&Math.abs(t.amount-amount)<0.005&&Math.abs(Date.parse(t.date)-d0)<=(t.src==='manual'?10:3)*864e5)}
/* 1.28.0: Eintrag von Hand mit echter Bankbuchung zusammenlegen, Zuordnung bleibt */
function manMerge(m,t,ebid){m.date=t.date;m.name=t.name||m.name;m.iban=t.iban||m.iban;if(t.purpose)m.purpose=t.purpose+(m.purpose&&m.purpose!==t.purpose?' · '+m.purpose:'');m.key=txKey(m);m.src=ebid?'bank':'import';if(ebid)m.ebid=ebid;m.merged=1}
function bkMap(x){const deb=x.credit_debit_indicator==='DBIT';let amt=Math.abs(parseFloat(x.transaction_amount&&x.transaction_amount.amount)||0);if(deb)amt=-amt;
  const cp=deb?x.creditor:x.debtor,cpa=deb?x.creditor_account:x.debtor_account;
  const purpose=(Array.isArray(x.remittance_information)?x.remittance_information.join(' '):String(x.remittance_information||'')).replace(/\s+/g,' ').trim();
  const date=(x.booking_date||x.value_date||x.transaction_date||todayISO()).slice(0,10);
  const name=((cp&&cp.name)||'').replace(/\s+/g,' ').trim();const iban=normIban(cpa&&cpa.iban);
  const id='eb:'+(x.entry_reference||x.transaction_id||[date,amt.toFixed(2),name,purpose].join('|'));
  return {ebid:id,date,amount:Math.round(amt*100)/100,name,iban:/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban)?iban:'',purpose}}
const BK_BAL=['CLBD','ITBD','XPCD','ITAV','CLAV','OPBD','PRCD','FWAV','INFO'];
async function bkFetch(manual){if(bkBusy||!bkReady())return;const b=bk();if(!b.conns.length){if(manual)toast('Noch keine Bank verbunden.');return}
  bkBusy=true;if(manual)toast('Umsätze werden abgerufen …');
  let added=0,auto=0,dup=0,errs=[];const T=todayISO();
  try{
    for(const c of b.conns){if(c.err==='expired')continue;
      for(const a of c.accounts){
        const from=a.last?new Date(Date.parse(a.last)-5*864e5).toISOString().slice(0,10):new Date(Date.now()-89*864e5).toISOString().slice(0,10);
        try{
          const j=await bkApi('/transactions?uid='+encodeURIComponent(a.uid)+'&from='+from);
          let bals=[];try{bals=(await bkApi('/balances?uid='+encodeURIComponent(a.uid))).balances||[]}catch(e){}
          const r=bkIngest(a,j.transactions||[],bals,T);added+=r.added;auto+=r.auto;dup+=r.dup;c.lastErr='';
        }catch(e){if(e.code==='EXPIRED_SESSION'){c.err='expired'}else c.lastErr=e.code||'ERROR';errs.push(c.aspsp.name+': '+bkErrText(e))}
      }
    }
    b.lastFetch=Date.now();b.lastNew=added;save();render();
    if(errs.length)toast(errs[0]);
    else if(added)nwToast(added);
    else if(manual)toast('Keine neuen Umsätze.');
  }finally{bkBusy=false}}
function bankAfterBoot(){if(BK_CB&&!bankAfterBoot.done){bankAfterBoot.done=true;bkCallback(BK_CB);return}
  if(bankAfterBoot.done)return;bankAfterBoot.done=true;
  bkAuto();if(typeof mailPull==='function')setTimeout(()=>{mailPull();invSync()},1500)}
async function bkAuto(){if(!bkReady()||!bk().conns.length)return;
  if(loggedIn()){await bkSchedPush(false);try{if(!locked&&!authOpen)render()}catch(e){}await bkInbox();
    if(bkSched.active)return}/* 1.39.0: kein zusätzlicher Abruf beim Öffnen – der Worker ruft um die eingestellten Zeiten ab */
  if(Date.now()-(bk().lastFetch||0)>4*3600e3)bkFetch(false)}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&S&&!locked&&loggedIn()&&Date.now()-bkInboxT>120e3)bkInbox().then(()=>{if(curTab()==='mehr')render()})});
setInterval(()=>{if(!document.hidden&&S&&!locked&&loggedIn())bkInbox()},15*60e3);
{const _rg=runGo;runGo=function(){try{if(!sessionStorage.getItem('djc-hs')){sessionStorage.setItem('djc-hs','1');if(S&&S.settings&&S.settings.hideStart&&!ui.hide){ui.hide=true;saveUi();render()}}}catch(e){}_rg();(async()=>{try{if(loggedIn())await syncPull(true)}catch(e){}bankAfterBoot()})()}}
{const _ri=remindItems;remindItems=function(){const out=_ri();if(S.bank&&S.bank.conns)S.bank.conns.forEach(c=>{const u=(c.valid_until||'').slice(0,10);const d=u?daysTo(u):999;
  if(c.err==='expired'||d<=14)out.push({date:u||todayISO(),t:'Bankverbindung '+c.aspsp.name,s:c.err==='expired'||d<0?'Abgelaufen, bitte neu verbinden':'Läuft am '+dfmt(u)+' ab, bitte neu verbinden',lvl:c.err==='expired'||d<0?'late':'partial',act:'bank'})});
  return out.sort((a,b)=>a.date.localeCompare(b.date))}}
/* Mehrere Fenster (App + Browser nach der Bankanmeldung): neueren Stand übernehmen */
{const _ds=doSave;doSave=async function(){S._t=Date.now();return _ds()}}
document.addEventListener('visibilitychange',async()=>{if(document.hidden||!S||locked)return;try{const s=await idbGet(KV,'state');if(s&&s._t&&s._t>(S._t||0)){S=migrate(s);render()}}catch(e){}});
document.addEventListener('input',e=>{if(e.target&&e.target.id==='f-bkq')bkRenderList()});
document.addEventListener('change',e=>{if(e.target&&e.target.id==='f-bkc')bkLoadList(e.target.value)});
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;
  if(a==='remGo'&&b.dataset.v==='bank'){location.hash='#mehr/bank';return}
  if(!a.startsWith('bk'))return;
  if(a==='bkConnect')bkConnectDlg();
  else if(a==='bkStart')bkStart(b.dataset.v,b.dataset.c);
  else if(a==='bkFetch')bkFetch(true);
  else if(a==='bkSave')bkSaveSetup();
  else if(a==='bkGenKey'){const i=$('#f-bkkey');if(i&&(!i.value||confirm(tr('Neuen Schlüssel erzeugen? Dann musst du ihn auch bei Cloudflare ändern.'))))i.value=bkGenKey()}
  else if(a==='bkCopyKey'){const v=($('#f-bkkey')||{}).value||'';if(!v){toast('Erst einen Schlüssel erzeugen.');return}(navigator.clipboard?navigator.clipboard.writeText(v):Promise.reject()).then(()=>toast('Schlüssel kopiert.'),()=>{const i=$('#f-bkkey');i.select();toast('Schlüssel markiert, bitte kopieren.')})}
  else if(a==='bkRenew'){const c=bk().conns[+b.dataset.i];if(c)bkStart(c.aspsp.name,c.aspsp.country)}
  else if(a==='bkRemove'){const c=bk().conns[+b.dataset.i];if(c&&confirm(tr('Verbindung zu dieser Bank entfernen? Die Umsätze bleiben in der App.'))){bk().conns.splice(+b.dataset.i,1);save();render();bkSchedPush(true);bkApi('/session?id='+encodeURIComponent(c.sid),{method:'DELETE'}).catch(()=>{})}}
});
I18N.push(['Bankverbindung','Bank connection','Bankovna veza'],['Umsätze abrufen','Fetch transactions','Dohvati transakcije'],['+ Bank verbinden','+ Connect bank','+ Poveži banku'],['Bank verbinden','Connect bank','Poveži banku'],['Noch keine Bank verbunden.','No bank connected yet.','Još nijedna banka nije povezana.'],['Einstellungen','Settings','Postavke'],
['Holt Umsätze und Kontostände direkt von der Bank. Dafür brauchst du einmalig ein kostenloses Konto bei Enable Banking und einen eigenen Vermittler bei Cloudflare.','Fetches transactions and balances directly from the bank. This needs a free Enable Banking account and your own relay on Cloudflare, set up once.','Dohvaća transakcije i stanja izravno iz banke. Za to jednom trebaš besplatan račun kod Enable Bankinga i vlastitog posrednika na Cloudflareu.'],
['Adresse des Vermittlers','Relay address','Adresa posrednika'],['Zugangsschlüssel','Access key','Pristupni ključ'],['Schlüssel erzeugen','Generate key','Generiraj ključ'],['Schlüssel kopieren','Copy key','Kopiraj ključ'],['Speichern & testen','Save & test','Spremi i testiraj'],
['Den Zugangsschlüssel trägst du bei Cloudflare als ACCESS_KEY ein. Er steht nur hier in der App und in deinem Backup.','Enter the access key on Cloudflare as ACCESS_KEY. It is stored only here in the app and in your backup.','Pristupni ključ unesi na Cloudflareu kao ACCESS_KEY. Spremljen je samo ovdje u aplikaciji i u tvojoj kopiji.'],
['Du meldest dich gleich direkt bei deiner Bank an.','You will sign in directly with your bank.','Prijavit ćeš se izravno u svojoj banci.'],['Bank suchen','Search bank','Traži banku'],['z. B. DKB, Santander, Raiffeisen','e.g. DKB, Santander, Raiffeisen','npr. DKB, Santander, Raiffeisen'],['Wird geladen …','Loading …','Učitavanje …'],['Keine Bank gefunden.','No bank found.','Banka nije pronađena.'],['Österreich','Austria','Austrija'],
['Weiter zur Bank …','Continuing to bank …','Nastavak prema banci …'],['Bank wird verbunden …','Connecting bank …','Povezivanje banke …'],['Umsätze werden abgerufen …','Fetching transactions …','Dohvaćanje transakcija …'],['Keine neuen Umsätze.','No new transactions.','Nema novih transakcija.'],
['{n} neue Umsätze von der Bank, davon {n} automatisch zugeordnet.','{n} new transactions from the bank, {n} assigned automatically.','{n} novih transakcija iz banke, od toga {n} automatski razvrstano.'],
['Verbindung zum Vermittler klappt.','Connection to relay works.','Veza s posrednikom radi.'],['Die Adresse muss mit https:// beginnen.','The address must start with https://.','Adresa mora počinjati s https://.'],
['Der Vermittler ist nicht erreichbar. Prüfe die Adresse und die Internetverbindung.','The relay cannot be reached. Check the address and internet connection.','Posrednik nije dostupan. Provjeri adresu i internetsku vezu.'],
['Der Zugangsschlüssel passt nicht zu dem bei Cloudflare.','The access key does not match the one on Cloudflare.','Pristupni ključ ne odgovara onome na Cloudflareu.'],
['Der Vermittler erlaubt diese App-Adresse nicht (ALLOWED_ORIGIN).','The relay does not allow this app address (ALLOWED_ORIGIN).','Posrednik ne dopušta ovu adresu aplikacije (ALLOWED_ORIGIN).'],
['Beim Vermittler fehlen EB_APP_ID, EB_KEY oder ACCESS_KEY.','The relay is missing EB_APP_ID, EB_KEY or ACCESS_KEY.','Posredniku nedostaje EB_APP_ID, EB_KEY ili ACCESS_KEY.'],
['Die Freigabe der Bank ist abgelaufen. Bitte neu verbinden.','The bank authorisation has expired. Please reconnect.','Odobrenje banke je isteklo. Poveži ponovno.'],
['Die Bank hat die Freigabe abgebrochen.','The bank cancelled the authorisation.','Banka je prekinula odobrenje.'],['Die Rückmeldung der Bank passt nicht zu dieser App. Bitte erneut verbinden.','The bank response does not match this app. Please connect again.','Odgovor banke ne odgovara ovoj aplikaciji. Poveži ponovno.'],
['Bitte zuerst den Vermittler unter „Mehr“ einrichten.','Please set up the relay under “More” first.','Najprije postavi posrednika pod „Više“.'],
['Verbunden, aber die Bank hat keine Konten geliefert. Ist das Konto bei Enable Banking freigeschaltet (Linked Accounts)?','Connected, but the bank returned no accounts. Is the account linked in Enable Banking (Linked Accounts)?','Povezano, ali banka nije vratila račune. Je li račun povezan u Enable Bankingu (Linked Accounts)?'],
['Abgelaufen, bitte neu verbinden','Expired, please reconnect','Isteklo, poveži ponovno'],['Neu verbinden','Reconnect','Poveži ponovno'],['Erst einen Schlüssel erzeugen.','Generate a key first.','Najprije generiraj ključ.'],['Schlüssel kopiert.','Key copied.','Ključ kopiran.'],['Schlüssel markiert, bitte kopieren.','Key selected, please copy.','Ključ označen, kopiraj ga.'],
['Neuen Schlüssel erzeugen? Dann musst du ihn auch bei Cloudflare ändern.','Generate a new key? You will also need to change it on Cloudflare.','Generirati novi ključ? Tada ga moraš promijeniti i na Cloudflareu.'],
['Verbindung zu dieser Bank entfernen? Die Umsätze bleiben in der App.','Remove the connection to this bank? Transactions stay in the app.','Ukloniti vezu s ovom bankom? Transakcije ostaju u aplikaciji.']);
PREFIX.push(['Verbunden bis ','Connected until ','Povezano do '],['Zuletzt abgerufen: ','Last fetched: ','Zadnje dohvaćeno: '],['Bankverbindung ','Bank connection ','Bankovna veza '],['Fehler von der Bank-Schnittstelle','Error from bank interface','Greška bankovnog sučelja']);
I18N.push(['Läuft am {n} ab, bitte neu verbinden','Expires on {n}, please reconnect','Ističe {n}, poveži ponovno']);

I18N.push(['{n} Konten','{n} accounts','{n} računa'],['{n} Konto','{n} account','{n} račun']);

I18N.push(['Zurückgezahlte ausblenden','Hide repaid','Sakrij vraćeno'],['Zurückgezahlte anzeigen ({n})','Show repaid ({n})','Prikaži vraćeno ({n})']);

I18N.push(['Kontostände verbundener Banken kommen automatisch. Andere Konten antippen und den Stand eintragen.','Balances of connected banks update automatically. Tap other accounts to enter the balance.','Stanja povezanih banaka dolaze automatski. Ostale račune dodirni i unesi stanje.'],['Tippe auf ein Konto, um den aktuellen Stand einzutragen.','Tap an account to enter the current balance.','Dodirni račun za unos trenutnog stanja.']);

/* ---------- Fenster-Ebenen und Zurück-Taste ----------
   Öffnet ein Fenster ein weiteres, bleibt das untere gemerkt. Abbrechen, ×, Speichern, Esc und die Zurück-Taste
   des Handys gehen immer genau eine Ebene zurück, an dieselbe Stelle. Fenster aus der Liste WREG (am Ende der Datei)
   werden dabei neu aufgebaut und zeigen schon die Änderung, Formulare kommen mit ihren Eingaben wieder.
   WIN = offene Fenster von unten nach oben {k Kennung, re neu aufbauen, el Inhalt, y Stelle, det aufgeklappt}, WH = Einträge im Browser-Verlauf */
var WIN=[],WNX=null,WH=0,WGO=0,WKEEP=false;
const winTop=()=>WIN[WIN.length-1]||null,winBox=()=>$('#modal .mbox');
/* aufgeklappte Bereiche merken und wieder aufklappen (Fenster und Seiten) */
function detEach(r,fn){const n={};r.querySelectorAll('details').forEach(d=>{const s=d.querySelector('summary'),t=d.dataset.amk||tr((s&&(s.querySelector('strong')||s).textContent)||'')/* vor und nach dem Übersetzen derselbe Schlüssel */.replace(/[\d.,]+/g,'#').trim();fn(d,t+'|'+(n[t]=(n[t]||0)+1))})}
function detGet(r){const o={};if(r)detEach(r,(d,k)=>{o[k]=d.open});return o}
function detSet(r,o){if(r&&o)detEach(r,(d,k)=>{if(k in o&&d.open!==o[k])d.open=o[k]})}
function winScroll(y){const b=winBox();if(!b||!y)return;b.scrollTop=y;if(LANG!=='de')setTimeout(()=>{if(b.isConnected)b.scrollTop=y},0)/* nach dem Übersetzen noch einmal, weil sich die Texthöhen ändern */}
/* oberstes Fenster im Stapel zeigen; gibt es den Eintrag nicht mehr, das nächste darunter */
function winShow(){const m=$('#modal');
  while(WIN.length){const w=winTop();
    if(w.re){WIN.length--;m.hidden=true;m.innerHTML='';WKEEP=true;try{w.re()}catch(e){}finally{WKEEP=false}
      if(!m.hidden){if(winTop()&&winTop().k===w.k){detSet(winBox(),w.det);winScroll(w.y)}return}continue}
    if(w.el){m.innerHTML='';m.appendChild(w.el);m.hidden=false;winScroll(w.y);wishSum(true);return}
    WIN.length--}
  m.hidden=true;m.innerHTML=''}
/* oberstes Fenster neu aufbauen, wenn sich die Daten dahinter geändert haben */
function winRefresh(){const w=winTop();if(w&&w.re&&!$('#modal').hidden)w.re()}
/* Browser-Verlauf an die Zahl offener Fenster angleichen */
function winHist(){setTimeout(()=>{const L=$('#modal').hidden?0:WIN.length;if(WH<=L)return;const d=L-WH,ok=history.state&&history.state.djcModal===WH;WH=L;if(ok){WGO=Date.now();history.go(d)}},0)}
function winPush(){while(WIN.length>WH){WH++;try{history.pushState({djcModal:WH},'',location.href)}catch(e){return}}}
/* Wiederherstellungscode: erst zu, wenn der Haken gesetzt ist (es gibt ihn nur dieses eine Mal) */
function winHold(){const c=$('#modal #f-recok');if(!c||c.checked)return false;toast('Bitte zuerst den Code speichern und den Haken setzen.');return true}
/* Abfrage bestätigt: erst ausführen, dann zurück. Formulare dazwischen fallen weg, ihr Eintrag ist gelöscht */
function winDone(f){const B=WIN.slice(0,-1).filter(w=>w.re),m=$('#modal');WIN=[];m.hidden=true;m.innerHTML='';try{if(f)f()}finally{if(m.hidden&&!locked&&!authOpen){WIN=B;winShow()}winHist()}}
{const _m=modal,_c=closeModal;
  modal=function(html){const n=WNX,m=$('#modal'),open=!m.hidden,b=open?winBox():null;WNX=null;if(!open&&!WKEEP)WIN=[];
    const k=n?n.k:'t:'+((/<h3[^>]*>([\s\S]*?)<\/h3>/.exec(html)||[])[1]||'');
    if(b&&winTop())Object.assign(winTop(),{y:b.scrollTop,el:b,det:detGet(b)});
    const i=WIN.findIndex(w=>w.k===k),old=i>=0?WIN[i]:null;
    if(old)WIN.length=i;/* dasselbe Fenster neu gezeichnet oder zurück zu einem weiter unten */
    else if(n)while(WIN.length&&!winTop().re&&!winTop().hold)WIN.length--;/* eine Ansicht liegt nie über einem Formular, außer es bleibt ausdrücklich liegen (hold) */
    WIN.push({k,re:n?n.re:null,el:null,y:0,det:null});_m(html);
    if(old){detSet(winBox(),old.det);winScroll(old.y);winTop().ry=old.y}
    winPush()};
  /* closeModal(true) schließt alle Ebenen, z. B. beim Wechsel auf eine andere Seite */
  closeModal=function(all){if($('#modal').hidden)return;if(all===true||locked||authOpen){WIN=[];_c()}else if(winHold())return;else{WIN.length=Math.max(0,WIN.length-1);winShow()}winHist()};
  window.addEventListener('popstate',()=>{const dv=docvPop(),i=(history.state&&history.state.djcModal)||0,own=Date.now()-WGO<1500;WGO=0;
    if($('#modal').hidden){WH=0;if(i)history.go(-i);return}/* alter Fenster-Eintrag ohne Fenster: überspringen */
    if(dv)return;WH=i;if(own||winHold()){winPush();return}/* selbst ausgelöst: in der Zwischenzeit geöffnete Fenster bleiben */
    if(WIN.length>i){WIN.length=i;winShow()}});
  try{if(history.state&&history.state.djcModal)history.replaceState(null,'',location.href)}catch(e){}
}

/* ---------- Reihenfolge per langem Drücken ändern (Konten, Einheiten) ---------- */
{let st=null,drag=null,eatClick=false;
  const items=c=>[...c.children].filter(x=>x.dataset&&x.dataset.id);
  const cancel=()=>{if(st){clearTimeout(st.t);st=null}};
  document.addEventListener('pointerdown',e=>{const it=e.target.closest('[data-sort] > [data-id]');if(!it||e.button>0)return;cancel();
    st={it,x:e.clientX,y:e.clientY,id:e.pointerId,t:setTimeout(()=>{const c=it.parentNode;if(items(c).length<2){st=null;return}
      drag={it,c,list:c.dataset.sort};st=null;it.classList.add('dragging');document.body.classList.add('sorting');try{navigator.vibrate&&navigator.vibrate(25)}catch(_){}},450)}});
  document.addEventListener('pointermove',e=>{if(st&&(Math.abs(e.clientX-st.x)>8||Math.abs(e.clientY-st.y)>8))cancel();
    if(!drag)return;e.preventDefault();const L=items(drag.c);
    const O=L.filter(o=>o!==drag.it);let k=O.findIndex(o=>{const r=o.getBoundingClientRect();return e.clientY<r.top+r.height/2});
    const ref=k<0?(O.length?O[O.length-1].nextSibling:null):O[k];if(ref!==drag.it&&drag.it.nextSibling!==ref)drag.c.insertBefore(drag.it,ref);
    const vh=window.innerHeight;if(e.clientY<80)window.scrollBy(0,-12);else if(e.clientY>vh-120)window.scrollBy(0,12)},{passive:false});
  document.addEventListener('touchmove',e=>{if(drag)e.preventDefault()},{passive:false});
  const end=()=>{cancel();if(!drag)return;const d=drag;drag=null;d.it.classList.remove('dragging');document.body.classList.remove('sorting');eatClick=true;setTimeout(()=>eatClick=false,400);
    const ids=items(d.c).map(x=>x.dataset.id),arr=d.list==='accounts'?S.accounts:d.list==='units'?S.units:d.list==='wishes'?S.wishes:null;if(!arr)return;
    const pos=arr.map((x,i)=>ids.includes(x.id)?i:-1).filter(i=>i>=0),moved=ids.map(id=>arr.find(x=>x.id===id)).filter(Boolean);
    if(moved.length!==pos.length)return;pos.forEach((p,k)=>arr[p]=moved[k]);save();render();if(d.list==='wishes')winRefresh();toast('Reihenfolge gespeichert.')};
  document.addEventListener('pointerup',end);document.addEventListener('pointercancel',end);
  document.addEventListener('click',e=>{if(eatClick){e.stopPropagation();e.preventDefault();eatClick=false}},true);
  document.addEventListener('contextmenu',e=>{if(e.target.closest('[data-sort] > [data-id]'))e.preventDefault()});
}
I18N.push(['Reihenfolge gespeichert.','Order saved.','Redoslijed spremljen.'],['Zum Sortieren lange gedrückt halten und ziehen.','Press and hold, then drag to reorder.','Za razvrstavanje drži pritisnuto i povuci.']);

/* ====================================================================
   Konto: Anmeldung, Ende-zu-Ende-Verschlüsselung, Sync über den eigenen Server
   Das Passwort verlässt nie das Gerät. Aus ihm werden zwei Schlüssel abgeleitet:
   einer zum Anmelden (geht zum Server) und einer zum Entschlüsseln (bleibt hier).
   ==================================================================== */
const SRV=(window.DJC_SERVER||'').replace(/\/+$/,'');
let acct=null,authOpen=false,syncBusy=false,pushT=null,applying=false;
try{acct=JSON.parse(localStorage.getItem('djc-acct')||'null')}catch(e){}
const saveAcct=()=>{try{acct?localStorage.setItem('djc-acct',JSON.stringify(acct)):localStorage.removeItem('djc-acct')}catch(e){}};
const loggedIn=()=>!!(SRV&&acct&&acct.token);
const localMode=()=>{try{return localStorage.getItem('djc-local')==='1'}catch(e){return false}};
function needAuth(){return !!SRV&&!loggedIn()&&!localMode()}
/* --- Kryptografie --- */
const TE=new TextEncoder(),TD=new TextDecoder();
const b2a=u=>{u=new Uint8Array(u);let s='';for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(s)};
const a2b=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function derive(secret,salt){const base=await crypto.subtle.importKey('raw',TE.encode(secret),'PBKDF2',false,['deriveBits']);
  const bits=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:TE.encode(salt),iterations:310000},base,512));
  return {auth:b2a(bits.slice(0,32)),kek:await crypto.subtle.importKey('raw',bits.slice(32),'AES-GCM',false,['encrypt','decrypt'])}}
const pwSalt=e=>'djc-capital-pw|'+e,recSalt=e=>'djc-capital-rec|'+e;
async function gcmEnc(key,data){const iv=crypto.getRandomValues(new Uint8Array(12));const ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,data));const o=new Uint8Array(12+ct.length);o.set(iv);o.set(ct,12);return o}
async function gcmDec(key,buf){return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:buf.slice(0,12)},key,buf.slice(12)))}
async function mkKey(raw){return crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt'])}
async function zip(u){if(typeof CompressionStream==='undefined')return [0,u];const s=new Blob([u]).stream().pipeThrough(new CompressionStream('gzip'));return [1,new Uint8Array(await new Response(s).arrayBuffer())]}
async function unzip(f,u){if(!f)return u;const s=new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'));return new Uint8Array(await new Response(s).arrayBuffer())}
async function getMK(){try{return await idbGet(KV,'acct-mk')}catch(e){return null}}
async function sealState(obj){const mk=await getMK();if(!mk)throw new Error('NO_KEY');const [f,z]=await zip(TE.encode(JSON.stringify(obj)));const ct=await gcmEnc(mk,z);const o=new Uint8Array(1+ct.length);o[0]=f;o.set(ct,1);return b2a(o)}
async function openState(b64){const mk=await getMK();const u=a2b(b64);return JSON.parse(TD.decode(await unzip(u[0],await gcmDec(mk,u.slice(1)))))}
function recoveryCode(){const A='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',r=crypto.getRandomValues(new Uint8Array(20));let s='';r.forEach((x,i)=>{s+=A[x%32];if(i%4===3&&i<19)s+='-'});return s}
const normCode=c=>String(c||'').toUpperCase().replace(/[^A-Z0-9]/g,'').replace(/(.{4})(?=.)/g,'$1-');
/* --- Server --- */
async function api(path,opt){let r;try{r=await fetch(SRV+path,Object.assign({},opt||{},{headers:Object.assign({'Content-Type':'application/json'},acct&&acct.token?{Authorization:'Bearer '+acct.token}:{})}))}catch(e){throw {code:'NETWORK'}}
  let j={};try{j=await r.json()}catch(e){}if(!r.ok)throw {code:j.error||('HTTP_'+r.status),status:r.status,version:j.version};return j}
function authErr(e){const c=e&&e.code;return ({NETWORK:'Keine Verbindung zum Server. Prüfe das Internet.',WRONG_LOGIN:'E-Mail oder Passwort stimmt nicht.',WRONG_CODE:'E-Mail oder Wiederherstellungscode stimmt nicht.',TOO_MANY:'Zu viele Versuche. Bitte in 15 Minuten erneut versuchen.',NOT_INVITED:'Für diese E-Mail-Adresse ist die Registrierung nicht freigeschaltet.',EXISTS:'Für diese E-Mail gibt es schon ein Konto. Bitte anmelden.',NO_DATABASE:'Beim Server fehlt die Datenbank (Bindung DB).',FORBIDDEN_ORIGIN:'Der Server erlaubt diese App-Adresse nicht (ALLOWED_ORIGIN).'})[c]||('Fehler'+(c?' ('+c+')':'')+'.')}
/* --- Zustand für den Tresor --- */
const ARR_KEYS=['props','units','txs','rules','accounts','plans','fixcosts','devices','meterDevs','notes','reminders','wishes','docs','credits','repairs','trash','bills'];
function exportS(){const o=JSON.parse(JSON.stringify(S));if(o.settings)delete o.settings.lock;delete o._t;return o}
const hasData=s=>!!s&&ARR_KEYS.some(k=>Array.isArray(s[k])&&s[k].length);
function mergeInto(local,server){/* Neues vom anderen Gerät übernehmen, eigene Änderungen behalten, Gelöschtes bleibt gelöscht */
  const G=local.gone=goneMerge(local.gone,server.gone);
  ARR_KEYS.forEach(k=>{const L=local[k]=(local[k]||[]).filter(x=>!(x&&x.id&&G[x.id]>0));const ids=new Set(L.map(x=>x&&x.id).filter(Boolean));(server[k]||[]).forEach(x=>{if(x&&x.id&&!ids.has(x.id)&&!(G[x.id]>0))L.push(x)})});
  ['txs','bills'].forEach(k=>{const M=new Map((server[k]||[]).map(x=>[x&&x.id,x]));local[k].forEach(x=>{const y=x&&x.nw&&M.get(x.id);if(y&&!y.nw)delete x.nw})});/* „neu“ nur, wenn es auf beiden Geräten noch neu ist */
  dedupeEbid(local);
  if(server.learn||local.learn)local.learn=Object.assign({},server.learn||{},local.learn||{});
  if(server.bank&&server.bank.conns){local.bank=local.bank||{conns:[]};local.bank.conns=local.bank.conns||[];const sid=new Set(local.bank.conns.map(c=>c.sid));server.bank.conns.forEach(c=>{if(!sid.has(c.sid))local.bank.conns.push(c)});local.bank.lastFetch=Math.max(local.bank.lastFetch||0,server.bank.lastFetch||0)}
  (server.cats||[]).forEach(c=>{if(!(local.cats||[]).includes(c))(local.cats=local.cats||[]).push(c)});
  if((server.dupOk||[]).length)local.dupOk=[...new Set((local.dupOk||[]).concat(server.dupOk))];
  return local}
async function applyServer(obj){const lock=S&&S.settings&&S.settings.lock;obj.settings=obj.settings||{};if(lock)obj.settings.lock=lock;else delete obj.settings.lock;
  applying=true;try{S=migrate(obj);await idbSet(KV,'state',S)}finally{applying=false}if(!locked&&!authOpen)render()}
/* --- Sync --- */
function schedulePush(ms){if(!loggedIn())return;clearTimeout(pushT);pushT=setTimeout(()=>syncPush(),ms==null?2500:ms)}
async function syncPush(){if(!loggedIn()||syncBusy)return;if(!acct.dirty)return;if(!navigator.onLine){setSync('offline');return}
  syncBusy=true;setSync('busy');
  try{const blob=await sealState(exportS());
    try{const j=await api('/vault',{method:'PUT',body:JSON.stringify({base:acct.version||0,blob})});acct.version=j.version;acct.dirty=false;acct.lastSync=Date.now();saveAcct();setSync('ok')}
    catch(e){if(e.code==='CONFLICT'){const j=await api('/vault');if(j.blob){const srv=await openState(j.blob);mergeInto(S,srv);acct.version=j.version;saveAcct();applying=true;try{await idbSet(KV,'state',S)}finally{applying=false}render();syncBusy=false;return syncPush()}}else throw e}
  }catch(e){syncFail(e)}finally{syncBusy=false}}
async function syncPull(quiet){if(!loggedIn()||syncBusy)return;if(!navigator.onLine){setSync('offline');return}
  syncBusy=true;setSync('busy');
  try{const j=await api('/vault?since='+(acct.version||0));
    if(j.blob&&j.version>(acct.version||0)){const srv=await openState(j.blob);
      if(acct.dirty){mergeInto(S,srv);acct.version=j.version;saveAcct();applying=true;try{await idbSet(KV,'state',S)}finally{applying=false}render();syncBusy=false;await syncPush();return}
      acct.version=j.version;await applyServer(srv);if(!quiet)toast('Neuer Stand von einem anderen Gerät geladen.')}
    else if(!j.version&&acct.dirty!==false){acct.dirty=true}
    acct.lastSync=Date.now();saveAcct();setSync('ok');
  }catch(e){syncFail(e)}finally{syncBusy=false}
  if(acct&&acct.dirty)schedulePush(500)}
function syncFail(e){if(e&&(e.code==='NO_SESSION'||e.status===401)){acct.token=null;saveAcct();setSync('');toast('Bitte melde dich erneut an.');showAuth('login');return}setSync(e&&e.code==='NETWORK'?'offline':'err')}
let syncState='';function setSync(s){syncState=s;const el=document.getElementById('syncst');if(el)el.innerHTML=syncText()}
function syncText(){if(!loggedIn())return '';const t=acct.lastSync?new Date(acct.lastSync):null;
  return syncState==='busy'?'Wird synchronisiert …':syncState==='offline'?'Offline. Änderungen werden später übertragen.':syncState==='err'?'Synchronisieren hat nicht geklappt.':acct.dirty?'Änderungen werden übertragen …':t?'Synchronisiert '+dfmt(t.toISOString().slice(0,10))+' '+t.toTimeString().slice(0,5):'Noch nicht synchronisiert.'}
{const _ds=doSave;doSave=async function(){const r=await _ds();if(!applying&&loggedIn()){acct.dirty=true;saveAcct();schedulePush()}return r}}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&loggedIn()&&!locked&&!authOpen)syncPull(true);else if(document.hidden&&loggedIn()&&acct.dirty)syncPush()});
window.addEventListener('online',()=>{if(loggedIn()){syncPull(true)}});
setInterval(()=>{if(loggedIn()&&!document.hidden&&!locked&&!authOpen)syncPull(true)},5*60e3);
/* --- Anmeldebildschirm --- */
let authView='login';
function showAuth(view){authOpen=true;authView=view||authView;closeModal();const e=esc((acct&&acct.email)||'');
  const head='<div class="logo big" aria-hidden="true"><span>DJ</span></div><h2>My Capital</h2>';
  let body='';
  if(authView==='login')body='<p class="hint">Melde dich an. Deine Daten sind dann auf allen Geräten gleich und sicher gespeichert.</p>'
    +'<form class="authf" data-auth="login"><label>E-Mail<input id="a-email" type="email" autocomplete="username" value="'+e+'" required></label><label>Passwort<input id="a-pw" type="password" autocomplete="current-password" required></label><button class="primary" type="submit">Anmelden</button></form>'
    +'<div class="authl"><button class="link" data-act="authView" data-v="register">Konto erstellen</button><button class="link" data-act="authView" data-v="recover">Passwort vergessen?</button></div>';
  else if(authView==='register')body='<p class="hint">Neues Konto. Das Passwort kann niemand zurücksetzen, auch nicht der Server. Dafür bekommst du gleich einen Wiederherstellungscode.</p>'
    +'<form class="authf" data-auth="register"><label>E-Mail<input id="a-email" type="email" autocomplete="username" value="'+e+'" required></label><label>Passwort (mind. 8 Zeichen)<input id="a-pw" type="password" autocomplete="new-password" minlength="8" required></label><label>Passwort wiederholen<input id="a-pw2" type="password" autocomplete="new-password" minlength="8" required></label><button class="primary" type="submit">Konto erstellen</button></form>'
    +'<div class="authl"><button class="link" data-act="authView" data-v="login">Ich habe schon ein Konto</button></div>';
  else body='<p class="hint">Mit deinem Wiederherstellungscode legst du ein neues Passwort fest. Deine Daten bleiben erhalten.</p>'
    +'<form class="authf" data-auth="recover"><label>E-Mail<input id="a-email" type="email" autocomplete="username" value="'+e+'" required></label><label>Wiederherstellungscode<input id="a-code" autocomplete="off" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" required></label><label>Neues Passwort (mind. 8 Zeichen)<input id="a-pw" type="password" autocomplete="new-password" minlength="8" required></label><label>Passwort wiederholen<input id="a-pw2" type="password" autocomplete="new-password" minlength="8" required></label><button class="primary" type="submit">Neues Passwort festlegen</button></form>'
    +'<div class="authl"><button class="link" data-act="authView" data-v="login">Zurück zur Anmeldung</button></div>';
  $('#root').innerHTML='<div class="lock auth">'+head+body+'<div class="authl"><button class="link dim" data-act="authLocal">Ohne Konto nur auf diesem Gerät nutzen</button></div></div>'}
function authDone(){authOpen=false;try{localStorage.removeItem('djc-local')}catch(e){}markUnlocked&&markUnlocked();render();runGo()}
async function doLogin(email,pw){const k=await derive(pw,pwSalt(email));const j=await api('/auth/login',{method:'POST',body:JSON.stringify({email,auth:k.auth})});
  const raw=await gcmDec(k.kek,a2b(j.mkPw));await idbSet(KV,'acct-mk',await mkKey(raw));
  const keepDirty=!!(acct&&acct.email===j.email&&acct.dirty);acct={email:j.email,token:j.token,bank:!!j.bank,version:keepDirty?acct.version:0,dirty:keepDirty,lastSync:0};saveAcct();await afterLogin(keepDirty)}
async function afterLogin(keepDirty){const v=await api('/vault');
  if(v.blob){const srv=await openState(v.blob);
    if(keepDirty){mergeInto(S,srv);acct.version=v.version;acct.dirty=true;saveAcct();await idbSet(KV,'state',S)}
    else{if(hasData(S)&&JSON.stringify(exportS())!==JSON.stringify(srv)){try{await idbSet(KV,'state-before-login',{date:Date.now(),state:JSON.parse(JSON.stringify(S))})}catch(e){}}
      acct.version=v.version;acct.dirty=false;acct.lastSync=Date.now();saveAcct();await applyServer(srv)}}
  else{acct.version=v.version||0;acct.dirty=true;saveAcct()}
  schedulePush(300)}
async function doRegister(email,pw){const k=await derive(pw,pwSalt(email)),code=recoveryCode(),r=await derive(code.replace(/-/g,''),recSalt(email));
  const raw=crypto.getRandomValues(new Uint8Array(32));const mk=await mkKey(raw);
  const mkPw=b2a(await gcmEnc(k.kek,raw)),mkRec=b2a(await gcmEnc(r.kek,raw));
  await idbSet(KV,'acct-mk',mk);const blob=await sealState(exportS());
  const j=await api('/auth/register',{method:'POST',body:JSON.stringify({email,auth:k.auth,recAuth:r.auth,mkPw,mkRec,blob})});
  acct={email:j.email,token:j.token,bank:!!j.bank,version:j.version||1,dirty:false,lastSync:Date.now()};saveAcct();return code}
async function doRecover(email,code,pw){const r=await derive(code.replace(/-/g,''),recSalt(email));
  const c=await api('/auth/recover',{method:'POST',body:JSON.stringify({email,recAuth:r.auth,check:1})});
  const raw=await gcmDec(r.kek,a2b(c.mkRec));const k=await derive(pw,pwSalt(email));const mkPw=b2a(await gcmEnc(k.kek,raw));
  const j=await api('/auth/recover',{method:'POST',body:JSON.stringify({email,recAuth:r.auth,auth:k.auth,mkPw})});
  await idbSet(KV,'acct-mk',await mkKey(raw));acct={email:j.email,token:j.token,bank:!!j.bank,version:0,dirty:false,lastSync:0};saveAcct();await afterLogin(false)}
function showRecoveryCode(code,after){modal('<h3>Dein Wiederherstellungscode</h3><p class="hint">Damit kommst du an deine Daten, wenn du das Passwort vergisst. Ohne Code und Passwort kann sie niemand wiederherstellen, auch nicht der Server.</p><div class="reccode" id="reccode">'+esc(code)+'</div><div class="form"><button data-act="recCopy">Kopieren</button><button data-act="recFile">Als Datei speichern</button></div><label class="chk"><input type="checkbox" id="f-recok"> Ich habe den Code sicher gespeichert (z. B. Passwort-Manager oder ausgedruckt).</label><div class="mact"><button class="primary" data-act="recDone" disabled>Weiter</button></div>');
  showRecoveryCode.code=code;showRecoveryCode.after=after}
document.addEventListener('change',e=>{if(e.target&&e.target.id==='f-recok'){const b=document.querySelector('[data-act=recDone]');if(b)b.disabled=!e.target.checked}});
document.addEventListener('submit',async e=>{const f=e.target.closest('form.authf');if(!f)return;e.preventDefault();const btn=f.querySelector('button[type=submit]');
  const email=($('#a-email').value||'').trim().toLowerCase(),pw=($('#a-pw')||{}).value||'',pw2=($('#a-pw2')||{}).value;
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){toast('Bitte eine gültige E-Mail eingeben.');return}
  if(f.dataset.auth!=='login'&&pw.length<8){toast('Das Passwort braucht mindestens 8 Zeichen.');return}
  if(pw2!=null&&pw2!==pw){toast('Die Passwörter stimmen nicht überein.');return}
  btn.disabled=true;const old=btn.textContent;btn.textContent=tr('Bitte warten …');
  try{
    if(f.dataset.auth==='login'){await doLogin(email,pw);toast('Angemeldet.');authDone()}
    else if(f.dataset.auth==='register'){const code=await doRegister(email,pw);authOpen=false;try{localStorage.removeItem('djc-local')}catch(_){}render();showRecoveryCode(code,()=>{toast('Konto erstellt. Deine Daten werden jetzt synchronisiert.');runGo()})}
    else{const code=normCode($('#a-code').value);await doRecover(email,code,pw);toast('Neues Passwort gespeichert.');authDone()}
  }catch(err){toast(authErr(err));btn.disabled=false;btn.textContent=old}});
async function doLogout(){if(acct&&acct.dirty){try{await syncPush()}catch(e){}}
  if(acct&&acct.dirty&&!confirm(tr('Einige Änderungen sind noch nicht übertragen. Trotzdem abmelden?')))return;
  try{await api('/auth/logout',{method:'POST'})}catch(e){}
  const lock=S.settings&&S.settings.lock;acct=null;saveAcct();
  try{await idbSet(KV,'acct-mk',null);await idbSet(KV,'state',null);const d=await idb();await new Promise(r=>{const t=d.transaction(RC,'readwrite');t.objectStore(RC).clear();t.oncomplete=r;t.onerror=r})}catch(e){}
  S=blankState();if(lock)S.settings.lock=lock;await idbSet(KV,'state',S);try{localStorage.removeItem('djc-local')}catch(e){}
  closeModal();showAuth('login');toast('Abgemeldet. Die Daten wurden von diesem Gerät entfernt.')}
async function receiptCount(){try{const d=await idb();return await new Promise(r=>{const q=d.transaction(RC).objectStore(RC).count();q.onsuccess=()=>r(q.result);q.onerror=()=>r(0)})}catch(e){return 0}}
function acctSection(){if(!SRV)return '';
  if(loggedIn())return '<section class="group"><h3>Konto & Sync</h3><div class="erow"><span><b>'+esc(acct.email)+'</b><small id="syncst">'+esc(tr(syncText()))+'</small></span></div><div class="form"><button data-act="syncNow">Jetzt synchronisieren</button><button data-act="logout">Abmelden</button></div><p class="hint">Deine Daten sind verschlüsselt in deinem Konto gespeichert und auf allen Geräten gleich, auf denen du angemeldet bist. Belegfotos bleiben auf dem Gerät, auf dem sie aufgenommen wurden.</p></section>';
  return '<section class="group"><h3>Konto & Sync</h3><p class="hint">Mit einem Konto sind deine Daten auf allen Geräten gleich und sicher verschlüsselt gespeichert.</p><div class="form"><button class="primary" data-act="authOpen">Anmelden oder Konto erstellen</button></div></section>'}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;
  if(a==='authView'){showAuth(b.dataset.v)}
  else if(a==='authLocal'){try{localStorage.setItem('djc-local','1')}catch(_){}authOpen=false;render();runGo()}
  else if(a==='authOpen'){showAuth(acct&&acct.email?'login':'register')}
  else if(a==='syncNow'){if(acct.dirty)await syncPush();await syncPull(false);toast(syncState==='ok'?'Synchronisiert.':tr(syncText()))}
  else if(a==='logout'){const n=await receiptCount();modal('<h3>Abmelden?</h3><p>Die Daten werden von diesem Gerät entfernt. In deinem Konto bleiben sie verschlüsselt gespeichert und kommen bei der nächsten Anmeldung zurück.</p>'+(n?'<p class="neg">'+(n===1?'1 Belegfoto ist nur auf diesem Gerät gespeichert und geht':n+' Belegfotos sind nur auf diesem Gerät gespeichert und gehen')+' dabei verloren.</p>':'')+'<div class="mact"><button data-act="close">Abbrechen</button><button class="primary" data-act="logoutOk">Abmelden</button></div>')}
  else if(a==='logoutOk'){doLogout()}
  else if(a==='recCopy'){const c=showRecoveryCode.code;(navigator.clipboard?navigator.clipboard.writeText(c):Promise.reject()).then(()=>toast('Code kopiert.'),()=>toast(c))}
  else if(a==='recFile'){dlBlob(new Blob([['DJ Capital – '+tr('Wiederherstellungscode'),'',tr('E-Mail')+': '+(acct&&acct.email),tr('Code')+': '+showRecoveryCode.code,'',tr('Gut aufbewahren. Damit kann man ein neues Passwort festlegen.'),''].join('\r\n')],{type:'text/plain'}),'DJ-Capital-Wiederherstellungscode.txt')}
  else if(a==='recDone'){closeModal();const f=showRecoveryCode.after;showRecoveryCode.code=null;if(f)f()}
});
I18N.push(['Konto & Sync','Account & sync','Račun i sinkronizacija'],['Jetzt synchronisieren','Sync now','Sinkroniziraj sada'],['Abmelden','Sign out','Odjava'],['Abmelden?','Sign out?','Odjaviti se?'],['Anmelden','Sign in','Prijava'],['Anmelden oder Konto erstellen','Sign in or create account','Prijava ili novi račun'],['Konto erstellen','Create account','Izradi račun'],['Passwort vergessen?','Forgot password?','Zaboravljena lozinka?'],['Ich habe schon ein Konto','I already have an account','Već imam račun'],['Zurück zur Anmeldung','Back to sign in','Natrag na prijavu'],['Ohne Konto nur auf diesem Gerät nutzen','Use without account, only on this device','Koristi bez računa, samo na ovom uređaju'],
['E-Mail','Email','E-pošta'],['Passwort','Password','Lozinka'],['Passwort (mind. 8 Zeichen)','Password (min. 8 characters)','Lozinka (najmanje 8 znakova)'],['Passwort wiederholen','Repeat password','Ponovi lozinku'],['Neues Passwort (mind. 8 Zeichen)','New password (min. 8 characters)','Nova lozinka (najmanje 8 znakova)'],['Wiederherstellungscode','Recovery code','Kod za oporavak'],['Neues Passwort festlegen','Set new password','Postavi novu lozinku'],['Bitte warten …','Please wait …','Pričekaj …'],
['Melde dich an. Deine Daten sind dann auf allen Geräten gleich und sicher gespeichert.','Sign in. Your data will then be the same on all devices and stored securely.','Prijavi se. Tvoji podaci tada su isti na svim uređajima i sigurno spremljeni.'],
['Neues Konto. Das Passwort kann niemand zurücksetzen, auch nicht der Server. Dafür bekommst du gleich einen Wiederherstellungscode.','New account. Nobody can reset the password, not even the server. You will get a recovery code for that.','Novi račun. Lozinku nitko ne može resetirati, ni poslužitelj. Za to ćeš dobiti kod za oporavak.'],
['Mit deinem Wiederherstellungscode legst du ein neues Passwort fest. Deine Daten bleiben erhalten.','Use your recovery code to set a new password. Your data is kept.','Kodom za oporavak postavljaš novu lozinku. Podaci ostaju sačuvani.'],
['Dein Wiederherstellungscode','Your recovery code','Tvoj kod za oporavak'],['Damit kommst du an deine Daten, wenn du das Passwort vergisst. Ohne Code und Passwort kann sie niemand wiederherstellen, auch nicht der Server.','You need it to access your data if you forget the password. Without code and password nobody can recover it, not even the server.','Trebaš ga ako zaboraviš lozinku. Bez koda i lozinke podatke nitko ne može vratiti, ni poslužitelj.'],
['Kopieren','Copy','Kopiraj'],['Als Datei speichern','Save as file','Spremi kao datoteku'],['Ich habe den Code sicher gespeichert (z. B. Passwort-Manager oder ausgedruckt).','I have stored the code safely (e.g. password manager or printed).','Kod sam sigurno spremio (npr. upravitelj lozinki ili ispis).'],['Weiter','Continue','Dalje'],['Code kopiert.','Code copied.','Kod kopiran.'],
['Mit einem Konto sind deine Daten auf allen Geräten gleich und sicher verschlüsselt gespeichert.','With an account your data is the same on all devices and stored securely encrypted.','S računom su tvoji podaci isti na svim uređajima i sigurno šifrirani.'],
['Deine Daten sind verschlüsselt in deinem Konto gespeichert und auf allen Geräten gleich, auf denen du angemeldet bist. Belegfotos bleiben auf dem Gerät, auf dem sie aufgenommen wurden.','Your data is stored encrypted in your account and is the same on all devices where you are signed in. Receipt photos stay on the device where they were taken.','Podaci su šifrirani u tvom računu i isti na svim uređajima na kojima si prijavljen. Fotografije računa ostaju na uređaju na kojem su snimljene.'],
['Die Daten werden von diesem Gerät entfernt. In deinem Konto bleiben sie verschlüsselt gespeichert und kommen bei der nächsten Anmeldung zurück.','The data will be removed from this device. It stays encrypted in your account and comes back at the next sign-in.','Podaci će se ukloniti s ovog uređaja. Ostaju šifrirani u tvom računu i vraćaju se pri sljedećoj prijavi.'],
['{n} Belegfotos sind nur auf diesem Gerät gespeichert und gehen dabei verloren.','{n} receipt photos are only on this device and will be lost.','{n} fotografija računa postoji samo na ovom uređaju i bit će izgubljeno.'],
['Wird synchronisiert …','Syncing …','Sinkronizacija …'],['Offline. Änderungen werden später übertragen.','Offline. Changes will be sent later.','Izvan mreže. Promjene će se poslati kasnije.'],['Synchronisieren hat nicht geklappt.','Sync failed.','Sinkronizacija nije uspjela.'],['Änderungen werden übertragen …','Sending changes …','Slanje promjena …'],['Noch nicht synchronisiert.','Not synced yet.','Još nije sinkronizirano.'],['Synchronisiert.','Synced.','Sinkronizirano.'],
['Neuer Stand von einem anderen Gerät geladen.','Loaded newer data from another device.','Učitano novije stanje s drugog uređaja.'],['Bitte melde dich erneut an.','Please sign in again.','Prijavi se ponovno.'],['Angemeldet.','Signed in.','Prijavljen.'],['Neues Passwort gespeichert.','New password saved.','Nova lozinka spremljena.'],['Konto erstellt. Deine Daten werden jetzt synchronisiert.','Account created. Your data is now being synced.','Račun izrađen. Podaci se sada sinkroniziraju.'],['Abgemeldet. Die Daten wurden von diesem Gerät entfernt.','Signed out. The data was removed from this device.','Odjavljen. Podaci su uklonjeni s ovog uređaja.'],
['Bitte eine gültige E-Mail eingeben.','Please enter a valid email.','Unesi valjanu e-poštu.'],['Das Passwort braucht mindestens 8 Zeichen.','The password needs at least 8 characters.','Lozinka treba najmanje 8 znakova.'],['Die Passwörter stimmen nicht überein.','The passwords do not match.','Lozinke se ne podudaraju.'],['Einige Änderungen sind noch nicht übertragen. Trotzdem abmelden?','Some changes have not been sent yet. Sign out anyway?','Neke promjene još nisu poslane. Ipak se odjaviti?'],
['Keine Verbindung zum Server. Prüfe das Internet.','No connection to the server. Check the internet.','Nema veze s poslužiteljem. Provjeri internet.'],['E-Mail oder Passwort stimmt nicht.','Email or password is wrong.','E-pošta ili lozinka nije točna.'],['E-Mail oder Wiederherstellungscode stimmt nicht.','Email or recovery code is wrong.','E-pošta ili kod za oporavak nije točan.'],['Zu viele Versuche. Bitte in 15 Minuten erneut versuchen.','Too many attempts. Please try again in 15 minutes.','Previše pokušaja. Pokušaj ponovno za 15 minuta.'],['Für diese E-Mail-Adresse ist die Registrierung nicht freigeschaltet.','Registration is not enabled for this email address.','Registracija za ovu adresu e-pošte nije omogućena.'],['Für diese E-Mail gibt es schon ein Konto. Bitte anmelden.','An account already exists for this email. Please sign in.','Za ovu e-poštu već postoji račun. Prijavi se.'],['Beim Server fehlt die Datenbank (Bindung DB).','The server is missing the database (binding DB).','Poslužitelju nedostaje baza podataka (veza DB).'],['Der Server erlaubt diese App-Adresse nicht (ALLOWED_ORIGIN).','The server does not allow this app address (ALLOWED_ORIGIN).','Poslužitelj ne dopušta ovu adresu aplikacije (ALLOWED_ORIGIN).'],
['Bankverbindung ist für dein Konto nicht freigeschaltet.','Bank connection is not enabled for your account.','Bankovna veza nije omogućena za tvoj račun.']);
PREFIX.push(['Synchronisiert ','Synced ','Sinkronizirano ']);
I18N.push(['Bankverbindungen','Bank connections','Bankovne veze'],['Regeln & Kategorien','Rules & categories','Pravila i kategorije'],['Konto, Sicherheit & Backup','Account, security & backup','Račun, sigurnost i sigurnosna kopija'],
 ['Bank verbinden','Connect bank','Poveži banku'],['Umsätze kommen dann automatisch','Transactions then arrive automatically','Transakcije tada stižu automatski'],['Noch nicht abgerufen','Not fetched yet','Još nije dohvaćeno'],
 ['Automatischer Abruf','Automatic fetch','Automatsko dohvaćanje'],['Jetzt abrufen','Fetch now','Dohvati sada'],['Wird eingerichtet …','Setting up …','Postavlja se …'],
 ['Der Server unterstützt den automatischen Abruf noch nicht. Bis dahin ruft die App beim Öffnen ab.','The server does not support automatic fetching yet. Until then the app fetches when opened.','Poslužitelj još ne podržava automatsko dohvaćanje. Do tada aplikacija dohvaća pri otvaranju.'],
 ['Monat','Month','Mjesec'],['Jahr','Year','Godina'],['Alles','All','Sve'],['Alle Zahlungen','All payments','Sva plaćanja'],['Keine Zahlungen in diesem Zeitraum.','No payments in this period.','Nema plaćanja u tom razdoblju.'],
 ['Deine Daten werden verschlüsselt mit deinem Konto synchronisiert. Ein zusätzliches Backup schadet trotzdem nicht.','Your data is synced encrypted with your account. An extra backup still does no harm.','Tvoji podaci šifrirano se sinkroniziraju s tvojim računom. Dodatna sigurnosna kopija ipak ne škodi.'],
 ['Steht das Stichwort im Umsatz, wird er beim Abruf oder Hochladen automatisch einsortiert.','If the keyword appears in a transaction, it is sorted automatically when fetched or uploaded.','Ako se ključna riječ pojavi u transakciji, automatski se razvrstava pri dohvaćanju ili učitavanju.']);
PREFIX.push(['Bank · ','Bank · ','Banka · '],['Zuletzt heute ','Last today ','Zadnje danas '],['Zuletzt ','Last ','Zadnje '],['Nächster Abruf ','Next fetch ','Sljedeće dohvaćanje '],
 ['Die Umsätze werden täglich um ','Transactions are fetched daily at ','Transakcije se dohvaćaju svaki dan u '],[' Zahlungen · ',' payments · ',' plaćanja · ']);
I18N.push(['Wunschliste','Wish list','Lista želja'],['+ Wunsch','+ Wish','+ Želja'],['Sparplan','Savings plan','Plan štednje'],['Normal','Normal','Normalno'],['Aggressiv','Aggressive','Agresivno'],
 ['Neuer Wunsch','New wish','Nova želja'],['Wunsch bearbeiten','Edit wish','Uredi želju'],['Was möchtest du kaufen?','What do you want to buy?','Što želiš kupiti?'],['Preis (€)','Price (€)','Cijena (€)'],['Schon gespart (€)','Already saved (€)','Već ušteđeno (€)'],
 ['Hier sparst du','Where you save','Ovdje štediš'],['Nicht anfassen','Leave as is','Ne diraj'],['Doch sparen','Save here after all','Ipak štedi'],['Bleibt jetzt','Left now','Sada ostaje'],['Pro Monat','Per month','Mjesečno'],
 ['Einzelne Posten ansehen','View individual items','Pogledaj pojedine stavke'],['Noch zu wenig Daten','Not enough data yet','Još premalo podataka'],
 ['Was möchtest du dir kaufen? Trag es ein, dann rechnet die App aus, wann du es dir leisten kannst und wo du dafür sparen kannst.','What would you like to buy? Enter it and the app works out when you can afford it and where you can save for it.','Što si želiš kupiti? Upiši, a aplikacija izračuna kada si to možeš priuštiti i gdje za to možeš štedjeti.'],
 ['Der Plan ist eine Rechnung aus deinen Buchungen, keine Finanzberatung. Was verzichtbar ist, entscheidest du.','The plan is a calculation from your transactions, not financial advice. You decide what is dispensable.','Plan je izračun iz tvojih transakcija, a ne financijski savjet. Što je suvišno, odlučuješ ti.'],
 ['Glückwunsch! Wunsch erfüllt.','Congratulations! Wish fulfilled.','Čestitamo! Želja ispunjena.']);
PREFIX.push(['Sparplan ansehen · ','View savings plan · ','Pogledaj plan štednje · '],['Ohne Sparen: ','Without saving: ','Bez štednje: '],['Mit Sparplan: ','With savings plan: ','S planom štednje: '],['Schon gespart: ','Already saved: ','Već ušteđeno: ']);
I18N.push(['Was bleibt im Monat übrig?','What is left per month?','Što ostaje mjesečno?'],['Eigener Betrag pro Monat (€)','Own amount per month (€)','Vlastiti iznos mjesečno (€)'],['Zurück','Back','Natrag'],['Einnahmen und Ausgaben','Income and expenses','Prihodi i troškovi'],['Bleibt jetzt ›','Left now ›','Sada ostaje ›']);
I18N.push(['Zählt','Counts','Računa se'],['Zählt nicht','Not counted','Ne računa se'],['Übliche Ausgaben','Usual expenses','Uobičajeni troškovi'],['Bleibt im Monat','Left per month','Ostaje mjesečno'],['Regelmäßige Einnahmen minus übliche Ausgaben','Regular income minus usual expenses','Redoviti prihodi minus uobičajeni troškovi']);
PREFIX.push(['Regelmäßige Einnahmen · ','Regular income · ','Redoviti prihodi · '],['Einmalig oder unregelmäßig','One-off or irregular','Jednokratno ili neredovito']);
/* Immobilien aus: keine Miet-/Vertrags-/Modernisierungs-Hinweise, keine Rücklagen-Tipps */
{const _r=remindItems;remindItems=function(){if(immoOn())return _r();const u=S.units,p=S.plans;S.units=[];S.plans=[];try{return _r()}finally{S.units=u;S.plans=p}}}
{const _c=cashTips;cashTips=function(){if(immoOn())return _c();const r=S.reserve,p=S.plans;S.reserve=null;S.plans=[];try{return _c()}finally{S.reserve=r;S.plans=p}}}
function immoAsk(){if(!S||locked||authOpen)return;S.settings=S.settings||{};if(S.settings.immo!=null)return;
  if(S.props.length||S.units.length){S.settings.immo=true;return}
  if(!$('#modal')||!$('#modal').hidden||BK_CB)return;
  modal('<h3>Hast du vermietete Immobilien?</h3><p class="hint">Dann zeigt die App einen eigenen Bereich für Mieteingang, Mieter, Zähler und Modernisierung. Du kannst das später unter Mehr → Konto, Sicherheit & Backup ändern.</p><div class="mact"><button data-act="immoAsk" data-v="0">Nein</button><button class="primary" data-act="immoAsk" data-v="1">Ja</button></div>')}
{const _rg2=runGo;runGo=function(){_rg2();setTimeout(()=>{immoAsk();creditAsk()},1200)}}
I18N.push(['Immobilien verwenden','Use properties','Koristi nekretnine'],['Hast du vermietete Immobilien?','Do you have rental properties?','Imaš li nekretnine u najmu?'],['Ja','Yes','Da'],['Nein','No','Ne'],['Ausgaben nach Kategorie','Expenses by category','Troškovi po kategoriji'],
 ['Immobilien sind eingeschaltet.','Properties are switched on.','Nekretnine su uključene.'],['Immobilien sind ausgeblendet. Deine Daten bleiben gespeichert.','Properties are hidden. Your data stays saved.','Nekretnine su skrivene. Tvoji podaci ostaju spremljeni.'],
 ['Für vermietete Wohnungen und Häuser: Mieteingang, Mieter, Zähler, Modernisierung. Wenn du keine hast, schalte den Bereich aus. Es wird nichts gelöscht.','For rented flats and houses: rent received, tenants, meters, modernisation. If you have none, switch the section off. Nothing is deleted.','Za iznajmljene stanove i kuće: najam, najmoprimci, brojila, modernizacija. Ako ih nemaš, isključi ovaj dio. Ništa se ne briše.'],
 ['Dann zeigt die App einen eigenen Bereich für Mieteingang, Mieter, Zähler und Modernisierung. Du kannst das später unter Mehr → Konto, Sicherheit & Backup ändern.','Then the app shows a separate section for rent, tenants, meters and modernisation. You can change this later under More → Account, security & backup.','Tada aplikacija prikazuje poseban dio za najam, najmoprimce, brojila i modernizaciju. To možeš kasnije promijeniti pod Više → Račun, sigurnost i sigurnosna kopija.']);
I18N.push(['Gelernte Zuordnungen','Learned assignments','Naučena razvrstavanja'],['Noch nichts gelernt.','Nothing learned yet.','Još ništa nije naučeno.'],
 ['Ordnest du einen Umsatz zu, merkt sich die App den Empfänger. Alle offenen und alle neuen Umsätze von ihm werden genauso einsortiert.','When you assign a transaction, the app remembers the payee. All open and all new transactions from them are sorted the same way.','Kad razvrstaš transakciju, aplikacija pamti primatelja. Sve otvorene i sve nove transakcije od njega razvrstavaju se jednako.']);
PREFIX.push(['Gemerkt. ','Remembered. ','Zapamćeno. ']);
I18N.push(['Doppelte prüfen','Check duplicates','Provjeri duplikate'],['Eine löschen','Delete one','Obriši jednu'],['Beide behalten','Keep both','Zadrži obje'],['Keine doppelten Umsätze gefunden.','No duplicate transactions found.','Nema dvostrukih transakcija.'],
 ['Gleicher Betrag und Absender innerhalb von 2 Tagen','Same amount and sender within 2 days','Isti iznos i pošiljatelj unutar 2 dana'],['Vergleiche mit deinem Konto bei der Bank. Steht die Zahlung dort nur einmal, lösche eine.','Compare with your bank account. If the payment appears there only once, delete one.','Usporedi s računom u banci. Ako je uplata tamo samo jednom, obriši jednu.']);
PREFIX.push(['Doppelte prüfen (','Check duplicates (','Provjeri duplikate (']);
I18N.push(['Obere löschen','Delete upper','Obriši gornju'],['Untere löschen','Delete lower','Obriši donju']);
I18N.push(['Rendite','Yield','Prinos'],['Notizen & Unterlagen','Notes & documents','Bilješke i dokumenti'],['+ Notiz','+ Note','+ Bilješka'],['Neue Notiz','New note','Nova bilješka'],['Notiz bearbeiten','Edit note','Uredi bilješku'],['Titel','Title','Naslov'],['Text','Text','Tekst'],
 ['Kaufpreis eintragen','Enter purchase price','Unesi kupovnu cijenu'],['Ohne Kaufpreis kann die App keine Rendite rechnen.','Without a purchase price the app cannot calculate the yield.','Bez kupovne cijene aplikacija ne može izračunati prinos.'],['Was bedeuten die Zahlen?','What do the numbers mean?','Što znače brojevi?'],
 ['Brutto','Gross','Bruto'],['Netto','Net','Neto'],['Überschuss','Surplus','Višak'],['Amortisiert','Paid back','Isplaćeno'],['schwach','weak','slabo'],['solide','solid','solidno'],['gut','good','dobro'],
 ['Steuer auf Mieteinnahmen','Tax on rental income','Porez na najamninu'],['Kauf und Investitionen','Purchase and investments','Kupnja i ulaganja'],['Was','What','Što'],['Vertrag bei der Porezna gemeldet?','Contract reported to the tax office?','Ugovor prijavljen Poreznoj?'],['Ja, erledigt oder vom Notar','Yes, done or by the notary','Da, obavljeno ili putem javnog bilježnika'],['Nein, muss ich noch einreichen','No, still need to submit','Ne, moram još predati']);
PREFIX.push(['Mietvertrag melden ','Report rental contract ','Prijavi ugovor o najmu '],['Geräte ','Appliances ','Uređaji ']);
I18N.push(['Verträge & Dokumente','Contracts & documents','Ugovori i dokumenti'],['+ Vertrag','+ Contract','+ Ugovor'],['Dokument speichern','Save document','Spremi dokument'],['Bezeichnung','Name','Naziv'],['Betrifft nicht (kein Mietvertrag)','Not applicable (no rental contract)','Ne odnosi se (nije ugovor o najmu)'],
 ['Lade den Mietvertrag als PDF oder Foto hoch. Er wird verschlüsselt gespeichert, nur du kannst ihn öffnen.','Upload the rental contract as PDF or photo. It is stored encrypted, only you can open it.','Učitaj ugovor o najmu kao PDF ili fotografiju. Sprema se šifrirano, samo ga ti možeš otvoriti.'],['Dokument gespeichert.','Document saved.','Dokument spremljen.'],['Wird geladen …','Loading …','Učitava se …']);
I18N.push(['Anteil am Kaufpreis (€, optional)','Share of purchase price (€, optional)','Udio u kupovnoj cijeni (€, neobavezno)']);PREFIX.push(['Pro Wohnung (','Per flat (','Po stanu (']);
I18N.push(['Heutiger Wert (€, optional)','Current value (€, optional)','Današnja vrijednost (€, neobavezno)'],['Stand','As of','Stanje'],['Wertzuwachs seit Kauf','Value gain since purchase','Porast vrijednosti od kupnje'],['Netto-Rendite auf heutigen Wert','Net yield on current value','Neto prinos na današnju vrijednost'],['Heutigen Wert eintragen','Enter current value','Unesi današnju vrijednost']);PREFIX.push(['Heutiger Wert','Current value','Današnja vrijednost']);
I18N.push(['Wohnfläche (m², optional)','Living area (m², optional)','Stambena površina (m², neobavezno)']);
{const _rc=remindItems;remindItems=function(){const out=_rc();if(creditOn())(S.credits||[]).forEach(c=>{if(!c.fixedUntil)return;const d=c.fixedUntil+'-01',n=daysTo(d);if(n<=365&&n>-60)out.push({date:d,t:'Zinsbindung endet: '+c.name,s:'Sprich rechtzeitig mit der Bank über die Anschlussfinanzierung und hol Vergleichsangebote ein.',lvl:n<90?'late':'partial'})});return out.sort((a,b)=>a.date.localeCompare(b.date))}}
I18N.push(['Kredite','Loans','Krediti'],['+ Kredit','+ Loan','+ Kredit'],['Neuer Kredit','New loan','Novi kredit'],['Kredit bearbeiten','Edit loan','Uredi kredit'],['Bezeichnung','Name','Naziv'],['Bank','Bank','Banka'],['Restschuld (€)','Remaining debt (€)','Ostatak duga (€)'],['Stand am','As of','Stanje na dan'],
 ['Zinssatz (% im Jahr)','Interest rate (% per year)','Kamatna stopa (% godišnje)'],['Rate im Monat (€)','Monthly payment (€)','Mjesečna rata (€)'],['Ursprüngliche Summe (€)','Original amount (€)','Izvorni iznos (€)'],['Zinsbindung bis','Fixed rate until','Fiksna kamata do'],['Gehört zu','Belongs to','Pripada'],
 ['Restschuld heute','Remaining debt today','Ostatak duga danas'],['Rate im Monat','Monthly payment','Mjesečna rata'],['davon Zinsen','of which interest','od toga kamate'],['davon Tilgung','of which repayment','od toga otplata glavnice'],['Abbezahlt','Paid off','Otplaćeno'],['Zinsen bis dahin','Interest until then','Kamate do tada'],
 ['Sondertilgung','Extra repayment','Izvanredna otplata'],['Berechnen','Calculate','Izračunaj'],['Zinsen gespart','Interest saved','Ušteđene kamate'],['Früher fertig','Finished earlier','Ranije gotovo'],['Neu abbezahlt','New payoff date','Novi datum otplate'],['Raten ansehen','View payments','Pogledaj rate'],
 ['Kreditrate','Loan payment','Rata kredita'],['Kreditrate im Monat','Loan payment per month','Rata kredita mjesečno'],['Überschuss nach Rate','Surplus after payment','Višak nakon rate'],['Restschuld','Remaining debt','Ostatak duga'],['Eigenkapital eingesetzt','Equity invested','Uloženi vlastiti kapital'],['Rendite auf Eigenkapital','Return on equity','Prinos na vlastiti kapital'],
 ['Kredite verwenden','Use loans','Koristi kredite'],['Hast du Kredite bei einer Bank?','Do you have bank loans?','Imaš li kredite u banci?'],['Netto','Net','Neto'],['Diesen Kredit löschen?','Delete this loan?','Obrisati ovaj kredit?'],
 ['+ Verliehen','+ Lent','+ Posuđeno'],['Geld verliehen','Money lent','Posuđen novac'],['Rückzahlung eintragen','Enter repayment','Unesi povrat'],['Weiter verliehen','Lent more','Još posuđeno'],['Person','Person','Osoba'],['Verliehen','Lent','Posuđeno'],['Zurückbekommen','Received back','Vraćeno'],['Alles zurückgezahlt.','Everything repaid.','Sve je vraćeno.'],
 ['Hast du jemandem Geld geliehen? Trag es hier ein, auch Bargeld. Die App merkt sich, was noch offen ist.','Have you lent someone money? Enter it here, cash too. The app remembers what is still open.','Jesi li nekome posudio novac? Upiši ovdje, i gotovinu. Aplikacija pamti što je još otvoreno.']);
PREFIX.push(['Zinsbindung endet: ','Fixed rate ends: ','Fiksna kamata istječe: '],['Schuldet dir noch ','Still owes you ','Još ti duguje '],['Du schuldest ','You owe ','Duguješ ']);
I18N.push(['Mitzählen','Count it','Uračunaj'],['Rausnehmen','Leave out','Izuzmi'],['Zählt als regelmäßige Einnahme mit.','Counts as regular income.','Računa se kao redoviti prihod.'],['Zählt nicht mit.','Not counted.','Ne računa se.']);
I18N.push(['Dein Stand · üblicher Monat','Your status · typical month','Tvoje stanje · uobičajeni mjesec'],['Berechnung ansehen','View calculation','Pogledaj izračun'],['Keine regelmäßige Einnahme erkannt','No regular income detected','Nije prepoznat redoviti prihod'],['Tippe auf „Berechnung ansehen“ und wähle, welche Einnahmen jeden Monat kommen.','Tap "View calculation" and choose which income arrives every month.','Dodirni „Pogledaj izračun“ i odaberi koji prihodi stižu svaki mjesec.']);
I18N.push(['Alle rausnehmen','Leave all out','Izuzmi sve'],['Keine Buchung ist ausgewählt.','No transaction is selected.','Nijedna transakcija nije odabrana.'],['Mit dem Haken wählst du bei jeder Buchung, ob sie zum regelmäßigen Einkommen gehört. Einmalige Rechnungen nimmst du so heraus.','Use the tick to choose for each transaction whether it belongs to your regular income. This is how you take out one-off invoices.','Kvačicom za svaku transakciju biraš pripada li redovitom prihodu. Tako izuzimaš jednokratne račune.']);
/* ---------- Eingangsrechnungen (Gmail → Worker → App) ---------- */
var RBA_PKG='co.infinum.rba.eva';
var billBusy=false,billT=0;
function bills(){return S.bills||(S.bills=[])}
function billOpen(){return bills().filter(b=>b.status==='open')}
function mailOn(){return !!(S.mail&&S.mail.on)}
function slug(s){return String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[đĐ]/g,'d').replace(/[^A-Za-z0-9]+/g,'_').replace(/^_|_$/g,'').slice(0,30)||'Racun'}
function hrNum(s){s=String(s||'').trim();if(!s)return NaN;if(/^\d{1,3}(?:\.\d{3})+$/.test(s))return parseFloat(s.replace(/\./g,''));if(/,\d{1,2}$/.test(s))s=s.replace(/\./g,'').replace(',','.');else s=s.replace(/,/g,'');return parseFloat(s)}
function parseHub3(t){const L=String(t).replace(/\r/g,'').split('\n');if(!/^HRVHUB30/i.test(L[0]||''))return null;
  const amt=parseInt((L[2]||'').replace(/\D/g,''),10)/100;
  return {kind:'hub3',cur:(L[1]||'EUR').trim(),amount:isFinite(amt)?amt:null,payee:(L[6]||'').trim(),payeeAddr:[(L[7]||'').trim(),(L[8]||'').trim()].filter(Boolean).join(', '),iban:(L[9]||'').replace(/\s/g,'').toUpperCase(),ref:[(L[10]||'').trim(),(L[11]||'').trim()].filter(Boolean).join(' '),purpose:(L[13]||'').trim()}}
function parseEpc(t){const L=String(t).replace(/\r/g,'').split('\n');if((L[0]||'').trim()!=='BCD')return null;
  const m=(L[7]||'').match(/^([A-Z]{3})?([\d.]+)/);
  return {kind:'epc',cur:(m&&m[1])||'EUR',amount:m?parseFloat(m[2]):null,payee:(L[5]||'').trim(),iban:(L[6]||'').replace(/\s/g,'').toUpperCase(),ref:(L[9]||'').trim(),purpose:(L[10]||L[9]||'').trim()}}
function textGuess(text){const T=String(text||'').replace(/\s+/g,' ');const o={};
  const dm=T.match(/(datum\s+dospije.{1,3}a|rok\s+(?:za\s+)?pla.{1,3}anj[ae]|dospije.{1,3}e|valuta\s+pla.{1,3}anja|platiti\s+do|f.{1,2}llig(?:\s+am|\s+bis)?|zahlbar\s+bis|zahlungsziel|due\s+date)[^0-9]{0,25}(\d{1,2})[.\/](\d{1,2})[.\/](\d{2,4})/i);
  if(dm){let y=+dm[4];if(y<100)y+=2000;o.due=y+'-'+String(dm[3]).padStart(2,'0')+'-'+String(dm[2]).padStart(2,'0')}
  const am=T.match(/(ukupno\s+za\s+(?:platiti|pla.{1,3}anje)|za\s+platiti|iznos\s+za\s+pla.{1,3}anje|ukupan\s+iznos|ukupno|gesamtbetrag|rechnungsbetrag|zu\s+zahlen|endbetrag|total)[^0-9]{0,30}(\d{1,3}(?:[.\s]\d{3})*(?:,\d{2})|\d+(?:[.,]\d{2}))/i);
  if(am){const v=hrNum(am[2].replace(/\s/g,''));if(v>0)o.amount=v}
  const ib=T.match(/\b(HR\d{2}\s?(?:\d{4}\s?){4}\d{1}|DE\d{2}\s?(?:\d{4}\s?){4}\d{2})\b/);if(ib)o.iban=ib[1].replace(/\s/g,'');
  return o}
async function scanBill(bytes,type){const out={text:'',code:'',fmt:'',crop:''};const cv=[];
  try{if(/pdf/i.test(type)){const L=await loadPdfjs();const doc=await L.getDocument({isEvalSupported:false,data:bytes.slice(0)}).promise;
      for(let p=1;p<=Math.min(doc.numPages,3);p++){const pg=await doc.getPage(p);try{const tc=await pg.getTextContent();out.text+=tc.items.map(i=>i.str).join(' ')+'\n'}catch(e){}
        const vp=pg.getViewport({scale:3});const c=document.createElement('canvas');c.width=Math.round(vp.width);c.height=Math.round(vp.height);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);await pg.render({canvasContext:x,viewport:vp}).promise;cv.push(c)}}
    else{const bmp=await createImageBitmap(new Blob([bytes],{type}));const c=document.createElement('canvas');c.width=bmp.width;c.height=bmp.height;c.getContext('2d').drawImage(bmp,0,0);cv.push(c)}}catch(e){out.err='render'}
  if(!('BarcodeDetector' in window)){out.noDetector=true;return out}
  let det;try{det=new BarcodeDetector({formats:['pdf417','qr_code']})}catch(e){out.noDetector=true;return out}
  let best=null;
  for(const c of cv){let L=[];try{L=await det.detect(c)}catch(e){}
    for(const r of L){const v=r.rawValue||'';const score=/^HRVHUB30/i.test(v)?3:/^BCD\n/.test(v)?2:1;if(!best||score>best.score)best={score,r,c}}
    if(best&&best.score>=2)break}
  if(best){out.code=best.r.rawValue;out.fmt=best.r.format;const bb=best.r.boundingBox,c=best.c;
    const m=Math.max(bb.width,bb.height)*0.08,x0=Math.max(0,bb.x-m),y0=Math.max(0,bb.y-m),w=Math.min(c.width-x0,bb.width+2*m),h=Math.min(c.height-y0,bb.height+2*m);
    const k=Math.max(1,900/w),o=document.createElement('canvas');o.width=Math.round(w*k)+80;o.height=Math.round(h*k)+80;const g=o.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,o.width,o.height);g.imageSmoothingEnabled=false;g.drawImage(c,x0,y0,w,h,40,40,w*k,h*k);out.crop=o.toDataURL('image/png')}
  return out}
async function openSealed(text){const o=JSON.parse(text),ek=bk().ek;if(!ek)throw new Error('nokey');
  const priv=await crypto.subtle.importKey('jwk',ek.priv,{name:'ECDH',namedCurve:'P-256'},false,['deriveKey']);
  const pub=await crypto.subtle.importKey('jwk',o.epk,{name:'ECDH',namedCurve:'P-256'},false,[]);
  const key=await crypto.subtle.deriveKey({name:'ECDH',public:pub},priv,{name:'AES-GCM',length:256},false,['decrypt']);
  return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:b64d(o.iv)},key,b64d(o.ct)))}
async function mailFile(fid){const r=await fetch(SRV+'/file/'+encodeURIComponent(fid),{headers:{Authorization:'Bearer '+acct.token}});if(!r.ok)throw new Error('file');return await openSealed(await r.text())}
function billWhere(b,text){const T=String(text||'')+' '+(b.ref||'')+' '+(b.purpose||'');const N=T.replace(/[^0-9A-Za-z]/g,'').toUpperCase();let best=null;
  for(const m of S.meterDevs||[]){for(const k of ['number','omm','account','code']){const v=String(m[k]||'').replace(/[^0-9A-Za-z]/g,'').toUpperCase();if(v.length<4)continue;if(N.includes(v)&&(!best||v.length>best.len))best={m,len:v.length}}}
  if(best){const m=best.m;b.meterId=m.id;b.propertyId=m.propertyId;b.place=m.place||'';b.kind=m.kind||'';return}
  const low=T.toLowerCase();for(const p of S.props||[]){const st=String(p.address||'').toLowerCase().split(',')[0].trim();if(st.length>=6&&low.includes(st)){b.propertyId=p.id;return}}}
function billWhereText(b){const p=propOf(b.propertyId);if(!p)return b.status!=='ignored'&&billArea(b)==='firma'?'Firma':'';return [p.name,b.place,b.kind].filter(Boolean).join(' · ')}
function billScore(name,text,code){const n=(name||'').toLowerCase(),t=(text||'').toLowerCase();let v=0;
  if(code)v+=10;
  if(/rechnung|invoice|ra[cč]un|faktur|uplatnic|beleg|quittung/.test(n))v+=4;
  if(/agb|gesch[äa]ftsbeding|bedingungen|terms|widerruf|datenschutz|privacy|uvjeti|op[cć]i uvjeti|preisliste|cjenik|info|newsletter|flyer|katalog/.test(n))v-=8;
  if(/rechnungsnummer|rechnung nr|rechnungs-nr|invoice (no|number)|broj ra[cč]una|ra[cč]un br|r\.? ?br\./.test(t))v+=5;
  if(/zu zahlen|zahlbar|f[äa]llig|gesamtbetrag|rechnungsbetrag|summe|ukupno|za platiti|iznos|rok pla[cć]anja|total due|amount due/.test(t))v+=3;
  if(/\d{1,3}(?:[.\s]\d{3})*,\d{2} ?(€|eur)|(€|eur) ?\d/.test(t))v+=1;
  if(/allgemeine gesch[äa]ftsbedingungen|§ ?1 geltungsbereich|widerrufsbelehrung|op[cć]i uvjeti poslovanja|datenschutzerkl[äa]rung/.test(t))v-=8;
  return v}
async function billFromMail(meta){const id=uid(),f=(meta.files||[])[0];
  const b={id,mid:meta.id,from:meta.from||'',subject:meta.subject||'',recv:(meta.date||new Date().toISOString()).slice(0,10),files:meta.files||[],status:'open',created:Date.now()};
  const em=(b.from.match(/<([^>]+)>/)||[0,b.from])[1].trim().toLowerCase();b.email=em;
  b.payee=(b.from.replace(/<[^>]*>/,'').replace(/"/g,'').trim())||em;
  /* 1.39.0: alle Anhänge lesen und bewerten – AGB & Co. aussortieren, die eigentliche Rechnung nach vorne */
  let scan=null,best=-99;const sc=[];for(const ff of meta.files||[]){let s0={text:'',code:''};try{const bytes=await mailFile(ff.fid);s0=await scanBill(bytes,ff.type)}catch(e){}
    const v=billScore(ff.name||'',s0.text||'',!!s0.code);sc.push({ff,v});if(v>best){best=v;scan=s0}}
  {const own=String((acct&&acct.email)||'').toLowerCase();if(own&&b.email===own)b.status='ignored';
   const subj=String(meta.subject||'').toLowerCase();if(/potvrda narud|bestellbest[äa]tigung|auftragsbest[äa]tigung|vertragsbest[äa]tigung|order confirm|nedostaj|dokumentacij|newsletter|agb/.test(subj)&&!/rechnung|ra[cč]un|invoice|faktur/.test(subj))best=Math.min(best,2)}
  if(sc.length){sc.sort((x,y)=>y.v-x.v);b.files=sc.filter(x=>x.v>-5||x===sc[0]).map(x=>x.ff);b.other=sc.filter(x=>x.v<=-5&&x!==sc[0]).map(x=>x.ff.name||'');b.unsure=best<3}
  const g=textGuess((scan&&scan.text||'')+' '+(meta.text||''));
  const p=scan&&scan.code?(parseHub3(scan.code)||parseEpc(scan.code)):null;
  if(p){b.amount=p.amount;b.payee=p.payee||b.payee;b.iban=p.iban;b.ref=p.ref;b.purpose=p.purpose;b.code=p.kind}
  billWhere(b,(scan&&scan.text||'')+' '+(meta.text||'')+' '+(meta.subject||''));
  if(b.amount==null&&g.amount)b.amount=g.amount;if(!b.iban&&g.iban)b.iban=g.iban;if(g.due)b.due=g.due;
  if(scan&&scan.crop)try{await idbSet(KV,'bc:'+id,scan.crop)}catch(e){}
  b.hasCode=!!(scan&&scan.crop);b.noDetector=!!(scan&&scan.noDetector);
  billOwnCheck(b,(scan&&scan.text||'')+' '+(meta.subject||'')+' '+(meta.files||[]).map(f=>f.name||'').join(' '));
  return b}
async function mailPull(){if(billBusy||!loggedIn()||!mailOn()||!bk().ek)return 0;billBusy=true;billT=Date.now();let added=0;
  try{const j=await bkApi('/mail/inbox');const ids=[];
    for(const it of j.items||[]){let meta;try{meta=JSON.parse(new TextDecoder().decode(await openSealed(it.meta)))}catch(e){continue}
      const em=((meta.from||'').match(/<([^>]+)>/)||[0,meta.from||''])[1].trim().toLowerCase();
      if(bills().some(b=>b.mid===meta.id||String(b.mid||'').startsWith(meta.id+'#'))){ids.push(it.id);continue}
      if((S.billIgnore||[]).includes(em)){ids.push(it.id);for(const f of meta.files||[])bkApi('/file/'+f.fid,{method:'DELETE'}).catch(()=>{});continue}
      for(const nb of await billsFromMail(meta)){if(nb.status==='open')nb.nw=Date.now();bills().unshift(nb);added++}ids.push(it.id)}
    if(ids.length){save();await bkApi('/mail/ack',{method:'POST',body:JSON.stringify({ids})})}
    if(billMatch()||added){save();render()}
    if(added)neuHint()}
  catch(e){}finally{billBusy=false}if(!mailPull.split){mailPull.split=1;billSplitOld().then(billOwnOld)}return added}
function billMatch(){let n=0;const used=new Set(bills().filter(b=>b.paidTx).map(b=>b.paidTx));
  for(const b of billOpen()){if(!(b.amount>0))continue;const from=Date.parse(b.recv||todayISO())-3*864e5;
    const C=S.txs.filter(t=>t.amount<0&&t.src!=='receipt'&&t.src!=='beleg'&&Math.abs(t.amount+b.amount)<0.011&&Date.parse(t.date)>=from&&!used.has(t.id));if(!C.length)continue;
    const ib=String(b.iban||'').replace(/\s/g,'').toUpperCase(),ref=String(b.ref||'').replace(/^HR\d\d\s*/,'').replace(/\s/g,'');
    const strong=C.find(t=>(ib&&String(t.iban||'').replace(/\s/g,'').toUpperCase()===ib)||(b.payee&&nameSim(t.name||'',b.payee))||(ref.length>=4&&String(t.purpose||'').replace(/\s/g,'').includes(ref)));
    const t=strong||(C.length===1&&Date.parse(C[0].date)-from<50*864e5?C[0]:null);
    if(t){b.status='paid';b.paidTx=t.id;b.paidDate=t.date;used.add(t.id);n++;
      if(b.propertyId&&(t.type==='open'||(t.type==='expense'&&!t.propertyId))){const wasOpen=t.type==='open';t.type='expense';t.propertyId=b.propertyId;if(wasOpen||!t.category){const c=(S.cats||[]).find(c=>b.kind&&nrm(c).includes(nrm(b.kind)))||(S.cats||[]).find(c=>/nebenkost|betriebskost|rezij|strom|wasser/i.test(nrm(c)));if(c)t.category=c}}}}
  return n}
async function billCodeImg(b){let u=null;try{u=await idbGet(KV,'bc:'+b.id)}catch(e){}
  if(!u&&b.files&&b.files.length){for(const f of b.files){try{const s=await scanBill(await mailFile(f.fid),f.type);if(s.crop){u=s.crop;await idbSet(KV,'bc:'+b.id,u);break}}catch(e){}}}
  return u}
async function billView(id){const b=bills().find(x=>x.id===id);if(!b||!b.files||!b.files[0])return;const f=b.files[0];const w=window.open('','_blank');
  try{const bytes=await mailFile(f.fid);const url=URL.createObjectURL(new Blob([bytes],{type:f.type}));if(w)w.location.href=url;else{const a=document.createElement('a');a.href=url;a.download=f.name;a.click()}setTimeout(()=>URL.revokeObjectURL(url),120000)}
  catch(e){if(w)w.close();toast('Die Rechnung konnte nicht geladen werden.')}}
function billDue(b){if(!b.due)return '';const d=daysTo(b.due);return d<0?'seit '+(-d)+(d===-1?' Tag':' Tagen')+' fällig':d===0?'heute fällig':'fällig in '+d+(d===1?' Tag':' Tagen')}
function billRow(b,compact){const late=b.due&&daysTo(b.due)<0&&b.status==='open';
  return '<div class="bill'+(b.status!=='open'?' done':'')+(late?' late':'')+'"><div class="bhead"'+(b.status==='paid'?' data-act="billMore" data-id="'+b.id+'" role="button" tabindex="0"':'')+'><span class="bic">'+ICON.bill+'</span><span class="bt2"><b>'+esc(b.payee||'Rechnung')+'</b><small>'+(billWhereText(b)?'<i class="bwhere">'+esc(billWhereText(b))+'</i>':'')+(b.status==='paid'?'Bezahlt am '+dfmt(b.paidDate||todayISO())+(filText(b)?'<br>'+filText(b):''):b.status==='ignored'?(b.own?'Deine eigene Rechnung an einen Kunden':'Keine Rechnung'):(b.due?esc(billDue(b))+' · '+dfmt(b.due):'Eingegangen am '+dfmt(b.recv))+(b.part?' · Rechnung '+b.part:''))+'</small></span><span class="num'+(b.status==='open'?'':' muted')+'">'+(b.amount!=null?eur(b.amount):'–')+'</span>'+(b.status==='paid'?'<span class="chev">›</span>':'')+'</div>'
    +(b.unsure&&b.status==='open'?'<p class="hint" style="margin:4px 0">Bitte prüfen: In der E-Mail war keine eindeutige Rechnung. Ist das keine Rechnung, tippe „Keine Rechnung“.</p>':'')+(compact?'':'<div class="bmeta">'+(b.subject?'<small>'+esc(b.subject)+'</small>':'')+(b.other&&b.other.length?'<small>Nicht als Rechnung gezählt: '+esc(b.other.join(', '))+'</small>':'')+(b.iban?'<small>IBAN '+esc(b.iban)+(b.ref?' · '+esc(b.ref):'')+'</small>':'')+'</div>')
    +(b.status==='open'?'<div class="form bact">'+(isDebit(b)?'<span class="hint" style="margin:0">Wird per Lastschrift abgebucht'+(debitAcc(b)?' ('+esc(debitAcc(b))+')':'')+', die App hakt sie dann selbst ab.</span>':'<button data-act="billPaid" data-id="'+b.id+'">Schon bezahlt</button><button data-act="billNo" data-id="'+b.id+'">Keine Rechnung</button>')+(compact?'':'<button data-act="billView" data-id="'+b.id+'">Rechnung ansehen</button><button data-act="billMore" data-id="'+b.id+'" aria-label="Bearbeiten">…</button>')+'</div>':b.hand?'<div class="form bact"><button class="small" data-act="billOpen" data-id="'+b.id+'">Wieder öffnen</button></div>':'')+'</div>'}
function billCard(){if(!mailOn())return '';const L=billOpen();if(!L.length)return '';
  return '<section class="card accent ab"><div class="h2row"><h3><span class="hic">'+ICON.bill+'</span>Rechnungen · '+L.length+' offen</h3><a class="lnk" href="#mehr/bills">Alle ›</a></div>'+L.slice(0,2).map(b=>billRow(b,true)).join('')+'</section>'}
function billPage(){if(!SRV)return '<p class="hint">Für Rechnungen aus Gmail brauchst du ein Konto in der App.</p>';
  if(!loggedIn())return '<section class="group"><p class="hint">Melde dich an, damit Rechnungen aus deiner Gmail automatisch hier erscheinen.</p><button class="primary" data-act="authOpen">Anmelden</button></section>';
  const L=bills(),open=L.filter(b=>b.status==='open'),done=L.filter(b=>b.status!=='open').slice(0,15);
  const pushOk=pushState();
  let h='';
  if(!mailOn()||!pushOk)h+='<section class="card accent ab"><h3>Einrichten</h3><div class="steps">'
    +'<div class="step'+(mailOn()?' ok':'')+'"><span class="sn">1</span><span><b>Gmail verbinden</b><small>Ein kleines Skript in deinem Google-Konto schickt neue Rechnungen verschlüsselt an die App.</small></span>'+(mailOn()?'<em>✓</em>':'<button class="small primary" data-act="mailSetup">Starten</button>')+'</div>'
    +'<div class="step'+(pushOk?' ok':'')+'"><span class="sn">2</span><span><b>Mitteilungen erlauben</b><small>Dein Handy meldet sich, sobald eine Rechnung da ist, auch wenn die App zu ist.</small></span>'+(pushOk?'<em>✓</em>':'<button class="small primary" data-act="pushOn">Erlauben</button>')+'</div></div></section>';
  h+=open.length?'<h3 class="gt lh">Offen · '+open.length+'</h3>'+open.map(b=>billRow(b)).join(''):(mailOn()?'<div class="empty">Keine offenen Rechnungen. Neue Rechnungen aus Gmail erscheinen hier von selbst.</div>':'');
  if(done.length)h+='<h3 class="gt lh">Erledigt</h3>'+done.map(b=>billRow(b,true)).join('');
  if(mailOn())h+='<section class="group"><p class="hint">Das Skript in deinem Google-Konto prüft jede Stunde. Die App hakt Rechnungen von selbst ab, sobald die Zahlung im Bankabruf auftaucht.</p></section>';
  if(invOn()&&invList===null)setTimeout(()=>invSync().then(()=>{if(mehrSub()==='bills')render()}),50);
  return h+invSection()}
/* Das Gmail-Skript. Die App führt es nicht aus, sie gibt nur den Text weiter: er läuft im Google-Konto des Nutzers */
function gmailSkript(){
// DJ Capital – Rechnungen aus Gmail (Version 2)
// Läuft in deinem eigenen Google-Konto, jede Stunde einmal:
// 1. Neue Rechnungen aus Gmail verschlüsselt an deine App schicken.
// 2. Was in der App zur Firma gehört und bezahlt ist, in Google Drive legen: Firma › Quartal › Monat der Zahlung.
// 3. Deine eigenen bezahlten Rechnungen (1305.pdf …) in den Monat der Zahlung kopieren.
var ZIEL = "§ZIEL§";
// Suchbegriffe für Rechnungen kannst du hier anpassen
var SUCHE = 'has:attachment newer_than:3d -in:sent -label:djc (filename:pdf OR filename:jpg OR filename:png) (rechnung OR račun OR racun OR faktura OR invoice OR uplatnica OR "za plaćanje" OR "zur zahlung")';
var ORDNER = "Firma";
var OFFEN = "Rechnungen allgemein";  // hier liegen deine eigenen Rechnungen (z. B. 1305.pdf), bis sie bezahlt sind
var ZAHLUNGEN = "§ZAHLUNGEN§";  // Excel-Link aus der App: Liste der bezahlten Rechnungen
var MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
var VERSION = 2;
var MERK = {};

function einrichten() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("pruefen").timeBased().everyHours(1).create();
  pruefen();
}

function pruefen() {
  var lab = GmailApp.getUserLabelByName("djc") || GmailApp.createLabel("djc");
  var P = PropertiesService.getScriptProperties(), gelesen = (P.getProperty("gelesen") || "").split(",").filter(Boolean);
  GmailApp.search(SUCHE, 0, 40).forEach(function (th) {
    var ok = true, alle = th.getMessages(), letzte = alle[alle.length - 1].getId();
    if (gelesen.indexOf(letzte) >= 0) return;
    alle.forEach(function (m) {
      var files = m.getAttachments().filter(function (a) {
        return /^(application\/pdf|image\/(jpeg|png))$/i.test(a.getContentType()) && a.getSize() < 6000000;
      }).slice(0, 5).map(function (a) {
        return { name: a.getName(), type: a.getContentType(), data: Utilities.base64Encode(a.getBytes()) };
      });
      if (!files.length) return;
      var r = UrlFetchApp.fetch(ZIEL, { method: "post", contentType: "application/json", muteHttpExceptions: true,
        payload: JSON.stringify({ id: m.getId(), from: m.getFrom(), subject: m.getSubject(), date: m.getDate().toISOString(), text: m.getPlainBody().slice(0, 3000), files: files }) });
      if (r.getResponseCode() !== 200) ok = false;
    });
    if (!ok) return;
    // echte Rechnung: ins Label djc und aus dem Posteingang; alles andere bleibt, wo es ist
    if (istRechnung(alle)) { th.addLabel(lab); th.moveToArchive(); }
    else { gelesen.push(letzte); P.setProperty("gelesen", gelesen.slice(-200).join(",")); }
  });
  try { ablage(); } catch (e) { console.log("Ablage: " + e); }
  try { einsortieren(); } catch (e) { console.log("Eigene Rechnungen: " + e); }
}

// einzelne Mail (kein Schriftwechsel), im Betreff steht Rechnung, Račun, Invoice …
function istRechnung(alle) {
  return alle.length === 1 && !/^\s*(re|aw|fwd?|wg)\s*:/i.test(alle[0].getSubject()) && /(^|[^a-zäöüß])(rechnung|online-?rechnung|mobilfunkrechnung|stromrechnung|e-?rechnung|ra[cč]un|e-?ra[cč]un|faktura|invoice|uplatnica)(?![a-zäöüß])/i.test(alle[0].getSubject());
}

// ---------- Ablage: was die App zur Firma zählt, in den Monat der Zahlung ----------
function ablage() {
  var r = server(null);
  if (!r) return;
  if (r.reg) server({ key: schluessel() });
  var fertig = [];
  (r.items || []).forEach(function (x) {
    try { var e = ablegen(x); if (e) fertig.push(e); } catch (e) { console.log("Nicht abgelegt: " + e); }
  });
  if (fertig.length) server({ done: fertig });
}

function ablegen(x) {
  var da = String(x.g || "").split(",").filter(Boolean).map(datei).filter(Boolean);
  // In der App nicht mehr Firma: die abgelegte Kopie wieder in den Papierkorb
  if (!x.d) { da.forEach(function (f) { f.setTrashed(true); }); return { k: x.k, d: "", s: 1 }; }
  var ziel = monatsOrdner(+x.d.slice(0, 4), +x.d.slice(5, 7));
  if (!ziel) return { k: x.k, d: x.d, s: 2, f: x.f, g: x.g };  // Der Ordner für dieses Jahr fehlt noch: warten
  var info = JSON.parse(alsText(oeffnen(Utilities.base64Decode(x.n))));
  // Schon abgelegt, aber in der App Monat oder Name geändert: verschieben, umbenennen
  if (da.length) {
    da.forEach(function (f) { f.moveTo(ziel); if (info.r) f.setName(freierName(ziel, info.n, f.getName(), f.getId())); });
    return { k: x.k, d: x.d, s: 1, f: x.d, g: x.g };
  }
  var teile = x.b ? foto(x) : anhaenge(x.k, info.a || []);
  if (!teile.length) return { k: x.k, d: x.d, s: 3 };
  var ids = teile.map(function (blob, i) { return hinlegen(ziel, blob, info.n, x.k + "/" + i); });
  return { k: x.k, d: x.d, s: 1, f: x.d, g: ids.filter(Boolean).join(",") };
}

// Rechnung aus der E-Mail holen
function anhaenge(k, namen) {
  var m;
  try { m = GmailApp.getMessageById(k.split("#")[0]); } catch (e) { return []; }
  if (!m) return [];
  var alle = m.getAttachments().filter(function (a) { return /^(application\/pdf|image\/(jpeg|png))$/i.test(a.getContentType()) || /\.pdf$/i.test(a.getName()); });
  var gewollt = alle.filter(function (a) { return namen.indexOf(a.getName().slice(0, 120)) >= 0; });
  if (!gewollt.length) gewollt = alle.filter(function (a) { return /pdf/i.test(a.getContentType()) || /\.pdf$/i.test(a.getName()); });
  return gewollt.map(function (a) { return a.copyBlob(); });
}

// Foto eines Belegs aus der App (kommt als PDF)
function foto(x) {
  var r = UrlFetchApp.fetch(ZIEL.replace("/mail/in?", "/mail/blob?") + "&k=" + encodeURIComponent(x.k), { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return [];
  return [Utilities.newBlob(oeffnen(r.getContent()), "application/pdf", "Beleg.pdf")];
}

function hinlegen(ordner, blob, name, nr) {
  var inhalt = blob.getBytes(), it = ordner.getFiles(), f;
  // Liegt genau diese Datei schon da (von dir oder vom Skript)? Dann nicht doppelt ablegen
  while (it.hasNext()) {
    f = it.next();
    if (f.getDescription() === "DJ Capital " + nr) return f.getId();
    if (f.getSize() === inhalt.length && String(hash(f.getBlob().getBytes())) === String(hash(inhalt))) return "";
  }
  var typ = String(blob.getContentType() || "");
  f = ordner.createFile(blob.setName(freierName(ordner, name, /png/i.test(typ) ? ".png" : /jpe?g/i.test(typ) ? ".jpg" : ".pdf")));
  f.setDescription("DJ Capital " + nr);
  return f.getId();
}
// „Vodafone.pdf“, beim zweiten im selben Monat „Vodafone (2).pdf“
function freierName(ordner, name, alt, eigene) {
  var end = (/\.[a-z0-9]{2,4}$/i.exec(alt) || [".pdf"])[0], voll = name + end, n = 2;
  var belegt = function (v) { var it = ordner.getFilesByName(v); while (it.hasNext()) if (it.next().getId() !== eigene) return true; return false; };
  while (belegt(voll)) voll = name + " (" + (n++) + ")" + end;
  return voll;
}
function datei(id) { try { var f = DriveApp.getFileById(id); return f.isTrashed() ? null : f; } catch (e) { return null; } }

// ---------- Ordner finden ----------
// Monat im richtigen Jahr. Fehlt der Ordner für das Jahr noch, kommt null zurück und es wird gewartet
function monatsOrdner(jahr, monat) {
  var k = jahr + "-" + monat;
  if (MERK[k] !== undefined) return MERK[k];
  var j = jahresOrdner(jahr);
  if (!j) return MERK[k] = null;
  var passt = function (n) { return monatName(n) === monat; };
  var direkt = unter(j, passt);  // Monate liegen direkt im Jahr
  if (direkt) return MERK[k] = direkt;
  var q = Math.ceil(monat / 3), quartal = unter(j, function (n) { return quartalName(n) === q; });
  if (!quartal && unter(j, monatName) && !unter(j, quartalName)) return MERK[k] = j.createFolder(MONATE[monat - 1]);
  quartal = quartal || j.createFolder("Q" + q);
  return MERK[k] = unter(quartal, passt) || quartal.createFolder(MONATE[monat - 1]);
}
// Jahr: ein Ordner „2027“ oder „Firma 2027“ in Firma, in Firma › Firma (alte Jahre) oder daneben.
// Sonst der Ordner Firma selbst, aber nur für das Jahr, das dort gerade liegt
function jahresOrdner(jahr) {
  var firma = firmaOrdner(), merk = PropertiesService.getScriptProperties(), heute = new Date(), weg;
  var oben = +merk.getProperty("jahrOben") || heute.getFullYear(), bis = oben + 5;
  // Das Jahr, das oben lag, wurde in einen eigenen Ordner gelegt (mit Q1–Q4 darin)? Dann liegt oben jetzt das nächste
  while (oben < bis && (weg = eigenerOrdner(firma, oben)) && unter(weg, zeitName)) oben++;
  merk.setProperty("jahrOben", String(oben));
  var j = eigenerOrdner(firma, jahr);
  if (jahr !== oben) return j;  // null: es gibt noch keinen Ordner für dieses Jahr
  // Ein leerer Ordner „2026“ ist ab Dezember die vorbereitete Ablage. Im Jahr selbst ist er der neue Ordner
  if (j && heute.getFullYear() === jahr && heute.getMonth() < 11) return j;
  // Oben ist leer, weil das alte Jahr weggelegt wurde und das neue noch keine Ordner hat: warten
  return !unter(firma, zeitName) && eigenerOrdner(firma, jahr - 1) ? null : firma;
}
function eigenerOrdner(firma, jahr) {
  var k = "j" + jahr;
  if (MERK[k] !== undefined) return MERK[k];
  var orte = [firma], it = firma.getFoldersByName(ORDNER), eltern = firma.getParents(), gefunden = null;
  while (it.hasNext()) orte.push(it.next());
  var wort = "(" + ORDNER + "|Jahr|Monate|Belege|Rechnungen|Buchhaltung|Unterlagen|neu)?", rand = "[\\s._-]*";
  var name = new RegExp("^" + rand + wort + rand + jahr + rand + wort + rand + "$", "i"), zahl = new RegExp("(^|\\D)" + jahr + "(\\D|$)");
  var mitQuartal = function (n, f) { return zahl.test(n) && f.getId() !== firma.getId() && !!unter(f, quartalName); };
  orte.forEach(function (o) { gefunden = gefunden || unter(o, function (n) { return name.test(n); }) || unter(o, mitQuartal); });
  if (!gefunden && eltern.hasNext()) gefunden = unter(eltern.next(), function (n, f) { return n.toLowerCase().indexOf(ORDNER.toLowerCase()) >= 0 && (name.test(n) && f.getId() !== firma.getId() || mitQuartal(n, f)); });
  return MERK[k] = gefunden;
}
// Ordner „Firma“ in Google Drive (der mit Q1 bis Q4). Einmal gefunden, merkt sich das Skript ihn
function firmaOrdner() {
  if (MERK.firma) return MERK.firma;
  var merk = PropertiesService.getScriptProperties(), id = merk.getProperty("firma"), f = null, erst = null;
  if (id) try { f = DriveApp.getFolderById(id); if (f.isTrashed() || f.getName().trim().toLowerCase() !== ORDNER.toLowerCase()) f = null; } catch (e) { f = null; }
  if (!f) {
    var it = DriveApp.getFoldersByName(ORDNER);
    while (it.hasNext() && !f) { var o = it.next(); if (unter(o, quartalName)) f = o; else if (!erst && !inFirma(o)) erst = o; }
    if (f) merk.setProperty("firma", f.getId());
    f = f || erst || DriveApp.createFolder(ORDNER);
  }
  return MERK.firma = f;
}
function inFirma(o) { var p = o.getParents(); return p.hasNext() && p.next().getName().toLowerCase().indexOf(ORDNER.toLowerCase()) >= 0; }
function unter(ordner, passt) { var it = ordner.getFolders(); while (it.hasNext()) { var f = it.next(); if (passt(f.getName(), f)) return f; } return null; }
function zeitName(n) { return quartalName(n) || monatName(n); }
function quartalName(n) { var m = /^\s*(?:q\s*([1-4])|([1-4])\.?\s*quartal|quartal\s*([1-4]))([\s._-]*\d{2,4})?\s*$/i.exec(n); return m ? +(m[1] || m[2] || m[3]) : 0; }
function monatName(n) {
  var m = /^\s*(?:\d{1,2}[\s._-]*)?([a-zä]{3,9})\.?(?:[\s._-]*\d{2,4})?\s*$/i.exec(n.normalize("NFC"));
  if (!m) return 0;
  var w = m[1].toLowerCase().replace("ae", "ä");
  for (var i = 0; i < 12; i++) { var v = MONATE[i].toLowerCase(); if (w === v || w === v.slice(0, 3) || (i === 2 && /^m[aä]?rz$/.test(w))) return i + 1; }
  return 0;
}

// ---------- Eigene Rechnungen ----------
// Bezahlte eigene Rechnungen (1305.pdf …) aus „Rechnungen allgemein“ in den Monat der Zahlung kopieren (das Original bleibt liegen)
function einsortieren() {
  if (!ZAHLUNGEN) return;
  var r = UrlFetchApp.fetch(ZAHLUNGEN, { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return;
  var it = firmaOrdner().getFoldersByName(OFFEN);
  if (!it.hasNext()) return;
  var offen = it.next(), merk = PropertiesService.getScriptProperties(), fertig = (merk.getProperty("eigene") || "").split(","), neu = 0, ab = merk.getProperty("ab");
  if (!ab) merk.setProperty("ab", ab = String(new Date().getFullYear()));
  r.getContentText().split(/\r?\n/).slice(1).forEach(function (z) {
    var t = z.split(";");
    if (!t[0] || !/^\d{4}-\d{2}-\d{2}$/.test(t[1] || "") || t[1].slice(0, 4) < ab || fertig.indexOf(t[0]) >= 0) return;
    var f = offen.getFilesByName(t[0] + ".pdf");
    if (!f.hasNext()) return;
    var ziel = monatsOrdner(+t[1].slice(0, 4), +t[1].slice(5, 7));
    if (!ziel) return;
    if (!ziel.getFilesByName(t[0] + ".pdf").hasNext()) f.next().makeCopy(t[0] + ".pdf", ziel);
    fertig.push(t[0]); neu++;
  });
  if (neu) merk.setProperty("eigene", fertig.filter(Boolean).slice(-400).join(","));
}

// ---------- Verbindung zur App ----------
function server(daten) {
  var u = ZIEL.replace("/mail/in?", "/mail/todo?") + "&v=" + VERSION + "&kh=" + kennung(), o = { muteHttpExceptions: true };
  if (daten) { o.method = "post"; o.contentType = "application/json"; o.payload = JSON.stringify(daten); }
  var r = UrlFetchApp.fetch(u, o);
  return r.getResponseCode() === 200 ? JSON.parse(r.getContentText()) : null;
}
// Dateinamen und Fotos kommen verschlossen an. Den Schlüssel dafür erzeugt das Skript selbst
function schluessel() {
  var p = PropertiesService.getScriptProperties(), k = p.getProperty("schluessel");
  if (!k) { k = Utilities.base64Encode(hash(Utilities.newBlob(Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid()).getBytes())); p.setProperty("schluessel", k); }
  return k;
}
function kennung() { return hash(Utilities.newBlob(schluessel()).getBytes()).slice(0, 8).map(function (b) { return ("0" + (b & 255).toString(16)).slice(-2); }).join(""); }
function hash(bytes) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes); }
function alsText(bytes) { return Utilities.newBlob(bytes).getDataAsString("UTF-8"); }
function oeffnen(d) {
  var K = Utilities.base64Decode(schluessel()), iv = d.slice(0, 12), rest = d.slice(44);
  var soll = Utilities.computeHmacSha256Signature(iv.concat(rest), hash(K.concat([2])));
  for (var i = 0; i < 32; i++) if ((soll[i] & 255) !== (d[12 + i] & 255)) throw new Error("anderer Schlüssel");
  return chacha(hash(K.concat([1])), iv, rest);
}
// ChaCha20 nach RFC 8439
function chacha(key, iv, d) {
  var s = new Uint32Array(16), x = new Uint32Array(16), out = new Array(d.length), i, n, b;
  var w = function (a, o) { return (a[o] & 255) | (a[o + 1] & 255) << 8 | (a[o + 2] & 255) << 16 | (a[o + 3] & 255) << 24; };
  s[0] = 0x61707865; s[1] = 0x3320646e; s[2] = 0x79622d32; s[3] = 0x6b206574;
  for (i = 0; i < 8; i++) s[4 + i] = w(key, i * 4);
  s[12] = 1; for (i = 0; i < 3; i++) s[13 + i] = w(iv, i * 4);
  var q = function (a, b, c, e) {
    x[a] += x[b]; x[e] ^= x[a]; x[e] = x[e] << 16 | x[e] >>> 16; x[c] += x[e]; x[b] ^= x[c]; x[b] = x[b] << 12 | x[b] >>> 20;
    x[a] += x[b]; x[e] ^= x[a]; x[e] = x[e] << 8 | x[e] >>> 24; x[c] += x[e]; x[b] ^= x[c]; x[b] = x[b] << 7 | x[b] >>> 25;
  };
  for (n = 0; n < d.length; n += 64) {
    x.set(s);
    for (i = 0; i < 10; i++) { q(0, 4, 8, 12); q(1, 5, 9, 13); q(2, 6, 10, 14); q(3, 7, 11, 15); q(0, 5, 10, 15); q(1, 6, 11, 12); q(2, 7, 8, 13); q(3, 4, 9, 14); }
    for (i = 0; i < 16; i++) x[i] += s[i];
    for (i = 0; i < 64 && n + i < d.length; i++) { b = (d[n + i] ^ (x[i >> 2] >>> 8 * (i & 3))) & 255; out[n + i] = b > 127 ? b - 256 : b; }
    s[12]++;
  }
  return out;
}
}
function scriptText(u){const c=gmailSkript.toString();return c.slice(c.indexOf('\n')+1,c.lastIndexOf('\n')).replace('§ZIEL§',()=>u).replace('§ZAHLUNGEN§',()=>(S.inv&&S.inv.url)||'')+'\n'}
async function mailSetup(){if(!loggedIn())return;let j;try{const ek=await bkKeys();j=await bkApi('/mail/setup',{method:'POST',body:JSON.stringify({pub:JSON.stringify(ek.pub)})})}catch(e){toast('Der Server ist nicht erreichbar. Ist der neue Worker eingespielt?');return}
  S.mail=Object.assign({},S.mail,{on:true,since:Date.now()});delete S.mail.kw;save();render();const code=scriptText(j.url);
  modal('<div class="mhead"><div><h3>Gmail verbinden</h3><small>Einmalig, dauert etwa 3 Minuten</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div>'
    +'<ol class="howto"><li>Tippe auf <b>Skript kopieren</b>.</li><li>Öffne <b>script.google.com</b> (am besten am Computer), melde dich mit deinem Gmail-Konto an und tippe auf <b>Neues Projekt</b>.</li><li>Lösche den vorhandenen Text, füge das Skript ein und speichere (Diskette oben).</li><li>Wähle oben die Funktion <b>einrichten</b> und tippe auf <b>Ausführen</b>.</li><li>Google fragt nach Berechtigungen: <b>Berechtigungen prüfen</b> → dein Konto → <b>Erweitert</b> → <b>Zu Unbenanntes Projekt (unsicher) wechseln</b> → <b>Zulassen</b>. Die Warnung kommt, weil Google dein eigenes Skript nicht geprüft hat.</li><li>Fertig. Das Skript schaut jetzt jede Stunde nach neuen Rechnungen.</li><li>Was in der App zur Firma gehört und bezahlt ist, legt das Skript als PDF in Google Drive ab: <b>Firma › Quartal › Monat der Zahlung</b>.</li></ol>'
    +'<textarea id="f-script" class="code" readonly rows="8">'+esc(code)+'</textarea><div class="mact"><button data-act="close">Schließen</button><button class="primary" data-act="copyScript">Skript kopieren</button></div>'
    +'<p class="hint">Im Skript steht ein geheimer Schlüssel nur für dein Konto. Gib es nicht weiter. „Skript neu erstellen“ macht den alten Schlüssel ungültig.</p>')}
function pushState(){try{return 'Notification' in window&&Notification.permission==='granted'&&!!localStorage.getItem('djc-push')}catch(e){return false}}
function b64uDec(s){s=s.replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';return Uint8Array.from(atob(s),c=>c.charCodeAt(0))}
async function pushOn(){if(!loggedIn())return;if(!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window)){toast('Dieses Gerät oder dieser Browser kann keine Mitteilungen empfangen. Installiere die App über Chrome.');return}
  const perm=await Notification.requestPermission();if(perm!=='granted'){toast('Mitteilungen sind blockiert. Erlaube sie in den Einstellungen des Handys für My Capital.');return}
  try{const reg=await navigator.serviceWorker.ready;const {key}=await bkApi('/push/key');let sub=await reg.pushManager.getSubscription();
    if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64uDec(key)});
    await bkApi('/push/sub',{method:'POST',body:JSON.stringify({sub:sub.toJSON()})});localStorage.setItem('djc-push',sub.endpoint);render();toast('Mitteilungen sind eingeschaltet.')}
  catch(e){toast('Mitteilungen konnten nicht eingeschaltet werden.')}}
async function pushOff(){try{const reg=await navigator.serviceWorker.ready;const sub=await reg.pushManager.getSubscription();if(sub){await bkApi('/push/sub',{method:'DELETE',body:JSON.stringify({endpoint:sub.endpoint})}).catch(()=>{});await sub.unsubscribe()}}catch(e){}localStorage.removeItem('djc-push');render()}
/* Wozu eine Rechnung gehört: '' privat, 'firma' oder die Immobilie */
function billSel(b){return b.propertyId&&propOf(b.propertyId)?b.propertyId:billArea(b)==='firma'?'firma':''}
/* Zuordnung setzen. true = neu bei der Firma, der Absender steht aber noch nicht in der Liste */
function billPut(B,nv,was){const np=nv==='firma'?'':nv;if(was==null)was=billSel(B);if(nv!==was||nv!==billSel(B))B.area=nv==='firma'?'firma':nv?'immo':'privat';const F=nv==='firma'&&nv!==was&&!billKw(B)&&!!billWord(B);
  if(np!==(B.propertyId||'')){B.propertyId=np;B.meterId='';B.place='';B.kind=''}return F}
function billAskFirma(B){modal('<h3>Immer zur Firma?</h3><p>Sollen Rechnungen von <b>'+esc(billWord(B))+'</b> künftig immer zur Firma gehören?</p>'+(filNew()?'<p class="hint">Sobald eine bezahlt ist, kommt sie von selbst in Google Drive.</p>':'')+'<div class="mact"><button data-act="close">Nein, nur diese</button><button class="primary" data-act="billFirma" data-id="'+B.id+'">Ja, immer</button></div>')}
function billMoreDlg(id){const b=bills().find(x=>x.id===id);if(!b)return;const cur=billSel(b),P=S.props.filter(p=>immoOn()||p.id===cur),F=firmaOn()||cur==='firma',op=b.status==='open';
  modal('<div class="mhead"><div><h3>'+esc(b.payee||'Rechnung')+'</h3></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div><div class="grid2"><label>Betrag (€)<input id="f-bamt" inputmode="decimal" value="'+(b.amount!=null?String(b.amount).replace('.',','):'')+'"></label>'+(b.status==='paid'?'<label>Bezahlt am<input id="f-bpd" type="date" value="'+esc(b.paidDate||'')+'"></label>':'<label>Fällig am<input id="f-bdue" type="date" value="'+esc(b.due||'')+'"></label>')+'</div><label>Empfänger<input id="f-bpay" value="'+esc(b.payee||'')+'"></label>'+(P.length||F?'<label>Gehört zu<select id="f-bprop"><option value="">Privat</option>'+(F?'<option value="firma"'+(cur==='firma'?' selected':'')+'>Firma</option>':'')+P.map(p=>'<option value="'+p.id+'"'+(p.id===cur?' selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></label>':'')
    +filBox(b)+'<div class="mact">'+(op?'<button data-act="billPaid" data-id="'+id+'">Schon bezahlt</button>':(b.files||[]).length?'<button data-act="billView" data-id="'+id+'">Rechnung ansehen</button>':'')+'<button data-act="billIgnore" data-id="'+id+'">Keine Rechnung</button><button class="primary" data-act="billSave" data-id="'+id+'">Speichern</button></div>')}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act,id=b.dataset.id;
  if(!/^(bill|mail|push|copyScript)/.test(a))return;const B=id?bills().find(x=>x.id===id):null;
  if(a==='billNo'&&B){B.status='ignored';B.hand=1;save();render();toast('Als „keine Rechnung“ markiert.')}
  else if(a==='billView')billView(id);
  else if(a==='billMore')billMoreDlg(id);
  else if(a==='billSave'&&B){const was=billSel(B),v=hrNum($('#f-bamt').value);B.amount=isFinite(v)?v:null;if($('#f-bdue'))B.due=$('#f-bdue').value||'';if($('#f-bpd')&&$('#f-bpd').value)B.paidDate=$('#f-bpd').value;{const pn=$('#f-bpay').value.trim();if(pn&&pn!==B.payee){B.payee=pn;B.pn=1}}let F=false;if($('#f-bprop'))F=billPut(B,$('#f-bprop').value,was);
    closeModal();billMatch();save();render();if(F)setTimeout(()=>billAskFirma(B),50)}
  else if(a==='billFirma'&&B){const w=billWord(B);firmaKwSet(firmaKw().concat(w).join(', '));closeModal();save();render();toast('Rechnungen von „'+w+'“ gehören ab jetzt immer zur Firma.')}
  else if(a==='billPaid'&&B){B.status='paid';B.hand=1;B.paidDate=todayISO();closeModal();save();render();toast(filNew()&&billArea(B)==='firma'?'Als bezahlt markiert. Die Rechnung kommt in Google Drive in den '+monthLabel(B.paidDate)+'.':'Als bezahlt markiert.')}
  else if(a==='billOpen'&&B){B.status='open';delete B.hand;delete B.paidDate;if(B.email&&S.billIgnore)S.billIgnore=S.billIgnore.filter(x=>x!==B.email);save();render();toast('Die Rechnung steht wieder bei den offenen.')}
  else if(a==='billIgnore'&&B){B.status='ignored';B.hand=1;closeModal();save();render();if(B.email)setTimeout(()=>modal('<h3>Entfernt</h3><p class="hint">„'+esc(B.payee||B.email)+'“ steht nicht mehr bei den Rechnungen.</p><p>Sollen E-Mails von <b>'+esc(B.email)+'</b> künftig nie mehr als Rechnung erkannt werden?</p><div class="mact"><button data-act="close">Nein, nur diese</button><button class="primary" data-act="billBlock" data-id="'+B.id+'">Ja, Absender ignorieren</button></div>'),50)}
  else if(a==='billBlock'&&B){if(B.email){S.billIgnore=S.billIgnore||[];if(!S.billIgnore.includes(B.email))S.billIgnore.push(B.email)}closeModal();save();toast('Von diesem Absender kommen keine Rechnungen mehr.')}
  else if(a==='mailSetup')mailSetup();
  else if(a==='mailPull')mailPull().then(n=>{if(!n)toast('Keine neuen Rechnungen.')});
  else if(a==='pushOn')pushOn();
  else if(a==='pushOff')pushOff();
  else if(a==='pushTest')pushTest2().then(j=>toast(j.sent?'Mitteilung ist unterwegs.':'Kein Gerät für Mitteilungen angemeldet.')).catch(()=>toast('Der Server ist nicht erreichbar.'));
  else if(a==='copyScript'){const t=$('#f-script');(navigator.clipboard?navigator.clipboard.writeText(t.value):Promise.reject()).then(()=>toast('Skript kopiert.')).catch(()=>{t.select();document.execCommand('copy');toast('Skript kopiert.')})}
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&S&&!locked&&loggedIn()&&mailOn()&&Date.now()-billT>60e3)mailPull()});
setInterval(()=>{if(!document.hidden&&S&&!locked&&loggedIn()&&mailOn())mailPull()},15*60e3);
if('serviceWorker' in navigator)navigator.serviceWorker.addEventListener('message',e=>{if(e.data&&e.data.t==='bill'&&S&&loggedIn())mailPull()});
function swBtn(on,act,label,extra){return '<button class="sw'+(on?' on':'')+'" role="switch" aria-checked="'+(on?'true':'false')+'" aria-label="'+esc(label)+'" data-act="'+act+'"'+(extra||'')+'><i></i></button>'}
var SCAT=[[/restaurant|caf|essen geh|lieferdienst/i,'<path d="M7 3v8M5 3v4a2 2 0 0 0 4 0V3M7 11v10M17 3c-2 0-3 3-3 6s1 4 3 4v8"/>'],[/shopping|kleidung|amazon|online/i,'<path d="M6 7h12l-1 13H7zM9 7a3 3 0 0 1 6 0"/>'],[/lebensmittel|supermarkt|einkauf/i,'<path d="M3 4h2l2 11h11l2-8H7M9 20h.01M17 20h.01"/>'],[/abo|stream|netflix|spotify/i,'<path d="M3 6h18v11H3zM8 21h8M12 17v4"/>'],[/auto|tank|kfz|benzin/i,'<path d="M5 16l1-5 2-4h8l2 4 1 5zM5 16v3M19 16v3M7 13h.01M17 13h.01"/>'],[/freizeit|hobby|urlaub|reise/i,'<path d="M12 3l2.5 5 5.5.8-4 3.9.9 5.5L12 15.6 7.1 18.2 8 12.7 4 8.8l5.5-.8z"/>'],[/drogerie|gesundheit|apotheke/i,'<path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z"/>']];
function scatIcon(c){const m=SCAT.find(x=>x[0].test(c));return '<svg viewBox="0 0 24 24" aria-hidden="true">'+(m?m[1]:'<circle cx="12" cy="12" r="4"/>')+'</svg>'}
function wishPlanDlg(){S.settings=S.settings||{};const mode=S.settings.saveMode||'n';const x=wishCalc(mode),o=wishCalc(mode==='a'?'n':'a');
  const W=wishOpen(),WP=wishPool(W),E0=wishEta(x.base,W,WP),E=wishEta(x.base+x.extra,W,WP);const openN=S.txs.filter(t=>t.type==='open').length;
  let h='<div class="mhead"><div><h3>Sparplan</h3><small>Aus deinen Buchungen der letzten Monate</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div>'
    +'<div class="seg" role="tablist"><button data-act="wishMode" data-v="n"'+(mode==='n'?' class="on" aria-selected="true"':'')+'>Normal</button><button data-act="wishMode" data-v="a" class="'+(mode==='a'?'on ':'')+'aggr"'+(mode==='a'?' aria-selected="true"':'')+'><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 3-6 1 2 2 3 3 3 0-3-1-5 0-8z"/></svg>Aggressiv</button></div>';
  if(W.length){const e=E[0],d=E0[0].m!=null&&e.m!=null?E0[0].m-e.m:null,p=wishPct(e),C=2*Math.PI*32;
    h+='<section class="goal"><svg viewBox="0 0 80 80" class="ring" aria-hidden="true"><circle cx="40" cy="40" r="32"/><circle cx="40" cy="40" r="32" class="rv" stroke-dasharray="'+(C*p/100).toFixed(1)+' '+C.toFixed(1)+'" transform="rotate(-90 40 40)"/><text x="40" y="45" text-anchor="middle">'+p+' %</text></svg><div><small>Nächstes Ziel</small><b>'+esc(e.w.title)+' · '+eur(+e.w.price||0)+'</b><span class="'+(e.m==null?'neg':'pos')+'">'+(e.m===0?'schon möglich':x.has?esc(etaText(e))+(d>0?' · '+d+(d===1?' Monat':' Monate')+' früher':''):'Noch zu wenig Daten')+'</span>'+(e.miss<0.5?'':'<small class="num wv">'+esc(wishHave(e))+'</small>')+'</div></section>'}
  h+='<div class="sec"><span class="sno s1">1</span><b>Dein Monat</b></div><section class="secbox">';
  if(x.has){const inc=Math.max(1,x.wb.inc||0),out=Math.max(0,x.wb.out||0),ex=Math.max(0,x.extra),rest=Math.max(0,inc-out-ex);const P=v=>Math.max(0,Math.min(100,v/inc*100)).toFixed(1);
    h+='<div class="flow" aria-hidden="true"><i class="fo" style="width:'+P(out)+'%"></i><i class="fr" style="width:'+P(rest)+'%"></i><i class="fx" style="width:'+P(ex)+'%"></i></div>'
      +'<div class="g2"><div><small>Einnahmen</small><b class="num">'+eur(Math.round(x.wb.inc||0))+'</b></div><div><small>Ausgaben</small><b class="num neg">'+eur(Math.round(out))+'</b></div><div><small>Bleibt jetzt</small><b class="num'+(x.base<0?' neg':'')+'">'+eur(Math.round(x.base))+'</b></div><div><small>Mit Sparplan</small><b class="num pos">'+eur(Math.round(x.base+x.extra))+' <em class="chip2">+'+eur(x.extra)+'</em></b></div></div>'
      +'<button class="lnk" data-act="wishRate" data-from="plan">Berechnung ansehen ›</button>'
      +'<p class="hint">'+(mode==='a'?'Aggressiv: alles Verzichtbare fällt weg. Normal brächte '+eur(o.extra)+' im Monat.':'Normal: überall etwas weniger, ohne großen Verzicht. Aggressiv brächte '+eur(o.extra)+' im Monat.')+'</p>'}
  else h+='<p class="hint">Noch zu wenig Daten. Sobald Umsätze aus drei Monaten da sind, rechnet die App den Plan aus.</p>';
  if(openN)h+='<p class="hint neg">'+zahl(openN,'Umsatz ist','Umsätze sind')+' noch nicht zugeordnet. Der Plan wird genauer, wenn du sie einsortierst.</p>';
  h+='</section><div class="sec"><span class="sno s2">2</span><b>Deine Wünsche</b><button class="small" data-act="wishAdd">+ Wunsch</button></div><section class="secbox">';
  h+=W.length?(W.length>1?'<p class="hint">Das Geld geht der Reihe nach an deine Wünsche. Zum Sortieren lange gedrückt halten und ziehen.</p>':'')+'<div class="wlist" data-sort="wishes">'+E.map((e,i)=>'<div class="wrow" data-id="'+e.w.id+'"><button class="wtop" data-act="wishEdit" data-id="'+e.w.id+'"><span class="h2row"><b>'+esc(e.w.title)+'</b><span class="num">'+eur(+e.w.price||0)+'</span></span><span class="wbar big"><i style="width:'+wishPct(e)+'%"></i></span><small>'+esc(wishFrom(e))+'</small><small class="num wv">'+esc(wishHave(e))+'</small></button><div class="wfoot"><small>So wie jetzt: '+esc(etaText(E0[i]))+'</small><small class="'+(e.m==null?'neg':'pos')+'">Mit Plan: '+esc(etaText(e))+'</small></div><div class="wact"><button class="ic sm" data-act="wishDone" data-id="'+e.w.id+'" aria-label="Als gekauft markieren">✓</button><button class="ic sm" data-act="wishEdit" data-id="'+e.w.id+'" aria-label="Wunsch bearbeiten">✎</button></div></div>').join('')+'</div>':'<p class="hint">Noch kein Wunsch eingetragen. Der Sparplan zeigt trotzdem, was möglich ist.</p>';
  const cutRows=x.rows.filter(r=>!r.fix&&!r.unknown);
  h+='</section><div class="sec"><span class="sno s3">3</span><b>Hier sparst du</b><small>'+eur(x.extra)+' im Monat</small></div><section class="secbox cuts">';
  h+=cutRows.length?cutRows.map(r=>'<div class="cut'+(r.kept?' off':'')+'"><span class="cic">'+scatIcon(r.c)+'</span><span class="ct2"><b>'+esc(r.c)+'</b><small>'+(r.kept?'Bleibt, hier sparst du nicht':eur(Math.round(r.avg))+' → '+eur(Math.max(0,Math.round(r.avg)-r.cut))+' · '+esc(r.how))+'</small></span>'+(r.kept||!r.cut?'':'<em class="chip2">−'+eur(r.cut)+'</em>')+swBtn(!r.kept,'wishKeep',r.c,' data-c="'+esc(r.c)+'"')+'</div>').join(''):'<p class="hint">Noch keine Ausgaben, bei denen sich Sparen lohnt.</p>';
  h+='</section>'+(x.rows.some(r=>r.unknown)?'<p class="hint">Kreditkarte: Die Abrechnung zeigt nicht, wofür das Geld ausgegeben wurde. Schau hinein, dort stecken oft Abos und Spontankäufe.</p>':'')
    +(x.rows.some(r=>r.fix)?'<p class="hint">Nicht angetastet: '+esc(x.rows.filter(r=>r.fix).map(r=>r.c).join(', '))+'.</p>':'')
    +'<div class="form"><button data-act="tipsSave">Einzelne Posten ansehen</button></div><p class="hint">Der Plan ist eine Rechnung aus deinen Buchungen, keine Finanzberatung. Was verzichtbar ist, entscheidest du.</p>';
  const mb=$('#modal .mbox'),st=mb?mb.scrollTop:0,keep=!$('#modal').hidden&&$('#modal .goal,#modal .sec');modal(h);if(keep){const m2=$('#modal .mbox');if(m2)m2.scrollTop=st}}
function upChooser(kind){if(kind==='auszug'){const f=$('#f-file');f.value='';f.click();return}
  modal('<h3>Beleg hinzufügen</h3><p class="hint">Foto vom Kassenbon, ein Bild aus der Galerie oder eine PDF.</p><div class="choose2"><button data-act="upCam"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg><b>Kamera</b></button><button data-act="upGal"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h6l2 2h10v10H3zM12 12v5M9.5 14.5 12 12l2.5 2.5"/></svg><b>Datei suchen</b></button></div><div class="mact"><button data-act="close">Abbrechen</button></div>')}
function remRows(){const T=todayISO(),A=remindItems(),own=(S.reminders||[]).filter(r=>!A.some(x=>x.rid===r.id)).map(r=>({date:r.date,t:r.title,rid:r.id,later:1}));
  const L=A.concat(own).sort((a,b)=>a.date.localeCompare(b.date));const MS=MON3.map(m=>m.toUpperCase());
  const row=x=>{const d=daysTo(x.date),r=x.rid?(S.reminders||[]).find(y=>y.id===x.rid):null,cls=d<0?'late':d<=7?'soon':'later';
    return '<div class="ritem '+cls+'"><span class="dblk"><b>'+x.date.slice(8,10)+'</b><span>'+MS[+x.date.slice(5,7)-1]+'</span></span><button class="rt" '+(r?'data-act="editRem" data-id="'+r.id+'"':x.act?'data-act="remGo" data-v="'+esc(x.act)+'"':'')+'><b>'+esc(x.t)+'</b><small>'+(d<0?'seit '+(-d)+(d===-1?' Tag':' Tagen'):d===0?'heute':'in '+d+(d===1?' Tag':' Tagen'))+(x.s&&!r?' · '+esc(x.s):'')+'</small>'+(r?(r.repeat==='yearly'||r.repeat==='monthly'?'<em class="rchip">↻ '+(r.repeat==='yearly'?'jährlich':'monatlich')+'</em>':''):'<em class="rchip app">von der App</em>')+'</button>'+(r?'<button class="okb" data-act="remDone" data-id="'+r.id+'" aria-label="Erledigt">✓</button>':x.done?'<button class="okb" data-act="remSys" data-v="'+esc(x.done)+'" aria-label="Erledigt">✓</button>':x.act?'<button class="okb go" data-act="remGo" data-v="'+esc(x.act)+'" aria-label="Öffnen">›</button>':'')+'</div>'};
  const G=[['late','Überfällig',L.filter(x=>daysTo(x.date)<0)],['soon','Heute und diese Woche',L.filter(x=>{const d=daysTo(x.date);return d>=0&&d<=7})],['later','Später',L.filter(x=>daysTo(x.date)>7)]];
  return G.filter(g=>g[2].length).map(g=>'<div class="rgh '+g[0]+'"><i></i>'+g[1]+'</div>'+g[2].map(row).join('')).join('')||'<div class="empty">Keine Termine. Mit + legst du eigene an, zum Beispiel Versicherungen oder Komunalna naknada.</div>'}
function remDlg(id,pre){const r=id?(S.reminders||[]).find(x=>x.id===id):Object.assign({title:'',date:todayISO(),repeat:'none',lead:7,time:'09:00',alert:'loud'},pre||{});if(!r)return;
  modal('<h3>'+(id?'Erinnerung bearbeiten':'Neue Erinnerung')+'</h3><label>Woran?<input id="f-rt" value="'+esc(r.title)+'" placeholder="z. B. Gebäudeversicherung zahlen"></label><div class="grid2"><label>Fällig am<input id="f-rdt" type="date" value="'+esc(r.date)+'"></label><label>Wiederholen<select id="f-rrep"><option value="none"'+sel(r.repeat==='none')+'>Einmalig</option><option value="monthly"'+sel(r.repeat==='monthly')+'>Monatlich</option><option value="yearly"'+sel(r.repeat==='yearly')+'>Jährlich</option></select></label><label>Uhrzeit<input id="f-rtime" type="time" value="'+esc(r.time||'09:00')+'"></label><label>In „Demnächst“ ab (Tage vorher)<input id="f-rlead" type="number" min="0" max="365" value="'+(r.lead!=null?r.lead:7)+'"></label></div>'+remAlertField(r)+(S.props.length?'<label>Gehört zu<select id="f-rprop"><option value="">–</option>'+S.props.map(x=>'<option value="'+x.id+'"'+sel(x.id===r.propertyId)+'>'+esc(x.name)+'</option>').join('')+'</select></label>':'')+'<div class="mact">'+(id?'<button class="danger" data-act="delRem" data-id="'+id+'">Löschen</button>':'')+'<button data-act="close">Abbrechen</button><button class="primary" data-act="saveRem" data-id="'+(id||'')+'">Speichern</button></div>')}
function acctPage(){const LI=loggedIn(),st=S.settings||{},nm=st.owner||(LI?acct.email:''),ini=(nm||'DJ').split(/[\s@.]+/).filter(Boolean).slice(0,2).map(s=>s[0].toUpperCase()).join('')||'DJ';
  const row=(ic,c,t,s,right,act)=>'<div class="srow"'+(act?' data-act="'+act+'" role="button" tabindex="0"':'')+'>'+mic(ic,c)+'<span class="stx"><b>'+t+'</b>'+(s?'<small>'+s+'</small>':'')+'</span>'+right+'</div>';
  let h='<section class="prof">'+(LI?'<span class="pav">'+esc(ini)+'</span><span class="ptx"><b>'+esc(nm)+'</b><small>'+esc(acct.email)+'</small><small id="syncst">'+esc(tr(syncText()))+'</small><em class="pos">🔒 Ende-zu-Ende verschlüsselt</em></span>':SRV?'<span class="pav">DJ</span><span class="ptx"><b>Nur auf diesem Gerät</b><small>Mit einem Konto sind deine Daten auf allen Geräten gleich und verschlüsselt gespeichert.</small><button class="primary" data-act="authOpen">Anmelden oder Konto erstellen</button></span>':'<span class="pav">DJ</span><span class="ptx"><b>Nur auf diesem Gerät</b></span>')+'</section>'
    +(LI?'<div class="form"><button data-act="syncNow">Jetzt synchronisieren</button></div>':'');
  h+='<div class="sgh">Sicherheit</div><section class="sbox">'+row('lock','c4','Fingerabdruck-Sperre','Beim Öffnen und nach 1 Minute im Hintergrund',swBtn(!!st.lock,'toggleLock','Fingerabdruck-Sperre'))
    +row('eye','c4','Beträge beim Start verbergen','Für unterwegs, antippen des Auges zeigt sie',swBtn(!!st.hideStart,'toggleHideStart','Beträge beim Start verbergen'))
    +(LI?row('bell','c4','Mitteilungen','Neue Rechnungen melden, auch wenn die App zu ist',swBtn(pushState(),pushState()?'pushOff':'pushOn','Mitteilungen')):'')+'</section>';
  h+='<div class="sgh">Bereiche der App</div><section class="sbox">'+row('immo','c3','Immobilien','Mieten, Mieter, Zähler, Modernisierung',swBtn(immoOn(),'toggleImmo','Immobilien'))
    +row('firma','c3','Firma','Firmenkonto, Ein- und Ausgangsrechnungen',swBtn(firmaOn(),'toggleFirma','Firma'))
    +row('pct','c3','Kredite','Restschuld, Zins und Tilgung, unter Konten',swBtn(creditOn(),'toggleCredit','Kredite'))
    +row('coin','c3','Krypto','Krypto-Stände unter Konten und im Vermögen',swBtn(cryptoOn(),'toggleCrypto','Krypto'))
    +row('globe','c3','Sprache','Language · Jezik','<select id="f-lang" aria-label="Sprache">'+[['auto','Automatisch'],['de','Deutsch'],['en','English'],['hr','Hrvatski']].map(([v,t])=>'<option value="'+v+'"'+sel((st.lang||'auto')===v)+'>'+t+'</option>').join('')+'</select>')
    +row('user','c3','Name im Jahresbericht',esc(st.owner||'Noch nicht eingetragen'),'<span class="chev">›</span>','ownerDlg')+'</section>';
  h+='<div class="sgh">Backup</div><section class="sbox">'+row('cloud','c2','Letztes Backup',st.lastBackup?dfmt(st.lastBackup)+' · '+(daysTo(st.lastBackup)===0?'heute':'vor '+(-daysTo(st.lastBackup))+(daysTo(st.lastBackup)===-1?' Tag':' Tagen')):(LI?'Deine Daten werden verschlüsselt synchronisiert. Ein Backup schadet trotzdem nicht.':'Noch keins. Die Daten liegen nur auf diesem Gerät.'),'')
    +'<div class="form sbtn"><button data-act="copyBackup">↓ Speichern</button><button data-act="restoreDlg">↑ Einspielen</button></div>'+row('add','c1','Aus Datei ergänzen','Fehlende Daten aus einer Datei dazunehmen, z. B. aus Excel','<span class="chev">›</span>','mergeDlg')+row('dup','c1','Doppelte suchen','Doppelte Einträge finden und löschen','<span class="chev">›</span>','dupDlg')+(mailOn()?row('cloud','c1','Gmail-Skript neu erstellen','Nur nötig, wenn das Skript bei Google verloren ging','<span class="chev">›</span>','mailReset'):'')+'</section>';
  if(LI)h+='<button class="logout" data-act="logout">Abmelden</button>';
  return h}
function remPage(){return '<div class="h2row remtop"><span class="hint">Eigene Termine und was die App selbst erkennt.</span><button class="primary plus" data-act="addRem" aria-label="Neue Erinnerung">+</button></div>'+remPushBox()+remRows()
  +trashHtml()+'<div class="srow solo"><span class="stx"><b>Auf der Übersicht zeigen</b></span>'+swBtn(!(S.settings&&S.settings.remind===false),'toggleRemind','Auf der Übersicht zeigen')+'</div>'}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;
  if(a==='upAuszug')upChooser('auszug');else if(a==='upBeleg')upChooser('beleg');
  else if(a==='upCam'){closeModal();const f=$('#f-receipt');f.value='';f.accept='image/*';f.setAttribute('capture','environment');f.click()}
  else if(a==='upGal'){closeModal();const f=$('#f-receipt');f.value='';f.accept='image/*,application/pdf,.pdf';f.removeAttribute('capture');f.click()}
  else if(a==='editRem')remDlg(b.dataset.id);
  else if(a==='toggleHideStart'){S.settings=S.settings||{};S.settings.hideStart=!S.settings.hideStart;save();render()}
  else if(a==='ownerDlg')modal('<h3>Name im Jahresbericht</h3><label>Vor- und Nachname<input id="f-owner" value="'+esc((S.settings&&S.settings.owner)||'')+'"></label><div class="mact"><button data-act="close">Abbrechen</button><button class="primary" data-act="saveOwner">Speichern</button></div>');
});
I18N.push(['Rechnungen','Invoices','Računi'],['Einrichten','Set up','Postavljanje'],['Gmail verbinden','Connect Gmail','Poveži Gmail'],['Mitteilungen erlauben','Allow notifications','Dopusti obavijesti'],['Erlauben','Allow','Dopusti'],['Starten','Start','Pokreni'],['Jetzt prüfen','Check now','Provjeri sada'],['Skript neu erstellen','Create new script','Izradi novu skriptu'],['Mitteilung testen','Test notification','Testiraj obavijest'],['Barcode speichern','Save barcode','Spremi barkod'],['Rechnung ansehen','View invoice','Pogledaj račun'],['Erledigt','Done','Riješeno'],['Schon bezahlt','Already paid','Već plaćeno'],['Keine Rechnung','Not an invoice','Nije račun'],['Skript kopieren','Copy script','Kopiraj skriptu'],['Kontoauszug','Bank statement','Izvadak'],['Beleg','Receipt','Račun'],['Kamera','Camera','Kamera'],['Datei suchen','Find file','Traži datoteku'],['Beleg hinzufügen','Add receipt','Dodaj račun'],['Dein Monat','Your month','Tvoj mjesec'],['Deine Wünsche','Your wishes','Tvoje želje'],['Hier sparst du','Where you save','Ovdje štediš'],['Nächstes Ziel','Next goal','Sljedeći cilj'],['Einnahmen','Income','Prihodi'],['Ausgaben','Expenses','Troškovi'],['Bleibt jetzt','Left now','Ostaje sada'],['Mit Sparplan','With savings plan','S planom štednje'],['Überfällig','Overdue','Dospjelo'],['Heute und diese Woche','Today and this week','Danas i ovaj tjedan'],['Später','Later','Kasnije'],['von der App','from the app','iz aplikacije'],['jährlich','yearly','godišnje'],['monatlich','monthly','mjesečno'],['Auf der Übersicht zeigen','Show on overview','Prikaži na pregledu'],['Sicherheit','Security','Sigurnost'],['Bereiche der App','App sections','Dijelovi aplikacije'],['Fingerabdruck-Sperre','Fingerprint lock','Zaključavanje otiskom'],['Beträge beim Start verbergen','Hide amounts on start','Sakrij iznose pri pokretanju'],['Mitteilungen','Notifications','Obavijesti'],['Immobilien','Properties','Nekretnine'],['Kredite','Loans','Krediti'],['Sprache','Language','Jezik'],['Name im Jahresbericht','Name in annual report','Ime u godišnjem izvještaju'],['Letztes Backup','Last backup','Zadnja sigurnosna kopija'],['Abmelden','Sign out','Odjava'],['Nur auf diesem Gerät','Only on this device','Samo na ovom uređaju'],['Jetzt synchronisieren','Sync now','Sinkroniziraj sada'],['Gmail verbinden','Connect Gmail','Poveži Gmail']);
/* ---------- Ausgangsrechnungen → Excel (Power Query) ---------- */
var INV_KEY=/(?:^|[^A-Za-z])(?:RN|RE|RG|Rg|Re|Rech(?:nung)?(?:s?(?:nummer|nr))?|Re\.?\s?-?\s?Nr|Račun|Racun|Rn)\.?\s*(?:Nr\.?|br\.?)?\s*[:#.-]?\s*((?:\d{3,7}(?:\s*(?:,|;|\/|&|\+|und|i|u\.)\s*)?)+)/gi;
var invList=null,invBusy=false;
function invNumbers(text){const out=new Set();const t=String(text||'').replace(/\b\d{1,2}\.\d{1,2}\.\d{2,4}\b/g,' ').replace(/\b(19|20)\d\d-\d{1,2}(-\d{1,2})?\b/g,' ');let m;INV_KEY.lastIndex=0;
  while((m=INV_KEY.exec(t)))for(const n of m[1].match(/\d{3,7}/g)||[])out.add(String(+n));return [...out]}
function invOn(){return !!(S.inv&&S.inv.on)}
function invFound(){const o={};S.txs.filter(t=>t.amount>0&&t.type!=='ignore').forEach(t=>{const L=invNumbers((t.purpose||'')+' '+(t.name||''));L.forEach(nr=>{if(!o[nr]||o[nr].date>t.date)o[nr]={nr,date:t.date,amount:L.length===1?t.amount:0}})});return o}
async function invSync(force){if(invBusy||!loggedIn()||!invOn())return;invBusy=true;
  try{const F=invFound(),sent=new Set(S.inv.sent||[]);const items=Object.values(F).filter(x=>force||!sent.has(x.nr+'|'+x.date));
    if(items.length){await bkApi('/inv/add',{method:'POST',body:JSON.stringify({items})});S.inv.sent=[...new Set([...(S.inv.sent||[]),...items.map(x=>x.nr+'|'+x.date)])].slice(-2000);save()}
    const j=await bkApi('/inv/list');invList=j.items||[];if(!j.active){S.inv.on=false;save()}}
  catch(e){}finally{invBusy=false}}
function invMcode(u){return 'let\n    Quelle = Csv.Document(Web.Contents("'+u+'"), [Delimiter=";", Encoding=65001, QuoteStyle=QuoteStyle.Csv]),\n    Kopf = Table.PromoteHeaders(Quelle, [PromoteAllScalars=true]),\n    Typen = Table.TransformColumnTypes(Kopf, {{"Nr", Int64.Type}, {"Datum", type date}, {"Betrag", type number}}, "en-US")\nin\n    Typen'}
function invSection(){if(!loggedIn())return '';
  if(!invOn())return '<h3 class="gt lh">Ausgangsrechnungen · Excel</h3><section class="group"><p class="hint">Die App erkennt in Zahlungseingängen Rechnungsnummern wie „RN 1302". Deine Excel-Rechnungsliste holt sich die bezahlten Nummern beim Öffnen selbst und hakt sie ab. Gespeichert werden nur Nummer, Zahldatum und Betrag.</p><button class="primary" data-act="invSetup">Einrichten</button></section>';
  const L=invList||[];
  return '<h3 class="gt lh">Ausgangsrechnungen · Excel</h3><section class="group"><p class="hint">'+(invList?L.length+' bezahlte Rechnungen erkannt. Excel holt die Liste beim Öffnen.':'Wird geladen …')+'</p>'
    +(L.length?'<div class="elist kvs">'+L.slice(0,12).map(x=>'<div class="erow"><span><b>RN '+esc(x.nr)+'</b><small>bezahlt am '+dfmt(x.date)+(x.src==='bank'?' · vom Bankabruf':'')+'</small></span><span class="num pos">'+(x.amount?eur(x.amount):'')+'</span></div>').join('')+'</div>':'')
    +'<div class="form"><button data-act="invSyncNow">Jetzt abgleichen</button><button data-act="invSetup">Neuen Excel-Link</button><button data-act="invOff">Ausschalten</button></div></section>'}
async function invSetup(){let j;try{j=await bkApi('/inv/setup',{method:'POST'})}catch(e){toast('Der Server ist nicht erreichbar. Ist der neue Worker eingespielt?');return}
  S.inv=Object.assign(S.inv||{},{on:true,sent:[],url:j.url});save();invSync(true).then(render);const m=invMcode(j.url);
  modal('<div class="mhead"><div><h3>Excel verbinden</h3><small>Einmalig in deiner Rechnungsliste</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div>'
    +'<ol class="howto"><li>In Excel: <b>Daten → Daten abrufen → Aus anderen Quellen → Leere Abfrage</b>.</li><li>In Power Query: <b>Start → Erweiterter Editor</b>, alles ersetzen durch den Code unten, <b>Fertig</b>. Die Abfrage <b>Zahlungen</b> nennen.</li><li>Fragt Excel nach dem Zugriff: <b>Anonym → Verbinden</b>.</li><li><b>Schließen &amp; laden</b>. Es entsteht ein Blatt mit der Tabelle <b>Zahlungen</b> (Nr, Datum, Betrag).</li><li>Rechtsklick auf die Tabelle → <b>Tabelle → Eigenschaften externer Daten</b> → Häkchen bei <b>Daten beim Öffnen der Datei aktualisieren</b> (und gern <b>alle 60 Minuten</b>).</li><li>Im Blatt 2026 eine Spalte <b>Bezahlt am</b> anlegen, in der ersten Rechnungszeile (bei 1268): <code>=WENNFEHLER(XVERWEIS(--A5;Zahlungen[Nr];Zahlungen[Datum]);"")</code> und nach unten ziehen. A5 an deine Zeile anpassen.</li><li>Für die Spalte Bezahlt: <code>=E5&lt;&gt;""</code>, oder wenn du bar Bezahltes weiter von Hand abhaken willst, eine Spalte „Hand" dazu und <code>=ODER(E5&lt;&gt;"";F5&lt;&gt;"")</code>.</li></ol>'
    +'<textarea id="f-mcode" class="code" readonly rows="7">'+esc(m)+'</textarea><div class="mact"><button data-act="close">Schließen</button><button class="primary" data-act="copyMcode">Code kopieren</button></div>'
    +'<p class="hint">Der Link enthält einen geheimen Schlüssel nur für diese Liste. „Neuen Excel-Link" macht den alten ungültig; dann den Code in Excel einmal austauschen.</p>')}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;
  if(a==='invSetup')invSetup();
  else if(a==='invSyncNow')invSync(true).then(()=>{render();toast('Abgeglichen.')});
  else if(a==='invOff')ask('Excel-Liste ausschalten? Die gespeicherte Liste beim Server wird gelöscht, Excel bekommt keine neuen Haken mehr.','Ausschalten',async()=>{try{await bkApi('/inv/setup',{method:'DELETE'})}catch(x){}S.inv={on:false};invList=[];save();render()});
  else if(a==='copyMcode'){const t=$('#f-mcode');(navigator.clipboard?navigator.clipboard.writeText(t.value):Promise.reject()).then(()=>toast('Code kopiert.')).catch(()=>{t.select();document.execCommand('copy');toast('Code kopiert.')})}
});
I18N.push(['Ausgangsrechnungen · Excel','Outgoing invoices · Excel','Izlazni računi · Excel'],['Jetzt abgleichen','Sync now','Uskladi sada'],['Neuen Excel-Link','New Excel link','Nova Excel poveznica'],['Ausschalten','Turn off','Isključi'],['Excel verbinden','Connect Excel','Poveži Excel'],['Code kopieren','Copy code','Kopiraj kod']);

/* ---------- Objekt-Akte: Verträge, Kautionen, Nebenkosten, Reparaturen, Geräte, Zähler ---------- */
function addDate(d,n){const ym=addMonth(d.slice(0,7),n),last=new Date(+ym.slice(0,4),+ym.slice(5,7),0).getDate();return ym+'-'+pad(Math.min(+d.slice(8,10),last))}
function curEnd(u){if(u&&u.end)return u.end+'-'+pad(new Date(+u.end.slice(0,4),+u.end.slice(5,7),0).getDate());const c=u&&u.contractEnd;if(!c)return '';const r=+u.renew||0,T=todayISO();if(!r||c>=T)return c;let e=c;for(let k=1;k<600;k++){e=addDate(c,r*k);if(e>=T)break}return e}
function noticeBy(u){if(u.end)return '';const e=curEnd(u);return e&&+u.noticeMonths?addDate(e,-u.noticeMonths):''}
function contractState(u){if(u.end)return u.end<monthOf(todayISO())?{t:'frei',c:'pending'}:u.cancel?{t:'gekündigt',c:'over'}:{t:'endet',c:'partial'};if(!u.contractEnd)return {t:'kein Datum',c:'pending'};const k=noticeBy(u);if(!k)return {t:'ok',c:'paid'};const d=daysTo(k);
  if(d<0)return +u.renew?{t:'verlängert sich',c:'over'}:{t:'Frist vorbei',c:'over'};if(d<=30)return {t:'jetzt kündigen',c:'late'};if(d<=90)return {t:'Entscheidung fällig',c:'partial'};return {t:'ok',c:'paid'}}
const nkey=s=>nrm(s).replace(/[^a-z0-9]/g,'');
const repOf=pid=>(S.repairs||[]).filter(r=>r.propertyId===pid);
function akteP(){return propOf(ui.akteProp)||S.props[0]}
/* Baujahr, Kauf, Fläche und Kosten auf einen Blick; antippen = bearbeiten */
function propInfo(p){const B=(p.buy||[]).filter(b=>+b.price),tot=B.reduce((s,b)=>s+(+b.price||0),0),qU=Math.round(pSqm(p)*100)/100,q=+p.sqm||qU,k0=B.find(b=>/kauf|kupnj|kupov|purchase/i.test(b.what||'Kauf')&&b.year);
  const row=(l,v,sm)=>'<span class="kv"><span>'+l+(sm?'<small>'+sm+'</small>':'')+'</span>'+(v?'<b class="num">'+v+'</b>':'<i class="pmiss">eintragen</i>')+'</span>';
  return '<button class="pinfo" data-act="editProp" data-id="'+p.id+'"><span class="pih"><b>Objekt-Infos</b><span class="lnk">Bearbeiten ›</span></span>'
    +row('Baujahr',esc(p.built||''))+row('Kaufdatum',p.buyDate?dfmt(p.buyDate):k0?esc(k0.year):'')
    +row('Fläche',q?String(q).replace('.',',')+' m²':'',!+p.sqm&&qU?'Summe der Einheiten':'')
    +(B.length?B.map(b=>row(esc(b.what||tr('Kauf'))+(b.year?' '+esc(b.year):''),eur(+b.price))).join(''):row('Kaufpreis oder Baukosten',''))
    +(B.length>1?row('Kosten gesamt',eur(tot)):'')+(tot&&q?row('Kosten pro m²',eur(Math.round(tot/q))):'')
    +(+p.value?row('Heutiger Wert',eur(+p.value)):'')+'</button>'}
function vAkte(){
  if(!S.props.length)return '<div class="empty">Lege zuerst unter „Miete“ ein Objekt an.</div>';
  const p=akteP(),U=S.units.filter(u=>u.propertyId===p.id),cy=+todayISO().slice(0,4);
  const chips=S.props.length>1?'<div class="pchips" role="tablist">'+S.props.map(x=>'<button role="tab" data-act="akteProp" data-id="'+x.id+'"'+(x.id===p.id?' class="on" aria-selected="true"':'')+'>'+esc(x.name)+'</button>').join('')+'</div>':'';
  /* Verträge & Kautionen */
  const depSum=U.reduce((s,u)=>s+(+u.deposit||0),0);
  const con=U.length?U.map(u=>{const st=contractState(u),ce=curEnd(u),k=noticeBy(u),dc=(S.docs||[]).filter(d=>d.unitId===u.id).sort((x,y)=>(y.date||'').localeCompare(x.date||'')),cd=dc.find(d=>/vertrag|ugovor|najam|contract|lease/i.test(d.title+' '+d.name))||null;
    return '<div class="akc'+(u.end?' cut':'')+'"><button class="akcb" data-act="unit" data-id="'+u.id+'"><span class="akh"><b>'+esc(u.name)+'</b><span class="pill '+st.c+'">'+st.t+'</span></span>'
      +'<small>'+esc(u.tenant||'Kein Mieter')+(u.rent?' · '+eur(uDue(u))+' / Monat':'')+'</small>'+rentSoon(u)
      +'<span class="akg"><span><i>Kaution</i><b class="num">'+(u.deposit?eur(+u.deposit):'–')+'</b>'+(u.depNote?'<em>'+esc(u.depNote)+'</em>':'')+'</span>'
      +'<span><i>'+(u.end?'Auszug':'Vertrag bis')+'</i><b>'+(ce?dfmt(ce):'–')+'</b>'+(u.end&&u.cancel?'<em>gekündigt von '+(u.cancel.by==='ich'?'dir':u.cancel.by==='beide'?'beiden':'Mieter')+(u.cancel.date?' am '+dfmt(u.cancel.date):'')+'</em>':ce&&+u.renew?'<em>danach + '+zahl(+u.renew,'Monat','Monate')+'</em>':'')+'</span>'
      +'<span><i>Kündigen bis</i><b>'+(k?dfmt(k):'–')+'</b>'+(+u.noticeMonths?'<em>Frist '+zahl(+u.noticeMonths,'Monat','Monate')+'</em>':'')+'</span>'
      +'<span><i>Beglaubigt</i><b>'+(u.notar==='ja'?'Ja':u.notar==='nein'?'Nein':'offen')+'</b></span></span>'+'</button><span class="akbtns">'+((()=>{const d=dc.find(isCtrDoc)||cd;return d?'<button class="small" data-act="docOpen" data-id="'+d.id+'">Vertrag öffnen</button>':''})())+(u.tenant||u.end?'<button class="small" data-act="cancelDlg" data-id="'+u.id+'">'+(u.end?'Kündigung ändern':'Gekündigt')+'</button>':'')+'</span></div>'}).join('')
    :'<div class="empty sm">Noch keine Einheit in diesem Objekt.</div>';
  /* Fixe Nebenkosten */
  const F=(S.fixcosts||[]).filter(f=>f.propertyId===p.id),fy=fxYear(p.id);
  const fix='<div class="elist akbox">'+(F.length?F.map(f=>'<button class="erow ebtn" data-act="fixEdit" data-id="'+f.id+'"><span><b>'+esc(f.title)+'</b><small>'+eur(f.amount)+' '+(f.perYear===12?'monatlich':f.perYear===1?'jährlich':f.perYear+'× im Jahr')+fxLbl(f)+' · '+(f.unitId&&unitOf(f.unitId)?'nur '+esc(unitOf(f.unitId).name):'auf alle vermieteten verteilt')+'</small></span><span class="num">'+eur(Math.round(f.amount*f.perYear))+'<small class="pyr"> im Jahr</small> ›</span></button>').join(''):fxVirt(p.id,'9999-12').length?'':'<div class="empty sm">Noch keine fixen Nebenkosten.</div>')+whoFixRows(p.id)+'<div class="form pad"><button data-act="addFix" data-id="'+p.id+'">+ Fixkosten</button></div></div>';
  /* Reparaturen */
  const R=repOf(p.id),ys=[...new Set(R.map(r=>+r.date.slice(0,4)).concat(cy))].sort((a,b)=>b-a),y=ys.includes(+ui.akteYear)?+ui.akteYear:cy;
  const RY=R.filter(r=>+r.date.slice(0,4)===y),tot=RY.reduce((s,r)=>s+(+r.amount||0),0),ins=RY.reduce((s,r)=>s+(+r.ins||0),0);
  const ychips='<div class="pchips sm">'+ys.map(v=>{const s=R.filter(r=>+r.date.slice(0,4)===v).reduce((a,r)=>a+(+r.amount||0),0);return '<button data-act="akteYear" data-v="'+v+'"'+(v===y?' class="on"':'')+'>'+v+(s?' <i class="num">'+eur(s)+'</i>':'')+'</button>'}).join('')+'</div>';
  const places=U.map(u=>({id:u.id,n:u.name})).concat([{id:'',n:'Haus allgemein'}]);
  const rep=places.map(pl=>{const l=RY.filter(r=>pl.id?r.unitId===pl.id:!U.some(u=>u.id===r.unitId)).sort((a,b)=>a.date.localeCompare(b.date));if(!l.length)return '';
    return '<div class="akrep"><div class="akrh"><b>'+esc(pl.n)+'</b><span class="num">'+eur(l.reduce((s,r)=>s+(+r.amount||0),0))+'</span></div>'+l.map(r=>'<button class="akrr" data-act="repEdit" data-id="'+r.id+'"><span class="akm">'+MONTHS[+r.date.slice(5,7)-1].slice(0,3)+'</span><span class="akt">'+esc(r.title)+(+r.ins||r.insPaid?' <i class="chip2">Osiguranje '+(+r.ins?eur(+r.ins):'✓')+'</i>':'')+'</span><span class="num">'+eur(+r.amount||0)+'</span></button>').join('')+'</div>'}).join('');
  const repBox=(rep||'<div class="empty sm">Keine Reparaturen in '+y+'.</div>')+(RY.length?'<div class="kvs aksum"><div class="kv"><span>Gesamt '+y+'</span><b class="num">'+eur(tot)+'</b></div>'+(ins?'<div class="kv"><span>Versicherung hat gezahlt</span><b class="num pos">'+eur(ins)+'</b></div><div class="kv"><span>Bleibt bei dir</span><b class="num">'+eur(tot-ins)+'</b></div>':'')+'</div>':'');
  /* Geräte */
  const dev=U.map(u=>{const L=(S.devices||[]).filter(d=>d.unitId===u.id);return '<details class="obj"><summary><span class="it"><strong>'+esc(u.name)+'</strong><small>'+(L.length?L.length+(L.length===1?' Eintrag':' Einträge'):'Noch keine Geräte')+'</small></span><span class="chev">›</span></summary><div class="elist">'+L.map(d=>'<button class="erow ebtn" data-act="devEdit" data-id="'+d.id+'"><span><b>'+esc(d.name)+'</b></span><span class="num">'+esc(d.year)+' ›</span></button>').join('')+'</div><div class="form pad"><button data-act="addDev" data-id="'+u.id+'">+ Gerät</button></div></details>'}).join('')||'<div class="empty sm">Noch keine Einheit in diesem Objekt.</div>';
  /* Zähler */
  const M=(S.meterDevs||[]).filter(m=>m.propertyId===p.id).sort((a,b)=>a.kind.localeCompare(b.kind)||(a.place||'').localeCompare(b.place||'','de',{numeric:true}));
  const met=M.length?'<div class="list">'+M.map(m=>'<button class="item plan" data-act="meter" data-id="'+m.id+'"><span class="picon mk-'+(MKIND[m.kind]||'')+'" aria-hidden="true"><svg viewBox="0 0 24 24">'+(MICON[m.kind]||MICON.Wasser)+'</svg></span><span class="it"><strong>'+esc(m.kind)+' · '+esc(m.place||'')+'</strong><small>'+[m.number?'Nr. '+esc(m.number):'',m.omm?'OMM '+esc(m.omm):'',m.account?'Vertragskonto '+esc(m.account):'',m.code?'Šifra '+esc(m.code):''].filter(Boolean).join(' · ')+((m.number||m.omm)?'':'Zählernummer fehlt')+'</small></span><span class="chev">›</span></button>').join('')+'</div>':'<div class="empty sm">Noch keine Zähler für dieses Objekt.</div>';
  const sec=(n,c,t,sub,body,btn)=>'<section class="aksec '+c+'"><div class="akt1"><span class="sno">'+n+'</span><span class="it"><strong>'+t+'</strong>'+(sub?'<small>'+sub+'</small>':'')+'</span>'+(btn||'')+'</div>'+body+'</section>';
  return '<div class="h2row"><h3>Objekt-Akte</h3><span class="btns"><button class="small" data-act="editProp" data-id="'+p.id+'">Objekt bearbeiten</button><button class="small" data-act="addProp">+ Objekt</button><button class="small" data-act="remAkte" data-id="'+p.id+'">+ Erinnerung</button></span></div>'+chips+propInfo(p)
    +sec(1,'k1','Verträge & Kautionen',U.length?'Kautionen zusammen '+eur(depSum):'','<button class="akup" data-act="akteUp">'+ICON.up+'<span><b>Vertrag hochladen</b><small>PDF oder Foto · die App erkennt die Einheit</small></span></button><div class="aklist">'+con+'</div>')
    +sec(2,'k2','Fixe Nebenkosten',(F.length||akteTaxY(p))?eur(Math.round(fy+akteTaxY(p)))+' im Jahr inkl. Steuer · '+eur(Math.round((fy+akteTaxY(p))/12))+' im Monat':'',akteTaxRow(p)+fix)
    +sec(3,'k3','Reparaturen',R.length?'pro Einheit und Jahr':'',ychips+repBox,'<button class="small" data-act="repAdd">+ Reparatur</button>')
    +sec(4,'k4','Gekaufte Geräte','',dev)
    +sec(5,'k3','WLAN',(p.wifi||[]).length?'':'Netzname und Passwort fürs ganze Objekt',wifiHtml(p),'<button class="small" data-act="wifiAdd">+ WLAN</button>')
    +sec(6,'k5','Brutto → Netto','Miete nach Nebenkosten, Steuer und Rücklage',nettoHtml([p.id],true));
}
function repDlg(id,pre){const p=akteP(),r=id?(S.repairs||[]).find(x=>x.id===id):Object.assign({propertyId:p.id,unitId:'',date:monthOf(todayISO()),title:'',amount:'',ins:''},pre||{});if(!r)return;const iy=r.insPaid===true||+r.ins>0;
  const n=v=>v===''||v==null||v===0?'':String(v).replace('.',','),U=S.units.filter(u=>u.propertyId===r.propertyId);
  modal('<h3>'+(id?'Reparatur bearbeiten':'Neue Reparatur')+'</h3><label>Was wurde gemacht?<input id="f-rpt" value="'+esc(r.title)+'" placeholder="z. B. Neuer Boiler"></label><div class="grid2"><label>Einheit<select id="f-rpu"><option value="">Haus allgemein</option>'+U.map(u=>'<option value="'+u.id+'"'+sel(u.id===r.unitId)+'>'+esc(u.name)+'</option>').join('')+'</select></label><label>Monat<input id="f-rpd" type="month" value="'+esc(r.date)+'"></label><label>Kosten (€)<input id="f-rpa" inputmode="decimal" value="'+n(r.amount)+'"></label><label>Versicherung (Osiguranje) hat gezahlt?<select id="f-rpy"><option value="nein">Nein</option><option value="ja"'+sel(iy)+'>Ja</option></select></label><label id="f-rpil"'+(iy?'':' hidden')+'>Wie viel hat sie gezahlt (€)<input id="f-rpi" inputmode="decimal" value="'+n(r.ins)+'" placeholder="leer = alles"></label></div><div class="mact">'+(id?'<button class="danger" data-act="repDel" data-id="'+id+'">Löschen</button>':'')+'<button data-act="close">Abbrechen</button><button class="primary" data-act="repSave" data-id="'+(id||'')+'" data-p="'+r.propertyId+'"'+(pre&&pre.back?' data-u="1"':'')+'>Speichern</button></div>')}

/* ---------- Daten ergänzen (Datei, z. B. aus Excel) ---------- */
var mrg=null;
function mergeDlg(){modal('<h3>Daten ergänzen</h3><p class="hint">Ergänzt Daten aus einer Datei, zum Beispiel aus deiner Excel-Tabelle. Was schon in der App steht, bleibt unverändert. Du siehst vorher, was neu dazukommt.</p><input type="file" id="f-mgfile" accept=".json,application/json,text/plain"><div class="mact"><button data-act="close">Abbrechen</button><button class="primary" data-act="mergeLoad">Weiter</button></div>')}
function mergeGuess(){const d=mrg.d,mp=mrg.map={props:{},units:{},accs:{}};
  (d.accounts||[]).forEach(ia=>{let re=null;try{re=new RegExp(ia.match||nkey(ia.name),'i')}catch(e){}const C=S.accounts.filter(x=>re&&re.test(nrm(x.name+' '+(x.iban||''))));const used=new Set(Object.values(mp.accs));const hit=C.filter(x=>!used.has(x.id)).sort((x,y)=>(y.history||[]).length-(x.history||[]).length)[0];mp.accs[ia.key]=hit?hit.id:'new'});
  (d.props||[]).forEach(ip=>{let re=null;try{re=new RegExp(ip.match||nkey(ip.name),'i')}catch(e){}const hit=S.props.find(p=>re&&re.test(nrm(p.name+' '+(p.address||''))));mp.props[ip.key]=hit?hit.id:'new'});
  (d.units||[]).forEach(iu=>{const pid=mp.props[iu.prop];if(!pid||pid==='new'){mp.units[iu.key]='new';return}const C=S.units.filter(u=>u.propertyId===pid),taken=new Set(Object.values(mp.units));let re=null;try{re=new RegExp(iu.match||nkey(iu.name),'i')}catch(e){}
    let hit=C.find(u=>!taken.has(u.id)&&re&&re.test(nrm(u.name)));
    if(!hit&&iu.tenant){const t=C.filter(u=>!taken.has(u.id)&&u.tenant&&nkey(u.tenant).includes(nkey(iu.tenant).slice(0,5)));if(t.length===1)hit=t[0]}
    if(!hit&&C.length===1&&(d.units||[]).filter(x=>x.prop===iu.prop).length===1)hit=C[0];
    mp.units[iu.key]=hit?hit.id:'new'})}
const UF=['tenant','rent','deposit','depNote','contractEnd','noticeMonths','renew','notar','puffer'];
function mergePlan(){const d=mrg.d,mp=mrg.map,G=[];const pid=k=>mp.props[k],uidOf=k=>mp.units[k],isNew=v=>!v||v==='new';
  const g=(k,label,neu,old,note)=>G.push({k,label,neu,old,note:note||''});
  const np=(d.props||[]).filter(p=>isNew(pid(p.key))),nu=(d.units||[]).filter(u=>isNew(uidOf(u.key)));
  g('struct','Objekte & Einheiten',np.concat(nu),(d.props||[]).length+(d.units||[]).length-np.length-nu.length);
  const fill=[];let kept=0;(d.units||[]).forEach(iu=>{if(isNew(uidOf(iu.key)))return;const u=unitOf(uidOf(iu.key));const f=UF.filter(k=>k!=='puffer'&&iu[k]!=null&&iu[k]!==''&&(u[k]==null||u[k]===''||u[k]===0));if(f.length)fill.push({iu,u,f});else kept++});
  g('contracts','Verträge & Kautionen',fill.concat(nu.filter(x=>x.contractEnd||x.deposit||x.tenant)),kept);
  const fx=(d.fixcosts||[]).filter(f=>isNew(pid(f.prop))||!(S.fixcosts||[]).some(x=>x.propertyId===pid(f.prop)&&FIX_KEY(x.title)===FIX_KEY(f.title)));g('fix','Fixe Nebenkosten',fx.filter(x=>!ikGone('fix',x)),(d.fixcosts||[]).length-fx.length);
  const rp=(d.repairs||[]).filter(r=>isNew(pid(r.prop))||(r.unit&&isNew(uidOf(r.unit)))||!(S.repairs||[]).some(x=>x.propertyId===pid(r.prop)&&(x.unitId||'')===(r.unit?uidOf(r.unit):'')&&x.date===r.date&&nkey(x.title)===nkey(r.title)));g('rep','Reparaturen',rp.filter(x=>!ikGone('rep',x)),(d.repairs||[]).length-rp.length);
  const rs=[];if(d.reserve&&!(S.reserve&&+S.reserve.target))rs.push({plan:1});(d.units||[]).forEach(iu=>{if(iu.puffer==null)return;const u=isNew(uidOf(iu.key))?null:unitOf(uidOf(iu.key));if(!u||!(+u.puffer))rs.push({iu})});
  g('res','Rücklagen-Plan',rs,(d.reserve?1:0)+(d.units||[]).filter(x=>x.puffer!=null).length-rs.length);
  const dv=(d.devices||[]).filter(x=>isNew(uidOf(x.unit))||!(S.devices||[]).some(e=>e.unitId===uidOf(x.unit)&&devKey(e.name)===devKey(x.name)));g('dev','Gekaufte Geräte',dv.filter(x=>!ikGone('dev',x)),(d.devices||[]).length-dv.length);
  const dig=s=>String(s||'').replace(/\D/g,'');
  const mt=(d.meters||[]).filter(m=>isNew(pid(m.prop))||!(S.meterDevs||[]).some(e=>e.propertyId===pid(m.prop)&&((dig(m.number)&&dig(e.number)===dig(m.number))||(m.omm&&e.omm===m.omm)||(!dig(m.number)&&!m.omm&&e.kind===m.kind&&nkey(e.place)===nkey(m.place)))));g('met','Zähler',mt.filter(x=>!ikGone('met',x)),(d.meters||[]).length-mt.length);
  const pl=(d.plans||[]).filter(x=>isNew(pid(x.prop))||!(S.plans||[]).some(e=>e.propertyId===pid(x.prop)&&nkey(e.title)===nkey(x.title)));g('plan','Modernisierungsplan',pl.filter(x=>!ikGone('plan',x)),(d.plans||[]).length-pl.length,(S.plans||[]).length&&pl.length?'Die App hat schon einen Plan. Nur ankreuzen, wenn diese Einträge wirklich fehlen.':'');
  const by=(d.buys||[]).filter(x=>isNew(pid(x.prop))||!((propOf(pid(x.prop))||{}).buy||[]).some(e=>+e.year===+x.year&&Math.abs((+e.price||0)-x.price)<1));g('buy','Kaufpreise',by,(d.buys||[]).length-by.length);
  const ac=[];(d.accounts||[]).forEach(ia=>{const t=mp.accs[ia.key];if(t==='skip')return;const ex=isNew(t)?null:S.accounts.find(x=>x.id===t);(ia.history||[]).forEach(h=>{if(!ex||!(ex.history||[]).some(e=>e.date===h.date))ac.push({ia,h})})});
  g('acc','Kontostände (Verlauf)',ac,(d.accounts||[]).reduce((s,x)=>s+(x.history||[]).length,0)-ac.length);
  const rm=(d.reminders||[]).filter(x=>!(S.reminders||[]).some(e=>nkey(e.title)===nkey(x.title)));g('rem','Erinnerungen',rm.filter(x=>!ikGone('rem',x)),(d.reminders||[]).length-rm.length);
  const nt=(d.notes||[]).filter(x=>!(S.notes||[]).some(e=>nkey(e.title)===nkey(x.title)));g('note','Notizen',nt.filter(x=>!ikGone('note',x)),(d.notes||[]).length-nt.length,(S.notes||[]).length&&nt.length?'Die App hat schon Notizen. Nur ankreuzen, wenn diese wirklich fehlen.':'');
  G.forEach(x=>{if(mrg.on[x.k]==null)mrg.on[x.k]=x.neu.length>0&&!x.note});
  return G}
function mergePreview(){const d=mrg.d,mp=mrg.map,G=mergePlan();
  const pmap=(d.props||[]).map(ip=>'<div class="mgp"><label><span>'+esc(ip.name)+'</span><select data-mgp="'+esc(ip.key)+'"><option value="new">Neu anlegen</option>'+S.props.map(p=>'<option value="'+p.id+'"'+sel(mp.props[ip.key]===p.id)+'>'+esc(p.name)+'</option>').join('')+'</select></label>'
    +(d.units||[]).filter(u=>u.prop===ip.key).map(iu=>{const pid=mp.props[ip.key],C=pid&&pid!=='new'?S.units.filter(u=>u.propertyId===pid):[];return '<label class="mgu"><span>'+esc(iu.name)+'</span><select data-mgu="'+esc(iu.key)+'"><option value="new">Neu anlegen</option>'+C.map(u=>'<option value="'+u.id+'"'+sel(mp.units[iu.key]===u.id)+'>'+esc(u.name)+(u.tenant?' ('+esc(u.tenant)+')':'')+'</option>').join('')+'</select></label>'}).join('')+'</div>').join('');
  const amap=(d.accounts||[]).length?'<div class="mgp">'+(d.accounts||[]).map(ia=>'<label><span>'+esc(ia.name)+'</span><select data-mga="'+esc(ia.key)+'"><option value="new">Neu anlegen</option><option value="skip"'+sel(mp.accs[ia.key]==='skip')+'>Nicht übernehmen</option>'+S.accounts.map(x=>'<option value="'+x.id+'"'+sel(mp.accs[ia.key]===x.id)+'>'+esc(x.name)+'</option>').join('')+'</select></label>').join('')+'</div>':'';
  const n=G.filter(x=>mrg.on[x.k]&&x.k!=='struct').reduce((s,x)=>s+x.neu.length,0)+G[0].neu.length;
  modal('<div class="mhead"><div><h3>Daten ergänzen</h3><small>'+esc(d.source||'Datei')+'</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div>'
    +'<h4 class="mgh">1. Wohin gehört was?</h4><p class="hint">Links steht der Name aus der Datei, rechts dein Objekt, deine Einheit oder dein Konto in der App. Bitte kurz prüfen.</p>'+pmap+amap
    +'<h4 class="mgh">2. Was kommt dazu?</h4><div class="mgl">'+G.filter(x=>x.k!=='struct').map(x=>'<label class="mgr'+(x.neu.length?'':' dim')+'"><input type="checkbox" data-mgon="'+x.k+'"'+(mrg.on[x.k]&&x.neu.length?' checked':'')+(x.neu.length?'':' disabled')+'><span class="it"><strong>'+x.label+'</strong><small>'+(x.neu.length?x.neu.length+' neu':'nichts Neues')+(x.old?' · '+x.old+' schon da':'')+'</small>'+(x.note?'<small class="warn">'+x.note+'</small>':'')+'</span></label>').join('')+'</div>'
    +(G[0].neu.length?'<p class="hint">Es werden angelegt: '+G[0].neu.map(x=>esc(x.name)).join(', ')+'.</p>':'')
    +'<div class="mact"><button data-act="close">Abbrechen</button><button class="primary" data-act="mergeApply"'+(n?'':' disabled')+'>'+(n?zahl(n,'Eintrag','Einträge')+' ergänzen':'Nichts zu ergänzen')+'</button></div>')}
function ikOf(k,x){return 'najam:'+k+':'+[x.prop||'',x.unit||'',nkey(x.title||x.name||(x.kind||'')+(x.place||'')),x.date||''].join('|')}
function ikGone(k,x){const G=S.gone||{};return G['ik:'+ikOf(k,x)]>0}
function mergeApply(){const d=mrg.d,mp=mrg.map,G=mergePlan(),on=k=>mrg.on[k],grp=k=>G.find(x=>x.k===k);let cnt=0;
  const need=new Set(),needU=new Set();
  const use=(k,arr)=>on(k)?grp(k).neu:[];
  (d.units||[]).forEach(iu=>{if(mp.units[iu.key]==='new')needU.add(iu.key)});
  /* Objekte und Einheiten nur anlegen, wenn etwas an ihnen hängt oder sie ausdrücklich neu sind */
  (d.props||[]).forEach(ip=>{if(mp.props[ip.key]==='new'){const p={id:uid(),name:ip.name,address:ip.address||'',country:ip.country||'HR',buy:[]};S.props.push(p);mp.props[ip.key]=p.id;cnt++}});
  (d.units||[]).forEach(iu=>{if(mp.units[iu.key]==='new'){const u={id:uid(),propertyId:mp.props[iu.prop],name:iu.name,tenant:'',rent:0,dueDay:5,iban:'',keywords:'',start:'',end:'',deposit:0,contractEnd:'',noticeMonths:3,note:''};
      if(on('contracts'))UF.forEach(k=>{if(k!=='puffer'&&iu[k]!=null&&iu[k]!=='')u[k]=iu[k]});if(u.rent&&!u.start)u.start=monthOf(todayISO());if(iu.note)u.note=iu.note;S.units.push(u);mp.units[iu.key]=u.id;cnt++}});
  use('contracts').forEach(x=>{if(x.u&&x.f){x.f.forEach(k=>x.u[k]=x.iu[k]);cnt++}});
  use('fix').forEach(f=>{S.fixcosts.push({id:uid(),ik:ikOf('fix',f),propertyId:mp.props[f.prop],title:f.title,amount:f.amount,perYear:f.perYear});cnt++});
  S.repairs=S.repairs||[];use('rep').forEach(r=>{S.repairs.push({id:uid(),ik:ikOf('rep',r),propertyId:mp.props[r.prop],unitId:r.unit?mp.units[r.unit]:'',date:r.date,title:r.title,amount:r.amount,ins:r.ins||0});cnt++});
  use('res').forEach(x=>{if(x.plan){S.reserve=Object.assign({special:{}},S.reserve||{},d.reserve);cnt++}else{const u=unitOf(mp.units[x.iu.key]);if(u){u.puffer=x.iu.puffer;cnt++}}});
  use('dev').forEach(x=>{S.devices.push({id:uid(),ik:ikOf('dev',x),unitId:mp.units[x.unit],name:x.name,year:x.year});cnt++});
  use('met').forEach(m=>{S.meterDevs.push({id:uid(),ik:ikOf('met',m),propertyId:mp.props[m.prop],kind:m.kind,number:m.number||'',place:m.place||'',omm:m.omm||'',account:m.account||'',code:m.code||'',note:m.note||'',readings:[]});cnt++});
  use('plan').forEach(x=>{S.plans.push({id:uid(),ik:ikOf('plan',x),propertyId:mp.props[x.prop],title:x.title,prio:x.prio||'Mittel',year:x.year||null,est:x.est==null?null:x.est,act:null,status:x.status||'Geplant',note:x.note||''});cnt++});
  use('buy').forEach(x=>{const p=propOf(mp.props[x.prop]);if(p){p.buy=p.buy||[];p.buy.push({year:x.year,price:x.price,what:x.what||''});cnt++}});
  use('acc').forEach(x=>{let t=mp.accs[x.ia.key];if(t==='skip')return;let acc=S.accounts.find(a=>a.id===t);if(!acc){acc={id:uid(),name:x.ia.name,type:x.ia.type||'bank',iban:'',history:[],note:''};S.accounts.push(acc);mp.accs[x.ia.key]=acc.id}acc.history=acc.history||[];if(!acc.history.some(h=>h.date===x.h.date)){acc.history.push({date:x.h.date,value:x.h.value});acc.history.sort((p,q)=>p.date.localeCompare(q.date));cnt++}});
  S.reminders=S.reminders||[];use('rem').forEach(x=>{S.reminders.push({id:uid(),ik:ikOf('rem',x),title:x.title,date:x.date,repeat:x.repeat||'none',lead:x.lead||30});cnt++});
  use('note').forEach(x=>{S.notes.push({id:uid(),ik:ikOf('note',x),title:x.title,text:x.text||''});cnt++});
  if(S.settings&&S.settings.immo===false)S.settings.immo=true;
  mrg=null;closeModal();save();ui.immo='akte';saveUi();if(location.hash!=='#immo')location.hash='#immo';else render();toast(zahl(cnt,'Eintrag','Einträge')+' ergänzt.')}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act,id=b.dataset.id;
  if(a==='akteProp'){ui.akteProp=id;saveUi();render()}
  else if(a==='akteYear'){ui.akteYear=+b.dataset.v;saveUi();render()}
  else if(a==='repAdd')repDlg();
  else if(a==='repEdit')repDlg(id);
  else if(a==='repDel'){const r=(S.repairs||[]).find(x=>x.id===id);if(r)ask('Reparatur „'+r.title+'“ löschen?','Löschen',()=>{S.repairs=S.repairs.filter(x=>x.id!==id);save();render()})}
  else if(a==='repSave'){const t=$('#f-rpt').value.trim(),am=parseDE($('#f-rpa').value),iy=$('#f-rpy').value==='ja',iv=$('#f-rpi').value.trim(),ins=!iy?0:iv===''?am:parseDE(iv),dt=$('#f-rpd').value;
    if(!t){toast('Bitte eintragen, was gemacht wurde.');return}if(isNaN(am)||isNaN(ins)){toast('Bitte einen gültigen Betrag eingeben.');return}if(!/^\d{4}-\d{2}$/.test(dt)){toast('Bitte den Monat wählen.');return}
    const v={unitId:$('#f-rpu').value,date:dt,title:t,amount:am,ins,insPaid:iy};S.repairs=S.repairs||[];if(id)Object.assign(S.repairs.find(x=>x.id===id),v);else S.repairs.push(Object.assign({id:uid(),propertyId:b.dataset.p},v));ui.akteYear=+dt.slice(0,4);saveUi();closeModal();save();render()}
  else if(a==='mergeDlg')mergeDlg();
  else if(a==='mergeLoad'){const f=$('#f-mgfile').files[0];if(!f){toast('Bitte eine Datei auswählen.');return}f.text().then(t=>{let x;try{x=JSON.parse(t)}catch(err){toast('Die Datei kann nicht gelesen werden.');return}
      if(!x||x.app!=='djc-merge'){toast('Das ist keine Ergänzungs-Datei. Ein Backup spielst du über „Einspielen“ ein.');return}mrg={d:x,map:null,on:{}};mergeGuess();mergePreview()})}
  else if(a==='mergeApply'){if(mrg)mergeApply()}
});
document.addEventListener('change',e=>{const t=e.target;if(!mrg||!t||!t.dataset)return;
  if(t.dataset.mgp){mrg.map.props[t.dataset.mgp]=t.value;(mrg.d.units||[]).filter(u=>u.prop===t.dataset.mgp).forEach(u=>mrg.map.units[u.key]='new');
    if(t.value!=='new'){const keep=Object.assign({},mrg.map.props);mergeGuess();Object.assign(mrg.map.props,keep);(mrg.d.units||[]).forEach(u=>{if(mrg.map.props[u.prop]==='new')mrg.map.units[u.key]='new'})}mrg.on={};mergePreview()}
  else if(t.dataset.mgu){mrg.map.units[t.dataset.mgu]=t.value;mrg.on={};mergePreview()}
  else if(t.dataset.mga){mrg.map.accs[t.dataset.mga]=t.value;mrg.on={};mergePreview()}
  else if(t.dataset.mgon){mrg.on[t.dataset.mgon]=t.checked;mergePreview()}
});
I18N.push(['Objekt-Akte','Property file','Dosje objekta'],['Verträge & Kautionen','Contracts & deposits','Ugovori i polozi'],['Fixe Nebenkosten','Fixed running costs','Fiksne režije'],['Reparaturen','Repairs','Popravci'],['Rücklage','Reserve','Pričuva'],['Gekaufte Geräte','Purchased appliances','Kupljeni uređaji'],
['Vertrag bis','Contract until','Ugovor do'],['Kündigen bis','Give notice by','Otkazati do'],['Beglaubigt','Notarised','Ovjeren'],['offen','open','otvoreno'],['kein Datum','no date','nema datuma'],['verlängert sich','renews','produljuje se'],['Frist vorbei','deadline passed','rok prošao'],['jetzt kündigen','give notice now','otkaži sada'],['Entscheidung fällig','decision due','potrebna odluka'],['ok','ok','ok'],
['Kautionen zusammen {n}','Deposits in total {n}','Polozi ukupno {n}'],['danach + {n} Monate','then + {n} months','zatim + {n} mjeseci'],['Frist {n} Monate','{n} months notice','rok {n} mjeseca'],['{n} im Jahr · {n} im Monat','{n} per year · {n} per month','{n} godišnje · {n} mjesečno'],['{n} im Monat','{n} per month','{n} mjesečno'],
['pro Einheit und Jahr','per unit and year','po jedinici i godini'],['+ Reparatur','+ Repair','+ Popravak'],['Haus allgemein','Building in general','Kuća općenito'],['Keine Reparaturen in {n}.','No repairs in {n}.','Nema popravaka u {n}.'],['Gesamt {n}','Total {n}','Ukupno {n}'],['Versicherung hat gezahlt','Insurance paid','Osiguranje platilo'],['Bleibt bei dir','Your share','Ostaje tebi'],['Versicherung {n}','Insurance {n}','Osiguranje {n}'],
['Rücklage pro Monat','Reserve per month','Pričuva mjesečno'],['Zusammen im Jahr','Together per year','Ukupno godišnje'],['Plan für alle Objekte','Plan for all properties','Plan za sve objekte'],['Zum Rücklagen-Plan ›','To the reserve plan ›','Na plan pričuve ›'],['Noch keine Geräte','No appliances yet','Još nema uređaja'],['Zählernummer fehlt','Meter number missing','Nedostaje broj brojila'],['{n} Zähler','{n} meters','{n} brojila'],
['Neue Reparatur','New repair','Novi popravak'],['Reparatur bearbeiten','Edit repair','Uredi popravak'],['Was wurde gemacht?','What was done?','Što je napravljeno?'],['Monat','Month','Mjesec'],['Kosten (€)','Cost (€)','Trošak (€)'],['Davon zahlte die Versicherung (€)','Of which insurance paid (€)','Od toga platilo osiguranje (€)'],
['Daten ergänzen','Add data','Dopuni podatke'],['Weiter','Next','Dalje'],['Neu anlegen','Create new','Dodaj novo'],['1. Wohin gehört was?','1. What belongs where?','1. Što kamo spada?'],['2. Was kommt dazu?','2. What is added?','2. Što se dodaje?'],['Rücklagen-Plan','Reserve plan','Plan pričuve'],['Notizen','Notes','Bilješke'],['Objekte & Einheiten','Properties & units','Objekti i jedinice'],['Nichts zu ergänzen','Nothing to add','Nema što dodati'],['{n} Einträge ergänzen','Add {n} entries','Dodaj {n} unosa'],['{n} Einträge ergänzt.','{n} entries added.','Dodano {n} unosa.'],['nichts Neues','nothing new','ništa novo'],
['Verlängert sich um (Monate)','Renews by (months)','Produljuje se za (mjeseci)'],['Notiz zur Kaution','Note on deposit','Napomena uz polog'],['Notariell beglaubigt?','Notarised?','Ovjeren kod bilježnika?'],['Unbekannt','Unknown','Nepoznato'],['Rücklage pro Monat (€)','Reserve per month (€)','Pričuva mjesečno (€)'],['Aus Datei ergänzen','Add from file','Dopuni iz datoteke'],['Modernisierung','Modernisation','Modernizacija']);
I18N.push(['Verlängert sich um','Renews by','Produljuje se za'],['{n} Monate','{n} months','{n} mjeseci'],['Fehlende Daten aus einer Datei dazunehmen, z. B. aus Excel','Add missing data from a file, e.g. from Excel','Dodaj podatke koji nedostaju iz datoteke, npr. iz Excela'],['Bitte eintragen, was gemacht wurde.','Please enter what was done.','Upiši što je napravljeno.'],['Bitte den Monat wählen.','Please choose the month.','Odaberi mjesec.'],['Bitte eine Datei auswählen.','Please choose a file.','Odaberi datoteku.'],['Die Datei kann nicht gelesen werden.','The file cannot be read.','Datoteka se ne može pročitati.']);

/* ---------- Mietvertrag lesen: Mieter, Miete, Kaution, Laufzeit in die Einheit übernehmen ---------- */
async function ctrText(file){const L=await loadPdfjs();const pdf=await L.getDocument({isEvalSupported:false,data:new Uint8Array(await file.arrayBuffer())}).promise;
  const rows=await pdfToLines(pdf);return rows.map(r=>r.text).join('\n')}
function ctrDate(d,m,y){y=+y;if(y<100)y+=2000;d=+d;m=+m;if(!(d>=1&&d<=31&&m>=1&&m<=12&&y>=1990&&y<=2100))return '';return y+'-'+pad(m)+'-'+pad(d)}
const CTR_D='(\\d{1,2})\\s?[.\\/]\\s?(\\d{1,2})\\s?[.\\/]\\s?(\\d{4}|\\d{2})';
const CTR_N='(\\d{1,3}(?:[.\\s]\\d{3})+(?:,\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)';
function ctrMoney(T,words){const re=new RegExp('(?:'+words+')[^0-9€\\n]{0,90}?'+CTR_N+'\\s*(€|eur(?:a|o)?\\b|kn\\b|kuna)','gi');let m;
  while((m=re.exec(T))){if(/kn|kuna/i.test(m[2]))continue;const v=hrNum(m[1].replace(/\s/g,''));if(v>=20&&v<=50000)return v}return 0}
function ctrClean(s){s=String(s||'').replace(/\s+/g,' ').trim()
    .replace(/^(?:i|und|and|te|između|zwischen|između\s+\S+\s+i)\s+/i,'')
    .replace(/^(?:gospodin(?:a)?|gospođ(?:a|e)|g\.|gđa|gđe|herr(?:n)?|frau|mr\.?|mrs\.?|ms\.?|tvrtk[ae]|firm[ae]|društvo)\s+/i,'')
    .replace(/\s*[,;].*$/,'').replace(/\s+(?:OIB|MBS|MB|JMBG|geb\.|geboren|rođen\w*|s\s+prebivali\w*|sa\s+sjedi\w*|iz|wohnhaft|whose|residing|with\s+registered)\b.*$/i,'')
    .replace(/[„“"'(]+$|^[„“"')]+/g,'').trim();
  if(s.length<3||s.length>80||!/[A-Za-zČĆŽŠĐčćžšđÄÖÜäöü]{2}/.test(s)||/_{2,}|\.{3,}|dužan|obvez|verpflicht|shall|potpis|unterschrift|signature/i.test(s)||/^(je|se|ima|der|die|das|ist|hat)\b/i.test(s))return '';
  return s}
function ctrParse(text){const T=String(text||'').replace(/\r/g,''),F=T.replace(/\s+/g,' '),o={};
  /* Mieter: zuerst die Einleitung „… (u daljnjem tekstu: Najmoprimac)“, sonst „Najmoprimac: …“ */
  const tag=/\(?\s*(?:u\s+dalj\w*\s+tekstu|dalje\s+u\s+tekstu|u\s+nastavku|nachfolgend|nachstehend|im\s+folgenden|hereinafter)[^)]{0,25}?[„“"']?\s*\b(?:najmoprim\w*|zakupnik\w*|mieter(?:in)?|tenant|lessee)\b/ig;let m;
  while(!o.tenant&&(m=tag.exec(F))){const before=F.slice(Math.max(0,m.index-260),m.index);
    const parts=before.split(/\)|:|\bi\s+(?=[A-ZČĆŽŠĐ])|\bund\s+(?=[A-ZÄÖÜ])|\band\s+(?=[A-Z])|između|zwischen|between|\d\.\s/);const n=ctrClean(parts[parts.length-1]);if(n)o.tenant=n}
  if(!o.tenant){const lab=/(?:^|\n)\s*(?:najmoprimac|najmoprimca|zakupnik|mieter(?:in)?|tenant|lessee)\s*[:\-–]\s*([^\n]*)(?:\n([^\n]*))?/ig;
    while(!o.tenant&&(m=lab.exec(T))){const n=ctrClean(m[1])||(!m[1].trim()?ctrClean(m[2]):'');if(n)o.tenant=n}}
  o.rent=ctrMoney(F,'najamnin\\w*|zakupnin\\w*|mjese[cč]n\\w*\\s+najam\\w*|iznos\\w*\\s+najma|kaltmiete|warmmiete|monatliche\\s+miete|miete\\b|monthly\\s+rent|\\brent\\b');
  o.deposit=ctrMoney(F,'polog\\w*|jam[cč]evin\\w*|depozit\\w*|kaucij\\w*|kaution|mietsicherheit|security\\s+deposit|deposit');
  const per=new RegExp('(?:\\bod|\\bvom|\\bab|\\bfrom)\\s+'+CTR_D+'\\.?\\s*(?:godine\\s*)?(?:\\bdo|\\bbis(?:\\s+zum)?|\\bto|\\buntil|-|–)\\s+'+CTR_D,'i').exec(F);
  if(per){o.start=ctrDate(per[1],per[2],per[3]);o.end=ctrDate(per[4],per[5],per[6]);if(o.end&&o.start&&o.end<=o.start)o.end=''}
  if(!o.end){const e=new RegExp('(?:traje\\s+do|vrijedi\\s+do|zaklju[cč]no\\s+s|zaklju[cč]no\\s+do|endet\\s+am|befristet\\s+bis(?:\\s+zum)?|l[äa]uft\\s+bis(?:\\s+zum)?|ends\\s+on|until)\\s+'+CTR_D,'i').exec(F);if(e)o.end=ctrDate(e[1],e[2],e[3])}
  if(!o.start){const s=new RegExp('(?:po[cč]inje|stupa\\s+na\\s+snagu|beginnt\\s+am|mietbeginn|commences\\s+on|starts\\s+on)[^0-9]{0,20}'+CTR_D,'i').exec(F);if(s)o.start=ctrDate(s[1],s[2],s[3])}
  const W={jedan:1,jednog:1,jedna:1,dva:2,dvije:2,tri:3,četiri:4,cetiri:4,šest:6,sest:6,ein:1,einem:1,zwei:2,drei:3,sechs:6,one:1,two:2,three:3,six:6};
  const nt=/(?:otkazn\w*\s+rok\w*|rok\w*\s+otkaz\w*|k[üu]ndigungsfrist|notice\s+period)[^0-9a-zčćžšđ]{0,60}?(?:\S+\s+){0,4}?(\d{1,3}|jedan|jednog|jedna|dva|dvije|tri|četiri|cetiri|šest|sest|ein|einem|zwei|drei|sechs|one|two|three|six)\s*(?:\(\w+\)\s*)?(mjesec\w*|monat\w*|month\w*|dan\w*|tag\w*|day\w*)/i.exec(F);
  if(nt){let n=W[nt[1].toLowerCase()]||+nt[1];if(/^(dan|tag|day)/i.test(nt[2]))n=Math.round(n/30);if(n>=1&&n<=24)o.notice=n}
  {const d=/(?:pla[cć]a\w*|uplat\w*|zahl\w*|f[äa]llig\w*|payable|paid|due)[^.;]{0,80}?(?:najkasnije\s+)?(?:do|bis(?:\s+(?:sp[äa]testens\s+)?zum)?|zum|by(?:\s+the)?|on\s+the|until\s+the)\s+(\d{1,2})\s*(?:\.|-?og|-?ga|th|st|nd|rd)?\s*(?:dan\w*\s+)?(?:u\s+|im\s+|des\s+|of\s+(?:the|each)\s+|every\s+|svakog\s+)?(?:mjesec\w*|monat\w*|month\w*|tekuć\w*|tekuc\w*|kalender\w*)/i.exec(F)||/(?:najkasnije\s+)?do\s+(\d{1,2})\.\s*(?:dan\w*\s+)?u\s+mjesecu/i.exec(F)||/(?:bis|zum)\s+(?:sp[äa]testens\s+)?(?:zum\s+)?(\d{1,2})\.\s*(?:werktag\s+)?(?:des\s+monats|eines\s+(?:jeden\s+)?monats|jedes\s+monats|im\s+monat)/i.exec(F);if(d){const n=+d[1];if(n>=1&&n<=31)o.due=n}}
  if(/\bOV-\s?\d|solemniz|javnobilje[žz]ni[čc]k|potvr[đd]uje\s+se\s+da\s+je|ovjerava\s+se\s+(vlastoru[čc]ni\s+)?potpis|notariell\w*\s+beglaubig|beglaubigt\s+wird|UR-?Nr\.?\s*\d/i.test(F))o.notar=true;
  return o}
const CTR_F=[['tenant','Mieter',v=>v],['rent','Miete / Monat',v=>eur(v)],['deposit','Kaution',v=>eur(v)],['start','Mietbeginn',v=>dfmt(v)],['end','Vertrag bis',v=>dfmt(v)],['notice','Kündigungsfrist',v=>zahl(+v,'Monat','Monate')],['due','Fällig am',v=>v+'. des Monats']];
function ctrOld(u,k){return k==='tenant'?u.tenant:k==='rent'?u.rent:k==='deposit'?u.deposit:k==='start'?(u.start?u.start+'-01':''):k==='end'?u.contractEnd:k==='due'?u.dueDay:u.noticeMonths}
function ctrSame(u,k,v){const o=ctrOld(u,k);if(k==='tenant')return nkey(o||'')===nkey(v);if(k==='start')return (u.start||'')===v.slice(0,7);return o!=null&&o!==''&&String(o)===String(v)}
function ctrBox(u,o){const L=CTR_F.filter(([k])=>o[k]);if(!L.length)return '<p class="hint ctrnone">Im Vertrag wurde nichts erkannt, was die App übernehmen kann. Fotos und eingescannte PDFs ohne Text kann sie noch nicht lesen.</p>';
  return '<div class="ctrb"><b>Aus dem Vertrag erkannt</b><small>Angehakt wird in „'+esc(unitLabel(u))+'“ übernommen.</small>'+L.map(([k,l,f])=>{const old=ctrOld(u,k),same=ctrSame(u,k,o[k]);
    return '<label class="mgr'+(same?' dim':'')+'"><input type="checkbox" data-ctr="'+k+'"'+(same?' disabled':' checked')+'><span class="it"><strong>'+l+': '+esc(f(o[k]))+'</strong><small>'+(same?'steht schon so drin':old!=null&&old!==''&&old!==0?'bisher: '+esc(k==='tenant'?old:f(k==='start'?old:old)):'bisher leer')+'</small></span></label>'}).join('')+'</div>'}
async function ctrScan(unitId,files){const box=$('#ctrbox'),u=unitOf(unitId);if(!box||!u)return;const f=files.find(x=>/pdf/i.test(x.type)||/\.pdf$/i.test(x.name));
  if(!f){box.innerHTML=files.length?'<p class="hint ctrnone">Aus Fotos kann die App den Mieter noch nicht lesen. Bei einem PDF trägt sie Name, Miete und Laufzeit selbst ein.</p>':'';return}
  box.innerHTML='<p class="hint">Vertrag wird gelesen …</p>';let o={};try{o=await ctrParseAI(await ctrText(f).catch(()=>''),f)}catch(e){o={}}
  if(!$('#ctrbox')||!docPick.pending)return;docPick.pending.ctr=o;$('#ctrbox').innerHTML=ctrBox(u,o);
  if(o.start&&$('#f-dd'))$('#f-dd').value=o.start}
function ctrApply(unitId,keys){const p=docPick.pending,o=p&&p.ctr,u=unitOf(unitId);if(!o||!u)return 0;let n=0;
  const K=keys||[...document.querySelectorAll('#modal [data-ctr]')].filter(c=>c.checked&&!c.disabled).map(c=>c.dataset.ctr);
  K.forEach(k=>{const v=o[k];n++;
    if(k==='tenant'){const old=u.tenant;if(old&&nkey(old)!==nkey(v)&&!nrm(old).split(/[\s,]+/).filter(x=>x.length>=4).some(x=>nrm(v).split(/[\s,]+/).includes(x))){(u.past=u.past||[]).push({tenant:old,start:u.start||'',end:u.end||monthOf(todayISO()),rent:+u.rent||0});u.end='';delete u.cancel}u.tenant=v;if(old&&!(u.keywords||'').trim()){const ta=nrm(old).split(/[\s,]+/).filter(x=>x.length>=4),tb=nrm(v).split(/[\s,]+/).filter(x=>x.length>=4),sh=ta.filter(x=>tb.includes(x));if(sh.length&&!ta.every(x=>tb.includes(x)))u.keywords=sh.join(', ')}}
    else if(k==='rent')u.rent=v;else if(k==='deposit')u.deposit=v;else if(k==='start')u.start=v.slice(0,7);else if(k==='end')u.contractEnd=v;else if(k==='notice')u.noticeMonths=v;else if(k==='due')u.dueDay=Math.min(28,v)});endFix(u);
  return n}
I18N.push(['Aus dem Vertrag erkannt','Found in the contract','Prepoznato u ugovoru'],['Angehakt wird in „{n}“ übernommen.','Ticked items are saved to “{n}”.','Označeno se sprema u „{n}”.'],['Mieter: {n}','Tenant: {n}','Najmoprimac: {n}'],['Miete / Monat: {n}','Rent / month: {n}','Najamnina / mjesec: {n}'],['Kaution: {n}','Deposit: {n}','Polog: {n}'],['Mietbeginn: {n}','Lease start: {n}','Početak najma: {n}'],['Vertrag bis: {n}','Contract until: {n}','Ugovor do: {n}'],['Kündigungsfrist: {n} Monate','Notice period: {n} months','Otkazni rok: {n} mjeseci'],['steht schon so drin','already saved like this','već je tako upisano'],['bisher: {n}','so far: {n}','dosad: {n}'],['bisher leer','empty so far','dosad prazno'],['Vertrag wird gelesen …','Reading contract …','Čitam ugovor …'],
['Im Vertrag wurde nichts erkannt, was die App übernehmen kann. Fotos und eingescannte PDFs ohne Text kann sie noch nicht lesen.','Nothing the app can take over was found in the contract. Photos and scanned PDFs without text cannot be read yet.','U ugovoru nije prepoznato ništa što aplikacija može preuzeti. Fotografije i skenirane PDF-ove bez teksta još ne može čitati.'],
['Aus Fotos kann die App den Mieter noch nicht lesen. Bei einem PDF trägt sie Name, Miete und Laufzeit selbst ein.','The app cannot read the tenant from photos yet. With a PDF it fills in name, rent and term itself.','Iz fotografija aplikacija još ne može pročitati najmoprimca. Kod PDF-a sama upisuje ime, najamninu i trajanje.'],['Dokument gespeichert. {n} Angaben übernommen.','Document saved. {n} details taken over.','Dokument spremljen. Preuzeto podataka: {n}.']);

/* ---------- Breite Ansicht (Tablet quer, PC): Karten in zwei Spalten ---------- */
const WIDE=window.matchMedia?matchMedia('(min-width:900px)'):{matches:false};
if(WIDE.addEventListener)WIDE.addEventListener('change',()=>{try{render()}catch(e){}});
function wideLayout(cur){const m=document.querySelector('main.stack');if(!m||!WIDE.matches)return;
  const cols=(L,R,before)=>{L=L.filter(Boolean);R=R.filter(Boolean);if(!L.length&&!R.length)return;const w=document.createElement('div');w.className='wcols';const a=document.createElement('div'),b=document.createElement('div');a.className=b.className='wcol';
    (before&&before.parentNode===m?m.insertBefore(w,before):m.insertBefore(w,(L[0]||R[0])));L.forEach(x=>a.appendChild(x));R.forEach(x=>b.appendChild(x));w.append(a,b)};
  const q=s=>m.querySelector(':scope>'+s);
  const bal=list=>{list=list.filter(Boolean);if(list.length<2)return;const first=list[0],hs=list.map(x=>x.getBoundingClientRect().height);const L=[],R=[];let hl=0,hr=0;list.forEach((x,i)=>{if(hl<=hr){L.push(x);hl+=hs[i]+16}else{R.push(x);hr+=hs[i]+16}});cols(L,R,first)};
  if(cur==='start')cols([q('.hero'),q('.wish')],[q('.ampel'),q('.ay'),q('.ab')],q('.hero'));
  else if(m.classList.contains('iv-akte'))bal([...m.querySelectorAll(':scope>.aksec')].slice(1));
  else if(cur==='konten')bal([...m.querySelectorAll(':scope>.group')]);
}
I18N.push(['Kontostände (Verlauf)','Account balances (history)','Stanja računa (povijest)'],['Nicht übernehmen','Do not import','Ne preuzimaj'],['Links steht der Name aus der Datei, rechts dein Objekt, deine Einheit oder dein Konto in der App. Bitte kurz prüfen.','On the left is the name from the file, on the right your property, unit or account in the app. Please check.','Lijevo je naziv iz datoteke, desno tvoj objekt, jedinica ili račun u aplikaciji. Molim provjeri.']);
I18N.push(['Kaufpreise','Purchase prices','Kupovne cijene']);
I18N.push(['Krypto','Crypto','Kripto'],['Krypto-Stände unter Konten und im Vermögen','Crypto balances under accounts and in net worth','Stanja kripta pod računima i u imovini'],['Krypto ist eingeschaltet. Du findest es unter Konten.','Crypto is switched on. You will find it under accounts.','Kripto je uključen. Nalaziš ga pod računima.'],['Krypto ist ausgeblendet. Deine Daten bleiben gespeichert.','Crypto is hidden. Your data stays saved.','Kripto je skriven. Podaci ostaju spremljeni.']);
document.addEventListener('click',e=>{const b=e.target.closest('[data-act="mailReset"]');if(!b)return;ask('Neues Gmail-Skript erstellen? Das alte Skript bei Google funktioniert danach nicht mehr. Du musst das neue dort einfügen, sonst kommen keine Rechnungen mehr an.','Neu erstellen',()=>mailSetup())});
I18N.push(['Gmail-Skript neu erstellen','Create new Gmail script','Izradi novu Gmail skriptu'],['Nur nötig, wenn das Skript bei Google verloren ging','Only needed if the script at Google was lost','Potrebno samo ako se skripta kod Googlea izgubila'],['Neu erstellen','Create new','Izradi novo'],['Neues Gmail-Skript erstellen? Das alte Skript bei Google funktioniert danach nicht mehr. Du musst das neue dort einfügen, sonst kommen keine Rechnungen mehr an.','Create a new Gmail script? The old script at Google will stop working. You must paste the new one there, otherwise no more invoices arrive.','Izraditi novu Gmail skriptu? Stara skripta kod Googlea više neće raditi. Moraš tamo zalijepiti novu, inače više neće stizati računi.']);

/* ---------- 1.19: Kontostände, Jahresgrafik, Kündigung, Vertrag aus der Akte, Papierkorb ---------- */
function balSort(ac){ac.history=(ac.history||[]).slice().sort((x,y)=>x.date.localeCompare(y.date))}
function balYE(ac){balSort(ac);const H=ac.history;if(!H.length)return;H.forEach(h=>{if(h.date.slice(5)==='12-31')h.ye=1});
  const y0=+H[0].date.slice(0,4),cy=+todayISO().slice(0,4);
  for(let y=y0;y<cy;y++){const d=y+'-12-31';if(H.some(h=>h.date===d))continue;let last=null;H.forEach(h=>{if(h.date<=d)last=h});if(last)H.push({date:d,value:last.value,ye:1})}
  balSort(ac)}
function balClean(ac){balSort(ac);const out=[];(ac.history||[]).forEach(h=>{const p=out[out.length-1];if(h.date.slice(5)==='12-31'||!p||Math.abs(p.value-h.value)>=0.005)out.push(h)});ac.history=out;balYE(ac)}
function balPut(ac,d,v,force){balSort(ac);let H=ac.history;const same=H.find(h=>h.date===d);
  if(same){same.value=v;balYE(ac);return}
  let prev=null;H.forEach(h=>{if(h.date<d)prev=h});
  if(!force&&prev&&Math.abs(prev.value-v)<0.005){balYE(ac);return}
  H.push({date:d,value:v});balYE(ac)}
/* Konto-Detail: oben Jahresstände, darunter Verlauf */
accDetail=function(id){const a=accOf(id);if(!a)return;balSort(a);const H=a.history,YE=H.filter(h=>h.date.slice(5)==='12-31'),L=H.filter(h=>h.date.slice(5)!=='12-31').reverse();
  const del=x=>' <button class="small link" data-act="delVal" data-id="'+a.id+'" data-d="'+x.date+'" aria-label="Eintrag löschen">×</button>';
  modal('<div class="mhead"><div><h3>'+esc(a.name)+'</h3><small>'+esc(ACC_TYPES[a.type]||'')+'</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div>'
  +'<div class="grid2"><label>Neuer Stand (€)<input id="f-val" inputmode="decimal" placeholder="z. B. 14.250,00"></label><label>Datum<input id="f-vdate" type="date" value="'+todayISO()+'"></label></div><button class="primary" data-act="addVal" data-id="'+a.id+'">Stand speichern</button>'
  +(YE.length?'<h4 class="mgh">Jahresstände zum 31.12.</h4><div class="kvs yek">'+YE.slice().reverse().map((x,i,A)=>{const p=A[i+1],df=p?x.value-p.value:null;return '<div class="kv"><span><b>'+x.date.slice(0,4)+'</b>'+(df!=null?' <small class="'+(df>=0?'pos':'neg')+'">'+(df>=0?'+':'−')+eur(Math.abs(Math.round(df)))+'</small>':'')+'</span><b class="num">'+eur(x.value)+del(x)+'</b></div>'}).join('')+'</div>':'')
  +(L.length?'<h4 class="mgh">Verlauf</h4><div class="kvs">'+L.map(x=>'<div class="kv"><span>'+dfmt(x.date)+'</span><b class="num">'+eur(x.value)+del(x)+'</b></div>').join('')+'</div>':'')
  +(a.note?'<p class="note">'+esc(a.note)+'</p>':'')
  +'<div class="mact"><button class="danger" data-act="delAcc" data-id="'+a.id+'">Löschen</button><button data-act="editAcc" data-id="'+a.id+'">Umbenennen</button></div>')};
/* Übersicht: Kurve antippen wechselt zu Jahresbalken */
function heroChart(ser,total){ser=worthSeries(1);const full=ser.concat(ser.length?[{date:todayISO(),value:total}]:[]);const at=d=>{let v=null;ser.forEach(s=>{if(s.date<=d)v=s.value});return v};
  const cy=+todayISO().slice(0,4),Y=[];if(ser.length)for(let y=+ser[0].date.slice(0,4);y<cy;y++){const v=at(y+'-12-31');if(v!=null)Y.push({l:String(y),v})}
  const canY=Y.length>=1,mode=ui.hchart==='k'&&accsVis().length>1?'k':canY&&ui.hchart==='y'?'y':'l';if(!canY&&full.length<2&&!yearChart(ser,total))return '';
  const body=mode==='k'?accLinesChart(total):mode==='y'?yearBars(Y.concat([{l:'Heute',v:total,now:1}])):(yearChart(ser,total)||chart(full));if(!body)return '';
  return '<button class="chartbtn" data-act="hchart" aria-label="Ansicht wechseln">'+body+'<span class="cmode"><i'+(mode==='l'?' class="on"':'')+'>Verlauf</i>'+(accsVis().length>1?'<i'+(mode==='k'?' class="on"':'')+'>Konten</i>':'')+(canY?'<i'+(mode==='y'?' class="on"':'')+'>Jahre</i>':'')+'</span>'+'</button>'}
function kfmt(v){const a=Math.abs(v);return (v<0?'−':'')+(a>=1e6?(a/1e6).toFixed(1).replace('.',',')+' Mio':a>=1e4?Math.round(a/1e3)+'k':a>=1e3?(a/1e3).toFixed(1).replace('.',',')+'k':Math.round(a))}
function yearBars(B){B=B.slice(-6);const W=320,H=120,top=26,bot=18,n=B.length,gap=10,bw=Math.min(46,(W-gap*(n+1))/n),mx=Math.max(...B.map(b=>b.v),1),mn=Math.min(0,...B.map(b=>b.v));const sc=v=>(H-bot)-(v-mn)/(mx-mn||1)*(H-bot-top);
  const x0=(W-(n*bw+(n-1)*gap))/2;
  return '<svg class="chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Vermögen zum Jahresende">'+B.map((b,i)=>{const x=x0+i*(bw+gap),y=sc(b.v),p=B[i-1],df=p?b.v-p.v:null;
    return '<rect x="'+x.toFixed(1)+'" y="'+y.toFixed(1)+'" width="'+bw.toFixed(1)+'" height="'+Math.max(2,(sc(mn)-y)).toFixed(1)+'" rx="5" fill="'+(b.now?'var(--accent2)':'var(--accent)')+'" opacity="'+(b.now?'.55':'.9')+'"/>'
    +'<text x="'+(x+bw/2).toFixed(1)+'" y="'+(y-14).toFixed(1)+'" class="ct cv" text-anchor="middle">'+kfmt(b.v)+'</text>'
    +(df!=null?'<text x="'+(x+bw/2).toFixed(1)+'" y="'+(y-3).toFixed(1)+'" class="ct '+(df>=0?'cpos':'cneg')+'" text-anchor="middle">'+(df>=0?'+':'')+kfmt(df)+'</text>':'')
    +'<text x="'+(x+bw/2).toFixed(1)+'" y="'+(H-4)+'" class="ct" text-anchor="middle">'+b.l+'</text>'}).join('')+'</svg>'}
/* Rücklage pro Einheit (früher in der Objekt-Akte) */
function resUnits(){const P=S.props.map(p=>({p,U:S.units.filter(u=>u.propertyId===p.id&&+u.puffer>0)})).filter(x=>x.U.length);
  if(!P.length)return '<p class="hint">Wie viel jede Einheit im Monat zurücklegt, trägst du beim Bearbeiten der Einheit ein.</p>';
  const all=P.reduce((s,x)=>s+x.U.reduce((a,u)=>a+(+u.puffer),0),0);
  return '<section class="card"><h3>Rücklage pro Einheit</h3>'+P.map(x=>'<div class="elist"><div class="erow sub"><span><b>'+esc(x.p.name)+'</b></span><span class="num">'+eur(x.U.reduce((a,u)=>a+(+u.puffer),0))+' / Monat</span></div>'+x.U.map(u=>'<div class="erow"><span>'+esc(u.name)+'</span><span class="num">'+eur(+u.puffer)+'</span></div>').join('')+'</div>').join('')+'<div class="kvs"><div class="kv"><span>Zusammen im Jahr</span><b class="num">'+eur(all*12)+'</b></div></div></section>'}
/* Kündigung */
function cancelDlg(id){const u=unitOf(id);if(!u)return;const c=u.cancel||{},T=todayISO();
  let def=u.end;if(!def){const n=+u.noticeMonths||3,ce=u.contractEnd&&curEnd(Object.assign({},u,{end:''}));def=c.by==='mieter'||!ce?addMonth(monthOf(T),n):ce.slice(0,7)}
  modal('<h3>Kündigung · '+esc(unitLabel(u))+'</h3><p class="hint">'+esc(u.tenant||'Kein Mieter')+'</p><label>Wer hat gekündigt?<select id="f-cby"><option value="mieter"'+sel(c.by!=='ich'&&c.by!=='beide')+'>Der Mieter</option><option value="ich"'+sel(c.by==='ich')+'>Ich (Vermieter)</option><option value="beide"'+sel(c.by==='beide')+'>Beide (einvernehmlich)</option></select></label><div class="grid2"><label>Kündigung am<input id="f-cdate" type="date" value="'+esc(c.date||T)+'"></label><label>Auszug / Mietende<input id="f-cend" type="month" value="'+esc(def)+'"></label></div><p class="hint">Ab dem Monat danach erwartet die App keine Miete mehr. Vor dem Auszug erinnert sie an Übergabe, Zählerstände und Kaution.</p><div class="mact">'+(u.end?'<button class="danger" data-act="cancelUndo" data-id="'+id+'">Kündigung zurücknehmen</button>':'')+'<button data-act="close">Abbrechen</button><button class="primary" data-act="cancelSave" data-id="'+id+'">Speichern</button></div>')}
/* Vertrag aus der Objekt-Akte hochladen: Einheit selbst erkennen */
function ctrGuess(text,o){const T=' '+nrm(text).replace(/[^a-z0-9.]+/g,' ')+' ',ap=akteP(),ORD={1:'prv',2:'drug',3:'tre[cć]',4:'[cč]etvrt'};let best=null,bs=0,tie=false;
  S.units.forEach(u=>{let s=0;const tk=x=>nrm(x||'').split(/[^a-z0-9]+/).filter(w=>w.length>=4);
    tk(u.tenant).forEach(w=>{if(T.includes(' '+w))s+=4});if(o&&o.tenant&&u.tenant&&tk(o.tenant).some(w=>tk(u.tenant).includes(w)))s+=4;
    const un=nrm(u.name),m=un.match(/(\d)\s*\.?\s*(kat|stock|og|etage)/);
    if(m){const n=+m[1];if(new RegExp(' '+n+' ?\\. ?(kat|katu|kata|stock|og|etage)').test(T)||(ORD[n]&&new RegExp(' '+ORD[n]+'\\w* kat').test(T)))s+=3}
    else tk(u.name).forEach(w=>{if(T.includes(' '+w.slice(0,6)))s+=3});
    const p=propOf(u.propertyId);if(p)tk(p.name+' '+(p.address||'')).forEach(w=>{if(T.includes(' '+w.slice(0,6)))s+=1});
    if(p&&ap&&p.id===ap.id)s+=0.5;
    if(s>bs){bs=s;best=u;tie=false}else if(s===bs&&s>0)tie=true});
  return bs>=3&&!tie?best:null}
function akteUp(){const inp=document.createElement('input');inp.type='file';inp.accept='application/pdf,image/*';inp.multiple=true;
  inp.onchange=async()=>{const F=[...inp.files];if(!F.length)return;const pdf=F.find(x=>/pdf/i.test(x.type)||/\.pdf$/i.test(x.name));let o=null,g=null;
    if(pdf){toast('Vertrag wird gelesen …');try{const t=await ctrText(pdf).catch(()=>'');o=await ctrParseAI(t,pdf);g=ctrGuess(t,o)}catch(e){o=null}}
    const ap=akteP(),fb=g||S.units.find(u=>ap&&u.propertyId===ap.id)||S.units[0];if(!fb){toast('Lege zuerst eine Einheit an.');return}
    const title='Mietvertrag'+(o&&o.start?' '+o.start.slice(0,4):'');
    if(g&&o&&Object.keys(o).filter(k=>k!=='notar').length){ctrAuto(g.id,F,o,title);return}
    docPick(fb.id,{files:F,ctr:o||{},guess:!!g,title})};
  inp.click()}
/* Papierkorb (5 Tage) */
function trashPush(kind,item){S.trash=(S.trash||[]).filter(x=>Date.now()-x.at<5*864e5);S.trash.push({id:uid(),kind,at:Date.now(),item:JSON.parse(JSON.stringify(item))})}
function trashHtml(){const L=(S.trash||[]).filter(x=>Date.now()-x.at<5*864e5);if(!L.length)return '';
  return '<div class="rgh">Papierkorb · 5 Tage</div><div class="elist trash">'+L.slice().reverse().map(x=>'<div class="erow"><span><b>'+esc(x.item.title||'')+'</b><small>'+(x.item.date?'Termin '+dfmt(x.item.date)+' · ':'')+'entfernt '+dfmt(new Date(x.at).toISOString().slice(0,10))+'</small></span><button class="small" data-act="trashBack" data-id="'+x.id+'">Wiederherstellen</button></div>').join('')+'</div>'}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act,id=b.dataset.id;
  if(a==='hchart'){const o=['l'];if(accsVis().length>1)o.push('k');o.push('y');const i=o.indexOf(ui.hchart||'l');ui.hchart=o[(i+1)%o.length];saveUi();render()}
  else if(a==='akteUp')akteUp();
  else if(a==='cancelDlg')cancelDlg(id);
  else if(a==='cancelSave'){const u=unitOf(id),m=$('#f-cend').value;if(!/^\d{4}-\d{2}$/.test(m)){toast('Bitte den Monat des Auszugs wählen.');return}u.end=m;u.cancel={by:$('#f-cby').value,date:$('#f-cdate').value||todayISO()};closeModal();save();render();toast('Gekündigt zum '+dfmt(curEnd(u))+'.')}
  else if(a==='cancelUndo'){const u=unitOf(id);ask('Kündigung für '+unitLabel(u)+' zurücknehmen? Der Vertrag läuft dann normal weiter.','Zurücknehmen',()=>{u.end='';delete u.cancel;save();render()})}
  else if(a==='trashBack'){const x=(S.trash||[]).find(t=>t.id===id);if(!x)return;if(x.kind==='rem'){S.reminders=(S.reminders||[]).filter(r=>r.id!==x.item.id);S.reminders.push(x.item)}S.trash=S.trash.filter(t=>t.id!==id);save();render();toast('Wiederhergestellt.')}
});
document.addEventListener('change',e=>{const t=e.target;if(t&&t.id==='f-dunit'&&docPick.pending){const u=unitOf(t.value);if(u&&$('#ctrbox'))$('#ctrbox').innerHTML=docPick.pending.ctr&&Object.keys(docPick.pending.ctr).length?ctrBox(u,docPick.pending.ctr):''}});
I18N.push(['Jahresstände zum 31.12.','Year-end balances (31 Dec)','Stanja na 31.12.'],['Verlauf','History','Povijest'],['Jahre','Years','Godine'],['Heute','Today','Danas'],['Rücklage pro Einheit','Reserve per unit','Pričuva po jedinici'],['{n} / Monat','{n} / month','{n} / mjesečno'],
['Wie viel jede Einheit im Monat zurücklegt, trägst du beim Bearbeiten der Einheit ein.','You enter how much each unit sets aside per month when editing the unit.','Koliko svaka jedinica mjesečno odvaja upisuješ kod uređivanja jedinice.'],
['Kündigung · {n}','Notice · {n}','Otkaz · {n}'],['Wer hat gekündigt?','Who gave notice?','Tko je otkazao?'],['Der Mieter','The tenant','Najmoprimac'],['Ich (Vermieter)','Me (landlord)','Ja (najmodavac)'],['Beide (einvernehmlich)','Both (mutual)','Obje strane (sporazumno)'],['Kündigung am','Notice given on','Otkaz dan'],['Auszug / Mietende','Move-out / end of lease','Iseljenje / kraj najma'],
['Ab dem Monat danach erwartet die App keine Miete mehr. Vor dem Auszug erinnert sie an Übergabe, Zählerstände und Kaution.','From the following month the app expects no rent. Before move-out it reminds you of handover, meter readings and deposit.','Od sljedećeg mjeseca aplikacija ne očekuje najamninu. Prije iseljenja podsjeća na primopredaju, brojila i polog.'],
['Kündigung zurücknehmen','Withdraw notice','Povuci otkaz'],['Zurücknehmen','Withdraw','Povuci'],['Gekündigt','Notice given','Otkazano'],['Kündigung ändern','Change notice','Promijeni otkaz'],['gekündigt','notice given','otkazano'],['frei','vacant','slobodno'],['Auszug','Move-out','Iseljenje'],['Vertrag öffnen','Open contract','Otvori ugovor'],['Vertrag hochladen','Upload contract','Učitaj ugovor'],
['Für welche Einheit?','For which unit?','Za koju jedinicu?'],['Die App hat die Einheit am Vertrag erkannt. Bitte kurz prüfen.','The app recognised the unit from the contract. Please check.','Aplikacija je prepoznala jedinicu iz ugovora. Molim provjeri.'],['Die Einheit war im Vertrag nicht eindeutig. Bitte wählen.','The unit was not clear from the contract. Please choose.','Jedinica nije jasna iz ugovora. Molim odaberi.'],
['Auszug {n}','Move-out {n}','Iseljenje {n}'],['Übergabe, Zählerstände ablesen, Schlüssel, Kaution prüfen','Handover, read meters, keys, check deposit','Primopredaja, očitati brojila, ključevi, provjeriti polog'],
['Papierkorb · 5 Tage','Bin · 5 days','Koš · 5 dana'],['Wiederherstellen','Restore','Vrati'],['Wiederhergestellt.','Restored.','Vraćeno.'],['Abhaken','Tick off','Označi'],['„{n}“ als erledigt abhaken?','Tick off “{n}” as done?','Označiti „{n}” kao obavljeno?'],['Erinnerung „{n}“ wirklich löschen?','Really delete reminder “{n}”?','Stvarno obrisati podsjetnik „{n}”?'],
['Gelöscht. 5 Tage lang im Papierkorb unter Erinnerungen.','Deleted. In the bin under reminders for 5 days.','Obrisano. 5 dana u košu pod podsjetnicima.'],['Erledigt. 5 Tage lang im Papierkorb unter Erinnerungen.','Done. In the bin under reminders for 5 days.','Obavljeno. 5 dana u košu pod podsjetnicima.'],['Vorher: {n}','Before: {n}','Prije: {n}'],['Bitte den Monat des Auszugs wählen.','Please choose the move-out month.','Odaberi mjesec iseljenja.'],['Gekündigt zum {n}.','Notice given, ends {n}.','Otkazano do {n}.']);
I18N.push(['Erinnerungen','Reminders','Podsjetnici']);
I18N.push(['PDF oder Foto · die App erkennt die Einheit','PDF or photo · the app detects the unit','PDF ili fotografija · aplikacija prepoznaje jedinicu']);

/* Vertrag ohne Rückfragen speichern, danach Zusammenfassung mit Rückgängig */
var ctrLast=null;
async function ctrAuto(unitId,F,o,title){const u=unitOf(unitId);if(!u)return;const snap=JSON.parse(JSON.stringify(u)),done=[];
  CTR_F.forEach(([k,l,f])=>{if(o[k]&&!ctrSame(u,k,o[k])){done.push(l+': '+f(o[k]));}});
  /* gleiche Logik wie beim Abhaken, nur ohne Abfrage */
  docPick.pending={unitId,files:F,ctr:o};ctrApply(unitId,CTR_F.filter(([k])=>o[k]&&!ctrSame(u,k,o[k])).map(([k])=>k));
  if(o.notar){if(u.notar!=='ja')done.push('Beim Notar beglaubigt');u.notar='ja';if(u.rpo==='open')delete u.rpo}
  const rpo=o.notar?'ok':(u.rpo==='open'?'open':'ok'),ids=[];toast('Wird verschlüsselt gespeichert …');
  for(const f of F){try{const {buf,type}=await docShrink(f);if(buf.length>5*1048576){toast(f.name+' ist größer als 5 MB.');continue}const id=uid();await docPut(id,buf);S.docs=S.docs||[];S.docs.push({id,unitId,title:F.length>1?title+' ('+(ids.length+1)+')':title,name:f.name,type,size:buf.length,date:o.start||todayISO(),rpo});ids.push(id)}catch(e){toast('Speichern fehlgeschlagen: bitte erneut versuchen.')}}
  docPick.pending=null;save();render();ctrLast={unitId,snap,ids,F,o,title};
  modal('<h3>Vertrag gespeichert</h3><p class="hint ok">Bei „'+esc(unitLabel(u))+'“ abgelegt.</p>'+(done.length?'<div class="kvs">'+done.map(x=>'<div class="kv"><span>'+esc(x)+'</span><b class="pos">✓</b></div>').join('')+'</div>':'<p class="hint">Die Angaben standen schon so in der App.</p>')
    +(o.notar?'<p class="hint">Der Vertrag ist beim Notar beglaubigt. Der Notar meldet ihn selbst an die Porezna, du musst nichts einreichen.</p>'
      :'<label class="mgr"><input type="checkbox" id="f-arpo"'+(u.rpo==='open'?' checked':'')+'><span class="it"><strong>Noch nicht bei der Porezna gemeldet</strong><small>Nur ankreuzen, wenn du den Vertrag selbst einreichen musst (nicht beglaubigt). Dann erinnert die App dich.</small></span></label>')
    +'<div class="mact"><button data-act="ctrUndo">Rückgängig</button><button data-act="ctrOther">Andere Einheit</button><button class="primary" data-act="ctrOk">Fertig</button></div>')}
async function ctrUndo(){const c=ctrLast;if(!c)return;const i=S.units.findIndex(x=>x.id===c.unitId);if(i>=0)S.units[i]=c.snap;
  for(const id of c.ids){try{if(loggedIn())await fetch(SRV+'/file/'+id,{method:'DELETE',headers:{Authorization:'Bearer '+acct.token}});else{const db=await idb();await new Promise(r=>{const t=db.transaction(KV,'readwrite');t.objectStore(KV).delete('doc:'+id);t.oncomplete=r;t.onerror=r})}}catch(e){}}
  S.docs=(S.docs||[]).filter(d=>!c.ids.includes(d.id));ctrLast=null;save();render();winRefresh()}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;
  if(a==='ctrOk'){const c=ctrLast,cb=$('#f-arpo');if(c&&cb){const u=unitOf(c.unitId);if(cb.checked){u.rpo='open';S.docs.filter(d=>c.ids.includes(d.id)).forEach(d=>d.rpo='open')}else if(u.rpo==='open')delete u.rpo;save();render()}ctrLast=null;closeModal()}
  else if(a==='ctrUndo'){closeModal();await ctrUndo();toast('Rückgängig gemacht.')}
  else if(a==='ctrOther'){const c=ctrLast;closeModal();await ctrUndo();if(c)docPick(c.unitId,{files:c.F,ctr:c.o,guess:false,title:c.title})}
});
I18N.push(['Vertrag gespeichert','Contract saved','Ugovor spremljen'],['Bei „{n}“ abgelegt.','Filed under “{n}”.','Spremljeno pod „{n}”.'],['Die Angaben standen schon so in der App.','The details were already in the app.','Podaci su već bili u aplikaciji.'],['Beim Notar beglaubigt','Notarised','Ovjeren kod bilježnika'],
['Der Vertrag ist beim Notar beglaubigt. Der Notar meldet ihn selbst an die Porezna, du musst nichts einreichen.','The contract is notarised. The notary reports it to the tax office, you do not need to submit anything.','Ugovor je ovjeren kod javnog bilježnika. Bilježnik ga sam dostavlja Poreznoj upravi, ne moraš ništa predavati.'],
['Noch nicht bei der Porezna gemeldet','Not yet reported to the tax office','Još nije prijavljeno Poreznoj'],['Nur ankreuzen, wenn du den Vertrag selbst einreichen musst (nicht beglaubigt). Dann erinnert die App dich.','Only tick if you must submit the contract yourself (not notarised). The app will remind you.','Označi samo ako ugovor moraš sam predati (nije ovjeren). Aplikacija će te podsjetiti.'],
['Rückgängig','Undo','Poništi'],['Andere Einheit','Other unit','Druga jedinica'],['Fertig','Done','Gotovo'],['Rückgängig gemacht.','Undone.','Poništeno.']);

/* ---------- 1.19.2: Löschliste über alle Geräte, Doppelte aufräumen ---------- */
function goneMerge(a,b){const o=Object.assign({},a||{});Object.entries(b||{}).forEach(([k,v])=>{if(o[k]==null||Math.abs(v)>Math.abs(o[k]))o[k]=v});
  const lim=Date.now()-180*864e5;Object.keys(o).forEach(k=>{if(Math.abs(o[k])<lim)delete o[k]});return o}
var goneSnap=null,goneRef=null;
function goneIds(s){const m={};ARR_KEYS.forEach(k=>(s[k]||[]).forEach(x=>{if(x&&x.id)m[x.id]=x.ik||1}));return m}
function goneTrack(){if(!S)return;const now=goneIds(S);if(goneRef!==S||!goneSnap){goneRef=S;goneSnap=now;return}
  const G=S.gone=S.gone||{},t=Date.now();
  Object.keys(goneSnap).forEach(id=>{if(!now[id]){G[id]=t;if(goneSnap[id]!==1)G['ik:'+goneSnap[id]]=t}});
  Object.keys(now).forEach(id=>{if(G[id]>0){G[id]=-t;if(now[id]!==1)G['ik:'+now[id]]=-t}});
  goneSnap=now}
{const _ds3=doSave;doSave=async function(){try{goneTrack()}catch(e){}return _ds3()}}
/* Doppelte finden */
const DEV_SYN=[['wasserpumpe','pumpazavodu','pumpa'],['neuedusche','novitus','dusche','tus'],['uberdachungnadstresnica','uberdachung','nadstresnica'],['spulmaschine','perilicaposuda','geschirrspuler'],['kuhlschrank','hladnjak','frizider'],['waschmaschine','perilicarublja','vesmasina'],['boiler','bojler'],['kochfeld','ploca','ploča'],['ofen','pecnica'],['smartlockschlussel','smartlock']];
function devKey(n){const k=nkey(n).replace(/\d+/g,'');for(const g of DEV_SYN)if(g.includes(k))return g[0];return k}
const FIX_KEY=t=>nkey(t).replace(/service/g,'servis').replace(/gerate/g,'');
function dupFind(){const out=[],seen=new Set(),add=(k,x,why,label)=>{if(seen.has(x.id))return;seen.add(x.id);out.push({k,id:x.id,why,label})};
  const U=new Set(S.units.map(u=>u.id)),P=new Set(S.props.map(p=>p.id));
  (S.devices||[]).forEach(d=>{if(!U.has(d.unitId))add('devices',d,'Einheit gibt es nicht mehr',d.name+' ('+(d.year||'')+')')});
  const byU={};(S.devices||[]).filter(d=>U.has(d.unitId)).forEach(d=>{const k=d.unitId+'|'+devKey(d.name);if(byU[k])add('devices',d,'doppelt zu „'+byU[k].name+'“ in derselben Wohnung'+(byU[k].year?' ('+byU[k].year+')':''),unitLabel(unitOf(d.unitId))+': '+d.name);else byU[k]=d});
  const byF={};(S.fixcosts||[]).forEach(f=>{const k=f.propertyId+'|'+FIX_KEY(f.title);if(!P.has(f.propertyId))add('fixcosts',f,'Objekt gibt es nicht mehr',f.title);else if(byF[k])add('fixcosts',f,'doppelt zu „'+byF[k].title+'“',(propOf(f.propertyId)||{}).name+': '+f.title);else byF[k]=f});
  const byM={};(S.meterDevs||[]).forEach(m=>{const num=String(m.number||'').replace(/\D/g,''),ks=[num&&m.propertyId+'|n|'+num,m.omm&&m.propertyId+'|o|'+m.omm,m.propertyId+'|'+m.kind+'|'+nkey(m.place||'')].filter(Boolean);const hit=ks.map(k=>byM[k]).find(Boolean);
    if(hit)add('meterDevs',m,'doppelt zu „'+hit.kind+' '+(hit.place||'')+'“',m.kind+' '+(m.place||''));else ks.forEach(k=>byM[k]=m);
    if(!hit&&!num&&!m.omm&&!m.code&&!(m.readings||[]).length&&/Nummer noch nicht eingetragen/.test(m.note||''))add('meterDevs',m,'leerer Zwischenzähler aus der Excel-Übernahme',m.kind+' '+(m.place||''))});
  const byP={};(S.plans||[]).forEach(x=>{const k=x.propertyId+'|'+nkey(x.title);if(byP[k])add('plans',x,'doppelt',x.title);else byP[k]=x});
  const byR={};(S.repairs||[]).forEach(x=>{const k=x.propertyId+'|'+(x.unitId||'')+'|'+x.date+'|'+nkey(x.title);if(byR[k])add('repairs',x,'doppelt',x.title);else byR[k]=x});
  const byN={};(S.notes||[]).forEach(x=>{const k=nkey(x.title)+'|'+nkey(x.text||'').slice(0,80);if(byN[k])add('notes',x,'doppelt',x.title);else byN[k]=x});
  return out}
const ONE_FIX=['spkzj6yy','qib90q32'];/* Wartungs-Erinnerung: vom Nutzer gelöscht, kam durch den Abgleich zurück */
function dupDlg(auto){const L=dupFind();(S.fixcosts||[]).filter(f=>ONE_FIX.includes(f.id)&&!L.some(x=>x.id===f.id)).forEach(f=>L.push({k:'fixcosts',id:f.id,why:'von dir gelöscht, kam durch den Abgleich zurück',label:(propOf(f.propertyId)||{}).name+': '+f.title}));
  if(!L.length){if(!auto)toast('Nichts Doppeltes gefunden.');return false}
  const NM={devices:'Gekaufte Geräte',fixcosts:'Fixkosten',meterDevs:'Zähler',plans:'Modernisierung',repairs:'Reparaturen',notes:'Notizen'};
  modal('<h3>Doppelte aufräumen</h3><p class="hint">Diese Einträge sind doppelt oder hängen an nichts mehr. Haken weg bei allem, was bleiben soll.</p>'
    +Object.keys(NM).filter(k=>L.some(x=>x.k===k)).map(k=>'<h4 class="mgh">'+NM[k]+'</h4><div class="mgl">'+L.filter(x=>x.k===k).map(x=>'<label class="mgr"><input type="checkbox" data-dup="'+x.k+':'+x.id+'" checked><span class="it"><strong>'+esc(x.label)+'</strong><small>'+esc(x.why)+'</small></span></label>').join('')+'</div>').join('')
    +'<div class="mact"><button data-act="dupLater">Später</button><button class="primary" data-act="dupGo">'+zahl(L.length,'Eintrag','Einträge')+' löschen</button></div>');return true}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;
  if(a==='dupDlg')dupDlg();
  else if(a==='dupLater'){closeModal()}
  else if(a==='dupGo'){let n=0;document.querySelectorAll('#modal [data-dup]').forEach(c=>{if(!c.checked)return;const [k,id]=c.dataset.dup.split(':');const L=S[k]||[],i=L.findIndex(x=>x.id===id);if(i>=0){L.splice(i,1);n++}});
    S.settings=S.settings||{};S.settings.dup1192=true;closeModal();save();render();toast(n?zahl(n,'Eintrag','Einträge')+' gelöscht. '+(n===1?'Er bleibt':'Sie bleiben')+' jetzt auf allen Geräten weg.':'Nichts gelöscht.')}
});
setTimeout(function dupAuto(){try{if(!S||locked||authOpen||document.getElementById('modal')&&!document.getElementById('modal').hidden){return setTimeout(dupAuto,4000)}
  if(!(S.settings&&S.settings.dup1192)){if(!dupDlg(true)){S.settings=S.settings||{};S.settings.dup1192=true;save()}}}catch(e){}},6000);
I18N.push(['Doppelte aufräumen','Clean up duplicates','Očisti duplikate'],['Diese Einträge sind doppelt oder hängen an nichts mehr. Haken weg bei allem, was bleiben soll.','These entries are duplicates or no longer belong to anything. Untick anything that should stay.','Ovi unosi su dvostruki ili više ne pripadaju ničemu. Makni kvačicu kod svega što treba ostati.'],['Später','Later','Kasnije'],['{n} Einträge löschen','Delete {n} entries','Obriši {n} unosa'],['Nichts Doppeltes gefunden.','No duplicates found.','Nema duplikata.'],['Einheit gibt es nicht mehr','Unit no longer exists','Jedinica više ne postoji'],['Objekt gibt es nicht mehr','Property no longer exists','Objekt više ne postoji'],['leerer Zwischenzähler aus der Excel-Übernahme','empty sub-meter from the Excel import','prazno međubrojilo iz Excel uvoza'],['von dir gelöscht, kam durch den Abgleich zurück','deleted by you, came back via sync','obrisano, ali vratilo se sinkronizacijom'],['{n} Einträge gelöscht. Sie bleiben jetzt auf allen Geräten weg.','{n} entries deleted. They now stay deleted on all devices.','Obrisano {n} unosa. Sada ostaju izbrisani na svim uređajima.'],['Doppelte suchen','Find duplicates','Traži duplikate'],['Doppelte Einträge finden und löschen','Find and delete duplicate entries','Pronađi i obriši dvostruke unose'],['endet','ends','završava']);

/* ---------- 1.20: Bereiche (Firma/Privat/Immobilien), Firma-Seite, Marktwert, Konto-Monate, Installieren ---------- */
const AREAS={immo:'Immobilien',firma:'Firma',privat:'Privat',krypto:'Krypto'};
const AREA_C={immo:'immo',firma:'firma',privat:'priv',krypto:'kry'};
const firmaOn=()=>!(S&&S.settings&&S.settings.firma===false);
function accArea(a){if(a&&a.area&&AREAS[a.area])return a.area;if(!a)return 'privat';if(a.type==='krypto')return 'krypto';const n=(a.name||'')+' '+(a.note||'');
  if(/\bdkb\b|kreditbank/i.test(n))return 'firma';if(/miet|najam|immobil|nekretn/i.test(n))return 'immo';return 'privat'}
const firmaKw=()=>((S&&S.settings&&S.settings.firmaKw)||'vodafone').split(',').map(x=>x.trim()).filter(Boolean);
const billHit=(b,L)=>{const h=[b.payee,b.subject,b.from,b.email].join(' ').toLowerCase();return L.find(w=>h.includes(w.toLowerCase()))||''};
const billKw=b=>billHit(b,firmaKw());
function billArea(b){return b.area||(billKw(b)?'firma':'privat')}
/* Absenderliste ändern. Wer schon vorher drinstand, bucht sicher per Lastschrift ab. Neue Absender zählen nur als Lastschrift, wenn es in der Rechnung steht */
function firmaKwSet(v){S.settings=S.settings||{};if(!S.settings.debitKw)S.settings.debitKw=firmaKw();S.settings.firmaKw=v}
const debitKw=()=>(S.settings&&S.settings.debitKw)||firmaKw();
/* Kurzname des Absenders: rechnung@musterfirma.de → „musterfirma“, kurze Namen mit Endung (abc.de), bei Gmail, GMX & Co. die ganze Adresse */
const MAILHOST=/^(gmail|googlemail|gmx|web|outlook|hotmail|live|yahoo|t-online|icloud|me|aol|freenet|proton|protonmail)$/;
function billDom(b){const P=(String(b.email||'').split('@')[1]||'').toLowerCase().split('.');P.pop();while(P.length>1&&/^(co|com|net|org)$/.test(P[P.length-1]))P.pop();return P.pop()||''}
function billWord(b){const d=billDom(b),e=String(b.email||'').toLowerCase(),h=e.split('@')[1]||'';return !h?'':MAILHOST.test(d)?e:d.length>=5?d:h.slice(Math.max(0,h.lastIndexOf(d+'.')))}

/* Übersicht: Bereiche als kleine Felder */
function areaChips(){const A=accsVis(),sum=k=>A.filter(a=>accArea(a)===k).reduce((s,a)=>s+((accValue(a)||{}).value||0),0),has=k=>A.some(a=>accArea(a)===k);
  const T=todayISO(),m=monthOf(T);let rs='';
  if(immoOn()){const R=S.units.map(u=>rentStatus(u,m,S.txs,T)).filter(x=>x&&x.st!=='none');if(R.length)rs='Miete '+MON3[+m.slice(5)-1]+': '+R.filter(x=>x.st==='paid'||x.st==='over').length+' von '+R.length+' da'}
  const nm=k=>A.filter(a=>accArea(a)===k).map(a=>a.name).slice(0,2).join(', ');
  const L=['immo','firma','privat','krypto'].filter(has);if(!L.length)return '';
  return '<div class="areas">'+L.map(k=>'<a class="area" href="'+(k==='firma'&&firmaOn()?'#firma':k==='immo'&&immoOn()?'#immo':k==='privat'?'#privat':'#konten')+'"><span><i style="background:var(--c-'+AREA_C[k]+')"></i>'+AREAS[k]+'</span><b>'+eur(Math.round(sum(k)))+'</b><small>'+esc(k==='immo'&&rs?rs:nm(k))+'</small></a>').join('')+'</div>'}

/* App installieren */
var INSTALL_EV=null;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();INSTALL_EV=e;try{if(S&&!locked)render()}catch(x){}});
window.addEventListener('appinstalled',()=>{INSTALL_EV=null;try{toast('App installiert. Du findest sie jetzt auf dem Startbildschirm.');render()}catch(x){}});
const isStandalone=()=>{try{return matchMedia('(display-mode: standalone)').matches||matchMedia('(display-mode: fullscreen)').matches||navigator.standalone===true}catch(e){return false}};
const isIOS=()=>/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
function installCard(force){if(isStandalone())return '';if(!force&&S.settings&&S.settings.instHide)return '';if(!force&&!INSTALL_EV&&!isIOS())return '';
  return '<div class="instb"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="3"/><path d="M12 7v7M9 11l3 3 3-3M10 18h4"/></svg><span class="it"><b>App installieren</b><small>Dann startet DJ Capital wie jede andere App, ohne Browser und ohne Lesezeichen.</small></span><button class="small primary" data-act="install">Installieren</button>'+(force?'':'<button class="ic" data-act="instHide" aria-label="Hinweis ausblenden">×</button>')+'</div>'}
async function installNow(){if(INSTALL_EV){const e=INSTALL_EV;INSTALL_EV=null;try{e.prompt();const r=await e.userChoice;if(r&&r.outcome!=='accepted')INSTALL_EV=e}catch(x){}render();return}
  const ios=isIOS(),sam=/SamsungBrowser/i.test(navigator.userAgent);
  modal('<div class="mhead"><div><h3>App installieren</h3><small>Einmalig, dauert ein paar Sekunden</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div>'
    +'<ol class="howto">'+(ios?'<li>Unten in Safari auf <b>Teilen</b> tippen (Quadrat mit Pfeil nach oben).</li><li><b>Zum Home-Bildschirm</b> wählen.</li><li>Oben rechts <b>Hinzufügen</b>.</li>'
      :sam?'<li>Unten rechts das <b>Menü</b> (☰) öffnen.</li><li><b>Seite hinzufügen zu</b> → <b>Startbildschirm</b>.</li><li>Mit <b>Hinzufügen</b> bestätigen.</li>'
      :'<li>Oben rechts im Browser das Menü <b>⋮</b> öffnen.</li><li><b>App installieren</b> oder <b>Zum Startbildschirm hinzufügen</b> wählen.</li><li>Mit <b>Installieren</b> bestätigen.</li><li>Am PC (Chrome oder Edge) geht es auch über das Symbol rechts in der Adressleiste.</li>')
    +'</ol><p class="hint">Danach öffnest du DJ Capital über das Symbol auf dem Startbildschirm. Deine Daten bleiben dieselben.</p>')}
{const _vM=vMehr;vMehr=function(){const h=_vM();return mehrSub()?h:installCard(true)+h}}

/* Marktwert: eingetragen oder geschätzt aus amtlichen Durchschnittspreisen (eNekretnine) */
const MPRICE=[
  [/\bpula\b|\bpola\b/i,2401,'Grad Pula, Izvješće o tržištu nekretnina 2025: Durchschnitt aller verkauften Wohnungen (eNekretnine)','https://www.pula.hr/media/filer_public/a1/56/a156c304-41d9-4705-a8de-023e6850ecb5/izvjesce_o_trzistu_nekretnina_za_2025_godinu.pdf'],
  [/medulin|banjole|premantura|pomer|vinkuran|vintijan/i,2373,'Istarska županija, Izvješće o tržištu nekretnina 2025: Durchschnitt Wohnungen Općina Medulin (eNekretnine)','https://www.istra-istria.hr/hr/izdvojene-stranice/izvjesce-o-trzistu-nekretnina-za-2025-godinu-za-podrucje-istarsk'],
  [/istr|rovinj|pore[čc]|umag|labin|pazin|novigrad|fa[žz]ana|vodnjan|ližnjan|liznjan/i,2866,'Istarska županija, Izvješće o tržištu nekretnina 2025: Durchschnitt Wohnungen in Istrien (eNekretnine)','https://www.istra-istria.hr/hr/izdvojene-stranice/izvjesce-o-trzistu-nekretnina-za-2025-godinu-za-podrucje-istarsk']];
function mprice(p){const h=[p.name,p.address,p.country].join(' ');return MPRICE.find(x=>x[0].test(h))||null}
function pSqm(p){return S.units.filter(u=>u.propertyId===p.id).reduce((s,u)=>s+(+u.sqm||0),0)}
function pEst(p){const m=mprice(p),q=pSqm(p);return m&&q?Math.round(q*m[1]/1000)*1000:0}
function pval(p){return +p.value||pEst(p)||0}
function mvalBtn(p){const v=+p.value,e=pEst(p),m=mprice(p);
  if(v)return '<button class="mval" data-act="editProp" data-id="'+p.id+'"><span>Marktwert'+(p.valueDate?' ('+monthLabel(p.valueDate)+')':'')+'</span><b>'+eur(v)+'</b><span aria-hidden="true">✎</span></button>';
  if(e)return '<button class="mval" data-act="editProp" data-id="'+p.id+'"><span>Marktwert geschätzt<br><small>'+String(pSqm(p)).replace('.',',')+' m² × '+eur(m[1])+'/m²</small></span><b>'+eur(e)+'</b><span aria-hidden="true">✎</span></button>';
  return '<button class="mval" data-act="editProp" data-id="'+p.id+'"><span>'+(m?'Für die Schätzung fehlen die m² der Wohnungen. Oder trag den Marktwert selbst ein.':'Heutigen Marktwert eintragen')+'</span><span aria-hidden="true">✎</span></button>'}
{const _ep=editProp;editProp=function(id){_ep(id);const p=id&&propOf(id);if(!p)return;const m=mprice(p),e=pEst(p),inp=$('#f-pval');if(!inp)return;
  const lab=inp.closest('.grid2');if(!lab)return;const h=document.createElement('p');h.className='hint';
  h.innerHTML=e?'Schätzung: '+esc(String(pSqm(p)).replace('.',','))+' m² × '+eur(m[1])+'/m² = <b>'+eur(e)+'</b>. Quelle: <a href="'+m[3]+'" target="_blank" rel="noopener">'+esc(m[2])+'</a>. Das sind echte Kaufpreise, der Durchschnitt über alle Lagen und Zustände. Kennst du einen besseren Wert, trag ihn oben ein. Leer lassen = Schätzung verwenden.'
    :m?'Trägst du bei den Wohnungen die m² ein, schätzt die App den Wert mit '+eur(m[1])+'/m² (<a href="'+m[3]+'" target="_blank" rel="noopener">'+esc(m[2])+'</a>).':'Für diesen Ort hat die App keine amtlichen Durchschnittspreise. Trag den Wert selbst ein, z. B. aus einer Maklerschätzung.';
  lab.after(h);if(e&&!inp.value)inp.placeholder='leer = Schätzung '+eur(e)}}

/* Konto: Monate antippen zeigt die Umsätze, kein Tastatur-Fokus beim Öffnen */
var ACC_MON={};
{const _ad=accDetail;accDetail=function(id,mon){const a=accOf(id);if(!a)return;modal.nofocus=true;_ad(id);const box=$('#modal .mbox');if(!box)return;
  const T=todayISO(),cur=monthOf(T),M=[];for(let i=11;i>=0;i--)M.push(addMonth(cur,-i));
  const tx=S.txs.filter(t=>t.accountId===a.id&&t.type!=='ignore');
  const end=ym=>{const [y,m]=ym.split('-').map(Number);const d=new Date(Date.UTC(y,m,0)).toISOString().slice(0,10);return d>T?T:d};
  const bal=M.map(ym=>(a.history||[]).some(h=>h.date<=end(ym))?accValueAt(a,end(ym)):null);
  const hasTx=new Set(tx.map(t=>monthOf(t.date)));
  if(!tx.length&&bal.every(v=>v==null))return;
  let sel=mon||ACC_MON[id];if(!sel||!M.includes(sel)){sel=M.slice().reverse().find(m=>hasTx.has(m))||cur}ACC_MON[id]=sel;
  const BV=bal.filter(v=>v!=null),mx=BV.length?Math.max(...BV):1,mn=BV.length?Math.min(...BV):0,hh=v=>v==null?3:mx===mn?60:18+82*(v-mn)/(mx-mn);
  const L=tx.filter(t=>monthOf(t.date)===sel).sort((x,y)=>y.date.localeCompare(x.date));
  const inc=L.filter(t=>t.amount>0).reduce((s,t)=>s+t.amount,0),out=-L.filter(t=>t.amount<0).reduce((s,t)=>s+t.amount,0);
  const sec=document.createElement('div');
  sec.innerHTML='<div class="mcols" role="tablist" aria-label="Monate">'+M.map((ym,i)=>'<button role="tab" data-act="accMon" data-id="'+a.id+'" data-v="'+ym+'"'+(ym===sel?' class="on" aria-selected="true"':'')+' title="'+esc(monthLabel(ym)+(bal[i]!=null?': '+eur(bal[i]):''))+'"><i style="height:'+hh(bal[i]).toFixed(1)+'%"></i><span>'+MON3[+ym.slice(5)-1]+'</span></button>').join('')+'</div>'
    +'<div class="h2row"><h3>'+esc(monthLabel(sel))+'</h3><small class="num">'+(L.length?'+'+eur(Math.round(inc))+' / −'+eur(Math.round(out)):'')+'</small></div>'
    +(L.length?'<div class="elist kvs">'+L.map(txRow).join('')+'</div>':'<p class="hint">'+(tx.length?'In diesem Monat gibt es keine Umsätze auf diesem Konto.':'Für dieses Konto sind noch keine Umsätze da. Lade einen Kontoauszug hoch, dann siehst du hier jeden Monat.')+'</p>');
  const head=box.querySelector('.mhead');head.after(...sec.childNodes);
  /* Eingabe für neuen Stand zuklappen */
  const g=box.querySelector('#f-val');if(g){const grid=g.closest('.grid2'),btn=box.querySelector('[data-act="addVal"]');const d=document.createElement('details');d.className='rhelp';d.innerHTML='<summary>Neuen Kontostand eintragen</summary>';grid.before(d);d.append(grid,btn);d.style.display='flex';d.style.flexDirection='column';d.style.gap='10px'}}}

/* Firma */
function fq(){const T=todayISO(),cq=T.slice(0,4)+'-Q'+(Math.floor((+T.slice(5,7)-1)/3)+1),q=ui.fq||cq;/* 1.47.0: vergangene Jahre ohne Quartale */return +q.slice(0,4)<+T.slice(0,4)?q.slice(0,4)+'-J':q}
function qRange(q){const y=q.slice(0,4);if(q.slice(5)==='J')return [y+'-01-01',y+'-12-31'];const n=+q.slice(6),m0=(n-1)*3+1;return [y+'-'+pad(m0)+'-01',y+'-'+pad(m0+2)+'-31']}
function vFirma(){const q=fq(),[d0,d1]=qRange(q),y=+q.slice(0,4),YR=q.slice(5)==='J',n=YR?0:+q.slice(6),PL=YR?'im Jahr '+y:'Q'+n;
  const FA=S.accounts.filter(a=>accArea(a)==='firma'),ids=new Set(FA.map(a=>a.id));
  const L=S.txs.filter(t=>(ids.has(t.accountId)||t.biz)&&t.date>=d0&&t.date<=d1&&t.type!=='ignore'&&t.type!=='loan');
  const isUms=t=>t.amount>0&&(t.type==='open'?isFirmaInc(t):t.type==='income'&&t.category==='Firma');
  const inc=L.filter(isUms).reduce((s,t)=>s+t.amount,0),other=L.filter(t=>t.amount>0&&!isUms(t)).reduce((s,t)=>s+t.amount,0),out=-L.filter(t=>t.amount<0).reduce((s,t)=>s+t.amount,0);
  const qs='<div class="mbar"><button class="ic" data-act="fqStep" data-v="-4" aria-label="Vorjahr">‹</button><strong>'+y+'</strong><button class="ic" data-act="fqStep" data-v="4" aria-label="Nächstes Jahr">›</button></div>'
    +(y<+todayISO().slice(0,4)?'':'<div class="qseg">'+[1,2,3,4].map(i=>'<button data-act="fqSet" data-v="'+y+'-Q'+i+'"'+(i===n?' class="on" aria-pressed="true"':'')+'>Q'+i+'</button>').join('')+'<button data-act="fqSet" data-v="'+y+'-J"'+(YR?' class="on" aria-pressed="true"':'')+'>Jahr</button></div>');
  const acc=FA.length?'<div class="list">'+FA.map(a=>{const v=accValue(a);return '<button class="item bk" style="'+bankStyle(a)[1]+'" data-act="acc" data-id="'+a.id+'"><span class="blg" style="'+bankStyle(a)[2]+'">'+bankStyle(a)[0]+'</span><span class="it"><strong>'+esc(a.name)+'</strong><small>'+(v?'Stand '+dfmt(v.date)+(v.pend?' · inkl. '+eur(v.pend)+' von Hand, Bank hat noch nicht bestätigt':''):'Noch kein Stand')+' · Monate antippen für Umsätze</small></span><span class="ir"><span class="num big">'+eur(v?v.value:0)+'</span></span></button>'}).join('')+'</div>'
    :'<div class="empty">Noch kein Firmenkonto. Öffne unter <a class="lnk" href="#konten">Konten</a> dein Geschäftskonto, tippe auf Bearbeiten und stelle den Bereich auf „Firma“.</div>';
  /* Ausgangsrechnungen: nur Nummer, Datum, Betrag – keine Kundennamen */
  const outInv=L.filter(isUms).sort((a,b)=>b.date.localeCompare(a.date)).map(t=>{const N=invNumbers((t.purpose||'')+' '+(t.name||''));return '<div class="erow"><span><b>'+(N.length?'RN '+esc(N.join(', ')):'Zahlungseingang')+'</b><small>bezahlt am '+dfmt(t.date)+(N.length?'':' · ohne Rechnungsnummer')+'</small></span><span class="num pos">'+eur(t.amount)+'</span></div>'}).join('');
  /* Eingangsrechnungen: Gmail-Rechnungen der Firma + Zahlungen vom Firmenkonto */
  const B=bills().filter(b=>billArea(b)==='firma'&&((b.recv||b.due||'').slice(0,10)>=d0)&&((b.recv||b.due||'').slice(0,10)<=d1)).sort((a,b)=>(b.recv||'').localeCompare(a.recv||''));
  const pay=L.filter(t=>t.amount<0&&!t.biz).sort((a,b)=>b.date.localeCompare(a.date));
  const inBox=(B.length?'<h4 class="mgh">Aus Gmail</h4><div class="elist kvs">'+B.map(b=>{const act=b.status!=='ignored';return '<'+(act?'button class="erow ebtn" data-act="billMore" data-id="'+b.id+'"':'div class="erow"')+'><span><b>'+esc(b.payee||'Rechnung')+'</b><small>'+(b.status==='paid'?'bezahlt am '+dfmt(b.paidDate||b.recv):b.status==='open'?'offen':'erledigt')+' · eingegangen '+dfmt((b.recv||'').slice(0,10))+(filText(b)?' · '+filText(b):'')+'</small></span><span class="num">'+(b.amount!=null?eur(b.amount):'–')+'</span></'+(act?'button':'div')+'>'}).join('')+'</div>':'')
    +(pay.length?'<h4 class="mgh">Bezahlt vom Firmenkonto</h4><div class="elist kvs">'+pay.map(t=>'<div class="erow"><span><b>'+esc(t.name||t.category||'Ausgabe')+'</b><small>'+dfmt(t.date)+(t.category?' · '+esc(t.category):'')+'</small></span><span class="num neg">'+eur(t.amount)+'</span></div>').join('')+'</div>':'');
  return '<div class="h2row"><h2>Firma</h2></div>'+qs
    +(fyData(y)?fyTiles(y):'<section class="fsum"><button data-act="fList" data-v="inc"><span>'+(YR?'Umsatz '+y:'Einnahmen')+' ›</span><b class="num pos">'+eur(Math.round(inc))+'</b></button><button data-act="fList" data-v="out"><span>Ausgaben ›</span><b class="num neg">'+eur(Math.round(out))+'</b></button><button data-act="fList" data-v="res"><span>Ergebnis ›</span><b class="num">'+eur(Math.round(inc-out))+'</b></button></section>'+firmaTaxTiles(y))
    +(other?'<p class="hint">Außerdem auf dem Firmenkonto eingegangen: <b class="num">'+eur(Math.round(other))+'</b> (Erstattungen von Finanzamt und Stadt, Krankenkasse). Das ist kein Umsatz und zählt oben nicht mit.</p>':'')+dupTip('firma')+'<section class="group"><h3 class="gt">Firmenkonto</h3>'+acc+'</section>'
    +'<section class="card"><div class="h2row"><h3>Ausgangsrechnungen '+PL+'</h3><small>'+(outInv?L.filter(isUms).length+' bezahlt':'')+'</small></div>'+(outInv?'<div class="elist kvs">'+outInv+'</div>':'<p class="hint">Keine Zahlungseingänge '+(YR?'in diesem Jahr':'in diesem Quartal')+(FA.length?'':' (kein Firmenkonto zugeordnet)')+'.</p>')+'<p class="hint">An deine Excel-Liste gehen nur Rechnungsnummer, Datum und Betrag, keine Kundennamen. Offene Rechnungen stehen in der Excel-Rechnungsliste.</p></section>'
    +'<section class="card"><div class="h2row"><h3>Eingangsrechnungen '+PL+'</h3></div>'+(inBox||'<p class="hint">Keine Eingangsrechnungen '+(YR?'in diesem Jahr':'in diesem Quartal')+'.</p>')+'</section>'
    +'<section class="card"><h3>Ablage in Google Drive</h3><p class="hint">'+filCard()+'</p><p class="hint">Deine eigenen Rechnungen (z. B. 1305.pdf) kopiert das Skript aus <b>Rechnungen allgemein</b> in den Monat, in dem sie bezahlt wurden (das Original bleibt liegen), z. B. am 14. Oktober bezahlt → <b>Q4 › Oktober</b>. '+((S.inv&&S.inv.url)?'Der Link zur Zahlungsliste ist hinterlegt.':'<span class="neg">Dafür braucht das Skript einmal den Excel-Link (Knopf „Excel-Link eintragen“).</span>')+'</p><div class="form"><button data-act="firmaKw">Absender ändern</button><button data-act="invUrl">'+((S.inv&&S.inv.url)?'Excel-Link ändern':'Excel-Link eintragen')+'</button>'+(mailOn()?'<button data-act="mailReset">Skript neu erstellen</button>':'')+'</div></section>';
}
function fqStep(d){const q=fq(),T=todayISO(),cy=+T.slice(0,4),ny=+q.slice(0,4)+(d>0?1:-1);ui.fq=ny<cy?ny+'-J':ny===cy?(T.slice(0,4)+'-Q'+(Math.floor((+T.slice(5,7)-1)/3)+1)):ny+'-J';render()}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;
  if(a==='accMon'){accDetail(b.dataset.id,b.dataset.v);const x=$('#modal [data-act="accMon"].on');if(x)x.focus()}
  else if(a==='fqSet'){ui.fq=b.dataset.v;render()}
  else if(a==='fqStep')fqStep(+b.dataset.v);
  else if(a==='install')installNow();
  else if(a==='instHide'){S.settings=S.settings||{};S.settings.instHide=1;save();render()}
  else if(a==='toggleFirma'){S.settings=S.settings||{};S.settings.firma=!firmaOn();save();render();toast(firmaOn()?'Firma ist eingeschaltet.':'Firma ist ausgeblendet. Deine Daten bleiben gespeichert.')}
  else if(a==='firmaKw')modal('<h3>Absender für die Firma</h3><p class="hint">Rechnungen von diesen Absendern gehören immer zur Firma. Mehrere mit Komma trennen.</p><label>Absender<input id="f-fkw" value="'+esc(firmaKw().join(', '))+'" placeholder="z. B. vodafone"></label><div class="mact"><button data-act="close">Abbrechen</button><button class="primary" data-act="firmaKwSave">Speichern</button></div>');
  else if(a==='firmaKwSave'){firmaKwSet($('#f-fkw').value.trim()||'vodafone');save();closeModal();render();toast('Gespeichert.')}
  else if(a==='invUrl')modal('<h3>Excel-Link eintragen</h3><p class="hint">Derselbe Link wie in deiner Excel-Rechnungsliste (Power Query), er beginnt mit https:// und endet mit ?t= und deinem Schlüssel. Er wird verschlüsselt in der App gespeichert und nur ins Gmail-Skript übernommen.</p><label>Link<input id="f-iurl" value="'+esc((S.inv&&S.inv.url)||'')+'" placeholder="https://…/inv/csv?t=…"></label><div class="mact"><button data-act="close">Abbrechen</button><button class="primary" data-act="invUrlSave">Speichern</button></div>');
  else if(a==='invUrlSave'){const v=$('#f-iurl').value.trim();if(v&&!/^https:\/\/[^\s]+\/inv\/csv\?t=[\w-]{20,}$/.test(v)){toast('Das sieht nicht wie der Excel-Link aus.');return}S.inv=S.inv||{};S.inv.url=v;save();closeModal();render();toast(v?'Gespeichert. Jetzt das Gmail-Skript neu erstellen.':'Link entfernt.')}
  else if(a==='remSys'){const v=b.dataset.v||'';if(v.startsWith('rpo:')){const u=unitOf(v.slice(4));if(!u)return;ask('Mietvertrag '+unitLabel(u)+' ist bei der Porezna gemeldet?','Ja, erledigt',()=>{delete u.rpo;(S.docs||[]).forEach(d=>{if(d.unitId===u.id&&d.rpo==='open')d.rpo='ok'});save();render();toast('Erledigt. Die Erinnerung ist weg.')})}}
});
I18N.push(['Firma','Company','Tvrtka'],['Bereich','Area','Područje'],['Privat','Private','Privatno'],['App installieren','Install app','Instaliraj aplikaciju'],['Installieren','Install','Instaliraj'],['Rendite heute','Yield today','Prinos danas'],['Auf den Kaufpreis','On purchase price','Na kupovnu cijenu'],['Ausgangsrechnungen','Outgoing invoices','Izlazni računi'],['Eingangsrechnungen','Incoming invoices','Ulazni računi'],['Ablage in Google Drive','Filing in Google Drive','Spremanje u Google Drive'],['Absender ändern','Change senders','Promijeni pošiljatelje'],['Firmenkonto','Business account','Poslovni račun'],['Neuen Kontostand eintragen','Enter new balance','Unesi novo stanje']);

/* 1.20.1: selbst genutzte Wohnungen, Buchung umhängen */
function ownFrac(p){const U=S.units.filter(u=>u.propertyId===p.id);const own=U.filter(u=>u.own);if(!own.length)return 0;
  if(U.every(u=>+u.sqm>0)){const all=U.reduce((s,u)=>s+(+u.sqm),0);return all?own.reduce((s,u)=>s+(+u.sqm),0)/all:0}return 0}
function pvalR(p){return pval(p)*(1-ownFrac(p))}
{const _cs=contractState;contractState=function(u){return u&&u.own?{t:'selbst genutzt',c:'over'}:_cs(u)}}
/* Eine Buchung ansehen und zuordnen, aus jeder Liste. Von Hand eingetragene kann man hier löschen */
const txHand=t=>(t.src==='manual'||t.src==='receipt')&&!t.ebid;
function txDlg(id){const t=S.txs.find(x=>x.id===id);if(!t)return;if(t.src==='beleg')return blTxDlg(id);const acc=accOf(t.accountId),hand=txHand(t);LIST_PK='';
  modal('<div class="mhead"><div><h3>'+esc(t.name||'Buchung')+'</h3><small>'+dfmt(t.date)+nwLater(t)+(acc?' · '+esc(acc.name):'')+'</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div>'
    +'<b class="num txamt '+(t.amount<0?'neg':'pos')+'">'+(t.amount<0?'':'+')+eur(t.amount)+'</b>'+(t.purpose?'<p class="note">'+esc(t.purpose)+'</p>':'')
    +(t.type==='rent'&&t.forMonth?'<p class="hint">Miete für '+esc(monthLabel(t.forMonth))+'</p>':'')
    +'<label>Zuordnung'+assignSelect(t)+'</label>'
    +(txForOn(t)?'<label>Gehört zu<select data-tx="'+t.id+'" data-f="propertyId">'+txForOpts(t)+'</select></label>':'')
    +(hand&&t.src==='manual'?'<label>Konto<select data-tx="'+t.id+'" data-f="accountId"><option value="">Bar / ohne Konto</option>'+(S.accounts||[]).map(a=>'<option value="'+a.id+'"'+sel(a.id===t.accountId)+'>'+esc(a.name)+'</option>').join('')+'</select></label>':'')
    +(t.receipt?'<button class="wide" data-act="receiptView" data-id="'+t.id+'">Beleg ansehen ›</button>':'')+filBox(t)
    +(t.name&&t.name!=='Von Hand'?'<button class="wide" data-act="payee" data-n="'+esc(t.name)+'" data-d="'+t.date+'">Alle Zahlungen dieses Namens ›</button>':'')
    +(hand?'':'<p class="hint">Die App merkt sich die Zuordnung für diesen Namen, auch für künftige Umsätze.</p>')
    +'<div class="mact">'+(hand?'<button class="danger" data-act="txDel" data-id="'+t.id+'">Löschen</button>':'')+'<button class="primary" data-act="close">Fertig</button></div>')}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act="txDel"]'),t=b&&S.txs.find(x=>x.id===b.dataset.id);if(!t||!txHand(t))return;
  ask('Buchung vom '+dfmt(t.date)+' über '+eur(Math.abs(t.amount))+' löschen?','Löschen',()=>{filGone(t);S.txs=S.txs.filter(x=>x.id!==t.id);save();render();toast('Gelöscht.')})});
document.addEventListener('click',e=>{const b=e.target.closest('[data-act="txEdit"],[data-act="tx"]');if(b)txDlg(b.dataset.id)});
document.addEventListener('change',e=>{const t=e.target;if(t.dataset&&t.dataset.tx&&t.dataset.f==='propertyId'&&$('#modal .mbox [data-f="propertyId"]')===t){render();toast(t.value?'Zugeordnet.':'Jetzt privat. Bei der Immobilie ist die Ausgabe weg.')}});

/* 1.20.2: mehrere Kontoauszüge auf einmal hochladen */
var FILEQ=[],FILEN=0;
{const _di=doImport;doImport=function(){_di();if(FILEQ.length){const f=FILEQ.shift();setTimeout(()=>{handleFile(f).then(()=>{const h=$('#modal .mbox .hint');if(h&&FILEN>1)h.textContent=f.name+' · Datei '+(FILEN-FILEQ.length)+' von '+FILEN})},350)}else FILEN=0}}

/* 1.20.3: bessere Erkennung (Finanzamt, AOK, Firmenkunden) */
DICT.unshift(
 [/steuernr|ums\.? ?st|umsatzsteuer|lohnsteuer|einkommen ?steuer|gewerbesteuer|finanzamt|porezna|\bfa \d/,'Steuern'],
 [/\baok\b|krankenkasse|\btk\b|techniker krankenkasse|barmer|\bdak\b|ikk |knappschaft|kranken ?versicherung|zusatzbeitrag/,'Krankenversicherung'],
 [/handwerkskammer|\bihk\b|berufsgenossenschaft|\bbg bau\b|kammerbeitrag/,'Kammer & Beiträge'],
 [/steuerberat|lohnbuero|lohnbüro|buchhaltung/,'Steuerberatung'],
 [/verspaetungszuschla|verspätungszuschla|saeumniszuschla|säumniszuschla|bussgeld|bußgeld|verwarnung|mahngebuehr|mahngebühr/,'Gebühren & Strafen'],
 [/mietwagen|sixt|europcar|enterprise rent|avis |hertz /,'Auto & Tanken']);
function firmaAssign(tx){const a=accOf(tx.accountId);if(!a||accArea(a)!=='firma')return false;
  if(tx.amount>0){if(!S.icats.includes('Firma'))S.icats.push('Firma');tx.type='income';tx.category='Firma';return true}
  return false}
{const _aa=autoAssign2;autoAssign2=function(tx){if(_aa(tx))return true;if(firmaAssign(tx))return true;if(tx.amount>0&&invNumbers((tx.purpose||'')+' '+(tx.name||'')).length&&/\bre\b|re\.|re-nr|rechnung|rg\.? ?nr|op\./i.test(tx.purpose||'')){if(!S.icats.includes('Firma'))S.icats.push('Firma');tx.type='income';tx.category='Firma';return true}tx.type='open';return false}}
function reassignOpen(){let n=0;S.txs.forEach(t=>{if(t.type==='open'&&autoAssign2(t))n++});return n}
{const _r=render;render=function(){try{if(S&&S.settings&&!S.settings.auto1203){S.settings.auto1203=1;const n=reassignOpen();if(n){save();setTimeout(()=>toast(zahl(n,'offener Umsatz wurde','offene Umsätze wurden')+' jetzt automatisch zugeordnet.'),600)}}}catch(e){}return _r.apply(this,arguments)}}

/* 1.20.5: Umsatz nur aus Kundenzahlungen, doppelte Umsätze finden */
IDICT.unshift([/finanzamt|einkommensteuer|eink\.?st|erstatt\.?/,'Steuererstattung'],[/rueckzahlung|erstattung|gutschrift .*storno/,'Erstattung'],[/\baok\b|krankenkasse|krankengeld|leistung .*hessen/,'Krankenkasse']);
if(!INC_CATS.includes('Steuererstattung'))INC_CATS.push('Steuererstattung');if(!INC_CATS.includes('Krankenkasse'))INC_CATS.push('Krankenkasse');
function isFirmaInc(t){if(t.amount<=0)return false;const h=nrm((t.name||'')+' '+(t.purpose||''));if(IDICT.some(([re])=>re.test(h)))return false;return true}
/* firmaAssign: nur echte Kundenzahlungen */
firmaAssign=function(tx){const a=accOf(tx.accountId);if(!a||accArea(a)!=='firma'||tx.amount<=0||!isFirmaInc(tx))return false;if(!S.icats.includes('Firma'))S.icats.push('Firma');tx.type='income';tx.category='Firma';return true};
const _dd=(a,b)=>Math.abs((Date.parse(a)-Date.parse(b))/864e5);
function txDupPairs(){const L=S.txs.filter(t=>t.type!=='ignore'&&t.date).slice().sort((a,b)=>a.date.localeCompare(b.date)),used=new Set(),out=[];
  const w1=t=>nrm(t.name||'').split(/[^a-z0-9]+/).filter(Boolean)[0]||'';
  for(let i=0;i<L.length;i++){const a=L[i];if(used.has(a.id))continue;
    for(let j=i+1;j<L.length;j++){const b=L[j];if(_dd(a.date,b.date)>4)break;if(used.has(b.id)||Math.abs(a.amount-b.amount)>0.004)continue;
      if((a.accountId&&b.accountId&&a.accountId!==b.accountId)||dupKept(a,b))continue;
      const na=invNumbers((a.purpose||'')+' '+(a.name||'')),nb=invNumbers((b.purpose||'')+' '+(b.name||''));
      if(na.length&&nb.length&&!na.some(x=>nb.includes(x)))continue;
      const sameInv=na.length&&nb.length,src=!!a.ebid!==!!b.ebid,same=w1(a)&&w1(a)===w1(b);
      const sameText=a.date===b.date&&nrm(a.purpose||'')===nrm(b.purpose||'')&&nrm(a.name||'')===nrm(b.name||'');
      if(sameInv||sameText||(src&&same)||(!a.accountId!==!b.accountId&&same&&a.date===b.date)){
        const keepA=(a.type!=='open'||b.type==='open');out.push(keepA?[a,b]:[b,a]);used.add(keepA?b.id:a.id);break}}}
  return out}
/* der Hinweis steht nur auf der Seite, zu der das Konto gehört: Firma, Immobilien, sonst Privat */
function dupArea(p){if(firmaOn()&&p.some(t=>t.biz||isFirmaAcc(t.accountId)))return 'firma';const a=accOf(p[0].accountId)||accOf(p[1].accountId);return a&&accArea(a)==='immo'&&immoOn()?'immo':'privat'}
const dupIn=ar=>txDupPairs().filter(p=>dupArea(p)===ar);
function dupTip(ar){const n=dupIn(ar).length;return n?'<div class="tip"><b>'+zahl(n,'Umsatz ist','Umsätze sind')+' wohl doppelt</b> (gleicher Betrag, gleiche Rechnung, aus Bankabruf und Kontoauszug). <button class="small primary" data-act="txDup" data-v="'+ar+'">Ansehen und entfernen</button></div>':''}
function txDupDlg(ar){ar=txDupDlg.ar=ar||'firma';const P=dupIn(ar);if(!P.length){toast('Keine doppelten Umsätze gefunden.');return}
  modal('<div class="mhead"><div><h3>'+zahl(P.length,'doppelter Umsatz','doppelte Umsätze')+'</h3><small>Jeweils der zweite Eintrag wird entfernt</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div>'
    +'<p class="hint">Diese Umsätze stehen zweimal in der App, meist einmal vom Bankabruf und einmal vom hochgeladenen Kontoauszug: gleicher Betrag, gleiche Rechnung oder gleicher Empfänger, höchstens 4 Tage auseinander. Der Eintrag, der bleibt, behält seine Zuordnung.</p>'
    +'<div class="elist kvs">'+P.slice(0,200).map(([k,d])=>'<div class="erow" style="border-bottom:0"><span><b>'+esc(d.name||'–')+'</b>'+[...new Set([d,k].map(t=>(accOf(t.accountId)||{}).name).filter(Boolean))].map(n=>'<small>'+esc(n)+'</small>').join('')+'<small>'+dfmt(d.date)+' · bleibt: '+dfmt(k.date)+(k.category?' · '+esc(k.category):'')+'</small></span><span class="num">'+eur(d.amount)+'</span></div><div class="erow" style="padding-top:0"><span class="form" style="margin:0"><button class="small" data-act="txDupOk" data-k="'+esc(k.id+'~'+d.id)+'" aria-label="Nicht doppelt: '+esc(d.name||'–')+'">Nicht doppelt</button></span></div>').join('')+'</div>'
    +'<div class="mact"><button data-act="close">Abbrechen</button><button class="primary" data-act="txDupGo">'+P.length+' entfernen</button></div>')}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b)return;
  if(b.dataset.act==='txDup')txDupDlg(b.dataset.v);
  else if(b.dataset.act==='txDupOk'){S.dupOk=S.dupOk||[];if(!S.dupOk.includes(b.dataset.k))S.dupOk.push(b.dataset.k);save();render();if(dupIn(txDupDlg.ar).length)txDupDlg(txDupDlg.ar);else closeModal();toast('Gemerkt. Beide Umsätze bleiben.')}
  else if(b.dataset.act==='txDupGo'){const P=dupIn(txDupDlg.ar),rm=new Set(P.map(p=>p[1].id));S.txs=S.txs.filter(t=>!rm.has(t.id));save();closeModal();render();toast(zahl(rm.size,'doppelter Umsatz','doppelte Umsätze')+' entfernt.')}});
{const _r=render;render=function(){try{if(S&&S.settings&&!S.settings.auto1205){S.settings.auto1205=1;let n=0;S.txs.forEach(t=>{if(t.amount>0&&t.type==='income'&&t.category==='Firma'&&!isFirmaInc(t)){t.type='open';t.category='';autoAssign2(t);n++}});if(n)save()}}catch(e){}return _r.apply(this,arguments)}}

/* 1.21.0: Zahler zusammenfassen, Firma-Listen, Lastschrift-Rechnungen, Jahr ohne Erstattungen */
const REFUND_CATS=['Erstattung','Steuererstattung','Krankenkasse'];
function payerKey(s){const full=nrm(String(s||'')).replace(/\s+/g,' ').trim();
  let x=full.replace(/\s+(?:op\??\s*)?(?:re|rg|rechnung|rechnungsnummer|re-nr|kd|kd-nr|vom)(?:\b|[.:-])[\s\S]*$/,'').replace(/\s+\d[\s\S]*$/,'').replace(/[,;.\s]+$/,'').trim();
  return x.length>=3?x:full}
/* Namen beim Import säubern: „Max Muster RE 1283 vom …“ → Name „Max Muster“, Rest in den Verwendungszweck */
function cleanTxName(t){const n=String(t.name||'');const m=n.match(/^(.*?\S)\s+((?:OP\??\s*)?(?:RE|Re|Rg|RG|Rechnung|Rechnungsnummer)\b[\s\S]*\d[\s\S]*)$/);
  if(!m||m[1].length<3)return false;t.name=m[1].trim();if(!String(t.purpose||'').includes(m[2].trim()))t.purpose=((t.purpose?t.purpose+' · ':'')+m[2].trim());return true}
{const _aa2=autoAssign2;autoAssign2=function(tx){cleanTxName(tx);return _aa2(tx)}}
/* Lastschrift-Rechnungen */
function isDebit(b){return !!(b.debit||billHit(b,debitKw())||/^DE/i.test(b.iban||''))}
/* Wörter, an denen die Abbuchung zu erkennen ist: aus „Rechnungsstelle Muster“, rechnung@muster.de wird „muster“ */
const BILL_GEN=/^(rechnung\w*|abrechnung\w*|invoice\w*|billing|payment\w*|zahlung\w*|service\w*|kunden\w*|customer\w*|support|team|info|noreply|reply|gmbh|mbh|online|shop|buchhaltung|konto\w*|the|und|der|die|das|von|fuer|for|mail|email|post|ltd|inc|limited|deutschland|germany|international)$/;
function billWords(b){const d=billDom(b);return [...new Set([d.length>=3&&!MAILHOST.test(d)?nrm(d):''].concat(nrm(b.payee||'').split(/[^a-z0-9]+/)).filter(w=>w.length>=3&&!BILL_GEN.test(w)))]}
const txHas=(t,W)=>{const T=nrm((t.name||'')+' '+(t.purpose||''));return W.some(w=>T.includes(w))};
/* Konto der letzten Abbuchung von diesem Absender */
function debitAcc(b){const W=billWords(b).slice(0,2);if(!W.length)return '';let l=null;S.txs.forEach(t=>{if(t.amount<0&&t.accountId&&(!l||t.date>l.date)&&txHas(t,W))l=t});const a=l&&accOf(l.accountId);return a?a.name:''}
{const _bf=billFromMail;billFromMail=async function(meta){const b=await _bf(meta);const T=(meta.text||'')+' '+(meta.subject||'');
  if(/lastschrift|abgebucht|abbuchung|eingezogen|sepa-?mandat|bankeinzug/i.test(T))b.debit=1;
  if(b.amount==null){const m=T.match(/(?:summe|betrag|gesamt)[^0-9]{0,40}(\d{1,3}(?:\.\d{3})*,\d{2})/i);if(m)b.amount=+m[1].replace(/\./g,'').replace(',','.')}
  return b}}
function billAutoPaid(){let n=0;const L=(bills()||[]).filter(b=>b.status==='open'&&isDebit(b));if(!L.length)return 0;const used=new Set();
  bills().forEach(b=>{if(b.paidTx)used.add(b.paidTx);else if(b.status==='paid'&&!b.hand&&b.paidDate){const W=billWords(b),t=S.txs.find(t=>t.amount<0&&t.date===b.paidDate&&txHas(t,W));if(t)used.add(t.id)}});
  L.sort((a,b)=>String(a.recv||'').localeCompare(String(b.recv||''))).forEach(b=>{let W=billWords(b);if(b.amount==null)W=W.slice(0,1);if(!W.length||!b.recv)return;const from=addDays(b.recv,-10);
    const t=S.txs.filter(t=>t.amount<0&&t.src!=='receipt'&&t.src!=='beleg'&&t.date>=from&&_dd(t.date,b.recv)<=45&&(b.amount==null||Math.abs(-t.amount-b.amount)<0.02)&&!used.has(t.id)&&txHas(t,W)).sort((x,y)=>x.date.localeCompare(y.date))[0];
    if(t){b.status='paid';b.paidDate=t.date;b.paidTx=t.id;used.add(t.id);n++}});return n}
function addDays(d,n){const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)}
{const _bo=billOpen;billOpen=function(){return _bo().filter(b=>!isDebit(b))}}
{const _r=render;render=function(){try{if(S&&S.txs){if(S.settings&&!S.settings.clean121){S.settings.clean121=1;let n=0;S.txs.forEach(t=>{if(cleanTxName(t))n++});if(n)save()}if(billAutoPaid())save()}}catch(e){}return _r.apply(this,arguments)}}
/* Firma: Listen hinter Einnahmen / Ausgaben / Ergebnis */
function firmaData(){const q=fq(),[d0,d1]=qRange(q),YR=q.slice(5)==='J',PL=YR?q.slice(0,4):'Q'+q.slice(6)+' '+q.slice(0,4);
  const ids=new Set(S.accounts.filter(a=>accArea(a)==='firma').map(a=>a.id));
  const L=S.txs.filter(t=>(ids.has(t.accountId)||t.biz)&&t.date>=d0&&t.date<=d1&&t.type!=='ignore'&&t.type!=='loan');
  const isUms=t=>t.amount>0&&(t.type==='open'?isFirmaInc(t):t.type==='income'&&t.category==='Firma');
  return {L,PL,ums:L.filter(isUms),other:L.filter(t=>t.amount>0&&!isUms(t)),out:L.filter(t=>t.amount<0)}}
const _sum=a=>a.reduce((s,t)=>s+t.amount,0);
const _row=t=>{const N=invNumbers((t.purpose||'')+' '+(t.name||''));return '<div class="erow"><span><b>'+esc(payerName(t))+(N.length?' · RN '+esc(N.join(', ')):'')+'</b><small>'+dfmt(t.date)+(t.category?' · '+esc(t.category):'')+'</small></span><span class="num '+(t.amount<0?'neg':'pos')+'">'+eur(t.amount)+'</span></div>'};
function payerName(t){const n=String(t.name||'').trim();return n||t.category||'–'}
function catGroups(L){const g={};L.forEach(t=>{const k=t.type==='open'?'Noch nicht zugeordnet':(t.category||'Ohne Kategorie');(g[k]=g[k]||[]).push(t)});return Object.entries(g).sort((a,b)=>_sum(a[1])-_sum(b[1]))}
function fListDlg(kind){const D=firmaData(),srt=a=>a.slice().sort((x,y)=>y.date.localeCompare(x.date));let h='';
  if(kind==='inc'){h='<div class="mhead"><div><h3>Einnahmen '+esc(D.PL)+'</h3><small>'+zahl(D.ums.length,'Kundenzahlung','Kundenzahlungen')+' · '+eur(Math.round(_sum(D.ums)))+'</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div>'
    +(D.ums.length?'<div class="elist kvs">'+srt(D.ums).map(_row).join('')+'</div>':'<p class="hint">Keine Kundenzahlungen in diesem Zeitraum.</p>')
    +(D.other.length?'<h4 class="mgh">Nicht als Umsatz gezählt · '+eur(Math.round(_sum(D.other)))+'</h4><div class="elist kvs">'+srt(D.other).map(_row).join('')+'</div>':'')}
  else if(kind==='out'){h='<div class="mhead"><div><h3>Ausgaben '+esc(D.PL)+'</h3><small>'+zahl(D.out.length,'Abbuchung','Abbuchungen')+' · '+eur(Math.round(-_sum(D.out)))+'</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div>'
    +(D.out.length?catGroups(D.out).map(([c,a])=>'<h4 class="mgh">'+esc(c)+' · '+eur(Math.round(-_sum(a)))+'</h4><div class="elist kvs">'+srt(a).map(_row).join('')+'</div>').join(''):'<p class="hint">Keine Ausgaben in diesem Zeitraum.</p>')}
  else{const inc=_sum(D.ums),G=catGroups(D.out),res=inc+_sum(D.out);
    h='<div class="mhead"><div><h3>Ergebnis '+esc(D.PL)+'</h3><small>So kommt die Zahl zustande</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div>'
    +'<div class="elist kvs"><div class="erow"><span><b>Umsatz</b><small>'+zahl(D.ums.length,'Kundenzahlung','Kundenzahlungen')+'</small></span><span class="num pos">'+eur(Math.round(inc))+'</span></div>'
    +G.map(([c,a])=>'<div class="erow"><span><b>− '+esc(c)+'</b><small>'+a.length+(a.length===1?' Abbuchung':' Abbuchungen')+'</small></span><span class="num neg">'+eur(Math.round(_sum(a)))+'</span></div>').join('')
    +'<div class="erow" style="border-top:2px solid var(--line)"><span><b>= Ergebnis</b><small>vor Einkommensteuer-Nachzahlung oder -Erstattung</small></span><span class="num '+(res<0?'neg':'pos')+'"><b>'+eur(Math.round(res))+'</b></span></div></div>'
    +(D.other.length?'<p class="hint">Nicht eingerechnet: '+eur(Math.round(_sum(D.other)))+' Erstattungen und Krankenkasse, die auf dem Firmenkonto eingegangen sind.</p>':'')}
  modal(h+'<div class="mact"><button class="primary" data-act="close">Fertig</button></div>')}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act="fList"]');if(b)fListDlg(b.dataset.v)});

/* ===== 1.22.0: Brutto → Netto, Steuer in Nebenkosten, Erinnerungen mit Uhrzeit ===== */
function nettoUnits(pids){const cm=monthOf(todayISO());return S.units.filter(u=>pids.includes(u.propertyId)&&!u.own&&(!u.end||u.end>=cm)&&+u.rent>0)}
function nettoCalc(pids){const tr=S.taxRate||{base:.7,rate:.12},rows=[];
  pids.forEach(pid=>{const U=nettoUnits([pid]);if(!U.length)return;const FA=(S.fixcosts||[]).filter(f=>f.propertyId===pid&&fxOn(f)),dir=f=>f.unitId&&U.some(u=>u.id===f.unitId),mo=f=>f.amount*f.perYear/12;
    const shM=FA.filter(f=>!dir(f)).reduce((s,f)=>s+mo(f),0);
    U.forEach(u=>{const b=+u.rent+(+u.nk||0),fd=FA.filter(f=>f.unitId===u.id).reduce((s,f)=>s+mo(f),0),fs=shM/U.length,fx=fd+fs,tx=(+u.rent)*tr.base*tr.rate,pf=+u.puffer||0;rows.push({u,pid,b,fx,fd,fs,nU:U.length,tx,pf,n:b-fx-tx-pf})})});
  const T=k=>rows.reduce((s,r)=>s+r[k],0);
  const from=addMonth(monthOf(todayISO()),-11);const rep=(S.repairs||[]).filter(r=>pids.includes(r.propertyId)&&(r.date||'').slice(0,7)>=from).reduce((s,r)=>s+(+r.amount||0)-(+r.ins||0),0)/12;
  return {rows,tr,b:T('b'),fx:T('fx'),tx:T('tx'),pf:T('pf'),n:T('n'),rep}}
function nettoHtml(pids,akte){const c=nettoCalc(pids);if(!c.rows.length)return '<div class="empty sm">Keine vermietete Einheit mit Miete.</div>';
  const pc=v=>String(Math.round(v*1000)/10).replace('.',',')+' %',m=v=>'− '+eur(Math.round(v*100)/100);
  const line=(t,v,cl)=>'<div class="kv'+(cl?' '+cl:'')+'"><span>'+t+'</span><b class="num">'+v+'</b></div>';
  const one=r=>'<details class="obj nt"><summary><span class="it"><strong>'+esc(r.u.name)+(pids.length>1?' <small>'+esc((propOf(r.pid)||{}).name||'')+'</small>':'')+'</strong><small>'+eur(r.b)+' brutto</small></span><b class="num pos">'+eur(Math.round(r.n))+'</b><span class="chev">›</span></summary><div class="kvs">'
    +line('Miete brutto',eur(r.b))+line('Fixe Nebenkosten (Anteil)',m(r.fx))+line('Steuer '+pc(c.tr.rate)+' von '+pc(c.tr.base)+' der Miete',m(r.tx))+line('Rücklage',r.pf?m(r.pf):'–')+line('Bleibt dir',eur(Math.round(r.n*100)/100),'tot')+'</div></details>';
  return '<div class="nett">'+c.rows.map(one).join('')+'<div class="kvs aksum">'+line('Brutto zusammen',eur(c.b))+line('Fixe Nebenkosten',m(c.fx))+line('Steuer',m(c.tx))+line('Rücklagen',m(c.pf))+line('Netto im Monat',eur(Math.round(c.n)),'tot')
    +line('Reparaturen '+RH_CM().slice(0,4)+' <small>('+repSub((S.repairs||[]).filter(r=>pids.includes(r.propertyId)),RH_CM())+')</small>',c.rep?m(c.rep):'–')+line('Nach Reparaturen',eur(Math.round(c.n-c.rep)),'tot')+line('Netto im Jahr',eur(Math.round((c.n-c.rep)*12)))+'</div>'
    +'<p class="hint">Fixe Nebenkosten, die einer Einheit zugeordnet sind, zählen nur dort. Der Rest wird gleichmäßig auf die vermieteten Einheiten verteilt. Steuersatz änderst du unter <button class="small link" data-act="taxDlg">Steuer</button>.'+(akte?'':' Pro Objekt findest du das auch in der Objekt-Akte.')+'</p></div>'}
function akteTaxY(p){const tr=S.taxRate||{base:.7,rate:.12};return nettoUnits([p.id]).reduce((s,u)=>s+(+u.rent),0)*tr.base*tr.rate*12}
function akteTaxRow(p){const y=akteTaxY(p),tr=S.taxRate||{base:.7,rate:.12};if(!y)return '';
  return '<div class="elist akbox"><div class="erow"><span><b>Steuer auf die Miete</b><small>'+String(Math.round(tr.rate*1000)/10).replace('.',',')+' % von '+String(Math.round(tr.base*1000)/10).replace('.',',')+' % der Miete · '+eur(Math.round(y/12*100)/100)+' monatlich · wird automatisch gerechnet</small></span><span class="num">'+eur(Math.round(y))+'<small class="pyr"> im Jahr</small> <button class="small link" data-act="taxDlg" aria-label="Steuersatz ändern">✎</button></span></div></div>'}
function nettoDlg(){modal('<div class="mhead"><div><h3>Mieten: Brutto → Netto</h3><small>pro Monat, alle Objekte</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div>'+nettoHtml(S.props.map(p=>p.id),false))}
function remAlertField(r){const a=r.alert||'loud';return '<fieldset class="ralert"><legend>Wie erinnern?</legend><label class="chk"><input type="radio" name="ralert" value="loud"'+(a==='loud'?' checked':'')+'> <span><b>Aktiv</b> – Mitteilung aufs Handy mit Ton und Vibration</span></label><label class="chk"><input type="radio" name="ralert" value="quiet"'+(a==='quiet'?' checked':'')+'> <span><b>Still</b> – Mitteilung ohne Ton</span></label><label class="chk"><input type="radio" name="ralert" value="app"'+(a==='app'?' checked':'')+'> <span><b>Nur in der App</b> – unter „Demnächst“</span></label><small class="hint">Für Mitteilungen musst du angemeldet sein. Der Text der Erinnerung und die Uhrzeit liegen dafür lesbar auf deinem Server.</small></fieldset>'}
function remAlertVal(){const e=document.querySelector('input[name="ralert"]:checked');return e?e.value:'app'}
function remAt(r,date){const t=(r.time||'09:00').split(':');const d=new Date(+date.slice(0,4),+date.slice(5,7)-1,+date.slice(8,10),+t[0]||0,+t[1]||0);return d.getTime()}
/* nächster Termin. Den 31. (oder 29.2.) gibt es nicht immer, dann gilt der letzte Tag des Monats; r.dom merkt sich den gewünschten Tag */
function remStep(r,d){const ym=addMonth(d.slice(0,7),r.repeat==='yearly'?12:1),last=new Date(+ym.slice(0,4),+ym.slice(5),0).getDate();return ym+'-'+pad(Math.min(r.dom||+d.slice(8),last))}
function remNext(r){const out=[];let d=r.date;const now=Date.now();for(let i=0;i<14&&out.length<3;i++){if(!d)break;const at=remAt(r,d);if(at>now-60000)out.push({id:r.id+'@'+d,at,title:r.title,loud:r.alert==='loud'});if(!r.repeat||r.repeat==='none')break;d=remStep(r,d)}return out}
let remSyncT=null;
function remSync(force){if(!loggedIn()||!SRV)return;const items=(S.reminders||[]).filter(r=>r.alert==='loud'||r.alert==='quiet').flatMap(remNext);const h=JSON.stringify(items);
  if(!force&&localStorage.getItem('djc-remh')===h)return;clearTimeout(remSyncT);remSyncT=setTimeout(async()=>{try{await bkApi('/push/rem',{method:'POST',body:JSON.stringify({items})});localStorage.setItem('djc-remh',h)}catch(e){}},800)}
{const _r=render;render=function(){const x=_r.apply(this,arguments);try{remSync()}catch(e){}return x}}

/* 1.22.1: Status der Mitteilungen auf der Erinnerungs-Seite */
function remPushBox(){const li=loggedIn(),perm=window.Notification?Notification.permission:'none',sub=!!localStorage.getItem('djc-push');
  const ok=li&&perm==='granted'&&sub,row=(c,t)=>'<li class="'+(c?'pos':'neg')+'">'+(c?'✓ ':'✗ ')+t+'</li>';
  return '<section class="card rempush"><b>Mitteilungen aufs Handy: '+(ok?'<span class="pos">eingeschaltet</span>':'<span class="neg">nicht bereit</span>')+'</b><ul>'
    +row(li,'Angemeldet')+row(perm==='granted','Mitteilungen im Handy erlaubt'+(perm==='denied'?' (blockiert – in den Handy-Einstellungen für My Capital erlauben)':''))+row(sub,'Dieses Handy beim Server angemeldet')+'</ul>'
    +'<div class="mact">'+(li&&!ok&&perm!=='denied'?'<button class="primary" data-act="pushOn">Einschalten</button>':'')+(ok?'<button data-act="pushTest">Test-Mitteilung senden</button>':'')+'</div>'+(ok?'<small class="hint">Der Test zeigt „Neue Rechnung eingegangen“. Das ist nur eine Probe.</small>':'')+'</section>'}

/* 1.22.3: Handy beim Server anmelden – bei Problemen mit ganz neuer Push-Adresse */
async function pushResub(fresh){if(!loggedIn()||!('serviceWorker' in navigator)||!('PushManager' in window)||!window.Notification)throw new Error('Dieses Handy oder dieser Browser kann keine Mitteilungen.');
  if(Notification.permission!=='granted'){const p=await Notification.requestPermission();if(p!=='granted')throw new Error('Mitteilungen sind im Handy nicht erlaubt.')}
  let step='Schlüssel holen';try{const reg=await navigator.serviceWorker.ready;const {key}=await bkApi('/push/key');if(!key)throw new Error('kein Schlüssel vom Server');
    let sub=await reg.pushManager.getSubscription();
    if(sub&&fresh){step='alte Anmeldung löschen';try{await sub.unsubscribe()}catch(e){}sub=null}
    step='beim Handy anmelden';if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64uDec(key)});
    step='beim Server speichern';await bkApi('/push/sub',{method:'POST',body:JSON.stringify({sub:sub.toJSON()})});localStorage.setItem('djc-push',sub.endpoint);return true}
  catch(e){throw new Error(step+': '+((e&&(e.message||e.code||e.error))||String(e)))}}
async function pushTest2(){toast('Test läuft …');try{let j=await bkApi('/push/test',{method:'POST'});
  if(!j.sent){await pushResub(false);j=await bkApi('/push/test',{method:'POST'})}
  if(!j.sent){await pushResub(true);j=await bkApi('/push/test',{method:'POST'})}
  localStorage.removeItem('djc-remh');remSync(true);
  toast(j.sent?'Mitteilung ist unterwegs.':'Das Handy ist angemeldet, aber der Versand klappt gerade nicht. Bitte später noch einmal testen.')}
  catch(e){toast('Das hat nicht geklappt: '+String((e&&e.message)||e).replace(/\.$/,'')+'. Bitte später noch einmal testen.',9000)}}
setTimeout(()=>{if(window.Notification&&Notification.permission==='granted')pushResub(false).then(()=>{localStorage.removeItem('djc-remh');remSync(true)}).catch(()=>{})},4000);
/* 1.53.0: Sprache für die Mitteilungen merken, sw.js liest sie beim Anzeigen */
let swLangT=null;function swLang(){clearTimeout(swLangT);swLangT=setTimeout(()=>{try{if(window.caches)caches.open('djc-rem').then(c=>c.put('lang',new Response(LANG))).catch(()=>{})}catch(e){}},600)}
{const _al=applyLang;applyLang=function(){const r=_al.apply(this,arguments);swLang();return r}}swLang();

/* ===== 1.23.0: Firma – Steuer geschätzt, noch zurücklegen, Ergebnis nach Steuern (Einzelveranlagung) ===== */
function estTarif(x){x=Math.floor(Math.max(0,x));if(x<=12348)return 0;if(x<=17799){const y=(x-12348)/1e4;return Math.floor((914.51*y+1400)*y)}
  if(x<=69878){const z=(x-17799)/1e4;return Math.floor((173.10*z+2397)*z+1034.87)}if(x<=277825)return Math.floor(.42*x-11135.63);return Math.floor(.45*x-19470.38)}
const GEW_HEBE=4.6;/* Frankfurt am Main, 460 % */
function taxKind(t){const h=nrm((t.name||'')+' '+(t.purpose||''));
  if(/umsatz ?steuer|\bust\b|ust[- ]?va|voranmeldung|\buva\b/.test(h))return 'ust';
  if(/gewerbe ?steuer|\bgewst\b/.test(h))return 'gew';
  if(/einkommen ?steuer|eink\.? ?st|\best\b|solidarit|kirchen ?steuer/.test(h))return 'est';
  if(/finanzamt/.test(h))return 'fa';return ''}
/* Steuerjahr aus dem Text. Datumsangaben (12.03.2025) zählen nicht als Steuerjahr, „2.VJ.25“ schon. 0 = nichts gefunden */
function taxYearTxt(t){const s=String((t.purpose||'')+' '+(t.name||'')).replace(/\b\d{1,2}\.\d{1,2}\.(20)?\d\d\b/g,' ').replace(/\b20\d\d-\d\d-\d\d\b/g,' ');
  let m=s.match(/\b(20[2-3]\d)\b/);if(m)return +m[1];m=s.match(/(?:vj|viertelj[a-zä]*|quartal|q[1-4])[ .\/]{0,3}([23]\d)\b/i);return m?2000+ +m[1]:0}
function taxYearOf(t){return taxYearTxt(t)||+t.date.slice(0,4)}
function firmaTax(y){const T=todayISO(),cy=+T.slice(0,4);
  const ids=new Set(S.accounts.filter(a=>accArea(a)==='firma').map(a=>a.id));
  const L=S.txs.filter(t=>(ids.has(t.accountId)||t.biz)&&t.date.startsWith(String(y))&&t.type!=='ignore'&&t.type!=='loan');
  const isUms=t=>t.amount>0&&(t.type==='open'?isFirmaInc(t):t.type==='income'&&t.category==='Firma');
  const inc=L.filter(isUms).reduce((s,t)=>s+t.amount,0),out=L.filter(t=>t.amount<0);
  const addBack=out.filter(t=>{const k=taxKind(t);return k==='est'||k==='gew'});const addSum=-addBack.reduce((s,t)=>s+t.amount,0);
  const res=inc+out.reduce((s,t)=>s+t.amount,0),gew0=res+addSum;
  let f=1,mon=12;if(y===cy){const d0=Date.parse(y+'-01-01'),d1=Date.parse(T),n=Math.round((d1-d0)/864e5)+1,days=(y%4===0?366:365);f=Math.min(1,Math.max(n/days,1/24));mon=Math.round(f*12*10)/10}
  else if(y>cy)f=0;
  const G=f?gew0/f:0;
  const ge=Math.floor(Math.max(0,G-24500)/100)*100,mess=ge*.035,gew=Math.round(mess*GEW_HEBE);
  /* 1.41.0: Steuer-Angaben – Veranlagung, Krankenversicherung, Krankengeld (Progressionsvorbehalt) */
  const TS=taxSet(),J=TS.joint,ff=f||1;
  const kvAuto=-S.txs.filter(t=>t.amount<0&&t.type!=='ignore'&&t.date.startsWith(String(y))&&isKV(t)).reduce((s,t)=>s+t.amount,0)/ff;
  const kv=TS.kvMode==='hand'?(+TS.kv||0):kvAuto,kvDed=Math.round(kv*.96),pausch=J?72:36;
  const kg=TS.kgOff?0:S.txs.filter(t=>t.amount>0&&t.date.startsWith(String(y))&&isKG(t)).reduce((s,t)=>s+t.amount,0);
  const zvE=Math.max(0,G-kvDed-pausch)+(J?(+TS.partner||0):0);
  const tarif=x=>J?2*estTarif(x/2):estTarif(x),rateBase=zvE+kg,rate=rateBase>0?tarif(rateBase)/rateBase:0;
  const est0=Math.round(kg?zvE*rate:tarif(zvE)),cred=Math.min(Math.round(mess*4),est0,gew),est=est0-cred;
  const sf=J?40700:20350,soli=est>sf?Math.round(Math.min(est*.055,(est-sf)*.119)):0;
  const tax=est+gew+soli;
  const paidL=S.txs.filter(t=>t.amount<0&&t.type!=='ignore'&&(taxKind(t)==='est'||taxKind(t)==='gew')&&taxYearOf(t)===y);
  const paid=-paidL.reduce((s,t)=>s+t.amount,0);
  const fa=out.filter(t=>taxKind(t)==='fa');
  return {J,kv,kvAuto,kvDed,pausch,kg,zvE,rate,TS,y,f,mon,inc,res,addBack,addSum,gew0,G,ge,mess,gew,est0,cred,est,soli,tax,paid,paidL,rest:tax-paid,net:G-tax,fa,proj:y===cy&&f<1}}
function firmaTaxTiles(y){const X=firmaTax(y);if(!X.f)return '';
  const r=X.rest;
  return '<section class="fsum ftax"><button data-act="fTax"><span>Steuer '+y+' geschätzt ›</span><b class="num neg">'+eur(Math.round(X.tax))+'</b></button>'
    +'<button data-act="fTax"><span>'+(r>=0?'Noch zurücklegen ›':'Erstattung erwartet ›')+'</span><b class="num '+(r>=0?'warn':'pos')+'">'+eur(Math.round(Math.abs(r)))+'</b></button>'
    +'<button data-act="fTax"><span>Gewinn '+y+' nach Steuern ›</span><b class="num">'+eur(Math.round(X.net))+'</b></button></section>'
    +'<p class="hint ftaxh">Diese drei Kacheln gelten fürs ganze Jahr '+y+(X.proj?', hochgerechnet aus '+String(X.mon).replace('.',',')+(X.mon===1?' Monat':' Monaten'):'')+'. '+(X.J?'Zusammenveranlagung mit Ehepartner':'Einzelveranlagung')+', Krankenversicherung '+(X.kvDed?eur(Math.round(X.kvDed))+' abgezogen':'nicht gefunden')+(X.kg?', Krankengeld '+eur(Math.round(X.kg))+' erhöht den Steuersatz':'')+', Tarif 2026. Keine Steuerberatung. <button class="small link" data-act="taxSet">Steuer-Angaben ändern ›</button></p>'+taxZones(X.zvE,X.J)}
function fTaxDlg(){const y=+fq().slice(0,4),X=firmaTax(y),R=(a,b,c,cls)=>'<div class="erow"><span><b>'+a+'</b>'+(c?'<small>'+c+'</small>':'')+'</span><span class="num '+(cls||'')+'">'+b+'</span></div>';
  let h='<div class="mhead"><div><h3>Steuer '+y+'</h3><small>So rechnet die App</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div><div class="elist kvs">'
    +R('Ergebnis vom Firmenkonto',eur(Math.round(X.res)),'Umsatz minus Ausgaben bis heute')
    +(X.addSum?R('+ Einkommen- und Gewerbesteuer',eur(Math.round(X.addSum)),'Diese Zahlungen mindern den Gewinn nicht','pos'):'')
    +R('= Gewinn '+(X.proj?'bis heute':y),eur(Math.round(X.gew0)))
    +(X.proj?R('Hochgerechnet aufs Jahr',eur(Math.round(X.G)),'aus '+String(X.mon).replace('.',',')+' von 12 Monaten'):'')
    +'</div><h4 class="mgh">Steuer</h4><div class="elist kvs">'
    +R('Einkommensteuer',eur(X.est0),'Tarif nach § 32a EStG, nur du')
    +R('Gewerbesteuer',eur(X.gew),X.ge?'Gewinn über 24.500 € Freibetrag: '+eur(X.ge)+' × 3,5 % × 460 % (Frankfurt)':'Unter dem Freibetrag von 24.500 €')
    +(X.cred?R('− Anrechnung Gewerbesteuer',eur(-X.cred),'wird von der Einkommensteuer abgezogen','pos'):'')
    +(X.soli?R('Solidaritätszuschlag',eur(X.soli)):'')
    +'<div class="erow" style="border-top:2px solid var(--line)"><span><b>= Steuer geschätzt</b></span><span class="num neg"><b>'+eur(Math.round(X.tax))+'</b></span></div>'
    +R('− Schon gezahlt '+y,eur(-Math.round(X.paid)),zahl(X.paidL.length,'Vorauszahlung','Vorauszahlungen')+' an Finanzamt und Stadt','pos')
    +'<div class="erow" style="border-top:2px solid var(--line)"><span><b>= '+(X.rest>=0?'Noch zurücklegen':'Erstattung erwartet')+'</b></span><span class="num"><b>'+eur(Math.round(Math.abs(X.rest)))+'</b></span></div>'
    +R('Ergebnis nach Steuern',eur(Math.round(X.net)),'Gewinn '+(X.proj?'hochgerechnet ':'')+'minus geschätzte Steuer')
    +'</div>'
    +(X.paidL.length?'<h4 class="mgh">Als Steuer-Vorauszahlung erkannt</h4><div class="elist kvs">'+X.paidL.sort((a,b)=>b.date.localeCompare(a.date)).map(_row).join('')+'</div>':'')
    +(X.fa.length?'<p class="hint">'+(X.fa.length===1?'1 Zahlung ans Finanzamt ohne erkennbare Steuerart zählt':X.fa.length+' Zahlungen ans Finanzamt ohne erkennbare Steuerart zählen')+' als Umsatzsteuer, also als normale Ausgabe.</p>':'')
    +'<p class="hint">Krankenversicherung und Altersvorsorge vom Firmenkonto sind hier schon abgezogen. Für die Gewerbesteuer zählen sie eigentlich nicht, die Schätzung ist dann etwas zu niedrig. Kirchensteuer und Einkommen des Ehepartners sind nicht eingerechnet.</p>';
  modal(h+'<div class="mact"><button class="primary" data-act="close">Fertig</button></div>')}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act="fTax"]');if(b)fTaxDlg()});

/* ===== 1.24.0: Einheit – Monatsrechnung wie Excel, Reparaturen pro Einheit, Fixkosten einer Einheit zuordnen ===== */
function fixDlg(pid,fid){const f=fid?(S.fixcosts||[]).find(x=>x.id===fid):{title:'',amount:'',perYear:12,unitId:''};if(!f)return;const U=S.units.filter(u=>u.propertyId===pid);
  const per=[[12,'monatlich'],[4,'vierteljährlich'],[1,'jährlich']];if(!per.some(x=>x[0]===+f.perYear))per.push([+f.perYear,f.perYear+'× im Jahr']);
  modal('<h3>'+(fid?'Fixkosten bearbeiten':'Fixkosten')+'</h3><label>Bezeichnung<input id="f-ftitle" value="'+esc(f.title)+'" placeholder="z. B. Komunalna naknada 1. kat"></label><div class="grid2"><label>Betrag (€)<input id="f-famt" inputmode="decimal" value="'+(f.amount===''?'':String(f.amount).replace('.',','))+'"></label><label>Wie oft<select id="f-fper">'+per.map(x=>'<option value="'+x[0]+'"'+sel(+f.perYear===x[0])+'>'+x[1]+'</option>').join('')+'</select></label></div>'
    +'<label>Gilt für<select id="f-funit"><option value="">Alle vermieteten Einheiten (wird aufgeteilt)</option>'+U.map(u=>'<option value="'+u.id+'"'+sel(f.unitId===u.id)+'>'+esc(tr('Nur')+' '+u.name)+'</option>').join('')+'</select></label>'
    +'<p class="hint">Zum Beispiel die Komunalna naknada pro Wohnung: Dann zählt sie nur bei dieser Einheit. Ist die Einheit nicht vermietet, wird der Betrag auf alle verteilt.</p>'
    +'<div class="mact">'+(fid?'<button class="danger" data-act="delFix" data-id="'+fid+'">Löschen</button>':'')+'<button data-act="close">Abbrechen</button><button class="primary" data-act="saveFix" data-id="'+pid+'"'+(fid?' data-f="'+fid+'"':'')+'>Speichern</button></div>')}
function unitMoney(u){const c=nettoCalc([u.propertyId]),r=c.rows.find(x=>x.u.id===u.id);if(!r)return '';
  const pc=v=>String(Math.round(v*1000)/10).replace('.',',')+' %',m=v=>'− '+eur(Math.round(v*100)/100);
  const line=(t,v,cl,act)=>(act?'<button class="kv kvb'+(cl?' '+cl:'')+'" data-act="'+act+'" data-id="'+u.propertyId+'">':'<div class="kv'+(cl?' '+cl:'')+'">')+'<span>'+t+'</span><b class="num">'+v+'</b>'+(act?'</button>':'</div>');
  const FA=(S.fixcosts||[]).filter(f=>f.propertyId===u.propertyId&&fxOn(f)),from=addMonth(monthOf(todayISO()),-11);
  const rep=(S.repairs||[]).filter(x=>x.unitId===u.id&&(x.date||'').slice(0,7)>=from).reduce((s,x)=>s+(+x.amount||0)-(+x.ins||0),0)/12;
  const fxs=FA.filter(f=>f.unitId===u.id).map(f=>esc(f.title)).concat(r.fs>0.005?['Anteil 1/'+r.nU+' der übrigen']:[]).join(', ');
  return '<div class="h2row" style="margin-top:10px"><h3>Was übrig bleibt</h3></div><div class="kvs unet">'
    +line('Miete',eur(+r.u.rent))+(+r.u.nk>0?line('Nebenkosten-Pauschale',eur(+r.u.nk)):'')
    +line('Fixe Režije'+(fxs?'<small>'+fxs+'</small>':''),m(r.fx),'','fixGo')
    +line('Porez '+pc(c.tr.rate)+' von '+pc(c.tr.base)+' der Miete',m(r.tx),'','taxDlg')
    +line('Rücklage',r.pf?m(r.pf):'–')
    +line('Gewinn im Monat',eur(Math.round(r.n*100)/100),'tot')
    +line('Ø Reparaturen im Monat<small>letzte 12 Monate, nach Versicherung</small>',rep?m(rep):'–')
    +line('Nach Reparaturen',eur(Math.round((r.n-rep)*100)/100),'tot')
    +line('Im Jahr',eur(Math.round((r.n-rep)*12)))+'</div>'}
function unitRepairs(u){const cy=+todayISO().slice(0,4),L=(S.repairs||[]).filter(x=>x.unitId===u.id).sort((a,b)=>b.date.localeCompare(a.date));
  const Y=L.filter(x=>+x.date.slice(0,4)===cy),tot=Y.reduce((s,x)=>s+(+x.amount||0),0),ins=Y.reduce((s,x)=>s+(+x.ins||0),0);
  const row=x=>'<button class="akrr" data-act="repEditU" data-id="'+x.id+'"><span class="akm">'+MONTHS[+x.date.slice(5,7)-1].slice(0,3)+' '+x.date.slice(2,4)+'</span><span class="akt">'+esc(x.title)+(+x.ins||x.insPaid?' <i class="chip2">Osiguranje '+(+x.ins?eur(+x.ins):'✓')+'</i>':'')+'</span><span class="num">'+eur(+x.amount||0)+'</span></button>';
  return '<div class="h2row" style="margin-top:10px"><h3>Reparaturen</h3><button class="small" data-act="repAddU" data-id="'+u.id+'">+ Reparatur</button></div>'
    +(L.length?'<div class="akrep">'+L.slice(0,12).map(row).join('')+'</div>'+(Y.length?'<div class="kvs aksum"><div class="kv"><span>Gesamt '+cy+'</span><b class="num">'+eur(tot)+'</b></div>'+(ins?'<div class="kv"><span>Osiguranje hat gezahlt</span><b class="num pos">'+eur(ins)+'</b></div><div class="kv"><span>Bleibt bei dir</span><b class="num">'+eur(tot-ins)+'</b></div>':'')+'</div>':'')+(L.length>12?'<p class="hint">Ältere Reparaturen findest du unter Objekt-Akte.</p>':'')
      :'<p class="hint">Noch keine Reparatur für diese Einheit.</p>')}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act="repAddU"],[data-act="repEditU"],[data-act="fixGo"]');if(!b)return;const a=b.dataset.act,id=b.dataset.id;
  if(a==='repAddU'){const u=unitOf(id);if(u)repDlg(null,{propertyId:u.propertyId,unitId:u.id,back:1})}
  else if(a==='repEditU'){const r=(S.repairs||[]).find(x=>x.id===id);if(r){ui.akteProp=r.propertyId;repDlg(id,{back:1})}}
  else if(a==='fixGo'){ui.immo='akte';ui.akteProp=id;saveUi();closeModal();location.hash='#immo';render()}});
document.addEventListener('change',e=>{if(e.target&&e.target.id==='f-rpy'){const l=$('#f-rpil');if(l)l.hidden=e.target.value!=='ja'}});

/* ===== 1.25.0: Kaution ≠ Miete, Kündigung nicht hängen lassen, mehrere Rechnungen pro Mail ===== */
const DEP_RE=/kaucij|kaution|\bpolog|depozit|jam[cč]evin|mietsicherheit|security deposit/,RENT_RE=/najam|najamnin|stanarin|zakupnin|\bmiete|\brent\b|\bnajma\b/;
function depMark(tx,u){tx.type='income';tx.category='Kaution';if(u){tx.unitId=u.id}tx.forMonth='';S.icats=S.icats||[];if(!S.icats.includes('Kaution'))S.icats.push('Kaution')}
function endFix(u){if(!u||!u.end)return false;const cm=monthOf(todayISO());
  const startAfter=u.start&&u.start>u.end;
  const paidAfter=u.end<cm&&S.txs.some(t=>t.type==='rent'&&t.unitId===u.id&&(t.forMonth||monthOf(t.date))>addMonth(u.end,1));
  if(!startAfter&&!paidAfter)return false;
  u.end='';delete u.cancel;return true}
async function billsFromMail(meta){const P=(meta.files||[]).filter(f=>/pdf/i.test(f.type||'')||/\.pdf$/i.test(f.name||''));
  if(P.length<2)return [await billFromMail(meta)];const out=[];
  for(let i=0;i<P.length;i++){const b=await billFromMail(Object.assign({},meta,{files:[P[i]],text:''}));b.mid=meta.id+'#'+i;b.fname=P[i].name||'';out.push(b)}
  const W=out.filter(b=>b.amount!=null&&b.amount>0);if(W.length<2)return [await billFromMail(meta)];
  W.forEach((b,i)=>{b.part=(i+1)+'/'+W.length});return W}
async function billSplitOld(){if(!loggedIn()||!mailOn()||!bk().ek)return;const L=bills().filter(b=>b.status==='open'&&!b.part&&(b.files||[]).filter(f=>/pdf/i.test(f.type||'')||/\.pdf$/i.test(f.name||'')).length>1);if(!L.length)return;
  let n=0;for(const b of L){try{const nb=await billsFromMail({id:b.mid,from:b.from,subject:b.subject,date:b.recv,files:b.files,text:''});if(nb.length<2)continue;
    nb.forEach(x=>{x.propertyId=x.propertyId||b.propertyId;x.created=b.created});const A=bills(),i=A.indexOf(b);if(i<0)continue;A.splice(i,1,...nb);n+=nb.length-1}catch(e){}}
  if(n){billMatch();save();render();toast(n===1?'1 weitere Rechnung in einer Mail gefunden.':n+' weitere Rechnungen in Mails gefunden.')}}
{const _r=render;render=function(){try{if(S&&S.settings&&S.txs&&!S.settings.mig125){S.settings.mig125=1;let ch=0;
    S.txs.forEach(t=>{const h=nrm((t.name||'')+' '+(t.purpose||''));if(t.type==='rent'&&t.amount>0&&DEP_RE.test(h)&&!RENT_RE.test(h)){depMark(t,unitOf(t.unitId));ch++}});
    S.units.forEach(u=>{if(endFix(u))ch++});save();if(ch)setTimeout(()=>toast('Kaution und Kündigungsstand bei den Einheiten wurden korrigiert.'),600)}}catch(e){}return _r.apply(this,arguments)}}

/* 1.25.2: Kaution zurück zu Miete, wenn im Text auch Miete steht */
{const _r=render;render=function(){try{if(S&&S.settings&&S.txs&&!S.settings.mig1252){S.settings.mig1252=1;let ch=0;
  S.txs.forEach(t=>{if(t.type==='income'&&t.category==='Kaution'&&t.unitId&&unitOf(t.unitId)&&RENT_RE.test(nrm((t.name||'')+' '+(t.purpose||'')))){t.type='rent';t.category='';t.forMonth=monthOf(t.date);ch++}});
  save();if(ch)setTimeout(()=>toast(ch===1?'1 Mietzahlung wurde wieder als Miete erkannt.':ch+' Mietzahlungen wurden wieder als Miete erkannt.'),900)}}catch(e){}return _r.apply(this,arguments)}}

/* 1.25.3: Miete + Kaution in einer Überweisung aufteilen */
{const _r=render;render=function(){try{if(S&&S.settings&&S.txs&&!S.settings.mig1253){S.settings.mig1253=1;let ch=0;
  S.txs.forEach(t=>{const u=t.type==='rent'&&unitOf(t.unitId);if(u&&!(+t.dep)&&u.rent>0&&t.amount>u.rent+0.005&&DEP_RE.test(nrm((t.name||'')+' '+(t.purpose||'')))){t.dep=Math.round((t.amount-u.rent)*100)/100;ch++}});
  save();if(ch)setTimeout(()=>toast(ch===1?'1 Zahlung als Miete + Kaution aufgeteilt.':ch+' Zahlungen als Miete + Kaution aufgeteilt.'),1200)}}catch(e){}return _r.apply(this,arguments)}}

/* 1.25.4: eigene Ausgangsrechnungen (vom Kunden bezahlt) nicht als Eingangsrechnung */
function billOwnCheck(b,text){try{const F=invFound(),N=invNumbers(String(text||'').replace(/(\d{3,7})\.pdf/gi,'RN $1'));
  const hit=N.find(n=>F[n]&&(F[n].amount>0?(b.amount==null||Math.abs(F[n].amount-b.amount)<0.02):false));
  if(hit){b.status='ignored';b.own=true;b.ownNr=hit;return true}}catch(e){}return false}
async function billOwnOld(){if(S.settings&&S.settings.own1254)return;const L=bills().filter(b=>b.status==='open');let n=0;
  for(const b of L){let txt=(b.subject||'')+' '+(b.files||[]).map(f=>f.name||'').join(' ');
    for(const ff of b.files||[]){try{const sc=await scanBill(await mailFile(ff.fid),ff.type);txt+=' '+(sc&&sc.text||'')}catch(e){}}
    if(billOwnCheck(b,txt))n++}
  if(S.settings)S.settings.own1254=1;save();if(n){render();toast(n===1?'1 deiner eigenen Rechnungen wurde aus den Eingangsrechnungen genommen.':n+' deiner eigenen Rechnungen wurden aus den Eingangsrechnungen genommen.')}}

/* 1.25.5: Kündigung bei jedem Öffnen prüfen, nicht nur einmal */
{const _r=render;render=function(){try{if(S&&S.units&&S.txs){let ch=0;S.units.forEach(u=>{if(u.end&&endFix(u))ch++});if(ch){save();setTimeout(()=>toast(ch===1?'Eine Einheit ist wieder vermietet, die alte Kündigung wurde entfernt.':ch+' Einheiten sind wieder vermietet, alte Kündigungen wurden entfernt.'),700)}}}catch(e){}return _r.apply(this,arguments)}}

/* 1.26.0: Abruf über den Server (wie der Zeitplan), statt direkt aus der App */
let bkRunBusy=false;
async function bkRun(manual){if(bkRunBusy)return;bkRunBusy=true;if(manual)toast('Umsätze werden abgerufen …',8000);
  try{const j=await bkApi('/sched/run',{method:'POST',body:'{}'});await bkInbox();const b=bk();
    if(manual){if(j.skipped)toast('Gerade erst abgerufen. In ein paar Minuten geht es wieder.');
      else if(j.errs&&j.errs.length){const nm=uid=>{const c=b.conns.find(c=>c.accounts.some(a=>a.uid===uid));return c?c.aspsp.name:'Bank'};const D=j.details||j.errs.map(e=>({err:e}));
        toast('Fehler von der Bank: '+D.map(d=>nm(d.uid)+' ('+d.err+(d.msg?': '+d.msg:'')+')').join(' · '),12000)}
      else if(b.lastNew){NEU_ON=Date.now();nwToast(b.lastNew)}else toast('Abgerufen, keine neuen Umsätze.')}
    const g=await bkApi('/sched');Object.assign(bkSched,g,{ok:true});render()}
  catch(e){if(manual)toast(e.code==='NOT_FOUND'||e.code==='NO_SCHED'?'Der Server ist noch nicht aktualisiert.':'Abruf fehlgeschlagen: '+bkErrText(e),7000)}
  finally{bkRunBusy=false}}
document.addEventListener('click',e=>{if(e.target.closest('[data-act="bkRun"]'))bkRun(true)});

/* ===== 1.27.0: Vertrag nach dem Hochladen auch im eigenen Ordner speichern ===== */
{const _docSave=docSave;docSave=async function(){const p=docPick.pending,files=p?p.files.slice():[],before=(S.docs||[]).length;await _docSave.apply(this,arguments);if((S.docs||[]).length>before&&files.length)ctrFolderAsk(files)}}
async function ctrDir(){try{return await idbGet(KV,'ctr-dir')}catch(e){return null}}
async function ctrFolderAsk(files){ctrFolderAsk.files=files;const h=window.showDirectoryPicker?await ctrDir():null;
  modal('<h3>Auch im Ordner speichern?</h3><p class="hint">'+(window.showDirectoryPicker?(h?'Der Vertrag wird zusätzlich in deinem Ordner „'+esc(h.name)+'“ auf diesem PC gespeichert.':'Beim ersten Mal wählst du den Ordner einmal aus, zum Beispiel „Najam Ugovori Pula“. Danach speichert die App direkt dorthin.'):'Es öffnet sich das Teilen-Menü. Wähle Google Drive und dort den Ordner „Najam Ugovori Pula“.')+'</p>'
    +'<div class="mact">'+(h?'<button data-act="ctrDirNew">Anderen Ordner</button>':'')+'<button data-act="close">Nein</button><button class="primary" data-act="ctrDirYes">Ja</button></div>')}
async function ctrFolderSave(fresh){const files=ctrFolderAsk.files||[];if(!files.length)return;closeModal();
  if(window.showDirectoryPicker){try{let h=fresh?null:await ctrDir();
      if(h){let st=await h.queryPermission({mode:'readwrite'});if(st!=='granted')st=await h.requestPermission({mode:'readwrite'});if(st!=='granted')h=null}
      if(!h){h=await showDirectoryPicker({id:'djc-vertraege',mode:'readwrite',startIn:'documents'});try{await idbSet(KV,'ctr-dir',h)}catch(e){}}
      for(const f of files){let name=f.name||'Vertrag.pdf',i=1;const m=name.match(/^(.*?)(\.[^.]*)?$/);
        while(true){try{await h.getFileHandle(name);i++;name=m[1]+' ('+i+')'+(m[2]||'')}catch(e){break}}
        const fh=await h.getFileHandle(name,{create:true}),w=await fh.createWritable();await w.write(f);await w.close()}
      toast(files.length===1?'Auch im Ordner „'+h.name+'“ gespeichert.':files.length+' Dateien im Ordner „'+h.name+'“ gespeichert.')}
    catch(e){if(e&&e.name==='AbortError')return;toast('Speichern im Ordner hat nicht geklappt.')}return}
  try{if(navigator.canShare&&navigator.canShare({files})){await navigator.share({files,title:tr('Mietvertrag')});return}}catch(e){if(e&&e.name==='AbortError')return}
  files.forEach(f=>{const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name||'Vertrag.pdf';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000)});toast('Datei wurde heruntergeladen.')}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act="ctrDirYes"],[data-act="ctrDirNew"]');if(b)ctrFolderSave(b.dataset.act==='ctrDirNew')});

/* 1.28.0: Konto bei Eintrag von Hand nachträglich wählen */
document.addEventListener('change',e=>{const t=e.target;if(t.dataset&&t.dataset.tx&&t.dataset.f==='accountId'){setTimeout(()=>{render();toast(t.value?'Zählt jetzt im Kontostand mit, bis die Bank die Buchung liefert.':'Ohne Konto, zählt nicht im Kontostand.')},0)}});
/* ===== 1.28.1: Krankenkasse/Kindergeld/Steuererstattung einheitlich; Firma-Einnahmen außerhalb des Firmenkontos sichtbar ===== */
/* Krankenkasse und Kindergeld vor allgemeinem „Erstattung“ prüfen (AOK-Erstattung ist keine Steuererstattung) */
{const pri=x=>x[1]==='Krankenkasse'?0:x[1]==='Kindergeld'?1:2;const cp=IDICT.map((x,i)=>[x,i]).sort((a,b)=>pri(a[0])-pri(b[0])||a[1]-b[1]).map(x=>x[0]);IDICT.length=0;cp.forEach(x=>IDICT.push(x))}
{const _r=render;render=function(){try{if(S&&S.settings&&S.txs&&!S.settings.mig1281){S.settings.mig1281=1;let ch=0;S.learn=S.learn||{};
  S.txs.forEach(t=>{if(t.type!=='income'||!(t.amount>0)||(t.category&&!['Sonstige Einnahmen','Steuererstattung','Erstattung'].includes(t.category)))return;const h=nrm((t.name||'')+' '+(t.purpose||''));const m=IDICT.find(([re])=>re.test(h));if(!m||m[1]===t.category)return;if(t.category&&t.category!=='Sonstige Einnahmen'&&!['Krankenkasse','Kindergeld'].includes(m[1]))return;
    if(!S.icats.includes(m[1]))S.icats.push(m[1]);t.category=m[1];ch++;const k=learnKey(t);if(k&&S.learn[k]&&S.learn[k].t==='income')S.learn[k].c=m[1]});
  save();if(ch)setTimeout(()=>toast(ch===1?'1 Einnahme neu einsortiert (z. B. Krankenkasse).':ch+' Einnahmen neu einsortiert (z. B. Krankenkasse).'),1400)}}catch(e){}return _r.apply(this,arguments)}}
{const _ts=txSource;txSource=function(t){const k=_ts(t);try{if(k==='Firma'&&t.type==='income'&&accArea(accOf(t.accountId))!=='firma')return 'Firma · nicht vom Firmenkonto'}catch(e){}return k}}

/* ===== 1.29.0: Mietverlauf, Verträge aktuell/früher, Nebenkosten aus dem Vertrag, Fixkosten mit Zeitraum ===== */
const RH_CM=()=>monthOf(todayISO()),mfmt=ym=>ym&&ym.length>=7?ym.slice(5,7)+'/'+ym.slice(0,4):'';
function rhList(u){return (u.rents||[]).filter(r=>r&&r.from&&+r.rent>0).sort((a,b)=>a.from.localeCompare(b.from))}
function nkAt(u,ym){const R=rhList(u);if(!R.length)return +u.nk||0;let v=R[0].nk;R.forEach(r=>{if(r.from<=ym)v=r.nk});return +v||0}
const uDue=u=>(+u.rent||0)+(+u.nk||0);
function taxable(t){const u=unitOf(t.unitId),a=t.amount-(+t.dep||0);if(!u)return a;const m=t.forMonth||monthOf(t.date),r=rentAt(u,m),n=nkAt(u,m);return n>0&&r>0?a*r/(r+n):a}
function rentAt(u,ym){const R=rhList(u);if(!R.length)return +u.rent||0;let v=R[0].rent;R.forEach(r=>{if(r.from<=ym)v=r.rent});return +v||0}
/* neue Miete ab Monat fm eintragen (alte bleibt für frühere Monate) */
function rhSet(u,fm,rent,doc,nk){const old=+u.rent||0,oNk=+u.nk||0;nk=nk==null?oNk:+nk||0;let R=rhList(u);if(!R.length&&old>0)R=[{from:u.start||'2000-01',rent:old,nk:oNk}];
  R=R.filter(r=>r.from<fm);const L=R[R.length-1];if(L&&Math.abs(L.rent-rent)<0.005&&Math.abs((+L.nk||0)-nk)<0.005){u.rents=R}else{const e={from:fm,rent,nk};if(doc)e.doc=doc;R.push(e);u.rents=R}
  u.rent=rentAt(u,RH_CM());u.nk=nkAt(u,RH_CM());return u.rents[u.rents.length-1]}
{const _r=render;render=function(){try{if(S&&S.units){const cm=RH_CM();S.units.forEach(u=>{if(rhList(u).length){u.rent=rentAt(u,cm);u.nk=nkAt(u,cm)}})}}catch(e){}return _r.apply(this,arguments)}}

/* Fixkosten mit Zeitraum */
function fxOn(f,ym){ym=typeof ym==='string'?ym:RH_CM();return (!f.from||f.from<=ym)&&(!f.to||f.to>=ym)}
function fxLbl(f){const cm=RH_CM();if(f.to&&f.to<cm)return ' · <span class="neg">beendet '+mfmt(f.to)+'</span>';if(f.from&&f.from>cm)return ' · ab '+mfmt(f.from);return f.to?' · bis '+mfmt(f.to):f.from?' · seit '+mfmt(f.from):''}
{const _fd=fixDlg;fixDlg=function(pid,fid){_fd.apply(this,arguments);try{const f=fid?(S.fixcosts||[]).find(x=>x.id===fid):null,l=$('#f-funit')&&$('#f-funit').closest('label');if(!l)return;
  const d=document.createElement('div');d.className='grid2';d.innerHTML='<label>Gilt ab (leer = schon immer)<input type="month" id="f-ffrom" value="'+esc((f&&f.from)||'')+'"></label><label>Gilt bis (leer = weiterhin)<input type="month" id="f-fto" value="'+esc((f&&f.to)||'')+'"></label>';l.after(d)}catch(e){}}}

/* Verträge: aktuell / früher */
const isCtrDoc=d=>!!(d.cs||d.ce||/vertrag|ugovor|najam|aneks|anhang|verl[äa]nger|contract|lease/i.test((d.title||'')+' '+(d.name||'')));
/* aktuell = gilt heute; ein Vertrag, der erst später beginnt, heißt „kommt“. Ohne Datum gilt der neueste als aktuell */
function docTag(d,L){if(!isCtrDoc(d))return '';const T=todayISO(),C=L.filter(x=>isCtrDoc(x)&&!x.pastId),soon=x=>!!x.cs&&x.cs>T,cur=C.find(x=>!soon(x)&&!(x.ce&&x.ce<T))||C.find(x=>!soon(x));
  const per=d.cs?mfmt(d.cs.slice(0,7))+'–'+(d.ce?mfmt(d.ce.slice(0,7)):'offen')+' · ':'';
  return !d.pastId&&soon(d)?'<b class="warn">kommt</b> · '+per:cur&&(d===cur||(d.cs&&d.cs===cur.cs&&d.ce===cur.ce))?'<b class="pos">aktuell</b> · '+per:'früher · '+per}

/* Nebenkosten aus dem Vertrag: was zahlt der Mieter? */
const COST_K=[['muell','Müllabfuhr',/odvo[zž]\w*\s+(?:\w+\s+)?(?:otpad|sme[cć])|otpad\w*|sme[cć]\w*|m[üu]ll\w*|abfall\w*|garbage|waste|rubbish/],
  ['komunal','Komunalna naknada',/komunaln\w*\s+naknad\w*/],['wasser','Wasser',/\bvod[aeuo]\b|vodoopskrb\w*|odvodnj\w*|wasser\w*|\bwater\b/],
  ['strom','Strom',/struj\w*|elektri[cč]n\w*\s+energ\w*|\bstrom\w*|electricity/],['gas','Gas',/\bplin\w*|\bgas\b/],['pricuva','Pričuva',/pri[cč]uv\w*|hausgeld|reserve\s+fund/],
  ['heizung','Heizung',/grijanj\w*|toplin\w*|heizung\w*|heating/],['internet','Internet / TV',/internet\w*|\btv\b|kabel\w*|\brtv\b|\bhrt\b/]];
const cNrm=t=>String(t||'').toLowerCase().replace(/đ/g,'d').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/\s+/g,' ');
const C_TEN=/najmoprim\w*|zakupnik\w*|\bmieter\w*|tenant|lessee/,C_LL=/najmodav\w*|zakupodav\w*|vermieter\w*|landlord|lessor/,
  C_VERB=/snos\w*|plac\w*|podmir\w*|na\s+teret\w*|tragt|zahlt|ubernimmt|pays?\b|bears?\b|responsible/,C_NEG=/\bne\s+(?:snosi|placa|podmiruje)|\bnicht\b|\bnot\b|\bkein\w*/;
function ctrCosts(text){const out=new Set();
  String(text||'').replace(/[ \t]+/g,' ').split(/\.\s+(?=[A-ZČĆŽŠĐÄÖÜ])|\n\s*\n|:\s*\n/).map(cNrm).forEach(sen=>{if(!C_TEN.test(sen)||!C_VERB.test(sen))return;
    sen.split(/,\s*(?:a|dok|docim|wahrend|whereas|while)\s|\s(?:a|dok|wahrend|whereas)\s+(?=najmo|zakup|mieter|vermieter|landlord|lessor|tenant|lessee)|,\s*(?=(?:der\s+|die\s+|the\s+)?(?:najmo|zakup|mieter|vermieter|landlord|lessor|tenant|lessee))/).forEach(cl=>{
      if(!C_TEN.test(cl)||C_LL.test(cl)||C_NEG.test(cl))return;COST_K.forEach(([k,,re])=>{if(re.test(cl))out.add(k)})})});
  return [...out]}
function ctrFxProps(u,o){if(!u||!o||!o.costs||!o.costs.length)return [];const sm=o.start?o.start.slice(0,7):addMonth(RH_CM(),1),one=S.units.filter(x=>x.propertyId===u.propertyId).length===1;
  return (S.fixcosts||[]).filter(f=>f.propertyId===u.propertyId&&(f.unitId===u.id||(!f.unitId&&one))&&fxOn(f,sm)).map(f=>{const t=cNrm(f.title||''),c=COST_K.find(([k,,re])=>o.costs.includes(k)&&re.test(t));return c?{f,k:c[0],lab:c[1],sm}:null}).filter(Boolean)}
function fxPropHtml(P){return P.length?'<div class="ctrb"><b>Kosten, die laut Vertrag der Mieter zahlt</b><small>Angehakt fällt bei den Fixkosten ab '+mfmt(P[0].sm)+' weg. Brutto→Netto rechnet dann ohne.</small>'+P.map(x=>'<label class="mgr"><input type="checkbox" data-ctrfx="'+x.f.id+'" data-sm="'+x.sm+'" checked><span class="it"><strong>'+esc(x.f.title)+' · '+eur(x.f.amount)+'</strong><small>Mieter zahlt '+esc(x.lab)+' ab '+mfmt(x.sm)+'</small></span></label>').join('')+'</div>':''}
function fxApplyChecked(){let n=0;document.querySelectorAll('#modal [data-ctrfx]').forEach(c=>{if(!c.checked)return;const f=(S.fixcosts||[]).find(x=>x.id===c.dataset.ctrfx);if(f){f.to=addMonth(c.dataset.sm,-1);n++}});return n}
{const _cp=ctrParse;ctrParse=function(text){const o=_cp.apply(this,arguments);try{const c=ctrCosts(text);if(c.length)o.costs=c}catch(e){}return o}}
{const _cb=ctrBox;ctrBox=function(u,o){let h=_cb.apply(this,arguments);try{if(o&&o.rent&&u&&+u.rent>0&&Math.abs(o.rent-u.rent)>0.005&&o.start)h=h.replace('</div>','<p class="hint">Die neue Miete gilt ab '+mfmt(o.start.slice(0,7))+'. Frühere Monate rechnet die App weiter mit '+eur(+u.rent)+'.</p></div>');h+=fxPropHtml(ctrFxProps(u,o))}catch(e){}return h}}

/* Miete aus dem Vertrag: neue Miete ab Vertragsbeginn, alte bleibt für frühere Monate */
var rhNew=null;
{const _ca=ctrApply;ctrApply=function(unitId,keys){const u=unitOf(unitId),p=docPick.pending,o=p&&p.ctr;const old=u?+u.rent||0:0,oNk=u?+u.nk||0:0,pastN=u?(u.past||[]).length:0,R0=u?JSON.stringify(u.rents||[]):'';
  let K=keys||[...document.querySelectorAll('#modal [data-ctr]')].filter(c=>c.checked&&!c.disabled).map(c=>c.dataset.ctr);
  if(u&&o&&o.start&&u.start&&K.includes('start')&&o.start.slice(0,7)>u.start&&(!o.tenant||!u.tenant||sameTenant(u.tenant,o.tenant)))K=K.filter(k=>k!=='start');
  const n=_ca.call(this,unitId,K);rhNew=null;
  try{const nNk=K.includes('nk')&&o&&o.nk?+o.nk:oNk,nw=+u.rent||0;if(u&&o&&(Math.abs(nw-old)>0.005||Math.abs(nNk-oNk)>0.005)){const sm=o.start?o.start.slice(0,7):addMonth(RH_CM(),1);
      if((u.past||[]).length>pastN||!old){u.rents=[{from:u.start||sm,rent:nw,nk:nNk}];u.nk=nNk;rhNew=u.rents[0]}
      else{u.rents=JSON.parse(R0);u.rent=old;u.nk=oNk;rhNew=rhSet(u,sm,nw,null,nNk)}}
    if(!keys)fxApplyChecked()}catch(e){}
  return n}}
function rhLinkDocs(unitId,ids,o){if(!ids.length)return;const D=(S.docs||[]).filter(d=>ids.includes(d.id));D.forEach(d=>{if(o&&o.start)d.cs=o.start;if(o&&o.end)d.ce=o.end});if(rhNew&&!rhNew.doc)rhNew.doc=ids[0];rhNew=null}
{const _ds=docSave;docSave=async function(){const p=docPick.pending,o=p&&p.ctr,uid0=p&&p.unitId,before=new Set((S.docs||[]).map(d=>d.id));await _ds.apply(this,arguments);
  try{const ids=(S.docs||[]).filter(d=>!before.has(d.id)).map(d=>d.id);if(ids.length){rhLinkDocs(uid0,ids,o);save()}}catch(e){}}}
{const _au=ctrAuto;ctrAuto=async function(unitId,F,o,title){const u=unitOf(unitId),old=u?+u.rent||0:0,P=ctrFxProps(u,o);await _au.apply(this,arguments);
  try{const c=ctrLast;if(c){rhLinkDocs(unitId,c.ids,o);save();const m=$('#modal .mact');if(m){let h='';
    const R=rhList(u),last=R[R.length-1];if(last&&last.from>RH_CM()&&Math.abs(last.rent-old)>0.005)h+='<p class="hint">Die neue Miete von '+eur(last.rent)+' gilt ab '+mfmt(last.from)+'. Bis dahin rechnet die App mit '+eur(old)+'.</p>';
    h+=fxPropHtml(P);if(h)m.insertAdjacentHTML('beforebegin',h)}}}catch(e){}}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act="ctrOk"]');if(!b)return;try{if(fxApplyChecked())save()}catch(x){}},true);

/* Miete von Hand ändern: ab welchem Monat? */
{const _eu=editUnit;editUnit=function(id){_eu.apply(this,arguments);try{const u=id&&unitOf(id),i=$('#f-rent');if(!u||!i)return;const l=i.closest('label'),w=document.createElement('label');w.id='rhfrom';w.hidden=true;
  w.innerHTML='Neue Miete gilt ab<input type="month" id="f-rfrom" value="'+addMonth(RH_CM(),1)+'"><small class="hint">Frühere Monate bleiben bei '+eur(+u.rent||0)+'.</small>';l.after(w);
  i.addEventListener('input',()=>{const v=parseDE(i.value||'0');w.hidden=!(+u.rent>0&&!isNaN(v)&&Math.abs(v-u.rent)>0.005)})}catch(e){}}}
document.addEventListener('click',e=>{return;/* ersetzt durch 1.30.0 */const b=null,u=null;
  const old=+u.rent||0,R0=JSON.stringify(u.rents||[]),fm=($('#f-rfrom')||{}).value||'',w=$('#rhfrom'),nwIn=parseDE(($('#f-rent')||{}).value||'');
  setTimeout(()=>{try{const nw=isNaN(nwIn)?0:nwIn;if(!old||Math.abs(nw-old)<0.005||!w||w.hidden)return;u.rents=JSON.parse(R0);u.rent=old;const sm=fm||addMonth(RH_CM(),1);rhSet(u,sm,nw);save();render();
    toast(sm>RH_CM()?'Neue Miete '+eur(nw)+' gilt ab '+mfmt(sm)+'.':'Miete '+eur(nw)+' gilt seit '+mfmt(sm)+'.')}catch(x){}},0)},true);

/* Mietverlauf in der Einheit */
function rhSection(u){return '';/* ersetzt durch rentBox (1.50.0) */const R=rhList(u);if(R.length<2)return '';const cm=RH_CM();
  return '<div class="h2row" style="margin-top:10px"><h3>Mietverlauf</h3></div><div class="elist kvs">'+R.slice().reverse().map((r,j)=>{const i=R.length-1-j,nx=R[i+1];
    const lab=r.from>cm?'ab '+mfmt(r.from)+' (geplant)':nx?mfmt(r.from)+' bis '+mfmt(addMonth(nx.from,-1)):'seit '+mfmt(r.from);
    return '<div class="erow"><span><button class="lnk" data-act="rhEdit" data-u="'+u.id+'" data-i="'+i+'">'+eur(r.rent)+(+r.nk>0?' + '+eur(r.nk)+' NK':'')+'</button><small>'+lab+(r.from<=cm&&!nx?' · <b class="pos">aktuell</b>':'')+'</small></span>'+(r.doc&&(S.docs||[]).some(d=>d.id===r.doc)?'<button class="small" data-act="docOpen" data-id="'+r.doc+'">Vertrag</button>':'')+'</div>'}).join('')+'</div>'}
{const _dsec=docSection;docSection=function(u){let h='';try{h=rhSection(u)}catch(e){}return h+_dsec.apply(this,arguments)}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act^="rh"]');if(!b)return;const a=b.dataset.act;
  if(a==='rhEdit'){const u=unitOf(b.dataset.u),R=u&&rhList(u),r=R&&R[+b.dataset.i];if(!r)return;
    modal('<h3>Miete bearbeiten</h3><div class="grid2"><label>Miete / Monat (€)<input id="f-rhr" inputmode="decimal" value="'+String(r.rent).replace('.',',')+'"></label><label>Nebenkosten / Monat (€)<input id="f-rhn" inputmode="decimal" value="'+(+r.nk?String(r.nk).replace('.',','):'')+'"></label><label>Gilt ab<input type="month" id="f-rhf" value="'+esc(r.from)+'"></label></div><div class="mact">'+(R.length>1?'<button class="danger" data-act="rhDel" data-u="'+u.id+'" data-i="'+b.dataset.i+'">Löschen</button>':'')+'<button data-act="rhBack" data-u="'+u.id+'">Abbrechen</button><button class="primary" data-act="rhSave" data-u="'+u.id+'" data-i="'+b.dataset.i+'">Speichern</button></div>')}
  else if(a==='rhSave'||a==='rhDel'){const u=unitOf(b.dataset.u),R=u&&rhList(u),i=+b.dataset.i;if(!R||!R[i])return;
    if(a==='rhSave'){const v=parseDE($('#f-rhr').value),f=$('#f-rhf').value;if(isNaN(v)||v<=0||!f){toast('Bitte Miete und Monat eingeben.');return}R[i].rent=v;R[i].from=f;const k=parseDE(($('#f-rhn')||{}).value||'0');R[i].nk=isNaN(k)?0:k}else R.splice(i,1);
    u.rents=R;u.rent=rentAt(u,RH_CM());u.nk=nkAt(u,RH_CM());save();closeModal();render();unitDetail(u.id)}
  else if(a==='rhBack'){closeModal();unitDetail(b.dataset.u)}});
I18N.push(['Mietverlauf','Rent history','Povijest najamnine'],['Miete bearbeiten','Edit rent','Uredi najamninu'],['Neue Miete gilt ab','New rent applies from','Nova najamnina vrijedi od'],['aktuell','current','aktualno'],['früher · ','earlier · ','ranije · '],['Gilt ab (leer = schon immer)','Applies from (empty = always)','Vrijedi od (prazno = oduvijek)'],['Gilt bis (leer = weiterhin)','Applies until (empty = ongoing)','Vrijedi do (prazno = i dalje)'],['Kosten, die laut Vertrag der Mieter zahlt','Costs the tenant pays under the contract','Troškovi koje prema ugovoru plaća najmoprimac']);

/* ===== 1.30.0: Nebenkosten-Pauschale je Einheit (Zahlung = Miete + Pauschale, Porez nur auf die Miete) ===== */
CTR_F.splice(2,0,['nk','Nebenkosten / Monat',v=>eur(v)]);
{const _co=ctrOld;ctrOld=function(u,k){return k==='nk'?(+u.nk||''):_co.apply(this,arguments)}}
{const _cp2=ctrParse;ctrParse=function(text){const o=_cp2.apply(this,arguments);try{const F=String(text||'').replace(/\s+/g,' ');
  const v=ctrMoney(F,'pau[sš]al\\w*\\s+iznos\\w*(?:\\s+\\S+){0,3}?\\s+tro[sš]k\\w*|pau[sš]al\\w*\\s+(?:za\\s+|für\\s+)?(?:re[zž]ij|tro[sš]k|nebenkost|betriebskost)\\w*|mjese[cč]n\\w*\\s+re[zž]ij\\w*|re[zž]ij\\w*|nebenkosten\\w*|betriebskosten\\w*|nebenkostenvorauszahlung|utilities|service\\s+charges?');
  if(v&&v!==o.rent&&v!==o.deposit)o.nk=v}catch(e){}return o}}
{const _eu2=editUnit;editUnit=function(id){_eu2.apply(this,arguments);try{const i=$('#f-rent');if(!i)return;const u=id?unitOf(id):null,l=i.closest('label'),w=document.createElement('label');
  w.innerHTML='Nebenkosten-Pauschale / Monat (€)<input id="f-nk" inputmode="decimal" value="'+(u&&+u.nk?String(u.nk).replace('.',','):'')+'" placeholder="leer = keine"><small class="hint">Zahlt der Mieter z. B. 1.000 € Miete + 400 € Nebenkosten, trägst du hier 400 ein. Erwartet werden dann 1.400 €, die Porez rechnet nur mit der Miete.</small>';l.after(w);
  const f=$('#rhfrom'),n=$('#f-nk');if(f&&u){w.after(f);const chk=()=>{const r=parseDE(i.value||'0'),k=parseDE(n.value||'0');f.hidden=!(+u.rent>0&&((!isNaN(r)&&Math.abs(r-u.rent)>0.005)||(!isNaN(k)&&Math.abs(k-(+u.nk||0))>0.005)))};i.addEventListener('input',chk);n.addEventListener('input',chk)}}catch(e){}}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act="saveUnit"]');if(!b)return;const id=b.dataset.id,u=id?unitOf(id):null,nkIn=parseDE(($('#f-nk')||{}).value||'0'),nk=isNaN(nkIn)?0:Math.max(0,nkIn);
  if(!u){const n0=S.units.length;setTimeout(()=>{try{if(S.units.length>n0&&nk){S.units[S.units.length-1].nk=nk;save();render()}}catch(x){}},0);return}
  const old=+u.rent||0,oNk=+u.nk||0,R0=JSON.stringify(u.rents||[]),fm=($('#f-rfrom')||{}).value||'',rIn=parseDE(($('#f-rent')||{}).value||'');
  setTimeout(()=>{try{const nw=isNaN(rIn)?old:rIn;if(Math.abs(nw-old)<0.005&&Math.abs(nk-oNk)<0.005)return;
    if(!old){u.nk=nk;save();render();winRefresh();return}
    u.rents=JSON.parse(R0);u.rent=old;u.nk=oNk;const sm=fm||addMonth(RH_CM(),1);rhSet(u,sm,nw,null,nk);save();render();winRefresh();
    toast((sm>RH_CM()?'Gilt ab ':'Gilt seit ')+mfmt(sm)+': '+eur(nw)+(nk?' + '+eur(nk)+' Nebenkosten':'')+'.')}catch(x){}},5)},true);

/* ===== 1.30.2: Aneks/Verlängerung besser lesen (Datum mit Klammer, Tenant mit OIB, Fälligkeit in Worten) ===== */
{const _cp3=ctrParse;ctrParse=function(text){const o=_cp3.apply(this,arguments);try{const F=String(text||'').replace(/\s+/g,' ');
  if(!o.start||!o.end){const per=new RegExp('(?:\\bod|\\bvom|\\bab|\\bfrom)\\s+'+CTR_D+'\\.?\\s*(?:\\([^)]{0,120}\\)\\s*)?(?:godine\\s*)?(?:\\bdo|\\bbis(?:\\s+zum)?|\\bto|\\buntil|-|–)\\s+'+CTR_D,'i').exec(F);
    if(per){const a=ctrDate(per[1],per[2],per[3]),b=ctrDate(per[4],per[5],per[6]);if(a&&b&&b>a){o.start=a;o.end=b}}}
  if(!o.start){const m=new RegExp('(?:primjenjuj\\w*\\s+se\\s+od|\\bod)\\s+'+CTR_D+'\\.?\\s*(?:\\([^)]{0,120}\\)\\s*)?[^.]{0,40}?(?:najamnin|pau[sš]al|primjen)','i').exec(F);if(m)o.start=ctrDate(m[1],m[2],m[3])}
  if(!o.tenant){const m=/([A-ZČĆŽŠĐ][a-zčćžšđäöüß]+(?:[ -][A-ZČĆŽŠĐ][a-zčćžšđäöüß]+){1,3}),[^()]{0,160}?OIB[:\s]*\d{11}\s*\(\s*(?:u\s+dalj\w*\s+tekstu|dalje)[:\s„“"]*najmoprim/i.exec(F);if(m)o.tenant=m[1]}
  if(!o.nk){const re=new RegExp('(?:pau[sš]al\\w*\\s+iznos\\w*|pau[sš]al\\w*\\s+(?:za\\s+)?(?:re[zž]ij|tro[sš]k)\\w*|nebenkosten\\w*|betriebskosten\\w*)[^€]{0,140}?(?:iznosi|betr[äa]g\\w*|von|:)\\s+'+CTR_N+'\\s*(?:€|eur)','gi');let m;while(!o.nk&&(m=re.exec(F))){const v=hrNum(m[1].replace(/\s/g,''));if(v>=10&&v<=20000&&v!==o.rent)o.nk=v}}
  if(!o.due){const W={prvog:1,drugog:2,trećeg:3,treceg:3,četvrtog:4,cetvrtog:4,petog:5,šestog:6,sestog:6,sedmog:7,osmog:8,devetog:9,desetog:10,petnaestog:15,dvadesetog:20};
    const m=/(?:najkasnije\s+)?do\s+(prvog|drugog|tre[cć]eg|[cč]etvrtog|petog|[sš]estog|sedmog|osmog|devetog|desetog|petnaestog|dvadesetog)\s+dana\s+u\s+mjesecu/i.exec(F);if(m)o.due=W[m[1].toLowerCase()]||0;if(!o.due)delete o.due}
}catch(e){}return o}}

/* ===== 1.30.3: Aneks/Verlängerung verschiebt den Mietbeginn nicht mehr; Reparatur für betroffene Einheiten ===== */
function sameTenant(a,b){if(!a||!b)return false;if(nkey(a)===nkey(b))return true;const A=nrm(a).split(/[\s,]+/).filter(x=>x.length>=4),B=nrm(b).split(/[\s,]+/);return A.some(x=>B.includes(x))}
{const _r=render;render=function(){try{if(S&&S.settings&&S.units&&!S.settings.mig1303){S.settings.mig1303=1;const cm=RH_CM();let fixed=[];
  S.units.forEach(u=>{if(!u.start||u.start<=cm||!u.tenant)return;const T=nrm(u.tenant).split(/[\s,]+/).filter(x=>x.length>=4);
    const P=S.txs.filter(t=>t.type==='rent'&&t.unitId===u.id&&(t.forMonth||monthOf(t.date))<u.start).sort((a,b)=>(a.forMonth||a.date).localeCompare(b.forMonth||b.date));
    if(!P.length||!P.some(t=>T.some(x=>nrm((t.name||'')+' '+(t.purpose||'')).includes(x))))return;
    const st=(P[0].forMonth||monthOf(P[0].date)),last=P[P.length-1],amt=Math.round((last.amount-(+last.dep||0))*100)/100;
    const R=rhList(u);if(!R.some(r=>r.from<=st))R.unshift({from:st,rent:amt,nk:0});u.rents=R;u.start=st;u.rent=rentAt(u,cm);u.nk=nkAt(u,cm);fixed.push(u)});
  if(fixed.length){save();setTimeout(()=>toast(fixed.map(u=>unitLabel(u)).join(', ')+': Mietbeginn repariert. Bitte im Mietverlauf die bisherige Miete prüfen.'),1500)}}}catch(e){}return _r.apply(this,arguments)}}
/* ===== 1.30.4: Geräte ohne Einheit einer Einheit zuordnen statt löschen ===== */
{const _dd=dupDlg;dupDlg=function(auto){const r=_dd.apply(this,arguments);try{const U=new Set(S.units.map(u=>u.id)),O=(S.devices||[]).filter(d=>!U.has(d.unitId));if(!r||!O.length)return r;
  const G={};O.forEach(d=>{(G[d.unitId||'-']=G[d.unitId||'-']||[]).push(d)});const empty=S.units.filter(u=>!(S.devices||[]).some(d=>d.unitId===u.id));
  const h=Object.entries(G).map(([k,a])=>'<div class="ctrb"><b>'+zahl(a.length,'Gerät gehörte','Geräte gehörten')+' zu einer Einheit, die es nicht mehr gibt</b><small>'+esc(a.map(d=>d.name+(d.year?' '+d.year:'')).join(', '))+'</small><label>Stattdessen dieser Einheit zuordnen<select data-orph="'+esc(k)+'"><option value="">– nicht zuordnen, löschen –</option>'+S.units.map(u=>'<option value="'+u.id+'"'+(empty.length===1&&empty[0].id===u.id?' selected':'')+'>'+esc(unitLabel(u))+'</option>').join('')+'</select></label></div>').join('');
  const hd=[...document.querySelectorAll('#modal h4.mgh')].find(x=>x.textContent==='Gekaufte Geräte');if(hd)hd.insertAdjacentHTML('beforebegin',h);
  const sync=()=>{document.querySelectorAll('#modal [data-orph]').forEach(s=>{(G[s.dataset.orph]||[]).forEach(d=>{const c=document.querySelector('#modal [data-dup="devices:'+d.id+'"]');if(c){c.checked=!s.value;c.closest('label').style.opacity=s.value?'.5':''}})});
    const n=document.querySelectorAll('#modal [data-dup]:checked').length,g=document.querySelector('#modal [data-act="dupGo"]');if(g)g.textContent=n?zahl(n,'Eintrag','Einträge')+' löschen':'Übernehmen'};
  document.querySelectorAll('#modal [data-orph]').forEach(s=>s.addEventListener('change',sync));sync()}catch(e){}return r}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act="dupGo"]');if(!b)return;let m=0;try{document.querySelectorAll('#modal [data-orph]').forEach(s=>{if(!s.value)return;(S.devices||[]).forEach(d=>{if((d.unitId||'-')===s.dataset.orph){d.unitId=s.value;m++}})});if(m)setTimeout(()=>toast(zahl(m,'Gerät','Geräte')+' zugeordnet.'),300)}catch(x){}},true);
/* ===== 1.31.0: Schlüssel in der Mieterwechsel-Checkliste (Anzahl), aus dem Vertrag lesbar; Doppelerkennung Geräte erweitert ===== */
DEV_SYN.forEach(g=>{if(g[0]==='uberdachungnadstresnica')g.push('ueberdachungnadstresnica','ueberdachung');if(g[0]==='smartlockschlussel')g.push('smartlockschluessel','smartlockkey','smartlockkeys','smartlockkljuc','smartkey')});
const KEY_W={jedan:1,jedna:1,jednu:1,jedno:1,dva:2,dvije:2,dvoje:2,tri:3,troje:3,[`četiri`]:4,cetiri:4,pet:5,ein:1,eine:1,einen:1,eins:1,zwei:2,drei:3,vier:4,['fünf']:5,fuenf:5,one:1,two:2,three:3,four:4,five:5};
const keyTxt=k=>{if(!k)return '';const a=[];if(+k.haus)a.push(k.haus+' '+(k.haus==1?'Schlüssel':'Schlüssel'));if(+k.smart)a.push(k.smart+' Smart-Lock-'+(k.smart==1?'Karte/Chip':'Karten/Chips'));if(k.note)a.push(k.note);return a.join(', ')};
const KEY_DEV=/schl[uü]e?ssel|\bkeys?\b|klju[cč]/i;
function ctrKeys(text){const F=String(text||'').replace(/\s+/g,' ').toLowerCase(),N='(\\d{1,2}|'+Object.keys(KEY_W).join('|')+')',o={};
  const num=v=>/^\d+$/.test(v)?+v:KEY_W[v]||0;
  let m=new RegExp(N+'\\s*(?:\\([^)]{0,20}\\)\\s*)?(?:komad\\w*\\s+|stück\\s+)?(?:pametn\\w*\\s+)?(?:kartic\\w*|[cč]ip\\w*|privjes\\w*|transponder\\w*|smart[- ]?lock[- ]?\\w*|chipkarte\\w*|chips?\\b)','i').exec(F);if(m&&num(m[1]))o.smart=num(m[1]);
  m=new RegExp(N+'\\s*(?:\\([^)]{0,20}\\)\\s*)?(?:komad\\w*\\s+|stück\\s+)?(?:\\bklju[cč]\\w*|schl[üu]e?ssel\\w*|\\bkeys?\\b)','i').exec(F);if(m&&num(m[1]))o.haus=num(m[1]);
  return o.haus||o.smart?o:null}
CTR_F.push(['keys','Schlüssel',v=>keyTxt(v)]);
{const _co2=ctrOld;ctrOld=function(u,k){return k==='keys'?keyTxt(u.keys):_co2.apply(this,arguments)}}
{const _cs=ctrSame;ctrSame=function(u,k,v){return k==='keys'?keyTxt(u.keys)===keyTxt(v):_cs.apply(this,arguments)}}
{const _cp4=ctrParse;ctrParse=function(text){const o=_cp4.apply(this,arguments);try{const k=ctrKeys(text);if(k)o.keys=k}catch(e){}return o}}
{const _ca2=ctrApply;ctrApply=function(unitId,keys){const u=unitOf(unitId),p=docPick.pending,o=p&&p.ctr,pastN=u?(u.past||[]).length:0,oldK=u&&u.keys;
  const K=keys||[...document.querySelectorAll('#modal [data-ctr]')].filter(c=>c.checked&&!c.disabled).map(c=>c.dataset.ctr);const n=_ca2.apply(this,arguments);
  try{if(u){if((u.past||[]).length>pastN){if(oldK)u.past[u.past.length-1].keys=oldK;u.keys=null}if(o&&o.keys&&K.includes('keys'))u.keys=Object.assign({},o.keys,{date:o.start||todayISO()})}}catch(e){}return n}}
/* Checkliste: Anzahl bei „Schlüssel“ */
{const _cl=clDlg;clDlg=function(id,kind){_cl.apply(this,arguments);try{const u=unitOf(id),r=document.querySelector('#modal [data-cl="schluessel"]');if(!u||!r)return;const lab=r.closest('label'),k=u.keys||{},ein=r.dataset.k==='einzug';
  if(!ein){const sp=lab.querySelector('span');if(sp&&keyTxt(k))sp.insertAdjacentHTML('afterbegin','<b>'+esc(keyTxt(k))+'</b> · ')}
  lab.insertAdjacentHTML('afterend','<div class="grid2 keyrow" style="margin:4px 0 10px 30px"><label>'+(ein?'Übergeben':'Bei Einzug übergeben')+': Schlüssel<input type="number" min="0" inputmode="numeric" data-key="haus" data-id="'+id+'" value="'+(+k.haus||'')+'"></label><label>Smart-Lock-Karten/Chips<input type="number" min="0" inputmode="numeric" data-key="smart" data-id="'+id+'" value="'+(+k.smart||'')+'"></label><label style="grid-column:1/-1">Sonstiges (z. B. Garage, Briefkasten)<input data-key="note" data-id="'+id+'" value="'+esc(k.note||'')+'"></label></div>')}catch(e){}}}
document.addEventListener('change',e=>{const t=e.target;if(!t.dataset||!t.dataset.key)return;const u=unitOf(t.dataset.id);if(!u)return;u.keys=u.keys||{};const f=t.dataset.key;u.keys[f]=f==='note'?t.value.trim():Math.max(0,parseInt(t.value||'0',10)||0);if(!u.keys.date)u.keys.date=todayISO();save()});
/* bisherige Schlüssel-Einträge unter „Geräte“ einmal in die Checkliste übernehmen */
{const _r=render;render=function(){try{if(S&&S.settings&&S.devices&&!S.settings.mig1310){S.settings.mig1310=1;let n=0;
  S.devices=S.devices.filter(d=>{if(!KEY_DEV.test(d.name||'')||/klima|schloss\s*tausch/i.test(d.name))return true;const u=unitOf(d.unitId);if(!u)return true;const c=parseInt(String(d.year||'').match(/\d+/)||'1',10)||1;u.keys=u.keys||{};
    const f=/smart|kartic|chip/i.test(d.name)?'smart':'haus';u.keys[f]=Math.max(+u.keys[f]||0,c<100?c:1);n++;return false});
  if(n){save();setTimeout(()=>toast(n+(n===1?' Schlüssel-Eintrag':' Schlüssel-Einträge')+' aus „Geräte“ in die Mieterwechsel-Checkliste übernommen.'),2200)}}}catch(e){}return _r.apply(this,arguments)}}
I18N.push(['Smart-Lock-Karten/Chips','Smart lock cards/fobs','Kartice/čipovi pametne brave'],['Sonstiges (z. B. Garage, Briefkasten)','Other (e.g. garage, mailbox)','Ostalo (npr. garaža, poštanski sandučić)'],['Übergeben','Handed over','Predano'],['Bei Einzug übergeben','Handed over at move-in','Predano pri useljenju']);
/* ===== 1.32.0: Alte Mieter unter Immobilien → Infos; OIB aus dem Vertrag; Namensänderung von Hand fragt nach ===== */
const pastAll=()=>{const L=[];S.units.forEach(u=>(u.past||[]).forEach(x=>{if(!x.id)x.id=uid();L.push({x,u})}));return L.sort((a,b)=>(b.x.end||'').localeCompare(a.x.end||''))};
function pastHtml(){const L=pastAll();return '<div class="h2row" style="margin-top:16px"><h3>Alte Mieter</h3><button class="small" data-act="pastDlg">+ Alter Mieter</button></div>'
  +(L.length?(()=>{const row=({x,u})=>'<button class="erow ebtn" data-act="pastDlg" data-id="'+x.id+'"><span><b>'+esc(x.tenant||'–')+'</b><small>'+esc(unitLabel(u))+(x.oib?' · OIB '+esc(x.oib):'')+'</small></span><span class="num">'+(x.start?mfmt(x.start):'?')+' – '+(x.end?mfmt(x.end):'?')+' ›</span></button>';
    const G={};L.forEach(r=>{const y=(r.x.end||r.x.start||'').slice(0,4)||'Ohne Datum';(G[y]=G[y]||[]).push(r)});const Ys=Object.keys(G).sort((a,b)=>b.localeCompare(a));
    return Ys.map((y,i)=>'<details class="obj pastyr"'+(i===0?' open':'')+'><summary><span class="it"><strong>'+(y==='Ohne Datum'?y:'Ausgezogen '+y)+'</strong><small>'+G[y].length+(G[y].length===1?' Mieter':' Mieter')+'</small></span><span class="chev">›</span></summary><div class="elist kvs">'+G[y].map(row).join('')+'</div></details>').join('')})():'<p class="hint">Noch keine. Zieht ein Mieter aus, landet er automatisch hier. Ältere kannst du mit „+ Alter Mieter“ nachtragen.</p>')}
{const _vi=vInfos;vInfos=function(){return _vi.apply(this,arguments)+pastHtml()}}
function pastDlg(id){if(!id&&!S.units.length){toast('Lege zuerst eine Einheit an.');return}const f=id?pastAll().find(r=>r.x.id===id):null,x=f?f.x:{},uid0=f?f.u.id:'';
  modal('<h3>'+(f?'Alter Mieter':'Alten Mieter nachtragen')+'</h3><label>Name des Mieters<input id="f-pn" value="'+esc(x.tenant||'')+'"></label><label>Einheit<select id="f-pu">'+S.units.map(u=>'<option value="'+u.id+'"'+sel(u.id===uid0)+'>'+esc(unitLabel(u))+'</option>').join('')+'</select></label><div class="grid2"><label>Von<input type="month" id="f-ps" value="'+esc(x.start||'')+'"></label><label>Bis<input type="month" id="f-pe" value="'+esc(x.end||'')+'"></label></div><label>OIB<input id="f-po" inputmode="numeric" maxlength="11" value="'+esc(x.oib||'')+'"></label>'
   +'<div class="mact">'+(f?'<button class="danger" data-act="pastDel" data-id="'+x.id+'">Löschen</button>':'')+'<button data-act="close">Abbrechen</button><button class="primary" data-act="pastSave" data-id="'+(x.id||'')+'">Speichern</button></div>')}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act^="past"]');if(!b)return;const a=b.dataset.act;
  if(a==='pastDlg')pastDlg(b.dataset.id);
  else if(a==='pastSave'){const n=$('#f-pn').value.trim(),u=unitOf($('#f-pu').value),o=$('#f-po').value.replace(/\D/g,'');if(!n||!u){toast('Bitte Name und Einheit angeben.');return}if(o&&o.length!==11){toast('Die OIB hat 11 Ziffern.');return}
    let x=null;if(b.dataset.id){const f=pastAll().find(r=>r.x.id===b.dataset.id);if(f){x=f.x;if(f.u.id!==u.id){f.u.past=f.u.past.filter(y=>y!==x);(u.past=u.past||[]).push(x)}}}
    if(!x){x={id:uid()};(u.past=u.past||[]).push(x)}x.tenant=n;x.start=$('#f-ps').value;x.end=$('#f-pe').value;x.oib=o;save();closeModal();render();toast('Gespeichert.')}
  else if(a==='pastDel'){const f=pastAll().find(r=>r.x.id===b.dataset.id);if(f)ask('Alten Mieter „'+(f.x.tenant||'–')+'“ löschen?','Löschen',()=>{f.u.past=f.u.past.filter(y=>y!==f.x);save();render()})}});
/* OIB des Mieters aus dem Vertrag */
{const _cp5=ctrParse;ctrParse=function(text){const o=_cp5.apply(this,arguments);try{const F=String(text||'').replace(/\s+/g,' ');const m=/OIB[:\s]*(\d{11})\s*,?\s*\(\s*(?:u\s+dalj\w*\s+tekstu|dalje)[:\s„“"]*najmoprim/i.exec(F)||/najmoprim\w*[^.]{0,160}?OIB[:\s]*(\d{11})/i.exec(F);if(m)o.oib=m[1]}catch(e){}return o}}
CTR_F.push(['oib','OIB Mieter',v=>v]);
{const _co3=ctrOld;ctrOld=function(u,k){return k==='oib'?(u.oib||''):_co3.apply(this,arguments)}}
{const _ca3=ctrApply;ctrApply=function(unitId,keys){const u=unitOf(unitId),p=docPick.pending,o=p&&p.ctr,pastN=u?(u.past||[]).length:0,oldO=u&&u.oib;
  const K=keys||[...document.querySelectorAll('#modal [data-ctr]')].filter(c=>c.checked&&!c.disabled).map(c=>c.dataset.ctr);const n=_ca3.apply(this,arguments);
  try{if(u){if((u.past||[]).length>pastN){const l=u.past[u.past.length-1];if(oldO)l.oib=oldO;l.id=l.id||uid();u.oib=''}if(o&&o.oib&&K.includes('oib'))u.oib=o.oib}}catch(e){}return n}}
/* Name von Hand geändert: neuer Mieter oder nur Schreibweise? */
document.addEventListener('click',e=>{const b=e.target.closest('[data-act="saveUnit"]');if(!b||!b.dataset.id)return;const u=unitOf(b.dataset.id);if(!u)return;const old=(u.tenant||'').trim(),nw=(($('#f-tenant')||{}).value||'').trim();
  if(!old||!nw||nkey(old)===nkey(nw))return;const snap={tenant:old,start:u.start||'',end:u.end||addMonth(RH_CM(),-1),rent:+u.rent||0,oib:u.oib||'',keys:u.keys||null};
  setTimeout(()=>modal('<h3>Neuer Mieter?</h3><p>Du hast „'+esc(old)+'“ in „'+esc(nw)+'“ geändert.</p><div class="mact"><button data-act="tnFix">Nur Schreibweise korrigiert</button><button class="primary" data-act="tnNew" data-id="'+u.id+'" data-s="'+esc(JSON.stringify(snap))+'">Neuer Mieter</button></div>'),60)},true);
document.addEventListener('click',e=>{const b=e.target.closest('[data-act="tnNew"],[data-act="tnFix"]');if(!b)return;
  if(b.dataset.act==='tnNew'){const u=unitOf(b.dataset.id);if(u){const s=JSON.parse(b.dataset.s);s.id=uid();(u.past=u.past||[]).push(s);u.oib='';u.keys=null;delete u.cl;delete u.cancel;save();toast('„'+s.tenant+'“ steht jetzt unter Immobilien → Infos → Alte Mieter.')}}
  closeModal();render()});
I18N.push(['Alte Mieter','Former tenants','Bivši najmoprimci'],['+ Alter Mieter','+ Former tenant','+ Bivši najmoprimac'],['Alten Mieter nachtragen','Add former tenant','Dodaj bivšeg najmoprimca'],['Alter Mieter','Former tenant','Bivši najmoprimac'],['Neuer Mieter?','New tenant?','Novi najmoprimac?'],['Nur Schreibweise korrigiert','Just corrected the spelling','Samo ispravljen pravopis'],['Neuer Mieter','New tenant','Novi najmoprimac'],['Diesen alten Mieter löschen?','Delete this former tenant?','Obrisati ovog bivšeg najmoprimca?']);
/* ===== 1.33.0: Alte Verträge selbst hochladen (mehrere auf einmal), Auszug landet automatisch bei „Alte Mieter“ ===== */
/* Text aus Word (.docx) und OpenDocument (.odt) lesen – ohne Fremdbibliothek */
async function zipEntry(buf,name){const u=new Uint8Array(buf),dv=new DataView(u.buffer,u.byteOffset,u.byteLength);let e=u.length-22;while(e>=0&&dv.getUint32(e,true)!==0x06054b50)e--;if(e<0)return null;
  let p=dv.getUint32(e+16,true);const n=dv.getUint16(e+10,true);for(let i=0;i<n;i++){const meth=dv.getUint16(p+10,true),cs=dv.getUint32(p+20,true),fl=dv.getUint16(p+28,true),xl=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true),off=dv.getUint32(p+42,true);
    const nm=new TextDecoder().decode(u.subarray(p+46,p+46+fl));if(nm===name){const lfl=dv.getUint16(off+26,true),lxl=dv.getUint16(off+28,true),d=u.subarray(off+30+lfl+lxl,off+30+lfl+lxl+cs);
      if(meth===0)return new TextDecoder().decode(d);const s=new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'));return await new Response(s).text()}p+=46+fl+xl+cl}return null}
async function anyText(file){const n=(file.name||'').toLowerCase();if(/pdf/.test(file.type)||/\.pdf$/.test(n))return ctrText(file);
  const buf=await file.arrayBuffer();let x=await zipEntry(buf,'word/document.xml');if(x==null)x=await zipEntry(buf,'content.xml');if(x==null)return '';
  return x.replace(/<\/(?:w:p|text:p|text:h)>/g,'\n').replace(/<(?:w:tab|text:tab)\/?>/g,' ').replace(/<[^>]+>/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'")}
/* Mieter, Laufzeit und Ende auch aus älteren Vertragsmustern */
{const _cp6=ctrParse;ctrParse=function(text){const o=_cp6.apply(this,arguments);try{const F=String(text||'').replace(/\s+/g,' ');
  if(!o.tenant){const m=/s\s+jedne\s+strane\s+i\s+(.+?)(?:,|\s+iz\s|\s+OIB|\s+rod[jđ]en|\s+Br\.|\s*\()/i.exec(F);if(m){const n=ctrClean(m[1]);if(n)o.tenant=n}}
  if(o.tenant)o.tenant=o.tenant.replace(/\s+(?:br\.\s*putovnic\w*|br\.|iz\s|oib|rod[jđ]en)[\s\S]*$/i,'').trim();
  if(o.tenant){const i=F.indexOf(o.tenant);if(i>=0){const m=/OIB[:\s]*(\d{11})/.exec(F.slice(i,i+o.tenant.length+140));if(m)o.oib=m[1]}}
  if(o.start&&!o.end){const m=/(?:na\s+rok\s+od|vrijeme\s+od|f[üu]r\s+die\s+dauer\s+von|for\s+a\s+(?:term|period)\s+of)\s+(\d{1,2})\s*(?:\([^)]{0,30}\)\s*)?(?:mjesec|monat|month)/i.exec(F);
    if(m){const d=new Date(o.start+'T00:00:00');d.setMonth(d.getMonth()+(+m[1]));d.setDate(d.getDate()-1);o.end=d.toISOString().slice(0,10)}}}catch(e){}return o}}
/* passende Einheit aus dem Vertragstext erraten */
function ctrGuessUnit(text){const F=nrm(String(text||'').replace(/\s+/g,' ')),R={1:'i',2:'ii',3:'iii'};let best=null,bs=0;
  S.units.forEach(u=>{const p=propOf(u.propertyId)||{},nm=nrm(u.name||'');let s=0;
    nrm(p.name||'').split(/[^a-z0-9]+/).filter(w=>w.length>=4).forEach(w=>{if(F.includes(w))s+=4});
    const d=(nm.match(/\d/)||[])[0];if(d&&new RegExp('\\b(?:'+d+'\\.?|'+(R[d]||d)+'\\.)\\s*kat').test(F))s+=5;
    if(/prizem/.test(nm)&&/u\s+prizemlj|prizemlje\b(?!\s+iza)/.test(F)&&!/garsonijer|prizemlje\s+iza/.test(F))s+=5;
    if(/\bku[cć](?:a|e|i|u|om)\b|\bhaus\b|\bhouse\b/.test(F)&&/\bku[cć]a\b|\bhaus\b|house|villa/.test(nm+' '+nrm(p.name||'')))s+=6;
    if(/dvori/.test(nm)&&/garsonijer|prizemlje\s+iza|povr[sš]ine\s+(?:oko\s+)?1[0-9]\s*m/.test(F))s+=8;
    nm.split(/[^a-z0-9]+/).filter(w=>w.length>=4&&!/dvori/.test(w)).forEach(w=>{if(F.includes(w))s+=3});
    if(s>bs){bs=s;best=u}});return bs>=3?best:null}
/* Hochladen und prüfen */
let pastImp=null;
function pastImpPick(){const i=document.createElement('input');i.type='file';i.multiple=true;i.accept='.pdf,.docx,.odt,application/pdf';i.onchange=()=>pastImpRead([...i.files]);i.click()}
async function pastImpRead(F){if(!F.length)return;toast('Verträge werden gelesen …');const rows=[];
  for(const f of F){let t='';try{t=await anyText(f)}catch(e){}const o=await ctrParseAI(t,f),u=t?ctrGuessUnit(t):(o.object?ctrGuessUnit(o.object):null);
    const r={f,files:[f],name:o.tenant||'',oib:o.oib||'',start:(o.start||'').slice(0,7),end:(o.end||'').slice(0,7),unitId:u?u.id:'',read:!!t.trim()};
    const k=r.oib||(r.name?nkey(r.name):'');const same=k&&rows.find(x=>x.unitId===r.unitId&&((x.oib&&x.oib===r.oib)||(x.name&&sameTenant(x.name,r.name))));
    if(same){same.files.push(f);if(r.start&&(!same.start||r.start<same.start))same.start=r.start;if(r.end&&r.end>same.end)same.end=r.end;if(!same.oib)same.oib=r.oib}else rows.push(r)}
  rows.forEach(r=>{const u=unitOf(r.unitId);r.cur=!!(u&&u.tenant&&r.name&&sameTenant(u.tenant,r.name));r.on=!r.cur});pastImp=rows;pastImpDlg()}
function pastImpDlg(){const R=pastImp||[];
  modal('<div class="mhead"><div><h3>Alte Verträge</h3><small>'+R.length+' Mieter erkannt · bitte prüfen</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div><p class="hint">Was die App nicht lesen konnte (z. B. eingescannte Verträge), trägst du hier selbst ein. Steht in einem alten Vertrag nur die Laufzeit, ist „bis“ das Vertragsende – korrigiere es, wenn der Mieter länger blieb.</p>'
   +R.map((r,i)=>'<div class="ctrb"><label class="mgr" style="margin:0"><input type="checkbox" data-pi="'+i+'" data-f="on"'+(r.on?' checked':'')+'><span class="it"><strong>'+esc(r.files.map(f=>f.name).join(', '))+'</strong><small>'+(r.cur?'Ist dein aktueller Mieter – Vertrag wird nur bei der Einheit abgelegt':r.read?'':'Text nicht lesbar, bitte selbst ausfüllen')+'</small></span></label>'
     +'<div class="grid2"><label>Name<input data-pi="'+i+'" data-f="name" value="'+esc(r.name)+'"></label><label>Einheit<select data-pi="'+i+'" data-f="unitId"><option value="">– wählen –</option>'+S.units.map(u=>'<option value="'+u.id+'"'+sel(u.id===r.unitId)+'>'+esc(unitLabel(u))+'</option>').join('')+'</select></label><label>Von<input type="month" data-pi="'+i+'" data-f="start" value="'+esc(r.start)+'"></label><label>Bis<input type="month" data-pi="'+i+'" data-f="end" value="'+esc(r.end)+'"></label><label>OIB<input inputmode="numeric" maxlength="11" data-pi="'+i+'" data-f="oib" value="'+esc(r.oib)+'"></label></div></div>').join('')
   +'<div class="mact"><button data-act="close">Abbrechen</button><button class="primary" data-act="pastImpGo">Übernehmen</button></div>')}
document.addEventListener('input',e=>{const t=e.target;if(!t.dataset||t.dataset.pi==null||!pastImp)return;const r=pastImp[+t.dataset.pi];if(!r)return;r[t.dataset.f]=t.type==='checkbox'?t.checked:t.value});
document.addEventListener('change',e=>{const t=e.target;if(!t.dataset||t.dataset.pi==null||!pastImp)return;const r=pastImp[+t.dataset.pi];if(!r)return;r[t.dataset.f]=t.type==='checkbox'?t.checked:t.value});
async function pastImpGo(){const R=(pastImp||[]).filter(r=>r.on||r.cur);if(R.some(r=>r.on&&(!r.name||!r.unitId))){toast('Bitte bei jedem angehakten Vertrag Name und Einheit angeben.');return}
  closeModal();toast('Wird verschlüsselt gespeichert …');let nP=0,nD=0,big=[];
  for(const r of R){const u=unitOf(r.unitId);if(!u)continue;let x=null;
    if(r.on&&!r.cur){x=(u.past||[]).find(y=>nkey(y.tenant||'')===nkey(r.name)&&(y.start||'')===(r.start||''));
      if(!x){x={id:uid(),tenant:r.name.trim(),start:r.start,end:r.end,oib:(r.oib||'').replace(/\D/g,''),rent:0};(u.past=u.past||[]).push(x);nP++}else{if(!x.oib&&r.oib)x.oib=r.oib;if(!x.end&&r.end)x.end=r.end}}
    for(const f of r.files){try{const {buf,type}=await docShrink(f);if(buf.length>5*1048576){big.push(f.name);continue}if((S.docs||[]).some(d=>d.unitId===u.id&&d.size===buf.length)){if(x&&!(S.docs.find(d=>d.unitId===u.id&&d.size===buf.length)||{}).pastId)S.docs.find(d=>d.unitId===u.id&&d.size===buf.length).pastId=x.id;continue}const id=uid();await docPut(id,buf);S.docs=S.docs||[];
      S.docs.push({id,unitId:u.id,title:'Ugovor '+r.name+(r.start?' '+r.start.slice(0,4):''),name:f.name,type:type||'application/octet-stream',size:buf.length,date:(r.start||todayISO().slice(0,7))+'-01',cs:r.start?r.start+'-01':'',ce:r.end?r.end+'-01':'',pastId:x?x.id:'',rpo:'ok'});nD++}catch(e){}}}
  pastImp=null;save();render();toast(zahl(nP,'alter Mieter','alte Mieter')+' eingetragen, '+zahl(nD,'Vertrag','Verträge')+' abgelegt.'+(big.length?' Zu groß (über 5 MB): '+big.join(', '):''))}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act="pastImp"],[data-act="pastImpGo"]');if(!b)return;if(b.dataset.act==='pastImp')pastImpPick();else pastImpGo()});
/* Button und Vertrags-Links in „Alte Mieter“ */
{const _ph=pastHtml;pastHtml=function(){let h=_ph.apply(this,arguments);
  h=h.replace('<button class="small" data-act="pastDlg">+ Alter Mieter</button>','<span class="btns"><button class="small" data-act="pastImp">Alte Verträge hochladen</button> <button class="small" data-act="pastDlg">+ Alter Mieter</button></span>');
  return h}}
{const _pd=pastDlg;pastDlg=function(id){_pd.apply(this,arguments);try{if(!id)return;const D=(S.docs||[]).filter(d=>d.pastId===id);if(!D.length)return;const m=$('#modal .mact');if(m)m.insertAdjacentHTML('beforebegin','<div class="form">'+D.map(d=>'<button class="small" data-act="docOpen" data-id="'+d.id+'">'+esc(d.name)+'</button>').join('')+'</div>')}catch(e){}}}
/* Auszug: nach dem Auszugsmonat steht der Mieter automatisch bei „Alte Mieter“ */
function pastHas(u,t,st){return (u.past||[]).some(y=>sameTenant(y.tenant||'',t)&&(!st||!y.start||y.start===st))}
{const _r=render;render=function(){try{if(S&&S.units){const cm=RH_CM();let ch=0;S.units.forEach(u=>{if(u.tenant&&u.end&&u.end<cm&&u.outLogged!==u.tenant){if(!pastHas(u,u.tenant,u.start||'')){(u.past=u.past||[]).push({id:uid(),tenant:u.tenant,start:u.start||'',end:u.end,rent:+u.rent||0,oib:u.oib||'',keys:u.keys||null})}u.outLogged=u.tenant;ch++}});if(ch)save()}}catch(e){}return _r.apply(this,arguments)}}
/* kein doppelter Eintrag, wenn danach ein neuer Mieter kommt */
{const _ca4=ctrApply;ctrApply=function(unitId){const u=unitOf(unitId),n0=u?(u.past||[]).length:0;const n=_ca4.apply(this,arguments);try{if(u&&(u.past||[]).length>n0){const l=u.past[u.past.length-1];if(u.past.slice(0,-1).some(y=>sameTenant(y.tenant||'',l.tenant||'')&&(y.start||'')===(l.start||''))){u.past.pop()}delete u.outLogged}}catch(e){}return n}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act="tnNew"]');if(!b)return;try{const u=unitOf(b.dataset.id),s=JSON.parse(b.dataset.s);if(u&&pastHas(u,s.tenant,s.start)){b.dataset.act='tnFix';closeModal();delete u.outLogged;render()}}catch(x){}},true);
I18N.push(['Alte Verträge hochladen','Upload old contracts','Učitaj stare ugovore'],['Alte Verträge','Old contracts','Stari ugovori'],['Übernehmen','Apply','Preuzmi']);
/* ===== 1.33.1: Verträge eines ausgezogenen Mieters automatisch mit „Alte Mieter“ verknüpfen ===== */
function pastLinkDocs(u){try{(u.past||[]).forEach(x=>{if(!x.id)x.id=uid();const a=(x.start||'0000-00'),b=(x.end||'9999-99');
  (S.docs||[]).forEach(d=>{if(d.unitId!==u.id||d.pastId||!isCtrDoc(d))return;const m=((d.cs||d.date||'')+'').slice(0,7);if(!m)return;
    const nm=nrm((d.title||'')+' '+(d.name||'')),tk=nrm(x.tenant||'').split(/[\s,]+/).filter(w=>w.length>=4);
    if(m>=a&&m<=b&&(!(u.start&&u.start<=m&&!sameTenant(u.tenant||'',x.tenant||''))||tk.some(w=>nm.includes(w))))d.pastId=x.id})})}catch(e){}}
{const _r=render;render=function(){try{if(S&&S.units){const k=S.units.map(u=>(u.past||[]).length).join(',');if(k!==render._pk){render._pk=k;S.units.forEach(pastLinkDocs)}}}catch(e){}return _r.apply(this,arguments)}}
/* ===== 1.34.0: Sync – Änderungen vom anderen Gerät nicht mehr überschreiben =====
   Bisher gewann bei gleichzeitiger Änderung immer die eigene Kopie, auch für Einträge,
   die hier gar nicht geändert wurden. Jetzt merkt sich die App den letzten gemeinsamen Stand:
   Was hier unverändert ist, kommt vom Server; nur echte eigene Änderungen bleiben. */
let SYNC_BASE=null;
const sbKey=(k,id)=>k+'|'+id;
function sbMake(o){const m={};ARR_KEYS.forEach(k=>(o[k]||[]).forEach(x=>{if(x&&x.id)m[sbKey(k,x.id)]=JSON.stringify(x)}));return m}
async function sbSet(o){try{SYNC_BASE=sbMake(o);await idbSet(KV,'syncbase',SYNC_BASE)}catch(e){}}
(async()=>{try{SYNC_BASE=(await idbGet(KV,'syncbase'))||null}catch(e){}})();
{const _mi=mergeInto;mergeInto=function(local,server){try{if(SYNC_BASE){ARR_KEYS.forEach(k=>{const sv={};(server[k]||[]).forEach(y=>{if(y&&y.id)sv[y.id]=y});
  (local[k]||[]).forEach((x,i)=>{if(!x||!x.id||!sv[x.id])return;const b=SYNC_BASE[sbKey(k,x.id)];if(b!=null&&JSON.stringify(x)===b)local[k][i]=sv[x.id]})})}}catch(e){}
  return _mi.apply(this,arguments)}}
{const _sp=syncPush;syncPush=async function(){const r=await _sp.apply(this,arguments);try{if(loggedIn()&&!acct.dirty)await sbSet(exportS())}catch(e){}return r}}
{const _as=applyServer;applyServer=async function(obj){const r=await _as.apply(this,arguments);try{await sbSet(exportS())}catch(e){}return r}}
/* 1.34.1: einmalig – fehlende Reparatur aus der alten Najam-Excel (1. Kat, 09/2026) nachtragen */
{const _r=render;render=function(){try{if(S&&S.settings&&S.units&&!S.settings.mig1341){S.settings.mig1341=1;
  const u=S.units.find(x=>/\b1\.?\s*kat/i.test(x.name||'')&&/ben/i.test(((propOf(x.propertyId)||{}).name)||''));
  if(u&&!(S.repairs||[]).some(r=>r.unitId===u.id&&(r.date||'').slice(0,7)==='2026-09'&&/wasch|perilic|ves/i.test(r.title||''))){
    (S.repairs=S.repairs||[]).push({id:uid(),propertyId:u.propertyId,unitId:u.id,date:'2026-09',title:'Waschmaschine defekt',amount:249,ins:249,insPaid:true})}
  save()}}catch(e){}return _r.apply(this,arguments)}}

/* ===== 1.35.0: Verträge mit KI auswerten (über den eigenen Server, Text wird dort nicht gespeichert) ===== */
let aiOff=false;
const COST_OK=['muell','komunal','wasser','strom','gas','pricuva','heizung','internet'];
async function ctrPages(file){try{const n=(file.name||'').toLowerCase(),out=[];const shot=c=>c.toDataURL('image/jpeg',.7).split(',')[1];
  if(/^image\//.test(file.type)){const b=await createImageBitmap(file),k=Math.min(1,1600/Math.max(b.width,b.height)),c=document.createElement('canvas');c.width=b.width*k;c.height=b.height*k;c.getContext('2d').drawImage(b,0,0,c.width,c.height);return [shot(c)]}
  if(!(/pdf/.test(file.type)||/\.pdf$/.test(n)))return [];const L=await loadPdfjs(),pdf=await L.getDocument({isEvalSupported:false,data:new Uint8Array(await file.arrayBuffer())}).promise;
  for(let i=1;i<=Math.min(pdf.numPages,6);i++){const pg=await pdf.getPage(i),v0=pg.getViewport({scale:1}),v=pg.getViewport({scale:Math.min(2,1500/Math.max(v0.width,v0.height))}),c=document.createElement('canvas');c.width=v.width;c.height=v.height;await pg.render({canvasContext:c.getContext('2d'),viewport:v}).promise;out.push(shot(c))}return out}catch(e){return []}}
async function ctrParseAI(text,file){let scan=String(text||'').trim().length<200;
  let ocr=false;if(scan&&file){try{const t2=await ocrText(file);if(t2&&t2.trim().length>=200){text=t2;scan=false;ocr=true}}catch(e){}}
  const o=ctrParse(text||'');if(scan)o._scan=true;if(ocr)o._ocr=true;if(o.tenant&&/@|www\.|https?:/i.test(o.tenant))delete o.tenant;if(aiOff||!loggedIn()||(S.settings&&S.settings.aiCtr===false)){if(scan)scanNote();return o}if(scan&&!file)return o;
  try{const body=scan?{images:await ctrPages(file)}:{text:String(text).slice(0,60000)};if(scan&&!body.images.length)return o;
    const j=await Promise.race([api('/ai/contract',{method:'POST',body:JSON.stringify(body)}),new Promise((_,r)=>setTimeout(()=>r({code:'TIMEOUT'}),90000))]);const a=j&&j.data;if(!a)return o;
    const num=v=>{const n=typeof v==='number'?v:hrNum(String(v==null?'':v).replace(/[^\d.,-]/g,''));return isFinite(n)&&n>0?Math.round(n*100)/100:null},dt=v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v||''))?String(v):null;
    if(a.tenant&&String(a.tenant).trim().length>2&&!/@/.test(a.tenant))o.tenant=String(a.tenant).trim();
    if(/^\d{11}$/.test(String(a.tenantOib||'')))o.oib=String(a.tenantOib);
    if(dt(a.start))o.start=dt(a.start);if(dt(a.end))o.end=dt(a.end);
    const cur=String(a.currency||'EUR').toUpperCase();if(cur==='EUR'||cur==='€'){if(num(a.rent))o.rent=num(a.rent);if(num(a.nk))o.nk=num(a.nk);if(num(a.deposit))o.deposit=num(a.deposit)}
    if(num(a.dueDay)&&a.dueDay<=31)o.due=Math.round(num(a.dueDay));
    if(num(a.noticeDays))o.notice=Math.max(1,Math.round(num(a.noticeDays)/30));
    if(num(a.renewMonths))o.renew=Math.round(num(a.renewMonths));
    if(a.notarized===true)o.notar=true;
    if(a.keys&&(num(a.keys.haus)||num(a.keys.smart)||a.keys.note))o.keys={haus:num(a.keys.haus)||0,smart:num(a.keys.smart)||0,note:a.keys.note?String(a.keys.note).slice(0,80):''};
    if(Array.isArray(a.tenantPays)){const c=a.tenantPays.map(x=>String(x).toLowerCase()).filter(x=>COST_OK.includes(x));if(c.length)o.costs=c}
    if(Array.isArray(a.terms)){const t=a.terms.map(x=>String(x).trim()).filter(Boolean).slice(0,12);if(t.length)o.terms=t}
    if(a.isAmendment===true)o.amend=true;if(a.object)o.object=String(a.object).slice(0,200);o._ai=true}
  catch(e){if(e&&(e.status===501||e.code==='NO_AI'))aiOff=true}
  if(scan&&!o._ai)scanNote();
  return o}
/* Verlängerung und Sonderregeln übernehmen */
CTR_F.push(['renew','Verlängert sich um',v=>zahl(+v,'Monat','Monate')],['terms','Sonderregeln',v=>v.length+(v.length===1?' Punkt':' Punkte')]);
{const _co4=ctrOld;ctrOld=function(u,k){return k==='renew'?(+u.renew||''):k==='terms'?((u.terms||[]).join('|')):_co4.apply(this,arguments)}}
{const _cs2=ctrSame;ctrSame=function(u,k,v){return k==='terms'?(u.terms||[]).join('|')===(v||[]).join('|'):_cs2.apply(this,arguments)}}
{const _ca5=ctrApply;ctrApply=function(unitId,keys){const u=unitOf(unitId),p=docPick.pending,o=p&&p.ctr;const K=keys||[...document.querySelectorAll('#modal [data-ctr]')].filter(c=>c.checked&&!c.disabled).map(c=>c.dataset.ctr);const n=_ca5.apply(this,arguments);
  try{if(u&&o){if(o.renew&&K.includes('renew'))u.renew=o.renew;if(o.terms&&K.includes('terms'))u.terms=o.terms.slice()}}catch(e){}return n}}
{const _cb2=ctrBox;ctrBox=function(u,o){let h=_cb2.apply(this,arguments);try{if(o&&o._ai)h+='<p class="hint">Mit KI gelesen. Bitte kurz prüfen. <button class="lnk" data-act="aiOffT">KI-Auswertung ausschalten</button></p>'}catch(e){}return h}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act="aiOffT"]');if(!b)return;S.settings=S.settings||{};S.settings.aiCtr=false;save();toast('KI-Auswertung ist aus. Die App liest Verträge wieder nur auf dem Gerät.')});
/* Sonderregeln in der Einheit zeigen */
{const _ds3=docSection;docSection=function(u){let h='';try{if((u.terms||[]).length)h='<div class="h2row" style="margin-top:10px"><h3>Vertragsdetails</h3></div><ul class="hint" style="margin:4px 0 10px 18px">'+u.terms.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul>'}catch(e){}return h+_ds3.apply(this,arguments)}}
I18N.push(['Vertragsdetails','Contract details','Detalji ugovora'],['KI-Auswertung ausschalten','Turn off AI reading','Isključi čitanje umjetnom inteligencijom'],['Sonderregeln','Special terms','Posebne odredbe'],['Verlängert sich um','Renews for','Produljuje se za']);
/* ===== 1.36.0: Alte Verträge erkennen – egal wo sie hochgeladen werden ===== */
/* Ein Vertrag ist „alt“, wenn er abgelaufen ist oder vor dem jetzigen Mieter lag und jemand anderes Mieter war */
function ctrIsOld(u,o){if(!u||!o||!o.tenant)return false;if(u.tenant&&sameTenant(u.tenant,o.tenant))return false;
  const today=todayISO(),st=(o.start||'').slice(0,7);if(o.end&&o.end<today)return true;if(st&&u.start&&st<u.start)return true;return false}
async function pastFromCtr(u,o,files,ids){let x=(u.past||[]).find(y=>sameTenant(y.tenant||'',o.tenant)&&(!o.start||!y.start||y.start===o.start.slice(0,7)));
  if(!x){x={id:uid(),tenant:o.tenant,start:(o.start||'').slice(0,7),end:(o.end||'').slice(0,7),oib:o.oib||'',rent:+o.rent||0};(u.past=u.past||[]).push(x)}
  else{if(!x.oib&&o.oib)x.oib=o.oib;if(o.end&&(!x.end||o.end.slice(0,7)>x.end))x.end=o.end.slice(0,7);if(o.start&&(!x.start||o.start.slice(0,7)<x.start))x.start=o.start.slice(0,7)}
  for(const f of (files||[])){try{const {buf,type}=await docShrink(f);if(buf.length>5*1048576)continue;if((S.docs||[]).some(d=>d.unitId===u.id&&d.size===buf.length))continue;const id=uid();await docPut(id,buf);
    (S.docs=S.docs||[]).push({id,unitId:u.id,title:'Ugovor '+o.tenant+(o.start?' '+o.start.slice(0,4):''),name:f.name,type,size:buf.length,date:o.start||todayISO(),cs:o.start||'',ce:o.end||'',pastId:x.id,rpo:'ok'})}catch(e){}}
  (ids||[]).forEach(id=>{const d=(S.docs||[]).find(z=>z.id===id);if(d){d.pastId=x.id;d.unitId=u.id}});return x}
/* Upload bei der Einheit: alter Vertrag geht zu „Alte Mieter“ und ändert die Einheit nicht */
{const _au2=ctrAuto;ctrAuto=async function(unitId,F,o,title){const u=unitOf(unitId);if(!ctrIsOld(u,o))return _au2.apply(this,arguments);
  toast('Wird verschlüsselt gespeichert …');const x=await pastFromCtr(u,o,F);save();render();
  modal('<h3>Alter Vertrag erkannt</h3><p class="hint ok">„'+esc(o.tenant)+'“'+(x.start?' ('+mfmt(x.start)+(x.end?' – '+mfmt(x.end):'')+')':'')+' steht jetzt unter Immobilien → Infos → Alte Mieter, der Vertrag ist dort abgelegt.</p><p class="hint">Die Angaben deines jetzigen Mieters bei „'+esc(unitLabel(u))+'“ bleiben unverändert.</p><div class="mact"><button class="primary" data-act="close">OK</button></div>')}}
/* Einmalig: schon hochgeladene alte Verträge einsortieren (auch falsch zugeordnete) */
async function ctrSortOld(){const plan=[],st={seen:0,scan:0,noName:0,err:0,cur:0};const rows=[];st.notCtr=0;const PX=new Set();S.units.forEach(u=>(u.past||[]).forEach(x=>PX.add(x.id)));const free=d=>!d.pastId||!PX.has(d.pastId);st.all=(S.docs||[]).length;st.orph=(S.docs||[]).filter(d=>d.pastId&&!PX.has(d.pastId)).length;const cand=(S.docs||[]).filter(d=>free(d)&&(isCtrDoc(d)||/\.(pdf|docx?|odt)$/i.test(d.name||''))).map(d=>({id:d.id,unitId:d.unitId,name:d.name,type:d.type,date:d.date}));
  for(const d of cand){try{const u0=unitOf(d.unitId);if(!u0)continue;st.seen++;const cur=(S.docs||[]).filter(z=>z.unitId===d.unitId&&isCtrDoc(z)).sort((a,b)=>(b.date||'').localeCompare(a.date||''))[0];
      const buf=await docGet(d.id);const t=await anyText(new File([buf],d.name||'v.pdf',{type:d.type||''}));const L=unitLabel(u0),R=(w,n)=>rows.push({f:d.name||d.title||'',u:L,n:n||'',w});if(!t||t.trim().length<200){st.scan++;R('eingescannt – ohne KI nicht lesbar');continue}
      if(!isCtrDoc(d)&&!/ugovor\s*o\s*(najmu|zakupu)|najmoprim|zakupoprim|mietvertrag/i.test(t)){st.notCtr++;continue}const o=ctrParse(t);if(!o.tenant){st.noName++;R('kein Mietername erkannt');continue}
      const g=ctrGuessUnit(t),u=(g&&g.id!==u0.id&&!(u0.tenant&&sameTenant(u0.tenant,o.tenant)))?g:u0;
      if(u===u0&&cur&&cur.id===d.id&&!((d.date||'')<(u0.start||'')+'-01')){st.cur++;R('neuester Vertrag dieser Einheit – gilt als aktuell',o.tenant);continue}
      if(!ctrIsOld(u,o)){st.cur++;R('gilt als aktuell ('+(u.tenant&&sameTenant(u.tenant,o.tenant)?'gleicher Mieter wie jetzt eingetragen':'kein Ende/früherer Beginn erkannt')+')',o.tenant);continue}plan.push({doc:d.id,unit:u.id,moved:u.id!==u0.id,o});R('→ Alte Mieter'+(u.id!==u0.id?' bei '+unitLabel(u):''),o.tenant)}catch(e){st.err++;rows.push({f:d.name||d.title||'',u:unitOf(d.unitId)?unitLabel(unitOf(d.unitId)):'',n:'',w:'konnte nicht geladen werden'})}}
  /* erst am Ende auf den aktuellen Stand anwenden – auch wenn zwischendurch synchronisiert wurde */
  let nP=0,nM=0;for(const x of plan){const u=unitOf(x.unit),d=(S.docs||[]).find(z=>z.id===x.doc);if(!u||!d||(d.pastId&&PX.has(d.pastId)))continue;d.pastId='';const n0=(u.past||[]).length;if(x.moved)nM++;await pastFromCtr(u,x.o,[],[x.doc]);if((u.past||[]).length>n0)nP++}
  if(nP||nM){save();render()}ctrSortOld.last={nP,nM,rows,...st};return ctrSortOld.last}
{const _r=render;render=function(){try{if(S&&S.settings&&!S.settings.mig1360&&(S.docs||[]).length&&!locked&&!authOpen){S.settings.mig1360=1;save();setTimeout(()=>ctrSortOld().catch(()=>{}),4000)}}catch(e){}return _r.apply(this,arguments)}}
I18N.push(['Alter Vertrag erkannt','Old contract detected','Prepoznat stari ugovor']);
/* ===== 1.36.1: Version unter „Mehr“ sichtbar, alte Verträge per Knopf einsortieren ===== */
const APP_VER='1.57.1';
{const _vm=vMehr;vMehr=function(){const h=_vm.apply(this,arguments);return mehrSub()?h:h+'<p class="hint" style="text-align:center;margin:18px 0 8px">Version '+APP_VER+' · <button class="lnk" data-act="appReload">Neu laden</button></p>'}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act="appReload"],[data-act="ctrSort"]');if(!b)return;
  if(b.dataset.act==='appReload'){(async()=>{try{const R=await navigator.serviceWorker.getRegistrations();for(const r of R)await r.update()}catch(x){}location.reload()})()}
  else{toast('Verträge werden geprüft …');ctrSortOld(true).catch(()=>toast('Das hat nicht geklappt. Bitte erneut versuchen.'))}});
{const _cso=ctrSortOld;ctrSortOld=async function(manual){const r=await _cso.apply(this,arguments);if(!r)return r;
  let m=r.nP||r.nM?zahl(r.nP,'alter Mieter','alte Mieter')+' eingetragen'+(r.nM?', '+r.nM+' Verträge der richtigen Einheit zugeordnet':'')+'.':'Keine neuen alten Mieter gefunden.';
  if(manual){m+=' Dokumente in der App insgesamt: '+r.all+(r.orph?' (davon '+r.orph+' alte ohne Mieter-Eintrag)':'')+'. Geprüft: '+zahl(r.seen,'Vertrag','Verträge')+(r.scan?', '+r.scan+' eingescannt (ohne KI nicht lesbar)':'')+(r.noName?', '+r.noName+' ohne erkennbaren Mieternamen':'')+(r.cur?', '+r.cur+' gelten als aktuell':'')+(r.err?', '+r.err+' konnten nicht geladen werden':'')+'.';modal('<h3>Verträge geprüft</h3><p class="hint">'+esc(m)+'</p>'+(r.rows.length?'<ul class="hint" style="margin:6px 0 10px 18px">'+r.rows.map(x=>'<li><b>'+esc(x.f)+'</b>'+(x.u?' ('+esc(x.u)+')':'')+(x.n?' – '+esc(x.n):'')+': '+esc(x.w)+'</li>').join('')+'</ul>':'')+'<div class="mact"><button class="primary" data-act="close">OK</button></div>')}
  else if(r.nP||r.nM)toast(m);return r}}
{const _ph2=pastHtml;pastHtml=function(){return _ph2.apply(this,arguments).replace('<button class="small" data-act="pastImp">Alte Verträge hochladen</button>','<button class="small" data-act="ctrSort">Hochgeladene einsortieren</button> <button class="small" data-act="pastImp">Alte Verträge hochladen</button>')}}
I18N.push(['Neu laden','Reload','Ponovno učitaj'],['Hochgeladene einsortieren','Sort uploaded contracts','Razvrstaj učitane ugovore']);

/* 1.37.0: Verlauf nur fürs laufende Jahr – grün über, rot unter dem Stand vom Jahresbeginn */
function yearChart(ser,total,opt){ser=opt&&opt.ser||worthSeries(1);const T=todayISO(),Yr=T.slice(0,4),y0=Date.parse(Yr+'-01-01'),y1=Date.parse((+Yr+1)+'-01-01');
  let base=opt&&opt.base!=null?opt.base:yearStartTotal();
  const inY=ser.filter(s=>s.date>=Yr+'-01-01'&&s.date<T);if(base==null){if(!inY.length)return '';base=inY[0].value}
  const pts0=[{date:Yr+'-01-01',value:base}].concat(inY,[{date:T,value:total}]);
  const W=chartW(),WIDE=W>400,H=WIDE?Math.round(Math.min(240,Math.max(150,W*.3))):132,L=6,R=6,top=30,bot=20,vals=pts0.map(p=>p.value);let mn=Math.min(...vals),mx=Math.max(...vals);const pad=(mx-mn||Math.abs(base)*.02||1)*.18;mn-=pad;mx+=pad;
  const X=d=>L+(Date.parse(d)-y0)/(y1-y0)*(W-L-R),Yv=v=>top+(1-(v-mn)/(mx-mn))*(H-top-bot),by=Yv(base);
  const P=pts0.map(p=>[X(p.date),Yv(p.value)]),line=P.map(p=>p[0].toFixed(1)+','+p[1].toFixed(1)).join(' '),last=P[P.length-1];
  const area=P[0][0].toFixed(1)+','+by.toFixed(1)+' '+line+' '+last[0].toFixed(1)+','+by.toFixed(1);
  const diff=total-base,up=diff>=0,col=up?'var(--good)':'var(--bad)',pct=base?diff/Math.abs(base)*100:0;
  const M=MONTHS.map(m=>m[0]);let grid='';
  for(let m=0;m<12;m++){const x=X(Yr+'-'+String(m+1).padStart(2,'0')+'-01'),xm=X(Yr+'-'+String(m+1).padStart(2,'0')+'-15');const past=Date.parse(Yr+'-'+String(m+1).padStart(2,'0')+'-01')<=Date.parse(T);
    grid+=(m?'<line x1="'+x.toFixed(1)+'" y1="'+top+'" x2="'+x.toFixed(1)+'" y2="'+(H-bot)+'" stroke="var(--line)" stroke-width=".6" opacity=".55"/>':'')+'<text x="'+xm.toFixed(1)+'" y="'+(H-6)+'" class="ct" text-anchor="middle"'+(past?'':' opacity=".4"')+'>'+M[m]+'</text>'}
  const TW=WIDE?66:56,lx=W-R-TW,lbl=(up?'+':'−')+kfmt(Math.abs(diff)).replace('−','')+' € · '+(up?'+':'−')+Math.abs(pct).toFixed(1).replace('.',',')+' %';
  return '<svg class="chart ychart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Vermögen '+Yr+': '+(up?'über':'unter')+' dem Stand vom Jahresbeginn"><defs>'
   +'<clipPath id="yc-up"><rect x="0" y="0" width="'+W+'" height="'+by.toFixed(1)+'"/></clipPath><clipPath id="yc-dn"><rect x="0" y="'+by.toFixed(1)+'" width="'+W+'" height="'+(H-by).toFixed(1)+'"/></clipPath>'
   +'<linearGradient id="yg-up" gradientUnits="userSpaceOnUse" x1="0" y1="'+top+'" x2="0" y2="'+by.toFixed(1)+'"><stop offset="0" stop-color="var(--good)" stop-opacity=".42"/><stop offset="1" stop-color="var(--good)" stop-opacity=".02"/></linearGradient>'
   +'<linearGradient id="yg-dn" gradientUnits="userSpaceOnUse" x1="0" y1="'+(H-bot)+'" x2="0" y2="'+by.toFixed(1)+'"><stop offset="0" stop-color="var(--bad)" stop-opacity=".42"/><stop offset="1" stop-color="var(--bad)" stop-opacity=".02"/></linearGradient>'
   +'<filter id="yglow" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="2.2"/></filter></defs>'
   +grid
   +'<rect x="'+last[0].toFixed(1)+'" y="'+top+'" width="'+(W-R-last[0]).toFixed(1)+'" height="'+(H-top-bot)+'" fill="var(--raised)" opacity=".35" rx="4"/>'
   +'<polygon points="'+area+'" fill="url(#yg-up)" clip-path="url(#yc-up)"/><polygon points="'+area+'" fill="url(#yg-dn)" clip-path="url(#yc-dn)"/>'
   +'<line x1="'+L+'" y1="'+by.toFixed(1)+'" x2="'+(W-R)+'" y2="'+by.toFixed(1)+'" stroke="var(--muted)" stroke-width="1" stroke-dasharray="3 4" opacity=".8"/>'
   +'<g transform="translate('+L+',6)"><line x1="0" y1="9.5" x2="14" y2="9.5" stroke="var(--muted)" stroke-dasharray="3 3"/><text x="19" y="13.5" class="ct">Jahresbeginn '+kfmt(base)+' €</text></g>'
   +['up','dn'].map(k=>'<g clip-path="url(#yc-'+k+')"><polyline points="'+line+'" fill="none" stroke="var(--'+(k==='up'?'good':'bad')+')" stroke-width="5" opacity=".35" filter="url(#yglow)"/><polyline points="'+line+'" fill="none" stroke="var(--'+(k==='up'?'good':'bad')+')" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/></g>').join('')
   +((window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)?'':'<circle cx="'+last[0].toFixed(1)+'" cy="'+last[1].toFixed(1)+'" r="9" fill="'+col+'" opacity=".18"><animate attributeName="r" values="6;12;6" dur="2.4s" repeatCount="indefinite"/><animate attributeName="opacity" values=".3;0;.3" dur="2.4s" repeatCount="indefinite"/></circle>')
   +'<circle cx="'+last[0].toFixed(1)+'" cy="'+last[1].toFixed(1)+'" r="4.5" fill="'+col+'" stroke="var(--surface)" stroke-width="2"/>'
   +'<g transform="translate('+lx.toFixed(1)+',6)"><rect x="-'+TW+'" y="0" width="'+2*TW+'" height="19" rx="9.5" fill="'+col+'" opacity=".16"/><text x="0" y="13.5" text-anchor="middle" class="ct ytag" fill="'+col+'" style="fill:'+col+'">'+esc(lbl)+'</text></g>'
   +'</svg>'}

/* 1.38.0: Konten-Ansicht – eine Linie pro Konto plus weiße Gesamtlinie, laufendes Jahr */
const ACC_COL=['#6cb8ff','#3ddc97','#ffb02e','#b9a6ff','#ff8a66','#2dd4bf','#f472b6','#ffc94d'];
function accLinesChart(total){const T=todayISO(),Yr=T.slice(0,4),A=accsVis();if(A.length<2)return '';
  const D=[(+Yr-1)+'-12-31'];for(let m=1;m<12;m++){const d=new Date(Date.UTC(+Yr,m,0)).toISOString().slice(0,10);if(d<T)D.push(d)}D.push(T);
  const pr=propTotal();const S2=A.map((a,i)=>({a,c:ACC_COL[i%ACC_COL.length],v:D.map((d,j)=>j===D.length-1?((accValue(a)||{}).value||0):accValueAtB(a,d))})).sort((x,y)=>y.v[y.v.length-1]-x.v[x.v.length-1]);
  S2.forEach((x,i)=>x.c=ACC_COL[i%ACC_COL.length]);
  const tot=D.map((_,j)=>S2.reduce((s,x)=>s+x.v[j],0)+pr);tot[tot.length-1]=total;{const ys=yearStartTotal();if(ys!=null)tot[0]=ys}
  const W=chartW(),WIDE=W>400,H=WIDE?Math.round(Math.min(260,Math.max(180,W*.34))):170,L=6,R=44,top=12,bot=22,y0=Date.parse(Yr+'-01-01'),y1=Date.parse((+Yr+1)+'-01-01');
  const all=tot.concat(...S2.map(x=>x.v)),mn=Math.min(0,...all),mx=Math.max(...all)*1.08||1;
  const X=d=>L+(Date.parse(d)-y0)/(y1-y0)*(W-L-R),Y=v=>top+(1-(v-mn)/(mx-mn))*(H-top-bot);
  const pl=v=>v.map((x,j)=>X(j?D[j]:Yr+'-01-01').toFixed(1)+','+Y(x).toFixed(1)).join(' ');
  const MM=MONTHS.map(m=>m[0]);let g='';
  for(let m=0;m<12;m++){const d=Yr+'-'+String(m+1).padStart(2,'0')+'-01',x=X(d),xm=X(Yr+'-'+String(m+1).padStart(2,'0')+'-15');g+=(m?'<line x1="'+x.toFixed(1)+'" y1="'+top+'" x2="'+x.toFixed(1)+'" y2="'+(H-bot)+'" stroke="var(--line)" stroke-width=".6" opacity=".55"/>':'')+'<text x="'+xm.toFixed(1)+'" y="'+(H-6)+'" class="ct" text-anchor="middle"'+(d<=T?'':' opacity=".4"')+'>'+MM[m]+'</text>'}
  const lx=X(T),tp=pl(tot),ty0=Y(tot[0]);
  let ends=[{c:'var(--ink)',v:tot}].concat(S2).map(x=>({c:x.c,val:x.v[x.v.length-1],y:Y(x.v[x.v.length-1])})).sort((p,q)=>p.y-q.y);
  for(let i=1;i<ends.length;i++)if(ends[i].y-ends[i-1].y<11)ends[i].y=ends[i-1].y+11;
  const svg='<svg class="chart achart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Konten im Jahr '+Yr+'"><defs><linearGradient id="atg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--ink)" stop-opacity=".14"/><stop offset="1" stop-color="var(--ink)" stop-opacity="0"/></linearGradient></defs>'+g
   +'<polygon points="'+X(Yr+'-01-01').toFixed(1)+','+(H-bot)+' '+tp+' '+lx.toFixed(1)+','+(H-bot)+'" fill="url(#atg)"/>'
   +'<line x1="'+L+'" y1="'+ty0.toFixed(1)+'" x2="'+(W-R)+'" y2="'+ty0.toFixed(1)+'" stroke="var(--muted)" stroke-dasharray="3 4" opacity=".8"/>'
   +S2.map(x=>{const q=pl(x.v),e=x.v.length-1;return '<polyline points="'+q+'" fill="none" stroke="'+x.c+'" stroke-width="5" opacity=".16"/><polyline points="'+q+'" fill="none" stroke="'+x.c+'" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="'+lx.toFixed(1)+'" cy="'+Y(x.v[e]).toFixed(1)+'" r="3.4" fill="'+x.c+'" stroke="var(--surface)" stroke-width="1.5"/>'}).join('')
   +'<polyline points="'+tp+'" fill="none" stroke="var(--ink)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/><circle cx="'+lx.toFixed(1)+'" cy="'+Y(total).toFixed(1)+'" r="4.5" fill="var(--ink)" stroke="var(--surface)" stroke-width="1.5"/>'
   +ends.map(e=>'<text x="'+(Math.min(lx,W-R)+7).toFixed(1)+'" y="'+(e.y+3.5).toFixed(1)+'" class="ct" style="fill:'+e.c+';font-weight:700">'+kfmt(e.val)+'</text>').join('')+'</svg>';
  const row=(n,c,v,d,b)=>'<div class="ali'+(b?' tot':'')+'"><i style="background:'+c+'"></i><span>'+esc(n)+'</span><b class="num">'+eur(Math.round(v))+'</b><em class="num '+(d>=0?'pos':'neg')+'">'+(d>=0?'+':'−')+eur(Math.round(Math.abs(d)))+'</em></div>';
  return svg+'<div class="aleg">'+row('Gesamt','var(--ink)',total,total-tot[0],1)+S2.map(x=>row(x.a.name,x.c,x.v[x.v.length-1],x.v[x.v.length-1]-x.v[0])).join('')+'</div>'}

/* 1.39.0: Zeitstempel je Eintrag – beim Abgleich gewinnt die neuere Änderung */
let STAMP_C=null;
function stampAll(o,init){if(!o)return;const C=init||!STAMP_C?{}:STAMP_C,now=Date.now();
  ARR_KEYS.forEach(k=>(o[k]||[]).forEach(x=>{if(!x||!x.id)return;const m=x._m;delete x._m;const j=JSON.stringify(x);if(m!=null)x._m=m;const key=k+':'+x.id;
    if(!init&&STAMP_C&&STAMP_C[key]!==j)x._m=now;C[key]=j}));STAMP_C=C}
{const _ds=doSave;doSave=async function(){try{if(S)stampAll(S,!STAMP_C)}catch(e){}return _ds.apply(this,arguments)}}
{const _as2=applyServer;applyServer=async function(obj){const r=await _as2.apply(this,arguments);try{stampAll(S,true)}catch(e){}return r}}
{const _r=render;render=function(){try{if(S&&!STAMP_C)stampAll(S,true)}catch(e){}return _r.apply(this,arguments)}}
{const _mi2=mergeInto;mergeInto=function(local,server){const keep={};try{ARR_KEYS.forEach(k=>{(local[k]||[]).forEach(x=>{if(x&&x.id)keep[k+':'+x.id]=x})})}catch(e){}
  const r=_mi2.apply(this,arguments);
  try{ARR_KEYS.forEach(k=>{const sv={};(server[k]||[]).forEach(y=>{if(y&&y.id)sv[y.id]=y});
    (local[k]||[]).forEach((x,i)=>{if(!x||!x.id)return;const s=sv[x.id],l=keep[k+':'+x.id];if(!s||!l)return;const ls=l._m||0,ss=s._m||0;if(!ls&&!ss)return;local[k][i]=ss>ls?s:l})})}catch(e){}
  try{stampAll(local,true)}catch(e){}return r}}

/* 1.39.0: WLAN pro Objekt (verschlüsselt wie alles andere) */
function wifiHtml(p){const L=p.wifi||[];if(!L.length)return '<div class="empty sm">Noch kein WLAN eingetragen.</div>';
  return '<div class="list">'+L.map((w,i)=>'<div class="item wifi"><span class="it"><strong>'+esc(w.ssid||'WLAN')+'</strong><small>'+(w.note?esc(w.note)+' · ':'')+'Passwort: <span class="wpw" data-pw="'+esc(w.pass||'')+'">••••••••</span></small></span><span class="btns"><button class="small" data-act="wifiShow" data-i="'+i+'">Zeigen</button><button class="small" data-act="wifiCopy" data-i="'+i+'">Kopieren</button><button class="small" data-act="wifiEdit" data-i="'+i+'">Ändern</button></span></div>').join('')+'</div>'}
function wifiDlg(i){const p=akteP();if(!p)return;const w=i!=null?(p.wifi||[])[i]:{ssid:'',pass:'',note:''};if(!w)return;
  modal('<h3>'+(i!=null?'WLAN ändern':'Neues WLAN')+'</h3><p class="hint">Gilt für '+esc(p.name)+'. Wird verschlüsselt gespeichert.</p><label>Netzname (SSID)<input id="f-wss" value="'+esc(w.ssid||'')+'" autocomplete="off"></label><label>Passwort<input id="f-wpw" value="'+esc(w.pass||'')+'" autocomplete="off" spellcheck="false"></label><label>Hinweis (optional)<input id="f-wno" value="'+esc(w.note||'')+'" placeholder="z. B. Router im Flur, Gäste-Netz"></label><div class="mact">'+(i!=null?'<button class="danger" data-act="wifiDel" data-i="'+i+'">Löschen</button>':'')+'<button data-act="close">Abbrechen</button><button class="primary" data-act="wifiSave" data-i="'+(i!=null?i:'')+'">Speichern</button></div>')}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act^="wifi"]');if(!b)return;const a=b.dataset.act,p=akteP();if(!p)return;e.stopPropagation();e.preventDefault();const i=b.dataset.i===''||b.dataset.i==null?null:+b.dataset.i;
  if(a==='wifiAdd')wifiDlg(null);else if(a==='wifiEdit')wifiDlg(i);
  else if(a==='wifiShow'){const el=b.closest('.item').querySelector('.wpw');const on=el.textContent!=='••••••••';el.textContent=on?'••••••••':el.dataset.pw;b.textContent=on?'Zeigen':'Verbergen'}
  else if(a==='wifiCopy'){const w=(p.wifi||[])[i];if(w)navigator.clipboard.writeText(w.pass||'').then(()=>toast('Passwort kopiert.'),()=>toast('Kopieren ging nicht.'))}
  else if(a==='wifiDel')ask('WLAN „'+(((p.wifi||[])[i]||{}).ssid||'WLAN')+'“ löschen?','Löschen',()=>{p.wifi=(p.wifi||[]).filter((_,k)=>k!==i);save();render()});
  else if(a==='wifiSave'){const o={ssid:$('#f-wss').value.trim(),pass:$('#f-wpw').value,note:$('#f-wno').value.trim()};if(!o.ssid&&!o.pass){toast('Bitte Netzname oder Passwort eintragen.');return}p.wifi=p.wifi||[];if(i!=null)p.wifi[i]=o;else p.wifi.push(o);closeModal();save();render();toast('WLAN gespeichert.')}},true);

/* 1.39.0: Steuerzonen 2026 (§ 32a EStG) – wo du stehst und wann die nächste Stufe beginnt */
function margRate(x){if(x<=12348)return 0;if(x<=17799){const y=(x-12348)/1e4;return (2*914.51*y+1400)/1e4}if(x<=69878){const z=(x-17799)/1e4;return (2*173.10*z+2397)/1e4}return x<=277825?.42:.45}
function taxZones(G,J){const k=J?2:1,Z=[{to:12348*k,w:16,l:'0 %',n:'steuerfrei'},{to:17799*k,w:14,l:'14–24 %',n:'Zone 2'},{to:69878*k,w:40,l:'24–42 %',n:'Zone 3'},{to:277825*k,w:20,l:'42 %',n:'Spitzensteuersatz'},{to:Infinity,w:10,l:'45 %',n:'Reichensteuer'}];
  const x=Math.max(0,G||0);let pos=0,from=0,zi=0;for(let i=0;i<Z.length;i++){const z=Z[i];if(x<=z.to){zi=i;const span=(z.to===Infinity?z.to:z.to)-from;pos+=z.to===Infinity?z.w*.3:z.w*((x-from)/span);break}pos+=z.w;from=z.to}
  const mr=Math.round(margRate(x/k)*100),nx=Z[zi].to,next=Z[zi+1];
  const cols=['var(--good)','#9bd36b','var(--warn)','var(--bad)','#c0306a'];
  return '<section class="tzone"><div class="h2row"><h3>Deine Steuerstufe '+todayISO().slice(0,4)+'</h3></div>'
   +'<div class="tzbar">'+Z.map((z,i)=>'<span style="flex:'+z.w+';background:'+cols[i]+(i===zi?'':';opacity:.38')+'"></span>').join('')+'<i class="tzmk" style="left:'+pos.toFixed(1)+'%"></i></div>'
   +'<div class="tzlab">'+Z.map((z,i)=>'<span style="flex:'+z.w+'"'+(i===zi?' class="on"':'')+'>'+z.l+'</span>').join('')+'</div>'
   +'<p class="hint">Zu versteuerndes Einkommen'+(J?' (ihr beide zusammen)':'')+', hochgerechnet: <b class="num">'+eur(Math.round(x))+'</b>. Du liegst in <b>'+Z[zi].n+'</b>'+(mr?': jeder weitere Euro Gewinn kostet etwa <b>'+mr+' %</b> Einkommensteuer':'')+'.'
   +(next&&nx!==Infinity?' Noch <b class="num">'+eur(Math.round(nx-x+1))+'</b> bis '+(zi===0?'die Steuer beginnt (14 %)':zi===2?'zum Spitzensteuersatz (42 %)':'zur nächsten Stufe ('+next.l+')')+'.':'')
   +(J?' Bei Zusammenveranlagung gelten die doppelten Grenzen.':'')+' Gewerbesteuer richtet sich nach dem Gewinn, ab 24.500 €.</p></section>'}

/* 1.40.0: Bereiche mit eigenem Konto, eigenem Jahres-Chart und Monatsübersicht (Immobilien, Firma, Privat) */
const AREA_COL=['#3ddc97','#6cb8ff','#ffb02e','#b9a6ff','#ff8a66','#2dd4bf'];
function areaAccs(k){return accsVis().filter(a=>accArea(a)===k)}
function areaChart(k){const A=areaAccs(k);if(!A.length)return '';const Yr=todayISO().slice(0,4),ye=(+Yr-1)+'-12-31';
  const dates=[...new Set(A.flatMap(a=>(a.history||[]).map(h=>h.date)))].sort();
  const ser=dates.map(d=>({date:d,value:A.reduce((s,a)=>s+accValueAtB(a,d),0)}));
  const total=A.reduce((s,a)=>s+((accValue(a)||{}).value||0),0),base=A.some(a=>(a.history||[]).length)?A.reduce((s,a)=>s+accValueAtB(a,ye),0):null;
  return yearChart(ser,total,{ser,base})||''}
function areaMonth(k){ui.am=ui.am||{};const off=ui.am[k]==null?-1:ui.am[k];const d=new Date();d.setDate(1);d.setMonth(d.getMonth()+off);const m=d.toISOString().slice(0,7);
  const ids=new Set(areaAccs(k).map(a=>a.id)),L=S.txs.filter(t=>(ids.has(t.accountId)||(k==='firma'&&t.biz))&&t.date.startsWith(m)).sort((a,b)=>b.date.localeCompare(a.date));
  const I=L.filter(t=>t.amount>0),O=L.filter(t=>t.amount<0),si=I.reduce((s,t)=>s+t.amount,0),so=O.reduce((s,t)=>s+t.amount,0);
  const sub=t=>{const u=t.unitId&&unitOf(t.unitId);return [u?unitLabel(u):'',t.biz&&k!=='firma'&&t.category!=='Firma'?'Firma':'',t.category||'',dfmt(t.date)].filter(Boolean).join(' · ')};
  const row=t=>'<button class="erow ebtn amtx" data-act="tx" data-id="'+t.id+'"><span><b>'+esc(t.name||'Buchung')+'</b><small>'+esc(sub(t))+'</small></span><span class="num '+(t.amount<0?'neg':'pos')+'">'+(t.amount<0?'−':'+')+eur(Math.abs(t.amount))+'</span></button>';
  return '<section class="card amon"><div class="h2row"><h3>'+esc(monthLabel(m))+'</h3><div class="mbar sm"><button class="ic" data-act="amPrev" data-k="'+k+'" aria-label="Vorheriger Monat">‹</button><button class="ic" data-act="amNext" data-k="'+k+'" aria-label="Nächster Monat"'+(off>=0?' disabled':'')+'>›</button></div></div>'
   +'<div class="amsum"><div><small>Einnahmen</small><b class="num pos">+'+eur(Math.round(si))+'</b></div><div><small>Ausgaben</small><b class="num neg">−'+eur(Math.round(Math.abs(so)))+'</b></div><div><small>Ergebnis</small><b class="num">'+eur(Math.round(si+so))+'</b></div></div>'
   +(L.length?'<details class="amd" data-amk="'+k+'-i"'+((ui.amOpen||{})[k+'-i']?' open':'')+'><summary>Einnahmen ('+I.length+')</summary><div class="elist kvs">'+(I.map(row).join('')||'<p class="hint">Keine.</p>')+'</div></details><details class="amd" data-amk="'+k+'-o"'+((ui.amOpen||{})[k+'-o']?' open':'')+'><summary>Ausgaben ('+O.length+')</summary><div class="elist kvs">'+(O.map(row).join('')||'<p class="hint">Keine.</p>')+'</div></details>':'<p class="hint">In diesem Monat keine Buchungen.</p>')+'</section>'}
function areaHead(k,label){const A=areaAccs(k);if(!A.length)return '';
  return '<section class="card ahead"><small class="alab">'+label+'</small>'+A.map((a,i)=>{const v=accValue(a)||{};return '<a class="aacc" href="#konten"><i style="background:'+AREA_COL[(k==='immo'?0:k==='firma'?1:2)+i*2%6]+'"></i><span><b>'+esc(a.name)+'</b><small>'+(v.date?'Stand '+dfmt(v.date):'noch kein Stand')+'</small></span><b class="num">'+eur(Math.round(v.value||0))+'</b></a>'}).join('')
   +'<div class="wchart">'+areaChart(k)+'</div></section>'}
function vPrivat(){const A=areaAccs('privat');
  return '<div class="h2row"><h2>Privat</h2><a class="small lnk" href="#konten">Alle Konten ›</a></div>'
   +(A.length?areaHead('privat','Private Konten')+dupTip('privat')+areaMonth('privat'):dupTip('privat')+'<div class="empty">Noch kein privates Konto. Unter <a class="lnk" href="#konten">Konten</a> ein Konto öffnen, „Bearbeiten“ tippen und den Bereich auf „Privat“ stellen.</div>')}
{const _vim=vImmo;vImmo=function(){const h=_vim.apply(this,arguments);if((ui.immo||'miete')!=='miete'||!areaAccs('immo').length)return h;
  let o=h;const i=o.indexOf('<div class="mbar">');const H=areaHead('immo','Mieteinnahmen-Konto'),M=areaMonth('immo');o=i>0?o.slice(0,i)+H+o.slice(i):o+H;
  const hs=o.indexOf('<section class="hero" data-act="nettoDlg"'),he=hs>0?o.indexOf('</section>',hs):-1;return he>0?o.slice(0,he+10)+M+o.slice(he+10):o+M}}
{const _vid=vImmo;vImmo=function(){const h=_vid.apply(this,arguments),t=(ui.immo||'miete')==='miete'?dupTip('immo'):'',i=h.indexOf('<div class="mbar">');return !t?h:i>0?h.slice(0,i)+t+h.slice(i):t+h}}
{const _vfi=vFirma;vFirma=function(){const h=_vfi.apply(this,arguments);if(!areaAccs('firma').length)return h;const c=areaHead('firma','Firmenkonto');
  const i=h.indexOf('</div>');return i>0&&h.slice(0,i).includes('<h2')?h.slice(0,i+6)+c+h.slice(i+6):c+h}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act="amPrev"],[data-act="amNext"]');if(!b)return;e.preventDefault();e.stopPropagation();ui.am=ui.am||{};const k=b.dataset.k,o=ui.am[k]==null?-1:ui.am[k];ui.am[k]=b.dataset.act==='amPrev'?o-1:Math.min(0,o+1);saveUi();render()},true);

I18N.push(['Alle Konten ›','All accounts ›','Svi računi ›'],['Private Konten','Private accounts','Privatni računi'],['Mieteinnahmen-Konto','Rental income account','Račun za najamnine'],['Ergebnis','Result','Rezultat'],['Deine Steuerstufe','Your tax bracket','Tvoj porezni razred']);

{let wide0=window.innerWidth>=900;window.addEventListener('resize',()=>{const w=window.innerWidth>=900;if(w!==wide0){wide0=w;try{if(S&&!locked)render()}catch(e){}}})}

/* Steuer-Angaben */
function taxSet(){S.settings=S.settings||{};return S.settings.tax||(S.settings.tax={joint:false,partner:0,kvMode:'auto',kv:0,kgOff:false})}
const isKV=t=>/\baok\b|krankenkass|krankenvers|pflegevers|\btk\b|techniker kranken|barmer|\bdak\b|ikk|bkk|knappschaft/i.test((t.name||'')+' '+(t.purpose||''))&&!/leistung|erstatt/i.test(t.purpose||'');
const isKG=t=>/\baok\b|krankenkass|techniker kranken|barmer|\bdak\b|ikk|bkk/i.test((t.name||'')+' '+(t.purpose||''))&&/leistung|krankengeld/i.test((t.purpose||'')+' '+(t.name||''));
function taxSetDlg(){const T=taxSet(),X=firmaTax(+todayISO().slice(0,4));
  modal('<h3>Steuer-Angaben</h3><p class="hint">Damit die geschätzte Steuer näher an deinem Bescheid liegt. Alles bleibt verschlüsselt in deiner App.</p>'
   +'<label>Veranlagung<select id="f-tj"><option value="0"'+sel(!T.joint)+'>Einzeln (nur ich)</option><option value="1"'+sel(T.joint)+'>Zusammen mit Ehepartner</option></select></label>'
   +'<label>Zu versteuerndes Einkommen des Ehepartners im Jahr (falls zusammen)<input id="f-tp" inputmode="decimal" value="'+(T.partner||'')+'" placeholder="0"></label>'
   +'<label>Krankenversicherung<select id="f-tkm"><option value="auto"'+sel(T.kvMode!=='hand')+'>Automatisch aus den Konten ('+eur(Math.round(X.kvAuto))+' im Jahr)</option><option value="hand"'+sel(T.kvMode==='hand')+'>Selbst eintragen</option></select></label>'
   +'<label>Beiträge Kranken- und Pflegeversicherung im Jahr (bei „Selbst eintragen“)<input id="f-tkv" inputmode="decimal" value="'+(T.kv||'')+'" placeholder="z. B. 6000"></label>'
   +'<label class="chk"><input type="checkbox" id="f-tkg"'+(T.kgOff?'':' checked')+'> Krankengeld der Krankenkasse beim Steuersatz berücksichtigen (§ 32b EStG)</label>'
   +'<p class="hint">Gefundenes Krankengeld '+new Date().getFullYear()+': '+eur(Math.round(X.kg))+'. Es ist steuerfrei, erhöht aber den Steuersatz auf dein übriges Einkommen.</p>'
   +'<div class="mact"><button data-act="close">Abbrechen</button><button class="primary" data-act="taxSetSave">Speichern</button></div>')}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act="taxSet"],[data-act="taxSetSave"]');if(!b)return;e.preventDefault();e.stopPropagation();
  if(b.dataset.act==='taxSet'){taxSetDlg();return}
  const T=taxSet(),n=numDE;T.joint=$('#f-tj').value==='1';T.partner=n($('#f-tp').value);T.kvMode=$('#f-tkm').value;T.kv=n($('#f-tkv').value);T.kgOff=!$('#f-tkg').checked;if(typeof taxSetExtra==='function')taxSetExtra(T,n);closeModal();save();render();toast('Steuer-Angaben gespeichert.')},true);

/* 1.42.0: Design wählen – Dunkel (Standard) oder Lila */
function applyTheme(){try{const t=(S&&S.settings&&S.settings.theme)||localStorage.getItem('djc-theme')||'dark';document.documentElement.classList.toggle('dark',t!=='lila');localStorage.setItem('djc-theme',t);const m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content',t!=='lila'?'#0a0c11':'#1b2a55')}catch(e){}}
try{document.documentElement.classList.toggle('dark',(localStorage.getItem('djc-theme')||'dark')!=='lila')}catch(e){}
{const _r=render;render=function(){const r=_r.apply(this,arguments);applyTheme();return r}}
{const _vm=vMehr;vMehr=function(){const h=_vm.apply(this,arguments),t=(S.settings&&S.settings.theme)||'dark';return mehrSub()?h:h+'<div class="thm"><span class="hint" style="margin:0;align-self:center">Design:</span><button class="small'+(t!=='lila'?' primary':'')+'" data-act="theme" data-t="dark">Dunkel</button><button class="small'+(t==='lila'?' primary':'')+'" data-act="theme" data-t="lila">Lila</button></div>'}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act="theme"]');if(!b)return;e.preventDefault();e.stopPropagation();S.settings=S.settings||{};S.settings.theme=b.dataset.t;save();render()},true);

/* 1.42.3: Eingescannter Vertrag ohne KI – klar sagen statt still nichts zu tun */
let scanNoteT=0;function scanNote(){if(Date.now()-scanNoteT<5000)return;scanNoteT=Date.now();setTimeout(()=>toast('Dieser Vertrag ist ein Scan (nur Bilder). Ohne KI kann die App ihn nicht lesen. Er ist gespeichert, bitte Miete, Mieter und Daten unter „Einheit bearbeiten“ eintragen.'),400)}

/* 1.43.0: Texterkennung (OCR) für eingescannte Verträge – läuft im Browser, nichts verlässt das Gerät */
const TESS='./lib/ocr/tesseract.min.js',OCRB=new URL('./lib/ocr/',location.href).href;let tessP=null;
function loadTess(){if(!tessP)tessP=loadScript(TESS).then(()=>window.Tesseract);tessP.catch(()=>{tessP=null});return tessP}
async function ocrText(file){const P=await ctrPages(file);if(!P.length)return '';const T=await loadTess();if(!T)return '';
  toast('Eingescannter Vertrag: Text wird erkannt … das dauert etwa 20–60 Sekunden.');
  const w=await T.createWorker(['hrv','deu'],1,{workerPath:OCRB+'worker.min.js',corePath:OCRB,langPath:OCRB+'lang',gzip:true});let out='';
  try{for(let i=0;i<P.length;i++){const r=await w.recognize('data:image/jpeg;base64,'+P[i]);out+=(r&&r.data&&r.data.text||'')+'\n'}}finally{try{await w.terminate()}catch(e){}}
  if(out.trim().length>=200)toast('Text erkannt. Bitte die übernommenen Werte kurz prüfen, bei Scans kann sich die App verlesen.');return out}

/* 1.44.0: Steuer-Rechner „Was wäre, wenn …“ – Leiste antippen, Mehrumsatz ausprobieren, Empfehlung */
function taxCalcG(G,X){const ge=Math.floor(Math.max(0,G-24500)/100)*100,mess=ge*.035,gew=Math.round(mess*GEW_HEBE);
  const J=X.J,zvE=Math.max(0,G-X.kvDed-X.pausch)+(J?(+X.TS.partner||0):0);
  const tarif=x=>J?2*estTarif(x/2):estTarif(x),rb=zvE+X.kg,rate=rb>0?tarif(rb)/rb:0;
  const est0=Math.round(X.kg?zvE*rate:tarif(zvE)),cred=Math.min(Math.round(mess*4),est0,gew),est=est0-cred;
  const sf=J?40700:20350,soli=est>sf?Math.round(Math.min(est*.055,(est-sf)*.119)):0;
  return {G,zvE,est0,est,gew,cred,soli,sf,tax:est+gew+soli}}
const TZ_Z=k=>[{to:12348*k,w:16,l:'0 %',n:'steuerfrei'},{to:17799*k,w:14,l:'14–24 %',n:'Zone 2'},{to:69878*k,w:40,l:'24–42 %',n:'Zone 3'},{to:277825*k,w:20,l:'42 %',n:'Spitzensteuersatz'},{to:Infinity,w:10,l:'45 %',n:'Reichensteuer'}];
function tzPos(x,J){const Z=TZ_Z(J?2:1);x=Math.max(0,x||0);let pos=0,from=0;for(let i=0;i<Z.length;i++){const z=Z[i];if(x<=z.to)return {pos:pos+(z.to===Infinity?z.w*.3:z.w*((x-from)/(z.to-from))),zi:i};pos+=z.w;from=z.to}return {pos:97,zi:4}}
function tzBar(x,J,x2){const Z=TZ_Z(J?2:1),a=tzPos(x,J),b=x2!=null?tzPos(x2,J):null,zi=b?b.zi:a.zi;
  const cols=['var(--good)','#9bd36b','var(--warn)','var(--bad)','#c0306a'];
  return '<div class="tzbar">'+Z.map((z,i)=>'<span style="flex:'+z.w+';background:'+cols[i]+(i===zi||i===a.zi?'':';opacity:.38')+'"></span>').join('')
   +'<i class="tzmk" style="left:'+a.pos.toFixed(1)+'%"></i>'+(b&&Math.abs(b.pos-a.pos)>.2?'<i class="tzmk tzsim" style="left:'+b.pos.toFixed(1)+'%"></i>':'')+'</div>'
   +'<div class="tzlab">'+Z.map((z,i)=>'<span style="flex:'+z.w+'"'+(i===zi?' class="on"':'')+'>'+z.l+'</span>').join('')+'</div>'}
{const _tz=taxZones;taxZones=function(G,J){const h=_tz.apply(this,arguments);
  return h.replace('<section class="tzone">','<section class="tzone tzclick" data-act="taxSim" role="button" tabindex="0" aria-label="Steuer-Rechner öffnen">')
    .replace('</h3></div>','</h3><span class="small lnk">Was wäre, wenn … ›</span></div>')}}
function taxSimDlg(){const y=+todayISO().slice(0,4),X=firmaTax(y);ui.tsim=ui.tsim||{plus:5000,minus:0,next:null};const s=ui.tsim;if(s.next==null)s.next=Math.round(X.G/1000)*1000;
  modal('<div class="mhead"><div><h3>Was wäre, wenn …</h3><small>Steuer-Rechner '+y+' zum Ausprobieren</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div>'
   +'<label>Zusätzliche Einnahmen bis 31.12. (netto, ohne MwSt.)<input id="ts-p" inputmode="decimal" value="'+s.plus+'"></label>'
   +'<input type="range" id="ts-pr" min="0" max="50000" step="500" value="'+Math.min(50000,s.plus)+'" aria-label="Zusätzliche Einnahmen">'
   +'<label>Ausgaben, die du noch dieses Jahr bezahlen würdest<input id="ts-m" inputmode="decimal" value="'+(s.minus||'')+'" placeholder="0"></label>'
   +'<div id="ts-g" class="tsg"></div>'+'<label>Deine Schätzung für '+(y+1)+': Gewinn im ganzen Jahr<small class="hint" style="display:block;margin:2px 0 4px">Nur für den Vergleich Dezember oder Januar. Ändert sich nicht mit dem Regler, weil es um nächstes Jahr geht. Vorausgefüllt mit deinem Gewinn '+y+' ohne Extras.</small><input id="ts-n" inputmode="decimal" value="'+s.next+'"></label>'
   +'<div id="ts-out"></div>'
   +'<p class="hint">Nur eine Orientierung, keine Steuerberatung. Gerechnet mit deinen Steuer-Angaben ('+(X.land==='hr'?'Kroatien, '+HR_FORM[X.form]+', '+X.cityL:(X.J?'zusammen veranlagt':'einzeln veranlagt'))+') und den Regeln '+y+(X.land==='hr'?', für '+(y+1)+' mit den schon beschlossenen Änderungen':', für '+(y+1)+' ohne Krankengeld')+'. Gespeichert wird hier nichts. Bei größeren Beträgen kurz den Steuerberater fragen.</p>'
   +'<div class="mact"><button class="primary" data-act="close">Fertig</button></div>');
  taxSimOut()}
function taxSimOut(){const o=$('#ts-out');if(!o)return;const y=+todayISO().slice(0,4),X=firmaTax(y),s=ui.tsim,n=v=>Math.max(0,numDE(v));
  s.plus=n($('#ts-p').value);s.minus=n($('#ts-m').value);s.next=n($('#ts-n').value);
  const HR=X.land==='hr',C=(G,inc,yr)=>HR?X.C(G,inc,yr||y):taxCalcG(G,yr&&yr>y?Object.assign({},X,{kg:0}):X),I0=X.incP||0;
  const B=C(X.G,I0),d=s.plus-s.minus,N=C(X.G+d,I0+s.plus),dT=N.tax-B.tax,keep=d-dT;
  const g=$('#ts-g');if(g)g.innerHTML='<span>Dein Gewinn '+y+' mit deinen Zahlen</span><b class="num">'+eur(Math.round(X.G))+(d?' → '+eur(Math.round(X.G+d)):'')+'</b>';
  const gr=(G,I)=>(C(G+100,I+100).tax-C(G,I).tax)/100,p=v=>Math.round(v*100)+' %',R=(a,b,c,cls)=>'<div class="erow"><span><b>'+a+'</b>'+(c?'<small>'+c+'</small>':'')+'</span><span class="num '+(cls||'')+'">'+b+'</span></div>';
  let h='<h4 class="mgh">Deine Stufe</h4>';
  if(HR)h+=hrBar(X,B,N);
  else{const Z=TZ_Z(X.J?2:1),zN=tzPos(N.zvE,X.J).zi,nx=Z[zN].to;h+=tzBar(B.zvE,X.J,N.zvE)
   +'<p class="hint">Strich = heute ('+eur(Math.round(B.zvE))+'), gestrichelt = mit deinen Zahlen ('+eur(Math.round(N.zvE))+').'+(nx!==Infinity?' Danach noch <b class="num">'+eur(Math.round(nx-N.zvE+1))+'</b> bis zur nächsten Stufe.':'')+'</p>'}
  h+='<div class="elist kvs">'
   +(HR&&X.form==='pausal'?'':R('Abgaben auf den nächsten Euro',p(gr(X.G,I0))+' → '+p(gr(X.G+d,I0+s.plus)),HR?(X.form==='obrt'?'Porez na dohodak und Doprinosi zusammen':'Porez na dobit und 12 % auf die Ausschüttung'):'Einkommensteuer, Gewerbesteuer und Soli zusammen'))
   +R(HR?'Abgaben zusätzlich':'Steuer zusätzlich',(dT>=0?'+':'−')+eur(Math.abs(Math.round(dT))),dT>=0?'auf deine zusätzlichen Einnahmen':'gespart durch die Ausgaben',dT>0?'neg':'pos')
   +(d>0?R('Davon bleibt dir',eur(Math.round(keep)),'von 1.000 € bleiben etwa '+eur(Math.round(keep/d*1000)),keep>=0?'pos':'neg'):'')
   +(dT>0?R('Dafür zurücklegen',eur(Math.ceil(dT/50)*50),'aufs Steuer-Sparkonto, wenn das Geld kommt','warn'):'')
   +'</div><h4 class="mgh">Empfehlung</h4>';
  const tips=[];
  if(s.plus>0){const now=C(X.G+s.plus,I0+s.plus).tax-B.tax,jan=C(s.next+s.plus,s.next+s.plus,y+1).tax-C(s.next,s.next,y+1).tax,diff=Math.round(now-jan);
    if(diff>=100)tips.push(['good','Lieber im Januar kassieren','Wenn die '+eur(s.plus)+' erst ab 1.1. auf dem Konto eingehen, zählen sie für '+(y+1)+'. Das spart etwa <b>'+eur(diff)+'</b>'+(HR?' Abgaben':' Steuer')+'. Es zählt, wann das Geld eingeht, nicht das Rechnungsdatum.']);
    else if(diff<=-100)tips.push(['warn','Lieber noch dieses Jahr kassieren','Gehen die '+eur(s.plus)+' noch bis 31.12. ein, sparst du etwa <b>'+eur(-diff)+'</b> gegenüber Januar.'+(HR&&y===2026?' In Kroatien steigen die Paušal-Stufen über 40.000 € ab 2027 deutlich.':'')]);
    else tips.push(['','Zeitpunkt egal','Ob das Geld im Dezember oder Januar kommt, macht kaum einen Unterschied (unter 100 €). Nimm es, wann es passt.'])}
  if(s.minus>0&&!(HR&&X.form==='pausal')){const sv=Math.round(C(X.G+s.plus,I0+s.plus).tax-C(X.G+s.plus-s.minus,I0+s.plus).tax);tips.push(['good','Ausgabe vorziehen',eur(s.minus)+' noch dieses Jahr bezahlt senken die Abgaben um etwa <b>'+eur(sv)+'</b>. Lohnt sich aber nur für Dinge, die du sowieso brauchst.'+(HR?'':' Bis 800 € netto pro Stück sofort voll absetzbar, Computer und Software auch darüber. Andere teurere Dinge werden über mehrere Jahre verteilt.')])}
  if(HR)hrTips(X,B,N,s,tips);
  else{if(N.est>N.sf&&N.est<N.sf*1.86)tips.push(['warn','Soli-Zone','Deine Einkommensteuer liegt knapp über der Soli-Freigrenze. Hier steigt der Soli schnell an, bis zu 11,9 % jedes weiteren Steuer-Euros. Ausgaben vorziehen wirkt hier besonders gut.']);
    if(X.G+d>24500&&X.G+d<40000)tips.push(['','Gewerbesteuer','Ab 24.500 € Gewinn fällt Gewerbesteuer an (Frankfurt 460 %). Den größten Teil bekommst du bei der Einkommensteuer angerechnet, '+(N.gew-N.cred>0?'übrig bleiben etwa '+eur(N.gew-N.cred)+'.':'bei dir bleibt dabei kaum etwas übrig.')]);
    tips.push(['','Mehr Umsatz lohnt sich immer','Bei der Einkommensteuer gibt es keine Grenze, ab der du mit mehr Umsatz weniger übrig hast. Höher besteuert wird nur der Teil über einer Stufe. Also keinen Auftrag wegen der Stufe ablehnen.'])}
  h+=tips.map(t=>'<div class="tstip '+t[0]+'"><b>'+t[1]+'</b><p>'+t[2]+'</p></div>').join('');
  o.innerHTML=h}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act="taxSim"]');if(!b||e.target.closest('[data-act="taxSet"]'))return;e.preventDefault();e.stopPropagation();taxSimDlg()},true);
document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('[data-act="taxSim"]')){e.preventDefault();taxSimDlg()}});
document.addEventListener('input',e=>{const t=e.target;if(!t.id||!/^ts-/.test(t.id))return;if(t.id==='ts-pr')$('#ts-p').value=t.value;else if(t.id==='ts-p')$('#ts-pr').value=Math.min(50000,Math.max(0,numDE(t.value)));taxSimOut()});

/* 1.45.0: Steuerland Kroatien (Test) – Paušalni obrt, Obrt mit Büchern, d.o.o.
   Quellen: Zakon o porezu na dohodak (osobni odbitak 600 €/Monat, Grenze 60.000 €), Porezna uprava (Paušal-Tabelle, Doprinosi 2026),
   NN 150/2025 (Osnovice 2026: Ø-Lohn 1.993 €, Obrt 0,65), NN 148/2025 (Pula 22 %/32 % ab 2026), NN 142/2026 (Paušal ab 2027), Porez na dobit 10 %/18 %, Dividende 12 %. */
const HR_FORM={pausal:'Paušalni obrt',obrt:'Obrt mit Büchern',doo:'d.o.o.'};
const HR_CITY={pula:{l:'Pula',lo:.22,hi:.32},std:{l:'Ohne eigene Odluka (Standard)',lo:.20,hi:.30}};
const HR_PAUS=yr=>[[11300,1695],[15300,2295],[19900,2985],[30600,4590],[40000,6000],[50000,yr>=2027?15000:7500],[60000,yr>=2027?27000:9000]];
const HR_PAUS_DOP=3491.76,HR_AVG=1993,HR_KID=[.5,.7,1,1.4,1.9];
function hrRates(T){if(T.hrCity==='own')return {l:'eigene Sätze',lo:(+T.hrLo||20)/100,hi:(+T.hrHi||30)/100};return HR_CITY[T.hrCity||'pula']}
function hrOdb(T){const k=Math.min(5,+T.hrKids||0);let c=1+.5*(+T.hrDep||0);for(let i=0;i<k;i++)c+=HR_KID[i];return 600*12*c}
function hrCalc(G,inc,yr,T){const form=T.hrForm||'obrt',R=hrRates(T);G=Math.max(0,G);inc=Math.max(0,inc);
  if(form==='pausal'){const P=HR_PAUS(yr);let bi=P.findIndex(r=>inc<=r[0]);const over=bi<0;if(over)bi=P.length-1;const base=P[bi][1],por=Math.round(base*.12);
    return {form,G,inc,bi,over,base,por,dop:HR_PAUS_DOP,tax:por+HR_PAUS_DOP,x:inc}}
  if(form==='doo'){const r=inc>1e6?.18:.10,dob=Math.round(G*r),div=Math.round((G-dob)*.12);return {form,G,inc,r,dob,div,por:dob,dop:0,tax:dob+div,x:inc}}
  const minB=.65*HR_AVG*12,maxB=6*HR_AVG*12,cb=Math.max(minB,G),mio=Math.round(.20*Math.min(cb,maxB)),zo=Math.round(.165*cb),dop=mio+zo,odb=hrOdb(T);
  const base=Math.max(0,G-dop-odb),por=Math.round(R.lo*Math.min(base,60000)+R.hi*Math.max(0,base-60000));
  return {form,G,inc,mio,zo,dop,odb,base,por,tax:por+dop,x:G-dop,minB}}
{const _ft=firmaTax;firmaTax=function(y){const X=_ft(y);const T=taxSet();if(T.land!=='hr')return X;
  const incP=X.f?X.inc/X.f:0,C=(G,inc,yr)=>hrCalc(G,inc,yr,T),r=C(X.G,incP,y),R=hrRates(T);
  const paidL=S.txs.filter(t=>t.amount<0&&t.type!=='ignore'&&t.date.startsWith(String(y))&&/porezna|porez na|doprinos|hzzo|hzmo|mirovinsk|zdravstven/i.test((t.name||'')+' '+(t.purpose||'')));
  const paid=-paidL.reduce((s,t)=>s+t.amount,0);
  return Object.assign({},X,{land:'hr',form:r.form,cityL:R.l+' '+Math.round(R.lo*100)+' %/'+Math.round(R.hi*100)+' %',R,C,incP,hr:r,J:false,zvE:r.x,tax:r.tax,paid,paidL,rest:r.tax-paid,net:X.G-r.tax,fa:[]})}}
function gBar(Z,x,x2){const pos=v=>{let p=0,from=0;for(let i=0;i<Z.length;i++){const z=Z[i];if(v<=z.to)return {p:p+(z.to===Infinity?z.w*.3:z.w*Math.max(0,(v-from))/(z.to-from)),i};p+=z.w;from=z.to}return {p:97,i:Z.length-1}};
  const a=pos(Math.max(0,x)),b=x2!=null?pos(Math.max(0,x2)):null,cols=Z.map(z=>z.c);
  return '<div class="tzbar">'+Z.map((z,i)=>'<span style="flex:'+z.w+';background:'+cols[i]+(i===a.i||(b&&i===b.i)?'':';opacity:.38')+'"></span>').join('')
   +'<i class="tzmk" style="left:'+a.p.toFixed(1)+'%"></i>'+(b&&Math.abs(b.p-a.p)>.2?'<i class="tzmk tzsim" style="left:'+b.p.toFixed(1)+'%"></i>':'')+'</div>'
   +'<div class="tzlab">'+Z.map((z,i)=>'<span style="flex:'+z.w+'"'+(i===(b||a).i?' class="on"':'')+'>'+z.l+'</span>').join('')+'</div>'}
function hrZones(X,yr){const r=X.hr,T=taxSet(),R=hrRates(T),g='var(--good)',w='var(--warn)',bd='var(--bad)';
  if(r.form==='pausal'){const P=HR_PAUS(yr||X.y),cs=['#3ddc97','#62d58a','#8fce7b','#b9c86c','#ffb02e','#ff8a3d','#ff6a4d'];
    return P.map((p,i)=>({to:p[0],w:10,l:Math.round(p[0]/1000*10)/10+'k',c:cs[i],n:'Stufe '+(i+1)})).concat([{to:Infinity,w:8,l:'PDV',c:'#c0306a',n:'über 60.000 €'}])}
  if(r.form==='doo')return [{to:1e6,w:80,l:'10 %',c:g,n:'10 %'},{to:Infinity,w:20,l:'18 %',c:bd,n:'18 %'}];
  const o=hrOdb(T);return [{to:o,w:18,l:'0 %',c:g,n:'Freibetrag'},{to:o+60000,w:62,l:Math.round(R.lo*100)+' %',c:w,n:'niža stopa'},{to:Infinity,w:20,l:Math.round(R.hi*100)+' %',c:bd,n:'viša stopa'}]}
function hrBar(X,B,N){const Z=hrZones(X),r=X.hr;let h=gBar(Z,B.x,N.x);
  const nx=Z.find(z=>N.x<=z.to);const lab=r.form==='obrt'?'Dohodak nach Doprinosi':'Einnahmen im Jahr';
  h+='<p class="hint">'+lab+': Strich = heute ('+eur(Math.round(B.x))+'), gestrichelt = mit deinen Zahlen ('+eur(Math.round(N.x))+').'+(nx&&nx.to!==Infinity?' Noch <b class="num">'+eur(Math.round(nx.to-N.x+1))+'</b> bis zur nächsten Stufe.':'')+'</p>';return h}
function hrTips(X,B,N,s,tips){const r=B,y=X.y;
  if(r.form==='pausal'){const P=HR_PAUS(y);
    if(N.over)tips.push(['warn','Über 60.000 €: kein Paušal mehr','Mit über 60.000 € Einnahmen endet der Paušal. Du musst dann ins PDV-System (25 % Umsatzsteuer) und Bücher führen. Wenn möglich unter 60.000 € bleiben oder den Rest erst im Januar kassieren.']);
    else if(N.bi>B.bi){tips.push(['warn','Nächste Paušal-Stufe','Mit dem Mehrumsatz rutschst du von Stufe '+(B.bi+1)+' in Stufe '+(N.bi+1)+'. Die Steuer steigt dadurch auf einen Schlag um <b>'+eur(N.por-B.por)+'</b>, egal ob du die Grenze um 1 € oder 5.000 € überschreitest. Hier kann es sich lohnen, knapp drunter zu bleiben oder den Rest im Januar zu kassieren.'])}
    else{const nx=P[N.bi];if(nx&&nx[0]-N.inc<3000&&N.bi<P.length-1)tips.push(['warn','Knapp vor der nächsten Stufe','Nur noch <b>'+eur(Math.round(nx[0]-N.inc))+'</b> bis zur nächsten Paušal-Stufe. Darüber steigt die Steuer um '+eur(Math.round(P[N.bi+1][1]*.12-nx[1]*.12))+' im Jahr.'])}
    if(y===2026)tips.push(['','Ab 2027 neue Paušal-Stufen','Ab 1.1.2027 steigt die Bemessung über 40.000 € Einnahmen stark (NN 142/2026): Stufe 40–50k von 7.500 € auf 15.000 €, Stufe 50–60k von 9.000 € auf 27.000 €. Die Steuer dort verdoppelt bis verdreifacht sich.']);
    tips.push(['','Beiträge fix','Die Doprinosi von '+eur(HR_PAUS_DOP)+' im Jahr (2026) zahlst du als Paušalist gleich, egal wie viel du verdienst. Gilt, wenn der Obrt deine einzige Versicherung ist.'])}
  else if(r.form==='obrt'){if(N.G<N.minB)tips.push(['','Mindestbeitrag','Dein Gewinn liegt unter der Mindest-Bemessung von '+eur(Math.round(N.minB))+' im Jahr. Die Doprinosi zahlst du trotzdem auf diesen Betrag, also mehr Gewinn kostet hier erst mal keine zusätzlichen Beiträge.']);
    tips.push(['','Mehr Umsatz lohnt sich','Beim Obrt mit Büchern gibt es keine Grenze, ab der dir weniger bleibt. Höher besteuert wird nur der Teil über 60.000 € Bemessung.']);
    if(N.G>=30000&&N.inc<=60000)tips.push(['','Paušal prüfen','Bei Einnahmen bis 60.000 € kann ein Paušalni obrt deutlich günstiger sein. Stell in den Steuer-Angaben testweise auf Paušal um und vergleich.'])}
  else tips.push(['','d.o.o.','Gerechnet ist Porez na dobit plus 12 % auf eine volle Ausschüttung. Ein Geschäftsführer-Gehalt mit Doprinosi ist nicht eingerechnet.'])}
{const _tt=firmaTaxTiles;firmaTaxTiles=function(y){const X=firmaTax(y);if(X.land!=='hr')return _tt(y);if(!X.f)return '';const r=X.rest;
  return '<section class="fsum ftax"><button data-act="fTax"><span>Abgaben '+y+' geschätzt ›</span><b class="num neg">'+eur(Math.round(X.tax))+'</b></button>'
    +'<button data-act="fTax"><span>'+(r>=0?'Noch zurücklegen ›':'Zu viel gezahlt ›')+'</span><b class="num '+(r>=0?'warn':'pos')+'">'+eur(Math.round(Math.abs(r)))+'</b></button>'
    +'<button data-act="fTax"><span>Gewinn '+y+' nach Abgaben ›</span><b class="num">'+eur(Math.round(X.net))+'</b></button></section>'
    +'<p class="hint ftaxh">Steuerland <b>Kroatien</b> (Test): '+HR_FORM[X.form]+', '+esc(X.cityL)+(X.proj?', hochgerechnet aus '+String(X.mon).replace('.',',')+(X.mon===1?' Monat':' Monaten'):'')+'. Keine Steuerberatung. <button class="small link" data-act="taxSet">Steuer-Angaben ändern ›</button></p>'
    +'<section class="tzone tzclick" data-act="taxSim" role="button" tabindex="0" aria-label="Steuer-Rechner öffnen"><div class="h2row"><h3>Deine Stufe '+y+'</h3><span class="small lnk">Was wäre, wenn … ›</span></div>'+gBar(hrZones(X),X.hr.x)
    +'<p class="hint">'+(X.form==='pausal'?'Einnahmen hochgerechnet: <b class="num">'+eur(Math.round(X.incP))+'</b>, Paušal-Stufe '+(X.hr.bi+1)+' von 7.':X.form==='doo'?'Einnahmen hochgerechnet: <b class="num">'+eur(Math.round(X.incP))+'</b>.':'Gewinn nach Doprinosi: <b class="num">'+eur(Math.round(X.hr.x))+'</b>. Bis '+eur(Math.round(X.hr.odb))+' Osobni odbitak steuerfrei.')+'</p></section>'}}
{const _fd=fTaxDlg;fTaxDlg=function(){const y=+fq().slice(0,4),X=firmaTax(y);if(X.land!=='hr')return _fd();const r=X.hr,R=(a,b,c,cls)=>'<div class="erow"><span><b>'+a+'</b>'+(c?'<small>'+c+'</small>':'')+'</span><span class="num '+(cls||'')+'">'+b+'</span></div>';
  let h='<div class="mhead"><div><h3>Abgaben '+y+' (Kroatien)</h3><small>'+HR_FORM[X.form]+' · '+esc(X.cityL)+'</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div><div class="elist kvs">'
   +R('Einnahmen'+(X.proj?' hochgerechnet':''),eur(Math.round(X.incP)))+R('Gewinn'+(X.proj?' hochgerechnet':''),eur(Math.round(X.G)))+'</div><h4 class="mgh">Abgaben</h4><div class="elist kvs">';
  if(r.form==='pausal')h+=R('Paušal-Stufe '+(r.bi+1),eur(r.base),'Bemessung laut Tabelle'+(r.over?', über 60.000 € kein Paušal mehr':''))+R('Paušalni porez 12 %',eur(r.por))+R('Doprinosi (MIO I, MIO II, zdravstveno)',eur(r.dop),'fester Betrag 2026, Basis 797,20 € im Monat');
  else if(r.form==='doo')h+=R('Porez na dobit '+Math.round(r.r*100)+' %',eur(r.dob))+R('Porez auf Ausschüttung 12 %',eur(r.div),'wenn der ganze Rest ausgezahlt wird');
  else h+=R('Doprinosi MIO 20 %',eur(r.mio),r.G<r.minB?'Mindest-Bemessung '+eur(Math.round(r.minB)):'auf den Gewinn')+R('Doprinosi zdravstveno 16,5 %',eur(r.zo))+R('Osobni odbitak',eur(-Math.round(r.odb)),'600 € im Monat plus Kinder und Angehörige','pos')+R('Steuerbemessung',eur(Math.round(r.base)))+R('Porez na dohodak',eur(r.por),Math.round(X.R.lo*100)+' % bis 60.000 €, darüber '+Math.round(X.R.hi*100)+' %');
  h+='<div class="erow" style="border-top:2px solid var(--line)"><span><b>= Abgaben geschätzt</b></span><span class="num neg"><b>'+eur(Math.round(X.tax))+'</b></span></div>'
   +R('− Schon gezahlt '+y,eur(-Math.round(X.paid)),zahl(X.paidL.length,'Zahlung','Zahlungen')+' an Porezna, HZZO oder Mirovinsko','pos')
   +'<div class="erow" style="border-top:2px solid var(--line)"><span><b>= '+(X.rest>=0?'Noch zurücklegen':'Zu viel gezahlt')+'</b></span><span class="num"><b>'+eur(Math.round(Math.abs(X.rest)))+'</b></span></div></div>'
   +'<p class="hint">Testversion. Vereinfacht: Doprinosi beim Obrt werden auf den Gewinn dieses Jahres gerechnet (eigentlich auf den des Vorjahres) und mindern die Steuer. PDV ist nicht eingerechnet. Quellen: Porezna uprava, Narodne novine. Keine Steuerberatung.</p>';
  modal(h+'<div class="mact"><button class="primary" data-act="close">Fertig</button></div>')}}
{const _ts=taxSetDlg;taxSetDlg=function(){_ts();const T=taxSet(),box=$('#modal .mbox');if(!box)return;const hr=T.land==='hr';
  const top='<label>Steuerland<select id="f-tland"><option value="de"'+sel(!hr)+'>Deutschland</option><option value="hr"'+sel(hr)+'>Kroatien (Test)</option></select></label>'
   +'<div id="f-hrbox"'+(hr?'':' hidden')+'><label>Rechtsform<select id="f-hrf">'+Object.entries(HR_FORM).map(([k,v])=>'<option value="'+k+'"'+sel((T.hrForm||'obrt')===k)+'>'+v+'</option>').join('')+'</select></label>'
   +'<label>Stadt / Gemeinde (Steuersätze)<select id="f-hrc">'+Object.entries(HR_CITY).map(([k,v])=>'<option value="'+k+'"'+sel((T.hrCity||'pula')===k)+'>'+v.l+' – '+Math.round(v.lo*100)+' % / '+Math.round(v.hi*100)+' %</option>').join('')+'<option value="own"'+sel(T.hrCity==='own')+'>Andere Stadt: Sätze selbst eintragen</option></select></label>'
   +'<div class="row2" id="f-hrown"><label>Niža stopa %<input id="f-hrlo" inputmode="decimal" value="'+(T.hrLo||'')+'" placeholder="20"></label><label>Viša stopa %<input id="f-hrhi" inputmode="decimal" value="'+(T.hrHi||'')+'" placeholder="30"></label></div>'
   +'<p class="hint">Die Sätze deiner Stadt stehen in der <a class="lnk" href="https://porezna-uprava.gov.hr/hr/porezne-stope-godisnjeg-poreza-na-dohodak/4764" target="_blank" rel="noopener">Tabelle der Porezna uprava</a>.</p>'
   +'<div class="row2"><label>Kinder<input id="f-hrk" inputmode="numeric" value="'+(T.hrKids||'')+'" placeholder="0"></label><label>Weitere Angehörige<input id="f-hrd" inputmode="numeric" value="'+(T.hrDep||'')+'" placeholder="0"></label></div></div>';
  const h3=box.querySelector('h3');h3.nextElementSibling.insertAdjacentHTML('afterend',top);
  const de=[...box.querySelectorAll('label,p.hint')].filter(e=>e.querySelector('#f-tj,#f-tp,#f-tkm,#f-tkv,#f-tkg')||(/Krankengeld \d/.test(e.textContent)));de.forEach(e=>e.classList.add('deonly'));if(hr)de.forEach(e=>e.style.display='none');hrOwnToggle()}}
function hrOwnToggle(){const c=$('#f-hrc'),o=$('#f-hrown');if(c&&o)o.style.display=c.value==='own'?'':'none'}
document.addEventListener('change',e=>{if(e.target.id==='f-hrc')return hrOwnToggle();if(e.target.id!=='f-tland')return;const hr=e.target.value==='hr';$('#f-hrbox').hidden=!hr;document.querySelectorAll('#modal .deonly').forEach(x=>x.style.display=hr?'none':'')});
function taxSetExtra(T,n){const l=$('#f-tland');if(!l)return;T.land=l.value;T.hrForm=$('#f-hrf').value;T.hrCity=$('#f-hrc').value;T.hrLo=n($('#f-hrlo').value)||'';T.hrHi=n($('#f-hrhi').value)||'';T.hrKids=Math.min(5,n($('#f-hrk').value));T.hrDep=n($('#f-hrd').value);}

/* 1.46.0: Belege-Ordner vom PC – die geplante Aufgabe schreibt Downloads/DJ-Capital-Belege/belege.json (privat oder bar bezahlte Firmenausgaben, Fahrtkosten).
   Die App liest die Datei am PC über die File System Access API und übernimmt neue Einträge als Firmenausgaben (biz:1, ohne Konto). */
const BL_FILE='belege.json',blOK=()=>typeof window.showDirectoryPicker==='function';
function blDB(){return new Promise((res,rej)=>{const r=indexedDB.open('djc-fs',1);r.onupgradeneeded=()=>r.result.createObjectStore('h');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
async function blGetH(){try{const db=await blDB();return await new Promise(r=>{const q=db.transaction('h').objectStore('h').get('belege');q.onsuccess=()=>r(q.result||null);q.onerror=()=>r(null)})}catch(e){return null}}
async function blSetH(h){const db=await blDB();await new Promise(r=>{const t=db.transaction('h','readwrite');t.objectStore('h').put(h,'belege');t.oncomplete=r;t.onerror=r})}
function blImport(j){let n=0;const nw=S.settings.blLast?Date.now():0;/* das erste Einlesen zählt nicht als neu */for(const it of (j&&j.items)||[]){const g=Math.abs(+it.gross||0);if(!it.key||!/^\d{4}-\d{2}-\d{2}$/.test(it.date||'')||!g)continue;const id='bl-'+String(it.key).replace(/[^\w-]/g,'').slice(0,40);
    const ex=S.txs.find(t=>t.id===id);if(ex)continue;
    S.txs.push({id,date:it.date,amount:-g,name:String(it.vendor||'Beleg').slice(0,80),purpose:String((it.file||'')+(it.note?' · '+it.note:'')).slice(0,200),accountId:'',type:'expense',category:it.kind==='fahrt'?'Fahrtkosten':'Firma',src:'beleg',biz:1,chk:it.unsure?1:0,vat:Math.abs(+it.vat||0),paidBy:it.paid||'',...(nw?{nw}:{})});n++}
  return n}
async function blRead(h,quiet){ui.blBusy=true;const first=!S.settings.blLast;try{const fh=await h.getFileHandle(BL_FILE),f=await fh.getFile(),j=JSON.parse(await f.text());const n=blImport(j);
    S.settings.blLast={at:Date.now(),upd:j.updated||'',n:((j&&j.items)||[]).length};save();ui.blMsg='';if(n){if(first)toast(n+' neue Firmenausgaben aus dem Belege-Ordner übernommen.');else neuHint()}else if(!quiet)toast('Belege eingelesen, nichts Neues.')}
  catch(e){ui.blMsg=e&&e.name==='NotFoundError'?'Im Ordner liegt noch keine belege.json. Sie entsteht beim ersten Abgleich am 15. oder 30.':'Einlesen hat nicht geklappt: '+((e&&e.message)||'Fehler')}
  finally{ui.blBusy=false;render()}}
async function blCheck(auto){if(!blOK())return;const h=await blGetH();ui.blH=!!h;if(!h)return;let p='prompt';try{p=await h.queryPermission({mode:'read'});if(p!=='granted'&&!auto)p=await h.requestPermission({mode:'read'})}catch(e){}
  ui.blPerm=p;if(p==='granted')await blRead(h,auto);else render()}
function blYears(){const k=Object.keys(S.firmaYears||{}).sort();return k.length?' Vorjahre in der App: '+esc(k.join(', '))+'.':''}
function blCard(d0,d1){const T=S.txs.filter(t=>t.biz&&t.amount<0&&t.type!=='ignore'&&t.date>=d0&&t.date<=d1).sort((a,b)=>b.date.localeCompare(a.date)),last=S.settings.blLast;
  let st;if(!blOK())st='<p class="hint">Belege aus deinem Ordner Firma werden am PC eingelesen und kommen per Sync aufs Handy.'+(last?' Zuletzt am '+dfmt(new Date(last.at).toISOString().slice(0,10))+'.':'')+'</p>';
  else if(!ui.blH)st='<p class="hint">Einmal am PC einrichten: Ordner <b>Downloads › DJ-Capital-Belege</b> wählen. Fragt der Browser, „Bei jedem Besuch erlauben“ antippen. Danach liest die App neue Firmenausgaben und die Zahlen der Vorjahre beim Öffnen selbst ein.</p><button class="primary small" data-act="blPick">Ordner verbinden</button>';
  else if(ui.blPerm!=='granted')st='<p class="hint">Der Browser möchte einmal bestätigt haben, dass die App den Ordner <b>DJ-Capital-Belege</b> lesen darf. Daraus kommen die privat bezahlten Ausgaben und die Zahlen der Vorjahre.</p><button class="primary small" data-act="blGo">Ordner einlesen</button>';
  else st='<p class="hint">'+(ui.blBusy?'Lese Ordner …':last?'Zuletzt eingelesen am '+dfmt(new Date(last.at).toISOString().slice(0,10))+(last.upd?', Abgleich vom '+dfmt(String(last.upd).slice(0,10)):'')+'.':'Verbunden.')+blYears()+'</p><button class="small" data-act="blGo">Ordner einlesen</button> <button class="small link" data-act="blPick">Anderen Ordner wählen</button>';
  if(ui.blMsg)st+='<p class="hint" style="color:var(--warn)">'+esc(ui.blMsg)+'</p>';
  const sum=-T.reduce((s,t)=>s+t.amount,0),ch=T.filter(t=>t.chk).length;
  return '<section class="card blcard"><div class="h2row"><h3>Privat bezahlte Firmenausgaben</h3>'+(T.length?'<b class="num neg">−'+eur(Math.round(sum))+'</b>':'')+'</div>'
   +'<p class="hint">Alles, was du bei einem Beleg, einer Ausgabe oder einer Buchung auf „Firma“ gestellt hast, dazu Belege aus dem Ordner Firma und Fahrtkosten. Es zählt bei Ausgaben und Steuer mit. Taucht eine Zahlung später doch auf dem Firmenkonto auf, blendet die App den Beleg selbst aus. Falsch? Antippen und ändern.</p>'
   +(ch?'<div class="tip"><b>'+ch+' '+(ch===1?'Beleg':'Belege')+' bitte prüfen</b> Der Betrag war nicht sicher lesbar. Antippen und mit dem Beleg vergleichen.</div>':'')
   +(T.length?'<div class="elist kvs">'+T.map(t=>'<button class="erow ebtn" data-act="'+(t.src==='beleg'?'blTx':'tx')+'" data-id="'+t.id+'"><span><b>'+esc(t.name)+(t.chk?' <span class="badge warn">prüfen</span>':'')+'</b><small>'+dfmt(t.date)+' · '+esc(t.category||'')+(t.paidBy?' · '+esc(t.paidBy):'')+'</small></span><span class="num neg">−'+eur(Math.abs(t.amount))+'</span></button>').join('')+'</div>':'')
   +st+'</section>'}
{const _vf=vFirma;vFirma=function(){const h=_vf.apply(this,arguments),q=fq(),[d0,d1]=qRange(q);const m='<section class="group"><h3 class="gt">Firmenkonto</h3>';
  if(blOK()&&(!ui.blT||Date.now()-ui.blT>6e5)){ui.blT=Date.now();setTimeout(()=>blCheck(true),50)}
  const i=h.indexOf(m);if(i<0)return h+blCard(d0,d1);const j=h.indexOf('</section>',i)+10;return h.slice(0,j)+blCard(d0,d1)+h.slice(j)}}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-act="blPick"],[data-act="blGo"]');if(!b)return;e.preventDefault();e.stopPropagation();
  if(b.dataset.act==='blPick'){try{const h=await window.showDirectoryPicker({id:'djc-belege',mode:'read',startIn:'downloads'});await blSetH(h);ui.blH=true;ui.blPerm='granted';await blRead(h)}catch(err){if(err&&err.name!=='AbortError'){ui.blMsg='Ordner konnte nicht verbunden werden.';render()}}}
  else blCheck(false)},true);
setTimeout(()=>blCheck(true),4000);

function blTxDlg(id){const t=S.txs.find(x=>x.id===id);if(!t)return;
  modal('<div class="mhead"><div><h3>'+esc(t.name)+'</h3><small>'+esc(t.category||'')+(t.paidBy?' · '+esc(t.paidBy):'')+'</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div>'
   +(t.purpose?'<p class="note">'+esc(t.purpose)+'</p>':'')+(t.chk?'<div class="tip">Der Betrag war im Beleg nicht sicher lesbar. Bitte kurz mit dem Beleg vergleichen.</div>':'')
   +'<div class="row2"><label>Datum<input id="bl-d" type="date" value="'+t.date+'"></label><label>Betrag brutto €<input id="bl-a" inputmode="decimal" value="'+String(Math.abs(t.amount)).replace('.',',')+'"></label></div>'
   +(t.vat?'<p class="hint">Davon MwSt. laut Beleg: '+eur(t.vat)+'</p>':'')
   +'<div class="mact"><button data-act="blHide" data-id="'+t.id+'">Keine Firmenausgabe, ausblenden</button><button class="primary" data-act="blOkSave" data-id="'+t.id+'">Stimmt so</button></div>')}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act="blTx"],[data-act="blHide"],[data-act="blOkSave"]');if(!b)return;e.preventDefault();e.stopPropagation();const t=S.txs.find(x=>x.id===b.dataset.id);if(!t)return;
  if(b.dataset.act==='blTx')return blTxDlg(t.id);
  if(b.dataset.act==='blHide'){t.type='ignore';t.chk=0}
  else{const a=Math.abs(numDE($('#bl-a').value));if(!a){toast('Bitte einen gültigen Betrag eingeben.');return}const d=$('#bl-d').value;if(a)t.amount=-a;if(/^\d{4}-\d{2}-\d{2}$/.test(d))t.date=d;t.chk=0}
  save();closeModal();render()},true);

/* 1.46.1: Beleg-Einträge automatisch ausblenden, sobald dieselbe Zahlung auf dem Firmenkonto auftaucht (kein Doppelzählen) */
function blDedupe(){const ids=new Set(S.accounts.filter(a=>accArea(a)==='firma').map(a=>a.id)),used=new Set(S.txs.filter(t=>t.dupOf).map(t=>t.dupOf));let n=0,n2=0;
  const day=d=>Date.parse(d)/864e5,same=(a,b)=>Math.abs(a.amount-b.amount)<=.01,off=(b,t)=>day(b.date)-day(t.date);
  const L=S.txs.filter(t=>t.biz&&!t.accountId&&t.amount<0&&t.type!=='ignore'&&t.category!=='Fahrtkosten');if(!L.length)return 0;
  const hide=(t,m)=>{t.type='ignore';t.dupOf=m.id;t.chk=0;used.add(m.id);if(t.receipt&&!m.receipt)m.receipt=t.receipt};
  const words=t=>nrm(t.name||'').split(/[^a-z0-9]+/).filter(w=>w.length>=3&&!BILL_GEN.test(w)&&w!=='beleg'&&w!=='hand');
  for(const t of L){const W=words(t),own=t.src!=='beleg';
    /* in der App eingetragen: bis 2 Wochen nach dem Beleg, länger nur, wenn auch der Name passt */
    const m=S.txs.find(b=>ids.has(b.accountId)&&!used.has(b.id)&&b.amount<0&&same(b,t)&&off(b,t)>=(own?-2:-7)&&off(b,t)<=60&&(!own||off(b,t)<=14||txHas(b,W)));
    if(m){hide(t,m);n++;continue}
    /* 1.54.0: mit der privaten Karte bezahlt: Name und Betrag passen, dann übernimmt die Buchung vom Privatkonto den Beleg und zählt bei der Firma */
    if(t.src==='receipt'){const p=W.length&&S.txs.find(b=>b.accountId&&!ids.has(b.accountId)&&!b.biz&&!b.propertyId&&!used.has(b.id)&&(b.type==='open'||b.type==='expense')&&same(b,t)&&off(b,t)>=-1&&off(b,t)<=10&&txHas(b,W));
      if(p){p.biz=1;p.type='expense';p.category=t.category||'Firma';hide(t,p);n2++;continue}}
    /* Derselbe Beleg kam über den PC-Ordner und wurde auch in der App eingetragen: nur einmal zählen */
    if(t.src==='beleg'){const r=S.txs.find(b=>b!==t&&b.biz&&b.src!=='beleg'&&!used.has(b.id)&&b.type!=='ignore'&&same(b,t)&&Math.abs(off(b,t))<=7);if(r){hide(t,r);n2++}}}
  if(n||n2){save();toast(n?n+(n===1?' Beleg wurde vom Firmenkonto bezahlt und zählt jetzt nur einmal.':' Belege wurden vom Firmenkonto bezahlt und zählen jetzt nur einmal.'):n2+(n2===1?' Beleg war doppelt und zählt jetzt nur einmal.':' Belege waren doppelt und zählen jetzt nur einmal.'))}return n+n2}
/* gleich nach neuen Buchungen prüfen, nicht erst auf der Seite Firma */
let BL_N=-1;
{const _r=render;render=function(){try{if(S&&S.txs&&S.accounts&&S.txs.length!==BL_N&&!locked){BL_N=S.txs.length;blDedupe()}}catch(e){}return _r.apply(this,arguments)}}
{const _bi=blImport;blImport=function(j){const n=_bi(j);blDedupe();return n}}
{const _vf2=vFirma;vFirma=function(){blDedupe();return _vf2.apply(this,arguments)}}

/* 1.46.2: Diagramme am PC in echter Breite zeichnen, damit Schrift und Beschriftung nicht winzig werden */
function chartW(){if(window.innerWidth<900)return 320;return ui.chW||560}
{const _r=render;render=function(){const r=_r.apply(this,arguments);if(window.innerWidth>=900)requestAnimationFrame(()=>{const c=document.querySelector('svg.ychart,svg.chart');if(!c)return;const w=Math.round(c.getBoundingClientRect().width);if(w>200&&Math.abs(w-(ui.chW||560))>30){ui.chW=Math.min(1000,w);try{_r()}catch(e){}}});return r}}
window.addEventListener('resize',()=>{clearTimeout(ui.chT);ui.chT=setTimeout(()=>{if(window.innerWidth>=900){ui.chW=0;try{if(S&&!locked)render()}catch(e){}}},250)});

/* 1.46.3: Einnahmen/Ausgaben-Listen beim App-Start zu, auf/zu wird nur bis zum Schließen der App gemerkt */
document.addEventListener('toggle',e=>{const d=e.target;if(!d.matches||!d.matches('details.amd[data-amk]'))return;ui.amOpen=ui.amOpen||{};ui.amOpen[d.dataset.amk]=d.open},true);

/* 1.47.0: Firma – Zahlen vergangener Jahre aus Gewinnermittlung und Steuerbescheid (Datei firma-jahre.json im Belege-Ordner)
   und Diagramm zum Umschalten: laufendes Jahr ↔ Gewinn pro Jahr */
function fyData(y){const F=S.firmaYears||{},d=F[y];return y<+todayISO().slice(0,4)&&d&&d.gewinn!=null?d:null}
function fyTiles(y){const d=fyData(y),T=(l,v,c)=>'<button data-act="fyInfo" data-v="'+y+'"><span>'+l+'</span><b class="num '+(c||'')+'">'+(v==null?'–':eur(Math.round(v)))+'</b></button>';
  return '<section class="fsum">'+T('Umsatz '+y,d.umsatz,'pos')+T('Ausgaben',d.ausgaben,'neg')+T('Gewinn',d.gewinn)+'</section>'
   +'<section class="fsum ftax">'+T('Gewerbesteuer',d.gewst,'neg')+T('Einkommen\u00ADsteuer',d.est,'neg')+T('Gewinn nach Steuern',d.netto)+'</section>'
   +'<p class="hint ftaxh">Zahlen aus '+esc(d.src||'deinen Unterlagen')+'. '+(d.umsatz==null?'Für dieses Jahr liegt nur der Steuerbescheid vor, darum fehlen Umsatz und Ausgaben. ':'')+(d.netto==null?'Der Einkommensteuerbescheid fehlt noch, darum kein Gewinn nach Steuern. ':'')+'<button class="small link" data-act="fyInfo" data-v="'+y+'">Wie gerechnet ›</button></p>'}
function fyInfoDlg(y){const d=(S.firmaYears||{})[y]||{};modal('<div class="mhead"><div><h3>Firma '+y+'</h3><small>'+esc(d.src||'')+'</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div>'
  +'<div class="elist kvs">'+[['Umsatz',d.umsatz,'Einnahmen ohne Umsatzsteuer'],['Ausgaben',d.ausgaben,'Umsatz minus Gewinn'],['Gewinn',d.gewinn,'steuerlicher Gewinn, so wie im Steuerbescheid'],['Gewerbesteuer',d.gewst,d.gewstNote||''],['Einkommensteuer',d.est,d.estNote||''],['Gewinn nach Steuern',d.netto,'Gewinn minus Gewerbesteuer und Einkommensteuer']].map(r=>'<div class="erow"><span><b>'+r[0]+'</b><small>'+esc(r[2])+'</small></span><span class="num">'+(r[1]==null?'–':eur(Math.round(r[1])))+'</span></div>').join('')+'</div>'
  +(d.note?'<p class="hint">'+esc(d.note)+'</p>':'')+'<p class="hint">Keine Steuerberatung. Die Zahlen kommen aus deinen Unterlagen im Ordner Steuerbescheide Finanzamt.</p>')}
/* 1.57.1: Vergangenes Jahr ohne Zahlen vom Steuerberater: eigene Rechnung aus den Buchungen (ab 6 Monaten mit Umsätzen auf dem Firmenkonto).
   Sobald ein Gewinn in den Unterlagen steht, gilt der */
function fyOwn(y){const F=S.firmaYears||{};if(y>=+todayISO().slice(0,4)||(F[y]&&F[y].gewinn!=null))return null;
  const ids=new Set(S.accounts.filter(a=>accArea(a)==='firma').map(a=>a.id)),m=new Set(S.txs.filter(t=>ids.has(t.accountId)&&t.date.startsWith(y+'-')).map(t=>t.date.slice(0,7))).size;
  if(m<6)return null;const X=firmaTax(y);return {y,m,g:X.gew0,n:X.net}}
function fyOwnHint(){const cy=+todayISO().slice(0,4),L=[];for(let y=cy-8;y<cy;y++){const o=fyOwn(y);if(o)L.push(o)}if(!L.length)return '';
  return '<small class="fych">≈ '+L.map(o=>o.y).join(', ')+': von der App aus deinen Buchungen gerechnet, Steuer geschätzt. Gilt, bis die Zahlen vom Steuerberater da sind.</small>'
   +L.filter(o=>o.m<12).map(o=>'<small class="fych">Für '+o.y+' gibt es nur aus '+o.m+' von 12 Monaten Umsätze.</small>').join('')}
function firmaYearsChart(){const F=S.firmaYears||{},cy=+todayISO().slice(0,4),ks=Object.keys(F).map(Number).filter(n=>n<cy);
  const y0=Math.min(cy-1,...(ks.length?ks:[cy-1]),+(S.settings&&S.settings.fyFrom)||2019),X=firmaTax(cy),rows=[];
  for(let y=y0;y<=cy;y++){const d=F[y],o=fyOwn(y);rows.push(o?{y,g:o.g,n:o.n,own:1}:y===cy?{y,g:X.f?X.res:null,n:null,cur:1}:{y,g:d&&d.gewinn!=null?d.gewinn:null,n:d&&d.netto!=null?d.netto:null})}
  const W=chartW(),WIDE=W>400,H=WIDE?Math.round(Math.min(250,Math.max(170,W*.32))):170,top=42,bot=22,L=6,R=6,mx=Math.max(1,...rows.map(r=>Math.max(r.g||0,r.n||0))),n=rows.length,slot=(W-L-R)/n,bw=Math.min(46,slot*.62);
  const Y=v=>top+(H-top-bot)*(1-Math.max(0,v)/mx);
  let g='';rows.forEach((r,i)=>{const cx=L+slot*i+slot/2,x=cx-bw/2;
    if(r.g!=null){g+='<rect x="'+x.toFixed(1)+'" y="'+Y(r.g).toFixed(1)+'" width="'+bw.toFixed(1)+'" height="'+(H-bot-Y(r.g)).toFixed(1)+'" rx="5" fill="var(--good)" opacity="'+(r.cur?.22:.3)+'"'+(r.cur||r.own?' stroke="var(--good)" stroke-dasharray="4 3"':'')+'/>';
      if(r.n!=null)g+='<rect x="'+(x+bw*.18).toFixed(1)+'" y="'+Y(r.n).toFixed(1)+'" width="'+(bw*.64).toFixed(1)+'" height="'+(H-bot-Y(r.n)).toFixed(1)+'" rx="4" fill="var(--good)" opacity="'+(r.cur?.55:.9)+'"/>';
      g+='<text x="'+cx.toFixed(1)+'" y="'+(Y(r.g)-5).toFixed(1)+'" text-anchor="middle" class="ct">'+(r.own?'≈':'')+kfmt(r.g)+'</text>'}
    else g+='<text x="'+cx.toFixed(1)+'" y="'+(H-bot-6)+'" text-anchor="middle" class="ct">fehlt</text>';
    g+='<text x="'+cx.toFixed(1)+'" y="'+(H-6)+'" text-anchor="middle" class="ct">'+(r.cur?r.y+'*':r.y)+'</text>'});
  return '<svg class="chart ychart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Gewinn der Firma pro Jahr">'
   +'<g transform="translate('+L+',6)"><rect x="0" y="3" width="12" height="10" rx="2" fill="var(--good)" opacity=".3"/><text x="17" y="13" class="ct">Gewinn</text><rect x="70" y="3" width="12" height="10" rx="2" fill="var(--good)" opacity=".9"/><text x="87" y="13" class="ct">nach Steuern</text></g>'
   +'<line x1="'+L+'" y1="'+(H-bot)+'" x2="'+(W-R)+'" y2="'+(H-bot)+'" stroke="var(--muted)" opacity=".4"/>'+g+'</svg>'}
{const _ah=areaHead;areaHead=function(k,label){const h=_ah.apply(this,arguments);if(k!=='firma'||!h)return h;
  const i=h.indexOf('<div class="wchart">'),j=h.lastIndexOf('</div></section>');if(i<0||j<i)return h;
  return h.slice(0,i)+'<div class="wchart fyc" data-act="fyChart" role="button" tabindex="0" aria-label="Diagramm umschalten">'+(ui.fyc?firmaYearsChart():areaChart(k))+'</div><div class="fyseg" role="group" aria-label="Zeitraum im Diagramm"><button data-act="fyChart" data-v="0" aria-pressed="'+!ui.fyc+'"'+(ui.fyc?'':' class="on"')+'>'+todayISO().slice(0,4)+'</button><button data-act="fyChart" data-v="1" aria-pressed="'+!!ui.fyc+'"'+(ui.fyc?' class="on"':'')+'>Alle Jahre</button></div>'+(ui.fyc?'<small class="fych">Gewinn pro Jahr. '+todayISO().slice(0,4)+'* bis heute, nicht hochgerechnet.</small>'+fyOwnHint():'')+h.slice(j)}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act="fyChart"],[data-act="fyInfo"]');if(!b)return;e.preventDefault();e.stopPropagation();
  if(b.dataset.act==='fyChart'){ui.fyc=b.dataset.v==null?!ui.fyc:b.dataset.v==='1';render()}else fyInfoDlg(+b.dataset.v)},true);
document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target&&e.target.dataset&&e.target.dataset.act==='fyChart'&&e.target.tagName!=='BUTTON'){e.preventDefault();ui.fyc=!ui.fyc;render()}});
/* firma-jahre.json aus dem Belege-Ordner mit einlesen */
{const _br=blRead;blRead=async function(h,quiet){try{const fh=await h.getFileHandle('firma-jahre.json'),j=JSON.parse(await(await fh.getFile()).text());
  if(j&&j.years){const old=JSON.stringify(S.firmaYears||{});S.firmaYears=Object.assign({},S.firmaYears||{},j.years);if(j.from)S.settings.fyFrom=j.from;if(JSON.stringify(S.firmaYears)!==old){save();if(!quiet)toast('Firmenzahlen der Vorjahre übernommen.')}}}catch(e){}
  return _br.apply(this,arguments)}}

I18N.push(['Alle Jahre','All years','Sve godine'],['Ordner einlesen','Read folder','Učitaj mapu'],['Ordner verbinden','Connect folder','Poveži mapu']);

/* 1.48.0: „Davon frei verfügbar“ – Kontostände minus Geld, das schon jemand anderem gehört:
   Steuer laufendes Jahr, Steuer Vorjahr (solange der Bescheid fehlt), Umsatzsteuer offener Zeiträume, Mietkautionen */
function vatMode(){const v=S.settings&&S.settings.vat;return v||(taxSet().land==='hr'?'off':'q')}
/* offene Steuer eines vergangenen Jahres: aus den Unterlagen, sonst (nur Vorjahr) aus den Buchungen, wenn mindestens 6 Monate da sind */
function taxPrevOpen(y){const cy=+todayISO().slice(0,4),d=fyData(y),X=firmaTax(y);if(d&&d.est!=null)return null;
  if(!d){if(y!==cy-1)return null;const ids=new Set(S.accounts.filter(a=>accArea(a)==='firma').map(a=>a.id)),mon=new Set(S.txs.filter(t=>ids.has(t.accountId)&&t.date.startsWith(String(y))).map(t=>t.date.slice(0,7)));
    return mon.size>=6?{y,G:X.G,tax:X.tax,paid:X.paid,rest:X.rest}:null}
  if(taxSet().land==='hr')return null;
  const C=firmaTax(cy),TS=taxSet(),J=TS.joint,G=d.gewinn;
  const kvDed=X.kvDed||C.kvDed||0,pausch=J?72:36,zv=Math.max(0,G-kvDed-pausch)+(J?(+TS.partner||0):0);
  const tarif=x=>J?2*estTarif(x/2):estTarif(x),rb=zv+(X.kg||0),est0=Math.round(X.kg&&rb>0?zv*tarif(rb)/rb:tarif(zv));
  const mess=Math.floor(Math.max(0,G-24500)/100)*100*.035,gew=d.gewst!=null?d.gewst:Math.round(mess*GEW_HEBE),est=est0-Math.min(Math.round(mess*4),est0,gew);
  const sf=J?40700:20350,soli=est>sf?Math.round(Math.min(est*.055,(est-sf)*.119)):0;
  /* Zahlungen ohne Jahresangabe können auch für ältere Jahre sein, darum hier nicht anrechnen */
  const paid=-X.paidL.filter(t=>taxYearTxt(t)===y).reduce((a,t)=>a+t.amount,0),unk=X.paid-paid;
  return {y,G,gew,est:est+soli,tax:est+soli+gew,paid,unk,rest:est+soli+gew-paid}}
function vatOpen(){const m=vatMode();if(m==='off')return null;const T=todayISO(),y=+T.slice(0,4),mo=+T.slice(5,7),len=m==='m'?1:3,sm=Math.floor((mo-1)/len)*len+1;
  const iso=(yy,mm)=>{while(mm<1){mm+=12;yy--}return yy+'-'+String(mm).padStart(2,'0')+'-01'},cur=iso(y,sm),prev=iso(y,sm-len);
  const ids=new Set(S.accounts.filter(a=>accArea(a)==='firma').map(a=>a.id)),F=S.txs.filter(t=>ids.has(t.accountId)&&t.type!=='ignore'&&t.type!=='loan');
  const paidPrev=F.some(t=>t.amount<0&&t.date>=cur&&['ust','fa'].includes(taxKind(t))),from=paidPrev?cur:prev;
  const gross=F.filter(t=>t.date>=from&&t.amount>0&&(t.type==='open'?isFirmaInc(t):t.type==='income'&&t.category==='Firma')).reduce((a,t)=>a+t.amount,0);
  return {from,gross,vat:gross*19/119,paidPrev}}
function freeCalc(){const cash=accTotal(),cy=+todayISO().slice(0,4),X=firmaTax(cy),PL=[taxPrevOpen(cy-1),taxPrevOpen(cy-2)].filter(Boolean),V=vatOpen(),R=[];
  /* laufendes Jahr: nur der Anteil bis heute. Anfang des Jahres ist die Hochrechnung zu wild, dann gilt der Steuersatz des Vorjahres */
  const L=PL.find(p=>p.y===cy-1&&p.G>0),now=!X.f||X.gew0<=0?0:X.f<.25&&L?X.gew0*L.tax/L.G:X.tax*X.f,nr=now-(X.paid||0);
  if(nr>0)R.push(['Steuer '+cy,nr,'Einkommen- und Gewerbesteuer auf den Gewinn bis heute, geschätzt, minus schon gezahlt']);
  const e0=v=>eur(Math.round(v));
  for(const P of PL){const part=P.gew!=null?'Gewerbesteuer '+e0(P.gew)+', Einkommensteuer '+e0(P.est):'Steuer '+e0(P.tax);
    R.push(['Steuer '+P.y,Math.max(0,P.rest),'geschätzt aus '+e0(P.G)+' Gewinn: '+part+(P.paid>0?'. Schon gezahlt: '+e0(P.paid):'')+(P.unk>0.5?'. Nicht angerechnet, weil das Jahr im Text fehlt: '+e0(P.unk):'')])}
  if(X.f&&taxSet().land!=='hr'&&!PL.some(p=>p.y===cy-1)&&!(((S.firmaYears||{})[cy-1]||{}).est!=null))R.push(['Steuer '+(cy-1),0,'Zahlen fehlen noch. Am PC unter Firma auf „Ordner einlesen“ klicken.']);
  if(V&&V.vat>0)R.push(['Umsatzsteuer',V.vat,'19 % aus den Firmeneinnahmen seit '+dfmt(V.from)+', Vorsteuer nicht abgezogen']);
  const U=immoOn()?S.units.filter(u=>+u.deposit>0&&u.tenant):[],dep=U.reduce((a,u)=>a+(+u.deposit),0);
  if(dep>0){const by=S.props.map(p=>[p.name,U.filter(u=>u.propertyId===p.id).reduce((a,u)=>a+(+u.deposit),0)]).filter(x=>x[1]>0);
    R.push(['Kautionen',dep,by.length>1?by.map(x=>esc(x[0])+' '+e0(x[1])).join(', '):U.length===1?'gehört deinem Mieter':U.length+' Mieter, beim Auszug zurückzuzahlen','immo'])}
  const off=R.reduce((a,r)=>a+r[1],0);return {cash,R,off,free:cash-off,V}}
const near=v=>Math.round(v/100)*100;
/* 1.56.0: Was ist auf jedem einzelnen Konto frei? Steuern und Umsatzsteuer gehen vom Firmenkonto ab, Kautionen vom Mietkonto.
   Reicht das Geld dort nicht, tragen die anderen Konten den Rest. Alle Konten zusammen ergeben genau „Frei verfügbar“ */
function accFree(){const A=accsVis(),bal={},cut={},why={},need={firma:0,immo:0},K=['firma','immo'];let R=[];try{R=freeCalc().R}catch(e){}
  A.forEach(a=>{bal[a.id]=(accValue(a)||{}).value||0;cut[a.id]=0;why[a.id]=new Set()});R.forEach(r=>{need[r[3]||'firma']+=Math.max(0,r[1])});
  const take=(L,x,k)=>{const P=L.map(a=>Math.max(0,bal[a.id]-cut[a.id])),s=P.reduce((m,v)=>m+v,0),t=Math.min(x,s);if(t>0)L.forEach((a,i)=>{if(P[i]>0){cut[a.id]+=t*P[i]/s;why[a.id].add(k)}});return x-t};
  const rest=K.map(k=>take(A.filter(a=>accArea(a)===k),need[k],k));
  K.forEach((k,i)=>{const q=rest[i]>0?take(A,rest[i],k):0;if(q>0&&A[0]){cut[A[0].id]+=q;why[A[0].id].add(k)}});
  return {A,bal,cut,why,free:id=>bal[id]-cut[id]}}
function freeHero(){let F;try{F=freeCalc()}catch(e){return ''}if(!(F.off>0))return '';
  return '<button class="freeb" data-act="freeInfo"><span>Davon frei verfügbar</span><b class="num'+(F.free<0?' neg':'')+'">ca. '+eur(near(F.free))+'</b><i aria-hidden="true">›</i></button>'}
function freeDlg(){const F=freeCalc(),row=(a,b,c,k)=>'<div class="erow"'+(k||'')+'><span><b>'+a+'</b>'+(c?'<small>'+c+'</small>':'')+'</span><span class="num">'+b+'</span></div>',m=vatMode();
  modal('<div class="mhead"><div><h3>Frei verfügbar</h3><small>Was dir nach Abzügen wirklich bleibt</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div><div class="elist kvs">'
   +row('Auf allen Konten',eur(Math.round(F.cash)),'')+F.R.map(r=>row('− '+r[0],(r[1]>0?'−':'')+eur(Math.round(r[1])),r[2])).join('')
   +row('= Frei verfügbar','<b>ca. '+eur(near(F.free))+'</b>','',' style="border-top:2px solid var(--line)"')+'</div>'
   +'<label>Umsatzsteuer-Voranmeldung<select id="f-vat"><option value="q"'+sel(m==='q')+'>jedes Quartal</option><option value="m"'+sel(m==='m')+'>jeden Monat</option><option value="off"'+sel(m==='off')+'>keine Umsatzsteuer</option></select></label>'
   +'<p class="hint">Die Steuern sind geschätzt, der Bescheid kann abweichen. Deine Rücklagen für Reparaturen sind nicht abgezogen, weil das Geld dir gehört. Keine Steuerberatung.</p>'
   +'<div class="mact"><button data-act="taxSet">Steuer-Angaben ändern</button><button class="primary" data-act="close">Schließen</button></div>')}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act="freeInfo"]');if(!b)return;e.preventDefault();e.stopPropagation();freeDlg()},true);
document.addEventListener('change',e=>{if(e.target&&e.target.id==='f-vat'){S.settings.vat=e.target.value;save();render();freeDlg()}});
I18N.push(['Davon frei verfügbar','Of which freely available','Od toga slobodno'],['Frei verfügbar','Freely available','Slobodno raspoloživo']);

/* ===== 1.49.0: Neue Umsätze der Bank erkennen: Name und Betrag in der Meldung, Markierung „Neu“, künftige Buchungen „vorgemerkt“ ===== */
/* t.nw = neu und noch nicht angesehen. NW_SHOW = gerade angesehen, die Markierung bleibt stehen, bis man die Seite verlässt */
var NW_SHOW=new Set(),NW_RDY=false;
function nwList(){return S&&S.txs?S.txs.filter(t=>t.nw):[]}
function nwIs(t){return !!t.nw||NW_SHOW.has(t.id)}
function nwTag(t){return nwIs(t)?'<span class="nwt">Neu</span> ':''}
function nwLater(t){return t.date>todayISO()?' · <span class="nwl">vorgemerkt</span>':''}
{const _t=toast;toast=function(){$('#toast').classList.remove('tap');return _t.apply(this,arguments)}}
/* siehe Fenster „Das ist neu“ (1.57.0). Der erste Abruf eines Kontos zählt nicht als neu, dort bleibt es bei der Zahl */
function nwToast(added){if(neuN()||!added)neuHint();else toast(added===1?'1 neuer Umsatz von der Bank.':added+' neue Umsätze von der Bank.')}
/* Neue zuerst, auch wenn nur „Offen“ gewählt ist und die App sie schon zugeordnet hat */
{const _f=filtered;filtered=function(){let L=_f();if(ui.filter==='open'&&!ui.q){const ids=new Set(L.map(t=>t.id));L=S.txs.filter(t=>nwIs(t)&&!ids.has(t.id)).sort((a,b)=>b.date.localeCompare(a.date)).concat(L)}
  const N=L.filter(nwIs);return N.length?N.concat(L.filter(t=>!nwIs(t))):L}}
let nwSeenT=null;
function nwSeen(){clearTimeout(nwSeenT);if(!NW_RDY||!nwList().length||curTab()!=='geld'||ui.geld!=='umsaetze')return;
  nwSeenT=setTimeout(()=>{if(locked||document.hidden||curTab()!=='geld'||ui.geld!=='umsaetze')return;if(!$('#modal').hidden){nwSeen();return}/* ein Fenster verdeckt die Liste */let n=0;filtered().slice(0,ui.limit).forEach(t=>{if(t.nw){NW_SHOW.add(t.id);delete t.nw;n++}});if(n)save()},1500)}
{const _r=render;render=function(){const x=_r.apply(this,arguments);try{nwSeen()}catch(e){}return x}}
window.addEventListener('hashchange',()=>{if(curTab()!=='geld')NW_SHOW.clear()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)try{nwSeen()}catch(e){}});
document.addEventListener('click',e=>{const b=e.target.closest('[data-act="nwGo"]');if(!b)return;e.preventDefault();e.stopPropagation();/* Mehr → Ausgaben & Umsätze: direkt zur Liste */
  ui.geld='umsaetze';ui.filter='all';ui.q='';ui.limit=100;saveUi();if(location.hash==='#geld'){render();window.scrollTo(0,0)}else location.hash='#geld'},true);
/* einmalig: Umsätze des letzten Abrufs nachträglich markieren, erst nach dem Abgleich mit den anderen Geräten */
{const _b=bankAfterBoot;bankAfterBoot=function(){try{if(S&&S.settings&&!S.settings.nw149){S.settings.nw149=1;const n=+bk().lastNew||0;
    if(n>0&&n<=20)S.txs.filter(t=>t.src==='bank'&&t.ebid).slice(-n).forEach(t=>{t.nw=Date.now()});save();render()}NW_RDY=true;nwSeen()}catch(e){}return _b.apply(this,arguments)}}
I18N.push(['Neuer Umsatz','New transaction','Nova transakcija'],['{n} neue Umsätze','{n} new transactions','{n} novih transakcija'],['1 neuer Umsatz von der Bank.','1 new transaction from the bank.','1 nova transakcija iz banke.'],['{n} neue Umsätze von der Bank.','{n} new transactions from the bank.','{n} novih transakcija iz banke.'],
 ['Ansehen','View','Pogledaj'],['vorgemerkt','scheduled','najavljeno'],['{n} neu','{n} new','{n} novo']);

/* ===== 1.49.1: Verlängert ein Vertrag oder Aneks die Miete, darf das alte „Mietende“ nicht stehen bleiben (Schild „endet“) ===== */
/* Eine eingetragene Kündigung bleibt unangetastet */
function endLift(u,end){if(!u||!u.end||u.cancel||!end||end.slice(0,7)<=u.end)return false;u.end='';return true}
{const _ca=ctrApply;ctrApply=function(unitId){const p=docPick.pending,o=p&&p.ctr,u=unitOf(unitId),n=_ca.apply(this,arguments);try{if(u&&o&&o.end&&(!o.tenant||!u.tenant||sameTenant(u.tenant,o.tenant)))endLift(u,o.end)}catch(e){}return n}}
/* einmalig für schon hochgeladene Verträge, erst nach dem Abgleich mit den anderen Geräten */
{const _b=bankAfterBoot;bankAfterBoot=function(){try{if(S&&S.settings&&!S.settings.end1491){S.settings.end1491=1;const L=S.units.filter(u=>u.contractEnd&&(S.docs||[]).some(d=>d.unitId===u.id&&d.ce&&d.ce===u.contractEnd)&&endLift(u,u.contractEnd));
    save();if(L.length){render();setTimeout(()=>toast(L.map(u=>unitLabel(u)).join(', ')+': Vertrag läuft weiter bis '+dfmt(L[0].contractEnd)+'.'),1500)}}}catch(e){}return _b.apply(this,arguments)}}

/* ===== 1.49.2: Verträge und Dokumente in der App ansehen, mit Druckknopf ===== */
/* Seiten werden als Bilder gezeigt und genauso gedruckt: das klappt auch am Handy, wo der Browser PDFs nur herunterlädt */
var DV=null,DV_SKIP=0;
function docvClose(back){const v=DV;if(!v)return;DV=null;v.el.remove();v.st.remove();document.body.classList.remove('dv');v.urls.forEach(u=>URL.revokeObjectURL(u));if(!back&&history.state&&history.state.djcDoc){DV_SKIP=Date.now();history.back()}}
{const _do=docOpen;docOpen=async function(id){const d=(S.docs||[]).find(x=>x.id===id);if(!d)return;const type=d.type||'application/pdf',pdf=/pdf/i.test(type);if(!pdf&&!/^image\//i.test(type))return _do.apply(this,arguments);
  if(DV)docvClose();const el=document.createElement('div');el.id='docv';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label',d.title||d.name||'Dokument');
  el.innerHTML='<div class="dvh"><b>'+esc(d.title||d.name||'Dokument')+'</b><button class="ic" data-act="dvClose" aria-label="Schließen">×</button><div class="dvb"><button class="primary" data-act="dvPrint" disabled>Drucken</button><button data-act="dvSave" disabled>Speichern</button><small id="dvst" aria-live="polite">Wird geladen …</small></div></div><div class="dvp"></div>';
  const st=document.createElement('style');st.textContent='@page{size:A4;margin:0}';document.head.appendChild(st);
  const v=DV={el,st,urls:[],d,blob:null};document.body.appendChild(el);if(LANG!=='de'){trNode(el);trObs.observe(el,{childList:true,subtree:true,characterData:true})}document.body.classList.add('dv');try{history.pushState({djcDoc:1},'',location.href)}catch(e){}
  const say=t=>{const x=el.querySelector('#dvst');if(x)x.textContent=t},P=el.querySelector('.dvp');
  const put=async(bl,photo,n)=>{const u=URL.createObjectURL(bl);v.urls.push(u);const i=new Image();i.alt='Seite '+n;i.src=u;const w=document.createElement('div');w.className='dvpg'+(photo?' photo':'');w.appendChild(i);P.appendChild(w);try{await i.decode()}catch(e){}};
  try{const buf=await docGet(id);if(DV!==v)return;v.blob=new Blob([buf],{type});
    if(pdf){const L=await loadPdfjs(),doc=await L.getDocument({isEvalSupported:false,data:buf.slice()}).promise,c=document.createElement('canvas');
      for(let n=1;n<=doc.numPages;n++){if(DV!==v)return;say('Seite '+n+' von '+doc.numPages);const pg=await doc.getPage(n),b=pg.getViewport({scale:1}),vp=pg.getViewport({scale:Math.min(3,2700/Math.max(b.width,b.height))});c.width=Math.round(vp.width);c.height=Math.round(vp.height);
        const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);await pg.render({canvasContext:x,viewport:vp}).promise;await put(await new Promise(r=>c.toBlob(r,'image/jpeg',.93)),false,n)}
      c.width=c.height=0}
    else await put(v.blob,true,1);
    if(DV!==v)return;say(P.children.length>1?P.children.length+' Seiten':'');el.querySelectorAll('.dvb button').forEach(b=>b.disabled=false)}
  catch(e){if(DV===v){docvClose();toast(e&&e.code==='NOT_FOUND'?'Datei nicht gefunden. Sie liegt evtl. nur auf einem anderen Gerät.':e&&e.code==='NETWORK'?'Öffnen fehlgeschlagen: keine Verbindung.':'Öffnen fehlgeschlagen.')}}}}
async function docvSave(){const v=DV;if(!v||!v.blob)return;const d=v.d,ext=/pdf/i.test(v.blob.type)?'.pdf':/png/i.test(v.blob.type)?'.png':'.jpg',nm=(d.title||d.name||'Dokument').replace(/\.(pdf|jpe?g|png)$/i,'').replace(/[\\\/:*?"<>|]+/g,' ').trim()+ext;
  const a=document.createElement('a'),u=URL.createObjectURL(v.blob);a.href=u;a.download=nm;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act^="dv"]');if(!b||!DV)return;e.preventDefault();e.stopPropagation();const a=b.dataset.act;
  if(a==='dvClose')docvClose();else if(a==='dvSave')docvSave();else if(a==='dvPrint'){try{window.print()}catch(x){toast('Drucken geht in diesem Browser nicht. Tippe auf Speichern und drucke die Datei.')}}},true);
/* Zurück schließt nur das Dokument, das Fenster darunter bleibt offen */
function docvPop(){if(DV){docvClose(true);return true}if(DV_SKIP&&Date.now()-DV_SKIP<1500){DV_SKIP=0;return true}return false}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&DV){e.preventDefault();e.stopImmediatePropagation();docvClose()}},true);
{const _sl=showLock;showLock=function(){docvClose();return _sl.apply(this,arguments)}}
I18N.push(['Drucken','Print','Ispiši'],['Seite {n} von {n}','Page {n} of {n}','Stranica {n} od {n}'],['{n} Seiten','{n} pages','{n} stranica'],['Öffnen fehlgeschlagen: keine Verbindung.','Could not open: no connection.','Otvaranje nije uspjelo: nema veze.'],['Drucken geht in diesem Browser nicht. Tippe auf Speichern und drucke die Datei.','Printing does not work in this browser. Tap Save and print the file.','Ispis ne radi u ovom pregledniku. Dodirni Spremi i ispiši datoteku.']);
/* ===== 1.50.0: Miete an einer eigenen Stelle: „Jetzt“, „Ab …“, „Früher“ und ein Knopf für die neue Miete ===== */
/* Liste wie in u.rents. Ohne Verlauf gilt die eine Miete seit Mietbeginn */
function rentRows(u){const R=rhList(u).map(r=>Object.assign({},r));return R.length?R:+u.rent>0?[{from:u.start||'',rent:+u.rent,nk:+u.nk||0}]:[]}
const rentSum=r=>(+r.rent||0)+(+r.nk||0);
const rentWhat=r=>+r.nk>0?'<span class="num">'+eur(+r.rent)+'</span> Miete + <span class="num">'+eur(+r.nk)+'</span> Nebenkosten':'ohne Nebenkosten';
function rentCurI(R){const cm=RH_CM();let c=R.length?0:-1;R.forEach((r,i)=>{if(!r.from||r.from<=cm)c=i});return c}
function rentSoon(u){try{if(u.end&&u.end<RH_CM())return '';const R=rentRows(u),n=R[rentCurI(R)+1];return n?'<small class="rsoon">Ab '+mfmt(n.from)+': <span class="num">'+eur(rentSum(n))+'</span></small>':''}catch(e){return ''}}
function rentBox(u){if(u.own)return '';const R=rentRows(u),c=rentCurI(R),cm=RH_CM(),add='<button class="'+(R.length?'':'primary ')+'wide" data-act="rentNew" data-id="'+u.id+'">'+(R.length?'+ Neue Miete ab …':'+ Miete eintragen')+'</button>';
  const row=(r,i,cls,lab,sub)=>'<button class="rrow '+cls+'" data-act="rentEdit" data-id="'+u.id+'" data-i="'+i+'"><span class="rl"><b>'+lab+'</b><small>'+rentWhat(r)+'</small>'+(sub?'<small>'+sub+'</small>':'')+'</span><span class="rr"><b class="num">'+eur(rentSum(r))+'</b><small>Ändern</small></span></button>';
  const now=c>=0?(R[c].from&&R[c].from>cm?'':row(R[c],c,'now','Jetzt',R[c].from?'seit '+mfmt(R[c].from):'')):'';
  const soon=R.map((r,i)=>r.from&&r.from>cm?row(r,i,'soon','Ab '+mfmt(r.from),''):'').join('');
  const old=R.slice(0,Math.max(0,c)).map((r,i)=>row(r,i,'old',mfmt(r.from)+' bis '+mfmt(addMonth(R[i+1].from,-1)),'')).reverse();
  return '<section class="rbx"><h3>Miete pro Monat</h3>'+now+soon+add+(old.length?'<details><summary>Frühere Mieten ('+old.length+')</summary>'+old.join('')+'</details>':'')+'</section>'}
function rentDlg(uid0,i){const u=unitOf(uid0);if(!u)return;const R=rentRows(u),nw=i==null,r=nw?null:R[i],c=R[rentCurI(R)]||null,z=v=>+v?String(v).replace('.',','):'';if(!nw&&!r)return;
  modal('<div class="mhead"><div><h3>'+(nw?(R.length?'Neue Miete eintragen':'Miete eintragen'):'Miete ändern')+'</h3><small>'+esc(unitLabel(u))+(u.tenant?' · '+esc(u.tenant):'')+'</small></div><button class="ic" data-act="rentBack" data-id="'+u.id+'" aria-label="Schließen">×</button></div>'
   +'<label>Ab welchem Monat?<input type="month" id="f-rm" value="'+esc(nw?(R.length?addMonth(RH_CM(),1):u.start||RH_CM()):r.from||'')+'"></label>'
   +'<label>Miete (€)<input id="f-rv" inputmode="decimal" value="'+(nw?'':z(r.rent))+'"'+(nw&&c?' placeholder="bisher '+esc(z(c.rent))+'"':'')+'></label>'
   +'<label>Nebenkosten (€)<input id="f-rk" inputmode="decimal" value="'+(nw?(c?z(c.nk):''):z(r.nk))+'" placeholder="leer = keine"><small class="hint">Nur was der Mieter dir zusätzlich zur Miete überweist, zum Beispiel für Strom und Wasser. Zahlt er das selbst, lass es leer.</small></label>'
   +'<div class="rsum" id="rsum" aria-live="polite"></div>'
   +'<div class="mact">'+(!nw&&R.length>1?'<button class="danger" data-act="rentDel" data-id="'+u.id+'" data-i="'+i+'">Löschen</button>':'')+'<button data-act="rentBack" data-id="'+u.id+'">Abbrechen</button><button class="primary" data-act="rentSave" data-id="'+u.id+'" data-i="'+(nw?'':i)+'">Speichern</button></div>');
  rentPrev(u,nw?null:i)}
function rentIn(){const n=x=>{const t=(($(x)||{}).value||'').trim();return t===''?0:parseDE(t)};return {from:($('#f-rm')||{}).value||'',rent:n('#f-rv'),nk:n('#f-rk')}}
function rentPrev(u,i){const el=$('#rsum');if(!el)return;const v=rentIn();if(!v.from||isNaN(v.rent)||isNaN(v.nk)||v.rent<=0){el.hidden=true;return}
  const o=rentRows(u).filter((r,j)=>j!==i&&(!r.from||r.from<v.from)).pop();el.hidden=false;
  el.innerHTML='<p>'+(v.from>RH_CM()?'Ab ':'Seit ')+mfmt(v.from)+' zahlt der Mieter</p><b class="num">'+eur(v.rent+v.nk)+'</b>'+(o?'<p>Bis '+mfmt(addMonth(v.from,-1))+(v.from>RH_CM()?' bleibt es bei':' waren es')+' <span class="num">'+eur(rentSum(o))+'</span></p>':'')}
function rentStore(u,R){R.sort((a,b)=>(a.from||'').localeCompare(b.from||''));u.rents=R;u.rent=rentAt(u,RH_CM());u.nk=nkAt(u,RH_CM());save();closeModal();render()}
document.addEventListener('input',e=>{if(!e.target||!/^f-r[mvk]$/.test(e.target.id))return;const b=$('#modal [data-act="rentSave"]'),u=b&&unitOf(b.dataset.id);if(u)rentPrev(u,b.dataset.i===''?null:+b.dataset.i)});
document.addEventListener('click',e=>{const b=e.target.closest('[data-act^="rent"]');if(!b)return;const a=b.dataset.act,u=unitOf(b.dataset.id);if(!u||!['rentNew','rentEdit','rentBack','rentGo','rentSave','rentDel'].includes(a))return;e.preventDefault();e.stopPropagation();
  if(a==='rentNew')return rentDlg(u.id);if(a==='rentEdit')return rentDlg(u.id,+b.dataset.i);if(a==='rentBack')return closeModal();if(a==='rentGo'){closeModal();return unitDetail(u.id)}
  const R=rentRows(u),i=b.dataset.i===''?-1:+b.dataset.i;
  if(a==='rentDel'){ask('Miete ab '+mfmt(R[i].from)+' löschen?','Löschen',()=>{R.splice(i,1);rentStore(u,R);toast('Gelöscht.')});return}
  const v=rentIn();if(!v.from||isNaN(v.rent)||v.rent<=0){toast('Bitte Monat und Miete eingeben.');return}if(isNaN(v.nk)||v.nk<0){toast('Nebenkosten ist keine gültige Zahl.');return}
  if(R.some((r,j)=>j!==i&&r.from===v.from)){toast('Ab '+mfmt(v.from)+' gibt es schon eine Miete. Tippe in der Liste auf „Ändern“.');return}
  R.forEach(r=>{if(!r.from)r.from='2000-01'});
  if(i<0)R.push({from:v.from,rent:v.rent,nk:v.nk});else Object.assign(R[i],{from:v.from,rent:v.rent,nk:v.nk});
  rentStore(u,R);toast((v.from>RH_CM()?'Gilt ab ':'Gilt seit ')+mfmt(v.from)+': '+eur(v.rent+v.nk)+'.')},true);
/* Bearbeiten: Miete steht nur noch an der eigenen Stelle, seltene Angaben sind eingeklappt */
{const _eu=editUnit;editUnit=function(id){_eu.apply(this,arguments);try{const bx=$('#modal .mbox'),g=bx&&bx.querySelector('.grid2');if(!g)return;const u=id?unitOf(id):null,lab=x=>{const i=$(x);return i&&i.closest('label')};
  const ren=(x,t)=>{const l=lab(x);if(l&&l.firstChild&&l.firstChild.nodeType===3)l.firstChild.nodeValue=t};ren('#f-start','Mieter seit');ren('#f-end','Mieter zieht aus (leer = bleibt)');
  if(u&&+u.rent>0&&!u.own){['#f-rent','#f-nk'].forEach(x=>{const l=lab(x);if(l)l.hidden=true});const w=$('#rhfrom');if(w)w.remove();
    const d=document.createElement('button');d.className='wide rgo';d.dataset.act='rentGo';d.dataset.id=u.id;d.innerHTML='<span>Miete und Nebenkosten</span><b><span class="num">'+eur(uDue(u))+'</span> ›</b>';g.before(d)}
  else{ren('#f-nk','Nebenkosten / Monat (€)');const h=lab('#f-nk')&&lab('#f-nk').querySelector('.hint');if(h)h.textContent='Nur was der Mieter dir zusätzlich zur Miete überweist, zum Beispiel für Strom und Wasser. Zahlt er das selbst, lass es leer.'}
  const D=document.createElement('details');D.className='more';D.innerHTML='<summary>Weitere Angaben</summary><div class="grid2"></div>';const G=D.lastChild;
  ['#f-prop','#f-renew','#f-depn','#f-notar','#f-puf','#f-iban','#f-kw','#f-sqm','#f-bshare','#f-rpo'].forEach(x=>{const l=lab(x);if(l&&!(x==='#f-prop'&&!u))G.appendChild(l)});
  const ep=[...bx.querySelectorAll(':scope>p.hint')].find(p=>/ePorezna/.test(p.textContent));if(ep)D.appendChild(ep);bx.querySelector('.mact').before(D)}catch(e){}}}
I18N.push(['Miete pro Monat','Rent per month','Najamnina mjesečno'],['Jetzt','Now','Sada'],['Ändern','Change','Promijeni'],['ohne Nebenkosten','no utilities','bez režija'],['Miete +','rent +','najamnina +'],['Nebenkosten','utilities','režije'],['+ Neue Miete ab …','+ New rent from …','+ Nova najamnina od …'],['+ Miete eintragen','+ Enter rent','+ Upiši najamninu'],
 ['Ab {n}/{n}','From {n}/{n}','Od {n}/{n}'],['Ab {n}/{n}:','From {n}/{n}:','Od {n}/{n}:'],['seit {n}/{n}','since {n}/{n}','od {n}/{n}'],['Frühere Mieten ({n})','Earlier rents ({n})','Ranije najamnine ({n})'],['Neue Miete eintragen','Enter new rent','Upiši novu najamninu'],['Miete eintragen','Enter rent','Upiši najamninu'],['Miete ändern','Change rent','Promijeni najamninu'],
 ['Ab welchem Monat?','From which month?','Od kojeg mjeseca?'],['Miete (€)','Rent (€)','Najamnina (€)'],['Nebenkosten (€)','Utilities (€)','Režije (€)'],['Nebenkosten / Monat (€)','Utilities / month (€)','Režije / mjesec (€)'],['leer = keine','empty = none','prazno = nema'],['bisher {n}','so far {n}','dosad {n}'],
 ['Nur was der Mieter dir zusätzlich zur Miete überweist, zum Beispiel für Strom und Wasser. Zahlt er das selbst, lass es leer.','Only what the tenant transfers to you on top of the rent, for example for electricity and water. If they pay it themselves, leave it empty.','Samo ono što ti najmoprimac uplaćuje uz najamninu, na primjer za struju i vodu. Ako to plaća sam, ostavi prazno.'],
 ['Ab {n}/{n} zahlt der Mieter','From {n}/{n} the tenant pays','Od {n}/{n} najmoprimac plaća'],['Seit {n}/{n} zahlt der Mieter','Since {n}/{n} the tenant pays','Od {n}/{n} najmoprimac plaća'],['Bis {n}/{n} bleibt es bei','Until {n}/{n} it stays at','Do {n}/{n} ostaje'],['Bis {n}/{n} waren es','Until {n}/{n} it was','Do {n}/{n} bilo je'],
 ['Bitte Monat und Miete eingeben.','Please enter month and rent.','Upiši mjesec i najamninu.'],['Nebenkosten ist keine gültige Zahl.','Utilities is not a valid number.','Režije nisu valjan broj.'],['Gelöscht.','Deleted.','Obrisano.'],
 ['Mieter seit','Tenant since','Najmoprimac od'],['Mieter zieht aus (leer = bleibt)','Tenant moves out (empty = stays)','Najmoprimac se iseljava (prazno = ostaje)'],['Miete und Nebenkosten','Rent and utilities','Najamnina i režije'],['Weitere Angaben','More details','Dodatni podaci']);

/* ===== 1.50.1: „Bei der Porezna gemeldet“ an der Einheit gilt auch für ihre Verträge ===== */
/* Maßgeblich ist die Einheit: ist dort nichts offen, darf auch kein Vertrag mehr offen sein */
function rpoSync(){let n=0;(S.docs||[]).forEach(d=>{if(d.rpo!=='open')return;const u=unitOf(d.unitId);if(u&&u.rpo!=='open'){d.rpo='ok';n++}});return n}
{const _b=bankAfterBoot;bankAfterBoot=function(){try{if(S&&S.units&&rpoSync())save()}catch(e){}return _b.apply(this,arguments)}}

/* ===== 1.51.0: „Wer zahlt was?“ je Einheit, mit „ab wann“ und eingerechnet bei „Was übrig bleibt“ ===== */
/* u.who = [{id,what,by:'mieter'|'rechnung'|'ich',from:'JJJJ-MM-TT'|'',note,fx:Fixkosten-ID,amount,perYear}]
   mieter = zahlt direkt an den Anbieter, rechnung = zahlt dir den echten Betrag zurück, ich = du zahlst.
   Gerechnet wird in ganzen Monaten: ab dem Monat, in dem das Datum liegt. */
const WHO_BY={mieter:['Mieter selbst','wt'],rechnung:['Mieter nach Rechnung','wr'],ich:['Du','wi']};
const whoFm=l=>(l.from||'').slice(0,7),whoKey=l=>cNrm(l.what).trim();
function whoAt(u,ym){const m=new Map();(u.who||[]).filter(l=>whoFm(l)<=ym).sort((a,b)=>(a.from||'').localeCompare(b.from||'')).forEach(l=>m.set(whoKey(l),l));return [...m.values()]}
const whoCover=(u,fid,ym)=>whoAt(u,ym).some(l=>l.by!=='ich'&&l.fx===fid);
function rentedAt(pid,ym){return S.units.filter(u=>u.propertyId===pid&&!u.own&&(!u.end||u.end>=ym)&&rentAt(u,ym)>0)}
function fxVirt(pid,ym){const out=[];S.units.filter(u=>u.propertyId===pid&&!u.own&&(!u.end||u.end>=RH_CM())).forEach(u=>whoAt(u,ym).forEach(l=>{if(l.by==='ich'&&+l.amount>0&&!(l.fx&&(S.fixcosts||[]).some(f=>f.id===l.fx)))out.push({u,l,amount:+l.amount,perYear:+l.perYear||12})}));return out}
/* Anteil einer Fixkostenzeile, den du im Monat ym noch selbst trägst */
function fxShare(f,ym,U){if(f.unitId){const u=unitOf(f.unitId);return u&&whoCover(u,f.id,ym)?0:1}return U.length?U.filter(u=>!whoCover(u,f.id,ym)).length/U.length:1}
function fxYear(pid,ym){ym=ym||RH_CM();const U=rentedAt(pid,ym);return (S.fixcosts||[]).filter(f=>f.propertyId===pid&&fxOn(f,ym)).reduce((s,f)=>s+f.amount*f.perYear*fxShare(f,ym,U),0)+fxVirt(pid,ym).reduce((s,v)=>s+v.amount*v.perYear,0)}
{const _fl=fxLbl;fxLbl=function(f){let h=_fl.apply(this,arguments);try{const cm=RH_CM(),L=S.units.filter(u=>u.propertyId===f.propertyId).map(u=>{const l=(u.who||[]).filter(x=>x.fx===f.id&&x.by!=='ich').sort((a,b)=>(a.from||'').localeCompare(b.from||''))[0];return l?{u,l}:null}).filter(Boolean);
  L.forEach(({u,l})=>{h+=' · <span class="pos">'+(whoFm(l)>cm?'ab '+mfmt(whoFm(l))+' ':'')+'zahlt '+(f.unitId||S.units.filter(x=>x.propertyId===f.propertyId).length===1?'der Mieter':esc(u.name))+'</span>'})}catch(e){}return h}}
const whoPer=l=>+l.perYear===12||!l.perYear?'monatlich':+l.perYear===1?'jährlich':+l.perYear===4?'vierteljährlich':l.perYear+'× im Jahr';
function whoFixRows(pid){const cm=RH_CM();return fxVirt(pid,'9999-12').map(v=>'<button class="erow ebtn" data-act="whoEdit" data-id="'+v.u.id+'" data-w="'+v.l.id+'"><span><b>'+esc(v.l.what)+'</b><small>'+eur(v.amount)+' '+whoPer(v.l)+(whoFm(v.l)>cm?' · ab '+mfmt(whoFm(v.l)):'')+' · nur '+esc(v.u.name)+'</small></span><span class="num">'+eur(Math.round(v.amount*v.perYear))+'<small class="pyr"> im Jahr</small> ›</span></button>').join('')}

/* 1.51.1: Reparaturen, die der Mieter trägt. Grenze steht im Zusatz („bis 200 € pro Reparatur“).
   0 = keine Absprache, Infinity = alle. „Kleine Reparaturen“ ohne Betrag ändert nichts, weil die Grenze fehlt */
const REPA_RE=/reparatur|poprav|repair/;
function repLimOf(l){if(!l||l.by==='ich'||!REPA_RE.test(whoKey(l)))return 0;const m=/(\d[\d.,]*)\s*(?:€|eur)/i.exec(l.note||'')||/(\d[\d.,]*)\s*(?:€|eur)/i.exec(l.what||''),v=m?hrNum(m[1]):NaN;return v>0?v:/klein|sitn|small|minor/.test(whoKey(l))?0:Infinity}
const repLim=(u,ym)=>u?Math.max(0,...whoAt(u,ym).map(repLimOf)):0;
/* 1.51.2: Jedes Kalenderjahr trägt nur seine eigenen Reparaturen, geteilt durch 12. Ein neues Jahr fängt bei 0 an.
   Ob der Mieter eine Reparatur trägt, richtet sich nach dem Monat, in dem sie war. Beträge nach Versicherung. */
function repYear(L,y){return L.filter(x=>(x.date||'').slice(0,4)===y&&!((+x.amount||0)<=repLim(unitOf(x.unitId),x.date.slice(0,7))+0.005))}
const repNet=L=>L.reduce((s,x)=>s+(+x.amount||0)-(+x.ins||0),0);
function repMine(L,ym){return repNet(repYear(L,ym.slice(0,4)))/12}
function repSub(L,ym){const Y=repYear(L,ym.slice(0,4));return Y.length?'<span class="num">'+eur(Math.round(repNet(Y)*100)/100)+'</span> geteilt durch 12'+(Y.some(x=>+x.ins>0)?', nach Versicherung':''):'noch keine eingetragen'}

/* Rechnung für einen bestimmten Monat: Miete, Pauschale, Fixkosten und „Wer zahlt was?“ in genau diesem Monat */
nettoCalc=function(pids,ym){ym=ym||RH_CM();const tr=S.taxRate||{base:.7,rate:.12},rows=[],mo=f=>f.amount*f.perYear/12;
  pids.forEach(pid=>{const U=rentedAt(pid,ym);if(!U.length)return;const FA=(S.fixcosts||[]).filter(f=>f.propertyId===pid&&fxOn(f,ym)),dir=f=>f.unitId&&U.some(u=>u.id===f.unitId),V=fxVirt(pid,ym);
    U.forEach(u=>{const rent=rentAt(u,ym),nk=nkAt(u,ym),own=FA.filter(f=>f.unitId===u.id&&!whoCover(u,f.id,ym)),sh=FA.filter(f=>!dir(f)&&!whoCover(u,f.id,ym)),vi=V.filter(v=>v.u.id===u.id);
      const fd=own.reduce((s,f)=>s+mo(f),0)+vi.reduce((s,v)=>s+v.amount*v.perYear/12,0),fs=sh.reduce((s,f)=>s+mo(f),0)/U.length,fx=fd+fs,b=rent+nk,tx=rent*tr.base*tr.rate,pf=+u.puffer||0;
      rows.push({u,pid,rent,nk,b,fx,fd,fs,nU:U.length,tx,pf,n:b-fx-tx-pf,names:own.map(f=>f.title).concat(vi.map(v=>v.l.what)),gone:whoAt(u,ym).filter(l=>l.by!=='ich'&&l.fx).map(l=>(S.fixcosts||[]).find(f=>f.id===l.fx)).filter(Boolean).map(f=>f.title),own,sh,vi,goneL:whoAt(u,ym).filter(l=>l.by!=='ich'&&l.fx).map(l=>({l,f:(S.fixcosts||[]).find(f=>f.id===l.fx)})).filter(x=>x.f)})})});
  const T=k=>rows.reduce((s,r)=>s+r[k],0),rep=repMine((S.repairs||[]).filter(r=>pids.includes(r.propertyId)),ym);
  return {rows,tr,b:T('b'),fx:T('fx'),tx:T('tx'),pf:T('pf'),n:T('n'),rep}};
/* Monate, ab denen sich an der Rechnung dieser Einheit etwas ändert */
function moneySteps(u){const cm=RH_CM(),M=new Set();rentRows(u).forEach(r=>M.add(r.from));(u.who||[]).forEach(l=>{if(l.fx||(l.by==='ich'&&+l.amount>0))M.add(whoFm(l));else if(repLimOf(l)>0)M.add(whoFm(l))});
  (S.fixcosts||[]).filter(f=>f.propertyId===u.propertyId&&(!f.unitId||f.unitId===u.id)).forEach(f=>{if(f.from)M.add(f.from);if(f.to)M.add(addMonth(f.to,1))});
  if(repMine((S.repairs||[]).filter(x=>x.unitId===u.id),cm)>0.004)M.add((+cm.slice(0,4)+1)+'-01');
  return [cm].concat([...M].filter(m=>m&&m>cm&&(!u.end||m<=u.end)).sort())}
var MONEY_YM={};
unitMoney=function(u){const C=moneySteps(u).map(ym=>({ym,c:nettoCalc([u.propertyId],ym)})).map(x=>({ym:x.ym,c:x.c,r:x.c.rows.find(r=>r.u.id===u.id)})).filter(x=>x.r);if(!C.length)return '';const cm=RH_CM();
  const cur=C.find(x=>x.ym===MONEY_YM[u.id])||C[0],r=cur.r,c=cur.c,later=cur.ym>cm;
  const pc=v=>String(Math.round(v*1000)/10).replace('.',',')+' %',m=v=>(v>0.004?'− ':'')+eur(Math.round(v*100)/100);
  const line=(t,v,cl,act)=>(act?'<button class="kv kvb'+(cl?' '+cl:'')+'" data-act="'+act+'" data-id="'+u.propertyId+'">':'<div class="kv'+(cl?' '+cl:'')+'">')+'<span>'+t+'</span><b class="num">'+v+'</b>'+(act?'</button>':'</div>');
  const fold=(key,t,sub,v,det)=>{const on=!!(MONEY_OPEN[u.id]||{})[key];return '<button class="kv kvb mdx'+(on?' on':'')+'" data-act="moneyOpen" data-id="'+u.id+'" data-v="'+key+'" aria-expanded="'+on+'"><span>'+t+' <i class="mdc" aria-hidden="true">›</i>'+(on?'':sub)+'</span><b class="num">'+v+'</b></button>'+(on?'<div class="mdet">'+det()+'</div>':'')};
  const RL=(S.repairs||[]).filter(x=>x.unitId===u.id),rep=repMine(RL,cur.ym),lim=repLim(u,cur.ym);
  const fxs=r.names.map(esc).concat(r.fs>0.005?[r.nU>1?'Anteil 1/'+r.nU+' der übrigen':'übrige Fixkosten']:[]).join(', ');
  const tabs=C.length>1?'<div class="mstep" role="tablist">'+C.map(x=>'<button role="tab" data-act="moneyYm" data-id="'+u.id+'" data-v="'+x.ym+'"'+(x===cur?' class="on" aria-selected="true"':'')+'><span>'+(x.ym===cm?'Jetzt':'Ab '+mfmt(x.ym))+'</span><b class="num">'+eur(Math.round(x.r.n-repMine(RL,x.ym)))+'</b></button>').join('')+'</div>':'';
  return '<div class="h2row" style="margin-top:10px"><h3>Was übrig bleibt</h3></div>'+tabs+'<div class="kvs unet">'
    +line('Miete',eur(r.rent))+(r.nk>0?line('Nebenkosten-Pauschale',eur(r.nk)):'')
    +fold('fix','Fixe Režije',(fxs?'<small>'+fxs+'</small>':'')+(r.gone.length?'<small class="pos">Zahlt der Mieter: '+r.gone.map(esc).join(', ')+'</small>':''),m(r.fx),()=>moneyFix(u,r))
    +fold('tax','Porez '+pc(c.tr.rate)+' von '+pc(c.tr.base)+' der Miete','',m(r.tx),()=>moneyTax(r,c.tr,pc))
    +line('Rücklage',r.pf?m(r.pf):'–')
    +line('Gewinn im Monat',eur(Math.round(r.n*100)/100),'tot')
    +fold('rep','Reparaturen '+cur.ym.slice(0,4),'<small>'+repSub(RL,cur.ym)+'</small>'+(lim>0?'<small class="pos">'+(lim===Infinity?'Zahlt der Mieter':'Zahlt der Mieter: bis '+eur(lim)+' pro Reparatur')+'</small>':''),rep?m(rep):'–',()=>moneyRep(RL,cur.ym,rep))
    +line('Nach Reparaturen',eur(Math.round((r.n-rep)*100)/100),'tot')
    +line('Im Jahr',eur(Math.round((r.n-rep)*12)))+'</div>'
    +(r.nk>0&&r.fx<r.nk-0.5?'<div class="tip"><p>In der Pauschale von <span class="num">'+eur(r.nk)+'</span> stecken Kosten, die du davon bezahlst, zum Beispiel Wasser. Eingetragen sind bisher <span class="num">'+eur(Math.round(r.fx*100)/100)+'</span> im Monat. Trag den Rest unter „Wer zahlt was?“ mit „Ich zahle“ ein, sonst ist der Gewinn zu hoch.</p></div>':'')};

/* Block in der Einheit */
function whoCtrDoc(u){return (S.docs||[]).filter(d=>d.unitId===u.id&&!d.pastId&&isCtrDoc(d)&&/pdf|word|opendocument/i.test(d.type||'pdf')).sort((a,b)=>(b.cs||b.date||'').localeCompare(a.cs||a.date||''))[0]||null}
function whoRow(u,l){const by=WHO_BY[l.by]||WHO_BY.mieter,amt=l.by==='ich'&&+l.amount>0?'<span class="num">'+eur(+l.amount)+'</span> '+whoPer(l):'';
  return '<button class="wzrow" data-act="whoEdit" data-id="'+u.id+'" data-w="'+l.id+'"><span class="rl"><b>'+esc(l.what)+'</b>'+(amt||l.note?'<small>'+amt+(amt&&l.note?' · ':'')+esc(l.note||'')+'</small>':'')+'</span><span class="wby '+by[1]+'">'+by[0]+'</span></button>'}
function whoBox(u){if(u.own)return '';const cm=RH_CM(),W=u.who||[],R=rentRows(u),flat=(r,i)=>'<button class="wzrow" data-act="rentEdit" data-id="'+u.id+'" data-i="'+i+'"><span class="rl"><b>Nebenkosten-Pauschale</b><small><span class="num">'+eur(+r.nk)+'</span> monatlich, mit der Miete</small></span><span class="wby wt">Mieter an dich</span></button>';
  const ci=rentCurI(R),now=(ci>=0&&+R[ci].nk>0&&(!R[ci].from||R[ci].from<=cm)?flat(R[ci],ci):'')+whoAt(u,cm).map(l=>whoRow(u,l)).join('');
  const F=new Map();const put=(m,h,d)=>{const x=F.get(m)||{h:'',d:''};x.h+=h;if(d&&(!x.d||d<x.d))x.d=d;F.set(m,x)};
  R.forEach((r,i)=>{if(r.from>cm&&+r.nk>0)put(r.from,flat(r,i),'')});W.filter(l=>whoFm(l)>cm).sort((a,b)=>a.from.localeCompare(b.from)).forEach(l=>put(whoFm(l),whoRow(u,l),l.from));
  const soon=[...F.keys()].sort().map(m=>'<div class="wgrp soon"><h4>Ab '+(F.get(m).d?dfmt(F.get(m).d):mfmt(m))+'</h4>'+F.get(m).h+'</div>').join('');
  const act=new Set(whoAt(u,cm).map(l=>l.id)),old=W.filter(l=>whoFm(l)<=cm&&!act.has(l.id));
  return '<section class="rbx wbx"><h3>Wer zahlt was?</h3>'+(now?'<div class="wgrp"><h4>Jetzt</h4>'+now+'</div>':'')+soon
    +(now||soon?'':'<p class="hint">Hier steht, welche Kosten dein Mieter selbst trägt und welche du zahlst. Das zählt dann auch bei „Was übrig bleibt“.</p>')
    +'<div class="wbtn"><button data-act="whoNew" data-id="'+u.id+'">+ Eintragen</button>'+(whoCtrDoc(u)?'<button data-act="whoScan" data-id="'+u.id+'">Aus dem Vertrag lesen</button>':'')+'</div>'
    +(old.length?'<details><summary>Früher ('+old.length+')</summary><div class="wgrp">'+old.map(l=>whoRow(u,l)).join('')+'</div></details>':'')+'</section>'}
/* Vorschlag für „ab wann“: der nächste Vertrag oder die nächste Miete, sonst leer */
function whoFrom0(u){const T=todayISO(),d=(S.docs||[]).filter(x=>x.unitId===u.id&&!x.pastId&&x.cs>T).map(x=>x.cs).sort()[0];if(d)return d;const r=rentRows(u).find(x=>x.from>RH_CM());return r?r.from+'-01':''}
const WHO_LIST=['Müllabfuhr','Strom','Wasser','Gas','Heizung','Internet / TV','Klima-Service','Kleine Reparaturen','Komunalna naknada','Pričuva'];
/* Vorschläge in der eingestellten Sprache zeigen, gespeichert wird immer der deutsche Name (den erkennt die App überall) */
const whoT=x=>WHO_LIST.includes(x)?tr(x):x,whoD=t=>WHO_LIST.find(x=>tr(x)===t)||t;
/* passende Fixkostenzeile zu einem Namen */
function whoFx(u,what){const t=cNrm(what),re=(COST_K.find(([k,l,r])=>r.test(t)||cNrm(l)===t)||[])[2]||(/klima/.test(t)?/klima/:null),L=(S.fixcosts||[]).filter(f=>f.propertyId===u.propertyId&&(!f.unitId||f.unitId===u.id));
  const h=L.filter(f=>{const x=cNrm(f.title);return re?re.test(x):t.length>3&&(x.includes(t)||t.includes(x))});return (h.find(f=>f.unitId===u.id)||h[0]||{}).id||''}
function whoDlg(uid0,wid){const u=unitOf(uid0);if(!u)return;const l=wid?(u.who||[]).find(x=>x.id===wid):{what:'',by:'mieter',from:whoFrom0(u),note:'',fx:'',amount:'',perYear:12};if(!l)return;
  const FX=(S.fixcosts||[]).filter(f=>f.propertyId===u.propertyId&&(!f.unitId||f.unitId===u.id)),opt=(v,t,h)=>'<label class="mgr"><input type="radio" name="wby" value="'+v+'"'+(l.by===v?' checked':'')+'><span class="it"><strong>'+t+'</strong><small>'+h+'</small></span></label>';
  modal('<div class="mhead"><div><h3>'+(wid?'Kosten ändern':'Wer zahlt was?')+'</h3><small>'+esc(unitLabel(u))+(u.tenant?' · '+esc(u.tenant):'')+'</small></div><button class="ic" data-act="rentBack" data-id="'+u.id+'" aria-label="Schließen">×</button></div>'
    +'<label>Welche Kosten?<input id="f-ww" list="f-wl" value="'+esc(whoT(l.what))+'" placeholder="z. B. Müllabfuhr"><datalist id="f-wl">'+WHO_LIST.map(x=>'<option value="'+esc(whoT(x))+'">').join('')+'</datalist></label>'
    +'<fieldset class="wfs"><legend>Wer zahlt?</legend>'+opt('mieter','Mieter selbst','Er zahlt direkt an den Anbieter.')+opt('rechnung','Mieter nach Rechnung','Du zahlst zuerst, er gibt dir den echten Betrag zurück.')+opt('ich','Ich zahle','Zählt als deine Ausgabe.')+'</fieldset>'
    +'<label>Ab wann?<input type="date" id="f-wf" value="'+esc(l.from||'')+'"><small class="hint">Bis dahin bleibt alles wie bisher. Leer = gilt schon jetzt.</small></label>'
    +'<div id="f-wx"'+(FX.length?'':' hidden')+'><label><span id="f-wxl"></span><select id="f-wfx"><option value="">Keine davon</option>'+FX.map(f=>'<option value="'+f.id+'"'+sel(l.fx===f.id)+'>'+esc(f.title)+' · '+eur(f.amount)+' '+whoPer(f)+'</option>').join('')+'</select></label></div>'
    +'<div class="grid2" id="f-wa"><label>Betrag (€)<input id="f-wm" inputmode="decimal" value="'+(+l.amount?String(l.amount).replace('.',','):'')+'"></label><label>Wie oft<select id="f-wp">'+[[12,'monatlich'],[4,'vierteljährlich'],[1,'jährlich']].map(x=>'<option value="'+x[0]+'"'+sel((+l.perYear||12)===x[0])+'>'+x[1]+'</option>').join('')+'</select></label></div>'
    +'<label>Zusatz (optional)<input id="f-wn" value="'+esc(l.note||'')+'" placeholder="z. B. bis 200 € pro Reparatur"></label><div class="rsum" id="wsum" aria-live="polite"></div>'
    +'<div class="mact">'+(wid?'<button class="danger" data-act="whoDel" data-id="'+u.id+'" data-w="'+wid+'">Löschen</button>':'')+'<button data-act="rentBack" data-id="'+u.id+'">Abbrechen</button><button class="primary" data-act="whoSave" data-id="'+u.id+'" data-w="'+(wid||'')+'">Speichern</button></div>');
  whoDlg.hand=!!wid;whoPrev()}
function whoIn(){const n=($('#f-wm').value||'').trim(),by=(document.querySelector('[name="wby"]:checked')||{}).value||'mieter',o={what:whoD($('#f-ww').value.trim()),by,from:$('#f-wf').value||'',note:$('#f-wn').value.trim(),fx:$('#f-wfx').value||''};
  o.amount=by==='ich'&&!o.fx&&n!==''?parseDE(n):0;o.perYear=+$('#f-wp').value||12;return o}
function whoPrev(){const b=$('#modal [data-act="whoSave"]'),u=b&&unitOf(b.dataset.id),el=$('#wsum');if(!u||!el)return;let v=whoIn();
  if(!whoDlg.hand){const g=whoFx(u,v.what);if(g!==v.fx){$('#f-wfx').value=g;v=whoIn()}}
  $('#f-wxl').textContent=v.by==='ich'?'Steht das schon bei deinen Fixkosten?':'Was fällt dafür bei deinen Fixkosten weg?';$('#f-wa').hidden=v.by!=='ich'||!!v.fx;
  const f=(S.fixcosts||[]).find(x=>x.id===v.fx),w=v.from?'Ab '+mfmt(v.from.slice(0,7)):'Ab sofort',am=x=>'<b class="num">'+eur(Math.round(x.amount*x.perYear/12*100)/100)+'</b>';
  let h='';if(v.what){if(v.by!=='ich')h=f?'<p>'+w+' fällt bei dir weg</p>'+am(f)+'<p>im Monat</p>':REPA_RE.test(cNrm(v.what))?(()=>{const q=repLimOf(v);return q===Infinity?'<p>'+w+' zählen Reparaturen nicht mehr bei dir.</p>':q>0?'<p>'+w+' zählen Reparaturen nicht mehr bei dir, bis</p><b class="num">'+eur(q)+'</b><p>pro Reparatur. Teurere zählen ganz bei dir.</p>':'<p>Trag bei „Zusatz“ die Grenze ein, zum Beispiel „bis 200 €“. Ohne Betrag ändert sich an deiner Rechnung nichts.</p>'})():'<p>Nur zur Übersicht. An deiner Rechnung ändert sich nichts.</p>';else h=f?'<p>Zählt schon über deine Fixkosten, also nicht doppelt.</p>':v.amount>0?'<p>'+w+' zählt als deine Ausgabe</p>'+am(v)+'<p>im Monat</p>':'<p>Ohne Betrag nur zur Übersicht.</p>'}
  el.hidden=!h;el.innerHTML=h}
document.addEventListener('input',e=>{const t=e.target;if(!t||!$('#wsum'))return;if(t.id==='f-wfx')whoDlg.hand=true;if(/^f-w/.test(t.id)||t.name==='wby')whoPrev()});
/* Vorschläge aus dem Vertrag */
function whoParse(text,costs){const T=cNrm(text),out=[],add=(what,by,note)=>{if(!out.some(x=>x.what===what))out.push({what,by,note:note||''})};
  (costs||[]).forEach(k=>{const c=COST_K.find(x=>x[0]===k);if(c)add(c[1],'mieter')});
  const act='(?:po\\s+stvarn\\w*\\s+tro[sš]k\\w*|prema\\s+(?:ocitanj|potros)\\w*|po\\s+brojil\\w*|nach\\s+(?:tatsachlichem\\s+)?verbrauch|actual\\s+(?:cost|consumption))';
  [['strom','Strom'],['wasser','Wasser'],['gas','Gas'],['heizung','Heizung']].forEach(([k,l])=>{const re=COST_K.find(x=>x[0]===k)[2].source;if(new RegExp('(?:'+re+')[^.;]{0,90}?'+act).test(T))add(l,'rechnung','nach Verbrauch')});
  T.split(/[.;](?=\s)/).forEach(z=>{if(/klim\w*/.test(z)&&/servis\w*|wartung\w*|service/.test(z)&&C_TEN.test(z)&&/o\s+svom\s+trosku|na\s+svoj\s+trosak|snosi|auf\s+(?:eigene|seine)\s+kosten|tragt|own\s+(?:cost|expense)/.test(z)&&!/najmodavac\s+snosi|vermieter\s+tragt/.test(z))add('Klima-Service','mieter',/jednom\s+godisnje|einmal\s+(?:im\s+jahr|jahrlich)|once\s+a\s+year/.test(z)?'1× im Jahr':'')});
  let m=/(?:sitn\w*\s+poprav\w*|klein\w*\s*reparatur\w*|minor\s+repairs?)[\s\S]{0,320}?(?:ne\s+prelazi|bis(?:\s+zu)?|hochstens|not\s+exceed\w*)\s+(?:eur\s*)?(\d[\d.,]*)\s*(?:€|eur)/.exec(T);
  if(m&&C_TEN.test(m[0]))add('Kleine Reparaturen','mieter','bis '+eur(hrNum(m[1]))+' pro Reparatur');
  return out}
{const _cp=ctrParse;ctrParse=function(text){const o=_cp.apply(this,arguments);try{const w=whoParse(text,o.costs);if(w.length)o.who=w}catch(e){}return o}}
var WHO_SUG=null;
/* ersetzt die alte Abfrage „Kosten, die laut Vertrag der Mieter zahlt“ (setzte nur ein Ende bei den Fixkosten) */
ctrFxProps=function(u,o){if(!u||!o)return [];const L=o.who||(o.costs||[]).map(k=>{const c=COST_K.find(x=>x[0]===k);return c?{what:c[1],by:'mieter',note:''}:null}).filter(Boolean),from=o.start||'';
  return L.filter(x=>!(u.who||[]).some(w=>whoKey(w)===whoKey(x)&&w.by===x.by)).map(x=>Object.assign({uid:u.id,from,fx:whoFx(u,x.what)},x))};
fxPropHtml=function(P){WHO_SUG=P;if(!P.length)return '';return '<div class="ctrb"><b>Wer zahlt was? Laut Vertrag</b><small>Angehakt wird es '+(P[0].from?'ab '+dfmt(P[0].from):'ab sofort')+' bei der Einheit eingetragen.</small>'+P.map((x,i)=>{const f=(S.fixcosts||[]).find(y=>y.id===x.fx);return '<label class="mgr"><input type="checkbox" data-whos="'+i+'" checked><span class="it"><strong>'+esc(x.what)+': '+WHO_BY[x.by][0]+'</strong><small>'+[esc(x.note),f?esc(f.title)+' ('+eur(f.amount)+') fällt dann bei dir weg':''].filter(Boolean).join(' · ')+'</small></span></label>'}).join('')+'</div>'};
fxApplyChecked=function(from){let n=0;const P=WHO_SUG||[];document.querySelectorAll('#modal [data-whos]').forEach(c=>{const x=P[+c.dataset.whos],u=x&&unitOf(x.uid);if(!c.checked||!u)return;(u.who=u.who||[]).push({id:uid(),what:x.what,by:x.by,from:from!=null?from:x.from,note:x.note,fx:x.fx,amount:0,perYear:12});n++});WHO_SUG=null;return n};
async function whoScan(uid0){const u=unitOf(uid0),d=u&&whoCtrDoc(u);if(!d)return;toast('Vertrag wird gelesen …',15000);let o={};
  try{const t=await anyText(new File([await docGet(d.id)],d.name||'v.pdf',{type:d.type||'application/pdf'}));o=ctrParse(t)}catch(e){toast(e&&e.code==='NOT_FOUND'?'Datei nicht gefunden. Sie liegt evtl. nur auf einem anderen Gerät.':'Der Vertrag konnte nicht gelesen werden.');return}
  o.start=o.start||d.cs||'';const P=ctrFxProps(u,o);$('#toast').hidden=true;
  if(!P.length){toast('Im Vertrag wurde nichts Neues gefunden. Du kannst es mit „+ Eintragen“ selbst anlegen.');return}
  modal('<div class="mhead"><div><h3>Aus dem Vertrag gelesen</h3><small>'+esc(d.title||d.name)+'</small></div><button class="ic" data-act="rentBack" data-id="'+u.id+'" aria-label="Schließen">×</button></div><label>Ab wann?<input type="date" id="f-wsf" value="'+esc(o.start)+'"></label>'+fxPropHtml(P).replace(/<small>Angehakt[^<]*<\/small>/,'<small>Haken weg bei allem, was nicht stimmt.</small>')
    +'<div class="mact"><button data-act="rentBack" data-id="'+u.id+'">Abbrechen</button><button class="primary" data-act="whoTake" data-id="'+u.id+'">Übernehmen</button></div>')}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act^="who"],[data-act="moneyYm"]');if(!b)return;const a=b.dataset.act,u=unitOf(b.dataset.id);if(!u)return;e.preventDefault();e.stopPropagation();
  const back=()=>{save();closeModal();render()};
  if(a==='moneyYm'){MONEY_YM[u.id]=b.dataset.v;const bx=$('#modal .mbox'),y=bx?bx.scrollTop:0;unitDetail(u.id);const n=$('#modal .mbox');if(n)n.scrollTop=y;return}
  if(a==='whoNew')return whoDlg(u.id);if(a==='whoEdit')return whoDlg(u.id,b.dataset.w);if(a==='whoScan')return whoScan(u.id);
  if(a==='whoTake'){const n=fxApplyChecked($('#f-wsf').value||'');back();toast(n?(n===1?'1 Eintrag übernommen.':n+' Einträge übernommen.'):'Nichts übernommen.');return}
  if(a==='whoDel'){const w=(u.who||[]).find(x=>x.id===b.dataset.w);if(w)ask('Eintrag „'+w.what+'“ löschen?','Löschen',()=>{u.who=u.who.filter(x=>x.id!==w.id);save();render();toast('Gelöscht.')});return}
  if(a==='whoSave'){const v=whoIn();if(!v.what){toast('Bitte eintragen, um welche Kosten es geht.');return}if(isNaN(v.amount)||v.amount<0){toast('Betrag ist keine gültige Zahl.');return}
    if((u.who||[]).some(x=>x.id!==b.dataset.w&&whoKey(x)===whoKey(v)&&whoFm(x)===whoFm(v))){toast('„'+v.what+'“ gibt es ab diesem Monat schon.');return}
    const l=b.dataset.w&&(u.who||[]).find(x=>x.id===b.dataset.w);if(l)Object.assign(l,v);else(u.who=u.who||[]).push(Object.assign({id:uid()},v));back();toast('Gespeichert.')}},true);
/* neuer Mieter: die Absprachen des alten gelten nicht mehr */
{const _ca=ctrApply;ctrApply=function(unitId){const u=unitOf(unitId),n0=u?(u.past||[]).length:0,w0=u&&u.who?u.who.length:0,r=_ca.apply(this,arguments);try{if(u&&w0&&(u.past||[]).length>n0)u.who=u.who.slice(w0)}catch(e){}return r}}
I18N.push(['Wer zahlt was?','Who pays what?','Tko što plaća?'],['Mieter selbst','Tenant directly','Najmoprimac sam'],['Mieter nach Rechnung','Tenant per bill','Najmoprimac po računu'],['Mieter an dich','Tenant to you','Najmoprimac tebi'],['Du','You','Ti'],['Ich zahle','I pay','Ja plaćam'],['Nebenkosten-Pauschale','Utilities flat rate','Paušal za režije'],['monatlich, mit der Miete','monthly, with the rent','mjesečno, uz najamninu'],
 ['Hier steht, welche Kosten dein Mieter selbst trägt und welche du zahlst. Das zählt dann auch bei „Was übrig bleibt“.','This shows which costs your tenant covers and which you pay. It also counts in “What is left”.','Ovdje stoji koje troškove snosi najmoprimac, a koje ti. To se računa i u „Što ostaje”.'],['+ Eintragen','+ Add','+ Upiši'],['Aus dem Vertrag lesen','Read from contract','Pročitaj iz ugovora'],['Früher ({n})','Earlier ({n})','Ranije ({n})'],
 ['Kosten ändern','Change cost','Promijeni trošak'],['Welche Kosten?','Which cost?','Koji trošak?'],['Wer zahlt?','Who pays?','Tko plaća?'],['Er zahlt direkt an den Anbieter.','They pay the provider directly.','Plaća izravno pružatelju usluge.'],['Du zahlst zuerst, er gibt dir den echten Betrag zurück.','You pay first, they refund the actual amount.','Ti prvo platiš, on ti vraća stvarni iznos.'],['Zählt als deine Ausgabe.','Counts as your expense.','Računa se kao tvoj trošak.'],
 ['Ab wann?','From when?','Od kada?'],['Bis dahin bleibt alles wie bisher. Leer = gilt schon jetzt.','Until then everything stays as it is. Empty = applies now.','Do tada sve ostaje kako jest. Prazno = vrijedi odmah.'],['Keine davon','None of these','Ništa od toga'],['Steht das schon bei deinen Fixkosten?','Is this already in your fixed costs?','Je li to već u tvojim fiksnim troškovima?'],['Was fällt dafür bei deinen Fixkosten weg?','Which fixed cost does this replace?','Što zbog toga otpada iz tvojih fiksnih troškova?'],
 ['Zusatz (optional)','Note (optional)','Dodatak (neobavezno)'],['Ab {n}/{n} fällt bei dir weg','From {n}/{n} you no longer pay','Od {n}/{n} ti otpada'],['Ab sofort fällt bei dir weg','From now you no longer pay','Odmah ti otpada'],['Ab {n}/{n} zählt als deine Ausgabe','From {n}/{n} counts as your expense','Od {n}/{n} računa se kao tvoj trošak'],['Ab sofort zählt als deine Ausgabe','Counts as your expense from now','Odmah se računa kao tvoj trošak'],['im Monat','per month','mjesečno'],
 ['Nur zur Übersicht. An deiner Rechnung ändert sich nichts.','For information only. Your calculation does not change.','Samo za pregled. Tvoj izračun se ne mijenja.'],['Zählt schon über deine Fixkosten, also nicht doppelt.','Already counted in your fixed costs, so not twice.','Već se računa u fiksnim troškovima, ne duplo.'],['Ohne Betrag nur zur Übersicht.','Without an amount, for information only.','Bez iznosa samo za pregled.'],
 ['Wer zahlt was? Laut Vertrag','Who pays what? As per contract','Tko što plaća? Prema ugovoru'],['Haken weg bei allem, was nicht stimmt.','Untick anything that is wrong.','Makni kvačicu gdje nije točno.'],['Aus dem Vertrag gelesen','Read from the contract','Pročitano iz ugovora'],['Übernehmen','Apply','Preuzmi'],['Vertrag wird gelesen …','Reading contract …','Čitam ugovor …'],
 ['Bitte eintragen, um welche Kosten es geht.','Please enter which cost this is.','Upiši o kojem se trošku radi.'],['Betrag ist keine gültige Zahl.','Amount is not a valid number.','Iznos nije valjan broj.'],['Der Vertrag konnte nicht gelesen werden.','The contract could not be read.','Ugovor se nije mogao pročitati.'],['Im Vertrag wurde nichts Neues gefunden. Du kannst es mit „+ Eintragen“ selbst anlegen.','Nothing new was found in the contract. You can add it yourself with “+ Add”.','U ugovoru nije pronađeno ništa novo. Možeš sam upisati s „+ Upiši”.']);
I18N.push(['Ab {n}','From {n}','Od {n}'],['nach Verbrauch','by consumption','po potrošnji'],['Kleine Reparaturen','Small repairs','Sitni popravci'],['Kleine Reparaturen: Mieter selbst','Small repairs: tenant directly','Sitni popravci: najmoprimac sam'],['bis {n} pro Reparatur','up to {n} per repair','do {n} po popravku'],['übrige Fixkosten','other fixed costs','ostali fiksni troškovi'],['im Jahr','per year','godišnje'],['Fixe Režije','Fixed costs','Fiksne režije'],['zahlt der Mieter','paid by tenant','plaća najmoprimac'],['ab {n}/{n} zahlt der Mieter','from {n}/{n} paid by tenant','od {n}/{n} plaća najmoprimac'],['In der Pauschale von','The flat rate of','U paušalu od'],['stecken Kosten, die du davon bezahlst, zum Beispiel Wasser. Eingetragen sind bisher','includes costs you pay from it, for example water. Entered so far:','su troškovi koje ti iz toga plaćaš, na primjer voda. Dosad upisano:'],['im Monat. Trag den Rest unter „Wer zahlt was?“ mit „Ich zahle“ ein, sonst ist der Gewinn zu hoch.','per month. Add the rest under “Who pays what?” with “I pay”, otherwise the profit is too high.','mjesečno. Ostatak upiši pod „Tko što plaća?” s „Ja plaćam”, inače je dobit previsoka.']);
I18N.push(['Zahlt der Mieter: bis {n} pro Reparatur','Paid by tenant: up to {n} per repair','Plaća najmoprimac: do {n} po popravku'],['Zahlt der Mieter','Paid by tenant','Plaća najmoprimac'],['Ab {n}/{n} zählen Reparaturen nicht mehr bei dir, bis','From {n}/{n} repairs no longer count for you, up to','Od {n}/{n} popravci se više ne računaju tebi, do'],['pro Reparatur. Teurere zählen ganz bei dir.','per repair. More expensive ones count fully for you.','po popravku. Skuplji se u cijelosti računaju tebi.'],['Trag bei „Zusatz“ die Grenze ein, zum Beispiel „bis 200 €“. Ohne Betrag ändert sich an deiner Rechnung nichts.','Enter the limit under “Note”, for example “up to 200 €”. Without an amount your calculation does not change.','Pod „Dodatak” upiši granicu, na primjer „do 200 €”. Bez iznosa se tvoj izračun ne mijenja.']);
I18N.push(['Reparaturen {n}','Repairs {n}','Popravci {n}'],['geteilt durch 12','divided by 12','podijeljeno s 12'],['geteilt durch 12, nach Versicherung','divided by 12, after insurance','podijeljeno s 12, nakon osiguranja'],['noch keine eingetragen','none entered yet','još ništa upisano'],['(noch keine eingetragen)','(none entered yet)','(još ništa upisano)'],['geteilt durch 12)','divided by 12)','podijeljeno s 12)'],['geteilt durch 12, nach Versicherung)','divided by 12, after insurance)','podijeljeno s 12, nakon osiguranja)']);

/* ===== 1.51.3: Fixe Režije, Porez und Reparaturen klappen auf und zeigen, woraus die Summe besteht ===== */
var MONEY_OPEN={};
const mdNum=v=>'<span class="num">'+eur(Math.round(v*100)/100)+'</span>';
function fxHow(a,per,n){per=+per||12;return per===12?(n>1?mdNum(a)+' im Monat, davon 1/'+n:'jeden Monat'):(per===1?mdNum(a)+' im Jahr, geteilt durch 12':per===4?mdNum(a)+' im Quartal, geteilt durch 3':mdNum(a)+', '+per+'× im Jahr')+(n>1?', davon 1/'+n:'')}
const mdRow=(act,t,sub,v,cl)=>(act?'<button class="mdr'+(cl?' '+cl:'')+'" '+act+'>':'<div class="mdr'+(cl?' '+cl:'')+'">')+'<span>'+t+(sub?'<small>'+sub+'</small>':'')+'</span><b class="num">'+v+'</b>'+(act?'</button>':'</div>');
const mdEur=v=>eur(Math.round(v*100)/100);
function moneyFix(u,r){const mo=(a,p)=>a*(+p||12)/12,ed=f=>'data-act="moneyEdit" data-id="'+u.id+'" data-f="'+f.id+'"',wh=l=>'data-act="whoEdit" data-id="'+u.id+'" data-w="'+l.id+'"';
  const L=r.own.map(f=>mdRow(ed(f),esc(f.title),fxHow(f.amount,f.perYear,1),mdEur(mo(f.amount,f.perYear)))).concat(r.vi.map(v=>mdRow(wh(v.l),esc(v.l.what),fxHow(v.amount,v.perYear,1),mdEur(mo(v.amount,v.perYear)))),r.sh.map(f=>mdRow(ed(f),esc(f.title),fxHow(f.amount,f.perYear,r.nU),mdEur(mo(f.amount,f.perYear)/r.nU))));
  const G=r.goneL.map(({l,f})=>mdRow(wh(l),esc(f.title),'<span class="pos">zahlt der Mieter</span>, sonst '+mdNum(mo(f.amount,f.perYear)/(f.unitId?1:r.nU))+' im Monat',eur(0),'gone'));
  if(!L.length&&!G.length)return '<p>Noch keine Fixkosten eingetragen. Das machst du in der Objekt-Akte unter „Fixe Nebenkosten“.</p>';
  return L.join('')+G.join('')+mdRow('','Zusammen im Monat','',mdEur(r.fx),'sum')+'<p>Zum Ändern eine Zeile antippen.</p>'}
function moneyTax(r,tr,pc){return mdRow('','Miete','',mdEur(r.rent))+mdRow('','Davon steuerpflichtig: '+pc(tr.base),'',mdEur(r.rent*tr.base))+mdRow('','Darauf Steuer: '+pc(tr.rate),'',mdEur(r.tx),'sum')+(r.nk>0?'<p>Auf die Nebenkosten rechnet die App keine Steuer.</p>':'')+'<button class="small" data-act="moneyTaxEd" data-id="'+r.u.id+'">Steuersatz ändern</button>'}
function moneyRep(RL,ym,rep){const y=ym.slice(0,4),A=RL.filter(x=>(x.date||'').slice(0,4)===y).sort((a,b)=>b.date.localeCompare(a.date)),M=new Set(repYear(RL,y));if(!A.length)return '<p>Für '+y+' ist noch keine Reparatur eingetragen.</p>';
  return A.map(x=>{const mine=M.has(x),ins=+x.ins||0;return mdRow('data-act="moneyRepEd" data-id="'+x.unitId+'" data-r="'+x.id+'"',esc(x.title),esc(monthLabel(x.date.slice(0,7)))+(mine?(ins>0?', '+mdNum(+x.amount||0)+' minus '+mdNum(ins)+' von der Versicherung':''):', <span class="pos">zahlt der Mieter</span>'),mine?mdEur((+x.amount||0)-ins):eur(0),mine?'':'gone')}).join('')
    +mdRow('','Zusammen '+y,'',mdEur(repNet([...M])),'sum')+mdRow('','Im Monat, geteilt durch 12','',mdEur(rep),'sum')}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act="moneyOpen"],[data-act="moneyEdit"],[data-act="moneyTaxEd"],[data-act="moneyRepEd"]');if(!b)return;const a=b.dataset.act,u=unitOf(b.dataset.id);if(!u)return;e.preventDefault();e.stopPropagation();
  if(a==='moneyOpen'){const o=MONEY_OPEN[u.id]=MONEY_OPEN[u.id]||{};o[b.dataset.v]=!o[b.dataset.v];unitDetail(u.id);const n=$('#modal [data-act="moneyOpen"][data-v="'+b.dataset.v+'"]');if(n)n.focus({preventScroll:true});return}
  if(a==='moneyEdit'){const f=(S.fixcosts||[]).find(x=>x.id===b.dataset.f);if(f)fixDlg(f.propertyId,f.id)}else if(a==='moneyTaxEd')taxDlg();else{const r=(S.repairs||[]).find(x=>x.id===b.dataset.r);if(r){ui.akteProp=r.propertyId;repDlg(r.id,{back:1})}}},true);
I18N.push(['jeden Monat','every month','svaki mjesec'],['im Monat, davon 1/{n}','per month, of which 1/{n}','mjesečno, od toga 1/{n}'],['im Jahr, geteilt durch 12','per year, divided by 12','godišnje, podijeljeno s 12'],['im Jahr, geteilt durch 12, davon 1/{n}','per year, divided by 12, of which 1/{n}','godišnje, podijeljeno s 12, od toga 1/{n}'],['im Quartal, geteilt durch 3','per quarter, divided by 3','kvartalno, podijeljeno s 3'],[', sonst',', otherwise',', inače'],
 ['Zusammen im Monat','Total per month','Ukupno mjesečno'],['Zum Ändern eine Zeile antippen.','Tap a line to change it.','Za promjenu dodirni redak.'],['Noch keine Fixkosten eingetragen. Das machst du in der Objekt-Akte unter „Fixe Nebenkosten“.','No fixed costs entered yet. Add them in the property file under “Fixed running costs”.','Još nema fiksnih troškova. Upiši ih u dosjeu objekta pod „Fiksne režije”.'],
 ['Davon steuerpflichtig: {n}','Of which taxable: {n}','Od toga oporezivo: {n}'],['Darauf Steuer: {n}','Tax on that: {n}','Porez na to: {n}'],['Auf die Nebenkosten rechnet die App keine Steuer.','The app does not calculate tax on the utilities.','Na režije aplikacija ne računa porez.'],['Steuersatz ändern','Change tax rate','Promijeni poreznu stopu'],
 ['Für {n} ist noch keine Reparatur eingetragen.','No repair entered for {n} yet.','Za {n} još nema upisanog popravka.'],['Zusammen {n}','Total {n}','Ukupno {n}'],['Im Monat, geteilt durch 12','Per month, divided by 12','Mjesečno, podijeljeno s 12'],['minus','minus','minus'],['Versicherung','insurance','osiguranje']);

/* ===== 1.52.0: Fenster, die sich beim Zurückgehen neu aufbauen (siehe „Fenster-Ebenen“), und aufgeklappte Bereiche auf den Seiten ===== */
/* Name der Funktion → Kennung des Fensters. Gleiche Kennung = dasselbe Fenster, nur neu gezeichnet */
const WREG={unitDetail:a=>'unit:'+a,clDlg:a=>'cl:'+a,meterDlg:a=>'meter:'+a,accDetail:a=>'acc:'+a,creditDetail:a=>'credit:'+a,loanDlg:a=>'loan:'+a,txDlg:a=>'tx:'+a,blTxDlg:a=>'tx:'+a,payeeDlg:a=>'payee:'+a,
  txListDlg:(k,p,c)=>'list:'+[k,p,c||''].join('|'),fListDlg:a=>'flist:'+a,fTaxDlg:()=>'ftax',freeDlg:()=>'free',nettoDlg:()=>'netto',remAllDlg:()=>'remall',txPairDlg:()=>'pairs',txDupDlg:()=>'txdup',
  wishPlanDlg:()=>'wplan',wishRateDlg:()=>'wrate',wishSrcDlg:a=>'wsrc:'+a,neuDlg:()=>'neu'};
Object.keys(WREG).forEach(n=>{const f=window[n];window[n]=function(){const a=[...arguments],me={k:WREG[n](...a),re:()=>window[n](...a)};WNX=me;try{return f.apply(this,a)}finally{if(WNX===me)WNX=null;const w=winTop();if(w&&w.ry){winScroll(w.ry);w.ry=0}}}});
/* Wird eine Seite nach dem Speichern neu gezeichnet, bleiben aufgeklappte Bereiche offen */
let PGK='';
{const _r=render;render=function(){const c=curTab(),k=[c,c==='immo'?(ui.immo||'miete')+(ui.akteProp||''):c==='geld'?ui.geld:c==='mehr'?mehrSub():''].join('|'),O=k===PGK&&!locked&&!authOpen?detGet($('#root')):null,r=_r.apply(this,arguments);if(O)detSet($('#root'),O);PGK=k;return r}}
I18N.push(['Einkommen\u00ADsteuer','Income tax','Porez na dohodak'],['{n} neu, davon {n} automatisch zugeordnet. {n} war schon da.','{n} new, {n} of them assigned automatically. {n} was already there.','{n} novih, od toga {n} automatski razvrstano. {n} je već postojala.'],['{n} Monat','{n} month','{n} mjesec'],['danach + {n} Monat','then + {n} month','zatim + {n} mjesec'],['Frist {n} Monat','{n} month notice','rok {n} mjesec'],['{n} Buchung','{n} transaction','{n} transakcija'],
 ['{n} Belegfoto ist nur auf diesem Gerät gespeichert und geht dabei verloren.','{n} receipt photo is only on this device and will be lost.','{n} fotografija računa postoji samo na ovom uređaju i bit će izgubljena.'],['{n} Umsatz wartet auf Zuordnung','{n} transaction waiting to be assigned','{n} transakcija čeka na razvrstavanje'],['{n} Umsatz zugeordnet.','{n} transaction assigned.','Razvrstana {n} transakcija.'],['{n} offener Umsatz zugeordnet.','{n} open transaction assigned.','Razvrstana {n} otvorena transakcija.'],
 ['Es passt keine Regel. Bitte von Hand zuordnen.','No rule fits. Please assign by hand.','Nijedno pravilo ne odgovara. Razvrstaj ručno.'],['Regel gespeichert.','Rule saved.','Pravilo spremljeno.'],['{n} Buchung · {n}','{n} transaction · {n}','{n} transakcija · {n}'],
 ['Fixkosten bearbeiten','Edit fixed cost','Uredi fiksni trošak'],['Gerät bearbeiten','Edit appliance','Uredi uređaj'],['Nach Reparaturen','After repairs','Nakon popravaka'],['Im Jahr','Per year','Godišnje'],['Gewinn im Monat','Profit per month','Dobit mjesečno'],['Was übrig bleibt','What is left','Što ostaje'],['Netto im Monat','Net per month','Neto mjesečno'],['Netto im Jahr','Net per year','Neto godišnje'],
 ['Fixkosten „{q}“ löschen?','Delete fixed cost “{q}”?','Obrisati fiksni trošak „{q}“?'],['Gerät „{q}“ löschen?','Delete appliance “{q}”?','Obrisati uređaj „{q}“?'],['Notiz „{q}“ löschen?','Delete note “{q}”?','Obrisati bilješku „{q}“?'],['Regel „{q}“ löschen?','Delete rule “{q}”?','Obrisati pravilo „{q}“?'],
 ['Zuordnung für „{q}“ vergessen?','Forget the assignment for “{q}”?','Zaboraviti razvrstavanje za „{q}“?'],['Vergessen','Forget','Zaboravi'],['Stand vom {n} löschen?','Delete the reading from {n}?','Obrisati stanje od {n}?'],['Wunsch „{q}“ löschen?','Delete wish “{q}”?','Obrisati želju „{q}“?'],
 ['„{q}“ gekauft? Der Wunsch verschwindet dann aus der Liste.','Bought “{q}”? The wish then disappears from the list.','Kupljeno „{q}“? Želja tada nestaje s popisa.'],['Ja, gekauft','Yes, bought','Da, kupljeno'],['Alle Haken dieser Liste entfernen?','Remove all ticks from this list?','Ukloniti sve kvačice s ovog popisa?'],['Zurücksetzen','Reset','Resetiraj'],
 ['Reparatur „{q}“ löschen?','Delete repair “{q}”?','Obrisati popravak „{q}“?'],['WLAN „{q}“ löschen?','Delete Wi-Fi “{q}”?','Obrisati Wi-Fi „{q}“?'],['Miete ab {n}/{n} löschen?','Delete the rent from {n}/{n}?','Obrisati najamninu od {n}/{n}?'],['Eintrag „{q}“ löschen?','Delete entry “{q}”?','Obrisati unos „{q}“?'],
 ['Dokument „{q}“ löschen?','Delete document “{q}”?','Obrisati dokument „{q}“?'],['Alten Mieter „{q}“ löschen?','Delete former tenant “{q}”?','Obrisati bivšeg najmoprimca „{q}“?'],['Buchung vom {n} über {n} löschen?','Delete the booking of {n} for {n}?','Obrisati knjiženje od {n} na iznos {n}?'],
 ['Lege zuerst eine Einheit an.','First create a unit.','Najprije dodaj jedinicu.'],['kommt','upcoming','slijedi'],['Bitte zuerst den Code speichern und den Haken setzen.','Please save the code first and tick the box.','Najprije spremi kod i označi kvačicu.'],['Diese Kategorie gibt es schon.','This category already exists.','Ova kategorija već postoji.'],['Kategorie hinzugefügt.','Category added.','Kategorija dodana.'],
 ['Beleg ansehen ›','View receipt ›','Pogledaj račun ›'],['Alle Zahlungen dieses Namens ›','All payments with this name ›','Sva plaćanja s ovim imenom ›'],['Kein bestimmtes Objekt','No specific property','Nijedan određeni objekt'],['Firma (kein Objekt)','Company (no property)','Tvrtka (bez objekta)'],['Privat (kein Objekt)','Private (no property)','Privatno (bez objekta)'],
 ['Die App merkt sich die Zuordnung für diesen Namen, auch für künftige Umsätze.','The app remembers the assignment for this name, also for future transactions.','Aplikacija pamti razvrstavanje za ovo ime, i za buduće transakcije.'],['Gelöscht.','Deleted.','Obrisano.'],
 ['Wieder öffnen','Reopen','Ponovno otvori'],['Als bezahlt markiert.','Marked as paid.','Označeno kao plaćeno.'],['Die Rechnung steht wieder bei den offenen.','The invoice is back in the open list.','Račun je opet među otvorenima.'],['Als „{q}“ markiert.','Marked as “{q}”.','Označeno kao „{q}“.'],
 ['Der Test zeigt „{q}“. Das ist nur eine Probe.','The test shows “{q}”. It is only a trial.','Test pokazuje „{q}“. To je samo proba.'],['Das Handy ist angemeldet, aber der Versand klappt gerade nicht. Bitte später noch einmal testen.','The phone is registered, but sending does not work right now. Please test again later.','Mobitel je prijavljen, ali slanje trenutačno ne radi. Pokušaj kasnije.']);
/* ===== 1.54.0: Was zur Firma gehört, kommt nach der Zahlung in Google Drive, in den Monat der Zahlung =====
   Die App sagt dem Gmail-Skript über den Server, welche E-Mail (oder welches Beleg-Foto) in welchen Monat gehört.
   Lesbar sind auf dem Server nur Nummer und Monat. Dateiname und Foto sind verschlossen, den Schlüssel haben nur App und Skript.
   Stand je Rechnung/Beleg: o.fil={k,d:Monat,n:Name,s:0 unterwegs · 1 abgelegt · 2 wartet auf den Jahresordner · 3 nicht gefunden,g:Nummer der Datei in Drive} */
function filNew(){return mailOn()&&(S.mail.v||0)>=2}/* neues Skript war schon da */
function filReady(){return filNew()&&loggedIn()&&!!S.mail.fk}
const filKey=o=>o.mid||(o.fil&&o.fil.k)||'';
const filIsTx=o=>!o.mid;
/* Dateiname: der Kurzname des Absenders („Ionos“, „Vodafone“), bei Belegen der Händler. Selbst geänderte Namen gelten wörtlich */
function filCap(w){return w.length>3&&w===w.toUpperCase()?w[0]+w.slice(1).toLowerCase():w[0].toUpperCase()+w.slice(1)}
function filName(o){const clean=x=>String(x||'').replace(/[\\\/:*?"<>|\u0000-\u001f]+/g,' ').replace(/\s+/g,' ').trim().slice(0,80).replace(/[. ]+$/,'');
  if(filIsTx(o))return clean(o.name&&o.name!=='Beleg'&&o.name!=='Von Hand'?o.name:o.purpose)||'Beleg';
  if(o.pn&&clean(o.payee))return clean(o.payee);
  const kw=billKw(o);if(kw&&!/[@.]/.test(kw))return clean(filCap(kw));
  const W=String(o.payee||'').split(/[\s,]+/).filter(Boolean),d=billDom(o);
  if(d.length>=3&&!MAILHOST.test(d)){const i=String(o.payee||'').toLowerCase().indexOf(d);if(i>=0)return clean(filCap(o.payee.substr(i,d.length)))}
  const R=W.filter(w=>{const k=nrm(w).replace(/[^a-z0-9]/g,'');return k&&!/^(rechnung\w*|abrechnung\w*|invoice\w*|billing|no-?reply|kunden\w*|service|team|support|buchhaltung|deine?|ihre?)$/.test(k)&&!/^(ag|kg|kgaa|se|ug|ohg|ek|co|doo|dd|jdoo|sarl|srl|sca|bv|sa|llc|plc|eu)$/.test(k)&&!w.includes('@')});
  return clean(R.map(filCap).join(' ')||(d&&!MAILHOST.test(d)?filCap(d):String(o.email||'').split('@')[0])||o.payee)||'Rechnung'}
/* Welche Anhänge sind die Rechnung? PDFs, sonst das beste Bild */
function filAtt(b){const F=b.files||[],P=F.filter(f=>/pdf/i.test(f.type||'')||/\.pdf$/i.test(f.name||''));return (P.length?P:F.slice(0,1)).map(f=>String(f.name||'').slice(0,120))}
function filTxOk(t){return !!t.receipt&&(!!t.biz||!!t.dupOf||isFirmaAcc(t.accountId))&&(t.type!=='ignore'||!!t.dupOf)}
/* Was soll in Drive liegen? Rechnungen: bezahlt und Firma. Ältere, schon vorher bezahlte nur, wenn du „Firma“ selbst gewählt hast (sonst lägen sie doppelt) */
function filWant(){const W=new Map(),fs=S.mail.fs||todayISO();
  for(const b of bills()||[])if(b.mid&&b.status==='paid'&&b.paidDate&&billArea(b)==='firma'&&(b.fil||b.area==='firma'||b.paidDate>=fs))W.set(b.mid,{o:b,d:b.paidDate.slice(0,7)});
  for(const t of S.txs)if(t.fil&&t.fil.k&&filTxOk(t))W.set(t.fil.k,{o:t,d:t.date.slice(0,7)});
  return W}
function filDiff(){const W=filWant(),P=[];
  W.forEach((w,k)=>{const f=w.o.fil,n=filName(w.o);if(!f||f.d!==w.d||f.n!==n)P.push({k,d:w.d,n,o:w.o,r:!!(f&&f.s===1&&f.n&&f.n!==n)})});
  for(const o of (bills()||[]).concat(S.txs))if(o.fil&&o.fil.d&&!W.has(filKey(o)))P.push({k:filKey(o),d:'',o});
  (S.mail.gone||[]).forEach(k=>P.push({k,d:''}));return P}
/* Foto für Drive vormerken. Die gute Fassung wird gleich als PDF bereitgelegt, das kleine Foto in der App bleibt wie es ist */
function filMark(t,file){if(!mailOn()||!t)return;if(!t.fil)t.fil={k:'r_'+uid()+uid(),d:'',s:0};
  if(file)(/pdf/i.test(file.type)?file.arrayBuffer().then(b=>new Uint8Array(b)):filImgPdf(file)).then(u=>idbSet(KV,'fil:'+t.fil.k,u)).catch(()=>{}).then(()=>filSoon(400));else filSoon()}
function filGone(t){if(t&&t.fil&&t.fil.k&&t.fil.d&&S.mail)S.mail.gone=(S.mail.gone||[]).concat(t.fil.k)}
/* Beleg als PDF: erste Seite als Bild zeigen, Betrag und Datum aus dem Text lesen. In Drive kommt das Original */
async function recPdf(file){const buf=await file.arrayBuffer(),L=await loadPdfjs(),doc=await L.getDocument({isEvalSupported:false,data:new Uint8Array(buf.slice(0))}).promise;let text='';
  for(let n=1;n<=Math.min(3,doc.numPages);n++)text+=(await (await doc.getPage(n)).getTextContent()).items.map(i=>i.str).join(' ')+'\n';
  const pg=await doc.getPage(1),b=pg.getViewport({scale:1}),vp=pg.getViewport({scale:1600/Math.max(b.width,b.height)}),c=document.createElement('canvas');c.width=Math.round(vp.width);c.height=Math.round(vp.height);
  const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);await pg.render({canvasContext:x,viewport:vp}).promise;
  const m=/(?:rechnungsdatum|belegdatum|kaufdatum|bestelldatum|datum|vom)[^0-9]{0,20}(\d{1,2})[.\/](\d{1,2})[.\/](20\d\d)/i.exec(text)||/\b(\d{1,2})\.(\d{1,2})\.(20\d\d)\b/.exec(text),d=m?m[3]+'-'+pad(m[2])+'-'+pad(m[1]):'';
  return {pdf:new Blob([buf],{type:'application/pdf'}),amount:textGuess(text).amount||'',date:d&&!isNaN(Date.parse(d))&&d<=todayISO()?d:'',img:new File([await new Promise(r=>c.toBlob(r,'image/jpeg',.85))],'beleg.jpg',{type:'image/jpeg'})}}
{const _hr=handleReceipt;handleReceipt=async function(file){if(!/pdf/i.test(file.type||'')&&!/\.pdf$/i.test(file.name||''))return _hr.apply(this,arguments);
  if(file.size>5*1048576){toast('Die PDF ist größer als 5 MB.');return}
  let r;try{toast('Wird gelesen …');r=await recPdf(file)}catch(e){toast('Die PDF konnte nicht gelesen werden.');return}
  await _hr(r.img);if(!rec)return;rec.pdf=r.pdf;rec.data={amount:r.amount,date:r.date};rec.status=r.amount?'Betrag und Datum aus der PDF. Bitte prüfen und zuordnen.':'PDF ist gespeichert. Bitte Betrag und Datum eintragen.';recDlg()}}
/* --- Verschließen: ChaCha20 (RFC 8439) + HMAC-SHA256, genauso im Skript --- */
function u8cat(...A){const o=new Uint8Array(A.reduce((n,a)=>n+a.length,0));let i=0;A.forEach(a=>{o.set(a,i);i+=a.length});return o}
function chacha20(key,iv,d){const s=new Uint32Array(16),x=new Uint32Array(16),out=new Uint8Array(d.length),w=(a,o)=>a[o]|a[o+1]<<8|a[o+2]<<16|a[o+3]<<24;
  s.set([0x61707865,0x3320646e,0x79622d32,0x6b206574]);for(let i=0;i<8;i++)s[4+i]=w(key,i*4);s[12]=1;for(let i=0;i<3;i++)s[13+i]=w(iv,i*4);
  const q=(a,b,c,e)=>{x[a]+=x[b];x[e]^=x[a];x[e]=x[e]<<16|x[e]>>>16;x[c]+=x[e];x[b]^=x[c];x[b]=x[b]<<12|x[b]>>>20;x[a]+=x[b];x[e]^=x[a];x[e]=x[e]<<8|x[e]>>>24;x[c]+=x[e];x[b]^=x[c];x[b]=x[b]<<7|x[b]>>>25};
  for(let n=0;n<d.length;n+=64){x.set(s);for(let i=0;i<10;i++){q(0,4,8,12);q(1,5,9,13);q(2,6,10,14);q(3,7,11,15);q(0,5,10,15);q(1,6,11,12);q(2,7,8,13);q(3,4,9,14)}
    for(let i=0;i<16;i++)x[i]+=s[i];for(let i=0;i<64&&n+i<d.length;i++)out[n+i]=d[n+i]^(x[i>>2]>>>8*(i&3));s[12]++}
  return out}
const b64std=u=>{let s='';for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode(...u.subarray(i,i+0x8000));return btoa(s)};
async function filSeal(bytes){const sha=async x=>new Uint8Array(await crypto.subtle.digest('SHA-256',x)),K=b64d(S.mail.fk),iv=crypto.getRandomValues(new Uint8Array(12)),ct=chacha20(await sha(u8cat(K,[1])),iv,bytes);
  const mk=await crypto.subtle.importKey('raw',await sha(u8cat(K,[2])),{name:'HMAC',hash:'SHA-256'},false,['sign']);return u8cat(iv,new Uint8Array(await crypto.subtle.sign('HMAC',mk,u8cat(iv,ct))),ct)}
/* --- Foto als PDF, eine Seite A4 --- */
async function filImgPdf(blob){const m=await createImageBitmap(blob),k=Math.min(1,2200/Math.max(m.width,m.height)),c=document.createElement('canvas');c.width=Math.round(m.width*k);c.height=Math.round(m.height*k);
  const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(m,0,0,c.width,c.height);
  return jpgPdf(new Uint8Array(await (await new Promise(r=>c.toBlob(r,'image/jpeg',.82))).arrayBuffer()),c.width,c.height)}
function jpgPdf(jpg,w,h){const q=w>h*1.1,W=q?842:595,H=q?595:842,f=Math.min((W-40)/w,(H-40)/h),iw=w*f,ih=h*f,E=new TextEncoder(),P=[],off=[];let n=0;const add=u=>{u=typeof u==='string'?E.encode(u):u;P.push(u);n+=u.length},obj=(i,...B)=>{off[i]=n;add(i+' 0 obj\n');B.forEach(add);add('\nendobj\n')},N=v=>v.toFixed(2);
  const z='q '+N(iw)+' 0 0 '+N(ih)+' '+N((W-iw)/2)+' '+N((H-ih)/2)+' cm /B Do Q';
  add('%PDF-1.4\n');add(new Uint8Array([37,226,227,207,211,10]));
  obj(1,'<</Type/Catalog/Pages 2 0 R>>');obj(2,'<</Type/Pages/Kids[3 0 R]/Count 1>>');obj(3,'<</Type/Page/Parent 2 0 R/MediaBox[0 0 '+W+' '+H+']/Resources<</XObject<</B 4 0 R>>>>/Contents 5 0 R>>');
  obj(4,'<</Type/XObject/Subtype/Image/Width '+w+'/Height '+h+'/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length '+jpg.length+'>>\nstream\n',jpg,'\nendstream');obj(5,'<</Length '+z.length+'>>\nstream\n'+z+'\nendstream');
  const xr=n;add('xref\n0 6\n0000000000 65535 f \n'+[1,2,3,4,5].map(i=>String(off[i]).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n'+xr+'\n%%EOF');return u8cat(...P)}
/* --- Abgleich mit dem Server --- */
let filBusy=false,filT=0,filTm=0;
function filSoon(ms){clearTimeout(filTm);filTm=setTimeout(()=>filSync(),ms||1500)}
function filOpen(){return (bills()||[]).concat(S.txs).some(o=>o.fil&&o.fil.d&&o.fil.s!==1&&o.fil.s!==3)}
/* Foto zum Abholen hochladen. Liegt es nur auf dem anderen Gerät, macht es das dort */
async function filDrop(t){let u=null;try{u=await idbGet(KV,'fil:'+t.fil.k)}catch(e){}
  if(!u){const src=await recSrc(t.receipt);if(!src)return false;const m=/^data:([^;,]+)[^,]*,(.*)$/.exec(src);if(!m)return false;u=await filImgPdf(new Blob([b64d(m[2])],{type:m[1]}))}
  const r=await fetch(SRV+'/mail/drop/'+encodeURIComponent(t.fil.k),{method:'PUT',headers:{'Content-Type':'application/octet-stream',Authorization:'Bearer '+acct.token},body:await filSeal(u)});if(!r.ok)throw new Error('drop');
  t.fil.up=1;try{await idbSet(KV,'fil:'+t.fil.k,null)}catch(e){}return true}
async function filTake(j){let ch=false;const c=j&&j.script;
  if(c){if(S.mail.v!==c.v){S.mail.v=c.v;ch=true}if(Math.abs((S.mail.seen||0)-c.seen)>5*6e4){S.mail.seen=c.seen;ch=true}
    if(c.key&&c.kh!==S.mail.fkh){const o=JSON.parse(new TextDecoder().decode(await openSealed(c.key)));if(o&&o.key&&o.kh===c.kh){S.mail.fk=o.key;S.mail.fkh=o.kh;if(!S.mail.fs)S.mail.fs=todayISO();ch=true;
      /* neuer Schlüssel: alles, was noch nicht liegt, neu verschlossen schicken. Firmen-Belege von vorher gleich mitnehmen */
      (bills()||[]).concat(S.txs).forEach(o=>{if(o.fil&&o.fil.d&&o.fil.s!==1){o.fil.n='';o.fil.up=0}});
      S.txs.forEach(t=>{if(t.biz&&t.src==='receipt'&&t.receipt&&!t.fil&&t.type!=='ignore')t.fil={k:'r_'+uid()+uid(),d:'',s:0}})}}}
  const L=new Map(((j&&j.items)||[]).map(x=>[x.k,x]));
  (bills()||[]).concat(S.txs).forEach(o=>{const f=o.fil;if(!f)return;const x=L.get(filKey(o));
    if(!x){if(f.d===''&&f.x){delete f.x;delete f.g;f.s=0;f.up=0;f.n='';if(o.mid)delete o.fil;ch=true}return}
    if(x.d!==f.d)return;if(f.s!==x.s||(f.g||'')!==(x.g||'')){f.s=x.s;f.g=x.g||'';ch=true}});
  return ch}
async function filSync(force){if(filBusy||!S||locked||!loggedIn()||!mailOn()||!navigator.onLine)return;filBusy=true;let ch=false;
  try{const age=Date.now()-filT;
    if(force||age>10*6e4||(filReady()&&age>3*6e4&&filOpen())){filT=Date.now();ch=await filTake(await bkApi('/mail/file'))||ch}
    if(filReady()){const P=filDiff(),items=[],done=[];
      for(const x of P.slice(0,60)){if(x.d===''){items.push({k:x.k,d:''});done.push(x);continue}
        if(filIsTx(x.o)&&!x.o.fil.up){let ok=false;try{ok=await filDrop(x.o)}catch(e){}if(!ok)continue}
        items.push({k:x.k,d:x.d,n:b64std(await filSeal(new TextEncoder().encode(JSON.stringify({n:x.n,a:x.o.mid?filAtt(x.o):[],...(x.r?{r:1}:{})})))),b:x.o.mid?0:1});done.push(x)}
      if(items.length||S.mail.akh!==S.mail.fkh){const j=await bkApi('/mail/file',{method:'PUT',body:JSON.stringify({akh:S.mail.fkh,items})});S.mail.akh=S.mail.fkh;ch=true;filT=Date.now();
        done.forEach(x=>{if(!x.o){S.mail.gone=(S.mail.gone||[]).filter(k=>k!==x.k);return}const f=x.o.fil=x.o.fil||{};if(x.d===''){f.d='';f.x=1;f.s=0}else{f.d=x.d;f.n=x.n;f.s=0;delete f.x}});
        await filTake(j);if(P.length>60)filSoon()}}}
  catch(e){filT=Math.max(filT,Date.now()-8*6e4)}finally{filBusy=false}
  if(ch){save();try{render()}catch(e){}}}
{const _ds=doSave;doSave=async function(){const r=await _ds.apply(this,arguments);if(!applying)filSoon();return r}}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)filSoon(3000)});window.addEventListener('online',()=>filSoon(3000));setInterval(()=>{if(!document.hidden)filSync()},5*6e4);
/* --- Anzeige --- */
function filText(o){const f=o&&o.fil;if(!f||!f.d||!mailOn())return '';const m=monthLabel(f.d);
  return f.s===1?'In Google Drive: '+m:f.s===2?'Wartet auf den Ordner '+f.d.slice(0,4)+' in Google Drive':f.s===3?(o.mid?'Nicht in Google Drive: Die E-Mail wurde nicht gefunden':'Nicht in Google Drive: Das Foto fehlt'):'Kommt in Google Drive: '+m}
function filBox(o){const t=filText(o),g=String((o.fil&&o.fil.g)||'').split(',')[0];
  if(t)return '<p class="hint filst">'+t+(o.fil.s===1&&g?' <a class="lnk" href="https://drive.google.com/file/d/'+encodeURIComponent(g)+'/view" target="_blank" rel="noopener">Öffnen ›</a>':'')+'</p>';
  return o.mid&&filNew()&&o.status==='open'&&billArea(o)==='firma'?'<p class="hint filst">Sobald sie bezahlt ist, kommt sie in Google Drive, in den Monat der Zahlung.</p>':''}
function filCard(){if(!mailOn())return 'Verbinde zuerst unter Mehr → Rechnungen deine Gmail. Dann legt das Skript Firmen-Rechnungen automatisch in Google Drive ab.';
  if(!filNew())return '<span class="neg">Dein Skript bei Google ist noch die alte Version.</span> Tippe unten auf „Skript neu erstellen“. Dann kommt alles, was zur Firma gehört, nach der Zahlung von selbst in den richtigen Monat, auch Fotos von Belegen.';
  const T=todayISO(),y=+T.slice(0,4),W=(bills()||[]).concat(S.txs).filter(o=>o.fil&&o.fil.s===2&&o.fil.d),wy=W.length?W[0].fil.d.slice(0,4):0,sd=S.mail.seen?new Date(S.mail.seen):null;
  return 'Was zur Firma gehört, kommt als PDF in Google Drive, sobald es bezahlt ist: <b>Firma › Quartal › Monat der Zahlung</b>. Das gilt für Rechnungen aus Gmail und für Fotos von Belegen. Über Drive für Desktop landet alles auch auf deinem PC.'
    +(sd?' Zuletzt geprüft am '+dfmt(localISO(sd))+' um '+String(sd.getHours()).padStart(2,'0')+':'+String(sd.getMinutes()).padStart(2,'0')+' Uhr.':'')
    +(W.length?'</p><p class="hint"><span class="neg">'+zahl(W.length,'Rechnung wartet','Rechnungen warten')+' auf den Ordner '+wy+'.</span> Lege in Google Drive im Ordner Firma einen Ordner <b>'+wy+'</b> an, dann kommen sie von selbst hinein.'
      :+T.slice(5,7)>10||+T.slice(5,7)<2?'</p><p class="hint">Neues Jahr: Lege im Ordner Firma einen Ordner <b>'+(+T.slice(5,7)>10?y+1:y)+'</b> an. Alles, was dann bezahlt wird, kommt dort hinein.':'')}
const localISO=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
/* ===== 1.57.0: Fenster „Das ist neu“. Beim Öffnen der App stehen dort neue Umsätze und Rechnungen zum Zuordnen und Abhaken =====
   t.nw / b.nw = neu und noch nicht abgehakt, gilt auf allen Geräten. NEU = was gerade im Fenster steht: Nummer → {a:Art,s:Abschnitt}.
   Eine Zeile bleibt bis zum Schließen an ihrer Stelle, auch wenn sie erledigt ist. Was währenddessen dazukommt, steht unten */
var NEU=null,NEU_ON=0,NEU_TAP=0;
const NEU_KEY='djc-neu',neuBills=()=>bills().filter(b=>b.nw&&b.status==='open'),neuN=()=>S&&S.txs?nwList().length+neuBills().length:0;
const neuIn=()=>!$('#modal').hidden&&WIN.some(w=>w.k==='neu'),neuTop=()=>neuIn()&&winTop().k==='neu',neuObj=id=>S.txs.find(t=>t.id===id)||bills().find(b=>b.id===id);
function neuFill(late){const put=(o,a,s)=>{if(!NEU.has(o.id))NEU.set(o.id,{a,s:late?'late':s})};
  nwList().slice().sort((a,b)=>b.date.localeCompare(a.date)||b.nw-a.nw).forEach(t=>put(t,'tx',t.type==='open'?'open':'auto'));neuBills().sort((a,b)=>String(a.due||'9').localeCompare(String(b.due||'9'))).forEach(b=>put(b,'bill','bill'))}
const neuSum=(t,b)=>[t?zahl(t,'neuer Umsatz','neue Umsätze'):'',b?zahl(b,'neue Rechnung','neue Rechnungen'):''].filter(Boolean).map(x=>'<span>'+x+'</span>').join(' · ');
const NEU_IC={in:'<path d="M17 7 7 17M7 9.5V17h7.5"/>',out:'<path d="M7 17 17 7M9.5 7H17v7.5"/>',bill:'<path d="M6 2h12v20l-3-2-3 2-3-2-3 2zM9 7h6M9 11h6M9 15h4"/>',swap:'<path d="M4 9h14l-4-4M20 15H6l4 4"/>',star:'<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>'};
const neuSvg=k=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+NEU_IC[k]+'</svg>';
function neuTick(o,n){const ok=!o.nw;return '<button class="nok'+(ok?' on':'')+'" data-act="neuOk" data-id="'+o.id+'" aria-pressed="'+ok+'" aria-label="'+(ok?'Abgehakt: ':'Abhaken: ')+esc(n)+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>'}
const neuDay=d=>d.slice(0,4)===todayISO().slice(0,4)?d.slice(8,10)+'.'+d.slice(5,7)+'.':dfmt(d);
function neuTx(t,dup){const acc=accOf(t.accountId),own=t.type==='ignore',beleg=t.src==='beleg',B=t.amount<0?bills().find(b=>b.paidTx===t.id):null,n=t.name||t.purpose||'–';
  return '<article class="nrow'+(t.nw?t.type==='open'?' todo':'':' ok')+'"><span class="nic n-'+(own?'swap':t.amount<0?'out':'in')+'">'+neuSvg(own?'swap':t.amount<0?'out':'in')+'</span><button class="ntt" data-act="tx" data-id="'+t.id+'"><b>'+esc(n)+'</b><small>'+neuDay(t.date)+nwLater(t)+(acc?' · '+esc(acc.name):beleg?' · aus dem Belege-Ordner':'')+'</small>'+(t.purpose&&t.purpose!==n?'<small class="npu">'+esc(t.purpose)+'</small>':'')+'</button><b class="num nam '+(own?'':t.amount<0?'neg':'pos')+'">'+(t.amount<0?'':'+')+eur(t.amount)+'</b>'+neuTick(t,n)
    +(beleg?'<span class="nst">'+(t.chk?'Betrag bitte prüfen':'Zählt als Firmenausgabe')+'</span>':'<span class="nsel">'+assignSelect(t).replace('>Nicht zugeordnet<','>Zuordnen …<')+(txForOn(t)?'<select data-tx="'+t.id+'" data-f="propertyId" aria-label="Wofür">'+txForOpts(t).replace(' (kein Objekt)','').replace(/>Immobilie: /g,'>')+'</select>':'')+'</span>')
    +(t.type==='rent'&&t.forMonth?'<span class="nst">Miete für '+esc(monthLabel(t.forMonth))+'</span>':'')
    +(B?'<span class="nst pos">✓ Rechnung '+esc(B.payee||'')+' damit bezahlt</span>':'')+(dup.has(t.id)?'<button class="nchip" data-act="txDup" data-v="'+dup.get(t.id)+'">Wohl doppelt, prüfen ›</button>':'')
    +(!t.nw&&t.type==='open'?'<span class="nst">Abgehakt, aber noch nicht zugeordnet</span>':'')+'</article>'}
function neuBill(b){const n=b.payee||'Rechnung',op=b.status==='open',cur=billSel(b),P=S.props.filter(p=>immoOn()||p.id===cur),F=firmaOn()||cur==='firma',late=op&&b.due&&daysTo(b.due)<0;
  return '<article class="nrow'+(b.nw?'':' ok')+'"><span class="nic n-bill">'+neuSvg('bill')+'</span><button class="ntt" data-act="billMore" data-id="'+b.id+'"><b>'+esc(n)+'</b><small'+(late?' class="neg"':'')+'>'+(b.due?esc(billDue(b))+' · '+neuDay(b.due):'Eingegangen am '+neuDay(b.recv||todayISO()))+'</small></button><b class="num nam">'+(b.amount!=null?eur(b.amount):'–')+'</b>'+neuTick(b,n)
    +(op&&b.unsure?'<span class="nst warn">Bitte prüfen: vielleicht keine Rechnung</span>':'')
    +(op?(P.length||F?'<span class="nsel"><select data-nb="'+b.id+'" aria-label="Gehört zu"><option value="">Privat</option>'+(F?'<option value="firma"'+(cur==='firma'?' selected':'')+'>Firma</option>':'')+P.map(p=>'<option value="'+p.id+'"'+(p.id===cur?' selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></span>':'')
      +'<span class="nbt">'+((b.files||[]).length?'<button class="small" data-act="billView" data-id="'+b.id+'">Ansehen</button>':'')+(isDebit(b)?'':'<button class="small" data-act="neuPaid" data-id="'+b.id+'">Schon bezahlt</button>')+'<button class="small" data-act="neuNo" data-id="'+b.id+'">Keine Rechnung</button></span>'
        +(isDebit(b)?'<span class="nst">Wird abgebucht, die App hakt sie dann selbst ab</span>':b.nw?'':'<span class="nst">Bleibt offen, bis sie bezahlt ist</span>')
      :'<span class="nst'+(b.status==='paid'?' pos':'')+'">'+(b.status==='paid'?'Als bezahlt markiert':'Als „keine Rechnung“ markiert')+' <button class="lnk" data-act="neuUndo" data-id="'+b.id+'">Rückgängig</button></span>')+'</article>'}
function neuDlg(){const first=!NEU;if(first)NEU=new Map();neuFill(!first);const dup=new Map();try{txDupPairs().forEach(p=>p.forEach(t=>dup.set(t.id,dupArea(p))))}catch(e){}
  const L=[...NEU].map(([id,m])=>({id,m,o:neuObj(id)})).filter(x=>x.o),T=L.filter(x=>x.m.a==='tx').length,left=L.filter(x=>x.o.nw).length;
  const sec=(k,t,sub)=>{const A=L.filter(x=>x.m.s===k);return A.length?'<h4 class="ngh s-'+k+'"><i></i>'+t+(sub?'<small>'+sub+'</small>':'')+'</h4>'+A.map(x=>x.m.a==='tx'?neuTx(x.o,dup):neuBill(x.o)).join(''):''};
  modal('<div class="nhd"><span class="nhi">'+neuSvg('star')+'</span><div><h3>Das ist neu</h3><small>'+(neuSum(T,L.length-T)||'Nichts Neues')+'</small></div><button class="ic" data-act="close" aria-label="Schließen">×</button></div>'
    +'<div class="nli">'+sec('open','Bitte zuordnen')+sec('auto','Von der App zugeordnet','Stimmt es? Dann abhaken.')+sec('bill','Rechnungen')+sec('late','Gerade dazugekommen')+(L.length?'':'<p class="okline">Alles abgehakt.</p>')+'</div>'
    +'<div class="nft">'+(left?'<button data-act="close">Später</button><button class="primary" data-act="neuAll">Alles abhaken</button>':'<button class="primary" data-act="close">Fertig</button>')+'</div>');
  const bx=winBox();bx.classList.add('neubox');if(first)bx.classList.add('pop')}
function neuOpen(){if(!neuIn())NEU=null;$('#toast').hidden=true;neuDlg()}
/* Darf sich das Fenster gerade von selbst öffnen? Nicht über ein anderes Fenster, nicht beim Tippen */
const neuMay=()=>S&&!locked&&!authOpen&&!document.hidden&&$('#modal').hidden&&!DV&&!/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement||{}).tagName||'')&&Date.now()-NEU_TAP>1200;
/* „Später“ gilt drei Stunden, außer es kommt etwas Neues dazu */
function neuDue(){let t=0;try{t=+localStorage.getItem(NEU_KEY)||0}catch(e){}return Date.now()-t>3*36e5||nwList().concat(neuBills()).some(o=>o.nw>t)}
/* Es ist etwas dazugekommen: gerade geöffnet → Fenster, mitten in der Arbeit → Leiste, die stehen bleibt */
function neuHint(ms){clearTimeout(neuHint.t);neuHint.t=setTimeout(()=>{if(!S||locked||authOpen||!neuN())return;
  if(neuIn()){if(neuTop()&&nwList().concat(neuBills()).some(o=>!NEU.has(o.id))){if((document.activeElement||{}).tagName==='SELECT')neuHint(3000);else neuDlg()}return}
  if(!$('#modal').hidden||DV)return neuHint(3000);
  if(Date.now()-NEU_ON<20000)neuTry(4,neuBar);else neuBar()},ms||700)}
/* öffnen, sobald es nicht stört. Klappt es ein paar Sekunden lang nicht, dann eben die Leiste (oder nichts) */
function neuTry(k,no){if(!neuN()||neuIn())return;if(neuMay())neuOpen();else if(k>0)setTimeout(()=>neuTry(k-1,no),700);else if(no&&$('#modal').hidden&&!locked)no()}
function neuBar(){const N=nwList(),B=neuBills();toast(' ',36e5);const el=$('#toast'),one=o=>esc((o.name||o.payee||o.purpose||'–').slice(0,30))+' <span class="num">'+(o.amount==null?'':(o.payee?'':o.amount>0?'+':'')+eur(o.amount))+'</span>';el.classList.add('tap');
  el.innerHTML='<button data-act="neuOpen"><span class="nic n-star">'+neuSvg('star')+'</span><span class="nwx"><b>'+neuSum(N.length,B.length)+'</b><small>'+N.concat(B).sort((a,b)=>b.nw-a.nw).slice(0,2).map(o=>'<span>'+one(o)+'</span>').join('')+'</small></span><span class="nwgo">Ansehen</span></button><button class="nbx" data-act="neuHide" aria-label="Schließen">×</button>'}
function neuStart(){NEU_ON=Date.now();if(neuN()&&neuDue())setTimeout(()=>neuTry(6),350)}
document.addEventListener('pointerdown',()=>{NEU_TAP=Date.now()},true);
document.addEventListener('click',e=>{const b=e.target.closest('[data-act^="neu"]');if(!b)return;const a=b.dataset.act,o=b.dataset.id&&neuObj(b.dataset.id),fin=()=>{save();render();neuDlg()};
  if(a==='neuOpen')neuOpen();
  else if(a==='neuHide')$('#toast').hidden=true;
  else if(a==='neuAll'){let n=0;(NEU||new Map()).forEach((m,id)=>{const x=neuObj(id);if(x){delete x.nw;if(m.a==='tx'&&x.type==='open')n++}});save();closeModal(true);render();toast(n?'Abgehakt. '+zahl(n,'Umsatz ist','Umsätze sind')+' noch nicht zugeordnet.':'Alles abgehakt.')}
  else if(!o)return;
  else if(a==='neuOk'){if(o.nw)delete o.nw;else o.nw=Date.now();fin()}
  else if(a==='neuPaid'){o.status='paid';o.hand=1;o.paidDate=todayISO();delete o.nw;fin()}
  else if(a==='neuNo'){o.status='ignored';o.hand=1;delete o.nw;fin()}
  else if(a==='neuUndo'){o.status='open';delete o.hand;delete o.paidDate;o.nw=Date.now();fin()}});
/* Auswahl im Fenster: zugeordnet = abgehakt, auch für Umsätze, die dadurch gleich mit zugeordnet wurden */
document.addEventListener('change',e=>{const t=e.target;if(!t.dataset||!NEU||!neuTop())return;
  if(t.dataset.nb){const B=neuObj(t.dataset.nb);if(!B)return;const F=billPut(B,t.value);delete B.nw;billMatch();save();render();neuDlg();if(F)billAskFirma(B);return}
  if(!t.dataset.tx)return;const x=neuObj(t.dataset.tx);if(!x)return;if(x.type==='open')x.nw=x.nw||Date.now();else delete x.nw;
  if(t.dataset.f==='assign')NEU.forEach((m,id)=>{const y=neuObj(id);if(m.a==='tx'&&m.s==='open'&&y&&y.type!=='open')delete y.nw});
  save();render();neuDlg();if($('#toast').textContent===tr('Gespeichert.')||$('#toast').textContent==='Gespeichert.')$('#toast').hidden=true});
/* Geschlossen, egal wie: merken, dass „später“ gemeint ist */
new MutationObserver(()=>{if(!NEU||!$('#modal').hidden)return;NEU=null;try{localStorage.setItem(NEU_KEY,Date.now())}catch(e){}if(S&&!locked&&!authOpen&&curTab()==='start')render()}).observe($('#modal'),{attributes:true,attributeFilter:['hidden']});
{const _v=vStart;vStart=function(){const n=neuN();return (n&&!neuIn()?'<button class="notice nnot" data-act="neuOpen"><span>'+neuSum(nwList().length,neuBills().length)+'</span><span>Ansehen ›</span></button>':'')+_v.apply(this,arguments)}}
{const _b=bankAfterBoot;bankAfterBoot=function(){const was=!!bankAfterBoot.done,r=_b.apply(this,arguments);try{
  if(was&&loggedIn()){/* nach dem Entsperren nachsehen, was inzwischen kam */if(acct.bank&&Date.now()-bkInboxT>120e3)bkInbox();if(mailOn()&&Date.now()-billT>60e3)mailPull()}
  if(!(BK_CB&&!was))neuStart()}catch(e){}return r}}
{let hid=0;document.addEventListener('visibilitychange',()=>{if(document.hidden){hid=Date.now();return}if(!hid||!S||locked||authOpen)return;const w=Date.now()-hid;if(w>60e3)NEU_ON=Date.now();
  if(w>36e5)setTimeout(()=>{if(neuDue())neuTry(4)},1800)})}
/* ===== Wörterbuch Teil 2 (1.53.0): fehlende Texte auf Englisch und Kroatisch, Mehrzahl ===== */
I18N.push(['Über ePorezna → Zahtjevi → RPO, Vertrag als Anhang. Frist 8 Tage ab Mietbeginn. Tippe auf „Erledigt“, sobald er gemeldet ist.','Via ePorezna → Zahtjevi → RPO, with the contract attached. Deadline: 8 days from the start of the tenancy. Tap “Done” once it is reported.','Preko ePorezne → Zahtjevi → RPO, ugovor u prilogu. Rok je 8 dana od početka najma. Dodirni „Riješeno“ kad je prijavljen.'],['In Arbeit, noch nicht abgeschlossen','In progress, not finished yet','U tijeku, još nije završeno'],['Überfällig, geplant für {n}','Overdue, planned for {n}','Kasni, planirano za {n}'],['wiederholt sich jährlich','repeats yearly','ponavlja se godišnje'],['wiederholt sich monatlich','repeats monthly','ponavlja se mjesečno'],['Fällig seit {n} um {n}:{n}','Due since {n} at {n}:{n}','Dospjelo {n} u {n}:{n}'],['Fällig am {n} um {n}:{n}','Due on {n} at {n}:{n}','Dospijeva {n} u {n}:{n}'],['Heute fällig um {n}:{n}','Due today at {n}:{n}','Dospijeva danas u {n}:{n}'],['Dringend','Urgent','Hitno'],['Bald','Soon','Uskoro'],['Nicht alles erkannt. Bitte ergänzen.','Not everything was recognised. Please complete it.','Nije sve prepoznato. Molim dopuni.'],['Automatisches Lesen wurde nicht erlaubt. Bitte Betrag und Datum eintragen.','Automatic reading was not allowed. Please enter the amount and date.','Automatsko čitanje nije dopušteno. Upiši iznos i datum.'],['Der Beleg konnte nicht gelesen werden. Bitte Betrag und Datum eintragen.','The receipt could not be read. Please enter the amount and date.','Račun se nije mogao pročitati. Upiši iznos i datum.'],['Dieses Foto wurde in der alten Version gespeichert und ist hier nicht verfügbar.','This photo was saved in the old version and is not available here.','Ova je fotografija spremljena u staroj verziji i ovdje nije dostupna.'],
 ['erstellt am {n} mit DJ Capital','created on {n} with DJ Capital','izrađeno {n} u aplikaciji DJ Capital'],['Speichern ist hier nicht möglich. Kopiere den Bericht und speichere ihn als .html-Datei.','Saving is not possible here. Copy the report and save it as an .html file.','Spremanje ovdje nije moguće. Kopiraj izvještaj i spremi ga kao .html datoteku.'],['{n} Maßnahme bis {n} für etwa {n}: {s}. Was den Mietwert erhöht oder Reparaturen vermeidet, zuerst.','{n} measure by {n} for about {n}: {s}. Do whatever raises the rental value or prevents repairs first.','{n} mjera do {n} za oko {n}: {s}. Najprije ono što povećava vrijednost najma ili sprječava popravke.'],['{n} Maßnahmen bis {n} für etwa {n}: {s}. Was den Mietwert erhöht oder Reparaturen vermeidet, zuerst.','{n} {measure|measures} by {n} for about {n}: {s}. Do whatever raises the rental value or prevents repairs first.','{n} {mjera|mjere|mjera} do {n} za oko {n}: {s}. Najprije ono što povećava vrijednost najma ili sprječava popravke.'],['Etwa ein Drittel weniger: seltener essen gehen, öfter zu Hause kochen.','About a third less: eat out less often, cook at home more.','Oko trećine manje: rjeđe jesti vani, češće kuhati kod kuće.'],['Zu Hause kochen. Höchstens {n}-mal im Monat ins Restaurant (etwa {n}).','Cook at home. Eat out at most once a month (about {2}).','Kuhaj kod kuće. Najviše jednom mjesečno u restoran (oko {2}).'],['Alle Abos kündigen oder pausieren, die du nicht täglich brauchst. Handy- und Internettarif auf den günstigsten umstellen.','Cancel or pause all subscriptions you do not need every day. Switch phone and internet to the cheapest plan.','Otkaži ili pauziraj sve pretplate koje ti ne trebaju svaki dan. Mobitel i internet prebaci na najjeftiniju tarifu.'],
 ['Abos durchgehen: Was du seit einem Monat nicht benutzt hast, kündigen.','Go through your subscriptions: cancel what you have not used for a month.','Prođi kroz pretplate: otkaži ono što mjesec dana nije korišteno.'],['Kaufstopp, bis der Wunsch erfüllt ist. Nur ersetzen, was kaputt ist.','No purchases until the wish is fulfilled. Only replace what is broken.','Bez kupnje dok se želja ne ispuni. Zamijeni samo ono što je pokvareno.'],['Nur gezielt kaufen, keine Spontankäufe. 24 Stunden warten, bevor du bestellst.','Buy only what you planned, no impulse purchases. Wait 24 hours before you order.','Kupuj samo planirano, bez spontanih kupnji. Pričekaj 24 sata prije narudžbe.'],['Urlaub verschieben oder günstig bei Familie verbringen.','Postpone the holiday or spend it cheaply with family.','Odgodi godišnji odmor ili ga povoljno provedi kod obitelji.'],['Früher buchen, Nebensaison, kürzere Reisen.','Book earlier, travel off-season, take shorter trips.','Rezerviraj ranije, putuj izvan sezone i kraće.'],['Wochenplan und Einkaufszettel, Eigenmarken, nichts wegwerfen. Mehr als 15 % ist hier kaum drin, weil du öfter zu Hause kochst.','Weekly plan and shopping list, store brands, throw nothing away. More than 15 % is hardly possible here because you cook at home more often.','Tjedni plan i popis za kupnju, trgovačke marke, ništa ne bacaj. Više od 15 % ovdje teško ide jer češće kuhaš kod kuće.'],['Einkaufszettel schreiben und Angebote nutzen.','Write a shopping list and use special offers.','Napiši popis za kupnju i koristi akcije.'],['Kurze Wege zu Fuß oder mit dem Rad, Fahrten zusammenlegen.','Walk or cycle short distances, combine trips.','Kratke relacije pješice ili biciklom, spajaj vožnje.'],
 ['Günstig tanken (abends), Reifendruck prüfen.','Refuel when it is cheap (evenings), check the tyre pressure.','Toči kad je jeftinije (navečer), provjeri tlak u gumama.'],['Auf das Nötigste beschränken, bis der Wunsch erfüllt ist.','Limit yourself to the essentials until the wish is fulfilled.','Ograniči se na najnužnije dok se želja ne ispuni.'],['Jede Ausgabe kurz prüfen: brauche ich das wirklich?','Check every expense briefly: do I really need this?','Kratko provjeri svaki trošak: treba li mi to stvarno?'],['{n} davon zählt nicht','{n} of them does not count','{n} od toga se ne računa'],['{n} davon zählen nicht','{n} of them do not count','{n} od toga se ne računaju'],['in {n} von {n} Monat','in {n} of {n} month','u {n} od {n} mjeseca'],['in {n} von {n} Monaten','in {n} of {n} months','u {n} od {n} {mjeseca|mjeseca|mjeseci}'],['üblich {n} im Monat','usually {n} per month','uobičajeno {n} mjesečno'],
 ['Als regelmäßig gilt, was in den meisten Monaten vom selben Absender kam, zum Beispiel Gehalt oder Miete. Gezählt werden nur Monate, für die das Konto schon Daten hat. Gerechnet wird mit dem üblichen Monatsbetrag. Tippe auf einen Namen, um die einzelnen Buchungen zu sehen. Mit dem Knopf rechts änderst du, was zählt.','Income counts as regular if it came from the same sender in most months, for example salary or rent. Only months for which the account already has data are counted. The usual monthly amount is used. Tap a name to see the individual transactions. Use the button on the right to change what counts.','Redovitim se smatra ono što je većinu mjeseci stiglo od istog pošiljatelja, na primjer plaća ili najam. Računaju se samo mjeseci za koje račun već ima podatke. Računa se s uobičajenim mjesečnim iznosom. Dodirni ime da vidiš pojedinačne transakcije. Gumbom desno mijenjaš što se računa.'],['mittlerer Monat der letzten sechs Monate','median of the last six months','srednji mjesec zadnjih šest mjeseci'],['Oder eigener Betrag pro Monat (€)','Or your own amount per month (€)','Ili vlastiti iznos mjesečno (€)'],['Die App hat noch keine regelmäßige Einnahme erkannt. Tippe unten bei deinem Gehalt auf „Mitzählen“.','The app has not found any regular income yet. Tap “Count it” next to your salary below.','Aplikacija još nije prepoznala redoviti prihod. Dolje kod svoje plaće dodirni „Uračunaj“.'],['Einmalig oder unregelmäßig · zählt nicht mit','One-off or irregular · not counted','Jednokratno ili neredovito · ne računa se'],['zählt nicht mit','not counted','ne računa se'],['Zählt mit','Counts','Računa se'],['Von dir so eingestellt.','Set by you.','Tvoja postavka.'],
 ['In {n} Monat kam nichts, deshalb ist „üblich“ der Durchschnitt über alle {n} Monate.','Nothing came in for {n} month, so “usual” is the average over all {n} months.','U {n} mjesecu nije stiglo ništa, zato je „uobičajeno“ prosjek svih {n} {mjeseca|mjeseca|mjeseci}.'],['In {n} Monaten kam nichts, deshalb ist „üblich“ der Durchschnitt über alle {n} Monate.','Nothing came in for {n} months, so “usual” is the average over all {n} months.','U {n} {mjesecu|mjeseca|mjeseci} nije stiglo ništa, zato je „uobičajeno“ prosjek svih {n} {mjeseca|mjeseca|mjeseci}.'],['so nicht erreichbar','not reachable like this','ovako nije dostižno'],['schon möglich','already possible','već moguće'],['in {n} Monat','in {n} month','za {n} mjesec'],['in {n} Monaten','in {n} months','za {n} {mjesec|mjeseca|mjeseci}'],['Zähler-Nr. {s}','Meter no. {s}','Br. brojila {s}'],['Nr. {s}','No. {s}','Br. {s}'],['Letzter Stand','Last reading','Zadnje stanje'],['noch keiner','none yet','još nema'],['im Zweck','in the reference','u opisu'],['Zuordnung vergessen','Forget assignment','Zaboravi razvrstavanje'],['Stand vom {n} fehlt bei: {s}. Bis du ihn unter Konten nachträgst, rechnet die App dort mit dem ersten bekannten Stand.','The balance of {n} is missing for: {s}. Until you add it under Accounts, the app uses the first known balance there.','Nedostaje stanje na dan {n} za: {s}. Dok ga ne upišeš pod Računi, aplikacija ondje računa s prvim poznatim stanjem.'],['{n} Zahlung','{n} payment','{n} plaćanje'],['{n} Zahlungen','{n} payments','{n} {plaćanje|plaćanja|plaćanja}'],['Ø {n} pro Monat','avg. {n} per month','Ø {n} mjesečno'],['Keine Buchungen.','No transactions.','Nema transakcija.'],
 ['Einnahmen = Mieten, Firma und Sonstiges. Nicht dabei:','Income = rents, business and other. Not included:','Prihodi = najmovi, tvrtka i ostalo. Nije uključeno:'],['Erstattungen (Finanzamt, Stadt) und Krankenkasse.','Refunds (tax office, city) and health insurance.','Povrati (Finanzamt, grad) i zdravstveno osiguranje.'],['{n} Miete + {n} Kaution','{n} rent + {n} deposit','{n} najam + {n} polog'],['Bar / ohne Konto','Cash / no account','Gotovina / bez računa'],['Brutto und Netto der Mieten anzeigen','Show gross and net rents','Prikaži bruto i neto najamnine'],['tippen für Netto ›','tap for net ›','dodirni za neto ›'],['noch bei Porezna melden','still to be reported to Porezna','još prijaviti Poreznoj'],['Dokument löschen','Delete document','Obriši dokument'],['Bei der Porezna gemeldet?','Reported to Porezna?','Prijavljeno Poreznoj?'],['{n} Datei','{n} file','{n} datoteka'],['{n} Dateien','{n} files','{n} {datoteka|datoteke|datoteka}'],['Fotos werden verkleinert, PDFs bis {n} MB.','Photos are reduced in size, PDFs up to {n} MB.','Fotografije se smanjuju, PDF-ovi do {n} MB.'],['{s} ist größer als 5 MB.','{s} is larger than 5 MB.','Datoteka {s} je veća od 5 MB.'],['Wird verschlüsselt gespeichert …','Saving encrypted …','Sprema se šifrirano …'],['Speichern fehlgeschlagen','Saving failed','Spremanje nije uspjelo'],['Speichern fehlgeschlagen: bitte erneut versuchen.','Saving failed: please try again.','Spremanje nije uspjelo: pokušaj ponovno.'],['Speicher voll.','storage full.','memorija je puna.'],['keine Verbindung.','no connection.','nema veze.'],['bitte erneut versuchen.','please try again.','pokušaj ponovno.'],['Dokument gespeichert.','Document saved.','Dokument spremljen.'],['{n} Angabe übernommen.','{n} detail taken over.','Preuzeto podataka: {n}.'],
 ['{n} Angaben übernommen.','{n} details taken over.','Preuzeto podataka: {n}.'],['{n} Dokumente gespeichert.','{n} documents saved.','Spremljeno dokumenata: {n}.'],['Datei nicht gefunden. Sie liegt evtl. nur auf einem anderen Gerät.','File not found. It may only be on another device.','Datoteka nije pronađena. Možda je samo na drugom uređaju.'],['Öffnen fehlgeschlagen.','Could not open it.','Otvaranje nije uspjelo.'],['Noch keine Zähler. Lege mit „+ Zähler“ deinen ersten Wasser- oder Stromzähler an.','No meters yet. Use “+ Meter” to add your first water or electricity meter.','Još nema brojila. S „+ Brojilo“ dodaj prvo brojilo za vodu ili struju.'],['{n} in Arbeit','{n} in progress','{n} u tijeku'],['geplant für {n}','planned for {n}','planirano za {n}'],['bezahlt {n}','paid {n}','plaćeno {n}'],['ca. {n}','approx. {n}','oko {n}'],['auf alle vermieteten verteilt','split across all rented units','raspodijeljeno na sve iznajmljene'],['nur {s}','only {s}','samo {s}'],['Noch keine – z. B. Herd, Boiler, Klimaanlage','None yet – e.g. stove, water heater, air conditioner','Još ništa – npr. štednjak, bojler, klima'],['{n} Eintrag','{n} entry','{n} unos'],['Steuer gerechnet mit {n} der Miete × {n}','Tax calculated with {n} of the rent × {n}','Porez izračunat s {n} najma × {n}'],['Eine Schätzung, keine Steuerberatung.','An estimate, not tax advice.','Procjena, nije porezno savjetovanje.'],['Hier notierst du z. B. Steuernummern, Ansprechpartner bei Behörden oder wo Unterlagen liegen.','Note things like tax numbers, contacts at authorities or where documents are kept.','Ovdje zapiši npr. porezne brojeve, kontakte u uredima ili gdje se nalaze dokumenti.'],
 ['Unter 3 % netto: Das Geld wäre anderswo oft ähnlich gut angelegt.','Below 3 % net: the money would often do just as well elsewhere.','Ispod 3 % neto: novac bi drugdje često bio jednako dobro uložen.'],['Prüfe Miete und Fixkosten.','Check the rent and fixed costs.','Provjeri najam i fiksne troškove.'],['3–5 % netto: ein ordentlicher Wert für vermietete Wohnungen.','3–5 % net: a decent value for rented flats.','3–5 % neto: solidna vrijednost za iznajmljene stanove.'],['Über 5 % netto: ein guter Wert.','Above 5 % net: a good value.','Iznad 5 % neto: dobra vrijednost.'],['Auf den heutigen Wert unter 3 % netto: Verkaufen und anders anlegen könnte ähnlich viel bringen.','Below 3 % net on today’s value: selling and investing elsewhere could bring about as much.','Ispod 3 % neto na današnju vrijednost: prodaja i drugo ulaganje mogli bi donijeti otprilike isto.'],['Auf den heutigen Wert 3–5 % netto: ein ordentlicher Wert für vermietete Wohnungen.','3–5 % net on today’s value: a decent value for rented flats.','3–5 % neto na današnju vrijednost: solidno za iznajmljene stanove.'],['Auf den heutigen Wert über 5 % netto: ein guter Wert.','Above 5 % net on today’s value: a good value.','Iznad 5 % neto na današnju vrijednost: dobra vrijednost.'],['netto auf den heutigen Wert','net on today’s value','neto na današnju vrijednost'],['ohne selbst genutzte Wohnung','without the flat you use yourself','bez stana za vlastitu upotrebu'],['Brutto','Gross','Bruto'],['Netto','Net','Neto'],['Überschuss','Surplus','Višak'],['Amortisiert','Paid back','Povrat'],['Jahresmiete geteilt durch Kaufpreis.','annual rent divided by the purchase price.','godišnji najam podijeljen s kupovnom cijenom.'],
 ['nach Fixkosten und geschätzter Steuer.','after fixed costs and estimated tax.','nakon fiksnih troškova i procijenjenog poreza.'],['was im Monat übrig bleibt.','what is left over each month.','što mjesečno ostane.'],['nach so vielen Jahren hat das Objekt den Kaufpreis wieder eingespielt. Kredite, Leerstand und Wertsteigerung sind nicht eingerechnet. Die Ampel-Grenzen (3 % und 5 %) sind übliche Faustregeln.','after this many years the property has earned back its purchase price. Loans, vacancy and value growth are not included. The traffic light limits (3 % and 5 %) are common rules of thumb.','nakon toliko godina objekt vrati kupovnu cijenu. Krediti, prazni mjeseci i rast vrijednosti nisu uračunati. Granice semafora (3 % i 5 %) uobičajena su pravila.'],['Heutiger Wert','Current value','Današnja vrijednost'],['geschätzt','estimated','procjena'],['Die Rendite auf den heutigen Wert zeigt, was dein Geld bringt, wenn du jetzt verkaufen könntest. Liegt sie deutlich unter der Kauf-Rendite, ist das Objekt vor allem im Wert gestiegen.','The yield on today’s value shows what your money earns if you could sell now. If it is clearly below the purchase yield, the property has mainly gained in value.','Prinos na današnju vrijednost pokazuje što ti novac donosi kad bi se objekt sada prodao. Ako je znatno ispod prinosa na kupnju, objektu je uglavnom porasla vrijednost.'],['dann siehst du Wertzuwachs und Rendite auf den aktuellen Wert.','then you see the value gain and the yield on the current value.','tada vidiš porast vrijednosti i prinos na današnju vrijednost.'],['Nicht vermietet oder selbst genutzt','Not rented or used by yourself','Nije iznajmljeno ili je za vlastitu upotrebu'],['Anteil Kaufpreis {n}','Share of purchase price {n}','Udio kupovne cijene {n}'],
 ['heutiger Wert anteilig {n}','share of current value {n}','udio današnje vrijednosti {n}'],['Heutiger Wert anteilig {n}','Share of current value {n}','Udio današnje vrijednosti {n}'],['Fixkosten-Anteil {n}/Mt.','Share of fixed costs {n}/mo.','Udio fiksnih troškova {n}/mj.'],['Netto darauf {n}','net on it {n}','neto na to {n}'],['Kaufpreis und Fixkosten sind nach Wohnfläche (m²) auf die Wohnungen verteilt.','Purchase price and fixed costs are split across the flats by living area (m²).','Kupovna cijena i fiksni troškovi raspodijeljeni su na stanove po površini (m²).'],['Kaufpreis und Fixkosten sind nach Miethöhe auf die Wohnungen verteilt.','Purchase price and fixed costs are split across the flats by rent.','Kupovna cijena i fiksni troškovi raspodijeljeni su na stanove po visini najma.'],['Kaufpreis, heutiger Wert und Fixkosten sind nach Wohnfläche (m²) auf die Wohnungen verteilt.','Purchase price, current value and fixed costs are split across the flats by living area (m²).','Kupovna cijena, današnja vrijednost i fiksni troškovi raspodijeljeni su na stanove po površini (m²).'],['Kaufpreis, heutiger Wert und Fixkosten sind nach Miethöhe auf die Wohnungen verteilt.','Purchase price, current value and fixed costs are split across the flats by rent.','Kupovna cijena, današnja vrijednost i fiksni troškovi raspodijeljeni su na stanove po visini najma.'],['Trägst du bei allen Wohnungen die m² ein, verteilt die App nach Fläche.','If you enter the m² for all flats, the app splits by area.','Upišeš li m² za sve stanove, aplikacija raspodjeljuje po površini.'],['Die Prozentzahl rechts ist die Rendite auf den heutigen Wert.','The percentage on the right is the yield on today’s value.','Postotak desno je prinos na današnju vrijednost.'],
 ['Die Prozentzahl rechts bezieht sich auf den Kaufpreis.','The percentage on the right refers to the purchase price.','Postotak desno odnosi se na kupovnu cijenu.'],['Kennst du den echten Anteil einer Wohnung, trag ihn unter Wohnung → Bearbeiten → „Anteil am Kaufpreis“ ein.','If you know the real share of a flat, enter it under Flat → Edit → “Share of purchase price”.','Znaš li stvarni udio stana, upiši ga pod Stan → Uredi → „Udio u kupovnoj cijeni“.'],['Die App rechnet: Miete × versteuerter Anteil × Steuersatz. Nur eine Schätzung für die Rendite.','The app calculates: rent × taxable share × tax rate. Only an estimate for the yield.','Aplikacija računa: najam × oporezivi dio × porezna stopa. Samo procjena za prinos.'],['Kroatien (70 % × 12 %)','Croatia (70 % × 12 %)','Hrvatska (70 % × 12 %)'],['Deutschland (100 % × 30 %)','Germany (100 % × 30 %)','Njemačka (100 % × 30 %)'],['Versteuerter Anteil (%)','Taxable share (%)','Oporezivi dio (%)'],['Steuersatz (%)','Tax rate (%)','Porezna stopa (%)'],['Kroatien: 30 % der Miete gelten pauschal als Kosten; der Satz hängt von deiner Gemeinde ab. Deutschland: Trage deinen persönlichen Grenzsteuersatz ein; der Anteil sinkt, wenn du Abschreibung und Werbungskosten berücksichtigst.','Croatia: 30 % of the rent counts as flat-rate costs; the rate depends on your municipality. Germany: enter your personal marginal tax rate; the share is lower if you take depreciation and expenses into account.','Hrvatska: 30 % najma paušalno se priznaje kao trošak; stopa ovisi o tvojoj općini. Njemačka: upiši svoju graničnu poreznu stopu; dio je manji ako uračunaš amortizaciju i troškove.'],['z. B. Porezna uprava Pula','e.g. Porezna uprava Pula','npr. Porezna uprava Pula'],
 ['inkl. {n} von Hand, Bank hat noch nicht bestätigt','incl. {n} entered by hand, not confirmed by the bank yet','uklj. {n} ručno uneseno, banka još nije potvrdila'],['Noch kein Konto angelegt.','No account created yet.','Još nema računa.'],['Kredite {n}','Loans {n}','Krediti {n}'],['Rate {n}','Instalment {n}','Rata {n}'],['Rate deckt die Zinsen nicht','Instalment does not cover the interest','Rata ne pokriva kamate'],['abbezahlt {l}','paid off {l}','otplaćeno {l}'],['Trag deine Bankkredite ein, z. B. Immobilien- oder Autokredit. Die App rechnet Restschuld, Zins und Tilgung und zeigt dein Vermögen nach Abzug der Schulden.','Enter your bank loans, e.g. a property or car loan. The app calculates remaining debt, interest and repayment and shows your net worth after debts.','Upiši svoje bankovne kredite, npr. stambeni ili auto kredit. Aplikacija računa ostatak duga, kamate i otplatu te prikazuje imovinu nakon odbitka dugova.'],['Restschuld und Stand findest du im Kontoauszug oder Jahresauszug der Bank. Mit dem Suchwort erkennt die App die Rate im Bankabruf und rechnet die Restschuld selbst weiter.','You find the remaining debt and its date in the bank or annual statement. With the keyword, the app recognises the instalment in the bank data and keeps the remaining debt up to date.','Ostatak duga i datum nalaze se na bankovnom ili godišnjem izvatku. Pomoću ključne riječi aplikacija prepoznaje ratu u podacima banke i sama dalje računa ostatak duga.'],['Gerechnet aus {n} erkannten Rate seit {n}.','Calculated from {n} recognised instalment since {n}.','Izračunato iz {n} prepoznate rate od {n}.'],['Gerechnet aus {n} erkannten Raten seit {n}.','Calculated from {n} recognised instalments since {n}.','Izračunato iz {n} {prepoznate rate|prepoznate rate|prepoznatih rata} od {n}.'],
 ['Gerechnet nach Plan seit {n} (eine Rate pro Monat).','Calculated by plan since {n} (one instalment per month).','Izračunato po planu od {n} (jedna rata mjesečno).'],['Ordnest du die Raten im Umsatz diesem Kredit zu, rechnet die App mit den echten Zahlungen.','If you assign the instalments to this loan in the transactions, the app uses the real payments.','Razvrstaš li rate u transakcijama ovom kreditu, aplikacija računa sa stvarnim uplatama.'],['Kleine Abweichungen zur Bank sind normal.','Small differences to the bank are normal.','Mala odstupanja od banke su normalna.'],['Korrigiere die Restschuld einmal im Jahr über „Bearbeiten“.','Correct the remaining debt once a year via “Edit”.','Jednom godišnje ispravi ostatak duga preko „Uredi“.'],['Die Rate ist nicht höher als die Zinsen. So wird der Kredit nie kleiner. Prüfe Zinssatz und Rate.','The instalment is not higher than the interest. This way the loan never gets smaller. Check the interest rate and instalment.','Rata nije veća od kamata. Tako se kredit nikad ne smanjuje. Provjeri kamatnu stopu i ratu.'],['Betrag, z. B. 5000','Amount, e.g. 5000','Iznos, npr. 5000'],['Rendite auf Eigenkapital: Überschuss minus Kreditzinsen, geteilt durch dein eigenes Geld im Objekt. Die Tilgung zählt nicht als Kosten, weil sie deine Schulden senkt.','Return on equity: surplus minus loan interest, divided by your own money in the property. Repayment does not count as a cost because it reduces your debt.','Prinos na vlastiti kapital: višak minus kamate, podijeljeno s tvojim novcem u objektu. Otplata glavnice ne računa se kao trošak jer smanjuje dug.'],
 ['Der Kredit ist so hoch wie der Kaufpreis oder höher, deshalb gibt es keine Eigenkapital-Rendite.','The loan is as high as the purchase price or higher, so there is no return on equity.','Kredit je jednak kupovnoj cijeni ili veći, zato nema prinosa na vlastiti kapital.'],['Trag beim Kredit die ursprüngliche Summe ein, dann rechnet die App die Rendite auf dein Eigenkapital.','Enter the original amount for the loan, then the app calculates the return on your equity.','Kod kredita upiši početni iznos pa aplikacija računa prinos na tvoj vlastiti kapital.'],['Dann zeigt die App unter Konten deine Restschuld, Zins und Tilgung und dein Vermögen nach Abzug der Schulden. Du kannst das später unter Mehr → Konto, Sicherheit & Backup ändern.','Then the app shows your remaining debt, interest and repayment and your net worth after debts under Accounts. You can change this later under More → Account, security & backup.','Tada aplikacija pod Računi prikazuje ostatak duga, kamate i otplatu te imovinu nakon odbitka dugova. To kasnije možeš promijeniti pod Više → Račun, sigurnost i sigurnosna kopija.'],['von Hand','by hand','ručno'],['Fehler beim letzten Abruf','error at the last fetch','greška pri zadnjem dohvaćanju'],['Zurück zu Mehr','Back to More','Natrag na Više'],['Ausgaben & Umsätze','Expenses & transactions','Troškovi i transakcije'],['z. B. Schätzung Makler','e.g. agent’s estimate','npr. procjena agenta'],['Für die Rendite. Z. B. Kauf 2015 und später ein Ausbau.','For the yield. E.g. purchase in 2015 and an extension later.','Za prinos. Npr. kupnja 2015. i kasnije dogradnja.'],['Selbst genutzt (keine Miete, zählt nicht zur Rendite)','Used by yourself (no rent, not part of the yield)','Za vlastitu upotrebu (bez najma, ne ulazi u prinos)'],
 ['Kroatien: Mietvertrag innerhalb von 8 Tagen über','Croatia: submit the lease within 8 days via','Hrvatska: ugovor o najmu u roku od 8 dana preko'],['→ Zahtjevi → RPO mit Vertrag als Anhang. Bei Beglaubigung oder Solemnisierung meldet der Notar ihn selbst.','→ Zahtjevi → RPO with the contract attached. If it is certified or solemnised, the notary reports it himself.','→ Zahtjevi → RPO s ugovorom u prilogu. Kod ovjere ili solemnizacije prijavljuje ga sam bilježnik.'],['Auf welches Konto?','To which account?','Na koji račun?'],['Wählst du ein Konto, zählt der Betrag sofort im Kontostand mit. Kommt die Buchung später über die Bank, legt die App beide zusammen.','If you choose an account, the amount counts in the balance right away. When the transaction later arrives from the bank, the app merges the two.','Odabereš li račun, iznos se odmah računa u stanje. Kad transakcija kasnije stigne iz banke, aplikacija ih spaja.'],['Es wurde keine Buchung erkannt. Öffne „Spalten prüfen“ und wähle Datum und Betrag.','No transaction was recognised. Open “Check columns” and choose date and amount.','Nije prepoznata nijedna transakcija. Otvori „Provjeri stupce“ i odaberi datum i iznos.'],['Von welchem Konto?','From which account?','S kojeg računa?'],['Verwendungszweck','Payment reference','Opis plaćanja'],['Soll/Haben','Debit/credit','Duguje/potražuje'],['Name der Gegenseite','Name of the other party','Naziv druge strane'],['Konto „{q}“ löschen?','Delete account “{q}”?','Obrisati račun „{q}“?'],['Heutiger Wert ist keine gültige Zahl.','The current value is not a valid number.','Današnja vrijednost nije ispravan broj.'],['Betrag in Zeile {n} ist keine gültige Zahl.','The amount in row {n} is not a valid number.','Iznos u retku {n} nije ispravan broj.'],
 ['Wohnfläche ist keine gültige Zahl.','The living area is not a valid number.','Površina stana nije ispravan broj.'],['Anteil am Kaufpreis ist keine gültige Zahl.','The share of the purchase price is not a valid number.','Udio u kupovnoj cijeni nije ispravan broj.'],['„{q}“ mit allen Einheiten löschen? Die Umsätze bleiben erhalten.','Delete “{q}” with all units? The transactions are kept.','Obrisati „{q}“ sa svim jedinicama? Transakcije ostaju.'],['„{q}“ löschen? Zugeordnete Mieten werden wieder offen.','Delete “{q}”? Assigned rents become open again.','Obrisati „{q}“? Razvrstane najamnine ponovno postaju otvorene.'],['Bitte einen gültigen Betrag eingeben.','Please enter a valid amount.','Unesi ispravan iznos.'],['Bitte eingeben, was du kaufen möchtest.','Please enter what you want to buy.','Upiši što želiš kupiti.'],['Bitte die Restschuld eingeben.','Please enter the remaining debt.','Unesi ostatak duga.'],['Bitte einen gültigen Zinssatz eingeben.','Please enter a valid interest rate.','Unesi ispravnu kamatnu stopu.'],['Bitte die Monatsrate eingeben.','Please enter the monthly payment.','Unesi mjesečnu ratu.'],['Ursprüngliche Summe ist keine gültige Zahl.','The original amount is not a valid number.','Početni iznos nije ispravan broj.'],['Gerechnet mit gleicher Rate. Prüfe im Kreditvertrag, ob und wie viel Sondertilgung erlaubt ist und ob die Bank dafür eine Gebühr verlangt.','Calculated with the same instalment. Check in the loan contract whether and how much extra repayment is allowed and whether the bank charges a fee for it.','Izračunato s istom ratom. U ugovoru o kreditu provjeri je li i koliko dopuštena prijevremena otplata i naplaćuje li banka naknadu.'],['Kredite findest du unter Konten.','You find loans under Accounts.','Kredite nalaziš pod Računi.'],
 ['Kredite sind eingeschaltet. Du findest sie unter Konten.','Loans are turned on. You find them under Accounts.','Krediti su uključeni. Nalaze se pod Računi.'],['Kredite sind ausgeblendet. Deine Daten bleiben gespeichert.','Loans are hidden. Your data stays saved.','Krediti su skriveni. Podaci ostaju spremljeni.'],['Erledigt. Nächster Termin: {n}','Done. Next date: {n}','Riješeno. Sljedeći termin: {n}'],['Gespeichert. Für Mitteilungen aufs Handy melde dich unter Mehr → Konto an.','Saved. For notifications on your phone, sign in under More → Account.','Spremljeno. Za obavijesti na mobitel prijavi se pod Više → Račun.'],['Gespeichert. Du bekommst am {n} um {n}:{n} eine Mitteilung.','Saved. You will get a notification on {n} at {n}:{n}.','Spremljeno. Obavijest dobivaš {n} u {n}:{n}.'],['Bitte gültige Prozentwerte eingeben.','Please enter valid percentages.','Unesi ispravne postotke.'],['Bitte einen Titel eingeben.','Please enter a title.','Unesi naslov.'],['Das Foto wird noch gespeichert, bitte kurz warten.','The photo is still being saved, please wait a moment.','Fotografija se još sprema, pričekaj trenutak.'],['Kategorie „{t}“ entfernen?','Remove category “{t}”?','Ukloniti kategoriju „{t}“?'],['Der Betrag ist nicht höher als die Miete, also keine Kaution enthalten.','The amount is not higher than the rent, so it contains no deposit.','Iznos nije veći od najamnine, dakle ne sadrži polog.'],['Gemerkt. {n} weiterer offener Umsatz von diesem Empfänger wurde gleich mit zugeordnet.','Remembered. {n} more open transaction with this name was assigned as well.','Zapamćeno. Odmah je razvrstana još {n} otvorena transakcija s ovim imenom.'],
 ['Gemerkt. {n} weitere offene Umsätze von diesem Empfänger wurden gleich mit zugeordnet.','Remembered. {n} more open transactions with this name were assigned as well.','Zapamćeno. Odmah su razvrstane i ostale otvorene transakcije s ovim imenom: {n}.'],['Gehört das zu einer Immobilie? Dann rechts das Objekt wählen.','Does this belong to a property? Then choose it on the right.','Pripada li to nekretnini? Tada desno odaberi objekt.'],['Die Umsätze werden täglich um {s} Uhr abgerufen und verschlüsselt für dich bereitgelegt. Nächster Abruf: {t}.','Transactions are fetched every day at {s} and stored encrypted for you. Next fetch: {t}.','Transakcije se dohvaćaju svaki dan u {s} i šifrirano spremaju za tebe. Sljedeće dohvaćanje: {t}.'],['Automatischer Abruf ist eingerichtet. Uhrzeiten werden geladen …','Automatic fetching is set up. Loading the times …','Automatsko dohvaćanje je postavljeno. Učitavaju se vremena …'],['Beim letzten Abruf brach die Verbindung zum Server ab.','The connection to the server broke off at the last fetch.','Pri zadnjem dohvaćanju prekinula se veza s poslužiteljem.'],['Beim letzten Abruf kam ein Fehler von der Bank ({s}). Meist ist das vorübergehend.','At the last fetch the bank returned an error ({s}). This is usually temporary.','Pri zadnjem dohvaćanju banka je javila grešku ({s}). To je obično privremeno.'],['DJ Capital – Wiederherstellungscode','DJ Capital – recovery code','DJ Capital – kod za oporavak'],['Gut aufbewahren. Damit kann man ein neues Passwort festlegen.','Keep it safe. It can be used to set a new password.','Dobro ga čuvaj. Njime se može postaviti nova lozinka.'],
 ['Sprich rechtzeitig mit der Bank über die Anschlussfinanzierung und hol Vergleichsangebote ein.','Talk to the bank about refinancing in good time and get comparison offers.','Na vrijeme razgovaraj s bankom o refinanciranju i zatraži usporedne ponude.'],['Neue Rechnung eingegangen.','New invoice received.','Stigao je novi račun.'],['{n} neue Rechnungen eingegangen.','{n} new invoices received.','Stiglo novih računa: {n}.'],['Die Rechnung konnte nicht geladen werden.','The invoice could not be loaded.','Račun se nije mogao učitati.'],['heute fällig','due today','dospijeva danas'],['Bezahlt am {n}','Paid on {n}','Plaćeno {n}'],['bezahlt am {n}','paid on {n}','plaćeno {n}'],['Deine eigene Rechnung an einen Kunden','Your own invoice to a customer','Tvoj vlastiti račun kupcu'],['Eingegangen am {n}','Received on {n}','Primljeno {n}'],['eingegangen {n}','received {n}','primljeno {n}'],['Rechnung {n}','Invoice {n}','Račun {n}'],['Rechnung {n}/{n}','Invoice {n}/{n}','Račun {n}/{n}'],['Bitte prüfen: In der E-Mail war keine eindeutige Rechnung. Ist das keine Rechnung, tippe „Keine Rechnung“.','Please check: the email contained no clear invoice. If this is not an invoice, tap “Not an invoice”.','Provjeri: u e-poruci nije bio jasan račun. Ako to nije račun, dodirni „Nije račun“.'],['Nicht als Rechnung gezählt: {s}','Not counted as an invoice: {s}','Nije uračunato kao račun: {s}'],['Wird per Lastschrift abgebucht, die App hakt sie dann selbst ab.','Paid by direct debit, the app then ticks it off itself.','Naplaćuje se izravnim terećenjem, aplikacija ga tada sama označi.'],['Wird per Lastschrift abgebucht ({s}), die App hakt sie dann selbst ab.','Paid by direct debit ({s}), the app then ticks it off itself.','Naplaćuje se izravnim terećenjem ({s}), aplikacija ga tada sama označi.'],
 ['{n} offen','{n} open','{n} otvoreno'],['Für Rechnungen aus Gmail brauchst du ein Konto in der App.','For invoices from Gmail you need an account in the app.','Za račune iz Gmaila treba ti račun u aplikaciji.'],['Melde dich an, damit Rechnungen aus deiner Gmail automatisch hier erscheinen.','Sign in so that invoices from your Gmail appear here automatically.','Prijavi se da se računi iz tvog Gmaila ovdje automatski pojave.'],['Ein kleines Skript in deinem Google-Konto schickt neue Rechnungen verschlüsselt an die App.','A small script in your Google account sends new invoices to the app, encrypted.','Mala skripta u tvom Google računu šifrirano šalje nove račune aplikaciji.'],['Dein Handy meldet sich, sobald eine Rechnung da ist, auch wenn die App zu ist.','Your phone notifies you as soon as an invoice arrives, even if the app is closed.','Mobitel ti javlja čim stigne račun, i kad je aplikacija zatvorena.'],['Keine offenen Rechnungen. Neue Rechnungen aus Gmail erscheinen hier von selbst.','No open invoices. New invoices from Gmail appear here by themselves.','Nema otvorenih računa. Novi računi iz Gmaila pojavljuju se ovdje sami.'],['Das Skript in deinem Google-Konto prüft jede Stunde. Die App hakt Rechnungen von selbst ab, sobald die Zahlung im Bankabruf auftaucht.','The script in your Google account checks every hour. The app ticks off invoices by itself as soon as the payment appears in the bank data.','Skripta u tvom Google računu provjerava svaki sat. Aplikacija sama označi račun čim se plaćanje pojavi u podacima banke.'],['Der Server ist nicht erreichbar. Ist der neue Worker eingespielt?','The server cannot be reached. Has the new worker been installed?','Poslužitelj nije dostupan. Je li novi worker postavljen?'],
 ['Einmalig, dauert etwa 3 Minuten','Once only, takes about 3 minutes','Samo jednom, traje oko 3 minute'],['Öffne','Open','Otvori'],['(am besten am Computer), melde dich mit deinem Gmail-Konto an und tippe auf','(best on a computer), sign in with your Gmail account and tap','(najbolje na računalu), prijavi se svojim Gmail računom i dodirni'],['Neues Projekt','New project','Novi projekt'],['Lösche den vorhandenen Text, füge das Skript ein und speichere (Diskette oben).','Delete the existing text, paste the script and save (disk icon at the top).','Obriši postojeći tekst, zalijepi skriptu i spremi (disketa gore).'],['Wähle oben die Funktion','At the top choose the function','Gore odaberi funkciju'],['und tippe auf','and tap','i dodirni'],['Ausführen','Run','Pokreni'],['Google fragt nach Berechtigungen:','Google asks for permissions:','Google traži dopuštenja:'],['Berechtigungen prüfen','Review permissions','Pregledaj dopuštenja'],['→ dein Konto →','→ your account →','→ tvoj račun →'],['Erweitert','Advanced','Napredno'],['Zu Unbenanntes Projekt (unsicher) wechseln','Go to Untitled project (unsafe)','Idi na Projekt bez naslova (nesigurno)'],['Zulassen','Allow','Dopusti'],['. Die Warnung kommt, weil Google dein eigenes Skript nicht geprüft hat.','. The warning appears because Google has not reviewed your own script.','. Upozorenje se pojavljuje jer Google nije provjerio tvoju vlastitu skriptu.'],['Fertig. Das Skript schaut jetzt jede Stunde nach neuen Rechnungen.','Done. The script now looks for new invoices every hour.','Gotovo. Skripta sada svaki sat traži nove račune.'],['Firma › Q1–Q4 › Monat','Firma › Q1–Q4 › month','Firma › Q1–Q4 › mjesec'],
 ['. Für ältere Rechnungen oben einmal die Funktion','. For older invoices, once choose the function','. Za starije račune gore jednom odaberi funkciju'],['wählen und','at the top and','i dodirni'],['. Google fragt dabei einmal nach Zugriff auf Drive.','. Google then asks once for access to Drive.','. Google pritom jednom traži pristup Driveu.'],['Im Skript steht ein geheimer Schlüssel nur für dein Konto. Gib es nicht weiter. „Skript neu erstellen“ macht den alten Schlüssel ungültig.','The script contains a secret key only for your account. Do not pass it on. “Create new script” makes the old key invalid.','U skripti je tajni ključ samo za tvoj račun. Ne daj je nikome. „Izradi novu skriptu“ poništava stari ključ.'],['Dieses Gerät oder dieser Browser kann keine Mitteilungen empfangen. Installiere die App über Chrome.','This device or browser cannot receive notifications. Install the app via Chrome.','Ovaj uređaj ili preglednik ne može primati obavijesti. Instaliraj aplikaciju preko Chromea.'],['Mitteilungen sind blockiert. Erlaube sie in den Einstellungen des Handys für My Capital.','Notifications are blocked. Allow them for My Capital in the phone settings.','Obavijesti su blokirane. Dopusti ih za My Capital u postavkama mobitela.'],['Mitteilungen sind eingeschaltet.','Notifications are turned on.','Obavijesti su uključene.'],['Mitteilungen konnten nicht eingeschaltet werden.','Notifications could not be turned on.','Obavijesti se nisu mogle uključiti.'],['Für welche Immobilie','For which property','Za koju nekretninu'],['Als „keine Rechnung“ markiert.','Marked as “not an invoice”.','Označeno kao „nije račun“.'],['Entfernt','Removed','Uklonjeno'],['„{q}“ steht nicht mehr bei den Rechnungen.','“{q}” is no longer in the invoices.','„{q}“ više nije među računima.'],
 ['Sollen E-Mails von','Should emails from','Želiš li da se e-poruke od'],['künftig nie mehr als Rechnung erkannt werden?','never be recognised as an invoice again?','ubuduće više nikad ne prepoznaju kao račun?'],['Nein, nur diese','No, only this one','Ne, samo ovaj'],['Ja, Absender ignorieren','Yes, ignore the sender','Da, zanemari pošiljatelja'],['Von diesem Absender kommen keine Rechnungen mehr.','No more invoices will come from this sender.','Od ovog pošiljatelja više neće dolaziti računi.'],['Keine neuen Rechnungen.','No new invoices.','Nema novih računa.'],['Mitteilung ist unterwegs.','Notification is on its way.','Obavijest je na putu.'],['Kein Gerät für Mitteilungen angemeldet.','No device registered for notifications.','Nijedan uređaj nije prijavljen za obavijesti.'],['Der Server ist nicht erreichbar.','The server cannot be reached.','Poslužitelj nije dostupan.'],['Skript kopiert.','Script copied.','Skripta kopirana.'],['Aus deinen Buchungen der letzten Monate','From your transactions of the last months','Iz tvojih transakcija zadnjih mjeseci'],['{n} schon gespart','{n} already saved','{n} već ušteđeno'],['Berechnung ansehen','View calculation','Pogledaj izračun'],['Aggressiv: alles Verzichtbare fällt weg.','Aggressive: everything you can do without is dropped.','Agresivno: otpada sve bez čega se može.'],['Normal: überall etwas weniger, ohne großen Verzicht.','Normal: a little less everywhere, without giving up much.','Normalno: svugdje malo manje, bez velikog odricanja.'],['Normal brächte {n} im Monat.','Normal would bring {n} per month.','Normalno bi donijelo {n} mjesečno.'],['Aggressiv brächte {n} im Monat.','Aggressive would bring {n} per month.','Agresivno bi donijelo {n} mjesečno.'],
 ['Noch zu wenig Daten. Sobald Umsätze aus drei Monaten da sind, rechnet die App den Plan aus.','Not enough data yet. As soon as there are transactions from three months, the app calculates the plan.','Još premalo podataka. Čim budu tu transakcije iz tri mjeseca, aplikacija izračuna plan.'],['{n} Umsatz ist noch nicht zugeordnet. Der Plan wird genauer, wenn du sie einsortierst.','{n} transaction is not assigned yet. The plan gets more accurate if you sort it.','{n} transakcija još nije razvrstana. Plan je točniji kad je razvrstaš.'],['{n} Umsätze sind noch nicht zugeordnet. Der Plan wird genauer, wenn du sie einsortierst.','{n} transactions are not assigned yet. The plan gets more accurate if you sort them.','{n} {transakcija još nije razvrstana|transakcije još nisu razvrstane|transakcija još nije razvrstano}. Plan je točniji kad ih razvrstaš.'],['Mit Plan: {t}','With the plan: {t}','S planom: {t}'],['Als gekauft markieren','Mark as bought','Označi kao kupljeno'],['Noch kein Wunsch eingetragen. Der Sparplan zeigt trotzdem, was möglich ist.','No wish entered yet. The savings plan still shows what is possible.','Još nema upisane želje. Plan štednje ipak pokazuje što je moguće.'],['Bleibt, hier sparst du nicht','Stays, you do not save here','Ostaje, ovdje ne štediš'],['Noch keine Ausgaben, bei denen sich Sparen lohnt.','No expenses yet where saving is worthwhile.','Još nema troškova na kojima se isplati štedjeti.'],
 ['Kreditkarte: Die Abrechnung zeigt nicht, wofür das Geld ausgegeben wurde. Schau hinein, dort stecken oft Abos und Spontankäufe.','Credit card: the statement does not show what the money was spent on. Take a look, subscriptions and impulse buys often hide there.','Kreditna kartica: izvod ne pokazuje na što je novac potrošen. Pogledaj ga, tamo se često kriju pretplate i spontane kupnje.'],['Nicht angetastet: {t}.','Not touched: {t}.','Bez promjene: {t}.'],['Foto vom Kassenbon, ein Bild aus der Galerie oder eine PDF.','A photo of the receipt, a picture from the gallery or a PDF.','Fotografija računa, slika iz galerije ili PDF.'],['Keine Termine. Mit + legst du eigene an, zum Beispiel Versicherungen oder Komunalna naknada.','No dates. Use + to add your own, for example insurance payments or komunalna naknada.','Nema termina. S + dodaješ vlastite, na primjer osiguranje ili komunalnu naknadu.'],['Erinnerung bearbeiten','Edit reminder','Uredi podsjetnik'],['Uhrzeit','Time','Vrijeme'],['In „Demnächst“ ab (Tage vorher)','In “Coming up” from (days before)','U „Uskoro“ od (dana prije)'],['🔒 Ende-zu-Ende verschlüsselt','🔒 End-to-end encrypted','🔒 Šifrirano s kraja na kraj'],['Mit einem Konto sind deine Daten auf allen Geräten gleich und verschlüsselt gespeichert.','With an account your data is the same on all devices and stored encrypted.','S računom su tvoji podaci isti na svim uređajima i šifrirano spremljeni.'],['Beim Öffnen und nach 1 Minute im Hintergrund','When opening and after 1 minute in the background','Pri otvaranju i nakon 1 minute u pozadini'],['Für unterwegs, antippen des Auges zeigt sie','For on the go, tap the eye to show them','Za izvan kuće, dodirom na oko se prikažu'],
 ['Neue Rechnungen melden, auch wenn die App zu ist','Report new invoices even when the app is closed','Javlja nove račune i kad je aplikacija zatvorena'],['Mieten, Mieter, Zähler, Modernisierung','Rents, tenants, meters, modernisation','Najmovi, najmoprimci, brojila, modernizacija'],['Firmenkonto, Ein- und Ausgangsrechnungen','Business account, incoming and outgoing invoices','Račun tvrtke, ulazni i izlazni računi'],['Restschuld, Zins und Tilgung, unter Konten','Remaining debt, interest and repayment, under Accounts','Ostatak duga, kamate i otplata, pod Računi'],['Noch nicht eingetragen','Not entered yet','Još nije upisano'],['Deine Daten werden verschlüsselt synchronisiert. Ein Backup schadet trotzdem nicht.','Your data is synced encrypted. A backup still does no harm.','Podaci se šifrirano sinkroniziraju. Sigurnosna kopija ipak ne škodi.'],['Noch keins. Die Daten liegen nur auf diesem Gerät.','None yet. The data is only on this device.','Još nema. Podaci su samo na ovom uređaju.'],['Eigene Termine und was die App selbst erkennt.','Your own dates and what the app detects itself.','Vlastiti termini i ono što aplikacija sama prepozna.'],['Die App erkennt in Zahlungseingängen Rechnungsnummern wie „RN 1302". Deine Excel-Rechnungsliste holt sich die bezahlten Nummern beim Öffnen selbst und hakt sie ab. Gespeichert werden nur Nummer, Zahldatum und Betrag.','The app recognises invoice numbers such as “RN 1302” in incoming payments. Your Excel invoice list fetches the paid numbers itself when you open it and ticks them off. Only the number, payment date and amount are stored.','Aplikacija u uplatama prepoznaje brojeve računa kao „RN 1302“. Tvoja Excel lista računa pri otvaranju sama preuzme plaćene brojeve i označi ih. Spremaju se samo broj, datum plaćanja i iznos.'],
 ['{n} bezahlte Rechnungen erkannt. Excel holt die Liste beim Öffnen.','{n} paid {invoice|invoices} recognised. Excel fetches the list when you open it.','Prepoznato plaćenih računa: {n}. Excel preuzima listu pri otvaranju.'],['vom Bankabruf','from the bank data','iz podataka banke'],['Einmalig in deiner Rechnungsliste','Once in your invoice list','Jednom u tvojoj listi računa'],['In Excel:','In Excel:','U Excelu:'],['Daten → Daten abrufen → Aus anderen Quellen → Leere Abfrage','Data → Get Data → From Other Sources → Blank Query','Podaci → Dohvati podatke → Iz drugih izvora → Prazan upit'],['In Power Query:','In Power Query:','U Power Queryju:'],['Start → Erweiterter Editor','Home → Advanced Editor','Polazno → Napredni uređivač'],[', alles ersetzen durch den Code unten,',', replace everything with the code below,',', sve zamijeni donjim kodom,'],['. Die Abfrage','. Name the query','. Upit nazovi'],['nennen.','.','.'],['Zahlungen','Zahlungen','Zahlungen'],['Fragt Excel nach dem Zugriff:','If Excel asks for access:','Ako Excel pita za pristup:'],['Anonym → Verbinden','Anonymous → Connect','Anonimno → Poveži'],['Schließen & laden','Close & Load','Zatvori i učitaj'],['. Es entsteht ein Blatt mit der Tabelle','. A sheet with the table','. Nastaje list s tablicom'],['(Nr, Datum, Betrag).','(Nr, date, amount) is created.','(Nr, datum, iznos).'],['Rechtsklick auf die Tabelle →','Right-click the table →','Desni klik na tablicu →'],['Tabelle → Eigenschaften externer Daten','Table → External Data Properties','Tablica → Svojstva vanjskih podataka'],['→ Häkchen bei','→ tick','→ označi'],['Daten beim Öffnen der Datei aktualisieren','Refresh data when opening the file','Osvježi podatke pri otvaranju datoteke'],['(und gern','(and, if you like,','(i po želji'],
 ['alle 60 Minuten','every 60 minutes','svakih 60 minuta'],['Im Blatt 2026 eine Spalte','In the sheet 2026 add a column','U listu 2026 dodaj stupac'],['Bezahlt am','Paid on','Plaćeno dana'],['anlegen, in der ersten Rechnungszeile (bei 1268):',', in the first invoice row (at 1268):',', u prvom retku računa (kod 1268):'],['und nach unten ziehen. A5 an deine Zeile anpassen.','and drag it down. Adjust A5 to your row.','i povuci prema dolje. A5 prilagodi svom retku.'],['Für die Spalte Bezahlt:','For the column Paid:','Za stupac Plaćeno:'],[', oder wenn du bar Bezahltes weiter von Hand abhaken willst, eine Spalte „Hand" dazu und',', or if you still want to tick off cash payments by hand, add a column “Hand” and',', ili ako gotovinska plaćanja i dalje želiš označavati ručno, dodaj stupac „Hand“ i'],['Der Link enthält einen geheimen Schlüssel nur für diese Liste. „Neuen Excel-Link" macht den alten ungültig; dann den Code in Excel einmal austauschen.','The link contains a secret key only for this list. “New Excel link” makes the old one invalid; then replace the code in Excel once.','Poveznica sadrži tajni ključ samo za ovu listu. „Nova Excel poveznica“ poništava staru; tada jednom zamijeni kod u Excelu.'],['Abgeglichen.','Matched.','Usklađeno.'],['Excel-Liste ausschalten? Die gespeicherte Liste beim Server wird gelöscht, Excel bekommt keine neuen Haken mehr.','Turn off the Excel list? The list stored on the server is deleted, Excel gets no new ticks.','Isključiti Excel listu? Lista spremljena na poslužitelju briše se, Excel više ne dobiva nove oznake.'],['Lege zuerst unter „Miete“ ein Objekt an.','First create a property under “Rent”.','Najprije pod „Najam“ dodaj objekt.'],['gekündigt von dir','terminated by you','otkaz s tvoje strane'],
 ['gekündigt von beiden','terminated by both','sporazumni otkaz'],['gekündigt von Mieter','terminated by the tenant','otkaz najmoprimca'],['gekündigt von dir am {n}','terminated by you on {n}','otkaz s tvoje strane {n}'],['gekündigt von beiden am {n}','terminated by both on {n}','sporazumni otkaz {n}'],['gekündigt von Mieter am {n}','terminated by the tenant on {n}','otkaz najmoprimca {n}'],['Noch keine Einheit in diesem Objekt.','No unit in this property yet.','U ovom objektu još nema jedinica.'],['Noch keine fixen Nebenkosten.','No fixed running costs yet.','Još nema fiksnih režija.'],['Noch keine Zähler für dieses Objekt.','No meters for this property yet.','Za ovaj objekt još nema brojila.'],['{n} im Jahr inkl. Steuer','{n} per year incl. tax','{n} godišnje s porezom'],['Netzname und Passwort fürs ganze Objekt','Network name and password for the whole property','Naziv mreže i lozinka za cijeli objekt'],['Brutto → Netto','Gross → net','Bruto → neto'],['Miete nach Nebenkosten, Steuer und Rücklage','Rent after running costs, tax and reserve','Najam nakon režija, poreza i pričuve'],['Versicherung (Osiguranje) hat gezahlt?','Did the insurance pay?','Je li osiguranje platilo?'],['Ergänzt Daten aus einer Datei, zum Beispiel aus deiner Excel-Tabelle. Was schon in der App steht, bleibt unverändert. Du siehst vorher, was neu dazukommt.','Adds data from a file, for example from your Excel sheet. What is already in the app stays unchanged. You see beforehand what will be added.','Dodaje podatke iz datoteke, na primjer iz tvoje Excel tablice. Ono što je već u aplikaciji ostaje nepromijenjeno. Prije toga vidiš što se dodaje.'],
 ['Die App hat schon einen Plan. Nur ankreuzen, wenn diese Einträge wirklich fehlen.','The app already has a plan. Only tick if these entries are really missing.','Aplikacija već ima plan. Označi samo ako ovi unosi stvarno nedostaju.'],['Die App hat schon Notizen. Nur ankreuzen, wenn diese wirklich fehlen.','The app already has notes. Only tick if these are really missing.','Aplikacija već ima bilješke. Označi samo ako ove stvarno nedostaju.'],['Es werden angelegt: {s}.','Will be created: {s}.','Dodaje se: {s}.'],['Das ist keine Ergänzungs-Datei. Ein Backup spielst du über „Einspielen“ ein.','This is not a file for adding data. Restore a backup via “Restore”.','Ovo nije datoteka za dopunu. Sigurnosnu kopiju vraćaš preko „Vrati“.'],['Ansicht wechseln','Change view','Promijeni prikaz'],['Vermögen zum Jahresende','Net worth at year end','Imovina na kraju godine'],['Kündigung für {s} zurücknehmen? Der Vertrag läuft dann normal weiter.','Withdraw the termination for {s}? The contract then continues as normal.','Povući otkaz za {s}? Ugovor tada normalno teče dalje.'],['doppelt zu „{q}“ in derselben Wohnung','duplicate of “{q}” in the same flat','duplikat od „{q}“ u istom stanu'],['doppelt zu „{q}“ in derselben Wohnung ({n})','duplicate of “{q}” in the same flat ({n})','duplikat od „{q}“ u istom stanu ({n})'],['doppelt zu „{q}“','duplicate of “{q}”','duplikat od „{q}“'],['Nichts gelöscht.','Nothing deleted.','Ništa nije obrisano.'],['App installiert. Du findest sie jetzt auf dem Startbildschirm.','App installed. You now find it on the home screen.','Aplikacija je instalirana. Sada je na početnom zaslonu.'],
 ['Dann startet DJ Capital wie jede andere App, ohne Browser und ohne Lesezeichen.','Then DJ Capital starts like any other app, without a browser and without a bookmark.','Tada se DJ Capital pokreće kao svaka druga aplikacija, bez preglednika i bez oznake.'],['Hinweis ausblenden','Hide hint','Sakrij napomenu'],['Einmalig, dauert ein paar Sekunden','Once only, takes a few seconds','Samo jednom, traje nekoliko sekundi'],['Unten in Safari auf','At the bottom of Safari tap','Dolje u Safariju dodirni'],['Teilen','Share','Dijeli'],['tippen (Quadrat mit Pfeil nach oben).','(square with an arrow pointing up).','(kvadrat sa strelicom prema gore).'],['Zum Home-Bildschirm','Add to Home Screen','Dodaj na početni zaslon'],['wählen.','.','.'],['Oben rechts','At the top right','Gore desno'],['Unten rechts das','At the bottom right open the','Dolje desno otvori'],['Menü','menu','izbornik'],['(☰) öffnen.','(☰).','(☰).'],['Seite hinzufügen zu','Add page to','Dodaj stranicu na'],['Startbildschirm','Home screen','Početni zaslon'],['Mit','Confirm with','Potvrdi s'],['bestätigen.','.','.'],['Oben rechts im Browser das Menü','At the top right of the browser open the menu','Gore desno u pregledniku otvori izbornik'],['öffnen.','.','.'],['Zum Startbildschirm hinzufügen','Add to home screen','Dodaj na početni zaslon'],['Am PC (Chrome oder Edge) geht es auch über das Symbol rechts in der Adressleiste.','On a PC (Chrome or Edge) it also works via the icon on the right of the address bar.','Na računalu (Chrome ili Edge) ide i preko ikone desno u adresnoj traci.'],
 ['Danach öffnest du DJ Capital über das Symbol auf dem Startbildschirm. Deine Daten bleiben dieselben.','After that you open DJ Capital with the icon on the home screen. Your data stays the same.','Nakon toga DJ Capital otvaraš ikonom na početnom zaslonu. Podaci ostaju isti.'],['Grad Pula, Izvješće o tržištu nekretnina 2025: Durchschnitt aller verkauften Wohnungen (eNekretnine)','Grad Pula, Izvješće o tržištu nekretnina 2025: average of all flats sold (eNekretnine)','Grad Pula, Izvješće o tržištu nekretnina 2025.: prosjek svih prodanih stanova (eNekretnine)'],['Istarska županija, Izvješće o tržištu nekretnina 2025: Durchschnitt Wohnungen Općina Medulin (eNekretnine)','Istarska županija, Izvješće o tržištu nekretnina 2025: average for flats in Općina Medulin (eNekretnine)','Istarska županija, Izvješće o tržištu nekretnina 2025.: prosjek za stanove u Općini Medulin (eNekretnine)'],['Istarska županija, Izvješće o tržištu nekretnina 2025: Durchschnitt Wohnungen in Istrien (eNekretnine)','Istarska županija, Izvješće o tržištu nekretnina 2025: average for flats in Istria (eNekretnine)','Istarska županija, Izvješće o tržištu nekretnina 2025.: prosjek za stanove u Istri (eNekretnine)'],['Marktwert','Market value','Tržišna vrijednost'],['Marktwert geschätzt','Estimated market value','Procijenjena tržišna vrijednost'],['Für die Schätzung fehlen die m² der Wohnungen. Oder trag den Marktwert selbst ein.','The m² of the flats are missing for the estimate. Or enter the market value yourself.','Za procjenu nedostaju m² stanova. Ili ručno upiši tržišnu vrijednost.'],['Heutigen Marktwert eintragen','Enter the current market value','Upiši današnju tržišnu vrijednost'],['Schätzung: {n} m² × {n}/m² =','Estimate: {n} m² × {n}/m² =','Procjena: {n} m² × {n}/m² ='],
 ['. Quelle:','. Source:','. Izvor:'],['. Das sind echte Kaufpreise, der Durchschnitt über alle Lagen und Zustände. Kennst du einen besseren Wert, trag ihn oben ein. Leer lassen = Schätzung verwenden.','. These are real purchase prices, the average across all locations and conditions. If you know a better value, enter it above. Leave empty = use the estimate.','. To su stvarne kupoprodajne cijene, prosjek svih lokacija i stanja. Znaš li bolju vrijednost, upiši je gore. Prazno = koristi procjenu.'],['Trägst du bei den Wohnungen die m² ein, schätzt die App den Wert mit {n}/m² (','If you enter the m² for the flats, the app estimates the value with {n}/m² (','Upišeš li m² stanova, aplikacija procjenjuje vrijednost s {n}/m² ('],['Für diesen Ort hat die App keine amtlichen Durchschnittspreise. Trag den Wert selbst ein, z. B. aus einer Maklerschätzung.','The app has no official average prices for this place. Enter the value yourself, e.g. from an agent’s estimate.','Za ovo mjesto aplikacija nema službene prosječne cijene. Upiši vrijednost ručno, npr. iz procjene agenta.'],['leer = Schätzung {n}','empty = estimate {n}','prazno = procjena {n}'],['morgen {n}:{n}','tomorrow {n}:{n}','sutra {n}:{n}'],['In diesem Monat gibt es keine Umsätze auf diesem Konto.','There are no transactions on this account this month.','U ovom mjesecu nema transakcija na ovom računu.'],['Für dieses Konto sind noch keine Umsätze da. Lade einen Kontoauszug hoch, dann siehst du hier jeden Monat.','There are no transactions for this account yet. Upload a statement, then you see every month here.','Za ovaj račun još nema transakcija. Učitaj izvadak pa ovdje vidiš svaki mjesec.'],['Monate antippen für Umsätze','tap for the months','dodirni za mjesece'],
 ['Noch kein Firmenkonto. Öffne unter','No business account yet. Under','Još nema računa tvrtke. Pod'],['dein Geschäftskonto, tippe auf Bearbeiten und stelle den Bereich auf „Firma“.','open your business account, tap Edit and set the area to “Company”.','otvori svoj poslovni račun, dodirni Uredi i postavi područje na „Tvrtka“.'],['Zahlungseingang','Incoming payment','Uplata'],['ohne Rechnungsnummer','without invoice number','bez broja računa'],['Aus Gmail','From Gmail','Iz Gmaila'],['Bezahlt vom Firmenkonto','Paid from the business account','Plaćeno s računa tvrtke'],['Einnahmen ›','Income ›','Prihodi ›'],['Ausgaben ›','Expenses ›','Troškovi ›'],['Ergebnis ›','Result ›','Rezultat ›'],['Außerdem auf dem Firmenkonto eingegangen:','Also received on the business account:','Na račun tvrtke stiglo je i:'],['(Erstattungen von Finanzamt und Stadt, Krankenkasse). Das ist kein Umsatz und zählt oben nicht mit.','(refunds from the tax office and city, health insurance). This is not revenue and is not counted above.','(povrati od Finanzamta i grada, zdravstveno osiguranje). To nije promet i gore se ne računa.'],['{n} Umsatz ist wohl doppelt','{n} transaction is probably a duplicate','{n} transakcija je vjerojatno dupla'],['{n} Umsätze sind wohl doppelt','{n} transactions are probably duplicates','{n} {transakcija je vjerojatno dupla|transakcije su vjerojatno duple|transakcija je vjerojatno duplo}'],['(gleicher Betrag, gleiche Rechnung, aus Bankabruf und Kontoauszug).','(same amount, same invoice, from the bank data and the statement).','(isti iznos, isti račun, iz podataka banke i s izvatka).'],['Ansehen und entfernen','View and remove','Pogledaj i ukloni'],['Keine Zahlungseingänge in diesem Jahr','No incoming payments this year','Nema uplata u ovoj godini'],
 ['Keine Zahlungseingänge in diesem Quartal','No incoming payments this quarter','Nema uplata u ovom tromjesečju'],['kein Firmenkonto zugeordnet','no business account assigned','nije dodijeljen račun tvrtke'],['Keine Eingangsrechnungen in diesem Jahr','No incoming invoices this year','Nema ulaznih računa u ovoj godini'],['Keine Eingangsrechnungen in diesem Quartal','No incoming invoices this quarter','Nema ulaznih računa u ovom tromjesečju'],['An deine Excel-Liste gehen nur Rechnungsnummer, Datum und Betrag, keine Kundennamen. Offene Rechnungen stehen in der Excel-Rechnungsliste.','Only the invoice number, date and amount go to your Excel list, no customer names. Open invoices are in the Excel invoice list.','U tvoju Excel listu idu samo broj računa, datum i iznos, bez imena kupaca. Otvoreni računi su u Excel listi računa.'],['Rechnungen von','Invoices from','Račune od'],['Deine eigenen Rechnungen (z. B. 1305.pdf) kopiert das Skript aus','Your own invoices (e.g. 1305.pdf) are copied by the script from','Tvoje vlastite račune (npr. 1305.pdf) skripta kopira iz mape'],['Rechnungen allgemein','Rechnungen allgemein','Rechnungen allgemein'],['in den Monat, in dem sie bezahlt wurden (das Original bleibt liegen), z. B. am 14. Oktober bezahlt →','to the month in which they were paid (the original stays where it is), e.g. paid on 14 October →','u mjesec u kojem su plaćeni (original ostaje na mjestu), npr. plaćeno 14. listopada →'],['Q4 › Oktober','Q4 › Oktober','Q4 › Oktober'],['. Der Link zur Zahlungsliste ist hinterlegt.','. The link to the payment list is stored.','. Poveznica na listu plaćanja je spremljena.'],
 ['Dafür braucht das Skript einmal den Excel-Link (Knopf „Excel-Link eintragen“).','For this the script needs the Excel link once (button “Enter Excel link”).','Za to skripta jednom treba Excel poveznicu (gumb „Upiši Excel poveznicu“).'],['Excel-Link ändern','Change Excel link','Promijeni Excel poveznicu'],['Excel-Link eintragen','Enter Excel link','Upiši Excel poveznicu'],['Firma ist eingeschaltet.','Company is turned on.','Tvrtka je uključena.'],['Firma ist ausgeblendet. Deine Daten bleiben gespeichert.','Company is hidden. Your data stays saved.','Tvrtka je skrivena. Podaci ostaju spremljeni.'],['Absender für die Firma','Senders for the company','Pošiljatelji za tvrtku'],['Derselbe Link wie in deiner Excel-Rechnungsliste (Power Query), er beginnt mit https:// und endet mit ?t= und deinem Schlüssel. Er wird verschlüsselt in der App gespeichert und nur ins Gmail-Skript übernommen.','The same link as in your Excel invoice list (Power Query). It starts with https:// and ends with ?t= and your key. It is stored encrypted in the app and only used in the Gmail script.','Ista poveznica kao u tvojoj Excel listi računa (Power Query), počinje s https:// i završava s ?t= i tvojim ključem. Šifrirano se sprema u aplikaciji i prenosi samo u Gmail skriptu.'],['Das sieht nicht wie der Excel-Link aus.','This does not look like the Excel link.','Ovo ne izgleda kao Excel poveznica.'],['Gespeichert. Jetzt das Gmail-Skript neu erstellen.','Saved. Now create the Gmail script again.','Spremljeno. Sada izradi novu Gmail skriptu.'],['Link entfernt.','Link removed.','Poveznica uklonjena.'],['Mietvertrag {s} ist bei der Porezna gemeldet?','Has the lease {s} been reported to Porezna?','Je li ugovor o najmu {s} prijavljen Poreznoj?'],
 ['Erledigt. Die Erinnerung ist weg.','Done. The reminder is gone.','Riješeno. Podsjetnika više nema.'],['selbst genutzt','own use','za vlastitu upotrebu'],['Miete für {l}','Rent for {l}','Najam za {l}'],['Zugeordnet.','Assigned.','Razvrstano.'],['Jetzt privat. Bei der Immobilie ist die Ausgabe weg.','Now private. The expense is no longer with the property.','Sada privatno. Troška više nema kod nekretnine.'],['Krankenversicherung','Health insurance','Zdravstveno osiguranje'],['Kammer & Beiträge','Chamber & fees','Komora i članarine'],['Gebühren & Strafen','Fees & fines','Naknade i kazne'],['{n} offener Umsatz wurde jetzt automatisch zugeordnet.','{n} open transaction has now been assigned automatically.','Automatski je razvrstana {n} otvorena transakcija.'],['{n} offene Umsätze wurden jetzt automatisch zugeordnet.','{n} open transactions have now been assigned automatically.','Automatski razvrstano otvorenih transakcija: {n}.'],['{n} doppelter Umsatz','{n} duplicate transaction','{n} dupla transakcija'],['{n} doppelte Umsätze','{n} duplicate transactions','{n} {dupla transakcija|duple transakcije|duplih transakcija}'],['{n} doppelter Umsatz entfernt.','{n} duplicate transaction removed.','Uklonjena je {n} dupla transakcija.'],['{n} doppelte Umsätze entfernt.','{n} duplicate transactions removed.','Uklonjeno duplih transakcija: {n}.'],['{n} entfernen','Remove {n}','Ukloni {n}'],['Jeweils der zweite Eintrag wird entfernt','The second entry of each pair is removed','Uklanja se svaki drugi unos'],
 ['Diese Umsätze stehen zweimal in der App, meist einmal vom Bankabruf und einmal vom hochgeladenen Kontoauszug: gleicher Betrag, gleiche Rechnung oder gleicher Empfänger, höchstens 4 Tage auseinander. Der Eintrag, der bleibt, behält seine Zuordnung.','These transactions are in the app twice, usually once from the bank data and once from the uploaded statement: same amount, same invoice or same recipient, at most 4 days apart. The entry that stays keeps its assignment.','Ove su transakcije dvaput u aplikaciji, obično jednom iz podataka banke i jednom s učitanog izvatka: isti iznos, isti račun ili isti primatelj, najviše 4 dana razmaka. Unos koji ostaje zadržava razvrstavanje.'],['bleibt: {n}','stays: {n}','ostaje: {n}'],['Noch nicht zugeordnet','Not assigned yet','Još nije razvrstano'],['{n} Kundenzahlung','{n} customer payment','{n} uplata kupca'],['{n} Kundenzahlungen','{n} customer payments','{n} {uplata kupaca|uplate kupaca|uplata kupaca}'],['Keine Kundenzahlungen in diesem Zeitraum.','No customer payments in this period.','Nema uplata kupaca u ovom razdoblju.'],['Nicht als Umsatz gezählt','Not counted as revenue','Nije uračunato u promet'],['{n} Abbuchung','{n} debit','{n} terećenje'],['{n} Abbuchungen','{n} debits','{n} {terećenje|terećenja|terećenja}'],['Keine Ausgaben in diesem Zeitraum.','No expenses in this period.','Nema troškova u ovom razdoblju.'],['So kommt die Zahl zustande','How this figure is made up','Kako nastaje ovaj iznos'],['vor Einkommensteuer-Nachzahlung oder -Erstattung','before additional income tax or a refund','prije doplate ili povrata poreza na dohodak'],['Nicht eingerechnet:','Not included:','Nije uračunato:'],
 ['Nicht eingerechnet: {n} Erstattungen und Krankenkasse, die auf dem Firmenkonto eingegangen sind.','Not included: {n} in refunds and health insurance received on the business account.','Nije uračunato: {n} povrata i zdravstvenog osiguranja koji su stigli na račun tvrtke.'],['Erstattungen und Krankenkasse, die auf dem Firmenkonto eingegangen sind.','refunds and health insurance received on the business account.','povrati i zdravstveno osiguranje koji su stigli na račun tvrtke.'],['Keine vermietete Einheit mit Miete.','No rented unit with a rent.','Nema iznajmljene jedinice s najmom.'],['Miete brutto','Gross rent','Bruto najam'],['Fixe Nebenkosten (Anteil)','Fixed running costs (share)','Fiksne režije (udio)'],['Bleibt dir','Left for you','Ostaje ti'],['Brutto zusammen','Gross total','Bruto ukupno'],['Fixe Nebenkosten, die einer Einheit zugeordnet sind, zählen nur dort. Der Rest wird gleichmäßig auf die vermieteten Einheiten verteilt. Steuersatz änderst du unter','Fixed running costs assigned to one unit only count there. The rest is split evenly across the rented units. You change the tax rate under','Fiksne režije dodijeljene jednoj jedinici računaju se samo ondje. Ostatak se ravnomjerno raspodjeljuje na iznajmljene jedinice. Poreznu stopu mijenjaš pod'],['Pro Objekt findest du das auch in der Objekt-Akte.','You also find this per property in the property file.','Po objektu to nalaziš i u dosjeu objekta.'],['Steuer auf die Miete','Tax on the rent','Porez na najam'],['{n} von {n} der Miete','{n} of {n} of the rent','{n} od {n} najma'],['wird automatisch gerechnet','calculated automatically','računa se automatski'],['Mieten: Brutto → Netto','Rents: gross → net','Najmovi: bruto → neto'],['pro Monat, alle Objekte','per month, all properties','mjesečno, svi objekti'],
 ['Wie erinnern?','How should it remind you?','Kako podsjetiti?'],['Aktiv','Loud','Glasno'],['Mitteilung aufs Handy mit Ton und Vibration','notification on the phone with sound and vibration','obavijest na mobitel sa zvukom i vibracijom'],['Still','Silent','Tiho'],['Mitteilung ohne Ton','notification without sound','obavijest bez zvuka'],['Nur in der App','Only in the app','Samo u aplikaciji'],['unter „Demnächst“','under “Coming up”','pod „Uskoro“'],['Für Mitteilungen musst du angemeldet sein. Der Text der Erinnerung und die Uhrzeit liegen dafür lesbar auf deinem Server.','For notifications you have to be signed in. The text of the reminder and the time are stored readable on your server for this.','Za obavijesti je potrebna prijava. Tekst podsjetnika i vrijeme za to su čitljivo spremljeni na tvom poslužitelju.'],['Mitteilungen aufs Handy:','Notifications on the phone:','Obavijesti na mobitel:'],['bereit','ready','spremno'],['nicht bereit','not ready','nije spremno'],['Angemeldet','Signed in','Prijava'],['Mitteilungen im Handy erlaubt','Notifications allowed on the phone','Obavijesti dopuštene na mobitelu'],['Mitteilungen im Handy erlaubt (blockiert – in den Handy-Einstellungen für My Capital erlauben)','Notifications allowed on the phone (blocked – allow them for My Capital in the phone settings)','Obavijesti dopuštene na mobitelu (blokirano – dopusti ih za My Capital u postavkama mobitela)'],['Dieses Handy beim Server angemeldet','This phone registered with the server','Ovaj mobitel prijavljen na poslužitelju'],['Einschalten','Turn on','Uključi'],['Test-Mitteilung senden','Send a test notification','Pošalji probnu obavijest'],
 ['Dieses Handy oder dieser Browser kann keine Mitteilungen.','This phone or browser does not support notifications.','Ovaj mobitel ili preglednik ne podržava obavijesti.'],['Mitteilungen sind im Handy nicht erlaubt.','Notifications are not allowed on the phone.','Obavijesti nisu dopuštene na mobitelu.'],['Test läuft …','Test is running …','Test je u tijeku …'],['Das hat nicht geklappt: {t}. Bitte später noch einmal testen.','That did not work: {t}. Please test again later.','To nije uspjelo: {t}. Pokušaj ponovno kasnije.'],['Steuer {n} geschätzt ›','Tax {n} estimated ›','Porez {n} procjena ›'],['Noch zurücklegen ›','Still set aside ›','Još odvojiti ›'],['Erstattung erwartet ›','Refund expected ›','Očekivani povrat ›'],['Gewinn {n} nach Steuern ›','Profit {n} after tax ›','Dobit {n} nakon poreza ›'],['Diese drei Kacheln gelten fürs ganze Jahr {n}.','These three tiles apply to the whole year {n}.','Ove tri pločice vrijede za cijelu godinu {n}.'],['Diese drei Kacheln gelten fürs ganze Jahr {n}, hochgerechnet aus {n} Monat.','These three tiles apply to the whole year {n}, projected from {n} month.','Ove tri pločice vrijede za cijelu godinu {n}, preračunato iz {n} mjeseca.'],['Diese drei Kacheln gelten fürs ganze Jahr {n}, hochgerechnet aus {n} Monaten.','These three tiles apply to the whole year {n}, projected from {n} months.','Ove tri pločice vrijede za cijelu godinu {n}, preračunato iz {n} {mjeseca|mjeseca|mjeseci}.'],['Zusammenveranlagung mit Ehepartner','Joint assessment with spouse','Zajedničko oporezivanje sa supružnikom'],['Einzelveranlagung','Individual assessment','Pojedinačno oporezivanje'],['Krankenversicherung {n} abgezogen','health insurance {n} deducted','odbijeno zdravstveno osiguranje {n}'],
 ['Krankenversicherung nicht gefunden','health insurance not found','zdravstveno osiguranje nije pronađeno'],['Krankengeld {n} erhöht den Steuersatz','sick pay {n} raises the tax rate','naknada za bolovanje {n} povećava poreznu stopu'],['Tarif {n}','tariff {n}','tarifa {n}'],['Keine Steuerberatung.','Not tax advice.','Nije porezno savjetovanje.'],['Steuer-Angaben ändern ›','Change tax details ›','Promijeni porezne podatke ›'],['Steuer-Angaben ändern','Change tax details','Promijeni porezne podatke'],['Steuer-Angaben','Tax details','Porezni podaci'],['So rechnet die App','How the app calculates','Kako aplikacija računa'],['Ergebnis vom Firmenkonto','Result of the business account','Rezultat računa tvrtke'],['Umsatz minus Ausgaben bis heute','Revenue minus expenses to date','Promet minus troškovi do danas'],['+ Einkommen- und Gewerbesteuer','+ Income and trade tax','+ Porez na dohodak i Gewerbesteuer'],['Diese Zahlungen mindern den Gewinn nicht','These payments do not reduce the profit','Ova plaćanja ne smanjuju dobit'],['= Gewinn bis heute','= Profit to date','= Dobit do danas'],['= Gewinn {n}','= Profit {n}','= Dobit {n}'],['Hochgerechnet aufs Jahr','Projected to the full year','Preračunato na cijelu godinu'],['aus {n} von {n} Monaten','from {n} of {n} months','iz {n} od {n} mjeseci'],['Einkommensteuer','Income tax','Porez na dohodak'],['Tarif nach § 32a EStG, nur du','Tariff under § 32a EStG, only you','Tarifa prema § 32a EStG, samo ti'],['Tarif nach § 32a EStG, Splitting','Tariff under § 32a EStG, splitting','Tarifa prema § 32a EStG, splitting'],['Gewerbesteuer','Trade tax','Gewerbesteuer'],
 ['Gewinn über 24.500 € Freibetrag: {n} {n} × {n} (Frankfurt)','Profit above the 24.500 € allowance: {n} {n} × {n} (Frankfurt)','Dobit iznad neoporezivih 24.500 €: {n} {n} × {n} (Frankfurt)'],['Gewinn über {n} Freibetrag: {n} × {n} × {n} (Frankfurt)','Profit above the {n} allowance: {n} × {n} × {n} (Frankfurt)','Dobit iznad neoporezivih {n}: {n} × {n} × {n} (Frankfurt)'],['Unter dem Freibetrag von {n}','Below the allowance of {n}','Ispod neoporezivog iznosa od {n}'],['− Anrechnung Gewerbesteuer','− Trade tax credit','− Uračunata Gewerbesteuer'],['wird von der Einkommensteuer abgezogen','is deducted from income tax','odbija se od poreza na dohodak'],['Solidaritätszuschlag','Solidarity surcharge','Solidarni dodatak'],['= Steuer geschätzt','= Estimated tax','= Procijenjeni porez'],['− Schon gezahlt {n}','− Already paid {n}','− Već plaćeno {n}'],['{n} Vorauszahlung an Finanzamt und Stadt','{n} prepayment to the tax office and city','{n} akontacija Finanzamtu i gradu'],['{n} Vorauszahlungen an Finanzamt und Stadt','{n} prepayments to the tax office and city','{n} {akontacija|akontacije|akontacija} Finanzamtu i gradu'],['= Noch zurücklegen','= Still to set aside','= Još odvojiti'],['= Erstattung erwartet','= Refund expected','= Očekivani povrat'],['Noch zurücklegen','Still to set aside','Još odvojiti'],['Erstattung erwartet','Refund expected','Očekivani povrat'],['Ergebnis nach Steuern','Result after tax','Rezultat nakon poreza'],['Gewinn hochgerechnet minus geschätzte Steuer','Projected profit minus estimated tax','Preračunata dobit minus procijenjeni porez'],['Gewinn minus geschätzte Steuer','Profit minus estimated tax','Dobit minus procijenjeni porez'],['Als Steuer-Vorauszahlung erkannt','Recognised as tax prepayment','Prepoznato kao porezna akontacija'],
 ['{n} Zahlung ans Finanzamt ohne erkennbare Steuerart zählt als Umsatzsteuer, also als normale Ausgabe.','{n} payment to the tax office without a recognisable type of tax counts as VAT, i.e. as a normal expense.','{n} uplata Finanzamtu bez prepoznatljive vrste poreza računa se kao PDV, dakle kao običan trošak.'],['{n} Zahlungen ans Finanzamt ohne erkennbare Steuerart zählen als Umsatzsteuer, also als normale Ausgabe.','{n} payments to the tax office without a recognisable type of tax count as VAT, i.e. as a normal expense.','Uplate Finanzamtu bez prepoznatljive vrste poreza ({n}) računaju se kao PDV, dakle kao običan trošak.'],['Krankenversicherung und Altersvorsorge vom Firmenkonto sind hier schon abgezogen. Für die Gewerbesteuer zählen sie eigentlich nicht, die Schätzung ist dann etwas zu niedrig. Kirchensteuer und Einkommen des Ehepartners sind nicht eingerechnet.','Health insurance and pension contributions from the business account are already deducted here. They do not actually count for trade tax, so the estimate is slightly too low. Church tax and the spouse’s income are not included.','Zdravstveno osiguranje i mirovinska štednja s računa tvrtke ovdje su već odbijeni. Za Gewerbesteuer se zapravo ne računaju, pa je procjena nešto preniska. Crkveni porez i dohodak supružnika nisu uračunati.'],['z. B. Komunalna naknada 1. kat','e.g. komunalna naknada 1st floor','npr. komunalna naknada 1. kat'],['Gilt für','Applies to','Vrijedi za'],['Alle vermieteten Einheiten (wird aufgeteilt)','All rented units (is split)','Sve iznajmljene jedinice (raspodjeljuje se)'],
 ['Zum Beispiel die Komunalna naknada pro Wohnung: Dann zählt sie nur bei dieser Einheit. Ist die Einheit nicht vermietet, wird der Betrag auf alle verteilt.','For example komunalna naknada per flat: then it only counts for this unit. If the unit is not rented, the amount is split across all.','Na primjer komunalna naknada po stanu: tada se računa samo kod te jedinice. Ako jedinica nije iznajmljena, iznos se raspodjeljuje na sve.'],['Anteil {n}/{n} der übrigen','share of {n}/{n} of the others','udio {n}/{n} ostalih'],['Ø Reparaturen im Monat','Avg. repairs per month','Ø popravci mjesečno'],['Osiguranje hat gezahlt','Insurance paid','Osiguranje je platilo'],['Ältere Reparaturen findest du unter Objekt-Akte.','You find older repairs under Property file.','Starije popravke nalaziš pod Dosje objekta.'],['Noch keine Reparatur für diese Einheit.','No repair for this unit yet.','Za ovu jedinicu još nema popravaka.'],['{n} weitere Rechnung in einer Mail gefunden.','{n} more invoice found in an email.','U e-poruci je pronađen još {n} račun.'],['{n} weitere Rechnungen in Mails gefunden.','{n} more invoices found in emails.','U e-porukama pronađeno još računa: {n}.'],['Kaution und Kündigungsstand bei den Einheiten wurden korrigiert.','Deposit and termination status of the units were corrected.','Polog i stanje otkaza kod jedinica su ispravljeni.'],['{n} Mietzahlung wurde wieder als Miete erkannt.','{n} rent payment was recognised as rent again.','{n} uplata ponovno je prepoznata kao najam.'],['{n} Mietzahlungen wurden wieder als Miete erkannt.','{n} rent payments were recognised as rent again.','Ponovno prepoznato kao najam, broj uplata: {n}.'],['{n} Zahlung als Miete + Kaution aufgeteilt.','{n} payment split into rent + deposit.','{n} uplata podijeljena na najam + polog.'],
 ['{n} Zahlungen als Miete + Kaution aufgeteilt.','{n} payments split into rent + deposit.','Podijeljeno na najam + polog, broj uplata: {n}.'],['{n} deiner eigenen Rechnungen wurde aus den Eingangsrechnungen genommen.','{n} of your own invoices was removed from the incoming invoices.','{n} tvoj vlastiti račun uklonjen je iz ulaznih računa.'],['{n} deiner eigenen Rechnungen wurden aus den Eingangsrechnungen genommen.','{n} of your own invoices were removed from the incoming invoices.','Iz ulaznih računa uklonjeno tvojih vlastitih računa: {n}.'],['Eine Einheit ist wieder vermietet, die alte Kündigung wurde entfernt.','One unit is rented again, the old termination was removed.','Jedna jedinica ponovno je iznajmljena, stari otkaz je uklonjen.'],['{n} Einheiten sind wieder vermietet, alte Kündigungen wurden entfernt.','{n} units are rented again, old terminations were removed.','Ponovno iznajmljenih jedinica: {n}, stari otkazi su uklonjeni.'],['Gerade erst abgerufen. In ein paar Minuten geht es wieder.','Just fetched. It works again in a few minutes.','Upravo dohvaćeno. Za nekoliko minuta može ponovno.'],['Fehler von der Bank','Error from the bank','Greška banke'],['Abgerufen, keine neuen Umsätze.','Fetched, no new transactions.','Dohvaćeno, nema novih transakcija.'],['Der Server ist noch nicht aktualisiert.','The server has not been updated yet.','Poslužitelj još nije ažuriran.'],['Abruf fehlgeschlagen','Fetching failed','Dohvaćanje nije uspjelo'],['Auch im Ordner speichern?','Save in the folder as well?','Spremiti i u mapu?'],['Der Vertrag wird zusätzlich in deinem Ordner „{q}“ auf diesem PC gespeichert.','The contract is also saved in your folder “{q}” on this PC.','Ugovor se dodatno sprema u tvoju mapu „{q}“ na ovom računalu.'],
 ['Beim ersten Mal wählst du den Ordner einmal aus, zum Beispiel „Najam Ugovori Pula“. Danach speichert die App direkt dorthin.','The first time you choose the folder once, for example “Najam Ugovori Pula”. After that the app saves directly there.','Prvi put jednom odabereš mapu, na primjer „Najam Ugovori Pula“. Nakon toga aplikacija sprema izravno onamo.'],['Es öffnet sich das Teilen-Menü. Wähle Google Drive und dort den Ordner „Najam Ugovori Pula“.','The share menu opens. Choose Google Drive and there the folder “Najam Ugovori Pula”.','Otvara se izbornik za dijeljenje. Odaberi Google Drive i ondje mapu „Najam Ugovori Pula“.'],['Anderen Ordner','Another folder','Druga mapa'],['Auch im Ordner „{q}“ gespeichert.','Also saved in the folder “{q}”.','Spremljeno i u mapu „{q}“.'],['{n} Dateien im Ordner „{q}“ gespeichert.','{n} files saved in the folder “{q}”.','Datoteke ({n}) spremljene u mapu „{q}“.'],['Speichern im Ordner hat nicht geklappt.','Saving in the folder did not work.','Spremanje u mapu nije uspjelo.'],['Datei wurde heruntergeladen.','The file was downloaded.','Datoteka je preuzeta.'],['Zählt jetzt im Kontostand mit, bis die Bank die Buchung liefert.','Now counts in the balance until the bank delivers the transaction.','Sada se računa u stanje dok banka ne isporuči transakciju.'],['Ohne Konto, zählt nicht im Kontostand.','Without an account, does not count in the balance.','Bez računa, ne računa se u stanje.'],['{n} Einnahme neu einsortiert (z. B. Krankenkasse).','{n} income entry sorted again (e.g. health insurance).','{n} prihod ponovno razvrstan (npr. zdravstveno osiguranje).'],['{n} Einnahmen neu einsortiert (z. B. Krankenkasse).','{n} income entries sorted again (e.g. health insurance).','Ponovno razvrstano prihoda: {n} (npr. zdravstveno osiguranje).'],
 ['Firma · nicht vom Firmenkonto','Company · not from the business account','Tvrtka · nije s računa tvrtke'],['nicht vom Firmenkonto','not from the business account','nije s računa tvrtke'],['Angehakt fällt bei den Fixkosten ab {n}/{n} weg. Brutto→Netto rechnet dann ohne.','What is ticked drops out of the fixed costs from {n}/{n}. Gross→net is then calculated without it.','Označeno od {n}/{n} otpada iz fiksnih troškova. Bruto→neto se tada računa bez toga.'],['Die neue Miete gilt ab {n}/{n}. Frühere Monate rechnet die App weiter mit {n}.','The new rent applies from {n}/{n}. For earlier months the app keeps using {n}.','Nova najamnina vrijedi od {n}/{n}. Ranije mjesece aplikacija i dalje računa s {n}.'],['Die neue Miete von {n} gilt ab {n}/{n}. Bis dahin rechnet die App mit {n}.','The new rent of {n} applies from {n}/{n}. Until then the app uses {n}.','Nova najamnina od {n} vrijedi od {n}/{n}. Do tada aplikacija računa s {n}.'],['Frühere Monate bleiben bei {n}.','Earlier months stay at {n}.','Raniji mjeseci ostaju na {n}.'],['Miete {n} gilt seit {n}/{n}.','Rent {n} applies since {n}/{n}.','Najamnina {n} vrijedi od {n}/{n}.'],['Bitte Miete und Monat eingeben.','Please enter rent and month.','Unesi najamninu i mjesec.'],['Nebenkosten-Pauschale / Monat (€)','Flat-rate utilities / month (€)','Paušalne režije / mjesec (€)'],['Zahlt der Mieter z. B. 1.000 € Miete + 400 € Nebenkosten, trägst du hier 400 ein. Erwartet werden dann 1.400 €, die Porez rechnet nur mit der Miete.','If the tenant pays e.g. 1.000 € rent + 400 € utilities, enter 400 here. Then 1.400 € are expected, and the tax is calculated only on the rent.','Ako najmoprimac plaća npr. 1.000 € najma + 400 € režija, ovdje upiši 400. Tada se očekuje 1.400 €, a porez se računa samo na najam.'],
 ['Gilt ab {n}/{n}: {n}.','Applies from {n}/{n}: {n}.','Vrijedi od {n}/{n}: {n}.'],['Gilt seit {n}/{n}: {n}.','Applies since {n}/{n}: {n}.','Vrijedi od {n}/{n}: {n}.'],['Gilt ab {n}/{n}: {n} {n} Nebenkosten.','Applies from {n}/{n}: {n} {n} utilities.','Vrijedi od {n}/{n}: {n} {n} režija.'],['Gilt ab {n}/{n}: {n} + {n} Nebenkosten.','Applies from {n}/{n}: {n} + {n} utilities.','Vrijedi od {n}/{n}: {n} + {n} režija.'],['Gilt seit {n}/{n}: {n} + {n} Nebenkosten.','Applies since {n}/{n}: {n} + {n} utilities.','Vrijedi od {n}/{n}: {n} + {n} režija.'],['{s}: Mietbeginn repariert. Bitte im Mietverlauf die bisherige Miete prüfen.','{s}: start of tenancy repaired. Please check the previous rent in the rent history.','{s}: početak najma je popravljen. Provjeri dosadašnju najamninu u povijesti najma.'],['{n} Gerät gehörte zu einer Einheit, die es nicht mehr gibt','{n} appliance belonged to a unit that no longer exists','{n} uređaj pripadao je jedinici koja više ne postoji'],['{n} Geräte gehörten zu einer Einheit, die es nicht mehr gibt','{n} appliances belonged to a unit that no longer exists','Uređaji ({n}) pripadali su jedinici koja više ne postoji'],['Stattdessen dieser Einheit zuordnen','Assign to this unit instead','Umjesto toga dodijeli ovoj jedinici'],['– nicht zuordnen, löschen –','– do not assign, delete –','– ne dodjeljuj, obriši –'],['{n} Gerät zugeordnet.','{n} appliance assigned.','{n} uređaj dodijeljen.'],['{n} Geräte zugeordnet.','{n} appliances assigned.','Dodijeljeno uređaja: {n}.'],['{n} Smart-Lock-Karte/Chip','{n} smart lock card/chip','{n} kartica/čip za pametnu bravu'],['{n} Smart-Lock-Karten/Chips','{n} smart lock cards/chips','{n} {kartica/čip|kartice/čipa|kartica/čipova} za pametnu bravu'],['{n} Schlüssel','{n} {key|keys}','{n} {ključ|ključa|ključeva}'],
 ['Übergeben: Schlüssel','Handed over: keys','Predano: ključevi'],['Bei Einzug übergeben: Schlüssel','Handed over at move-in: keys','Predano pri useljenju: ključevi'],['Sonstiges (z. B. Garage, Briefkasten)','Other (e.g. garage, mailbox)','Ostalo (npr. garaža, poštanski sandučić)'],['{n} Schlüssel-Eintrag aus „Geräte“ in die Mieterwechsel-Checkliste übernommen.','{n} key entry moved from “Appliances” to the tenant change checklist.','{n} unos ključeva premješten iz „Uređaji“ na popis za promjenu najmoprimca.'],['{n} Schlüssel-Einträge aus „Geräte“ in die Mieterwechsel-Checkliste übernommen.','{n} key entries moved from “Appliances” to the tenant change checklist.','Unosi ključeva ({n}) premješteni iz „Uređaji“ na popis za promjenu najmoprimca.'],['Ohne Datum','Without date','Bez datuma'],['Ausgezogen {n}','Moved out {n}','Iseljeni {n}'],['{n} Mieter','{n} {tenant|tenants}','{n} {najmoprimac|najmoprimca|najmoprimaca}'],['Noch keine. Zieht ein Mieter aus, landet er automatisch hier. Ältere kannst du mit „+ Alter Mieter“ nachtragen.','None yet. When a tenant moves out, they appear here automatically. You can add older ones with “+ Former tenant”.','Još nema. Kad se najmoprimac iseli, automatski se pojavi ovdje. Starije možeš dodati s „+ Bivši najmoprimac“.'],['Bitte Name und Einheit angeben.','Please enter name and unit.','Upiši ime i jedinicu.'],['Die OIB hat 11 Ziffern.','The OIB has 11 digits.','OIB ima 11 znamenki.'],['Du hast „{q}“ in „{q}“ geändert.','You changed “{q}” to “{q}”.','„{q}“ je promijenjeno u „{q}“.'],['„{q}“ steht jetzt unter Immobilien → Infos → Alte Mieter.','“{q}” is now under Properties → Info → Former tenants.','„{q}“ je sada pod Nekretnine → Info → Bivši najmoprimci.'],['Verträge werden gelesen …','Reading contracts …','Čitaju se ugovori …'],
 ['Alte Verträge','Old contracts','Stari ugovori'],['{n} Mieter erkannt','{n} {tenant|tenants} recognised','Prepoznato najmoprimaca: {n}'],['bitte prüfen','please check','provjeri'],['Was die App nicht lesen konnte (z. B. eingescannte Verträge), trägst du hier selbst ein. Steht in einem alten Vertrag nur die Laufzeit, ist „bis“ das Vertragsende – korrigiere es, wenn der Mieter länger blieb.','What the app could not read (e.g. scanned contracts) you enter here yourself. If an old contract only states the term, “until” is the end of the contract – correct it if the tenant stayed longer.','Ono što aplikacija nije mogla pročitati (npr. skenirane ugovore) ovdje upiši ručno. Ako u starom ugovoru piše samo trajanje, „do“ je kraj ugovora – ispravi ako je najmoprimac ostao dulje.'],['Ist dein aktueller Mieter – Vertrag wird nur bei der Einheit abgelegt','Is your current tenant – the contract is only stored with the unit','To je tvoj sadašnji najmoprimac – ugovor se sprema samo kod jedinice'],['Text nicht lesbar, bitte selbst ausfüllen','Text not readable, please fill in yourself','Tekst nije čitljiv, ispuni ručno'],['– wählen –','– choose –','– odaberi –'],['Bitte bei jedem angehakten Vertrag Name und Einheit angeben.','Please enter name and unit for every ticked contract.','Za svaki označeni ugovor upiši ime i jedinicu.'],['{n} alter Mieter eingetragen, {n} Vertrag abgelegt.','{n} former tenant entered, {n} contract stored.','Upisan {n} bivši najmoprimac, spremljen {n} ugovor.'],['{n} alter Mieter eingetragen, {n} Verträge abgelegt.','{n} former tenant entered, {n} contracts stored.','Upisan {n} bivši najmoprimac, spremljeno ugovora: {n}.'],
 ['{n} alte Mieter eingetragen, {n} Vertrag abgelegt.','{n} former tenants entered, {n} contract stored.','Upisano bivših najmoprimaca: {n}, spremljen {n} ugovor.'],['{n} alte Mieter eingetragen, {n} Verträge abgelegt.','{n} former tenants entered, {n} contracts stored.','Upisano bivših najmoprimaca: {n}, spremljeno ugovora: {n}.'],['Zu groß (über 5 MB): {s}','Too large (over 5 MB): {s}','Preveliko (iznad 5 MB): {s}'],['Mit KI gelesen. Bitte kurz prüfen.','Read with AI. Please check briefly.','Pročitano pomoću AI-ja. Kratko provjeri.'],['KI-Auswertung ist aus. Die App liest Verträge wieder nur auf dem Gerät.','AI reading is off. The app reads contracts only on the device again.','AI čitanje je isključeno. Aplikacija ugovore opet čita samo na uređaju.'],['„{q}“ steht jetzt unter Immobilien → Infos → Alte Mieter, der Vertrag ist dort abgelegt.','“{q}” is now under Properties → Info → Former tenants, the contract is stored there.','„{q}“ je sada pod Nekretnine → Info → Bivši najmoprimci, ugovor je ondje spremljen.'],['„{q}“ ({s}) steht jetzt unter Immobilien → Infos → Alte Mieter, der Vertrag ist dort abgelegt.','“{q}” ({s}) is now under Properties → Info → Former tenants, the contract is stored there.','„{q}“ ({s}) je sada pod Nekretnine → Info → Bivši najmoprimci, ugovor je ondje spremljen.'],['Die Angaben deines jetzigen Mieters bei „{q}“ bleiben unverändert.','The details of your current tenant at “{q}” stay unchanged.','Podaci tvog sadašnjeg najmoprimca kod „{q}“ ostaju nepromijenjeni.'],['eingescannt – ohne KI nicht lesbar','scanned – not readable without AI','skenirano – bez AI-ja nije čitljivo'],['kein Mietername erkannt','no tenant name recognised','ime najmoprimca nije prepoznato'],['konnte nicht geladen werden','could not be loaded','nije se moglo učitati'],
 ['neuester Vertrag dieser Einheit – gilt als aktuell','latest contract of this unit – counts as current','najnoviji ugovor ove jedinice – smatra se važećim'],['gilt als aktuell (gleicher Mieter wie jetzt eingetragen)','counts as current (same tenant as entered now)','smatra se važećim (isti najmoprimac kao sada)'],['gilt als aktuell (kein Ende/früherer Beginn erkannt)','counts as current (no end/earlier start recognised)','smatra se važećim (kraj/raniji početak nije prepoznat)'],['Verträge werden geprüft …','Checking contracts …','Provjeravaju se ugovori …'],['Das hat nicht geklappt. Bitte erneut versuchen.','That did not work. Please try again.','To nije uspjelo. Pokušaj ponovno.'],['{n} alter Mieter eingetragen','{n} former tenant entered','Upisan {n} bivši najmoprimac'],['{n} alte Mieter eingetragen','{n} former tenants entered','Upisano bivših najmoprimaca: {n}'],['{n} Verträge der richtigen Einheit zugeordnet','{n} contracts assigned to the right unit','ugovora dodijeljenih pravoj jedinici: {n}'],['Keine neuen alten Mieter gefunden.','No new former tenants found.','Nema novih bivših najmoprimaca.'],['Dokumente in der App insgesamt: {n}','Documents in the app in total: {n}','Ukupno dokumenata u aplikaciji: {n}'],['davon {n} alte ohne Mieter-Eintrag','of these {n} old ones without a tenant entry','od toga {n} starih bez unosa najmoprimca'],['Geprüft: {n} Vertrag','Checked: {n} contract','Provjereno: {n} ugovor'],['Geprüft: {n} Verträge','Checked: {n} contracts','Provjereno: {n} {ugovor|ugovora|ugovora}'],['{n} eingescannt (ohne KI nicht lesbar)','{n} scanned (not readable without AI)','{n} skenirano (bez AI-ja nije čitljivo)'],['{n} ohne erkennbaren Mieternamen','{n} without a recognisable tenant name','{n} bez prepoznatljivog imena najmoprimca'],
 ['{n} gelten als aktuell','{n} count as current','{n} se smatra važećim'],['{n} konnten nicht geladen werden','{n} could not be loaded','{n} se nije moglo učitati'],['Verträge geprüft','Contracts checked','Ugovori provjereni'],['Vermögen','Net worth','Imovina'],['Konten im Jahr {n}','Accounts in {n}','Računi u {n}'],['Noch kein WLAN eingetragen.','No Wi-Fi entered yet.','Još nema upisanog Wi-Fi-ja.'],['Passwort','Password','Lozinka'],['Passwort:','Password:','Lozinka:'],['Zeigen','Show','Prikaži'],['WLAN ändern','Change Wi-Fi','Promijeni Wi-Fi'],['Neues WLAN','New Wi-Fi','Novi Wi-Fi'],['Gilt für {s}. Wird verschlüsselt gespeichert.','Applies to {s}. Stored encrypted.','Vrijedi za {s}. Sprema se šifrirano.'],['Netzname (SSID)','Network name (SSID)','Naziv mreže (SSID)'],['Hinweis (optional)','Note (optional)','Napomena (neobavezno)'],['z. B. Router im Flur, Gäste-Netz','e.g. router in the hallway, guest network','npr. ruter u hodniku, mreža za goste'],['Verbergen','Hide','Sakrij'],['Passwort kopiert.','Password copied.','Lozinka kopirana.'],['Kopieren ging nicht.','Copying did not work.','Kopiranje nije uspjelo.'],['Bitte Netzname oder Passwort eintragen.','Please enter the network name or password.','Upiši naziv mreže ili lozinku.'],['WLAN gespeichert.','Wi-Fi saved.','Wi-Fi spremljen.'],['Zone {n}','zone {n}','zoni {n}'],['Spitzensteuersatz','the top tax rate','najvišoj stopi (Spitzensteuersatz)'],['Reichensteuer','the highest rate (Reichensteuer)','stopi za najviše dohotke (Reichensteuer)'],['Zu versteuerndes Einkommen, hochgerechnet','Taxable income, projected','Oporezivi dohodak, preračunato'],['Zu versteuerndes Einkommen (ihr beide zusammen), hochgerechnet','Taxable income (both of you together), projected','Oporezivi dohodak (vas dvoje zajedno), preračunato'],
 ['Du liegst in','You are in','Nalaziš se u'],[': jeder weitere Euro Gewinn kostet etwa',': every further euro of profit costs about',': svaki daljnji euro dobiti stoji oko'],['Einkommensteuer. Noch','income tax. Another','poreza na dohodak. Još'],['Einkommensteuer. Gewerbesteuer richtet sich nach dem Gewinn, ab {n}.','income tax. Trade tax depends on the profit, from {n}.','poreza na dohodak. Gewerbesteuer ovisi o dobiti, od {n}.'],['Einkommensteuer. Bei Zusammenveranlagung gelten die doppelten Grenzen. Gewerbesteuer richtet sich nach dem Gewinn, ab {n}.','income tax. With joint assessment the limits are doubled. Trade tax depends on the profit, from {n}.','poreza na dohodak. Kod zajedničkog oporezivanja granice su dvostruke. Gewerbesteuer ovisi o dobiti, od {n}.'],['Noch','Another','Još'],['bis die Steuer beginnt ({n}).','until the tax starts ({n}).','do početka oporezivanja ({n}).'],['bis zum Spitzensteuersatz ({n}).','until the top tax rate ({n}).','do najviše stope ({n}).'],['bis zur nächsten Stufe ({s}).','until the next bracket ({s}).','do sljedećeg razreda ({s}).'],['Bei Zusammenveranlagung gelten die doppelten Grenzen.','With joint assessment the limits are doubled.','Kod zajedničkog oporezivanja granice su dvostruke.'],['Gewerbesteuer richtet sich nach dem Gewinn, ab {n}.','Trade tax depends on the profit, from {n}.','Gewerbesteuer ovisi o dobiti, od {n}.'],['Deine Steuerstufe {n}','Your tax bracket {n}','Tvoj porezni razred {n}'],['Nächster Monat','Next month','Sljedeći mjesec'],['Voriger Monat','Previous month','Prethodni mjesec'],['Vorjahr','Previous year','Prethodna godina'],['Nächstes Jahr','Next year','Sljedeća godina'],['Einnahmen ({n})','Income ({n})','Prihodi ({n})'],['Ausgaben ({n})','Expenses ({n})','Troškovi ({n})'],['Keine.','None.','Nema.'],
 ['In diesem Monat keine Buchungen.','No transactions this month.','U ovom mjesecu nema transakcija.'],['Noch kein privates Konto. Unter','No private account yet. Under','Još nema privatnog računa. Pod'],['ein Konto öffnen, „Bearbeiten“ tippen und den Bereich auf „Privat“ stellen.','open an account, tap “Edit” and set the area to “Private”.','otvori račun, dodirni „Uredi“ i postavi područje na „Privatno“.'],['Damit die geschätzte Steuer näher an deinem Bescheid liegt. Alles bleibt verschlüsselt in deiner App.','So that the estimated tax is closer to your assessment. Everything stays encrypted in your app.','Da procijenjeni porez bude bliži tvom rješenju. Sve ostaje šifrirano u tvojoj aplikaciji.'],['Veranlagung','Assessment','Način oporezivanja'],['Einzeln (nur ich)','Individually (only me)','Pojedinačno (samo ja)'],['Zusammen mit Ehepartner','Jointly with spouse','Zajedno sa supružnikom'],['Zu versteuerndes Einkommen des Ehepartners im Jahr (falls zusammen)','Spouse’s taxable income per year (if joint)','Oporezivi dohodak supružnika godišnje (ako zajedno)'],['Automatisch aus den Konten ({n} im Jahr)','Automatically from the accounts ({n} per year)','Automatski s računa ({n} godišnje)'],['Automatisch aus den Konten (nichts gefunden)','Automatically from the accounts (nothing found)','Automatski s računa (ništa nije pronađeno)'],['Selbst eintragen','Enter myself','Upiši ručno'],['Beiträge Kranken- und Pflegeversicherung im Jahr (bei „Selbst eintragen“)','Health and care insurance contributions per year (for “Enter myself”)','Doprinosi za zdravstveno osiguranje i njegu godišnje (kod „Upiši ručno“)'],
 ['Krankengeld der Krankenkasse beim Steuersatz berücksichtigen (§ 32b EStG)','Take sick pay from the health insurance into account for the tax rate (§ 32b EStG)','Naknadu za bolovanje uzmi u obzir kod porezne stope (§ 32b EStG)'],['Gefundenes Krankengeld {n}: {n}. Es ist steuerfrei, erhöht aber den Steuersatz auf dein übriges Einkommen.','Sick pay found for {n}: {n}. It is tax-free but raises the tax rate on your other income.','Pronađena naknada za bolovanje {n}: {n}. Neoporeziva je, ali povećava poreznu stopu na ostali dohodak.'],['Steuer-Angaben gespeichert.','Tax details saved.','Porezni podaci spremljeni.'],['Design:','Design:','Izgled:'],['Dunkel','Dark','Tamno'],['Lila','Purple','Ljubičasto'],['Dieser Vertrag ist ein Scan (nur Bilder). Ohne KI kann die App ihn nicht lesen. Er ist gespeichert, bitte Miete, Mieter und Daten unter „Einheit bearbeiten“ eintragen.','This contract is a scan (images only). Without AI the app cannot read it. It is saved, please enter rent, tenant and dates under “Edit unit”.','Ovaj ugovor je sken (samo slike). Bez AI-ja ga aplikacija ne može pročitati. Spremljen je, a najamninu, najmoprimca i datume upiši pod „Uredi jedinicu“.'],['Eingescannter Vertrag: Text wird erkannt … das dauert etwa 20–60 Sekunden.','Scanned contract: recognising the text … this takes about 20–60 seconds.','Skenirani ugovor: prepoznaje se tekst … to traje oko 20–60 sekundi.'],['Text erkannt. Bitte die übernommenen Werte kurz prüfen, bei Scans kann sich die App verlesen.','Text recognised. Please check the values briefly, with scans the app can misread.','Tekst je prepoznat. Kratko provjeri preuzete vrijednosti, kod skenova aplikacija može pogriješiti.'],['Schlüssel holen','get key','dohvat ključa'],
 ['kein Schlüssel vom Server','no key from the server','nema ključa s poslužitelja'],['alte Anmeldung löschen','delete old registration','brisanje stare prijave'],['beim Handy anmelden','register on the phone','prijava na mobitelu'],['beim Server speichern','save on the server','spremanje na poslužitelju'],['Steuer-Rechner öffnen','Open tax calculator','Otvori porezni kalkulator'],['Was wäre, wenn … ›','What if … ›','Što ako … ›'],['Was wäre, wenn …','What if …','Što ako …'],['Steuer-Rechner {n} zum Ausprobieren','Tax calculator {n} to try things out','Porezni kalkulator {n} za isprobavanje'],['Zusätzliche Einnahmen bis 31.12. (netto, ohne MwSt.)','Additional income until 31.12. (net, without VAT)','Dodatni prihodi do 31.12. (neto, bez PDV-a)'],['Zusätzliche Einnahmen','Additional income','Dodatni prihodi'],['Ausgaben, die du noch dieses Jahr bezahlen würdest','Expenses you would still pay this year','Troškovi koji bi se platili još ove godine'],['Deine Schätzung für {n}: Gewinn im ganzen Jahr','Your estimate for {n}: profit for the whole year','Tvoja procjena za {n}: dobit u cijeloj godini'],['Nur für den Vergleich Dezember oder Januar. Ändert sich nicht mit dem Regler, weil es um nächstes Jahr geht. Vorausgefüllt mit deinem Gewinn {n} ohne Extras.','Only for comparing December and January. Does not change with the slider because it is about next year. Prefilled with your {n} profit without extras.','Samo za usporedbu prosinca i siječnja. Ne mijenja se s klizačem jer se odnosi na sljedeću godinu. Unaprijed popunjeno tvojom dobiti {n} bez dodataka.'],['Nur eine Orientierung, keine Steuerberatung.','Only a guide, not tax advice.','Samo za orijentaciju, nije porezno savjetovanje.'],
 ['Gerechnet mit deinen Steuer-Angaben ({t}) und den Regeln {n}, für {n} ohne Krankengeld.','Calculated with your tax details ({t}) and the rules of {n}, for {n} without sick pay.','Izračunato s tvojim poreznim podacima ({t}) i pravilima za {n}, za {n} bez naknade za bolovanje.'],['Gerechnet mit deinen Steuer-Angaben ({t}) und den Regeln {n}, für {n} mit den schon beschlossenen Änderungen.','Calculated with your tax details ({t}) and the rules of {n}, for {n} with the changes already adopted.','Izračunato s tvojim poreznim podacima ({t}) i pravilima za {n}, za {n} s već donesenim promjenama.'],['Kroatien, {t}, {t}','Croatia, {t}, {t}','Hrvatska, {t}, {t}'],['zusammen veranlagt','joint assessment','zajedničko oporezivanje'],['einzeln veranlagt','individual assessment','pojedinačno oporezivanje'],['Gespeichert wird hier nichts.','Nothing is saved here.','Ovdje se ništa ne sprema.'],['Bei größeren Beträgen kurz den Steuerberater fragen.','For larger amounts, ask your tax adviser.','Kod većih iznosa pitaj poreznog savjetnika.'],['Dein Gewinn {n} mit deinen Zahlen','Your {n} profit with your figures','Tvoja dobit {n} s tvojim brojkama'],['Deine Stufe','Your bracket','Tvoj razred'],['Deine Stufe {n}','Your bracket {n}','Tvoj razred {n}'],['Strich = heute ({n}), gestrichelt = mit deinen Zahlen ({n}).','Line = today ({n}), dashed = with your figures ({n}).','Crta = danas ({n}), isprekidano = s tvojim brojkama ({n}).'],['Strich = heute ({n}), gestrichelt = mit deinen Zahlen ({n}). Danach noch','Line = today ({n}), dashed = with your figures ({n}). After that another','Crta = danas ({n}), isprekidano = s tvojim brojkama ({n}). Nakon toga još'],['bis zur nächsten Stufe.','until the next bracket.','do sljedećeg razreda.'],
 ['Abgaben auf den nächsten Euro','Taxes on the next euro','Davanja na sljedeći euro'],['Porez na dohodak und Doprinosi zusammen','Income tax and contributions together','Porez na dohodak i doprinosi zajedno'],['Porez na dobit und 12 % auf die Ausschüttung','Corporate tax and 12 % on the distribution','Porez na dobit i 12 % na isplatu dobiti'],['Einkommensteuer, Gewerbesteuer und Soli zusammen','Income tax, trade tax and solidarity surcharge together','Porez na dohodak, Gewerbesteuer i solidarni dodatak zajedno'],['Abgaben zusätzlich','Additional taxes','Dodatna davanja'],['Steuer zusätzlich','Additional tax','Dodatni porez'],['auf deine zusätzlichen Einnahmen','on your additional income','na tvoje dodatne prihode'],['gespart durch die Ausgaben','saved through the expenses','ušteđeno zbog troškova'],['Davon bleibt dir','You keep','Od toga ti ostaje'],['von {n} bleiben etwa {n}','of {n} about {n} is left','od {n} ostaje oko {n}'],['Dafür zurücklegen','Set aside for this','Za to odvojiti'],['aufs Steuer-Sparkonto, wenn das Geld kommt','to the tax savings account when the money arrives','na štedni račun za porez kad novac stigne'],['Empfehlung','Recommendation','Preporuka'],['Lieber im Januar kassieren','Better to collect in January','Bolje naplatiti u siječnju'],['Wenn die {n} erst ab 1.1. auf dem Konto eingehen, zählen sie für {n}. Das spart etwa','If the {n} only reach the account from 1.1., they count for {n}. This saves about','Ako {n} stigne na račun tek od 1.1., računa se za {n}. To štedi oko'],['Abgaben. Es zählt, wann das Geld eingeht, nicht das Rechnungsdatum.','in taxes. What counts is when the money arrives, not the invoice date.','davanja. Računa se kad novac stigne, a ne datum računa.'],
 ['Steuer. Es zählt, wann das Geld eingeht, nicht das Rechnungsdatum.','in tax. What counts is when the money arrives, not the invoice date.','poreza. Računa se kad novac stigne, a ne datum računa.'],['Lieber noch dieses Jahr kassieren','Better to collect this year','Bolje naplatiti još ove godine'],['Gehen die {n} noch bis 31.12. ein, sparst du etwa','If the {n} arrive by 31.12., you save about','Ako {n} stigne do 31.12., štediš oko'],['gegenüber Januar.','compared to January.','u odnosu na siječanj.'],['In Kroatien steigen die Paušal-Stufen über 40.000 € ab 2027 deutlich.','In Croatia the flat-rate brackets above 40.000 € rise clearly from 2027.','U Hrvatskoj paušalni razredi iznad 40.000 € od 2027. znatno rastu.'],['Zeitpunkt egal','Timing does not matter','Vrijeme nije važno'],['Ob das Geld im Dezember oder Januar kommt, macht kaum einen Unterschied (unter 100 €). Nimm es, wann es passt.','Whether the money comes in December or January makes hardly any difference (under 100 €). Take it when it suits you.','Stigne li novac u prosincu ili siječnju, gotovo je svejedno (razlika ispod 100 €). Naplati kad ti odgovara.'],['Ausgabe vorziehen','Bring the expense forward','Ranije plati trošak'],['{n} noch dieses Jahr bezahlt senken die Abgaben um etwa','{n} paid this year reduce your taxes by about','{n} plaćeno još ove godine smanjuje davanja za oko'],['Lohnt sich aber nur für Dinge, die du sowieso brauchst.','But it is only worthwhile for things you need anyway.','Ali isplati se samo za stvari koje ti ionako trebaju.'],
 ['Bis 800 € netto pro Stück sofort voll absetzbar, Computer und Software auch darüber.','Up to 800 € net per item is fully deductible at once, computers and software even above that.','Do 800 € neto po komadu odmah se u cijelosti priznaje, računala i softver i iznad toga.'],['Andere teurere Dinge werden über mehrere Jahre verteilt.','Other more expensive things are spread over several years.','Druge skuplje stvari raspodjeljuju se na više godina.'],['Soli-Zone','Solidarity surcharge zone','Zona solidarnog dodatka'],['Deine Einkommensteuer liegt knapp über der Soli-Freigrenze. Hier steigt der Soli schnell an, bis zu 11,9 % jedes weiteren Steuer-Euros. Ausgaben vorziehen wirkt hier besonders gut.','Your income tax is just above the exemption limit for the solidarity surcharge. Here the surcharge rises quickly, up to 11,9 % of every further euro of tax. Bringing expenses forward works especially well here.','Tvoj porez na dohodak malo je iznad granice za solidarni dodatak. Ovdje dodatak brzo raste, do 11,9 % svakog daljnjeg eura poreza. Ranije plaćanje troškova ovdje posebno pomaže.'],['Ab {n} Gewinn fällt Gewerbesteuer an (Frankfurt {n}). Den größten Teil bekommst du bei der Einkommensteuer angerechnet, übrig bleiben etwa {n}.','From a profit of {n} trade tax applies (Frankfurt {n}). Most of it is credited against your income tax, about {n} remains.','Od dobiti {n} plaća se Gewerbesteuer (Frankfurt {n}). Najveći dio uračunava se u porez na dohodak, ostaje oko {n}.'],
 ['Ab {n} Gewinn fällt Gewerbesteuer an (Frankfurt {n}). Den größten Teil bekommst du bei der Einkommensteuer angerechnet, bei dir bleibt dabei kaum etwas übrig.','From a profit of {n} trade tax applies (Frankfurt {n}). Most of it is credited against your income tax, in your case hardly anything remains.','Od dobiti {n} plaća se Gewerbesteuer (Frankfurt {n}). Najveći dio uračunava se u porez na dohodak, kod tebe gotovo ništa ne ostaje.'],['Mehr Umsatz lohnt sich immer','More revenue always pays off','Više prometa uvijek se isplati'],['Bei der Einkommensteuer gibt es keine Grenze, ab der du mit mehr Umsatz weniger übrig hast. Höher besteuert wird nur der Teil über einer Stufe. Also keinen Auftrag wegen der Stufe ablehnen.','With income tax there is no limit above which more revenue leaves you with less. Only the part above a bracket is taxed more. So do not turn down a job because of the bracket.','Kod poreza na dohodak nema granice iznad koje ti s više prometa ostaje manje. Više se oporezuje samo dio iznad razreda. Dakle, ne odbijaj posao zbog razreda.'],['Paušalni obrt','Paušalni obrt','Paušalni obrt'],['Obrt mit Büchern','Obrt with bookkeeping','Obrt s poslovnim knjigama'],['Ohne eigene Odluka (Standard)','No own decision (standard)','Bez vlastite odluke (standard)'],['eigene Sätze','own rates','vlastite stope'],['Stufe {n}','bracket {n}','razred {n}'],['Freibetrag','allowance','osobni odbitak'],['niedriger Satz','lower rate','niža stopa'],['hoher Satz','higher rate','viša stopa'],['Dohodak nach Doprinosi','Income after contributions','Dohodak nakon doprinosa'],['Einnahmen im Jahr','Income per year','Primici godišnje'],
 ['Dohodak nach Doprinosi: Strich = heute ({n}), gestrichelt = mit deinen Zahlen ({n}).','Income after contributions: line = today ({n}), dashed = with your figures ({n}).','Dohodak nakon doprinosa: crta = danas ({n}), isprekidano = s tvojim brojkama ({n}).'],['Einnahmen im Jahr: Strich = heute ({n}), gestrichelt = mit deinen Zahlen ({n}).','Income per year: line = today ({n}), dashed = with your figures ({n}).','Primici godišnje: crta = danas ({n}), isprekidano = s tvojim brojkama ({n}).'],['Dohodak nach Doprinosi: Strich = heute ({n}), gestrichelt = mit deinen Zahlen ({n}). Noch','Income after contributions: line = today ({n}), dashed = with your figures ({n}). Another','Dohodak nakon doprinosa: crta = danas ({n}), isprekidano = s tvojim brojkama ({n}). Još'],['Einnahmen im Jahr: Strich = heute ({n}), gestrichelt = mit deinen Zahlen ({n}). Noch','Income per year: line = today ({n}), dashed = with your figures ({n}). Another','Primici godišnje: crta = danas ({n}), isprekidano = s tvojim brojkama ({n}). Još'],['Über 60.000 €: kein Paušal mehr','Over 60.000 €: no flat rate any more','Iznad 60.000 €: više nema paušala'],['Mit über 60.000 € Einnahmen endet der Paušal. Du musst dann ins PDV-System (25 % Umsatzsteuer) und Bücher führen. Wenn möglich unter 60.000 € bleiben oder den Rest erst im Januar kassieren.','With more than 60.000 € income the flat rate ends. You then have to join the VAT system (25 % VAT) and keep books. If possible, stay below 60.000 € or collect the rest only in January.','S primicima iznad 60.000 € prestaje paušal. Tada moraš u sustav PDV-a (25 %) i voditi poslovne knjige. Ako je moguće, ostani ispod 60.000 € ili ostatak naplati tek u siječnju.'],['Nächste Paušal-Stufe','Next flat-rate bracket','Sljedeći paušalni razred'],
 ['Mit dem Mehrumsatz rutschst du von Stufe {n} in Stufe {n}. Die Steuer steigt dadurch auf einen Schlag um','With the additional revenue you move from bracket {n} to bracket {n}. This raises the tax at once by','S dodatnim prometom prelaziš iz razreda {n} u razred {n}. Porez se time odjednom povećava za'],[', egal ob du die Grenze um 1 € oder 5.000 € überschreitest. Hier kann es sich lohnen, knapp drunter zu bleiben oder den Rest im Januar zu kassieren.',', no matter whether you exceed the limit by 1 € or 5.000 €. Here it can be worthwhile to stay just below it or to collect the rest in January.',', svejedno prelaziš li granicu za 1 € ili 5.000 €. Ovdje se može isplatiti ostati malo ispod ili ostatak naplatiti u siječnju.'],['Knapp vor der nächsten Stufe','Just before the next bracket','Tik ispred sljedećeg razreda'],['Nur noch','Only another','Još samo'],['bis zur nächsten Paušal-Stufe. Darüber steigt die Steuer um {n} im Jahr.','until the next flat-rate bracket. Above it the tax rises by {n} per year.','do sljedećeg paušalnog razreda. Iznad toga porez raste za {n} godišnje.'],['Ab 1.1.2027 steigt die Bemessung über 40.000 € Einnahmen stark (NN 142/2026): Stufe 40–50k von 7.500 € auf 15.000 €, Stufe 50–60k von 9.000 € auf 27.000 €. Die Steuer dort verdoppelt bis verdreifacht sich.','From 1.1.2027 the tax base above 40.000 € income rises sharply (NN 142/2026): bracket 40–50k from 7.500 € to 15.000 €, bracket 50–60k from 9.000 € to 27.000 €. The tax there doubles or triples.','Od 1.1.2027. osnovica iznad 40.000 € primitaka naglo raste (NN 142/2026): razred 40–50k sa 7.500 € na 15.000 €, razred 50–60k s 9.000 € na 27.000 €. Porez se ondje udvostručuje ili utrostručuje.'],['Beiträge fix','Contributions fixed','Doprinosi fiksni'],
 ['Die Doprinosi von {n} im Jahr ({n}) zahlst du als Paušalist gleich, egal wie viel du verdienst. Gilt, wenn der Obrt deine einzige Versicherung ist.','As a flat-rate business you pay the same contributions of {n} per year ({n}), no matter how much you earn. Applies if the business is your only insurance.','Doprinose od {n} godišnje ({n}) kao paušalist plaćaš jednako, bez obzira na zaradu. Vrijedi ako je obrt tvoje jedino osiguranje.'],['Mindestbeitrag','Minimum contribution','Najniži doprinos'],['Dein Gewinn liegt unter der Mindest-Bemessung von {n} im Jahr. Die Doprinosi zahlst du trotzdem auf diesen Betrag, also mehr Gewinn kostet hier erst mal keine zusätzlichen Beiträge.','Your profit is below the minimum base of {n} per year. You still pay contributions on this amount, so more profit does not cost additional contributions at first.','Tvoja dobit je ispod najniže osnovice od {n} godišnje. Doprinose ipak plaćaš na taj iznos, dakle veća dobit ovdje u početku ne stoji dodatnih doprinosa.'],['Mehr Umsatz lohnt sich','More revenue pays off','Više prometa se isplati'],['Beim Obrt mit Büchern gibt es keine Grenze, ab der dir weniger bleibt. Höher besteuert wird nur der Teil über 60.000 € Bemessung.','With bookkeeping there is no limit above which you are left with less. Only the part above a base of 60.000 € is taxed more.','Kod obrta s poslovnim knjigama nema granice iznad koje ti ostaje manje. Više se oporezuje samo dio osnovice iznad 60.000 €.'],['Paušal prüfen','Check the flat rate','Provjeri paušal'],
 ['Bei Einnahmen bis 60.000 € kann ein Paušalni obrt deutlich günstiger sein. Stell in den Steuer-Angaben testweise auf Paušal um und vergleich.','With income up to 60.000 € a paušalni obrt can be much cheaper. Switch to the flat rate in the tax details as a test and compare.','Uz primitke do 60.000 € paušalni obrt može biti znatno povoljniji. U poreznim podacima probno prebaci na paušal i usporedi.'],['Gerechnet ist Porez na dobit plus 12 % auf eine volle Ausschüttung. Ein Geschäftsführer-Gehalt mit Doprinosi ist nicht eingerechnet.','Calculated is corporate tax plus 12 % on a full distribution. A managing director’s salary with contributions is not included.','Izračunat je porez na dobit plus 12 % na punu isplatu dobiti. Plaća direktora s doprinosima nije uračunata.'],['Abgaben {n} geschätzt ›','Taxes {n} estimated ›','Davanja {n} procjena ›'],['Zu viel gezahlt ›','Overpaid ›','Preplaćeno ›'],['Gewinn {n} nach Abgaben ›','Profit {n} after taxes ›','Dobit {n} nakon davanja ›'],['Steuerland','Tax country','Porezna država'],['(Test): {t}, {t}. Keine Steuerberatung.','(test): {t}, {t}. Not tax advice.','(test): {t}, {t}. Nije porezno savjetovanje.'],['(Test): {t}, {t}, hochgerechnet aus {n} Monat. Keine Steuerberatung.','(test): {t}, {t}, projected from {n} month. Not tax advice.','(test): {t}, {t}, preračunato iz {n} mjeseca. Nije porezno savjetovanje.'],['(Test): {t}, {t}, hochgerechnet aus {n} Monaten. Keine Steuerberatung.','(test): {t}, {t}, projected from {n} months. Not tax advice.','(test): {t}, {t}, preračunato iz {n} {mjeseca|mjeseca|mjeseci}. Nije porezno savjetovanje.'],['Einnahmen hochgerechnet','Projected income','Preračunati primici'],[', Paušal-Stufe {n} von {n}',', flat-rate bracket {n} of {n}',', paušalni razred {n} od {n}'],
 ['Gewinn nach Doprinosi','Profit after contributions','Dobit nakon doprinosa'],['. Bis {n} Osobni odbitak steuerfrei.','. Up to {n} personal allowance tax-free.','. Do {n} osobnog odbitka neoporezivo.'],['Abgaben {n} (Kroatien)','Taxes {n} (Croatia)','Davanja {n} (Hrvatska)'],['Paušal-Stufe {n}','Flat-rate bracket {n}','Paušalni razred {n}'],['Bemessung laut Tabelle','Tax base according to the table','Osnovica prema tablici'],['Bemessung laut Tabelle, über 60.000 € kein Paušal mehr','Tax base according to the table, over 60.000 € no flat rate any more','Osnovica prema tablici, iznad 60.000 € više nema paušala'],['Paušalni porez 12 %','Flat-rate tax 12 %','Paušalni porez 12 %'],['Doprinosi (MIO I, MIO II, zdravstveno)','Contributions (MIO I, MIO II, health)','Doprinosi (MIO I, MIO II, zdravstveno)'],['fester Betrag 2026, Basis 797,20 € im Monat','fixed amount 2026, base 797,20 € per month','fiksni iznos 2026., osnovica 797,20 € mjesečno'],['Porez na dobit {n}','Corporate tax {n}','Porez na dobit {n}'],['Porez auf Ausschüttung {n}','Tax on distribution {n}','Porez na isplatu dobiti {n}'],['wenn der ganze Rest ausgezahlt wird','if the whole rest is paid out','ako se isplati cijeli ostatak'],['Doprinosi MIO 20 %','Pension contributions (MIO) 20 %','Doprinosi MIO 20 %'],['Doprinosi zdravstveno 16,5 %','Health contributions 16,5 %','Doprinosi za zdravstveno 16,5 %'],['Mindest-Bemessung {n}','minimum base {n}','najniža osnovica {n}'],['auf den Gewinn','on the profit','na dobit'],['Osobni odbitak','Personal allowance','Osobni odbitak'],['600 € im Monat plus Kinder und Angehörige','600 € per month plus children and dependants','600 € mjesečno plus djeca i uzdržavani članovi'],['Steuerbemessung','Tax base','Porezna osnovica'],['Porez na dohodak','Income tax','Porez na dohodak'],
 ['{n} bis {n}, darüber {n}','{n} up to {n}, above that {n}','{n} do {n}, iznad toga {n}'],['= Abgaben geschätzt','= Estimated taxes','= Procijenjena davanja'],['= Zu viel gezahlt','= Overpaid','= Preplaćeno'],['Zu viel gezahlt','Overpaid','Preplaćeno'],['Testversion. Vereinfacht: Doprinosi beim Obrt werden auf den Gewinn dieses Jahres gerechnet (eigentlich auf den des Vorjahres) und mindern die Steuer. PDV ist nicht eingerechnet. Quellen: Porezna uprava, Narodne novine. Keine Steuerberatung.','Test version. Simplified: contributions for an obrt are calculated on this year’s profit (actually on last year’s) and reduce the tax. VAT is not included. Sources: Porezna uprava, Narodne novine. Not tax advice.','Probna verzija. Pojednostavljeno: doprinosi kod obrta računaju se na ovogodišnju dobit (zapravo na prošlogodišnju) i umanjuju porez. PDV nije uračunat. Izvori: Porezna uprava, Narodne novine. Nije porezno savjetovanje.'],['{n} Zahlung an Porezna, HZZO oder Mirovinsko','{n} payment to Porezna, HZZO or Mirovinsko','{n} uplata Poreznoj, HZZO-u ili Mirovinskom'],['{n} Zahlungen an Porezna, HZZO oder Mirovinsko','{n} payments to Porezna, HZZO or Mirovinsko','{n} {uplata|uplate|uplata} Poreznoj, HZZO-u ili Mirovinskom'],['Kroatien (Test)','Croatia (test)','Hrvatska (test)'],['Rechtsform','Legal form','Pravni oblik'],['Stadt / Gemeinde (Steuersätze)','City / municipality (tax rates)','Grad / općina (porezne stope)'],['Andere Stadt: Sätze selbst eintragen','Another city: enter the rates yourself','Drugi grad: upiši stope ručno'],['Die Sätze deiner Stadt stehen in der','The rates of your city are in the','Stope tvog grada nalaze se u'],['Tabelle der Porezna uprava','table of the Porezna uprava','tablici Porezne uprave'],['Niedriger Satz (%)','Lower rate (%)','Niža stopa (%)'],
 ['Hoher Satz (%)','Higher rate (%)','Viša stopa (%)'],['Kinder','Children','Djeca'],['Weitere Angehörige','Other dependants','Ostali uzdržavani članovi'],['Fahrtkosten','Travel costs','Putni troškovi'],['{n} neue Firmenausgabe aus dem Belege-Ordner übernommen.','{n} new business expense taken over from the receipts folder.','Preuzet {n} novi trošak tvrtke iz mape s računima.'],['{n} neue Firmenausgaben aus dem Belege-Ordner übernommen.','{n} new business expenses taken over from the receipts folder.','Preuzeto novih troškova tvrtke iz mape s računima: {n}.'],['Belege eingelesen, nichts Neues.','Receipts read, nothing new.','Računi pročitani, ništa novo.'],['Im Ordner liegt noch keine belege.json. Sie entsteht beim ersten Abgleich am 15. oder 30.','There is no belege.json in the folder yet. It is created at the first run on the 15th or 30th.','U mapi još nema datoteke belege.json. Nastaje pri prvom usklađivanju 15. ili 30. u mjesecu.'],['Einlesen hat nicht geklappt: {t}','Reading did not work: {t}','Čitanje nije uspjelo: {t}'],['Vorjahre in der App: {s}.','Previous years in the app: {s}.','Prethodne godine u aplikaciji: {s}.'],['Zuletzt am {n}.','Last on {n}.','Zadnje {n}.'],['Belege aus deinem Ordner Firma werden am PC eingelesen und kommen per Sync aufs Handy.','Receipts from your company folder are read on the PC and reach the phone via sync.','Računi iz tvoje mape tvrtke čitaju se na računalu i sinkronizacijom stižu na mobitel.'],['Einmal am PC einrichten: Ordner','Set up once on the PC: choose the folder','Jednom postavi na računalu: odaberi mapu'],
 ['wählen. Fragt der Browser, „Bei jedem Besuch erlauben“ antippen. Danach liest die App neue Firmenausgaben und die Zahlen der Vorjahre beim Öffnen selbst ein.','. If the browser asks, tap “Allow on every visit”. After that the app reads new business expenses and the figures of previous years itself when opened.','. Ako preglednik pita, dodirni „Dopusti pri svakom posjetu“. Nakon toga aplikacija pri otvaranju sama čita nove troškove tvrtke i brojke prethodnih godina.'],['Der Browser möchte einmal bestätigt haben, dass die App den Ordner','The browser wants a one-time confirmation that the app may read the folder','Preglednik jednom traži potvrdu da aplikacija smije čitati mapu'],['lesen darf. Daraus kommen die privat bezahlten Ausgaben und die Zahlen der Vorjahre.','. It contains the privately paid expenses and the figures of previous years.','. Iz nje dolaze privatno plaćeni troškovi i brojke prethodnih godina.'],['Lesen erlauben','Allow reading','Dopusti čitanje'],['Lese Ordner …','Reading folder …','Čita se mapa …'],['Zuletzt eingelesen am {n}.','Last read on {n}.','Zadnje pročitano {n}.'],['Zuletzt eingelesen am {n}, Abgleich vom {n}.','Last read on {n}, matched on {n}.','Zadnje pročitano {n}, usklađeno {n}.'],['Verbunden.','Connected.','Povezano.'],['Jetzt einlesen','Read now','Pročitaj sada'],['Anderen Ordner wählen','Choose another folder','Odaberi drugu mapu'],['Privat bezahlte Firmenausgaben','Business expenses paid privately','Privatno plaćeni troškovi tvrtke'],
 ['Alles, was du bei einem Beleg, einer Ausgabe oder einer Buchung auf „Firma“ gestellt hast, dazu Belege aus dem Ordner Firma und Fahrtkosten. Es zählt bei Ausgaben und Steuer mit. Taucht eine Zahlung später doch auf dem Firmenkonto auf, blendet die App den Beleg selbst aus. Falsch? Antippen und ändern.','Everything you have set to “Company” on a receipt, an expense or a transaction, plus receipts from the company folder and travel costs. It counts in expenses and tax. If a payment later does appear on the business account, the app hides the receipt itself. Wrong? Tap it and change it.','Sve što je kod računa, troška ili transakcije postavljeno na „Tvrtka“, uz to računi iz mape tvrtke i putni troškovi. Računa se u troškove i porez. Ako se plaćanje kasnije ipak pojavi na računu tvrtke, aplikacija sama sakrije taj račun. Pogrešno? Dodirni i promijeni.'],['{n} Beleg bitte prüfen','Please check {n} receipt','Provjeri {n} račun'],['{n} Belege bitte prüfen','Please check {n} receipts','Provjeri {n} {račun|računa|računa}'],['Der Betrag war nicht sicher lesbar. Antippen und mit dem Beleg vergleichen.','The amount was not clearly readable. Tap it and compare with the receipt.','Iznos nije bio jasno čitljiv. Dodirni i usporedi s računom.'],['prüfen','check','provjeri'],['Ordner konnte nicht verbunden werden.','The folder could not be connected.','Mapa se nije mogla povezati.'],['Der Betrag war im Beleg nicht sicher lesbar. Bitte kurz mit dem Beleg vergleichen.','The amount in the receipt was not clearly readable. Please compare it with the receipt.','Iznos na računu nije bio jasno čitljiv. Kratko usporedi s računom.'],['Betrag brutto €','Gross amount €','Bruto iznos €'],['Davon MwSt. laut Beleg: {n}','Of this VAT according to the receipt: {n}','Od toga PDV prema računu: {n}'],
 ['Keine Firmenausgabe, ausblenden','Not a business expense, hide','Nije trošak tvrtke, sakrij'],['Stimmt so','Correct','Točno je'],['{n} Beleg wurde vom Firmenkonto bezahlt und zählt jetzt nur einmal.','{n} receipt was paid from the business account and now counts only once.','{n} račun plaćen je s računa tvrtke i sada se računa samo jednom.'],['{n} Belege wurden vom Firmenkonto bezahlt und zählen jetzt nur einmal.','{n} receipts were paid from the business account and now count only once.','Računi ({n}) plaćeni su s računa tvrtke i sada se računaju samo jednom.'],['Zahlen aus deinen Unterlagen.','Figures from your documents.','Brojke iz tvojih dokumenata.'],['Zahlen aus {s}.','Figures from: {s}.','Izvor brojki: {s}.'],['Für dieses Jahr liegt nur der Steuerbescheid vor, darum fehlen Umsatz und Ausgaben.','For this year only the tax assessment is available, so revenue and expenses are missing.','Za ovu godinu postoji samo porezno rješenje, zato nedostaju promet i troškovi.'],['Der Einkommensteuerbescheid fehlt noch, darum kein Gewinn nach Steuern.','The income tax assessment is still missing, so there is no profit after tax.','Rješenje o porezu na dohodak još nedostaje, zato nema dobiti nakon poreza.'],['Wie gerechnet ›','How it is calculated ›','Kako je izračunato ›'],['Gewinn nach Steuern','Profit after tax','Dobit nakon poreza'],['Gewinn','Profit','Dobit'],['Umsatz','Revenue','Promet'],['Umsatz {n}','Revenue {n}','Promet {n}'],['Einnahmen ohne Umsatzsteuer','Income without VAT','Prihodi bez PDV-a'],['Umsatz minus Gewinn','Revenue minus profit','Promet minus dobit'],['steuerlicher Gewinn, so wie im Steuerbescheid','taxable profit as in the tax assessment','porezna dobit kao u poreznom rješenju'],
 ['Gewinn minus Gewerbesteuer und Einkommensteuer','Profit minus trade tax and income tax','Dobit minus Gewerbesteuer i porez na dohodak'],['Keine Steuerberatung. Die Zahlen kommen aus deinen Unterlagen im Ordner Steuerbescheide Finanzamt.','Not tax advice. The figures come from your documents in the folder Steuerbescheide Finanzamt.','Nije porezno savjetovanje. Brojke dolaze iz tvojih dokumenata u mapi Steuerbescheide Finanzamt.'],['Gewinn der Firma pro Jahr','Company profit per year','Dobit tvrtke po godini'],['Diagramm umschalten','Switch chart','Promijeni dijagram'],['Zeitraum im Diagramm','Period in the chart','Razdoblje u dijagramu'],['Alle Jahre','All years','Sve godine'],['Gewinn pro Jahr. {n}* bis heute, nicht hochgerechnet.','Profit per year. {n}* to date, not projected.','Dobit po godini. {n}* do danas, nije preračunato.'],['Firmenzahlen der Vorjahre übernommen.','Company figures of previous years taken over.','Brojke tvrtke za prethodne godine preuzete.'],['Einkommen- und Gewerbesteuer auf den Gewinn bis heute, geschätzt, minus schon gezahlt','Income and trade tax on the profit to date, estimated, minus already paid','Porez na dohodak i Gewerbesteuer na dobit do danas, procjena, minus već plaćeno'],['Gewerbesteuer {n}','Trade tax {n}','Gewerbesteuer {n}'],['Einkommensteuer {n}','income tax {n}','porez na dohodak {n}'],['geschätzt aus {n} Gewinn: {t}','estimated from {n} profit: {t}','procjena iz dobiti {n}: {t}'],['geschätzt aus {n} Gewinn: {t}. Schon gezahlt: {n}','estimated from {n} profit: {t}. Already paid: {n}','procjena iz dobiti {n}: {t}. Već plaćeno: {n}'],
 ['geschätzt aus {n} Gewinn: {t}. Nicht angerechnet, weil das Jahr im Text fehlt: {n}','estimated from {n} profit: {t}. Not credited because the year is missing in the text: {n}','procjena iz dobiti {n}: {t}. Nije uračunato jer u tekstu nedostaje godina: {n}'],['geschätzt aus {n} Gewinn: {t}. Schon gezahlt: {n}. Nicht angerechnet, weil das Jahr im Text fehlt: {n}','estimated from {n} profit: {t}. Already paid: {n}. Not credited because the year is missing in the text: {n}','procjena iz dobiti {n}: {t}. Već plaćeno: {n}. Nije uračunato jer u tekstu nedostaje godina: {n}'],['Zahlen fehlen noch. Am PC unter Firma auf „Ordner einlesen“ klicken.','Figures are still missing. On the PC, click “Read folder” under Company.','Brojke još nedostaju. Na računalu pod Tvrtka klikni „Učitaj mapu“.'],['Umsatzsteuer','VAT','PDV'],['{n} aus den Firmeneinnahmen seit {n}, Vorsteuer nicht abgezogen','{n} of the business income since {n}, input VAT not deducted','{n} od prihoda tvrtke od {n}, pretporez nije odbijen'],['Kautionen','Deposits','Polozi'],['gehört deinem Mieter','belongs to your tenant','pripada tvom najmoprimcu'],['{n} Mieter, beim Auszug zurückzuzahlen','{n} {tenant|tenants}, to be repaid when they move out','{n} {najmoprimac|najmoprimca|najmoprimaca}, vraća se pri iseljenju'],['Frei verfügbar','Freely available','Slobodno raspoloživo'],['Was dir nach Abzügen wirklich bleibt','What is really left for you after deductions','Što ti nakon odbitaka stvarno ostaje'],['Auf allen Konten','On all accounts','Na svim računima'],['− Umsatzsteuer','− VAT','− PDV'],['− Kautionen','− Deposits','− Polozi'],['− Steuer {n}','− Tax {n}','− Porez {n}'],['= Frei verfügbar','= Freely available','= Slobodno raspoloživo'],['Umsatzsteuer-Voranmeldung','VAT return','Prijava PDV-a'],
 ['jeden Monat','every month','svaki mjesec'],['jedes Quartal','every quarter','svako tromjesečje'],['keine Umsatzsteuer','no VAT','bez PDV-a'],['Die Steuern sind geschätzt, der Bescheid kann abweichen. Deine Rücklagen für Reparaturen sind nicht abgezogen, weil das Geld dir gehört. Keine Steuerberatung.','The taxes are estimated, the assessment may differ. Your reserves for repairs are not deducted because the money is yours. Not tax advice.','Porezi su procijenjeni, rješenje može odstupati. Tvoje pričuve za popravke nisu odbijene jer novac pripada tebi. Nije porezno savjetovanje.'],['{s}: Vertrag läuft weiter bis {n}.','{s}: the contract continues until {n}.','{s}: ugovor traje dalje do {n}.'],['Ab {n}/{n} gibt es schon eine Miete. Tippe in der Liste auf „Ändern“.','There is already a rent from {n}/{n}. Tap “Change” in the list.','Od {n}/{n} već postoji najamnina. U popisu dodirni „Promijeni“.'],['{n} im Quartal','{n} per quarter','{n} tromjesečno'],['ab {n}/{n}','from {n}/{n}','od {n}/{n}'],['bis {n}/{n}','until {n}/{n}','do {n}/{n}'],['seit {n}/{n}','since {n}/{n}','od {n}/{n}'],['beendet {n}/{n}','ended {n}/{n}','završilo {n}/{n}'],['z. B. Müllabfuhr','e.g. waste collection','npr. odvoz smeća'],['z. B. bis 200 € pro Reparatur','e.g. up to 200 € per repair','npr. do 200 € po popravku'],['Ab {n}/{n} zählen Reparaturen nicht mehr bei dir.','From {n}/{n} repairs no longer count for you.','Od {n}/{n} popravci se više ne računaju tebi.'],['Ab sofort zählen Reparaturen nicht mehr bei dir.','Repairs no longer count for you from now on.','Od sada se popravci više ne računaju tebi.'],['Angehakt wird es ab {n} bei der Einheit eingetragen.','If ticked, it is entered for the unit from {n}.','Ako je označeno, upisuje se kod jedinice od {n}.'],
 ['Angehakt wird es ab sofort bei der Einheit eingetragen.','If ticked, it is entered for the unit from now on.','Ako je označeno, odmah se upisuje kod jedinice.'],['{s} ({n}) fällt dann bei dir weg','{s} ({n}) then no longer counts for you','{s} ({n}) tada otpada kod tebe'],['{n} Eintrag übernommen.','{n} entry taken over.','Preuzet {n} unos.'],['{n} Einträge übernommen.','{n} entries taken over.','Preuzeto unosa: {n}.'],['Nichts übernommen.','Nothing taken over.','Ništa nije preuzeto.'],['„{q}“ gibt es ab diesem Monat schon.','“{q}” already exists from this month.','„{q}“ već postoji od ovog mjeseca.'],['{n} im Jahr, geteilt durch {n}','{n} per year, divided by {n}','{n} godišnje, podijeljeno s {n}'],['{n} im Quartal, geteilt durch {n}','{n} per quarter, divided by {n}','{n} tromjesečno, podijeljeno s {n}'],['davon {n}/{n}','of which {n}/{n}','od toga {n}/{n}'],['{n} Mio','{n}M','{n} mil.'],['{n} Punkt','{n} point','{n} točka'],['{n} Punkte','{n} points','{n} {točka|točke|točaka}'],['{t} – {n} / {n}','{t} – {n} / {n}','{t} – {n} / {n}'],['▲ {n} ({n}) seit Jahresbeginn','▲ {n} ({n}) since start of year','▲ {n} ({n}) od početka godine'],['▼ {n} ({n}) seit Jahresbeginn','▼ {n} ({n}) since start of year','▼ {n} ({n}) od početka godine'],['▲ {n} seit Jahresbeginn','▲ {n} since start of year','▲ {n} od početka godine'],['▼ {n} seit Jahresbeginn','▼ {n} since start of year','▼ {n} od početka godine'],['Jahresbeginn {n}k €','Start of year {n}k €','Početak godine {n}k €'],['Jahresbeginn {n}','Start of year {n}','Početak godine {n}'],['Vermögen {n}','Assets {n}','Imovina {n}'],['über dem Stand vom Jahresbeginn','above the level at the start of the year','iznad stanja s početka godine'],
 ['unter dem Stand vom Jahresbeginn','below the level at the start of the year','ispod stanja s početka godine'],['Gesamt','Total','Ukupno'],['optional','optional','neobavezno'],['leer = automatisch','empty = automatic','prazno = automatski'],['leer = endet','empty = ends','prazno = završava'],['leer = alles','empty = everything','prazno = sve'],['z. B. Neues Auto','e.g. new car','npr. novi auto'],['z. B. Neuer Boiler','e.g. new boiler','npr. novi bojler'],['z. B. vodafone','e.g. vodafone','npr. vodafone'],['z. B. Hauskredit','e.g. home loan','npr. stambeni kredit'],['optional, z. B. Darlehen 4711','optional, e.g. loan 4711','neobavezno, npr. kredit 4711'],['optional, z. B. bar','optional, e.g. cash','neobavezno, npr. gotovina'],['{n} brutto','{n} gross','{n} bruto'],['Steuer {n} von {n} der Miete','Tax {n} on {n} of rent','Porez {n} na {n} najma'],['Porez {n} von {n} der Miete','Porez {n} on {n} of rent','Porez {n} na {n} najma'],['{n}/{n} bis {n}/{n}','{n}/{n} to {n}/{n}','{n}/{n} do {n}/{n}'],['{s}, Anteil {n}/{n} der übrigen','{s}, share of {n}/{n} of the others','{s}, udio {n}/{n} ostalih'],['früher','earlier','ranije'],['Wie viel hat sie gezahlt (€)','How much did the insurance pay (€)','Koliko je osiguranje platilo (€)'],['am {n}','on {n}','dana {n}'],['Kündigung','Notice','Otkaz'],['netto, Kauf {n}','net, purchase {n}','neto, kupnja {n}'],['netto, vermieteter Anteil {n}','net, rented share {n}','neto, iznajmljeni dio {n}'],['ca. {n} J.','approx. {n} yrs','oko {n} g.'],['Überschuss {n}/Mt.','Surplus {n}/mo.','Višak {n}/mj.'],['Brutto {n}','Gross {n}','Bruto {n}'],['Brutto –','Gross –','Bruto –'],['amortisiert ca. {n} J.','paid back in approx. {n} yrs','povrat za oko {n} g.'],['Kaufpreis {n}','Purchase price {n}','Kupovna cijena {n}'],
 ['Steuer ca. {n} im Monat','tax approx. {n} per month','porez oko {n} mjesečno'],['ändern','change','promijeni'],['Von','From','Od'],['Bis','To','Do'],['fehlt','missing','nedostaje'],['{n} bezahlt','{n} paid','{n} {plaćen|plaćena|plaćenih}'],['Ausgangsrechnungen Q{n}','Outgoing invoices Q{n}','Izlazni računi Q{n}'],['Ausgangsrechnungen im Jahr {n}','Outgoing invoices in {n}','Izlazni računi u {n}.'],['Eingangsrechnungen Q{n}','Incoming invoices Q{n}','Ulazni računi Q{n}'],['Eingangsrechnungen im Jahr {n}','Incoming invoices in {n}','Ulazni računi u {n}.'],['Keine Zahlungseingänge in diesem Jahr (kein Firmenkonto zugeordnet)','No incoming payments this year (no company account assigned)','Nema uplata u ovoj godini (nije dodijeljen račun tvrtke)'],['Keine Zahlungseingänge in diesem Quartal (kein Firmenkonto zugeordnet)','No incoming payments this quarter (no company account assigned)','Nema uplata u ovom tromjesečju (nije dodijeljen račun tvrtke)'],['Einnahmen Q{n} {n}','Income Q{n} {n}','Prihodi Q{n} {n}'],['Ausgaben Q{n} {n}','Expenses Q{n} {n}','Troškovi Q{n} {n}'],['Ergebnis Q{n} {n}','Result Q{n} {n}','Rezultat Q{n} {n}'],['Einnahmen {n}','Income {n}','Prihodi {n}'],['Ausgaben {n}','Expenses {n}','Troškovi {n}'],['Ergebnis {n}','Result {n}','Rezultat {n}'],['Steuer {n}','Tax {n}','Porez {n}'],['Jahr {n}','Year {n}','Godina {n}'],['Absender','Sender','Pošiljatelj'],['Empfänger','Recipient','Primatelj'],['Link','Link','Poveznica'],['Code','Code','Kod'],['Mietvertrag','Rental contract','Ugovor o najmu'],['Version {n}','Version {n}','Verzija {n}'],['oder','or','ili'],['Nur','Only','Samo'],['Rechnung','Invoice','Račun'],['heute','today','danas'],['seit {n} Tag','{n} day ago','prije {n} dan'],['seit {n} Tagen','{n} days ago','prije {n} {dan|dana|dana}'],
 ['in {n} Tag','in {n} day','za {n} dan'],['in {n} Tagen','in {n} days','za {n} {dan|dana|dana}'],['vor {n} Tag','{n} day ago','prije {n} dan'],['vor {n} Tagen','{n} days ago','prije {n} {dan|dana|dana}'],['seit {n} Tag fällig','due {n} day ago','dospjelo prije {n} dan'],['seit {n} Tagen fällig','due {n} days ago','dospjelo prije {n} {dan|dana|dana}'],['fällig in {n} Tag','due in {n} day','dospijeva za {n} dan'],['fällig in {n} Tagen','due in {n} days','dospijeva za {n} {dan|dana|dana}'],['jährlich','yearly','godišnje'],['monatlich','monthly','mjesečno'],['Termin {n}','Date {n}','Termin {n}'],['entfernt {n}','removed {n}','uklonjeno {n}'],['Einspielen','Restore','Vrati'],['{n} Jahr','{n} year','{n} godina'],['{n} Jahre','{n} years','{n} {godina|godine|godina}'],['Raten {s}','Instalments {s}','Rate {s}'],['Komplett zurückgezahlt','Fully repaid','Potpuno vraćeno'],['Schuldet dir noch','Still owes you','Još ti duguje'],['Du schuldest','You owe','Ti duguješ'],['steuerfrei','tax-free','neoporezivo'],['nach Steuern','after tax','nakon poreza'],['Gewinn hochgerechnet','Projected profit','Preračunata dobit'],['Abgaben','Taxes and contributions','Davanja'],['In Kroatien steigen die Paušal-Stufen über {n} ab {n} deutlich.','In Croatia the flat-rate brackets above {n} rise sharply from {n}.','U Hrvatskoj paušalni razredi iznad {n} od {n}. znatno rastu.'],['Ab {n} neue Paušal-Stufen','New flat-rate brackets from {n}','Od {n}. novi paušalni razredi'],['{s}: Beim letzten Abruf kam ein Fehler von der Bank ({s}). Meist ist das vorübergehend.','{s}: The last fetch returned an error from the bank ({s}). This is usually temporary.','{s}: Pri zadnjem dohvaćanju banka je javila grešku ({s}). To je najčešće privremeno.'],
 ['{s}: Beim letzten Abruf brach die Verbindung zum Server ab.','{s}: The connection to the server dropped during the last fetch.','{s}: Pri zadnjem dohvaćanju prekinula se veza s poslužiteljem.'],['Tippe auf','Tap','Dodirni'],['neu verbinden','reconnect','poveži ponovno'],['Ja, erledigt','Yes, done','Da, riješeno'],['Miete {l}: {n} von {n} da','Rent {l}: {n} of {n} in','Najam {l}: stiglo {n} od {n}'],['normal','normal','normalno'],['aggressiv','aggressive','agresivno'],['Start {n}','Start {n}','Početak {n}'],['Sonderzahlung {n}','Extra payment {n}','Izvanredna uplata {n}'],['{n} verbunden','{n} connected','{n} {povezana|povezane|povezanih}'],['Umsatz Q{n} {n}','Revenue Q{n} {n}','Promet Q{n} {n}'],['Niža stopa %','Lower rate %','Niža stopa %'],['Viša stopa %','Higher rate %','Viša stopa %'],['zuletzt {n}','last {n}','zadnje {n}'],['Beleg in der App','receipt in the app','račun u aplikaciji'],['WLAN','Wi-Fi','Wi-Fi'],['privat','private','privatno'],['PDV','VAT','PDV'],['z. B. {t}','e.g. {t}','npr. {t}'],['Firma {n}','Company {n}','Tvrtka {n}'],['Kauf','Purchase','Kupnja'],['Name des Mieters','Tenant’s name','Ime najmoprimca'],['davon Kaution {n}','of which deposit {n}','od toga polog {n}'],['so nie','never like this','ovako nikad'],['IBAN Gegenseite','Counterparty IBAN','IBAN druge strane'],['Datei {n} von {n}','File {n} of {n}','Datoteka {n} od {n}'],['letzte 12 Monate, nach Versicherung','last 12 months, after insurance','zadnjih 12 mjeseci, nakon osiguranja'],['geplant','planned','planirano'],['OIB Mieter','Tenant’s OIB','OIB najmoprimca'],['niža stopa','lower rate','niža stopa'],['viša stopa','higher rate','viša stopa'],['ja','yes','da'],['nein','no','ne'],['{n} Eintrag ergänzt.','{n} entry added.','Dodan {n} unos.'],
 ['{n} Eintrag gelöscht. Er bleibt jetzt auf allen Geräten weg.','{n} entry deleted. It now stays deleted on all devices.','Obrisan {n} unos. Sada ostaje obrisan na svim uređajima.'],['Neue Miete {n} gilt ab {n}/{n}.','New rent {n} applies from {n}/{n}.','Nova najamnina {n} vrijedi od {n}/{n}.'],['Kontostand {n} übernehmen','Use balance {n}','Preuzmi stanje {n}'],['Spalte {n}','Column {n}','Stupac {n}'],['keine','none','nema'],['Von Hand','By hand','Ručno'],['abbezahlt','paid off','otplaćeno'],['{n} von {n}','{n} of {n}','{n} od {n}'],['Fehler','Error','Greška'],['Fehler ({s}).','Error ({s}).','Greška ({s}).'],['{n} Monat früher','{n} month earlier','{n} mjesec ranije'],['{n} Monate früher','{n} months earlier','{n} {mjesec|mjeseca|mjeseci} ranije'],['Vertragskonto {s}','Contract account {s}','Ugovorni račun {s}'],['→ Alte Mieter bei {s}','→ Former tenants at {s}','→ Bivši najmoprimci kod {s}'],['Mieter zahlt {t} ab {n}/{n}','Tenant pays {t} from {n}/{n}','Najmoprimac plaća {t} od {n}/{n}'],['{n} Eintrag ergänzen','Add {n} entry','Dodaj {n} unos'],['{n} Eintrag löschen','Delete {n} entry','Obriši {n} unos'],['{n} schon da','{n} already there','{n} već postoji'],['erledigt','done','riješeno'],['eingeschaltet','switched on','uključene'],['{n}/{n}–offen','{n}/{n}–open','{n}/{n}–otvoreno'],['Ab sofort zahlt der Mieter','From now the tenant pays','Odmah plaća najmoprimac'],['{n} im Quartal, geteilt durch {n}, davon {n}/{n}','{n} per quarter, divided by {n}, of which {n}/{n}','{n} tromjesečno, podijeljeno s {n}, od toga {n}/{n}'],['doppelt','duplicate','duplikat'],['von der Versicherung','from the insurance','od osiguranja'],['zahlt {s}','paid by {s}','plaća {s}'],['ab {n}/{n} zahlt {s}','from {n}/{n} paid by {s}','od {n}/{n} plaća {s}'],
 ['eigene Sätze {n}/{n}','own rates {n}/{n}','vlastite stope {n}/{n}'],['Ohne eigene Odluka (Standard) {n}/{n}','No own decision (standard) {n}/{n}','Bez vlastite odluke (standard) {n}/{n}'],['Immer zur Firma?','Always for the company?','Uvijek za tvrtku?'],['Sollen Rechnungen von','Should invoices from','Želiš li da računi od'],['künftig immer zur Firma gehören?','always belong to the company from now on?','ubuduće uvijek pripadaju tvrtki?'],['Ja, immer','Yes, always','Da, uvijek'],['Rechnungen von „{q}“ gehören ab jetzt immer zur Firma.','Invoices from “{1}” now always belong to the company.','Računi od „{1}“ od sada uvijek pripadaju tvrtki.'],['Gespeichert. Die Ausgabe zählt bei der Firma.','Saved. The expense counts for the company.','Spremljeno. Trošak se računa kod tvrtke.'],['Beleg gespeichert. Die Ausgabe zählt bei der Firma.','Receipt saved. The expense counts for the company.','Račun je spremljen. Trošak se računa kod tvrtke.'],['{n} Beleg war doppelt und zählt jetzt nur einmal.','{n} receipt was a duplicate and now counts only once.','{n} račun bio je dvostruk i sada se računa samo jednom.'],['{n} Belege waren doppelt und zählen jetzt nur einmal.','{n} receipts were duplicates and now count only once.','Računi ({n}) bili su dvostruki i sada se računaju samo jednom.'],['In Google Drive: {t}','In Google Drive: {1}','Na Google Driveu: {1}'],['Kommt in Google Drive: {t}','Will be stored in Google Drive: {1}','Dolazi na Google Drive: {1}'],['Wartet auf den Ordner {n} in Google Drive','Waiting for the folder {1} in Google Drive','Čeka mapu {1} na Google Driveu'],['Nicht in Google Drive: Die E-Mail wurde nicht gefunden','Not in Google Drive: the email was not found','Nije na Google Driveu: e-poruka nije pronađena'],
 ['Nicht in Google Drive: Das Foto fehlt','Not in Google Drive: the photo is missing','Nije na Google Driveu: nedostaje fotografija'],['Öffnen ›','Open ›','Otvori ›'],['Sobald sie bezahlt ist, kommt sie in Google Drive, in den Monat der Zahlung.','As soon as it is paid, it is stored in Google Drive, in the month of payment.','Čim bude plaćen, sprema se na Google Drive, u mjesec plaćanja.'],['Sobald eine bezahlt ist, kommt sie von selbst in Google Drive.','As soon as one is paid, it is stored in Google Drive automatically.','Čim je neki plaćen, sam se sprema na Google Drive.'],['Verbinde zuerst unter Mehr → Rechnungen deine Gmail. Dann legt das Skript Firmen-Rechnungen automatisch in Google Drive ab.','First connect your Gmail under More → Invoices. Then the script stores company invoices in Google Drive automatically.','Najprije pod Više → Računi poveži svoj Gmail. Tada skripta račune tvrtke automatski sprema na Google Drive.'],['Dein Skript bei Google ist noch die alte Version.','Your script at Google is still the old version.','Tvoja skripta kod Googlea još je stara verzija.'],['Tippe unten auf „Skript neu erstellen“. Dann kommt alles, was zur Firma gehört, nach der Zahlung von selbst in den richtigen Monat, auch Fotos von Belegen.','Tap “Create new script” below. Then everything that belongs to the company goes into the right month by itself after payment, including photos of receipts.','Dodirni dolje „Izradi novu skriptu“. Tada sve što pripada tvrtki nakon plaćanja samo dolazi u pravi mjesec, i fotografije računa.'],['Was zur Firma gehört, kommt als PDF in Google Drive, sobald es bezahlt ist:','What belongs to the company is stored as PDF in Google Drive as soon as it is paid:','Što pripada tvrtki, sprema se kao PDF na Google Drive čim je plaćeno:'],
 ['Firma › Quartal › Monat der Zahlung','Firma › quarter › month of payment','Firma › tromjesečje › mjesec plaćanja'],['. Das gilt für Rechnungen aus Gmail und für Fotos von Belegen. Über Drive für Desktop landet alles auch auf deinem PC.','. This applies to invoices from Gmail and to photos of receipts. With Drive for desktop everything also ends up on your PC.','. To vrijedi za račune iz Gmaila i za fotografije računa. Preko programa Drive za računala sve stiže i na tvoj PC.'],['. Das gilt für Rechnungen aus Gmail und für Fotos von Belegen. Über Drive für Desktop landet alles auch auf deinem PC. Zuletzt geprüft am {n} um {n}:{n} Uhr.','. This applies to invoices from Gmail and to photos of receipts. With Drive for desktop everything also ends up on your PC. Last checked on {1} at {2}:{3}.','. To vrijedi za račune iz Gmaila i za fotografije računa. Preko programa Drive za računala sve stiže i na tvoj PC. Zadnja provjera {1} u {2}:{3}.'],['{n} Rechnung wartet auf den Ordner {n}.','{1} invoice is waiting for the folder {2}.','{1} račun čeka mapu {2}.'],['{n} Rechnungen warten auf den Ordner {n}.','{1} invoices are waiting for the folder {2}.','Računi ({1}) čekaju mapu {2}.'],['Lege in Google Drive im Ordner Firma einen Ordner','In Google Drive, create a folder','Na Google Driveu u mapi Firma napravi mapu'],['an, dann kommen sie von selbst hinein.','in the folder Firma, then they go there by themselves.','pa će sami doći u nju.'],['Neues Jahr: Lege im Ordner Firma einen Ordner','New year: create a folder','Nova godina: u mapi Firma napravi mapu'],['an. Alles, was dann bezahlt wird, kommt dort hinein.','in the folder Firma. Everything that is paid from then on goes there.','. Sve što se od tada plati, dolazi u nju.'],
 ['Als bezahlt markiert. Die Rechnung kommt in Google Drive in den {t}.','Marked as paid. The invoice will be stored in Google Drive in {1}.','Označeno kao plaćeno. Račun dolazi na Google Drive u mapu: {1}.'],['Beleg gespeichert. Er zählt bei der Firma und kommt in Google Drive in den {t}.','Receipt saved. It counts for the company and will be stored in Google Drive in {1}.','Račun je spremljen. Računa se kod tvrtke i dolazi na Google Drive u mapu: {1}.'],['Der Beleg kommt als PDF in Google Drive, in den Monat vom Datum oben.','The receipt is stored as PDF in Google Drive, in the month of the date above.','Račun se sprema kao PDF na Google Drive, u mjesec gornjeg datuma.'],['Rechnungen von diesen Absendern gehören immer zur Firma. Mehrere mit Komma trennen.','Invoices from these senders always belong to the company. Separate several with commas.','Računi ovih pošiljatelja uvijek pripadaju tvrtki. Više njih odvoji zarezom.'],['Was in der App zur Firma gehört und bezahlt ist, legt das Skript als PDF in Google Drive ab:','The script stores everything that belongs to the company in the app and is paid as PDF in Google Drive:','Sve što u aplikaciji pripada tvrtki i plaćeno je, skripta sprema kao PDF na Google Drive:'],['Die PDF ist größer als 5 MB.','The PDF is larger than 5 MB.','PDF je veći od 5 MB.'],['Die PDF konnte nicht gelesen werden.','The PDF could not be read.','PDF se nije mogao pročitati.'],['Betrag und Datum aus der PDF. Bitte prüfen und zuordnen.','Amount and date from the PDF. Please check and assign.','Iznos i datum iz PDF-a. Provjeri i razvrstaj.'],['PDF ist gespeichert. Bitte Betrag und Datum eintragen.','The PDF is saved. Please enter amount and date.','PDF je spremljen. Upiši iznos i datum.'],['Nicht doppelt','Not a duplicate','Nije duplo'],
 ['Nicht doppelt: {s}','Not a duplicate: {1}','Nije duplo: {1}'],['Gemerkt. Beide Umsätze bleiben.','Noted. Both transactions stay.','Zapamćeno. Obje transakcije ostaju.'],['Objekt-Infos','Property details','Podaci o objektu'],['Baujahr','Year built','Godina izgradnje'],['Kaufdatum','Purchase date','Datum kupnje'],['Fläche gesamt (m²)','Total area (m²)','Ukupna površina (m²)'],['Fläche','Area','Površina'],['Summe der Einheiten','Sum of the units','Zbroj jedinica'],['eintragen','add','upiši'],['Kaufpreis oder Baukosten','Purchase price or building costs','Kupovna cijena ili troškovi gradnje'],['Kosten gesamt','Total costs','Troškovi ukupno'],['Kosten pro m²','Costs per m²','Trošak po m²'],['Baujahr bitte mit vier Ziffern, z. B. 2015.','Please enter the year built with four digits, e.g. 2015.','Upiši godinu izgradnje s četiri znamenke, npr. 2015.'],['Fläche ist keine gültige Zahl.','The area is not a valid number.','Površina nije ispravan broj.'],['Welche Konten zählen dafür?','Which accounts count for it?','Koji se računi uzimaju u obzir?'],['Alle Konten zusammen','All accounts together','Svi računi zajedno'],['Alle Konten','All accounts','Svi računi'],['Stand {n}, davon ca. {n} für Steuern','Balance {1}, of which approx. {2} for taxes','Stanje {1}, od toga oko {2} za porez'],['Stand {n}, davon {n} für Kautionen','Balance {1}, of which {2} for deposits','Stanje {1}, od toga {2} za pologe'],['Stand {n}, davon ca. {n} für Steuern und Kautionen','Balance {1}, of which approx. {2} for taxes and deposits','Stanje {1}, od toga oko {2} za porez i pologe'],['Lieber selbst einen Betrag eintragen','Enter an amount yourself instead','Radije ručno upiši iznos'],['Lieber die Konten zählen lassen','Use the accounts instead','Radije uzmi stanje računa'],
 ['Bitte mindestens ein Konto wählen.','Please choose at least one account.','Odaberi barem jedan račun.'],['Verfügbar','Available','Raspoloživo'],['Schon für andere Wünsche eingeplant','Already planned for other wishes','Već predviđeno za druge želje'],['Trag den Preis ein, dann siehst du, wann es so weit ist.','Enter the price to see when you will get there.','Upiši cijenu pa ćeš vidjeti kada će biti moguće.'],['Es fehlen noch','Still missing','Još nedostaje'],['Das Geld ist da','The money is there','Novac je tu'],['So wie jetzt','At the current pace','Sadašnjim tempom'],['So wie jetzt: {t}','At the current pace: {1}','Sadašnjim tempom: {1}'],['Mit Sparplan','With savings plan','S planom štednje'],['Im Monat bleiben etwa','About','Mjesečno ostaje oko'],['übrig.','is left over each month.','.'],['Berechnung ansehen ›','View calculation ›','Pogledaj izračun ›'],['Von Hand eingetragen','Entered by hand','Upisano ručno'],['Kein Konto gewählt','No account chosen','Nije odabran račun'],['{s} verfügbar, es fehlen {s}','{1} available, {2} missing','{1} raspoloživo, nedostaje {2}'],['{s} gespart, es fehlen {s}','{1} saved, {2} missing','{1} ušteđeno, nedostaje {2}'],['Das Geld geht der Reihe nach an deine Wünsche. Zum Sortieren lange gedrückt halten und ziehen.','The money goes to your wishes in order. Press and hold, then drag to reorder.','Novac ide redom na tvoje želje. Za promjenu redoslijeda drži pritisnuto i povuci.'],['{t} (in {n} Jahren)','{1} (in {2} years)','{1} (za {2} {godinu|godine|godina})'],['{t} (in {n} Jahren und {n} Monat)','{1} (in {2} years and {3} month)','{1} (za {2} {godinu|godine|godina} i {3} mjesec)'],['{t} (in {n} Jahren und {n} Monaten)','{1} (in {2} years and {3} months)','{1} (za {2} {godinu|godine|godina} i {3} {mjesec|mjeseca|mjeseci})'],
 ['Soll dieser Wunsch zuerst dran sein, zieh ihn im Sparplan nach oben.','If this wish should come first, drag it up in the savings plan.','Ako ova želja treba biti prva, povuci je prema gore u planu štednje.'],['{n} neuer Umsatz','{1} new transaction','{1} nova transakcija'],['{n} neue Rechnung','{1} new invoice','{1} novi račun'],['{n} neue Rechnungen','{1} new invoices','{1} {novi račun|nova računa|novih računa}'],['Das ist neu','What is new','Novosti'],['Nichts Neues','Nothing new','Ništa novo'],['Bitte zuordnen','Please assign','Razvrstaj'],['Von der App zugeordnet','Assigned by the app','Razvrstala aplikacija'],['Stimmt es? Dann abhaken.','Correct? Then tick it off.','Točno? Onda označi.'],['Gerade dazugekommen','Just added','Upravo stiglo'],['Alles abhaken','Tick everything off','Označi sve'],['Alles abgehakt.','Everything ticked off.','Sve je označeno.'],['Später','Later','Kasnije'],['Abhaken: {s}','Tick off: {1}','Označi: {1}'],['Abgehakt: {s}','Ticked off: {1}','Označeno: {1}'],['Abgehakt, aber noch nicht zugeordnet','Ticked off, but not assigned yet','Označeno, ali još nije razvrstano'],['Abgehakt. {n} Umsatz ist noch nicht zugeordnet.','Ticked off. {1} transaction is not assigned yet.','Označeno. {1} transakcija još nije razvrstana.'],['Abgehakt. {n} Umsätze sind noch nicht zugeordnet.','Ticked off. {1} transactions are not assigned yet.','Označeno. {1} {transakcija još nije razvrstana|transakcije još nisu razvrstane|transakcija još nije razvrstano}.'],['aus dem Belege-Ordner','from the receipts folder','iz mape s računima'],['Betrag bitte prüfen','Please check the amount','Provjeri iznos'],['Zählt als Firmenausgabe','Counts as a company expense','Računa se kao trošak tvrtke'],
 ['✓ Rechnung {s} damit bezahlt','✓ This paid the invoice {1}','✓ Time je plaćen račun {1}'],['Wohl doppelt, prüfen ›','Probably a duplicate, check ›','Vjerojatno duplo, provjeri ›'],['Bitte prüfen: vielleicht keine Rechnung','Please check: maybe not an invoice','Provjeri: možda nije račun'],['Wird abgebucht, die App hakt sie dann selbst ab','Paid by direct debit, the app will then tick it off itself','Naplaćuje se izravnim terećenjem, aplikacija će ga sama označiti'],['Bleibt offen, bis sie bezahlt ist','Stays open until it is paid','Ostaje otvoren dok se ne plati'],['Als bezahlt markiert','Marked as paid','Označeno kao plaćeno'],['Als „keine Rechnung“ markiert','Marked as “not an invoice”','Označeno kao „nije račun“'],['Rückgängig','Undo','Poništi'],['Zuordnen …','Assign …','Razvrstaj …'],['≈ {s}: von der App aus deinen Buchungen gerechnet, Steuer geschätzt. Gilt, bis die Zahlen vom Steuerberater da sind.','≈ {s}: calculated by the app from your transactions, tax estimated. Used until your tax adviser’s figures arrive.','≈ {s}: aplikacija je izračunala iz tvojih knjiženja, porez je procijenjen. Vrijedi dok ne stignu brojke od poreznog savjetnika.'],['Für {n} gibt es nur aus {n} von 12 Monaten Umsätze.','For {n}, only {n} of 12 months have transactions.','Za {n} postoje prometi samo za {n} od 12 mjeseci.'],['{n} Umsätze warten auf Zuordnung','{n} transactions waiting to be assigned','{n} {transakcija čeka|transakcije čekaju|transakcija čeka} na razvrstavanje'],['Dein Stand · letzte {n} Monate','Your status · last {n} months','Tvoje stanje · {zadnji|zadnja|zadnjih} {n} {mjesec|mjeseca|mjeseci}'],
 ['{n} mehr als im Schnitt der letzten {n} Monate ({n})','{n} more than the average of the last {n} months ({n})','{n} više od prosjeka {>zadnjeg|zadnja|zadnjih} {n} {mjeseca|mjeseca|mjeseci} ({n})'],['{n} Buchungen','{n} transactions','{n} {transakcija|transakcije|transakcija}'],['Noch {n} bis zum {n}-Jahres-Puffer','{n} to go until the {n}-year buffer','Još {n} do pričuve za {n} {godinu|godine|godina}'],['{n} Einträge','{n} entries','{n} {unos|unosa|unosa}'],['Komplett zurückgezahlt · {n} Buchungen','Fully repaid · {n} transactions','Potpuno vraćeno · {n} {transakcija|transakcije|transakcija}'],['Schuldet dir noch · {n} Buchungen','Still owes you · {n} transactions','Još ti duguje · {n} {transakcija|transakcije|transakcija}'],['Du schuldest · {n} Buchungen','You owe · {n} transactions','Ti duguješ · {n} {transakcija|transakcije|transakcija}'],['Private Ausgaben der letzten {n} Monate','Private expenses of the last {n} months','Privatni troškovi {zadnjeg|zadnja|zadnjih} {n} {mjeseca|mjeseca|mjeseci}'],['{n} neu, davon {n} automatisch zugeordnet. {n} waren schon da.','{n} new, {n} assigned automatically. {n} were already there.','{n} {nova|nove|novih}, od toga {n} automatski {razvrstana|razvrstane|razvrstano}. {n} {je već postojala|su već postojale|je već postojalo}.'],['{n} neu, davon {n} automatisch zugeordnet. {n} war schon da.','{n} new, {n} assigned automatically. {n} was already there.','{n} {nova|nove|novih}, od toga {n} automatski {razvrstana|razvrstane|razvrstano}. {n} je već postojala.'],['{n} Umsätze zugeordnet.','{n} transactions assigned.','{Razvrstana je|Razvrstane su|Razvrstano je} {n} {transakcija|transakcije|transakcija}.'],
 ['{n} offene Umsätze zugeordnet.','{n} open transactions assigned.','{Razvrstana je|Razvrstane su|Razvrstano je} {n} {otvorena transakcija|otvorene transakcije|otvorenih transakcija}.'],['{n} von {n} Aufgaben erledigt','{n} of {n} tasks done','{n} od {n} {zadatka|zadatka|zadataka} gotovo'],['Ziel {n} als {n}-Jahres-Puffer, geplant mit {n} im Jahr ab {n}. Ein Teil des freien Geldes kann die Rücklage schneller auffüllen.','Target {n} as a {n}-year buffer, planned with {n} per year from {n}. Part of the spare money can fill the reserve faster.','Cilj {n} kao pričuva za {n} {godinu|godine|godina}, planirano {n} godišnje od {n}. Dio slobodnog novca može brže napuniti pričuvu.'],['Bruttorendite {n} · Nettorendite {n} · Amortisation ca. {n} Jahre','Gross yield {n} · net yield {n} · payback approx. {n} years','Bruto prinos {n} · neto prinos {n} · povrat za oko {n} {godinu|godine|godina}'],['{n} Buchungen · {n}','{n} transactions · {n}','{n} {transakcija|transakcije|transakcija} · {n}'],['{n} neue Umsätze von der Bank, davon {n} automatisch zugeordnet.','{n} new transactions from the bank, {n} assigned automatically.','{n} {nova transakcija|nove transakcije|novih transakcija} iz banke, od toga {n} automatski {razvrstana|razvrstane|razvrstano}.'],['{n} Konten','{n} accounts','{n} {račun|računa|računa}'],['{n} Belegfotos sind nur auf diesem Gerät gespeichert und gehen dabei verloren.','{n} receipt photos are only on this device and will be lost.','{n} {fotografija|fotografije|fotografija} računa {postoji|postoje|postoji} samo na ovom uređaju i bit će {izgubljena|izgubljene|izgubljeno}.'],['danach + {n} Monate','then + {n} months','zatim + {n} {mjesec|mjeseca|mjeseci}'],['Frist {n} Monate','{n} months notice','rok {n} {mjesec|mjeseca|mjeseci}'],
 ['{n} Zähler','{n} {meter|meters}','{n} {brojilo|brojila|brojila}'],['{n} Einträge ergänzen','Add {n} entries','Dodaj {n} {unos|unosa|unosa}'],['{n} Einträge ergänzt.','{n} entries added.','{Dodan|Dodana|Dodano} {n} {unos|unosa|unosa}.'],['{n} Monate','{n} months','{n} {mjesec|mjeseca|mjeseci}'],['Kündigungsfrist: {n} Monate','Notice period: {n} months','Otkazni rok: {n} {mjesec|mjeseca|mjeseci}'],['{n} Einträge löschen','Delete {n} entries','Obriši {n} {unos|unosa|unosa}'],['{n} Einträge gelöscht. Sie bleiben jetzt auf allen Geräten weg.','{n} entries deleted. They now stay deleted on all devices.','{Obrisan|Obrisana|Obrisano} {n} {unos|unosa|unosa}. Sada {ostaje obrisan|ostaju obrisana|ostaje obrisano} na svim uređajima.'],['{n} neue Umsätze','{n} new transactions','{n} {nova transakcija|nove transakcije|novih transakcija}'],['{n} neue Umsätze von der Bank.','{n} new transactions from the bank.','{n} {nova transakcija|nove transakcije|novih transakcija} iz banke.'],['{n} neu','{n} new','{n} {nova|nove|novih}'],['{n} Seiten','{n} pages','{n} {stranica|stranice|stranica}'],['Buchung vom {n} über {n} löschen?','Delete the transaction of {n} for {n}?','Obrisati transakciju od {n} u iznosu {n}?'],['Der Test zeigt „Neue Rechnung eingegangen“. Das ist nur eine Probe.','The test shows “New invoice received”. It is only a trial.','Test pokazuje „Stigao je novi račun“. To je samo proba.'],['Ich habe den Code sicher gespeichert (z. B. Passwort-Manager oder ausgedruckt).','I have stored the code safely (e.g. password manager or printed).','Kod je sigurno spremljen (npr. upravitelj lozinki ili ispis).'],
 ['Deine Daten sind verschlüsselt in deinem Konto gespeichert und auf allen Geräten gleich, auf denen du angemeldet bist. Belegfotos bleiben auf dem Gerät, auf dem sie aufgenommen wurden.','Your data is stored encrypted in your account and is the same on all devices where you are signed in. Receipt photos stay on the device where they were taken.','Podaci su šifrirani u tvom računu i isti na svim uređajima s tvojom prijavom. Fotografije računa ostaju na uređaju na kojem su snimljene.'],['Nur ankreuzen, wenn du den Vertrag selbst einreichen musst (nicht beglaubigt). Dann erinnert die App dich.','Only tick if you must submit the contract yourself (not notarised). The app will remind you.','Označi samo ako ugovor predaješ ti (nije ovjeren). Aplikacija će te podsjetiti.'],['Im Vertrag wurde nichts Neues gefunden. Du kannst es mit „+ Eintragen“ selbst anlegen.','Nothing new was found in the contract. You can add it yourself with “+ Add”.','U ugovoru nije pronađeno ništa novo. Možeš ručno upisati s „+ Upiši”.'],['Versicherung','Insurance','Osiguranje'],['überfällig','overdue','dospjelo'],['Erster Stand (optional)','First reading (optional)','Prvo stanje (neobavezno)'],['Einheit (optional)','Unit (optional)','Jedinica (neobavezno)'],['Bitte zuerst den Code speichern und den Haken setzen.','Please save the code first and tick the box.','Najprije spremi kod i stavi kvačicu.']);
/* ===== Ende Wörterbuch Teil 2 ===== */
