export const fiatCurrencies = ['EUR','USD','GBP','AUD','BRL','CAD','CHF','CNY','HKD','INR','JPY','MXN','SGD',
  'AMD','ARS','CLP','CZK','DKK','GEL','HUF','ILS','KRW','MAD','MDL','NOK','NZD','PEN','PLN','RON','SEK','TRY','UYU','ZAR'];
export const cryptoCurrencies = {BTC:8,SATS:0,ETH:18};
const wholeUnitCurrencies = new Set(['JPY','CLP','KRW']);
export const maxPriceInputLength = 29;

export function currencyPrecision(currency) {
  if (typeof currency!=='string') return null;
  if (fiatCurrencies.includes(currency)) return wholeUnitCurrencies.has(currency) ? 0 : 2;
  return Object.hasOwn(cryptoCurrencies,currency) ? cryptoCurrencies[currency] : null;
}

export function priceUnits(value,currency) {
  const precision = currencyPrecision(currency);
  const match = typeof value==='string' && /^(0|[1-9][0-9]{0,15})(?:\.([0-9]{1,18}))?$/.exec(value);
  if (!match || precision===null || match[1].length>(currency==='SATS'?16:10)) return null;
  const [,whole,fraction=''] = match;
  if (fraction.length>precision) return null;
  return BigInt(whole+fraction.padEnd(precision,'0'));
}

function priceParts(units,currency) {
  const precision = currencyPrecision(currency);
  const base = 10n ** BigInt(precision);
  const fraction = precision===0 ? '' : String(units%base).padStart(precision,'0');
  return {whole:units/base,fraction:fiatCurrencies.includes(currency)?fraction:fraction.replace(/0+$/,'')};
}

export function normalizePrice(value,currency) {
  const units = priceUnits(value,currency);
  if (units===null) return null;
  const {whole,fraction} = priceParts(units,currency);
  return String(whole)+(fraction ? '.'+fraction : '');
}

export function currencySymbol(currency) {
  return currency==='SATS' ? 'sats' : currency;
}

export function formatPriceUnits(units,currency,locale) {
  const {whole,fraction} = priceParts(units,currency);
  const fiat = fiatCurrencies.includes(currency);
  const formatter = new Intl.NumberFormat(locale,{
    ...(fiat && {style:'currency',currency}),
    minimumFractionDigits:fraction.length,maximumFractionDigits:fraction.length
  });
  const digit = new Intl.NumberFormat(locale,{useGrouping:false});
  const amount = formatter.formatToParts(whole).map(part=>part.type==='fraction' ?
    [...fraction].map(value=>digit.format(BigInt(value))).join('') : part.value).join('');
  return fiat ? amount : amount+'\u00a0'+currencySymbol(currency);
}
