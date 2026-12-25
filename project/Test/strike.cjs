'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
vm.runInNewContext(['cat','motion'].map(n=>fs.readFileSync('Source/'+n+'.js','utf8')).join('\n')+'\n('+check+')()',{console,assert});
function check(){
  let pairs=0,contactFrames=0,plantedFrames=0,maxDrift=0,adjusted=0;
  for(const hz of [30,60,120])for(const [dx,dy] of dirs)for(const x of [1,340,679]){
    const y=260,scale=76;
    const f=new Follower(x-dx*120,y-dy*120);
    function tick(){
      f.follow(x,y,scale,[0,0,680,520],false);
      return f.step(1/hz,scale)
    }

    let before;
    for(let i=0;i<hz;i++)before=tick();
    const origin=[f.x,f.y];
    const paws=['rearL','rearR'];
    const feet=paws.map(name=>before.rig[name].slice(6,8));
    function planted(p){
      const drift=Math.hypot(f.x-origin[0],f.y-origin[1]);
      maxDrift=max(maxDrift,drift);
      assert(drift<1e-8,'centre moved '+drift);
      paws.forEach((name,i)=>{
        const pad=p.rig[name];
        assert(Math.hypot(pad[6]-feet[i][0],pad[7]-feet[i][1])<1e-7,'hind pad moved');
      });
      plantedFrames++;
    }
    let contacts=[],shift=false,landed=false;
    for(const button of [1,2]){
      f.tap(x,y,button);
      const hits=[];
      for(let i=0;i<Math.floor(.72*hz);i++){
        const p=tick(),s=p.strike;
        if(p.adjusting){
          assert(!landed&&button===1,'moved again at the same point');
          assert(Math.hypot(f.x-origin[0],f.y-origin[1])<scale*.5);
          shift=true;continue
        }
        if(shift&&!landed){
          origin[0]=f.x;origin[1]=f.y;
          paws.forEach((name,i)=>feet[i]=p.rig[name].slice(6,8));
          adjusted++;
        }
        landed=true;
        planted(p);if(!s?.contact)continue;
        assert.equal(s.paw,button===1?'left':'right');
        const chosen=p.rig[s.hand];
        const padX=f.x+chosen[6]*scale/108,padY=f.y+chosen[7]*scale/108;
        assert(Math.hypot(x-padX,y-padY)<1e-7);
        const support=p.rig[s.hand==='frontL'?'frontR':'frontL'];
        assert(Math.hypot(support[6]-s.x,support[7]-s.y)>7);
        // The chest can turn across the centre. Compare to the actual
        // shoulder midpoint, not the centre of the entire cat.
        assert.equal(Math.sign(chosen[0]-p.rig.shoulder[0]),s.hand==='frontL'?-1:1);
        hits.push({hand:s.hand,side:s.side,back:s.rear>.5});contactFrames++;
      }
      assert(hits.length);contacts.push(hits[0])
    }
    const [left,right]=contacts;
    assert.notEqual(left.hand,right.hand);
    assert.equal(left.back,right.back);
    // A rapid sequence before the previous return stroke has finished.
    const serials=new Set(),buttons=[];
    for(let i=0;i<3*hz;i++){
      const period=Math.round(hz*.105);
      if(i%period===0&&i<period*8)f.press(x,y,2-(i/period)%2);
      else f.release(x,y,scale);
      const p=tick();planted(p);
      const s=p.strike;
      if(s?.contact&&!serials.has(p.serial)){
        serials.add(p.serial);buttons.push(s.button);
        assert.equal(s.hand,pawSide(s.button,s.rear)>0?'frontR':'frontL');
        const hit=p.rig[s.hand];
        assert(Math.hypot(f.x+hit[6]*scale/108-x,f.y+hit[7]*scale/108-y)<1e-7);
      }
    }
    assert.deepEqual(buttons,[2,1,2,1,2,1,2,1]);
    pairs++;
  }
  // Strike immediately beside the supporting paw or under the face.
  for(let button of [1,2])for(let i=0;i<16;i++)for(let r of [4,8,17,22,28,35,44,54]){
    const f=new Follower(300,300);
    const x=300+r*sin(i*TAU/16),y=300+r*cos(i*TAU/16);
    let contacts=0;
    for(let j=0;j<83;j++){
      f.follow(x,y,108,[0,0,600,600],false);
      if(j===48)f.tap(x,y,button);
      const {rig,strike:s}=f.step(1/60,108);
      if(!s?.contact)continue;
      const brace=rig[s.hand==='frontR'?'frontL':'frontR'];
      assert(Math.hypot(brace[6]-s.x,brace[7]-s.y)>12);
      assert(Math.hypot(rig.head[0]-s.x,rig.head[1]-s.y)>25);
      contacts++;
    }
    assert(contacts);
  }
  for(let sign of [-1,1])for(let rear of [0,1]){
    const pad=t=>solvePaw(t,sign,sign*(rear?26:42),rear?-40:20,sign===1?1:2,rear);
    const at=pad(.375),early=pad(.23),ready=pad(.19),before=pad(.335);
    const initial=Math.hypot(early.x-ready.x,early.y-ready.y);
    const last=Math.hypot(at.x-before.x,at.y-before.y);
    assert(last>3*initial,'No impact acceleration');
    assert(pad(.43).compression>.96&&pad(.58).recoil>.6);
    assert(at.contact&&pad(.488).contact&&!pad(.5).contact);
  }
  assert.equal(adjusted,0,"unexpected sidestep on an axial or diagonal tap");
  console.log({samePointPairs:pairs,adjusted,contactFrames,plantedFrames,maxDrift,accelerationAndRecoil:true})
}
