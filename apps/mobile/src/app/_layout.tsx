import {
  BricolageGrotesque_600SemiBold,
  BricolageGrotesque_700Bold,
  BricolageGrotesque_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/bricolage-grotesque';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Dialog } from '../components/Dialog';
import { useTheme } from '../components/theme';
import { UpdateBanner } from '../components/UpdateBanner';
import { Body, Screen, Title } from '../components/ui';
import { t } from '../i18n';
import { AuthProvider, useAuth } from '../lib/auth';
import { useLayout } from '../lib/layout';
import { usePushSetup } from '../lib/push';
import { setupFocusRefetch, useRealtimeSync } from '../lib/realtime';
import { isSupabaseConfigured, missingEnvVars } from '../lib/supabase';

setupFocusRefetch();

/** Pantallas que se abren encima de todo: en el celular como hoja, en pantallas grandes como diálogo. */
const MODALS = new Set(['group-form', 'expense-form', 'settle-form', 'invite']);

function RootNavigator() {
  const { session, loading } = useAuth();
  const theme = useTheme();
  const { dialogs } = useLayout();
  useRealtimeSync(!!session);
  usePushSetup(!!session);
  if (loading) return null;

  // En pantallas grandes, los formularios se ven como diálogo sobre la pantalla actual.
  const modal = dialogs
    ? { presentation: 'transparentModal' as const, headerShown: false, contentStyle: { backgroundColor: 'transparent' } }
    : { presentation: 'modal' as const };

  return (
    <Stack
      screenLayout={
        dialogs
          ? ({ route, options, children }) =>
              MODALS.has(route.name) ? <Dialog title={options.title || undefined}>{children}</Dialog> : children
          : undefined
      }
      screenOptions={{
        headerStyle: { backgroundColor: theme.bg },
        headerTintColor: theme.text,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: theme.bg },
        headerBackButtonDisplayMode: 'minimal',
      }}
    >
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="group-form" options={{ title: t.groups.new, ...modal }} />
        <Stack.Screen name="expense-form" options={{ ...modal, headerShown: false }} />
        <Stack.Screen name="settle-form" options={{ title: t.settle.title, ...modal }} />
        <Stack.Screen name="invite" options={{ title: t.invite.title, ...modal }} />
      </Stack.Protected>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Screen name="join/[token]" options={{ title: t.join.title }} />
    </Stack>
  );
}

function MissingConfig() {
  return (
    <Screen>
      <Title>{t.config.title}</Title>
      <Body>{t.config.body}</Body>
      <Body style={{ fontWeight: '700' }}>{t.config.missing}</Body>
      {missingEnvVars.map((v) => (
        <Body key={v} style={{ fontFamily: 'monospace' }}>• {v}</Body>
      ))}
      <Body>{t.config.hint}</Body>
    </Screen>
  );
}

export default function RootLayout() {
  // Si la fuente no carga, se sigue con la del sistema: nunca bloquea la app.
  const [fontsLoaded, fontError] = useFonts({
    BricolageGrotesque_600SemiBold,
    BricolageGrotesque_700Bold,
    BricolageGrotesque_800ExtraBold,
  });
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } }),
  );
  if (!fontsLoaded && !fontError) return null;
  return (
    <SafeAreaProvider>
      <StatusBar style="auto" />
      {isSupabaseConfigured ? (
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <RootNavigator />
            <UpdateBanner />
          </AuthProvider>
        </QueryClientProvider>
      ) : (
        <MissingConfig />
      )}
    </SafeAreaProvider>
  );
}
