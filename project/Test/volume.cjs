'use strict';
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const src=['cat','motion'].map(n=>fs.readFileSync('Source/'+n+'.js','utf8')).join('\n');
vm.runInNewContext(src+'\n('+check+')()', {console,assert});
function check(){
  // A down event stays at the down point until the drag threshold.
  // After pickup follow the live point even when the side labels change.
  let held=0,peak=0,early=0,legs=0,contact=0,hidden=0,frames=0;
  for(const hz of [30,60,160])for(const side of [-1,1])for(const size of [56,108]){
    const f=new Follower(500,350),unit=size/108,bounds=[0,0,1000,1000];
    let got=false,joined=false;
    for(let i=-hz;i<hz;i++){
      const move=ease((i/hz-.45)/.43);
      const ox=500+side*45*unit,oy=350+14*unit;
      const x=ox+side*move*60*unit,y=oy+move*7*unit;
      f.follow(x,y,size,bounds,false);
      if(!i)f.press(x,y,1);
      const p=f.step(1/hz,size),s=p.strike;
      if(s?.contact)got=true;
      if(!got)continue;
      assert(s?.contact||s?.grip,'paw retracted during a hold');
      const hand=s.hand||(s.side===1?'frontR':'frontL');
      const errFor=leg=>Math.hypot(f.x+unit*leg[6]-(s.grip?x:ox),f.y+unit*leg[7]-(s.grip?y:oy));
      const err=errFor(p.rig[hand]);
      if(s.grip&&s.brace===1){
        const other=p.rig[hand==='frontR'?'frontL':'frontR'];
        assert(errFor(other)<(other[9]+p.rig[hand][9])*unit,'supporting pad detached');
        joined=true;
      }
      if(s.age<.126)early=max(early,err);
      else peak=max(peak,err);
      held++;
    }
    assert(got&&joined);
    f.drop();assert(!f.step(1/hz,size).strike,'still gripping on release');
  }
  assert(early<1e-6,'slipped during pickup '+early);
  assert(peak<1e-6,'slipped while held '+peak);
  for(const side of [-1,1]){
    const f=new Follower(500,350);
    const x=500+side*46,y=368;
    let paw;
    for(let i=-60;i<40;i++){
      f.follow(x,y,108,[0,0,1000,1000],false);
      if(i===0||i===6)f.press(x,y,1);
      if(i===3)f.drop();
      const s=f.step(1/60,108).strike;
      if(s&&!s.grip)assert.equal(s.hand,paw??=s.hand,'changed shoulder on a rapid second pickup');
    }
  }
  // Observe the same surfaces passed to the renderer, after pose
  // blending and foot planting. Sample both the inner and the free edge.
  const c=new Proxy({}, {get:(obj,k)=>obj[k]??((...args)=>{
    if(args.some(x=>!Number.isFinite(x)))throw Error('invalid drawing command '+k)
  })});
  const original=overlapInk;
  overlapInk=function(points,side,coverage){
    const path=original(points,side,coverage);
    for(let j=0;j<points.length;j++){
      const [x,y,r]=points[j],[u,v,nx,ny,width]=path[j];
      assert(abs(Math.hypot(u-x,v-y)-r)<1e-6,'seam left the actual limb');
      const overlaps=[.6,1.55,2.65].some(d=>coverage(u+nx*d,v+ny*d)>0);
      if(!overlaps){assert.equal(width,0,'line on free edge');hidden++}
      if(width>.35)contact++;
    }
    legs++;
    return path;
  };
  for(const dir of [1,2,6,7])for(const id of ['walk','run','drag','left','right','stretch','play'])
    for(let i=0;i<32;i++){
      const p={id,dir,coat:i%4,t:i/32,unit:i%2?.52:2};
      cat(c,p);frames++;
      const n=legs;
      cat(c,{...p,details:false});
      assert.equal(legs,n,'ink in silhouette mode');
    }
  assert(contact>100&&hidden>100);
  console.log({held,peak,early,frames,legs,contact,hidden})
}
