import {creativeWaves,isCreativeWave,waveParts,wavePartLabels,waveGeometry} from './creative-waves.js?v=20261218-waves';
import {creativeBanners,isCreativeBanner,bannerGeometry,bannerHasInterior} from './creative-banners.js';
import {blankDesign,makeLayer,copy,clamp,paletteRoles,textFields,labels,assertDesign,resolveDesign,rotateVector,hitLayer,designBytes,MAX_DESIGN_BYTES,cornerRadiusLimit,effectiveCornerRadii,reorderCreativeLayer,moveCreativeLayerToSlot,creativeLayerDropSlot,resizeCreativeTextWidth,centerCreativeTextBox,creativeIcons,isCreativeIcon,creativeColorStops,rectangularLogoSlot,resizeRectangularLogoSlot,LOGO_ASPECT_RATIO} from './creative-core.js?v=20261218-waves';
import {paintCreative,paintCreativeThumbnail,canvasPNG,prepareCreativeImages,importCreativeImage} from './creative-render.js?v=20261223-rulers-v2';
import {SMART_FONTS,loadSmartFonts,smartBounds,smartFontStyle,createTextTapTracker,normalizeTextShadow,textShadowCss} from './smart-filters.js?v=20261218-font-metrics';
import {editableLayers} from './creative-core.js?v=20261218-waves';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const opt=(values,current)=>values.map(v=>{const [val,name]=Array.isArray(v)?v:[v,v];return '<option value="'+esc(val)+'" '+(val===current?'selected':'')+'>'+esc(name)+'</option>'}).join('');
const field=(name,label,value,type='number',limits='')=>'<label class="creative-field">'+label+'<input data-prop="'+name+'" type="'+type+'" value="'+esc(value)+'" '+limits+'></label>';
const select=(name,label,values,value)=>'<label class="creative-field">'+label+'<select data-prop="'+name+'">'+opt(values,value)+'</select></label>';
const btn=(action,text,title='')=>'<button type="button" class="btn" data-creative="'+action+'" title="'+esc(title||text)+'">'+text+'</button>';
const textAlignTools=active=>'<div class="creative-text-format"><span class="creative-format-label">Alinhamento do texto</span><div class="creative-align-group" role="group" aria-label="Alinhamento do texto">'+[['left','Esquerda'],['center','Centro'],['right','Direita']].map(([value,label])=>'<button type="button" class="creative-align-button" data-creative="align-'+value+'" title="Alinhar à '+(value==='center'?'parte central':label.toLowerCase())+'" aria-pressed="'+(value===active)+'"><span class="creative-align-icon '+value+'" aria-hidden="true"><i></i><i></i><i></i></span><span>'+label+'</span></button>').join('')+'</div></div>';
const tile=(action,label,graphic,extra='')=>'<button type="button" class="creative-element-tile '+extra+'" title="Adicionar '+esc(label)+'" data-creative="'+action+'"><span class="creative-element-art" aria-hidden="true">'+graphic+'</span><span>'+esc(label)+'</span></button>';
const basicArt={
  rect:'<rect x="3" y="5" width="26" height="22" rx="2" fill="currentColor"/>',
  ellipse:'<circle cx="16" cy="16" r="12" fill="currentColor"/>',
  triangle:'<path d="M16 3L30 27H2Z" fill="currentColor"/>',
  pen:'<path d="M5 27L9 15 23 3 29 9 17 23Z M5 27L15 21M19 7L25 13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>',
  text:'<path d="M4 5H28M16 5V27M9 27H23M4 5V10M28 5V10" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>',
  logo:'<rect x="2" y="9" width="28" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M11 13V19H17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  image:'<rect x="3" y="4" width="26" height="24" rx="3" fill="none" stroke="currentColor" stroke-width="2.5"/><circle cx="11" cy="11" r="3" fill="currentColor"/><path d="M4 25L13 16 18 21 22 16 28 22V26H4Z" fill="currentColor"/>'
};
const basicTile=(key,label)=>tile(key,label,'<svg viewBox="0 0 32 32">'+basicArt[key]+'</svg>');
const iconTile=([key,{label,path}])=>tile('icon-'+key,label,'<svg viewBox="0 0 24 24"><defs><mask id="creative-icon-mask-'+key+'" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24"><rect width="24" height="24" fill="white"/><path d="'+path+'" fill="black" fill-rule="evenodd" transform="translate(4.56 4.56) scale(.62)"/></mask></defs><circle cx="12" cy="12" r="12" fill="currentColor" mask="url(#creative-icon-mask-'+key+')"/></svg>','creative-icon-button');
export function bannerThumbnail(key){
  const b=creativeBanners[key],g=bannerGeometry(key,280,42,b.side);
  const glyphColor=b.glyph==='#001893'?'currentColor':b.glyph;
  return '<svg viewBox="0 0 280 42" aria-hidden="true">'+
    '<path d="'+g.outer+' '+g.inside+'" fill="currentColor" fill-rule="evenodd"/>'+
    (g.inside&&b.insideAlpha?'<path d="'+g.inside+'" fill="'+b.inside+'"/>':'')+
    '<path d="'+creativeIcons[b.icon].path+'" transform="translate('+g.glyph.x+' '+g.glyph.y+') scale('+g.glyph.size/24+')" fill="'+glyphColor+'" fill-rule="evenodd"/></svg>';
}
export function waveThumbnail(key){
  const p=creativeWaves[key];
  return '<svg viewBox="0 0 280 84" aria-hidden="true">'+waveGeometry(key,280,84).map(({part,path})=>'<path d="'+path+'" fill="'+p.colors[part]+'"/>').join('')+'</svg>';
}
export function creativeElementLibrary(){
  const tabs=[['shapes','Formas'],['banners','Barras'],['waves','Ondas'],['icons','Ícones']];
  const groups=[['Contato e redes',['phone','location','whatsapp','instagram','facebook','tiktok','email','website','search','link','chat','directions']],['Comércio e utilidades',Object.keys(creativeIcons).filter(k=>!['phone','location','whatsapp','instagram','facebook','tiktok','email','website','search','link','chat','directions'].includes(k))]];
  return '<section class="creative-element-library" aria-label="Biblioteca de elementos"><div class="creative-quick-grid">'+basicTile('text','Texto')+basicTile('logo','Logo')+basicTile('image','Imagem')+'</div><div class="creative-element-tabs" role="group" aria-label="Tipo de elemento">'+tabs.map(([key,label])=>'<button type="button" data-element-tab="'+key+'" aria-pressed="'+(key==='shapes')+'">'+label+'</button>').join('')+'</div>'+
    '<div data-element-panel="shapes" class="creative-element-grid">'+basicTile('rect','Retângulo')+basicTile('ellipse','Círculo')+basicTile('triangle','Triângulo')+basicTile('pen','Caneta')+'</div>'+
    '<div data-element-panel="banners" class="creative-banner-grid" hidden>'+Object.entries(creativeBanners).map(([key,b])=>tile('banner-'+key,b.label,bannerThumbnail(key),'creative-banner-tile')).join('')+'</div>'+
    '<div data-element-panel="waves" class="creative-wave-grid" hidden>'+Object.entries(creativeWaves).map(([key,p])=>tile('wave-'+key,p.label,waveThumbnail(key),'creative-wave-tile')).join('')+'</div>'+
    '<div data-element-panel="icons" hidden>'+groups.map(([name,keys])=>'<h4>'+name+'</h4><div class="creative-icon-grid">'+keys.map(k=>iconTile([k,creativeIcons[k]])).join('')+'</div>').join('')+'</div></section>';
}
const defaultCompany={name:'Empresa exemplo',phone:'(44) 99999-0000',creative_profile:{primary:'#CF273B',secondary:'#172239',neutral:'#FFFFFF',whatsapp:'(44) 99999-0000',address:'Rua Exemplo, 100',instagram:'@empresa',facebook:'@empresa',tiktok:''}};
// Keep copied layers in this tab, not in the database. The clipboard marker
// distinguishes a layer from arbitrary pasted text or an external image.
let copiedLayer=null,keyboardController=null;
const clipboardType='application/x-filtros-studio-layer';
const clipboardPrefix='Filtros Studio · Camada: ';
const SHADOW_PRESETS={
  soft:{color:'#000000',opacity:.46,blur:18,distance:8,angle:90},
  deep:{color:'#000000',opacity:.82,blur:28,distance:26,angle:45},
  hard:{color:'#000000',opacity:.85,blur:0,distance:14,angle:45},
  glow:{color:'#58a9ff',opacity:.95,blur:35,distance:0,angle:90}
};

// 100% is a fit-to-workspace view, not a fixed screen pixel width.
// Zoom changes only the CSS view; document/export dimensions stay unchanged.
export function creativeStageSize(width,height,documentHeight,zoom=100){
  const fitted=Math.max(1,Math.min(Math.max(1,width),Math.max(1,height)*1080/documentHeight));
  const w=fitted*clamp(zoom,35,250)/100;
  return {width:w,height:w*documentHeight/1080};
}
// All measurements are document pixels, independent of device pixel ratio/zoom.
export function creativeRulerTicks(length,screenLength){
  const scale=Math.max(1,screenLength)/length;
  const major=[50,100,200,250,500,1000,2000,4000].find(n=>n*scale>=58)||4000;
  const minor=major/5,ticks=[];
  for(let n=0;n<length;n+=minor){
    const isMajor=n%major===0;
    ticks.push({value:n,major:isMajor,label:isMajor&&(n===0||(length-n)*scale>=60)});
  }
  ticks.push({value:length,major:true,label:true});
  return ticks;
}
export function creativeGuidePosition(client,start,screenLength,documentLength){
  return Math.round(clamp((client-start)/Math.max(1,screenLength)*documentLength,0,documentLength));
}
export function mountCreativeEditor(root,{initial=null,company=null,logo=null,referenceCompanies=[],loadReferenceLogo=async()=>null,save,back,notify=()=>{},saveMessage='Modelo salvo.'}={}){
  let rangeEditing=null,importing=false,doc=copy(initial?.design||blankDesign()), selected=null,history=[],redo=[],dirty=false,pen=false,points=[],drag=null,preview=false,saving=false,inlineEdit=null;
  const isCopy=!!company;
  let referenceCompany=null,referenceLogo=null,referenceRequest=0;
  keyboardController?.abort();
  const keyboard=new AbortController();keyboardController=keyboard;
  root.classList.add('creative-editor-shell');
  root.classList.toggle('creative-focus',window.matchMedia('(min-width:1100px)').matches);
  root.innerHTML='<div class="creative-toolbar card"><div class="creative-title"><button type="button" class="btn" data-creative="back">← Voltar</button><div><h2>'+ (isCopy?'Editar filtro individual':'Editor de modelos mestres')+'</h2><small>'+(isCopy?esc(company.name)+' · alterações exclusivas desta empresa':'Salvar atualiza as artes de todos os clientes com este filtro disponível, inclusive ajustes individuais.')+'</small><small id="creativeSaveStatus" role="status" aria-live="polite" hidden></small></div></div><div class="creative-actions">'+btn('undo','↶','Desfazer (Ctrl+Z)')+btn('redo','↷','Refazer (Ctrl+Y)')+btn('preview','Prévia da empresa')+btn('workspace','Modo amplo','Alternar modo amplo do editor')+btn('export','Exportar PNG')+'<button class="btn btn-primary" data-creative="save">Salvar '+(isCopy?'filtro':'modelo')+'</button></div></div><div class="creative-grid"><aside class="creative-side card"><h3>Modelo</h3><label class="creative-field">Nome<input id="creativeName" maxlength="120" value="'+esc(initial?.name||'')+'" placeholder="Ex.: Oferta do dia"></label><label class="creative-field">Categoria<input id="creativeCategory" maxlength="100" value="'+esc(initial?.category||'')+'" placeholder="Ex.: Ofertas" '+(isCopy?'readonly':'')+'></label><label class="creative-field">Formato<select id="creativeFormat" '+(isCopy?'disabled':'')+'>'+opt([[1920,'Stories · 1080 × 1920'],[1350,'Feed · 1080 × 1350']],doc.height)+'</select></label>'+(!isCopy?'<label class="creative-check"><input type="checkbox" id="creativePublished" '+(initial?.published!==false?'checked':'')+'> Disponível para novos clientes</label>':'')+(!isCopy&&referenceCompanies.length?'<label class="creative-field">Logo de referência<select id="creativeLogoReference">'+opt([['','Retângulo ilustrativo'],...referenceCompanies.map(c=>[String(c.id),c.name])],'')+'</select><small>Somente para visualizar.</small></label>':'')+'<hr><h3>Elementos</h3>'+creativeElementLibrary()+'<input type="file" id="creativeImageUpload" accept="image/png,image/jpeg,image/webp" hidden><div id="creativePenTools" hidden><p class="muted">Clique para criar pontos e arraste ao inserir um ponto para curvar. Feche a forma com Finalizar.</p>'+btn('finish-pen','Finalizar forma')+btn('cancel-pen','Cancelar')+'</div></aside><section class="creative-board"><div class="creative-stage-wrap"><div class="creative-stage" id="creativeStage" tabindex="0" aria-label="Área de edição"><canvas id="creativeCanvas" width="1080" height="'+doc.height+'"></canvas><div id="creativeRulerX" class="creative-ruler creative-ruler-x" aria-label="Régua horizontal em pixels. Clique ou arraste para criar uma guia vertical." title="Clique ou arraste para criar uma guia vertical"></div><div id="creativeRulerY" class="creative-ruler creative-ruler-y" aria-label="Régua vertical em pixels. Clique ou arraste para criar uma guia horizontal." title="Clique ou arraste para criar uma guia horizontal"></div><span id="creativeRulerCorner" class="creative-ruler-corner" aria-hidden="true">px</span><div id="creativeGuides" class="creative-guides" aria-hidden="true"></div><div id="creativeSelection" hidden><span></span><button type="button" data-rotate title="Arraste para rotacionar" aria-label="Rotacionar elemento">↻</button><button type="button" data-text-width="left" title="Arraste para ajustar a largura sem mudar a fonte" aria-label="Ajustar largura pela esquerda" hidden></button><button type="button" data-text-width="right" title="Arraste para ajustar a largura sem mudar a fonte" aria-label="Ajustar largura pela direita" hidden></button><button type="button" data-resize title="Redimensionar elemento" aria-label="Redimensionar elemento"></button></div><canvas id="creativePenCanvas" width="1080" height="'+doc.height+'" aria-hidden="true"></canvas><textarea id="creativeInlineText" class="creative-inline-text" aria-label="Editar texto diretamente na arte" maxlength="400" hidden></textarea></div></div><div class="creative-board-foot"><div class="creative-view-tools"><span id="creativeMode">Fundo transparente</span><div class="creative-guide-tools"><button type="button" class="btn" data-creative="rulers" aria-pressed="false" title="Exibir ou ocultar réguas e guias">Réguas</button><button type="button" class="btn" data-creative="guide-center" title="Inserir guias no centro horizontal e vertical">Guias centrais</button><button type="button" class="btn" data-creative="guide-clear" title="Remover todas as guias" disabled>Limpar guias</button></div></div><div class="creative-zoom-controls"><button type="button" class="btn" data-creative="zoom-fit" title="Ajustar arte à tela">Ajustar</button><button type="button" class="btn creative-zoom-step" data-creative="zoom-out" aria-label="Diminuir zoom">−</button><label>Zoom <input id="creativeZoom" type="range" min="35" max="250" step="5" value="100" aria-label="Zoom da arte"> <span id="zoomLabel">100%</span></label><button type="button" class="btn creative-zoom-step" data-creative="zoom-in" aria-label="Aumentar zoom">+</button></div></div></section><aside class="creative-side creative-inspector card"><div class="creative-layer-title"><h3>Camadas</h3>'+btn('duplicate','⧉','Duplicar (Ctrl+D)')+btn('delete','×','Excluir (Delete)')+'</div><div class="creative-layer-order creative-two">'+btn('up','↑ Subir','Trazer uma camada para frente')+btn('down','↓ Descer','Enviar uma camada para trás')+'</div><p id="creativeLayerHint" class="creative-layer-hint" aria-live="polite">Arraste: topo = frente, base = fundo.</p><div id="creativeLayers" aria-label="Camadas, da frente para trás"></div><hr><h3>Editar camada</h3><div id="creativeProps"></div></aside></div>';
  const $=id=>root.querySelector('#'+id),canvas=$('creativeCanvas'),overlay=$('creativePenCanvas'),stage=$('creativeStage'),selection=$('creativeSelection'),props=$('creativeProps'),list=$('creativeLayers'),entry=$('creativeInlineText');
  const wrap=stage.closest('.creative-stage-wrap'),grid=stage.closest('.creative-grid'),toolbar=root.querySelector('.creative-toolbar'),zoomInput=$('creativeZoom');
  let layoutFrame=0,lastViewWidth=0,lastLayoutHeight=0;
  // Viewing aids deliberately live outside doc/history/storage/export.
  let rulers=window.matchMedia('(min-width:701px)').matches,guideDrag=null;
  const guides={x:[],y:[]},rulerX=$('creativeRulerX'),rulerY=$('creativeRulerY'),guideOverlay=$('creativeGuides');
  const rulerButton=root.querySelector('[data-creative="rulers"]'),clearGuidesButton=root.querySelector('[data-creative="guide-clear"]');
  function guideLength(axis){return axis==='x'?1080:doc.height}
  function rulerMarkup(axis,screenLength){
    const total=guideLength(axis),prop=axis==='x'?'left':'top';
    return creativeRulerTicks(total,screenLength).map(t=>'<span class="creative-ruler-tick'+(t.major?' major':'')+(t.value===total?' end':'')+'" style="'+prop+':'+(t.value/total*100)+'%">'+(t.label?'<span>'+t.value+'</span>':'')+'</span>').join('')+'<div class="creative-ruler-markers"></div>';
  }
  function updateGuides(){
    guideOverlay.innerHTML=['x','y'].map(axis=>guides[axis].map(value=>'<span class="creative-guide-line guide-'+axis+'" style="'+(axis==='x'?'left':'top')+':'+(value/guideLength(axis)*100)+'%"></span>').join('')).join('');
    for(const [axis,ruler] of [['x',rulerX],['y',rulerY]]){
      const marker=ruler.querySelector('.creative-ruler-markers');if(!marker)continue;
      marker.innerHTML=guides[axis].map(value=>'<span class="creative-guide-marker" style="'+(axis==='x'?'left':'top')+':'+(value/guideLength(axis)*100)+'%" title="'+value+' px"><span>'+value+'</span></span>').join('');
    }
    clearGuidesButton.disabled=!guides.x.length&&!guides.y.length;
  }
  function setRulers(value){
    rulers=value;wrap.classList.toggle('has-rulers',rulers);
    rulerButton.setAttribute('aria-pressed',String(rulers));
    for(const el of [rulerX,rulerY,$('creativeRulerCorner'),guideOverlay])el.hidden=!rulers;
    scheduleFit();
  }
  function renderRulers(){
    if(!rulers)return;
    const r=stage.getBoundingClientRect();rulerX.innerHTML=rulerMarkup('x',r.width);rulerY.innerHTML=rulerMarkup('y',r.height);updateGuides();
  }
  function guideValue(axis,event){
    const r=stage.getBoundingClientRect();
    return axis==='x'?creativeGuidePosition(event.clientX,r.left,r.width,1080):creativeGuidePosition(event.clientY,r.top,r.height,doc.height);
  }
  function wireRuler(axis,ruler){
    ruler.addEventListener('pointerdown',e=>{
      if(e.button!==0||guideDrag)return;
      e.preventDefault();e.stopPropagation();
      const value=guideValue(axis,e),r=stage.getBoundingClientRect(),tolerance=guideLength(axis)*8/Math.max(1,axis==='x'?r.width:r.height);
      let index=guides[axis].findIndex(v=>Math.abs(v-value)<=tolerance);
      if(index===-1){if(guides[axis].length>=20)return;index=guides[axis].push(value)-1}
      guideDrag={axis,index,pointer:e.pointerId};ruler.setPointerCapture(e.pointerId);updateGuides();
    });
    ruler.addEventListener('pointermove',e=>{
      if(!guideDrag||guideDrag.axis!==axis||guideDrag.pointer!==e.pointerId)return;
      e.stopPropagation();guides[axis][guideDrag.index]=guideValue(axis,e);updateGuides();
    });
    const end=e=>{if(guideDrag?.axis===axis&&guideDrag.pointer===e.pointerId){e.stopPropagation();guideDrag=null}};
    for(const name of ['pointerup','pointercancel','lostpointercapture'])ruler.addEventListener(name,end);
  }
  wireRuler('x',rulerX);wireRuler('y',rulerY);

  const wideButton=root.querySelector('[data-creative="workspace"]');
  function updateWideButton(){const wide=root.classList.contains('creative-focus');wideButton.textContent=wide?'Exibir menu':'Modo amplo';wideButton.setAttribute('aria-pressed',String(wide))}
  function fitStage(){
    if(!root.isConnected||!root.contains(stage))return;
    if(window.matchMedia('(min-width:1100px)').matches){
      const top=grid.getBoundingClientRect().top+window.scrollY;
      root.style.setProperty('--creative-grid-height',Math.max(360,Math.floor(window.innerHeight-top-12))+'px');
    }
    const cs=getComputedStyle(wrap),padX=parseFloat(cs.paddingLeft)+parseFloat(cs.paddingRight),padY=parseFloat(cs.paddingTop)+parseFloat(cs.paddingBottom);
    const size=creativeStageSize(wrap.clientWidth-padX,wrap.clientHeight-padY,doc.height,Number(zoomInput.value));
    if(Math.abs(lastViewWidth-size.width)>.1||lastLayoutHeight!==doc.height){
      if(lastLayoutHeight&&lastLayoutHeight!==doc.height)guides.y=guides.y.map(v=>Math.round(v*doc.height/lastLayoutHeight));
      lastViewWidth=size.width;lastLayoutHeight=doc.height;stage.style.setProperty('--creative-stage-width',size.width+'px');
      // Auto margins center small artwork; overflow is reachable on both axes
      // when zoomed, with the artwork initially centered in the scroll area.
      wrap.scrollLeft=Math.max(0,(wrap.scrollWidth-wrap.clientWidth)/2);wrap.scrollTop=Math.max(0,(wrap.scrollHeight-wrap.clientHeight)/2);
      if(inlineEdit)positionInline();
    }
    renderRulers();
  }
  function scheduleFit(){cancelAnimationFrame(layoutFrame);layoutFrame=requestAnimationFrame(()=>{layoutFrame=0;fitStage()})}
  function setZoom(value){zoomInput.value=String(clamp(value,35,250));$('zoomLabel').textContent=zoomInput.value+'%';fitStage()}
  updateWideButton();setRulers(rulers);
  const resizeObserver=typeof ResizeObserver==='function'?new ResizeObserver(()=>{if(!root.isConnected||!root.contains(stage)){resizeObserver.disconnect();return}scheduleFit()}):null;
  resizeObserver?.observe(wrap);resizeObserver?.observe(toolbar);
  window.addEventListener('resize',scheduleFit,{signal:keyboard.signal});
  keyboard.signal.addEventListener('abort',()=>{resizeObserver?.disconnect();cancelAnimationFrame(layoutFrame)},{once:true});
  const textTaps=createTextTapTracker(),layerHint=$('creativeLayerHint');
  const normalLayerHint='Arraste: topo = frente, base = fundo.';
  const current=()=>doc.layers.find(l=>l.id===selected);
  const snapshot=()=>{history.push(copy(doc));if(history.length>60)history.shift();redo=[];dirty=true;};
  function boxHeight(l){
    const smart=l.type==='text'&&!l.hidden?editableLayers({layers:[l]})[0]:null;
    return smart?Math.max(l.h,l.size,smartBounds(canvas.getContext('2d'),smart).height):l.h;
  }
  function draw(){
    const activeDesign=layerDrag?.moved?{...doc,layers:layerDrag.next}:doc;
    let d=preview&&!isCopy?resolveDesign(activeDesign,referenceCompany||defaultCompany):activeDesign;if(inlineEdit)d={...d,layers:d.layers.filter(l=>l.id!==inlineEdit.id)};paintCreative(canvas,d,{logo:isCopy?logo:referenceLogo,placeholder:!isCopy&&!referenceLogo});stage.style.aspectRatio='1080 / '+doc.height;if(lastLayoutHeight!==doc.height)scheduleFit();
    const l=current();selection.hidden=!l||pen||preview||l.hidden||!!inlineEdit;if(l){Object.assign(selection.style,{left:l.x/1080*100+'%',top:l.y/doc.height*100+'%',width:l.w/1080*100+'%',height:boxHeight(l)/doc.height*100+'%',transform:'rotate('+(l.type==='text'?0:l.rotation)+'deg)'});selection.querySelector('[data-rotate]').hidden=l.type==='text'||l.locked;selection.querySelector('[data-resize]').hidden=l.locked;for(const handle of selection.querySelectorAll('[data-text-width]'))handle.hidden=l.type!=='text'||l.locked;}
    overlay.height=doc.height;const ctx=overlay.getContext('2d');ctx.clearRect(0,0,1080,doc.height);
    if(pen&&points.length){ctx.strokeStyle='#3765ff';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);for(let i=1;i<points.length;i++){let p=points[i],a=points[i-1];ctx.bezierCurveTo(a.x+a.dx,a.y+a.dy,p.x-p.dx,p.y-p.dy,p.x,p.y)}ctx.stroke();for(const p of points){ctx.fillStyle='#3765ff';ctx.fillRect(p.x-8,p.y-8,16,16);ctx.beginPath();ctx.moveTo(p.x-p.dx,p.y-p.dy);ctx.lineTo(p.x+p.dx,p.y+p.dy);ctx.stroke();}}
  }
  function updatePreviewMode(){
    $('creativeMode').textContent=preview?'Prévia · '+(company?.name||referenceCompany?.name||defaultCompany.name):referenceCompany?'Logo: '+referenceCompany.name:'Fundo transparente';
  }
  $('creativeLogoReference')?.addEventListener('change',async e=>{
    const selector=e.currentTarget,request=++referenceRequest,id=selector.value;
    referenceCompany=null;referenceLogo=null;updatePreviewMode();draw();renderLayerThumbnails();
    const chosen=referenceCompanies.find(c=>String(c.id)===id);if(!chosen)return;
    try{
      const image=await loadReferenceLogo(chosen);
      if(request!==referenceRequest||!root.isConnected||!root.contains(stage))return;
      if(!image)throw Error('Logo indisponível.');
      referenceCompany=chosen;referenceLogo=image;updatePreviewMode();draw();renderLayerThumbnails();
    }catch(error){
      if(request!==referenceRequest||!root.isConnected||!root.contains(stage))return;
      selector.value='';notify('Não foi possível carregar essa logo.');updatePreviewMode();draw();renderLayerThumbnails();
    }
  });
  function layerRole(l){
    if(l.type==='logo')return 'Logo dinâmica';
    if(l.type==='image')return 'Imagem fixa';
    const roles=[...new Set(creativeColorStops(l,true).map(s=>s.role))].map(r=>labels[r]||'Cor fixa');
    if(l.type==='text'&&l.binding!=='fixed')roles.unshift(labels[l.binding]||'Texto');
    return roles.join(' · ');
  }
  function renderLayerThumbnails(onlyId=null){
    const design=preview&&!isCopy?resolveDesign(doc,referenceCompany||defaultCompany):doc;
    const byId=new Map(design.layers.map(l=>[l.id,l]));
    for(const thumb of list.querySelectorAll('[data-layer-preview]')){
      const id=thumb.dataset.layerPreview;if(onlyId&&id!==onlyId)continue;
      const l=byId.get(id);if(l)paintCreativeThumbnail(thumb,l,{logo:isCopy?logo:referenceLogo});
    }
  }
  function refreshLayers(){
    const scroll=list.scrollTop,sorted=[...doc.layers].reverse();
    list.innerHTML=sorted.map(l=>'<div class="creative-layer '+(l.id===selected?'active':'')+(l.hidden?' is-hidden':'')+'" data-layer-id="'+esc(l.id)+'" data-layer-kind="'+(l.type==='text'?'text':'base')+'"><button type="button" data-layer="'+esc(l.id)+'" title="Selecione ou arraste para alterar a ordem"><span class="creative-layer-grip" aria-hidden="true">⠿</span><span class="creative-layer-thumb" aria-hidden="true"><canvas width="96" height="96" data-layer-preview="'+esc(l.id)+'"></canvas></span><span class="creative-layer-copy"><span>'+esc(l.type==='text'?l.text||'Texto vazio':l.name)+'</span><small>'+esc(layerRole(l))+'</small></span></button><button type="button" title="Visibilidade" data-layercmd="hidden" data-id="'+esc(l.id)+'">'+(l.hidden?'⊘':'◉')+'</button><button type="button" title="Bloquear" data-layercmd="locked" data-id="'+esc(l.id)+'">'+(l.locked?'🔒':'◇')+'</button></div>').join('')||'<p class="muted">Adicione um elemento à arte.</p>';
    list.scrollTop=scroll;renderLayerThumbnails();
    const i=doc.layers.findIndex(l=>l.id===selected),l=doc.layers[i];
    for(const [act,delta] of [['up',1],['down',-1]]){
      const button=root.querySelector('[data-creative="'+act+'"]'),other=doc.layers[i+delta];
      if(button)button.disabled=!l||!other||((l.type==='text')!==(other.type==='text'));
    }
  }
  // Real-time layer sorting with a floating card and a moving placeholder.
  // The document is committed only at the end, keeping drag undo atomic.
  let layerDrag=null,layerScrollFrame=0;
  function visibleLayerBounds(){
    const r=list.getBoundingClientRect();
    let top=Math.max(0,r.top),bottom=Math.min(window.innerHeight,r.bottom);
    for(let parent=list.parentElement;parent&&parent!==document.body;parent=parent.parentElement){
      if(!/auto|scroll|hidden|clip/.test(getComputedStyle(parent).overflowY))continue;
      const b=parent.getBoundingClientRect();top=Math.max(top,b.top);bottom=Math.min(bottom,b.bottom);
    }
    return {top,bottom,rect:r};
  }
  function updateLayerDrop(){
    const d=layerDrag;if(!d?.moved||!d.source.isConnected)return;
    d.ghost.style.top=(d.y-d.grabOffset)+'px';
    const bounds=visibleLayerBounds();if(bounds.bottom<=bounds.top)return;
    const y=clamp(d.y-d.grabOffset+d.height/2,bounds.top,bounds.bottom);
    const rows=[...list.querySelectorAll('.creative-layer')];
    const rawSlot=creativeLayerDropSlot(rows.map(row=>{const r=row.getBoundingClientRect();return {id:row.dataset.layerId,center:(r.top+r.bottom)/2}}),d.id,y);
    const next=moveCreativeLayerToSlot(doc.layers,d.id,rawSlot),visual=[...next].reverse();
    const slot=visual.findIndex(l=>l.id===d.id);
    const restricted=slot!==rawSlot;
    const hint=restricted?'Textos editáveis ficam na frente.':normalLayerHint;if(layerHint.textContent!==hint)layerHint.textContent=hint;
    d.ghost.classList.toggle('creative-layer-ghost-restricted',restricted);
    if(slot===d.slot)return;
    const nextRow=rows.find(row=>row.dataset.layerId===visual[slot+1]?.id)||null;
    // Moving only the existing dragged node keeps pointer capture, scroll
    // position, and the order of the remaining rows stable.
    list.insertBefore(d.source,nextRow);d.slot=slot;d.next=next;
    draw();
  }
  function scrollLayerList(){
    layerScrollFrame=0;const d=layerDrag;if(!d?.moved)return;
    const {top,bottom,rect}=visibleLayerBounds(),edge=Math.min(48,(bottom-top)/3);
    if(edge<=0)return;
    const speed=d.y<top+edge?-Math.ceil(clamp((top+edge-d.y)/edge,0,1)*18):d.y>bottom-edge?Math.ceil(clamp((d.y-bottom+edge)/edge,0,1)*18):0;
    if(!speed)return;
    const old=list.scrollTop;list.scrollTop+=speed;let changed=list.scrollTop!==old;
    // If the outer panel clips the list, scroll that panel as well.
    if(!changed&&((speed>0&&rect.bottom>bottom+1)||(speed<0&&rect.top<top-1))){
      const inspector=list.closest('.creative-inspector'),previous=inspector?.scrollTop;
      if(inspector){inspector.scrollTop+=speed;changed=inspector.scrollTop!==previous}
      if(!changed&&((speed>0&&rect.bottom>window.innerHeight)||(speed<0&&rect.top<0))){
        const page=document.scrollingElement,previousPage=page?.scrollTop;
        if(page){page.scrollTop+=speed;changed=page.scrollTop!==previousPage}
      }
    }
    if(changed){updateLayerDrop();layerScrollFrame=requestAnimationFrame(scrollLayerList)}
  }
  function startLayerDrag(d){
    finishInline();textTaps.reset();d.moved=true;d.previousSelected=selected;selected=d.id;
    for(const row of list.querySelectorAll('.creative-layer'))row.classList.toggle('active',row===d.source);
    const r=d.source.getBoundingClientRect();d.height=r.height;
    d.ghost=d.source.cloneNode(true);d.ghost.classList.add('creative-layer-ghost');
    const sourceThumb=d.source.querySelector('[data-layer-preview]'),ghostThumb=d.ghost.querySelector('[data-layer-preview]');if(sourceThumb&&ghostThumb)ghostThumb.getContext('2d').drawImage(sourceThumb,0,0);
    d.ghost.setAttribute('aria-hidden','true');d.ghost.inert=true;
    Object.assign(d.ghost.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
    document.body.append(d.ghost);d.source.classList.add('creative-layer-dragging');list.classList.add('creative-layer-reordering');
    draw();
  }
  function finishLayerDrag(cancel=false){
    if(!layerDrag)return;
    const d=layerDrag;layerDrag=null;cancelAnimationFrame(layerScrollFrame);layerScrollFrame=0;
    d.ghost?.remove();d.source.classList.remove('creative-layer-dragging');list.classList.remove('creative-layer-reordering');
    layerHint.textContent=normalLayerHint;
    if(list.hasPointerCapture(d.pointerId))list.releasePointerCapture(d.pointerId);
    if(cancel){if(d.moved)selected=d.previousSelected;if(root.isConnected&&root.contains(list)){refreshLayers();refreshProps();draw()}return}
    if(d.moved&&d.next!==doc.layers){snapshot();doc.layers=d.next}
    selectLayer(d.id);stage.focus({preventScroll:true});
  }
  list.addEventListener('pointerdown',e=>{
    const row=e.target.closest('.creative-layer');
    if(!row||e.target.closest('[data-layercmd]')||e.button!==0||!e.isPrimary||layerDrag)return;
    e.preventDefault();
    const id=row.dataset.layerId,r=row.getBoundingClientRect();
    layerDrag={id,source:row,pointerId:e.pointerId,startX:e.clientX,startY:e.clientY,y:e.clientY,grabOffset:e.clientY-r.top,height:r.height,moved:false,next:doc.layers,slot:[...doc.layers].reverse().findIndex(l=>l.id===id)};
    list.setPointerCapture(e.pointerId);
  });
  list.addEventListener('pointermove',e=>{
    const d=layerDrag;if(d?.pointerId!==e.pointerId)return;
    d.y=e.clientY;
    if(!d.moved&&Math.hypot(e.clientX-d.startX,e.clientY-d.startY)>5)startLayerDrag(d);
    if(!d.moved)return;
    e.preventDefault();updateLayerDrop();
    if(!layerScrollFrame)layerScrollFrame=requestAnimationFrame(scrollLayerList);
  });
  list.addEventListener('pointerup',e=>{
    if(layerDrag?.pointerId!==e.pointerId)return;
    if(layerDrag.moved){layerDrag.y=e.clientY;updateLayerDrop()}
    finishLayerDrag();
  });
  list.addEventListener('pointercancel',e=>{if(layerDrag?.pointerId===e.pointerId)finishLayerDrag(true)});
  list.addEventListener('lostpointercapture',e=>{if(layerDrag?.pointerId===e.pointerId)finishLayerDrag(true)});
  keyboard.signal.addEventListener('abort',()=>finishLayerDrag(true),{once:true});
  function refreshProps(){
    const l=current();if(!l){props.innerHTML='<p class="muted">Selecione uma camada na arte ou na lista.</p>';return}
    let p='<strong>'+esc(l.name)+'</strong>';
    if(l.type==='text')p+=textAlignTools(l.align||'left')+'<div class="creative-text-position"><span class="creative-format-label">Centralizar caixa na arte</span><div class="creative-two"><button type="button" class="btn" data-creative="center-horizontal" '+(l.locked?'disabled':'')+'>↔ Horizontal</button><button type="button" class="btn" data-creative="center-vertical" '+(l.locked?'disabled':'')+'>↕ Vertical</button></div></div>';
    if(l.type==='logo'){p+='<div class="creative-two">'+field('logoWidth','Largura',Math.round(l.w),'number','min="20" max="2160"')+field('logoHeight','Altura',Math.round(l.h),'number','readonly')+'</div>';if(Math.abs(l.w-l.h*LOGO_ASPECT_RATIO)>.01)p+='<button type="button" class="btn" data-creative="rectangle-logo" '+(l.locked?'disabled':'')+'>Padronizar como retângulo</button>';}
    else p+='<div class="creative-two">'+field('w','Largura',Math.round(l.w),'number',l.type==='text'?'min="40" max="1080"':'min="10" max="2160"')+field('h','Altura',Math.round(l.h),'number','min="10" max="3840"')+'</div>';
    if(l.type!=='text')p+=field('rotation','Rotação',l.rotation,'range','min="-180" max="180" step="1"')+field('opacity','Opacidade',Math.round(l.opacity*100),'range','min="0" max="100" step="1"');
    if(l.type==='text')p+='<p class="creative-layer-hint">Dois cliques ou toques para editar. Arraste as alças laterais para ajustar a largura.</p><label class="creative-field">Conteúdo<textarea maxlength="400" data-prop="text">'+esc(l.text)+'</textarea></label>'+(!isCopy?select('binding','Vincular conteúdo',[['fixed','Texto livre'],...textFields.map(k=>[k,labels[k]])],l.binding):'')+select('font','Fonte',SMART_FONTS,l.font)+'<div class="creative-two">'+field('size','Tamanho',l.size,'number','min="12" max="500"')+select('weight','Peso',[['400','Normal'],['700','Negrito'],['900','Extra forte']],l.weight)+'</div>';
    if(l.type==='wave')p+='<div class="creative-wave-options"><label class="creative-check"><input type="checkbox" data-prop="waveFlipX" '+(l.waveFlipX?'checked':'')+'> Inverter horizontal</label><label class="creative-check"><input type="checkbox" data-prop="waveFlipY" '+(l.waveFlipY?'checked':'')+'> Inverter vertical (topo/base)</label></div>';
    if(l.type==='icon')p+=select('iconStyle','Estilo',[['badge','Círculo vazado'],['plain','Ícone livre']],l.iconStyle);
    if(l.type==='banner'){
      p+=select('icon','Ícone da barra',Object.entries(creativeIcons).map(([k,v])=>[k,v.label]),l.icon)+select('iconSide','Posição do ícone',[['left','Esquerda'],['right','Direita']],l.iconSide);
      p+='<button class="btn creative-banner-text" type="button" data-creative="banner-text" '+(l.locked||l.rotation!==0?'disabled title="Desbloqueie e deixe a faixa horizontal para inserir o texto"':'')+'>＋ Adicionar texto à barra</button>';
    }
    if(['rect','triangle','path','image','banner'].includes(l.type)){
      const max=cornerRadiusLimit(l.w,l.h),limits='min="0" max="'+max+'" step="1"';
      p+=field('radius','Arredondamento dos cantos',clamp(l.radius,0,max),'range',limits);
      if(['rect','image'].includes(l.type)){
        const radii=effectiveCornerRadii(l);
        p+='<details '+(Array.isArray(l.cornerRadii)?'open':'')+'><summary>Cantos individuais</summary>'+[['Superior esquerdo',0],['Superior direito',1],['Inferior direito',2],['Inferior esquerdo',3]].map(([label,i])=>field('corner.'+i,label,radii[i],'range',limits)).join('')+'</details>';
      }
    }
    if(!['logo','image'].includes(l.type)){
      p+='<hr><h3>'+(l.type==='wave'?'Cor da base':'Preenchimento')+'</h3>';
      if(l.type!=='text')p+=select('fill.kind','Tipo',[['solid','Cor sólida'],['linear','Degradê linear'],['radial','Degradê radial']],l.fill.kind);
      if(l.fill.kind==='linear')p+=field('fill.angle','Ângulo',l.fill.angle,'number','min="0" max="360"');
      const s=l.fill.kind==='solid'||l.type==='text'?l.fill.stops.slice(0,1):l.fill.stops;
      p+=s.map((s,i)=>'<div class="creative-stop"><div class="creative-two">'+field('stop.'+i+'.color','Cor',s.color,'color')+(l.type!=='text'?field('stop.'+i+'.alpha','Opacidade',Math.round(s.alpha*100),'range','min="0" max="100"'):'')+'</div>'+(!isCopy?select('stop.'+i+'.role','Cor da empresa',paletteRoles.map(k=>[k,labels[k]]),s.role):'')+(l.fill.kind!=='solid'&&l.type!=='text'?field('stop.'+i+'.offset','Posição %',Math.round(s.offset*100),'number','min="0" max="100"')+(l.fill.stops.length>2?btn('stop-remove-'+i,'Remover ponto'):''):'')+'</div>').join('');
      if(l.fill.kind!=='solid'&&l.type!=='text'&&l.fill.stops.length<8)p+=btn('stop-add','＋ Ponto de cor');
    }
    if(l.type==='wave'){
      const parts=waveParts(l.waveStyle).filter(k=>k!=='main');
      for(const key of parts){
        const stop=l.waveFills[key],prop='waveFills.'+key;
        p+='<div class="creative-stop creative-wave-color"><strong>'+wavePartLabels[key]+'</strong><div class="creative-two">'+field(prop+'.color','Cor',stop.color,'color')+field(prop+'.alpha','Opacidade',Math.round(stop.alpha*100),'range','min="0" max="100"')+'</div>'+(!isCopy?select(prop+'.role','Cor da empresa',paletteRoles.map(k=>[k,labels[k]]),stop.role):'')+'</div>';
      }
    }
    if(l.type==='banner'){
      const part=(key,title)=>'<div class="creative-stop"><strong>'+title+'</strong><div class="creative-two">'+field(key+'.color','Cor',l[key].color,'color')+field(key+'.alpha','Opacidade',Math.round(l[key].alpha*100),'range','min="0" max="100"')+'</div>'+(!isCopy?select(key+'.role','Cor da empresa',paletteRoles.map(k=>[k,labels[k]]),l[key].role):'')+'</div>';
      p+='<hr><h3>Detalhes da barra</h3>'+part('glyphFill','Ícone')+(bannerHasInterior(l.bannerStyle)?part('interiorFill','Fundo interno'):'');
    }
    if(l.type==='text'){
      const shadow=normalizeTextShadow(l.shadowSettings);
      p+='<hr><h3>Sombra do texto</h3><label class="creative-check creative-shadow-toggle"><input type="checkbox" data-prop="shadow" '+(l.shadow===true?'checked':'')+'> Ativar sombra</label><div class="creative-shadow-presets creative-two">'+btn('shadow-soft','Suave')+btn('shadow-deep','Profunda')+btn('shadow-hard','Dura')+btn('shadow-glow','Brilho')+'</div>';
      if(l.shadow===true)p+='<div class="creative-shadow-controls">'+field('shadow.color','Cor da sombra',shadow.color,'color')+field('shadow.opacity','Intensidade',Math.round(shadow.opacity*100),'range','min="0" max="100" step="1"')+field('shadow.blur','Desfoque',shadow.blur,'range','min="0" max="120" step="1"')+field('shadow.distance','Distância',shadow.distance,'range','min="0" max="160" step="1"')+field('shadow.angle','Direção',shadow.angle,'range','min="0" max="360" step="1"')+'</div>';
    }
    if(l.type==='image')p+='<p class="muted">Imagem fixa do modelo, com proporção e transparência preservadas.</p>';
    if(l.type==='logo')p+='<p class="muted">Ao redimensionar, o retângulo mantém a proporção 2:1. O enquadramento da logo é definido no cadastro do cliente.</p>';
    if(l.type==='text')p+='<p class="muted">Textos editáveis ficam acima das imagens e formas.</p>';
    props.innerHTML=p;
  }
  function render(){refreshLayers();refreshProps();draw();loadSmartFonts({layers:editableLayers(doc),fonts:[]}).then(()=>{if(root.isConnected&&root.contains(stage)){draw();renderLayerThumbnails()}}).catch(()=>{});}
  function selectLayer(id){finishInline();textTaps.reset();selected=id;render()}
  function add(type,icon){snapshot();const l=makeLayer(type,doc.height,icon);if(type!=='wave')l.y+=Math.min(doc.layers.length*35,300);const i=doc.layers.findIndex(v=>v.type==='text');if(type!=='text'&&i>=0)doc.layers.splice(i,0,l);else doc.layers.push(l);selectLayer(l.id)}
  function endPen(cancel=false){if(!cancel&&points.length<3)return notify('Adicione ao menos três pontos.');if(!cancel){snapshot();const x=Math.min(...points.map(p=>p.x)),y=Math.min(...points.map(p=>p.y)),w=Math.max(10,Math.max(...points.map(p=>p.x))-x),h=Math.max(10,Math.max(...points.map(p=>p.y))-y);const l=makeLayer('path',doc.height);Object.assign(l,{x,y,w,h,points:points.map(p=>({x:(p.x-x)/w,y:(p.y-y)/h,dx:p.dx/w,dy:p.dy/h}))});const i=doc.layers.findIndex(v=>v.type==='text');if(i>=0)doc.layers.splice(i,0,l);else doc.layers.push(l);selected=l.id}pen=false;points=[];$('creativePenTools').hidden=true;render()}
  async function uploadImage(file){
    if(!file||importing)return;
    importing=true;
    try{
      if(doc.layers.length>=100)throw Error('Até 100 elementos.');
      const image=await importCreativeImage(file,Math.min(350000,MAX_DESIGN_BYTES-designBytes(doc)-4000));
      if(doc.layers.length>=100)throw Error('Até 100 elementos.');
      const l=makeLayer('image',doc.height),scale=Math.min(650/image.width,650/image.height);
      Object.assign(l,{src:image.src,name:file.name.slice(0,90),w:Math.max(10,Math.round(image.width*scale)),h:Math.max(10,Math.round(image.height*scale))});
      l.x=(1080-l.w)/2;l.y=(doc.height-l.h)/2;
      const next=copy(doc),i=next.layers.findIndex(v=>v.type==='text');if(i>=0)next.layers.splice(i,0,l);else next.layers.push(l);
      assertDesign(next);await prepareCreativeImages(next);if(!root.isConnected||!root.contains(stage))return;snapshot();doc=next;preview=false;root.querySelector('[data-creative=preview]').textContent='Prévia da empresa';updatePreviewMode();selectLayer(l.id);notify('Imagem adicionada.');
    }catch(error){notify(error.message||String(error))}
    finally{importing=false;const input=$('creativeImageUpload');if(input)input.value=''}
  }
  $('creativeImageUpload').onchange=e=>uploadImage(e.target.files[0]);
  function data(){finishInline();return {name:$('creativeName').value.trim(),category:$('creativeCategory').value.trim(),published:$('creativePublished')?.checked??true,design:copy(doc)}}
  root.addEventListener('click',async e=>{
    const b=e.target.closest('button');if(!b)return;finishInline();textTaps.reset();if(b.dataset.layer){selectLayer(b.dataset.layer);return}
    if(b.dataset.layercmd){const l=doc.layers.find(v=>v.id===b.dataset.id);if(l){snapshot();l[b.dataset.layercmd]=!l[b.dataset.layercmd];render()}return}
    if(b.dataset.elementTab){
      for(const tab of root.querySelectorAll('[data-element-tab]'))tab.setAttribute('aria-pressed',String(tab===b));
      for(const panel of root.querySelectorAll('[data-element-panel]'))panel.hidden=panel.dataset.elementPanel!==b.dataset.elementTab;
      return;
    }
    const act=b.dataset.creative;if(!act||saving)return;
    try{
      if(['rect','ellipse','triangle','text','logo'].includes(act)){if(doc.layers.length>=100)throw Error('Até 100 elementos.');add(act);return}
      if(act.startsWith('icon-')&&isCreativeIcon(act.slice(5))){if(doc.layers.length>=100)throw Error('Até 100 elementos.');add('icon',act.slice(5));return}
      if(act.startsWith('wave-')&&isCreativeWave(act.slice(5))){if(doc.layers.length>=100)throw Error('Até 100 elementos.');add('wave',act.slice(5));return}
      if(act.startsWith('banner-')&&isCreativeBanner(act.slice(7))){if(doc.layers.length>=100)throw Error('Até 100 elementos.');add('banner',act.slice(7));return}
      if(act==='image'){$('creativeImageUpload').click();return}
      if(act==='back'){if(saving)return;if(!dirty||confirm('Sair sem salvar as alterações?'))back?.();return}
      if(act==='undo'){if(history.length){redo.push(copy(doc));doc=history.pop();render()}return}
      if(act==='redo'){if(redo.length){history.push(copy(doc));doc=redo.pop();render()}return}
      if(act==='pen'){pen=true;points=[];selected=null;preview=false;$('creativePenTools').hidden=false;render();return}
      if(act==='finish-pen'||act==='cancel-pen'){endPen(act==='cancel-pen');return}
      if(act==='workspace'){root.classList.toggle('creative-focus');updateWideButton();scheduleFit();return}
      if(act==='rulers'){setRulers(!rulers);return}
      if(act==='guide-center'){
        if(!guides.x.includes(540))guides.x.push(540);
        const center=Math.round(doc.height/2);if(!guides.y.includes(center))guides.y.push(center);
        setRulers(true);updateGuides();return
      }
      if(act==='guide-clear'){guides.x.length=0;guides.y.length=0;updateGuides();return}
      if(act==='zoom-fit'){setZoom(100);return}
      if(act==='zoom-out'||act==='zoom-in'){setZoom(Number(zoomInput.value)+(act==='zoom-in'?25:-25));return}
      if(act==='preview'){preview=!preview;b.textContent=preview?'Voltar a editar':'Prévia da empresa';updatePreviewMode();draw();renderLayerThumbnails();return}
      if(act==='save'){
        if(saving||importing)return;const d=data();if(!d.name||!d.category)throw Error('Informe nome e categoria.');assertDesign(doc);
        const status=$('creativeSaveStatus'),report=msg=>{if(status){status.hidden=false;status.textContent=msg}};
        saving=true;b.disabled=true;report('Salvando…');
        // Lock the editor during publication so the saved artwork cannot change mid-sync.
        const grid=root.querySelector('.creative-grid');if(grid)grid.inert=true;
        try{const message=await save(d,report)||saveMessage;dirty=false;report(message);notify(message)}
        catch(error){report(error?.message||'Não foi possível salvar.');throw error}
        finally{saving=false;b.disabled=false;if(grid)grid.inert=false}return
      }
      if(act==='export'){const c=document.createElement('canvas');await loadSmartFonts({layers:editableLayers(doc),fonts:[]});await prepareCreativeImages(doc);paintCreative(c,preview&&!isCopy?resolveDesign(doc,referenceCompany||defaultCompany):doc,{logo:isCopy?logo:preview?referenceLogo:null,placeholder:false});const url=URL.createObjectURL(await canvasPNG(c));const a=document.createElement('a');a.href=url;a.download=(data().name||'filtro')+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);return}
      const l=current();if(!l)return;
      if(act==='banner-text'&&l.type==='banner'){
        if(l.locked||l.rotation!==0)return;
        if(doc.layers.length>=100||doc.layers.filter(v=>v.type==='text'&&!v.hidden).length>=30)throw Error('Limite de elementos ou textos atingido.');
        snapshot();const t=makeLayer('text',doc.height),s=Math.min(l.h,l.w/3),left=l.iconSide==='left',iconSpace=s*(l.bannerStyle==='outline'?1.1:1),margin=s*.16;
        t.x=l.x+(left?iconSpace:margin);t.w=Math.max(40,Math.min(1080,l.w-iconSpace-margin));t.size=Math.max(12,Math.round(s*.34));t.h=Math.max(10,Math.round(t.size*1.15));t.y=l.y+(l.h-t.h)/2;
        t.text=({location:'Seu endereço',website:'www.seusite.com.br',search:'www.seusite.com.br',phone:'Seu telefone',whatsapp:'Seu WhatsApp',email:'Seu e-mail',instagram:'@empresa',facebook:'@empresa',tiktok:'@empresa'})[l.icon]||'Seu texto';
        t.fill.stops[0].color=['solid','tech'].includes(l.bannerStyle)?'#ffffff':'#101d39';
        t.weight='400';doc.layers.push(t);selectLayer(t.id);return;
      }
      if(act==='rectangle-logo'&&l.type==='logo'){if(l.locked)return;snapshot();Object.assign(l,rectangularLogoSlot(l));render();return}
      if(act==='duplicate'){if(doc.layers.length>=100||designBytes(doc)+designBytes(l)>MAX_DESIGN_BYTES-2000)throw Error('Limite do modelo atingido.');snapshot();let n=copy(l);n.id=crypto.randomUUID();n.x+=30;n.y+=30;doc.layers.splice(doc.layers.indexOf(l)+1,0,n);selected=n.id;render();return}
      if(act==='delete'){if(l.locked)throw Error('Desbloqueie a camada para excluí-la.');snapshot();doc.layers=doc.layers.filter(v=>v!==l);selected=null;render();return}
      if(act==='up'||act==='down'){
        const i=doc.layers.indexOf(l),other=doc.layers[i+(act==='up'?1:-1)];
        if(other){const next=reorderCreativeLayer(doc.layers,l.id,other.id,act==='up'?'before':'after');if(next!==doc.layers){snapshot();doc.layers=next;render()}}
        return
      }
      if(act.startsWith('align-')&&l.type==='text'){
        const align=act.slice(6);if(['left','center','right'].includes(align)&&align!==l.align){snapshot();l.align=align;render()}return
      }
      if(['center-horizontal','center-vertical'].includes(act)&&l.type==='text'){
        if(l.locked)return;
        const next=centerCreativeTextBox(l,doc.height,act.slice(7),boxHeight(l));
        if(Object.keys(next).some(k=>l[k]!==next[k])){snapshot();Object.assign(l,next);render()}return
      }
      if(act.startsWith('shadow-')&&l.type==='text'){
        const preset=SHADOW_PRESETS[act.slice(7)];if(!preset)return;
        snapshot();l.shadow=true;l.shadowSettings=normalizeTextShadow(preset);render();return
      }
      if(act==='stop-add'){snapshot();l.fill.stops.push({color:'#ffffff',role:'fixed',alpha:1,offset:.5});render();return}
      if(act.startsWith('stop-remove-')){snapshot();l.fill.stops.splice(Number(act.split('-').pop()),1);render()}
    }catch(error){notify(error.message||String(error))}
  });
  function applyProperty(el,l){
    const k=el.dataset.prop;let v=el.type==='checkbox'?el.checked:['number','range'].includes(el.type)?Number(el.value):el.value;
    if(l.type==='logo'&&['logoWidth','logoHeight','w','h'].includes(k)){if(!l.locked&&k!=='logoHeight')Object.assign(l,rectangularLogoSlot(l,k==='h'?v*LOGO_ASPECT_RATIO:v));}
    else if(k==='shadow'&&l.type==='text'){l.shadow=v===true;if(l.shadow)l.shadowSettings=normalizeTextShadow(l.shadowSettings)}
    else if(k.startsWith('shadow.')&&l.type==='text'){const key=k.slice(7);l.shadowSettings=normalizeTextShadow({...normalizeTextShadow(l.shadowSettings),[key]:key==='opacity'?v/100:v})}
    else if(k.startsWith('stop.')){const [,i,key]=k.split('.');l.fill.stops[i][key]=['alpha','offset'].includes(key)?clamp(v/100,0,1):v}
    else if(l.type==='wave'&&/^waveFills\.(accent|detail)\.(color|alpha|role)$/.test(k)){const [,part,key]=k.split('.');if(l.waveFills[part])l.waveFills[part][key]=key==='alpha'?clamp(v/100,0,1):v}
    else if(l.type==='banner'&&/^(glyphFill|interiorFill)\.(color|alpha|role)$/.test(k)){const [part,key]=k.split('.');l[part][key]=key==='alpha'?clamp(v/100,0,1):v}
    else if(k.startsWith('corner.')){const radii=effectiveCornerRadii(l);radii[Number(k.split('.')[1])]=clamp(v,0,cornerRadiusLimit(l.w,l.h));l.cornerRadii=radii}
    else if(k.startsWith('fill.')){l.fill[k.split('.')[1]]=v}
    else{if(k==='opacity')v=clamp(v/100,0,1);if(k==='w'||k==='h')v=k==='w'&&l.type==='text'?clamp(v,40,1080):clamp(v,10,3840);if(k==='size')v=clamp(v,12,500);if(k==='radius'){v=clamp(v,0,cornerRadiusLimit(l.w,l.h));if(Array.isArray(l.cornerRadii))l.cornerRadii=[v,v,v,v]}l[k]=v}
  }
  root.addEventListener('input',e=>{
    const el=e.target,l=current();if(!l||el.type!=='range'||!el.dataset.prop)return;
    if(rangeEditing!==el){snapshot();rangeEditing=el}applyProperty(el,l);draw();renderLayerThumbnails(l.id);
  });
  root.addEventListener('change',e=>{
    const el=e.target,k=el.dataset.prop,l=current();
    if(el.id==='creativeFormat'){snapshot();const h=Number(el.value);for(const l of doc.layers){l.y*=h/doc.height}doc.height=h;render();return}
    if(['creativeName','creativeCategory','creativePublished'].includes(el.id)){dirty=true;return}
    if(!k||!l)return;if(rangeEditing!==el)snapshot();rangeEditing=null;applyProperty(el,l);
    render()
  });
  // Keep the native input on the canvas. Only its painted text is hidden
  // during editing, so selection and mobile keyboards work normally.
  function positionInline(){
    const l=doc.layers.find(l=>l.id===inlineEdit?.id);if(!l)return;
    const smart=editableLayers({layers:[l]})[0];if(!smart)return;
    const b=smartBounds(canvas.getContext('2d'),smart),scale=Math.max(.01,stage.getBoundingClientRect().width/1080);
    const width=Math.min(1080,Math.max(l.w,120/scale)),height=Math.min(doc.height,Math.max(b.height+12/scale,44/scale));
    const font=smartFontStyle(l.font,l.weight);
    Object.assign(entry.style,{left:clamp(l.x,0,1080-width)/1080*100+'%',top:clamp(l.y,0,doc.height-height)/doc.height*100+'%',width:width/1080*100+'%',height:height/doc.height*100+'%',fontFamily:font.family+', Arial, sans-serif',fontWeight:font.weight,fontSize:Math.max(16,l.size*scale)+'px',textAlign:l.align,lineHeight:1.15,textShadow:textShadowCss(l,scale)});
  }
  function openInline(){
    const l=current();if(!l||l.type!=='text'||l.locked||l.hidden||preview||pen||saving)return;
    textTaps.reset();inlineEdit={id:l.id,snapshotted:false};entry.value=l.text;entry.hidden=false;positionInline();draw();
    entry.focus({preventScroll:true});entry.select();
  }
  function syncInline(){
    if(!inlineEdit)return;
    const l=doc.layers.find(l=>l.id===inlineEdit.id);
    if(!l)return;
    const value=entry.value.normalize('NFC').slice(0,400);
    if(l.text===value)return;
    if(!inlineEdit.snapshotted){snapshot();inlineEdit.snapshotted=true}
    l.text=value;
    const sidebar=props.querySelector('[data-prop="text"]');if(sidebar)sidebar.value=value;
    refreshLayers();positionInline();
  }
  function finishInline(){
    if(!inlineEdit)return;
    syncInline();inlineEdit=null;entry.hidden=true;entry.blur();draw();
  }
  entry.addEventListener('input',syncInline);
  entry.addEventListener('blur',finishInline);
  entry.addEventListener('keydown',e=>{
    if(e.key==='Escape'||(e.key==='Enter'&&(e.ctrlKey||e.metaKey))){e.preventDefault();finishInline();stage.focus({preventScroll:true})}
  });
  for(const name of ['pointerdown','pointermove','pointerup','pointercancel','click','dblclick'])entry.addEventListener(name,e=>e.stopPropagation());
  zoomInput.oninput=e=>setZoom(Number(e.target.value));
  const point=e=>{const r=stage.getBoundingClientRect();return {x:(e.clientX-r.left)/r.width*1080,y:(e.clientY-r.top)/r.height*doc.height}};
  stage.onpointerdown=e=>{
    if(preview||e.button>0)return;
    if(drag){textTaps.reset();drag.multi=true;return}
    finishInline();const p=point(e);e.preventDefault();stage.focus({preventScroll:true});
    if(pen){points.push({...p,dx:0,dy:0});textTaps.reset();drag={pen:true,p,pointerId:e.pointerId};stage.setPointerCapture(e.pointerId);draw();return}
    const resize=e.target.hasAttribute('data-resize'),rotate=e.target.hasAttribute('data-rotate'),widthSide=e.target.closest('[data-text-width]')?.dataset.textWidth;
    if(!resize&&!rotate&&!widthSide){const l=[...doc.layers].reverse().find(l=>!l.hidden&&!l.locked&&hitLayer(l.type==='text'?{...l,h:boxHeight(l)}:l,p));selected=l?.id||null;render()}
    const l=current();if(!l||l.locked){textTaps.reset();return}
    const rotation=l.type==='text'?0:l.rotation,cx=l.x+l.w/2,cy=l.y+l.h/2;
    drag={p,id:l.id,pointerId:e.pointerId,tapX:e.clientX,tapY:e.clientY,x:l.x,y:l.y,w:l.w,h:l.h,size:l.size,resize,rotate,widthSide,rotation,cx,cy,angle:Math.atan2(p.y-cy,p.x-cx),moved:false};stage.setPointerCapture(e.pointerId)
  };
  stage.onpointermove=e=>{if(!drag||drag.pointerId!==e.pointerId||drag.multi)return;let p=point(e),dx=p.x-drag.p.x,dy=p.y-drag.p.y;if(drag.pen){const pt=points.at(-1);pt.dx=dx;pt.dy=dy;draw();return}
    const l=current();if(!l)return;if(!drag.moved&&Math.hypot(e.clientX-drag.tapX,e.clientY-drag.tapY)>5){snapshot();drag.moved=true;textTaps.reset()}if(!drag.moved)return;
    if(drag.rotate){const angle=Math.atan2(p.y-drag.cy,p.x-drag.cx);let deg=drag.rotation+(angle-drag.angle)*180/Math.PI;if(e.shiftKey)deg=Math.round(deg/15)*15;l.rotation=Math.round(((deg+180)%360+360)%360-180)}
    else if(drag.widthSide&&l.type==='text'){Object.assign(l,resizeCreativeTextWidth(drag,dx,drag.widthSide))}
    else if(drag.resize&&l.type==='logo'){Object.assign(l,resizeRectangularLogoSlot(drag,dx,dy))}
    else if(drag.resize){const v=rotateVector(dx,dy,-drag.rotation);l.w=clamp(drag.w+v.x,l.type==='text'?40:10,l.type==='text'?1080:2160);l.h=clamp(drag.h+v.y,10,3840);const shift=rotateVector((l.w-drag.w)/2,(l.h-drag.h)/2,drag.rotation);l.x=drag.cx+shift.x-l.w/2;l.y=drag.cy+shift.y-l.h/2;if(l.type==='text')l.size=clamp(drag.size*l.w/drag.w,12,500)}
    else{l.x=Math.round(drag.x+dx);l.y=Math.round(drag.y+dy)}draw()
  };
  function endStageGesture(e){
    if(!drag||drag.pointerId!==e.pointerId)return;
    const g=drag;drag=null;refreshProps();if(g.moved)renderLayerThumbnails(g.id);
    const l=current();
    if(e.type!=='pointerup'||g.pen||g.multi||g.moved||g.resize||g.rotate||g.widthSide||!l||l.type!=='text'||l.id!==g.id||Math.hypot(e.clientX-g.tapX,e.clientY-g.tapY)>5){textTaps.reset();return}
    if(textTaps.tap(l.id,e))openInline();
  }
  stage.onpointerup=stage.onpointercancel=stage.onlostpointercapture=endStageGesture;
  for(const handle of selection.querySelectorAll('[data-text-width]'))handle.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
    const l=current();if(!l||l.type!=='text'||l.locked||preview||pen)return;
    e.preventDefault();e.stopPropagation();
    const next=resizeCreativeTextWidth(l,(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?10:1),handle.dataset.textWidth);
    if(next.w!==l.w){snapshot();Object.assign(l,next);draw();refreshProps()}
  });
  function shortcutAllowed(e){
    if(!root.isConnected||!root.contains(stage)){keyboard.abort();return false}
    if(e.defaultPrevented||e.isComposing||saving||importing)return false;
    const target=e.target;
    if(!root.contains(target)&&target!==document.body&&target!==document.documentElement)return false;
    return !target.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"])');
  }
  function pasteLayer(source){
    if(doc.layers.length>=100||designBytes(doc)+designBytes(source)>MAX_DESIGN_BYTES-2000)throw Error('Limite do modelo atingido.');
    if(source.type==='text'&&doc.layers.filter(l=>l.type==='text'&&!l.hidden).length>=30)throw Error('Até 30 caixas de texto editáveis.');
    let l=copy(source);
    if(isCopy)l=resolveDesign({layers:[l]},company).layers[0];
    const original=doc.layers.find(v=>v.id===l.id);
    l.id=crypto.randomUUID();l.locked=false;l.hidden=false;
    l.x=clamp(l.x+30,10-l.w,1060);l.y=clamp(l.y+30,10-l.h,doc.height-20);
    const i=original?doc.layers.indexOf(original)+1:doc.layers.findIndex(v=>v.type==='text');
    snapshot();
    if(l.type==='text')doc.layers.push(l);else if(i>=0)doc.layers.splice(i,0,l);else doc.layers.push(l);
    selectLayer(l.id);stage.focus({preventScroll:true});notify('Camada colada.');
  }
  function copySelection(e,cut=false){
    if(!shortcutAllowed(e)||preview||pen||!e.clipboardData||document.getSelection()?.toString())return;
    const l=current();if(!l)return;
    if(cut&&l.locked){e.preventDefault();notify('Desbloqueie a camada para recortá-la.');return}
    const token=crypto.randomUUID(),plain=clipboardPrefix+(l.name||'Elemento')+' ['+token+']';
    e.clipboardData.setData('text/plain',plain);
    try{e.clipboardData.setData(clipboardType,token)}catch{}
    e.preventDefault();copiedLayer={token,plain,layer:copy(l)};
    if(cut){snapshot();doc.layers=doc.layers.filter(v=>v!==l);selected=null;render();notify('Camada recortada.')}
    else notify('Camada copiada.');
  }
  document.addEventListener('copy',e=>copySelection(e),{signal:keyboard.signal});
  document.addEventListener('cut',e=>copySelection(e,true),{signal:keyboard.signal});
  document.addEventListener('paste',e=>{
    if(!shortcutAllowed(e)||preview||pen||!e.clipboardData)return;
    const clipboard=e.clipboardData,plain=clipboard.getData('text/plain'),token=clipboard.getData(clipboardType);
    try{
      if(copiedLayer&&(token===copiedLayer.token||plain===copiedLayer.plain)){
        e.preventDefault();pasteLayer(copiedLayer.layer);return
      }
      const item=Array.from(clipboard.items||[]).find(v=>v.kind==='file'&&['image/png','image/jpeg','image/webp'].includes(v.type));
      const file=item?.getAsFile()||Array.from(clipboard.files||[]).find(v=>['image/png','image/jpeg','image/webp'].includes(v.type));
      if(file){e.preventDefault();uploadImage(file);return}
      if(plain.trim()&&!plain.startsWith(clipboardPrefix)){
        e.preventDefault();const l=makeLayer('text',doc.height);l.text=plain.trim().slice(0,400);pasteLayer(l);
      }
    }catch(error){notify(error.message||String(error))}
  },{signal:keyboard.signal});
  document.addEventListener('keydown',e=>{
    if(!shortcutAllowed(e))return;
    if(e.key==='Enter'&&!e.ctrlKey&&!e.metaKey&&e.target===stage&&current()?.type==='text'){e.preventDefault();openInline();return}
    if(layerDrag){if(e.key==='Escape'){e.preventDefault();finishLayerDrag(true)}return}
    if(e.key==='Escape'&&pen){e.preventDefault();endPen(true);return}
    if(preview||pen||e.altKey)return;
    const mod=e.ctrlKey||e.metaKey,key=e.key.toLowerCase();
    const action=mod?(key==='z'?(e.shiftKey?'redo':'undo'):key==='y'?'redo':key==='d'?'duplicate':key==='s'?'save':null):(['Delete','Backspace'].includes(e.key)&&current()?'delete':null);
    if(action){e.preventDefault();if(!e.repeat)root.querySelector('[data-creative="'+action+'"]')?.click();return}
    if(!mod&&e.key==='Escape'){selected=null;render();return}
    const l=current();if(!mod&&l&&!l.locked&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
      e.preventDefault();snapshot();const step=e.shiftKey?10:1;
      if(e.key==='ArrowLeft')l.x-=step;if(e.key==='ArrowRight')l.x+=step;
      if(e.key==='ArrowUp')l.y-=step;if(e.key==='ArrowDown')l.y+=step;
      draw();
    }
  },{signal:keyboard.signal});
  const monitor=new MutationObserver(()=>{if(!root.isConnected||!root.contains(stage)){keyboard.abort();monitor.disconnect()}});
  monitor.observe(document.body,{childList:true,subtree:true});
  keyboard.signal.addEventListener('abort',()=>monitor.disconnect(),{once:true});
  render();scheduleFit();return {data,dirty:()=>dirty};
}
