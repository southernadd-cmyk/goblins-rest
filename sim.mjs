// Balance sim for The Goblin's Rest loop rework: favourites,
// specials/spoilage, tension/brawls, loot provenance, helpers.
// Run: node sim.mjs [seasonsPerPersonality]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { TUNING, endingFor } = require('./rules.js');
const SEASONS = Number(process.argv[2] || 2000);
function rng(seed){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
const CUSTOMERS=[['rivet','food','heroes'],['midge','food','heroes'],['gristle','gear','villains'],['marquis','curios','villains'],['tozz','gear','heroes'],['echo','curios','villains'],['nix','gear','heroes'],['pip','food','villains']];
const PERSONALITIES={
 fair:{sale:'offer',appraisal:'fair',loot:'return',special:'stew-polish',tension:'apart',helper:'pip',improve:['tables','kitchen','sign'],reserve:25,event:'kind'},
 greedy:{sale:'full',appraisal:'mean',loot:'fence',special:'marquis-tasting',tension:'simmer',helper:'pip',improve:['sign','tables'],reserve:15,event:'greedy'},
 heroes:{sale:'side',appraisal:'fair',loot:'keep',special:'hero-breakfast',tension:'heroes',helper:null,improve:['stage','tables','trophy'],reserve:25,event:'heroes'},
 villains:{sale:'side',appraisal:'fair',loot:'keep',special:'villain-supper',tension:'villains',helper:null,improve:['backroom','tables','sign'],reserve:25,event:'villains'},
 generous:{sale:'generous',appraisal:'fair',loot:'display',special:'stew-polish',tension:'apart',helper:'midge',improve:['trophy','tables'],reserve:20,event:'kind'},
 spotter:{sale:'offer',appraisal:'fair',loot:'mixed',special:'match',tension:'simmer',helper:'midge',improve:['tables'],reserve:15,event:'kind'},
 regulars:{sale:'favourite',appraisal:'fair',loot:'mixed',special:'match',tension:'simmer',helper:'pip',improve:['tables','trophy','kitchen'],reserve:22,event:'kind'},
 neutral:{sale:'favourite',appraisal:'fair',loot:'mixed',special:'match',tension:'apart',helper:'pip',improve:['tables','trophy'],reserve:22,event:'kind'},
 guild:{sale:'side',appraisal:'fair',loot:'return',special:'hero-breakfast',tension:'heroes',helper:null,improve:['hero-table','tables','kitchen','noticeboard'],reserve:20,event:'heroes',politics:'guild'},
 circle:{sale:'side',appraisal:'fair',loot:'mixed',special:'villain-supper',tension:'villains',helper:'pip',improve:['villain-booth','tables','sign','private-booth'],reserve:20,event:'villains',politics:'circle'},
 broker:{sale:'favourite',appraisal:'fair',loot:'mixed',special:'match',tension:'apart',helper:'pip',improve:['private-booth','tables','noticeboard','cellar'],reserve:22,event:'kind',politics:'broker'},
 court:{sale:'offer',appraisal:'fair',loot:'return',special:'stew-polish',tension:'apart',helper:'midge',improve:['trophy','tables','sign'],reserve:25,event:'kind',politics:'court'},
 tycoon:{sale:'full',appraisal:'fair',loot:'fence',special:'match',tension:'simmer',helper:'pip',improve:['tables','sign','cellar','private-booth'],reserve:12,event:'greedy',politics:'tycoon'},
 honest:{sale:'offer',appraisal:'fair',loot:'public',special:'stew-polish',tension:'apart',helper:'midge',improve:['tables','noticeboard','trophy'],reserve:20,event:'kind',politics:'broker'},
 blackmailer:{sale:'full',appraisal:'mean',loot:'blackmail',special:'villain-supper',tension:'simmer',helper:'pip',improve:['villain-booth','private-booth','tables'],reserve:12,event:'greedy',politics:'circle'},
};
function price(cat,built){let p=TUNING.price[cat];if(cat==='food'&&built.has('stage'))p+=TUNING.stageFoodBonus;if(cat!=='food'&&built.has('sign'))p+=TUNING.signBonus;return p;}
const specialById=id=>TUNING.specials.find(x=>x.id===id);
const canAfford=(s,c)=>Object.entries(c).every(([k,v])=>s[k]>=v);
const payStock=(s,c)=>Object.entries(c).forEach(([k,v])=>s[k]-=v);
function playSeason(personality,rand){
 const P=PERSONALITIES[personality];
 const S={shards:TUNING.startShards,chest:0,shelves:{...TUNING.startShelves},rep:{heroes:0,villains:0},
  built:new Set(),prizes:0,known:new Set(),displayed:[],helperDebt:0,memory:{},loyalty:{heroes:0,villains:0},favours:{heroes:0,villains:0,court:0},debts:[],evidence:0,construction:null,protection:false,supplyDeal:false,exclusiveSide:null,
  stats:{specialsSold:0,specialsSpoiled:0,brawls:0,favourites:0,stockEnd:0}};
 const helper=P.helper?TUNING.helpers[P.helper]:null;
 const mem=id=>S.memory[id]||(S.memory[id]={favours:0,grudges:0});
 const buyLot=()=>{const lots=[...TUNING.lots].sort((a,b)=>S.shelves[a.cat]-S.shelves[b.cat]);
  for(const lot of lots){if(S.shelves.food+S.shelves.gear+S.shelves.curios>14)break;const lotCost=Math.max(1,lot.cost-(S.supplyDeal?10:0));if(S.shelves[lot.cat]<4&&S.shards-lotCost>=8){S.shards-=lotCost;S.supplyDeal=false;
   S.shelves[lot.cat]+=lot.qty+(lot.cat==='food'&&S.built.has('kitchen')?TUNING.kitchenBonus:0)
    +(P.helper==='midge'&&lot.cat==='food'?1:0)+(P.helper==='pip'&&lot.cat==='gear'?1:0)+(S.built.has('cellar')?1:0);return;}}};
 const todays=day=>{const n=3+(S.built.has('tables')?1:0)+(S.built.has('private-booth')?1:0)+(S.exclusiveSide?1:0);
  const start=((day-1)*3)%CUSTOMERS.length;const r=[];
  for(let i=0;i<CUSTOMERS.length;i++)r.push(CUSTOMERS[(start+i)%CUSTOMERS.length]);
  const pool=r.filter(c=>c[0]!==P.helper);
  const willing=pool.filter(c=>((S.memory[c[0]]||{}).grudges||0)<3);
  return (willing.length?willing:pool).slice(0,n);};
 const compose=customers=>{let id=P.special;
  if(id==='match'){const loved=customers.map(c=>TUNING.favourites[c[0]])
    .find(f=>f&&f.kind==='special'&&canAfford(S.shelves,specialById(f.special).cost));
   id=loved?loved.special:'stew-polish';}
  let sp=specialById(id);
  if(sp.side!=='both'&&customers.filter(c=>c[2]===sp.side).length<2)sp=specialById('stew-polish');
  if(!canAfford(S.shelves,sp.cost)){sp=TUNING.specials.find(x=>canAfford(S.shelves,x.cost));if(!sp)return null;}
  payStock(S.shelves,sp.cost);return{id:sp.id,left:sp.servings,def:sp};};
 const favTip=(id,kind,cat,specialId)=>{const f=TUNING.favourites[id];if(!f)return;
  const hit=f.kind==='special'?(kind==='special'&&f.special===specialId):(f.kind===kind&&f.cat===cat);
  if(!hit)return;const known=S.known.has(id);
  S.shards+=known?TUNING.favouriteKnownTip:TUNING.favouriteTip;
  if(!known){S.known.add(id);S.stats.favourites++;S.favours[CUSTOMERS.find(c=>c[0]===id)[2]]++;}};
 for(let day=1;day<=TUNING.seasonDays;day++){
  if(S.construction&&S.construction.readyDay<=day){S.built.add(S.construction.id);S.construction=null;}
  if(S.helperDebt){S.shards+=S.helperDebt+2;S.helperDebt=0;}
  buyLot();
  const customers=todays(day);
  let special=compose(customers);
  for(const[id,cat,side]of customers){
   const fav=TUNING.favourites[id];
   const wants=special&&special.left>0&&((P.sale==='favourite'&&fav.kind==='special'&&fav.special===special.id)
     ||(special.def.side==='both'&&rand()<0.55)||(special.def.side===side&&rand()<0.75));
   if(wants){special.left--;S.stats.specialsSold++;S.shards+=special.def.price+((side==='heroes'&&S.built.has('hero-table'))||(side==='villains'&&S.built.has('villain-booth'))?2:0);if(S.built.has('noticeboard'))S.favours[side]++;
    
    mem(id).favours++;favTip(id,'special',cat,special.id);continue;}
   if(S.shelves[cat]<=0){S.rep[side]--;mem(id).grudges++;continue;}
   S.shelves[cat]--;
   const full=price(cat,S.built),offer=Math.max(2,Math.round(full*TUNING.offerRate));
   let mode=P.sale;
   if(mode==='side')mode=side===(personality==='heroes'?'heroes':'villains')?'offer':'full';
   if(mode==='favourite'){mode=fav.kind==='special'?'offer':fav.kind;if(fav.cat!==cat)mode='offer';}
   if(mode==='generous')mode=cat==='food'?'house':'offer';
   if(mode==='full'){
    const walk=Math.max(0,Math.min(0.60,0.12+mem(id).grudges*0.12-mem(id).favours*0.02))
      *((fav.kind==='full'&&fav.cat===cat)?0.5:1);
    if(rand()<walk){S.shelves[cat]++;S.rep[side]--;mem(id).grudges++;continue;}
    S.shards+=full;S.rep[side]--;mem(id).grudges++;
   }
   else if(mode==='offer'){S.shards+=offer;mem(id).favours++;}
   else{S.rep[side]++;mem(id).favours++;}
   favTip(id,mode,cat,null);
  }
  const heroes=customers.filter(c=>c[2]==='heroes').length;
  const villains=customers.filter(c=>c[2]==='villains').length;
  let level=(heroes&&villains)?1:0;
  if(Math.abs(S.rep.heroes-S.rep.villains)>=4)level++;
  if(S.displayed.length>=2)level++;
  level=Math.min(3,level);
  let tip=0,chance=0;
  if(P.tension==='heroes'){tip=TUNING.tension.plyTip;chance=TUNING.tension.plyBrawlChance;S.rep.heroes++;S.rep.villains--;S.favours.heroes++;}
  if(P.tension==='villains'){tip=TUNING.tension.plyTip;chance=TUNING.tension.plyBrawlChance;S.rep.villains++;S.rep.heroes--;S.favours.villains++;}
  if(P.tension==='simmer'){tip=TUNING.tension.simmerTip+(S.built.has('villain-booth')?3:0);
   chance=Math.min(0.75,TUNING.tension.simmerBaseChance+level*TUNING.tension.simmerPerLevel);}
  S.shards+=tip;
  if(chance&&rand()<chance){S.stats.brawls++;
   if(personality==='greedy'||personality==='villains'){
    if(rand()<TUNING.tension.duckGoodChance){S.shards+=TUNING.tension.duckRounds;S.rep.heroes++;S.rep.villains++;}
    else{S.shards=Math.max(0,S.shards-(S.protection?0:TUNING.tension.duckDamage));S.protection=false;S.rep.heroes--;S.rep.villains--;}
   }else if(personality==='heroes'){
    if(rand()<TUNING.tension.bangGoodChance){S.rep.heroes++;S.rep.villains++;}
    else S.shards=Math.max(0,S.shards-TUNING.tension.bangDamage);
   }else{S.shards=Math.max(0,S.shards-(S.built.has('private-booth')?0:TUNING.tension.bellCost));S.rep.heroes++;S.rep.villains++;}
  }
  S.exclusiveSide=null;
  if(day===2){if(S.chest>=20)S.shards+=TUNING.events.collectorEarly;if(S.displayed.length||S.built.has('trophy'))S.favours.court+=2;else{S.favours.court++;S.debts.push('court');}}
  if(day===4&&S.shelves.food>=3){S.shelves.food-=3;S.shards+=3*price('food',S.built);S.rep.heroes+=2;}
  if(day===6){
   if(P.event==='heroes'){S.rep.heroes+=2;S.rep.villains-=2;}
   else if(P.event==='villains'){S.rep.villains+=2;S.rep.heroes-=2;}
   else if(S.rep.heroes>=0&&S.rep.villains>=0){S.rep.heroes++;S.rep.villains++;}
   else{S.shards=Math.max(0,S.shards-8);S.rep.heroes--;S.rep.villains--;}
  }
  if(day===8){
   if(P.event==='greedy'){S.shards+=18;S.rep.villains--;}
   else if(S.shards>=TUNING.events.echoIdentifyCost){S.shards-=TUNING.events.echoIdentifyCost;S.prizes++;}
  }
  if(day===10&&S.evidence>0){S.shards=Math.max(0,S.shards-10);S.evidence--;}
  if(day===10){
   if(P.politics==='circle'||P.politics==='tycoon'){S.shards+=TUNING.politics.monopolyFee;S.favours.villains+=2;S.rep.villains+=2;S.rep.heroes-=3;S.debts.push('monopoly');S.exclusiveSide='villains';}
   else if(P.event==='greedy'){S.shards+=TUNING.events.marquisBooking*2;S.rep.villains--;}
   else if(P.event==='kind'&&personality==='generous'){S.rep.heroes+=2;S.rep.villains++;}
   else{S.shards+=TUNING.events.marquisBooking;S.rep.heroes++;S.rep.villains++;}
  }
  const haul=TUNING.hauls[(day-1)%TUNING.hauls.length];
  const prov=TUNING.provenance[(day-1)%TUNING.provenance.length];
  const discount=P.helper==='pip'?2:0;
  const mean=P.appraisal==='mean';
  const wary=S.loyalty[haul.side]<=-2?6:0;
  const cost=Math.max(1,(mean?haul.mean:haul.fair)-discount+wary);
  const refuseChance=mean?(S.loyalty[haul.side]<=-2?0.50:0.20):0;
  if(mean&&rand()<refuseChance){S.loyalty[haul.side]--;S.rep[haul.side]--;}
  else if(S.shards>=cost){
   S.shards-=cost;
   for(const[k,v]of Object.entries(haul.stock))S.shelves[k]+=v;
   if(haul.side==='villains'&&S.built.has('backroom'))S.shelves.curios+=TUNING.backroomBonusCurios;
   S.rep[haul.side]+=mean?-2:1;S.loyalty[haul.side]+=mean?-1:1;
   let loot=P.loot;
   if(loot==='mixed')loot=S.prizes===0?'keep':(day%3===0?'display':'return');
   if(loot==='keep')S.prizes++;
   else if(loot==='return'){S.shards+=prov.returnReward+3;S.rep[haul.side]--;
    const ownerSide=(CUSTOMERS.find(c=>c[0]===prov.owner)||[])[2]||'villains';S.rep[ownerSide]++;S.favours[prov.owner==='king'?'court':ownerSide]+=2;}
   else if(loot==='public'){S.shards+=Math.ceil(prov.returnReward/2)+3;
    const ownerSide=(CUSTOMERS.find(c=>c[0]===prov.owner)||[])[2]||'villains';
    S.rep[ownerSide]+=2;S.rep[ownerSide==='heroes'?'villains':'heroes']--;
    S.favours[prov.owner==='king'?'court':ownerSide]++;S.evidence=Math.max(0,S.evidence-1);}
   else if(loot==='blackmail'){S.evidence++;
    const ownerSide=(CUSTOMERS.find(c=>c[0]===prov.owner)||[])[2]||'villains';
    S.rep[ownerSide]-=2;S.favours.villains++;
    if(rand()>=TUNING.loot.blackmailRefuseChance)S.shards+=Math.round(prov.returnReward*1.5)+6;}
   else if(loot==='display'){S.displayed.push(prov.displaySide);S.favours[prov.displaySide]++;
    if(rand()<0.45)S.shards=Math.max(0,S.shards-8);
    S.rep[prov.displaySide]+=S.built.has('trophy')?2:1;}
   else if(loot==='fence'){S.shards+=prov.fence;S.rep.villains++;S.rep.heroes--;S.evidence++;
    if(rand()<TUNING.loot.fenceRiskChance)S.shards=Math.max(0,S.shards-TUNING.loot.fenceFine);}
   else if(loot==='melt'){S.shards+=prov.melt;S.rep[prov.displaySide]--;}
  }
  if(special&&special.left>0){S.stats.specialsSpoiled+=special.left;special.left=0;}
  ['gear','curios'].forEach(cat=>{if(S.shelves[cat]>(S.built.has('cellar')?12:8))S.shelves[cat]--;});
  if(S.shelves.food>TUNING.foodSpoilAbove+(S.built.has('cellar')?4:0))
   S.shelves.food-=Math.min(TUNING.foodSpoilAmount,S.shelves.food-TUNING.foodSpoilAbove-(S.built.has('cellar')?4:0));
  // Favour spending by political strategy.
  const fcost=b=>S.built.has('private-booth')?Math.max(1,b-1):b;
  if(P.politics==='guild'&&S.favours.heroes>=fcost(2)){S.favours.heroes-=fcost(2);S.protection=true;}
  if((P.politics==='circle'||P.politics==='tycoon')&&S.favours.villains>=fcost(2)){S.favours.villains-=fcost(2);S.supplyDeal=true;}
  if(P.politics==='court'&&S.favours.court>=fcost(2)){S.favours.court-=fcost(2);S.chest+=Math.min(TUNING.politics.courtRelief,Math.max(0,TUNING.tributeTarget-S.chest));S.debts.push('court relief');}
  if(P.politics==='broker'){
    const side=S.favours.heroes>=S.favours.villains?'heroes':'villains';
    if(S.favours[side]>=fcost(2)){S.favours[side]-=fcost(2);S.exclusiveSide=side;}
  }
  // Building: slots exclude, construction ready tomorrow, upkeep nightly.
  if(!S.construction){
   const builtSlots=new Set([...S.built].map(id=>(TUNING.builds[id]||{}).slot));
   for(const id of P.improve){
    if(!S.built.has(id)&&!builtSlots.has((TUNING.builds[id]||{}).slot)
      &&S.shards-TUNING.improvements[id]>=P.reserve){
     S.shards-=TUNING.improvements[id];
     S.construction={id,readyDay:day+1};
     if(id==='stage'||id==='hero-table'){S.rep.heroes+=2;S.rep.villains--;}
     if(id==='backroom'||id==='villain-booth'){S.rep.villains+=2;S.rep.heroes--;}
     if(id==='trophy'||id==='noticeboard'){S.rep.heroes++;S.rep.villains++;}
     break;
    }
   }
  }
  const upkeep=[...S.built].reduce((sum,id)=>sum+((TUNING.builds[id]||{}).upkeep||0),0);
  S.shards=Math.max(0,S.shards-upkeep);
  if(helper){
   S.shards=Math.max(0,S.shards-helper.wage);
   if(rand()<helper.pocketChance&&S.shards>0){
    const taken=Math.min(S.shards,helper.pocketAmount);
    S.shards-=taken;S.helperDebt=taken;
   }
  }
  const need=TUNING.tributeTarget-S.chest;
  if(need>0&&S.shards>P.reserve){const bank=Math.min(need,S.shards-P.reserve);S.shards-=bank;S.chest+=bank;}
  if(day===TUNING.seasonDays){const bank=Math.min(TUNING.tributeTarget-S.chest,S.shards);S.shards-=bank;S.chest+=bank;}
 }
 S.stats.stockEnd=S.shelves.food+S.shelves.gear+S.shelves.curios;
 return{chest:S.chest,shards:S.shards,prizes:S.prizes,rep:S.rep,
  ending:endingFor(S.chest,S.prizes>0,S.rep,{heroes:S.favours.heroes,villains:S.favours.villains,court:S.favours.court,debts:S.debts}),stats:S.stats};
}
const endings=['heroes','villains','neutral','quiet','dance'];
console.log(`The Goblin's Rest loop-rework sim: ${SEASONS} seasons per personality, ${TUNING.seasonDays} days, tribute ${TUNING.tributeTarget} + 1 prize`);
for(const name of Object.keys(PERSONALITIES)){
 const rand=rng(1234+name.length*777);
 const counts=Object.fromEntries(endings.map(e=>[e,0]));
 let chestSum=0,paid=0,prized=0,stock=0,sold=0,spoiled=0,brawls=0,favs=0;
 const chests=[];
 for(let i=0;i<SEASONS;i++){const r=playSeason(name,rand);
  counts[r.ending]++;chestSum+=r.chest+r.shards;chests.push(r.chest+r.shards);
  if(r.chest>=TUNING.tributeTarget)paid++;
  if(r.prizes>0)prized++;
  stock+=r.stats.stockEnd;sold+=r.stats.specialsSold;spoiled+=r.stats.specialsSpoiled;
  brawls+=r.stats.brawls;favs+=r.stats.favourites;}
 chests.sort((a,b)=>a-b);
 const pct=n=>(100*n/SEASONS).toFixed(0)+'%';
 const avg=n=>(n/SEASONS).toFixed(1);
 console.log(`${name.padEnd(9)} wealth median ${chests[SEASONS>>1]} mean ${(chestSum/SEASONS).toFixed(0)} | tribute paid ${pct(paid)} | prize held ${pct(prized)} | endings ${endings.map(e=>`${e} ${pct(counts[e])}`).join(', ')} | avg stock ${avg(stock)}, specials sold ${avg(sold)}/spoiled ${avg(spoiled)}, brawls ${avg(brawls)}, favourites ${avg(favs)}`);
}
