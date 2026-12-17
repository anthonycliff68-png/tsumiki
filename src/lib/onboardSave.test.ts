import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { dayNum } from './frostDays.ts';
import { planToWrites } from './onboardSave.ts';

const today = dayNum('2026-12-17'); // a Thursday
const D = (...on: number[]) => [0, 1, 2, 3, 4, 5, 6].map((i) => (on.includes(i) ? 1 : 0));
const step = (name: string, type: 'habit' | 'todo', over = {}) => ({
  id: name, name, type, days: D(), when: 'time' as const, at: '6:00 pm', len: '30m', on: true as const, freq: 0, every: 'week' as const, dom: 0, ...over,
});
let k = 0;
const ids = () => `id-${++k}`;

describe('planToWrites', () => {
  it('a project with 3 to-dos is 1 finish goal and 3 to-dos on it', () => {
    const w = planToWrites({
      goals: [{ name: 'Plan a trip', kind: 'Finish', color: 1, steps: [step('Book flights', 'todo', { date: today + 1 }), step('Pick a hotel', 'todo', { date: today + 3 }), step('Pack', 'todo', { date: today + 5 })] }],
      loose: [], notes: [],
    }, 'me', today, ids);
    assert.equal(w.goals.length, 1);
    assert.equal(w.goals[0].kind, 'finish');
    assert.equal(w.todos.length, 3);
    assert.ok(w.todos.every((t) => t.goal_id === w.goals[0].id && t.user_id === 'me'));
    assert.equal(w.todos[0].day, '2026-12-18');
    assert.equal(new Set(w.todos.map((t) => t.id)).size, 3);
  });

  it('a habit every day gets all 7 days, with its own habit row', () => {
    const w = planToWrites({ goals: [{ name: 'Read more', kind: 'Keep up', color: 4, often: 7, steps: [step('Read 10 pages', 'habit', { days: D(0, 1, 2, 3, 4, 5, 6), from: today })] }], loose: [], notes: [] }, 'me', today, ids);
    assert.deepEqual(w.schedules[0].days_of_week, [1, 2, 3, 4, 5, 6, 0]);
    assert.equal(w.schedules[0].habit_id, w.habits[0].id);
    assert.equal(w.schedules[0].goal_id, w.goals[0].id);
    assert.equal(w.schedules[0].starts_on, '2026-12-17');
    assert.equal(w.habits[0].owner_id, 'me');
  });

  it('a "No set day" to-do is unscheduled, filed under today', () => {
    const w = planToWrites({ goals: [], loose: [step('Call the dentist', 'todo', { when: 'Anytime' })], notes: [] }, 'me', today, ids);
    assert.equal(w.todos[0].unscheduled, true);
    assert.equal(w.todos[0].day, '2026-12-17');
    assert.equal(w.todos[0].goal_id, null);
  });

  it('dump notes become notes', () => {
    const w = planToWrites({ goals: [], loose: [], notes: [{ title: 'Gift ideas for Sam', parts: [{ h: '', b: 'gift ideas for Sam' }] }] }, 'me', today, ids);
    assert.equal(w.notes[0].title, 'Gift ideas for Sam');
    assert.equal(w.notes[0].body, 'gift ideas for Sam');
  });
});
