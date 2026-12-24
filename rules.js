'use strict';
/* Shared tuning and pure rules for The Goblin's Rest.
   Loaded by index.html as a plain script (works from file://) and by
   sim.mjs through createRequire, so the balance sim and the game
   read the same numbers. */
(function (root) {
  const TUNING = {
    seasonDays: 12,            /* 2 open days a week, six weeks */
    tributeTarget: 120,
    startShards: 70,
    startShelves: { food: 2, gear: 1, curios: 0 },
    price: { food: 9, gear: 18, curios: 16 },
    offerRate: 0.65,            /* their offer, as a share of your price */
    lots: [
      { cat: 'food', qty: 7, cost: 12 },
      { cat: 'gear', qty: 5, cost: 20 },
      { cat: 'curios', qty: 4, cost: 16 },
    ],
    kitchenBonus: 2,           /* extra food per food lot */
    stageFoodBonus: 1,         /* extra shards per food sale */
    signBonus: 2,              /* extra shards per gear/curios sale */
    backroomBonusCurios: 1,    /* extra curio in villain hauls */
    customersPerDay: 3,
    tablesCustomers: 4,
    improvements: {
      tables: 25, stage: 40, backroom: 40, trophy: 25, kitchen: 35, sign: 30,
    },
    /* Haul economics, mirrored from the HAULS table in index.html.
       fair/mean are what the keeper pays; stock is what reaches shelves. */
    hauls: [
      { side: 'heroes', stock: { gear: 2, curios: 1 }, fair: 17, mean: 10 },
      { side: 'villains', stock: { gear: 2, curios: 2 }, fair: 21, mean: 12 },
      { side: 'heroes', stock: { food: 3, gear: 1 }, fair: 14, mean: 8 },
      { side: 'villains', stock: { curios: 3, food: 1 }, fair: 16, mean: 9 },
      { side: 'heroes', stock: { gear: 1, food: 2, curios: 1 }, fair: 16, mean: 9 },
      { side: 'villains', stock: { gear: 3, food: 1 }, fair: 20, mean: 11 },
      { side: 'heroes', stock: { curios: 2, food: 2 }, fair: 17, mean: 10 },
      { side: 'villains', stock: { curios: 2, gear: 1, food: 1 }, fair: 16, mean: 9 },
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
  function endingFor(chest, prizeGiven, rep) {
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
    return 'dance';
  }

  const api = { TUNING, repWord, weekOf, daysToFeast, endingFor };
  root.GR_RULES = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
