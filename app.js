(() => {
'use strict';
const pools=window.STARS_POOLS.slice(),sessions=new Map();
const allCards=pools.flatMap(p=>p.cards);
let pool=pools[0],cards=pool.cards;
const rareCard=c=>c.tier==='rare'||c.tier==='legendary';
const rarity=c=>c.obfuscated?'ERR · 故障混淆':c.tier==='legendary'?'SSR · 星耀':c.tier==='rare'?'SR · 稀有':'N · 普通';
const escapeHTML=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const deckSize=()=>Math.min(8,cards.length);
const $=id=>document.getElementById(id), show=$('show'), info=$('info'), scene=$('scene'), live=$('stageLive');
const reduced=matchMedia('(prefers-reduced-motion: reduce)'), pocket=matchMedia('(max-width: 650px)');
const HOLD_FIRST=740, HOLD_REPEAT=680, FLIP_LOCK=480, STAR_TIME=4600, STAR_REVEAL=1150, LEGEND_TIME=6200, LEGEND_REVEAL=1550;
const key='stars.fox-mail.collection.v1', soundKey='stars.fox-mail.sound.v1', favKey='stars.fox-mail.favorite.v2', foilKey='stars.fox-mail.foils.v1';
const byId=id=>allCards.find(c=>c.id===id), keep=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
let glitchTimer=0;
let revealCue=0, fxFrame=0, settleRare=null,autoTimer=0,autoOpen=false;
let sweepPoint=null,mouseSweep=null,drag=null, holdTimer=0, rareTimer=0, blockUntil=0, eatClickUntil=0, viewIndex=0;
let reelPos=0,reelTarget=0,reelVelocity=0,reelFrame=0,reelLast=0,reelSlots=[];
let reelWheelAnchor=null,reelWheelTimer=0;
let mobilePos=0,mobileTarget=0,mobileFrame=0,mobileLast=0,mobileConsumedPointer=null;
let foils=new Set(), inspectDrag=null, owned={}, favorite='', sound=false, ac, phase='idle', deck=[], opened=new Set(), foil, dealTimer=0, effectTimers=[], tear=null, touch=null;
try{
 const x=JSON.parse(localStorage.getItem(key)||'{}');
 if(x && typeof x==='object') Object.entries(x).forEach(([id,n])=>{if(/^[a-zA-Z0-9_-]+$/.test(id)&&Number.isSafeInteger(n)&&n>0)owned[id]=n});
 favorite=localStorage.getItem(favKey)||'';
 const savedFoils=JSON.parse(localStorage.getItem(foilKey)||'[]');
 if(Array.isArray(savedFoils))foils=new Set(savedFoils.filter(id=>typeof id==='string'&&/^[a-zA-Z0-9_-]+$/.test(id)));
 sound=localStorage.getItem(soundKey)==='on';
}catch{}
const finish='<span class="diffraction" aria-hidden="true"></span><span class="foil-grain" aria-hidden="true"></span><span class="specular" aria-hidden="true"></span>';
const previewSrc=c=>c.preview||c.src;
const preparedArt=new Map();
let disposeDetailArt=null;
function clearDetailArt(){disposeDetailArt?.();disposeDetailArt=null}
const renderSrc=c=>preparedArt.get(c.id)?.src||previewSrc(c);
const art=(c, alt='', extra='')=>'<img src="'+escapeHTML(renderSrc(c))+'" data-art-alternative="'+escapeHTML(c.src)+'" alt="'+escapeHTML(alt)+'" '+extra+'>';
function audioButton(){for(const id of ['audio','stageSound']){$(id).setAttribute('aria-pressed',String(sound));$(id).querySelector('span').textContent=sound?'音效开':'音效关'}}
function readyAudio(){if(!sound)return;try{const A=window.AudioContext||window.webkitAudioContext;if(!A)return;ac??=new A();if(ac.state==='suspended')ac.resume().catch(()=>{})}catch{}}
function soundOf(cue){
 if(!sound||!ac||ac.state!=='running')return;
 const notes={rip:[165,220,330],flip:[523.25,783.99],omen:[146.83,220],foil:[392,587.33,783.99,1174.66],done:[392,493.88,659.25],tap:[440,660],glitch:[117,233,98]}[cue];
 const t=ac.currentTime;
 notes.forEach((n,i)=>{const o=ac.createOscillator(),g=ac.createGain(),start=t+i*.064;o.type=cue==='rip'?'triangle':'sine';o.frequency.value=n;g.gain.setValueAtTime(.0001,start);g.gain.exponentialRampToValueAtTime(.075,start+.012);g.gain.exponentialRampToValueAtTime(.0001,start+.26);o.connect(g);g.connect(ac.destination);o.start(start);o.stop(start+.28)});
}
$('stageSound').onclick=$('audio').onclick=()=>{sound=!sound;keep(soundKey,sound?'on':'off');audioButton();readyAudio();soundOf('tap')};
function tierSummary(){const q=StarsDraw.counts(cards);return (pool.ratingRule==='stars-or-area'?' Eagle 评分 4 星至少 SR，5 星 SSR；高分辨率可提升等级。':'')+' 当前卡池：N '+q.normal+' / SR '+q.rare+' / SSR '+q.legendary+(q.mixed?' / ERR '+q.mixed:'')+'。'+(q.rare?'每包至少 SR 或更高；SSR 仅概率出。':'此卡池无 SR，无法提供 SR 保底；SSR 仅概率出。');}
const unlocked=c=>Boolean(c&&owned[c.id]);
const category=c=>StarsDraw.category(c);
const glitch=c=>c.obfuscated?'<span class="glitch-fx" aria-hidden="true" style="--glitch-art:url(&quot;'+escapeHTML(previewSrc(c))+'&quot;)"><i></i><b></b><em></em></span>':'';
const artRatio=c=>Math.max(.05,Math.min(20,(c.artWidth||c.width||240)/(c.artHeight||c.height||334)));
const ratioAttr=c=>'--art-r:'+artRatio(c)+';';
const lockMark='<span class="lock-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><rect x="4" y="10" width="16" height="11" rx="3" stroke="currentColor" stroke-width="1.6"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg><span>未获得</span></span>';
const lockArt=c=>'<span class="archive-art '+(unlocked(c)?'':'locked-art')+'" style="'+ratioAttr(c)+'">'+art(c,'','loading="lazy" decoding="async" fetchpriority="low"')+(unlocked(c)?glitch(c):lockMark)+'</span>';
const rankList=[['legendary','SSR','星耀'],['rare','SR','稀有'],['mixed','ERR','故障混淆'],['normal','N','普通']];
let archiveTier='all',archiveOwned=false;
const number=v=>Number(v).toLocaleString('zh-CN');
const percent=v=>Number.isFinite(v)?(Math.min(1,Math.max(0,v))*100).toFixed(2)+'%':'—';
function currentStats(){
 const byTier={normal:0,rare:0,legendary:0,mixed:0};
 for(const c of cards)byTier[category(c)]+=owned[c.id]||0;
 return {byTier,total:Object.values(byTier).reduce((a,b)=>a+b,0),all:Object.values(owned).reduce((a,b)=>a+b,0)};
}
function updateDrawStats(){
 const stat=currentStats();
 $('currentDrawCount').textContent=number(stat.total);
 $('allDrawCount').textContent=number(stat.all);
}
function openOdds(){
 clearDetailArt();
 setGlitchEdge(info,false);
 const q=StarsDraw.odds(cards),s=currentStats(),el=$('infoBody');
 info.classList.remove('card-view');viewerReturn=null;blankPress=null;
 const labels=[['legendary','SSR'],['rare','SR'],...(q.inventory.mixed?[['mixed','ERR · 混淆']]:[]),['normal','N']];
 el.innerHTML='<div class="odds-panel"><p class="tag">DRAW RATES / 出货率</p><h2 id="infoTitle">'+escapeHTML(pool.name)+' · 出货率</h2><p>每包 '+q.size+' 张 · 当前卡池 '+cards.length+' 张 · 同包不重复、跨包可重复。'+(pool.ratingRule==='stars-or-area'?' Eagle 4 星至少 SR、5 星 SSR；评分和分辨率取较高等级。':'')+(q.inventory.mixed?' ERR 混淆卡按实际库存占比抽取；一包至少出现一张的概率 '+percent(q.atLeast.mixed)+'。':'')+'</p><div class="odds-kpis"><div class="odds-kpi rank-legendary"><small>单包至少 1 张 SSR</small><strong>'+percent(q.atLeast.legendary)+'</strong></div><div class="odds-kpi rank-rare"><small>单包至少 1 张 SR 或以上</small><strong>'+percent(q.srPlus)+'</strong></div></div><div class="odds-table-wrap"><table class="odds-table"><caption>各等级概率与实际记录</caption><thead><tr><th>等级</th><th>首抽基础概率¹</th><th>理论平均占比²</th><th>实际占比³</th></tr></thead><tbody>'+labels.map(([t,l])=>'<tr class="rank-'+t+'"><th scope="row"><span class="rank-emblem">'+l+'</span><small>'+q.inventory[t]+' 种</small></th><td>'+percent(q.initial[t])+'</td><td>'+percent(q.perCard[t])+'</td><td>'+percent(s.total?s.byTier[t]/s.total:NaN)+'<small>'+number(s.byTier[t])+' 张</small></td></tr>').join('')+'</tbody></table></div><div class="odds-record"><span>本池累计抽数 <strong>'+number(s.total)+'</strong></span><span>全卡池累计抽数 <strong>'+number(s.all)+'</strong></span></div><p class="odds-note">¹ 各等级首抽概率为该等级图片数量 ÷ 本池图片总数。每抽一张，同包剩余库存自动重算概率；ERR 与其他等级同为独立类别。² 理论平均占比按当前库存、每包张数及 SR 保底精确计算；不是每张独立固定概率。³ 仅统计当前浏览器已翻开的卡牌（含重复，按当前等级归类），小样本会有波动。'+(q.inventory.rare?'若整包未抽到 SR 或 SSR 且本池有 SR，将最后一张普通或混淆卡替换为 SR；SSR 无额外保底。':'本池无 SR，无法实行 SR 替换保底。SSR 无额外保底。')+(q.inventory.legendary&&q.size===cards.length?' 本池一包包含全部卡牌，因此自然会出现 SSR，不是 SSR 保底。':'')+'</p></div>';
 if(!info.open)info.showModal();
}
$('oddsButton').onclick=openOdds;
function gallery(){
 $('owned').textContent=cards.filter(unlocked).length+'/'+cards.length;updateDrawStats();
 const bar=$('archiveFilters'), available=cards.filter(c=>!archiveOwned||unlocked(c));
 bar.innerHTML='<div class="archive-tabs" role="group" aria-label="按稀有度筛选">'+[['all','全部',''],...rankList.filter(([t])=>t!=='mixed'||cards.some(c=>c.obfuscated))].map(([tier,label])=>'<button class="rank-tab rank-'+tier+'" type="button" data-rank="'+tier+'" aria-pressed="'+(archiveTier===tier)+'"><b>'+label+'</b><span>'+available.filter(c=>tier==='all'||category(c)===tier).length+'</span></button>').join('')+'</div><button type="button" class="ghost archive-owned" data-owned aria-pressed="'+archiveOwned+'">'+(archiveOwned?'✓ 仅已获得':'仅已获得')+'</button>';
 $('cards').innerHTML=rankList.map(([tier,label,title])=>{
  const whole=cards.filter(c=>category(c)===tier), group=available.filter(c=>category(c)===tier);
  if(!group.length||(archiveTier!=='all'&&archiveTier!==tier))return '';
  return '<header class="rank-heading rank-'+tier+'"><span class="rank-emblem">'+label+'</span><h3>'+title+'收藏</h3><span class="rank-count">'+whole.filter(unlocked).length+' / '+whole.length+' 已获得</span></header>'+group.map(c=>'<button type="button" class="collection-card rank-'+tier+' '+(unlocked(c)?'collected':'uncollected')+'" data-card="'+c.id+'" style="--tone:'+c.tone+'">'+lockArt(c)+'<span class="card-stamp">'+label+(favorite===c.id&&unlocked(c)?' · ★':'')+'</span><span class="card-copy"><strong class="card-name">'+escapeHTML(c.name)+'</strong><span class="card-state" data-collected="'+unlocked(c)+'">'+(unlocked(c)?'已收藏 · '+owned[c.id]+' 张'+(c.obfuscated?' · 混淆':''):'等待抽中解锁')+'</span></span></button>').join('');
 }).join('')||'<p class="archive-empty">这个等级暂时没有'+(archiveOwned?'已获得的':'可展示的')+'卡牌。</p>';
 refreshCoverLocks();
}
$('archiveFilters').addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.hasAttribute('data-owned'))archiveOwned=!archiveOwned;else if(b.dataset.rank)archiveTier=b.dataset.rank;
 gallery();$('archiveFilters').querySelector(b.hasAttribute('data-owned')?'[data-owned]':'[data-rank="'+archiveTier+'"]')?.focus({preventScroll:true});
});
function generationPanel(c){
 const g=StarsGeneration.publicProfile(c.generation||window.STARS_CREATOR_NOTES?.[c.id]);
 const value=x=>escapeHTML(x??'未公开');
 const dimensions=c.width&&c.height?c.width+' × '+c.height:c.artWidth&&c.artHeight?c.artWidth+' × '+c.artHeight:'未记录';
 const label=(name,content)=>'<div class="creator-row"><span>'+name+'</span><strong>'+value(content)+'</strong></div>';
 const styles=(g?.styles||[]).map(n=>'<span class="creator-chip">'+value(n)+'</span>').join('');
 const summary='<div class="creator-panel"><div class="creator-content">'+label('图像尺寸',dimensions)+label('创作方式',g?.process||'暂无可读取记录')+label('模型类别',g?.modelType||'未公开')+label('风格适配',g?.adapted?'LoRA 辅助（细节不公开）':'未公开')+(styles?'<div class="creator-tags"><span>风格方向</span><div>'+styles+'</div></div>':'')+'<p class="creator-protected">仅展示整理后的创作方向，完整提示词、底模名称、LoRA 文件及权重、种子、采样设置与工作流不公开。</p></div></div>';
 return summary;
}
function lockedInfo(c){
 clearDetailArt();
 setGlitchEdge(info,false);
 info.classList.remove('card-view');
 $('infoBody').innerHTML='<div class="locked-preview" style="'+ratioAttr(c)+'">'+lockArt(c)+'</div><p class="tag">COLLECTION LOCKED</p><h2 id="infoTitle">'+escapeHTML(c.name)+'</h2><p>抽中并翻开这张卡后，才会解锁清晰插画、全息展示与生成信息。</p><button type="button" class="primary" id="lockedDraw">去拆卡包</button>';
 $('lockedDraw').onclick=()=>{info.close();if(!show.open)$('play').click()};
 if(!info.open)info.showModal();
}
let viewerReturn=null,blankPress=null;
function returnViewer(){
 if(!info.classList.contains('card-view'))return;
 const previous=viewerReturn;viewerReturn=null;blankPress=null;
 if(previous){
  inspectDrag=null;leave(info.querySelector('.inspect-surface'));
  openInfo();
  requestAnimationFrame(()=>{
   if(!info.open||info.classList.contains('card-view'))return;
   const card=[...info.querySelectorAll('.pack-mini')].find(n=>n.dataset.card===previous.card);
   if(card){card.tabIndex=-1;card.focus({preventScroll:true})}
   info.scrollTop=previous.scroll;
  });
 }else info.close();
}
function viewerBlank(target){
 return info.classList.contains('card-view')&&Boolean(target?.closest?.('#info')&&!target.closest('.inspect-surface, button, a, input, select, textarea, label'));
}
info.addEventListener('pointerdown',e=>{
 blankPress=e.isPrimary&&e.button===0&&viewerBlank(e.target)?{id:e.pointerId,x:e.clientX,y:e.clientY}:null;
},true);
info.addEventListener('pointerup',e=>{
 if(blankPress&&(e.pointerId!==blankPress.id||!viewerBlank(e.target)||Math.hypot(e.clientX-blankPress.x,e.clientY-blankPress.y)>9))blankPress=null;
},true);
info.addEventListener('pointercancel',()=>{blankPress=null},true);
info.addEventListener('click',e=>{
 if(blankPress&&viewerBlank(e.target)&&Math.hypot(e.clientX-blankPress.x,e.clientY-blankPress.y)<=9){e.preventDefault();e.stopPropagation();returnViewer()}
 blankPress=null;
},true);
info.addEventListener('cancel',e=>{if(info.classList.contains('card-view')){e.preventDefault();returnViewer()}});
function saveName(c){
 const code=String(c.code||c.name||'card').replace(/[^\w\u3000-\u9fff\u3040-\u30ff.-]+/g,'_');
 const ext=c.src.match(/\.(webp|png|jpe?g|gif)(?:[?#]|$)/i)?.[1]||'webp';
 return code+(c.obfuscated?'_混淆':'')+'.'+ext;
}
// V32: resolve the actual pack's eight images before enabling either open action.
// The fallback is always the existing safe hosted version, including mixed cards.
const PACK_LOAD_DEADLINE=12000,PREVIEW_BUDGET=8000;
let preloadEpoch=0,packReady=false,packLoading=false,packLoadAttempt=null;
function freshImageURL(src){
 try{const u=new URL(src,location.href);if(u.origin===location.origin&&/^https?:$/.test(u.protocol)){u.searchParams.set('retry',String(Date.now()));return u.href}}catch{}
 return src;
}
function loadPackImage(src,attempt,cap){
 return new Promise((resolve,reject)=>{
  if(attempt.cancelled||attempt.deadline<=performance.now()){reject(Error('Attempt expired'));return}
  const img=new Image();img.decoding='sync';img.fetchPriority='high';let done=false,timer=0,wait=0;
  const finish=ok=>{
   if(done)return;done=true;clearTimeout(timer);clearTimeout(wait);attempt.cancellers.delete(cancel);img.onload=img.onerror=null;
   if(ok){resolve({img,src});return}
   try{img.removeAttribute('src')}catch{}
   reject(Error('Image unavailable'));
  };
  const cancel=()=>finish(false);
  attempt.cancellers.add(cancel);
  timer=setTimeout(cancel,Math.max(0,Math.min(cap,attempt.deadline-performance.now())));
  img.onerror=cancel;
  img.onload=()=>{if(!img.naturalWidth){cancel();return}
   if(typeof img.decode!=='function'){finish(true);return}
   wait=setTimeout(()=>finish(img.naturalWidth>0),1600);
   img.decode().then(()=>finish(true),()=>finish(img.naturalWidth>0));
  };
  img.src=src;
 });
}
function packLoadUI(loaded,total,failed=0){
 const status=$('packLoadStatus'),progress=$('packLoadProgress'),retry=$('packLoadRetry');
 if(!status||!progress)return;
 progress.max=total;progress.value=loaded;
 status.textContent=packLoading?'正在预加载卡图 '+loaded+'/'+total:failed?'有 '+failed+' 张图片暂不可用，已加载 '+loaded+'/'+total+'。重试会保留本次抽取，也可关闭返回。':'图片就绪 · '+total+'/'+total+' · 可以拆包';
 status.dataset.state=packLoading?'loading':failed?'error':'ready';
 if(retry)retry.hidden=packLoading||!failed;
 const diag=$('packDiag');if(diag)diag.hidden=packLoading||!failed;
 scene.querySelectorAll('[data-action="rip"],[data-action="oneclick"]').forEach(b=>{b.disabled=!packReady});
}
async function preparePack(retry=false){
 if(packLoading||!['sealed','restoring'].includes(phase))return;
 const ticket=++preloadEpoch,list=deck.slice(),started=performance.now();
 if(!retry)preparedArt.clear();
 const attempt={cancelled:false,deadline:started+PACK_LOAD_DEADLINE,cancellers:new Set(),abort(){if(this.cancelled)return;this.cancelled=true;for(const cancel of [...this.cancellers])cancel();this.cancellers.clear()}};
 packLoadAttempt=attempt;
 const cutoff=setTimeout(()=>attempt.abort(),PACK_LOAD_DEADLINE);
 window.StarsPerf?.event('pack-preload-start',{count:list.length,retry:Boolean(retry)});
 packReady=false;packLoading=true;
 let loaded=list.filter(c=>preparedArt.has(c.id)).length,next=0;
 const pending=list.filter(c=>!preparedArt.has(c.id));
 const active=()=>ticket===preloadEpoch&&!attempt.cancelled&&show.open&&['sealed','restoring'].includes(phase);
 const attemptURL=src=>retry?freshImageURL(src):src;
 const accept=(c,result,fallback=false)=>{
  if(!active()||preparedArt.has(c.id))return;
  preparedArt.set(c.id,result);loaded++;
  if(fallback)window.StarsPerf?.event('preview-fallback',{tier:c.tier||'normal'});
  packLoadUI(loaded,list.length);
 };
 packLoadUI(loaded,list.length);
 // Begin every small preview in the current pack so a stalled first card cannot starve later cards.
 await Promise.all(pending.map(async c=>{
  try{const result=await loadPackImage(attemptURL(previewSrc(c)),attempt,PREVIEW_BUDGET);accept(c,result)}catch{}
 }));
 const failedPreviews=pending.filter(c=>!preparedArt.has(c.id)&&c.src!==previewSrc(c));
 // Larger fallback art uses the remaining attempt budget, with at most three simultaneous requests.
 const worker=async()=>{while(active()&&next<failedPreviews.length){
  const c=failedPreviews[next++];
  try{const result=await loadPackImage(attemptURL(c.src),attempt,PACK_LOAD_DEADLINE);accept(c,result,true)}catch{}
 }};
 await Promise.all(Array.from({length:Math.min(3,failedPreviews.length)},worker));
 clearTimeout(cutoff);
 if(ticket!==preloadEpoch||!show.open||!['sealed','restoring'].includes(phase))return;
 if(packLoadAttempt===attempt)packLoadAttempt=null;
 packLoading=false;packReady=loaded===list.length;
 const failed=list.length-loaded;
 packLoadUI(loaded,list.length,failed);
 window.StarsPerf?.event('pack-preload-end',{loaded,total:list.length,failed,ms:Math.round(performance.now()-started)});
 if(packReady&&phase==='restoring'){needsRestore=false;deal(true)}
}
function resetPackLoad(){preloadEpoch++;packLoadAttempt?.abort();packLoadAttempt=null;packLoading=false;packReady=false}
function imageStatus(img,state){
 const parent=img.parentElement;
 if(parent?.matches('.front,.rare-window,.inspect-card,.err-artframe')){
  parent.classList.toggle('asset-pending',state==='loading');
  parent.classList.toggle('asset-unavailable',state==='failed');
  let status=parent.querySelector(':scope > .asset-status');
  if(state==='ready'){status?.remove();return}
  if(!status){status=document.createElement('span');status.className='asset-status';status.setAttribute('role','status');parent.append(status)}
  status.textContent=state==='failed'?'图片未加载成功 · 点开大图可重试':'正在加载插画…';
 }
}
// If a browser discards or fails a decoded image later, try the same safe
// full-size asset, then one fresh cache request. Never replace a drawn card.
function recoverArt(img){
 if(!img?.matches?.('img[data-art-alternative]')||!img.closest('#show,#info'))return;
 imageStatus(img,'loading');
 const attempt=Number(img.dataset.assetAttempt||0),alternative=img.dataset.artAlternative;
 if(attempt===0&&alternative&&img.getAttribute('src')!==alternative){img.dataset.assetAttempt='1';img.src=alternative;return}
 if(attempt<2){img.dataset.assetAttempt='2';const src=freshImageURL(alternative||img.getAttribute('src'));if(src!==img.getAttribute('src')){img.src=src;return}}
 imageStatus(img,'failed');img.closest('.inspect-card')?.classList.remove('art-loading');window.StarsPerf?.event('visible-image-failed',{area:img.closest('.rare-scene')?'rare':img.closest('#info')?'detail':'table'});
}
document.addEventListener('error',e=>recoverArt(e.target),true);
document.addEventListener('load',e=>{if(e.target.matches?.('img[data-art-alternative]'))imageStatus(e.target,'ready')},true);
function watchPackArt(root){
 for(const img of root.querySelectorAll('img[data-art-alternative]')){
  if(img.complete&&img.naturalWidth)imageStatus(img,'ready');
  else if(img.complete)recoverArt(img);
  else imageStatus(img,'loading');
 }
}
// V35: keep the lightweight card while the existing safe download-size image
// loads in a separate Image. Only show the decoded higher-resolution element.
function setupDetailArt(c,picture,preview){
 const status=picture.querySelector('.detail-hd-status'),label=status.querySelector('.detail-hd-label'),retry=status.querySelector('button');
 let cancelled=false,job=null,timer=0,serial=0;
 const valid=t=>!cancelled&&picture.isConnected&&t===serial;
 function stopPending(){
  clearTimeout(timer);timer=0;
  if(job){job.onload=job.onerror=null;job.removeAttribute('src');job=null}
 }
 function load(retrying=false){
  stopPending();const token=++serial;
  status.hidden=false;status.dataset.state='loading';label.textContent='正在加载高清图…';retry.hidden=true;
  const img=new Image();job=img;img.alt=preview.alt;img.decoding='async';img.fetchPriority='high';
  const fail=()=>{
   if(!valid(token))return;stopPending();status.dataset.state='error';label.textContent='高清图加载失败 · 保留预览';retry.hidden=false;
   window.StarsPerf?.event('visible-image-failed',{area:'detail'});
  };
  const ready=()=>{
   if(!valid(token)||job!==img)return;
   if(!img.naturalWidth||!img.naturalHeight){fail();return}
   clearTimeout(timer);timer=0;img.onload=img.onerror=null;job=null;
   const current=picture.querySelector('img');
   if(!current)return;
   current.replaceWith(img);picture.classList.add('detail-hd-ready');status.hidden=true;
  };
  img.onerror=fail;
  img.onload=()=>{
   if(!valid(token)||job!==img)return;
   if(!img.naturalWidth){fail();return}
   if(typeof img.decode!=='function'){ready();return}
   // Retain the previous image until decoding is ready; tolerate WebViews
   // that report a decode rejection on an otherwise valid loaded bitmap.
   img.decode().then(ready,()=>img.naturalWidth?ready():fail());
  };
  timer=setTimeout(fail,12000);
  img.src=retrying?freshImageURL(c.src):c.src;
 }
 retry.addEventListener('click',e=>{e.stopPropagation();load(true)});
 load();
 return ()=>{cancelled=true;serial++;stopPending()};
}
function openInfo(c,forceFoil=false,origin=null){
 clearDetailArt();
 const el=$('infoBody');
 viewerReturn=c&&unlocked(c)&&info.open&&origin?.closest?.('.pack-mini')?{card:c.id,scroll:info.scrollTop}:null;blankPress=null;
 if(c&&!unlocked(c)){lockedInfo(c);return}
 info.classList.toggle('card-view',Boolean(c));setGlitchEdge(info,Boolean(c?.obfuscated));
 if(c){
  const holo=!c.obfuscated&&(forceFoil||foils.has(c.id)||rareCard(c)),tier=category(c);
  el.innerHTML='<div class="card-view-bg" aria-hidden="true">'+art(c)+'</div><header class="card-view-head"><span class="rank-emblem rank-'+tier+'">'+rarity(c)+'</span><h2 id="infoTitle">'+escapeHTML(c.name)+'</h2><button type="button" id="closeCard" class="ghost" aria-label="返回上一层">×</button></header><div class="card-view-stage rank-'+tier+'" style="'+ratioAttr(c)+'"><div class="card-view-entry"><div class="inspect-surface '+(holo?'is-holo':'')+'" tabindex="0" role="group" aria-label="卡牌大图：'+escapeHTML(c.name)+'" aria-describedby="foilHint"><div class="card-book"><div class="card-book-face card-picture"><div class="inspect-card">'+'<img src="'+escapeHTML(renderSrc(c))+'" alt="'+escapeHTML('插画：'+c.name)+'" decoding="async" fetchpriority="high">'+glitch(c)+(holo?finish:'')+'<span class="inspect-border" aria-hidden="true"></span><span class="rank-idle" aria-hidden="true"></span><div class="detail-hd-status" data-state="loading"><span class="detail-hd-spinner" aria-hidden="true"></span><span class="detail-hd-label" role="status" aria-live="polite">正在加载高清图…</span><button type="button" class="ghost" hidden>重试</button></div></div></div><div class="card-book-face card-data" aria-hidden="true" inert><div class="card-data-bg" aria-hidden="true">'+art(c)+'</div><div class="card-data-scroll"><div class="data-header"><span>CREATOR NOTES</span><h3>创作档案</h3><p>'+escapeHTML(c.name)+' · '+rarity(c)+(c.obfuscated?' · 混淆版':'')+'</p></div><a class="primary save-card-image" href="'+escapeHTML(c.src)+'" download="'+escapeHTML(saveName(c))+'">保存大图</a>'+(c.obfuscated?'<p class="save-note">保存的是未缩小的混淆版本，可通过下方按钮进入解混淆。</p>':'')+(c.obfuscated?'<button type="button" id="cardUnmix" class="ghost card-unmix-link">去解混淆</button>':'')+generationPanel(c)+'</div></div></div></div></div></div><footer class="card-view-controls"><p id="foilHint" class="foil-hint">'+'轻点卡面或左右拖动即翻面 · 点击空白返回'+'</p><div class="detail-actions"><button type="button" id="fav" class="ghost" aria-pressed="'+(favorite===c.id)+'">'+(favorite===c.id?'★ 已设为最喜欢':'☆ 设为最喜欢')+'</button></div></footer>';
  const surface=el.querySelector('.inspect-surface'),stage=el.querySelector('.card-view-stage'),face=el.querySelector('.card-picture'),back=el.querySelector('.card-data'),entry=el.querySelector('.card-view-entry');
  const cardImage=surface.querySelector('.inspect-card img'),picture=surface.querySelector('.inspect-card');
  if(cardImage)disposeDetailArt=setupDetailArt(c,picture,cardImage);
  watchPackArt(el);
  // Keep one stable hit area while the visible card turns inside it.
  // On mobile the same angle drives a flat, one-face-at-a-time rendering.
  let angle=0,visualAngle=0,frame=0,gesture=null,motion=false,ignoreClickUntil=0;
  let visibleBack=false,touchFlip=null;
  const compact=()=>pocket.matches||matchMedia("(pointer: coarse)").matches;
  const book=surface.querySelector('.card-book');
  const interactive=t=>t.closest('a,button,input,select,textarea,label');
  function paint(deg){
   visualAngle=deg;
   const cosine=Math.cos(deg*Math.PI/180),nextBack=cosine<0;
   book.style.setProperty('--visual-angle',deg+'deg');
   book.style.setProperty('--flip-width',String(Math.max(.025,Math.abs(cosine))));
   if(nextBack!==visibleBack){visibleBack=nextBack;stage.classList.toggle('show-back',visibleBack)}
  }
  function applySide(){
   const turned=Math.round(angle/180)%2!==0;
   stage.classList.toggle('turned',turned);surface.classList.toggle('data-side',turned);
   face.inert=turned;back.inert=!turned;
   face.setAttribute('aria-hidden',String(turned));back.setAttribute('aria-hidden',String(!turned));
   surface.setAttribute('aria-label',(turned?'创作档案：':'卡牌大图：')+c.name);
   $('foilHint').textContent='轻点卡面或左右拖动即翻面 · 点击空白返回';
   if(turned)back.querySelector('.card-data-scroll').scrollTop=0;
  }
  function animateTo(target,commit){
   cancelAnimationFrame(frame);
   const start=visualAngle,distance=target-start;
   if(commit)angle=target;
   leave(surface);inspectDrag=null;
   stage.classList.remove('flip-dragging');stage.classList.add('flip-settling');motion=true;
   const duration=reduced.matches?0:compact()?Math.max(105,Math.min(300,Math.abs(distance)*1.6)):Math.max(140,Math.min(420,Math.abs(distance)*2.15));
   const begin=performance.now();
   function step(now){
    if(!surface.isConnected||!info.open){motion=false;return}
    const t=duration?Math.min(1,(now-begin)/duration):1;
    // Ease out from the current drag position; no snap back to the start.
    const eased=1-Math.pow(1-t,2.5);
    paint(start+distance*eased);
    if(t<1){frame=requestAnimationFrame(step);return}
    angle=((angle%360)+360)%360;paint(angle);applySide();
    stage.classList.remove('flip-settling');motion=false;frame=0;
   }
   if(duration)frame=requestAnimationFrame(step);else step(begin);
  }
  const flip=(dir=1)=>{if(!motion&&!gesture&&!touchFlip)animateTo(angle+dir*180,true)};
  $('closeCard').onclick=returnViewer;
  const unmixLink=$('cardUnmix');if(unmixLink)unmixLink.onclick=()=>{$('unmixButton').click()};
  const threshold=()=>compact()?Math.min(28,Math.max(16,surface.clientWidth*.075)):Math.min(42,Math.max(22,surface.clientWidth*.12));
  function finishDrag(e,cancelled=false){
   if(gesture?.id!==e.pointerId)return;
   const g=gesture;gesture=null;
   if(g.committed){
    ignoreClickUntil=performance.now()+500;leave(surface);
   }else if(g.armed){
    const dx=e.clientX-g.x;
    const commit=!cancelled&&dx*g.dir>=threshold();
    ignoreClickUntil=performance.now()+400;
    animateTo(commit?angle+g.dir*180:angle,commit);
   }else if(g.moved||cancelled){ignoreClickUntil=performance.now()+400;leave(surface)}
   else leave(surface);
   try{if(surface.hasPointerCapture(e.pointerId))surface.releasePointerCapture(e.pointerId)}catch{}
  }
  surface.addEventListener('pointerdown',e=>{
   if(e.pointerType==='touch'||!e.isPrimary||e.button!==0||gesture||touchFlip||motion||interactive(e.target))return;
   ignoreClickUntil=0;
   gesture={id:e.pointerId,x:e.clientX,y:e.clientY,dir:0,armed:false,moved:false,vertical:false};
   // Preserve the native vertical scroll on the notes side; only claim horizontal movement.
   if(e.pointerType==='mouse')try{surface.setPointerCapture(e.pointerId)}catch{}
  });
  surface.addEventListener('pointermove',e=>{
   if(gesture?.id!==e.pointerId)return;
   if(e.pointerType==='mouse'&&!(e.buttons&1)){finishDrag(e,true);return}
   const g=gesture,dx=e.clientX-g.x,dy=e.clientY-g.y;
   if(g.committed){if(e.cancelable)e.preventDefault();return}
   if(Math.hypot(dx,dy)>8)g.moved=true;
   if(!g.armed&&!g.vertical&&Math.abs(dy)>10&&Math.abs(dy)>Math.abs(dx)*1.15)g.vertical=true;
   if(!g.armed&&!g.vertical&&Math.abs(dx)>=8&&Math.abs(dx)>Math.abs(dy)*1.05){
    g.dir=Math.sign(dx);g.armed=true;stage.classList.add('flip-dragging');leave(surface);
    try{surface.setPointerCapture(e.pointerId)}catch{}
   }
   if(g.armed){
    const progress=Math.max(0,Math.min(.88,(dx*g.dir)/(threshold()*1.8)));
    if(!reduced.matches)paint(angle+g.dir*180*progress);
    if(e.cancelable)e.preventDefault();
    // Crossing the threshold commits immediately; retain the gesture until
    // release so a held or continuing swipe cannot turn the next face.
    if(dx*g.dir>=threshold()){g.committed=true;animateTo(angle+g.dir*180,true)}
   }
  });
  surface.addEventListener('pointerup',e=>finishDrag(e));
  surface.addEventListener('pointercancel',e=>finishDrag(e,true));
  surface.addEventListener('lostpointercapture',e=>finishDrag(e,true));
  // Dedicated touch path: native vertical notes scroll stays enabled, while
  // a horizontal gesture is claimed before the browser cancels pointer events.
  surface.addEventListener('touchstart',e=>{
   if(touchFlip||e.touches.length!==1||motion||gesture||interactive(e.target))return;
   ignoreClickUntil=0;
   const t=e.touches[0];touchFlip={id:t.identifier,x:t.clientX,y:t.clientY,dx:0,dy:0,dir:0,axis:''};
  },{passive:true});
  surface.addEventListener('touchmove',e=>{
   const g=touchFlip;if(!g)return;
   const t=Array.from(e.touches).find(x=>x.identifier===g.id);if(!t)return;
   if(g.committed){if(e.cancelable)e.preventDefault();return}
   if(e.touches.length!==1){touchFlip=null;if(g.axis==='x')animateTo(angle,false);ignoreClickUntil=performance.now()+500;return}
   g.dx=t.clientX-g.x;g.dy=t.clientY-g.y;
   if(!g.axis){
    if(Math.abs(g.dx)>=7&&Math.abs(g.dx)>=Math.abs(g.dy)*.9){g.axis='x';g.dir=Math.sign(g.dx);stage.classList.add('flip-dragging');leave(surface)}
    else if(Math.abs(g.dy)>10&&Math.abs(g.dy)>Math.abs(g.dx)*1.18)g.axis='y';
   }
   if(g.axis==='x'){
    if(e.cancelable)e.preventDefault();
    const progress=Math.max(0,Math.min(.90,g.dx*g.dir/(threshold()*2.65)));
    if(!reduced.matches)paint(angle+g.dir*180*progress);
    if(g.dx*g.dir>=threshold()){g.committed=true;animateTo(angle+g.dir*180,true)}
   }
  },{passive:false});
  function finishTouch(e,cancelled=false){
   const g=touchFlip;if(!g)return;
   const t=Array.from(e.changedTouches).find(x=>x.identifier===g.id);if(!t&&!cancelled)return;
   touchFlip=null;
   if(g.committed){if(e.cancelable)e.preventDefault();ignoreClickUntil=performance.now()+500;return}
   if(g.axis==='y')return;
   const dx=t?t.clientX-g.x:g.dx,dy=t?t.clientY-g.y:g.dy;
   const horizontal=g.axis==='x'||Math.abs(dx)>=15&&Math.abs(dx)>=Math.abs(dy)*.9;
   if(horizontal){
    if(e.cancelable)e.preventDefault();ignoreClickUntil=performance.now()+500;
    const dir=g.dir||Math.sign(dx)||1,commit=!cancelled&&dx*dir>=threshold();
    animateTo(commit?angle+dir*180:angle,commit);
   }else if(!cancelled&&Math.hypot(dx,dy)<10){
    if(e.cancelable)e.preventDefault();ignoreClickUntil=performance.now()+450;flip();
   }
  }
  surface.addEventListener('touchend',e=>finishTouch(e),{passive:false});
  surface.addEventListener('touchcancel',e=>finishTouch(e,true),{passive:false});
  surface.addEventListener('click',e=>{
   if(interactive(e.target)||motion||gesture||touchFlip||performance.now()<ignoreClickUntil)return;
   e.stopPropagation();flip();
  });
  surface.addEventListener('keydown',e=>{if(e.target===surface&&(e.key==='Enter'||e.key===' ')){e.preventDefault();flip()}});
  $('fav').onclick=()=>{favorite=favorite===c.id?'':c.id;keep(favKey,favorite);$('fav').textContent=favorite===c.id?'★ 已设为最喜欢':'☆ 设为最喜欢';$('fav').setAttribute('aria-pressed',String(favorite===c.id));if(!show.open)info.addEventListener('close',gallery,{once:true})};
  const src=origin?.getBoundingClientRect?.()||origin;if(!info.open)info.showModal();
  $('closeCard').focus({preventScroll:true});
  if(!reduced.matches){
   const dst=entry.getBoundingClientRect(), scale=src?.width&&dst.width?Math.min(.9,Math.max(.12,Math.min(src.width/dst.width,src.height/dst.height))):.80;
   const dx=src?src.left+src.width/2-(dst.left+dst.width/2):0,dy=src?src.top+src.height/2-(dst.top+dst.height/2):26;
   entry.animate([{opacity:.25,transform:'translate('+dx+'px,'+dy+'px) scale('+scale+')'},{opacity:1,transform:'none'}],{duration:620,easing:'cubic-bezier(.14,.85,.24,1)',fill:'none'});
  }
  return;
 }else{
  el.innerHTML='<p class="tag">RANDOM COLLECTION / 卡池内容</p><h2 id="infoTitle">'+pool.name+' · 全套预览</h2><p>'+cards.length+' 张插画的独立卡池。每次免费试玩随机抽取最多 8 张，同包不重复，跨包可重复。普通、稀有、星耀及混淆卡按当前卡池各等级图片数量占比决定首抽概率，之后随剩余库存自动调整。同包不重复。若全包未出现 SR 或 SSR 且本池有 SR，将最后一张普通或混淆卡替换为 SR。SSR 没有保底。真实文件夹默认按原图像素面积分级：低于 220 万为 N，220 万至不足 500 万为 SR，500 万及以上为 SSR。带 Eagle 评分的精选卡池同时考虑评分，4 星至少 SR、5 星为 SSR，两者取较高等级。原创示范采用演示分级。'+tierSummary()+'</p><div class="pack-grid">'+cards.map(c=>'<figure class="pack-mini" data-card="'+c.id+'">'+lockArt(c)+'<figcaption>'+escapeHTML(c.name)+' · '+(unlocked(c)?'已收藏':'未获得')+'</figcaption></figure>').join('')+'</div><p>这是免费私人试玩，不接付款；图片为压缩预览。</p>';
 }
 if(!info.open)info.showModal();
}
$('cards').onclick=e=>{const b=e.target.closest('[data-card]');if(b)openInfo(byId(b.dataset.card),false,b)};
$('viewPack').onclick=()=>openInfo();
$('previewFoil').onclick=()=>{const c=cards.find(x=>unlocked(x)&&rareCard(x))||cards.find(unlocked);if(c)openInfo(c,true);else openInfo(cards[0])};
$('infoBody').addEventListener('click',e=>{const item=e.target.closest('.pack-mini');if(item)openInfo(byId(item.dataset.card),false,item);});
function updatePlay(){
 $('play').textContent=phase==='table'&&opened.size<deck.length?'继续翻卡':'免费拆一包';
}
function resetTilt(el){
 if(!el)return;
 el.classList.remove('tracking');
 for(const [k,v] of Object.entries({'--rx':'0deg','--ry':'0deg','--lift':'0px','--shine':'0','--gx':'50%','--gy':'50%','--fx':'50%','--fy':'50%','--sweep':'112deg','--liftScale':'1'}))el.style.setProperty(k,v);
}
let raf=0, tiltPending=null;
function track(el,e){
 if(reduced.matches||document.documentElement.classList.contains('perf-lite')||(pocket.matches&&el.classList.contains('inspect-surface')))return;
 const rect=el.getBoundingClientRect();
 aim(el,(e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height);
}
function aim(el,x,y){
 if(reduced.matches)return;
 const clamp=v=>Math.max(0,Math.min(1,v));
 tiltPending={el,x:clamp(x),y:clamp(y)};
 if(!raf)raf=requestAnimationFrame(()=>{
  raf=0;
  const p=tiltPending;tiltPending=null;
  if(!p?.el.isConnected)return;
  const {el,x,y}=p;el.classList.add('tracking');
  for(const [k,v] of Object.entries({'--rx':(7-14*y)+'deg','--ry':(16*x-8)+'deg','--gx':(x*100)+'%','--gy':(y*100)+'%','--lift':'-3px','--shine':'.84','--fx':(x*86+7)+'%','--fy':(y*86+7)+'%','--sweep':(93+x*44-y*18)+'deg','--liftScale':'1.03'}))el.style.setProperty(k,v);
 });
}
function leave(el){if(tiltPending?.el===el)tiltPending=null;resetTilt(el)}
info.addEventListener('pointerdown',e=>{
 const el=e.target.closest('.inspect-surface');
 if(!el||el.closest('.flip-settling')||el.classList.contains('data-side')||!e.isPrimary||e.button!==0||e.target.closest('a,button,input,textarea,select'))return;
 inspectDrag={id:e.pointerId,el};
 track(el,e);
});
info.addEventListener('pointermove',e=>{
 const el=e.target.closest('.inspect-surface');
 if(el&&!el.classList.contains('data-side')&&!el.closest('.flip-dragging,.flip-settling')&&(e.pointerType==='mouse'||inspectDrag?.id===e.pointerId))track(el,e);
});
info.addEventListener('pointerout',e=>{
 const el=e.target.closest('.inspect-surface');
 if(el&&!el.contains(e.relatedTarget)&&inspectDrag?.el!==el)leave(el);
});
function endInspect(e){if(inspectDrag?.id===e.pointerId){leave(inspectDrag.el);inspectDrag=null}}
for(const name of ['pointerup','pointercancel','lostpointercapture'])info.addEventListener(name,endInspect);
info.addEventListener('close',()=>{clearDetailArt();viewerReturn=null;blankPress=null;stopMouseSweep();cancelGesture();inspectDrag=null;leave(info.querySelector('.inspect-surface'));info.classList.remove('card-view');setGlitchEdge(info,false);if(autoOpen)scheduleAuto(300);else if(show.open&&phase==='table')reelRun()});
info.addEventListener('keydown',e=>{
 const el=e.target.closest('.inspect-surface');
 const m={ArrowLeft:[.18,.5],ArrowRight:[.82,.5],ArrowUp:[.5,.18],ArrowDown:[.5,.82],Home:[.5,.5]}[e.key];
 if(el&&!el.classList.contains('data-side')&&m){e.preventDefault();aim(el,...m)}
});
info.addEventListener('focusout',e=>{if(e.target.matches('.inspect-surface'))leave(e.target)});
let memoryTicket=0, memoryURL='';
info.addEventListener('close',()=>{if(memoryURL){URL.revokeObjectURL(memoryURL);memoryURL=''}});

function drawKeepsake(canvas,c,img,stellar){
 const g=canvas.getContext('2d'),W=canvas.width,H=canvas.height;
 const stroke=(color,w,x,y,a,b)=>{g.strokeStyle=color;g.lineWidth=w;g.strokeRect(x,y,a,b)};
 const gold=g.createLinearGradient(0,0,W,H);
 gold.addColorStop(0,'#f8dfb0');gold.addColorStop(.46,'#b48468');gold.addColorStop(.73,'#ffe2ac');gold.addColorStop(1,'#986e88');
 const ink=g.createLinearGradient(0,0,W,H);
 ink.addColorStop(0,'#211328');ink.addColorStop(.54,'#351e36');ink.addColorStop(1,'#130f20');
 const face=(text,f,color,x,y)=>{g.font=f;g.fillStyle=color;g.textAlign='center';g.fillText(text,x,y)};
 const serif='"Noto Serif CJK SC","Songti SC","Microsoft YaHei",serif',sans='system-ui,sans-serif';
 g.fillStyle=ink;g.fillRect(0,0,W,H);
 g.strokeStyle=gold;g.lineWidth=2;g.strokeRect(26,27,W-52,H-54);
 stroke('#cc9e795e',1,36,37,W-72,H-74);
 for(const i of [0,1,2,3]){
  g.save();g.translate(i%2?W-43:43,i>1?H-44:44);g.scale(i%2?-1:1,i>1?-1:1);
  g.strokeStyle=gold;g.lineWidth=2;g.beginPath();g.moveTo(0,52);g.lineTo(0,20);g.quadraticCurveTo(0,0,20,0);g.lineTo(52,0);g.stroke();g.restore();
 }
 face('✦   F O X   T E A   R O O M   ✦','600 21px '+sans,'#ffdaa5',W/2,94);
 face(pool.id==='night'?'夜茶留影':'星柬留影','700 54px '+serif,'#fce5c4',W/2,162);
 const x=59,y=203,w=W-118,h=560;
 const zoom=Math.max(w/img.naturalWidth,h/img.naturalHeight);
 const iw=img.naturalWidth*zoom,ih=img.naturalHeight*zoom;
 g.save();g.beginPath();g.moveTo(x,y+44);g.quadraticCurveTo(x,y,x+44,y);g.lineTo(x+w-44,y);g.quadraticCurveTo(x+w,y,x+w,y+44);g.lineTo(x+w,y+h);g.lineTo(x,y+h);g.closePath();g.clip();
 g.drawImage(img,x+(w-iw)*.5,y+(h-ih)*.33,iw,ih);
 const veil=g.createLinearGradient(0,y+h-128,0,y+h);veil.addColorStop(0,'transparent');veil.addColorStop(1,'#21142baa');g.fillStyle=veil;g.fillRect(x,y+h-128,w,128);
 g.restore();g.strokeStyle=gold;g.lineWidth=2;g.stroke();
 face(c.name,'700 64px '+serif,'#ffebdb',W/2,851);
 face(stellar?'✧  星光留影  ·  试玩纪念':'星柬收藏季  ·  试玩纪念','600 24px '+serif,c.tone,W/2,904);
 face('S T A R S  A I    /    N I G H T   M A I L','600 18px '+sans,'#d8b8ca',W/2,963);
}
function showKeepsake(){
 if(phase!=='table'||opened.size!==deck.length)return;
 const el=$('infoBody');
 el.innerHTML='<div class="memory-head"><p class="tag">STAR MAIL / 试玩纪念</p><h2 id="infoTitle">留一张今晚的卡</h2><p>选一张你喜欢的，做成手机能保存的收藏留影。</p></div><div class="memory-picker" role="group" aria-label="选择纪念卡插画">'+deck.map((c,i)=>'<button type="button" data-memory="'+i+'" aria-label="'+c.name+'" aria-pressed="false">'+art(c)+glitch(c)+'</button>').join('')+'</div><div class="memory-preview"><canvas id="memoryArt" width="768" height="1024" hidden></canvas><img id="memoryImage" alt="夜茶留影预览" width="768" height="1024" hidden></div><div class="memory-actions"><a class="primary" id="memoryDownload" aria-disabled="true">保存 PNG</a><span id="memoryStatus" role="status"></span></div>';
 const canvas=$('memoryArt'), download=$('memoryDownload');
 const choose=async i=>{
  const c=deck[i];if(!c)return;
  const ticket=++memoryTicket;
  el.querySelectorAll('[data-memory]').forEach((b,n)=>b.setAttribute('aria-pressed',String(i===n)));
  download.removeAttribute('href');download.setAttribute('aria-disabled','true');
  $('memoryStatus').textContent='正在制作…';
  const img=new Image();
  try{
   img.src=c.src;await img.decode();
   if(ticket!==memoryTicket||!canvas.isConnected||!info.open)return;
   drawKeepsake(canvas,c,img,rareCard(c));
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
   if(ticket!==memoryTicket||!canvas.isConnected||!info.open)return;
   if(!blob)throw Error('PNG generation');
   const previous=memoryURL;memoryURL=URL.createObjectURL(blob);
   const picture=$('memoryImage');picture.src=memoryURL;picture.alt=c.name+' · 夜茶留影';picture.hidden=false;
   if(previous)URL.revokeObjectURL(previous);
   download.href=memoryURL;download.download='夜茶留影_'+c.name+'.png';download.setAttribute('aria-disabled','false');
   $('memoryStatus').textContent='也可长按图片保存';
  }catch{if(ticket===memoryTicket&&canvas.isConnected)$('memoryStatus').textContent='没能生成，试试另一张。'}
 };
 el.querySelector('.memory-picker').onclick=e=>{const b=e.target.closest('[data-memory]');if(b)choose(Number(b.dataset.memory))};
 info.showModal();
 const fav=deck.findIndex(c=>c.id===favorite);choose(fav===-1?Math.max(0,deck.findIndex(rareCard)):fav);
}
function packStart(){
 stopAuto();stopMouseSweep();resetReel(0);resetPackLoad();
 clearTimeout(dealTimer);effectTimers.forEach(clearTimeout);effectTimers=[];cancelGesture();endRare();blockUntil=0;viewIndex=0;
 scene.classList.remove('pack-complete','board','fresh-pack');deck=StarsDraw.draw(cards,8);scene.dataset.packRank=deck.some(c=>c.tier==='legendary')?'legendary':deck.some(c=>c.tier==='rare')?'rare':'normal';scene.style.setProperty('--card-count',deck.length);scene.classList.add('sealed');
 foil=deck.findIndex(rareCard);opened=new Set();phase='sealed';tear=null;touch=null;live.textContent='';
 scene.innerHTML='<div class="scene-idle" aria-hidden="true"><i></i><i></i><i></i></div><div class="salon-heading"><p class="salon-eyebrow">'+pool.edition+'</p><h2 id="stageTitle">拆封'+pool.name+'</h2></div><div class="pack-plinth"><span class="pack-orbit pack-orbit-outer" aria-hidden="true"></span><span class="pack-orbit pack-orbit-inner" aria-hidden="true"></span><span class="pack-side pack-side-left" aria-hidden="true">STARS ARCHIVE<i></i>SEALED COLLECTION</span><span class="pack-side pack-side-right" aria-hidden="true">VIRTUAL EDITION<i></i>'+String(deck.length).padStart(2,'0')+' CARDS</span><button class="pack-tear" type="button" data-action="rip" disabled aria-label="拆开'+deck.length+'张卡的卡包"><span class="pack-cards" aria-hidden="true"><i></i><i></i><i></i></span><span class="pack-skin"><span class="pack-keyvisual"><img src="'+escapeHTML(pool.cover)+'" alt=""></span><span class="pack-metal"></span><span class="pack-emblem">✦ <small>STAR MAIL</small></span><span class="pack-label"><b>'+escapeHTML(pool.name)+'</b><small>'+deck.length+' ILLUSTRATED CARDS</small><i>STARS AI · COLLECTION</i></span><span class="pack-crimp"></span></span><span class="pack-seam" aria-hidden="true"></span><span class="pack-omen" aria-hidden="true"></span><span class="pack-cap"><span class="pack-cap-text">✦ &nbsp; OPEN / 撕开</span><span class="pack-rip-icon" aria-hidden="true">›››</span></span><span class="pack-rip-meter" aria-hidden="true"><i></i></span></button></div><footer class="seal-footer"><p class="seal-instruction"><span aria-hidden="true">‹</span> 按住封口向右撕开 <span aria-hidden="true">›››</span></p><div class="pack-load" aria-label="卡图预加载"><progress id="packLoadProgress" max="'+deck.length+'" value="0"></progress><p id="packLoadStatus" role="status">正在预加载卡图 0/'+deck.length+'</p><button id="packLoadRetry" type="button" class="ghost" data-action="retry-load" hidden>重试图片加载</button><button id="packDiag" type="button" class="ghost" data-action="diagnostics" hidden>查看故障诊断</button></div><button type="button" class="primary one-click-open" data-action="oneclick" disabled>✦ 一键开包</button></footer>';
 preparePack();
}
function restorePack(){
 resetPackLoad();phase='restoring';scene.className='scene sealed';scene.style.setProperty('--card-count',deck.length);
 scene.innerHTML='<div class="scene-idle" aria-hidden="true"><i></i><i></i><i></i></div><div class="salon-heading"><p class="salon-eyebrow">RESUME COLLECTION</p><h2 id="stageTitle">正在恢复 '+escapeHTML(pool.name)+'</h2></div><div class="resume-mark" aria-hidden="true">✦</div><footer class="seal-footer"><div class="pack-load"><progress id="packLoadProgress" max="'+deck.length+'" value="0"></progress><p id="packLoadStatus" role="status">正在恢复卡图…</p><button id="packLoadRetry" type="button" class="ghost" data-action="retry-load" hidden>重试图片加载</button><button id="packDiag" type="button" class="ghost" data-action="diagnostics" hidden>查看故障诊断</button></div><p class="seal-instruction">保留已翻开的 '+opened.size+' 张卡，不重新抽取。</p></footer>';
 preparePack();
}
function rip(skip=false){
 if(phase!=='sealed'||!packReady)return;
 phase='dealing';tear=null;
 if(!skip)soundOf('rip');
 const b=scene.querySelector('.pack-tear');
 b?.classList.replace('pulling','opening');b?.classList.add('opening');
 scene.dispatchEvent(new CustomEvent('pack-rip',{detail:{tile:b}}));
 const skipButton=scene.querySelector('[data-action="oneclick"]');if(skipButton){skipButton.dataset.action='skip';skipButton.textContent='点击跳过铺牌等待';skipButton.classList.remove('one-click-open');}
 if(skip||reduced.matches)deal(skip);else dealTimer=setTimeout(()=>deal(false),1150);
}
function deal(immediate){
 sweepPoint=null;
 clearTimeout(dealTimer);
 const fresh=phase==='dealing';scene.dataset.packRank=deck.some(c=>c.tier==='legendary')?'legendary':deck.some(c=>c.tier==='rare')?'rare':'normal';phase='table';scene.classList.replace('sealed','board');scene.classList.toggle('fresh-pack',fresh&&!immediate&&!reduced.matches);if(fresh&&!immediate&&!reduced.matches)effectTimers.push(setTimeout(()=>scene.classList.remove('fresh-pack'),1550));
 scene.innerHTML='<div class="scene-idle" aria-hidden="true"><i></i><i></i><i></i></div><div class="salon-heading"><p class="salon-eyebrow">'+pool.edition+'</p><h2 id="stageTitle" tabindex="-1">'+pool.name+'</h2></div><div class="rail" aria-label="卡牌手势区"><div class="salon-runway" aria-hidden="true"></div><div class="reel-focus" aria-hidden="true"><i></i><i></i></div><div class="reel-boundary reel-first" aria-hidden="true"><small>START · 01</small><b>已到首张</b><span>向右拖动，从未翻牌开始</span></div><div class="reel-end-zone" aria-hidden="true"><span>拖至此处<br>补齐剩余牌</span></div><div class="reel-boundary reel-last" aria-hidden="true"><small>END · '+String(deck.length).padStart(2,'0')+' </small><b>已到末张</b><span>可点击编号回看</span></div><div class="table">'+deck.map((c,i)=>'<div class="slot" style="--i:'+i+';--dx:'+(((deck.length-1)/2-i)*21)+'px;--angle:'+((i-(deck.length-1)/2)*3)+'deg;'+(immediate?'animation:none;':'')+'"><button type="button" aria-label="翻开第 '+(i+1)+' 张'+(rareCard(c)?'，'+rarity(c)+'卡背':'')+'" class="tile back-tier-'+(c.tier||'normal')+'" data-i="'+i+'" style="--tone:'+c.tone+';'+ratioAttr(c)+'"><span class="tilt"><span class="flipper"><span class="face back" aria-hidden="true">'+(rareCard(c)?'<span class="back-rarity"><i></i><b>'+(c.tier==='legendary'?'SSR':'SR')+'</b></span>':'')+'</span><span class="face front" aria-hidden="true">'+art(c)+glitch(c)+(rareCard(c)?finish:'')+'<span class="card-index">'+String(cards.indexOf(c)+1).padStart(2,'0')+'</span><span class="face-copy">'+(rareCard(c)||c.obfuscated?'<small>'+rarity(c)+'</small>':'')+'<strong>'+c.name+'</strong></span></span></span></span></button></div>').join('')+'</div></div><footer class="table-foot"><div class="draw-status"><div class="draw-progress"><span class="draw-label">已翻开</span><span id="counter">00 <small>/ '+String(deck.length).padStart(2,'0')+'</small></span></div><div class="draw-pips" aria-label="卡包揭晓进度">'+deck.map((_,i)=>'<span class="draw-pip" data-pip="'+i+'" aria-hidden="true"></span>').join('')+'</div><div class="reel-steps" role="group" aria-label="卡位导航">'+deck.map((_,i)=>'<button type="button" class="reel-step" data-action="jump" data-jump="'+i+'" aria-label="第 '+(i+1)+' 张">'+String(i+1).padStart(2,'0')+'</button>').join('')+'</div></div><div class="draw-guide"><div class="reel-status"><b id="reelPosition"></b><span id="reelRemaining"></span></div><p id="hint">'+(pocket.matches?'右拖连续翻牌 · 左拖浏览 · 松手暂停':'滚轮或鼠标移动选卡 · 按住向右拖到底补齐未翻牌')+'</p><span class="hold-caption" aria-hidden="true">连翻中 · 松手暂停</span><div class="gesture-track" aria-hidden="true"><span></span><i></i></div><div class="small-row review" hidden><button type="button" class="ghost" data-action="prev" aria-label="回看上一张">‹</button><span id="reviewIndex"></span><button type="button" class="ghost" data-action="next" aria-label="回看下一张">›</button></div></div><div class="small-row" id="tableActions"><button type="button" class="primary" data-action="advance">翻下一张 <span aria-hidden="true">✧</span></button><button type="button" class="ghost" data-action="auto">一键翻完</button></div></footer><div class="rare-scene" hidden aria-hidden="true"></div>';
 for(const i of opened){const b=scene.querySelector('[data-i="'+i+'"]');b.classList.add('revealed');if(rareCard(deck[i]))b.classList.add('foil',deck[i].tier);b.setAttribute('aria-label','查看插画：'+deck[i].name+'，'+rarity(deck[i]))}watchPackArt(scene);resetReel(fresh&&!pocket.matches?0:viewIndex);reelSlots=[...scene.querySelectorAll('.slot')];paintReel();updateBoard();$('stageTitle').focus({preventScroll:true});updatePlay();
 live.textContent='已铺开 '+deck.length+' 张卡。'+(pocket.matches?'向右连续拖动翻牌，左拖浏览。':'滚轮向下看下一张，向上看上一张。按住鼠标向右拖过卡背翻开。');
 if(autoOpen){setAutoUI();scheduleAuto(immediate||reduced.matches?220:1570)}
}
const reelClamp=x=>Math.max(0,Math.min(Math.max(0,deck.length-1),x));
// Desktop is a finite arc. Only the separate mobile card strip wraps.
function reelOffset(i,pos){return i-pos}
const nextUnopened=()=>deck.findIndex((_,i)=>!opened.has(i));
const reelNumber=i=>String(i+1).padStart(2,'0');
function updateReelHUD(){
 const rail=scene.querySelector('.rail'),n=nextUnopened(),focus=Math.round(reelPos);
 if(!rail)return;
 const pos=scene.querySelector('#reelPosition'),remaining=scene.querySelector('#reelRemaining');
 if(pos){const v=reelNumber(focus)+' / '+String(deck.length).padStart(2,'0');if(pos.textContent!==v)pos.textContent=v}
 if(remaining){const v=n<0?'全部已翻开':'待翻 '+(deck.length-opened.size)+' 张 · 下一张 '+reelNumber(n);if(remaining.textContent!==v)remaining.textContent=v}
 rail.classList.toggle('at-reel-start',focus===0);
 rail.classList.toggle('at-reel-end',focus===deck.length-1);
 for(const step of scene.querySelectorAll('.reel-step')){
  const i=Number(step.dataset.jump),selected=i===focus,done=opened.has(i);
  step.classList.toggle('is-focused',selected);step.classList.toggle('is-open',done);step.classList.toggle('is-pending',i===n);
  if(selected){if(step.getAttribute('aria-current')!=='true')step.setAttribute('aria-current','true')}else step.removeAttribute('aria-current');
  const label='第 '+(i+1)+' 张，'+(done?'已翻开':'未翻开')+(selected?'，当前居中':'');
  if(step.getAttribute('aria-label')!==label)step.setAttribute('aria-label',label);
 }
}
function resetReel(i=0){
 cancelAnimationFrame(mobileFrame);mobileFrame=0;mobileLast=0;mobilePos=mobileTarget=i;
 clearTimeout(reelWheelTimer);reelWheelTimer=0;reelWheelAnchor=null;
 cancelAnimationFrame(reelFrame);reelFrame=0;reelLast=0;reelVelocity=0;reelPos=reelTarget=reelClamp(i);reelSlots=[];
}
function paintReel(){
 if(pocket.matches)return;
 const focus=Math.round(reelPos);
 for(let i=0;i<reelSlots.length;i++){
  const slot=reelSlots[i],d=reelOffset(i,reelPos),dist=Math.abs(d),a=Math.min(1.57,dist*.425),depth=1-Math.cos(a);
  const x=50+Math.sign(d)*49*Math.sin(a);
  slot.style.setProperty('--reel-x',(x-50)+'vw');
  slot.style.setProperty('--reel-y',(-7*depth)+'dvh');
  slot.style.setProperty('--arc-scale',String(1-.41*depth));
  slot.style.setProperty('--arc-turn',(Math.sign(d)*Math.min(43,dist*11))+'deg');
  slot.style.setProperty('--arc-blur',(Math.round(Math.min(3,Math.pow(dist/3.6,1.7)*3)*4)/4)+'px');
  slot.style.setProperty('--arc-light',String(Math.round((1-Math.min(.30,dist*.081))*50)/50));
  slot.style.setProperty('--arc-z',String(40-Math.round(dist*7)));
  slot.style.setProperty('--arc-opacity',String(dist>3.45?Math.max(0,(3.95-dist)/.5):1));
  slot.classList.toggle('reel-center',i===focus);
  slot.classList.toggle('reel-back',dist>=3.94);
 }
 const rail=scene.querySelector('.rail');if(rail&&rail.dataset.focus!==String(focus)){rail.dataset.focus=String(focus);updateReelHUD()}
}
function reelTick(now){
 reelFrame=0;
 if(pocket.matches||!show.open||phase!=='table'||info.open){reelLast=0;reelVelocity=0;return}
 const dt=reelLast?Math.min(45,now-reelLast):16;reelLast=now;
 if(reelVelocity&&!mouseSweep&&!autoOpen&&!rareActive()){
  reelTarget=reelClamp(reelTarget+reelVelocity*dt/1000);
  if((reelTarget===0&&reelVelocity<0)||(reelTarget===deck.length-1&&reelVelocity>0))reelVelocity=0;
 }
 const amount=reduced.matches?1:1-Math.exp(-dt/75);
 reelPos+=(reelTarget-reelPos)*amount;
 if(Math.abs(reelTarget-reelPos)<.008)reelPos=reelTarget;
 paintReel();
 if(reelVelocity||reelPos!==reelTarget){reelFrame=requestAnimationFrame(reelTick)}else reelLast=0;
}
function reelRun(){if(!reelFrame&&!pocket.matches)reelFrame=requestAnimationFrame(reelTick)}
function reelFocus(i){clearTimeout(reelWheelTimer);reelWheelTimer=0;reelVelocity=0;reelTarget=reelClamp(i);reelRun()}
function reelStop(snap=true){clearTimeout(reelWheelTimer);reelWheelTimer=0;reelVelocity=0;if(snap)reelTarget=Math.round(reelTarget);reelRun()}
// V31: wheel/trackpad browse only, with a finite track and eased snap to a card.
function reelWheel(e){
 if(pocket.matches||!show.open||phase!=='table'||scene.classList.contains('fresh-pack')||mouseSweep||drag||info.open||autoOpen||rareActive()||e.ctrlKey||e.metaKey||e.buttons)return;
 const raw=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
 if(!raw||!Number.isFinite(raw))return;
 e.preventDefault();
 if(!reelWheelAnchor)reelTarget=Math.round(reelPos);
 reelWheelAnchor={x:e.clientX,y:e.clientY};reelVelocity=0;
 // Pixel deltas accommodate precision trackpads; line/page deltas accommodate notched mice.
 const step=raw*(e.deltaMode===1?1/3:e.deltaMode===2?1:1/100);
 reelTarget=reelClamp(reelTarget+Math.max(-3,Math.min(3,step)));
 clearTimeout(reelWheelTimer);
 reelWheelTimer=setTimeout(()=>{reelWheelTimer=0;reelTarget=reelClamp(Math.round(reelTarget));reelRun()},145);
 reelRun();
}
function reelHover(e){
 if(pocket.matches||phase!=='table'||scene.classList.contains('fresh-pack')||mouseSweep||info.open||autoOpen||rareActive()||e.buttons)return;
 // A stationary pointer near an edge must not override the wheel-selected card.
 if(reelWheelAnchor){
  if(Math.hypot(e.clientX-reelWheelAnchor.x,e.clientY-reelWheelAnchor.y)<14)return;
  reelWheelAnchor=null;reelStop();
 }
 const rail=e.target.closest('.rail');
 if(!rail){if(reelVelocity)reelStop();return}
 const r=rail.getBoundingClientRect(),x=(e.clientX-r.left)/Math.max(1,r.width)*2-1,abs=Math.abs(x);
 if(abs<.20){if(reelVelocity)reelStop();return}
 reelVelocity=Math.sign(x)*Math.min(6.2,Math.pow((abs-.20)/.80,1.35)*6.2);reelRun();
}
// A separate cyclic, fractional-position reel for narrow screens. Only the
// nearest few slots are rendered; position/scale/opacity are compositor changes.
const mobileWrap=i=>deck.length?((i%deck.length)+deck.length)%deck.length:0;
function mobileOffset(i,pos){const n=deck.length;if(!n)return 0;return ((i-pos+n*.5)%n+n)%n-n*.5}
function paintMobileReel(){
 if(!pocket.matches||!deck.length)return;
 const rail=scene.querySelector('.rail');if(!rail)return;
 rail.classList.add('mobile-reel');
 for(let i=0;i<reelSlots.length;i++){
  const slot=reelSlots[i],d=mobileOffset(i,mobilePos),a=Math.abs(d),visible=a<1.68;
  slot.classList.toggle('mobile-present',visible);
  if(!visible)continue;
  slot.style.setProperty('--mobile-track-x',(d*46)+'vw');
  slot.style.setProperty('--mobile-track-scale',String(1-.25*Math.min(1,a)));
  slot.style.setProperty('--mobile-track-opacity',String(Math.max(0,1-.52*Math.min(1,a)-Math.max(0,a-1)*.72)));
  slot.style.setProperty('--mobile-track-z',String(20-Math.round(a*8)));
 }
}
function mobileTick(now){
 mobileFrame=0;
 if(!pocket.matches||!show.open||phase!=='table'||info.open){mobileLast=0;return}
 const dt=mobileLast?Math.min(45,now-mobileLast):16;mobileLast=now;
 const following=drag?.mobile&&drag.armed;
 mobilePos+=(mobileTarget-mobilePos)*(reduced.matches?1:1-Math.exp(-dt/(following?24:65)));
 if(Math.abs(mobileTarget-mobilePos)<.005)mobilePos=mobileTarget;
 paintMobileReel();
 if(mobilePos!==mobileTarget)mobileFrame=requestAnimationFrame(mobileTick);else mobileLast=0;
}
function mobileRun(){if(!mobileFrame&&pocket.matches&&show.open&&phase==='table')mobileFrame=requestAnimationFrame(mobileTick)}
function mobileFocus(i){
 if(!pocket.matches||!deck.length)return;
 mobileTarget=mobileTarget+mobileOffset(i,mobileTarget);
 mobileRun();
}
function syncView(){
 if(phase!=='table')return;
 const n=deck.findIndex((_,i)=>!opened.has(i));
 scene.querySelectorAll('.tile').forEach((b,i)=>{
  const slot=b.parentElement;
  let offset=i-viewIndex;if(deck.length>2){if(offset===deck.length-1)offset=-1;else if(offset===1-deck.length)offset=1;}
  slot.style.setProperty('--mobile-x',(50+offset*46)+'%');
  slot.style.setProperty('--mobile-deal-x',(-offset*46)+'vw');
  slot.style.setProperty('--mobile-turn',(offset*-24)+'deg');
  slot.classList.toggle('arc-near',Math.abs(offset)===1);
  slot.classList.toggle('in-view',i===viewIndex);
  b.classList.toggle('on-deck',i===n);
  const pip=scene.querySelector('[data-pip="'+i+'"]');
  pip?.classList.toggle('pip-open',opened.has(i));
  pip?.classList.toggle('pip-foil',rareCard(deck[i])&&opened.has(i));
  pip?.classList.toggle('pip-current',opened.size===deck.length?pocket.matches&&i===viewIndex:i===n);
  b.tabIndex=pocket.matches&&i!==viewIndex?-1:0;
  if(pocket.matches&&i!==viewIndex)slot.setAttribute('aria-hidden','true');else slot.removeAttribute('aria-hidden');
 });
 const prev=scene.querySelector('[data-action="prev"]'),next=scene.querySelector('[data-action="next"]');
 if($('reviewIndex'))$('reviewIndex').textContent=String(viewIndex+1).padStart(2,'0')+' / '+String(deck.length).padStart(2,'0');
 if(prev&&next){prev.disabled=deck.length<=1||(!pocket.matches&&viewIndex===0);next.disabled=deck.length<=1||(!pocket.matches&&viewIndex===deck.length-1)}
 setGlitchEdge(show,Boolean(opened.has(viewIndex)&&deck[viewIndex]?.obfuscated));
 if(pocket.matches){if(!(drag?.mobile&&drag.mode==='browse'))mobileFocus(viewIndex);paintMobileReel()}
 updateReelHUD();
}
pocket.addEventListener('change',()=>{cancelGesture();stopMouseSweep();mobilePos=mobileTarget=viewIndex;clearTimeout(reelWheelTimer);reelWheelTimer=0;reelWheelAnchor=null;reelSlots=[...scene.querySelectorAll('.slot')];reelPos=reelTarget=viewIndex;paintReel();syncView();if(phase==='table'&&$('hint'))$('hint').textContent=opened.size===deck.length?(pocket.matches?'左右滑动循环回看 · 轻点看原图':'滚轮、鼠标移动或点编号回看 · 点击中央牌看原图'):(pocket.matches?'右拖连续翻牌 · 左拖浏览 · 松手暂停':'滚轮或鼠标移动选卡 · 按住向右拖到底补齐未翻牌')});
function updateBoard(){
 if(phase!=='table')return;
 $('counter').innerHTML=String(opened.size).padStart(2,'0')+' <small>/ '+String(deck.length).padStart(2,'0')+'</small>';
 if(opened.size===deck.length){
  const focus=$('tableActions').contains(document.activeElement);
  $('stageTitle').textContent=pool.id==='night'?'夜茶留影':'收藏留影';
  $('hint').textContent=pocket.matches?'左右滑动循环回看 · 轻点看原图':'滚轮、鼠标移动或点编号回看 · 点击中央牌看原图';
  scene.classList.add('pack-complete');
  $('tableActions').innerHTML='<button type="button" class="primary" data-action="keepsake">做张纪念卡</button><button type="button" class="ghost" data-action="collection">收藏册</button><button type="button" class="ghost" data-action="replay">再拆一包</button>';
  scene.querySelector('.review').hidden=false;
  if(focus)scene.querySelector('[data-action="keepsake"]').focus({preventScroll:true});
 }
 syncView();updatePlay();
}
function endRare(){
 endGlitch(false);
 clearTimeout(revealCue);clearTimeout(rareTimer);cancelAnimationFrame(fxFrame);
 if(settleRare){const complete=settleRare;settleRare=null;complete(false)}
 const layer=scene.querySelector('.rare-scene');
 if(layer){layer.hidden=true;layer.setAttribute('aria-hidden','true');layer.replaceChildren();layer.classList.remove('lit')}
}
function drawStars(canvas,duration){
 if(reduced.matches||!canvas)return;
 const ctx=canvas.getContext('2d');if(!ctx)return;
 const W=canvas.clientWidth,H=canvas.clientHeight;if(!W||!H)return;
 const d=Math.min(window.devicePixelRatio||1,1.6);
 canvas.width=W*d;canvas.height=H*d;ctx.scale(d,d);
 const r=Math.min(W,H), midX=W/2,midY=H*.47, seed=i=>((Math.sin(i*127.1+7.7)*43758.5453)%1+1)%1;
 const points=Array.from({length:W<560?40:70},(_,i)=>[seed(i),seed(i+90),seed(i+260)]);
 const start=performance.now();
 const sw=(x,y,n)=>{ctx.beginPath();ctx.moveTo(x-n,y);ctx.lineTo(x+n,y);ctx.moveTo(x,y-n);ctx.lineTo(x,y+n);ctx.stroke()};
 const tick=now=>{
  if(!canvas.isConnected||now-start>duration)return;
  const t=(now-start)/1000;
  ctx.clearRect(0,0,W,H);ctx.lineWidth=1;ctx.strokeStyle='#fff1bc';
  points.forEach(([a,b,c],i)=>{
   const z=a*Math.PI*2+t*(.45+b)*.7;
   const gather=Math.max(0,1-t/.86), burst=Math.max(0,t-.86);
   const radius=(.15+c*.49)*r*(.34+gather*.72+burst*.89);
   const x=midX+Math.cos(z)*radius*1.74,y=midY+Math.sin(z)*radius*.94;
   ctx.globalAlpha=Math.min(.82,(.18+b*.62)*Math.min(1,t*5)*Math.min(1,(duration/1000-t)*2.8));
   if(i%7===0)sw(x,y,1.7+c*2.7);
   else{ctx.fillStyle=i%3?'#f9de99':'#e6b9f0';ctx.fillRect(x,y,.8+c*1.9,.8+c*1.9)}
  });
  ctx.globalAlpha=1;
  fxFrame=requestAnimationFrame(tick);
 };
 fxFrame=requestAnimationFrame(tick);
}
function playRare(c,onReveal){
 const layer=scene.querySelector('.rare-scene'), quiet=reduced.matches,legend=c.tier==='legendary';
 const duration=quiet?920:(legend?LEGEND_TIME:STAR_TIME),cue=quiet?150:(legend?LEGEND_REVEAL:STAR_REVEAL);
 settleRare=onReveal;
 layer.style.setProperty('--star-duration',duration+'ms');
 layer.style.setProperty('--tone',c.tone);layer.style.setProperty('--reveal-delay',cue+'ms');
 layer.classList.toggle('legend-reveal',legend);layer.innerHTML='<span class="rare-art-field" aria-hidden="true">'+art(c)+'</span><span class="legend-gate"></span><span class="legend-rays"></span><span class="rare-halo"></span><span class="rare-prism"></span><canvas></canvas><span class="rare-ring"></span><span class="omen"><i>'+(legend?'✧':'☾')+'</i><b>'+(legend?'星门开启':'星光苏醒')+'</b><small>'+(legend?'STELLAR LEGEND':'SPECIAL REVEAL')+'</small></span><span class="rare-wide" style="'+ratioAttr(c)+'" hidden><span class="rare-window">'+art(c)+'<span class="rare-caption"><b>'+rarity(c)+' · 收藏演出</b><strong>'+c.name+'</strong></span></span></span>';
 layer.classList.toggle('portrait-rare',Boolean(c.width&&c.height&&c.height>c.width));layer.hidden=false;layer.setAttribute('aria-hidden','false');watchPackArt(layer);
 const skip=document.createElement('button');skip.type='button';skip.className='rare-skip';skip.setAttribute('aria-label','跳过稀有演出，查看大图');skip.innerHTML='<span>点击跳过演出</span>';layer.append(skip);
 soundOf('omen');if(!pocket.matches&&!matchMedia('(pointer: coarse)').matches&&!document.documentElement.classList.contains('perf-lite'))drawStars(layer.querySelector('canvas'),duration);
 revealCue=setTimeout(()=>{
  const complete=settleRare;settleRare=null;
  layer.classList.add('lit');layer.querySelector('.rare-wide').hidden=false;
  complete?.(true);
 },cue);
 const finishRare=()=>{
  if(layer.hidden)return;
  if($('perfDiagnostics').open){$('perfDiagnostics').addEventListener('close',finishRare,{once:true});return}
  const wide=layer.querySelector('.rare-wide'),origin=wide&&!wide.hidden?wide.getBoundingClientRect():scene.querySelector('.tile[data-i="'+deck.indexOf(c)+'"]')?.getBoundingClientRect();
  endRare();blockUntil=0;cancelGesture();stopMouseSweep();
  if(show.open&&phase==='table'&&unlocked(c)&&!info.open){live.textContent=rarity(c)+'已获得。关闭大图后继续翻卡。';openInfo(c,false,origin)}
 };
 skip.addEventListener('click',e=>{e.stopPropagation();finishRare()});
 rareTimer=setTimeout(finishRare,duration);
}
function setGlitchEdge(host,enabled){
 const old=host.querySelector(':scope > .err-screen-edge');
 if(!enabled){old?.remove();return}
 if(old)return;
 const layer=document.createElement('div');layer.className='err-screen-edge';layer.setAttribute('aria-hidden','true');
 layer.innerHTML='<i class="err-edge-top"></i><i class="err-edge-right"></i><i class="err-edge-bottom"></i><i class="err-edge-left"></i><span class="err-corner err-tl"></span><span class="err-corner err-tr"></span><span class="err-corner err-bl"></span><span class="err-corner err-br"></span>';
 host.append(layer);
}
function endGlitch(resume=true){
 clearTimeout(glitchTimer);glitchTimer=0;
 const active=scene.classList.contains('glitch-active');
 scene.classList.remove('glitch-active');show.querySelector(':scope > .err-fullscreen')?.remove();
 scene.querySelectorAll('.glitch-reveal').forEach(b=>b.classList.remove('glitch-reveal'));
 if(!resume)setGlitchEdge(show,false);
 if(active){blockUntil=0;if(resume&&autoOpen&&show.open)scheduleAuto(180)}
}
function playGlitch(b,c){
 stopMouseSweep();cancelGesture();clearTimeout(autoTimer);autoTimer=0;
 const duration=reduced.matches?450:2550;
 blockUntil=performance.now()+duration;
 scene.classList.add('glitch-active');b.classList.add('glitch-reveal');setGlitchEdge(show,true);
 const notice=document.createElement('button');notice.type='button';notice.className='err-fullscreen';
 notice.style.setProperty('--err-art','url("'+renderSrc(c)+'")');notice.style.setProperty('--err-r',artRatio(c));
 notice.setAttribute('aria-label','故障混淆卡揭晓，点击跳过特效');
 notice.innerHTML='<span class="err-wipe" aria-hidden="true"><span class="err-background"></span><span class="err-grid"></span><span class="err-bars"><i></i><i></i><i></i></span></span><span class="err-presentation"><span class="err-kicker">SYSTEM / SIGNAL CORRUPTED</span><span class="err-artframe">'+art(c,'')+glitch(c)+'</span><strong>数据损坏</strong><span class="err-label">ERR · 故障混淆卡</span><small>点击跳过</small></span><span class="err-sweep" aria-hidden="true"></span>';
 notice.addEventListener('click',e=>{e.stopPropagation();endGlitch(true)});
 show.append(notice);watchPackArt(notice);soundOf('glitch');live.textContent='故障混淆卡揭晓。点击可跳过特效。';
 glitchTimer=setTimeout(()=>endGlitch(true),duration);
}
function rareActive(){return scene.classList.contains('glitch-active')||!!scene.querySelector('.rare-scene:not([hidden])')}
function reveal(i,sweep=false){
 if(phase!=='table'||$('perfDiagnostics').open||opened.has(i)||!deck[i]||rareActive()||(!sweep&&performance.now()<blockUntil))return false;
 const b=scene.querySelector('[data-i="'+i+'"]'),c=deck[i],rare=rareCard(c),legend=c.tier==='legendary';
 const restoreFocus=pocket.matches&&document.activeElement?.matches('.tile');
 viewIndex=i;if(!pocket.matches)reelFocus(i);syncView();
 blockUntil=performance.now()+(rare?(reduced.matches?920:(legend?LEGEND_TIME:STAR_TIME)):(reduced.matches?120:FLIP_LOCK));
 function showFace(audible){
  scene.dispatchEvent(new CustomEvent('card-reveal',{detail:{tile:b,rare}}));
  opened.add(i);owned[c.id]=Math.min((owned[c.id]||0)+1,Number.MAX_SAFE_INTEGER);
  const flat=pocket.matches||matchMedia('(pointer: coarse)').matches;
  if(flat&&!reduced.matches){b.classList.add('flat-turn-back');effectTimers.push(setTimeout(()=>b.classList.remove('flat-turn-back'),175))}
  b.classList.add('revealed','turn-now');if(sweep&&!rare)b.classList.add('sweep-turn');b.parentElement.classList.add('just-turned');
  effectTimers.push(setTimeout(()=>b.parentElement.classList.remove('just-turned'),510));
  if(rare){b.classList.add('foil',c.tier);foils.add(c.id);keep(foilKey,JSON.stringify([...foils]))}
  b.setAttribute('aria-label','查看插画：'+c.name+'，'+rarity(c));
  effectTimers.push(setTimeout(()=>b.classList.remove('turn-now','sweep-turn','flat-turn-back'),625));
  keep(key,JSON.stringify(owned));if(audible)soundOf(rare?'foil':'flip');
  live.textContent=(rare?rarity(c)+'：':'翻开：')+c.name+'。已揭晓 '+opened.size+' / '+deck.length+'。';
  updateBoard();
  if(restoreFocus&&show.open)b.focus({preventScroll:true});
 }
 if(rare){stopMouseSweep();cancelGesture();live.textContent=rarity(c)+'演出，暂停翻牌。';playRare(c,showFace)}
 else{showFace(true);if(c.obfuscated)playGlitch(b,c)}
 return true;
}
function stopMouseSweep(){
 const g=mouseSweep;mouseSweep=null;sweepPoint=null;
 if(g){g.el.classList.remove('mouse-swiping');scene.style.setProperty('--drag','0');if(g.armed){eatClickUntil=performance.now()+250;reelStop();}
  try{if(g.el.hasPointerCapture(g.id))g.el.releasePointerCapture(g.id)}catch{}}
}
function sweepMove(e,final=false){
 const g=mouseSweep;
 if(!g||e.pointerId!==g.id||pocket.matches||e.pointerType!=='mouse'||(!final&&!(e.buttons&1))||phase!=='table'||opened.size>=deck.length||info.open||!show.open||rareActive()){if(g)stopMouseSweep();return}
 const dx=e.clientX-g.x,dy=e.clientY-g.y;
 if(!g.armed){
  if(dx<8||dx<Math.abs(dy)*1.15)return;
  g.armed=true;g.el.classList.add('mouse-swiping');
  try{g.el.setPointerCapture(e.pointerId)}catch{}
  g.frontier=g.start-1;reelFocus(g.start);
 }
 const r=g.el.getBoundingClientRect(),edge=r.right-Math.max(24,r.width*.085);
 const span=Math.max(8,edge-g.x),progress=e.clientX>=edge?1:Math.max(0,Math.min(1,dx/span));
 const target=reelClamp(g.start+progress*(deck.length-1-g.start));
 scene.style.setProperty('--drag',String(progress));
 if(target<g.lastTarget)return;
 g.lastTarget=target;
 // Reveal the crossed logical indices, never hit-test moving card rectangles.
 const end=Math.min(deck.length-1,Math.floor(target+.14));readyAudio();
 for(let i=g.frontier+1;i<=end;i++){
  g.frontier=i;
  if(opened.has(i))continue;
  if(reveal(i,true)&&(rareCard(deck[i])||deck[i].obfuscated))return;
 }
 if(mouseSweep===g){reelTarget=opened.size===deck.length?viewIndex:target;reelVelocity=0;reelRun()}
}
function reviewMove(delta){if(!deck.length)return;viewIndex=pocket.matches?(viewIndex+delta+deck.length)%deck.length:reelClamp(Math.round(reelPos)+delta);if(!pocket.matches)reelFocus(viewIndex);syncView()}
function mobileAdvance(fast=false){if(!deck.length)return false;for(let k=0;k<deck.length;k++){const i=(viewIndex+k)%deck.length;if(!opened.has(i))return reveal(i,fast)}return false}
function mobileDragStart(e,rail){
 const width=rail.getBoundingClientRect().width||innerWidth;
 return {mobile:true,id:e.pointerId,x:e.clientX,y:e.clientY,el:rail,armed:false,mode:'',base:mobileTarget,threshold:Math.min(30,Math.max(20,width*.065)),stride:Math.min(76,Math.max(48,width*.16)),distance:0,requested:0,distanceDone:0,nextAt:0,lastMove:performance.now(),review:opened.size===deck.length};
}
function mobileFlipPump(g){
 clearTimeout(holdTimer);holdTimer=0;
 if(drag!==g||!g.armed||g.mode!=='flip'||!show.open||phase!=='table'||info.open||$('perfDiagnostics').open||rareActive()||opened.size>=deck.length)return;
 if(g.distance<g.threshold)return;
 const now=performance.now();
 // Every crossed distance threshold is committed during the gesture itself.
 // No queued flips survive pointerup; a fast swipe cannot lose its crossings.
 while(g.requested>g.distanceDone){
  if(!mobileAdvance(true))return;
  if(drag!==g||rareActive())return;
  g.distanceDone++;g.lastMove=now;g.nextAt=now+380;
  if(opened.size>=deck.length)return;
 }
 if(now>=g.nextAt&&now-g.lastMove>=380){
  if(!mobileAdvance(true))return;
  if(drag!==g||rareActive())return;
  // Timed repeats are additive; they never spend distance thresholds.
  g.lastMove=now;g.nextAt=now+380;
  if(opened.size>=deck.length)return;
 }
 holdTimer=setTimeout(()=>mobileFlipPump(g),Math.max(20,g.nextAt-now,380-(now-g.lastMove)));
}
function moveMobileDrag(e,g){
 const dx=e.clientX-g.x,dy=e.clientY-g.y,abs=Math.abs(dx);
 if(Math.hypot(dx,dy)>9)g.moved=true;
 if(!g.armed){
  if(Math.abs(dy)>12&&Math.abs(dy)>abs*1.25){g.vertical=true;return}
  if(g.vertical||abs<9||abs<Math.abs(dy)*1.12)return;
  g.armed=true;g.mode=g.review||dx<0?'browse':'flip';g.base=mobileTarget;mobileConsumedPointer=e.pointerId;
  g.el.classList.add('swiping');scene.classList.add('dragging');
  try{g.el.setPointerCapture(e.pointerId)}catch{}
  readyAudio();
 }
 if(e.cancelable)e.preventDefault();
 if(g.mode==='browse'){
  // Track the finger before release, wrapping continuously in either direction.
  mobileTarget=g.base-dx/g.stride;
  const focus=mobileWrap(Math.round(mobileTarget));
  if(focus!==viewIndex){viewIndex=focus;syncView()}
  mobileRun();return;
 }
 const before=g.distance;
 g.distance=Math.max(0,dx);
 if(Math.abs(g.distance-before)>=2)g.lastMove=performance.now();
 g.requested=g.distance<g.threshold?0:Math.min(deck.length,1+Math.floor((g.distance-g.threshold)/g.stride));
 scene.style.setProperty('--drag',String(Math.min(1,g.distance/(g.threshold+g.stride))));
 // Begin shifting as soon as the drag begins, then center each flipped card.
 if(g.requested<=g.distanceDone&&g.distance>=0){
  const f=g.distance<g.threshold?g.distance/g.threshold:(g.distance-g.threshold)%g.stride/g.stride;
  mobileTarget=mobileTarget+mobileOffset(viewIndex,mobileTarget)+.24*Math.max(0,f);mobileRun();
 }
 mobileFlipPump(g);
}
function advance(skipWait=false){
 const n=deck.findIndex((_,i)=>!opened.has(i));
 return n===-1?false:reveal(n,skipWait);
}
function stopAuto(){clearTimeout(autoTimer);autoTimer=0;autoOpen=false;scene.classList.remove('auto-opening')}
function setAutoUI(){
 scene.classList.add('auto-opening');
 if($('hint')&&opened.size<deck.length)$('hint').textContent='自动开包中 · 点击可加速 · 稀有卡单独展示';
 const next=scene.querySelector('[data-action="advance"]');if(next){next.dataset.action='fast';next.textContent='点击加速'}
 scene.querySelector('[data-action="auto"]')?.remove();
}
function scheduleAuto(delay=220){
 clearTimeout(autoTimer);autoTimer=0;
 if(!autoOpen||!show.open||phase!=='table'||info.open||$('perfDiagnostics').open||rareActive())return;
 if(opened.size>=deck.length){stopAuto();return}
 autoTimer=setTimeout(autoStep,delay);
}
function autoStep(){
 clearTimeout(autoTimer);autoTimer=0;
 if(!autoOpen||!show.open||phase!=='table'||info.open||$('perfDiagnostics').open||rareActive())return;
 if(opened.size>=deck.length){stopAuto();return}
 readyAudio();advance(true);
 if(!rareActive())scheduleAuto(215);
}
function beginAuto(){
 if(rareActive()||info.open||(phase==='sealed'&&!packReady))return;
 reelStop(false);if(scene.classList.contains('fresh-pack'))scene.classList.remove('fresh-pack');
 stopMouseSweep();cancelGesture();autoOpen=true;scene.classList.add('auto-opening');
 if(phase==='sealed')rip();
 else if(phase==='table'){setAutoUI();scheduleAuto(120)}
}
function holdLoop(initial=false){
 clearTimeout(holdTimer);
 if(!drag?.armed||drag.distance<25||!show.open||info.open||opened.size>=deck.length)return;
 holdTimer=setTimeout(()=>{
  if(!drag?.armed||drag.distance<25||!show.open||info.open)return;
  scene.classList.add('holding');mobileAdvance();holdLoop();
 },Math.max(initial?HOLD_FIRST:HOLD_REPEAT,blockUntil-performance.now()+40));
}
function cancelGesture(){
 clearTimeout(holdTimer);holdTimer=0;
 const g=drag;
 if(g?.armed||g?.moved)eatClickUntil=performance.now()+400;
 if(g?.el){g.el.classList.remove('swiping');scene.style.setProperty('--drag','0');scene.classList.remove('holding','dragging')}
 drag=null;
 if(g?.mobile){if(g.mode==='browse'){viewIndex=mobileWrap(Math.round(mobileTarget));syncView()}mobileFocus(viewIndex)}
}
let entering=false, needsRestore=false, gateRAF=0, gatePoint=null;
const gate=$('nightGate');
const seeds=Array.from({length:19},(_,i)=>[(i*59+17)%100,(i*31+22)%94,7+i%8,i%5===0?4:2]);
$('gateEmbers').innerHTML=seeds.map(([x,y,t,sz],i)=>'<i style="--x:'+x+'%;--y:'+y+'%;--t:'+t+'s;--d:-'+(i*.83)+'s;--sz:'+sz+'px;--dx:'+((i%7-3)*19)+'px"></i>').join('');
function steerGate(x,y){
 gatePoint={x,y};
 if(!gateRAF)gateRAF=requestAnimationFrame(()=>{
  gateRAF=0;const {x,y}=gatePoint;
  gate.style.setProperty('--mx',x+'%');gate.style.setProperty('--my',y+'%');
  gate.style.setProperty('--tx',((50-x)*.39)+'px');gate.style.setProperty('--ty',((50-y)*.28)+'px');
  gate.style.setProperty('--near-x',((x-50)*.5)+'px');gate.style.setProperty('--near-y',((y-50)*.38)+'px');gate.style.setProperty('--near-r',((x-50)*.034)+'deg');gate.style.setProperty('--glow-x',x+'%');gate.style.setProperty('--glow-y',y+'%');
 });
}
gate.addEventListener('pointermove',e=>{
 if(e.pointerType!=='mouse'||reduced.matches||show.open)return;
 const r=gate.getBoundingClientRect();steerGate(100*(e.clientX-r.left)/r.width,100*(e.clientY-r.top)/r.height);
});
gate.addEventListener('pointerleave',()=>steerGate(50,50));
reduced.addEventListener('change',()=>steerGate(50,50));
$('play').onclick=()=>{
 if(show.open||entering)return;
 poolRequest++;poolPending=false;updatePoolLoading();
 readyAudio();
 const enter=()=>{
  entering=false;gate.classList.remove('entering');
  show.showModal();document.body.style.overflow='hidden';
  if(phase==='table'&&opened.size<deck.length){if(needsRestore||scene.querySelector('[data-action=fast]')||deck.some(c=>!preparedArt.has(c.id))){restorePack()}else {reelSlots=[...scene.querySelectorAll('.slot')];paintReel();$('stageTitle').focus({preventScroll:true})}}else {needsRestore=false;packStart();}
 };
 if(reduced.matches){enter();return}
 entering=true;gate.classList.add('entering');soundOf('tap');setTimeout(enter,280);
};
$('closeShow').onclick=()=>show.close();
show.addEventListener('close',()=>{
 document.body.style.overflow='';stopAuto();resetReel(viewIndex);resetPackLoad();scene.querySelectorAll('.flat-turn-back').forEach(b=>b.classList.remove('flat-turn-back'));
 if(phase==='dealing'){clearTimeout(dealTimer);phase='idle'}
 if(phase==='restoring'){phase='table';needsRestore=true}
 tear=null;touch=null;stopMouseSweep();cancelGesture();endRare();blockUntil=0;
 gallery();updatePlay();
});
scene.addEventListener('click',e=>{
 if(e.detail&&performance.now()<eatClickUntil)return;
 if(scene.classList.contains('glitch-active')){endGlitch(true);return}
 if(rareActive())return;
 if(phase==='dealing'){deal(true);return}
 if(scene.classList.contains('fresh-pack')){scene.classList.remove('fresh-pack');if(autoOpen)scheduleAuto(120);return}
 if(autoOpen&&phase==='table'&&e.target.closest('.rail')){autoStep();return}
 if(e.detail&&performance.now()<eatClickUntil)return;
 const rail=e.target.closest('.rail');
 let b=e.target.closest('button');
 if(rail&&!pocket.matches&&e.detail&&!autoOpen){const i=Math.round(reelPos);reelFocus(i);b=scene.querySelector('.tile[data-i="'+i+'"]')||b}
 if(!b)return;
 readyAudio();
 switch(b.dataset.action){
  case 'retry-load':preparePack(true);return;
  case 'diagnostics':window.StarsPerf?.open();return;
  case 'rip':rip();return;
  case 'skip':rip(true);return;
  case 'oneclick':beginAuto();return;
  case 'auto':beginAuto();return;
  case 'fast':autoStep();return;
  case 'advance':advance(true);return;
  case 'jump':if(!pocket.matches&&!autoOpen){viewIndex=reelClamp(Number(b.dataset.jump));reelFocus(viewIndex);syncView()}return;
  case 'prev':reviewMove(-1);return;
  case 'next':reviewMove(1);return;
  case 'replay':packStart();return;
  case 'keepsake':showKeepsake();return;
  case 'collection':show.close();gallery();$('collection').scrollIntoView();$('book-title').setAttribute('tabindex','-1');$('book-title').focus({preventScroll:true});return;
 }
 if(b.dataset.i===undefined)return;
 const i=Number(b.dataset.i);
 if(!opened.has(i)){reveal(i);}
 else if(performance.now()>=blockUntil){if(!pocket.matches)reelFocus(i);openInfo(deck[i],false,b);}
});
scene.addEventListener('pointerdown',e=>{
 if(!e.isPrimary||e.button!==0)return;
 mobileConsumedPointer=null;eatClickUntil=0;
 const b=e.target.closest('button'), rail=e.target.closest('.rail');
 if(rail&&phase==='table'&&(pocket.matches||opened.size<deck.length)&&!rareActive()&&!info.open&&!autoOpen&&!scene.classList.contains('fresh-pack')){
  if(e.pointerType==='mouse'&&!pocket.matches){stopMouseSweep();reelStop();const start=nextUnopened();if(start<0)return;mouseSweep={id:e.pointerId,x:e.clientX,y:e.clientY,el:rail,armed:false,start,lastTarget:start};}
  else if(pocket.matches)drag=mobileDragStart(e,rail);
  else if(e.pointerType!=='mouse')drag={id:e.pointerId,x:e.clientX,y:e.clientY,el:rail,armed:false,distance:0,review:opened.size===deck.length};
 }
 if(!b)return;
 if(b.classList.contains('pack-tear')&&phase==='sealed'&&packReady){
  tear={id:e.pointerId,x:e.clientX,y:e.clientY,el:b,dx:0};
  b.classList.add('pulling');try{b.setPointerCapture(e.pointerId)}catch{}
 }
 if(b.classList.contains('tile')&&e.pointerType!=='mouse')touch={id:e.pointerId,el:b,x:e.clientX,y:e.clientY};
});
scene.addEventListener('wheel',reelWheel,{passive:false});
scene.addEventListener('pointermove',e=>{
 if(tear?.id===e.pointerId){
  tear.dx=e.clientX-tear.x;const dy=e.clientY-tear.y;
  const v=Math.max(0,Math.min(1,tear.dx/79));
  tear.moved=tear.moved||Math.hypot(tear.dx,dy)>18;
  tear.el.style.setProperty('--pull',String(v));
  if(tear.dx>80&&tear.dx>Math.abs(dy)*1.35){readyAudio();rip()}
  return;
 }
 if(drag?.id===e.pointerId){
  if(drag.mobile){moveMobileDrag(e,drag);return}
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  const old=drag.distance;drag.distance=dx;
  if(Math.hypot(dx,dy)>22)drag.moved=true;
  if(drag.review||(!drag.armed&&dx<=-28&&Math.abs(dx)>Math.abs(dy)*1.15)){
   drag.review=true;if(Math.abs(dx)>=28&&Math.abs(dx)>Math.abs(dy)*1.15){drag.armed=true;try{drag.el.setPointerCapture(e.pointerId)}catch{}}return;
  }
  if(!drag.armed&&dx>=40&&dx>=Math.abs(dy)*1.35){
   drag.armed=true;drag.el.classList.add('swiping');scene.classList.add('dragging');
   try{drag.el.setPointerCapture(e.pointerId)}catch{}
   readyAudio();mobileAdvance();if(!drag)return;holdLoop(true);
  }else if(drag.armed&&dx<25)clearTimeout(holdTimer);
  else if(drag.armed&&old<25&&dx>=25)holdLoop(true);
  scene.style.setProperty('--drag',String(Math.max(0,Math.min(1,dx/83))));
  if(drag.armed)return;
 }
 if(e.pointerType==='mouse'){if(mouseSweep)sweepMove(e);else reelHover(e)}
 const b=e.target.closest('.tile');
 if(b&&(pocket.matches?touch?.el===b:(e.pointerType==='mouse'&&b.parentElement.classList.contains('reel-center'))))track(b,e);
});
scene.addEventListener('pointerout',e=>{const b=e.target.closest('.tile');if(b&&!b.contains(e.relatedTarget))leave(b)});
function release(e){
 if(mobileConsumedPointer===e.pointerId){mobileConsumedPointer=null;eatClickUntil=performance.now()+450}
 if(mouseSweep?.id===e.pointerId){if(e.type==='pointerup'&&mouseSweep.armed)sweepMove(e,true);stopMouseSweep()}
 if(drag?.id===e.pointerId){const g=drag,dx=e.clientX-g.x,dy=e.clientY-g.y;const browse=!g.mobile&&g.review&&g.armed&&e.type==='pointerup'&&Math.abs(dx)>=28&&Math.abs(dx)>Math.abs(dy)*1.15;cancelGesture();if(browse)reviewMove(dx<0?1:-1);}
 if(tear?.id===e.pointerId){if(tear.moved)eatClickUntil=performance.now()+220;tear.el.style.setProperty('--pull','0');tear.el.classList.remove('pulling');tear=null}
 if(touch?.id===e.pointerId){leave(touch.el);touch=null}
}
window.addEventListener('pointerup',release);window.addEventListener('pointercancel',release);
scene.addEventListener('lostpointercapture',e=>{if(e.target===drag?.el||e.target===mouseSweep?.el)release(e)});
scene.addEventListener('pointerleave',()=>{if(!mouseSweep?.armed){stopMouseSweep();reelStop()}});
window.addEventListener('blur',()=>{stopMouseSweep();cancelGesture();reelStop()});
scene.addEventListener('focusin',e=>{const b=e.target.closest?.('.tile');if(b&&!pocket.matches&&b.matches(':focus-visible'))reelFocus(Number(b.dataset.i))});
scene.addEventListener('keydown',e=>{if(e.key==='ArrowRight'&&phase==='table'&&!info.open){e.preventDefault();readyAudio();advance()}});
scene.addEventListener('contextmenu',e=>{if(e.target.closest('.rail'))e.preventDefault()});
function coverCard(p){return p.cards.find(c=>c.src===p.cover)}
function refreshCoverLocks(){
 // Cover artwork is a promotional key visual, never a locked gallery card.
 document.querySelectorAll('.cover-locked').forEach(el=>el.classList.remove('cover-locked'));
 show.style.setProperty('--pack-art','url("'+pool.cover+'")');
}
function poolThumb(p){return p.cards.find(c=>c.src===p.thumb)?.preview||p.thumb}
function poolShortName(p){return p.id==='eagle-miku'?'Miku 星海':p.id==='eagle-serika'?'黑猫 芹香':p.name}
function renderPoolControls(){
 $('poolTabs').innerHTML=pools.map((p,i)=>'<button type="button" class="pool-choice" data-pool="'+p.id+'" aria-label="'+escapeHTML(p.name)+'，'+p.cards.length+' 张卡" aria-pressed="'+(p===pool)+'" style="--choice-accent:'+escapeHTML(p.color)+'"><span class="pool-thumb"><img src="'+escapeHTML(poolThumb(p))+'" alt="" decoding="async" loading="lazy" fetchpriority="low"></span><span class="pool-choice-copy"><small>'+String(i+1).padStart(2,'0')+' / '+p.cards.length+' CARDS</small><strong>'+escapeHTML(p.name)+'</strong><span class="pool-mobile-name">'+escapeHTML(poolShortName(p))+'</span></span><span class="pool-selected" aria-hidden="true">✓</span></button>').join('');
 $('poolTotal').textContent=pools.length;
 $('poolTabs').style.setProperty('--pool-visible',String(Math.min(pools.length,3)));
 $('poolPage').textContent=String(pools.indexOf(pool)+1).padStart(2,'0')+' / '+String(pools.length).padStart(2,'0');refreshCoverLocks();
}
const visualJobs=new Map();
function heroImage(img,source,fallback,priority='auto'){
 return new Promise(resolve=>{
  let done=false,attempted=false;
  const finish=ok=>{if(done)return;done=true;clearTimeout(timer);img.onload=img.onerror=null;resolve(ok)};
  const timer=setTimeout(()=>finish(false),8500);
  img.alt='';img.decoding='async';img.fetchPriority=priority;
  const load=()=>{if(!img.naturalWidth){finish(false);return}if(typeof img.decode!=='function'){finish(true);return}const t=setTimeout(()=>finish(img.naturalWidth>0),1200);img.decode().then(()=>{clearTimeout(t);finish(true)},()=>{clearTimeout(t);finish(img.naturalWidth>0)})};
  img.onload=load;img.onerror=()=>{
   if(!attempted&&fallback&&fallback!==source){attempted=true;img.src=fallback;return}
   finish(false);
  };
  img.src=source;
 });
}
function mountVisual(p,priority='auto'){
 if(visualJobs.has(p.id))return visualJobs.get(p.id);
 document.querySelectorAll('[data-layer="'+p.id+'"],[data-feature="'+p.id+'"]').forEach(el=>el.remove());
 const visuals=$('poolVisuals'),layer=document.createElement('div');layer.dataset.layer=p.id;layer.className='pool-layer '+(p.fullHero?'full-pool-hero':'pool-ambient');
 const showcase=Boolean(p.showcaseHero)||p.id==='eagle-miku'||p.id==='eagle-serika';
 const img=new Image(),ambient=p.ambient||p.cover,ambientFallback=p.cards.find(c=>c.src===ambient)?.preview||p.cover;
 const jobs=[heroImage(img,ambient,ambientFallback,priority)];
 if(p.fullHero){const picture=document.createElement('picture'),source=document.createElement('source');source.media='(max-width:650px)';source.srcset=p.cover;picture.append(source,img);layer.append(picture)}else layer.append(img);
 visuals.append(layer);
 let feat=null;
 if(!p.fullHero){
  feat=document.createElement('div');feat.className='pool-feature'+(showcase?' showcase-hero':'');feat.dataset.feature=p.id;
  const frame=document.createElement('div');frame.className='feature-card';
  const coverInfo=p.cards.find(c=>c.src===(showcase?p.ambient:p.cover))||coverCard(p);frame.style.setProperty('--cover-r',coverInfo?artRatio(coverInfo):.67);
  const cover=new Image();frame.append(cover);feat.append(frame);
  jobs.push(heroImage(cover,showcase?p.ambient:p.cover,coverInfo?.preview||p.cover,priority));
  if(showcase){const flare=document.createElement('span');flare.className='showcase-flare';feat.append(flare)}
  visuals.append(feat);
 }
 const task=Promise.all(jobs).then(ok=>{
  if(ok.every(Boolean))return true;
  if(p.id!==pool.id){layer.remove();feat?.remove()}
  if(visualJobs.get(p.id)===task)visualJobs.delete(p.id);
  window.StarsPerf?.event('hero-image-failed',{count:ok.filter(x=>!x).length});
  return false;
 });
 visualJobs.set(p.id,task);return task;
}
let poolRequest=0,poolPending=false,prewarmTimer=0,pruneTimer=0;
function updatePoolLoading(message=''){
 const node=$('poolLoadNotice');if(node){node.hidden=!message;node.textContent=message}
 $('poolTabs').setAttribute('aria-busy',String(poolPending));
}
function prewarmAdjacent(){
 clearTimeout(prewarmTimer);const target=pool.id;
 const enqueue=()=>{
  if(show.open||info.open||document.hidden||pool.id!==target||poolPending)return;
  const conn=navigator.connection;
  if(conn?.saveData||['slow-2g','2g','3g'].includes(conn?.effectiveType))return;
  const i=pools.indexOf(pool),next=pools[(i+1)%pools.length];
  if(next&&next!==pool)void mountVisual(next,'low');
 };
 // Let critical images and interaction finish before using spare bandwidth.
 prewarmTimer=setTimeout(()=>{if('requestIdleCallback' in window)requestIdleCallback(enqueue,{timeout:2000});else enqueue()},1100);
}
function pruneVisuals(){
 clearTimeout(pruneTimer);pruneTimer=setTimeout(()=>{
  if(poolPending)return;
  const i=pools.indexOf(pool),keep=new Set([pool.id,pools[(i+1)%pools.length]?.id,pools[(i+pools.length-1)%pools.length]?.id]);
  for(const el of document.querySelectorAll('[data-layer],[data-feature]')){
   const id=el.dataset.layer||el.dataset.feature;
   if(!keep.has(id)){el.remove();visualJobs.delete(id)}
  }
 },850);
}
let cycleTime=performance.now(),autoPause=reduced.matches,importing=false,scrollLock=0;
function resetCycle(){cycleTime=performance.now();$('poolTimer').style.width='0%'}
function centerActive(){
 const rail=$('poolTabs'),b=rail.querySelector('[aria-pressed="true"]');if(!b)return;
 const left=b.offsetLeft,right=left+b.offsetWidth;
 const x=rail.scrollWidth<=rail.clientWidth+3?0:left<rail.scrollLeft?left:right>rail.scrollLeft+rail.clientWidth?right-rail.clientWidth:rail.scrollLeft;
 rail.scrollTo({left:x,behavior:reduced.matches?'instant':'smooth'});
}
function movePool(dir,auto=false){const i=(pools.indexOf(pool)+dir+pools.length)%pools.length;return selectPool(pools[i].id,auto)}

async function selectPool(id,auto=false){
 sweepPoint=null;
 const next=pools.find(p=>p.id===id);
 if(!next||show.open||entering||importing)return;
 const ticket=++poolRequest;
 if(next===pool){poolPending=false;updatePoolLoading();return}
 poolPending=true;updatePoolLoading('正在准备 '+next.name+'…');resetCycle();
 const ready=await mountVisual(next,'high');
 if(ticket!==poolRequest)return;
 poolPending=false;
 if(!ready){updatePoolLoading('卡包画面加载失败，请再次点击重试。');resetCycle();return}
 if(show.open||entering||importing){updatePoolLoading();return}
 updatePoolLoading();resetCycle();
 clearTimeout(dealTimer);effectTimers.forEach(clearTimeout);effectTimers=[];cancelGesture();endRare();
 if(phase==='table'&&opened.size<deck.length)sessions.set(pool.id,{phase,deck,opened,foil,viewIndex});
 else sessions.delete(pool.id);
 pool=next;cards=next.cards;if(archiveTier==='mixed'&&!cards.some(c=>c.obfuscated))archiveTier='all';const saved=sessions.get(id);
 phase=saved?.phase||'idle';deck=saved?.deck||[];opened=saved?.opened||new Set();foil=saved?.foil;viewIndex=saved?.viewIndex||0;blockUntil=0;needsRestore=!!saved;
 gate.dataset.pool=id;show.dataset.pool=id;show.classList.toggle('portrait-pool',pool.cards.some(c=>c.width&&c.height&&c.height>c.width));mountVisual(pool);gate.style.setProperty('--pool-accent',pool.color);show.style.setProperty('--pool-accent',pool.color);show.style.setProperty('--pack-art','url("'+pool.cover+'")');
 requestAnimationFrame(()=>{if(pool.id!==id)return;document.querySelectorAll('[data-layer]').forEach(el=>el.classList.toggle('active',el.dataset.layer===id));document.querySelectorAll('[data-feature]').forEach(el=>el.classList.toggle('active',el.dataset.feature===id))});
 $('hero-title').innerHTML=escapeHTML(pool.first||pool.name)+'<em>'+escapeHTML(pool.last||'')+'</em>';
 $('poolEdition').textContent=pool.tag;
 $('poolSubtitle').textContent=pool.caption;
 $('poolCount').textContent=cards.length+' 张 · 每包 '+deckSize()+' 张';
 $('poolPage').textContent=String(pools.indexOf(pool)+1).padStart(2,'0')+' / '+String(pools.length).padStart(2,'0');
 $('book-title').textContent=pool.name+' · 图鉴';
 $('archiveCount').textContent=cards.length+' 张插画 · 点开查看';
 $('pack-title').textContent=pool.name+' · 插画集';
 $('packSummary').textContent=cards.length+' 张卡 · 随机抽取 '+deckSize()+' 张。'+tierSummary();
 $('stagePoolName').innerHTML=escapeHTML(pool.name)+'<small> / STAR MAIL</small>';
 $('poolTabs').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pool===id)));
 if(!reduced.matches&&gate.querySelector('.gate-copy').animate){
  gate.querySelector('.gate-copy').getAnimations().forEach(a=>a.cancel());
  gate.querySelector('.gate-copy').animate([{opacity:.28,transform:'translateY(12px)'},{opacity:1,transform:'translateY(0)'}],{duration:430,easing:'cubic-bezier(.18,.7,.2,1)'});
 }
 $('poolAnnouncement').textContent='已选择 '+pool.name+'，'+cards.length+' 张卡';
 gallery();updatePlay();centerActive();prewarmAdjacent();pruneVisuals();if(!auto){readyAudio();soundOf('tap')}
 if(!auto&&Math.abs(gate.getBoundingClientRect().top)>80)gate.scrollIntoView({block:'start',behavior:reduced.matches?'instant':'smooth'});
}
renderPoolControls();
$('poolTabs').addEventListener('click',e=>{const b=e.target.closest('[data-pool]');if(b)selectPool(b.dataset.pool)});
$('poolTabs').addEventListener('keydown',e=>{
 if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;e.preventDefault();
 movePool(e.key==='ArrowRight'?1:-1).then(()=>$('poolTabs').querySelector('[data-pool="'+pool.id+'"]')?.focus());
});
let poolSwipe=null;
gate.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch'||e.target.closest('button,a,.pool-dock'))return;poolSwipe={id:e.pointerId,x:e.clientX,y:e.clientY}});
gate.addEventListener('pointerup',e=>{if(!poolSwipe||e.pointerId!==poolSwipe.id)return;const dx=e.clientX-poolSwipe.x,dy=e.clientY-poolSwipe.y;poolSwipe=null;if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.4){movePool(dx<0?1:-1)}});
gate.addEventListener('pointercancel',()=>poolSwipe=null);
gate.dataset.pool=pool.id;show.dataset.pool=pool.id;gate.style.setProperty('--pool-accent',pool.color);show.style.setProperty('--pool-accent',pool.color);show.style.setProperty('--pack-art','url("'+pool.cover+'")');show.classList.toggle('portrait-pool',pool.cards.some(c=>c.width&&c.height&&c.height>c.width));
mountVisual(pool,'high').then(ok=>{if(ok)prewarmAdjacent();else updatePoolLoading('封面暂未加载，仍可打开卡包。')});document.querySelector('[data-layer="'+pool.id+'"]').classList.add('active');document.querySelector('[data-feature="'+pool.id+'"]')?.classList.add('active');
$('hero-title').innerHTML=escapeHTML(pool.first||pool.name)+'<em>'+escapeHTML(pool.last||'')+'</em>';
$('poolEdition').textContent=pool.tag;$('poolSubtitle').textContent=pool.caption;
$('book-title').textContent=pool.name+' · 图鉴';$('archiveCount').textContent=cards.length+' 张插画 · 点开查看';
$('pack-title').textContent=pool.name+' · 插画集';$('stagePoolName').innerHTML=escapeHTML(pool.name)+'<small> / STAR MAIL</small>';

$('poolCount').textContent=cards.length+' 张 · 每包 '+deckSize()+' 张';
$('packSummary').textContent=cards.length+' 张卡 · 随机抽取 '+deckSize()+' 张。'+tierSummary();
$('poolPrev').onclick=()=>movePool(-1);$('poolNext').onclick=()=>movePool(1);
function setPause(v){autoPause=v;$('poolAuto').textContent=v?'▶':'Ⅱ';$('poolAuto').setAttribute('aria-pressed',String(v));$('poolAuto').setAttribute('aria-label',v?'播放自动轮播':'暂停自动轮播');resetCycle()}
setPause(autoPause);$('poolAuto').onclick=()=>setPause(!autoPause);
reduced.addEventListener('change',()=>{if(reduced.matches)setPause(true)});
setInterval(()=>{
 const r=gate.getBoundingClientRect(),visible=r.top>=-70&&r.bottom>=innerHeight*.68;
 if(autoPause||poolPending||importing||gate.querySelector(':focus-visible')||poolSwipe||document.getElementById('importDialog').open||$('unmixDialog').open||show.open||info.open||entering||document.hidden||!visible||pools.length<2){resetCycle();return}
 const elapsed=performance.now()-cycleTime;$('poolTimer').style.width=Math.min(100,elapsed/85)+'%';
 if(elapsed>=8500)movePool(1,true);
},100);
show.addEventListener('close',resetCycle);info.addEventListener('close',resetCycle);$('unmixDialog').addEventListener('close',resetCycle);
$('perfDiagnostics').addEventListener('close',()=>{resetCycle();if(autoOpen&&show.open&&!info.open&&!rareActive())scheduleAuto(180)});
gate.addEventListener('pointerdown',resetCycle,{passive:true});
// Local-only folder importer: stores thumbnails and metadata in IndexedDB, never uploads files.
const importDialog=$('importDialog'),localDB='stars-pool-local-v1';
function openLocalDB(){return new Promise((resolve,reject)=>{const q=indexedDB.open(localDB,1);q.onupgradeneeded=()=>q.result.createObjectStore('pools',{keyPath:'id'});q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)})}
async function dbRead(){const db=await openLocalDB();return new Promise((resolve,reject)=>{const tx=db.transaction('pools','readonly'),q=tx.objectStore('pools').getAll();q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);tx.oncomplete=()=>db.close()})}
async function dbWrite(record){const db=await openLocalDB();return new Promise((resolve,reject)=>{const tx=db.transaction('pools','readwrite');tx.objectStore('pools').put(record);tx.oncomplete=()=>{db.close();resolve()};tx.onerror=tx.onabort=()=>{db.close();reject(tx.error||Error('本地存储失败'))}})}
const localSafe=v=>String(v).replace(/[^\p{L}\p{N} ._()（）-]/gu,' ').trim().slice(0,46)||'本地插画';
const hashText=s=>{let n=2166136261;for(const x of s)n=Math.imul(n^x.codePointAt(0),16777619);return (n>>>0).toString(36)};
function hydrate(record){
 const c=record.cards.map(({blob,previewBlob,...rest})=>({...rest,generation:StarsGeneration.publicProfile(rest.generation),src:URL.createObjectURL(blob),...(previewBlob?{preview:URL.createObjectURL(previewBlob)}:{})}));
 return {...record,cards:c,cover:c.find(x=>x.id===record.coverId)?.src||c[0].src,thumb:c.find(x=>x.id===record.coverId)?.src||c[0].src,ambient:c.find(x=>x.id===record.ambientId)?.src||c[0].src};
}
function registerLocal(record){
 const next=hydrate(record),old=pools.find(p=>p.id===next.id);
 if(old){const idx=pools.indexOf(old);pools[idx]=next;
  for(let i=allCards.length-1;i>=0;i--)if(old.cards.includes(allCards[i]))allCards.splice(i,1);
  document.querySelectorAll('[data-layer="'+old.id+'"],[data-feature="'+old.id+'"]').forEach(el=>el.remove());visualJobs.delete(old.id);
  sessions.delete(old.id);
  if(pool===old){phase='idle';deck=[];opened=new Set();needsRestore=false}
  for(const c of old.cards){URL.revokeObjectURL(c.src);if(c.preview)URL.revokeObjectURL(c.preview)}
 }else pools.push(next);
 allCards.push(...next.cards);renderPoolControls();return next;
}
let cancelImport=false;
const initialLocalRead=dbRead().then(records=>{for(const r of records){if(r.cards?.length)registerLocal(r)}}).catch(()=>{});
$('importPool').onclick=()=>{resetCycle();$('importStatus').textContent='同名本地文件夹重新导入会更新该卡池。';importDialog.showModal()};
$('pickFolder').onclick=()=>$('folderPicker').click();
importDialog.addEventListener('cancel',e=>{if(importing){e.preventDefault();cancelImport=true;$('importStatus').textContent='正在取消…'}});
importDialog.addEventListener('close',()=>{if(importing)cancelImport=true;resetCycle()});
$('closeImport').onclick=e=>{if(importing){e.preventDefault();cancelImport=true;$('importStatus').textContent='正在取消…'}};
async function decodePreview(f){
 let bitmap,release=()=>{};try{
  try{bitmap=await createImageBitmap(f);release=()=>bitmap.close()}catch{
   const url=URL.createObjectURL(f);release=()=>URL.revokeObjectURL(url);
   bitmap=new Image();bitmap.src=url;await bitmap.decode();
  }
  const w=bitmap.width,h=bitmap.height,tier=StarsDraw.tierFor(w,h);
  if(!w||!h)throw Error('无效图片尺寸');
  const canvas=document.createElement('canvas'),scale=Math.min(1,(tier==='normal'?760:1120)/Math.max(w,h));
  canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.82));
  if(!blob)throw Error('无法生成预览');
  const aw=canvas.width,ah=canvas.height,small=document.createElement('canvas'),ratio=Math.min(1,(tier==='normal'?480:600)/Math.max(aw,ah));small.width=Math.max(1,Math.round(aw*ratio));small.height=Math.max(1,Math.round(ah*ratio));small.getContext('2d').drawImage(canvas,0,0,small.width,small.height);const previewBlob=await new Promise(resolve=>small.toBlob(resolve,'image/webp',.73));
  return {width:w,height:h,artWidth:aw,artHeight:ah,tier,blob,previewBlob};
 }finally{release()}
}
async function importFiles(picked){
 if(importing||!picked.length)return;
 const files=picked.filter(f=>/^image\//i.test(f.type)||/\.(jpe?g|png|webp|gif|bmp|avif|tiff?)$/i.test(f.name)).sort((a,b)=>(a.webkitRelativePath||a.name).localeCompare(b.webkitRelativePath||b.name,undefined,{numeric:true}));
 if(!files.length){$('importStatus').textContent='未找到支持的图片。';return}
 importing=true;cancelImport=false;$('pickFolder').disabled=true;$('closeImport').textContent='取消导入';
 const raw=files[0].webkitRelativePath.split('/')[0]||'本地卡池',name=localSafe(raw),id='local-'+hashText(raw);
 const palette=['#a5d7e4','#ddb9f4','#eac29d','#90d6bc'],color=palette[parseInt(hashText(raw),36)%palette.length];
 const rows=[],errors=[];
 try{
  await initialLocalRead;
  for(let i=0;i<files.length;i++){
   if(cancelImport)throw Error('已取消，原卡池未改变。');
   const f=files[i];$('importStatus').textContent='正在处理 '+(i+1)+' / '+files.length+'…';
   try{
    const image=await decodePreview(f);let generation=null;try{generation=await StarsGeneration.read(f)}catch{}
    rows.push({id:id+'-'+hashText(f.webkitRelativePath||f.name),name:name+' '+String(i+1).padStart(3,'0'),code:'LOCAL-'+String(i+1).padStart(3,'0'),tone:color,desc:'本地预览 · '+image.width+' × '+image.height,generation,...image});
   }catch(err){errors.push(localSafe(f.name))}
   if(i%8===7)await new Promise(r=>setTimeout(r,0));
  }
  if(cancelImport)throw Error('已取消，原卡池未改变。');
  if(errors.length)throw Error('有 '+errors.length+' 张图片无法解码，未保存不完整卡池：'+errors.slice(0,3).join('、'));
  if(!rows.length)throw Error('没有可导入图片');
  const cover=rows.reduce((a,b)=>a.width*a.height>=b.width*b.height?a:b), ambient=rows.find(c=>c.tier==='normal')||rows[0];
  const record={id,name,first:name,last:'',caption:'本地文件夹 · 插画收藏',edition:'LOCAL ARCHIVE',tag:'LOCAL COLLECTION',color,cards:rows,coverId:cover.id,ambientId:ambient.id};
  $('importStatus').textContent='正在保存 '+rows.length+' 张卡…';$('closeImport').disabled=true;
  await dbWrite(record);const next=registerLocal(record);importing=false;importDialog.close();selectPool(next.id);setPause(true);
 }catch(err){$('importStatus').textContent=String(err.message||'导入失败')}
 finally{importing=false;$('pickFolder').disabled=false;$('closeImport').disabled=false;$('closeImport').textContent='关闭';resetCycle()}
}
$('folderPicker').addEventListener('change',e=>{
 const picked=[...e.target.files];e.target.value='';void importFiles(picked);
});
audioButton();gallery();updatePlay();
})();
