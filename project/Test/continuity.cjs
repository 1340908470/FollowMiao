'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const script=['cat','motion'].map(n=>fs.readFileSync('Source/'+n+'.js','utf8')).join('\n');
vm.runInNewContext(script+'\n('+check+')()',{console,assert});
function check(){
  let returns=0,backtrack=0,slip=0,samples=0;
  // Track actual motion relative to the rendered spine, independently of
  // the controller's desired heading. A pivot on the spot is allowed.
  for(const size of [56,108])for(const speed of [110,340,600,960]){
    const f=new Follower(700,480);
    let last;
    for(let i=0;i<320;i++){
      const t=i/60,x=704+speed*(1.8-abs(t%3.6-1.8));
      f.follow(x,480,size,[0,0,3000,960],false);
      const p=f.step(1/60,size),r=p.rig;
      if(last&&(p.id==='run'||p.id==='walk')){
        const dx=f.x-last.x;
        if(abs(dx)>.1&&abs(r.head[0]-r.hip[0])>1&&dx*(r.head[0]-r.hip[0])<0)backtrack+=abs(dx);
        if(size===56&&speed===110&&i>50&&i<90&&p.id==='walk'){
          const pads=['frontL','frontR','rearL','rearR'].filter(k=>r[k][7]>37);
          if(pads.length){
            slip+=min(...pads.map(k=>abs(dx+(r[k][6]-last.r[k][6])*size/108)));
            samples++;
          }
        }
        if(i>120&&i<191&&dx<-.5&&r.head[0]<r.hip[0])returns++;
      }
      last={x:f.x,r};
    }
  }
  assert(returns>200&&backtrack<1,'running backwards '+backtrack);
  assert(samples>20&&slip/samples<.18,'stance foot sliding');
  const size=56,bounds=[0,0,1000,700];
  let grip=0,peakTail=0,peakBody=0,peakHead=0;
  for(const pattern of ['circle','horizontal','diagonal']){
    resetPet(450,350);
    let last;
    for(let i=0;i<424;i++){
      const t=i/60,k=ease((t-1.1)/1.8)-ease((t-3)/1.6);
      const [x,y]=pattern==='circle'?[450+190*sin(2.4*t),320+180*cos(2.4*t)]:
        pattern==='horizontal'?[450+240*sin(3*t),320+18*cos(3*t)]:[180+620*k,590-440*k];
      const start=pattern==='horizontal'?29:61;
      const [cx,cy]=advance(1/60,x,y,bounds,i===start?1:0,x,y,size,1,false,0,i>=start&&i<=330);
      const p=desktopFrame,s=p.strike,head=p.rig.head,tail=p.tailPoints.at(-1);
      if(i>start+14&&i<=330)assert(s?.grip,pattern+' dropped drag');
      // Allow the finite reach from the down point to the live pointer
      // at pickup. Thereafter the paw must stay pinned through every turn.
      if(s?.grip&&s.age>=.126){
        const paw=p.rig[s.side===1?'frontR':'frontL'];
        assert(Math.hypot(cx+paw[6]*size/108-x,cy+paw[7]*size/108-y)<1e-6);
        if(s.exchange>.8)assert(Math.hypot(s.x-head[0],s.y-head[1])>20,'grip crossed face');
        grip++;
      }
      if(i>start&&i<330){
        peakBody=max(peakBody,Math.hypot(cx-last.cx,cy-last.cy));
        peakHead=max(peakHead,Math.hypot(head[0]-last.head[0],head[1]-last.head[1]));
        peakTail=max(peakTail,Math.hypot(tail[0]-last.tail[0],tail[1]-last.tail[1]));
      }
      last={cx,cy,head,tail};
    }
    assert(!desktop.held&&!desktopFrame.strike);
  }
  console.log({backtrack,meanStanceSlip:slip/samples,grip,peakBody,peakHead,peakTail});
  assert(grip>=790&&peakBody<17&&peakHead<9&&peakTail<14,'drag turn discontinuity');
}
