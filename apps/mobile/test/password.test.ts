/// <reference types="node" />  // Buffer y node:crypto: solo en los tests, la app no corre en Node
import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { meetsPasswordRules, passwordChecks, pwnedCount, sha1Hex } from '../src/lib/password';

const nodeSha1 = (s: string) => createHash('sha1').update(s, 'utf8').digest('hex').toUpperCase();

describe('sha1Hex', () => {
  it.each(['', 'abc', 'password', 'Contraseña123', 'ñandú 🐦 ÿ', 'x'.repeat(55), 'y'.repeat(56), 'z'.repeat(64), 'w'.repeat(1000)])(
    'coincide con el de Node (%j)',
    (text) => expect(sha1Hex(text)).toBe(nodeSha1(text)),
  );
});

describe('reglas de contraseña (las mismas que Supabase Auth)', () => {
  it('exige 10 caracteres, minúscula, mayúscula y dígito', () => {
    expect(meetsPasswordRules('Abcdefgh12')).toBe(true);
    expect(meetsPasswordRules('Abcdefg12')).toBe(false); // 9
    expect(meetsPasswordRules('abcdefgh12')).toBe(false); // sin mayúscula
    expect(meetsPasswordRules('ABCDEFGH12')).toBe(false); // sin minúscula
    expect(meetsPasswordRules('Abcdefghij')).toBe(false); // sin dígito
  });

  it('informa cada regla por separado', () => {
    expect(passwordChecks('abc')).toEqual([
      { rule: 'length', ok: false },
      { rule: 'lower', ok: true },
      { rule: 'upper', ok: false },
      { rule: 'digit', ok: false },
    ]);
  });
});

describe('pwnedCount (k-anonimato)', () => {
  const hash = sha1Hex('Password123');
  const reply = (body: string, ok = true) => vi.fn(async () => ({ ok, text: async () => body }) as Response);

  it('solo envía los primeros 5 caracteres del hash', async () => {
    const fetchMock = reply('');
    await pwnedCount('Password123', fetchMock);
    const [url, init] = fetchMock.mock.calls[0]! as unknown as [string, RequestInit];
    expect(url).toBe(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`);
    expect(url).not.toContain(hash.slice(5));
    expect(JSON.stringify(init)).not.toContain('Password123');
  });

  it('devuelve las apariciones si el sufijo está en la respuesta', async () => {
    const body = `0000000000000000000000000000000000A:3\r\n${hash.slice(5)}:4821\r\n`;
    expect(await pwnedCount('Password123', reply(body))).toBe(4821);
  });

  it('devuelve 0 si no aparece', async () => {
    expect(await pwnedCount('Password123', reply('0000000000000000000000000000000000A:3'))).toBe(0);
  });

  it('si el servicio falla o no hay red, devuelve null (no bloquea el registro)', async () => {
    expect(await pwnedCount('Password123', reply('', false))).toBeNull();
    expect(await pwnedCount('Password123', vi.fn(async () => { throw new Error('offline'); }))).toBeNull();
  });
});
