import { normalize } from './ledger-filters';
import type { PaymentMethod } from './types';

const ICONS: Record<string, string> = { cash: '💵', debit: '💳', credit: '💳', transfer: '🏦', wallet: '📱' };

/** Marcas de tarjeta / billetera que se reconocen por el nombre del medio de pago. */
export type CardBrand = 'amex' | 'mastercard' | 'visa' | 'diners' | 'discover' | 'jcb' | 'paypal';

/**
 * Datos de cada marca: glifo del set FontAwesome de @expo/vector-icons, color de la marca
 * y nombre para lectores de pantalla.
 */
export const CARD_BRANDS: Record<CardBrand, { glyph: string; color: string; label: string }> = {
  amex: { glyph: 'cc-amex', color: '#006FCF', label: 'American Express' },
  mastercard: { glyph: 'cc-mastercard', color: '#EB001B', label: 'Mastercard' },
  visa: { glyph: 'cc-visa', color: '#1A1F71', label: 'Visa' },
  diners: { glyph: 'cc-diners-club', color: '#0079BE', label: 'Diners Club' },
  discover: { glyph: 'cc-discover', color: '#FF6000', label: 'Discover' },
  jcb: { glyph: 'cc-jcb', color: '#0B4EA2', label: 'JCB' },
  paypal: { glyph: 'cc-paypal', color: '#003087', label: 'PayPal' },
};

/** Palabras (ya normalizadas: sin tildes, en minúscula) que identifican cada marca. */
const PATTERNS: [CardBrand, RegExp][] = [
  ['amex', /\b(amex|american( express)?)\b/],
  ['mastercard', /\b(master ?card|master)\b/],
  ['visa', /\bvisa\b/],
  ['diners', /\bdiners\b/],
  ['discover', /\bdiscover\b/],
  ['jcb', /\bjcb\b/],
  ['paypal', /\bpay ?pal\b/],
];

/**
 * Marca mencionada en el nombre ("Visa Galicia" → visa, "Amex Platinum" → amex).
 * Si aparecen varias, gana la que está primero en el texto. null si no hay ninguna.
 */
export function detectCardBrand(name: string): CardBrand | null {
  const text = normalize(name);
  let best: { brand: CardBrand; at: number } | null = null;
  for (const [brand, re] of PATTERNS) {
    const m = re.exec(text);
    if (m && (!best || m.index < best.at)) best = { brand, at: m.index };
  }
  return best?.brand ?? null;
}

/** Marca de un medio de pago: solo para los propios (los del sistema son genéricos). */
export function paymentMethodBrand(m: PaymentMethod | undefined): CardBrand | null {
  return m?.owner_id ? detectCardBrand(m.name) : null;
}

/** Emoji del medio de pago: el elegido (propios) o el del sistema. */
export function paymentMethodEmoji(m: PaymentMethod | undefined): string {
  return m?.icon || (m?.system_key && ICONS[m.system_key]) || '💸';
}

/** Medios elegibles al cargar un gasto: los activos, más el ya elegido aunque esté archivado. */
export function selectablePaymentMethods(all: readonly PaymentMethod[], currentId: string | null): PaymentMethod[] {
  return all.filter((m) => !m.archived_at || m.id === currentId);
}
