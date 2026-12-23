/* Let browser skip off-screen animation for large imported galleries. */
(()=>{
 const archive=document.getElementById('cards');
 const io='IntersectionObserver' in window?new IntersectionObserver(entries=>{for(const e of entries)e.target.classList.toggle('in-viewport',e.isIntersecting)},{rootMargin:'80px'}):null;
 let prior=[];
 function observe(){for(const c of prior)io?.unobserve(c);prior=[...archive.querySelectorAll('.collection-card')];prior.forEach((c,i)=>{c.style.setProperty('--idle-index',String(i%17));if(io)io.observe(c);else c.classList.add('in-viewport')})}
 new MutationObserver(observe).observe(archive,{childList:true});observe();
 const scene=document.getElementById('scene');
 new MutationObserver(()=>scene.querySelectorAll('.draw-pip').forEach((e,i)=>e.style.setProperty('--pip-delay',i))).observe(scene,{childList:true,subtree:true});
})();
