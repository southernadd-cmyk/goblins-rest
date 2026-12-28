'use strict';
/* The tavern, seen from behind the bar. Drawn as pixel art on the same grid as
   the patrons, at whatever size the page gives it: one scene pixel is a whole
   number of screen pixels. The room is painted once per change and cached; only
   patrons, flames and light move. `show` is what the highlighted choice would
   do, so the room can answer the scan before anything is chosen. */
window.GRTavern=(function(){
  const BASE=256, COUNTER=25, FLOOR=80;
  // Column of each patron's body in their own artwork (weapons reach left).
  const BODY={rivet:37,midge:38,tozz:38,nix:38,pip:37,gristle:19,marquis:22,echo:22,king:38};
  const COARSE=['gristle','marquis','echo'];
  const HEROES=['rivet','midge','tozz','nix'];
  const GOLD='#ffd23f', INK='#1c0b28';
  const sprites={};
  let cache={key:'',cv:null}, veil={key:'',cv:null};

  function sheet(w,h){const c=document.createElement('canvas');c.width=Math.max(1,w);c.height=Math.max(1,h);return c;}

  /* Reduce the artwork to its native pixels and lift out the floating rune. */
  function load(id,im){
    const step=COARSE.includes(id)?8:20/3;
    const w=Math.round(im.naturalWidth/step),h=Math.round(im.naturalHeight/step);
    const big=sheet(im.naturalWidth,im.naturalHeight),bx=big.getContext('2d',{willReadFrequently:true});
    bx.drawImage(im,0,0);
    const src=bx.getImageData(0,0,big.width,big.height).data;
    const cv=sheet(w,h),cx=cv.getContext('2d'),out=cx.createImageData(w,h),d=out.data;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const sx=Math.min(big.width-1,Math.floor((x+.5)*step)),sy=Math.min(big.height-1,Math.floor((y+.5)*step));
      const a=(sy*big.width+sx)*4,b=(y*w+x)*4;
      if(src[a+3]>127){d[b]=src[a];d[b+1]=src[a+1];d[b+2]=src[a+2];d[b+3]=255;}
    }
    const seen=new Uint8Array(w*h),parts=[];
    for(let i=0;i<w*h;i++){
      if(seen[i]||!d[i*4+3])continue;
      const stack=[i],part=[];seen[i]=1;
      while(stack.length){
        const p=stack.pop(),px=p%w,py=(p/w)|0;part.push(p);
        for(let oy=-1;oy<2;oy++)for(let ox=-1;ox<2;ox++){
          const nx=px+ox,ny=py+oy,n=ny*w+nx;
          if(nx>=0&&ny>=0&&nx<w&&ny<h&&!seen[n]&&d[n*4+3]){seen[n]=1;stack.push(n);}
        }
      }
      parts.push(part);
    }
    const main=parts.reduce((a,b)=>b.length>a.length?b:a,[]);
    for(const part of parts){
      if(part===main)continue;
      const xs=part.map(p=>p%w),ys=part.map(p=>(p/w)|0);
      const pw=Math.max(...xs)-Math.min(...xs)+1,ph=Math.max(...ys)-Math.min(...ys)+1;
      const grey=part.every(p=>Math.max(d[p*4],d[p*4+1],d[p*4+2])-Math.min(d[p*4],d[p*4+1],d[p*4+2])<48);
      if(grey&&pw<=9&&ph<=13&&Math.max(...ys)<h*.7)part.forEach(p=>{d[p*4+3]=0;});
    }
    cx.putImageData(out,0,0);
    sprites[id]={cv,w,h,body:BODY[id]||w>>1};
    cache.key='';
  }

  function brush(c){
    const P=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));};
    const box=(x,y,w,h,fill,edge)=>{P(x,y,w,h,edge);P(x+1,y+1,w-2,h-2,fill);};
    const disc=(x,y,rx,ry,col)=>{for(let j=-ry;j<=ry;j++){const s=Math.round(rx*Math.sqrt(Math.max(0,1-(j*j)/((ry+.4)*(ry+.4)))));P(x-s,y+j,s*2+1,1,col);}};
    const art=(x,y,rows,pal)=>rows.forEach((r,j)=>{for(let i=0;i<r.length;i++)if(pal[r[i]])P(x+i,y+j,1,1,pal[r[i]]);});
    return {P,box,disc,art};
  }

  const WARES={
    food:[
      {rows:['..aaaa..','.abbbba.','abababba','aaaaaaaa','.cccccc.'],pal:{a:'#d98e3a',b:'#f0b45c',c:'#8f5520'}},
      {rows:['.....aa','...aaaa','.aabaaa','aaaaaba','cccccccc'],pal:{a:'#f2c14e',b:'#c9922a',c:'#c9922a'}},
      {rows:['.gg.','.gg.','gggg','gwwg','gwwg','gggg'],pal:{g:'#5f8f46',w:'#e8d9ae'}},
      {rows:['...s..','.rrrr.','rrwrrr','rrrrrr','.rrrr.'],pal:{r:'#c94f4f',w:'#ff9d9d',s:'#7ab86a'}}],
    gear:[
      {rows:['...w...','...w...','...w...','...w...','...w...','.yyyyy.','...b...','...y...'],pal:{w:'#d7e2f2',y:'#c9a86a',b:'#7a4a24'}},
      {rows:['ppppppp','pwpppwp','ppyyypp','ppyyypp','.ppppp.','..ppp..'],pal:{p:'#7a4a9a',w:'#a878c8',y:GOLD}},
      {rows:['.yyyyy.','yyooyyy','yo...oy','yyooyyy','.yyyyy.'],pal:{y:'#c9a86a',o:'#8a6a3b'}},
      {rows:['..rr...','..rr...','.wwwww.','wwwwwww','wwwwwww','ddddddd'],pal:{r:'#c94f6d',w:'#aebdd2',d:'#6f829f'}}],
    curios:[
      {rows:['..cc..','..pp..','..pp..','.pwpp.','pwpppp','pppppp','.pppp.'],pal:{c:'#c9a86a',p:'#b45fd9',w:'#ecc6ff'}},
      {rows:['..tt..','.twtt.','twwttt','tttttt','.tttt.','..tt..'],pal:{t:'#34b9aa',w:'#b8fff4'}},
      {rows:['yyyyyyy','.eeeee.','.e---e.','.eeeee.','.e--ee.','yyyyyyy'],pal:{y:'#c9a86a',e:'#f0e2bb','-':'#8a6a3b'}},
      {rows:['y..y..y','yy.y.yy','yyyyyyy','yryyyby','yyyyyyy'],pal:{y:GOLD,r:'#c94f6d',b:'#4fa3c9'}}]
  };
  const ware=(b,cat,i,x,foot)=>{const w=WARES[cat][i%4];b.art(x,foot-w.rows.length,w.rows,w.pal);};
  const MUG={rows:['.fff...','fffff..','wmmmdd.','wmmmd.d','wmmmdd.','wmmmd..'],pal:{f:'#fff6da',w:'#dfe7f3',m:'#b0bed3',d:'#7688a5'}};
  const mug=(b,x,foot)=>b.art(x,foot-6,MUG.rows,MUG.pal);
  const CROWN=WARES.curios[3];

  /* ---------- the room, painted once per change ---------- */
  function skyFor(phase){
    if(/Morning|Before opening|special/.test(phase))return {top:'#5f6fb0',low:'#ffb27a',house:'#3b2b57',day:true};
    if(/Daytime|Confrontation|Week|room|Brawl/.test(phase))return {top:'#4c8fc4',low:'#a9d9e0',house:'#35466f',day:true};
    if(/Evening|Loot/.test(phase))return {top:'#3a2a6b',low:'#d9627a',house:'#1f1338',day:false};
    return {top:'#0d1236',low:'#2b3677',house:'#0d0820',day:false};
  }
  function paint(c,o,LW,H,built){
    const b=brush(c),{P,box,disc,art}=b,has=id=>built.includes(id);
    const u=x=>Math.round(x*LW/BASE),base=H-FLOOR,S=o.S;
    let seed=77;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
    /* boards */
    P(0,0,LW,base,'#3d2259');
    for(let x=0;x<LW;x+=16){
      P(x,0,16,base,['#40245d','#3a2055','#442762'][Math.floor(rnd()*3)]);P(x,0,1,base,'#26123a');
      for(let i=0;i<3;i++)P(x+3+rnd()*10,rnd()*base,1,4+rnd()*8,'#331b4b');
    }
    /* wainscot */
    P(0,base-22,LW,22,'#4a2c1a');P(0,base-23,LW,2,'#8a5a30');P(0,base-21,LW,1,'#2c1808');
    for(let x=3;x<LW;x+=22){box(x,base-17,18,13,'#55341f','#331d0f');P(x+1,base-5,16,1,'#6b4423');}
    P(0,base-2,LW,2,'#2c1808');
    /* ceiling beams */
    P(0,0,LW,7,'#54331a');P(0,0,LW,1,'#7a4a24');P(0,6,LW,1,'#241305');
    [48,112,189].forEach(x=>{x=u(x);P(x-3,7,7,base-29,'#4a2c1a');P(x-3,7,1,base-29,'#6b4423');P(x+3,7,1,base-29,'#2c1808');});
    /* floorboards, wider towards the bar */
    let y=base,row=0;
    while(y<H){
      const h=4+row*2;P(0,y,LW,h,row%2?'#60401f':'#694722');P(0,y,LW,1,'#3f270f');
      for(let x=(row*37)%60-40;x<LW;x+=52+row*7){P(x,y,1,h,'#3f270f');P(x+6+rnd()*20,y+2+rnd()*(h-3),7+rnd()*9,1,'#7a5529');}
      y+=h;row++;
    }
    /* rug */
    const rx=u(140),ry=base+31,rw=Math.min(u(88),130);
    disc(rx,ry,rw,14,'#c9a86a');disc(rx,ry,rw-2,13,'#6d2447');disc(rx,ry,rw-9,10,'#8a3260');disc(rx,ry,rw-12,9,'#6d2447');

    /* front door, where patrons come in */
    const dx=u(22)-14,dy=base-58;
    box(dx-3,dy-3,34,61,'#6b4423','#2c1808');P(dx,dy,28,58,'#7a4a24');
    for(let i=1;i<4;i++)P(dx+i*7,dy,1,58,'#4a2c1a');
    P(dx,dy+9,18,3,'#2f333d');P(dx,dy+43,18,3,'#2f333d');P(dx+22,dy+30,3,3,GOLD);
    disc(dx+14,dy+22,5,5,'#5e9c4f');disc(dx+14,dy+22,3,3,'#7a4a24');P(dx+11,dy+18,2,2,'#e05252');P(dx+17,dy+24,2,2,'#e05252');

    /* window onto Goblin Town: the sky keeps the time of day */
    const wx=u(74)-23,wy=base-68,ww=46,wh=38,sky=skyFor(o.phase);
    box(wx-3,wy-3,ww+6,wh+6,'#6b4423','#2c1808');
    const g=c.createLinearGradient(0,wy,0,wy+wh);g.addColorStop(0,sky.top);g.addColorStop(1,sky.low);
    c.fillStyle=g;c.fillRect(wx,wy,ww,wh);
    if(sky.day)disc(wx+35,wy+9,4,4,'#fff3c4');
    else{for(let i=0;i<14;i++)P(wx+rnd()*ww,wy+rnd()*18,1,1,'#fff6da');disc(wx+35,wy+9,4,4,'#ffeeb0');disc(wx+37,wy+8,3,3,sky.top);}
    [[0,14,11],[11,20,10],[21,12,12],[33,18,13]].forEach(([hx,hh,hw])=>{
      P(wx+hx,wy+wh-hh,hw,hh,sky.house);for(let i=0;i<4;i++)P(wx+hx+i,wy+wh-hh-i-1,hw-i*2,1,sky.house);
      for(let j=0;j<2;j++)if(rnd()>.25)P(wx+hx+3+j*4,wy+wh-hh+4,2,3,sky.day?'#8fb7c9':'#ffd23f');
    });
    P(wx+ww/2-1,wy,2,wh,'#6b4423');P(wx,wy+wh/2,ww,2,'#6b4423');
    [wx-2,wx+ww-6].forEach((cx,i)=>{for(let j=0;j<wh+2;j++){const s=5+Math.round(Math.sin(j/6)*1.5+j/18);P(i?cx+8-s:cx,wy-1+j,s,1,'#8a2f58');P(i?cx+8-s:cx+s-1,wy-1+j,1,1,'#5e1f3e');}});
    P(wx-6,wy-5,ww+12,2,'#c9a86a');

    /* stock wall: what you can sell, counted by eye */
    const sx=u(152)-34,sy=base-68,sw=68;
    box(sx-3,sy-3,sw+6,59,'#6b4423','#2c1808');P(sx,sy,sw,53,'#20122e');
    ['food','gear','curios'].forEach((cat,r)=>{
      const shelf=sy+14+r*18,n=S.shelves[cat]||0;
      for(let i=0;i<Math.min(n,6);i++)ware(b,cat,i,sx+3+i*(n>6?9:11),shelf);
      if(!n){for(let i=0;i<7;i++){P(sx+1+i,shelf-14+(6-i),1,1,'#8a7a9c');}P(sx+1,shelf-10,4,1,'#8a7a9c');P(sx+4,shelf-13,1,4,'#8a7a9c');}
      if(n>6){box(sx+sw-11,shelf-10,11,10,'#8a5a30','#3a2210');digits(b,sx+sw-9,shelf-8,'+'+Math.min(9,n-6),'#fff3d6');}
      P(sx-2,shelf,sw+4,3,'#8a5a30');P(sx-2,shelf+2,sw+4,1,'#3a2210');
    });

    /* wall slot */
    const nx=u(207)-16,ny=base-67;
    if(has('noticeboard')){
      box(nx-2,ny,36,31,'#b1824f','#4a2c1a');
      [[2,3,9,8],[14,2,8,10],[24,4,8,7],[4,15,8,11],[15,16,11,8],[27,15,5,9]].forEach(([x,y,w,h],i)=>{
        P(nx+x,ny+y,w,h,i%2?'#f0d9a8':'#fff3d6');for(let l=2;l<h-1;l+=2)P(nx+x+1,ny+y+l,w-3,1,'#a08a68');P(nx+x+w/2,ny+y,1,1,i%2?'#e05252':'#4fa3c9');});
    }else if(has('trophy')){
      P(nx-2,ny+20,36,3,'#8a5a30');P(nx-2,ny+22,36,1,'#3a2210');P(nx,ny+23,2,4,'#4a2c1a');P(nx+30,ny+23,2,4,'#4a2c1a');
      [[2,'#c98a4a'],[13,GOLD],[24,'#d7e2f2']].forEach(([x,col],i)=>{const y=ny+9-(i===1?3:0);
        P(nx+x,y,8,5,col);P(nx+x+1,y+5,6,2,col);P(nx+x+3,y+7,2,(i===1?5:2),col);P(nx+x+1,ny+18,6,2,col);P(nx+x+1,y+1,1,3,'#fff6da');});
    }else{
      box(nx+3,ny+2,26,20,'#1d2a5e','#8a6a3b');disc(nx+21,ny+8,2,2,'#ffeeb0');
      for(let i=0;i<8;i++){P(nx+6+i,ny+20-i,16-i*2>0?16-i*2:1,1,'#40548f');}
    }
    /* loot on show hangs where its owner might see it */
    (S.displayed||[]).slice(0,4).forEach((d,i)=>{const x=sx+4+i*16;ware(b,'curios',[3,1,2,0][i],x,sy-3);P(x,sy-3,8,1,GOLD);});

    /* yard slot: hearth or cellar */
    if(has('kitchen')){
      const kx=u(207)-19,ky=base-34;
      P(kx,ky,38,36,'#7d453c');for(let r=0;r<9;r++){P(kx,ky+r*4,38,1,'#54302b');for(let i=0;i<5;i++)P(kx+(r%2)*4+i*8,ky+r*4,1,4,'#54302b');}
      P(kx-2,ky-3,42,4,'#8a5a30');P(kx-2,ky,42,1,'#3a2210');P(kx+6,ky+10,26,26,'#170810');P(kx+9,ky+8,20,2,'#170810');
      P(kx+18,ky+8,2,7,'#3a3f4a');P(kx+11,ky+15,16,8,'#4a4f5c');P(kx+12,ky+23,14,2,'#4a4f5c');P(kx+12,ky+15,14,2,'#e8a13a');P(kx+15,ky+15,2,1,'#c94f4f');
      P(kx+9,ky+33,20,2,'#6b4423');
    }
    if(has('cellar')){
      const kx=u(207)-20,ky=base+3;
      box(kx,ky,30,10,'#6b4423','#241305');for(let i=1;i<5;i++)P(kx+i*6,ky+1,1,8,'#3a2210');P(kx+13,ky+4,5,2,'#c9a86a');
      barrel(b,kx+37,ky-2);barrel(b,kx+31,ky-17);
    }else if(!has('kitchen'))barrel(b,u(207),base+4);

    /* shadow slot: booth or back room */
    const ax=u(240)-13;
    if(has('backroom')){
      box(ax-4,base-58,34,60,'#4a2c1a','#1c0f08');P(ax,base-54,26,56,'#12071c');
      for(let i=0;i<5;i++){P(ax+i*3,base-54,3,54-i*2,i%2?'#7a2e6e':'#5e2256');P(ax+23-i*2,base-54,2,54-i*3,i%2?'#7a2e6e':'#5e2256');}
      P(ax+14,base-24,2,2,'#ff6b6b');P(ax+18,base-24,2,2,'#ff6b6b');P(ax-2,base-60,30,3,'#c9a86a');
    }else if(has('villain-booth')){
      box(ax-9,base-46,40,58,'#3a1438','#160614');for(let i=0;i<5;i++)P(ax-6+i*7,base-40,5,40,'#5a2150');
      P(ax-9,base-49,40,4,'#c9a86a');for(let i=0;i<10;i++)P(ax-9+i*4,base-45,3,5+(i%2)*2,'#7a2e6e');
      disc(ax+11,base+2,15,4,'#6b4423');disc(ax+11,base,15,4,'#8a5a30');mug(b,ax+1,base);mug(b,ax+14,base);
      P(ax-9,base+6,40,8,'#7a2e6e');P(ax-9,base+6,40,1,'#a84a96');
    }else{barrel(b,ax+8,base+4);barrel(b,ax+22,base+6);barrel(b,ax+15,base-11);}

    /* window slot: stage or hero table */
    const hx=u(74);
    if(has('stage')){
      P(hx-29,base-1,58,6,'#a06a38');P(hx-29,base+5,58,6,'#54331a');P(hx-29,base+4,58,1,'#2c1808');for(let i=0;i<7;i++)P(hx-26+i*8,base+6,1,5,'#3a2210');
      P(hx-20,base-9,12,2,'#8a5a30');P(hx-19,base-7,2,7,'#5e3a1e');P(hx-11,base-7,2,7,'#5e3a1e');
      disc(hx+13,base-7,5,5,'#d99a52');disc(hx+13,base-13,3,3,'#d99a52');P(hx+12,base-26,3,13,'#7a4a24');P(hx+11,base-29,5,4,'#4a2c1a');P(hx+12,base-9,3,3,'#3a2210');
      [-26,24].forEach(x=>{P(hx+x,base-5,2,4,'#f3e2b8');});
    }
    if(has('hero-table')){
      P(hx-22,base-27,44,2,'#c9a86a');for(let i=0;i<14;i++)P(hx-20,base-25+i,40-(i>9?(i-9)*7:0),1,'#2e6ea8');
      art(hx-3,base-24,CROWN.rows,CROWN.pal);
      P(hx-30,base+3,60,3,'#b9783c');P(hx-30,base+6,60,2,'#6b4423');P(hx-26,base+8,3,9,'#4a2c1a');P(hx+23,base+8,3,9,'#4a2c1a');
      mug(b,hx-24,base+4);mug(b,hx+16,base+4);ware(b,'food',0,hx-4,base+4);
    }
    /* floor slot: private booth */
    if(has('private-booth')){
      const x=u(182)-15;P(x,base-14,2,28,'#8a5a30');P(x+30,base-14,2,28,'#8a5a30');P(x,base-15,32,3,'#c9a86a');
      for(let j=0;j<22;j++)for(let i=0;i<28;i++)if((i+j)%4===0||(i-j+40)%4===0)P(x+2+i,base-12+j,1,1,'#6f4d86');
      P(x+12,base-20,8,5,GOLD);
    }
    /* sign over the bar */
    if(has('sign')){
      const text="THE GOBLIN'S REST",tw=lettersWidth(text),x=u(74)-(tw>>1);
      P(x-7,0,tw+14,14,'#3a2210');P(x-7,13,tw+14,1,GOLD);letters(b,x,3,text,'#fff3b0');
      for(let i=0;i<=tw+10;i+=8)P(x-5+i,14,2,2,'#fff3b0');
    }
    /* tomorrow's work in progress */
    if(S.construction){
      const x=u(44),y=base+22;box(x-10,y-14,20,14,'#a06a38','#4a2c1a');for(let i=0;i<12;i++){P(x-9+i*1.5,y-13+i,2,1,'#6b4423');P(x+8-i*1.5,y-13+i,2,1,'#6b4423');}
      for(let i=0;i<3;i++)P(x+8,y-3-i*4,26,3,i%2?'#b9783c':'#c98f4f');P(x-3,y-22,2,8,'#c9a86a');P(x-6,y-24,8,4,'#9aa3b5');
    }
    /* lanterns */
    lamps(LW).forEach(x=>{P(x,7,1,11,'#1c0f08');P(x-4,18,9,2,'#2b1c10');P(x-3,20,7,8,'#ffb84a');P(x-1,22,3,5,'#fff3b0');P(x-4,20,1,8,'#2b1c10');P(x+4,20,1,8,'#2b1c10');P(x-4,28,9,2,'#2b1c10');});
  }
  const lamps=LW=>[48,112,189,234].map(x=>Math.round(x*LW/BASE));
  function barrel(b,x,foot){
    const {P}=b;for(let j=0;j<16;j++){const s=5+(j>2&&j<13?1:0)+(j>5&&j<10?1:0);P(x-s,foot-16+j,s*2,1,'#8a5a30');P(x-s,foot-16+j,2,1,'#b07a44');P(x+s-2,foot-16+j,2,1,'#5e3a1e');}
    P(x-6,foot-13,12,2,'#4a4f5c');P(x-6,foot-4,12,2,'#4a4f5c');P(x-4,foot-16,8,1,'#c98f4f');
  }

  /* ---------- letters cut on the same grid ---------- */
  const FONT={A:['.##.','#..#','####','#..#','#..#','#..#','#..#'],B:['###.','#..#','###.','#..#','#..#','#..#','###.'],E:['####','#...','###.','#...','#...','#...','####'],
    G:['.###','#...','#...','#.##','#..#','#..#','.###'],H:['#..#','#..#','####','#..#','#..#','#..#','#..#'],I:['##','##','##','##','##','##','##'],
    L:['#...','#...','#...','#...','#...','#...','####'],N:['#..#','##.#','##.#','#.##','#.##','#..#','#..#'],O:['.##.','#..#','#..#','#..#','#..#','#..#','.##.'],
    R:['###.','#..#','#..#','###.','##..','#.#.','#..#'],S:['.###','#...','#...','.##.','...#','...#','###.'],T:['######','..##..','..##..','..##..','..##..','..##..','..##..'],"'":['#','#','.','.','.','.','.'],' ':['..','..','..','..','..','..','..']};
  const lettersWidth=t=>[...t].reduce((n,ch)=>n+FONT[ch][0].length+1,-1);
  function letters(b,x,y,t,col){for(const ch of t){FONT[ch].forEach((r,j)=>{for(let i=0;i<r.length;i++)if(r[i]==='#')b.P(x+i,y+j,1,1,col);});x+=FONT[ch][0].length+1;}}
  const SMALL={'0':['###','#.#','#.#','#.#','###'],'1':['.#.','##.','.#.','.#.','###'],'2':['###','..#','###','#..','###'],'3':['###','..#','.##','..#','###'],'4':['#.#','#.#','###','..#','..#'],'5':['###','#..','###','..#','###'],'6':['###','#..','###','#.#','###'],'7':['###','..#','..#','.#.','.#.'],'8':['###','#.#','###','#.#','###'],'9':['###','#.#','###','..#','###'],'+':['...','.#.','###','.#.','...']};
  function digits(b,x,y,t,col){for(const ch of String(t)){SMALL[ch].forEach((r,j)=>{for(let i=0;i<3;i++)if(r[i]==='#')b.P(x+i,y+j,1,1,col);});x+=4;}}

  /* The hanging title sign, as an image so the page can size it. */
  function sign(){
    const lines=['THE',"GOBLIN'S REST"],w=lettersWidth(lines[1])+22,h=38,cv=sheet(w,h),b=brush(cv.getContext('2d'));
    [14,w-16].forEach(x=>{for(let y=0;y<7;y+=2)b.P(x,y,2,1,'#c9a86a');});
    b.box(0,6,w,h-7,'#7a4a24','#1c0f08');b.P(1,7,w-2,1,'#b07a44');for(let y=14;y<h-3;y+=7)b.P(1,y,w-2,1,'#603819');b.P(0,h-1,w,1,'#120804');
    b.box(3,9,w-6,h-13,'#643c1c','#c9a86a');
    [[4,7],[w-6,7],[4,h-5],[w-6,h-5]].forEach(([x,y])=>b.P(x,y,2,2,GOLD));
    [[lines[0],12],[lines[1],23]].forEach(([t,y])=>{const x=Math.round((w-lettersWidth(t))/2);letters(b,x,y+1,t,'#1c0f08');letters(b,x,y,t,GOLD);});
    return cv.toDataURL();
  }

  /* ---------- every frame ---------- */
  function draw(cv,o){
    const cw=cv.clientWidth,ch=cv.clientHeight;if(cw<20||ch<20)return;
    const dpr=window.devicePixelRatio||1,k=Math.max(1,Math.round(ch*dpr/168));
    const W=Math.ceil(cw*dpr/k),H=Math.ceil(ch*dpr/k);
    if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H;}
    const c=cv.getContext('2d');c.imageSmoothingEnabled=false;
    const S=o.S,show=o.show||{},LW=Math.max(W,BASE),cam=Math.round((LW-W)*(o.focus?.3:.5)),u=x=>Math.round(x*LW/BASE);
    const base=H-FLOOR,top=H-COUNTER,t=o.still?0:o.now/1000,b=brush(c),{P,disc}=b;

    /* room, with the highlighted purchase already half there */
    const ghostBuild=show.build&&!S.improvements.includes(show.build)?show.build:null;
    const key=JSON.stringify([LW,H,o.phase,S.improvements,S.shelves,S.displayed,!!S.construction,ghostBuild,show.stock]);
    if(cache.key!==key){
      cache={key,cv:sheet(LW,H)};const x=cache.cv.getContext('2d');paint(x,o,LW,H,S.improvements);
      if(ghostBuild||show.stock){
        const next=sheet(LW,H),state=show.stock?{...S,shelves:{...S.shelves,[show.stock]:S.shelves[show.stock]+show.qty}}:S;
        paint(next.getContext('2d'),{...o,S:state},LW,H,ghostBuild?[...S.improvements,ghostBuild]:S.improvements);
        x.globalAlpha=.85;x.drawImage(next,0,0);
      }
    }
    c.save();c.translate(-cam,0);
    if(!o.still&&o.now<o.FX.shakeUntil){const s=(o.FX.shakeUntil-o.now)/420;c.translate(Math.round(Math.sin(o.now*.09)*3*s),0);}
    c.drawImage(cache.cv,0,0);
    if(show.stock){const r=['food','gear','curios'].indexOf(show.stock),x=u(152)-37,y=base-70+r*18;frame(P,x,y,74,18);}

    /* door swings for each new customer */
    if(!o.still&&o.now<o.FX.doorUntil){
      const d=Math.sin((o.FX.doorUntil-o.now)/1400*Math.PI),x=u(22)-14,y=base-58;
      P(x,y,28,58,'#7fb2cf');P(x,y+40,28,18,'#4f6f8f');P(x,y,Math.round(28*(1-d*.75)),58,'#7a4a24');P(x+Math.round(28*(1-d*.75))-1,y,1,58,'#2c1808');
    }

    /* who stands where */
    const has=id=>S.improvements.includes(id)||ghostBuild===id;
    const tense=S.tension||0,brawl=/Brawl/.test(o.phase),items=[];
    let crowd=(o.patrons||[]).filter(id=>sprites[id]&&id!==o.focus&&(S.helper||id!==show.helper));
    if(S.helper)crowd=crowd.filter(id=>id!==S.helper.id);
    const narrow=W<220;
    crowd=[...new Set(crowd)].slice(0,!o.focus?5:!narrow?3:S.helper?0:1);
    let spots=o.focus&&narrow?[[160,40]]:o.focus?[[214,34],[170,46],[30,44]]:[[52,38],[204,38],[128,34],[92,47],[238,46]];
    if(/The room|Brawl/.test(o.phase)){ // the two sides of the room, and how close they are to trouble
      crowd=crowd.filter(id=>HEROES.includes(id)).concat(crowd.filter(id=>!HEROES.includes(id)));
      const n=crowd.filter(id=>HEROES.includes(id)).length,pull=brawl?22:tense*6;
      const left=[[42+pull,38],[82+pull,47],[20+pull,47],[62+pull,36]],right=[[212-pull,38],[174-pull,47],[240-pull,47],[196-pull,36]];
      spots=crowd.map((_,i)=>i<n?left[i%4]:right[(i-n)%4]);
    }
    const tableAt=(x,y)=>items.push({y:y+3,draw:()=>table(b,x,y+3)});
    const tables=o.focus?[[232,32]]:[[72,36],[224,36],[148,32]];
    if(!brawl)tables.forEach(([x,y])=>tableAt(u(x),H-y));
    if(has('tables')&&!brawl)[[188,45],[112,46]].slice(0,o.focus?1:2).forEach(([x,y])=>tableAt(u(x),H-y));
    crowd.forEach((id,i)=>{const [x,y]=spots[i];items.push({y:H-y,draw:()=>person(c,b,id,u(x),H-y,1,hop(i,x),tense>1||brawl)});});
    const hop=(i,x)=>o.still?0:brawl?-Math.abs(Math.round(Math.sin(t*7+i*2)*4)):(Math.sin(t*1.7+x)>.4?-1:0);
    if(S.helper&&sprites[S.helper.id]&&S.helper.id!==o.focus){
      const walk=o.still?.5:(Math.sin(t*.35)+1)/2,x=u(o.focus?150:112)+Math.round(walk*24),y=H-29;
      items.push({y,draw:()=>{person(c,b,S.helper.id,x,y,1,o.still?0:Math.round(Math.sin(t*5))>0?-1:0);apron(b,x,y);}});
    }
    const hire=show.helper;
    if(hire&&sprites[hire]&&!S.helper){const x=u(182),y=H-29;items.push({y,draw:()=>{person(c,b,hire,x,y,1,0);apron(b,x,y);marker(P,x,y-46,o.still?0:t);}});}
    items.sort((a,d)=>a.y-d.y).forEach(i=>i.draw());
    if(ghostBuild)marker(P,u({stage:74,'hero-table':74,backroom:240,'villain-booth':240,trophy:207,noticeboard:207,kitchen:207,cellar:207,tables:112,'private-booth':183,sign:74}[ghostBuild]),{sign:19,stage:base-34,'hero-table':base-34,trophy:base-74,noticeboard:base-74,backroom:base-66,'villain-booth':base-55,kitchen:base-43,cellar:base-20,tables:H-68,'private-booth':base-27}[ghostBuild],o.still?0:t);

    /* fire, steam and lamplight */
    if(has('kitchen')){const x=u(207),y=base-1;for(let i=0;i<5;i++){const h=4+Math.round((o.still?.5:(Math.sin(t*9+i*2)+1)/2)*5);P(x-8+i*3,y-h,3,h,'#ff8a3a');P(x-7+i*3,y-h+2,1,h-2,'#ffe98a');}}
    if(o.lit){
      c.globalCompositeOperation='multiply';c.drawImage(shade(o,LW,H),0,0);c.globalCompositeOperation='lighter';
      const f=i=>o.still?1:1+.06*Math.sin(t*9+i*3)+.04*Math.sin(t*21+i);
      lamps(LW).forEach((x,i)=>glow(c,x,24,50,'255,170,70',.34*f(i)));
      if(has('kitchen'))glow(c,u(207),base-8,46,'255,120,40',.4*f(7));
      if(has('sign'))glow(c,u(74),10,80,'255,200,90',.3*f(8));
      if(has('villain-booth')||has('backroom'))glow(c,u(240),base-20,34,'190,60,190',.26);
      if(tense>1||brawl)glow(c,LW/2,H-40,LW*.5,'255,40,40',.12);
      c.globalCompositeOperation='source-over';
    }
    c.restore();

    /* the person you are dealing with, across the bar */
    const fx=Math.round(u(88)-cam);
    if(o.focus&&sprites[o.focus]){
      const s=sprites[o.focus],z=2,foot=H+2,bob=o.still?0:(Math.sin(t*1.6)>.3?-1:0);
      const mid=Math.max(Math.min(s.body*z,fx),Math.min(fx,W-30));
      if(o.lit)glow(c,mid,foot-50,62,'10,2,20',.5);
      c.drawImage(s.cv,Math.round(mid-s.body*z),foot-s.h*z+bob,s.w*z,s.h*z);
    }

    counter(b,o,W,H,top,fx,t,show);
    if(o.lit){c.globalCompositeOperation='lighter';candles(W).forEach((x,i)=>glow(c,x,top-7,34,'255,180,70',.3*(o.still?1:1+.1*Math.sin(t*11+i*4))));c.globalCompositeOperation='source-over';}

    o.FX.sparkles=o.FX.sparkles.filter(p=>o.now-p.at<p.life);
    o.FX.sparkles.forEach(p=>{const a=(o.now-p.at)/1000,x=(p.x+p.vx*a)/960*W,y=(p.y+p.vy*a+60*a*a)/600*H;P(x-1,y,3,1,GOLD);P(x,y-1,1,3,'#fff6da');});
    if(!o.still)for(let i=0;i<14;i++)P((i*71+t*(2+i%4))%W,20+(i*37)%(H-70)+Math.sin(t*.7+i)*3,1,1,'rgba(255,225,160,.35)');
  }
  function person(c,b,id,x,foot,z,dy,angry){
    const s=sprites[id];b.disc(x,foot,11,2,'rgba(20,6,20,.45)');
    c.drawImage(s.cv,x-s.body*z,foot-s.h*z+(dy||0),s.w*z,s.h*z);
    if(angry){b.P(x+10,foot-46,2,5,'#ff6b6b');b.P(x+10,foot-40,2,2,'#ff6b6b');}
  }
  function apron(b,x,foot){b.P(x-4,foot-16,9,9,'#fff3d6');b.P(x-4,foot-16,9,1,'#c9b68e');b.P(x-2,foot-12,5,3,'#e3cf9f');}
  function table(b,x,foot){
    const {P,disc}=b;disc(x,foot,12,2,'rgba(20,6,20,.45)');P(x-2,foot-9,4,9,'#4a2c1a');P(x-6,foot-1,12,2,'#4a2c1a');
    disc(x,foot-10,15,3,'#54331a');disc(x,foot-12,15,3,'#b9783c');disc(x-2,foot-13,10,1,'#cf9150');
    mug(b,x-10,foot-11);P(x+5,foot-17,2,5,'#f3e2b8');P(x+5,foot-19,2,2,GOLD);
  }
  function frame(P,x,y,w,h){[[x,y,w,1],[x,y+h-1,w,1],[x,y,1,h],[x+w-1,y,1,h]].forEach(r=>P(...r,GOLD));}
  function marker(P,x,y,t){y+=Math.round(Math.sin(t*4));P(x-4,y,9,3,GOLD);P(x-3,y+3,7,1,GOLD);P(x-2,y+4,5,1,GOLD);P(x-1,y+5,3,1,GOLD);P(x,y+6,1,1,GOLD);P(x-1,y-4,3,4,GOLD);}
  function glow(c,x,y,r,rgb,a){
    const g=c.createRadialGradient(x,y,1,x,y,r);g.addColorStop(0,'rgba('+rgb+','+a+')');g.addColorStop(.5,'rgba('+rgb+','+a*.35+')');g.addColorStop(1,'rgba('+rgb+',0)');
    c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
  }
  /* Darkness between the lamps; deeper after sunset. */
  function shade(o,LW,H){
    const day=skyFor(o.phase).day,key=[LW,H,day].join();
    if(veil.key!==key){
      const cv=sheet(LW,H),c=cv.getContext('2d');c.fillStyle=day?'#d3c4e2':'#ab9ccb';c.fillRect(0,0,LW,H);
      c.globalCompositeOperation='lighter';lamps(LW).forEach(x=>glow(c,x,34,95,'255,220,150',.55));glow(c,LW/2,H-42,LW*.45,'255,210,150',.4);
      veil={key,cv};
    }
    return veil.cv;
  }
  const candles=W=>[Math.round(W*.6),W-12];
  /* The keeper's side of the bar: tribute chest, till, today's special and the deal. */
  function counter(b,o,W,H,top,fx,t,show){
    const {P,disc}=b,S=o.S;
    P(0,top,W,COUNTER,'#a5682f');P(0,top,W,1,'#e0a35c');P(0,top+1,W,1,'#c07f3e');
    for(let y=top+7;y<H-5;y+=7)P(0,y,W,1,'#8a5324');
    for(let x=9;x<W;x+=43){P(x,top+4,17,1,'#b97838');P(x+20,top+11,12,1,'#945a28');}
    P(0,H-5,W,1,'#d59a55');P(0,H-4,W,4,'#6b4019');
    candles(W).forEach(x=>{const f=o.still?0:Math.round(Math.sin(t*10+x));P(x-3,top+4,7,2,'#c9a86a');P(x-1,top-3,3,7,'#f3e2b8');P(x,top-7+(f>0?0:1),1,4,GOLD);P(x-1,top-5,3,2,GOLD);P(x,top-5,1,2,'#fff6da');});
    /* chest fills towards the King's 300 */
    const bank=show.chest===undefined?S.chest:show.chest,full=Math.min(1,bank/o.target),x=6,y=top-3;
    P(x,y-9,28,3,'#54331a');P(x+1,y-13,26,5,'#8a5a30');P(x+1,y-13,26,1,'#b9783c');
    P(x+2,y-8,24,7,INK);const g=Math.round(full*7);
    if(g||bank>0){P(x+2,y-1-Math.max(1,g),24,Math.max(1,g),show.chest>S.chest?'#fff3b0':GOLD);for(let i=0;i<6;i++)P(x+4+i*4,y-2-Math.max(1,g),2,1,'#fff6da');}
    P(x,y-1,28,14,'#7a4a24');P(x,y-1,28,1,'#b07a44');P(x,y+5,28,1,'#54331a');P(x+4,y-1,3,14,'#c9a86a');P(x+21,y-1,3,14,'#c9a86a');P(x+12,y+2,4,5,GOLD);P(x,y+12,28,1,'#2c1808');
    S.prizes.slice(0,2).forEach((_,i)=>b.art(x+4+i*12,y-18,CROWN.rows,CROWN.pal));
    /* till */
    const tx=W-38;P(tx,top-6,20,18,'#7f6a45');P(tx,top-6,20,1,'#c9a86a');P(tx+2,top-4,16,7,INK);
    digits(b,tx+(S.shards>99?4:S.shards>9?6:8),top-3,Math.min(999,S.shards),GOLD);P(tx+2,top+6,16,4,'#5e4c2f');P(tx+8,top+7,4,2,GOLD);P(tx,top+12,20,1,'#2c1808');
    /* today's special keeps warm until it is served */
    if(S.special&&S.special.left>0&&show.item!=='special')plate(b,Math.round(W*.6)-22,top+12,t,o.still,S.special.left);
    /* the deal under the highlight, laid on the bar */
    if(show.item){
      const dx=Math.min(fx+34,W-70);
      if(show.item==='special')plate(b,dx,top+15,t,o.still,1);else{disc(dx,top+13,9,2,'#c9d4e8');ware(b,show.item,0,dx-4,top+13);}
      const n=Math.min(24,show.coins||0);
      for(let i=0;i<n;i++){const col=Math.floor(i/6);P(dx+15+col*6,top+16-(i%6)*2,5,2,i%2?'#ffe98a':'#e0a51f');}
    }
  }
  function plate(b,x,y,t,still,n){
    const {P,disc}=b;disc(x,y,10,2,'#dfe7f3');disc(x,y-2,7,2,'#e8a13a');P(x-3,y-4,3,2,'#c94f4f');P(x+2,y-4,3,2,'#7ab86a');
    [-3,2].forEach((s,i)=>{const w=still?0:Math.round(Math.sin(t*3+i*2));P(x+s+w,y-10,1,3,'#fff6da');P(x+s-w,y-13,1,2,'#cfc3dd');});
    for(let i=1;i<Math.min(n,4);i++)P(x+12+i*3,y-1,2,2,GOLD);
  }
  return {load,draw,sign};
})();
