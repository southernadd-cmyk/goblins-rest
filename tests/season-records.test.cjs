const test=require('node:test');
const assert=require('node:assert/strict');
const {append,read,keyFor,LIMIT,newId,validId}=require('../season-records.js');
const finished=(n,patch={})=>({seasonId:n.toString(16).padStart(32,'0'),feastDone:true,day:12,tallyDoneDay:12,
  ending:'neutral',chest:300,totals:{earned:490},prizeGiven:'the moonlit signet',...patch});
test('real completed state produces an independent snapshot and is idempotent',()=>{
  const s=finished(1),friends=['Rivet','Midge'];
  const rows=append([],s,12,300,friends);
  assert.deepEqual(rows,[{id:s.seasonId,number:1,ending:'neutral',tribute:300,target:300,earned:490,
    prize:'the moonlit signet',friends:['Rivet','Midge']}]);
  friends.push('Pip');s.chest=0;
  assert.equal(rows[0].tribute,300);assert.equal(rows[0].friends.length,2);
  assert.deepEqual(append(rows,s,12,300,friends),rows);
});
test('abandonment, pre-feast and invalid data never create a record',()=>{
  for(const patch of [{feastDone:false},{day:11},{tallyDoneDay:11},{seasonId:null},{ending:'unknown'},{totals:{}},{chest:-1}]){
    assert.deepEqual(append([],finished(1,patch),12,300,[]),[]);
  }
});
test('a bounded album only retains eight latest seasons and preserves sequence',()=>{
  let history=[];
  for(let i=1;i<=12;i++)history=append(history,finished(i),12,300,[]);
  assert.equal(history.length,LIMIT);assert.deepEqual(history.map(r=>r.number),[12,11,10,9,8,7,6,5]);
  assert.deepEqual(append(history,finished(8),12,300,[]),history);
});
test('read uses the same profile namespace, never a fallback',()=>{
  const a='switch-hub-save-v1:'+'a'.repeat(32)+':the-goblins-rest:season',b=a.replace('a'.repeat(32),'b'.repeat(32));
  const rows=append([],finished(1),12,300,[]);
  const values=new Map([[keyFor(a),JSON.stringify(rows)],[keyFor(b),'invalid'],[keyFor('goblins-rest-save'),'{}']]);
  let accessed=0;
  const storage={getItem:k=>{accessed++;return values.get(k);}};
  assert.deepEqual(read(storage,a),rows);assert.deepEqual(read(storage,b),[]);
  assert.deepEqual(read(storage,'goblins-rest-save'),[]);
  assert.deepEqual(read(storage,''),[]);assert.equal(accessed,3);
  assert.deepEqual(read({getItem:()=>{throw Error()}},a),[]);
  assert.ok(validId(newId()));
  assert.notEqual(newId(),newId());
});
