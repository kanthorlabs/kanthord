const fs = require('fs');
const H = require('./h_core.js');
class DCLogic { constructor(p){ this.props=p||{}; this.state={}; } setState(o){ this.state = Object.assign({}, this.state, o); } }
global.DCLogic = DCLogic;
const src = (()=>{const h=fs.readFileSync(require('path').join(__dirname, '.') + '/kd-ui/project/SlashSchedule.dc.html','utf8');return h.match(/<script type="text\/x-dc" data-dc-script[^>]*>([\s\S]*?)<\/script>/)[1];})();
const Component = new Function('DCLogic', src + '; return Component;')(DCLogic);
const tpl = fs.readFileSync(require('path').join(__dirname, '.') + '/kd-ui/project/SlashSchedule.dc.html','utf8').match(/<x-dc>([\s\S]*)<\/x-dc>/)[1];

function parseTpl(text){
  const re = /<(\/?)(sc-for|sc-if)\b([^>]*)>/g;
  const root = { children: [] };
  const stack = [root];
  let last = 0, m;
  while ((m = re.exec(text))) {
    stack[stack.length-1].children.push({ text: text.slice(last, m.index) });
    last = re.lastIndex;
    if (m[1]) { stack.pop(); continue; }
    const attrs = m[3];
    const node = { tag: m[2], children: [] };
    if (m[2]==='sc-for') { node.list = attrs.match(/list="\{\{\s*([^}]*?)\s*\}\}"/)[1]; node.as = attrs.match(/as="([^"]+)"/)[1]; }
    else node.value = attrs.match(/value="\{\{\s*([^}]*?)\s*\}\}"/)[1];
    stack[stack.length-1].children.push(node);
    stack.push(node);
  }
  root.children.push({ text: text.slice(last) });
  return root;
}
const tree = parseTpl(tpl);
let missing = new Set(), checked = 0;
function lookup(scope, path){
  const parts = path.split('.');
  let cur = scope;
  for (const p of parts) { if (cur === null || cur === undefined || !(p in Object(cur)) || cur[p] === undefined) return { miss: true }; cur = cur[p]; }
  return { v: cur };
}
function walk(node, scope, ctx){
  for (const c of node.children) {
    if (c.text !== undefined) {
      const re = /\{\{\s*([^}]*?)\s*\}\}/g; let m;
      while ((m = re.exec(c.text))) { checked++; const r = lookup(scope, m[1]); if (r.miss) missing.add(ctx + ' :: ' + m[1]); }
      H.importsInText(c.text, scope).forEach((e) => walk(parseTpl(e.tpl), e.scope, ctx + ' > ' + e.name));
    } else if (c.tag === 'sc-if') {
      const r = lookup(scope, c.value); checked++; if (r.miss) missing.add(ctx + ' :: if ' + c.value);
      walk(c, scope, ctx);
    } else {
      const r = lookup(scope, c.list); checked++;
      if (r.miss) { missing.add(ctx + ' :: for ' + c.list); continue; }
      if (!Array.isArray(r.v)) { missing.add(ctx + ' :: not array ' + c.list); continue; }
      r.v.forEach((item) => walk(c, Object.assign({}, scope, { [c.as]: item }), ctx));
    }
  }
}
function attrRefs(){
  const re = /<(?!\/)(?!sc-)[^>]*>/g; let m; const out=[];
  return out;
}
const results = [];
function checkTemplate(comp, label){
  const vals = comp.renderVals();
  walk(tree, vals, label);
  return vals;
}
function collectFns(vals){
  const fns = [];
  const visit = (o, path, depth) => {
    if (depth > 6 || o === null || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach((x,i)=>visit(x, path+'['+i+']', depth+1)); return; }
    for (const k of Object.keys(o)) { const v = o[k]; if (typeof v === 'function' && /^(fn|pick|onEdit|onPick|onJump|onBack|onPill|onCtx|onNeedsClose|onFootButton|onReasonToggle|ctxAsk|ctxYes|ctxNo|onChipRemove)$/.test(k)) fns.push({ path: path+'.'+k, fn: v, label: o.label || o.name || o.aria || '' }); else visit(v, path+'.'+k, depth+1); }
  };
  visit(vals, 'v', 0);
  return fns;
}
const origRender = Component.prototype.renderVals;
let renders = 0;
Component.prototype.renderVals = function () { const v = origRender.call(this); renders++; walk(tree, v, 'auto'); return v; };
process.on('exit', () => { console.log('[template walk] renders=' + renders + ' refs=' + checked + ' missing=' + missing.size + (missing.size ? ' ' + JSON.stringify([...missing].slice(0, 10)) : '')); });
module.exports = { Component, checkTemplate, collectFns, missing, tree, get checked(){return checked;} };
