import { catalog } from './catalog.js';

export function localDay(ms) {
  const d=new Date(ms);
  return [d.getFullYear(),d.getMonth()+1,d.getDate()].map(x=>String(x).padStart(2,'0')).join('-');
}
const labels={...catalog.eventLabels, story:'萤火之约', talent:'学会天赋', personality:'性格变化',restore:'重新打开记忆', outfit:'换装', room:'换景'};
const clean=v=>typeof v==='string'?v.trim().slice(0,400):'';
const rows=v=>Array.isArray(v)?v.filter(x=>x&&typeof x==='object'):[];
export function notebook(saved,now) {
  let serial=0;
  const facts=[],events=[],diary=[];
  const time=t=>Number.isFinite(t)&&t>0&&t<1e11?t:now()/1000;
  const current=k=>facts.find(x=>x.key===k&&x.current===1)?.text||'';
  function remember(key,text,at=now()/1000,active=true) {
    text=clean(text);
    if(!Object.hasOwn(catalog.facts,key)||!text)return;
    if(active)for(const item of facts)if(item.key===key)item.current=0;
    facts.unshift({id:++serial,key,label:catalog.facts[key],text,updated_at:time(at),current:Number(active)});
    if(facts.length>500)facts.splice(facts.findLastIndex(x=>!x.current),1);
  }
  for(const f of rows(saved.facts).slice(0,500).reverse())remember(f.key,f.text,f.updated_at,f.current===1);
  if(!saved.facts&&saved.name)remember('name',saved.name);
  function event(kind,text='',data={},at=now(),journal=true) {
    const label=labels[kind]||'互动';
    events.unshift({time:at/1000,kind,label,text:clean(text)||label,data});
    if(events.length>1200)events.pop();
    if(!journal||kind==='chat'||kind==='archive'||kind==='restore')return;
    const day=localDay(at);
    let page=diary.find(x=>x.day===day);
    if(!page){page={day,text:''};diary.unshift(page)}
    const line=label+(text&&text!==label?' · '+text:'');
    page.text=(line+(page.text?'\n'+page.text:'')).slice(0,3500);
    if(diary.length>365)diary.pop();
  }
  for(const row of rows(saved.log).slice(0,1200).reverse()){
    if(!clean(row.label))continue;
    const kind=Object.hasOwn(labels,row.kind)?row.kind:row.label==='聊天'?'chat':'legacy';
    event(kind,row.text,{reply:clean(row.data?.reply)},time(row.time)*1000,false);
    if(kind==='legacy')events[0].label=clean(row.label);
  }
  for(const page of rows(saved.diary).slice(0,365)){
    if(/^\d{4}-\d\d-\d\d$/.test(page.day)&&clean(page.text))diary.push({day:page.day,text:page.text.slice(0,3500)});
  }
  function archive(id,reopen) {
    const f=facts.find(x=>x.id===id);
    if(!f)throw Error('找不到这条记忆');
    if(reopen)for(const other of facts)if(other.key===f.key)other.current=0;
    f.current=Number(reopen);f.updated_at=now()/1000;
    event(reopen?'restore':'archive',f.label);
  }
  function history({type='facts',q='',past='0'}) {
    if(!['facts','events','diary'].includes(type))throw Error('不支持的记忆分类');
    const term=q.trim().toLowerCase();
    const items=({facts,events,diary})[type].filter(item=>
      (type!=='facts'||past==='1'||item.current===1)&&
      [item.day,item.label,item.text,item.data?.reply].some(x=>x?.toLowerCase().includes(term)));
    return structuredClone({type,q,past:past==='1',items});
  }
  function chat(text,story,tripLine) {
    const prefix=current('name')?current('name')+'，':'';
    const question=/[?？]|什么|谁|记得|哪/.test(text);
    const rules=[['name',/^(?:叫我|我叫|我的名字是)([^，。！\s]{1,24})/],['like',/^我(?:最)?喜欢(.+?)$/],
      ['habit',/^我(习惯.+|每天.+|经常.+)/],['plan',/^我(?:打算|计划|准备)(.+)/],['note',/^(?:请)?记住[：:]?(.+)/]];
    for(const [key,re] of rules){
      const v=text.match(re)?.[1];
      if(v&&!question){remember(key,v);return '记住啦，'+(key==='name'?v:'你说「'+text+'」')+'！'}
    }
    const key=/名字|叫(?:我|什么)|我是谁/.test(text)?'name':/喜欢|偏好/.test(text)?'like':/习惯|每天/.test(text)?'habit':/计划|打算/.test(text)?'plan':/便签/.test(text)?'note':'';
    if(key)return current(key)?({name:'我记得，你叫',like:'你喜欢',habit:'你',plan:'你打算',note:'你让我记住：'}[key]+current(key)+'。'):'还没记下呢，告诉我吧。';
    if(tripLine&&/来信|纪念品|旅伴|七站/.test(text))return prefix+tripLine;
    if(story)return prefix+'还记得吗？'+story;
    return prefix+(current('like')?'今天也想聊聊'+current('like')+'吗？':'我在呢。一起去旅行吗？');
  }
  return {event,chat,history,archive,current,save:()=>({facts,log:events,diary})};
}
