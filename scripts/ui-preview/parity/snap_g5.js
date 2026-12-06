const fs = require('fs');
const nav = require('../lens/h_nav.js');
const out = process.argv[2];
const boards = (process.argv[3] || 'Plan,PlanFresh,PlanResume,MissionChat').split(',');
const { all, text } = nav;
const FROMS = ['', '?from=SchedulePage.dc.html', '?from=DailyDay.dc.html', '?from=MissionChat.dc.html', '?from=Plan.dc.html', '?from=PlanFresh.dc.html', '?from=PlanResume.dc.html', '?from=Invite.dc.html', '?from=Bad'];
const LAYOUT_WRAPPERS = new Set(['flex:1 1 280px;max-width:330px;display:flex']);
const flatten = (kids) => kids.flatMap((k) => (k.attrs && ('data-sc-host' in k.attrs || (k.tag === 'div' && LAYOUT_WRAPPERS.has(k.attrs.style) && k.kids.length === 1 && k.kids[0].attrs && 'data-sc-host' in k.kids[0].attrs)) ? flatten(k.kids) : [k]));
const lines = [];
const walk = (n, depth) => {
  if (n.text !== undefined) { const t = n.text.replace(/\s+/g, ' ').trim(); if (t) lines.push('  '.repeat(depth) + '"' + t + '"'); return; }
  const attrs = Object.keys(n.attrs).filter((k) => k !== 'style' && k !== 'data-sc-host').sort().map((k) => k + '=' + n.attrs[k]).join(' ');
  const on = Object.keys(n.on).sort().map((k) => 'on' + k).join(',');
  lines.push('  '.repeat(depth) + '<' + n.tag + (attrs ? ' ' + attrs : '') + (on ? ' [' + on + ']' : '') + '>');
  flatten(n.kids).forEach((k) => walk(k, depth + 1));
};
const snap = (c, label) => { lines.push('=== ' + label); flatten(nav.dom(c).kids).forEach((k) => walk(k, 0)); };
const buttons = (c) => all(nav.dom(c), (n) => n.tag === 'button' && (n.on.Click || n.attrs.type === 'submit')).map((x) => x.node);
const inputs = (c) => all(nav.dom(c), (n) => n.tag === 'input' && n.on.Change).map((x) => x.node);
const ev = { preventDefault() {}, stopPropagation() {}, target: { value: 'x' }, key: '' };
const press = (b) => { if (b.on.Click) b.on.Click(ev); };
const openAll = (c) => { for (let g = 0; g < 40; g++) { const b = buttons(c).find((x) => x.attrs['aria-expanded'] === 'false' && !/-reason$|resource-menu$|resources-menu$/.test(x.attrs['aria-controls'] || '')); if (!b) return; press(b); } };
const mount = (f, q) => nav.mount(f + '.dc.html', q || '');
const setups = [];
const add = (name, f, fn) => setups.push([name, () => { const c = mount(f); if (fn) fn(c); return c; }]);
const call = (c, k, ...a) => c.renderVals()[k](...a);
const str = (c) => (v) => v;
if (boards.includes('Plan')) {
  add('Plan plain', 'Plan');
  add('Plan preview', 'Plan', (c) => c.setState({ stage: 'preview' }));
  add('Plan applied', 'Plan', (c) => c.setState({ stage: 'applied' }));
  add('Plan reason', 'Plan', (c) => c.setState({ stage: 'preview', reasonEdit: true, reason: 'Because' }));
  add('Plan sel 3', 'Plan', (c) => c.setState({ sel: 3 }));
}
if (boards.includes('PlanFresh')) {
  add('PlanFresh plain', 'PlanFresh');
  add('PlanFresh start', 'PlanFresh', (c) => c.decideStart());
  add('PlanFresh both', 'PlanFresh', (c) => { c.decideStart(); c.decideRepos('both'); });
  add('PlanFresh web', 'PlanFresh', (c) => { c.decideStart(); c.decideRepos('web'); });
  add('PlanFresh none', 'PlanFresh', (c) => { c.decideStart(); c.decideRepos('none'); });
  add('PlanFresh jobs', 'PlanFresh', (c) => { c.decideStart(); c.decideRepos('both'); c.answerJobs('jobs'); });
  add('PlanFresh bind', 'PlanFresh', (c) => { c.decideStart(); c.decideRepos('both'); c.answerJobs('jobs'); c.decideBinding(true); });
  add('PlanFresh bind no', 'PlanFresh', (c) => { c.decideStart(); c.decideRepos('both'); c.answerJobs('jobs'); c.decideBinding(false); });
  add('PlanFresh api', 'PlanFresh', (c) => { c.decideStart(); c.decideRepos('both'); c.answerJobs('api'); });
  add('PlanFresh attach', 'PlanFresh', (c) => { c.decideStart(); c.decideRepos('both'); c.answerJobs('api'); ['legal', 'map', 'slack'].forEach((k) => c.attach(k)); });
  add('PlanFresh preview', 'PlanFresh', (c) => { c.decideStart(); c.decideRepos('both'); c.answerJobs('api'); c.attach('legal'); c.preview(); });
  add('PlanFresh applied', 'PlanFresh', (c) => { c.decideStart(); c.decideRepos('both'); c.answerJobs('api'); c.preview(); const e = c.state.events.find((x) => x.id === 'preview'); c.applyDraft(e); c.sendDaily(); });
  add('PlanFresh reason', 'PlanFresh', (c) => { c.decideStart(); c.preview(); c.setState({ reasonEdit: true, reason: 'Because' }); });
  add('PlanFresh menu', 'PlanFresh', (c) => c.setState({ menu: true }));
}
if (boards.includes('PlanResume')) {
  add('PlanResume plain', 'PlanResume');
  add('PlanResume earlier', 'PlanResume', (c) => c.setState({ earlier: true }));
  ['apply', 'keep'].forEach((a) => ['apply', 'keep'].forEach((b) => ['apply', 'keep'].forEach((d) => {
    add('PlanResume ' + a + b + d, 'PlanResume', (c) => { c.decide('legal', a); c.decide('queue', b); c.decide('release', d); });
    add('PlanResume ' + a + b + d + ' preview', 'PlanResume', (c) => { c.decide('legal', a); c.decide('queue', b); c.decide('release', d); c.setState({ previewed: true }); });
    add('PlanResume ' + a + b + d + ' applied', 'PlanResume', (c) => { c.decide('legal', a); c.decide('queue', b); c.decide('release', d); c.setState({ previewed: true, reasonEdit: true, reason: 'Because', sent: true }); c.applyDraft(); });
  })));
  add('PlanResume one', 'PlanResume', (c) => c.decide('legal', 'apply'));
}
if (boards.includes('MissionChat')) {
  const act = (c, i, k) => { c.renderVals().cards[i].acts[k].fn(); };
  add('MissionChat plain', 'MissionChat');
  add('MissionChat plan open', 'MissionChat', (c) => c.setState({ plan: true }));
  add('MissionChat b1 unblock', 'MissionChat', (c) => act(c, 0, 0));
  add('MissionChat b1 override', 'MissionChat', (c) => act(c, 0, 1));
  add('MissionChat b1 override done', 'MissionChat', (c) => { act(c, 0, 1); c.renderVals().cards[0].doConfirm(); });
  add('MissionChat b1 discard', 'MissionChat', (c) => act(c, 0, 2));
  add('MissionChat b1 discard done', 'MissionChat', (c) => { act(c, 0, 2); c.renderVals().cards[0].doConfirm(); });
  add('MissionChat m42 wait', 'MissionChat', (c) => act(c, 1, 0));
  add('MissionChat m42 merged', 'MissionChat', (c) => { act(c, 1, 0); c.renderVals().cards[1].simulate(); });
  add('MissionChat lu 0', 'MissionChat', (c) => act(c, 2, 0));
  add('MissionChat lu 1', 'MissionChat', (c) => act(c, 2, 1));
  add('MissionChat lu 2', 'MissionChat', (c) => act(c, 2, 2));
  add('MissionChat edit saved', 'MissionChat', (c) => c.decideEdit('saved'));
  add('MissionChat edit rejected', 'MissionChat', (c) => c.decideEdit('rejected'));
  add('MissionChat retire', 'MissionChat', (c) => c.decide8('applied'));
  add('MissionChat cancel8', 'MissionChat', (c) => c.decide8('canceled'));
  add('MissionChat outside', 'MissionChat', (c) => c.setState({ outside: true }));
  add('MissionChat reason', 'MissionChat', (c) => c.setState({ reasonEdit: true, reason8: 'Because' }));
  add('MissionChat aside b1', 'MissionChat', (c) => c.renderVals().daily[0].acts[0].fn());
  add('MissionChat aside b1 confirm', 'MissionChat', (c) => { c.renderVals().daily[0].acts[1].fn(); });
  add('MissionChat aside fu', 'MissionChat', (c) => { const v = c.renderVals(); v.daily.find((d) => d.title === 'Recovery email template').acts[0].fn(); });
  add('MissionChat picker', 'MissionChat', (c) => c.renderVals().onInput({ target: { value: '@' } }));
  add('MissionChat asked', 'MissionChat', (c) => { c.renderVals().fillTry(); c.renderVals().onSend(ev); });
  add('MissionChat approved', 'MissionChat', (c) => { c.renderVals().fillTry(); c.renderVals().onSend(ev); c.agDecide('approve'); });
  add('MissionChat arrived', 'MissionChat', (c) => { c.renderVals().fillTry(); c.renderVals().onSend(ev); c.agDecide('approve'); c.renderVals().agArrive(); });
  add('MissionChat rejected', 'MissionChat', (c) => { c.renderVals().fillTry(); c.renderVals().onSend(ev); c.agDecide('reject'); });
  add('MissionChat moved', 'MissionChat', (c) => { c.renderVals().fillTry(); c.renderVals().onSend(ev); c.agDecide('edit'); });
  add('MissionChat human call', 'MissionChat', (c) => { c.renderVals().fillTry(); c.renderVals().onSend(ev); c.agDecide('edit'); c.renderVals().onSend(ev); });
  add('MissionChat stopped', 'MissionChat', (c) => { c.renderVals().fillTry(); c.renderVals().onSend(ev); c.agDecide('approve'); c.setState({ ag: { ...c.state.ag, phase: 'stopped' } }); });
}
if (boards.includes('Team')) {
  add('Team plain', 'Team');
  add('Team join', 'Team', (c) => c.setState({ join: true }));
}
if (boards.includes('Invite')) {
  add('Invite admin', 'Invite');
  add('Invite sent', 'Invite', (c) => c.setState({ sent: true }));
  add('Invite guest', 'Invite', (c) => c.setState({ viewer: 'guest' }));
  add('Invite guest signed', 'Invite', (c) => c.setState({ viewer: 'guest', sent: true, signed: true }));
  add('Invite admin signed', 'Invite', (c) => c.setState({ sent: true, signed: true }));
}
let steps = 0;
boards.forEach((b) => FROMS.forEach((q) => { const c = mount(b, q); lines.push('=== from ' + b + ' ' + (q || 'plain')); snap(c, b + ' ' + (q || 'plain')); }));
setups.forEach(([name, make]) => {
  const base = make(); openAll(base); snap(base, name + ' open');
  inputs(base).forEach((inp, k) => { const c = make(); openAll(c); inputs(c)[k].on.Change(ev); steps++; snap(c, name + ' type ' + k); });
  const n = buttons(base).length;
  for (let i = 0; i < n; i++) {
    const c = make(); openAll(c);
    const first = buttons(c); const labels1 = new Set(first.map((b) => text(b)));
    press(first[i]); steps++;
    snap(c, name + ' click ' + i + ' ' + text(first[i]));
    const second = buttons(c).filter((b) => !labels1.has(text(b)));
    second.forEach((x, j) => {
      const c2 = make(); openAll(c2);
      press(buttons(c2)[i]);
      const cand = buttons(c2).filter((b) => !labels1.has(text(b)))[j];
      if (cand) { press(cand); steps++; snap(c2, name + ' click ' + i + '/' + j + ' ' + text(cand)); }
    });
  }
});
fs.writeFileSync(out, lines.join('\n').replace(/card-h\d+/g, 'card-hN') + '\n');
console.log('lines ' + lines.length + ' steps ' + steps);
