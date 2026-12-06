const fs = require('fs');
const H = require('./h_core.js');
const dir = require('path').join(__dirname, '.') + '/kd-ui/project/';
const SC = require('./h_scn.js');
const RUN = require('./h_run.js');
global.setTimeout = (fn) => { try { fn(); } catch (e) {} return 0; };
global.clearTimeout = () => {};

const cover = { renders: 0, holes: 0 };
process.on('exit', () => console.log('[render walk] renders=' + cover.renders + ' holes=' + cover.holes));
function attr(a, name) { const m = (a || '').match(new RegExp('(?:^|\\s)' + name + '="([^"]*)"')); return m ? m[1] : null; }
const unresolved = new Set();
function val(expr, scope) {
  const e = expr.trim();
  if (e === 'true') return true;
  if (e === 'false') return false;
  let v = scope;
  for (const p of e.split('.')) { if (v == null) { unresolved.add(e); return undefined; } v = v[p]; }
  if (v === undefined) unresolved.add(e);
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
    if (n.tag === 'a') { const l = { href: hole(n.attrs, 'href', scope), text: [] }; out.links.push(l); next = ctx.concat([l]); }
    if (n.tag === 'button' || n.tag === 'section' || /^h[1-6]$/.test(n.tag) || attr(n.attrs, 'role') === 'img') {
      const rec = { tag: n.tag, label: hole(n.attrs, 'aria-label', scope), role: attr(n.attrs, 'role'), fn: hole(n.attrs, 'onClick', scope), expanded: hole(n.attrs, 'aria-expanded', scope), text: [] };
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
const missAll = new Set();
const stats = { n: 0 };
const ev = (v) => ({ target: { value: v } });
const submit = { preventDefault() {} };
const ck = (id, fn) => {
  let list;
  try { list = fn(); } catch (e) { fails++; console.log('FAIL', id, '- threw', e.message.split('\n')[0]); return; }
  const bad = list.filter((x) => !x[0]);
  if (bad.length) { fails++; console.log('FAIL', id, '-', bad.map((x) => x[1]).join(' | ')); } else { passes++; console.log('PASS', id); }
};
const eq = (a, b, msg) => [a === b, msg + ' got ' + JSON.stringify(a) + ' want ' + JSON.stringify(b)];
const yes = (cond, msg) => [!!cond, msg];

const labels = (list) => list.filter((b) => b.isButton).map((b) => b.label).join();
const turns = (c) => c.renderVals().turns;
const cardOf = (c, aria, nth) => turns(c).filter((t) => t.isCard && t.cardAria === aria)[nth || 0];
const buttonOf = (list, label) => list.find((b) => b.isButton && b.label === label);
const press = (c, aria, label, nth) => buttonOf(cardOf(c, aria, nth).buttons, label).fn();
const form = (c, aria, nth) => cardOf(c, aria, nth).form;
const allRows = (c) => turns(c).filter((t) => t.isGroups).flatMap((t) => t.groups.flatMap((g) => g.rows.map((r) => Object.assign({ group: g.title, turn: t }, r))));
const texts = (f) => f.preview.map((p) => p.text);

const walkSlash = () => RUN.missing.size === 0;

ck('S1', () => {
  const c = SC.mk('reminder');
  press(c, 'Reminder set', 'Edit');
  const v = c.renderVals();
  const card = cardOf(c, 'Reminder set');
  return [eq(c.state.input, '', 'input'), eq(v.hasChip, undefined, 'hasChip'), eq(card.hasForm, true, 'hasForm'), eq(card.form.text, c.sample, 'form.text'), eq(card.form.when, 'mon 09:00', 'form.when'), eq(card.form.preview[0].text, 'Runs Mon 7 Dec 09:00.', 'preview')];
});
ck('S2', () => {
  const c = SC.mk('reminder');
  const before = c.state.turns.length;
  press(c, 'Reminder set', 'Edit');
  form(c, 'Reminder set').onWhen(ev('mon 10:00'));
  form(c, 'Reminder set').onSubmit(submit);
  const card = cardOf(c, 'Reminder set');
  return [eq(c.state.items.i1.at, c.stamp(7, 10, 0), 'at'), eq(card.cardTitle, 'Reminder · Mon 7 Dec 10:00', 'title'), eq(card.receipt, 'Changed · 16:11', 'receipt'), eq(card.hasForm, false, 'hasForm'), eq(c.state.turns.length, before, 'turns')];
});
ck('S3', () => {
  const out = [];
  for (const how of ['stop', 'escape']) {
    const c = SC.mk('reminder');
    press(c, 'Reminder set', 'Edit');
    form(c, 'Reminder set').onText(ev('Other text'));
    if (how === 'stop') form(c, 'Reminder set').onStop(); else c.escape();
    const card = cardOf(c, 'Reminder set');
    out.push(eq(c.state.items.i1.text, c.sample, how + ' text'), eq(card.hasReceipt, false, how + ' receipt'), eq(card.hasForm, false, how + ' hasForm'));
  }
  return out;
});
ck('S4', () => {
  const c = SC.mk('reminder');
  const out = [];
  const snap = JSON.stringify(c.state.items);
  press(c, 'Reminder set', 'Edit');
  const save = (field, value) => { form(c, 'Reminder set')[field](ev(value)); form(c, 'Reminder set').onSubmit(submit); return form(c, 'Reminder set'); };
  let f = save('onWhen', '25:00');
  out.push(eq(f.error, '“25:00” is not a time. Use 14:00, mon, mon 09:00, tomorrow or +2h.', 'time error'), eq(f.whenInvalid, 'true', 'whenInvalid'), eq(f.textInvalid, 'false', 'textInvalid'));
  f = save('onWhen', '20 jan 09:00');
  out.push(eq(f.error, 'Pick a time within 30 days.', '30 days'));
  f = save('onText', '');
  out.push(eq(f.error, 'Write the text of the reminder.', 'empty text'), eq(f.textInvalid, 'true', 'textInvalid true'));
  out.push(eq(JSON.stringify(c.state.items), snap, 'item unchanged'), eq(cardOf(c, 'Reminder set').hasForm, true, 'form open'));
  return out;
});
ck('S5', () => {
  const c = SC.mk('repeat');
  press(c, 'Status set', 'Edit');
  const f0 = form(c, 'Status set');
  const out = [eq(f0.when, 'every weekday 08:30', 'when'), eq(f0.target, 'Acme Mobile', 'target'), eq(f0.hasText, false, 'hasText')];
  const save = (value) => { form(c, 'Status set').onWhen(ev(value)); form(c, 'Status set').onSubmit(submit); return form(c, 'Status set'); };
  out.push(eq(save('cron "0 6 1 * *"').error, 'This pattern has no single UTC pattern. Split it into two items, or pick another hour.', 'utc'));
  out.push(eq(save('cron "*/5 8 * * *"').error, 'The minute takes one number. An item runs at most once an hour.', 'minute'));
  out.push(eq(save('cron "0 9 31 2 *"').error, 'This pattern runs on no day in the next 30 days.', 'no day'));
  form(c, 'Status set').onWhen(ev('cron "30 9 * * 1-5"'));
  out.push(eq(texts(form(c, 'Status set')).join(' | '), 'every weekday 09:30 · 30 9 * * 1-5 | Next: Mon 7 Dec 09:30 · Tue 8 Dec 09:30 · Wed 9 Dec 09:30 | UTC pattern 30 2 * * 1-5', 'preview'));
  return out;
});
ck('S6', () => {
  const c = SC.mk('agent');
  press(c, 'Scheduled by Yumi', 'Edit');
  const f = form(c, 'Scheduled by Yumi');
  const out = [yes(f.facts.some((x) => x.text === 'Set by Yumi Sat 5 Dec 16:11'), 'facts ' + JSON.stringify(f.facts))];
  f.onWhen(ev('tue 09:00'));
  form(c, 'Scheduled by Yumi').onSubmit(submit);
  const card = cardOf(c, 'Scheduled by Yumi');
  out.push(eq(card.cardLines[0].text, 'Reminder · Tue 8 Dec 09:00', 'first line'), eq(card.receipt, 'Changed · 16:12', 'receipt'));
  return out;
});
ck('S7', () => {
  const c = SC.mk('list');
  const row = allRows(c).find((r) => /Check the passkey copy with Hoa/.test(r.text));
  buttonOf(row.buttons, 'Edit').fn();
  const after = allRows(c).find((r) => /Check the passkey copy with Hoa/.test(r.text) || r.hasForm);
  const rowNow = allRows(c).find((r) => r.hasForm);
  return [eq(!!rowNow && /Check the passkey copy with Hoa/.test(rowNow.form.text), true, 'list row form'), eq(turns(c).filter((t) => t.isCard).some((t) => t.hasForm), false, 'no card form')];
});
ck('S8', () => {
  const c = SC.mk('reminder');
  c.renderVals().onJump();
  const text = 'Reminder · “Review the LA7 exit gate result before the Monday sync” · Daily · since 09:00';
  const rowOf = () => c.renderVals().needRows.find((r) => r.text === text);
  const row = rowOf();
  const out = [yes(!turns(c).some((t) => t.isCard && t.cardAria === 'Reminder'), 'a fired Reminder card exists'), yes(!!row, 'needs row'), eq(row ? labels(row.buttons) : '', 'Done,Snooze to 14:00,Edit', 'buttons'), eq(c.renderVals().pillLabel, 'Needs you · 14', 'pill')];
  if (row) buttonOf(row.buttons, 'Done').fn();
  out.push(eq(rowOf().receipt, 'Done · 09:01', 'receipt'), eq(c.renderVals().pillLabel, 'Needs you · 13', 'pill after'));
  return out;
});
ck('S9', () => {
  const text = 'Reminder · “Review the LA7 exit gate result before the Monday sync” · Daily · since 09:00';
  const rowOf = (c) => c.renderVals().needRows.find((r) => r.text === text || r.hasForm);
  const edit = (c) => buttonOf(rowOf(c).buttons, 'Edit').fn();
  const c = SC.mk('reminder');
  c.renderVals().onJump();
  edit(c);
  rowOf(c).form.onWhen(ev('15:00'));
  rowOf(c).form.onSubmit(submit);
  const out = [eq(rowOf(c).receipt, 'Changed to Mon 7 Dec 15:00 · 09:01', 'receipt'), eq(c.state.items.i1.state, 'scheduled', 'state'), eq(c.state.items.i1.at, c.stamp(7, 15, 0), 'at'), eq(c.renderVals().pillLabel, 'Needs you · 13', 'pill')];
  const d = SC.mk('reminder');
  d.renderVals().onJump();
  edit(d);
  out.push(eq(rowOf(d).hasForm, true, 'form in the row'), eq(rowOf(d).form.preview[0].text, 'Due Mon 7 Dec 09:00. It waits in Needs you.', 'due preview'));
  rowOf(d).form.onText(ev('New text'));
  rowOf(d).form.onSubmit(submit);
  out.push(eq(d.state.items.i1.state, 'open', 'second state'), eq(d.state.items.i1.at, d.stamp(7, 9, 0), 'second due'), eq(d.state.items.i1.text, 'New text', 'second text'), eq(d.renderVals().pillLabel, 'Needs you · 14', 'second pill'), eq(turns(d).some((t) => t.isCard && t.cardAria === 'Reminder'), false, 'no card after edit'));
  return out;
});
ck('S10', () => {
  const c = SC.mk('reminder');
  c.renderVals().onJump();
  c.renderVals().onPill();
  const rows = c.renderVals().needRows;
  const line = rows.find((r) => r.text === 'Daily · 1 · Reminder 1');
  const text = 'Reminder · “Review the LA7 exit gate result before the Monday sync” · Daily · since 09:00';
  const row = rows.find((r) => r.text === text);
  const out = [yes(!!line, 'count line ' + JSON.stringify(rows.map((r) => r.text))), yes(!!row, 'row'), eq(row ? labels(row.buttons) : '', 'Done,Snooze to 14:00,Edit', 'row buttons'), yes(!turns(c).some((t) => t.isCard && t.cardAria === 'Reminder'), 'no fired Reminder card')];
  if (row) buttonOf(row.buttons, 'Done').fn();
  const after = c.renderVals().needRows.find((r) => r.text === text);
  out.push(eq(after && after.receipt, 'Done · 09:01', 'row receipt'), yes(!turns(c).some((t) => t.isCard && t.cardAria === 'Reminder'), 'no card after the decision'));
  return out;
});
ck('S11', () => {
  const d = SC.mk('day');
  d.renderVals().onJump();
  const l = SC.mk('late');
  l.renderVals().onJump();
  return [eq(d.renderVals().pillLabel, 'Needs you · 13', 'day'), eq(l.renderVals().pillLabel, 'Needs you · 15', 'late')];
});
ck('S12', () => {
  const c = SC.mk('reminder');
  SC.type(c, '/schedule every day 09:00 Stand-up notes');
  c.renderVals().onJump();
  const occs = Object.values(c.state.occs).filter((o) => o.itemId === 'i2' && c.occIsOpen(c.state, o));
  const row = allRows(c).find((r) => /^Sun 6 Dec 09:00 · Reminder/.test(r.text));
  return [eq(occs.length, 1, 'open occs'), eq(row && row.receipt, 'Next run posted · Mon 7 Dec 09:00', 'row receipt'), eq(c.renderVals().pillLabel, 'Needs you · 15', 'pill')];
});
ck('S13', () => {
  const NAV = require('./lens/h_nav.js');
  const c = NAV.mount('SlashSchedule.dc.html');
  NAV.type(c, '/schedule');
  NAV.click(c, 'Edit');
  const forms = NAV.find(c, (n) => n.tag === 'form' && n.attrs['data-form'] === 'schedule-edit');
  const form = forms[0];
  const inside = (pred) => (form ? NAV.all(form, pred) : []);
  const sources = ['SlashSchedule.dc.html', 'ScheduleEditForm.dc.html'].map((f) => fs.readFileSync(dir + f, 'utf8')).join('\n');
  return [yes(!/Editing the /.test(sources), 'Editing the text'), yes(!/submitEdit/.test(sources), 'submitEdit'), eq(forms.length, 1, 'rendered edit forms'),
    yes(!!form && /^Edit the /.test(form.attrs['aria-label']), 'form aria-label'), yes(!!form && form.attrs.role !== 'group', 'role group on form'),
    yes(inside((n) => n.attrs['aria-live'] === 'polite').length === 1, 'aria-live'), yes(inside((n) => n.tag === 'input' && n.attrs['aria-invalid'] !== undefined).length >= 2, 'aria-invalid')];
});
ck('S14', () => {
  const c = SC.mk('day');
  c.renderVals().onJump();
  const rows = allRows(c).filter((r) => r.turn.groupsAria === 'Today').map((r) => r.text);
  const all = allRows(c).filter((r) => r.turn.groupsAria === 'Today');
  const list = turns(c);
  const at = list.findIndex((t) => t.isCard && t.cardAria === 'Summary');
  const next = list[at + 1];
  const html = fs.readFileSync(dir + 'SlashSchedule.dc.html', 'utf8');
  return [
    yes(rows.includes('08:30 · Status · Acme Mobile · posted below'), 'status row ' + JSON.stringify(rows)),
    yes(rows.includes('09:00 · Reminder · “Review the LA7 exit gate result before the Monday sync” · due · in Needs you'), 'reminder row'),
    yes(rows.includes('09:00 · Resume Crash list screen · Acme Mobile › Crash triage · Resumed'), 'act row'),
    yes(all.length > 0 && all.every((r) => r.buttons.length === 0), 'rows hold no button'),
    yes(!!next && next.isCard && next.cardAria === 'Status', 'status card after summary'),
    eq(next && next.senderRest, '10:12 · scheduled status · Acme Mobile', 'sender rest'),
    eq(next && next.hasCmd, false, 'no cmd'),
    yes(!list.some((t) => t.isCard && t.cardAria === 'Reminder'), 'no fired Reminder card'),
    yes(!JSON.stringify(c.renderVals().turns).includes('Show status') && !/Show status/.test(html.replace(/showStatus/g, '')), 'no Show status button')
  ];
});
ck('N1', () => {
  const c = SC.mk('late');
  c.renderVals().onJump();
  const texts = c.needRows(true, c.state, null).map((r) => r.text);
  return [yes(texts.includes('Acme Mobile · 4 · Crash triage 3, iOS release train 1'), 'act in Acme Mobile ' + texts.join(' // ')), yes(texts.includes('Daily · 1 · Reminder 1'), 'Daily line holds reminders only ' + texts.join(' // '))];
});
ck('S15', () => {
  const c = SC.mk('late');
  c.renderVals().onJump();
  SC.type(c, '/schedule');
  const row = allRows(c).find((r) => r.group === 'Open' && /Resume Crash list screen/.test(r.text));
  return [eq(row ? labels(row.buttons) : '', 'Run now,Cancel', 'buttons')];
});

const page = H.load('SchedulePage.dc.html');
const pageTree = H.parse(page.tpl);
const pageMk = (key) => { const c = new page.C({}); c.pickPreview(key); return c; };
const pageRows = (c) => c.renderVals().groups.flatMap((g) => g.rows);
const pageView = (c, tag) => H.check(c, pageTree, tag || 'page', missAll, stats);
const rowOf = (c, id) => pageRows(c).find((r) => r.domId === 'item-' + id);
ck('P0', () => {
  const c = pageMk('busy');
  const v = pageView(c, 'busy');
  const tab = (key) => v.tabs.find((t) => t.id === 'tab-' + key).label;
  const byWhat = (w) => v.ended.find((e) => e.what === w);
  return [yes(!v.groups.some((g) => g.title === 'Open'), 'Open group present'), eq(tab('ongoing'), 'Ongoing · 11', 'ongoing'), eq(tab('completed'), 'Completed · 7', 'completed'),
    eq(v.ended.map((e) => e.stateLabel).join(), 'Canceled,Done,Done,Done,Done,Posted,Canceled', 'chips'),
    eq(byWhat('Resume Crash list screen') && byWhat('Resume Crash list screen').reason, 'Crash list screen is Executing, not Paused.', 'list reason'),
    eq(byWhat('Resume Crash detail screen') && byWhat('Resume Crash detail screen').reason, 'KanthorD was not running at 07:30. It started at 07:50.', 'detail reason')];
});
ck('P1', () => {
  const c = pageMk('morning');
  const edit = buttonOf(rowOf(c, 'r4').buttons, 'Edit');
  const out = [yes(!!edit && edit.isButton === true, 'Edit is a button')];
  if (edit) edit.fn();
  const r = rowOf(c, 'r4');
  out.push(eq(r.hasForm, true, 'hasForm'), eq(r.form.when, 'mon 09:00', 'when'));
  pageView(c, 'p1');
  return out;
});
ck('P2', () => {
  const c = pageMk('morning');
  buttonOf(rowOf(c, 'r4').buttons, 'Edit').fn();
  rowOf(c, 'r4').form.onWhen(ev('mon 11:00'));
  rowOf(c, 'r4').form.onSubmit(submit);
  const r = rowOf(c, 'r4');
  return [eq(r.whenMain, 'Mon 7 Dec 11:00', 'whenMain'), eq(r.receipt.text, 'Changed · 09:13', 'receipt')];
});
ck('P3', () => {
  const c = pageMk('morning');
  buttonOf(rowOf(c, 'r2').buttons, 'Edit').fn();
  rowOf(c, 'r2').form.onWhen(ev('19:00'));
  rowOf(c, 'r2').form.onFire();
  rowOf(c, 'r2').form.onSubmit(submit);
  const item = () => c.state.items.find((i) => i.id === 'r2');
  const out = [eq(rowOf(c, 'r2').form.error, 'This item changed while you edited it. Check the values and save again.', 'error'), eq(item().state, 'open', 'open'), eq(c.renderVals().clockLabel, 'now Sat 5 Dec 18:00', 'clock')];
  rowOf(c, 'r2').form.onSubmit(submit);
  out.push(eq(item().state, 'scheduled', 'scheduled'), eq(item().at, c.stamp(5, 19, 0), 'at'), eq(rowOf(c, 'r2').receipt.text, 'Changed to Sat 5 Dec 19:00 · 18:01', 'receipt'));
  pageView(c, 'p3');
  return out;
});
ck('P4', () => {
  const c = pageMk('morning');
  return [eq(labels(rowOf(c, 'r1').buttons), 'Done,Snooze to 14:00,Edit', 'r1'), eq(labels(rowOf(c, 'r6').buttons), 'Done,Edit,Turn off,Cancel', 'r6')];
});

const main = H.load('Main.dc.html');
const needsOf = (v) => v.dailyStatus.comps.find((c) => c.isNeeds);
const mainRows = (v) => needsOf(v).sections.flatMap((s) => s.rows.map((r) => Object.assign({ section: s.title }, r)));
const openAll = (board, inst) => {
  for (let i = 0; i < 30; i++) {
    const r = render(board, inst);
    const h = r.headings.find((x) => x.tag === 'h3' && x.btns && x.btns.length === 1 && x.btns[0].expanded === 'false');
    if (!h) return r;
    h.btns[0].fn();
  }
  return render(board, inst);
};
const sectionOf = (r, head) => r.sections.filter((s) => s.first.startsWith(head)).pop();
ck('M1', () => {
  const c = new main.C({});
  c.renderVals().dailyStatus.comps.find((x) => x.isNeeds).onShowAll();
  const v = c.renderVals();
  const rows = mainRows(v);
  const holds = rows.filter((r) => r.section === 'Holds nothing');
  const r = render(main, c);
  const pill = r.links.find((l) => /Needs you · 17/.test(l.text));
  return [eq(v.openCount, 17, 'openCount'), eq(needsOf(v).heading, 'Needs you · 17', 'heading'),
    eq(holds.filter((x) => x.badge === 'Reminder').length, 2, 'reminder rows'), eq(holds.filter((x) => x.badge === 'Not run · scheduled act').length, 1, 'act row'),
    yes(['needs-sr1', 'needs-sr6', 'needs-sm1'].every((id) => rows.some((x) => x.domId === id)) || ['needs-sr1', 'needs-sr6', 'needs-sm1'].every((id) => r.ids.includes(id)), 'row ids'),
    yes(!!pill && pill.href === '#needs-you', 'pill links to #needs-you')];
});
ck('M2', () => {
  const c = new main.C({});
  needsOf(c.renderVals()).onShowAll();
  const row = () => mainRows(c.renderVals()).find((x) => x.domId === 'needs-sr1');
  buttonOf(row().acts, 'Done').fn();
  const v2 = c.renderVals();
  const out = [eq(row().isDone, true, 'row done'), eq(row().receipt, 'Done · 09:13', 'row receipt'), eq(v2.openCount, 16, 'openCount')];
  const html = main.tpl;
  out.push(yes(!/<section aria-label="Reminder"/.test(html) && !/reminderCard|reminderButtons|reminder<\/div>/.test(html) && !/09:00 · reminder/.test(html), 'a fired Reminder card exists in the Main template'));
  out.push(yes(!Object.keys(v2).some((k) => /^reminder/.test(k)), 'the Main values still hold a fired card'));
  return out;
});
ck('M3', () => {
  const c = new main.C({});
  const v = c.renderVals();
  needsOf(v).onShowAll();
  const row = mainRows(c.renderVals()).find((x) => x.domId === 'needs-sr1');
  const r = openAll(main, c);
  const today = sectionOf(r, 'Schedule · 4');
  const NAV = require('./lens/h_nav.js');
  const nc = NAV.mount('Main.dc.html');
  if (!needsOf(nc.renderVals()).open) needsOf(nc.renderVals()).toggle();
  needsOf(nc.renderVals()).onShowAll();
  mainRows(nc.renderVals()).find((x) => x.domId === 'needs-sr1').focus();
  const li = NAV.find(nc, (n) => n.attrs.role === 'listitem' && n.attrs.id === 'needs-sr1')[0];
  const chatLink = li ? NAV.all(li, (n) => n.tag === 'a').map((x) => x.node.attrs) : [];
  return [eq(row ? row.acts.map((b) => b.label).join() : '', 'Done,Snooze to 14:00,Edit,Open the chat', 'row acts'),
    yes(!!row && row.acts.find((b) => b.label === 'Edit').isToggle === true, 'Edit is a toggle button'),
    yes(chatLink.some((a) => a['data-nav'] === 'chat'), 'chat link data-nav'),
    yes(!!today && today.text.includes('07:30 · Resume Crash detail screen · Not run · in Needs you') && today.text.includes('09:00 · Reminder · “Reply to the Bakery client about the footer copy”') && !today.text.includes('footer copy” · due') && today.text.includes('Fri 4 Dec 08:45 · Reminder · “Check the LA7 run in Worker V3 build” · due · in Needs you'), 'today lines'),
    yes(!!today && today.buttons.filter((b) => b.text !== 'Schedule · 4').length === 0, 'today holds no act button')];
});

ck('M3b', () => {
  const c = new main.C({});
  needsOf(c.renderVals()).onShowAll();
  const rowOf = () => mainRows(c.renderVals()).find((x) => x.domId === 'needs-sr6');
  const acts = rowOf().acts.map((b) => b.label).join();
  rowOf().acts.find((b) => b.label === 'Edit').fn();
  const r = rowOf();
  const out = [eq(acts, 'Done,Snooze to 14:00,Edit,Open the chat', 'sr6 acts'), eq(r.hasForm, true, 'sr6 form in the row'), eq(r.form.when, 'every weekday 08:45', 'sr6 when'),
    eq(r.form.preview[0].text, 'every weekday 08:45 · 45 8 * * 1-5', 'sr6 repeat preview')];
  r.form.onWhen(ev('every weekday 09:15'));
  rowOf().form.onSubmit(submit);
  out.push(eq(rowOf().isDone, true, 'sr6 changed row closes'), eq(rowOf().receipt.startsWith('Changed to '), true, 'sr6 receipt'), eq(mainRows(c.renderVals()).find((x) => x.domId === 'needs-sr1').hasForm, false, 'sr1 form stays closed'));
  return out;
});
ck('M4', () => {
  const c = new main.C({});
  needsOf(c.renderVals()).onShowAll();
  const rowOf = () => mainRows(c.renderVals()).find((x) => x.domId === 'needs-sr1');
  rowOf().acts.find((b) => b.label === 'Edit').fn();
  const r = rowOf();
  const out = [eq(r.hasForm, true, 'form in the row'), eq(r.form.preview[0].text, 'Due Sat 5 Dec 09:00. It waits in Needs you.', 'main due preview'), eq(r.form.when, '09:00', 'when')];
  r.form.onWhen(ev('15:00'));
  rowOf().form.onSubmit(submit);
  out.push(eq(rowOf().isDone, true, 'changed row closes'), eq(rowOf().receipt, 'Changed to Sat 5 Dec 15:00 · 09:13', 'receipt'), eq(c.renderVals().openCount, 16, 'openCount'));
  const d = new main.C({});
  needsOf(d.renderVals()).onShowAll();
  const rd = () => mainRows(d.renderVals()).find((x) => x.domId === 'needs-sr1');
  rd().acts.find((b) => b.label === 'Edit').fn();
  rd().form.onText(ev('New text'));
  rd().form.onSubmit(submit);
  out.push(eq(rd().isDone, false, 'text change keeps the row open'), eq(rd().title, '“New text”', 'text'), eq(rd().hasForm, false, 'form closed'));
  return out;
});

const da = H.load('DailyAgents.dc.html');
const daTree = H.parse(da.tpl);
ck('A1', () => {
  const c = new da.C({});
  c.setState(c.seed('approvals'));
  let v = H.check(c, daTree, 'da', missAll, stats);
  const sched = v.thread.find((t) => t.isSched);
  const edit = sched.scheduleCard.buttons.find((b) => b.label === 'Edit');
  const out = [yes(!!edit && edit.isButton === true && !edit.isLink, 'Edit is a button')];
  if (edit) edit.fn();
  v = H.check(c, daTree, 'da edit', missAll, stats);
  const after = v.thread.find((t) => t.isSched);
  out.push(eq(after.scheduleCard.hasForm, true, 'hasForm'), eq(after.scheduleCard.form.when, 'mon 09:00', 'when'));
  return out;
});

const cmpB = H.load('Components.dc.html');
ck('K1', () => {
  const v = new cmpB.C({ scope: 'daily' }).renderVals();
  const names = v.items.map((i) => i.name);
  const needs = v.items.find((i) => i.name === 'Needs you');
  return [yes(names.includes('Schedule item form') && names.includes('Fired schedule item'), 'items ' + names.length), yes(v.items.find((i) => i.name === 'Fired schedule item').purpose.includes('posts no message'), 'fired item posts no message'), yes(needs && needs.purpose.includes('read from the engine and the schedule'), 'needs purpose')];
});
ck('K2', () => {
  const t = JSON.parse(fs.readFileSync(dir + 'canvas.json', 'utf8')).notes.s1.text;
  return ['Edit opens one form in the card or the row', 'read from the engine and the schedule', 'A Daily Reminder has no project and shows under the filter All. An act shows under the project of its target.', 'A Reminder at its due time posts no message. Its row in Needs you offers Done, Snooze and Edit, and Edit opens the form in the row.'].map((s) => yes(t.includes(s), 'canvas ' + s));
});
ck('K3', () => {
  const boards = [['SlashSchedule', H.load('SlashSchedule.dc.html')], ['SchedulePage', page], ['DailyAgents', da], ['Main', main]];
  const out = [];
  for (const m of ['parseWhen', 'parseCronWhen', 'whenError']) {
    const srcs = boards.map(([n, b]) => b.C.prototype[m] && b.C.prototype[m].toString());
    out.push(yes(srcs.every((s) => s && s === srcs[0]), m + ' differs across boards'));
  }
  for (const [n, b] of boards) {
    let r;
    try { const c = new b.C({}); r = c.parseWhen(['every', 'weekday', '08:30'], c.base + 16 * c.hour); } catch (e) { r = { error: e.message }; }
    out.push(yes(r && r.ok === true, n + ' parseWhen ' + JSON.stringify(r)));
  }
  return out;
});

unresolved.forEach((x) => missAll.add('main: ' + x));
const slashMissing = RUN.missing.size;
console.log('edit-due fails ' + fails + ' passes ' + passes + ' missing ' + (missAll.size + slashMissing));
if (missAll.size || slashMissing) console.log(JSON.stringify([...missAll, ...RUN.missing].slice(0, 6)));
process.exit(fails || missAll.size || slashMissing ? 1 : 0);
