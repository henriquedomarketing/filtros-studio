import {creativeColorStops} from './creative-core.js?v=20261218-waves';
// Pure helpers shared by the production library and the local demonstration.
export const creativeFormats = [
  {value:'1920',label:'Stories',dimensions:'1080 × 1920'},
  {value:'1350',label:'Feed',dimensions:'1080 × 1350'},
];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function creativeCategories(masters){
  return [...new Set(masters.map(m=>m.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
}
export function filterCreativeMasters(masters,{format='1920',category=''}={}){
  return masters.filter(m=>String(m.design.height)===format&&(!category||m.category===category));
}
export function creativeLibraryToolbar(masters,filters){
  const categories=creativeCategories(masters);
  return '<div class="creative-library-filters"><div class="creative-format-tabs" role="group" aria-label="Formato do modelo">'+creativeFormats.map(f=>
    '<button type="button" class="btn creative-format-tab" data-format="'+f.value+'" aria-pressed="'+(filters.format===f.value)+'"><strong>'+f.label+'</strong><small>'+f.dimensions+' · '+filterCreativeMasters(masters,{...filters,format:f.value}).length+'</small></button>').join('')+
    '</div><label class="creative-field creative-category-filter">Categoria<select data-creative-category><option value="">Todas as categorias</option>'+categories.map(c=>'<option value="'+esc(c)+'" '+(filters.category===c?'selected':'')+'>'+esc(c)+'</option>').join('')+'</select></label></div>';
}
export function creativeBrandRequirements(master,company){
  const layers=master.design.layers.filter(l=>!l.hidden),profile=company.creative_profile||{};
  if(layers.some(l=>l.type==='logo')&&!company.logo_path&&!company.logo)return 'Cadastre o logotipo';
  const roles=new Set(layers.filter(l=>!['logo','image'].includes(l.type)).flatMap(l=>creativeColorStops(l,true).map(s=>s.role)));
  if([...roles].some(role=>['primary','secondary','neutral'].includes(role)&&!/^#[0-9a-f]{6}$/i.test(profile[role]||'')))return 'Cadastre as cores da empresa';
  return '';
}
export function creativeAvailabilityRows(master,companies,copies,pending=[]){
  const byCompany=new Map(copies.map(f=>[f.company_id,f]));
  const waiting=new Set(pending.map(j=>typeof j==='string'?j:j.company_id));
  return companies.map(company=>{
    const copy=byCompany.get(company.id);
    const blocker=!copy?(waiting.has(company.id)?'Conclua a geração pendente em Clientes':creativeBrandRequirements(master,company)):'';
    return {id:company.id,name:company.name,selected:copy?.active===true,disabled:!!blocker,
      status:blocker||(copy?(copy.active?'Disponível':'Oculto · cópia preservada'):'Ainda não recebeu'),
      paused:company.access_paused||company.active===false};
  }).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
}
// Only explicitly changed checkboxes are acted upon. Merely opening and
// saving an availability dialog must never change other customers.
export function creativeAvailabilityChanges(rows,selected){
  const wanted=new Set(selected);
  return rows.filter(row=>!row.disabled&&row.selected!==wanted.has(row.id)).map(row=>({companyId:row.id,visible:wanted.has(row.id)}));
}
export function creativeAvailabilityMarkup(master,rows){
  return '<form class="form creative-availability-form" id="creativeAvailabilityForm"><p class="muted">Escolha quem pode visualizar <strong>'+esc(master.name)+'</strong>. A identidade visual de cada empresa será aplicada automaticamente.</p>'+
    '<label class="creative-availability-future"><input type="checkbox" name="future" '+(master.published?'checked':'')+'><span><strong>Incluir nos próximos cadastros</strong><small>Novas empresas receberão uma cópia automaticamente.</small></span></label>'+
    '<div class="creative-availability-head"><strong>Empresas cadastradas</strong><button class="btn" type="button" data-availability-all>Marcar todas</button><button class="btn" type="button" data-availability-none>Desmarcar</button></div>'+
    '<label class="creative-field">Buscar empresa<input type="search" data-availability-search placeholder="Nome da empresa"></label>'+
    '<div class="creative-availability-list" aria-label="Empresas cadastradas">'+(rows.length?rows.map(row=>'<label class="creative-availability-row" data-company-row data-company-name="'+esc(row.name.toLocaleLowerCase('pt-BR'))+'"><input type="checkbox" name="company" value="'+esc(row.id)+'" '+(row.selected?'checked ':'')+(row.disabled?'disabled':'')+'><span><strong>'+esc(row.name)+'</strong><small>'+esc(row.status)+(row.paused?' · Acesso pausado/inativo':'')+'</small></span></label>').join(''):'<p class="muted">Nenhuma empresa cadastrada.</p>')+'</div>'+
    '<p class="creative-availability-count" data-availability-count aria-live="polite"></p><p class="muted">Desmarcar uma empresa oculta o filtro, sem excluir a cópia nem suas edições. Complete dados faltantes em Clientes → Editar.</p>'+
    '<p role="status" class="creative-availability-progress" data-availability-progress hidden></p><div class="form-actions"><button type="button" class="btn" data-act="close-modal" data-availability-cancel>Cancelar</button><button class="btn btn-primary" type="submit">Salvar disponibilidade</button></div></form>';
}
export function wireCreativeAvailabilityForm(form){
  const rows=[...form.querySelectorAll('[data-company-row]')],checks=rows.map(r=>r.querySelector('input'));
  const update=()=>{form.querySelector('[data-availability-count]').textContent=checks.filter(c=>c.checked).length+' de '+checks.length+' empresas selecionadas.'};
  form.querySelector('[data-availability-all]').onclick=()=>{checks.filter(c=>!c.disabled).forEach(c=>c.checked=true);update()};
  form.querySelector('[data-availability-none]').onclick=()=>{checks.filter(c=>!c.disabled).forEach(c=>c.checked=false);update()};
  form.querySelector('[data-availability-search]').oninput=e=>{const term=e.target.value.trim().toLocaleLowerCase('pt-BR');for(const row of rows)row.hidden=!row.dataset.companyName.includes(term)};
  for(const check of checks)check.onchange=update;
  update();
}

// Unlike availability, replacement starts with all companies unchecked.
// Only companies with an existing linked copy appear, including hidden copies.
export function creativeUpdateRows(master,companies,copies){
  const byCompany=new Map(companies.map(c=>[c.id,c]));
  return copies.filter(f=>f.creative_master_id===master.id&&byCompany.has(f.company_id)).map(f=>{
    const company=byCompany.get(f.company_id),blocker=creativeBrandRequirements(master,company);
    return {id:f.company_id,name:company.name,record:f,disabled:!!blocker,status:blocker||(f.active?'Visível':'Oculto')};
  }).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
}
export function creativeUpdateSelection(rows,selected){
  const ids=new Set(selected);return rows.filter(r=>!r.disabled&&ids.has(r.id));
}
export function creativeUpdateMarkup(master,rows){
  return '<form class="form creative-availability-form" id="creativeUpdateForm"><p>Atualize as cópias existentes de <strong>'+esc(master.name)+'</strong> com o modelo mestre salvo e a identidade visual de cada empresa.</p>'+
    '<p class="creative-update-warning">A arte e os textos das cópias selecionadas serão substituídos, incluindo ajustes individuais. Nome, categoria, ordem e disponibilidade serão mantidos. As empresas não selecionadas permanecem intactas.</p>'+
    '<div class="creative-availability-head"><strong>Empresas com este filtro</strong><button type="button" class="btn" data-availability-all>Marcar todas</button><button type="button" class="btn" data-availability-none>Desmarcar</button></div>'+
    '<label class="creative-field">Buscar empresa<input type="search" data-availability-search placeholder="Nome da empresa"></label>'+
    '<div class="creative-availability-list">'+(rows.length?rows.map(row=>'<label class="creative-availability-row" data-company-row data-company-name="'+esc(row.name.toLocaleLowerCase('pt-BR'))+'"><input type="checkbox" name="company" value="'+esc(row.id)+'" '+(row.disabled?'disabled':'')+'><span><strong>'+esc(row.name)+'</strong><small>'+esc(row.status)+'</small></span></label>').join(''):'<p class="muted">Nenhuma empresa recebeu este filtro ainda. Use Disponibilidade para distribuir novas cópias.</p>')+'</div>'+
    '<p class="creative-availability-count" data-availability-count aria-live="polite"></p><label class="creative-check"><input type="checkbox" name="confirmReplace" required> Confirmo a substituição das artes e dos textos nas cópias selecionadas.</label>'+
    '<p role="status" class="creative-availability-progress" data-availability-progress hidden></p><div class="form-actions"><button type="button" class="btn" data-act="close-modal" data-availability-cancel>Cancelar</button><button type="submit" class="btn btn-primary" data-update-submit disabled>Atualizar selecionadas</button></div></form>';
}
export function wireCreativeUpdateForm(form){
  wireCreativeAvailabilityForm(form);
  const submit=form.querySelector('[data-update-submit]'),confirm=form.querySelector('[name=confirmReplace]');
  const update=()=>{submit.disabled=!confirm.checked||!Array.from(form.querySelectorAll('[name=company]')).some(c=>c.checked&&!c.disabled)};
  form.addEventListener('change',update);form.addEventListener('click',update);update();
}
