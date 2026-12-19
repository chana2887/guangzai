from pathlib import Path
import re,base64,json,subprocess,server,journey,pastimes,quotes,tempfile,dataclasses
p=Path('public')
def read(f):return (p/f).read_text('utf8')
def uri(path):return 'data:'+{'.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.mp4':'video/mp4','.webm':'video/webm'}[path.suffix]+';base64,'+base64.b64encode(path.read_bytes()).decode()
with tempfile.TemporaryDirectory() as d:
 state=server.Companion(Path(d)/'trial.db',server.HardwareBridge()).state()
state['optics']['flipY']=False
import pet,notebook
params=dict(initial=state,groups=notebook.ACTIVITY_GROUPS,stages=pet.STAGES,ranks=pet.BOND_LEVELS,rewards=pet.REWARDS,route=[(s._asdict() if hasattr(s,"_asdict") else dataclasses.asdict(s)) for s in journey.STOPS],quotes=[(s._asdict() if hasattr(s,"_asdict") else dataclasses.asdict(s)) for s in quotes.QUOTES],jokes=pastimes.JOKES,riddles=pastimes.RIDDLES,manifest=json.loads(read('animations/manifest.json')))
pre=''.join('const '+k+'='+json.dumps(v,ensure_ascii=False)+';\n' for k,v in params.items())
logic=Path('offline.js').read_text('utf8')
test=pre+logic+"""
(async()=>{for(let action of ['pat','feed','play','quote','joke','quiz','outfit','room','echo','focus','sleep','trip']){
let res=await request('/api/interact',{body:{action}});if(res.state.menu.kind)await request('/api/button',{body:{key:'center',choice:0}})}
console.log((await request('/api/state')).trip.completed)})()
"""
subprocess.run(['node','-'],input=test.encode(),check=True)
js=pre+'\n'+logic+'\n'
for mod,ex in [('display','Display'),('speech','SpeechBubble'),('studio','artwork,renderStudio,bindPet'),('journey','renderJourney')]:
 code=read('js/'+mod+'.js').replace('export ','')
 code=re.sub('      const response = await fetch\\(ANIMATIONS.*?const manifest = await response.json\\(\\);','',code,flags=re.S)
 code=code.replace("'/animations/fox-idle.png'","asset('fox-idle.png')").replace("'/animations/fox-idle-alpha.png'","asset('fox-idle-alpha.png')")
 code=re.sub(r'`/animations/\$\{([^}]+)\}`',r'asset(\1)',code)
 code=code.replace("'/animations/scene-' + stop.room + '.webp'","asset('scene-'+stop.room+'.webp')").replace("""'url("/animations/scene-' + stop.room + '.webp")'""","""'url("'+asset('scene-'+stop.room+'.webp')+'")'""")
 if mod=='display':
  code=code.replace("asset(outfit.poster) : DEFAULT_POSTER","outfit.poster : 'fox-idle.png'").replace('const poster = this.withBackground ? basePoster.replace','const poster = asset(this.withBackground ? basePoster.replace').replace("'-alpha.png') : basePoster;", "'-alpha.png') : basePoster);")
 js+='\nconst {'+ex+'}=(()=>{'+code+'\nreturn {'+ex+'}})();\n'
app=Path('show/app.js').read_text('utf8')
app=Path('show/story.js').read_text('utf8')+'\n'+app+'\n'+Path('show/console.js').read_text('utf8')
js+='\n(()=>{'+app+'})();'
print([l[:110] for l in js.splitlines() if 'fetch(' in l or '/animations/' in l])
subprocess.run(['node','--check','-'],input=js.encode(),check=True)
assets={f.name:uri(f) for f in (p/'animations').iterdir() if f.suffix in ('.mp4','.webm','.png','.webp')}
html=Path('show/index.html').read_text('utf8')
html=html.replace('data-icon="outfit">换装','data-icon="outfit" title="按 W 快速换装">换装 · W')
html=html.replace('/fox.svg',uri(p/'fox.svg')).replace('/animations/fox-idle.png',assets['fox-idle.png'])
for f in ['style.css','studio.css','journey.css','showcase.css']:
 css=re.sub(r'url\([\x22\x27]?/?animations/([\w.-]+)[\x22\x27]?\)',lambda m:'url('+assets[m[1]]+')',read(f))
 html=html.replace('<link rel="stylesheet" href="/'+f+'">','<style>'+css+'</style>')
html=html.replace('<script type="module" src="/js/app.js"></script>','')
js='const media='+json.dumps(assets)+';\n'+Path('show/assets.js').read_text('utf8')+'\n'+js
subprocess.run(['node','--check','-'],input=js.encode(),check=True)
out=html.replace('</body>','<script type="module">'+js+'</script></body>')
Path('../Guangzai-V15.html').write_bytes(out.encode())
print("V15 ready",len(out))
