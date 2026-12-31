const {test}=require('node:test');
const assert=require('node:assert/strict');
const {supplierForecast}=require('../rules.js');
const shelves={food:2,gear:1,curios:0};
const revealed=['food','gear','curios','food'];
test('public requests and selected purchase forecast cover all categories without mutating stock or arrivals',()=>{
  const f=supplierForecast({shelves,shards:70,cat:'curios',qty:3,cost:20,knownRequests:revealed,wage:4,upkeep:2});
  assert.deepEqual(f.after,{food:2,gear:1,curios:3});
  assert.deepEqual(f.demand,{food:2,gear:1,curios:1});
  assert.deepEqual(f.shortage,{food:0,gear:0,curios:0});
  assert.equal(f.remaining,50);assert.equal(f.reserve,6);assert.equal(f.free,44);
  assert.deepEqual(shelves,{food:2,gear:1,curios:0});assert.deepEqual(revealed,['food','gear','curios','food']);
});
test('no helper means no forecast of private arrivals; budget still works',()=>{
  const f=supplierForecast({shelves,shards:17,cat:'food',qty:6,cost:16,upkeep:2});
  assert.equal(f.demand,null);assert.equal(f.shortage,null);
  assert.equal(f.remaining,1);assert.equal(f.free,0);assert.equal(f.reserveGap,1);
});
test('compare keeping stock and purchasing, with shortage and fixed costs',()=>{
  const a=supplierForecast({shelves,shards:6,knownRequests:['curios','gear','gear'],wage:4,upkeep:1});
  assert.deepEqual(a.shortage,{food:0,gear:1,curios:1});assert.equal(a.free,1);
  const b=supplierForecast({shelves,shards:6,cat:'gear',qty:4,cost:6,knownRequests:['curios','gear','gear'],wage:4,upkeep:1});
  assert.deepEqual(b.shortage,{food:0,gear:0,curios:1});assert.equal(b.reserveGap,5);
});
test('unaffordable purchase does not show hypothetical inventory or negative cash',()=>{
  const f=supplierForecast({shelves,shards:3,cat:'curios',qty:3,cost:20,knownRequests:['curios']});
  assert.equal(f.affordable,false);assert.equal(f.remaining,null);assert.equal(f.free,null);
  assert.deepEqual(f.after,shelves);assert.equal(f.shortage.curios,1);
});
