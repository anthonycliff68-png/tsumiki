import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, StatusBar, View } from 'react-native';

import { Paywall } from '@/components/Paywall';
import { Onboard } from '@/frost/onboard';
import { toastOnOpen } from '@/frost/store';
import { itemsOn, setNow, Sky } from '@/frost/ui';
import { useAuth } from '@/lib/auth';
import { savePlan } from '@/lib/frostApi';
import { todayNum } from '@/lib/frostDays';
import { clearDraft, loadDraft, saveDraft } from '@/lib/onboardDraft';
import { planToWrites, type Draft, type ObPlan, type PlanWrites } from '@/lib/onboardSave';

const PAGES = ['pick', 'steps', 'when', 'tick', 'rhythm', 'dump', 'ready', 'paywall'];

/**
 * After sign-in, for a new account with nothing planned (the tabs' Gate sends them here). Someone who planned on the
 * welcome screens comes straight to the hard paywall with that plan; anyone else plans one goal or project first.
 * The plan is written only once Start trial goes through, then they land on My Day with it.
 */
export default function OnboardRoute() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const qc = useQueryClient();
  const today = todayNum(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
  const writes = useRef<PlanWrites | null>(null); // built once, so Try again reuses the same ids
  const saving = useRef(false); // Start trial and Restore can both call onDone
  const [start, setStart] = useState<{ draft: Draft | null } | null>(null);
  setNow(today); // the onboarding pages read NOW and WK from ui.tsx, like the tabs
  useEffect(() => { void loadDraft(today).then((draft) => setStart({ draft })); }, []);

  const save = async (plan: ObPlan) => {
    if (saving.current) return;
    saving.current = true;
    try {
      writes.current ??= planToWrites(plan, userId!, today);
      await savePlan(writes.current);
    } catch {
      saving.current = false;
      Alert.alert("Couldn't save your plan", 'Check your connection and try again.', [{ text: 'Not now', style: 'cancel' }, { text: 'Try again', onPress: () => void save(plan) }]);
      return;
    }
    clearDraft();
    qc.removeQueries({ queryKey: ['frost'] }); // a cached empty plan would send the Gate straight back here
    const n = itemsOn(plan.goals, plan.loose, today).length;
    toastOnOpen({ title: 'Welcome to Tsumiki', sub: `${n} ${n === 1 ? 'thing' : 'things'} on your day` });
    router.replace('/my-day');
  };

  return (
    <View style={{ flex: 1 }}>
      <StatusBar barStyle="light-content" />
      <Sky />
      {start && <Onboard pages={PAGES} draft={start.draft} onDraft={saveDraft} onDone={save} paywall={(plan: ObPlan, finish: () => void) => <Paywall hard plan={plan} onDone={finish} />} />}
    </View>
  );
}
