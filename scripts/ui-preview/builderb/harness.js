const fs = require('fs');
const H = require('../h_core.js');
const dir = require('path').join(__dirname, '..') + '/kd-ui/project/';
const files = process.argv.slice(2);
if (!files.length) { console.error('usage: node harness.js <board.dc.html>...'); process.exit(1); }
let timers = [];
global.setTimeout = (fn) => { timers.push(fn); return timers.length; };
global.clearTimeout = () => {};
const flush = () => { let g = 0; while (timers.length && g++ < 50) { const t = timers; timers = []; t.forEach((f) => f()); } };
class DCLogic { constructor(p) { this.props = p || {}; this.state = {}; } setState(o) { const patch = typeof o === 'function' ? o(this.state) : o; this.state = Object.assign({}, this.state, patch); } }
global.DCLogic = DCLogic;
let total = { missing: 0, clicks: 0, renders: 0 };
function tokenize(tpl) {
  const root = { t: 'root', kids: [] }; const stack = [root];
  const re = /<(\/?)(sc-for|sc-if)\b([^>]*)>/g; let last = 0, m;
  while ((m = re.exec(tpl))) {
    if (m.index > last) stack[stack.length - 1].kids.push({ t: 'text', s: tpl.slice(last, m.index) });
    if (m[1]) { stack.pop(); } else {
      const attrs = m[3]; const node = { t: m[2], kids: [] };
      const get = (n) => { const r = new RegExp(n + '="\\{\\{\\s*([^}]*?)\\s*\\}\\}"').exec(attrs); return r ? r[1] : null; };
      if (m[2] === 'sc-for') { node.list = get('list'); node.as = (/as="([^"]+)"/.exec(attrs) || [])[1]; } else node.value = get('value');
      stack[stack.length - 1].kids.push(node); stack.push(node);
    }
    last = re.lastIndex;
  }
  stack[0].kids.push({ t: 'text', s: tpl.slice(last) });
  return root;
}
function resolve(path, scope) {
  const parts = path.split('.'); const head = parts[0];
  if (!/^[A-Za-z_$][\w$]*$/.test(head)) return { bad: true };
  if (!(head in scope)) return { missing: true };
  let v = scope[head];
  for (const p of parts.slice(1)) { if (v == null || !(p in Object(v))) return { missing: true }; v = v[p]; }
  if (v === undefined) return { missing: true };
  return { v };
}
function run(file) {
  const html = fs.readFileSync(dir + file, 'utf8');
  const sm = /<script type="text\/x-dc" data-dc-script[^>]*>([\s\S]*?)<\/script>/.exec(html);
  const C = new Function('DCLogic', sm[1] + ';return Component;')(DCLogic);
  const tpl = /<x-dc>([\s\S]*?)<\/x-dc>/.exec(html)[1].replace(/<helmet>[\s\S]*?<\/helmet>/, '');
  const tree = tokenize(tpl);
  const missing = new Set(); let handlers;
  const walk = (node, scope) => {
    if (node.t === 'text') {
      const re = /(on[A-Z]\w*)?="?\{\{\s*([^}]*?)\s*\}\}/g; let m;
      const s = node.s;
      const re2 = /\{\{\s*([^}]*?)\s*\}\}/g;
      while ((m = re2.exec(s))) {
        const path = m[1]; if (/^(true|false)$/.test(path)) continue;
        const r = resolve(path, scope);
        if (r.missing) missing.add(path);
        const before = s.slice(Math.max(0, m.index - 14), m.index);
        if (/\bon(Click|Change|Submit|KeyDown|MouseDown)="$/.test(before) && typeof r.v === 'function') handlers.push({ path, fn: r.v, scope });
      }
      H.importsInText(s, scope, { report: true }).forEach((e) => walk(tokenize(e.tpl), e.scope));
    } else if (node.t === 'sc-for') {
      const r = resolve(node.list, scope);
      if (r.missing) { missing.add(node.list); return; }
      if (!Array.isArray(r.v)) { missing.add(node.list + '(not array)'); return; }
      r.v.forEach((item) => node.kids.forEach((k) => walk(k, Object.assign({}, scope, { [node.as]: item }))));
    } else {
      if (node.value) { const r = resolve(node.value, scope); if (r.missing) { missing.add(node.value); return; } if (!r.v) return; }
      node.kids.forEach((k) => walk(k, scope));
    }
  };
  const render = (c) => { handlers = []; missing.clear(); total.renders++; const v = c.renderVals(); tree.kids.forEach((k) => walk(k, v)); return handlers.slice(); };
  const results = [];
  const scenarios = file === 'DailyHandoff.dc.html' ? ['plain', 'handoff'] : file === 'Invite.dc.html' ? ['plain', 'guest'] : ['plain'];
  const all = new Set();
  for (const sc of scenarios) {
    const c = new C({});
    if (sc === 'handoff') { c.setState({ chip: { key: 'plan', label: 'Plan · Data export' }, draft: 'add x' }); c.sendDaily({ preventDefault() {} }); flush(); }
    let hs = render(c); missing.forEach((x) => all.add(x));
    if (sc === 'guest' && c.state.viewer !== undefined) { c.setState({ viewer: 'guest' }); hs = render(c); missing.forEach((x) => all.add(x)); }
    for (let round = 0; round < 4; round++) {
      let n = render(c).length;
      for (let i = 0; i < n; i++) {
        const cur = render(c);
        if (!cur[i]) break;
        const h = cur[i];
        const ev = { preventDefault() {}, target: { value: round % 2 ? '@Team · capacity status' : '@' } };
        try { h.fn(ev); flush(); total.clicks++; } catch (e) { all.add('THROW ' + h.path + ' ' + e.message); }
        render(c); missing.forEach((x) => all.add(x));
      }
      if (round === 1) { c.setState(c.initial ? c.initial() : {}); }
    }
  }
  if (all.size) { console.log(file, 'MISSING/ERR', [...all].slice(0, 15)); total.missing += all.size; } else console.log(file, 'ok');
}
files.forEach(run);
console.log(JSON.stringify(total));
