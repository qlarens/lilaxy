import { icon } from './icons.js';

const steps = ['note','check','calendar'];
const demo = {
  en: {
    board:'Launch plan', idea:'Launch the first version', map:'Project canvas',
    titles:['Draft a brief','Add a review task','Pick a launch date'],
    descriptions:['Keep the goal and scope in a note linked to the project.',
      'Turn the brief into a task for your team to review.',
      'Put the release on your calendar so you can plan around it.'],
    cards:['Launch brief','Review the draft','Launch · Fri, 20 Nov'],
    empty:['No brief yet','No review yet','No date yet'],
    progress:count=>`${count} of 3 pieces in place`
  },
  ru: {
    board:'План запуска', idea:'Выпустить первую версию', map:'Холст проекта',
    titles:['Составить бриф','Добавить задачу на проверку','Выбрать дату запуска'],
    descriptions:['Запишите цель и объём работы в заметке, связанной с проектом.',
      'Создайте задачу, чтобы команда проверила бриф.',
      'Добавьте запуск в календарь, чтобы учесть его в своих планах.'],
    cards:['Бриф запуска','Проверить черновик','Запуск · пт, 20 ноября'],
    empty:['Пока без брифа','Пока без проверки','Пока без даты'],
    progress:count=>`Готово ${count} из 3 шагов`
  },
  uk: {
    board:'План запуску', idea:'Випустити першу версію', map:'Полотно проєкту',
    titles:['Скласти бриф','Додати завдання на перевірку','Вибрати дату запуску'],
    descriptions:['Запишіть мету й обсяг роботи в нотатці, пов’язаній із проєктом.',
      'Створіть завдання, щоб команда перевірила бриф.',
      'Додайте запуск до календаря, щоб врахувати його у своїх планах.'],
    cards:['Бриф запуску','Перевірити чернетку','Запуск · пт, 20 листопада'],
    empty:['Поки без брифу','Поки без перевірки','Поки без дати'],
    progress:count=>`Готово ${count} з 3 кроків`
  }
};

export function mountLandingDemo(root){
  const added = new Set();
  return lang => {
    const copy = demo[lang];
    root.innerHTML = `<div class="launch-demo">
      <div class="launch-controls">
        <div class="launch-summary">
          <h3>${copy.board}</h3>
          <p data-launch-progress aria-live="polite"></p>
          <progress max="3" value="0" aria-label="${copy.board}"></progress>
        </div>
        ${steps.map((step,index)=>`<button type="button" class="launch-step" aria-pressed="false" aria-describedby="launch-step-${step}">
          <span class="launch-icon" aria-hidden="true">${icon(step)}</span>
          <span class="launch-step-copy"><strong>${copy.titles[index]}</strong><small id="launch-step-${step}">${copy.descriptions[index]}</small></span>
          <span class="launch-step-state" aria-hidden="true">${icon('plus')}${icon('check')}</span>
        </button>`).join('')}
      </div>
      <div class="launch-map" role="group" aria-label="${copy.map}">
        <div class="launch-root">${icon('spark')}<strong>${copy.idea}</strong></div>
        <div class="launch-nodes">
          ${steps.map((step,index)=>`<div class="launch-branch" data-added="false">
            <div class="launch-node">
              <span class="launch-icon" aria-hidden="true">${icon(step)}</span>
              <span class="launch-node-label"><span>${copy.empty[index]}</span><strong hidden>${copy.cards[index]}</strong></span>
            </div>
          </div>`).join('')}
        </div>
      </div>
    </div>`;

    const buttons = [...root.querySelectorAll('.launch-step')];
    const branches = [...root.querySelectorAll('.launch-branch')];
    const progress = root.querySelector('progress');
    const label = root.querySelector('[data-launch-progress]');
    function updateStep(index){
      const active = added.has(index);
      const branch = branches[index];
      buttons[index].setAttribute('aria-pressed',String(active));
      branch.dataset.added = String(active);
      branch.querySelector('.launch-node-label > span').hidden = active;
      branch.querySelector('.launch-node-label > strong').hidden = !active;
    }
    function updateProgress(){
      progress.value = added.size;
      label.textContent = copy.progress(added.size);
    }
    buttons.forEach((button,index)=>{
      updateStep(index);
      button.addEventListener('click',()=>{
        if(added.has(index))added.delete(index);
        else added.add(index);
        updateStep(index);
        updateProgress();
      });
    });
    updateProgress();
  };
}
