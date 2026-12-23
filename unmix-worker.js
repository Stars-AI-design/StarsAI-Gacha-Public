'use strict';
importScripts('unmix-core.js?v=20');
self.onmessage=({data:{buffer,width,height}})=>{
 try{const output=StarsUnmix.transformRGBA(buffer,width,height,true);self.postMessage({output,width,height},[output])}
 catch(e){self.postMessage({error:String(e?.message||e)})}
};
