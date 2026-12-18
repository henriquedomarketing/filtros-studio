import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeLayer,LOGO_SLOT_WIDTH,LOGO_SLOT_HEIGHT,rectangularLogoSlot,resizeRectangularLogoSlot,rotateVector,assertDesign,blankDesign} from '../creative-core.js';
import {logoFrameGeometry,drawLogoFrame,logoFrameSource,logoFrameMarkup,mountLogoFrame,LOGO_FRAME_WIDTH,LOGO_FRAME_HEIGHT} from '../logo-frame.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b);
test('O elemento logo nasce retangular com o mesmo tamanho em Feed e Stories',()=>{
 for(const height of [1350,1920]){
  const logo=makeLayer('logo',height); assert.equal(logo.w,LOGO_SLOT_WIDTH);assert.equal(logo.h,LOGO_SLOT_HEIGHT);assert.equal(logo.w/logo.h,2);
  const d=blankDesign(height);d.layers=[logo];assert.doesNotThrow(()=>assertDesign(d));
 }
 const rect=makeLayer('rect');assert.notEqual(rect.w,rect.h);
});
test('Redimensionar pelo campo de tamanho mantém o centro e a caixa retangular; conversão não altera o original',()=>{
 const legacy={x:100,y:300,w:340,h:220};
 assert.deepEqual(rectangularLogoSlot(legacy),{x:100,y:325,w:340,h:170});
 assert.deepEqual(rectangularLogoSlot(legacy,400),{x:70,y:310,w:400,h:200});
 assert.deepEqual(legacy,{x:100,y:300,w:340,h:220});
 assert.equal(rectangularLogoSlot(legacy,10000).w,2160);assert.equal(rectangularLogoSlot(legacy,0).h,10);
});
test('Arrastar a alça de qualquer ângulo mantém a proporção 2:1 e ancora o canto oposto',()=>{
 for(const rotation of [0,35,-90,180]){
  const start={x:100,y:300,w:340,h:170,cx:270,cy:385,rotation};
  const delta=rotateVector(100,50,rotation),end=resizeRectangularLogoSlot(start,delta.x,delta.y);
  close(end.w,440);close(end.h,220);
  const oldCorner=rotateVector(-170,-85,rotation),newCorner=rotateVector(-220,-110,rotation);
  close(start.cx+oldCorner.x,end.x+220+newCorner.x);close(start.cy+oldCorner.y,end.y+110+newCorner.y);
 }
});
test('Encaixar qualquer proporção no mesmo retângulo não deforma nem corta',()=>{
 for(const [w,h] of [[1200,400],[400,1200],[500,500],[2500,180]]){
  const b=logoFrameGeometry(w,h);close(b.w/b.h,w/h);
  close(Math.max(b.w/1080,b.h/540),1);close(b.x+b.w/2,540);close(b.y+b.h/2,270);
  assert.ok(b.x>=-1e-8&&b.y>=-1e-8);
 }
});
test('Preencher recorta nos limites do retângulo e deixa escolher o lado; zoom mantém a proporção',()=>{
 const fill=logoFrameGeometry(1200,400,{mode:'cover',zoom:100,x:100,y:0});
 assert.equal(fill.w,1620);assert.equal(fill.h,540);assert.equal(fill.x,0);assert.equal(fill.y,0);
 const opposite=logoFrameGeometry(1200,400,{mode:'cover',zoom:100,x:-100});
 assert.equal(opposite.x,-540);
 const zoom=logoFrameGeometry(400,1200,{mode:'contain',zoom:250,y:60});close(zoom.w/zoom.h,1/3);
});
test('A prévia e o PNG utilizam o mesmo canvas 1080 × 540 com transparência',()=>{
 const calls=[],ctx={clearRect(...p){calls.push(['clear',...p])},drawImage(...p){calls.push(['draw',...p])}};
 const canvas={width:10,height:10,getContext:()=>ctx},image={naturalWidth:1200,naturalHeight:400};
 const cropped={x:100,y:25,w:1000,h:350};
 const box=drawLogoFrame(canvas,image,{zoom:100,trim:true},cropped);
 assert.equal(canvas.width,LOGO_FRAME_WIDTH);assert.equal(canvas.height,LOGO_FRAME_HEIGHT);
 assert.deepEqual(calls[0],['clear',0,0,1080,540]);assert.deepEqual(calls[1],['draw',image,100,25,1000,350,box.x,box.y,box.w,box.h]);
 close(box.w/box.h,1000/350);
});
test('Recorte de margens ignora somente transparência externa com margem de segurança',()=>{
 const old=globalThis.document;
 try{
  const data=new Uint8ClampedArray(10*10*4);for(let y=3;y<=6;y++)for(let x=2;x<=7;x++)data[(y*10+x)*4+3]=255;
  globalThis.document={createElement:()=>({getContext:()=>({drawImage(){},getImageData:()=>({data})})})};
  assert.deepEqual(logoFrameSource({naturalWidth:10,naturalHeight:10}),{x:1,y:2,w:8,h:6});
  data.fill(0);assert.throws(()=>logoFrameSource({naturalWidth:10,naturalHeight:10}),/totalmente transparente/);
 }finally{globalThis.document=old}
});
test('Cadastro permite ajuste de arquivo novo e logo atual, e usa o resultado retangular no salvamento',()=>{
 const markup=logoFrameMarkup(true);for(const control of ['data-logo-current','data-logo-mode="contain"','data-logo-mode="cover"','data-logo-zoom','data-logo-x','data-logo-y','data-logo-trim','data-logo-cancel'])assert.ok(markup.includes(control));
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 assert.match(app,/logoFrameMarkup\(!!c\?\.logo_path\)/);assert.match(app,/const logo=await logoEditor\.exportFile\(\)/);
 const editor=readFileSync(new URL('../creative-editor.js',import.meta.url),'utf8');
 assert.match(editor,/field\('logoWidth','Largura'/);assert.match(editor,/drag.resize&&l.type==='logo'/);assert.match(editor,/rectangle-logo/);assert.match(markup,/width="1080" height="540"/);
});
