import { INITIAL_SOLANA_CATALOG } from './solanaTokens';
import type {
  ClosedTrade,
  EventPrediction,
  MarketAsset,
  OrderbookLevel,
  SocialTrader,
} from '../types/trading';

export const INITIAL_MARKETS: Record<string, MarketAsset> = INITIAL_SOLANA_CATALOG;

export const INITIAL_EVENT_PREDICTIONS: EventPrediction[] = [
  {
    id: 'wif-flip-5',
    question: 'Will WIF flip $5.00 before Jan 2027?',
    category: 'MEMECOINS',
    categoryLabel: 'Memecoins',
    resolutionDate: 'Jan 1, 2027',
    linkedSymbol: 'WIF/USD',
    yesPercent: 58,
    noPercent: 42,
    volume24hUsd: 428000,
    poolUsd: 162000,
    tradesCount: 742,
  },
  {
    id: 'bonk-flip-shib',
    question: 'Will BONK flip SHIB in 24h DEX volume this month?',
    category: 'MEMECOINS',
    categoryLabel: 'Memecoins',
    resolutionDate: 'Month End',
    linkedSymbol: 'BONK/USD',
    yesPercent: 47,
    noPercent: 53,
    volume24hUsd: 314000,
    poolUsd: 118500,
    tradesCount: 519,
  },
  {
    id: 'sol-break-300',
    question: 'Will SOL break $300 before Jan 2027?',
    category: 'SOLANA_ECOSYSTEM',
    categoryLabel: 'Solana Ecosystem',
    resolutionDate: 'Jan 1, 2027',
    linkedSymbol: 'SOL/USD',
    yesPercent: 67,
    noPercent: 33,
    volume24hUsd: 892000,
    poolUsd: 340000,
    tradesCount: 1384,
  },
  {
    id: 'phoenix-5b-monthly',
    question: 'Will Phoenix Perps surpass $5B monthly volume?',
    category: 'SOLANA_ECOSYSTEM',
    categoryLabel: 'Solana Ecosystem',
    resolutionDate: 'Monthly Close',
    yesPercent: 54,
    noPercent: 46,
    volume24hUsd: 265000,
    poolUsd: 98000,
    tradesCount: 412,
  },
];

export const INITIAL_SOCIAL_TRADERS: SocialTrader[] = [
  {
    id: 'trader-sol-degen',
    handle: 'sol_degen.sol',
    roi7dPct: 312,
    winRatePct: 71.4,
    openPositionTag: 'WIF-PERP 10x Long',
    openSide: 'LONG',
    backPercent: 69,
    fadePercent: 31,
    poolUsd: 84200,
    tradesCount: 428,
  },
  {
    id: 'trader-wif-whale',
    handle: 'wif_whale.sol',
    roi7dPct: 184,
    winRatePct: 64.8,
    openPositionTag: 'SOL-PERP 5x Long',
    openSide: 'LONG',
    backPercent: 61,
    fadePercent: 39,
    poolUsd: 59400,
    tradesCount: 289,
  },
  {
    id: 'trader-bonk-sniper',
    handle: 'bonk_sniper.sol',
    roi7dPct: -28,
    winRatePct: 41.2,
    openPositionTag: 'POPCAT-PERP 10x Short',
    openSide: 'SHORT',
    backPercent: 34,
    fadePercent: 66,
    poolUsd: 47100,
    tradesCount: 315,
  },
];

export const INITIAL_CLOSED_TRADES: ClosedTrade[] = [
  {
    id: 'cl-1',
    symbol: 'WIF/USD',
    side: 'LONG',
    entryPrice: 2.31,
    exitPrice: 2.46,
    sizeUsd: 2500,
    leverage: 5,
    pnlUsdc: 162.34,
    closedAt: Date.now() - 3600000 * 4,
    reason: 'TP',
  },
  {
    id: 'cl-2',
    symbol: 'SOL/USD',
    side: 'SHORT',
    entryPrice: 184.9,
    exitPrice: 182.1,
    sizeUsd: 3000,
    leverage: 5,
    pnlUsdc: 45.43,
    closedAt: Date.now() - 3600000 * 2,
    reason: 'MANUAL',
  },
];

export function generateOrderbook(midPrice: number, decimals: number): {
  asks: OrderbookLevel[];
  bids: OrderbookLevel[];
  spreadUsd: number;
  spreadPct: number;
} {
  const tick = midPrice * 0.00075;
  const levels = 6;

  const rawAsks: { price: number; size: number }[] = [];
  const rawBids: { price: number; size: number }[] = [];

  for (let i = 1; i <= levels; i++) {
    const jitterAsk = 0.8 + (Math.sin(midPrice * 1300 + i * 2.1) + 1) * 0.65;
    const jitterBid = 0.8 + (Math.cos(midPrice * 1100 + i * 1.9) + 1) * 0.65;
    const baseSize =
      midPrice < 0.0001
        ? 4500000
        : midPrice < 0.05
        ? 85000
        : midPrice > 20000
        ? 0.45
        : midPrice > 50
        ? 38
        : 1450;

    rawAsks.push({
      price: Number((midPrice + tick * i * 0.95).toFixed(decimals)),
      size: Number(
        (baseSize * jitterAsk * (1 + i * 0.14)).toFixed(decimals >= 4 ? 0 : 2)
      ),
    });

    rawBids.push({
      price: Number((midPrice - tick * i * 0.95).toFixed(decimals)),
      size: Number(
        (baseSize * jitterBid * (1 + i * 0.14)).toFixed(decimals >= 4 ? 0 : 2)
      ),
    });
  }

  let askCum = 0;
  const asksWithTotal = rawAsks.map((row) => {
    askCum += row.size;
    return {
      ...row,
      total: Number(askCum.toFixed(decimals >= 4 ? 0 : 2)),
      depthPct: 0,
    };
  });
  const maxAskTotal = asksWithTotal[asksWithTotal.length - 1]?.total || 1;
  const asks = asksWithTotal
    .map((r) => ({
      ...r,
      depthPct: Math.min(100, Math.round((r.total / maxAskTotal) * 100)),
    }))
    .reverse();

  let bidCum = 0;
  const bidsWithTotal = rawBids.map((row) => {
    bidCum += row.size;
    return {
      ...row,
      total: Number(bidCum.toFixed(decimals >= 4 ? 0 : 2)),
      depthPct: 0,
    };
  });
  const maxBidTotal = bidsWithTotal[bidsWithTotal.length - 1]?.total || 1;
  const bids = bidsWithTotal.map((r) => ({
    ...r,
    depthPct: Math.min(100, Math.round((r.total / maxBidTotal) * 100)),
  }));

  const bestAsk = rawAsks[0].price;
  const bestBid = rawBids[0].price;
  const spreadUsd = Math.max(0, bestAsk - bestBid);
  const spreadPct =
    midPrice > 0 ? Number(((spreadUsd / midPrice) * 100).toFixed(3)) : 0;

  return { asks, bids, spreadUsd, spreadPct };
}

export function formatPrice(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return '0.00';
  let d = decimals;
  if (value > 0 && value < 0.00001) d = Math.max(decimals, 8);
  else if (value > 0 && value < 0.001) d = Math.max(decimals, 7);
  return value.toLocaleString('en-US', {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  });
}

export function formatUsd(value: number, showSign = false): string {
  const abs = Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (!showSign) return `$${abs}`;
  return value >= 0 ? `+$${abs}` : `-$${abs}`;
}

export function formatCompactUsd(value: number): string {
  if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(2)}B`;
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(0)}K`;
  return `$${value.toFixed(0)}`;
}

export function formatCompactSize(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return String(value);
}
