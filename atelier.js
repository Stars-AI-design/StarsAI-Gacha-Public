/* A dependency-free, bounded canvas field inspired by React Bits Dot Field,
   Dot Grid and Click Spark. No external scripts, camera or motion permissions. */
(() => {
 'use strict';
 const motion=matchMedia('(prefers-reduced-motion: reduce)'), mobile=matchMedia('(max-width:650px),(pointer:coarse)');
 const show=document.getElementById('show');
 const scene=document.getElementById('scene');
 class LensField {
  constructor(canvas,host,active,home=false){
   this.cv=canvas;this.host=host;this.active=active;this.home=home;
   this.ctx=canvas.getContext('2d');if(!this.ctx)return;
   this.p={x:0,y:0,tx:0,ty:0,amount:0,target:0};this.pulses=[];
   this.resize=()=>{if(!this.home&&mobile.matches){canvas.width=1;canvas.height=1;this.w=this.h=0;return}this.w=canvas.clientWidth;this.h=canvas.clientHeight;
    if(!this.w||!this.h)return;
    const d=Math.min(devicePixelRatio||1,1.5);
    canvas.width=Math.round(this.w*d);canvas.height=Math.round(this.h*d);this.ctx.setTransform(d,0,0,d,0,0);
    this.step=this.w<650?23:31;
    this.render(performance.now(),true);
   };
   new ResizeObserver(this.resize).observe(canvas);
   host.addEventListener('pointermove',e=>{
    if(motion.matches||(!e.isPrimary&&e.pointerType!=='mouse'))return;
    const r=canvas.getBoundingClientRect();this.p.tx=e.clientX-r.left;this.p.ty=e.clientY-r.top;
    if(!this.p.target){this.p.x=this.p.tx;this.p.y=this.p.ty}this.p.target=1;
   },{passive:true});
   const release=()=>{this.p.target=0};
   host.addEventListener('pointerleave',release);host.addEventListener('pointercancel',release);
   host.addEventListener('pointerup',e=>{if(e.pointerType!=='mouse')release()});
   host.addEventListener('pointerdown',e=>{if(e.isPrimary&&e.button===0)this.burst(e.clientX,e.clientY,false)}, {passive:true});
   this.last=0;this.running=false;this.tick=t=>{
    if(!this.active()||document.hidden||motion.matches){this.running=false;this.render(t,true);return}
    if(t-this.last>=33){this.last=t;this.render(t,false)}
    requestAnimationFrame(this.tick);
   };
   this.wake=()=>{this.resize();if(!this.running&&this.active()&&!motion.matches&&!document.hidden){this.running=true;requestAnimationFrame(this.tick)}};
   this.wake();
   document.addEventListener('visibilitychange',this.wake);motion.addEventListener('change',this.wake);mobile.addEventListener('change',this.wake);
  }
  burst(x,y,big){
   if(motion.matches||!this.ctx||(!this.home&&mobile.matches))return;
   const r=this.cv.getBoundingClientRect();
   this.pulses.push({x:x-r.left,y:y-r.top,t:performance.now(),big});
   if(this.pulses.length>6)this.pulses.shift();
  }
  render(now,still){
   const {ctx:g,w,h,p,step}=this;if(!g||!w||!h||!step)return;
   g.clearRect(0,0,w,h);
   p.x+=(p.tx-p.x)*.22;p.y+=(p.ty-p.y)*.22;p.amount+=(p.target-p.amount)*.16;
   const a=still?0:p.amount,t=still?0:now*.001,span=Math.min(w,h)*.37;
   this.pulses=this.pulses.filter(b=>now-b.t<850);
   for(let y=step*.55;y<h;y+=step)for(let x=step*.5;x<w;x+=step){
    const dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy),f=Math.exp(-d*d/(span*span*.42))*a;
    const wave=(Math.sin(x*.014+y*.015+t*.55)+1)/2;
    let xx=x+dx*f*.27,yy=y+dy*f*.27,ring=0;
    if(!still)for(const b of this.pulses){
     const r=(now-b.t)*.55,dist=Math.hypot(x-b.x,y-b.y);
     ring=Math.max(ring,Math.exp(-Math.pow((dist-r)/22,2))*(1-(now-b.t)/850)*.9);
    }
    const fade=this.home?(.12+.28*x/w):(.28+.29*Math.abs(y/h-.5)*2);
    g.globalAlpha=Math.min(.8,fade*(.36+wave*.37)+f*.35+ring);
    g.fillStyle=ring>.18?'#ffe4ac':f>.19?'#dfcdfb':wave>.5?'#a5bbde':'#d2b49a';
    g.beginPath();g.arc(xx,yy,.65+wave*.45+f*1.25+ring*1.3,0,Math.PI*2);g.fill();
   }
   if(!still)for(const b of this.pulses){
    const k=(now-b.t)/850,opacity=Math.max(0,1-k),count=b.big?18:8;
    g.lineWidth=b.big?1.5:1;g.strokeStyle='#ffdfae';g.globalAlpha=opacity*.73;
    for(let j=0;j<count;j++){const angle=j*Math.PI*2/count+.22,rr=(b.big?150:72)*k+10;
     const x=b.x+Math.cos(angle)*rr,y=b.y+Math.sin(angle)*rr,len=(b.big?12:6)*opacity;
     g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(angle)*len,y+Math.sin(angle)*len);g.stroke();}
   }
   g.globalAlpha=1;
  }
 }
 const gate=document.getElementById('nightGate');
 const home=new LensField(gate.querySelector('canvas'),gate,()=>!document.documentElement.classList.contains('perf-modal')&&!document.documentElement.classList.contains('perf-lite')&&gate.getBoundingClientRect().bottom>0,true);
 const stage=new LensField(show.querySelector('.stage-field'),show,()=>show.open&&!mobile.matches&&!document.getElementById('info').open&&!document.getElementById('perfDiagnostics').open&&!document.documentElement.classList.contains('perf-lite'));
 const onRoomChange=()=>{home.wake?.();stage.wake?.()};
 new MutationObserver(onRoomChange).observe(show,{attributes:true,attributeFilter:['open']});
 new MutationObserver(onRoomChange).observe(document.getElementById('info'),{attributes:true,attributeFilter:['open']});
 new MutationObserver(onRoomChange).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
 addEventListener('scroll',()=>{if(!home.running&&home.active())home.wake?.()},{passive:true});
 function burst(e){const el=e.detail.tile;if(!el)return;const r=el.getBoundingClientRect();stage.burst(r.left+r.width/2,r.top+r.height/2,!!e.detail.rare||e.type==='pack-rip')}
 scene.addEventListener('card-reveal',burst);scene.addEventListener('pack-rip',burst);
})();
