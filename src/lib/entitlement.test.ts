/**
 * The paywall rules. These decide whether someone can open the app at all,
 * so every branch is worth a test — including the ones that only fire on a
 * device with a wrong clock.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  countsAsDue,
  decideAccess,
  expiryToMirror,
  FREE_BEFORE,
  GRANDFATHERED_BEFORE,
  hasAccess,
  mustSubscribe,
  TRIAL_DAYS,
} from './entitlement.ts';

/**
 * An account made after the cutoff, so the trial rules actually apply.
 * If GRANDFATHERED_BEFORE moves, this has to move with it — which is what
 * these tests will tell you, loudly, the moment it does not.
 */
const AFTER = '2027-11-15T09:00:00.000Z';
const at = (iso: string) => new Date(iso);

/**
 * Days and minutes measured from the moment the account was made, rather than
 * written out as dates. TRIAL_DAYS is meant to be tuned — it went from 7 to 3
 * the first time anyone thought about pricing — and a test that hardcodes
 * "2027-11-21" fails for that change without saying anything true about the
 * rule it is supposed to be guarding.
 */
const after = (days: number, minutes = 0) =>
  new Date(Date.parse(AFTER) + days * 86_400_000 + minutes * 60_000);

describe('paying', () => {
  it('beats everything else, so a new subscriber is never called a trialist', () => {
    assert.deepEqual(
      decideAccess({ accountCreatedAt: AFTER, subscribed: true, now: at('2027-11-30T09:00:00.000Z') }),
      { state: 'subscribed' },
    );
  });

  it('rescues someone whose trial has already run out', () => {
    const a = decideAccess({ accountCreatedAt: AFTER, subscribed: true, now: at('2027-12-25T09:00:00.000Z') });
    assert.equal(a.state, 'subscribed');
    assert.equal(hasAccess(a), true);
  });
});

describe('the people who were here first', () => {
  it('keeps the app for an account made before the paywall', () => {
    const a = decideAccess({
      accountCreatedAt: '2026-09-25T09:00:00.000Z',
      subscribed: false,
      now: at('2027-06-01T09:00:00.000Z'),
    });
    assert.deepEqual(a, { state: 'grandfathered' });
  });

  it('does not extend that to someone who arrived a second after the cutoff', () => {
    const justAfter = new Date(Date.parse(GRANDFATHERED_BEFORE) + 1000).toISOString();
    const a = decideAccess({
      accountCreatedAt: justAfter,
      trialStartedAt: justAfter,
      subscribed: false,
      now: at(justAfter),
    });
    assert.equal(a.state, 'trial');
  });

  it('treats the cutoff itself as too late, so the boundary is not ambiguous', () => {
    const a = decideAccess({
      accountCreatedAt: GRANDFATHERED_BEFORE,
      trialStartedAt: GRANDFATHERED_BEFORE,
      subscribed: false,
      now: at(GRANDFATHERED_BEFORE),
    });
    assert.equal(a.state, 'trial');
  });
});

describe('the trial clock', () => {
  it('gives the full run on the day someone signs up', () => {
    assert.deepEqual(decideAccess({ accountCreatedAt: AFTER, trialStartedAt: AFTER, subscribed: false, now: at(AFTER) }), {
      state: 'trial',
      daysLeft: TRIAL_DAYS,
    });
  });

  it('counts down a day at a time', () => {
    const a = decideAccess({ accountCreatedAt: AFTER, trialStartedAt: AFTER, subscribed: false, now: after(TRIAL_DAYS - 1) });
    assert.deepEqual(a, { state: 'trial', daysLeft: 1 });
  });

  it('still has a day left with minutes to spare on the last day', () => {
    const a = decideAccess({ accountCreatedAt: AFTER, trialStartedAt: AFTER, subscribed: false, now: after(TRIAL_DAYS, -1) });
    assert.deepEqual(a, { state: 'trial', daysLeft: 1 });
  });

  it('locks the moment the last day is up, not a day later', () => {
    const a = decideAccess({ accountCreatedAt: AFTER, trialStartedAt: AFTER, subscribed: false, now: after(TRIAL_DAYS) });
    assert.deepEqual(a, { state: 'locked' });
  });

  it('starts from an explicit trial start when one is given', () => {
    // Started two days after the account was made, so two days of the clock
    // are still untouched when the account's own would have been nearly spent.
    const a = decideAccess({
      accountCreatedAt: AFTER,
      trialStartedAt: after(2).toISOString(),
      subscribed: false,
      now: after(TRIAL_DAYS),
    });
    assert.deepEqual(a, { state: 'trial', daysLeft: 2 });
  });
});

describe('who is granted free days at all', () => {
  // The change that removed the double clock. A new account used to be handed
  // three days by us and then hard-locked with no card on file; now the free
  // days are Apple's introductory offer, bought up front.
  it('locks a new account that was never granted days of ours', () => {
    const a = decideAccess({ accountCreatedAt: AFTER, trialStartedAt: null, subscribed: false, now: at(AFTER) });
    assert.deepEqual(a, { state: 'locked' });
  });

  it('leaves a trial that was already running alone', () => {
    const a = decideAccess({
      accountCreatedAt: AFTER,
      trialStartedAt: AFTER,
      subscribed: false,
      now: after(1),
    });
    assert.deepEqual(a, { state: 'trial', daysLeft: 2 });
  });

  // Paying and grandfathering both sit above this rule, so neither can be
  // locked out by it.
  it('does not lock somebody who is paying', () => {
    const a = decideAccess({ accountCreatedAt: AFTER, trialStartedAt: null, subscribed: true, now: at(AFTER) });
    assert.deepEqual(a, { state: 'subscribed' });
  });

  it('does not lock somebody grandfathered in', () => {
    const a = decideAccess({
      accountCreatedAt: '2026-09-25T09:00:00.000Z',
      trialStartedAt: null,
      subscribed: false,
      now: at(AFTER),
    });
    assert.deepEqual(a, { state: 'grandfathered' });
  });
});

describe('clocks and data that cannot be trusted', () => {
  it('lets someone in rather than out when the created date is unreadable', () => {
    const a = decideAccess({ accountCreatedAt: 'not a date', subscribed: false });
    assert.deepEqual(a, { state: 'trial', daysLeft: TRIAL_DAYS });
  });

  it('falls back to the account date when the trial start is rubbish', () => {
    const a = decideAccess({
      accountCreatedAt: AFTER,
      trialStartedAt: 'nonsense',
      subscribed: false,
      now: at(AFTER),
    });
    assert.deepEqual(a, { state: 'trial', daysLeft: TRIAL_DAYS });
  });

  it('does not punish a device whose clock is set in the past', () => {
    const a = decideAccess({ accountCreatedAt: AFTER, trialStartedAt: AFTER, subscribed: false, now: at('2027-11-10T09:00:00.000Z') });
    assert.deepEqual(a, { state: 'trial', daysLeft: TRIAL_DAYS });
  });
});

describe('what a lapsed member does to their crew', () => {
  it('stops owing the crew a check-in once locked out', () => {
    const locked = decideAccess({ accountCreatedAt: AFTER, trialStartedAt: AFTER, subscribed: false, now: at('2027-11-30T09:00:00.000Z') });
    assert.equal(locked.state, 'locked');
    assert.equal(countsAsDue(locked), false);
  });

  it('still owes it on every state that can open the app', () => {
    for (const a of [
      { state: 'subscribed' } as const,
      { state: 'grandfathered' } as const,
      { state: 'trial', daysLeft: 3 } as const,
    ]) {
      assert.equal(countsAsDue(a), true, a.state);
    }
  });
});

/**
 * What the nightly job is told about a subscription.
 *
 * The lifetime case is the one that matters. RevenueCat reports a granted
 * entitlement with no expirationDate, which is the same null it reports for no
 * entitlement at all, and the job reads that null as locked out — which stops
 * the person counting as due and leaves their crew's streak alive on days
 * nobody turned up.
 */
describe('what the server is told about a subscription', () => {
  it('writes nothing when there is no entitlement', () => {
    assert.equal(expiryToMirror(undefined), null);
  });

  it('passes a real expiry straight through', () => {
    assert.equal(
      expiryToMirror({ expirationDate: '2027-01-01T00:00:00.000Z' }),
      '2027-01-01T00:00:00.000Z',
    );
  });

  it('turns a lifetime grant into a date rather than a null', () => {
    const mirrored = expiryToMirror({ expirationDate: null });
    assert.notEqual(mirrored, null);
    assert.ok(Date.parse(mirrored as string) > Date.now());
  });

  it('treats a missing expirationDate the same as an explicit null', () => {
    assert.equal(expiryToMirror({}), expiryToMirror({ expirationDate: null }));
  });

  it('is read as not locked by the rule it is written for', () => {
    // The point of the whole helper: whatever it writes must survive the
    // round trip through the Edge Function's comparison against now().
    const mirrored = expiryToMirror({ expirationDate: null }) as string;
    assert.ok(Date.parse(mirrored) > Date.now());
  });
});

describe('no Free for new accounts', () => {
  const before = new Date(Date.parse(FREE_BEFORE) - 1000).toISOString();

  it('walls off an account made at the cutoff with no Pro', () => {
    assert.equal(mustSubscribe({ state: 'locked' }, FREE_BEFORE), true);
  });

  it('leaves Free to an account made a second before it', () => {
    assert.equal(mustSubscribe({ state: 'locked' }, before), false);
  });

  it('never walls off anyone with Pro', () => {
    for (const a of [{ state: 'subscribed' }, { state: 'grandfathered' }, { state: 'trial', daysLeft: 1 }] as const) {
      assert.equal(mustSubscribe(a, FREE_BEFORE), false);
    }
  });

  it('lets them in when the date will not parse', () => {
    assert.equal(mustSubscribe({ state: 'locked' }, 'not a date'), false);
  });
});
