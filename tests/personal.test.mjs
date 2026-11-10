import assert from 'node:assert/strict';
import {timeField,formatTime} from '../dist/time-field.js';
import { calendarTimeGrid, mountCalendarClock, mountCalendarGrid, timedEntries, timedRange } from '../dist/calendar-grid.js';
import test from 'node:test';
import { calendarEvents, dayEvents, defaultJob, emptyPersonal, eventColors, monthTotals, shiftTotals, validDate, validShift } from '../dist/personal-model.js';
import { workView } from '../dist/personal-work.js';
import { loadState, validateState } from '../dist/model.js';
import { calendarView, dayView, personalNav, personalNotesView } from '../dist/personal-views.js';
import { translate } from '../dist/i18n.js';

const shift = { id: 'night', date: '2026-11-30', start: '22:00', end: '06:00', lunch: true, worked: true };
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

test('fixed salary accrues for worked paid hours and deducts lunches', () => {
  const salaried = { ...job, pay: 'fixed', salary: 4800, plannedHours: 160 };
  assert.equal(monthTotals(salaried, []).pay, 0);
  assert.deepEqual(monthTotals(salaried, [shift]), {
    minutes: 480, paidMinutes: 450, lunch: 1200, breakDeduction: 1500, pay: 21300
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

test('the calendar and daily agenda include shifts for both pay types, including overnight shifts', () => {
  const night = { ...shift };
  const hourly = { ...job, shifts: [night] };
  const salaried = { ...job, id: 'salaried', name: 'Salaried job', pay: 'fixed' };
  const personal = { ...emptyPersonal(), jobs: [hourly, salaried] };
  const t = key => translate('en', key);

  const nextDay = dayEvents(calendarEvents(personal), '2026-12-01');
  assert.deepEqual(nextDay.map(({ id, jobId, start, end }) => ({ id, jobId, start, end })),
    [{ id: shift.id, jobId: job.id, start: '22:00', end: '06:00' },
      { id: shift.id, jobId: 'salaried', start: '22:00', end: '06:00' }]);
  assert.equal(nextDay[0].color, '#9c9db4');
  const calendar = calendarView(calendarEvents(personal), night.date, 'month', 'en', t);
  assert.match(calendar, /data-life="shift"\s+data-job="job" data-id="night"/);
  assert.match(calendar, /10:00 PM – 6:00 AM \(\+1\)/);
  assert.match(dayView(personal, '2026-12-01', 'en', t, true), /Night shift/);
  assert.match(calendar, /Salaried job/);

  night.end = '00:00';
  assert.equal(dayEvents(calendarEvents(personal), '2026-12-01').length, 1);
  assert.equal(dayEvents(calendarEvents(personal), night.date)[0].end, '00:00');
  hourly.shifts = [];
  assert.equal(calendarEvents(personal).length, 1);
  salaried.shifts = [];
  assert.equal(calendarEvents(personal).length, 0);
  assert.equal(personal.events.length, 0);
});

test('only explicitly worked shifts accrue hours, breaks, lunch deductions and pay', () => {
  const pending = { ...shift, id: 'pending', worked: false };
  const legacy = { ...pending }; delete legacy.worked;
  const zero = { minutes: 0, paidMinutes: 0, lunch: 0, breakDeduction: 0, pay: 0 };
  assert.deepEqual(shiftTotals(pending, job), zero);
  assert.deepEqual(shiftTotals(legacy, job), zero);
  assert.deepEqual(monthTotals(job, [pending, legacy]), zero);
  const entries = [shift, pending];
  assert.deepEqual(monthTotals(job, entries), shiftTotals(shift, job));
  pending.worked = true;
  assert.equal(monthTotals(job, entries).pay, 42600);
  assert.equal(monthTotals(job, entries).minutes, 960);
  pending.worked = false;
  assert.deepEqual(monthTotals(job, entries), shiftTotals(shift, job));
  for (const worked of ['true', 1, null]) assert.equal(validShift({ ...shift, worked }), false);
});

test('a full set of worked salaried hours earns the monthly salary; planned shifts do not add to it', () => {
  const salaried = { ...job, pay: 'fixed', salary: 4800, plannedHours: 160, breakMinutes: 0, lunchCost: 0 };
  const worked = { ...shift, lunch: false };
  const planned = { ...worked, worked: false };
  assert.equal(monthTotals(salaried, [planned]).pay, 0);
  assert.equal(monthTotals(salaried, [worked, planned]).pay, 24000);
  assert.equal(monthTotals(salaried, Array(20).fill(worked)).pay, 480000);
});

test('planned shifts remain in the calendar and worked status persists without marking legacy shifts', () => {
  const state = loadState({ getItem: () => null }).state;
  const legacy = { ...shift, id: 'legacy' }; delete legacy.worked;
  const pending = { ...shift, id: 'pending', worked: false };
  state.personal = { ...emptyPersonal(), jobs: [{ ...job, shifts: [legacy, pending, shift] }] };
  const before = calendarEvents(state.personal);
  assert.equal(before.length, 3);
  pending.worked = true;
  assert.deepEqual(calendarEvents(state.personal), before);
  const restored = loadState({ getItem: () => JSON.stringify(state) });
  assert.equal(restored.error, undefined);
  assert.deepEqual(restored.state.personal, state.personal);
  assert.equal(restored.state.personal.jobs[0].shifts[0].worked, undefined);
  const t = key => translate('ru', key);
  const html = workView(state.personal.jobs, state.personal.jobs[0], '2026-11', 'ru', t);
  assert.match(html, /data-life-check="worked"/);
  assert.match(html, /Отработано/);
  assert.match(html, /Запланировано · пока не начислено/);
});

test('the time grid splits overnight shifts and layers shorter overlapping events above longer events', () => {
  const date = shift.date;
  const night = calendarEvents({ events: [], jobs: [job] })[0];
  const late = { ...night, id: 'late', jobId: null, start: '22:30', end: '23:30', endDate: date };
  assert.deepEqual(timedEntries([night, late], date).map(({ start, end, depth, layer }) => [start, end, depth, layer]),
    [[1320, 1440, 0, 1], [1350, 1410, 1, 2]]);
  assert.deepEqual(timedEntries([night], '2026-12-01').map(({ start, end }) => [start, end]), [[0, 360]]);
  assert.deepEqual(timedRange(date, 1425, 1440), { date, endDate: '2026-12-01', start: '23:45', end: '00:00' });
});

test('shorter events stack on top even when they start first, with independent overlaps sharing an inset', () => {
  const date = '2026-11-07';
  const event = (id, start, end) => ({ id, date, endDate: date, start, end, allDay: false });
  const events = [event('early-short', '08:00', '09:30'), event('long', '09:00', '15:00'),
    event('short', '10:00', '10:30'), event('shortest', '10:00', '10:15'), event('adjacent', '15:00', '16:00')];
  const entries = timedEntries(events, date), byId = Object.fromEntries(entries.map(entry => [entry.event.id, entry]));
  assert.ok(byId['early-short'].layer > byId.long.layer);
  assert.ok(byId.short.layer > byId.long.layer);
  assert.ok(byId.shortest.layer > byId.short.layer);
  assert.equal(byId['early-short'].depth, byId.short.depth);
  assert.equal(byId.shortest.depth, byId.short.depth + 1);
  assert.equal(byId.adjacent.depth, 0); assert.equal(byId.adjacent.overlap, false);
  const geometry = values => timedEntries(values, date).map(({ event, depth, stackDepth, layer }) => ({ id: event.id, depth, stackDepth, layer }));
  assert.deepEqual(geometry([...events].reverse()), geometry(events));
  const nested = Array.from({ length: 10 }, (_, index) => event('nested-' + index, '10:00', `1${9 - index}:30`));
  const stacked = timedEntries(nested, date);
  assert.equal(Math.max(...stacked.map(entry => entry.depth)), 9);
  assert.ok(stacked.every(entry => entry.stackDepth === 9));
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
  globalThis.document = Object.assign(new EventTarget(), { createElement: () => preview });
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  t.after(() => {
    for (const [key, previous] of restore) {
      if (previous === undefined) delete globalThis[key];
      else globalThis[key] = previous;
    }
  });
  let previews = 0;
  const column = {
    offsetHeight: 1440, dataset: { timeDate: '2026-11-06' },
    getBoundingClientRect: () => ({ top: 0, height: 1440 }),
    append() {previews++;}, setPointerCapture() {}, hasPointerCapture: () => true, releasePointerCapture() {}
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
  assert.equal(previews, 0);
  pointer('pointermove', 632);
  assert.equal(previews, 1);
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

test('time controls use the site language and keep the saved value in 24-hour form',()=>{
  for(const lang of ['ru','uk','en']){
    const html=timeField('start','13:05',key=>key,lang);
    assert.match(html,/name="start" value="13:05"/);
    assert.equal(html.includes('data-time-period'),lang==='en');
    assert.equal(formatTime('13:05',lang),lang==='en'?'1:05 PM':'13:05');
  }
  assert.equal(formatTime('00:00','en'),'12:00 AM');
  assert.equal(formatTime('12:00','en'),'12:00 PM');
});

test('personal notes with Markdown round-trip alongside old daily notes and optional dates', () => {
  const state = loadState({ getItem: () => null }).state;
  const legacy = { id: 'old-note', date: '2026-11-10', title: 'Daily entry', body: '<span style="color:#94334f;">Existing text</span>' };
  const note = { id: 'general-note', date: '', title: 'General note', body: '**Markdown** and <mark style="background-color:#fcf2dc">color</mark>' };
  state.personal = { ...emptyPersonal(), notes: [legacy, note] };
  assert.equal(validateState(state), true);
  assert.deepEqual(loadState({ getItem: () => JSON.stringify(state) }).state.personal, state.personal);

  for (const date of [null, undefined, '2026-02-29', '10/11/2026']) {
    note.date = date;
    assert.equal(validateState(state), false);
  }
  note.date = '2028-02-29';
  assert.equal(validateState(state), true);
});

test('the personal notes list includes every note while daily views show only the selected date', () => {
  const day = '2026-11-10', nextDay = '2026-11-11';
  const dated = { id: 'dated', date: day, title: 'Today title', body: '<span style="color:#94334f"><mark style="background-color:#fcf2dc">Colored</mark></span>' };
  const later = { id: 'later', date: nextDay, title: 'Tomorrow title', body: 'Later text' };
  const undated = { id: 'undated', date: '', title: '<script>Untimed</script>', body: 'Keep as reference' };
  const personal = { ...emptyPersonal(), notes: [dated, later, undated] };
  const t = key => translate('en', key);
  const list = personalNotesView(personal.notes, 'en', t);
  assert.ok(personalNav.some(([view]) => view === 'personalNotes'));
  assert.match(list, /datetime="2026-11-10"/);
  assert.match(list, /datetime="2026-11-11"/);
  assert.doesNotMatch(list, /datetime=""|<script>/);
  assert.match(list, /Keep as reference/);
  assert.match(list, /--md-ink-rose/);
  assert.match(list, /--md-fill-amber/);

  for (const dashboard of [true, false]) {
    const selected = dayView(personal, day, 'en', t, dashboard);
    assert.match(selected, /Today title/);
    assert.match(selected, /--md-ink-rose/);
    assert.doesNotMatch(selected, /Tomorrow title|Keep as reference/);
  }
  assert.match(dayView(personal, nextDay, 'en', t, false), /Tomorrow title/);
  assert.match(personalNotesView([], 'en', t), /No notes yet/);
});
