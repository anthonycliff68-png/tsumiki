import { GoalsTab } from '@/frost/ui';
import { TabEnter, useFrost } from '@/frost/store';

export default function PlansScreen() {
  const f = useFrost();
  return (
    <TabEnter>
      <GoalsTab goals={f.goals} loose={f.loose} checks={f.checks} toggle={f.toggle} onItem={f.setItem} onNew={f.newGoal}
        onEdit={f.editGoal} onLog={f.logAmount} onDelete={f.deleteGoal} onDrop={f.dropStep} onSubs={f.setSubs} />
    </TabEnter>
  );
}
