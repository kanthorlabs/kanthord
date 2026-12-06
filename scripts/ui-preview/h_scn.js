const H = require('./h_run.js');
const { Component, checkTemplate, collectFns, missing } = H;
let fails = 0;
let passes = 0;
const ok = (cond, msg) => { if (!cond) { fails++; console.log('FAIL', msg); } else passes++; };
process.on('exit', () => { if (passes) console.log('[scn checks] passes=' + passes); });
const mk = (k, w) => { const c = new Component({}); c.setState(c.seed(k, w||'daily')); return c; };
const dump = (c) => { const v = c.renderVals(); return v.turns.map(t => {
  const parts = [];
  if (t.hasCmd) parts.push('> ' + t.cmd);
  if (t.hasSender) parts.push('[' + t.sender + ' · ' + t.senderRest + (t.planned?' · planned':'') + (t.hasLate?' · '+t.lateText:'') + ']');
  if (t.isDivider) parts.push('--- ' + t.dividerText);
  if (t.isBanner) parts.push('BANNER ' + t.bannerText);
  if (t.isCard) { parts.push('CARD ' + t.cardTitle); t.cardLines.forEach(l=>parts.push('   ' + l.text)); if (t.hasReason) parts.push('   Reason: ' + t.reasonText + ' ['+t.reasonToggle+']'); parts.push('   btn: ' + t.buttons.map(b=>b.label).join(' | ') + (t.hasReceipt ? '   RECEIPT ' + t.receipt : '')); }
  if (t.isGroups) { parts.push('GROUPS ' + t.groupsTitle); if (t.hasEmpty) parts.push('   EMPTY ' + t.emptyText); t.groups.forEach(g=>{ parts.push('  # ' + g.title); g.rows.forEach(r=>parts.push('     ' + r.text + '   btn: ' + r.buttons.map(b=>b.label).join(' | ') + (r.hasReceipt?'  RECEIPT '+r.receipt:''))); if (g.hasMore) parts.push('     ' + g.moreText); }); if (t.hasFoot) parts.push('   FOOT ' + t.footText + (t.hasFootButton?' ['+t.footButtonLabel+']':'')); }
  if (t.isText) parts.push('TEXT ' + t.texts.map(x=>x.text).join(' / '));
  if (t.isChoice) { parts.push('CHOICE ' + t.question.text); t.question.options.forEach(o=>parts.push('   ' + o.label + ' | ' + o.desc + ' | ' + o.mark)); }
  return parts.join('\n'); }).join('\n');
};
const header = (c) => { const v = c.renderVals(); return v.chatTitle + ' | ' + v.pillLabel + ' | ' + v.chatSub; };
const find = (c, label, nth) => { const fns = collectFns(c.renderVals()).filter(f => f.label === label || f.label.startsWith(label+':') ); return fns[nth||0]; };
const clickBtn = (c, label, nth) => { const v = c.renderVals(); const all = []; const visit=(o)=>{ if (!o||typeof o!=='object') return; if (Array.isArray(o)) return o.forEach(visit); if (o.isButton && o.label===label) all.push(o); Object.values(o).forEach(x=>{ if (x && typeof x==='object') visit(x); }); }; visit(v); const b = all[nth||0]; if (!b) throw new Error('no button ' + label); b.fn(); };
const type = (c, raw) => { c.setState({ input: raw }); c.renderVals().onSubmit({ preventDefault(){} }); };
module.exports = { mk, dump, header, clickBtn, type, ok, find };
if (require.main === module) {
const which = process.argv[2];
const show = (t, c) => { console.log('=== ' + t + '\n' + header(c) + '\n' + dump(c) + '\n'); };
if (which === 's1') {
  let c = mk('reminder'); show('s1 initial', c);
  clickBtn(c, 'Edit'); const v = c.renderVals(); console.log('input:', v.input, '| chip:', v.chipText);
  type(c, '/schedule mon 10:00 ' + c.sample); show('s1 after edit send', c);
  c = mk('reminder'); clickBtn(c, 'Cancel'); show('s1 cancel', c);
  c = mk('reminder'); type(c, '/schedule 18:00 status call with Hoa'); show('s1 second input', c);
}
if (which === 's2') {
  let c = mk('repeat'); show('s2', c);
  clickBtn(c, 'Turn off'); show('off', c); clickBtn(c, 'Turn on'); show('on', c); clickBtn(c, 'Cancel'); show('cancel', c);
  c = mk('repeat'); clickBtn(c, 'Edit'); console.log(c.renderVals().input);
}
if (which === 's3') {
  let c = mk('nodeAct'); show('s3', c);
  clickBtn(c, 'Schedule'); show('scheduled', c); clickBtn(c, 'Cancel'); show('item cancel', c);
  c = mk('nodeAct'); clickBtn(c, 'Cancel'); show('confirm cancel', c);
}
if (which === 's4') {
  let c = mk('day'); show('s4 initial', c); c.renderVals().onJump(); show('s4 jumped', c);
  for (const b of ['Done','Snooze to 14:00','Show status','Turn off']) { const cc = mk('day'); cc.renderVals().onJump(); clickBtn(cc, b); console.log('--', b); console.log(dump(cc).split('\n').slice(-12).join('\n')); }
}
if (which === 's5') { let c = mk('quiet'); c.renderVals().onJump(); show('s5', c); }
if (which === 's6') { let c = mk('list'); show('s6', c); }
if (which === 's7') { let c = mk('fails'); c.renderVals().onJump(); show('s7', c); clickBtn(c, 'Done'); show('s7 done', c); }
if (which === 's8') { let c = mk('late'); c.renderVals().onJump(); show('s8', c); clickBtn(c, 'Run now'); show('s8 runnow', c); clickBtn(c, 'Resume'); show('s8 resumed', c);
  c = mk('late'); c.renderVals().onJump(); clickBtn(c, 'Run now'); clickBtn(c, 'Cancel'); show('s8 cancel after run now', c); c = mk('late'); c.renderVals().onJump(); clickBtn(c, 'Cancel'); console.log(dump(c).split('\n').slice(-6).join('\n')); }
if (which === 's9') { let c = mk('agent'); show('s9', c); clickBtn(c, 'Delete'); show('deleted', c); }
if (!which) {
  for (const k of ['reminder', 'repeat', 'nodeAct', 'day', 'quiet', 'list', 'fails', 'late', 'agent']) {
    const c = mk(k);
    H.checkTemplate(c, k);
    ok(c.renderVals().turns.length > 0, 'seed ' + k + ' renders no turn');
    ok(missing.size === 0, 'missing after seed ' + k + ' ' + [...missing].slice(0, 3).join());
  }
  console.log('scn fails', fails);
  process.exitCode = fails ? 1 : 0;
}
}
