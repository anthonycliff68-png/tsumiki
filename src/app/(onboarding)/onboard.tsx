import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useRef } from 'react';
import { Alert, StatusBar, View } from 'react-native';

import { Paywall } from '@/components/Paywall';
import { toastOnOpen } from '@/frost/store';
import { itemsOn, Onboard, setNow, Sky } from '@/frost/ui';
import { useAuth } from '@/lib/auth';
import { savePlan } from '@/lib/frostApi';
import { todayNum } from '@/lib/frostDays';
import { planToWrites, type ObPlan, type PlanWrites } from '@/lib/onboardSave';

const BUILD = ['goals', 'steps', 'dump', 'unfold', 'paywall'];

/**
 * After sign-in, for a new account with nothing planned (the tabs' Gate sends them here): pick a goal or project,
 * its steps, a brain dump sorted on the phone, the day it makes, then the hard paywall. The plan is written only
 * once Start trial goes through, then they land on My Day with it.
 */
export default function OnboardRoute() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const qc = useQueryClient();
  const today = todayNum(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
  const writes = useRef<PlanWrites | null>(null); // built once, so Try again reuses the same ids
  const saving = useRef(false); // Start trial and Restore can both call onDone
  setNow(today); // the onboarding pages read NOW and WK from ui.tsx, like the tabs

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
    qc.removeQueries({ queryKey: ['frost'] }); // a cached empty plan would send the Gate straight back here
    const n = itemsOn(plan.goals, plan.loose, today).length;
    toastOnOpen({ title: 'Welcome to Tsumiki', sub: `${n} ${n === 1 ? 'thing' : 'things'} on your day` });
    router.replace('/my-day');
  };

  return (
    <View style={{ flex: 1 }}>
      <StatusBar barStyle="light-content" />
      <Sky />
      <Onboard pages={BUILD} onDone={save} paywall={(plan: ObPlan, finish: () => void) => <Paywall hard plan={plan} onDone={finish} />} />
    </View>
  );
}
