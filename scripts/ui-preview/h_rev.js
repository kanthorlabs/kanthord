const { mk, dump, clickBtn, type } = require('./h_scn.js');
let fails=0,passes=0; const ok=(c,m)=>{ if(!c){fails++;console.log('FAIL',m);}else passes++; };
const last=(c)=>c.renderVals().turns.slice(-1)[0];
// B1
let c=mk('day'); c.renderVals().onJump(); const fired=c.renderVals().turns.filter((x)=>x.isCard&&x.cardTitle==='Acme Mobile · 13 nodes').slice(-1)[0]; ok(!!fired&&/1 is paused and 1 is blocked/.test(fired.cardLines[0].text),'B1 counts'); ok(c.renderVals().pillLabel==='Needs you · 13','B1 pill'); ok(c.state.nodeState['Crash list screen']==='Available','B1 state');
// B2
c=mk('nodeAct'); type(c,'/schedule 18:00 pause Passkey screen on web'); ok(/admits a pause/.test(dump(c)),'B2 text'); clickBtn(c,'Schedule',1);
const s2=c.clone(c.state); s2.nodeState['Passkey screen on web']='Available'; c.setState(s2); c.renderVals().onJump(); ok(/Paused · 18:00/.test(dump(c)),'B2 runs when state changed to eligible');
// B3
c=mk('nodeAct'); let t=last(c); t.onReasonToggle(); t=last(c); t.onReasonInput({target:{value:'  '}}); t=last(c); ok(t.hasReasonWarn,'B3 warn'); clickBtn(c,'Schedule'); ok(Object.keys(c.state.items).length===0,'B3 no item'); ok(last(c).buttons[0].label==='Schedule' && true,'B3 button present');
t.onReasonInput({target:{value:'ok'}}); clickBtn(c,'Schedule'); ok(Object.keys(c.state.items).length===1,'B3 schedules after reason');
// B4
for (const k of ['list','agent']) { const f=mk(k,'feature'); const v=f.renderVals(); const txt=dump(f); ok(!/Schedule request|Approve this schedule/.test(txt),'B4 '+k); if(k!=='list') ok(/runs in Daily/.test(txt),'B4 note '+k); }
const f6=mk('list','feature'); ok(f6.renderVals().turns.length===2 && f6.renderVals().turns[1].isGroups,'B4 list only list turn '+f6.renderVals().turns.length);
// S1
c=mk('fails'); c.renderVals().onJump(); ok(/Crash list screen · Resumed · Minh/.test(dump(c)) && !/Needs you · 12\n/.test(dump(c).split('summary')[1]||''),'S1 minh'); 
c=mk('quiet'); c.renderVals().onJump(); ok(/Nothing ended since your last message at Sat 5 Dec 16:10\. Nothing new needs you\./.test(dump(c)),'S1 quiet');
// S2
c=mk('list'); const v=c.renderVals(); ok(v.needsOther==='The engine items and their actions are in Needs you on the Main board.','S2 '+v.needsOther);
// S3 done in gram; S4
c=mk('nodeAct'); type(c,'/schedule 18:00 pause Acme Mobile'); clickBtn(c,'Schedule',1); type(c,'/schedule 18:30 pause Acme Mobile'); clickBtn(c,'Schedule',1); c.renderVals().onJump(); c.renderVals().onJump(); const d=dump(c); ok(/Paused · 18:30/.test(d)&&/KanthorD changed nothing/.test(d)&&!/Not run/.test(d),'S4');
// S5,S6
c=mk('agent'); ok(/^From KanthorD state at \d\d:\d\d$/.test(last(c).footer) && last(c).sender==='Yumi' && last(c).cardTitle==='Scheduled by Yumi','S5');
c=mk('reminder'); type(c,'/remind x'); t=last(c); ok(!t.planned && t.senderRest==='16:11','S6 '+t.senderRest+t.planned);
// S7,S8
c=mk('reminder'); type(c,'/schedule 18:00 pause the music'); ok(/put the text in quotes/.test(dump(c)),'S7');
c=mk('reminder','feature'); type(c,'/schedule 18:00 pause Acme Platform'); ok(/A feature chat schedules only the nodes of Passkey sign-in\. Use \/schedule in Daily for Acme Platform\./.test(dump(c)),'S8 '+dump(c).slice(-120));
c=mk('reminder','feature'); type(c,'/schedule 18:00 status Crash list screen'); ok(/is outside Passkey sign-in/.test(dump(c)),'S8 node');
// S9
c=mk('reminder','feature'); type(c,'/schedule 18:00 pause Passkey screen on web'); ok(/in Plan · Passkey sign-in/.test(dump(c)),'S9 reason'); clickBtn(c,'Schedule'); ok(/It posts in Daily/.test(dump(c).split('Scheduled · ')[1]||''),'S9 meta');
// S10
c=mk('nodeAct'); clickBtn(c,'Schedule'); ok(c.renderVals().turns.find(x=>x.cardAria==='Confirm act').reasonCanEdit===false,'S10');
// S11
c=mk('repeat'); clickBtn(c,'Turn off'); c.openEdit('i1','turn:'+c.state.turns.find((x)=>x.ref==='i1').id); c.editField('when','every day 07:00'); c.saveEdit(); ok(c.state.items.i1.state==='off','S11');
// S12
c=mk('reminder'); clickBtn(c,'Edit'); const n0=c.state.turns.length; c.editField('when','25:00 x'); c.saveEdit(); const f1=c.renderVals().turns.filter((x)=>x.isCard&&x.hasForm)[0].form; ok(c.state.turns.length===n0 && f1.hasError && /not a time/.test(f1.error) && f1.when==='25:00 x','S12'); c.escape(); ok(c.renderVals().turns.every((x)=>!x.hasForm),'S12 esc');
// S13-15
// S16
c=mk('day'); c.renderVals().onJump(); t=c.renderVals().turns.filter((x)=>x.isCard&&x.cardTitle==='Acme Mobile · 13 nodes').slice(-1)[0]; ok(/7 of 13 nodes are completed\. 0 run now\. 1 is paused and 1 is blocked\. Both are in Needs you\./.test(t.cardLines[0].text),'S16 '+t.cardLines[0].text); ok(t.buttons[0].isLink && t.senderRest.endsWith('status · Acme Mobile'),'S16 link/sender '+t.senderRest);
// S17
ok(!/claim/i.test(JSON.stringify(mk('day').renderVals().turns)),'S17 claim in turns'); c=mk('nodeAct'); type(c,'/schedule 18:00 pause Acme Mobile'); ok(/starts no new work/.test(dump(c)),'S17');
// S18
c=mk('late'); c.renderVals().onJump(); clickBtn(c,'Run now'); const s=c.clone(c.state); s.nodeState['Crash list screen']='Executing'; c.setState(s); ok(last(c).buttons.map(b=>b.label).join()==='Done' && /Resume needs Paused/.test(dump(c)),'S18 changed-state'); 
c=mk('late'); c.renderVals().onJump(); clickBtn(c,'Run now'); const s3=c.clone(c.state); s3.nodeState['Crash list screen']='Executing'; c.setState(s3); clickBtn(c,'Done'); ok(/Done/.test(dump(c)),'S18 done');
c=mk('late'); c.renderVals().onJump(); clickBtn(c,'Run now'); const s4=c.clone(c.state); Object.values(s4.occs).find(o=>o.type==='missed').runNowFailed='X is Executing, not Paused.'; c.setState(s4); ok(/X is Executing, not Paused\./.test(dump(c)),'S18 failed path');
// S19
c=mk('day'); c.renderVals().onJump(); ok(/Acme Mobile › Crash triage · Resumed\s/.test(dump(c)) && !/Resumed · 09:00   btn/.test(dump(c)),'S19');
// S20
c=mk('nodeAct'); ok(/It paused after 3 of 3 failures\. One more failure pauses it again\./.test(dump(c)),'S20 confirm'); c=mk('late'); c.renderVals().onJump(); clickBtn(c,'Run now'); ok(/One more failure pauses it again/.test(dump(c).split('now?')[1]||''),'S20 runnow');
// S22
c=mk('reminder'); const s5=c.clone(c.state); type(c,'/schedule tomorrow 08:30 status Acme Mobile'); c.renderVals().onJump(); ok(/Fired before you opened Daily\n\s+Sun 6 Dec 08:30 · Status/.test(dump(c)),'S22 '+dump(c).split('GROUPS')[1]);
// S23
c=mk('late'); c.renderVals().onJump(); ok(/KanthorD was not running at 09:00\. It started at 09:40\./.test(dump(c)),'S23');
console.log('rev fails',fails,'passes',passes);
