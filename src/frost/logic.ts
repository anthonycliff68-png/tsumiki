// Optimistic writes for the Frost store: apply an op to the cached data at once, revert it if the write fails.
import type { FData, FGoal, FStep } from '../lib/frostMap.ts';

export type LogEntry = FGoal['log'][number];
export type Op =
  | { t: 'check'; key: string; done: boolean; prev: boolean }
  | { t: 'step'; goalId: string | null; step: FStep; prev: FStep | null } // add (prev null) or replace in place
  | { t: 'drop'; goalId: string | null; step: FStep; index: number } // off the calendar for good
  | { t: 'day'; goalId: string | null; stepId: string; n: number; copy?: FStep } // off one day (+ a one-day copy for a move)
  | { t: 'goal'; goal: FGoal; prev: FGoal | null }
  | { t: 'dropGoal'; goal: FGoal; index: number }
  | { t: 'log'; goalId: string; entry: LogEntry; prev: LogEntry[] }; // one number a day: prev = what it replaced that day

const withSteps = (d: FData, goalId: string | null, f: (steps: FStep[]) => FStep[]): FData =>
  goalId == null ? { ...d, loose: f(d.loose) } : { ...d, goals: d.goals.map((g) => (g.id === goalId ? { ...g, steps: f(g.steps) } : g)) };
const insertAt = <T,>(xs: T[], i: number, x: T) => [...xs.slice(0, i), x, ...xs.slice(i)];

export function applyOptimistic(d: FData, op: Op): FData {
  switch (op.t) {
    case 'check': return { ...d, checks: { ...d.checks, [op.key]: op.done } };
    case 'step': return withSteps(d, op.goalId, (ss) => (op.prev ? ss.map((s) => (s.id === op.prev!.id ? op.step : s)) : [...ss, op.step]));
    case 'drop': return withSteps(d, op.goalId, (ss) => ss.filter((s) => s.id !== op.step.id));
    case 'day': return withSteps(d, op.goalId, (ss) => [
      ...ss.map((s) => (s.id === op.stepId ? { ...s, skip: [...(s.skip ?? []), op.n] } : s)).filter((s) => !op.copy || s.id !== op.copy.id),
      ...(op.copy ? [op.copy] : []),
    ]);
    case 'goal': return { ...d, goals: op.prev ? d.goals.map((g) => (g.id === op.prev!.id ? op.goal : g)) : [op.goal, ...d.goals] };
    case 'dropGoal': return { ...d, goals: d.goals.filter((g) => g.id !== op.goal.id) };
    case 'log': return { ...d, goals: d.goals.map((g) => (g.id === op.goalId ? { ...g, log: [op.entry, ...g.log.filter((l) => l.day !== op.entry.day)] } : g)) };
  }
}

export function revert(d: FData, op: Op): FData {
  switch (op.t) {
    case 'check': return { ...d, checks: { ...d.checks, [op.key]: op.prev } };
    case 'step': return withSteps(d, op.goalId, (ss) => (op.prev ? ss.map((s) => (s.id === op.step.id ? op.prev! : s)) : ss.filter((s) => s.id !== op.step.id)));
    case 'drop': return withSteps(d, op.goalId, (ss) => insertAt(ss, op.index, op.step));
    case 'day': return withSteps(d, op.goalId, (ss) => ss
      .filter((s) => !op.copy || s.id !== op.copy.id)
      .map((s) => {
        if (s.id !== op.stepId) return s;
        const skip = (s.skip ?? []).filter((x) => x !== op.n);
        const { skip: _, ...rest } = s;
        return skip.length ? { ...rest, skip } : rest;
      }));
    case 'goal': return { ...d, goals: op.prev ? d.goals.map((g) => (g.id === op.goal.id ? op.prev! : g)) : d.goals.filter((g) => g.id !== op.goal.id) };
    case 'dropGoal': return { ...d, goals: insertAt(d.goals, op.index, op.goal) };
    case 'log': return { ...d, goals: d.goals.map((g) => (g.id === op.goalId ? { ...g, log: [...op.prev, ...g.log.filter((l) => l !== op.entry)] } : g)) };
  }
}

/** Undo history: one step back. A write that failed is reverted and can't be undone again. */
export type Hist = { data: FData; last: Op | null };
export const doOp = (h: Hist, op: Op): Hist => ({ data: applyOptimistic(h.data, op), last: op });
export const failOp = (h: Hist, op: Op): Hist => ({ data: revert(h.data, op), last: h.last === op ? null : h.last });
export const undoOp = (h: Hist): Hist => (h.last ? { data: revert(h.data, h.last), last: null } : h);
