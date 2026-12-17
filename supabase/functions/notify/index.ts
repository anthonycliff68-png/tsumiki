/**
 * Habit reminders. Crew, nudge and "streak saved" pushes are off while crews
 * are hidden (Frost ship, Dec 2026); git history has them.
 *
 * Runs every ten minutes. Each send is recorded in notification_sends, so a
 * repeat run is silent and a missed run catches up at the next tick. The rules
 * about when a push may go out live in ../_shared/delivery.ts, under test.
 */
import { createClient } from 'jsr:@supabase/supabase-js@2';

import { dueOn, shouldSendReminder, type ScheduleMode } from '../_shared/delivery.ts';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

type PushMessage = {
  to: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  categoryId?: string;
  sound?: 'default';
};

/** Local date and minute-of-day for a time zone, right now. */
function localNow(timezone: string, now: Date): { date: string; minutes: number; weekday: number } {
  const safe = (fn: () => string) => {
    try {
      return fn();
    } catch {
      return '';
    }
  };
  const date =
    safe(() =>
      new Intl.DateTimeFormat('en-CA', {
        timeZone: timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(now),
    ) || now.toISOString().slice(0, 10);
  const time =
    safe(() =>
      new Intl.DateTimeFormat('en-GB', {
        timeZone: timezone,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(now),
    ) || now.toISOString().slice(11, 16);
  const [hours, minutes] = time.split(':').map(Number);
  const [year, month, day] = date.split('-').map(Number);
  const weekday = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1)).getUTCDay();
  return { date, minutes: (hours ?? 0) * 60 + (minutes ?? 0), weekday };
}

async function sendPush(messages: PushMessage[]): Promise<number> {
  if (messages.length === 0) return 0;
  // Expo takes up to 100 messages at a time.
  for (let i = 0; i < messages.length; i += 100) {
    const response = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(messages.slice(i, i + 100)),
    });
    if (!response.ok) {
      console.error('expo push failed', response.status, await response.text());
    }
  }
  return messages.length;
}

Deno.serve(async () => {
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) {
    return Response.json({ error: 'missing service credentials' }, { status: 500 });
  }

  const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });
  const now = new Date();
  const messages: PushMessage[] = [];
  const sends: { user_id: string; kind: string; ref_id: string; local_date: string }[] = [];

  // Everyone who can actually receive a push.
  const { data: profiles, error: profileError } = await supabase
    .from('profiles')
    .select('id, display_name, timezone, push_token, quiet_start, quiet_end')
    .not('push_token', 'is', null);
  if (profileError) return Response.json({ error: profileError.message }, { status: 500 });
  if (!profiles || profiles.length === 0) {
    return Response.json({ ranAt: now.toISOString(), sent: 0, note: 'no push tokens registered' });
  }

  const userIds = profiles.map((profile) => profile.id);

  // Skips and moves only matter for today in someone's zone: two days back covers every zone.
  const since = new Date(now.getTime() - 2 * 86400000).toISOString().slice(0, 10);
  const [schedules, checkins, sent, statuses, skips, moves] = await Promise.all([
    supabase
      .from('habit_schedules')
      .select('id, habit_id, user_id, mode, at_time, days_of_week, starts_on, ends_on, per_week, day_of_month, anchors(usual_time), habits!inner(name, crew_id, archived_at)')
      .in('user_id', userIds),
    supabase.from('checkins').select('habit_id, user_id, local_date').in('user_id', userIds),
    supabase.from('notification_sends').select('user_id, kind, ref_id, local_date').in('user_id', userIds),
    supabase.from('status_events').select('user_id, expires_at').gt('expires_at', now.toISOString()),
    supabase.from('habit_skips').select('habit_schedule_id, local_date').in('user_id', userIds).gte('local_date', since),
    supabase.from('habit_moves').select('habit_schedule_id, local_date, at_time').in('user_id', userIds).gte('local_date', since),
  ]);
  const skipsOf = new Map<string, string[]>();
  for (const row of skips.data ?? []) skipsOf.set(row.habit_schedule_id, [...(skipsOf.get(row.habit_schedule_id) ?? []), row.local_date]);
  const movesOf = new Map<string, { local_date: string; at_time: string | null }[]>();
  for (const row of moves.data ?? []) movesOf.set(row.habit_schedule_id, [...(movesOf.get(row.habit_schedule_id) ?? []), row]);

  const byProfile = new Map(profiles.map((profile) => [profile.id, profile]));
  const doneKey = (habit: string, user: string, date: string) => `${habit}|${user}|${date}`;
  const done = new Set(
    (checkins.data ?? []).map((row) => doneKey(row.habit_id, row.user_id, row.local_date)),
  );
  const sentKey = (user: string, kind: string, ref: string, date: string) =>
    `${user}|${kind}|${ref}|${date}`;
  const alreadySent = new Set(
    (sent.data ?? []).map((row) => sentKey(row.user_id, row.kind, row.ref_id, row.local_date)),
  );
  const pausedUntil = new Map<string, number>();
  for (const row of statuses.data ?? []) {
    const minutesLeft = Math.max(
      0,
      Math.round((new Date(row.expires_at).getTime() - now.getTime()) / 60000),
    );
    pausedUntil.set(row.user_id, Math.max(pausedUntil.get(row.user_id) ?? 0, minutesLeft));
  }

  // --- reminders ---
  type ScheduleRow = {
    id: string;
    habit_id: string;
    user_id: string;
    mode: ScheduleMode;
    at_time: string | null;
    days_of_week: number[];
    starts_on: string | null;
    ends_on: string | null;
    per_week: number | null;
    day_of_month: number | null;
    anchors: { usual_time: string } | null;
    habits: { name: string; crew_id: string | null; archived_at: string | null };
  };

  for (const row of (schedules.data ?? []) as unknown as ScheduleRow[]) {
    const profile = byProfile.get(row.user_id);
    if (!profile || !profile.push_token) continue;
    if (row.habits.archived_at !== null) continue;

    const local = localNow(profile.timezone, now);
    const today = dueOn(row, skipsOf.get(row.id) ?? [], movesOf.get(row.id) ?? [], local.date);
    if (!today.due) continue;
    const decision = shouldSendReminder({
      mode: today.at ? 'at' : row.mode,
      anchorTime: row.anchors?.usual_time ?? null,
      atTime: today.at ?? row.at_time,
      nowMinutes: local.minutes,
      weekday: local.weekday,
      daysOfWeek: [local.weekday], // dueOn already decided the day
      checkedIn: done.has(doneKey(row.habit_id, row.user_id, local.date)),
      alreadySent: alreadySent.has(sentKey(row.user_id, 'reminder', row.habit_id, local.date)),
      quietStart: profile.quiet_start,
      quietEnd: profile.quiet_end,
      pausedForMinutes: pausedUntil.get(row.user_id) ?? 0,
    });
    if (!decision.send) continue;

    messages.push({
      to: profile.push_token,
      title: row.habits.name,
      body: 'Time to stack it on.',
      categoryId: 'habit',
      sound: 'default',
      data: { kind: 'reminder', habitId: row.habit_id }, // no crewId: crews are hidden, so "Heading out" does nothing
    });
    sends.push({
      user_id: row.user_id,
      kind: 'reminder',
      ref_id: row.habit_id,
      local_date: local.date,
    });
  }

  const count = await sendPush(messages);

  // Record the sends only once Expo has taken them.
  if (sends.length > 0) {
    await supabase.from('notification_sends').upsert(sends, {
      onConflict: 'user_id,kind,ref_id,local_date',
      ignoreDuplicates: true,
    });
  }

  return Response.json({ ranAt: now.toISOString(), sent: count });
});
