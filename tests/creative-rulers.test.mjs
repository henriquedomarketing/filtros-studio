import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {creativeRulerTicks,creativeGuidePosition} from '../creative-editor.js';

test('Réguas usam pixels do documento e mantêm a escala em qualquer zoom',()=>{
  for(const [length,screen] of [[1080,540],[1080,580],[1350,675],[1920,650],[1080,180],[1080,1400]]){
    const ticks=creativeRulerTicks(length,screen);
    assert.equal(ticks[0].value,0);assert.equal(ticks.at(-1).value,length);
    assert.equal(ticks.at(-1).label,true);
    assert.ok(ticks.every((t,i)=>i===0||t.value>ticks[i-1].value));
    const labels=ticks.filter(t=>t.label);
    assert.ok(labels.every((t,i)=>i===0||(t.value-labels[i-1].value)*screen/length>=(i===labels.length-1?60:58)));
  }
});
test('Guias convertem coordenadas do mouse em pixels reais, inclusive depois do zoom',()=>{
  assert.equal(creativeGuidePosition(350,80,540,1080),540);
  assert.equal(creativeGuidePosition(620,80,1080,1080),540);
  assert.equal(creativeGuidePosition(400,100,600,1920),960);
  assert.equal(creativeGuidePosition(400,100,600,1350),675);
  assert.equal(creativeGuidePosition(0,100,600,1350),0);
  assert.equal(creativeGuidePosition(1000,100,600,1350),1350);
});
test('Xadrez escuro e guias são exclusivamente visuais; exportação continua separada',()=>{
  const css=fs.readFileSync(new URL('../creative-studio.css',import.meta.url),'utf8');
  const js=fs.readFileSync(new URL('../creative-editor.js',import.meta.url),'utf8');
  assert.match(css,/--creative-checker:repeating-conic-gradient\(#78818e 0 25%,#939ca8 0 50%\)/);
  assert.match(css,/\.creative-guides\{[^}]*pointer-events:none/);
  assert.match(js,/const guides=\{x:\[\],y:\[\]\}/);
  assert.match(js,/function data\(\)\{[^\n]*design:copy\(doc\)/);
  assert.match(js,/if\(act==='export'\)\{const c=document.createElement\('canvas'\)/);
  assert.match(js,/function centerGuides\(\)\{/);
  assert.match(js,/ruler.setPointerCapture\(e.pointerId\)/);
});

test('Réguas minimalistas não têm fundo ou bordas, com números horizontais',()=>{
  const css=fs.readFileSync(new URL('../creative-studio.css',import.meta.url),'utf8');
  assert.match(css,/\.creative-ruler-x\{[^}]*top:-19px;height:17px/);
  assert.match(css,/\.creative-ruler-y\{[^}]*left:-30px;width:27px/);
  assert.match(css,/\.creative-ruler-y \.creative-ruler-tick>span\{[^}]*translateY\(-50%\)/);
  const light=css.slice(css.indexOf('/* Minimal transparent rulers'));
  assert.match(light,/\.creative-ruler,\.creative-ruler-corner\{[^}]*background:transparent[^}]*border:0;box-shadow:none/);
  assert.match(light,/\.creative-guide-marker>span\{[^}]*background:transparent/);
  assert.doesNotMatch(light,/writing-mode:vertical/);
});

test('Rodapé sem botões de guias, mas atalhos e remoção pelo botão direito permanecem',()=>{
  const js=fs.readFileSync(new URL('../creative-editor.js',import.meta.url),'utf8');
  assert.match(js,/<div class="creative-board-foot"><div class="creative-zoom-controls">/);
  assert.doesNotMatch(js,/data-creative="(?:rulers|guide-center|guide-clear)"/);
  assert.match(js,/ruler.addEventListener\('contextmenu'/);
  assert.match(js,/e.shiftKey&&\['r','g','l'\]/);
});
