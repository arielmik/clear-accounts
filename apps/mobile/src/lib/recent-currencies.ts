import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import { isValidCurrency, pushRecent } from './currencies';

const KEY = 'recent-currencies';

/** Últimas monedas elegidas en este dispositivo, para mostrarlas arriba en el selector. */
export function useRecentCurrencies(): [string[], (code: string) => void] {
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        const parsed: unknown = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) setRecent(parsed.filter((c): c is string => typeof c === 'string' && isValidCurrency(c)));
      })
      .catch(() => {});
  }, []);
  const remember = useCallback((code: string) => {
    setRecent((prev) => {
      const next = pushRecent(prev, code);
      AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);
  return [recent, remember];
}
