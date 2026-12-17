import { Rhythm } from '@/frost/ui';
import { TabEnter, useFrost } from '@/frost/store';

export default function RhythmScreen() {
  const f = useFrost();
  return (
    <TabEnter>
      <Rhythm go={f.go} goals={f.goals} loose={f.loose} checks={f.checks} onAmount={f.setAmount}
        onEdit={(r: any) => (r.g.loose ? f.setItem({ s: r.s, g: null, n: f.today }) : f.editGoal(r.g))} />
    </TabEnter>
  );
}
