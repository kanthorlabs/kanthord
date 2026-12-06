const { mk, dump, clickBtn, type } = require('./h_scn.js');
let c = mk('agent'); type(c, '/schedule'); console.log(dump(c).split('\n').slice(-6).join('\n'));
c = mk('reminder'); type(c, '/schedule +721h x'); console.log(dump(c).split('\n').slice(-1)[0]);
c = mk('list', 'feature'); console.log(c.renderVals().chatTitle, c.renderVals().pillLabel); console.log(dump(c).split('\n').slice(-8).join('\n'));
c = mk('list'); const v = c.renderVals(); const list = v.turns[v.turns.length-1]; list.groups[0].rows[0].buttons[1].fn(); const l2 = c.renderVals().turns.slice(-1)[0]; console.log(l2.groups[0].rows[0].receipt);
c = mk('list'); clickBtn(c, 'Edit', 4); console.log(c.state.input, '|', c.renderVals().chipText);
c = mk('list'); type(c, '/schedule'); type(c, '/schedule'); console.log(c.state.turns.length);
c = mk('nodeAct'); const vv = c.renderVals(); const card = vv.turns[vv.turns.length-1]; card.onReasonToggle(); let v2 = c.renderVals().turns.slice(-1)[0]; console.log(v2.reasonEditing, v2.reasonToggle); v2.onReasonInput({ target: { value: 'Minh agreed on Friday' } }); clickBtn(c, 'Schedule'); console.log(c.state.items.i1.reason);
c = mk('nodeAct'); type(c, '/schedule 18:00 pause Passkey screen on web'); console.log(dump(c).split('\n').slice(-5).join('\n'));
