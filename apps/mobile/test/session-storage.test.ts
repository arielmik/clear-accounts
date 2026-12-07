import { describe, expect, it } from 'vitest';
import { CHUNK_SIZE, createChunkedStore, safeKey, type KeyValueStore } from '../src/lib/session-storage';

function memory(limit = Infinity): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => {
      if (!/^[A-Za-z0-9._-]+$/.test(k)) throw new Error(`clave inválida: ${k}`);
      if (v.length > limit) throw new Error('valor demasiado grande');
      data.set(k, v);
    },
    removeItem: async (k) => void data.delete(k),
  };
}

const KEY = 'sb-karskszdaelhflzegbxr-auth-token';
const session = (size: number) => JSON.stringify({ access_token: 'x'.repeat(size), refresh_token: 'r' });

describe('createChunkedStore', () => {
  it.each([10, CHUNK_SIZE - 40, CHUNK_SIZE * 3 + 7])('guarda y recupera sesiones de cualquier tamaño (%i)', async (size) => {
    const secure = memory(2048);
    const store = createChunkedStore(secure);
    await store.setItem(KEY, session(size));
    expect(await store.getItem(KEY)).toBe(session(size));
    for (const v of secure.data.values()) expect(v.length).toBeLessThanOrEqual(CHUNK_SIZE);
  });

  it('al reemplazar una sesión grande por una chica no quedan trozos viejos', async () => {
    const secure = memory();
    const store = createChunkedStore(secure);
    await store.setItem(KEY, session(CHUNK_SIZE * 4));
    await store.setItem(KEY, session(5));
    expect(await store.getItem(KEY)).toBe(session(5));
    expect(secure.data.size).toBe(2); // clave.n + un trozo
  });

  it('removeItem borra todo', async () => {
    const secure = memory();
    const store = createChunkedStore(secure);
    await store.setItem(KEY, session(CHUNK_SIZE * 2));
    await store.removeItem(KEY);
    expect(secure.data.size).toBe(0);
    expect(await store.getItem(KEY)).toBeNull();
  });

  it('migra la sesión de AsyncStorage al almacén cifrado y la borra del viejo', async () => {
    const secure = memory();
    const legacy = memory();
    legacy.data.set(KEY, session(3000));
    const store = createChunkedStore(secure, legacy);
    expect(await store.getItem(KEY)).toBe(session(3000)); // nadie tiene que volver a ingresar
    expect(legacy.data.has(KEY)).toBe(false);
    expect(await createChunkedStore(secure).getItem(KEY)).toBe(session(3000));
  });

  it('una sesión a medio escribir se trata como sin sesión', async () => {
    const secure = memory();
    const store = createChunkedStore(secure);
    await store.setItem(KEY, session(CHUNK_SIZE * 2));
    secure.data.delete(`${KEY}.1`);
    expect(await store.getItem(KEY)).toBeNull();
  });

  it('si el almacén cifrado falla al leer, no rompe: devuelve sin sesión', async () => {
    const broken: KeyValueStore = { getItem: async () => { throw new Error('keystore'); }, setItem: async () => {}, removeItem: async () => {} };
    expect(await createChunkedStore(broken).getItem(KEY)).toBeNull();
  });

  it('safeKey deja solo caracteres que SecureStore acepta', () => {
    expect(safeKey('sb-abc-auth-token')).toBe('sb-abc-auth-token');
    expect(safeKey('a b/c:d')).toBe('a_b_c_d');
  });
});
