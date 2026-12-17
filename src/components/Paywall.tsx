import { router } from 'expo-router';
import { Alert, View } from 'react-native';

import { copy } from '@/copy';
import { ObPaywall, Sky } from '@/frost/ui';
import { useOffering, useTrialOffer } from '@/lib/access';
import { useDeleteAccount } from '@/lib/api';
import type { ObPlan } from '@/lib/onboardSave';
import { usePaywallActions } from '@/lib/paywallActions';

type Plan = 'monthly' | 'annual' | 'lifetime';
const ORDER: Plan[] = ['monthly', 'annual', 'lifetime'];
const PER = { monthly: '/ month', annual: '/ year', lifetime: copy.paywall.perLifetime } as const;
const FALLBACK = { monthly: copy.paywall.monthlyPrice, annual: copy.paywall.annualPrice, lifetime: copy.paywall.lifetimePrice } as const;

/**
 * The Frost paywall (the sim's, Dec 16). Prices, the trial and its terms come from RevenueCat and StoreKit, never
 * from constants: the copy.ts prices are only for when the store can't be reached. A trial shows only once
 * StoreKit says this Apple ID gets one (lib/trialOffer.ts).
 *
 * hard: a new account with no Pro (PaywallGate, end of onboarding). No close; Restore, Delete account, Terms
 * and Privacy stay reachable, as Apple requires. Otherwise (a Free limit) a close chip calls onClose.
 * plan: what onboarding built, drawn on the cards up top. onDone runs once Pro is confirmed.
 */
export function Paywall({ hard, plan, onDone, onClose }: { hard: boolean; plan?: ObPlan; onDone(): void; onClose?(): void }) {
  const offering = useOffering().data;
  const trial = useTrialOffer();
  const { busy, error, subscribe, bringBack } = usePaywallActions();
  const del = useDeleteAccount();
  // Same confirm as Profile > Delete account. Signed out, the app starts again at the welcome slides.
  const deleteAccount = () => Alert.alert('Delete your account?', "Your account and everything in it are gone for good. This can't be undone.", [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete account', style: 'destructive', onPress: () => del.mutate(undefined, {
      onSuccess: () => router.replace('/welcome'),
      onError: () => Alert.alert("Couldn't delete your account", 'Try again in a moment.'),
    }) },
  ]);

  const ids = ORDER.filter((p) => !offering || offering[p]);
  const pkg = (p: Plan) => offering?.[p] ?? null;
  const price = (p: Plan) => pkg(p)?.product.priceString ?? FALLBACK[p];
  const m = pkg('monthly')?.product.price ?? 3.99, y = pkg('annual')?.product.price ?? 29.99;
  const saving = Math.round((1 - y / (m * 12)) * 100);
  const plans = ids.map((p) => {
    const days = p === 'lifetime' || !trial.known ? null : (trial[p]?.days ?? null);
    return {
      id: p,
      name: copy.paywall.planName[p],
      price: price(p),
      sub: p === 'annual' ? copy.paywall.planSub.annual(pkg('annual')?.product.pricePerMonthString ?? copy.paywall.annualPerMonth) : copy.paywall.planSub[p],
      per: PER[p],
      trial: days,
      tag: p === 'annual' && saving > 0 ? copy.paywall.save(saving) : undefined,
      terms: p === 'lifetime' ? copy.paywall.lifetimeTerms : days ? copy.paywall.trialTerms(days, price(p), PER[p]) : `${price(p)} ${PER[p].replace('/ ', 'a ')}. ${copy.paywall.terms}`,
    };
  });

  return (
    <View style={{ flex: 1 }}>
      <Sky />
      <ObPaywall
        plan={plan}
        plans={plans}
        pick0={Math.max(0, ids.indexOf('annual'))}
        busy={busy}
        error={error}
        onBuy={async (j: number) => { if (await subscribe(pkg(ids[j]!))) onDone(); }}
        onRestore={async () => { if (await bringBack()) onDone(); }}
        onClose={hard ? null : (onClose ?? null)}
        onDelete={hard ? deleteAccount : null}
      />
    </View>
  );
}
