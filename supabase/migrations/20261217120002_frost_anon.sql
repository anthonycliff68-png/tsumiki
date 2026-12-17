-- Same as the older tables: nothing here is readable without signing in (row rules already return nothing).
revoke all on public.goals, public.goal_logs, public.habit_skips, public.habit_moves from anon;
