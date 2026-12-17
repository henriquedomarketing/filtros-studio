import {blankDesign,makeLayer,copy,clamp,paletteRoles,textFields,labels,assertDesign,resolveDesign} from './creative-core.js';
import {paintCreative,canvasPNG} from './creative-render.js';
import {SMART_FONTS,loadSmartFonts} from './smart-filters.js';
import {editableLayers} from './creative-core.js';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const opt=(values,current)=>values.map(v=>{const [val,name]=Array.isArray(v)?v:[v,v];return '<option value="'+esc(val)+'" '+(val===current?'selected':'')+'>'+esc(name)+'</option>'}).join('');
const field=(name,label,value,type='number',limits='')=>'<label class="creative-field">'+label+'<input data-prop="'+name+'" type="'+type+'" value="'+esc(value)+'" '+limits+'></label>';
const select=(name,label,values,value)=>'<label class="creative-field">'+label+'<select data-prop="'+name+'">'+opt(values,value)+'</select></label>';
const btn=(action,text,title='')=>'<button type="button" class="btn" data-creative="'+action+'" title="'+esc(title||text)+'">'+text+'</button>';
const defaultCompany={name:'Empresa exemplo',phone:'(44) 99999-0000',creative_profile:{primary:'#CF273B',secondary:'#172239',neutral:'#FFFFFF',whatsapp:'(44) 99999-0000',address:'Rua Exemplo, 100',instagram:'@empresa',facebook:'@empresa',tiktok:''}};
export function mountCreativeEditor(root,{initial=null,company=null,logo=null,save,back,notify=()=>{}}={}){
  let doc=copy(initial?.design||blankDesign()), selected=null,history=[],redo=[],dirty=false,pen=false,points=[],drag=null,preview=false,saving=false;
  const isCopy=!!company;
  root.innerHTML='<div class="creative-toolbar card"><div class="creative-title"><button type="button" class="btn" data-creative="back">← Voltar</button><div><h2>'+ (isCopy?'Editar filtro individual':'Editor de modelos mestres')+'</h2><small>'+(isCopy?esc(company.name)+' · alterações exclusivas desta empresa':'Cores fixas por padrão. Vincule somente o que desejar.')+'</small></div></div><div class="creative-actions">'+btn('undo','↶','Desfazer')+btn('redo','↷','Refazer')+btn('preview','Prévia da empresa')+btn('export','Exportar PNG')+'<button class="btn btn-primary" data-creative="save">Salvar '+(isCopy?'filtro':'modelo')+'</button></div></div><div class="creative-grid"><aside class="creative-side card"><h3>Modelo</h3><label class="creative-field">Nome<input id="creativeName" maxlength="120" value="'+esc(initial?.name||'')+'" placeholder="Ex.: Oferta do dia"></label><label class="creative-field">Categoria<input id="creativeCategory" maxlength="100" value="'+esc(initial?.category||'')+'" placeholder="Ex.: Ofertas" '+(isCopy?'readonly':'')+'></label><label class="creative-field">Formato<select id="creativeFormat" '+(isCopy?'disabled':'')+'>'+opt([[1920,'Stories · 1080 × 1920'],[1350,'Feed · 1080 × 1350']],doc.height)+'</select></label>'+(!isCopy?'<label class="creative-check"><input type="checkbox" id="creativePublished" '+(initial?.published!==false?'checked':'')+'> Disponível para novos clientes</label>':'')+'<hr><h3>Elementos</h3><div class="creative-elements">'+btn('rect','▭ Retângulo')+btn('ellipse','◯ Círculo')+btn('triangle','△ Triângulo')+btn('pen','✒ Caneta')+btn('text','T Texto')+btn('logo','▧ Logo')+'</div><div id="creativePenTools" hidden><p class="muted">Clique para criar pontos e arraste ao inserir um ponto para curvar. Feche a forma com Finalizar.</p>'+btn('finish-pen','Finalizar forma')+btn('cancel-pen','Cancelar')+'</div><hr><div class="creative-layer-title"><h3>Camadas</h3>'+btn('duplicate','⧉','Duplicar')+btn('delete','×','Excluir')+'</div><div id="creativeLayers"></div></aside><section class="creative-board"><div class="creative-stage-wrap"><div class="creative-stage" id="creativeStage"><canvas id="creativeCanvas" width="1080" height="'+doc.height+'"></canvas><div id="creativeSelection" hidden><span></span><button type="button" data-resize aria-label="Redimensionar elemento"></button></div><canvas id="creativePenCanvas" width="1080" height="'+doc.height+'" aria-hidden="true"></canvas></div></div><div class="creative-board-foot"><span id="creativeMode">Fundo transparente</span><label>Zoom <input id="creativeZoom" type="range" min="45" max="150" value="100"> <span id="zoomLabel">100%</span></label></div></section><aside class="creative-side card"><h3>Propriedades</h3><div id="creativeProps"></div></aside></div>';
  const $=id=>root.querySelector('#'+id),canvas=$('creativeCanvas'),overlay=$('creativePenCanvas'),stage=$('creativeStage'),selection=$('creativeSelection'),props=$('creativeProps'),list=$('creativeLayers');
  const current=()=>doc.layers.find(l=>l.id===selected);
  const snapshot=()=>{history.push(copy(doc));if(history.length>60)history.shift();redo=[];dirty=true;};
  function draw(){
    const d=preview&&!isCopy?resolveDesign(doc,defaultCompany):doc;paintCreative(canvas,d,{logo,placeholder:!preview&&!isCopy});stage.style.aspectRatio='1080 / '+doc.height;
    const l=current();selection.hidden=!l||pen||preview||l.hidden;if(l){Object.assign(selection.style,{left:l.x/1080*100+'%',top:l.y/doc.height*100+'%',width:l.w/1080*100+'%',height:(l.type==='text'?Math.max(l.h,l.size):l.h)/doc.height*100+'%'})}
    overlay.height=doc.height;const ctx=overlay.getContext('2d');ctx.clearRect(0,0,1080,doc.height);
    if(pen&&points.length){ctx.strokeStyle='#3765ff';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);for(let i=1;i<points.length;i++){let p=points[i],a=points[i-1];ctx.bezierCurveTo(a.x+a.dx,a.y+a.dy,p.x-p.dx,p.y-p.dy,p.x,p.y)}ctx.stroke();for(const p of points){ctx.fillStyle='#3765ff';ctx.fillRect(p.x-8,p.y-8,16,16);ctx.beginPath();ctx.moveTo(p.x-p.dx,p.y-p.dy);ctx.lineTo(p.x+p.dx,p.y+p.dy);ctx.stroke();}}
  }
  function refreshLayers(){
    const sorted=[...doc.layers].reverse();list.innerHTML=sorted.map(l=>'<div class="creative-layer '+(l.id===selected?'active':'')+'"><button type="button" data-layer="'+l.id+'"><span>'+esc(l.type==='text'?l.text||'Texto vazio':l.name)+'</span></button><button title="Visibilidade" data-layercmd="hidden" data-id="'+l.id+'">'+(l.hidden?'⊘':'◉')+'</button><button title="Bloquear" data-layercmd="locked" data-id="'+l.id+'">'+(l.locked?'🔒':'◇')+'</button></div>').join('')||'<p class="muted">Adicione um elemento à arte.</p>';
  }
  function refreshProps(){
    const l=current();if(!l){props.innerHTML='<p class="muted">Selecione uma camada na arte ou na lista.</p>';return}
    let p='<strong>'+esc(l.name)+'</strong><div class="creative-two">'+field('x','X',Math.round(l.x))+field('y','Y',Math.round(l.y))+field('w','Largura',Math.round(l.w),'number','min="10" max="2160"')+field('h','Altura',Math.round(l.h),'number','min="10" max="3840"')+'</div>';
    if(l.type!=='text')p+='<div class="creative-two">'+field('rotation','Rotação',l.rotation,'number','min="-360" max="360"')+field('opacity','Opacidade',Math.round(l.opacity*100),'number','min="0" max="100"')+'</div>';
    if(l.type==='text')p+='<label class="creative-field">Conteúdo<textarea maxlength="400" data-prop="text">'+esc(l.text)+'</textarea></label>'+(!isCopy?select('binding','Vincular conteúdo',[['fixed','Texto livre'],...textFields.map(k=>[k,labels[k]])],l.binding):'')+select('font','Fonte',SMART_FONTS,l.font)+'<div class="creative-two">'+field('size','Tamanho',l.size,'number','min="12" max="500"')+select('weight','Peso',[['400','Normal'],['700','Negrito'],['900','Extra forte']],l.weight)+'</div>'+select('align','Alinhamento',[['left','Esquerda'],['center','Centro'],['right','Direita']],l.align);
    if(l.type==='rect')p+=field('radius','Cantos arredondados',l.radius,'number','min="0" max="1080"');
    if(l.type!=='logo'){
      p+='<hr><h3>Preenchimento</h3>';
      if(l.type!=='text')p+=select('fill.kind','Tipo',[['solid','Cor sólida'],['linear','Degradê linear'],['radial','Degradê radial']],l.fill.kind);
      if(l.fill.kind==='linear')p+=field('fill.angle','Ângulo',l.fill.angle,'number','min="0" max="360"');
      const s=l.fill.kind==='solid'||l.type==='text'?l.fill.stops.slice(0,1):l.fill.stops;
      p+=s.map((s,i)=>'<div class="creative-stop"><div class="creative-two">'+field('stop.'+i+'.color','Cor',s.color,'color')+(l.type!=='text'?field('stop.'+i+'.alpha','Opacidade %',Math.round(s.alpha*100),'number','min="0" max="100"'):'')+'</div>'+(!isCopy?select('stop.'+i+'.role','Vínculo',paletteRoles.map(k=>[k,labels[k]]),s.role):'')+(l.fill.kind!=='solid'&&l.type!=='text'?field('stop.'+i+'.offset','Posição %',Math.round(s.offset*100),'number','min="0" max="100"')+(l.fill.stops.length>2?btn('stop-remove-'+i,'Remover ponto'):''):'')+'</div>').join('');
      if(l.fill.kind!=='solid'&&l.type!=='text'&&l.fill.stops.length<8)p+=btn('stop-add','＋ Ponto de cor');
    }
    if(l.type==='logo')p+='<p class="muted">Logo centralizada, sem corte nem distorção dentro da área reservada.</p>';
    if(l.type==='path')p+='<details><summary>Ajustar pontos Bézier</summary>'+l.points.map((v,i)=>'<div class="creative-two">'+field('point.'+i+'.x','P'+(i+1)+' X %',Math.round(v.x*100))+field('point.'+i+'.y','Y %',Math.round(v.y*100))+field('point.'+i+'.dx','Curva X %',Math.round(v.dx*100))+field('point.'+i+'.dy','Curva Y %',Math.round(v.dy*100))+'</div>').join('')+'</details>';
    p+='<hr><h3>Ordem</h3><div class="creative-two">'+btn('up','↑ Subir')+btn('down','↓ Descer')+'</div><p class="muted">Textos editáveis ficam acima das formas.</p>';
    props.innerHTML=p;
  }
  function render(){refreshLayers();refreshProps();draw();loadSmartFonts({layers:editableLayers(doc),fonts:[]}).then(draw).catch(()=>{});}
  function selectLayer(id){selected=id;render()}
  function add(type){snapshot();const l=makeLayer(type,doc.height);l.y+=Math.min(doc.layers.length*35,300);const i=doc.layers.findIndex(v=>v.type==='text');if(type!=='text'&&i>=0)doc.layers.splice(i,0,l);else doc.layers.push(l);selectLayer(l.id)}
  function endPen(cancel=false){if(!cancel&&points.length<3)return notify('Adicione ao menos três pontos.');if(!cancel){snapshot();const x=Math.min(...points.map(p=>p.x)),y=Math.min(...points.map(p=>p.y)),w=Math.max(10,Math.max(...points.map(p=>p.x))-x),h=Math.max(10,Math.max(...points.map(p=>p.y))-y);const l=makeLayer('path',doc.height);Object.assign(l,{x,y,w,h,points:points.map(p=>({x:(p.x-x)/w,y:(p.y-y)/h,dx:p.dx/w,dy:p.dy/h}))});const i=doc.layers.findIndex(v=>v.type==='text');if(i>=0)doc.layers.splice(i,0,l);else doc.layers.push(l);selected=l.id}pen=false;points=[];$('creativePenTools').hidden=true;render()}
  function data(){return {name:$('creativeName').value.trim(),category:$('creativeCategory').value.trim(),published:$('creativePublished')?.checked??true,design:copy(doc)}}
  root.addEventListener('click',async e=>{
    const b=e.target.closest('button');if(!b)return;if(b.dataset.layer){selectLayer(b.dataset.layer);return}
    if(b.dataset.layercmd){const l=doc.layers.find(v=>v.id===b.dataset.id);if(l){snapshot();l[b.dataset.layercmd]=!l[b.dataset.layercmd];render()}return}
    const act=b.dataset.creative;if(!act)return;
    try{
      if(['rect','ellipse','triangle','text','logo'].includes(act)){if(doc.layers.length>=100)throw Error('Até 100 elementos.');add(act);return}
      if(act==='back'){if(!dirty||confirm('Sair sem salvar as alterações?'))back?.();return}
      if(act==='undo'){if(history.length){redo.push(copy(doc));doc=history.pop();render()}return}
      if(act==='redo'){if(redo.length){history.push(copy(doc));doc=redo.pop();render()}return}
      if(act==='pen'){pen=true;points=[];selected=null;preview=false;$('creativePenTools').hidden=false;render();return}
      if(act==='finish-pen'||act==='cancel-pen'){endPen(act==='cancel-pen');return}
      if(act==='preview'){preview=!preview;b.textContent=preview?'Voltar a editar':'Prévia da empresa';$('creativeMode').textContent=preview?'Prévia · '+(company?.name||defaultCompany.name):'Fundo transparente';draw();return}
      if(act==='save'){if(saving)return;const d=data();if(!d.name||!d.category)throw Error('Informe nome e categoria.');assertDesign(doc);saving=true;b.disabled=true;try{await save(d);dirty=false;notify('Modelo salvo.')}finally{saving=false;b.disabled=false}return}
      if(act==='export'){const c=document.createElement('canvas');await loadSmartFonts({layers:editableLayers(doc),fonts:[]});paintCreative(c,preview&&!isCopy?resolveDesign(doc,defaultCompany):doc,{logo,placeholder:false});const url=URL.createObjectURL(await canvasPNG(c));const a=document.createElement('a');a.href=url;a.download=(data().name||'filtro')+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);return}
      const l=current();if(!l)return;
      if(act==='duplicate'){snapshot();let n=copy(l);n.id=crypto.randomUUID();n.x+=30;n.y+=30;doc.layers.splice(doc.layers.indexOf(l)+1,0,n);selected=n.id;render();return}
      if(act==='delete'){snapshot();doc.layers=doc.layers.filter(v=>v!==l);selected=null;render();return}
      if(act==='up'||act==='down'){let i=doc.layers.indexOf(l),j=i+(act==='up'?1:-1),other=doc.layers[j];if(other&&((other.type==='text')===(l.type==='text'))){snapshot();[doc.layers[i],doc.layers[j]]=[other,l];render()}return}
      if(act==='stop-add'){snapshot();l.fill.stops.push({color:'#ffffff',role:'fixed',alpha:1,offset:.5});render();return}
      if(act.startsWith('stop-remove-')){snapshot();l.fill.stops.splice(Number(act.split('-').pop()),1);render()}
    }catch(error){notify(error.message||String(error))}
  });
  root.addEventListener('change',e=>{
    const el=e.target,k=el.dataset.prop,l=current();
    if(el.id==='creativeFormat'){snapshot();const h=Number(el.value);for(const l of doc.layers){l.y*=h/doc.height}doc.height=h;render();return}
    if(['creativeName','creativeCategory','creativePublished'].includes(el.id)){dirty=true;return}
    if(!k||!l)return;snapshot();let v=el.type==='number'?Number(el.value):el.value;
    if(k.startsWith('stop.')){const [,i,key]=k.split('.');l.fill.stops[i][key]=['alpha','offset'].includes(key)?clamp(v/100,0,1):v}
    else if(k.startsWith('point.')){const [,i,key]=k.split('.');l.points[i][key]=clamp(v/100,-2,2)}
    else if(k.startsWith('fill.')){l.fill[k.split('.')[1]]=v}
    else{if(k==='opacity')v=clamp(v/100,0,1);if(k==='w'||k==='h')v=clamp(v,10,3840);if(k==='size')v=clamp(v,12,500);if(k==='radius')v=clamp(v,0,1080);l[k]=v}
    render()
  });
  $('creativeZoom').oninput=e=>{stage.style.setProperty('--creative-zoom',Number(e.target.value)/100);$('zoomLabel').textContent=e.target.value+'%'};
  const point=e=>{const r=stage.getBoundingClientRect();return {x:(e.clientX-r.left)/r.width*1080,y:(e.clientY-r.top)/r.height*doc.height}};
  stage.onpointerdown=e=>{
    if(preview||e.button>0)return;const p=point(e);e.preventDefault();
    if(pen){points.push({...p,dx:0,dy:0});drag={pen:true,p};stage.setPointerCapture(e.pointerId);draw();return}
    const resize=e.target.hasAttribute('data-resize');
    if(!resize){const l=[...doc.layers].reverse().find(l=>!l.hidden&&!l.locked&&p.x>=l.x&&p.x<=l.x+l.w&&p.y>=l.y&&p.y<=l.y+Math.max(l.h,l.type==='text'?l.size:0));selected=l?.id||null;render()}
    const l=current();if(!l||l.locked)return;drag={p,x:l.x,y:l.y,w:l.w,h:l.h,size:l.size,resize,moved:false};stage.setPointerCapture(e.pointerId)
  };
  stage.onpointermove=e=>{if(!drag)return;let p=point(e),dx=p.x-drag.p.x,dy=p.y-drag.p.y;if(drag.pen){const pt=points.at(-1);pt.dx=dx;pt.dy=dy;draw();return}
    const l=current();if(!l)return;if(!drag.moved&&Math.hypot(dx,dy)>4){snapshot();drag.moved=true}if(!drag.moved)return;
    if(drag.resize){l.w=clamp(drag.w+dx,10,2160);l.h=clamp(drag.h+dy,10,3840);if(l.type==='text')l.size=clamp(drag.size*l.w/drag.w,12,500)}
    else{l.x=Math.round(drag.x+dx);l.y=Math.round(drag.y+dy)}draw()
  };
  stage.onpointerup=stage.onpointercancel=()=>{drag=null;refreshProps()};
  root.onkeydown=e=>{if(['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName))return;if(e.key==='Escape'&&pen)endPen(true)};
  render();return {data,dirty:()=>dirty};
}
