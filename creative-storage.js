import {creativeBrandRequirements} from './creative-library.js?v=20261218-waves';
import {resolveDesign} from './creative-core.js?v=20261218-waves';
import {creativeArtifacts,readCreativeImage} from './creative-render.js?v=20261223-workspace-v2';

const check=r=>{if(r.error)throw r.error;return r.data};
export async function listCreativeMasters(api,published=false){
  let q=api.from('creative_masters').select('*').order('created_at');
  if(published)q=q.eq('published',true);
  return check(await q)||[];
}
export async function saveCreativeMaster(api,record,data){
  const payload={name:data.name,category:data.category,published:data.published,design:data.design};
  return check(await (record?api.from('creative_masters').update(payload).eq('id',record.id):api.from('creative_masters').insert(payload)).select('*').single());
}
export async function deleteCreativeMaster(api,id){check(await api.from('creative_masters').delete().eq('id',id))}
export async function pendingCreativeJob(api,companyId){
  return check(await api.from('creative_onboarding').select('*').eq('company_id',companyId).eq('completed',false).maybeSingle());
}
// Single-copy creation serves manual distribution and onboarding alike.
// Never replace a company's existing personalized design or PNG.
async function findCreativeCopy(api,companyId,masterId){
  return check(await api.from('filters').select('id,active').eq('company_id',companyId).eq('creative_master_id',masterId).maybeSingle());
}
async function setExistingVisibility(api,companyId,masterId,existing,visible){
  if(existing.active===visible)return 'unchanged';
  check(await api.from('filters').update({active:visible}).eq('id',existing.id).eq('company_id',companyId).eq('creative_master_id',masterId).select('id').single());
  return visible?'activated':'hidden';
}
async function createCreativeCopy(api,company,m,{logo=null,sortOrder=null,validatePNG,renderArtifacts=creativeArtifacts,activateExisting=false}={}){
  const existing=await findCreativeCopy(api,company.id,m.id);
  if(existing)return activateExisting?setExistingVisibility(api,company.id,m.id,existing,true):'unchanged';
  const design=resolveDesign(m.design,company),{blob,template}=await renderArtifacts(design,logo);
  if(validatePNG)await validatePNG(new File([blob],'filtro.png',{type:'image/png'}));
  let cat=check(await api.from('categories').select('id').eq('company_id',company.id).eq('name',m.category).maybeSingle());
  if(!cat){
    const res=await api.from('categories').insert({company_id:company.id,name:m.category}).select('id').single();
    if(res.error?.code==='23505')cat=check(await api.from('categories').select('id').eq('company_id',company.id).eq('name',m.category).single());else cat=check(res);
  }
  if(sortOrder===null){
    const last=check(await api.from('filters').select('sort_order').eq('company_id',company.id).eq('category_id',cat.id).order('sort_order',{ascending:false}).limit(1));
    sortOrder=(last?.[0]?.sort_order??-1)+1;
  }
  const path=company.id+'/'+crypto.randomUUID()+'.png';
  check(await api.storage.from('company-filters').upload(path,blob,{contentType:'image/png',upsert:false}));
  const res=await api.from('filters').insert({company_id:company.id,category_id:cat.id,name:m.name,storage_path:path,sort_order:sortOrder,active:true,smart_template:template,creative_master_id:m.id,creative_design:design});
  if(res.error){
    await api.storage.from('company-filters').remove([path]);
    if(res.error.code!=='23505')throw res.error;
    const winner=await findCreativeCopy(api,company.id,m.id);if(!winner)throw res.error;
    return activateExisting?setExistingVisibility(api,company.id,m.id,winner,true):'unchanged';
  }
  return 'created';
}
export async function getCreativeAvailability(api,masterId){
  const [m,c,f,j]=await Promise.all([
    api.from('creative_masters').select('*').eq('id',masterId).single(),
    api.from('companies').select('id,name,phone,logo_path,creative_profile,active,access_paused').order('name'),
    api.from('filters').select('id,company_id,active').eq('creative_master_id',masterId),
    api.from('creative_onboarding').select('company_id').eq('completed',false)
  ]);
  return {master:check(m),companies:check(c)||[],copies:check(f)||[],pending:check(j)||[]};
}
export async function setCreativeFutureAvailability(api,masterId,published){
  check(await api.from('creative_masters').update({published:!!published}).eq('id',masterId).select('id').single());
}
export async function setCreativeCopyVisibility(api,master,companyId,visible,{validatePNG,renderArtifacts,readLogo=readCreativeImage}={}){
  const existing=await findCreativeCopy(api,companyId,master.id);
  if(existing)return setExistingVisibility(api,companyId,master.id,existing,!!visible);
  const pending=check(await api.from('creative_onboarding').select('company_id').eq('company_id',companyId).eq('completed',false).maybeSingle());
  if(pending)throw Error('Conclua a geração pendente em Clientes antes de alterar a disponibilidade.');
  if(!visible)return 'unchanged';
  const company=check(await api.from('companies').select('*').eq('id',companyId).single());
  const blocker=creativeBrandRequirements(master,company);if(blocker)throw Error(blocker+' em Clientes → Editar.');
  const needsLogo=master.design.layers.some(l=>l.type==='logo'&&!l.hidden);
  const logo=needsLogo?await readLogo(check(await api.storage.from('company-filters').download(company.logo_path))):null;
  return createCreativeCopy(api,company,master,{logo,validatePNG,renderArtifacts,activateExisting:true});
}
export async function runCreativeJob(api,companyId,{validatePNG,notify=()=>{}}={}){
  const job=await pendingCreativeJob(api,companyId);if(!job)return 0;
  const company=check(await api.from('companies').select('*').eq('id',companyId).single());
  if(!company.logo_path||!company.creative_profile)throw Error('Salve a logo e a identidade visual antes de gerar os modelos.');
  const logo=await readCreativeImage(check(await api.storage.from('company-filters').download(company.logo_path)));
  let generated=0;
  for(const [i,m] of job.masters.entries()){
    notify('Gerando modelos '+(i+1)+' de '+job.masters.length+'…');
    const result=await createCreativeCopy(api,company,m,{logo,sortOrder:i,validatePNG});
    if(result==='created')generated++;
  }
  check(await api.from('creative_onboarding').update({completed:true}).eq('company_id',companyId).eq('completed',false));
  return generated;
}
export async function updateCreativeCopy(api,record,data,logo,{validatePNG,renderArtifacts=creativeArtifacts,preserveName=false,expectedMasterId=null,requireVisible=false}={}){
  const previousPath=record.storage_path;
  const {blob,template}=await renderArtifacts(data.design,logo);
  if(validatePNG)await validatePNG(new File([blob],'filtro.png',{type:'image/png'}));
  const path=record.company_id+'/'+crypto.randomUUID()+'.png';
  check(await api.storage.from('company-filters').upload(path,blob,{contentType:'image/png',upsert:false}));
  let q=api.from('filters').update({...(preserveName?{}:{name:data.name}),storage_path:path,smart_template:template,creative_design:data.design}).eq('id',record.id).eq('company_id',record.company_id).eq('storage_path',previousPath);
  if(expectedMasterId)q=q.eq('creative_master_id',expectedMasterId);
  if(requireVisible)q=q.eq('active',true);
  const r=await q.select('id').single();
  if(r.error||!r.data){await api.storage.from('company-filters').remove([path]);throw r.error||Error('Filtro alterado por outra sessão.')}
  try{await api.storage.from('company-filters').remove([previousPath])}catch(error){console.warn('PNG anterior precisa de limpeza.',error)}
}
// Explicitly requested replacement of one existing linked copy only.
// Keep its ID, name, category, order, visibility and customer association.
export async function listCreativeUpdateTargets(api,masterId){
  const [m,c,f]=await Promise.all([
    api.from('creative_masters').select('*').eq('id',masterId).single(),
    api.from('companies').select('id,name,phone,logo_path,creative_profile,active,access_paused').order('name'),
    api.from('filters').select('id,company_id,active,storage_path,name,creative_master_id').eq('creative_master_id',masterId)
  ]);
  return {master:check(m),companies:check(c)||[],copies:check(f)||[]};
}
export async function updateLinkedCreativeCopy(api,master,reviewed,{validatePNG,renderArtifacts,readLogo=readCreativeImage,requireVisible=false}={}){
  const current=check(await api.from('filters').select('id,company_id,storage_path,creative_master_id,active').eq('id',reviewed.id).eq('company_id',reviewed.company_id).eq('creative_master_id',master.id).maybeSingle());
  if(!current||current.storage_path!==reviewed.storage_path)throw Error('Cópia alterada por outra sessão. Salve novamente para atualizar.');
  if(requireVisible&&!current.active)return false;
  const company=check(await api.from('companies').select('*').eq('id',current.company_id).single());
  const blocker=creativeBrandRequirements(master,company);if(blocker)throw Error(blocker+' em Clientes → Editar.');
  const needsLogo=master.design.layers.some(l=>l.type==='logo'&&!l.hidden);
  const logo=needsLogo?await readLogo(check(await api.storage.from('company-filters').download(company.logo_path))):null;
  const design=resolveDesign(master.design,company);
  await updateCreativeCopy(api,current,{design},logo,{validatePNG,renderArtifacts,preserveName:true,expectedMasterId:master.id,requireVisible});
  return true;
}


// Saving a master republishes only its assigned (visible) client copies.
// Do not create missing copies or reactivate hidden ones. Each replacement
// is independently safe; failures are returned to the administrator.
export async function syncVisibleCreativeCopies(api,master,copies,{notify=()=>{},onUpdated=()=>{},...options}={}){
  const targets=copies.filter(f=>f.creative_master_id===master.id&&f.active===true);
  const failures=[];let updated=0,skipped=0;
  for(const [i,record] of targets.entries()){
    notify(i+1,targets.length,record);
    try{
      const changed=await updateLinkedCreativeCopy(api,master,record,{...options,requireVisible:true});
      if(changed){updated++;onUpdated(record)}else skipped++;
    }catch(error){failures.push({record,message:error?.message||'Não foi possível atualizar o filtro.'})}
  }
  return {updated,skipped,failures,total:targets.length};
}
