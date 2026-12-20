// The plan built in onboarding -> the rows to insert once Start trial succeeds. Pure, so it can be tested.
import type { TablesInsert } from './database.types.ts';
import { localDate } from './frostDays.ts';
import { type FGoal, type FStep, type FSub, type When, goalRow, newId, stepWrite } from './frostMap.ts';
import { partsToBody, type NotePart } from './notes.ts';

/** A part can have its own day and time; without one it goes with its to-do. */
export type ObSub = FSub & { date?: number; at?: string; when?: When };
export type ObStep = Omit<FStep, 'ref' | 'subs'> & { subs?: ObSub[] };
export type ObGoal = Omit<FGoal, 'id' | 'planNext' | 'log' | 'steps'> & { steps: ObStep[] };
export type ObPlan = { goals: ObGoal[]; loose: ObStep[]; notes: { title: string; parts: NotePart[] }[] };
export type PlanWrites = {
  goals: TablesInsert<'goals'>[];
  habits: TablesInsert<'habits'>[];
  schedules: TablesInsert<'habit_schedules'>[];
  todos: TablesInsert<'todos'>[];
  steps: TablesInsert<'todo_steps'>[];
  notes: TablesInsert<'notes'>[];
};

// ponytail: todo_steps has no day or time, so a part with its own becomes a to-do of its own in the same goal.
// Give todo_steps those columns if parts should stay tucked under their to-do.
export function spreadParts(s: ObStep): ObStep[] {
  const own = s.subs?.filter((p) => p.date != null) ?? [];
  if (!own.length) return [s];
  return [{ ...s, subs: s.subs!.filter((p) => p.date == null) }, ...own.map((p) => ({ ...s, id: `${s.id}-${p.id}`, name: p.name, date: p.date, at: p.at ?? s.at, when: p.when ?? s.when, subs: undefined, note: `Part of ${s.name}` }))];
}

export function planToWrites(plan: ObPlan, userId: string, today: number, id: () => string = newId): PlanWrites {
  const w: PlanWrites = { goals: [], habits: [], schedules: [], todos: [], steps: [], notes: [] };
  const add = (s: ObStep, goalId: string | null) => {
    const x = stepWrite({ ...s, ref: { kind: s.type === 'todo' ? 'todo' : 'schedule', id: '' } }, goalId, userId);
    if (x.todo) {
      const todoId = id();
      w.todos.push({ ...x.todo, id: todoId, user_id: userId, title: x.todo.title!, day: x.todo.day ?? localDate(today) });
      for (const p of x.steps ?? []) w.steps.push({ ...p, id: id(), todo_id: todoId, done_on: null });
      return;
    }
    const habitId = id();
    w.habits.push({ id: habitId, owner_id: userId, name: x.habit!.name!, color: x.habit!.color ?? '#9AA0AC' });
    w.schedules.push({ ...x.schedule, mode: x.schedule!.mode!, id: id(), habit_id: habitId, user_id: userId });
  };
  plan.goals.forEach((g, position) => {
    const goalId = id();
    w.goals.push(goalRow(userId, { ...g, id: goalId, planNext: false }, position));
    g.steps.forEach((s) => add(s, goalId));
  });
  plan.loose.forEach((s) => add(s, null));
  for (const n of plan.notes) w.notes.push({ id: id(), user_id: userId, title: n.title, body: partsToBody(n.parts) });
  return w;
}

/** What's on the phone between the first screen and Start trial: the onboarding answers so far. */
export type Draft = { page: string; mode: 'goal' | 'project'; goal: ObGoal | null; placed: string[]; dump: string; sorted: { step: ObStep | null }[] | null; asNote?: boolean; head?: string };

/** Back from storage. Anything unreadable starts over; a to-do whose day has gone by moves to today. */
export function reviveDraft(raw: string | null, today: number): Draft | null {
  try {
    const d = JSON.parse(raw ?? 'null') as Draft | null;
    if (!d || typeof d.page !== 'string' || (d.goal && !Array.isArray(d.goal.steps))) return null;
    const late = <S extends { date?: number }>(s: S): S => (s.date != null && s.date < today ? { ...s, date: today } : s);
    const now = (s: ObStep): ObStep => (s.type === 'todo' ? { ...late(s), ...(s.subs ? { subs: s.subs.map(late) } : {}) } : s);
    const goal = d.goal && { ...d.goal, ...(d.goal.by ? { by: new Date(d.goal.by) } : {}), steps: d.goal.steps.map(now) };
    return { ...d, goal, placed: d.placed ?? [], dump: d.dump ?? '', sorted: d.sorted?.map((x) => (x.step ? { ...x, step: now(x.step) } : x)) ?? null };
  } catch {
    return null;
  }
}
