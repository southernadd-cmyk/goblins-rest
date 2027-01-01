# The Goblin's Rest

A Switch Game Hub tavern tycoon game set in Scree's world.
The tavern where heroes and villains both drink. They organise themselves.
You run the till, build the place room by room, and politic with the
heroes guild, villains circle and Goblin King court.

[Play The Goblin's Rest](https://southernadd-cmyk.github.io/goblins-rest/) · [Switch Game Hub](https://southernadd-cmyk.github.io/switch/) · [Hub accessibility guide](https://github.com/southernadd-cmyk/switch/blob/main/accessibility.md)

**A free, untimed fantasy management game for one or two assistive switches.** Serve customers, learn their favourites, invest in the tavern, balance rival factions and prepare tribute for the King in twelve open days. Play a day at a time or return to a saved season.

## Play

Open the game directly in your browser or select The Goblin's Rest in the Hub. For development, serve the folder over HTTP and open `index.html` on the local server.

## Controls

One switch: wait for the highlight and press your switch to choose.
Two switches: Next switch moves, Select switch chooses.
Keyboard-emulating switch mappings remain Space and Enter internally;
player-facing switch guidance never names keyboard keys. No screen has more than six
scan choices, longer lists are grouped with Back present, Repeat
information is available, and no decision has a timer. Standing price
policy in Settings turns routine serving into one press. If you use Tab to
focus a choice while scanning, Enter activates that focused choice. Space in
two-switch mode goes back to using the switch cursor. In the Hub's optional
native keyboard mode, Tab and Shift+Tab move focus and Enter or Space activate
it; scanning is off for that launch.

On compact screens, long stories can appear in pages. The phase heading
shows the current page and total. Choose Next story page to read on, then
First story page to return to the beginning. Decisions stay available
throughout. More choices changes the decision list. Read / menu offers
the full story and explanations. Very small screens and enlarged text can
still use normal page scrolling.

Sound is procedural WebAudio (`sound.js`, no audio files): tavern
ambience, a title lute motif and event stings, ducking under speech.
Sound, music, volume and an optional scan tick are in Settings;
mute is one choice in Settings. Speech reads new story screens and short scan
labels. Use Read / menu to repeat the story or read details. While story speech
is playing, a switch press stops speech without choosing. The Hub handles
speech when its enhanced voice bridge is enabled; otherwise the game uses
browser speech. Browser autoplay rules can require a first interaction.

## The season

Six weeks, 12 open days. The King wants 300 shards banked and one
legendary item. Each day: helper and supplier, today's special,
customers and favourites, room tension, weekly politics, patron-loot
dilemmas, building and favour spending, banking, tally. The morning forecast is
locked in before shopping and stays the same through service.

Supplier choices now show post-purchase stock and cash, a reserve for current wages/upkeep, and any remaining plain-goods shortfall **only** when a hired helper has announced the day’s regulars. Specials and later trade can change demand; the reserve is a pre-trade estimate, not a guaranteed nightly balance. Improvement previews show estimated payback and remaining trading days.

From the second recorded trading day, the tally compares net before tribute with yesterday and names the biggest recorded contributor to the change (takings, costs, wages or upkeep). This is a ledger comparison, not a prediction or a cash-balance calculation. Older saves begin comparison once two consecutive tallies have been recorded.

Banked shards cannot be taken back, so choosing an amount opens a short review
first: the chest before and after, what is left, and any reserve shortfall. It
starts on Back, and only its own Bank choice moves the shards. A press that
arrives in the first 0.7 seconds cannot confirm it. Banking nothing on the last
night and closing the villain booth for the guild open the same kind of review.

A choice that would buy nothing is not offered: a favour already held or with no
day left to use it, an Echo trade with no favour, or a build on the last night.

Tycoon ledger nightly: takings, costs, wages, upkeep, tribute. The financial
summary comes first; Day details pages expose the full event log with switches.
Base building in slots, ready tomorrow, with upkeep, capacity, comfort
and faction draw. Favours buy protection, supply, tribute relief,
secrets and exclusive custom. Patron loot can be returned quietly or
publicly, displayed, fenced, blackmailed, melted, kept or refused,
with debts, evidence and confrontations chaining across days.

## The tavern view

You see the room from behind the bar. `tavern.js` draws it as pixel art on the
patrons' own grid, at whatever size the page gives it. The person you are
dealing with stands at the bar, the window keeps the time of day, and shelves,
chest and till show the real numbers. The room also previews the highlighted
choice: a building appears in its slot, stock fills its shelf, the shards for a
sale are laid on the bar. A choice sets this with `show`; it never changes the
game. The reading area is an ink-on-parchment innkeeper’s daybook beside the
original room; the forecast, order slips and utility choices sit along a wooden
counter. The scan outline and pointer identify the current choice, while story
paging and enlarged-text reflow remain available. Reduced motion keeps the
picture still.

## Balance

`node sim.mjs 2000` plays seasons with fair, greedy, hero, villain,
generous, spotter, regulars, neutral, guild, circle, broker, court,
tycoon, honest and blackmailer personalities against `rules.js`.

Files: `index.html`, `rules.js`, `sim.mjs`, `tavern.js`, `tavern.css`, `reflow.css`, `sound.js`,
`sprites.js`, `hub.config.json`, `screenshots/`, `CREDITS.md`.
Forgotten Runes artwork, non-commercial, fan-made, free.

## Switch Game Hub integration (0.3)

The current manifest follows schema v1, opts in to the public Switch Game Hub,
and declares profile saves, native keyboard navigation and six optional
achievements. The game can also be played standalone. The Hub listing does
not imply inclusion in Benny's Hub. The same-origin Switch Hub
bridge accepts scan, speech and display preferences, requests them at launch,
uses a separate per-profile season key, sends completed-game milestone events,
and provides a reversible Return to Hub action through Read / menu.

Read / menu gives switch-operable pages of story and choice descriptions and can
repeat information. Long decision screens give the story more room. Completed
tallies are resumable without replaying the day; an unfinished day resumes from
its morning checkpoint. Starting a replacement season requires confirmation.
After finishing the feast, **Season records** on the title screen keeps the latest
eight completed seasons for this profile, with the actual ending, tribute,
earnings, legendary item and friends of the house. Browse without changing an
active season. Abandoned or earlier unrecorded seasons are not counted.

Run the desktop/mobile and same-origin host-fixture regression with
`python tests/playtest-regression.py` after installing Playwright and Chromium.
Use `node --test tests/supplier-forecast.test.cjs tests/daily-ledger.test.cjs tests/season-records.test.cjs`
for the purchasing forecast and day-on-day ledger calculations.
Set `CHROME_PATH` to use an existing Chrome installation for the browser test. Add section names
to run part of it, for example `390 hub tavern`.
The fixture validates the game's side of the bridge, not the deployed Hub or
physical switches. The game is listed in the public Hub; acoustic checks and
complete physical-switch playtesting are separate acceptance tasks. These
features and automated tests do not establish formal accessibility conformance.

## Licence

The [MIT licence](LICENSE) covers this game's own source code only. The Forgotten Runes artwork is not covered by it and is for non-commercial use only: see [CREDITS.md](CREDITS.md).
