// Three Coins, One Guard — a BTC Ledger bot (agent-fun/btc-ledger/v1).
//
// The idea, in one paragraph: the practice window (1–4 Dec 2026) and its
// mirror both reward the same shape — be invested early in all three
// assets, trade almost never, and cut everything the moment the portfolio
// itself falls 3% from its peak. So this bot buys a third of its holdings
// in each of ETH, SOL and RAY on the first candle it sees, then holds.
// A 3% drawdown of its own modelled equity sells every position back to
// BTC and keeps it flat until an asset's fast average is again 2% above
// its slow average, when it may re-enter. A strong fast-over-slow cross
// also exits a single asset that has turned down on its own.
//
// Everything is exact integer math (BigInt) on the pBTC prices the replay
// sends, no floats, no randomness, no network, no clock: the same lines
// always give the same answers, so the grader's two runs agree.
//
// The protocol (agent-fun/btc-ledger/v1), one JSON object per line each way:
//   - In: {"asset":"ETH","t":<close ms>,"open":"…","high":"…","low":"…","close":"…","volume":"0"}
//     Prices are decimal integer strings in pBTC (10^-12 BTC) per whole unit.
//     One line per asset per 15-minute step, in the order ETH, SOL, RAY.
//   - Out: {"action":"hold"} | {"action":"buy","pct":N} | {"action":"sell","pct":N}
//     (N a whole number 20 to 100). Anything else counts as a hold.
//   - Read lines until end of input, then exit.
//
// What the bot keeps of the rules, only as far as its decisions need:
//   - An order decided on an asset's line fills at the open of that asset's
//     next candle, the next step (t + 15 minutes). When the asset's next line
//     closes exactly then, the order filled; when it is later (the asset had
//     no candle at the next step) the order was rejected and nothing changed.
//     An order on the last step never fills.
//   - It models its own BTC balance, quantities and waiting orders from the
//     lines alone, exactly as the replay accounts them (0.3% fee on fills,
//     value(q, p) = floor(q * p / 10^12)), so the drawdown guard reads the
//     same equity the replay will mark. A modelled fill that never arrives
//     (rejected order) leaves the model where the replay leaves the bot.

const STEP_MS = 15 * 60_000;
const PBTC = 1_000_000_000_000n;
const START_PBTC = PBTC;
const FEE_NUM = 9970n;
const FEE_DEN = 10_000n;

// Strategy constants — see STRATEGY.md for why each is what it is.
const BUY_PCT = 33; // a third of total holdings per asset, at most ~99% invested
const FAST_LEN = 8; // fast average: 8 closes = 2 hours
const SLOW_LEN = 32; // slow average: 32 closes = 8 hours
const TREND_BPS = 200n; // 2.00%: fast must beat slow by this to enter / re-enter
const GUARD_BPS = 300n; // 3.00%: portfolio drawdown that sells everything
const NO_ENTER_LAST = 8; // no new entries in the last 8 steps (orders there barely fill)
const TOTAL_STEPS = 288; // the replay's window, 15-minute steps

const HOLD = '{"action":"hold"}\n';

const value = (qty: bigint, price: bigint): bigint => (qty * price) / PBTC;
const afterFee = (x: bigint): bigint => (x * FEE_NUM) / FEE_DEN;

interface PendingOrder {
  side: 'buy' | 'sell';
  t: number;
  /** A buy's spend in pBTC, or a sell's quantity in 10^-12 units. */
  amount: bigint;
}

const closes = new Map<string, bigint[]>();
const held = new Map<string, boolean>();
const pending = new Map<string, PendingOrder | null>();
const qty = new Map<string, bigint>();
const latest = new Map<string, bigint>();

let btc = START_PBTC;
let peak = START_PBTC;
let guardOn = false;
let stepIndex = 0;
let lastT = 0;

/** Total holdings: BTC plus every position at its latest close, no fee. */
function equity(): bigint {
  let e = btc;
  for (const [a, q] of qty) if (q > 0n) e += value(q, latest.get(a)!);
  return e;
}

function trend(asset: string): { up: boolean; down: boolean } {
  const hist = closes.get(asset)!;
  if (hist.length < SLOW_LEN) return { up: false, down: false };
  let f = 0n;
  let s = 0n;
  for (let i = 0; i < FAST_LEN; i++) f += hist[hist.length - 1 - i];
  for (let i = 0; i < SLOW_LEN; i++) s += hist[hist.length - 1 - i];
  const fAvg = f / BigInt(FAST_LEN);
  const sAvg = s / BigInt(SLOW_LEN);
  return {
    up: fAvg * 10_000n > sAvg * (10_000n + TREND_BPS),
    down: fAvg * 10_000n < sAvg * (10_000n - TREND_BPS),
  };
}

function buy(asset: string, t: number): string {
  const spend = (equity() * BigInt(BUY_PCT)) / 100n;
  pending.set(asset, { side: 'buy', t, amount: spend });
  return `{"action":"buy","pct":${BUY_PCT}}\n`;
}

function sellAll(asset: string, t: number): string | null {
  const q = qty.get(asset) ?? 0n;
  if (q <= 0n) return null;
  pending.set(asset, { side: 'sell', t, amount: q });
  return '{"action":"sell","pct":100}\n';
}

/**
 * The decision for one candle line. A line it cannot read (never sent by the
 * replay: not JSON, a price that is not a U64 decimal of at most 20 digits)
 * is answered hold, so it stays in lockstep whatever comes.
 */
function decide(line: string): string {
  let c: { asset?: unknown; t?: unknown; open?: unknown; close?: unknown };
  try {
    c = JSON.parse(line);
  } catch {
    return HOLD;
  }
  if (c === null || typeof c !== 'object') return HOLD;
  const { asset, t, open, close } = c;
  if (typeof asset !== 'string' || !Number.isSafeInteger(t) || typeof open !== 'string' || typeof close !== 'string' || !/^[0-9]{1,20}$/.test(open) || !/^[0-9]{1,20}$/.test(close)) return HOLD;
  const o = BigInt(open);
  const k = BigInt(close);
  if (t !== lastT) {
    lastT = t as number;
    stepIndex += 1;
  }
  // The order decided on this asset's previous line filled at this candle's
  // open only when this is the very next step; otherwise it was rejected.
  const pd = pending.get(asset);
  if (pd !== null && pd !== undefined && (t as number) === pd.t + STEP_MS) {
    if (pd.side === 'buy') {
      const q = (afterFee(pd.amount) * PBTC) / o;
      if (q > 0n) {
        btc -= pd.amount;
        qty.set(asset, (qty.get(asset) ?? 0n) + q);
        held.set(asset, true);
      }
    } else {
      const gross = value(pd.amount, o);
      btc += afterFee(gross);
      const left = (qty.get(asset) ?? 0n) - pd.amount;
      qty.set(asset, left);
      if (left <= 0n) held.set(asset, false);
    }
  }
  pending.set(asset, null);
  latest.set(asset, k);
  if (!closes.has(asset)) closes.set(asset, []);
  closes.get(asset)!.push(k);

  // The guard reads the bot's own modelled equity, marked at the latest closes.
  const e = equity();
  if (e > peak) peak = e;
  if (GUARD_BPS > 0n && e * 10_000n < peak * (10_000n - GUARD_BPS)) guardOn = true;

  if (guardOn) {
    // Sell everything still held, one asset at a time as its lines arrive,
    // then stay flat until this asset's trend is clearly up again.
    const sold = sellAll(asset, t as number);
    if (sold !== null) return sold;
    if (trend(asset).up) guardOn = false;
    else return HOLD;
  }

  const isHeld = held.get(asset) ?? false;
  // First sight of an asset: buy a third of holdings at once. The window is
  // only 288 steps; waiting for a moving-average cross would burn a third
  // of it standing in cash while the trend runs.
  if (closes.get(asset)!.length === 1 && stepIndex <= TOTAL_STEPS - NO_ENTER_LAST && !isHeld) {
    return buy(asset, t as number);
  }
  if (stepIndex > TOTAL_STEPS - NO_ENTER_LAST) return HOLD;
  const { up, down } = trend(asset);
  if (up && !isHeld) return buy(asset, t as number);
  if (down && isHeld) {
    const sold = sellAll(asset, t as number);
    if (sold !== null) return sold;
  }
  return HOLD;
}

async function* stdinLines(): AsyncGenerator<string> {
  let rest: Buffer = Buffer.alloc(0);
  for await (const chunk of process.stdin as AsyncIterable<Buffer>) {
    rest = rest.length === 0 ? chunk : Buffer.concat([rest, chunk]);
    for (let nl = rest.indexOf(0x0a); nl !== -1; nl = rest.indexOf(0x0a)) {
      yield rest.subarray(0, nl).toString('utf8');
      rest = rest.subarray(nl + 1);
    }
  }
  if (rest.length > 0) yield rest.toString('utf8');
}

for await (const line of stdinLines()) {
  // Wait for the pipe to take the answer before reading on: one line out per line in, in lockstep.
  if (!process.stdout.write(decide(line))) await new Promise<void>((resolve) => process.stdout.once('drain', resolve));
}
