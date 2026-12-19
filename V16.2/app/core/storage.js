import { catalog } from './catalog.js';
import { restoreTrip } from './journey.js';
import { localDay } from './memory.js';
import { ACTION_COOLDOWNS,MODES } from './rules.js';

export const ids={room:['plain','lotus','forest','library',...catalog.route.map(r=>r.room)],outfit:['plain',...Object.values(catalog.outfitRewards).flat().map(x=>x[0])]};
export const clamp=(v,max=100,min=0)=>Math.min(max,Math.max(min,v));
const number=(v,fallback=0,max=1e9,min=0)=>Number.isFinite(v)?clamp(v,max,min):fallback;
const int=(...args)=>Math.floor(number(...args));
const object=x=>x&&typeof x==='object'&&!Array.isArray(x);
export function optics(o={}){
  return {flipX:o.flipX===true,flipY:o.flipY!==false,grid:o.grid===true,rotation:[0,90,180,270].includes(o.rotation)?o.rotation:0,
    x:int(o.x,0,30,-30),y:int(o.y,0,30,-30),scale:int(o.scale,100,140,50)};
}
export function decode(data,mode,now) {
  if(!object(data)||!object(data.s)||data.version>16||data.schema>1||data.profile&&data.profile!==mode)throw Error('存档版本或模式不匹配');
  const s=structuredClone(catalog.initial),v=data.s;
  s.growth.xp=int(v.growth?.xp);s.bond=int(v.bond,0,s.growth.bond.max);
  for(const k of ['needs','traits','today'])for(const [i,item] of s[k].entries()){
    const value=v[k]?.[i]?.value;
    item.value=k==='today'?int(value):number(value,item.value,100);
  }
  for(const [k,[,max]] of Object.entries(s.growth.collection))s.growth.collection[k][0]=int(v.growth?.collection?.[k]?.[0],0,max);
  // Earlier saves always wrote false, even when calibration was never opened.
  // Migrate the old default once and honor explicit adjustments thereafter.
  s.optics=optics(data.opticsVersion===1 ? v.optics||{} : {...v.optics,flipY:true});
  s.echo.best=int(v.echo?.best,0,s.echo.limit);s.echo.wins=int(v.echo?.wins);
  s.echo.day=typeof v.echo?.day==='string'?v.echo.day:'';
  s.trip=restoreTrip(v.trip||{});
  for(const k of Object.keys(ACTION_COOLDOWNS))if(Number.isFinite(v.cooldowns?.[k]))s.cooldowns[k]=int(v.cooldowns[k],0,now);
  for(const k of Object.keys(ids)){
    const id=v.appearance?.[k];
    if(ids[k].includes(id))s.appearance[k]=id;
  }
  s.kept=ids.outfit.filter(id=>data.schema===1?Array.isArray(v.kept)&&v.kept.includes(id):
    s.appearance.outfit===id||Array.isArray(v.growth?.unlocked)&&v.growth.unlocked.includes(id));
  s.mode=v.mode==='sleep'?'sleep':'awake';
  if(s.mode==='sleep')s.scene='sleep';
  const activities=v.variety?.activities;
  s.variety.activities=[...new Set(Object.values(catalog.groups).filter(x=>Array.isArray(activities)&&activities.includes(x)))];
  s.variety.claimed=v.variety?.claimed===true;
  const updatedAt=int(data.updatedAt,now,now);
  const day=new Date(now).toDateString()===data.day?localDay(now):data.day;
  s.focus.minutes=int(v.focus?.minutes,25,60,1);
  const end=int(data.end,0,updatedAt+60000*s.focus.minutes);
  const playDue=int(data.playDue,0,updatedAt+5300);
  const cursor=[0,1,2].map(i=>int(data.cursor?.[i]));
  const story=typeof data.story==='string'?data.story.slice(0,160):'';
  const partial=!Array.isArray(data.log)||!v.growth||!Number.isFinite(v.growth.xp)||!Array.isArray(v.needs)||!v.trip||!Array.isArray(v.traits);
  return {s,updatedAt,day,end,playDue,cursor,story,partial};
}
export function persistence(mode,store,now) {
  if(!MODES.includes(mode))throw Error('未知模式');
  const key='gz16-'+mode;
  let raw=null,warning='',blocked=false,source=key,saved;
  function read(){
    try{
      raw=store.getItem(key);
      if(mode==='life'&&raw===null)for(const old of ['gz-offline-v16','gz-offline-v13']){
        raw=store.getItem(old);if(raw!==null){source=old;break}
      }
      saved=raw===null?{s:{},log:[]}:JSON.parse(raw);
      const data=decode(saved,mode,now());
      if(raw!==null&&data.partial){
        if(source===key)store.setItem(key+'-backup-'+now(),raw);
        warning='存档字段不完整，已补齐。原始内容可在设备面板下载。';
      }else if(source!==key)warning='旧版存档已迁移，原件保留在本机。';
      return {...data,saved};
    }catch{
      warning='存档读取失败，已暂停写入。请在设备面板备份原件或恢复个人存档。';blocked=true;
      return {...decode({s:{}},mode,now()),saved:{}};
    }
  }
  function write(data){
    if(blocked)return false;
    try{store.setItem(key,JSON.stringify(data));return true}
    catch{warning='存储不可写，请在设备面板下载当前进度。';return false}
  }
  function restore(text){
    const parsed=JSON.parse(text);
    const data=decode(parsed,mode,now());
    if(mode!=='life'||data.partial||!Number.isFinite(parsed.s.bond)||parsed.schema!==1||parsed.profile!==mode)throw Error('请选择完整的 V16 个人备份');
    const old=store.getItem(key);
    if(old!==null)store.setItem(key+'-backup-'+now(),old);
    store.setItem(key,text);
  }
  return {read,write,restore,get warning(){return warning},get original(){return raw}};
}
