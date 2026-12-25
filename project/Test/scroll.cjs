'use strict';
// Drive the actual playground bindings with identical pointer samples,
// once with interleaved two-axis wheel events and once without them.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=name=>fs.readFileSync('Source/'+name,'utf8');
const host=read('Companion.swift'),page=read('page.js');
assert(!/scrollWheel|scrollingDelta/.test(host));
assert(!/翻滚/.test(read('page.html')+page+read('cat.js')));
const binding=page.slice(page.indexOf('function point('),page.indexOf('function catchBall('));
const engine=read('cat.js')+'\n'+read('motion.js')+'\n';
vm.runInNewContext(engine+'\n('+compare.toString().replace('MODE_BINDINGS',()=>binding)+')()', {assert,Event,EventTarget,console});
function compare(){
  assert(!clipMap.roll);
  let events=0;
  function simulate(withScroll){
    const friend=new Follower(450,340),canvas=new EventTarget();
    const $=()=>({hidden:true}),prefs={scale:100,reduce:false};
    const W=900,H=700,stageD=185,height=520,petD=stageD*.395;
    let grab=null,now=1,locked=0,hero=false,intro=false,aimAtBall=false,playback='',first=null;
    canvas.setPointerCapture=()=>{};
    MODE_BINDINGS
    for(const type of ['pointerdown','pointerup'])canvas.addEventListener(type,canvas['on'+type]);
    const frames=[];
    function fire(type,x,y,button=0){
      const e=Object.assign(new Event(type,{cancelable:true}),{clientX:x,clientY:y,button,pointerId:1});
      canvas.dispatchEvent(e);
    }
    for(let i=0;i<1020;i++){
      now+=1/60;
      if(!i)fire('pointermove',450,267);
      if([61,93,125,165].includes(i))fire('pointerdown',450,267,i===93?2:i===125?1:0);
      if([62,94,126].includes(i))fire('pointerup',450,267);
      if(i>165&&i<215)fire('pointermove',450+(i-165)*3,267+i-165);
      if(i===215)fire('pointerup',600,317);
      if(withScroll){
        const e=Object.assign(new Event('wheel',{cancelable:true}),{clientX:450,clientY:267,
          deltaX:i%2?0:15,deltaY:i%2?-28:0,ctrlKey:i%13===0});
        assert(canvas.dispatchEvent(e),'page consumed a wheel event');events++;
      }
      const pose=friend.step(1/60,petD);
      frames.push([pose.id,friend.x,friend.y,friend.quiet,pose.rig]);
    }
    assert(frames.some(p=>p[0]==='drag'));
    assert(frames.some(p=>p[0]==='sleep'));
    return frames;
  }
  const control=simulate(false),swiping=simulate(true);
  for(let i=0;i<control.length;i++)assert.deepEqual(swiping[i],control[i],'unexpected change at '+i);
  console.log({events,identical:control.length,actions:[...new Set(control.map(p=>p[0]))]});
}
