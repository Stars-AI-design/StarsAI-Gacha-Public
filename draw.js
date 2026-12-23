/* Draw uniformly from the remaining images, without replacement within a pack.
   The optional SR floor replaces the final low-tier slot only if necessary. */
(function(root){
 const TIERS=['normal','rare','legendary','mixed'];
 const category=c=>c.obfuscated?'mixed':TIERS.slice(0,3).includes(c.tier)?c.tier:'normal';
 function random(){const a=new Uint32Array(1);if(globalThis.crypto?.getRandomValues){crypto.getRandomValues(a);return a[0]/4294967296}return Math.random()}
 function tierFor(width,height){const area=width*height;return area>=5000000?'legendary':area>=2200000?'rare':'normal'}
 function rates(remaining){const sum=remaining.reduce((a,b)=>a+b,0);return remaining.map(n=>sum?n/sum:0)}
 function draw(cards,n=8,rng=random){
  const stock=cards.slice(),picked=[];
  for(let i=0;i<Math.min(n,cards.length);i++){
   const j=Math.min(stock.length-1,Math.floor(rng()*stock.length));
   picked.push(stock.splice(j,1)[0]);
  }
  if(picked.length&&!picked.some(c=>category(c)==='rare'||category(c)==='legendary')){
   const sr=stock.filter(c=>category(c)==='rare');
   if(sr.length)picked[picked.length-1]=sr[Math.min(sr.length-1,Math.floor(rng()*sr.length))];
  }
  return picked;
 }
 function counts(cards){const q=Object.fromEntries(TIERS.map(t=>[t,0]));for(const c of cards)q[category(c)]++;return q}
 function odds(cards,n=8){
  const inventory=counts(cards),size=Math.min(n,cards.length),base=TIERS.map(t=>inventory[t]);
  let states=new Map([['0,0,0,0',1]]);
  for(let i=0;i<size;i++){
   const next=new Map();
   for(const [key,p] of states){
    const got=key.split(',').map(Number),prob=rates(base.map((v,t)=>v-got[t]));
    prob.forEach((v,t)=>{if(v){const g=got.slice();g[t]++;const k=g.join(',');next.set(k,(next.get(k)||0)+p*v)}});
   }
   states=next;
  }
  const expected=[0,0,0,0],atLeast=[0,0,0,0];let srPlus=0,mass=0;
  function add(a,v){mass+=v;a.forEach((k,t)=>{expected[t]+=v*k;if(k>0)atLeast[t]+=v});if(a[1]+a[2]>0)srPlus+=v}
  for(const [key,p] of states){
   const got=key.split(',').map(Number);
   if(size&&got[1]===0&&got[2]===0&&base[1]>0){
    // Given the counts, the final low-tier slot is uniformly any position.
    for(const j of [0,3])if(got[j]){const g=got.slice();g[j]--;g[1]++;add(g,p*got[j]/size)}
   }else add(got,p);
  }
  const object=values=>Object.fromEntries(TIERS.map((t,i)=>[t,values[i]]));
  return {size,inventory,initial:object(rates(base)),expected:object(expected),perCard:object(expected.map(v=>size?v/size:0)),atLeast:object(atLeast),srPlus,mass};
 }
 const api={TIERS,category,tierFor,draw,counts,odds};if(typeof module!=='undefined')module.exports=api;else root.StarsDraw=api;
})(typeof window!=='undefined'?window:globalThis);
