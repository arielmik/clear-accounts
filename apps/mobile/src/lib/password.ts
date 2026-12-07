/**
 * Reglas de contraseña y control de contraseñas filtradas.
 *
 * Las reglas son las mismas que exige Supabase Auth (panel → Auth → Email): si se
 * cambian allá, hay que cambiarlas acá. La app las muestra antes de enviar para que
 * nadie vea el error en inglés del servidor.
 *
 * El control de filtraciones usa la API de Have I Been Pwned con k-anonimato: se envían
 * solo los primeros 5 caracteres del SHA-1 de la contraseña; la contraseña nunca sale
 * del dispositivo. Es una ayuda para la persona, no una barrera de seguridad: quien llame
 * a la API de Supabase directo la evita (el control del servidor requiere el plan Pro).
 */

export const PASSWORD_MIN_LENGTH = 10;

export type PasswordRule = 'length' | 'lower' | 'upper' | 'digit';

const RULES: Record<PasswordRule, (p: string) => boolean> = {
  length: (p) => [...p].length >= PASSWORD_MIN_LENGTH,
  lower: (p) => /[a-z]/.test(p),
  upper: (p) => /[A-Z]/.test(p),
  digit: (p) => /[0-9]/.test(p),
};

/** Estado de cada regla, en el orden en que se muestran. */
export function passwordChecks(password: string): { rule: PasswordRule; ok: boolean }[] {
  return (Object.keys(RULES) as PasswordRule[]).map((rule) => ({ rule, ok: RULES[rule](password) }));
}

export function meetsPasswordRules(password: string): boolean {
  return passwordChecks(password).every((c) => c.ok);
}

// ─────────────── SHA-1 (sin dependencias nativas, para que llegue por OTA) ───────────────

function utf8(text: string): Uint8Array {
  const bytes: number[] = [];
  for (const ch of text) {
    let cp = ch.codePointAt(0)!;
    if (cp < 0x80) bytes.push(cp);
    else if (cp < 0x800) bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 63));
    else if (cp < 0x10000) bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
    else {
      cp = Math.min(cp, 0x10ffff);
      bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
    }
  }
  return Uint8Array.from(bytes);
}

/** SHA-1 en hexadecimal (mayúsculas, como lo usa Have I Been Pwned). */
export function sha1Hex(text: string): string {
  const msg = utf8(text);
  const bitLen = msg.length * 8;
  const total = Math.ceil((msg.length + 9) / 64) * 64;
  const buf = new Uint8Array(total);
  buf.set(msg);
  buf[msg.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(total - 8, Math.floor(bitLen / 2 ** 32));
  view.setUint32(total - 4, bitLen >>> 0);

  let h0 = 0x67452301, h1 = 0xefcdab89, h2 = 0x98badcfe, h3 = 0x10325476, h4 = 0xc3d2e1f0;
  const w = new Uint32Array(80);
  for (let off = 0; off < total; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 80; i++) {
      const x = w[i - 3]! ^ w[i - 8]! ^ w[i - 14]! ^ w[i - 16]!;
      w[i] = (x << 1) | (x >>> 31);
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4;
    for (let i = 0; i < 80; i++) {
      const [f, k] =
        i < 20 ? [(b & c) | (~b & d), 0x5a827999]
        : i < 40 ? [b ^ c ^ d, 0x6ed9eba1]
        : i < 60 ? [(b & c) | (b & d) | (c & d), 0x8f1bbcdc]
        : [b ^ c ^ d, 0xca62c1d6];
      const tmp = (((a << 5) | (a >>> 27)) + f + e + k + w[i]!) >>> 0;
      e = d;
      d = c;
      c = (b << 30) | (b >>> 2);
      b = a;
      a = tmp;
    }
    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
  }
  return [h0, h1, h2, h3, h4].map((h) => (h >>> 0).toString(16).padStart(8, '0')).join('').toUpperCase();
}

// ─────────────── Have I Been Pwned (k-anonimato) ───────────────

const HIBP_RANGE_URL = 'https://api.pwnedpasswords.com/range/';

/**
 * Cuántas veces aparece la contraseña en filtraciones conocidas (0 = ninguna).
 * Devuelve null si no se pudo consultar (sin conexión, timeout, error del servicio):
 * en ese caso la app deja seguir, para que una caída externa no impida registrarse.
 */
export async function pwnedCount(
  password: string,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 4000,
): Promise<number | null> {
  const hash = sha1Hex(password);
  const prefix = hash.slice(0, 5);
  const suffix = hash.slice(5);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    // Add-Padding: la respuesta trae entradas de relleno para que su tamaño no revele nada.
    const res = await fetchImpl(HIBP_RANGE_URL + prefix, {
      headers: { 'Add-Padding': 'true' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const body = await res.text();
    for (const line of body.split('\n')) {
      const [candidate, count] = line.trim().split(':');
      if (candidate?.toUpperCase() === suffix) return Number(count) || 0;
    }
    return 0;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
