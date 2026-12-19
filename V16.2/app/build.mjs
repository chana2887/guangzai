import {Script} from 'node:vm';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {build} from 'esbuild';
const root=process.cwd(),offline=process.argv.includes('--offline');
const read=p=>fs.readFile(path.join(root,p),'utf8');
const write=(p,v)=>fs.writeFile(path.join(root,p),v);
const manifest=JSON.parse(await read('public/animations/manifest.json'));
const mediaNames=new Set();
for(const name of Object.values(manifest.clips))mediaNames.add(name);
for(const outfit of Object.values(manifest.outfits)){
 for(const name of Object.values(outfit.clips))mediaNames.add(name);
 mediaNames.add(outfit.poster);mediaNames.add(outfit.poster.replace(/\.png$/,'-alpha.png'));
}
for(const name of Object.values(manifest.scenes))mediaNames.add(name);
for(const id of Object.keys(manifest.guestClips))mediaNames.add('whitefox-'+id+'.webm');
for(const css of ['public/style.css','public/studio.css','public/journey.css','public/showcase.css']){
 const text=await read(css);
 for(const match of text.matchAll(/(?:url\(["']?\/?animations\/)([\w.-]+)/g))mediaNames.add(match[1]);
}
mediaNames.add('fox-idle.png');mediaNames.add('fox-idle-alpha.png');mediaNames.add('scene-field.webp');
const mime=name=>({'.webm':'video/webm','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml'})[path.extname(name)]||'application/octet-stream';
const media={};let mediaBytes=0;
if(offline)for(const name of mediaNames){
 const bytes=await fs.readFile(path.join(root,'public','animations',name));
 mediaBytes+=bytes.length;media[name]='data:'+mime(name)+';base64,'+bytes.toString('base64');
}
const projectionEntry="import {init} from './projection.js';globalThis.GZV16Projection={init};";
const projection=(await build({stdin:{contents:projectionEntry,resolveDir:path.join(root,'show'),sourcefile:'projection-entry.js',loader:'js'},
 bundle:true,format:'iife',platform:'browser',target:['chrome120'],minify:true,write:false})).outputFiles[0].text;
const prefix='globalThis.__GZ_OFFLINE__='+offline+';globalThis.__GZ_MEDIA__='+JSON.stringify(media)+';globalThis.__GZ_PROJECTION_BUNDLE__='+JSON.stringify(projection)+';';
const source=prefix+'\n'+await read('show/entry.js')+'\n(()=>{\n'+await read('show/app.js')+'\n'+await read('show/console.js')+'\n})();';
const result=await build({stdin:{contents:source,resolveDir:path.join(root,'show'),sourcefile:'v16-entry.js',loader:'js'},
 bundle:true,format:'iife',platform:'browser',target:['chrome120'],minify:true,write:false,logLevel:'warning'});
if(!offline){
 await write('show/app.bundle.js',result.outputFiles[0].text);
 console.log('开发版构建完成：'+mediaNames.size+' 项 WebM/WebP/PNG 清单资产');
 process.exit(0);
}
let html=await read('show/index.html');
html=html.replace(/<script type="module" src="\/app\.js"><\/script>/g,'');
for(const css of ['public/style.css','public/studio.css','public/journey.css','public/showcase.css']){
 let text=await read(css);
 text=text.replace(/url\((["']?)\/?animations\/([\w.-]+)\1\)/g,(_,quote,name)=>'url("'+media[name]+'")');
 html=html.replace(/<link rel="stylesheet" href="\/[^"]+">/,()=>'<style>'+text+'</style>');
}
html=html.replace(/<link rel="icon" href="\/fox\.svg">/,'');
html=html.replace(/(?:src|href)="\/fox\.svg"/g,'src="data:'+mime('fox.svg')+';base64,'+(await fs.readFile('public/fox.svg')).toString('base64')+'"');
html=html.replace(/src="\/animations\/([\w.-]+)"/g,(_,name)=>'src="'+media[name]+'"');
html=html.replace('</body>',()=>'<script>'+result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script></body>');
new Script(html.split('<script>').at(-1).split('</script>')[0]);
await write('Guangzai-V16.2.html',html);
await write('../启动光崽.bat','@echo off\r\ncd /d "%~dp0"\r\nif exist "app/dev_server.py" cd app\r\npython -X utf8 -B dev_server.py --open\r\nif errorlevel 1 pause\r\n');
const digest=createHash('sha256').update(html).digest('hex').toUpperCase();
await write('V16.2-交付校验.txt','Guangzai-V16.2.html\r\nSHA-256 '+digest+'\r\n');
execFileSync('python',['-X','utf8','package_v162.py'],{cwd:root,input:JSON.stringify([...mediaNames]),stdio:['pipe','inherit','inherit']});
console.log('V16.2',mediaNames.size,'assets',digest);

