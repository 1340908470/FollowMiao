'use strict';
// Test the visible pose from the real click pipeline. The feet may move
// during a preparatory step, and must stay planted for the entire lift.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const script=['cat','motion'].map(n=>fs.readFileSync('Source/'+n+'.js','utf8')).join('\n');
vm.runInNewContext(script+'\n('+check+')()',{console,assert});
function check(){
  let trials=0,adjustments=0,hits=0,peakHead=0,peakStep=0,maxReach=0;
  const bounds=[0,0,940,720];
  for(const hz of [30,60,120,160])for(const size of [56,108])
  for(const angle of [0,7,12,20,28,36,45,55,60])for(const sign of [-1,1]){
    const f=new Follower(440,350),d=size/108;
    const x=440+sign*1.12*size*sin(angle*degree),y=350-1.12*size*cos(angle*degree);
    const label=[hz,size,angle,sign].join('/');
    const tick=()=>{f.follow(x,y,size,bounds,false);return f.step(1/hz,size)};
    const at=(r,name)=>[f.x+r[name][6]*d,f.y+r[name][7]*d];
    const delta=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
    let p;
    for(let i=0;i<hz;i++)p=tick();
    let start=[f.x,f.y],anchor,feet,adjusted=false;
    for(const button of [1,2]){
      let contact=false,ready=false,prior=p.rig.head;
      f.tap(x,y,button);
      for(let i=0;i<Math.ceil(.79*hz);i++){
        const prev=[f.x,f.y];
        p=tick();
        const r=p.rig,s=p.strike;
        assert(r.face[2]<.02,label+' facing changed');
        const headStep=delta(r.head,prior)*hz/60;
        assert(headStep<8,label+' head jump '+headStep);
        peakHead=max(peakHead,headStep);
        prior=r.head;
        if(p.adjusting){
          assert(!anchor&&button===1);
          const stride=delta([f.x,f.y],prev)/d*hz/60;
          peakStep=max(peakStep,stride);
          assert(stride<8,label+' step too fast');
          assert(delta(at(r,'rearL'),at(r,'rearR'))<35*d,label+' hind legs spread too far');
          adjusted=true;
          continue;
        }
        if(!anchor){
          anchor=[f.x,f.y];feet=[at(r,'rearL'),at(r,'rearR')];
          if(adjusted)adjustments++;
          if(angle===20||angle===28)assert(adjusted&&delta(start,anchor)>4*d,label+' missed sightline correction');
          else assert(!adjusted&&delta(start,anchor)<1e-6,label+' needless step');
        }
        assert(delta([f.x,f.y],anchor)<1e-6,label+' centre wandered');
        for(const [i,name] of ['rearL','rearR'].entries())
          assert(delta(feet[i],at(r,name))<1e-6,label+' hind foot slid');
        if(!s)continue;
        const active=button===1?'frontL':'frontR',other=button===1?'frontR':'frontL';
        assert.equal(s.hand,active);
        const arm=r[active],support=r[other];
        if(p.t>=.17&&p.t<=.28){
          assert(arm[7]<support[7]-6,label+' wrist did not gather at chest');
          ready=true;
        }
        if(!s.contact)continue;
        assert(delta(at(r,active),[x,y])<1e-6,label+' missed point');
        assert((arm[0]-r.shoulder[0])*(support[0]-r.shoulder[0])<0,label+' switched shoulders');
        const length=delta(arm,arm.slice(6));
        maxReach=max(maxReach,length);
        assert(length<45,label+' overextension');
        assert(delta(r.head,arm.slice(6))>26,label+' paw hidden in head');
        assert(support[7]<25,label+' other foreleg still on floor');
        if(angle<=36){
          assert(r.head[1]<-18&&r.hip[1]<12,label+' upper body did not rise');
          assert(support[7]<13,label+' free forepaw did not curl');
        }
        contact=true;hits++;
      }
      assert(contact&&ready,label+' incomplete gesture');trials++;
    }
  }
  // Mouse-down can become a live drag midway through a sidestep.
  for(let after=1;after<=10;after++){
    const f=new Follower(450,410);
    let x=450,y=310;
    function tick(){f.follow(x,y,108,bounds,false);return f.step(1/60,108)}
    for(let i=0;i<65;i++)tick();
    f.press(x,y);
    for(let i=0;i<after;i++)tick();
    x+=22;y-=6;
    for(let i=0;i<42;i++){
      x+=2;const p=tick();
      if(i>12){
        assert(p.strike?.grip);
        const paw=p.rig[p.strike.side>0?'frontR':'frontL'];
        assert(Math.hypot(f.x+paw[6]-x,f.y+paw[7]-y)<1e-6);
      }
    }
    f.release(x,y,108);assert(!tick().strike);
  }
  // A short press-move-release can interrupt the sidestep without
  // delivering a separate dragging frame in between.
  for(const size of [56,108])for(let after=1;after<=10;after++){
    const f=new Follower(310,190),x=310,y=190-.18*size;
    const tick=(u=x)=>{f.follow(u,y,size,bounds,false);return f.step(1/60,size)};
    for(let i=0;i<60;i++)tick();
    f.press(x,y);
    for(let i=0;i<after;i++)tick();
    const ox=f.x,oy=f.y;
    f.release(x+8,y,size);
    const pose=tick(x+8);
    assert(!pose.strike&&!pose.adjusting);
    assert(Math.hypot(f.x-ox,f.y-oy)<size*.085,'replayed cancelled step');
  }
  console.log({trials,adjustments,hits,peakHead,peakStep,maxReach,interruptions:30});
}
