import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { t } from '../i18n';
import { CONTENT_MAX, useLayout } from '../lib/layout';
import { fonts, radius, space, useTheme } from './theme';

export function Screen({
  children,
  scroll = true,
  edges = ['top'],
  onRefresh,
  header,
  background,
  maxWidth = CONTENT_MAX,
}: {
  children: ReactNode;
  /** Ancho máximo del contenido (se centra en pantallas anchas). */
  maxWidth?: number;
  scroll?: boolean;
  edges?: Edge[];
  /** Bloque a todo el ancho arriba del contenido (por ejemplo, el encabezado de color de un grupo). */
  header?: ReactNode;
  /** Fondo detrás de la zona segura superior (para que el encabezado de color llegue hasta arriba). */
  background?: string;
  /** Si se indica, deslizar hacia abajo recarga los datos. */
  onRefresh?: () => Promise<unknown>;
}) {
  const theme = useTheme();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = onRefresh
    ? async () => {
        setRefreshing(true);
        try {
          await onRefresh();
        } finally {
          setRefreshing(false);
        }
      }
    : undefined;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: background ?? theme.bg }} edges={edges}>
      {scroll ? (
        <ScrollView
          style={{ backgroundColor: theme.bg }}
          contentContainerStyle={header ? { paddingBottom: 120 } : [styles.screen, styles.centered, { maxWidth }]}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            refresh ? (
              <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={theme.primary} colors={[theme.primary]} />
            ) : undefined
          }
        >
          {header ? (
            <>
              {header}
              <View style={[styles.screen, styles.centered, { paddingBottom: 0, maxWidth }]}>{children}</View>
            </>
          ) : (
            children
          )}
        </ScrollView>
      ) : (
        <View style={[styles.screen, styles.centered, { flex: 1, maxWidth }]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

/** Columna centrada con ancho máximo, para bloques a todo el ancho (ej. encabezados de color). */
export function Centered({
  children,
  maxWidth = CONTENT_MAX,
  style,
}: {
  children: ReactNode;
  maxWidth?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.centered, { maxWidth }, style]}>{children}</View>;
}

export function Title({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return <Text style={[styles.title, { color: theme.text }]}>{children}</Text>;
}

export function Label({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const theme = useTheme();
  return <Text style={[styles.label, { color: theme.muted }, style]}>{children}</Text>;
}

export function Body({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const theme = useTheme();
  return <Text style={[{ color: theme.text, fontSize: 16 }, style]}>{children}</Text>;
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.card }, style]}>{children}</View>
  );
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled,
  loading,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
  loading?: boolean;
}) {
  const theme = useTheme();
  const primary = variant === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: primary ? theme.primary : theme.chip,
          opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
        },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={primary ? theme.primaryText : theme.text} />
      ) : (
        <Text style={[styles.buttonText, { color: primary ? theme.primaryText : theme.text }]}>{title}</Text>
      )}
    </Pressable>
  );
}

export function Input(props: TextInputProps) {
  const theme = useTheme();
  return (
    <TextInput
      placeholderTextColor={theme.muted}
      {...props}
      style={[styles.input, { color: theme.text, backgroundColor: theme.bg, borderColor: theme.border }, props.style]}
    />
  );
}

/** Campo de contraseña con el "ojito" para mostrar u ocultar lo escrito. */
export function PasswordInput(props: Omit<TextInputProps, 'secureTextEntry'>) {
  const theme = useTheme();
  const [visible, setVisible] = useState(false);
  return (
    <View style={{ justifyContent: 'center' }}>
      <Input
        autoCapitalize="none"
        autoCorrect={false}
        {...props}
        secureTextEntry={!visible}
        style={[{ paddingRight: 48 }, props.style]}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={visible ? t.auth.hidePassword : t.auth.showPassword}
        onPress={() => setVisible((v) => !v)}
        hitSlop={8}
        style={{ position: 'absolute', right: 0, paddingHorizontal: space.md, paddingVertical: space.sm }}
      >
        <Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={22} color={theme.muted} />
      </Pressable>
    </View>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  icon,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
  /** Ícono antes del texto (ej. el logo de una tarjeta). */
  icon?: ReactNode;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={[styles.chip, { backgroundColor: selected ? theme.primary : theme.chip }, icon ? styles.chipWithIcon : null]}
    >
      {icon}
      <Text style={{ color: selected ? theme.primaryText : theme.text, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

/** Control segmentado: opciones excluyentes siempre visibles, a un toque. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { key: T; label: string }[];
  value: T;
  onChange: (key: T) => void;
}) {
  const theme = useTheme();
  return (
    <View accessibilityRole="tablist" style={[styles.segmented, { backgroundColor: theme.chip }]}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.key)}
            style={[styles.segment, on && { backgroundColor: theme.bg, ...styles.segmentOn }]}
          >
            <Text style={{ color: on ? theme.text : theme.muted, fontWeight: '700', fontSize: 14 }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** En web con mouse (notebook), una fila horizontal no se puede deslizar: no hay gesto para eso. */
const hasMouse = Platform.OS === 'web' && !!globalThis.matchMedia?.('(pointer: fine)').matches;

/**
 * Fila que en el celular se desliza de costado. En web con mouse o pantalla grande se
 * acomoda en varios renglones: si no, los ítems de la punta quedaban cortados e inalcanzables.
 */
export function HScroll({
  children,
  contentContainerStyle,
}: {
  children: ReactNode;
  contentContainerStyle?: StyleProp<ViewStyle>;
}) {
  const { dialogs } = useLayout();
  if (dialogs || hasMouse) return <View style={[contentContainerStyle, styles.wrap]}>{children}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={contentContainerStyle}>
      {children}
    </ScrollView>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  return <HScroll contentContainerStyle={{ gap: space.sm, alignItems: 'center' }}>{children}</HScroll>;
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: space.sm }, style]}>{children}</View>;
}

export function Loading() {
  const theme = useTheme();
  return (
    <View style={{ padding: space.xl, alignItems: 'center' }}>
      <ActivityIndicator color={theme.primary} />
    </View>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const theme = useTheme();
  return (
    <Card>
      <Text style={{ color: theme.negative, fontWeight: '600' }}>{t.common.error}</Text>
      <Text style={{ color: theme.muted, marginTop: space.xs }}>
        {error instanceof Error ? error.message : String(error)}
      </Text>
      {onRetry ? <View style={{ marginTop: space.md }}><Button title={t.common.retry} variant="secondary" onPress={onRetry} /></View> : null}
    </Card>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return <Text style={{ color: theme.muted, textAlign: 'center', padding: space.xl }}>{children}</Text>;
}

const styles = StyleSheet.create({
  screen: { padding: space.lg, gap: space.lg, paddingBottom: 120 },
  centered: { width: '100%', alignSelf: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  title: { fontSize: 30, fontFamily: fonts.display, letterSpacing: -0.5 },
  label: { fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  card: { borderRadius: radius.lg, padding: space.lg, gap: space.sm },
  button: { borderRadius: radius.lg, paddingVertical: 15, paddingHorizontal: space.lg, alignItems: 'center' },
  buttonText: { fontSize: 16, fontWeight: '700' },
  input: { borderRadius: radius.md, borderWidth: 1.5, paddingHorizontal: space.md, paddingVertical: 12, fontSize: 16, minWidth: 0 },
  chip: { borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 8 },
  chipWithIcon: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  segmented: { flexDirection: 'row', borderRadius: radius.md, padding: 3, gap: 2 },
  segment: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 11 },
  segmentOn: { shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
});
