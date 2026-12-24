# The Goblin's Rest

A Switch Game Hub tavern game set in Scree's world.
The tavern where heroes and villains both drink. They organise themselves.
You buy their loot, sell them gear, food and drink, and improve the place.
Your prices decide whose tavern it becomes.

## Play

Live: https://southernadd-cmyk.github.io/goblins-rest/

Open `index.html` in a browser (it works from `file://`), or serve the folder:

    python3 -m http.server 8765

then visit http://127.0.0.1:8765/

## Controls

- One switch (default): choices light up in turn. **Enter** chooses,
  **Space** pauses or resumes scanning.
- Two switches: **Space** moves to the next choice, **Enter** chooses.
  Switch modes in Settings, along with scan speed and speech.
  Settings are remembered between visits.
- Clicking or tapping a choice also works.
- No decision has a timer. Three choices at a time, almost always,
  and the lit choice explains its consequence before you press.

## The season

Six weeks to the Goblin King's feast, played as **12 open days**, two a
week. That shape keeps a season to roughly 20 to 30 minutes of switch
play, resumable any morning: the game saves automatically each morning
(localStorage), and the title screen offers Resume or a new season.

Each day: morning supplier lots, three customers (four with more tables),
evening loot appraisal with spottable legendary prizes, one improvement,
then banking into the **tribute chest**. Banked shards are the King's and
stay banked, so tribute progress never dips when you spend. The King
wants 120 shards in the chest and one legendary item for his table.
Several prizes can be held across the season; at the feast you choose
which one he gets, and the rest stay on your trophy shelf.

Something happens every week: the King's collector (week 1), race day
with Rivet's tab to settle (week 2), heroes and villains wanting the same
table (week 3), Echo offering to identify a mystery bundle (week 4), the
Marquis booking the whole tavern (week 5), then the feast (week 6).

Regulars remember favours, grudges, promises and tabs across the season,
and customers carrying three grudges stop coming while anyone else will.
Five endings: Heroes' hall, Villains' den, Neutral ground, The quiet
place, and The dance, computed from the chest, the prize, and hero and
villain reputation. Exit to title is always available at the day tally;
standalone, it returns to the title screen with the season saved.

## Balance

`node sim.mjs` plays whole seasons with six keeper personalities (fair,
greedy, hero-leaning, villain-leaning, generous, prize-spotter) against
the shared tuning in `rules.js`, the same file the game loads. Current
results (2000 seasons each): fair play pays the full tribute about a
third of the time and lands mostly in The quiet place; hero, villain and
prize-spotter routes pay reliably and reach their named endings; greedy
play fills the chest but holds no prize and dances; generous play dances
with a full heart and an empty chest. All five endings are reachable.

## Files

- `index.html` — the game (room picture drawn in code, no libraries).
- `rules.js` — shared tuning, reputation words, ending calculation.
- `sim.mjs` — balance simulator.
- `hub.config.json` — Switch Game Hub manifest (not yet listed anywhere).
- `assets/` — Forgotten Runes patron sprites. See CREDITS.md.
- `screenshots/` — verified screenshots.

Design doc: ~/workspace/your_files/tavern-keeper-design/DESIGN.md
Credits and licence: CREDITS.md (Forgotten Runes artwork, non-commercial,
fan-made, free).
