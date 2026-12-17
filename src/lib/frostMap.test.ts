import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { dayNum, todayNum } from './frostDays.ts';
import { type FrostRows, nearestColor, stepWrite, toFrost } from './frostMap.ts';

const ME = 'me', T = '2026-12-01T00:00:00Z';
const habit = (id: string, over = {}) => ({ id, owner_id: ME, name: id, color: '#5177B8', crew_id: null, archived_at: null, created_at: T, ...over }) as any;
const sched = (id: string, habit_id: string, over = {}) => ({
  id, habit_id, user_id: ME, mode: 'any', at_time: null, anchor_id: null, days_of_week: [0, 1, 2, 3, 4, 5, 6], duration_minutes: null,
  emoji: null, note: null, created_at: T, goal_id: null, starts_on: null, ends_on: null, per_week: null, day_of_month: null, ...over,
}) as any;
const todo = (id: string, over = {}) => ({
  id, user_id: ME, title: id, day: '2026-12-08', done_on: null, moment_mode: 'any', anchor_id: null, at_time: null, color: null,
  note: null, emoji: null, duration_minutes: null, created_at: T, goal_id: null, unscheduled: false, ...over,
}) as any;
const rows = (over: Partial<FrostRows>): FrostRows => ({ goals: [], goalLogs: [], habits: [], schedules: [], skips: [], moves: [], todos: [], todoSteps: [], checkins: [], ...over });
const anchors = [{ id: 'dinner', usual_time: '19:00:00' }];

describe('toFrost', () => {
  const data = toFrost(rows({
    goals: [{ id: 'g1', user_id: ME, name: 'Get stronger', kind: 'keep_up', color: 3, by_date: null, until_date: null, often: 3, start_num: null, target_num: null, unit: null, plan_next: true, position: 0, archived_at: null, created_at: T } as any],
    habits: [habit('h1'), habit('crew', { owner_id: 'someone', crew_id: 'c1' }), habit('h3'), habit('h4')],
    schedules: [
      sched('am', 'h1', { mode: 'at', at_time: '07:00:00', days_of_week: [1, 3] }),
      sched('pm', 'h1', { mode: 'after', anchor_id: 'dinner' }),
      sched('cs', 'crew', { goal_id: 'g1' }),
      sched('wk', 'h3', { per_week: 3 }),
      sched('mo', 'h4', { day_of_month: -1 }),
    ],
    todos: [todo('loose', { unscheduled: true }), todo('subs'), todo('done', { done_on: '2026-12-08' })],
    todoSteps: [
      { id: 's2', todo_id: 'subs', user_id: ME, title: 'Second', position: 1, done_on: null, created_at: T },
      { id: 's1', todo_id: 'subs', user_id: ME, title: 'First', position: 0, done_on: '2026-12-08', created_at: T },
    ],
    checkins: [{ id: 'c', habit_id: 'h1', user_id: ME, local_date: '2026-12-08', created_at: T }],
  }), anchors);
  const step = (id: string) => [...data.loose, ...data.goals.flatMap((g) => g.steps)].find((s) => s.id === id)!;

  it('maps a habit with two schedules to two rows, each at its own time', () => {
    const am = step('am'), pm = step('pm');
    assert.equal(am.when, 'time');
    assert.equal(am.at, '7:00 am');
    assert.deepEqual(am.days, [1, 0, 1, 0, 0, 0, 0]); // Mon, Wed
    assert.equal(pm.when, 'Evening');
    assert.equal(pm.at, '7:00 pm');
  });
  it('puts a crew habit linked to a goal in that goal', () => {
    assert.deepEqual(data.goals[0]!.steps.map((s) => s.id), ['cs']);
    assert.equal(data.goals[0]!.kind, 'Keep up');
  });
  it('maps own-pace to-dos, subtasks and check-ins', () => {
    assert.equal(step('loose').date, undefined);
    assert.deepEqual(step('loose').days, [0, 0, 0, 0, 0, 0, 0]);
    assert.deepEqual(step('subs').subs, [{ id: 's1', name: 'First', done: true }, { id: 's2', name: 'Second', done: false }]);
    const n = dayNum('2026-12-08');
    assert.equal(data.checks[`${n}|am`], true);
    assert.equal(data.checks[`${n}|done`], true);
  });
  it('rolls an open loose to-do to today, keeps a done one on its done day and a goal step on its day', () => {
    const d = toFrost(rows({
      goals: [{ id: 'g1', user_id: ME, name: 'G', kind: 'keep_up', color: 3, by_date: null, until_date: null, often: 3, start_num: null, target_num: null, unit: null, plan_next: false, position: 0, archived_at: null, created_at: T } as any],
      todos: [todo('open', { day: '2026-12-01' }), todo('shut', { day: '2026-12-01', done_on: '2026-12-08' }), todo('gs', { day: '2026-12-01', goal_id: 'g1' })],
    }), anchors);
    const all = [...d.loose, ...d.goals.flatMap((g) => g.steps)];
    const at = (id: string) => all.find((s) => s.id === id)!.date;
    assert.equal(at('open'), todayNum('UTC'));
    assert.equal(at('shut'), dayNum('2026-12-08'));
    assert.equal(at('gs'), dayNum('2026-12-01'));
  });
  it('maps x a week and monthly', () => {
    assert.equal(step('wk').freq, 3);
    assert.equal(step('mo').every, 'month');
    assert.equal(step('mo').dom, 'last');
  });
});

describe('stepWrite', () => {
  it('round-trips days and the evening anchor', () => {
    const data = toFrost(rows({ habits: [habit('h1')], schedules: [sched('pm', 'h1', { mode: 'after', anchor_id: 'dinner', days_of_week: [0, 6] })] }), anchors);
    const w = stepWrite(data.loose[0]!, null, ME, anchors);
    assert.equal(w.schedule?.mode, 'after');
    assert.equal(w.schedule?.anchor_id, 'dinner');
    assert.deepEqual(w.schedule?.days_of_week, [6, 0]);
  });
});

describe('nearestColor', () => {
  it('an old schedule with no start begins on the local day it was made', () => {
    // 11 pm Dec 16 in New York is already Dec 17 in UTC
    const r = rows({ habits: [habit('h1')], schedules: [sched('s1', 'h1', { created_at: '2026-12-17T04:00:00Z' }), sched('s2', 'h1', { starts_on: '2026-12-10' })] });
    const steps = toFrost(r, [], 'America/New_York').loose;
    assert.equal(steps.find((s) => s.id === 's1')!.from, dayNum('2026-12-16'));
    assert.equal(steps.find((s) => s.id === 's2')!.from, dayNum('2026-12-10'));
  });
  it('finds the closest Frost colour', () => {
    assert.equal(nearestColor('#5177B8'), 0);
    assert.equal(nearestColor(null), undefined);
  });
});
