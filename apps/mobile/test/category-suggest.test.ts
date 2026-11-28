import { describe, expect, it } from 'vitest';
import { historyCategoryId, keywordCategoryKey, significantWords, suggestCategory } from '../src/lib/category-suggest';
import type { Category } from '../src/lib/types';

const cat = (id: string, system_key: string | null, owner_id: string | null = null, archived_at: string | null = null): Category => ({
  id, system_key, owner_id, archived_at, parent_id: null, name: id, icon: null, sort_order: 0,
});
const categories = [
  cat('groceries', 'food.groceries'),
  cat('restaurants', 'food.restaurants'),
  cat('fuel', 'transport.fuel'),
  cat('taxi', 'transport.taxi'),
  cat('subs', 'leisure.subscriptions'),
  cat('outings', 'leisure.outings'),
  cat('tech', 'shopping.tech'),
  cat('gifts', 'gifts'),
  cat('mine', null, 'u1'),
  cat('old', null, 'u1', '2026-01-01'),
];
const all = () => true;

describe('keywordCategoryKey', () => {
  it.each([
    ['Súper Coto', 'food.groceries'],
    ['Carga de NAFTA', 'transport.fuel'],
    ['YPF ruta 2', 'transport.fuel'],
    ['Uber al centro', 'transport.taxi'],
    ['Netflix', 'leisure.subscriptions'],
    ['Cena con amigos', 'food.restaurants'],
    ['Farmacity', 'health.pharmacy'],
    ['Expensas noviembre', 'home.rent'],
  ])('%s → %s', (text, key) => expect(keywordCategoryKey(text)).toBe(key));

  it('palabras enteras y la frase más larga gana', () => {
    expect(keywordCategoryKey('Supervisor')).toBeNull();
    expect(keywordCategoryKey('Auriculares por Mercado Libre')).toBe('shopping.tech');
    expect(keywordCategoryKey('Mercado del barrio')).toBe('food.groceries');
    expect(keywordCategoryKey('Regalo día de la madre')).toBe('gifts');
  });

  it('sin coincidencias, null', () => expect(keywordCategoryKey('Varios')).toBeNull());
});

describe('historyCategoryId', () => {
  it('descripción idéntica: la categoría más usada (a igualdad, la más reciente)', () => {
    const h = [
      { description: 'Café Martínez', category_id: 'outings' },
      { description: 'cafe martinez', category_id: 'restaurants' },
      { description: 'Café Martínez', category_id: 'outings' },
    ];
    expect(historyCategoryId('cafe martínez', h, all)).toBe('outings');
    expect(historyCategoryId('Café Martínez', [h[1]!, h[0]!], all)).toBe('restaurants');
  });

  it('por palabras: al menos 2 veces y 3 de cada 4 a la misma categoría', () => {
    const h = [
      { description: 'Martínez con Juan', category_id: 'outings' },
      { description: 'Martínez de la esquina', category_id: 'outings' },
      { description: 'Martínez ayer', category_id: 'outings' },
      { description: 'Martínez', category_id: 'restaurants' },
    ];
    expect(historyCategoryId('Martínez otra vez', h, all)).toBe('outings');
    // Una sola vez no alcanza.
    expect(historyCategoryId('Kiosco Pepe', [{ description: 'Kiosco Pepe 2', category_id: 'outings' }], all)).toBeNull();
    // Dividido parejo tampoco.
    const split = [
      { description: 'Tienda A', category_id: 'outings' },
      { description: 'Tienda B', category_id: 'outings' },
      { description: 'Tienda C', category_id: 'tech' },
      { description: 'Tienda D', category_id: 'tech' },
    ];
    expect(historyCategoryId('Tienda nueva', split, all)).toBeNull();
  });

  it('ignora palabras vacías y números', () => {
    expect(significantWords('Pago de la cuota 3 del curso')).toEqual(['cuota', 'curso']);
  });
});

describe('suggestCategory', () => {
  it('el historial le gana al diccionario', () => {
    const h = [{ description: 'Uber', category_id: 'outings' }];
    expect(suggestCategory('Uber', h, categories)).toEqual({ categoryId: 'outings', source: 'history' });
    expect(suggestCategory('Uber', [], categories)).toEqual({ categoryId: 'taxi', source: 'keywords' });
  });

  it('en gastos de grupo no sugiere categorías propias; nunca archivadas', () => {
    const h = [{ description: 'Kiosco', category_id: 'mine' }, { description: 'Feria', category_id: 'old' }];
    expect(suggestCategory('Kiosco', h, categories)).toEqual({ categoryId: 'mine', source: 'history' });
    expect(suggestCategory('Kiosco', h, categories, { systemOnly: true })).toBeNull();
    expect(suggestCategory('Feria', h, categories)).toBeNull();
  });

  it('textos muy cortos no sugieren nada', () => expect(suggestCategory('Ub', [], categories)).toBeNull());
});
