const fs = require('fs');
const nav = require('../lens/h_nav.js');
const file = process.argv[2];
const out = process.argv[3];
const FROMS = ['', '?from=SchedulePage.dc.html', '?from=DailyDay.dc.html', '?from=MissionChat.dc.html', '?from=Plan.dc.html', '?from=PlanFresh.dc.html', '?from=PlanResume.dc.html', '?from=Invite.dc.html', '?from=Bad'];
const flatten = (kids) => kids.flatMap((k) => (k.attrs && 'data-sc-host' in k.attrs ? flatten(k.kids) : [k]));
const lines = [];
const walk = (n, depth) => {
  if (n.text !== undefined) { const t = n.text.replace(/\s+/g, ' ').trim(); if (t) lines.push('  '.repeat(depth) + '"' + t + '"'); return; }
  const attrs = Object.keys(n.attrs).filter((k) => k !== 'style' && k !== 'data-sc-host').sort().map((k) => k + '=' + n.attrs[k]).join(' ');
  const on = Object.keys(n.on).sort().map((k) => 'on' + k).join(',');
  lines.push('  '.repeat(depth) + '<' + n.tag + (attrs ? ' ' + attrs : '') + (on ? ' [' + on + ']' : '') + '>');
  flatten(n.kids).forEach((k) => walk(k, depth + 1));
};
FROMS.forEach((q) => [false, true].forEach((join) => {
  const c = nav.mount(file, q);
  if (join) c.setState({ join: true });
  lines.push('=== ' + file + ' ' + (q || 'plain') + ' join=' + join);
  const root = nav.dom(c);
  flatten(root.kids).forEach((k) => walk(k, 0));
}));
fs.writeFileSync(out, lines.join('\n').replace(/card-h\d+/g, 'card-hN') + '\n');
console.log('lines ' + lines.length);
