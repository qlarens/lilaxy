import { mountLandingDemo } from './landing-demo.js?v=135-polish';
import { icon } from './icons.js';
import { translate } from './i18n.js';
import { preferredLanguage,showCookies,themes,readDevicePreferences,chooseDevicePreference,watchDevicePreferences,resolveTheme } from './preferences.js?v=135-preferences';

const copy = {
  ru: {
    skip:'Перейти к содержанию', login:'Войти', language:'Язык',
    title:'Проекты и личные планы',
    lead:'Связывайте идеи на холсте, ведите общие доски задач и планируйте неделю в календаре. Для личных планов есть отдельное пространство.',
    open:'Открыть приложение', featureTitle:'Холст, доски и календарь',
    canvasTitle:'Холст проекта', canvasText:'Связывайте заметки, списки задач и ссылки, чтобы видеть, как идеи складываются в проект.',
    boardTitle:'Совместные доски задач', boardText:'Распределяйте задачи по колонкам, задавайте сроки и приглашайте участников. Изменения видны всем в проекте.',
    calendarTitle:'Личный календарь', calendarText:'Храните встречи, планы на день и рабочие смены вместе. Нажмите на дату, чтобы открыть этот день.',
    demoTitle:'Попробуйте проект в Lilaxy', demoText:'Соберите план запуска. Добавьте бриф, задачу на проверку и дату, чтобы увидеть, как они связаны.',
    preview:'Интерактивное пространство'
  },
  uk: {
    skip:'Перейти до вмісту', login:'Увійти', language:'Мова',
    title:'Проєкти й особисті плани',
    lead:'Поєднуйте ідеї на полотні, ведіть спільні дошки завдань і плануйте тиждень у календарі. Для особистих планів є окремий простір.',
    open:'Відкрити застосунок', featureTitle:'Полотно, дошки й календар',
    canvasTitle:'Полотно проєкту', canvasText:'Поєднуйте нотатки, списки завдань і посилання, щоб бачити, як ідеї складаються в проєкт.',
    boardTitle:'Спільні дошки завдань', boardText:'Розподіляйте завдання за колонками, визначайте терміни та запрошуйте учасників. Зміни бачать усі в проєкті.',
    calendarTitle:'Особистий календар', calendarText:'Зберігайте зустрічі, плани на день і робочі зміни разом. Натисніть на дату, щоб відкрити цей день.',
    demoTitle:'Спробуйте проєкт у Lilaxy', demoText:'Складіть план запуску. Додайте бриф, завдання на перевірку й дату, щоб побачити, як вони пов’язані.',
    preview:'Інтерактивний простір'
  }
};

const labels = [...document.querySelectorAll('[data-copy]')];
copy.en = Object.fromEntries(labels.map(label => [label.dataset.copy, label.textContent]));
copy.en.language = 'Language';
const language = document.querySelector('#site-language');
const drawDemo = mountLandingDemo(document.querySelector('[data-preview-surface]'));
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
  drawDemo(lang);
  showCookies(lang);
}

draw(preferredLanguage(readDevicePreferences().lang || queryLanguage || saved));

if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const reveal = new IntersectionObserver(entries => {
    for (const {target,isIntersecting} of entries) {
      if (!isIntersecting) continue;
      target.dataset.reveal = 'visible';
      reveal.unobserve(target);
    }
  }, {threshold:0.08});
  document.querySelectorAll('.landing-intro-copy,.landing-section > h2,.landing-demo-intro,.landing-preview,.landing-features > article,.landing-footer-row').forEach(block => {
    block.dataset.reveal = 'pending';
    reveal.observe(block);
  });
}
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
