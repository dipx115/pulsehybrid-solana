export type ChartTimeframe = '1H' | '1D' | '7D' | '30D' | '1Y';

export type HistoricalSource = 'COINGECKO' | 'GECKOTERMINAL' | 'ANCHORED_FALLBACK';

export interface OhlcCandle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface HistoricalCandlesResult {
  candles: OhlcCandle[];
  source: HistoricalSource;
}

const TARGET_CANDLES = 36;

// Public CoinGecko IDs for flagship Solana memecoins, AI tokens, and majors
const COINGECKO_ID_MAP: Record<string, string> = {
  SOL: 'solana',
  BTC: 'bitcoin',
  WIF: 'dogwifcoin',
  BONK: 'bonk',
  POPCAT: 'popcat',
  PENGU: 'pudgy-penguins',
  TRUMP: 'official-trump',
  MELANIA: 'melania-meme',
  PNUT: 'peanut-the-squirrel',
  MOODENG: 'moo-deng',
  BOME: 'book-of-meme',
  MEW: 'cat-in-a-dogs-world',
  SLERF: 'slerf',
  MYRO: 'myro',
  WEN: 'wen-4',
  GIGA: 'gigachad-2',
  MICHI: 'michi',
  RETARDIO: 'retardio',
  PONKE: 'ponke',
  FWOG: 'fwog',
  MOTHER: 'mother-iggy',
  DADDY: 'daddy-tate',
  CHILLGUY: 'chill-guy',
  SAMO: 'samoyedcoin',
  SPX: 'spx6900',
  BAN: 'comedian',
  MUMU: 'mumu-the-bull-3',
  BILLY: 'billy',
  MANEKI: 'maneki',
  HEGE: 'hege',
  SILLY: 'silly-dragon',
  CWIF: 'catwifhat',
  MOG: 'mog-coin',
  FARTCOIN: 'fartcoin',
  GOAT: 'goatseus-maximus',
  ACT: 'act-i-the-ai-prophecy',
  AI16Z: 'ai16z',
  ZEREBRO: 'zerebro',
  GRIFFAIN: 'griffain',
  VIRTUAL: 'virtual-protocol',
  SWARMS: 'swarms',
  ARC: 'ai-rig-complex',
  ELIZA: 'eliza',
  PIPPIN: 'pippin',
  ALCH: 'alchemist-ai',
  JUP: 'jupiter-exchange-solana',
  RAY: 'raydium',
  PYTH: 'pyth-network',
  RENDER: 'render-token',
  HNT: 'helium',
  DRIFT: 'drift-protocol',
  KMNO: 'kamino',
  ORCA: 'orca',
  JTO: 'jito-governance-token',
  TNSR: 'tensor',
  W: 'wormhole',
  ZEUS: 'zeus-network',
  IO: 'io',
  CLOUD: 'sanctum-2',
  GRASS: 'grass',
  INF: 'sanctum-infinity',
  NOS: 'nosana',
  MOBILE: 'helium-mobile',
  IOT: 'helium-iot',
  PRCL: 'parcl',
  MNDE: 'marinade',
  MPLX: 'metaplex',
  SHDW: 'genesysgo-shadow',
  HONEY: 'hivemapper',
};

const TIMEFRAME_SPAN_MS: Record<ChartTimeframe, number> = {
  '1H': 60 * 60_000,
  '1D': 24 * 60 * 60_000,
  '7D': 7 * 24 * 60 * 60_000,
  '30D': 30 * 24 * 60 * 60_000,
  '1Y': 365 * 24 * 60 * 60_000,
};

const TIMEFRAME_DAYS: Record<ChartTimeframe, number> = {
  '1H': 1,
  '1D': 1,
  '7D': 7,
  '30D': 30,
  '1Y': 365,
};

// In-memory cache (per symbol + timeframe) to prevent rate-limiting when switching tabs/timeframes
const CANDLE_CACHE = new Map<
  string,
  { candles: OhlcCandle[]; source: HistoricalSource; fetchedAt: number }
>();
const CACHE_TTL_MS = 180_000; // 3 minutes
const POOL_ADDRESS_CACHE = new Map<string, string>();

export function roundChartPrice(value: number, decimals: number): number {
  const safe = Math.max(1e-12, value);
  return Number(safe.toFixed(decimals));
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createPrng(seed: number) {
  let state = seed || 1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Smart historical candle generator anchored to the token's live Pyth/DexScreener price
 * and 24h % change for long-tail/new memecoins or API rate-limit fallback.
 */
export function generateFallbackCandles({
  symbol,
  livePrice,
  change24h,
  decimals,
  timeframe,
  count = TARGET_CANDLES,
}: {
  symbol: string;
  livePrice: number;
  change24h: number;
  decimals: number;
  timeframe: ChartTimeframe;
  count?: number;
}): OhlcCandle[] {
  const now = Date.now();
  const safeLive = Math.max(1e-10, livePrice);
  const spanMs = TIMEFRAME_SPAN_MS[timeframe];
  const stepMs = spanMs / Math.max(1, count - 1);

  const volByTf: Record<ChartTimeframe, number> = {
    '1H': 0.0042,
    '1D': 0.013,
    '7D': 0.036,
    '30D': 0.072,
    '1Y': 0.145,
  };
  const stepVol = volByTf[timeframe];
  const rand = createPrng(hashSeed(`${symbol}:${timeframe}`));

  // Anchor 1D start price to the real 24h % change; scale drift sensibly for longer windows
  const clamped24h = Math.max(-75, Math.min(250, change24h));
  const start24h = safeLive / Math.max(0.25, 1 + clamped24h / 100);
  const startPrice =
    timeframe === '1D'
      ? start24h
      : timeframe === '1H'
      ? safeLive / (1 + (clamped24h / 100) * 0.12)
      : safeLive / Math.max(0.25, 1 + (clamped24h / 100) * (timeframe === '7D' ? 1.4 : timeframe === '30D' ? 2.1 : 2.8) * (0.4 + rand() * 0.6));

  // Build Brownian bridge from startPrice -> safeLive
  const closes: number[] = new Array(count);
  closes[0] = startPrice;
  closes[count - 1] = safeLive;

  let cur = startPrice;
  const rawSeries: number[] = [startPrice];
  for (let i = 1; i < count; i += 1) {
    const wave = Math.sin(i * 0.48 + rand() * 0.4) * stepVol * 0.45;
    const shock = (rand() - 0.485) * stepVol * 1.45;
    cur = Math.max(safeLive * 0.12, cur * (1 + wave + shock));
    rawSeries.push(cur);
  }

  // Smooth bridge adjustment so final close matches livePrice exactly
  const rawEnd = rawSeries[count - 1];
  const endDiff = safeLive - rawEnd;
  for (let i = 1; i < count; i += 1) {
    const progress = i / (count - 1);
    closes[i] = Math.max(safeLive * 0.1, rawSeries[i] + endDiff * progress);
  }
  closes[count - 1] = safeLive;

  const candles: OhlcCandle[] = [];
  for (let i = 0; i < count; i += 1) {
    const close = roundChartPrice(closes[i], decimals);
    const open =
      i === 0
        ? roundChartPrice(startPrice * (1 + (rand() - 0.5) * stepVol * 0.5), decimals)
        : candles[i - 1].close;
    const bodySpan = Math.abs(close - open);
    const minWick = Math.max(close, open) * stepVol * 0.22;
    const upperWick = minWick * (0.3 + rand() * 1.35) + bodySpan * rand() * 0.5;
    const lowerWick = minWick * (0.3 + rand() * 1.35) + bodySpan * rand() * 0.5;
    const high = roundChartPrice(Math.max(open, close) + upperWick, decimals);
    const low = roundChartPrice(Math.max(1e-12, Math.min(open, close) - lowerWick), decimals);
    const time = Math.round(now - (count - 1 - i) * stepMs);
    candles.push({ time, open, high, low, close });
  }

  const last = candles[candles.length - 1];
  last.close = roundChartPrice(safeLive, decimals);
  last.high = roundChartPrice(Math.max(last.high, last.open, last.close), decimals);
  last.low = roundChartPrice(Math.min(last.low, last.open, last.close), decimals);
  last.time = now;

  return candles;
}

/**
 * Aggregate raw [timestampMs, price] points from CoinGecko market_chart into clean OHLC candles.
 */
function aggregatePricePointsToOhlc(
  points: Array<[number, number]>,
  decimals: number,
  timeframe: ChartTimeframe,
  livePrice: number
): OhlcCandle[] {
  const now = Date.now();
  const filtered =
    timeframe === '1H'
      ? points.filter(([ts]) => ts >= now - 95 * 60_000)
      : points;

  const usable = filtered.length >= 12 ? filtered : points.slice(-TARGET_CANDLES);
  if (usable.length < 6) return [];

  const bucketCount = Math.min(TARGET_CANDLES, usable.length);
  const bucketSize = usable.length / bucketCount;
  const candles: OhlcCandle[] = [];

  for (let b = 0; b < bucketCount; b += 1) {
    const startIdx = Math.floor(b * bucketSize);
    const endIdx = Math.min(usable.length, Math.floor((b + 1) * bucketSize));
    const slice = usable.slice(startIdx, Math.max(startIdx + 1, endIdx));
    if (slice.length === 0) continue;

    const prices = slice.map((p) => p[1]).filter((v) => Number.isFinite(v) && v > 0);
    if (prices.length === 0) continue;

    const prevClose = candles.length > 0 ? candles[candles.length - 1].close : prices[0];
    const open = roundChartPrice(prevClose, decimals);
    const close = roundChartPrice(prices[prices.length - 1], decimals);
    let high = roundChartPrice(Math.max(open, close, ...prices), decimals);
    let low = roundChartPrice(Math.min(open, close, ...prices), decimals);

    // For sparse buckets (e.g. single point per bucket), synthesize subtle realistic wicks
    if (prices.length === 1 && open !== close) {
      const span = Math.abs(close - open);
      high = roundChartPrice(Math.max(open, close) + span * 0.2, decimals);
      low = roundChartPrice(Math.max(1e-12, Math.min(open, close) - span * 0.2), decimals);
    }

    const time = slice[slice.length - 1][0];
    candles.push({ time, open, high, low, close });
  }

  if (candles.length < 6) return [];

  // Anchor the active rightmost candle to live Pyth/DexScreener price if coherent
  const last = candles[candles.length - 1];
  const driftRatio = Math.abs(livePrice - last.close) / Math.max(1e-12, livePrice);
  if (driftRatio > 0.45) {
    // Contract/ID mismatch guard (e.g., bridged token mismatch)
    return [];
  }

  const roundedLive = roundChartPrice(livePrice, decimals);
  last.close = roundedLive;
  last.high = roundChartPrice(Math.max(last.high, last.open, roundedLive), decimals);
  last.low = roundChartPrice(Math.min(last.low, last.open, roundedLive), decimals);
  last.time = now;

  return candles;
}

async function fetchCoinGeckoCandles({
  ticker,
  mintAddress,
  timeframe,
  decimals,
  livePrice,
  signal,
}: {
  ticker: string;
  mintAddress?: string;
  timeframe: ChartTimeframe;
  decimals: number;
  livePrice: number;
  signal: AbortSignal;
}): Promise<OhlcCandle[] | null> {
  const cgId = COINGECKO_ID_MAP[ticker.toUpperCase()];
  const days = TIMEFRAME_DAYS[timeframe];

  const urls: string[] = [];
  if (cgId) {
    urls.push(
      `https://api.coingecko.com/api/v3/coins/${encodeURIComponent(
        cgId
      )}/market_chart?vs_currency=usd&days=${days}`
    );
  }
  if (mintAddress) {
    urls.push(
      `https://api.coingecko.com/api/v3/coins/solana/contract/${encodeURIComponent(
        mintAddress
      )}/market_chart/?vs_currency=usd&days=${days}`
    );
  }

  for (const url of urls) {
    try {
      const res = await fetch(url, { signal });
      if (!res.ok) continue;
      const json = (await res.json()) as { prices?: Array<[number, number]> };
      if (!Array.isArray(json.prices) || json.prices.length < 6) continue;
      const aggregated = aggregatePricePointsToOhlc(
        json.prices,
        decimals,
        timeframe,
        livePrice
      );
      if (aggregated.length >= 6) {
        return aggregated;
      }
    } catch {
      if (signal.aborted) return null;
    }
  }

  return null;
}

async function fetchGeckoTerminalCandles({
  mintAddress,
  timeframe,
  decimals,
  livePrice,
  signal,
}: {
  mintAddress?: string;
  timeframe: ChartTimeframe;
  decimals: number;
  livePrice: number;
  signal: AbortSignal;
}): Promise<OhlcCandle[] | null> {
  if (!mintAddress) return null;

  try {
    let poolAddress = POOL_ADDRESS_CACHE.get(mintAddress);
    if (!poolAddress) {
      const poolsRes = await fetch(
        `https://api.geckoterminal.com/api/v2/networks/solana/tokens/${encodeURIComponent(
          mintAddress
        )}/pools?page=1`,
        { signal }
      );
      if (!poolsRes.ok) return null;
      const poolsJson = (await poolsRes.json()) as {
        data?: Array<{ attributes?: { address?: string } }>;
      };
      poolAddress = poolsJson.data?.[0]?.attributes?.address;
      if (!poolAddress) return null;
      POOL_ADDRESS_CACHE.set(mintAddress, poolAddress);
    }

    const gtQuery: Record<ChartTimeframe, { tf: 'minute' | 'hour' | 'day'; agg: number; limit: number }> = {
      '1H': { tf: 'minute', agg: 1, limit: 60 },
      '1D': { tf: 'hour', agg: 1, limit: 24 },
      '7D': { tf: 'hour', agg: 4, limit: 42 },
      '30D': { tf: 'day', agg: 1, limit: 30 },
      '1Y': { tf: 'day', agg: 1, limit: 365 },
    };
    const cfg = gtQuery[timeframe];

    const ohlcvRes = await fetch(
      `https://api.geckoterminal.com/api/v2/networks/solana/pools/${encodeURIComponent(
        poolAddress
      )}/ohlcv/${cfg.tf}?aggregate=${cfg.agg}&limit=${cfg.limit}&currency=usd`,
      { signal }
    );
    if (!ohlcvRes.ok) return null;

    const ohlcvJson = (await ohlcvRes.json()) as {
      data?: {
        attributes?: {
          ohlcv_list?: Array<[number, number, number, number, number, number]>;
        };
      };
    };

    const rawList = ohlcvJson.data?.attributes?.ohlcv_list;
    if (!Array.isArray(rawList) || rawList.length < 6) return null;

    // GeckoTerminal returns newest-first [timestampSec, o, h, l, c, v]; reverse to chronological
    const chronological = [...rawList].reverse();
    let sliced = chronological;

    // If 1Y daily list has > 36 candles, bucket cleanly into ~36 multi-day candles
    if (chronological.length > TARGET_CANDLES) {
      const bucketCount = TARGET_CANDLES;
      const bucketSize = chronological.length / bucketCount;
      const aggregated: OhlcCandle[] = [];
      for (let b = 0; b < bucketCount; b += 1) {
        const start = Math.floor(b * bucketSize);
        const end = Math.min(chronological.length, Math.floor((b + 1) * bucketSize));
        const chunk = chronological.slice(start, Math.max(start + 1, end));
        if (chunk.length === 0) continue;
        const open = roundChartPrice(chunk[0][1], decimals);
        const high = roundChartPrice(Math.max(...chunk.map((c) => c[2])), decimals);
        const low = roundChartPrice(Math.min(...chunk.map((c) => c[3])), decimals);
        const close = roundChartPrice(chunk[chunk.length - 1][4], decimals);
        const time = chunk[chunk.length - 1][0] * 1000;
        aggregated.push({ time, open, high, low, close });
      }
      sliced = aggregated.map((c) => [c.time / 1000, c.open, c.high, c.low, c.close, 0]);
    }

    const candles: OhlcCandle[] = sliced.map(([tsSec, o, h, l, c]) => ({
      time: tsSec * 1000,
      open: roundChartPrice(o, decimals),
      high: roundChartPrice(h, decimals),
      low: roundChartPrice(l, decimals),
      close: roundChartPrice(c, decimals),
    }));

    if (candles.length < 6) return null;

    const last = candles[candles.length - 1];
    const driftRatio = Math.abs(livePrice - last.close) / Math.max(1e-12, livePrice);
    if (driftRatio > 0.45) return null;

    const roundedLive = roundChartPrice(livePrice, decimals);
    last.close = roundedLive;
    last.high = roundChartPrice(Math.max(last.high, last.open, roundedLive), decimals);
    last.low = roundChartPrice(Math.min(last.low, last.open, roundedLive), decimals);
    last.time = Date.now();

    return candles;
  } catch {
    return null;
  }
}

export async function fetchRealHistoricalCandles({
  symbol,
  ticker,
  mintAddress,
  livePrice,
  change24h,
  decimals,
  timeframe,
  signal,
}: {
  symbol: string;
  ticker: string;
  mintAddress?: string;
  livePrice: number;
  change24h: number;
  decimals: number;
  timeframe: ChartTimeframe;
  signal: AbortSignal;
}): Promise<HistoricalCandlesResult> {
  const cacheKey = `${symbol}:${timeframe}`;
  const cached = CANDLE_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    const synced = cached.candles.map((c, idx) =>
      idx === cached.candles.length - 1
        ? {
            ...c,
            close: roundChartPrice(livePrice, decimals),
            high: roundChartPrice(Math.max(c.high, livePrice), decimals),
            low: roundChartPrice(Math.min(c.low, livePrice), decimals),
          }
        : c
    );
    return { candles: synced, source: cached.source };
  }

  // Try CoinGecko market_chart first, then GeckoTerminal Solana pool OHLCV
  const cgCandles = await fetchCoinGeckoCandles({
    ticker,
    mintAddress,
    timeframe,
    decimals,
    livePrice,
    signal,
  });

  if (signal.aborted) {
    return {
      candles: generateFallbackCandles({
        symbol,
        livePrice,
        change24h,
        decimals,
        timeframe,
      }),
      source: 'ANCHORED_FALLBACK',
    };
  }

  if (cgCandles && cgCandles.length >= 6) {
    CANDLE_CACHE.set(cacheKey, {
      candles: cgCandles,
      source: 'COINGECKO',
      fetchedAt: Date.now(),
    });
    return { candles: cgCandles, source: 'COINGECKO' };
  }

  const gtCandles = await fetchGeckoTerminalCandles({
    mintAddress,
    timeframe,
    decimals,
    livePrice,
    signal,
  });

  if (gtCandles && gtCandles.length >= 6) {
    CANDLE_CACHE.set(cacheKey, {
      candles: gtCandles,
      source: 'GECKOTERMINAL',
      fetchedAt: Date.now(),
    });
    return { candles: gtCandles, source: 'GECKOTERMINAL' };
  }

  const fallback = generateFallbackCandles({
    symbol,
    livePrice,
    change24h,
    decimals,
    timeframe,
  });
  return { candles: fallback, source: 'ANCHORED_FALLBACK' };
}
