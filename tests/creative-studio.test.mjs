import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {blankDesign,makeLayer,resolveDesign,companyCreativeProfile,editableLayers,fitBox,assertDesign} from '../creative-core.js';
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
