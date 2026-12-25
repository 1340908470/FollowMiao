'use strict';
// Exercise the same joint solver and projected stroke used by both renderers.
// These bounds describe this cartoon, not veterinary ranges of motion.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const script=['cat','motion'].map(n=>fs.readFileSync('Source/'+n+'.js','utf8')).join('\n');
vm.runInNewContext(script+'\n('+check+')()',{console,assert});
function check(){
  const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
  const gap=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const angle=(p,q,r)=>{
    const a=dist(p,q),b=dist(q,r),c=dist(p,r);
    return Math.acos(clamp((a*a+b*b-c*c)/(2*a*b),-1,1))/degree;
  };
  // Shortest distance between the two upper arms, including their
  // interiors. The bones may overlap on screen when a paw crosses.
  const separation=([a,b],[c,d])=>{
    const diff=(u,v)=>u.map((n,i)=>n-v[i]);
    const dot=(u,v)=>u.reduce((s,n,i)=>s+n*v[i],0);
    const u=diff(b,a),v=diff(d,c),w=diff(a,c);
    const A=dot(u,u),B=dot(u,v),C=dot(v,v),D=dot(u,w),E=dot(v,w);
    const determinant=A*C-B*B;
    const guess=determinant>1e-8?clamp((B*E-C*D)/determinant):0;
    const j=clamp((B*guess+E)/C),i=clamp((B*j-D)/A);
    return Math.hypot(...w.map((n,k)=>n+i*u[k]-j*v[k]));
  };
  let reaches=0,frames=0,segments=0,maxError=0,rootTravel=0,fastest=0;
  let minFlex=180,minUnfold=180,tipError=0,minNeck=180,minWrist=180;
  let minClearance=99,maxElbowStep=0;
  const bounds=[0,0,960,720];
  for(const hz of [60,160])for(const size of [56,108])
  for(const deg of [-60,-48,-36,-27,-10,0,10,27,36,48,60,null])for(const button of [1,2]){
    const f=new Follower(440,350);
    const x=440+size*sin(deg*degree),y=350-size*(deg===null?.18:cos(deg*degree));
    const label=[hz,size,deg??'close',button].join('/');
    const step=()=>{f.follow(x,y,size,bounds,false);return f.step(1/hz,size)};
    for(let i=0;i<hz;i++)step();
    f.tap(x,y,button);
    let hit=false,coiled=180,last={},atRest,priorBend;
    for(let i=0;i<.74*hz;i++){
      const p=step(),r=p.rig,s=p.strike;
      if(!s)continue;
      assert(s.high,label);
      frames++;
      for(const name of ['frontL','frontR','rearL','rearR']){
        const chain=limbJoints(r,name),leg=r[name];
        const expected=name.startsWith('front')?lengths.front:lengths.rear;
        assert(chain.flat().every(Number.isFinite),label+' non-finite joint');
        for(let j=0;j<3;j++){
          const error=abs(dist(chain[j],chain[j+1])-expected[j]);
          maxError=max(maxError,error);segments++;
          assert(error<1e-6,label+' changed segment '+name);
        }
        const path=jointStroke(r,name,leg,chain);
        assert(path.every(q=>q.every(Number.isFinite)&&q[2]>0),label+' invalid stroke');
        assert(gap(path.at(-1),leg.slice(6))<1e-7,label+' stroke detached from pad');
        assert(gap(chain[3],leg.slice(6))<1e-7,label+' bad pad projection');
        rootTravel=max(rootTravel,gap(chain[0],leg));
        if(last[name]){
          for(let j=0;j<4;j++){
            const delta=gap(last[name][j],chain[j])*hz/160;
            fastest=max(fastest,delta);
          }
        }
        last[name]=chain;
        if(name!==s.hand)continue;
        const bend=angle(...chain);
        if(!atRest)atRest=bend;
        if(priorBend&&p.t>.23&&p.t<.53)
          maxElbowStep=max(maxElbowStep,abs(bend-priorBend)*hz/160);
        priorBend=bend;
        if(p.t>.12&&p.t<.29)coiled=min(coiled,bend);
        if(!s.contact)continue;
        hit=true;
        minFlex=min(minFlex,atRest-coiled);
        minUnfold=min(minUnfold,bend-coiled);
        minWrist=min(minWrist,angle(...chain.slice(1)));
        const mid=(a,b)=>[0,1].map(j=>.5*(r[a][j]+r[b][j]));
        const neck=angle(mid('rearL','rearR'),mid('frontL','frontR'),r.head.slice(0,2));
        minNeck=min(minNeck,neck);
        const d=size/108;
        tipError=max(tipError,Math.hypot(f.x+d*chain[3][0]-x,f.y+d*chain[3][1]-y));
      }
      minClearance=min(minClearance,separation(last.frontL,last.frontR));
    }
    assert(hit,label+' no contact');
    reaches++;
  }
  assert(tipError<1e-6&&rootTravel<1e-6,'detached pad or shoulder');
  assert(minClearance>13,'upper arms intersected during a cross-body reach');
  assert(minFlex>15&&minUnfold>45,'lift must flex the elbow before extension');
  assert(minWrist>125,'wrist still folded at contact');
  assert(minNeck>105,'head bent back over the shoulder');
  assert(fastest<7&&maxElbowStep<11,'joint snapped during reach');
  console.log({reaches,frames,segments,maxError,tipError,rootTravel,fastest,minFlex,minUnfold,minWrist,minNeck,minClearance,maxElbowStep});
}
