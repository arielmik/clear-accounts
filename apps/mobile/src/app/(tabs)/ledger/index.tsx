import { PanePlaceholder, useInSplit } from '../../../components/TabStack';
import { t } from '../../../i18n';
import LedgerScreen from '../../../screens/LedgerScreen';

export default function LedgerIndex() {
  // En lista + detalle, la lista ya está a la izquierda: acá va el panel vacío.
  return useInSplit() ? <PanePlaceholder icon="receipt-outline" text={t.ledger.pickExpense} /> : <LedgerScreen />;
}
