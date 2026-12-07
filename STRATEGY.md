# STRATEGY.md — Three Coins, One Guard

## How the bot decides

The bot reads one 15-minute candle per line (ETH, SOL, RAY, each quoted in
BTC) and answers each line with exactly one decision: hold, buy a whole
percent of total holdings, or sell a whole percent.

1. **Enter early, in all three.** On the first candle it sees of each asset
   it buys 33% of total holdings. The window is only 288 steps; waiting for
   a moving-average cross would burn a third of it standing in cash while
   the trend runs. Three equal thirds keep at most ~99% invested and no
   single asset can sink the portfolio alone.
2. **Then almost never trade.** After the opening buys it holds. Every
   round trip costs 0.6% in fees (0.3% each way) plus a fill at the next
   candle's open, so the baseline's candle-by-candle momentum (440 trades
   on the practice window) bleeds itself to a 0.62 score. This bot made
   3 trades on the practice window.
3. **A 3% drawdown guard sells everything.** The bot models its own BTC
   balance, quantities and waiting orders from the lines alone, exactly as
   the replay accounts them (0.3% fee on fills, integer pBTC math), and
   tracks its modelled equity against its peak. If equity falls 3% below
   its peak, it sells every position back to BTC on the next lines and
   stays flat. The guard is what the score rewards: score = final BTC ×
   (1 − worst drawdown), so a 3% cut early is cheaper than riding a 10%
   hole to the end.
4. **Re-entry needs a real trend.** While the guard is on, an asset may
   only be bought again once its fast average (8 closes, 2 hours) is 2%
   above its slow average (32 closes, 8 hours). The same cross exits a
   single asset that has turned down on its own. A 2% threshold keeps
   noise from re-entering the bot into the same fall it just escaped.
5. **No new entries in the last 8 steps.** Orders decided on the last step
   never fill, and a position opened with two steps left has no time to
   earn its fee back. Exits (guard or trend sells) stay allowed to the end.

## What it does not do

- No floats, no randomness, no clock, no network. All prices are compared
  and averaged as BigInt pBTC, so the same lines always give the same
  answers and the grader's two runs agree.
- No external data, no secrets, no files outside the repository. The only
  input is the candle lines on stdin.
- No leverage, no shorting, no prediction of the final window. The final
  window (11–14 Dec 2026) is recorded after entries close; the strategy
  is chosen to behave on either side of it, not fitted to the practice
  window's direction.

## Backtests (local replay, harness's own engine, practice dataset)

| Window | Score (BTC) | Final (BTC) | Worst drawdown | Trades |
|---|---|---|---|---|
| Practice, 1–4 Dec 2026 | 1.054376 | 1.080864 | 2.45% | 3 |
| Practice time-reversed (bear proxy) | 0.936027 | 0.967485 | 3.25% | 6 |
| Momentum baseline, practice | 0.620892 | 0.787967 | 21.20% | 440 |
| Hold baseline, practice | 1.000000 | 1.000000 | 0.00% | 0 (not prize-eligible) |

The time-reversed window is the same candles run backwards: a downtrend
with the practice window's own volatility. The bot loses 6.4% of score
there instead of the 17.7% a buy-and-hold loses (0.823), because the
guard cuts it at −3% and keeps it flat. On the rising practice window
the guard never fires, so the bot scores exactly what buy-and-hold
scores (1.054) while trading 3 times.

## Parameters (in `main.ts`)

- `BUY_PCT = 33` — a third of holdings per asset.
- `FAST_LEN = 8`, `SLOW_LEN = 32` — 2-hour and 8-hour averages.
- `TREND_BPS = 200` — 2.00% fast-over-slow to enter or re-enter.
- `GUARD_BPS = 300` — 3.00% portfolio drawdown that sells everything.
  A 2.50% guard was tried: it fired on ordinary noise and cost the
  practice window (0.953). A 4.00% guard let the bear proxy draw down
  further (0.923). 3.00% was the best of the three on both windows.
- `NO_ENTER_LAST = 8` — no new entries in the final 8 steps.
