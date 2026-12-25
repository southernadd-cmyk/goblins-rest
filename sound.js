'use strict';
/* Procedural WebAudio sound for The Goblin's Rest. No external files.
   Everything is synthesised: tavern ambience (murmur, fire, rain, mug
   clinks), a sparse plucked title motif, wooden UI sounds and event
   stings. Nothing plays before the first user interaction. Ambience and
   music duck while speechSynthesis speaks. No information is carried by
   sound alone; every cue duplicates text or speech already on screen.
   Settings live in window.__GR.settings: sound, music, volume, scanTick. */
(function(){
  var AC = window.AudioContext || window.webkitAudioContext;
  var ctx = null, master = null, ambGain = null, musicGain = null, sfxGain = null;
  var unlocked = false, ducked = false, ambienceOn = false, musicOn = false;
  var timers = [], musicTimer = null, motifStep = 0;
  var log = [];
  window.__GR_SOUND_LOG = log;

  function settings(){
    return (window.__GR && window.__GR.settings) || {sound:true, music:true, volume:0.8, scanTick:false};
  }
  function enabled(){ return settings().sound !== false; }
  function musicEnabled(){ return enabled() && settings().music !== false; }
  function vol(){ var v = settings().volume; return (typeof v === 'number') ? Math.max(0, Math.min(1, v)) : 0.8; }

  function note(name){
    log.push({name:name, at:Date.now(), audible:!!(ctx && unlocked && enabled())});
    if(log.length > 400) log.shift();
  }

  function ensure(){
    if(!AC) return false;
    if(!ctx){
      try{ ctx = new AC(); }catch(e){ return false; }
      master = ctx.createGain(); master.gain.value = vol();
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18; comp.ratio.value = 6;
      master.connect(comp); comp.connect(ctx.destination);
      ambGain = ctx.createGain(); ambGain.gain.value = 0.0; ambGain.connect(master);
      musicGain = ctx.createGain(); musicGain.gain.value = 0.0; musicGain.connect(master);
      sfxGain = ctx.createGain(); sfxGain.gain.value = 0.9; sfxGain.connect(master);
    }
    if(ctx.state === 'suspended') ctx.resume();
    return true;
  }
  function applyLevels(fast){
    if(!ctx) return;
    var t = ctx.currentTime, k = fast ? 0.03 : 0.4;
    master.gain.setTargetAtTime(enabled() ? vol() : 0, t, k);
    ambGain.gain.setTargetAtTime(ambienceOn && enabled() ? (ducked ? 0.012 : 0.05) : 0, t, k);
    musicGain.gain.setTargetAtTime(musicOn && musicEnabled() ? (ducked ? 0.008 : 0.05) : 0, t, k);
  }

  /* ---------- building blocks ---------- */
  var noiseBuf = null;
  function noise(){
    if(noiseBuf) return noiseBuf;
    var len = ctx.sampleRate * 2;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0), last = 0;
    for(var i=0;i<len;i++){
      var w = Math.random()*2-1;
      last = (last + 0.02*w) / 1.02; /* pinkish */
      d[i] = last * 3.2;
    }
    return noiseBuf;
  }
  function noiseSrc(){ var s = ctx.createBufferSource(); s.buffer = noise(); s.loop = true; return s; }
  function env(g, t, peak, a, d){
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak,0.0002), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function tone(freq, dur, opt){
    opt = opt || {};
    var t = ctx.currentTime + (opt.delay || 0);
    var o = ctx.createOscillator(); o.type = opt.type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if(opt.slide) o.frequency.exponentialRampToValueAtTime(Math.max(20,opt.slide), t + dur);
    var g = ctx.createGain(); env(g, t, opt.peak || 0.12, opt.attack || 0.008, dur);
    var dest = sfxGain;
    if(opt.filter){
      var f = ctx.createBiquadFilter(); f.type = opt.filter; f.frequency.value = opt.cutoff || 1200;
      o.connect(g); g.connect(f); f.connect(dest);
    } else { o.connect(g); g.connect(dest); }
    o.start(t); o.stop(t + dur + 0.1);
  }
  /* plucked string: triangle plus a short bright harmonic, fast decay */
  function pluck(freq, dur, peak, delay, dest){
    var t = ctx.currentTime + (delay || 0);
    [[freq,'triangle',1],[freq*2,'sine',0.35],[freq*3,'sine',0.12]].forEach(function(p){
      var o = ctx.createOscillator(); o.type = p[1]; o.frequency.value = p[0];
      var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2600;
      var g = ctx.createGain(); env(g, t, peak * p[2], 0.004, dur);
      o.connect(g); g.connect(f); f.connect(dest || sfxGain);
      o.start(t); o.stop(t + dur + 0.1);
    });
  }
  function burst(dur, opt){
    opt = opt || {};
    var t = ctx.currentTime + (opt.delay || 0);
    var s = noiseSrc();
    var f = ctx.createBiquadFilter(); f.type = opt.type || 'bandpass';
    f.frequency.value = opt.freq || 800; f.Q.value = opt.q || 0.8;
    if(opt.slide) f.frequency.exponentialRampToValueAtTime(opt.slide, t + dur);
    var g = ctx.createGain(); env(g, t, opt.peak || 0.1, opt.attack || 0.005, dur);
    s.connect(f); f.connect(g); g.connect(sfxGain);
    s.start(t); s.stop(t + dur + 0.1);
  }
  function thump(freq, peak, delay){
    tone(freq, 0.16, {type:'sine', slide:freq*0.55, peak:peak, delay:delay||0, attack:0.004});
    burst(0.05, {freq:300, type:'lowpass', peak:peak*0.5, delay:delay||0});
  }
  function coin(delay, bright){
    var base = bright ? 2093 : 1568;
    tone(base, 0.09, {type:'sine', peak:0.055, delay:delay});
    tone(base*1.335, 0.16, {type:'sine', peak:0.05, delay:delay+0.045});
  }
  function bell(delay, peak){
    [1318, 1975, 2637].forEach(function(f,i){
      tone(f, 0.7 - i*0.15, {type:'sine', peak:(peak||0.07)/(i+1), delay:delay});
    });
  }

  /* ---------- ambience layers ---------- */
  var ambNodes = [];
  function startAmbience(){
    if(!ctx || ambNodes.length) return;
    /* murmur: band-passed pink noise with slow swell */
    var m = noiseSrc(), mf = ctx.createBiquadFilter(), mg = ctx.createGain();
    mf.type = 'bandpass'; mf.frequency.value = 480; mf.Q.value = 0.45; mg.gain.value = 0.5;
    var lfo = ctx.createOscillator(), lfoG = ctx.createGain();
    lfo.frequency.value = 0.07; lfoG.gain.value = 0.16;
    lfo.connect(lfoG); lfoG.connect(mg.gain);
    m.connect(mf); mf.connect(mg); mg.connect(ambGain); m.start(); lfo.start();
    /* rain / night street outside the window: high soft hiss */
    var r = noiseSrc(), rf = ctx.createBiquadFilter(), rg = ctx.createGain();
    rf.type = 'highpass'; rf.frequency.value = 2600; rg.gain.value = 0.05;
    r.connect(rf); rf.connect(rg); rg.connect(ambGain); r.start();
    /* fire: low rumble */
    var fi = noiseSrc(), ff = ctx.createBiquadFilter(), fg = ctx.createGain();
    ff.type = 'lowpass'; ff.frequency.value = 320; fg.gain.value = 0.34;
    fi.connect(ff); ff.connect(fg); fg.connect(ambGain); fi.start();
    ambNodes = [m, r, fi, lfo];
    scheduleCrackle(); scheduleClink();
  }
  function later(fn, ms){ var id = setTimeout(fn, ms); timers.push(id); return id; }
  function scheduleCrackle(){
    later(function(){
      if(ambienceOn && enabled() && ctx && !ducked)
        burst(0.03 + Math.random()*0.05, {freq:900 + Math.random()*1600, q:2.5, peak:0.028});
      scheduleCrackle();
    }, 180 + Math.random()*900);
  }
  function scheduleClink(){
    later(function(){
      if(ambienceOn && enabled() && ctx && !ducked){
        var f = 1900 + Math.random()*900;
        tone(f, 0.12, {type:'sine', peak:0.016});
        if(Math.random() < 0.4) tone(f*1.26, 0.1, {type:'sine', peak:0.012, delay:0.09});
      }
      scheduleClink();
    }, 3500 + Math.random()*7000);
  }

  /* ---------- title motif: sparse lute-like plucks in D dorian ---------- */
  var MOTIF = [293.7, 0, 440, 349.2, 0, 293.7, 0, 392,
               440, 0, 587.3, 523.3, 440, 0, 349.2, 0,
               293.7, 0, 440, 349.2, 0, 329.6, 293.7, 0,
               220, 0, 293.7, 0, 0, 0, 0, 0];
  function musicTick(){
    if(!musicOn) return;
    if(ctx && musicEnabled()){
      var f = MOTIF[motifStep % MOTIF.length];
      if(f) pluck(f, 1.4, 0.16, 0, musicGain);
      if(motifStep % 8 === 0) pluck(146.8, 2.2, 0.10, 0, musicGain); /* low D drone note */
    }
    motifStep++;
    musicTimer = setTimeout(musicTick, 620);
  }

  /* ---------- event sounds ---------- */
  var SOUNDS = {
    select: function(){ thump(190, 0.14); burst(0.04,{freq:1400,peak:0.03}); },
    back: function(){ thump(140, 0.10); tone(392,0.1,{type:'triangle',peak:0.04,delay:0.02}); },
    tick: function(){ burst(0.025,{freq:2100,q:4,peak:0.018}); },
    door: function(){ burst(0.5,{freq:520,slide:180,q:3,peak:0.05,attack:0.08});
                      thump(95,0.10,0.42); },
    sale: function(n){
      var coins = Math.max(1, Math.min(6, Math.round((n||6)/5)));
      for(var i=0;i<coins;i++) coin(i*0.07, i===coins-1);
      burst(0.08,{freq:900,type:'lowpass',peak:0.05}); /* till drawer */
      tone(1175,0.12,{type:'sine',peak:0.03,delay:coins*0.07});
    },
    spend: function(){ coin(0); coin(0.09); thump(150,0.08,0.16); },
    sizzle: function(){ burst(0.55,{freq:5200,type:'highpass',peak:0.045,attack:0.03});
                        burst(0.3,{freq:3400,peak:0.03,delay:0.12}); },
    favourite: function(){ [587.3,739.99,880].forEach(function(f,i){ pluck(f,1.1,0.14,i*0.11); }); },
    favour: function(){ pluck(440,0.9,0.11,0); pluck(659.3,1.1,0.11,0.13); },
    buildStart: function(){ [0,0.22,0.44].forEach(function(d){ thump(120,0.16,d);
                        burst(0.05,{freq:1800,q:2,peak:0.05,delay:d}); }); },
    buildDone: function(){ [293.7,440,587.3].forEach(function(f,i){ pluck(f,1.3,0.13,i*0.12); });
                        thump(90,0.12,0.36); },
    brawl: function(){ burst(0.4,{freq:420,slide:120,peak:0.20,attack:0.01});
                       thump(75,0.24); thump(88,0.18,0.13);
                       tone(1568,0.3,{type:'sine',peak:0.05,delay:0.05});
                       burst(0.25,{freq:2600,q:3,peak:0.06,delay:0.08}); },
    bell: function(){ bell(0,0.09); bell(0.35,0.07); },
    bang: function(){ thump(70,0.28); thump(70,0.24,0.18); thump(64,0.28,0.38); },
    rounds: function(){ [0,0.12,0.24].forEach(function(d){ tone(2000+Math.random()*500,0.14,{type:'sine',peak:0.045,delay:d}); });
                        coin(0.3); coin(0.4,true); },
    dilemma: function(){ tone(110,1.1,{type:'triangle',peak:0.10,attack:0.05});
                         tone(116.5,1.1,{type:'triangle',peak:0.07,attack:0.05,delay:0.02});
                         pluck(220,1.2,0.08,0.25); },
    returnWarm: function(){ [349.2,440,523.3].forEach(function(f,i){ pluck(f,1.2,0.12,i*0.13); }); },
    blackmail: function(){ coin(0); coin(0.08); coin(0.16); tone(98,0.7,{type:'triangle',peak:0.09,delay:0.05}); },
    fence: function(){ coin(0); coin(0.1,true); burst(0.2,{freq:700,type:'lowpass',peak:0.05,delay:0.05}); },
    display: function(){ pluck(659.3,1.0,0.11,0); tone(1318,0.5,{type:'sine',peak:0.04,delay:0.1}); },
    melt: function(){ burst(0.7,{freq:3000,slide:600,peak:0.05,attack:0.05}); thump(110,0.08,0.5); },
    chest: function(){ thump(62,0.26); coin(0.1); coin(0.2); coin(0.3,true);
                       burst(0.09,{freq:2400,q:5,peak:0.07,delay:0.48}); /* lock click */
                       thump(80,0.16,0.52); },
    knock: function(){ thump(105,0.22); thump(105,0.22,0.28); thump(98,0.26,0.56); },
    ledger: function(){ burst(0.16,{freq:3200,type:'highpass',peak:0.03,attack:0.02});
                        pluck(392,0.7,0.07,0.1); },
    morning: function(){ [440,587.3].forEach(function(f,i){ pluck(f,1.0,0.09,i*0.14); });
                         burst(0.3,{freq:1800,type:'highpass',peak:0.015}); },
    night: function(){ pluck(293.7,1.4,0.09,0); pluck(220,1.8,0.08,0.3); },
    endingHeroes: function(){ [293.7,369.99,440,587.3,739.99].forEach(function(f,i){ pluck(f,1.8,0.14,i*0.16); }); },
    endingVillains: function(){ [220,261.6,311.1,440].forEach(function(f,i){ pluck(f,1.8,0.13,i*0.2); });
                                tone(55,2.2,{type:'sine',peak:0.10}); },
    endingNeutral: function(){ [293.7,440,523.3,587.3].forEach(function(f,i){ pluck(f,1.8,0.13,i*0.17); }); },
    endingQuiet: function(){ pluck(293.7,2.4,0.10,0); pluck(349.2,2.4,0.08,0.5); },
    endingDance: function(){ [0,0.18,0.36,0.54,0.72,0.9].forEach(function(d,i){
                                thump(i%2?82:65,0.18,d); });
                              [587.3,440,587.3,739.99].forEach(function(f,i){ pluck(f,0.9,0.12,i*0.18); }); }
  };

  window.GRSound = {
    log: log,
    unlock: function(){
      if(unlocked){ if(ctx && ctx.state==='suspended') ctx.resume(); return; }
      unlocked = true;
      if(ensure()){ startAmbience(); applyLevels(true); }
      note('unlock');
    },
    isUnlocked: function(){ return unlocked; },
    play: function(name, arg){
      note(name);
      if(!unlocked || !enabled() || !ensure()) return;
      if(SOUNDS[name]){ try{ SOUNDS[name](arg); }catch(e){} }
    },
    tick: function(){
      if(!settings().scanTick || !unlocked) return;
      note('tick');
      if(!enabled() || !ensure()) return;
      SOUNDS.tick();
    },
    ambience: function(on){
      ambienceOn = !!on;
      if(on && unlocked && ensure()) startAmbience();
      applyLevels(false);
    },
    music: function(on){
      var was = musicOn;
      musicOn = !!on;
      if(musicOn && !was){ motifStep = 0; if(unlocked && ensure()) musicTick(); }
      if(!musicOn && musicTimer){ clearTimeout(musicTimer); musicTimer = null; }
      applyLevels(false);
    },
    duck: function(on){ ducked = !!on; applyLevels(true); },
    refresh: function(){
      if(unlocked && ensure()){ startAmbience(); applyLevels(true);
        if(musicOn && musicEnabled() && !musicTimer) musicTick(); }
    },
    state: function(){
      return {unlocked:unlocked, ctx:!!ctx, ctxState:ctx?ctx.state:null,
              ambience:ambienceOn, music:musicOn, ducked:ducked,
              sound:enabled(), musicSetting:musicEnabled(), volume:vol()};
    }
  };
})();
