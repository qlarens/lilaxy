import {esc} from './model.js';
import {icon} from './icons.js';

const copy={
  ru:{eyebrow:'Меньше хаоса. Больше своих идей.',title:'Дайте идеям<br>место для роста.',intro:'От первой мысли до готового проекта. Соберите заметки, задачи и личные планы в одном пространстве.',tabs:['Холст','Задачи','Личная жизнь'],titles:['Увидеть большую картину','От идеи — к готовому','Оставить место для себя'],descriptions:['Связывайте заметки, ссылки и задачи на свободном холсте. Всё важное о проекте — перед глазами.','Разложите работу по доскам и колонкам. Описания, сроки и To-do помогают сделать следующий шаг.','Планируйте день, события и рабочие смены рядом с проектами. У каждого плана своё место.'],try:['Нажмите на заметку, чтобы заглянуть внутрь','Отметьте задачу — прогресс изменится','Выберите день, чтобы увидеть его план'],project:'Мой следующий проект',note:'Идея для старта',noteBody:'Собрать мысли, выбрать главное и сделать первый маленький шаг.',reference:'Вдохновение',tasks:['Собрать идеи','Сделать первый шаг','Показать результат'],columns:['В планах','В работе','Готово'],progress:'Прогресс проекта',days:['Пн','Вт','Ср','Чт','Пт'],events:['Наметить планы','Время для проекта','Прогулка и новые идеи','Встреча с командой','Подвести итоги'],week:'Неделя в своём ритме',saved:'Сохраняется в вашем аккаунте',languages:'RU · UA · EN',demo:'Интерактивный пример',close:'Закрыть заметку'},
  uk:{eyebrow:'Менше хаосу. Більше власних ідей.',title:'Дайте ідеям<br>місце для зростання.',intro:'Від першої думки до готового проєкту. Зберіть нотатки, завдання й особисті плани в одному просторі.',tabs:['Полотно','Завдання','Особисте життя'],titles:['Побачити повну картину','Від ідеї — до готового','Залишити місце для себе'],descriptions:['Поєднуйте нотатки, посилання й завдання на вільному полотні. Усе важливе про проєкт — перед очима.','Розкладіть роботу за дошками й колонками. Описи, терміни й To-do допомагають зробити наступний крок.','Плануйте день, події та робочі зміни поруч із проєктами. Кожен план має своє місце.'],try:['Натисніть на нотатку, щоб зазирнути всередину','Позначте завдання — прогрес зміниться','Виберіть день, щоб побачити його план'],project:'Мій наступний проєкт',note:'Ідея для старту',noteBody:'Зібрати думки, вибрати головне й зробити перший маленький крок.',reference:'Натхнення',tasks:['Зібрати ідеї','Зробити перший крок','Показати результат'],columns:['У планах','У роботі','Готово'],progress:'Прогрес проєкту',days:['Пн','Вт','Ср','Чт','Пт'],events:['Намітити плани','Час для проєкту','Прогулянка й нові ідеї','Зустріч із командою','Підбити підсумки'],week:'Тиждень у власному ритмі',saved:'Зберігається у вашому акаунті',languages:'RU · UA · EN',demo:'Інтерактивний приклад',close:'Закрити нотатку'},
  en:{eyebrow:'Less clutter. More of your ideas.',title:'Give your ideas<br>room to grow.',intro:'From a first thought to a finished project. Bring notes, tasks and personal plans into one space.',tabs:['Canvas','Tasks','Personal life'],titles:['See the bigger picture','From an idea to done','Make room for yourself'],descriptions:['Connect notes, links and tasks on a free canvas. Keep everything that matters to your project in view.','Organize work into boards and columns. Descriptions, dates and to-do lists make the next step clear.','Plan your day, events and work shifts alongside your projects. Give every plan a place.'],try:['Click the note to take a look inside','Check a task and watch your progress change','Choose a day to see its plan'],project:'My next project',note:'A place to start',noteBody:'Collect your thoughts, choose what matters and take one small step.',reference:'Inspiration',tasks:['Collect ideas','Take the first step','Share the result'],columns:['Planned','In progress','Done'],progress:'Project progress',days:['Mon','Tue','Wed','Thu','Fri'],events:['Make a plan','Time for the project','A walk and fresh ideas','Meet the team','Reflect on the week'],week:'A week at your own pace',saved:'Saved in your account',languages:'RU · UA · EN',demo:'Interactive example',close:'Close note'}
};
const guide={
  en:{
    tabs:['Canvas','Task board','Calendar'],step:'Step',next:'Next step',restart:'Start again',
    titles:['Read the launch plan','Move a task to Done','See what is planned for a day'],
    descriptions:['Keep a project’s notes, links and tasks connected on one canvas.','Use columns to see what’s planned, in progress and finished.','Use the calendar to set aside time for project work, meetings and personal plans.'],
    try:['Select “Launch plan” on the canvas.','Check “Review the landing page” on the board.','Select any day to see the event scheduled for it.'],
    feedback:['The note opened on the same canvas. You can keep working without leaving the project.','The task moved to Done. The progress bar now shows 2 of 3 tasks complete.','The agenda shows the event for the selected day.'],
    project:'Website launch',note:'Launch plan',noteBody:'Review the landing page, prepare the release notes and schedule a review with the team.',
    tasks:['Collect requirements','Review the landing page','Publish release notes'],
    events:['Plan the release','Review the landing page','Personal appointment','Team review','Publish the update'],week:'Launch week'
  },
  ru:{
    tabs:['Холст','Доска задач','Календарь'],step:'Шаг',next:'Следующий шаг',restart:'Начать заново',
    titles:['Прочитайте план запуска','Перенесите задачу в «Готово»','Посмотрите планы на день'],
    descriptions:['Связывайте заметки, ссылки и задачи проекта на одном холсте.','По колонкам видно, что запланировано, что в работе и что уже готово.','В календаре можно выделять время на проект, встречи и личные дела.'],
    try:['Нажмите «План запуска» на холсте.','Отметьте «Проверить главную» на доске.','Выберите любой день, чтобы увидеть запланированное событие.'],
    feedback:['Заметка открылась прямо на холсте. Можно продолжать работу в том же проекте.','Задача перешла в «Готово». Теперь выполнено 2 из 3 задач.','В расписании появилось событие выбранного дня.'],
    project:'Запуск сайта',note:'План запуска',noteBody:'Проверить главную страницу, подготовить описание обновления и назначить встречу с командой.',
    tasks:['Собрать требования','Проверить главную','Опубликовать описание обновления'],
    events:['Планирование выпуска','Проверка главной','Личная встреча','Встреча с командой','Публикация обновления'],week:'Неделя запуска'
  },
  uk:{
    tabs:['Полотно','Дошка завдань','Календар'],step:'Крок',next:'Наступний крок',restart:'Почати знову',
    titles:['Прочитайте план запуску','Перенесіть завдання в «Готово»','Перегляньте плани на день'],
    descriptions:['Поєднуйте нотатки, посилання та завдання проєкту на одному полотні.','У колонках видно, що заплановано, що в роботі й що вже готово.','У календарі можна виділяти час на проєкт, зустрічі й особисті справи.'],
    try:['Натисніть «План запуску» на полотні.','Позначте «Перевірити головну» на дошці.','Виберіть будь-який день, щоб побачити заплановану подію.'],
    feedback:['Нотатка відкрилася на полотні. Можна продовжувати роботу в тому самому проєкті.','Завдання перейшло в «Готово». Тепер виконано 2 з 3 завдань.','У розкладі з’явилася подія вибраного дня.'],
    project:'Запуск сайту',note:'План запуску',noteBody:'Перевірити головну сторінку, підготувати опис оновлення та призначити зустріч із командою.',
    tasks:['Зібрати вимоги','Перевірити головну','Опублікувати опис оновлення'],
    events:['Планування випуску','Перевірка головної','Особиста зустріч','Зустріч із командою','Публікація оновлення'],week:'Тиждень запуску'
  }
};
function tourCopy(lang,guided){
  const base=copy[lang]||copy.ru;
  return guided?{...base,...(guide[lang]||guide.ru)}:base;
}
export function tourView(lang,{compact=false}={}){
  const c=tourCopy(lang,compact);
  if(compact)return `<div class="auth-tour demo-tour"><div class="tour-tabs" role="group" aria-label="${c.demo}">${c.tabs.map((name,i)=>`<button type="button" data-tour-tab="${i}" aria-pressed="${i===0}">${icon(['canvas','check','heart'][i])}${name}</button>`).join('')}</div><div class="tour-demo" data-tour-scene aria-label="${c.demo}"></div><div class="tour-guide"><div class="tour-guide-copy"><small data-tour-step></small><h3 tabindex="-1" data-tour-title></h3><p data-tour-description></p><p class="tour-guide-hint" data-tour-hint aria-live="polite"></p></div><button type="button" class="secondary-button" data-tour-next></button></div></div>`;
  return `<section class="auth-tour" aria-labelledby="tour-heading"><p class="tour-eyebrow"><i></i>${c.eyebrow}</p><h2 id="tour-heading">${c.title}</h2><p class="tour-intro">${c.intro}</p><div class="tour-tabs" role="group" aria-label="${c.demo}">${c.tabs.map((name,i)=>`<button type="button" data-tour-tab="${i}" aria-pressed="${i===0}">${icon(['canvas','check','heart'][i])}${name}</button>`).join('')}</div><div class="tour-demo" data-tour-scene aria-label="${c.demo}"></div><div class="tour-caption" aria-live="polite"><h3 data-tour-title></h3><p data-tour-description></p></div><div class="tour-meta"><span>${icon('check')}${c.saved}</span><span>${c.languages}</span></div></section>`;
}
export function mountTour(root,lang){
  const guided=root.classList.contains('demo-tour'),c=tourCopy(lang,guided),scene=root.querySelector('[data-tour-scene]');
  const title=root.querySelector('[data-tour-title]'),description=root.querySelector('[data-tour-description]');
  const step=root.querySelector('[data-tour-step]'),hint=root.querySelector('[data-tour-hint]'),next=root.querySelector('[data-tour-next]');
  let tab=0,done=false,day=1,noteOpen=false,noteSeen=false,dayChosen=false;
  function draw(motion='step'){
    root.querySelectorAll('[data-tour-tab]').forEach(button=>button.setAttribute('aria-pressed',String(Number(button.dataset.tourTab)===tab)));
    if(title){title.textContent=c.titles[tab];description.textContent=c.descriptions[tab];}
    if(guided){
      scene.dataset.tourMotion=motion;
      step.textContent=c.step+' '+(tab+1)+' / '+c.tabs.length;
      const message=[noteSeen,done,dayChosen][tab]?c.feedback[tab]:c.try[tab];
      if(hint.textContent!==message)hint.textContent=message;
      next.textContent=tab===c.tabs.length-1?c.restart:c.next;
    }
    const canvas=`<div class="tour-canvas"><svg class="tour-lines" viewBox="0 0 560 260" preserveAspectRatio="none" aria-hidden="true"><path d="M165 72 C280 72 180 155 290 155 M300 155 C420 155 360 65 460 65 M300 155 C360 155 370 225 470 225"/></svg><button type="button" class="tour-note" data-tour-note aria-expanded="${noteOpen}">${icon('note')}<strong>${c.note}</strong><span>${c.tasks[0]}…</span></button><div class="tour-project">${icon('folder')}<strong>${c.project}</strong><span>01 / 03</span></div><div class="tour-reference">${icon('link')}${c.reference}<div class="tour-swatches"><i></i><i></i><i></i></div></div><div class="tour-mini-task">${icon('check')}${c.tasks[1]}</div>${noteOpen?`<div class="tour-note-open"><button type="button" data-tour-note aria-label="${c.close}">${icon('close')}</button><strong>${c.note}</strong><p>${c.noteBody}</p></div>`:''}</div>`;
    const board=`<div class="tour-board"><div class="tour-board-columns">${c.columns.map((name,i)=>`<div><span class="tour-column-label"><i></i>${name}</span>${i===0?`<div class="tour-task-static">${c.tasks[2]}</div>`:i===1&&!done?`<label class="tour-task-check"><input type="checkbox" data-tour-complete>${c.tasks[1]}</label>`:i===2?`<div class="tour-task-static is-done">${icon('check')}${c.tasks[0]}</div>${done?`<label class="tour-task-check is-done"><input type="checkbox" data-tour-complete checked>${c.tasks[1]}</label>`:''}`:''}</div>`).join('')}</div><div class="tour-progress"><span>${c.progress}</span><strong aria-live="polite">${done?'2':'1'} / 3</strong><div><i style="width:${done?'67':'33'}%;--tour-progress-from:${done?'33':'67'}%"></i></div></div></div>`;
    const calendar=`<div class="tour-calendar"><strong>${c.week}</strong><div class="tour-days">${c.days.map((name,i)=>`<button type="button" data-tour-day="${i}" aria-pressed="${day===i}"><span>${name}</span><b>${9+i}</b><i></i></button>`).join('')}</div><div class="tour-event" aria-live="polite"><span>10:00</span><div><strong>${c.events[day]}</strong><small>${c.tabs[day===2?2:0]}</small></div>${icon(day===2?'heart':'calendar')}</div><div class="tour-calendar-line"></div></div>`;
    scene.innerHTML=`<div class="tour-window-bar"><span><i></i><i></i><i></i></span><small>Lilaxy / ${esc(c.tabs[tab])}</small><span class="tour-demo-tag">${c.demo}</span></div><div class="tour-scene-enter">${[canvas,board,calendar][tab]}</div>${guided?'':`<p class="tour-try">${icon('spark')}${c.try[tab]}</p>`}`;
  }
  root.addEventListener('click',event=>{
    const button=event.target.closest('[data-tour-tab],[data-tour-day],[data-tour-note],[data-tour-next]');
    if(!button)return;
    let motion='step',focus;
    if(button.hasAttribute('data-tour-tab'))tab=Number(button.dataset.tourTab);
    if(button.hasAttribute('data-tour-next')){
      tab=(tab+1)%c.tabs.length;
      if(!tab){done=false;day=1;noteOpen=false;noteSeen=false;dayChosen=false;}
      focus=title;
    }
    if(button.hasAttribute('data-tour-day')){
      day=Number(button.dataset.tourDay);dayChosen=true;motion='calendar';
    }
    if(button.hasAttribute('data-tour-note')){
      noteOpen=!noteOpen;noteSeen=true;motion='note';
    }
    draw(motion);
    if(motion==='calendar')focus=root.querySelector(`[data-tour-day="${day}"]`);
    if(motion==='note')focus=root.querySelector(noteOpen?'.tour-note-open [data-tour-note]':'.tour-note');
    focus?.focus({preventScroll:true});
  });
  root.addEventListener('change',event=>{
    if(!event.target.matches('[data-tour-complete]'))return;
    done=event.target.checked;
    draw('task');
    root.querySelector('[data-tour-complete]')?.focus({preventScroll:true});
  });
  draw();
}
