// Balance sim for The Goblin's Rest.
// Plays whole 12-day seasons with several keeper personalities against the
// shared tuning in rules.js (the same file index.html loads). Customer and
// haul categories mirror the game's tables; choices mirror each personality.
// Run: node sim.mjs [seasonsPerPersonality]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { TUNING, endingFor } = require('./rules.js');

const SEASONS = Number(process.argv[2] || 2000);

// Deterministic RNG so results are reproducible.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Customer wants by category, mirroring CUSTOMERS in index.html (8 regulars).
const CUSTOMER_CATS = ['food', 'food', 'gear', 'curios', 'gear', 'curios', 'gear', 'food'];
const CUSTOMER_SIDES = ['heroes', 'heroes', 'villains', 'villains', 'heroes', 'villains', 'heroes', 'villains'];

const PERSONALITIES = {
  fair:     { sale: 'offer', appraisal: 'fair',  improve: ['tables', 'kitchen', 'sign'], reserve: 25, event: 'kind' },
  greedy:   { sale: 'full',  appraisal: 'mean',  improve: ['sign', 'tables'],            reserve: 15, event: 'greedy' },
  heroes:   { sale: 'side',  appraisal: 'spot',  improve: ['stage', 'tables', 'trophy'], reserve: 25, event: 'heroes' },
  villains: { sale: 'side',  appraisal: 'spot',  improve: ['backroom', 'tables', 'sign'], reserve: 25, event: 'villains' },
  generous: { sale: 'house', appraisal: 'fair',  improve: ['trophy', 'stage', 'tables'], reserve: 10, event: 'kind' },
  spotter:  { sale: 'offer', appraisal: 'spot',  improve: ['trophy', 'tables'],          reserve: 20, event: 'kind' },
};

function price(cat, built) {
  let p = TUNING.price[cat];
  if (cat === 'food' && built.has('stage')) p += TUNING.stageFoodBonus;
  if (cat !== 'food' && built.has('sign')) p += TUNING.signBonus;
  return p;
}

function playSeason(personality, rand) {
  const P = PERSONALITIES[personality];
  const S = {
    shards: TUNING.startShards, chest: 0,
    shelves: { ...TUNING.startShelves },
    rep: { heroes: 0, villains: 0 },
    built: new Set(), prizes: 0,
  };
  const buyLot = () => {
    // Buy the lot for the emptiest shelf the keeper can afford, keeping a
    // small float for the evening haul.
    const lots = [...TUNING.lots].sort((a, b) => S.shelves[a.cat] - S.shelves[b.cat]);
    for (const lot of lots) {
      if (S.shards - lot.cost >= 8) {
        S.shards -= lot.cost;
        S.shelves[lot.cat] += lot.qty + (lot.cat === 'food' && S.built.has('kitchen') ? TUNING.kitchenBonus : 0);
        return;
      }
    }
  };
  for (let day = 1; day <= TUNING.seasonDays; day++) {
    buyLot();
    const n = S.built.has('tables') ? TUNING.tablesCustomers : TUNING.customersPerDay;
    const start = ((day - 1) * 3) % CUSTOMER_CATS.length;
    for (let i = 0; i < n; i++) {
      const idx = (start + i + (rand() < 0.25 ? 1 : 0)) % CUSTOMER_CATS.length;
      const cat = CUSTOMER_CATS[idx], side = CUSTOMER_SIDES[idx];
      if (S.shelves[cat] <= 0) { S.rep[side] -= 1; continue; }
      S.shelves[cat]--;
      const full = price(cat, S.built);
      const offer = Math.max(2, Math.round(full * TUNING.offerRate));
      let mode = P.sale;
      if (mode === 'side') {
        const favoured = personality === 'heroes' ? 'heroes' : 'villains';
        mode = side === favoured ? 'offer' : 'full';
      }
      if (mode === 'full') { S.shards += full; S.rep[side] -= 1; }
      else if (mode === 'offer') { S.shards += offer; S.rep[side] += 1; }
      else { S.rep[side] += 2; } // on the house
    }
    // Weekly events (days 2, 4, 6, 8, 10), simplified to their payouts.
    if (day === 2 && S.chest >= 20) S.shards += TUNING.events.collectorEarly;
    if (day === 4 && S.shelves.food >= 3) {
      S.shelves.food -= 3; S.shards += 3 * price('food', S.built); S.rep.heroes += 2;
    }
    if (day === 6) {
      if (P.event === 'heroes') { S.rep.heroes += 2; S.rep.villains -= 2; }
      else if (P.event === 'villains') { S.rep.villains += 2; S.rep.heroes -= 2; }
      else if (S.rep.heroes >= 0 && S.rep.villains >= 0) { S.rep.heroes += 1; S.rep.villains += 1; }
      else { S.shards = Math.max(0, S.shards - 8); S.rep.heroes -= 1; S.rep.villains -= 1; }
    }
    if (day === 8) {
      if (P.event === 'greedy') { S.shards += 18; S.rep.villains -= 1; }
      else if (S.shards >= TUNING.events.echoIdentifyCost) {
        S.shards -= TUNING.events.echoIdentifyCost; S.prizes++;
      }
    }
    if (day === 10) {
      if (P.event === 'greedy') { S.shards += TUNING.events.marquisBooking * 2; S.rep.villains -= 1; }
      else if (P.event === 'kind' && personality === 'generous') { S.rep.heroes += 2; S.rep.villains += 1; }
      else { S.shards += TUNING.events.marquisBooking; S.rep.heroes += 1; S.rep.villains += 1; }
    }
    // Evening haul.
    const haul = TUNING.hauls[(day - 1) % TUNING.hauls.length];
    const takeStock = (extra) => {
      for (const [k, v] of Object.entries(haul.stock)) S.shelves[k] += v;
      if (haul.side === 'villains' && S.built.has('backroom')) S.shelves.curios += TUNING.backroomBonusCurios;
      if (extra) S.shelves.curios += 1;
    };
    if (P.appraisal === 'mean' && S.shards >= haul.mean) {
      S.shards -= haul.mean; takeStock(true); S.rep[haul.side] -= 2;
    } else if (S.shards >= haul.fair) {
      S.shards -= haul.fair;
      if (P.appraisal === 'spot') { takeStock(false); S.prizes++; }
      else takeStock(true);
      S.rep[haul.side] += 1;
    }
    // Night improvement, then bank down to the reserve.
    for (const id of P.improve) {
      if (!S.built.has(id) && S.shards - TUNING.improvements[id] >= P.reserve) {
        S.shards -= TUNING.improvements[id]; S.built.add(id);
        if (id === 'stage') { S.rep.heroes += 2; S.rep.villains -= 1; }
        if (id === 'backroom') { S.rep.villains += 2; S.rep.heroes -= 1; }
        if (id === 'trophy') { S.rep.heroes += 1; S.rep.villains += 1; }
        break;
      }
    }
    const need = TUNING.tributeTarget - S.chest;
    if (need > 0 && S.shards > P.reserve) {
      const bank = Math.min(need, S.shards - P.reserve);
      S.shards -= bank; S.chest += bank;
    }
    if (day === TUNING.seasonDays) {
      // Last night: everything spare goes in the chest.
      const lastNeed = TUNING.tributeTarget - S.chest;
      const bank = Math.min(lastNeed, S.shards);
      S.shards -= bank; S.chest += bank;
    }
  }
  return {
    chest: S.chest, shards: S.shards, prizes: S.prizes,
    rep: S.rep, ending: endingFor(S.chest, S.prizes > 0, S.rep),
  };
}

const endings = ['heroes', 'villains', 'neutral', 'quiet', 'dance'];
console.log(`The Goblin's Rest balance sim: ${SEASONS} seasons per personality, ` +
  `${TUNING.seasonDays} days, tribute ${TUNING.tributeTarget} + 1 prize`);
for (const name of Object.keys(PERSONALITIES)) {
  const rand = rng(1234 + name.length * 777);
  const counts = Object.fromEntries(endings.map(e => [e, 0]));
  let chestSum = 0, paid = 0, prized = 0;
  const chests = [];
  for (let i = 0; i < SEASONS; i++) {
    const r = playSeason(name, rand);
    counts[r.ending]++; chestSum += r.chest; chests.push(r.chest);
    if (r.chest >= TUNING.tributeTarget) paid++;
    if (r.prizes > 0) prized++;
  }
  chests.sort((a, b) => a - b);
  const pct = n => (100 * n / SEASONS).toFixed(0) + '%';
  console.log(
    `${name.padEnd(9)} chest median ${chests[SEASONS >> 1]} mean ${(chestSum / SEASONS).toFixed(0)}` +
    ` | tribute paid ${pct(paid)} | prize held ${pct(prized)} | endings ` +
    endings.map(e => `${e} ${pct(counts[e])}`).join(', '));
}
