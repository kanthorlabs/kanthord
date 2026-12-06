const { mk, dump, clickBtn, type } = require('./h_scn.js');
let fails=0,passes=0; const ok=(c,m)=>{ if(!c){fails++;console.log('FAIL',m);}else passes++; };
const last=(c)=>c.renderVals().turns.slice(-1)[0];
for (const [w,href,ctx,name] of [['project','Team.dc.html','Acme Platform › Team · capacity','Team · capacity'],['feature','Plan.dc.html','Acme Platform › Plan · Passkey sign-in','Passkey sign-in']]) {
  let c=mk('reminder',w); type(c,'/schedule 18:00 Call Minh'); ok(new RegExp('Set Sat 5 Dec 16:11 in '+ctx).test(dump(c)),'meta '+w);
  c.renderVals().onJump && 0;
  const v=c.renderVals(); ok(v.placeholder==='Message '+name+' · / for commands' && v.composerLabel==='Message '+name,'placeholder '+v.placeholder);
  const d=mk('reminder','daily'); const item=mk('list'); 
  const l=mk('list','daily'); const txt=JSON.stringify(l.renderVals().turns);
  ok(txt.includes('Plan.dc.html'),'Plan href in daily list'); ok(!txt.includes('MissionChat.dc.html'),'no MissionChat');
}
let c=mk('list'); let t=last(c); ok(/Acme Platform › Plan · Passkey sign-in$/.test(t.groups[0].rows[0].text),'row context '+t.groups[0].rows[0].text);
c=mk('list','project'); t=last(c); ok(t.emptyText==='Nothing is scheduled in this chat.' && t.hasPageLink,'empty chat');
c=mk('list','daily'); c.setState({}); ok(!/Nothing is scheduled in this chat/.test(dump(c)),'daily not');
console.log('page fails',fails,'passes',passes);
