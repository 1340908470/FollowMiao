'use strict';
const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict');
const script=['cat','motion'].map(name=>fs.readFileSync('Source/'+name+'.js','utf8')).join('\n');
vm.runInNewContext(script+'\n('+checks+')()', {console,assert});
function checks(){
  const bounds=[0,0,980,780],size=56,d=size/108;
  const point=(p,f,part)=>[f.x+p.rig[part][6]*d,f.y+p.rig[part][7]*d];
  const paws=['frontL','frontR','rearL','rearR'];
  let heldFrames=0,maxGap=0,locked=0,back=0;
  for(const hz of [30,60,120]){
    for(const vx of [-1,0,1])for(const button of [1,2,3]){
      const f=new Follower(460,440),x=460+vx*165,y=230;
      for(let i=0;i<2*hz;i++){f.follow(x,y,size,bounds);f.step(1/hz,size)}
      f.tap(x,y,button);
      for(let i=0;i<hz;i++){
        f.follow(x,y,size,bounds);
        const p=f.step(1/hz,size);
        assert(p.rig.face[2]<.02,'Face flashed during rear strike');
        back++;
      }
    }
    for(const speed of [3,8,14,24,35,48]){
      const f=new Follower(120,610);
      let prev=null;
      for(let i=0;i<hz*4;i++){
        const r=24.5+speed*i/hz;
        f.follow(120+.8*r,610-.6*r,size,bounds,false);
        const p=f.step(1/hz,size);
        const tips=paws.map(name=>point(p,f,name));
        if(prev){
          const movement=tips.map(([x,y],j)=>Math.hypot(x-prev[j][0],y-prev[j][1]));
          if(hz>=60)assert(movement.filter(m=>m<.001).length>=2,'Lost planted pair');
          if(movement.some(m=>m<.001))locked++;
        }
        prev=tips;
      }
      assert(f.x>123,'Did not step forward')
    }
    resetPet(200,-120);
    for(let i=0;i<4*hz;i++){
      let k=ease(i/hz-1.1),x=95+650*k,y=610-485*k;
      const held=i>=hz&&i<hz*2.5;
      advance(1/hz,x,y,bounds,i===hz?1:0,x,y,size,1,false,0,held);
      const p=desktopFrame;
      if(i<1.43*hz||i>2.45*hz)continue;
      assert.equal(p.id,'drag');
      const [xx,yy]=point(p,desktop,p.strike.side>0?'frontR':'frontL');
      const gap=Math.hypot(xx-x,yy-y);
      maxGap=max(maxGap,gap);
      heldFrames++;
      assert(gap<.01,'Dropped pointer on diagonal drag');
    }
    assert(desktopFrame.id!=='drag'&&!desktop.held);
  }
  for(const name of ['right','left']){
    const f=new Follower(100,200);f.actionFor(name);
    let old;
    for(let i=0;i<Math.round(30*clipMap[name].duration);i++)old=f.step(1/60,size);
    f.actionFor(name);
    let p=f.step(1/60,size);
    assert(abs(p.rig.root[1]-old.rig.root[1])<.45);
    assert(abs(p.rig.frontL[7]-old.rig.frontL[7])<6);
  }
  console.log({rearFrames:back,slowSupportFrames:locked,heldFrames,maxGap})
}
