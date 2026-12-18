// Original two-segment Bézier contours with shared boundary coordinates.
// Every region lies between adjacent contours. They are disjoint: turning a
// region's opacity to zero opens a transparent area instead of revealing a
// duplicate / hidden fill from another part of the element.
const bottom=[1,1,1,1,1,1,1];
const presets={
  soft:{label:'Onda suave',colors:{main:'#12345b'},edges:[
    [.48,.04,.04,.32,.60,.67,.42],bottom],parts:['main']},
  double:{label:'Onda dupla',colors:{main:'#152b48',accent:'#1676cc'},edges:[
    [.36,.03,.02,.27,.55,.61,.40],
    [.43,.13,.14,.40,.68,.81,.64],bottom],parts:['accent','main']},
  triple:{label:'Onda tripla',colors:{main:'#122744',accent:'#1589db',detail:'#b9dcf5'},edges:[
    [.21,.04,.08,.29,.50,.56,.40],
    [.28,.10,.14,.35,.56,.62,.46],
    [.34,.17,.20,.45,.71,.77,.62],bottom],parts:['detail','accent','main']},
  rise:{label:'Onda ascendente',colors:{main:'#152b48',accent:'#0879d9'},edges:[
    [.27,.70,.79,.47,.15,.01,.05],
    [.36,.78,.90,.59,.30,.15,.19],bottom],parts:['accent','main']},
  sweep:{label:'Curva elegante',colors:{main:'#17243b',accent:'#188bcf',detail:'#d8eafa'},edges:[
    [.10,.52,.66,.50,.34,.07,.02],
    [.42,.68,.72,.55,.38,.11,.06],
    [.47,.72,.76,.59,.42,.15,.10],bottom],parts:['accent','detail','main']},
  crest:{label:'Onda esportiva',colors:{main:'#152b48',accent:'#0869b9',detail:'#e0f3ff'},edges:[
    [.50,.65,.36,.17,-.02,.07,.30],
    [.56,.72,.48,.24,.05,.14,.48],
    [.61,.77,.53,.30,.11,.20,.54],bottom],parts:['accent','detail','main']},
  ribbon:{label:'Fita ondulada',floating:true,colors:{main:'#106aaf',accent:'#65a5dc',detail:'#cce8fa'},edges:[
    [.08,.34,.45,.28,.11,.03,.10],
    [.19,.47,.54,.37,.17,.10,.15],
    [.66,.86,.67,.50,.28,.22,.33],
    [.74,.94,.75,.58,.36,.30,.40]],parts:['accent','main','detail']},
  silk:{label:'Fita fluida dupla',floating:true,colors:{main:'#102f6b',accent:'#419de4'},edges:[
    [.25,.03,.22,.39,.56,.36,.08],
    [.40,.16,.31,.55,.71,.49,.19],
    [.52,.35,.51,.72,.88,.64,.33]],parts:['accent','main']}
};
// Constrain all controls to the element bounds and keep the catalogue
// immutable. Only the user-edited fills, style key and mirror flags are saved.
export const creativeWaves=Object.freeze(Object.fromEntries(Object.entries(presets).map(([key,p])=>[
  key,Object.freeze({...p,colors:Object.freeze(p.colors),parts:Object.freeze(p.parts),edges:Object.freeze(p.edges.map(e=>Object.freeze(e.map(y=>Math.max(0,Math.min(1,y))))))})
])));
export const isCreativeWave=key=>Object.hasOwn(creativeWaves,key);
export const waveParts=style=>isCreativeWave(style)?creativeWaves[style].parts:[];
export const wavePartLabels=Object.freeze({main:'Cor da base',accent:'Faixa de destaque',detail:'Faixa de detalhe'});
const xs=[0,.17,.33,.5,.67,.83,1];
export function waveGeometry(style,w,h,{flipX=false,flipY=false}={}){
  if(!isCreativeWave(style)||!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0)throw Error('Onda inválida.');
  const p=creativeWaves[style],point=(i,y)=>[(flipX?1-xs[i]:xs[i])*w,(flipY?1-y:y)*h].join(' ');
  const forward=edge=>'M'+point(0,edge[0])+'C'+[1,2,3].map(i=>point(i,edge[i])).join(' ')+'C'+[4,5,6].map(i=>point(i,edge[i])).join(' ');
  const reverse=edge=>'L'+point(6,edge[6])+'C'+[5,4,3].map(i=>point(i,edge[i])).join(' ')+'C'+[2,1,0].map(i=>point(i,edge[i])).join(' ');
  return p.parts.map((part,i)=>({part,path:forward(p.edges[i])+reverse(p.edges[i+1])+'Z'}));
}
