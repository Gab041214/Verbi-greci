import test from 'node:test';
import assert from 'node:assert/strict';
import {fromHeadword} from '../src/js/headword.js';
import {conjugate} from '../src/js/engine.js';

const pass=e=>conjugate(e).find(v=>v.id==='pass');

test('υποθέτω: passivo υποτίθεμαι dalla riga del lemma (famiglia di τίθεμαι)',()=>{
  const {entry,notes}=fromHeadword({forms:['υποθέτω'],fromHeadword:{past:'υπέθεσα',passive:'υποτίθεμαι'}});
  const p=pass(entry);
  assert.equal(p.raw.pres[0],'υποτίθεμαι');
  assert.equal(p.raw.impf[0],'υποτιθόμουν(α)');
  assert.equal(p.raw.aor[0],'υποτέθηκα');
  assert.ok(notes.some(n=>/τίθεμαι/.test(n)));
});
test('passivo regolare indicato dalla riga del lemma: nessuna modifica',()=>{
  const {entry}=fromHeadword({forms:['ζουλάω'],fromHeadword:{past:'ζούληξα',passive:'ζουλιέμαι'}},'B1');
  assert.equal(pass(entry).raw.pres[0],'ζουλιέμαι');
});
test('passivo che le regole non producono: nessuna voce passiva inventata',()=>{
  const r=fromHeadword({forms:['πλέκω'],fromHeadword:{passive:'πλέγομαι'}});
  assert.equal(pass(r.entry),undefined);
  assert.ok(r.notes.some(n=>/Correggi forme/.test(n)));
});

test('προσθέτω: passivo προστίθεμαι/προσθέτομαι, entrambe le forme',()=>{
  const {entry}=fromHeadword({forms:['προσθέτω'],fromHeadword:{past:'πρόσθεσα',passive:'προστίθεμαι',passives:['προστίθεμαι','προσθέτομαι']}});
  const p=pass(entry);
  assert.equal(p.raw.pres[0],'προστίθεμαι / προσθέτομαι');
  assert.equal(p.raw.pres[1],'προστίθεσαι / προσθέτεσαι');
  assert.equal(p.raw.aor[0],'προστέθηκα');
});

test('αβανεύω: passato «αβάνιασα» della riga del lemma incompatibile con -εύω → ignorato, resta l\'aoristo delle regole',()=>{
  const {entry,notes}=fromHeadword({forms:['αβανεύω'],fromHeadword:{past:'αβάνιασα'}});
  const v=conjugate(entry).find(x=>x.id==='act');
  assert.ok(!/ιασα/.test(v.raw.aor[0]),v.raw.aor[0]);
  assert.ok(notes.some(n=>/incompatibile/.test(n)));
  const ok=fromHeadword({forms:['χορεύω'],fromHeadword:{past:'χόρεψα'}});
  assert.ok(!ok.notes.some(n=>/incompatibile/.test(n)));
});

test('αγκουσεύω: riga del verbo della Wiktionary greca (αόρ., παθ.φωνή, π.αόρ.) → aoristo attivo e passivo letti, non calcolati',async()=>{
  const {elHeadword}=await import('../src/js/elwikt.js');
  const html='<p><b>αγκουσεύω</b>, <i>αόρ.</i>: <b>αγκούσεψα</b>, <i>παθ.φωνή</i>: <a>αγκουσεύομαι</a>, <i>π.αόρ.</i>: <b>αγκουσεύτηκα</b>, <i>μτχ.π.π.</i>: <a>αγκουσεμένος</a></p>';
  const h=elHeadword(html);
  assert.equal(h.past,'αγκούσεψα');assert.equal(h.passive,'αγκουσεύομαι');assert.equal(h.ppast,'αγκουσεύτηκα');assert.equal(h.ppp,'αγκουσεμένος');
  const {entry,notes}=fromHeadword({forms:['αγκουσεύω'],fromHeadword:h});
  const v=conjugate(entry);
  assert.equal(v.find(x=>x.id==='act').raw.aor[0],'αγκούσεψα');
  assert.equal(v.find(x=>x.id==='pass').raw.aor[0],'αγκουσεύτηκα');
  assert.ok(notes.some(n=>/passivo corretto|confermato/.test(n)));
});

import {sureClass} from '../src/js/headword.js';
test('sureClass: lemma in -άω → B1',()=>{
  assert.equal(sureClass('γρατζουνάω').cls,'B1');
});
test('sureClass: passivo in -ούμαι dello stesso verbo → B2',()=>{
  assert.equal(sureClass('πολιορκώ',['πολιορκούμαι']).cls,'B2');
  assert.equal(sureClass('ανιστορώ',['ανιστορούμαι']).cls,'B2');
});
test('sureClass: passivo in -ιέμαι, nessun passivo o passivo di un altro verbo → non certa',()=>{
  assert.equal(sureClass('αντιλογώ',['αντιλογιέμαι']),null);
  assert.equal(sureClass('μεθώ'),null);
  assert.equal(sureClass('αξιώ',['ευνοούμαι']),null);
  assert.equal(sureClass('μισώ',['μισούμαι','μισιέμαι']).cls,'B2');
});
test('sureClass: verbi in -ποιώ e verbi non in -ώ → null',()=>{
  assert.equal(sureClass('αγιοποιώ',['αγιοποιούμαι']),null);
  assert.equal(sureClass('πλέκω',['πλέκομαι']),null);
});
