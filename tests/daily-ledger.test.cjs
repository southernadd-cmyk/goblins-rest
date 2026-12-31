const test=require('node:test');
const assert=require('node:assert/strict');
const {dayLedger,ledgerComparisonText}=require('../rules.js');
const ledger=(takings=40,costs=20,wages=4,upkeep=1,tribute=0)=>({takings,costs,wages,upkeep,tribute});
test('first or legacy tally records a copy without invented comparison',()=>{
  const l=ledger();
  const r=dayLedger(undefined,4,l);
  assert.deepEqual(r.history,[{day:4,takings:40,costs:20,wages:4,upkeep:1}]);
  assert.equal(r.comparison,null);
  assert.equal(ledgerComparisonText(r.comparison),'');
  l.costs=0;
  assert.equal(r.history[0].costs,20);
});
test('higher net names the largest contribution in its direction',()=>{
  const first=dayLedger([],1,ledger(40,20,4,1,10));
  const r=dayLedger(first.history,2,ledger(52,25,4,1,100));
  assert.equal(r.comparison.delta,7);
  assert.deepEqual(r.comparison.main,{key:'takings',difference:12,effect:12});
  assert.equal(ledgerComparisonText(r.comparison),'Up 7 from yesterday. Takings 12 higher.');
});
test('lower net names actual higher costs, ignoring tribute',()=>{
  const first=dayLedger([],1,ledger(40,20,4,1,100));
  const r=dayLedger(first.history,2,ledger(42,30,4,2,0));
  assert.equal(r.comparison.delta,-9);
  assert.equal(ledgerComparisonText(r.comparison),'Down 9 from yesterday. Costs 10 higher.');
});
test('flat net distinguishes offsetting changes from no change',()=>{
  const prev=dayLedger([],1,ledger());
  const offset=dayLedger(prev.history,2,ledger(50,30));
  const same=dayLedger(prev.history,2,ledger(40,20,4,1,50));
  assert.equal(ledgerComparisonText(offset.comparison),'Same as yesterday; ledger changes offset.');
  assert.equal(ledgerComparisonText(same.comparison),'Same as yesterday; no ledger changes.');
});
test('reload is idempotent and keeps two consecutive tallies only',()=>{
  const first=dayLedger([],1,ledger());
  const second=dayLedger(first.history,2,ledger(47));
  const reload=dayLedger(second.history,2,ledger(47));
  assert.deepEqual(second,reload);
  const third=dayLedger(reload.history,3,ledger(34));
  assert.deepEqual(third.history.map(r=>r.day),[2,3]);
  assert.equal(third.comparison.delta,-13);
  assert.deepEqual(first.history.map(r=>r.day),[1]);
});
test('invalid or nonconsecutive history never supplies a false yesterday',()=>{
  const first=dayLedger([],1,ledger());
  assert.equal(dayLedger(first.history,3,ledger()).comparison,null);
  assert.equal(dayLedger([{day:2,takings:100}],3,ledger()).comparison,null);
  assert.equal(dayLedger(first.history,2,ledger(-1)).comparison,null);
  assert.equal(dayLedger(first.history,1,ledger()).comparison,null);
});
