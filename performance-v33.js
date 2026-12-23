/* Local-only performance guardrails. No analytics endpoint, identifier, or external scripts. */
(()=>{
 'use strict';
 const version='V'+(new URL(document.currentScript.src,location.href).searchParams.get('v')||'33'),root=document.documentElement,$=id=>document.getElementById(id);
 const diag=$('perfDiagnostics'),show=$('show'),info=$('info'),report=$('perfReport'),choice=$('perfMode'),status=$('perfStatus');
 const mobile=matchMedia('(max-width:650px),(pointer:coarse)'),reduce=matchMedia('(prefers-reduced-motion:reduce)');
 let mode='auto',autoDowngraded=false,poorWindows=0,measuring=false,frameId=0,frameTimer=0,frameFPS=null,frameWorst=null;
 try{const saved=localStorage.getItem('stars.performance.mode');if(['auto','lite','normal'].includes(saved))mode=saved}catch{}
 if(new URLSearchParams(location.search).get('lite')==='1')mode='lite';
 const events=[],metrics={lcp:null,cls:0,longTasks:0,longTaskMax:0};
 function event(type,data={}){
  // Restrict values to fixed diagnostic fields. No image URLs, IDs, prompts, accounts or collection.
  const clean={};
  for(const [k,v] of Object.entries(data))if(typeof v==='number'||typeof v==='boolean'||['tier','area','mode'].includes(k))clean[k]=v;
  events.push({at:Math.round(performance.now()),type,...clean});if(events.length>24)events.shift();
 }
 function shouldLite(){
  if(mode==='lite')return true;
  if(mode==='normal')return false;
  return autoDowngraded||mobile.matches||reduce.matches||navigator.connection?.saveData||((navigator.deviceMemory||8)<=2)||((navigator.hardwareConcurrency||8)<=2);
 }
 function applyMode(){
  root.classList.toggle('perf-lite',Boolean(shouldLite()));
  choice.value=mode;
 }
 function updateModal(){
  const open=[...document.querySelectorAll('dialog[open]')].length>0;
  root.classList.toggle('perf-modal',open);
  root.classList.toggle('perf-layer-blocked',info.open||diag.open);
  if(document.hidden||!show.open||info.open||diag.open)stopSample();
  else scheduleSample();
 }
 function stopSample(){clearTimeout(frameTimer);frameTimer=0;cancelAnimationFrame(frameId);frameId=0;measuring=false}
 function scheduleSample(){
  if(measuring||frameTimer||document.hidden||!show.open||info.open||diag.open)return;
  frameTimer=setTimeout(sample,650);
 }
 function sample(){
  frameTimer=0;if(document.hidden||!show.open||info.open||diag.open)return;
  let last=performance.now(),start=last,n=0,worst=0;measuring=true;
  const tick=t=>{
   if(document.hidden||!show.open||info.open||diag.open){stopSample();return}
   n++;worst=Math.max(worst,t-last);last=t;
   if(t-start<1450){frameId=requestAnimationFrame(tick);return}
   frameFPS=Math.round(n*1000/(t-start));frameWorst=Math.round(worst);measuring=false;frameId=0;
   if(mode==='auto'&&!shouldLite()){
    poorWindows=frameFPS<30?poorWindows+1:0;
    if(poorWindows>=2){autoDowngraded=true;applyMode();event('adaptive-lite',{fps:frameFPS})}
   }
   frameTimer=setTimeout(sample,3500);
  };
  frameId=requestAnimationFrame(tick);
 }
 const observer=new MutationObserver(updateModal);
 for(const d of document.querySelectorAll('dialog'))observer.observe(d,{attributes:true,attributeFilter:['open']});
 document.addEventListener('visibilitychange',()=>{root.classList.toggle('perf-hidden',document.hidden);updateModal()});
 mobile.addEventListener?.('change',applyMode);reduce.addEventListener?.('change',applyMode);
 navigator.connection?.addEventListener?.('change',applyMode);
 if(typeof PerformanceObserver!=='undefined'){
  for(const type of ['largest-contentful-paint','layout-shift','longtask']){
   try{new PerformanceObserver(list=>{for(const e of list.getEntries()){
    if(type==='largest-contentful-paint')metrics.lcp=Math.round(e.startTime);
    else if(type==='layout-shift'&&!e.hadRecentInput)metrics.cls+=e.value;
    else if(type==='longtask'){metrics.longTasks++;metrics.longTaskMax=Math.max(metrics.longTaskMax,Math.round(e.duration))}
   }}).observe({type,buffered:true})}catch{}
  }
 }
 window.addEventListener('error',e=>{
  if(e.target?.tagName==='IMG')event('resource-image-error');
  else if(e.target?.tagName==='SCRIPT'||e.target?.tagName==='LINK')event('resource-code-error');
  else if(e instanceof ErrorEvent)event('runtime-error');
 },true);
 window.addEventListener('unhandledrejection',()=>event('unhandled-rejection'));
 function refresh(){
  const c=navigator.connection,t=performance.getEntriesByType('navigation')[0],active=show.open?'draw':info.open?'detail':'home';
  const pack=$('packLoadStatus')?.textContent||'未处于加载阶段';
  report.value=[
   'StarsAI '+version+' 本地诊断','页面：'+location.origin+location.pathname,
   '浏览器：'+navigator.userAgent.slice(0,220),
   '视口：'+innerWidth+'×'+innerHeight+' · DPR '+devicePixelRatio,
   '模式：'+mode+' / '+(root.classList.contains('perf-lite')?'轻量':'标准')+' · 移动平面 '+(mobile.matches?'是':'否'),
   '网络：'+(c?.effectiveType||'浏览器未提供')+' · 在线 '+navigator.onLine+' · 节省流量 '+Boolean(c?.saveData),
   '阶段：'+active+' · '+pack,
   'LCP：'+(metrics.lcp??'未测得')+' ms · CLS：'+metrics.cls.toFixed(3),
   '长任务：'+metrics.longTasks+' / 最长 '+metrics.longTaskMax+' ms',
   '最近采样：'+(frameFPS??'未采样')+' FPS · 最慢帧 '+(frameWorst??'未采样')+' ms',
   'DOM就绪：'+(t?Math.round(t.domContentLoadedEventEnd):'未测得')+' ms',
   '卡图事件（本次页面）：',...events.map(e=>JSON.stringify(e))
  ].join('\n');
 }
 function open(){
  refresh();status.textContent='';if(!diag.open)diag.showModal();updateModal();
 }
 window.StarsPerf={event,open};
 $('openDiagnostics').textContent=version+' · 性能与故障诊断';$('openDiagnostics').onclick=open;$('perfStage').onclick=open;$('perfClose').onclick=()=>diag.close();
 diag.addEventListener('close',updateModal);
 choice.onchange=()=>{
  mode=choice.value;autoDowngraded=false;poorWindows=0;
  try{localStorage.setItem('stars.performance.mode',mode)}catch{}
  applyMode();event('mode-change',{mode});refresh();
 };
 $('perfCopy').onclick=async()=>{
  refresh();
  try{await navigator.clipboard.writeText(report.value);status.textContent='已复制，可以粘贴到反馈消息。'}
  catch{report.focus();report.select();status.textContent='已选中诊断信息，请手动复制。'}
 };
 applyMode();updateModal();
})();
