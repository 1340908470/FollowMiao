// The desktop runtime only exposes a drawing callback. No DOM, file or network APIs.
const colors = new Map();
function argb(s) {
  let packed = colors.get(s);
  if (packed === undefined) {
    packed = parseInt((s.length === 9 ? s.slice(7) : 'ff') + s.slice(1,7), 16);
    colors.set(s, packed);
  }
  return packed;
}
const cg = {
  nativeContour: typeof rasterMask==='function' ? {raster:rasterMask,outline:traceMask} : null,
  beginPath(){drawOp(0)}, moveTo(x,y){drawOp(1,x,y)}, lineTo(x,y){drawOp(2,x,y)},
  quadraticCurveTo(...a){drawOp(3,...a)}, bezierCurveTo(...a){drawOp(4,...a)},
  closePath(){drawOp(5)}, ellipse(x,y,w,h,angle){drawOp(6,x,y,w,h,angle)},
  fill(){drawOp(7,argb(this.fillStyle))}, stroke(){drawOp(8,argb(this.strokeStyle),this.lineWidth)},
  save(){drawOp(9)}, restore(){drawOp(10)}, translate(x,y){drawOp(11,x,y)},
  scale(x,y){drawOp(12,x,y)}, rotate(angle){drawOp(13,angle)}, clip(){drawOp(14)}
};
function renderFrame(dt,x,y,l,t,r,b,button,cx,cy,size,rate,reduced,coat,held,restart,half) {
  if (restart) resetPet(x+(x>(l+r)/2?-1:1)*size*.33, y+(y>(t+b)/2?-1:1)*size*.29);
  const state=advance(dt,x,y,[l,t,r,b],button,cx,cy,size,rate,!!reduced,coat,!!held);
  const left=Math.round(state[0]-half), top=Math.round(state[1]-half);
  paintPet(state[0]-left,state[1]-top,size/108);
  return [left,top,state[2],state[4],!!desktopFrame.strike?.contact];
}
