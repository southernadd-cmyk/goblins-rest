"""Run against the real game via its UI, not private state or mocked game functions."""
from pathlib import Path
import re
import json
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
URL = (ROOT / 'index.html').as_uri()

def play(page, viewport):
    page.set_viewport_size(viewport)
    # Deterministic non-brawl/non-pocket outcomes; all accounting/UI uses real game code.
    page.add_init_script("""Math.random = () => 0.99;""")
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(URL)
    selected = page.locator('#choices button[aria-selected="true"]')
    choices = page.locator('#choices button')
    story = page.locator('#storybody')
    preview = page.locator('#preview')
    expect(page.locator('#hint')).to_contain_text('press your switch')
    expect(page.locator('#hint')).not_to_contain_text(re.compile(r'\b(?:Space|Enter|Tab)\b'))
    def pick(label):
        for _ in range(10):
            matching = choices.filter(has_text=re.compile('^'+re.escape(label)))
            target=label if matching.count() else 'More choices'
            expect(choices.filter(has_text=re.compile('^'+re.escape(target)))).to_have_count(1)
            # Move the two-switch cursor via real key events. Do not use clicks for gameplay.
            for _ in range(7):
                if selected.count() and selected.inner_text().startswith(target):
                    break
                page.keyboard.press('Space')
            expect(selected).to_have_text(re.compile('^'+re.escape(target)))
            page.keyboard.press('Enter')
            if target==label:return
        raise AssertionError('Cannot find '+label)

    def no_scroll():
        metrics = page.locator('#story').evaluate('(el) => [el.scrollHeight,el.clientHeight]')
        assert metrics[0] <= metrics[1]+2, f'Story overflows at {viewport}: {metrics} {story.inner_text()}'
    # Park the pointer on a plaque while auto-scanning: it must advance despite the pointer.
    choices.first.hover()
    expect(selected).not_to_have_text(re.compile('^Open the tavern'), timeout=5000)
    choices.filter(has_text=re.compile('^Settings')).click()
    choices.filter(has_text='Scanning: one switch auto').click()
    expect(story).to_contain_text('two switches, manual')
    expect(page.locator('#hint')).to_contain_text('Next switch')
    expect(page.locator('#hint')).to_contain_text('Select switch')
    expect(page.locator('#hint')).not_to_contain_text(re.compile(r'\b(?:Space|Enter|Tab)\b'))
    # The selected option is updated in-place and no pointer hover steals it.
    choices.first.hover()
    page.keyboard.press('Space')
    expect(selected).to_contain_text('Scan speed')
    page.keyboard.press('Space')
    expect(selected).to_contain_text('Speech')
    pick('Back')
    pick('Open the tavern')
    pick('Hire Midge')
    expect(choices.filter(has_text='Stew, ale and chickens')).to_contain_text('16 shards')
    expect(preview).to_contain_text('Adds 7 food')
    pick('Stew, ale and chickens')
    pick("Hero's breakfast")
    pick("Serve Hero's breakfast")
    pick('Your price')
    pick("Serve Hero's breakfast")
    pick('Ply the heroes')
    expect(story).to_contain_text('the warm brass key')
    expect(story).not_to_contain_text("Nix's lockpicks")
    pick('Read / menu')
    pick('Read story')
    expect(story).to_contain_text('Screen information')
    no_scroll()
    pick('Next page')
    no_scroll()
    pick('Back to decisions')
    expect(story).to_contain_text('the warm brass key')
    pick('Probe provenance')
    expect(preview).to_contain_text('the warm brass key')
    pick('Pay fair')
    expect(story.locator('h1')).to_have_text('the warm brass key')
    pick('Return it')
    expect(preview).to_contain_text('the warm brass key')
    pick('Return quietly to Nix')
    pick('More tables')
    pick('Bank 25 shards')
    expect(story).to_contain_text('Net before tribute')
    expect(story).to_contain_text('25/300')
    no_scroll()
    pick('Day details')
    expect(story).to_contain_text('Tavern status')
    no_scroll()
    pick('Next page')
    expect(story).to_contain_text('Bought stew')
    no_scroll()
    pick('Previous page')
    expect(story).to_contain_text('Tavern status')
    pick('Back to tally')
    expect(story).to_contain_text('25/300')
    pick('Open tomorrow')
    expect(story).to_contain_text('Building finished')
    pick('Buy nothing')
    pick("Villain's supper")
    pick('Your price')
    expect(story).to_contain_text('Nix repays the old loot debt')
    pick("Serve Villain's supper")
    pick('Your price')
    pick("Serve Villain's supper")
    pick('Ply the villains')
    pick('Accept her goodwill')
    expect(story).to_contain_text('the singing silver cup')
    expect(story).not_to_contain_text("the Marquis's signet")
    pick('Probe provenance')
    pick('Pay fair')
    expect(story.locator('h1')).to_have_text('the singing silver cup')
    pick('Keep or display it')
    expect(preview).to_contain_text('the singing silver cup')
    pick('Keep it for the King')
    expect(story).to_contain_text('the singing silver cup')
    pick('Call in a favour')
    pick('Guild and circle')
    pick('Villain supply deal')
    pick('Save your shards')
    pick('Bank 50 shards')
    expect(story).to_contain_text('85/300')
    no_scroll()
    pick('Day details')
    no_scroll()
    visited = [story.inner_text()]
    while choices.filter(has_text=re.compile('^Next page')).count():
        pick('Next page')
        no_scroll()
        visited.append(story.inner_text())
        assert len(visited) < 50, 'Log page loop'
    joined = ' '.join(visited)
    for event in ['Bought nothing', 'Kept the prize:', 'Called in a villain supply deal', 'Paid Midge wage']:
        assert event in joined, f'Event missing: {event}'
    pick('Back to tally')
    page.reload(wait_until='commit', timeout=90000)
    # Wait for the actual reloaded title and saved season, not the renderer's load event.
    expect(choices.filter(has_text=re.compile('^Resume the season'))).to_have_count(1, timeout=60000)
    pick('Resume the season')
    expect(story).to_contain_text('Day 2 counted')
    expect(story).to_contain_text('85/300')
    pick('Open tomorrow')
    expect(choices.filter(has_text='Swords, rope and grapples')).to_contain_text('16 shards (discounted)')
    expect(choices.filter(has_text='Stew, ale and chickens')).to_contain_text('6 shards (discounted)')
    pick('Swords, rope and grapples')
    expect(story).to_contain_text('Shards: 23')
    assert not errors, errors
    print(f'PASS {viewport}: scan, loot, all tally pages, discount and accounting')
    page.close()


PROFILE_A='a'*32
PROFILE_B='b'*32
HOST_HTML='''<!doctype html><html><body><iframe id="game" style="width:100%;height:95vh;border:none"></iframe><script>
const scan={autoScan:false,scanInterval:3000,inputSensitivity:50,spaceBrake:true,waitForSpeech:false,parking:'off',loopsBeforeParking:2};
const voice={ttsEnabled:false,voiceName:null,voiceIndex:0,rate:1.25,pitch:1,volume:.5};
const display={highContrast:true,largeText:true,reducedMotion:true,highlight:'cyan'};
localStorage.setItem('narbe-scan-settings',JSON.stringify(scan));
localStorage.setItem('narbe-voice-settings',JSON.stringify(voice));
window.events=[];
const frame=document.getElementById('game');
function send(type,settings){frame.contentWindow.postMessage({type,settings},location.origin);}
function push(){send('narbe-scan-settings-changed',scan);send('narbe-voice-settings-changed',voice);send('switch-hub-display-settings-changed',display);}
window.addEventListener('message',e=>{if(e.source!==frame.contentWindow||e.origin!==location.origin)return;events.push(e.data);
if(e.data.type==='narbe-scan-settings-request')send('narbe-scan-settings-changed',scan);
if(e.data.type==='narbe-voice-settings-request')send('narbe-voice-settings-changed',voice);
if(e.data.type==='switch-hub-display-settings-request')send('switch-hub-display-settings-changed',display);
if(e.data.type==='narbe-scan-settings-changed'){Object.assign(scan,e.data.settings);send('narbe-scan-settings-changed',scan);}
if(e.data.type==='narbe-voice-settings-changed'){Object.assign(voice,e.data.settings);send('narbe-voice-settings-changed',voice);}
});
frame.addEventListener('load',push);
window.launch=id=>frame.src='/goblins-rest/index.html?hubProfile='+id;
launch(new URLSearchParams(location.search).get('profile')||'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
</script></body></html>'''
class HostHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        from urllib.parse import urlparse
        path=urlparse(self.path).path
        if path=='/switch/':
            data=HOST_HTML.encode(); mime='text/html'
        elif path.startswith('/goblins-rest/'):
            asset=ROOT/path.removeprefix('/goblins-rest/')
            if not asset.is_file() or asset.parent!=ROOT:
                self.send_error(404);return
            data=asset.read_bytes();mime='text/javascript' if asset.suffix=='.js' else 'text/html'
        else:
            self.send_error(404);return
        self.send_response(200);self.send_header('Content-Type',mime);self.end_headers();self.wfile.write(data)
    def log_message(self,*args):pass

def check_hub(browser):
    server=ThreadingHTTPServer(('127.0.0.1',0),HostHandler)
    Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}/switch/'
    page=browser.new_page(viewport={'width':1366,'height':900},reduced_motion='reduce')
    page.add_init_script('Math.random=()=>0.99')
    page.goto(url)
    frame=page.frame_locator('#game')
    choices=frame.locator('#choices button')
    selected=frame.locator('#choices button[aria-selected="true"]')
    story=frame.locator('#storybody')
    expect(frame.locator('html')).to_have_attribute('data-highlight','cyan')
    expect(frame.locator('html')).to_have_attribute('data-contrast','high')
    expect(frame.locator('html')).to_have_attribute('data-large-text','true')
    expect(frame.locator('html')).to_have_attribute('data-motion','reduced')
    expect(frame.locator('#hint')).to_contain_text('Two-switch scanning')
    expect(frame.locator('#hint')).to_contain_text('Next switch')
    expect(frame.locator('#hint')).not_to_contain_text(re.compile(r'\b(?:Space|Enter|Tab)\b'))
    choices.first.focus()
    def press(key):
        page.keyboard.press(key);page.wait_for_timeout(70)
    def pick(label):
        for _ in range(8):
            target=label if choices.filter(has_text=re.compile('^'+re.escape(label))).count() else 'More choices'
            expect(choices.filter(has_text=re.compile('^'+re.escape(target)))).to_have_count(1)
            for _ in range(8):
                if selected.count() and selected.inner_text().startswith(target):break
                press('Space')
            expect(selected).to_have_text(re.compile('^'+re.escape(target)))
            press('Enter')
            if target==label:return
        raise AssertionError(label)
    expect(selected).to_have_count(0)
    press('Enter')
    expect(story).to_contain_text("The Goblin's Rest")
    expect(selected).to_have_count(0)
    pick('Open the tavern')
    pick('Hire Midge')
    key=f'switch-hub-save-v1:{PROFILE_A}:the-goblins-rest:season'
    saved=page.evaluate('(k)=>JSON.parse(localStorage.getItem(k))',key)
    assert saved['shards']==70 and saved['day']==1
    assert page.evaluate("localStorage.getItem('goblins-rest-save')") is None
    pick('Stew, ale and chickens');pick("Hero's breakfast");pick("Serve Hero's breakfast")
    assert page.evaluate("events.some(e=>e.type==='hub-achievement-unlocked'&&e.achievementId==='first-favourite')")
    pick('Read / menu');pick('Return to Hub');pick('Cancel')
    expect(story).to_contain_text('Gristle')
    pick('Read / menu');pick('Return to Hub');pick('Return to Hub')
    assert page.evaluate("events.some(e=>e.action==='focusBackButton')")
    page.evaluate('id=>launch(id)',PROFILE_B)
    expect(choices.filter(has_text=re.compile('^Open the tavern'))).to_have_count(1)
    expect(choices.filter(has_text=re.compile('^Resume the season'))).to_have_count(0)
    page.evaluate('id=>launch(id)',PROFILE_A)
    expect(choices.filter(has_text=re.compile('^Resume the season'))).to_have_count(1)
    # Invalid profile may play but must never use standalone save storage.
    page.evaluate("launch('invalid')")
    expect(story).to_contain_text('no valid save profile')
    choices.first.focus();pick('Open the tavern');pick('Hire nobody')
    assert page.evaluate("localStorage.getItem('goblins-rest-save')") is None
    assert page.evaluate('(k)=>JSON.parse(localStorage.getItem(k)).shards',key)==70
    page.close();server.shutdown()
    print('PASS Hub fixture: inherited display and scan preferences, neutral stop, profile saves, achievement event, explicit exit and invalid profile isolation')

with sync_playwright() as p:
    browser = p.chromium.launch()
    for viewport in [{'width':1366,'height':768}, {'width':390,'height':844}]:
        play(browser.new_page(reduced_motion='reduce' if viewport['width']<600 else 'no-preference'), viewport)
    check_hub(browser)
    browser.close()
