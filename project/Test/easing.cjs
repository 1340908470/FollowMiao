'use strict';
// Replay runs, a sharp turn, a pounce, a triple click, stretch and sleep.
// Measure the head in model space, before moving the whole panel.
const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict');
const script=['cat','motion'].map(name=>fs.readFileSync('Source/'+name+'.js','utf8')).join('\n');
vm.runInNewContext(script+'\n('+replay+')()', {console,assert});
function replay(){
  const f=new Follower(60,120);
  const bounds=[0,0,740,360],hz=60;
  let last,peak=0,changes=0,firstPeak=0;
  const c=new Proxy({},{get:(o,k)=>o[k]??(()=>{})});
  for(let i=0;i<hz*13;i++){
    let t=i/hz,x=100,y=96;
    if(t>=.5&&t<3.2){let k=ease((t-.5)/1.54);x=100+540*k;y=96+90*sin(k*Math.PI)}
    else if(t>=3.2&&t<4.8)x=640-ease((t-3.2)/.8)*420;
    else if(t>=4.8&&t<5.8)x=220+120*sin((t-4.8)*TAU);
    else if(t>=5.8)x=220;
    f.follow(x,y,84,bounds,false);
    if([10,89,109,164,213,214,215,316].includes(i))f.tap(x,y,i%2+1);
    if(i===462)f.actionFor("stretch");
    if(i===475)f.tap(x,y,3);
    if(i===545)f.actionFor("sleep");
    if(i===656)f.actionFor("wake");
    const p=f.step(1/hz,84);
    cat(c,p);
    const head=p.rig.head;
    const name=p.watch?'watch':p.id;
    if(last){
      const delta=Math.hypot(head[0]-last.head[0],head[1]-last.head[1]);
      peak=Math.max(peak,delta);
      if(name!==last.name){changes++;firstPeak=Math.max(delta,firstPeak)}
    }
    last={head,name}
  }
  console.log('60Hz, 780 frames, state changes:',changes,'peak head step:',peak.toFixed(2),'on first frame:',firstPeak.toFixed(2));
  assert(firstPeak<5&&peak<9);
}
