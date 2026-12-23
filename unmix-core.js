/* Reversible Gilbert-curve displacement, compatible with the supplied
   Xiaofanqie reference's pixel ordering. No image metadata is retained. */
(function(root){
 'use strict';
 function curve(width,height){
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>16777216)throw new Error('图片像素超出支持范围');
  const order=new Uint32Array(width*height);let cursor=0;
  function fill(x,y,ax,ay,bx,by){
   const w=Math.abs(ax+ay),h=Math.abs(bx+by),dx=Math.sign(ax),dy=Math.sign(ay),ex=Math.sign(bx),ey=Math.sign(by);
   if(h===1){let p=x+y*width;const step=dx+dy*width;for(let i=0;i<w;i++,p+=step)order[cursor++]=p;return}
   if(w===1){let p=x+y*width;const step=ex+ey*width;for(let i=0;i<h;i++,p+=step)order[cursor++]=p;return}
   let a=Math.floor(ax/2),b=Math.floor(ay/2),c=Math.floor(bx/2),d=Math.floor(by/2);
   if(2*w>3*h){
    if(Math.abs(a+b)%2&&w>2){a+=dx;b+=dy}
    fill(x,y,a,b,bx,by);fill(x+a,y+b,ax-a,ay-b,bx,by);
   }else{
    if(Math.abs(c+d)%2&&h>2){c+=ex;d+=ey}
    fill(x,y,c,d,a,b);fill(x+c,y+d,ax,ay,bx-c,by-d);
    fill(x+ax-dx+c-ex,y+ay-dy+d-ey,-c,-d,-(ax-a),-(ay-b));
   }
  }
  if(width>=height)fill(0,0,width,0,0,height);else fill(0,0,0,height,width,0);
  if(cursor!==order.length)throw new Error('像素路径异常');
  return order;
 }
 function transformRGBA(buffer,width,height,decode=true){
  const order=curve(width,height),n=order.length,offset=Math.round((Math.sqrt(5)-1)/2*n)%n;
  if(!(buffer instanceof ArrayBuffer)||buffer.byteLength!==4*n)throw new Error('图像尺寸与像素数据不一致');
  const src=new Uint32Array(buffer),out=new Uint32Array(n);
  for(let i=0,j=offset;i<n;i++,j=(j+1===n?0:j+1)){
   if(decode)out[order[i]]=src[order[j]];else out[order[j]]=src[order[i]];
  }
  return out.buffer;
 }
 const api={curve,transformRGBA};
 if(typeof module!=='undefined' && module.exports)module.exports=api;else root.StarsUnmix=api;
})(typeof self!=='undefined'?self:globalThis);
