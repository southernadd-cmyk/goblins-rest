'use strict';
/* Only the documented same-origin Switch Hub parent may supply profile identity.
   An invalid profile context never touches a standalone save. */
(function(){
  let parentIsHub=false;
  try{
    parentIsHub=window.parent!==window && window.parent.location.origin===location.origin &&
      /^\/switch\/(?:index\.html)?$/.test(window.parent.location.pathname);
  }catch(e){}
  const params=new URLSearchParams(location.search);
  const ids=params.getAll('hubProfile');
  const keyboard=params.getAll('hubKeyboard');
  const nativeKeyboard=parentIsHub&&keyboard.length===1&&keyboard[0]==='1';
  const profile=parentIsHub&&ids.length===1&&/^[a-f0-9]{32}$/.test(ids[0])?ids[0]:null;
  const saveKey=profile?'switch-hub-save-v1:'+profile+':the-goblins-rest:season':
    (parentIsHub||ids.length?'': 'goblins-rest-save');
  const send=message=>{ if(parentIsHub) window.parent.postMessage(message,location.origin); };
  const shared=name=>{
    if(!parentIsHub)return null;
    if(name==='narbe-voice-settings'){
      try{const voice=window.parent.NarbeVoiceManager?.getSettings();if(voice)return voice;}catch(e){}
    }
    try{return JSON.parse(localStorage.getItem(name)||'null');}catch(e){return null;}
  };
  const speech=()=>{
    if(!parentIsHub)return null;
    try{const bridge=window.parent.SwitchHubSpeech;return bridge?.version===1?bridge:null;}catch(e){return null;}
  };
  const request=()=>['narbe-scan-settings','narbe-voice-settings','switch-hub-display-settings'].forEach(type=>send({type:type+'-request'}));
  window.GRHub={active:parentIsHub,nativeKeyboard,profile,saveKey,send,shared,speech,request,
    validEvent:e=>parentIsHub&&e.source===window.parent&&e.origin===location.origin,
    unlock:id=>{if(profile)send({type:'hub-achievement-unlocked',achievementId:id});}};
})();
