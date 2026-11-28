import { describe, expect, it } from 'vitest';
import { detectCardBrand, paymentMethodBrand } from '../src/lib/payment-methods';
import type { PaymentMethod } from '../src/lib/types';

describe('detectCardBrand', () => {
  it.each([
    ['Visa Banco Nación', 'visa'],
    ['VISA débito', 'visa'],
    ['Mastercard Galicia', 'mastercard'],
    ['Master Santander', 'mastercard'],
    ['master card', 'mastercard'],
    ['American Express', 'amex'],
    ['American', 'amex'],
    ['Amex Platinum', 'amex'],
    ['Diners Club', 'diners'],
    ['Discover', 'discover'],
    ['JCB', 'jcb'],
    ['PayPal', 'paypal'],
  ])('%s → %s', (name, brand) => {
    expect(detectCardBrand(name)).toBe(brand);
  });

  it('solo palabras enteras: no confunde "Revisar" ni "Mastermind"', () => {
    expect(detectCardBrand('Revisar cuenta')).toBeNull();
    expect(detectCardBrand('Mastermind')).toBeNull();
    expect(detectCardBrand('Efectivo')).toBeNull();
  });

  it('si menciona dos marcas, gana la primera del texto', () => {
    expect(detectCardBrand('Visa o Master')).toBe('visa');
    expect(detectCardBrand('Master o Visa')).toBe('mastercard');
  });

  it('los medios del sistema no llevan logo', () => {
    const m = (owner_id: string | null, name: string): PaymentMethod => ({
      id: 'x', owner_id, system_key: owner_id ? null : 'credit', name, icon: null, sort_order: 0, archived_at: null,
    });
    expect(paymentMethodBrand(m(null, 'Tarjeta de crédito'))).toBeNull();
    expect(paymentMethodBrand(m('u1', 'Visa Galicia'))).toBe('visa');
  });
});
