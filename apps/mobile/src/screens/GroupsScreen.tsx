import { router, usePathname } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Avatar } from '../components/Avatar';
import { Money } from '../components/Money';
import { openFromList, useInSplit } from '../components/TabStack';
import { fonts, space, useTheme } from '../components/theme';
import { groupColorKey, groupColorValue } from '../lib/group-colors';
import { Button, Card, Empty, ErrorState, Loading, Row, Screen, Title } from '../components/ui';
import { t } from '../i18n';
import { useUserId } from '../lib/auth';
import { myGroupBalances } from '../lib/home';
import { useBalances, useGroups, useRefreshAll } from '../lib/queries';

export default function Groups() {
  const theme = useTheme();
  const userId = useUserId();
  const groups = useGroups();
  const balances = useBalances();
  const refreshAll = useRefreshAll();
  const inSplit = useInSplit();
  const pathname = usePathname();
  const shared = (groups.data ?? []).filter((g) => g.kind !== 'personal');

  // Todas las monedas con saldo, no solo la del grupo (un gasto en otra moneda no puede quedar oculto).
  const myBalance = useMemo(() => myGroupBalances(groups.data ?? [], balances.data ?? [], userId), [groups.data, balances.data, userId]);

  return (
    <Screen onRefresh={refreshAll}>
      <Title>{t.groups.title}</Title>
      {groups.isLoading ? <Loading /> : null}
      {groups.error ? <ErrorState error={groups.error} onRetry={() => groups.refetch()} /> : null}
      {groups.data && shared.length === 0 ? <Empty>{t.groups.empty}</Empty> : null}
      {shared.map((g) => {
        const lines = myBalance.get(g.id) ?? [];
        const shown = lines.length ? lines : [{ currency: g.currency, minor: 0 }];
        return (
          <Pressable key={g.id} onPress={() => openFromList(`/groups/${g.id}`, inSplit)}>
            <Card
              style={[
                { backgroundColor: groupColorValue(groupColorKey(g), theme) },
                // En lista + detalle, se marca el grupo abierto a la derecha.
                inSplit
                  ? { borderWidth: 2, borderColor: pathname === `/groups/${g.id}` ? theme.onGroup : 'transparent' }
                  : null,
              ]}
            >
              <Row style={{ justifyContent: 'space-between', gap: space.md }}>
                <Avatar path={g.image_path} size={48} name={g.name} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.onGroup, fontSize: 18, fontFamily: fonts.displayBold }}>{g.name}</Text>
                  <Text style={{ color: theme.onGroup, opacity: 0.7 }}>
                    {t.groups.kinds[g.kind as keyof typeof t.groups.kinds]} · {g.group_members.length} {t.groups.members.toLowerCase()}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 2 }}>
                  {shown.map((b) => (
                    <View key={b.currency} style={{ alignItems: 'flex-end' }}>
                      <Text style={{ color: theme.onGroup, opacity: 0.7, fontSize: 12 }}>
                        {b.minor > 0 ? t.home.owedToYou : b.minor < 0 ? t.home.youOwe : ''}
                      </Text>
                      <Money minor={b.minor} currency={b.currency} style={{ color: theme.onGroup, fontWeight: '800' }} />
                    </View>
                  ))}
                </View>
              </Row>
            </Card>
          </Pressable>
        );
      })}
      <View style={{ marginTop: space.sm }}>
        <Button title={t.groups.new} variant="secondary" onPress={() => router.push('/group-form')} />
      </View>
    </Screen>
  );
}
