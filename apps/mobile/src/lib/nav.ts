import { router, useSegments } from 'expo-router';

/**
 * Prefijo de la pestaña actual ('' para Inicio, '/groups', '/ledger'), para
 * abrir detalles dentro de la misma pestaña y que el menú inferior siga visible.
 */
export function useTabBase(): '' | '/groups' | '/ledger' {
  const segments = useSegments() as string[];
  if (segments.includes('groups')) return '/groups';
  if (segments.includes('ledger')) return '/ledger';
  return '';
}

/**
 * Abrir un grupo (o un gasto) en la pestaña Grupos desde cualquier lado.
 *
 * `withAnchor` deja la lista de grupos (index) debajo en la pila. Sin esto, si la
 * pestaña Grupos todavía no se había abierto (ej. la app arrancó desde una
 * notificación), expo-router crea la pila solo con el detalle: "atrás" volvía a la
 * pantalla anterior y tocar "Grupos" mostraba de nuevo el detalle en vez de la lista.
 */
export function openGroup(groupId: string, mode: 'push' | 'replace' = 'push') {
  router[mode](`/groups/${groupId}`, { withAnchor: true });
}

export function openGroupExpense(expenseId: string) {
  router.push(`/groups/expense/${expenseId}`, { withAnchor: true });
}
