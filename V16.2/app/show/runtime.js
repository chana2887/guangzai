import {createEngine} from '../core/pet-engine.js';
export function createRuntime({storage=localStorage,now=Date.now,random=Math.random}={}){
  let profile=storage.getItem('gz16-profile')||'demo';
  if(!['demo','life'].includes(profile))profile='demo';
  let engine=createEngine({profile,store:storage,now,random});
  async function request(url,{body={},timeout}={}){
    if(url==='/api/new-guest'){
      if(profile!=='demo')throw Error('仅展台可重置');
      const {optics}=await engine('/api/state');
      storage.removeItem('gz16-demo');
      engine=createEngine({profile,store:storage,now,random});
      return engine('/api/optics',{body:{...optics}});
    }
    if(url==='/api/profile'){
      if(!['demo','life'].includes(body.profile))throw Error('未知模式');
      if(body.profile!==profile){
        profile=body.profile;storage.setItem('gz16-profile',profile);
        engine=createEngine({profile,store:storage,now,random});
      }
      return {profile,state:await engine('/api/state')};
    }
    if(url==='/api/state')return engine(url);
    const q=url.indexOf('?'),path=q<0?url:url.slice(0,q);
    if(path==='/api/chat'&&body.ai&&profile==='life'&&globalThis.location?.protocol==='http:'){
      const active=engine,text=String(body.text).trim().slice(0,240);
      const context=await active('/api/model-context',{body:{text}});
      let model=null;
      try{
        const r=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json','X-Guangzai':'memory'},body:JSON.stringify({...context,_provider:body.provider}),signal:AbortSignal.timeout(timeout||12000)});
        if(r.ok){
          const data=await r.json();
          if(typeof data.reply==='string'&&data.reply.trim()&&Array.isArray(data.facts))model=data;
        }
      }catch{/* offline fallback */}
      if(engine!==active)throw Error('已更换存档');
      const result=await active('/api/chat',{body:{text,model,delayed:true}});
      return {...result,fallback:!model};
    }
    const result=await engine(url,{body});
    if(path==='/api/backup'){
      const raw=await engine('/api/backup',{body:{original:true}});
      return {text:result,originalText:raw&&raw!==result?raw:'',profile};
    }
    if(path==='/api/restore')return result;
    return result;
  }
  return request;
}
export const request=createRuntime();
