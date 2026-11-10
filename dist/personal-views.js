import { icon } from './icons.js';
import { esc } from './model.js';
import { formatTime } from './time-field.js';
import { asDate, today, shiftDate, weekStart, calendarEvents, dayEvents } from './personal-model.js';
import { calendarTimeGrid } from './calendar-grid.js';
import { renderColoredText, renderNotePreview } from './text-colors.js';

export const personalNav = [
  ['personalToday', 'home'], ['personalPlans', 'check'], ['personalNotes', 'note'],
  ['personalCalendar', 'calendar'], ['personalWork', 'clock']
];

export const formatDate = (date, lang, options = { dateStyle: 'long' }) =>
  new Intl.DateTimeFormat(lang, { timeZone: 'UTC', ...options }).format(asDate(date));
export const dateLabel = (date, lang) => formatDate(date, lang, { weekday: 'long', day: 'numeric', month: 'long' });
export const dateField = (name, date, extra = '', { required = true } = {}) =>
  `<input type="date" name="${name}" value="${esc(date)}" min="0001-01-01" max="9999-12-31" ${required ? 'required' : ''} ${extra}>`;

export const lifeButton = (action, symbol, label, extra = '', style = 'secondary-button') =>
  `<button type="button" class="${style}" data-life="${action}" ${extra}>${icon(symbol)}<span>${esc(label)}</span></button>`;
export const lifeIcon = (action, symbol, label, extra = '') =>
  `<button type="button" class="icon-button life-icon-button" data-life="${action}" title="${esc(label)}" aria-label="${esc(label)}" ${extra}>${icon(symbol)}</button>`;
export const emptyLine = (symbol, label) => `<div class="life-empty">${icon(symbol)}<p>${esc(label)}</p></div>`;

export function periodNav(prefix, t) {
  return `<div class="life-period-arrows">${lifeIcon(prefix + '-prev', 'chevron', t('prevPeriod'), 'data-direction="prev"')}${lifeIcon(prefix + '-next', 'chevron', t('nextPeriod'))}</div>`;
}

export function personalShell(ui, t, button) {
  return `<main class="main life-main"><header class="topbar">${button('sidebar', 'panel', t('sidebar'))}
    <div class="breadcrumb"><span class="breadcrumb-dot"></span><span>${t('personalLife')}</span>${icon('chevron')}<span>${t(ui.view)}</span></div>
    <div class="topbar-right"><span class="save-state ${ui.storageError ? 'error' : ''}" title="${t(ui.storageError ? 'storageError' : 'localOnly')}"><i></i>${t(ui.storageError ? 'storageError' : 'local')}</span>${button('notifications', 'bell', t('notifications'))}${button('settings', 'more', t('settings'))}</div>
    </header><div id="view" class="life-scroll ${ui.view === 'personalCalendar' ? 'life-calendar-scroll' : ''}"></div><div id="popover"></div></main>`;
}

function panel(symbol, title, tools, body) {
  return `<section class="life-panel"><header class="life-panel-head"><span class="life-section-icon">${icon(symbol)}</span><h2>${title}</h2>${tools}</header><div class="life-panel-body">${body}</div></section>`;
}

const itemRef = item => `data-id="${esc(item.id)}"`;
function tasksPanel(tasks, date, t) {
  const list = tasks.length ? `<ul class="life-list">${tasks.map(item => `<li class="life-list-row life-task-row">
    <input type="checkbox" data-life-check="task" ${itemRef(item)} ${item.done ? 'checked' : ''} aria-label="${esc(item.title)}">
    <button type="button" data-life="task" ${itemRef(item)}>${esc(item.title)}</button></li>`).join('')}</ul>` : emptyLine('check', t('noDayTasks'));
  return panel('check', t('dayTasks'), lifeIcon('task', 'plus', t('newPersonalTask'), `data-date="${date}"`), list);
}

function noteList(notes, lang) {
  return `<ul class="life-note-list">${notes.map(item => {
    const date = lang && item.date ? `<time datetime="${esc(item.date)}">${esc(formatDate(item.date, lang))}</time>` : '';
    return `<li><button type="button" class="life-note" data-life="note" ${itemRef(item)}>
      <span class="life-note-heading"><strong>${esc(item.title)}</strong>${date}</span>
      <span class="life-note-body">${renderNotePreview(item.body)}</span></button></li>`;
  }).join('')}</ul>`;
}

function notesPanel(notes, date, t) {
  const list = notes.length ? noteList(notes) : emptyLine('note', t('noDayNotes'));
  return panel('note', t('dayNotes'), lifeIcon('note', 'plus', t('newPersonalNote'), `data-date="${date}"`), list);
}

export function personalNotesView(notes, lang, t) {
  return `<div class="life-page life-notes-page">
    <header class="life-page-head"><div><h1 tabindex="-1">${t('personalNotes')}</h1><p>${t('personalNotesIntro')}</p></div>
      ${lifeButton('note', 'plus', t('newPersonalNote'), '', 'primary-button')}</header>
    ${notes.length ? noteList([...notes].reverse(), lang) : emptyLine('note', t('noPersonalNotes'))}</div>`;
}

function eventTime(event, date, t, lang) {
  const start=formatTime(event.start,lang),end=formatTime(event.end,lang);
  if (event.jobId) return `${start} – ${end}${event.end < event.start ? ' (+1)' : ''}`;
  if (event.allDay || (date > event.date && date < event.endDate)) return t('allDay');
  if (event.date === event.endDate) return `${start} – ${end}`;
  return date === event.date ? `${start} →` : `→ ${end}`;
}

function agenda(events, date, t, lang) {
  if (!events.length) return emptyLine('calendar', t('noDayEvents'));
  return `<ul class="life-list">${events.map(event => `<li><button type="button" class="life-event" data-life="${event.jobId ? 'shift' : 'event'}"
    ${event.jobId ? `data-job="${esc(event.jobId)}"` : ''} ${itemRef(event)} style="--event-color:${event.color}">
    <span class="life-event-time">${eventTime(event, date, t, lang)}</span><strong>${esc(event.title)}</strong>
    ${event.jobId ? `<small>${t('calendarShift')}</small>` : event.body ? `<small>${renderColoredText(event.body)}</small>` : ''}</button></li>`).join('')}</ul>`;
}

export function dayView(data, date, lang, t, dashboard) {
  const tasks = data.tasks.filter(item => item.date === date);
  const notes = data.notes.filter(item => item.date === date);
  const done = tasks.filter(item => item.done).length;
  const heading = dashboard ? 'personalToday' : 'personalPlans';
  const dateControls = `<div class="life-toolbar">${periodNav('plans', t)}
    ${dateField('plans-date', date, `data-life-value="plans-date" aria-label="${t('date')}"`)}
    ${lifeButton('plans-today', 'home', t('personalToday'))}</div>`;
  const summary = `<div class="life-day-summary"><span class="life-date-label">${esc(dateLabel(date, lang))}</span>
    <h1 tabindex="-1">${t(heading)}</h1><p>${t(dashboard ? 'dayIntro' : 'plansIntro')}</p></div>
    <div class="life-progress"><span>${t('dayCompleted')} <strong>${done} / ${tasks.length}</strong></span>
    <progress aria-label="${t('dayCompleted')}" value="${done}" max="${tasks.length || 1}"></progress>
    <small>${t('pending')} · ${tasks.length - done}</small></div>`;
  return `<div class="life-page">
    <header class="life-day-banner" ${dashboard ? `data-dashboard-date="${date}"` : ''}>${summary}</header>
    ${dashboard ? '' : dateControls}
    <div class="life-dashboard">
      ${tasksPanel(tasks, date, t)}
      ${dashboard ? panel('calendar', t('dayAgenda'), lifeIcon('event', 'plus', t('newEvent'), `data-date="${date}"`), agenda(dayEvents(calendarEvents(data), date), date, t, lang)) : ''}
      ${notesPanel(notes, date, t)}
      ${dashboard ? panel('weatherCloud', t('weather'), lifeIcon('city', 'pin', t(data.city ? 'changeCity' : 'chooseCity')), '<div data-weather aria-live="polite"></div>') : ''}
    </div></div>`;
}

export function calendarView(events, date, mode, lang, t) {
  const current = today();
  const start = weekStart(mode === 'month' ? date.slice(0, 7) + '-01' : date);
  const periodTitle = mode === 'month' ? formatDate(date, lang, { month: 'long', year: 'numeric' }) :
    mode === 'day' ? dateLabel(date, lang) :
      `${formatDate(start, lang, { day: 'numeric', month: 'short' })} – ${formatDate(shiftDate(start, 6) || '9999-12-31', lang, { day: 'numeric', month: 'short', year: 'numeric' })}`;
  const dayCell = cell => {
    if (!cell) return '<span class="life-day-cell out-of-month" aria-hidden="true"></span>';
    const entries = dayEvents(events, cell);
    const limit = 2;
    return `<button type="button" class="life-day-cell ${cell.slice(0, 7) !== date.slice(0, 7) ? 'out-of-month' : ''}"
      data-life="calendar-select" data-date="${cell}" aria-pressed="${cell === date}" ${cell === current ? 'aria-current="date"' : ''}
      aria-label="${esc(formatDate(cell, lang, { dateStyle: 'full' }))}, ${t('dayAgenda')} · ${entries.length}">
      <span class="life-day-number">${Number(cell.slice(-2))}</span>
      <span class="life-cell-events" aria-hidden="true">${entries.slice(0, limit).map(event => `<span style="--event-color:${event.color}">${esc(event.title)}</span>`).join('')}
      ${entries.length > limit ? `<small>+${entries.length - limit}</small>` : ''}</span></button>`;
  };
  const calendarGrid = mode === 'month' ? `<div class="life-calendar-grid">
    ${Array.from({ length: 7 }, (_, i) => `<span class="life-weekday">${esc(formatDate(shiftDate('2024-01-01', i), lang, { weekday: 'short' }))}</span>`).join('')}
    ${Array.from({ length: 42 }, (_, i) => dayCell(shiftDate(start, i))).join('')}</div>` :
    calendarTimeGrid(events, mode === 'day' ? [date] : Array.from({ length: 7 }, (_, i) => shiftDate(start, i)), current, date,
      (cell, options) => formatDate(cell, lang, options), t, lang);
  return `<div class="life-page life-calendar-page ${mode === 'month' ? 'is-month' : ''}">
    <header class="life-page-head"><h1 tabindex="-1">${t('personalCalendar')}</h1>${lifeButton('event', 'plus', t('newEvent'), `data-date="${date}"`, 'primary-button')}</header>
    <section class="life-panel life-calendar">
      <div class="life-calendar-toolbar">
        <div class="life-toolbar">${periodNav('calendar', t)}${lifeButton('calendar-today', 'home', t('personalToday'))}</div>
        <label class="life-calendar-view"><span class="life-sr">${t('calendarView')}</span><select data-life-value="calendar-mode">
        ${['month', 'week', 'day'].map(value => `<option value="${value}" ${mode === value ? 'selected' : ''}>${t(value)}</option>`).join('')}
        </select></label>
      </div>
      <div class="life-calendar-heading"><h2>${esc(periodTitle)}</h2>
        ${dateField('calendar-date', date, `data-life-value="calendar-date" aria-label="${t('date')}"`)}</div>
      ${calendarGrid}</section>
    ${mode === 'month' ? panel('calendar', esc(dateLabel(date, lang)), lifeIcon('event', 'plus', t('newEvent'), `data-date="${date}"`), agenda(dayEvents(events, date), date, t, lang)) : ''}
    </div>`;
}
