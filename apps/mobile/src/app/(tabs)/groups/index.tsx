import { PanePlaceholder, useInSplit } from '../../../components/TabStack';
import { t } from '../../../i18n';
import GroupsScreen from '../../../screens/GroupsScreen';

export default function GroupsIndex() {
  // En lista + detalle, la lista ya está a la izquierda: acá va el panel vacío.
  return useInSplit() ? <PanePlaceholder icon="people-outline" text={t.groups.pickGroup} /> : <GroupsScreen />;
}
