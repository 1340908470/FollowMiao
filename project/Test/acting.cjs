'use strict';
// Can the viewer see which paw is preparing? Does it stay on the
// target side on a double click? Check both silhouettes at viewer scale.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=['cat','motion'].map(n=>fs.readFileSync('Source/'+n+'.js','utf8')).join('\n');
vm.runInNewContext(src+'\n('+check+')()', {assert,console});
function check(){
  let eyes=0,count=0,frames=0,shortest=Infinity,closest=Infinity,travel=0;
  const ctx=new Proxy({stroke(){if(this.strokeStyle.startsWith('#FFC72C'))eyes++}}, {get:(obj,k)=>obj[k]??(()=>{})});
  for(const hz of [60,160])for(const size of [56,108])
  for(const ang of [-143,-90,-52,-36,-16,0,16,36,52,90,143,180])for(const button of [1,2]){
    const f=new Follower(310,190),x=310+105*sin(ang*degree),y=190-105*cos(ang*degree);
    const tick=()=>{f.follow(x,y,size,[0,0,1000,1000],false);return f.step(1/hz,size)};
    for(let i=0;i<hz;i++)tick();
    const taps=new Set(),key=[hz,size,ang,button].join('/');
    let side=0,load=0,spread=0,last;
    for(let i=0;i<hz;i++){
      if(i===0||i===Math.round(.1*hz))f.tap(x,y,button);
      const p=tick(),s=p.strike;
      eyes=0;
      cat(ctx,{...p,button,unit:size/108});
      frames++;
      assert(eyes<=2,key+' duplicate eye');
      if(!s)continue;
      const leg=p.rig[s.hand];
      if(!taps.size)spread=max(spread,leg[6]*(button===1?-1:1));
      if(s.contact){
        assert(Math.hypot(f.x+leg[6]*size/108-x,f.y+leg[7]*size/108-y)<1e-6,key+' missed');
        taps.add(p.serial);
        side=s.lane;
      }
      if(taps.size===1){
        const gap=Math.hypot(leg[6]-p.rig.head[0],leg[7]-p.rig.head[1]);
        closest=min(closest,gap);
        if(abs(s.u)>25)assert(side*leg[6]>18,key+' swung back across face');
        const distance=Math.hypot(leg[6]-s.u,leg[7]-s.v);
        load=max(load,distance);
        if(last)travel=max(travel,Math.hypot(leg[6]-last[0],leg[7]-last[1])*hz/160);
        last=leg.slice(6,8);
      }
    }
    if(abs(ang)===36)assert(spread>24,key+' hidden anticipation');
    assert.equal(taps.size,2,key);
    assert(load>4&&load<20,key+' recoil '+load);
    assert(closest>21,key+' hand inside head '+closest);
    shortest=min(shortest,load);
    count++;
  }
  console.log({pairs:count,frames,closest,shortest,travel});
}
