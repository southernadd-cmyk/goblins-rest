'use strict';
/* WebGL lighting and post-processing prototype for The Goblin's Rest.
   The 2D room canvas stays the source of truth. This pass renders it through
   a shader: bloom, warm flickering light pools with box-occluder shadows,
   window spill, night-purple grade, vignette and grain. UI outside the room
   canvas is never touched. If WebGL fails, the original canvas shows. */
(function(){
  var room = document.getElementById('room');
  var wrap = document.getElementById('roomwrap');
  if(!room || !wrap) return;
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function updateReduced(){reduced=(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches)||document.documentElement.dataset.motion==='reduced';stats.reduced=reduced;}
  var glCanvas = document.createElement('canvas');
  glCanvas.id = 'room-gl';
  glCanvas.setAttribute('aria-hidden','true');
  glCanvas.style.cssText = 'width:100%;height:auto;display:none;border-radius:8px;';
  room.after(glCanvas);
  var gl = null;
  try{ gl = glCanvas.getContext('webgl', {antialias:false, alpha:false}) ||
            glCanvas.getContext('experimental-webgl'); }catch(e){ gl = null; }
  var stats = {frames:0, fps:0, frameMs:0, active:false, reduced:reduced};
  window.__GR_LIGHT_STATS = stats;
  if(!gl){ return; }

  var VS = 'attribute vec2 p; varying vec2 v; void main(){ v=p*0.5+0.5; gl_Position=vec4(p,0.,1.); }';
  var FS = [
    'precision mediump float;',
    'varying vec2 v;',
    'uniform sampler2D tex;',
    'uniform float time;',
    'uniform float flickerAmt;',
    'uniform float tension;',
    'uniform vec2 res;',
    /* lights: xy position (0..1, y down), z radius, w warmth (1 warm, 0 cool) */
    'uniform vec4 lights[9];',
    'uniform float lightI[9];',
    /* occluders: xy min, zw max (0..1, y down) */
    'uniform vec4 occ[14];',
    'uniform int occCount;',
    'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }',
    'bool segBox(vec2 a, vec2 b, vec4 box){',
    '  vec2 d = b - a;',
    '  vec2 inv = 1.0 / (d + vec2(1e-6));',
    '  vec2 t0 = (box.xy - a) * inv;',
    '  vec2 t1 = (box.zw - a) * inv;',
    '  vec2 tmin = min(t0,t1); vec2 tmax = max(t0,t1);',
    '  float enter = max(tmin.x, tmin.y);',
    '  float exit = min(tmax.x, tmax.y);',
    '  return exit > max(enter, 0.02) && enter < 0.98 && exit > 0.02;',
    '}',
    'void main(){',
    '  vec2 uv = vec2(v.x, 1.0 - v.y);',
    '  vec3 col = texture2D(tex, uv).rgb;',
    '  /* bloom: bright-pass multi-tap blur */',
    '  vec3 bloom = vec3(0.0);',
    '  vec2 px = 1.0 / res;',
    '  for(int i=-2;i<=2;i++){',
    '    for(int j=-2;j<=2;j++){',
    '      vec3 s = texture2D(tex, uv + vec2(float(i),float(j))*px*3.0).rgb;',
    '      float lum = dot(s, vec3(0.299,0.587,0.114));',
    '      bloom += s * smoothstep(0.70, 0.97, lum);',
    '    }',
    '  }',
    '  bloom /= 25.0;',
    '  col += bloom * 0.24;',
    '  /* dynamic lights with occlusion shadows */',
    '  vec2 aspect = vec2(res.x/res.y, 1.0);',
    '  vec3 lightCol = vec3(0.0);',
    '  for(int li=0; li<9; li++){',
    '    vec4 L = lights[li];',
    '    if(L.z <= 0.001) continue;',
    '    float fl = 1.0 + flickerAmt * 0.14 * sin(time*11.0 + float(li)*17.3)',
    '                    + flickerAmt * 0.08 * sin(time*23.7 + float(li)*5.1);',
    '    vec2 d = (uv - L.xy) * aspect;',
    '    float dist = length(d);',
    '    float fall = smoothstep(L.z, 0.0, dist);',
    '    fall *= fall;',
    '    float shadow = 1.0;',
    '    for(int oi=0; oi<14; oi++){',
    '      if(oi >= occCount) break;',
    '      vec4 box = occ[oi];',
    '      if(uv.x > box.x && uv.x < box.z && uv.y > box.y && uv.y < box.w) continue;',
    '      if(segBox(L.xy, uv, box)) shadow *= 0.35;',
    '    }',
    '    vec3 tint = mix(vec3(0.45,0.55,0.95), vec3(1.0,0.72,0.38), L.w);',
    '    lightCol += tint * fall * shadow * fl * lightI[li];',
    '  }',
    '  col *= 0.88 + lightCol * 0.42;',
    '  col += lightCol * 0.06;',
    '  /* night-purple grade: lift shadows toward plum, warm highlights */',
    '  float lum2 = dot(col, vec3(0.299,0.587,0.114));',
    '  col = mix(col, col * vec3(1.04,0.94,1.10), 0.45);',
    '  col = mix(col, col * vec3(1.14,0.86,0.92), tension * 0.28);',
    '  col += vec3(0.05,0.02,0.09) * (1.0 - lum2);',
    '  col = pow(col, vec3(0.96));',
    '  /* vignette */',
    '  float vig = smoothstep(1.25, 0.45, length((uv-0.5)*vec2(1.15,1.35)));',
    '  col *= mix(0.78, 1.0, vig);',
    '  /* grain */',
    '  float g = hash(uv*res + fract(time)*7.0) - 0.5;',
    '  col += g * 0.018;',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  function shader(type, src){
    var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if(!gl.getShaderParameter(s, gl.COMPILE_STATUS)){ return null; }
    return s;
  }
  var prog = gl.createProgram();
  var vs = shader(gl.VERTEX_SHADER, VS), fs = shader(gl.FRAGMENT_SHADER, FS);
  if(!vs || !fs){ return; }
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if(!gl.getProgramParameter(prog, gl.LINK_STATUS)){ return; }
  gl.useProgram(prog);
  var buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
  var locP = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(locP);
  gl.vertexAttribPointer(locP, 2, gl.FLOAT, false, 0, 0);
  var tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  var U = {};
  ['tex','time','flickerAmt','res','occCount','tension'].forEach(function(n){ U[n]=gl.getUniformLocation(prog,n); });
  U.lights = gl.getUniformLocation(prog, 'lights');
  U.lightI = gl.getUniformLocation(prog, 'lightI');
  U.occ = gl.getUniformLocation(prog, 'occ');

  /* Render at capped resolution for modest hardware. */
  var RW = 960, RH = 600;
  glCanvas.width = RW; glCanvas.height = RH;
  gl.viewport(0,0,RW,RH);

  var dirty = true, running = false, lastT = 0, acc = 0, accN = 0, startT = performance.now();
  var lightsArr = new Float32Array(9*4), lightIArr = new Float32Array(9), occArr = new Float32Array(14*4);

  function sceneData(){
    var S = (window.__GR && window.__GR.S) || {patrons:[], improvements:[]};
    var has = function(id){ return (S.improvements||[]).indexOf(id) >= 0; };
    var W = 960, H = 600;
    var L = [];
    [200,480,760].forEach(function(x){ L.push([x/W, 84/H, 0.42, 1, 0.85]); });       /* lanterns */
    var tableX=[150,445,688,292], tableY=[512,500,512,558];
    var n = has('tables') ? 4 : 3;
    for(var i=0;i<n;i++) L.push([tableX[i]/W, (tableY[i]-26)/H, 0.20, 1, 0.7]);    /* candles */
    L.push([141/W, 195/H, 0.34, 0, 0.55]);                                          /* window moonlight */
    L.push([(W-86)/W, 300/H, 0.26, has('backroom')?0.4:1, has('backroom')?0.8:0.35]); /* door spill */
    if(has('sign')) L.push([0.5, 40/H, 0.36, 1, 0.6]);                              /* lit sign */
    if(has('kitchen')) L.push([716/W, 318/H, 0.20, 1, 0.6]);           /* kitchen pot */
    if(has('private-booth')) L.push([712/W, 400/H, 0.24, 1, 0.5]);                  /* private booth */
    if(has('villain-booth')) L.push([868/W, 440/H, 0.26, 0.25, 0.55]);          /* villain booth */
    if(has('hero-table')) L.push([140/W, 392/H, 0.26, 0.75, 0.5]);                  /* hero table */
    if(has('noticeboard')) L.push([715/W, 138/H, 0.20, 1, 0.45]);                   /* noticeboard */
    lightsArr.fill(0); lightIArr.fill(0);
    L.slice(0,9).forEach(function(l,i){
      lightsArr[i*4]=l[0]; lightsArr[i*4+1]=l[1]; lightsArr[i*4+2]=l[2]; lightsArr[i*4+3]=l[3];
      lightIArr[i]=l[4];
    });
    var O = [];
    O.push([280/W,82/H,628/W,278/H]);          /* shelves */
    O.push([288/W,360/H,660/W,434/H]);         /* bar */
    for(var j=0;j<n;j++) O.push([(tableX[j]-86)/W,(tableY[j]-16)/H,(tableX[j]+86)/W,(tableY[j]+46)/H]);
    var spots=[[130,400],[465,388],[668,400],[292,452],[368,252]];
    (S.patrons||[]).slice(0,5).forEach(function(id,k){
      O.push([(spots[k][0]-42)/W, spots[k][1]/H, (spots[k][0]+42)/W, (spots[k][1]+140)/H]);
    });
    if(has('stage')) O.push([20/W,300/H,260/W,458/H]);
    occArr.fill(0);
    O.slice(0,14).forEach(function(o,i){ occArr.set(o, i*4); });
    return Math.min(O.length,14);
  }

  function enabled(){
    return !window.__GR || !window.__GR.settings || window.__GR.settings.lighting !== false;
  }
  function applyVisibility(){
    updateReduced();
    var on = enabled();
    glCanvas.style.display = on ? 'block' : 'none';
    room.style.display = on ? 'none' : 'block';
    stats.active = on;
    if(on){ dirty = true; start(); }
  }
  function render(now){
    if(dirty){
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, room);
      dirty = false;
    }
    var occCount = sceneData();
    gl.uniform1i(U.tex, 0);
    gl.uniform1f(U.time, reduced ? 0 : (now-startT)/1000);
    gl.uniform1f(U.flickerAmt, reduced ? 0 : 1);
    var tension = (window.__GR && window.__GR.S && window.__GR.S.tension) || 0;
    gl.uniform1f(U.tension, Math.min(1, tension/3));
    gl.uniform2f(U.res, RW, RH);
    gl.uniform4fv(U.lights, lightsArr);
    gl.uniform1fv(U.lightI, lightIArr);
    gl.uniform4fv(U.occ, occArr);
    gl.uniform1i(U.occCount, occCount);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    stats.frames++;
  }
  function loop(now){
    updateReduced();
    if(!enabled()){ running=false; return; }
    /* cap at about 30fps: flicker does not need more, scanning keeps priority */
    if(now - lastT >= 33){
      var dt = lastT ? now-lastT : 33; lastT = now;
      var t0 = performance.now();
      render(now);
      stats.frameMs = Math.round((performance.now()-t0)*10)/10;
      acc += dt; accN++;
      if(accN >= 20){ stats.fps = Math.round(1000/(acc/accN)); acc=0; accN=0; }
      if(reduced){ running=false; return; } /* one static frame per scene */
    }
    requestAnimationFrame(loop);
  }
  function start(){ if(!running){ running=true; lastT=0; requestAnimationFrame(loop); } }

  window.GRLighting = {
    sceneChanged: function(){ dirty = true; if(enabled()) start(); },
    refresh: applyVisibility,
    stats: stats
  };
  applyVisibility();
})();
