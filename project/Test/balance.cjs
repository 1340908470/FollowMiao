'use strict';
// Replay the exact same down, motion and hold samples on both sides.
// No prop or radius enters these tests.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=['cat','motion'].map(n=>fs.readFileSync((process.argv[2]||'Source')+'/'+n+'.js','utf8')).join('\n');
vm.runInNewContext(src+'\n('+check+')()', {console,assert});
function check(){
  let slip=0,steps=0,holds=0,edgeCases=0,peak=0,errors=[],shortest=Infinity;
  for(const speed of [60,120,480])for(const side of [-1,1])for(const upper of [true,false]){
    const height=upper?1200:1000,hz=60,f=new Follower(600-100*side,upper?200:700);
    let last=null,x,y,p;
    const run=(toX,toY,n)=>{
      const px=x??toX,py=y??toY;
      for(let i=1;i<=n;i++){
        x=mix(px,toX,i/n);y=mix(py,toY,i/n);
        f.follow(x,y,108,[0,0,1200,height],false);
        p=f.step(1/hz,108);
        const s=p.strike;
        if(!s?.grip||s.age<.126)continue;
        const a=p.rig[s.side>0?'frontR':'frontL'],head=p.rig.head;
        assert(Math.hypot(f.x+a[6]-x,f.y+a[7]-y)<1e-6,'lost grab');
        const gap=Math.hypot(head[0]-s.x,head[1]-s.y);
        shortest=min(shortest,gap);
        if(last)peak=max(peak,Math.hypot(f.x-last.x,f.y-last.y));
        last={x:f.x,y:f.y};
      }
    };
    const turn=(u,v)=>run(u,v,Math.ceil(hz*Math.hypot(u-x,v-y)/speed));
    run(600+side*(upper?-60:-74),upper?220:680,hz);
    f.press(x,y,1);run(x,y,22);
    if(upper){turn(600+150*side,10);turn(600+95*side,10)}
    else{turn(600+138*side,468);turn(x,990)}
    run(x,y,hz);
    if(f.y+p.rig.head[1]<28||f.y>height-41)errors.push([speed,upper,side,f.y,f.y+p.rig.head[1]]);
    edgeCases++;
  }
  for(const hz of [60,120])for(const speed of [36,110])for(const side of [-1,1]){
    const f=new Follower(600,600),n=Math.ceil(125*hz/speed);
    let last,rest;
    for(let i=-hz;i<=n+hz;i++){
      const x=600+side*(40+clamp(i/n)*125),y=620;
      f.follow(x,y,108,[0,0,1200,1200],false);
      if(i===0)f.press(x,y,1);
      const p=f.step(1/hz,108),r=p.rig;
      const pads=['rearL','rearR'].map(name=>[f.x+r[name][6],f.y+r[name][7]]);
      if(i>hz*.3&&i<n&&p.strike?.grip){
        const drag=min(...pads.map(([x,y],j)=>Math.hypot(x-last[j][0],y-last[j][1])));
        slip+=drag;steps++;
      }
      if(i>=n+hz*.8){
        const q=p.strike,hand=r[side>0?'frontR':'frontL'];
        if(abs(q.x)>35||q.y-hand[5]<10||abs(q.x-r.head[0])>21)errors.push(['reach',q.x,q.y-hand[5]]);
        if(rest)assert(Math.hypot(f.x-rest[0],f.y-rest[1])<.05,'body drift');
        rest=[f.x,f.y];holds++;
      }
      last=pads;
    }
  }
  console.log({steps,slip,holds,edgeCases,peak,shortest,errors:errors.slice(0,4)});
  assert(!errors.length && slip<.01 && steps>1000 && peak<14 && shortest>24);
}
