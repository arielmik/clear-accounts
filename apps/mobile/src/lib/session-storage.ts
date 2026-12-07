/**
 * Dónde guarda Supabase la sesión (access + refresh token).
 *
 * En el celular va al almacén cifrado del sistema (Keystore en Android, Keychain en iOS)
 * vía expo-secure-store, y no a AsyncStorage, que es un archivo sin cifrar: un backup o un
 * equipo rooteado alcanzaba para robar la sesión.
 *
 * SecureStore admite valores chicos (~2 KB), y una sesión de Supabase puede ser más
 * grande: se guarda partida en trozos (`clave.n` con la cantidad, `clave.0`, `clave.1`…).
 *
 * Migración: las sesiones guardadas por versiones anteriores en AsyncStorage se mueven al
 * almacén cifrado la primera vez que se leen y se borran de AsyncStorage, para que nadie
 * tenga que volver a ingresar al actualizar.
 */

export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/** Tamaño de cada trozo, con margen sobre el límite de 2048 bytes de SecureStore. */
export const CHUNK_SIZE = 1800;

/** SecureStore solo acepta letras, números, ".", "-" y "_" en las claves. */
export function safeKey(key: string): string {
  return key.replace(/[^A-Za-z0-9._-]/g, '_');
}

export function createChunkedStore(secure: KeyValueStore, legacy?: KeyValueStore): KeyValueStore {
  async function readChunks(key: string): Promise<string | null> {
    const count = Number(await secure.getItem(`${key}.n`));
    if (!Number.isInteger(count) || count <= 0) return null;
    const parts: string[] = [];
    for (let i = 0; i < count; i++) {
      const part = await secure.getItem(`${key}.${i}`);
      if (part === null) return null; // incompleto: se trata como sin sesión
      parts.push(part);
    }
    return parts.join('');
  }

  async function removeChunks(key: string): Promise<void> {
    const count = Number(await secure.getItem(`${key}.n`));
    await secure.removeItem(`${key}.n`);
    if (Number.isInteger(count)) {
      for (let i = 0; i < count; i++) await secure.removeItem(`${key}.${i}`);
    }
  }

  async function writeChunks(key: string, value: string): Promise<void> {
    await removeChunks(key);
    const count = Math.max(1, Math.ceil(value.length / CHUNK_SIZE));
    for (let i = 0; i < count; i++) {
      await secure.setItem(`${key}.${i}`, value.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE));
    }
    // La cantidad se escribe al final: si algo falla a mitad, no queda una sesión a medias.
    await secure.setItem(`${key}.n`, String(count));
  }

  return {
    async getItem(rawKey) {
      const key = safeKey(rawKey);
      try {
        const value = await readChunks(key);
        if (value !== null) return value;
      } catch {
        // Almacén ilegible (p. ej. restaurado de un backup de otro equipo): sin sesión.
        return null;
      }
      if (!legacy) return null;
      const old = await legacy.getItem(rawKey).catch(() => null);
      if (old === null) return null;
      try {
        await writeChunks(key, old);
        await legacy.removeItem(rawKey);
      } catch {
        // Si no se pudo mover, se usa igual esta vez; se reintenta en la próxima lectura.
      }
      return old;
    },
    async setItem(rawKey, value) {
      await writeChunks(safeKey(rawKey), value);
      await legacy?.removeItem(rawKey).catch(() => undefined);
    },
    async removeItem(rawKey) {
      await removeChunks(safeKey(rawKey)).catch(() => undefined);
      await legacy?.removeItem(rawKey).catch(() => undefined);
    },
  };
}
