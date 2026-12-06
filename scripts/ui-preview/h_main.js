const H = require('./h_run.js');
const { Component, checkTemplate, collectFns, missing } = H;
let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails++; console.log('FAIL', msg); } };
const mk = () => new Component({});
const texts = (c) => JSON.stringify(c.state.turns.map(t=>t.texts||[]).flat());

const comp0 = mk();
const keys = comp0.scenarioList.map(s => s.key);
for (const where of ['daily','feature','project']) {
  for (const k of keys) {
    const c = mk(); c.setState(c.seed(k, where));
    checkTemplate(c, k+'/'+where);
    for (let i=0;i<4;i++){ const v = c.renderVals(); if (!v.jbCanJump) break; v.onJump(); checkTemplate(c, k+'/'+where+'/jump'+i); }
  }
}
console.log('scenario/jump template sweep missing:', missing.size, [...missing].slice(0,10));

function clickAll(c, label, depth){
  const fns = collectFns(c.renderVals());
  return fns;
}
for (const where of ['daily','feature','project']) for (const k of keys) {
  const c = mk(); c.setState(c.seed(k, where));
  let n = 0;
  const seen = new Set();
  for (let round=0; round<30; round++){
    const fns = collectFns(c.renderVals()).filter(f=>!/ctxYes|pick$/.test(f.path) || true);
    const f = fns.find(x => !seen.has(x.path+x.label) && !/v\.scenarios|v\.runIn/.test(x.path));
    if (!f) { const v=c.renderVals(); if (v.jbCanJump){ v.onJump(); continue;} break; }
    seen.add(f.path+f.label);
    try { f.fn({ target: { value: 'x', closest(){return null;} }, preventDefault(){} }); n++; } catch(e){ fails++; console.log('THROW', k, where, f.path, f.label, e.message); }
    checkTemplate(c, 'click '+k+'/'+where+' '+f.path);
  }
  console.log('clicked', k, where, n);
}
console.log('after clicks missing:', missing.size, [...missing].slice(0,10));
console.log('fails', fails);
