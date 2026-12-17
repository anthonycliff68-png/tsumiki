import { router } from 'expo-router';

import { Paywall } from '@/components/Paywall';

/** The Frost paywall over the app, from a Free limit or brain dump. Free stays behind it, so it can close. */
export default function ProRoute() {
  return <Paywall hard={false} onClose={() => router.back()} onDone={() => router.back()} />;
}
