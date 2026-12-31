'use strict';
/* Shared tuning and pure rules for The Goblin's Rest.
   Loaded by index.html as a plain script (works from file://) and by
   sim.mjs through createRequire, so the balance sim and the game
   read the same numbers. */
(function (root) {
  const TUNING = {
    seasonDays: 12,            /* 2 open days a week, six weeks */
    tributeTarget: 300,
    startShards: 70,
    startShelves: { food: 2, gear: 1, curios: 0 },
    price: { food: 9, gear: 18, curios: 16 },
    offerRate: 0.65,            /* their offer, as a share of your price */
    lots: [
      { cat: 'food', qty: 6, cost: 16 },
      { cat: 'gear', qty: 4, cost: 26 },
      { cat: 'curios', qty: 3, cost: 20 },
    ],
    kitchenBonus: 2,           /* extra food per food lot */
    stageFoodBonus: 2,         /* extra shards per food sale */
    signBonus: 2,              /* extra shards per gear/curios sale */
    backroomBonusCurios: 1,    /* extra curio in villain hauls */
    customersPerDay: 3,
    tablesCustomers: 4,
    improvements: {
      tables: 25, stage: 30, backroom: 50, trophy: 25, kitchen: 25, sign: 35,
      'hero-table': 30, 'villain-booth': 30, cellar: 35, 'private-booth': 40, noticeboard: 20,
    },
    builds: {
      tables:{slot:'floor',upkeep:1,payback:'about three busy days from the extra customer'},
      stage:{slot:'window',upkeep:1,payback:'about four days if heroes keep coming for food'},
      backroom:{slot:'shadow',upkeep:1,payback:'about four villain hauls from richer loot'},
      trophy:{slot:'wall',upkeep:0,payback:'political, not cash: displayed loot draws harder'},
      kitchen:{slot:'yard',upkeep:1,payback:'about three food lots from extra portions'},
      sign:{slot:'street',upkeep:1,payback:'about four days of gear and curio sales'},
      'hero-table':{slot:'window',upkeep:1,payback:'about three hero specials at the premium'},
      'villain-booth':{slot:'shadow',upkeep:1,payback:'about three simmering nights of bigger tips'},
      cellar:{slot:'yard',upkeep:1,payback:'about four supplier lots from extra stock and less spoilage'},
      'private-booth':{slot:'floor',upkeep:2,payback:'political: cheaper favours, extra capacity, calmer brawls'},
      noticeboard:{slot:'wall',upkeep:0,payback:'quests turn special sales into favours'},
    },
    politics: { protectionCost:2, supplyCost:2, courtReliefCost:2, courtRelief:15,
      secretCost:1, exclusiveCost:2, monopolyFee:40 },
    /* Loop rework tuning, shared by game and sim. */
    favouriteTip: 4,
    favouriteKnownTip: 1,
    foodSpoilAbove: 7,
    foodSpoilAmount: 2,
    specials: [
      { id:'hero-breakfast', name:"Hero's breakfast", cost:{food:2}, servings:2, price:14, side:'heroes',
        blurb:'Two hot plates with racing colours on the napkins.' },
      { id:'villain-supper', name:"Villain's supper", cost:{food:1, curios:1}, servings:2, price:14, side:'villains',
        blurb:'Rich stew, dark ale, and a charm under each bowl.' },
      { id:'stew-polish', name:'Stew and polish', cost:{food:1, gear:1}, servings:2, price:13, side:'both',
        blurb:'A hot meal while blades and buckles get their shine back.' },
      { id:'marquis-tasting', name:"Marquis's tasting", cost:{food:1, curios:2}, servings:1, price:24, side:'villains',
        blurb:'One small, perfect plate that expects applause.' },
    ],
    favourites: {
      rivet:{ kind:'special', special:'hero-breakfast', text:"Rivet loves the Hero's breakfast, served hot before racing talk starts.",
        hint:'Rivet keeps glancing at the kitchen and talking about a proper racing breakfast.' },
      midge:{ kind:'house', cat:'food', text:'Midge loves stew on the house, with time to trade gossip.',
        hint:'Midge says free stew loosens tongues, hers included.' },
      gristle:{ kind:'offer', cat:'gear', text:'Gristle loves a fair offer on gear, no haggling theatre.',
        hint:'Gristle hates haggling more than he hates paying.' },
      marquis:{ kind:'full', cat:'curios', text:'The Marquis loves a curio at full price, presented like treasure.',
        hint:'The Marquis only respects a curio if the price makes the room look up.' },
      tozz:{ kind:'special', special:'stew-polish', text:'Tozz loves Stew and polish: food, tools, everything mended.',
        hint:'Tozz keeps polishing a buckle while he waits for food.' },
      echo:{ kind:'special', special:'villain-supper', text:"Echo loves the Villain's supper, especially the charm under the bowl.",
        hint:'Echo asks whether supper comes with anything that hums.' },
      nix:{ kind:'full', cat:'gear', text:'Nix loves gear at full price if the edge is honest.',
        hint:'Nix says cheap blades cost more later.' },
      pip:{ kind:'offer', cat:'food', text:'Pip loves a fair offer on food and a quiet corner.',
        hint:'Pip will pay fairly for food if nobody makes a fuss.' },
      king:{ kind:'prize', text:'The Goblin King loves a legendary item presented with a full tribute chest.',
        hint:'The collector says the King practises his pleased face for legendary things.' },
    },
    helpers: {
      midge:{ name:'Midge', wage:4, pocketChance:0.16, pocketAmount:4,
        benefit:'warns who is coming, reads room tension exactly, and adds 1 food to food lots',
        pocket:'pockets a few shards for gossip money, then usually brings back a useful rumour' },
      pip:{ name:'Pip', wage:4, pocketChance:0.20, pocketAmount:5,
        benefit:'warns who is coming, spots loot provenance, adds 1 gear to gear lots, and knocks 2 shards off haul prices',
        pocket:'pockets a few shards for corner-seat money, then usually brings back something useful' },
    },
    tension: {
      seatApartTip:0, plyTip:4, simmerTip:7,
      plyBrawlChance:0.10, simmerBaseChance:0.28, simmerPerLevel:0.12,
      bangGoodChance:0.55, bangDamage:10, bellCost:5,
      duckGoodChance:0.50, duckRounds:10, duckDamage:10,
    },
    provenance: [
      { owner:'nix', item:'the warm brass key', mark:'a watchtower crest scratched into the brass', where:'the flooded toll vault',
        returnReward:8, fence:14, melt:8, displaySide:'heroes' },
      { owner:'marquis', item:'the singing silver cup', mark:'the Marquis family seal under the silver', where:'an Obsidian City counting house',
        returnReward:12, fence:17, melt:10, displaySide:'villains' },
      { owner:'king', item:"the King's trophy cup", mark:"the King's own seal under the trophy base", where:'the old race store',
        returnReward:11, fence:13, melt:7, displaySide:'heroes' },
      { owner:'echo', item:'the glass apple', mark:'a listening ear etched beside the golden seed', where:'a private orchard vault',
        returnReward:10, fence:16, melt:8, displaySide:'villains' },
      { owner:'tozz', item:'the thumb-sized tower bell', mark:'a tower mason mark beside the bell clapper', where:'the old watchtower road',
        returnReward:8, fence:14, melt:7, displaySide:'heroes' },
      { owner:'gristle', item:'the wanting compass', mark:'a river captain stamp on the compass case', where:'an Obsidian cut barge',
        returnReward:9, fence:16, melt:9, displaySide:'villains' },
      { owner:'rivet', item:'the first starting flag', mark:'gold racing stitching and a Goblin Town start number', where:'the flooded undercroft',
        returnReward:9, fence:13, melt:6, displaySide:'heroes' },
      { owner:'marquis', item:'the hour-late mirror', mark:'a mirror frame signed by a Marquis ancestor', where:'a private auction',
        returnReward:12, fence:17, melt:9, displaySide:'villains' },
    ],
    loot: { fenceRiskChance:0.20, fenceFine:10, blackmailRefuseChance:0.35, bluffChance:0.50 },
    /* Haul economics, mirrored from the HAULS table in index.html.
       fair/mean are what the keeper pays; stock is what reaches shelves. */
    hauls: [
      { side: 'heroes', stock: { gear: 2, curios: 1 }, fair: 23, mean: 14 },
      { side: 'villains', stock: { gear: 2, curios: 2 }, fair: 27, mean: 16 },
      { side: 'heroes', stock: { food: 3, gear: 1 }, fair: 20, mean: 12 },
      { side: 'villains', stock: { curios: 3, food: 1 }, fair: 22, mean: 13 },
      { side: 'heroes', stock: { gear: 1, food: 2, curios: 1 }, fair: 22, mean: 13 },
      { side: 'villains', stock: { gear: 3, food: 1 }, fair: 26, mean: 15 },
      { side: 'heroes', stock: { curios: 2, food: 2 }, fair: 23, mean: 14 },
      { side: 'villains', stock: { curios: 2, gear: 1, food: 1 }, fair: 22, mean: 13 },
    ],
    /* Weekly event payouts used by both game and sim. */
    events: {
      collectorEarly: 10,      /* bank 20+ by week 1: collector adds goodwill gift */
      raceDayBonus: 14,        /* extra food sales on race day if stocked */
      marquisBooking: 45,      /* Marquis books the tavern, week 5 */
      echoIdentifyCost: 8,
      echoPrizeValue: 30,      /* identified mystery item sells / counts */
    },
  };

  function repWord(v) {
    if (v >= 6) return 'devoted to you';
    if (v >= 3) return 'fond of you';
    if (v >= 1) return 'warming to you';
    if (v === 0) return 'watching you';
    if (v >= -2) return 'cooling on you';
    if (v >= -5) return 'sour on you';
    return 'done with you';
  }

  function weekOf(day) { return Math.ceil(day / 2); }
  function daysToFeast(day) { return Math.max(0, TUNING.seasonDays - day + 1); }

  /* Ending from final state: chest (banked tribute), prizeGiven (bool),
     rep {heroes, villains}. Returns an ending id. */
  function endingFor(chest, prizeGiven, rep, politics) {
    politics = politics || {};
    const paid = chest >= TUNING.tributeTarget;
    const loved = rep.heroes >= 2 && rep.villains >= 2;
    const wellLoved = rep.heroes + rep.villains >= 8;
    if (paid && prizeGiven) {
      if (rep.heroes >= 3 && rep.villains >= 3 && Math.abs(rep.heroes - rep.villains) <= 4)
        return 'neutral';
      if (rep.heroes > rep.villains + 2) return 'heroes';
      if (rep.villains > rep.heroes + 2) return 'villains';
      return 'neutral';
    }
    if (prizeGiven && (loved || wellLoved)) return 'quiet';
    if (paid && (loved || wellLoved)) return 'quiet';
    if (prizeGiven && Math.max(rep.heroes, rep.villains) >= 6) return 'quiet';
    if (prizeGiven && (politics.court || 0) >= 3 && !(politics.debts || []).length) return 'quiet';
    if (paid && prizeGiven && (politics.heroes || 0) >= 4 && (politics.villains || 0) >= 4) return 'neutral';
    return 'dance';
  }

  // Forecast only public stock, cash and normal one-item requests that
  // a helper has already revealed. No roster, randomness or mutable state.
  function supplierForecast({shelves, shards, cat = null, qty = 0, cost = 0,
                             knownRequests = null, wage = 0, upkeep = 0}) {
    const categories = ['food', 'gear', 'curios'];
    const affordable = shards >= cost;
    const after = Object.fromEntries(categories.map(k =>
      [k, shelves[k] + (affordable && cat === k ? qty : 0)]));
    const remaining = affordable ? shards - cost : null;
    const reserve = wage + upkeep;
    const demand = knownRequests === null ? null : Object.fromEntries(categories.map(k =>
      [k, knownRequests.filter(request => request === k).length]));
    const shortage = demand === null ? null : Object.fromEntries(categories.map(k =>
      [k, Math.max(0, demand[k] - after[k])]));
    return {affordable, after, remaining, reserve, demand, shortage,
      free: remaining === null ? null : Math.max(0, remaining - reserve),
      reserveGap: remaining === null ? null : Math.max(0, reserve - remaining)};
  }

  // A tally compares completed ledgers only. Tribute is a transfer to the
  // chest, not a trading expense, and unrecorded cash movements are not profit.
  const NET_FIELDS = ['takings', 'costs', 'wages', 'upkeep'];
  const validLedger = row => row && NET_FIELDS.every(k =>
    Number.isSafeInteger(row[k]) && row[k] >= 0);
  const ledgerNet = row => row.takings - row.costs - row.wages - row.upkeep;

  function dayLedger(history, day, ledger) {
    if (!Number.isSafeInteger(day) || day < 1 || !validLedger(ledger))
      return {history: [], comparison: null};
    const copy = (d, row) => ({day: d, ...Object.fromEntries(NET_FIELDS.map(k => [k, row[k]]))});
    const today = copy(day, ledger);
    const old = Array.isArray(history) ? history.find(row => row && row.day === day - 1 && validLedger(row)) : null;
    if (!old || day === 1) return {history: [today], comparison: null};
    const previous = copy(day - 1, old);
    const delta = ledgerNet(today) - ledgerNet(previous);
    const changes = NET_FIELDS.map(key => {
      const difference = today[key] - previous[key];
      return {key, difference, effect: key === 'takings' ? difference : -difference};
    }).filter(change => change.difference !== 0);
    // Pick the strongest actual contribution in the direction of the net
    // change, not a guessed cause such as popularity or hidden customer demand.
    const main = changes.filter(c => Math.sign(c.effect) === Math.sign(delta))
      .sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect))[0] || null;
    return {history: [previous, today], comparison: {delta, main, changes}};
  }

  function ledgerComparisonText(comparison) {
    if (!comparison) return '';
    const {delta, main, changes} = comparison;
    if (!delta) return changes.length ? 'Same as yesterday; ledger changes offset.' : 'Same as yesterday; no ledger changes.';
    const direction = delta > 0 ? 'Up' : 'Down';
    const factor = main.key.charAt(0).toUpperCase() + main.key.slice(1);
    return direction + ' ' + Math.abs(delta) + ' from yesterday. ' + factor + ' ' +
      Math.abs(main.difference) + (main.difference > 0 ? ' higher.' : ' lower.');
  }

  const api = { TUNING, repWord, weekOf, daysToFeast, endingFor, supplierForecast, dayLedger, ledgerComparisonText };
  root.GR_RULES = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
