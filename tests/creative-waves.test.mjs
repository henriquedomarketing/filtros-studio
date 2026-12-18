import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {creativeWaves,waveGeometry,waveParts,isCreativeWave} from '../creative-waves.js';
import {makeLayer,blankDesign,assertDesign,creativeColorStops,resolveDesign} from '../creative-core.js';
import {creativeBrandRequirements} from '../creative-library.js';
import {creativeElementLibrary,waveThumbnail} from '../creative-editor.js';
import {paintCreative} from '../creative-render.js';

test('Oito ondas vetoriais com regiões disjuntas, ordenadas e contidas no elemento',()=>{
  assert.equal(Object.keys(creativeWaves).length,8);
  for(const [key,p] of Object.entries(creativeWaves)){
    assert.equal(p.edges.length,p.parts.length+1);
    assert.equal(p.parts.filter(k=>k==='main').length,1);
    for(let i=0;i<p.edges.length;i++){
      assert.equal(p.edges[i].length,7);
      for(let j=0;j<7;j++){
        assert.ok(p.edges[i][j]>=0&&p.edges[i][j]<=1);
        if(i>0)assert.ok(p.edges[i][j]>=p.edges[i-1][j],key+' contours must not cross');
      }
    }
    for(const [w,h] of [[1080,320],[135,900],[400,40]])for(const flipX of [true,false])for(const flipY of [true,false]){
      const regions=waveGeometry(key,w,h,{flipX,flipY});
      assert.deepEqual(regions.map(r=>r.part),waveParts(key));
      for(const r of regions){assert.match(r.path,/^M.*Z$/);assert.doesNotMatch(r.path,/NaN|undefined|Infinity/);}
      assert.match(regions[0].path,new RegExp('^M'+(flipX?w:0)+' '));
    }
  }
  assert.equal(isCreativeWave('__proto__'),false);
  assert.throws(()=>waveGeometry('bad',20,20),/Onda inválida/);
});
test('Onda começa ocupando todo o rodapé nos dois formatos e conserva o tipo após copiar',()=>{
  for(const height of [1350,1920])for(const key of Object.keys(creativeWaves)){
    const d=blankDesign(height),l=makeLayer('wave',height,key);d.layers=[l];
    assert.equal(l.w,1080);assert.equal(l.x,0);assert.equal(l.y+l.h,height);
    assert.equal(l.waveFlipX,false);assert.equal(l.waveFlipY,false);
    assert.doesNotThrow(()=>assertDesign(d));
    assert.doesNotThrow(()=>assertDesign(JSON.parse(JSON.stringify(d))));
    assert.ok(creativeColorStops(l,true).every(s=>s.role==='fixed'));
  }
});
test('Base, destaque e detalhe usam vínculos independentes, inclusive degradês e transparência',()=>{
  const d=blankDesign(),l=makeLayer('wave',1920,'triple');d.layers=[l];
  l.fill.kind='linear';l.fill.stops[0].role='primary';l.fill.stops[1].role='neutral';
  l.waveFills.accent.role='secondary';l.waveFills.detail.color='#edcba0';l.waveFills.detail.alpha=.4;
  const a=resolveDesign(d,{creative_profile:{primary:'#ff0000',secondary:'#0011ff',neutral:'#eeeeee'}}).layers[0];
  const b=resolveDesign(d,{creative_profile:{primary:'#00ff00',secondary:'#ffee11',neutral:'#222222'}}).layers[0];
  assert.deepEqual(a.fill.stops.map(s=>s.color),['#ff0000','#eeeeee']);
  assert.deepEqual(b.fill.stops.map(s=>s.color),['#00ff00','#222222']);
  assert.equal(a.waveFills.accent.color,'#0011ff');assert.equal(b.waveFills.accent.color,'#ffee11');
  assert.deepEqual(a.waveFills.detail,{color:'#edcba0',role:'fixed',alpha:.4});
  assert.ok(creativeColorStops(a).every(s=>s.role==='fixed'));
  assert.equal(l.fill.stops[0].role,'primary');assert.equal(l.waveFills.accent.role,'secondary');
  assert.doesNotThrow(()=>assertDesign({version:1,height:1920,layers:[a]}));
  assert.equal(creativeBrandRequirements({design:d},{creative_profile:{primary:'#ff0000',neutral:'#ffffff'}}),'Cadastre as cores da empresa');
  assert.equal(creativeBrandRequirements({design:d},{creative_profile:{primary:'#ff0000',secondary:'#123456',neutral:'#ffffff'}}),'');
});
test('Validação rejeita preset, cores, opacidade e flags inválidos',()=>{
  const d=blankDesign();d.layers=[makeLayer('wave',1920,'triple')];
  for(const mutate of [
    l=>l.waveStyle='bad',l=>delete l.waveFills.accent,l=>l.waveFills.detail.alpha=2,
    l=>l.waveFills.accent.color='rgb(0,0,0)',l=>l.waveFills.accent.role='other',l=>l.waveFlipX='false',
    l=>l.fill.stops[0].color='bad',l=>l.w=Infinity
  ]){const bad=structuredClone(d);mutate(bad.layers[0]);assert.throws(()=>assertDesign(bad),/Onda inválida/)}
});
test('Renderização agrupa regiões transparentes e aplica opacidade do elemento uma vez',()=>{
  const originalDoc=globalThis.document,originalPath=globalThis.Path2D;
  const draws=[],fills=[];
  const scratch={width:0,height:0,getContext:()=>inner};
  const inner={setTransform(){},clearRect(){},fill(path){fills.push({path:path.d,color:this.fillStyle,alpha:this.globalAlpha,composite:this.globalCompositeOperation})},createLinearGradient(){return {addColorStop(){}}}};
  const ctx={clearRect(){},save(){},restore(){},translate(){},rotate(){},beginPath(){},drawImage(...a){draws.push({a,alpha:this.globalAlpha})}};
  try{
    globalThis.document={createElement:()=>scratch};
    globalThis.Path2D=class{constructor(d){this.d=d}};
    const d=blankDesign(),l=makeLayer('wave',1920,'triple');d.layers=[l];
    l.waveFills.detail.alpha=0;l.waveFills.accent.color='#ff0000';l.opacity=.5;
    paintCreative({width:1080,height:1920,getContext:()=>ctx},d,{includeText:false,placeholder:false});
    assert.equal(fills.length,2);
    assert.ok(fills.every(f=>f.alpha===1&&f.composite==='lighter'));
    assert.equal(fills[0].color,'rgba(255,0,0,1)');
    assert.equal(draws.length,1);assert.equal(draws[0].alpha,.5);assert.deepEqual(draws[0].a,[scratch,0,0,1080,320]);
  }finally{globalThis.document=originalDoc;globalThis.Path2D=originalPath}
});
test('Biblioteca exibe prévias e os controles de vínculo da onda no editor',()=>{
  const html=creativeElementLibrary();
  assert.match(html,/data-element-tab="waves"/);assert.match(html,/data-element-panel="waves"/);
  for(const k of Object.keys(creativeWaves)){
    assert.ok(html.includes('data-creative="wave-'+k+'"'));
    assert.match(waveThumbnail(k),/<svg/);
    assert.equal((waveThumbnail(k).match(/<path/g)||[]).length,waveParts(k).length);
  }
  const ed=readFileSync(new URL('../creative-editor.js',import.meta.url),'utf8');
  assert.match(ed,/prop\+'\.role','Cor da empresa'/);
  assert.match(ed,/data-prop="waveFlipX"/);assert.match(ed,/data-prop="waveFlipY"/);
});
