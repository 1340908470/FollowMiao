'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const page=fs.readFileSync('Source/page.js','utf8');
const code=page.slice(page.indexOf('let previous=0,previewMode'),page.indexOf('window.onresize=layout;'));
for(const host of [true,false]){
  let now=0,next=0,drawn=0,callbacks=new Map();
  const context={host,window:{},performance:{now:()=>now},now:0,onSheet:false,
    requestAnimationFrame(cb){callbacks.set(++next,cb);return next},
    cancelAnimationFrame(id){callbacks.delete(id)},
    clamp:(t,a,b)=>Math.max(a,Math.min(t,b)),stage(dt){assert(dt>=0&&dt<=.055);drawn++}};
  vm.runInNewContext(code+'\narmPreview()',context);
  function run(mode) {
    context.window.receivePreview(mode);context.window.receivePreview(mode);
    const before=drawn;
    for(let i=0;i<120;i++){
      now+=1000/120;
      assert(callbacks.size<=1);
      const batch=[...callbacks.values()];callbacks.clear();
      for(const f of batch)f(now);
    }
    return drawn-before;
  }
  assert.equal(run(2),120);
  assert.equal(run(1),host?24:120);
  assert.equal(run(0),host?0:120);
  assert.equal(run(2),120);
}
console.log("Preview active, background, occluded and reopened; web unchanged");
