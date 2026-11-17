import { promises as fs } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { telegramConfig, telegramRequest } from '../lib/telegram.mjs';
import { fetchQuotes, quoteText } from '../lib/okx-p2p.mjs';

export function commandFor(update, chatId, now = Date.now()) {
  const m = update.message;
  if (m?.chat?.type !== 'private' || String(m.chat.id) !== chatId || String(m.from?.id) !== chatId || m.from?.is_bot) return null;
  // Never replay stale queries after downtime or first installation.
  if (!Number.isFinite(m.date) || Math.abs(now / 1000 - m.date) > 120) return null;
  const text = String(m.text || '').trim();
  if (/^(?:\/usdt(?:@[a-z0-9_]+)?|z0|查询汇率|汇率|USDT汇率)$/i.test(text)) return 'quote';
  if (/^\/(?:start|help)(?:@[a-z0-9_]+)?$/i.test(text)) return 'help';
  return null;
}

export async function replyFor(command, fetcher = fetch) {
  if (command === 'help') return '点击下方“查询汇率”按钮，或发送 z0，查询卖出 USDT、收支付宝或微信的报价前十名（本次返回范围内按价格降序，不按金额筛选）。';
  try { return quoteText(await fetchQuotes(fetcher)); }
  catch { return '欧易报价查询失败或接口格式发生变化，本次没有可用的实时报价。请稍后点击“查询汇率”或发送 z0；不会用旧价格代替。'; }
}

async function main() {
  if (process.argv[2] === 'check') {
    // Read-only server-side connectivity test: does not consume Telegram updates.
    console.log(quoteText(await fetchQuotes()));
    return;
  }
  if (process.argv[2] !== 'run') throw new Error('Usage: check|run');
  const config = telegramConfig();
  if (!config) throw new Error('Telegram configuration missing');
  const request = (method, body) => telegramRequest(config.token, method, body);
  const webhook = await request('getWebhookInfo', {});
  if (webhook.url) throw new Error('Webhook already configured; refusing to replace it');
  const directory = process.env.DATA_DIR || path.join(process.cwd(), 'data');
  const marker = path.join(directory, 'telegram-query-offset.json');
  let offset = 0;
  try {
    const saved = JSON.parse(await fs.readFile(marker, 'utf8'));
    if (!Number.isSafeInteger(saved.offset) || saved.offset < 0) throw new Error('Invalid offset');
    offset = saved.offset;
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
  let stopping = false;
  process.on('SIGTERM', () => { stopping = true; });
  process.on('SIGINT', () => { stopping = true; });
  let lastReply = 0;
  let failures = 0;
  console.log('Telegram query listener started');
  while (!stopping) {
    try {
      // Existing Telegram helper has an 8-second HTTP timeout.
      const updates = await request('getUpdates', { offset, limit: 100, timeout: 5, allowed_updates: ['message'] });
      if (!Array.isArray(updates)) throw new Error('Invalid updates');
      for (const update of updates) {
        if (stopping) break;
        if (!Number.isSafeInteger(update.update_id) || update.update_id < offset) continue;
        const next = update.update_id + 1;
        const temporary = `${marker}.${process.pid}.tmp`;
        // At most once: checkpoint before reply to avoid duplicate sends after restart.
        await fs.writeFile(temporary, JSON.stringify({ offset: next }), { mode: 0o600 });
        await fs.rename(temporary, marker);
        offset = next;
        const command = commandFor(update, config.chatId);
        if (!command || Date.now() - lastReply < 10000) continue;
        lastReply = Date.now();
        const text = await replyFor(command);
        await request('sendMessage', {
          chat_id: config.chatId, text,
          link_preview_options: { is_disabled: true },
          reply_markup: { keyboard: [[{ text: '查询汇率' }]], resize_keyboard: true, is_persistent: true, one_time_keyboard: false, input_field_placeholder: '点击查询汇率，或输入 z0' },
        });
      }
      failures = 0;
    } catch {
      failures++;
      console.error('Query listener request/state failed; retrying. Credentials and message contents omitted.');
      await sleep(Math.min(30000, 2000 * 2 ** Math.min(failures, 4)));
    }
    if (!stopping) await sleep(500);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(() => {
    console.error('Query service failed. Check configuration, webhook conflict, data permissions and network. Credentials omitted.');
    process.exitCode = 1;
  });
}
