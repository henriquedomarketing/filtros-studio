import {resolveDesign} from './creative-core.js';
import {creativeArtifacts,readCreativeImage} from './creative-render.js';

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
export async function runCreativeJob(api,companyId,{validatePNG,notify=()=>{}}={}){
  const job=await pendingCreativeJob(api,companyId);if(!job)return 0;
  const company=check(await api.from('companies').select('*').eq('id',companyId).single());
  if(!company.logo_path||!company.creative_profile)throw Error('Salve a logo e a identidade visual antes de gerar os modelos.');
  const logo=await readCreativeImage(check(await api.storage.from('company-filters').download(company.logo_path)));
  let generated=0;
  for(const [i,m] of job.masters.entries()){
    notify('Gerando modelos '+(i+1)+' de '+job.masters.length+'…');
    const existing=check(await api.from('filters').select('id').eq('company_id',companyId).eq('creative_master_id',m.id).maybeSingle());
    if(existing)continue;
    // Use exact category name and always scope both reads and writes to this new company.
    let cat=check(await api.from('categories').select('id').eq('company_id',companyId).eq('name',m.category).maybeSingle());
    if(!cat){const res=await api.from('categories').insert({company_id:companyId,name:m.category}).select('id').single();
      if(res.error?.code==='23505')cat=check(await api.from('categories').select('id').eq('company_id',companyId).eq('name',m.category).single());else cat=check(res);}
    const design=resolveDesign(m.design,company),{blob,template}=await creativeArtifacts(design,logo);
    if(validatePNG)await validatePNG(new File([blob],'filtro.png',{type:'image/png'}));
    const path=companyId+'/'+crypto.randomUUID()+'.png';
    check(await api.storage.from('company-filters').upload(path,blob,{contentType:'image/png',upsert:false}));
    const res=await api.from('filters').insert({company_id:companyId,category_id:cat.id,name:m.name,storage_path:path,sort_order:i,active:true,smart_template:template,creative_master_id:m.id,creative_design:design});
    if(res.error){
      await api.storage.from('company-filters').remove([path]);
      // A concurrent retry may have won the unique constraint. Never overwrite its filter.
      if(res.error.code!=='23505'||!check(await api.from('filters').select('id').eq('company_id',companyId).eq('creative_master_id',m.id).maybeSingle()))throw res.error;
    }else generated++;
  }
  check(await api.from('creative_onboarding').update({completed:true}).eq('company_id',companyId).eq('completed',false));
  return generated;
}
export async function updateCreativeCopy(api,record,data,logo,{validatePNG}={}){
  const {blob,template}=await creativeArtifacts(data.design,logo);
  if(validatePNG)await validatePNG(new File([blob],'filtro.png',{type:'image/png'}));
  const path=record.company_id+'/'+crypto.randomUUID()+'.png';
  check(await api.storage.from('company-filters').upload(path,blob,{contentType:'image/png',upsert:false}));
  const r=await api.from('filters').update({name:data.name,storage_path:path,smart_template:template,creative_design:data.design}).eq('id',record.id).eq('company_id',record.company_id).eq('storage_path',record.storage_path).select('id').single();
  if(r.error||!r.data){await api.storage.from('company-filters').remove([path]);throw r.error||Error('Filtro alterado por outra sessão.')}
  await api.storage.from('company-filters').remove([record.storage_path]);
}
