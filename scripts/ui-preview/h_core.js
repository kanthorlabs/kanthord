const fs=require('fs');
let dir=process.env.KD_DIR||require('path').join(__dirname, '.') + '/kd-ui/project/';
const LIBRARY=['ScheduleEditForm','StatusGroup','StatusBlock','NeedsRow','SenderLine','HumanBubble','Composer','ChatHeader','AgentStrip','DailyHeader','NeedsPanel','ApprovalCard','ResultCard','HandoffCard','ScheduleCard','ApplyCard','PlanDraft','ProgressCard','Receipt','StateFooter','StatTile','PageLink','EvidenceCard','HandoffPicker','AgentChip','DaySummary','DiaryEntry','QuestionCard','ResourcePanel','ResourceRequest','SessionSummary','ResumeBrief','ItemCard','CapacityTable','ExternalThread','InviteCard','MemberList'];
let allow=new Set(LIBRARY);
const importMisses=new Set();
const importStats={expanded:0};
function configure(o){if(o.dir)dir=o.dir;if(o.allow)allow=new Set(o.allow);}
class DCLogic{constructor(p){this.props=p||{};this.state={};}setState(o){this.state=Object.assign({},this.state,typeof o==='function'?o(this.state):o);}}
global.DCLogic=DCLogic;
function load(file,props,from){
  const html=fs.readFileSync((from||dir)+file,'utf8');
  const m=html.match(/<script type="text\/x-dc" data-dc-script[^>]*>([\s\S]*?)<\/script>/);
  const C=new Function('DCLogic',m[1]+';return Component;')(DCLogic);
  const x=html.match(/<x-dc>([\s\S]*)<\/x-dc>/)[1];
  return {html,C,tpl:x,props:props||{}};
}
const VOID=new Set(['input','meta','link','br','img','hr','dc-import']);
function parse(t){
  const re=/<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>|([^<]+)/g;
  const root={tag:'root',attrs:'',kids:[]};const st=[root];let m;
  while((m=re.exec(t))){
    if(m[4]!==undefined){st[st.length-1].kids.push({text:m[4]});continue;}
    if(!m[2])continue;
    if(m[1]){ if(m[2]==='dc-import')continue; if(st.length>1&&st[st.length-1].tag===m[2])st.pop(); else throw new Error('mismatch </'+m[2]+'> in '+st[st.length-1].tag); continue;}
    const n={tag:m[2],attrs:m[3],kids:[]};st[st.length-1].kids.push(n);
    if(!VOID.has(m[2])&&!/\/\s*$/.test(m[3]))st.push(n);
  }
  if(st.length!==1)throw new Error('unclosed '+st.map(s=>s.tag).join('>'));
  return root;
}
function attr(a,name){const m=a.match(new RegExp('(?:^|\\s)'+name+'="([^"]*)"'));return m?m[1]:null;}
function lookup(path,scope){
  if(/^\s*(true|false)\s*$/.test(path))return {v:path.trim()==='true'};
  const p=path.trim().split('.');
  if(!(p[0] in scope))return {miss:true};
  let v=scope[p[0]];
  for(let i=1;i<p.length;i++){ if(v==null||!(p[i] in Object(v)))return {miss:true}; v=v[p[i]]; }
  if(v===undefined)return {miss:true};
  return {v};
}
function walk(n,scope,miss,stats){
  if(n.text!==undefined){ for(const m of n.text.matchAll(/\{\{([^}]*)\}\}/g)){stats.n++;if(lookup(m[1],scope).miss)miss.add(m[1].trim());} return;}
  if(n.attrs) for(const m of n.attrs.matchAll(/\{\{([^}]*)\}\}/g)){stats.n++;if(lookup(m[1],scope).miss)miss.add(m[1].trim());}
  if(n.tag==='dc-import'){
    const e=expandImport(n,scope);
    if(e)walk(e.tree,e.scope,miss,stats);
    return;
  }
  if(n.tag==='sc-for'){
    const l=lookup(attr(n.attrs,'list').replace(/[{}]/g,''),scope);
    if(l.miss||!Array.isArray(l.v)){miss.add('LIST '+attr(n.attrs,'list'));return;}
    const as=attr(n.attrs,'as');
    for(const it of l.v){const sc=Object.assign({},scope,{[as]:it});n.kids.forEach(k=>walk(k,sc,miss,stats));}
    return;
  }
  if(n.tag==='sc-if'){
    const l=lookup(attr(n.attrs,'value').replace(/[{}]/g,''),scope);
    if(l.miss){miss.add('IF '+attr(n.attrs,'value'));return;}
    n.kids.forEach(k=>walk(k,scope,miss,stats));
    return;
  }
  n.kids.forEach(k=>walk(k,scope,miss,stats));
}
const coreTotals={checks:0,refs:0};
function check(inst,tree,tag,missAll,stats){
  const v=inst.renderVals();
  const miss=new Set();
  const before=stats.n;
  walk(tree,v,miss,stats);
  coreTotals.checks++;coreTotals.refs+=stats.n-before;
  miss.forEach(x=>missAll.add(tag+': '+x));
  return v;
}
function collect(v,path,out,seen){
  if(typeof v==='function'){out.push({path,fn:v});return;}
  if(Array.isArray(v)){v.forEach((x,i)=>collect(x,path+'['+i+']',out));return;}
  if(v&&typeof v==='object'){for(const k of Object.keys(v))collect(v[k],path+'.'+k,out);}
}

const kebab=(k)=>k.replace(/-([a-z])/g,(_,c)=>c.toUpperCase());
const SKIP_ATTRS=new Set(['name','style','class']);
function rawValue(expr,scope){
  const e=expr.trim();
  if(e==='null')return {v:null};
  if(/^-?\d+(\.\d+)?$/.test(e))return {v:Number(e)};
  return lookup(e,scope);
}
const children={};
function child(name){
  const key=dir+name;
  if(!children[key]){
    const l=load(name+'.dc.html');
    const tpl=l.tpl.replace(/<helmet>[\s\S]*?<\/helmet>/,'');
    children[key]={C:l.C,tpl,tree:parse(tpl)};
  }
  return children[key];
}
function importProps(attrs,scope,name,report){
  const props={};
  for(const m of attrs.matchAll(/([A-Za-z_][\w:.-]*)="([^"]*)"/g)){
    const key=m[1];
    if(SKIP_ATTRS.has(key)||key.startsWith('hint-'))continue;
    const whole=m[2].match(/^\s*\{\{([^}]*)\}\}\s*$/);
    if(whole){
      const r=rawValue(whole[1],scope);
      if(r.miss){if(report)importMisses.add('IMPORT '+name+'.'+kebab(key)+' = {{ '+whole[1].trim()+' }}');props[kebab(key)]=undefined;}
      else props[kebab(key)]=r.v;
    }else if(m[2].includes('{{')){
      props[kebab(key)]=m[2].replace(/\{\{([^}]*)\}\}/g,(_,e)=>{const r=rawValue(e,scope);return r.miss||r.v==null?'':String(r.v);});
    }else props[kebab(key)]=m[2];
  }
  return props;
}
function expandAttrs(attrs,scope,opts){
  const report=!!(opts&&opts.report);
  const name=attr(attrs,'name');
  if(!name||!allow.has(name))return null;
  const props=importProps(attrs,scope,name,report);
  try{
    const c=child(name);
    const inst=new c.C(props);
    const vals=inst.renderVals();
    importStats.expanded++;
    return {name,props,tree:c.tree,tpl:c.tpl,scope:vals};
  }catch(e){
    if(report)importMisses.add('IMPORT '+name+' threw '+e.message);
    return null;
  }
}
function expandImport(node,scope,opts){return expandAttrs(node.attrs||'',scope,opts);}
function importsInText(text,scope,opts){
  const out=[];
  for(const m of text.matchAll(/<dc-import\b((?:"[^"]*"|'[^']*'|[^>"'])*)>/g)){
    const e=expandAttrs(m[1],scope,opts);
    if(e)out.push(e);
  }
  return out;
}
process.on('exit',()=>{
  if(coreTotals.checks)console.log('[core walk] checks='+coreTotals.checks+' refs='+coreTotals.refs);
  if(importMisses.size){console.log('IMPORT MISSING '+importMisses.size+' '+JSON.stringify([...importMisses].slice(0,10)));if(!process.exitCode)process.exitCode=1;}
});
module.exports={library:()=>[...allow],load,parse,check,collect,configure,expandImport,importsInText,importMisses,importStats};
