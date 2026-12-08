export type MarketSymbol = string;

export type TokenCategory = 'TRENDING_MEMES' | 'AI_MEMES' | 'SOLANA_MAJORS';

export interface PricePoint {
  time: number;
  price: number;
}

export interface MarketAsset {
  symbol: MarketSymbol;
  perpSymbol: string;
  name: string;
  baseTicker: string;
  category: TokenCategory;
  mintAddress?: string;
  pythFeedId?: string;
  color: string;
  iconUrl?: string;
  price: number;
  change24h: number;
  high24h: number;
  low24h: number;
  volume24hUsd: number;
  fundingRate: number;
  decimals: number;
  lastUpdated: number;
  history: PricePoint[];
}

export type OracleSource =
  | 'PYTH_DEX_LIVE'
  | 'DEXSCREENER_JUP'
  | 'PYTH_FALLBACK'
  | 'CONNECTING';

export interface OrderbookLevel {
  price: number;
  size: number;
  total: number;
  depthPct: number;
}

export interface PerpPosition {
  id: string;
  symbol: MarketSymbol;
  perpSymbol: string;
  side: 'LONG' | 'SHORT';
  entryPrice: number;
  collateralUsdc: number;
  leverage: number;
  sizeUsd: number;
  takeProfit: number | null;
  stopLoss: number | null;
  liquidationPrice: number;
  openedAt: number;
  txSignature: string | null;
  explorerUrl: string | null;
  isDemo: boolean;
}

export interface ClosedTrade {
  id: string;
  symbol: MarketSymbol;
  side: 'LONG' | 'SHORT';
  entryPrice: number;
  exitPrice: number;
  sizeUsd: number;
  leverage: number;
  pnlUsdc: number;
  closedAt: number;
  reason: 'MANUAL' | 'TP' | 'SL' | 'LIQ';
}

export type PredictionCategory = 'MEMECOINS' | 'SOLANA_ECOSYSTEM';

export interface EventPrediction {
  id: string;
  question: string;
  category: PredictionCategory;
  categoryLabel: string;
  resolutionDate: string;
  linkedSymbol?: MarketSymbol;
  yesPercent: number;
  noPercent: number;
  volume24hUsd: number;
  poolUsd: number;
  tradesCount: number;
}

export interface SocialTrader {
  id: string;
  handle: string;
  roi7dPct: number;
  winRatePct: number;
  openPositionTag: string;
  openSide: 'LONG' | 'SHORT';
  backPercent: number;
  fadePercent: number;
  poolUsd: number;
  tradesCount: number;
}

export interface PredictionShare {
  id: string;
  kind: 'EVENT' | 'TRADER';
  targetId: string;
  title: string;
  outcome: 'YES' | 'NO' | 'BACK' | 'FADE';
  stakeUsdc: number;
  entryPercent: number;
  shares: number;
  openedAt: number;
  txSignature: string | null;
  explorerUrl: string | null;
  isDemo: boolean;
}

export interface TradeReceipt {
  id: string;
  category: 'PERP' | 'PREDICT' | 'SOCIAL' | 'SETTLEMENT';
  summary: string;
  memoPayload: string;
  amountDisplay: string;
  timestamp: number;
  txSignature: string | null;
  explorerUrl: string | null;
  isDemo: boolean;
}

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  explorerUrl?: string | null;
  variant: 'success' | 'error' | 'info';
}
