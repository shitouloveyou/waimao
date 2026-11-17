// Public website order book, not the authenticated merchant trading API.
// side=buy is the advertiser buying USDT: the user sells USDT for CNY.
export const BOOK_URL = 'https://www.okx.com/v3/c2c/tradingOrders/books?quoteCurrency=cny&baseCurrency=usdt&side=buy&paymentMethod=all&userType=all&showTrade=false&showFollow=false&showAlreadyTraded=false&isAbleFilter=false';
const methods = { aliPay: '支付宝', wxPay: '微信' };
const clean = value => String(value ?? '').replace(/[\p{Cc}\p{Cf}]/gu, ' ').slice(0, 28);

export function selectQuotes(payload) {
  if (!payload || ![0, '0'].includes(payload.code) || !Array.isArray(payload.data?.buy)) {
    throw new Error('OKX response format changed');
  }
  const seen = new Set();
  const rows = [];
  for (const ad of payload.data.buy) {
    if (!ad || ad.side !== 'buy' || ad.baseCurrency !== 'usdt' || ad.quoteCurrency !== 'cny') continue;
    if (!Array.isArray(ad.paymentMethods)) continue;
    const payments = [...new Set(ad.paymentMethods.filter(p => Object.hasOwn(methods, p)))];
    const price = Number(ad.price);
    const min = Number(ad.quoteMinAmountPerOrder);
    const max = Number(ad.quoteMaxAmountPerOrder);
    if (!payments.length || !Number.isFinite(price) || price <= 0 || price > 1000000) continue;
    if (!ad.quoteMinAmountPerOrder || !ad.quoteMaxAmountPerOrder || !Number.isFinite(min) || !Number.isFinite(max) || min < 0 || max < min) continue;
    if (ad.availableAmount != null && !(Number(ad.availableAmount) > 0)) continue;
    const id = String(ad.id || `${ad.merchantId || ad.nickName}:${price}:${min}:${max}:${payments.join(',')}`);
    if (seen.has(id)) continue;
    seen.add(id);
    rows.push({ id, name: clean(ad.nickName) || '未命名商家', price, min, max, payments });
  }
  rows.sort((a, b) => b.price - a.price);
  return { quotes: rows.slice(0, 10), returned: payload.data.buy.length, eligible: rows.length };
}

export async function fetchQuotes(fetcher = fetch) {
  const response = await fetcher(BOOK_URL, {
    signal: AbortSignal.timeout(15000), redirect: 'error',
    headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
  });
  if (!response.ok) throw new Error(`OKX HTTP ${response.status}`);
  const result = selectQuotes(await response.json());
  return { ...result, fetchedAt: new Date() };
}

export function quoteText(result) {
  const lines = ['OKX 卖出 USDT 参考报价 TOP 10', '支付宝 / 微信', ''];
  for (const [i, q] of result.quotes.entries()) {
    const price = q.price.toLocaleString('en-US', { useGrouping: false, minimumFractionDigits: 2, maximumFractionDigits: 8 });
    lines.push(`${i + 1}) ${price}  ${q.name}`);
  }
  if (!result.quotes.length) lines.push('暂无符合条件的报价。');
  return lines.join('\n');
}
