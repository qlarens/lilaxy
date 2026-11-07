import test from 'node:test';
import assert from 'node:assert/strict';
import { seed, loadState, validateState } from '../dist/model.js';
import { orderedProjects, moveProject, setProjectPinned } from '../dist/project-order.js';
import { movedEventTiming, calendarTimeGrid } from '../dist/calendar-grid.js';
import { textPalette } from '../dist/color-palette.js';
import { renderColoredText, parseColoredText, serializeColoredText } from '../dist/text-colors.js';

test('project pins and independent group order persist without changing content or selection', () => {
  const state = seed(), original = structuredClone(state);
  const third = { ...structuredClone(state.projects[0]), id: 'third', name: 'Third' };
  state.projects.push(third);
  const [a, b, c] = state.projects;
  assert.ok(moveProject(state, c.id, a.id));
  assert.ok(setProjectPinned(state, b.id, true));
  assert.ok(setProjectPinned(state, a.id, true));
  assert.deepEqual(orderedProjects(state).map(p => p.id), [b.id, a.id, c.id]);
  assert.ok(moveProject(state, a.id, b.id));
  assert.deepEqual(orderedProjects(state).map(p => p.id), [a.id, b.id, c.id]);
  const before = JSON.stringify(state);
  assert.equal(moveProject(state, c.id, a.id), false);
  assert.equal(moveProject(state, 'missing', null), false);
  assert.equal(JSON.stringify(state), before);
  assert.equal(state.activeProject, original.activeProject);
  assert.deepEqual(a.nodes, original.projects[0].nodes);
  assert.ok(validateState(state));
  assert.deepEqual(loadState({ getItem: () => JSON.stringify(state) }).state, state);
  assert.ok(setProjectPinned(state, a.id, false));
  assert.deepEqual(orderedProjects(state).map(p => p.id), [b.id, a.id, c.id]);
  state.projects[0].pinned = 'yes';
  assert.equal(validateState(state), false);
});

test('moving any segment preserves duration across midnight, month ends and DST', () => {
  const event = { date: '2026-10-24', endDate: '2026-10-25', start: '23:30', end: '02:15', allDay: false };
  assert.deepEqual(movedEventTiming(event, '2026-10-25', '2026-10-31', 45),
    { date: '2026-10-31', endDate: '2026-10-31', start: '00:15', end: '03:00' });
  assert.deepEqual(movedEventTiming(event, '2026-10-24', '2026-10-31'),
    { date: '2026-10-31', endDate: '2026-11-01', start: '23:30', end: '02:15' });
  assert.deepEqual(movedEventTiming(event, '2026-10-24', '2026-10-23', -60),
    { date: '2026-10-23', endDate: '2026-10-24', start: '22:30', end: '01:15' });
  assert.deepEqual(movedEventTiming({ ...event, allDay: true }, '2026-10-24', '2026-10-31'),
    { date: '2026-10-31', endDate: '2026-11-01' });
  assert.equal(movedEventTiming({ ...event, date: '0001-01-01' }, '2026-10-24', '2026-10-23'), null);
});

test('week headings are informational and never open day view', () => {
  const html = calendarTimeGrid([], ['2026-11-02', '2026-11-03'], '', '', date => date, key => key);
  assert.doesNotMatch(html, /data-life="calendar-day"/);
  assert.doesNotMatch(html, /<button[^>]*life-time-date/);
});

const luminance = hex => {
  const rgb = hex.slice(1).match(/../g).map(v => parseInt(v, 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722;
};
const contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + .05) / (Math.min(luminance(a), luminance(b)) + .05);

test('every palette text/highlight pair remains legible in either theme and stored hex is portable', () => {
  for (const ink of textPalette) {
    for (const fill of textPalette) {
      assert.ok(contrast(ink.ink, fill.fill) >= 4.5, `light: ${ink.key}/${fill.key}`);
      assert.ok(contrast(ink.light, fill.dark) >= 4.5, `dark: ${ink.key}/${fill.key}`);
    }
    const value = `<span style="color:${ink.ink};background-color:${ink.fill};">Sample</span>`;
    assert.equal(serializeColoredText(parseColoredText(value)), value);
    assert.match(renderColoredText(value), /var\(--md-ink-/);
    assert.match(renderColoredText(value), /var\(--md-fill-/);
  }
});
