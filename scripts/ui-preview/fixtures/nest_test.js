const path = require('path');
const H = require('../h_core.js');

const fixtureDir = path.join(__dirname, 'nest') + path.sep;
H.configure({ dir: fixtureDir, allow: ['NestB', 'NestC'] });

let fails = 0;
let passes = 0;
const check = (id, cond, msg) => { if (cond) { passes++; console.log('PASS', id); } else { fails++; console.log('FAIL', id, '-', msg); } };

const root = H.load('NestA.dc.html', {}, fixtureDir);
const inst = new root.C({});
const tree = H.parse(root.tpl);

const visit = (node, scope, depth, seen) => {
  if (node.text !== undefined) return;
  if (node.tag === 'dc-import') {
    const e = H.expandImport(node, scope, { report: true });
    if (e) { seen.imports.push({ name: e.name, depth: depth + 1, props: e.props, scope: e.scope }); visit(e.tree, e.scope, depth + 1, seen); }
    return;
  }
  const level = (node.attrs || '').match(/data-level="([A-C])"/);
  if (level) seen.levels.push(level[1]);
  node.kids.forEach((k) => visit(k, scope, depth, seen));
};

const seen = { imports: [], levels: [] };
visit(tree, inst.renderVals(), 0, seen);

check('N1', seen.levels.join('') === 'ABC', 'levels walked: ' + seen.levels.join(''));
check('N2', seen.imports.map((i) => i.name + '@' + i.depth).join() === 'NestB@1,NestC@2', 'imports: ' + seen.imports.map((i) => i.name + '@' + i.depth).join());

const b = seen.imports[0];
const c = seen.imports[1];
const parentModel = inst.renderVals().model;
check('N3', b.props.label === 'from-a', 'literal string prop: ' + b.props.label);
check('N4', b.props.item && b.props.item.cell.id === 'nest-input', 'object prop reaches level 2');
check('N5', c.props.cell && c.props.cell.id === 'nest-input' && c.props.cell.value === parentModel.cell.value, 'object prop reaches level 3');
check('N6', typeof c.props.onChange === 'function' && typeof c.props.onBump === 'function', 'callback props reach level 3');

c.props.onChange({ target: { value: 'abc' } });
c.props.onBump();
c.props.onBump();
const after = inst.renderVals().model.cell;
check('N7', after.value === 'abc' && after.bumps === 2, 'callbacks from level 3 change state at level 1: ' + JSON.stringify(after));

const stats = { n: 0 };
const missAll = new Set();
H.check(inst, tree, 'A', missAll, stats);
check('N8', missAll.size === 0 && stats.n === 13, 'H.check walks all levels: refs=' + stats.n + ' missing=' + [...missAll].join());

const texts = H.importsInText(root.tpl, inst.renderVals());
check('N9', texts.length === 1 && texts[0].name === 'NestB' && /data-level="B"/.test(texts[0].tpl), 'text-level detector finds the level 2 import');

const nested = H.importsInText(texts[0].tpl, texts[0].scope);
check('N10', nested.length === 1 && nested[0].name === 'NestC' && nested[0].scope.cell.value === 'abc', 'text-level detector walks level 3 with the child scope');

H.expandImport({ attrs: ' name="NestB" item="{{ nope }}" label="x"' }, {}, { report: true });
check('N11', [...H.importMisses].join() === 'IMPORT NestB.item = {{ nope }}', 'undefined object prop is reported: ' + [...H.importMisses].join());
H.importMisses.clear();

check('N12', H.expandImport({ attrs: ' name="Rail" active="daily"' }, {}, {}) === null, 'a name outside the allow-list is not expanded');

console.log('nest fixture fails', fails, 'passes', passes);
if (fails) process.exitCode = 1;
