import { mountTour, tourView } from './auth-tour.js';
import { preferredLanguage, showCookies } from './preferences.js';
import './landing-kit/motion.js';
import './assets/moments/moments.js';

const copy = {
  ru: {
    skip:'Перейти к содержанию', features:'Возможности', demo:'Демо', login:'Войти', language:'Язык',
    title:'Проекты и личные планы',
    lead:'Связывайте идеи на холсте, ведите общие доски задач и планируйте неделю в календаре. Для личных планов есть отдельное пространство.',
    open:'Открыть приложение', watch:'Смотреть демо', featureTitle:'Холст, доски и календарь',
    canvasTitle:'Холст проекта', canvasText:'Связывайте заметки, списки задач и ссылки, чтобы видеть, как идеи складываются в проект.',
    boardTitle:'Совместные доски задач', boardText:'Распределяйте задачи по колонкам, задавайте сроки и приглашайте участников. Изменения видны всем в проекте.',
    calendarTitle:'Личный календарь', calendarText:'Храните встречи, планы на день и рабочие смены вместе. Нажмите на дату, чтобы открыть этот день.',
    demoTitle:'Как работает Lilaxy', demoText:'От первой заметки до выполненной задачи. Затем откройте личный календарь.',
    closeTitle:'Ваше пространство в Lilaxy', closeText:'Войдите, чтобы открыть проекты на любом устройстве. Выберите язык и пригласите коллегу в общий проект.'
  },
  uk: {
    skip:'Перейти до вмісту', features:'Можливості', demo:'Демо', login:'Увійти', language:'Мова',
    title:'Проєкти й особисті плани',
    lead:'Поєднуйте ідеї на полотні, ведіть спільні дошки завдань і плануйте тиждень у календарі. Для особистих планів є окремий простір.',
    open:'Відкрити застосунок', watch:'Дивитися демо', featureTitle:'Полотно, дошки й календар',
    canvasTitle:'Полотно проєкту', canvasText:'Поєднуйте нотатки, списки завдань і посилання, щоб бачити, як ідеї складаються в проєкт.',
    boardTitle:'Спільні дошки завдань', boardText:'Розподіляйте завдання за колонками, визначайте терміни та запрошуйте учасників. Зміни бачать усі в проєкті.',
    calendarTitle:'Особистий календар', calendarText:'Зберігайте зустрічі, плани на день і робочі зміни разом. Натисніть на дату, щоб відкрити цей день.',
    demoTitle:'Як працює Lilaxy', demoText:'Від першої нотатки до виконаного завдання. Потім відкрийте особистий календар.',
    closeTitle:'Ваш простір у Lilaxy', closeText:'Увійдіть, щоб відкривати проєкти на будь-якому пристрої. Виберіть мову й запросіть колегу до спільного проєкту.'
  }
};

const labels = [...document.querySelectorAll('[data-copy]')];
copy.en = Object.fromEntries(labels.map(label => [label.dataset.copy, label.textContent]));
copy.en.language = 'Language';
const language = document.querySelector('#site-language');
const preview = document.querySelector('#interactive-demo');
const production = ['lilaxy.com','www.lilaxy.com','app.lilaxy.com'].includes(location.hostname);
const queryLanguage = new URLSearchParams(location.search).get('lang');
let saved;
try { saved = localStorage.getItem('lilaxy.site.lang'); } catch {}

function draw(lang) {
  const strings = copy[lang];
  language.value = lang;
  language.setAttribute('aria-label', strings.language);
  document.documentElement.lang = lang;
  document.title = 'Lilaxy — ' + strings.title;
  labels.forEach(label => {
    if (!label.matches('h1') || label.textContent !== strings.title) label.textContent = strings[label.dataset.copy] ?? copy.en[label.dataset.copy];
  });
  document.querySelectorAll('[data-open]').forEach(link => {
    link.href = (production ? 'https://app.lilaxy.com/' : '/') + '?lang=' + lang;
  });
  preview.innerHTML = tourView(lang, {compact:true});
  mountTour(preview.firstElementChild, lang);
  document.querySelector('.film-chapters').setAttribute('aria-label', strings.demo);
  for (const track of document.querySelector('video').textTracks) {
    track.mode = track.language === lang && lang !== 'en' ? 'showing' : 'disabled';
  }
  showCookies(lang, document.querySelector('.nav'));
}

draw(preferredLanguage(queryLanguage || saved));
language.addEventListener('change', () => {
  try { localStorage.setItem('lilaxy.site.lang', language.value); } catch {}
  draw(language.value);
});


const film = document.querySelector('video');
document.querySelector('.film-chapters').addEventListener('click', event => {
  const button = event.target.closest('[data-seek]');
  if (!button) return;
  const seek = () => {
    film.currentTime = Number(button.dataset.seek);
    film.play().catch(() => {});
  };
  if (film.readyState) seek();
  else film.addEventListener('loadedmetadata', seek, {once:true});
});
