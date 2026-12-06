const fs = require('fs');
const H = require('./h_core.js');
const dir = require('path').join(__dirname, '.') + '/kd-ui/project/';
global.setTimeout = (fn) => { try { fn(); } catch (e) {} return 0; };
global.clearTimeout = () => {};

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
  const out = { lines: [], buttons: [], sections: [], headings: [], imgs: [], ids: [], links: [] };
  const walk = (n, scope, ctx) => {
    if (n.text !== undefined) { const t = fill(n.text, scope).replace(/\s+/g, ' ').trim(); if (t) { out.lines.push(t); ctx.forEach((c) => c.text.push(t)); } return; }
    if (n.tag === 'sc-if') { if (hole(n.attrs, 'value', scope)) n.kids.forEach((k) => walk(k, scope, ctx)); return; }
    if (n.tag === 'sc-for') { const l = hole(n.attrs, 'list', scope) || []; const as = attr(n.attrs, 'as'); l.forEach((it) => n.kids.forEach((k) => walk(k, { ...scope, [as]: it }, ctx))); return; }
    if (n.tag === 'dc-import') { const e = H.expandImport(n, scope, { report: true }); if (e) { e.tree.kids.forEach((k) => walk(k, e.scope, ctx)); return; } }
    let next = ctx;
    if (n.attrs) { const id = hole(n.attrs, 'id', scope); if (id) out.ids.push(String(id)); }
    if (n.tag === 'a') { const l = { href: hole(n.attrs, 'href', scope), fn: hole(n.attrs, 'onClick', scope), text: [] }; out.links.push(l); next = ctx.concat([l]); }
    if (n.tag === 'button' || n.tag === 'section' || /^h[1-6]$/.test(n.tag) || attr(n.attrs, 'role') === 'img') {
      const rec = { tag: n.tag, label: hole(n.attrs, 'aria-label', scope), role: attr(n.attrs, 'role'), fn: hole(n.attrs, 'onClick', scope), expanded: hole(n.attrs, 'aria-expanded', scope), controls: hole(n.attrs, 'aria-controls', scope), text: [] };
      if (n.tag === 'button') { out.buttons.push(rec); ctx.filter((c) => /^h[1-6]$/.test(c.tag)).forEach((c) => c.btns.push(rec)); }
      if (/^h[1-6]$/.test(n.tag)) rec.btns = [];
      if (n.tag === 'section') out.sections.push(rec);
      if (/^h[1-6]$/.test(n.tag)) out.headings.push(rec);
      if (rec.role === 'img') out.imgs.push(rec);
      if (n.tag === 'section') rec.buttons = [];
      ctx.filter((c) => c.tag === 'section').forEach((c) => { if (n.tag === 'button') c.buttons.push(rec); });
      next = ctx.concat([rec]);
    }
    n.kids.forEach((k) => walk(k, scope, next));
  };
  walk(tree, v, []);
  out.text = out.lines.join('\n');
  out.buttons.forEach((b) => { b.text = b.text.join(' '); });
  out.links.forEach((l) => { l.text = l.text.join(' '); });
  out.sections.forEach((s) => { s.first = s.text[0] || ''; s.text = s.text.join('\n'); });
  out.headings.forEach((h) => { h.text = h.text.join(' '); });
  return out;
}

let fails = 0, passes = 0;
const check = (id, cond, msg) => { if (cond) { passes++; console.log('PASS', id); } else { fails++; console.log('FAIL', id, '-', msg); } };
const safe = (id, fn) => { try { fn(); } catch (e) { fails++; console.log('FAIL', id, '- threw', e.message); } };
const order = (text, list) => { let at = -1; for (const s of list) { const i = text.indexOf(s, at + 1); if (i < 0) return false; at = i; } return true; };
const count = (text, s) => text.split(s).length - 1;
const button = (r, label) => r.buttons.find((b) => b.text === label);
const after = (text, s) => { const i = text.lastIndexOf(s); return i < 0 ? '' : text.slice(i); };
const comp = (r, head) => r.sections.filter((s) => s.first.startsWith(head)).pop();
const openAll = (board, inst) => {
  for (let i = 0; i < 30; i++) {
    const r = render(board, inst);
    const h = r.headings.find((x) => x.tag === 'h3' && x.btns && x.btns.length === 1 && x.btns[0].expanded === 'false');
    if (!h) return r;
    h.btns[0].fn();
  }
  return render(board, inst);
};
const REMOVED = ['Why work waits', 'On hold', 'Changes since', 'Changes ·', 'Running now', 'Running ·', 'Projects ·', 'Node states', 'Today’s schedule'];

const main = H.load('Main.dc.html');
const day = H.load('DailyDay.dc.html');
const ss = H.load('SlashStatus.dc.html');
const cmp = H.load('Components.dc.html');

safe('M1', () => {
  const r = render(main, new main.C({}));
  check('M1a', !r.text.includes('summary since 22:00') && !r.text.includes('Node ends since 22:00'), 'the 07:00 summary or a stat tile is still on Main');
  check('M1b', r.lines.includes('· 08:05') && !r.lines.some((l) => l.includes('daily status')), 'no sender at 08:05, or the sender still names the kind');
  check('M1c', r.headings.some((h) => h.tag === 'h3' && h.btns.length === 0 && h.text === '16 need you (13 new) · 3 run now · 11 completed since Fri 16:52'), 'no title h3 with the counts at the top of the daily status');
  check('M1d', order(after(r.text, '· 08:05'), ['16 need you (13 new) · 3 run now · 11 completed since Fri 16:52', 'Schedule · 4', 'Needs you · 17']) && !REMOVED.some((n) => r.text.includes(n)), 'the title is not above the components, components are missing or out of order, or a removed component shows');
  check('M1e', !r.text.includes('08:05 · schedule'), 'the Today card still posts as its own card');
  const c = new main.C({});
  const today = comp(openAll(main, c), 'Schedule · 4');
  check('M1f', !!today && count(today.text, 'in Needs you') === 2 && today.buttons.filter((b) => !b.controls).length === 0, 'Schedule does not list the 2 open items as "in Needs you" lines with no act');
});
safe('M2', () => {
  const r = render(main, new main.C({}));
  const g = after(r.text, '· 09:14');
  check('M2a', g !== '' && order(g, ['Nodes · 28']) && !g.includes('From KanthorD state at') && !g.includes('Running'), 'the Yumi answer has no Nodes component read from KanthorD, shows a footer, or shows a removed component');
  const o = after(openAll(main, new main.C({})).text, '· 09:14');
  check('M2b', count(o, 'Nodes · 28') === 1 && !o.includes('Passkey sign-in API · coder-1'), 'no Nodes component, or Nodes keeps an inner running list');
});
safe('M3', () => {
  const c = new main.C({});
  const r = openAll(main, c);
  const sec = comp(r, 'Needs you · 17');
  const more = button(r, 'Show all');
  check('M3a', !!sec && !!more && sec.text.includes('and 4 more') && !sec.text.includes('Symbolicate crash reports'), 'no live Needs you · 17 component with the 10-row cap and Show all');
  if (more && more.fn) { more.fn(); const r2 = render(main, c); const s2 = comp(r2, 'Needs you · 17'); check('M3b', !!s2 && s2.text.includes('Symbolicate crash reports'), 'Show all does not show the hidden rows'); } else check('M3b', false, 'no Show all button');
});
safe('M4', () => {
  const c = new main.C({});
  const sec = () => comp(openAll(main, c), 'Needs you ·');
  const s = sec();
  const row = s && s.buttons.find((b) => b.text.includes('Issue 117'));
  if (!row || !row.fn || !s.first.startsWith('Needs you · 17')) { check('M4', false, 'no live Needs you · 17 component with the Issue 117 row'); return; }
  row.fn();
  const done = sec().buttons.find((b) => b.text === 'Done');
  if (!done || !done.fn) { check('M4', false, 'no Done act on the open row'); return; }
  done.fn();
  const s2 = sec();
  const r4 = render(main, c);
  check('M4', !!s2 && s2.first.startsWith('Needs you · 16') && !s2.first.includes('now') && s2.text.includes('Done ·') && r4.text.includes('16 need you (13 new) · 3 run now · 11 completed since Fri 16:52'), 'the title does not keep 16 after a decision, or the live count does not drop');
});
safe('S1', () => {
  const c = new ss.C({}); c.pick('all');
  const r = render(ss, c);
  const g = after(r.text, '/status');
  check('S1a', r.text.includes('13 need you · 2 run now · 32 of 63 completed'), 'no global title');
  check('S1b', order(g, ['13 need you · 2 run now', 'Schedule · 1', 'Needs you · 13']) && !REMOVED.some((n) => g.includes(n)), 'global components are missing, out of order, or a removed component shows');
});
safe('S2', () => {
  const c = new ss.C({}); c.pick('all'); c.setState({ input: '/status from=15:00' }); c.submit();
  const r = render(ss, c);
  const g = after(r.text, '/status from=15:00');
  check('S2', order(g, ['13 need you (1 new) · 2 run now · 0 completed since 15:00', 'Schedule · 1', 'Needs you · 13']) && !REMOVED.some((n) => g.includes(n)), 'from= does not keep the title with the since time, or it adds a component');
});
safe('S3', () => {
  const c = new ss.C({}); c.pick('project');
  const r = openAll(ss, c);
  check('S3a', r.headings.filter((h) => h.tag === 'h3' && h.btns.length).map((h) => h.text.split(' · ')[0]).join() === 'Needs you,Nodes' && !REMOVED.some((n) => r.text.includes(n)), 'the project group does not hold only Needs you and Nodes');
  check('S3b', count(r.text, 'Release notes 2.4.1') === 1, 'a Needs you node shows in more than one component');
});
safe('S4', () => {
  const c = new ss.C({});
  if (!c.scenarioList.some((x) => x.key === 'partial')) { check('S4', false, 'no scenario partial'); return; }
  c.pick('partial');
  const r = openAll(ss, c);
  check('S4', r.text.includes('Nodes · not read') && r.text.includes('KanthorD could not read Nodes: gateway.invocation.timeout.') && r.text.includes('Needs you · 3') && !button(r, 'Status now'), 'no partial result, or a Status now button shows');
});
safe('S5', () => {
  const c = new ss.C({}); c.pick('project');
  const before = c.state.turns.length;
  const first = JSON.stringify(c.state.turns[0]);
  check('S5a', !button(render(ss, c), 'Status now'), 'a Status now button shows');
  c.setState({ input: '/status Acme Mobile' }); c.submit();
  check('S5', c.state.turns.length === before + 1 && c.state.turns[before].cmd === '/status Acme Mobile' && JSON.stringify(c.state.turns[0]) === first, 'a typed /status does not append a new snapshot');
});
safe('S6', () => {
  const c = new ss.C({}); c.pick('all'); c.setState({ input: '/status Add recovery codes' }); c.submit();
  const r = openAll(ss, c);
  const node = comp(r, 'Node · Add recovery codes');
  const g = after(r.text, '/status Add recovery codes');
  check('S6', !!node && node.text.includes('Unblock with this change') && !g.includes('Needs you ·'), 'no Node component with the Needs you row, or Needs you repeats it');
});
safe('S7', () => {
  const c = new ss.C({}); c.pick('all'); c.setChat('feature');
  const g = after(render(ss, c).text, '/status');
  check('S7', g.includes('7 need you · 2 run now · 11 of 28 completed') && g.includes('Nodes · 28'), 'the feature chat default group is wrong');
});
safe('S8', () => {
  const c = new ss.C({}); c.pick('all'); c.setChat('project');
  const g = after(render(ss, c).text, '/status');
  check('S8', g.includes('Needs you · 9') && g.includes('Nodes · 28'), 'the project chat default group is wrong');
});
safe('S9', () => {
  const c = new ss.C({}); c.pick('feature');
  const r = openAll(ss, c);
  const names = ['Needs you', 'Nodes'];
  const heads = names.every((n) => r.headings.some((h) => h.tag === 'h3' && h.text.startsWith(n)));
  const noLabel = !r.sections.some((s) => names.includes(s.label));
  const grid = r.imgs.find((i) => (i.label || '').startsWith('28 nodes in plan order:'));
  check('S9', heads && noLabel && !!grid, 'components lack h3 headings, carry a landmark label, or the cell grid lacks one image label');
});
safe('S10', () => {
  const c = new ss.C({}); c.pick('all'); c.setState({ input: '/status Instance busy ratio read' }); c.submit();
  const g = after(openAll(ss, c).text, '/status Instance busy ratio read');
  check('S10', g.includes('Waits because: every model of swe@1 is on cooldown. The first returns at 16:20.'), 'the Node component names no wait cause');
});
safe('S11', () => {
  const c = new ss.C({}); c.pick('project');
  const r = render(ss, c);
  check('S11', !r.buttons.some((x) => (x.label || '').startsWith('Status now') || x.text === 'Status now'), 'a Status now button shows');
});
safe('D1', () => {
  const c = new day.C({});
  const r = render(day, c);
  check('D1a', !r.text.includes('summary since 22:00') && r.lines.includes('· 07:05') && !r.lines.some((l) => l.includes('daily status')), 'DailyDay keeps the 07:00 summary, or the sender names the kind');
  check('D1b', r.headings.some((h) => h.tag === 'h3' && h.btns.length === 0 && h.text === '9 need you (all new) · 2 run now · 12 completed since Thu 17:45'), 'no Fri title with the counts');
  check('D1c', !button(r, 'Show components') && r.headings.some((h) => h.text === 'Needs you · 9') && r.headings.some((h) => h.text === 'Schedule · 5'), 'a past group has a Show components button, or its components do not show');
  check('D1e', !r.text.includes('All decided by 08:20.'), 'a past component does not start collapsed');
});
safe('D2', () => {
  const r = render(day, new day.C({}));
  check('D2', r.lines.includes('· 08:30') && !r.lines.some((l) => l.includes('scheduled status')) && !button(r, 'Status now'), 'the fired Status item does not show Yumi · 08:30, still names the kind, or a past day shows Status now');
});
safe('C1', () => {
  const r = render(cmp, new cmp.C({ scope: 'daily' }));
  const want = ['Status group', 'Schedule', 'Needs you', 'Nodes', 'Node'];
  const gone = ['Why work waits', 'Changes since', 'Running now', 'Projects', 'Node states', 'Today’s schedule'];
  check('C1', want.every((w) => r.headings.some((h) => h.text === w)) && !gone.some((w) => r.headings.some((h) => h.text === w)) && !r.headings.some((h) => h.text === 'Feature status'), 'the daily scope lacks the status components, or it lists a removed component');
});
safe('C2', () => {
  const d = render(cmp, new cmp.C({ scope: 'daily' })).headings.map((h) => h.text);
  const sh = render(cmp, new cmp.C({ scope: 'shared' })).headings.map((h) => h.text);
  check('C2', !d.includes('Progress') && !sh.includes('Stat'), 'Progress is still a daily component, or Stat is still shared');
});
safe('M5', () => {
  const r = render(main, new main.C({}));
  const pill = r.links.find((l) => l.text === 'Needs you · 17');
  const need = r.ids.filter((i) => i.startsWith('needs-'));
  const ok = ['needs-you', 'needs-sr1', 'needs-sr6', 'needs-sm1'].every((i) => need.includes(i)) && new Set(need).size === need.length;
  check('M5a', !!pill && pill.href === '#needs-you' && ok, 'Main has no pill to the live Needs you component, or its rows lack unique needs-<id> ids');
  const seq = (ids) => ids.filter((i) => /^s\d+-/.test(i));
  const c = new ss.C({}); c.pick('today');
  c.setState({ input: '/status' }); c.submit();
  const ids = render(ss, c).ids;
  const seqs = new Set(seq(ids).map((i) => i.split('-')[0]));
  check('M5b', c.state.turns.length === 3 && seqs.size === 2 && ids.includes('needs-you') && new Set(ids).size === ids.length, 'three groups in one minute do not give two older s<seq>-<id> groups and one needs-<id> group with unique ids');
  const w = new ss.C({}); w.pick('week');
  const wi = render(ss, w).ids;
  const lastNeed = wi.map((i) => i.startsWith('needs-')).lastIndexOf(true);
  const firstSeq = wi.findIndex((i) => /^s\d+-/.test(i));
  check('M5c', wi.includes('needs-you') && firstSeq > lastNeed && seq(wi).length > 0, 'the all-projects group does not keep needs-you after /status Acme Mobile, or the Acme Mobile group lacks s<seq>-<id> ids');
});
safe('K1', () => {
  const k = JSON.parse(fs.readFileSync(dir + 'canvas.json', 'utf8'));
  const rules = k.notes.s1.text;
  check('K1', rules.includes('17. Status:') && rules.includes('The schedule and the daily status live in Daily.'), 'rule 17 or the rule 9 change is missing');
});

const hasScope = (r) => r.lines.some((l) => l.startsWith('Scope: ') || l.startsWith('Not in this scope'));
const titles = (r) => r.headings.filter((h) => h.tag === 'h3' && h.btns.length === 0).map((h) => h.text);
const scopeLinks = (r) => r.links.filter((l) => (l.href || '').startsWith('#') && l.href !== '#' && l.href !== '#needs-you');
const unique = (r) => new Set(r.ids).size === r.ids.length;
safe('P1', () => {
  const c = new ss.C({}); c.pick('all');
  const r = render(ss, c);
  check('P1a', !hasScope(r), 'scenario all shows a scope line');
  check('P1b', titles(r).pop() === '13 need you · 2 run now · 32 of 63 completed', 'scenario all has no title with the counts');
  check('P1c', scopeLinks(r).length === 0, 'scenario all shows a scope link');
  check('P1d', r.ids.includes('needs-you') && r.ids.filter((i) => i === 'needs-you').length === 1, 'the needs-you id changed');
});
safe('P2', () => {
  const c = new ss.C({}); c.pick('feature');
  const r = render(ss, c);
  check('P2a', !hasScope(r), 'scenario feature shows a scope line');
  check('P2b', titles(r).pop() === 'Acme Platform › Passkey sign-in · 7 need you · 2 run now · 11 of 28 completed', 'the feature title is wrong');
  check('P2c', scopeLinks(r).length === 0, 'scenario feature shows a scope link');
});
safe('P3', () => {
  const c = new ss.C({}); c.pick('project');
  const r = render(ss, c);
  check('P3', !hasScope(r) && titles(r).pop() === 'Acme Mobile · 3 need you · 0 run now · 7 of 13 completed', 'the project group shows a scope line, or its title is wrong');
});
safe('P4', () => {
  const c = new ss.C({}); c.pick('all'); c.setState({ input: '/status Add recovery codes' }); c.submit();
  const r = render(ss, c);
  check('P4a', titles(r).pop() === 'Add recovery codes is Blocked. It needs you.', 'the node title is wrong');
  check('P4b', !hasScope(r), 'the node group shows a scope line');
  check('P4c', scopeLinks(r).length === 0, 'the node group shows a scope link');
});
safe('P5', () => {
  const c = new ss.C({}); c.pick('all'); c.setState({ input: '/status from=15:00' }); c.submit();
  const r = render(ss, c);
  const g = after(r.text, '/status from=15:00');
  check('P5', titles(r).pop() === '13 need you (1 new) · 2 run now · 0 completed since 15:00' && !hasScope(r) && !g.includes('Changes'), 'the from= group has no title with the since time, shows a scope line, or names a removed component');
});
safe('P6', () => {
  const c = new ss.C({}); c.pick('week');
  const r = render(ss, c);
  check('P6', unique(r) && scopeLinks(r).length === 0 && titles(r).length === 2, 'two groups on one board share an id, show a scope link, or lack a title');
});
safe('P7', () => {
  const r = render(main, new main.C({}));
  check('P7a', !hasScope(r) && titles(r)[0] === '16 need you (13 new) · 3 run now · 11 completed since Fri 16:52', 'the Main daily status shows a scope line, or has no title');
  check('P7b', unique(r) && scopeLinks(r).length === 0, 'a Main id repeats, or a scope link shows');
  check('P7c', titles(r).length === 1, 'the agent answer of Main shows a title');
});
safe('P8', () => {
  const c = new day.C({});
  const r = render(day, c);
  check('P8a', !hasScope(r) && titles(r)[0] === '9 need you (all new) · 2 run now · 12 completed since Thu 17:45', 'the daily status of DailyDay shows a scope line, or has no title');
  check('P8b', unique(r) && scopeLinks(r).length === 0, 'a DailyDay id repeats, or a scope link shows');
  check('P8c', titles(r)[1] === 'Worker V3 build · 0 need you · 1 runs now · 11 of 22 completed', 'the scheduled status has no title with the counts');
});
safe('P9', () => {
  const r = render(cmp, new cmp.C({ scope: 'daily' }));
  const title = '16 need you (13 new) · 3 run now · 11 completed since Fri 16:52';
  const titled = r.headings.some((h) => h.tag === 'h3' && h.btns.length === 0 && h.text === title);
  const blocks = ['Schedule · 4', 'Needs you · 3'].every((t) => r.headings.some((h) => h.tag === 'h3' && h.btns.length === 1 && h.text === t));
  check('P9', titled && blocks && !r.text.includes('Scope: ') && !r.text.includes('Status now') && r.text.includes('One card per status: a title with counts, then one block per component. Each block heading holds a button that expands or collapses it.'), 'the Status group entry does not render the title h3 with the counts and its two blocks, shows a scope line or Status now, or lacks the purpose text');
});

safe('A1', () => {
  const labels = (r) => r.sections.map((x) => x.label).filter((l) => / · \d\d:\d\d · /.test(l || ''));
  const m = labels(render(main, new main.C({}))).join(' | ');
  check('A1a', m === 'Yumi · 08:05 · all projects | Yumi · 09:14 · Acme Platform › Passkey sign-in', 'the Main group labels do not read "<agent> · <time> · <scope>": ' + m);
  const d = labels(render(day, new day.C({}))).join(' | ');
  check('A1b', d === 'Yumi · 07:05 · all projects | Yumi · 08:30 · KanthorD › Worker V3 build', 'the DailyDay group labels do not read "<agent> · <time> · <scope>": ' + d);
  const c = new ss.C({}); c.pick('feature');
  const f = labels(render(ss, c)).join(' | ');
  check('A1c', f === 'Yumi · 16:10 · Acme Platform › Passkey sign-in', 'the SlashStatus group label does not read "<agent> · <time> · <scope>": ' + f);
});
safe('K2', () => {
  const k = JSON.parse(fs.readFileSync(dir + 'canvas.json', 'utf8'));
  check('K2', k.notes.s1.text.includes('Each status group shows one title that holds the counts: need you, run now and completed, with the since time when from= or the daily status sets one.'), 'rule 17 lacks the title text');
  check('K3', k.notes.s1.text.includes('Each component heading holds a button that expands or collapses that component'), 'rule 17 lacks the disclosure text');
});

const headOf = (r, name) => r.headings.find((h) => h.tag === 'h3' && h.text.startsWith(name));
const sameText = (r1, r2, names) => names.every((n) => { const a = comp(r1, n), b = comp(r2, n); return !!a && !!b && a.text === b.text; });
safe('F1', () => {
  const c = new ss.C({}); c.pick('feature');
  const r = render(ss, c);
  const names = ['Needs you', 'Nodes'];
  const heads = names.map((n) => headOf(r, n));
  const ok = heads.every((h) => h && h.btns.length === 1 && h.btns[0].expanded === 'false' && h.btns[0].controls && r.ids.filter((i) => i === h.btns[0].controls).length === 1);
  check('F1', ok && r.sections.filter((s) => names.some((n) => s.first.startsWith(n))).length === 2, 'a component heading lacks one disclosure button with aria-expanded false and an existing body id');
});
safe('F2', () => {
  const c = new ss.C({}); c.pick('feature');
  const r1 = render(ss, c);
  const before = comp(r1, 'Nodes');
  check('F2a', before.text === headOf(r1, 'Nodes').text && /^Nodes · \d+$/.test(before.text), 'a collapsed component shows more than its heading and count');
  headOf(r1, 'Nodes').btns[0].fn();
  const r2 = render(ss, c);
  const h = headOf(r2, 'Nodes');
  check('F2b', comp(r2, 'Nodes').text.split('\n').length > 1 && h.btns[0].expanded === 'true' && sameText(r1, r2, ['Needs you']) && headOf(r2, 'Needs you').btns[0].expanded === 'false', 'a click does not expand only its component');
  h.btns[0].fn();
  check('F2c', comp(render(ss, c), 'Nodes').text === before.text, 'a second click does not collapse the component');
});
safe('F3', () => {
  const c = new ss.C({}); c.pick('feature');
  const r = render(ss, c);
  check('F3', scopeLinks(r).length === 0 && comp(r, 'Nodes').text === headOf(r, 'Nodes').text, 'a scope link shows, or Nodes is not collapsed');
});
safe('F4', () => {
  const c = new main.C({});
  const r1 = render(main, c);
  const h = headOf(r1, 'Needs you');
  check('F4a', !!h && h.btns.length === 1 && h.btns[0].expanded === 'false' && r1.ids.filter((i) => i === 'needs-you').length === 1, 'Main Needs you has no disclosure button, starts expanded, or lost the needs-you id');
  h.btns[0].fn();
  const r2 = render(main, c);
  const sec = comp(r2, 'Needs you · 17');
  check('F4b', !!sec && sec.text.includes('Issue 117') && comp(r2, 'Schedule · 4').text === headOf(r2, 'Schedule').text, 'the expand of Needs you shows no rows, or changed another component');
  headOf(r2, 'Needs you').btns[0].fn();
  const r2b = render(main, c);
  check('F4e', comp(r2b, 'Needs you · 17').text === headOf(r2b, 'Needs you').text, 'a second click does not collapse Needs you');
  const pill = r2b.links.find((l) => l.text === 'Needs you · 17');
  if (pill && pill.fn) pill.fn();
  const r3 = render(main, c);
  check('F4c', !!pill && headOf(r3, 'Needs you').btns[0].expanded === 'true' && comp(r3, 'Needs you · 17').text.includes('Issue 117'), 'the pill does not expand a collapsed Needs you');
  const y = r1.headings.filter((x) => x.tag === 'h3');
  check('F4d', y.filter((x) => x.btns.length === 0).length === 1 && y.filter((x) => x.btns.length).length === 3 && y.filter((x) => x.btns.length).every((x) => x.btns[0].expanded === 'false'), 'Main has not one title and three components with a disclosure button, or a component starts expanded');
});
safe('F5', () => {
  const c = new day.C({});
  const r1 = render(day, c);
  const heads = r1.headings.filter((x) => x.tag === 'h3' && x.btns.length);
  check('F5a', heads.length === 4 && heads.every((x) => x.btns.length === 1 && x.btns[0].expanded === 'false') && !button(r1, 'Show components'), 'a component of DailyDay lacks its disclosure button, starts expanded, or a Show components button shows');
  const h = r1.headings.find((x) => x.tag === 'h3' && x.text.startsWith('Needs you · 9'));
  check('F5b0', !r1.text.includes('All decided by 08:20.'), 'a collapsed DailyDay component shows its body');
  h.btns[0].fn();
  const r2 = render(day, c);
  const w = r2.headings.find((x) => x.tag === 'h3' && x.text.startsWith('Needs you · 9'));
  check('F5b', w.btns[0].expanded === 'true' && r2.text.includes('All decided by 08:20.') && r2.headings.filter((x) => x.tag === 'h3' && x.btns.length && x.btns[0].expanded === 'true').length === 1, 'a click on DailyDay does not expand only its component');
  w.btns[0].fn();
  const r3 = render(day, c);
  check('F5c', r3.headings.filter((x) => x.tag === 'h3' && x.btns.length && x.btns[0].expanded === 'true').length === 0, 'a second click does not collapse the DailyDay component');
});
safe('F6', () => {
  const r = render(day, new day.C({}));
  check('F6', r.text.includes('08:30 · Status · KanthorD › Worker V3 build · posted below') === false, 'a collapsed past component shows its rows');
  const t = openAll(day, new day.C({})).text;
  check('F6b', ['08:30 · Status · KanthorD › Worker V3 build · posted below', '08:45 · Reminder · “Check the LA7 run in Worker V3 build” · in Needs you · carried to Sat 5 Dec', '09:00 · Reminder · “Send the sprint notes to the team”', '09:00 · Resume Crash list screen · Not run', '10:00 · Reminder · “Ask Hoa about Android in 2.4”'].every((x) => t.includes(x)) && order(t, ['9 need you (all new)', 'Schedule · 5', 'Needs you · 9']), 'the Fri daily status has no title above Schedule with the four items');
});
safe('N1', () => {
  const states = [];
  const mc = new main.C({});
  states.push(['Main', render(main, mc)]);
  const dc = new day.C({});
  states.push(['DailyDay', render(day, dc)]);
  for (const key of ['all', 'project', 'feature', 'today', 'week']) { const c = new ss.C({}); c.pick(key); states.push(['SlashStatus ' + key, render(ss, c)]); }
  const nc = new ss.C({}); nc.pick('all'); nc.setState({ input: '/status Add recovery codes' }); nc.submit();
  states.push(['SlashStatus node', render(ss, nc)]);
  const sch = H.load('SlashSchedule.dc.html');
  const sc = new sch.C({}); sc.setState(sc.seed('day', 'daily')); const jv = sc.renderVals(); if (jv.jbCanJump) jv.onJump();
  states.push(['SlashSchedule day', render(sch, sc)]);
  const bad = states.filter(([n, r]) => { const h = r.headings.filter((x) => x.tag === 'h3' && x.btns && x.btns.length); return h.length === 0 || h.some((x) => x.btns[0].expanded !== 'false'); }).map(([n]) => n);
  check('N1', bad.length === 0, 'a component starts expanded, or a group has no component, on: ' + bad.join(', '));
  const sr = render(sch, sc);
  const folder = sr.headings.find((x) => x.tag === 'h3' && x.btns && x.btns.length && /^Schedule · \d+$/.test(x.text));
  if (folder) folder.btns[0].fn();
  const opened = render(sch, sc);
  const folderAfter = opened.headings.find((x) => x.tag === 'h3' && x.btns && x.btns.length && /^Schedule · \d+$/.test(x.text));
  check('N1b', !!folder && !!folderAfter && folderAfter.btns[0].expanded === 'true' && opened.text.length > sr.text.length, 'the Schedule card of SlashSchedule does not open on click');
});
safe('N2', () => {
  const m = render(main, new main.C({}));
  check('N2a', ['Schedule · 4', 'Needs you · 17', 'Nodes · 28'].every((x) => m.lines.includes(x)) && !m.headings.some((h) => / now$/.test(h.text)) && !REMOVED.some((n) => m.text.includes(n)), 'Main shows no short titles with counts, keeps the "now" suffix, or shows an old title');
  const a = new ss.C({}); a.pick('all');
  const ra = render(ss, a);
  check('N2b', ['Schedule · 1', 'Needs you · 13'].every((x) => ra.lines.includes(x)), 'the all-projects group shows no short titles with counts');
  const f = new ss.C({}); f.pick('feature');
  check('N2c', render(ss, f).lines.includes('Nodes · 28'), 'the feature group shows no Nodes title with the node count');
  const n = new ss.C({}); n.pick('all'); n.setState({ input: '/status Add recovery codes' }); n.submit();
  check('N2d', render(ss, n).lines.includes('Node · Add recovery codes'), 'the node group shows no Node title with the node name');
  const d = new day.C({});
  const rd = render(day, d);
  check('N2e', ['Schedule · 5', 'Needs you · 9', 'Nodes · 22'].every((x) => rd.lines.includes(x)), 'DailyDay shows no short titles with counts');
});
safe('N3', () => {
  const was = global.location;
  const mountAt = (hash) => { global.location = { search: '', hash, href: 'Main.dc.html' + hash }; return new main.C({}); };
  const rowOpen = (r, id) => r.buttons.some((b) => String(b.expanded) === 'true' && b.text.includes('Reply to the Bakery client'));
  const c1 = mountAt('#needs-sr1');
  const r1 = render(main, c1);
  check('N3a', headOf(r1, 'Needs you').btns[0].expanded === 'true' && r1.ids.includes('needs-sr1') && rowOpen(r1) && r1.text.includes('Set Fri 4 Dec 17:30'), 'a load with #needs-<id> does not expand Needs you and the row');
  const c2 = mountAt('#needs-you');
  const r2 = render(main, c2);
  check('N3b', headOf(r2, 'Needs you').btns[0].expanded === 'true' && !rowOpen(r2), 'a load with #needs-you does not expand Needs you only');
  const c3 = mountAt('');
  check('N3c', headOf(render(main, c3), 'Needs you').btns[0].expanded === 'false', 'a load with no hash expands Needs you');
  global.location = was;
});
console.log('passes', passes, 'fails', fails);
process.exit(fails ? 1 : 0);
