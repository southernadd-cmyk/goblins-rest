# The Goblin's Rest

A Switch Game Hub tavern tycoon game set in Scree's world.
The tavern where heroes and villains both drink. They organise themselves.
You run the till, build the place room by room, and politic with the
heroes guild, villains circle and Goblin King court.

Live at https://southernadd-cmyk.github.io/goblins-rest/

## Play

Open `index.html` in a browser, or serve the folder and visit it locally.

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
game. Reduced motion keeps the picture still.

## Balance

`node sim.mjs 2000` plays seasons with fair, greedy, hero, villain,
generous, spotter, regulars, neutral, guild, circle, broker, court,
tycoon, honest and blackmailer personalities against `rules.js`.

Files: `index.html`, `rules.js`, `sim.mjs`, `tavern.js`, `tavern.css`, `reflow.css`, `sound.js`,
`sprites.js`, `hub.config.json`, `screenshots/`, `CREDITS.md`.
Forgotten Runes artwork, non-commercial, fan-made, free.

## Switch Hub preparation (0.3)

The manifest follows schema v1; the Switch listing is deliberately disabled until
the new build has been validated in a real Hub launch. The same-origin Switch Hub
bridge accepts scan, speech and display preferences, requests them at launch,
uses a separate per-profile season key, sends completed-game milestone events,
and provides a reversible Return to Hub action through Read / menu.

Read / menu gives switch-operable pages of story and choice descriptions and can
repeat information. Long decision screens give the story more room. Completed
tallies are resumable without replaying the day; an unfinished day resumes from
its morning checkpoint. Starting a replacement season requires confirmation.

Run the desktop/mobile and same-origin host-fixture regression with
`python tests/playtest-regression.py` after installing Playwright and Chromium.
Set `CHROME_PATH` to use an existing Chrome installation. Add section names
to run part of it, for example `390 hub tavern`.
The fixture validates the game's side of the bridge, not the deployed Hub or
physical switches. Real Hub preview, acoustic checks, and physical-switch
playtesting remain release gates before switching the manifest flag on.

## Licence

The [MIT licence](LICENSE) covers this game's own source code only. The Forgotten Runes artwork is not covered by it and is for non-commercial use only: see [CREDITS.md](CREDITS.md).
