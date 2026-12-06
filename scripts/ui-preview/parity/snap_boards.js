const fs = require('fs');
const nav = require('../lens/h_nav.js');
const out = process.argv[2];
const { all, text } = nav;
const flatten = (kids) => kids.flatMap((k) => (k.attrs && 'data-sc-host' in k.attrs ? flatten(k.kids) : [k]));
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
const ev = { preventDefault() {}, stopPropagation() {}, target: {} };
const press = (b) => { if (b.on.Click) b.on.Click(ev); };
const openAll = (c) => { for (let g = 0; g < 40; g++) { const b = buttons(c).find((x) => x.attrs['aria-expanded'] === 'false'); if (!b) return; press(b); } };
const setups = [];
const only = (process.argv[3] || 'DailyHandoff,DailyAgents,DailyDay').split(',');
if (only.includes('DailyHandoff')) {
  const mk = (f) => () => { const c = nav.mount('DailyHandoff.dc.html', ''); f(c); return c; };
  setups.push(['DailyHandoff plain', mk(() => {})]);
  setups.push(['DailyHandoff picker', mk((c) => c.setState({ draft: '@' }))]);
  setups.push(['DailyHandoff picker re', mk((c) => c.setState({ draft: '@rev' }))]);
  setups.push(['DailyHandoff picker none', mk((c) => c.setState({ draft: '@zzzz' }))]);
  setups.push(['DailyHandoff chip', mk((c) => c.setState({ chip: { key: 'plan', label: 'Plan · Data export' }, draft: 'drop it' }))]);
  setups.push(['DailyHandoff sent plan', mk((c) => { c.setState({ chip: { key: 'plan', label: 'Plan · Data export' }, draft: 'add x' }); c.sendDaily({ preventDefault() {} }); })]);
  setups.push(['DailyHandoff sent re', mk((c) => { c.setState({ chip: { key: 're', label: 'Reviewer · re@1' }, draft: 'check the criterion' }); c.sendDaily({ preventDefault() {} }); })]);
  setups.push(['DailyHandoff sent worker', mk((c) => { c.setState({ chip: { key: 'worker', label: 'Worker V3 build' }, draft: 'what blocks LB2?' }); c.sendDaily({ preventDefault() {} }); })]);
}
if (only.includes('DailyAgents')) {
  const probe = nav.mount('DailyAgents.dc.html', '');
  probe.scenarioList.forEach((o) => setups.push(['DailyAgents ' + o.key, () => { const c = nav.mount('DailyAgents.dc.html', ''); c.pickScenario(o.key); return c; }]));
}
if (only.includes('DailyDay')) setups.push(['DailyDay', () => nav.mount('DailyDay.dc.html', '')]);
let steps = 0;
setups.forEach(([name, make]) => {
  const base = make(); openAll(base); snap(base, name + ' open');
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
