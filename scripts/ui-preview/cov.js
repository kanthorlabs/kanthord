const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const base = __dirname;
const project = path.join(base, 'kd-ui/project');
const baselineFile = path.join(base, 'cov-baseline.json');

const node = (args, cwd) => ({ args, cwd: cwd || base });
const COMMANDS = {
  h_status: node(['h_status.js']),
  h_edit_due: node(['h_edit_due.js']),
  h_sender: node(['h_sender.js']),
  h_gallery: node(['h_gallery.js']),
  h_main: node(['h_main.js']),
  h_da: node(['h_da.js']),
  h_cron: node(['h_cron.js']),
  h_tabs: node(['h_tabs.js']),
  h_rev: node(['h_rev.js']),
  h_scope: node(['h_scope.js']),
  h_gram: node(['h_gram.js']),
  h_page: node(['h_page.js']),
  h_more: node(['h_more.js']),
  h_last: node(['h_last.js']),
  h_ui: node(['h_ui.js']),
  h_scn: node(['h_scn.js']),
  lens: node(['lens/checks.js']),
  builderb: node([path.join(base, 'builderb/harness.js'), ...fs.readdirSync(project).filter((f) => f.endsWith('.dc.html')).sort()], project),
  static_changed: node(['cl/static_changed.js']),
  nest_fixture: node(['fixtures/nest_test.js'])
};

const COUNT_KEYS = ['renders', 'refs', 'holes', 'doms', 'nodes', 'checks', 'passes', 'items', 'live'];

function measure(output) {
  const m = {};
  const sumInto = (k, n) => { m[k] = (m[k] || 0) + n; };
  for (const line of output.split('\n')) {
    const tag = (line.match(/^\[([a-z ]+)\]/) || [])[1];
    if (tag) for (const k of COUNT_KEYS) { const v = line.match(new RegExp('\\b' + k + '=(\\d+)')); if (v) sumInto(tag.replace(/ /g, '_') + '.' + k, Number(v[1])); }
    const p = line.match(/^passes (\d+) fails/) || line.match(/ passes (\d+) missing/) || line.match(/^all (\d+) checks pass/) || line.match(/ fails \d+ passes (\d+)/);
    if (p) m.passes = Number(p[1]);
    const lk = line.match(/ lookups (\d+) missing/);
    if (lk) m.lookups = Number(lk[1]);
    const ck = line.match(/^clicked \S+ \S+ (\d+)$/);
    if (ck) sumInto('clicks', Number(ck[1]));
    if (line.startsWith('{"missing"')) { const j = JSON.parse(line); m.clicks = j.clicks; m.renders = j.renders; }
  }
  return m;
}

function problems(output, status) {
  const out = [];
  if (status !== 0) out.push('exit ' + status);
  if (/^FAIL /m.test(output)) out.push('FAIL line');
  if (/IMPORT MISSING/.test(output)) out.push('IMPORT MISSING');
  const nonZero = [/fails ([1-9]\d*)/, /missing ([1-9]\d*)/, /missing=([1-9]\d*)/, /"missing":([1-9]\d*)/, /MISSING\/ERR/];
  nonZero.forEach((re) => { if (re.test(output)) out.push(String(re)); });
  return out;
}

const record = process.argv.includes('--record');
const argValues = (flag) => process.argv.flatMap((a, i, all) => (a === flag ? [all[i + 1]] : []));
const allowDrop = new Set(argValues('--allow-drop'));
const reasonIndex = process.argv.indexOf('--reason');
const reason = reasonIndex >= 0 ? process.argv[reasonIndex + 1] : '';
const flagValues = new Set([...argValues('--allow-drop'), reason]);
const only = process.argv.slice(2).filter((a) => !a.startsWith('--') && !flagValues.has(a));

const current = {};
const errors = [];

for (const [name, c] of Object.entries(COMMANDS)) {
  if (only.length && !only.includes(name)) continue;
  const r = spawnSync('node', c.args, { cwd: c.cwd, encoding: 'utf8', maxBuffer: 1 << 28 });
  const output = (r.stdout || '') + (r.stderr || '');
  current[name] = measure(output);
  problems(output, r.status).forEach((p) => errors.push(name + ': ' + p));
}

const drops = (baseline) => {
  const found = [];
  for (const [name, counts] of Object.entries(baseline)) {
    if (only.length && !only.includes(name)) continue;
    for (const [k, v] of Object.entries(counts)) {
      const now = (current[name] || {})[k];
      if (now === undefined || now < v) found.push({ id: name + '.' + k, name, key: k, was: v, now });
    }
  }
  return found;
};

if (record && only.length) { console.log('COV FAIL --record needs a full run'); process.exit(1); }
if (record) {
  const existing = fs.existsSync(baselineFile) ? JSON.parse(fs.readFileSync(baselineFile, 'utf8')) : {};
  const found = drops(existing);
  const refused = found.filter((d) => !allowDrop.has(d.id));
  if (refused.length || errors.length) {
    refused.forEach((d) => errors.push('record refused: ' + d.id + ' ' + d.was + ' to ' + d.now + '; pass --allow-drop ' + d.id));
  } else {
    if (found.length && !reason) { console.log('COV FAIL --allow-drop needs --reason "<text>"'); process.exit(1); }
    found.forEach((d) => fs.appendFileSync(path.join(base, 'cov-log.txt'), new Date().toISOString() + ' ' + d.id + ' ' + d.was + ' to ' + d.now + ' reason: ' + reason + '\n'));
    fs.writeFileSync(baselineFile, JSON.stringify(current, null, 2) + '\n');
    console.log('baseline written' + (found.length ? ' with ' + found.length + ' logged drop(s)' : ''));
  }
} else {
  drops(JSON.parse(fs.readFileSync(baselineFile, 'utf8'))).forEach((d) => errors.push(d.id + ' dropped: baseline ' + d.was + ', now ' + d.now));
}

console.log('name'.padEnd(16) + 'counts');
for (const [name, counts] of Object.entries(current)) console.log(name.padEnd(16) + Object.entries(counts).map(([k, v]) => k + '=' + v).join(' '));
if (errors.length) { errors.forEach((e) => console.log('COV FAIL', e)); process.exit(1); }
console.log('cov ok');
