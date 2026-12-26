'use strict';
const $=s=>document.querySelector(s),$$=s=>Array.from(document.querySelectorAll(s));
const host=window.webkit?.messageHandlers?.pet || window.followMiaoHost;
const send=(type,data)=>host?.postMessage({type,data});
const icons={
  arrow:'M4 3 21 13 13.5 14.5 10 21Z',
  film:'M5 3H19Q21 3 21 5V19Q21 21 19 21H5Q3 21 3 19V5Q3 3 5 3 M3 8H21 M8 3 10 8 M14 3 16 8 M10 12 15 14.5 10 17Z',
  tune:'M4 7H9 M15 7H20 M4 17H13 M19 17H20 M15 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M19 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  full:'M3 9V4H9 M15 4H21V9 M21 15V20H15 M9 20H3V15',
  exit:'M3 9H9V4 M15 4V9H21 M21 15H15V20 M9 20V15H3',
  click:'M5 9A7 7 0 0 1 19 9V15A7 7 0 0 1 5 15Z M5 11H19 M12 2V11 M9 6V8',
  shake:'M8 6 2 12 8 18 M16 6 22 12 16 18 M3 12H21',
  prev:'M5 5V19 M18 5 8 12 18 19Z',next:'M19 5V19 M6 5 16 12 6 19Z',
  pause:'M9 6V18 M15 6V18',start:'M7 4 20 12 7 20Z',
  down:'M12 3V21 M5 14 12 21 19 14',download:'M12 3V15 M7 10 12 15 17 10 M4 15V19Q4 21 6 21H18Q20 21 20 19V15'
};
function icon(k){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',icons[k]);
  if(['next','prev','start'].includes(k))path.setAttribute('fill','currentColor');
  if(k==='pause')path.setAttribute('style','stroke-width:3.5');
  svg.append(path);return svg;
}
$$('[data-icon]').forEach(el=>el.prepend(icon(el.dataset.icon)));
function swap(el,key,label){
  el.replaceChildren(icon(key));el.title=label;el.setAttribute('aria-label',label)
}
function mark(el,b,attr='pressed'){el.setAttribute('aria-'+attr,String(b))}
function button(parent,label,fn,text=''){
  const el=document.createElement('button');el.textContent=text;el.setAttribute('aria-label',label);
  el.onclick=fn;parent.append(el);return el;
}
const defaults={coat:0,scale:100,rate:100,prints:false,reduce:matchMedia('(prefers-reduced-motion: reduce)').matches};
let prefs={...defaults},enabled=false;
function clean(raw={}){
  prefs={...defaults};
  if(Number.isInteger(raw.coat)&&coats[raw.coat])prefs.coat=raw.coat;
  for(const a of ['prints','reduce'])if(typeof raw[a]==='boolean')prefs[a]=raw[a];
  for(const a of ['scale','rate'])if(Number.isFinite(raw[a]))prefs[a]=clamp(raw[a],a==='rate'?50:65,160);
}
if(!host)try{clean(JSON.parse(localStorage.getItem('tail.v1')||'{}')||{})}catch{}
function save(){
  if(host)send('prefs',prefs);
  else try{localStorage.setItem('tail.v1',JSON.stringify(prefs))}catch{}
}
let noticeTimer;
function notify(msg){
  clearTimeout(noticeTimer);$('#notice').textContent=msg;$('#notice').hidden=false;
  noticeTimer=setTimeout(()=>$('#notice').hidden=true,2100);
}
function settings(){
  for(const id of ['rate','scale']){
    $('#'+id).value=prefs[id];$('#'+id+'Out').textContent=prefs[id]+'%';
  }
  for(const id of ['reduce','prints'])mark($('#'+id),prefs[id],'checked');
  mark($('#desktop'),enabled,'checked');
}
function dismiss(){ $('#typing').value='';$('#settings').hidden=true;mark($('#gear'),false,'expanded') }
$('#gear').onclick=()=>{
  if(!$('#settings').hidden)return dismiss();
  $('#settings').hidden=false;mark($('#gear'),true,'expanded');$('#settings').focus();
  send('startupStatus',true);
};
document.addEventListener('pointerdown',ev=>{if(!ev.target.closest('#settings,#gear'))dismiss()});
for(const id of ['scale','rate'])$('#'+id).oninput=e=>{prefs[id]=+e.target.value;settings();save()};
for(const id of ['reduce','prints'])$('#'+id).onclick=()=>{
  prefs[id]=!prefs[id];if(id==='reduce')setPlaying(false);settings();save()
};
$('#reset').onclick=()=>{clean();refresh();save()};
$('#desktop').hidden=!host;$('#nativeHelp').hidden=!host;
$('#desktop').onclick=()=>send('enable',!enabled);
$('#dot').hidden=!host;
$('#dot').onclick=()=>send('dot',$('#dot').getAttribute('aria-checked')!=='true');
// Only the native host knows if login is enabled. Never persist a second
// copy in page preferences, or change the login item while resetting them.
const startup=$('#startup'), startupHint=$('#startupHint');
window.receiveStartup=state=>{
  if(!host)return;
  const hints={
    on:'登录后在后台运行，不打开互动窗口。',
    off:'开启后，登录时只在后台运行。',
    moved:'启动项指向其他位置。关闭再开启可改用当前版本。',
    approval:'等待系统允许。点开关可管理登录项。',
    conflict:'已有同名启动项，跟屁喵不会覆盖它。',
    unavailable:'暂时无法读取登录项，请稍后再试。'
  };
  if(!Object.hasOwn(hints,state))state='unavailable';
  startup.hidden=startupHint.hidden=false;
  startup.disabled=state==='conflict'||state==='unavailable';
  mark(startup,state==='on'||state==='moved','checked');
  startupHint.textContent=hints[state];
};
startup.onclick=()=>{
  if(!host||startup.disabled)return;
  startup.disabled=true;
  send('startup',startup.getAttribute('aria-checked')!=='true');
};
window.receivePrefs=(obj,on,dot)=>{
  clean(obj);enabled=!!on;mark($('#dot'),dot,'checked');$('#dot').disabled=!enabled;refresh();
};
$('#full').hidden=!!host||!document.fullscreenEnabled;
$('#full').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
  catch{notify('当前浏览器无法切换全屏')}
};
document.addEventListener('fullscreenchange',()=>swap($('#full'),document.fullscreenElement?'exit':'full',document.fullscreenElement?'退出全屏':'全屏'));

// An actual bitmap is only allocated at the device resolution of each viewport.
function target(canvas){
  let d=min(2.5,window.devicePixelRatio||1),w=canvas.clientWidth,h=canvas.clientHeight;
  if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){
    canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);
  }
  const c=canvas.getContext('2d');c.setTransform(d,0,0,d,0,0);return [c,w,h];
}
function mini(el,pose,n=180){
  let canvas=el.querySelector('canvas');
  if(!canvas){canvas=document.createElement('canvas');canvas.setAttribute('aria-hidden','true');el.prepend(canvas)}
  canvas.width=n;canvas.height=n;
  const ctx=canvas.getContext('2d');
  cat(ctx,{coat:prefs.coat,x:n*.5,y:n*.535,unit:n/(pose.avatar?100:136),...pose});
}
const dock=[
  ['run','追逐',.72,7],['left','左键',.46],['right','右键',.46],['both','中键',.42],
  ['drag','拖动',.49,6],['sit','坐下',.18,7],['meow','喵呜',.35],
  ['curious','歪头',.27],['stretch','伸懒腰',.47],['sleep','休息',.44]
];
const hints=['移动鼠标','左键 · 猫的左爪','右键 · 猫的右爪','点中键','按住左键拖动，或拖动毛线球','坐下','喵呜','晃动鼠标','伸懒腰','静止一会儿'];
const presets={walk:[.22,2],run:[.76,2],nap:[.62,0],curious:[.23,0],wake:[.5,0]};
const coatsUI=coats.map((item,i)=>{
  const b=button($('#coats'),item.name,()=>{
    prefs.coat=i;refresh();save();if(!onSheet)perform('meow');
  });
  mini(b,{avatar:true,coat:i},120);return b
});
const dockUI=dock.map(([id,text],i)=>{
  const b=button($('#dock'),text,()=>perform(id),text);b.title=hints[i];return b
});
const grids=clips.map(({id,title})=>button($('#actions'),title,()=>select(id),title));
function refresh(){
  settings();
  coatsUI.forEach((b,i)=>mark(b,prefs.coat===i));
  dockUI.forEach((b,i)=>mini(b,{id:dock[i][0],t:dock[i][2],dir:dock[i][3]||0}));
  grids.forEach((b,i)=>{let id=clips[i].id,[t,dir]=presets[id]||[.42,0];mini(b,{id,t,dir})});
  if(onSheet)frames();
}
// Playground. The hero only shrinks to cursor size on deliberate pointer motion.
const canvas=$('#field'), toy=$('#toy');
let onSheet=false,friend,now=0,W=0,H=0,homeX=0,homeY=0,height=0,top=0,bottom=0;
let intro=true,hero=true,first=null,playback='',until=0,actAt=0,ball,grab=null,aimAtBall=false,footprints=[],lastPrint=null,locked=0,bump=0;
let lastActive='',screenData,small=false,stageD=180,petD=100;
function layout(){
  if(onSheet){sheetData=target($('#preview'));small=innerWidth<=740;return}
  screenData=target(canvas);
  const [,w,h]=screenData;
  W=w;H=h;small=matchMedia('(max-width:740px),(max-height:540px)').matches;
  top=$('header').offsetHeight+(W<=960&&H>540?47:0);
  bottom=$('.dockArea').getBoundingClientRect().top;
  height=max(80,bottom-top);homeX=W*.488;homeY=top+height*.52;
  stageD=min(W*(small?.34:.195),height*.45,240);
  let r=clamp(stageD*.117,15,32);
  ball={x:W*(small?.81:.745),y:homeY+height*.186,r,angle:0,vx:0,vy:0};
  toy.style.width=toy.style.height=r*2.46+'px';

  if(hero){friend=new Follower(homeX,homeY);petD=stageD}
  else point(clamp(friend.px,0,W),clamp(friend.py,top,bottom));
  placeBall();footprints=[];
}
function placeBall(){
  const {x,y,r}=ball;
  toy.style.left=x+'px';toy.style.top=y+'px';

}
function point(x,y){
  let d=min(clamp(stageD*.395,54,90)*prefs.scale/100,height*.65,W*.44);
  friend.follow(x,y,d,[0,0,W,H],!grab&&!prefs.reduce);
}
function perform(id){
  hero=true;intro=false;aimAtBall=false;first=null;friend.drop();friend.hit=null;friend.pending.length=0;friend.following=false;
  playback=id;actAt=now;
  until=now+(id==='run'?3.4:id==='sleep'?5:clipMap[id].duration+.26);
  locked=now+.24;friend.action='';friend.quiet=0;friend.row=[];
  friend.px=friend.tx=homeX;friend.py=friend.ty=homeY;
  if(id!=='run')friend.actionFor(id);
  dockUI.forEach((b,i)=>mark(b,dock[i][0]===id))
}
function clearPlayback(){if(playback)lastActive='';playback=''}
function go(x,y){
  intro=false;hero=false;clearPlayback();aimAtBall=false;
  point(x,y);
}
canvas.addEventListener('pointermove',e=>{
  if(!friend.held&&(now<locked||!$('#settings').hidden))return;
  if(hero){
    if(!first){first=[e.clientX,e.clientY];return}
    if(Math.hypot(e.clientX-first[0],e.clientY-first[1])<(playback?24:5))return;
  }
  go(e.clientX,e.clientY)
});
function beginPointer(e){
  e.preventDefault();go(e.clientX,e.clientY);
  e.currentTarget.setPointerCapture(e.pointerId);
  friend.press(e.clientX,e.clientY,[1,3,2][e.button]||1);
}
canvas.onpointerdown=beginPointer;
function endPointer(e){
  if(!friend.held)return;
  // A short drag can deliver down, move and up between two animation
  // frames. Always consume the final event and retire its pending tap.
  const x=clamp(e.clientX,0,W),y=clamp(e.clientY,0,H);
  point(x,y);friend.release(x,y,petD)
}
canvas.onpointerup=endPointer;
canvas.onpointercancel=canvas.onlostpointercapture=()=>friend?.drop();
canvas.oncontextmenu=e=>e.preventDefault();canvas.onauxclick=e=>e.preventDefault();
function catchBall(){
  intro=false;hero=false;clearPlayback();aimAtBall=true;
  let d=min(clamp(stageD*.395,54,90)*prefs.scale/100,height*.65,W*.44);
  let side=friend.x<ball.x?-1:1;
  if(ball.x<ball.r+d)side=1;
  if(ball.x>W-ball.r-d)side=-1;
  let x=clamp(ball.x+side*(ball.r+d*.355),d*.55,W-d*.55);
  let y=clamp(ball.y-d*.36,top+d*.43,bottom-d*.45);
  friend.aim(ball.x,ball.y,x,y,d,false)
}
toy.onpointerdown=e=>{
  if(e.button!==0)return;
  beginPointer(e);
  grab={dx:ball.x-e.clientX,dy:ball.y-e.clientY,id:e.pointerId,dist:0,last:e.timeStamp};
  ball.vx=ball.vy=0;friend.action=''
};
toy.onpointermove=e=>{
  if(!grab||e.pointerId!==grab.id)return;
  let {r,x,y}=ball;
  ball.x=clamp(e.clientX+grab.dx,r+7,W-r-7);
  ball.y=clamp(e.clientY+grab.dy,top+r,bottom-r);
  const sec=clamp((e.timeStamp-grab.last)/1000,.012,.12);
  grab.dist+=Math.hypot(x-ball.x,y-ball.y);grab.last=e.timeStamp;
  ball.vx=clamp((ball.x-x)/sec,-950,950);ball.vy=clamp((ball.y-y)/sec,-840,840);
  ball.angle+=(ball.x-x)/r;go(e.clientX,e.clientY);placeBall()
};
function release(e){
  if(!grab||e.pointerId!==grab.id)return;
  if(grab.dist<5){ball.vx=ball.x>W*.5?-850:850;ball.vy=-390}
  else if(e.timeStamp-grab.last>90)ball.vx=ball.vy=0;
  if(e.type==='pointerup')endPointer(e);else friend.drop();
  grab=null;locked=now+.22;catchBall()
}
toy.onpointerup=toy.onpointercancel=toy.onlostpointercapture=release;
toy.onclick=e=>{
  if(e.detail===0){ball.vx=ball.x>W*.5?-850:850;ball.vy=-390;catchBall()}
};
function moveBall(dt){
  if(!grab&&(abs(ball.vx)+abs(ball.vy)>2)){
    const {r}=ball;
    if(prefs.reduce)ball.vx=ball.vy=0;
    ball.angle+=ball.vx*dt/r;ball.x+=ball.vx*dt;ball.y+=ball.vy*dt;
    let xMin=r+7;
    if(ball.x<xMin||ball.x>W-r-7){ball.vx*=-.71;ball.x=clamp(ball.x,xMin,W-r-7)}
    if(ball.y<top+r||ball.y>bottom-r){ball.vy*=-.65;ball.y=clamp(ball.y,top+r,bottom-r)}
    ball.vx*=Math.exp(-2.75*dt);ball.vy*=Math.exp(-2.75*dt);
    if(aimAtBall)catchBall();placeBall()
  }
}
function drawYarnBall(c,ball,width){
  const {x,y,r,angle}=ball,{at,back,e,l}=pen(c);
  at(x,y,0,r/30);e('#4D27191A',6,27,37,5);
  // The loose end tucks behind the ball as it approaches the edge.
  const side=1-2*ease((x-width+4.1*r)/(1.6*r));
  at(0,0,0,abs(side)<.001?.001:side,1);
  l('#FCFCFA',8.5,13,23,[29,42,55,12,61,26],[64,39,40,31,54,26],[68,21,71,34,82,30]);
  l('#EEB22D',3.3,13,23,[29,42,55,12,61,26],[64,39,40,31,54,26],[68,21,71,34,82,30]);
  back();e(paper,0,0,34);
  yarn(c,0,0,30,angle);
  back();
}
function stage(dt){
  const [c]=screenData;
  c.clearRect(0,0,W,H);c.lineCap=c.lineJoin='round';
  moveBall(dt);
  if(playback&&now>until){
    if(playback==='run'){friend.tx=friend.px=homeX;friend.ty=friend.py=homeY}
    clearPlayback();
  }
  const chase=playback==='run';
  const targetD=hero&&!chase?stageD:clamp(stageD*.395,54,90);
  let goal=min(targetD*prefs.scale/100,height*.65,W*.44);
  petD=mix(petD,goal,prefs.reduce||abs(petD-goal)<.07?1:1-Math.exp(-10*dt));
  if(chase){
    let k=(now-actAt)/3.4;
    let x=homeX+W*.315*sin(k*TAU*1.95),y=homeY+height*.23*sin(k*TAU*3);
    if(prefs.reduce){x=homeX;y=homeY}
    friend.aim(x,y,x,y,petD,false);
    pen(c).e(tomato,x,y,6);pen(c).e('#FF765647',x,y,12);
  }
  let pose=friend.step(dt,petD,prefs.rate/100,prefs.reduce,p=>{
    if(intro){
      friend.quiet=0;
      return {id:'sit',t:prefs.reduce?.14:now/3.7%1,look:prefs.reduce?0:sin(now*1.13)*.29,up:0}
    }
    if(p.id==='play'&&!hero){p.fx=false;p.dir=ball.x<friend.x?6:2}
    return p
  });
  if(aimAtBall&&!grab&&!friend.hit&&Math.hypot(ball.vx,ball.vy)<65&&Math.hypot(friend.x-friend.tx,friend.y-friend.ty)<petD*.3&&now>bump){
    friend.actionFor('play');bump=now+1;if(!grab)aimAtBall=false;
  }
  if(prefs.prints&&!prefs.reduce&&!intro){
    if(['walk','run'].includes(pose.id)){
      const side=footprints.length%2?1:-1;
      if(!lastPrint||Math.hypot(friend.x-lastPrint.x,friend.y-lastPrint.y)>petD*.39){
        const [dx,dy]=Array.isArray(pose.dir)?pose.dir:dirs[pose.dir];
        lastPrint={x:friend.x,y:friend.y};
        footprints.push({x:friend.x+dy*side*petD*.09,y:friend.y+petD*.28-dx*side*petD*.09,r:Math.atan2(dx,-dy),born:now})
      }
    }else lastPrint=null;
    footprints=footprints.filter(p=>now-p.born<1.22);
    for(const pt of footprints){
      c.globalAlpha=clamp(1-(now-pt.born)/1.22)*.45;
      pawPrint(c,pt.x,pt.y,clamp(petD*.155,9,24),pt.r,'#C1C1BF');
    }
    c.globalAlpha=1;
  }else footprints=[];
  const handling=grab||aimAtBall||pose.id==='play'||friend.action==='play';
  const active=playback||((grab?pose.strike?.grip:handling)?'drag':['walk','run'].includes(pose.id)?'run':pose.id);
  if(active!==lastActive){
    dockUI.forEach((b,i)=>mark(b,dock[i][0]===active));lastActive=active
  }
  // The toy follows the pointer independently, just like any draggable
  // item. It never changes the grip, input coordinates or reach.
  if(handling)drawYarnBall(c,ball,W);
  cat(c,{...pose,x:friend.x,y:friend.y,unit:petD/108,coat:prefs.coat});
  if(!handling)drawYarnBall(c,ball,W);
  toy.hidden=false
}
let clip=clipMap.walk,dir=2,playing=!prefs.reduce,fraction=0,speed=1,sheetData,index=-1;
let demoMixer=new PoseMixer(),demoCycle=0;
const dirsUI=[], strip=$('.strip');
for(const i of [5,4,3,6,-1,2,7,0,1]){
  if(i<0){$('#direction').append(document.createElement('i'));continue}
  const label=['向下','右下','向右','右上','向上','左上','向左','左下'][i];
  const b=button($('#direction'),label,()=>{dir=i;demoCycle++;frames()});
  b.title=label;let el=icon('down');el.style.transform='rotate('+(-45*i)+'deg)';b.append(el);dirsUI[i]=b
}
function setPlaying(flag){playing=flag;swap($('#pause'),flag?'pause':'start',flag?'暂停':'播放')}
function frame(n){
  n=(n+clip.frames)%clip.frames;
  if(n===index)return;
  if(index>=0&&strip.children[index])mark(strip.children[index],false,'current');
  index=n;
  $('#scrub').value=n;$('#counter').value=(n+1)+' / '+clip.frames;
  let selected=strip.children[n];mark(selected,true,'current');
  const left=selected.offsetLeft;
  if(n===0)strip.scrollLeft=0;
  else if(left<strip.scrollLeft||left+selected.offsetWidth>strip.scrollLeft+strip.clientWidth)
    strip.scrollLeft=left-strip.clientWidth*.34;
}
function seek(n){setPlaying(false);fraction=((n+clip.frames)%clip.frames)/clip.frames;frame(Math.round(fraction*clip.frames))}
function frames(){
  strip.replaceChildren();index=-1;
  for(let i=0;i<clip.frames;i++){
    const b=button(strip,'第 '+(i+1)+' 帧',()=>seek(i),String(i+1).padStart(2,'0'));
    mini(b,{id:clip.id,t:i/clip.frames,dir},144);
  }
  dirsUI.forEach((b,i)=>mark(b,i===dir));
  frame(Math.floor(fraction*clip.frames+.000001));
}
function select(id){
  clip=clipMap[id];fraction=0;demoCycle++;
  const hasDirection=['run','walk','left','right','both','sit','curious','dizzy','meow'].includes(id);
  const twoSides=['play','stretch','drag'].includes(id);
  $('#direction').hidden=!hasDirection&&!twoSides;
  dirsUI.forEach((b,i)=>{b.disabled=twoSides&&i!==2&&i!==6});
  if(twoSides)dir=6;
  else if(!['run','walk'].includes(id)&&dir!==0)dir=0;
  else if(['run','walk'].includes(id)&&dir===0)dir=2;
  $('#clipName').textContent=clip.title;
  $('#duration').textContent=clip.duration+' 秒';
  $('#scrub').max=clip.frames-1;
  grids.forEach((b,i)=>mark(b,clips[i].id===clip.id));
  setPlaying(!prefs.reduce);frames()
}
$('#prev').onclick=()=>seek(index-1);
$('#next').onclick=()=>seek(index+1);
$('#pause').onclick=()=>setPlaying(!playing);
$('#scrub').oninput=e=>seek(+e.target.value);
$('#slower').onclick=()=>{
  speed=speed===1?.25:speed===.25?.5:1;
  $('#slower').textContent=speed+'×'
};
function sheet(dt){
  const [c,w,h]=sheetData;
  if(playing){
    fraction+=dt*speed/clip.duration;
    if(fraction>=1){
      fraction%=1;
      if(clip.id==='nap'||clip.id==='wake')demoCycle++;
    }
    frame(Math.floor(fraction*clip.frames))
  }
  c.clearRect(0,0,w,h);
  const u=min(w/(small?181:188),h/149,3.6),x=w*.47,y=h*.544;
  c.lineCap=c.lineJoin='round';
  const {e}=pen(c);e('#DFDFDC',x,y+41*u,81*u,23*u);
  if(!$('#direction').hidden)dirs.forEach(([dx,dy],i)=>e(i===dir?'#FFB224':'#C4C4C1',x+dx*75*u,y+(41+dy*19)*u,i===dir?3.7*u:1.45*u,i===dir?2.2*u:u));
  // Only the frame inspector is quantized. Playback samples every refresh.
  const p={id:clip.id,coat:prefs.coat,dir,t:playing?fraction:index/clip.frames,x,y,unit:u,sequence:demoCycle};
  p.rig=demoMixer.sample(p,dt,!playing||prefs.reduce);
  cat(c,p)
}
$('#export').onclick=()=>{
  const out=document.createElement('canvas'),cell=256;
  out.width=8*cell;out.height=Math.ceil(clip.frames/8)*cell;
  const c=out.getContext('2d');
  for(let i=0;i<clip.frames;i++)
    cat(c,{id:clip.id,coat:prefs.coat,dir,t:i/clip.frames,x:(i%8+.5)*cell,y:(Math.floor(i/8)+.52)*cell,unit:cell/146,shadow:false});
  const name='Miao-'+prefs.coat+'-'+clip.id+'-d'+dir+'-'+clip.frames+'x256.png';
  const data=out.toDataURL('image/png');
  if(host&&!window.followMiaoHost)send('export',{name,image:data.split(',')[1]});
  else{const a=document.createElement('a');a.href=data;a.download=name;a.click()}
};
window.exportResult=ok=>notify(ok?'精灵图已保存':'未能保存，请换个位置再试');
// Keep the actual, small cursor live while inspecting a large animation.
// This window-sized interaction uses a small transparent, non-hit-test canvas.
const guest=$('#guest'), gc=guest.getContext('2d');
let watcher=null;
function sheetTarget(e,down=false){
  if(!onSheet||e.pointerType==='touch')return;
  const x=e.clientX,y=e.clientY,d=54*prefs.scale/100;
  if(!watcher)watcher=new Follower(x+(x<innerWidth/2?1:-1)*d*.32,y+d*.31);
  watcher.follow(x,y,d,[0,0,innerWidth,innerHeight],!prefs.reduce);
  if(down)watcher.press(x,y,[1,3,2][e.button]||1);
  guest.hidden=false
}
function drawGuest(dt){
  if(!watcher)return;
  const d=54*prefs.scale/100,pose=watcher.step(dt,d,prefs.rate/100,prefs.reduce);
  gc.setTransform(2,0,0,2,0,0);gc.clearRect(0,0,160,160);
  const x=Math.round(watcher.x-80),y=Math.round(watcher.y-80);
  guest.style.transform='translate3d('+x+'px,'+y+'px,0)';
  cat(gc,{...pose,x:watcher.x-x,y:watcher.y-y,unit:d/108,coat:prefs.coat})
}
window.addEventListener('pointerup',e=>{
  if(onSheet&&watcher?.held){
    sheetTarget(e);watcher.release(e.clientX,e.clientY,54*prefs.scale/100)
  }
},true);
window.addEventListener('pointercancel',()=>watcher?.drop(),true);
window.addEventListener('pointermove',e=>sheetTarget(e));
window.addEventListener('pointerdown',e=>sheetTarget(e,true),true);
document.documentElement.addEventListener('pointerleave',()=>{watcher=null;guest.hidden=true});
function mode(toSheet){
  watcher=null;guest.hidden=true;
  onSheet=toSheet;dismiss();grab=null;
  mark($('#playTab'),!onSheet);mark($('#sheetTab'),onSheet);
  $('#sheet').hidden=!onSheet;$('#play').hidden=onSheet;
  if(onSheet)select(clip.id);
  else{hero=intro=true;first=null;clearPlayback()}
  layout()
}
$('#playTab').onclick=()=>{if(!host)location.hash='play';mode(false)};
$('#sheetTab').onclick=()=>{if(!host)location.hash='sheet';mode(true)};
window.onhashchange=()=>{if((location.hash==='#sheet')!==onSheet)mode(!onSheet)};
window.onkeydown=e=>{
  if(e.key==='Escape'){
    if(!$('#settings').hidden){dismiss();$('#gear').focus()}
    else if(!onSheet)mode(false);
    else $('#playTab').click();
    return
  }
  if(!onSheet||!$('#settings').hidden||e.metaKey||e.ctrlKey||e.altKey||e.target.matches('input'))return;
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){seek(index+(e.key==='ArrowRight'?1:-1));e.preventDefault()}
  if(e.code==='Space'&&!e.target.matches('button')){setPlaying(!playing);e.preventDefault()}
};
let previous=0,previewMode=2,previewRequest=0;
function armPreview(){
  if(!previewRequest&&previewMode)previewRequest=requestAnimationFrame(tick);
}
window.receivePreview=mode=>{
  if(!host||mode===previewMode)return;
  previewMode=mode;
  if(!mode&&previewRequest){cancelAnimationFrame(previewRequest);previewRequest=0}
  previous=performance.now();
  armPreview();
};
function tick(ms){
  previewRequest=0;
  if(!previewMode)return;
  if(previewMode===1&&ms-previous<39){armPreview();return}
  const dt=clamp((ms-previous)/1000,0,.055);
  previous=ms;now+=dt;
  if(onSheet){sheet(dt);drawGuest(dt)}else stage(dt);
  armPreview()
}
window.onresize=layout;
document.onvisibilitychange=()=>{previous=performance.now()};
window.onblur=()=>{friend?.drop();watcher?.drop();if(grab){grab=null;ball.vx=ball.vy=0}};
refresh();mode(location.hash==='#sheet');armPreview();
if(host)send('ready',true);

// Native bitmap cursors keep the hotspot pinned between animation frames.
function pointer(name,draw){
  const image=document.createElement('canvas');image.width=image.height=24;
  const c=image.getContext('2d');c.translate(12,12);c.lineCap=c.lineJoin='round';
  const {e,l}=pen(c),gold='#FFC116';
  const outline=draw=>{draw(paper,3.6);draw(ink,1.65)};
  function dot(r){e(paper,0,0,r+2.1);e(ink,0,0,r+1.1);e(gold,0,0,r)}
  draw({c,e,l,gold,outline,dot});
  document.documentElement.style.setProperty('--'+name,'url("'+image.toDataURL()+'") 12 12, auto')
}
pointer('spot',({dot})=>dot(3.8));
pointer('hover',({e,gold,dot})=>{dot(5);e(ink,0,0,2.15);e(gold,0,0,.95)});
pointer('beam',({e,l,gold,outline})=>{
  outline((color,w)=>{
    l(color,w,0,-8.5,0,8.5);
    l(color,w,-3.4,-9,0,-8.2,3.4,-9);
    l(color,w,-3.4,9,0,8.2,3.4,9)
  });
  e(ink,0,0,2.28);e(gold,0,0,1.54)
});
pointer('resize',({l,outline,dot})=>{
  outline((color,w)=>{
    for(let s of [-1,1]){l(color,w,5*s,-3.5,9*s,0,5*s,3.5);l(color,w,0,0,9*s,0)}
  });
  dot(2.15)
});
pointer('loose',({e,gold})=>{
  for(let [color,edge] of [[paper,1.95],[ink,1],[gold,0]]){
    for(let i=-1;i<=1;i++)e(color,i*5.2,i===0?-7.1:-5.35,1.74+edge);
    e(color,0,.8,4.05+edge);
    for(let s of [-1,1])e(color,s*2,2,2.8+edge)
  }
});
