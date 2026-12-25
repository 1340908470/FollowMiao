'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
vm.runInNewContext(['cat','motion'].map(n=>fs.readFileSync('Source/'+n+'.js','utf8')).join('\n')+'\n('+check+')()',{console,assert});
function check(){
  const bounds=[0,0,1440,960],size=56;
  let hits=0,maxDelay=0,maxQueue=0,stale=0;
  for(const hz of [60,120])for(const interval of [.16,.20,.25,.53,.65]){
    const span=Math.round(hz*interval),travel=Math.round(hz*min(.08,interval*.32));
    const requests=new Map(),seen=new Set();
    resetPet(400-17,360+17);
    let departure=0;
    for(let i=-2*hz;i<9*span+hz;i++){
      const j=min(9,max(0,Math.floor(i/span))),t=i-j*span;
      const sign=j%2?1:-1,shift=j>=9?0:ease((t-span+travel)/travel);
      const x=400+sign*3*(1-2*shift),y=377+sign*17*(1-2*shift);
      const click=t===0,token=click?i+234:0;
      if(click)requests.set(token,{x,y,i});
      const frame=advance(1/hz,x,y,bounds,click?1:0,x,y,size,1,false,0,t>=0&&t<hz*.08,true,token);
      const [cx,cy,,,,,impact,q,,current]=frame;
      maxQueue=max(q,maxQueue);
      const p=desktopFrame;
      if(p.strike&&current>0&&seen.has(current)&&!click&&interval>=.25){
        const r=requests.get(current);
        departure=max(departure,Math.hypot(r.x-x,r.y-y));
      }
      if(!impact||seen.has(current))continue;
      const r=requests.get(current);assert(r&&current>0);
      const paw=p.rig[p.strike.hand],px=cx+paw[6]*size/108,py=cy+paw[7]*size/108;
      assert(Math.hypot(px-r.x,py-r.y)<1e-6,'tap no longer reached its own target');
      if(Math.hypot(x-r.x,y-r.y)>8)stale++;
      maxDelay=max(maxDelay,(i-r.i)/hz);
      hits++;seen.add(current);
    }
    assert.equal(seen.size,10);
    assert(departure<=size*.16+1e-6,'old target held through departure '+departure);
  }
  assert(maxDelay<.21&&maxQueue<=1);
  // The preparatory step for a close, low point is part of anticipation.
  let adjusted=0,slowest=0;
  for(const hz of [60,120])for(const sign of [-1,1])for(const dx of [2,5,8]){
    const x=360,y=330;
    resetPet(x-18,y-15);
    for(let i=-hz;i<0;i++)advance(1/hz,x,y,bounds,0,x,y,size,1,false,0,false);
    const u=desktop.x+sign*dx,v=desktop.y+5;
    let shifted=false,hit=false,lifted=false;
    for(let i=0;i<hz;i++){
      const a=advance(1/hz,u,v,bounds,i===0?1:0,u,v,size,1,false,0,i<hz*.095,true,i===0?91:0);
      if(desktopFrame.adjusting){
        shifted=true;
        if(desktopFrame.strike&&desktopFrame.rig[desktopFrame.strike.hand][7]<32)lifted=true;
      }
      if(a[6]){assert.equal(a[9],91);if(shifted){adjusted++;slowest=max(slowest,i/hz)}hit=true;break}
    }
    assert(hit);
    if(shifted&&hz===120&&sign===1&&dx===5)assert(lifted,"wind-up waited for both feet");
  }
  assert(adjusted>=8&&slowest<.215);
  console.log({hits,maxDelay,maxQueue,stale,adjusted,slowest});
}
