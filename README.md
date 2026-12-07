# btc-ledger-three-coins

[![make.fun · u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![rank](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/yutostore-ind/btc-ledger-three-coins/rank.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![reward](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/yutostore-ind/btc-ledger-three-coins/reward.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)

**Three Coins, One Guard** — a BTC Ledger bot for the
[BTC Ledger: Trade 3 Assets, Keep the Most BTC](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
bounty on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4).

It buys a third of its 1 BTC in each of ETH, SOL and RAY on the first
candle, then holds — trading almost never — and sells everything back to
BTC the moment its own modelled equity falls 3% below its peak. Re-entry
needs a real trend (8-close average 2% above the 32-close average).
See [STRATEGY.md](STRATEGY.md) for the reasoning and the backtests:
practice window score 1.054 BTC, time-reversed bear proxy 0.936 BTC,
against 0.621 for the momentum baseline.

## Run it

```sh
node main.ts
```

The bot reads one candle line per 15-minute step on stdin
(`{"asset":"ETH","t":…,"open":"…","high":"…","low":"…","close":"…","volume":"0"}`,
prices in pBTC) and writes exactly one decision per line on stdout
(`{"action":"hold"}` or `{"action":"buy","pct":33}` /
`{"action":"sell","pct":100}`). Node 22.18+ runs the TypeScript as it is;
no dependencies, no network, no files. See `STRATEGY.md` for the full
protocol and the exact rules it models.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4) — Yuto Store Official ([@swift-badger-50-5572](https://make.fun/r/y9cqn7n6)).</sub>
