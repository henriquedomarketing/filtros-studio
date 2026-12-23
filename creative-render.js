import {waveGeometry,isCreativeWave} from './creative-waves.js?v=20261218-waves';
import {bannerGeometry,isCreativeBanner} from './creative-banners.js';
import {rgba, fitBox, clamp, editableLayers, assertDesign, isEmbeddedImage, effectiveCornerRadii, roundedPathSegments, creativeIcons, isCreativeIcon, LOGO_FRAME_WIDTH, LOGO_FRAME_HEIGHT} from './creative-core.js?v=20261218-waves';
import {drawSmartLayers, loadSmartFonts, normalizeSmartTemplate, smartBounds} from './smart-filters.js?v=20261218-font-metrics';
function fill(ctx,l){
  const f=l.fill,s=f.stops;
  if(f.kind==='solid')return rgba(s[0]);
  const a=f.angle*Math.PI/180,dx=Math.cos(a),dy=Math.sin(a),r=(Math.abs(l.w*dx)+Math.abs(l.h*dy))/2;
  const g=f.kind==='radial'?ctx.createRadialGradient(l.w/2,l.h/2,0,l.w/2,l.h/2,Math.max(l.w,l.h)/2):ctx.createLinearGradient(l.w/2-dx*r,l.h/2-dy*r,l.w/2+dx*r,l.h/2+dy*r);
  for(const p of [...s].sort((a,b)=>a.offset-b.offset))g.addColorStop(clamp(p.offset,0,1),rgba(p));return g;
}
function traceRoundedBox(ctx,x,y,w,h,l){
  const [tl,tr,br,bl]=effectiveCornerRadii(l,w,h);
  ctx.moveTo(x+tl,y);
  ctx.lineTo(x+w-tr,y);if(tr)ctx.arcTo(x+w,y,x+w,y+tr,tr);else ctx.lineTo(x+w,y);
  ctx.lineTo(x+w,y+h-br);if(br)ctx.arcTo(x+w,y+h,x+w-br,y+h,br);else ctx.lineTo(x+w,y+h);
  ctx.lineTo(x+bl,y+h);if(bl)ctx.arcTo(x,y+h,x,y+h-bl,bl);else ctx.lineTo(x,y+h);
  ctx.lineTo(x,y+tl);if(tl)ctx.arcTo(x,y,x+tl,y,tl);else ctx.lineTo(x,y);
  ctx.closePath();
}
function traceRoundedPath(ctx,points,l){
  const segments=roundedPathSegments(points,l.w,l.h,l.radius);
  if(!segments.length)return;
  const start=segments[0].curve[0];ctx.moveTo(start.x,start.y);
  for(let i=0;i<segments.length;i++){
    const {curve,corner,roundedEnd}=segments[i],a=curve[1],b=curve[2],p=curve[3];
    ctx.bezierCurveTo(a.x,a.y,b.x,b.y,p.x,p.y);
    if(roundedEnd){const next=segments[(i+1)%segments.length].curve[0];ctx.quadraticCurveTo(corner.x,corner.y,next.x,next.y)}
  }
  ctx.closePath();
}
// Combine contours with the even-odd rule for real transparent cutouts.
// Transform the vector (not the context) so gradients remain in layer coordinates.
export function paintCreativeIcon(ctx,l){
  if(!isCreativeIcon(l.icon))return;
  const glyph=new Path2D(creativeIcons[l.icon].path),unit=new Path2D();
  if(l.iconStyle==='badge'){
    unit.arc(12,12,12,0,Math.PI*2);unit.closePath();
    unit.addPath(glyph,new DOMMatrix([.62,0,0,.62,4.56,4.56]));
  }else unit.addPath(glyph);
  const size=Math.min(l.w,l.h),scale=size/24,path=new Path2D();
  path.addPath(unit,new DOMMatrix([scale,0,0,scale,(l.w-size)/2,(l.h-size)/2]));
  ctx.fill(path,'evenodd');
}
// The frame, interior and glyph never overlap; alpha 0 produces a real hole.
export function paintCreativeBanner(ctx,l){
  if(!isCreativeBanner(l.bannerStyle)||!isCreativeIcon(l.icon))return;
  const g=bannerGeometry(l.bannerStyle,l.w,l.h,l.iconSide,l.radius);
  const glyph=new Path2D(),size=g.glyph.size/24;
  glyph.addPath(new Path2D(creativeIcons[l.icon].path),new DOMMatrix([size,0,0,size,g.glyph.x,g.glyph.y]));
  const body=new Path2D(g.outer);
  if(g.inside)body.addPath(new Path2D(g.inside));
  if(!g.glyphInInterior)body.addPath(glyph);
  ctx.fill(body,'evenodd');
  if(g.inside&&l.interiorFill.alpha>0){
    const inside=new Path2D(g.inside);if(g.glyphInInterior)inside.addPath(glyph);
    ctx.fillStyle=rgba(l.interiorFill);ctx.fill(inside,'evenodd');
  }
  if(l.glyphFill.alpha>0){ctx.fillStyle=rgba(l.glyphFill);ctx.fill(glyph,'evenodd')}
}
// Composite the disjoint regions on a transparent scratch surface using
// additive coverage. This avoids dark / transparent seams at shared curves
// and applies the layer opacity exactly once when drawn on the artwork.
let waveSurface=null;
export function paintCreativeWave(ctx,l,rasterScale=1){
  if(!isCreativeWave(l.waveStyle))return;
  const regions=waveGeometry(l.waveStyle,l.w,l.h,{flipX:l.waveFlipX,flipY:l.waveFlipY});
  if(!waveSurface)waveSurface=document.createElement('canvas');
  const width=Math.max(1,Math.min(2160,Math.ceil(l.w*rasterScale))),height=Math.max(1,Math.min(3840,Math.ceil(l.h*rasterScale)));
  if(waveSurface.width!==width)waveSurface.width=width;if(waveSurface.height!==height)waveSurface.height=height;
  const c=waveSurface.getContext('2d');c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,width,height);
  c.setTransform(width/l.w,0,0,height/l.h,0,0);c.globalAlpha=1;c.globalCompositeOperation='lighter';
  for(const {part,path} of regions){
    if(part==='main')c.fillStyle=fill(c,l);
    else {const stop=l.waveFills?.[part];if(!stop||stop.alpha<=0)continue;c.fillStyle=rgba(stop)}
    c.fill(new Path2D(path));
  }
  ctx.drawImage(waveSurface,0,0,l.w,l.h);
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
// Render a rectangular, unmistakable guide in the exact area of a normalized logo.
export function paintCreativeLogoPlaceholder(ctx,l){
  const b=fitBox(LOGO_FRAME_WIDTH,LOGO_FRAME_HEIGHT,l.w,l.h),stroke=Math.min(6,b.h*.06);
  ctx.fillStyle='#224ab6';ctx.fillRect(b.x,b.y,b.w,b.h);
  ctx.strokeStyle='#a5c4ff';ctx.lineWidth=stroke;ctx.setLineDash([]);
  ctx.strokeRect(b.x+stroke/2,b.y+stroke/2,b.w-stroke,b.h-stroke);
  ctx.fillStyle='#ffffff';ctx.font='bold '+Math.max(1,Math.min(b.w*.23,b.h*.38))+'px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillText('LOGO',b.x+b.w/2,b.y+b.h/2,b.w*.85);
}
// Shared painter: thumbnails use the very same vectors, fills, images and
// logo geometry as the full-size artwork, without allocating a full PNG.
function paintCreativeLayer(ctx,l,{logo=null,placeholder=true,pending=[],rasterScale=1}={}){
    ctx.save();ctx.translate(l.x+l.w/2,l.y+l.h/2);ctx.rotate(l.rotation*Math.PI/180);ctx.translate(-l.w/2,-l.h/2);ctx.globalAlpha=l.opacity;
    if(l.type!=='image'&&l.type!=='logo'&&l.type!=='wave')ctx.fillStyle=fill(ctx,l);ctx.beginPath();
    if(l.type==='rect'){traceRoundedBox(ctx,0,0,l.w,l.h,l);ctx.fill()}
    else if(l.type==='ellipse'){ctx.ellipse(l.w/2,l.h/2,l.w/2,l.h/2,0,0,Math.PI*2);ctx.fill()}
    else if(l.type==='triangle'){traceRoundedPath(ctx,[{x:.5,y:0},{x:1,y:1},{x:0,y:1}],l);ctx.fill()}
    else if(l.type==='path'&&l.points.length){traceRoundedPath(ctx,l.points,l);ctx.fill()}
    else if(l.type==='icon'){paintCreativeIcon(ctx,l)}
    else if(l.type==='banner'){paintCreativeBanner(ctx,l)}
    else if(l.type==='wave'){paintCreativeWave(ctx,l,rasterScale)}
    else if(l.type==='image'){const entry=cachedImage(l.src);if(entry?.ready){const im=entry.im,b=fitBox(im.naturalWidth,im.naturalHeight,l.w,l.h);if(effectiveCornerRadii(l,b.w,b.h).some(r=>r>0)){traceRoundedBox(ctx,b.x,b.y,b.w,b.h,l);ctx.clip()}ctx.drawImage(im,b.x,b.y,b.w,b.h)}else if(entry)pending.push(entry.promise)}
    else if(l.type==='logo'){if(logo){const b=fitBox(logo.naturalWidth,logo.naturalHeight,l.w,l.h);ctx.drawImage(logo,b.x,b.y,b.w,b.h)}else if(placeholder){paintCreativeLogoPlaceholder(ctx,l)}}
    ctx.restore();
}
export function creativeThumbnailBounds(layer){
  const w=Math.max(1,Number(layer.w)||1),h=Math.max(1,Number(layer.h)||1);
  const angle=(Number(layer.rotation)||0)*Math.PI/180,c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle));
  return {width:w*c+h*s,height:w*s+h*c};
}
export function paintCreativeThumbnail(canvas,layer,{logo=null}={}){
  const token={};renderVersions.set(canvas,token);
  const size=96;if(canvas.width!==size)canvas.width=size;if(canvas.height!==size)canvas.height=size;
  const ctx=canvas.getContext('2d');ctx.clearRect(0,0,size,size);
  const l={...layer,x:0,y:0,hidden:false};
  const pending=[];
  // Each text preview uses the actual font/word(s), cropped to the text's
  // measured bounds rather than the usually much wider text box.
  if(l.type==='text'){
    const [smart]=editableLayers({layers:[l]});if(!smart)return;
    // A short sample remains readable even when the original sentence is long.
    smart.text=Array.from((smart.text||'Aa').trim().split(/\s+/)[0]||'Aa').slice(0,6).join('');
    // White or light text needs a contrasting thumbnail background, not the
    // same checkerboard used for shapes and transparent photos.
    const hex=l.fill?.stops?.[0]?.color||'#000000';
    if(/^#[0-9a-f]{6}$/i.test(hex)){
      const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
      if(r*.299+g*.587+b*.114>145){ctx.fillStyle='#29364b';ctx.fillRect(0,0,size,size)}
    }
    const b=smartBounds(ctx,smart),scale=Math.min(82/Math.max(1,b.width),76/Math.max(1,b.height));
    ctx.save();ctx.translate(size/2,size/2);ctx.scale(scale,scale);ctx.translate(-b.left-b.width/2,-b.top-b.height/2);
    drawSmartLayers(ctx,{version:1,height:1920,layers:[smart],fonts:[]});ctx.restore();
  }else{
    const b=creativeThumbnailBounds(l),scale=Math.min(82/b.width,82/b.height);
    ctx.save();ctx.translate(size/2,size/2);ctx.scale(scale,scale);ctx.translate(-l.w/2,-l.h/2);
    // Hidden layers stay identifiable; the list itself marks them as hidden.
    // A zero group opacity can still be inspected by showing its underlying fill.
    l.opacity=l.opacity===0?1:l.opacity;
    paintCreativeLayer(ctx,l,{logo,placeholder:true,pending,rasterScale:Math.min(1,scale)});ctx.restore();
  }
  if(pending.length)Promise.all(pending).then(()=>{if(renderVersions.get(canvas)===token&&canvas.isConnected!==false)paintCreativeThumbnail(canvas,layer,{logo})}).catch(()=>{});
}
export function paintCreative(canvas,d,{logo=null,includeText=true,placeholder=true}={}){
  const token={};renderVersions.set(canvas,token);const pending=[];
  if(canvas.width!==1080)canvas.width=1080;if(canvas.height!==d.height)canvas.height=d.height;
  const ctx=canvas.getContext('2d');ctx.clearRect(0,0,1080,d.height);
  for(const l of d.layers){
    if(l.hidden||l.type==='text')continue;
    paintCreativeLayer(ctx,l,{logo,placeholder,pending});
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
