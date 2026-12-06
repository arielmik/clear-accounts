import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack } from 'expo-router';
import { createContext, useContext, type ComponentType } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LIST_PANE, useLayout } from '../lib/layout';
import { space, useTheme } from './theme';

/**
 * Pila de pantallas dentro de una pestaña: los detalles se abren acá adentro,
 * así el menú inferior queda siempre visible.
 */
export function TabStack() {
  const theme = useTheme();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: theme.bg },
        headerTintColor: theme.text,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: theme.bg },
        headerBackButtonDisplayMode: 'minimal',
        title: '',
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
    </Stack>
  );
}

const SplitContext = createContext(false);

/** true si la pestaña se está mostrando como lista + detalle (la lista ya está a la izquierda). */
export const useInSplit = () => useContext(SplitContext);

/**
 * Pestaña con lista + detalle en pantallas anchas (web): la lista queda fija a la
 * izquierda y la pila de detalles a la derecha, como en un cliente de correo.
 * En el resto, es la pila de siempre.
 */
export function SplitTabStack({ list: List }: { list: ComponentType }) {
  const theme = useTheme();
  const { split } = useLayout();
  if (!split) return <TabStack />;
  return (
    <SplitContext.Provider value>
      <View style={styles.row}>
        <View style={[styles.list, { borderRightColor: theme.border }]}>
          <List />
        </View>
        <View style={{ flex: 1 }}>
          <TabStack />
        </View>
      </View>
    </SplitContext.Provider>
  );
}

/**
 * Abre un detalle desde la lista. En lista + detalle, reemplaza lo que hubiera en el
 * panel derecho (en vez de apilar un detalle sobre otro).
 */
export function openFromList(href: string, inSplit: boolean) {
  if (inSplit && router.canDismiss()) router.dismissAll();
  router.push(href as never);
}

/** Panel derecho vacío: invita a elegir algo de la lista. */
export function PanePlaceholder({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  const theme = useTheme();
  return (
    <View style={styles.placeholder}>
      <View style={[styles.placeholderIcon, { backgroundColor: theme.card }]}>
        <Ionicons name={icon} size={30} color={theme.muted} />
      </View>
      <Text style={{ color: theme.muted, fontSize: 15, textAlign: 'center', maxWidth: 280 }}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row' },
  list: { width: LIST_PANE, borderRightWidth: StyleSheet.hairlineWidth },
  placeholder: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md, padding: space.xl },
  placeholderIcon: { width: 64, height: 64, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
