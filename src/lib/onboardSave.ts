// The plan built in onboarding -> the rows to insert once Start trial succeeds. Pure, so it can be tested.
import type { TablesInsert } from './database.types.ts';
import { localDate } from './frostDays.ts';
import { type FGoal, type FStep, goalRow, newId, stepWrite } from './frostMap.ts';
import { partsToBody, type NotePart } from './notes.ts';

export type ObStep = Omit<FStep, 'ref'>;
export type ObGoal = Omit<FGoal, 'id' | 'planNext' | 'log' | 'steps'> & { steps: ObStep[] };
export type ObPlan = { goals: ObGoal[]; loose: ObStep[]; notes: { title: string; parts: NotePart[] }[] };
export type PlanWrites = {
  goals: TablesInsert<'goals'>[];
  habits: TablesInsert<'habits'>[];
  schedules: TablesInsert<'habit_schedules'>[];
  todos: TablesInsert<'todos'>[];
  notes: TablesInsert<'notes'>[];
};

export function planToWrites(plan: ObPlan, userId: string, today: number, id: () => string = newId): PlanWrites {
  const w: PlanWrites = { goals: [], habits: [], schedules: [], todos: [], notes: [] };
  const add = (s: ObStep, goalId: string | null) => {
    const x = stepWrite({ ...s, ref: { kind: s.type === 'todo' ? 'todo' : 'schedule', id: '' } }, goalId, userId);
    if (x.todo) {
      w.todos.push({ ...x.todo, id: id(), user_id: userId, title: x.todo.title!, day: x.todo.day ?? localDate(today) });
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
