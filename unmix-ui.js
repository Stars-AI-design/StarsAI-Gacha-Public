(()=>{
 'use strict';
 const $=id=>document.getElementById(id),dialog=$('unmixDialog'),input=$('unmixFile'),zone=$('unmixDrop'),status=$('unmixStatus'),preview=$('unmixResult'),save=$('unmixSave');
 let sequence=0,worker=null,resultURL='',dragDepth=0;
 function clearResult(){
  if(resultURL)URL.revokeObjectURL(resultURL);resultURL='';
  preview.removeAttribute('src');preview.hidden=true;save.removeAttribute('href');save.hidden=true;
 }
 function cancel(){sequence++;worker?.terminate();worker=null;clearResult();input.value='';dragDepth=0;zone.classList.remove('drag-over')}
 function changeStatus(text,type=''){status.textContent=text;status.dataset.state=type}
 function decodeBuffer(buffer,w,h,ticket){
  if(typeof Worker==='undefined'){
   return new Promise((resolve,reject)=>setTimeout(()=>{try{resolve(StarsUnmix.transformRGBA(buffer,w,h,true))}catch(e){reject(e)}},0));
  }
  return new Promise((resolve,reject)=>{
   try{
    const next=new Worker('unmix-worker.js?v=20');worker=next;
    next.onmessage=({data})=>{next.terminate();if(worker===next)worker=null;data.error?reject(new Error(data.error)):resolve(data.output)};
    next.onerror=()=>{next.terminate();if(worker===next)worker=null;reject(new Error('像素解码失败，请重新选择图片'))};
    next.postMessage({buffer,width:w,height:h},[buffer]);
   }catch(e){reject(e)}
  });
 }
 async function readPixels(file){
  const url=URL.createObjectURL(file),img=new Image();
  try{
   if(typeof img.decode==='function'){img.src=url;await img.decode()}else await new Promise((ok,fail)=>{img.onload=ok;img.onerror=()=>fail(new Error('无法打开这张图片'));img.src=url})
   const w=img.naturalWidth,h=img.naturalHeight;
   if(!w||!h||w*h>16777216)throw new Error('请使用不超过约 1600 万像素的静态图片');
   const cv=document.createElement('canvas');cv.width=w;cv.height=h;
   const ctx=cv.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0);
   return{buffer:ctx.getImageData(0,0,w,h).data.buffer,width:w,height:h};
  }finally{URL.revokeObjectURL(url)}
 }
 async function handle(file){
  if(!file)return;
  cancel();const ticket=sequence;
  if(file.type&&!file.type.startsWith('image/')){changeStatus('请选择 PNG、WebP 或 JPG 图片。','error');return}
  if(file.size>48*1024*1024){changeStatus('图片超过 48MB，请选择较小的原始混淆文件。','error');return}
  changeStatus('正在本地还原像素…','busy');
  try{
   const {buffer,width,height}=await readPixels(file);
   if(ticket!==sequence||!dialog.open)return;
   const output=await decodeBuffer(buffer,width,height,ticket);
   if(ticket!==sequence||!dialog.open)return;
   const cv=document.createElement('canvas');cv.width=width;cv.height=height;
   cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(output),width,height),0,0);
   const blob=await new Promise((resolve,reject)=>cv.toBlob(b=>b?resolve(b):reject(new Error('无法生成 PNG')),'image/png'));
   if(ticket!==sequence||!dialog.open)return;
   resultURL=URL.createObjectURL(blob);preview.src=resultURL;preview.hidden=false;save.href=resultURL;
   save.download=(file.name||'image').replace(/\.[^.]+$/,'').replace(/(?:-mixed|_混淆|_scrambled)$/i,'')+'_还原.png';
   save.hidden=false;changeStatus(width+' × '+height+' · 已解混淆，可保存 PNG','done');
  }catch(e){if(ticket===sequence)changeStatus(String(e?.message||'无法读取这张图片'),'error')}
 }
 $('unmixButton').onclick=()=>{cancel();changeStatus('选择从卡牌保存的混淆图片，自动还原。');if(!dialog.open)dialog.showModal()};
 $('unmixClose').onclick=()=>dialog.close();
 zone.onclick=()=>input.click();
 input.addEventListener('change',()=>{const file=input.files?.[0];if(file)handle(file)});
 zone.addEventListener('dragenter',e=>{e.preventDefault();dragDepth++;zone.classList.add('drag-over')});
 zone.addEventListener('dragover',e=>e.preventDefault());
 zone.addEventListener('dragleave',e=>{e.preventDefault();if(--dragDepth<=0){dragDepth=0;zone.classList.remove('drag-over')}});
 zone.addEventListener('drop',e=>{e.preventDefault();dragDepth=0;zone.classList.remove('drag-over');handle(e.dataTransfer?.files?.[0])});
 dialog.addEventListener('paste',e=>{const file=[...(e.clipboardData?.items||[])].find(i=>i.type.startsWith('image/'))?.getAsFile();if(file){e.preventDefault();handle(file)}});
 dialog.addEventListener('close',()=>cancel());
})();
