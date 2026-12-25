'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const script=['cat','motion'].map(n=>fs.readFileSync('Source/'+n+'.js','utf8')).join('\n');
vm.runInNewContext(script+'\n('+check+')()',{console,assert});
function check(){
  let poses=0,frames=0;
  function validate(tail,points){
    assert.equal(points[0][0],tail[0]);assert.equal(points[0][1],tail[1]);
    for(let i=1;i<points.length;i++){
      const [x,y,r]=points[i],prev=points[i-1];
      assert(Number.isFinite(x+y+r));
      assert(abs(x)+r<=67.01&&y+r<=45.01&&y-r>=-68);
      assert(Math.hypot(x-prev[0],y-prev[1])<=tail[7]/tailBones+.01,'stretched joint');
    }
  }
  for(const {id,frames} of clips)for(let i=0;i<frames;i++)for(let dir=0;dir<8;dir++){
    const {tail}=rigFor({id,t:i/frames,dir});
    const points=tailSpine(tail);
    validate(tail,points);poses++;
    if(id==='run')assert(points.at(-1)[1]>tail[1]-26,'tail vertical during run');
  }
  for(const hz of [30,60,120]){
    const f=new Follower(120,180);
    let last,settled;
    for(let i=0;i<hz*9;i++){
      const t=i/hz,x=180+515*(ease((t-.4)/2)-ease((t-3)/1.3));
      const y=180+200*ease((t-3)/1.2)-168*ease(t-5);
      f.follow(x,y,108,[0,0,890,650],false);
      if(i===6*hz)f.tap(x,y,1);
      if(i===7*hz)f.tap(x,y,2);
      const p=f.step(1/hz,108),q=p.tailPoints;
      validate(p.rig.tail,q);frames++;
      if(last)assert(Math.hypot(q.at(-1)[0]-last[0],q.at(-1)[1]-last[1])<890/hz,'tail jumped');
      if(t===2.9)settled=q.at(-1)[1]-q[0][1];
      last=q.at(-1);
    }
    assert(settled>1,'no droop at rest');
    const p=f.step(1/hz,108,1,true);
    assert(!p.tailPoints&&f.tail.joints.length===0);
    // Perturb the angle, then hold it. The tip must follow the base
    // with a delay, then come to rest. Test with no pointer animation.
    const g=new TailMotion(),pt={x:0,y:0};
    const pose={rig:{tail:[4,10,70,0,0,0,0,44,5,2]}};
    g.sample(pose,pt,1/hz,108,false);
    pose.rig.tail.fill(-30,3,7);
    g.sample(pose,pt,1/hz,108,false);
    assert(g.joints[0].p<g.joints.at(-1).p);
    for(let j=0;j<hz;j++)g.sample(pose,pt,1/hz,108,false);
    assert(abs(g.joints.at(-1).p+30*degree)<.0001);
  }
  // Keep both travel directions centred regardless of the previous
  // resting side. Clear the flank before dropping toward the ground.
  let centreError=0,verticalFrames=0;
  for(const hz of [30,60,120])for(const sign of [-1,1])for(const side of [-1,1]){
    const f=new Follower(600,520);
    let last,stood=false,emerged,widest=0,lowest=0;
    for(let i=-hz;i<=2*hz;i++){
      const t=i/hz,x=600-(t<-.75?side*19:0);
      f.follow(x,520+sign*(48+320*clamp(t/.68)),108,[0,0,1480,1480],false);
      const p=f.step(1/hz,108),q=p.tailPoints,end=q.at(-1);
      validate(p.rig.tail,q);verticalFrames++;
      if(t>.36&&t<.61){
        assert.equal(p.id,'run');
        centreError=max(centreError,...q.map(([x])=>abs(x)));
        assert(sign*(end[1]-q[0][1])<-8,'tail points ahead of the hips');
        assert(sign>0?p.rig.tailDepth[0]<.01:p.rig.tailDepth[0]>.98);
      }
      if(t>.74&&p.watch&&abs(end[0])<2)stood=true;
      if(stood&&t<1.55&&side*end[0]>=24){
        emerged??=end[1];
        assert(emerged>8&&emerged<23,'tail emerged beside a cheek or a foot');
        assert(end[1]>=lowest-1,'visible tail swept upwards instead of falling');
        widest=max(widest,side*end[0]);lowest=max(lowest,end[1]);
      }
      if(t>1.6){
        assert(stood,'tail moved aside before coming to rest');
        assert(lowest-emerged>15,'too little visible fall');
        assert(widest-side*end[0]>2,'missing inward arc at the end');
        assert(end[0]*side>30&&end[1]>26,'tail did not settle beside the paws');
      }
      if(last)assert(Math.hypot(end[0]-last[0],end[1]-last[1])<630/hz,'tail jumped at rest');
      last=end;
    }
  }
  assert(centreError<.1,'side drift on a straight path');
  for(const id of ['run','walk'])for(const dir of [2,6]){
    const slopes=Array.from({length:48},(_,i)=>{
      const q=tailSpine(rigFor({id,dir,t:i/48}).tail);
      return q.at(-1)[1]-q.at(-3)[1]
    });
    assert(min(...slopes)<-1&&max(...slopes)>1,'tip stayed bent in one direction');
  }
  // Slowly rotate the gaze over the midline, with the body planted.
  const f=new Follower(300,300);
  let previous,rootStep=0;
  for(let i=0;i<260;i++){
    f.follow(290+Math.floor(i/12),320,56,[0,0,600,600],false);
    const points=f.step(1/60,56).tailPoints;
    if(previous){
      rootStep=max(rootStep,abs(points[0][0]-previous[0][0]));
      assert(abs(points.at(-1)[0]-previous.at(-1)[0])<12);
    }
    previous=points;
  }
  assert(rootStep<2.5);
  console.log({poses,frames,verticalFrames,centreError,rootStep,lagAndSettling:true})
}
