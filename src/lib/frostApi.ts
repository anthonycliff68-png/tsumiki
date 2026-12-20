// Frost reads and writes. Plain async; each write throws on error so the store can revert.
import { localDate } from '@/lib/frostDays';
import { type Anchor, type FGoal, type FrostRows, type FStep, fromAt, goalRow, stepWrite } from '@/lib/frostMap';
import type { PlanWrites } from '@/lib/onboardSave';
import { supabase } from '@/lib/supabase';

export { newId } from '@/lib/frostMap';
const ok = <T,>(r: { data: T | null; error: unknown }): T => { if (r.error) throw r.error; return r.data as T; };
const todayStr = () => new Date().toLocaleDateString('en-CA');

export async function loadFrost(userId: string, fromN: number, toN: number): Promise<FrostRows & { anchors: Anchor[] }> {
  const from = localDate(fromN), to = localDate(toN);
  const [goals, goalLogs, schedules, skips, moves, todos, checkins, anchors] = await Promise.all([
    supabase.from('goals').select('*').eq('user_id', userId).is('archived_at', null).then(ok),
    supabase.from('goal_logs').select('*').eq('user_id', userId).then(ok),
    supabase.from('habit_schedules').select('*').eq('user_id', userId).then(ok),
    supabase.from('habit_skips').select('*').eq('user_id', userId).gte('local_date', from).lte('local_date', to).then(ok),
    supabase.from('habit_moves').select('*').eq('user_id', userId).gte('local_date', from).lte('local_date', to).then(ok),
    supabase.from('todos').select('*').eq('user_id', userId).or(`unscheduled.eq.true,goal_id.not.is.null,done_on.is.null,done_on.gte.${from},and(day.gte.${from},day.lte.${to})`).then(ok),
    supabase.from('checkins').select('*').eq('user_id', userId).gte('local_date', from).lte('local_date', to).then(ok),
    supabase.from('anchors').select('id, usual_time').eq('user_id', userId).then(ok),
  ]);
  const habitIds = [...new Set(schedules.map((s) => s.habit_id))];
  const todoIds = todos.map((t) => t.id);
  const [habits, todoSteps] = await Promise.all([
    habitIds.length ? supabase.from('habits').select('*').in('id', habitIds).is('archived_at', null).then(ok) : [],
    todoIds.length ? supabase.from('todo_steps').select('*').in('todo_id', todoIds).then(ok) : [],
  ]);
  return { goals, goalLogs, habits, schedules, skips, moves, todos, todoSteps, checkins, anchors };
}

export async function saveGoal(userId: string, g: FGoal, position = 0): Promise<void> {
  ok(await supabase.from('goals').upsert(goalRow(userId, g, position)));
}

/** A goal's steps come off the calendar with it. */
export async function deleteGoal(userId: string, g: FGoal): Promise<void> {
  for (const s of g.steps) if (!s.only) await deleteStep(userId, s);
  ok(await supabase.from('goals').delete().eq('id', g.id));
}

/** New or changed habit/to-do. New steps carry an id made with newId() (schedule id; habitId too for a habit). */
export async function saveStep(userId: string, step: FStep, goalId: string | null, anchors: Anchor[], isNew = false): Promise<void> {
  const w = stepWrite(step, goalId, userId, anchors);
  if (w.todo) {
    ok(await supabase.from('todos').upsert({ ...w.todo, id: step.ref.id, user_id: userId, title: w.todo.title!, day: w.todo.day ?? todayStr() }));
    if (w.steps) {
      ok(await supabase.from('todo_steps').delete().eq('todo_id', step.ref.id));
      if (w.steps.length) ok(await supabase.from('todo_steps').insert(w.steps));
    }
    return;
  }
  const habitId = step.ref.habitId!;
  if (isNew) {
    ok(await supabase.from('habits').insert({ id: habitId, owner_id: userId, name: w.habit!.name!, color: w.habit!.color ?? '#9AA0AC' }));
    ok(await supabase.from('habit_schedules').insert({ ...w.schedule, mode: w.schedule!.mode!, id: step.ref.id, habit_id: habitId, user_id: userId }));
    return;
  }
  // Only the owner can rename a habit; for a crew habit this matches no row and changes nothing.
  ok(await supabase.from('habits').update(w.habit!).eq('id', habitId).eq('owner_id', userId));
  ok(await supabase.from('habit_schedules').update(w.schedule!).eq('id', step.ref.id));
}

/** Off the calendar for good. Own habits are archived (history stays); a crew habit drops only my schedule. */
export async function deleteStep(userId: string, step: FStep): Promise<void> {
  if (step.ref.kind === 'todo') { ok(await supabase.from('todos').delete().eq('id', step.ref.id)); return; }
  const r = ok(await supabase.from('habits').update({ archived_at: new Date().toISOString() }).eq('id', step.ref.habitId!).eq('owner_id', userId).select('id'));
  if (!r?.length) ok(await supabase.from('habit_schedules').delete().eq('id', step.ref.id));
}

/** n = the day of the row; own-pace to-dos pass today. */
export async function setCheck(userId: string, step: FStep, n: number, done: boolean): Promise<void> {
  if (step.ref.kind === 'todo') {
    ok(await supabase.from('todos').update({ done_on: done ? localDate(n) : null }).eq('id', step.ref.id));
    return;
  }
  const row = { habit_id: step.ref.habitId!, user_id: userId, local_date: localDate(n) };
  if (done) ok(await supabase.from('checkins').upsert(row, { onConflict: 'habit_id,user_id,local_date', ignoreDuplicates: true }));
  else ok(await supabase.from('checkins').delete().match(row));
}

export async function skipDay(userId: string, step: FStep, n: number): Promise<void> {
  ok(await supabase.from('habit_skips').upsert({ habit_schedule_id: step.ref.id, user_id: userId, local_date: localDate(n) }));
}

/** A repeating habit at another time on one day only. */
export async function moveDay(userId: string, step: FStep, n: number, at: string): Promise<void> {
  ok(await supabase.from('habit_moves').upsert({ habit_schedule_id: step.ref.id, user_id: userId, local_date: localDate(n), at_time: fromAt(at) }));
}

/** Undo for skipDay / moveDay. */
export async function clearDay(step: FStep, n: number): Promise<void> {
  const where = { habit_schedule_id: step.ref.id, local_date: localDate(n) };
  ok(await supabase.from('habit_skips').delete().match(where));
  ok(await supabase.from('habit_moves').delete().match(where));
}

export async function addGoalLog(userId: string, goalId: string, n: number, amount: number): Promise<void> {
  // one number a day: logging again replaces that day's number
  ok(await supabase.from('goal_logs').delete().eq('goal_id', goalId).eq('local_date', localDate(n)));
  ok(await supabase.from('goal_logs').insert({ goal_id: goalId, user_id: userId, local_date: localDate(n), amount }));
}

/** The onboarding plan, once Start trial goes through. Goals and habits first, so the rows that point at them can land. */
// ponytail: six writes, not one transaction. The ids are fixed by the caller and rows that landed are skipped, so Try again finishes the plan instead of adding it twice.
export async function savePlan(w: PlanWrites): Promise<void> {
  const put = { onConflict: 'id', ignoreDuplicates: true };
  if (w.goals.length) ok(await supabase.from('goals').upsert(w.goals, put));
  if (w.habits.length) ok(await supabase.from('habits').upsert(w.habits, put));
  if (w.schedules.length) ok(await supabase.from('habit_schedules').upsert(w.schedules, put));
  if (w.todos.length) ok(await supabase.from('todos').upsert(w.todos, put));
  if (w.steps.length) ok(await supabase.from('todo_steps').upsert(w.steps, put));
  if (w.notes.length) ok(await supabase.from('notes').upsert(w.notes, put));
}
