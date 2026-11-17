import test from 'node:test';
import assert from 'node:assert/strict';
import { selectQuotes, fetchQuotes, quoteText } from '../lib/okx-p2p.mjs';
import { commandFor, replyFor } from '../scripts/telegram-query.mjs';

const ad = (id, price, payments = ['aliPay'], extra = {}) => ({ id, price, paymentMethods: payments, nickName: `商家${id}`, side: 'buy', baseCurrency: 'usdt', quoteCurrency: 'cny', quoteMinAmountPerOrder: '1000', quoteMaxAmountPerOrder: '50000', availableAmount: '9000', ...extra });
const body = rows => ({ code: 0, data: { buy: rows, sell: [ad('wrong', '99')] } });

test('filters buyer ads, CNY, eligible payment methods, validates numbers, sorts numerically and caps at 10', () => {
  const rows = Array.from({ length: 15 }, (_, i) => ad(String(i), String(6 + i / 100), i % 2 ? ['wxPay'] : ['aliPay', 'wxPay']));
  rows.push(ad('bank', '99', ['bank']), ad('sell', '99', ['aliPay'], { side: 'sell' }), ad('nan', 'NaN'), ad('negative', '-1'), ad('zero', '9', ['aliPay'], { availableAmount: '0' }), ad('fiat', '99', ['aliPay'], { quoteCurrency: 'usd' }), ad('limit', '99', ['aliPay'], { quoteMinAmountPerOrder: 'invalid' }), rows[14]);
  const result = selectQuotes(body(rows));
  assert.equal(result.eligible, 15);
  assert.equal(result.quotes.length, 10);
  assert.equal(result.quotes[0].price, 6.14);
  assert.equal(result.quotes[9].price, 6.05);
  assert.deepEqual(result.quotes[0].payments, ['aliPay', 'wxPay']);
  assert.equal(selectQuotes(body([ad('a', '9.9'), ad('b', '10')])).quotes[0].id, 'b');
});

test('invalid upstream data fails closed rather than falling back to sell ads or stale prices', async () => {
  for (const payload of [{ code: 1, data: { buy: [] } }, { code: 0, data: { sell: [] } }, null]) assert.throws(() => selectQuotes(payload));
  const text = await replyFor('quote', async () => ({ ok: false, status: 403 }));
  assert.match(text, /查询失败/);
  assert.doesNotMatch(text, /¥/);
  const malformed = await replyFor('quote', async () => ({ ok: true, json: async () => { throw new Error('HTML'); } }));
  assert.match(malformed, /查询失败/);
});

test('fetch uses merchant buy side and formats price, payment, limits and snapshot time without markup', async () => {
  const result = await fetchQuotes(async (url, options) => {
    assert.equal(new URL(url).searchParams.get('side'), 'buy');
    assert.equal(options.redirect, 'error');
    return { ok: true, json: async () => body([ad('a', '6.66', ['aliPay', 'wxPay'], { nickName: '商家\n伪造行' })]) };
  });
  result.fetchedAt = new Date('2026-11-17T01:00:00Z');
  const text = quoteText(result);
  assert.match(text, /6.6600/);
  assert.match(text, /支付宝 \/ 微信/);
  assert.match(text, /本次返回 1 条/);
  assert.match(text, /商家 伪造行/);
  assert.match(text, /不保证覆盖全站/);
  assert.ok(text.length < 4096);
  assert.match(quoteText({ ...selectQuotes(body([])), fetchedAt: new Date() }), /未返回/);
});

test('only fresh commands from the configured private owner are accepted', () => {
  const now = Date.now();
  const update = { message: { chat: { type: 'private', id: 123 }, from: { id: 123 }, date: now / 1000, text: '/usdt' } };
  assert.equal(commandFor(update, '123', now), 'quote');
  assert.equal(commandFor(update, '456', now), null);
  for (const change of [{ chat: { type: 'group', id: 123 } }, { from: { id: 456 } }, { date: now / 1000 - 121 }, { text: '/usdt 500' }, { text: 'anything' }]) {
    assert.equal(commandFor({ message: { ...update.message, ...change } }, '123', now), null);
  }
  for (const text of ['z0', 'Z0', '查询汇率', '汇率', 'USDT汇率', '/usdt@Edgevora_bot']) assert.equal(commandFor({ message: { ...update.message, text } }, '123', now), 'quote');
});
