'use strict';
/* A small read-only album of actual completed seasons, independent of the
   playable checkpoint. No historic result is inferred from an older save. */
(function(root){
  const LIMIT=8, ENDINGS=['heroes','villains','neutral','quiet','dance'];
  const validId=id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id);
  const count=n=>Number.isSafeInteger(n)&&n>=0;
  const short=s=>typeof s==='string'&&s.length<=120;
  const keyFor=saveKey=>saveKey?saveKey+':records':'';
  function newId(){
    // Keep identity independent of Math.random, which drives game outcomes.
    return Array.from(root.crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
  }
  function validRecord(r){
    return r&&validId(r.id)&&count(r.number)&&r.number>0&&ENDINGS.includes(r.ending)&&
      count(r.tribute)&&count(r.target)&&r.target>0&&count(r.earned)&&
      (r.prize===null||short(r.prize))&&Array.isArray(r.friends)&&r.friends.length<=20&&r.friends.every(short);
  }
  function clean(raw){
    if(!Array.isArray(raw))return [];
    const set=new Set();
    return raw.filter(validRecord).sort((a,b)=>b.number-a.number)
      .filter(r=>{if(set.has(r.id))return false;set.add(r.id);return true;}).slice(0,LIMIT);
  }
  function read(storage,saveKey){
    if(!keyFor(saveKey))return [];
    try{return clean(JSON.parse(storage.getItem(keyFor(saveKey))||'[]'));}
    catch(e){return [];}
  }
  function append(history,state,days,target,friends){
    const old=clean(history);
    if(!state||state.feastDone!==true||state.day!==days||state.tallyDoneDay!==days||
      !validId(state.seasonId)||old.some(r=>r.id===state.seasonId))return old;
    const row={id:state.seasonId,number:(old[0]?.number||0)+1,ending:state.ending,
      tribute:state.chest,target,earned:state.totals?.earned,prize:state.prizeGiven,
      friends:Array.isArray(friends)?[...friends]:friends};
    return validRecord(row)?[row,...old].slice(0,LIMIT):old;
  }
  const api={LIMIT,validId,newId,keyFor,read,append};
  if(typeof module!=='undefined')module.exports=api;
  else root.GRRecords=api;
})(typeof window==='undefined'?globalThis:window);
