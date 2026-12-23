/* Read embedded PNG generation fields on the user's device. No workflow code is executed. */
(function(root){
 'use strict';
 const safeName=s=>String(s).split(/[/\\]/).pop();
 const txt=new TextDecoder('utf-8');
 const MAX=12*1024*1024;
 const STYLE_MAP=[
  ['海报式构成',/(?:poster|cover|magazine|graphic design)/i],
  ['几何造型',/(?:geometr|abstract art|memphis|de stijl)/i],
  ['平面插画',/(?:flat.?color|planar composition|flat illustration)/i],
  ['色彩层次',/(?:gradient|multicolored|iridescen|color guide)/i],
  ['线条表现',/(?:outline|lineart|line art|linework)/i],
  ['光影氛围',/(?:light|lens.?flare|glow|lighting)/i],
  ['细节纹理',/(?:texture|halftone|grain|dot pattern)/i],
  ['时尚设计',/(?:fashion|outfit|costume design)/i],
  ['电影感构图',/(?:cinema|cinematic|film still)/i],
 ];
 const STYLE_NAMES=new Set(STYLE_MAP.map(x=>x[0]));
 // Always build a fresh explicitly allowed object, never copy an original graph or record.
 function publicProfile(g){
  if(!g||typeof g!=='object')return null;
  if(g.profileVersion===1)return {profileVersion:1,process:g.process==='ComfyUI'?'ComfyUI':g.process==='图像生成工具'?'图像生成工具':'AI 辅助插画',modelType:g.modelType==='扩散式插画模型'?'扩散式插画模型':null,adapted:g.adapted===true,styles:Array.isArray(g.styles)?g.styles.filter(x=>STYLE_NAMES.has(x)).slice(0,4):[]};
  const text=typeof g.positive==='string'?g.positive:'';
  const styles=STYLE_MAP.filter(([,re])=>re.test(text)).slice(0,4).map(([v])=>v);
  const hasModel=Array.isArray(g.models)&&g.models.length>0;
  return {profileVersion:1,process:g.source==='ComfyUI PNG prompt'?'ComfyUI':g.source==='PNG parameters'?'图像生成工具':'AI 辅助插画',modelType:hasModel?'扩散式插画模型':null,adapted:Array.isArray(g.loras)&&g.loras.length>0,styles};
 }
 function fromGraph(g){
  if(!g||typeof g!=='object'||Array.isArray(g))return null;
  const ref=x=>Array.isArray(x)&&x.length===2&&g[String(x[0])]&&Number.isInteger(x[1]);
  const pick=i=>i['input'+(i.select??1)];
  const cls=n=>String(n?.class_type||'').toLowerCase(),inputs=n=>n?.inputs||{};
  const active=new Set(),cached=new Map(),notes=new Set(),missing=new Set();
  Object.values(g).forEach(n=>{const i=inputs(n);if(cls(n).includes('showtext')&&ref(i.text)&&typeof i.text2==='string'&&i.text2.trim())cached.set(i.text.join(':'),i.text2)});
  function walk(x){if(!ref(x))return;const k=String(x[0]);if(active.has(k))return;active.add(k);const n=g[k],i=inputs(n);if(cls(n).includes('switch')&&pick(i)!==undefined)walk(pick(i));else Object.values(i).forEach(walk)}
  Object.values(g).forEach(n=>{if(cls(n).includes('save')&&inputs(n).images)walk(inputs(n).images)});
  if(!active.size)Object.keys(g).forEach(k=>active.add(k));
  function value(x,trail=new Set()){
   if(['number','boolean','string'].includes(typeof x))return String(x);
   if(!ref(x))return '';const k=String(x[0]),n=g[k],i=inputs(n),t=cls(n);if(trail.has(k))return '';
   const next=new Set(trail).add(k);
   if(t.includes('switch')&&pick(i)!==undefined)return value(pick(i),next);
   if(t.includes('joinstring'))return Object.keys(i).filter(s=>/^string_\d+$/.test(s)).sort((a,b)=>Number(a.split('_')[1])-Number(b.split('_')[1])).map(s=>value(i[s],next)).join(String(i.delimiter??''));
   if(t.includes('showtext')){if(typeof i.text2==='string'&&i.text2.trim()){notes.add('包含保存的文本节点快照；不保证动态运行结果完全一致');return i.text2}return value(i.text,next)}
   if(t.includes('promptselector'))return String(i.prefix_prompt||'')+String(i.selected_prompts||'');
   if(t.includes('prompt')||t.includes('textencode')||['string','impactint','impactfloat','easy seed'].includes(t))for(const key of ['positive','negative','text','String','value','seed'])if(key in i)return value(i[key],next);
   if(cached.has(x.join(':'))){notes.add('包含保存的文本节点快照；不保证动态运行结果完全一致');return cached.get(x.join(':'))}
   missing.add(n.class_type);return '〔未静态还原：'+String(n.class_type||'未知节点')+'〕';
  }
  const models=[],loras=[],positive=[],negative=[],samplers=[];
  const add=(a,v)=>{if(v&&!a.some(x=>JSON.stringify(x)===JSON.stringify(v)))a.push(v)};
  const usable=s=>typeof s==='string'&&s.trim()&&!/^(none|default|undefined)$/i.test(s);
  const model=s=>{if(usable(s))add(models,safeName(s))};
  const lora=(s,w,c)=>{if(usable(s)){let r={name:safeName(s)};if(typeof w==='number')r.strength=w;if(typeof c==='number')r.clip=c;add(loras,r)}};
  for(const k of active){let n=g[k],i=inputs(n),t=cls(n);
   if(t.includes('loader')||t.includes('checkpoint')){
    if(!ref(i.model_override))model(i.ckpt_name);model(i.unet_name);model(i.diffusion_model);
    lora(i.lora_name,i.strength_model??i.lora_model_strength,i.strength_clip??i.lora_clip_strength);
    if(t.includes('lora'))Object.values(i).forEach(v=>{if(v&&typeof v==='object'&&v.on===true)lora(v.lora,v.strength,v.strength_clip)});
   }
   if(t.includes('fullloader')||t.includes('easy loader')){add(positive,value(i.positive).trim());add(negative,value(i.negative).trim())}
   else if(t.includes('cliptextencode')){for(const k2 of active){let j=inputs(g[k2]);if(ref(j.positive)&&String(j.positive[0])===k)add(positive,value(i.text).trim());if(ref(j.negative)&&String(j.negative[0])===k)add(negative,value(i.text).trim())}}
   if(t.includes('sampler')&&typeof i.sampler_name==='string'){let r={};for(const f of ['sampler_name','scheduler','steps','cfg','seed','noise_seed','denoise'])if(f in i)r[f]=value(i[f]);add(samplers,r)}
  }
  if(missing.size)notes.add('部分动态节点未能静态还原');
  if(!models.length&&!loras.length&&!positive.length&&!negative.length)return null;
  return {source:'ComfyUI PNG prompt',models,loras,positive:positive.join('\n\n'),negative:negative.join('\n\n'),samplers,notes:[...notes]};
 }
 function fromParameters(s){
  if(!s||typeof s!=='string')return null;
  const pos=s.search(/\r?\nNegative prompt:\s*/i),step=s.search(/\r?\nSteps:\s*\d+/i);
  const settings=step<0?'':s.slice(step).trim();let positive=s.slice(0,pos>=0?pos:step>=0?step:s.length).trim(),negative=pos<0?'':s.slice(s.indexOf(':',pos)+1,step>pos?step:s.length).trim();
  const get=n=>settings.match(new RegExp('(?:^|,\\s*)'+n+':\\s*([^,]+)','i'))?.[1]?.trim();
  const models=[get('Model')].filter(Boolean).map(safeName),loras=[...positive.matchAll(/<lora:([^:>]+):(-?[\d.]+)>/gi)].map(m=>({name:safeName(m[1]),strength:Number(m[2])}));
  let sample={};for(const [label,key] of [['Steps','steps'],['Sampler','sampler_name'],['Schedule type','scheduler'],['CFG scale','cfg'],['Seed','seed']]){let v=get(label);if(v)sample[key]=v}
  return {source:'PNG parameters',models,loras,positive,negative,samplers:Object.keys(sample).length?[sample]:[],notes:[]};
 }
 async function inflate(bytes){if(typeof DecompressionStream==='undefined')return '';const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();let parts=[],size=0;while(true){let {done,value}=await reader.read();if(done)break;size+=value.length;if(size>MAX){await reader.cancel();return ''}parts.push(value)}return txt.decode(await new Blob(parts).arrayBuffer())}
 async function read(file){
  if(!/\.png$/i.test(file.name)&&file.type!=='image/png')return null;
  const sig=new Uint8Array(await file.slice(0,8).arrayBuffer());if(sig[0]!==137||sig[1]!==80||sig[2]!==78||sig[3]!==71)return null;
  let off=8,prompt='',parameters='';
  while(off+12<=file.size){const h=new Uint8Array(await file.slice(off,off+8).arrayBuffer()),len=new DataView(h.buffer).getUint32(0),type=txt.decode(h.slice(4));if(off+len+12>file.size)break;
   if(['tEXt','zTXt','iTXt'].includes(type)&&len<=MAX){
    const b=new Uint8Array(await file.slice(off+8,off+8+len).arrayBuffer()),end=b.indexOf(0);if(end!==-1){
     const key=txt.decode(b.slice(0,end));if(key==='prompt'||key==='parameters'){
      let val='';if(type==='tEXt')val=txt.decode(b.slice(end+1));else if(type==='zTXt'&&b[end+1]===0)val=await inflate(b.slice(end+2));else if(type==='iTXt'){const first=b.indexOf(0,end+3),second=first<0?-1:b.indexOf(0,first+1);if(second>=0)val=b[end+1]===1?await inflate(b.slice(second+1)):txt.decode(b.slice(second+1))}
      if(key==='prompt')prompt=val;else parameters=val;
     }
    }
   }
   off+=len+12;if(type==='IEND')break;
  }
  if(prompt){try{const m=fromGraph(JSON.parse(prompt));if(m)return publicProfile(m)}catch{}}
  return publicProfile(fromParameters(parameters));
 }
 root.StarsGeneration={read,publicProfile};
})(typeof window==='undefined'?globalThis:window);
