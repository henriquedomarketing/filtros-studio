import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {smartLayer, normalizeSmartTemplate, cloneSmartTemplate, drawSmartLayers, wrapSmartText, createSmartLayerEditor, createTextTapTracker, normalizeTextShadow, textShadowGeometry, textShadowCss, SMART_FONTS, SMART_FONT_CATALOG, smartFontStyle, smartBaselineOffset} from '../smart-filters.js';
const src=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../smart-filters.css',import.meta.url),'utf8');
const template=(h=1920,layers=[smartLayer('Oferta')])=>({version:1,height:h,layers,fonts:[]});
const mockCtx=()=>({font:'',calls:[],measureText(t){return {width:[...t].length*20}},save(){},restore(){},clearRect(){},fillText(...p){this.calls.push(p)},strokeText(){}});
test('PNG antigo não ganha camadas ou muda de formato',()=>{assert.equal(normalizeSmartTemplate(null),null);assert.equal(cloneSmartTemplate(null,1350),null);assert.equal(normalizeSmartTemplate({version:2,layers:[],height:1920}),null);});
test('Stories e Feed mudam a posição proporcional sem alterar o original',()=>{const original=template(1920,[smartLayer('Oferta',{y:960})]);const out=cloneSmartTemplate(original,1350);assert.equal(out.height,1350);assert.equal(out.layers[0].y,675);out.layers[0].text='Outra oferta';assert.equal(original.layers[0].text,'Oferta');});
test('validação de camadas restringe cor, fontes, limites e permissões',()=>{const t=template(1350,[smartLayer('X',{font:'<script>',color:'url()',size:999,stroke:-1,width:99999,canEdit:'true',canMove:false,canResize:true})]);const l=normalizeSmartTemplate(t).layers[0];assert.equal(l.size,500);assert.equal(l.width,1080);assert.equal(l.stroke,0);assert.equal(l.color,'#ffffff');assert.equal(l.font,'Montserrat');assert.equal(l.canEdit,false);assert.equal(l.canMove,false);assert.equal(l.canResize,true);assert.ok(SMART_FONTS.length>=26)});
test('quebra de linha e alinhamento são os mesmos no canvas de preview e exportação',()=>{const ctx=mockCtx(),l=smartLayer('Gol 2020\nR$ 45.900',{x:90,y:120,width:900,size:80,font:'Arial',align:'center',lineHeight:1.25});assert.deepEqual(wrapSmartText(ctx,l),['Gol 2020','R$ 45.900']);drawSmartLayers(ctx,template(1350,[l]));const baseline=80*smartFontStyle('Arial','700').ascent;assert.deepEqual(ctx.calls,[['Gol 2020',540,120+baseline],['R$ 45.900',540,220+baseline]]);assert.equal(ctx.textBaseline,'alphabetic');});
test('integração preserva câmera e enquadramento e exporta textos depois do PNG',()=>{
  const finish=src.slice(src.indexOf('async function finishPhotoFraming()'),src.indexOf('const PHOTO_TEXT_FONTS'));
  assert.ok(finish.indexOf('drawFramedSource(ctx,source')<finish.indexOf('ctx.drawImage(overlay'));
  assert.ok(finish.indexOf('ctx.drawImage(overlay')<finish.indexOf('drawSmartLayers(ctx,d.smartTemplate)'));
  assert.match(src,/mountCameraSmart\(filter,format.height\)/);assert.match(src,/mountFramingSmart\(\)/);
  assert.match(src,/resetSmartSession\(\)/); assert.match(css,/fs-smart-layer-root[^\n]*pointer-events:none/);
  const preview=src.slice(src.indexOf('function previewView()'),src.indexOf('function supportContactMarkup()'));assert.doesNotMatch(preview,/data-act="photo-edit"/);assert.match(preview,/data-act="photo-save"/);
});
class FakeElement {
 constructor(tag){this.tag=tag;this.children=[];this.style={};this.dataset={};this.events={};this.ctx=mockCtx();this.clientWidth=360;this.hidden=false}
 append(...nodes){this.children.push(...nodes);for(const n of nodes)n.parent=this}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this)}
 addEventListener(k,f){(this.events[k]||=[]).push(f)}
 removeEventListener(k,f){this.events[k]=(this.events[k]||[]).filter(z=>z!==f)}
 setAttribute(k,v){this[k]=v}
 closest(k){return k==='[data-layer]'&&this.dataset.layer?this:null}
 contains(target){return target===this||this.children.some(c=>c.contains(target))}
 getContext(){return this.ctx}
 getBoundingClientRect(){return {left:0,top:0,width:360,height:640}}
 setPointerCapture(){}
 focus(){}
 select(){}
 blur(){}
 fire(k,fields={}){const e={target:this,type:k,button:0,pointerId:1,clientX:100,clientY:100,preventDefault(){},stopPropagation(){},...fields};for(const cb of this.events[k]||[])cb(e)}
}
test('gestos do cliente respeitam bloqueios e restauração sem modificar filtro original',()=>{
 const previous=globalThis.document;globalThis.document={createElement:tag=>new FakeElement(tag),fonts:null};
 try{
  const stage=new FakeElement('stage'),original=template(1920,[smartLayer('Oferta',{canMove:false,canEdit:true,canResize:false,x:90,y:120})]),model=cloneSmartTemplate(original);
  const editor=createSmartLayerEditor(stage,model,{original});const root=stage.children[0],hit=root.children[1].children[0],sel=root.children[2],entry=root.children[3];
  root.fire('pointerdown',{target:hit,clientX:180,clientY:80});root.fire('pointermove',{target:hit,clientX:230,clientY:110});root.fire('pointerup',{target:hit,clientX:230,clientY:110});
  assert.equal(model.layers[0].x,90);assert.equal(model.layers[0].y,120);assert.equal(sel.children[0].hidden,true);
  root.fire('pointerdown',{target:hit});root.fire('pointerup',{target:hit});root.fire('pointerdown',{target:hit});root.fire('pointerup',{target:hit});assert.equal(entry.hidden,false);
  entry.value='Novo preço\nR$ 10';entry.fire('input');editor.flush();assert.equal(model.layers[0].text,'Novo preço\nR$ 10');assert.equal(original.layers[0].text,'Oferta');
  sel.children[1].onclick({stopPropagation(){}});assert.equal(model.layers[0].text,'Oferta');editor.destroy();
 }finally{globalThis.document=previous}
});
test('texto móvel pode ser arrastado e redimensionado sem alterar moldura ou foto',()=>{
 const old=globalThis.document;globalThis.document={createElement:t=>new FakeElement(t),fonts:null};
 try{
 const stage=new FakeElement('stage'),model=template(1920,[smartLayer('A',{x:90,y:120,size:80})]),editor=createSmartLayerEditor(stage,model),root=stage.children[0],hit=root.children[1].children[0],handle=root.children[2].children[0];
 root.fire('pointerdown',{target:hit,clientX:100,clientY:100});root.fire('pointermove',{target:hit,clientX:145,clientY:130});root.fire('pointerup',{target:hit});assert.equal(model.layers[0].x,225);assert.equal(model.layers[0].y,210);
 root.fire('pointerdown',{target:handle,clientX:100,clientY:100});root.fire('pointermove',{target:handle,clientX:155,clientY:120});root.fire('pointerup',{target:handle});assert.ok(model.layers[0].size>80);editor.destroy()
 }finally{globalThis.document=old}
});
test('cadastro simplificado oculta campos técnicos e mantém controles essenciais e propriedades salvas',()=>{
  const admin=src.slice(src.indexOf('function adminSmartView()'),src.indexOf('async function saveSmartAdmin('));
  for(const id of ['smartWeight','smartAlign','smartX','smartY','smartWidth','smartLineHeight'])assert.ok(!admin.includes(id),id);
  for(const id of ['smartText','smartFont','smartSize','smartColor','smartCanEdit','smartCanMove','smartCanResize'])assert.ok(admin.includes('id="'+id+'"'),id);
  const l=smartLayer('Exemplo',{weight:'600',align:'left',x:76.92,y:1075.74,width:973,lineHeight:1.15});
  const saved=normalizeSmartTemplate(template(1920,[l])).layers[0];
  for(const key of ['weight','align','x','y','width','lineHeight'])assert.equal(saved[key],l[key]);
});
test('alças laterais mudam apenas caixa e quebra de linha, sem mudar tamanho da fonte',()=>{
 const old=globalThis.document;globalThis.document={createElement:t=>new FakeElement(t),fonts:null};
 try{
 const stage=new FakeElement('stage'),model=template(1920,[smartLayer('Cliente de Nome da Cidade/PR',{x:90,y:120,width:300,size:80})]),editor=createSmartLayerEditor(stage,model,{admin:true}),root=stage.children[0],hit=root.children[1].children[0],box=root.children[2],left=box.children[2],right=box.children[3];
 root.fire('pointerdown',{target:hit});root.fire('pointerup',{target:hit});
 const layer=model.layers[0],before=wrapSmartText(mockCtx(),layer).length;
 root.fire('pointerdown',{target:right,clientX:130});root.fire('pointermove',{target:right,clientX:230});root.fire('pointerup',{target:right});
 assert.equal(layer.width,600);assert.equal(layer.size,80);assert.equal(layer.x,90);assert.ok(wrapSmartText(mockCtx(),layer).length<before);
 root.fire('pointerdown',{target:left,clientX:30});root.fire('pointermove',{target:left,clientX:40});root.fire('pointerup',{target:left});
 assert.equal(layer.x,120);assert.equal(layer.width,570);assert.equal(layer.size,80);editor.destroy();
 }finally{globalThis.document=old}
});
test('estilos da barra são preservados e renderizados com acentos, sem alterar conteúdo original',()=>{
 const l=smartLayer('ação e café',{font:'Open Sans Extra Bold',weight:'800',italic:true,underline:true,strike:true,uppercase:true});
 const t=normalizeSmartTemplate(template(1350,[l])),saved=t.layers[0],ctx=mockCtx();ctx.rects=[];ctx.fillRect=(...p)=>ctx.rects.push(p);
 assert.equal(saved.text,'ação e café');assert.equal(saved.weight,'800');assert.equal(saved.italic,true);
 drawSmartLayers(ctx,t);assert.equal(ctx.calls[0][0],'AÇÃO E CAFÉ');assert.match(ctx.font,/italic 800px|italic 800 82px/);assert.equal(ctx.rects.length,2);
 assert.match(src,/id="smartToolbar"/);assert.match(src,/id="smartFontSearch"/);assert.match(src,/id="smartEffects"/);
});
test('catálogo de fontes local contém arquivos verificados para português',()=>{
 const coverage=JSON.parse(readFileSync(new URL('../assets/smart-fonts/coverage.json',import.meta.url),'utf8'));
 assert.ok(SMART_FONTS.length>=65);assert.ok(coverage.files.length>=60);
 assert.match(coverage.required,/ÁÀÂÃÉÊÍÓÔÕÚÜÇ/);assert.match(coverage.required,/áàâãéêíóôõúüç/);
 const sheet=readFileSync(new URL('../assets/smart-fonts/fonts.css',import.meta.url),'utf8');
 for(const f of coverage.files){assert.match(sheet,new RegExp(f.file.replace('.','\\.')));const data=readFileSync(new URL('../assets/smart-fonts/'+f.file,import.meta.url));assert.equal(data.subarray(0,4).toString(),'wOF2');assert.equal(data.length,f.bytes);}
});
test('permissões têm caixas fixas em coluna alinhada e cadastro unificado na biblioteca',()=>{
 assert.match(css,/\.fs-smart-permissions label\{[^}]*grid-template-columns:18px minmax\(0,1fr\)[^}]*text-align:left/);
 assert.match(css,/\.fs-smart-panel \.fs-smart-permissions input\[type=checkbox\]\{[^}]*width:18px!important[^}]*margin:0!important/);
 assert.match(src,/button\('Cadastrar filtro','smart-admin-new'\)/);
 assert.doesNotMatch(src,/button\('Enviar PNG','add-filter'\)/);
 assert.match(src,/id="smartPNG" type="file"/);
});

test('Dois cliques ou toques próximos no mesmo texto; arraste, distância e troca de camada não contam',()=>{
  const tracker=createTextTapTracker(),touch={pointerType:'touch',clientX:100,clientY:100},mouse={...touch,pointerType:'mouse'};
  assert.equal(tracker.tap('a',touch,100),false);
  assert.equal(tracker.tap('a',{...touch,clientX:104},300),true);
  assert.equal(tracker.tap('a',mouse,500),false);
  assert.equal(tracker.tap('a',mouse,650),true);
  assert.equal(tracker.tap('a',touch,900),false);
  assert.equal(tracker.tap('b',touch,1000),false);
  assert.equal(tracker.tap('b',{...touch,clientX:150},1100),false);
  assert.equal(tracker.tap('b',{...touch,clientX:150},1700),false);
  tracker.reset();assert.equal(tracker.tap('b',touch,1800),false);
});
test('Cliente: dois toques editam na arte, permissões continuam respeitadas',()=>{
  const old=globalThis.document;globalThis.document={createElement:t=>new FakeElement(t),fonts:null};
  try{
    const stage=new FakeElement('stage'),model=template(1920,[smartLayer('Oferta'),smartLayer('Bloqueado',{canEdit:false})]);
    const editor=createSmartLayerEditor(stage,model),root=stage.children[0],hit=root.children[1].children[0],locked=root.children[1].children[1],entry=root.children[3];
    const tap=(target)=>{root.fire('pointerdown',{target,pointerType:'touch'});root.fire('pointerup',{target,pointerType:'touch'})};
    tap(locked);tap(locked);assert.equal(entry.hidden,true);
    tap(hit);assert.equal(entry.hidden,true);tap(hit);assert.equal(entry.hidden,false);
    entry.value='Oferta alterada';entry.fire('input');editor.flush();
    assert.equal(model.layers[0].text,'Oferta alterada');assert.equal(model.layers[1].text,'Bloqueado');
    editor.destroy();
  }finally{globalThis.document=old}
});

test('Sombra preserva efeitos antigos e limita cor, intensidade, desfoque, distância e direção',()=>{
  assert.deepEqual(normalizeTextShadow(),{color:'#000000',opacity:.6,blur:8,distance:4,angle:90});
  assert.deepEqual(normalizeTextShadow({color:'url(invalid)',opacity:2,blur:1000,distance:-8,angle:999}),{color:'#000000',opacity:1,blur:120,distance:0,angle:360});
  const s=textShadowGeometry({color:'#ff00aa',opacity:.42,blur:20,distance:30,angle:270});
  assert.equal(s.x,0);assert.equal(s.y,-30);assert.equal(s.rgba,'rgba(255,0,170,0.42)');
  assert.equal(textShadowCss({shadow:true,shadowSettings:s},.5),'0px -15px 10px rgba(255,0,170,0.42)');
  assert.equal(textShadowCss({shadow:false,shadowSettings:s}),'none');
  const old=normalizeSmartTemplate(template(1920,[smartLayer('Legado',{shadow:true})]));
  const ctx=mockCtx(),calls=[];ctx.fillText=function(){calls.push([this.shadowColor,this.shadowBlur,this.shadowOffsetX,this.shadowOffsetY])};
  drawSmartLayers(ctx,old);
  assert.deepEqual(calls,[['rgba(0,0,0,0.6)',8,0,4]]);
});
test('Configuração de sombra permanece depois de normalizar e clonar o template do cliente',()=>{
  const settings={color:'#fa3456',opacity:.8,blur:0,distance:22,angle:45};
  const original=template(1920,[smartLayer('Oferta',{shadow:true,shadowSettings:settings})]);
  const model=cloneSmartTemplate(original,1350);
  assert.deepEqual(model.layers[0].shadowSettings,settings);
  model.layers[0].shadowSettings.blur=40;
  assert.equal(original.layers[0].shadowSettings.blur,0);
});

test('O modelo B-5 possui a mesma coordenada de texto em motores que usam ascensores diferentes',()=>{
  const title=smartLayer('BOM',{font:'Open Sans',size:314.5962542486405,weight:'700',x:100,y:107,width:880});
  const body=smartLayer('Toda nossa equipe já esta pronta para te ajudar!',{font:'Arial',size:63.32363036739316,weight:'700',y:1657});
  const model=template(1920,[title,body]);
  const desktop=mockCtx(),mobile=mockCtx();
  desktop.measureText=t=>({width:t.length*20,fontBoundingBoxAscent:240,actualBoundingBoxAscent:225});
  mobile.measureText=t=>({width:t.length*20,fontBoundingBoxAscent:336,actualBoundingBoxAscent:225});
  drawSmartLayers(desktop,model);drawSmartLayers(mobile,model);
  assert.deepEqual(desktop.calls,mobile.calls);
  assert.equal(desktop.textBaseline,'alphabetic');assert.equal(mobile.textBaseline,'alphabetic');
  assert.ok(Math.abs(desktop.calls[0][2]-(107+314.5962542486405*1567/2048))<.001);
  assert.equal(title.y,107);assert.equal(body.y,1657);
});
test('Todas as fontes oferecidas usam métricas tipográficas portáteis, inclusive aliases',()=>{
  for(const f of SMART_FONT_CATALOG){
    const style=smartFontStyle(f.name,f.weight);assert.equal(style.hosted,true);
    assert.ok(Number.isFinite(style.ascent)&&style.ascent>0&&style.ascent<2,f.name);
  }
  assert.equal(smartFontStyle('Arial','700').family,'"FS-arimo"');
  assert.equal(smartFontStyle('Georgia','700').family,'"FS-libre-baskerville"');
  const l=smartLayer('Custom',{font:'FSFont_123',size:80});
  assert.equal(smartBaselineOffset({measureText:()=>({actualBoundingBoxAscent:55,fontBoundingBoxAscent:90})},l),59);
  assert.equal(smartBaselineOffset({measureText:()=>({actualBoundingBoxAscent:55,fontBoundingBoxAscent:75})},l),59);
});
test('Câmera, editor e exportação usam a mesma revisão do renderizador de texto',()=>{
  for(const path of ['app.js','creative-editor.js','creative-render.js']){
    const code=readFileSync(new URL('../'+path,import.meta.url),'utf8');
    assert.match(code,/smart-filters\.js\?v=20261218-font-metrics/);
  }
});
