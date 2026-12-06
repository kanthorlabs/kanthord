const fs=require('fs');
const html=fs.readFileSync(process.argv[2],'utf8');
const m=html.match(/<script type="text\/x-dc" data-dc-script[^>]*>([\s\S]*?)<\/script>/);
fs.writeFileSync(require('path').join(__dirname, '.') + '/sp-script.js',m[1]);
class DCLogic{constructor(p){this.props=p||{};this.state={};}setState(o){this.state=Object.assign({},this.state,o);}}
global.DCLogic=DCLogic;
const C=new Function('DCLogic',m[1]+';return Component;')(DCLogic);
const missing=[];let rows=0;
const chk=(o,fields,where)=>{fields.forEach(f=>{if(!(f in o)||o[f]===undefined||o[f]===null)missing.push(where+'.'+f);});};
const btnF=['isButton','isPlain','isToggle','id','expanded','label','aria','fn','style'];
function check(c,tag){
  const v=c.renderVals();
  chk(v,['clockLabel','zoneLabel','total','scope','scopes','onScope','tabs','onTabKey','ongoingStyle','completedStyle','ongoingEmpty','ongoingEmptyText','completedEmpty','groups','ended','previews'],tag);
  v.previews.forEach(o=>chk(o,['name','pressed','pick','style'],tag+'.prev'));
  v.scopes.forEach(o=>chk(o,['value','label'],tag+'.scope'));
  v.tabs.forEach(o=>chk(o,['id','panelId','label','selected','index','pick','style'],tag+'.tab'));
  v.groups.forEach(g=>{chk(g,['title','count','rows'],tag+'.g');g.rows.forEach(r=>{rows++;chk(r,['whenMain','hasWhenSub','whenSub','kind','what','hasContext','context','sourceLabel','sourceHref','sourceAria','hasState','stateLabel','stateStyle','hasNote','note','hasConfirm','confirmLines','hasReceipt','receipt','hasNext','next','hasButtons','buttons'],tag+'.row');r.buttons.forEach(b=>chk(b,btnF,tag+'.btn'));r.confirmLines.forEach(l=>chk(l,['text','style'],tag+'.cl'));});});
  v.ended.forEach(e=>{rows++;chk(e,['whenMain','kind','what','hasContext','context','stateLabel','stateStyle','resultLine','hasReason','reason','linkLabel','linkHref','linkAria'],tag+'.end');});
  return v;
}
const out=[];
for(const key of ['busy','empty']){
  const c=new C();c.pickPreview(key);
  let v=check(c,key);
  out.push(key+': total='+v.total+' groups='+v.groups.map(g=>g.title+g.count)+''+' ended='+v.ended.length+' empty='+v.ongoingEmpty);
  for(const s of v.scopes){c.setState({scope:s.value});const w=check(c,key+'/'+s.value);out.push('  scope '+s.value+': total='+w.total+' ongoingEmpty='+w.ongoingEmpty);}
  c.setState({scope:'all'});
  let guard=0;
  while(guard++<25){
    const w=c.renderVals();
    const fns=[];
    
    w.groups.forEach(g=>g.rows.forEach(r=>r.buttons.forEach(b=>{if(b.isButton)fns.push(b);})));
    const pick=fns.find(b=>!b._d);
    if(!pick)break;
    const label=pick.label;
    const before=JSON.stringify(c.state.items.map(i=>i.id+i.state+i.receipt));
    pick.fn();
    check(c,key+'/after '+label);
    const after=c.renderVals();
    const rec=[];after.groups.forEach(g=>g.rows.forEach(r=>{if(r.hasReceipt)rec.push(r.receipt)}));
    out.push('  click '+label+' -> '+(rec.slice(-1)[0]||'(state change)'));
    pick._d=1;
    // mark visited by label+aria
    const seen=(global.seen=global.seen||new Set());seen.add(key+pick.aria);
    const nextFns=[];const w2=c.renderVals();
    
    w2.groups.forEach(g=>g.rows.forEach(r=>r.buttons.forEach(b=>{if(b.isButton)nextFns.push(b);})));
    nextFns.forEach(b=>{if(seen.has(key+b.aria))b._d=1;});
    break_=false;
    if(!nextFns.some(b=>!seen.has(key+b.aria)))break;
  }
}
console.log(out.join('\n'));
console.log('rows checked',rows,'missing',missing.length,missing.slice(0,10));
