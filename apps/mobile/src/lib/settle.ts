/** Saldo que le queda a un miembro después de registrar un pago. */
export function balanceAfterPayment(
  balances: Record<string, number>,
  fromMemberId: string,
  toMemberId: string,
  amountMinor: number,
): { from: number; to: number } {
  return {
    from: (balances[fromMemberId] ?? 0) + amountMinor,
    to: (balances[toMemberId] ?? 0) - amountMinor,
  };
}

/**
 * Monedas en las que tiene sentido registrar un pago en un grupo: las que tienen saldos
 * pendientes (la del grupo primero) y, siempre, la del grupo.
 */
export function settleCurrencies(balances: readonly { currency: string; balance_minor: number }[], groupCurrency: string): string[] {
  const pending = new Set(balances.filter((b) => b.balance_minor !== 0).map((b) => b.currency));
  pending.delete(groupCurrency);
  return [groupCurrency, ...[...pending].sort()];
}

/** Moneda inicial del pago: la pedida, o la del grupo si tiene deudas, o la primera con deudas. */
export function initialSettleCurrency(
  balances: readonly { currency: string; balance_minor: number }[],
  groupCurrency: string,
  requested?: string,
): string {
  if (requested) return requested;
  const pending = balances.filter((b) => b.balance_minor !== 0).map((b) => b.currency);
  if (pending.length === 0 || pending.includes(groupCurrency)) return groupCurrency;
  return [...pending].sort()[0]!;
}
