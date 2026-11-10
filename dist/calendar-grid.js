import { formatTime } from './time-field.js';
import { esc } from './model.js';
import { dayEvents, shiftDate, minutesOf, today, asDate, validDate } from './personal-model.js';

const dayMinutes = 24 * 60;
const step = 15;
const time = minute => minute === dayMinutes ? '24:00' :
  [Math.floor(minute / 60), minute % 60].map(value => String(value).padStart(2, '0')).join(':');

// Use calendar dates in UTC so daylight saving changes do not alter the duration.
export function movedEventTiming(event, segmentDate, targetDate, minuteDelta = 0) {
  if (!validDate(segmentDate) || !validDate(targetDate)) return null;
  const days = Math.round((asDate(targetDate) - asDate(segmentDate)) / 86400000);
  if (event.allDay) {
    const date = shiftDate(event.date, days), endDate = shiftDate(event.endDate, days);
    return validDate(date) && validDate(endDate) ? { date, endDate } : null;
  }
  const delta = days * dayMinutes + minuteDelta;
  const shift = (date, value) => {
    const minute = minutesOf(value) + delta;
    return { date: shiftDate(date, Math.floor(minute / dayMinutes)), time: time((minute % dayMinutes + dayMinutes) % dayMinutes) };
  };
  const start = shift(event.date, event.start), end = shift(event.endDate, event.end);
  return validDate(start.date) && validDate(end.date) ? { date: start.date, endDate: end.date, start: start.time, end: end.time } : null;
}

export function timedRange(date, start, end) {
  const next = end === dayMinutes ? shiftDate(date, 1) : '';
  return { date, endDate: next || date, start: time(start), end: next ? '00:00' : time(Math.min(end, dayMinutes - 1)) };
}

export function timedEntries(events, date) {
  const entries = events.filter(event => !event.allDay).map(event => ({
    event,
    start: event.date === date ? minutesOf(event.start) : 0,
    end: event.date === date && event.jobId && event.end < event.start ? dayMinutes :
      event.endDate === date ? minutesOf(event.end) : dayMinutes
  })).filter(entry => entry.end > entry.start).sort((a, b) => a.start - b.start || b.end - a.end);
  let group = [], groupEnd = 0;
  const finish = () => {
    // Put longer events underneath shorter ones, regardless of their start order.
    const duration = ({ event }) => Math.max(0, (asDate(event.endDate) - asDate(event.date)) / 86400000) * dayMinutes +
      minutesOf(event.end) - minutesOf(event.start) + (event.jobId && event.endDate === event.date && event.end < event.start ? dayMinutes : 0);
    const layers = [...group].sort((a, b) => duration(b) - duration(a) || a.start - b.start ||
      `${a.event.jobId || ''}:${a.event.id}`.localeCompare(`${b.event.jobId || ''}:${b.event.id}`));
    for (let index = 0; index < layers.length; index++) {
      const entry = layers[index];
      const underneath = layers.slice(0, index).filter(other => other.start < entry.end && entry.start < other.end);
      entry.depth = underneath.length ? Math.max(...underneath.map(other => other.depth)) + 1 : 0;
      entry.layer = index + 1;
    }
    const stackDepth = Math.max(0, ...layers.map(entry => entry.depth));
    for (const entry of group) { entry.stackDepth = stackDepth; entry.overlap = group.length > 1; }
  };
  for (const entry of entries) {
    if (entry.start >= groupEnd) {
      finish();
      group = [];
      groupEnd = 0;
    }
    group.push(entry);
    groupEnd = Math.max(groupEnd, entry.end);
  }
  finish();
  return entries;
}

function eventChip(event, date, segment, lang) {
  const { start, end, depth, stackDepth, layer, overlap } = segment ?? {};
  const subtitle = segment ? `${formatTime(time(start),lang)} – ${formatTime(time(end),lang)}` : '';
  const position = segment ? `--start:${start};--duration:${end - start};--depth:${depth};--stack-depth:${stackDepth};--layer:${layer}` : '';
  const resize = segment && !event.jobId && (date === event.endDate ||
    end === dayMinutes && event.end === '00:00' && shiftDate(date, 1) === event.endDate);
  const minimumEnd = date === event.date ? Math.floor(start / step) * step + step : 0;
  return `<button type="button" class="life-time-event" data-life="${event.jobId ? 'shift' : 'event'}"
    data-id="${esc(event.id)}" ${event.jobId ? `data-job="${esc(event.jobId)}"` : ''}
    data-event-date="${event.date}" data-event-end-date="${event.jobId && event.end < event.start ? shiftDate(event.date, 1) : event.endDate}"
    data-event-start="${event.start}" data-event-end="${event.end}" data-event-all-day="${event.allDay}"
    ${segment && end - start < 30 ? 'data-compact' : ''} ${segment && end - start >= 30 && end - start < 45 ? 'data-short' : ''}
    ${overlap ? 'data-overlap' : ''} style="--event-color:${event.color};${position}"
    title="${esc([event.title, subtitle].filter(Boolean).join(' · '))}">
    <strong>${esc(event.title)}</strong>${subtitle ? `<small>${subtitle}</small>` : ''}
    ${resize ? `<span class="life-time-resize" data-time-resize data-start="${start}" data-end="${end}" data-minimum-end="${minimumEnd}" aria-hidden="true"></span>` : ''}</button>`;
}

export function calendarTimeGrid(events, dates, current, selected, formatDate, t, lang) {
  const hours = Array.from({ length: 24 }, (_, hour) => formatTime(time(hour * 60),lang));
  const days = dates.map(date => ({ date, entries: date ? dayEvents(events, date) : [] }));
  return `<div class="life-time-scroll" role="region" aria-label="${t('calendarView')}" data-calendar-scroll data-clock-lang="${esc(lang||'ru')}">
    <div class="life-time-grid ${days.length === 1 ? 'single-day' : ''}">
      <div class="life-time-head">
        <div class="life-time-corner"></div>
        ${days.map(({ date }) => {
          if (!date) return '<span></span>';
          return `<div class="life-time-date"
            ${date === current ? 'aria-current="date"' : ''} ${date === selected ? 'data-selected' : ''}>
            <span>${esc(formatDate(date, { weekday: 'short' }))}</span><strong>${Number(date.slice(-2))}</strong></div>`;
        }).join('')}
        <div class="life-time-all-label">${t('allDay')}</div>
        ${days.map(({ date, entries }) => `<div class="life-time-all" data-all-date="${date}">${entries.filter(event => event.allDay).map(event => eventChip(event, date, null, lang)).join('')}</div>`).join('')}
      </div>
      <div class="life-time-body">
        <div class="life-time-axis" aria-hidden="true">${hours.map(hour => `<span>${hour}</span>`).join('')}</div>
        ${days.map(({ date, entries }) => `<div class="life-time-column" ${date ? `data-time-date="${date}"` : ''}>
          ${date ? hours.map((hour, index) => `<button type="button" class="life-time-slot" data-time-minute="${index * 60}"
            tabindex="${index === 8 ? 0 : -1}" aria-label="${esc(`${t('newEvent')} · ${formatDate(date, { day: 'numeric', month: 'short' })}, ${hour}`)}"></button>`).join('') : ''}
          ${timedEntries(entries, date).map(segment => eventChip(segment.event, date, segment, lang)).join('')}
        </div>`).join('')}
      </div>
    </div>
  </div>`;
}

export function mountCalendarClock(scroll) {
  const indicator = document.createElement('div');
  indicator.className = 'life-time-now';
  indicator.setAttribute('aria-hidden', 'true');
  let timer;

  function update() {
    if (!scroll.isConnected) return;
    const now = new Date();
    const column = scroll.querySelector(`[data-time-date="${today(now)}"]`);
    if (column) {
      indicator.style.setProperty('--minute', now.getHours() * 60 + now.getMinutes());
      if (indicator.parentElement !== column) column.append(indicator);
    } else {
      indicator.remove();
    }
    timer = setTimeout(update, 60000 - now.getSeconds() * 1000 - now.getMilliseconds());
  }

  update();
  return () => {
    clearTimeout(timer);
    indicator.remove();
  };
}

export function mountCalendarGrid(scroll, open, previous, resizeEvent, moveEvent) {
  const clock=minute=>formatTime(time(minute),scroll.dataset?.clockLang);
  const head = scroll.querySelector('.life-time-head');
  const column = scroll.querySelector('[data-time-date]');
  scroll.scrollTop = previous?.top ?? (column?.offsetHeight ?? 0) / 3;
  const selected = head.querySelector('[data-selected]');
  scroll.scrollLeft = previous?.left ?? Math.max(0, (selected?.offsetLeft ?? 0) + (selected?.offsetWidth ?? 0) - scroll.clientWidth);
  const preview = document.createElement('div');
  preview.className = 'life-time-preview';
  preview.setAttribute('aria-hidden', 'true');
  let drag, frame, touch, hold, suppressUntil = 0;
  const keyboardFocus = () => scroll.classList.remove('life-pointer-focus');
  document.addEventListener('keydown', keyboardFocus, true);

  function minuteAt(column, y) {
    const bounds = column.getBoundingClientRect();
    return (y - bounds.top) / bounds.height * dayMinutes;
  }

  function showResize(selection, end) {
    const { chip, start, timeLabel } = selection;
    chip.style.setProperty('--duration', end - start);
    chip.toggleAttribute('data-compact', end - start < 30);
    chip.toggleAttribute('data-short', end - start >= 30 && end - start < 45);
    timeLabel.textContent = `${clock(start)} – ${clock(end)}`;
  }

  function update() {
    if (drag.kind === 'move') {
      if (!drag.moved) return;
      const hit = document.elementFromPoint(drag.x, drag.y)?.closest(drag.event.allDay ? '[data-all-date]' : '[data-time-date]');
      if (!hit || !scroll.contains(hit)) { preview.remove(); drag.timing = null; return; }
      const date = hit.dataset.timeDate || hit.dataset.allDate;
      const delta = drag.event.allDay ? 0 : Math.round((drag.segmentStart + minuteAt(hit, drag.y) - drag.anchor) / step) * step - drag.segmentStart;
      drag.timing = movedEventTiming(drag.event, drag.segmentDate, date, delta);
      preview.textContent = drag.timing ? `${drag.title} · ${drag.timing.start || drag.timing.date}${drag.timing.end ? ' – ' + drag.timing.end : ''}` : '';
      if (!drag.event.allDay) {
        const start = Math.max(0, drag.segmentStart + delta);
        preview.style.setProperty('--start', start);
        preview.style.setProperty('--duration', Math.min(dayMinutes - start, drag.segmentDuration));
      }
      hit.append(preview);
      return;
    }
    const minutes = minuteAt(drag.column, drag.y);
    if (drag.chip) {
      const boundary = Math.round((drag.originalEnd + minutes - drag.anchor) / step) * step;
      drag.end = drag.moved ? Math.min(dayMinutes, Math.max(drag.minimumEnd, boundary)) : drag.originalEnd;
      showResize(drag, drag.end);
      return;
    }
    const upward = drag.moved && minutes < drag.anchor && drag.anchor > 0;
    const anchor = drag.anchor;
    const boundary = Math.round(minutes / step) * step;
    drag.start = upward ? Math.max(0, Math.min(anchor - step, boundary)) : anchor;
    drag.end = upward ? anchor :
      Math.min(dayMinutes, Math.max(anchor + step, boundary));
    if (!drag.moved) return;
    if (!preview.isConnected) drag.column.append(preview);
    preview.style.setProperty('--start', drag.start);
    preview.style.setProperty('--duration', drag.end - drag.start);
    preview.textContent = `${clock(drag.start)} – ${clock(drag.end)}`;
  }

  function autoScroll() {
    if (!scroll.isConnected) return finish(false);
    const rect = scroll.getBoundingClientRect();
    const top = rect.top + head.offsetHeight;
    const margin = 32;
    const previousTop = scroll.scrollTop;
    if (drag.kind === 'move') {
      if (drag.x < rect.left + 32) scroll.scrollLeft -= 8;
      else if (drag.x > rect.right - 32) scroll.scrollLeft += 8;
    }
    if (!drag.event?.allDay) {
      if (drag.y < top + margin) scroll.scrollTop -= 8;
      else if (drag.y > rect.bottom - margin) scroll.scrollTop += 8;
    }
    if (scroll.scrollTop === previousTop && drag.kind !== 'move') {
      frame = undefined;
      return;
    }
    update();
    frame = requestAnimationFrame(autoScroll);
  }

  function finish(commit) {
    if (!drag) return;
    const selection = drag;
    drag = null;
    cancelAnimationFrame(frame);
    frame = undefined;
    preview.remove();
    if (selection.kind === 'move') {
      selection.chip.removeAttribute('data-moving');
      scroll.classList.remove('life-time-moving');
      if (selection.moved) suppressUntil = performance.now() + 400;
      if (selection.pointer && selection.column.hasPointerCapture(selection.id)) selection.column.releasePointerCapture(selection.id);
      if (commit && selection.moved && selection.timing) moveEvent(selection.chip, selection.timing);
      return;
    }
    suppressUntil = performance.now() + 400;
    if (selection.pointer && selection.column.hasPointerCapture(selection.id)) selection.column.releasePointerCapture(selection.id);
    if (selection.chip) {
      showResize(selection, selection.originalEnd);
      selection.chip.removeAttribute('data-resizing');
      scroll.classList.remove('life-time-resizing');
      if (commit && selection.end !== selection.originalEnd) {
        const { end, endDate } = timedRange(selection.column.dataset.timeDate, selection.start, selection.end);
        resizeEvent(selection.chip, { end, endDate });
      }
    } else if (commit) {
      open(selection.slot, timedRange(selection.column.dataset.timeDate, selection.start, selection.end));
    }
  }

  function begin(slot, id, y, pointer) {
    const column = slot.parentElement;
    const anchorPosition = minuteAt(column, y);
    const anchor = Math.min(dayMinutes - step, Math.max(0, Math.floor(anchorPosition / step) * step));
    if (pointer) {
      scroll.classList.add('life-pointer-focus');
      slot.focus({ preventScroll: true });
      column.setPointerCapture(id);
    }
    drag = { column, slot, id, pointer, anchor, origin: y, y, moved: false };
    update();
  }

  function beginResize(handle, id, y) {
    const chip = handle.parentElement;
    const column = chip.parentElement;
    const { start, end, minimumEnd } = handle.dataset;
    chip.focus({ preventScroll: true });
    column.setPointerCapture(id);
    drag = { chip, column, id, pointer: true, start: Number(start), originalEnd: Number(end),
      minimumEnd: Number(minimumEnd), anchor: minuteAt(column, y), origin: y, y, moved: false,
      timeLabel: chip.querySelector('small') };
    chip.setAttribute('data-resizing', '');
    scroll.classList.add('life-time-resizing');
  }

  function beginMove(chip, event) {
    const column = chip.parentElement, data = chip.dataset;
    const value = { date: data.eventDate, endDate: data.eventEndDate, start: data.eventStart, end: data.eventEnd, allDay: data.eventAllDay === 'true' };
    chip.focus({ preventScroll: true });
    drag = { kind: 'move', chip, column, id: event.pointerId, pointer: true, event: value,
      title: chip.querySelector('strong').textContent, segmentDate: column.dataset.timeDate || column.dataset.allDate,
      segmentStart: Number(chip.style.getPropertyValue('--start')), segmentDuration: Number(chip.style.getPropertyValue('--duration')),
      anchor: value.allDay ? 0 : minuteAt(column, event.clientY), origin: event.clientY, originX: event.clientX,
      x: event.clientX, y: event.clientY, moved: false };
  }

  function move(y, x = drag.x) {
    drag.y = y;
    drag.x = x;
    drag.moved ||= Math.abs(y - drag.origin) > 4 || drag.kind === 'move' && Math.abs(x - drag.originX) > 4;
    if (drag.kind === 'move' && drag.moved) {
      if (!drag.column.hasPointerCapture(drag.id)) drag.column.setPointerCapture(drag.id);
      drag.chip.setAttribute('data-moving', ''); scroll.classList.add('life-time-moving');
    }
    update();
  }

  scroll.addEventListener('pointerdown', event => {
    if (drag || event.button !== 0 || !event.isPrimary || event.pointerType === 'touch') return;
    const slot = event.target.closest('[data-time-minute]');
    if (slot) {
      event.preventDefault();
      begin(slot, event.pointerId, event.clientY, true);
      return;
    }
    const handle = event.target.closest('[data-time-resize]');
    if (handle && resizeEvent) {
      event.preventDefault();
      beginResize(handle, event.pointerId, event.clientY);
      return;
    }
    const chip = event.target.closest('.life-time-event');
    if (chip && moveEvent) beginMove(chip, event);
  });
  scroll.addEventListener('pointermove', event => {
    if (!drag?.pointer || event.pointerId !== drag.id) return;
    move(event.clientY, event.clientX);
    if (drag.moved) frame ??= requestAnimationFrame(autoScroll);
  });
  scroll.addEventListener('pointerup', event => {
    if (!drag?.pointer || event.pointerId !== drag.id) return;
    move(event.clientY, event.clientX);
    finish(true);
  });
  scroll.addEventListener('pointerleave', () => {
    if (drag?.kind === 'move' && !drag.moved) finish(false);
  });
  for (const type of ['pointercancel', 'lostpointercapture']) scroll.addEventListener(type, event => {
    if (drag?.pointer && event.pointerId === drag.id) finish(false);
  });
  function clearTouch() {
    clearTimeout(hold);
    touch = null;
  }
  scroll.addEventListener('touchstart', event => {
    const slot = event.target.closest('[data-time-minute]');
    if (event.touches.length > 1) {
      clearTouch();
      if (drag && !drag.pointer) finish(false);
      return;
    }
    if (!slot || drag) return;
    const { identifier, clientX, clientY } = event.touches[0];
    touch = { identifier, clientX, clientY };
    hold = setTimeout(() => begin(slot, identifier, clientY, false), 320);
  }, { passive: true });
  scroll.addEventListener('touchmove', event => {
    if (!touch) return;
    const point = [...event.changedTouches].find(item => item.identifier === touch.identifier);
    if (!point) return;
    if (!drag) {
      if (Math.hypot(point.clientX - touch.clientX, point.clientY - touch.clientY) > 8) clearTouch();
      return;
    }
    event.preventDefault();
    move(point.clientY);
    if (drag.moved) frame ??= requestAnimationFrame(autoScroll);
  }, { passive: false });
  scroll.addEventListener('touchend', event => {
    if (!touch || ![...event.changedTouches].some(item => item.identifier === touch.identifier)) return;
    clearTouch();
    if (!drag || drag.pointer) return;
    event.preventDefault();
    finish(true);
  }, { passive: false });
  scroll.addEventListener('touchcancel', () => {
    clearTouch();
    if (drag && !drag.pointer) finish(false);
  });
  scroll.addEventListener('contextmenu', event => {
    if (drag && !drag.pointer) event.preventDefault();
  });
  scroll.addEventListener('keydown', event => {
    if (event.key === 'Escape' && drag) {
      event.preventDefault();
      event.stopPropagation();
      finish(false);
    }
    const slot = event.target.closest('[data-time-minute]');
    if (!slot || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    const next = event.key === 'ArrowUp' ? slot.previousElementSibling : slot.nextElementSibling;
    if (!next?.matches('[data-time-minute]')) return;
    event.preventDefault();
    slot.tabIndex = -1;
    next.tabIndex = 0;
    next.focus();
  });
  scroll.addEventListener('click', event => {
    if (event.detail !== 0 && performance.now() < suppressUntil) {
      event.preventDefault(); event.stopImmediatePropagation(); return;
    }
    if (event.pointerType !== 'touch' && event.target.closest('[data-time-resize]')) {
      event.stopPropagation();
      return;
    }
    const slot = event.target.closest('[data-time-minute]');
    if (!slot) return;
    const start = Number(slot.dataset.timeMinute);
    open(slot, timedRange(slot.parentElement.dataset.timeDate, start, start + step));
  }, true);
  return () => { document.removeEventListener('keydown', keyboardFocus, true); clearTouch(); finish(false); };
}
