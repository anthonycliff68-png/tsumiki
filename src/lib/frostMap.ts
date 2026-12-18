// Supabase rows <-> the Frost screens' shapes (goals own habits and to-dos; days are whole day numbers from frostDays).
import type { Tables, TablesInsert, TablesUpdate } from './database.types.ts';
import { dayNum, fromDbDay, localDate, toDbDay, todayNum } from './frostDays.ts';

export type When = 'time' | 'Morning' | 'Afternoon' | 'Evening' | 'Anytime';
export type FSub = { id: string; name: string; done: boolean };
export type FStep = {
  id: string;
  ref: { kind: 'schedule' | 'todo'; id: string; habitId?: string; anchorId?: string };
  name: string;
  type: 'habit' | 'todo';
  days: number[]; // 7 flags, Monday first
  when: When;
  at: string; // '7:00 pm'
  len: string; // '15m' | '30m' | '45m' | '1h' | '20m'
  on: true;
  freq: number; // > 0 = that many times a week, any days
  every: 'week' | 'month';
  dom: number | 'last'; // monthly day; 0 = any day that month
  date?: number;
  from?: number;
  until?: number;
  skip?: number[];
  only?: number;
  subs?: FSub[];
  note?: string; // what it is, in your own words
  color?: number;
  asks?: boolean;
};
export type FGoal = {
  id: string;
  name: string;
  kind: 'Finish' | 'Number' | 'Keep up';
  color: number;
  by?: Date;
  until?: Date;
  often?: number;
  start?: number;
  target?: number;
  unit?: string;
  planNext: boolean;
  log: { d: string; n: number; day: number }[]; // newest first
  steps: FStep[];
};
export type FData = { goals: FGoal[]; loose: FStep[]; checks: Record<string, boolean> };
export type Anchor = Pick<Tables<'anchors'>, 'id' | 'usual_time'>;
export type FrostRows = {
  goals: Tables<'goals'>[];
  goalLogs: Tables<'goal_logs'>[];
  habits: Tables<'habits'>[];
  schedules: Tables<'habit_schedules'>[];
  skips: Tables<'habit_skips'>[];
  moves: Tables<'habit_moves'>[];
  todos: Tables<'todos'>[];
  todoSteps: Tables<'todo_steps'>[];
  checkins: Tables<'checkins'>[];
};

export const FROST_INK = ['#2F7BF6', '#FF7A1A', '#8A5CF6', '#12B76A', '#0FB5C9', '#F04438', '#F5A70A', '#9AA0AC'];
const KIND = { finish: 'Finish', number: 'Number', keep_up: 'Keep up' } as const;
export const KIND_DB = { Finish: 'finish', Number: 'number', 'Keep up': 'keep_up' } as const;

// ponytail: Math.random v4, fine for row ids made on the phone; swap for expo-crypto if collisions ever matter
export const newId = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
  const r = (Math.random() * 16) | 0;
  return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
});

/** The goals row for a goal (insert or upsert). */
export function goalRow(userId: string, g: Omit<FGoal, 'log' | 'steps'>, position = 0): TablesInsert<'goals'> {
  const day = (d?: Date) => (d ? d.toLocaleDateString('en-CA') : null);
  return {
    id: g.id, user_id: userId, name: g.name.trim(), kind: KIND_DB[g.kind], color: g.color, position,
    by_date: day(g.by), until_date: day(g.until), often: g.often ?? null, start_num: g.start ?? null,
    target_num: g.target ?? null, unit: g.unit || null, plan_next: g.planNext,
  };
}
const LEN_MIN: Record<string, number> = { '15m': 15, '30m': 30, '45m': 45, '1h': 60 };
const PART_AT = { Morning: '08:00', Afternoon: '13:00', Evening: '19:00' } as const;

const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
/** Old hex colours to the closest Frost palette index; null = not part of a goal colour (SAND). */
export function nearestColor(hex: string | null): number | undefined {
  if (!hex || !/^#[0-9A-Fa-f]{6}$/.test(hex)) return undefined;
  const [r, g, b] = rgb(hex);
  let best = 0, bestD = Infinity;
  FROST_INK.forEach((ink, i) => {
    const [r2, g2, b2] = rgb(ink);
    const d = (r - r2) ** 2 + (g - g2) ** 2 + (b - b2) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  });
  return best;
}

const minutes = (t: string) => { const [h = 0, m = 0] = t.split(':').map(Number); return h * 60 + m; };
/** '19:00:00' -> '7:00 pm' */
export const toAt = (t: string) => { const m = minutes(t); return `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')} ${m >= 720 ? 'pm' : 'am'}`; };
/** '7:00 pm' -> '19:00' */
export const fromAt = (at: string) => {
  const [h = '12', m = '00', ap = 'am'] = at.split(/[: ]/);
  return `${String((+h % 12) + (ap === 'pm' ? 12 : 0)).padStart(2, '0')}:${m.padStart(2, '0')}`;
};
const partOf = (t: string): When => { const m = minutes(t); return m < 720 ? 'Morning' : m < 1020 ? 'Afternoon' : 'Evening'; };
const lenOf = (m: number | null) => (m == null ? '30m' : ({ 15: '15m', 30: '30m', 45: '45m', 60: '1h' } as Record<number, string>)[m] ?? `${m}m`);
const lenMin = (len: string) => LEN_MIN[len] ?? (parseInt(len, 10) || null);
const shortDate = (n: number) => { const [y = 0, m = 1, d = 1] = localDate(n).split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };

// mode + time -> when/at, shared by schedules and to-dos
function moment(mode: string, at: string | null, anchorId: string | null, anchors: Map<string, Anchor>): Pick<FStep, 'when' | 'at'> {
  if (mode === 'at' && at) return { when: 'time', at: toAt(at) };
  const a = mode === 'after' && anchorId ? anchors.get(anchorId) : undefined;
  if (a) return { when: partOf(a.usual_time), at: toAt(a.usual_time) };
  return { when: 'Anytime', at: '6:00 pm' };
}

/** tz: the profile's timezone, for the local day an old schedule with no start was made on. */
export function toFrost(rows: FrostRows, anchorList: Anchor[], tz = 'UTC'): FData {
  const anchors = new Map(anchorList.map((a) => [a.id, a]));
  const habits = new Map(rows.habits.map((h) => [h.id, h]));
  const goalIds = new Set(rows.goals.map((g) => g.id));
  const byGoal = new Map<string, FStep[]>();
  const loose: FStep[] = [];
  const put = (goalId: string | null, s: FStep) => {
    if (goalId && goalIds.has(goalId)) byGoal.set(goalId, [...(byGoal.get(goalId) ?? []), s]);
    else loose.push(s);
  };
  const checks: Record<string, boolean> = {};

  for (const sc of rows.schedules) {
    const h = habits.get(sc.habit_id);
    if (!h) continue; // archived or no longer readable
    const days = [0, 0, 0, 0, 0, 0, 0];
    sc.days_of_week.forEach((d) => { days[fromDbDay(d)] = 1; });
    const monthly = sc.day_of_month != null;
    const s: FStep = {
      id: sc.id, ref: { kind: 'schedule', id: sc.id, habitId: h.id, ...(sc.anchor_id ? { anchorId: sc.anchor_id } : {}) },
      name: h.name, type: 'habit', days: monthly || sc.per_week ? [0, 0, 0, 0, 0, 0, 0] : days,
      ...moment(sc.mode, sc.at_time, sc.anchor_id, anchors), len: lenOf(sc.duration_minutes), on: true,
      freq: monthly ? 0 : sc.per_week ?? 0, every: monthly ? 'month' : 'week', dom: sc.day_of_month === -1 ? 'last' : sc.day_of_month ?? 1,
      // no start saved (older habits) = the day it was made, so days before it don't count as missed
      from: sc.starts_on ? dayNum(sc.starts_on) : todayNum(tz, new Date(sc.created_at)), ...(sc.ends_on ? { until: dayNum(sc.ends_on) } : {}),
      ...(sc.goal_id ? {} : { color: nearestColor(h.color) }), ...(sc.note ? { note: sc.note } : {}),
    };
    const skip = rows.skips.filter((x) => x.habit_schedule_id === sc.id).map((x) => dayNum(x.local_date));
    const moves = rows.moves.filter((x) => x.habit_schedule_id === sc.id);
    // a moved day = that day skipped + a one-day copy at the new time (same as the spike's "Just today")
    const all = [...skip, ...moves.map((m) => dayNum(m.local_date))];
    if (all.length) s.skip = all;
    put(sc.goal_id, s);
    for (const m of moves) {
      const n = dayNum(m.local_date);
      const copy: FStep = { ...s, id: `${s.id}@${n}`, only: n, skip: undefined, ...(m.at_time ? { when: 'time' as const, at: toAt(m.at_time) } : {}) };
      put(sc.goal_id, copy);
    }
  }

  const subsOf = new Map<string, FSub[]>();
  for (const x of [...rows.todoSteps].sort((a, b) => a.position - b.position)) {
    subsOf.set(x.todo_id, [...(subsOf.get(x.todo_id) ?? []), { id: x.id, name: x.title, done: x.done_on != null }]);
  }
  const today = todayNum(tz);
  for (const t of rows.todos) {
    // 1.2.4 carried an open to-do forward until it was done, and a done one stayed on the day it was done; loose ones still do.
    // Goal steps keep their date (Plans shows them late).
    const date = t.unscheduled ? undefined : t.goal_id ? dayNum(t.day) : Math.max(dayNum(t.day), t.done_on ? dayNum(t.done_on) : today);
    const days = [0, 0, 0, 0, 0, 0, 0];
    if (date != null) days[((date % 7) + 7) % 7] = 1;
    const s: FStep = {
      id: t.id, ref: { kind: 'todo', id: t.id, ...(t.anchor_id ? { anchorId: t.anchor_id } : {}) },
      name: t.title, type: 'todo', days, ...moment(t.moment_mode, t.at_time, t.anchor_id, anchors), len: lenOf(t.duration_minutes),
      on: true, freq: 0, every: 'week', dom: 1, ...(date != null ? { date } : {}),
      ...(subsOf.has(t.id) ? { subs: subsOf.get(t.id) } : {}), ...(t.goal_id ? {} : { color: nearestColor(t.color) }), ...(t.note ? { note: t.note } : {}),
    };
    if (t.done_on) checks[`${date ?? 'pace'}|${t.id}`] = true;
    put(t.goal_id, s);
  }

  // A check-in is per habit and day; every row of that habit reads it.
  const stepsOfHabit = new Map<string, FStep[]>();
  for (const s of [...loose, ...[...byGoal.values()].flat()]) {
    if (s.ref.habitId) stepsOfHabit.set(s.ref.habitId, [...(stepsOfHabit.get(s.ref.habitId) ?? []), s]);
  }
  for (const c of rows.checkins) {
    const n = dayNum(c.local_date);
    for (const s of stepsOfHabit.get(c.habit_id) ?? []) checks[`${n}|${s.id}`] = true;
  }

  const goals: FGoal[] = [...rows.goals].sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at)).map((g) => {
    const date = (d: string | null) => (d ? (([y = 0, m = 1, dd = 1]) => new Date(y, m - 1, dd))(d.split('-').map(Number)) : undefined);
    const log = rows.goalLogs.filter((l) => l.goal_id === g.id).map((l) => ({ day: dayNum(l.local_date), n: Number(l.amount) }))
      .sort((a, b) => b.day - a.day).map((l) => ({ ...l, d: shortDate(l.day) }));
    return {
      id: g.id, name: g.name, kind: KIND[g.kind as keyof typeof KIND] ?? 'Finish', color: g.color, planNext: g.plan_next, log, made: dayNum(g.created_at.slice(0, 10)), // Dec 18: project pace starts here
      steps: byGoal.get(g.id) ?? [],
      ...(g.by_date ? { by: date(g.by_date) } : {}), ...(g.until_date ? { until: date(g.until_date) } : {}),
      ...(g.often != null ? { often: g.often } : {}), ...(g.start_num != null ? { start: Number(g.start_num) } : {}),
      ...(g.target_num != null ? { target: Number(g.target_num) } : {}), ...(g.unit ? { unit: g.unit } : {}),
    };
  });
  return { goals, loose, checks };
}

/** What saving a step writes. Habit name and colour live on `habits` (owner only); the rest on the member's own schedule row. */
export function stepWrite(step: FStep, goalId: string | null, userId: string, anchorList: Anchor[] = []): {
  habit?: TablesUpdate<'habits'>;
  schedule?: TablesUpdate<'habit_schedules'>;
  todo?: TablesUpdate<'todos'>;
  steps?: TablesInsert<'todo_steps'>[];
} {
  const name = step.name.trim();
  // Morning/Afternoon/Evening = after an anchor in that part of the day; keep the step's own anchor when it still fits.
  let mode: 'at' | 'after' | 'any' = 'any', at_time: string | null = null, anchor_id: string | null = null;
  if (step.when === 'time') { mode = 'at'; at_time = fromAt(step.at); }
  else if (step.when !== 'Anytime') {
    const fits = (a: Anchor) => partOf(a.usual_time) === step.when;
    const a = anchorList.find((x) => x.id === step.ref.anchorId && fits(x)) ?? anchorList.find(fits);
    if (a) { mode = 'after'; anchor_id = a.id; }
    else { mode = 'at'; at_time = PART_AT[step.when]; } // ponytail: no anchor for that part, fall back to a set time
  }
  const duration_minutes = lenMin(step.len);
  const hex = goalId == null && step.color != null ? FROST_INK[step.color] ?? null : null;

  if (step.type === 'todo') {
    return {
      todo: {
        title: name, user_id: userId, goal_id: goalId, unscheduled: step.date == null,
        ...(step.date != null ? { day: localDate(step.date) } : {}),
        moment_mode: mode, at_time, anchor_id, duration_minutes, color: hex, note: step.note?.trim() || null,
      },
      ...(step.subs ? { steps: step.subs.map((x, position) => ({ todo_id: step.ref.id, user_id: userId, title: x.name, position, done_on: x.done ? new Date().toLocaleDateString('en-CA') : null })) } : {}),
    };
  }
  const monthly = step.every === 'month';
  const picked = step.days.flatMap((v, i) => (v ? [toDbDay(i)] : []));
  // days_of_week must hold 1-7 days; "x a week" and monthly keep all 7 so 1.2.4 still lists them
  const days_of_week = !monthly && !step.freq && picked.length ? picked : [0, 1, 2, 3, 4, 5, 6];
  return {
    habit: { name, ...(hex ? { color: hex } : {}) },
    schedule: {
      user_id: userId, goal_id: goalId, mode, at_time, anchor_id, duration_minutes, days_of_week,
      per_week: !monthly && step.freq > 0 ? step.freq : null,
      day_of_month: monthly ? (step.dom === 'last' ? -1 : step.dom) : null,
      starts_on: step.from != null ? localDate(step.from) : null,
      ends_on: step.until != null ? localDate(step.until) : null,
      note: step.note?.trim() || null,
    },
  };
}
