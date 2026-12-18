import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {blankDesign,makeLayer,resolveDesign,companyCreativeProfile,editableLayers,fitBox,assertDesign,reorderCreativeLayer,moveCreativeLayerToSlot,creativeLayerDropSlot,resizeCreativeTextWidth,centerCreativeTextBox} from '../creative-core.js';
const company={name:'Loja A',phone:'44 0000-0000',creative_profile:{primary:'#ff0000',secondary:'#000000',neutral:'#ffffff',instagram:'@lojaa'}};
test('Só troca cores explicitamente vinculadas, inclusive cada ponto do degradê',()=>{
  const d=blankDesign(1350),shape=makeLayer('rect',1350);shape.fill.kind='linear';shape.fill.angle=67;shape.fill.stops[0].role='primary';shape.fill.stops[0].alpha=.3;shape.fill.stops[1].color='#aabbcc';d.layers.push(shape);
  const a=resolveDesign(d,company);
  assert.equal(a.layers[0].fill.stops[0].color,'#ff0000');
  assert.equal(a.layers[0].fill.stops[1].color,'#aabbcc');
  assert.equal(a.layers[0].fill.stops[0].alpha,.3);
  assert.equal(a.layers[0].fill.angle,67);
  assert.equal(d.layers[0].fill.stops[0].role,'primary');
  a.layers[0].fill.stops[0].color='#123456';
  assert.notEqual(d.layers[0].fill.stops[0].color,'#123456');
});
test('Campos dinâmicos opcionais não deixam texto fictício e continuam editáveis',()=>{
  const d=blankDesign();for(const binding of ['name','phone','instagram','tiktok','fixed']){const l=makeLayer('text');l.binding=binding;l.text='Exemplo';d.layers.push(l)}
  const layers=editableLayers(resolveDesign(d,company));
  assert.deepEqual(layers.map(l=>l.text),['Loja A','44 0000-0000','@lojaa','','Exemplo']);
  assert.ok(layers.every(l=>l.canMove&&l.canResize&&l.canEdit));
});
test('Logo horizontal e vertical preservam proporção e ficam centralizadas',()=>{
  assert.deepEqual(fitBox(1200,400,1080,1080),{w:1080,h:360,x:0,y:360});
  assert.deepEqual(fitBox(400,1200,1080,1080),{w:360,h:1080,x:360,y:0});
});
test('Os novos dados são opcionais e não mudam a identidade visual da plataforma',()=>{
  assert.deepEqual(companyCreativeProfile({creative_primary:'#123456',creative_instagram:' @loja '}),{address:'',whatsapp:'',instagram:'@loja',facebook:'',tiktok:'',primary:'#123456',secondary:'#101d39',neutral:'#ffffff'});
});
test('Valida formatos e limite de textos; manter modelo separado do PNG',()=>{
  const d=blankDesign(1350);d.layers.push(makeLayer('rect',1350));assert.equal(assertDesign(d),d);
  for(let i=0;i<31;i++)d.layers.push(makeLayer('text',1350));
  assert.throws(()=>assertDesign(d),/30 caixas/);
});
test('Migração aditiva sem backfill, biblioteca inacessível para clientes e cópia única',()=>{
  const sql=readFileSync(new URL('../supabase/migrations/20261217_011_creative_studio.sql',import.meta.url),'utf8');
  assert.match(sql,/creative_masters enable row level security/);
  assert.match(sql,/creative_onboarding enable row level security/);
  assert.match(sql,/filters\(company_id,creative_master_id\)/);
  assert.doesNotMatch(sql,/update\s+public\.(companies|filters)\s+set/i);
  const src=readFileSync(new URL('../app.js',import.meta.url),'utf8');
  assert.match(src,/await listCreativeMasters\(api,true\);\s+const created=await manager\(\{action:'create'/);
  const edge=readFileSync(new URL('../supabase/functions/manage-client/index.ts',import.meta.url),'utf8');
  assert.match(edge,/if \(creativeProfile && creativeMasters.length\)/);
  assert.match(edge,/company_id: createdCompany.id, masters: creativeMasters/);
});
test('Rotação mantém o centro da forma e a seleção acompanha o ângulo',async()=>{
  const {hitLayer,rotateVector}=await import('../creative-core.js');
  const l=Object.assign(makeLayer('rect'),{x:10,y:20,w:200,h:40,rotation:90});
  assert.ok(hitLayer(l,{x:110,y:125}));
  assert.ok(!hitLayer(l,{x:200,y:40}));
  const v=rotateVector(100,0,90);
  assert.ok(Math.abs(v.x)<1e-8);assert.equal(v.y,100);
});
test('Imagens incorporadas permanecem fixas e validadas na cópia',async()=>{
  const {isEmbeddedImage,designBytes,MAX_DESIGN_BYTES}=await import('../creative-core.js');
  const d=blankDesign(),l=makeLayer('image');
  l.src='data:image/png;base64,aGVsbG8=';d.layers.push(l);
  assert.equal(assertDesign(d),d);assert.equal(resolveDesign(d,company).layers[0].src,l.src);
  assert.ok(!isEmbeddedImage('https://example.com/img.png'));
  l.src='data:image/svg+xml;base64,aGVsbG8=';assert.throws(()=>assertDesign(d),/Imagem incorporada inválida/);
  l.src='data:image/png;base64,'+'A'.repeat(MAX_DESIGN_BYTES);
  assert.ok(designBytes(d)>MAX_DESIGN_BYTES);assert.throws(()=>assertDesign(d),/Modelo muito grande/);
});

test('Arredondamento uniforme e independente respeita as dimensões e as cópias',async()=>{
  const {effectiveCornerRadii,cornerRadiusLimit}=await import('../creative-core.js');
  const d=blankDesign(),l=makeLayer('rect');l.w=300;l.h=100;l.radius=40;d.layers.push(l);
  assert.equal(cornerRadiusLimit(l.w,l.h),50);
  assert.deepEqual(effectiveCornerRadii(l),[40,40,40,40]);
  l.cornerRadii=[0,80,20,-5];
  assert.deepEqual(effectiveCornerRadii(l),[0,50,20,0]);
  assert.deepEqual(effectiveCornerRadii(l,40,300),[0,20,20,0]);
  assert.deepEqual(resolveDesign(d,company).layers[0].cornerRadii,l.cornerRadii);
});
test('Cantos de triângulos e desenhos Bézier não cruzam bordas e preservam pontos suaves',async()=>{
  const {roundedPathSegments}=await import('../creative-core.js');
  const points=[{x:.5,y:0},{x:1,y:1},{x:0,y:1}];
  const plain=roundedPathSegments(points,200,120,0);
  assert.deepEqual(plain[0].curve[0],{x:100,y:0,dx:0,dy:0});
  assert.ok(!plain.some(s=>s.roundedEnd));
  const rounded=roundedPathSegments(points,200,120,60);
  assert.ok(rounded.every(s=>s.roundedEnd));
  for(const seg of rounded)for(const p of seg.curve){assert.ok(Number.isFinite(p.x));assert.ok(Number.isFinite(p.y));assert.ok(p.x>=0&&p.x<=200&&p.y>=0&&p.y<=120)}
  const curve=roundedPathSegments([{x:0,y:0,dx:.1,dy:0},{x:1,y:0,dx:.1,dy:0},{x:.5,y:1,dx:0,dy:0}],200,120,40);
  assert.equal(curve[0].roundedEnd,false);
  assert.equal(curve[1].roundedEnd,true);
});
test('Canvas recorta imagens e aplica o contorno também aos degradês',async()=>{
  const {paintCreative,prepareCreativeImages}=await import('../creative-render.js');
  const calls=[],gradient={addColorStop(...a){calls.push(['stop',...a])}};
  const methods=['clearRect','save','translate','rotate','beginPath','moveTo','lineTo','arcTo','closePath','fill','clip','drawImage','restore','bezierCurveTo','quadraticCurveTo'];
  const ctx=Object.fromEntries(methods.map(m=>[m,(...args)=>calls.push([m,...args])]));
  ctx.createLinearGradient=()=>gradient;
  const canvas={width:1080,height:1350,getContext:()=>ctx};
  const d=blankDesign(1350);const rect=makeLayer('rect');rect.fill.kind='linear';rect.radius=20;d.layers.push(rect);
  const tri=makeLayer('triangle');tri.radius=20;d.layers.push(tri);
  paintCreative(canvas,d,{includeText:false});
  assert.ok(calls.some(c=>c[0]==='stop'));assert.ok(calls.some(c=>c[0]==='arcTo'));assert.ok(calls.some(c=>c[0]==='quadraticCurveTo'));
  const oldImage=globalThis.Image;
  try{
    globalThis.Image=class {naturalWidth=200;naturalHeight=100;set src(v){queueMicrotask(()=>this.onload())}};
    const photo=makeLayer('image');photo.src='data:image/png;base64,YWJj';photo.cornerRadii=[20,0,0,20];d.layers=[photo];
    await prepareCreativeImages(d);calls.length=0;paintCreative(canvas,d,{includeText:false});
    const clip=calls.findIndex(c=>c[0]==='clip'),image=calls.findIndex(c=>c[0]==='drawImage');
    assert.ok(clip>=0&&image>clip);assert.equal(calls.filter(c=>c[0]==='arcTo').length,2);
    photo.cornerRadii=[0,0,0,0];calls.length=0;paintCreative(canvas,d,{includeText:false});
    assert.ok(!calls.some(c=>c[0]==='clip'));assert.ok(calls.some(c=>c[0]==='drawImage'));
  }finally{if(oldImage===undefined)delete globalThis.Image;else globalThis.Image=oldImage}
});

test('Arrastar camadas: a lista invertida controla sobreposição e conserva o histórico',()=>{
  const shape=makeLayer('rect'),image=makeLayer('image'),logo=makeLayer('logo');
  const doc=[shape,image,logo];
  const front=reorderCreativeLayer(doc,shape.id,logo.id,'before');
  assert.deepEqual(front,[image,logo,shape]);
  assert.deepEqual(doc,[shape,image,logo]);
  assert.deepEqual(reorderCreativeLayer(front,shape.id,image.id,'after'),doc);
  assert.strictEqual(reorderCreativeLayer(doc,image.id,logo.id,'after'),doc);
  assert.strictEqual(reorderCreativeLayer(doc,image.id,image.id,'before'),doc);
  assert.strictEqual(reorderCreativeLayer(doc,image.id,'inexistente','after'),doc);
});
test('Arrastar entre grupos mantém textos editáveis sobre o PNG e reordena dentro de cada grupo',()=>{
  const rect=makeLayer('rect'),image=makeLayer('image'),a=makeLayer('text'),b=makeLayer('text');
  const doc=[rect,image,a,b];
  const next=reorderCreativeLayer(doc,rect.id,b.id,'before');
  assert.deepEqual(next,[image,rect,a,b]);
  assert.deepEqual(reorderCreativeLayer(next,b.id,image.id,'after'),[image,rect,b,a]);
  assert.deepEqual(reorderCreativeLayer(doc,a.id,b.id,'before'),[rect,image,b,a]);
  assert.strictEqual(reorderCreativeLayer(doc,image.id,b.id,'before'),doc);
});

test('Studio abre o textarea na arte por dois toques, mantém vínculo e salva uma entrada de histórico',()=>{
  const src=readFileSync(new URL('../creative-editor.js',import.meta.url),'utf8');
  const css=readFileSync(new URL('../creative-studio.css',import.meta.url),'utf8');
  assert.match(src,/id="creativeInlineText"/);
  assert.match(src,/textTaps\.tap\(l\.id,e\)\)openInline\(\)/);
  assert.match(src,/if\(!inlineEdit\.snapshotted\)\{snapshot\(\);inlineEdit\.snapshotted=true\}/);
  assert.match(src,/l\.text=value/);
  assert.match(src,/entry\.addEventListener\('blur',finishInline\)/);
  assert.match(src,/layers:d\.layers\.filter\(l=>l\.id!==inlineEdit\.id\)/);
  assert.match(css,/\.creative-inline-text\[hidden\]\{display:none!important\}/);
});

test('Alças laterais ajustam a caixa de texto sem mudar fonte, altura ou a outra borda',()=>{
  const l=makeLayer('text');Object.assign(l,{x:80,w:920,h:110,size:80});
  const right=resizeCreativeTextWidth(l,-350,'right');
  assert.deepEqual(right,{x:80,w:570});
  const left=resizeCreativeTextWidth(l,350,'left');
  assert.deepEqual(left,{x:430,w:570});
  assert.equal(left.x+left.w,l.x+l.w);
  assert.deepEqual(resizeCreativeTextWidth(l,-3000,'right'),{x:80,w:40});
  assert.deepEqual(resizeCreativeTextWidth(l,-5000,'left'),{x:-80,w:1080});
  Object.assign(l,left);
  assert.equal(l.size,80);assert.equal(l.h,110);
  assert.equal(editableLayers({layers:[l]})[0].width,570);
});
test('Seleção de texto oferece as duas alças, bloqueadas para outras formas',()=>{
  const src=readFileSync(new URL('../creative-editor.js',import.meta.url),'utf8');
  assert.match(src,/data-text-width="left"/);
  assert.match(src,/data-text-width="right"/);
  assert.match(src,/handle\.hidden=l\.type!=='text'\|\|l\.locked/);
  assert.match(src,/resizeCreativeTextWidth\(drag,dx,drag\.widthSide\)/);
  assert.match(src,/smartBounds\(canvas\.getContext\('2d'\),smart\)\.height/);
});

test('Sombra personalizada acompanha cópia e template editável, sem mudar o modelo mestre',async()=>{
  const {normalizeSmartTemplate,drawSmartLayers}=await import('../smart-filters.js');
  const d=blankDesign(1350),t=makeLayer('text'),rect=makeLayer('rect');
  t.shadow=true;t.shadowSettings={color:'#7733ee',opacity:.73,blur:24,distance:18,angle:180};t.binding='phone';d.layers=[rect,t];
  const resolved=resolveDesign(d,company),template=normalizeSmartTemplate({version:1,height:1350,layers:editableLayers(resolved),fonts:[]});
  assert.equal(template.layers[0].text,company.phone);
  assert.deepEqual(template.layers[0].shadowSettings,t.shadowSettings);
  assert.equal(template.layers[0].shadow,true);
  const calls=[],ctx={save(){},restore(){},measureText(t){return {width:t.length*20}},fillText(){calls.push([this.shadowColor,this.shadowBlur,this.shadowOffsetX,this.shadowOffsetY])}};
  drawSmartLayers(ctx,template);
  assert.deepEqual(calls[0],['rgba(119,51,238,0.73)',24,-18,0]);
  template.layers[0].shadowSettings.opacity=0;
  assert.equal(d.layers[1].shadowSettings.opacity,.73);
  assert.equal(editableLayers({layers:[makeLayer('text')]})[0].shadow,false);
});
test('Painel de sombra oferece controles por texto e quatro estilos rápidos',()=>{
  const src=readFileSync(new URL('../creative-editor.js',import.meta.url),'utf8');
  for(const control of ['shadow.color','shadow.opacity','shadow.blur','shadow.distance','shadow.angle','shadow-soft','shadow-deep','shadow-hard','shadow-glow'])assert.ok(src.includes(control),control);
  assert.match(src,/data-prop="shadow"/);
  assert.match(src,/snapshot\(\);l\.shadow=true;l\.shadowSettings=normalizeTextShadow\(preset\)/);
});

test('Arraste contínuo: atravessa diversas camadas, ignora o próprio cartão e pode voltar ao início',()=>{
  const layers=['rect','image','ellipse','logo','triangle','path'].map(makeLayer);
  const original=[...layers],id=layers[0].id;
  const visual=[...layers].reverse();
  const rows=visual.map((l,i)=>({id:l.id,center:20+i*48}));
  const firstSlot=creativeLayerDropSlot(rows,id,10);
  const front=moveCreativeLayerToSlot(layers,id,firstSlot);
  assert.equal(front.at(-1).id,id);
  const shifted=[...front].reverse().map((l,i)=>({id:l.id,center:20+i*48}));
  const middleSlot=creativeLayerDropSlot(shifted,id,120);
  const middle=moveCreativeLayerToSlot(layers,id,middleSlot);
  assert.equal([...middle].reverse()[middleSlot].id,id);
  const bottom=moveCreativeLayerToSlot(layers,id,creativeLayerDropSlot(shifted,id,400));
  assert.strictEqual(bottom,layers);
  assert.deepEqual(layers,original);
});
test('A prévia da ordem é aplicada durante o arraste e salva uma única ação ao soltar',()=>{
  const src=readFileSync(new URL('../creative-editor.js',import.meta.url),'utf8');
  assert.match(src,/layers:layerDrag\.next/);
  assert.match(src,/list\.insertBefore\(d\.source,nextRow\);d\.slot=slot;d\.next=next;\s*draw\(\)/);
  assert.match(src,/if\(d\.moved&&d\.next!==doc\.layers\)\{snapshot\(\);doc\.layers=d\.next\}/);
  assert.match(src,/creative-layer-ghost/);
  assert.match(src,/inspector\.scrollTop\+=speed/);
});

test('Alinhar o texto e centralizar a caixa são independentes e mantêm fonte e vínculos',()=>{
  const l=makeLayer('text');l.w=400;l.x=99;l.y=200;l.align='right';l.binding='phone';
  assert.deepEqual(centerCreativeTextBox(l,1920,'horizontal'),{x:340});
  assert.deepEqual(centerCreativeTextBox(l,1920,'vertical',220),{y:850});
  assert.deepEqual(centerCreativeTextBox(l,1350,'vertical',1800),{y:0});
  assert.equal(l.align,'right');assert.equal(l.binding,'phone');
  l.align='center';Object.assign(l,centerCreativeTextBox(l,1920,'horizontal'));
  assert.equal(editableLayers({layers:[l]})[0].align,'center');
});
test('Editor mostra três botões com estado ativo de alinhamento e centralização da caixa',()=>{
  const src=readFileSync(new URL('../creative-editor.js',import.meta.url),'utf8');
  assert.match(src,/aria-label="Alinhamento do texto"/);
  assert.match(src,/aria-pressed/);
  assert.match(src,/centerCreativeTextBox\(l,doc\.height,act\.slice\(7\),boxHeight\(l\)\)/);
  assert.match(src,/snapshot\(\);l\.align=align;render\(\)/);
});

test('Biblioteca de contato: ícones vetoriais são camadas independentes e reutilizáveis',async()=>{
  const {creativeIcons,creativeIconStyles,isCreativeIcon}=await import('../creative-core.js');
  assert.deepEqual(Object.keys(creativeIcons).slice(0,8),['phone','location','whatsapp','instagram','facebook','tiktok','email','website']);
  assert.ok(Object.keys(creativeIcons).length>=24);
  for(const icon of Object.keys(creativeIcons)){
    assert.ok(isCreativeIcon(icon));const d=blankDesign(),l=makeLayer('icon',1920,icon);d.layers.push(l);
    assert.equal(l.w,l.h);assert.equal(l.name,creativeIcons[icon].label);assert.equal(l.iconStyle,'badge');
    l.fill.stops[0].color='#112233';l.fill.stops[0].role='primary';l.opacity=.55;l.rotation=37;
    for(const style of creativeIconStyles){
      l.iconStyle=style;assert.equal(assertDesign(d),d);
      const resolved=resolveDesign(d,company).layers[0];
      assert.equal(resolved.icon,icon);assert.equal(resolved.iconStyle,style);
      assert.equal(resolved.fill.stops[0].color,'#ff0000');assert.equal(resolved.opacity,.55);assert.equal(resolved.rotation,37);
      assert.equal(l.fill.stops[0].color,'#112233');
    }
    l.fill.kind='linear';l.fill.stops[1].role='neutral';
    assert.equal(resolveDesign(d,company).layers[0].fill.stops[1].color,'#ffffff');
    l.fill.stops[0].role='fixed';
    assert.equal(resolveDesign(d,company).layers[0].fill.stops[0].color,'#112233');
    assert.equal(editableLayers(d).length,0);
  }
  assert.throws(()=>makeLayer('icon',1920,'__proto__'),/Ícone desconhecido/);
  const d=blankDesign();d.layers.push(makeLayer('icon'));
  d.layers[0].iconStyle='wrong';assert.throws(()=>assertDesign(d),/Ícone inválido/);
});

test('Renderização de ícones usa contornos vetoriais em vez de PNG branco ou texto',async()=>{
  const {paintCreativeIcon}=await import('../creative-render.js');
  const paths=[],fills=[];
  const OldPath=globalThis.Path2D,OldMatrix=globalThis.DOMMatrix;
  globalThis.Path2D=class {constructor(d){this.d=d;this.ops=[];paths.push(this)} arc(...v){this.ops.push(['arc',v])} closePath(){} addPath(p,m){this.ops.push(['path',p,m?.values])}};
  globalThis.DOMMatrix=class {constructor(values){this.values=values}};
  try{
    const l=makeLayer('icon',1920,'location');l.w=240;l.h=120;
    const ctx={fill(p,rule){fills.push([p,rule])}};
    paintCreativeIcon(ctx,l);
    assert.equal(fills[0][1],'evenodd');
    assert.equal(paths[1].ops[0][0],'arc');
    assert.deepEqual(paths[1].ops[1][2],[.62,0,0,.62,4.56,4.56]);
    assert.deepEqual(fills[0][0].ops[0][2],[5,0,0,5,60,0]);
    l.iconStyle='plain';paintCreativeIcon(ctx,l);
    assert.equal(paths[4].ops[0][0],'path');assert.equal(fills[1][1],'evenodd');
  } finally{globalThis.Path2D=OldPath;globalThis.DOMMatrix=OldMatrix}
});

test('Biblioteca separa Stories e Feed e combina o formato com a categoria',async()=>{
  const {creativeCategories,filterCreativeMasters,creativeLibraryToolbar}=await import('../creative-library.js');
  const masters=[{name:'B1',category:'Bom dia',design:blankDesign(1920)},{name:'B2',category:'Bom dia',design:blankDesign(1350)},{name:'O1',category:'Ofertas',design:blankDesign(1920)}];
  assert.deepEqual(creativeCategories(masters),['Bom dia','Ofertas']);
  assert.deepEqual(filterCreativeMasters(masters,{format:'1920',category:'Bom dia'}).map(m=>m.name),['B1']);
  assert.deepEqual(filterCreativeMasters(masters,{format:'1350',category:'Bom dia'}).map(m=>m.name),['B2']);
  assert.deepEqual(filterCreativeMasters(masters,{format:'1350',category:'Ofertas'}),[]);
  const html=creativeLibraryToolbar(masters,{format:'1920',category:'Bom dia'});
  assert.match(html,/1080 × 1920 · 1/);assert.match(html,/1080 × 1350 · 1/);
});
test('Disponibilidade calcula apenas mudanças explícitas, respeitando dados faltantes e geração pendente',async()=>{
  const {creativeAvailabilityRows,creativeAvailabilityChanges,creativeBrandRequirements}=await import('../creative-library.js');
  const design=blankDesign();const shape=makeLayer('rect');shape.fill.stops[0].role='primary';design.layers.push(shape,makeLayer('logo'));
  const master={id:'m',name:'Bom dia',published:true,design};
  const companies=[{id:'a',name:'A',logo_path:'a/logo.png',creative_profile:{primary:'#ff0000'}},{id:'b',name:'B'},{id:'c',name:'C',logo_path:'c/logo.png',creative_profile:{primary:'#123456'}},{id:'d',name:'D',logo_path:'d/logo.png',creative_profile:{primary:'#123456'}}];
  const rows=creativeAvailabilityRows(master,companies,[{company_id:'a',active:true},{company_id:'b',active:false}],['d']);
  assert.equal(rows[0].selected,true);assert.equal(rows[1].disabled,false,'existing copies remain restorable even without profile');assert.equal(rows[2].disabled,false);assert.equal(rows[3].disabled,true);
  assert.deepEqual(creativeAvailabilityChanges(rows,['a']),[]);
  assert.deepEqual(creativeAvailabilityChanges(rows,['b','c','d']),[{companyId:'a',visible:false},{companyId:'b',visible:true},{companyId:'c',visible:true}]);
  assert.match(creativeBrandRequirements(master,{logo_path:'logo.png'}),/cores/);
  assert.match(creativeBrandRequirements(master,{}),/logotipo/);
});
test('Distribuir e ocultar filtros não apaga nem sobrescreve as cópias existentes',async()=>{
  const {setCreativeCopyVisibility,setCreativeFutureAvailability}=await import('../creative-storage.js');
  const design=blankDesign();const l=makeLayer('rect');l.fill.stops[0].role='primary';design.layers.push(l);
  const master={id:'m1',name:'Modelo',category:'Bom dia',published:false,design};
  const tables={
    filters:[{id:'f1',company_id:'a',creative_master_id:'m1',category_id:'ca',active:true,name:'Nome personalizado',storage_path:'a/old.png',creative_design:{custom:true},sort_order:7},{id:'other',company_id:'b',creative_master_id:'other',active:true,name:'Outro',category_id:'cb',sort_order:4}],
    categories:[{id:'ca',company_id:'a',name:'Bom dia'},{id:'cb',company_id:'b',name:'Bom dia'}],
    companies:[{id:'a',name:'A'},{id:'b',name:'B',creative_profile:{primary:'#ff0000'}},{id:'c',name:'C'}],
    creative_onboarding:[{company_id:'c',completed:false}],creative_masters:[master]
  };
  const mutations=[],uploads=[],api={from(table){
    let op='read',payload,where=[],mode='list',lim=Infinity,ordering=null;
    const q={select(){return q},eq(k,v){where.push([k,v]);return q},order(k,o){ordering=[k,o];return q},limit(n){lim=n;return q},single(){mode='single';return q},maybeSingle(){mode='single';return q},update(v){op='update';payload=v;return q},insert(v){op='insert';payload=v;return q},then(resolve,reject){
      let rows=tables[table].filter(r=>where.every(([k,v])=>r[k]===v));
      if(op==='update'){mutations.push({table,where,payload});rows.forEach(r=>Object.assign(r,payload))}
      if(op==='insert'){mutations.push({table,payload});const row={id:'new'+tables[table].length,...payload};tables[table].push(row);rows=[row]}
      if(ordering){const [k,o]=ordering;rows=[...rows].sort((a,b)=>(a[k]-b[k])*(o?.ascending===false?-1:1))}
      rows=rows.slice(0,lim);return Promise.resolve({data:mode==='single'?rows[0]||null:rows,error:null}).then(resolve,reject);
    }};return q;
  },storage:{from(){return {upload(path){uploads.push(path);return Promise.resolve({error:null})},remove(){throw Error('Não deve remover cópias existentes')}}}}};
  const original=structuredClone(tables.filters[0]);
  assert.equal(await setCreativeCopyVisibility(api,master,'a',false),'hidden');
  assert.deepEqual(tables.filters[0],{...original,active:false});
  assert.equal(await setCreativeCopyVisibility(api,master,'a',true),'activated');
  assert.deepEqual(tables.filters[0],original);assert.equal(uploads.length,0);
  assert.ok(mutations.every(m=>m.table==='filters'&&Object.keys(m.payload).join(',')==='active'&&m.where.some(([k,v])=>k==='creative_master_id'&&v==='m1')));
  assert.equal(await setCreativeCopyVisibility(api,master,'b',true,{renderArtifacts:async d=>{assert.equal(d.layers[0].fill.stops[0].color,'#ff0000');return {blob:new Blob(['png']),template:null}}}),'created');
  const created=tables.filters.find(f=>f.company_id==='b'&&f.creative_master_id==='m1');
  assert.equal(created.category_id,'cb');assert.equal(created.sort_order,5);assert.equal(created.active,true);assert.ok(uploads[0].startsWith('b/'));
  assert.equal(await setCreativeCopyVisibility(api,master,'b',true),'unchanged');assert.equal(uploads.length,1);
  await assert.rejects(setCreativeCopyVisibility(api,master,'c',true),/geração pendente/);
  await setCreativeFutureAvailability(api,master.id,true);assert.equal(master.published,true);
  assert.equal(tables.filters.find(f=>f.id==='other').active,true);
});

test('Faixas reutilizáveis preservam proporções, cores independentes, vínculo e transparência',async()=>{
  const {creativeBanners,bannerGeometry,bannerHasInterior}=await import('../creative-banners.js');
  const {creativeColorStops}=await import('../creative-core.js');
  const {creativeBrandRequirements}=await import('../creative-library.js');
  for(const [key,preset] of Object.entries(creativeBanners)){
    const d=blankDesign(),l=makeLayer('banner',1920,key);d.layers=[l];
    assert.equal(assertDesign(d),d);assert.equal(l.icon,preset.icon);
    l.fill.stops[0].role='primary';l.glyphFill.role='neutral';l.interiorFill.role='secondary';
    l.interiorFill.alpha=.4;const resolved=resolveDesign(d,company).layers[0];
    assert.equal(resolved.fill.stops[0].color,'#ff0000');assert.equal(resolved.glyphFill.color,'#ffffff');
    if(bannerHasInterior(key))assert.equal(resolved.interiorFill.color,'#000000');
    assert.equal(resolved.interiorFill.alpha,.4);
    assert.equal(l.fill.stops[0].role,'primary');assert.equal(l.glyphFill.role,'neutral');
    assert.ok(creativeColorStops(l,true).some(s=>s.role==='neutral'));
    assert.match(creativeBrandRequirements({design:d},{creative_profile:{primary:'#123456'}}),/cores/);
    for(const side of ['left','right']){
      const a=bannerGeometry(key,300,50,side),b=bannerGeometry(key,900,50,side);
      assert.equal(a.glyph.size,b.glyph.size);assert.ok(a.glyph.x>=0&&a.glyph.x+a.glyph.size<=300);
      assert.equal(Boolean(a.inside),bannerHasInterior(key));assert.ok(!a.outer.includes('NaN'));
    }
    l.icon='__proto__';assert.throws(()=>assertDesign(d),/Faixa inválida/);
  }
});
test('A biblioteca visual conserva ferramentas originais e mostra faixas e novos ícones',async()=>{
  const {creativeElementLibrary,bannerThumbnail}=await import('../creative-editor.js');
  const {creativeBanners}=await import('../creative-banners.js');
  const html=creativeElementLibrary();
  for(const k of ['text','logo','image','rect','ellipse','triangle','pen','icon-search','icon-car','icon-location'])assert.ok(html.includes('data-creative="'+k+'"'),k);
  for(const k of ['shapes','banners','icons'])assert.ok(html.includes('data-element-tab="'+k+'"'));
  for(const k of Object.keys(creativeBanners)){assert.ok(html.includes('data-creative="banner-'+k+'"'));assert.match(bannerThumbnail(k),/<svg/);}
  const editor=readFileSync(new URL('../creative-editor.js',import.meta.url),'utf8');
  assert.match(editor,/data-creative="banner-text"/);
  assert.match(editor,/glyphFill\|interiorFill/);
});
