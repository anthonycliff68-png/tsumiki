import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useEffect } from 'react';
import { StatusBar } from 'react-native';

import { PaywallGate } from '@/components/PaywallGate';
import { useAccess, useMustSubscribe } from '@/lib/access';
import { FrostProvider, FrostDock, useFrost } from '@/frost/store';
import { clearDraft } from '@/lib/onboardDraft';

/**
 * A new account with no Pro and nothing planned goes through the Frost onboarding first; it ends at the paywall
 * and writes the plan. Anyone with access (Pro, trial, Free) or with habits, to-dos or goals lands here as they are.
 */
function Gate() {
  const f = useFrost();
  const { loading } = useAccess();
  const must = useMustSubscribe();
  const fresh = must && f.ready && !f.goals.length && !f.loose.length;
  const settled = !loading && f.ready && !fresh;
  // Signed in to an account that already has a plan: what they tried on the welcome screens isn't wanted any more.
  useEffect(() => { if (settled) clearDraft(); }, [settled]);
  if (loading || (!f.ready && !f.failed)) return null;
  if (fresh) return <Redirect href="/onboard" />;
  // Setting up comes before the price, as on main: the paywall wraps the tabs, not this redirect.
  return (
    <PaywallGate>
      <Tabs
        initialRouteName="my-day"
        tabBar={(props) => <FrostDock {...props} />}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: 'transparent' },
        }}
      >
        <Tabs.Screen name="my-day" />
        <Tabs.Screen name="plans" />
        <Tabs.Screen name="rhythm" />
        <Tabs.Screen name="notes" />
        <Tabs.Screen name="profile" />
      </Tabs>
    </PaywallGate>
  );
}

export default function TabsLayout() {
  return (
    <>
      <StatusBar barStyle="light-content" />
      <FrostProvider>
        <Gate />
      </FrostProvider>
    </>
  );
}
