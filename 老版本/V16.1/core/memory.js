import {offline,sameSlot,category,isQuestion} from './recall.js';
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
  function remember(key,text,at=now()/1000,active=true,tag="",negative=false) {
    text=clean(text);
    if(!Object.hasOwn(catalog.facts,key)||!text)return;
    const label=key==='like'?(negative?'不喜欢':'偏好')+' · '+category(text,tag):catalog.facts[key];
    const entry={id:++serial,key,label,text,updated_at:time(at),current:Number(active)};
    if(key==='like')Object.assign(entry,{category:category(text,tag),negative});
    if(active)for(const item of facts)if(sameSlot(item,entry))item.current=0;
    facts.unshift(entry);
    if(facts.length>500){const i=facts.findLastIndex(x=>!x.current);facts.splice(i>0?i:-1,1)}
  }
  for(const f of rows(saved.facts).slice(0,500).reverse())remember(f.key,f.text,f.updated_at,f.current===1,f.category,f.negative===true);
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
    if(reopen)for(const other of facts)if(sameSlot(other,f))other.current=0;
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
  function context(text,story,trip,personality) {
    const active=facts.filter(f=>f.current);
    const relevant=f=>text.includes(f.text)||f.category&&text.includes(f.category)||f.key==='name';
    const memories=active.sort((a,b)=>Number(relevant(b))-Number(relevant(a))).slice(0,24)
      .map(({label,text})=>[label,text.slice(0,80)]);
    const recent=[];
    for(const e of events){
      if(['archive','restore'].includes(e.kind)||recent.length===3)break;
      if(e.kind==='chat')recent.push(e.text.slice(0,120));
    }
    return {text,personality,memories,recent,story,first:events.findLast(e=>e.kind==='story')?.text||'',trip};
  }
  function chat(text,story,trip,model) {
    if(model?.reply){
      if(!isQuestion(text))for(const f of model.facts.slice(0,5)){
        if(f&&Object.hasOwn(catalog.facts,f.key)&&typeof f.value==='string'&&f.value.length<=80&&text.includes(f.value))
          remember(f.key,f.value,undefined,true,f.category,f.negative===true);
      }
      return model.reply;
    }
    return offline(text,{current,remember,facts,events},story,trip);
  }
  return {event,chat,context,history,archive,current,save:()=>({facts,log:events,diary})};
}
