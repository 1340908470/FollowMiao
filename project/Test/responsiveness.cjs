'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
vm.runInNewContext(['cat','motion'].map(n=>fs.readFileSync('Source/'+n+'.js','utf8')).join('\n')+'\n('+check+')()',{console,assert});
function check(){
  const bounds=[0,0,1640,950];
  let pauses=[],chases=[],reversals=0,worstBack=0;
  for(const hz of [60,120])for(const side of [1,-1])for(const hold of [64,150,200,265]){
    const x=360,y=330,size=56;
    resetPet(x-17,y-side*17);
    const frame=(b=0,h=false)=>advance(1/hz,x,y,bounds,b,x,y,size,1,false,0,h);
    for(let i=0;i<hz*2;i++)frame();
    let last,still=0,freeze=0,contacts=0;
    for(let i=0;i<hz*.8;i++){
      const [cx,cy]=frame(i===0?1:0,i*1000/hz<hold);
      const {rig:r,strike:s}=desktopFrame;
      if(!s)break;
      if(s.contact){
        const pad=r[s.hand];
        assert(Math.hypot(x-cx-pad[6]*size/108,y-cy-pad[7]*size/108)<1e-6,'missed stationary target');
        contacts++;
      }
      const key=[...r.head,...r.shoulder,...r.hip,...r.frontL,...r.frontR,...r.trunk,...r.face];
      if(last){
        const diff=max(...key.map((v,k)=>abs(v-last[k])))*size/108;
        still=diff<.06?still+1:0;
        freeze=max(freeze,still);
      }
      last=key;
    }
    assert(contacts>0 && (hold<265 || contacts>=.08*hz),'lost contact');
    assert(freeze*1000/hz<32,'frozen pose '+freeze*1000/hz+'ms');
    if(hold===265)pauses.push(Math.round(1000*freeze/hz));
  }
  for(const hz of [60,120])for(const size of [56,108])for(const scenario of ['fast','turn','tap']){
    const end=scenario==='turn'?.4:.2,y=445;
    resetPet(230-size*.44,y);
    let delay,turn,last,touched=false;
    for(let i=-hz;i<hz;i++){
      const t=i/hz,x=230+1000*(ease(t/.2)-(scenario==='turn'?ease((t-.2)/.2):0));
      const [cx,cy]=advance(1/hz,x,y,bounds,scenario==='tap'&&i===0?1:0,x,y,size,1,false,0,false);
      const {strike:s,rig:r}=desktopFrame;
      if(s?.contact){
        const paw=r[s.hand];
        assert(Math.hypot(230-cx-paw[6]*size/108,y-cy-paw[7]*size/108)<1e-6,'strike slid to new pointer');
        touched=true;
      }
      if(t>=.2&&cx<last-.1&&turn==null)turn=t-.2;
      if(t>=end){
        if(abs(x-cx)<size*.53&&delay==null)delay=t-end;
        assert(abs(x-cx)>size*.385,'overshot target');
      }
      last=cx;
    }
    assert(delay<.15,'late '+scenario+' '+delay);
    if(scenario==='turn')assert(turn<.18,'slow turn');
    if(scenario==='tap')assert(touched,'skipped contact');
    if(size===56&&scenario==='fast')chases.push(Math.round(delay*1e3));
  }
  for(const rate of [.5,1,1.6])for(const hz of [30,60,120])for(const size of [40,56,90,108])for(const gap of [180,450,850,1280]){
    const f=new Follower(240-size*.44,410);
    for(let i=-hz;i<hz*1.3;i++){
      const t=i/hz,x=240+gap*(ease(t/.2)-ease((t-.2)/.2)),last=f.x;
      f.follow(x,410,size,bounds,false);
      const p=f.step(1/hz,size,rate);
      const dx=f.x-last,front=p.rig.head[0]-p.rig.hip[0];
      if(i>0&&(p.id==='walk'||p.id==='run')&&abs(front)>1&&front*dx<0)worstBack=max(worstBack,abs(dx));
    }
    reversals++;
  }
  // The first locomotion frame after a hit still inherits the striking
  // shoulder. Reverse on both sides, including after a short held click.
  let afterTap=0;
  for(const hz of [30,60,120])for(const sign of [-1,1])for(const button of [1,2,3])for(const size of [40,56,108])for(const held of (button===1?[0,.065]:[0])){
    const origin=sign>0?1100:240,y=410;
    resetPet(origin-sign*size*.44,y);
    let contact=false,near;
    for(let i=-hz;i<hz;i++){
      const t=i/hz,x=origin-sign*1000*ease((t-held)/.2);
      const last=desktop.x;
      const [cx,cy]=advance(1/hz,x,y,bounds,i===0?button:0,x,y,size,1,false,0,t>=0&&t<held);
      const p=desktopFrame,r=p.rig;
      if(p.strike?.contact)contact=true;
      const front=r.head[0]-r.hip[0],dx=cx-last;
      if(i>=0&&abs(front)>1&&front*dx<0)worstBack=max(worstBack,abs(dx));
      if(t>=held+.2&&abs(cx-x)<size*.53&&near==null)near=t-held-.2;
    }
    assert(contact&&near<.23,'missed tap or late turnaround');
    afterTap++;
  }
  assert(worstBack<1,'backpedalling '+worstBack);
  console.log({stationaryMs:pauses,chaseMs:chases,reversals,afterTap,worstBack});
}
