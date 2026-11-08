import {tourView,mountTour} from './auth-tour.js';
import { esc,seed,validateState,normalizeBoards } from './model.js';
import { openDialog } from './dialogs.js';
import { translate } from './i18n.js';
import { emptyPersonal } from './personal-model.js';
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
let lang='ru',expectedUser;try{lang=localStorage.getItem('lilaxy.auth.lang')||'ru';}catch{}if(!copy[lang])lang='ru';
const text=key=>copy[lang][key]||copy.ru[key]||copy[lang].network;
async function api(url,method='GET',data){
 const response=await fetch('/api/'+url,{method,credentials:'same-origin',signal:AbortSignal.timeout(20000),headers:{...(data?{'Content-Type':'application/json'}:{}),...(expectedUser?{'X-Lilaxy-User':expectedUser}:{})},body:data?JSON.stringify(data):undefined});
 const result=await response.json();if(!response.ok)throw Object.assign(Error(result.error),{status:response.status});return result;
}
async function signIn(){
 return new Promise(resolve=>{
  let mode=location.pathname==='/register'?'register':'login';
  const onHistory=()=>{mode=location.pathname==='/register'?'register':'login';draw();};
  addEventListener('popstate',onHistory);
  const finish=user=>{removeEventListener('popstate',onHistory);if(location.pathname==='/register')history.replaceState(null,'','/');resolve(user);};
  function draw(values={}){
   document.querySelector('#app').innerHTML=`<main class="auth-page ${mode==='register'?'auth-page-register':''}"><div class="auth-layout ${mode==='register'?'auth-register-layout':''}"><section class="auth-card"><a class="auth-brand" href="/">Lilaxy</a><h1 class="auth-title">${text(mode==='register'?'register':'welcome')}</h1><p>${text('hint')}</p><details class="auth-languages"><summary aria-label="${text('language')}">${lang==='uk'?'UA':lang.toUpperCase()}</summary><div class="auth-language-list">${[['ru','Русский'],['uk','Українська'],['en','English']].map(([l,name])=>`<button type="button" data-lang="${l}" lang="${l}" aria-pressed="${lang===l}">${name}</button>`).join('')}</div></details><form><label>${text('email')}<input type="email" name="email" autocomplete="email" required maxlength="254"></label><label>${text('password')}<input type="password" name="password" autocomplete="${mode==='login'?'current-password':'new-password'}" minlength="12" maxlength="128" required></label><p class="auth-error" role="alert"></p><button class="primary-button" type="submit">${text(mode)}</button></form><a class="auth-switch" href="${mode==='login'?'/register':'/'}">${text(mode==='login'?'register':'login')}</a></section>${mode==='register'?tourView(lang):''}</div></main>`;
   document.querySelectorAll('[data-lang]').forEach(el=>el.onclick=()=>{const values=Object.fromEntries(new FormData(document.querySelector('.auth-card form')));lang=el.dataset.lang;try{localStorage.setItem('lilaxy.auth.lang',lang);}catch{}draw(values);});
   for(const [name,value] of Object.entries(values))document.querySelector('.auth-card [name="'+name+'"]').value=value;
   document.documentElement.lang=lang;
   document.querySelector('.auth-languages').addEventListener('keydown',event=>{if(event.key==='Escape')event.currentTarget.open=false;});
   document.querySelector('.auth-switch').onclick=event=>{event.preventDefault();const values=Object.fromEntries(new FormData(document.querySelector('.auth-card form')));mode=mode==='login'?'register':'login';history.pushState(null,'',mode==='register'?'/register':'/');draw(values);document.querySelector('.auth-title').focus();};
   if(mode==='register')mountTour(document.querySelector('.auth-tour'),lang);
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
function fresh(){const state=seed();state.lang=lang;state.personal=emptyPersonal();state.projects=state.projects.slice(0,1);const p=state.projects[0];p.name=text('project');p.description='';p.nodes=[];p.edges=[];p.releases=[];return normalizeBoards(state);}
async function initialState(){
 let previous;try{previous=JSON.parse(localStorage.getItem('dash.workspace.v1'));if(!validateState(previous))previous=null;}catch{}
 if(!previous)return fresh();
 return new Promise(resolve=>{
  document.querySelector('#app').innerHTML=`<main class="auth-page"><section class="auth-card"><h1>Lilaxy</h1><p>${text('migration')}</p><button class="primary-button" id="move-local">${text('import')}</button><button class="secondary-button" id="start-fresh">${text('fresh')}</button></section></main>`;
  document.querySelector('#move-local').onclick=()=>resolve(previous);document.querySelector('#start-fresh').onclick=()=>resolve(fresh());
 });
}
export async function openAccount(){
 let user;
 for(;;){try{({user}=await api('auth/me'));break;}catch(error){if(error.status===401){user=await signIn();break;}
  await new Promise(resolve=>{document.querySelector('#app').innerHTML=`<main class="auth-page"><section class="auth-card"><h1>Lilaxy</h1><p>${text('network')}</p><button>${text('retry')}</button></section></main>`;document.querySelector('.auth-card button').onclick=resolve;});}}
 expectedUser=user.id;
 let remote;
 for(;;){try{remote=await api('workspace');break;}catch{await new Promise(resolve=>{document.querySelector('#app').innerHTML=`<main class="auth-page"><section class="auth-card"><p>${text('network')}</p><button>${text('retry')}</button></section></main>`;document.querySelector('.auth-card button').onclick=resolve;});}}
 const key='lilaxy.pending.'+user.id;
 let pending=null;try{pending=JSON.parse(localStorage.getItem(key));if(pending&&!validateState(pending.state))pending=null;}catch{}
 let revision=remote.revision,blocked=pending&&pending.revision!==revision?'conflict':null;
 let state=pending?.state||remote.state||await initialState();lang=state.lang;
 let queued=pending?JSON.stringify(state):null,timer,busy=false,status=blocked||'saved';
 function download(){const url=URL.createObjectURL(new Blob([queued||JSON.stringify(state)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='lilaxy-unsynced.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 function decorate(){
  document.querySelectorAll('.save-state').forEach(el=>{el.textContent=text(status);el.title=text(status);el.classList.toggle('error',!['saved','saving'].includes(status));});
  const row=document.querySelector('.user-row');
  if(row){row.querySelector('.user-copy strong').textContent=user.displayName||user.email;const avatar=row.querySelector('.user-avatar');avatar.textContent=Array.from(user.displayName||user.email)[0].toUpperCase();avatar.title=text('accountSettings');avatar.setAttribute('aria-label',text('accountSettings'));avatar.setAttribute('aria-haspopup','dialog');row.querySelector('.user-copy span').textContent=text(status);
   if(!row.querySelector('[data-account-logout]')){const button=document.createElement('button');button.type='button';button.dataset.accountLogout='';button.className='account-logout';button.textContent=text('logout');button.onclick=async()=>{if(queued||busy){alert(text('pending'));download();return;}try{await api('auth/logout','POST',{});localStorage.removeItem(key);location.reload();}catch{alert(text('network'));}};row.append(button);}}
  let banner=document.querySelector('#account-status');
  if(!['saved','saving'].includes(status)){
   if(!banner){banner=document.createElement('div');banner.id='account-status';banner.className='account-banner';banner.setAttribute('role','status');document.body.append(banner);}
   banner.innerHTML=`<span>${esc(text(status))}</span><button data-download>${text('download')}</button>${blocked?`<button data-reload>${text('reload')}</button>`:''}`;
   banner.querySelector('[data-download]').onclick=download;
   const reload=banner.querySelector('[data-reload]');if(reload)reload.onclick=()=>{download();localStorage.removeItem(key);queued=null;location.reload();};
  }else banner?.remove();
 }
 async function flush(){
  if(busy||blocked||!queued)return;busy=true;status='saving';decorate();const snapshot=queued;
  try{const result=await api('workspace','PUT',{state:JSON.parse(snapshot),revision});revision=result.revision;
   if(queued===snapshot){queued=null;localStorage.removeItem(key);}else localStorage.setItem(key,JSON.stringify({state:JSON.parse(queued),revision}));status=queued?'saving':'saved';
  }catch(error){if(error.status===409)blocked='conflict';if(error.status===401)blocked='expired';status=blocked||'offline';}
  finally{busy=false;decorate();if(queued&&!blocked)timer=setTimeout(flush,3000);}
 }
 function openSettings(){
  openDialog({title:text('accountSettings'),t:key=>copy[lang][key]||translate(lang,key),body:`<label>${text('displayName')}<input name="displayName" value="${esc(user.displayName||user.email.split('@')[0])}" maxlength="100" required autofocus autocomplete="nickname"></label><label>${text('email')}<input type="email" name="email" value="${esc(user.email)}" maxlength="254" required autocomplete="email"></label><label>${text('newPassword')}<input type="password" name="password" minlength="12" maxlength="128" autocomplete="new-password"><small>${text('passwordHint')}</small></label><label>${text('currentPassword')}<input type="password" name="currentPassword" required maxlength="128" autocomplete="current-password"></label><p class="auth-error" role="alert"></p>`,onSubmit:async(values,dialog)=>{
   const button=dialog.querySelector('[type=submit]');if(button.disabled)return;button.disabled=true;
   try{const result=await api('auth/account','PUT',Object.fromEntries(values));user=result.user;dialog.close();decorate();}
   catch(error){dialog.querySelector('.auth-error').textContent=text(error.message);}finally{button.disabled=false;}
  }});
 }
 function save(next){state=next;lang=state.lang;queued=JSON.stringify(state);try{localStorage.setItem(key,JSON.stringify({state,revision}));}catch{}status=blocked||'saving';clearTimeout(timer);timer=setTimeout(flush,500);decorate();}
 addEventListener('beforeunload',event=>{if(queued||busy){event.preventDefault();event.returnValue='';}});
 addEventListener('online',()=>flush());
 const observer=new MutationObserver(()=>{observer.disconnect();decorate();observer.observe(document.querySelector('#app'),{childList:true,subtree:true});});
 observer.observe(document.querySelector('#app'),{childList:true,subtree:true});
 if(!remote.state&&!pending)save(state);else if(pending&&!blocked)timer=setTimeout(flush,500);
 return {state,save,decorate,openSettings};
}
