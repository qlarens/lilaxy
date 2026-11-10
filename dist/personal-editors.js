import { timeField } from './time-field.js';
import { esc } from './model.js';
import { icon } from './icons.js';
import { openDialog } from './dialogs.js';
import { eventColors, validEvent } from './personal-model.js';
import { dateField, lifeIcon } from './personal-views.js';
import { searchCities } from './personal-weather.js';
import { markdownField } from './markdown-field.js';

export function editEntry(kind, item, date, t, editor) {
  const note = kind === 'note';
  const dateInput = dateField('date', item?.date ?? date ?? '', '', { required: !note });
  const body = `<label>${t('title')}<input name="title" value="${esc(item?.title)}" maxlength="200" required autofocus></label>
    <label>${t(note ? 'noteDate' : 'date')}
      <span class="life-date-time-control${note ? ' life-note-date-field' : ''}">${dateInput}${note ? icon('calendar') : ''}</span></label>
    ${note ? markdownField(item?.body, t, { name: 'body', label: 'content', hint: 'content', required: true }) : ''}`;
  editor(item ? 'edit' : note ? 'newPersonalNote' : 'newPersonalTask', body, (data, form) => {
    const entry = { title: data.get('title').trim(), date: data.get('date') };
    if (note) entry.body = data.get('body').trim();
    const blank = !entry.title ? 'title' : note && !entry.body ? 'body' : '';
    if (!blank) return entry;
    form.elements[blank].setCustomValidity(t('requiredText'));
    form.elements[blank].reportValidity();
  }, item ? 'delete' : '');
}

export function editEvent(event, date, t, editor, range = {}, lang) {
  const colors = ['Purple', 'Blue', 'Green', 'Yellow', 'Orange', 'Red', 'Pink', 'Gray'];
  const field = (label, input) => `<label>${t(label)}<span class="life-date-time-control">${input}</span></label>`;
  const body = `<label>${t('title')}<input name="title" value="${esc(event?.title)}" maxlength="200" required autofocus></label>
    <label class="life-check-label"><input type="checkbox" name="allDay" ${event?.allDay ? 'checked' : ''}>${t('allDay')}</label>
    <div class="life-field-pair life-event-fields">
    ${field('startDate', dateField('date', event?.date ?? date))}
    ${field('endDate', dateField('endDate', event?.endDate ?? range.endDate ?? date))}</div>
    <div class="life-field-pair life-event-fields" data-event-times>
    ${field('start', timeField('start',event?.start || range.start || '09:00',t,lang))}
    ${field('end', timeField('end',event?.end || range.end || '10:00',t,lang))}</div>
    <fieldset class="board-picker"><legend>${t('eventColor')}</legend><div class="board-color-choices">
    ${eventColors.map((color, i) => `<label class="board-choice-label" title="${t('boardColor' + colors[i])}">
      <input type="radio" name="color" value="${color}" ${color === (event?.color ?? eventColors[0]) ? 'checked' : ''} aria-label="${t('boardColor' + colors[i])}">
      <span class="board-color-choice" style="--swatch:${color}"></span></label>`).join('')}</div></fieldset>
    ${markdownField(event?.body, t, { name: 'body', label: 'description', hint: 'description', limit: 4000, plain: true })}`;
  const form = editor(event ? 'editEvent' : 'newEvent', body, (data, form) => {
    const allDay = data.has('allDay');
    const entry = { title: data.get('title').trim(), body: data.get('body').trim(), date: data.get('date'),
      endDate: data.get('endDate'), start: data.get('start') ?? '', end: data.get('end') ?? '', allDay, color: data.get('color') };
    if (validEvent(entry)) return entry;
    const field = !entry.title ? 'title' : entry.endDate < entry.date || allDay ? 'endDate' : 'end';
    const input=form.elements[field];
    const control=input.closest('[data-time-field]')?.querySelector('[data-time-hour]')||input;
    control.setCustomValidity(t(field === 'title' ? 'requiredText' : 'badEventTime'));
    control.reportValidity();
  }, event ? 'delete' : '');
  const { date: start, endDate: end, allDay } = form.elements;
  const timeFields = form.querySelector('[data-event-times]');
  const endHour=form.elements.end.closest('[data-time-field]').querySelector('[data-time-hour]');
  const clearTimeError=()=>endHour.setCustomValidity('');
  const update = () => {
    timeFields.hidden = allDay.checked;
    timeFields.querySelectorAll('input,select').forEach(input => { input.disabled = allDay.checked; });
    end.min = start.value || '0001-01-01';
    if (end.value < start.value) end.value = start.value;
    clearTimeError();
    end.setCustomValidity('');
  };
  start.addEventListener('input', update);
  allDay.addEventListener('change', update);
  timeFields.addEventListener('input',clearTimeError);
  end.addEventListener('input',clearTimeError);
  update();
}

export function chooseCity(city, lang, t, onSelect) {
  let request, results = [];
  openDialog({
    title: t(city ? 'changeCity' : 'chooseCity'),
    body: `<label>${t('cityPlaceholder')}<input name="city" type="search" maxlength="120" minlength="2" autofocus required value="${esc(city?.name)}"></label>
      <div class="life-city-results" data-city-results aria-live="polite"></div>`,
    footer: `<button type="button" class="secondary-button" data-action="close-dialog">${t('cancel')}</button>
      <button type="submit" class="primary-button">${t('findCity')}</button>`,
    t,
    onSubmit: async (data, dialog) => {
      const form = dialog.querySelector('form');
      const output = form.querySelector('[data-city-results]');
      const name = data.get('city').trim();
      if (name.length < 2) {
        form.elements.city.setCustomValidity(t('cityPlaceholder'));
        form.elements.city.reportValidity();
        return;
      }
      request?.abort();
      const controller = new AbortController();
      request = controller;
      output.textContent = t('searchingCity');
      try {
        const cities = await searchCities(name, lang, controller.signal);
        if (controller.signal.aborted || !form.isConnected || !dialog.open) return;
        results = cities;
        output.innerHTML = cities.length ? cities.map((entry, index) =>
          `<button type="button" data-city-index="${index}"><strong>${esc(entry.name)}</strong><small>${esc(entry.region)}</small></button>`).join('') : esc(t('cityEmpty'));
      } catch {
        if (!controller.signal.aborted && form.isConnected && dialog.open) output.textContent = t('cityError');
      }
    }
  });
  const dialog = document.querySelector('#editor');
  const form = dialog.querySelector('form');
  dialog.addEventListener('close', () => request?.abort(), { once: true });
  form.addEventListener('click', event => {
    const result = event.target.closest('[data-city-index]');
    if (!result) return;
    const selection = results[Number(result.dataset.cityIndex)];
    dialog.close();
    onSelect(selection);
  });
}

export const deleteLifeButton = (key, t) => lifeIcon('remove', 'trash', t(key));
