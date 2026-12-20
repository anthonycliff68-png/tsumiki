import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StatusBar, View } from 'react-native';

import { Onboard } from '@/frost/onboard';
import { setNow, Sky } from '@/frost/ui';
import { todayNum } from '@/lib/frostDays';
import { loadDraft, saveDraft } from '@/lib/onboardDraft';
import type { Draft } from '@/lib/onboardSave';

const SEEN = 'tsumiki.welcome.seen';
const PAGES = ['welcome', 'pick', 'steps', 'when', 'tick', 'rhythm', 'dump', 'ready'];

/**
 * The first run, and only the first run.
 *
 * Someone who has already been told what this is should not be told again
 * every time they sign out, so the screen is skipped once it has been seen.
 * The check happens before the first paint: a flash of onboarding you then
 * get yanked out of is worse than no onboarding.
 *
 * They plan one real goal or project here, before there is an account. Every
 * answer is kept on the phone, so closing the app picks up where it was, and
 * the onboarding after sign-in ends with that same plan at the paywall.
 */
export default function WelcomeRoute() {
  const today = todayNum(Intl.DateTimeFormat().resolvedOptions().timeZone);
  setNow(today); // the onboarding's days read NOW
  const [start, setStart] = useState<{ draft: Draft | null } | null>(null);

  useEffect(() => {
    let alive = true;
    void Promise.all([AsyncStorage.getItem(SEEN).catch(() => null), loadDraft(today)]).then(([seen, draft]) => {
      if (!alive) return;
      if (seen === 'yes') router.replace({ pathname: '/(auth)/sign-in', params: draft?.goal ? { first: '1' } : {} });
      // Unreadable storage should not block someone from signing up.
      else setStart({ draft });
    });
    return () => {
      alive = false;
    };
  }, []);

  const done = (firstTime: boolean) => {
    void AsyncStorage.setItem(SEEN, 'yes').catch(() => {});
    router.replace({ pathname: '/(auth)/sign-in', params: firstTime ? { first: '1' } : {} });
  };

  return (
    <View style={{ flex: 1 }}>
      <StatusBar barStyle="light-content" />
      <Sky />
      {start && <Onboard pages={PAGES} draft={start.draft} onDraft={saveDraft} onDone={() => done(true)} onSignIn={() => done(false)} />}
    </View>
  );
}
