// Only completed input frames are consumed. The first IR heartbeat is a baseline.
function decoder(accept,onZone=()=>{}){
 let lastIR=null,lastKey=null,lastAction=null,lastBoot=null,partial='';
 function boot(id=null){
   if(lastBoot!==null&&id!==lastBoot){lastIR=lastKey=lastAction=null}
   lastBoot=id;
 }
 function action(seq,name,heartbeat){
   if(seq>4294967295)return;
   // First heartbeat on reconnect can contain a stale button event.
   if(lastAction===null&&heartbeat){lastAction=seq;return}
   if(seq>0&&(lastAction===null||advance(lastAction,seq))){
     lastAction=seq;
     const held=name.startsWith('HOLD_');
     accept((held?name.slice(5):name).toLowerCase(),held?'hold':'action');
   }
 }
 function advance(before,now){const gap=(now-before)>>>0;return gap>0&&gap<2147483648}
 return chunk=>{
   const lines=(partial+chunk).split('\n');partial=lines.pop();if(partial.length>128)partial='!';
   for(const line of lines){
     const msg=line.trim();
     if(/^GZBOOT,[123]$/.test(msg)){lastBoot=null;lastKey=lastIR=null;lastAction=null;continue}
     const hello=/^GZBOOT,4,([0-9A-Fa-f]{8})$/.exec(msg);
     if(hello){boot(hello[1].toUpperCase());lastIR=lastKey=lastAction=null;continue}
     const current=/^GZ4,([0-9A-Fa-f]{8}),([0-9]{1,10}),([NBLR]),([LRC]),([0-9]{1,10}),(-|(?:HOLD_)?(?:PAT|FEED|PLAY|FOCUS))$/.exec(msg);
     if(current){
       const [,id,gesture,zone,target,seq,name]=current;
       if(Number(gesture)>4294967295||Number(seq)>4294967295)continue;
       boot(id.toUpperCase());onZone(zone);
       if(name!=='-')action(Number(seq),name,true);
       const irSequence=Number(gesture);
       if(lastIR===null){lastIR=irSequence;continue}
       if(advance(lastIR,irSequence)){lastIR=irSequence;if(zone===target&&'LR'.includes(zone))accept(zone,'ir')}
       continue;
     }
     const button4=/^GZB4,([0-9A-Fa-f]{8}),([1-9]\d{0,9}),((?:HOLD_)?(?:PAT|FEED|PLAY|FOCUS))$/.exec(msg);
     if(button4){
       const [,id,seq,name]=button4;
       if(Number(seq)>4294967295)continue;
       boot(id.toUpperCase());action(Number(seq),name,false);continue;
     }
     const button=/^GZB1,(0|[1-9]\d{0,9}),((?:HOLD_)?(?:PAT|FEED|PLAY|FOCUS))$/.exec(msg);
     if(button){action(Number(button[1]),button[2],false);continue}
     const k=/^GZK1,(0|[1-9]\d{0,9}),([LCR])$/.exec(msg);
     if(k){let seq=Number(k[1]);if(seq>4294967295)continue;
       if(lastKey===null||advance(lastKey,seq)){lastKey=seq;accept(k[2],'key')}continue}
     const v=/^GZ1,(0|[1-9]\d{0,9}),([NBLR]),([LRC])(?:,(0|[1-9]\d{0,9}),(-|(?:HOLD_)?(?:PAT|FEED|PLAY|FOCUS)))?$/.exec(msg);if(!v)continue;
     const seq=Number(v[1]);if(seq>4294967295)continue;
     if(v[4]!==undefined){
       if(Number(v[4])>4294967295||((v[5]==='-')!==(v[4]==='0')))continue;
       action(Number(v[4]),v[5],true);
     }else if(seq&&v[3]==='C')continue;
     onZone(v[2]);
     if(lastIR===null){lastIR=seq;continue}
     if(advance(lastIR,seq)){lastIR=seq;if(v[2]===v[3]&&'LR'.includes(v[2]))accept(v[2],'ir')}
   }
 }
}

export {decoder};
