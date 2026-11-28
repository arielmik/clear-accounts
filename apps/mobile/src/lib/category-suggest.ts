import { normalize } from './ledger-filters';
import type { Category } from './types';

/**
 * Sugerencia automática de categoría a partir de la descripción del gasto.
 *
 * 1. Historial: lo que el usuario ya cargó antes (su costumbre manda). Primero una
 *    descripción idéntica; si no, palabras que en el pasado fueron casi siempre a la
 *    misma categoría.
 * 2. Diccionario: palabras clave típicas (comercios, servicios y marcas de Argentina).
 */

export type SuggestionSource = 'history' | 'keywords';
export interface CategorySuggestion {
  categoryId: string;
  source: SuggestionSource;
}

/** Gasto anterior del usuario: descripción y la categoría con la que lo ve él. */
export interface HistoryEntry {
  description: string;
  category_id: string | null;
}

/** Palabras clave → system_key de la categoría. Se comparan palabras enteras, sin tildes. */
const KEYWORDS: Record<string, string[]> = {
  'food.groceries': [
    'super', 'supermercado', 'supermercados', 'mercado', 'almacen', 'chino', 'verduleria', 'carniceria', 'fiambreria',
    'panaderia', 'dietetica', 'coto', 'carrefour', 'jumbo', 'disco', 'vea', 'changomas', 'la anonima', 'walmart',
    'makro', 'diarco', 'maxiconsumo', 'yaguar', 'chango mas', 'compras del mes',
  ],
  'food.restaurants': [
    'restaurant', 'restaurante', 'resto', 'cena', 'almuerzo', 'desayuno', 'merienda', 'parrilla', 'pizzeria', 'pizza',
    'sushi', 'hamburguesa', 'hamburguesas', 'burger', 'mcdonalds', 'mc donalds', 'burger king', 'cafe', 'cafeteria',
    'starbucks', 'havanna', 'bodegon', 'bar', 'heladeria', 'helado', 'empanadas',
  ],
  'food.delivery': ['delivery', 'rappi', 'pedidosya', 'pedidos ya'],
  'home.rent': ['alquiler', 'expensas'],
  'home.utilities': [
    'luz', 'gas', 'agua', 'edenor', 'edesur', 'metrogas', 'naturgy', 'aysa', 'camuzzi', 'epec', 'edelap', 'garrafa',
  ],
  'home.internet': [
    'internet', 'wifi', 'cable', 'fibertel', 'personal flow', 'flow', 'telecentro', 'movistar', 'claro', 'directv', 'telefono',
    'celular', 'abono',
  ],
  'home.maintenance': [
    'plomero', 'electricista', 'gasista', 'pintor', 'arreglo', 'reparacion', 'ferreteria', 'easy', 'sodimac', 'pintureria',
    'cerrajero',
  ],
  'home.cleaning': ['limpieza', 'lavanderia', 'tintoreria', 'detergente', 'lavandina'],
  'transport.fuel': ['nafta', 'combustible', 'gasoil', 'diesel', 'gnc', 'ypf', 'shell', 'axion', 'puma', 'carga de nafta'],
  'transport.public': ['sube', 'colectivo', 'subte', 'tren', 'bondi', 'micro'],
  'transport.taxi': ['uber', 'cabify', 'didi', 'taxi', 'remis', 'remise'],
  'transport.parking': ['estacionamiento', 'cochera', 'parking', 'parquimetro', 'peaje', 'telepase'],
  'leisure.outings': ['cine', 'teatro', 'recital', 'show', 'boliche', 'entradas', 'salida', 'museo', 'bowling'],
  'leisure.subscriptions': [
    'netflix', 'spotify', 'disney', 'hbo', 'hbo max', 'prime video', 'amazon prime', 'youtube', 'youtube premium', 'paramount',
    'apple music', 'icloud', 'google one', 'chatgpt', 'suscripcion', 'crunchyroll',
  ],
  'leisure.sports': ['gimnasio', 'gym', 'futbol', 'padel', 'tenis', 'natacion', 'club', 'pileta', 'crossfit', 'yoga'],
  'health.pharmacy': ['farmacia', 'farmacity', 'remedio', 'remedios', 'medicamento', 'medicamentos', 'ibuprofeno'],
  'health.insurance': ['prepaga', 'obra social', 'osde', 'swiss medical', 'galeno', 'medife', 'omint', 'sancor salud'],
  health: ['medico', 'medica', 'dentista', 'odontologo', 'consulta', 'analisis', 'kinesiologo', 'psicologo', 'psicologa', 'oculista'],
  'travel.lodging': ['hotel', 'hostel', 'airbnb', 'cabana', 'alojamiento', 'booking'],
  'travel.flights': ['pasaje', 'pasajes', 'vuelo', 'aerolineas', 'flybondi', 'jetsmart', 'latam', 'despegar'],
  'travel.activities': ['excursion', 'tour', 'visita guiada'],
  'shopping.clothing': [
    'ropa', 'zapatillas', 'zapatos', 'remera', 'pantalon', 'campera', 'buzo', 'vestido', 'zara', 'h&m', 'nike', 'adidas',
  ],
  'shopping.tech': [
    'celular nuevo', 'notebook', 'computadora', 'auriculares', 'cargador', 'mercadolibre', 'mercado libre', 'fravega',
    'garbarino', 'musimundo', 'tecnologia',
  ],
  education: ['colegio', 'escuela', 'facultad', 'universidad', 'curso', 'libro', 'libros', 'libreria', 'cuota colegio', 'matricula'],
  gifts: ['regalo', 'regalos', 'cumple', 'cumpleanos'],
  services: ['seguro', 'patente', 'abl', 'monotributo', 'contador', 'banco', 'comision', 'impuesto', 'peluqueria', 'barberia'],
};

/** Palabras muy comunes que no dicen nada de la categoría. */
const STOPWORDS = new Set([
  'de', 'del', 'la', 'el', 'los', 'las', 'con', 'para', 'por', 'en', 'y', 'mi', 'un', 'una', 'uno', 'al', 'a', 'que',
  'pago', 'compra', 'compras', 'gasto', 'varios', 'cosas',
]);

/** Palabras significativas de una descripción (sin tildes, sin números ni palabras vacías). */
export function significantWords(description: string): string[] {
  return normalize(description)
    .split(/[^a-z0-9ñ&]+/)
    .filter((w) => w.length >= 3 && !/^\d+$/.test(w) && !STOPWORDS.has(w));
}

/** Compila cada palabra clave a una expresión de palabra entera (sirve para frases). */
const KEYWORD_PATTERNS: [string, RegExp][] = Object.entries(KEYWORDS).flatMap(([key, words]) =>
  words.map((w): [string, RegExp] => [key, new RegExp(`(^|[^a-z0-9ñ&])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9ñ&])`)]),
);

/** system_key sugerida por el diccionario (la palabra clave más larga gana: "mercado libre" a "mercado"). */
export function keywordCategoryKey(description: string): string | null {
  const text = normalize(description);
  let best: { key: string; len: number } | null = null;
  for (const [key, re] of KEYWORD_PATTERNS) {
    const m = re.exec(text);
    if (m) {
      const len = m[0].trim().length;
      if (!best || len > best.len) best = { key, len };
    }
  }
  return best?.key ?? null;
}

/**
 * Categoría según el historial: primero una descripción idéntica (la categoría más
 * usada; a igual cantidad, la más reciente). Si no hay, palabras que fueron al menos
 * 2 veces y en 3 de cada 4 casos a la misma categoría.
 * `history` viene ordenado del más nuevo al más viejo.
 */
export function historyCategoryId(description: string, history: readonly HistoryEntry[], allowed: (id: string) => boolean): string | null {
  const target = normalize(description);
  if (target.length < 3) return null;

  const exact = new Map<string, number>();
  for (const h of history) {
    if (h.category_id && allowed(h.category_id) && normalize(h.description) === target) {
      exact.set(h.category_id, (exact.get(h.category_id) ?? 0) + 1);
    }
  }
  if (exact.size > 0) return mostVoted(exact);

  const words = new Set(significantWords(description));
  if (words.size === 0) return null;
  const byWord = new Map<string, Map<string, number>>();
  for (const h of history) {
    if (!h.category_id || !allowed(h.category_id)) continue;
    for (const w of new Set(significantWords(h.description))) {
      if (!words.has(w)) continue;
      const counts = byWord.get(w) ?? new Map<string, number>();
      counts.set(h.category_id, (counts.get(h.category_id) ?? 0) + 1);
      byWord.set(w, counts);
    }
  }
  const votes = new Map<string, number>();
  for (const counts of byWord.values()) {
    const total = [...counts.values()].reduce((a, b) => a + b, 0);
    const winner = mostVoted(counts);
    const n = counts.get(winner)!;
    if (n >= 2 && n / total >= 0.75) votes.set(winner, (votes.get(winner) ?? 0) + n);
  }
  return votes.size > 0 ? mostVoted(votes) : null;
}

/** La clave con más votos; a igualdad, la primera que apareció (la más reciente). */
function mostVoted(counts: Map<string, number>): string {
  let best = '';
  let max = -1;
  for (const [k, n] of counts) {
    if (n > max) {
      best = k;
      max = n;
    }
  }
  return best;
}

/**
 * Sugerencia final. `systemOnly`: en gastos de grupo solo valen categorías del sistema
 * (las propias no las verían los demás). Nunca sugiere categorías archivadas.
 */
export function suggestCategory(
  description: string,
  history: readonly HistoryEntry[],
  categories: readonly Category[],
  opts: { systemOnly?: boolean } = {},
): CategorySuggestion | null {
  if (normalize(description).length < 3) return null;
  const byId = new Map(categories.map((c) => [c.id, c]));
  const allowed = (id: string) => {
    const c = byId.get(id);
    return !!c && !c.archived_at && (!opts.systemOnly || c.owner_id === null);
  };

  const fromHistory = historyCategoryId(description, history, allowed);
  if (fromHistory) return { categoryId: fromHistory, source: 'history' };

  const key = keywordCategoryKey(description);
  const c = key ? categories.find((x) => x.system_key === key) : undefined;
  if (c && allowed(c.id)) return { categoryId: c.id, source: 'keywords' };
  return null;
}
