import { describe, expect, it } from 'vitest';
import {
  CURRENCIES,
  currencyForLocale,
  currencyInfo,
  currencyName,
  orderWithFrequent,
  pushRecent,
  searchCurrencies,
} from '../src/lib/currencies';
import { fractionDigits } from '../src/lib/money';

describe('catálogo de monedas', () => {
  it('trae las del mundo, sin repetir y con códigos válidos', () => {
    expect(CURRENCIES.length).toBeGreaterThan(140);
    expect(new Set(CURRENCIES.map((c) => c.code)).size).toBe(CURRENCIES.length);
    for (const c of CURRENCIES) expect(c.code).toMatch(/^[A-Z]{3}$/);
  });

  it('incluye monedas que antes no se podían usar, con nombre en español', () => {
    expect(currencyName('MXN')).toBe('Peso mexicano');
    expect(currencyName('PEN')).toBe('Sol peruano');
    expect(currencyInfo('JPY')?.digits).toBe(0);
  });

  it('los decimales salen de la lista y no cambian para las que ya se usaban', () => {
    expect(fractionDigits('ARS')).toBe(2);
    expect(fractionDigits('CLP')).toBe(0);
    expect(fractionDigits('USD')).toBe(2);
    expect(fractionDigits('KWD')).toBe(3);
  });

  it('un código desconocido se muestra tal cual', () => {
    expect(currencyName('XYZ')).toBe('XYZ');
  });
});

describe('searchCurrencies', () => {
  it('busca por código y por nombre, sin tildes ni mayúsculas', () => {
    expect(searchCurrencies('mxn').map((c) => c.code)).toEqual(['MXN']);
    expect(searchCurrencies('dolar').map((c) => c.code)).toContain('USD');
    expect(searchCurrencies('peso').map((c) => c.code)).toEqual(expect.arrayContaining(['ARS', 'CLP', 'MXN', 'UYU']));
  });

  it('primero las que empiezan con el texto', () => {
    const r = searchCurrencies('eur').map((c) => c.code);
    expect(r[0]).toBe('EUR');
  });

  it('sin texto devuelve todas; sin coincidencias, ninguna', () => {
    expect(searchCurrencies('  ').length).toBe(CURRENCIES.length);
    expect(searchCurrencies('zzzz')).toEqual([]);
  });
});

describe('orderWithFrequent', () => {
  it('frecuentes primero, sin repetir ni vacíos, y el resto sin ellas', () => {
    const { frequent, rest } = orderWithFrequent(['USD', null, 'ARS', 'USD', undefined, 'mal']);
    expect(frequent).toEqual(['USD', 'ARS']);
    expect(rest.some((c) => c.code === 'USD' || c.code === 'ARS')).toBe(false);
    expect(rest.length).toBe(CURRENCIES.length - 2);
  });
});

describe('pushRecent', () => {
  it('pone la última primero, sin repetir y con máximo', () => {
    expect(pushRecent(['ARS', 'USD'], 'USD')).toEqual(['USD', 'ARS']);
    expect(pushRecent(['A1', 'B'], 'x')).toEqual(['A1', 'B']);
    expect(pushRecent(['AAA', 'BBB', 'CCC'], 'DDD', 3)).toEqual(['DDD', 'AAA', 'BBB']);
  });
});

describe('currencyForLocale', () => {
  it.each([
    ['es-AR', 'ARS'],
    ['es-MX', 'MXN'],
    ['es_ES', 'EUR'],
    ['pt-BR', 'BRL'],
    ['en-US', 'USD'],
    ['zh-Hans-CN', 'CNY'],
  ])('%s -> %s', (locale, currency) => {
    expect(currencyForLocale(locale)).toBe(currency);
  });

  it('sin país reconocible, null', () => {
    expect(currencyForLocale('es')).toBeNull();
    expect(currencyForLocale('es-419')).toBeNull();
    expect(currencyForLocale(undefined)).toBeNull();
  });
});
