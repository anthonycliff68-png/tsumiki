import { useEffect } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { MyDay } from '@/frost/ui';
import { TabEnter, useFrost } from '@/frost/store';

export default function MyDayScreen() {
  const f = useFrost();
  // The brain dump lands here after Add (dumped = the folders its notes went to).
  const { dumped, at } = useLocalSearchParams<{ dumped?: string; at?: string }>();
  useEffect(() => {
    if (at) f.setToast({ title: 'Added from your brain dump', sub: dumped ? `Notes filed in ${dumped.split(',').join(', ')}` : 'It is on your day' });
  }, [at]);
  return (
    <TabEnter>
      <MyDay view={f.view} setView={f.setView} n={f.n} setN={f.setN} go={f.go} goals={f.goals} loose={f.loose} checks={f.checks}
        toggle={f.check} onItem={f.setItem} onSubs={f.setSubs} onFocus={(i: { key: string }) => f.setFocusKey(i.key)}
        onDrop={f.dropStep} onMove={f.moveItem} onGoal={f.editGoal} />
    </TabEnter>
  );
}
