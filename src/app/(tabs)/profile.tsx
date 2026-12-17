import { Alert, Linking } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { Profile, ProfileSheet } from '@/frost/ui';
import { TabEnter, useFrost } from '@/frost/store';
import { useAuth } from '@/lib/auth';
import { useDeleteAccount, useMyProfile, useResetHistory, useSendFeedback, useUpdateProfile } from '@/lib/api';
import { fromAt, toAt } from '@/lib/frostMap';
import { restore } from '@/lib/purchases';
import { registerForPush, unregisterPush } from '@/lib/push';

const FAIL = { title: "Couldn't save that. Try again.", sub: 'Nothing changed' };

export default function ProfileScreen() {
  const f = useFrost();
  const qc = useQueryClient();
  const { session, signOut } = useAuth();
  const userId = session?.user.id;
  const profile = useMyProfile(userId).data;
  const update = useUpdateProfile(userId), reset = useResetHistory(userId), del = useDeleteAccount(), feedback = useSendFeedback(userId);

  const me = {
    name: profile?.display_name ?? '',
    email: session?.user.email ?? '',
    color: profile?.avatar_color ?? null,
    since: profile ? new Date(profile.created_at).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : '',
    notify: !!profile?.push_token,
    quietStart: toAt(profile?.quiet_start ?? '22:00'),
    quietEnd: toAt(profile?.quiet_end ?? '07:00'),
  };
  const save = (patch: Parameters<typeof update.mutate>[0], toast?: { title: string; sub: string }) =>
    update.mutate(patch, { onSuccess: () => toast && f.setToast(toast), onError: () => f.setToast(FAIL) });

  const acts = {
    notify: async (on: boolean) => {
      if (!userId) return;
      if (!on) { await unregisterPush(userId); void qc.invalidateQueries({ queryKey: ['profile'] }); return; }
      const r = await registerForPush(userId);
      void qc.invalidateQueries({ queryKey: ['profile'] });
      if (!r.ok) {
        if (r.reason === 'denied') Alert.alert('Notifications are off', 'Turn them on for Tsumiki in Settings.', [{ text: 'Not now', style: 'cancel' }, { text: 'Open Settings', onPress: () => void Linking.openSettings() }]);
        else f.setToast({ title: "Couldn't turn on reminders", sub: r.reason === 'simulator' ? 'Reminders need a real phone' : 'Try again in a moment' });
      }
    },
    restore: async () => {
      const ok = await restore();
      void qc.invalidateQueries({ queryKey: ['subscribed'] });
      f.setToast(ok ? { title: 'Purchases restored', sub: 'Tsumiki Pro is on' } : { title: 'Nothing to restore', sub: 'No purchase found for this Apple ID' });
    },
    manage: () => void Linking.openURL('https://apps.apple.com/account/subscriptions'),
    feedback: (message: string) => feedback.mutate({ message, replyWanted: false }, {
      onSuccess: () => f.setToast({ title: 'Got it', sub: 'Every one of these gets read.' }),
      onError: () => f.setToast({ title: "Couldn't send that", sub: 'Try again in a moment' }),
    }),
    signOut: () => void signOut(),
    deleteData: () => reset.mutate(undefined, {
      onSuccess: () => f.setToast({ title: 'Your data is deleted', sub: 'Your account is still here' }),
      onError: () => f.setToast({ title: "Couldn't delete everything", sub: 'Try again in a moment' }),
    }),
    deleteAccount: () => del.mutate(undefined, { onError: () => f.setToast({ title: "Couldn't delete your account", sub: 'Try again in a moment' }) }),
  };

  return (
    <TabEnter>
      <Profile me={me} toast={f.setToast} goals={f.goals} loose={f.loose} checks={f.checks} acts={acts}
        setMe={(d: { quietStart?: string; quietEnd?: string }) => save({
          ...(d.quietStart && { quietStart: fromAt(d.quietStart) }), ...(d.quietEnd && { quietEnd: fromAt(d.quietEnd) }),
        })}
        onEditMe={() => f.setSheet(
          <ProfileSheet key="me" me={me} onClose={() => f.setSheet(null)} onSave={(x: typeof me) => {
            f.setSheet(null);
            save({ displayName: x.name, ...(x.color && { avatarColor: x.color }) }, { title: 'Profile saved', sub: x.name });
          }} />,
        )} />
    </TabEnter>
  );
}
