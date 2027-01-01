"""Run against the real game via its UI, not private state or mocked game functions."""
from pathlib import Path
import re
import os
import sys
import json
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]


def review(label):
    """The heading of the banking review, which has to be confirmed separately."""
    return re.compile('^'+re.escape(label)+r'\?$')


def settle(page):
    """Leave the gap that tells a decision from the bounce of the press before it."""
    page.wait_for_timeout(750)


def play(page, viewport, url):
    page.set_viewport_size(viewport)
    page.emulate_media(reduced_motion="reduce")
    # Deterministic non-brawl/non-pocket outcomes; all accounting/UI uses real game code.
    page.add_init_script("""Math.random = () => 0.99; localStorage.setItem('goblins-rest-settings',JSON.stringify({speech:false,...JSON.parse(localStorage.getItem('goblins-rest-settings')||'{}')}));""")
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(url)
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
    expect(story).to_contain_text('Rivet is first in line')
    expect(story).to_contain_text('hot breakfast in racing colours')
    expect(choices.filter(has_text='Hire nobody')).to_have_count(1)
    assert_chest(page, viewport['width'] <= 390)
    pick('Hire Midge')
    expect(choices.filter(has_text='Stew, ale and chickens')).to_contain_text('16 shards')
    expect(preview).to_contain_text('Adds 7 food')
    expect(preview).to_contain_text('now 9')
    expect(preview).to_contain_text('Pay 16 shards')
    expect(preview).to_contain_text('54 shards left')
    expect(preview).to_contain_text('Reserve 4 for wages and upkeep')
    expect(preview).to_contain_text('Plain requests still short: 1 curios')
    expect(story).to_contain_text('Plain requests if all buy')
    expect(choices.filter(has_text='Maps, charms and a crown')).to_have_attribute('aria-description',re.compile('All forecast plain requests covered'))
    pick('Stew, ale and chickens')
    pick("Hero's breakfast")
    pick("Serve Hero's breakfast")
    expect(story).to_contain_text('tips 4 shards')
    pick('Your price')
    pick("Serve Hero's breakfast")
    pick('Ply the heroes')
    expect(story).to_contain_text('the warm brass key')
    expect(story).not_to_contain_text("Nix's lockpicks")
    if viewport['width'] in (360,390,844):
        # Follow the switch path through every story block and back to the
        # original choice. Page turns must leave the ledger and day alone.
        def visible_blocks():
            return story.evaluate("""el=>Array.from(el.children)
                .filter(n=>n.getClientRects().length).map(n=>n.textContent)""")
        expected=story.evaluate('el=>Array.from(el.children,n=>n.textContent)')
        original=visible_blocks()
        before=page.locator('header').inner_text()
        read=[]
        for _ in range(20):
            assert choices.count()<=6
            assert page.evaluate('scrollY===0 && document.documentElement.scrollHeight<=innerHeight')
            read.extend(visible_blocks())
            if choices.filter(has_text='First story page').count():
                pick('First story page')
                break
            pick('Next story page')
        else:
            raise AssertionError('Story did not wrap')
        assert read==expected and visible_blocks()==original
        assert page.locator('header').inner_text()==before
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
    expect(story).to_contain_text('Reserve: 24 shards')
    expect(story).to_contain_text('Wages 4, upkeep 0, tomorrow’s food lot 16')
    no_scroll()
    pick('Bank 25 shards')
    expect(story.locator('h1')).to_have_text(review('Bank 25 shards'))
    no_scroll()
    settle(page)
    pick('Bank 25 shards')
    expect(story).to_contain_text('Net before tribute')
    expect(story).to_contain_text('25/300')
    expect(story.locator('.ledger-trend')).to_have_count(0)
    day1=page.evaluate("JSON.parse(localStorage.getItem('goblins-rest-save')).recentLedgers")
    assert len(day1)==1 and day1[0]['day']==1, day1
    no_scroll()
    when_focused=choices.filter(has_text=re.compile('^Day details'))
    expect(selected).to_contain_text('Open tomorrow')
    for _ in range(8):
        page.keyboard.press('Tab')
        if when_focused.evaluate('el => el === document.activeElement'):break
    expect(when_focused).to_be_focused()
    page.keyboard.press('Enter')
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
    expect(story).to_contain_text('Reserve: 15 shards')
    expect(story).to_contain_text('Wages 4, upkeep 1, tomorrow’s food lot 6 (discounted)')
    no_scroll()
    pick('Bank 50 shards')
    expect(story.locator('h1')).to_have_text(review('Bank 50 shards'))
    no_scroll()
    settle(page)
    pick('Bank 50 shards')
    expect(story).to_contain_text('85/300')
    trend=story.locator('.ledger-trend').inner_text()
    assert 'from yesterday' in trend or 'Same as yesterday' in trend, trend
    days=page.evaluate("JSON.parse(localStorage.getItem('goblins-rest-save')).recentLedgers")
    assert days[0]==day1[0] and days[1]['day']==2, days
    net=lambda l:l['takings']-l['costs']-l['wages']-l['upkeep']
    delta=net(days[1])-net(days[0])
    assert trend.startswith(('Up '+str(delta)) if delta>0 else ('Down '+str(-delta)) if delta<0 else 'Same'), trend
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
    if viewport['width']==1366:
        # A saved season must not appear to be reset when reading the title's menus.
        saved_bytes=page.evaluate("localStorage.getItem('goblins-rest-save')")
        expect(story).to_contain_text('85 in the chest')
        expect(page.locator('header')).to_be_hidden()
        pick('How to play')
        expect(page.locator('header')).to_be_hidden()
        pick('Regulars handbook')
        expect(page.locator('header')).to_be_hidden()
        pick('Heroes guild regulars')
        expect(page.locator('header')).to_be_hidden()
        pick('Back to handbook groups')
        pick('Back')
        pick('Back')
        pick('Settings')
        expect(page.locator('header')).to_be_hidden()
        expect(choices.locator('small').first).to_contain_text('Select')
        expect(page.locator('#choices')).not_to_contain_text('Tap to')
        pick('More settings')
        expect(page.locator('header')).to_be_hidden()
        expect(page.locator('#choices')).not_to_contain_text('Tap to')
        pick('Back to settings')
        pick('Back')
        pick('Start a new season')
        expect(page.locator('header')).to_be_hidden()
        pick('Cancel')
        assert page.evaluate("localStorage.getItem('goblins-rest-save')")==saved_bytes
    pick('Resume the season')
    expect(page.locator('header')).to_be_visible()
    expect(page.locator('#h-tribute')).to_contain_text('85/300')
    expect(story).to_contain_text('Day 2 counted')
    expect(story).to_contain_text('85/300')
    expect(story.locator('.ledger-trend')).to_have_text(trend)
    assert page.evaluate("JSON.parse(localStorage.getItem('goblins-rest-save')).recentLedgers")==days
    if viewport['width']==1366:
        # Campaign-origin settings and handbook still show the real active figures.
        pick('Settings')
        expect(page.locator('#h-tribute')).to_contain_text('85/300')
        expect(page.locator('header')).to_be_visible()
        pick('More settings')
        expect(page.locator('header')).to_be_visible()
        pick('Back to settings')
        pick('Back')
        pick('Regulars handbook')
        expect(page.locator('header')).to_be_visible()
        pick('Back')
        pick('Exit to title')
        pick('How to play')
        expect(page.locator('header')).to_be_hidden()
        pick('Back')
        pick('Resume the season')
    pick('Open tomorrow')
    expect(choices.filter(has_text='Swords, rope and grapples')).to_contain_text('16 shards (discounted)')
    expect(choices.filter(has_text='Stew, ale and chickens')).to_contain_text('6 shards (discounted)')
    expect(choices.filter(has_text='Stew, ale and chickens')).to_have_attribute('aria-description',re.compile('Pay 6 shards.*Villain supply deal: 10 shards off'))
    pick('Swords, rope and grapples')
    expect(story).to_contain_text('Shards: 23')
    assert not errors, errors
    print(f'PASS {viewport}: scan, loot, all tally pages, discount and accounting')
    page.close()


PROFILE_A='a'*32
PROFILE_B='b'*32
HOST_HTML='''<!doctype html><html><body><iframe id="game" style="width:100%;height:95vh;border:none"></iframe><script>
const query=new URLSearchParams(location.search);
const scan={autoScan:query.has('auto'),scanInterval:query.has('auto')?900:3000,inputSensitivity:50,spaceBrake:true,waitForSpeech:false,parking:'off',loopsBeforeParking:2};
const voice={ttsEnabled:new URLSearchParams(location.search).has('speech'),voiceName:null,voiceIndex:0,rate:1.25,pitch:1,volume:.5};
const display={highContrast:true,largeText:true,reducedMotion:true,highlight:'cyan'};
localStorage.setItem('narbe-scan-settings',JSON.stringify(scan));
localStorage.setItem('narbe-voice-settings',JSON.stringify(voice));
window.events=[];
window.words=[];window.cancelled=0;window.finishVoice=null;window.useHubVoice=true;
window.NarbeVoiceManager={getSettings:()=>voice};
window.SwitchHubSpeech={version:1,speak(caller,text,done){
 if(!window.useHubVoice)return false;
 if(caller!==document.querySelector('iframe').contentWindow)throw Error('Wrong caller');
 window.words.push(text);window.finishVoice=done;return true;
},cancel(caller){if(!window.finishVoice)return false;window.cancelled++;window.finishVoice=null;return true;}};
window.endVoice=()=>{const done=window.finishVoice;window.finishVoice=null;done?.('ended')};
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
window.launch=id=>frame.src='/goblins-rest/index.html?hubProfile='+id+(new URLSearchParams(location.search).get('keyboard')?'&hubKeyboard='+new URLSearchParams(location.search).get('keyboard'):'');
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
            data=asset.read_bytes();mime={'.js':'text/javascript','.css':'text/css'}.get(asset.suffix,'text/html')
        else:
            self.send_error(404);return
        self.send_response(200);self.send_header('Content-Type',mime);self.end_headers();self.wfile.write(data)
    def log_message(self,*args):pass

def check_hub(browser, base):
    url=base+'/switch/'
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
    frame.locator('body').evaluate("el=>{el.tabIndex=-1;el.focus()}")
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
    page.wait_for_function("events.some(e=>e.action==='focusBackButton')")

    page.evaluate('id=>launch(id)',PROFILE_B)
    expect(choices.filter(has_text=re.compile('^Open the tavern'))).to_have_count(1)
    expect(choices.filter(has_text=re.compile('^Resume the season'))).to_have_count(0)
    page.evaluate('id=>launch(id)',PROFILE_A)
    expect(choices.filter(has_text=re.compile('^Resume the season'))).to_have_count(1)
    # Invalid profile may play but must never use standalone save storage.
    page.evaluate("launch('invalid')")
    expect(story).to_contain_text('no valid save profile')
    frame.locator('body').evaluate("el=>{el.tabIndex=-1;el.focus()}");pick('Open the tavern');pick('Hire nobody')
    expect(story).to_contain_text('No helper forecast')
    expect(choices.filter(has_text='Stew, ale and chickens')).to_have_attribute('aria-description',re.compile('Demand unknown'))
    assert page.evaluate("localStorage.getItem('goblins-rest-save')") is None
    assert page.evaluate('(k)=>JSON.parse(localStorage.getItem(k)).shards',key)==70
    page.close()
    print('PASS Hub fixture: inherited display and scan preferences, neutral stop, profile saves, achievement event, explicit exit and invalid profile isolation')

def assert_chest(page, wrapped):
    page.evaluate("window.scrollTo(0,0)")
    assert page.evaluate("""wrapped=>{
      const crest=document.querySelector('#h-tribute'),head=document.querySelector('header');
      const box=crest.getBoundingClientRect(), row=head.querySelector('.brand').getBoundingClientRect();
      if(box.width<=0||box.left<0||box.right>innerWidth||box.top<0||box.bottom>innerHeight)return false;
      if(wrapped&&box.top<row.bottom)return false;
      return [box.left+2,box.left+box.width/2,box.right-2].every(x=>
        [box.top+2,box.bottom-2].every(y=>head.contains(document.elementFromPoint(x,y))));
    }""", wrapped), 'Chest meter clipped or not on the expected wrapped row'


def check_roster(browser, url):
    page=browser.new_page(viewport={'width':1280,'height':720},reduced_motion='reduce')
    page.add_init_script("Math.random=()=>0.99; localStorage.setItem('goblins-rest-settings','{\"speech\":false}')")
    page.goto(url)
    def click(label):
        page.locator('#choices button').filter(has_text=re.compile('^'+re.escape(label))).click()
    click('Open the tavern');click('Hire Midge')
    # Change an actual morning save to reproduce the former in-day reranking.
    page.evaluate("""()=>{const k='goblins-rest-save',s=JSON.parse(localStorage.getItem(k));
        s.memory.rivet={visits:2,grudges:2,favours:0,tab:0};localStorage.setItem(k,JSON.stringify(s));}""")
    page.reload();click('Resume the season')
    story=page.locator('#storybody')
    expect(story).to_contain_text('Rivet, Gristle, the Marquis')
    page.add_style_tag(content='header{font-family:monospace;letter-spacing:.07em}')
    assert_chest(page, True)
    click('Stew, ale and chickens'); expect(story).to_contain_text('Rivet, Gristle, the Marquis')
    click('No special today')
    for customer in ['Rivet','Gristle','the Marquis']:
        expect(story.locator('.who')).to_have_text(customer)
        click('Your price' if customer=='Rivet' else ('Apologise properly' if customer=='the Marquis' else 'Their offer'))
    expect(story).to_contain_text('Rivet, Gristle, the Marquis')
    page.close()
    print('PASS locked helper forecast, saved morning replay, menu, service and room tension after a guest hits 3 grudges')


def check_native(browser, base):
    page=browser.new_page(viewport={'width':1280,'height':720},reduced_motion='reduce')
    page.goto(base+'/switch/?keyboard=1')
    frame=page.frame_locator('#game')
    choices=frame.locator('#choices button')
    expect(frame.locator('#hint')).to_contain_text('Shift+Tab')
    expect(frame.get_by_role('group',name='Choices')).to_have_count(1)
    expect(frame.get_by_role('option')).to_have_count(0)
    frame.locator('#story').focus()
    def pick(label, key='Enter'):
        target=choices.filter(has_text=re.compile('^'+re.escape(label)))
        for _ in range(8):
            page.keyboard.press('Tab')
            if target.count()==1 and target.evaluate('el => el === document.activeElement'):break
        expect(target).to_be_focused()
        page.keyboard.press(key)
    page.keyboard.press('Space')
    expect(choices.filter(has_text='Open the tavern')).to_have_count(1)
    pick('Open the tavern')
    expect(frame.locator('#story')).to_be_focused()
    expect(frame.locator('#choices .hl')).to_have_count(0)
    pick('Hire Midge','Space');pick('Stew, ale and chickens');pick("Hero's breakfast",'Space');pick("Serve Hero's breakfast")
    expect(frame.locator('#storybody')).to_contain_text('tips 4 shards')
    pick('Read / menu');pick('Return to Hub');pick('Cancel','Space')
    expect(frame.locator('#storybody')).to_contain_text('Gristle')
    pick('Read / menu');pick('Return to Hub');pick('Return to Hub')
    page.wait_for_function("events.some(e=>e.action==='focusBackButton')")
    assert page.evaluate("events.filter(e=>e.action==='focusBackButton').length") == 1
    assert not page.evaluate("events.some(e=>e.type==='narbe-scan-settings-changed')")
    for url in [base+'/switch/?keyboard=1%26hubKeyboard=1', base+'/goblins-rest/index.html?hubKeyboard=1']:
        page.goto(url)
        loc=page.frame_locator('#game').locator('#hint') if '/switch/' in url else page.locator('#hint')
        expect(loc).to_contain_text('scanning')
    page.close()
    print('PASS native Hub fixture: focus handoff, Tab, Enter and Space, no scan state or settings writes, exit, and invalid launch fallback')


def check_scan_focus(browser, base):
    page=browser.new_page(reduced_motion='reduce')
    page.goto(base+'/switch/')
    frame=page.frame_locator('#game')
    selected=frame.locator('#choices [aria-selected=true]')
    story=frame.locator('#storybody')
    live=frame.locator('#sr-live')
    frame.locator('body').evaluate("el=>{el.tabIndex=-1;el.focus()}")
    def press(key):
        page.keyboard.press(key);page.wait_for_timeout(90)
    press('Space')
    expect(selected).to_contain_text('Open the tavern')
    expect(selected).to_be_focused()
    expect(live).to_be_empty() # real focus, not two announcements
    press('Enter')
    expect(story).to_contain_text('Rivet is first in line')
    expect(selected).to_have_count(0)
    press('Enter')
    expect(story).to_contain_text('Rivet is first in line')
    press('Space')
    expect(selected).to_contain_text('Hire Midge')
    expect(selected).to_be_focused()
    expect(story).to_contain_text('Hire help before the cart arrives?')
    press('ArrowLeft')
    expect(selected).to_have_count(0)
    press('Enter')
    expect(story).to_contain_text('Hire help before the cart arrives?')
    press('Space')
    press('Enter')
    expect(story).to_contain_text('Midge joins the Rest')
    page.close()

    auto=browser.new_page(reduced_motion='reduce')
    auto.goto(base+'/switch/?auto')
    game=auto.frame_locator('#game')
    game.locator('body').evaluate("el=>{el.tabIndex=-1;el.focus()}")
    expect(game.locator('#choices .hl')).to_be_focused()
    first=game.locator('#choices button').first
    expect(first).to_be_focused()
    auto.keyboard.press('Tab')
    second=game.locator('#choices button').nth(1)
    expect(second).to_be_focused()
    expect(game.locator('#choices button').nth(2)).to_have_attribute('aria-selected','true')
    expect(second).to_be_focused() # the scanner keeps moving without stealing Tab focus
    expect(game.locator('#preview')).to_contain_text('How to play')
    auto.close()
    print('PASS switch focus: pre-selection, choice transition, neutral Select, no duplicate live text, and auto scan respects Tab')


def check_speech(browser, base):
    page=browser.new_page(reduced_motion='reduce')
    page.add_init_script("""if(window!==window.top){window.deviceWords=[];
        speechSynthesis.speak=u=>{deviceWords.push(u.text);setTimeout(()=>u.onend?.(),20)};
        speechSynthesis.cancel=()=>{};}""")
    page.goto(base+'/switch/?speech')
    frame=page.frame_locator('#game'); story=frame.locator('#storybody'); preview=frame.locator('#preview')
    frame.locator('body').evaluate('el=>{el.tabIndex=-1;el.focus()}')
    expect(frame.locator('#hint')).to_contain_text('Story narration')
    assert 'Goblin' in page.evaluate('words[0]')
    page.keyboard.press('Enter') # dismisses, never selects at neutral
    assert page.evaluate('cancelled') == 1
    expect(story).not_to_contain_text('Rivet is first')
    page.keyboard.press('Space')
    expect(preview).to_contain_text('A fresh season')
    assert page.evaluate('words.at(-1)') == 'Open the tavern'
    page.evaluate('endVoice()');page.wait_for_timeout(70);page.keyboard.press('Enter')
    expect(story).to_contain_text('Rivet is first')
    assert 'hot breakfast in racing colours' in page.evaluate('words.at(-1)')
    page.evaluate('endVoice()')
    frame.locator('#choices button').filter(has_text='Read / menu').click()
    frame.locator('#choices button').filter(has_text='Repeat story').click()
    assert 'hot breakfast in racing colours' in page.evaluate('words.at(-1)')
    page.evaluate('endVoice();window.useHubVoice=false')
    frame.locator('#choices button').filter(has_text='Repeat story').click()
    assert 'hot breakfast in racing colours' in frame.locator('body').evaluate('el=>window.deviceWords.at(-1)')
    page.close()
    print('PASS speech fixture: manager settings, delegated story and concise scan label, safe cancel, replay and browser fallback')


def check_sale_and_reserve(browser,url):
    """Seed specific scenarios, then drive the real game using two-switch key events."""
    page=browser.new_page(viewport={'width':320,'height':568},reduced_motion='reduce')
    page.add_init_script("""localStorage.setItem('goblins-rest-settings',JSON.stringify(
        {speech:false,mode:'manual',sound:false,music:false,lighting:false}));""")
    errors=[]
    page.on('pageerror',lambda error: errors.append(str(error)))
    page.goto(url)
    story=page.locator('#storybody')
    choices=page.locator('#choices button')
    selected=page.locator('#choices button.hl')
    preview=page.locator('#preview')

    def select(label):
        for _ in range(8):
            if selected.count() and selected.evaluate('el=>el.firstChild.textContent')==label:break
            page.keyboard.press('Space')
        assert selected.evaluate('el=>el.firstChild.textContent')==label

    def pick(label):
        select(label)
        page.keyboard.press('Enter')

    def snapshot(name):
        if os.environ.get('FIX_SCREENSHOTS'):
            page.screenshot(path=str(Path(os.environ['FIX_SCREENSHOTS'])/name),full_page=True)

    # Match the full, individual path, including tips, debts, memories and the day log.
    def begin_service():
        page.evaluate("""()=>{
          S=freshState(); S.tutorial=false; S.ownerDebts=['gristle'];
          S.dayGuests={day:1,ids:CUSTOMERS.slice(0,3).map(c=>c.id)};
          S.shelves={food:10,gear:10,curios:10}; daytime(0);
        }""")
    begin_service()
    served=page.evaluate("S.dayGuests.ids.length")
    for _ in range(served):
        choices.filter(has_text='Their offer:').first.click()
    individual=page.evaluate('S')
    begin_service()
    pick('Accept all 3 offers')
    expect(story).to_contain_text('Served 3 customers')
    grouped=page.evaluate('S')
    # Independent careers have distinct record IDs; every gameplay field must match.
    assert grouped.pop('seasonId')!=individual.pop('seasonId')
    assert grouped==individual
    assert page.evaluate("""()=>{
       const list=todaysCustomers();
       S.shelves[list[0].cat]=0;
       if(groupOffer(list,0))return false;
       S.shelves[list[0].cat]=10;
       S.special={left:1};
       if(groupOffer(list,0))return false;
       S.special=null; S.policy='firm';
       return !groupOffer(list,0) && !groupOffer(list,list.length-1);
    }""")
    print('PASS group offers: three sales in one decision, same ledger and memories')

    for policy,label in [('ask','Their offer: 11 shards'),('fair','Serve Gristle: 11 shards')]:
        page.evaluate("policy=>{S=freshState(); S.tutorial=false; S.policy=policy; S.dayGuests={day:1,ids:['gristle']}; daytime(0)}",policy)
        expect(story).to_contain_text('Your price is 18 shards')
        pick(label)
        expect(story).to_contain_text('11 shards in the till')
        expect(story).to_contain_text('counts out his offer')
        expect(story).not_to_contain_text('pays your price')
        if policy=='ask':snapshot('Tavern - Gristle offer at 320.png')

    def bank(shards,chest=0,day=2):
        page.evaluate("""({shards,chest,day})=>{
            S=freshState(); Object.assign(S,{shards,chest,day,startShards:shards,tutorial:false,
                helper:{id:'midge'},improvements:['tables']});
            S.politics.supplyDeal=true;
            Math.random=()=>0;
            bankChest();
        }""",dict(shards=shards,chest=chest,day=day))

    bank(62)
    expect(story).to_contain_text('Reserve: 15 shards')
    expect(story).to_contain_text('Wages 4, upkeep 1, tomorrow’s food lot 6 (discounted), possible helper borrowing 4')
    expect(story).to_contain_text('Recommended: bank 47 shards')
    expect(selected).to_contain_text('Bank 47 shards')
    expect(selected).to_contain_text('Recommended')
    expect(preview).to_contain_text('Covers the reserve')
    assert page.evaluate('document.documentElement.scrollWidth===innerWidth')
    assert page.locator('#story').evaluate('el=>el.scrollHeight<=el.clientHeight+2')
    snapshot('Tavern - Bank recommended at 320.png')
    select('Bank 50 shards')
    expect(selected).to_contain_text('Below reserve')
    expect(preview).to_contain_text('3 shards short of the reserve')
    snapshot('Tavern - Bank shortfall at 320.png')
    pick('Bank 47 shards')
    expect(story.locator('h1')).to_have_text(review('Bank 47 shards'))
    settle(page)
    pick('Bank 47 shards')
    expect(story).to_contain_text('In hand: 6 shards')
    expect(story).to_contain_text('Chest: 47/300')
    pick('Open tomorrow')
    expect(choices.filter(has_text='Stew, ale and chickens')).to_contain_text('6 shards (discounted)')
    pick('Stew, ale and chickens')
    expect(story).to_contain_text('Stocked')

    bank(62)
    pick('More choices')
    select('Bank 10 shards')
    expect(preview).to_contain_text('Your helper will also bank 10 at tally')
    pick('Bank 10 shards')
    expect(story.locator('h1')).to_have_text(review('Bank 10 shards'))
    settle(page)
    pick('Bank 10 shards')
    expect(story).to_contain_text('Chest: 20/300')
    bank(12)
    expect(selected).to_contain_text('Bank nothing tonight')
    expect(story).to_contain_text('3 shards short of the reserve')
    expect(choices.filter(has_text='Recommended')).to_have_count(0)
    bank(30,chest=298)
    expect(selected).to_contain_text('Bank 2 shards')
    expect(story).to_contain_text('Recommended: bank 2 shards')
    bank(16)
    expect(selected).to_contain_text('Bank 1 shard')
    expect(story).to_contain_text('Recommended: bank 1 shard.')
    bank(62,chest=300)
    expect(selected).to_contain_text('Bank nothing tonight')
    expect(choices.filter(has_text=re.compile(r'^Bank \d'))).to_have_count(0)
    bank(62,day=12)
    expect(story).to_contain_text('No reserve needed. Wages 4 and upkeep 1 come out of whatever you keep.')
    expect(selected).to_contain_text('Bank 62 shards')
    expect(selected).to_contain_text('Recommended')
    expect(choices.filter(has_text='Below reserve')).to_have_count(0)
    # A nearly full chest is filled, and wages come from what is left.
    bank(12,chest=290,day=12)
    expect(selected).to_contain_text('Bank 10 shards')
    expect(story).to_contain_text('Recommended: bank 10 shards')
    pick('Bank 10 shards')
    expect(story.locator('h1')).to_have_text(review('Bank 10 shards'))
    settle(page)
    pick('Bank 10 shards')
    expect(story).to_contain_text('Chest: 300/300')
    expect(story).to_contain_text('wages 1 · upkeep 1')
    pick('To the feast')
    expect(story).to_contain_text('feast')
    assert not errors, errors
    page.close()
    print('PASS sale and banking: both offer routes, expense and discount math, scan, actual tally/stock buy, helper auto-banking, shortfall, cap, and feast')


def check_bank_review(browser,base,url):
    """Banking cannot be undone: nothing moves until a deliberate confirmation."""
    # Morning, helper wages 4, food 16 and pocket money 4 make the reserve 24.
    seed="""o=>{S=freshState();Object.assign(S,{shards:70,chest:100,day:2,startShards:70,tutorial:false,
        helper:{id:'midge'}},o);window.GRSound=null;window.rolls=0;
        Math.random=()=>{window.rolls++;return .99};bankChest();}"""
    # Everything that a look at the review must leave alone.
    look="""()=>JSON.stringify([S,rolls,Object.entries(localStorage).filter(([k])=>!/settings/.test(k)),
        document.querySelector('#storybody').innerHTML,document.querySelector('#phase').textContent,
        document.querySelector('header').innerText,storyPage,decisionPage,choices.map(c=>c.label),choices[hl]?.label])"""
    money='()=>JSON.stringify([S,rolls,Object.entries(localStorage).filter(([k])=>!/settings/.test(k))])'
    errors=[]
    def opened(settings,size=(1280,720),**options):
        page=browser.new_page(viewport=dict(zip(('width','height'),size)),reduced_motion='reduce',**options)
        page.add_init_script("localStorage.setItem('goblins-rest-settings',JSON.stringify("
            +json.dumps({'speech':False,'sound':False,'music':False,**settings})+"))")
        page.on('pageerror',lambda error: errors.append(str(error)))
        page.goto(url)
        return page,page.locator('#storybody'),page.locator('#choices button.hl')
    def label(selected):return selected.evaluate('el=>el.firstChild.textContent')
    def banked(page,amount,chest):
        assert page.evaluate("S.phase.endsWith('Tally')")
        assert page.evaluate("[S.ledger.tribute,S.chest,S.day,S.tallyDoneDay,S.dayLog.filter(x=>x.startsWith('Banked ')).length]")==[amount,chest,2,2,1]

    # Two switches.
    page,story,selected=opened({'mode':'manual'})
    key=page.keyboard.press
    def to(name):
        for _ in range(12):
            if label(selected)==name:return
            if name not in page.evaluate('choices.map(c=>c.label)') and label(selected)=='More choices':key('Enter')
            else:key('Space')
        raise AssertionError('Cannot find '+name)
    page.evaluate(seed,{});to('Bank 50 shards')
    before=page.evaluate(look);held=page.evaluate(money)
    key('Enter')
    expect(story.locator('h1')).to_have_text('Bank 50 shards?')
    expect(story).to_contain_text('Chest: 100 to 150 of 300. You will have 20 shards left before expenses, 4 shards short of your reserve.')
    expect(story).not_to_contain_text('helper will')
    assert page.evaluate('choices.map(c=>c.label)')==['Back, change amount','Repeat details','Bank 50 shards','Read / menu']
    assert label(selected)=='Back, change amount'
    key('Space');key('Enter')
    assert label(selected)=='Repeat details'
    expect(page.locator('#sr-live')).to_contain_text('4 shards short of your reserve')
    # The menu, its settings and its pages come back to the review, not past it.
    to('Read / menu');key('Enter');to('Settings');key('Enter');to('Back');key('Enter')
    expect(story.locator('h1')).to_have_text('Bank 50 shards?')
    assert page.evaluate(money)==held
    to('Back, change amount');key('Enter')
    assert page.evaluate(look)==before,'Back must restore the screen, selection and season'
    key('Enter');key('Enter')
    assert page.evaluate(look)==before,'Reopening the review must not change the season'
    # However many times Select repeats, it only opens the review and goes back.
    for _ in range(9):key('Enter')
    page.keyboard.down('Enter')
    for _ in range(5):page.keyboard.down('Enter')
    page.keyboard.up('Enter')
    assert page.evaluate(money)==held
    # A switch interface that repeats without marking it, or without a release.
    page.evaluate("()=>{for(let i=0;i<9;i++)document.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))}")
    assert page.evaluate(money)==held
    if label(selected)!='Back, change amount':key('Enter')
    # Confirm is refused straight after the screen appears, and goes back to the safe stop.
    page.evaluate("()=>{const c=choices.find(c=>c.label==='Bank 50 shards');choicesShownAt=performance.now();c.action()}")
    assert page.evaluate(money)==held and label(selected)=='Back, change amount'
    # A confirmation left over from a closed review does nothing, however late it arrives.
    page.evaluate("window.stale=choices.find(c=>c.label==='Bank 50 shards').action")
    key('Enter');settle(page);page.evaluate('stale()')
    assert page.evaluate(look)==before
    key('Enter');to('Bank 50 shards');settle(page)
    page.evaluate('window.stale=choices[hl].action')
    key('Enter');key('Enter');page.evaluate('stale()')
    # The second Select opened the next morning, so the tally is one press behind it.
    assert page.evaluate("[S.chest,S.day,S.ledgerTotals.tribute]")==[150,3,50],page.evaluate('S.phase')
    # The helper is counted once, in the review and in the tally.
    page.evaluate(seed,{'shards':80});to('Bank 10 shards');key('Enter')
    expect(story).to_contain_text('70 shards left before expenses. Your helper will also bank 10 at tally. This covers your reserve.')
    to('Bank 10 shards');settle(page);key('Enter');banked(page,20,120)
    # Recommended, the last shards that fit, and every shard in hand.
    for state,name,text,chest in [({},'Bank 46 shards','24 shards left before expenses. This covers your reserve.',146),
            ({'chest':299},'Bank 1 shard','Chest: 299 to 300 of 300. You will have 69 shards left',300),
            ({'shards':1},'Bank 1 shard','0 shards left before expenses, 24 shards short of your reserve.',101)]:
        page.evaluate(seed,state);to(name);key('Enter')
        expect(story).to_contain_text(text)
        to(name);settle(page);key('Enter');banked(page,chest-state.get('chest',100),chest)
    # Nothing to bank is nothing to confirm.
    page.evaluate(seed,{'shards':50});to('Bank nothing tonight');key('Enter')
    assert page.evaluate("[S.phase,S.chest,S.ledger.tribute]")==['Day 2 · Tally',100,0]
    page.reload()
    page.locator('#choices button').filter(has_text='Resume the season').click()
    expect(story).to_contain_text('Day 2 counted')
    page.close()

    # Phones, where the amounts can be on a later decision page beside a later story page.
    for size in [(360,740),(740,360),(390,844),(844,390),(320,568)]:
        page,story,selected=opened({'mode':'manual'},size)
        key=page.keyboard.press
        # Enough story to need pages whatever fonts the machine has.
        page.evaluate(seed,{'tutorial':True,'prizes':['the warm brass key','the singing silver cup',
            'the thumb-sized tower bell','the first starting flag']})
        paged=page.evaluate('storyPages.length')
        if size in ((360,740),(740,360)):assert paged>1
        if paged:to('Next story page');key('Enter')
        to('Bank 25 shards');before=page.evaluate(look);assert page.evaluate('decisionPage')>0 or not paged
        key('Enter')
        if size[0]>=352:
            assert page.evaluate("""()=>scrollY===0&&document.documentElement.scrollHeight<=innerHeight&&
                [...document.querySelectorAll('#storybody>*,#choices button')].every(n=>{
                  const r=n.getBoundingClientRect();return r.height>0&&r.top>=0&&r.bottom<=innerHeight})"""),size
        key('Enter')
        assert page.evaluate(look)==before,size
        # The amount and its warning stay with both actions, even where the page scrolls.
        to('Bank 50 shards');key('Enter');to('Bank 50 shards')
        expect(selected).to_contain_text('4 shards short of reserve · Chest: 100 to 150 of 300')
        assert page.evaluate("""()=>[0,2].every(i=>{const r=document.querySelectorAll('#choices button')[i]
            .getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight})"""),size
        page.close()

    # One switch: the scanner moves, and the only press is Select.
    page,story,selected=opened({'mode':'auto','interval':2000})
    lights=lambda name:page.wait_for_function('name=>choices[hl]?.label===name',arg=name)
    page.evaluate(seed,{});lights('Bank 50 shards')
    page.keyboard.press('Enter');page.keyboard.press('Enter');page.keyboard.press('Enter')
    expect(story.locator('h1')).to_have_text('Bank 50 shards?')
    assert label(selected)=='Back, change amount'
    lights('Bank 50 shards')
    page.keyboard.press('Enter');banked(page,50,150)
    page.close()

    # Pointer and touch: a second tap in the same place, wherever Confirm lands.
    for size,touch in [((1280,720),False),((390,844),True),((844,390),True)]:
        page,story,selected=opened({'mode':'manual'},size,has_touch=touch)
        hit=page.touchscreen.tap if touch else page.mouse.click
        page.evaluate(seed,{});held=page.evaluate(money)
        middle="""i=>{const r=document.querySelectorAll('#choices button')[i].getBoundingClientRect();
            return [r.x+r.width/2,r.y+r.height/2]}"""
        fifty=page.locator('#choices button').filter(has_text='Bank 50 shards')
        old=fifty.element_handle()
        at=page.evaluate(middle,2);hit(*at)
        expect(story.locator('h1')).to_have_text('Bank 50 shards?')
        confirm=page.evaluate(middle,2)
        page.evaluate('choicesShownAt=performance.now()')
        hit(*confirm);hit(*confirm)
        assert page.evaluate(money)==held and label(selected)=='Back, change amount'
        settle(page)
        old.evaluate('b=>b.click()') # a button from the earlier screen
        assert page.evaluate(money)==held
        late=fifty.element_handle()
        hit(*page.evaluate(middle,0));settle(page)
        late.evaluate('b=>b.click()')
        assert page.evaluate(money)==held
        hit(*page.evaluate(middle,2));settle(page);hit(*page.evaluate(middle,2))
        banked(page,50,150)
        late.evaluate('b=>b.click()');banked(page,50,150)
        page.close()

    # In the Hub the review opens on its neutral stop, and native keyboards tab to it.
    for query in ['','?keyboard=1']:
        page=browser.new_page(reduced_motion='reduce')
        page.on('pageerror',lambda error: errors.append(str(error)))
        page.goto(base+'/switch/'+query)
        frame=page.frame_locator('#game')
        expect(frame.locator('html')).to_have_attribute('data-large-text','true')
        game=page.frames[1];story=frame.locator('#storybody')
        game.evaluate(seed,{});frame.locator('#story').focus();held=game.evaluate(money)
        move='Tab' if query else 'Space'
        lit='document.activeElement.firstChild?.textContent' if query else 'choices[hl]?.label'
        def reach(name):
            for _ in range(8):
                if game.evaluate(lit)==name:return
                page.keyboard.press(move);page.wait_for_timeout(80)
            raise AssertionError('Cannot reach '+name)
        reach('Bank 50 shards');page.keyboard.press('Enter');page.wait_for_timeout(80)
        expect(story.locator('h1')).to_have_text('Bank 50 shards?')
        assert game.evaluate('hl')==-1
        for _ in range(3):page.keyboard.press('Enter');page.wait_for_timeout(80)
        assert game.evaluate(money)==held
        expect(story.locator('h1')).to_have_text('Bank 50 shards?')
        reach('Back, change amount');page.keyboard.press('Enter');page.wait_for_timeout(80)
        assert game.evaluate(lit)=='Bank 50 shards' and game.evaluate(money)==held
        page.keyboard.press('Enter');page.wait_for_timeout(80)
        reach('Bank 50 shards');settle(page);page.keyboard.press('Enter');page.wait_for_timeout(80)
        banked(game,50,150)
        page.wait_for_function("events.filter(e=>e.achievementId==='first-day').length===1")
        page.close()
    assert not errors, errors
    print('PASS bank review: cancel first, exact return, repeats, stale and early presses, two-switch, one-switch, pointer, touch, Hub and native keyboard')


def check_tavern(browser,url):
    """The room stays in view through long stories, and answers the lit choice."""
    page=browser.new_page(viewport={'width':1280,'height':720},reduced_motion='reduce')
    page.add_init_script("localStorage.setItem('goblins-rest-settings',JSON.stringify({speech:false,mode:'manual',sound:false,music:false}))")
    errors=[]
    page.on('pageerror',lambda error: errors.append(str(error)))
    page.goto(url)
    page.wait_for_timeout(300)
    room=page.locator('#room')
    picture=lambda: room.evaluate('c=>c.toDataURL()')
    def seen(least):
        box=room.bounding_box()
        assert box and box['width']>=least[0] and box['height']>=least[1], box
    fresh="S=freshState();S.tutorial=false;S.helper={id:'midge',wage:4};"
    long_scenes=["S.dayGuests={day:1,ids:['gristle']};S.special={id:TUNING.specials[0].id,left:1};S.shards=70;"
        "sell(CUSTOMERS[0],-1,14,0,'Rivet takes the breakfast.',0,'special')","evening()","night()"]
    for size,least in [((1280,720),(480,300)),((1366,768),(480,300)),((390,844),(380,80))]:
        page.set_viewport_size(dict(zip(('width','height'),size)))
        for scene in long_scenes:
            page.evaluate('()=>{'+fresh+scene+'}')
            seen(least)
            assert page.locator('#story').evaluate('el=>el.scrollHeight<=el.clientHeight+2'),(size,scene)
    page.set_viewport_size({'width':1280,'height':720})
    # Each of these highlights changes the picture, and moving back restores it.
    for scene in ["S.helper=null;S.helperAsked=false;morning()","morning()","S.dayGuests={day:1,ids:['gristle']};daytime(0)","night()","S.shards=90;bankChest()"]:
        page.evaluate('()=>{'+fresh+scene+'}')
        first=picture();state=page.evaluate('JSON.stringify(S)')
        page.keyboard.press('Space')
        assert picture()!=first,'No preview in the room: '+scene
        page.keyboard.press('ArrowLeft')
        assert picture()==first,'Preview did not clear: '+scene
        assert page.evaluate('JSON.stringify(S)')==state,'Preview changed the game: '+scene
    assert not errors, errors
    page.close()
    print('PASS tavern: room visible through long stories, highlight previews change only the picture')


def check_costly_choices(browser,url):
    """Rare losses are reviewed first, and nothing is sold that buys nothing."""
    state="()=>JSON.stringify([S.shards,S.chest,S.rep,S.favours,S.debts,S.evidence,S.improvements,S.prizes,S.construction])"
    errors=[]
    for mode in ('manual','auto'):
        page=browser.new_page(viewport={'width':1280,'height':720},reduced_motion='reduce')
        page.on('pageerror',lambda error: errors.append(str(error)))
        page.add_init_script("localStorage.setItem('goblins-rest-settings',JSON.stringify("
            +json.dumps({'speech':False,'sound':False,'music':False,'mode':mode,'interval':1000})+"))")
        page.goto(url)
        story=page.locator('#storybody')
        def scene(code,**state_):
            page.evaluate("([o,code])=>{S=Object.assign(freshState(),{tutorial:false,shards:80,startShards:80},o);Math.random=()=>.99;(0,eval)(code)}",[state_,code])
        def labels():return page.evaluate('decisionList.map(c=>c.label)')
        def pick(label):
            for _ in range(200):
                lit=page.evaluate('choices[hl]?.label||""')
                if lit.startswith(label):break
                if mode=='manual':page.keyboard.press('Space')
                else:page.wait_for_timeout(60)
            else:raise AssertionError('Cannot reach '+label)
            page.keyboard.press('Enter')
        def held(back,confirm):
            """Repeated presses and Back leave the season alone; a settled press confirms."""
            before=page.evaluate(state)
            for _ in range(6):page.keyboard.press('Enter')
            assert page.evaluate(state)==before,'Repeated presses confirmed '+confirm
            if page.evaluate('choices[0].label')!=back:pick(confirm)
            page.evaluate("label=>choices.find(c=>c.label===label).action()",confirm)
            assert page.evaluate(state)==before,'An instant press confirmed '+confirm
            pick(back);assert page.evaluate(state)==before
            pick(confirm);settle(page);pick(confirm)
            return before
        # The last night to bank.
        scene('bankChest()',day=12,chest=230)
        expect(story).to_contain_text('This is the last night to bank')
        pick('Bank nothing tonight')
        expect(story.locator('h1')).to_have_text('Bank nothing tonight?')
        expect(story).to_contain_text('The chest holds 230 of 300. Banking 70 shards would make it 300.')
        held('Back, choose an amount','Bank nothing tonight')
        assert page.evaluate("S.phase.endsWith('Tally')&&S.chest===230")
        # The booth goes only after its review.
        scene('eventTable()',day=6,improvements=['villain-booth'])
        pick('Close the villain booth for good')
        expect(story).to_contain_text('The booth cost you 30 shards. You get none of it back.')
        held('Back, keep the booth','Close the villain booth for good')
        assert page.evaluate("S.improvements.length===0&&S.favours.heroes===2&&S.rep.villains===-3")
        if mode=='auto':page.close();continue
        # Nights without a review stay one press.
        for day,chest in ((4,230),(12,300)):
            scene('bankChest()',day=day,chest=chest);pick('Bank nothing tonight')
            assert page.evaluate("S.phase.endsWith('Tally')"),(day,chest)
        # The table says which way it will go, and does it.
        scene('eventTable()',day=6,rep={'heroes':3,'villains':-1})
        assert 'Split the table: it will not hold' in labels()
        pick('Split the table: it will not hold')
        assert page.evaluate("[S.shards,S.rep.heroes,S.rep.villains,S.ledger.costs]")==[72,2,-2,8]
        scene('eventTable()',day=6);assert 'Split the table' in labels()
        pick('Split the table');assert page.evaluate("[S.shards,S.rep.heroes,S.rep.villains]")==[80,1,1]
        # Echo sells only what can be paid for, and says that the bundle will not come back.
        scene('eventEcho()',day=8);assert len(labels())==3 and 'Leave it wrapped for good' in labels()
        scene('eventEcho()',day=8,favours={'heroes':0,'villains':1,'court':0})
        pick('Trade a favour for a secret');assert page.evaluate("S.favours.villains===0&&Object.values(S.knownTastes).filter(Boolean).length===1")
        # The Marquis's silence does not cost the booking.
        scene('eventMarquis()',day=10,evidence=1);pick('Buy his silence: 10 shards')
        assert page.evaluate("S.shards===70&&S.evidence===0&&S.phase.includes('Marquis')")
        assert not any('silence' in x for x in labels());pick('Take the booking');assert page.evaluate("S.shards===115")
        # Settling evidence with the collector does not cost her visit, or the gift.
        scene('eventCollector()',day=2,chest=20,evidence=2);offers=labels()
        pick('Settle the evidence: 8 shards');assert labels()==offers
        assert page.evaluate("S.shards===72&&S.evidence===1&&S.phase.includes('collector')")
        pick('Settle the evidence: 8 shards');assert labels()==[x for x in offers if 'evidence' not in x]
        pick('Accept her goodwill');assert page.evaluate("S.shards===74&&S.phase.includes('Evening')")
        # Favours that would buy nothing are not offered.
        groups=lambda:page.evaluate("()=>{const out=[];for(const c of decisionList.filter(c=>/^(Guild and|Court and)/.test(c.label))){c.action();out.push(...decisionList.map(c=>c.label).filter(l=>!/^Back/.test(l)));callFavour()}return out}")
        scene('callFavour()',day=5);assert len(groups())==5
        scene("S.politics.protection=S.politics.supplyDeal=true;callFavour()",day=5,chest=300)
        assert groups()==['Buy an Echo secret','Exclusive custom']
        expect(story).to_contain_text('Not offered tonight: Guild protection, you already have it; Villain supply deal, you already have it; Court tribute relief, the chest is full.')
        scene("Object.keys(CAST).forEach(id=>S.knownTastes[id]=true);callFavour()",day=12,chest=300)
        assert groups()==[] and labels()==['Back to the last night']
        # Nothing can be built on the last night.
        scene('night()',day=12);assert labels()==['Call in a favour','Save your shards']
        expect(story).to_contain_text('Nothing built tonight would be ready before the feast')
        scene('night()',day=11);assert len(labels())==5
        # The longest new screens fit, or page, at every size.
        for size in ((844,390),(390,844),(320,568)):
            page.set_viewport_size({'width':size[0],'height':size[1]})
            for code,first in (('bankChest()','Bank nothing tonight'),('eventTable()','Close the villain booth for good'),("S.politics.protection=true;callFavour()",None)):
                scene(code,day=12,chest=230,improvements=['villain-booth']);
                if first:pick(first)
                # The window has just been resized: a width that lasts is a fault, one frame is not.
                wide="[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+.5).map(e=>e.id||e.className||e.tagName)"
                for _ in range(10):
                    if page.evaluate('document.documentElement.scrollWidth<=innerWidth'):break
                    page.wait_for_timeout(100)
                else:raise AssertionError((size,code,page.evaluate(wide)))
                assert page.locator('#choices button').count()<=6
        page.close()
    assert not errors, errors
    print('PASS costly: two reviews, honest outcomes, nothing sold for nothing')


def check_season_records(browser,base):
    # Take a genuine morning checkpoint, set test-only end-of-season figures,
    # and complete the actual tally/feast using the game UI.
    page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
    page.goto(base+'/switch/')
    frame=page.frame_locator('#game')
    choices=frame.locator('#choices button')
    selected=frame.locator('#choices button[aria-selected="true"]')
    story=frame.locator('#storybody')
    key=f'switch-hub-save-v1:{PROFILE_A}:the-goblins-rest:season'
    recordkey=key+':records'
    def focus(): frame.locator('body').evaluate("el=>{el.tabIndex=-1;el.focus()}")
    def pick(label):
        for _ in range(10):
            target=label if choices.filter(has_text=re.compile('^'+re.escape(label))).count() else 'More choices'
            for _ in range(8):
                if selected.count() and selected.inner_text().startswith(target):break
                page.keyboard.press('Space');page.wait_for_timeout(70)
            expect(selected).to_have_text(re.compile('^'+re.escape(target)))
            page.keyboard.press('Enter');page.wait_for_timeout(80)
            if target==label:return
        raise AssertionError(label)
    def read(k):return page.evaluate('(k)=>JSON.parse(localStorage.getItem(k))',k)
    def finish():
        page.evaluate('id=>launch(id)',PROFILE_A)
        expect(choices.filter(has_text=re.compile('^Resume the season'))).to_have_count(1)
        focus();pick('Resume the season');pick('To the feast');pick('Present the tribute')
        assert read(key) is None
        pick('Back to title');expect(frame.locator('header')).to_be_hidden()
    focus();pick('Open the tavern');pick('Hire nobody')
    morning=read(key)
    assert morning['day']==1 and read(recordkey) is None
    def checkpoint(chest,prizes,earned,friend):
        page.evaluate('''([k,c,p,e,f])=>{const s=JSON.parse(localStorage.getItem(k));Object.assign(s,{
            day:12,tallyDoneDay:12,checkpoint:'tally',chest:c,prizes:p});
            s.totals.earned=e;s.memory.rivet={favours:f,grudges:0,tab:0,visits:3};
            localStorage.setItem(k,JSON.stringify(s));
        }''',[key,chest,prizes,earned,friend])
        return read(key)
    first=checkpoint(300,['the moonlit signet'],480,3)
    finish()
    rows=read(recordkey)
    assert len(rows)==1 and rows[0]['tribute']==300 and rows[0]['earned']==480
    assert rows[0]['friends']==['Rivet'] and rows[0]['prize']=='the moonlit signet'
    assert rows[0]['ending']=='neutral'
    # Simulate a stale completed checkpoint reappearing; same run cannot count twice.
    page.evaluate('([k,s])=>localStorage.setItem(k,JSON.stringify(s))',[key,first]);finish()
    assert read(recordkey)==rows
    # New season is independent. An abandoned new season changes no album.
    pick('Open the tavern');pick('Hire nobody')
    assert read(recordkey)==rows and read(key)['seasonId']!=first['seasonId']
    checkpoint(120,[],215,0);finish()
    rows=read(recordkey);assert [r['number'] for r in rows]==[2,1]
    assert rows[0]['tribute']==120 and rows[0]['earned']==215 and rows[0]['ending']=='dance'
    pick('Season records');expect(frame.locator('header')).to_be_hidden()
    expect(story).to_contain_text('The dance');expect(story).to_contain_text('120 of 300');expect(story).to_contain_text('215 shards')
    assert choices.count()<=6
    pick('Older season');expect(story).to_contain_text('Neutral ground')
    expect(story).to_contain_text('Rivet');expect(story).to_contain_text('480 shards')
    pick('Newer season');expect(story).to_contain_text('The dance')
    pick('Back to title')
    for profile in (PROFILE_B,'invalid'):
        page.evaluate('id=>launch(id)',profile)
        expect(choices.filter(has_text=re.compile('^Open the tavern'))).to_have_count(1)
        expect(choices.filter(has_text=re.compile('^Season records'))).to_have_count(0)
    assert read('goblins-rest-save:records') is None
    page.evaluate('id=>launch(id)',PROFILE_A)
    expect(choices.filter(has_text=re.compile('^Open the tavern'))).to_have_count(1)
    focus();pick('Open the tavern');pick('Hire nobody')
    active=read(key)
    page.evaluate('id=>launch(id)',PROFILE_A)
    expect(choices.filter(has_text=re.compile('^Resume the season'))).to_have_count(1)
    focus();pick('Season records');pick('Back to title')
    assert read(key)==active and read(recordkey)==rows
    assert page.evaluate('document.querySelector("iframe").contentDocument.documentElement.scrollWidth<=document.querySelector("iframe").contentWindow.innerWidth+1')
    page.close()
    print('PASS season records: two real feasts from seeded tally checkpoints, duplicate protection, separate profiles, active save unchanged, small viewport')


# Name sections to run some of them, for example: 390 844 hub. No names runs everything.
ONLY=set(sys.argv[1:])
def wanted(name):return not ONLY or name in ONLY
with sync_playwright() as p:
    server=ThreadingHTTPServer(('127.0.0.1',0),HostHandler)
    Thread(target=server.serve_forever,daemon=True).start()
    base=f'http://127.0.0.1:{server.server_port}'
    url=base+'/goblins-rest/index.html'
    browser = p.chromium.launch(executable_path=os.environ.get('CHROME_PATH'),args=['--disable-dev-shm-usage','--disable-webgl'])
    try:
        for viewport in [{'width':1366,'height':768}, {'width':390,'height':844}, {'width':360,'height':740}, {'width':844,'height':390}, {'width':320,'height':568}]:
            if wanted(str(viewport['width'])):play(browser.new_page(), viewport, url)
        if wanted('hub'):check_hub(browser, base)
        if wanted('records'):check_season_records(browser, base)
        if wanted('sale'):check_sale_and_reserve(browser, url)
        if wanted('bank'):check_bank_review(browser, base, url)
        if wanted('costly'):check_costly_choices(browser, url)
        if wanted('roster'):check_roster(browser, url)
        if wanted('native'):check_native(browser, base)
        if wanted('focus'):check_scan_focus(browser, base)
        if wanted('speech'):check_speech(browser, base)
        if wanted('tavern'):check_tavern(browser, url)
    finally:
        browser.close();server.shutdown();server.server_close()
