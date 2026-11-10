import {tourView,mountTour} from './auth-tour.js';
import { esc,seed,validateState,normalizeBoards,loadState } from './model.js';
import { openDialog } from './dialogs.js';
import { translate } from './i18n.js';
import { emptyPersonal } from './personal-model.js';
import { icon } from './icons.js';
import { avatarData } from './avatar.js';
import { languages,preferredLanguage,showCookies,readDevicePreferences,chooseDevicePreference,resolveTheme } from './preferences.js';
import { collaborationDialogs } from './sharing.js';
import { workspaceSync } from './workspace-sync.js';
const copy={
 ru:{login:'Войти',register:'Создать аккаунт',email:'Электронная почта',password:'Пароль',welcome:'Ваши проекты всегда с вами',hint:'Проекты, заметки и личные записи сохраняются в вашем аккаунте.',network:'Сервер недоступен. Попробуйте ещё раз.',invalid_credentials:'Неверная почта или пароль.',credentials_format:'Укажите почту и пароль от 12 до 128 символов.',email_exists:'Эта почта уже зарегистрирована. Войдите в аккаунт.',rate_limit:'Слишком много попыток. Повторите через 15 минут.',logout:'Выйти',saved:'Сохранено в аккаунте',saving:'Сохранение…',offline:'Нет связи — изменения ожидают отправки',conflict:'Данные изменились в другой вкладке. Скачайте свои изменения, затем загрузите актуальные данные.',expired:'Сессия закончилась. Скачайте изменения и войдите снова.',download:'Скачать изменения',reload:'Загрузить с сервера',migration:'В этом браузере есть прежние локальные данные. Перенести их в новый аккаунт?',import:'Перенести данные',fresh:'Начать с чистого пространства',project:'Мой проект',pending:'Есть неотправленные изменения. Дождитесь сохранения или скачайте их.',retry:'Повторить'},
 en:{login:'Sign in',register:'Create account',email:'Email',password:'Password',welcome:'Your projects, wherever you are',hint:'Projects, notes and personal records are saved in your account.',network:'Server unavailable. Please try again.',invalid_credentials:'Incorrect email or password.',credentials_format:'Enter an email and a password of 12–128 characters.',email_exists:'Email already registered. Please sign in.',rate_limit:'Too many attempts. Try again in 15 minutes.',logout:'Sign out',saved:'Saved to account',saving:'Saving…',offline:'Offline — changes waiting to sync',conflict:'Data changed in another tab. Download your edits, then load the latest data.',expired:'Session expired. Download your edits and sign in again.',download:'Download changes',reload:'Load from server',migration:'This browser has local data. Move it to your new account?',import:'Move local data',fresh:'Start fresh',project:'My project',pending:'Changes have not synced. Wait for saving or download them.',retry:'Retry'},
 uk:{login:'Увійти',register:'Створити акаунт',email:'Електронна пошта',password:'Пароль',welcome:'Ваші проєкти завжди з вами',hint:'Проєкти, нотатки й особисті записи зберігаються у вашому акаунті.',network:'Сервер недоступний. Спробуйте ще раз.',invalid_credentials:'Невірна пошта або пароль.',credentials_format:'Вкажіть пошту та пароль від 12 до 128 символів.',email_exists:'Пошту вже зареєстровано. Увійдіть в акаунт.',rate_limit:'Забагато спроб. Повторіть через 15 хвилин.',logout:'Вийти',saved:'Збережено в акаунті',saving:'Збереження…',offline:'Немає зв’язку — зміни очікують надсилання',conflict:'Дані змінилися в іншій вкладці. Завантажте свої зміни, потім отримайте актуальні дані.',expired:'Сесія завершилась. Завантажте зміни й увійдіть знову.',download:'Завантажити зміни',reload:'Отримати з сервера',migration:'У браузері є локальні дані. Перенести їх до нового акаунта?',import:'Перенести дані',fresh:'Почати з чистого простору',project:'Мій проєкт',pending:'Є ненадіслані зміни. Дочекайтеся збереження або завантажте їх.',retry:'Повторити'}
};
const accountCopy={
 ru:{accountSettings:'Настройки аккаунта',displayName:'Отображаемое имя',currentPassword:'Текущий пароль',newPassword:'Новый пароль',passwordHint:'Оставьте пустым, чтобы сохранить текущий пароль.',name_format:'Введите имя до 100 символов.',language:'Язык',save:'Сохранить',cancel:'Отмена',close:'Закрыть'},
 uk:{accountSettings:'Налаштування акаунта',displayName:'Відображуване ім’я',currentPassword:'Поточний пароль',newPassword:'Новий пароль',passwordHint:'Залиште порожнім, щоб зберегти поточний пароль.',name_format:'Введіть ім’я до 100 символів.',language:'Мова',save:'Зберегти',cancel:'Скасувати',close:'Закрити'},
 en:{accountSettings:'Account settings',displayName:'Display name',currentPassword:'Current password',newPassword:'New password',passwordHint:'Leave blank to keep your current password.',name_format:'Enter a name of up to 100 characters.',language:'Language',save:'Save',cancel:'Cancel',close:'Close'}
};
for(const language of Object.keys(copy))Object.assign(copy[language],accountCopy[language]);
copy.en.origin='Sign-in is unavailable at this address. Open app.lilaxy.com and try again.';
copy.ru.origin='Вход с этого адреса недоступен. Откройте app.lilaxy.com и попробуйте снова.';
copy.uk.origin='Вхід із цієї адреси недоступний. Відкрийте app.lilaxy.com і спробуйте ще раз.';
const requested=new URLSearchParams(location.search).get('lang');
let savedLanguage;
try{savedLanguage=localStorage.getItem('lilaxy.auth.lang');}catch{}
let lang=preferredLanguage(requested||readDevicePreferences().lang||savedLanguage),expectedUser;
const authTheme=matchMedia('(prefers-color-scheme: dark)');
const applyAuthTheme=()=>{if(!expectedUser)document.documentElement.dataset.theme=resolveTheme(readDevicePreferences().theme,authTheme.matches);};
applyAuthTheme();authTheme.addEventListener('change',applyAuthTheme);addEventListener('focus',applyAuthTheme);showCookies(lang);
const text=key=>copy[lang][key]||copy.ru[key]||translate(lang,key);
const accountPath=user=>'/@'+encodeURIComponent(user.username||'user-'+user.id);
const currentHandle=()=>location.pathname.startsWith('/@')?decodeURIComponent(location.pathname.slice(2)).toLowerCase():'';
const canonical=user=>history.replaceState(null,'',accountPath(user));
const home=['lilaxy.com','www.lilaxy.com','app.lilaxy.com'].includes(location.hostname)?'https://lilaxy.com/':'/welcome';
async function api(url,method='GET',data,headers={}){
 const response=await fetch('/api/'+url,{method,credentials:'same-origin',signal:AbortSignal.timeout(20000),headers:{...(data?{'Content-Type':'application/json'}:{}),...(expectedUser?{'X-Lilaxy-User':expectedUser}:{}),...headers},body:data?JSON.stringify(data):undefined});
 if(response.status===304)return null;
 const result=await response.json();if(!response.ok)throw Object.assign(Error(result.error),{status:response.status});
 if(url==='workspace'&&method==='GET')result.etag=response.headers.get('etag');
 return result;
}
async function signIn(){
 const adding=new URLSearchParams(location.search).has('add');
 const {accounts}=await api('auth/accounts').catch(()=>({accounts:[]}));
 return new Promise(resolve=>{
  let mode=location.pathname==='/register'?'register':'login';
  const onHistory=()=>{mode=location.pathname==='/register'?'register':'login';draw();};
  addEventListener('popstate',onHistory);
  const finish=user=>{removeEventListener('popstate',onHistory);canonical(user);resolve(user);};
  function draw(values={}){
   document.querySelector('#app').innerHTML=`<main class="auth-page auth-page-showcase"><div class="auth-layout auth-showcase-layout"><section class="auth-card"><a class="auth-brand" href="${home}">Lilaxy</a><h1 class="auth-title">${text(mode==='register'?'register':'welcome')}</h1><p>${text('hint')}</p><details class="auth-languages"><summary aria-label="${text('language')}">${lang==='uk'?'UA':lang.toUpperCase()}</summary><div class="auth-language-list">${languages.map(([l,name])=>`<button type="button" data-lang="${l}" lang="${l}" aria-pressed="${lang===l}">${name}</button>`).join('')}</div></details><form><label>${text('email')}<input type="email" name="email" autocomplete="email" required maxlength="254"></label><label>${text('password')}<input type="password" name="password" autocomplete="${mode==='login'?'current-password':'new-password'}" minlength="12" maxlength="128" required></label><p class="auth-error" role="alert"></p><button class="primary-button" type="submit">${text(mode)}</button></form><a class="auth-switch" href="${mode==='login'?'/register':'/'}">${text(mode==='login'?'register':'login')}</a>${accounts.length ? `<nav class="auth-accounts" aria-label="${text('accounts')}">${accounts.map(user=>`<a href="${accountPath(user)}">${esc(user.displayName||user.email)}</a>`).join('')}</nav>` : ''} </section>${tourView(lang)}</div></main>`;
   document.querySelectorAll('[data-lang]').forEach(el=>el.onclick=()=>{const values=Object.fromEntries(new FormData(document.querySelector('.auth-card form')));lang=el.dataset.lang;chooseDevicePreference('lang',lang);draw(values);});
   for(const [name,value] of Object.entries(values))document.querySelector('.auth-card [name="'+name+'"]').value=value;
   document.documentElement.lang=lang;showCookies(lang);
   document.querySelector('.auth-languages').addEventListener('keydown',event=>{if(event.key==='Escape')event.currentTarget.open=false;});
   document.querySelector('.auth-switch').onclick=event=>{event.preventDefault();const values=Object.fromEntries(new FormData(document.querySelector('.auth-card form')));mode=mode==='login'?'register':'login';history.pushState(null,'',(mode==='register'?'/register':'/')+(adding?'?add=1':''));draw(values);document.querySelector('.auth-title').focus();};
   mountTour(document.querySelector('.auth-tour'),lang);
   document.querySelector('.auth-title').tabIndex=-1;
   document.title=mode==='register'?text('register')+' — Lilaxy':'Lilaxy — '+text('welcome');
   document.querySelector('.auth-card form').onsubmit=async event=>{
    event.preventDefault();const form=event.currentTarget,button=form.querySelector('[type=submit]');button.disabled=true;
    try{const data=new FormData(form);const {user}=await api('auth/'+mode,'POST',{email:data.get('email'),password:data.get('password')});finish(user);}
    catch(error){form.querySelector('.auth-error').textContent=text(error.message);}finally{button.disabled=false;}
   };
  }draw();
 });
}
function fresh(){const state=seed();state.lang=lang;state.theme=readDevicePreferences().theme||'system';state.personal=emptyPersonal();state.projects=state.projects.slice(0,1);const p=state.projects[0];p.name=text('project');p.description='';p.nodes=[];p.edges=[];p.releases=[];return normalizeBoards(state);}
async function initialState(){
 let previous;try{previous=JSON.parse(localStorage.getItem('dash.workspace.v1'));if(!validateState(previous))previous=null;}catch{}
 if(!previous)return fresh();
 return new Promise(resolve=>{
  document.querySelector('#app').innerHTML=`<main class="auth-page"><section class="auth-card"><h1>Lilaxy</h1><p>${text('migration')}</p><button class="primary-button" id="move-local">${text('import')}</button><button class="secondary-button" id="start-fresh">${text('fresh')}</button></section></main>`;
  document.querySelector('#move-local').onclick=()=>resolve(previous);document.querySelector('#start-fresh').onclick=()=>resolve(fresh());
 });
}
export async function openAccount(){
 let user, signedIn=false;
 for(;;){try{if(new URLSearchParams(location.search).has('add')){user=await signIn();signedIn=true;break;}({user}=await api('auth/me','GET',undefined,{'X-Lilaxy-Account':currentHandle()}));break;}catch(error){if(error.status===401){user=await signIn();signedIn=true;break;}
  await new Promise(resolve=>{document.querySelector('#app').innerHTML=`<main class="auth-page"><section class="auth-card"><h1>Lilaxy</h1><p>${text('network')}</p><button>${text('retry')}</button></section></main>`;document.querySelector('.auth-card button').onclick=resolve;});}}
 expectedUser=user.id;canonical(user);
 let remote;
 for(;;){try{
   if(!signedIn){await api('auth/select','POST',{});signedIn=true;}
   remote=await api('workspace');break;
 }catch(error){
   if(error.status===401){location.replace(location.pathname);await new Promise(()=>{});}await new Promise(resolve=>{document.querySelector('#app').innerHTML=`<main class="auth-page"><section class="auth-card"><p>${text('network')}</p><button>${text('retry')}</button></section></main>`;document.querySelector('.auth-card button').onclick=resolve;});}}
 const key='lilaxy.pending.'+user.id;
 let pending=null;try{pending=JSON.parse(localStorage.getItem(key));if(pending&&(!validateState(pending.state)||pending.known&&!Array.isArray(pending.known)))pending=null;}catch{}

 const readState=value=>loadState({getItem:()=>JSON.stringify(value)});
 const normalize=value=>readState(value).state;
 const loaded=remote.state?readState(remote.state):null;
 if(loaded)remote.state=loaded.state;
 const state=pending?normalize(pending.state):remote.state||await initialState();
 lang=state.lang;
 let status='saved', checkingSession=false, sessionEnded=false;
 const sync=workspaceSync({api,remote,pending,state,key,normalize,onStatus(value){status=value;decorate();}});
 function expireSession(){
  if(sessionEnded)return;
  sessionEnded=true;sync.endSession();location.reload();
 }
 async function checkSession(){
  if(document.hidden||checkingSession||sessionEnded)return;
  checkingSession=true;
  try{await api('auth/status');}catch(error){if(error.status===401)expireSession();}
  finally{checkingSession=false;}
 }
 setInterval(checkSession,10000);
 document.addEventListener('visibilitychange',checkSession);
 function download(){
  const snapshot=sync.queued();
  if(!snapshot)return;
  const url=URL.createObjectURL(new Blob([snapshot],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download='lilaxy-unsynced.json';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 async function leave(path,logout=false){
  try{
   await sync.prepare();
   if(logout){await api('auth/logout','POST',{});sessionEnded=true;}
   location.assign(path);
  }catch(error){alert(text(error.message));}
 }
 function decorate(){
  document.querySelectorAll('.save-state').forEach(el=>{el.textContent=text(status);el.title=text(status);el.classList.toggle('error',!['saved','saving'].includes(status));});
  const row=document.querySelector('.user-row');

  if(row){
   row.querySelector('.user-copy strong').textContent=user.displayName||user.email;
   const avatar=row.querySelector('.user-avatar');
   if(user.avatar){
    let image=avatar.querySelector('img');
    if(!image){image=document.createElement('img');image.alt='';avatar.replaceChildren(image);}
    if(image.getAttribute('src')!==user.avatar)image.src=user.avatar;
   }else avatar.textContent=Array.from(user.displayName||user.email)[0].toUpperCase();
   avatar.title=text('accountSettings');avatar.setAttribute('aria-label',text('accountSettings'));
   avatar.setAttribute('aria-haspopup','dialog');row.querySelector('.user-copy span').textContent=text(status);
  }
  showCookies(lang);
  let banner=document.querySelector('#account-status');
  if(!['saved','saving'].includes(status)){
   if(!banner){banner=document.createElement('div');banner.id='account-status';banner.className='account-banner';banner.setAttribute('role','status');document.body.append(banner);}
   banner.innerHTML=`<span>${esc(text(status))}</span><button data-download>${text('download')}</button>${['conflict','expired'].includes(status)?`<button data-reload>${text('reload')}</button>`:''}`;
   banner.querySelector('[data-download]').onclick=download;
   const reload=banner.querySelector('[data-reload]');if(reload)reload.onclick=()=>{download();sync.discard();location.reload();};
  }else banner?.remove();
 }
 function openSettings(){
  let removeAvatar=false;
  openDialog({title:text('accountSettings'),subtitle:'@'+user.username,wide:true,t:text,body:`
   <div class="account-section">
    <h3>${text('profile')}</h3>
    <label>${text('displayName')}<input name="displayName" value="${esc(user.displayName||'')}" maxlength="100" autocomplete="nickname"></label>
    <label>${text('username')}<input name="username" value="${esc(user.username?.startsWith('user-')?'':user.username||'')}"
      maxlength="32" minlength="3" pattern="[a-zA-Z0-9][a-zA-Z0-9_]{2,31}" autocomplete="username"><small>${text('usernameHint')}</small></label>
    <div class="account-avatar-field">
      <label>${text('avatar')}<input type="file" name="avatar" accept="image/png,image/jpeg,image/webp"></label>
      ${user.avatar?`<button type="button" class="account-remove" data-remove-avatar>${text('removeAvatar')}</button>`:''}
    </div>
    <p class="auth-error" role="alert"></p>
   </div>
   <div class="account-section">
    <h3>${text('accounts')}</h3>
    <div class="sharing-list" data-accounts aria-live="polite">${text('loading')}</div>
    <div class="account-actions account-switch-actions"><button type="button" class="secondary-button" data-add-account>${text('addAccount')}</button>
    <button type="button" class="secondary-button" data-credentials>${text('credentials')}</button>
    <button type="button" class="secondary-button account-logout" data-logout>${icon('logout')}${text('logout')}</button></div>
    <button type="button" class="secondary-button" data-sessions>${icon('monitor')}${text('activeSessions')}</button>
   </div>
   <div class="account-section">
    <h3>${text('backups')}</h3>
    <div class="account-actions"><button type="button" class="secondary-button" data-action="export">${text('export')}</button>
    <button type="button" class="secondary-button" data-action="import">${text('import')}</button></div>
   </div>`,
   onSubmit:async(values,dialog)=>{
    const form=dialog.querySelector('form'),button=form.querySelector('[type=submit]');if(button.disabled)return;
    button.disabled=true;
    try{
     const file=values.get('avatar');
     const avatar=removeAvatar?'':file?.size?await avatarData(file):user.avatar||'';
     user=(await api('auth/profile','PUT',{displayName:values.get('displayName'),username:values.get('username'),avatar})).user;
     canonical(user);if(form.isConnected&&dialog.open)dialog.close();decorate();
    }catch(error){form.querySelector('.auth-error').textContent=text(error.message);}
    finally{button.disabled=false;}
   }});
  const dialog=document.querySelector('#editor'),list=dialog.querySelector('[data-accounts]');
  const fileInput=dialog.querySelector('[name=avatar]'),remove=dialog.querySelector('[data-remove-avatar]');
  if(remove){
   const setRemoval=value=>{removeAvatar=value;remove.textContent=text(value?'undo':'removeAvatar');};
   remove.onclick=()=>{fileInput.value='';setRemoval(!removeAvatar);};
   fileInput.addEventListener('change',()=>{if(fileInput.files.length)setRemoval(false);});
  }
  dialog.querySelector('[data-add-account]').onclick=()=>leave('/?add=1');
  dialog.querySelector('[data-credentials]').onclick=openCredentials;
  dialog.querySelector('[data-logout]').onclick=()=>leave('/',true);
  dialog.querySelector('[data-sessions]').onclick=openSessions;
  api('auth/accounts').then(({accounts})=>{
   list.innerHTML=accounts.map(other=>{
    const name=other.displayName||other.email;
    const initial=Array.from(name)[0].toUpperCase();
    const tones=['violet','blue','teal','rose'];
    const tone=tones[(parseInt(other.id.at(-1),16)||0)%tones.length];
    return `<div class="sharing-row"><div class="account-identity">
      <span class="account-list-avatar" aria-hidden="true" style="--avatar-fill:var(--md-fill-${tone});--avatar-ink:var(--md-ink-${tone})">
        ${esc(initial)}${other.avatar?`<img src="${esc(other.avatar)}" alt="" decoding="async">`:''}
      </span><span class="account-identity-copy"><strong>${esc(name)}</strong><small>@${esc(other.username)}</small></span>
      </div>${other.id===user.id?`<span class="account-current">${text('currentAccount')}</span>`:
      `<a class="secondary-button" href="${accountPath(other)}">${text('switchAccount')}</a>`}</div>`;
   }).join('');
   list.querySelectorAll('img').forEach(image=>image.addEventListener('error',()=>image.remove(),{once:true}));
   list.querySelectorAll('a').forEach(link=>link.onclick=event=>{event.preventDefault();leave(link.getAttribute('href'));});
  }).catch(()=>{list.textContent=text('network');});
 }
 function openSessions(){
  openDialog({title:text('activeSessions'),t:text,body:`<p class="column-hint">${text('trustedSessionHint')}</p>
    <div class="sharing-list" data-session-list aria-live="polite">${text('loading')}</div>
    <div class="account-actions" data-session-actions></div><p class="auth-error" role="alert"></p>`,
    footer:`<button type="button" class="secondary-button" data-session-back>${text('backToAccount')}</button>`});
  const dialog=document.querySelector('#editor'),list=dialog.querySelector('[data-session-list]');
  const error=dialog.querySelector('.auth-error'),actions=dialog.querySelector('[data-session-actions]');
  dialog.querySelector('[data-session-back]').onclick=openSettings;
  const stamp=new Intl.DateTimeFormat(lang,{dateStyle:'medium',timeStyle:'short',hour12:lang==='en'});
  const label=agent=>{
    const browser=/Edg|Edge/i.test(agent)?'Edge':/Chrome|CriOS/i.test(agent)?'Chrome':/Firefox|FxiOS/i.test(agent)?'Firefox':/Safari/i.test(agent)?'Safari':'';
    const system=/iPhone|iPad/i.test(agent)?'iOS':/Android/i.test(agent)?'Android':/Windows/i.test(agent)?'Windows':/Macintosh/i.test(agent)?'macOS':/Linux/i.test(agent)?'Linux':'';
    return [browser,system].filter(Boolean).join(' · ')||text('unknownDevice');
  };
  async function draw(){
   try{
    const {sessions,hasTrustedDevice}=await api('auth/sessions');
    if(!list.isConnected)return;
    const mayRevoke=sessions.some(session=>session.current&&session.trusted);
    const action=mayRevoke?'closeAllSessions':hasTrustedDevice?'replaceTrustedDevice':'trustThisDevice';
    actions.innerHTML=`<button type="button" class="${mayRevoke?'danger-button':'secondary-button'}">${text(action)}</button>`;
    actions.firstElementChild.onclick=()=>confirmSessionAction(action,mayRevoke);
    list.innerHTML=sessions.map(session=>`<div class="sharing-row session-row"><span class="session-details" tabindex="0"><strong>${esc(label(session.agent))}</strong> ·
      <small>${esc(stamp.format(session.createdAt))}${session.current?' · '+text('currentSession'):''}${session.trusted?' · '+text('trustedDevice'):''}</small></span>
      ${mayRevoke||session.current?`<button type="button" class="secondary-button" data-session-id="${esc(session.id)}" data-current="${session.current}">${text('revokeSession')}</button>`:''}</div>`).join('');
   }catch(failure){if(list.isConnected){list.textContent='';actions.replaceChildren();error.textContent=text(failure.message);}}
  }
  list.onclick=async event=>{
   const button=event.target.closest('[data-session-id]');
   if(!button||button.disabled||!confirm(text('revokeSessionConfirm')))return;
   button.disabled=true;error.textContent='';
   try{
    if(button.dataset.current==='true')await sync.prepare();
    const result=await api('auth/sessions','DELETE',{id:button.dataset.sessionId});
    if(result.current){sessionEnded=true;sync.endSession();location.assign('/');return;}
    await draw();
   }catch(failure){error.textContent=text(failure.message);}
   finally{button.disabled=false;}
  };
  draw();
 }
 function confirmSessionAction(action,closeAll){
  const hint=closeAll?'closeAllSessionsHint':action==='replaceTrustedDevice'?'replaceTrustHint':'trustDeviceHint';
  openDialog({title:text(action),t:text,body:`<p class="column-hint">${text(hint)}</p>
    <label>${text('currentPassword')}<input type="password" name="currentPassword" required maxlength="128" autocomplete="current-password" autofocus></label>
    <p class="auth-error" role="alert"></p>`,
    footer:`<button type="button" class="secondary-button" data-session-back>${text('cancel')}</button>
      <button type="submit" class="${closeAll?'danger-button':'primary-button'}">${text(action)}</button>`,
    onSubmit:async(values,dialog)=>{
      const form=dialog.querySelector('form'),button=form.querySelector('[type=submit]');
      if(button.disabled)return;
      button.disabled=true;
      const data={currentPassword:values.get('currentPassword')};
      try{
        if(closeAll){
          await api('auth/sessions','DELETE',{...data,all:true});
          sessionEnded=true;sync.endSession();location.replace(accountPath(user));
        }else{
          await api('auth/trusted-device','PUT',data);
          if(form.isConnected&&dialog.open)openSessions();
        }
      }catch(failure){if(form.isConnected)form.querySelector('.auth-error').textContent=text(failure.message);}
      finally{button.disabled=false;}
    }});
  document.querySelector('#editor [data-session-back]').onclick=openSessions;
 }
 function openCredentials(){
  openDialog({title:text('credentials'),t:text,body:`<label>${text('email')}<input type="email" name="email" autofocus value="${esc(user.email)}" maxlength="254" required autocomplete="email"></label><label>${text('newPassword')}<input type="password" name="password" minlength="12" maxlength="128" autocomplete="new-password"><small>${text('passwordHint')}</small></label><label>${text('currentPassword')}<input type="password" name="currentPassword" required maxlength="128" autocomplete="current-password"></label><p class="auth-error" role="alert"></p>`,onSubmit:async(values,dialog)=>{
   const form=dialog.querySelector('form'),button=form.querySelector('[type=submit]');if(button.disabled)return;button.disabled=true;
   try{user=(await api('auth/account','PUT',Object.fromEntries(values))).user;if(form.isConnected&&dialog.open)openSettings();decorate();}
   catch(error){form.querySelector('.auth-error').textContent=text(error.message);}finally{button.disabled=false;}
  }});
 }
 function start(update,ready){
  sync.start(value=>{lang=value.lang;update(value);},ready);
  let fetching=false, count=0;
  const mark=()=>{
   document.querySelectorAll('[data-action="notifications"]').forEach(button=>{
    button.classList.toggle('has-notifications',count>0);
    button.setAttribute('aria-label',count?text('notifications')+' ('+count+')':text('notifications'));
   });
  };
  async function refreshNotifications(){
   if(document.hidden||fetching)return;
   fetching=true;
   try{count=(await api('notifications')).notifications.length;mark();}catch{}finally{fetching=false;}
  }
  setInterval(refreshNotifications,12000);
  refreshNotifications();
  const dialogs=collaborationDialogs({api,t:text,prepare:sync.prepare,
    refresh:async force=>{await sync.refresh(force);refreshNotifications();}});
  return {...dialogs,mark};
 }
 function save(next){lang=next.lang;sync.save(next);}
 return {state,onboardingKey:remote.state?null:'lilaxy.tour.'+user.id,loadError:!!loaded?.error,save,decorate,openSettings,start,shared:sync.shared};
}
