/**
 * Monedas del mundo (ISO 4217 vigentes). Lista fija y no `Intl` en tiempo de ejecución:
 * Hermes no trae `Intl.DisplayNames` ni `Intl.supportedValuesOf`, y los decimales tienen
 * que ser los mismos en todos los dispositivos (definen qué significa `amount_minor`).
 * Generada a partir de los datos CLDR de Node; nombres en español.
 */

export interface Currency {
  code: string;
  name: string;
  /** Símbolo corto ("$", "€"); si no hay uno propio, el código. */
  symbol: string;
  /** Decimales (ARS: 2, CLP: 0, KWD: 3). */
  digits: number;
}

const ROWS: [string, string, string, number][] = [
  ['AED', "Dírham de los Emiratos Árabes Unidos", "AED", 2],
  ['AFN', "Afgani afgano", "؋", 0],
  ['ALL', "Lek albanés", "ALL", 0],
  ['AMD', "Dram armenio", "֏", 2],
  ['AOA', "Kuanza angoleño", "Kz", 2],
  ['ARS', "Peso argentino", "$", 2],
  ['AUD', "Dólar australiano", "$", 2],
  ['AWG', "Florín arubeño", "AWG", 2],
  ['AZN', "Manat azerbaiyano", "₼", 2],
  ['BAM', "Marco convertible de Bosnia y Herzegovina", "KM", 2],
  ['BBD', "Dólar barbadense", "$", 2],
  ['BDT', "Taka bangladesí", "৳", 2],
  ['BGN', "Leva búlgara", "BGN", 2],
  ['BHD', "Dinar bareiní", "BHD", 3],
  ['BIF', "Franco burundés", "BIF", 0],
  ['BMD', "Dólar bermudeño", "$", 2],
  ['BND', "Dólar bruneano", "$", 2],
  ['BOB', "Boliviano", "Bs", 2],
  ['BRL', "Real brasileño", "R$", 2],
  ['BSD', "Dólar bahameño", "$", 2],
  ['BTN', "Gultrum butanés", "BTN", 2],
  ['BWP', "Pula botsuano", "P", 2],
  ['BYN', "Rublo bielorruso", "BYN", 2],
  ['BZD', "Dólar beliceño", "$", 2],
  ['CAD', "Dólar canadiense", "$", 2],
  ['CDF', "Franco congoleño", "CDF", 2],
  ['CHF', "Franco suizo", "CHF", 2],
  ['CLP', "Peso chileno", "$", 0],
  ['CNY', "Yuan renminbi", "¥", 2],
  ['COP', "Peso colombiano", "$", 0],
  ['CRC', "Colón costarricense", "₡", 2],
  ['CUP', "Peso cubano", "$", 2],
  ['CVE', "Escudo de Cabo Verde", "CVE", 2],
  ['CZK', "Corona checa", "Kč", 2],
  ['DJF', "Franco yibutiano", "DJF", 0],
  ['DKK', "Corona danesa", "kr", 2],
  ['DOP', "Peso dominicano", "$", 2],
  ['DZD', "Dinar argelino", "DZD", 2],
  ['EGP', "Libra egipcia", "E£", 2],
  ['ERN', "Nakfa eritreo", "ERN", 2],
  ['ETB', "Bir etíope", "ETB", 2],
  ['EUR', "Euro", "€", 2],
  ['FJD', "Dólar fiyiano", "$", 2],
  ['FKP', "Libra malvinense", "£", 2],
  ['GBP', "Libra esterlina", "£", 2],
  ['GEL', "Lari georgiano", "₾", 2],
  ['GHS', "Cedi ghanés", "GH₵", 2],
  ['GIP', "Libra gibraltareña", "£", 2],
  ['GMD', "Dalasi gambiano", "GMD", 2],
  ['GNF', "Franco guineano", "FG", 0],
  ['GTQ', "Quetzal guatemalteco", "Q", 2],
  ['GYD', "Dólar guyanés", "$", 2],
  ['HKD', "Dólar hongkonés", "$", 2],
  ['HNL', "Lempira hondureño", "L", 2],
  ['HTG', "Gurde haitiano", "HTG", 2],
  ['HUF', "Forinto húngaro", "Ft", 0],
  ['IDR', "Rupia indonesia", "Rp", 0],
  ['ILS', "Nuevo séquel israelí", "₪", 2],
  ['INR', "Rupia india", "₹", 2],
  ['IQD', "Dinar iraquí", "IQD", 0],
  ['IRR', "Rial iraní", "IRR", 0],
  ['ISK', "Corona islandesa", "kr", 0],
  ['JMD', "Dólar jamaicano", "$", 2],
  ['JOD', "Dinar jordano", "JOD", 3],
  ['JPY', "Yen japonés", "¥", 0],
  ['KES', "Chelín keniano", "KES", 2],
  ['KGS', "Som kirguís", "⃀", 2],
  ['KHR', "Riel camboyano", "៛", 2],
  ['KMF', "Franco comorense", "CF", 0],
  ['KPW', "Won norcoreano", "₩", 0],
  ['KRW', "Won surcoreano", "₩", 0],
  ['KWD', "Dinar kuwaití", "KWD", 3],
  ['KYD', "Dólar de las Islas Caimán", "$", 2],
  ['KZT', "Tengue kazajo", "₸", 2],
  ['LAK', "Kip laosiano", "₭", 0],
  ['LBP', "Libra libanesa", "L£", 0],
  ['LKR', "Rupia esrilanquesa", "Rs", 2],
  ['LRD', "Dólar liberiano", "$", 2],
  ['LSL', "Loti lesotense", "LSL", 2],
  ['LYD', "Dinar libio", "LYD", 3],
  ['MAD', "Dírham marroquí", "MAD", 2],
  ['MDL', "Leu moldavo", "MDL", 2],
  ['MGA', "Ariari malgache", "Ar", 0],
  ['MKD', "Dinar macedonio", "MKD", 2],
  ['MMK', "Kiat de Myanmar", "K", 0],
  ['MNT', "Tugrik mongol", "₮", 2],
  ['MOP', "Pataca macaense", "MOP", 2],
  ['MRU', "Uguiya mauritano", "MRU", 2],
  ['MUR', "Rupia mauriciana", "Rs", 2],
  ['MVR', "Rufiya maldiva", "MVR", 2],
  ['MWK', "Kuacha malauí", "MWK", 2],
  ['MXN', "Peso mexicano", "$", 2],
  ['MYR', "Ringit malasio", "RM", 2],
  ['MZN', "Metical mozambiqueño", "MZN", 2],
  ['NAD', "Dólar namibio", "$", 2],
  ['NGN', "Naira nigeriano", "₦", 2],
  ['NIO', "Córdoba oro", "C$", 2],
  ['NOK', "Corona noruega", "kr", 2],
  ['NPR', "Rupia nepalí", "Rs", 2],
  ['NZD', "Dólar neozelandés", "$", 2],
  ['OMR', "Rial omaní", "OMR", 3],
  ['PAB', "Balboa panameño", "PAB", 2],
  ['PEN', "Sol peruano", "PEN", 2],
  ['PGK', "Kina papú", "PGK", 2],
  ['PHP', "Peso filipino", "₱", 2],
  ['PKR', "Rupia pakistaní", "Rs", 0],
  ['PLN', "Esloti polaco", "zł", 2],
  ['PYG', "Guaraní paraguayo", "₲", 0],
  ['QAR', "Rial catarí", "QAR", 2],
  ['RON', "Leu rumano", "lei", 2],
  ['RSD', "Dinar serbio", "RSD", 2],
  ['RUB', "Rublo ruso", "₽", 2],
  ['RWF', "Franco ruandés", "RF", 0],
  ['SAR', "Rial saudí", "SAR", 2],
  ['SBD', "Dólar salomonense", "$", 2],
  ['SCR', "Rupia seychellense", "SCR", 2],
  ['SDG', "Libra sudanesa", "SDG", 2],
  ['SEK', "Corona sueca", "kr", 2],
  ['SGD', "Dólar singapurense", "$", 2],
  ['SHP', "Libra de Santa Elena", "£", 2],
  ['SLE', "Leona sierraleonesa", "SLE", 2],
  ['SOS', "Chelín somalí", "SOS", 0],
  ['SRD', "Dólar surinamés", "$", 2],
  ['SSP', "Libra sursudanesa", "£", 2],
  ['STN', "Dobra santotomense", "Db", 2],
  ['SVC', "Colón salvadoreño", "SVC", 2],
  ['SYP', "Libra siria", "£", 0],
  ['SZL', "Lilangeni esuatiní", "SZL", 2],
  ['THB', "Bat tailandés", "฿", 2],
  ['TJS', "Somoni tayiko", "TJS", 2],
  ['TMT', "Manat turcomano", "TMT", 2],
  ['TND', "Dinar tunecino", "TND", 3],
  ['TOP', "Paanga tongano", "T$", 2],
  ['TRY', "Lira turca", "₺", 2],
  ['TTD', "Dólar de Trinidad y Tobago", "$", 2],
  ['TWD', "Nuevo dólar taiwanés", "$", 2],
  ['TZS', "Chelín tanzano", "TZS", 2],
  ['UAH', "Grivna ucraniana", "₴", 2],
  ['UGX', "Chelín ugandés", "UGX", 0],
  ['USD', "Dólar estadounidense", "$", 2],
  ['UYU', "Peso uruguayo", "$", 2],
  ['UZS', "Sum uzbeko", "UZS", 2],
  ['VES', "Bolívar venezolano", "VES", 2],
  ['VND', "Dong vietnamita", "₫", 0],
  ['VUV', "Vatu vanuatense", "VUV", 0],
  ['WST', "Tala samoano", "WST", 2],
  ['XAF', "Franco CFA de África Central", "FCFA", 0],
  ['XCD', "Dólar del Caribe Oriental", "$", 2],
  ['XCG', "Florín caribeño", "Cg.", 2],
  ['XOF', "Franco CFA de África Occidental", "F CFA", 0],
  ['XPF', "Franco CFP", "CFPF", 0],
  ['YER', "Rial yemení", "YER", 0],
  ['ZAR', "Rand sudafricano", "R", 2],
  ['ZMW', "Kuacha zambiano", "ZK", 2],
  ['ZWG', "Oro zimbabuense", "ZWG", 2],
];

export const CURRENCIES: readonly Currency[] = ROWS.map(([code, name, symbol, digits]) => ({ code, name, symbol, digits }));

const byCode = new Map(CURRENCIES.map((c) => [c.code, c]));

export function currencyInfo(code: string): Currency | undefined {
  return byCode.get(code);
}

export function isValidCurrency(code: string): boolean {
  return /^[A-Z]{3}$/.test(code);
}

/** Nombre para mostrar ("Peso argentino"); si no está en la lista, el código. */
export function currencyName(code: string): string {
  return byCode.get(code)?.name ?? code;
}

export function currencySymbol(code: string): string {
  return byCode.get(code)?.symbol ?? code;
}

function normalize(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/**
 * Busca por código o por nombre, sin importar tildes ni mayúsculas ("peso", "mxn", "dolar").
 * Primero las que empiezan con el texto, después las que lo contienen.
 */
export function searchCurrencies(query: string, list: readonly Currency[] = CURRENCIES): Currency[] {
  const q = normalize(query.trim());
  if (!q) return [...list];
  const starts: Currency[] = [];
  const contains: Currency[] = [];
  for (const c of list) {
    const code = c.code.toLowerCase();
    const name = normalize(c.name);
    if (code.startsWith(q) || name.startsWith(q)) starts.push(c);
    else if (code.includes(q) || name.includes(q)) contains.push(c);
  }
  return [...starts, ...contains];
}

/**
 * Frecuentes primero (sin repetir, en el orden dado y solo códigos válidos), después el resto.
 * Útil para el selector: la del grupo, la del perfil y las últimas usadas arriba.
 */
export function orderWithFrequent(frequent: readonly (string | null | undefined)[]): { frequent: string[]; rest: Currency[] } {
  const seen = new Set<string>();
  const top: string[] = [];
  for (const c of frequent) {
    if (c && isValidCurrency(c) && !seen.has(c)) {
      seen.add(c);
      top.push(c);
    }
  }
  return { frequent: top, rest: CURRENCIES.filter((c) => !seen.has(c.code)) };
}

/** Pone `code` primero en la lista de recientes, sin repetir y con un máximo. */
export function pushRecent(list: readonly string[], code: string, max = 5): string[] {
  if (!isValidCurrency(code)) return [...list];
  return [code, ...list.filter((c) => c !== code)].slice(0, max);
}

/** Moneda de cada país (código de región ISO 3166). Solo los casos más probables; el resto cae en USD. */
const REGION_CURRENCY: Record<string, string> = {
  AR: 'ARS', BO: 'BOB', BR: 'BRL', CL: 'CLP', CO: 'COP', CR: 'CRC', CU: 'CUP', DO: 'DOP', EC: 'USD',
  SV: 'USD', GT: 'GTQ', HN: 'HNL', MX: 'MXN', NI: 'NIO', PA: 'PAB', PY: 'PYG', PE: 'PEN', PR: 'USD',
  UY: 'UYU', VE: 'VES', US: 'USD', CA: 'CAD', GB: 'GBP', CH: 'CHF', SE: 'SEK', NO: 'NOK', DK: 'DKK',
  PL: 'PLN', CZ: 'CZK', HU: 'HUF', RO: 'RON', BG: 'BGN', TR: 'TRY', IL: 'ILS', AU: 'AUD', NZ: 'NZD',
  JP: 'JPY', CN: 'CNY', KR: 'KRW', IN: 'INR', ZA: 'ZAR', AO: 'AOA', MZ: 'MZN', CV: 'CVE', GQ: 'XAF',
  ES: 'EUR', PT: 'EUR', FR: 'EUR', DE: 'EUR', IT: 'EUR', NL: 'EUR', BE: 'EUR', AT: 'EUR', IE: 'EUR',
  FI: 'EUR', GR: 'EUR', LU: 'EUR', SK: 'EUR', SI: 'EUR', EE: 'EUR', LV: 'EUR', LT: 'EUR', MT: 'EUR',
  CY: 'EUR', HR: 'EUR', AD: 'EUR',
};

/** Moneda probable según la configuración regional ("es-MX" -> MXN). null si no se reconoce el país. */
export function currencyForLocale(locale: string | undefined): string | null {
  if (!locale) return null;
  const region = locale
    .replace('_', '-')
    .split('-')
    .slice(1)
    .find((p) => /^[A-Za-z]{2}$/.test(p));
  return region ? (REGION_CURRENCY[region.toUpperCase()] ?? null) : null;
}

/** Moneda probable del dispositivo, para proponerla al crear la cuenta. */
export function deviceCurrency(fallback = 'ARS'): string {
  let locale: string | undefined;
  try {
    locale = Intl.DateTimeFormat().resolvedOptions().locale;
  } catch {
    locale = undefined;
  }
  return currencyForLocale(locale) ?? fallback;
}
