import {rgba, fitBox, clamp, editableLayers, assertDesign, isEmbeddedImage} from './creative-core.js';
import {drawSmartLayers, loadSmartFonts, normalizeSmartTemplate} from './smart-filters.js';
function fill(ctx,l){
  const f=l.fill,s=f.stops;
  if(f.kind==='solid')return rgba(s[0]);
  const a=f.angle*Math.PI/180,dx=Math.cos(a),dy=Math.sin(a),r=(Math.abs(l.w*dx)+Math.abs(l.h*dy))/2;
  const g=f.kind==='radial'?ctx.createRadialGradient(l.w/2,l.h/2,0,l.w/2,l.h/2,Math.max(l.w,l.h)/2):ctx.createLinearGradient(l.w/2-dx*r,l.h/2-dy*r,l.w/2+dx*r,l.h/2+dy*r);
  for(const p of [...s].sort((a,b)=>a.offset-b.offset))g.addColorStop(clamp(p.offset,0,1),rgba(p));return g;
}
const embeddedImages=new Map(), renderVersions=new WeakMap();
function cachedImage(src){
  if(!isEmbeddedImage(src))return null;
  if(embeddedImages.has(src))return embeddedImages.get(src);
  const im=new Image(),entry={im,ready:false,promise:null};
  entry.promise=new Promise((resolve,reject)=>{im.onload=()=>{entry.ready=true;resolve(im)};im.onerror=()=>reject(Error('Não foi possível carregar a imagem incorporada.'));im.src=src});
  if(embeddedImages.size>=120)embeddedImages.delete(embeddedImages.keys().next().value);
  embeddedImages.set(src,entry);return entry;
}
export async function prepareCreativeImages(d){
  await Promise.all(d.layers.filter(l=>l.type==='image'&&!l.hidden).map(l=>{const entry=cachedImage(l.src);if(!entry)throw Error('Imagem inválida.');return entry.promise}));
}
export function paintCreative(canvas,d,{logo=null,includeText=true,placeholder=true}={}){
  const token={};renderVersions.set(canvas,token);const pending=[];
  if(canvas.width!==1080)canvas.width=1080;if(canvas.height!==d.height)canvas.height=d.height;
  const ctx=canvas.getContext('2d');ctx.clearRect(0,0,1080,d.height);
  for(const l of d.layers){
    if(l.hidden||l.type==='text')continue;
    ctx.save();ctx.translate(l.x+l.w/2,l.y+l.h/2);ctx.rotate(l.rotation*Math.PI/180);ctx.translate(-l.w/2,-l.h/2);ctx.globalAlpha=l.opacity;
    if(l.type!=='image'&&l.type!=='logo')ctx.fillStyle=fill(ctx,l);ctx.beginPath();
    if(l.type==='rect'){ctx.roundRect(0,0,l.w,l.h,Math.min(l.radius,l.w/2,l.h/2));ctx.fill()}
    else if(l.type==='ellipse'){ctx.ellipse(l.w/2,l.h/2,l.w/2,l.h/2,0,0,Math.PI*2);ctx.fill()}
    else if(l.type==='triangle'){ctx.moveTo(l.w/2,0);ctx.lineTo(l.w,l.h);ctx.lineTo(0,l.h);ctx.closePath();ctx.fill()}
    else if(l.type==='path'&&l.points.length){const pts=l.points;ctx.moveTo(pts[0].x*l.w,pts[0].y*l.h);for(let i=1;i<=pts.length;i++){const p=pts[i%pts.length],prev=pts[i-1];ctx.bezierCurveTo((prev.x+prev.dx)*l.w,(prev.y+prev.dy)*l.h,(p.x-p.dx)*l.w,(p.y-p.dy)*l.h,p.x*l.w,p.y*l.h)}ctx.closePath();ctx.fill()}
    else if(l.type==='image'){const entry=cachedImage(l.src);if(entry?.ready){const im=entry.im,b=fitBox(im.naturalWidth,im.naturalHeight,l.w,l.h);ctx.drawImage(im,b.x,b.y,b.w,b.h)}else if(entry)pending.push(entry.promise)}
    else if(l.type==='logo'){if(logo){const b=fitBox(logo.naturalWidth,logo.naturalHeight,l.w,l.h);ctx.drawImage(logo,b.x,b.y,b.w,b.h)}else if(placeholder){ctx.strokeStyle='#8290ad';ctx.lineWidth=4;ctx.setLineDash([12,10]);ctx.strokeRect(0,0,l.w,l.h);ctx.fillStyle='#8290ad';ctx.font='32px Arial';ctx.textAlign='center';ctx.fillText('LOGO',l.w/2,l.h/2)}}
    ctx.restore();
  }
  if(includeText)drawSmartLayers(ctx,{version:1,height:d.height,layers:editableLayers(d),fonts:[]});
  if(pending.length)Promise.all(pending).then(()=>{if(renderVersions.get(canvas)===token)paintCreative(canvas,d,{logo,includeText,placeholder})}).catch(()=>{});
}
export function canvasPNG(canvas){return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Não foi possível gerar o PNG.')),'image/png'))}
export async function creativeArtifacts(d,logo){
  assertDesign(d);const layers=editableLayers(d),template=layers.length?normalizeSmartTemplate({version:1,height:d.height,layers,fonts:[]},d.height):null;
  if(template)await loadSmartFonts(template);
  await prepareCreativeImages(d);
  const canvas=document.createElement('canvas');paintCreative(canvas,d,{logo,includeText:false,placeholder:false});
  return {blob:await canvasPNG(canvas),template};
}
export async function readCreativeImage(input){
  if(!input)return null;const url=typeof input==='string'?input:URL.createObjectURL(input);
  try{const im=new Image();await new Promise((resolve,reject)=>{im.onload=resolve;im.onerror=()=>reject(Error('Imagem não reconhecida.'));im.src=url});return im}
  finally{if(typeof input!=='string')URL.revokeObjectURL(url)}
}
export async function normalizedLogo(file,scale=1,offsetX=0,offsetY=0){
  const im=await readCreativeImage(file),c=document.createElement('canvas');c.width=c.height=1080;
  const b=fitBox(im.naturalWidth,im.naturalHeight,1080,1080),w=b.w*clamp(scale,.1,1),h=b.h*clamp(scale,.1,1);
  c.getContext('2d').drawImage(im,(1080-w)/2+clamp(offsetX,-(1080-w)/2,(1080-w)/2),(1080-h)/2+clamp(offsetY,-(1080-h)/2,(1080-h)/2),w,h);
  return new File([await canvasPNG(c)],'logo-1080.png',{type:'image/png'});
}

// Raster uploads remain local and preserve transparency. Fit inside the snapshot size budget.
export async function importCreativeImage(file,budget=350000){
  if(!file||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Escolha uma imagem PNG, JPG ou WebP.');
  if(file.size>25*1024*1024)throw Error('A imagem deve ter até 25 MB.');
  if(budget<12000)throw Error('O modelo atingiu seu limite de imagens.');
  const im=await readCreativeImage(file),iw=im.naturalWidth,ih=im.naturalHeight;
  if(!iw||!ih)throw Error('Imagem inválida.');
  const c=document.createElement('canvas'),ctx=c.getContext('2d');
  for(const size of [1920,1440,1080,800,600,420,300,200]){
    const scale=Math.min(1,size/Math.max(iw,ih));c.width=Math.max(1,Math.round(iw*scale));c.height=Math.max(1,Math.round(ih*scale));ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(im,0,0,c.width,c.height);
    const png=c.toDataURL('image/png');if(png.length<=budget)return {src:png,width:iw,height:ih};
    for(const quality of [.92,.8,.65]){const webp=c.toDataURL('image/webp',quality);if(webp.startsWith('data:image/webp;')&&webp.length<=budget)return {src:webp,width:iw,height:ih};}
    if(scale===1&&size===200)break;
  }
  throw Error('Não foi possível ajustar a imagem ao espaço disponível. Use um arquivo mais leve.');
}
