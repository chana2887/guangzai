"""Package a reproducible source tree and the application together. Invoked by build.mjs."""
import json
from pathlib import Path
import sys
import zipfile
root=Path(__file__).resolve().parent
common=['dev_server.py','projection_window.py','README.md','先读我-V16.2-现场操作.txt','V16.2-交付校验.txt']
assets=['public/animations/'+name for name in sorted(set(json.load(sys.stdin))|{'manifest.json'})]
src=['build.mjs','package_v162.py','package.json','package-lock.json','public/fox.svg']+assets
for pattern in ('core/*.js','core/*.json','show/*.js','show/index.html','public/*.css','public/js/*.js',
                'tools/motion.py','tests/test_v16*.mjs','tests/test_movement.mjs','tests/test_show.mjs','tests/test_display.mjs',
                'tests/browser_v16*.cjs','tests/browser_hold.cjs','tests/browser_motion.cjs','tests/browser_journey.cjs',
                'tests/ai_mock.py','tests/browser_ai.cjs','tests/browser_return.cjs','tests/browser_projection.cjs','guangzai_s3_4keys_noservo/*.ino','guangzai_s3_4keys_noservo/*.h',
                'guangzai_s3_4keys_noservo/platformio.ini','guangzai_s3_4keys_noservo/README.md','guangzai_s3_4keys_noservo/boards/*.json'):
    src.extend(p.relative_to(root).as_posix() for p in root.glob(pattern) if p.name!='app.bundle.js')
dest=root.parent/'光崽-完整版.zip'
with zipfile.ZipFile(dest.with_suffix('.tmp'),'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
    for name in sorted(set(common+src+['Guangzai-V16.2.html','启动光崽.bat'])):
        top=name in ('启动光崽.bat','先读我-V16.2-现场操作.txt')
        source=(root.parent if top else root)/name
        z.write(source,('光崽/' if top else '光崽/app/')+name)
dest.with_suffix('.tmp').replace(dest)
