const H = require('../h_core.js');
const { load, parse } = H;
const navStats = { doms: 0, nodes: 0 };
process.on('exit', () => console.log('[lens walk] doms=' + navStats.doms + ' nodes=' + navStats.nodes));

let timers = [];
global.setTimeout = (fn) => { timers.push(fn); return timers.length; };
global.clearTimeout = () => {};
const flush = () => { let g = 0; while (timers.length && g++ < 100) { const t = timers; timers = []; t.forEach((f) => f()); } };

const cache = {};
function board(file) {
  if (!cache[file]) { const l = load(file); cache[file] = { C: l.C, tree: parse(l.tpl) }; }
  return cache[file];
}

function mount(file, search, hash) {
  const b = board(file);
  timers = [];
  global.location = { search: search || '', hash: hash || '', href: file + (search || '') + (hash || '') };
  const c = new b.C({});
  c.__nav = { file, tree: b.tree };
  return c;
}

function lookup(path, scope) {
  const p = path.trim().split('.');
  if (/^(true|false)$/.test(p[0])) return p[0] === 'true';
  if (!(p[0] in scope)) return undefined;
  let v = scope[p[0]];
  for (let i = 1; i < p.length; i++) { if (v == null) return undefined; v = v[p[i]]; }
  return v;
}

function readAttrs(raw) {
  const out = {};
  for (const m of raw.matchAll(/([A-Za-z_:][\w:.-]*)(?:="([^"]*)"|'([^']*)')?/g)) out[m[1]] = m[2] !== undefined ? m[2] : m[3] !== undefined ? m[3] : '';
  return out;
}

function interpolate(s, scope) {
  const whole = s.match(/^\s*\{\{([^}]*)\}\}\s*$/);
  if (whole) return lookup(whole[1], scope);
  return s.replace(/\{\{([^}]*)\}\}/g, (_, p) => { const v = lookup(p, scope); return v === undefined || v === null ? '' : String(v); });
}

function expand(n, scope, out) {
  if (n.text !== undefined) { out.push({ text: String(interpolate(n.text, scope) ?? '') }); return; }
  if (n.tag === 'dc-import') { const e = H.expandImport(n, scope, { report: true }); if (e) { const host = { tag: 'div', attrs: { 'data-sc-host': '' }, on: {}, kids: [] }; expand(e.tree, e.scope, host.kids); out.push(host); return; } }
  navStats.nodes++;
  const raw = readAttrs(n.attrs || '');
  if (n.tag === 'sc-for') {
    const list = lookup(raw.list.replace(/[{}]/g, ''), scope);
    if (Array.isArray(list)) list.forEach((it) => n.kids.forEach((k) => expand(k, Object.assign({}, scope, { [raw.as]: it }), out)));
    return;
  }
  if (n.tag === 'sc-if') {
    if (lookup(raw.value.replace(/[{}]/g, ''), scope)) n.kids.forEach((k) => expand(k, scope, out));
    return;
  }
  if (n.tag === 'root' || n.tag === 'x-dc' || n.tag === 'helmet') { if (n.tag !== 'helmet') n.kids.forEach((k) => expand(k, scope, out)); return; }
  const node = { tag: n.tag, attrs: {}, on: {}, kids: [] };
  for (const k of Object.keys(raw)) {
    const v = interpolate(raw[k], scope);
    if (/^on[A-Z]/.test(k)) { if (typeof v === 'function') node.on[k.slice(2)] = v; } else if (v !== undefined && v !== null) node.attrs[k] = String(v);
  }
  n.kids.forEach((k) => expand(k, scope, node.kids));
  out.push(node);
}

function dom(c) {
  navStats.doms++;
  const root = { tag: 'root', attrs: {}, on: {}, kids: [] };
  expand(c.__nav.tree, c.renderVals(), root.kids);
  return root;
}

const VOIDS = new Set(['input', 'br', 'img', 'hr', 'meta', 'link']);
function serialize(n) {
  if (n.text !== undefined) return n.text;
  const a = Object.keys(n.attrs).map((k) => ' ' + k + '="' + n.attrs[k] + '"').join('');
  if (VOIDS.has(n.tag)) return '<' + n.tag + a + '>';
  return '<' + n.tag + a + '>' + n.kids.map(serialize).join('') + '</' + n.tag + '>';
}
function html(c) { return serialize(dom(c)); }

function textOf(n) {
  if (n.text !== undefined) return n.text;
  return n.kids.map(textOf).join('');
}
function norm(s) { return s.replace(/\s+/g, ' ').trim(); }
function text(n) { return norm(textOf(n)); }

function all(n, pred, acc, path) {
  acc = acc || []; path = path || [];
  if (n.text !== undefined) return acc;
  if (pred(n)) acc.push({ node: n, path });
  n.kids.forEach((k) => all(k, pred, acc, path.concat([n])));
  return acc;
}

function find(c, pred) { return all(dom(c), pred).map((x) => x.node); }

function click(c, label, within) {
  const root = dom(c);
  let scopes = [root];
  if (within) scopes = all(root, (n) => n.attrs['aria-label'] === within || (n.tag === 'section' && text(n).includes(within))).map((x) => x.node);
  let hit = null; let formOf = null;
  for (const s of scopes) {
    const m = all(s, (n) => (n.tag === 'button' || n.tag === 'a') && text(n) === label)[0];
    if (m) { hit = m.node; break; }
  }
  if (!hit) throw new Error('click: no button or link "' + label + '"' + (within ? ' within "' + within + '"' : ''));
  const ev = { preventDefault() {}, stopPropagation() {}, currentTarget: null, target: {} };
  if (hit.on.Click) hit.on.Click(ev);
  else if (hit.tag === 'button' && hit.attrs.type === 'submit') {
    const f = all(root, (n) => n.tag === 'form' && all(n, (x) => x === hit).length > 0)[0];
    formOf = f && f.node;
    if (!formOf || !formOf.on.Submit) throw new Error('click: submit "' + label + '" has no form handler');
    formOf.on.Submit({ preventDefault() {} });
  } else throw new Error('click: "' + label + '" has no handler');
  flush();
}

function send(c, value) {
  const root = dom(c);
  const forms = all(root, (n) => n.tag === 'form').map((x) => x.node);
  if (forms.length !== 1) throw new Error('send: ' + forms.length + ' forms');
  const input = all(forms[0], (n) => n.tag === 'input')[0];
  if (!input) throw new Error('send: no input');
  if (input.node.on.Change) input.node.on.Change({ target: { value } });
  const after = all(dom(c), (n) => n.tag === 'form').map((x) => x.node)[0];
  after.on.Submit({ preventDefault() {} });
  flush();
}

function links(c) {
  return all(dom(c), (n) => n.tag === 'a').map((x) => ({ attrs: x.node.attrs, text: text(x.node), node: x.node }));
}

function type(c, value) {
  const input = all(dom(c), (n) => n.tag === 'input')[0];
  if (!input || !input.node.on.Change) throw new Error('type: no input');
  input.node.on.Change({ target: { value } });
  flush();
}

module.exports = { mount, html, dom, text, norm, all, find, click, send, links, flush, type, serialize, board };
