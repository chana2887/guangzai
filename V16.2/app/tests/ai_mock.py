"""Execute the real browser and proxy with a local substitute for /chat/completions."""
import json
import os
from pathlib import Path
import sys
import threading
import subprocess
from http.server import ThreadingHTTPServer,BaseHTTPRequestHandler

root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
import dev_server

calls=[]
class Mock(BaseHTTPRequestHandler):
    def do_POST(self):
        assert self.path=='/chat/completions'
        assert self.headers['Authorization']=='Bearer test-only'
        body=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        assert body['response_format']=={'type':'json_object'}
        context=json.loads(body['messages'][-1]['content'])
        calls.append(context)
        output={'reply':'模拟回复，记住你喜欢水彩画啦。','facts':[
            {'key':'like','category':'艺术','value':'水彩画'},
            {'key':'like','value':'虚构'}]}
        content=json.dumps(output) if len(calls)<=2 else ' '
        result=json.dumps({'choices':[{'message':{'content':content}}]}).encode()
        self.send_response(200)
        self.send_header('Content-Length',str(len(result)))
        self.end_headers()
        self.wfile.write(result)

with ThreadingHTTPServer(('127.0.0.1',0),Mock) as mock, ThreadingHTTPServer(('127.0.0.1',0),dev_server.Handler) as app:
    os.environ['GUANGZAI_CHAT_URL']=f'http://127.0.0.1:{mock.server_port}/chat/completions'
    app.provider=dev_server.ChatProvider(key='test-only')
    for server in [mock,app]:
        threading.Thread(target=server.serve_forever,daemon=True).start()
    try:
        subprocess.run(['node','tests/browser_v161.cjs',f'http://127.0.0.1:{app.server_port}/','mock'],cwd=root,check=True)
        assert len(calls)==3
        assert calls[0]=={'text':'你好，请只回复连接成功。'} and calls[1]['text']=='最近迷上了水彩画'
        assert any(row[1]=='水彩画' for row in calls[2]['memories'])
        calls.clear()
        endpoint=os.environ.pop('GUANGZAI_CHAT_URL')
        app.provider=dev_server.ChatProvider(key='')
        subprocess.run(['node','tests/browser_ai.cjs',f'http://127.0.0.1:{app.server_port}/',endpoint],cwd=root,check=True)
        assert len(calls)==3 and all('_provider' not in c for c in calls)
        print('PASS structured memory, bounded context, fallback, no calls in demo')
    finally:
        app.shutdown()
        mock.shutdown()

