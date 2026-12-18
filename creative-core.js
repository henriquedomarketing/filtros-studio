import {creativeWaves,isCreativeWave,waveParts} from './creative-waves.js?v=20261218-waves';
import {creativeBanners,isCreativeBanner,bannerHasInterior} from './creative-banners.js';
// Models are immutable snapshots on onboarding. Only explicit bindings resolve.
export const paletteRoles = ['fixed','primary','secondary','neutral'];
export const textFields = ['name','phone','whatsapp','address','instagram','facebook','tiktok'];
export const labels = {fixed:'Cor fixa',primary:'Principal',secondary:'Secundária',neutral:'Neutra',name:'Nome da empresa',phone:'Telefone',whatsapp:'WhatsApp',address:'Endereço',instagram:'Instagram',facebook:'Facebook',tiktok:'TikTok'};
export const copy = x => JSON.parse(JSON.stringify(x));
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,Number(v)||0));
const hex=(v,f='#001893')=>/^#[0-9a-f]{6}$/i.test(v||'')?v:f;
export function companyCreativeProfile(input){
  const p={};
  for(const f of textFields.filter(x=>!['name','phone'].includes(x)))p[f]=String(input['creative_'+f]||'').trim().slice(0,400);
  for(const f of paletteRoles.slice(1))p[f]=hex(input['creative_'+f],f==='neutral'?'#ffffff':f==='secondary'?'#101d39':'#001893');
  return p;
}
// Closed vector outlines, authored in a 24 × 24 coordinate system.
export const creativeIcons = Object.freeze({
  phone:{label:'Telefone',path:'M5.1 2C3.4 2 2 3.4 2 5.1C2 14.4 9.6 22 18.9 22C20.6 22 22 20.6 22 18.9V16.5C22 15.7 21.5 15 20.8 14.8L16.8 13.5C16 13.2 15.1 13.5 14.6 14.2L13.1 16.1C10 14.6 7.4 12 5.9 8.9L7.8 7.4C8.5 6.9 8.8 6 8.5 5.2L7.2 3.2C7 2.5 6.3 2 5.5 2Z'},
  location:{label:'Localização',path:'M12 1C7.2 1 3.5 4.8 3.5 9.5C3.5 15.5 10.2 21.8 12 23C13.8 21.8 20.5 15.5 20.5 9.5C20.5 4.8 16.8 1 12 1ZM12 6A3.5 3.5 0 1 1 12 13A3.5 3.5 0 1 1 12 6Z'},
  whatsapp:{label:'WhatsApp',path:'M12 1A10.8 10.8 0 0 0 2.5 17L1 23L7.1 21.5A10.8 10.8 0 1 0 12 1ZM12 3.1A8.7 8.7 0 1 1 7.4 19.1L4 20L4.9 16.6A8.7 8.7 0 0 1 12 3.1ZM8.1 6.4C7.1 6.4 6.4 7.3 6.4 8.5C6.4 12.5 11.7 17.6 15.6 17.6C16.8 17.6 17.8 16.7 17.8 15.6L17.6 14.9L14.6 13.6L13.3 15C11.4 14.2 9.9 12.7 9 10.8L10.3 9.6L9 6.6Z'},
  instagram:{label:'Instagram',path:'M7 1.5H17A5.5 5.5 0 0 1 22.5 7V17A5.5 5.5 0 0 1 17 22.5H7A5.5 5.5 0 0 1 1.5 17V7A5.5 5.5 0 0 1 7 1.5ZM7 4H17A3 3 0 0 1 20 7V17A3 3 0 0 1 17 20H7A3 3 0 0 1 4 17V7A3 3 0 0 1 7 4ZM12 6.5A5.5 5.5 0 1 1 12 17.5A5.5 5.5 0 1 1 12 6.5ZM12 9A3 3 0 1 0 12 15A3 3 0 1 0 12 9ZM17.8 5.3A1.3 1.3 0 1 1 17.8 7.9A1.3 1.3 0 1 1 17.8 5.3Z'},
  facebook:{label:'Facebook',path:'M14.4 23H10V13.1H6.5V9.2H10V6.4C10 2.8 12.1 1 15.5 1C16.7 1 17.7 1.1 18.5 1.2V5H16.5C14.9 5 14.4 5.8 14.4 7V9.2H18.3L17.8 13.1H14.4Z'},
  tiktok:{label:'TikTok',path:'M14 1H18C18.4 4.2 20.1 5.8 23 6.1V10.2C21 10.1 19.4 9.5 18 8.5V16C18 20 15 23 11 23C7 23 4 20 4 16C4 12 7 9 11 9C11.4 9 11.7 9 12 9.1V13.3C11.7 13.2 11.4 13.1 11 13.1C9.3 13.1 8 14.3 8 16C8 17.7 9.3 19 11 19C12.7 19 14 17.7 14 16Z'},
  email:{label:'E-mail',path:'M3 4H21C22.1 4 23 4.9 23 6V6.8L12 14.7L1 6.8V6C1 4.9 1.9 4 3 4ZM1 9.8L11.4 17.3Q12 17.7 12.6 17.3L23 9.8V18C23 19.1 22.1 20 21 20H3C1.9 20 1 19.1 1 18Z'},
  website:{label:'Site',path:'M12 1A11 11 0 1 1 12 23A11 11 0 1 1 12 1ZM10.9 3.4C7.8 3.8 5.1 5.9 4 8.6H7.2C7.9 6.5 9.2 4.7 10.9 3.4ZM13.1 3.4C14.8 4.7 16.1 6.5 16.8 8.6H20C18.9 5.9 16.2 3.8 13.1 3.4ZM12 5.1C10.9 6.1 10.1 7.3 9.6 8.6H14.4C13.9 7.3 13.1 6.1 12 5.1ZM3.3 10.8A8.6 8.6 0 0 0 3.3 13.2H6.7A14 14 0 0 1 6.7 10.8ZM9 10.8A10 10 0 0 0 9 13.2H15A10 10 0 0 0 15 10.8ZM17.3 10.8A14 14 0 0 1 17.3 13.2H20.7A8.6 8.6 0 0 0 20.7 10.8ZM4 15.4C5.1 18.1 7.8 20.2 10.9 20.6C9.2 19.3 7.9 17.5 7.2 15.4ZM9.6 15.4C10.1 16.7 10.9 17.9 12 18.9C13.1 17.9 13.9 16.7 14.4 15.4ZM16.8 15.4C16.1 17.5 14.8 19.3 13.1 20.6C16.2 20.2 18.9 18.1 20 15.4Z'},
  search:{label:'Buscar',path:'M10 1A9 9 0 1 0 15.2 17.4L20 22.2A2 2 0 0 0 22.8 19.4L18 14.6A9 9 0 0 0 10 1ZM10 4A6 6 0 1 1 10 16A6 6 0 1 1 10 4Z'},
  link:{label:'Link',path:'M9 6L13 2A6 6 0 0 1 21.5 10.5L17 15L15 13L19.5 8.5A3 3 0 0 0 15.3 4.3L11 8.5ZM7 9L9 11L4.5 15.5A3 3 0 0 0 8.7 19.7L13 15.5L15 17.5L11 21.5A6 6 0 0 1 2.5 13ZM7.7 14.2L14.2 7.7L16.3 9.8L9.8 16.3Z'},
  clock:{label:'Relógio',path:'M12 1A11 11 0 1 1 12 23A11 11 0 1 1 12 1ZM12 4A8 8 0 1 0 12 20A8 8 0 1 0 12 4ZM11 6H13V11L17 14L15.6 16L11 12.5Z'},
  calendar:{label:'Calendário',path:'M3 3H5V1H8V3H16V1H19V3H21Q23 3 23 5V21Q23 23 21 23H3Q1 23 1 21V5Q1 3 3 3ZM4 9V20H20V9ZM6 11H10V15H6ZM14 11H18V15H14Z'},
  chat:{label:'Mensagem',path:'M12 2C18.2 2 23 6 23 11.5S18.2 21 12 21Q10 21 8 20L2 23L3.5 17.2Q1 14.8 1 11.5C1 6 5.8 2 12 2ZM6.8 10A1.5 1.5 0 1 0 6.8 13A1.5 1.5 0 1 0 6.8 10ZM12 10A1.5 1.5 0 1 0 12 13A1.5 1.5 0 1 0 12 10ZM17.2 10A1.5 1.5 0 1 0 17.2 13A1.5 1.5 0 1 0 17.2 10Z'},
  cart:{label:'Carrinho',path:'M1 2H5L6 5H23L20 15H7L4 5H1ZM8 8L9 12H18L19.4 8ZM9 17A3 3 0 1 1 9 23A3 3 0 1 1 9 17ZM18 17A3 3 0 1 1 18 23A3 3 0 1 1 18 17Z'},
  tag:{label:'Preço',path:'M2 2H12L23 13L13 23L2 12ZM7 5A2 2 0 1 0 7 9A2 2 0 1 0 7 5Z'},
  check:{label:'Confirmado',path:'M3 10L9 16L20 4L23 7L9 22L0 13Z'},
  shield:{label:'Garantia',path:'M12 1L22 5V11C22 17 17 21 12 23C7 21 2 17 2 11V5ZM6 11L10 15L18 7L16.5 5.5L10 12L7.5 9.5Z'},
  star:{label:'Estrela',path:'M12 1L15.3 8.1L23 9.1L17.3 14.4L18.7 22L12 18.3L5.3 22L6.7 14.4L1 9.1L8.7 8.1Z'},
  heart:{label:'Coração',path:'M12 22C10 20 1 13.5 1 7.5C1 1.5 8 0 12 5C16 0 23 1.5 23 7.5C23 13.5 14 20 12 22Z'},
  car:{label:'Carro',path:'M5 3H19L22 10L23 12V20H19V17H5V20H1V12L2 10ZM6.5 6L5 10H19L17.5 6ZM5 12A1.5 1.5 0 1 0 5 15A1.5 1.5 0 1 0 5 12ZM19 12A1.5 1.5 0 1 0 19 15A1.5 1.5 0 1 0 19 12Z'},
  camera:{label:'Câmera',path:'M2 5H7L9 2H15L17 5H22Q24 5 24 7V20H0V7Q0 5 2 5ZM12 8A5 5 0 1 0 12 18A5 5 0 1 0 12 8ZM12 10A3 3 0 1 1 12 16A3 3 0 1 1 12 10Z'},
  play:{label:'Vídeo',path:'M2 3H20Q23 3 23 6V18Q23 21 20 21H2Q0 21 0 18V6Q0 3 2 3ZM9 7V17L17 12Z'},
  arrow:{label:'Seta',path:'M1 10H15L9 4L12 1L23 12L12 23L9 20L15 14H1Z'},
  store:{label:'Loja',path:'M3 2H21L24 9L22 11V22H2V11L0 9ZM5 12V19H10V12ZM14 12V19H19V12ZM5 5L4 8H20L19 5Z'},
  directions:{label:'Direções',path:'M12 0L24 12L12 24L0 12ZM6 16H9V11H14V14L19 9L14 4V8H6Z'},
  discount:{label:'Desconto',path:'M12 0L15 3L19 2L21 6L24 9L22 12L24 15L21 18L19 22L15 21L12 24L9 21L5 22L3 18L0 15L2 12L0 9L3 6L5 2L9 3ZM7 5A3 3 0 1 0 7 11A3 3 0 1 0 7 5ZM17 13A3 3 0 1 0 17 19A3 3 0 1 0 17 13ZM6 17L16 5L18 7L8 19Z'}
});
export const creativeIconStyles=['badge','plain'];
export const isCreativeIcon=kind=>Object.prototype.hasOwnProperty.call(creativeIcons,kind);
// Shared dimensions for the logo registration canvas and the dynamic slot.
export const LOGO_FRAME_WIDTH=1080,LOGO_FRAME_HEIGHT=540;
export const LOGO_ASPECT_RATIO=LOGO_FRAME_WIDTH/LOGO_FRAME_HEIGHT;
export const LOGO_SLOT_WIDTH=340,LOGO_SLOT_HEIGHT=LOGO_SLOT_WIDTH/LOGO_ASPECT_RATIO;
export function makeLayer(type, h=1920, icon='phone'){
  if(type==='wave'){
    const style=icon==='phone'?'double':icon;
    if(!isCreativeWave(style))throw Error('Onda desconhecida.');
    const p=creativeWaves[style],l=makeLayer('rect',h),height=p.floating?230:320;
    l.fill.stops[0].color=p.colors.main;
    return {...l,type:'wave',name:p.label,waveStyle:style,waveFlipX:false,waveFlipY:false,x:0,y:h-height,w:1080,h:height,
      waveFills:Object.fromEntries(waveParts(style).filter(k=>k!=='main').map(k=>[k,{color:p.colors[k],role:'fixed',alpha:1}]))};
  }
  if(type==='banner'){
    if(!isCreativeBanner(icon))throw Error('Faixa desconhecida.');
    const b=creativeBanners[icon],l=makeLayer('rect',h);
    const radius=icon==='solid'?14:icon==='tag'?20:55;
    return {...l,type:'banner',name:b.label,bannerStyle:icon,icon:b.icon,iconSide:b.side,w:900,h:110,radius,
      glyphFill:{color:b.glyph,role:'fixed',alpha:1},interiorFill:{color:b.inside||'#ffffff',role:'fixed',alpha:b.insideAlpha}};
  }
  if(type==='icon'){
    if(!isCreativeIcon(icon))throw Error('Ícone desconhecido.');
    const l=makeLayer('rect',h);return {...l,type:'icon',name:creativeIcons[icon].label,icon,iconStyle:'badge',w:120,h:120};
  }
  return {id:crypto.randomUUID(),type,x:80,y:Math.round(h*.12),w:type==='text'?920:type==='logo'?LOGO_SLOT_WIDTH:340,h:type==='text'?110:type==='logo'?LOGO_SLOT_HEIGHT:220,rotation:0,opacity:1,name:{rect:'Retângulo',ellipse:'Círculo',triangle:'Triângulo',path:'Forma vetorial',text:'Texto',logo:'Logo da empresa',image:'Imagem'}[type],fill:{kind:'solid',angle:0,stops:[{color:'#001893',role:'fixed',offset:0,alpha:1},{color:'#ffffff',role:'fixed',offset:1,alpha:1}]},radius:0,text:'Seu texto',binding:'fixed',size:80,font:'Arial',weight:'700',align:'left',points:[],hidden:false,locked:false};
}
export const blankDesign=(height=1920)=>({version:1,height,layers:[]});
// Include the independent colors for contact strips in the same palette rules.
export function creativeColorStops(l,activeOnly=false){
  const stops=l.fill?.stops||[];
  const base=activeOnly&&(l.fill?.kind==='solid'||l.type==='text')?stops.slice(0,1):stops;
  if(l.type==='wave')return [...base,...waveParts(l.waveStyle).filter(k=>k!=='main').map(k=>l.waveFills?.[k])].filter(Boolean);
  return l.type==='banner'?[...base,l.glyphFill,...(bannerHasInterior(l.bannerStyle)?[l.interiorFill]:[])].filter(Boolean):base;
}
export function resolveDesign(design, company){
  const d=copy(design),p=company?.creative_profile||{};
  for(const l of d.layers){
    for(const s of creativeColorStops(l)){if(paletteRoles.slice(1).includes(s.role)&&p[s.role])s.color=hex(p[s.role],s.color);s.role='fixed'}
    if(l.type==='text'&&textFields.includes(l.binding)){
      l.text=String((l.binding==='name'||l.binding==='phone'?company?.[l.binding]:p[l.binding])||'').trim();l.binding='fixed';
      // Keep an empty editable layer to allow the admin to enter content later.
    }
  }
  return d;
}
export function rgba(s){const c=hex(s.color).slice(1);return 'rgba('+[0,2,4].map(i=>parseInt(c.slice(i,i+2),16)).join(',')+','+clamp(s.alpha,0,1)+')'}
export function fitBox(iw,ih,w,h){const r=Math.min(w/iw,h/ih);return {w:iw*r,h:ih*r,x:(w-iw*r)/2,y:(h-ih*r)/2}}
// Radius is stored in document pixels. Clamp against the actual rendered box
// so resizing cannot produce self-intersecting corners.
export const cornerRadiusLimit=(w,h)=>Math.max(0,Math.floor(Math.min(Number(w)||0,Number(h)||0)/2));
export function effectiveCornerRadii(layer,w=layer.w,h=layer.h){
  const max=cornerRadiusLimit(w,h),uniform=clamp(layer.radius,0,max);
  const values=Array.isArray(layer.cornerRadii)&&layer.cornerRadii.length===4?layer.cornerRadii:[uniform,uniform,uniform,uniform];
  return values.map(v=>clamp(v,0,max));
}
const lerpPoint=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function splitCubic(c,t){
  const a=lerpPoint(c[0],c[1],t),b=lerpPoint(c[1],c[2],t),d=lerpPoint(c[2],c[3],t);
  const e=lerpPoint(a,b,t),f=lerpPoint(b,d,t),m=lerpPoint(e,f,t);
  return [[c[0],a,e,m],[m,f,d,c[3]]];
}
function cubicSlice(c,start,end){
  if(start===0&&end===1)return c;
  if(end<=start){const p=splitCubic(c,start)[0][3];return [p,p,p,p]}
  const left=splitCubic(c,end)[0];return start>0?splitCubic(left,start/end)[1]:left;
}
// Preserve existing Bézier handles; round only angular nodes (zero handles).
// Length-based trimming prevents short adjacent edges from crossing each other.
export function roundedPathSegments(points,w,h,radius=0){
  const nodes=points.map(p=>({x:p.x*w,y:p.y*h,dx:(Number(p.dx)||0)*w,dy:(Number(p.dy)||0)*h}));
  const r=clamp(radius,0,cornerRadiusLimit(w,h));
  const sharp=p=>Math.hypot(p.dx,p.dy)<1e-8;
  return nodes.map((p,i)=>{
    const q=nodes[(i+1)%nodes.length],c=[p,{x:p.x+p.dx,y:p.y+p.dy},{x:q.x-q.dx,y:q.y-q.dy},q];
    if(!r||(!sharp(p)&&!sharp(q)))return {curve:c,corner:q,roundedEnd:false};
    const table=[0];let prev=p;
    for(let k=1;k<=32;k++){const pt=splitCubic(c,k/32)[0][3];table.push(table[k-1]+distance(prev,pt));prev=pt}
    const total=table[32];
    if(total<1e-8)return {curve:c,corner:q,roundedEnd:false};
    const trim=Math.min(r,total*.45);
    function atLength(len){
      if(len<=0)return 0;if(len>=total)return 1;
      let k=1;while(k<32&&table[k]<len)k++;
      const span=table[k]-table[k-1];return (k-1+(span>0?(len-table[k-1])/span:0))/32;
    }
    return {curve:cubicSlice(c,sharp(p)?atLength(trim):0,sharp(q)?atLength(total-trim):1),corner:q,roundedEnd:sharp(q)};
  });
}
// The list shows the frontmost layers first, while the document is painted
// back-to-front. Editable text lives above the PNG base in the client editor.
// Slot positions refer to the top-to-bottom list with the moving row removed.
export function moveCreativeLayerToSlot(layers,id,slot){
  const ordered=[...layers].reverse(),from=ordered.findIndex(l=>l.id===id);
  if(from<0||!Number.isFinite(slot))return layers;
  const [layer]=ordered.splice(from,1),textCount=ordered.filter(l=>l.type==='text').length;
  const min=layer.type==='text'?0:textCount,max=layer.type==='text'?textCount:ordered.length;
  const to=clamp(Math.round(slot),min,max);
  if(to===from)return layers;
  ordered.splice(to,0,layer);
  return ordered.reverse();
}
export function reorderCreativeLayer(layers,id,targetId,placement='before'){
  if(id===targetId||!['before','after'].includes(placement))return layers;
  const ordered=[...layers].reverse().filter(l=>l.id!==id),target=ordered.findIndex(l=>l.id===targetId);
  return target<0?layers:moveCreativeLayerToSlot(layers,id,target+(placement==='after'?1:0));
}
// Use the dragged card's center, excluding its own placeholder. The other
// cards keep their relative order even while the placeholder moves.
export function creativeLayerDropSlot(rows,id,y){
  return rows.reduce((n,row)=>n+(row.id!==id&&y>=row.center?1:0),0);
}
export function editableLayers(design){
  return design.layers.filter(l=>l.type==='text'&&!l.hidden).map(l=>({id:l.id,text:l.text,x:l.x,y:l.y,width:l.w,size:l.size,font:l.font,weight:l.weight,color:l.fill.stops[0].color,align:l.align,lineHeight:1.15,stroke:0,strokeColor:'#000000',shadow:l.shadow===true,...(l.shadowSettings&&typeof l.shadowSettings==='object'?{shadowSettings:copy(l.shadowSettings)}:{}),italic:false,underline:false,strike:false,uppercase:false,canEdit:true,canMove:true,canResize:true}));
}
export const MAX_DESIGN_BYTES=475000;
export const designBytes=d=>new TextEncoder().encode(JSON.stringify(d)).length;
export const isEmbeddedImage=src=>typeof src==='string'&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(src);
// Standardize a legacy slot only when explicitly requested or resized;
// retain the center, and fit the new rectangle inside its old bounds.
export function rectangularLogoSlot(layer,width=Math.min(layer.w,layer.h*LOGO_ASPECT_RATIO)){
  const w=clamp(Number.isFinite(Number(width))?Number(width):LOGO_SLOT_WIDTH,10*LOGO_ASPECT_RATIO,2160),h=w/LOGO_ASPECT_RATIO;
  return {x:layer.x+(layer.w-w)/2,y:layer.y+(layer.h-h)/2,w,h};
}
export function resizeRectangularLogoSlot(start,dx,dy){
  const v=rotateVector(dx,dy,-start.rotation),r=LOGO_ASPECT_RATIO;
  const w=clamp(Math.min(start.w,start.h*r)+(v.x+v.y/r)/(1+1/(r*r)),10*r,2160),h=w/r;
  const shift=rotateVector((w-start.w)/2,(h-start.h)/2,start.rotation);
  return {w,h,x:start.cx+shift.x-w/2,y:start.cy+shift.y-h/2};
}
export function rotateVector(x,y,degrees){
  const a=degrees*Math.PI/180,c=Math.cos(a),s=Math.sin(a);return {x:x*c-y*s,y:x*s+y*c};
}
// Resize only the text box, not the font. The opposite edge is the anchor.
export function resizeCreativeTextWidth(start,dx,side){
  const width=clamp(Math.round(start.w+(side==='left'?-dx:dx)),40,1080);
  return {x:side==='left'?start.x+start.w-width:start.x,w:width};
}
// Center the box in the art, independently of the alignment of its text.
export function centerCreativeTextBox(layer,docHeight,axis,renderedHeight=layer.h){
  return axis==='horizontal'?{x:Math.round((1080-layer.w)/2)}:axis==='vertical'?{y:Math.max(0,Math.round((docHeight-renderedHeight)/2))}:{};
}
export function hitLayer(l,p){
  const h=l.type==='text'?Math.max(l.h,l.size):l.h;
  const v=rotateVector(p.x-l.x-l.w/2,p.y-l.y-h/2,l.type==='text'?0:-l.rotation);
  return Math.abs(v.x)<=l.w/2&&Math.abs(v.y)<=h/2;
}
export function assertDesign(d){
  if(!d||d.version!==1||![1350,1920].includes(d.height)||!Array.isArray(d.layers)||d.layers.length>100)throw Error('Modelo inválido ou limite de 100 elementos.');
  if(d.layers.filter(l=>l.type==='text'&&!l.hidden).length>30)throw Error('Até 30 caixas de texto editáveis.');
  if(!d.layers.some(l=>!l.hidden&&l.type!=='text'))throw Error('Adicione pelo menos uma forma, imagem ou logo para criar a base PNG.');
  if(designBytes(d)>MAX_DESIGN_BYTES)throw Error('Modelo muito grande. Use imagens mais leves ou remova elementos.');
  for(const l of d.layers){
    if(!['rect','ellipse','triangle','path','text','logo','image','icon','banner','wave'].includes(l.type)||!Number.isFinite(l.x)||!Number.isFinite(l.y)||!(l.w>0)||!(l.h>0))throw Error('Elemento inválido.');
    if(l.type==='icon'&&(!isCreativeIcon(l.icon)||!creativeIconStyles.includes(l.iconStyle)))throw Error('Ícone inválido.');
    if(l.type==='banner'&&(!isCreativeBanner(l.bannerStyle)||!isCreativeIcon(l.icon)||!['left','right'].includes(l.iconSide)||![l.glyphFill,l.interiorFill].every(s=>s&&/^#[0-9a-f]{6}$/i.test(s.color)&&paletteRoles.includes(s.role)&&Number.isFinite(s.alpha)&&s.alpha>=0&&s.alpha<=1)))throw Error('Faixa inválida.');
    if(l.type==='wave'){
      const validStop=s=>s&&/^#[0-9a-f]{6}$/i.test(s.color)&&paletteRoles.includes(s.role)&&Number.isFinite(s.alpha)&&s.alpha>=0&&s.alpha<=1;
      const parts=waveParts(l.waveStyle).filter(k=>k!=='main');
      if(!isCreativeWave(l.waveStyle)||!Number.isFinite(l.w)||!Number.isFinite(l.h)||!['solid','linear','radial'].includes(l.fill?.kind)||!Array.isArray(l.fill.stops)||l.fill.stops.length<1||l.fill.stops.length>8||!l.fill.stops.every(s=>validStop(s)&&Number.isFinite(s.offset)&&s.offset>=0&&s.offset<=1)||!Number.isFinite(l.fill.angle)||typeof l.waveFlipX!=='boolean'||typeof l.waveFlipY!=='boolean'||!l.waveFills||Object.keys(l.waveFills).length!==parts.length||!parts.every(k=>validStop(l.waveFills[k])))throw Error('Onda inválida.');
    }
    if(l.type==='image'&&!isEmbeddedImage(l.src))throw Error('Imagem incorporada inválida.');
    if(l.type==='path'&&l.points.length<3)throw Error('Complete a forma vetorial com pelo menos três pontos.');
  }
  return d;
}
