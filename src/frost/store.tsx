// @ts-nocheck
// ponytail: ported from the spike root (SpikeWashi); untyped like ui.tsx, the typed parts live in src/lib/frost*.ts and logic.ts.
// One cache entry holds the Frost data for today's month ± 1. Every action changes the cache at once (applyOptimistic),
// then writes; a failed write reverts with a toast. Sheets and the toast live here so every tab can open them.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Alert, Animated, AppState, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth';
import { dayNum, todayNum, wd as wdn } from '@/lib/frostDays';
import { toFrost } from '@/lib/frostMap';
import * as api from '@/lib/frostApi';
import { FREE_HABITS, FREE_TODOS, showUpgrade, useIsPro } from '@/lib/pro';
import { applyOptimistic, revert } from './logic';
import {
  C, backdrop, setNow, isProject, dt, longDate, shortDate, fmt, numberize, itemsOn, isDone, occurs, td, hm,
  springNext, easeNext, Sky, Sheet, Toast, Dock, DOCK_H, NewGoal, FocusSheet, AmountSheet, ItemSheet, NO,
} from './ui';

const EMPTY = { goals: [], loose: [], checks: {} };
const TAB = { my: 'my-day', goals: 'plans', rhythm: 'rhythm', notes: 'notes', profile: 'profile' };
const FAIL = { title: "Couldn't save that. Try again.", sub: 'Nothing changed' };
const allSteps = (d) => [...d.goals.flatMap((g) => g.steps.map((s) => [s, g])), ...d.loose.map((s) => [s, null])];
/** First and last day of the month before and after day n. */
function monthWindow(n) {
  const d = dt(n), y = d.getFullYear(), m = d.getMonth();
  const at = (yy, mm, dd) => dayNum(new Date(yy, mm, dd).toLocaleDateString('en-CA'));
  return [at(y, m - 1, 1), at(y, m + 2, 0)];
}

const Ctx = createContext(null);
export const useFrost = (): any => useContext(Ctx); // ponytail: untyped like ui.tsx; type it if the store grows

/** A toast to show once the tabs open (onboarding lives outside the provider, and route params got lost on the way). */
let openToast = null;
export const toastOnOpen = (t: { title: string; sub?: string }) => { openToast = t; };

export function FrostProvider({ children }) {
  const { session } = useAuth();
  const userId = session?.user.id;
  // The phone's zone, like 1.2.4 (lib/dates.ts); the profile's copy can still say UTC on a first launch.
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const [, wake] = useState(0);
  useEffect(() => { const sub = AppState.addEventListener('change', (st) => { if (st === 'active') wake((x) => x + 1); }); return () => sub.remove(); }, []);
  const today = todayNum(tz);
  setNow(today); // the ported views read NOW, WK and the month bounds from here
  const WK = today - wdn(today);
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();

  const [n, setN] = useState(today); // the day My Day is looking at
  const seen = useRef(today);
  useEffect(() => { if (today !== seen.current) { if (n === seen.current) setN(today); seen.current = today; } }, [today]); // a new day while the app slept
  const [view, setView] = useState('day');
  const [from, to] = monthWindow(n);
  const key = ['frost', userId, from, to];
  const q = useQuery({
    queryKey: key,
    enabled: !!userId,
    placeholderData: keepPreviousData,
    queryFn: async () => { const r = await api.loadFrost(userId, from, to); return { data: toFrost(r, r.anchors, tz), anchors: r.anchors }; },
  });
  const data = q.data?.data ?? EMPTY, anchors = q.data?.anchors ?? [];
  const keyRef = useRef(key); keyRef.current = key;
  const dataRef = useRef(data); dataRef.current = data;
  const setData = (f) => qc.setQueryData(keyRef.current, (old) => (old ? { ...old, data: f(old.data) } : old));

  const [toast, setToastNow] = useState(null);
  const setToast = (x) => requestAnimationFrame(() => setToastNow(x)); // next frame: outside any springNext layout pass
  useEffect(() => { if (q.data && openToast) { setToast(openToast); openToast = null; } }, [!!q.data]);
  const tk = useRef({ t: null, n: 0 });
  const toastKey = (t) => { if (tk.current.t !== t) tk.current = { t, n: tk.current.n + 1 }; return tk.current.n; };

  // Optimistic write: apply now, write, revert on failure. `last` is what Undo takes back (only checks and one-day changes).
  const last = useRef(null);
  const run = (op, write, undoable = false) => {
    setData((d) => applyOptimistic(d, op));
    last.current = undoable ? { op, write } : null;
    write().catch(() => {
      setData((d) => revert(d, op));
      if (last.current?.op === op) last.current = null; // a reverted write can't be undone again
      setToast(FAIL);
    });
  };
  const undo = () => {
    const l = last.current; if (!l) return;
    last.current = null;
    const { op } = l;
    setData((d) => revert(d, op));
    const back = op.t === 'check' ? () => api.setCheck(userId, stepOf(op.key.split('|')[1]), dayOf(op.key), op.prev)
      : op.t === 'day' ? () => (op.copy ? api.clearDay(op.copy, op.n) : api.clearDay({ ref: stepOf(op.stepId).ref }, op.n)) : null;
    back?.().catch(() => { setData((d) => applyOptimistic(d, op)); setToast(FAIL); });
  };
  const stepOf = (id) => allSteps(dataRef.current).find(([s]) => s.id === id)?.[0];
  const dayOf = (k) => { const h = k.split('|')[0]; return h === 'pace' ? today : +h; };

  const toggle = (k) => {
    const s = stepOf(k.split('|')[1]); if (!s) return;
    const prev = isDone(dataRef.current.checks, k), done = !prev;
    run({ t: 'check', key: k, done, prev }, () => api.setCheck(userId, s, dayOf(k), done), true);
  };
  const check = (k, i) => {
    if (i && !isDone(dataRef.current.checks, k)) setToast({ title: `${i.s.name} is done`, sub: i.g ? `Counts toward ${i.g.name}` : 'Checked off on My Day', k, undo: true });
    toggle(k);
  };

  const gid = (g) => g?.id ?? null;
  const dayLabel = (d) => (d === today ? 'today' : longDate(dt(d)));
  // Time drag (Dec 16, Anthony): a repeating habit moves just that day (skip + one-day copy); a to-do just moves.
  const moveItem = (i, d, min) => {
    const at = `${hm(min)} ${min >= 720 ? 'pm' : 'am'}`;
    const s = i.s, moved = { ...s, when: 'time', at };
    const one = s.type === 'habit' && !s.only;
    if (one) run({ t: 'day', goalId: gid(i.g), stepId: s.id, n: d, copy: { ...moved, id: `${s.id}@${d}`, only: d, skip: undefined } }, () => api.moveDay(userId, s, d, at), true);
    else run({ t: 'step', goalId: gid(i.g), step: moved, prev: s }, () => (s.only ? api.moveDay(userId, s, s.only, at) : api.saveStep(userId, moved, gid(i.g), anchors)));
    setToast({ title: `Moved ${s.name} to ${at}`, sub: one ? `Just ${dayLabel(d)}. Every other day stays` : 'On your calendar', undo: one });
  };
  const dropStep = (s, g, day) => {
    springNext();
    const off = s.type === 'habit' && (day != null || s.only != null);
    const index = (g ? g.steps : dataRef.current.loose).findIndex((x) => x.id === s.id);
    if (off && s.only != null) run({ t: 'drop', goalId: gid(g), step: s, index }, async () => { await api.clearDay(s, s.only); await api.skipDay(userId, s, s.only); });
    else if (off) run({ t: 'day', goalId: gid(g), stepId: s.id, n: day }, () => api.skipDay(userId, s, day), true);
    else run({ t: 'drop', goalId: gid(g), step: s, index }, () => api.deleteStep(userId, s));
    const d = off ? (s.only ?? day) : null;
    setToast(d != null ? { title: `${s.name} is off ${dayLabel(d)}`, sub: 'Every other day stays', undo: s.only == null }
      : { title: `Deleted ${s.name}`, sub: g ? `Off ${g.name} and your calendar` : 'Off your calendar' });
  };

  // Sheets
  const [flow, setFlow] = useState(false);
  const [editing, setEditing] = useState(null);
  const [focus, setFocus] = useState(null); // step id to open when editing from a step name
  const [newProject, setNewProject] = useState(false);
  const [item, setItem] = useState(null); // { s, g, n, isNew } open in the item editor
  const [focusKey, setFocusKey] = useState(null); // today's row open in Focus
  const [amount, setAmount] = useState(null); // id of the goal the Add money / Log sheet is open for
  const [sheet, setSheet] = useState(null); // any other sheet a tab opens (a note, Edit profile), drawn above the dock

  // Free (accounts from before FREE_BEFORE): 5 habits and 5 open to-dos. Adding past that opens the paywall, which can close;
  // the sheet stays open behind it so nothing typed is lost.
  const pro = useIsPro();
  const overFree = (adds) => {
    if (pro) return false;
    const all = allSteps(dataRef.current).map(([s]) => s).filter((s) => s.only == null);
    const habits = new Set(all.filter((s) => s.type === 'habit').map((s) => s.ref?.habitId ?? s.id)).size;
    const todos = all.filter((s) => s.type === 'todo' && !isDone(dataRef.current.checks, `${s.date ?? 'pace'}|${s.id}`)).length;
    const over = (adds.habits > 0 && habits + adds.habits > FREE_HABITS) || (adds.todos > 0 && todos + adds.todos > FREE_TODOS);
    if (over) showUpgrade();
    return over;
  };
  const fresh = (s) => {
    const id = api.newId();
    return { ...s, id, ref: s.type === 'habit' ? { kind: 'schedule', id, habitId: api.newId() } : { kind: 'todo', id } };
  };
  const saveItem = (c0, justToday) => {
    const { s: o, g, n: d, isNew } = item;
    const c = { ...c0, name: c0.name.trim() };
    if (!c.name) return setItem(null);
    const adding = isNew || !o.ref || (o.ref.kind === 'todo') !== (c.type === 'todo');
    if (adding && overFree({ habits: c.type === 'habit' ? 1 : 0, todos: c.type === 'todo' ? 1 : 0 })) return;
    if (c.type === 'todo') c.date = c.days.join() === o.days.join() && o.type === 'todo' ? o.date : c.days.some(Boolean) ? WK + c.days.indexOf(1) : undefined;
    else if (isNew) c.from = d;
    springNext(); // a new one pops in; a changed time springs the row into its new slot
    if (isNew || !o.ref || (o.ref.kind === 'todo') !== (c.type === 'todo')) {
      // New, or switched between habit and to-do: a new row (the old one comes off).
      const s = fresh(c);
      if (!isNew && o.ref) run({ t: 'drop', goalId: gid(g), step: o, index: (g ? g.steps : dataRef.current.loose).findIndex((x) => x.id === o.id) }, () => api.deleteStep(userId, o));
      run({ t: 'step', goalId: gid(g), step: s, prev: null }, () => api.saveStep(userId, s, gid(g), anchors, true));
    } else if (justToday) {
      // ponytail: "Just today" keeps only the new time (habit_moves); a one-day name or length change shows until reload
      run({ t: 'day', goalId: gid(g), stepId: o.id, n: d, copy: { ...c, id: `${o.id}@${d}`, only: d, skip: undefined } }, () => api.moveDay(userId, o, d, c.at), true);
    } else {
      run({ t: 'step', goalId: gid(g), step: c, prev: o }, () => (o.only != null ? api.moveDay(userId, o, o.only, c.at) : api.saveStep(userId, c, gid(g), anchors)));
    }
    setToast({ title: `${isNew ? 'Added' : 'Saved'} ${c.name}`, sub: justToday ? `Only ${dayLabel(d)} changed` : isNew ? 'It is on your calendar' : 'Every day it is on now matches' });
    setItem(null);
  };
  const removeItem = () => Alert.alert(`${item.s.type === 'todo' ? 'Delete' : 'Remove'} "${item.s.name}"?`, item.s.type === 'todo' ? 'It comes off your calendar.' : 'It comes off every day it was on.', [NO,
    { text: item.s.type === 'todo' ? 'Delete' : 'Remove', style: 'destructive', onPress: () => { dropStep(item.s, item.g, null); setItem(null); } }]);
  // Edit from anywhere: a goal line on My Day, Focus, the item sheet or Rhythm opens that goal's editor on the step you came from
  const editGoal = (g, id) => { setItem(null); setFocusKey(null); setEditing(dataRef.current.goals.find((x) => x.id === g.id) ?? g); setFocus(id ?? null); setFlow(true); };
  const newGoal = (project) => { setEditing(null); setFocus(null); setNewProject(project); setFlow(true); };
  const closeFlow = () => { setFlow(false); setEditing(null); setFocus(null); };
  const go = (tab, v) => { if (v) setView(v); router.navigate(`/(tabs)/${TAB[tab] ?? tab}`); };

  // The goal editor's result: save the goal, then each step that is new, changed or gone.
  const done = (r) => {
    const had = new Set((editing ? dataRef.current.goals.find((x) => x.id === editing.id)?.steps ?? [] : []).map((s) => s.id));
    const added = r.goal.steps.filter((s) => s.on && s.only == null && !had.has(s.id));
    if (overFree({ habits: added.filter((s) => s.type === 'habit').length, todos: added.filter((s) => s.type === 'todo').length })) return;
    if (editing) springNext(); else easeNext(); // a new goal switches to My Day, which has its own entrance
    const prev = editing && dataRef.current.goals.find((x) => x.id === editing.id);
    const goalId = prev?.id ?? api.newId();
    const was = new Map((prev?.steps ?? []).filter((s) => s.only == null).map((s) => [s.id, s]));
    const kept = r.goal.steps.filter((s) => s.on && s.only == null);
    const steps = kept.map((s) => (s.ref && (s.ref.kind === 'todo') === (s.type === 'todo') ? s : fresh(s)));
    const copies = (prev?.steps ?? []).filter((s) => s.only != null && steps.some((x) => x.id === s.ref.id));
    const goal = { ...r.goal, id: goalId, log: r.goal.log ?? [], steps: [...steps, ...copies] };
    const position = prev ? dataRef.current.goals.findIndex((x) => x.id === goalId) : 0;
    run({ t: 'goal', goal, prev: prev ?? null }, async () => {
      await api.saveGoal(userId, goal, position);
      for (const s of steps) {
        const p = was.get(s.id);
        if (!p) await api.saveStep(userId, s, goalId, anchors, true);
        else if (JSON.stringify(p) !== JSON.stringify(s)) await api.saveStep(userId, s, goalId, anchors);
      }
      for (const [id, p] of was) if (!steps.some((s) => s.id === id)) await api.deleteStep(userId, p);
    });
    if (goal.planNext && !dataRef.current.loose.some((s) => s.name === 'Plan next week' && s.date === WK + 6)) {
      const s = fresh(td(WK + 6, 'Plan next week', '7:00 pm'));
      run({ t: 'step', goalId: null, step: s, prev: null }, () => api.saveStep(userId, s, null, anchors, true));
    }
    setToast({ ...r.toast, week: true });
    if (!editing) { go('my', 'day'); setN(today); }
    closeFlow();
  };
  const deleteGoal = (g) => {
    const steps = g.steps.filter((s) => s.on && s.only == null);
    run({ t: 'dropGoal', goal: g, index: dataRef.current.goals.findIndex((x) => x.id === g.id) }, () => api.deleteGoal(userId, g));
    setToast({ title: `Deleted ${g.name}`, sub: `${steps.length} step${steps.length === 1 ? '' : 's'} came off your calendar` });
  };
  const setSubs = (i, subs) => {
    const s = { ...i.s, subs };
    run({ t: 'step', goalId: gid(i.g), step: s, prev: i.s }, () => api.saveStep(userId, s, gid(i.g), anchors));
    // all subtasks checked = the to-do is done; unchecking one (or adding one) brings it back
    const all = (v) => v.length > 0 && v.every((y) => y.done), was = all(i.s.subs || []), now = all(subs);
    if (i.key && was !== now && isDone(dataRef.current.checks, i.key) !== now) {
      toggle(i.key);
      if (now) setToast({ title: `${i.s.name} is done`, sub: 'Every subtask is checked', k: i.key });
    }
  };
  const logAmount = (g, x) => {
    const entry = { d: shortDate(dt(today)), n: x, day: today };
    run({ t: 'log', goalId: g.id, entry }, () => api.addGoalLog(userId, g.id, today, x));
  };
  const amountG = data.goals.find((g) => g.id === amount);
  const addAmount = (g, x) => {
    const s = g.steps.find((v) => v.asks && occurs(v, today)), k = s && `${today}|${s.id}`;
    if (k && !isDone(dataRef.current.checks, k)) toggle(k); // logging today's number also checks off today's Weigh in
    logAmount(g, x);
    setAmount(null);
    setToast({ title: g.unit === '$' ? `Added ${fmt(x, '$')}` : `Logged ${fmt(x, g.unit)}`, sub: `${g.name}: ${numberize({ ...g, log: [{ n: x, day: today }, ...g.log] }).note}` });
  };

  const todays = itemsOn(data.goals, data.loose, today), focusItem = focusKey && todays.find((x) => x.key === focusKey);
  const focusNext = focusItem && todays.find((x) => x.min > focusItem.min);

  const value = {
    ...data, today, ready: !!q.data, failed: q.isError && !q.data, n, setN, view, setView, go,
    toggle, check, saveItem, dropStep, moveItem, editGoal, newGoal, deleteGoal, setSubs, logAmount, undo, toast, setToast,
    setItem, setFocusKey, setAmount: (g) => setAmount(g.id), setSheet,
  };
  return (
    <Ctx.Provider value={value}>
      <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
        <Sky />
        {children}
        {toast && <Toast key={toastKey(toast)} toast={toast} stale={!!toast.k && !isDone(data.checks, toast.k)} bottom={Math.max(insets.bottom - 4, 14) + DOCK_H + 10}
          onClose={() => setToastNow((x) => (x === toast ? null : x))} onWeek={() => { go('my', 'week'); setN(today); }} onUndo={undo} />}
        <Sheet show={flow} onDim={closeFlow}>{flow && <NewGoal key={editing ? `${editing.id}-${focus}` : 'new'} init={editing} focus={focus} project={editing ? isProject(editing) : newProject} used={data.goals.map((g) => g.color)} onCancel={closeFlow} onDone={done} />}</Sheet>
        <Sheet show={!!focusItem} bg="#2A3140" onDim={() => setFocusKey(null)}>{focusItem && <FocusSheet item={focusItem} next={focusNext} done={isDone(data.checks, focusItem.key)} onSubs={setSubs} onGoal={editGoal} onClose={() => setFocusKey(null)}
          onDone={() => { const was = isDone(data.checks, focusItem.key); setFocusKey(null); if (!was) check(focusItem.key, focusItem); }} />}</Sheet>
        <Sheet show={!!amountG} onDim={() => setAmount(null)}>{amountG && <AmountSheet key={amountG.id} g={amountG} onClose={() => setAmount(null)} onAdd={(x) => addAmount(amountG, x)} />}</Sheet>
        <Sheet show={!!item} onDim={() => setItem(null)}>{item && <ItemSheet key={item.s.id} item={item} checks={data.checks} toggle={toggle} onClose={() => setItem(null)} onSave={saveItem} onRemove={removeItem} onGoal={editGoal} />}</Sheet>
        <Sheet show={!!sheet} onDim={() => setSheet(null)}>{sheet}</Sheet>
      </View>
    </Ctx.Provider>
  );
}

// The glass dock as the tab bar. Spike tab names <-> routes.
const TABS = ['my', 'goals', 'rhythm', 'notes', 'profile'];
let enterDir = 0; // which side the next tab slides in from
export function FrostDock({ state, navigation }) {
  const tab = TABS[TABS.map((t) => TAB[t]).indexOf(state.routes[state.index].name)] ?? 'my';
  const setTab = (t) => { enterDir = Math.sign(TABS.indexOf(t) - TABS.indexOf(tab)); navigation.navigate(TAB[t]); };
  return <Dock tabs={TABS} tab={tab} setTab={setTab} />;
}

/** A tab slides in from the side you moved toward (overshoots a touch, then settles). Not on first load. */
export function TabEnter({ children }) {
  const enter = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useFocusEffect(useCallback(() => {
    if (first.current) { first.current = false; return; }
    enter.setValue(0);
    Animated.spring(enter, { toValue: 1, stiffness: 240, damping: 15, mass: 1, useNativeDriver: true }).start();
  }, []));
  return (
    <Animated.View style={{ flex: 1, opacity: enter.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
      transform: [{ translateX: enter.interpolate({ inputRange: [0, 1], outputRange: [enterDir * 60, 0] }) }] }}>
      {children}
    </Animated.View>
  );
}
