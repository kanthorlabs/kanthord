const fs = require('fs'); const cp = require('child_process');
const dir = require('path').join(__dirname, '..') + '/kd-ui/project/';
const files = ['Main','DailyDay','DailyHandoff','DailyAgents','SlashStatus','SlashPlan','SlashSchedule','SchedulePage','MissionChat','Plan','PlanFresh','PlanResume','Team','Invite','AgentSession','Diary','Components','ScheduleEditForm','NeedsRow','StatusBlock','StatusGroup','ProgressCard','Receipt','StateFooter','SenderLine','StatTile','PageLink','EvidenceCard','HandoffCard','ResultCard','ApprovalCard','ScheduleCard','HandoffPicker','AgentChip','AgentStrip','DaySummary','DiaryEntry','ChatHeader','ItemCard','QuestionCard','PlanDraft','ApplyCard','ResourceRequest','SessionSummary','ResumeBrief','ResourcePanel','CapacityTable','ExternalThread','InviteCard','MemberList'].map((f) => f + '.dc.html');
let bad = 0; const fail = (f, m) => { bad++; console.log('FAIL', f, m); };
const opNames = /\b(mission|project|workbench|scheduler|tracking)\.[a-z_]+(\.[a-z_]+)+\b|\bmission\.[a-z.]+/;
for (const f of files) {
  const h = fs.readFileSync(dir + f, 'utf8');
  const sm = /<script type="text\/x-dc" data-dc-script[^>]*>([\s\S]*?)<\/script>/.exec(h);
  fs.writeFileSync(require('path').join(__dirname, '..') + '/builderb/_s.js', sm[1].replace(/^class Component extends DCLogic/, 'class DCLogic{}\nclass Component extends DCLogic'));
  try { cp.execFileSync('node', ['--check', require('path').join(__dirname, '..') + '/builderb/_s.js']); } catch (e) { fail(f, 'node --check'); }
  const tpl = /<x-dc>([\s\S]*?)<\/x-dc>/.exec(h)[1];
  const btns = tpl.match(/<button\b[^>]*>/g) || [];
  btns.forEach((b) => { if (!/\btype="(button|submit)"/.test(b)) fail(f, 'button type ' + b.slice(0, 60)); });
  for (const t of ['sc-for', 'sc-if', 'div', 'section', 'main', 'aside', 'span', 'button', 'form', 'table', 'tr', 'td', 'a', 'nav', 'header']) {
    const o = (tpl.match(new RegExp('<' + t + '\\b', 'g')) || []).length, c = (tpl.match(new RegExp('</' + t + '>', 'g')) || []).length;
    if (o !== c) fail(f, 'tag count ' + t + ' ' + o + '/' + c);
  }
  (tpl.match(/<sc-for\b[^>]*>/g) || []).forEach((t) => { if (!/hint-placeholder-count=/.test(t)) fail(f, 'sc-for hint ' + t.slice(0, 60)); });
  (tpl.match(/<sc-if\b[^>]*>/g) || []).forEach((t) => { if (!/hint-placeholder-val=/.test(t)) fail(f, 'sc-if hint ' + t.slice(0, 60)); });
  if (/<!--/.test(h)) fail(f, 'html comment');
  if (/(^|[^:"'\\])\/\/[^\n]*|\/\*[\s\S]*?\*\//.test(sm[1].replace(/https?:\/\/\S+/g, ''))) fail(f, 'js comment?');
  if (/innerHTML/.test(h)) fail(f, 'innerHTML');
  if (/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{1F000}-\u{1F2FF}]/u.test(h.replace(/[■□▲▪→›·…“”–↔]/g, ''))) fail(f, 'emoji');
  const visible = h.replace(/href="[^"]*"/g, '').replace(/<title>[\s\S]*?<\/title>/, '').replace(/<\/?[a-z][^>]*>/g, ' ');
  const m1 = visible.match(/.{0,30}\b[Mm]ission\b.{0,30}/g); if (m1) fail(f, 'mission: ' + m1.slice(0, 3).join(' | '));
  const m2 = visible.match(/.{0,30}\b[Cc]laim\w*.{0,30}/g); if (m2) fail(f, 'claim: ' + m2.slice(0, 3).join(' | '));
  const m3 = visible.match(/.{0,30}(mission\.|import\.preview|import\.apply|node\.update|\.bindingSet|\.unblock|\.retire\b).{0,30}/g); if (m3) fail(f, 'op: ' + m3.slice(0, 3).join(' | '));
  if (/\bMission\b|\bmission\b/.test(sm[1].replace(/MissionChat\.dc\.html/g, ''))) fail(f, 'mission in script');
}
console.log(bad ? bad + ' failures' : 'static ok');
