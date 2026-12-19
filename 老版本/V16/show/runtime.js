import {createEngine} from '../core/pet-engine.js';
export function createRuntime({storage=localStorage,now=Date.now,random=Math.random}={}){
  let profile=storage.getItem('gz16-profile')||'demo';
  if(!['demo','life'].includes(profile))profile='demo';
  let engine=createEngine({profile,store:storage,now,random});
  async function request(url,{body={},timeout}={}){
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
