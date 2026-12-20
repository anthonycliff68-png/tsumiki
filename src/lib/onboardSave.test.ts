import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { dayNum } from './frostDays.ts';
import { planToWrites, reviveDraft, spreadParts } from './onboardSave.ts';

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

  it('a monthly habit with no set time keeps its day of the month', () => {
    const w = planToWrites({ goals: [], loose: [step('Save $300', 'habit', { every: 'month', dom: 15, when: 'Anytime' })], notes: [] }, 'me', today, ids);
    assert.deepEqual([w.schedules[0].day_of_month, w.schedules[0].mode, w.schedules[0].days_of_week], [15, 'any', [0, 1, 2, 3, 4, 5, 6]]);
  });

  it('dump notes become notes', () => {
    const w = planToWrites({ goals: [], loose: [], notes: [{ title: 'Gift ideas for Sam', parts: [{ h: '', b: 'gift ideas for Sam' }] }] }, 'me', today, ids);
    assert.equal(w.notes[0].title, 'Gift ideas for Sam');
    assert.equal(w.notes[0].body, 'gift ideas for Sam');
  });

  it('smaller parts land on their to-do, in order and not done', () => {
    const subs = [{ id: 'a', name: 'Compare prices', done: true }, { id: 'b', name: 'Pay', done: false }];
    const w = planToWrites({ goals: [{ name: 'Plan a trip', kind: 'Finish', color: 1, steps: [step('Book flights', 'todo', { date: today, subs }), step('Pack', 'todo', { date: today })] }], loose: [], notes: [] }, 'me', today, ids);
    assert.deepEqual(w.steps.map((x) => [x.todo_id, x.title, x.position, x.done_on, x.user_id]), [[w.todos[0].id, 'Compare prices', 0, null, 'me'], [w.todos[0].id, 'Pay', 1, null, 'me']]);
    assert.equal(new Set(w.steps.map((x) => x.id)).size, 2);
  });
});

describe('spreadParts', () => {
  it('a part with its own day becomes a to-do that says what it belongs to; the rest stay', () => {
    const s = step('Book flights', 'todo', { date: today + 3, subs: [{ id: 'a', name: 'Compare prices', done: false, date: today, at: '9:00 am' }, { id: 'b', name: 'Pay', done: false }] });
    const [whole, part, ...rest] = spreadParts(s);
    assert.equal(rest.length, 0);
    assert.deepEqual(whole.subs!.map((p) => p.name), ['Pay']);
    assert.deepEqual([part.name, part.date, part.at, part.note, part.subs], ['Compare prices', today, '9:00 am', 'Part of Book flights', undefined]);
    const w = planToWrites({ goals: [], loose: spreadParts(s), notes: [] }, 'me', today, ids);
    assert.deepEqual([w.todos.length, w.steps.length, w.todos[1].note], [2, 1, 'Part of Book flights']);
  });
  it('a part can have a day and no set time while its to-do has one', () => {
    const [, part] = spreadParts(step('Book flights', 'todo', { date: today, subs: [{ id: 'a', name: 'Pay', done: false, date: today + 1, at: '6:00 pm', when: 'Anytime' }] }));
    assert.equal(part.when, 'Anytime');
  });
  it('a to-do without any stays as it is', () => {
    const s = step('Pack', 'todo', { date: today });
    assert.deepEqual(spreadParts(s), [s]);
  });
});

describe('reviveDraft', () => {
  it('brings back the date and moves days that went by to today', () => {
    const goal = { name: 'Plan a trip', kind: 'Finish', color: 1, by: new Date(2027, 1, 7), steps: [step('Old', 'todo', { date: today - 2 }), step('Later', 'todo', { date: today + 2 }), step('Habit', 'habit')] };
    const d = reviveDraft(JSON.stringify({ page: 'when', mode: 'project', goal, placed: ['Old'], dump: '', sorted: null }), today)!;
    assert.equal(d.goal!.by!.getFullYear(), 2027);
    assert.deepEqual(d.goal!.steps.map((s) => s.date), [today, today + 2, undefined]);
  });
  it('nothing or nonsense starts over', () => {
    for (const raw of [null, '', '{', '3', '{"page":"when","goal":{}}']) assert.equal(reviveDraft(raw, today), null);
  });
});
