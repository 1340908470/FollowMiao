const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=['cat','motion'].map(n=>fs.readFileSync((process.argv[2]||'Source')+'/'+n+'.js','utf8')).join('\n');
vm.runInNewContext(src+'\n('+probe+')()', {console,assert})
function probe(){
 let n=0,min=1e4,near=0,slip=0,peak=0,steps=0,bad=0;
 const out=[];
 for(const up of [false,true])for(const hz of [60,120])for(const speed of [110,300,480]){
  for(let ang=-90;ang<=90;ang+=15){
   const f=new Follower(600,600),N=Math.round(125*hz/speed),sig=up?-1:1;
   let worst=500,info='',last;
   for(let i=-hz;i<2*N+hz/2;i++){
    let t=Math.max(0,Math.min(i,2*N-i))*speed/hz;
    const x=640+cos(ang*degree)*t,y=600+sig*20+sin(ang*degree)*t;
    f.follow(x,y,108,[0,0,1200,1200],false);
    if(!i)f.press(x,y,1);
    const p=f.step(1/hz,108),s=p.strike;
    if(!s?.grip||s.age<.126)continue;
    const hand=p.rig[s.side===1?'frontR':'frontL'],h=p.rig.head,r=p.rig;
    const gap=Math.hypot(h[0]-hand[6],h[1]-hand[7]);
    if(gap<worst){
      worst=gap; const g=f.held.grip;
      info=[up,hz,speed,ang,i,N,s.x,s.y,h[0],h[1],g.restX,g.restY,g.route].map(x=>Math.round(x)).join(' ')
    }
    const hips=['rearL','rearR'].map(k=>[r[k][6]+f.x,r[k][7]+f.y]);
    if(last&&ang===0&&speed===110&&i<N&&i>hz*.3&&!up){
      const dist=Math.min(...last.map(([x,y],j)=>Math.hypot(hips[j][0]-x,hips[j][1]-y)));
      slip+=dist;peak=Math.max(dist,peak);steps++;if(dist>.01)bad++;
    }
    last=hips;
    min=Math.min(min,gap);
    if(gap<25)near++;
    n++;
   }
   out.push([+worst.toFixed(2),info])
  }
 }
 console.log({min,n,near,slip,peak,steps,bad})
 console.log(out.sort((a,b)=>a[0]-b[0]).slice(0,10))
}
