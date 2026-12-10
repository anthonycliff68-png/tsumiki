import { router } from 'expo-router';
import type { ReactNode } from 'react';

import { Paywall } from '@/components/Paywall';
import { useAccess, useMustSubscribe, useOffering, useTrialOffer } from '@/lib/access';
import { usePaywallActions } from '@/lib/paywallActions';
import { copy } from '@/copy';

/**
 * Stands in front of the app for a new account with no Pro. There is no Free
 * plan behind it for them (see FREE_BEFORE).
 *
 * It wraps the tabs rather than living inside them, so nobody sees their day
 * and then has it taken away. The one way out other than paying is deleting
 * the account, which Apple requires to stay reachable.
 *
 * Setting up comes first: the tabs redirect to it before this renders, so
 * someone meets the price with their day already built.
 */
export function PaywallGate({ children }: { children: ReactNode }) {
  const gated = useMustSubscribe();
  const { access } = useAccess();
  const offering = useOffering();
  const trial = useTrialOffer();
  const { busy, error, subscribe, bringBack } = usePaywallActions();

  if (!gated) return <>{children}</>;

  return (
    <Paywall
      access={access}
      offering={offering.data}
      busy={busy}
      error={error}
      onSubscribe={(pkg) => void subscribe(pkg)}
      onRestore={() => void bringBack()}
      dismissLabel={copy.paywall.deleteAccount}
      onDismiss={() => router.push('/delete-account')}
      closable={false}
      free={false}
      trial={trial}
    />
  );
}
