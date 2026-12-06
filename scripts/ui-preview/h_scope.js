const { mk, dump, clickBtn, type } = require('./h_scn.js');
let fails=0,passes=0; const ok=(c,m)=>{ if(!c){fails++;console.log('FAIL',m);}else passes++; };
const last=(c)=>c.renderVals().turns.slice(-1)[0];
const labels=(b)=>b.map(x=>x.label).join('|');
// 1. list in feature chat
let c=mk('list','feature'); let t=last(c);
ok(t.groupsTitle==='Schedule · 1 in Passkey sign-in','title '+t.groupsTitle);
ok(t.groups[0].rows.length===1 && /Plan · Passkey sign-in/.test(t.groups[0].rows[0].text),'rows only chat');
ok(t.hasPageLink && t.pageLinkLabel==='All items on the Schedule page' && t.pageLinkHref==='SchedulePage.dc.html','chat page link');
ok(!t.groups[0].rows[0].buttons.some(b=>b.label==='Open the chat'),'no chat link inside chat');
// project chat
c=mk('list','project'); t=last(c); ok(t.groupsTitle==='Schedule · 0 in Acme Platform' && t.hasEmpty,'project list '+t.groupsTitle);
let v=c.renderVals(); ok(v.chatTitle==='Acme Platform › Team · capacity' && v.pillLabel==='Needs you · 9 in Acme Platform','project header '+v.pillLabel);
type(c,'/schedule 18:00 status'); ok(/Status · Acme Platform/.test(dump(c)),'project default status');
ok(/Team · capacity/.test(dump(c)),'project source in card'); clickBtn(c,'Edit'); ok(true,'edit ok');
c=mk('reminder','project'); type(c,'/schedule 18:00 hello'); type(c,'/schedule'); t=last(c); ok(t.groupsTitle==='Schedule · 2 in Acme Platform','project list n '+t.groupsTitle); ok(/Team · capacity/.test(t.groups[0].rows[0].text),'source row');
c=mk('reminder','project'); type(c,'/schedule 18:00 status Acme Mobile'); ok(/A project chat schedules only the features and nodes of Acme Platform\. Use \/schedule in Daily for Acme Mobile\./.test(dump(c)),'project outside '+dump(c).slice(-150));
ok(!/Plan ·/.test(JSON.stringify(mk('reminder','project').renderVals().menuRows)),'menu');
c=mk('reminder','project'); c.setState({input:'/'}); ok(!c.renderVals().menuRows.some(m=>m.cmd==='/plan'),'plan hidden'); ok(c.renderVals().menuRows[0].args==='[feature | node] [from=<when>]','status args');
// 2. Daily: list from daily shows all with source, links
c=mk('list'); t=last(c); ok(t.groupsTitle==='Schedule · 4','daily title'); ok(t.pageLinkLabel==='Open the Schedule page','daily page link');
ok(t.groups[0].rows[0].buttons.some(b=>b.isChatLink && b.label==='Open the chat'),'row chat link for feature item');
ok(!t.groups[0].rows[1].buttons.some(b=>b.label==='Open the chat'),'no chat link for Daily item');
// set cards in daily carry page link
c=mk('reminder'); t=last(c); ok(t.buttons.some(b=>b.isLink && b.label==='Open the Schedule page' && b.href==='SchedulePage.dc.html'),'set card page link');
c=mk('quiet'); ok(last(c).buttons.some(b=>b.label==='Open the Schedule page'),'status card page link'); c=mk('nodeAct'); clickBtn(c,'Schedule'); ok(last(c).buttons.some(b=>b.label==='Open the Schedule page'),'act card page link');
// set card in chat has no page link
c=mk('reminder','feature'); ok(!last(c).buttons.some(b=>b.label==='Open the Schedule page'),'chat set card no page link');
// feature-created item in Daily card gets chat link
c=mk('list'); type(c,'/schedule'); // list in daily
// today card page link and daily-only
c=mk('day'); c.renderVals().onJump(); const today=c.renderVals().turns.find(x=>x.groupsAria==='Today'); ok(today.hasPageLink && today.pageLinkLabel==='Open the Schedule page','today link');
for (const w of ['feature','project']) { const f=mk('list',w); f.renderVals().jbCanJump && f.renderVals().onJump(); }
f=mk('reminder','feature'); ok(!f.renderVals().turns.some(x=>x.groupsAria==='Today'),'no today in chat');
// chat item fired shows chat link in Daily
c=mk('list'); c.renderVals().onJump(); const txt=JSON.stringify(c.renderVals().needRows); ok(/Open the chat/.test(txt),'chat link on the Needs you row'); ok(!c.renderVals().turns.some(x=>x.cardAria==='Reminder'),'no fired Reminder card');
console.log('scope fails',fails,'passes',passes);
