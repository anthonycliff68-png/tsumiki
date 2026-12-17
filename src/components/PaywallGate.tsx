import type { ReactNode } from 'react';

import { Paywall } from '@/components/Paywall';
import { useMustSubscribe } from '@/lib/access';

/**
 * Stands in front of the app for a new account with no Pro. There is no Free
 * plan behind it for them (see FREE_BEFORE).
 *
 * It wraps the tabs rather than living inside them, so nobody sees their day
 * and then has it taken away. The one way out other than paying is deleting
 * the account, which Apple requires to stay reachable. Once Pro is confirmed
 * the gate opens by itself (the purchase refetches access), so onDone has nothing to do.
 */
export function PaywallGate({ children }: { children: ReactNode }) {
  const gated = useMustSubscribe();
  if (!gated) return <>{children}</>;
  return <Paywall hard onDone={() => {}} />;
}
