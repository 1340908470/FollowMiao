'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=['cat','motion'].map(n=>fs.readFileSync('Source/'+n+'.js','utf8')).join('\n');
vm.runInNewContext(src+'\n('+check+')()', {console,assert});
function check(){
  const size=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  let total=0,overlap=0,grips=0,minGap=Infinity;
  for(const label of ['grip','pull','high','walk','run','play','stretch','left','right']){
    for(let dir=0;dir<8;dir++)for(let i=0;i<50;i++){
      const t=i/50,angle=(i/49*150-75)*degree,side=dir>3?1:-1;
      const both=label==='grip'||label==='pull';
      let p={id:label,dir,t};
      if(both){
        const distance=45+2*(dir%4),u=cos(angle)*side*distance,v=sin(angle)*distance;
        const s=gripPose(u,v,side,label==='pull'?1:0,1);
        p={t,id:'drag',strike:s}
      }
      if(label==='high')p={t,id:dir>3?'left':'right',dir:[sin((dir%4)*.26),-cos((dir%4)*.26)]};
      const rig=rigFor(p),z=legDepth(rig,'frontR');
      total++;
      if(abs(z)<.1)continue;
      const near=limbJoints(rig,z>0?'frontR':'frontL'),far=limbJoints(rig,z<0?'frontR':'frontL');
      if(both){
        // Test perspective only for settled two-paw holds. A walking
        // stride or an individual swat can extend either limb farther.
        assert(z*side>0,'wrong foreground shoulder '+label);
        const gap=size(near[0],near[3])-size(far[0],far[3]);
        minGap=min(minGap,gap);
        assert(gap>0,'projected span inversion '+label+' '+dir+' '+i);
        assert(size(near[3],[p.strike.x,p.strike.y])<1e-6,'primary pad slips');
        assert(size(far[3],near[3])<11,'support lost the wrist');
        if(abs(p.strike.x)>=32){
          // In profile the far arm must be concealed. Check the actual
          // surface, not just the pad centres or the difference in spans.
          const close=legSections(rig[side>0?'frontR':'frontL'],null,1.04);
          const distant=legSections(rig[side>0?'frontL':'frontR'],null,1.04);
          for(const q of distant)for(let k=0;k<8;k++){
            const point=[q[0]+q[2]*cos(k*TAU/8),q[1]+q[2]*sin(k*TAU/8)];
            assert(close.some(t=>size(t,point)<t[2]+.25),'far arm visible in profile')
          }
        }
        grips++;
      }
      for(let j=0;j<4;j++)if(size(near[j],far[j])<13){
        assert(near[j][2]<=far[j][2],'paint order disagrees at overlapping joint '+j+' '+label);
        overlap++;
      }
    }
  }
  assert.equal(grips,800);
  assert(overlap>500);
  // The click has anatomical labels. The grip has directional ones.
  // Track the actual loaded arm across that boundary, including a hold
  // over the opposite shoulder, rather than comparing two slot names.
  let transfers=0,step=0,shade=0;
  for(const deg of [-101,-60,-36,0,36,60,101]){
    const f=new Follower(310,290),hz=160;
    const x=310+105*sin(deg*degree),y=290-105*cos(deg*degree);
    let last;
    for(let i=-hz;i<=hz/2;i++){
      const u=x+(i===hz/2?(deg>=0?5.6:-5.6):0);
      f.follow(u,y,108,[0,0,1200,900],false);
      if(!i)f.press(x,y,1);
      const p=f.step(1/hz,108),s=p.strike;
      if(i<hz/2-1)continue;
      const name=s.hand||(s.side>0?'frontR':'frontL');
      const r=p.rig,j=limbJoints(r,name),z=legDepth(r,name);
      if(!last){
        assert(s.contact);
        last={j,z,rear:legDepth(r,'rearR')};
      }else{
        assert(s.grip);
        shade=max(shade,abs(last.z-z),abs(last.rear-legDepth(r,'rearR')));
        step=max(step,size(last.j[1],j[1]),size(last.j[2],j[2]));
        transfers++;
      }
    }
  }
  assert.equal(transfers,7);
  assert(shade<.06,'one-frame light reversal '+shade);
  assert(step<1.65,'wrist jump at pickup '+step);
  console.log({total,grips,overlap,minGap,transfers,step,shade});
}
