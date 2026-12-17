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
export function editableLayers(design){
  return design.layers.filter(l=>l.type==='text'&&!l.hidden).map(l=>({id:l.id,text:l.text,x:l.x,y:l.y,width:l.w,size:l.size,font:l.font,weight:l.weight,color:l.fill.stops[0].color,align:l.align,lineHeight:1.15,stroke:0,strokeColor:'#000000',shadow:false,italic:false,underline:false,strike:false,uppercase:false,canEdit:true,canMove:true,canResize:true}));
}
export const MAX_DESIGN_BYTES=475000;
export const designBytes=d=>new TextEncoder().encode(JSON.stringify(d)).length;
export const isEmbeddedImage=src=>typeof src==='string'&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(src);
export function rotateVector(x,y,degrees){
  const a=degrees*Math.PI/180,c=Math.cos(a),s=Math.sin(a);return {x:x*c-y*s,y:x*s+y*c};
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
