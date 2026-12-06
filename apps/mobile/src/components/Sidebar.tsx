import Ionicons from '@expo/vector-icons/Ionicons';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, StyleSheet, Text, View, type PressableStateCallbackType } from 'react-native';
import { t } from '../i18n';
import { fonts, radius, space, useTheme } from './theme';

export const SIDEBAR_WIDTH = 240;

/** En web, Pressable informa también si el mouse está encima. */
type State = PressableStateCallbackType & { hovered?: boolean };

/**
 * Navegación de escritorio: reemplaza la barra de pestañas de abajo por una barra
 * lateral, con el botón de "Nuevo gasto" arriba de todo (en lugar del + flotante).
 */
export function Sidebar({ state, descriptors, emitter, navigateToTab, onNewExpense }: BottomTabBarProps & { onNewExpense: () => void }) {
  const theme = useTheme();
  return (
    <View style={[styles.bar, { backgroundColor: theme.bg, borderRightColor: theme.border }]}>
      <Text style={[styles.brand, { color: theme.text }]}>Clear Accounts</Text>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.expense.new}
        onPress={onNewExpense}
        style={({ pressed, hovered }: State) => [
          styles.newButton,
          { backgroundColor: theme.accent, opacity: pressed ? 0.85 : hovered ? 0.92 : 1 },
        ]}
      >
        <Ionicons name="add" size={22} color={theme.accentText} />
        <Text style={[styles.newText, { color: theme.accentText }]}>{t.expense.new}</Text>
        <View style={[styles.kbd, { borderColor: theme.accentText }]}>
          <Text style={{ color: theme.accentText, fontSize: 11, fontWeight: '700' }}>N</Text>
        </View>
      </Pressable>

      <View style={{ gap: 2 }}>
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key]!;
          const focused = state.index === index;
          const color = focused ? theme.text : theme.muted;
          const label = typeof options.title === 'string' ? options.title : route.name;
          const onPress = () => {
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigateToTab(route.key);
          };
          return (
            <Pressable
              key={route.key}
              accessibilityRole="link"
              accessibilityState={{ selected: focused }}
              onPress={onPress}
              style={({ hovered }: State) => [
                styles.item,
                { backgroundColor: focused ? theme.chip : hovered ? theme.card : 'transparent' },
              ]}
            >
              {options.tabBarIcon?.({ focused, color, size: 22 })}
              <Text style={[styles.label, { color, fontWeight: focused ? '700' : '600' }]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    width: SIDEBAR_WIDTH,
    height: '100%',
    borderRightWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: space.md,
    paddingTop: space.xl,
    gap: space.lg,
  },
  brand: { fontFamily: fonts.display, fontSize: 22, letterSpacing: -0.5, paddingHorizontal: space.sm },
  newButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderRadius: radius.md,
    paddingVertical: 12,
    paddingHorizontal: space.md,
  },
  newText: { fontSize: 15, fontWeight: '700', flex: 1 },
  kbd: { borderWidth: 1, borderRadius: 5, paddingHorizontal: 5, paddingVertical: 1, opacity: 0.8 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderRadius: radius.md,
    paddingVertical: 10,
    paddingHorizontal: space.md,
  },
  label: { fontSize: 15 },
});
