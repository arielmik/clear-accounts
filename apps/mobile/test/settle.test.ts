import { describe, expect, it } from 'vitest';
import { initialSettleCurrency, settleCurrencies } from '../src/lib/settle';

const b = (currency: string, balance_minor: number) => ({ currency, balance_minor });

describe('settleCurrencies', () => {
  it('la del grupo siempre primero, después las que tienen deudas', () => {
    expect(settleCurrencies([b('USD', 10), b('ARS', 0), b('EUR', -3)], 'ARS')).toEqual(['ARS', 'EUR', 'USD']);
    expect(settleCurrencies([], 'ARS')).toEqual(['ARS']);
  });
});

describe('initialSettleCurrency', () => {
  it('respeta la pedida', () => {
    expect(initialSettleCurrency([b('ARS', 5)], 'ARS', 'USD')).toBe('USD');
  });
  it('la del grupo si tiene deudas o si no hay ninguna', () => {
    expect(initialSettleCurrency([b('ARS', 5), b('USD', 1)], 'ARS')).toBe('ARS');
    expect(initialSettleCurrency([], 'ARS')).toBe('ARS');
  });
  it('si solo hay deudas en otra moneda, esa', () => {
    expect(initialSettleCurrency([b('ARS', 0), b('USD', -4)], 'ARS')).toBe('USD');
  });
});
