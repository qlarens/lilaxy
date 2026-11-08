import { esc,seed,validateState,normalizeBoards } from './model.js';
import { emptyPersonal } from './personal-model.js';
const copy={
 ru:{login:'Войти',register:'Создать аккаунт',email:'Электронная почта',password:'Пароль (12–128 символов)',welcome:'Ваши проекты всегда с вами',hint:'Проекты, заметки и личные записи сохраняются в вашем аккаунте.',network:'Сервер недоступен. Попробуйте ещё раз.',invalid_credentials:'Неверная почта или пароль.',credentials_format:'Укажите почту и пароль от 12 до 128 символов.',email_exists:'Эта почта уже зарегистрирована. Войдите в аккаунт.',rate_limit:'Слишком много попыток. Повторите через 15 минут.',logout:'Выйти',saved:'Сохранено в аккаунте',saving:'Сохранение…',offline:'Нет связи — изменения ожидают отправки',conflict:'Данные изменились в другой вкладке. Скачайте свои изменения, затем загрузите актуальные данные.',expired:'Сессия закончилась. Скачайте изменения и войдите снова.',download:'Скачать изменения',reload:'Загрузить с сервера',migration:'В этом браузере есть прежние локальные данные. Перенести их в новый аккаунт?',import:'Перенести данные',fresh:'Начать с чистого пространства',project:'Мой проект',pending:'Есть неотправленные изменения. Дождитесь сохранения или скачайте их.',retry:'Повторить'},
 en:{login:'Sign in',register:'Create account',email:'Email',password:'Password (12–128 characters)',welcome:'Your projects, wherever you are',hint:'Projects, notes and personal records are saved in your account.',network:'Server unavailable. Please try again.',invalid_credentials:'Incorrect email or password.',credentials_format:'Enter an email and a password of 12–128 characters.',email_exists:'Email already registered. Please sign in.',rate_limit:'Too many attempts. Try again in 15 minutes.',logout:'Sign out',saved:'Saved to account',saving:'Saving…',offline:'Offline — changes waiting to sync',conflict:'Data changed in another tab. Download your edits, then load the latest data.',expired:'Session expired. Download your edits and sign in again.',download:'Download changes',reload:'Load from server',migration:'This browser has local data. Move it to your new account?',import:'Move local data',fresh:'Start fresh',project:'My project',pending:'Changes have not synced. Wait for saving or download them.',retry:'Retry'},
 uk:{login:'Увійти',register:'Створити акаунт',email:'Електронна пошта',password:'Пароль (12–128 символів)',welcome:'Ваші проєкти завжди з вами',hint:'Проєкти, нотатки й особисті записи зберігаються у вашому акаунті.',network:'Сервер недоступний. Спробуйте ще раз.',invalid_credentials:'Невірна пошта або пароль.',credentials_format:'Вкажіть пошту та пароль від 12 до 128 символів.',email_exists:'Пошту вже зареєстровано. Увійдіть в акаунт.',rate_limit:'Забагато спроб. Повторіть через 15 хвилин.',logout:'Вийти',saved:'Збережено в акаунті',saving:'Збереження…',offline:'Немає зв’язку — зміни очікують надсилання',conflict:'Дані змінилися в іншій вкладці. Завантажте свої зміни, потім отримайте актуальні дані.',expired:'Сесія завершилась. Завантажте зміни й увійдіть знову.',download:'Завантажити зміни',reload:'Отримати з сервера',migration:'У браузері є локальні дані. Перенести їх до нового акаунта?',import:'Перенести дані',fresh:'Почати з чистого простору',project:'Мій проєкт',pending:'Є ненадіслані зміни. Дочекайтеся збереження або завантажте їх.',retry:'Повторити'}
};
let lang='ru',expectedUser;try{lang=localStorage.getItem('lilaxy.auth.lang')||'ru';}catch{}if(!copy[lang])lang='ru';
const text=key=>copy[lang][key]||copy.ru[key]||copy[lang].network;
async function api(url,method='GET',data){
 const response=await fetch('/api/'+url,{method,credentials:'same-origin',signal:AbortSignal.timeout(20000),headers:{...(data?{'Content-Type':'application/json'}:{}),...(expectedUser?{'X-Lilaxy-User':expectedUser}:{})},body:data?JSON.stringify(data):undefined});
 const result=await response.json();if(!response.ok)throw Object.assign(Error(result.error),{status:response.status});return result;
}
async function signIn(){
 return new Promise(resolve=>{
  let mode='login';
  function draw(){
   document.querySelector('#app').innerHTML=`<main class="auth-page"><section class="auth-card"><h1>Lilaxy</h1><h2>${text('welcome')}</h2><p>${text('hint')}</p><div class="auth-languages">${['ru','uk','en'].map(l=>`<button type="button" data-lang="${l}" aria-pressed="${lang===l}">${l.toUpperCase()}</button>`).join('')}</div><form><label>${text('email')}<input type="email" name="email" autocomplete="email" required maxlength="254"></label><label>${text('password')}<input type="password" name="password" autocomplete="${mode==='login'?'current-password':'new-password'}" minlength="12" maxlength="128" required></label><p class="auth-error" role="alert"></p><button class="primary-button" type="submit">${text(mode)}</button></form><button class="auth-switch" type="button">${text(mode==='login'?'register':'login')}</button></section></main>`;
   document.querySelectorAll('[data-lang]').forEach(el=>el.onclick=()=>{lang=el.dataset.lang;localStorage.setItem('lilaxy.auth.lang',lang);draw();});
   document.querySelector('.auth-switch').onclick=()=>{mode=mode==='login'?'register':'login';draw();};
   document.querySelector('.auth-card form').onsubmit=async event=>{
    event.preventDefault();const form=event.currentTarget,button=form.querySelector('[type=submit]');button.disabled=true;
    try{const data=new FormData(form);const {user}=await api('auth/'+mode,'POST',{email:data.get('email'),password:data.get('password')});resolve(user);}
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
  if(row){row.querySelector('.user-copy strong').textContent=user.email;row.querySelector('.user-copy span').textContent=text(status);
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
 function save(next){state=next;lang=state.lang;queued=JSON.stringify(state);try{localStorage.setItem(key,JSON.stringify({state,revision}));}catch{}status=blocked||'saving';clearTimeout(timer);timer=setTimeout(flush,500);decorate();}
 addEventListener('beforeunload',event=>{if(queued||busy){event.preventDefault();event.returnValue='';}});
 addEventListener('online',()=>flush());
 const observer=new MutationObserver(()=>{observer.disconnect();decorate();observer.observe(document.querySelector('#app'),{childList:true,subtree:true});});
 observer.observe(document.querySelector('#app'),{childList:true,subtree:true});
 if(!remote.state&&!pending)save(state);else if(pending&&!blocked)timer=setTimeout(flush,500);
 return {state,save,decorate};
}
