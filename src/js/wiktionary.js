/* Importatore da en.wiktionary.org: legge la tabella di coniugazione del greco moderno.
   Funziona su HTML (API MediaWiki) o su testo incollato (celle separate da tab). */
const API='https://en.wiktionary.org/w/api.php';
const GREEK_FORM=/^[α-ωά-ώϊϋΐΰς]+(\(ε\)|\([α-ω]\))?$/i;

/* ---- normalizzazione preventiva dei caratteri ---- */
const LAT2GR={a:'α',e:'ε',i:'ι',o:'ο',u:'υ',k:'κ',t:'τ',p:'ρ',x:'χ',v:'ν'};
let REPAIRS=[];
/* accenti scritti come caratteri separati, µ, punto e virgola greco, trattini e apostrofi diversi; poi forma Unicode standard (anche per l'oxia del greco antico) */
export function normGreek(s){
  return String(s||'')
    .replace(/([α-ωΑ-Ωά-ώ])[´΄]/g,'$1\u0301')
    .replace(/[´΄]/g,'')
    .replace(/\u00b5/g,'μ').replace(/\u037e/g,';').replace(/\u0387/g,',')
    .replace(/[\u2010\u2011\u2012\u2212]/g,'-')
    .normalize('NFC');
}
/* lettere latine in mezzo a una parola già greca: le riporto al greco solo se la corrispondenza grafica è sicura */
function repairToken(t){
  if(!/[α-ωά-ώϊϋΐΰς]/i.test(t)||!/[a-z]/i.test(t))return t;
  let ok=true;
  const r=t.replace(/[a-z]/gi,c=>{const g=LAT2GR[c.toLowerCase()];if(!g){ok=false;return c;}return g;});
  if(!ok)return t;
  REPAIRS.push(t+' → '+r);
  return r;
}
const P6=['1 sg','2 sg','3 sg','1 pl','2 pl','3 pl'];

const ENT={'&nbsp;':' ','&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&#39;':"'",'&apos;':"'"};
function decode(s){
  return s.replace(/&#x([0-9a-f]+);/gi,(_,h)=>String.fromCodePoint(parseInt(h,16)))
    .replace(/&#(\d+);/g,(_,d)=>String.fromCodePoint(+d))
    .replace(/&(nbsp|amp|lt|gt|quot|apos);|&#39;/g,m=>ENT[m]||m);
}
export function htmlText(h){
  return decode(h.replace(/<br\s*\/?>/gi,', ').replace(/<sup[\s\S]*?<\/sup>/gi,'').replace(/<style[\s\S]*?<\/style>/gi,'')
    .replace(/<[^>]+>/g,'')).replace(/\s+/g,' ').trim();
}
/* sezione "Greek" (moderno) della pagina */
export function greekSection(html){
  const m=html.match(/<h2[^>]*id="Greek"/);
  if(!m)return '';
  const start=m.index;
  const next=html.indexOf('<h2',start+10);
  return html.slice(start,next<0?html.length:next);
}
export function htmlToRows(html){
  const rows=[];
  for(const t of html.matchAll(/<table[\s\S]*?<\/table>/gi)){
    for(const tr of t[0].matchAll(/<tr[\s\S]*?<\/tr>/gi)){
      const cells=[...tr[0].matchAll(/<t[hd]\b[\s\S]*?<\/t[hd]>/gi)].map(c=>htmlText(c[0]));
      if(cells.length)rows.push(cells);
    }
  }
  return rows;
}
/* testo incollato: righe, celle separate da tab (o da | per tabelle markdown) */
export function textToRows(text){
  return text.split(/\r?\n/).map(l=>l.replace(/\s+$/,'')).filter(l=>l.trim()).map(l=>{
    if(l.includes('\t'))return l.split('\t').map(c=>c.trim());
    if(/^\s*\|.*\|$/.test(l))return l.trim().slice(1,-1).split('|').map(c=>c.trim());
    return [l];
  }).filter(r=>!r.every(c=>/^[-: ]*$/.test(c)));
}
/* una cella -> "forma / variante" (solo parole greche; scarta [..], (variante rara), —, "θα …") */
function splitForms(s){
  /* note di rimando tipo «(προλαμβάνω →)»: le parentesi con spazi o frecce non fanno parte della forma; «(ε)» invece sì */
  s=normGreek(s).replace(/\{[^{}]*\}/g,' ');   /* {forme dotte o arcaiche}, anche con virgole dentro */
  s=s.replace(/\s*\([^)]*[\s→➤][^)]*\)/g,'');
  s=s.replace(/➤/g,'').replace(/[—–]/g,'');
  /* «A → B»: la freccia indica la forma che prevale (B); le tengo entrambe, B per prima */
  s=s.replace(/([α-ωά-ώ]+(?:\([α-ω]\))?)\s*→\s*([α-ωά-ώ]+(?:\([α-ω]\))?)/g,'$2, $1');
  /* una sola parola tra parentesi dopo uno spazio = variante facoltativa o formale: «φανταστώ (φαντασθώ)» */
  s=s.replace(/\s\([^()\s]+\)/g,'');
  /* forme usate soprattutto nei composti: «‑θλίφτηκα, ‑θλιφτήκαμε» (trattino davanti, cella intera) */
  if(/^\s*[‑‐-][α-ωά-ώ]/.test(s))s=s.replace(/(^|[\s,;\/])[‑‐-]+(?=[α-ωά-ώ])/g,'$1');
  s=s.replace(/\s+-\s*|\s*-\s+/g,', ');   // «forma - variante colloquiale»
  const toks=s.split(/\s*[,;\/]\s*/).map(t=>t.trim()).filter(Boolean).map(repairToken)
    .filter(t=>GREEK_FORM.test(t));
  return [...new Set(toks)].join(' / ');
}
export function cleanCell(s){
  if(!s)return '';
  /* rinvio ortografico accanto alla forma: «καλοσκέφτομαι (→ καλοσκέπτομαι (kalosképtomai))» → resta la forma di partenza */
  s=s.replace(/\(\s*→[^()]*(?:\([^()]*\)[^()]*)*\)/g,'');
  s=s.replace(/\s+&\s+/g,', ');   // «οικονομάω & οικονομώ»: due forme equivalenti
  const main=splitForms(s.replace(/\[[^\]]*\]/g,''));
  if(main)return main;
  /* solo forme tra [parentesi quadre] (poco usate): meglio di una cella vuota */
  const br=[...s.matchAll(/\[([^\]]*)\]/g)].map(m=>m[1]).join(',');
  const bf=splitForms(br);
  if(bf)return bf;
  /* solo forme tra (parentesi tonde) (facoltative): se non c'è altro le tengo */
  const pr=[...s.matchAll(/\(([α-ωά-ώ]{2,})\)/g)].map(m=>m[1]).join(',');
  const prf=splitForms(pr);
  if(prf)return prf;
  /* solo forme {dotte o arcaiche} (ηγούμαι, 2ª sing. imperfetto {ηγείσο}) */
  const cu=[...s.matchAll(/\{([^}]*)\}/g)].map(m=>m[1]).join(',');
  const cf=splitForms(cu);
  if(cf)return cf;
  return cf?cf:'';
}
const PRON={'εγώ':'1 sg','εσύ':'2 sg','εμείς':'1 pl','εσείς':'2 pl'};
/* normalizza l'etichetta di riga: "1st person singular" / "1st sg." / "εγώ" -> "1 sg" */
export function normLabel(x){
  let t=(x||'').replace(/\s+/g,' ').trim().toLowerCase();
  if(PRON[t])return PRON[t];
  if(/^αυτ(ός|ή|ό)(?![α-ωά-ώ])/.test(t))return '3 sg';
  if(/^αυτ(οί|ές|ά)(?![α-ωά-ώ])/.test(t))return '3 pl';
  t=t.replace(/(\d)\s*(st|nd|rd|th|ª|º|°)/,'$1').replace(/\bperson\b/g,'').replace(/\bsingular\b|\bsing\b\.?/g,'sg').replace(/\bplural\b/g,'pl').replace(/\./g,'').replace(/\s+/g,' ').trim();
  const m=t.match(/^([123]) ?(sg|pl|s|p)$/)||t.match(/^([123]) ?(sg|pl)\b/);
  return m?m[1]+' '+(m[2]==='s'?'sg':m[2]==='p'?'pl':m[2]):t;
}
const lab=r=>normLabel(r&&r[0]);
const DEFAULT_COLS=[{voice:'act',dep:false},{voice:'act',dep:true},{voice:'pass',dep:false},{voice:'pass',dep:true}];
const colMap=h=>h.slice(1).map(c=>({voice:/passive/i.test(c)?'pass':'act',dep:/dependent/i.test(c)}));
const isHeader=r=>r.slice(1).some(c=>/voice/i.test(c));

export function inferClass(title,O){
  if(!O.pres||/μαι$/.test(title)){
    if(/ιέμαι$/.test(title))return 'DB1';
    if(/ούμαι$/.test(title))return 'DB2';
    if(/άμαι$/.test(title))return 'DA';
    return 'D';
  }
  const two=(O.pres[1]||'').split(' / ')[0];
  if(/(ώ|άω)$/.test(title)){
    if(/άς$/.test(two))return 'B1';
    if(/είς$/.test(two))return 'B2';
  }
  return 'A';
}

const blank=r=>r.every(c=>!c);
/* 6 righe di persona (1 sg … 3 pl), ignorando le righe vuote tra i due gruppi da 3 */
function personBlock(rows,i){
  const blk=[];let j=i;
  while(blk.length<6&&j<rows.length){
    if(blank(rows[j])){j++;continue;}
    if(lab(rows[j])!==P6[blk.length])return null;
    blk.push(rows[j]);j++;
  }
  return blk.length===6?{blk,end:j}:null;
}
/* colonne: l'intestazione "Active voice | Passive voice" usa colspan, quindi conta le celle dei dati */
function columnsFor(header,ncol){
  if(header&&colMap(header).length===ncol)return colMap(header);
  /* tabella con la sola «Passive voice» (deponenti come μαθεύομαι): tutte le colonne sono passive, alternando indipendente e dipendente */
  if(header){const h=header.join(' ');if(/passive/i.test(h)&&!/active/i.test(h))return Array.from({length:Math.min(ncol,4)},(_,k)=>({voice:'pass',dep:k%2===1}));}
  return DEFAULT_COLS.slice(0,Math.min(ncol,4));
}

export function rowsToEntry(rows,title){
  const O={};const report={found:[],missing:[]};REPAIRS=[];
  let header=null,bi=0,imp=0,defective=false,impersonal=false;
  for(let i=0;i<rows.length;i++){
    const r=rows[i];
    if(isHeader(r)){header=r;continue;}
    if(lab(r)==='1 sg'){
      const pb=personBlock(rows,i);
      if(pb){
        i=pb.end-1;
        const blk=pb.blk;
        const isFut=k=>blk.some(x=>/^θα\s/.test((x[k+1]||'').trim()));
        const ncol0=Math.max(...blk.map(x=>x.length-1));
        const futCols=[...Array(ncol0).keys()].filter(isFut);
        if(futCols.length===ncol0)continue;
        /* verbo difettivo solo passivo (ωρύομαι): colonne Presente | Imperfetto | Futuro, senza aspetto perfettivo */
        const hdr=header?header.join(' '):'';
        const passOnly=/passive/i.test(hdr)&&!/active/i.test(hdr)&&colMap(header).length<ncol0;
        const actOnly=/active/i.test(hdr)&&!/passive/i.test(hdr)&&colMap(header).length<ncol0;
        const noPerf=!rows.some(x=>/(?<![a-zα-ω])perfective/i.test(x.join(' ')));
        if(futCols.length&&(passOnly||actOnly)&&noPerf&&bi===0){
          const cols=[...Array(ncol0).keys()].filter(k=>!futCols.includes(k));
          (passOnly?['ppres','pimpf']:['pres','impf']).forEach((key,n)=>{
            const arr=blk.map(x=>cleanCell(x[cols[n]+1]));
            if(arr.filter(Boolean).length>=6)O[key]=arr;else if(cols[n]!==undefined)report.missing.push(key+' (incompleto)');
          });
          defective=true;bi++;continue;
        }
        if(futCols.length)continue;
        const ncol=ncol0;
        /* tabella a una sola colonna senza intestazione di voce, di un verbo in -μαι (άγχομαι: «Present tense only»): è passiva */
        const cols0=(ncol===1&&!header&&/μαι$/.test(title))?[{voice:'pass',dep:false}]:columnsFor(header,ncol);
        cols0.forEach((c,k)=>{
          const arr=blk.map(x=>cleanCell(x[k+1]));
          const filled=arr.filter(Boolean).length;
          let key;
          if(bi===0)key=c.voice==='act'?(c.dep?'subj':'pres'):(c.dep?'psubj':'ppres');
          else if(bi===1)key=c.voice==='act'?(c.dep?'aor':'impf'):(c.dep?'paor':'pimpf');
          else return;
          /* nella tabella di Wiktionary il «—» dice che quella forma non esiste: la cella resta «—», non la calcolo (κατάσχω, διέπω, ηγούμαι, άγχομαι, πρωτοκολλώ) */
          const raw=x=>(blk[x][k+1]||'').trim(),isDash=x=>/^[—–-]$/.test(raw(x));
          if(filled===0){
            if(key!=='pres'&&key!=='ppres'&&arr.every((x,i)=>isDash(i)||!raw(i))&&arr.filter((x,i)=>isDash(i)).length>=5)O[key]=arr.map(()=>'—');
            return;
          }
          /* forme impersonali: solo 3ª singolare e 3ª plurale (νοιάζει, νοιάζουν) → le altre celle restano «—» */
          if(filled<6&&arr.every((x,i)=>!x||i===2||i===5)){O[key]=arr.map(x=>x||'—');if(c.voice==='act')impersonal=true;return;}
          if(filled<6&&arr.every((x,i)=>x||isDash(i))){O[key]=arr.map(x=>x||'—');return;}
          if(filled<6){report.missing.push(key+' (incompleto)');return;}
          O[key]=arr;
        });
        bi++;continue;
      }
    }
    if(lab(r)==='2 sg'){
      let j=i+1;while(j<rows.length&&blank(rows[j]))j++;
      if(rows[j]&&lab(rows[j])==='2 pl'){
        const a=r,b=rows[j];i=j;
        if(imp===0){
          const ncol=Math.max(a.length,b.length)-1;
          columnsFor(header,ncol).forEach((c,k)=>{
            const x=[cleanCell(a[k+1]),cleanCell(b[k+1])];
            /* una persona con il trattino nella tabella (εγκαθιστώ: manca la 2ª sing. dell'imperfettivo): resta «—», non la calcolo */
            const dash=v=>/^[—–-]$/.test((v||'').trim());
            if(!x[0]&&x[1]&&dash(a[k+1]))x[0]='—';
            else if(!x[1]&&x[0]&&dash(b[k+1]))x[1]='—';
            if(!x[0]||!x[1])return;
            const key=c.voice==='act'?(c.dep?'iaor':'ipres'):(c.dep?'piaor':'pipres');
            O[key]=x;
          });
        }
        imp++;continue;
      }
    }
    /* tabelle difettive: i nomi dei participi sono nelle celle di una riga, le forme nella riga seguente */
    if(r.slice(1).some(c=>/present participle|perfect participle/i.test(c))&&rows[i+1]){
      r.forEach((c,k)=>{
        if(k===0)return;
        const f=cleanCell(rows[i+1][k]);
        if(!f)return;
        if(/present participle/i.test(c)&&!O.ptc)O.ptc=[f.split(' / ')[0]];
        if(/perfect participle/i.test(c)&&!O.__m)O.__m=f.split(' / ')[0];
      });
    }
    const l=lab(r);
    if(/gerund|active participle|present participle/.test(l)){
      const v=r.slice(1).map(cleanCell).find(Boolean);if(v&&!O.ptc)O.ptc=[v.split(' / ')[0]];
    }
    if(/(passive|perfect|past) participle/.test(l)){
      const v=r.slice(1).map(cleanCell).find(Boolean);if(v&&!O.__m)O.__m=v.split(' / ')[0];
    }
  }
  const m=O.__m;delete O.__m;
  delete O.pipres;
  const cls=inferClass(title,O);
  const entry={forms:[title],cls,gloss:'',O,source:'wiktionary',updated:new Date().toISOString().slice(0,10)};
  if(m)entry.m=m;
  /* forma alternativa che rimanda a questo verbo, scritta accanto alla 1ª persona: «συλλογίζομαι (συλλογιέμαι →)» → anche συλλογιέμαι porta qui */
  {
    const alts=[];
    rows.forEach(r=>{if(lab(r)==='1 sg')r.slice(1).forEach(c=>{const mm=String(c).match(/\(\s*([α-ωά-ώ]{3,})\s*→\s*\)/);if(mm&&mm[1]!==title&&!alts.includes(mm[1]))alts.push(mm[1]);});});
    alts.slice(0,3).forEach(a=>entry.forms.push(a));
  }
  if(impersonal)entry.im='act';
  /* verbo solo imperfettivo (μαστίζω: «Imperfective aspect only»): la tabella ha solo presente e imperfetto, senza colonne dipendente/aoristo */
  const imperfOnly=!defective&&!rows.some(x=>x.some(c=>c.length<80&&/dependent|simple past|(?<![a-zα-ω])perfective/i.test(c)))&&!!(O.pres||O.ppres)&&!!(O.impf||O.pimpf);
  /* verbo con il solo presente (αλγώ, άρχω, άγχομαι: «Present tense only»): niente imperfetto, aoristo e tempi composti */
  const presOnly=!defective&&!imperfOnly&&!!(O.pres||O.ppres)&&!(O.impf||O.pimpf||O.aor||O.paor||O.subj||O.psubj);
  if(defective||imperfOnly){entry.no='aor,saor,fut2,perf,plup,fperf,sperf,iaor';}
  if(presOnly)entry.no='impf,aor,saor,fut2,perf,plup,fperf,sperf,iaor,inf,part'+(O.ipres?'':',ipres')+(O.ptc?'':',ptc');
  /* deponente senza congiuntivo dipendente (αναφύομαι: colonna «Dependent» tutta «—»): niente futuro semplice né tempi composti */
  if(cls.startsWith('D')&&O.psubj&&O.psubj.every(x=>x==='—'))entry.no='saor,fut2,perf,plup,fperf,sperf';
  const want=presOnly?[O.pres?'pres':'ppres']:imperfOnly?[...(O.pres||O.impf?['pres','impf']:[]),...(O.ppres||O.pimpf?['ppres','pimpf']:[])]:defective?(O.ppres?['ppres','pimpf']:['pres','impf']):cls.startsWith('D')?['ppres','pimpf','paor','psubj']:['pres','impf','aor','subj'];
  want.forEach(k=>{if(O[k])report.found.push(k);else report.missing.push(k);});
  if(!cls.startsWith('D')&&(O.ppres||O.paor))report.found.push('passivo');
  ['ipres','iaor','ptc'].forEach(k=>{if(O[k])report.found.push(k);});
  if(REPAIRS.length){
    /* una correzione è «confermata» se la stessa parola greca compare anche in un'altra forma della tabella: allora non serve ricontrollarla */
    const toks=[];
    const walk=v=>{if(Array.isArray(v))v.forEach(walk);else if(typeof v==='string')toks.push(...v.normalize('NFC').split(/[\s,;\/()\[\]{}…‑-]+/));else if(v&&typeof v==='object')Object.values(v).forEach(walk);};
    walk(entry.O);
    const uniq=[...new Set(REPAIRS)],bad=[];
    uniq.forEach(r=>{const w=r.split('→').pop().trim().normalize('NFC');if(toks.filter(x=>x===w).length<2)bad.push(r);});
    report.repairsAll=uniq;
    if(bad.length)report.repairs=bad;
  }
  return {entry,report};
}

/* prima definizione inglese */
export function firstGloss(sectionHtml){
  const ol=sectionHtml.match(/<ol[\s\S]*?<\/ol>/i);
  if(!ol)return '';
  const flat=ol[0].replace(/<(ul|dl)[\s\S]*?<\/\1>/gi,'');
  const m=flat.match(/<li[^>]*>([\s\S]*?)<\/li>/i);
  if(!m)return '';
  const t=htmlText(m[1]);
  return t.length>140?t.slice(0,137)+'…':t;
}
/* testo diagnostico da inviare allo sviluppatore quando la tabella non viene riconosciuta */
export function diagnose(html,title,isText){
  const out=['verbo: '+title];
  if(isText){const rows=textToRows(html);out.push('righe: '+rows.length);rows.slice(0,70).forEach(r=>out.push(r.join(' | ').slice(0,200)));return out.join('\n');}
  const sec=greekSection(html);
  out.push('lunghezza pagina: '+html.length+' · sezione Greek: '+(sec?sec.length:'NON TROVATA'));
  out.push('titoli h2: '+[...html.matchAll(/<h2[^>]*id="([^"]*)"/g)].map(m=>m[1]).join(', '));
  const base=sec||html;
  out.push('sottotitoli: '+[...base.matchAll(/<h[3-6][^>]*id="([^"]*)"/g)].map(m=>m[1]).join(', '));
  const hints=['NavFrame','mw-collapsible','inflection','conjug','Conjugation','<div class="[^"]*table','<dl','<ul'].map(k=>k+'='+(base.match(new RegExp(k,'gi'))||[]).length);
  out.push('indizi: '+hints.join(' · '));
  const ci=base.search(/id="Conjugation/i);
  if(ci>=0)out.push('dopo «Conjugation» (testo): '+htmlText(base.slice(ci,ci+3000)).replace(/\s+/g,' ').slice(0,400));
  const tabs=[...base.matchAll(/<table[^>]*>/gi)].map(m=>(m[0].match(/class="([^"]*)"/)||[,''])[1]);
  out.push('tabelle ('+tabs.length+'): '+tabs.join(' ; '));
  const rows=htmlToRows(base);
  out.push('righe: '+rows.length);
  rows.slice(0,70).forEach(r=>out.push(r.join(' | ').slice(0,200)));
  return out.join('\n');
}
export function parseGreekVerbHtml(html,title){
  try{return parseGreekVerbHtml0(html,title);}
  catch(e){e.diag=diagnose(html,title);throw e;}
}
/* riga del lemma: "(simple past προσανατόλισα, passive …, ppp προσανατολισμένος)" */
export function headwordInfo(sec){
  const i=sec.indexOf('headword-line');
  if(i<0)return null;
  const t=htmlText(sec.slice(i,i+1500));
  const g=re=>{const m=t.match(re);return m?m[1]:'';};
  const pastAll=g(/(?:simple past|past)\s+([α-ωά-ώ]+(?:\s*\/\s*[α-ωά-ώ]+)*)/),ppp=g(/ppp\s+([α-ωά-ώ]+)/),passiveAll=g(/passive\s+([α-ωά-ώ]+(?:\s*\/\s*[α-ωά-ώ]+)*)/);
  const passives=passiveAll?passiveAll.split(/\s*\/\s*/):[],passive=passives[0]||'';
  const pasts=pastAll?pastAll.split(/\s*\/\s*/):[],past=pasts[0]||'';
  const ppastAll=g(/p[-‑‐]past\s+([α-ωά-ώ]+(?:\s*\/\s*[α-ωά-ώ]+)*)/),ppast=ppastAll?ppastAll.split(/\s*\/\s*/)[0]:'';
  return past||ppp||ppast?{past,pasts,ppp,passive,passives,ppast}:null;
}
function parseGreekVerbHtml0(html,title){
  const sec=greekSection(html);
  if(!sec)throw new Error('Nessuna sezione «Greek» nella pagina di '+title);
  /* senza tabella di coniugazione: nessuna <table>, oppure solo tabelle di avviso («lacks references») e la frase «needs an inflection-table template» */
  const noInfl=!/<table[^>]*inflection-table/i.test(sec)&&/needs an inflection-table template/i.test(htmlText(sec));
  if(!/<table/i.test(sec)||noInfl){
    let h=headwordInfo(sec);
    /* Wiktionary segnala esplicitamente che manca la tabella: il verbo esiste, la coniugazione no */
    if(!h&&/needs an inflection-table template/i.test(htmlText(sec)))h={};
    /* nessuna tabella né sezione Conjugation, ma c'è la riga del verbo */
    if(!h&&sec.includes('headword-line')&&!/id="Conjugation"/.test(sec))h={};
    if(h){
      const entry={forms:[title],cls:null,gloss:'',O:{},source:'wiktionary',updated:new Date().toISOString().slice(0,10),fromHeadword:h};
      const g=firstGloss(sec);if(g){entry.gloss_en=g;entry.gloss=g;}
      return {entry,report:{found:[],missing:['tabella assente su Wiktionary'],noTable:true}};
    }
  }
  /* senza tabella, ma la riga Conjugation elenca le sole 3e persone (εξυπακούομαι: «Found only in passive 3rd persons of present and imperfect») */
  if(!/<table[^>]*inflection-table/i.test(sec)){
    const tx=htmlText(sec).replace(/\s+/g,' ');
    const m=tx.match(/Found only in (passive|active) 3rd persons[^:]*:[\s,]*Present:\s*singular\s+([α-ωά-ώ]+)[^-]*?-\s*plural:\s*([α-ωά-ώ]+)[^]*?Imperfect:\s*singular\s+([α-ωά-ώ]+)[^-]*?-\s*plural:\s*([α-ωά-ώ]+)/i);
    if(m){
      const pass=m[1].toLowerCase()==='passive';
      const O=pass?{ppres:['—','—',m[2],'—','—',m[3]],pimpf:['—','—',m[4],'—','—',m[5]]}:{pres:['—','—',m[2],'—','—',m[3]],impf:['—','—',m[4],'—','—',m[5]]};
      const cls=inferClass(title,O);
      const entry={forms:[title],cls,gloss:'',O,source:'wiktionary',updated:new Date().toISOString().slice(0,10),no:'aor,saor,fut2,perf,plup,fperf,sperf,iaor'};
      if(!pass)entry.im='act';
      const g=firstGloss(sec);if(g){entry.gloss_en=g;entry.gloss=g;}
      return {entry,report:{found:pass?['ppres','pimpf']:['pres','impf'],missing:[],fromText:true}};
    }
  }
  /* solo 3e persone del presente, senza imperfetto (απαρέσκω: «Found only in the 3rd persons of present tense: singular X, plural Y») */
  if(!/<table[^>]*inflection-table/i.test(sec)){
    const tx=htmlText(sec).replace(/\s+/g,' ');
    const m=tx.match(/Found only in (?:the )?(passive |active )?3rd persons of (?:the )?present(?: tense)?[\s:,]*singular:?\s+([α-ωά-ώ]+)[^]*?plural:?\s+([α-ωά-ώ]+)/i);
    if(m&&!/Imperfect:/i.test(tx.slice(m.index,m.index+400))){
      const pass=(m[1]||'').trim().toLowerCase()==='passive'||/μαι$/.test(title);
      const arr=['—','—',m[2],'—','—',m[3]];
      const O=pass?{ppres:arr}:{pres:arr};
      const cls=inferClass(title,O);
      const entry={forms:[title],cls,gloss:'',O,source:'wiktionary',updated:new Date().toISOString().slice(0,10),no:'impf,aor,saor,fut2,perf,plup,fperf,sperf,iaor,inf,part,ipres,ptc'};
      if(!pass)entry.im='act';
      const g=firstGloss(sec);if(g){entry.gloss_en=g;entry.gloss=g;}
      return {entry,report:{found:[pass?'ppres':'pres'],missing:[],fromText:true}};
    }
  }
  const {entry,report}=rowsToEntry(htmlToRows(sec),title);
  const g=firstGloss(sec);if(g){entry.gloss_en=g;entry.gloss=g;}
  if(!entry.O.pres&&!entry.O.ppres){
    const rm=htmlText(sec).replace(/\s+/g,' ').match(/Conjugation\s*(?:edit\s*)?see:\s*([α-ωά-ώ]+)/i);
    if(rm)throw new Error('Rimanda a '+rm[1]+': importa quel verbo (la pagina di '+title+' non ha una tabella propria)');
    throw new Error('Tabella di coniugazione non trovata per '+title+' (la pagina non ha una tabella leggibile né la riga del verbo)');
  }
  return {entry,report};
}
export function parsePastedText(text,title){
  try{return parsePasted0(text,title);}
  catch(e){e.diag=diagnose(text,title,!/<table/i.test(text));throw e;}
}
function parsePasted0(text,title){
  const rows=/<table/i.test(text)?htmlToRows(text):textToRows(text);
  const {entry,report}=rowsToEntry(rows,title);
  if(!entry.O.pres&&!entry.O.ppres)throw new Error('Nel testo incollato non trovo la tabella di coniugazione.');
  return {entry,report};
}

async function api(params,f){
  const u=API+'?'+new URLSearchParams({format:'json',formatversion:'2',origin:'*',...params});
  const r=await f(u);
  if(!r.ok)throw new Error('Wiktionary ha risposto '+r.status);
  const j=await r.json();
  if(j.error)throw new Error(j.error.info||j.error.code);
  return j;
}
/* pagina senza tabella che rimanda alla coniugazione di un altro verbo («see this verb's full conjugation at: ξεχνάω») */
export function redirectTarget(html,title){
  const sec=greekSection(html);
  if(!sec||/<table/i.test(sec))return null;
  const m=sec.match(/full conjugation at:?[\s\S]{0,80}?<a\b[^>]*>([^<]+)<\/a>/i)||sec.match(/full conjugation see the\s*<a\b[^>]*\btitle="([^"]+)"[^>]*>\s*active form/i)||sec.match(/alternative (?:form|spelling) of[\s\S]{0,120}?<a\b[^>]*>([^<]+)<\/a>/i);
  const t=m?decode(m[1]).trim():'';
  return t&&t!==title&&/^[α-ωά-ώϊϋΐΰ]+$/i.test(t)?t:null;
}
export async function fetchVerb(title,f=fetch,depth=0){
  const j=await api({action:'parse',page:title,prop:'text',redirects:'1'},f);
  const html=j.parse.text;
  const to=depth<2?redirectTarget(html,title):null;
  if(to){const r=await fetchVerb(to,f,depth+1);r.report={...r.report,redirect:{from:title,to}};return r;}
  return parseGreekVerbHtml(html,title);
}
/* rimandi «forma di …» nella sezione Greek: verbi a cui appartiene una forma flessa */
export function formOfLemmas(sec,title){
  const out=[];
  const add=(t,desc)=>{
    t=decode(t).trim();
    if(!t||t===title||!/^[α-ωά-ώϊϋΐΰ]+$/i.test(t))return;
    if(!out.some(x=>x.title===t))out.push({title:t,desc});
  };
  const GRAM=/(person|singular|plural|participle|imperative|infinitive|gerund|simple past|imperfect|aorist|subjunctive|indicative|inflection|form)\b/i;
  for(const li of sec.matchAll(/<li[\s\S]*?<\/li>/gi)){
    const text=htmlText(li[0]);
    const formOf=/form-of/.test(li[0])||(GRAM.test(text)&&/\bof\s+[α-ωά-ώ]/i.test(text));
    if(!formOf)continue;
    const desc=text.slice(0,140);
    const before=out.length;
    for(const a of li[0].matchAll(/<a\b[^>]*\btitle="([^"]+)"/gi))add(a[1],desc);
    if(out.length===before){                      // nessun collegamento utile: leggo «… of τιμωρώ (timoró)»
      const m=text.match(/\bof\s+([α-ωά-ώϊϋΐΰ]+)/i);
      if(m)add(m[1],desc);
    }
  }
  return out;
}
/* cerca una forma qualsiasi: restituisce {kind:'lemma',entry,report} oppure {kind:'forms',lemmas:[{title,desc}]} */
export async function lookupForm(title,f=fetch){
  const j=await api({action:'parse',page:title,prop:'text',redirects:'1'},f);
  const html=j.parse.text;
  const to=redirectTarget(html,title);
  if(to){const r=await fetchVerb(to,f,1);r.report={...r.report,redirect:{from:title,to}};return {kind:'lemma',...r};}
  let res=null;
  try{res=parseGreekVerbHtml(html,title);}catch(_){res=null;}
  if(res&&res.entry&&res.entry.O&&res.entry.O.pres&&!res.report.noTable)return {kind:'lemma',...res};
  const lemmas=formOfLemmas(greekSection(html),title);
  if(lemmas.length)return {kind:'forms',lemmas};
  if(res)return {kind:'lemma',...res};
  const e=new Error('Nessuna voce greca di verbo per «'+title+'»');
  e.diag=diagnose(html,title);
  throw e;
}
/* elenco dei verbi greci (Category:Greek verbs), a pagine */
export async function listVerbs(cont,f=fetch,limit=200){
  const p={action:'query',list:'categorymembers',cmtitle:'Category:Greek_verbs',cmtype:'page',cmlimit:String(limit)};
  if(cont)p.cmcontinue=cont;
  const j=await api(p,f);
  const titles=j.query.categorymembers.map(x=>x.title).filter(t=>/^[α-ωά-ώϊϋΐΰς]+$/i.test(t)&&/(ω|ώ|ομαι|άμαι|ιέμαι|ούμαι)$/.test(t));
  return {titles,next:j.continue&&j.continue.cmcontinue||null};
}

/* testo diagnostico di un verbo (anche se letto bene o senza tabella): da inviare allo sviluppatore */
export async function fetchDiag(title,f=fetch){
  const j=await api({action:'parse',page:title,prop:'text',redirects:'1'},f);
  return diagnose(j.parse.text,title);
}
