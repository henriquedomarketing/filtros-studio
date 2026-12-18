// One horizontal rectangle for every customer, independent of the original image ratio.
import {readCreativeImage,canvasPNG} from './creative-render.js?v=20261218-logo-rectangle';
import {LOGO_FRAME_WIDTH,LOGO_FRAME_HEIGHT} from './creative-core.js?v=20261218-logo-rectangle';
export {LOGO_FRAME_WIDTH,LOGO_FRAME_HEIGHT};
const limit=(v,min,max,fallback=0)=>Number.isFinite(Number(v))?Math.max(min,Math.min(max,Number(v))):fallback;
export function logoFrameGeometry(iw,ih,{mode='contain',zoom=100,x=0,y=0}={}){
  if(!(iw>0&&ih>0))throw Error('Logo sem dimensões válidas.');
  const ratio=(mode==='cover'?Math.max:Math.min)(LOGO_FRAME_WIDTH/iw,LOGO_FRAME_HEIGHT/ih)*limit(zoom,10,500,100)/100;
  const w=iw*ratio,h=ih*ratio,travelX=Math.abs(LOGO_FRAME_WIDTH-w)/2,travelY=Math.abs(LOGO_FRAME_HEIGHT-h)/2;
  return {w,h,x:(LOGO_FRAME_WIDTH-w)/2+travelX*limit(x,-100,100)/100,y:(LOGO_FRAME_HEIGHT-h)/2+travelY*limit(y,-100,100)/100,travelX,travelY};
}
export function logoFrameSource(image){
  // Find transparent padding conservatively. A one-pixel guard in the
  // bounded scan preserves soft antialiased edges.
  const w=image.naturalWidth,h=image.naturalHeight,ratio=Math.min(1,1600/Math.max(w,h));
  const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*ratio));c.height=Math.max(1,Math.round(h*ratio));
  const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,c.width,c.height);
  const {data}=ctx.getImageData(0,0,c.width,c.height);let left=c.width,top=c.height,right=-1,bottom=-1;
  for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){if(!data[(y*c.width+x)*4+3])continue;left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y)}
  if(right<0||bottom<0)throw Error('A logo está totalmente transparente.');
  const x=Math.max(0,Math.floor((left-1)*w/c.width)),y=Math.max(0,Math.floor((top-1)*h/c.height));
  return {x,y,w:Math.min(w,Math.ceil((right+2)*w/c.width))-x,h:Math.min(h,Math.ceil((bottom+2)*h/c.height))-y};
}
export function drawLogoFrame(canvas,image,settings,trimmed=null){
  if(canvas.width!==LOGO_FRAME_WIDTH)canvas.width=LOGO_FRAME_WIDTH;if(canvas.height!==LOGO_FRAME_HEIGHT)canvas.height=LOGO_FRAME_HEIGHT;
  const ctx=canvas.getContext('2d');ctx.clearRect(0,0,LOGO_FRAME_WIDTH,LOGO_FRAME_HEIGHT);
  const source=settings.trim&&trimmed?trimmed:{x:0,y:0,w:image.naturalWidth,h:image.naturalHeight};
  const box=logoFrameGeometry(source.w,source.h,settings);
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  ctx.drawImage(image,source.x,source.y,source.w,source.h,box.x,box.y,box.w,box.h);
  return box;
}
export function logoFrameMarkup(hasExisting=false){
  return '<div class="logo-frame-editor" data-logo-frame>'+
    (hasExisting?'<button type="button" class="btn logo-frame-existing" data-logo-current>Ajustar logo atual</button>':'')+
    '<p data-logo-status role="status" class="muted">O arquivo pode ser horizontal, quadrado ou vertical.</p>'+
    '<div data-logo-controls hidden><div class="logo-frame-preview"><canvas data-logo-canvas width="1080" height="540" aria-label="Prévia retangular da logo. Arraste para posicionar."></canvas></div>'+
    '<p class="logo-frame-caption">1080 × 540 · fundo transparente</p>'+
    '<div class="logo-frame-modes" role="group" aria-label="Modo de enquadramento"><button type="button" class="btn" data-logo-mode="contain" aria-pressed="true">Encaixar inteira</button><button type="button" class="btn" data-logo-mode="cover" aria-pressed="false">Preencher / recortar</button></div>'+
    '<label class="creative-field">Zoom <span class="logo-frame-value" data-logo-zoom-value>100%</span><input type="range" data-logo-zoom min="10" max="500" value="100"></label>'+
    '<div class="creative-two"><label class="creative-field">Horizontal<input type="range" data-logo-x min="-100" max="100" step="0.1" value="0"></label><label class="creative-field">Vertical<input type="range" data-logo-y min="-100" max="100" step="0.1" value="0"></label></div>'+
    '<label class="creative-check"><input type="checkbox" data-logo-trim> Remover margens transparentes</label>'+
    '<div class="logo-frame-actions"><button type="button" class="btn" data-logo-reset>Restaurar enquadramento</button>'+(hasExisting?'<button type="button" class="btn" data-logo-cancel>Cancelar ajuste</button>':'')+'</div></div></div>';
}
export function mountLogoFrame(form,{validateFile=async()=>{},readExisting=null,notify=()=>{}}={}){
  const root=form.querySelector('[data-logo-frame]'),input=form.querySelector('[name=logo]');
  if(!root||!input)throw Error('Editor da logo indisponível.');
  const $=selector=>root.querySelector(selector),preview=$('[data-logo-canvas]'),controls=$('[data-logo-controls]'),status=$('[data-logo-status]'),zoom=$('[data-logo-zoom]'),xs=$('[data-logo-x]'),ys=$('[data-logo-y]'),trim=$('[data-logo-trim]');
  let image=null,bounds=null,box=null,error=null,source=null,pending=null,request=0,drag=null;
  const settings={mode:'contain',zoom:100,x:0,y:0,trim:false};
  const report=message=>{status.textContent=message};
  function paint(){
    if(!image)return;
    box=drawLogoFrame(preview,image,settings,bounds);
    zoom.value=settings.zoom;xs.value=settings.x;ys.value=settings.y;trim.checked=settings.trim;
    xs.disabled=box.travelX<.01;ys.disabled=box.travelY<.01;
    $('[data-logo-zoom-value]').textContent=settings.zoom+'%';
    for(const b of root.querySelectorAll('[data-logo-mode]'))b.setAttribute('aria-pressed',String(b.dataset.logoMode===settings.mode));
  }
  function reset(){Object.assign(settings,{mode:'contain',zoom:100,x:0,y:0,trim:false});paint()}
  function clear(){request++;image=bounds=box=error=source=pending=drag=null;controls.hidden=true;input.value='';report('O arquivo pode ser horizontal, quadrado ou vertical.')}
  function load(kind,task){
    const token=++request;image=bounds=box=error=null;source=kind;controls.hidden=true;report('Carregando logo…');
    pending=(async()=>{
      try{
        const next=await task(),visible=logoFrameSource(next);
        if(token!==request||!root.isConnected)return;
        image=next;bounds=visible;controls.hidden=false;reset();
        report(kind==='existing'?'Ajustando a logo atual. Envie o original se precisar recuperar partes já recortadas.':'Arraste a logo dentro do retângulo ou use os controles abaixo.');
      }catch(e){if(token!==request)return;error=e;report(e.message||'Não foi possível abrir a logo.');notify(e.message||'Não foi possível abrir a logo.')}
    })();return pending;
  }
  input.addEventListener('change',()=>{const file=input.files[0];if(!file){clear();return}load('new',async()=>{await validateFile(file);return readCreativeImage(file)})});
  const existing=$('[data-logo-current]');if(existing)existing.onclick=()=>{if(!readExisting)return;input.value='';load('existing',readExisting)};
  const cancel=$('[data-logo-cancel]');if(cancel)cancel.onclick=clear;
  for(const b of root.querySelectorAll('[data-logo-mode]'))b.onclick=()=>{settings.mode=b.dataset.logoMode;settings.zoom=100;settings.x=settings.y=0;paint()};
  zoom.oninput=()=>{settings.zoom=Number(zoom.value);paint()};
  xs.oninput=()=>{settings.x=Number(xs.value);paint()};ys.oninput=()=>{settings.y=Number(ys.value);paint()};
  trim.onchange=()=>{settings.trim=trim.checked;settings.x=settings.y=0;paint()};
  $('[data-logo-reset]').onclick=reset;
  preview.onpointerdown=e=>{if(!image||e.button>0)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,offsetX:settings.x,offsetY:settings.y,travelX:box.travelX,travelY:box.travelY};preview.setPointerCapture?.(e.pointerId);e.preventDefault()};
  preview.onpointermove=e=>{if(!drag||drag.id!==e.pointerId)return;const r=preview.getBoundingClientRect(),ratioX=LOGO_FRAME_WIDTH/r.width,ratioY=LOGO_FRAME_HEIGHT/r.height;
    if(drag.travelX>.01)settings.x=limit(drag.offsetX+(e.clientX-drag.x)*ratioX/drag.travelX*100,-100,100);
    if(drag.travelY>.01)settings.y=limit(drag.offsetY+(e.clientY-drag.y)*ratioY/drag.travelY*100,-100,100);
    paint();e.preventDefault()
  };
  preview.onpointerup=preview.onpointercancel=preview.onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=null};
  return {async exportFile(){
    if(pending)await pending;
    if(error)throw error;if(!source||!image){if(input.files.length)throw Error('Carregue a logo antes de salvar.');return null}
    // Repaint at full resolution using exactly the current preview parameters.
    drawLogoFrame(preview,image,settings,bounds);return new File([await canvasPNG(preview)],'logo-1080x540.png',{type:'image/png'});
  }};
}
