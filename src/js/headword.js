/* Verbo senza tabella su Wiktionary: forme calcolate con le regole, correggendo aoristo e participio
   con quanto scritto nella riga del lemma (past / ppp). */
import {guessEntry,conjugate,strip,finalizeEntry} from './engine.js';
/* il passato scritto nella riga del lemma deve avere una desinenza possibile per quel verbo (αβανεύω con «past αβάνιασα», copiato dal sinonimo αβανιάζω, no) */
const PAST_END=[[/ευω$/,/(ευσα|εψα)$/],[/ιζω$/,/(ισα|ιξα|ιστηκα)$/],[/αζω$/,/(ασα|αξα)$/],[/ωνω$/,/(ωσα)$/]];
const plain=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function pastCompatible(title,past){
  const t=plain(title),p=plain(past);
  const r=PAST_END.find(([te])=>te.test(plain(title)));
  if(!r)return true;
  return String(past).split(/\s*\/\s*/).every(x=>r[1].test(plain(x)));
}
/* classe B1/B2 di un verbo in -ώ/-άω senza tabella, solo se è CERTA:
   - lemma in -άω → B1 (modello αγαπάω);
   - passivo in -ούμαι dello stesso verbo (nella riga del lemma o tra le pagine note) → B2 (modello θεωρούμαι).
   Il passivo in -ιέμαι NON basta (μισώ è B2 e ha anche μισιέμαι); gli altri casi: null, la classe si chiede. */
export function sureClass(title,passives=[]){
  const t=plain(title);
  if(/αω$/.test(t))return {cls:'B1',why:'lemma in -άω (come αγαπάω)'};
  if(!/ω$/.test(t)||/ποιω$/.test(t)||!/ώ$/.test(String(title).trim().toLowerCase()))return null;
  const stem=t.slice(0,-1);
  const p=[].concat(passives||[]).find(x=>plain(x)===stem+'ουμαι');
  return p?{cls:'B2',why:'passivo '+p+' (come θεωρούμαι)'}:null;
}
export function fromHeadword(entry,cls){
  const h=entry.fromHeadword||{};
  const g=guessEntry(entry.forms[0],cls);
  if(!g)throw new Error('Non riconosco la desinenza del verbo');
  const e={...g,gloss:entry.gloss||'',gloss_en:entry.gloss_en,source:'wiktionary',updated:entry.updated,O:{...(g.O||{})}};
  delete e.guessed;
  const notes=[];
  if(h.past&&!pastCompatible(entry.forms[0],h.past)){
    notes.push('la riga del lemma dà il passato «'+h.past+'», incompatibile con la desinenza di '+entry.forms[0]+': ignorato, aoristo calcolato con le regole (controllalo)');
    h.past=null;
  }
  if(h.past&&!e.cls.startsWith('D')){
    const aor0=t=>{try{const v=conjugate(t).find(x=>x.id==='act');return v&&v.raw.aor&&v.raw.aor[0].split(' / ')[0];}catch(_){return null;}};
    if(aor0(e)===h.past)notes.push('aoristo confermato dalla riga del lemma');
    else{
      const b=strip(h.past).replace(/α$/,'');
      const ok=[b,b.slice(1),b.replace(/^ε/,'')].find(a=>a&&aor0(finalizeEntry({...e,a,O:{}}))===h.past);
      if(ok){e.a=ok;notes.push('aoristo corretto con la riga del lemma');}
      else notes.push('aoristo '+h.past+' non riproducibile con le regole: correggilo a mano');
    }
  }
  if(h.ppp)e.m=h.ppp;
  /* passato passivo scritto nella riga del lemma («p-past» / «π.αόρ.»): lo uso se le regole sanno riprodurlo, altrimenti avviso */
  const pm=h.ppast&&!e.cls.startsWith('D')&&String(h.ppast).match(/^(.+)ηκα$/);
  if(pm){
    const paor0=t=>{try{const v=conjugate(finalizeEntry({...t,O:{...(t.O||{})}})).find(x=>x.id==='pass');return v&&v.raw.aor&&v.raw.aor[0].split(' / ')[0];}catch(_){return null;}};
    if(paor0(e)===h.ppast)notes.push('aoristo passivo confermato dalla riga del lemma');
    else{
      const old=e.p;e.p=pm[1];
      if(paor0(e)===h.ppast)notes.push('aoristo passivo corretto con la riga del lemma');
      else{e.p=old;notes.push('aoristo passivo '+h.ppast+' non riproducibile con le regole: correggilo a mano');}
    }
  }
  /* voce passiva: la riga del lemma dà la forma «passive X»; se le regole non la producono, non invento una passiva sbagliata */
  const pps=(h.passives&&h.passives.length?h.passives:(h.passive?[h.passive]:[]));
  if(pps.length&&!e.cls.startsWith('D')&&e.cls!=='X'){
    const passForms=t=>{try{const v=conjugate(finalizeEntry({...t,O:{...(t.O||{})}})).find(x=>x.id==='pass');return v||null;}catch(_){return null;}};
    const rv=passForms(e),rule=rv&&rv.raw.pres?rv.raw.pres[0].split(' / '):[];
    const tith=pps.find(x=>/τίθεμαι$/.test(x));
    const okRule=pps.some(x=>rule.includes(x));
    if(tith){
      /* famiglia di τίθεμαι (υποτίθεμαι, προστίθεμαι, επιτίθεμαι…) */
      const P=tith.replace(/τίθεμαι$/,'');
      const pres=[P+'τίθεμαι',P+'τίθεσαι',P+'τίθεται',P+'τιθέμαστε',P+'τίθεστε / '+P+'τιθέσαστε',P+'τίθενται'];
      const impf=[P+'τιθόμουν(α)',P+'τιθόσουν(α)',P+'τιθόταν(ε)',P+'τιθόμασταν',P+'τιθόσασταν',P+'τίθονταν'];
      /* se Wiktionary dà anche la forma regolare (προστίθεμαι/προσθέτομαι) la aggiungo come variante */
      const mix=(a,b)=>a.map((x,i)=>b&&b[i]&&!x.split(' / ').includes(b[i].split(' / ')[0])?x+' / '+b[i].split(' / ')[0]:x);
      e.O={...e.O,
        ppres:okRule?mix(pres,rv.raw.pres):pres,
        pimpf:okRule?mix(impf,rv.raw.impf):impf,
        paor:[P+'τέθηκα',P+'τέθηκες',P+'τέθηκε',P+'τεθήκαμε',P+'τεθήκατε',P+'τέθηκαν / '+P+'τεθήκαν(ε)'],
        psubj:[P+'τεθώ',P+'τεθείς',P+'τεθεί',P+'τεθούμε',P+'τεθείτε',P+'τεθούν(ε)']};
      e.p=undefined;
      notes.push('voce passiva ricavata dalla famiglia di τίθεμαι («'+tith+'»): controllala');
    }else if(!okRule){
      e.p=undefined;
      notes.push('Wiktionary indica «'+pps.join(' / ')+'» come passivo, che le regole non producono: la voce passiva non è stata creata, aggiungila con «Correggi forme»');
    }
  }
  return {entry:finalizeEntry(e),notes};
}
