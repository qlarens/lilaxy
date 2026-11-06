import assert from 'node:assert/strict';
import { calendarTimeGrid, mountCalendarClock, mountCalendarGrid, timedEntries, timedRange } from '../dist/calendar-grid.js';
import test from 'node:test';
import { calendarEvents, dayEvents, defaultJob, emptyPersonal, eventColors, monthTotals, shiftTotals, validDate } from '../dist/personal-model.js';
import { loadState, validateState } from '../dist/model.js';
import { calendarView, dayView } from '../dist/personal-views.js';
import { translate } from '../dist/i18n.js';

const shift = { id: 'night', date: '2026-11-30', start: '22:00', end: '06:00', lunch: true };
const job = { ...defaultJob, id: 'job', name: 'Night shift', rate: 30, breakMinutes: 30, paidBreak: false, lunchCost: 12, shifts: [shift] };

test('unpaid breaks and lunches reduce pay while scheduled hours retain the full shift duration', () => {
  assert.deepEqual(shiftTotals(shift, job), { minutes: 480, paidMinutes: 450, lunch: 1200, breakDeduction: 1500, pay: 21300 });
  assert.equal(shiftTotals(shift, { ...job, paidBreak: true }).pay, 22800);
  assert.equal(shiftTotals({ ...shift, lunch: false }, job).pay, 22500);
  const month = monthTotals(job, Array(20).fill({ ...shift, start: '08:00', end: '15:30' }));
  assert.equal(month.minutes, 150 * 60);
  assert.equal(month.paidMinutes, 140 * 60);
  assert.equal(month.pay, 396000);
});

test('fixed salary starts with the monthly amount and deducts breaks using planned hours', () => {
  const salaried = { ...job, pay: 'fixed', salary: 4800, plannedHours: 160 };
  assert.equal(monthTotals(salaried, []).pay, 480000);
  assert.deepEqual(monthTotals(salaried, [shift]), {
    minutes: 480, paidMinutes: 450, lunch: 1200, breakDeduction: 1500, pay: 477300
  });
});

test('personal data round-trips alongside legacy projects and invalid events are rejected', () => {
  const state = loadState({ getItem: () => null }).state;
  assert.ok(validateState(state));
  const event = { id: 'trip', title: 'Trip', body: '', date: '2026-11-30', endDate: '2026-12-02', start: '', end: '', allDay: true, color: eventColors[0] };
  state.personal = { ...emptyPersonal(), events: [event], jobs: [job] };
  const reloaded = loadState({ getItem: () => JSON.stringify(state) }).state;
  assert.deepEqual(reloaded.personal, state.personal);
  assert.deepEqual(dayEvents(reloaded.personal.events, '2026-12-01'), [event]);
  assert.deepEqual(dayEvents(reloaded.personal.events, '2026-12-03'), []);
  assert.ok(!validDate('2026-02-29'));
  event.endDate = '2026-11-29';
  assert.ok(!validateState(state));
});

test('the calendar and daily agenda derive hourly shifts from their job, including overnight shifts', () => {
  const night = { ...shift };
  const hourly = { ...job, shifts: [night] };
  const salaried = { ...job, id: 'salaried', name: 'Salaried job', pay: 'fixed' };
  const personal = { ...emptyPersonal(), jobs: [hourly, salaried] };
  const t = key => translate('en', key);

  const nextDay = dayEvents(calendarEvents(personal), '2026-12-01');
  assert.deepEqual(nextDay.map(({ id, jobId, start, end }) => ({ id, jobId, start, end })),
    [{ id: shift.id, jobId: job.id, start: '22:00', end: '06:00' }]);
  assert.equal(nextDay[0].color, '#9c9db4');
  const calendar = calendarView(calendarEvents(personal), night.date, 'month', 'en', t);
  assert.match(calendar, /data-life="shift"\s+data-job="job" data-id="night"/);
  assert.match(calendar, /22:00 – 06:00 \(\+1\)/);
  assert.match(dayView(personal, '2026-12-01', 'en', t, true), /Night shift/);
  assert.doesNotMatch(calendar, /Salaried job/);

  night.end = '00:00';
  assert.equal(dayEvents(calendarEvents(personal), '2026-12-01').length, 0);
  assert.equal(dayEvents(calendarEvents(personal), night.date)[0].end, '00:00');
  hourly.shifts = [];
  assert.equal(calendarEvents(personal).length, 0);
  assert.equal(personal.events.length, 0);
});

test('the time grid splits overnight shifts and lays out overlapping events side by side', () => {
  const date = shift.date;
  const night = calendarEvents({ events: [], jobs: [job] })[0];
  const late = { ...night, id: 'late', jobId: null, start: '22:30', end: '23:30', endDate: date };
  assert.deepEqual(timedEntries([night, late], date).map(({ start, end, lane, lanes }) => [start, end, lane, lanes]),
    [[1320, 1440, 0, 2], [1350, 1410, 1, 2]]);
  assert.deepEqual(timedEntries([night], '2026-12-01').map(({ start, end }) => [start, end]), [[0, 360]]);
  assert.deepEqual(timedRange(date, 1425, 1440), { date, endDate: '2026-12-01', start: '23:45', end: '00:00' });
});

test('only the ending segment of a timed calendar event has a resize handle', () => {
  const date = shift.date;
  const endDate = '2026-12-01';
  const night = calendarEvents({ events: [], jobs: [job] })[0];
  const event = { ...night, id: 'trip', jobId: null, endDate };
  const chips = event => calendarTimeGrid([night, event], [date, endDate], date, date, value => value, key => key)
    .match(/<button[^>]*class="life-time-event"[^>]*>[\s\S]*?<\/button>/g);
  assert.deepEqual(chips(event).map(chip => chip.includes('data-time-resize')), [false, false, false, true]);
  const midnight = chips({ ...event, end: '00:00' }).filter(chip => chip.includes('data-time-resize'));
  assert.equal(midnight.length, 1);
  assert.match(midnight[0], /data-start="1320" data-end="1440"/);
});

test('dragging previews and commits one snapped range when creating or resizing an event', t => {
  const preview = { style: { setProperty() {} }, setAttribute() {}, remove() {} };
  const restore = Object.keys({ document: 0, requestAnimationFrame: 0, cancelAnimationFrame: 0 }).map(key => [key, globalThis[key]]);
  globalThis.document = { createElement: () => preview };
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  t.after(() => {
    for (const [key, previous] of restore) {
      if (previous === undefined) delete globalThis[key];
      else globalThis[key] = previous;
    }
  });
  const column = {
    offsetHeight: 1440, dataset: { timeDate: '2026-11-06' },
    getBoundingClientRect: () => ({ top: 0, height: 1440 }),
    append() {}, setPointerCapture() {}, hasPointerCapture: () => true, releasePointerCapture() {}
  };
  const slot = { parentElement: column, focus() {} };
  const handlers = {};
  const scroll = {
    querySelector: selector => selector === '.life-time-head' ? { querySelector: () => null } : column,
    clientWidth: 700, addEventListener: (name, fn) => { handlers[name] = fn; },
    classList: { add() {}, remove() {} }
  };
  const selections = [];
  const resized = [];
  mountCalendarGrid(scroll, (_slot, range) => selections.push(range), null, (_chip, timing) => resized.push(timing));
  const pointer = (event, y, target = { '[data-time-minute]': slot }) => handlers[event]({
    button: 0, isPrimary: true, pointerType: 'mouse', pointerId: 1,
    clientY: y, target: { closest: selector => target[selector] }, preventDefault() {}
  });

  pointer('pointerdown', 550);
  pointer('pointermove', 632);
  assert.equal(preview.textContent, '09:00 – 10:30');
  pointer('pointerup', 632);
  pointer('lostpointercapture');
  assert.deepEqual(selections, [{ date: '2026-11-06', endDate: '2026-11-06', start: '09:00', end: '10:30' }]);

  pointer('pointerdown', 630);
  pointer('pointermove', 550);
  assert.equal(preview.textContent, '09:15 – 10:30');
  pointer('pointercancel');
  pointer('pointerup', 550);
  assert.equal(selections.length, 1);

  const label = { textContent: '09:00 – 10:30' };
  const chip = {
    parentElement: column, focus() {}, style: { setProperty() {} }, toggleAttribute() {},
    setAttribute() {}, removeAttribute() {}, querySelector: () => label
  };
  const handle = { parentElement: chip, dataset: { start: '540', end: '630', minimumEnd: '555' } };
  const resize = { '[data-time-resize]': handle };
  pointer('pointerdown', 627, resize);
  pointer('pointermove', 673);
  assert.equal(label.textContent, '09:00 – 11:15');
  pointer('pointerup', 673);
  pointer('lostpointercapture');
  assert.deepEqual(resized, [{ end: '11:15', endDate: '2026-11-06' }]);
  assert.equal(selections.length, 1);

  pointer('pointerdown', 627, resize);
  pointer('pointermove', 510);
  assert.equal(label.textContent, '09:00 – 09:15');
  pointer('pointercancel');
  assert.equal(label.textContent, '09:00 – 10:30');
  pointer('pointerdown', 627, resize);
  pointer('pointerup', 627);
  assert.equal(resized.length, 1);
});

test('the calendar clock moves each minute and follows today across midnight', t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: new Date(2026, 10, 6, 23, 58, 45) });
  const previousDocument = globalThis.document;
  const indicator = {
    style: { setProperty: (_, minute) => { indicator.minute = minute; } },
    setAttribute() {},
    remove() { this.parentElement = null; }
  };
  globalThis.document = { createElement: () => indicator };
  t.after(() => {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  });
  const columns = Object.fromEntries(['2026-11-06', '2026-11-07'].map(date => {
    const column = { append: element => { element.parentElement = column; } };
    return [`[data-time-date="${date}"]`, column];
  }));
  const scroll = { isConnected: true, querySelector: selector => columns[selector] };
  const stop = mountCalendarClock(scroll);

  assert.equal(indicator.parentElement, columns['[data-time-date="2026-11-06"]']);
  assert.equal(indicator.minute, 1438);
  t.mock.timers.tick(15000);
  assert.equal(indicator.minute, 1439);
  t.mock.timers.tick(60000);
  assert.equal(indicator.parentElement, columns['[data-time-date="2026-11-07"]']);
  assert.equal(indicator.minute, 0);
  delete columns['[data-time-date="2026-11-07"]'];
  t.mock.timers.tick(60000);
  assert.equal(indicator.parentElement, null);
  stop();
});
