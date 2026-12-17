import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { applyOptimistic, doOp, failOp, type Op, revert, undoOp } from '../frost/logic.ts';
import type { FData, FStep } from './frostMap.ts';

const step = (id: string): FStep => ({ id, ref: { kind: 'schedule', id, habitId: 'h' }, name: id, type: 'habit', days: [1, 1, 1, 1, 1, 1, 1], when: 'time', at: '7:00 am', len: '30m', on: true, freq: 0, every: 'week', dom: 1 });
const start: FData = { goals: [], loose: [step('a'), step('b')], checks: {} };

describe('optimistic ops', () => {
  it('toggle then revert gives the start back', () => {
    const op: Op = { t: 'check', key: '100|a', done: true, prev: false };
    assert.deepEqual(revert(applyOptimistic(start, op), op).loose, start.loose);
    assert.equal(revert(applyOptimistic(start, op), op).checks['100|a'], false);
  });
  it('a failed write then Undo does not revert twice', () => {
    const op: Op = { t: 'check', key: '100|a', done: true, prev: false };
    const h = undoOp(failOp(doOp({ data: start, last: null }, op), op));
    assert.equal(h.data.checks['100|a'], false);
    assert.equal(h.last, null);
  });
  it('moving a repeating habit skips that day and adds a one-day copy', () => {
    const copy = { ...step('a'), id: 'a@100', only: 100, at: '9:00 pm' };
    const op: Op = { t: 'day', goalId: null, stepId: 'a', n: 100, copy };
    const d = applyOptimistic(start, op);
    assert.deepEqual(d.loose.find((s) => s.id === 'a')?.skip, [100]);
    assert.equal(d.loose.find((s) => s.id === 'a@100')?.only, 100);
    assert.deepEqual(revert(d, op).loose, start.loose);
  });
});
