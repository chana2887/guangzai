import { catalog } from './catalog.js';
const {route}=catalog;
export const ending=choices=>choices.filter(n=>n===0).length>=4?'逐风旅伴':'守灯旅伴';

export function restoreTrip(value={}) {
  const trip=structuredClone(catalog.initial.trip);
  const choices=[];
  for(const [i,stop] of trip.stops.entries()){
    const old=value.stops?.[i],r=route[i];
    stop.found=r.gifts.filter(g=>old?.gift===g||Array.isArray(old?.found)&&old.found.includes(g));
    trip.count+=stop.found.length;
    const n=r.gifts.indexOf(old?.gift);
    if(i<value.completed&&choices.length===i&&n>=0){
      choices.push(n);stop.gift=r.gifts[n];stop.note=r.outcomes[n];
    }
  }
  trip.completed=choices.length;
  trip.index=Math.min(6,choices.length);
  trip.trips=Number.isSafeInteger(value.trips)?Math.max(0,value.trips):0;
  trip.endings=['逐风旅伴','守灯旅伴'].filter(x=>Array.isArray(value.endings)&&value.endings.includes(x));
  if(choices.length===7){
    trip.ending=ending(choices);
    if(!trip.endings.includes(trip.ending))trip.endings.push(trip.ending);
  }
  return trip;
}

export function visit({s,show,menu,close,reward,record,random}){
  const t=s.trip;
  t.visiting=true;
  function page(kind,line,labels,fn){
    menu('trip_'+kind,line,[...labels,'回家'],i=>{
      if(i===labels.length){close();show('idle','路标留下啦，下次接着走。');return}
      fn(i);
    });
  }
  function letter(){
    t.index=6;
    show('happy','');
    const note=t.ending==='逐风旅伴'?'下次我先跑，你跟上。':'晚一点也没关系，我会留一盏灯。';
    page('end','致'+t.ending+' · 还记得那份'+t.stops[0].gift+'吗？\n'+note,['再走一遍'],()=>{
      for(const stop of t.stops){stop.gift='';stop.note=''}
      t.completed=0;delete t.ending;enter();
    });
  }
  function enter(){
    if(t.completed===7)return letter();
    const i=t.index=t.completed,r=route[i],stop=t.stops[i];
    function choice(){
      s.guide='';show('idle_lean','');
      page('choice',r.prompt,r.options,n=>{
        const gift=stop.gift=r.gifts[n];
        stop.note=r.outcomes[n];
        const fresh=!stop.found.includes(gift);
        if(fresh){stop.found.push(gift);t.count++;s.needs[2].value=Math.min(100,s.needs[2].value+6)}
        let [xp,bond]=fresh?(n===0?[16,8]:[12,12]):[0,0];
        let text=r.name+' · '+r.options[n]+'，'+(fresh?'收下':'重温')+gift;
        if(++t.completed===7){
          t.trips++;
          t.ending=ending(t.stops.map((st,k)=>route[k].gifts.indexOf(st.gift)));
          if(!t.endings.includes(t.ending)){t.endings.push(t.ending);xp+=18;bond+=12}
          text+=' · '+t.ending;
        }
        reward(xp,bond,n?0:1,fresh?5:0);
        record('trip',text,{gift,room:r.room,xp,bond});
        show(r.scenes[n],'');
        page('stamp',stop.note+'\n'+text,[t.completed===7?'读回信':'去下一站'],enter);
      });
    }
    if(i===0)return choice();
    if(i%2===1){
      const side=random()<.5?0:1;
      const hint=i===3?'我看着风雪，往反方向走。':'跟着我看的方向走。';
      function track(retry=false){
        s.guide=side?'right':'left';show('look','');s.direction=s.guide;
        page('track',r.name+' · '+(retry?'再看箭头，':'')+hint,['← 左边','右边 →','再看一次'],n=>n===(i===3?1-side:side)?choice():track(true));
      }
      return track();
    }
    const past=t.stops[i===6?0:i-1],options=[...route[i===6?0:i-1].gifts];
    if(random()<.5)options.reverse();
    function recall(hint=false){
      show('think','');
      page('memory',hint?'翻翻口袋……'+past.gift+'还在呢。':'我们从'+past.name+'带走了什么？',[...options,'给个提示'],n=>options[n]===past.gift?choice():recall(true));
    }
    recall();
  }
  enter();
}
