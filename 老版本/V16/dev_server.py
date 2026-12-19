from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
import mimetypes
from pathlib import Path
from urllib.parse import urlsplit
ROOT=Path(__file__).resolve().parent
PUBLIC=ROOT/'public'
class Handler(SimpleHTTPRequestHandler):
 extensions_map={**SimpleHTTPRequestHandler.extensions_map,'.js':'application/javascript','.json':'application/json','.webm':'video/webm','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.css':'text/css'}
 def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(ROOT),**kwargs)
 def translate_path(self,path):
  url=urlsplit(path).path
  if url in ('/','/index.html'):return str(ROOT/'show'/'index.html')
  if url=='/app.js':return str(ROOT/'show'/'app.bundle.js')
  if url.startswith('/animations/'):return str(PUBLIC/'animations'/url.removeprefix('/animations/'))
  if url.startswith('/js/'):return str(PUBLIC/'js'/url.removeprefix('/js/'))
  candidate=(ROOT/url.lstrip('/')).resolve()
  if candidate.is_file() or candidate.is_dir():return str(candidate)
  candidate=(PUBLIC/url.lstrip('/')).resolve()
  return str(candidate) if candidate==PUBLIC or PUBLIC in candidate.parents else str(ROOT/'404')
 def end_headers(self):
  self.send_header('Cache-Control','no-store')
  super().end_headers()
if __name__=='__main__':
 print('光崽 V16 开发页：http://127.0.0.1:8765/')
 ThreadingHTTPServer(('127.0.0.1',8765),Handler).serve_forever()
