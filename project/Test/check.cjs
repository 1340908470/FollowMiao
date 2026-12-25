'use strict';
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const scope={assert,console};
const src=['cat','motion'].map(n=>fs.readFileSync('Source/'+n+'.js','utf8')).join('\n');
vm.runInNewContext(src+'\n('+checks.toString()+')()',scope);
function checks(){
  let count=0,peak=0,cases=0;
  const c=new Proxy({},{get:(o,k)=>o[k]??(()=>{})});
  for(let i=0;i<8;i++)for(const {id,frames} of clips)for(let f=0;f<frames;f++){
    cat(c,{id,dir:i,t:f/frames,coat:f%4});count++
  }
  console.log('Rendered without empty contours:',count)
  const bounds=[-900,-640,1100,670];
  for(const size of [36.4,56,89.6,120])for(const button of [1,2,3])
    for(const hz of [10,30,60,120])for(const [x,y] of [...dirs.map(([x,y])=>[x*size*.45,y*size*.45]),[-900,-640],[1099,-640],[-900,669],[1099,669],[849,-343],[0,0]]){
      resetPet(0,0);
      let contacts=0;
      for(let i=0;i<=hz;i++){
        // Click snapshot differs from the rapidly moving live pointer.
        const p=advance(1/hz,x+i*20,y-i*10,bounds,i===0?button:0,x,y,size,1,false,0);
        const s=desktopFrame.strike;
        if(s?.contact){
          // Test transformed coordinates of the rendered joint after blending.
          const rig=desktopFrame.rig,pad=rig[s.hand];
          const [lift,angle]=rig.root;
          const actualX=p[0]+(pad[6]*cos(angle)-pad[7]*sin(angle))*size/108;
          const actualY=p[1]+(lift+pad[6]*sin(angle)+pad[7]*cos(angle))*size/108;
          const err=Math.hypot(actualX-x,actualY-y);
          assert(err<1e-6,'Missed target by '+err);
          peak=max(peak,err);contacts++;
          if(contacts===1)cat(c,desktopFrame)
        }
      }
      assert(contacts>0,'dropped hit');cases++;
    }
  console.log('Motion tests:',cases,'maximum logical distance to down coordinate:',peak)
  for(const [x,y] of dirs){
    const f=new Follower(-x*200,-y*200);f.follow(0,0,70,bounds);
    for(let n=0;n<60;n++)f.step(1/60,70);
    assert(f.x*x+f.y*y< -25);assert(Math.hypot(f.x,f.y)<32)
  }
  const burst=new Follower(0,0),targets=[];
  for(let i=0;i<200;i++){
    if(i%6===0&&i<=12)burst.tap(100+i/6*100,0);
    const p=burst.step(.01,70);
    if(p.strike?.contact)targets.push(Math.round(burst.x+p.strike.x*70/108))
  }
  assert.deepEqual(Array.from(new Set(targets)),[100,200,300]);
  const f=new Follower(0,0);
  f.tap(90,90);f.step(.01,80);f.tap(-90,0,2);
  let hits=[];
  for(let i=0;i<90;i++){
    let s=f.step(1/60,80).strike;
    if(s?.contact)hits.push(Math.round(f.x+s.x*80/108))
  }
  assert(hits.includes(90)&&hits.includes(-90));
  for(let i=0;i<840;i++)f.step(1/60,80);
  assert.equal(f.id,'sleep');
  f.follow(150,79,80,bounds);assert.equal(f.step(1/60,80).id,'wake');
  for(const side of [-1,1])for(const [index,start,end] of [[4,0,.245],[6,.421,.58]]){
    for(let i=start;i<end;i+=.003){
      const velocity=side*(gait(i+.003)[index]-gait(i)[index]);
      assert(velocity*side<0,'Foot slides forward during stance');
    }
  }
  console.log('8 bearings, successive clicks, sleep, wake and support phases OK')
}
