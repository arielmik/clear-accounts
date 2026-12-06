import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { t } from '../i18n';
import { DIALOG_MAX } from '../lib/layout';
import { fonts, radius, space, useTheme } from './theme';

/**
 * Marco de diálogo para los formularios en pantallas grandes: tarjeta centrada sobre
 * la pantalla de atrás (que sigue visible), cierre con la X, tocando afuera o con Esc.
 */
/** Cierra el diálogo; si se entró directo por la URL (no hay a dónde volver), va al Inicio. */
function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

export function Dialog({ title, children }: { title?: string; children: ReactNode }) {
  const theme = useTheme();

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    // En fase de captura: así funciona aunque el foco esté en un campo de texto.
    globalThis.addEventListener?.('keydown', onKey, true);
    return () => globalThis.removeEventListener?.('keydown', onKey, true);
  }, []);

  return (
    <View style={styles.overlay}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.common.cancel}
        onPress={close}
        style={[StyleSheet.absoluteFill, styles.backdrop, { cursor: 'default' } as object]}
      />
      {/* Los formularios con título son cortos: menos alto que el de carga de gastos. */}
      <View style={[styles.card, { backgroundColor: theme.bg, borderColor: theme.border, maxHeight: title ? 680 : 820 }]}>
        {title ? (
          <View style={[styles.header, { borderBottomColor: theme.border }]}>
            <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
              {title}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t.common.cancel} onPress={close} hitSlop={8}>
              <Ionicons name="close" size={24} color={theme.muted} />
            </Pressable>
          </View>
        ) : null}
        <View style={{ flex: 1 }}>{children}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl },
  backdrop: { backgroundColor: 'rgba(14, 11, 20, 0.45)' },
  card: {
    width: '100%',
    maxWidth: DIALOG_MAX,
    height: '100%',
    borderRadius: radius.xl,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 40,
    shadowOffset: { width: 0, height: 16 },
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: { fontFamily: fonts.displayBold, fontSize: 18, flexShrink: 1 },
});
