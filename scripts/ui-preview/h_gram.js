const { mk, dump, clickBtn, type, ok } = require('./h_scn.js');
const last = (c, n) => c.state.turns.slice(-(n||1));
const lastText = (c) => { const t = c.state.turns[c.state.turns.length-1]; return t.kind==='text' ? t.texts.join(' / ') : '<'+t.kind+'>'; };
const cases = [
  ['/schedule 25:00 foo', '“25:00” is not a time. Use 14:00, mon, mon 09:00, tomorrow or +2h.'],
  ['/schedule mon 25:00 foo', '“25:00” is not a time. Use 14:00, mon, mon 09:00, tomorrow or +2h.'],
  ['/schedule tomorrow 99 foo', '“99” is not a time. Use 14:00, mon, mon 09:00, tomorrow or +2h.'],
  ['/schedule +0m foo', '“+0m” is not a time. Use 14:00, mon, mon 09:00, tomorrow or +2h.'],
  ['/schedule sometime soon', '“sometime” is not a time. Use 14:00, mon, mon 09:00, tomorrow or +2h.'],
  ['/schedule 14 foo bar', '“14” is not a time. Use 14:00, mon, mon 09:00, tomorrow or +2h.'],
  ['/schedule every 25:00 x', '“25:00” is not a repeat. Use every day, every weekday or every mon.'],
  ['/schedule every fortnight x', '“fortnight” is not a repeat. Use every day, every weekday or every mon.'],
  ['/schedule every day 25:00 x', '“25:00” is not a time. Use 14:00, mon, mon 09:00, tomorrow or +2h.'],
  ['/schedule mon', 'Add what to schedule. Example: /schedule mon 09:00 Call Hoa.'],
  ['/schedule +31d x', '“+31d” is not a time. Use 14:00, mon, mon 09:00, tomorrow or +2h.'],
  ['/schedule 5 jan 09:00 later', 'Pick a time within 30 days.'],
  ['/schedule 14 mar x', 'Pick a time within 30 days.'],
  ['/schedule +721h x', 'Pick a time within 30 days.'],
  ['/schedule 18:00 status call with Hoa', '“status call with Hoa” names no project, feature or node. For a reminder, put the text in quotes.'],
  ['/schedule 18:00 pause nowhere', '“pause nowhere” names no project or node. For a reminder, put the text in quotes.'],
  ['/schedule 18:00 resume', 'Name the project or node to resume.'],
  ['/schedule mon 09:00 resume Passkey screen on web', 'Passkey screen on web is Executing. Resume needs Paused.'],
  ['/schedule mon 09:00 resume Acme Mobile', 'Acme Mobile is not paused. Resume needs a paused project.'],
  ['/schedule mon 09:00 pause Crash list screen', 'Crash list screen is Paused. Pause needs a node that is not Paused, Blocked, Completed or Discarded.'],
  ['/schedule every day 09:00 pause Passkey screen on web', 'A node act runs once. Remove every.'],
  ['/schedule 18:00 "' + 'x'.repeat(501) + '"', 'A reminder holds at most 500 characters.'],
  ['/remind mon x', 'No command /remind. Type / to see the commands.'],
  ['/status', '/status is not part of this preview. The board shows /schedule.'],
  ['hello', 'Plain text goes to Yumi. This board previews /schedule only.'],
];
let fails = 0;
let passes = 0;
for (const [input, expected] of cases) {
  const c = mk('reminder'); type(c, input); const got = lastText(c);
  if (got !== expected) { fails++; console.log('FAIL', input, '\n   got:', got, '\n   exp:', expected); } else passes++;
}
const kind = (input, w) => { const c = mk('reminder', w); type(c, input); const t = c.state.turns[c.state.turns.length-1]; const it = t.ref ? c.state.items[t.ref] : null; return { c, t, it, d: c.renderVals().turns.slice(-1)[0] }; };
const show = (label, r) => console.log(label, '=>', r.t.kind, r.it ? JSON.stringify({ kind: r.it.kind, at: r.c.longOf(r.it.at), rep: r.it.repeat, text: r.it.text, tgt: r.it.targetLabel }) : '', r.d.cardTitle||'', (r.d.question && r.d.question.text || ''));
['/schedule 14:00 call', '/schedule 16:00 call', '/schedule mon call', '/schedule sat call', '/schedule sat 18:00 call', '/schedule tomorrow 09:00 x', '/schedule 14 dec 09:00 x', '/schedule +2h x', '/schedule +90m x', '/schedule every day x', '/schedule every weekday 08:30 x', '/schedule every sun 10:00 "status report"', '/schedule 18:00 "status call with Hoa"', '/schedule 18:00 status', '/schedule 18:00 status Passkey sign-in', '/schedule 18:00 status Crash', '/schedule mon 09:00 resume Crash', '/schedule mon 09:00 pause Acme Mobile', '/schedule every weekday 19:00 pause Acme Mobile', '/schedule 18:00 status Passkey list', '/schedule 18:00 status xyz'].forEach((i) => show(i, kind(i)));
const f = kind('/schedule 18:00 status', 'feature'); show('feature status none', f);
show('feature outside', kind('/schedule 18:00 status Acme Mobile', 'feature'));
show('feature node', kind('/schedule 18:00 status Add recovery codes', 'feature'));
show('feature pause project', kind('/schedule 18:00 pause Acme Platform', 'feature'));
const c = mk('reminder'); type(c, '/schedule mon 09:00 resume Crash'); console.log(dump(c).split('\n').slice(-6).join('\n'));
const v = c.renderVals(); v.turns[v.turns.length-1].question.options[0].pick(); console.log(dump(c).split('\n').slice(-12).join('\n'));
console.log('gram fails', fails, 'passes', passes);
