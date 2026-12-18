import { useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import { Rhythm } from '@/frost/ui';
import { TabEnter, useFrost } from '@/frost/store';

export default function RhythmScreen() {
  const f = useFrost();
  // Rhythm steps back through past weeks by moving the shared day (that loads its data); open and leave it on today.
  useFocusEffect(useCallback(() => { f.setN(f.today); return () => f.setN(f.today); }, [f.today]));
  return (
    <TabEnter>
      <Rhythm go={f.go} goals={f.goals} loose={f.loose} checks={f.checks} onAmount={f.setAmount} n={f.n} setN={f.setN}
        onItem={(s: any, g: any) => f.setItem({ s, g, n: s.date ?? f.today })}
        onEdit={(r: any) => (r.g.loose ? f.setItem({ s: r.s, g: null, n: f.today }) : f.editGoal(r.g))} />
    </TabEnter>
  );
}
