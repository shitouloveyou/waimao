# Telegram USDT quote queries

The existing inquiry notifications and daily summary remain unchanged. A separate
`edgevora-telegram-query.service` receives `z0`, `查询汇率`, `/usdt`, `汇率`, or `USDT汇率` in the
configured owner's private chat. Replies install a persistent, resized
`查询汇率` reply keyboard. Send `z0` once after deployment to display it. `/help` and `/start` explain the command.
No OKX login or trading credentials are used. The bot only reads public quotes.

## Data and ranking

The website endpoint `/v3/c2c/tradingOrders/books` is not a stable documented
merchant API and may change or refuse requests. `side=buy` selects advertisers
buying USDT (the user sells USDT and receives CNY). Filter on `aliPay` or `wxPay`,
deduplicate ad IDs, numerically sort descending, and show up to ten ads combined.
Two ads from the same merchant can remain if their limits/payment terms differ.
Bank-only offers are excluded. Amount is not filtered. The compact reply shows only rank, CNY price per USDT and merchant name.

The server sample returned 200 ads. Pagination and full-market coverage are not
verified. The ranking is within the returned snapshot, not a guaranteed market-wide best price.
The compact reply labels prices as reference quotes and omits limits and timestamps
at the owner’s request. Every accepted query still fetches a fresh snapshot. No cache or fallback exchange rate is
used. Empty eligible results and upstream failures are reported explicitly.

## Deployment (Tencent website server)

After `git pull --ff-only` in `/srv/edgevora/app`, check the read-only source with
`node scripts/telegram-query.mjs check`. No Next.js build/restart is needed for
this standalone Node service. Existing environment variables:
`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `DATA_DIR=/srv/edgevora/data`.

Copy `deploy/edgevora-telegram-query.service` to `/etc/systemd/system/`, run
`sudo systemctl daemon-reload`, then
`sudo systemctl enable --now edgevora-telegram-query.service`.
Verify status and send `/usdt` in Telegram. Do not run another getUpdates consumer
(including `telegram.mjs chat-id`) while this service is active. Existing outgoing
daily messages are compatible. A pre-existing webhook is not deleted; startup
fails instead so its purpose can be checked.

Inspect logs with `sudo journalctl -u edgevora-telegram-query -n 30 --no-pager`.
Stop only this feature with `sudo systemctl disable --now edgevora-telegram-query`.
Updates use a private offset file in DATA_DIR, with checkpoint-before-reply for
at-most-once processing. A crash during a reply can lose that reply; send the
command again. Commands older than two minutes are ignored. Repeated messages
within ten seconds are ignored to avoid request bursts. Only the configured
private chat **and** sender ID are accepted. Raw errors, token URLs and customer
data are never logged.

## Verification

`node --test tests/telegram-query.test.mjs tests/telegram.test.mjs`

Local tests use representative response fields; live end-to-end verification
requires the Tencent server because the development network received HTTP 403.
