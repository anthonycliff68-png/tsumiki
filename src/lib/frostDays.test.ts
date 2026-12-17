import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { dayNum, fromDbDay, localDate, todayNum, toDbDay, wd } from './frostDays.ts';

describe('frost day numbers', () => {
  it('starts at the epoch Monday', () => assert.equal(dayNum('2020-01-06'), 0));
  it('round-trips a date', () => assert.equal(localDate(dayNum('2026-12-08')), '2026-12-08'));
  it('knows Monday', () => assert.equal(wd(dayNum('2026-12-07')), 0));
  it('uses the local date behind UTC', () =>
    assert.equal(todayNum('America/Los_Angeles', new Date('2026-12-09T06:30:00Z')), dayNum('2026-12-08')));
  it('ignores a clock change', () => assert.equal(dayNum('2026-03-09') - dayNum('2026-03-07'), 2));
  it('maps weekdays both ways', () => {
    assert.equal(toDbDay(0), 1); // Mon
    assert.equal(toDbDay(6), 0); // Sun
    for (let i = 0; i < 7; i++) assert.equal(fromDbDay(toDbDay(i)), i);
  });
});
