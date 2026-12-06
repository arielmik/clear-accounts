import { SplitTabStack } from '../../../components/TabStack';
import GroupsScreen from '../../../screens/GroupsScreen';

/**
 * La lista (index) queda siempre en la base de la pila: si se abre un detalle desde
 * otra pestaña (ej. un grupo desde Inicio), "atrás" y tocar la pestaña llevan a la lista.
 */
export const unstable_settings = { initialRouteName: 'index' };

/** En notebook: la lista de grupos a la izquierda y el grupo elegido a la derecha. */
export default function GroupsLayout() {
  return <SplitTabStack list={GroupsScreen} />;
}
