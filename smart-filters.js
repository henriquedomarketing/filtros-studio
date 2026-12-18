// Independent editable-filter layers. No auth/storage writes in this module.
import {SMART_FONT_CATALOG, SMART_FONT_SAMPLE, SMART_FONT_ASCENT} from './smart-font-catalog.js?v=20261218-font-metrics';
export {SMART_FONT_CATALOG, SMART_FONT_SAMPLE};
export const SMART_FONTS=['Arial','Georgia',...SMART_FONT_CATALOG.map(f=>f.name)];
const catalogByName=new Map(SMART_FONT_CATALOG.map(f=>[f.name,f]));
export function smartFontStyle(name,weight){
  // Prefer the same shipped font on every OS; native Arial/Georgia have
  // different metrics and are not guaranteed to be installed on a phone.
  const alias=name==='Arial'?'Arimo':name==='Georgia'?'Libre Baskerville':name;
  const def=catalogByName.get(alias);
  if(!def)return {family:'"'+name+'"',weight:String(weight||400),hosted:false};
  const target=Number(weight||def.weight);
  return {family:'"'+def.family+'"',weight:String(target),hosted:true,ascent:SMART_FONT_ASCENT[def.family]};
}
export function smartFontDefaultWeight(name){return String(catalogByName.get(name)?.weight||400);}

const copy=o=>o==null?null:JSON.parse(JSON.stringify(o));
const limit=(v,min,max,fallback)=>Number.isFinite(Number(v))?Math.max(min,Math.min(max,Number(v))):fallback;
const hex=(v,fallback)=>/^#[a-f0-9]{6}$/i.test(v||'')?v:fallback;
// All distances are in document pixels (1080px wide), not screen pixels.
export function normalizeTextShadow(value){
  const s=value&&typeof value==='object'?value:{};
  return {color:hex(s.color,'#000000'),opacity:limit(s.opacity,0,1,.6),blur:limit(s.blur,0,120,8),distance:limit(s.distance,0,160,4),angle:limit(s.angle,0,360,90)};
}
export function textShadowGeometry(value){
  const s=normalizeTextShadow(value),rad=s.angle*Math.PI/180;
  const offset=n=>Math.round(n*100)/100||0;
  const rgb=[1,3,5].map(i=>parseInt(s.color.slice(i,i+2),16));
  return {...s,x:offset(Math.cos(rad)*s.distance),y:offset(Math.sin(rad)*s.distance),rgba:'rgba('+rgb.join(',')+','+s.opacity+')'};
}
export function textShadowCss(layer,scale=1){
  if(layer?.shadow!==true)return 'none';
  const s=textShadowGeometry(layer.shadowSettings);
  return s.x*scale+'px '+s.y*scale+'px '+s.blur*scale+'px '+s.rgba;
}
const fontData=/^data:(?:application\/(?:octet-stream|font-woff|x-font-ttf|x-font-opentype)|font\/(?:ttf|otf|woff2?));base64,[A-Za-z0-9+/=]+$/;
export function smartLayer(text='Novo texto',props={}){
  return {id:crypto.randomUUID(),text,x:90,y:100,width:900,size:82,font:'Montserrat',weight:'700',color:'#ffffff',align:'center',lineHeight:1.15,stroke:0,strokeColor:'#000000',shadow:false,italic:false,underline:false,strike:false,uppercase:false,canEdit:true,canMove:true,canResize:true,...props};
}
export function normalizeSmartTemplate(value,height){
  if(!value||value.version!==1||![1350,1920].includes(value.height)||!Array.isArray(value.layers))return null;
  const fonts=(Array.isArray(value.fonts)?value.fonts:[]).filter(f=>/^FSFont_[a-f0-9-]{36}$/.test(f?.id||'')&&typeof f.data==='string'&&f.data.length<=420000&&fontData.test(f.data)).slice(0,3).map(f=>({id:f.id,label:String(f.label||'Fonte personalizada').slice(0,70),data:f.data}));
  const allowed=[...SMART_FONTS,...fonts.map(f=>f.id)],h=height||value.height,ids=new Set();
  const layers=value.layers.slice(0,30).filter(l=>l&&typeof l.id==='string'&&!ids.has(l.id)&&ids.add(l.id)).map(l=>{
    const width=limit(l.width,40,1080,900);
    return {id:l.id.slice(0,80),text:String(l.text||'').normalize('NFC').slice(0,400),x:limit(l.x,-width,1080,90),y:limit(Number(l.y)*h/value.height,0,h-12,100),width,size:limit(l.size,12,500,82),font:allowed.includes(l.font)?l.font:'Montserrat',weight:['100','200','300','400','500','600','700','800','900'].includes(String(l.weight))?String(l.weight):'700',color:hex(l.color,'#ffffff'),align:['left','center','right'].includes(l.align)?l.align:'center',lineHeight:limit(l.lineHeight,.85,2,1.15),stroke:limit(l.stroke,0,18,0),strokeColor:hex(l.strokeColor,'#000000'),shadow:l.shadow===true,...(l.shadowSettings&&typeof l.shadowSettings==='object'?{shadowSettings:normalizeTextShadow(l.shadowSettings)}:{}),italic:l.italic===true,underline:l.underline===true,strike:l.strike===true,uppercase:l.uppercase===true,canEdit:l.canEdit===true,canMove:l.canMove===true,canResize:l.canResize===true};
  });
  return {version:1,height:h,layers,fonts};
}
export function cloneSmartTemplate(value,height){return normalizeSmartTemplate(copy(value),height);}
const loads=new Map();
function fontString(layer){const style=smartFontStyle(layer.font,layer.weight);return (layer.italic?'italic ':'')+style.weight+' '+layer.size+'px '+style.family+', Arial, sans-serif';}
export async function loadSmartFonts(template){
  if(!template||typeof document==='undefined'||!document.fonts)return;
  for(const f of template.fonts||[]){
    if(!loads.has(f.id)){loads.set(f.id,(async()=>{const face=new FontFace(f.id,'url("'+f.data+'")');await face.load();document.fonts.add(face)})().catch(e=>{loads.delete(f.id);throw e}));}
    await loads.get(f.id);
  }
  for(const l of template.layers){
    const style=smartFontStyle(l.font,l.weight),key=(l.italic?'italic ':'')+style.weight+' '+style.family;
    if(!loads.has(key)){
      loads.set(key,(async()=>{const faces=await document.fonts.load(fontString(l),SMART_FONT_SAMPLE);if(style.hosted&&!faces.length)throw Error('Fonte indisponível: '+l.font);})().catch(e=>{loads.delete(key);throw e}));
    }
    await loads.get(key);
  }
}
export function wrapSmartText(ctx,l){
  ctx.font=fontString(l);const lines=[];
  for(const p of (l.uppercase?l.text.toLocaleUpperCase('pt-BR'):l.text).normalize('NFC').split('\n')){
    if(!p){lines.push('');continue}
    let line='';
    for(const word of p.split(/\s+/)){
      const candidate=line?line+' '+word:word;
      if(ctx.measureText(candidate).width<=l.width){line=candidate;continue}
      if(line)lines.push(line);line='';
      for(const char of Array.from(word)){if(line&&ctx.measureText(line+char).width>l.width){lines.push(line);line=char}else line+=char}
    }
    lines.push(line);
  }
  return lines.slice(0,30);
}
export function smartBounds(ctx,l){const lines=wrapSmartText(ctx,l),width=Math.min(l.width,Math.max(l.size*.65,...lines.map(x=>ctx.measureText(x).width)));return {left:l.x+(l.align==='center'?(l.width-width)/2:l.align==='right'?l.width-width:0),top:l.y,width,height:Math.max(l.size,lines.length*l.size*l.lineHeight),lines};}
// Use an explicit alphabetic baseline in document pixels. Browser-specific
// interpretations of 'top' used different ascent tables for the same font.
// In the user's Open Sans title the difference is ~0.304em (96px at 315px).
export function smartBaselineOffset(ctx,l){
  const style=smartFontStyle(l.font,l.weight);
  if(Number.isFinite(style.ascent))return style.ascent*l.size;
  // Imported fonts are not in the shipped metrics table. Anchor to a stable
  // reference glyph, not the text being edited or the native em-box ascent.
  const cap=ctx.measureText('H').actualBoundingBoxAscent;
  return Number.isFinite(cap)&&cap>0?cap+l.size*.05:l.size*.8;
}
export function drawSmartLayers(ctx,template,skipId=null){
  if(!template)return;
  for(const l of template.layers){if(l.id===skipId||!l.text)continue;ctx.save();ctx.font=fontString(l);ctx.textBaseline='alphabetic';const b=smartBounds(ctx,l);const baseline=smartBaselineOffset(ctx,l);ctx.textAlign=l.align;ctx.fillStyle=l.color;ctx.lineJoin='round';const x=l.x+(l.align==='center'?l.width/2:l.align==='right'?l.width:0);
    if(l.shadow===true){const s=textShadowGeometry(l.shadowSettings);ctx.shadowColor=s.rgba;ctx.shadowBlur=s.blur;ctx.shadowOffsetX=s.x;ctx.shadowOffsetY=s.y}
    b.lines.forEach((line,i)=>{const top=l.y+i*l.size*l.lineHeight,y=top+baseline;if(l.stroke){ctx.lineWidth=l.stroke;ctx.strokeStyle=l.strokeColor;ctx.strokeText(line,x,y)}ctx.fillText(line,x,y);
      if((l.underline||l.strike)&&line){const width=ctx.measureText(line).width,left=x-(l.align==='center'?width/2:l.align==='right'?width:0),thickness=Math.max(1,l.size*.045);if(l.underline)ctx.fillRect(left,y+l.size*.08,width,thickness);if(l.strike)ctx.fillRect(left,y-l.size*.30,width,thickness);}
    });ctx.restore();}
}
// A second tap must be on the same text, near the first tap.
export function createTextTapTracker(){
  let last=null;
  return {
    reset(){last=null},
    tap(id,event,at=Date.now()){
      if(!id){last=null;return false}
      const next={id,at,x:event.clientX,y:event.clientY,type:event.pointerType||'mouse'};
      const twice=last&&last.id===id&&last.type===next.type&&at>=last.at&&at-last.at<=550&&Math.hypot(next.x-last.x,next.y-last.y)<=28;
      last=twice?null:next;return !!twice;
    }
  };
}
export function createSmartLayerEditor(stage,template,{admin=false,original=template,onChange=()=>{},onSelect=()=>{}}={}){
  const model=template,origin=copy(original),root=document.createElement('div');root.className='fs-smart-layer-root';
  const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=model.height;canvas.setAttribute('aria-hidden','true');canvas.className='fs-smart-text-canvas';root.append(canvas);
  const ctx=canvas.getContext('2d'),hits=document.createElement('div');hits.className='fs-smart-hits';root.append(hits);
  const selection=document.createElement('div');selection.className='fs-smart-selected';selection.hidden=true;
  const handle=document.createElement('button');handle.type='button';handle.className='fs-smart-resize';handle.setAttribute('aria-label','Redimensionar texto');selection.append(handle);
  const restore=document.createElement('button');restore.type='button';restore.className='fs-smart-restore';restore.textContent='Restaurar';restore.hidden=admin;selection.append(restore);
  const leftWidth=document.createElement('button'),rightWidth=document.createElement('button');for(const [el,side,label] of [[leftWidth,'left','Ajustar margem esquerda da caixa de texto'],[rightWidth,'right','Ajustar margem direita da caixa de texto']]){el.type='button';el.className='fs-smart-width-handle fs-smart-width-'+side;el.setAttribute('aria-label',label);selection.append(el)}root.append(selection);
  const entry=document.createElement('textarea');entry.className='fs-smart-inline';entry.hidden=true;entry.maxLength=400;entry.setAttribute('aria-label','Editar texto diretamente na arte');root.append(entry);stage.append(root);
  let selected=null,editing=null,disposed=false,gesture=null,pointers=new Map(),targets=new Map();
  const textTaps=createTextTapTracker();
  const eligible=l=>admin||l.canEdit||l.canMove||l.canResize;
  const permitted=(l,key)=>admin||l?.[key];
  const layer=()=>model.layers.find(l=>l.id===selected);
  function place(el,b){el.style.left=b.left/1080*100+'%';el.style.top=b.top/model.height*100+'%';el.style.width=b.width/1080*100+'%';el.style.height=b.height/model.height*100+'%'}
  function paint(){if(disposed)return;ctx.clearRect(0,0,1080,model.height);drawSmartLayers(ctx,model,editing);const retained=new Set();
    for(const l of model.layers){if(!eligible(l))continue;retained.add(l.id);let t=targets.get(l.id);
      if(!t){t=document.createElement('button');t.type='button';t.className='fs-smart-hit';t.dataset.layer=l.id;hits.append(t);targets.set(l.id,t);t.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&permitted(l,'canEdit')){e.preventDefault();select(l.id);edit()}});}
      t.setAttribute('aria-label','Texto: '+(l.text||'sem conteúdo'));place(t,smartBounds(ctx,l));t.hidden=editing===l.id;}
    for(const [id,t] of targets){if(!retained.has(id)){t.remove();targets.delete(id)}}
    const l=layer();selection.hidden=!l||!!editing;if(l){const b=smartBounds(ctx,l),left=Math.max(0,l.x),right=Math.min(1080,l.x+l.width);place(selection,{...b,left,width:Math.max(20,right-left)});handle.hidden=leftWidth.hidden=rightWidth.hidden=!permitted(l,'canResize');restore.hidden=admin}
  }
  function changed(){onChange(model);paint();}
  function select(id){if(id!==selected)textTaps.reset();if(editing&&editing!==id)finish();selected=id;onSelect(layer());paint();}
  function edit(){const l=layer();if(!l||!permitted(l,'canEdit'))return;textTaps.reset();editing=l.id;const b=smartBounds(ctx,l);const scale=stage.clientWidth/1080;entry.hidden=false;entry.value=l.text;const style=smartFontStyle(l.font,l.weight);entry.style.fontFamily=style.family+',Arial';entry.style.fontWeight=style.weight;entry.style.fontStyle=l.italic?'italic':'normal';entry.style.textDecoration=[l.underline?'underline':'',l.strike?'line-through':''].filter(Boolean).join(' ')||'none';entry.style.textTransform=l.uppercase?'uppercase':'none';entry.style.fontSize=Math.max(16,l.size*scale)+'px';entry.style.textAlign=l.align;entry.style.color=l.color;entry.style.lineHeight=l.lineHeight;entry.style.textShadow=textShadowCss(l,scale);const editWidth=Math.max(120,Math.min(l.width,1080));place(entry,{left:limit(l.x,0,1080-editWidth,0),top:l.y,width:editWidth,height:Math.max(b.height+12,50/Math.max(scale,.01))});entry.focus({preventScroll:true});entry.select();paint();}
  function finish(){if(!editing)return;const l=model.layers.find(x=>x.id===editing);if(l)l.text=entry.value.normalize('NFC').slice(0,400);editing=null;entry.hidden=true;entry.blur();changed();onSelect(layer());}
  entry.addEventListener('input',()=>{const l=layer();if(!l)return;l.text=entry.value.normalize('NFC');const b=smartBounds(ctx,l);entry.style.height=Math.max(b.height/model.height*100,6)+'%';onChange(model)});
  entry.addEventListener('blur',finish);entry.addEventListener('keydown',e=>{if(e.key==='Escape'||(e.key==='Enter'&&(e.ctrlKey||e.metaKey))){e.preventDefault();finish()}});
  // Do not allow a text gesture to bubble into the existing background-framing gestures.
  for(const name of ['pointerdown','pointermove','pointerup','pointercancel','click'])entry.addEventListener(name,e=>e.stopPropagation());
  restore.addEventListener('pointerdown',e=>e.stopPropagation());restore.onclick=e=>{e.stopPropagation();const originalLayer=origin.layers.find(l=>l.id===selected),i=model.layers.findIndex(l=>l.id===selected);if(i>=0&&originalLayer){model.layers[i]=copy(originalLayer);changed();onSelect(layer())}};
  function point(e){const r=stage.getBoundingClientRect();return {x:(e.clientX-r.left)*1080/r.width,y:(e.clientY-r.top)*model.height/r.height};}
  function rebase(){const l=layer();const pts=[...pointers.values()];if(!l||!pts.length)return;gesture.start=pts[0];gesture.x=l.x;gesture.y=l.y;gesture.size=l.size;gesture.width=l.width;gesture.boxLeft=Math.max(0,l.x);gesture.boxRight=Math.min(1080,l.x+l.width);gesture.mid=pts.length===2?{x:(pts[0].x+pts[1].x)/2,y:(pts[0].y+pts[1].y)/2}:pts[0];gesture.distance=pts.length===2?Math.hypot(pts[0].x-pts[1].x,pts[0].y-pts[1].y):1;}
  root.addEventListener('pointerdown',e=>{const t=e.target.closest?.('[data-layer]');if(!t&&e.target!==handle&&e.target!==leftWidth&&e.target!==rightWidth&&!gesture)return;if(e.button>0)return;const id=t?.dataset.layer||selected;if(!gesture){finish();select(id);if(!layer())return;gesture={id,tapX:e.clientX,tapY:e.clientY,kind:e.target===handle?'resize':e.target===leftWidth?'width-left':e.target===rightWidth?'width-right':'move',moved:false};}if(pointers.size>=2)return;pointers.set(e.pointerId,point(e));if(pointers.size===2)gesture.moved=true;rebase();try{root.setPointerCapture(e.pointerId)}catch{}e.stopPropagation();e.preventDefault()});
  root.addEventListener('pointermove',e=>{if(!gesture||!pointers.has(e.pointerId))return;e.stopPropagation();e.preventDefault();const l=layer();if(!l)return;const p=point(e);pointers.set(e.pointerId,p);const dx=p.x-gesture.start.x,dy=p.y-gesture.start.y;if(Math.hypot(e.clientX-gesture.tapX,e.clientY-gesture.tapY)>5)gesture.moved=true;const pts=[...pointers.values()];
    if(pts.length===1&&!gesture.moved)return;
    if(pts.length===2){const mid={x:(pts[0].x+pts[1].x)/2,y:(pts[0].y+pts[1].y)/2};if(permitted(l,'canResize')){const f=Math.hypot(pts[0].x-pts[1].x,pts[0].y-pts[1].y)/Math.max(1,gesture.distance);l.size=limit(Math.round(gesture.size*f),12,500,82);l.width=limit(Math.round(gesture.width*f),40,1080,900)}if(permitted(l,'canMove')){l.x=gesture.x+mid.x-gesture.mid.x;l.y=gesture.y+mid.y-gesture.mid.y}}
    else if(gesture.kind==='width-right'&&permitted(l,'canResize')){l.x=Math.min(1040,gesture.boxLeft);l.width=limit(gesture.boxRight-l.x+dx,40,1080-l.x,900)}
    else if(gesture.kind==='width-left'&&permitted(l,'canResize')){const right=Math.max(40,gesture.boxRight);l.x=limit(gesture.boxLeft+dx,0,right-40,0);l.width=right-l.x}
    else if(gesture.kind==='resize'&&permitted(l,'canResize')){const f=1+(dx+dy)/Math.max(180,gesture.width);l.size=limit(Math.round(gesture.size*f),12,500,82);l.width=limit(Math.round(gesture.width*f),40,1080,900)}
    else if(gesture.moved&&permitted(l,'canMove')){l.x=gesture.x+dx;l.y=gesture.y+dy}
    const bounds=smartBounds(ctx,l);l.x+=Math.max(0,-bounds.left)-Math.max(0,bounds.left+bounds.width-1080);l.y=limit(l.y,0,Math.max(0,model.height-Math.min(model.height,bounds.height)),0);changed();onSelect(l);
  });
  function end(e){
    if(!pointers.has(e.pointerId))return;e.stopPropagation();pointers.delete(e.pointerId);
    if(pointers.size){rebase();return}
    const g=gesture;gesture=null;
    if(e.type==='pointercancel'||!g||g.moved||g.kind!=='move'||Math.hypot(e.clientX-g.tapX,e.clientY-g.tapY)>5||!permitted(layer(),'canEdit')){textTaps.reset();return}
    if(textTaps.tap(g.id,e))edit();
  }
  root.addEventListener('pointerup',end);root.addEventListener('pointercancel',end);root.addEventListener('click',e=>e.stopPropagation());
  function clearSelection(e){if(!root.contains(e.target)){textTaps.reset();finish();select(null)}}stage.addEventListener('pointerdown',clearSelection);
  function refresh(){paint();loadSmartFonts(model).then(()=>paint()).catch(()=>paint());}
  refresh();
  return {model,selected:()=>selected,select,edit,flush:finish,refresh,destroy(){finish();disposed=true;stage.removeEventListener('pointerdown',clearSelection);root.remove();},reset(){finish();model.layers=copy(origin.layers);selected=null;changed();onSelect(null)}};
}
export async function readSmartFont(file){
  if(!file||file.size>300000||! /\.(ttf|otf|woff2?)$/i.test(file.name))throw Error('Use uma fonte TTF, OTF, WOFF ou WOFF2 de até 300 KB.');
  const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).replace(/^data:[^;]*;/,'data:application/octet-stream;'));r.onerror=reject;r.readAsDataURL(file)});
  const f={id:'FSFont_'+crypto.randomUUID(),label:file.name.replace(/\.[^.]+$/,'').slice(0,70),data};
  await loadSmartFonts({fonts:[f],layers:[]});return f;
}
export async function smartComposite(url,template){
  const img=new Image();await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('PNG indisponível'));img.src=url});
  const c=document.createElement('canvas');c.width=1080;c.height=template.height;const ctx=c.getContext('2d');ctx.drawImage(img,0,0,c.width,c.height);await loadSmartFonts(template);drawSmartLayers(ctx,template);
  return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('Não foi possível preparar o PNG')),'image/png'));
}
