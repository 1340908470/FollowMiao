'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('../site/lift.html','utf8');
const src=html.split('<script>')[1].split('</script>')[0];
const setup=src.slice(0,src.indexOf('const cv=document.querySelector'))+
  src.slice(src.indexOf('const previous='),src.indexOf('if(!previous)document'))+
  '\nconst frameCount=190;\n'+src.slice(src.indexOf('function generate(button,scene'),src.indexOf('function sample(){'));
vm.runInNewContext(setup+'\n('+check+')()', {assert,console});
function check(){
  let eyes=0,count=0,frames=0;
  const finite=(...args)=>{if(args.some(n=>typeof n==='number'&&!Number.isFinite(n)))throw Error('non-finite drawing input')};
  const ctx=new Proxy({stroke(){if(this.strokeStyle?.startsWith('#FFC72C'))eyes++}}, {get:(obj,k)=>obj[k]??finite});
  for(const scene of ['vertical','side','high','near','low','chase','turn','drag','dip','walk']) for(const button of [1,2]){
    const hits=[],versions=[];
    const pair=['turn','dip','drag'].includes(scene);
    for(const second of [false,true]){
      const {Follower:Controller,cat:draw}=!second?{Follower,cat}:previous;
      const seq=generate(button,scene,Controller);versions.push(seq);
      const i=seq.findIndex(p=>p.strike?.contact);hits.push(i);
      if(scene==='vertical'||scene==='chase')assert(seq.some(p=>p.id==='run'));
      else if(scene==='walk')assert(seq.some(p=>p.id==='walk'));
      else if(scene==='dip'){
        assert.equal(seq[12].degrees,48);assert.equal(seq[93].degrees,75);
        for(const p of seq){
          const r=rigFor(p),s=p.strike,a=r[s.side>0?'frontR':'frontL'],b=r[s.side>0?'frontL':'frontR'];
          if(!second){
            const reach=leg=>Math.hypot(leg[6]-leg[0],leg[7]-leg[1]);
            assert(reach(b)<reach(a));
          }
        }
      }
      else if(pair){
        const moving=seq.filter(p=>p.strike?.grip&&p.strike.age>=.126);
        assert(moving.length>65,'insufficient hold '+moving.length);
        for(const p of moving){
          const hand=p.rig[p.strike.side>0?'frontR':'frontL'];
          assert(Math.hypot(p.x+p.unit*hand[6]-p.px,p.y+p.unit*hand[7]-p.py)<1e-6);
          if(!second&&p.strike.brace===1){
            const other=p.rig[p.strike.side>0?'frontL':'frontR'];
            const err=Math.hypot(p.x+p.unit*other[6]-p.px,p.y+p.unit*other[7]-p.py);
            assert(err<(other[9]+hand[9])*p.unit,'supporting paw detached '+scene+' '+p.strike.age+' '+err)
          }
        }
      } else assert(i>32);
      for(const [j,p] of seq.entries()){
        eyes=0;
        draw(ctx,{...p,button,joints:!second});
        assert(eyes<=2,'eyes '+eyes+' '+scene+' '+j);
        frames++;
        if(p.strike?.contact){
          const leg=p.rig[p.strike.hand];
          const target=pair?seq[15]:p;
          assert(Math.hypot(p.x+p.unit*leg[6]-target.px,p.y+p.unit*leg[7]-target.py)<1e-6,'miss '+scene+' '+j);
          count++;
        }
      }
      if(scene==='side'&&draw===cat){
        const q=seq.find(p=>p.strike&&p.t>=.183);
        const leg=q.rig[q.strike.hand];
        assert(leg[6]*(button===1?-1:1)>24);
      }
    }
    if(button===1)console.log(scene,hits,'first contact vs previous in ms',hits.map(n=>n<0?'-':(n-(pair?15:32)+1)*6.25));
    if(['near','high'].includes(scene)){
      assert.equal(hits[0],hits[1]);
      const anchor=versions[0][0];
      assert(versions[0].every(p=>p.x===anchor.x&&p.y===anchor.y&&!p.adjusting));
    }else assert.equal(hits[0],hits[1]);
    for(let i=0;i<frameCount;i++){
      const n=versions[0][i],old=versions[1][i];
      for(const key of ['px','py'])assert.equal(n[key],old[key],scene+' different motion '+key);
    }
  }
  console.log('frames',frames,'hits',count)
}
