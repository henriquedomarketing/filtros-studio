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
export function makeLayer(type, h=1920){
  return {id:crypto.randomUUID(),type,x:80,y:Math.round(h*.12),w:type==='text'?920:340,h:type==='text'?110:220,rotation:0,opacity:1,name:{rect:'Retângulo',ellipse:'Círculo',triangle:'Triângulo',path:'Forma vetorial',text:'Texto',logo:'Logo da empresa',image:'Imagem'}[type],fill:{kind:'solid',angle:0,stops:[{color:'#001893',role:'fixed',offset:0,alpha:1},{color:'#ffffff',role:'fixed',offset:1,alpha:1}]},radius:0,text:'Seu texto',binding:'fixed',size:80,font:'Arial',weight:'700',align:'left',points:[],hidden:false,locked:false};
}
export const blankDesign=(height=1920)=>({version:1,height,layers:[]});
export function resolveDesign(design, company){
  const d=copy(design),p=company?.creative_profile||{};
  for(const l of d.layers){
    for(const s of l.fill?.stops||[]){if(paletteRoles.slice(1).includes(s.role)&&p[s.role])s.color=hex(p[s.role],s.color);s.role='fixed'}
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
    if(!['rect','ellipse','triangle','path','text','logo','image'].includes(l.type)||!Number.isFinite(l.x)||!Number.isFinite(l.y)||!(l.w>0)||!(l.h>0))throw Error('Elemento inválido.');
    if(l.type==='image'&&!isEmbeddedImage(l.src))throw Error('Imagem incorporada inválida.');
    if(l.type==='path'&&l.points.length<3)throw Error('Complete a forma vetorial com pelo menos três pontos.');
  }
  return d;
}
