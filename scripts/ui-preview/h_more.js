const { mk, dump, clickBtn, type, ok } = require('./h_scn.js');
const H = require('./h_run.js');
const tail = (c, n) => dump(c).split('\n').slice(-n).join('\n');
// jump then back
let c = mk('reminder');
c.renderVals().onJump(); console.log(tail(c, 12));
// back
console.log('back label', c.renderVals().jbBackLabel); c.renderVals().onBack(); console.log('after back', c.state.travel, c.renderVals().jbJumpLabel);
// today overflow and sections
c = mk('reminder');
for (let i = 0; i < 7; i++) type(c, '/schedule mon 0' + (i+1) + ':00 note ' + i);
c.setState({}); c.renderVals().onJump(); console.log(tail(c, 16));
// earlier day open rows: reminder fired Sun not done, next day open
c = mk('reminder'); type(c, '/schedule tomorrow 10:00 sunday thing');
let st = c.renderVals(); st.onJump(); st = c.renderVals(); console.log('jump1', st.jbJumpLabel); console.log(tail(c, 14));
st.onJump && 0;
c.renderVals().onJump(); console.log(tail(c, 14));
// snooze after 14:00 label
c = mk('reminder'); c.renderVals().onJump(); const vv = c.renderVals();
console.log('snooze labels before', JSON.stringify(vv.turns.slice(-1)[0].buttons.map(b=>b.label)));
c.setState({ clock: c.state.clock + 6 * 3600000 }); console.log('snooze labels after 14:00', JSON.stringify(c.renderVals().turns.slice(-1)[0].buttons.map(b=>b.label)));
clickBtn(c, 'Snooze to tomorrow 09:00'); console.log(tail(c, 6)); console.log('next jump', c.renderVals().jbJumpLabel);
c.renderVals().onJump(); console.log(tail(c, 8));
// repeat missed 3 times: custom stop
const comp = mk('reminder'); const s2 = comp.clone(comp.state); const item = Object.values(s2.items)[0]; item.repeat = { pattern: '0 8 * * *', raw: false }; item.at = comp.nextOccurrence(item.repeat, s2.clock);
s2.opened[2] = true;
comp.advance(s2, { to: comp.stamp(8, 12, 0), stop: { from: comp.stamp(6, 1, 0), to: comp.stamp(8, 11, 0) } });
comp.setState(s2); console.log(tail(comp, 8));
const occs = Object.values(s2.occs).map(o => ({ due: comp.longOf(o.due), late: o.late, missed: o.missed, type: o.type })); console.log(occs);
// approval invalid
const a = mk('nodeAct'); const sa = a.clone(a.state); clickBtn(a, 'Schedule'); const s3 = a.clone(a.state); Object.values(s3.items)[0].approvalOff = true; a.setState(s3); a.renderVals().onJump(); console.log(tail(a, 6));
// project act run
const p = mk('nodeAct'); type(p, '/schedule 18:00 pause Acme Mobile'); clickBtn(p, 'Schedule', 1); p.renderVals().onJump(); console.log(tail(p, 7));
const p2 = mk('nodeAct'); type(p2, '/schedule 18:00 pause Acme Mobile'); clickBtn(p2, 'Schedule', 1); type(p2, '/schedule 18:30 pause Acme Mobile'); console.log(tail(p2, 3));
