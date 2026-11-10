const gray = '#9c9db4';
export const eventColors = ['#a78bfa', '#60a5fa', '#34d399', '#fbbf24', '#fb923c', '#f87171', '#f472b6', gray];
export const currencies = ['PLN', 'EUR', 'USD', 'UAH', 'RUB', 'GBP', 'CZK', 'CHF', 'CAD', 'AUD', 'KZT', 'BYN'];
export const emptyPersonal = () => ({ tasks: [], notes: [], events: [], jobs: [], city: null });
export const defaultJob = { name: '', currency: 'PLN', pay: 'hourly', rate: 0, salary: 0, plannedHours: 160, breakMinutes: 0, paidBreak: true, lunchCost: 0 };

const pad = value => String(value).padStart(2, '0');
export function today(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export const asDate = date => new Date(`${date}T00:00:00Z`);
const dateKey = date => date.getUTCFullYear() >= 1 && date.getUTCFullYear() <= 9999 ? date.toISOString().slice(0, 10) : '';
export function validDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith('0000')) return false;
  const parsed = asDate(date);
  return Number.isFinite(+parsed) && dateKey(parsed) === date;
}

export function shiftDate(date, days) {
  const next = asDate(date);
  next.setUTCDate(next.getUTCDate() + days);
  return dateKey(next);
}

export function shiftMonth(date, months) {
  const next = asDate(date.slice(0, 7) + '-01');
  next.setUTCMonth(next.getUTCMonth() + months);
  return dateKey(next);
}

export function weekStart(date) {
  return shiftDate(date, -((asDate(date).getUTCDay() + 6) % 7));
}

const validTime = value => typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
export const minutesOf = value => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
export function shiftMinutes(start, end) {
  const duration = minutesOf(end) - minutesOf(start);
  return duration < 0 ? duration + 1440 : duration;
}

export function shiftTotals(shift, job) {
  if (shift.worked !== true) return { minutes: 0, paidMinutes: 0, lunch: 0, breakDeduction: 0, pay: 0 };
  const minutes = shiftMinutes(shift.start, shift.end);
  const breakMinutes = Math.min(minutes, job.breakMinutes);
  const paidMinutes = job.paidBreak ? minutes : minutes - breakMinutes;
  const hourlyCents = Math.round(job.rate * 100);
  const lunch = shift.lunch ? Math.round(job.lunchCost * 100) : 0;
  if (job.pay === 'fixed') {
    const salaryCents = Math.round(job.salary * 100);
    const gross = Math.round(salaryCents * minutes / (job.plannedHours * 60));
    const paid = Math.round(salaryCents * paidMinutes / (job.plannedHours * 60));
    return { minutes, paidMinutes, lunch, breakDeduction: gross - paid, pay: paid - lunch };
  }
  const gross = Math.round(hourlyCents * minutes / 60);
  const breakDeduction = Math.round(hourlyCents * (minutes - paidMinutes) / 60);
  return { minutes, paidMinutes, lunch, breakDeduction, pay: gross - breakDeduction - lunch };
}

export function monthTotals(job, shifts) {
  const totals = { minutes: 0, paidMinutes: 0, lunch: 0, breakDeduction: 0, pay: 0 };
  for (const shift of shifts) {
    const entry = shiftTotals(shift, job);
    for (const key of Object.keys(totals)) totals[key] += entry[key];
  }
  return totals;
}

export function calendarEvents({ events, jobs }) {
  const shifts = jobs.flatMap(job => job.shifts.map(shift => ({
    id: shift.id,
    jobId: job.id,
    title: job.name,
    date: shift.date,
    endDate: shift.end < shift.start && shift.end !== '00:00' ? shiftDate(shift.date, 1) || shift.date : shift.date,
    start: shift.start,
    end: shift.end,
    allDay: false,
    color: gray
  })));
  return [...events.map(event => ({ ...event, jobId: null })), ...shifts];
}

export function dayEvents(events, date) {
  return events.filter(event => event.date <= date && date <= event.endDate).sort((a, b) =>
    Number(b.allDay) - Number(a.allDay) || a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
}

const text = (value, max) => typeof value === 'string' && value.length <= max && !!value.trim();
const number = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const collection = (items, validate) => {
  if (!Array.isArray(items)) return false;
  const ids = new Set();
  return items.every(item => {
    if (!item || !text(item.id, 100) || ids.has(item.id) || !validate(item)) return false;
    ids.add(item.id);
    return true;
  });
};

export function validCity(city) {
  return city === null || (!!city && text(city.name, 200) && typeof city.region === 'string' && city.region.length <= 400 &&
    number(city.latitude, -90, 90) && number(city.longitude, -180, 180));
}

export function validEvent(event) {
  return text(event.title, 200) && typeof event.body === 'string' && event.body.length <= 4000 &&
    validDate(event.date) && validDate(event.endDate) && event.endDate >= event.date &&
    eventColors.includes(event.color) && typeof event.allDay === 'boolean' &&
    (event.allDay ? event.start === '' && event.end === '' :
      validTime(event.start) && validTime(event.end) && (event.endDate > event.date || event.end > event.start));
}

export function validShift(shift) {
  return validDate(shift.date) && validTime(shift.start) && validTime(shift.end) &&
    shift.start !== shift.end && typeof shift.lunch === 'boolean' &&
    (shift.worked === undefined || typeof shift.worked === 'boolean');
}

export function validJob(job) {
  return text(job.name, 120) && currencies.includes(job.currency) && ['fixed', 'hourly'].includes(job.pay) &&
    number(job.rate, 0, 1000000) && number(job.salary, 0, 100000000) && number(job.plannedHours, 0.25, 744) &&
    Number.isInteger(job.breakMinutes) && number(job.breakMinutes, 0, 1439) &&
    typeof job.paidBreak === 'boolean' && number(job.lunchCost, 0, 1000000);
}

export function validatePersonal(data) {
  return !!data && validCity(data.city) &&
    collection(data.tasks, item => validDate(item.date) && text(item.title, 200) && typeof item.done === 'boolean') &&
    collection(data.notes, item => (item.date === '' || validDate(item.date)) && text(item.title, 200) && text(item.body, 20000)) &&
    collection(data.events, validEvent) &&
    collection(data.jobs, job => validJob(job) && collection(job.shifts, validShift));
}
