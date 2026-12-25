// All positions are in a 132-unit square. Feet, head, ears, tail and pupils
// have their own pivots. Both Canvas and the desktop CG draw this same rig.
const TAU=2*Math.PI, sin=Math.sin, cos=Math.cos, abs=Math.abs, max=Math.max, min=Math.min;
const clamp=(v,a=0,b=1)=>min(b,max(a,v)), mix=(a,b,k)=>a+(b-a)*k;
function ease(t){ t=clamp(t);return t*t*(3-2*t) }
function pulse(t,inEnd,outStart){return ease(t/inEnd)*ease((1-t)/(1-outStart))}
const paper='#FCFCFA', ink='#060606', tomato='#F7BD2E', honey='#F7BD2E';
const coats=[
  {name:'芝麻',base:'#101012',eye:'#FFC72C',line:'#292929'},
  {name:'橘子',base:'#F49531',eye:'#3B2315',line:'#CB6C25'},
  {name:'糯米',base:'#FFFEF6',eye:'#27241D',line:'#CCCAC3'},
  {name:'芋泥',base:'#898895',eye:'#FFE180',line:'#666572'}
];
const clips=[
  ['sit','坐好',32,3.4],['walk','散步',16,.73],['run','飞奔',24,.46],
  ['left','左爪',24,.399],['right','右爪',24,.399],['both','抱抱',20,.86],
  ['play','扑球',20,.85],['meow','喵呜',24,1.28],
  ['curious','歪头',24,1.72],['dizzy','晕乎乎',32,2.05],['stretch','伸懒腰',28,2.05],
  ['drag','拖动',24,.84],['nap','趴下',24,1.25],['sleep','打盹',32,3.4],['wake','睡醒',24,1.36]
].map(([id,title,frames,duration])=>({id,title,frames,duration}));
const clipMap=Object.fromEntries(clips.map(a=>[a.id,a]));
const dirs=Array.from({length:8},(_,i)=>[sin(i*TAU/8),cos(i*TAU/8)]);

// Short path data: an initial point, then line pairs, quadratic or cubic segments.
function pen(c){
  function trace(a){
    c.beginPath();c.moveTo(a[0],a[1]);
    for(let i=2;i<a.length;){
      let z=a[i++];
      if(typeof z==='number')c.lineTo(z,a[i++]);
      else if(z.length===6)c.bezierCurveTo(...z);
      else if(z.length===4)c.quadraticCurveTo(...z);
      else c.closePath();
    }
  }
  function end(f,s,w){
    if(f){c.fillStyle=f;c.fill()}
    if(s&&w){c.strokeStyle=s;c.lineWidth=w;c.stroke()}
  }
  function e(f,x,y,a,b=a,s=null,w=0,r=0){
    c.beginPath();c.ellipse(x,y,a,b,r,0,TAU);end(f,s,w);
  }
  function p(f,s,w,...a){trace(a);end(f,s,w)}
  function l(s,w,...a){p(null,s,w,...a)}
  function at(x,y,r=0,a=1,b=a){c.save();c.translate(x,y);if(r)c.rotate(r);if(a!==1||b!==1)c.scale(a,b)}
  function cut(...a){c.save();trace(a);c.clip()}
  // Canvas, CG and the Windows bridge retain the current path after painting.
  // Reuse it for all three passes, including the clip saved for interior detail.
  function silhouette(path,color,edge){
    trace(path);c.closePath();
    end(edge,edge,5.7);end(color,null,0);
    c.save();c.clip()
  }
  function back(){c.restore()}
  return {e,p,l,at,cut,back,silhouette};
}
function sparkle(c,x,y,r,col=honey,rot=0){
  const {p,at,back}=pen(c);at(x,y,rot,r);
  p(col,null,0,0,-1,[.13,-.16,.78,0],[.12,.16,0,1],[-.13,.16,-.78,0],[-.12,-.16,0,-1]);back();
}
function pawPrint(c,x,y,size,rotation,col){
  const {e,at,back}=pen(c);at(x,y,rotation,size/18);
  e(col,-3,3,4.6,3.5,null,0,-.36);e(col,3,3,4.6,3.5,null,0,.36);e(col,0,1,4);
  e(col,-7.5,-2.4,2.35,3.2,null,0,-.48);e(col,7.5,-2.4,2.35,3.2,null,0,.48);
  e(col,-2.85,-6.2,2.35,3.3,null,0,-.12);e(col,2.85,-6.2,2.35,3.3,null,0,.12);back();
}
function yarn(c,x,y,r,rotation=0){
  const {at,back,p,l,e,cut}=pen(c);at(x,y,rotation,r/30);
  const d='#C88B14',t='#F9C43B',u='#FFE799';
  e(t,0,0,29,29,d,1.8);c.save();c.clip();
  p('#EFB42F',null,0,-30,1,[-17,26,12,23,30,-9],30,31,-30,31,[]);
  for(let i=-36;i<36;i+=6)l(d,1.4,-28,i,[-8,i-4,3,i-11,12,i-24]);
  p(t,d,1.5,-31,7,[-12,3,4,-5,14,-28],34,-28,33,0,[9,16,-9,24,-32,25],[]);
  for(let i=0;i<3;i++)l(d,1.4,-31,12+i*5,[-5,6+i*5,11,0+i*4,20+i*5,-27]);
  p(t,d,1.55,-9,32,[3,21,11,7,34,2],34,34,[]);
  l(d,1.45,0,31,[9,21,16,13,32,9]);l(d,1.45,10,31,[20,21,25,17,33,16]);
  p(t,d,1.4,-31,-17,[-11,-16,9,2,15,32],-2,34,[-8,16,-16,4,-35,3],[]);
  for(let i=0;i<2;i++)l(d,1.5,-31,-10+i*6,[-13,-10+i*7,2-i*5,10,9-i*6,32]);
  l(u,2.8,-23,-11,[-18,-9,-14,-6]);l(u,2.8,2,-16,[5,-19,7,-22]);back();back();
}
// Merge the posed curves BEFORE drawing. A high-resolution binary silhouette
// gives one consistent outline across moving joints. Filter it along its
// perimeter to round the inside of each join without blunting the ears.
const ellipseSamples=Array.from({length:28},(_,i)=>[cos(i*TAU/28),sin(i*TAU/28)]);
let spareContour;
function envelope(accel){
  const z=2,N=320,O=N/2;
  const scratch=spareContour||{mask:new Uint8Array(N*N)};
  spareContour=null;
  const mask=scratch.mask;
  mask.fill(0);
  const rows=accel?null:(scratch.rows??=Array.from({length:N},()=>[]));
  const stack=[];
  let m=[z,0,0,z,O,O],first=N*N;
  function at(x,y,r=0,w=1,h=w){
    stack.push(m);const [a,b,c,d,u,v]=m,i=cos(r),j=sin(r);
    m=[(a*i+c*j)*w,(b*i+d*j)*w,(c*i-a*j)*h,(d*i-b*j)*h,u+a*x+c*y,v+b*x+d*y]
  }
  function back(){m=stack.pop()}
  function polygon(A){
    if(accel){
      first=min(first,accel.raster(mask.buffer,m,A));
      return;
    }
    let lo=N,hi=0,[a,b,c,d,u,v]=m;
    let x=a*A[0]+c*A[1]+u,y=b*A[0]+d*A[1]+v;
    for(let i=2;i<=A.length;i+=2){
      let j=i===A.length?0:i,X=a*A[j]+c*A[j+1]+u,Y=b*A[j]+d*A[j+1]+v;
      let start=max(1,Math.ceil(min(y,Y)-.5)),end=min(N-1,Math.ceil(max(y,Y)-.5));
      lo=min(lo,start);hi=max(hi,end);
      for(let r=start;r<end;r++)rows[r].push(clamp(Math.round(x+(r+.5-y)*(X-x)/(Y-y)),1,N-1));
      x=X;y=Y;
    }
    for(let i=lo;i<hi;i++){
      let row=rows[i];
      if(row.length===2){
        if(row[0]>row[1]){const t=row[0];row[0]=row[1];row[1]=t}
      }else if(row.length>2)row.sort((a,b)=>a-b);
      for(let j=0;j<row.length-1;j+=2)if(row[j+1]>row[j]){
        let index=i*N+row[j];first=min(first,index);mask.fill(1,index,i*N+row[j+1]);
      }
      row.length=0
    }
  }
  function shape(x,y,...arr){
    let A=[x,y];
    for(let i=0;i<arr.length;){
      let seg=arr[i++];
      if(typeof seg==='number'){x=seg;y=arr[i++];A.push(x,y)}
      else if(seg.length){
        let [a,b,c,d,e,f]=seg;
        if(seg.length===4){e=c;f=d;c=mix(e,a,2/3);d=mix(f,b,2/3);a=mix(x,a,2/3);b=mix(y,b,2/3)}
        for(let j=1;j<=14;j++){
          let t=j/14,v=1-t;
          A.push(v*v*v*x+3*t*v*v*a+3*t*t*v*c+t*t*t*e,v*v*v*y+3*t*v*v*b+3*t*t*v*d+t*t*t*f);
        }
        x=e;y=f;
      }
    }
    polygon(A)
  }
  function soft(x,y,w,h,r=0){
    const A=[],a=cos(r),b=sin(r);
    for(let j=0;j<28;j++){
      const dx=w*ellipseSamples[j][0],dy=h*ellipseSamples[j][1];
      A.push(x+dx*a-dy*b,y+dx*b+dy*a)
    }
    polygon(A)
  }
  function outline(){
    // Walk the boundary with the solid side to the right.
    const [X,Y,temp,fx,fy,gx,gy]=scratch.buffers??=Array.from({length:7},()=>new Float64Array(3600));
    const offset=[1,N,-1,-N],right=[0,-1,-1-N,-N];
    let i=first,dir=0,n=0;
    do{
      X[n]=(i%N-O)/z;Y[n++]=((i/N|0)-O)/z;
      i+=offset[dir];
      let d=(dir+3)%4;
      if(mask[i+right[d]])dir=d;
      else if(!mask[i+right[dir]])dir=(dir+1)%4;
    }while(i!==first&&n<X.length);
    // Two box filters approximate a Gaussian. Stronger smoothing on concave
    // vertices keeps adjoining shoulders continuous during foreshortening.
    function blur(A,k,B){
      let sum=0;
      for(let j=-k;j<=k;j++)sum+=A[(j+n)%n];
      for(let j=0;j<n;j++){
        B[j]=sum/(k*2+1);sum+=A[(j+k+1)%n]-A[(j+n-k)%n]
      }
      return B
    }
    if(n<30)return false;
    blur(blur(X,5,temp),5,fx);blur(blur(Y,5,temp),5,fy);
    blur(blur(X,11,temp),10,gx);blur(blur(Y,11,temp),10,gy);
    let ax=[],ay=[];
    for(let j=0;j<n;j+=6){
      const l=(j+n-11)%n,r=(j+11)%n;
      let bend=(fx[r]-fx[l])*(gy[j]-fy[j])-(fy[r]-fy[l])*(gx[j]-fx[j]);
      let k=ease((1.8-bend)/6);
      ax.push(mix(fx[j],gx[j],k));ay.push(mix(fy[j],gy[j],k))
    }
    let L=ax.length,path=[(ax[0]+ax[L-1])/2,(ay[0]+ay[L-1])/2];
    for(let j=0;j<L;j++){
      let k=(j+1)%L;path.push([ax[j],ay[j],(ax[j]+ax[k])/2,(ay[j]+ay[k])/2])
    }
    return path
  }
  function finish({silhouette},color,edge){
    if(first===N*N){spareContour=scratch;return false}
    const path=accel?accel.outline(mask.buffer,first):outline();
    spareContour=scratch;
    if(!path)return false;
    silhouette(path,color,edge);return true
  }
  // Subpixel coverage from the surfaces already drawn behind a limb.
  // Use the same coordinate system as polygon(), including pixel centres.
  function coverage(x,y){
    x=x*z+O-.5;y=y*z+O-.5;
    if(x<0||x>=N-1||y<0||y>=N-1)return 0;
    const i=(y|0)*N+(x|0),u=x-(x|0);
    return mix(mix(mask[i],mask[i+1],u),mix(mask[i+N],mask[i+N+1],u),y-(y|0))
  }
  return {at,back,shape,soft,coverage,finish}
}

// A bound has two separate support phases. Each row gives shoulder, hip,
// forepaw and hind paw (forward distance, height in the drawing). Read down
// the two paw columns: a planted paw always goes aft relative to the trunk.
const bound=[
  [17,12,-19, 4,  36,40, -42,21], // forepaw makes contact
  [16,16,-18, 5,  23,40, -32,23],
  [15,17,-14, 3,  10,40, -19,25],
  [12,14,-11, 2,  -3,40,  -8,31],
  [10,10, -9, 5, -14,32,   3,38],
  [ 9, 8, -8,11,  -9,26,   0,40], // body gathered over hind paws
  [10, 7,-11,14,   2,24, -13,40],
  [14, 4,-15,12,  16,23, -26,40],
  [18, 2,-20, 8,  30,22, -39,39], // push off
  [21, 1,-23, 3,  44,19, -49,26],
  [23, 2,-24, 0,  51,20, -52,18], // extension in the air
  [21, 6,-22, 1,  47,29, -49,18]
];
// A foot travels 32 units relative to the body during half a cycle.
// The return curve matches the ground velocity at both ends.
const walkingStride=64,runningStride=156;
function walkStep(phase){
  const k=2*(phase-Math.floor(phase));
  const u=clamp(k-1);
  return [walkingStride*(.25-.5*k+ease(u)),12.4*sin(Math.PI*u)**2]
}
function gait(phase){
  const a=(phase+2)%1*bound.length,j=Math.floor(a),t=a-j;
  return bound[j].map((v,i)=>{
    const prev=bound[(j+11)%12][i],next=bound[(j+1)%12][i],end=bound[(j+2)%12][i];
    return v+.5*t*((next-prev)+t*((2*prev-5*v+4*next-end)+t*(-prev+3*v-3*next+end)))
  })
}
// The end effector is the rounded pad. Its offset is measured from the
// current body centre, in local art units. No cursor coordinates are drawn
// in place of the paw.
// Buttons name the cat's own paws. Screen projection reverses in a front
// view. Keep that identity even if an edge forces a cross-body reach.
function pawSide(button,rear){
  return (button===1?1:-1)*(rear>.5?-1:1)
}
function solvePaw(t,side,u,v,button,rear=0){
  const start=.185,land=.375,release=.495;
  const contact=t>=land&&t<=release;
  const projected=button===3?side:pawSide(button,rear);
  const hand=projected>0?'frontR':'frontL';
  const high=rear>.5 && v<0;
  const lane=abs(u)>(high?12:6)?Math.sign(u):projected;
  const cross=lane!==projected,raised=ease((18-v)/40);
  const cast=high&&button!==3&&cross;
  const wind=high?(cast?ease((t-.003)/.181):ease((t-.037)/.171)):ease(t/.191);
  const coil=ease(t/start)*(1-ease((t-start)/(land-start)));
  // Accelerate *into* the target. The charge stores tension in the rear
  // legs, then the shoulder follows through while the pad is pinned.
  const z=clamp((t-start)/(land-start)),attack=z*z*(.78+.22*z);
  const compression=ease((t-land)/.055)*(1-ease((t-.43)/.115));
  const recoil=ease((t-release)/.118)*(1-ease((t-.615)/.19));
  const fold=ease((t-.58)/.42);
  const extend=attack*(1-fold);
  // A raised target is approached in front of the chest. The paw
  // stays down until the neck has started extending.
  const arc=sin(attack*Math.PI),backArc=sin(Math.PI*fold);
  const restX=projected*11,restY=37;
  let x,y;
  if(high){
    // Fold the wrist to the breast, then let it run ahead of the
    // shoulder. The return overlaps the unfolding of the support paw.
    const overhead=1-ease((abs(u)-12)/8);
    const start=.183-.03*overhead;
    const drive=clamp((t-start)/(land-start))**(1.92-.29*overhead);
    const fall=ease((t-release-.023)/.305);
    const load=wind*(1-ease((t-.623)/.377));
    const reach=drive*(1-fall);
    const azimuth=ease((abs(u)-12)/9);
    // The pad appears beside the muzzle on the way up. It returns
    // inside that arc so the elbow clears the other shoulder.
    const ready=mix(projected*21,lane*(cross?24.1:32),azimuth);
    const arcOut=(cross?3.65:2.9)+1.7*overhead-4.2*fall;
    x=mix(mix(restX,ready-lane*fall*5.2,load),u,reach)+lane*arcOut*sin(reach*Math.PI);
    // Clear the planted wrist vertically before passing it in projection.
    if(cross)x-=lane*4.5*azimuth*sin(load*Math.PI)*(1-reach);
    y=mix(mix(restY,(cross?1:3)+3*fall,load),v,reach);
    if(cast&&t<land){
      // Give the far paw a readable anticipation on its own side.
      // Its lateral sweep leads the vertical thrust in front of the chest.
      const launch=clamp((t-.19)/(land-.19)),ramp=.36;
      const sweep=(launch<ramp?.5*launch*launch/ramp:launch-.5*ramp)/(1-.5*ramp);
      const cocked=projected*(29-.3*max(0,abs(u)-30));
      const bow=sin(sweep*Math.PI);
      x=mix(mix(restX,cocked,wind),u,sweep)+lane*bow*clamp(5.4-(abs(u)-30)*.27,1,5.4);
      y=mix(mix(restY,-.5,wind),v,sweep)+6.35*bow;
    }
  }else{
    // Lift the chosen paw into clear space, outside the cheek. The
    // nose tips after it and the weight goes down at contact.
    const low=ease((v+8)/40);
    const readyX=projected*(33+3*low);
    const readyY=mix(-12-10*raised,-6,low);
    const sweep=cross?ease((t-.195)/.18):attack;
    x=mix(mix(restX,readyX,wind),u,sweep)+projected*(cross?0:3)*arc;
    y=mix(mix(restY,readyY,wind),v,attack)+(cross?5:-3)*arc;
    if(t>release){
      x=mix(u,restX,fold)+lane*((cross?9:11+3*raised)*(1-.56*low)*backArc+(raised*4-2)*recoil);
      y=mix(v,restY,fold)+(raised*13-5)*recoil;
    }
  }
  if(contact){x=u;y=v}
  return {side,x,y,u,v,contact,extend,coil,button,rear,hand,compression,recoil,
    high,lane,cross,wind,fold,raised,paw:button===1?'left':button===2?'right':'both'}
}
function sampleStrike(p){
  if(p.strike)return p.strike;
  if(p.id!=='left'&&p.id!=='right')return null;
  const [dx,dy]=Array.isArray(p.dir)?p.dir:dirs[p.dir]||dirs[0];
  const rear=ease((-dy-.05)/.43);
  const button=p.id==='left'?1:2,side=pawSide(button,rear);
  // The direction control in the sheet uses the same target as the
  // interactive pose. Both buttons aim at the same dot when viewed from behind.
  const u=mix(side*43+dx*2,dx*48,rear);
  return solvePaw(p.t??0,side,u,mix(3+9*abs(dx),dy*48,rear),button,rear);
}
function gripPose(x,y,side,stride,age){
  return {side,x,y,grip:true,stride,age,brace:ease((age-.034)/.148),contact:false,button:1,extend:1,coil:0,
    rear:ease((-y/max(Math.hypot(x,y),1)-.05)/.43)}
}
// A side view foreshortens the supporting arm behind the leading
// foreleg. Take a true sub-curve, including its endpoint tangents,
// so its elbow cannot peek through a free edge as the wrist bends.
// Turning towards the camera opens the two shoulders again.
function bracingArm(lead,s){
  const {side,exchange=0}=s;
  const front=chestView(s),back=s.rear*(1-ease((abs(s.x)-5)/24));
  const open=clamp(front+.88*back);
  const arm=[];
  for(let i=0;i<2;i++){
    const a=lead[i],b=lead[i+2],c=lead[i+4],d=lead[i+6];
    const lo=.12,hi=.83+.17*ease(exchange);
    const point=t=>a*(1-t)**3+3*b*(1-t)**2*t+3*c*(1-t)*t*t+d*t**3;
    const tangent=t=>((b-a)*(1-t)**2+2*(c-b)*t*(1-t)+(d-c)*t*t)*(hi-lo);
    arm[i]=point(lo);arm[i+2]=arm[i]+tangent(lo);
    arm[i+6]=point(hi);arm[i+4]=arm[i+6]-tangent(hi);
  }
  arm[8]=lead[8]*.78;arm[9]=lead[9]*.69;
  if(open>0){
    const other=foreleg(-side*6,lead[1]+1,s.x-side*6*(1-exchange),s.y,-side*.45,.1);
    other[8]=6.55;other[9]=5.18;
    for(let i=0;i<10;i++)arm[i]=mix(arm[i],other[i],open)
  }
  return arm
}
function chestView(s){
  return (1-s.rear)*ease((32-abs(s.x))/28)*(1-.86*ease((s.y-31)/15))
}
// Positive is nearer. Plane signs are part of the interpolated pose,
// so the skeleton, paint order and value use one depth convention.
function legDepth(rig,name){
  const n=name.startsWith('front')?0:1;
  return clamp(rig.planes[n],-1,1)*(name.endsWith('R')?1:-1)
}
// The elbow lies on the perpendicular bisector of the projected
// shoulder-to-pad segment. Fold in depth when the paw is close, open
// the joint as the foreleg extends. The wrist keeps a soft taper.
function foreleg(ax,ay,px,py,bend,force=0){
  const dx=px-ax,dy=py-ay,d=Math.hypot(dx,dy);
  const height=min(14,d*.5,7+8*(1-ease((d-29)/17)));
  const k=height*bend/max(d,1),ex=-dy*k,ey=dx*k;
  return [ax,ay,ax+.24*dx+1.56*ex,ay+.24*dy+1.56*ey,
    ax+.72*dx+.89*ex,ay+.72*dy+.89*ey,px,py,8.1,5.87+.64*force]
}
// Orthographic limb model. The lengths are in the kitten's own units;
// depth allows a bent arm to shorten on screen without changing bones.
const lengths={front:[17,18.5,8.5],rear:[15.5,16.5,10.5]};
// For a curved stride, read the joints along the final guide at the
// forearm and paw proportions. Project the missing length in depth.
// A stretched artwork pose can exceed the rest arc; never extend the
// wrist off the guide to compensate or move a planted foot.
function curveJoints(rig,name,sections){
  const fore=name.startsWith('front'),limb=fore?lengths.front:lengths.rear;
  const length=limb[0]+limb[1]+limb[2];
  const arc=[0];
  for(let i=1;i<sections.length;i++){
    const p=sections[i],q=sections[i-1];
    arc.push(arc[i-1]+Math.hypot(p[0]-q[0],p[1]-q[1]))
  }
  const depth=legDepth(rig,name),far=depth<0?1:-1;
  const first=sections[0],chain=[[first[0],first[1],-(fore?9.5:8.25)*depth]];
  let j=1,rest=0;
  for(let k=0;k<3;k++){
    rest+=limb[k];
    const distance=arc[arc.length-1]*(rest/length);
    while(j<arc.length-1&&arc[j]<distance)j++;
    const u=k===2?1:clamp((distance-arc[j-1])/max(.00001,arc[j]-arc[j-1]));
    const a=sections[j-1],b=sections[j],last=chain[k];
    const x=mix(a[0],b[0],u),y=mix(a[1],b[1],u);
    const dz=Math.sqrt(max(0,limb[k]**2-(x-last[0])**2-(y-last[1])**2));
    chain.push([x,y,last[2]+(k===1?-far:far)*dz])
  }
  return chain
}
function limbJoints(rig,name){
  if(rig.links[0]<=.001)return curveJoints(rig,name,legSections(rig[name]));
  const fore=name.startsWith('front'),left=name.endsWith('L');
  const [,heading,L,R,load,stretch,impact,thrust,aim,extension]=rig.links;
  const turn=clamp(heading,-1,1);
  const leg=rig[name],px=leg[6],py=leg[7];
  const [a,b,c]=fore?lengths.front:lengths.rear;
  const arm=fore?clamp(left?L:R):0;
  const dx=px-leg[0],dy=py-leg[1],dist=Math.hypot(dx,dy);
  // The shoulder blade can slide on the rib cage. Limit the chain
  // before solving, including poses interrupted by another click.
  const advance=max(0,1-(a+b+c-.02)/max(.001,dist));
  const sx=leg[0]+dx*advance,sy=leg[1]+dy*advance;
  let wx,wy,poleX,poleY,depth;
  if(fore){
    const open=arm*clamp(thrust);
    const folded=(1-arm)*ease((27-dy)/13);
    const near=clamp(legDepth(rig,name)*1.5);
    const tip=aim-.27;
    // The far paw points into the screen as it passes the chest.
    // Foreshorten the projected wrist instead of flipping it in place.
    const cock=(1-near)*ease((10-turn*dx)/29);
    const angle=mix(mix(1.49+.36*folded-.6*arm,tip+.06*impact,open),2.52,cock);
    const pad=c*(.81+.17*open)*(1-.85*sin(cock*Math.PI));
    wx=px-turn*pad*cos(angle);wy=py-pad*sin(angle);
    // With the wrist drawn up, the elbow stays close to the ribs.
    const across=leg[0]-(left?rig.frontR:rig.frontL)[0];
    poleX=turn*mix(-.75+.44*near*ease(arm/.43),.26,open)+.1*clamp(across/6,-1,1);
    poleY=.88-.48*folded-.16*open;
    depth=mix(16+6*folded,13+11*near,open);
  }else{
    // Hock behind the toes. The stifle faces the direction of travel.
    wx=px-turn*(4.6+.8*load-2.35*stretch);
    wy=py-7.9-.8*stretch+load;
    poleX=turn*.92+(left?-.29:.29);poleY=.32;depth=14;
  }
  const range=a+b-.01;
  if(Math.hypot(wx-sx,wy-sy)>range||Math.hypot(px-wx,py-wy)>c){
    // Stay in the intersection of the shoulder and pad reach discs.
    // Smoothly unfold towards full extension instead of snapping straight.
    const k=min(1,c/max(.001,Math.hypot(px-sx,py-sy)));
    const farX=mix(px,sx,k),farY=mix(py,sy,k);
    let lo=0,hi=1;
    for(let i=0;i<12;i++){
      const mid=(lo+hi)/2,x=mix(wx,farX,mid),y=mix(wy,farY,mid);
      if(Math.hypot(x-sx,y-sy)>range||Math.hypot(px-x,py-y)>c)lo=mid;
      else hi=mid;
    }
    wx=mix(wx,farX,hi);wy=mix(wy,farY,hi);
  }
  const u=wx-sx,v=wy-sy;
  const room=(a+b)**2-u*u-v*v;
  if(arm>0){
    // Ease the elbow open *before* impact. Let the wrist travel in
    // depth while the paw is still accelerating across the screen.
    const phi=mix(75,151,clamp(extension))*degree;
    const wanted=a*a+b*b-2*a*b*cos(phi);
    const travel=Math.sqrt(max(25,wanted-u*u-v*v));
    depth=mix(depth,travel,ease((arm-.25)/.52));
  }
  const z=min(depth,(.83+.06*arm)*Math.sqrt(max(0,room)));
  const d=Math.hypot(u,v,z),axis=[u/d,v/d,z/d];
  // Intersect the two spheres, then pick the solution nearest the
  // elbow/knee pole. Keep the bend plane continuous as the wrist turns.
  const straight=(d*d+a*a-b*b)/(2*d);
  const radius=Math.sqrt(max(0,a*a-straight*straight));
  const liftPlane=sin(clamp((turn*dx+23)/44)*Math.PI);
  const poleZ=-.85+arm*(.6*liftPlane*(1-clamp(left?R:L))+.47*(1-clamp(thrust)));
  const pole=[poleX,poleY,poleZ],dot=pole.reduce((s,n,i)=>s+n*axis[i],0);
  const perp=pole.map((n,i)=>n-dot*axis[i]);
  const reach=radius/max(.0001,Math.hypot(...perp));
  // As the chest turns, the far shoulder moves away from the camera.
  // The two upper arms need separate planes when one crosses the chest.
  const first=fore?rig.frontL:rig.rearL,second=fore?rig.frontR:rig.rearR;
  const projected=(first[0]-second[0])**2+(first[1]-second[1])**2;
  const width=fore?19:16.5;
  const offset=-.5*legDepth(rig,name)*Math.sqrt(max(0,width**2-projected));
  const root=[sx,sy,offset],joint=root.map((n,i)=>n+straight*axis[i]+reach*perp[i]);
  const endZ=offset+z+Math.sqrt(max(0,c*c-(px-wx)**2-(py-wy)**2));
  return [root,joint,[wx,wy,z+offset],[px,py,endZ]];
}
function jointStroke(rig,name,leg,bones){
  const amount=clamp(rig.links[0]);
  const [,lift,L,R,impact]=rig.acting;
  const flare=clamp(name==='frontL'?L:name==='frontR'?R:0);
  const widths=name.startsWith('front')?[leg[8],6.45-.72*flare,4.7-.2*flare,leg[9]+flare*(.65+.49*impact)]:
    [leg[8],9.5-.39*lift,6.65-.72*lift,leg[9]+.16*lift];
  const points=bones.map(([x,y],i)=>[x,y,widths[i]]);
  // Round each joint locally. A single cubic across the whole limb
  // would erase the bend at the wrist and the angle of the hock.
  const out=[];
  for(let i=0;i<=21;i++){
    const t=i/21,v=1-t,u=t*3,j=clamp(Math.round(u),1,2),offset=u-j;
    const r=j===1?.48:.37;
    const h=max(0,r-abs(offset))**2/(4*r);
    const before=max(0,-offset)+h,after=max(0,offset)+h;
    out.push(points[j].map((n,k)=>{
      const q=n+before*(points[j-1][k]-n)+after*(points[j+1][k]-n);
      if(amount>=1)return q;
      const old=k===2?mix(leg[8],leg[9],ease(t)):
        leg[k]*v**3+3*leg[k+2]*v*v*t+3*leg[k+4]*v*t*t+leg[k+6]*t**3;
      return mix(old,q,amount);
    }));
  }
  return out;
}
// Transfer the weight between a planted hind pair and a bracing forepaw.
// The rib cage turns first. The left and right shoulders stay on their
// respective sides of it even when the far paw must reach across the body.
function plantedStrike(s,t){
  const {dir,tailSide,pads}=s.plant;
  const {hand,u,v,rear,coil,extend,compression,recoil,lane,cross,wind,fold,raised}=s;
  const sign=hand==='frontL'?-1:1;
  const support=hand==='frontL'?'frontR':'frontL';
  const [dx,dy]=dir;
  const rig=rigFor({id:'sit',watch:true,t:.09,dir,tailSide,up:dy});
  const plant=rig[hand],brace=rig[support];
  const [px,py]=pads[hand]||plant.slice(6,8);
  const [bx,by]=pads[support]||brace.slice(6,8);
  const [ox,oy]=rig.shoulder,head=rig.head;
  const casting=s.high&&cross&&s.button!==3;
  const active=wind*(1-(s.high?ease((t-.623)/.377):fold));
  const ready=pulse(t/.344,.45,.54);
  const gather=pulse(t,.185,.68),turn=pulse(t,.34,.58);
  const force=compression-.46*recoil;
  const front=(1-rear)*ease((v+18)/22);
  const crouch=front*ease((v+7)/42),lateral=front*(1-crouch);
  const span=mix(7.6,cross?3.25:6.6,turn)+(casting?3.95*ready:0),tilt=pulse(t,.345,.597);
  const height=s.high?ease((-v-14)/30):0;
  let sx,sy,rise=0,stretch=0,load=0,settle=0;
  if(s.high){
    if(s.readyHead)for(let i=0;i<6;i++)head[i]=s.readyHead[i];
    const original=head.slice();
    const gaze=pulse(t,.155,.69),reach=pulse(t,.405,.505);
    const lead=clamp(abs(u)/42),h=clamp(-v/45);
    rise=pulse(t,.35,.56);
    // The hind toes stay down. Flex the hocks, drive the pelvis up, then
    // let the shoulders follow through above it and settle on landing.
    load=height*pulse(t/.28,.45,.51);
    stretch=height*pulse((t-.128)/.80,.345,.50);
    settle=height*pulse((t-.76)/.24,.51,.55);
    // Roll up over the hind feet. Let the neck lengthen first, then
    // follow the ribs towards the target instead of ducking away from it.
    const look=clamp(u/32,-1,1);
    const liftY=head[1]-h*5.4-10.8*stretch;
    const clearance=Math.sqrt(max(0,27.5**2-(v-liftY)**2));
    const room=min(lane*u-clearance,clamp(abs(u)-34.2,-6.8,10)-lane*sign*.48);
    head[0]=mix(head[0],lane*room,rise)-look*1.15*coil;
    head[1]=mix(head[1],liftY,gaze)-force*1.15+settle*1.4;
    head[2]*=1-.046*gaze;
    head[3]=mix(head[3],look*(.02+.07*h)+sign*.028,gaze);
    head[4]=mix(head[4],look*(.45+.28*lead),gaze);
    head[5]*=1-(.09+.12*(1-lead))*gaze*h;
    head[6]=-mix(sign,look,ease(abs(u)/19))*.57*gaze;
    // Stage the reach in three-quarter view. The gaze leads the paws,
    // and the front ear folds clear of the wrist before it passes.
    const overhead=1-ease((abs(u)-12)/8);
    const peek=(1-overhead)*ease((abs(s.plant.bearing??dx)-.39)/.254)*pulse(t,.218,.706);
    const point=pulse((t-.09)/.81,.33,.59);
    const dip=pulse((t-.006)/.26,.47,.56);
    const squash=dip+.61*settle;
    const pop=pulse((t-.24)/.37,.32,.43);
    rig.root[3]+=3.3*squash-6.8*point;
    const flare=pulse((t-.17)/.62,.31,.53);
    head[0]-=lane*(2.8*point*height+1.3*dip-1.05*recoil-2*ready);
    head[1]+=2.7*squash-1.2*point;
    head[2]*=1-.025*point+.047*squash;
    head[3]-=lane*(.19*point+.15*peek+.08*pop-.088*recoil)+sign*.15*ready;
    head[4]=mix(head[4],lane*.975,peek);
    head[5]*=1-.119*squash+.066*point;
    head[6]-=lane*(.32*point+.18*pop-.26*recoil);
    if(overhead>0){
      // Lean from the rib cage. Fold the ear beside the loaded wrist
      // so the paw clears the cheek without moving the hind feet.
      const close=1-ease((-v-23)/20);
      const lean=pulse(t,.285,.61);
      const straight=[
        mix(original[0],u*mix(.68,1,close)-sign*(16+10*close),lean),
        mix(original[1],-21.3+9*close,rise)+2.5*dip-.75*force+1.35*settle,
        original[2]*(1-.045*point+.035*dip),
        mix(original[3],-sign*.31,rise)+sign*.04*ready,
        mix(original[4],sign*.51,gaze),1-.14*point-.09*dip,
        -sign*1.05*point
      ];
      for(let i=0;i<7;i++)head[i]=mix(head[i],straight[i],overhead)
    }
    rig.acting=[lane*peek,point,sign<0||s.button===3?flare:0,
      sign>0||s.button===3?flare:0,compression,squash,recoil];
    // Stack the rib cage over the hind feet. A turn of the chest
    // gives the far shoulder reach without craning the neck backwards.
    const stack=lane*((cross?4.65:1.95)+max(0,abs(u)-29)*.26);
    sx=mix(ox,stack,rise)-lane*2.1*load+look*force*.64+sign*(casting?7.8:2.6)*ready;
    sy=mix(oy,6-10*h,reach)+load*2-8.8*stretch-force*1.35+settle*1.75+2.5*squash;
    sx=mix(sx,mix(ox,u*.41-sign*4.2,rise)+sign*1.25*ready,overhead);
    sy-=overhead*max(0,-v-51)*reach;
    const thrust=ease((t-.155)/.194)*(1-ease((t-.53)/.231));
    const extension=ease((t-.207)/.184)*(1-ease((t-.525)/.208));
    rig.links=[1,lane,sign<0||s.button===3?rise:0,sign>0||s.button===3?rise:0,
      load,stretch,compression,thrust,Math.atan2(v-sy,max(1,abs(u-sx-sign*span))),extension];
  }else{
    rig.root[3]+=force*2.6-5*ready;
    sx=mix(ox,clamp(.36*u,-17,17),turn)-sign*coil*2.6+dx*force*1.6;
    sy=mix(oy,clamp(v*.18+6+5*lateral,-6,17),turn)-ready*5.2+force*(2.2-3.8*raised);
    // Sink into the chest and follow a low target with the nose.
    const goalY=-17.5+raised*((cross?7.5:3.4)+3*(1-ease(abs(u)/24)))+crouch*15-lateral*4;
    const clear=29*(1-ease((abs(goalY-v)-16)/18));
    const narrow=1-ease(abs(u)/28);
    const wantX=mix(dx*6-lane*(5+raised*(10+9.8*narrow))+sign*.52,dx*(11-5*lateral)-sign*3,front);
    const goalX=lane*min(lane*wantX,lane*u-clear);
    head[0]=mix(head[0],goalX,tilt)-sign*5.7*ready;
    head[1]=mix(head[1],goalY,tilt)-ready*7.4+force*(3.75-3.7*raised);
    head[3]+=sign*(-.2*ready+.09*extend)+lane*raised*(cross?.17:.06)*tilt;
    head[4]=mix(head[4],mix(lane*.35,dx*.63,front),tilt);
  }
  if(s.balance){
    // The forepaw bears weight while the shoulder yields and the head
    // eases back. Do not translate the feet, pelvis or contact target.
    const w=s.balance;
    sx-=dx*1.45*w;sy+=w*(s.high?1.9:-.85);
    head[0]-=dx*1.7*w;head[1]+=w*(s.high?2.25:-1.45);
    head[3]+=lane*w*.052;
    rig.tail[5]+=w*6;rig.tail[6]+=w*13;
  }
  head[5]*=1-.06*compression-.025*coil;
  rig.face[2]=1-rear;rig.face[1]=max(rig.face[1],.19*compression);
  // Scapular glide covers the last few units at the screen corners.
  const gap=Math.hypot(u-sx-sign*span,v-sy);
  const glide=turn*max(0,1-(s.high?40.65:43.5)/max(1,gap));
  sx+=(u-sx-sign*span)*glide;sy+=(v-sy)*glide;
  rig.shoulder[0]=sx;rig.shoulder[1]=sy;
  rig.shoulder[2]*=1-.86*gather;rig.shoulder[3]*=1-.84*gather;
  if(s.high){
    // A small pelvis shift winds up and releases against fixed toes.
    const rock=dx*3.9*stretch-sign*.58*rise-lane*1.8*load;
    const spring=load*5.9-7.35*stretch-force*.65+settle*3.25;
    for(const root of [rig.hip,rig.rearL,rig.rearR,rig.tail]){
      root[0]+=rock;root[1]+=spring;
    }
    for(const leg of [rig.rearL,rig.rearR]){
      leg[3]+=spring*.63;
      leg[2]+=dx*(3*load-2*stretch+1.8*settle);
      leg[4]=mix(leg[4],leg[6],stretch*.65);
    }
    for(let i=0;i<19;i++){
      const d=dx>0?min(i,18-i):abs(i-9);
      const w=1-ease((d-3)/4);
      rig.trunk[i*2]+=w*rock;rig.trunk[i*2+1]+=w*spring;
    }
    // Carry the tail low on the push, then curl gently on recoil.
    rig.tail[0]-=lane*.8*stretch;
    rig.tail[2]*=1-.135*stretch;
    rig.tail[1]+=1.6*stretch;
    rig.tail[3]+=8*load-6*stretch;
    rig.tail[4]+=12*load-32*stretch;
    rig.tail[5]+=-9*load-25*stretch+16*recoil;
    rig.tail[6]+=12*load+57*height*pulse(t,.31,.44);
  }
  // The scapula glides above the ribs as the foreleg rises. Lifting
  // the whole rib cage here fills the gap between the paw and the ear.
  const chestX=s.high?sx-lane*1.25*tilt:mix(sx,head[0]*.31+u*(.1+.12*front),tilt);
  const chestY=s.high?sy+4*tilt:mix(sy,10-3*raised+crouch*8,tilt);
  for(let i=0;i<19;i++){
    const distance=dx>0?abs(i-9):min(i,18-i);
    const w=1-ease((distance-3)/4);
    rig.trunk[i*2]+=w*(chestX-ox);rig.trunk[i*2+1]+=w*(chestY-oy);
  }
  rig.tail[3]+=(s.high?6:14)*coil-12*turn;
  rig.tail[4]+=(s.high?8:11)*coil-19*turn-14*force;
  rig.tail[5]-=s.high?12*turn:42*turn;
  rig.tail[6]+=13*force-18*recoil-14*ready;
  const separate=max(0,Math.sqrt(max(0,14**2-(by-v)**2))-abs(bx-u));
  const supportX=bx+(Math.sign(bx-u)||-sign)*separate*gather;
  const supportY=by-separate*.31*sin(gather*Math.PI);
  // On a high reach both forefeet leave the floor. The free paw
  // curls under the chest a beat after the striking one.
  const tuck=s.high?pulse((t-.14)/.685,.37,.56)*ease((-v-3)/24):0;
  const tuckX=mix(supportX,chestX-sign*10.8+u*.188,tuck);
  const tuckY=mix(supportY,chestY+17.85-force*.65,tuck);
  const supportShoulder=sx-sign*span;
  const elbow=tuckX-sign*5.65;
  rig[support]=[supportShoulder,chestY+2,mix(chestX-sign*10,elbow,tuck),chestY+14-12*tuck,
    mix(tuckX,elbow,tuck),tuckY-8+5.4*tuck,tuckX,tuckY,8.6-1.45*tuck,5.7];
  const wx=s.x+(px-sign*11)*(1-active);
  const wy=s.y+(py-37)*(1-active);
  const bend=s.high?(mix(sign,lane,ease(abs(u)/15))*(cross?.75:.51)*active*(.65+.35*ease(-wy/29))):
    lane*(mix(-.21,cross?.35:.31,raised)+.18*front*coil+.29*lateral)*active;
  rig[hand]=foreleg(sx+sign*span,sy,wx,wy,bend,compression);
  // Bring the striking shoulder forward. A high cross-body reach
  // passes behind the cheek, with the supporting paw in front.
  const depth=s.high?lane:sign;
  rig.planes[0]=s.high?lane:mix(rig.planes[0],depth,gather);
  if(s.high)rig.planes[1]=lane;
  rig.planes[2]=mix(rig.planes[2],s.high?0:lane,gather);
  if(s.button===3)
    rig[support]=foreleg(sx-sign*7,sy,wx-sign*5,wy+4,-sign*.32,compression);
  return rig
}
// A single rig for the model sheet, the playground and the floating panel.
// Numbers are in model space, before the final screen scale and rotation.
// Trunk starts midway up the left flank, with 6 clockwise cubics.
// A limb is (shoulder/hip, two handles, pad, initial/final radius).
function rigFor(pose){
  const {id='sit',dir=0,t=0,look=0,up=0,watch=false}=pose;
  const S=sampleStrike(pose);
  const [dx,dy]=Array.isArray(dir)?dir:dirs[dir]||dirs[0];
  if(S&&!S.grip){
    const plant=S.plant||{dir:[dx,dy],tailSide:-S.side,pads:{}};
    return plantedStrike({...S,plant},t)
  }
  const a=TAU*t,b=sin(a),wind=cos(a),q=pulse(t,.33,.60);
  const run=id==='run',moving=run||id==='walk'||watch;
  const high=id==='both',dab=id==='dizzy',yawn=id==='meow'||id==='wake';
  const lay=id==='sleep'?1:id==='nap'?ease(t):id==='wake'?1-ease(t):0;
  const blink=pose.blink??(id==='sit'?pulse(clamp((t-.65)/.066),.33,.57):0);
  const closed=clamp(blink+lay*1.7-.16+(id==='stretch'||id==='both'?q:yawn?q*.98:0));
  const restSide=pose.tailSide??1;
  // Tail guide: hip, azimuth from the camera, four tangent angles along
  // the spine (degrees, positive down), length, radii at root and tip.
  // A change of side passes through depth instead of flipping the canvas.
  const flick=pulse((t-.28)/.24,.42,.53);
  const rig={
    root:[0,0,46,moving?35:32+lay*11],
    // tilt, yaw and squash are independent of face position
    head:[-5.5,-19,1.052,.076,-.24,1],
    face:[up,closed,1,0,(id==='both'||id==='meow'?-1:1),yawn?q:0,dab?q:0,moving?0:(1-ease(abs(t-.31)*16))*1.9],
    // Signed depth of each leg pair (+ = R nearer), then the side
    // of the near foreleg that meets the chest. No line coordinates
    // cross a pose transition independently of their owning limb.
    planes:[0,0,0],
    effects:[id==='sleep'?1:0,dab?q:0,id==='meow'?q:0,id==='play'&&pose.fx!==false?1:0],
    shoulder:[0,12,0,0],hip:[0,24,0,0],
    links:[watch?ease((-dy-.27)/.35):0,clamp(2*dx,-1,1),0,0,0,0,0,0,0,0],
    acting:[0,0,0,0,0,0,0],
    tailDepth:[0],
    tail:[restSide*17,32,restSide*76,25,12,1-6*b,-6-14*b-24*flick,46,4.86,2.24],
    frontL:[-6,13,-7,26,-11,31,-10,37,6,5],frontR:[5,13,5,25,7,30,7,36,6,5],
    rearL:[-5,23,-7,27,-11,35,-10,38,7,6],rearR:[7,23,9,30,13,35,13,38,7,6],
    trunk:[-21,29, -20,15,-14,11,-17,-5, -14,-10,1,-9,9,-3, 21,6,30,17,29,29,
      29,39,25,44,17,46, 6,48,-10,48,-18,46, -24,45,-23,39,-21,29]
  };
  // Reflect the joint positions, preserving winding and limb identities for
  // interpolation through a turn. Never invert the whole canvas mid-stride.
  function mirror(){
    rig.tail[0]*=-1;rig.tail[2]*=-1;
    for(const k of ['frontR','frontL','rearR','rearL']){
      let v=rig[k];
      for(let i=0;i<8;i+=2)v[i]*=-1;
    }
    for(const k of ['front','rear'])[rig[k+'L'],rig[k+'R']]=[rig[k+'R'],rig[k+'L']];
    rig.planes=rig.planes.map(v=>-v);
    rig.head[0]*=-1;rig.head[3]*=-1;rig.head[4]*=-1;
    rig.hip[0]*=-1;rig.shoulder[0]*=-1;
    let P=rig.trunk,T=[];
    for(let i=9;i>=-9;i--){const j=((i+18)%18)*2;T.push(-P[j],P[j+1])}
    rig.trunk=T;
  }
  if(id==='drag'&&!S){
    const side=dx>0?1:-1;
    const x=side*(34+3*wind),y=23+2*b;
    return rigFor({...pose,strike:gripPose(x,y,side,1,1)})
  }
  if(S?.grip){
    const {side,y,stride:w}=S,x=S.x*side;
    const bend=ease((y+2)/22),stretch=ease((x-24)/20);
    const push=S.lean??w,load=S.load??0,drive=S.drive??0;
    const gather=bend*ease((x-9)/18);
    const step=sin(a*2-.54)*w,heave=2*step*(S.free??1)-.9*w-3*drive;
    // A low pounce. The rump folds under the lifted back, the scapula
    // advances over the wrist and the head follows the load.
    const hip=-14+2.65*push+1.2*drive,hipY=12.8+4*load-1.45*push;
    const sx=8+3*stretch+2*gather+1.6*push+2*drive+2*load,sy=10-2.55*gather+3.8*load+.38*max(0,y-24);
    rig.tail=[hip-8,hipY+2,-68,28,26,-5-7*bend,-14+21*b,45,4.9,2.24];
    rig.hip=[hip,hipY,15.7,16.1];rig.shoulder=[sx-3,sy+2,13.5,14.1];
    rig.rearL=[hip-4,hipY+2,hip+1,hipY+22,hip-18,41,hip-9,42.5,10.4,6.48];
    rig.rearR=[hip+6,hipY+2,hip+20,hipY+13,hip+5,36,hip+14,39.5,9.2,6.05];
    rig.trunk=[hip-15,hipY,hip-15,hipY-11,hip-9,hipY-17,hip+2,hipY-17,
      hip+12,hipY-17,5,sy-14,sx-4,sy-13,sx+6,sy-13,sx+11,sy-5,sx+10,sy+3,
      sx+9,sy+13,sx+3,sy+17,sx-6,sy+17,1,sy+17,hip+11,hipY+16,hip,hipY+16,
      hip-8,hipY+16,hip-15,hipY+10,hip-15,hipY];
    rig.frontL=[8,sy,9,26,15,32,16,39,8.1,5.9];
    rig.frontR=foreleg(sx,sy,x,y,.48,.52);
    const arm=rig.frontR;
    // Fold the elbow towards the ribs. The carpus comes over the pad,
    // providing a downward contact tangent even in a side view.
    const press=gather*(1-.11*stretch);
    arm[2]=mix(arm[2],sx-.8,press);
    arm[3]=mix(arm[3],min(y+1,sy+13),press);
    arm[4]=mix(arm[4],x+4.5,press);
    arm[5]=mix(arm[5],y-18,press);
    arm[8]=7.75;arm[9]=6.25+.5*press;
    rig.planes=[1,-.88,1];
    rig.head=[6+5*stretch+7.6*gather+2*push+1.7*load+1.6*drive,-16.7+2.75*bend+4.9*load-1.15*drive+.33*max(0,y-24),.966,
      .07+.332*bend+.06*load,.76-.1*gather,1-.047*bend];
    if(side<0)mirror();
    // Come through a compact front view instead of blending two broad
    // side silhouettes straight through one another on the return pull.
    const square=chestView(S);
    if(square>0){
      const front=rigFor({id:'sit',watch:true,t:.12,up:.55,dir:[0,1]});
      front.head=[0,-16,.97,0,0,1];
      front.rearL[6]=-14;front.rearR[6]=14;
      front.rearL[7]=front.rearR[7]=40;
      front[side>0?'frontR':'frontL']=foreleg(side*7,11,S.x,y,side*.38,.55);
      for(const part of ['head','hip','shoulder','trunk','rearL','rearR','frontL','frontR'])
        for(let j=0;j<rig[part].length;j++)rig[part][j]=mix(rig[part][j],front[part][j],square);
      rig.planes[1]*=1-square;
      rig.tail[0]*=1-.64*square;
    }
    if(S.rear>0){
      const a=clamp(S.rear),hand=side<0?'frontL':'frontR';
      const back=rigFor({id:'sit',watch:true,t:.155,up:-.35,dir:[.19*side,-.982]});
      const space=ease((32-abs(S.x))/12),center=1-ease(abs(S.x)/32);
      back.head=[-side*(13+5*space)*(1-center),-12.6+12*center,.96,side*.08,.28*side,1];
      back.face[2]=0;back.face[3]=0;
      back[hand]=foreleg(side*10,3,S.x,y,side*.32,.4);
      back.planes=[side,-.7*side,side];
      back.tail=[-side*7,19,-side*69,30,18,-20,-59,44,5.2,2.05];
      for(const part in rig)for(let i=0;i<rig[part].length;i++)
        rig[part][i]=mix(rig[part][i],back[part][i],a);
      // Roll the eyes around the cheek before the ears turn away.
      const profile=pulse(a,.44,.59);
      rig.head[4]=mix(rig.head[4],side*.97,profile);
      rig.face[2]=1-ease((a-.44)/.25);rig.face[3]=profile;
      rig.links[0]=0;
    }
    // The pelvis rises on toe-off, the chest follows, and the head
    // stays steadier than the back. The planted pads do not bob with it.
    for(let j=0;j<19;j++){
      const h=1-ease((side*rig.trunk[2*j]+10)/27);
      rig.trunk[j*2+1]+=heave*(.46+.54*h);
    }
    rig.hip[1]+=heave;rig.tail[1]+=heave;rig.shoulder[1]+=.46*heave;
    for(const name of ['frontL','frontR']){
      rig[name][1]+=.46*heave;rig[name][3]+=.24*heave;
    }
    // Flex under the pull and alternate the hind legs as the body follows.
    for(let s of [-1,1]){
      let leg=rig[s<0?'rearL':'rearR'];
      leg[1]+=heave;leg[3]+=.64*heave;
      const stride=s*8*w*wind*(S.free??1);
      leg[6]+=stride;leg[7]-=max(0,-s*side*b)*8*w*(S.free??1);
      leg[4]+=stride*.62;
    }
    rig.tail[3]-=8*w;
    rig.tail[4]+=4*b-15*w;
    rig.tail[5]-=4*w+6*wind;
    rig.tail[6]+=10*w-7*wind-21*load+10*push;
    rig.head[1]+=.9*w*sin(a*2-1.56)+1.9*(1-S.rear)-w;
    rig.head[3]+=.032*b*w;
    // For an overhead pull lift the shoulder girdle with the wrists.
    // Leave a little bend in the elbow at maximum extension.
    const lead=rig[side>0?'frontR':'frontL'];
    const reach=Math.hypot(S.x-lead[0],S.y-lead[1]);
    const slide=max(0,1-41.25/max(1,reach));
    const dx=(S.x-lead[0])*slide,dy=(S.y-lead[1])*slide;
    for(let j=0;j<3;j++){
      lead[2*j]+=dx*(1-j/3);
      lead[2*j+1]+=dy*(1-j/3);
    }
    rig.shoulder[0]+=dx;rig.shoulder[1]+=dy;
    rig.head[1]+=dy*.31;
    const off=rig[side>0?'frontL':'frontR'];
    // Leave the far paw planted through pickup. The ribs tip forward
    // over the load as that paw scoops under the first one.
    const swap=S.exchange??0;
    const toe=side*mix(16,-10,S.rear)+side*6*wind*w;
    const floor=mix(39,34,S.rear)-max(0,-b)*7*w;
    off[2]=mix(off[2],off[0]-side*9,swap);
    off[3]=mix(off[3],mix(off[1],S.y,.31),swap);
    off[4]=mix(toe-side*3,S.x-side*7,swap);
    off[5]=mix(floor-7,S.y+12,swap);
    off[6]=mix(toe,S.x-side*2,swap)-side*14*sin(Math.PI*swap)*S.rear;
    off[7]=mix(floor,S.y+4,swap);
    const join=S.brace??0;
    if(join>0){
      const arm=bracingArm(lead,S);
      const scoop=sin(join*Math.PI);
      for(let i=0;i<arm.length;i++)off[i]=mix(off[i],arm[i],join);
      off[6]+=side*2.5*scoop;
      off[7]-=scoop*3.6;
      rig.head[0]+=side*1.85*join*(1-S.rear)*(1-square);
      rig.head[1]+=join*(1.5-.8*w)*(1-S.rear);
      rig.head[3]+=side*join*.04;
      // On an upward turn, tilt the chin away before the gripping pad
      // reaches the cheek. Keep the paw and the ground contacts fixed.
      const gap=Math.hypot(rig.head[0]-S.x,rig.head[1]-S.y);
      const away=1-ease((gap-21)/12);
      rig.head[0]-=side*6.5*away*ease(abs(S.x)/18);
      rig.head[3]-=side*.09*away;
      rig.planes[0]=side*(1-.85*swap);
    }
  }else if(moving){
    // Motion is projected from continuous heading, including the feet. The
    // support point stays behind the shoulder until the actual return step.
    const X=abs(dx),Y=dy,depth=Y*Y,back=max(0,-Y),frontView=max(0,Y);
    const tilt=sin(2*a)*(watch?.37:1),g=gait(t);
    const flight=run?.5+.5*cos(a+1.14):0;
    const airborne=ease((flight-.71)/.29);
    const spring=watch?0:run?3.15*airborne:1.45*(1-cos(2*a+.4));
    const sx=-(run?g[0]:13)*X,sy=(run?g[1]:10.8+tilt*1.15)+Y*5-spring;
    const hx=-(run?g[2]:-15)*X,hy=(run?g[3]:12.1-tilt)-Y*5-.73*spring;
    rig.root[3]-=run?8*airborne:1.15*spring;
    // Rib cage and haunches have different sections. In a rear view the
    // rounded pelvis is nearer than the shoulders, with the neck tucked in.
    const chest=14.7+3.1*frontView,rump=15.3+4.7*back;
    const arch=run?9-8*flight:2.3;
    rig.trunk=[sx-chest,sy, sx-chest,sy-10,sx-8,sy-16,sx,sy-16,
      sx+10*X,sy-17-arch,hx-12*X,hy-19-arch,hx,hy-17,
      hx+11,hy-16,hx+rump,hy-10,hx+rump,hy+1,
      hx+rump,hy+10,hx+10,hy+17,hx,hy+17,
      hx-11*X,hy+16-arch,sx+10*X,sy+15-arch,sx,sy+16,
      sx-11,sy+16,sx-chest,sy+10,sx-chest,sy];
    rig.hip=[hx,hy+1,rump,16.5+back];rig.shoulder=[sx,sy-2,chest,16.7];
    const yy=sy-(run?17.5:21.8)+.95*sin(a-.4)+(watch?up*1.7+back*(5.6+8*X*back):0)-frontView*5;
    const yaw=watch?-.60*X-.15*ease(X*4):-X*.87;
    rig.head=[sx-X*(run?10:8)+(watch?X*back*21-depth*1.5:0),yy+.36*spring,run?.914:.967,
      -.068*X+.10*flight+.032*b+(watch?-up*.08:.036*sin(2*a-.6)),yaw,1-.065*flight];
    rig.face[2]=1-ease((-dy-.05)/.43);
    rig.face[3]=watch?0:ease((X-.78)/.24)*rig.face[2];
    // The lateral component vanishes when running along the viewing
    // axis. Resting side is independent of the bearing of the pelvis.
    const carry=pose.tailCarry??(watch?0:1);
    // At a stop yaw leads pitch. Let the tail clear the flank while it
    // still carries the height of the stride. Only then let it fall.
    const trail=ease(pose.tailTrail??carry),lift=ease(carry/.60);
    const side=(pose.tailSide??(dx>0?-1:1))*(dx>0?-1:1);
    const lateral=Math.atan2(X,abs(Y)+.06)/degree;
    const azimuth=lateral*(run?.80:.88);
    const pitch=abs(Y);
    const root=mix(side*(8-2*X),6.4*X,ease(carry));
    const ax=hx+root,ay=hy-3+6*frontView+4*back+2*(1-trail);
    const resting=[27+30*frontView+10*back,37+15*frontView,
      16+10*frontView+2*back-3*wind,-5+9*depth-(18-10*depth)*b-13*flick];
    // The wave travels from the pelvis. A bounding cat streams its tail
    // flatter than a walking cat. The last tangent can also fall below level.
    const motion=run?[-34-6*sin(a+.45),-12-9*sin(a-.29),
      17-16*sin(a-1.06),8-35*sin(a-1.84)]:
      [-24-5*b,-22-9*sin(a-.6),12+13*wind,11+34*sin(a-2)];
    const sagittal=Y>0?[-26,-21,-14,-8]:[17,22,22,16];
    const sweep=[57-17*back,26-14*back,-43,21-8*back];
    const curl=ease((1-carry)/.18)*pitch;
    const angles=resting.map((angle,i)=>{
      const travel=mix(motion[i],sagittal[i],depth);
      return mix(angle,mix(travel,sweep[i],curl),lift);
    });
    // As the tail swings down the heavier base leads. The last few
    // joints come over the arc and uncurl just above the floor.
    const fold=4*lift*(1-lift)*pitch;
    angles[2]-=18*fold;
    angles[3]+=42*fold;
    const fan=66+9*X+depth*(18*fold-4);
    rig.tail=[ax,ay,mix(side*fan,azimuth,trail),...angles,44,5.04,2.28];
    rig.tailDepth[0]=ease((back-.65)/.35)*ease((trail-.26)/.74);
    for(let front of [1,-1])for(let near of [1,-1]){
      const x=(front>0?sx:hx)+near*(8*depth+X*2),y=(front>0?sy:hy)+near*X*1.7;
      let stride,py;
      if(watch){stride=front>0?15: -16;py=39}
      else if(run){
        let key=gait(t+(near>0?-.049:.049)),index=front>0?4:6;
        stride=key[index];py=key[index+1]-spring*ease((38-key[index+1])/12);
      }else{
        const [reach,lift]=walkStep(t+(near>0?0:.5)-(front>0?.195:0));
        stride=front*15+reach;py=40-lift;
      }
      const spread=(run?1.5:4.5)*X+10.3*depth;
      const fx=-X*stride+near*spread;
      const fy=py+Y*(watch?front*4.5:clamp(stride*.27,-8,8))+near*X*2.45;
      const h=fy-y,fold=clamp((34-fy)/12);
      // Hocks fold behind the knee. The lifted wrist curls under, while
      // the support leg ends in a rounded, forward-facing pad.
      rig[(front===1?'front':'rear')+(near===1?'R':'L')]=front<0?
        [x,y,x-6*X,y+h*.48,fx+X*(7+6*fold),fy-8,fx,fy,10,5.77]:
        [x,y,x+X*(3+5*fold),y+h*.5,fx+X*(3+5*fold),fy-4.5,fx,fy,8.1,5.64];
    }
    const sideView=ease(X/.56);
    // Resolve the resting camera side once, before pose mixing. During
    // pickup only the forelimb labels can swap. The head and hind legs
    // must keep their bearing even when a paw crosses the chest.
    const view=mix(sideView*(1-2*rig.links[0]),-clamp(2*X),ease(rig.links[0]/.22));
    rig.planes=[view,view,-sideView*rig.face[2]];
    if(dx>0)mirror();
  }else if(id==='play'||id==='stretch'){
    const reach=id==='stretch'?q:.52-.48*wind;
    const sx=-2-3*reach,sy=16+7*reach,hipY=11-6*reach,px=-27-11*reach;
    rig.tail=id==='stretch'?
      [24,hipY,78,6-36*reach,-20-43*reach,-42-45*reach,-55-58*reach+6*b,44,5.25,2.04]:
      [24,hipY,76,15-27*reach,24-46*reach,-6-32*reach,-66-16*reach+11*b,44,5.25,2.07];
    rig.rearL=[19,hipY+5,13,21,21,31,13,38,9.1,5.4];
    rig.rearR=[25,hipY+5,25,21,29,31,27,39,8,5.5];
    rig.frontL=[sx+2,sy,1,33,px+18,39,px+11,39.7,8.1,5.9];
    rig.frontR=[sx,sy,sx+1,35,px+14,44,px,44,9.6,6.2];
    rig.trunk=[-12,19,-13,14,sx-9,9+9*reach,sx-9,4+11*reach,4,9+6*reach,7,hipY-11,21,hipY-11,
      34,hipY-11,35,9,34,20,33,24,30,28,24,27,17,24,16,26,10,29,1,37,-7,30,-12,19];
    rig.planes=[1,-.84,-1];
    rig.head=[-11-5*reach,-4+13*reach,.865,-.18-reach*.08,-.66,1-.045*reach];
    if(dx>.23)mirror();
  }else if(['nap','sleep','wake'].includes(id)){
    const k=lay;
    // Fold around the haunches on the way down and uncurl when waking.
    rig.tail=[restSide*(12+11*k),31+3*k,restSide*(78-18*k),
      32+24*k,12+92*k,-4+162*k,-17+209*k,44,5.1,2.12+1.4*k];
    rig.trunk=[-18-9*k,30,-17-8*k,20,-12,13,-14,-4+22*k,-4,1+13*k,3,1+9*k,11+7*k,1+10*k,
      19+20*k,4+8*k,26+17*k,14,26+15*k,26,26+16*k,36,27+11*k,40,24+8*k,42,
      18+16*k,48,-7,50,-12-18*k,46,-20-15*k,43,-20-15*k,39,-18-9*k,30];
    rig.planes=[-.62*(1-k),0,1-k];
    rig.head=[-3-16*k,-19+44*k+.91*b,1.04-.12*k,-.06-.06*k,-.16,1-.14*k];
  }else{
    let k=high?q:0,tilt=id==='curious'?b*.34:id==='meow'?-q*.19:dab?sin(a*3)*.35*q:0;
    let lean=tilt*15;
    rig.root[0]=-5*k;
    rig.head=[lean-8+dx*4,-15.8+.85*b,1.085,tilt+look*.09+.054+.023*b,dx*.78+look*.25-(dx?0:.28),.985];
    rig.face[2]=1-ease((-dy-.05)/.43);
    rig.planes=[-.62,0,1];
    if(high||dab){
      rig.tail=[restSide*6,26,restSide*42,58,80,139,185,44,4.5,2.15];
      rig.trunk=[-17,21,-16,9,-12,2,-11,-7,-5,-11,5,-10,11,-6,14,5,16,13,17,21,
        19,32,13,39,9,41,4,39,-5,39,-9,41,-15,45,-18,34,-17,21];
      rig.rearL=[-8,25,-9,33,-13,40,-14,43,8,6];rig.rearR=[9,25,11,34,13,41,14,42,8,6];
      rig.planes=[0,0,0];
      for(let s of [-1,1]){
        const raised=k,reach=ease(raised*1.65);
        const wx=s*(13+27*reach+1.5*b*raised),wy=32-41*raised;
        rig[s>0?'frontR':'frontL']=[10*s,10,s*(15+9*reach),17-raised*4,wx*.94,wy+8*raised,wx,wy,7,5.55];
      }
    }
  }
  return rig
}
const tailBones=12,degree=Math.PI/180;
// Interpolate the tangent rather than the endpoints. Each vertebra keeps
// its length, even while swinging through depth on a change of heading.
function tailSpine(tail,motion=null){
  let [x,y,yaw,,,,,length,base,tip]=tail;
  const points=[[x,y,base]],step=length/tailBones;
  let previous;
  for(let i=0;i<tailBones;i++){
    const t=(i+.5)/tailBones,v=t*3,j=3+Math.floor(v),u=v%1;
    const a=tail[j],b=tail[j+1],m=(b-tail[max(3,j-1)])/2,n=(tail[min(6,j+2)]-a)/2;
    const rest=mix(a,b,ease(u))+u*(1-u)*(m*(1-u)-n*u);
    let pitch=rest*degree,turn=yaw*degree;
    if(motion)[pitch,turn]=motion.bend(i,t,pitch,turn);
    if(i)pitch=clamp(pitch,previous-.51,previous+.51);
    previous=pitch;
    x+=step*cos(pitch)*sin(turn);
    y+=step*sin(pitch);
    const r=mix(base,tip,ease((i+1)/tailBones));
    // Contact with the ground. Leave room for the white contour in
    // small previews and in the transparent sprite cells.
    y=min(y,45-r);
    x=clamp(x,-67+r,67-r);
    points.push([x,y,r]);
  }
  return points
}
function tailRibbon({shape,soft},points){
  const left=[],right=[],end=points.length-1;
  for(let i=0;i<=end;i++){
    const [x,y,r]=points[i],a=points[max(i-1,0)],b=points[min(i+1,end)];
    const dx=b[0]-a[0],dy=b[1]-a[1],k=r/max(.001,Math.hypot(dx,dy));
    left.push(x-k*dy,y+k*dx);right.unshift(x+k*dy,y-k*dx);
    if(i===0||i===end)soft(x,y,r,r);
  }
  shape(...left,...right,[]);
}
// Capture the pose being shown, including its velocity, even if another
// transition was interrupted halfway through. The incoming pose keeps moving.
// Hermite's outgoing tangent decays to zero at each joint's individual deadline.
class PoseMixer {
  sample(p,dt,reduced=false){
    if(!p.strike&&(p.id==='left'||p.id==='right'))p={...p,strike:sampleStrike(p),serial:p.sequence};
    const goal=rigFor(p),name=p.watch?'watch':p.id;
    goal.head[6]??=0; // signed fold of the ear next to the raised paw
    const directional=p.watch||['walk','run','play','stretch','drag'].includes(name);
    const x=Array.isArray(p.dir)?p.dir[0]:(dirs[p.dir]||dirs[0])[0];
    const key=p.strike?(p.strike.grip?'grip':'hit')+p.strike.side+'-'+p.strike.button+'-'+p.serial:
      name+(directional?(x>0?'+':'-'):'')+(p.sequence??'');
    if(this.last&&!reduced){
      if(this.key!==key){
        let span=p.strike?.contact?0:p.strike ? .14 :
          name==='sit'?.28:name==='watch'?.18:
          p.pivot?.092:name==='run'?.135:name==='walk'?.155:name==='sleep'?.29:.21;
        // A standing strike already eases from the planted pose. Avoid
        // applying the long locomotion blend to its first few frames.
        const poised=!!p.strike?.plant?.pads?.frontL&&!this.change&&this.key?.startsWith('watch');
        // A wrist lifting from its planted pad already has an arc. A
        // long linear blend cuts across the cheek, especially on repeats.
        const wrist=p.strike?.hand;
        const planted=p.strike?.plant?.pads?.[wrist];
        const lifting=planted&&Math.hypot(this.last[wrist][6]-planted[0],this.last[wrist][7]-planted[1])<5;
        let from=this.last,vel=this.velocity;
        // Click labels are anatomical. Grip labels follow the side of
        // the target. Reindex the cached curves once, without moving them.
        const grasp=p.strike?.pickup;
        if(grasp&&this.key?.startsWith('hit')&&grasp!==(p.strike.side>0?'frontR':'frontL')){
          // Preserve the same physical arm, including bend, wrist flare
          // and light. Keep the heading and the pelvis in world space.
          const swapArms=a=>[a[0],a[1],a[3],a[2],...a.slice(4)];
          const reindex=r=>({...r,frontL:r.frontR,frontR:r.frontL,
            planes:[-r.planes[0],...r.planes.slice(1)],
            links:swapArms(r.links),acting:swapArms(r.acting)});
          from=this.last=reindex(from);
          if(vel?.planes)vel=reindex(vel)
        }
        this.change={from,vel,time:0,span,poised,lifting};
      }
    }else this.change=null;
    this.key=key;
    const tr=this.change;
    if(tr){
      tr.time+=dt;
      let complete=true;
      for(const part in goal){
        const pad=part==='frontL'||part==='frontR';
        let duration=tr.span;
        if(!p.strike&&(part==='head'||part==='face'))duration*=.9;
        // The tail root must stay attached to the moving pelvis.
        // Its distal joints have their own response after pose mixing.
        if(part.startsWith('rear'))duration*=1.09;
        if(part==='tail'&&p.tailCarry>.4&&!p.strike)duration=min(duration,.087);
        if(p.strike&&pad)duration=.109;
        if(p.strike?.pace)duration*=p.strike.pace;
        if(tr.poised)duration=min(duration,pad?.034:.076);
        if(tr.poised&&part==='head'&&p.strike.readyHead)duration=.032;
        if(tr.lifting&&part===p.strike.hand)duration=min(duration,.041);
        if(pad&&p.strike?.contact)continue;
        const u=duration?clamp(tr.time/duration):1;
        if(u>=1)continue;
        complete=false;
        const old=tr.from[part],vel=tr.vel?.[part],k=ease(u);
        for(let i=0;i<goal[part].length;i++){
          // Constrain tangents that can otherwise fling a paw through the
          // head on an instant reversal or overshoot during a dropped frame.
          let range=part==='face'||part==='effects'?.14:part==='head'&&i>=2?.075:part==='root'&&i===1?.22:3;
          if(part==='links'||part==='acting')range=.14;
          if(part==='planes'||part==='tailDepth')range=.1;
          if(part==='tail'&&i>=2)range=i<7?6:.16;
          if(part==='shoulder'||part==='hip')range=i>=2?.1:3;
          const carry=clamp((vel?.[i]||0)*duration,-range*6,range*6);
          goal[part][i]=mix(old[i],goal[part][i],k)+carry*u*(1-u)*(1-u);
        }
      }
      if(complete)this.change=null;
    }
    if(p.strike?.grip&&(p.strike.caught||p.strike.age>.105)){
      const {side,x,y,brace}=p.strike;
      const hand=goal[side>0?'frontR':'frontL'];
      hand[6]=x;hand[7]=y;
      // A handoff blends the torso and the shoulders. Re-project the
      // forearm from the final wrist position during a turn.
      if(tr&&brace>.71){
        const off=goal[side>0?'frontL':'frontR'];
        const pose=bracingArm(hand,p.strike),lock=ease((brace-.71)/.29);
        for(let i=0;i<off.length;i++)off[i]=mix(off[i],pose[i],lock);
      }
    }
    let velocity={};
    if(this.last&&dt>.0001)for(let part in goal)
      velocity[part]=goal[part].map((v,i)=>(v-this.last[part][i])/dt);
    this.last=goal;this.velocity=velocity;
    return goal
  }
}
// One stream of cross sections feeds both the silhouette and the
// overlap line. These coordinates include the final planted-foot offsets.
function legSections(leg,joints,wrist=0){
  const taper=t=>wrist*pulse((t-.31)/.69,.72,.72);
  if(joints)return joints.map(([x,y,r],i)=>{
    const a=joints[max(0,i-1)],b=joints[min(i+1,joints.length-1)];
    const dx=b[0]-a[0],dy=b[1]-a[1],d=max(.001,Math.hypot(dx,dy));
    return [x,y,r-taper(i/(joints.length-1)),-dy/d,dx/d]
  });
  const [ax,ay,bx,by,cx,cy,ex,ey,r0,r1]=leg;
  const points=[];
  for(let i=0;i<=15;i++){
    const t=i/15,v=1-t,r=mix(r0,r1,ease(t))-taper(t),f=v*v,g=2*t*v,h=t*t;
    const px=f*v*ax+3*f*t*bx+3*h*v*cx+h*t*ex,py=f*v*ay+3*f*t*by+3*h*v*cy+h*t*ey;
    const tx=f*(bx-ax)+g*(cx-bx)+h*(ex-cx),ty=f*(by-ay)+g*(cy-by)+h*(ey-cy);
    const d=max(.001,Math.hypot(tx,ty));
    points.push([px,py,r,-ty/d,tx/d])
  }
  return points
}
function legRibbon(surface,points){
  let a=[],b=[];
  for(const [x,y,r,nx,ny] of points){
    a.push(x+r*nx,y+r*ny);b.unshift(x-r*nx,y-r*ny)
  }
  surface.shape(...a,...b,[]);
  const cap=i=>{const [x,y,r]=points[i];surface.soft(x,y,r,r)};
  cap(0);cap(points.length-1);
  // The joint paths sample the elbow and wrist at exact thirds.
  if(points.length===22){cap(7);cap(14)}
}
// Test just beyond the inside edge, before adding the near leg. An
// edge facing empty air has no interior stroke, even during a reversal.
function overlapInk(points,side,coverage){
  const n=points.length-1;
  const line=points.map(([x,y,r,nx,ny],i)=>{
    nx*=side;ny*=side;
    const px=x+r*nx,py=y+r*ny;
    const at=d=>coverage(px+d*nx,py+d*ny);
    const overlap=(at(.6)+at(1.55)+at(2.65))/3;
    return [px,py,nx,ny,overlap];
  });
  return line.map(([x,y,nx,ny,a],i)=>{
    const t=i/n,reach=ease((t-.04)/.26)*ease((.98-t)/.24);
    const contact=(line[max(0,i-1)][4]+a*2+line[min(n,i+1)][4])*.25;
    return [x,y,nx,ny,reach*min(a,contact)]
  })
}
function cat(c,opt={}){
  const {id='sit',t=0,coat=0,x=0,y=0,unit=1,dir=0,shadow=true,avatar=false,fx=true}=opt;
  const rig=opt.rig||rigFor(opt), a=TAU*t,b=sin(a);
  const brush=pen(c),{p,l,e,at,back}=brush, o=coats[coat],gold=o.eye,body=o.base,edge=coat===2?'#D1D0C7':paper;
  const [up,closed,visible,profile,curve,mouth,dizzy,flick]=rig.face;
  const [sleeping,stars,sound,ball]=rig.effects;
  const [lift,rotation,shadowY,width]=rig.root;
  const contour=envelope(c.nativeContour?.raster ? c.nativeContour : null),{shape,soft}=contour;
  // Use the same strokes in the pointer and in the magnified study.
  // Keep a minimum screen weight at cursor scale, with tapered ends.
  const detail=!avatar&&opt.details!==false;
  const pencil=coat===0?'#4C4A49':o.line;
  const weight=clamp(1.03/max(unit,.1),.91,1.85);
  const skeleton={},limbs={};
  const [glance,extension,,,hit,squashing,rebound]=rig.acting;
  const reveal=clamp(abs(glance)),facing=glance>0?1:-1;
  const depth=legDepth(rig,'frontR'),haunch=legDepth(rig,'rearR'),inside=rig.planes[2];
  const near=depth>0?'frontR':'frontL',far=depth>0?'frontL':'frontR';
  const closeHind=haunch>0?'rearR':'rearL',farHind=haunch>0?'rearL':'rearR';
  const seamStrength=clamp(abs(depth*inside));
  let seam;
  // A tapered sliver, kept on the contour through changes of depth.
  function drawSeam(){
    const outer=[],inner=[];
    for(const [x,y,nx,ny,k] of seam){
      const r=weight*.64*seamStrength*k;
      outer.push([x+r*nx,y+r*ny]);inner.unshift([x-r*nx,y-r*ny])
    }
    const points=outer.concat(inner),path=[];
    for(let i=0;i<points.length;i++){
      const [x,y]=points[i],[a,b]=points[(i+1)%points.length];
      path.push([x,y,(x+a)/2,(y+b)/2])
    }
    p(pencil,null,0,...points[0],...path,[])
  }
  // At a profile angle the ears gradually overlap and the far eye vanishes.
  function head(under,earEdge=0){
    const [hx,hy,s,tilt,yaw,squash]=avatar?[0,4,1.54,-.11,-.25,1]:rig.head;
    const turn=clamp(yaw,-1,1),far=abs(turn),tx=turn*6.2;
    const ctx=under?contour:brush;
    ctx.at(hx,hy,tilt,s,s*squash);ctx.at(0,0,0,1-.16*far,1);
    const side=turn>0?1:-1,P=clamp(profile)*ease((far-.46)/.41);
    const pin=3.15*squashing-1.65*rebound;
    const A=-15+turn*2.6-flick+reveal*1.3-pin,B=14+turn*2.7-reveal*1.3+pin;
    const dropA=6.5*max(0,rig.head[6]||0)+pin,dropB=6.5*max(0,-rig.head[6]||0)+pin;
    if(under||detail){
      const tween=(v,end)=>v.map((x,i)=>mix(x,end[i],P));
      // The cheek changes tangent below the ear. The leading edge follows
      // the brow while the back edge tucks toward the nape.
      const start=-23.5-2*P, ear=-side*4.5;
      const a=glance<0?reveal*.55:0,b=glance>0?reveal*.55:0;
      const puff=(d)=>d*(3.3+hit*.35);
      // Mask the far shoulder with the exact animated cheek, inside
      // the one outer contour shared by all the body parts.
      const silhouette=under?shape:(...points)=>{
        if(earEdge)p(null,pencil,weight*earEdge,...points.slice(0,-3));
        else p(body,null,0,...points);
      };
      silhouette(start-puff(a),4,
        tween([-23.7-5.8*a,-3,-21,-11,-19.8+2*a,-15+2*a],[-26,-6,-22,-12,-15+ear*.5,-16]),
        tween([A-4.6,-20+dropA*.55,A-2.5,-29+dropA,A,-29.5+dropA],[-14+ear,-19,-10+ear,-32,-8+ear,-32]),
        tween([A+4,-30+dropA,A+7.6,-12,tx,-12.3],[-5+ear,-32,-4+ear,-21,ear,-21]),
        tween([5+tx,-12.6,B-3.5,-27.8+dropB,B,-27.8+dropB],[4+ear,-21,6+ear,-30,8+ear,-30]),
        tween([B+3.1,-27.8+dropB,B+4.7,-20+dropB*.55,19.8-2*b,-13+2*b],[11+ear,-30,12+ear,-19,15+ear*.5,-16]),
        tween([21.9,-7,23.4+5.8*b,-1,23.5+puff(b),3.7],[22,-11,26,-5,26,3]),
        [25+P,16,14,22.9,0,22.9],[-15,22.9,-24-2*P,16,start-puff(a),4],[]);
    }
    if(!under&&!earEdge){
      if(detail){
        // A single sweep under the cheek. Shorten the far half instead
        // of flipping a static arc when the kitten turns its head.
        const bias=clamp(turn*2.7,-1,1)*(1-2*visible);
        const w=weight*(1-.12*visible);
        for(const n of [-1,1]){
          const t=.67+.50*n*bias, end=t*t*(3-2*t);
          const x=14*t,bx=28*t-3.5*t*t,by=22.5-6.9*t*t;
          const ex=42*t-10.5*t*t-8*t*t*t,ey=22.5-20.7*t*t+1.8*t*t*t;
          at(0,0,0,n*(1+.064*P+(n===facing?.05*reveal:0)),1);
          p(pencil,null,0,0,22.5+w*.47,[x,22.5+w*.53,bx+w*.84*end,by+w*.49,ex,ey],
            [bx-w*.84*end,by-w*.49,x,22.5-w*.53,0,22.5-w*.47],[]);
          back()
        }
      }
      if(coat===1){
        for(let j=-1;j<=1;j++){
          at(j*5+tx,-10+(j===0?1:0),-j*.18);
          l(o.line,1.9,0,-.5,[.7,2,.6,5-abs(j)]);back()
        }
      }
      const shift=turn*12.6;
      // One eye per side throughout the turn. When the cheek occludes
      // the face, the near eye rolls around its edge and the far eye fades.
      const showing=detail?ease((reveal-.05)/.95):0;
      for(const sign of [-1,1]){
        const away=max(0,sign*turn),rim=sign===facing?showing:0;
        const k=clamp(visible)*(sign===side?1:1-ease(P*1.18))*(1-showing)+rim;
        if(k<.06)continue;
        const turnEye=rim/k;
        const eyeTone=k<.98?gold+Math.round(k*255).toString(16).padStart(2,'0'):gold;
        const rx=mix(mix(4.35*(1-.66*away),3.48,P),3.4*showing,turnEye);
        const ry=mix(4.82-.23*away,(4.66-.78*hit)*ease(showing*2.4),turnEye);
        const xx=mix(shift+sign*(8.48-.8*far),side*18.65,P);
        const yy=mix(6.7+1.25*up+sign*turn*.35,5+up*1.4,P);
        at(mix(xx+turn*2*(1-k),facing*(22.9-6.45*showing),turnEye),
          mix(yy,4.55-1.07*extension,turnEye),sign*(.04-.11*turnEye),.62+.38*k,.87+.13*k);
        if(dizzy>.4){
          l(gold,1.25,0,0,[2,-3,4,2,0,2],[-4,2,-4,-4,.5,-4],[6,-4,6,5,0,5]);
        }else{
          const k=ease((closed-.35)/.55);
          const h=max(0,ry*(1-clamp(closed*1.25))),cy=k*curve*3.6;
          // Both eyelids converge onto the same continuous closed curve.
          l(eyeTone,mix(1.62,clamp(1.35/unit,1.74,2.4),turnEye),-rx,0,[-rx,cy-h*1.335,rx,cy-h*1.335,rx,-.5*k],
            [rx,cy+h*1.335,-rx,cy+h*1.335,-rx,0]);
        }
        back()
      }
      if(mouth>.05){e('#B3322E',shift,15.4,3.4*mouth,4.5*mouth,paper,.65);e('#FF7874',shift,17.25,2.5*mouth,1.9*mouth)}
    }
    ctx.back();ctx.back()
  }
  at(x,y,0,unit);c.lineCap=c.lineJoin='round';
  if(shadow&&!avatar)for(let i=1;i<=10;i++)e('#10101405',0,shadowY,width*(1.30-i*.084),9-i*.71);
  at(0,lift,rotation);
  if(!avatar){
    const T=rig.trunk;
    shape(T[0],T[1],...Array.from({length:6},(_,i)=>T.slice(i*6+2,i*6+8)),[]);
    for(let a of [rig.shoulder,rig.hip])if(a[2]>.1&&a[3]>.1)soft(...a);
    // The end of each scapula slides over the ribs. Join it to the
    // centreline before tracing the silhouette, also during interrupted
    // transitions where the chest and the forelegs blend at different speeds.
    const mx=(T[0]+T[18])*.5,my=(T[1]+T[19])*.5;
    function attach(x,y,r,w){
      const dx=x-mx,dy=y-my,d=Math.hypot(dx,dy);
      if(d<5)return;
      const a=dy/d,b=-dx/d;
      shape(mx+r*a,my+r*b,x+w*a,y+w*b,x-w*a,y-w*b,mx-r*a,my-r*b,[]);
    }
    attach(rig.head[0],rig.head[1]+rig.head[2]*6,13,12);
    tailRibbon(contour,opt.tailPoints||tailSpine(rig.tail));
    for(const part of [farHind,closeHind,far,near]){
      const leg=rig[part];
      let joints;
      if(rig.links[0]>.001){
        const bones=skeleton[part]=limbJoints(rig,part);
        joints=jointStroke(rig,part,leg,bones)
      }
      const wrist=part.startsWith('front')?1.04*(1-clamp(rig.links[0])):0;
      const points=limbs[part]=legSections(leg,joints,wrist);
      // For in-betweens use the blended path visible on screen.
      if(opt.joints&&rig.links[0]<.999)skeleton[part]=curveJoints(rig,part,points);
      if(detail&&part===near&&seamStrength>.012)
        seam=overlapInk(points,Math.sign(inside),contour.coverage);
      attach(...points[0].slice(0,2),10.7,leg[8]);
      legRibbon(contour,points);
    }
  }
  head(true);
  const clipped=contour.finish(brush,body,edge);
  if(detail&&(abs(depth)>.001||abs(haunch)>.001||rig.tailDepth[0]>.02)){
    // Treat the trunk as an opaque surface. Repaint it over the far
    // legs, then place the near pair under the animated cheek.
    const shadow=coat===0?'#020204':o.line;
    const light=coat===0?'#252528':'#FFFFFF';
    const tint=(shade,k)=>'#'+[1,3,5].map(i=>{
      const a=parseInt(body.slice(i,i+2),16),b=parseInt(shade.slice(i,i+2),16);
      return Math.round(mix(a,b,clamp(k))).toString(16).padStart(2,'0');
    }).join('');
    function paintLeg(name){
      const z=legDepth(rig,name),front=name.startsWith('front');
      const gain=coat===0?(front?.46:.11):(front?.105:.035);
      const color=z>0?tint(light,z*gain):tint(shadow,-z*(front?.92:.84));
      legRibbon({shape:(...q)=>p(color,null,0,...q),soft:(x,y,r)=>e(color,x,y,r)},limbs[name]);
    }
    paintLeg(farHind);paintLeg(far);
    const T=rig.trunk;
    p(body,null,0,T[0],T[1],...Array.from({length:6},(_,i)=>T.slice(i*6+2,i*6+8)),[]);
    for(const a of [rig.hip,rig.shoulder])if(a[2]>.1&&a[3]>.1)e(body,...a);
    paintLeg(closeHind);paintLeg(near);
    if(seam)drawSeam();
    if(rig.tailDepth[0]>.02){
      // The back view foreshortens the tail against the haunches.
      // Use the same outline as the silhouette with softly rounded ends.
      const color=tint(coat===2?shadow:light,clamp(rig.tailDepth[0])*(coat===0?.46:.13));
      const tail=opt.tailPoints||tailSpine(rig.tail);
      tailRibbon({shape:(...q)=>p(color,null,0,...q),soft:(x,y,r)=>e(color,x,y,r)},tail);
    }
  }
  head(false);
  // Seen from the back, the ears pass in front of the raised arms.
  // Trace the actual animated upper head only inside those arm ribbons.
  if(detail&&visible<.95)for(const name of [far,near]){
    const points=limbs[name];
    const [px,py]=points.at(-1);
    const rise=ease((rig.head[1]-py-13)/19)*(1-visible);
    if(rise<=.04||abs(px-rig.head[0])>52)continue;
    legRibbon({shape:brush.cut,soft(){}},points);
    head(false,rise*.95);
    back();
  }
  if(clipped)back();
  if(opt.joints&&skeleton.frontL){
    const mid=(l,r)=>[mix(l[0][0],r[0][0],.5),mix(l[0][1],r[0][1],.5)];
    const hip=mid(skeleton.rearL,skeleton.rearR),scapula=mid(skeleton.frontL,skeleton.frontR);
    const axis='#B7B5B1';
    l(axis,.95,...hip,...scapula,rig.head[0],rig.head[1]);
    for(const pair of ['rear','front']){
      const u=skeleton[pair+'L'][0],v=skeleton[pair+'R'][0];
      l(axis,.95,u[0],u[1],v[0],v[1]);
    }
    const active=opt.strike?.grip?(opt.strike.side>0?'frontR':'frontL'):opt.strike?.hand||near;
    for(const name of [farHind,far,closeHind,near]){
      const joints=skeleton[name],col=active===name?'#FFC129':legDepth(rig,name)<0?'#88878B':'#E7E6E2';
      l(col,active===name?1.32:1,...joints.flatMap(([x,y])=>[x,y]));
      for(const [x,y] of joints)e(col,x,y,1.94,1.94,body,.61)
    }
  }
  back();
  if(!avatar&&fx){
    const hit=sampleStrike(opt);
    if(hit?.contact){
      const {x,y}=hit,k=pulse((t-.366)/.143,.2,.49)*(1-ease((hit.dwell||0)/.065));
      for(const r of [-.8,0,.8]){
        const angle=Math.atan2(y,x)+r,v=cos(angle),w=sin(angle);
        l('#EEAF16',max(.1,1.8*k),x+v*10,y+w*10,x+v*(10+6*k),y+w*(10+6*k))
      }
    }
    if(ball>.02)yarn(c,(rig.head[4]>0?1:-1)*(52+2*b),41,10.6*ball,.6*b);
    if(sleeping>.02)for(let i=0;i<3;i++){
      const z=(t+i/3)%1,sz=(.52+.79*z)*sin(z*Math.PI)*sleeping;
      if(sz<.001)continue;
      at(-2+18*z,-8-40*z,.13-cos(z*4)*.13,sz);
      l('#515151',2,-4,-4,4,-4,-4,4,4,4);back()
    }
    if(stars>.01){
      for(let i=0;i<4;i++){let z=i*TAU/4+a*2;sparkle(c,cos(z)*34,-53+sin(z)*6,stars*4.8,honey,z)}
    }
    if(sound>.01){
      at(-25,-50-3*b,-.15,sound);
      p(paper,ink,1.2,-16,0,[-16,-14,17,-14,17,-1],[17,10,-15,11,-16,0]);
      e(paper,10,11,2.15,1.4,ink,1);e(paper,14,14,1,1,ink,.6);
      l(ink,1.3,-10,-1,[-10,-5,-5,-6,-5,-1]);l(ink,1.3,5,-1,[5,-5,10,-5,10,-1]);
      l(ink,1.3,-4,1,[0,5,4,1]);back()
    }
  }
  back()
}
