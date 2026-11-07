import { icon } from './icons.js';
import { esc } from './model.js';
import { currencies, defaultJob, monthTotals, shiftTotals, shiftMinutes, validJob, validShift } from './personal-model.js';
import { dateField, emptyLine, formatDate, lifeButton, lifeIcon, periodNav } from './personal-views.js';

const money = (cents, job, lang) => new Intl.NumberFormat(lang, {
  style: 'currency', currency: job.currency
}).format(cents / 100);
const hours = (minutes, t) => {
  const remainder = minutes % 60;
  return `${Math.floor(minutes / 60)} ${t('hourUnit')}${remainder ? ` ${remainder} ${t('minuteUnit')}` : ''}`;
};

// Native time inputs may use AM/PM from the operating system locale.
// Explicit hour/minute choices keep the shift editor in 24-hour time everywhere.
function time24Field(name, value, t) {
  const [hour, minute] = value.split(':');
  const choices = (count, selected) => Array.from({ length: count }, (_, index) => {
    const part = String(index).padStart(2, '0');
    return `<option value="${part}" ${part === selected ? 'selected' : ''}>${part}</option>`;
  }).join('');
  return `<span class="life-time-picker" data-time24="${name}" role="group" aria-label="${t(name)}">
    <select data-time-hour aria-label="${t(name)} · ${t('hourUnit')}">${choices(24, hour)}</select>
    <span aria-hidden="true">:</span>
    <select data-time-minute aria-label="${t(name)} · ${t('minuteUnit')}">${choices(60, minute)}</select>
    <input type="hidden" name="${name}" value="${value}"></span>`;
}

export function workView(jobs, job, month, lang, t) {
  const title = `<header class="life-page-head"><div><h1 tabindex="-1">${t('personalWork')}</h1><p>${t('workIntro')}</p></div>
    ${lifeButton('job', 'plus', t('newJob'), '', job ? 'secondary-button' : 'primary-button')}</header>`;
  if (!job) return `<div class="life-page">${title}<section class="life-panel life-work-empty">${emptyLine('clock', t('noJobs'))}</section></div>`;

  const shifts = job.shifts.filter(shift => shift.date.startsWith(month)).sort((a, b) =>
    a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
  const fixed = job.pay === 'fixed';
  const totals = monthTotals(job, shifts);
  const price = amount => esc(money(amount, job, lang));
  const metric = (label, value, sub = '') =>
    `<div><span>${t(label)}</span><strong>${value}</strong>${sub ? `<small>${sub}</small>` : ''}</div>`;
  const deductions = `<dl class="life-deductions"><div><dt>${t('breakDeduction')}</dt><dd>${price(totals.breakDeduction)}</dd></div>
    <div><dt>${t('lunchDeduction')}</dt><dd>${price(totals.lunch)}</dd></div></dl>`;
  const columns = ['date', 'shiftWorked', 'start', 'end', 'scheduledHours', 'lunch', 'shiftPay'];
  return `<div class="life-page">${title}
    <div class="life-work-controls">
      <div class="life-toolbar"><label class="life-job-select"><span class="life-sr">${t('jobs')}</span>
      <select data-life-value="job-select">${jobs.map(entry => `<option value="${esc(entry.id)}" ${job.id === entry.id ? 'selected' : ''}>${esc(entry.name)}</option>`).join('')}</select></label>
      ${lifeButton('job', 'sliders', t('jobSettings'), `data-id="${esc(job.id)}"`)}</div>
      <div class="life-toolbar">${periodNav('work', t)}
      <input type="month" aria-label="${t('month')}" data-life-value="work-month" value="${month}" min="0001-01" max="9999-12"></div>
    </div>
    <section class="life-panel life-work-summary" aria-label="${t('totalPay')}">
      <div class="life-metrics">
        ${metric('shiftCount', shifts.length, `${t('shiftWorked')} · ${shifts.filter(shift => shift.worked === true).length}`)}
        ${metric('hoursWorked', hours(totals.minutes, t), `${t('hoursPaid')} · ${hours(totals.paidMinutes, t)}`)}
        ${metric('totalPay', price(totals.pay), fixed ? `${t('fixedPay')} · ${price(Math.round(job.salary * 100))}` : `${t('hourlyPay')} · ${price(Math.round(job.rate * 100))}`)}
      </div>${deductions}<p class="life-accrual-hint">${t('shiftAccrualHint')}</p></section>
    <section class="life-panel"><header class="life-panel-head"><span class="life-section-icon">${icon('clock')}</span>
      <h2>${esc(formatDate(month + '-01', lang, { month: 'long', year: 'numeric' }))}</h2>
      ${lifeButton('shift', 'plus', t('newShift'), '', 'primary-button')}</header>
      ${shifts.length ? `<div class="life-table-scroll" tabindex="0" role="region" aria-label="${t('shiftCount')}">
        <table class="life-shifts"><thead><tr>${columns.map(key => `<th scope="col">${t(key)}</th>`).join('')}
        <th scope="col"><span class="life-sr">${t('edit')}</span></th></tr></thead>
        <tbody>${shifts.map(shift => {
          const entry = shiftTotals(shift, job);
          const ref = `data-id="${esc(shift.id)}"`;
          const date = esc(formatDate(shift.date, lang, { day: 'numeric', month: 'short', weekday: 'short' }));
          const timeField = key => `<input type="time" data-life-value="shift-${key}" ${ref} value="${shift[key]}" required aria-label="${t(key)} · ${date} · ${shift.start}">`;
          return `<tr><th scope="row"><button type="button" data-life="shift" ${ref}>${date}</button></th>
            <td><input type="checkbox" class="life-worked-check" data-life-check="worked" ${ref} ${shift.worked === true ? 'checked' : ''} aria-label="${t('shiftWorked')} · ${date} · ${shift.start}"></td>
            <td>${timeField('start')}</td><td>${timeField('end')}${shift.end < shift.start ? ` <sup aria-label="${t('nextDay')}" title="${t('nextDay')}">+1</sup>` : ''}</td>
            <td>${hours(shiftMinutes(shift.start, shift.end), t)}</td><td><input type="checkbox" data-life-check="lunch" ${ref} ${shift.lunch ? 'checked' : ''} aria-label="${t('lunch')} · ${date} · ${shift.start}"></td>
            <td class="life-shift-pay" ${shift.worked === true ? '' : `title="${t('shiftNotAccrued')}"`}>${shift.worked === true ? price(entry.pay) : '—'}</td>
            <td>${lifeIcon('shift', 'more', t('editShift') + ' · ' + shift.date + ' · ' + shift.start, ref)}</td></tr>`;
        }).join('')}</tbody></table></div>` : `<div class="life-panel-body">${emptyLine('clock', t('noShifts'))}</div>`}
    </section></div>`;
}

export function editJob(job, t, editor) {
  const values = job ?? defaultJob;
  const numberField = (name, label, max, step = '0.01', min = 0) =>
    `<label>${t(label)}<input name="${name}" type="number" min="${min}" max="${max}" step="${step}" value="${values[name]}" required></label>`;
  const body = `<label>${t('jobName')}<input name="name" value="${esc(values.name)}" maxlength="120" required autofocus></label>
    <div class="life-field-pair"><label>${t('payType')}<select name="pay">
      <option value="hourly" ${values.pay === 'hourly' ? 'selected' : ''}>${t('hourlyPay')}</option>
      <option value="fixed" ${values.pay === 'fixed' ? 'selected' : ''}>${t('fixedPay')}</option>
    </select></label><label>${t('currency')}<select name="currency">
    ${currencies.map(currency => `<option ${currency === values.currency ? 'selected' : ''}>${currency}</option>`).join('')}</select></label></div>
    <div data-pay="hourly">${numberField('rate', 'hourlyPay', 1000000)}</div>
    <div data-pay="fixed" class="life-field-pair">${numberField('salary', 'fixedPay', 100000000)}${numberField('plannedHours', 'plannedHours', 744, '0.01', 0.25)}
      <p class="life-field-hint">${t('fixedHint')}</p></div>
    <div class="life-field-pair">${numberField('breakMinutes', 'breakMinutes', 1439, 1)}${numberField('lunchCost', 'lunchCost', 1000000)}</div>
    <label class="life-check-label"><input type="checkbox" name="paidBreak" ${values.paidBreak ? 'checked' : ''}>${t('paidBreak')}</label>
    ${job ? `<p class="life-field-hint">${t('settingsHint')}</p>` : ''}`;
  const form = editor(job ? 'jobSettings' : 'newJob', body, (data, form) => {
    const entry = {
      name: data.get('name').trim(), pay: data.get('pay'), currency: data.get('currency'),
      rate: Number(data.get('rate') ?? values.rate), salary: Number(data.get('salary') ?? values.salary),
      plannedHours: Number(data.get('plannedHours') ?? values.plannedHours), breakMinutes: Number(data.get('breakMinutes')),
      paidBreak: data.has('paidBreak'), lunchCost: Number(data.get('lunchCost'))
    };
    if (validJob(entry)) return entry;
    form.elements.name.setCustomValidity(t('requiredText'));
    form.elements.name.reportValidity();
  }, job ? 'deleteJob' : '');
  const update = () => form.querySelectorAll('[data-pay]').forEach(section => {
    section.hidden = section.dataset.pay !== form.elements.pay.value;
    section.querySelectorAll('input').forEach(field => field.disabled = section.hidden);
  });
  form.elements.pay.addEventListener('change', update);
  update();
}

export function editShift(shift, date, t, editor) {
  const body = `<label>${t('date')}${dateField('date', shift?.date ?? date, 'autofocus')}</label>
    <div class="life-field-pair"><label>${t('start')}${time24Field('start', shift?.start ?? '09:00', t)}</label>
    <label>${t('end')}${time24Field('end', shift?.end ?? '17:00', t)}</label></div>
    <p class="life-field-hint">${t('shiftTimeHint')}</p>
    <label class="life-check-label"><input type="checkbox" name="lunch" ${shift?.lunch ? 'checked' : ''}>${t('lunch')}</label>
    <label class="life-check-label"><input type="checkbox" name="worked" ${shift?.worked === true ? 'checked' : ''}>${t('shiftWorked')}</label>
    <p class="life-field-hint">${t('shiftAccrualHint')}</p>`;
  const form = editor(shift ? 'editShift' : 'newShift', body, (data, form) => {
    const entry = { date: data.get('date'), start: data.get('start'), end: data.get('end'), lunch: data.has('lunch'), worked: data.has('worked') };
    if (validShift(entry)) return entry;
    const control = form.querySelector('[data-time24="end"] [data-time-hour]');
    control.setCustomValidity(t('equalShiftTimes'));
    control.reportValidity();
  }, shift ? 'delete' : '');
  for (const picker of form.querySelectorAll('[data-time24]')) {
    picker.addEventListener('change', () => {
      form.elements[picker.dataset.time24].value = `${picker.querySelector('[data-time-hour]').value}:${picker.querySelector('[data-time-minute]').value}`;
      form.querySelector('[data-time24="end"] [data-time-hour]').setCustomValidity('');
    });
  }
}
