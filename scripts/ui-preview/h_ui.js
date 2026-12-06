const { mk, dump, clickBtn, type, ok } = require('./h_scn.js');
const rows = (c, input) => { c.setState({ input, popClosed: false }); const v = c.renderVals(); return (v.showMenu ? 'MENU:' + v.menuRows.map(m => m.cmd + ' ' + m.args + ' | ' + m.desc + (m.planned ? ' · planned' : '')).join(' // ') : '') + (v.showRows ? 'ROWS:' + v.completionRows.map(r => r.label + ' → ' + r.desc).join(' // ') : '') ; };
const c = mk('reminder');
for (const i of ['/', '/s', '/sc', '/p', '/r', '/schedule ', '/schedule mon', '/schedule mo', '/schedule m', '/schedule tomorrow', '/schedule +2', '/schedule mon 09:00', '/schedule mon 09:00 ', '/schedule mon 09:00 re', '/schedule mon 09:00 resume ', '/schedule mon 09:00 resume Cr', '/schedule mon 09:00 pause ', '/schedule mon 09:00 status Acme', '/schedule every weekday 09:00 ', '/schedule every ', '/schedule mon 09:00 hello']) console.log(JSON.stringify(i), '=>', rows(c, i));
const f = mk('reminder', 'feature');
console.log('feature menu', rows(f, '/'));
console.log('feature rows', rows(f, '/schedule 18:00 status '));
const v = c.renderVals(); c.setState({ input: '/schedule mon', popClosed: false }); const r = c.renderVals().completionRows[1]; r.pick(); console.log('pick ->', c.state.input);
c.setState({ input: '/schedule mon 09:00 resume Cr', popClosed: false }); const r2 = c.renderVals().completionRows[0]; r2.pick(); console.log('pick ->', c.state.input);
c.renderVals().onSubmit({ preventDefault() {} }); console.log(dump(c).split('\n').slice(-6).join('\n'));

// ctx
const k = mk('reminder'); const chipOf = (c) => c.renderVals().agentStrip.chips[0]; let vv = k.renderVals(); chipOf(k).onTrigger(); vv = k.renderVals(); console.log('ctx', chipOf(k).showPop, chipOf(k).popTitle, chipOf(k).hasFresh); chipOf(k).onFresh(); vv = k.renderVals(); console.log(chipOf(k).hasConfirm); chipOf(k).onYes(); vv = k.renderVals(); console.log(chipOf(k).text, chipOf(k).contextLine, chipOf(k).showPop, dump(k).split('\n').slice(-2).join(' '));
k.setState({ ctxOpen: true }); k.escape(); console.log('esc ctx', k.state.ctxOpen);
k.setState({ ctxOpen: true }); k.onOutside({ target: { closest: () => null } }); console.log('outside ctx', k.state.ctxOpen);
k.setState({ ctxOpen: true }); k.onOutside({ target: { closest: () => ({}) } }); console.log('inside ctx', k.state.ctxOpen);
// pill/needs
const n = mk('reminder'); n.renderVals().onPill(); console.log('needs', n.renderVals().needsOpen, n.renderVals().needsTitle, n.renderVals().npEmptyText);
// run in
n.renderVals().runIn[1].pick(); const nv = n.renderVals(); console.log(nv.chatTitle, '|', nv.pillLabel, '|', nv.placeholder);
