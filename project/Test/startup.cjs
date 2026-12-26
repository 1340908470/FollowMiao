'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const page=fs.readFileSync('Source/page.js','utf8');
const markup=fs.readFileSync('Source/page.html','utf8');
const win=fs.readFileSync('Windows/host.js','utf8');
assert.match(markup,/id="startup"[^>]*aria-checked="false"[^>]*hidden disabled/);
for(const platform of ['windows','mac','web']){
  const nodes={},messages=[];
  const $=key=>nodes[key]??={hidden:true,disabled:true,style:{},append(){},
    setAttribute(k,v){this[k]=v},getAttribute(k){return this[k]}};
  const window={};
  let reply;
  if(platform==='mac')window.webkit={messageHandlers:{pet:{postMessage:m=>messages.push(m)}}};
  if(platform==='windows')window.chrome={webview:{
    postMessage:m=>messages.push(m),
    addEventListener:(event,fn)=>{if(event==='message')reply=fn}
  }};
  const context={window,document:{querySelector:$,createElement:()=>({style:{}})}};
  const cut=(a,b)=>page.slice(page.indexOf(a),page.indexOf(b));
  vm.runInNewContext((platform==='windows'?win:'')+'\n'+cut('const $=','const icons=')+
    cut('function mark(','function button(')+cut('const startup=','window.receivePrefs='),context);
  const button=$('#startup');
  const sync=state=>reply?reply({data:{startup:state}}):window.receiveStartup(state);
  assert.equal(messages.length,0);
  sync('off');
  if(platform==='web'){
    button.onclick();
    assert(button.hidden && messages.length===0);
    continue;
  }
  function click(value){
    assert(!button.disabled && !button.hidden);
    button.onclick();button.onclick();
    assert.equal(messages.length,1);
    const msg=messages.pop();
    if(platform==='windows')assert.equal(msg,'startup '+Number(value));
    else assert(msg.type==='startup' && msg.data===value);
  }
  assert.equal(button['aria-checked'],'false');
  click(true);
  assert.equal(button['aria-checked'],'false'); // wait for native confirmation
  sync('on');assert.equal(button['aria-checked'],'true');click(false);
  sync('off');assert.equal(button['aria-checked'],'false');
  sync('approval');assert.equal(button['aria-checked'],'false');click(true);
  sync('moved');assert.equal(button['aria-checked'],'true');click(false);
  for(const state of ['conflict','unavailable','unknown']){
    sync(state);button.onclick();assert(button.disabled && messages.length===0);
  }
}
console.log('Startup controls require user action and follow the host, offline page stays hidden');
