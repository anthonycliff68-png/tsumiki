import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StatusBar, View } from 'react-native';

import { OB_EXPLAIN_KEYS, Onboard, setNow, Sky } from '@/frost/ui';
import { todayNum } from '@/lib/frostDays';

const SEEN = 'tsumiki.welcome.seen';

/**
 * The first run, and only the first run.
 *
 * Someone who has already been told what this is should not be told again
 * every time they sign out, so the screen is skipped once it has been seen.
 * The check happens before the first paint: a flash of onboarding you then
 * get yanked out of is worse than no onboarding.
 */
export default function WelcomeRoute() {
  setNow(todayNum(Intl.DateTimeFormat().resolvedOptions().timeZone)); // the demo days read NOW
  const [show, setShow] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    void AsyncStorage.getItem(SEEN)
      .then((seen) => {
        if (!alive) return;
        if (seen === 'yes') {
          router.replace('/(auth)/sign-in');
          return;
        }
        setShow(true);
      })
      // Unreadable storage should not block someone from signing up.
      .catch(() => alive && setShow(true));
    return () => {
      alive = false;
    };
  }, []);

  const done = (firstTime: boolean) => {
    void AsyncStorage.setItem(SEEN, 'yes').catch(() => {});
    router.replace({ pathname: '/(auth)/sign-in', params: firstTime ? { first: '1' } : {} });
  };

  // Frost intro slides (the sim's first five pages); Next on the last one, or Skip, goes to sign-in.
  return (
    <View style={{ flex: 1 }}>
      <StatusBar barStyle="light-content" />
      <Sky />
      {show === true && <Onboard pages={OB_EXPLAIN_KEYS} onDone={() => done(true)} />}
    </View>
  );
}
