"""Real scoped worker and fresh isolated profile, without downloading the Hub itself."""
from pathlib import Path
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from threading import Thread
from urllib.parse import urlparse, unquote
import hashlib, json, re, os, mimetypes
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
M=json.loads((ROOT/'offline-manifest.json').read_text())
assert M['version']==hashlib.sha256(json.dumps(M['files'],separators=(',',':')).encode()).hexdigest()
assert M['totalBytes']==sum(f['bytes'] for f in M['files'])
for f in M['files']:
    data=(ROOT/f['path']).read_bytes()
    assert len(data)==f['bytes'] and hashlib.sha256(data).hexdigest()==f['sha256']
PROFILE='a'*32
KEY='switch-hub-save-v1:'+PROFILE+':the-goblins-rest:season'
HOST="""<!doctype html><iframe id="game" style="width:95vw;height:90vh;border:0"></iframe><script>
window.auto=false;window.speech=true;window.exited=false;window.words=[];
window.SwitchHubSpeech={version:1,speak(w,text,done){words.push(text);return false},cancel(){return false}};
const iframe=document.querySelector('iframe');
window.launch=(version,id)=>{window.exited=false;iframe.src='/goblins-rest/index.html?hubOffline=1&hubOfflineVersion='+version+'&hubProfile='+id};
addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==iframe.contentWindow)return;
 const reply=(type,settings)=>iframe.contentWindow.postMessage({type,settings},location.origin);
 if(e.data.type==='narbe-scan-settings-request')reply('narbe-scan-settings-changed',{autoScan:auto,scanInterval:1000,parking:'off',spaceBrake:false,inputSensitivity:50,waitForSpeech:true});
 if(e.data.type==='narbe-voice-settings-request')reply('narbe-voice-settings-changed',{ttsEnabled:speech,voiceName:'Cloud',voiceIndex:0});
 if(e.data.type==='switch-hub-display-settings-request')reply('switch-hub-display-settings-changed',{reducedMotion:true});
 if(e.data.action==='focusBackButton'){exited=true;iframe.removeAttribute('src')}
});
</script>"""
HOST_WORKER="""self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open('test-hub-shell');await c.add('/switch/');await self.skipWaiting()})()));self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));self.addEventListener('fetch',e=>{if(e.request.mode==='navigate')e.respondWith(caches.match('/switch/'))});"""
requests=[]
class Host(BaseHTTPRequestHandler):
    def do_GET(self):
        p=urlparse(self.path).path
        if p=='/switch/': data,mime=HOST.encode(),'text/html'
        elif p=='/switch/worker.js': data,mime=HOST_WORKER.encode(),'text/javascript'
        elif p.startswith('/goblins-rest/'):
            file=ROOT/unquote(p.removeprefix('/goblins-rest/') or 'index.html')
            if file.parent!=ROOT or not file.is_file(): self.send_error(404);return
            if file.name!='offline-worker.js': requests.append(p)
            data=file.read_bytes();mime='text/javascript' if file.suffix=='.js' else mimetypes.guess_type(str(file))[0] or 'application/octet-stream'
        else: self.send_error(404);return
        self.send_response(200);self.send_header('Content-Type',mime);self.end_headers();self.wfile.write(data)
    def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Host)
Thread(target=server.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{server.server_port}'
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROME_PATH'),args=['--disable-dev-shm-usage','--disable-webgl'])
    try:
        ctx=browser.new_context(viewport={'width':1366,'height':900},reduced_motion='reduce')
        ctx.add_init_script("""Math.random=()=>0.99;
           if(window!==window.top){window.spoken=[];window.spokenVoices=[];window.SpeechSynthesisUtterance=function(text){this.text=text};window.voices=[{name:'Cloud',lang:'en-GB',localService:false}];
           speechSynthesis.getVoices=()=>window.voices;
           speechSynthesis.speak=u=>{window.spoken.push(u.text);window.spokenVoices.push(u.voice?.name);setTimeout(()=>u.onend?.(),10)};
           speechSynthesis.cancel=()=>{};}
        """)
        page=ctx.new_page();page.goto(base+'/switch/')
        name=page.evaluate("""async()=>{
          const m=await (await fetch('/goblins-rest/offline-manifest.json')).json(),reg=await navigator.serviceWorker.register('/goblins-rest/offline-worker.js',{scope:'/goblins-rest/'});
          await new Promise((resolve,reject)=>{const check=()=>reg.active?.state==='activated'?resolve():setTimeout(check,50);check();setTimeout(()=>reject(Error('activation timed out')),10000)});
          await navigator.serviceWorker.register('/switch/worker.js',{scope:'/switch/'});
          const cacheName='switch-hub-offline-v1:'+m.gameId+':'+m.version,c=await caches.open(cacheName);
          for(const f of m.files){const u=new URL('/goblins-rest/'+f.path,location.origin),r=await fetch(u),b=await r.clone().arrayBuffer(),hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');if(!r.ok||b.byteLength!==f.bytes||hash!==f.sha256)throw Error(f.path);await c.put(u,r)}
          await c.put('/goblins-rest/unlisted.txt',new Response('not listed'));
          await(await caches.open('switch-hub-offline-meta-v1')).put('/goblins-rest/offline-installed.json',new Response(JSON.stringify({...m,cacheName,game:{id:m.gameId}})));
          await navigator.serviceWorker.ready;return cacheName;
        }""")
        page.wait_for_timeout(500);count=len(requests);ctx.set_offline(True)
        def launch(auto=False,version=M['version']):
            page.evaluate('([a,v,id])=>{window.auto=a;launch(v,id)}',[auto,version,PROFILE])
            return page.frame_locator('#game')
        frame=launch();expect(frame.locator('#phase')).to_contain_text("The Goblin's Rest")
        expect(frame.locator('#hint')).to_contain_text('Offline speech unavailable')
        frame.locator('body').evaluate('el=>{el.tabIndex=-1;el.focus()}')
        def pick(label,auto=False):
            choices=frame.locator('#choices button')
            selected=frame.locator('#choices button[aria-selected="true"]')
            for _ in range(10):
                target=label if choices.filter(has_text=re.compile('^'+re.escape(label))).count() else 'More choices'
                if auto: expect(selected).to_have_text(re.compile('^'+re.escape(target)),timeout=16000)
                else:
                    for _ in range(10):
                        if selected.count() and selected.inner_text().startswith(target):break
                        page.keyboard.press('Space');page.wait_for_timeout(120)
                    expect(selected).to_have_text(re.compile('^'+re.escape(target)))
                page.keyboard.press('Enter');page.wait_for_timeout(180)
                if target==label:return
            raise AssertionError(label)
        for label in ['Open the tavern','Hire Midge','Stew, ale and chickens',"Hero's breakfast","Serve Hero's breakfast"]:pick(label)
        saved=page.evaluate('(k)=>JSON.parse(localStorage.getItem(k))',KEY)
        assert saved['day']==1 and saved['shards']==70
        assert page.evaluate("words.length")==0
        assert frame.locator('body').evaluate('()=>spoken.length')==0
        assert frame.locator('body').evaluate("async()=> (await fetch('unlisted.txt')).status")==503
        for label in ['Read / menu','Return to Hub','Return to Hub']:pick(label)
        page.wait_for_function('exited')
        cdp=ctx.new_cdp_session(page);cdp.send('ServiceWorker.enable');cdp.send('ServiceWorker.stopAllWorkers');cdp.detach()
        page.close();page=ctx.new_page();page.goto(base+'/switch/')
        frame=launch(True)
        expect(frame.locator('#hint')).to_contain_text('Offline speech unavailable')
        frame.locator('body').evaluate('el=>{el.tabIndex=-1;el.focus()}')
        pick('Resume the season',True);expect(frame.locator('#storybody')).to_contain_text('Morning restored')
        assert page.evaluate('(k)=>JSON.parse(localStorage.getItem(k))',KEY)==saved
        assert page.evaluate("words.length")==0
        # Wait for Speech really advances on a device with no local voice.
        selected=frame.locator('#choices button[aria-selected="true"]');expect(selected).to_have_count(1,timeout=6000)
        before=selected.inner_text();expect(selected).not_to_have_text(before,timeout=5000)
        assert frame.locator('body').evaluate('()=>spoken.length')==0
        # A newly available local device voice must be used without altering
        # the saved network preference; failure returns to the visual scanner.
        assert frame.locator('body').evaluate("""()=>new Promise(resolve=>{
          voices.push({name:'Device',lang:'en-GB',localService:true});
          const preferred=window.__GR.settings.voiceName;
          const started=speak('Offline device test',()=>resolve(spokenVoices.at(-1)==='Device'&&window.__GR.settings.voiceName===preferred));
          if(!started)resolve(false);
        })""")
        frame=launch(False,'f'*64);expect(frame.get_by_text(re.compile('downloaded game is incomplete'))).to_be_visible()
        page.evaluate('async n=>await(await caches.open(n)).delete("/goblins-rest/index.html")',name)
        frame=launch();expect(frame.get_by_text(re.compile('downloaded game is incomplete'))).to_be_visible()
        assert len(requests)==count, requests[count:]
        ctx.set_offline(False);online=ctx.new_page();online.goto(base+'/goblins-rest/')
        expect(online.locator('#phase')).to_contain_text("The Goblin's Rest")
        assert len(requests)>count
        print('PASS offline first launch, manual tavern actions, saved checkpoint, worker restart, one-switch Wait for Speech with no local voice, resume, return, stale/unlisted/missing resource rejection, normal online launch')
    finally:
        browser.close();server.shutdown();server.server_close()
