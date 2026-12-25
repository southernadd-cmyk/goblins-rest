"""Run against the real game via its UI, not private state or mocked game functions."""
from pathlib import Path
import re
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
    def pick(label):
        matching = choices.filter(has_text=re.compile('^'+re.escape(label)))
        expect(matching).to_have_count(1)
        # Move the two-switch cursor via real key events. Do not use clicks for gameplay.
        for _ in range(6):
            if selected.inner_text().startswith(label):
                break
            page.keyboard.press('Space')
        expect(selected).to_have_text(re.compile('^'+re.escape(label)))
        page.keyboard.press('Enter')
    def no_scroll():
        metrics = page.locator('#story').evaluate('(el) => [el.scrollHeight,el.clientHeight]')
        assert metrics[0] <= metrics[1]+2, f'Story overflows at {viewport}: {metrics} {story.inner_text()}'
    # Park the pointer on a plaque while auto-scanning: it must advance despite the pointer.
    choices.first.hover()
    expect(selected).not_to_have_text(re.compile('^Open the tavern'), timeout=5000)
    choices.filter(has_text='Settings').click()
    choices.filter(has_text='Scanning: one switch auto').click()
    expect(story).to_contain_text('two switches, manual')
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
    pick('Open tomorrow')
    expect(choices.filter(has_text='Swords, rope and grapples')).to_contain_text('16 shards (discounted)')
    expect(choices.filter(has_text='Stew, ale and chickens')).to_contain_text('6 shards (discounted)')
    pick('Swords, rope and grapples')
    expect(story).to_contain_text('Shards: 23')
    assert not errors, errors
    print(f'PASS {viewport}: scan, loot, all tally pages, discount and accounting')
    page.close()

with sync_playwright() as p:
    browser = p.chromium.launch()
    for viewport in [{'width':1366,'height':768}, {'width':390,'height':844}]:
        play(browser.new_page(), viewport)
    browser.close()
