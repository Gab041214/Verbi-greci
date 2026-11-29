/* Tabella di coniugazione della Wiktionary greca (el.wiktionary.org), usata quando en.wiktionary non ha la tabella.
   Le colonne non sono fisse (la prima riga di ogni gruppo ha una cella in più): le forme si riconoscono dal prefisso
   «θα» (futuro) che le separa, contando le celle a ritroso. */
import {htmlToRows,cleanCell,inferClass,fetchVerb,htmlText} from './wiktionary.js';
import {fromHeadword} from './headword.js';

const EL_API='https://el.wiktionary.org/w/api.php';
const PERSON=/^([αβγ])['’ʹ]\s*(ενικ|πληθ)/i;
const P6=['α ενικ','β ενικ','γ ενικ','α πληθ','β πληθ','γ πληθ'];
const persIdx=c=>{const m=String(c||'').trim().match(PERSON);return m?P6.indexOf(m[1].toLowerCase()+' '+m[2].toLowerCase().slice(0,4)):-1;};
const bare=s=>String(s||'').replace(/^\s*(θα|να)\s+/i,'');
const isFut=s=>/^\s*θα\s/i.test(s||'');

/* righe (celle di testo) -> {entry,report} oppure null se non c'è una tabella riconoscibile */
export function rowsToEntryEl(rows,title){
  const passTitle=/(ομαι|άμαι|ιέμαι|ούμαι)$/.test(title);
  let voice=passTitle?'pass':'act',sec='';
  const A={},P={};   // forme per voce: A = attiva, P = passiva
  const set=(v,k,i,val)=>{const o=v==='pass'?P:A;(o[k]=o[k]||[])[i]=val;};
  for(const r of rows){
    const head=r.join(' ');
    if(/Παθητική\s+φωνή/i.test(head))voice='pass';
    else if(/Ενεργητική\s+φωνή/i.test(head))voice='act';
    if(/Εξακολουθητικοί\s+χρόνοι/i.test(head))sec='imp';
    else if(/Συνοπτικοί\s+χρόνοι/i.test(head))sec='perf';
    else if(/Συντελεσμένοι\s+χρόνοι/i.test(head))sec='comp';
    const li=r.findIndex(c=>persIdx(c)>=0);
    if(li<0||!sec||sec==='comp')continue;
    const i=persIdx(r[li]),cells=r.slice(li+1);
    const f=cells.findIndex(isFut);
    if(f<2&&sec==='imp'||f<1)continue;
    if(sec==='imp'){
      set(voice,'pres',i,cleanCell(cells[f-2]));set(voice,'impf',i,cleanCell(cells[f-1]));
      if(i===1||i===4)set(voice,'ipres',i===1?0:1,cleanCell(cells[f+2]));
      if(i===0){const p=cleanCell(cells[f+3]);if(p)A.ptc=[p.split(' / ')[0]];}
    }else{
      set(voice,'aor',i,cleanCell(cells[f-1]));set(voice,'subj',i,cleanCell(bare(cells[f+1])));
      if(i===1||i===4)set(voice,'iaor',i===1?0:1,cleanCell(cells[f+2]));
    }
  }
  const O={},report={found:[],missing:[],el:true};
  const six=a=>a&&a.length>=6&&a.slice(0,6).every(Boolean);
  const two=a=>a&&a.length>=2&&a[0]&&a[1];
  const take=(src,pfx)=>{
    for(const k of ['pres','impf','aor','subj']){
      const key=pfx?{pres:'ppres',impf:'pimpf',aor:'paor',subj:'psubj'}[k]:k;
      if(six(src[k]))O[key]=src[k].slice(0,6);
      else if(src[k]&&src[k].some(Boolean))report.missing.push(key+' (incompleto)');
    }
    for(const k of ['ipres','iaor']){
      const key=pfx?{ipres:'pipres',iaor:'piaor'}[k]:k;
      if(two(src[k]))O[key]=src[k].slice(0,2);
    }
  };
  take(A,false);take(P,true);
  if(!O.pres&&!O.ppres)return null;
  /* lemma in -ω ma «voce attiva» con forme in -μαι: la tabella è in realtà tutta passiva (la pagina non distingue le voci).
     Nessun dato va perso: le forme diventano la voce passiva, l'attiva la calcolano le regole dal lemma */
  const misPass=!passTitle&&O.pres&&/(ομαι|άμαι|ιέμαι|ούμαι)$/.test(String(O.pres[0]||'').replace(/[\s,(/].*$/,''));
  if(misPass){
    const m={pres:'ppres',impf:'pimpf',aor:'paor',subj:'psubj',iaor:'piaor',ipres:'pipres'};
    for(const [from,to] of Object.entries(m)){if(O[from]){O[to]=O[from];delete O[from];}}
    const two=(O.ppres[1]||'').split(' / ')[0];
    const cls=/(ώ|άω)$/.test(title)?(/άσαι$/.test(two)?'B1':/είσαι$/.test(two)?'B2':'A'):'A';
    const entry={forms:[title],cls,gloss:'',O,source:'wiktionary',updated:new Date().toISOString().slice(0,10)};
    if(A.ptc)O.ptc=A.ptc;
    const found=['ppres','pimpf','paor','psubj','piaor','ptc'].filter(k=>O[k]);
    return {entry,report:{found:[...found,'passivo'],missing:report.missing,el:true,activeComputed:true}};
  }
  if(passTitle){   // verbo deponente: la tabella è tutta passiva
    for(const [from,to] of [['pres','ppres'],['impf','pimpf'],['aor','paor'],['subj','psubj'],['iaor','piaor']])if(O[from]&&!O[to]){O[to]=O[from];}
    for(const k of ['pres','impf','aor','subj','iaor','ipres'])delete O[k];
  }
  delete O.pipres;
  if(A.ptc)O.ptc=A.ptc;
  const cls=inferClass(title,O);
  const entry={forms:[title],cls,gloss:'',O,source:'wiktionary',updated:new Date().toISOString().slice(0,10)};
  const want=cls.startsWith('D')?['ppres','pimpf','paor','psubj']:['pres','impf','aor','subj'];
  want.forEach(k=>{if(O[k])report.found.push(k);else if(!report.missing.some(m=>m.startsWith(k)))report.missing.push(k);});
  if(!cls.startsWith('D')&&(O.ppres||O.paor))report.found.push('passivo');
  ['ipres','iaor','ptc'].forEach(k=>{if(O[k])report.found.push(k);});
  return {entry,report};
}

/* riga del verbo della Wiktionary greca: «αγκουσεύω, αόρ.: αγκούσεψα, παθ.φωνή: αγκουσεύομαι, π.αόρ.: αγκουσεύτηκα, μτχ.π.π.: αγκουσεμένος» */
export function elHeadword(html){
  const t=htmlText(html).replace(/\s+/g,' ');
  const W='([α-ωά-ώ]+(?:\\s*[,/]\\s*[α-ωά-ώ]+)*)';
  const g=re=>{const m=t.match(new RegExp(re.replace('W',W)));return m?m[1].split(/\s*[,/]\s*/):[];};
  const pasts=g('αόρ\\.:\\s*W'),passives=g('παθ\\.\\s*φωνή:\\s*W'),pp=g('π\\.\\s*αόρ\\.:\\s*W'),ppp=g('μτχ\\.\\s*π\\.\\s*π\\.:\\s*W');
  if(!pasts.length&&!passives.length&&!pp.length&&!ppp.length)return null;
  return {past:pasts[0]||'',pasts,passive:passives[0]||'',passives,ppast:pp[0]||'',ppp:ppp[0]||''};
}
/* pagina greca grezza (HTML) o null */
async function elPage(title,f){
  try{
    const u=EL_API+'?'+new URLSearchParams({format:'json',formatversion:'2',origin:'*',action:'parse',page:title,prop:'text',redirects:'1'});
    const r=await f(u);if(!r.ok)return null;
    const j=await r.json();if(j.error||!j.parse)return null;
    return j.parse.text;
  }catch(_){return null;}
}

/* scarica la pagina dalla Wiktionary greca: {entry,report} oppure null */
export async function fetchElEntry(title,f=fetch){
  const page=await elPage(title,f);
  if(!page)return null;
  try{
    const r=rowsToEntryEl(htmlToRows(page),title);
    /* tabella tutta passiva sotto un lemma in -ω: la voce attiva (radici dell'aoristo ecc.) viene dalle regole e dalla riga del verbo; le forme della tabella restano com'erano */
    if(r&&r.report.activeComputed){
      try{
        const base=fromHeadword({forms:[title],fromHeadword:elHeadword(page)||{},gloss:''},r.entry.cls).entry;
        base.O={...base.O,...r.entry.O};
        base.source='wiktionary';base.updated=r.entry.updated;
        r.entry=base;
      }catch(_){}
    }
    return r;
  }catch(_){return null;}
}

/* come fetchVerb, ma se en.wiktionary non ha la tabella prova quella greca; la traduzione resta quella inglese */
export async function fetchVerbFull(title,f=fetch){
  let en=null,err=null;
  try{en=await fetchVerb(title,f);}catch(e){err=e;}
  if(en&&en.report.redirect)return en;
  /* tabella inglese con lettere non greche (es. v latina al posto di ν): prima provo quella greca */
  const bad=!!(en&&en.report.repairs&&en.report.repairs.length);
  if(en&&!en.entry.fromHeadword&&!bad)return en;
  const el=await fetchElEntry(title,f);
  if(!el){
    /* nessuna tabella nemmeno sulla Wiktionary greca: ne leggo almeno la riga del verbo (aoristo, passiva, participio) e la unisco a quella inglese */
    if(en&&en.entry&&en.entry.fromHeadword){
      const page=await elPage(title,f),hw=page&&elHeadword(page);
      if(hw){const h=en.entry.fromHeadword;for(const k of Object.keys(hw)){const v=hw[k];if(Array.isArray(v)?(v.length&&!(h[k]&&h[k].length)):(v&&!h[k]))h[k]=v;}}
    }
    if(err)throw err;return en;
  }
  if(en&&en.entry){const g=en.entry.gloss_en||en.entry.gloss;if(g){el.entry.gloss=g;el.entry.gloss_en=g;}}
  return el;
}
