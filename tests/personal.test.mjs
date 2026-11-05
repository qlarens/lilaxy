import assert from 'node:assert/strict';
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
