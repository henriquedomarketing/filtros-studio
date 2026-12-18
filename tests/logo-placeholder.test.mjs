import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {paintCreativeLogoPlaceholder,paintCreative} from '../creative-render.js';
import {makeLayer,blankDesign} from '../creative-core.js';

function context(){
  const calls=[];
  const ctx={};for(const k of ['fillRect','strokeRect','fillText','setLineDash','clearRect','save','restore','translate','rotate','beginPath','drawImage'])ctx[k]=(...p)=>calls.push([k,...p]);
  return {ctx,calls};
}
test('Guia preenchida ocupa precisamente o retângulo da logo padronizada',()=>{
  for(const [w,h] of [[340,170],[340,340],[800,160],[180,360],[10,10]]){
    const {ctx,calls}=context(),bw=Math.min(w,h*2),bh=bw/2,x=(w-bw)/2,y=(h-bh)/2;
    paintCreativeLogoPlaceholder(ctx,{w,h});
    assert.deepEqual(calls[0],['fillRect',x,y,bw,bh]);
    assert.deepEqual(calls.at(-1),['fillText','LOGO',w/2,h/2,bw*.85]);
    assert.equal(ctx.textBaseline,'middle');
  }
});
test('A referência real usa exatamente a área do guia retangular',()=>{
  for(const [w,h] of [[340,170],[340,340],[600,240]]){
    const {ctx,calls}=context(),l={...makeLayer('logo',1920),w,h};
    const d=blankDesign(1920);d.layers=[l];const canvas={width:1080,height:1920,getContext:()=>ctx};
    paintCreative(canvas,d,{includeText:false,placeholder:true});
    const guide=calls.find(c=>c[0]==='fillRect').slice(1);
    calls.length=0;const logo={naturalWidth:1080,naturalHeight:540};
    paintCreative(canvas,d,{logo,includeText:false,placeholder:true});
    assert.deepEqual(calls.find(c=>c[0]==='drawImage').slice(2),guide);
    assert.equal(calls.some(c=>c[0]==='fillRect'),false);
  }
});
test('Sem logo verdadeira, PNG final é transparente e não inclui o guia',()=>{
  const {ctx,calls}=context(),d=blankDesign(1350);d.layers=[makeLayer('logo',1350)];
  paintCreative({width:1080,height:1350,getContext:()=>ctx},d,{includeText:false,placeholder:false});
  assert.equal(calls.some(c=>['fillRect','strokeRect','fillText','drawImage'].includes(c[0])),false);
});
test('Logo de referência é local ao editor e não entra no modelo salvo',()=>{
  const editor=readFileSync(new URL('../creative-editor.js',import.meta.url),'utf8');
  assert.match(editor,/id="creativeLogoReference"/);
  assert.match(editor,/logo:isCopy\?logo:referenceLogo/);
  assert.match(editor,/resolveDesign\(activeDesign,referenceCompany\|\|defaultCompany\)/);
  const save=editor.match(/function data\(\)\{[^\n]+/)[0];
  assert.match(save,/design:copy\(doc\)/);assert.doesNotMatch(save,/reference/);
  assert.match(editor,/logo:isCopy\?logo:preview\?referenceLogo:null,placeholder:false/);
  const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
  assert.match(app,/referenceCompanies:d.filter\?\[\]:app.companies.filter\(c=>c.logo_path\)/);
});

test('Logo quadrada cadastrada antes da mudança é desenhada sem distorção',()=>{
  const {ctx,calls}=context(),d=blankDesign(1920);
  d.layers=[{...makeLayer('logo',1920),w:340,h:170}];
  const logo={naturalWidth:1080,naturalHeight:1080};
  paintCreative({width:1080,height:1920,getContext:()=>ctx},d,{logo,includeText:false});
  assert.deepEqual(calls.find(c=>c[0]==='drawImage').slice(2),[85,0,170,170]);
});
