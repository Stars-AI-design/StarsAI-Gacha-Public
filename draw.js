/* Draw N/SR/SSR first, then independently replace each final N slot with a mixed card (configurable rate). */
(function(root){
 const WEIGHTS={normal:86,rare:10,legendary:4},TIERS=['normal','rare','legendary','mixed'],MIXED_RATE=.025;
 const category=c=>c.obfuscated?'mixed':WEIGHTS[c.tier]?c.tier:'normal';
 function random(){const a=new Uint32Array(1);if(globalThis.crypto?.getRandomValues){crypto.getRandomValues(a);return a[0]/4294967296}return Math.random()}
 function tierFor(width,height){const area=width*height;return area>=5000000?'legendary':area>=2200000?'rare':'normal'}
 function rates(remaining){
  const sum=TIERS.slice(0,3).reduce((s,t,i)=>s+(remaining[i]>0?WEIGHTS[t]:0),0);
  return TIERS.slice(0,3).map((t,i)=>remaining[i]>0&&sum?WEIGHTS[t]/sum:0);
 }
 function mixedChance(plain,mixed){return mixed>0?(plain>0?MIXED_RATE:1):0}
 function groupsFor(cards){return TIERS.map(t=>cards.filter(c=>category(c)===t))}
 function draw(cards,n=8,rng=random){
  const groups=groupsFor(cards),base=[groups[0].length+groups[3].length,groups[1].length,groups[2].length],picked=[0,0,0],slots=[];
  for(let i=0;i<Math.min(n,cards.length);i++){
   const p=rates(base.map((v,t)=>v-picked[t]));let x=rng(),pick=p.findLastIndex(v=>v>0);
   for(let t=0;t<p.length;t++){x-=p[t];if(x<0){pick=t;break}}
   picked[pick]++;slots.push(pick);
  }
  // SR floor before any mixed-card check, so MIXED_RATE applies only to final N slots.
  if(slots.length&&!picked[1]&&!picked[2]&&base[1]>0)slots[slots.length-1]=1;
  return slots.map(t=>{
   if(t===0&&mixedChance(groups[0].length,groups[3].length)>0&&rng()<mixedChance(groups[0].length,groups[3].length))t=3;
   const g=groups[t],j=Math.min(g.length-1,Math.floor(rng()*g.length));return g.splice(j,1)[0];
  });
 }
 function counts(cards){return Object.fromEntries(TIERS.map(t=>[t,cards.filter(c=>category(c)===t).length]))}
 function odds(cards,n=8){
  const inventory=counts(cards),size=Math.min(n,cards.length),base=[inventory.normal+inventory.mixed,inventory.rare,inventory.legendary];
  let states=new Map([['0,0,0',1]]);
  for(let i=0;i<size;i++){
   const next=new Map();
   for(const [key,p] of states){
    const got=key.split(',').map(Number),prob=rates(base.map((v,t)=>v-got[t]));
    prob.forEach((v,t)=>{if(v){const g=got.slice();g[t]++;const k=g.join(',');next.set(k,(next.get(k)||0)+p*v)}});
   }
   states=next;
  }
  // For each final N count, compute conditional mix probabilities, including exhaustion.
  const expected=[0,0,0,0],atLeast=[0,0,0,0];let srPlus=0,mass=0;
  for(const [key,p] of states){
   const got=key.split(',').map(Number);
   if(size&&got[1]===0&&got[2]===0&&base[1]>0){got[0]--;got[1]++}
   let mix=new Map([[0,1]]);
   for(let i=0;i<got[0];i++){
    const next=new Map();
    for(const [m,w] of mix){
     const q=mixedChance(inventory.normal-(i-m),inventory.mixed-m);
     if(q<1)next.set(m,(next.get(m)||0)+w*(1-q));
     if(q>0)next.set(m+1,(next.get(m+1)||0)+w*q);
    }
    mix=next;
   }
   for(const [m,w] of mix){
    const a=[got[0]-m,got[1],got[2],m],v=p*w;mass+=v;
    a.forEach((k,t)=>{expected[t]+=v*k;if(k>0)atLeast[t]+=v});
    if(a[1]+a[2]>0)srPlus+=v;
   }
  }
  const initial=rates(base),q=mixedChance(inventory.normal,inventory.mixed),initial4=[initial[0]*(1-q),initial[1],initial[2],initial[0]*q];
  const object=values=>Object.fromEntries(TIERS.map((t,i)=>[t,values[i]]));
  return {size,inventory,initial:object(initial4),expected:object(expected),perCard:object(expected.map(v=>size?v/size:0)),atLeast:object(atLeast),srPlus,mass};
 }
 const api={WEIGHTS,TIERS,MIXED_RATE,category,tierFor,draw,counts,odds};if(typeof module!=='undefined')module.exports=api;else root.StarsDraw=api;
})(typeof window!=='undefined'?window:globalThis);
