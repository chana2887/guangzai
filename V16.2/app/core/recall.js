// Preferences coexist. Corrections supersede only the same item.
const groups=[
 ['水果',/橘子|桔子|橙子|苹果|香蕉|草莓|葡萄|樱桃|西瓜|芒果|桃子|菠萝|柚子|荔枝|蓝莓|榴莲|梨子|哈密瓜|猕猴桃/],
 ['颜色',/颜色|[红橙黄绿青蓝紫粉黑白灰棕金银]色|天蓝|浅蓝|薄荷绿/],
 ['饮料',/咖啡|茶|可乐|牛奶|果汁/],
 ['运动',/球|游泳|跑步|骑车|爬山/],
 ['音乐',/音乐|歌手|周杰伦|钢琴|吉他/]
];
export const category=(text,tag='')=>groups.find(([k,re])=>text.includes(k)||re.test(text))?.[0]||
  (/^[\u4e00-\u9fff]{1,8}$/.test(tag)?tag:'其他');
export const sameSlot=(a,b)=>a.key===b.key&&(a.key==='name'||a.text===b.text);
export const isQuestion=t=>/[?？]|什么|谁|记得|哪|是不是|吗$|么$/.test(t);
export function offline(text,book,story,trip){
 const {current,remember,facts,events}=book;
 const prefix=current('name')?current('name')+'，':'';
 if(/难过|不开心|好累|压力|心烦|失落|委屈|烦躁|糟糕|失败|没考好|焦虑|伤心/.test(text)){
   return prefix+(/考/.test(text)?'没考好一定很失落吧。我陪你坐一会儿，想说说哪一题最让你懊恼吗？':'听起来挺不好受的。我在这儿，想和我说说吗？');
 }
 if(!isQuestion(text)){
   let count=0;
   for(const line of text.split(/[，,。！!；;\n]+/)){
     const s=line.trim();
     const name=s.match(/^(?:以后叫我|叫我|我叫|我的名字是)([\p{L}\p{N}·]{1,24})$/u);
     if(name){remember('name',name[1]);count++;continue}
     const like=s.match(/^(?:我(?:现在|最近)?|也)(?:也)?(最喜欢|不再喜欢|不喜欢|讨厌|喜欢)(.{1,50})$/);
     if(like){
       for(const value of like[2].split(/[、和]/).filter(Boolean).slice(0,5)){
         remember('like',value.replace(/了$/,''),undefined,true,'',/不|讨厌/.test(like[1]));count++;
       }
       continue;
     }
     const rules=[['habit',/^我(习惯.+|每天.+|经常.+)/],['plan',/^我(?:打算|计划|准备)(.+)/],['note',/^(?:请)?记住[：:]?(.+)/]];
     for(const [key,re] of rules){const v=s.match(re)?.[1];if(v){remember(key,v);count++;break}}
   }
   if(count)return count===1&&/叫我|我叫|我的名字是/.test(text)?'记住啦，'+current('name')+'！':'记住啦，你说「'+text.slice(0,42)+'」！';
 }
 const key=/名字|叫(?:我|什么)|我是谁/.test(text)?'name':/喜欢|偏好|讨厌/.test(text)?'like':/习惯|每天/.test(text)?'habit':/计划|打算/.test(text)?'plan':/便签/.test(text)?'note':'';
 if(key){
   const tag=groups.find(([k])=>text.includes(k))?.[0],negative=/不喜欢|讨厌/.test(text);
   const values=facts.filter(f=>f.current&&f.key===key&&(key!=='like'||(!!f.negative===negative&&(!tag||f.category===tag))));
   if(!values.length)return '这件事还没记下呢，告诉我吧。';
   return ({name:'我记得，你叫',like:negative?'你不喜欢':'你喜欢',habit:'你',plan:'你打算',note:'你让我记住：'}[key]+values.slice(0,4).map(f=>f.text).join('、')+'。');
 }
 if(trip&&/来信|纪念品|旅伴|七站/.test(text))return prefix+trip;
 if(story&&/初见|相遇|见面|衣服|斗篷|披风|上次|记得|旅行/.test(text)){
   const first=events.findLast(e=>e.kind==='story')?.text;
   return prefix+(/第一次|初见/.test(text)&&first?first:story);
 }
 if(/开心|好消息|成功了|太好了/.test(text))return prefix+'我也替你开心！想把这个好消息讲给我听吗？';
 if(/回来|你好|在吗/.test(text))return prefix+'我在呢！'+(story?'还记得吗？'+story:'今天过得怎么样？');
 return prefix+'我在听呢。再和我说一点吧。';
}
