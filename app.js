import {filterChanges,catalogChanged} from './filter-sync.js';
import { mountCreativeEditor } from './creative-editor.js?v=20261218-font-metrics';
import { companyCreativeProfile, copy, makeLayer } from './creative-core.js';
import { normalizedLogo, readCreativeImage, paintCreative, prepareCreativeImages, canvasPNG } from './creative-render.js?v=20261218-font-metrics';
import { listCreativeMasters, saveCreativeMaster, deleteCreativeMaster, pendingCreativeJob, runCreativeJob, updateCreativeCopy, getCreativeAvailability, setCreativeFutureAvailability, setCreativeCopyVisibility, listCreativeUpdateTargets, updateLinkedCreativeCopy, syncVisibleCreativeCopies } from './creative-storage.js?v=20261218-font-metrics';
import {creativeCategories,filterCreativeMasters,creativeLibraryToolbar,creativeAvailabilityRows,creativeAvailabilityChanges,creativeAvailabilityMarkup,wireCreativeAvailabilityForm,creativeUpdateRows,creativeUpdateSelection,creativeUpdateMarkup,wireCreativeUpdateForm} from './creative-library.js';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.0';
import { SMART_FONTS, SMART_FONT_CATALOG, smartFontStyle, smartFontDefaultWeight, smartLayer, normalizeSmartTemplate, cloneSmartTemplate, loadSmartFonts, drawSmartLayers, createSmartLayerEditor, readSmartFont, smartComposite } from './smart-filters.js?v=20261218-font-metrics';

// Publishable browser configuration. NEVER add a service_role/secret key to this file.
const SUPABASE_URL = 'https://imfgumnpbxhbrjlkiphf.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_kJL7tvsZ-pTX6hm5JRTcFw_W66hhoxv';
const api = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {auth:{autoRefreshToken:true,persistSession:true}});
// A saída explícita deve permanecer válida mesmo quando a rede ou o Auth falhar.
// O nome da chave corresponde ao storage padrão do Supabase para este projeto.
const AUTH_SESSION_STORAGE_KEY = 'sb-' + new URL(SUPABASE_URL).hostname.split('.')[0] + '-auth-token';
const EXPLICIT_LOGOUT_KEY = 'filtros-studio-explicit-logout-v1';
let logoutPending = false;
function setExplicitLogout(value){
  try {
    if(value)sessionStorage.setItem(EXPLICIT_LOGOUT_KEY,'1');
    else sessionStorage.removeItem(EXPLICIT_LOGOUT_KEY);
  } catch (_) { /* Safari privado: o logout local segue normalmente. */ }
}
function wasExplicitlyLoggedOut(){
  try { return sessionStorage.getItem(EXPLICIT_LOGOUT_KEY)==='1'; }
  catch (_) { return false; }
}
function clearStoredAuthSession(){
  try {
    localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
    localStorage.removeItem(AUTH_SESSION_STORAGE_KEY+'-code-verifier');
  } catch (_) { /* A SDK também tentará limpar a sessão. */ }
}
const $ = id=>document.getElementById(id);
const escapeHtml = v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const brl = n=>Number(n||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const dateBR = d=>d?new Date(d+'T12:00:00').toLocaleDateString('pt-BR'):'—';
const today=()=>new Date().toISOString().slice(0,10);
const id=()=>crypto.randomUUID();
function readAdminPrivacyPreference(){try{return localStorage.getItem('fs-admin-sensitive-hidden')==='1';}catch(_){return false;}}
const app={ adminSensitiveHidden:readAdminPrivacyPreference(),user:null,profile:null,company:null,companies:[],categories:[],filters:[],invoices:[],settings:{},page:'dashboard', modal:null, selectedCategory:null,selectedFilter:null,stream:null,images:new Map(),processing:false,captureData:null,galleryPhoto:null,cameraRequestId:0,photoFraming:null,framingDraft:null,adminTest:{active:false,companyId:null,categoryId:null},categoryOrderCompanyId:null,orderSaving:false };
let toastTimer;
const toast=(message)=>{const el=$('toast');el.textContent=message;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),5000)};
const errorMessage=error=>error?.message||'Não foi possível concluir esta operação.';

const brandColor=(v,fallback)=>typeof v==='string'&&/^#[0-9a-fA-F]{6}$/.test(v)?v:fallback;
function brandInk(hex){const h=brandColor(hex,'#DB2032').slice(1);const c=[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4));return c[0]*.2126+c[1]*.7152+c[2]*.0722>.38?'#131D34':'#FFFFFF';}
// A identidade visual da plataforma é fixa; só a logo da empresa personaliza a área do cliente.
function brandStyle(_company){return '--brand-primary:#001893;--brand-accent:#eaf0ff;--brand-on-accent:#001893;--brand-on-primary:#ffffff;';}
const companyInitials=company=>String(company?.name||'FS').trim().split(/\s+/).slice(0,2).map(word=>word.charAt(0)).join('').toUpperCase()||'FS';
const brandImg=(company,cls)=>company?.logo_path?`<img data-brand-logo="${escapeHtml(company.id)}" class="${cls}" alt="" aria-hidden="true" decoding="async">`:'';

const option=(value,text,selected)=>`<option value="${escapeHtml(value)}" ${selected?'selected':''}>${escapeHtml(text)}</option>`;
const companyName=uid=>app.companies.find(c=>c.id===uid)?.name||'Empresa';
const categoryName=uid=>app.categories.find(c=>c.id===uid)?.name||'Categoria';
const badge=(status)=>{const cls=status==='paid'||status==='active'?'':status==='pending'?'warn':'danger';const txt={active:'Ativo',inactive:'Inativo',paused:'Pausado',paid:'Pago',pending:'Pendente',overdue:'Atrasado',canceled:'Cancelado'}[status]||status;return `<span class="chip ${cls}">${txt}</span>`};
const dueStatus=invoice=>invoice.status==='paid'?'paid':invoice.status==='canceled'?'canceled':invoice.due_date<today()?'overdue':'pending';
const button=(label,action)=>`<button class="btn btn-primary" data-act="${action}">＋ ${label}</button>`;
const action=(what,uid,label,css='')=>`<button class="small-action ${css}" data-act="${what}" data-id="${escapeHtml(uid)}">${label}</button>`;
const header=(tag,title,subtitle,right='')=>`<div class="heading"><div><small>${tag}</small><h1>${title}</h1><p>${subtitle}</p></div>${right}</div>`;
const sensitiveValue=value=>`<span class="admin-sensitive">${value}</span>`;
const stat=(label,value,sub)=>`<div class="stat"><label>${label}</label><b class="admin-sensitive">${value}</b><small>${String(sub).replace(/(\d[\d.,]*)/g,match=>sensitiveValue(match))}</small></div>`;
const field=(name,label,value='',type='text',required=true,minLength=0)=>`<div class="field"><label for="f_${name}">${label}</label><input id="f_${name}" name="${name}" type="${type}" value="${escapeHtml(value)}" ${minLength?`minlength="${minLength}" maxlength="128"`:''} ${required?'required':''}></div>`;
const select=(name,label,opts)=>`<div class="field"><label for="f_${name}">${label}</label><select name="${name}" id="f_${name}" required>${opts}</select></div>`;
const companyOptions=(selected='')=>app.companies.map(c=>option(c.id,c.name,c.id===selected)).join('');
const endForm='<div class="form-actions"><button type="button" class="btn" data-act="close-modal">Cancelar</button><button class="btn btn-primary" type="submit">Salvar</button></div>';
function stopCamera(){
  app.cameraRequestId++;
  if(app.stream){app.stream.getTracks().forEach(t=>t.stop());app.stream=null;}
}
function clearGalleryPhoto(){
  if(app.galleryPhoto?.url)URL.revokeObjectURL(app.galleryPhoto.url);
  app.galleryPhoto=null;
}
function clearCapturedPhoto(){
  if(app.captureData?.url)URL.revokeObjectURL(app.captureData.url);
  if(app.captureData?.baseUrl&&app.captureData.baseUrl!==app.captureData.url)URL.revokeObjectURL(app.captureData.baseUrl);
  app.captureData=null;
  app.photoEditor=null;
  clearFramingDraft();
}
// Reentrada na câmera = nova sessão. Nunca reutilizar a foto anterior da galeria,
// o arquivo exportado, a câmera frontal anterior ou o filtro escolhido na última captura.
function resetCameraSession(categoryId=app.selectedCategory){
  resetSmartSession();
  stopCamera();
  clearCapturedPhoto();
  clearGalleryPhoto();
  resetPhotoFraming();
  app.selectedCategory=categoryId;
  app.selectedFilter=app.filters.find(f=>f.category_id===categoryId&&f.active)?.id||null;
  app.facing='environment';
  app.page='camera';
  render();
  window.scrollTo(0,0);
}
function backToCamera(){resetCameraSession();}
function exitAdminTest(){
  stopCamera();clearCapturedPhoto();clearGalleryPhoto();resetPhotoFraming();
  app.adminTest.active=false;
  app.page='test-filters';
  app.selectedCategory=null;app.selectedFilter=null;
  render();window.scrollTo(0,0);
}
function navigate(page){if(app.page==='creative-editor'&&app.creativeEditor?.dirty()&&!confirm('Sair sem salvar o design?'))return;if(app.page==='creative-editor'){app.creativeDraft=null;app.creativeEditor=null;}if(app.page==='smart-admin'&&page!=='smart-admin')clearSmartAdmin();document.body.classList.remove('mobile-menu-lock');if(app.page==='camera'&&page!=='camera')stopCamera();if(page!=='preview')clearCapturedPhoto();if(page!=='camera')clearGalleryPhoto();app.page=page;app.selectedFilter=null;render();window.scrollTo(0,0);}
function studioCredits(extraClass=''){
  return `<footer class="studio-credits ${extraClass}" aria-label="Créditos do aplicativo">
    <span>Desenvolvido por <strong>@henriquedomarketing</strong></span>
    <span>Desde 2025 · Todos os direitos reservados.</span>
  </footer>`;
}
// Links de recuperação do Supabase autenticam temporariamente o usuário.
const recoveryUrl=new URL(window.location.href);
const recoveryHash=new URLSearchParams(recoveryUrl.hash.replace(/^#/,''));
let passwordRecoveryActive=recoveryUrl.searchParams.get('type')==='recovery'||
  recoveryHash.get('type')==='recovery'||recoveryUrl.searchParams.has('code');
let passwordRecoveryError='';
let passwordRecoveryAuthorized=false;
api.auth.onAuthStateChange((event)=>{
  if(event==='PASSWORD_RECOVERY'){
    passwordRecoveryActive=true;
    passwordRecoveryAuthorized=false;
    setExplicitLogout(false);
    // Consultar autorização após o callback da SDK, sem bloquear o Auth.
    queueMicrotask(async()=>{
      try{await verifyAdminRecovery();passwordRecoveryError='';}
      catch(error){passwordRecoveryError=error.message;}
      render();
    });
  }
});
async function verifyAdminRecovery(){
  const {data:{session},error}=await api.auth.getSession();
  if(error||!session)throw Error('Link expirado ou inválido. Solicite outro e-mail de recuperação.');
  const {data:profile,error:profileError}=await api.from('profiles')
    .select('role').eq('id',session.user.id).maybeSingle();
  if(profileError||profile?.role!=='admin')
    throw Error('Recuperação de senha nesta tela exclusiva do administrador. Contate o suporte.');
  passwordRecoveryAuthorized=true;
}
function recoveryMarkup(){
  return `<div class="auth-layout"><div class="auth-card">
    <div class="brand"><span class="brand-mark fs-logo-mark"><img src="./assets/filtros-studio-mark.svg" alt="" aria-hidden="true"></span><span>Filtros<small>STUDIO</small></span></div>
    <h1>Criar nova senha</h1>
    <p class="muted">Defina uma senha exclusiva para acessar sua conta. Não compartilhe sua senha com ninguém.</p>
    ${passwordRecoveryError?`<div class="auth-error" role="alert">${escapeHtml(passwordRecoveryError)}</div>`:''}
    ${passwordRecoveryAuthorized?`<form class="form" id="passwordRecoveryForm">
      <div class="field"><label for="recoveryPassword">Nova senha</label><input id="recoveryPassword" name="password" type="password" autocomplete="new-password" minlength="6" maxlength="128" required></div>
      <div class="field"><label for="recoveryConfirm">Confirmar nova senha</label><input id="recoveryConfirm" name="confirmation" type="password" autocomplete="new-password" minlength="6" maxlength="128" required></div>
      <button class="btn btn-primary btn-full" type="submit">Salvar nova senha</button>
      <div id="authError" class="auth-error" role="alert"></div>
    </form>`:'<p class="muted">A alteração de senha pelo aplicativo é exclusiva do administrador.</p>'}
    <p class="muted">Use pelo menos 6 caracteres. A alteração só funciona com um link de recuperação válido.</p>
  </div>${studioCredits('studio-credits-auth')}</div>`;
}
async function submitPasswordRecovery(form){
  const errorNode=$('authError');
  const password=form.elements.password.value;
  const confirmation=form.elements.confirmation.value;
  if(password.length<6||password.length>128)throw Error('A nova senha deve ter de 6 a 128 caracteres.');
  if(password!==confirmation)throw Error('As senhas informadas são diferentes.');
  const {data:{session},error:sessionError}=await api.auth.getSession();
  if(sessionError||!session)throw Error('Link expirado ou inválido. Solicite outro e-mail de recuperação.');
  await verifyAdminRecovery();
  const {error}=await api.auth.updateUser({password});
  if(error)throw error;
  passwordRecoveryActive=false;
  passwordRecoveryError='';
  setExplicitLogout(true);
  await api.auth.signOut({scope:'local'});
  clearStoredAuthSession();
  window.history.replaceState(null,'',window.location.pathname);
  app.user=null;app.profile=null;app.company=null;
  render();
  toast('Senha atualizada! Entre com seu usuário ou e-mail e a nova senha.');
}
function authMarkup(){return `<div class="auth-layout"><div class="auth-card"><div class="brand"><span class="brand-mark fs-logo-mark"><img src="./assets/filtros-studio-mark.svg" alt="" aria-hidden="true"></span><span>Filtros<small>STUDIO</small></span></div><h1>Bem-vindo de volta</h1><p class="muted">Entre para acessar seu painel ou os filtros da sua empresa.</p><form class="form" id="authForm">${field('login','Nome de usuário','','text')}${field('password','Senha','','password',true,0)}<button class="btn btn-primary btn-full" type="submit">Entrar</button><div id="authError" class="auth-error"></div></form><a class="auth-support-link" href="https://wa.me/5544997497915?text=${encodeURIComponent('Olá! Preciso de suporte com o Filtros Studio.')}" target="_blank" rel="noopener noreferrer" aria-label="Tire suas dúvidas pelo WhatsApp"><svg class="auth-whatsapp-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12.04 2a9.9 9.9 0 0 0-8.5 15.01L2 22l5.12-1.48A9.96 9.96 0 1 0 12.04 2Zm0 18.05a8.08 8.08 0 0 1-4.11-1.12l-.3-.18-3.04.88.91-2.96-.2-.31a8.09 8.09 0 1 1 6.74 3.69Zm4.45-6.06c-.24-.12-1.43-.71-1.65-.79-.22-.08-.38-.12-.54.12-.16.24-.62.79-.76.95-.14.16-.28.18-.52.06-.24-.12-1.01-.37-1.92-1.19-.71-.63-1.19-1.41-1.33-1.65-.14-.24-.01-.37.11-.49.11-.11.24-.28.36-.42.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.54-1.3-.74-1.78-.19-.47-.39-.4-.54-.41h-.46c-.16 0-.42.06-.64.3-.22.24-.84.82-.84 2s.86 2.32.98 2.48c.12.16 1.7 2.6 4.12 3.64.58.25 1.03.4 1.38.51.58.18 1.11.15 1.53.09.47-.07 1.43-.58 1.63-1.14.2-.56.2-1.04.14-1.14-.06-.1-.22-.16-.46-.28Z"/></svg><span>Tire suas dúvidas</span></a></div>${studioCredits('studio-credits-auth')}</div>`}
function layout(content){const admin=app.profile?.role==='admin';
  const testing=admin&&app.adminTest.active&&['camera','preview'].includes(app.page);
  if(!admin||testing){
    const testingCompany=testing?app.companies.find(c=>c.id===app.adminTest.companyId):null;
    const shownCategories=testing?app.categories.filter(c=>c.company_id===app.adminTest.companyId):app.categories;
    const home=app.page==='categories';
    const type=home?'is-home':app.page==='preview'?'is-preview':'is-camera';
    const clientBrand=home
      ? `<div class="client-brand client-brand-without-icon client-brand-with-studio-logo">
          <span class="client-header-studio-logo" aria-hidden="true"><img src="./assets/filtros-studio-mark.svg" alt="" decoding="async"></span>
          <span class="client-brand-copy"><strong>Filtros Studio</strong><small>FILTROS PERSONALIZADOS</small></span>
        </div>`
      : `<div class="client-brand client-platform-brand">
          <span class="client-brand-mark client-platform-mark fs-logo-mark"><img src="./assets/filtros-studio-mark.svg" alt="" aria-hidden="true"></span>
          <span class="client-brand-copy"><strong>Filtros</strong><small>STUDIO</small></span>
        </div>`;
    const cameraMode=type==='is-camera';
    const cameraDrawer=cameraMode?`<div class="client-camera-menu-backdrop" data-act="close-client-menu" aria-hidden="true"></div>
      <aside class="client-camera-drawer" id="clientCameraDrawer" style="${brandStyle(testing?testingCompany:app.company)}" aria-label="Menu de categorias" aria-hidden="true" inert>
        <div class="client-camera-drawer-heading"><strong>Filtros Studio</strong>
          <button type="button" class="client-camera-drawer-close" data-act="close-client-menu" aria-label="Fechar menu">✕</button>
        </div>
        <button type="button" class="client-camera-drawer-home" data-act="${testing?'exit-admin-test':'back-categories'}">
          <span aria-hidden="true">⌂</span><strong>${testing?'Voltar aos testes':'Página inicial'}</strong><span class="client-drawer-chevron" aria-hidden="true">›</span>
        </button>
        <p class="client-camera-drawer-label">CATEGORIAS</p>
        <nav class="client-camera-drawer-list" aria-label="Categorias da empresa">
          ${shownCategories.map(c=>`<button type="button" class="client-camera-drawer-category ${app.selectedCategory===c.id?'selected':''}" data-act="client-switch-category" data-id="${escapeHtml(c.id)}" ${app.selectedCategory===c.id?'aria-current="page"':''}>${escapeHtml(c.name)}<span aria-hidden="true">›</span></button>`).join('')}
        </nav>
        <div class="client-camera-drawer-bottom">
          ${testing?'<button type="button" data-act="exit-admin-test">← <span>Encerrar teste e voltar ao painel</span></button>':'<button type="button" data-act="logout">↪ <span>Sair da conta</span></button>'}
        </div>
      </aside>`:'';
    return `<div class="client-app ${type} ${testing?'is-admin-test':''}" ${home?`style="${brandStyle(app.company)}"`:''}>
      ${cameraMode?'':type==='is-preview'?`<header class="client-preview-header">
        <button type="button" class="client-preview-back" data-act="photo-back" aria-label="Voltar para a câmera"><span aria-hidden="true">←</span> Voltar</button>
      </header>`:`<header class="client-header">
        ${clientBrand}
        <button type="button" class="client-logout" data-act="logout" aria-label="Sair da conta">Sair</button>
      </header>`}
      <main class="client-content">${content}</main>
      ${cameraMode?'':studioCredits('client-footer')}
      ${cameraDrawer}
    </div>`;
  }
  const menu=[['dashboard','◫ Visão geral'],['clients','♙ Clientes'],['filters','▧ Filtros PNG'],['creative','✦ Studio Criativo'],['test-filters','◉ Testar filtros'],['finance','▤ Financeiro'],['settings','⚙ Configurações']];
  return `<div class="layout admin-layout ${app.adminSensitiveHidden?'admin-sensitive-hidden':''}" id="adminLayout">
    <button type="button" class="mobile-menu-backdrop" data-act="close-mobile-menu" tabindex="-1" aria-label="Fechar menu"></button>
    <aside class="sidebar" id="adminSidebar" aria-label="Menu administrativo">
      <div class="admin-sidebar-head">
        <div class="brand"><span class="brand-mark fs-logo-mark"><img src="./assets/filtros-studio-mark.svg" alt="" aria-hidden="true"></span><span>Filtros<small>STUDIO</small></span></div>
        <button type="button" class="sidebar-close" data-act="close-mobile-menu" aria-label="Fechar menu">✕</button>
      </div>
      <nav aria-label="Navegação do painel">${menu.map(([value,title])=>`<button class="nav-btn ${app.page===value?'active':''}" data-nav="${value}">${title}</button>`).join('')}</nav>
      <div class="sidebar-bottom"><b>Administrador</b><p>${escapeHtml(app.user?.email)}</p><button class="btn btn-full" data-act="logout">Sair da conta</button></div>
    </aside>
    <div class="workspace">
      <header class="topbar">
        <div class="admin-topbar-start">
          <button type="button" class="mobile-menu-toggle" data-act="open-mobile-menu" aria-label="Abrir menu" aria-controls="adminSidebar" aria-expanded="false">
            <span aria-hidden="true">☰</span>
          </button>
          <div class="admin-breadcrumb">Workspace / <strong>Painel administrativo</strong></div>
        </div>
        <button type="button" class="admin-privacy-toggle" data-act="toggle-admin-sensitive"
          aria-label="${app.adminSensitiveHidden?'Mostrar números do painel':'Desfocar números do painel'}"
          aria-pressed="${app.adminSensitiveHidden}" title="${app.adminSensitiveHidden?'Mostrar números':'Desfocar números'}">
          <svg class="admin-eye-on" viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>
          </svg>
          <svg class="admin-eye-off" viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M10.6 5.1A11 11 0 0 1 12 5c6.5 0 10 7 10 7a15 15 0 0 1-3.1 3.8"/><path d="M6.1 6.5C3.5 8.3 2 12 2 12s3.5 7 10 7c1.9 0 3.6-.6 5.1-1.5"/><path d="M10 10a3 3 0 0 0 4 4"/><path d="M3 3l18 18"/>
          </svg>
        </button>
        <div class="topbar-right"><span class="chip">Conta autenticada</span><button class="btn" data-act="logout">Sair</button></div>
      </header>
      <main class="content">${content}</main>
      ${studioCredits('studio-credits-admin')}
    </div>
  </div>${app.modal?`<div class="overlay" id="overlay"><div class="modal ${app.modal.formId==='editFilterForm'?'modal-filter-preview':''}" role="dialog" aria-modal="true" aria-label="${escapeHtml(app.modal.title)}"><div class="modal-head"><h2>${escapeHtml(app.modal.title)}</h2><button class="btn" data-act="close-modal">✕</button></div>${app.modal.content}</div></div>`:''}`;
}
function table(headings,rows){return `<div class="table-wrap"><table class="table"><thead><tr>${headings.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows||`<tr><td class="empty" colspan="${headings.length}">Nenhum registro encontrado</td></tr>`}</tbody></table></div>`}
function dashboard(){const overdue=app.invoices.filter(i=>dueStatus(i)==='overdue'),unpaid=app.invoices.filter(i=>i.status==='pending');return header('DASHBOARD','Visão geral','Os indicadores abaixo são calculados a partir dos seus dados reais.',button('Cadastrar cliente','add-client'))+`<div class="stats">${stat('Clientes',app.companies.length,'Máximo permitido: 100')}${stat('Clientes ativos',app.companies.filter(x=>x.active).length,'Contas habilitadas')}${stat('Filtros PNG',app.filters.length,'Arquivos cadastrados')}${stat('A receber',brl(unpaid.reduce((sum,i)=>sum+Number(i.amount),0)),unpaid.length+' cobranças abertas • '+overdue.length+' vencidas')}</div>`+`<div class="card"><h2>Próximos vencimentos</h2>${table(['CLIENTE','VENCIMENTO','VALOR','STATUS'],app.invoices.slice().filter(i=>i.status==='pending').sort((a,b)=>a.due_date.localeCompare(b.due_date)).slice(0,8).map(i=>`<tr><td><b>${escapeHtml(companyName(i.company_id))}</b></td><td>${sensitiveValue(dateBR(i.due_date))}</td><td>${sensitiveValue(brl(i.amount))}</td><td>${badge(dueStatus(i))}</td></tr>`).join(''))}</div>`}
function clients(){return header('GERENCIAMENTO','Clientes','Cada empresa terá seu próprio login e seus próprios filtros.',button('Novo cliente','add-client'))+`<div class="card">${table(['CLIENTE','SITUAÇÃO','MENSALIDADE','VENCIMENTO','AÇÕES'],app.companies.map(c=>`<tr><td><div class="company-admin-name"><span class="company-admin-logo">${brandImg(c,'company-admin-logo-img')||'<span>▣</span>'}</span><span><b>${escapeHtml(c.name)}</b><small>Usuário: ${escapeHtml(c.login_username||'Não configurado')}</small></span></div></td><td>${badge(c.access_paused?'paused':c.active?'active':'inactive')}</td><td>${Number(c.monthly_fee)>0?sensitiveValue(brl(c.monthly_fee)):'<span class="free-client-label">Gratuito / isento</span>'}</td><td>${Number(c.monthly_fee)>0&&c.next_due_date?sensitiveValue(dateBR(c.next_due_date)):'—'}</td><td><div class="actions">${action('edit-client',c.id,'Editar')}${c.creative_profile?action('creative-retry',c.id,'Conferir geração'):''}${action('toggle-client-access',c.id,c.access_paused?'Reativar acesso':'Pausar acesso',c.access_paused?'client-access-resume':'client-access-pause')}${action('reset-password',c.id,'Nova senha')}${action('remove-client',c.id,'Excluir','danger')}</div></td></tr>`).join(''))}</div>`}


function orderedCategoriesForCompany(companyId){
  return app.categories.filter(c=>c.company_id===companyId).sort((a,b)=>
    Number(a.sort_order)-Number(b.sort_order)||
    String(a.created_at||'').localeCompare(String(b.created_at||''))||
    a.id.localeCompare(b.id));
}
function categoriesSection(){
  const selected=app.companies.find(c=>c.id===app.categoryOrderCompanyId)||
    app.companies.find(c=>app.categories.some(cat=>cat.company_id===c.id))||
    app.companies[0]||null;
  const companyId=selected?.id||null;
  app.categoryOrderCompanyId=companyId;
  const cats=orderedCategoriesForCompany(companyId);
  const rows=cats.map((c,i)=>{
    const count=app.filters.filter(f=>f.category_id===c.id).length;
    return `<tr data-category-row data-category-id="${escapeHtml(c.id)}" data-company-id="${escapeHtml(companyId)}">
      <td class="category-order-grip-cell"><button type="button" class="category-drag-handle" data-category-drag-handle title="Segure e arraste para reordenar" aria-label="Arrastar categoria ${escapeHtml(c.name)}">⠿</button></td>
      <td><b>${escapeHtml(c.name)}</b></td>
      <td>${escapeHtml(companyName(c.company_id))}</td>
      <td><span class="category-count">${count} ${count===1?'filtro':'filtros'}</span></td>
      <td><div class="actions category-actions">
        <button type="button" class="small-action category-move-button" data-act="category-move-up" data-id="${escapeHtml(c.id)}" aria-label="Subir ${escapeHtml(c.name)}" title="Subir" ${i===0?'disabled':''}>↑</button>
        <button type="button" class="small-action category-move-button" data-act="category-move-down" data-id="${escapeHtml(c.id)}" aria-label="Descer ${escapeHtml(c.name)}" title="Descer" ${i===cats.length-1?'disabled':''}>↓</button>
        ${action('edit-category',c.id,'Editar')}
        ${action('remove-category',c.id,'Excluir','danger')}
      </div></td>
    </tr>`;
  }).join('');
  const selector=app.companies.length?`<label class="category-company-picker" for="categoryOrderCompany"><span>Empresa</span><select id="categoryOrderCompany" aria-label="Empresa para ordenar categorias">${app.companies.map(c=>option(c.id,c.name,c.id===companyId)).join('')}</select></label>`:'';
  return `<div class="card category-management">
    <div class="toolbar"><div><h2>Categorias</h2><p class="muted">Segure ⠿ e arraste as categorias para escolher a ordem exibida ao cliente.</p></div><button class="btn" type="button" data-act="add-category">＋ Nova categoria</button></div>
    <div class="category-order-controls">${selector}<span class="category-order-hint">A ordem é salva automaticamente. Alternativa: use as setas ↑ ↓.</span></div>
    <div class="table-wrap"><table class="table category-sort-table"><thead><tr><th>ORDEM</th><th>CATEGORIA</th><th>EMPRESA</th><th>FILTROS</th><th>AÇÕES</th></tr></thead><tbody id="categorySortBody" data-company-id="${escapeHtml(companyId||'')}">${rows||'<tr><td class="empty" colspan="5">Nenhuma categoria para esta empresa. Crie uma categoria ou envie um PNG.</td></tr>'}</tbody></table></div>
  </div>`;
}


async function persistCategoryOrder(companyId,orderedIds){
  if(app.orderSaving)return;
  const current=orderedCategoriesForCompany(companyId);
  if(!companyId||orderedIds.length!==current.length||
    new Set(orderedIds).size!==orderedIds.length||
    orderedIds.some(id=>!current.some(c=>c.id===id)))
    throw new Error('Lista de categorias inválida. Atualize a página para tentar novamente.');
  if(orderedIds.every((id,i)=>id===current[i].id))return;
  app.orderSaving=true;
  try{
    const {error}=await api.rpc('reorder_company_categories',{
      p_company_id:companyId,p_category_ids:orderedIds
    });
    if(error)throw error;
    await loadData();
    toast('Ordem salva! As categorias já aparecem assim para os clientes.');
  }catch(error){
    await loadData();
    throw error;
  }finally{app.orderSaving=false;}
}
async function moveCategoryByButton(categoryId,direction){
  if(app.profile?.role!=='admin'||app.page!=='filters'||app.orderSaving)return;
  const cat=app.categories.find(c=>c.id===categoryId);
  if(!cat||cat.company_id!==app.categoryOrderCompanyId)return;
  const ids=orderedCategoriesForCompany(cat.company_id).map(c=>c.id);
  const from=ids.indexOf(categoryId),to=from+direction;
  if(from<0||to<0||to>=ids.length)return;
  [ids[from],ids[to]]=[ids[to],ids[from]];
  await persistCategoryOrder(cat.company_id,ids);
}
let categoryPointerDrag=null;
function categoryOrderPointerDown(event){
  const handle=event.target.closest?.('[data-category-drag-handle]');
  if(!handle||app.page!=='filters'||app.profile?.role!=='admin'||
     app.orderSaving||categoryPointerDrag||handle.disabled)return;
  if(event.pointerType==='mouse'&&event.button!==0)return;
  const row=handle.closest('tr[data-category-row]');
  if(!row||row.dataset.companyId!==app.categoryOrderCompanyId)return;
  categoryPointerDrag={
    pointerId:event.pointerId,handle,row,companyId:row.dataset.companyId,
    startY:event.clientY,moved:false
  };
  try{handle.setPointerCapture(event.pointerId);}catch{}
}
function categoryOrderPointerMove(event){
  const drag=categoryPointerDrag;
  if(!drag||drag.pointerId!==event.pointerId||!drag.row.isConnected)return;
  if(!drag.moved&&Math.abs(event.clientY-drag.startY)<7)return;
  event.preventDefault();
  drag.moved=true;
  drag.row.classList.add('category-row-dragging');
  const hovered=document.elementFromPoint(event.clientX,event.clientY)?.closest('tr[data-category-row]');
  if(!hovered||hovered===drag.row||hovered.parentElement!==drag.row.parentElement)return;
  const rect=hovered.getBoundingClientRect();
  if(event.clientY>rect.top+rect.height/2)hovered.after(drag.row);
  else hovered.before(drag.row);
}
async function categoryOrderPointerEnd(event,cancel=false){
  const drag=categoryPointerDrag;
  if(!drag||drag.pointerId!==event.pointerId)return;
  categoryPointerDrag=null;
  drag.row.classList.remove('category-row-dragging');
  try{if(drag.handle.hasPointerCapture(event.pointerId))drag.handle.releasePointerCapture(event.pointerId);}catch{}
  if(!drag.moved)return;
  if(cancel){render();return;}
  const ordered=[...drag.row.parentElement.querySelectorAll('tr[data-category-row]')]
    .map(row=>row.dataset.categoryId);
  try{await persistCategoryOrder(drag.companyId,ordered);}
  catch(error){toast(errorMessage(error));}
}

function filters(){
  const availableCompanies=app.companies;
  const selectedCompany=availableCompanies.some(c=>c.id===app.filterLibraryCompanyId)?app.filterLibraryCompanyId:'';
  if(!selectedCompany)app.filterLibraryCompanyId='';
  const availableCategories=app.categories.filter(c=>!selectedCompany||c.company_id===selectedCompany);
  const selectedCategory=availableCategories.some(c=>c.id===app.filterLibraryCategoryId)?app.filterLibraryCategoryId:'';
  if(!selectedCategory)app.filterLibraryCategoryId='';
  const visible=app.filters.filter(f=>(!selectedCompany||f.company_id===selectedCompany)&&(!selectedCategory||f.category_id===selectedCategory));
  const selectors=`<div class="filter-library-toolbar">
    <label>Empresa <select id="filterLibraryCompany" aria-label="Filtrar PNGs por empresa">
      ${option('','Todas as empresas',!selectedCompany)}
      ${availableCompanies.map(c=>option(c.id,c.name,c.id===selectedCompany)).join('')}
    </select></label>
    <label>Categoria <select id="filterLibraryCategory" aria-label="Filtrar PNGs por categoria">
      ${option('','Todas as categorias',!selectedCategory)}
      ${availableCategories.map(c=>option(c.id,`${companyName(c.company_id)} · ${c.name}`,c.id===selectedCategory)).join('')}
    </select></label>
    <span class="filter-library-count">${visible.length} ${visible.length===1?'filtro encontrado':'filtros encontrados'}</span>
  </div>`;
  return header('BIBLIOTECA','Filtros PNG','Gerencie categorias e envie os filtros de cada empresa em um só lugar.','<div class="actions">'+button('Cadastrar filtro','smart-admin-new')+'</div>')+
    categoriesSection()+
    `<div class="card filter-library-section">
      <div class="toolbar"><div><h2>Filtros cadastrados</h2><p class="muted">Clique em um PNG para ampliar, substituir, mudar a categoria ou excluir.</p></div></div>
      ${selectors}
      ${visible.length?`<div class="filters-grid">${visible.map(f=>`<article class="filter-card">
        <button type="button" class="filter-card-open" data-act="view-filter" data-id="${escapeHtml(f.id)}" aria-label="Visualizar e gerenciar ${escapeHtml(f.name)}">
          <span class="filter-image"><img data-img="${escapeHtml(f.id)}" alt="" loading="lazy"></span>
          <span class="filter-card-zoom" aria-hidden="true">⤢ Ampliar PNG</span>
        </button>
        <div class="filter-card-info">
          <b title="${escapeHtml(f.name)}">${escapeHtml(f.name)}</b>
          <small title="${escapeHtml(companyName(f.company_id))} · ${escapeHtml(categoryName(f.category_id))}">${escapeHtml(companyName(f.company_id))} · ${escapeHtml(categoryName(f.category_id))}</small>
          ${f.active===false?'<small>Rascunho</small>':f.smart_template?'<small>Textos editáveis</small>':''}
          ${f.creative_design?`<button type="button" class="small-action" data-act="creative-copy" data-id="${escapeHtml(f.id)}">Editar design</button>`:''}
          <button type="button" class="small-action filter-card-manage" data-act="view-filter" data-id="${escapeHtml(f.id)}">Visualizar e editar</button>
        </div>
      </article>`).join('')}</div>`:'<div class="empty">Nenhum filtro nesta seleção. Escolha outra empresa ou categoria.</div>'}
    </div>`;
}
function testFilters(){
  const company=app.companies.find(c=>c.id===app.adminTest.companyId)||app.companies[0]||null;
  const companyId=company?.id||null;
  const cats=app.categories.filter(c=>c.company_id===companyId);
  const category=cats.find(c=>c.id===app.adminTest.categoryId)||cats[0]||null;
  app.adminTest.companyId=companyId;
  app.adminTest.categoryId=category?.id||null;
  const entries=app.filters.filter(f=>f.company_id===companyId&&f.category_id===category?.id&&f.active);
  const companyField=`<div class="field"><label for="testCompanySelect">Empresa</label><select id="testCompanySelect" ${app.companies.length?'':'disabled'}>${app.companies.map(c=>option(c.id,c.name,c.id===companyId)).join('')}</select></div>`;
  const categoryField=`<div class="field"><label for="testCategorySelect">Categoria</label><select id="testCategorySelect" ${cats.length?'':'disabled'}>${cats.map(c=>option(c.id,c.name,c.id===category?.id)).join('')}</select></div>`;
  const thumbs=entries.map(f=>`<div class="test-filter-item"><div class="test-filter-thumb"><img data-img="${escapeHtml(f.id)}" alt="Prévia do filtro ${escapeHtml(f.name)}"></div><span>${escapeHtml(f.name)}</span></div>`).join('');
  return header('FERRAMENTAS','Testar filtros','Experimente os filtros de cada cliente sem sair da sua conta de administrador.')+
    `<div class="card admin-test-card">
      <div class="admin-test-heading"><span class="admin-test-symbol">◉</span><div><h2>Prévia do cliente</h2><p class="muted">Escolha empresa e categoria para abrir a mesma câmera usada pelos funcionários.</p></div></div>
      <div class="admin-test-selection">${companyField}${categoryField}</div>
      <div class="admin-test-summary"><div><strong>${entries.length}</strong> ${entries.length===1?'filtro disponível':'filtros disponíveis'}${company?' • '+escapeHtml(company.name):''}</div>
        ${category?'<button type="button" class="btn btn-primary" data-act="start-admin-test">◉ Abrir câmera para testar</button>':'<button type="button" class="btn btn-primary" disabled>◉ Abrir câmera para testar</button>'}
      </div>
      ${thumbs?`<div class="admin-test-filter-thumbs" aria-label="Filtros nesta categoria">${thumbs}</div>`:'<p class="muted admin-test-empty">Sem filtros ativos nesta categoria. Cadastre um PNG em Filtros PNG e volte para testar.</p>'}
      <p class="admin-test-explanation">Fotografe, importe imagens da galeria, alterne filtros e gere o resultado em Stories ou Feed. Você permanece conectado como administrador, sem alterar cadastros.</p>
    </div>`;
}
function finance(){const pending=app.invoices.filter(x=>x.status==='pending'),paid=app.invoices.filter(x=>x.status==='paid'),late=pending.filter(x=>x.due_date<today());return header('COBRANÇAS','Financeiro','Mensalidades sincronizadas com os clientes e cobranças manuais; sem integração bancária.',button('Nova cobrança','add-invoice'))+`<div class="stats">${stat('A receber',brl(pending.reduce((s,x)=>s+Number(x.amount),0)),pending.length+' cobranças abertas')}${stat('Recebido',brl(paid.reduce((s,x)=>s+Number(x.amount),0)),paid.length+' pagamentos registrados')}${stat('Atrasado',brl(late.reduce((s,x)=>s+Number(x.amount),0)),late.length+' cobranças vencidas')}${stat('Empresas',app.companies.length,'Clientes cadastrados')}</div><div class="card">${table(['CLIENTE','TIPO','VENCIMENTO','VALOR','STATUS','AÇÕES'],app.invoices.map(x=>`<tr><td><b>${escapeHtml(companyName(x.company_id))}</b></td><td>${x.origin==='monthly'?'Mensalidade':'Manual'}</td><td>${sensitiveValue(dateBR(x.due_date))}</td><td>${sensitiveValue(brl(x.amount))}</td><td>${badge(dueStatus(x))}</td><td><div class="actions">${action('toggle-paid',x.id,x.status==='paid'?'Reabrir':'Marcar pago')}${x.origin==='monthly'?action('edit-client',x.company_id,'Editar mensalidade'):action('edit-invoice',x.id,'Editar')+action('remove-invoice',x.id,'Excluir','danger')}</div></td></tr>`).join(''))}</div>`}
function settings(){const branding=app.settings.branding||{};return header('PERSONALIZAÇÃO','Configurações','Altere o nome da plataforma e o WhatsApp de suporte.')+`<div class="card"><form id="settingsForm" class="form">${field('appName','Nome da plataforma',branding.appName||'Filtros Studio')}${field('supportWhatsapp','WhatsApp de suporte',branding.supportWhatsapp||'', 'tel',false)}<p class="settings-support-hint">Informe o DDD e o número do suporte. Esse contato aparecerá automaticamente para todos os clientes com acesso pausado. Exemplo: (44) 99999-9999. Não é necessário editar cada cliente.</p><button type="submit" class="btn btn-primary">Salvar configurações</button></form><p class="note">O limite de 100 clientes é aplicado pelo banco. As senhas ficam no Supabase Auth e os PNGs em um armazenamento privado.</p></div>
  <div class="card"><div class="toolbar"><div><h2>Segurança da conta administradora</h2><p class="muted">Altere sua própria senha sem receber e-mails. A mudança vale para o login ADM e para o e-mail desta conta.</p></div><button type="button" class="btn" data-act="admin-change-password">Alterar minha senha</button></div></div>`}
function clientCategories(){
  return `<section class="client-home">
    <div class="client-home-heading">
      <div class="client-home-heading-copy">
        <h1>Bem-vindo!</h1>
        <p>Escolha uma categoria, selecione seu filtro e crie fotos para suas redes sociais.</p><button class="client-refresh-filters" type="button" data-act="client-refresh-filters">↻ Atualizar filtros</button>
      </div>
    </div>
    <div class="client-category-grid">${app.categories.map(c=>{
      const count=app.filters.filter(f=>f.category_id===c.id&&f.active).length;
      return `<button type="button" data-act="open-category" data-id="${escapeHtml(c.id)}" class="client-category-item">
        <span class="client-category-name">${escapeHtml(c.name)}</span>
        <small class="client-category-count">${count} ${count===1?'filtro disponível':'filtros disponíveis'}</small>
        <span class="client-category-arrow" aria-hidden="true">›</span>
      </button>`;
    }).join('')||'<p class="client-empty">Nenhuma categoria disponível por enquanto. Fale com o administrador.</p>'}</div>
  </section>`;
}
// Formatos suportados. Os PNGs antigos não precisam de alteração no banco.
const FILTER_FORMATS=Object.freeze({
  story:Object.freeze({id:'story',width:1080,height:1920,ratio:'9 / 16',label:'Stories · 1080 × 1920'}),
  feed:Object.freeze({id:'feed',width:1080,height:1350,ratio:'4 / 5',label:'Feed · 1080 × 1350'})
});
function detectFilterFormat(width,height){
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)return null;
  const ratio=width/height;
  if(Math.abs(ratio-4/5)<.002)return FILTER_FORMATS.feed;
  if(Math.abs(ratio-9/16)<.002)return FILTER_FORMATS.story;
  return null;
}
function filterFormatOrLegacy(width,height){
  // Conteúdo antigo fora das duas proporções continua se comportando como Stories.
  return detectFilterFormat(width,height)||FILTER_FORMATS.story;
}
function applyCameraFilterFormat(format){
  const frame=document.querySelector('.client-app.is-camera .client-viewfinder');
  if(frame)frame.dataset.filterFormat=format.id;
}

function cameraView(){
  const fromGallery=Boolean(app.galleryPhoto);
  return `<section class="client-camera-screen">
    <div class="fs-camera-brand" aria-label="Filtros Studio — Filtros personalizados">
      <img src="./assets/filtros-studio-mark.svg" alt="" decoding="async">
      <span><strong>Filtros Studio</strong><small>FILTROS PERSONALIZADOS</small></span>
    </div>
    <div class="client-viewfinder-wrap">
      <div class="camera-frame client-viewfinder" data-filter-format="story">
        
        ${fromGallery
          ? `<img id="galleryBase" class="client-gallery-image" src="${escapeHtml(app.galleryPhoto.url)}" alt="Foto escolhida na galeria, recortada ao centro em formato Stories">`
          : '<video id="cameraVideo" autoplay playsinline muted></video>'}
        <img class="hidden" id="cameraOverlay" alt="Filtro sobre a foto">
        <nav class="client-numbered-filter-rail" aria-label="Escolher filtro por número">
          ${app.filters.filter(f=>f.category_id===app.selectedCategory&&f.active).map((f,i)=>`<button type="button" class="client-filter-choice client-numbered-filter ${app.selectedFilter===f.id?'active':''}" data-act="choose-filter" data-id="${escapeHtml(f.id)}" aria-label="Filtro ${i+1}: ${escapeHtml(f.name)}" title="${escapeHtml(f.name)}" aria-pressed="${app.selectedFilter===f.id}">${i+1}</button>`).join('')||'<span class="client-numbered-empty">Sem filtros</span>'}
        </nav>
        ${fromGallery?'<button type="button" class="client-gallery-back" data-act="use-camera" aria-label="Voltar à câmera sem a foto importada"><span aria-hidden="true">←</span> Voltar à câmera</button>':''}
        ${fromGallery?'<span class="client-gallery-indicator">FOTO DA GALERIA</span>':''}
      </div>
    </div>
    <div class="client-photo-controls">
      <button type="button" data-act="back-categories" class="client-control-secondary" aria-label="Voltar às categorias" title="Voltar às categorias"><span class="client-control-icon" aria-hidden="true">←</span><small>Voltar</small></button>
      <button type="button" data-act="capture" class="client-shutter" aria-label="${fromGallery?'Enquadrar foto importada':'Fotografar e enquadrar'}" title="${fromGallery?'Enquadrar foto':'Fotografar'}"><span></span></button>
      <button type="button" data-act="pick-gallery" class="client-control-secondary" aria-label="Escolher foto da galeria" title="Escolher foto da galeria"><span class="client-control-icon" aria-hidden="true"><svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.5"/><path d="m3 17 5.8-5.8 4.1 4.1 2.4-2.4L21 18"/></svg></span><small>Galeria</small></button>
      <input id="galleryPhotoInput" class="client-gallery-file-input" type="file" accept="image/*,.heic,.heif" aria-label="Escolher foto da galeria" tabindex="-1">
    </div>
    ${fromGallery?`<button type="button" class="client-gallery-finish" data-act="finish-gallery" aria-label="Ajustar o enquadramento da foto com filtro">
      <span class="client-gallery-finish-icon" aria-hidden="true">✓</span>
      <span class="client-gallery-finish-copy"><strong>Ajustar foto</strong><small>Enquadrar com o filtro selecionado</small></span>
      <span class="client-gallery-finish-arrow" aria-hidden="true">›</span>
    </button>`:''}
    ${studioCredits('client-camera-credits')}
  </section>`;
}

// Enquadramento DEPOIS da captura. A moldura fica estática e nunca é recortada.
function clearFramingDraft(){
  const draft=app.framingDraft;
  if(draft?.ownsSourceUrl&&draft.sourceUrl)URL.revokeObjectURL(draft.sourceUrl);
  app.framingDraft=null;
}
function framingView(){
  const d=app.framingDraft;
  if(!d)return '<p>Foto indisponível.</p>';
  return `<section class="fs-framing-screen" aria-label="Enquadrar foto">
    <header class="fs-frame-top">
      <button type="button" data-act="framing-back" class="fs-frame-back">← Voltar</button>
      <strong>Enquadrar foto</strong>
      <button type="button" data-act="framing-finish" class="fs-frame-done">Concluir</button>
    </header>
    <div class="fs-frame-workspace">
      <div class="fs-frame-stage" id="framingStage" data-format="${d.format.id}" style="--photo-ratio:${d.format.width} / ${d.format.height}">
        <img id="framingSource" class="fs-frame-source" src="${escapeHtml(d.sourceUrl)}" alt="Foto para ajustar" draggable="false">
        <img class="fs-frame-overlay" src="${escapeHtml(d.overlayUrl)}" alt="Moldura PNG aplicada" draggable="false">
      </div>
      <p class="fs-frame-hint">Arraste para posicionar · Dois dedos para dar zoom${d.smartTemplate?' · Dois toques no texto para editar':''}</p>
    </div>
  </section>`;
}
function clampFramingDraft(d){
  d.zoom=Math.max(1,Math.min(3,Number(d.zoom)||1));
  const cover=Math.max(d.format.width/d.sourceWidth,d.format.height/d.sourceHeight);
  const scaledW=d.sourceWidth*cover*d.zoom/d.format.width;
  const scaledH=d.sourceHeight*cover*d.zoom/d.format.height;
  const maxX=Math.max(0,(scaledW-1)/2),maxY=Math.max(0,(scaledH-1)/2);
  d.dx=Math.max(-maxX,Math.min(maxX,Number(d.dx)||0));
  d.dy=Math.max(-maxY,Math.min(maxY,Number(d.dy)||0));
}
function syncFramingPreview(){
  const d=app.framingDraft,stage=$('framingStage'),source=$('framingSource');
  if(!d||!stage||!source)return;
  clampFramingDraft(d);
  const cover=Math.max(d.format.width/d.sourceWidth,d.format.height/d.sourceHeight);
  source.style.width=(100*d.sourceWidth*cover*d.zoom/d.format.width)+'%';
  source.style.height=(100*d.sourceHeight*cover*d.zoom/d.format.height)+'%';
  source.style.transform=`translate(calc(-50% + ${d.dx*stage.clientWidth}px),calc(-50% + ${d.dy*stage.clientHeight}px))`;
}
function framingGestureSnapshot(d){
  const points=[...d.pointers.values()].slice(0,2);
  if(!points.length){d.gesture=null;return;}
  const center={x:points.reduce((v,p)=>v+p.x,0)/points.length,
    y:points.reduce((v,p)=>v+p.y,0)/points.length};
  d.gesture={center,zoom:d.zoom,dx:d.dx,dy:d.dy,
    distance:points.length===2?Math.hypot(points[0].x-points[1].x,points[0].y-points[1].y):1};
}
function framingPointerDown(event){
  if(app.page!=='framing'||app.framingDraft?.saving)return;
  const stage=event.target.closest?.('#framingStage');
  if(!stage)return;
  const d=app.framingDraft;
  d.pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
  framingGestureSnapshot(d);
  try{stage.setPointerCapture(event.pointerId);}catch(_){}
  event.preventDefault();
}
function framingPointerMove(event){
  const d=app.framingDraft;
  if(app.page!=='framing'||!d?.pointers.has(event.pointerId)||!d.gesture)return;
  d.pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
  const points=[...d.pointers.values()].slice(0,2);
  const center={x:points.reduce((v,p)=>v+p.x,0)/points.length,
    y:points.reduce((v,p)=>v+p.y,0)/points.length};
  const stage=$('framingStage');if(!stage)return;
  const g=d.gesture;
  d.zoom=points.length===2?g.zoom*Math.hypot(points[0].x-points[1].x,points[0].y-points[1].y)/Math.max(1,g.distance):g.zoom;
  d.dx=g.dx+(center.x-g.center.x)/Math.max(1,stage.clientWidth);
  d.dy=g.dy+(center.y-g.center.y)/Math.max(1,stage.clientHeight);
  syncFramingPreview();
  event.preventDefault();
}
function framingPointerEnd(event){
  const d=app.framingDraft;
  if(!d?.pointers.has(event.pointerId))return;
  d.pointers.delete(event.pointerId);
  framingGestureSnapshot(d);
}
function cancelPhotoFraming(){
  clearFramingDraft();
  app.page='camera';
  render();window.scrollTo(0,0);
}
async function finishPhotoFraming(){
  const d=app.framingDraft;
  if(!d||d.saving)return;
  d.saving=true;
  const button=document.querySelector('[data-act="framing-finish"]');
  if(button){button.disabled=true;button.textContent='Preparando…';}
  try{
    const source=new Image(),overlay=new Image();
    const load=(img,url)=>new Promise((resolve,reject)=>{
      img.onload=resolve;
      img.onerror=()=>reject(Error('Não foi possível carregar a fotografia.'));
      img.src=url;
      if(img.complete&&img.naturalWidth)resolve();
    });
    await Promise.all([load(source,d.sourceUrl),load(overlay,d.overlayUrl)]);
    const canvas=document.createElement('canvas');
    canvas.width=d.format.width;canvas.height=d.format.height;
    const ctx=canvas.getContext('2d');
    if(!ctx)throw Error('Não foi possível preparar sua foto.');
    clampFramingDraft(d);
    drawFramedSource(ctx,source,canvas.width,canvas.height,d);
    ctx.drawImage(overlay,0,0,canvas.width,canvas.height);
    app.smartStage?.flush();
    if(d.smartTemplate){await loadSmartFonts(d.smartTemplate);drawSmartLayers(ctx,d.smartTemplate);}
    const blob=await new Promise((resolve,reject)=>
      canvas.toBlob(b=>b?resolve(b):reject(Error('Não foi possível gerar a imagem.')),'image/png'));
    const name='filtros-studio-'+Date.now()+'.png';
    clearCapturedPhoto();
    app.captureData={blob,file:new File([blob],name,{type:'image/png'}),name,
      url:URL.createObjectURL(blob),width:canvas.width,height:canvas.height,format:d.format.id};
    app.page='preview';render();window.scrollTo(0,0);
  }catch(error){
    d.saving=false;
    if(button?.isConnected){button.disabled=false;button.textContent='Concluir';}
    toast(errorMessage(error));
  }
}

const PHOTO_TEXT_FONTS={
  // Alternativas livres inspiradas nos estilos de texto do Instagram.
  // Todas usam fontes web reais, não dependem das fontes instaladas no iPhone.
  modern:{label:'Modern',family:'Inter',css:'"Inter",Arial,sans-serif',canvas:'"Inter",Arial,sans-serif',weight:'700'},
  classic:{label:'Classic',family:'Playfair Display',css:'"Playfair Display",Georgia,serif',canvas:'"Playfair Display",Georgia,serif',weight:'700'},
  signature:{label:'Signature',family:'Great Vibes',css:'"Great Vibes",cursive',canvas:'"Great Vibes",cursive',weight:'400'},
  editor:{label:'Editor',family:'DM Mono',css:'"DM Mono",monospace',canvas:'"DM Mono",monospace',weight:'500'},
  minimal:{label:'Poster',family:'Anton',css:'"Anton",Impact,sans-serif',canvas:'"Anton",Impact,sans-serif',weight:'400'},
  rounded:{label:'Bubble',family:'Fredoka',css:'"Fredoka",sans-serif',canvas:'"Fredoka",sans-serif',weight:'700'},
  elegant:{label:'Elegant',family:'Bodoni Moda',css:'"Bodoni Moda",serif',canvas:'"Bodoni Moda",serif',weight:'700'},
  serif:{label:'Literature',family:'Libre Baskerville',css:'"Libre Baskerville",Georgia,serif',canvas:'"Libre Baskerville",Georgia,serif',weight:'700'},
  bold:{label:'Strong',family:'Barlow Condensed',css:'"Barlow Condensed",sans-serif',canvas:'"Barlow Condensed",sans-serif',weight:'800'},
  mono:{label:'Typewriter',family:'Special Elite',css:'"Special Elite",monospace',canvas:'"Special Elite",monospace',weight:'400'},
  handwritten:{label:'Meme',family:'Bangers',css:'"Bangers",cursive',canvas:'"Bangers",cursive',weight:'400'},
  condensed:{label:'Squeeze',family:'Oswald',css:'"Oswald",sans-serif',canvas:'"Oswald",sans-serif',weight:'700'},
  retro:{label:'Deco',family:'Abril Fatface',css:'"Abril Fatface",serif',canvas:'"Abril Fatface",serif',weight:'400'},
  soft:{label:'Directional',family:'Rajdhani',css:'"Rajdhani",sans-serif',canvas:'"Rajdhani",sans-serif',weight:'700'},
  fashion:{label:'Arcade',family:'Press Start 2P',css:'"Press Start 2P",monospace',canvas:'"Press Start 2P",monospace',weight:'400'}
};
const PHOTO_TEXT_COLORS=['#FFFFFF','#101828','#FFE16B','#FF4B68','#42C9FF','#1ADBA7','#B796FF'];
const PHOTO_TEXT_STYLES=['none','plain','shadow','dark','light','outline'];
const PHOTO_EFFECT_COLORS=['#000000','#FFFFFF','#FF3131','#0047FF','#14D600','#FFD12A','#FF892A','#8B30E8'];
function photoEffectColor(item){return /^#[0-9a-f]{6}$/i.test(item?.effectColor||'')?item.effectColor:'#000000';}

function photoTextFont(item){
  return PHOTO_TEXT_FONTS[item?.font]||PHOTO_TEXT_FONTS.modern;
}

function photoTextActive(){
  return app.photoEditor?.texts.find(item=>item.id===app.photoEditor.selectedId)||null;
}

function photoTextLayer(item){
  const font=photoTextFont(item);
  const color=item.style==='light'?'#121928':item.color;
  const size=(item.size/10.8).toFixed(3);
  const composing=app.photoEditor?.composing&&app.photoEditor?.selectedId===item.id;
  return `<div class="fs-edit-text fs-edit-text-${escapeHtml(item.style||'plain')} ${app.photoEditor?.selectedId===item.id?'selected':''} ${composing?'is-composing':''}"
    data-photo-text="${escapeHtml(item.id)}" role="button" tabindex="0"
    aria-label="Toque para editar, arraste para mover o texto ${escapeHtml(item.text||'novo')}"
    style="left:${(item.x*100).toFixed(2)}%;top:${(item.y*100).toFixed(2)}%;font-size:${size}cqw;
    font-family:${escapeHtml(font.css)};font-weight:${font.weight};color:${escapeHtml(color)};--effect-color:${escapeHtml(photoEffectColor(item))};--effect-soft:${escapeHtml(photoEffectColor(item))}a6;--effect-strong:${escapeHtml(photoEffectColor(item))}f2;--effect-band:${escapeHtml(photoEffectColor(item))}c7;
    transform:translate(-50%,-50%) rotate(${Number(item.rotation)||0}deg)">
    <span>${escapeHtml(item.text||'Seu texto').replace(/\n/g,'<br>')}</span>
    ${app.photoEditor?.selectedId===item.id&&!composing?'<span class="fs-canva-handle fs-canva-handle-scale" data-text-handle="scale" aria-label="Arraste para redimensionar"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 16 16 8M9 8h7v7M8 12v4h4"/></svg></span><span class="fs-canva-handle fs-canva-handle-rotate" data-text-handle="rotate" aria-label="Arraste para girar"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M20 11a8 8 0 1 0-2.3 6M20 5v6h-6"/></svg></span><button type="button" class="fs-canva-delete" data-act="text-delete" aria-label="Excluir texto selecionado" title="Excluir texto"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v6M14 11v6"/></svg></button>':''}
  </div>`;
}

function photoEditorView(){
  const photo=app.captureData, editor=app.photoEditor, active=photoTextActive();
  const fonts=Object.entries(PHOTO_TEXT_FONTS).map(([key,font])=>
    `<button type="button" class="fs-edit-font ${active?.font===key?'chosen':''}" data-act="text-font" data-id="${key}" ${active?'':'disabled'} style="font-family:${escapeHtml(font.css)};font-weight:${font.weight}">${font.label}</button>`
  ).join('');
  const styles=[['none','Sem sombra'],['plain','Sombra suave'],['shadow','Sombra forte'],['dark','Faixa escura'],['light','Faixa clara'],['outline','Contorno']].map(([key,label])=>
    `<button type="button" class="fs-edit-style fs-style-preview-card ${active?.style===key?'chosen':''}" style="--preview-text-color:${escapeHtml(active?.style==='light'?'#121928':(active?.color||'#ffffff'))};--effect-color:${escapeHtml(photoEffectColor(active))};--effect-soft:${escapeHtml(photoEffectColor(active))}a6;--effect-strong:${escapeHtml(photoEffectColor(active))}f2;--effect-band:${escapeHtml(photoEffectColor(active))}c7" data-act="text-style" data-id="${key}" ${active?'':'disabled'} aria-label="Aplicar ${label}" aria-pressed="${active?.style===key?'true':'false'}"><span class="fs-style-preview fs-style-preview--${key}" aria-hidden="true"><span>Aa</span></span><span class="fs-style-preview-label">${label}</span></button>`
  ).join('');
  const effectColors=PHOTO_EFFECT_COLORS.map(color=>`<button type="button" class="fs-effect-swatch ${active&&photoEffectColor(active)===color?'chosen':''}" data-act="text-effect-color" data-id="${color}" aria-label="Cor do efeito ${color}" aria-pressed="${active&&photoEffectColor(active)===color}" style="--swatch:${color}"></button>`).join('');
  const colors=PHOTO_TEXT_COLORS.map(color=>
    `<button type="button" class="fs-edit-color ${active?.color===color?'chosen':''}" data-act="text-color" data-id="${color}"
      aria-label="Cor ${color}" ${active?'':'disabled'} style="--swatch:${color}"></button>`
  ).join('');
  return `<section class="fs-photo-editor" aria-label="Editor de texto para foto">
    <header class="fs-edit-top">
      <button type="button" data-act="text-cancel" class="fs-edit-top-back">← <span>Voltar</span></button>
      <span class="fs-edit-top-title">Texto</span>
      <button type="button" data-act="text-finish" class="fs-edit-top-done">Salvar imagem</button>
    </header>
     <div class="fs-edit-workspace">
      <div class="fs-edit-stage" id="photoTextStage" data-format="${photo.format||'story'}" style="--photo-ratio:${photo.width||1080} / ${photo.height||1920};--editor-ratio:${(photo.width||1080)/(photo.height||1920)};--photo-height:${photo.height||1920}">
        <img class="fs-edit-base" src="${escapeHtml(photo.baseUrl||photo.url)}" alt="Foto com o filtro original" draggable="false">
        <div class="fs-edit-layers" id="photoTextLayers">${editor.texts.map(photoTextLayer).join('')}</div>
        ${editor.addTextPoint&&!editor.composing?`<button type="button" class="fs-edit-add-here" data-act="text-add-here" style="left:${(editor.addTextPoint.x*100).toFixed(2)}%;top:${(editor.addTextPoint.y*100).toFixed(2)}%" aria-label="Adicionar novo texto" title="Adicionar novo texto"><span aria-hidden="true">+</span><span class="fs-edit-add-label">Novo texto</span></button>`:''}
        
        <span class="fs-edit-text-measure" id="photoTextMeasure" aria-hidden="true"></span>
        <textarea class="fs-edit-inline-input hidden" id="photoTextInput" rows="1" maxlength="220"
          placeholder="Digite seu texto" aria-label="Editar texto diretamente na foto"
          autocomplete="off" autocapitalize="sentences" enterkeyhint="done" spellcheck="true"></textarea>
        <button type="button" class="fs-edit-confirm hidden" id="photoTextConfirm" data-act="text-confirm" aria-label="Confirmar texto" title="Confirmar texto">✓</button>
      </div>
    </div>
    <div class="fs-edit-panel fs-simple-panel ${editor.texts.some(item=>item.text.trim())?'':'fs-simple-empty'}" aria-label="Ferramentas de texto">
      ${editor.texts.some(item=>item.text.trim())?`
      <div class="fs-simple-tools" role="group" aria-label="Ferramentas de edição">
        <button type="button" class="fs-simple-tool ${editor.tool==='font'?'chosen':''}" data-act="text-tool" data-id="font" ${active?'':'disabled'} aria-pressed="${editor.tool==='font'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 19h16M6 16l6-12 6 12M8 12h8"/></svg><span>Fontes</span></button>
        <button type="button" class="fs-simple-tool ${editor.tool==='color'?'chosen':''}" data-act="text-tool" data-id="color" ${active?'':'disabled'} aria-pressed="${editor.tool==='color'}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3c-2.8 4.1-6 7.7-6 11a6 6 0 0 0 12 0c0-3.3-3.2-6.9-6-11Z"/><path d="M9 15a3 3 0 0 0 3 3"/></svg><span>Cor</span>
        </button>
        <button type="button" class="fs-simple-tool ${editor.tool==='style'?'chosen':''}" data-act="text-tool" data-id="style" ${active?'':'disabled'} aria-pressed="${editor.tool==='style'}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 1.5 5.5L19 10l-5.5 1.5L12 17l-1.5-5.5L5 10l5.5-1.5L12 3ZM19 17l.6 1.4L21 19l-1.4.6L19 21l-.6-1.4L17 19l1.4-.6L19 17Z"/></svg><span>Estilos</span>
        </button>
      </div>
      ${editor.tool==='text'?`<div class="fs-simple-text-panel fs-simple-options" role="group" aria-label="Ações do texto">
        <button type="button" class="fs-simple-option-button" data-act="text-edit" ${active?'':'disabled'}>Editar texto</button>
        <button type="button" class="fs-simple-option-button fs-simple-remove-button" data-act="text-delete" ${active?'':'disabled'}>Apagar texto</button>
      </div>`:''}
      ${editor.tool==='color'?`<div class="fs-simple-color-options fs-simple-options">
        <div class="fs-edit-colors" id="photoTextColors" aria-label="Escolha a cor">${colors}</div>
        <button type="button" class="fs-edit-eyedropper" data-act="text-eyedropper" aria-label="Conta-gotas: escolher cor da foto ou moldura" title="Conta-gotas" ${active?'':'disabled'}>
          <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="m15 5 4 4M14.2 6.2l3.6 3.6M8 13l8-8a2.4 2.4 0 0 1 3.4 3.4l-8 8-4.5 1 1.1-4.4Z"/>
            <path d="M6 18.5 4 20h4"/>
          </svg>
        </button>
      </div>`:''}
      ${editor.tool==='font'?`<div class="fs-simple-style-panel fs-simple-options"><div class="fs-edit-fonts" id="photoTextFonts" aria-label="Escolha a fonte">${fonts}</div></div>`:''}
      ${editor.tool==='style'?`<div class="fs-simple-style-panel fs-simple-options">
        <div class="fs-effect-header"><span>Estilos do texto</span><span>Cor do efeito</span></div><div class="fs-edit-styles fs-simple-style-options" id="photoTextStyles" aria-label="Escolha o efeito">${styles}</div><div class="fs-effect-colors" aria-label="Escolha a cor da sombra, faixa ou contorno">${effectColors}<label class="fs-effect-custom" title="Escolher outra cor"><input type="color" id="photoEffectCustom" value="${escapeHtml(photoEffectColor(active))}" aria-label="Cor personalizada do efeito"><span>◉</span></label></div>
      </div>`:''}
      <p class="fs-edit-hint">Toque duas vezes para editar</p>
      `:''}
    </div>
    ${photoEyedropperView()}
  </section>`;
}

function photoEyedropperView(){
  const pick=app.photoEditor?.eyedropper;
  if(!pick)return '';
  const photo=app.captureData;
  return `<div class="fs-eye-overlay" role="dialog" aria-modal="true" aria-label="Escolher cor da imagem">
    <header class="fs-eye-header">
      <button type="button" data-act="eye-cancel">Cancelar</button>
      <strong>Conta-gotas</strong>
      <button type="button" class="fs-eye-confirm" data-act="eye-use-color" ${pick.loading?'disabled':''}>Usar cor</button>
    </header>
    <p class="fs-eye-instruction">Toque na foto ou na moldura para escolher a cor.</p>
    <div class="fs-eye-workspace">
      <div id="eyeSampleStage" class="fs-eye-stage" style="--photo-ratio:${photo.width||1080} / ${photo.height||1920}">
        <img src="${escapeHtml(photo.baseUrl||photo.url)}" draggable="false" alt="Foto e moldura para selecionar uma cor">
        <span id="eyeSampleMarker" class="fs-eye-marker" style="left:${pick.x*100}%;top:${pick.y*100}%;--picked-color:${pick.color}" aria-hidden="true"></span>
      </div>
    </div>
    <div class="fs-eye-selected"><span id="eyeSelectedSwatch" class="fs-eye-selected-swatch" style="background:${pick.color}"></span>
      <span id="eyeSelectedHex">${pick.color}</span>
    </div>
  </div>`;
}
function photoEyedropperSamplePoint(colorContext,x,y){
  const width=colorContext.canvas.width,height=colorContext.canvas.height;
  const ix=Math.max(0,Math.min(width-1,Math.floor(x*width)));
  const iy=Math.max(0,Math.min(height-1,Math.floor(y*height)));
  const rgba=colorContext.getImageData(ix,iy,1,1).data;
  return '#'+[rgba[0],rgba[1],rgba[2]].map(v=>v.toString(16).padStart(2,'0')).join('').toUpperCase();
}
async function openPhotoEyedropper(){
  const editor=app.photoEditor,active=photoTextActive(),photo=app.captureData;
  if(app.page!=='editor'||!editor||!active||!photo)return;
  if(editor.composing)photoTextComposeDone();
  if(editor.eyedropper)return;
  const selectedId=active.id;
  try{
    const img=new Image();
    const src=photo.baseUrl||photo.url;
    await new Promise((resolve,reject)=>{
      img.onload=resolve;
      img.onerror=()=>reject(Error('Não foi possível abrir a imagem para selecionar cores.'));
      img.src=src;
      if(img.complete&&img.naturalWidth)resolve();
    });
    if(app.page!=='editor'||!app.photoEditor||photoTextActive()?.id!==selectedId)return;
    const canvas=document.createElement('canvas');
    canvas.width=photo.width||img.naturalWidth;
    canvas.height=photo.height||img.naturalHeight;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    if(!ctx)throw Error('Este navegador não conseguiu abrir o conta-gotas.');
    ctx.drawImage(img,0,0,canvas.width,canvas.height);
    editor.eyedropper={ctx,x:.5,y:.5,color:photoEyedropperSamplePoint(ctx,.5,.5),selectedId,
      pointerId:null,loading:false};
    render();
  }catch(error){toast(errorMessage(error));}
}
function photoEyedropperSample(event){
  const pick=app.photoEditor?.eyedropper,stage=$('eyeSampleStage');
  if(!pick||!stage)return;
  const rect=stage.getBoundingClientRect();
  if(!rect.width||!rect.height)return;
  const x=Math.max(0,Math.min(1,(event.clientX-rect.left)/rect.width));
  const y=Math.max(0,Math.min(1,(event.clientY-rect.top)/rect.height));
  pick.x=x;pick.y=y;
  try{pick.color=photoEyedropperSamplePoint(pick.ctx,x,y);}
  catch(error){toast('Não foi possível ler a cor deste ponto.');return;}
  const marker=$('eyeSampleMarker');
  if(marker){
    marker.style.left=(x*100)+'%';
    marker.style.top=(y*100)+'%';
    marker.style.setProperty('--picked-color',pick.color);
  }
  const swatch=$('eyeSelectedSwatch'),hex=$('eyeSelectedHex');
  if(swatch)swatch.style.backgroundColor=pick.color;
  if(hex)hex.textContent=pick.color;
}
function photoEyedropperPointerDown(event){
  if(app.page!=='editor'||!app.photoEditor?.eyedropper)return;
  const stage=event.target.closest?.('#eyeSampleStage');
  if(!stage)return;
  app.photoEditor.eyedropper.pointerId=event.pointerId;
  try{stage.setPointerCapture(event.pointerId);}catch(_){}
  photoEyedropperSample(event);
  event.preventDefault();
}
function photoEyedropperPointerMove(event){
  const pick=app.photoEditor?.eyedropper;
  if(app.page!=='editor'||!pick||pick.pointerId!==event.pointerId)return;
  photoEyedropperSample(event);
  event.preventDefault();
}
function photoEyedropperPointerUp(event){
  const pick=app.photoEditor?.eyedropper;
  if(pick&&pick.pointerId===event.pointerId)pick.pointerId=null;
}
function cancelPhotoEyedropper(){
  if(app.photoEditor?.eyedropper)app.photoEditor.eyedropper=null;
  if(app.page==='editor')render();
}
function usePhotoEyedropperColor(){
  const editor=app.photoEditor,pick=editor?.eyedropper;
  if(!pick)return;
  const selected=editor.texts.find(item=>item.id===pick.selectedId);
  if(selected){
    selected.color=pick.color;
    if(selected.style==='light')selected.style='plain'; // Estilo claro força texto preto.
    editor.selectedId=selected.id;
  }
  editor.eyedropper=null;
  render();
}
function photoTextOpen(){
  if(!app.captureData)return;
  const photo=app.captureData;
  if(!photo.baseBlob){photo.baseBlob=photo.blob;photo.baseUrl=photo.url;}
  const texts=(photo.texts||[]).map(item=>({...item}));
  app.photoEditor={texts,selectedId:texts.at(-1)?.id||null,composing:false,drag:null,saving:false,eyedropper:null,tool:null};
  app.page='editor';
  render();
  // A ação ADICIONAR TEXTO abre diretamente o teclado no mesmo gesto do usuário.
  // Preserva os textos anteriores ao reabrir uma foto já editada.
  photoTextAdd();
}

function photoTextHideAddPrompt(editor){
  if(!editor)return;
  clearTimeout(editor.addTextTimer);
  editor.addTextTimer=null;
  editor.addTextPoint=null;
  document.querySelector('.fs-edit-add-here')?.remove();
}
function photoTextAdd(){
  const e=app.photoEditor;
  if(!e)return;
  const item={id:id(),text:'',x:.5,y:.48,size:80,font:'modern',color:'#FFFFFF',style:'plain',effectColor:'#000000',rotation:0};
  if(e.addTextPoint){item.x=e.addTextPoint.x;item.y=e.addTextPoint.y;}
  photoTextHideAddPrompt(e);
  e.texts.push(item);e.selectedId=item.id;e.tool=null;
  photoTextRefreshLayers();
  photoTextRefreshControls();
  photoTextComposeOpen();
}

function photoTextSyncPixels(){
  const editor=app.photoEditor,stage=$('photoTextStage');
  if(!editor||!stage)return;
  const width=stage.getBoundingClientRect().width;
  if(!width)return;
  const factor=width/1080;
  for(const item of editor.texts){
    const el=[...stage.querySelectorAll('[data-photo-text]')].find(x=>x.dataset.photoText===item.id);
    if(el)el.style.fontSize=(Math.max(1,Number(item.size)||92)*factor).toFixed(2)+'px';
  }
  photoTextSyncInline();
}

// A caixa de escrita acompanha o texto na foto; o teclado nunca depende de "Pronto".
function photoTextSyncInline(){
  const editor=app.photoEditor,stage=$('photoTextStage'),field=$('photoTextInput'),measure=$('photoTextMeasure');
  const item=photoTextActive();
  if(!stage||!field||!measure)return;
  if(!editor?.composing||!item){field.classList.add('hidden');$('photoTextConfirm')?.classList.add('hidden');return;}
  const width=stage.getBoundingClientRect().width;
  if(!width)return;
  const font=photoTextFont(item),size=Math.max(16,(Number(item.size)||80)*width/1080);
  const color=item.style==='light'?'#121928':item.color;
  const rotation=Number(item.rotation)||0;
  for(const el of [field,measure]){
    el.style.fontFamily=font.css;
    el.style.fontWeight=font.weight;
    el.style.fontSize=size.toFixed(2)+'px';
    el.style.lineHeight='1.18';
  }
  measure.textContent=item.text||'Digite seu texto';
  const measureRect=measure.getBoundingClientRect();
  field.style.left=(item.x*100).toFixed(2)+'%';
  field.style.top=(item.y*100).toFixed(2)+'%';
  field.style.transform='translate(-50%,-50%) rotate('+rotation+'deg)';
  field.style.color=color;
  field.style.width=Math.min(width*.87,Math.max(88,measureRect.width+8)).toFixed(2)+'px';
  field.style.height=Math.max(42,measureRect.height+6).toFixed(2)+'px';
  field.classList.toggle('fs-inline-dark',item.style==='dark');
  field.classList.toggle('fs-inline-light',item.style==='light');
  field.classList.toggle('fs-inline-outline',item.style==='outline');
  field.classList.toggle('fs-inline-shadow',item.style==='shadow');
  field.classList.toggle('fs-inline-none',item.style==='none');
  field.classList.remove('hidden');
  const confirm=$('photoTextConfirm');
  if(confirm){
    const fieldWidth=parseFloat(field.style.width)||88;
    const fieldHeight=parseFloat(field.style.height)||42;
    const centerX=item.x*width;
    const centerY=item.y*stage.getBoundingClientRect().height;
    const x=Math.max(23,Math.min(width-23,centerX+fieldWidth/2+19));
    const y=Math.max(23,Math.min(stage.getBoundingClientRect().height-23,centerY+fieldHeight/2));
    confirm.style.left=x+'px';confirm.style.top=y+'px';
    confirm.classList.remove('hidden');
  }
}

function photoTextRefreshLayers(){
  const host=$('photoTextLayers'),e=app.photoEditor;
  if(host&&e){
    host.innerHTML=e.texts.map(photoTextLayer).join('');
    photoTextSyncPixels();
  }
}

function photoTextRefreshControls(){
  const active=photoTextActive();
  const toolbar=document.querySelector('.fs-canva-toolbar');
  if(toolbar)toolbar.classList.toggle('hidden',!active||!!app.photoEditor?.composing);

  document.querySelectorAll('.fs-edit-font,.fs-edit-style,.fs-edit-color,.fs-effect-swatch').forEach(el=>{
    const chosen=!!active&&(el.dataset.id===active.font||el.dataset.id===active.style||el.dataset.id===active.color||(el.classList.contains('fs-effect-swatch')&&el.dataset.id===photoEffectColor(active)));
    el.classList.toggle('chosen',chosen);
    el.disabled=!active;
    el.setAttribute('aria-pressed',String(chosen));
  });
  document.querySelectorAll('[data-act="text-edit"],[data-act="text-delete"],[data-act="text-eyedropper"],[data-act="text-tool"],[data-act="text-smaller"],[data-act="text-larger"]').forEach(el=>el.disabled=!active);
  const custom=$('photoEffectCustom');if(custom&&active)custom.value=photoEffectColor(active);
  const slider=$('photoTextSize');if(slider&&active)slider.value=String(active.size);
}

function photoTextComposeOpen(){
  const editor=app.photoEditor,item=photoTextActive(),field=$('photoTextInput');
  if(!editor||!item||!field)return;
  editor.composing=true;
  photoTextHideAddPrompt(editor);
  field.value=item.text;
  photoTextRefreshLayers();
  photoTextSyncInline();
  try{field.focus({preventScroll:true});}catch(_){field.focus();}
  field.setSelectionRange(field.value.length,field.value.length);
}

// Ao perder o foco ou tocar fora, o texto permanece salvo no estado em memória.
function photoTextComposeDone({refresh=true}={}){
  const editor=app.photoEditor;
  if(!editor||!editor.composing)return;
  const selected=photoTextActive();
  editor.composing=false;
  const field=$('photoTextInput');
  field?.classList.add('hidden');
  $('photoTextConfirm')?.classList.add('hidden');
  field?.blur();
  if(selected&&!selected.text.trim()){
    editor.texts=editor.texts.filter(item=>item.id!==selected.id);
    editor.selectedId=editor.texts.at(-1)?.id||null;
    if(!editor.texts.length)editor.tool=null;
  }
  // A camada fica oculta durante a digitação; restaurá-la imediatamente
  // evita o texto desaparecer até um próximo toque quando refresh=false.
  if(!refresh){
    photoTextRefreshLayers();
    photoTextRefreshControls();
  }else render();
}

// Encerrar a digitação antes de tocar em ferramentas, outra frase ou na foto.
function photoTextOutsidePointerDown(event){
  if(app.page!=='editor'||!app.photoEditor?.composing)return;
  if(event.target.closest?.('#photoTextInput,#photoTextConfirm'))return;
  photoTextComposeDone({refresh:false});
}
function photoTextInputBlurred(event){
  if(event.target.id!=='photoTextInput'||!app.photoEditor?.composing)return;
  const editor=app.photoEditor;
  photoTextComposeDone({refresh:false});
  requestAnimationFrame(()=>{
    if(app.page==='editor'&&app.photoEditor===editor&&!editor.composing&&!editor.drag)render();
  });
}
function photoTextStageClicked(event){
  if(app.page!=='editor'||!app.photoEditor)return;
  if(!event.target.closest?.('#photoTextStage'))return;
  if(event.target.closest?.('[data-photo-text],#photoTextInput,#photoTextConfirm,[data-act="text-add-here"]'))return;
  const editor=app.photoEditor;
  if(editor.ignoreStageClick){editor.ignoreStageClick=false;return;}
  if(editor.composing)photoTextComposeDone({refresh:false});
  // Um toque livre oferece a opção de criar texto, sem adicioná-lo automaticamente.
  const stage=$('photoTextStage'),rect=stage?.getBoundingClientRect();
  if(!rect?.width||!rect?.height)return;
  editor.addTextPoint={x:Math.max(.08,Math.min(.92,(event.clientX-rect.left)/rect.width)),y:Math.max(.06,Math.min(.94,(event.clientY-rect.top)/rect.height))};
  editor.selectedId=null;editor.tool=null;
  clearTimeout(editor.addTextTimer);
  render();
  editor.addTextTimer=setTimeout(()=>{
    if(app.page!=='editor'||app.photoEditor!==editor)return;
    photoTextHideAddPrompt(editor);
  },1000);
}
function photoTextLayerKeydown(event){
  if(app.page!=='editor'||!['Enter',' '].includes(event.key))return;
  const layer=event.target.closest?.('[data-photo-text]');
  if(!layer||!app.photoEditor)return;
  const item=app.photoEditor.texts.find(text=>text.id===layer.dataset.photoText);
  if(!item)return;
  event.preventDefault();
  app.photoEditor.selectedId=item.id;
  photoTextRefreshLayers();
  photoTextComposeOpen();
}

function photoTextCancel(){
  if(!app.photoEditor)return;
  app.photoEditor=null;
  app.page='preview';render();
}

// Antes de aplicar ou exportar, a fonte web deve estar carregada de verdade.
async function loadPhotoTextFont(item){
  const font=photoTextFont(item);
  if(!document.fonts?.load)throw Error('Seu navegador não suporta o carregamento destas fontes.');
  const declaration=`${font.weight} 28px "${font.family}"`;
  const faces=await document.fonts.load(declaration,item.text||'Bom dia ÁÉÍÓÚ');
  if(!faces.some(face=>face.status==='loaded'))
    throw Error('Não foi possível carregar a fonte. Confira sua conexão e tente novamente.');
}
async function choosePhotoTextFont(value){
  const selected=photoTextActive();
  const font=PHOTO_TEXT_FONTS[value];
  if(!selected||!font)return;
  const selectedId=selected.id;
  const buttons=[...document.querySelectorAll('[data-act="text-font"]')];
  buttons.forEach(button=>button.disabled=true);
  try{
    await loadPhotoTextFont({...selected,font:value});
    if(app.page!=='editor'||photoTextActive()?.id!==selectedId)return;
    selected.font=value;
    photoTextRefreshLayers();photoTextRefreshControls();
  }catch(error){
    toast(errorMessage(error));
  }finally{
    if(app.page==='editor')photoTextRefreshControls();
  }
}
function photoTextChange(kind,value){
  const active=photoTextActive();
  if(!active)return;
  if(kind==='font'){void choosePhotoTextFont(value);return;}
  if(kind==='style'&&PHOTO_TEXT_STYLES.includes(value))active.style=value;
  if(kind==='color'&&PHOTO_TEXT_COLORS.includes(value))active.color=value;
  if(kind==='effect-color'&&/^#[0-9a-f]{6}$/i.test(value))active.effectColor=value;
  photoTextRefreshLayers();photoTextRefreshControls();
}

function photoTextInputChanged(event){
  if(app.page!=='editor'||!app.photoEditor)return;
  const active=photoTextActive();
  if(!active)return;
  if(event.target.id==='photoEffectCustom'){photoTextChange('effect-color',event.target.value);return;}
  if(event.target.id==='photoTextInput'){
    active.text=event.target.value.slice(0,220);
    // Não reconstruir o textarea: preserva cursor, seleção e teclado do iPhone.
    photoTextSyncInline();
  }else if(event.target.id==='photoTextSize'){
    active.size=Math.max(4,Math.min(600,Number(event.target.value)||4));
    photoTextRefreshLayers();
  }
}

// Gesto padronizado de mouse, caneta ou dois dedos. Atua somente no texto.
function photoTextGestureSnapshot(pointers){
  const pts=Array.from(pointers.values()).slice(0,2);
  const center={x:pts.reduce((sum,p)=>sum+p.x,0)/pts.length,
    y:pts.reduce((sum,p)=>sum+p.y,0)/pts.length};
  return {center,distance:pts.length===2?
    Math.hypot(pts[0].x-pts[1].x,pts[0].y-pts[1].y):1};
}
function photoTextGestureAngle(pointers){
  const pts=[...pointers.values()];
  if(pts.length<2)return 0;
  return Math.atan2(pts[1].y-pts[0].y,pts[1].x-pts[0].x)*180/Math.PI;
}
function photoTextGestureRebase(editor){
  const drag=editor?.drag;
  if(!drag)return;
  const item=editor.texts.find(text=>text.id===drag.id);
  if(!item||!drag.pointers.size){editor.drag=null;return;}
  const values=photoTextGestureSnapshot(drag.pointers);
  drag.start={...values,x:item.x,y:item.y,size:item.size,rotation:Number(item.rotation)||0,
    angle:drag.pointers.size>=2?photoTextGestureAngle(drag.pointers):null};
}

function photoTextGestureTransform(start,current,rect){
  const scale=start.distance===1?1:
    current.distance/Math.max(1,start.distance);
  return {
    x:Math.max(-.20,Math.min(1.20,start.x+(current.center.x-start.center.x)/Math.max(1,rect.width))),
    y:Math.max(-.20,Math.min(1.20,start.y+(current.center.y-start.center.y)/Math.max(1,rect.height))),
    size:Math.max(4,Math.min(600,Math.round(start.size*scale)))
  };
}
function photoTextPointerDown(event){
  const editor=app.photoEditor;
  if(app.page!=='editor'||!editor||editor.composing||editor.eyedropper||editor.saving)return;
  if(event.target.closest?.('[data-act="text-delete"]'))return;
  const stage=event.target.closest?.('#photoTextStage');
  if(!stage)return;
  const activeDrag=editor.drag;
  const handle=event.target.closest?.('[data-text-handle]')?.dataset.textHandle||null;
  let id=activeDrag?.id;
  if(!activeDrag){
    const el=event.target.closest?.('[data-photo-text]');
    if(!el)return;
    id=el.dataset.photoText;
    if(!editor.texts.some(item=>item.id===id))return;
    photoTextHideAddPrompt(editor);
    const wasSelected=editor.selectedId===id;
    editor.selectedId=id;
    editor.drag={id,pointers:new Map(),start:null,moved:false,multi:false,handle,wasSelected,
      initialX:event.clientX,initialY:event.clientY};
    photoTextRefreshControls();
  }
  if(editor.drag.pointers.size>=2)return;
  editor.drag.pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
  if(editor.drag.pointers.size>=2)editor.drag.multi=true;
  photoTextGestureRebase(editor);
  try{stage.setPointerCapture(event.pointerId);}catch(_){}
  event.preventDefault();
}
function photoTextPointerMove(event){
  const editor=app.photoEditor,drag=editor?.drag;
  if(app.page!=='editor'||!drag?.pointers.has(event.pointerId)||!drag.start)return;
  const stage=$('photoTextStage');
  const item=editor.texts.find(x=>x.id===drag.id);
  if(!stage||!item)return;
  drag.pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
  if(Math.hypot(event.clientX-drag.initialX,event.clientY-drag.initialY)>7)drag.moved=true;
  if(drag.pointers.size>=2)drag.moved=true;
  const values=photoTextGestureTransform(drag.start,photoTextGestureSnapshot(drag.pointers),
    stage.getBoundingClientRect());
  if(drag.pointers.size>=2&&drag.start.angle!==null){
    const delta=photoTextGestureAngle(drag.pointers)-drag.start.angle;
    values.rotation=Math.round((drag.start.rotation+((delta+540)%360-180))*10)/10;
  }
  if(drag.handle==='scale'){
    const dx=event.clientX-drag.initialX,dy=event.clientY-drag.initialY;
    const factor=Math.max(.2,1+(dx+dy)/Math.max(100,stage.getBoundingClientRect().width));
    values.size=Math.max(4,Math.min(600,Math.round(drag.start.size*factor)));
    values.x=drag.start.x;values.y=drag.start.y;
  }else if(drag.handle==='rotate'){
    const rect=stage.getBoundingClientRect();
    const cx=rect.left+drag.start.x*rect.width,cy=rect.top+drag.start.y*rect.height;
    const startAngle=Math.atan2(drag.initialY-cy,drag.initialX-cx);
    values.rotation=Math.round((drag.start.rotation+(Math.atan2(event.clientY-cy,event.clientX-cx)-startAngle)*180/Math.PI)*10)/10;
    values.x=drag.start.x;values.y=drag.start.y;
  }
  Object.assign(item,values);
  // Não recriar o DOM durante o gesto: mantém a captura do ponteiro no iOS.
  const el=[...stage.querySelectorAll('[data-photo-text]')].find(x=>x.dataset.photoText===item.id);
  if(el){
    el.style.left=(item.x*100).toFixed(2)+'%';
    el.style.top=(item.y*100).toFixed(2)+'%';
    el.style.fontSize=(item.size/1080*stage.getBoundingClientRect().width).toFixed(2)+'px';
    el.style.transform='translate(-50%,-50%) rotate('+(Number(item.rotation)||0)+'deg)';
  }
  event.preventDefault();
}
function photoTextPointerUp(event){
  const editor=app.photoEditor,drag=editor?.drag;
  if(app.page!=='editor'||!drag?.pointers.has(event.pointerId))return;
  drag.pointers.delete(event.pointerId);
  if(drag.pointers.size){
    photoTextGestureRebase(editor);
  }else{
    const tapped=!drag.moved&&!drag.multi&&event.type!=='pointercancel';
    editor.drag=null;
    // A captura de pointer pode redirecionar o click para o palco; não deselecionar após toque.
    editor.ignoreStageClick=true;
    setTimeout(()=>{if(app.photoEditor===editor)editor.ignoreStageClick=false;},0);
    photoTextRefreshLayers();
    photoTextRefreshControls();
    if(tapped&&!drag.handle&&drag.wasSelected)photoTextComposeOpen();
  }
}

function photoTextWrap(ctx,text,maxWidth){
  const lines=[];
  for(const paragraph of String(text||'').split('\n')){
    if(!paragraph){lines.push('');continue;}
    let line='';
    for(const word of paragraph.split(/\s+/)){
      const candidate=line?line+' '+word:word;
      if(ctx.measureText(candidate).width<=maxWidth){line=candidate;continue;}
      if(line){lines.push(line);line='';}
      let fragment='';
      for(const letter of word){
        if(fragment&&ctx.measureText(fragment+letter).width>maxWidth){lines.push(fragment);fragment='';}
        fragment+=letter;
      }
      line=fragment;
    }
    lines.push(line);
  }
  return lines.slice(0,12);
}

function photoTextDraw(ctx,item){
  if(!item.text?.trim())return;
  const font=photoTextFont(item),size=Number(item.size)||92;
  ctx.save();
  ctx.font=`${font.weight} ${size}px ${font.canvas}`;
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
  const lines=photoTextWrap(ctx,item.text,920);
  const step=size*1.22,pad=size*.26;
  const width=Math.min(1010,Math.max(...lines.map(line=>ctx.measureText(line).width),size)+pad*2);
  const height=lines.length*step+pad*2;
  const canvasWidth=ctx.canvas?.width||1080,canvasHeight=ctx.canvas?.height||1920;
  // Sem limitar o centro ao interior da foto: o Canvas recorta apenas a parte externa.
  // A posição gravada é exatamente a posição arrastada, inclusive junto às bordas.
  const x=item.x*canvasWidth;
  const y=item.y*canvasHeight;
  // Rotaciona o texto, suas sombras e sua faixa em conjunto no arquivo exportado.
  const transformed=typeof ctx.translate==='function';
  if(transformed){ctx.translate(x,y);ctx.rotate?.((Number(item.rotation)||0)*Math.PI/180);}
  const tx=transformed?0:x,ty=transformed?0:y;
  if(item.style==='dark'||item.style==='light'){
    ctx.beginPath();
    if(typeof ctx.roundRect==='function')ctx.roundRect(tx-width/2,ty-height/2,width,height,size*.22);
    else{
      const l=tx-width/2,t=ty-height/2,r=Math.min(size*.22,width/2,height/2);
      ctx.moveTo(l+r,t);ctx.lineTo(l+width-r,t);
      ctx.quadraticCurveTo(l+width,t,l+width,t+r);ctx.lineTo(l+width,t+height-r);
      ctx.quadraticCurveTo(l+width,t+height,l+width-r,t+height);
      ctx.lineTo(l+r,t+height);ctx.quadraticCurveTo(l,t+height,l,t+height-r);
      ctx.lineTo(l,t+r);ctx.quadraticCurveTo(l,t,l+r,t);ctx.closePath();
    }
    ctx.fillStyle=item.style==='dark'?photoEffectColor(item)+'c7':(item.effectColor?photoEffectColor(item)+'c7':'rgba(255,255,255,.92)');
    ctx.fill();
  }
  ctx.font=`${font.weight} ${size}px ${font.canvas}`;
  lines.forEach((line,index)=>{
    const ly=ty+(index-(lines.length-1)/2)*step;
    if(item.style==='outline'){
      ctx.strokeStyle=photoEffectColor(item);ctx.lineWidth=Math.max(5,size*.12);ctx.strokeText(line,tx,ly);
    }else if(item.style==='plain'||item.style==='shadow'){
      ctx.shadowColor=photoEffectColor(item)+(item.style==='shadow'?'f2':'a6');
      ctx.shadowBlur=size*(item.style==='shadow'?.32:.15);
      ctx.shadowOffsetY=size*(item.style==='shadow'?.09:.04);
    }
    ctx.fillStyle=item.style==='light'?'#121928':item.color;
    ctx.fillText(line,tx,ly);
    ctx.shadowColor='transparent';ctx.shadowBlur=0;ctx.shadowOffsetY=0;
  });
  ctx.restore();
}

async function photoTextFinish(){
  const editor=app.photoEditor,photo=app.captureData;
  if(!editor||!photo||editor.saving)return;
  if(editor.composing)photoTextComposeDone({refresh:false});
  editor.saving=true;
  const done=document.querySelector('[data-act="text-finish"]');
  if(done){done.disabled=true;done.textContent='Preparando...';}
  try{
    const image=new Image();
    image.src=photo.baseUrl||photo.url;
    await new Promise((resolve,reject)=>{
      if(image.complete&&image.naturalWidth){resolve();return;}
      image.onload=resolve;image.onerror=()=>reject(Error('Não foi possível abrir sua foto para editar.'));
    });
    const canvas=document.createElement('canvas');
    canvas.width=photo.width||image.naturalWidth||1080;
    canvas.height=photo.height||image.naturalHeight||1920;
    const ctx=canvas.getContext('2d');
    if(!ctx)throw Error('Não foi possível criar a foto editada.');
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    const texts=editor.texts.filter(item=>item.text.trim()).map(item=>({...item}));
    // Aguarda cada tipografia antes de renderizar no Canvas. Sem isso o Safari
    // pode salvar com uma fonte padrão diferente da escolhida na tela.
    for(const item of texts)await loadPhotoTextFont(item);
    for(const item of texts)photoTextDraw(ctx,item);
    const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Não foi possível salvar a edição.')),'image/png'));
    const oldUrl=photo.url;
    photo.blob=blob;
    photo.file=new File([blob],photo.name,{type:'image/png'});
    photo.url=URL.createObjectURL(blob);
    photo.texts=texts;
    if(oldUrl!==photo.baseUrl)URL.revokeObjectURL(oldUrl);
    app.photoEditor=null;app.page='preview';render();
    toast('Edição aplicada! A foto está pronta para salvar ou compartilhar.');
  }catch(error){
    editor.saving=false;
    if(done?.isConnected){done.disabled=false;done.textContent='Salvar edição';}
    toast(errorMessage(error));
  }
}

function previewView(){
  if(!app.captureData)return '<div class="client-empty">Não há fotografia disponível.</div>';
  return `<section class="fs-result-compact" aria-label="Foto pronta para compartilhar">
    <div class="fs-result-picture" style="--photo-ratio:${app.captureData.width||1080} / ${app.captureData.height||1920}">
      <img src="${escapeHtml(app.captureData.url)}" alt="Foto pronta com filtro aplicado"></div>
    <div class="fs-result-buttons">
      <button type="button" class="fs-result-save" data-act="photo-save"><span aria-hidden="true">↓</span> Salvar foto</button>
      <button type="button" class="fs-result-retry" data-act="photo-retake">↻ Nova foto</button>
    </div>
  </section>`;
}
function supportContactMarkup(){
  const phone=String(app.settings?.branding?.supportWhatsapp||'').trim();
  const digits=phone.replace(/\D/g,'');
  const waDigits=digits.length===10||digits.length===11?'55'+digits:digits;
  const valid=(waDigits.length===12||waDigits.length===13)&&waDigits.startsWith('55');
  const contact=phone?'<p class="support-phone"><span>WhatsApp do suporte</span><strong>'+escapeHtml(phone)+'</strong></p>':
    '<p class="muted support-not-configured">O número de suporte ainda não foi informado. Ele aparecerá aqui assim que o administrador o cadastrar.</p>';
  return contact+(valid?'<a class="btn btn-primary support-whatsapp-button" href="https://wa.me/'+waDigits+'?text='+encodeURIComponent('Olá! Gostaria de verificar a situação do acesso da minha empresa ao Filtros Studio.')+'" target="_blank" rel="noopener noreferrer">Falar com suporte pelo WhatsApp</a>':'');
}
function pausedClientView(){
  return '<div class="access-paused-layout">'+
    '<section class="card access-paused-card" role="status" aria-live="polite">'+
      '<div class="access-paused-brand"><span class="brand-mark fs-logo-mark"><img src="./assets/filtros-studio-mark.svg" alt="" aria-hidden="true"></span><strong>Filtros <small>STUDIO</small></strong></div>'+
      '<div class="access-paused-icon" aria-hidden="true">🔒</div>'+
      '<h1>Acesso temporariamente pausado</h1>'+
      '<p class="access-paused-description">O acesso aos filtros desta empresa está temporariamente indisponível. Para verificar sua situação e solicitar a regularização, entre em contato com nosso suporte.</p>'+
      supportContactMarkup()+
      '<div class="access-paused-actions">'+
        '<button type="button" class="btn" data-act="check-client-access">Verificar novamente</button>'+
        '<button type="button" class="btn access-paused-logout" data-act="logout">Sair da conta</button>'+
      '</div></section>'+studioCredits('studio-credits-auth')+'</div>';
}
function waiting(){return `<div class="auth-layout"><div class="card pending"><div class="brand"><span class="brand-mark fs-logo-mark"><img src="./assets/filtros-studio-mark.svg" alt="" aria-hidden="true"></span><span>Filtros Studio</span></div><h2>Conta aguardando ativação</h2><p class="muted">Seu cadastro existe, mas ainda não foi vinculado a uma empresa ou autorizado como administrador. Solicite a ativação ao responsável.</p>${supportContactMarkup()}<button class="btn" data-act="logout">Sair</button></div></div>`}
// Layout crítico embutido para evitar telas sem formatação em PWA/Safari
// quando um novo arquivo .css estiver ausente ou desatualizado em cache.
const PHOTO_EDITOR_INLINE_STYLES=`/* Filtros Studio · tela final compacta + editor mobile de texto
   Preserva PNG original; UI não altera a imagem até o usuário concluir. */

/* Resultado: sem título, legenda, blocos extras ou rolagem desnecessária. */
.client-app.is-preview .client-content{
  width:min(100%,490px)!important;
  padding:7px 17px 11px!important;
  justify-content:center;
  align-items:center;
}
.client-app.is-preview .client-preview-header{min-height:52px!important;padding:6px 17px!important}
.client-app.is-preview .studio-credits.client-footer{
  padding:7px 12px calc(8px + env(safe-area-inset-bottom,0px))!important;
}
.client-app.is-preview .fs-result-compact{
  width:100%;
  min-width:0;
  display:flex;
  flex-direction:column;
  align-items:center;
  gap:12px;
  margin:0 auto;
  padding:0;
}
.client-app.is-preview .fs-result-picture{
  width:min(70vw,298px,calc((100dvh - 430px)*0.5625));
  min-width:135px;
  aspect-ratio:9/16;
  background:#0b153b;
  overflow:hidden;
  border:1px solid rgba(255,255,255,.35);
  border-radius:16px;
  box-shadow:0 12px 29px rgba(0,5,58,.22);
}
.client-app.is-preview .fs-result-picture img{
  width:100%;height:100%;
  display:block;object-fit:cover;
}
.client-app.is-preview .fs-result-buttons{
  width:100%;display:grid;gap:9px;
}
.client-app.is-preview .fs-result-buttons button{
  appearance:none;
  border:1px solid #ffffffd9;
  background:#fff;
  color:#001893;
  border-radius:14px;
  font-family:inherit;
  font-weight:790;
  font-size:13px;
  min-height:48px;
  display:flex;align-items:center;justify-content:center;gap:8px;
  cursor:pointer;
  -webkit-tap-highlight-color:transparent;
  transition:transform .15s,filter .15s;
}
.client-app.is-preview .fs-result-buttons button:active{transform:scale(.985)}
.client-app.is-preview .fs-result-buttons button:focus-visible{outline:3px solid #d0defe;outline-offset:2px}
.client-app.is-preview .fs-result-buttons button span{font-size:21px;font-weight:600;line-height:1}
.client-app.is-preview .fs-result-buttons .fs-result-premium{
  min-height:53px;
  position:relative;
  overflow:hidden;
  border:1px solid #f7f0ff;
  color:#fff;
  background:linear-gradient(110deg,#6051ed 0%,#413cc5 44%,#6d49e9 100%);
  box-shadow:0 5px 17px rgba(20,7,94,.25), inset 0 1px rgba(255,255,255,.35);
  font-size:15px;letter-spacing:.15px;
}
.client-app.is-preview .fs-result-premium::before{
  content:"";position:absolute;inset:0;
  background:linear-gradient(115deg,transparent 28%,rgba(255,255,255,.11) 42%,transparent 58%);
  pointer-events:none;
}
.client-app.is-preview .fs-result-premium span{font-size:19px!important}
.client-app.is-preview .fs-result-save{min-height:50px}
.client-app.is-preview .fs-result-social{display:grid;grid-template-columns:1fr 1fr;gap:9px}
.client-app.is-preview .fs-result-social button{font-size:12px;min-width:0;padding:8px 7px;text-align:center}
.client-app.is-preview .fs-result-buttons .fs-result-retry{
  min-height:42px;
  background:rgba(255,255,255,.12);
  border:1px solid rgba(255,255,255,.35);
  color:#fff;
  font-size:12px;
}
@media(max-height:720px){
  .client-app.is-preview .fs-result-compact{gap:8px}
  .client-app.is-preview .fs-result-buttons{gap:6px}
  .client-app.is-preview .fs-result-buttons button{min-height:42px}
  .client-app.is-preview .fs-result-buttons .fs-result-premium{min-height:46px}
  .client-app.is-preview .fs-result-picture{width:min(62vw,225px,calc((100dvh - 398px)*0.5625))}
  .client-app.is-preview .studio-credits.client-footer{padding-top:4px!important;padding-bottom:6px!important}
}
@media(prefers-reduced-motion:reduce){
  .client-app.is-preview .fs-result-buttons button{transition:none}
}

/* Editor: ocupa a tela, com a imagem em destaque e ferramentas ao estilo Stories. */
.fs-photo-editor,.fs-photo-editor *{box-sizing:border-box}
.fs-photo-editor{
  position:relative;
  height:100dvh;min-height:440px;
  display:flex;flex-direction:column;
  overflow:hidden;
  background:#0a0b13;
  color:#fff;
  font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
  -webkit-font-smoothing:antialiased;
  isolation:isolate;
}
.fs-photo-editor button{
  font:inherit;color:inherit;cursor:pointer;
  -webkit-tap-highlight-color:transparent;
}
.fs-photo-editor button:disabled{opacity:.38;cursor:default}
.fs-photo-editor :is(button,input,textarea):focus-visible{outline:2px solid #d7baff;outline-offset:2px}
.fs-edit-top{
  width:100%;
  min-height:calc(56px + env(safe-area-inset-top,0px));
  padding:calc(7px + env(safe-area-inset-top,0px)) 16px 8px;
  display:flex;align-items:center;justify-content:space-between;gap:10px;
  flex:0 0 auto;z-index:2;
  background:linear-gradient(#080912,#0d0d18);
}
.fs-edit-top button{
  background:transparent;border:0;font-size:14px;font-weight:750;padding:9px 8px;border-radius:10px;
}
.fs-edit-top .fs-edit-top-done{
  min-width:92px;
  background:#fff;color:#10172e;
  border-radius:13px;min-height:39px;
}
.fs-edit-top-title{font-size:14px;font-weight:750;color:#d8d9e7}
.fs-edit-workspace{
  flex:1 1 auto;min-height:0;
  width:100%;display:flex;align-items:center;justify-content:center;
  overflow:hidden;padding:7px 8px;
}
.fs-edit-stage{
  position:relative;isolation:isolate;
  width:min(calc(100vw - 16px),calc((100dvh - 308px)*0.5625),420px);
  min-width:150px;
  aspect-ratio:9/16;
  overflow:hidden;
  background:#16121b;
  border-radius:15px;
  box-shadow:0 10px 30px rgba(0,0,0,.35);
  container-type:inline-size;
}
.fs-edit-base{
  position:absolute;inset:0;
  height:100%;width:100%;
  object-fit:fill;
  pointer-events:none;user-select:none;
}
.fs-edit-layers{position:absolute;inset:0;overflow:hidden}
.fs-edit-text{
  position:absolute;
  transform:translate(-50%,-50%);
  width:max-content;max-width:87%;
  line-height:1.18;
  text-align:center;
  white-space:normal;overflow-wrap:anywhere;
  cursor:grab;touch-action:none;user-select:none;
  padding:0.18em 0.28em;
  border:1px solid transparent;
  border-radius:.25em;
  -webkit-user-select:none;
}
.fs-edit-text span{display:block;white-space:pre-wrap;pointer-events:none}
.fs-edit-text.selected{border:1px dashed rgba(255,255,255,.86);background-clip:padding-box}
.fs-edit-text:active{cursor:grabbing}
.fs-edit-text-plain span{text-shadow:0 1px 6px rgba(0,0,0,.9),0 1px 2px rgba(0,0,0,.6)}
.fs-edit-text-dark span{background:rgba(0,0,0,.78);padding:.24em .28em;border-radius:.20em}
.fs-edit-text-light span{background:rgba(255,255,255,.93);padding:.24em .28em;border-radius:.20em;color:#121928}
.fs-edit-text-outline span{-webkit-text-stroke:.065em rgba(0,0,0,.92);paint-order:stroke fill}
.fs-edit-panel{
  flex:0 0 auto;
  padding:8px 12px calc(10px + env(safe-area-inset-bottom,0px));
  background:linear-gradient(180deg,rgba(26,25,36,.97),#12111a);
  border-top:1px solid rgba(255,255,255,.08);
  display:flex;flex-direction:column;gap:9px;
}
.fs-edit-actions{display:flex;align-items:center;gap:9px}
.fs-edit-actions button{
  border:1px solid #ffffff37;background:#ffffff13;
  min-height:37px;padding:7px 12px;border-radius:12px;font-size:12px;font-weight:750;
}
.fs-edit-actions .fs-edit-add{
  background:#fff;color:#17152b;border-color:#fff;flex:1;
}
.fs-edit-add span{font-size:18px;margin-right:4px}
.fs-edit-actions .fs-edit-delete{font-size:17px;min-width:38px;padding:5px 9px}
.fs-edit-fonts{
  display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;
  min-height:43px;align-items:center;padding:1px 0 2px;
}
.fs-edit-fonts::-webkit-scrollbar{display:none}
.fs-edit-font{
  flex:0 0 auto;
  padding:9px 13px;min-height:37px;
  background:#ffffff0b;border:1px solid #ffffff22;border-radius:12px;
  font-size:13px!important;
}
.fs-edit-font.chosen{background:#fff;color:#121220;border-color:#fff}
.fs-edit-style-colors{display:flex;align-items:center;justify-content:space-between;gap:10px;min-width:0}
.fs-edit-styles{display:flex;gap:5px;flex:0 0 auto}
.fs-edit-style{
  display:grid;place-items:center;
  width:33px;height:33px;min-width:33px;
  background:#ffffff15;border:1px solid #ffffff22;border-radius:9px;
  font-size:18px!important;
}
.fs-edit-style.chosen{background:#fff;color:#121220}
.fs-edit-colors{display:flex;gap:7px;align-items:center;justify-content:flex-end;overflow-x:auto;min-width:0;scrollbar-width:none}
.fs-edit-colors::-webkit-scrollbar{display:none}
.fs-edit-color{
  display:block;flex:0 0 25px;height:25px;width:25px;
  border:2px solid #ffffff2b;border-radius:50%;
  background:var(--swatch)!important;
}
.fs-edit-color.chosen{outline:2px solid #fff;outline-offset:2px}
.fs-edit-size{
  color:#c6c5d2;font-size:11px;font-weight:700;
  display:flex;align-items:center;gap:12px;
}
.fs-edit-size input{flex:1;min-width:0;accent-color:#b9a4ff;height:23px}
.fs-edit-hint{margin:0;color:#9696ab;text-align:center;font-size:10px;line-height:1.2}
.fs-edit-compose{
  position:absolute;
  z-index:4;
  top:clamp(84px,19dvh,175px);
  left:50%;transform:translateX(-50%);
  width:min(calc(100% - 32px),470px);
  padding:14px;
  border-radius:17px;
  border:1px solid #ffffff41;
  background:rgba(13,13,21,.94);
  box-shadow:0 14px 44px rgba(0,0,0,.55);
  backdrop-filter:blur(12px);
}
.fs-edit-compose.hidden{display:none}
.fs-edit-compose-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:9px}
.fs-edit-compose-head strong{font-size:13px}
.fs-edit-compose-head button{background:#fff;color:#111627;border:0;border-radius:9px;padding:8px 13px;font-size:12px;font-weight:750}
.fs-edit-compose textarea{
  display:block;width:100%;min-height:88px;max-height:140px;resize:none;
  border:1px solid #ffffff51;border-radius:12px;
  outline:0;background:#ffffff1b;color:#fff;
  padding:11px 12px;font-family:inherit;font-size:18px;line-height:1.3;
}
.fs-edit-compose textarea::placeholder{color:#d8d7e4aa}
.fs-photo-editor:has(.fs-edit-compose:not(.hidden)) .fs-edit-base{filter:brightness(.56)}
@media(max-width:370px){
  .fs-edit-panel{padding-left:9px;padding-right:9px;gap:7px}
  .fs-edit-color{width:22px;height:22px;flex-basis:22px}
  .fs-edit-colors{gap:6px}
  .fs-edit-style{width:30px;min-width:30px;height:30px}
  .fs-edit-font{font-size:12px!important;padding:7px 10px}
}
@media(max-height:680px){
  .fs-edit-panel{gap:5px;padding-top:5px;padding-bottom:calc(4px + env(safe-area-inset-bottom,0px))}
  .fs-edit-fonts{min-height:36px}
  .fs-edit-font{min-height:32px;padding:6px 11px}
  .fs-edit-actions button{min-height:33px}
  .fs-edit-size{gap:8px}
  .fs-edit-hint{display:none}
  .fs-edit-stage{width:min(calc(100vw - 16px),calc((100dvh - 275px)*0.5625),420px)}
}

/* Opções disponíveis também enquanto o teclado estiver aberto. */
.fs-edit-compose-fonts{
  display:flex;gap:7px;overflow-x:auto;scrollbar-width:none;
  padding:11px 0 8px;
}
.fs-edit-compose-fonts::-webkit-scrollbar{display:none}
.fs-edit-compose-fonts .fs-edit-font{min-height:32px;padding:6px 10px;font-size:12px!important}
.fs-edit-compose-options{
  display:flex;align-items:center;justify-content:space-between;gap:10px;min-width:0;
  padding-top:3px;
}
.fs-edit-compose-options .fs-edit-style{height:30px;width:30px;min-width:30px}
.fs-edit-compose-options .fs-edit-color{height:23px;width:23px;flex-basis:23px}
@media(max-height:690px){
  .fs-edit-compose{top:calc(62px + env(safe-area-inset-top,0px));padding:10px}
  .fs-edit-compose textarea{min-height:62px;max-height:90px}
  .fs-edit-compose-fonts{padding:6px 0 4px}
}


/* Dois formatos sem distorção: Stories 9:16 e Feed 4:5.
   A proporção é escolhida pelo PNG ativo; sem alteração do banco. */
.client-app.is-camera .client-viewfinder[data-filter-format="feed"]{
  aspect-ratio:4/5!important;
  width:min(100%,420px,calc((100dvh - 240px)*.8))!important;
}
.client-app.is-camera:has(.client-gallery-finish) .client-viewfinder[data-filter-format="feed"]{
  width:min(100%,420px,calc((100dvh - 265px)*.8))!important;
}
.client-app.is-preview .fs-result-picture{
  aspect-ratio:var(--photo-ratio,9/16);
}
.fs-edit-stage{
  aspect-ratio:var(--photo-ratio,9/16);
}
/* Minúsculas também são visíveis ao organizar diversos filtros no painel. */
.filter-batch-format{
  display:block;
  max-width:100%;
  font-size:10px;
  line-height:1.3;
  text-align:center;
  overflow-wrap:anywhere;
  color:inherit;
  opacity:.72;
}


/* Enquadramento interativo: o filtro PNG permanece imóvel, somente a foto move. */
.client-app.is-camera .client-viewfinder{
  touch-action:none;
  cursor:grab;
}
.client-app.is-camera .client-viewfinder:active{cursor:grabbing}
.client-app.is-camera .client-viewfinder #galleryBase,
.client-app.is-camera .client-viewfinder #cameraVideo{
  transform-origin:center center;
  will-change:transform;
  pointer-events:none;
}
.client-app.is-camera .client-viewfinder #cameraOverlay{
  pointer-events:none;
}
.client-app.is-camera .client-viewfinder button{
  touch-action:manipulation;
  cursor:pointer;
}
.client-app.is-camera .client-framing-guide{
  position:absolute;
  z-index:4;
  top:auto;
  bottom:10px;
  left:50%;
  transform:translateX(-50%);
  width:max-content;
  max-width:calc(100% - 20px);
  padding:6px 10px;
  border-radius:100px;
  color:#fff;
  background:rgba(0,0,0,.54);
  font-size:10px;
  font-weight:650;
  text-align:center;
  line-height:1.25;
  pointer-events:none;
  backdrop-filter:blur(5px);
}
.client-app.is-camera .client-framing-controls{
  width:min(100%,355px);
  display:flex;
  align-items:center;
  justify-content:center;
  gap:10px;
  margin:7px auto 0;
  padding:6px 10px;
  border:1px solid rgba(255,255,255,.26);
  border-radius:13px;
  background:rgba(1,18,102,.24);
  color:#fff;
}
.client-app.is-camera .client-framing-zoom{
  display:flex;gap:8px;
  align-items:center;
  flex:1;
  min-width:0;
  font-size:10px;
  font-weight:700;
}
.client-app.is-camera .client-framing-zoom input{
  flex:1;
  min-width:0;
  accent-color:#fff;
}
.client-app.is-camera .client-framing-zoom-value{
  min-width:28px;
  font-size:10px;
  font-weight:750;
  font-variant-numeric:tabular-nums;
}
.client-app.is-camera .client-framing-reset{
  flex:0 0 auto;
  padding:6px 8px;
  color:#001893;
  background:#fff;
  border:0;
  border-radius:8px;
  font-size:10px;
  font-weight:800;
  cursor:pointer;
}
.client-app.is-camera .client-framing-reset:focus-visible{
  outline:2px solid #fff;
  outline-offset:3px;
}
@media(max-width:365px){
  .client-app.is-camera .client-framing-controls{gap:5px;padding:5px 7px}
  .client-app.is-camera .client-framing-zoom{gap:5px}
  .client-app.is-camera .client-framing-reset{padding:6px}
}


/* NOVO FLUXO — identidade azul Filtros Studio; composição simples, personalização depois. */
.fs-photo-editor,.fs-framing-screen{
  background-color:#001893!important;
  background-image:var(--studio-surface-art,linear-gradient(155deg,#00116f,#1234aa))!important;
  background-size:cover!important;
  background-position:center!important;
  color:#fff!important;
  font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
}
.fs-photo-editor{
  min-height:0;height:100dvh;max-height:100dvh;
  overflow:hidden;
}
.fs-edit-top,.fs-frame-top{
  background:rgba(0,13,105,.35)!important;
  border-bottom:1px solid rgba(255,255,255,.15)!important;
  color:#fff;
  backdrop-filter:blur(8px);
}
.fs-edit-top-title{color:#fff!important;font-size:14px}
.fs-edit-top .fs-edit-top-back,.fs-frame-top .fs-frame-back{
  background:rgba(255,255,255,.12)!important;
  border:1px solid rgba(255,255,255,.35)!important;
  border-radius:13px;
  color:#fff;
  font-size:13px;
  font-weight:700;
}
.fs-edit-top .fs-edit-top-done,.fs-frame-top .fs-frame-done{
  background:#fff!important;
  border:1px solid #fff!important;
  color:#001893!important;
  border-radius:13px;
  font-weight:800;
}
.fs-edit-workspace{
  padding:10px 15px 5px!important;
  min-height:0;flex:1 1 auto;
  align-items:center;
  justify-content:center;
}
.fs-edit-stage{
  width:auto!important;
  height:min(54dvh,560px)!important;
  max-width:calc(100vw - 30px)!important;
  max-height:100%!important;
  aspect-ratio:var(--photo-ratio,9/16)!important;
  flex:0 1 auto;
  border:1px solid rgba(255,255,255,.42)!important;
  box-shadow:0 12px 28px rgba(0,8,65,.24)!important;
  border-radius:16px!important;
  background:#0b1849!important;
}
.fs-edit-text.selected{outline:1px dashed #fff;outline-offset:3px}
.fs-edit-panel{
  position:relative;
  padding:10px 15px calc(12px + env(safe-area-inset-bottom,0px))!important;
  gap:9px!important;
  background:rgba(0,13,100,.58)!important;
  border-top:1px solid rgba(255,255,255,.18)!important;
  backdrop-filter:blur(15px);
}
.fs-edit-actions{gap:8px}
.fs-edit-actions button{
  background:rgba(255,255,255,.16);
  border:1px solid rgba(255,255,255,.38);
  color:#fff;
  min-height:40px;
  border-radius:12px;
}
.fs-edit-actions .fs-edit-add{
  color:#001893!important;background:#fff!important;border-color:#fff!important;
}
.fs-edit-fonts{
  gap:7px;min-height:44px;
  scroll-snap-type:x proximity;
}
.fs-edit-font{
  scroll-snap-align:start;
  padding:8px 13px!important;
  min-height:38px!important;
  border-radius:12px;
  background:rgba(255,255,255,.13)!important;
  border:1px solid rgba(255,255,255,.35)!important;
  color:#fff!important;
}
.fs-edit-font.chosen,.fs-edit-style.chosen{
  background:#fff!important;color:#001893!important;border-color:#fff!important;
}
.fs-edit-style{
  background:rgba(255,255,255,.13)!important;
  border-color:rgba(255,255,255,.34)!important;
  border-radius:10px;
}
.fs-edit-size{color:#dce6ff!important;font-size:12px}
.fs-edit-size input{accent-color:#fff}
.fs-edit-hint{color:#e5ebff!important;font-size:11px!important}
.fs-edit-compose{
  top:clamp(68px,14dvh,140px)!important;
  left:50%;width:min(calc(100vw - 28px),470px);
  padding:15px!important;
  border-radius:17px!important;
  border:1px solid rgba(255,255,255,.42)!important;
  background:linear-gradient(145deg,rgba(1,22,119,.97),rgba(14,44,153,.97))!important;
  color:#fff;
  box-shadow:0 14px 40px rgba(0,8,56,.35)!important;
}
.fs-edit-compose-head{margin-bottom:10px}
.fs-edit-compose-head strong{font-size:14px}
.fs-edit-compose-head button{
  border-radius:11px!important;color:#001893!important;background:#fff!important;
  min-height:40px;font-size:13px;
}
.fs-edit-compose textarea{
  width:100%;
  height:clamp(76px,14dvh,122px);
  max-height:125px;
  min-height:76px;
  background:rgba(255,255,255,.12)!important;
  border:1px solid rgba(255,255,255,.4)!important;
  color:#fff!important;
  border-radius:12px;
  font-size:18px!important;
}
.fs-edit-compose textarea:focus{border-color:#fff!important}
.fs-edit-compose textarea::placeholder{color:#d8e2ffb8!important}
.fs-photo-editor:has(.fs-edit-compose:not(.hidden)) .fs-edit-base{filter:brightness(.60)!important}
.fs-photo-editor:has(.fs-edit-compose:not(.hidden)) .fs-edit-panel{
  opacity:.18;pointer-events:none
}
/* O editor fica limpo enquanto o usuário escreve; após Pronto exibe as 15 fontes. */
.fs-edit-compose-fonts,.fs-edit-compose-options{display:none!important}

.client-app.is-preview .fs-result-buttons .fs-result-premium{
  color:#18130b!important;
  background:linear-gradient(112deg,#fae6ae 0%,#eac060 40%,#d7a841 78%,#f3db9a 100%)!important;
  border:1px solid #fff1ba!important;
  box-shadow:0 6px 20px rgba(24,24,85,.19),inset 0 2px rgba(255,255,255,.45)!important;
  letter-spacing:.7px;
  font-weight:850!important;
}
.client-app.is-preview .fs-result-premium strong,
.client-app.is-preview .fs-result-premium span{color:#18130b!important}
.client-app.is-preview .fs-result-buttons{gap:10px}
.client-app.is-preview .fs-result-buttons .fs-result-retry{
  background:rgba(255,255,255,.14);color:#fff;
}

/* Enquadrar após fotografar ou importar: foto móvel e PNG totalmente parado. */
.fs-framing-screen{
  display:flex;flex-direction:column;
  height:100dvh;min-height:0;max-height:100dvh;
  overflow:hidden;
  isolation:isolate;
}
.fs-frame-top{
  flex:0 0 auto;
  padding:calc(9px + env(safe-area-inset-top,0px)) 14px 10px;
  display:flex;align-items:center;justify-content:space-between;gap:9px;
  min-height:calc(65px + env(safe-area-inset-top,0px));
}
.fs-frame-top strong{font-size:14px;font-weight:800;text-align:center}
.fs-frame-top button{
  min-height:42px;padding:8px 12px;font-size:13px;font-weight:750;
  cursor:pointer;
}
.fs-frame-top button:disabled{opacity:.6}
.fs-frame-workspace{
  flex:1;min-height:0;
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:15px;
  padding:10px 12px calc(20px + env(safe-area-inset-bottom,0px));
}
.fs-frame-stage{
  position:relative;flex:0 0 auto;
  width:min(calc(100vw - 30px),36dvh,430px);
  aspect-ratio:var(--photo-ratio,9/16);
  border:1px solid rgba(255,255,255,.65);
  border-radius:16px;
  box-shadow:0 14px 35px rgba(0,7,70,.26);
  background:#0c1338;
  overflow:hidden;
  touch-action:none!important;
  user-select:none;
  -webkit-user-select:none;
}
.fs-frame-stage[data-format="feed"]{
  width:min(calc(100vw - 30px),51.2dvh,430px);
}
.fs-frame-source{
  display:block;
  position:absolute;
  top:50%;left:50%;
  width:100%;height:100%;
  max-width:none;
  object-fit:fill;
  transform:translate(-50%,-50%);
  pointer-events:none;user-select:none;
  -webkit-user-drag:none;
}
.fs-frame-overlay{
  position:absolute;inset:0;
  width:100%;height:100%;
  object-fit:fill;
  pointer-events:none;user-select:none;
  -webkit-user-drag:none;
}
.fs-frame-hint{
  margin:0;
  padding:10px 15px;
  max-width:350px;
  border:1px solid rgba(255,255,255,.22);
  border-radius:14px;
  background:rgba(0,15,107,.34);
  font-size:12px;
  line-height:1.4;
  text-align:center;
  color:#edf2ff;
}
@media(max-height:700px){
  .fs-edit-stage{height:min(49dvh,430px)!important}
  .fs-edit-panel{gap:6px!important;padding-top:7px!important}
  .fs-edit-hint{display:none}
  .fs-frame-stage{width:min(calc(100vw - 30px),33.75dvh,410px)}
  .fs-frame-stage[data-format="feed"]{width:min(calc(100vw - 30px),48dvh,410px)}
}
@media(max-width:370px){
  .fs-edit-panel{padding-left:9px!important;padding-right:9px!important}
  .fs-edit-font{padding:7px 10px!important}
  .fs-frame-top button{padding:7px 9px}
  .fs-frame-hint{font-size:11px}
}
@media(prefers-reduced-motion:reduce){
  .fs-edit-font,.fs-frame-stage{scroll-behavior:auto}
}


/* Dimensões reais preservadas no editor: Stories 9:16 e Feed 4:5, inclusive em iPhones estreitos. */
.fs-edit-stage{
  width:min(calc(100vw - 30px),29.8125dvh,420px)!important;
  height:auto!important;
  aspect-ratio:var(--photo-ratio,9/16)!important;
  max-height:100%!important;
}
.fs-edit-stage[data-format="feed"]{
  width:min(calc(100vw - 30px),42.4dvh,420px)!important;
}
@media(max-height:700px){
  .fs-edit-stage{width:min(calc(100vw - 26px),27.5625dvh,390px)!important;height:auto!important}
  .fs-edit-stage[data-format="feed"]{width:min(calc(100vw - 26px),39.2dvh,390px)!important}
}

/* Enquanto o teclado estiver aberto, nenhuma personalização ocupa a tela. */
.fs-photo-editor:has(.fs-edit-compose:not(.hidden)) .fs-edit-panel{
  display:none!important;
}


/* Conta-gotas próprio para Safari iOS: cor extraída dos pixels da imagem final,
   incluindo a moldura. O botão fica fixo ao lado da paleta rolável. */
.fs-edit-eyedropper{
  display:grid;place-items:center;
  flex:0 0 37px;
  width:37px;height:37px;
  padding:0;
  border:1px solid rgba(255,255,255,.58);
  border-radius:11px;
  background:rgba(255,255,255,.22);
  color:#fff;
  cursor:pointer;
}
.fs-edit-eyedropper:disabled{opacity:.35;cursor:default}
.fs-edit-eyedropper:focus-visible{outline:2px solid #fff;outline-offset:3px}
.fs-eye-overlay,.fs-eye-overlay *{box-sizing:border-box}
.fs-eye-overlay{
  position:absolute;inset:0;
  z-index:35;
  min-height:0;height:100dvh;
  display:flex;flex-direction:column;
  background-color:#001893;
  background-image:var(--studio-surface-art,linear-gradient(140deg,#0020a1,#0b1772));
  background-size:cover;
  color:#fff;
}
.fs-eye-header{
  display:flex;justify-content:space-between;align-items:center;gap:10px;
  min-height:calc(62px + env(safe-area-inset-top,0px));
  padding:calc(10px + env(safe-area-inset-top,0px)) 16px 10px;
  border-bottom:1px solid rgba(255,255,255,.22);
  background:rgba(0,13,105,.3);
}
.fs-eye-header strong{font-size:15px;font-weight:800}
.fs-eye-header button{
  min-height:42px;padding:8px 12px;
  border:1px solid rgba(255,255,255,.42);
  border-radius:12px;
  background:rgba(255,255,255,.15);
  color:#fff;
  font-size:12px;
  font-weight:750;
}
.fs-eye-header .fs-eye-confirm{
  border-color:#fff;
  background:#fff;
  color:#001893;
}
.fs-eye-instruction{
  margin:0;
  padding:14px 12px 4px;
  text-align:center;
  font-size:13px;
  line-height:1.3;
  color:#e4eaff;
}
.fs-eye-workspace{
  display:flex;flex:1;min-height:0;
  justify-content:center;align-items:center;
  padding:12px;
}
.fs-eye-stage{
  position:relative;
  width:min(calc(100vw - 30px),calc(64dvh * 0.5625),425px);
  aspect-ratio:var(--photo-ratio,9/16);
  overflow:hidden;
  touch-action:none;
  border-radius:16px;
  border:1px solid rgba(255,255,255,.52);
  box-shadow:0 12px 30px rgba(0,0,50,.25);
}
.fs-eye-stage[style*="1080 / 1350"]{width:min(calc(100vw - 30px),calc(64dvh * 0.8),425px)}
.fs-eye-stage img{
  position:absolute;inset:0;
  display:block;width:100%;height:100%;
  object-fit:fill;
  pointer-events:none;
  user-select:none;
  -webkit-user-drag:none;
}
.fs-eye-marker{
  position:absolute;
  width:47px;height:47px;
  display:block;
  transform:translate(-50%,-50%);
  border:4px solid #fff;
  border-radius:50%;
  background:var(--picked-color,#fff);
  box-shadow:0 0 0 2px rgba(10,14,34,.7),0 3px 12px rgba(0,0,0,.6);
  pointer-events:none;
}
.fs-eye-selected{
  flex:0 0 auto;
  display:flex;align-items:center;justify-content:center;gap:11px;
  padding:13px 15px calc(22px + env(safe-area-inset-bottom,0px));
  font-size:14px;font-weight:750;
}
.fs-eye-selected-swatch{
  display:block;
  height:29px;width:29px;
  border:2px solid #fff;
  border-radius:50%;
}
@media(max-width:365px){
  .fs-edit-eyedropper{width:31px;height:31px;flex-basis:31px}
  .fs-eye-instruction{font-size:12px}
}
@media(max-height:690px){
  .fs-eye-stage{width:min(calc(100vw - 30px),calc(58dvh * 0.5625),400px)}
  .fs-eye-stage[style*="1080 / 1350"]{width:min(calc(100vw - 30px),calc(58dvh * 0.8),400px)}
}


/* Premium discreto: coroa e brilho dourado, sem remover a identidade azul. */
.client-app.is-preview .fs-result-buttons .fs-result-premium{
  position:relative;
  isolation:isolate;
  overflow:hidden;
  display:flex;
  align-items:center;
  justify-content:center;
  gap:10px;
  background:linear-gradient(115deg,#fff0bf 0%,#efca78 28%,#d8a944 60%,#ffebb2 100%)!important;
  border:1px solid #fff4c9!important;
  box-shadow:0 6px 22px rgba(47,26,0,.24),inset 0 1px 0 rgba(255,255,255,.8)!important;
  color:#231a0b!important;
}
.client-app.is-preview .fs-result-premium .fs-premium-crown{
  font-size:22px!important;
  font-weight:400!important;
  position:relative;
  z-index:1;
  line-height:1;
}
.client-app.is-preview .fs-result-premium strong{
  position:relative;
  z-index:1;
  color:#231a0b!important;
  letter-spacing:.8px;
}
.client-app.is-preview .fs-result-premium::after{
  content:"";
  position:absolute;
  inset:-75% auto -75% -65%;
  width:42%;
  transform:skewX(-24deg);
  background:linear-gradient(90deg,transparent,rgba(255,255,255,.56),transparent);
  pointer-events:none;
  animation:fs-premium-sheen 5s ease-in-out infinite;
}
@keyframes fs-premium-sheen{
  0%,64%{left:-65%}
  89%,100%{left:130%}
}

/* Todos os comandos de confirmação do fluxo de edição compartilham o mesmo dourado. */
.fs-edit-top .fs-edit-top-done,
.fs-frame-top .fs-frame-done,
.fs-eye-header .fs-eye-confirm,
.fs-edit-compose-head button{
  color:#241a0b!important;
  background:linear-gradient(120deg,#fff0bf 0%,#e6bf66 48%,#f8dc97 100%)!important;
  border:1px solid #fff0be!important;
  box-shadow:0 3px 9px rgba(38,23,0,.18),inset 0 1px 0 rgba(255,255,255,.62)!important;
  font-weight:800!important;
}
.fs-edit-top .fs-edit-top-done:active,
.fs-frame-top .fs-frame-done:active,
.fs-eye-header .fs-eye-confirm:active,
.fs-edit-compose-head button:active{
  filter:brightness(.94);
}
.fs-edit-top .fs-edit-top-done:focus-visible,
.fs-frame-top .fs-frame-done:focus-visible,
.fs-eye-header .fs-eye-confirm:focus-visible,
.fs-edit-compose-head button:focus-visible{
  outline:2px solid #fff;
  outline-offset:3px;
}
/* A moldura e a foto não capturam toques: apenas o texto selecionado se move. */
.fs-edit-stage,.fs-edit-layers{
  touch-action:none;
  overscroll-behavior:contain;
}
.fs-edit-text{
  touch-action:none;
  -webkit-touch-callout:none;
  cursor:grab;
}
.fs-edit-text.selected{
  outline:1px dashed rgba(255,236,167,.95);
  outline-offset:2px;
}
@media(prefers-reduced-motion:reduce){
  .client-app.is-preview .fs-result-premium::after{animation:none}
}


/* Editor simplificado v11: um passo por vez e alvos de toque confortáveis. */
.fs-photo-editor .fs-simple-panel{
  padding:12px 14px calc(14px + env(safe-area-inset-bottom,0px))!important;
  gap:10px!important;
  width:100%;
}
.fs-photo-editor .fs-simple-primary{
  width:100%;
  display:grid;
  grid-template-columns:minmax(0,1fr);
  align-items:stretch;
  gap:9px;
}
.fs-photo-editor .fs-simple-primary:has(.fs-simple-rewrite){
  grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);
}
.fs-photo-editor .fs-simple-primary button{
  width:100%;
  min-height:52px;
  padding:10px 8px;
  border-radius:14px;
  font-size:14px;
  font-weight:800;
  text-align:center;
  white-space:normal;
}
.fs-photo-editor .fs-simple-primary .fs-edit-add{
  color:#061889!important;
  background:#fff!important;
  border-color:#fff!important;
}
.fs-photo-editor .fs-simple-primary .fs-simple-rewrite{
  color:#fff!important;
  background:rgba(255,255,255,.17)!important;
  border:1px solid rgba(255,255,255,.5)!important;
}
.fs-photo-editor .fs-simple-tools{
  display:grid;
  grid-template-columns:repeat(4,minmax(0,1fr));
  gap:8px;
  width:100%;
}
.fs-photo-editor .fs-simple-tool{
  min-width:0;
  min-height:50px;
  padding:9px 4px;
  border:1px solid rgba(255,255,255,.43);
  border-radius:13px;
  font-size:14px;
  line-height:1.2;
  font-weight:800;
  color:#fff;
  background:rgba(255,255,255,.13);
}
.fs-photo-editor .fs-simple-tool.chosen{
  color:#11151f!important;
  background:linear-gradient(120deg,#fff0bf 0%,#e6bf66 60%,#f4daa0 100%)!important;
  border-color:#fff1c0!important;
}
.fs-photo-editor .fs-simple-tool.fs-simple-delete{
  border-color:rgba(255,255,255,.35);
}
.fs-photo-editor .fs-simple-options{
  display:flex;
  flex-direction:column;
  width:100%;
  gap:9px;
  animation:fs-simple-appear .16s ease-out;
}
@keyframes fs-simple-appear{
  from{opacity:.6;transform:translateY(-3px)}
  to{opacity:1;transform:translateY(0)}
}
.fs-photo-editor .fs-simple-font-panel .fs-edit-fonts{
  display:flex;
  flex-wrap:nowrap;
  overflow-x:auto;
  width:100%;
  gap:8px;
  padding:3px 0;
}
.fs-photo-editor .fs-simple-font-panel .fs-edit-font{
  min-height:44px!important;
  min-width:75px;
  padding:10px 12px!important;
  font-size:14px!important;
  border-radius:12px;
}
.fs-photo-editor .fs-simple-size-actions{
  display:grid;
  grid-template-columns:repeat(2,minmax(0,1fr));
  gap:9px;
}
.fs-photo-editor .fs-simple-size-actions button{
  min-height:48px;
  padding:9px 12px;
  border-radius:12px;
  border:1px solid rgba(255,255,255,.43);
  background:rgba(255,255,255,.14);
  color:#fff;
  font-size:14px;
  font-weight:800;
}
.fs-photo-editor .fs-simple-color-options{
  flex-direction:row;
  align-items:center;
}
.fs-photo-editor .fs-simple-color-options .fs-edit-colors{
  justify-content:flex-start;
  flex:1;
  min-width:0;
  gap:10px;
  padding:7px 4px;
}
.fs-photo-editor .fs-simple-color-options .fs-edit-color{
  width:35px;height:35px;flex-basis:35px;
}
.fs-photo-editor .fs-simple-color-options .fs-edit-eyedropper{
  width:47px;height:47px;flex-basis:47px;
}
.fs-photo-editor .fs-simple-style-options{
  flex-direction:row;
  flex-wrap:wrap;
  justify-content:center;
  align-items:center;
  gap:9px;
}
.fs-photo-editor .fs-simple-style-options .fs-edit-style{
  width:58px;height:48px;min-width:58px;
  font-size:21px!important;
  border-radius:12px;
}
.fs-photo-editor .fs-simple-panel .fs-edit-hint{
  color:#f0f4ff!important;
  font-size:12px!important;
  font-weight:600;
  margin:0;
  text-align:center;
  letter-spacing:.1px;
}
.fs-photo-editor .fs-simple-panel button:focus-visible{
  outline:3px solid #f5d482!important;
  outline-offset:2px;
}
.fs-photo-editor .fs-edit-text{
  /* Quando o texto é minúsculo, o alvo continua acessível com o dedo. */
  min-width:36px;
  min-height:36px;
  display:flex;
  align-items:center;
  justify-content:center;
}
.fs-photo-editor .fs-edit-text span{max-width:100%;white-space:pre-wrap}
@media(max-width:375px){
  .fs-photo-editor .fs-simple-panel{padding-left:9px!important;padding-right:9px!important}
  .fs-photo-editor .fs-simple-tools{gap:5px}
  .fs-photo-editor .fs-simple-tool{font-size:12px;min-height:46px;padding:7px 2px}
  .fs-photo-editor .fs-simple-primary button{font-size:13px;min-height:49px}
}
@media(max-height:690px){
  .fs-photo-editor .fs-simple-panel{gap:6px!important;padding-top:7px!important}
  .fs-photo-editor .fs-simple-primary button{min-height:44px}
  .fs-photo-editor .fs-simple-tool{min-height:43px}
  .fs-photo-editor .fs-simple-panel .fs-edit-hint{display:block!important;font-size:11px!important}
}
@media(prefers-reduced-motion:reduce){
  .fs-photo-editor .fs-simple-options{animation:none}
}


/* Editor v12: navegação clara e profissional, no azul oficial Filtros Studio. */
.fs-photo-editor .fs-simple-panel{
  background:linear-gradient(180deg,rgba(1,19,111,.93),rgba(0,13,86,.97))!important;
  border-top:1px solid rgba(255,255,255,.24)!important;
  box-shadow:0 -10px 34px rgba(0,8,64,.12),inset 0 1px 0 rgba(255,255,255,.09);
  padding:13px 15px calc(14px + env(safe-area-inset-bottom,0px))!important;
  gap:12px!important;
}
.fs-photo-editor .fs-simple-primary{
  display:grid!important;
  grid-template-columns:minmax(0,1fr)!important;
}
.fs-photo-editor .fs-simple-primary .fs-edit-add{
  min-height:50px!important;
  border-radius:14px!important;
  border:1px solid rgba(255,255,255,.96)!important;
  background:linear-gradient(180deg,#fff 0%,#f1f5ff 100%)!important;
  color:#092b8d!important;
  box-shadow:0 3px 11px rgba(0,4,49,.12),inset 0 1px #fff!important;
  letter-spacing:.05px;
  font-size:14px!important;
  font-weight:790!important;
}
.fs-photo-editor .fs-simple-tools{
  display:grid!important;
  grid-template-columns:repeat(4,minmax(0,1fr))!important;
  gap:8px!important;
  padding:0!important;
  align-items:stretch!important;
  background:transparent!important;
}
.fs-photo-editor .fs-simple-panel .fs-simple-tools .fs-simple-tool{
  appearance:none;
  position:relative;
  min-height:65px!important;
  width:100%;
  min-width:0;
  padding:10px 3px 8px!important;
  display:flex!important;
  flex-direction:column!important;
  align-items:center!important;
  justify-content:center!important;
  gap:6px!important;
  border-radius:15px!important;
  border:1px solid rgba(184,207,255,.37)!important;
  color:#f7f9ff!important;
  background:linear-gradient(153deg,rgba(255,255,255,.15),rgba(255,255,255,.065))!important;
  box-shadow:inset 0 1px rgba(255,255,255,.13),0 3px 11px rgba(0,9,53,.13)!important;
  opacity:1!important;
  text-shadow:none!important;
  font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif!important;
  font-size:12px!important;
  font-weight:720!important;
  letter-spacing:.05px;
  transition:border-color .16s ease,background .16s ease,box-shadow .16s ease,transform .16s ease;
}
.fs-photo-editor .fs-simple-panel .fs-simple-tools .fs-simple-tool svg{
  flex:0 0 auto;
  display:block;
  width:21px;height:21px;
  stroke:currentColor;
}
.fs-photo-editor .fs-simple-panel .fs-simple-tools .fs-simple-tool span{
  display:block;
  color:inherit!important;
  font-size:12px;
  font-weight:750;
  line-height:1.1;
}
.fs-photo-editor .fs-simple-panel .fs-simple-tools .fs-simple-tool.chosen{
  color:#241a09!important;
  border:1px solid #fff1bb!important;
  background:linear-gradient(140deg,#fff0c5 0%,#e8c36d 61%,#dba84f 100%)!important;
  box-shadow:0 4px 13px rgba(15,8,0,.2),inset 0 1px rgba(255,255,255,.72)!important;
}
.fs-photo-editor .fs-simple-panel .fs-simple-tools .fs-simple-tool:active{
  transform:scale(.972);
}
.fs-photo-editor .fs-simple-panel .fs-simple-tools .fs-simple-tool:disabled{
  opacity:.43!important;
  color:#f0f3ff!important;
  background:rgba(15,28,88,.6)!important;
  border-color:rgba(255,255,255,.23)!important;
  box-shadow:none!important;
}
.fs-photo-editor .fs-simple-panel .fs-simple-options{
  gap:10px!important;
  border-radius:14px;
  padding:10px!important;
  background:rgba(0,11,69,.28);
  border:1px solid rgba(255,255,255,.16);
  box-shadow:inset 0 1px rgba(255,255,255,.08);
}
.fs-photo-editor .fs-simple-text-panel{
  display:grid!important;
  grid-template-columns:minmax(0,1fr) minmax(0,1fr);
  gap:9px!important;
}
.fs-photo-editor .fs-simple-panel .fs-simple-option-button{
  min-width:0;
  min-height:45px;
  padding:9px 10px;
  border-radius:11px;
  font-family:inherit;
  font-size:13px;
  font-weight:750;
  color:#f7f9ff!important;
  background:linear-gradient(135deg,rgba(255,255,255,.18),rgba(255,255,255,.09))!important;
  border:1px solid rgba(255,255,255,.36)!important;
  box-shadow:inset 0 1px rgba(255,255,255,.14);
}
.fs-photo-editor .fs-simple-panel .fs-simple-remove-button{
  color:#fff1f1!important;
  border-color:rgba(255,212,212,.36)!important;
}
.fs-photo-editor .fs-simple-size-panel{
  display:grid!important;
  grid-template-columns:minmax(0,1fr) minmax(65px,1.3fr) minmax(0,1fr);
  align-items:center;
  gap:10px!important;
}
.fs-photo-editor .fs-simple-size-panel .fs-simple-option-button{
  min-height:46px;
  padding:7px 5px;
  display:flex;align-items:center;justify-content:center;
  gap:5px;
  white-space:nowrap;
}
.fs-photo-editor .fs-simple-size-panel .fs-simple-option-button span{
  color:inherit;
  font-weight:850;
}
.fs-photo-editor .fs-simple-size-panel input[type="range"]{
  display:block;
  min-width:0;
  width:100%;
  height:32px;
  margin:0;
  accent-color:#f1cb72;
  background:transparent;
  touch-action:pan-x;
}
.fs-photo-editor .fs-simple-style-panel{
  display:flex;
  flex-direction:column;
  gap:8px;
}
.fs-photo-editor .fs-simple-style-panel .fs-edit-fonts{
  width:100%;
  min-width:0;
  overflow-x:auto;
  flex-wrap:nowrap;
  justify-content:flex-start;
  scrollbar-width:none;
}
.fs-photo-editor .fs-simple-style-panel .fs-edit-font{
  min-width:74px;
  min-height:40px!important;
}
.fs-photo-editor .fs-simple-style-panel .fs-simple-style-options{
  display:flex;
  align-items:center;
  justify-content:center;
  flex-wrap:nowrap;
  gap:9px;
}
.fs-photo-editor .fs-simple-panel .fs-edit-hint{
  color:#dfe7ff!important;
  font-size:11px!important;
  font-weight:650!important;
}
.fs-photo-editor .fs-edit-text.selected{
  border:1px dashed rgba(255,236,177,.8)!important;
}
@media(max-width:370px){
  .fs-photo-editor .fs-simple-panel{padding:9px 9px calc(10px + env(safe-area-inset-bottom,0px))!important;gap:8px!important}
  .fs-photo-editor .fs-simple-tools{gap:6px!important}
  .fs-photo-editor .fs-simple-panel .fs-simple-tools .fs-simple-tool{
    min-height:58px!important;
    border-radius:12px!important;
    gap:5px!important;
    padding:8px 2px!important;
  }
  .fs-photo-editor .fs-simple-panel .fs-simple-tools .fs-simple-tool svg{width:19px;height:19px}
  .fs-photo-editor .fs-simple-panel .fs-simple-tools .fs-simple-tool span{font-size:11px}
  .fs-photo-editor .fs-simple-panel .fs-simple-option-button{font-size:12px}
}
@media(max-height:690px){
  .fs-photo-editor .fs-simple-panel{gap:7px!important;padding-top:8px!important}
  .fs-photo-editor .fs-simple-panel .fs-simple-tools .fs-simple-tool{min-height:56px!important}
  .fs-photo-editor .fs-simple-panel .fs-simple-options{padding:7px!important;gap:6px!important}
}
@media(prefers-reduced-motion:reduce){
  .fs-photo-editor .fs-simple-panel .fs-simple-tools .fs-simple-tool{transition:none}
}


/* Botão de texto acima da foto (v13): cabeçalho → adicionar → foto → ferramentas. */
.fs-photo-editor .fs-editor-add-top{
  flex:0 0 auto;
  padding:12px 16px 3px;
  width:100%;
  display:flex;
  justify-content:center;
  align-items:center;
}
.fs-photo-editor .fs-editor-add-top .fs-edit-add-top{
  appearance:none;
  width:min(100%,460px);
  min-height:49px;
  padding:11px 20px;
  display:flex;
  align-items:center;
  justify-content:center;
  border:1px solid rgba(255,255,255,.95);
  border-radius:14px;
  background:linear-gradient(180deg,#fff 0%,#f1f5ff 100%);
  box-shadow:0 5px 18px rgba(0,8,70,.17),inset 0 1px #fff;
  color:#082783;
  font-size:15px;
  font-weight:800;
  line-height:1.25;
  letter-spacing:.05px;
  cursor:pointer;
  -webkit-tap-highlight-color:transparent;
}
.fs-photo-editor .fs-editor-add-top .fs-edit-add-top:active{
  transform:scale(.992);
  filter:brightness(.98);
}
.fs-photo-editor .fs-editor-add-top .fs-edit-add-top:focus-visible{
  outline:3px solid #f5d482;
  outline-offset:3px;
}
.fs-photo-editor .fs-simple-panel.fs-simple-empty{
  display:none!important;
}
.fs-photo-editor .fs-editor-add-top + .fs-edit-workspace{
  min-height:0;
}
@media(max-height:690px){
  .fs-photo-editor .fs-editor-add-top{
    padding:7px 12px 2px;
  }
  .fs-photo-editor .fs-editor-add-top .fs-edit-add-top{
    min-height:44px;
    font-size:14px;
  }
}


/* Edição direta no palco (iPhone/Android): teclado nativo, sem modal e sem Pronto. */
.fs-photo-editor .fs-edit-text.is-composing{
  opacity:0!important;
  pointer-events:none!important;
}
.fs-photo-editor .fs-edit-inline-input{
  position:absolute;
  z-index:5;
  display:block;
  box-sizing:border-box;
  min-width:48px;
  min-height:42px;
  max-width:87%;
  overflow:hidden;
  resize:none;
  padding:.18em .28em;
  margin:0;
  border:1px dashed rgba(255,236,177,.96);
  border-radius:.25em;
  background:transparent;
  box-shadow:none;
  color:#fff;
  text-align:center;
  text-shadow:0 1px 6px rgba(0,0,0,.65);
  white-space:pre-wrap;
  overflow-wrap:anywhere;
  line-height:1.18;
  letter-spacing:normal;
  outline:0;
  caret-color:#ffe6a9;
  -webkit-appearance:none;
  appearance:none;
  touch-action:auto;
  -webkit-user-select:text;
  user-select:text;
}
.fs-photo-editor .fs-edit-inline-input.hidden{display:none!important}
.fs-photo-editor .fs-edit-inline-input::placeholder{
  color:rgba(255,255,255,.92);
  opacity:1;
}
.fs-photo-editor .fs-edit-inline-input.fs-inline-none{text-shadow:none}
.fs-photo-editor .fs-edit-inline-input.fs-inline-shadow{
  text-shadow:0 2px 10px #000,0 4px 18px rgba(0,0,0,.9);
}
.fs-photo-editor .fs-edit-inline-input.fs-inline-outline{
  text-shadow:none;
  -webkit-text-stroke:1px rgba(0,0,0,.9);
}
.fs-photo-editor .fs-edit-inline-input.fs-inline-dark{
  background:rgba(0,0,0,.78);
  text-shadow:none;
  border-radius:.27em;
}
.fs-photo-editor .fs-edit-inline-input.fs-inline-light{
  background:rgba(255,255,255,.92);
  text-shadow:none;
  border-radius:.27em;
}
.fs-photo-editor .fs-edit-text-shadow span{
  text-shadow:0 2px 10px #000,0 4px 18px rgba(0,0,0,.9);
}
.fs-photo-editor .fs-edit-text-none span{text-shadow:none!important}
.fs-photo-editor .fs-edit-text-measure{
  position:absolute;
  z-index:-1;
  visibility:hidden;
  pointer-events:none;
  display:block;
  width:max-content;
  max-width:87%;
  white-space:pre-wrap;
  overflow-wrap:anywhere;
  text-align:center;
  padding:.18em .28em;
  border:1px solid transparent;
  line-height:1.18;
  box-sizing:border-box;
}
.fs-photo-editor .fs-simple-style-panel .fs-edit-styles{
  display:flex;
  flex-wrap:wrap;
  justify-content:center;
  gap:7px;
}
.fs-photo-editor .fs-simple-style-panel .fs-edit-style{
  width:auto!important;
  min-width:86px;
  max-width:48%;
  min-height:39px;
  padding:7px 11px;
  font-size:12px;
  font-weight:700;
  letter-spacing:0;
  border-radius:10px;
}
.fs-photo-editor .fs-edit-hint{line-height:1.35!important}

/* Controles contextuais móveis inspirados no Canva */
.fs-photo-editor .fs-edit-stage{overflow:visible}
.fs-photo-editor .fs-edit-text.selected{outline:2px solid #9747ff!important;outline-offset:2px;border:0!important}
.fs-photo-editor .fs-edit-text.selected.is-composing{outline:0!important}
.fs-photo-editor .fs-canva-handle{position:absolute;display:flex;align-items:center;justify-content:center;z-index:5;background:#fff;color:#24232b;border:2px solid #bfc1c9;box-shadow:0 2px 9px #0002;touch-action:none;pointer-events:auto}
.fs-photo-editor .fs-canva-handle-scale{width:23px;height:39px;border-radius:12px;right:-15px;top:50%;transform:translateY(-50%);cursor:nwse-resize}
.fs-photo-editor .fs-canva-handle-rotate{width:37px;height:37px;border-radius:50%;left:50%;bottom:-56px;transform:translateX(-50%);font-size:25px;font-weight:400;cursor:grab}
.fs-photo-editor .fs-canva-toolbar{position:absolute;z-index:12;left:50%;top:-62px;transform:translateX(-50%);display:flex;align-items:center;justify-content:center;gap:3px;padding:6px 10px;background:#fff;color:#14151b;border-radius:40px;box-shadow:0 6px 22px #09092d36;max-width:calc(100% - 12px);white-space:nowrap}
.fs-photo-editor .fs-canva-toolbar button{display:grid;place-items:center;min-width:43px;height:40px;border:0;border-radius:25px;background:transparent;color:#16151c;font-size:24px;font-weight:600;cursor:pointer}
.fs-photo-editor .fs-canva-toolbar button:active{background:#f1edfa}
.fs-photo-editor .fs-edit-stage:has(.fs-edit-inline-input:not(.hidden)) .fs-canva-toolbar{display:none}
@media(max-width:430px){.fs-photo-editor .fs-canva-toolbar{top:-57px}.fs-photo-editor .fs-canva-toolbar button{min-width:39px;height:37px}}

/* Editor minimalista: palco claro e ferramentas contextuais */
.fs-photo-editor{background:#f7f7f9!important;color:#1c1c23!important}
.fs-photo-editor .fs-edit-top{min-height:58px!important;padding:8px 16px!important;background:#fff!important;border-bottom:1px solid #e8e8ee!important;box-shadow:none!important;color:#22232a!important;backdrop-filter:none!important}
.fs-photo-editor .fs-edit-top-title{color:#25242c!important;font-size:15px!important;font-weight:650!important}
.fs-photo-editor .fs-edit-top .fs-edit-top-back{color:#282831!important;background:transparent!important;border:0!important;padding:8px 4px!important;font-weight:600!important}
.fs-photo-editor .fs-edit-top .fs-edit-top-done{background:#873df2!important;color:#fff!important;border:0!important;border-radius:10px!important;padding:10px 13px!important;min-width:0!important;font-size:13px!important;box-shadow:none!important}
.fs-photo-editor .fs-editor-add-top{position:absolute!important;left:14px;bottom:calc(18px + env(safe-area-inset-bottom,0px));z-index:8;padding:0!important;width:auto!important;background:transparent!important}
.fs-photo-editor .fs-editor-add-top .fs-edit-add-top{min-height:45px!important;min-width:104px!important;padding:9px 15px!important;border:1px solid #e5e5eb!important;border-radius:26px!important;background:#fff!important;color:#26252d!important;box-shadow:0 3px 14px #00000014!important;font-size:14px!important;font-weight:650!important}
.fs-photo-editor .fs-edit-workspace{padding:12px 14px 72px!important;background:#f7f7f9!important;overflow:hidden!important}
.fs-photo-editor .fs-edit-stage{width:min(calc(100vw - 52px),calc((100dvh - 230px)*.5625),440px)!important;min-width:0!important;border-radius:0!important;box-shadow:0 3px 15px #0000001c!important}
.fs-photo-editor .fs-edit-panel{background:#fff!important;border-top:1px solid #e9e9ef!important;color:#292832!important;padding:9px 10px calc(9px + env(safe-area-inset-bottom,0px))!important;gap:5px!important}
.fs-photo-editor .fs-simple-tools{display:flex!important;gap:4px!important;justify-content:space-around!important}
.fs-photo-editor .fs-simple-tool{min-height:47px!important;flex:1!important;border:0!important;border-radius:9px!important;background:transparent!important;color:#3b3944!important;padding:6px 2px!important;font-size:11px!important;font-weight:600!important;box-shadow:none!important}
.fs-photo-editor .fs-simple-tool svg{width:19px!important;height:19px!important}
.fs-photo-editor .fs-simple-tool.chosen{background:#f1eaff!important;color:#7835dc!important;border:0!important}
.fs-photo-editor .fs-simple-options{background:#fff!important;color:#24242b!important;border:0!important;box-shadow:none!important}
.fs-photo-editor .fs-edit-hint{display:none!important}
.fs-photo-editor .fs-canva-toolbar{top:-58px!important;background:#fff!important;box-shadow:0 3px 15px #0002!important;border:1px solid #ededf2!important;padding:3px 9px!important}
.fs-photo-editor .fs-canva-toolbar button{font-size:21px!important;min-width:39px!important;height:37px!important}
.fs-photo-editor .fs-canva-toolbar.hidden{display:none!important}
.fs-photo-editor .fs-edit-text.selected{outline:1.5px solid #9747ff!important;outline-offset:2px!important}
.fs-photo-editor .fs-canva-handle-scale{width:17px!important;height:31px!important;right:-10px!important}
.fs-photo-editor .fs-canva-handle-rotate{width:30px!important;height:30px!important;bottom:-43px!important;font-size:20px!important}
@media(max-height:740px){.fs-photo-editor .fs-edit-workspace{padding-bottom:62px!important}.fs-photo-editor .fs-edit-stage{width:min(calc(100vw - 60px),calc((100dvh - 210px)*.5625))!important}}

/* Editor de texto clean: tela neutra, foto em destaque, controles contextuais. */
.fs-photo-editor{background:#f7f7f9!important;color:#1d1d23!important}
.fs-photo-editor .fs-edit-top{background:#fff!important;border-bottom:1px solid #ececf0!important;color:#18181d!important;backdrop-filter:none!important;min-height:60px!important;padding:8px 16px!important}
.fs-photo-editor .fs-edit-top-title{color:#24242a!important;font-size:15px!important;font-weight:650!important}
.fs-photo-editor .fs-edit-top .fs-edit-top-back{color:#22232b!important;background:transparent!important;border:0!important;box-shadow:none!important}
.fs-photo-editor .fs-edit-top .fs-edit-top-done{background:#202027!important;color:#fff!important;border:0!important;border-radius:12px!important;font-size:13px!important;padding:11px 13px!important;box-shadow:none!important}
.fs-photo-editor .fs-editor-add-top{display:none!important}
.fs-photo-editor .fs-edit-workspace{background:#f7f7f9!important;padding:18px 18px 30px!important;overflow:hidden!important}
.fs-photo-editor .fs-edit-stage{width:min(calc(100vw - 62px),calc((100dvh - 260px)*0.5625),420px)!important;min-width:120px!important;border-radius:4px!important;box-shadow:0 8px 25px #00000018!important;overflow:visible!important}
.fs-photo-editor .fs-edit-panel{background:#fff!important;color:#25252b!important;border-top:1px solid #eeeef2!important;padding:9px 12px calc(10px + env(safe-area-inset-bottom,0px))!important;box-shadow:none!important;gap:5px!important}
.fs-photo-editor .fs-simple-tools{display:flex!important;justify-content:space-around!important;gap:4px!important}
.fs-photo-editor .fs-simple-tool{min-height:46px!important;min-width:58px!important;flex:1!important;padding:5px 3px!important;border:0!important;background:transparent!important;color:#303039!important;border-radius:10px!important;box-shadow:none!important;font-size:11px!important;font-weight:600!important}
.fs-photo-editor .fs-simple-tool svg{width:21px!important;height:21px!important}
.fs-photo-editor .fs-simple-tool.chosen{background:#f1ebff!important;color:#7132db!important}
.fs-photo-editor .fs-simple-options{background:#fff!important;color:#20202a!important;box-shadow:none!important;border-color:#eee!important}
.fs-photo-editor .fs-simple-option-button{background:#f3f3f6!important;color:#24242a!important;border-color:#e7e7ed!important}
.fs-photo-editor .fs-edit-hint{display:none!important}
.fs-photo-editor .fs-canva-toolbar{top:-59px!important;border:1px solid #ededf1!important;box-shadow:0 4px 14px #00000016!important}
.fs-photo-editor .fs-canva-toolbar.hidden{display:none!important}
.fs-photo-editor .fs-canva-toolbar button{font-size:21px!important}
.fs-photo-editor .fs-edit-text.selected{outline:2px solid #9747ff!important}
@media(max-height:730px){.fs-photo-editor .fs-edit-stage{width:min(calc(100vw - 80px),calc((100dvh - 235px)*0.5625),400px)!important}}

/* Preview maior, aproveitando a área disponível sem painéis extras. */
.fs-photo-editor .fs-edit-workspace{padding:8px 9px 12px!important;min-height:0!important}
.fs-photo-editor .fs-edit-stage{width:min(calc(100vw - 24px),calc((100dvh - 164px)*0.5625),520px)!important;min-width:150px!important}
.fs-photo-editor .fs-edit-panel.fs-simple-empty{display:none!important}
.fs-photo-editor:has(.fs-edit-inline-input:not(.hidden)) .fs-edit-panel{display:none!important}
.fs-photo-editor:has(.fs-edit-inline-input:not(.hidden)) .fs-edit-top{display:none!important}
.fs-photo-editor:has(.fs-edit-inline-input:not(.hidden)) .fs-edit-workspace{padding:8px!important;align-items:flex-start!important}
.fs-photo-editor:has(.fs-edit-inline-input:not(.hidden)) .fs-edit-stage{width:min(calc(100vw - 22px),calc((100dvh - 160px)*0.5625),520px)!important}
.fs-photo-editor .fs-edit-inline-input{background:transparent!important;border:1px dashed #9a59e8!important;outline:2px solid #9747ff!important;outline-offset:3px!important;border-radius:4px!important;box-shadow:none!important;padding:3px!important}
.fs-photo-editor .fs-edit-inline-input::placeholder{color:rgba(255,255,255,.8)!important}
@media(max-height:760px){.fs-photo-editor .fs-edit-stage{width:min(calc(100vw - 22px),calc((100dvh - 155px)*0.5625),490px)!important}}

/* Miniaturas reais de cada estilo, em vez de botões apenas com texto. */
.fs-photo-editor .fs-edit-styles.fs-simple-style-options{display:flex!important;flex-wrap:nowrap!important;gap:10px!important;overflow-x:auto!important;overscroll-behavior-x:contain!important;scroll-snap-type:x proximity!important;padding:9px 3px 12px!important;scrollbar-width:none}
.fs-photo-editor .fs-edit-styles::-webkit-scrollbar{display:none}
.fs-photo-editor .fs-edit-style.fs-style-preview-card{flex:0 0 98px!important;width:98px!important;min-height:104px!important;display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:flex-start!important;gap:6px!important;border:1px solid #e3e3e8!important;background:#fff!important;color:#34343c!important;border-radius:13px!important;padding:7px!important;box-shadow:none!important;scroll-snap-align:start!important;font-size:11px!important;font-weight:600!important;white-space:normal!important;line-height:1.2!important}
.fs-photo-editor .fs-edit-style.fs-style-preview-card.chosen{border:2px solid #9747ff!important;background:#f9f5ff!important;color:#5224a0!important;padding:6px!important}
.fs-photo-editor .fs-style-preview{display:flex;align-items:center;justify-content:center;width:82px;height:60px;border-radius:8px;background:#68686d;overflow:hidden}
.fs-photo-editor .fs-style-preview span{font:800 32px/1 Arial,sans-serif;color:#fff;letter-spacing:-2px}
.fs-photo-editor .fs-style-preview--none span{text-shadow:none}
.fs-photo-editor .fs-style-preview--plain span{text-shadow:1px 2px 3px #0009}
.fs-photo-editor .fs-style-preview--shadow span{text-shadow:2px 4px 2px #000,0 0 7px #000}
.fs-photo-editor .fs-style-preview--dark span{background:#141419b8;padding:4px 9px;border-radius:4px;text-shadow:none}
.fs-photo-editor .fs-style-preview--light span{background:#ffffffed;color:#222;padding:4px 9px;border-radius:4px;text-shadow:none}
.fs-photo-editor .fs-style-preview--outline span{-webkit-text-stroke:1.8px #151515;text-shadow:none}
.fs-photo-editor .fs-style-preview-label{display:block;text-align:center;max-width:100%;font-size:11px!important;line-height:1.2!important}

/* Identidade Filtros Studio: painel azul com controles contrastantes. */
.fs-photo-editor{background:#eef2fa!important;color:#15265d!important}
.fs-photo-editor .fs-edit-top{background:#fff!important;border-bottom:1px solid #dfe5f3!important}
.fs-photo-editor .fs-edit-panel{background:#001893!important;color:#fff!important;border-top:1px solid #3654d2!important;box-shadow:0 -3px 16px #00115c19!important}
.fs-photo-editor .fs-simple-tool{background:#1533a4!important;color:#fff!important;border:1px solid #5369c9!important;box-shadow:none!important;opacity:1!important}
.fs-photo-editor .fs-simple-tool svg,.fs-photo-editor .fs-simple-tool span{color:inherit!important;opacity:1!important;stroke:currentColor!important}
.fs-photo-editor .fs-simple-tool.chosen{background:#fff!important;color:#001893!important;border-color:#fff!important}
.fs-photo-editor .fs-simple-tool:disabled{background:#233e9d!important;color:#cdd7ff!important;border-color:#5369b8!important;opacity:.72!important}
.fs-photo-editor .fs-simple-panel .fs-simple-options{background:#0a238c!important;border:1px solid #4b61ba!important;box-shadow:none!important}
.fs-photo-editor .fs-simple-panel .fs-simple-option-button{background:#18369b!important;color:#fff!important;border:1px solid #6478d0!important}
.fs-photo-editor .fs-edit-fonts button{color:#fff!important}
.fs-photo-editor .fs-edit-style.fs-style-preview-card{background:#fff!important;color:#222637!important}
.fs-photo-editor .fs-edit-style.fs-style-preview-card.chosen{background:#f4edff!important;color:#5822a8!important}
.fs-photo-editor .fs-edit-workspace{background:#eef2fa!important}
.fs-photo-editor .fs-canva-handle-scale{width:17px!important;height:30px!important;right:-11px!important;border-width:1.5px!important}
.fs-photo-editor .fs-canva-handle-rotate{width:31px!important;height:31px!important;bottom:-46px!important;font-size:20px!important}
.fs-photo-editor .fs-edit-inline-input{background:transparent!important;color:#fff!important;-webkit-text-fill-color:currentColor!important}
.fs-photo-editor .fs-edit-inline-input::placeholder{color:#fff!important;opacity:.9!important}
@media(max-width:430px){.fs-photo-editor .fs-edit-panel{padding:9px 10px calc(10px + env(safe-area-inset-bottom,0px))!important}.fs-photo-editor .fs-simple-tool{min-height:49px!important;font-size:12px!important}}

.fs-photo-editor .fs-canva-handle-scale{width:32px!important;height:32px!important;right:-22px!important;top:100%!important;border-radius:50%!important;transform:translateY(-40%)!important;font-size:23px!important;font-weight:600!important}
.fs-photo-editor .fs-edit-panel .fs-simple-tools{display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr))!important}
.fs-photo-editor .fs-simple-tool{font-size:11px!important;min-width:0!important}
.fs-photo-editor .fs-simple-tool span{font-size:11px!important}

/* Fundo do editor na identidade azul; foto segue intacta. */
.fs-photo-editor{background:#061d78!important;color:#fff!important}
.fs-photo-editor .fs-edit-workspace{background:linear-gradient(145deg,#122d91 0%,#061b72 100%)!important}
.fs-photo-editor .fs-edit-top{background:#071e7b!important;color:#fff!important;border-bottom:1px solid #29449f!important}
.fs-photo-editor .fs-edit-top-title{color:#fff!important}
.fs-photo-editor .fs-edit-top .fs-edit-top-back{color:#fff!important}
.fs-photo-editor .fs-edit-top .fs-edit-top-done{background:#fff!important;color:#071e7b!important}
.fs-photo-editor .fs-edit-panel{background:#071e7b!important;border-top:1px solid #344ba5!important}
.fs-photo-editor .fs-edit-panel .fs-simple-tools{grid-template-columns:repeat(3,minmax(0,1fr))!important}
.fs-photo-editor .fs-canva-handle{width:29px!important;height:29px!important;background:#fff!important;color:#6433c6!important;border:1.5px solid #9a68f4!important;box-shadow:0 1px 5px #0003!important}
.fs-photo-editor .fs-canva-handle-scale{right:-17px!important;top:100%!important;transform:translateY(-50%)!important;border-radius:8px!important}
.fs-photo-editor .fs-canva-handle-rotate{left:50%!important;bottom:-44px!important;transform:translateX(-50%)!important;border-radius:50%!important}
.fs-photo-editor .fs-canva-handle svg{width:17px!important;height:17px!important;pointer-events:none}

.fs-photo-editor .fs-canva-delete{position:absolute!important;left:-16px!important;top:-17px!important;display:grid!important;place-items:center!important;width:30px!important;height:30px!important;border:1.5px solid #a16bf0!important;border-radius:50%!important;background:#fff!important;color:#6d37bd!important;box-shadow:0 2px 7px #0003!important;z-index:8!important;cursor:pointer!important;touch-action:manipulation!important;padding:0!important}
.fs-photo-editor .fs-canva-delete svg{pointer-events:none!important}

/* Prévia de foto: imagem protagonista, botões compactos, sem excesso de área vazia. */
.client-app.is-preview .fs-result-compact{gap:14px!important;width:100%!important;max-width:520px!important;margin:0 auto!important;padding:0 10px 8px!important;box-sizing:border-box!important}
.client-app.is-preview .fs-result-picture{width:min(calc(100vw - 54px),calc((100dvh - 370px)*.5625),410px)!important;min-width:210px!important;max-width:100%!important;aspect-ratio:9/16!important;border-radius:13px!important;box-shadow:0 9px 26px #0003!important}
.client-app.is-preview .fs-result-buttons{width:min(100%,440px)!important;gap:8px!important}
.client-app.is-preview .fs-result-buttons button{min-height:46px!important;border-radius:13px!important;font-size:14px!important}
.client-app.is-preview .fs-result-buttons .fs-result-premium{min-height:49px!important}
.client-app.is-preview .fs-result-buttons .fs-result-retry{min-height:40px!important}
@media(max-height:760px){.client-app.is-preview .fs-result-picture{width:min(calc(100vw - 62px),calc((100dvh - 315px)*.5625),380px)!important;min-width:175px!important}.client-app.is-preview .fs-result-compact{gap:10px!important}}

/* 2026-11-16: previews larger in both framing and final result screens. */
.fs-frame-workspace{gap:9px!important;padding:6px 10px 12px!important}
.fs-frame-stage{width:min(calc(100vw - 26px),calc((100dvh - 255px)*.5625),520px)!important;max-width:100%!important}
.fs-frame-stage[data-format="feed"]{width:min(calc(100vw - 26px),calc((100dvh - 255px)*.8),520px)!important}
.fs-frame-hint{margin:0!important;padding:7px 10px!important;font-size:11px!important}
.client-app.is-preview .client-content{padding:4px 12px 5px!important;justify-content:center!important}
.client-app.is-preview .fs-result-compact{gap:9px!important;padding:0 4px!important}
.client-app.is-preview .fs-result-picture{width:min(calc(100vw - 34px),calc((100dvh - 325px)*.5625),490px)!important;min-width:0!important;max-width:100%!important}
.client-app.is-preview .fs-result-buttons{gap:7px!important}
.client-app.is-preview .fs-result-buttons button{min-height:43px!important}
.client-app.is-preview .fs-result-buttons .fs-result-premium{min-height:47px!important}
.client-app.is-preview .fs-result-buttons .fs-result-retry{min-height:37px!important}
@media(max-height:720px){
.fs-frame-stage{width:min(calc(100vw - 28px),calc((100dvh - 225px)*.5625),480px)!important}
.fs-frame-stage[data-format="feed"]{width:min(calc(100vw - 28px),calc((100dvh - 225px)*.8),480px)!important}
.client-app.is-preview .fs-result-picture{width:min(calc(100vw - 36px),calc((100dvh - 290px)*.5625),440px)!important}
}

/* Teste: navegação numerada sobre a câmera, sem miniaturas. */
.client-app.is-camera .client-camera-header{display:flex!important;align-items:center!important;justify-content:flex-start!important}
.client-app.is-camera .client-camera-header .client-top-filters{display:none!important}
.client-viewfinder{position:relative!important}
.client-numbered-filter-rail{position:absolute!important;right:8px!important;top:50%!important;transform:translateY(-50%)!important;z-index:12!important;display:flex!important;flex-direction:column!important;align-items:center!important;gap:9px!important;max-height:75%!important;overflow-y:auto!important;overscroll-behavior:contain!important;padding:5px 2px!important;scrollbar-width:none!important;pointer-events:auto!important}
.client-numbered-filter-rail::-webkit-scrollbar{display:none}
.client-numbered-filter{display:grid!important;place-items:center!important;flex:0 0 auto!important;width:38px!important;height:38px!important;min-width:38px!important;min-height:38px!important;border-radius:50%!important;background:#001893!important;color:#fff!important;border:1px solid #ffffff55!important;box-shadow:0 2px 9px #0005!important;font:700 14px/1 Inter,system-ui,sans-serif!important;padding:0!important}
.client-numbered-filter.active{background:#fff!important;color:#001893!important;border:2px solid #001893!important}
.client-numbered-filter .client-filter-circle,.client-numbered-filter .client-filter-name{display:none!important}
.client-numbered-empty{font-size:10px;color:#fff;background:#001893b8;border-radius:9px;padding:7px}
@media(max-width:380px){.client-numbered-filter{width:34px!important;height:34px!important;min-width:34px!important;min-height:34px!important}.client-numbered-filter-rail{right:5px!important;gap:7px!important}}

/* Mais área útil da câmera, sem deformar o PNG 9:16. */
.client-app.is-camera .client-camera-screen{max-width:540px!important}
.client-app.is-camera .client-viewfinder-wrap{max-width:540px!important}
.client-app.is-camera .client-viewfinder{
  width:min(calc(100vw - 24px),calc((100dvh - 260px)*.5625),510px)!important;
  max-width:100%!important;
}
.client-app.is-camera:has(.client-gallery-finish) .client-viewfinder{
  width:min(calc(100vw - 24px),calc((100dvh - 290px)*.5625),510px)!important;
}
.client-app.is-camera .client-numbered-filter{-webkit-touch-callout:none!important;user-select:none!important;-webkit-user-select:none!important;touch-action:pan-y!important}
.client-app.is-camera .client-photo-controls{margin:5px auto 5px!important}
@media(max-height:700px){
 .client-app.is-camera .client-viewfinder{width:min(calc(100vw - 24px),calc((100dvh - 230px)*.5625),470px)!important}
}

/* Ajuste de proporção da câmera e limpeza visual dos seletores numerados. */
.client-app.is-camera .client-viewfinder{
 width:min(calc(100vw - 16px),calc((100dvh - 190px)*.5625),520px)!important;
}
.client-app.is-camera:has(.client-gallery-finish) .client-viewfinder{
 width:min(calc(100vw - 16px),calc((100dvh - 215px)*.5625),520px)!important;
}
.client-app.is-camera .client-numbered-filter-rail{
 overflow-x:visible!important;
 padding:6px 5px!important;
 filter:none!important;
 background:transparent!important;
 box-shadow:none!important;
}
.client-app.is-camera .client-numbered-filter{
 appearance:none!important;-webkit-appearance:none!important;
 background:#001893!important;color:#fff!important;
 border:1px solid rgba(255,255,255,.32)!important;
 outline:0!important;box-shadow:none!important;
 filter:none!important;transform:none!important;
 backdrop-filter:none!important;-webkit-backdrop-filter:none!important;
 text-shadow:none!important;
}
.client-app.is-camera .client-numbered-filter.active{
 background:#fff!important;color:#001893!important;
 border:2px solid #001893!important;
}
.client-app.is-camera .client-numbered-filter::before,
.client-app.is-camera .client-numbered-filter::after{
 content:none!important;display:none!important;
}
.client-app.is-camera .client-numbered-filter:focus:not(:focus-visible){outline:none!important}
@media(max-height:700px){
 .client-app.is-camera .client-viewfinder{
  width:min(calc(100vw - 16px),calc((100dvh - 185px)*.5625),480px)!important;
 }
}

/* Câmera sem cabeçalho: menu flutuante sobre a imagem, prévia máxima 9:16. */
.client-app.is-camera .client-content{
 padding:2px 6px calc(5px + env(safe-area-inset-bottom,0px))!important;
}
.client-app.is-camera .client-camera-screen{
 width:100%!important;max-width:540px!important;gap:0!important;
}
.client-app.is-camera .client-camera-screen .client-viewfinder-wrap{
 width:100%!important;max-width:540px!important;margin:0 auto 5px!important;
}
.client-app.is-camera .client-viewfinder{
 width:min(calc(100vw - 12px),calc((100dvh - 155px)*.5625),520px)!important;
 max-width:100%!important;aspect-ratio:9/16!important;
 border:1px solid rgba(255,255,255,.65)!important;
 border-radius:15px!important;box-shadow:none!important;
 position:relative!important;
}
.client-app.is-camera:has(.client-gallery-finish) .client-viewfinder{
 width:min(calc(100vw - 12px),calc((100dvh - 210px)*.5625),520px)!important;
}
.client-app.is-camera .client-viewfinder .client-camera-floating-menu{
 position:absolute!important;top:10px!important;left:10px!important;
 z-index:16!important;display:grid!important;place-items:center!important;
 width:43px!important;height:43px!important;min-width:43px!important;min-height:43px!important;
 padding:0!important;margin:0!important;border-radius:13px!important;
 color:#001893!important;background:#fff!important;border:1px solid #fff!important;
 box-shadow:0 2px 9px #0003!important;
}
.client-app.is-camera .client-photo-controls{margin:4px auto 4px!important}
@media(max-height:700px){
 .client-app.is-camera .client-viewfinder{
  width:min(calc(100vw - 12px),calc((100dvh - 145px)*.5625),480px)!important;
 }
}

/* Margem superior discreta; o menu da câmera foi substituído pelo Voltar. */
.client-app.is-camera .client-content{
 padding-top:12px!important;
}
.client-app.is-camera .client-viewfinder{
 width:min(calc(100vw - 12px),calc((100dvh - 175px)*.5625),520px)!important;
}
@media(max-height:700px){
 .client-app.is-camera .client-viewfinder{
  width:min(calc(100vw - 12px),calc((100dvh - 165px)*.5625),480px)!important;
 }
}

/* Espaçamento visual equilibrado entre topo, prévia e controles. */
.client-app.is-camera .client-content{
 padding-top:28px!important;
}
.client-app.is-camera .client-viewfinder{
 width:min(calc(100vw - 12px),calc((100dvh - 191px)*.5625),520px)!important;
}
@media(max-height:700px){
 .client-app.is-camera .client-content{padding-top:20px!important}
 .client-app.is-camera .client-viewfinder{
  width:min(calc(100vw - 12px),calc((100dvh - 173px)*.5625),480px)!important;
 }
}

/* Identidade compacta e integrada ao topo da câmera. */
.client-app.is-camera .fs-camera-brand{
 display:flex;align-items:center;justify-content:center;gap:9px;
 width:max-content;max-width:calc(100% - 24px);
 margin:0 auto 11px;padding:0;color:#fff;
 background:transparent;border:0;box-shadow:none;
}
.client-app.is-camera .fs-camera-brand img{
 display:block;width:30px;height:30px;object-fit:contain;
 border-radius:8px;flex:none;
}
.client-app.is-camera .fs-camera-brand span{display:flex;flex-direction:column;gap:1px;min-width:0}
.client-app.is-camera .fs-camera-brand strong{font-size:14px;font-weight:800;letter-spacing:.015em;line-height:1.1}
.client-app.is-camera .fs-camera-brand small{font-size:8px;font-weight:650;letter-spacing:.09em;line-height:1.2;opacity:.78}
.client-app.is-camera .client-content{padding-top:13px!important}
.client-app.is-camera .client-viewfinder[data-filter-format="story"]{
 aspect-ratio:9/16!important;
 width:min(calc(100vw - 12px),calc((100dvh - 202px)*.5625),520px)!important;
}
.client-app.is-camera .client-viewfinder[data-filter-format="feed"]{
 aspect-ratio:4/5!important;
 width:min(calc(100vw - 12px),calc((100dvh - 202px)*.8),520px)!important;
}
.client-app.is-camera:has(.client-gallery-finish) .client-viewfinder[data-filter-format="feed"]{
 width:min(calc(100vw - 12px),calc((100dvh - 242px)*.8),520px)!important;
}
/* O PNG sempre cabe inteiro na área de visualização. */
.client-app.is-camera .client-viewfinder #cameraOverlay{
 width:100%!important;height:100%!important;object-fit:fill!important;
}
/* Respeitar a proporção do arquivo em resultado e edição. */
.client-app.is-preview .fs-result-picture{
 aspect-ratio:var(--photo-ratio,9/16)!important;
 width:min(calc(100vw - 28px),calc((100dvh - 365px)*var(--photo-width-ratio, .5625)),450px)!important;
 max-width:100%!important;
}
.client-app.is-preview .fs-result-picture img{object-fit:contain!important}
.fs-photo-editor .fs-edit-stage{
 aspect-ratio:var(--photo-ratio,9/16)!important;
 width:min(calc(100vw - 20px),420px)!important;
 max-height:calc(100dvh - 290px)!important;
}
.fs-photo-editor .fs-edit-base{object-fit:contain!important}
@media(max-height:700px){
 .client-app.is-camera .fs-camera-brand{margin-bottom:7px}
 .client-app.is-camera .client-viewfinder[data-filter-format="story"]{
  width:min(calc(100vw - 12px),calc((100dvh - 188px)*.5625),480px)!important;
 }
 .client-app.is-camera .client-viewfinder[data-filter-format="feed"]{
  width:min(calc(100vw - 12px),calc((100dvh - 188px)*.8),480px)!important;
 }
}

/* Cards de estilos integrados ao azul do aplicativo, sem blocos brancos. */
.fs-photo-editor .fs-edit-style.fs-style-preview-card{
 background:rgba(255,255,255,.065)!important;
 border:1px solid rgba(255,255,255,.25)!important;
 color:#fff!important;
 box-shadow:none!important;
}
.fs-photo-editor .fs-edit-style.fs-style-preview-card.chosen{
 background:rgba(255,255,255,.15)!important;
 border:2px solid #d9b7ff!important;
 color:#fff!important;
}
.fs-photo-editor .fs-style-preview{
 background:rgba(0,0,0,.18)!important;
 border:1px solid rgba(255,255,255,.14);
}
.fs-photo-editor .fs-style-preview span{
 color:var(--preview-text-color,#fff)!important;
}
.fs-photo-editor .fs-style-preview--light span{
 color:#121928!important;
}
.fs-photo-editor .fs-style-preview-label{color:inherit!important}
.fs-photo-editor .fs-edit-font.chosen{
 background:rgba(255,255,255,.16)!important;
 color:#fff!important;
 border-color:#d9b7ff!important;
}

/* Paleta compacta do efeito: integra-se ao painel azul sem cartões brancos. */
.fs-photo-editor .fs-effect-header{display:flex;justify-content:space-between;gap:12px;color:#fff;font-size:12px;font-weight:700;padding:3px 4px 5px}
.fs-photo-editor .fs-effect-colors{display:flex;align-items:center;gap:11px;overflow-x:auto;scrollbar-width:none;padding:9px 5px 7px;min-height:51px}
.fs-photo-editor .fs-effect-colors::-webkit-scrollbar{display:none}
.fs-photo-editor .fs-effect-swatch{flex:0 0 32px;width:32px;height:32px;border-radius:50%;border:2px solid rgba(255,255,255,.65);background:var(--swatch)!important;box-shadow:none!important;padding:0}
.fs-photo-editor .fs-effect-swatch.chosen{outline:2px solid #cf9cff;outline-offset:3px}
.fs-photo-editor .fs-effect-custom{flex:0 0 34px;width:34px;height:34px;position:relative;border-radius:50%;overflow:hidden;border:1px solid #ffffffa8;background:conic-gradient(red,yellow,lime,cyan,blue,magenta,red);display:grid;place-items:center}
.fs-photo-editor .fs-effect-custom input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
.fs-photo-editor .fs-effect-custom span{pointer-events:none;color:#fff;text-shadow:0 1px 4px #000;font-size:20px}
.fs-photo-editor .fs-edit-text-plain span{text-shadow:0 1px 6px var(--effect-soft,#000a),0 1px 2px var(--effect-soft,#0009)}
.fs-photo-editor .fs-edit-text-shadow span{text-shadow:2px 3px 4px var(--effect-strong,#000f),0 0 8px var(--effect-soft,#000a)}
.fs-photo-editor .fs-edit-text-dark span{background:var(--effect-band,#000c)}
.fs-photo-editor .fs-edit-text-light span{background:var(--effect-band,#fffffff0)}
.fs-photo-editor .fs-edit-text-outline span{-webkit-text-stroke:.065em var(--effect-color,#000)}
.fs-photo-editor .fs-style-preview--plain span{text-shadow:1px 2px 3px var(--effect-soft,#0009)}
.fs-photo-editor .fs-style-preview--shadow span{text-shadow:2px 4px 2px var(--effect-strong,#000),0 0 7px var(--effect-soft,#000)}
.fs-photo-editor .fs-style-preview--dark span{background:var(--effect-band,#000c)}
.fs-photo-editor .fs-style-preview--light span{background:var(--effect-band,#fffffff0)}
.fs-photo-editor .fs-style-preview--outline span{-webkit-text-stroke:1.8px var(--effect-color,#000)}

/* Editor: o palco acompanha a proporção real (9:16 ou 4:5), sem quadro externo.
   A largura é limitada pela altura disponível, nunca pela altura fixa do CSS antigo. */
.fs-photo-editor .fs-edit-workspace{
  padding:8px 8px 10px!important;
  min-height:0!important;
  align-items:center!important;
  justify-content:center!important;
  overflow:hidden!important;
}
.fs-photo-editor .fs-edit-stage,
.fs-photo-editor .fs-edit-stage[data-format="story"],
.fs-photo-editor .fs-edit-stage[data-format="feed"]{
  box-sizing:border-box!important;
  flex:0 0 auto!important;
  width:min(calc(100% - 2px),calc((100dvh - 210px)*var(--editor-ratio,.5625)),520px)!important;
  height:auto!important;
  min-width:0!important;
  max-width:100%!important;
  max-height:none!important;
  aspect-ratio:var(--photo-ratio,9/16)!important;
  border:0!important;
  border-radius:8px!important;
  box-shadow:none!important;
  background:transparent!important;
  overflow:visible!important;
}
.fs-photo-editor .fs-edit-base{
  width:100%!important;
  height:100%!important;
  object-fit:fill!important;
  border-radius:8px!important;
}
@media(max-height:760px){
  .fs-photo-editor .fs-edit-stage,
  .fs-photo-editor .fs-edit-stage[data-format="story"],
  .fs-photo-editor .fs-edit-stage[data-format="feed"]{
    width:min(calc(100% - 2px),calc((100dvh - 190px)*var(--editor-ratio,.5625)),520px)!important;
  }
}

/* Confirmação explícita ao lado do texto, acessível por toque em iOS/Android. */
.fs-photo-editor .fs-edit-confirm{position:absolute;z-index:8;transform:translate(-50%,-50%);width:42px;height:42px;border-radius:50%;border:2px solid #fff;background:#12a66a;color:#fff;font-size:24px;font-weight:800;line-height:1;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 14px rgba(0,0,0,.3);touch-action:manipulation;-webkit-tap-highlight-color:transparent;cursor:pointer}
.fs-photo-editor .fs-edit-confirm.hidden{display:none!important}
.fs-photo-editor .fs-edit-confirm:focus-visible{outline:3px solid #fff;outline-offset:2px}

/* Ação contextual para criar texto apenas quando a pessoa desejar. */
.fs-photo-editor .fs-edit-add-here{position:absolute;z-index:7;transform:translate(-50%,-50%);display:flex;align-items:center;gap:6px;padding:7px 11px 7px 8px;max-width:90%;min-height:42px;border:1px solid rgba(255,255,255,.8);border-radius:999px;background:rgba(0,24,147,.94);color:#fff;box-shadow:0 4px 18px rgba(0,0,0,.3);font-size:12px;font-weight:750;white-space:nowrap;touch-action:manipulation;-webkit-tap-highlight-color:transparent;cursor:pointer}
.fs-photo-editor .fs-edit-add-here>span:first-child{display:grid;place-items:center;background:#fff;color:#001893;border-radius:50%;width:25px;height:25px;font-size:23px;line-height:1;font-weight:500;flex:none}
.fs-photo-editor .fs-edit-add-here:focus-visible{outline:3px solid #fff;outline-offset:3px}

/* Confirmação compacta, discreta e com alvo de toque confortável. */
.fs-photo-editor .fs-edit-confirm{width:30px;height:30px;min-width:30px;min-height:30px;border:1px solid rgba(255,255,255,.7);background:rgba(25,36,56,.82);color:#fff;font-size:17px;font-weight:600;box-shadow:0 2px 8px rgba(0,0,0,.22);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}

/* Check verde, pequeno e discreto; mantém confirmação automática ao tocar fora. */
.fs-photo-editor .fs-edit-confirm{color:#54e0a0;background:rgba(25,36,56,.86);border-color:rgba(255,255,255,.58)}
`;

function ensurePhotoEditorStyles(){
  if(document.getElementById('fs-photo-editor-inline-style'))return;
  const el=document.createElement('style');
  el.id='fs-photo-editor-inline-style';
  el.textContent=PHOTO_EDITOR_INLINE_STYLES;
  document.head.appendChild(el);
}

/* Cadastro inteligente reutiliza empresas, categorias e o armazenamento privado existentes. */
function smartTemplateOf(filter,height){return normalizeSmartTemplate(filter?.smart_template,height);}
function smartDraftTemplate(filter,height){const base=smartTemplateOf(filter,height);return base||{version:1,height:height||1920,layers:[],fonts:[]};}
function smartAdminCategories(companyId,selected){return app.categories.filter(c=>c.company_id===companyId).map(c=>option(c.id,c.name,c.id===selected)).join('');}
function disposeSmartStage(){if(app.smartStage){app.smartStage.destroy();app.smartStage=null;}}
function clearSmartAdmin(){disposeSmartStage();const d=app.smartAdmin;if(d?.ownUrl&&d.url)URL.revokeObjectURL(d.url);app.smartAdmin=null;}
async function openSmartAdmin(filterId=null,seed=null){
  if(app.profile?.role!=='admin')return;
  const record=app.filters.find(f=>f.id===filterId)||null;
  clearSmartAdmin();clearFilterDraftUrl();clearFilterBatch();app.modal=null;
  const companyId=record?.company_id||seed?.companyId||app.filterLibraryCompanyId||app.companies[0]?.id||'';
  const categoryId=record?.category_id||seed?.categoryId||app.categories.find(c=>c.company_id===companyId)?.id||'';
  const d={record,name:record?.name||seed?.name||'',companyId,categoryId,file:seed?.file||null,url:null,ownUrl:false,height:record?.smart_template?.height||1920,type:record?.smart_template||seed?.file?'editable':'standard',model:smartDraftTemplate(record),selected:null,saving:false};
  app.smartAdmin=d;app.page='smart-admin';render();window.scrollTo(0,0);
  try{
    if(d.file){const format=await validatePNG(d.file);d.height=format.height;d.url=URL.createObjectURL(d.file);d.ownUrl=true;}
    else if(record){d.url=await mediaUrl(record);const im=new Image();await new Promise((resolve,reject)=>{im.onload=resolve;im.onerror=reject;im.src=d.url});d.height=filterFormatOrLegacy(im.naturalWidth,im.naturalHeight).height;}
    if(app.smartAdmin!==d){if(d.ownUrl&&d.url)URL.revokeObjectURL(d.url);return;}
    d.model=smartDraftTemplate(record,d.height);
    if(app.page==='smart-admin')render();
  }catch(error){toast(errorMessage(error))}
}
function adminSmartView(){
  const d=app.smartAdmin;if(!d)return '<div class="card">Carregando editor...</div>';
  const h=d.height,fmt=h===1350?'feed':'story';
  return header('BIBLIOTECA',d.record?'Editar filtro':'Cadastrar filtro','Crie um PNG tradicional ou configure textos que o cliente poderá editar.', '<button type="button" class="btn" data-act="smart-admin-back">Voltar aos filtros</button>')+
  `<div class="fs-smart-admin-grid">
    <section class="card"><h2>Configuração</h2><div class="form">
      <div class="field"><label for="smartName">Nome do filtro</label><input id="smartName" maxlength="120" value="${escapeHtml(d.name)}"></div>
      <div class="field"><label for="smartCompany">Empresa</label><select id="smartCompany" ${d.record?'disabled':''}>${companyOptions(d.companyId)}</select></div>
      <div class="field"><label for="smartCategory">Categoria</label><select id="smartCategory">${smartAdminCategories(d.companyId,d.categoryId)}</select></div>
      <div class="field"><label for="smartPNG">Arte base PNG</label><input id="smartPNG" type="file" accept="image/png,.png"><small>1080 × 1920 ou 1080 × 1350, transparente, até 12 MB.</small></div>
      <div class="field"><label>Formato identificado</label><strong id="smartFormat">${h===1350?'Feed · 1080 × 1350':'Stories · 1080 × 1920'}</strong></div>
      <div class="field"><label>Tipo de filtro</label><div class="fs-smart-type-options"><label><input type="radio" name="smartType" value="standard" ${d.type==='standard'?'checked':''}> PNG tradicional</label><label><input type="radio" name="smartType" value="editable" ${d.type==='editable'?'checked':''}> Com textos editáveis</label></div></div>
      <div class="fs-smart-form-actions"><button type="button" class="btn" id="smartDraft">Salvar rascunho</button><button type="button" class="btn btn-primary" id="smartPublish">Publicar filtro</button>${d.record?'<button type="button" class="btn" id="smartDuplicate">Duplicar filtro</button>':''}</div>
      <p class="muted">Rascunhos não aparecem aos clientes. Os filtros existentes continuam disponíveis.</p>${d.record?'<button class="small-action danger" type="button" data-act="remove-filter" data-id="'+escapeHtml(d.record.id)+'">Excluir filtro</button>':''}
    </div></section>
    <section class="card"><h2>Área de criação</h2>
      <div class="fs-smart-toolbar" id="smartToolbar" hidden role="group" aria-label="Formatar texto">
        <div class="fs-smart-tool-popover fs-smart-font-tool"><select id="smartFont" hidden></select><button type="button" id="smartFontPicker" class="btn fs-smart-font-trigger" aria-expanded="false" aria-controls="smartFontMenu"><span id="smartFontCurrent">Escolher fonte</span><span aria-hidden="true">⌄</span></button>
          <div id="smartFontMenu" class="fs-smart-font-menu" hidden><input id="smartFontSearch" type="search" placeholder="Buscar fonte..." autocomplete="off" aria-label="Buscar fonte"><div id="smartFontList" class="fs-smart-font-list" role="listbox" aria-label="Fontes disponíveis"></div><input id="smartFontFile" type="file" accept=".ttf,.otf,.woff,.woff2" hidden><button type="button" class="btn fs-smart-font-import" id="smartFontImport">Importar fonte</button></div>
        </div>
        <div class="fs-smart-size-tool"><button type="button" id="smartSmaller" aria-label="Diminuir tamanho">−</button><input type="number" min="12" max="500" id="smartSize" aria-label="Tamanho da fonte"><button type="button" id="smartLarger" aria-label="Aumentar tamanho">+</button></div>
        <label class="fs-smart-color-tool" title="Cor do texto"><span class="fs-smart-color-letter" aria-hidden="true">A</span><input type="color" id="smartColor" aria-label="Cor do texto"></label>
        <button type="button" id="smartBold" aria-label="Negrito" title="Negrito"><b>B</b></button>
        <button type="button" id="smartItalic" aria-label="Itálico" title="Itálico"><i>I</i></button>
        <button type="button" id="smartUnder" aria-label="Sublinhado" title="Sublinhado"><span style="text-decoration:underline">U</span></button>
        <button type="button" id="smartStrike" aria-label="Tachado" title="Tachado"><span style="text-decoration:line-through">S</span></button>
        <button type="button" id="smartCase" aria-label="Maiúsculas" title="Maiúsculas">aA</button>
        <button type="button" id="smartJustify" class="fs-smart-justify" aria-label="Alinhamento" title="Alinhamento"><span></span><span></span><span></span></button>
        <div class="fs-smart-tool-popover"><button type="button" id="smartEffects" aria-controls="smartEffectMenu" aria-expanded="false">Efeitos</button><div id="smartEffectMenu" class="fs-smart-effect-menu" hidden><div class="field"><label for="smartStroke">Contorno</label><input type="range" id="smartStroke" min="0" max="18"></div><div class="field"><label for="smartStrokeColor">Cor do contorno</label><input type="color" id="smartStrokeColor"></div><label class="fs-smart-shadow-choice"><input type="checkbox" id="smartShadow"> Sombra</label></div></div>
      </div>
      <div class="fs-smart-stage-wrap"><div class="fs-smart-stage" id="smartAdminStage" data-format="${fmt}">${d.url?'<img class="fs-smart-stage-img" src="'+escapeHtml(d.url)+'" alt="Arte PNG">':''}</div></div>
      <p class="muted">Clique para selecionar. Arraste o texto para mover, as alças laterais para ajustar a largura e o círculo do canto para alterar o tamanho. Dois cliques para digitar.</p>
    </section>
    <section class="card fs-smart-inspector"><h2>Camadas de texto</h2>
      <button type="button" class="btn btn-primary btn-full" id="smartAddLayer" ${d.type==='standard'?'disabled':''}>＋ Adicionar texto</button>
      <div class="fs-smart-layers" id="smartLayerList"></div>
      <div id="smartLayerEmpty" class="muted">Selecione ou adicione um texto.</div>
      <div class="form fs-smart-panel" id="smartLayerControls" hidden>
        <div class="field"><label for="smartText">Conteúdo</label><textarea id="smartText" maxlength="400" rows="3"></textarea></div>
        <div class="fs-smart-permissions"><strong>Permissões do cliente</strong><label><input type="checkbox" id="smartCanEdit"> Editar conteúdo</label><label><input type="checkbox" id="smartCanMove"> Mover texto</label><label><input type="checkbox" id="smartCanResize"> Redimensionar</label></div>
        <button class="btn" type="button" id="smartRemoveLayer">Excluir camada</button>
      </div>
    </section>
  </div>`;
}
function mountSmartAdmin(){
  const d=app.smartAdmin,stage=$('smartAdminStage');if(!d||!stage)return;
  const controls={text:'smartText',font:'smartFont',size:'smartSize',color:'smartColor',stroke:'smartStroke',strokeColor:'smartStrokeColor',shadow:'smartShadow',canEdit:'smartCanEdit',canMove:'smartCanMove',canResize:'smartCanResize'};
  const current=()=>d.model.layers.find(l=>l.id===d.selected);
  function fontOptions(){return [...SMART_FONT_CATALOG.map(f=>({id:f.name,label:f.name,category:f.category})),...['Arial','Georgia'].map(name=>({id:name,label:name,category:'Fontes do dispositivo'})),...d.model.fonts.map(f=>({...f,category:'Importadas'}))]}
  function updateFontTrigger(){const selected=current();const label=$('smartFontCurrent');const name=selected?.font;label.textContent=fontOptions().find(f=>f.id===name)?.label||'Escolher fonte';const style=smartFontStyle(name||'Montserrat',selected?.weight);label.style.fontFamily=style.family+', sans-serif';label.style.fontWeight=style.weight;
    for(const item of $('smartFontList').querySelectorAll('[role="option"]'))item.setAttribute('aria-selected',String(item.dataset.font===name));
  }
  function drawFontList(){
    const list=$('smartFontList'),query=$('smartFontSearch').value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
    list.replaceChildren();let group=null;
    for(const f of fontOptions()){
      if(query&&!f.label.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').includes(query))continue;
      if(group!==f.category){group=f.category;const head=document.createElement('div');head.className='fs-smart-font-section';head.textContent=group;list.append(head)}
      const btn=document.createElement('button');btn.type='button';btn.className='fs-smart-font-option';btn.dataset.font=f.id;btn.setAttribute('role','option');btn.setAttribute('aria-selected',String(current()?.font===f.id));
      const name=document.createElement('span'),sample=document.createElement('span');name.className='fs-font-label';name.textContent=f.label;sample.className='fs-font-sample';sample.textContent='Ação, café, você — R$ 129';const style=smartFontStyle(f.id,smartFontDefaultWeight(f.id));sample.style.fontFamily=style.family+', sans-serif';sample.style.fontWeight=style.weight;btn.append(name,sample);
      btn.onclick=async()=>{const chosen=current();if(!chosen)return;btn.disabled=true;try{await loadSmartFonts({...d.model,layers:[{...chosen,font:f.id,weight:smartFontDefaultWeight(f.id)}]});if(app.smartAdmin!==d||current()?.id!==chosen.id)return;const select=$('smartFont');select.value=f.id;select.dispatchEvent(new Event('input',{bubbles:true}));closeFontMenu();}catch{toast('Não foi possível carregar essa fonte. Tente novamente.')}finally{btn.disabled=false}};list.append(btn);
    }
    if(!list.childElementCount){const empty=document.createElement('p');empty.className='muted';empty.textContent='Nenhuma fonte encontrada.';list.append(empty)}
  }
  function closeFontMenu(){$('smartFontMenu').hidden=true;$('smartFontPicker').setAttribute('aria-expanded','false');}
  function refreshFonts(){const select=$('smartFont');select.replaceChildren();for(const f of fontOptions()){const o=document.createElement('option');o.value=f.id;o.textContent=f.label;select.append(o)}if(!$('smartFontMenu').hidden)drawFontList();updateFontTrigger();}
  $('smartFontPicker').onclick=()=>{if(!$('smartFontMenu').hidden)return closeFontMenu();closeEffects();$('smartFontMenu').hidden=false;$('smartFontPicker').setAttribute('aria-expanded','true');$('smartFontSearch').value='';drawFontList();};
  $('smartFontSearch').oninput=drawFontList;
  $('smartFontMenu').addEventListener('keydown',e=>{if(e.key==='Escape'){closeFontMenu();$('smartFontPicker').focus()}});
  function refreshList(){
    const list=$('smartLayerList');list.replaceChildren();if(d.type!=='editable')return;
    for(const l of d.model.layers){let b=document.createElement('button');b.type='button';b.className='fs-smart-layer-row'+(d.selected===l.id?' active':'');const span=document.createElement('span');span.textContent=l.text||'Texto vazio';b.append(span);b.onclick=()=>app.smartStage?.select(l.id);list.append(b)}
  }
  function refreshControls(l=current()){
    if(!l||d.type!=='editable'){d.selected=null;closeFontMenu();closeEffects();$('smartToolbar').hidden=true;$('smartLayerControls').hidden=true;$('smartLayerEmpty').hidden=false;return;}
    $('smartToolbar').hidden=false;$('smartLayerControls').hidden=false;$('smartLayerEmpty').hidden=true;
    for(const [key,id] of Object.entries(controls)){let el=$(id);if(el.type==='checkbox')el.checked=!!l[key];else if(document.activeElement!==el)el.value=l[key];}
    updateFontTrigger();updateToolbar(l);
  }
  function closeEffects(){$('smartEffectMenu').hidden=true;$('smartEffects').setAttribute('aria-expanded','false');}
  function updateToolbar(l){
    const color=$('smartColor');color.parentElement.style.setProperty('--smart-color',l.color);
    for(const [id,on] of [['smartBold',Number(l.weight)>=600],['smartItalic',l.italic],['smartUnder',l.underline],['smartStrike',l.strike],['smartCase',l.uppercase]])$(id).setAttribute('aria-pressed',String(!!on));
    const align=$('smartJustify');align.dataset.align=l.align;align.setAttribute('aria-label','Alinhamento: '+({left:'esquerda',center:'centro',right:'direita'}[l.align]||'centro')+'. Clique para alternar');
  }
  function patchStyle(values){const l=current();if(!l)return;app.smartStage?.flush();Object.assign(l,values);app.smartStage?.refresh();refreshControls(l);refreshList();}
  for(const [id,key] of [['smartItalic','italic'],['smartUnder','underline'],['smartStrike','strike'],['smartCase','uppercase']])$(id).onclick=()=>{const l=current();if(l)patchStyle({[key]:!l[key]})};
  $('smartBold').onclick=()=>{const l=current();if(l)patchStyle({weight:Number(l.weight)>=600?'400':'700'})};
  $('smartJustify').onclick=()=>{const l=current();if(l)patchStyle({align:{left:'center',center:'right',right:'left'}[l.align]||'center'})};
  $('smartSmaller').onclick=()=>{const l=current();if(l)patchStyle({size:Math.max(12,l.size-2)})};
  $('smartLarger').onclick=()=>{const l=current();if(l)patchStyle({size:Math.min(500,l.size+2)})};
  $('smartEffects').onclick=()=>{const menu=$('smartEffectMenu');if(!menu.hidden)return closeEffects();closeFontMenu();menu.hidden=false;$('smartEffects').setAttribute('aria-expanded','true')};
  $('smartEffectMenu').addEventListener('keydown',e=>{if(e.key==='Escape'){closeEffects();$('smartEffects').focus()}});
  function mount(){
    disposeSmartStage();if(d.type==='editable')app.smartStage=createSmartLayerEditor(stage,d.model,{admin:true,onChange:()=>refreshList(),onSelect:l=>{d.selected=l?.id||null;refreshControls(l);refreshList()}});
    $('smartAddLayer').disabled=d.type==='standard';refreshFonts();refreshList();refreshControls();if(d.selected)app.smartStage?.select(d.selected);
  }
  $('smartName').oninput=e=>d.name=e.target.value;$('smartCompany').onchange=e=>{d.companyId=e.target.value;$('smartCategory').innerHTML=smartAdminCategories(d.companyId,'');d.categoryId=$('smartCategory').value};
  $('smartCategory').onchange=e=>d.categoryId=e.target.value;
  for(const r of document.querySelectorAll('input[name="smartType"]'))r.onchange=e=>{if(e.target.checked){d.type=e.target.value;mount()}};
  $('smartPNG').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{const fmt=await validatePNG(file);if(app.smartAdmin!==d)return;if(d.ownUrl&&d.url)URL.revokeObjectURL(d.url);d.url=URL.createObjectURL(file);d.ownUrl=true;d.file=file;d.height=fmt.height;d.model=normalizeSmartTemplate(d.model,d.height)||smartDraftTemplate(null,d.height);if(!d.name.trim())d.name=file.name.replace(/\.png$/i,'');render()}catch(error){toast(errorMessage(error));e.target.value='';}};
  $('smartAddLayer').onclick=()=>{if(d.model.layers.length>=30)return toast('Limite de 30 textos por filtro.');const l=smartLayer('Novo texto',{y:Math.round(d.height*.48)});d.model.layers.push(l);app.smartStage?.select(l.id);app.smartStage?.refresh();};
  $('smartRemoveLayer').onclick=()=>{const i=d.model.layers.findIndex(l=>l.id===d.selected);if(i>=0){d.model.layers.splice(i,1);app.smartStage?.select(null);app.smartStage?.refresh()}};
  for(const [key,id] of Object.entries(controls)){
    const el=$(id);const number=el.type==='number'||el.type==='range';el.addEventListener(el.type==='number'?'change':'input',()=>{const l=current();if(!l)return;const val=el.type==='checkbox'?el.checked:number?Number(el.value):el.value;l[key]=val;if(key==='font')l.weight=smartFontDefaultWeight(val);const sanitized=normalizeSmartTemplate(d.model,d.height);if(sanitized)Object.assign(l,sanitized.layers.find(x=>x.id===l.id));app.smartStage?.refresh();refreshList();if(key==='font')updateFontTrigger();updateToolbar(l);});
  }
  $('smartFontImport').onclick=()=>$('smartFontFile').click();
  $('smartFontFile').onchange=async e=>{try{if(d.model.fonts.length>=3)throw Error('Até 3 fontes personalizadas por filtro.');const f=await readSmartFont(e.target.files[0]);if(app.smartAdmin!==d)return;d.model.fonts.push(f);if(current())current().font=f.id;refreshFonts();refreshControls();app.smartStage?.refresh();toast('Fonte importada. Use apenas arquivos com licença de uso apropriada.')}catch(error){toast(errorMessage(error))}finally{e.target.value=''}};
  $('smartDraft').onclick=()=>saveSmartAdmin(false);$('smartPublish').onclick=()=>saveSmartAdmin(true);
  if($('smartDuplicate'))$('smartDuplicate').onclick=async()=>{if(d.saving)return;try{let f=d.file;if(!f){const {data,error}=await api.storage.from('company-filters').download(d.record.storage_path);if(error)throw error;f=new File([data],d.name+'.png',{type:'image/png'});}await validatePNG(f);d.file=f;d.record=null;d.name+=' (cópia)';render();toast('Cópia criada. Escolha a empresa e salve.')}catch(error){toast(errorMessage(error))}};
  mount();
}
async function saveSmartAdmin(publish){
  const d=app.smartAdmin;if(!d||d.saving||app.profile?.role!=='admin')return;
  app.smartStage?.flush();
  if(!d.name.trim()||d.name.trim().length>120)return toast('Informe o nome do filtro.');
  if(!app.companies.some(c=>c.id===d.companyId)||!app.categories.some(c=>c.id===d.categoryId&&c.company_id===d.companyId))return toast('Selecione uma empresa e categoria válidas.');
  if(!d.file&&!d.record)return toast('Importe a arte base PNG.');
  if(!publish&&d.record?.active&&!confirm('Salvar como rascunho vai ocultar este filtro do cliente. Continuar?'))return;
  if(d.type==='editable'&&!d.model.layers.length)return toast('Adicione pelo menos um texto, ou selecione PNG tradicional.');
  let template=d.type==='editable'?normalizeSmartTemplate(d.model,d.height):null;
  d.saving=true;for(const el of [$('smartPublish'),$('smartDraft')])if(el)el.disabled=true;
  if(template){template.fonts=template.fonts.filter(f=>template.layers.some(l=>l.font===f.id));try{await loadSmartFonts(template)}catch(error){d.saving=false;for(const el of [$('smartPublish'),$('smartDraft')])if(el)el.disabled=false;return toast('Não foi possível carregar as fontes. Confira e tente novamente.');}}
  let newPath=null;
  try{
    if(d.file){await validatePNG(d.file);const path=d.companyId+'/'+id()+'.png';const {error}=await api.storage.from('company-filters').upload(path,d.file,{contentType:'image/png',upsert:false});if(error)throw error;newPath=path;}
    const payload={name:d.name.trim(),category_id:d.categoryId,active:publish,smart_template:template};if(newPath){payload.storage_path=newPath;if(d.record?.creative_design)payload.creative_design=null;}
    if(d.record){const {data,error}=await api.from('filters').update(payload).eq('id',d.record.id).eq('company_id',d.record.company_id).eq('storage_path',d.record.storage_path).select('id').single();if(error||!data)throw error||Error('O filtro foi alterado por outra sessão.');}
    else{payload.company_id=d.companyId;payload.sort_order=app.filters.filter(f=>f.category_id===d.categoryId).reduce((m,f)=>Math.max(m,Number(f.sort_order)||0),-1)+1;const {error}=await api.from('filters').insert(payload);if(error)throw error;}
  }catch(error){if(newPath)await api.storage.from('company-filters').remove([newPath]);d.saving=false;for(const el of [$('smartPublish'),$('smartDraft')])if(el)el.disabled=false;toast(errorMessage(error));return}
  if(d.record){if(newPath){await api.storage.from('company-filters').remove([d.record.storage_path]);if(app.images.has(d.record.id)){URL.revokeObjectURL(app.images.get(d.record.id));app.images.delete(d.record.id);}}clearSmartThumb(d.record.id);}
  clearSmartAdmin();app.page='filters';await loadData();toast(publish?'Filtro publicado para a empresa!':'Rascunho salvo. Não aparece para o cliente.');
}
// Each camera session owns copies; gestures never update the original record.
function resetSmartSession(){disposeSmartStage();app.smartSessions=new Map();}
function currentSmartSession(filter,height){
  const original=smartTemplateOf(filter,height);if(!original)return null;
  app.smartSessions||=new Map();if(!app.smartSessions.has(filter.id))app.smartSessions.set(filter.id,original);
  return app.smartSessions.get(filter.id);
}
function mountCameraSmart(filter,height){
  disposeSmartStage();const stage=document.querySelector('.client-viewfinder');
  const model=currentSmartSession(filter,height);if(stage&&model)app.smartStage=createSmartLayerEditor(stage,model,{original:smartTemplateOf(filter,height)});
}
function mountFramingSmart(){
  const d=app.framingDraft,stage=$('framingStage');if(d?.smartTemplate&&stage)app.smartStage=createSmartLayerEditor(stage,d.smartTemplate,{original:d.originalSmart});
}
const smartThumbs=new Map(),filterImageLoads=new Map(),filterImagePaths=new Map();
function invalidateFilterImage(fid){
  filterImageLoads.delete(fid);filterImagePaths.delete(fid);
  if(app.images.has(fid)){URL.revokeObjectURL(app.images.get(fid));app.images.delete(fid)}
}
function replaceFilterData(next){
  const changed=filterChanges(app.filters,next);
  for(const fid of changed.image)invalidateFilterImage(fid);
  for(const fid of changed.preview){clearSmartThumb(fid);app.smartSessions?.delete(fid)}
  app.filters=next;
}
function clearSmartThumb(fid){const p=smartThumbs.get(fid);if(p){p.then(url=>URL.revokeObjectURL(url)).catch(()=>{});smartThumbs.delete(fid);}}
async function filterPreviewUrl(filter){
  const model=smartTemplateOf(filter);if(!model)return mediaUrl(filter);
  if(!smartThumbs.has(filter.id)){
    const pending=(async()=>URL.createObjectURL(await smartComposite(await mediaUrl(filter),model)))().catch(e=>{if(smartThumbs.get(filter.id)===pending)smartThumbs.delete(filter.id);throw e});
    smartThumbs.set(filter.id,pending);
  }
  return smartThumbs.get(filter.id);
}

/* Studio Criativo: admin-only library; does not load or generate for client sessions. */
function creativeLibraryView(){
  return header('CRIAÇÃO','Studio Criativo','Crie modelos mestres e escolha quais empresas podem utilizá-los.',button('Novo modelo','creative-new'))+
    '<div class="card"><div class="toolbar"><h2>Biblioteca de modelos</h2><button class="btn" data-act="creative-refresh">Atualizar</button></div><div id="creativeLibrary"><p class="muted">Carregando modelos…</p></div></div>';
}
function renderCreativeLibrary(el,masters){
  const preference=app.creativeLibraryFilters||(app.creativeLibraryFilters={format:masters.some(m=>m.design.height===1920)||!masters.length?'1920':'1350',category:''});
  if(preference.category&&!creativeCategories(masters).includes(preference.category))preference.category='';
  const visible=filterCreativeMasters(masters,preference);
  el.innerHTML=creativeLibraryToolbar(masters,preference)+(visible.length?'<div class="creative-library">'+visible.map(m=>`<article class="creative-tile"><canvas data-creative-thumb="${escapeHtml(m.id)}"></canvas><h3>${escapeHtml(m.name)}</h3><p>${escapeHtml(m.category)} · ${m.published?'Novos clientes: sim':'Novos clientes: não'}</p><div class="actions"><button class="btn creative-availability-button" data-act="creative-availability" data-id="${escapeHtml(m.id)}">Disponibilidade</button><button class="btn creative-update-button" data-act="creative-update-clients" data-id="${escapeHtml(m.id)}">Atualizar clientes</button>${action('creative-edit',m.id,'Editar')}${action('creative-duplicate',m.id,'Duplicar')}${action('creative-delete',m.id,'Excluir','danger')}</div></article>`).join('')+'</div>':'<div class="empty">'+(masters.length?'Nenhum modelo nesta categoria e formato.':'Nenhum modelo ainda. Crie seu primeiro modelo mestre.')+'</div>');
  for(const tab of el.querySelectorAll('[data-format]'))tab.onclick=()=>{preference.format=tab.dataset.format;renderCreativeLibrary(el,masters)};
  el.querySelector('[data-creative-category]').onchange=e=>{preference.category=e.target.value;renderCreativeLibrary(el,masters)};
  for(const canvas of el.querySelectorAll('[data-creative-thumb]')){const m=visible.find(x=>x.id===canvas.dataset.creativeThumb);if(m)paintCreative(canvas,m.design)}
}
async function mountCreativeLibrary(){
  const el=$('creativeLibrary');if(!el)return;
  try{
    const masters=await listCreativeMasters(api);if(!el.isConnected)return;app.creativeMasters=masters;
    renderCreativeLibrary(el,masters);
  }catch(err){if(el.isConnected)el.textContent='Studio Criativo indisponível. Verifique a migração do banco: '+errorMessage(err)}
}
function showCreativeAvailability(data,message=''){
  if(app.profile?.role!=='admin')return;
  const {master,companies,copies,pending}=data,rows=creativeAvailabilityRows(master,companies,copies,pending);
  openModal('Disponibilidade do modelo',creativeAvailabilityMarkup(master,rows),'creativeAvailabilityForm');
  app.modal.availability={master,rows};
  const form=$('creativeAvailabilityForm');wireCreativeAvailabilityForm(form);
  if(message){const progress=form.querySelector('[data-availability-progress]');progress.hidden=false;progress.textContent=message;}
}
async function openCreativeAvailability(masterId){
  if(app.profile?.role!=='admin'||app.creativeAvailabilityBusy)return;
  const data=await getCreativeAvailability(api,masterId);
  if(app.page==='creative'&&app.profile?.role==='admin')showCreativeAvailability(data);
}
// This separate, opt-in operation replaces the design only for checked copies.
function showCreativeUpdate(data,message=''){
  if(app.profile?.role!=='admin')return;
  const {master,companies,copies}=data,rows=creativeUpdateRows(master,companies,copies);
  openModal('Atualizar filtros dos clientes',creativeUpdateMarkup(master,rows),'creativeUpdateForm');
  app.modal.creativeUpdate={master,rows};
  const form=$('creativeUpdateForm');wireCreativeUpdateForm(form);
  if(message){const progress=form.querySelector('[data-availability-progress]');progress.hidden=false;progress.textContent=message;}
}
async function openCreativeUpdate(masterId){
  if(app.profile?.role!=='admin'||app.creativeAvailabilityBusy)return;
  const data=await listCreativeUpdateTargets(api,masterId);
  if(app.page==='creative'&&app.profile?.role==='admin')showCreativeUpdate(data);
}
async function saveCreativeUpdate(form){
  if(app.profile?.role!=='admin'||app.creativeAvailabilityBusy||!app.modal?.creativeUpdate)return;
  const {master,rows}=app.modal.creativeUpdate,v=new FormData(form),selected=creativeUpdateSelection(rows,v.getAll('company'));
  if(!selected.length||!v.has('confirmReplace'))return;
  const progress=form.querySelector('[data-availability-progress]');
  const report=message=>{progress.hidden=false;progress.textContent=message;};
  const controls=[...form.querySelectorAll('button,input')].filter(c=>!c.disabled),failures=[];
  app.creativeAvailabilityBusy=true;controls.forEach(c=>c.disabled=true);
  let completed=0;
  try{
    await validateCreativeMasterBase(master.design);
    for(const [i,row] of selected.entries()){
      report('Atualizando '+(i+1)+' de '+selected.length+' · '+row.name+'…');
      try{await updateLinkedCreativeCopy(api,master,row.record,{validatePNG});invalidateFilterImage(row.record.id);clearSmartThumb(row.record.id);completed++}
      catch(error){failures.push(row.name+': '+errorMessage(error))}
    }
    if(failures.length){
      const fresh=await listCreativeUpdateTargets(api,master.id);
      showCreativeUpdate(fresh,completed+' cliente(s) atualizado(s). Não foi possível concluir: '+failures.join(' • '));return;
    }
    app.modal=null;await loadData();toast(completed+' cliente(s) atualizado(s).');
  }catch(error){if(form.isConnected)report(errorMessage(error));else toast(errorMessage(error))}
  finally{app.creativeAvailabilityBusy=false;controls.forEach(c=>{if(c.isConnected)c.disabled=false})}
}
async function validateCreativeMasterBase(design){
  await prepareCreativeImages(design);
  const canvas=document.createElement('canvas');paintCreative(canvas,design,{includeText:false,placeholder:true});
  try{await validatePNG(new File([await canvasPNG(canvas)],'modelo.png',{type:'image/png'}));}
  catch(error){throw Error('Este modelo não pode ser publicado: '+errorMessage(error)+' Ajuste a base da arte ou salve como rascunho.')}
}
async function saveCreativeAvailability(form){
  if(app.profile?.role!=='admin'||app.creativeAvailabilityBusy||!app.modal?.availability)return;
  const {master,rows}=app.modal.availability,values=new FormData(form),future=values.has('future');
  const changes=creativeAvailabilityChanges(rows,values.getAll('company'));
  const progress=form.querySelector('[data-availability-progress]');
  const controls=[...form.querySelectorAll('button,input')].filter(c=>!c.disabled);
  const report=message=>{progress.hidden=false;progress.textContent=message;};
  const failures=[];let completed=0,futureChanged=false;
  app.creativeAvailabilityBusy=true;controls.forEach(c=>c.disabled=true);
  try{
    if(future&&!master.published)await validateCreativeMasterBase(master.design);
    for(const [i,change] of changes.entries()){
      const name=rows.find(r=>r.id===change.companyId)?.name||'Empresa';
      report('Aplicando '+(i+1)+' de '+changes.length+' · '+name+'…');
      try{await setCreativeCopyVisibility(api,master,change.companyId,change.visible,{validatePNG});completed++}
      catch(error){failures.push(name+': '+errorMessage(error))}
    }
    if(future!==master.published){
      try{await setCreativeFutureAvailability(api,master.id,future);futureChanged=true;}
      catch(error){failures.push('Novos cadastros: '+errorMessage(error))}
    }
    if(failures.length){
      const message=completed+' empresa(s) atualizada(s). '+(futureChanged?'Novos cadastros atualizados. ':'')+'Não foi possível concluir: '+failures.join(' • ');
      const fresh=await getCreativeAvailability(api,master.id);
      showCreativeAvailability(fresh,message);toast('Parte da disponibilidade não foi salva. Confira os detalhes.');return;
    }
    app.modal=null;await loadData();toast(changes.length||futureChanged?'Disponibilidade salva.':'Nenhuma alteração na disponibilidade.');
  }catch(error){if(form.isConnected)report(errorMessage(error));else toast(errorMessage(error));}
  finally{app.creativeAvailabilityBusy=false;controls.forEach(c=>{if(c.isConnected)c.disabled=false})}
}
function creativeEditorView(){return '<div id="creativeEditor"></div>'}
async function openCreativePage(record=null,filter=null,duplicate=false){
  if(app.profile?.role!=='admin')return;
  const draft={record:duplicate?null:record,filter,initial:duplicate?{...copy(record),name:record.name+' (cópia)',published:false}:record,company:null,logo:null};
  if(filter){
    const company=app.companies.find(c=>c.id===filter.company_id);if(!company)throw Error('Empresa não encontrada.');
    draft.company=company;draft.initial={name:filter.name,category:categoryName(filter.category_id),design:copy(filter.creative_design)};
    // Honor newer edits made in the existing intelligent text editor.
    if(filter.smart_template){
      const model=draft.initial.design,latest=filter.smart_template.layers;
      model.layers=model.layers.filter(l=>l.type!=='text'||latest.some(t=>t.id===l.id));
      for(const t of latest){let l=model.layers.find(l=>l.id===t.id);if(!l){l=makeLayer('text',model.height);l.id=t.id;model.layers.push(l)}Object.assign(l,{x:t.x,y:t.y,w:t.width,size:t.size,text:t.text,font:t.font,weight:t.weight,align:t.align});l.fill.stops[0].color=t.color}
    }
    if(company.logo_path)draft.logo=await readCreativeImage(await brandLogoUrl(company));
  }
  app.creativeDraft=draft;app.page='creative-editor';app.modal=null;render();window.scrollTo(0,0);
}
function mountCreativePage(){
  const d=app.creativeDraft,el=$('creativeEditor');if(!d||!el)return;
  app.creativeEditor=mountCreativeEditor(el,{initial:d.initial,company:d.company,logo:d.logo,notify:toast,saveMessage:d.filter?'Filtro individual salvo.':'Modelo salvo.',back:()=>{app.creativeEditor=null;app.creativeDraft=null;app.page=d.filter?'filters':'creative';render()},save:async (data,report)=>{
    if(app.profile?.role!=='admin')throw Error('Acesso exclusivo do administrador.');
    if(d.filter){
      await updateCreativeCopy(api,d.filter,data,d.logo,{validatePNG});
      if(app.images.has(d.filter.id)){URL.revokeObjectURL(app.images.get(d.filter.id));app.images.delete(d.filter.id)}
      clearSmartThumb(d.filter.id);app.creativeDraft=null;app.creativeEditor=null;app.page='filters';await loadData();
    }else{
      // Existing assigned filters follow the master when it is saved. Hidden
      // copies, unrelated filters and future-only availability remain untouched.
      app.creativeAvailabilityBusy=true;
      try{
        report('Verificando modelo…');
        const existing=d.record?await listCreativeUpdateTargets(api,d.record.id):null;
        if(data.published||existing?.copies.some(f=>f.active===true))await validateCreativeMasterBase(data.design);
        report('Salvando modelo…');
        d.record=await saveCreativeMaster(api,d.record,data);d.initial=d.record;
        const result=await syncVisibleCreativeCopies(api,d.record,existing?.copies||[],{
          validatePNG,
          notify:(i,total,row)=>report('Atualizando '+i+' de '+total+' · '+companyName(row.company_id)+'…'),
          onUpdated:row=>{invalidateFilterImage(row.id);clearSmartThumb(row.id)}
        });
        // The admin preview uses the same filter records as the client camera.
        const refreshed=await api.from('filters').select('*').order('sort_order');
        if(refreshed.error)throw Error('Modelo salvo, mas não foi possível recarregar os filtros. Atualize o painel.');
        replaceFilterData(refreshed.data||[]);
        const message='Modelo salvo. '+result.updated+' cliente(s) atualizado(s).';
        if(result.failures.length)throw Error(message+' Não foi possível atualizar: '+result.failures.map(f=>companyName(f.record.company_id)+' ('+f.message+')').join(' • ')+'. Clique em Salvar modelo para tentar novamente.');
        return message;
      }finally{app.creativeAvailabilityBusy=false}
    }
  }});
}
function creativeCompanyFields(c){
  const p=c?.creative_profile||{};
  return `<div class="branding-form-section"><strong>Paleta para os modelos</strong><p>As cores só serão aplicadas nos elementos vinculados. A interface do Filtros Studio não muda.</p><div class="creative-two">
    ${field('creative_primary','Cor principal',p.primary||'#001893','color',false)}
    ${field('creative_secondary','Cor secundária',p.secondary||'#101d39','color',false)}
    ${field('creative_neutral','Cor neutra',p.neutral||'#ffffff','color',false)}
    </div></div><div class="branding-form-section"><strong>Dados para textos dinâmicos (opcionais)</strong>
    ${field('creative_address','Endereço',p.address||'','text',false)}
    ${field('creative_whatsapp','WhatsApp',p.whatsapp||'','tel',false)}
    ${field('creative_instagram','Instagram (@)',p.instagram||'','text',false)}
    ${field('creative_facebook','Facebook (@)',p.facebook||'','text',false)}
    ${field('creative_tiktok','TikTok (@)',p.tiktok||'','text',false)}
    ${!c?'<p class="muted">Os modelos mestres disponíveis no momento do cadastro serão gerados exclusivamente para este novo cliente.</p>':'<p class="muted">Alterar estes dados não modifica filtros existentes automaticamente.</p>'}</div>`;
}
function mountCreativeLogoPreview(){
  const input=$('companyLogo'),preview=$('creativeLogoPreview'),scale=$('creativeLogoScale');if(!input||!preview||!scale)return;
  let url=null,request=0;
  async function recalc(){
    const file=input.files[0];if(!file){preview.hidden=true;return}const req=++request;
    try{await validateCompanyLogo(file);const f=await normalizedLogo(file,Number(scale.value)/100,Number($('creativeLogoX').value),Number($('creativeLogoY').value));if(req!==request||!preview.isConnected)return;if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(f);preview.src=url;preview.hidden=false;}
    catch(e){toast(errorMessage(e));}
  }
  input.addEventListener('change',recalc);for(const id of ['creativeLogoScale','creativeLogoX','creativeLogoY'])$(id).addEventListener('input',recalc);
}
async function resumeCreativeOnboarding(companyId){
  const job=await pendingCreativeJob(api,companyId);if(!job){toast('Não há geração pendente para esta empresa.');return}
  await runCreativeJob(api,companyId,{validatePNG,notify:toast});await loadData();toast('Modelos individuais gerados com sucesso.');
}

function render(){
  ensurePhotoEditorStyles();
  disposeSmartStage();
  document.body.classList.remove('mobile-menu-lock','client-camera-menu-lock');
  if(passwordRecoveryActive){$('root').innerHTML=recoveryMarkup();return;}
  if(!app.user){$('root').innerHTML=authMarkup();return;}
  if(!app.profile||app.profile.role!=='admin'&&!app.company){$('root').innerHTML=waiting();return;}
  if(app.profile.role!=='admin'&&(app.company?.access_paused||app.company?.active===false)){
    stopCamera();clearCapturedPhoto();clearGalleryPhoto();
    $('root').innerHTML=pausedClientView();return;
  }
  if(app.page==='framing'&&app.framingDraft){
    $('root').innerHTML=framingView();
    syncFramingPreview();
    mountFramingSmart();
    return;
  }
  if(app.page==='editor'&&app.captureData&&app.photoEditor){
    $('root').innerHTML=photoEditorView();
    photoTextSyncPixels();
    return;
  }
  const admin=app.profile.role==='admin';
  const testing=admin&&app.adminTest.active&&['camera','preview'].includes(app.page);
  const content=admin&&!testing
    ? ({dashboard,clients,filters,'creative':creativeLibraryView,'creative-editor':creativeEditorView,'smart-admin':adminSmartView,'test-filters':testFilters,finance,settings}[app.page]||dashboard)()
    : (app.page==='preview'&&app.captureData?previewView():
       app.page==='camera'&&app.selectedCategory?cameraView():clientCategories());
  $('root').innerHTML=layout(content);
  hydrateImages();hydrateBrandLogos();
  if(admin&&app.page==='smart-admin')mountSmartAdmin();
  if(admin&&app.page==='creative')mountCreativeLibrary();
  if(admin&&app.page==='creative-editor')mountCreativePage();
  if((!admin||testing)&&app.page==='camera'&&app.selectedCategory){
    if(!app.galleryPhoto)startCamera();
    if(app.selectedFilter)selectFilter(app.selectedFilter);
  }
}
async function loadData(){
  if(!app.user)return;
  const {data:profile,error}=await api.from('profiles').select('*').eq('id',app.user.id).single();
  if(error)throw error;
  app.profile=profile;
  const admin=profile.role==='admin';
  if(admin){
    const [a,b,c,d,settings]=await Promise.all([
      api.from('companies').select('*').order('created_at',{ascending:false}),
      api.from('categories').select('*').order('sort_order').order('created_at'),
      api.from('filters').select('*').order('sort_order'),
      api.from('invoices').select('*').order('due_date',{ascending:true}),
      api.from('app_settings').select('*')
    ]);
    for(const result of [a,b,c,d,settings])if(result.error)throw result.error;
    app.companies=a.data;app.categories=b.data;replaceFilterData(c.data);app.invoices=d.data;
    app.settings=Object.fromEntries(settings.data.map(item=>[item.key,item.value]));
    app.page=['categories','camera'].includes(app.page)?'dashboard':app.page;
  }else{
    app.company=null;
    app.categories=[];
    const support=api.from('app_settings').select('value').eq('key','branding').maybeSingle();
    const company=profile.company_id
      ?api.from('companies').select('*').eq('id',profile.company_id).maybeSingle()
      :Promise.resolve({data:null,error:null});
    const [settings,co]=await Promise.all([support,company]);
    if(settings.error)throw settings.error;
    if(co.error)throw co.error;
    app.settings={branding:settings.data?.value||{}};
    app.company=co.data;
    if(co.data?.active&&!co.data?.access_paused){
      const [cats,filters]=await Promise.all([
        api.from('categories').select('*').eq('company_id',profile.company_id).order('sort_order').order('created_at'),
        api.from('filters').select('*').eq('company_id',profile.company_id).eq('active',true).order('sort_order')
      ]);
      if(cats.error)throw cats.error;
      if(filters.error)throw filters.error;
      app.categories=cats.data;replaceFilterData(filters.data);
    }else replaceFilterData([]);
    app.page='categories';
  }
  render();
}
async function refresh(){await loadData();toast('Dados atualizados.');}
// Refresh on return to the app and before opening a category. Never interrupt
// an active photo, framing draft or intelligent-text edit in the camera.
let clientCatalogRequest=null;
function refreshClientCatalog(){
  const user=app.user,companyId=app.profile?.company_id;
  if(!user||app.profile?.role!=='client'||!companyId)return Promise.resolve(false);
  if(clientCatalogRequest?.user===user)return clientCatalogRequest.promise;
  const request={user,promise:null};
  request.promise=(async()=>{
    const [co,cats,filters]=await Promise.all([
      api.from('companies').select('*').eq('id',companyId).maybeSingle(),
      api.from('categories').select('*').eq('company_id',companyId).order('sort_order').order('created_at'),
      api.from('filters').select('id,company_id,category_id,name,storage_path,sort_order,active,smart_template').eq('company_id',companyId).eq('active',true).order('sort_order')
    ]);
    for(const r of [co,cats,filters])if(r.error)throw r.error;
    if(app.user!==user||app.profile?.company_id!==companyId)return false;
    const enabled=co.data?.active&&!co.data?.access_paused;
    const nextCats=enabled?cats.data||[]:[],nextFilters=enabled?filters.data||[]:[];
    const changed=catalogChanged(app.categories,app.filters,nextCats,nextFilters)||JSON.stringify(app.company)!==JSON.stringify(co.data);
    app.company=co.data;app.categories=nextCats;replaceFilterData(nextFilters);
    if(!enabled&&app.page==='camera'){stopCamera();clearGalleryPhoto();resetSmartSession();app.selectedCategory=null;app.selectedFilter=null;app.page='categories';render();}
    else if(changed&&app.page==='categories')render();
    return true;
  })().finally(()=>{if(clientCatalogRequest===request)clientCatalogRequest=null});
  clientCatalogRequest=request;return request.promise;
}
function refreshClientHome(){
  if(document.visibilityState==='visible'&&app.page==='categories'&&app.profile?.role==='client')void refreshClientCatalog().catch(()=>{});
}
document.addEventListener('visibilitychange',refreshClientHome);
window.addEventListener('pageshow',refreshClientHome);
window.addEventListener('focus',refreshClientHome);
setInterval(refreshClientHome,30000);
async function init(){
  // O link de recuperação tem prioridade sobre o logout local e o painel normal.
  if(passwordRecoveryActive){
    setExplicitLogout(false);
    try{await verifyAdminRecovery();}
    catch(error){passwordRecoveryError=error.message;}
    render();
    return;
  }
  // Não restaurar um login anterior após o usuário tocar explicitamente em Sair.
  if(wasExplicitlyLoggedOut()){
    clearStoredAuthSession();
    app.user=null;app.profile=null;app.company=null;
    render();return;
  }
  const {data:{session}}=await api.auth.getSession();
  app.user=session?.user||null;
  if(app.user){try{await loadData()}catch(error){toast(errorMessage(error));$('root').innerHTML=waiting()}}
  else render();
}
const clientUsernamePattern=/^[a-z0-9][a-z0-9_-]{2,31}$/;
function normalizeClientUsername(value){
  // O login ignora maiúsculas, acentos e espaços; não altera a senha.
  // IDs canônicos permanecem compatíveis com contas já cadastradas.
  const username=String(value||'').normalize('NFD')
    .replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,'').trim();
  if(!clientUsernamePattern.test(username))throw new Error('Use um nome de usuário de 3 a 32 caracteres, contendo letras, números, _ ou -. Espaços e acentos são ignorados.');
  return username;
}
function loginAuthEmail(identifier){
  const value=String(identifier||'').trim().toLowerCase();
  if(value.includes('@')){
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))throw new Error('Informe seu e-mail de administrador corretamente.');
    return value;
  }
  // Alias do administrador: a senha nunca é armazenada no frontend.
  if(value==='adm')return 'entreemcontato.br@gmail.com';
  return normalizeClientUsername(value)+'@usuarios.filtros.studio';
}
async function authSubmit(form){
  if(logoutPending){
    const errorNode=$('authError');
    if(errorNode)errorNode.textContent='Aguarde a conclusão da saída e tente novamente.';
    return;
  }
  const data=Object.fromEntries(new FormData(form));$('authError').textContent='';const submit=form.querySelector('button[type=submit]');submit.disabled=true;try{const {data:auth,error}=await api.auth.signInWithPassword({email:loginAuthEmail(data.login),password:data.password});if(error)throw error;setExplicitLogout(false);app.user=auth.user;await loadData();}catch(error){const node=$('authError');if(node)node.textContent=errorMessage(error)}finally{if(submit.isConnected)submit.disabled=false;}}
async function manager(body){
  const {data,error}=await api.functions.invoke('manage-client',{body});
  if(error){
    // Supabase FunctionsHttpError carries a Response in context, not a parsed error.
    // Read the server's JSON safely so a validation error is actionable.
    let details='';
    const response=error.context;
    if(response && typeof response.clone==='function'){
      try{
        const payload=await response.clone().json();
        if(typeof payload?.error==='string')details=payload.error;
        else if(typeof payload?.message==='string')details=payload.message;
      }catch{
        try{details=(await response.clone().text()).slice(0,240)}catch{}
      }
    }
    throw new Error(details||error.message||'Falha na comunicação com o servidor.');
  }
  if(data?.error)throw new Error(data.error);
  return data;
}
function openModal(title,body,formId){app.modal={title,content:body,formId};render();}
function clearFilterDraftUrl(){if(app.filterDraftUrl){URL.revokeObjectURL(app.filterDraftUrl);app.filterDraftUrl=null;}}
function closeModal(){if(app.creativeAvailabilityBusy)return;clearFilterDraftUrl();clearFilterBatch();app.modal=null;render();}
// Sem mensalidade, o cliente é gratuito/isento. Não criar vencimento nem cobrança.
function clientBillingFromForm(values){
  const amountText=String(values.monthly_fee??'').trim().replace(',','.');
  const monthly_fee=amountText===''?0:Number(amountText);
  if(!Number.isFinite(monthly_fee)||monthly_fee<0||monthly_fee>100000)
    throw new Error('Informe uma mensalidade válida ou deixe o valor em branco para acesso gratuito.');
  if(monthly_fee===0)return {monthly_fee:0,due_day:10,next_due_date:null};
  const date=String(values.next_due_date??'').trim();
  const rawDay=String(values.due_day??'').trim();
  if(!rawDay&&!date)
    throw new Error('Para um cliente pagante, informe o dia do vencimento ou a data do próximo vencimento.');
  const due_day=rawDay?Number(rawDay):Number(date.slice(8,10));
  if(!Number.isInteger(due_day)||due_day<1||due_day>31)
    throw new Error('O dia de vencimento deve estar entre 1 e 31.');
  return {monthly_fee,due_day,next_due_date:date||null};
}
function companyModal(cid){
  const c=app.companies.find(x=>x.id===cid);
  const logoInfo=c?.logo_path?`<span class="brand-form-current-logo">${brandImg(c,'brand-form-logo-img')}<small>Logo atual da empresa</small></span>`:'';
  const frm=`<form class="form" id="clientForm">
    ${field('name','Nome da empresa',c?.name)}
    ${field('username','Nome de usuário (sem e-mail)',c?.login_username||'','text',true,3)}<p class="username-hint">Use 3 a 32 caracteres. Maiúsculas, acentos e espaços não fazem diferença. Ex.: WB Motors ou 123</p>
    ${!c?field('password','Senha inicial (mínimo 6 caracteres)','','password',true,6):''}
    <div class="branding-form-section">
      <strong>Identidade visual da empresa</strong>
      <p>Envie a logo original em PNG, no formato que tiver (quadrado, horizontal ou vertical). A imagem manterá a proporção original, sem corte nem distorção. O visual do aplicativo seguirá sempre a identidade oficial do Filtros Studio.</p>
      ${logoInfo}
      <div class="field">
        <label for="companyLogo">Logo PNG — qualquer tamanho e proporção (máximo 2 MB)${c?' — opcional para substituir':''}</label>
        <input id="companyLogo" type="file" name="logo" accept=".png,image/png" ${c?'':'required'}>
      </div>
      <div class="creative-logo-controls"><img class="creative-logo-preview" id="creativeLogoPreview" alt="Prévia padronizada" hidden>
      <label class="creative-field">Enquadramento em PNG 1080 × 1080<input type="range" id="creativeLogoScale" name="logo_scale" min="10" max="100" value="100"></label>
      <div class="creative-two"><label class="creative-field">Horizontal<input type="range" id="creativeLogoX" name="logo_x" min="-486" max="486" value="0"></label><label class="creative-field">Vertical<input type="range" id="creativeLogoY" name="logo_y" min="-486" max="486" value="0"></label></div></div>
    </div>
    ${creativeCompanyFields(c)}
    <div class="optional-billing-section">
      <strong>Financeiro e contato <span>(opcionais)</span></strong>
      <p class="muted">Sem mensalidade, o usuário é gratuito/isento e não gera cobranças. O telefone também pode ficar vazio. Para cobrar, informe um valor e o dia ou a data de vencimento.</p>
      ${field('phone','Telefone/WhatsApp (opcional)',c?.phone||'','tel',false)}
      ${field('monthly_fee','Mensalidade em reais (vazio = gratuito)',Number(c?.monthly_fee)>0?c.monthly_fee:'','number',false).replace('type="number"','type="number" min="0" max="100000" step="0.01" inputmode="decimal"')}
      ${field('due_day','Dia do vencimento (somente pagantes)',Number(c?.monthly_fee)>0?c.due_day:'','number',false).replace('type="number"','type="number" min="1" max="31" step="1"')}
      ${field('next_due_date','Próximo vencimento (opcional)',Number(c?.monthly_fee)>0?c.next_due_date||'':'','date',false)}
    </div>
    ${c?select('active','Situação',option('true','Ativo',c.active)+option('false','Inativo',!c.active)):''}
    ${endForm}</form>`;
  openModal(c?'Editar cliente':'Cadastrar cliente',frm,'clientForm');
  app.modal.recordId=c?.id||null;
  mountCreativeLogoPreview();
}
function categoryModal(cid){
  const c=app.categories.find(x=>x.id===cid);
  const companyField=c
    ? `<div class="field"><label>Empresa</label><div class="category-company-locked">${escapeHtml(companyName(c.company_id))}</div><input type="hidden" name="company_id" value="${escapeHtml(c.company_id)}"></div>`
    : select('company_id','Empresa',companyOptions());
  openModal(c?'Editar categoria':'Nova categoria',
    `<form class="form" id="categoryForm">${companyField}${field('name','Categoria',c?.name||'')}${endForm}</form>`,'categoryForm');
  app.modal.recordId=c?.id||null;
}
function invoiceModal(iid){const i=app.invoices.find(x=>x.id===iid);openModal(i?'Editar cobrança':'Nova cobrança',`<form class="form" id="invoiceForm">${select('company_id','Empresa',companyOptions(i?.company_id))}${field('amount','Valor (R$)',i?.amount??0,'number')}${field('due_date','Vencimento',i?.due_date||today(),'date')}${select('status','Situação',option('pending','Pendente',!i||i.status==='pending')+option('paid','Pago',i?.status==='paid')+option('canceled','Cancelado',i?.status==='canceled'))}${field('notes','Observações',i?.notes||'','text',false)}${endForm}</form>`,'invoiceForm');app.modal.recordId=i?.id||null;}

function filterModal(){
  clearFilterBatch();
  const content=`<form class="form" id="filterForm">
    ${select('company_id','Empresa',companyOptions())}
    <div class="field">
      <label for="filterCategory">Categoria</label>
      <select name="category_id" id="filterCategory" required></select>
    </div>
    <div class="field filter-new-category hidden" id="filterNewCategoryWrap">
      <label for="filterNewCategory">Nome da nova categoria</label>
      <input id="filterNewCategory" name="new_category_name" type="text" maxlength="100" placeholder="Ex.: Bom Dia, Ofertas, Financiamento">
      <span class="muted">A nova categoria ficará disponível para os próximos filtros desta empresa.</span>
    </div>
    <div class="field"><label for="filterBatchFile">Filtros PNG (um ou vários)</label>
      <input id="filterBatchFile" type="file" name="file" accept="image/png,.png" multiple required>
      <small class="muted">Formatos: Stories 1080 × 1920 (9:16) ou Feed 1080 × 1350 (4:5). Vários PNGs transparentes, até 12 MB cada. O sistema identifica automaticamente cada formato.</small>
    </div>
    <div id="filterBatchPreview" class="filter-batch-preview" aria-live="polite"><p class="muted">Escolha os arquivos para organizar a ordem antes de salvar.</p></div>
    <button type="button" class="btn" data-act="smart-from-upload">Adicionar textos editáveis a um PNG</button>
    ${endForm}
  </form>`;
  openModal('Cadastrar filtro PNG',content,'filterForm');
  updateCategoryOptions();
}
function adminPasswordModal(){
  if(app.profile?.role!=='admin')return;
  const email=app.user?.email||'sua conta administrativa';
  openModal('Alterar minha senha',`<form class="form" id="adminPasswordForm">
    <p class="muted">Conta: ${escapeHtml(email)}. A nova senha também será usada pelo login ADM.</p>
    <div class="field"><label for="adminCurrentPassword">Senha atual</label><input id="adminCurrentPassword" name="current_password" type="password" autocomplete="current-password" required></div>
    <div class="field"><label for="adminNewPassword">Nova senha (mínimo 8 caracteres)</label><input id="adminNewPassword" name="new_password" type="password" autocomplete="new-password" minlength="8" maxlength="128" required></div>
    <div class="field"><label for="adminConfirmPassword">Confirme a nova senha</label><input id="adminConfirmPassword" name="confirm_password" type="password" autocomplete="new-password" minlength="8" maxlength="128" required></div>
    <p class="muted">Esta alteração afeta apenas sua conta de administrador. Os acessos dos clientes não serão modificados.</p>
    <button class="btn btn-primary" type="submit">Salvar nova senha</button>
    <button class="btn" type="button" data-act="close-modal">Cancelar</button>
  </form>`,'adminPasswordForm');
}
async function updateAdminPassword(form){
  if(app.profile?.role!=='admin'||!app.user?.id)throw Error('Acesso exclusivo do administrador.');
  const previous=form.elements.current_password.value;
  const next=form.elements.new_password.value;
  const confirmation=form.elements.confirm_password.value;
  if(!previous)throw Error('Informe a senha atual.');
  if(next.length<8||next.length>128)throw Error('A nova senha deve ter de 8 a 128 caracteres.');
  if(next!==confirmation)throw Error('A confirmação não corresponde à nova senha.');
  if(next===previous)throw Error('Escolha uma senha diferente da atual.');
  const {data:current,error:userError}=await api.auth.getUser();
  if(userError||!current?.user||current.user.id!==app.user.id)throw Error('Sessão inválida. Entre novamente no painel.');
  const {data:profile,error:profileError}=await api.from('profiles').select('role').eq('id',current.user.id).single();
  if(profileError||profile?.role!=='admin')throw Error('Acesso exclusivo do administrador.');
  // A autenticação atual é confirmada pelo próprio Supabase Auth, sem armazenar a senha.
  const {data:verified,error:signInError}=await api.auth.signInWithPassword({
    email:current.user.email,password:previous
  });
  if(signInError||verified?.user?.id!==current.user.id)throw Error('Senha atual incorreta.');
  const {error:changeError}=await api.auth.updateUser({password:next});
  if(changeError)throw changeError;
  form.reset();
}
function editFilterModal(filterId){
  if(app.profile?.role!=='admin')return;
  const filter=app.filters.find(f=>f.id===filterId);
  if(!filter)return toast('O filtro não foi encontrado. Atualize o painel.');
  clearFilterDraftUrl();
  const categories=app.categories.filter(c=>c.company_id===filter.company_id)
    .sort((a,b)=>Number(a.sort_order)-Number(b.sort_order));
  const currentCategory=categories.some(c=>c.id===filter.category_id)?filter.category_id:'';
  const content=`<form class="form filter-editor-form" id="editFilterForm">
    <div class="filter-editor-layout">
      <div class="filter-editor-visual">
        <div class="filter-editor-large-preview" id="filterEditorPreview">
          <img data-img="${escapeHtml(filter.id)}" alt="Prévia completa do filtro PNG ${escapeHtml(filter.name)}">
        </div>
        <p class="filter-editor-preview-caption" id="filterEditorPreviewCaption">PNG atual · proporção original preservada</p>
        <button class="filter-editor-bg-toggle" type="button" data-act="toggle-filter-preview-bg" aria-pressed="false">◐ Ver em fundo escuro</button>
      </div>
      <div class="filter-editor-fields">
        <p class="filter-editor-kicker">GERENCIAR FILTRO</p>
        <div class="filter-editor-company"><span>Empresa</span><strong>${escapeHtml(companyName(filter.company_id))}</strong></div>
        ${field('name','Nome do filtro',filter.name)}
        <div class="field"><label for="editFilterCategory">Categoria</label>
          <select id="editFilterCategory" name="category_id" required>
            ${categories.map(c=>option(c.id,c.name,c.id===currentCategory)).join('')}
          </select>
        </div>
        <div class="field"><label for="editFilterFile">Substituir imagem PNG <small>(opcional)</small></label>
          <input id="editFilterFile" name="file" type="file" accept="image/png,.png">
          <small class="filter-editor-file-note">PNG transparente até 12 MB, nos formatos 1080 × 1920 ou 1080 × 1350. O formato é identificado automaticamente e pode ser alterado na substituição.</small>
        </div>
        <div class="filter-editor-actions">
          <button class="btn btn-primary filter-editor-save" type="submit">Salvar alterações</button>
          <button class="btn" type="button" data-act="close-modal">Cancelar</button>
        </div>
        <button class="btn" type="button" data-act="smart-admin-edit" data-id="${escapeHtml(filter.id)}">Adicionar ou editar textos</button>
        <button class="small-action danger filter-editor-delete" type="button" data-act="remove-filter" data-id="${escapeHtml(filter.id)}">Excluir este filtro definitivamente</button>
      </div>
    </div>
  </form>`;
  openModal(`Filtro: ${filter.name}`,content,'editFilterForm');
  app.modal.recordId=filter.id;
}

function previewReplacementFilter(file){
  if(app.modal?.formId!=='editFilterForm')return;
  const img=document.querySelector('#filterEditorPreview img');
  const caption=$('filterEditorPreviewCaption');
  if(!img)return;
  clearFilterDraftUrl();
  if(file){
    if(file.type!=='image/png'||file.size>12582912){
      toast('Selecione um PNG de até 12 MB.');
      document.querySelector('#editFilterFile').value='';
    }else{
      app.filterDraftUrl=URL.createObjectURL(file);
      img.removeAttribute('data-img');
      img.src=app.filterDraftUrl;
      if(caption)caption.textContent='Prévia do novo PNG · ainda não foi salvo';
      return;
    }
  }
  const current=app.filters.find(f=>f.id===app.modal.recordId);
  if(current)mediaUrl(current).then(url=>{if(img.isConnected)img.src=url;}).catch(()=>{});
  if(caption)caption.textContent='PNG atual · proporção original preservada';
}

async function saveFilterChanges(form){
  if(app.profile?.role!=='admin')throw Error('Apenas o administrador pode editar filtros.');
  const filter=app.filters.find(f=>f.id===app.modal?.recordId);
  if(!filter)throw Error('Filtro não encontrado. Atualize a página.');
  const name=form.elements.name.value.trim();
  if(!name||name.length>120)throw Error('O nome do filtro deve ter entre 1 e 120 caracteres.');
  const categoryId=form.elements.category_id.value;
  if(!app.categories.some(c=>c.id===categoryId&&c.company_id===filter.company_id))
    throw Error('Escolha uma categoria pertencente à mesma empresa.');
  const file=form.elements.file.files?.[0]||null;
  if(file)await validatePNG(file);
  const replacementPath=file?`${filter.company_id}/${id()}.png`:null;
  let uploaded=false;
  try{
    if(file){
      const {error}=await api.storage.from('company-filters')
        .upload(replacementPath,file,{contentType:'image/png',upsert:false});
      if(error)throw error;
      uploaded=true;
    }
    const payload={name,category_id:categoryId};
    if(replacementPath){payload.storage_path=replacementPath;if(filter.creative_design)payload.creative_design=null;}
    const {data,error}=await api.from('filters').update(payload)
      .eq('id',filter.id).eq('company_id',filter.company_id)
      .eq('storage_path',filter.storage_path).select('id').single();
    if(error)throw error;
    if(!data)throw Error('O filtro foi alterado por outra sessão. Atualize e tente novamente.');
  }catch(error){
    if(uploaded)await api.storage.from('company-filters').remove([replacementPath]);
    throw error;
  }
  if(replacementPath){
    if(app.images.has(filter.id)){
      URL.revokeObjectURL(app.images.get(filter.id));
      app.images.delete(filter.id);
    }
    const {error}=await api.storage.from('company-filters').remove([filter.storage_path]);
    if(error)console.warn('O PNG antigo precisará de limpeza no armazenamento:',error.message);
  }
  clearFilterDraftUrl();
}
function updateCategoryOptions(){
  const form=$('filterForm');if(!form)return;
  const companyId=form.elements.company_id.value;
  const target=$('filterCategory');
  if(!target)return;
  const previous=target.value;
  const existing=app.categories.filter(c=>c.company_id===companyId);
  target.innerHTML=existing.map(c=>option(c.id,c.name,c.id===previous)).join('')+
    option('__new__','＋ Criar nova categoria…',previous==='__new__'||!existing.length);
  if(previous&&[...target.options].some(o=>o.value===previous))target.value=previous;
  else if(!existing.length)target.value='__new__';
  updateNewCategoryField();
}
function updateNewCategoryField(){
  const form=$('filterForm');if(!form)return;
  const isNew=form.elements.category_id.value==='__new__';
  const wrap=$('filterNewCategoryWrap'),field=$('filterNewCategory');
  if(wrap)wrap.classList.toggle('hidden',!isNew);
  if(field){field.required=isNew;field.disabled=!isNew;}
}
async function validatePNG(file){
  if(!file||file.type!=='image/png'||file.size>12582912)
    throw Error('Selecione um PNG válido de até 12 MB.');
  const uri=URL.createObjectURL(file);
  try{
    const img=new Image();
    await new Promise((resolve,reject)=>{
      img.onload=resolve;img.onerror=()=>reject(Error('PNG não reconhecido.'));img.src=uri;
    });
    const format=detectFilterFormat(img.naturalWidth,img.naturalHeight);
    if(!format)throw Error('O PNG deve ter proporção 9:16 (1080 × 1920) ou 4:5 (1080 × 1350).');
    const sampleWidth=100,sampleHeight=format.id==='feed'?125:178;
    const canvas=document.createElement('canvas');
    canvas.width=sampleWidth;canvas.height=sampleHeight;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    if(!ctx)throw Error('Não foi possível validar a transparência do PNG.');
    ctx.drawImage(img,0,0,sampleWidth,sampleHeight);
    const pixels=ctx.getImageData(0,0,sampleWidth,sampleHeight).data;
    let transparent=false,visible=false;
    for(let i=3;i<pixels.length;i+=4){
      if(pixels[i]<240)transparent=true;
      if(pixels[i]>15)visible=true;
      if(transparent&&visible)break;
    }
    if(!transparent||!visible)
      throw Error('O filtro precisa ter elementos visíveis e fundo transparente.');
    return format;
  }finally{URL.revokeObjectURL(uri);}
}

// Rascunho local: a ordem é escolhida antes de qualquer gravação no servidor.
let filterBatch=[];
function clearFilterBatch(){
  for(const item of filterBatch)URL.revokeObjectURL(item.url);
  filterBatch=[];
}
function setFilterBatch(files){
  clearFilterBatch();
  filterBatch=Array.from(files||[]).map(file=>({file,url:URL.createObjectURL(file),format:null}));
  renderFilterBatch();
  for(const item of filterBatch){
    const preview=new Image();
    preview.onload=()=>{
      if(!filterBatch.includes(item))return;
      item.format=detectFilterFormat(preview.naturalWidth,preview.naturalHeight)||
        {label:'Proporção não suportada'};
      renderFilterBatch();
    };
    preview.onerror=()=>{
      if(!filterBatch.includes(item))return;
      item.format={label:'PNG inválido'};
      renderFilterBatch();
    };
    preview.src=item.url;
  }
}
function renderFilterBatch(){
  const host=$('filterBatchPreview');
  if(!host)return;
  if(!filterBatch.length){
    host.innerHTML='<p class="muted">Escolha os arquivos para organizar a ordem antes de salvar.</p>';
    return;
  }
  host.innerHTML=`<p class="filter-batch-count">${filterBatch.length} ${filterBatch.length===1?'imagem selecionada':'imagens selecionadas'} · use as setas para definir a ordem.</p>
    <div class="filter-batch-grid">${filterBatch.map((item,index)=>`
      <div class="filter-batch-item">
        <span class="filter-batch-number">${index+1}</span>
        <img src="${escapeHtml(item.url)}" alt="Prévia do filtro ${index+1}">
        <span class="filter-batch-filename" title="${escapeHtml(item.file.name)}">${escapeHtml(item.file.name)}</span>
        <small class="filter-batch-format">${escapeHtml(item.format?.label||'Verificando formato…')}</small>
        <div class="filter-batch-actions">
          <button type="button" data-act="filter-batch-up" data-id="${index}" aria-label="Subir imagem ${index+1}" ${index===0?'disabled':''}>↑</button>
          <button type="button" data-act="filter-batch-down" data-id="${index}" aria-label="Descer imagem ${index+1}" ${index===filterBatch.length-1?'disabled':''}>↓</button>
          <button type="button" data-act="filter-batch-remove" data-id="${index}" aria-label="Remover imagem ${index+1}">×</button>
        </div>
      </div>`).join('')}</div>`;
}
function moveFilterBatch(position,direction){
  if(app.modal?.formId!=='filterForm')return;
  const next=position+direction;
  if(!Number.isInteger(position)||position<0||position>=filterBatch.length)return;
  if(direction===null){
    URL.revokeObjectURL(filterBatch[position].url);
    filterBatch.splice(position,1);
  }else if(next>=0&&next<filterBatch.length){
    [filterBatch[position],filterBatch[next]]=[filterBatch[next],filterBatch[position]];
  }
  renderFilterBatch();
}
async function filterUpload(form){
  if(app.profile?.role!=='admin')throw Error('Apenas o administrador pode cadastrar filtros.');
  const items=filterBatch.map(item=>item.file);
  if(!items.length)throw Error('Selecione pelo menos um PNG.');
  // Validar o lote completo antes de qualquer gravação.
  for(let index=0;index<items.length;index++){
    try{await validatePNG(items[index]);}
    catch(error){throw Error(`Arquivo ${index+1} (${items[index].name}): ${error.message}`);}
  }
  const companyId=form.elements.company_id.value;
  let categoryId=form.elements.category_id.value;
  if(!app.companies.some(c=>c.id===companyId))throw Error('Selecione uma empresa válida.');
  let createdCategoryId=null;
  const createdFilters=[];
  const uploadedPaths=[];
  try{
    if(categoryId==='__new__'){
      const name=form.elements.new_category_name.value.trim();
      if(!name||name.length>100)throw Error('Informe o nome da nova categoria (até 100 caracteres).');
      const {data,error}=await api.from('categories')
        .insert({company_id:companyId,name}).select('id').single();
      if(error)throw error;
      createdCategoryId=data.id;
      categoryId=data.id;
    }else if(!app.categories.some(c=>c.id===categoryId&&c.company_id===companyId)){
      throw Error('Escolha uma categoria válida para esta empresa.');
    }
    const existing=app.filters.filter(f=>f.company_id===companyId&&f.category_id===categoryId);
    const nextOrder=existing.reduce((max,f)=>Math.max(max,Number(f.sort_order)||0),-1)+1;
    for(let index=0;index<items.length;index++){
      const file=items[index];
      const path=`${companyId}/${id()}.png`;
      const {error:uploadError}=await api.storage.from('company-filters')
        .upload(path,file,{contentType:'image/png',upsert:false});
      if(uploadError)throw Error(`Falha no upload de ${file.name}: ${uploadError.message}`);
      uploadedPaths.push(path);
      const name=file.name.replace(/\.png$/i,'').trim().slice(0,120)||`Filtro ${index+1}`;
      const payload={company_id:companyId,category_id:categoryId,name,
        sort_order:nextOrder+index,storage_path:path};
      const {data,error}=await api.from('filters').insert(payload).select('id').single();
      if(error)throw Error(`Falha ao cadastrar ${file.name}: ${error.message}`);
      createdFilters.push(data.id);
    }
  }catch(error){
    // Reverter apenas os registros e arquivos criados por este lote.
    if(createdFilters.length){
      const {error:rollbackError}=await api.from('filters').delete().in('id',createdFilters);
      if(rollbackError)console.warn('Falha ao reverter registros do lote:',rollbackError.message);
    }
    if(uploadedPaths.length){
      const {error:storageError}=await api.storage.from('company-filters').remove(uploadedPaths);
      if(storageError)console.warn('Falha ao limpar PNGs do lote:',storageError.message);
    }
    if(createdCategoryId){
      const {count}=await api.from('filters').select('id',{count:'exact',head:true}).eq('category_id',createdCategoryId);
      if(count===0)await api.from('categories').delete().eq('id',createdCategoryId);
    }
    throw error;
  }
  clearFilterBatch();
}
async function validateCompanyLogo(file){
  if(!file)return;
  if(file.type!=='image/png'||file.size>2*1024*1024||file.size<8)
    throw Error('A logo deve ser um arquivo PNG de até 2 MB.');
  const uri=URL.createObjectURL(file);
  try{
    const img=new Image();
    await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(new Error('A logo selecionada não é um PNG válido.'));img.src=uri;});
    if(!img.naturalWidth||!img.naturalHeight)
      throw Error('A logo PNG selecionada está vazia ou inválida.');
  }finally{URL.revokeObjectURL(uri);}
}
async function uploadCompanyLogo(companyId,file){
  const path=`${companyId}/branding/${id()}.png`;
  const {error}=await api.storage.from('company-filters').upload(path,file,{contentType:'image/png',cacheControl:'3600',upsert:false});
  if(error)throw error;
  return path;
}
async function saveCompanyBrand(companyId,values,logo,oldLogo){
  if(!logo)return;
  const payload={};
  let uploaded=null;
  try{
    if(logo){uploaded=await uploadCompanyLogo(companyId,logo);payload.logo_path=uploaded;}
    const {error}=await api.from('companies').update(payload).eq('id',companyId);
    if(error)throw error;
  }catch(error){
    if(uploaded)await api.storage.from('company-filters').remove([uploaded]);
    throw error;
  }
  if(uploaded&&oldLogo&&oldLogo!==uploaded){
    const {error:cleanup}=await api.storage.from('company-filters').remove([oldLogo]);
    if(cleanup)console.warn('Logo anterior necessita de limpeza:',cleanup.message);
  }
}
async function brandLogoUrl(company){
  if(!company?.logo_path)return null;
  const key='brand:'+company.logo_path;
  if(app.images.has(key))return app.images.get(key);
  const {data,error}=await api.storage.from('company-filters').download(company.logo_path);
  if(error)throw error;
  const uri=URL.createObjectURL(data);
  app.images.set(key,uri);
  return uri;
}
function hydrateBrandLogos(){
  document.querySelectorAll('[data-brand-logo]').forEach(element=>{
    const company=app.companies.find(c=>c.id===element.dataset.brandLogo)||
      (app.company?.id===element.dataset.brandLogo?app.company:null);
    if(!company?.logo_path)return;
    const fallback=()=>{
      if(!element.isConnected)return;
      const parent=element.parentElement;
      const mainLogo=element.classList.contains('client-company-logo');
      element.remove();
      if(mainLogo&&parent&&!parent.querySelector('.client-logo-fallback')){
        const placeholder=document.createElement('span');
        placeholder.className='client-logo-fallback';
        placeholder.textContent=companyInitials(company);
        parent.append(placeholder);
      }
    };
    element.addEventListener('load',()=>{
      if(element.isConnected)element.classList.add('brand-image-ready');
    },{once:true});
    element.addEventListener('error',fallback,{once:true});
    brandLogoUrl(company).then(uri=>{if(element.isConnected)element.src=uri;})
      .catch(fallback);
  });
}

async function handleForm(event){event.preventDefault();const form=event.target;
  if(form.id==='creativeAvailabilityForm')return saveCreativeAvailability(form);
  if(form.id==='creativeUpdateForm')return saveCreativeUpdate(form);
  if(form.id==='passwordRecoveryForm'){
    const button=form.querySelector('button[type=submit]');
    if(button)button.disabled=true;
    try{await submitPasswordRecovery(form);}
    catch(error){const node=$('authError');if(node)node.textContent=errorMessage(error);}
    finally{if(button?.isConnected)button.disabled=false;}
    return;
  }
  if(form.id==='adminPasswordForm'){
    const button=form.querySelector('button[type=submit]');
    if(button)button.disabled=true;
    try{
      await updateAdminPassword(form);
      closeModal();
      toast('Senha do administrador atualizada com sucesso.');
    }catch(error){toast(errorMessage(error));}
    finally{if(button?.isConnected)button.disabled=false;}
    return;
  }
  const values=Object.fromEntries(new FormData(form));const button=form.querySelector('button[type=submit]');if(button)button.disabled=true;try{if(form.id==='authForm')return await authSubmit(form);if(form.id==='clientForm'){
  let logo=values.logo instanceof File&&values.logo.size>0?values.logo:null;
  await validateCompanyLogo(logo);
  if(logo)logo=await normalizedLogo(logo,Number(values.logo_scale||100)/100,Number(values.logo_x||0),Number(values.logo_y||0));
  const creativeProfile=companyCreativeProfile(values);
  const c=app.companies.find(x=>x.id===app.modal?.recordId);
  if(c){
    const username=normalizeClientUsername(values.username);
    const billing=clientBillingFromForm(values);
    const payload={name:values.name,phone:String(values.phone||'').trim(),creative_profile:creativeProfile,
      ...billing,active:values.active==='true'};
    const {error}=await api.from('companies').update(payload).eq('id',c.id);
    if(error)throw error;
    await saveCompanyBrand(c.id,values,logo,c.logo_path);
    if(c.login_username!==username)await manager({action:'update_username',company_id:c.id,username});
  }else{
    if(!logo)throw Error('Envie a logo da empresa em PNG (até 2 MB).');
    const billing=clientBillingFromForm(values);
    await listCreativeMasters(api,true);
    const created=await manager({action:'create',name:values.name,username:normalizeClientUsername(values.username),password:values.password,
      phone:String(values.phone||'').trim(),creative_profile:creativeProfile,...billing});
    try{
      if(!created.creative_initialized)throw Error('A função do servidor precisa ser atualizada para o Studio Criativo.');
      await saveCompanyBrand(created.company_id,values,logo,null);
      await runCreativeJob(api,created.company_id,{validatePNG,notify:toast});
    }catch(error){
      app.modal=null;await loadData();
      throw new Error('Cliente cadastrado, mas a personalização ficou pendente: '+errorMessage(error)+'. Confira os dados em Clientes e use Conferir geração.');
    }
  }
}if(form.id==='categoryForm'){const p={company_id:values.company_id,name:values.name.trim()};const q=app.modal.recordId?api.from('categories').update(p).eq('id',app.modal.recordId):api.from('categories').insert(p);const {error}=await q;if(error)throw error;}if(form.id==='invoiceForm'){const p={company_id:values.company_id,amount:Number(values.amount),due_date:values.due_date,status:values.status,paid_at:values.status==='paid'?new Date().toISOString():null,notes:values.notes||null};const q=app.modal.recordId?api.from('invoices').update(p).eq('id',app.modal.recordId):api.from('invoices').insert(p);const {error}=await q;if(error)throw error;}if(form.id==='filterForm')await filterUpload(form);if(form.id==='editFilterForm')await saveFilterChanges(form);if(form.id==='passwordForm')await manager({action:'reset_password',company_id:app.modal.recordId,password:values.password});if(form.id==='settingsForm'){const support=String(values.supportWhatsapp||'').trim();const digits=support.replace(/\D/g,'');if(support&&!(digits.length===10||digits.length===11||digits.length===12&&digits.startsWith('55')||digits.length===13&&digits.startsWith('55')))throw new Error('Informe um WhatsApp com DDD válido, como (44) 99999-9999.');const branding={...app.settings.branding,appName:values.appName,supportWhatsapp:support};const {error}=await api.from('app_settings').upsert({key:'branding',value:branding});if(error)throw error;}clearFilterDraftUrl();clearFilterBatch();app.modal=null;await loadData();toast('Alterações salvas com sucesso.');}catch(error){toast(errorMessage(error))}finally{if(button?.isConnected)button.disabled=false;}}
async function mediaUrl(filter){
  const fid=filter.id,path=filter.storage_path;
  if(app.images.has(fid)&&filterImagePaths.get(fid)===path)return app.images.get(fid);
  const prior=filterImageLoads.get(fid);if(prior?.path===path)return prior.promise;
  invalidateFilterImage(fid);
  const entry={path,promise:null};
  entry.promise=(async()=>{
    const {data,error}=await api.storage.from('company-filters').download(path);
    if(error)throw error;
    if(filterImageLoads.get(fid)!==entry)throw Error('Filtro atualizado. Tente novamente.');
    const uri=URL.createObjectURL(data);app.images.set(fid,uri);filterImagePaths.set(fid,path);return uri;
  })().finally(()=>{if(filterImageLoads.get(fid)===entry)filterImageLoads.delete(fid)});
  filterImageLoads.set(fid,entry);return entry.promise;
}
async function hydrateImages(){const imgs=document.querySelectorAll('[data-img]');for(const element of imgs){const filter=app.filters.find(f=>f.id===element.dataset.img);if(!filter)continue;filterPreviewUrl(filter).then(url=>{if(element.isConnected&&element.dataset.img===filter.id)element.src=url}).catch(()=>{if(element.isConnected)element.alt='PNG indisponível';});}}
async function startCamera(facing='environment'){
  const video=$('cameraVideo');
  if(!video||app.galleryPhoto)return;
  stopCamera();
  const requestId=app.cameraRequestId;
  try{
    const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:facing},width:{ideal:1920},height:{ideal:1080}}});
    // Ao escolher uma foto da galeria ou sair da tela, descartar solicitações de câmera pendentes.
    if(requestId!==app.cameraRequestId||!video.isConnected||app.galleryPhoto||app.page!=='camera'){
      stream.getTracks().forEach(t=>t.stop());
      return;
    }
    app.stream=stream;video.srcObject=stream;await video.play();app.facing=facing;
  }catch(error){
    if(requestId===app.cameraRequestId&&app.page==='camera'&&!app.galleryPhoto)
      toast('Autorize a câmera no Safari ou Chrome. '+errorMessage(error));
  }
}
function selectFilter(fid){
  disposeSmartStage();
  app.selectedFilter=fid;
  document.querySelectorAll('.client-filter-choice').forEach(b=>{
    const selected=b.dataset.id===fid;
    b.classList.toggle('active',selected);
    b.setAttribute('aria-pressed',String(selected));
  });
  const img=$('cameraOverlay');
  const filter=app.filters.find(f=>f.id===fid);
  applyCameraFilterFormat(FILTER_FORMATS.story);
  if(!filter||!img)return;
  img.classList.add('hidden');
  img.removeAttribute('src');
  img.onload=()=>{
    if(!img.isConnected||app.selectedFilter!==fid)return;
    const format=filterFormatOrLegacy(img.naturalWidth,img.naturalHeight);
    applyCameraFilterFormat(format);
    img.classList.remove('hidden');
    mountCameraSmart(filter,format.height);
  };
  img.onerror=()=>{if(app.selectedFilter===fid)toast('Não foi possível mostrar este PNG.');};
  mediaUrl(filter).then(url=>{
    if(!img.isConnected||app.selectedFilter!==fid)return;
    img.src=url;
  }).catch(error=>toast('Não foi possível carregar o filtro: '+errorMessage(error)));
}


// Enquadramento independente da moldura PNG: zoom e deslocamento são relativos ao visor.
function newPhotoFraming(){
  return {zoom:1,dx:0,dy:0,pointers:new Map(),gesture:null};
}
function resetPhotoFraming(){
  app.photoFraming=newPhotoFraming();
  syncPhotoFraming();
}
function cameraFramingDimensions(){
  const frame=document.querySelector('.client-viewfinder');
  const media=frame?.querySelector('#galleryBase,#cameraVideo');
  return {frame,media,width:media?.naturalWidth||media?.videoWidth||0,
    height:media?.naturalHeight||media?.videoHeight||0};
}
function photoFramingBounds(_sourceWidth,_sourceHeight,_frameWidth,_frameHeight,zoom){
  // O browser aplica object-fit:cover ANTES do transform: pan respeita
  // apenas a área já enquadrada, evitando qualquer borda vazia.
  const limit=Math.max(0,(zoom-1)/2);
  return {x:limit,y:limit};
}
function clampPhotoFraming(){
  const state=app.photoFraming;if(!state)return;
  state.zoom=Math.min(3,Math.max(1,Number(state.zoom)||1));
  const {frame,width,height}=cameraFramingDimensions();
  const bounds=photoFramingBounds(width,height,frame?.clientWidth||1080,frame?.clientHeight||1920,state.zoom);
  state.dx=Math.min(bounds.x,Math.max(-bounds.x,Number(state.dx)||0));
  state.dy=Math.min(bounds.y,Math.max(-bounds.y,Number(state.dy)||0));
}
function syncPhotoFraming(){
  const state=app.photoFraming;if(!state)return;
  clampPhotoFraming();
  const media=document.querySelector('.client-viewfinder #galleryBase,.client-viewfinder #cameraVideo');
  if(media)media.style.transform=`translate(${state.dx*100}%,${state.dy*100}%) scale(${state.zoom})`;
  const range=$('photoFramingZoom'),label=$('photoFramingZoomValue');
  if(range)range.value=String(state.zoom);
  if(label)label.textContent=state.zoom.toFixed(2).replace(/0$/,'')+'×';
}
function photoFramingGestureStart(event){
  if(app.page!=='camera'||app.processing)return;
  const frame=event.target.closest?.('.client-viewfinder');
  if(!frame||event.target.closest('button,input'))return;
  if(!app.photoFraming)app.photoFraming=newPhotoFraming();
  const state=app.photoFraming;
  state.pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
  const points=[...state.pointers.values()].slice(0,2);
  const center={x:points.reduce((t,p)=>t+p.x,0)/points.length,y:points.reduce((t,p)=>t+p.y,0)/points.length};
  const distance=points.length===2?Math.hypot(points[0].x-points[1].x,points[0].y-points[1].y):1;
  state.gesture={center,distance,zoom:state.zoom,dx:state.dx,dy:state.dy};
  try{frame.setPointerCapture(event.pointerId);}catch(_){}
  event.preventDefault();
}
function photoFramingGestureMove(event){
  const state=app.photoFraming;
  if(app.page!=='camera'||!state?.pointers.has(event.pointerId)||!state.gesture)return;
  state.pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
  const points=[...state.pointers.values()].slice(0,2);
  const center={x:points.reduce((t,p)=>t+p.x,0)/points.length,y:points.reduce((t,p)=>t+p.y,0)/points.length};
  const {frame}=cameraFramingDimensions();
  if(!frame)return;
  const gesture=state.gesture;
  state.zoom=points.length===2?gesture.zoom*
    (Math.hypot(points[0].x-points[1].x,points[0].y-points[1].y)/Math.max(1,gesture.distance)):gesture.zoom;
  state.dx=gesture.dx+(center.x-gesture.center.x)/frame.clientWidth;
  state.dy=gesture.dy+(center.y-gesture.center.y)/frame.clientHeight;
  syncPhotoFraming();
  event.preventDefault();
}
function photoFramingGestureEnd(event){
  const state=app.photoFraming;
  if(!state?.pointers.has(event.pointerId))return;
  state.pointers.delete(event.pointerId);
  if(!state.pointers.size){state.gesture=null;return;}
  const points=[...state.pointers.values()].slice(0,2);
  const center={x:points.reduce((t,p)=>t+p.x,0)/points.length,y:points.reduce((t,p)=>t+p.y,0)/points.length};
  state.gesture={center,distance:points.length===2?Math.hypot(points[0].x-points[1].x,points[0].y-points[1].y):1,
    zoom:state.zoom,dx:state.dx,dy:state.dy};
}
function drawFramedSource(ctx,source,width,height,framing){
  if(!framing||framing.zoom===1&&framing.dx===0&&framing.dy===0){
    drawSourceCover(ctx,source,width,height);return;
  }
  const sw=source.videoWidth||source.naturalWidth,sh=source.videoHeight||source.naturalHeight;
  if(!sw||!sh)throw Error('Não foi possível ler as dimensões da fotografia.');
  const zoom=Math.max(1,Math.min(3,framing.zoom||1));
  const cover=Math.max(width/sw,height/sh)*zoom;
  const cropW=width/cover,cropH=height/cover;
  const maxDx=(sw/cropW-1)/2,maxDy=(sh/cropH-1)/2;
  const dx=Math.max(-maxDx,Math.min(maxDx,framing.dx||0));
  const dy=Math.max(-maxDy,Math.min(maxDy,framing.dy||0));
  const sx=Math.max(0,Math.min(sw-cropW,(sw-cropW)/2-dx*cropW));
  const sy=Math.max(0,Math.min(sh-cropH,(sh-cropH)/2-dy*cropH));
  ctx.drawImage(source,sx,sy,cropW,cropH,0,0,width,height);
}

function drawSourceCover(ctx,source,width,height){
  const sw=source.videoWidth||source.naturalWidth;
  const sh=source.videoHeight||source.naturalHeight;
  if(!sw||!sh)throw new Error('Não foi possível ler as dimensões da imagem.');
  // Equivalent to object-fit: cover; object-position: center, for all orientations.
  const scale=Math.max(width/sw,height/sh);
  const cropW=width/scale,cropH=height/scale;
  const sx=(sw-cropW)/2,sy=(sh-cropH)/2;
  ctx.drawImage(source,sx,sy,cropW,cropH,0,0,width,height);
}
async function loadGalleryPhoto(file){
  if(!file)return;
  if(app.processing)return toast('Aguarde a geração da imagem anterior.');
  if(!(typeof file.type==='string'&&file.type.startsWith('image/'))&&!/\.(?:jpe?g|png|webp|heic|heif)$/i.test(file.name||''))
    return toast('Escolha uma foto válida da galeria.');
  if(file.size>25*1024*1024)return toast('A foto deve ter até 25 MB.');
  const uri=URL.createObjectURL(file);
  const img=new Image();
  try{
    await new Promise((resolve,reject)=>{
      img.onload=resolve;
      img.onerror=()=>reject(new Error('Não foi possível abrir esta foto. Tente JPEG ou PNG.'));
      img.src=uri;
    });
    if(!img.naturalWidth||!img.naturalHeight)throw new Error('A imagem selecionada está vazia.');
    if(app.page!=='camera'||!app.user){URL.revokeObjectURL(uri);return;}
    stopCamera();
    clearGalleryPhoto();
    app.galleryPhoto={url:uri,img,file};
    render();
    syncPhotoFraming();
    window.scrollTo(0,0);
    toast('Foto carregada! Troque o filtro se quiser e toque em Salvar ou compartilhar.');
  }catch(error){
    URL.revokeObjectURL(uri);
    toast(errorMessage(error));
  }
}
async function capture(){
  if(app.processing)return;
  const gallery=app.galleryPhoto;
  const video=$('cameraVideo');
  if(!app.selectedFilter)return toast('Selecione um filtro.');
  if(!gallery&&(!video||!video.videoWidth||!app.stream))
    return toast('Ative a câmera ou escolha uma foto da galeria.');
  const filter=app.filters.find(f=>f.id===app.selectedFilter);
  if(!filter)return;
  app.smartStage?.flush();
  app.processing=true;
  const shutter=document.querySelector('[data-act="capture"]');
  const finishButton=document.querySelector('[data-act="finish-gallery"]');
  if(shutter)shutter.disabled=true;
  if(finishButton){
    finishButton.disabled=true;
    finishButton.setAttribute('aria-busy','true');
    const title=finishButton.querySelector('strong');
    if(title)title.textContent='Preparando sua foto...';
  }
  try{
    const src=await mediaUrl(filter);
    const overlay=new Image();
    overlay.src=src;
    await new Promise((resolve,reject)=>{
      if(overlay.complete&&overlay.naturalWidth>0){resolve();return;}
      overlay.onload=resolve;overlay.onerror=()=>reject(new Error('Não foi possível aplicar o PNG ao resultado.'));
    });
    const source=gallery?gallery.img:video;
    if(!gallery&&(!video.videoWidth||!app.stream))throw new Error('A câmera parou. Ative-a novamente.');
    if(gallery&&!gallery.img.naturalWidth)throw new Error('Reabra a foto da galeria.');
    // Após a captura/importação, o usuário enquadra sem movimentar a moldura.
    const format=filterFormatOrLegacy(overlay.naturalWidth,overlay.naturalHeight);
    const sourceWidth=source.videoWidth||source.naturalWidth;
    const sourceHeight=source.videoHeight||source.naturalHeight;
    let sourceUrl=gallery?.url||null,ownsSourceUrl=false;
    if(!gallery){
      const rawCanvas=document.createElement('canvas');
      rawCanvas.width=sourceWidth;rawCanvas.height=sourceHeight;
      const rawContext=rawCanvas.getContext('2d');
      if(!rawContext)throw Error('Não foi possível congelar a fotografia.');
      rawContext.drawImage(source,0,0,sourceWidth,sourceHeight);
      const rawBlob=await new Promise((resolve,reject)=>
        rawCanvas.toBlob(b=>b?resolve(b):reject(Error('Não foi possível preparar a fotografia.')),'image/jpeg',.94));
      sourceUrl=URL.createObjectURL(rawBlob);
      ownsSourceUrl=true;
    }
    clearCapturedPhoto();
    app.framingDraft={sourceUrl,ownsSourceUrl,overlayUrl:src,
      sourceWidth,sourceHeight,format,zoom:1,dx:0,dy:0,
      smartTemplate:cloneSmartTemplate(currentSmartSession(filter,format.height),format.height),originalSmart:smartTemplateOf(filter,format.height),
      pointers:new Map(),gesture:null,saving:false};
    stopCamera();
    app.page='framing';
    render();
    window.scrollTo(0,0);
  }catch(error){toast(errorMessage(error));}
  finally{
    app.processing=false;
    if(shutter?.isConnected)shutter.disabled=false;
    if(finishButton?.isConnected){
      finishButton.disabled=false;
      finishButton.removeAttribute('aria-busy');
      const title=finishButton.querySelector('strong');
      if(title)title.textContent='Ajustar foto';
    }
  }
}

function shareCapturedPhoto(target='general'){
  const photo=app.captureData;
  if(!photo){toast('Fotografe primeiro para compartilhar.');return;}
  const file=photo.file;
  if(typeof navigator.share!=='function'||(typeof navigator.canShare==='function'&&!navigator.canShare({files:[file]}))){
    toast('O compartilhamento de imagens não está disponível aqui. Use Salvar no celular e abra a imagem no aplicativo desejado.');
    return;
  }
  if(target==='whatsapp')toast('Na lista de aplicativos, escolha WhatsApp para enviar a foto.');
  if(target==='instagram')toast('Na lista de aplicativos, escolha Instagram e, se disponível, Stories.');
  if(target==='save')toast('No iPhone, escolha Salvar Imagem ou Salvar em Arquivos.');
  // Must be invoked directly from the button's user gesture; do not await before navigator.share.
  navigator.share({files:[file],title:'Foto com filtro'})
    .catch(error=>{
      if(error?.name!=='AbortError')toast('Não foi possível compartilhar. Tente Salvar no celular.');
    });
}
function downloadCapturedPhoto(){
  const photo=app.captureData;
  if(!photo){toast('Fotografe primeiro para salvar.');return;}
  const a=document.createElement('a');
  a.href=photo.url;a.download=photo.name;
  document.body.appendChild(a);a.click();a.remove();
  toast('Download solicitado. Confira Arquivos ou Downloads no celular.');
}
function saveCapturedPhoto(){
  const isIOS=/iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const canShareFile=app.captureData && typeof navigator.share==='function' &&
    (typeof navigator.canShare!=='function'||navigator.canShare({files:[app.captureData.file]}));
  if(isIOS&&canShareFile)shareCapturedPhoto('save');
  else downloadCapturedPhoto();
}

async function logoutCurrentBrowser(){
  resetSmartSession();clearSmartAdmin();for(const fid of [...smartThumbs.keys()])clearSmartThumb(fid);
  if(logoutPending)return;
  logoutPending=true;
  // Primeiro encerra o acesso visual e remove o token persistido, sem
  // depender de uma resposta de rede para respeitar o clique em "Sair".
  setExplicitLogout(true);
  clearStoredAuthSession();
  app.adminTest.active=false;
  stopCamera();clearCapturedPhoto();clearGalleryPhoto();
  app.images.forEach(url=>URL.revokeObjectURL(url));app.images.clear();filterImageLoads.clear();filterImagePaths.clear();clientCatalogRequest=null;
  app.user=null;app.profile=null;app.company=null;
  app.companies=[];app.categories=[];app.filters=[];app.invoices=[];
  app.settings={};app.modal=null;app.selectedCategory=null;app.selectedFilter=null;
  app.page='dashboard';
  render();
  try {
    // 'local' encerra este navegador, sem desconectar outros dispositivos.
    const {error}=await api.auth.signOut({scope:'local'});
    if(error)console.warn('A sessão foi removida do aparelho, mas a revogação remota falhou.');
  } catch (_) {
    // Logout local permanece obrigatório mesmo sem conexão.
  } finally {
    clearStoredAuthSession();
    logoutPending=false;
  }
}
function toggleAdminSensitive(){
  if(app.profile?.role!=='admin')return;
  app.adminSensitiveHidden=!app.adminSensitiveHidden;
  try{localStorage.setItem('fs-admin-sensitive-hidden',app.adminSensitiveHidden?'1':'0');}catch(_){}
  const adminRoot=document.getElementById('adminLayout');
  if(!adminRoot)return;
  adminRoot.classList.toggle('admin-sensitive-hidden',app.adminSensitiveHidden);
  const control=adminRoot.querySelector('.admin-privacy-toggle');
  if(control){
    control.setAttribute('aria-pressed',String(app.adminSensitiveHidden));
    control.setAttribute('aria-label',app.adminSensitiveHidden?'Mostrar números do painel':'Desfocar números do painel');
    control.title=app.adminSensitiveHidden?'Mostrar números':'Desfocar números';
  }
}

let filterHoldTimer=null,filterHoldStart=null,filterHoldConsumed=false;
function clearFilterHold(){if(filterHoldTimer!==null)clearTimeout(filterHoldTimer);filterHoldTimer=null;filterHoldStart=null;}
async function downloadFilterPNG(fid){
  const filter=app.filters.find(f=>f.id===fid&&f.category_id===app.selectedCategory&&f.active);
  if(!filter)return;
  try{
    const {data,error}=await api.storage.from('company-filters').download(filter.storage_path);
    if(error)throw error;
    const template=smartTemplateOf(filter);
    const png=template?await smartComposite(await mediaUrl(filter),template):new Blob([data],{type:'image/png'});
    const url=URL.createObjectURL(png);
    const link=document.createElement('a');
    link.href=url;link.download='filtro-'+(app.filters.filter(f=>f.category_id===app.selectedCategory&&f.active).findIndex(f=>f.id===fid)+1)+'.png';
    document.body.appendChild(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
    toast('PNG solicitado! Confira Downloads ou Arquivos no celular.');
  }catch(error){console.warn('Download do PNG:',error);toast('Não foi possível baixar o filtro. Tente novamente.');}
}
function filterNumberPointerDown(event){
  const button=event.target.closest?.('.client-numbered-filter[data-id]');
  if(!button||event.button>0)return;
  clearFilterHold();filterHoldConsumed=false;
  filterHoldStart={x:event.clientX,y:event.clientY,id:button.dataset.id};
  filterHoldTimer=setTimeout(()=>{
    const id=filterHoldStart?.id;filterHoldTimer=null;
    if(!id)return;
    filterHoldConsumed=true;
    if(navigator.vibrate)navigator.vibrate(35);
    void downloadFilterPNG(id);
  },650);
}
function filterNumberPointerMove(event){
  if(!filterHoldStart)return;
  if(Math.hypot(event.clientX-filterHoldStart.x,event.clientY-filterHoldStart.y)>12)clearFilterHold();
}
function filterNumberClickCapture(event){
  if(!filterHoldConsumed)return;
  if(!event.target.closest?.('.client-numbered-filter'))return;
  event.preventDefault();event.stopImmediatePropagation();filterHoldConsumed=false;
}

async function click(event){const target=event.target.closest('[data-act],[data-nav]');if(!target)return;if(app.creativeAvailabilityBusy)return;if(target.dataset.nav){navigate(target.dataset.nav);return;}const act=target.dataset.act,uid=target.dataset.id;try{if(act.startsWith('creative-')){
  if(app.profile?.role!=='admin')return;
  const record=app.creativeMasters?.find(m=>m.id===uid);
  if(act==='creative-new')await openCreativePage();
  if(act==='creative-edit'&&record)await openCreativePage(record);
  if(act==='creative-availability'&&record)await openCreativeAvailability(record.id);
  if(act==='creative-update-clients'&&record)await openCreativeUpdate(record.id);
  if(act==='creative-duplicate'&&record)await openCreativePage(record,null,true);
  if(act==='creative-delete'&&record&&confirm('Excluir modelo mestre? As cópias dos clientes permanecerão intactas.')){await deleteCreativeMaster(api,record.id);await mountCreativeLibrary();}
  if(act==='creative-refresh')await mountCreativeLibrary();
  if(act==='creative-copy'){const f=app.filters.find(f=>f.id===uid&&f.creative_design);if(f)await openCreativePage(null,f)}
  if(act==='creative-retry')await resumeCreativeOnboarding(uid);
  return;
}if(act==='toggle-admin-sensitive'){toggleAdminSensitive();return;}if(act==='check-client-access'){
  if(app.profile?.role==='admin')return;
  await loadData();
  if(app.company?.access_paused||app.company?.active===false)toast('O acesso ainda está pausado. Entre em contato com o suporte.');
  else if(app.company)toast('Acesso liberado! Você já pode utilizar os filtros.');
  return;
}if(act==='open-mobile-menu'){setAdminMobileMenu(true);return;}if(act==='close-mobile-menu'){setAdminMobileMenu(false);return;}if(act==='start-admin-test'){
  if(app.profile?.role!=='admin')return;
  const co=app.companies.find(c=>c.id===app.adminTest.companyId);
  const ca=app.categories.find(c=>c.id===app.adminTest.categoryId&&c.company_id===co?.id);
  if(!co||!ca)return toast('Selecione uma empresa e categoria válidas.');
  const latest=await api.from('filters').select('*').order('sort_order');
  if(latest.error)throw latest.error;
  replaceFilterData(latest.data||[]);
  if(app.page!=='test-filters'||app.profile?.role!=='admin')return;
  app.adminTest.active=true;
  resetCameraSession(ca.id);
  return;
}if(act==='exit-admin-test'){exitAdminTest();return;}
if(act==='open-client-menu'){setClientCameraMenu(true);return;}if(act==='close-client-menu'){setClientCameraMenu(false);return;}if(act==='client-switch-category'){
  if(app.profile?.role==='client')await refreshClientCatalog();
  const next=app.categories.find(c=>c.id===uid);
  if(!next||(app.adminTest.active&&next.company_id!==app.adminTest.companyId))return;
  if(app.selectedCategory===uid){setClientCameraMenu(false);return;}
  resetCameraSession(uid);return;
}if(act==='logout'){await logoutCurrentBrowser();return;}if(act==='toggle-client-access'){
  if(app.profile?.role!=='admin')return;
  const company=app.companies.find(c=>c.id===uid);
  if(!company)return;
  const pause=!company.access_paused;
  if(pause&&!confirm('Pausar o acesso de '+company.name+'? O cliente verá uma mensagem para entrar em contato com o suporte, e seus filtros ficarão bloqueados até a reativação.'))return;
  const {error}=await api.from('companies').update({access_paused:pause}).eq('id',uid);
  if(error)throw error;
  await loadData();
  toast(pause?'Acesso pausado. Os dados e pagamentos foram preservados.':'Acesso reativado com sucesso.');
  return;
}if(act==='category-move-up'||act==='category-move-down'){
  await moveCategoryByButton(uid,act==='category-move-up'?-1:1);return;
}if(act==='close-modal'){closeModal();return;}if(act==='add-client'||act==='edit-client'){companyModal(act==='edit-client'?uid:null);return;}if(act==='add-category'||act==='edit-category'){categoryModal(act==='edit-category'?uid:null);return;}if(act==='add-invoice'||act==='edit-invoice'){invoiceModal(act==='edit-invoice'?uid:null);return;}if(act==='filter-batch-up'||act==='filter-batch-down'||act==='filter-batch-remove'){
  moveFilterBatch(Number(uid),act==='filter-batch-remove'?null:act==='filter-batch-up'?-1:1);return;
}if(act==='add-filter'){filterModal();return;}if(act==='smart-admin-new'){await openSmartAdmin();return;}if(act==='smart-admin-edit'){await openSmartAdmin(uid);return;}if(act==='smart-admin-back'){clearSmartAdmin();navigate('filters');return;}if(act==='smart-from-upload'){const form=$('filterForm');const file=filterBatch.length===1?filterBatch[0].file:null;await openSmartAdmin(null,{companyId:form?.elements.company_id.value,categoryId:form?.elements.category_id.value==='__new__'?'':form?.elements.category_id.value,file,name:file?.name.replace(/\.png$/i,'')});return;}if(act==='view-filter'){const selected=app.filters.find(f=>f.id===uid);if(selected&&(selected.smart_template||!selected.active))await openSmartAdmin(uid);else editFilterModal(uid);return;}if(act==='toggle-filter-preview-bg'){
  const preview=$('filterEditorPreview');if(!preview)return;
  const dark=preview.classList.toggle('is-dark');
  target.setAttribute('aria-pressed',String(dark));
  target.textContent=dark?'◐ Ver em fundo quadriculado':'◐ Ver em fundo escuro';
  return;
}if(act==='admin-change-password'){adminPasswordModal();return;}if(act==='reset-password'){openModal('Alterar senha do cliente',`<form class="form" id="passwordForm">${field('password','Nova senha (mínimo 6 caracteres)','','password',true,6)}${endForm}</form>`,'passwordForm');app.modal.recordId=uid;render();return;}if(act==='remove-client'){if(confirm('Excluir a empresa, seu login, categorias e PNGs? Esta ação é irreversível.')){await manager({action:'delete',company_id:uid});await refresh();}return;}if(act==='remove-category'){if(confirm('Excluir esta categoria? Os filtros vinculados também serão excluídos.')){
  const paths=app.filters.filter(f=>f.category_id===uid).map(f=>f.storage_path).filter(Boolean);
  const {error}=await api.from('categories').delete().eq('id',uid);
  if(error)throw error;
  if(paths.length){const {error:storageError}=await api.storage.from('company-filters').remove(paths);
    if(storageError)toast('Categoria removida, mas alguns PNGs precisam de limpeza no armazenamento.');
  }
  await refresh();
}return;}if(act==='remove-filter'){
  if(!confirm('Excluir este filtro permanentemente? O arquivo PNG também será removido.'))return;
  const filter=app.filters.find(f=>f.id===uid);
  if(!filter)return;
  const {error}=await api.from('filters').delete().eq('id',uid);
  if(error)throw error;
  if(app.images.has(uid)){URL.revokeObjectURL(app.images.get(uid));app.images.delete(uid);}
  if(app.modal?.formId==='editFilterForm')closeModal();
  if(app.page==='smart-admin'){clearSmartAdmin();app.page='filters';}
  clearSmartThumb(uid);
  const removed=await api.storage.from('company-filters').remove([filter.storage_path]);
  if(removed.error)toast('Filtro excluído, mas o PNG antigo precisa de limpeza no Storage.');
  await loadData();
  return;
}if(act==='remove-invoice'){if(confirm('Excluir esta cobrança?')){const {error}=await api.from('invoices').delete().eq('id',uid);if(error)throw error;await refresh();}return;}if(act==='toggle-paid'){const invoice=app.invoices.find(i=>i.id===uid);const paid=invoice.status!=='paid';const {error}=await api.from('invoices').update({status:paid?'paid':'pending',paid_at:paid?new Date().toISOString():null}).eq('id',uid);if(error)throw error;await refresh();return;}if(act==='client-refresh-filters'){if(app.profile?.role==='client'){await refreshClientCatalog();toast('Filtros atualizados.')}return;}if(act==='open-category'){if(app.profile?.role==='client')await refreshClientCatalog();if(app.categories.some(c=>c.id===uid))resetCameraSession(uid);else toast('Categoria indisponível.');return;}if(act==='back-categories'){navigate('categories');refreshClientHome();return;}if(act==='choose-filter'){
  const f=app.filters.find(x=>x.id===uid);
  if(!f||f.category_id!==app.selectedCategory||
     (app.adminTest.active&&f.company_id!==app.adminTest.companyId))return;
  selectFilter(uid);return;
}if(act==='activate-camera'){await startCamera();return;}if(act==='flip-camera'){await startCamera(app.facing==='user'?'environment':'user');return;}if(act==='use-camera'){resetCameraSession();return;}if(act==='pick-gallery'){$('galleryPhotoInput')?.click();return;}if(act==='capture'||act==='finish-gallery'){capture();return;}
if(act==='framing-back'){cancelPhotoFraming();return;}
if(act==='framing-finish'){void finishPhotoFraming();return;}
if(act==='photo-edit'){photoTextOpen();return;}
if(act==='text-eyedropper'){void openPhotoEyedropper();return;}
if(act==='eye-cancel'){cancelPhotoEyedropper();return;}
if(act==='eye-use-color'){usePhotoEyedropperColor();return;}
if(act==='text-tool'){
  if(!app.photoEditor||!['text','font','color','style'].includes(uid))return;
  if(uid==='text'){photoTextAdd();return;}
  app.photoEditor.tool=app.photoEditor.tool===uid?null:uid;
  render();return;
}
if(act==='text-smaller'||act==='text-larger'){
  const item=photoTextActive();
  if(!item)return;
  item.size=Math.max(4,Math.min(600,Math.round(item.size*(act==='text-smaller'?.75:1.25))));
  photoTextRefreshLayers();
  photoTextRefreshControls();
  return;
}
if(act==='text-confirm'){photoTextComposeDone();return;}
if(act==='text-add-here'){photoTextAdd();return;}
if(act==='text-add'){photoTextAdd();return;}
if(act==='text-duplicate'){
  const editor=app.photoEditor,item=photoTextActive();if(!editor||!item)return;
  const copy={...item,id:id(),x:Math.min(1.1,item.x+.045),y:Math.min(1.1,item.y+.035)};
  editor.texts.push(copy);editor.selectedId=copy.id;editor.tool=null;render();return;
}
if(act==='text-more'){
  if(!app.photoEditor)return;app.photoEditor.tool='style';render();return;
}
if(act==='text-edit'){photoTextComposeOpen();return;}
if(act==='text-cancel'){photoTextCancel();return;}
if(act==='text-finish'){void photoTextFinish();return;}
if(act==='text-delete'){
  const editor=app.photoEditor,selected=photoTextActive();
  if(editor&&selected){
    editor.texts=editor.texts.filter(item=>item.id!==selected.id);
    editor.selectedId=editor.texts.at(-1)?.id||null;
    if(!editor.texts.length)editor.tool=null;
    render();
  }
  return;
}
if(act==='text-font'||act==='text-style'||act==='text-color'||act==='text-effect-color'){
  photoTextChange(act.slice(5),uid);return;
}
if(act==='photo-share'){shareCapturedPhoto();return;}if(act==='photo-instagram'){shareCapturedPhoto('instagram');return;}if(act==='photo-whatsapp'){shareCapturedPhoto('whatsapp');return;}if(act==='photo-save'){saveCapturedPhoto();return;}if(act==='photo-back'||act==='photo-retake'||act==='photo-change-filter'){backToCamera();return;}}catch(error){toast(errorMessage(error));}}
function setClientCameraMenu(open){
  const root=document.querySelector('.client-app.is-camera');
  const drawer=$('clientCameraDrawer');
  if(!root||!drawer)return;
  root.classList.toggle('client-camera-menu-open',open);
  drawer.inert=!open;
  drawer.setAttribute('aria-hidden',String(!open));
  const toggle=document.querySelector('.client-camera-menu-toggle');
  toggle?.setAttribute('aria-expanded',String(open));
  document.body.classList.toggle('client-camera-menu-lock',open);
  if(open)drawer.querySelector('.client-camera-drawer-close')?.focus();
  else toggle?.focus();
}
function setAdminMobileMenu(open){
  const layout=$('adminLayout'),button=document.querySelector('.mobile-menu-toggle');
  if(!layout)return;
  layout.classList.toggle('admin-menu-open',open);
  button?.setAttribute('aria-expanded',String(open));
  document.body.classList.toggle('mobile-menu-lock',open&&window.matchMedia('(max-width:700px)').matches);
  if(open)document.querySelector('.sidebar-close')?.focus();
  else if(!document.querySelector('.overlay'))button?.focus();
}
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&app.page==='framing'){cancelPhotoFraming();return;}
  if(event.key==='Escape'&&app.page==='editor'){
    if(app.photoEditor?.eyedropper)cancelPhotoEyedropper();
    else if(app.photoEditor?.composing)photoTextComposeDone();
    else photoTextCancel();
    return;
  }
  if(event.key==='Escape'&&$('adminLayout')?.classList.contains('admin-menu-open'))setAdminMobileMenu(false);
  if(event.key==='Escape'&&app.modal?.formId==='editFilterForm')closeModal();
  if(event.key==='Escape'&&document.querySelector('.client-camera-menu-open'))setClientCameraMenu(false);
});
window.addEventListener('resize',()=>{
  if(window.innerWidth>700&&$('adminLayout')?.classList.contains('admin-menu-open'))setAdminMobileMenu(false);
});

$('root').addEventListener('click',photoTextStageClicked);
$('root').addEventListener('click',filterNumberClickCapture,true);
$('root').addEventListener('pointerdown',filterNumberPointerDown);
$('root').addEventListener('pointermove',filterNumberPointerMove);
$('root').addEventListener('pointerup',clearFilterHold);
$('root').addEventListener('pointercancel',clearFilterHold);
$('root').addEventListener('pointerleave',clearFilterHold);
$('root').addEventListener('contextmenu',event=>{if(event.target.closest?.('.client-numbered-filter'))event.preventDefault();});
$('root').addEventListener('click',click);
document.addEventListener('pointerdown',event=>{if(event.target.closest?.('#photoTextConfirm'))event.preventDefault();},true);
document.addEventListener('pointerdown',photoTextOutsidePointerDown,true);
$('root').addEventListener('focusout',photoTextInputBlurred);
$('root').addEventListener('keydown',photoTextLayerKeydown);
$('root').addEventListener('pointerdown',categoryOrderPointerDown);
$('root').addEventListener('pointerdown',photoTextPointerDown);
$('root').addEventListener('pointerdown',photoEyedropperPointerDown);
$('root').addEventListener('pointerdown',framingPointerDown);

$('root').addEventListener('input',photoTextInputChanged);

document.addEventListener('pointermove',photoTextPointerMove,{passive:false});
document.addEventListener('pointermove',photoEyedropperPointerMove,{passive:false});
document.addEventListener('pointerup',photoEyedropperPointerUp);
document.addEventListener('pointercancel',photoEyedropperPointerUp);
document.addEventListener('pointermove',framingPointerMove,{passive:false});
document.addEventListener('pointerup',framingPointerEnd);
document.addEventListener('pointercancel',framingPointerEnd);

document.addEventListener('pointerup',photoTextPointerUp);
document.addEventListener('pointercancel',photoTextPointerUp);
window.addEventListener('resize',photoTextSyncPixels,{passive:true});
window.visualViewport?.addEventListener('resize',photoTextSyncPixels,{passive:true});
document.addEventListener('pointermove',categoryOrderPointerMove,{passive:false});
document.addEventListener('pointerup',event=>{void categoryOrderPointerEnd(event);});
document.addEventListener('pointercancel',event=>{void categoryOrderPointerEnd(event,true);});

$('root').addEventListener('submit',handleForm);
$('root').addEventListener('change',event=>{
  if(event.target.id==='filterLibraryCompany'&&app.profile?.role==='admin'&&app.page==='filters'){
    app.filterLibraryCompanyId=event.target.value;
    app.filterLibraryCategoryId='';
    render();return;
  }
  if(event.target.id==='filterLibraryCategory'&&app.profile?.role==='admin'&&app.page==='filters'){
    app.filterLibraryCategoryId=event.target.value;
    render();return;
  }
  if(event.target.id==='categoryOrderCompany'&&app.profile?.role==='admin'&&app.page==='filters'){
    app.categoryOrderCompanyId=event.target.value;
    render();return;
  }

  if(app.profile?.role==='admin'&&app.page==='test-filters'){
    if(event.target.id==='testCompanySelect'){
      app.adminTest.companyId=event.target.value;
      app.adminTest.categoryId=null;
      render();return;
    }
    if(event.target.id==='testCategorySelect'){
      app.adminTest.categoryId=event.target.value;
      render();return;
    }
  }
if(app.modal?.formId==='filterForm'){if(event.target.id==='filterBatchFile')setFilterBatch(event.target.files);if(event.target.id==='f_company_id')updateCategoryOptions();if(event.target.id==='filterCategory')updateNewCategoryField();}if(event.target.id==='editFilterFile'){
  previewReplacementFilter(event.target.files?.[0]||null);return;
}
if(event.target.id==='galleryPhotoInput'){const file=event.target.files?.[0];event.target.value='';if(file)loadGalleryPhoto(file);}});
init();
