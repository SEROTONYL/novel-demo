// Decode pictures once; start Web Audio only from a user gesture.
const tex = {}, buffers = {};
let loading, context, master, enabled = false;
export const soundLabel = () => enabled ? 'Звук: вкл.' : 'Звук: выкл.';
export function unlock() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  if (!context) {
    context = new Audio();
    master = context.createGain();
    master.connect(context.destination);
  }
  master.gain.value = +enabled;
  context.resume().catch(() => {});
}
export function toggle() {
  enabled = !enabled;
  unlock();
}
export function prepare() {
  if (loading) return loading;
  const images = 'bank bankSoft bough bough2 dim dots girl girlSoft grove haze lost mist nearTime rays room softRoom softTime time camera printWide parkSoft seated selfie'.split(' ').map(async name => {
    const img = new Image();
    img.src = `assets/prologue/${name}.webp`;
    await img.decode();
    tex[name] = img;
  });
  const audio = 'street pack zip leave garden taps motor motorShort release0 release1 release2 sigh wind laugh bag'.split(' ').map(async name => {
    const response = await fetch(`assets/prologue/${name}.mp3`);
    if (!response.ok) throw Error(name);
    buffers[name] = await response.arrayBuffer();
  });
  loading = Promise.all([...images, ...audio, document.fonts.load('italic 500 20px Lora','Раньше')])
    .catch(error => { loading = null; throw error; });
  return loading;
}
export function mount(root, {go}) {
  root.innerHTML = `<div class="prologue"><main id="stage" data-shot="room">
    <canvas id="view" aria-hidden="true"></canvas><div class="shade"></div><div id="story"><section aria-hidden=true><article><header>16:42<svg style='width:3.6cqw' viewBox='0 0 54 24'><path d='M1 17v-2m4 2v-5m4 5V9m4 8V6' stroke-width='2.8'/><path d='M17 10q6-6 12 0m-10 3q4-4 8 0m-5 3h2'/><rect x='33' y='7' width='18' height='10' rx='2'/><path d='M36 12h10' stroke-width='5'/></svg></header><figure><img alt='Совместное селфи на скамейке' src='assets/prologue/selfie.webp'><div class=bar></div><div class=profile><div class=avatar></div><b>Ваша история</b><span>1 мин.</span>••• <svg viewBox='0 0 24 24'><path d='M5 5l14 14M5 19L19 5'/></svg></div><figcaption>#грррррр понедельник #wifesdattt</figcaption></figure><footer><div><svg viewBox='0 0 24 24'><path d='M2 12Q12 -3 22 12Q12 27 2 12Z'/><circle cx='12' cy='12' r='3'/></svg>12 просмотров</div><div><svg viewBox='0 0 24 24'><path d='M2 4L22 2 14 22 10 13Z M10 13L22 2'/></svg>Поделиться</div><div><svg viewBox='0 0 24 24'><path stroke-width='3' d='M5 12h.1M12 12h.1M19 12h.1'/></svg>Ещё</div></footer></article></section></div>
    <p id="memory" aria-live="polite" hidden><span>Раньше мне казалось,</span> <span>что счастье — это просто</span> <span>жить одним днём.</span></p>
  <button type="button" id="advance" aria-label="Дальше" hidden><svg viewBox="0 0 32 30" aria-hidden="true"><path fill="currentColor" d="m4 5 11 8-11 8 4-8zM15 5l11 8-11 8 4-8z"/></svg></button>
  <button id="sound" type="button" aria-pressed="false" aria-label="Включить звук" title="Включить звук (M)"><svg viewBox="0 0 28 28" aria-hidden="true"><path d="M4 11h4l6-5v16l-6-5H4z"/><path class="on" d="M18 10.5q3 3.5 0 7M21 7q6.4 7 0 14"/><path class="off" d="m18.5 11 6 6m0-6-6 6"/></svg><span>Без звука</span></button>
  <button id="replay" type="button" aria-label="В меню" title="В меню (R)" hidden><svg viewBox="0 0 28 28" aria-hidden="true"><path d="M6 12a8.6 8.6 0 1 1 1.4 7.7M5 5.5V12h6.5"/></svg></button>
  <section id="line" hidden><header><span>Подруга</span></header><article>(Name), ну сколько уж можно возиться, я так буду не на русалку похожа, а на распухший в воде труп!</article><footer></footer></section>
  </main></div>`;
const $=id=>root.querySelector('#'+id),stage=$('stage');
const advance=$('advance'),replay=$('replay'),sound=$('sound'),memory=$('memory');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const film=$('view'), ctx=film.getContext('2d',{alpha:false});
const clamp=(t,lo=0,hi=1)=>Math.max(lo,Math.min(hi,t));
const lerp=(a,b,t)=>a+(b-a)*t;
const ease=t=>t*t*t*(10+t*(6*t-15));
const ramp=(a,b,t)=>ease(clamp((t-a)/(b-a)));
const smooth=t=>t*t*(3-2*t);
const shots=['menu','room','desk','clock','memory'];
// All camera poses are (centre x, centre y, field width) on IMG_7220.
const lens=[[1020,742,1980],[1174,859,2306],[1619,1288,1180],[1755,610,270],[821,611,1580]];
const duration=[0,5,4,3.5,4];
let ready=true,current=1,startedAt=0,playedAt=0,origin=lens[0],pullFrom=0;
let pausedAt=0,previousFrame=-1;
const sec=()=>performance.now()*.001;
const progress=t=>reduced.matches?1:clamp((t-startedAt)/duration[current]);
// A moving eye can change destination in flight. Start with the visible pose,
// including the current focus amount, never the end keyframe of the last shot.
function pose(t){
  if(!current)return lens[0];
  const u=progress(t),s=ease(u),goal=lens[current];
  const w=origin[2]*Math.pow(goal[2]/origin[2],s);
  let x=lerp(origin[0],goal[0],s), y=lerp(origin[1],goal[1],s);
  if(current===3){
    // Tilt towards the shelf just before moving in. The centre of the dial
    // follows a slow arc in screen space, independent of the amount of zoom.
    const aim=smooth(1-Math.pow(1-u,1.37));
    x=1755+lerp((origin[0]-1755)/origin[2],0,aim)*w;
    y=604+lerp((origin[1]-604)/origin[2],6/goal[2],aim)*w;
  }else if(current===4 && goal[2]-origin[2]>80){
    // Smoothly open the frame around the shelf, then let the window lead.
    const out=(w-origin[2])/(goal[2]-origin[2]);
    x=lerp(origin[0],goal[0],out*.8+s*s*.2);
    y+=w*.038*Math.sin(Math.PI*s);
  }else if(current===2){
    y+=.041*w*Math.sin(Math.PI*s);
  }
  return [clamp(x,w/2+3,2357-w/2),clamp(y,w*9/32+3,1637-w*9/32),w];
}
function rack(t){
  if(reduced.matches)return 0;
  const age=t-startedAt;
  if(current===3)return lerp(pullFrom,1,ramp(.48,1.88,age))*(1-ramp(2.07,3.39,age));
  if(current===4)return lerp(pullFrom,.68,ramp(.03,.94,age))*(1-ramp(1.13,2.77,age));
  return 0;
}
function resize(){
  const width=Math.min(1920,Math.max(16,Math.round(stage.getBoundingClientRect().width*devicePixelRatio)));
  film.width=width;film.height=Math.round(width*9/16);

}

function overlay(im,a,x=0,y=0,w=2360,h=1640){
  if(a<.001)return;
  ctx.globalAlpha=clamp(a);ctx.drawImage(im,x,y,w,h);
}
// Register the two paintings by the clock face, not the canvas edges.
const scale=4.55, left=1755-1157/scale,topEdge=604-470/scale;
function shelf(w,focus,t){
  const amount=1-ramp(610,1130,w);
  if(amount<.001)return;
  const detail=(im,a)=>overlay(im,a*amount,left,topEdge,2360/scale,1640/scale);
  const blurred=ramp(.21,.98,focus),sharp=1-ramp(.01,.48,focus);
  if(blurred>.001)detail(tex.softTime,1);
  if(blurred<.999 && sharp<.999)detail(tex.nearTime,1-blurred);
  detail(tex.time,sharp);
  const blink=reduced.matches?1:.06+.94*(1-ramp(.46,.51,t%1)+ramp(.95,1,t%1));
  overlay(tex.dots,amount*sharp*blink,left+1143/scale,topEdge+404/scale,29/scale,128/scale);
}
// World-space motes at different distances. Defocused foreground particles
// use a feathered sprite rather than drawing a solid dot over the lens.
let seed=7041;
const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const mote=document.createElement('canvas');mote.width=mote.height=40;
const brush=mote.getContext('2d');const grad=brush.createRadialGradient(20,20,0,20,20,20);
for(const [r,a] of [[0,1],[.21,.88],[.46,.38],[.68,.105],[1,0]])grad.addColorStop(r,`rgba(255,244,197,${a})`);
brush.fillStyle=grad;brush.fillRect(0,0,40,40);
const dust=Array.from({length:244},()=>({x:rnd()*2360,y:rnd()*1640,d:rnd(),phase:6.283*rnd(),rate:rnd(),power:rnd()}));
function motes(t,cx,cy,w,f,light){
  const close=1-ramp(300,1180,w);
  for(const p of dust){
    const x=(p.x+12*Math.sin(.165*t+p.phase)+t*(.9+3.1*p.rate)+2360)%2360;
    const y=((p.y+8*Math.cos(.26*t+p.phase)-t*(1.9+3.5*p.rate))%1640+1640)%1640;
    const dx=(x-cx)*(1+.12*p.d),dy=(y-cy)*(1+.12*p.d);
    if(Math.abs(dx)>.55*w||Math.abs(dy)>.31*w)continue;
    const path=y-.49*x;
    const beam=Math.exp(-(((path-274)/322)**2))*(.53+.47*Math.sin(.013*path+.18*t)**2);
    const glint=(.63+.37*Math.sin(t*(.36+.44*p.rate)+p.phase));
    const alpha=(.11+.88*beam)*(.26+.82*p.power)*glint*(1-f*.58)*(1-close*.7);
    const r=(2.1+2.7*p.d+9*p.d**9+4*f)*Math.sqrt(w/2000);
    overlay(mote,alpha*light*(p.d>.88?.49:1),cx+dx-r,cy+dy-r,2*r,2*r);
  }
}
function roomFrame(now){
  const age=now-startedAt, t=reduced.matches?8:now-playedAt;
  const [baseX,baseY,span]=pose(now),f=rack(now);
  // The same continuing, very small drift passes through all four poses.
  const drift=reduced.matches?0:1;
  const w=span*(1+drift*(.0038*Math.sin(.29*t)-.0022*Math.cos(.153*t)));
  const x=baseX+w*drift*(.0028*Math.sin(.33*t)+.0015*Math.sin(.193*t));
  const y=baseY+w*drift*(.0018*Math.cos(.285*t)+.0007*Math.sin(.627*t));
  const z=film.width/w;
  ctx.setTransform(z,0,0,z,film.width*.5-z*x,film.height*.5-z*y);
  const adapt=ramp(1.12,5,t), sunlight=ramp(.42,2.33,t)*(1-ramp(2.36,5,t));
  // Near the dial only the detailed plate fills the frame. Elsewhere use
  // the painted opening and prepared focus levels, no live full-page blur.
  ctx.globalCompositeOperation='source-over';
  const soft=ramp(.01,.92,f);
  overlay(tex.room,1);
  overlay(tex.softRoom,soft);
  overlay(tex.dim,1-adapt);
  shelf(w,f,t);
  if(w>360){
    const air=ramp(360,980,w);
    ctx.globalCompositeOperation='multiply';
    overlay(tex.bough,.144*air, -110+40*Math.sin(.23*t),-140+16*Math.cos(.37*t),2590,1880);
    overlay(tex.bough2,.143*air,-95+26*Math.cos(.32*t),-70+13*Math.sin(.43*t),2570,1830);
    ctx.globalCompositeOperation='screen';
    overlay(tex.rays,air*(.11+.38*sunlight+.038*Math.cos(t*.56)+.03*Math.sin(t*.288)));
  }
  ctx.globalCompositeOperation='lighter';
  if(!reduced.matches)motes(t,x,y,w,f,1.25+.8*sunlight);
  ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
}
const sin=Math.sin,cos=Math.cos;
function glow(x,y,r,rgb,a,ry=r){
 ctx.save();ctx.translate(x,y);ctx.scale(r,ry);let g=ctx.createRadialGradient(0,0,0,0,0,1);
 g.addColorStop(0,`rgba(${rgb},${a})`);g.addColorStop(.4,`rgba(${rgb},${a*.43})`);g.addColorStop(1,`rgba(${rgb},0)`);ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
}
function park(t,u,soft,pan=0){
 const d=reduced.matches?0:1,w=2270*Math.pow(925/2270,u)*(1+.002*d*sin(t*.4));
 const x=w/2+lerp(36,238,u)+pan*1050+d*4*sin(.32*t), y=lerp(815,962,u)+42*sin(u*Math.PI)+d*3*cos(.33*t),z=film.width/w;
 ctx.setTransform(z,0,0,z,film.width*.5-z*x,film.height*.5-z*y);
 overlay(tex.grove,1);overlay(tex.haze,soft);ctx.globalAlpha=1;
 ctx.globalCompositeOperation='screen';
 glow(516,420,920,'255,212,139',.41+.04*sin(.54*t));
 glow(846+90*sin(t*.24),816,790,'255,223,171',.14,146);
 glow(1570,1190,510,'255,218,141',.17+.05*cos(t*.62),230);
 // Soft shafts from gaps in the canopy. Feather across and along the beam.
 for(let i=0;i<5;i++){
  ctx.save();ctx.translate([77,246,287,535,573][i]+12*sin(t*.25+i),240);ctx.rotate(-.56-.033*i+.009*sin(t*.37+i));
  glow(0,400,[94,43,123,33,68][i],'255,229,162',.12+.05*sin(.52*t+i),840);ctx.restore();
 }
 for(let i=1;i<72;i++){
  const a=sin(i*355.3+t*.59),mx=171+((i*149)%1150)+37*sin(i+.16*t),my=375+(i*157)%650+30*cos(.24*t+i*14);
  if(a>.08)glow(mx,my,2+i%4,'255,244,197',.77*a*a);
 }
 for(const [a,b] of [[552,1218],[780,1161],[463,1136],[1005,1137],[887,1040],[481,895],[1362,1299],[1106,1228],[711,1310],[374,1040]]){
  let intensity=Math.max(0,cos(a+t*.96))**8;
  glow(a,b,13,'255,239,177',intensity*.65,8);glow(a,b,4,'255,255,242',intensity,3);
 }
 ctx.globalCompositeOperation='source-over';
}
const W=1600,H=900;
function screen(){ctx.setTransform(film.width/W,0,0,film.height/H,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over'}
function landscape(t,age){
 const d=reduced.matches?0:1, pan=scene===1?ramp(1.35,7.6,age):1;
 const lift=scene===1?0:scene===2?ramp(0,2.25,age):1;
 const down=scene===3?ramp(.15,4.7,age):0, finder=lift*(1-down);
 const span=lerp(1900,1730,pan)-615*finder+276*down;
 const x=lerp(970,1280,pan)-581*finder-246*down+d*(4*sin(t*.71)+finder*3*sin(t*1.6));
 const y=lerp(806,829,pan)-19*finder+244*down+d*3*cos(t*.62)+39*sin(down*pi);
 const z=film.width/span;ctx.setTransform(z,0,0,z,film.width/2-z*x,film.height/2-z*y);
 overlay(tex.bank,1);overlay(tex.bankSoft,.18+.66*finder+.23*(1-pan));ctx.globalAlpha=1;
 ctx.globalCompositeOperation='screen';glow(1030,590,466,'255,199,124',.48+.034*cos(t*.52));glow(1030,590,131,'255,248,184',.52);
 for(let i=0;i<32;i++){
  const a=sin(i*11+t*.86);if(a>0)glow(170+i*29,1055+i*133%418,15+(i%5)*8,'255,223,174',.38*a*a,2.9);
 }
 ctx.globalCompositeOperation='source-over';
 const focus=scene===1?0:scene===2?.71*ramp(1.74,2.84,age)-.47*ramp(3.19,3.83,age)+.76*ramp(4.09,5.27,age):1;
 const breath=1+.003*d*sin(t*1.78),w=1730,h=1202*breath,gy=1592-h;
 const character=(img,a)=>overlay(img,a,40,gy,w,h);
 // Tint only the silhouette; keep the river and mist running.
 if(page && !tex.silhouette){
  const mask=document.createElement('canvas');mask.width=1180;mask.height=820;
  const brush=mask.getContext('2d');brush.drawImage(tex.girl,0,0,1180,820);
  brush.globalCompositeOperation='source-in';brush.fillStyle='#211c34';brush.fillRect(0,0,1180,820);
  tex.silhouette=mask;
 }
 // Replace a plate rather than stacking three opaque silhouettes.
 if(focus<.45){character(tex.lost,1-focus/.45);character(tex.girlSoft,focus/.45)}
 else {character(tex.girlSoft,(1-focus)/.55);character(tex.girl,(focus-.45)/.55)}
 if(page){
  const mix=reduced.matches?1:ramp(0,.72,age-lineStart);
  character(tex.silhouette,.24*(page===1?mix:1-mix));
 }
 ctx.globalAlpha=1;ctx.globalCompositeOperation='screen';
 glow(1072,685,360,'255,203,136',.21);glow(582+sin(t*.19)*131,1250,625,'255,231,211',.15,105);
 overlay(tex.mist,.32+.1*sin(t*.27),-200+121*sin(t*.13),340,2730,1350);
 overlay(tex.mist,.17,-225-108*sin(t*.21),454,2900,1120);
 screen();if(scene>1)viewfinder(age,focus,down);
}
const pi=Math.PI;
function viewfinder(age,f,down){
 const up=scene===2?ramp(0,1.98,age):1,leave=scene===3?ramp(.21,3.45,age):0;
 let v=1-up+leave;if(v>=1)return;
 ctx.save();ctx.translate(800,450+1080*v);ctx.rotate(-.07*v);ctx.translate(-800,-450);
 const edge=ctx.createRadialGradient(800,400,230,800,400,870);edge.addColorStop(0,'#25212800');edge.addColorStop(.7,'#221b2312');edge.addColorStop(1,'#0e11194d');ctx.fillStyle=edge;ctx.fillRect(0,0,W,H);
 ctx.fillStyle='#141419';ctx.beginPath();ctx.rect(-150,-36,1900,1000);ctx.roundRect(45,42,1510,794,38);ctx.fill('evenodd');
 ctx.fillStyle='#ffffff0a';for(let i=44;i<834;i+=4)ctx.fillRect(48,i,1504,1);
 ctx.globalAlpha=ramp(.55,1.93,up*1.98)*(1-ramp(0,.68,leave));
 const white='#fbfaf1';ctx.strokeStyle='#fffaed52';ctx.lineWidth=1.5;ctx.beginPath();for(let x of [548,1052]){ctx.moveTo(x,43);ctx.lineTo(x,834)}for(let y of [307,571]){ctx.moveTo(46,y);ctx.lineTo(1554,y)}ctx.stroke();
 ctx.shadowColor='#161c26aa';ctx.shadowBlur=3;ctx.fillStyle=white;ctx.strokeStyle=white;ctx.lineWidth=3;
 function text(s,x,y,size=25){ctx.font=`500 ${size}px monospace`;ctx.fillText(s,x,y)}
 text('M',83,103,34);text('RAW',145,101);text('3:2',232,101);text('AF-S',88,798);text('1/250',460,880);text('F2.8',685,880);text('±0.0',890,880);text('ISO  100',1100,880);
 ctx.strokeRect(1370,81,48,21);ctx.fillRect(1419,87,5,9);for(let i=0;i<3;i++)ctx.fillRect(1375+i*10,86,8,11);
 const fix=f>.986;ctx.strokeStyle=fix?'#aaf385':white;ctx.lineWidth=3.5;
 const cx=step===10?449:735,cy=step===10?357:322,r=133-48*f;
 for(let k of [-1,1])for(let l of [-1,1]){ctx.beginPath();ctx.moveTo(cx+k*(r-31),cy+l*r);ctx.lineTo(cx+k*r,cy+l*r);ctx.lineTo(cx+k*r,cy+l*(r-31));ctx.stroke()}
 if(fix){ctx.fillStyle=ctx.strokeStyle;ctx.beginPath();ctx.arc(198,789,8,0,2*pi);ctx.fill()}
 ctx.restore();
}
function riverFrame(now){
 const age=reduced.matches?12:now-turn,t=reduced.matches?8:now-entry;
 const move=scene===0?0:scene===1?ramp(1.35,7.6,age):1;
 if(move<.5)park(t,1,.62*ramp(.11,.5,move),move);else landscape(t,age);
 screen();
 if(move>0&&move<1){
  // Pan behind a close, out-of-focus trunk, masking the join between paintings.
  const x=800+(0.5-move)*6600;
  const g=ctx.createLinearGradient(x-1570,200,x+1570,460);
  for(const [a,c] of [[0,'#33243d00'],[.11,'#372440a1'],[.18,'#2c233aff'],[.4,'#211d31ff'],[.69,'#34253aff'],[.82,'#452e40ff'],[.94,'#82605552'],[1,'#82605500']])g.addColorStop(a,c);
  ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
 }

 ambienceVolume=.28-.17*ramp(0,.6,age)*(scene===1?1-move:0)-.12*move;
}
function gardenFrame(now,scene,age,t){
 const fade=scene===0?0:scene===2?1:ramp(1.13,3.8,age);
 const veil=scene===1?.93*ramp(.36,2.52,age)*(1-ramp(2.52,5.98,age)):0;
 if(fade<1)roomFrame(now);
 if(fade>0){
  if(fade<1){ctx.save();ctx.resetTransform();snapshot.width=film.width;snapshot.height=film.height;snapshot.getContext('2d').drawImage(film,0,0);ctx.restore()}
  park(t,scene===2?smooth(clamp(age/6.6)):0,scene===1?1-ramp(2,5.48,age):0);
  ctx.resetTransform();if(fade<1){ctx.globalAlpha=1-fade;ctx.drawImage(snapshot,0,0);ctx.globalAlpha=1}
 }
 ctx.resetTransform();ctx.fillStyle=`rgba(255,239,207,${veil})`;ctx.fillRect(0,0,film.width,film.height);
 memory.style.opacity=scene?1-ramp(0,1.3,age):1;
}
const snapshot=document.createElement('canvas');
const order=['room','desk','clock','memory','park','bench','river','finder','friend'];
const lengths=[5,4,3.5,6.45,6,6.6,7.6,6.45,5.9];
const hints=['Рассмотреть стол','Взглянуть на часы','Выйти из дома','Перейти в парк','Приблизиться к скамейке','Повернуться к реке','Посмотреть в видоискатель','Опустить фотоаппарат'];
let step=0,scene=0,turn=sec(),entry=turn,ambienceVolume=.28,raf=0,closed=false;
playedAt=startedAt=turn;
const sources=new Set(), decoded={};
const levels={};
for(const [name,bytes] of Object.entries(buffers)){
 if(context)decoded[name]=context.decodeAudioData(bytes.slice(0)).catch(()=>null);
}
async function playClip(name,delay=0,loop=false){
 const index=step,buffer=await decoded[name];
 if(!buffer||closed||(!loop&&index!==step))return;
 const node=context.createBufferSource(), gain=context.createGain();
 node.buffer=buffer;node.loop=loop;node.connect(gain);gain.connect(master);
 levels[name]=gain.gain;gain.gain.value=loop?0:({wind:.52,laugh:.78,bag:.74,sigh:.85}[name]??1);
 sources.add(node);node.onended=()=>{sources.delete(node);node.disconnect();gain.disconnect()};
 node.start(context.currentTime+delay);
}
function volume(name,v){if(levels[name])levels[name].setTargetAtTime(v,context.currentTime,.033)}
function soundState(){
 sound.setAttribute('aria-pressed',String(enabled));
 sound.title=enabled?'Выключить звук':'Включить звук';sound.setAttribute('aria-label',sound.title);
}
const line=$('line'),article=line.querySelector('article'),speaker=line.querySelector('header span');
const dialogue=[
 ['Подруга',article.textContent],
 ['Героиня','Да тихо ты! Такая загадочная атмосфера выходит, золотой час! Еще какие-то 30 минут и вся магия фотографии исчезнет, встань назад!'],
 ['Подруга','Тоже мне, магия, у этой магии синие губы и онемевшие пальцы ног! Но, признаю, мистическая атмосфера здесь и правда есть - туман невероятен. Щелкай уже! Куда мне смотреть?']
];
const front=document.createTextNode(''),rest=document.createElement('span');
rest.style.visibility='hidden';article.replaceChildren(front,rest);
let page=0,copy='',visible=-1,skipped=false,times=[],finish=0,lineStart=0;
function beginLine(index){
 page=index;lineStart=sec()-turn;skipped=false;visible=-1;
 speaker.textContent=dialogue[index][0];copy=dialogue[index][1];
 article.setAttribute('aria-label',copy);
 let delay=index ? .62 : 1.6;
 times=Array.from(copy,ch=>{
  const at=delay;
  delay+=',!?'.includes(ch) ? .32 : ch===' ' ? .022 : .052;
  return at;
 });
 finish=delay+.28;
}
beginLine(0);
function renderLine(now){
 const t=reduced.matches?30:now-turn-(page?lineStart:5.9);
 if(t<0)return;
 line.hidden=false;
 const time=skipped?Math.max(t,finish+.5):t;
 const v=(key,n)=>line.style.setProperty('--'+key,n);
 v('mist',page?1:ramp(0,1.42,time));
 v('name',page?ramp(0,.5,time):ramp(.42,1.52,time));
 v('stroke',page?ramp(.1,.76,time):ramp(.65,1.93,time));
 const count=times.filter(a=>a<=time).length;
 if(count!==visible){
  front.data=copy.slice(0,count);rest.textContent=copy.slice(count);visible=count;
 }
 const done=time>=finish,last=page===dialogue.length-1;
 v('arrow',ramp(finish,finish+.47,time));v('bob',(reduced.matches?0:.19*sin((t-finish)*2.65))+'cqw');
 stage.dataset.phase=done?'complete':count?'typing':'intro';
 replay.hidden=true;
 advance.setAttribute('aria-label',done?(last?'Взять фотоаппарат':'Следующая реплика'):'Показать реплику целиком');
}
const shootNames=['camera','compose','wide','detail','portrait','review','rest'];
const shootHints=['Навести на подругу','Спустить затвор','Снять руки','Снять портрет','Посмотреть снимки','Вернуться к скамейке'];
const beats=[4.25,3.8,2.25,2,2.6,5.7,4.8];
let previous=null;
function shootNext(){
 if(step>=15){benchNext();return}
 previous=document.createElement('canvas');previous.width=film.width;previous.height=film.height;
 previous.getContext('2d').drawImage(film,0,0);
 turn=sec();step++;if(step===10)scene=2;stage.dataset.shot=shootNames[step-9];stage.dataset.phase='shoot';
 advance.setAttribute('aria-label',shootHints[step-9]||'Конец сцены');advance.hidden=false;
 if(step===15){advance.setAttribute('aria-label','Открыть историю');playClip('sigh',reduced.matches?0:3.1)}
 if(step===10)playClip('motorShort');
 if(step>=11&&step<=13)playClip('release'+(step-11));
 shootFrame(turn);
}
function wash(color,a){if(a<=0)return;screen();ctx.fillStyle=color;ctx.globalAlpha=clamp(a);ctx.fillRect(0,0,W,H);ctx.globalAlpha=1}
function dissolve(a){if(a<=0)return;screen();overlay(previous,a,0,0,W,H);ctx.globalAlpha=1}
function lensInsert(t,age){
 const q=ramp(.1,4.2,age),z=1+.22*q;
 screen();overlay(tex.parkSoft,1,-130,-170,1880,1306);wash('#422035',.21);
 ctx.translate(820+5*sin(t*.71)-85*q,478+3*cos(t*.62)-40*q);ctx.scale(z,z);
 overlay(tex.camera,1,-960,-607,1920,1334);
 ctx.globalCompositeOperation='screen';glow(-185,-314,670,'255,188,115',.34);
 glow(-29+74*q,99-91*q,115,'255,212,156',.26);glow(-29+74*q,99-91*q,11,'255,251,222',.75);
 screen();
}
// Square-pixel source coordinates. Keep the eyes, fingers and necklace on different axes.
const crops=[[0,185,2360],[520,551,671],[493,267,670]];
function photograph(index,x,y,w,h,scale=1){
 ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();ctx.translate(x+w/2,y+h/2);ctx.scale(scale,scale);
 const [sx,preferredY,sw]=crops[index],sh=sw*h/w;
 const sy=Math.min(preferredY,tex.printWide.naturalHeight-sh-1);
 ctx.translate(-w/2,-h/2);ctx.scale(w/sw,h/sh);ctx.translate(-sx,-sy);
 if(index===0){ctx.drawImage(tex.printWide,0,0);ctx.globalCompositeOperation='screen';glow(1030,580,545,'255,213,147',.44);glow(770,570,345,'255,190,157',.15)}
 else{
  ctx.drawImage(tex.bankSoft,0,0,2360,1640);ctx.drawImage(tex.girl,0,0);
  ctx.globalCompositeOperation='screen';glow(1040,480,330,'255,188,118',index===1?.34:.27);
  glow(565,800,230,'238,218,252',.19);if(index===1)glow(793,798,27,'255,241,172',.56);
 }
 ctx.restore();
}
function border(alpha){
 ctx.save();let g=ctx.createRadialGradient(800,450,235,800,450,930);g.addColorStop(0,'transparent');g.addColorStop(1,'#1c1029');ctx.fillStyle=g;ctx.globalAlpha=alpha;ctx.fillRect(0,0,W,H);ctx.restore();
}
function playback(t){
 screen();wash('#111117',1);
 const k=t<1.46?0:t<2.86?1:2;
 const frameTime=t-[0,1.46,2.86][k];
 const p=ramp(3.75,5.66,t);
 const w=1170-219*p,h=w/1.5;
 const x=(W-w)/2-179*p,y=58+65*p;
 photograph(k,x,y,w,h);ctx.strokeStyle='#d5ccba59';ctx.lineWidth=1.2;ctx.strokeRect(x,y,w,h);
 if(p>0){for(let i=0;i<3;i++){
  const xx=1134+(1-p)*510,yy=124+i*221;
  photograph(i,xx,yy,287,191);ctx.strokeStyle=i===2?'#efb282':'#d6ccc461';ctx.lineWidth=i===2?4:1;ctx.strokeRect(xx,yy,287,191);
 }}
 ctx.fillStyle='#eee8db';ctx.font='24px monospace';ctx.fillText('▶  100-000'+(k+1),x,y-19);ctx.fillText(''+(k+1)+' / 3',x+w-76,y-19);
 ctx.fillText('1/250    F2.8    ISO 100',x,y+h+40);ctx.fillText('01.06',x+w-73,y+h+40);
 if(!reduced.matches)wash('#100f15',.63*(1-ramp(0,.19,frameTime)));
}
function shootFrame(now){
 const still=reduced.matches,age=still?12:now-turn,t=still?8:now-entry,beat=step-9;
 screen();
 if(step===9){
  line.style.opacity=1-ramp(0,.86,age);line.hidden=age>=.86;
  lensInsert(t,age);dissolve(1-ramp(.48,2.08,age));
 }else if(step===10){
  const focus=ramp(1.62,2.78,age);
  photograph(0,0,0,W,H,1+.012*(1-focus));
  overlay(tex.bankSoft,.38*(1-focus),0,-125,W,1112);ctx.globalAlpha=1;
  viewfinder(age,focus,0);dissolve(1-ramp(.05,1.58,age));
 }else if(step<14){
  const k=step-11;
  photograph(k,0,0,W,H,1+.023*ramp(.28,beats[beat],age));border(.27);
  if(!still){
   dissolve(1-ramp(.035,.13,age));
   wash('#100e14',ramp(.015,.07,age)*(1-ramp(.14,.31,age)));
   wash('#fff2d6',.18*ramp(.15,.31,age)*(1-ramp(.31,.77,age)));
  }
 }else if(step===14){playback(age);dissolve(1-ramp(0,.59,age))}
 else{
  park(t,1-ramp(.2,4.8,age)*.26,.42*(1-ramp(.75,3.92,age)));screen();
  dissolve(1-ramp(.22,2.89,age));wash('#ffeacd',.31*ramp(.1,1.6,age)*(1-ramp(1.6,3.6,age)));
 }
 volume('garden',.16+.2*(step===15?ramp(0,4.8,age):0));
 advance.disabled=age<beats[beat];advance.style.opacity=ramp(beats[beat]-.3,beats[beat]+.33,age);
 if(step===15&&reduced.matches)advance.disabled=now-turn<1.4;
 if(!advance.disabled)previous=null;
}
function seat(t,u){const w=2270-745*u,z=film.width/w,x=1165+180*u+5*sin(.37*t),y=777-116*u+4*cos(.44*t);ctx.setTransform(z,0,0,z,film.width/2-z*x,film.height/2-z*y);ctx.drawImage(tex.seated,0,0);ctx.globalCompositeOperation='screen';glow(474,555,985,'255,201,146',.23+.055*sin(t*.71));glow(1532,350,525,'255,211,167',.10+.035*cos(t*.62));for(let i=1;i<44;i++){const m=sin(i*4.77+t*.7);if(m>0)glow(105+i*547%1792+28*sin(t*.36+i),156+i*131%1202+18*cos(i+t*.42),2+i%4,'255,234,180',.58*m*m)}ctx.globalCompositeOperation='source-over'}
function lcd(k,t){ctx.setTransform(film.width/1600,0,0,film.height/900,0,0);ctx.fillStyle='#111117';ctx.fillRect(0,0,1600,900);photograph(k,246,74,1104,736);ctx.lineWidth=1.5;ctx.strokeStyle='#e6d9bb60';ctx.strokeRect(246,74,1104,736);ctx.fillStyle='#eee8db';ctx.font='27px monospace';ctx.fillText('▶ 100-000'+(k+1),246,52);ctx.fillText((k+1)+' / 3',1269,52);ctx.fillText('1/250    F2.8    ISO 100',246,854);ctx.fillText('01.06',1269,854);ctx.fillStyle='#f6ede0';ctx.font='bold 22px Georgia';ctx.fillText('SONY',765,855);for(let i=0;i<3;i++){let y=291+i*114;photograph(i,1394,y,135,90);ctx.lineWidth=k===i?4:1;ctx.strokeStyle=k===i?'#f4af79':'#ddd6';ctx.strokeRect(1394,y,135,90)}glow(270,115,525,'255,222,191',.065+.02*sin(t*.7))}
function blend(a,fn){ctx.save();ctx.globalAlpha=a;fn();ctx.restore()}
function benchFrame(now){
 const index=step-16,age=now-turn,t=reduced.matches?0:now-entry,u=reduced.matches?9:age;
 screen();
 if(!index)park(t,.74,0);
 if(index===1){const mix=ramp(1.05,3.35,u);if(mix<1)park(t,.74,0);if(mix)blend(mix,()=>seat(t,ramp(1.8,6.45,u)));ctx.setTransform(film.width/1600,0,0,film.height/900,0,0);ctx.fillStyle=`rgba(255,215,164,${.21*Math.sin(mix*Math.PI)})`;ctx.fillRect(0,0,1600,900)}
 if(index===2){let mix=ramp(.72,2.24,u);if(mix<1)seat(t,1);if(mix)blend(mix,()=>lcd(0,t))}
 if(index===3||index===4){lcd(index-2,t);ctx.fillStyle=`rgba(12,9,20,${.65*(1-ramp(0,.23,u))})`;ctx.fillRect(0,0,1600,900)}
 if(index===5){let mix=ramp(0,1.85,u);if(mix<1)lcd(2,t);blend(mix,()=>seat(t,.36*(1-ramp(0,4.2,u))))}
 const duration=(reduced.matches?[.25,1.25,.8,.25,.25,.4]:[1.85,6.45,2.45,.42,.42,4.2])[index];
 volume('garden',.33);
 advance.disabled=age<duration;advance.style.opacity=ramp(duration-.2,duration+.2,age);
 if(index===5&&!advance.disabled)replay.hidden=false;
}
function benchNext(){
 if(step===21){go('splash');return}
 step++;const index=step-16;turn=sec();
 stage.dataset.shot=['story','seated','photo1','photo2','photo3','return'][index];
 $('story').classList.toggle('up',index===0);
 $('story').querySelector('section').setAttribute('aria-hidden',String(index!==0));
 advance.setAttribute('aria-label',['Опустить телефон','Посмотреть снимки','Следующий снимок','Следующий снимок','Вернуться к скамейке','В меню'][index]);
 advance.hidden=index===5;
 if(index===1){playClip('wind');playClip('laugh')}
 if(index===2)playClip('bag');
 benchFrame(turn);
}
function draw(now){
 if(step>=16){benchFrame(now);return}
 if(step>8){shootFrame(now);return}
 const age=reduced.matches?12:now-turn,t=reduced.matches?8:now-entry;
 if(step<4)roomFrame(now);
 else if(step<6)gardenFrame(now,step-3,age,t);
 else riverFrame(now);
 const outside=step<4?0:step===4?ramp(0,4,age):1;
 volume('street',(1-outside)*(.35+.65*ramp(0,2.2,now-playedAt))*(1-.33*(1-ramp(300,820,pose(now)[2]))));
 volume('garden',outside*(step===4?.59:step===5?.59-.31*ramp(1,6.6,age):ambienceVolume));
 const end=lengths[step];advance.disabled=age<end;advance.style.opacity=ramp(end-.35,end+.45,age);
 if(step===8&&age>=end)renderLine(now);
}
function next(){
 if(advance.disabled||closed)return;
 if(step>8){shootNext();return}
 if(step===8){
  if(stage.dataset.phase!=='complete')skipped=true;
  else if(page+1<dialogue.length)beginLine(page+1);
  else {shootNext();return}
  draw(sec());
  return;
 }
 const now=sec();turn=now;step++;stage.dataset.shot=order[step];
 if(step<4){origin=pose(now);pullFrom=rack(now);current++;startedAt=now;memory.hidden=step!==3}
 if(step===4){entry=now;stage.classList.add('outdoors');playClip('garden',0,true)}
 if(step===5)memory.hidden=true;
 if(step>=6)scene=step-5;
 const cue=[null,'pack','zip','leave',null,null,'taps','motor'][step];
 if(cue)playClip(cue,reduced.matches?0:([0,.68,3.04,.42][step]||0));
 advance.hidden=false;advance.setAttribute('aria-label',hints[step]||'Конец демо');draw(now);
}
function frame(stamp){
 if(closed)return;
 raf=requestAnimationFrame(frame);
 if(pausedAt||document.hidden||(!advance.disabled&&stamp-previousFrame<31))return;
 previousFrame=stamp;draw(sec());
}
function visibility(){
 if(document.hidden){pausedAt=sec();context?.suspend()}
 else if(pausedAt){const dt=sec()-pausedAt;turn+=dt;entry+=dt;startedAt+=dt;playedAt+=dt;pausedAt=0;context?.resume()}
}
function key(e){
 if(e.altKey||e.metaKey||e.ctrlKey||e.repeat)return;
 if(e.code==='KeyM')sound.click();
 if(['KeyR','Escape'].includes(e.code))go('splash');
 if(['Space','Enter','ArrowRight'].includes(e.code)){
  if(e.code!=='ArrowRight'&&[sound,replay].includes(e.target)&&e.target.matches(':focus-visible'))return;
  e.preventDefault();next();
 }
}
const observer=new ResizeObserver(()=>{resize();draw(pausedAt||sec())});observer.observe(stage);
advance.hidden=false;advance.setAttribute('aria-label',hints[0]);advance.onclick=next;
sound.onclick=()=>{toggle();soundState()};replay.onclick=()=>go('splash');soundState();
document.addEventListener('keydown',key);document.addEventListener('visibilitychange',visibility);
resize();playClip('street',0,true);draw(turn);raf=requestAnimationFrame(frame);
return ()=>{
 closed=true;observer.disconnect();cancelAnimationFrame(raf);
 for(const source of sources)source.stop();
 document.removeEventListener('keydown',key);document.removeEventListener('visibilitychange',visibility);
};
}
