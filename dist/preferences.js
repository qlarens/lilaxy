export const languages = [['en','English'],['ru','Русский'],['uk','Українська']];
export const themes = ['system','light','dark'];

const preferenceValues = {lang:languages.map(([language]) => language),theme:themes};
const preferenceNames = Object.keys(preferenceValues);
const lilaxyHosts = ['lilaxy.com','www.lilaxy.com','app.lilaxy.com'];
const sharedHost = () => location.protocol === 'https:' && lilaxyHosts.includes(location.hostname);
const cookieName = name => 'lilaxy_' + name;

export function readDevicePreferences(pendingOnly = false) {
  const cookies = Object.fromEntries(document.cookie.split(';').map(cookie => cookie.trim().split('=')));
  return Object.fromEntries(preferenceNames.flatMap(name => {
    const raw = cookies[cookieName(name)] || '';
    const pending = raw.startsWith('!');
    const value = pending ? raw.slice(1) : raw;
    return (!pendingOnly || pending) && preferenceValues[name].includes(value) ? [[name,value]] : [];
  }));
}

function writeDevicePreference(name, value, pending) {
  if (!Object.hasOwn(preferenceValues,name) || !preferenceValues[name].includes(value)) return;
  const pair = cookieName(name) + '=' + (pending ? '!' : '') + value;
  if (document.cookie.split(';').some(cookie => cookie.trim() === pair)) return;
  const domain = sharedHost() ? '; Domain=lilaxy.com' : '';
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = pair + '; Path=/; Max-Age=31536000; SameSite=Lax' + domain + secure;
}

export function chooseDevicePreference(name, value) {
  writeDevicePreference(name, value, true);
}

export function publishAccountPreferences(state, applied = []) {
  const pending = readDevicePreferences(true);
  for (const name of preferenceNames) {
    if (!Object.hasOwn(pending,name) || applied.includes(name)) writeDevicePreference(name,state[name],false);
  }
}

export function watchDevicePreferences(refresh) {
  const visible = () => { if (!document.hidden) refresh(); };
  addEventListener('focus',visible);
  addEventListener('pageshow',visible);
  document.addEventListener('visibilitychange',visible);
  setInterval(visible,1500);
}

export function resolveTheme(theme, dark) {
  if (theme === 'light' || theme === 'dark') return theme;
  return dark ? 'dark' : 'light';
}

export function preferredLanguage(requested) {
  if (languages.some(([language]) => language === requested)) return requested;
  return navigator.languages.map(value => value.toLowerCase().split('-')[0])
    .find(value => languages.some(([language]) => value === language)) || 'en';
}

const cookieCopy = {
  en:['Cookies','Lilaxy uses cookies to keep you signed in and remember your language and theme.','Accept cookies','Later'],
  ru:['Файлы cookie','Lilaxy использует файлы cookie, чтобы сохранять вход, язык и тему.','Принять cookie','Позже'],
  uk:['Файли cookie','Lilaxy використовує файли cookie, щоб зберігати вхід, мову й тему.','Прийняти cookie','Пізніше']
};
let cookieNoticeDismissed = false;

export function showCookies(lang, container = document.body) {
  if (cookieNoticeDismissed) return;
  try { if (localStorage.getItem('lilaxy.cookies') === 'seen') return; } catch {}
  if (document.cookie.split(';').some(value => value.trim() === 'lilaxy_cookie_notice=seen')) return;

  const [title,message,accept,later] = cookieCopy[lang] || cookieCopy.en;
  let panel = document.querySelector('#cookie-notice');
  if (panel?.lang === lang) return;
  if (!panel) {
    panel = document.createElement('dialog');
    panel.id = 'cookie-notice';
    panel.className = 'cookie-notice';
    panel.setAttribute('aria-labelledby','cookie-title');
    panel.setAttribute('aria-describedby','cookie-message');
    panel.innerHTML = `<h2 id="cookie-title"></h2><p id="cookie-message"></p>
      <div class="cookie-actions"><button type="button" class="secondary-button" data-cookie-later></button>
      <button type="button" class="primary-button" data-cookie-accept autofocus></button></div>`;
    panel.querySelector('[data-cookie-accept]').onclick = () => {
      try { localStorage.setItem('lilaxy.cookies', 'seen'); } catch {}
      const domain = sharedHost() ? '; Domain=lilaxy.com' : '';
      const secure = location.protocol === 'https:' ? '; Secure' : '';
      document.cookie = 'lilaxy_cookie_notice=seen; Path=/; Max-Age=31536000; SameSite=Lax' + domain + secure;
      panel.close();
    };
    panel.querySelector('[data-cookie-later]').onclick = () => panel.close();
    panel.addEventListener('close', () => {
      cookieNoticeDismissed = true;
      panel.remove();
    }, {once:true});
    container.append(panel);
  }
  panel.lang = lang;
  panel.querySelector('#cookie-title').textContent = title;
  panel.querySelector('#cookie-message').textContent = message;
  panel.querySelector('[data-cookie-accept]').textContent = accept;
  panel.querySelector('[data-cookie-later]').textContent = later;
  if (!panel.open) panel.showModal();
}
