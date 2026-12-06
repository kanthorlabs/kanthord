const fs = require('fs');
const H = require('./h_core.js');
const dir = process.env.KD_DIR || require('path').join(__dirname, '.') + '/kd-ui/project/';
global.setTimeout = (fn) => { try { fn(); } catch (e) {} return 0; };
global.clearTimeout = () => {};

const cover = { renders: 0, holes: 0, live: 0, items: 0 };
let fails = 0, passes = 0;
process.on('exit', () => {
  console.log('[gallery] renders=' + cover.renders + ' holes=' + cover.holes + ' items=' + cover.items + ' live=' + cover.live);
  console.log('passes', passes, 'fails', fails);
  if (fails && !process.exitCode) process.exitCode = 1;
});
const check = (id, cond, msg) => { if (cond) { passes++; console.log('PASS', id); } else { fails++; console.log('FAIL', id, '-', msg); } };
const safe = (id, fn) => { try { fn(); } catch (e) { fails++; console.log('FAIL', id, '- threw', e.message); } };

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
  const out = { articles: [], ids: [] };
  const walk = (n, scope, ctx, depth) => {
    const article = ctx.article;
    if (n.text !== undefined) {
      const t = fill(n.text, scope).replace(/\s+/g, ' ').trim();
      if (t && article) { article.text.push(t); if (ctx.title) article.title.push(t); if (ctx.left && depth === 0) article.leftText.push(t); }
      return;
    }
    if (n.tag === 'sc-if') { if (hole(n.attrs, 'value', scope)) n.kids.forEach((k) => walk(k, scope, ctx, depth)); return; }
    if (n.tag === 'sc-for') { const l = hole(n.attrs, 'list', scope) || []; const as = attr(n.attrs, 'as'); l.forEach((it) => n.kids.forEach((k) => walk(k, { ...scope, [as]: it }, ctx, depth))); return; }
    if (n.tag === 'dc-import') {
      const name = attr(n.attrs, 'name');
      if (article) article.raw.push({ name, depth });
      const e = H.expandImport(n, scope, { report: true });
      if (e) { if (article) article.expanded.push({ name: e.name, depth }); e.tree.kids.forEach((k) => walk(k, e.scope, ctx, depth + 1)); }
      return;
    }
    let next = ctx.top ? { article: ctx.article } : ctx;
    if (n.tag === 'article' && depth === 0) { const rec = { text: [], title: [], raw: [], expanded: [], sampleBlocks: 0, leftText: [], cols: 0 }; out.articles.push(rec); next = { article: rec, top: true }; }
    if (ctx.top && n.tag === 'div') { article.cols++; next = { article, left: article.cols === 1 }; }
    if (n.tag === 'h2' && article && depth === 0) next = { article, title: true };
    if (article && depth === 0 && n.tag === 'div' && /white-space:pre-line/.test(n.attrs || '')) article.sampleBlocks++;
    if (n.attrs) { const id = hole(n.attrs, 'id', scope); if (id) out.ids.push(String(id)); }
    n.kids.forEach((k) => walk(k, scope, next, depth));
  };
  walk(tree, v, {}, 0);
  out.articles.forEach((a) => { a.name = a.title.join(' '); a.body = a.text.join('\n'); });
  return out;
}

const EXPECT = {
  'Status group': ['StatusGroup'],
  'Schedule': ['StatusBlock'],
  'Needs you': ['StatusBlock'],
  'Nodes': ['StatusBlock'],
  'Node': ['StatusBlock'],
  'Schedule item form': ['ScheduleEditForm'],
  'Fired schedule item': ['NeedsRow'],
  'Needs you approval row': ['NeedsRow'],
  'Inbox item': ['NeedsRow'],
  'Progress': ['ProgressCard'],
  'Receipt': ['Receipt'],
  'Sender rule': ['SenderLine', 'StateFooter'],
  'Stat': ['StatTile'],
  'Page link': ['PageLink'],
  'Evidence': ['EvidenceCard'],
  'Handoff': ['HandoffCard'],
  'Handoff to an agent': ['HandoffCard'],
  'Agent result card': ['ResultCard'],
  'Agent approval card': ['ApprovalCard'],
  'Approval card': ['ApprovalCard'],
  'Agent schedule card': ['ScheduleCard'],
  'Empty agent picker row': ['HandoffPicker'],
  'Agent chip': ['AgentStrip'],
  'Agent popover': ['AgentChip'],
  'Day summary': ['DaySummary'],
  'Diary entry': ['DiaryEntry'],
  'Action': ['ItemCard'],
  'Escalation': ['ItemCard'],
  'Mirrored action item': ['ItemCard', 'SenderLine'],
  'Chat breadcrumb': ['ChatHeader'],
  'Question': ['QuestionCard'],
  'Plan draft': ['PlanDraft'],
  'Apply card': ['ApplyCard'],
  'Resource request': ['ResourceRequest'],
  'Session summary': ['SessionSummary'],
  'Resume brief': ['ResumeBrief'],
  'Resource panel': ['ResourcePanel'],
  'Capacity': ['CapacityTable'],
  'External thread': ['ExternalThread'],
  'Invite': ['InviteCard'],
  'Members': ['MemberList']
};
const SIGNATURES = {
  ScheduleEditForm: 'data-form="schedule-edit"',
  StatusGroup: '<section aria-label="{{ group.aria }}"',
  StatusBlock: 'aria-controls="{{ c.bodyId }}"',
  NeedsRow: 'role="listitem" id="{{ r.domId }}"',
  EvidenceCard: '<section aria-label="{{ ev.aria }}"',
  PlanDraft: 'aria-label="Plan draft"',
  ApplyCard: 'aria-label="Apply card"',
  ResourcePanel: 'aria-label="Resources of this chat"',
  ResourceRequest: 'aria-label="Resource request"',
  SessionSummary: 'aria-label="Session summary"',
  ResumeBrief: 'aria-label="Changes since the last visit"',
  ItemCard: '<strong>Recommended:</strong>',
  CapacityTable: 'aria-label="Team capacity"',
  ExternalThread: 'aria-label="External thread"',
  InviteCard: 'aria-label="Invite"',
  MemberList: 'aria-label="Members"',
  SenderLine: '<strong>{{ sender.agent }}</strong>',
  StateFooter: 'From KanthorD state at {{ footer.at }}',
  ChatHeader: '<sc-for list="{{ h.crumbs }}"'
};
const DAILY_AGENTS = 'DailyAgents.dc.html';
const DAILY_HANDOFF = 'DailyHandoff.dc.html';
const DAILY_DAY = 'DailyDay.dc.html';
const PLAN = 'Plan.dc.html';
const MISSION_CHAT = 'MissionChat.dc.html';
const PLAN_FRESH = 'PlanFresh.dc.html';
const PLAN_RESUME = 'PlanResume.dc.html';
const TEAM = 'Team.dc.html';
const INVITE = 'Invite.dc.html';
const AGENT_SESSION = 'AgentSession.dc.html';
const SCHEDULE_PAGE = 'SchedulePage.dc.html';
const SLASH_STATUS = 'SlashStatus.dc.html';
const SLASH_SCHEDULE = 'SlashSchedule.dc.html';
const SLASH_PLAN = 'SlashPlan.dc.html';
const STRIP_BOARDS = [SLASH_SCHEDULE, SLASH_STATUS, SLASH_PLAN];
const BOARD_LITERALS = {
  EvidenceCard: [{ literal: 'aria-label="Research evidence"' }],
  SenderLine: [{ literal: '<strong', boards: [AGENT_SESSION] }, { literal: '</strong> · 16:', boards: [MISSION_CHAT] }, { literal: '</strong> · {{', boards: [MISSION_CHAT] }, { literal: '<strong style="color:#1d2421">Reviewer', boards: [MISSION_CHAT] }],
  StateFooter: [{ literal: 'From KanthorD state at', boards: [AGENT_SESSION, MISSION_CHAT] }],
  HandoffCard: [{ literal: 'aria-label="Handoff"', boards: [DAILY_HANDOFF, DAILY_AGENTS, MISSION_CHAT] }, { literal: 'aria-label="Handoff from Daily"', boards: [PLAN_FRESH] }],
  ResultCard: [{ literal: 'aria-label="Result"', boards: [DAILY_HANDOFF, DAILY_AGENTS, MISSION_CHAT] }],
  ChatHeader: [{ literal: 'aria-label="Breadcrumb"', boards: [PLAN, PLAN_FRESH, PLAN_RESUME, TEAM, INVITE, MISSION_CHAT, AGENT_SESSION] }],
  Receipt: [{ literal: 'role="status"', boards: [SCHEDULE_PAGE] }, { literal: '.receiptId', boards: [SLASH_SCHEDULE] }, { literal: '.receipt }}', boards: [SLASH_SCHEDULE] }, { literal: 'receiptData.', boards: [SLASH_SCHEDULE] }],
  QuestionCard: [{ literal: 'One fact first', boards: [PLAN] }, { literal: 'aria-label="Choice"', boards: [SLASH_STATUS, SLASH_SCHEDULE] }],
  ItemCard: [{ literal: 'aria-label="Escalation"', boards: [INVITE] }],
  HandoffPicker: [{ literal: 'data-popup="true" role="group" aria-label="Hand off to"', boards: [DAILY_HANDOFF, DAILY_AGENTS] }],
  AgentStrip: [{ literal: 'aria-label="Agents"', boards: [DAILY_AGENTS, DAILY_HANDOFF, MISSION_CHAT, ...STRIP_BOARDS] }, { literal: 'role="group" aria-label="{{', boards: STRIP_BOARDS }],
  AgentChip: [{ literal: 'data-popup="true"', boards: [DAILY_HANDOFF, AGENT_SESSION] }, { literal: 'aria-label="Confirm a fresh context"', boards: [DAILY_AGENTS, DAILY_HANDOFF, ...STRIP_BOARDS] }, { literal: 'Start a fresh context', boards: STRIP_BOARDS }, { literal: 'aria-controls="sessionpop"', boards: [AGENT_SESSION] }, { literal: 'aria-controls="{{ k.popId }}"', boards: [MISSION_CHAT] }, { literal: 'aria-controls="repop"', boards: [DAILY_HANDOFF] }, { literal: 'aria-label="Reviewer · re@1"', boards: [DAILY_HANDOFF] }],
  ApprovalCard: [{ literal: 'aria-label="Approval"', boards: [DAILY_AGENTS, MISSION_CHAT] }, { literal: 'aria-label="Action"', boards: [DAILY_DAY] }, { literal: 'Approve this act?', boards: [MISSION_CHAT] }],
  ScheduleCard: [{ literal: 'aria-label="Schedule item"', boards: [DAILY_AGENTS] }],
  DaySummary: [{ literal: 'aria-label="Summary of the day"', boards: [DAILY_DAY] }]
};
const PER_SCOPE = { shared: 6, daily: 21, planning: 8, team: 5 };
const MUTED = /#5d6963|#3c4641|#b9c4bd|opacity\s*:\s*(?:0?\.\d+|0|\d{1,2}%)\s*[;"']|(?:^|[;"'\s])color\s*:\s*(?:rgba|hsla)\([^)]*,\s*0?\.\d+\s*\)/i;

const gallery = H.load('Components.dc.html');
const make = (scope) => new gallery.C(scope ? { scope } : {});

safe('G1', () => {
  const v = make().renderVals();
  const r = render(gallery, make());
  cover.items += r.articles.length;
  check('G1a', v.items.length === 40 && r.articles.length === 40, 'scope all lists ' + v.items.length + ' items and renders ' + r.articles.length + ' articles, not 40');
  const counts = Object.keys(PER_SCOPE).map((s) => {
    const items = make(s).renderVals().items.length;
    const articles = render(gallery, make(s)).articles.length;
    return s + ' ' + items + '/' + articles;
  });
  check('G1b', Object.keys(PER_SCOPE).every((s, i) => counts[i] === s + ' ' + PER_SCOPE[s] + '/' + PER_SCOPE[s]), 'items per scope: ' + counts.join(', '));
  const names = r.articles.map((a) => a.name);
  check('G1c', new Set(names).size === names.length && names.every((n) => n) && JSON.stringify(names) === JSON.stringify(v.sections.flatMap((s) => s.items.map((i) => i.name))), 'article names are not unique, empty or in section order');
});

safe('G2', () => {
  const r = render(gallery, make());
  const dup = r.ids.filter((id, i) => r.ids.indexOf(id) !== i);
  check('G2', dup.length === 0, 'duplicate ids on scope all: ' + [...new Set(dup)].join(', '));
});

safe('G3', () => {
  const r = render(gallery, make());
  const bad = [];
  r.articles.forEach((a) => {
    const want = (EXPECT[a.name] || []).slice().sort().join();
    const top = a.expanded.filter((e) => e.depth === 0).map((e) => e.name).sort().join();
    const raw = a.raw.filter((e) => e.depth === 0).map((e) => e.name).sort().join();
    if (want !== top) bad.push(a.name + ' expands [' + top + '], expected [' + want + ']');
    else if (raw !== top) bad.push(a.name + ' imports [' + raw + '] but expands [' + top + ']');
    else if (top) cover.live += top.split(',').length;
  });
  check('G3', bad.length === 0, bad.join('; '));
  const flags = make().renderVals().items.filter((i) => i.live !== !!EXPECT[i.name]).map((i) => i.name);
  check('G3b', flags.length === 0, 'live flag differs from the mapping on: ' + flags.join(', '));
});

safe('G4', () => {
  const r = render(gallery, make());
  const bad = r.articles.filter((a) => a.leftText.length).map((a) => a.name + ': ' + a.leftText.join(' | '));
  const probe = render({ ...gallery, tpl: gallery.tpl.replace('<sc-if value="{{ c.is.ScheduleEditForm }}"', '<div>x</div><sc-if value="{{ c.is.ScheduleEditForm }}"') }, make());
  const blind = probe.articles.filter((a) => a.leftText.join() !== 'x').length;
  const leftover = /white-space:pre-line|notLive|c\.sample\b/.test(gallery.tpl);
  check('G4', bad.length === 0 && blind === 0 && probe.articles.length === 40 && r.articles.length === 40 && !leftover, 'left column text: ' + bad.slice(0, 3).join('; ') + '; detector misses the injected text on ' + blind + ' entries; sample branch left in template: ' + leftover);
});

safe('G5', () => {
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.dc.html'));
  const texts = Object.fromEntries(files.map((f) => [f, fs.readFileSync(dir + f, 'utf8')]));
  const bad = [];
  Object.entries(SIGNATURES).forEach(([name, sig]) => {
    const holders = files.filter((f) => texts[f].includes(sig));
    if (holders.length !== 1 || holders[0] !== name + '.dc.html') bad.push(name + ' signature in [' + holders.join(', ') + ']');
  });
  const templateOf = (text) => text.split('<script type="text/x-dc"')[0];
  Object.entries(BOARD_LITERALS).forEach(([name, list]) => list.forEach(({ literal, boards }) => {
    const holders = (boards || files).filter((f) => texts[f] !== undefined && templateOf(texts[f]).includes(literal));
    if (holders.length) bad.push(name + ' board literal in [' + holders.join(', ') + ']');
  }));
  check('G5', bad.length === 0, 'signature markup outside its component file: ' + bad.join('; '));
});

safe('G6', () => {
  const files = ['Components.dc.html'].concat(H.library().map((n) => n + '.dc.html').filter((f) => fs.existsSync(dir + f)));
  const bad = files.filter((f) => MUTED.test(fs.readFileSync(dir + f, 'utf8')));
  check('G6', bad.length === 0, 'muted tone in: ' + bad.join(', '));
});
