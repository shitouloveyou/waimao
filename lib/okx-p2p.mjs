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
  const timestamp = result.fetchedAt.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false });
  const number = n => n.toLocaleString('zh-CN', { maximumFractionDigits: 2 });
  const lines = ['欧易 C2C · 卖出 USDT 收人民币', '收款：支付宝 / 微信 · 合并按价格降序', `查询时间：${timestamp}（北京时间）`, ''];
  for (const [i, q] of result.quotes.entries()) {
    lines.push(`${i + 1}. ¥${q.price.toFixed(4)} / USDT · ${q.name}`, `   ${q.payments.map(p => methods[p]).join(' / ')}｜限额 ¥${number(q.min)}–${number(q.max)}`);
  }
  if (!result.quotes.length) lines.push('本次未返回符合支付方式的有效报价。');
  lines.push('', `本次返回 ${result.returned} 条，符合条件 ${result.eligible} 条，展示前 ${result.quotes.length} 条。`, '仅为本次公开接口返回范围内的广告报价，不保证覆盖全站；未按金额筛选。成交价、账户资格及商家附加条件以欧易页面为准。');
  return lines.join('\n');
}
