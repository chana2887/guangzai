"""Test the real HTTP handler with an in-memory connection, no live server needed."""
import io
import json
import re
import unittest
from http.client import HTTPResponse
from pathlib import Path
from tempfile import TemporaryDirectory

from companion import Companion
from hardware import HardwareBridge
from server import Handler, PUBLIC
from test_companion import Clock, LocalProvider


class Wire:
    def __init__(self, request):
        self.request = request
        self.response = io.BytesIO()

    def makefile(self, mode, *args):
        return io.BytesIO(self.request)

    def sendall(self, data):
        self.response.write(data)


class DisplayAPI(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.test_db = Path(temp.name)/"test.sqlite3"
        self.app = Companion(self.test_db, HardwareBridge(), LocalProvider(), Clock())

    def request(self, path, payload=None, extra="", status=200):
        method = "POST" if payload is not None else "GET"
        body = json.dumps(payload).encode() if payload is not None else b""
        headers = (f"{method} {path} HTTP/1.1\r\nHost: 127.0.0.1:8888\r\n"
                   f"Content-Type: application/json\r\nContent-Length: {len(body)}\r\n{extra}\r\n")
        wire = Wire(headers.encode() + body)
        Handler(wire, ("127.0.0.1", 50000), None, companion=self.app, port=8888)
        response = HTTPResponse(Wire(wire.response.getvalue()))
        response.begin()
        self.assertEqual(response.status, status, path)
        data = response.read()
        return json.loads(data) if path.startswith("/api/") else data

    def test_projection_calibration(self):
        defaults = dict(flipX=False,flipY=True,grid=False,rotation=0,x=0,y=0,scale=100)
        self.assertEqual(self.request('/api/state')['optics'],defaults)
        options = dict(defaults,scale=90,x=-8,y=2,rotation=90,grid=True)
        self.assertTrue(self.request('/api/optics', options)['accepted'])
        for bad in [dict(scale=141),dict(rotation=32),dict(grid=1),dict(x=True),dict(z=0)]:
            self.request('/api/optics',dict(options,**bad),status=400)
        self.assertEqual(self.request('/api/state')['optics'],options)
        self.app = Companion(self.test_db, HardwareBridge(), LocalProvider(), Clock())
        self.assertEqual(self.request('/api/state')['optics'],options)

    def test_board_to_pet(self):
        bridge = self.app.hardware
        self.assertTrue(bridge.ingest(b'GZK1,0,BOOT'))
        initial = self.request('/api/state')['menu']
        self.assertTrue(bridge.ingest(b'GZK1,1,C'))
        updated = self.request('/api/state')['menu']
        self.assertNotEqual(initial,updated)
        self.assertFalse(bridge.ingest(b'GZK1,1,C'))
        self.assertEqual(updated,self.request('/api/state')['menu'])

    def test_menu_and_storage(self):
        self.assertTrue(self.request('/api/health')['ok'])
        self.request('/api/chat', {'text':'我喜欢摄影'})
        fact = self.request('/api/history?type=facts')['items'][0]
        self.assertTrue(self.request('/api/archive', {'id':fact['id']})['accepted'])
        self.assertEqual(self.request('/api/history?type=facts')['items'], [])
        state = self.request('/api/interact', {'action':'echo'})['state']
        self.assertEqual(state['echo']['phase'], 'watch')
        result = self.request('/api/button', {'key':'center','choice':3,'revision':state['menu']['revision']})
        self.assertTrue(result['accepted'])
        self.assertFalse(self.request('/api/state')['menu']['kind'])
        if "trip" in state:
            state = self.request('/api/interact', {'action':'trip'})['state']
            self.assertEqual(len(state['trip']['stops']),7)
            self.assertEqual(state['menu']['kind'],'trip_choice')

    def test_static_assets_and_controls(self):
        doc = self.request('/').decode()
        ids = re.findall(r'\bid="([^"]+)"',doc)
        self.assertEqual(len(ids),len(set(ids)))
        for path in (PUBLIC/'js').glob('*.js'):
            script = self.request('/js/' + path.name).decode()
            for element in re.findall(r"(?:element|el)\('([^']+)'\)", script):
                self.assertIn(element,ids,path.name)
        for path in re.findall(r'(?:href|src)="(/[^"]+)"', doc):
            self.assertTrue(self.request(path),path)
        spec = json.loads(self.request('/animations/manifest.json'))
        for scene in spec['scenes'].values():
            self.assertTrue(self.request('/animations/' + scene))
        self.assertNotEqual(spec['clips']['pat'],spec['clips']['feed'])
        for costume in spec["outfits"].values():
            self.assertEqual(len({costume["clips"][key] for key in ('look-left','look-right','idle_hop')}),3)
            self.assertNotEqual(costume["clips"]["pat"],costume["clips"]["feed"])
            for poster in [costume["poster"],costume["poster"].replace('.png','-alpha.png')]:
                self.assertTrue((PUBLIC/'animations'/poster).is_file())
        clips = set(spec["clips"].values())
        for costume in spec["outfits"].values():
            clips.update(costume["clips"].values())
        self.assertTrue(clips.issubset(set(spec["transparent"])))
        for clip in spec['transparent']:
            for filename in (clip,clip.replace('.mp4','.webm')):
                self.assertEqual(len(self.request('/animations/'+filename,extra="Range: bytes=0-31\r\n",status=206)),32)
