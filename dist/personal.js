import { uid, esc } from './model.js';
import { openDialog } from './dialogs.js';
import { emptyPersonal, today, shiftDate, shiftMonth, validDate, validEvent, validShift, calendarEvents } from './personal-model.js';
import { dayView, calendarView, personalNotesView } from './personal-views.js';
import { workView, editJob, editShift } from './personal-work.js';
import { editEntry, editEvent, chooseCity, deleteLifeButton } from './personal-editors.js';
import { mountWeather } from './personal-weather.js';
import { mountCalendarClock, mountCalendarGrid } from './calendar-grid.js';

export function personalWorkspace({ state, t, mutate, confirm, redraw, notify }) {
  const initialDate = today();
  const compactCalendar = () => globalThis.matchMedia?.('(max-width:760px)').matches;
  const ui = { plansDate: initialDate, calendarDate: initialDate, calendarMode: 'week', month: initialDate.slice(0, 7), jobId: '' };
  const data = () => state().personal ?? emptyPersonal();
  const activeJob = () => data().jobs.find(job => job.id === ui.jobId) ?? data().jobs[0];
  const weather = mountWeather(t,()=>state().lang);
  let stopCalendarClock, stopCalendarGrid, previousView;

  function render(container, view) {
    if (view === 'personalCalendar' && view !== previousView && compactCalendar()) ui.calendarMode = 'month';
    previousView = view;
    stopCalendarClock?.();
    stopCalendarGrid?.();
    stopCalendarGrid = undefined;
    stopCalendarClock = undefined;
    const personal = data();
    const lang = state().lang;
    if (view === 'personalNotes') {
      container.innerHTML = personalNotesView(personal.notes, lang, t);
    } else if (view === 'personalWork') {
      container.innerHTML = workView(personal.jobs, activeJob(), ui.month, lang, t);
    } else if (view === 'personalCalendar') {
      const old = container.querySelector('[data-calendar-scroll]');
      const position = old && { top: old.scrollTop, left: ui.calendarMode === 'week' ? old.scrollLeft : 0 };
      container.innerHTML = calendarView(calendarEvents(personal), ui.calendarDate, ui.calendarMode, lang, t);
      const grid = container.querySelector('[data-calendar-scroll]');
      if (grid) {
        stopCalendarGrid = mountCalendarGrid(grid, (slot, range) => {
          editEvent(null, range.date, t, entryEditor(slot, 'events'), range, lang);
        }, position, resizeCalendarEvent, moveCalendarEvent);
        stopCalendarClock = mountCalendarClock(grid);
      }
    } else {
      const dashboard = view === 'personalToday';
      container.innerHTML = dayView(personal, dashboard ? today() : ui.plansDate, lang, t, dashboard);
      if (dashboard) weather(container.querySelector('[data-weather]'), personal.city);
    }
  }

  function moveCalendarEvent(chip, timing) {
    if (chip.dataset.job) {
      const job = data().jobs.find(item => item.id === chip.dataset.job);
      const shift = job?.shifts.find(item => item.id === chip.dataset.id);
      const fields = { date: timing.date, start: timing.start, end: timing.end };
      if (!shift || !validShift({ ...shift, ...fields }) || Object.keys(fields).every(key => shift[key] === fields[key])) return;
      mutate(() => Object.assign(shift, fields));
    } else {
      const event = data().events.find(item => item.id === chip.dataset.id);
      if (!event || !validEvent({ ...event, ...timing }) || Object.keys(timing).every(key => event[key] === timing[key])) return;
      mutate(() => Object.assign(event, timing));
    }
    redrawAt(chip);
  }

  function resizeCalendarEvent(chip, timing) {
    const event = data().events.find(item => item.id === chip.dataset.id);
    if (!event || event.allDay || !validEvent({ ...event, ...timing })) return;
    if (event.end === timing.end && event.endDate === timing.endDate) return;
    mutate(() => Object.assign(event, timing));
    redrawAt(chip);
  }

  function redrawAt(target) {
    const { life, lifeCheck, lifeValue, id, date, job } = target.dataset;
    const slot = target.matches('[data-time-minute]') &&
      `[data-time-date="${target.parentElement.dataset.timeDate}"] [data-time-minute="${target.dataset.timeMinute}"]`;
    redraw();
    const next = slot ? document.querySelector(slot) : [...document.querySelectorAll('#view [data-life], #view [data-life-check], #view [data-life-value]')]
      .find(el => life === el.dataset.life && lifeCheck === el.dataset.lifeCheck && lifeValue === el.dataset.lifeValue &&
        id === el.dataset.id && job === el.dataset.job && (life !== 'calendar-select' || date === el.dataset.date));
    (next?.closest('[data-time-field]')?.querySelector('select') ?? next ?? document.querySelector('#view h1'))?.focus({ preventScroll: true });
  }

  function editor(save, remove) {
    return (title, body, read, deleteLabel) => {
      openDialog({
        title: t(title), body, t,
        footer: deleteLabel ? `<span class="life-dialog-delete">${deleteLifeButton(deleteLabel, t)}</span>
          <button type="button" class="secondary-button" data-action="close-dialog">${t('cancel')}</button>
          <button type="submit" class="primary-button">${t('save')}</button>` : '',
        onSubmit: (fields, dialog) => {
          const entry = read(fields, dialog.querySelector('form'));
          if (!entry) return;
          dialog.close();
          save(entry);
        }
      });
      const form = document.querySelector('#editor form');
      form.querySelector('[data-life="remove"]')?.addEventListener('click', () => {
        confirm(t(deleteLabel), t(deleteLabel === 'deleteJob' ? 'deleteJobHint' : 'deletePersonalItem'), remove);
      });
      return form;
    };
  }

  function entryEditor(target, collection, item, defaults = {}) {
    return editor(
      fields => {
        mutate(personal => {
          if (item) Object.assign(item, fields);
          else personal[collection].push({ id: uid(), ...defaults, ...fields });
        });
        redrawAt(target);
      },
      () => {
        mutate(personal => { personal[collection] = personal[collection].filter(entry => entry.id !== item.id); }, true);
        redrawAt(target);
      }
    );
  }

  function openJob(target, job) {
    editJob(job, t, editor(fields => {
      mutate(personal => {
        if (job) Object.assign(job, fields);
        else {
          ui.jobId = uid();
          personal.jobs.push({ id: ui.jobId, ...fields, shifts: [] });
        }
      });
      redrawAt(target);
    }, () => {
      mutate(personal => { personal.jobs = personal.jobs.filter(entry => entry.id !== job.id); }, true);
      redrawAt(target);
    }));
  }

  function openShift(target, id) {
    const job = target.dataset.job ? data().jobs.find(entry => entry.id === target.dataset.job) : activeJob();
    if (!job) return;
    const shift = job.shifts.find(entry => entry.id === id);
    if (id && !shift) return;
    const date = today().startsWith(ui.month) ? today() : ui.month + '-01';
    editShift(shift, date, t, editor(fields => {
      mutate(() => {
        if (shift) Object.assign(shift, fields);
        else job.shifts.push({ id: uid(), ...fields });
        if (!target.dataset.job) ui.month = fields.date.slice(0, 7);
      });
      redrawAt(target);
    }, () => {
      mutate(() => { job.shifts = job.shifts.filter(entry => entry.id !== shift.id); }, true);
      redrawAt(target);
    }), state().lang);
  }

  function click(target) {
    const { life: action, id, date } = target.dataset;
    const personal = data();
    const direction = action.endsWith('-prev') ? -1 : 1;
    switch (action) {
      case 'task':
      case 'note': {
        const collection = action === 'task' ? 'tasks' : 'notes';
        const item = personal[collection].find(entry => entry.id === id);
        if (id && !item) return;
        editEntry(action, item, date, t, entryEditor(target, collection, item, action === 'task' ? { done: false } : {}));
        return;
      }
      case 'event': {
        const item = personal.events.find(event => event.id === id);
        editEvent(item, date, t, entryEditor(target, 'events', item), {}, state().lang);
        return;
      }
      case 'city':
        chooseCity(personal.city, state().lang, t, city => {
          mutate(current => { current.city = city; });
          redrawAt(target);
        });
        return;
      case 'weather-retry':
        weather(document.querySelector('[data-weather]'), personal.city, true);
        document.querySelector('.life-panel-head [data-life="city"]')?.focus();
        return;
      case 'job': openJob(target, personal.jobs.find(job => job.id === id)); return;
      case 'shift': openShift(target, id); return;
      case 'plans-today': ui.plansDate = today(); break;
      case 'plans-prev':
      case 'plans-next': {
        const next = shiftDate(ui.plansDate, direction);
        if (validDate(next)) ui.plansDate = next;
        break;
      }
      case 'calendar-select':
        ui.calendarDate = date;
        if (compactCalendar()) ui.calendarMode = 'day';
        break;
      case 'calendar-day':
        if (ui.calendarMode === 'day') return;
        ui.calendarDate = date;
        ui.calendarMode = 'day';
        break;
      case 'calendar-today': ui.calendarDate = today(); break;
      case 'calendar-prev':
      case 'calendar-next': {
        const next = ui.calendarMode === 'month' ? shiftMonth(ui.calendarDate, direction) :
          shiftDate(ui.calendarDate, direction * (ui.calendarMode === 'week' ? 7 : 1));
        if (validDate(next)) ui.calendarDate = next;
        break;
      }
      case 'work-prev':
      case 'work-next': {
        const next = shiftMonth(ui.month + '-01', direction);
        if (validDate(next)) ui.month = next.slice(0, 7);
        break;
      }
      default: return;
    }
    redrawAt(target);
  }

  function change(target) {
    const { lifeCheck, lifeValue, id } = target.dataset;
    if (lifeValue === 'shift-start' || lifeValue === 'shift-end') {
      const shift = activeJob()?.shifts.find(item => item.id === id);
      if (!shift) return;
      const field = lifeValue === 'shift-start' ? 'start' : 'end';
      const edited = { ...shift, [field]: target.value };
      if (!validShift(edited)) {
        redrawAt(target);
        notify(t(edited.start === edited.end ? 'equalShiftTimes' : 'requiredTime'));
        return;
      }
      mutate(() => { shift[field] = target.value; });
      redrawAt(target);
      return;
    }
    if (lifeCheck) {
      if (!['task', 'lunch', 'worked'].includes(lifeCheck)) return;
      const item = lifeCheck === 'task' ? data().tasks.find(task => task.id === id) : activeJob()?.shifts.find(shift => shift.id === id);
      if (!item) return;
      mutate(() => { item[lifeCheck === 'task' ? 'done' : lifeCheck] = target.checked; });
    }
    if (lifeValue === 'plans-date' && validDate(target.value)) ui.plansDate = target.value;
    if (lifeValue === 'calendar-date' && validDate(target.value)) ui.calendarDate = target.value;
    if (lifeValue === 'calendar-mode') ui.calendarMode = target.value;
    if (lifeValue === 'work-month' && validDate(target.value + '-01')) ui.month = target.value;
    if (lifeValue === 'job-select') ui.jobId = target.value;
    redrawAt(target);
  }

  return { render, click, change };
}
