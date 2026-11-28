import { Stack } from 'expo-router';
import { useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { fonts, radius, space, useTheme } from '../components/theme';
import { Button, Empty, Input, Label, Loading, Row, Screen } from '../components/ui';
import { t } from '../i18n';
import { createPaymentMethod, removePaymentMethod, updatePaymentMethod } from '../lib/api';
import { confirm } from '../lib/confirm';
import { useUserId } from '../lib/auth';
import { friendlyError } from '../lib/errors';
import { CardBrandIcon, PaymentMethodIcon } from '../components/PaymentMethodIcon';
import { CARD_BRANDS, detectCardBrand, paymentMethodEmoji } from '../lib/payment-methods';
import { useInvalidatePaymentMethods, usePaymentMethods, useRefreshAll } from '../lib/queries';
import type { PaymentMethod } from '../lib/types';

/** Primer emoji (o caracter) de lo que escriba el usuario. */
function firstGlyph(text: string): string | null {
  return Array.from(text.trim())[0] ?? null;
}

/** Medios de pago propios: crear, renombrar y archivar (igual que "Mis categorías"). */
export default function PaymentMethodsScreen() {
  const theme = useTheme();
  const userId = useUserId();
  const methods = usePaymentMethods();
  const invalidate = useInvalidatePaymentMethods();
  const refreshAll = useRefreshAll();
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('');
  const [editing, setEditing] = useState<{ id: string; name: string; emoji: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const all = methods.data ?? [];
  const system = all.filter((m) => m.owner_id === null);
  const mine = all.filter((m) => m.owner_id === userId);
  const active = mine.filter((m) => !m.archived_at);
  const archived = mine.filter((m) => !!m.archived_at);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      await invalidate();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  const add = () =>
    run(async () => {
      await createPaymentMethod({ ownerId: userId, name: name.trim(), icon: firstGlyph(emoji) });
      setName('');
      setEmoji('');
    });

  /** Elimina si nunca se usó; si no, la base lo archiva y se explica por qué. */
  async function removeItem(m: PaymentMethod) {
    if (!(await confirm(t.paymentMethods.confirmRemove(m.name), t.categories.remove, t.common.cancel))) return;
    await run(async () => {
      const r = await removePaymentMethod(m.id);
      setNotice(r.result === 'deleted' ? t.paymentMethods.removed(m.name) : t.paymentMethods.archivedBecause(m.name, r.expenses));
    });
  }

  const renderRow = (m: PaymentMethod, i: number) => {
    const isEditing = editing?.id === m.id;
    const isArchived = !!m.archived_at;
    return (
      <View key={m.id} style={{ borderTopWidth: i === 0 ? 0 : 1, borderTopColor: theme.border }}>
        {isEditing ? (
          <View style={{ padding: space.md, gap: space.sm }}>
            <Row>
              <IconField name={editing.name} emoji={editing.emoji} onChangeEmoji={(v) => setEditing({ ...editing, emoji: v })} />
              <Input
                style={{ flex: 1 }}
                value={editing.name}
                onChangeText={(v) => setEditing({ ...editing, name: v })}
                accessibilityLabel={t.categories.name}
                autoFocus
              />
            </Row>
            <Row>
              <View style={{ flex: 1 }}>
                <Button title={t.common.cancel} variant="secondary" onPress={() => setEditing(null)} />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  title={t.categories.save}
                  loading={busy}
                  disabled={!editing.name.trim()}
                  onPress={() =>
                    run(async () => {
                      await updatePaymentMethod(m.id, { name: editing.name.trim(), icon: firstGlyph(editing.emoji) });
                      setEditing(null);
                    })
                  }
                />
              </View>
            </Row>
          </View>
        ) : (
          <Row style={{ paddingHorizontal: space.md, paddingVertical: space.sm + 2, gap: space.md }}>
            <Pressable
              accessibilityRole="button"
              accessibilityHint={t.categories.tapToEdit}
              onPress={() => setEditing({ id: m.id, name: m.name, emoji: m.icon ?? '' })}
              style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, opacity: pressed ? 0.6 : 1 })}
            >
              <View style={[styles.emojiTile, { backgroundColor: theme.bg, opacity: isArchived ? 0.5 : 1 }]}>
                <PaymentMethodIcon method={m} size={20} />
              </View>
              <Text style={{ flex: 1, color: isArchived ? theme.muted : theme.text, fontSize: 15, fontWeight: '600' }} numberOfLines={1}>
                {m.name}
              </Text>
            </Pressable>
            {isArchived ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${t.categories.restore}: ${m.name}`}
                hitSlop={8}
                disabled={busy}
                onPress={() => run(() => updatePaymentMethod(m.id, { archived_at: null }))}
                style={({ pressed }) => [styles.iconButton, { backgroundColor: theme.bg, opacity: pressed ? 0.6 : 1 }]}
              >
                <Ionicons name="arrow-undo-outline" size={18} color={theme.text} />
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${t.categories.remove}: ${m.name}`}
              hitSlop={8}
              disabled={busy}
              onPress={() => void removeItem(m)}
              style={({ pressed }) => [styles.iconButton, { backgroundColor: theme.bg, opacity: pressed ? 0.6 : 1 }]}
            >
              <Ionicons name="trash-outline" size={18} color={theme.negative} />
            </Pressable>
          </Row>
        )}
      </View>
    );
  };

  return (
    <Screen edges={[]} onRefresh={refreshAll}>
      <Stack.Screen options={{ title: t.paymentMethods.title }} />
      <Text style={{ color: theme.muted, fontSize: 14 }}>{t.paymentMethods.note}</Text>

      <View style={[styles.newCard, { backgroundColor: theme.card }]}>
        <Text style={{ color: theme.text, fontFamily: fonts.displayBold, fontSize: 17 }}>{t.paymentMethods.new}</Text>
        <Row>
          <IconField name={name} emoji={emoji} onChangeEmoji={setEmoji} />
          <Input
            style={{ flex: 1 }}
            value={name}
            onChangeText={setName}
            placeholder={t.paymentMethods.namePlaceholder}
            accessibilityLabel={t.categories.name}
          />
        </Row>
        {detectCardBrand(name) ? (
          <Text style={{ color: theme.muted, fontSize: 13 }}>{t.paymentMethods.brandDetected(CARD_BRANDS[detectCardBrand(name)!].label)}</Text>
        ) : null}
        <Button title={t.categories.add} onPress={add} loading={busy && !editing} disabled={!name.trim()} />
      </View>

      {error ? <Text style={{ color: theme.negative, fontSize: 15, fontWeight: '600' }}>{error}</Text> : null}
      {notice ? (
        <View style={[styles.notice, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Ionicons name="information-circle-outline" size={20} color={theme.text} />
          <Text style={{ color: theme.text, fontSize: 15, flex: 1 }}>{notice}</Text>
        </View>
      ) : null}
      {methods.isLoading ? <Loading /> : null}
      {methods.data && mine.length === 0 ? <Empty>{t.paymentMethods.empty}</Empty> : null}

      {active.length > 0 ? (
        <View style={{ gap: space.sm }}>
          <Label>{t.paymentMethods.mine(active.length)}</Label>
          <View style={[styles.list, { backgroundColor: theme.card }]}>{active.map(renderRow)}</View>
        </View>
      ) : null}
      {archived.length > 0 ? (
        <View style={{ gap: space.sm }}>
          <Label>{t.paymentMethods.archivedList(archived.length)}</Label>
          <View style={[styles.list, { backgroundColor: theme.card }]}>{archived.map(renderRow)}</View>
        </View>
      ) : null}
      {system.length > 0 ? (
        <View style={{ gap: space.sm }}>
          <Label>{t.paymentMethods.system}</Label>
          <Text style={{ color: theme.muted, fontSize: 14 }}>
            {system.map((m) => `${paymentMethodEmoji(m)} ${m.name}`).join('   ')}
          </Text>
        </View>
      ) : null}
    </Screen>
  );
}

/**
 * Ícono del medio de pago mientras se escribe: si el nombre menciona una marca
 * (Visa, Mastercard, Amex…) se muestra su logo; si no, se puede elegir un emoji.
 */
function IconField({ name, emoji, onChangeEmoji }: { name: string; emoji: string; onChangeEmoji: (v: string) => void }) {
  const theme = useTheme();
  const brand = detectCardBrand(name);
  if (brand)
    return (
      <View style={[styles.emojiInput, styles.brandTile, { backgroundColor: theme.bg, borderColor: theme.border }]}>
        <CardBrandIcon brand={brand} size={26} />
      </View>
    );
  return <Input style={styles.emojiInput} value={emoji} onChangeText={onChangeEmoji} placeholder="💳" accessibilityLabel={t.categories.emoji} />;
}

const styles = StyleSheet.create({
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, borderWidth: 1, borderRadius: radius.md, padding: space.md },
  brandTile: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: radius.md },
  newCard: { borderRadius: radius.lg, padding: space.lg, gap: space.md },
  list: { borderRadius: radius.lg, overflow: 'hidden' },
  emojiInput: { width: 56, textAlign: 'center', fontSize: 22, paddingHorizontal: 0 },
  emojiTile: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  iconButton: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
