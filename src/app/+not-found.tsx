import { Redirect } from 'expo-router';

import { useAuth } from '@/lib/auth';

/** "/" and old links (crews, habits, notes, invites moved to src/legacy) land on My Day, or on welcome when signed out. */
export default function NotFound() {
  const { session } = useAuth();
  return <Redirect href={session ? '/my-day' : '/welcome'} />;
}
