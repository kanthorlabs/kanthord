const H = require('./h_core.js');
global.setTimeout = (fn) => { try { fn(); } catch (e) {} return 0; };
global.clearTimeout = () => {};
global.location = { search: '', hash: '', href: '' };

const cover = { renders: 0, holes: 0 };
process.on('exit', () => console.log('[render walk] renders=' + cover.renders + ' holes=' + cover.holes));
function attr(a, name) { const m = (a || '').match(new RegExp('(?:^|\\s)' + name + '="([^"]*)"')); return m ? m[1] : null; }
function val(expr, scope) {
  const e = expr.trim();
  if (e === 'true') return true;
  if (e === 'false') return false;
  let v = scope;
  for (const p of e.split('.')) { if (v == null) return undefined; v = v[p]; }
  return v;
}
function fill(s, scope) { return s.replace(/\{\{([^}]*)\}\}/g, (_, e) => { cover.holes++; const v = val(e, scope); return v == null ? '' : String(v); }); }
function hole(a, name, scope) { const raw = attr(a, name); if (raw === null) return null; cover.holes++; const m = raw.match(/^\{\{([^}]*)\}\}$/); return m ? val(m[1], scope) : fill(raw, scope); }

function render(board, inst) {
  cover.renders++;
  const v = inst.renderVals();
  const tree = H.parse(board.tpl);
  const out = { lines: [], strongs: [], groups: [] };
  const walk = (n, scope, ctx) => {
    if (n.text !== undefined) { const t = fill(n.text, scope).replace(/\s+/g, ' ').trim(); if (t) { out.lines.push(t); ctx.forEach((c) => c.push(t)); } return; }
    if (n.tag === 'sc-if') { if (hole(n.attrs, 'value', scope)) n.kids.forEach((k) => walk(k, scope, ctx)); return; }
    if (n.tag === 'sc-for') { const l = hole(n.attrs, 'list', scope) || []; const as = attr(n.attrs, 'as'); l.forEach((it) => n.kids.forEach((k) => walk(k, { ...scope, [as]: it }, ctx))); return; }
    if (n.tag === 'dc-import') { const e = H.expandImport(n, scope, { report: true }); if (e) { e.tree.kids.forEach((k) => walk(k, e.scope, ctx)); return; } }
    let next = ctx;
    if (n.tag === 'section' && /^Yumi · \d\d:\d\d · /.test(hole(n.attrs, 'aria-label', scope) || '')) { const rec = []; out.groups.push(rec); next = ctx.concat([rec]); }
    if (n.tag === 'strong') { const rec = []; out.strongs.push(rec); next = ctx.concat([rec]); }
    n.kids.forEach((k) => walk(k, scope, next));
  };
  walk(tree, v, []);
  out.strongs = out.strongs.map((r) => r.join(' '));
  out.groups = out.groups.map((r) => r.join(' '));
  out.text = out.lines.join('\n');
  return out;
}

let fails = 0, passes = 0;
const check = (id, cond, msg) => { if (cond) { passes++; console.log('PASS', id); } else { fails++; console.log('FAIL', id, '-', msg); } };

const states = (file, make) => {
  const board = H.load(file);
  const outs = [];
  make(board).forEach((inst) => { try { outs.push(render(board, inst)); } catch (e) { outs.push({ lines: [], strongs: [], text: '', error: e.message }); } });
  return outs;
};
const AGENTS = ['Yumi', 'Jeremy', 'Reviewer · re@1', 'Engineer · swe@1'];
const wrongSenders = (all, allowed) => [...new Set(all.flatMap((x) => x.o.strongs.map((s) => s.trim()).filter((s) => AGENTS.includes(s) && !allowed.includes(s)).map((s) => x.file + '#' + x.i + ':' + s)))];
const footerTimeMisses = (all) => [...new Set(all.flatMap((x) => {
  let cardTime = null;
  const misses = [];
  x.o.lines.forEach((l) => {
    const m = l.match(/^· (?:\w{3} )?(\d\d:\d\d) ·/);
    if (m) cardTime = m[1];
    const f = l.match(/^From KanthorD state at (?:\w{3} )?(\d\d:\d\d)$/);
    if (f && cardTime && f[1] !== cardTime) misses.push(x.file + '#' + x.i + ': card ' + cardTime + ' footer ' + f[1]);
  });
  return misses;
}))];
const family = (id, files, positive, allowed) => {
  const all = [];
  files.forEach(([file, make]) => states(file, make).forEach((o, i) => all.push({ file, i, o })));
  const errors = all.filter((x) => x.o.error);
  const kanthord = all.filter((x) => x.o.strongs.some((s) => /^KanthorD$/.test(s.trim())) || x.o.lines.some((l) => /^KanthorD · (?:\w{3} )?\d\d:\d\d/.test(l)));
  const noModel = all.filter((x) => /No model turn|no model turn/.test(x.o.text));
  check(id + 'a', errors.length === 0 && all.length >= files.length, 'a board did not render: ' + errors.map((x) => x.file + ' ' + x.o.error).join('; '));
  check(id + 'b', kanthord.length === 0, 'a rendered sender reads KanthorD on: ' + [...new Set(kanthord.map((x) => x.file + '#' + x.i))].join(', '));
  if (allowed) {
    const wrong = wrongSenders(all, allowed);
    check(id + 'e', wrong.length === 0, 'an agent sender outside ' + allowed.join(', ') + ' on: ' + wrong.join(', '));
  }
  const misses = footerTimeMisses(all);
  check(id + 'f', misses.length === 0, 'footer time differs from card time: ' + misses.join('; '));
  check(id + 'c', noModel.length === 0, 'a "No model turn" line shows on: ' + [...new Set(noModel.map((x) => x.file + '#' + x.i))].join(', '));
  positive(all);
};
const hasSender = (all, file, sender) => all.filter((x) => x.file === file).some((x) => x.o.strongs.includes(sender));
const hasSenderAndFooter = (all, file, sender) => all.filter((x) => x.file === file).some((x) => x.o.strongs.includes(sender) && /From KanthorD state at/.test(x.o.text));

const SS = (key, where) => (b) => { const c = new b.C({}); c.setState(c.seed(key, where || 'daily')); return c; };
const slashSchedule = (where, jumpToDaily) => (b) => {
  const c0 = new b.C({});
  return c0.scenarioList.flatMap((o) => {
    const a = SS(o.key, where)(b);
    if (!jumpToDaily) return [a];
    const jumped = SS(o.key, where)(b);
    try { const v = jumped.renderVals(); if (v.jbCanJump) v.onJump(); } catch (e) {}
    return [a, jumped];
  });
};
const slashStatus = (where) => (b) => {
  const c0 = new b.C({});
  return c0.scenarioList.map((o) => { const c = new b.C({}); c.pick(o.key); if (where) c.setChat(where); return c; });
};
const slashPlan = (chat) => (b) => { const c0 = new b.C({}); return c0.scenarioList.map((o) => { const c = new b.C({}); c.pick(o.key); return c; }).filter((c) => (c.state.chat === 'feature') === (chat === 'feature')); };
const dailyAgents = (b) => { const c0 = new b.C({}); return c0.scenarioList.map((o) => { const c = new b.C({}); c.pickScenario(o.key); return c; }); };
const plain = (b) => [new b.C({})];
const sessions = (b) => { const c0 = new b.C({}); return c0.scenarioList.map((o) => { const c = new b.C({}); c.setState(c.seed(o.key)); return c; }); };

family('SD', [
  ['Main.dc.html', plain], ['DailyDay.dc.html', (b) => [new b.C({}), new b.C({})]],
  ['DailyHandoff.dc.html', (b) => { const c = new b.C({}); const d = new b.C({}); d.setState({ chip: { key: 're', label: 'Reviewer · re@1' }, draft: 'check the criterion' }); d.sendDaily({ preventDefault() {} }); return [c, d]; }], ['DailyAgents.dc.html', dailyAgents],
  ['SlashStatus.dc.html', slashStatus()], ['SlashPlan.dc.html', slashPlan('daily')], ['SlashSchedule.dc.html', slashSchedule('daily', true)]
], (all) => {
  check('SDd', hasSender(all, 'Main.dc.html', 'Yumi') && all.filter((x) => x.file === 'Main.dc.html').every((x) => x.o.groups.length === 2 && x.o.groups.every((g) => !/From KanthorD state at/.test(g))) && hasSenderAndFooter(all, 'DailyDay.dc.html', 'Yumi') && hasSenderAndFooter(all, 'DailyAgents.dc.html', 'Yumi') && hasSenderAndFooter(all, 'SlashStatus.dc.html', 'Yumi') && hasSenderAndFooter(all, 'SlashSchedule.dc.html', 'Yumi'), 'Main has no Yumi sender or shows a state footer inside a status group, or another Daily board has no Yumi sender with the state footer');
}, ['Yumi', 'Ulrich']);
family('SP', [
  ['SlashStatus.dc.html', slashStatus('feature')], ['SlashStatus.dc.html', slashStatus('project')],
  ['SlashSchedule.dc.html', slashSchedule('feature')], ['SlashSchedule.dc.html', slashSchedule('project')], ['SlashPlan.dc.html', slashPlan('feature')]
], (all) => {
  check('SPd', hasSenderAndFooter(all, 'SlashStatus.dc.html', 'Jeremy') && hasSenderAndFooter(all, 'SlashSchedule.dc.html', 'Jeremy') && hasSenderAndFooter(all, 'SlashPlan.dc.html', 'Jeremy'), 'a chat view of a Slash board has no Jeremy sender with the state footer');
}, ['Jeremy', 'Ulrich']);
family('PF', [
  ['MissionChat.dc.html', plain], ['Plan.dc.html', (b) => { const c = new b.C({}); const d = new b.C({}); d.setState({ stage: 'applied' }); return [c, d]; }], ['PlanFresh.dc.html', plain], ['PlanResume.dc.html', plain], ['Team.dc.html', plain], ['Invite.dc.html', plain]
], (all) => {
  const cards = ['MissionChat.dc.html', 'Plan.dc.html', 'Team.dc.html', 'Invite.dc.html'];
  check('PFd', cards.every((f) => all.filter((x) => x.file === f).some((x) => x.o.strongs.includes('Jeremy') && /From KanthorD state at/.test(x.o.text))), 'a project chat board has no Jeremy sender with the state footer');
}, ['Jeremy', 'Ulrich']);
family('AS', [['AgentSession.dc.html', sessions]], (all) => {
  const names = new Set(['Reviewer · re@1', 'Engineer · swe@1']);
  check('ASd', all.some((x) => x.o.strongs.some((s) => names.has(s)) && /From KanthorD state at \d\d:\d\d/.test(x.o.text)) && all.every((x) => !x.o.strongs.includes('KanthorD')), 'the session page has no called-agent sender with the state footer');
}, ['Reviewer · re@1', 'Engineer · swe@1', 'Ulrich']);
const gallery = H.load('Components.dc.html');
const galleryRender = render(gallery, new gallery.C({}));
const components = galleryRender.lines.join(' ');
check('CMa', !/(?:Reviewer · re@1|Engineer · swe@1) · (?:\w{3} )?\d\d:\d\d/.test(components) && !/KanthorD · (?:\w{3} )?\d\d:\d\d/.test(components) && !/result to Yumi/.test(components) && !/no model turn/i.test(components) && !galleryRender.strongs.some((x) => /^(?:KanthorD|Reviewer · re@1|Engineer · swe@1)$/.test(x.trim())), 'the rendered Components catalog shows a called agent as sender in a Daily sample, a KanthorD sender, "result to Yumi" or "no model turn"');
console.log('passes', passes, 'fails', fails);
process.exit(fails ? 1 : 0);
