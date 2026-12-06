import { SplitTabStack } from '../../../components/TabStack';
import LedgerScreen from '../../../screens/LedgerScreen';

/**
 * La lista (index) queda siempre en la base de la pila: si se abre un detalle desde
 * otra pestaña (ej. un grupo desde Inicio), "atrás" y tocar la pestaña llevan a la lista.
 */
export const unstable_settings = { initialRouteName: 'index' };

/** En notebook: la lista de gastos a la izquierda y el detalle a la derecha. */
export default function LedgerLayout() {
  return <SplitTabStack list={LedgerScreen} />;
}
