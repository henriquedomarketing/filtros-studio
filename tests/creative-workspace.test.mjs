import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {creativeStageSize} from '../creative-editor.js';
import {creativeThumbnailBounds,paintCreativeThumbnail,paintCreative} from '../creative-render.js';
import {makeLayer,blankDesign} from '../creative-core.js';

test('Ajustar ocupa o espaço disponível sem distorcer Feed ou Stories',()=>{
  assert.deepEqual(creativeStageSize(900,650,1350),{width:520,height:650});
  assert.deepEqual(creativeStageSize(900,650,1920),{width:365.625,height:650});
  assert.deepEqual(creativeStageSize(240,650,1350),{width:240,height:300});
  assert.deepEqual(creativeStageSize(900,650,1350,250),{width:1300,height:1625});
  assert.deepEqual(creativeStageSize(900,650,1350,5),{width:182,height:227.5});
});
test('Miniatura de camada rotacionada conserva proporção',()=>{
  const b=creativeThumbnailBounds({w:320,h:100,rotation:90});
  assert.ok(Math.abs(b.width-100)<1e-9);
  assert.ok(Math.abs(b.height-320)<1e-9);
  assert.deepEqual(creativeThumbnailBounds({w:320,h:100,rotation:0}),{width:320,height:100});
});
function mockCanvas(){
  const events=[];
  const ctx={measureText:text=>({width:text.length*40,actualBoundingBoxAscent:64}),
    fill(){events.push(['fill',this.fillStyle])},
    fillRect(){events.push(['background',this.fillStyle])},
    fillText(text){events.push(['text',text,this.fillStyle])},
    drawImage(image){events.push(['image',image])}};
  for(const method of ['save','restore','translate','scale','rotate','beginPath','moveTo','lineTo','closePath','clearRect','arcTo','ellipse','strokeRect','setLineDash','clip','strokeText'])ctx[method]=()=>{};
  return {canvas:{width:0,height:0,getContext:()=>ctx},events};
}
test('Miniaturas reais: formas, textos e logo; não mudam dados originais',()=>{
  const rect=makeLayer('rect');rect.fill.stops[0].color='#ff0000';rect.hidden=true;
  const original=JSON.stringify(rect),a=mockCanvas();
  paintCreativeThumbnail(a.canvas,rect);
  assert.equal(a.canvas.width,96);assert.equal(a.canvas.height,96);
  assert.ok(a.events.some(e=>e[0]==='fill'&&e[1].includes('255,0,0')));
  assert.equal(JSON.stringify(rect),original);
  const title=makeLayer('text');title.text='OFERTA DO DIA';title.fill.stops[0].color='#ffffff';const b=mockCanvas();
  paintCreativeThumbnail(b.canvas,title);assert.ok(b.events.some(e=>e[0]==='text'&&e[1]==='OFERTA'));assert.ok(b.events.some(e=>e[0]==='background'&&e[1]==='#29364b'));
  const logo=makeLayer('logo'),image={naturalWidth:800,naturalHeight:400};const c=mockCanvas();
  paintCreativeThumbnail(c.canvas,logo,{logo:image});assert.ok(c.events.some(e=>e[0]==='image'&&e[1]===image));
  const d=blankDesign(1350);d.layers=[rect,title,logo];const full=mockCanvas();
  paintCreative(full.canvas,d,{logo:image});assert.equal(full.canvas.width,1080);assert.equal(full.canvas.height,1350);
  assert.equal(full.events.some(e=>e[0]==='fill'),false); // hidden only in artwork
});
test('Layout amplo é restrito ao editor e preserva as camadas arrastáveis',()=>{
  const css=fs.readFileSync(new URL('../creative-studio.css',import.meta.url),'utf8');
  const js=fs.readFileSync(new URL('../creative-editor.js',import.meta.url),'utf8');
  assert.match(css, /\.content:has\(>\.creative-editor-shell\)/);
  assert.match(css, /\.creative-editor-shell\.creative-focus\)>.sidebar/);
  assert.match(css, /width:var\(--creative-stage-width/);
  assert.match(js, /data-layer-preview/);
  assert.match(js, /ghostThumb\.getContext\('2d'\)\.drawImage/);
  assert.match(js, /new ResizeObserver/);
  assert.match(js, /data-creative="zoom-fit"/);
});
