import FontAwesome from '@expo/vector-icons/FontAwesome';
import type { ComponentProps } from 'react';
import { Text, View } from 'react-native';
import { CARD_BRANDS, paymentMethodBrand, paymentMethodEmoji, type CardBrand } from '../lib/payment-methods';
import type { PaymentMethod } from '../lib/types';

/** Logo de la marca sobre una plaquita blanca (se lee igual en tema claro y oscuro). */
export function CardBrandIcon({ brand, size = 18 }: { brand: CardBrand; size?: number }) {
  const b = CARD_BRANDS[brand];
  return (
    <View
      accessibilityLabel={b.label}
      style={{ backgroundColor: '#FFFFFF', borderRadius: Math.round(size * 0.22), paddingHorizontal: 2, alignItems: 'center', justifyContent: 'center' }}
    >
      <FontAwesome name={b.glyph as ComponentProps<typeof FontAwesome>['name']} size={size} color={b.color} />
    </View>
  );
}

/**
 * Ícono de un medio de pago: si el nombre menciona una marca (Visa, Mastercard, Amex…),
 * su logo; si no, el emoji elegido o el del sistema.
 */
export function PaymentMethodIcon({ method, size = 18 }: { method: PaymentMethod | undefined; size?: number }) {
  const brand = paymentMethodBrand(method);
  if (brand) return <CardBrandIcon brand={brand} size={size} />;
  return <Text style={{ fontSize: size }}>{paymentMethodEmoji(method)}</Text>;
}
