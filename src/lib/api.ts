import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FunctionsHttpError } from '@supabase/supabase-js';
import Constants from 'expo-constants';
import * as StoreReview from 'expo-store-review';
import { Platform } from 'react-native';

import { EVERY_DAY } from '@/data/defaults';
import { freshIds, type LookRow, type Sorted } from '@/lib/brainDump';
import { addDays, localDateString, localWeekday, minutesOfDay } from '@/lib/dates';
import type { Enums } from '@/lib/database.types';
import { dayComplete } from '@/lib/crewWeek';
import { copy } from '@/copy';
import { personName } from '@/lib/models';
import { readyForReview } from '@/lib/review';
import type { Anchor, CrewRole, Habit, ReactionKind, ScheduleMode } from '@/lib/models';
import { supabase } from '@/lib/supabase';
import { habitColors } from '@/theme';

/** Row Level Security already limits every query below to the signed-in user. */

export function useAnchors(userId: string | undefined) {
  return useQuery({
    queryKey: ['anchors', userId],
    enabled: Boolean(userId),
    queryFn: async (): Promise<Anchor[]> => {
      // Scoped to you explicitly, not left to row-level security.
      //
      // It used to lean on the policy, which returned only your own rows — and
      // then the crew fix widened that policy so a crewmate's moment is
      // readable when it is the one a shared habit hangs on. This query asked
      // for every anchor it was allowed to see, so a crewmate's "Lunch"
      // appeared in your own day as a second Lunch you could not edit or
      // delete. A query that means "mine" has to say so.
      const { data, error } = await supabase
        .from('anchors')
        .select('*')
        .eq('user_id', userId ?? '')
        .order('sort_order', { ascending: true });
      if (error) throw error;
      return data;
    },
  });
}

export function useHabits(userId: string | undefined) {
  return useQuery({
    queryKey: ['habits', userId],
    enabled: Boolean(userId),
    queryFn: async (): Promise<Habit[]> => {
      const { data, error } = await supabase
        .from('habits')
        .select('*')
        .is('archived_at', null)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return data;
    },
  });
}

export type RoutineAnchorInput = {
  label: string;
  /** "HH:MM". */
  usualTime: string;
  /** "HH:MM", for a moment that lasts. */
  endsAt?: string | null;
  isDefault: boolean;
};

/** Writes the whole routine in one go, at the end of the routine screen. */
export function useSaveRoutine(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (anchors: RoutineAnchorInput[]) => {
      if (!userId) throw new Error('Not signed in.');
      const rows = anchors.map((anchor, index) => ({
        user_id: userId,
        label: anchor.label,
        usual_time: anchor.usualTime,
        ends_at: anchor.endsAt ?? null,
        sort_order: index,
        is_default: anchor.isDefault,
      }));
      // Upsert, not insert, so saving the same routine twice is harmless.
      //
      // The screen guards on mount, but going forward to the next step and
      // coming back leaves it mounted, so the guard never runs again and
      // "Looks right" fires a second save. That is how six accounts ended up
      // with every moment doubled, and once the database started refusing
      // duplicates it turned into "Could not save your routine" instead.
      //
      // The unique index on (user_id, label, usual_time) is what makes this
      // possible: a moment that is already there is skipped rather than
      // repeated, and the screen moves on as if it had worked, because it has.
      const { data, error } = await supabase
        .from('anchors')
        .upsert(rows, { onConflict: 'user_id,label,usual_time', ignoreDuplicates: true })
        .select();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['anchors'] });
      // Anchor labels and times are what Today and My Day lay the day out by.
      void queryClient.invalidateQueries({ queryKey: ['today'] });
    },
  });
}

export type FirstHabitInput = {
  name: string;
  color: string;
  /** The anchor this habit stacks onto, or else… */
  anchorId?: string;
  /** …"HH:MM", when somebody gave it a time of its own. */
  atTime?: string;
  durationMinutes?: number;
};

/**
 * The first habits are always solo — the crew
 * comes later, on the next screen or from the Crews tab.
 */
export function useCreateFirstHabit(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: FirstHabitInput): Promise<Habit> => {
      if (!userId) throw new Error('Not signed in.');

      const { data: habit, error: habitError } = await supabase
        .from('habits')
        .insert({ owner_id: userId, name: input.name, color: input.color })
        .select()
        .single();
      if (habitError) throw habitError;

      const { error: scheduleError } = await supabase.from('habit_schedules').insert({
        habit_id: habit.id,
        user_id: userId,
        mode: input.atTime ? 'at' : 'after',
        anchor_id: input.atTime ? null : input.anchorId,
        at_time: input.atTime ?? null,
        days_of_week: EVERY_DAY,
        ...(input.durationMinutes ? { duration_minutes: input.durationMinutes } : {}),
      });
      if (scheduleError) throw scheduleError;

      return habit;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['habits'] });
      void queryClient.invalidateQueries({ queryKey: ['schedules'] });
      void queryClient.invalidateQueries({ queryKey: ['today'] });
    },
  });
}

// --- today -----------------------------------------------------------------

/** One habit as Today and My Day need it: the habit, its moment, its state. */
export type TodayHabit = {
  id: string;
  name: string;
  color: string;
  crewId: string | null;
  mode: ScheduleMode;
  /** Set when mode is 'after'. */
  anchorId: string | null;
  anchorLabel: string | null;
  /** The anchor's usual time, or the habit's set time. Null for 'anytime'. */
  time: string | null;
  checkedIn: boolean;
  /** Minutes since midnight, for ordering. Anytime habits sort last. */
  sortKey: number;
  /** 0 = Sunday … 6 = Saturday. */
  daysOfWeek: number[];
  /** How long it takes, or null for no length. */
  minutes: number | null;
  /** Your own note on it, on your schedule (a crew shares the habit). */
  note: string | null;
  /** Null = guessed from the name, '' = none. */
  emoji: string | null;
};

type ScheduleRow = {
  mode: ScheduleMode;
  at_time: string | null;
  days_of_week: number[];
  duration_minutes?: number | null;
  note?: string | null;
  emoji?: string | null;
  habits: { id: string; name: string; color: string; crew_id: string | null; archived_at: string | null } | null;
  anchors: { id: string; label: string; usual_time: string } | null;
};

/**
 * Everything scheduled for the given local date, in the order the day runs,
 * with today's check-ins already folded in.
 */
export function useToday(userId: string | undefined, date: Date = new Date()) {
  const localDate = localDateString(date);
  const weekday = localWeekday(date);

  return useQuery({
    queryKey: ['today', userId, localDate],
    enabled: Boolean(userId),
    queryFn: async (): Promise<TodayHabit[]> => {
      const [schedules, checkins] = await Promise.all([
        supabase
          .from('habit_schedules')
          .select(
            // All columns, not a list: naming duration_minutes would fail the whole
            // day on a database that has not had that migration yet.
            '*, habits!inner(id, name, color, crew_id, archived_at), anchors(id, label, usual_time)',
          )
          .eq('user_id', userId ?? ''),
        supabase.from('checkins').select('habit_id').eq('user_id', userId ?? '').eq('local_date', localDate),
      ]);

      if (schedules.error) throw schedules.error;
      if (checkins.error) throw checkins.error;

      const done = new Set((checkins.data ?? []).map((row) => row.habit_id));

      return (schedules.data as unknown as ScheduleRow[])
        .filter((row) => row.habits !== null && row.habits.archived_at === null)
        .filter((row) => row.days_of_week.includes(weekday))
        .map((row) => {
          const habit = row.habits as NonNullable<ScheduleRow['habits']>;
          const time = row.mode === 'after' ? (row.anchors?.usual_time ?? null) : row.at_time;
          return {
            id: habit.id,
            name: habit.name,
            color: habit.color,
            crewId: habit.crew_id,
            mode: row.mode,
            anchorId: row.anchors?.id ?? null,
            anchorLabel: row.anchors?.label ?? null,
            time,
            checkedIn: done.has(habit.id),
            sortKey: minutesOfDay(time),
            daysOfWeek: row.days_of_week,
            minutes: row.duration_minutes ?? null,
            note: row.note ?? null,
            emoji: row.emoji ?? null,
          };
        })
        .sort((a, b) => a.sortKey - b.sortKey);
    },
  });
}

/**
 * Check in. Idempotent per (habit, user, local_date) — the unique constraint
 * makes a second tap a no-op rather than an error.
 */
export function useCheckIn(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ habitId, date = new Date() }: { habitId: string; date?: Date }) => {
      if (!userId) throw new Error('Not signed in.');
      const { error } = await supabase
        .from('checkins')
        .upsert(
          { habit_id: habitId, user_id: userId, local_date: localDateString(date) },
          { onConflict: 'habit_id,user_id,local_date', ignoreDuplicates: true },
        );
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['today'] });
      void queryClient.invalidateQueries({ queryKey: ['history'] });
      // And the crew, which is where this same check-in is a tile saying
      // whether you are in. Without these the row was written and the crew
      // screen never re-read it, so its button sat there still saying "Check
      // in" — a tap that worked and looked broken. Heading out and nudging
      // already refreshed the crew; checking in, the thing a crew is for, did
      // not.
      void queryClient.invalidateQueries({ queryKey: ['crew'] });
      void queryClient.invalidateQueries({ queryKey: ['crews'] });
      if (userId) void askForReview(userId, 'checkin');
    },
  });
}

/** Undo a check-in made by mistake. */
export function useUndoCheckIn(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ habitId, date = new Date() }: { habitId: string; date?: Date }) => {
      if (!userId) throw new Error('Not signed in.');
      const { error } = await supabase
        .from('checkins')
        .delete()
        .eq('habit_id', habitId)
        .eq('user_id', userId)
        .eq('local_date', localDateString(date));
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['today'] });
      void queryClient.invalidateQueries({ queryKey: ['history'] });
      void queryClient.invalidateQueries({ queryKey: ['crew'] });
      void queryClient.invalidateQueries({ queryKey: ['crews'] });
    },
  });
}

// --- creating and editing habits -------------------------------------------

export type HabitInput = {
  name: string;
  color: string;
  mode: ScheduleMode;
  /** Required when mode is 'after'. */
  anchorId?: string | null;
  /** "HH:MM", required when mode is 'at'. */
  atTime?: string | null;
  daysOfWeek?: number[];
  /** Left out, the length stays as it is. Null clears it. */
  durationMinutes?: number | null;
  /** Left out, they stay as they are. */
  note?: string | null;
  emoji?: string | null;
};

/** A habit plus the caller's own schedule for it, for the edit form. */
export function useHabitWithSchedule(userId: string | undefined, habitId: string | undefined) {
  return useQuery({
    queryKey: ['habit', userId, habitId],
    enabled: Boolean(userId && habitId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('habit_schedules')
        .select('mode, at_time, anchor_id, days_of_week, habits!inner(id, name, color, crew_id)')
        .eq('user_id', userId ?? '')
        .eq('habit_id', habitId ?? '')
        .single();
      if (error) throw error;
      return data as unknown as {
        mode: ScheduleMode;
        at_time: string | null;
        anchor_id: string | null;
        days_of_week: number[];
        habits: { id: string; name: string; color: string; crew_id: string | null };
      };
    },
  });
}

function scheduleFields(input: HabitInput) {
  return {
    mode: input.mode,
    anchor_id: input.mode === 'after' ? (input.anchorId ?? null) : null,
    at_time: input.mode === 'at' ? (input.atTime ?? null) : null,
    days_of_week: input.daysOfWeek ?? EVERY_DAY,
    ...(input.durationMinutes !== undefined ? { duration_minutes: input.durationMinutes } : {}),
    ...(input.note !== undefined ? { note: input.note } : {}),
    ...(input.emoji !== undefined ? { emoji: input.emoji } : {}),
  };
}

export function useCreateHabit(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: HabitInput): Promise<Habit> => {
      if (!userId) throw new Error('Not signed in.');

      const { data: habit, error: habitError } = await supabase
        .from('habits')
        .insert({ owner_id: userId, name: input.name.trim(), color: input.color })
        .select()
        .single();
      if (habitError) throw habitError;

      const { error: scheduleError } = await supabase
        .from('habit_schedules')
        .insert({ habit_id: habit.id, user_id: userId, ...scheduleFields(input) });
      if (scheduleError) throw scheduleError;

      return habit;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['habits'] });
      void queryClient.invalidateQueries({ queryKey: ['today'] });
    },
  });
}

export function useUpdateHabit(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ habitId, ...input }: HabitInput & { habitId: string }) => {
      if (!userId) throw new Error('Not signed in.');

      const { error: habitError } = await supabase
        .from('habits')
        .update({ name: input.name.trim(), color: input.color })
        .eq('id', habitId);
      if (habitError) throw habitError;

      const { error: scheduleError } = await supabase
        .from('habit_schedules')
        .update(scheduleFields(input))
        .eq('habit_id', habitId)
        .eq('user_id', userId);
      if (scheduleError) throw scheduleError;
    },
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ['habits'] });
      void queryClient.invalidateQueries({ queryKey: ['today'] });
      void queryClient.invalidateQueries({ queryKey: ['habit', userId, variables.habitId] });
    },
  });
}

/** Habits are archived, never deleted — the check-in history stays intact. */
export function useArchiveHabit(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (habitId: string) => {
      const { error } = await supabase
        .from('habits')
        .update({ archived_at: new Date().toISOString() })
        .eq('id', habitId);
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['habits'] });
      void queryClient.invalidateQueries({ queryKey: ['today'] });
    },
  });
}

// --- to-dos ----------------------------------------------------------------

export type Todo = {
  id: string;
  title: string;
  /** Done on the day being shown. */
  done: boolean;
  /** Hangs off this moment, or null. */
  anchorId: string | null;
  /** Or a set "HH:MM:SS". Neither means any time that day. */
  at: string | null;
  /** The day it was written for; earlier than the day shown means carried over. */
  day: string;
  /** How long it takes, or null for no length. */
  minutes: number | null;
  /** Its own colour, or null for the one picked from its id. */
  color: string | null;
  note: string | null;
  /** Null = guessed from the title, '' = none. */
  emoji: string | null;
  /** In order. */
  steps: Step[];
};

export type Step = { id: string; title: string; position: number; done: boolean };

type StepRow = { id: string; title: string; position: number; done_on: string | null };

type TodoRow = {
  id: string;
  title: string;
  day: string;
  done_on: string | null;
  moment_mode: string;
  anchor_id: string | null;
  at_time: string | null;
  duration_minutes?: number | null;
  color?: string | null;
  note?: string | null;
  emoji?: string | null;
  todo_steps?: StepRow[];
};

const asStep = (row: StepRow): Step => ({ id: row.id, title: row.title, position: row.position, done: row.done_on !== null });

const asTodo = (row: TodoRow, shown: string): Todo => ({
  id: row.id,
  title: row.title,
  done: row.done_on === shown,
  anchorId: row.moment_mode === 'after' ? row.anchor_id : null,
  at: row.moment_mode === 'at' ? row.at_time : null,
  day: row.day,
  minutes: row.duration_minutes ?? null,
  color: row.color ?? null,
  note: row.note ?? null,
  emoji: row.emoji ?? null,
  steps: (row.todo_steps ?? []).map(asStep).sort((a, b) => a.position - b.position),
});

/**
 * The to-dos for a local date: written that day, or earlier and still open on
 * it. Carrying over is this query, not a job that moves rows.
 */
export function useTodos(userId: string | undefined, date: Date = new Date()) {
  const shown = localDateString(date);
  return useQuery({
    queryKey: ['todos', userId, shown],
    enabled: Boolean(userId),
    queryFn: async (): Promise<Todo[]> => {
      const { data, error } = await supabase
        .from('todos')
        // All columns, for the same reason as the day's habits.
        .select('*, todo_steps(id, title, position, done_on)')
        .eq('user_id', userId ?? '')
        .lte('day', shown)
        .or(`done_on.is.null,done_on.gte.${shown}`)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return data.map((row) => asTodo(row, shown));
    },
  });
}

/** Postgres takes the id we choose, so a new to-do never has to change its key. */
const newId = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });

export type TodoPlace = { anchorId: string } | { at: string } | 'any';

const withSteps = (list: Todo[], todoId: string, change: (steps: Step[]) => Step[]) =>
  list.map((t) => (t.id === todoId ? { ...t, steps: change(t.steps) } : t));

/**
 * Every to-do change, answered on screen at once: the cache is written first
 * and the server follows. A refusal re-reads the truth.
 */
export function useTodoActions(userId: string | undefined, date: Date = new Date()) {
  const queryClient = useQueryClient();
  const shown = localDateString(date);
  const key = ['todos', userId, shown];

  const apply = (
    change: (list: Todo[]) => Todo[],
    write: () => PromiseLike<{ error: unknown }>,
  ) => {
    void queryClient.cancelQueries({ queryKey: key });
    queryClient.setQueryData<Todo[]>(key, (old) => change(old ?? []));
    void Promise.resolve(write()).then(({ error }) => {
      // Other days show the same rows, so they re-read either way.
      void queryClient.invalidateQueries({
        queryKey: ['todos', userId],
        predicate: (q) => error !== null || q.queryKey[2] !== shown,
      });
    });
  };

  return {
    add: (title: string, place: TodoPlace = 'any', minutes: number | null = null) => {
      if (!userId) return;
      const id = newId();
      const placement = {
        moment_mode: place === 'any' ? 'any' : 'anchorId' in place ? 'after' : 'at',
        anchor_id: place !== 'any' && 'anchorId' in place ? place.anchorId : null,
        at_time: place !== 'any' && 'at' in place ? place.at : null,
        duration_minutes: minutes,
      };
      apply(
        (list) => [...list, asTodo({ id, title, day: shown, done_on: null, ...placement }, shown)],
        () => supabase.from('todos').insert({ id, user_id: userId, title, day: shown, ...placement }),
      );
    },
    toggle: (todo: Todo) =>
      apply(
        (list) => list.map((t) => (t.id === todo.id ? { ...t, done: !todo.done } : t)),
        () => supabase.from('todos').update({ done_on: todo.done ? null : shown }).eq('id', todo.id),
      ),
    rename: (todo: Todo, title: string) =>
      apply(
        (list) => list.map((t) => (t.id === todo.id ? { ...t, title } : t)),
        () => supabase.from('todos').update({ title }).eq('id', todo.id),
      ),
    setLength: (todo: Todo, minutes: number | null) =>
      apply(
        (list) => list.map((t) => (t.id === todo.id ? { ...t, minutes } : t)),
        () => supabase.from('todos').update({ duration_minutes: minutes }).eq('id', todo.id),
      ),
    remove: (todo: Todo) =>
      apply(
        (list) => list.filter((t) => t.id !== todo.id),
        () => supabase.from('todos').delete().eq('id', todo.id),
      ),
    edit: (todo: Todo, patch: Partial<Pick<Todo, 'color' | 'note' | 'emoji'>>) =>
      apply(
        (list) => list.map((t) => (t.id === todo.id ? { ...t, ...patch } : t)),
        () => supabase.from('todos').update(patch).eq('id', todo.id),
      ),
    addStep: (todo: Todo, title: string) => {
      if (!userId) return;
      const id = newId();
      const position = Math.max(-1, ...todo.steps.map((s) => s.position)) + 1;
      apply(
        (list) => withSteps(list, todo.id, (steps) => [...steps, { id, title, position, done: false }]),
        () => supabase.from('todo_steps').insert({ id, todo_id: todo.id, user_id: userId, title, position }),
      );
    },
    toggleStep: (todo: Todo, step: Step) =>
      apply(
        (list) => withSteps(list, todo.id, (steps) => steps.map((s) => (s.id === step.id ? { ...s, done: !s.done } : s))),
        () => supabase.from('todo_steps').update({ done_on: step.done ? null : shown }).eq('id', step.id),
      ),
    renameStep: (todo: Todo, step: Step, title: string) =>
      apply(
        (list) => withSteps(list, todo.id, (steps) => steps.map((s) => (s.id === step.id ? { ...s, title } : s))),
        () => supabase.from('todo_steps').update({ title }).eq('id', step.id),
      ),
    removeStep: (todo: Todo, step: Step) =>
      apply(
        (list) => withSteps(list, todo.id, (steps) => steps.filter((s) => s.id !== step.id)),
        () => supabase.from('todo_steps').delete().eq('id', step.id),
      ),
    reorderSteps: (todo: Todo, ids: string[]) =>
      apply(
        (list) =>
          withSteps(list, todo.id, (steps) =>
            ids.flatMap((id, position) => steps.filter((s) => s.id === id).map((s) => ({ ...s, position }))),
          ),
        () =>
          Promise.all(ids.map((id, position) => supabase.from('todo_steps').update({ position }).eq('id', id))).then(
            (results) => ({ error: results.find((r) => r.error)?.error ?? null }),
          ),
      ),
    move: (todo: Todo, place: TodoPlace) => {
      const anchorId = place !== 'any' && 'anchorId' in place ? place.anchorId : null;
      const at = place !== 'any' && 'at' in place ? place.at : null;
      apply(
        (list) => list.map((t) => (t.id === todo.id ? { ...t, anchorId, at } : t)),
        () =>
          supabase
            .from('todos')
            .update({ moment_mode: anchorId ? 'after' : at ? 'at' : 'any', anchor_id: anchorId, at_time: at })
            .eq('id', todo.id),
      );
    },
  };
}

// --- crews -----------------------------------------------------------------

export type CrewSummary = {
  id: string;
  name: string;
  habitId: string;
  habitName: string;
  habitColor: string;
  streakCurrent: number;
  streakBest: number;
  memberCount: number;
};

/** Every crew you are in, with its habit and how many people are in it. */
export function useCrews(userId: string | undefined) {
  return useQuery({
    queryKey: ['crews', userId],
    enabled: Boolean(userId),
    queryFn: async (): Promise<CrewSummary[]> => {
      const { data, error } = await supabase
        .from('crew_members')
        .select(
          'crews!inner(id, name, habit_id, streak_current, streak_best, habits!crews_habit_id_fkey(name, color))',
        )
        .eq('user_id', userId ?? '')
        .is('left_on', null);
      if (error) throw error;

      const rows = data as unknown as {
        crews: {
          id: string;
          name: string;
          habit_id: string;
          streak_current: number;
          streak_best: number;
          habits: { name: string; color: string } | null;
        };
      }[];

      const crews = rows.map((row) => row.crews);
      if (crews.length === 0) return [];

      const { data: members, error: memberError } = await supabase
        .from('crew_members')
        .select('crew_id')
        .in('crew_id', crews.map((crew) => crew.id))
        .is('left_on', null);
      if (memberError) throw memberError;

      return crews.map((crew) => ({
        id: crew.id,
        name: crew.name,
        habitId: crew.habit_id,
        habitName: crew.habits?.name ?? '',
        habitColor: crew.habits?.color ?? habitColors[0],
        streakCurrent: crew.streak_current,
        streakBest: crew.streak_best,
        memberCount: (members ?? []).filter((m) => m.crew_id === crew.id).length,
      }));
    },
  });
}

export type CrewMemberState = {
  userId: string;
  displayName: string;
  avatarColor: string;
  avatarEmoji: string;
  role: CrewRole;
  graceUsed: boolean;
  /** Checked in for the date being shown. */
  checkedIn: boolean;
  /** Their own moment for this habit. */
  anchorLabel: string | null;
  atTime: string | null;
  mode: ScheduleMode | null;
};

export type CrewDetail = {
  id: string;
  name: string;
  habitId: string;
  habitName: string;
  habitColor: string;
  streakCurrent: number;
  streakBest: number;
  members: CrewMemberState[];
  /** Oldest first: did the whole crew get through each of the last 7 days? */
  lastSevenDays: { date: string; complete: boolean; isToday: boolean }[];
  /** Whoever started it: the only person who can rename it or remove anyone. */
  createdBy: string;
  /**
   * True until the very first check-in, ever.
   *
   * The habit's name can be corrected while this holds. After it, the streak
   * counts days of a specific thing, and renaming that thing underneath the
   * number would make the number a lie.
   */
  habitUntouched: boolean;
};

/** One crew, with every member's state for today and the week behind it. */
export function useCrew(crewId: string | undefined, date: Date = new Date()) {
  const localDate = localDateString(date);

  return useQuery({
    queryKey: ['crew', crewId, localDate],
    enabled: Boolean(crewId),
    queryFn: async (): Promise<CrewDetail> => {
      const { data: crew, error: crewError } = await supabase
        .from('crews')
        .select(
          'id, name, habit_id, created_by, streak_current, streak_best, habits!crews_habit_id_fkey(name, color)',
        )
        .eq('id', crewId ?? '')
        .single();
      if (crewError) throw crewError;

      const habit = (crew as unknown as { habits: { name: string; color: string } | null }).habits;

      const [memberRows, profileRows, scheduleRows, checkinRows, everCheckedIn] = await Promise.all([
        // Everybody, including those who have left. The tiles use the ones
        // still in; the week needs the ones who were in on each day, which is
        // not the same list and was the whole bug.
        supabase
          .from('crew_members')
          .select('user_id, role, grace_used, joined_at, left_on')
          .eq('crew_id', crewId ?? ''),
        supabase.from('crew_profiles').select('id, display_name, avatar_color, avatar_emoji'),
        supabase.from('habit_schedules').select('user_id, mode, at_time, anchors(label)').eq('habit_id', crew.habit_id),
        supabase
          .from('checkins')
          .select('user_id, local_date')
          .eq('habit_id', crew.habit_id)
          .gte('local_date', localDateString(addDays(date, -6)))
          .lte('local_date', localDate),
        // Has anyone, ever? One row is enough to know.
        supabase
          .from('checkins')
          .select('id', { head: true, count: 'exact' })
          .eq('habit_id', crew.habit_id)
          .limit(1),
      ]);

      if (memberRows.error) throw memberRows.error;
      if (profileRows.error) throw profileRows.error;
      if (scheduleRows.error) throw scheduleRows.error;
      if (checkinRows.error) throw checkinRows.error;

      const profiles = new Map((profileRows.data ?? []).map((p) => [p.id, p]));
      const schedules = new Map(
        (scheduleRows.data as unknown as {
          user_id: string;
          mode: ScheduleMode;
          at_time: string | null;
          anchors: { label: string } | null;
        }[]).map((s) => [s.user_id, s]),
      );
      const checkins = checkinRows.data ?? [];
      const doneToday = new Set(
        checkins.filter((c) => c.local_date === localDate).map((c) => c.user_id),
      );

      const everyone = (memberRows.data ?? []) as unknown as {
        user_id: string;
        role: CrewMemberState['role'];
        grace_used: boolean;
        joined_at: string;
        left_on: string | null;
      }[];

      // The tiles are the crew as it stands. Somebody who has left is not on
      // the screen, they only still count toward the days they were there for.
      const members: CrewMemberState[] = everyone
        .filter((m) => m.left_on === null)
        .map((member) => {
        const schedule = schedules.get(member.user_id);
        return {
          userId: member.user_id,
          displayName: personName(profiles.get(member.user_id)?.display_name, copy.crews.someone),
          avatarColor: profiles.get(member.user_id)?.avatar_color ?? habitColors[0],
          avatarEmoji: profiles.get(member.user_id)?.avatar_emoji ?? '',
          role: member.role,
          graceUsed: member.grace_used,
          checkedIn: doneToday.has(member.user_id),
          anchorLabel: schedule?.anchors?.label ?? null,
          atTime: schedule?.at_time ?? null,
          mode: schedule?.mode ?? null,
        };
      });

      // Judged against who was in the crew on each day, not against who is in
      // it now. See lib/crewWeek.ts for why that distinction has teeth.
      const weekMembers = everyone.map((m) => ({
        userId: m.user_id,
        joinedAt: m.joined_at,
        leftOn: m.left_on,
      }));

      const lastSevenDays = Array.from({ length: 7 }, (_, index) => {
        const day = localDateString(addDays(date, index - 6));
        const inOnThatDay = new Set(
          checkins.filter((c) => c.local_date === day).map((c) => c.user_id),
        );
        return {
          date: day,
          complete: dayComplete(weekMembers, day, inOnThatDay),
          isToday: day === localDate,
        };
      });

      return {
        id: crew.id,
        name: crew.name,
        habitId: crew.habit_id,
        habitName: habit?.name ?? '',
        habitColor: habit?.color ?? habitColors[0],
        streakCurrent: crew.streak_current,
        streakBest: crew.streak_best,
        members,
        lastSevenDays,
        // Not null in the schema, but nullable in the generated types. An
        // empty string matches nobody, which is the safe way to be wrong.
        createdBy: crew.created_by ?? '',
        // A failed count should not unlock renaming: assume it has been used.
        habitUntouched: (everCheckedIn.count ?? 1) === 0,
      };
    },
  });
}

/** Turn one of your solo habits into a crew. Atomic, server side. */
export function useCreateCrew(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ habitId, name }: { habitId: string; name: string }): Promise<string> => {
      const { data, error } = await supabase.rpc('create_crew', { p_habit_id: habitId, p_name: name });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['crews'] });
      void queryClient.invalidateQueries({ queryKey: ['habits'] });
      void queryClient.invalidateQueries({ queryKey: ['today'] });
    },
  });
}

export function useLeaveCrew() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (crewId: string) => {
      const { error } = await supabase.rpc('leave_crew', { p_crew_id: crewId });
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['crews'] });
      void queryClient.invalidateQueries({ queryKey: ['crew'] });
      void queryClient.invalidateQueries({ queryKey: ['today'] });
    },
  });
}

/** Rename a crew. The database only lets the creator through. */
export function useRenameCrew() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ crewId, name }: { crewId: string; name: string }) => {
      const { error } = await supabase.from('crews').update({ name }).eq('id', crewId);
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['crews'] });
      void queryClient.invalidateQueries({ queryKey: ['crew'] });
    },
  });
}

/**
 * Take someone out of a crew.
 *
 * The creator only, and never themselves — leaving your own crew is a
 * different act with different consequences, and it has its own path.
 */
export function useRemoveCrewMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ crewId, userId }: { crewId: string; userId: string }) => {
      // Dated, not deleted. The row has to survive so the nightly job can still
      // answer who was due on a day that has already been judged, and so that
      // removing somebody cannot rescue a streak they had just broken.
      const { error } = await supabase.rpc('remove_crew_member', {
        p_crew_id: crewId,
        p_user_id: userId,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['crew'] });
      void queryClient.invalidateQueries({ queryKey: ['crews'] });
    },
  });
}

/**
 * Rename the habit a crew is doing.
 *
 * Only worth offering before anyone has checked in. After that the streak
 * counts days of a specific thing, and quietly changing what that thing was
 * would make the number a lie. The screen enforces the timing; the database
 * only knows that the creator owns the habit row.
 */
export function useRenameCrewHabit() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ habitId, name }: { habitId: string; name: string }) => {
      const { error } = await supabase.from('habits').update({ name }).eq('id', habitId);
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['crew'] });
      void queryClient.invalidateQueries({ queryKey: ['crews'] });
      void queryClient.invalidateQueries({ queryKey: ['habits'] });
      void queryClient.invalidateQueries({ queryKey: ['today'] });
    },
  });
}

// --- nudges ----------------------------------------------------------------

export const NUDGE_MAX_LENGTH = 60;

export type ReceivedNudge = {
  id: string;
  crewId: string;
  crewName: string;
  habitId: string;
  habitName: string;
  habitColor: string;
  fromUserId: string;
  fromName: string;
  fromColor: string;
  fromEmoji: string;
  message: string;
  checkedIn: boolean;
  /** A thanks already sent for this nudge. */
  reactionKind: ReactionKind | null;
};

/** Nudges pointed at you today, with whether you have since checked in. */
export function useNudgesForMe(userId: string | undefined, date: Date = new Date()) {
  const localDate = localDateString(date);

  return useQuery({
    queryKey: ['nudges', userId, localDate],
    enabled: Boolean(userId),
    queryFn: async (): Promise<ReceivedNudge[]> => {
      const { data, error } = await supabase
        .from('nudges')
        .select('id, crew_id, from_user, message, crews!inner(name, habit_id, habits!crews_habit_id_fkey(name, color))')
        .eq('to_user', userId ?? '')
        .eq('local_date', localDate)
        .order('created_at', { ascending: false });
      if (error) throw error;

      const rows = data as unknown as {
        id: string;
        crew_id: string;
        from_user: string;
        message: string;
        crews: { name: string; habit_id: string; habits: { name: string; color: string } | null };
      }[];
      if (rows.length === 0) return [];

      const [profiles, checkins, reactions] = await Promise.all([
        supabase.from('crew_profiles').select('id, display_name, avatar_color, avatar_emoji'),
        supabase
          .from('checkins')
          .select('habit_id')
          .eq('user_id', userId ?? '')
          .eq('local_date', localDate),
        supabase.from('reactions').select('nudge_id, kind').eq('from_user', userId ?? ''),
      ]);
      if (profiles.error) throw profiles.error;
      if (checkins.error) throw checkins.error;
      if (reactions.error) throw reactions.error;

      const byId = new Map((profiles.data ?? []).map((p) => [p.id, p]));
      const done = new Set((checkins.data ?? []).map((c) => c.habit_id));
      const thanked = new Map((reactions.data ?? []).map((r) => [r.nudge_id, r.kind]));

      return rows.map((row) => ({
        id: row.id,
        crewId: row.crew_id,
        crewName: row.crews.name,
        habitId: row.crews.habit_id,
        habitName: row.crews.habits?.name ?? '',
        habitColor: row.crews.habits?.color ?? habitColors[0],
        fromUserId: row.from_user,
        fromName: personName(byId.get(row.from_user)?.display_name, copy.crews.someone),
        fromColor: byId.get(row.from_user)?.avatar_color ?? habitColors[0],
        fromEmoji: byId.get(row.from_user)?.avatar_emoji ?? '',
        message: row.message,
        checkedIn: done.has(row.crews.habit_id),
        reactionKind: thanked.get(row.id) ?? null,
      }));
    },
  });
}

/** Who I have already nudged today, so the crew screen can grey them out. */
export function useNudgesSentToday(userId: string | undefined, date: Date = new Date()) {
  const localDate = localDateString(date);
  return useQuery({
    queryKey: ['nudges-sent', userId, localDate],
    enabled: Boolean(userId),
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await supabase
        .from('nudges')
        .select('to_user')
        .eq('from_user', userId ?? '')
        .eq('local_date', localDate);
      if (error) throw error;
      return (data ?? []).map((row) => row.to_user);
    },
  });
}

export class NudgeAlreadySentError extends Error {}
export class NudgeNotAllowedError extends Error {}

/**
 * One nudge per sender → recipient per local day, and only while they still
 * have the habit open. Both rules live in the database; this turns the codes
 * it raises into something worth reading.
 */
export function useSendNudge(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      crewId,
      toUser,
      message,
      date = new Date(),
    }: {
      crewId: string;
      toUser: string;
      message: string;
      date?: Date;
    }) => {
      if (!userId) throw new Error('Not signed in.');
      const { error } = await supabase.from('nudges').insert({
        crew_id: crewId,
        from_user: userId,
        to_user: toUser,
        message: message.trim().slice(0, NUDGE_MAX_LENGTH),
        local_date: localDateString(date),
      });
      if (error) {
        if (error.code === '23505') throw new NudgeAlreadySentError(error.message);
        // The insert policy refuses once they have checked in.
        if (error.code === '42501') throw new NudgeNotAllowedError(error.message);
        throw error;
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['nudges-sent'] });
      void queryClient.invalidateQueries({ queryKey: ['crew'] });
    },
  });
}

/** Say thanks for a nudge. */
export function useSendReaction(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ nudgeId, kind }: { nudgeId: string; kind: ReactionKind }) => {
      if (!userId) throw new Error('Not signed in.');
      const { error } = await supabase
        .from('reactions')
        .insert({ nudge_id: nudgeId, from_user: userId, kind });
      if (error && error.code !== '23505') throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['nudges'] }),
  });
}

/**
 * "Heading out now": the crew sees it for half an hour, and reminders and
 * nudges to you hold off for the same window.
 */
export function useHeadingOut(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (crewId: string) => {
      if (!userId) throw new Error('Not signed in.');
      const { error } = await supabase.from('status_events').insert({
        crew_id: crewId,
        user_id: userId,
        kind: 'heading_out',
      });
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['crew'] });
      void queryClient.invalidateQueries({ queryKey: ['statuses'] });
    },
  });
}

/** Who in the crew is on the way right now. */
export function useCrewStatuses(crewId: string | undefined) {
  return useQuery({
    queryKey: ['statuses', crewId],
    enabled: Boolean(crewId),
    refetchInterval: 60_000,
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await supabase
        .from('status_events')
        .select('user_id, expires_at')
        .eq('crew_id', crewId ?? '')
        .gt('expires_at', new Date().toISOString());
      if (error) throw error;
      return (data ?? []).map((row) => row.user_id);
    },
  });
}

/** Your own profile row — name, colour, timezone, quiet hours. */
/**
 * Change your own name, colour or emoji.
 *
 * Only ever your own row — the profiles_update_own policy enforces that, so a
 * wrong id here fails at the database rather than editing someone else. The
 * crew queries are invalidated too, because your face appears on their screens
 * as well as yours.
 */
export function useUpdateProfile(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (patch: { displayName?: string; avatarColor?: string; avatarEmoji?: string; quietStart?: string; quietEnd?: string }) => {
      if (!userId) throw new Error('Not signed in.');
      const row: { display_name?: string; avatar_color?: string; avatar_emoji?: string; quiet_start?: string; quiet_end?: string } = {};
      if (patch.quietStart !== undefined) row.quiet_start = patch.quietStart;
      if (patch.quietEnd !== undefined) row.quiet_end = patch.quietEnd;
      if (patch.displayName !== undefined) row.display_name = patch.displayName.trim();
      if (patch.avatarColor !== undefined) row.avatar_color = patch.avatarColor;
      if (patch.avatarEmoji !== undefined) row.avatar_emoji = patch.avatarEmoji;
      const { error } = await supabase.from('profiles').update(row).eq('id', userId);
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['profile'] });
      void queryClient.invalidateQueries({ queryKey: ['crews'] });
      void queryClient.invalidateQueries({ queryKey: ['crew'] });
      void queryClient.invalidateQueries({ queryKey: ['nudges'] });
    },
  });
}

export function useMyProfile(userId: string | undefined) {
  return useQuery({
    queryKey: ['profile', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId ?? '')
        .single();
      if (error) throw error;
      return data;
    },
  });
}

// --- invites ---------------------------------------------------------------

export type InvitePreview = {
  code: string;
  crewName: string;
  habitName: string;
  habitColor: string;
  streakCurrent: number;
  memberCount: number;
  isFull: boolean;
  expired: boolean;
};

/** What an invite code shows before you join. Works signed out. */
export function useInvitePreview(code: string | undefined) {
  return useQuery({
    queryKey: ['invite', code],
    enabled: Boolean(code),
    retry: false,
    queryFn: async (): Promise<InvitePreview | null> => {
      const { data, error } = await supabase.rpc('get_invite', { p_code: code ?? '' });
      if (error) throw error;
      const row = (data ?? [])[0];
      if (!row) return null;
      return {
        code: row.code,
        crewName: row.crew_name,
        habitName: row.habit_name,
        habitColor: row.habit_color,
        streakCurrent: row.streak_current,
        memberCount: row.member_count,
        isFull: row.is_full,
        expired: row.expired,
      };
    },
  });
}

/** Make (or reuse) the crew's live invite code. */
export function useCreateInvite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (crewId: string): Promise<string> => {
      const { data, error } = await supabase.rpc('create_invite', { p_crew_id: crewId });
      if (error) throw error;
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['crew'] }),
  });
}

export class InviteNotFoundError extends Error {}
export class CrewFullError extends Error {}

/** Join a crew by code, picking your own moment for its habit. */
export function useJoinCrew() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      code,
      mode,
      anchorId,
      atTime,
    }: {
      code: string;
      mode: ScheduleMode;
      anchorId?: string | null;
      atTime?: string | null;
    }): Promise<string> => {
      const { data, error } = await supabase.rpc('join_crew', {
        p_code: code,
        p_mode: mode,
        p_anchor_id: mode === 'after' ? (anchorId ?? undefined) : undefined,
        p_at_time: mode === 'at' ? (atTime ?? undefined) : undefined,
      });
      if (error) {
        if (error.code === 'P0002') throw new InviteNotFoundError(error.message);
        if (error.code === '23514' && error.message.includes('crew_full')) {
          throw new CrewFullError(error.message);
        }
        throw error;
      }
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['crews'] });
      void queryClient.invalidateQueries({ queryKey: ['crew'] });
      void queryClient.invalidateQueries({ queryKey: ['today'] });
      void queryClient.invalidateQueries({ queryKey: ['habits'] });
    },
  });
}

// --- the day's own schedule ------------------------------------------------

export type AnchorInput = {
  label: string;
  /** "HH:MM". */
  usualTime: string;
  /** "HH:MM", or null for a moment with no duration. */
  endsAt?: string | null;
  /** Null means the app keeps deriving one from the label. */
  color?: string | null;
  /** Left out, it stays. Null = guessed from the label, '' = none. */
  emoji?: string | null;
};

/**
 * How many habits are stacked on each moment. The delete confirmation has to
 * say what it is about to move, and saying "3 habits" is the difference
 * between an informed tap and a surprise.
 */
export function useAnchorLoad(userId: string | undefined) {
  return useQuery({
    queryKey: ['anchor-load', userId],
    enabled: Boolean(userId),
    queryFn: async (): Promise<{ anchorId: string; count: number }[]> => {
      const { data, error } = await supabase
        .from('habit_schedules')
        .select('anchor_id, habits!inner(archived_at)')
        .eq('user_id', userId ?? '')
        .not('anchor_id', 'is', null);
      if (error) throw error;

      const rows = data as unknown as {
        anchor_id: string;
        habits: { archived_at: string | null };
      }[];
      const tally = new Map<string, number>();
      for (const row of rows) {
        if (row.habits.archived_at !== null) continue;
        tally.set(row.anchor_id, (tally.get(row.anchor_id) ?? 0) + 1);
      }
      return [...tally].map(([anchorId, count]) => ({ anchorId, count }));
    },
  });
}

/** Add a moment or a block to the day. */
export function useCreateAnchor(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: AnchorInput): Promise<Anchor> => {
      if (!userId) throw new Error('Not signed in.');
      const { data, error } = await supabase
        .from('anchors')
        .insert({
          user_id: userId,
          label: input.label.trim(),
          usual_time: input.usualTime,
          ends_at: input.endsAt ?? null,
          color: input.color ?? null,
          sort_order: minutesOfDay(input.usualTime),
          ...(input.emoji !== undefined ? { emoji: input.emoji } : {}),
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['anchors'] });
      void queryClient.invalidateQueries({ queryKey: ['today'] });
    },
  });
}

export function useUpdateAnchor(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...input }: AnchorInput & { id: string }) => {
      const { error } = await supabase
        .from('anchors')
        .update({
          label: input.label.trim(),
          usual_time: input.usualTime,
          ends_at: input.endsAt ?? null,
          color: input.color ?? null,
          sort_order: minutesOfDay(input.usualTime),
          ...(input.emoji !== undefined ? { emoji: input.emoji } : {}),
        })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['anchors'] });
      void queryClient.invalidateQueries({ queryKey: ['anchor-load'] });
      void queryClient.invalidateQueries({ queryKey: ['today'] });
      void queryClient.invalidateQueries({ queryKey: ['history'] });
    },
  });
}

/**
 * Remove a moment. A database trigger drops anything stacked on it to an
 * anytime habit first, so the habit and its history survive; without that the
 * delete failed outright on the schedule shape constraint.
 */
export function useDeleteAnchor() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      // Through a function, not a bare delete. Habits stacked on this moment
      // have to move to Anytime in the same breath, or the schedule's shape
      // check refuses the delete and nothing happens at all.
      const { error } = await supabase.rpc('delete_anchor', { p_id: id });
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['anchors'] });
      void queryClient.invalidateQueries({ queryKey: ['today'] });
      // The stacked habits may have just become Anytime, which changes the
      // timeline, the day's order and what the dock calls up next.
      void queryClient.invalidateQueries({ queryKey: ['habits'] });
      void queryClient.invalidateQueries({ queryKey: ['history'] });
    },
  });
}

/**
 * Move a habit to a different moment. Only the schedule changes — the habit
 * keeps its name, colour and history.
 */
export function useMoveHabit(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      habitId,
      mode,
      anchorId,
      atTime,
    }: {
      habitId: string;
      mode: ScheduleMode;
      anchorId?: string | null;
      atTime?: string | null;
    }) => {
      if (!userId) throw new Error('Not signed in.');
      const { error } = await supabase
        .from('habit_schedules')
        .update({
          mode,
          anchor_id: mode === 'after' ? (anchorId ?? null) : null,
          at_time: mode === 'at' ? (atTime ?? null) : null,
        })
        .eq('habit_id', habitId)
        .eq('user_id', userId);
      if (error) throw error;
    },
    // Moved on screen at once, so a dropped card lands where it was dropped
    // instead of springing home and jumping a beat later. The server follows.
    onMutate: ({ habitId, mode, anchorId, atTime }) => {
      const anchor = queryClient
        .getQueryData<Anchor[]>(['anchors', userId])
        ?.find((a) => a.id === anchorId);
      const time = mode === 'after' ? (anchor?.usual_time ?? null) : mode === 'at' ? (atTime ?? null) : null;
      void queryClient.cancelQueries({ queryKey: ['today', userId] });
      queryClient.setQueriesData<TodayHabit[]>({ queryKey: ['today', userId] }, (old) =>
        old?.map((h) =>
          h.id === habitId
            ? {
                ...h,
                mode,
                anchorId: mode === 'after' ? (anchorId ?? null) : null,
                anchorLabel: mode === 'after' ? (anchor?.label ?? null) : null,
                time,
                sortKey: minutesOfDay(time),
              }
            : h,
        ),
      );
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['today'] });
      void queryClient.invalidateQueries({ queryKey: ['habits'] });
    },
  });
}

// --- stats -----------------------------------------------------------------

/**
 * Everything the analytics screen needs, in one go: each habit's schedule, when
 * it started and stopped, and every check-in against it. The arithmetic itself
 * is in @/lib/stats, under test.
 */
export function useHabitHistory(userId: string | undefined) {
  return useQuery({
    queryKey: ['history', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const [schedules, checkins] = await Promise.all([
        supabase
          .from('habit_schedules')
          .select(
            'habit_id, days_of_week, mode, habits!inner(id, name, color, created_at, archived_at), anchors(id, label)',
          )
          .eq('user_id', userId ?? ''),
        supabase
          .from('checkins')
          .select('habit_id, local_date')
          .eq('user_id', userId ?? '')
          .order('local_date', { ascending: true }),
      ]);
      if (schedules.error) throw schedules.error;
      if (checkins.error) throw checkins.error;

      const rows = schedules.data as unknown as {
        habit_id: string;
        days_of_week: number[];
        mode: 'after' | 'at' | 'any';
        habits: {
          id: string;
          name: string;
          color: string;
          created_at: string;
          archived_at: string | null;
        };
        anchors: { id: string; label: string } | null;
      }[];

      // How many habits hang off each anchor, so advice can spot one that has
      // quietly become a queue.
      const load = new Map<string, number>();
      for (const row of rows) {
        if (row.anchors === null) continue;
        load.set(row.anchors.id, (load.get(row.anchors.id) ?? 0) + 1);
      }

      const checkedByHabit = new Map<string, string[]>();
      for (const row of checkins.data ?? []) {
        const list = checkedByHabit.get(row.habit_id) ?? [];
        list.push(row.local_date);
        checkedByHabit.set(row.habit_id, list);
      }

      return rows.map((row) => ({
        habitId: row.habits.id,
        name: row.habits.name,
        color: row.habits.color,
        daysOfWeek: row.days_of_week,
        createdOn: row.habits.created_at.slice(0, 10),
        archivedOn: row.habits.archived_at ? row.habits.archived_at.slice(0, 10) : null,
        checkedOn: checkedByHabit.get(row.habits.id) ?? [],
        mode: row.mode,
        anchorLabel: row.anchors?.label ?? null,
        anchorLoad: row.anchors === null ? 0 : (load.get(row.anchors.id) ?? 0),
      }));
    },
  });
}

/**
 * "Delete my data": goals, projects, habits, to-dos, notes and every check-in.
 * The account, its moments and its crews stay. Crew habits keep existing for the
 * others; only your own schedule on them goes. There is no undo, so the screen asks first.
 */
export function useResetHistory(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      if (!userId) throw new Error('Not signed in.');
      // Children first, so nothing is left pointing at a row that is gone.
      for (const table of ['checkins', 'goal_logs', 'habit_skips', 'habit_moves', 'habit_schedules', 'todos', 'notes', 'note_folders', 'goals'] as const) {
        const { error } = await supabase.from(table).delete().eq('user_id', userId);
        if (error) throw error;
      }
      const { error } = await supabase.from('habits').delete().eq('owner_id', userId).is('crew_id', null);
      if (error) throw error;
    },
    onSettled: () => {
      for (const key of ['frost', 'history', 'today', 'crew', 'notes', 'noteFolders', 'habits', 'todos']) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
    },
  });
}

/**
 * Delete the account and everything hanging off it. There is no undo and no
 * grace period: the row goes, and the cascade takes the rest.
 *
 * And then the device, which is the part this used to forget. Deleting wiped
 * the server and left the phone remembering every flag it had ever set, so
 * somebody who deleted their account and signed up again got no welcome
 * carousel, no offer of the plans, and stale hints — the app treating a brand
 * new account as a returning one. Reported from the live build the day 1.1
 * came out.
 *
 * Everything under the `tsumiki.` prefix goes, the session with it, and the
 * query cache after that. The next person to open this app should find it the
 * way the App Store does.
 */
export function useDeleteAccount() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('delete_my_account');
      if (error) throw error;

      // Asked for rather than assumed: the keys on the device are
      // `tsumiki.*` for our own flags and `sb-*` for the stored session. The
      // session is the one that matters most and is the one a prefix of
      // "tsumiki." would have missed — signOut alone is not enough to rely on,
      // because the user it belongs to has just stopped existing.
      await supabase.auth.signOut().catch(() => {});
      try {
        const keys = await AsyncStorage.getAllKeys();
        const ours = keys.filter((key) => key.startsWith('tsumiki.') || key.startsWith('sb-'));
        if (ours.length > 0) await AsyncStorage.multiRemove(ours);
      } catch {
        // A device that will not let go of its flags is not a reason to leave
        // the account half-deleted; the server row is already gone.
      }
      queryClient.clear();
    },
  });
}

// --- feedback and product email ----------------------------------------------

/**
 * Send what somebody wrote in the feedback form.
 *
 * The version and platform ride along because a report without them is a
 * report you cannot place: "the check-in button does nothing" means something
 * different on 1.1 than on 1.2, and by the time anyone notices the gap the
 * build it was about has shipped twice over. Neither can be filled in later.
 */
export function useSendFeedback(userId: string | undefined) {
  return useMutation({
    mutationFn: async (input: { message: string; replyWanted: boolean }) => {
      if (!userId) throw new Error(copy.feedback.signedOut);
      const message = input.message.trim();
      if (!message) throw new Error(copy.feedback.empty);
      const { error } = await supabase.from('feedback').insert({
        user_id: userId,
        message,
        reply_wanted: input.replyWanted,
        app_version: Constants.expoConfig?.version ?? null,
        platform: Platform.OS,
      });
      if (error) throw error;
    },
  });
}

/**
 * Turn product email on or off.
 *
 * Only this one column, never alongside anything else: the date it was decided
 * is stamped by a trigger on change, and bundling the answer into a wider
 * profile save would restamp it every time somebody edited their name.
 */
export function useProductEmailOptIn(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (optIn: boolean) => {
      if (!userId) throw new Error(copy.feedback.signedOut);
      const { error } = await supabase
        .from('profiles')
        .update({ product_email_opt_in: optIn })
        .eq('id', userId);
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['profile'] });
    },
  });
}

// --- blocking and reporting ------------------------------------------------

export type BlockedPerson = { userId: string; displayName: string; avatarColor: string };

/** Who you have blocked, with enough to show them in a list. */
export function useBlocked(userId: string | undefined) {
  return useQuery({
    queryKey: ['blocks', userId],
    enabled: Boolean(userId),
    queryFn: async (): Promise<BlockedPerson[]> => {
      const { data, error } = await supabase
        .from('blocks')
        .select('blocked_id')
        .eq('blocker_id', userId ?? '');
      if (error) throw error;
      if (!data || data.length === 0) return [];

      // crew_profiles only reaches people you still share a crew with, so a
      // blocked stranger falls back to their id.
      const { data: profiles } = await supabase
        .from('crew_profiles')
        .select('id, display_name, avatar_color, avatar_emoji');
      const byId = new Map((profiles ?? []).map((p) => [p.id, p]));

      return data.map((row) => ({
        userId: row.blocked_id,
        displayName: personName(byId.get(row.blocked_id)?.display_name, copy.crews.someone),
        avatarColor: byId.get(row.blocked_id)?.avatar_color ?? habitColors[0],
      }));
    },
  });
}

export function useBlockUser(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (blockedId: string) => {
      if (!userId) throw new Error('Not signed in.');
      const { error } = await supabase
        .from('blocks')
        .upsert({ blocker_id: userId, blocked_id: blockedId }, { onConflict: 'blocker_id,blocked_id' });
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['blocks'] });
      void queryClient.invalidateQueries({ queryKey: ['nudges'] });
      void queryClient.invalidateQueries({ queryKey: ['crew'] });
    },
  });
}

export function useUnblockUser(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (blockedId: string) => {
      if (!userId) throw new Error('Not signed in.');
      const { error } = await supabase
        .from('blocks')
        .delete()
        .eq('blocker_id', userId)
        .eq('blocked_id', blockedId);
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['blocks'] });
      void queryClient.invalidateQueries({ queryKey: ['nudges'] });
    },
  });
}

export type ReportInput = {
  kind: Enums<'report_kind'>;
  reportedId?: string | null;
  refId?: string | null;
  reason: string;
};

/** File a report. Write-only from the app; the queue is read server side. */
export function useReport(userId: string | undefined) {
  return useMutation({
    mutationFn: async (input: ReportInput) => {
      if (!userId) throw new Error('Not signed in.');
      const { error } = await supabase.from('reports').insert({
        reporter_id: userId,
        reported_id: input.reportedId ?? null,
        kind: input.kind,
        ref_id: input.refId ?? null,
        reason: input.reason.trim().slice(0, 500),
      });
      if (error) throw error;
    },
  });
}

/* Notes ------------------------------------------------------------------ */

export type NoteFolder = {
  id: string;
  name: string;
  emoji: string | null;
  color: string;
  createdAt: string;
};

export type Note = {
  id: string;
  /** Null is Inbox. */
  folderId: string | null;
  title: string;
  body: string;
  /** Set when a brain dump wrote it, for "Your words". */
  dumpId: string | null;
  createdAt: string;
};

/** The first colour no folder has yet, then round again. */
export function nextFolderColor(used: string[]): string {
  return habitColors.find((c) => !used.includes(c)) ?? habitColors[used.length % habitColors.length]!;
}

export function useNoteFolders(userId: string | undefined) {
  return useQuery({
    queryKey: ['noteFolders', userId],
    enabled: Boolean(userId),
    queryFn: async (): Promise<NoteFolder[]> => {
      const { data, error } = await supabase
        .from('note_folders')
        .select('id, name, emoji, color, created_at')
        .order('created_at', { ascending: true });
      if (error) throw error;
      return data.map((f) => ({ id: f.id, name: f.name, emoji: f.emoji, color: f.color, createdAt: f.created_at }));
    },
  });
}

/**
 * Every note, newest first. Screens filter by folder and search on the phone:
 * ponytail: one query for all of them, page it once someone has thousands.
 */
export function useNotes(userId: string | undefined) {
  return useQuery({
    queryKey: ['notes', userId],
    enabled: Boolean(userId),
    queryFn: async (): Promise<Note[]> => {
      const { data, error } = await supabase
        .from('notes')
        .select('id, folder_id, title, body, dump_id, created_at')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data.map((n) => ({
        id: n.id,
        folderId: n.folder_id,
        title: n.title,
        body: n.body,
        dumpId: n.dump_id,
        createdAt: n.created_at,
      }));
    },
  });
}

export type NoteInput = { id?: string; title: string; body: string; folderId: string | null };

/** Insert without an id, update with one. Moving a note is a save with a new folder. */
export function useSaveNote(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, title, body, folderId }: NoteInput): Promise<string> => {
      if (!userId) throw new Error('Not signed in.');
      const fields = { title: title.trim(), body, folder_id: folderId };
      const { data, error } = id
        ? await supabase.from('notes').update(fields).eq('id', id).select('id').single()
        : await supabase.from('notes').insert({ user_id: userId, ...fields }).select('id').single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notes'] }),
  });
}

export function useDeleteNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('notes').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notes'] }),
  });
}

export function useCreateFolder(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ name, emoji = null }: { name: string; emoji?: string | null }): Promise<NoteFolder> => {
      if (!userId) throw new Error('Not signed in.');
      const existing = queryClient.getQueryData<NoteFolder[]>(['noteFolders', userId]) ?? [];
      const { data, error } = await supabase
        .from('note_folders')
        .insert({ user_id: userId, name: name.trim(), emoji, color: nextFolderColor(existing.map((f) => f.color)) })
        .select('id, name, emoji, color, created_at')
        .single();
      if (error) throw error;
      return { id: data.id, name: data.name, emoji: data.emoji, color: data.color, createdAt: data.created_at };
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['noteFolders'] }),
  });
}

/** The folder goes; its notes stay, with no folder (folder_id is on delete set null). */
export function useDeleteFolder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('note_folders').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['noteFolders'] });
      void queryClient.invalidateQueries({ queryKey: ['notes'] });
    },
  });
}

export function useRenameFolder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      const { error } = await supabase.from('note_folders').update({ name: name.trim() }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['noteFolders'] }),
  });
}

/** Exactly what was said, for "Your words" on a note a brain dump wrote. */
export function useNoteDump(dumpId: string | null) {
  return useQuery({
    queryKey: ['brainDump', dumpId],
    enabled: Boolean(dumpId),
    queryFn: async (): Promise<string> => {
      const { data, error } = await supabase.from('brain_dumps').select('transcript').eq('id', dumpId!).single();
      if (error) throw error;
      return data.transcript;
    },
  });
}

/* Brain dump ------------------------------------------------------------- */

/** The function's refusal, by code: no_consent, not_pro, daily_cap, bad_input,
 *  sort_failed — or network when the call never got an answer. */
export class BrainDumpError extends Error {}

/** Agreeing once to words going to Anthropic to be sorted. */
export function useGiveAiConsent(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      if (!userId) throw new Error('Not signed in.');
      const { error } = await supabase
        .from('profiles')
        .update({ ai_consent_at: new Date().toISOString() })
        .eq('id', userId);
      if (error) throw error;
    },
    // Returned so the button stays busy until the consent screen is gone.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['profile'] }),
  });
}

const pad = (n: number) => String(n).padStart(2, '0');

export function useSortDump() {
  return useMutation({
    mutationFn: async (transcript: string): Promise<{ dumpId: string | null; sorted: Sorted }> => {
      const now = new Date();
      const { data, error } = await supabase.functions.invoke('brain-dump', {
        body: {
          transcript,
          localNow: `${localDateString(now)}T${pad(now.getHours())}:${pad(now.getMinutes())}`,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        },
      });
      if (error) {
        const body = error instanceof FunctionsHttpError ? await error.context.json().catch(() => null) : null;
        throw new BrainDumpError(body?.error ?? 'network');
      }
      return data;
    },
  });
}

const isDay = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day);

/**
 * Adds the ticked rows: new folders first, then to-dos and notes in one insert
 * each, then each ticked habit. Returns the folders the notes went into, for
 * the toast on My Day.
 */
export function useAddFromDump(userId: string | undefined) {
  const queryClient = useQueryClient();
  const createHabit = useCreateHabit(userId);
  return useMutation({
    mutationFn: async ({ rows, dumpId }: { rows: LookRow[]; dumpId: string | null }) => {
      if (!userId) throw new Error('Not signed in.');
      const ticked = rows.filter((r) => r.ticked);
      const today = localDateString();

      const { data: known, error: foldersError } = await supabase.from('note_folders').select('id, name, color');
      if (foldersError) throw foldersError;
      const folderId = new Map(known.map((f) => [f.name.toLowerCase(), f.id]));
      const colors = known.map((f) => f.color);
      const missing = ticked
        .filter((r) => r.kind === 'note' && r.folder && !folderId.has(r.folder.toLowerCase()))
        .filter((r, i, all) => all.findIndex((o) => o.folder!.toLowerCase() === r.folder!.toLowerCase()) === i)
        .map((r) => {
          const color = nextFolderColor(colors);
          colors.push(color);
          return { user_id: userId, name: r.folder!, emoji: r.emoji ?? null, color };
        });
      if (missing.length) {
        const { data, error } = await supabase.from('note_folders').insert(missing).select('id, name');
        if (error) throw error;
        for (const f of data) folderId.set(f.name.toLowerCase(), f.id);
      }

      const todos = ticked
        .filter((r) => r.kind === 'timeline' || r.kind === 'todo')
        .map((r) => ({
          user_id: userId,
          title: r.title.trim(),
          day: isDay(r.day) ? r.day : today,
          moment_mode: r.momentId ? 'after' : r.time ? 'at' : 'any',
          anchor_id: r.momentId,
          at_time: r.momentId ? null : r.time,
        }));
      if (todos.length) {
        const { data, error } = await supabase.from('todos').insert(todos).select('id');
        if (error) throw error;
        data.forEach((t) => freshIds.add(t.id));
      }

      const notes = ticked
        .filter((r) => r.kind === 'note')
        .map((r) => ({
          user_id: userId,
          title: r.title.trim(),
          body: r.body ?? '',
          folder_id: r.folder ? (folderId.get(r.folder.toLowerCase()) ?? null) : null,
          dump_id: dumpId,
        }));
      if (notes.length) {
        const { data, error } = await supabase.from('notes').insert(notes).select('id');
        if (error) throw error;
        data.forEach((n) => freshIds.add(n.id));
      }

      const habitColorsUsed = (queryClient.getQueryData<Habit[]>(['habits', userId]) ?? []).map((h) => h.color);
      for (const r of ticked.filter((row) => row.kind === 'habit')) {
        const color = nextFolderColor(habitColorsUsed);
        habitColorsUsed.push(color);
        const habit = await createHabit.mutateAsync({
          name: r.title,
          color,
          mode: r.momentId ? 'after' : r.time ? 'at' : 'any',
          anchorId: r.momentId,
          atTime: r.time,
        });
        freshIds.add(habit.id);
      }

      return { folders: [...new Set(ticked.filter((r) => r.kind === 'note').map((r) => r.folder ?? copy.notes.inbox))] };
    },
    onSuccess: () => {
      for (const key of ['frost', 'todos', 'notes', 'noteFolders', 'habits', 'today']) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
      if (userId) void askForReview(userId, 'dump');
    },
  });
}

/**
 * Apple's rating pop-up, asked once per device, after a moment that went well.
 * The wait lets My Day settle behind it. Any failure just means no pop-up.
 */
async function askForReview(userId: string, why: 'dump' | 'checkin') {
  try {
    if (await AsyncStorage.getItem('review-asked')) return;
    const { data: auth } = await supabase.auth.getSession();
    let checkinDays: string[] = [];
    if (why === 'checkin') {
      const { data } = await supabase
        .from('checkins')
        .select('local_date')
        .eq('user_id', userId)
        .order('local_date', { ascending: false })
        .limit(50);
      checkinDays = (data ?? []).map((r) => r.local_date);
    }
    const accountCreated = auth.session?.user.created_at ?? '';
    if (!readyForReview({ why, accountCreated, now: Date.now(), checkinDays })) return;
    if (!(await StoreReview.hasAction())) return;
    await AsyncStorage.setItem('review-asked', 'yes');
    setTimeout(() => void StoreReview.requestReview().catch(() => {}), 1500);
  } catch {
    // No pop-up is fine.
  }
}
