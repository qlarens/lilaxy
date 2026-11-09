export const languages = [['en','English'],['ru','Русский'],['uk','Українська']];

export function preferredLanguage(requested) {
  if (languages.some(([language]) => language === requested)) return requested;
  return navigator.languages.map(value => value.toLowerCase().split('-')[0])
    .find(value => languages.some(([language]) => value === language)) || 'en';
}

const cookieCopy = {
  en:['Lilaxy uses a session cookie to keep you signed in. Your cookie choice is saved on this device.','OK'],
  ru:['Lilaxy использует cookie сессии, чтобы сохранять вход. Ваш выбор сохраняется на этом устройстве.','Понятно'],
  uk:['Lilaxy використовує cookie сеансу, щоб зберігати вхід. Ваш вибір зберігається на цьому пристрої.','Зрозуміло']
};

export function showCookies(lang, container = document.body) {
  const previous = document.querySelector('#cookie-notice');
  if (previous?.lang === lang) return;
  previous?.remove();
  try { if (localStorage.getItem('lilaxy.cookies') === 'seen') return; } catch {}
  if (document.cookie.split(';').some(value => value.trim() === 'lilaxy_cookie_notice=seen')) return;
  const [message, action] = cookieCopy[lang];
  const panel = document.createElement('aside');
  panel.id = 'cookie-notice';
  panel.className = 'cookie-notice';
  panel.lang = lang;
  panel.innerHTML = `<p>${message}</p><button type="button" class="btn btn--quiet">${action}</button>`;
  panel.querySelector('button').onclick = () => {
    try { localStorage.setItem('lilaxy.cookies', 'seen'); } catch {}
    if (location.protocol === 'https:' && ['lilaxy.com','www.lilaxy.com','app.lilaxy.com'].includes(location.hostname)) {
      document.cookie = 'lilaxy_cookie_notice=seen; Domain=lilaxy.com; Path=/; Max-Age=31536000; Secure; SameSite=Lax';
    }
    panel.remove();
  };
  container.append(panel);
}
