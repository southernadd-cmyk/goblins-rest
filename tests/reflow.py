"""Targeted standalone layout checks using real browser focus and switch key events."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
OUT=Path(os.environ.get('REFLOW_SCREENSHOTS','/tmp'))
URL=(ROOT/'index.html').as_uri()

def geometry(page):
    assert page.evaluate('''()=>{
      const nodes=[...document.querySelectorAll('header,#story,#preview,#choices,button.choice')].filter(n=>n.getClientRects().length);
      return document.documentElement.scrollWidth<=innerWidth && nodes.every(n=>{
        const r=n.getBoundingClientRect();
        return r.width>=44 && r.right<=innerWidth+1 && r.left>=-1 && n.scrollHeight<=n.clientHeight+2 && n.scrollWidth<=n.clientWidth+2;
      });
    }'''), 'Overflow or clipped panel'

def on_screen(node):
    assert node.evaluate('''n=>{const r=n.getBoundingClientRect(), g=3;
      return r.top>=g && r.bottom<=innerHeight-g && r.left>=g && r.right<=innerWidth-g
         && [r.top+4,r.bottom-4].every(y=>n.contains(document.elementFromPoint(r.left+r.width/2,y)));}'''), node.inner_text()

def check(page, size, name, double=False, forced=False):
    page.set_viewport_size(size)
    page.emulate_media(reduced_motion='reduce', forced_colors='active' if forced else 'none')
    page.goto(URL)
    page.evaluate("localStorage.setItem('goblins-rest-settings',JSON.stringify({speech:false,mode:'manual',sound:false,music:false,lighting:false}))")
    page.reload()
    if double:
        normal=page.locator('#choices button').first.evaluate('n=>parseFloat(getComputedStyle(n).fontSize)')
        page.add_style_tag(content='html{font-size:200%}')
        assert page.locator('#choices button').first.evaluate('n=>parseFloat(getComputedStyle(n).fontSize)')>=normal*1.99
    choices=page.locator('#choices button')
    active=page.locator('#choices button.hl')
    geometry(page)
    page.keyboard.press('Space'); on_screen(active)
    for _ in range(choices.count()-1):page.keyboard.press('Space');on_screen(active)
    expect(active).to_contain_text('Open the tavern')
    page.keyboard.press('Enter')
    expect(page.locator('#story')).to_contain_text('hot breakfast in racing colours')
    geometry(page)
    if name=='320-normal':
        page.evaluate('window.scrollTo(0,0)')
        page.screenshot(path=str(OUT/'Goblins Rest - Reading at 320.png'))
    page.keyboard.press('Space');on_screen(active)
    for _ in range(choices.count()-1):page.keyboard.press('Space');on_screen(active)
    expect(active).to_contain_text('Hire Midge')
    target=choices.nth(1)
    for _ in range(8):
        page.keyboard.press('Tab')
        if target.evaluate('n=>n===document.activeElement'):break
    expect(target).to_be_focused();on_screen(target)
    assert target.evaluate('n=>getComputedStyle(n).outlineStyle')=='dashed'
    if name=='320-normal':page.screenshot(path=str(OUT/'Goblins Rest - Tab and scan at 320.png'))
    if forced:page.screenshot(path=str(OUT/'Goblins Rest - Forced colours at 320.png'))
    page.keyboard.press('Enter');expect(page.locator('#story')).to_contain_text('supplier')
    geometry(page)
    if double:page.screenshot(path=str(OUT/'Goblins Rest - Double text at 320.png'))
    print('PASS',name,': all choices fit, title and gameplay scan target visible, Tab focus distinct, Enter respects focus, no nested overflow')

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME_PATH'),args=['--disable-dev-shm-usage','--disable-webgl'])
    for double,forced in [(False,False),(True,False),(False,True)]:
        check(b.new_page(),{'width':320,'height':568},'320-'+('double' if double else 'forced' if forced else 'normal'),double,forced)
    check(b.new_page(),{'width':320,'height':213},'320-short')
    page=b.new_page(viewport={'width':320,'height':568},reduced_motion='reduce')
    page.goto(URL)
    page.evaluate("localStorage.setItem('goblins-rest-settings',JSON.stringify({speech:false,mode:'auto',interval:700,sound:false,music:false,lighting:false}))")
    page.reload()
    a=page.locator('#choices .hl')
    expect(a).not_to_contain_text('Open the tavern');on_screen(a)
    page.keyboard.press('Space');expect(page.locator('#hint')).to_contain_text('Auto scanning paused')
    text=a.inner_text();page.wait_for_timeout(850);assert a.inner_text()==text
    print('PASS 320 auto-scan reveals target and brake holds it')
    b.close()
