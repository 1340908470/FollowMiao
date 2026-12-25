// Coordinates are in logical screen points, increasing downward in both hosts.
function gripPlan(x,y,ox,oy,d,bounds){
  const vx=(x-ox)/d,vy=(y-oy)/d,r=Math.hypot(vx,vy);
  const [l,t,right,b]=bounds;
  let pitch=vy/max(.1,r);
  if(y-t<36*d)pitch=min(pitch,-.92);
  if(b-y<36*d)pitch=max(pitch,.87);
  const rear=ease((-pitch-.05)/.43);
  let side=vx>=0?1:-1;
  if(x-l<43*d)side=-1;
  if(right-x<43*d)side=1;
  const cross=side*vx<0;
  const v=mix(clamp(pitch*39+6+(cross?7:0),-19,43),max(-42,pitch*48),rear);
  const width=mix(Math.sqrt(max(0,45**2-(v-12)**2))+.8,Math.sqrt(max(25**2,49**2-v**2)),rear);
  return {u:side*(cross?max(25,width*.74):width),v,side,rear}
}
// Pick the support position without consulting the mouse button. Keep an
// open sightline past the cheek and room for either paw to unfold.
function plantFor(f,h,size){
  const d=size/108,[l,t,r,b]=f.bounds;
  const dx=h.x-h.originX,dy=h.y-h.originY,dist=Math.hypot(dx,dy);
  const near=dist<=56*d||(dist<=71*d&&max(abs(dx),abs(dy))<=51*d);
  const k=size*.44/max(.001,dist);
  let cx=near?h.originX:clamp(h.x-dx*k,l+size*.44,r-size*.44);
  let cy=near?h.originY:clamp(h.y-dy*k,t+size*.46,b-size*.43);
  let u=(h.x-cx)/d,v=(h.y-cy)/d;
  const prior=f.plant;
  if(prior&&prior.size===size&&prior.cx===cx&&prior.cy===cy&&
      Math.hypot(prior.x-h.x,prior.y-h.y)<1.5)
    return {...prior,u,v,x:h.x,y:h.y,adjust:false};
  const radius=Math.hypot(u,v);
  const high=v<0&&(v<-.27*radius||(near&&f.mixer.last?.face[2]<.28));
  // Reach straight overhead by leaning the head aside, keeping
  // both hind feet where they were at mouse-down.
  const blocked=high&&abs(u)>12&&(abs(u)<26||radius<35);
  const crowded=!high&&radius<22;
  let adjust=false;
  if((blocked||crowded)&&f.following){
    // For a crowded oblique target, take the open side of the cheek.
    const toward=abs(u)>5?Math.sign(u):-(f.tail.side||1);
    const below=crowded&&v>abs(u);
    const across=below?abs(u):high?30:33;
    const depth=below?34:high?clamp(v,-40,-33):v;
    const safeX=sign=>clamp(h.x-sign*across*d,l+size*.44,r-size*.44);
    cx=safeX(toward);
    if(abs(h.x-cx)<across*d-.1)cx=safeX(-toward);
    cy=clamp(h.y-depth*d,t+size*.46,b-size*.43);
    u=(h.x-cx)/d;v=(h.y-cy)/d;
    adjust=near&&!!f.mixer.last&&Math.hypot(h.originX-cx,h.originY-cy)>2*d;
  }
  const angle=Math.hypot(u,v)<2?(f.heading??0):Math.atan2(u,v);
  const dir=[sin(angle),cos(angle)];
  const rear=near&&f.mixer.last?.face[2]<.28&&v<0?1:ease((-dir[1]-.05)/.43);
  const tailSide=abs(dir[0])>.25?-Math.sign(dir[0]):f.tail.side||1;
  const pads={};
  if(adjust||(near&&f.id==='sit'&&f.mixer.last&&f.mixer.key?.startsWith('watch'))){
    const stance=adjust?rigFor({id:'sit',watch:true,dir,up:dir[1],tailSide}):f.mixer.last;
    for(const name of f.feet.feet)pads[name]=stance[name].slice(6,8)
  }
  return {x:h.x,y:h.y,cx,cy,u,v,size,dir,rear,tailSide,pads,adjust,bearing:dx/max(1,dist)}
}
// Close-range motion. Keep paws in world coordinates through each support
// phase. Only the airborne diagonal pair can advance. Between steps the
// centre stays completely still while the ears and eyes follow the cursor.
class Footwork {
  constructor(){
    this.feet=['frontL','frontR','rearL','rearR'];
    this.pair=0;this.stance=null;
  }
  clear(){this.move=null;this.stance=null}
  // Take off from the actual feet, including a previous unfinished step.
  prepare(f,h,plant,span){
    this.scale=plant.size;
    this.stance=this.feet.map(name=>f.mixer.last[name].slice(6,8));
    this.move={x:h.originX,y:h.originY,dx:plant.cx-h.originX,dy:plant.cy-h.originY,
      targets:this.feet.map(name=>plant.pads[name]),time:0,span,p:0};
  }
  position(f,dt,size,rate,dx,dy,d,reduced){
    const dist=Math.hypot(f.px-f.x,f.py-f.y);
    const moving=this.move;
    if(reduced||!f.following||f.action||d>size*.275||
      (!moving&&f.speed>size*.92)){
      this.clear();return false
    }
    if(!moving){
      if(d>size*.064&&dist>size*.43){
        const length=clamp(d+size*.064,.135*size,.255*size);
        const span=clamp(.243/rate-.31*d/size,.143,.26);
        this.move={x:f.x,y:f.y,dx:dx*length/d,dy:dy*length/d,time:0,span};
        this.pair^=1;
      }else{
        f.speed=f.vx=f.vy=0;return true;
      }
    }
    const m=this.move;
    m.time+=dt;
    const t=m.p=clamp(m.time/m.span),k=ease(t);
    f.x=m.x+m.dx*k;f.y=m.y+m.dy*k;
    f.vx=m.dx*6*t*(1-t)/m.span;f.vy=m.dy*6*t*(1-t)/m.span;
    f.speed=Math.hypot(f.vx,f.vy);
    f.quiet=0;
    return true
  }
  // A second, independent pair of planted feet when the forepaws are
  // occupied. The hind pads yield one at a time under a slow pull.
  brace(p,f,size,dt){
    const s=p.strike;
    if(!s?.grip){this.hind=null;return}
    const rig=p.rig,d=size/108;
    const legs=[rig.rearL,rig.rearR];
    // Keep the planted hind pads in screen space. During a rapid bound
    // or half-turn hand the feet back to the travelling gait.
    const settled=(1-(s.free??0))*(1-(s.exchange||0));
    if(!this.hind&&!settled)return;
    const targets=legs.map(leg=>[f.x+leg[6]*d,f.y+leg[7]*d]);
    if(!this.hind)this.hind={pts:targets.map(q=>q.slice()),index:s.side>0?1:0,
      weight:settled,x:f.x,y:f.y,vx:0,vy:0};
    const h=this.hind;
    h.weight+=clamp(settled-h.weight,-dt*11,dt*11);
    if(h.weight<=0){this.hind=null;return}
    const k=1-Math.exp(-32*dt);
    h.vx=mix(h.vx,(f.x-h.x)/max(dt,.001),k);
    h.vy=mix(h.vy,(f.y-h.y)/max(dt,.001),k);
    h.x=f.x;h.y=f.y;
    const speed=Math.hypot(h.vx,h.vy)/d;
    const errors=targets.map(([x,y],i)=>Math.hypot(x-h.pts[i][0],y-h.pts[i][1])/d);
    if(!h.swing){
      // Let the more extended leg go first at pickup and on bends.
      if(errors[1-h.index]>errors[h.index]+5)h.index^=1;
      const [x,y]=h.pts[h.index];
      if(errors[h.index]>6.4)h.swing={x,y,phase:0};
    }
    if(h.swing){
      const swing=h.swing,i=h.index,[x,y]=targets[i];
      const span=clamp(11.5/max(1,speed),.064,.146);
      swing.phase=clamp(swing.phase+dt/span);
      const t=ease(swing.phase),lift=sin(t*Math.PI);
      // Step ahead of the hips, land, then push back through that foot.
      const reach=min(.058,6.5/max(1,speed));
      h.pts[i]=[mix(swing.x,x+h.vx*reach,t),mix(swing.y,y+h.vy*reach,t)-6*d*lift];
      if(t>=1){h.swing=null;h.index^=1}
    }
    for(let i=0;i<2;i++){
      const leg=legs[i],[x,y]=h.pts[i];
      const dx=h.weight*clamp((x-f.x)/d-leg[6],-15,15);
      const dy=h.weight*clamp((y-f.y)/d-leg[7],-11,11);
      // Let the knee fold into the flank and carry the hock with the toe.
      leg[2]+=.39*dx;leg[3]+=.42*dy;
      leg[4]+=.9*dx;leg[5]+=.84*dy;
      leg[6]+=dx;leg[7]+=dy;
    }
  }
  pose(p,f,size){
    const rig=p.rig,m=this.move;
    if(!p.watch||!p.precise){
      this.clear();return;
    }
    const pressure=clamp((Math.hypot(f.px-f.x,f.py-f.y)/size-.27)/.28);
    if(!f.mixer.change){
      rig.head[0]+=2.8*pressure*(p.dir[0]||0);
      rig.head[1]+=1.45*pressure*(p.dir[1]||0);
    }else if(!m&&!this.stance)return;
    const x0=m?m.x:f.x,y0=m?m.y:f.y;
    if(!this.stance||this.scale!==size){
      this.scale=size;
      this.stance=this.feet.map(part=>[rig[part][6],rig[part][7]]);
    }
    // During a turn let the body lead and adjust one pair at a time. While
    // simply looking around, do not let projected foot endpoints drift.
    if(!m&&!f.mixer.change){
      const spread=max(...this.feet.map((part,i)=>Math.hypot(
        rig[part][6]-this.stance[i][0],rig[part][7]-this.stance[i][1])));
      if(spread>6){
        this.pair^=1;
        this.move={x:f.x,y:f.y,dx:0,dy:0,time:0,p:0,span:.198};
      }
    }
    const t=m?.p||0;
    if(m&&!m.targets)m.targets=this.feet.map(part=>[rig[part][6],rig[part][7]]);
    const scale=108/size;
    for(let i=0;i<4;i++){
      const part=rig[this.feet[i]];
      // Transfer support to the other forepaw before the step ends.
      // The striking wrist now follows the lift instead of stepping twice.
      if(p.adjusting&&p.strike?.hand===this.feet[i])continue;
      let delay=(i===0||i===3)===!!this.pair?0:.57, span=.43;
      if(p.adjusting){
        // Lead with the paw on the travelling side. The hind feet
        // gather together under the hips instead of doing the splits.
        // One forepaw is always planted until the new stance is reached.
        const leading=(i%2===0)===(m.dx<0);
        delay=i<2?(leading?0:.52):(leading?.11:.21);
        span=i<2?.48:.68;
      }
      const swing=clamp((t-delay)/span),k=ease(swing);
      const lift=sin(k*Math.PI)*(p.adjusting&&i>=2?7:5.2);
      const [x,y]=this.stance[i];
      const u=m?mix(x,m.targets[i][0]+m.dx*scale,k):x;
      const v=m?mix(y,m.targets[i][1]+m.dy*scale,k):y;
      const wx=u+(x0-f.x)*scale,wy=v+(y0-f.y)*scale-lift;
      part[4]+=(wx-part[6])*.76;part[5]+=(wy-part[7])*.74;
      part[6]=wx;part[7]=wy;
    }
    if(p.adjusting){
      const hop=sin(Math.PI*t)**2;
      rig.head[1]-=hop*3.1;
      rig.hip[1]-=hop*4.4;
      rig.tail[1]-=hop*4.4;
      for(const part of [rig.rearL,rig.rearR]){
        part[1]-=hop*4.4;part[3]-=hop*2.4;
      }
    }else if(m){
      const shift=sin(2*Math.PI*t),dip=sin(2*Math.PI*t)**2;
      rig.head[0]+=(this.pair?1:-1)*shift*1.34;
      rig.head[1]-=dip*1.4;
      if(t>=1){this.stance=m.targets;this.move=null}
    }
  }
}
// The pelvis drives the root. A damped angular spring at each joint
// carries a change of pitch or heading out to the tip, with less muscle
// stiffness farther from the body. Acceleration is measured at the hip
// (not the cursor) so a resting cat doesn't wag on every pointer event.
class TailMotion {
  constructor(){this.joints=[];this.vx=0;this.vy=0}
  guide(p,dt,reduced,f){
    const old=this.side;
    if(p.strike?.plant)this.side=p.strike.plant.tailSide;
    else if(p.strike)this.side=-p.strike.side;
    else if(p.watch||p.id==='walk'||p.id==='run'){
      const dx=Array.isArray(p.dir)?p.dir[0]:dirs[p.dir||0][0];
      // Close to straight ahead, preserve the side the tail was on.
      if(abs(dx)>.25)this.side=dx>0?-1:1;
    }
    this.side??=1;
    // This threshold is crossed *after* the body turns through x=0.
    // Interpolate independently so a slow turn never teleports the root.
    if(this.side!==old||this.projection==null){
      this.from=this.projection??this.side;this.elapsed=0;
    }
    this.elapsed+=dt;
    this.projection=mix(this.from,this.side,reduced?1:ease(this.elapsed/.215));
    p.tailSide=this.projection;
    // A precision step and a full stride use the same travel direction.
    // Hold the axis through braking, then let the tip peel off to one
    // side only when the feet have stopped. A glance alone stays quiet.
    const moving=p.id==='walk'||p.id==='run'||(p.watch&&!!f.feet.move&&!p.adjusting);
    const still=this.still??1;
    this.still=moving?0:still+dt;
    // A brief pause after planting the paws. Turn the tail out in
    // half the time it takes to lower it, even at low frame rates.
    const braking=moving?0:clamp(this.still-.054,0,dt);
    this.trail=clamp((this.trail??0)+(moving?dt/.078:-braking/.195));
    this.carry=clamp((this.carry??0)+(moving?dt/.093:-braking/.415));
    if(p.watch||p.id==='walk'||p.id==='run'){
      p.tailTrail=reduced?0:this.trail;
      p.tailCarry=reduced?0:this.carry;
    }
    this.time=(this.time??0)+dt;
    const resting=(p.watch||p.id==='sit')&&!p.strike;
    const sweep=(this.time%5.17-1.69)/1.38;
    // The angular springs already give a small rebound. Keep the idle
    // flick out of the fall so the visible tip cannot sweep up from a foot.
    this.flick=resting?ease((this.still-.76)/.36)*pulse(sweep,.29,.71)*sin(TAU*sweep):0;
  }
  sample(p,f,dt,size,reduced){
    const tail=p.rig.tail;
    if(reduced){this.joints.length=0;this.vx=this.vy=0;return}
    const first=!this.joints.length;
    const ratio=108/max(1,size),h=max(.001,dt);
    const vx=first?0:((f.x-this.x)*ratio+tail[0]-this.rootX)/h;
    const vy=first?0:((f.y-this.y)*ratio+tail[1]-this.rootY)/h;
    this.x=f.x;this.y=f.y;this.rootX=tail[0];this.rootY=tail[1];
    const k=1-Math.exp(-21*dt);
    const ux=k*(clamp(vx,-950,950)-this.vx),uy=k*(clamp(vy,-950,950)-this.vy);
    this.vx+=ux;this.vy+=uy;
    this.ax=clamp(ux/h/6200,-1,1);this.ay=clamp(uy/h/6200,-1,1);
    this.steps=max(1,Math.ceil(dt*240-1e-8));
    this.h=dt/this.steps;
    p.tailPoints=tailSpine(tail,this);
  }
  bend(i,t,pitch,yaw){
    const j=this.joints[i]??={p:pitch,y:yaw,dp:0,dy:0};
    const load=t*(.5+.5*t);
    // Project the impulse onto the two angular degrees of freedom.
    // A flick folds the last few joints, with a small counterbend
    // in the middle. It barely moves the base where the tail is heavy.
    const flick=t*t*(this.flick||0);
    const target=pitch+flick*(1.38*t-.49)+load*.32*(this.ax*sin(pitch)*sin(yaw)-this.ay*cos(pitch));
    const turn=yaw-.24*flick*sin(yaw)-load*(.20*this.ax*cos(yaw)+.00016*this.vx);
    const w=55-36*t,damping=2*w*(.91-.19*t),h=this.h;
    for(let n=0;n<this.steps;n++){
      j.dp+=h*(w*w*(target-j.p)-damping*j.dp);
      j.dy+=h*(w*w*(turn-j.y)-damping*j.dy);
      // A projected side change can request close to half a turn in
      // a single support phase. Limit the angular speed along the tail.
      j.dp=clamp(j.dp,-12,12);
      j.dy=clamp(j.dy,-10,10);
      j.p+=j.dp*h;j.y+=j.dy*h;
    }
    return [j.p,j.y]
  }
}
class Follower {
  constructor(x,y){
    this.x=this.tx=this.px=x;this.y=this.ty=this.py=y;
    this.speed=this.phase=this.quiet=this.clock=0;
    this.id='sit';this.action='';this.look=0;this.up=0;this.dir=0;
    this.bounds=[-1e6,-1e6,1e6,1e6];this.hit=null;this.following=false;
    this.feet=new Footwork();this.tail=new TailMotion();this.actionSequence=0;this.mixer=new PoseMixer();this.serial=0;this.pending=[];
    this.vx=0;this.vy=0;this.heading=null;
    this.lastShake=-10;this.row=[];this.sign=0;this.lastTurn=x;
  }
  actionFor(id){
    this.plant=null;this.actionSequence++;this.wakingFast=false;this.action=id;this.elapsed=0;this.quiet=0;
    this.startX=this.px;this.startY=this.py;
    if(id==='sleep')this.quiet=18;
  }
  aim(px,py,tx,ty,size,allowShake=true){
    this.following=false;
    const travel=Math.hypot(px-this.px,py-this.py);
    if(travel>.001){
      if(this.plant&&Math.hypot(px-this.plant.x,py-this.plant.y)>=1.5)this.plant=null;
      const wasAsleep=this.id==='sleep'||this.id==='nap';
      this.quiet=0;
      if(wasAsleep&&this.action!=='wake')this.actionFor('wake');
      if(this.action&&Math.hypot(px-this.startX,py-this.startY)>max(32,size*.6)){
        if(this.action==='wake')this.wakingFast=true;
        else if(this.action!=='dizzy')this.action='';
      }
      if(!this.held&&allowShake&&this.clock-this.lastShake>3.1){
        const d=px-this.lastTurn;
        if(abs(d)>max(19,size*.34)){
          if(this.sign&&this.sign!==Math.sign(d)){
            this.row=this.row.filter(v=>v>this.clock-.86);
            this.row.push(this.clock);
            if(this.row.length>=4){this.actionFor('dizzy');this.row=[];this.lastShake=this.clock}
          }
          this.sign=Math.sign(d);this.lastTurn=px;
        }
      }
    }
    this.px=px;this.py=py;this.tx=tx;this.ty=ty;
  }
  // The pointer is a target, not an origin for a fixed offset. A cat that
  // arrives from the left remains on the left. Within reach it just looks.
  follow(x,y,size,bounds,allowShake=true){
    this.bounds=bounds;
    const [l,t,r,b]=bounds;
    let dx=x-this.x,dy=y-this.y,d=Math.hypot(dx,dy);
    if(d>.05*size){this.bearing=Math.atan2(dy,dx)}
    const a=this.bearing??-.7;
    let radius=min(d,size*.44);
    // Inside the near field let the head track. A pointer crossing the
    // belly should not cause a back-step or an instant reversal.
    if(d<size*.23)radius+=min(size*.035,(size*.23-d)*.62);
    let px=clamp(x-cos(a)*radius,l+.44*size,r-.44*size);
    let py=clamp(y-sin(a)*radius,t+.46*size,b-.43*size);
    const planted=this.plant;
    if(planted&&planted.size===size&&Math.hypot(x-planted.x,y-planted.y)<1.5){
      px=planted.cx;py=planted.cy;
    }
    this.aim(x,y,px,py,size,allowShake);
    this.following=true
  }
  press(x,y,button=1,ticket=0){
    this.drop();
    if(button===1)this.held={x,y,active:false};
    this.tap(x,y,button,this.held,ticket)
  }
  release(x,y,size){
    if(this.held&&this.hit?.held===this.held&&Math.hypot(x-this.held.x,y-this.held.y)>max(4,size*.065)){
      // A down, a tiny drag and an up can all arrive before drag()
      // runs. Never resume an interrupted sidestep as an ordinary walk.
      if(this.hit.plan?.step)this.feet.clear();
      this.hit=null;
      if(this.pending.length)this.startHit(this.pending.shift())
    }
    this.drop()
  }
  drop(){
    if(this.held?.grip){
      const g=this.held.grip;
      this.heading=Math.atan2(g.u,g.v);this.phase=0;
      this.vx=0;this.vy=0;
    }
    this.held=null;
  }
  // The first contact belongs to mouse-down. Once gripped, the tip follows
  // the live pointer. The trunk rotates around it, even across the midline.
  drag(dt,size,reduced){
    const hold=this.held,d=size/108;
    if(!hold.grip){
      this.plant=null;
      const p=hold.plan||gripPlan(this.px,this.py,this.x,this.y,d,this.bounds);
      hold.grip={...p,x:this.x+p.u*d,y:this.y+p.v*d,dx:0,dy:0,time:0,
        lastX:hold.x,lastY:hold.y,restX:p.u,restY:p.v,heading:p.side,speed:0,travelSpeed:0,loading:0,lean:0,drive:0};
      this.action='';this.phase=0;
    }
    const g=hold.grip;
    // During pickup, fade only the initial separation. Follow new
    // pointer displacement immediately instead of jumping to a preset offset.
    if(!g.time){g.offsetX=this.px-g.x;g.offsetY=this.py-g.y}
    let vx=this.px-g.lastX,vy=this.py-g.lastY;
    g.lastX=this.px;g.lastY=this.py;
    const damping=1-Math.exp(-15*dt);
    g.dx=mix(g.dx,vx/max(dt,.001),damping);g.dy=mix(g.dy,vy/max(dt,.001),damping);
    // The paws work underneath the chest. Short reversals pull the object
    // back under the chin before the haunches change sides. Only use the
    // direction of travel to steer the stance, never to stretch an arm.
    const dist=Math.hypot(g.dx,g.dy),travel=Math.hypot(vx,vy)/d;
    const nx=g.dx/max(.01,dist),ny=g.dy/max(.01,dist);
    if(abs(nx)>.28&&travel>0)g.heading=nx>0?1:-1;
    const [l,t,r,b]=this.bounds;
    const pull=clamp(dist/(size*2.7));
    const rising=ease((-ny-.71)/.26);
    const arrive=ease((g.time+.5*dt)/.19);
    const reversing=g.heading!==g.side;
    const steer=1-Math.exp(-travel/(reversing?54:36));
    const shoulder=g.heading*(33-9*ny*ny+11*rising);
    g.restX=mix(g.restX,shoulder,steer);
    g.restY=mix(g.restY,mix(22+ny*8,-33,rising),steer);
    // Close the reach after making contact, even if the pointer stops.
    // The pads stay put and the body steps in over them.
    const down=ease((g.restY+4)/18);
    const gather=arrive*down*(1-Math.exp(-12*dt));
    g.restX=mix(g.restX,Math.sign(g.restX)*min(32+pull,abs(g.restX)),gather);
    g.restY=mix(g.restY,22.5+pull,.92*ease((abs(g.restX)-12)/17)*gather);
    const left=ease((this.px-l)/(54*d)),right=ease((r-this.px)/(54*d));
    const top=ease(((this.py-t)/d-9)/86),bottom=ease(((b-this.py)/d-9)/70);
    const restX=mix(38,mix(-38,g.restX,left),right);
    const restY=mix(40,mix(-43,g.restY,top),bottom);
    const oldX=g.x,oldY=g.y,oldU=g.u,oldV=g.v;
    // If the pointer outruns the initial reach, close the intervening gap
    // continuously. Normal drags hold the exact pointer coordinate.
    const lag=reduced||hold.plan?0:1-ease((g.time+dt)/.126);
    const dx=this.px-g.x-lag*g.offsetX,dy=this.py-g.y-lag*g.offsetY,gap=Math.hypot(dx,dy);
    const k=reduced?1:min(1,dt*max(1800,size*18,gap*9)/max(.01,gap));
    g.x+=dx*k;g.y+=dy*k;g.time+=dt;
    // The reach yields a few units, then the hindquarters drive the
    // chest forwards. A settled grip curls instead of dangling at full reach.
    const release=Math.exp(-22*dt);
    const ex=(g.u+(g.x-oldX)/d-restX)*release;
    const ey=(g.v+(g.y-oldY)/d-restY)*release;
    const flex=min(1,6/max(.01,Math.hypot(ex,ey)));
    let u=restX+ex*flex;
    let v=restY+ey*flex;
    // In a reversal keep both wrists below the chin or above the ears.
    // At an edge a previous turn can put the hips outside the screen.
    // Route around the cheek before crossing from overhead to the floor
    // (or back). Keep using the same speed limit throughout this pivot.
    const acrossTop=top<.52&&restY< -12;
    const acrossBottom=bottom<.52&&restY>12;
    if(!g.clearSide&&abs(g.u)<34&&
       ((acrossTop&&g.v> -19)||(acrossBottom&&g.v<11))){
      g.clearSide=abs(g.u)<4?Math.sign(restX)||g.side:g.side;
    }
    if(g.clearSide){
      if((acrossTop&&g.v> -21)||(acrossBottom&&g.v<12))u=37*g.clearSide;
      else g.clearSide=0;
    }
    const lane=g.u*u<=0?0:min(abs(u),abs(g.u));
    if(lane>=33)g.route=0;
    else if(!g.route)g.route=g.v< -19&&g.dy<.28*dist?-1:1;
    if(!g.clearSide&&lane<33){
      if(acrossTop)g.route=-1;
      if(acrossBottom)g.route=1;
    }
    const centre=1-ease((lane-21)/12);
    if(g.route)v=mix(v,g.route<0?min(v,-45):max(v,27),centre);
    const du=u-g.u,dv=v-g.v;
    const turn=min(1,dt*266/max(.001,Math.hypot(du,dv)))*(hold.plan?.62+.38*ease(g.time/.068):1);
    g.u+=du*turn;g.v+=dv*turn;
    if(abs(g.u)>2)g.side=Math.sign(g.u);
    g.pass=1-ease((abs(g.u)-3)/20);
    const rear=ease((-g.v/max(36,Math.hypot(g.u,g.v))-.12)/.46);
    g.rear=mix(g.rear,rear,1-Math.exp(-21*dt));
    const shift=Math.hypot(g.x-oldX-(g.u-oldU)*d,g.y-oldY-(g.v-oldV)*d);
    g.speed=mix(g.speed,shift/max(dt,.001),damping);
    // Pelvis, shoulder and head take the load in that order.
    const squat=sin(Math.PI*ease((g.time-.026)/.27));
    const plant=this.feet.hind;
    const step=plant?.swing?.phase??0;
    const drive=sin(Math.PI*step)*min(1,g.speed/size)*(plant?.weight||0);
    // Stifle and shoulder compress on landing. The paw never chases a
    // time-based gesture: every push after pickup belongs to a real step.
    g.drive=mix(g.drive,drive,1-Math.exp(-34*dt));
    // Pointer samples may be less frequent than display refreshes.
    // Filter travel speed before applying braking pressure.
    g.travelSpeed=mix(g.travelSpeed,Math.hypot(vx,vy)/max(.001,dt),1-Math.exp(-39*dt));
    const brake=clamp((g.speed-g.travelSpeed)/(size*1.17));
    g.loading=mix(g.loading,clamp(.74*squat+brake),1-Math.exp(-19*dt));
    g.lean=mix(g.lean,clamp(nx*g.side*pull,-1,1),1-Math.exp(-22*dt));
    this.x=g.x-g.u*d;this.y=g.y-g.v*d;
    this.id='drag';this.quiet=0;this.speed=g.speed;this.heading=Math.atan2(g.u,g.v);
    if(!reduced)this.phase=(this.phase+min(shift/(d*52),dt*3.35))%1;
    this.look=g.u/52;this.up=g.v/52;
    return {id:'drag',t:this.phase,look:this.look,up:this.up,serial:this.serial,
      strike:{...gripPose(g.u,g.v,g.side,clamp(g.speed/(size*3)),g.time),rear:g.rear,
        load:g.loading,lean:g.lean,drive:g.drive,free:ease((g.speed/size-1.58)/1.22),pickup:hold.plan?.hand,caught:!!hold.plan,exchange:ease(g.pass)}}
  }
  tap(x,y,button=1,held=null,ticket=0){
    // Snapshot the physical down event. The current pointer can continue
    // moving without dragging a paw away from a hit already in flight.
    // Successive targets can share a recovery. Do not skip contact or
    // change the rhythm of a repeat on the same spot or an opposite paw.
    const prev=this.lastTarget;
    const cadence=prev&&prev.button===button&&Math.hypot(x-prev.x,y-prev.y)>6?
      1-ease((this.clock-prev.when-.175)/.12):0;
    this.lastTarget={x,y,button,when:this.clock};
    const event={x,y,button,held,ticket,cadence};
    if(this.hit){
      if(this.pending.length<32)this.pending.push(event);
      return
    }
    this.startHit(event)
  }
  startHit(event){
    this.pivot=false;this.action='';this.hit={...event,serial:++this.serial,age:0,originX:this.x,originY:this.y,vx:this.vx,vy:this.vy};
    this.quiet=0;
  }
  swat(dt,size,reduced){
    const h=this.hit,d=size/108;
    if(!h.plan){
      const plant=plantFor(this,h,size);
      const {u,v,rear,cx,cy}=plant;
      const side=abs(u)>16?Math.sign(u):h.button===3?1:pawSide(h.button,rear);
      const travel=Math.hypot(cx-h.originX,cy-h.originY)/d;
      const step=plant.adjust&&!reduced?clamp(.063+travel*.00173,.093,.151):0;
      const hop=step||(reduced?0:clamp((travel-68)/1440,0,.19));
      const start=this.heading??Math.atan2(plant.dir[0],plant.dir[1]);
      if(step)this.feet.prepare(this,h,plant,step);
      h.plan={plant,side,hop,step,start};
      if(travel===0)h.vx=h.vy=0;
      this.plant=null;
    }
    const {plant,side,hop,step,start}=h.plan;
    let {u,v,rear,cx,cy}=plant;
    // The playground can be shrinking from its introductory size. Use
    // the actual scale of this frame without losing the down coordinate.
    if(size!==plant.size){
      cx=h.x-u*d;cy=h.y-v*d;
    }
    // Keep the outgoing paw outside the ear before changing shoulders.
    // Compress only the recovery of queued strikes, preserving contact time.
    const swap=rear>.5&&this.pending.length>0&&this.pending[0].button!==h.button;
    // Short strikes stay close to the ground. Leave a full lift for a
    // high target, then let the paw rebound while the tail catches up.
    const high=rear>.5&&v<0;
    const pace=1-.255*(hop||reduced?0:(h.cadence||0));
    const beat=(high?.455:.37)*pace;
    const recovering=swap&&h.touched&&h.age>=hop+.495*beat;
    // A second tap can start from the extended foreleg. Its first
    // beat is a short recoil, while landing retains its usual duration.
    const flick=h.again&&!hop;
    // A sidestep already loads the shoulders. Let the last part of that
    // step serve as the wind-up, without unplanting the rear feet.
    const windup=step&&!high?min(.48*step,.128*beat):0;
    const contactAt=hop+.375*beat-windup;
    const quick=flick?min(dt,max(0,contactAt-h.age)/1.4):0;
    h.age+=dt*(recovering?1.5:1)+quick*.4;
    // If a press becomes a drag, start with the wrist already on the
    // hotspot. Do not finish a release and immediately reach again.
    if(h.touched&&h.held&&this.held===h.held&&!this.pending.length){
      h.dwell=(h.dwell||0)+dt;
      // A held paw stays at the down point. Keep a second, continuous
      // clock for the weight transfer rather than freezing the entire pose.
      const impact=hop+.435*beat-windup;
      h.supportTime=(h.supportTime||0)+max(0,h.age-impact);
      h.age=min(h.age,impact);
    }
    const elapsed=(h.age-hop+windup)/beat;
    const rebound=high?.079*ease((elapsed-.375)/.22):.08*max(0,elapsed-.375);
    let a=clamp(elapsed+rebound);
    if(reduced)a=max(.42,a);
    if(!h.touched&&a>.495)a=.425;
    const span=step||hop+beat*.348,u0=reduced?1:clamp(h.age/span),k=ease(u0);
    const carry=span*u0*(1-u0)*(1-u0);
    this.vx=this.vy=0;
    this.x=mix(h.originX,cx,k)+clamp(h.vx,-size*7,size*7)*carry;
    this.y=mix(h.originY,cy,k)+clamp(h.vy,-size*7,size*7)*carry;
    this.speed=0;this.quiet=0;
    const adjusting=step&&h.age<step;
    if(adjusting){
      const delta=Math.atan2(u,v)-start;
      this.heading=start+Math.atan2(sin(delta),cos(delta))*ease(u0*1.15);
      this.dir=[sin(this.heading),cos(this.heading)];
      this.id='sit';
      this.feet.move.time=h.age;
      this.feet.move.p=u0;
      if(h.age<hop-windup)return {id:'sit',watch:true,precise:true,adjusting:true,t:.09,dir:this.dir,up:this.dir[1]};
    }
    if(h.age<hop-windup){
      const dir=this.turn(cx-h.originX,cy-h.originY,dt);
      this.id='run';this.phase=(this.phase+dt*2.25)%1;
      return {id:'run',dir,t:this.phase};
    }
    // Resolve the tip from the world-space target in the very same pose
    // used by both renderers. By the contact interval the trunk is planted.
    const button=h.button;
    const strike=solvePaw(a,side,u,v,button,rear);
    let phase=a;
    if(flick&&a<.375){
      // Keep the weight over the planted feet. Fold the wrist on the
      // target side of the cheek, then snap back on a smaller arc.
      const retract=ease(a/.187),snap=clamp((a-.187)/.188);
      const load=retract*(1-snap*snap);
      phase=mix(.52+.095*retract,.375,ease(snap));
      const recoil=solvePaw(phase,side,u,v,button,rear);
      const dx=high?2.25-.21*max(0,abs(u)-29)-2.8*snap:
        2.5-11*ease((abs(u)-31)/14)-2*snap;
      const dy=high?min(15,abs(v)*.56):-8-5*ease(v/32);
      Object.assign(strike,recoil,{contact:false,compression:0,
        x:u+strike.lane*dx*load,y:v+dy*load});
    }
    strike.pace=pace;
    strike.plant=plant;
    strike.dwell=h.dwell||0;
    if(h.supportTime&&!reduced){
      // Release the stored energy through the chest, not the fingertip.
      // Keep the offset on button-up and fade it into the return stroke.
      const hold=h.supportTime;
      const yieldWeight=1-Math.exp(-14*hold)*cos(18*hold);
      const release=1-ease((a-.45)/.245);
      strike.balance=release*(yieldWeight+.07*sin(7*hold)*ease(hold/.25));
      strike.compression*=1-.56*strike.balance;
    }
    if(!h.readyHead&&this.mixer.key?.startsWith('watch')&&this.mixer.last.face[2]<.2)
      h.readyHead=this.mixer.last.head.slice();
    strike.readyHead=h.readyHead;
    if(strike.contact){
      h.touched=true;h.contacts=(h.contacts||0)+1;
      if(h.held)h.held.plan={u,v,side,rear,hand:strike.hand};
      if(Math.hypot(this.px-h.x,this.py-h.y)<1.5)this.plant={...plant,cx,cy,size};
    }
    this.look=clamp(u/46,-1,1);this.up=clamp(v/46,-1,1);
    this.id=strike.paw;
    let out={id:this.id,t:phase,look:this.look,up:this.up,strike,serial:h.serial,ticket:h.ticket};
    if(adjusting)Object.assign(out,{adjusting:true,watch:true,precise:true,dir:this.dir});
    if(a>=1||(h.touched&&(this.held?.active||this.pending.length&&a>=(swap?.8:.52)))){
      this.hit=null;this.phase=0;this.heading=Math.atan2(u,v);
      if(this.pending.length){
        const next=this.pending.shift();
        const again=a<.745&&next.button===h.button&&h.button!==3&&
          Math.hypot(next.x-h.x,next.y-h.y)<1.5&&this.plant?.size===size;
        this.startHit({...next,again});
      }
    }
    return out
  }
  turn(dx,dy,dt,fast=false,urgency=0){
    const target=Math.atan2(dx,dy);
    if(this.heading==null)this.heading=target;
    const difference=target-this.heading;
    const arc=Math.atan2(sin(difference),cos(difference));
    const limit=dt*(fast?18:10.6)*(1+urgency);
    this.heading+=clamp(arc*(1-Math.exp(-(fast?30:19)*(1+urgency)*dt)),-limit,limit);
    return [sin(this.heading),cos(this.heading)]
  }
  step(dt,size,rate=1,reduced=false,customize=null){
    dt=clamp(dt,0,.1);this.clock+=dt;
    let p=this.next(dt,size,rate,reduced);
    if(customize)p=customize(p);
    this.tail.guide(p,dt,reduced,this);
    p.rig=this.mixer.sample(p,dt,reduced);
    this.feet.pose(p,this,size);
    this.feet.brace(p,this,size,dt);
    const plant=p.strike?.plant||(p.watch&&this.plant);
    if(!p.adjusting&&plant&&plant.size===size){
      // Inertial pose mixing may move the hocks, never the planted pads.
      for(const name of ['rearL','rearR']){
        const leg=p.rig[name],foot=plant.pads[name];
        if(foot){leg[6]=foot[0];leg[7]=foot[1]}
        else if(p.strike?.contact)plant.pads[name]=leg.slice(6,8);
      }
    }
    this.tail.sample(p,this,dt,size,reduced);
    return p
  }
  next(dt,size,rate,reduced){
    if(this.lastTarget&&this.clock-this.lastTarget.when>.30)this.lastTarget=null;
    if(this.held&&Math.hypot(this.px-this.held.x,this.py-this.held.y)>max(2.5,size*.045))
      this.held.active=true;
    if(this.held?.active&&this.hit?.held===this.held&&!this.pending.length&&
       (this.hit.touched||Math.hypot(this.px-this.held.x,this.py-this.held.y)>size*.125)){
      // This was a drag, not a discrete tap. Begin reaching for the live
      // point now, without finishing a second strike at a stale location.
      this.hit=null
    }
    // Contact still belongs to the original click. Once it has been shown
    // and the button is up, a departing pointer can interrupt recovery.
    const h=this.hit;
    // At 120 Hz keep at least two samples of contact before handing off.
    const ready=h?.touched&&(h.contacts>=2||dt>=1/80);
    if(ready&&this.pending[0]?.cadence>0){
      this.heading=Math.atan2(h.plan.plant.u,h.plan.plant.v);
      this.phase=0;
      this.startHit(this.pending.shift());
    }
    if(h===this.hit&&ready&&!this.held&&!this.pending.length&&
       Math.hypot(this.px-h.x,this.py-h.y)>max(5,size*.16)){
      // A short switch between neighbouring rows can stay entirely
      // within paw reach. Look at the next target as soon as the paw lifts.
      this.hit=null;this.phase=0;this.heading=Math.atan2(h.plan.plant.u,h.plan.plant.v);
    }
    if(this.hit)return this.swat(dt,size,reduced);
    if(this.held?.active)return this.drag(dt,size,reduced);
    if(this.following)this.follow(this.px,this.py,size,this.bounds,false);
    let dx=this.tx-this.x,dy=this.ty-this.y,d=Math.hypot(dx,dy);
    const precise=this.feet.position(this,dt,size,rate,dx,dy,d,reduced);
    // Increase response only beyond the normal reach. Decay over the
    // approach so braking stays damped even when the pointer stops dead.
    const span=clamp(size,46,86);
    const rush=ease((d/span-.34)/1.14);
    const urgency=this.urgency=precise||reduced?0:max(rush,(this.urgency||0)*Math.exp(-dt*9));
    // Brake over the planted hindquarters for a reversal. Turning the
    // bearing after translating the body makes a gallop run backwards.
    const alignment=this.heading==null?1:(dx*sin(this.heading)+dy*cos(this.heading))/max(d,.01);
    const fromStrike=this.id==='left'||this.id==='right'||this.id==='both';
    const canTurn=!precise&&!reduced&&!this.action&&d>size*.075&&
      (this.id==='walk'||this.id==='run'||this.id==='sit'||fromStrike||this.pivot);
    // During a fast reversal the heading can finish turning a frame
    // before the visible back. Wait until the chest has crossed the hips.
    const body=this.mixer.last;
    const reversing=(this.pivot||fromStrike)&&body&&abs(dx)>d*.55&&(body.head[0]-body.hip[0])*Math.sign(dx)<-1;
    this.pivot=canTurn&&(reversing||alignment<(this.pivot?.81:.05));
    if(this.pivot){
      this.vx=this.vy=this.speed=0;
      this.dir=this.turn(dx,dy,dt,true,urgency);this.quiet=0;this.id='walk';
      this.phase=(this.phase+dt*2.3)%1;
      return {id:'walk',t:this.phase,dir:this.dir,pivot:true};
    }
    if(!precise){
      // Exact critically damped response. Carry translational velocity across
      // turns instead of switching from full speed to a dead stop in one tick.
      const omega=(23+36*urgency)*rate,decay=Math.exp(-omega*dt);
      let ux=this.vx-omega*dx,uy=this.vy-omega*dy;
      let mx=dx+(-dx+ux*dt)*decay,my=dy+(-dy+uy*dt)*decay;
      this.vx=(this.vx-omega*ux*dt)*decay;this.vy=(this.vy-omega*uy*dt)*decay;
      const limit=max(1160,size*13,5600*urgency,d*(4.6+11.4*urgency))*rate;
      const cap=min(1,limit/max(.001,Math.hypot(this.vx,this.vy)));
      this.vx*=cap;this.vy*=cap;
      let advance=min(1,limit*dt/max(.00001,Math.hypot(mx,my)));
      // A reversal inside the turning threshold should plant the feet.
      // Otherwise the last few points can play a stride in reverse.
      if(!reduced&&d<=size*.075&&alignment<0&&this.speed>size*.92&&
         (this.id==='run'||this.id==='walk'||this.id==='sit')){
        mx=my=this.vx=this.vy=this.speed=0;
      }
      if(reduced||(d<.08&&Math.hypot(this.vx,this.vy)<3)){
        this.vx=this.vy=0;mx=dx;my=dy;advance=1;
      }
      this.x+=mx*advance;this.y+=my*advance;
      this.speed=mix(this.speed,Math.hypot(this.vx,this.vy),1-Math.exp(-25*dt));
    }
    this.look=mix(this.look,clamp((this.px-this.x)/size*1.6,-1,1),1-Math.exp(-12*dt));
    this.up=mix(this.up,clamp((this.py-this.y)/size*1.6,-1,1),1-Math.exp(-12*dt));
    const inStride=this.id==='walk'||this.id==='run';
    let walk=!precise&&!reduced&&this.speed>max(20,size*.39)*(inStride?.50:1)&&d>(inStride?.29:size*.025);
    if(this.following&&Math.hypot(this.px-this.x,this.py-this.y)<size*.275&&this.speed<size*1.4)walk=false;
    let run=this.speed>size*2.22*(this.id==='run'?.9:1);
    if(walk){
      this.dir=this.turn(this.vx,this.vy,dt,false,urgency);
      this.quiet=0;
    }else {
      this.quiet+=dt;
      if(this.following){
        const x=this.px-this.x,y=this.py-this.y;
        if(Math.hypot(x,y)>size*.04)this.dir=this.turn(x,y,dt);
      }else if(this.quiet>.15)this.heading=null;
    }
    if(this.action){
      this.elapsed+=dt*(this.action==='wake'?(this.wakingFast?4.2:2.6):1);
      if(this.elapsed>=clipMap[this.action].duration){
        if(this.action==='nap'||this.action==='sleep')this.quiet=18;
        this.action='';
      }
    }
    let id=this.action||(walk?(run?'run':'walk'):this.quiet>12.25?'sleep':this.quiet>11?'nap':'sit');
    if(id!==this.id&&!(['walk','run'].includes(id)&&['walk','run'].includes(this.id)))this.phase=0;
    this.id=id;
    // Tie stance velocity to actual travel. Use a faster gait when
    // the short walking stroke cannot cover the distance comfortably.
    const stride=run?runningStride:walkingStride;
    const cadence=clamp(this.speed*108/(size*stride),run?1.18:.65,run?3.48:3.23);
    const cycles=walk&&!this.action?cadence:1/clipMap[id].duration;
    this.phase=(this.phase+dt*cycles)%1;
    let t=this.action?this.elapsed/clipMap[id].duration:id==='nap'?(this.quiet-11)/1.25:this.phase;
    if(reduced){if(id==='dizzy')id='sit'; t=.40}
    const watch=this.following&&id==='sit'&&this.quiet<3.75;
    const orient=this.following&&id==='sit'&&!this.action||walk&&!this.action;
    return {id,t,watch,precise,dir:orient?this.dir:0,look:this.look,up:this.up,
      sequence:this.action?this.actionSequence:''};
  }
}
// Native host calls advance before placing its small, click-through panel.
let desktop, desktopFrame;
function resetPet(x,y){ desktop=new Follower(x,y) }
function advance(dt,x,y,bounds,click,cx,cy,size,rate,reduced,coat,held=false,measure=false,ticket=0){
  desktop.follow(x,y,size,bounds,!reduced);
  if(click)desktop.press(cx,cy,click,ticket);
  else if(held&&!desktop.held)desktop.held={x,y,active:false};
  if(!held){
    if(click)desktop.drop();else desktop.release(x,y,size);
  }
  const before=measure&&desktopFrame;
  desktopFrame=desktop.step(dt,size,rate,reduced);
  desktopFrame.coat=coat;
  const result=[desktop.x,desktop.y,desktopFrame.id,desktop.speed,
    !!desktop.mixer.change||!!desktop.feet.move||!!desktop.hit||!!desktop.action||!['sit','sleep'].includes(desktopFrame.id)];
  if(measure){
    const p=desktopFrame;
    const still=!!(p.strike&&before?.strike&&before.serial===p.serial)&&
      ['head','hip','shoulder','frontL','frontR','trunk','face'].every(k=>
        p.rig[k].every((v,i)=>abs(v-before.rig[k][i])*size/108<.06));
    result.push(p.strike?p.t:-1,!!p.strike?.contact,desktop.pending.length,still,p.ticket||0);
  }
  return result;
}
function paintPet(x,y,unit){
  cat(cg,{...desktopFrame,x,y,unit});
}
