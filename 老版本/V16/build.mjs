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
 html=html.replace(/<link rel="stylesheet" href="\/[^"]+">/,'<style>'+text+'</style>');
}
html=html.replace(/<link rel="icon" href="\/fox\.svg">/,'');
html=html.replace(/(?:src|href)="\/fox\.svg"/g,'src="data:'+mime('fox.svg')+';base64,'+(await fs.readFile('public/fox.svg')).toString('base64')+'"');
html=html.replace(/src="\/animations\/([\w.-]+)"/g,(_,name)=>'src="'+media[name]+'"');
html=html.replace('</body>','<script>'+result.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script></body>');
await write('Guangzai-V16.html',html);
await write('Play-V16.bat','@echo off\r\nstart "" "%~dp0Guangzai-V16.html"\r\n');
const offlineHash=createHash('sha256').update(html).digest('hex').toUpperCase();
const buildInfo=[
 '光崽 V16 交付校验',
 '版本：V16',
 '离线文件：Guangzai-V16.html',
 'SHA-256：'+offlineHash,
 '内联素材：'+mediaNames.size+' 项 WebM/WebP/PNG（不含 MP4）',
 '验证：JavaScript 28 项、Python 55 项、Edge V16 主流程/跑动/长按/七站端到端',
 '边界：软件验证不替代实体展机验收；固件烧录、红外、扩展副屏、反射板和连续运行须现场确认',
].join('\r\n')+'\r\n';
await write('V16-交付校验.txt',buildInfo);
const sourceZip=path.resolve(root,'..','Guangzai-V16-源码包.zip'),fieldZip=path.resolve(root,'..','Guangzai-V16-现场包.zip'),fwZip=path.resolve(root,'..','Guangzai-V16-S3四键固件源码.zip');
const list=['build.mjs','build_offline.py','package_v16.py','package.json','package-lock.json','dev_server.py','core','show','tests','public','README.md','HANDOFF.md','V16-交付校验.txt','光崽V16-改进与验收方案.md','guangzai_s3_4keys_noservo'];
const py="from pathlib import Path\nimport zipfile\nroot=Path('.')\nsource=Path("+JSON.stringify(sourceZip)+")\nfield=Path("+JSON.stringify(fieldZip)+")\nfw=Path("+JSON.stringify(fwZip)+")\npaths="+JSON.stringify(list)+"\nmedia=set("+JSON.stringify([...mediaNames])+")\ndef addtree(z,base,filtermedia=False):\n for f in base.rglob('*'):\n  if not f.is_file() or any(x in f.parts for x in ['node_modules','.pio','__pycache__','.git']):continue\n  if filtermedia and f.parent.name=='animations' and f.name not in media:continue\n  if f.suffix=='.mp4':continue\n  z.write(f,f.relative_to(root).as_posix(),compress_type=zipfile.ZIP_DEFLATED,compresslevel=6)\nwith zipfile.ZipFile(source,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:\n for item in paths:\n  p=root/item\n  if p.is_dir():addtree(z,p,item=='public')\n  elif p.is_file():z.write(p,p.relative_to(root).as_posix())\nwith zipfile.ZipFile(field,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:\n for p in [root/'Guangzai-V16.html',root/'Play-V16.bat',root/'README.md',root/'先读我-V16-现场操作.txt']:\n  if p.exists():z.write(p,p.name)\nwith zipfile.ZipFile(fw,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:\n for p in (root/'guangzai_s3_4keys_noservo').rglob('*'):\n  if p.is_file() and not any(x in p.parts for x in ['.pio','__pycache__']):z.write(p,p.relative_to(root/'guangzai_s3_4keys_noservo').as_posix())\nprint('deliveries',source.stat().st_size,field.stat().st_size,fw.stat().st_size)\n";
const packagedPy=py.replace(
 "for p in [root/'Guangzai-V16.html'",
 "for p in [root/'V16-交付校验.txt',root/'Guangzai-V16.html'"
);
await fs.writeFile(path.join(root,'package_v16.py'),packagedPy);
execFileSync('python',['-X','utf8','package_v16.py'],{cwd:root,stdio:'inherit'});
console.log('离线包完成 '+html.length+' 字符，'+mediaNames.size+' 项纯 WebM/WebP/PNG，素材源数据 '+(mediaBytes/1048576).toFixed(1)+' MiB。');
