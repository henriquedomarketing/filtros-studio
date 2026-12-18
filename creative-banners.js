// Original, resolution-independent contact and website strips. The icon stays
// proportional to the height, even when the strip is stretched horizontally.
export const creativeBanners=Object.freeze({
  solid:{label:'Faixa sólida',icon:'location',side:'left',glyph:'#ffffff',insideAlpha:0},
  outline:{label:'Busca contornada',icon:'search',side:'right',glyph:'#001893',insideAlpha:0},
  segmented:{label:'Busca com destaque',icon:'search',side:'right',glyph:'#ffffff',insideAlpha:0},
  capsule:{label:'Cápsula',icon:'website',side:'right',glyph:'#ffffff',insideAlpha:0},
  tech:{label:'Faixa esportiva',icon:'location',side:'left',glyph:'#ffffff',inside:'#101d39',insideAlpha:1},
  tag:{label:'Etiqueta de contato',icon:'phone',side:'left',glyph:'#ffffff',insideAlpha:0}
});
export const isCreativeBanner=key=>Object.hasOwn(creativeBanners,key);
export const bannerHasInterior=style=>['outline','segmented','capsule','tech','tag'].includes(style);
function rounded(x,y,w,h,r){
  const [tl,tr,br,bl]=(Array.isArray(r)?r:[r,r,r,r]).map(v=>Math.max(0,Math.min(v,w/2,h/2)));
  return `M${x+tl} ${y}H${x+w-tr}Q${x+w} ${y} ${x+w} ${y+tr}V${y+h-br}Q${x+w} ${y+h} ${x+w-br} ${y+h}H${x+bl}Q${x} ${y+h} ${x} ${y+h-bl}V${y+tl}Q${x} ${y} ${x+tl} ${y}Z`;
}
// The two paths are disjoint: the interior is cut out of the outer shape.
// The glyph is cut out of the part it sits in, then independently painted.
// No opaque white pixels are required for transparency.
export function bannerGeometry(style,w,h,side=creativeBanners[style]?.side,radius=null){
  if(!isCreativeBanner(style)||!(w>0&&h>0))throw Error('Faixa inválida.');
  const s=Math.min(h,w/3),border=s*.055,cap=s*.92,left=side!=='right';
  const bx=left?cap:border, bw=w-cap-border;
  const full=style==='solid',outline=style==='outline',tech=style==='tech';
  const r=radius===null?(style==='solid'?s*.12:style==='tag'?s*.19:Math.min(s/2,h/2)):Math.max(0,Math.min(Number(radius)||0,h/2,w/2));
  let outer=rounded(0,0,w,h,r),inside='';
  if(outline)inside=rounded(border,border,w-2*border,h-2*border,Math.max(0,r-border));
  else if(tech){
    const m=w*.28,n=w*.65,t=s*.09,rr=Math.min(s*.45,r);
    outer=`M${rr} ${t}H${m}L${m+t} 0H${n}L${n+t} ${t}H${w-rr}Q${w} ${t} ${w} ${t+rr}V${h-t-rr}Q${w} ${h-t} ${w-rr} ${h-t}H${n+t}L${n} ${h}H${m+t}L${m} ${h-t}H${rr}Q0 ${h-t} 0 ${h-t-rr}V${t+rr}Q0 ${t} ${rr} ${t}Z`;
    const end=Math.max(0,rr-border),innerEnd=s*.08;
    inside=rounded(bx,t+border,bw,h-2*(t+border),left?[innerEnd,end,end,innerEnd]:[end,innerEnd,innerEnd,end]);
  }else if(!full){
    const end=Math.max(0,r-border),innerEnd=style==='capsule'?end:Math.min(s*.08,end);
    inside=rounded(bx,border,bw,h-2*border,left?[innerEnd,end,end,innerEnd]:[end,innerEnd,innerEnd,end]);
  }
  const glyphSize=s*.5,center=left?(outline?s*.65:cap/2):(w-(outline?s*.65:cap/2));
  return {outer,inside,glyphInInterior:outline,glyph:{x:center-glyphSize/2,y:(h-glyphSize)/2,size:glyphSize}};
}
