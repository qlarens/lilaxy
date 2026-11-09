import { mountTour, tourView } from './auth-tour.js?v=135-home';
import { icon } from './icons.js';
import { translate } from './i18n.js';
import { preferredLanguage,showCookies,themes,readDevicePreferences,chooseDevicePreference,watchDevicePreferences,resolveTheme } from './preferences.js?v=135-preferences';

const copy = {
  ru: {
    skip:'Перейти к содержанию', chapters:'Главы видео', login:'Войти', language:'Язык',
    title:'Проекты и личные планы',
    lead:'Связывайте идеи на холсте, ведите общие доски задач и планируйте неделю в календаре. Для личных планов есть отдельное пространство.',
    open:'Открыть приложение', watch:'Смотреть демо', featureTitle:'Холст, доски и календарь',
    canvasTitle:'Холст проекта', canvasText:'Связывайте заметки, списки задач и ссылки, чтобы видеть, как идеи складываются в проект.',
    boardTitle:'Совместные доски задач', boardText:'Распределяйте задачи по колонкам, задавайте сроки и приглашайте участников. Изменения видны всем в проекте.',
    calendarTitle:'Личный календарь', calendarText:'Храните встречи, планы на день и рабочие смены вместе. Нажмите на дату, чтобы открыть этот день.',
    demoTitle:'Как работает Lilaxy', demoText:'От первой заметки до выполненной задачи. Затем откройте личный календарь.',
    preview:'Интерактивное пространство'
  },
  uk: {
    skip:'Перейти до вмісту', chapters:'Розділи відео', login:'Увійти', language:'Мова',
    title:'Проєкти й особисті плани',
    lead:'Поєднуйте ідеї на полотні, ведіть спільні дошки завдань і плануйте тиждень у календарі. Для особистих планів є окремий простір.',
    open:'Відкрити застосунок', watch:'Дивитися демо', featureTitle:'Полотно, дошки й календар',
    canvasTitle:'Полотно проєкту', canvasText:'Поєднуйте нотатки, списки завдань і посилання, щоб бачити, як ідеї складаються в проєкт.',
    boardTitle:'Спільні дошки завдань', boardText:'Розподіляйте завдання за колонками, визначайте терміни та запрошуйте учасників. Зміни бачать усі в проєкті.',
    calendarTitle:'Особистий календар', calendarText:'Зберігайте зустрічі, плани на день і робочі зміни разом. Натисніть на дату, щоб відкрити цей день.',
    demoTitle:'Як працює Lilaxy', demoText:'Від першої нотатки до виконаного завдання. Потім відкрийте особистий календар.',
    preview:'Інтерактивний простір'
  }
};

const labels = [...document.querySelectorAll('[data-copy]')];
copy.en = Object.fromEntries(labels.map(label => [label.dataset.copy, label.textContent]));
copy.en.language = 'Language';
copy.en.chapters = 'Demo chapters';
const language = document.querySelector('#site-language');
const preview = document.querySelector('[data-preview-surface]');
const film = document.querySelector('video');
const themeMenu = document.querySelector('.landing-theme');
const themeToggle = themeMenu.querySelector('summary');
const themeOptions = themeMenu.querySelector('.landing-theme-options');
const themeIcons = {system:'monitor',light:'sun',dark:'moon'};
let theme = readDevicePreferences().theme || 'system';
let currentLanguage;
const systemTheme = matchMedia('(prefers-color-scheme: dark)');
const themeColor = document.querySelector('meta[name=theme-color]');
function applyTheme() {
  document.documentElement.dataset.theme = resolveTheme(theme,systemTheme.matches);
  themeColor.content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
}
applyTheme();
systemTheme.addEventListener('change', applyTheme);
for (const feature of document.querySelectorAll('[data-feature-icon]')) feature.innerHTML = icon(feature.dataset.featureIcon);
const production = ['lilaxy.com','www.lilaxy.com','app.lilaxy.com'].includes(location.hostname);
const queryLanguage = new URLSearchParams(location.search).get('lang');
let saved;
try { saved = localStorage.getItem('lilaxy.site.lang'); } catch {}

function drawThemeMenu() {
  const label = translate(currentLanguage,'theme');
  themeToggle.innerHTML = icon(themeIcons[theme]);
  themeToggle.setAttribute('aria-label',label+' · '+translate(currentLanguage,theme));
  themeOptions.setAttribute('aria-label',label);
  themeOptions.innerHTML = themes.map(value =>
    `<button type="button" data-theme-choice="${value}" aria-pressed="${value===theme}">${icon(themeIcons[value])}${translate(currentLanguage,value)}</button>`).join('');
}

function draw(lang) {
  currentLanguage = lang;
  drawThemeMenu();
  const strings = copy[lang];
  language.value = lang;
  language.setAttribute('aria-label', strings.language);
  document.documentElement.lang = lang;
  document.title = 'Lilaxy — ' + strings.title;
  labels.forEach(label => { label.textContent = strings[label.dataset.copy] ?? copy.en[label.dataset.copy]; });
  document.querySelectorAll('[data-open]').forEach(link => {
    link.href = (production ? 'https://app.lilaxy.com/' : '/') + '?lang=' + lang;
  });
  preview.innerHTML = tourView(lang, {compact:true});
  mountTour(preview.firstElementChild, lang);
  document.querySelector('.film-chapters').setAttribute('aria-label', strings.chapters);
  for (const track of film.textTracks) {
    track.mode = track.language === lang && lang !== 'en' ? 'showing' : 'disabled';
  }
  showCookies(lang);
}

draw(preferredLanguage(readDevicePreferences().lang || queryLanguage || saved));
language.addEventListener('change', () => {
  chooseDevicePreference('lang',language.value);
  draw(language.value);
});
themeMenu.hidden = false;
themeMenu.addEventListener('click', event => {
  const option = event.target.closest('[data-theme-choice]');
  if (!option) return;
  theme = option.dataset.themeChoice;
  chooseDevicePreference('theme',theme);
  applyTheme();
  drawThemeMenu();
  themeMenu.open = false;
  themeToggle.focus();
});
themeMenu.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !themeMenu.open) return;
  themeMenu.open = false;
  themeToggle.focus();
});
watchDevicePreferences(() => {
  const saved = readDevicePreferences();
  if (saved.theme && saved.theme !== theme) {
    theme = saved.theme;
    applyTheme();
    drawThemeMenu();
  }
  if (saved.lang && saved.lang !== currentLanguage) draw(saved.lang);
});


let pendingSeek = null;
film.addEventListener('loadedmetadata', () => {
  if (pendingSeek !== null) film.currentTime = pendingSeek;
  pendingSeek = null;
});
document.querySelector('.film-chapters').addEventListener('click', event => {
  const button = event.target.closest('[data-seek]');
  if (!button) return;
  const seconds = Number(button.dataset.seek);
  if (film.readyState) film.currentTime = seconds;
  else pendingSeek = seconds;
  film.play().catch(() => {});
});
