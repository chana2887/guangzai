from pathlib import Path
import zipfile
root=Path('.')
source=Path(__file__).resolve().parent.parent/"Guangzai-V16-源码包.zip"
field=Path(__file__).resolve().parent.parent/"Guangzai-V16-现场包.zip"
fw=Path(__file__).resolve().parent.parent/"Guangzai-V16-S3四键固件源码.zip"
paths=["build.mjs","build_offline.py","package_v16.py","package.json","package-lock.json","dev_server.py","core","show","tests","public","README.md","HANDOFF.md","V16-交付校验.txt","光崽V16-改进与验收方案.md","guangzai_s3_4keys_noservo"]
media=set(["whitefox-idle-tail.webm","fox-look.webm","fox-look-right.webm","whitefox-pat-paw.webm","fox-curious.webm","whitefox-play-spin.webm","fox-happy.webm","whitefox-grumpy-tired.webm","whitefox-sleep-loop.webm","fox-turn.webm","whitefox-hop.webm","whitefox-idle.webm","fox-wave.webm","fox-wave-right.webm","whitefox-sit.webm","whitefox-intro.webm","whitefox-idle-calm.webm","whitefox-pat.webm","whitefox-play.webm","whitefox-grumpy.webm","whitefox-sleep.webm","whitefox-calm.webm","whitefox-run-left.webm","whitefox-side-left.webm","whitefox-return-left.webm","whitefox-run-right.webm","whitefox-side-right.webm","whitefox-return-right.webm","whitefox-field-intro.webm","whitefox-sleep-intro.webm","outfit-scarf-idle.webm","outfit-scarf-glance.webm","outfit-scarf-sleep.webm","outfit-scarf-wake.webm","outfit-scarf-doze.webm","outfit-scarf-look-left.webm","outfit-scarf-look-right.webm","outfit-scarf-happy.webm","outfit-scarf-poster.png","outfit-scarf-poster-alpha.png","outfit-forest-idle.webm","outfit-forest-glance.webm","outfit-forest-sleep.webm","outfit-forest-wake.webm","outfit-forest-doze.webm","outfit-forest-look-left.webm","outfit-forest-look-right.webm","outfit-forest-happy.webm","outfit-forest-poster.png","outfit-forest-poster-alpha.png","outfit-navy-idle.webm","outfit-navy-glance.webm","outfit-navy-sleep.webm","outfit-navy-wake.webm","outfit-navy-doze.webm","outfit-navy-look-left.webm","outfit-navy-look-right.webm","outfit-navy-happy.webm","outfit-navy-poster.png","outfit-navy-poster-alpha.png","outfit-mint-idle.webm","outfit-mint-glance.webm","outfit-mint-sleep.webm","outfit-mint-wake.webm","outfit-mint-doze.webm","outfit-mint-look-left.webm","outfit-mint-look-right.webm","outfit-mint-happy.webm","outfit-mint-poster.png","outfit-mint-poster-alpha.png","outfit-moon-idle.webm","outfit-moon-glance.webm","outfit-moon-sleep.webm","outfit-moon-wake.webm","outfit-moon-doze.webm","outfit-moon-look-left.webm","outfit-moon-look-right.webm","outfit-moon-happy.webm","outfit-moon-poster.png","outfit-moon-poster-alpha.png","outfit-cloud-idle.webm","outfit-cloud-glance.webm","outfit-cloud-sleep.webm","outfit-cloud-wake.webm","outfit-cloud-doze.webm","outfit-cloud-look-left.webm","outfit-cloud-look-right.webm","outfit-cloud-happy.webm","outfit-cloud-poster.png","outfit-cloud-poster-alpha.png","scene-study.webp","scene-meadow.webp","scene-woods.webp","scene-maple.webp","scene-snow.webp","scene-crystal.webp","scene-cloudscape.webp","scene-field.webp","scene-lotus.webp","scene-forest.webp","scene-library.webp","fox-idle.png","fox-idle-alpha.png"])
def addtree(z,base,filtermedia=False):
 for f in base.rglob('*'):
  if not f.is_file() or any(x in f.parts for x in ['node_modules','.pio','__pycache__','.git']):continue
  if filtermedia and f.parent.name=='animations' and f.name not in media:continue
  if f.suffix=='.mp4':continue
  z.write(f,f.relative_to(root).as_posix(),compress_type=zipfile.ZIP_DEFLATED,compresslevel=6)
with zipfile.ZipFile(source,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
 for item in paths:
  p=root/item
  if p.is_dir():addtree(z,p,item=='public')
  elif p.is_file():z.write(p,p.relative_to(root).as_posix())
with zipfile.ZipFile(field,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
 for p in [root/'V16-交付校验.txt',root/'Guangzai-V16.html',root/'Play-V16.bat',root/'README.md',root/'先读我-V16-现场操作.txt']:
  if p.exists():z.write(p,p.name)
with zipfile.ZipFile(fw,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
 for p in (root/'guangzai_s3_4keys_noservo').rglob('*'):
  if p.is_file() and not any(x in p.parts for x in ['.pio','__pycache__']):z.write(p,p.relative_to(root/'guangzai_s3_4keys_noservo').as_posix())
print('deliveries',source.stat().st_size,field.stat().st_size,fw.stat().st_size)
