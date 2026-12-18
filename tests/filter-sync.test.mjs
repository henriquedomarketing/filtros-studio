import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {filterChanges,catalogChanged} from '../filter-sync.js';
import {blankDesign,makeLayer} from '../creative-core.js';
import {creativeUpdateRows,creativeUpdateSelection,creativeUpdateMarkup} from '../creative-library.js';
import {updateLinkedCreativeCopy} from '../creative-storage.js';

test('A substituição do PNG e edições só de texto invalidam os caches corretos',()=>{
  const a={id:'a',storage_path:'a/old.png',smart_template:{text:'old'}},b={id:'b',storage_path:'b/image.png',smart_template:{text:'old'}},c={id:'c',storage_path:'c/image.png'},d={id:'d',storage_path:'d/image.png'};
  const next=[{...a,storage_path:'a/new.png'},{...b,smart_template:{text:'new'}},d,{id:'e',storage_path:'e/image.png'}];
  assert.deepEqual(filterChanges([a,b,c,d],next),{image:['a','c'],preview:['a','b','c']});
  assert.equal(catalogChanged([], [a,b,c,d],[],next),true);
  assert.equal(catalogChanged([], [a],[],[{...a,creative_design:{adminOnly:true}}]),false);
  assert.equal(catalogChanged([{id:1,name:'A'}],[],[{id:1,name:'B'}],[]),true);
});

test('Atualização é explícita, somente para cópias existentes e inicialmente desmarcadas',()=>{
  const master={id:'M',name:'Modelo',design:blankDesign()},l=makeLayer('rect');l.fill.stops[0].role='primary';master.design.layers=[l];
  const companies=[{id:'a',name:'A',creative_profile:{primary:'#ff0000'}},{id:'b',name:'B'},{id:'c',name:'C',creative_profile:{primary:'#001122'}}];
  const copies=[{id:'fa',company_id:'a',creative_master_id:'M',active:false},{id:'fb',company_id:'b',creative_master_id:'M',active:true},{id:'fc',company_id:'c',creative_master_id:'OTHER',active:true}];
  const rows=creativeUpdateRows(master,companies,copies);
  assert.deepEqual(rows.map(r=>r.id),['a','b']);assert.equal(rows[0].status,'Oculto');assert.equal(rows[1].disabled,true);
  assert.deepEqual(creativeUpdateSelection(rows,[]),[]);
  assert.deepEqual(creativeUpdateSelection(rows,['a','b','c']).map(r=>r.id),['a']);
  const html=creativeUpdateMarkup(master,rows);assert.match(html,/confirmReplace/);assert.match(html,/substituídos/);assert.doesNotMatch(html,/ checked/);
});
function fakeDatabase(failUpdate=false){
  const tables={filters:[
    {id:'fa',company_id:'a',creative_master_id:'M',name:'Personalizado',storage_path:'a/old.png',sort_order:8,category_id:'ca',active:false,creative_design:{old:true},smart_template:{old:true}},
    {id:'fb',company_id:'b',creative_master_id:'M',name:'B',storage_path:'b/old.png',active:true},
    {id:'fx',company_id:'a',creative_master_id:'OTHER',storage_path:'a/other.png',active:true}
  ],companies:[{id:'a',name:'A',creative_profile:{primary:'#ff0000'}},{id:'b',name:'B',creative_profile:{primary:'#0000ff'}}]};
  const uploaded=[],removed=[],writes=[];
  const api={from(table){
    let op='read',payload,where=[];
    const q={select(){return q},eq(k,v){where.push([k,v]);return q},maybeSingle(){return q},single(){return q},update(p){op='update';payload=p;return q},then(resolve,reject){
      let matches=tables[table].filter(r=>where.every(([k,v])=>r[k]===v));
      if(op==='update'){if(failUpdate)return Promise.resolve({data:null,error:new Error('Falha de escrita')}).then(resolve,reject);writes.push({where,payload});matches.forEach(r=>Object.assign(r,payload))}
      return Promise.resolve({data:matches[0]||null,error:null}).then(resolve,reject)
    }};return q;
  },storage:{from(){return {upload(path){uploaded.push(path);return Promise.resolve({error:null})},remove(paths){removed.push(...paths);return Promise.resolve({error:null})}}}}};
  return {api,tables,uploaded,removed,writes};
}
test('Replicar modelo regenerado com a paleta do cliente mantém nome, categoria, ordem e disponibilidade',async()=>{
  const db=fakeDatabase(),master={id:'M',design:blankDesign()},l=makeLayer('rect');l.fill.stops[0].role='primary';master.design.layers=[l];
  const old=structuredClone(db.tables.filters),renderArtifacts=async(d)=>{assert.equal(d.layers[0].fill.stops[0].color,'#ff0000');return {blob:new Blob(['png']),template:{new:true}}};
  await updateLinkedCreativeCopy(db.api,master,old[0],{renderArtifacts});
  const f=db.tables.filters[0];assert.equal(f.name,old[0].name);assert.equal(f.category_id,'ca');assert.equal(f.active,false);assert.equal(f.sort_order,8);
  assert.ok(f.storage_path.startsWith('a/'));assert.notEqual(f.storage_path,old[0].storage_path);
  assert.deepEqual(db.tables.filters.slice(1),old.slice(1));assert.deepEqual(db.removed,['a/old.png']);assert.equal(db.uploaded.length,1);
  assert.ok(db.writes[0].where.some(([k,v])=>k==='creative_master_id'&&v==='M'));
  await assert.rejects(updateLinkedCreativeCopy(db.api,master,old[0],{renderArtifacts}),/outra sessão/);
});
test('Falha ao substituir não remove o PNG atual nem altera o cliente',async()=>{
  const db=fakeDatabase(true),master={id:'M',design:blankDesign()};master.design.layers=[makeLayer('rect')];const old=structuredClone(db.tables.filters);
  await assert.rejects(updateLinkedCreativeCopy(db.api,master,old[0],{renderArtifacts:async()=>({blob:new Blob(['png']),template:null})}),/Falha/);
  assert.deepEqual(db.tables.filters,old);assert.deepEqual(db.removed,db.uploaded);assert.ok(!db.removed.includes('a/old.png'));
});
test('O cliente consulta dados frescos ao abrir uma categoria e ao voltar ao app sem reiniciar a câmera ativa',()=>{
 const src=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.match(src,/document.addEventListener\('visibilitychange',refreshClientHome\)/);
 assert.match(src,/setInterval\(refreshClientHome,30000\)/);
 assert.match(src,/app.page==='categories'&&app.profile\?\.role==='client'/);
 assert.match(src,/act==='open-category'\)\{if\(app.profile\?\.role==='client'\)await refreshClientCatalog\(\)/);
 assert.match(src,/filterImagePaths.get\(fid\)===path/);
 assert.match(src,/filterImageLoads.get\(fid\)!==entry/);
});
