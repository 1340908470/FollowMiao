// Synthetic pointer input fed through the same desktop controller.
// 50 frames/sec. Three linked gestures: alternating overhead taps, diagonal drag, tiptoe.
resetPet(315,234);
const clicks=[58,76,94,112,202];
function replay(frame,warmup=false){
  const time=frame/50,down=clicks.includes(frame)?1+clicks.indexOf(frame)%2:0,held=frame>=202&&frame<298;
  const path=[[0,315,195],[.22,315,195],[.90,315,83],[2.64,315,83],
    [3.56,97,247],[4.14,97,247],[5.72,499,73],[6.22,499,73],
    [6.59,533,102],[6.94,533,102],[9.23,608,116],[9.61,608,116],[10.83,315,195],[11.36,315,195]];
  let j=1;
  while(j<path.length-1&&time>path[j][0])j++;
  const [t0,x0,y0]=path[j-1],[t1,x1,y1]=path[j];
  let k=ease((time-t0)/(t1-t0)),x=mix(x0,x1,k),y=mix(y0,y1,k);
  const [cx,cy]=advance(.02,x,y,[0,0,700,344],down,x,y,98,1,false,0,held);
  if(warmup)return;
  paintPet(cx,cy,98/108);
  const {e}=pen(cg);
  const progress=(frame-clicks.filter(i=>frame>=i).pop())/15.5;
  if(progress>=0&&progress<=1)e(null,x,y,7+progress*11,7+progress*11,'#EDAF21',1.7*(1-progress));
  if(held)e(null,x,y,8.9,8.9,honey,1.3);
  e(paper,x,y,6.7);e(ink,x,y,5.45);e('#FFBE16',x,y,4.18)
}

// Prime one pass so the final pose flows into the opening frame.
for(let f=0;f<568;f++)replay(f,true);
