// Render at 50 fps, integrating 10 ms per frame for half-speed playback.
// Settle once. Both presses use exactly the same screen point.
function rearReplay(){
  const angle=36*degree,x=310+105*sin(angle),y=190-105*cos(angle);
  const follower=new Follower(310,190);
  function step(){
    follower.follow(x,y,108,[0,0,1000,1000],false);
    return follower.step(.01,108);
  }
  for(let i=0;i<100;i++)step();
  const ox=follower.x,oy=follower.y,unit=2.65;
  const cx=238,cy=164,px=cx+(x-ox)*unit,py=cy+(y-oy)*unit;
  return frame=>{
    if(frame===23||frame===107)follower.tap(x,y,frame===23?1:2);
    const p=step();
    cat(cg,{...p,x:cx+(follower.x-ox)*unit,y:cy+(follower.y-oy)*unit,unit});
    const {e}=pen(cg);
    e(paper,px,py,10);e(ink,px,py,8.8);e('#FFBD20',px,py,7);
  }
}
const rearFrame=rearReplay();
function showRear(frame){rearFrame(frame)}
