import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { AppState, Platform } from 'react-native';
import { createChunkedStore } from './session-storage';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
// Se aceptan ambos nombres: el panel de Supabase propone EXPO_PUBLIC_SUPABASE_KEY.
// (Cada variable se referencia de forma literal para que Expo la incruste al compilar.)
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_KEY ?? process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

// Solo en este dispositivo (no viaja en backups a otro equipo) y disponible tras el
// primer desbloqueo, para que el refresco de la sesión funcione con la app en segundo plano.
const secureOptions: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

export const isSupabaseConfigured = Boolean(url && anonKey);

/** Variables faltantes, para mostrarlas en la pantalla de configuración. */
export const missingEnvVars = [
  url ? null : 'EXPO_PUBLIC_SUPABASE_URL',
  anonKey ? null : 'EXPO_PUBLIC_SUPABASE_KEY',
].filter((v): v is string => v !== null);

// Sesión cifrada por el sistema en el celular. En web no hay almacén seguro equivalente
// (queda en localStorage, que es lo que usa AsyncStorage ahí).
const authStorage =
  Platform.OS === 'web'
    ? AsyncStorage
    : createChunkedStore(
        {
          getItem: (key) => SecureStore.getItemAsync(key, secureOptions),
          setItem: (key, value) => SecureStore.setItemAsync(key, value, secureOptions),
          removeItem: (key) => SecureStore.deleteItemAsync(key, secureOptions),
        },
        AsyncStorage,
      );

export const supabase = createClient(url ?? 'http://localhost', anonKey ?? 'missing', {
  auth: {
    storage: authStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// En mobile el refresco del token solo corre con la app en primer plano.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
