import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';
import { FlatList, Modal, Platform, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { t } from '../i18n';
import { currencyInfo, currencyName, orderWithFrequent, searchCurrencies, type Currency } from '../lib/currencies';
import { useRecentCurrencies } from '../lib/recent-currencies';
import { fonts, radius, space, useTheme } from './theme';
import { Input } from './ui';

type Item = { kind: 'header'; title: string } | { kind: 'currency'; currency: Currency };

/**
 * Selector de moneda a pantalla completa: buscador por código o nombre y, arriba,
 * las frecuentes (las que pasa quien lo usa + las últimas elegidas en este dispositivo).
 */
export function CurrencyPickerModal({
  visible,
  value,
  frequent = [],
  onSelect,
  onClose,
}: {
  visible: boolean;
  value: string;
  /** Monedas a mostrar primero (por ejemplo, la del grupo y la del perfil). */
  frequent?: readonly (string | null | undefined)[];
  onSelect: (code: string) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const [query, setQuery] = useState('');
  const [recent, remember] = useRecentCurrencies();

  const items = useMemo((): Item[] => {
    if (query.trim()) return searchCurrencies(query).map((c) => ({ kind: 'currency', currency: c }));
    const { frequent: top, rest } = orderWithFrequent([...frequent, ...recent]);
    const topItems = top.map((code): Item => ({ kind: 'currency', currency: currencyInfo(code) ?? { code, name: code, symbol: code, digits: 2 } }));
    return [
      ...(topItems.length ? [{ kind: 'header', title: t.currency.frequent } as Item, ...topItems] : []),
      { kind: 'header', title: t.currency.all },
      ...rest.map((c): Item => ({ kind: 'currency', currency: c })),
    ];
  }, [query, frequent, recent]);

  const close = () => {
    setQuery('');
    onClose();
  };
  const choose = (code: string) => {
    remember(code);
    setQuery('');
    onSelect(code);
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : undefined}
      onRequestClose={close}
    >
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }} edges={Platform.OS === 'ios' ? ['bottom'] : ['top', 'bottom']}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: space.lg, paddingBottom: space.sm }}>
          <Text style={{ color: theme.text, fontFamily: fonts.displayBold, fontSize: 20 }}>{t.currency.title}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t.common.close} onPress={close} hitSlop={12}>
            <Ionicons name="close" size={26} color={theme.text} />
          </Pressable>
        </View>
        <View style={{ paddingHorizontal: space.lg, paddingBottom: space.sm }}>
          <Input
            value={query}
            onChangeText={setQuery}
            placeholder={t.currency.search}
            accessibilityLabel={t.currency.search}
            autoCorrect={false}
            autoCapitalize="none"
            clearButtonMode="while-editing"
          />
        </View>
        <FlatList
          data={items}
          keyboardShouldPersistTaps="handled"
          keyExtractor={(it, i) => (it.kind === 'header' ? `h-${it.title}` : `${it.currency.code}-${i}`)}
          initialNumToRender={24}
          ListEmptyComponent={<Text style={{ color: theme.muted, padding: space.lg }}>{t.currency.noResults}</Text>}
          renderItem={({ item }) =>
            item.kind === 'header' ? (
              <Text style={{ color: theme.muted, fontSize: 12, fontWeight: '800', textTransform: 'uppercase', paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.xs }}>
                {item.title}
              </Text>
            ) : (
              <CurrencyRow currency={item.currency} selected={item.currency.code === value} onPress={() => choose(item.currency.code)} />
            )
          }
        />
      </SafeAreaView>
    </Modal>
  );
}

function CurrencyRow({ currency, selected, onPress }: { currency: Currency; selected: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${currency.name} (${currency.code})`}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        paddingVertical: 12,
        paddingHorizontal: space.lg,
        backgroundColor: pressed ? theme.chip : 'transparent',
      })}
    >
      <Text style={{ color: theme.text, fontWeight: '800', fontSize: 15, width: 48, fontVariant: ['tabular-nums'] }}>{currency.code}</Text>
      <Text style={{ color: theme.text, fontSize: 15, flex: 1 }} numberOfLines={1}>
        {currency.name}
      </Text>
      {currency.symbol !== currency.code ? <Text style={{ color: theme.muted, fontSize: 14 }}>{currency.symbol}</Text> : null}
      {selected ? <Ionicons name="checkmark" size={20} color={theme.primary} /> : null}
    </Pressable>
  );
}

/** Campo que muestra la moneda elegida y abre el selector. */
export function CurrencyField({
  value,
  onChange,
  frequent,
  disabled,
}: {
  value: string;
  onChange: (code: string) => void;
  frequent?: readonly (string | null | undefined)[];
  disabled?: boolean;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t.currency.title}: ${currencyName(value)}`}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.md,
          borderWidth: 1,
          borderColor: theme.border,
          borderRadius: radius.md,
          paddingVertical: 12,
          paddingHorizontal: space.md,
          backgroundColor: theme.bg,
          opacity: disabled ? 0.5 : 1,
        }}
      >
        <Text style={{ color: theme.text, fontWeight: '800', fontSize: 15 }}>{value}</Text>
        <Text style={{ color: theme.muted, fontSize: 15, flex: 1 }} numberOfLines={1}>
          {currencyName(value)}
        </Text>
        <Ionicons name="chevron-forward" size={18} color={theme.muted} />
      </Pressable>
      <CurrencyPickerModal
        visible={open}
        value={value}
        frequent={frequent}
        onClose={() => setOpen(false)}
        onSelect={(code) => {
          setOpen(false);
          onChange(code);
        }}
      />
    </>
  );
}


