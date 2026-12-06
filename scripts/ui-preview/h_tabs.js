const { load, parse, check } = require('./h_core.js');
const { C, tpl, html } = load('SchedulePage.dc.html');
const tree = parse(tpl);
const missAll = new Set();
const stats = { n: 0 };
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
const mk = (key) => { const c = new C({}); c.pickPreview(key || 'busy'); return c; };
const view = (c, tag) => check(c, tree, tag || 'v', missAll, stats);
const tabOf = (v, key) => v.tabs.find((t) => t.id === 'tab-' + key);

ok(/role="tablist"/.test(tpl) && /role="tab"/.test(tpl) && /aria-selected="\{\{ o\.selected \}\}"/.test(tpl), 'template has tablist, tab, aria-selected');
ok(/role="tabpanel" id="panel-ongoing" aria-labelledby="tab-ongoing"/.test(tpl) && /role="tabpanel" id="panel-completed" aria-labelledby="tab-completed"/.test(tpl), 'panels carry role and aria-labelledby');
ok(!/Add in Daily/.test(html) && !/&lt;when&gt; &lt;what&gt;/.test(tpl), 'no creation control or hint in template');
ok(!/<a [^>]*SlashSchedule/.test(tpl), 'no link to the composer');

let c = mk();
let v = view(c, 'busy');
const live = (i) => ['scheduled', 'off', 'open'].includes(i.state);
const ended = (i) => i.state === 'ended' && !i.receipt && i.result.at >= c.state.clock - 7 * c.dayMs;
const expectCounts = (scope) => {
  const mine = c.state.items.filter((i) => scope === 'all' || i.source === scope);
  return [mine.filter(live).length, mine.filter(ended).length];
};
ok(v.tabs.length === 2 && tabOf(v, 'ongoing').selected === 'true' && tabOf(v, 'completed').selected === 'false', 'ongoing is the default');
ok(tabOf(v, 'ongoing').index === '0' && tabOf(v, 'completed').index === '-1', 'roving tabindex');
ok(v.ongoingStyle !== 'display:none' && v.completedStyle === 'display:none', 'only the ongoing panel shows');
ok(v.groups.map((g) => g.title).join() === 'Today,Next 7 days,Later', 'groups ' + v.groups.map((g) => g.title));
{ const m = mk('morning'); const mv = view(m, 'morning'); ok(mv.groups.map((g) => g.title).join() === 'Open,Today,Next 7 days,Later', 'morning groups ' + mv.groups.map((g) => g.title)); }
ok(v.groups.flatMap((g) => g.rows).some((r) => r.hasButtons), 'ongoing rows keep buttons');
for (const sc of v.scopes.map((x) => x.value)) {
  c.setState({ scope: sc });
  v = view(c, 'scope ' + sc);
  const [o, d] = expectCounts(sc);
  ok(tabOf(v, 'ongoing').label === 'Ongoing · ' + o && tabOf(v, 'completed').label === 'Completed · ' + d, 'counts for ' + sc + ': ' + tabOf(v, 'ongoing').label + ' / ' + tabOf(v, 'completed').label + ' expected ' + o + '/' + d);
  ok(v.ended.length === d, 'completed rows for ' + sc);
}
c.setState({ scope: 'all' });
v = view(c);
ok(tabOf(v, 'ongoing').label === 'Ongoing · 11' && tabOf(v, 'completed').label === 'Completed · 7', 'busy counts ' + tabOf(v, 'ongoing').label + ' ' + tabOf(v, 'completed').label);

tabOf(v, 'completed').pick();
v = view(c, 'completed tab');
ok(tabOf(v, 'completed').selected === 'true' && tabOf(v, 'ongoing').selected === 'false' && v.completedStyle !== 'display:none' && v.ongoingStyle === 'display:none', 'click selects completed');
ok(tabOf(v, 'completed').index === '0' && tabOf(v, 'ongoing').index === '-1', 'roving tabindex after click');
ok(v.ended.map((e) => e.stateLabel).join() === 'Canceled,Done,Done,Done,Done,Posted,Canceled', 'completed chips newest first ' + v.ended.map((e) => e.stateLabel));
ok(v.ended.find((e) => e.what === 'Resume Crash list screen').reason === 'Crash list screen is Executing, not Paused.', 'reason line');
ok(v.ended.every((e) => /^Open in /.test(e.linkLabel)), 'completed rows hold only a source link');
ok(/Completed items stay here for 7 days\./.test(tpl), 'completed footer');
tabOf(v, 'ongoing').pick();
v = view(c);
ok(tabOf(v, 'ongoing').selected === 'true', 'click returns to ongoing');

const key = (k) => { const e = { key: k, prevented: false, preventDefault() { this.prevented = true; } }; c.renderVals().onTabKey(e); return e; };
const sel = () => c.renderVals().tabs.filter((t) => t.selected === 'true').map((t) => t.id).join();
c.setState({ tab: 'ongoing' });
ok(key('ArrowRight').prevented && sel() === 'tab-completed', 'right moves to completed');
key('ArrowRight'); ok(sel() === 'tab-ongoing', 'right wraps');
key('ArrowLeft'); ok(sel() === 'tab-completed', 'left wraps');
key('ArrowLeft'); ok(sel() === 'tab-ongoing', 'left moves');
key('End'); ok(sel() === 'tab-completed', 'end');
key('Home'); ok(sel() === 'tab-ongoing', 'home');
ok(!key('Tab').prevented && sel() === 'tab-ongoing', 'other keys ignored');
view(c, 'after keys');

c.setState({ tab: 'ongoing' });
const cancel = c.renderVals().groups.flatMap((g) => g.rows).flatMap((r) => r.buttons).find((b) => b.aria.startsWith('Cancel the reminder for'));
cancel.fn();
v = view(c, 'after cancel');
ok(tabOf(v, 'completed').label === 'Completed · 7', 'completed count holds after a cancel on the page');
ok(tabOf(v, 'ongoing').label === 'Ongoing · 10', 'ongoing count drops ' + tabOf(v, 'ongoing').label);
ok(v.groups.flatMap((g) => g.rows).some((r) => /^Canceled/.test(r.receipt.text)), 'row with receipt stays in ongoing');

c = mk('empty');
v = view(c, 'empty');
ok(v.ongoingEmpty && v.completedEmpty && v.ongoingEmptyText === 'Nothing is scheduled. Type /schedule <when> <what> in a chat.', 'empty ongoing ' + v.ongoingEmptyText);
ok(v.completedEmptyText === 'No item ended in the last 7 days.' && tabOf(v, 'ongoing').label === 'Ongoing · 0' && tabOf(v, 'completed').label === 'Completed · 0', 'empty counts');
c = mk();
c.setState({ scope: 'audit' }); v = view(c);
ok(!v.ongoingEmpty && v.completedEmpty === true, 'audit: ongoing row, no completed row');
c.setState({ scope: 'site' }); v = view(c);
ok(v.groups.length === 0 && v.ongoingEmpty === true && v.completedEmpty === false && v.ended.length === 1, 'site scope');
c.setState({ scope: 'crash' }); v = view(c);
ok(v.ongoingEmpty && /Choose All/.test(v.ongoingEmptyText) && !v.completedEmpty, 'crash scope: ongoing empty by chat, completed has one');

c = mk();
const rows = () => c.renderVals().groups.flatMap((g) => g.rows);
const s4 = c.state.items.find((i) => i.id === 's4');
ok(c.repeatLabel(s4.repeat) === 'at 08:30 on Mon, Wed, Fri · 30 8 * * 1,3,5' && c.chats.worker.full === 'KanthorD › Worker V3 build' && s4.source === 'daily', 'seed s4');
ok(rows().some((r) => r.what === 'KanthorD' && r.whenSub === 'repeats at 08:30 on Mon, Wed, Fri · 30 8 * * 1,3,5' && r.sourceLabel === 'Daily'), 'page row for the raw pattern');
ok(rows().some((r) => r.what === 'Acme Mobile' && r.whenSub === 'repeats every weekday 08:30 · 30 8 * * 1-5'), 'page row for a shortcut pattern');
const edit = rows().find((r) => r.what === 'KanthorD').buttons.find((b) => b.label === 'Edit');
rows().find((r) => r.what === 'KanthorD').buttons.find((b) => b.label === 'Edit').fn();
ok(rows().find((r) => r.what === 'KanthorD').form.when === 'cron "30 8 * * 1,3,5"', 'edit opens the form with the cron form ' + rows().find((r) => r.what === 'KanthorD').form.when);
const s1 = rows().find((r) => r.what === 'Acme Mobile' && r.buttons.some((b) => b.label === 'Edit'));
s1.buttons.find((b) => b.label === 'Edit').fn();
ok(rows().find((r) => r.what === 'Acme Mobile' && r.hasForm).form.when === 'every weekday 08:30', 'edit opens the form with the shortcut form');
const off = rows().find((r) => /every Friday 17:00/.test(r.whenMain));
ok(off && off.whenSub === '0 17 * * 5 · turned off', 'off row reading and pattern');
view(c, 'rows');
const offBtn = rows().flatMap((r) => r.buttons).find((b) => b.aria.startsWith('Turn on the act Pause'));
const turnOff = rows().flatMap((r) => r.buttons).find((b) => b.aria.startsWith('Turn off the act Pause'));
turnOff.fn();
rows().flatMap((r) => r.buttons).find((b) => b.aria.startsWith('Turn on the act Pause')).fn();
ok(rows().find((r) => r.hasConfirm).confirmLines.map((l) => l.text).join('|').startsWith('Pause Acme Mobile · every weekday 19:00 · 0 19 * * 1-5|Acme Mobile starts no new work. Running nodes keep running.|Next: Mon 7 Dec 19:00 · Tue 8 Dec 19:00 · Wed 9 Dec 19:00'), 'confirm card next 3 runs');
view(c, 'confirm');

c = mk();
ok(c.renderVals().scopes.some((x) => x.value === 'crash' && /^Crash triage/.test(x.label) || x.label.startsWith('Crash triage')) || c.renderVals().scopes.some((x) => /Crash triage \(0\)/.test(x.label)), 'filter reaches a chat with only completed items ' + c.renderVals().scopes.map((x) => x.label));
c.setState({ scope: 'audit', tab: 'completed' }); v = view(c, 'audit completed');
ok(v.completedEmpty && !v.hasCompleted && v.completedEmptyText === 'No item of this chat ended in the last 7 days. Choose All to see every item.', 'filtered completed empty text ' + v.completedEmptyText);
c.setState({ scope: 'crash' }); v = view(c, 'crash completed');
ok(v.hasCompleted && v.ended.length === 1, 'crash completed row');
c = mk();
c.setState({ items: c.state.items.concat([c.mk({ id: 'x1', text: 'Old approval', at: c.stamp(4, 9, 0), state: 'ended', result: { code: 'approval_invalid', at: c.stamp(4, 9, 0) } })]) });
v = view(c, 'approval invalid');
ok(v.ended.find((e) => e.what === '“Old approval”').reason === 'The approval is no longer valid. Schedule it again.', 'approval_invalid reason');
c.setState({ items: c.state.items.map((i) => i.id === 'x1' ? Object.assign({}, i, { cause: 'The token ended.' }) : i) });
ok(c.renderVals().ended.find((e) => e.what === '“Old approval”').reason === 'The token ended.', 'approval_invalid stored cause');
const yr = c.nextLine(c.cron('0 9 1 1 *'), c.cronRuns('0 9 1 1 *', c.state.clock, 1)[0]);
ok(yr === 'Next: Fri 1 Jan 2027 09:00 · Sat 1 Jan 2028 09:00 · Mon 1 Jan 2029 09:00', 'year shown ' + yr);
ok(c.nextLine(c.cron('0 9 1 1 *'), c.cronRuns('0 9 1 1 *', c.state.clock, 1)[0], c.tokenEnd) === 'Next: Fri 1 Jan 2027 09:00', 'act list stops at token end');
ok(c.nextLine(c.cron('30 8 * * 1-5'), c.stamp(7, 8, 30)) === 'Next: Mon 7 Dec 08:30 · Tue 8 Dec 08:30 · Wed 9 Dec 08:30', 'same year has no year');
console.log('tabs fails', fails, 'lookups', stats.n, 'missing', missAll.size, [...missAll].slice(0, 5));
process.exit(fails || missAll.size ? 1 : 0);
