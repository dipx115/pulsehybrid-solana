import { inferDecimals } from '../data/solanaTokens';
import type { MarketAsset, MarketSymbol, OracleSource } from '../types/trading';

export interface MultiOracleUpdate {
  source: OracleSource;
  updates: Record<
    MarketSymbol,
    {
      price?: number;
      change24h?: number;
      volume24hUsd?: number;
      iconUrl?: string;
    }
  >;
  timestamp: number;
}

interface PythParsedEntry {
  id: string;
  price: {
    price: string;
    expo: number;
  };
}

interface PythLatestResponse {
  parsed?: PythParsedEntry[];
}

interface DexScreenerPair {
  chainId?: string;
  baseToken?: {
    address?: string;
    symbol?: string;
    name?: string;
  };
  priceUsd?: string;
  priceChange?: {
    h24?: number;
  };
  volume?: {
    h24?: number;
  };
  info?: {
    imageUrl?: string;
  };
}

interface DexScreenerResponse {
  pairs?: DexScreenerPair[];
}

interface JupiterPriceV2Response {
  data?: Record<
    string,
    {
      id?: string;
      price?: string;
    } | null
  >;
}

async function fetchPythFeeds(
  markets: Record<string, MarketAsset>
): Promise<MultiOracleUpdate['updates']> {
  const feedMap: Record<string, string> = {};
  const ids: string[] = [];

  for (const asset of Object.values(markets)) {
    if (asset.pythFeedId) {
      const cleanId = asset.pythFeedId.toLowerCase().replace(/^0x/, '');
      feedMap[cleanId] = asset.symbol;
      ids.push(asset.pythFeedId);
    }
  }

  if (ids.length === 0) return {};

  const query = ids.map((id) => `ids[]=${encodeURIComponent(id)}`).join('&');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3200);

  try {
    const res = await fetch(
      `https://hermes.pyth.network/v2/updates/price/latest?${query}`,
      { signal: controller.signal, cache: 'no-store' }
    );
    if (!res.ok) return {};
    const data = (await res.json()) as PythLatestResponse;
    const updates: MultiOracleUpdate['updates'] = {};

    for (const item of data.parsed ?? []) {
      const symbol = feedMap[item.id.toLowerCase().replace(/^0x/, '')];
      if (!symbol || !item.price) continue;
      const realPrice = Number(item.price.price) * Math.pow(10, item.price.expo);
      if (Number.isFinite(realPrice) && realPrice > 0) {
        updates[symbol] = { price: realPrice };
      }
    }
    return updates;
  } catch {
    return {};
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchDexScreenerSolana(
  markets: Record<string, MarketAsset>
): Promise<MultiOracleUpdate['updates']> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);

  const mintToSymbol: Record<string, string> = {};
  const tickerToSymbol: Record<string, string> = {};
  for (const asset of Object.values(markets)) {
    if (asset.mintAddress) mintToSymbol[asset.mintAddress] = asset.symbol;
    tickerToSymbol[asset.baseTicker.toUpperCase()] = asset.symbol;
  }

  try {
    const res = await fetch(
      'https://api.dexscreener.com/latest/dex/search?q=solana',
      { signal: controller.signal, cache: 'no-store' }
    );
    if (!res.ok) return {};
    const data = (await res.json()) as DexScreenerResponse;
    const updates: MultiOracleUpdate['updates'] = {};

    for (const pair of data.pairs ?? []) {
      if (pair.chainId !== 'solana' || !pair.baseToken) continue;
      const addr = pair.baseToken.address ?? '';
      const symKey =
        mintToSymbol[addr] ??
        tickerToSymbol[(pair.baseToken.symbol ?? '').toUpperCase()];
      if (!symKey) continue;

      const parsedPrice = pair.priceUsd ? Number(pair.priceUsd) : NaN;
      if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) continue;

      // Keep highest-volume pair data per symbol
      const existing = updates[symKey];
      const vol = pair.volume?.h24 ?? 0;
      if (!existing || vol > (existing.volume24hUsd ?? 0)) {
        updates[symKey] = {
          price: parsedPrice,
          change24h:
            typeof pair.priceChange?.h24 === 'number'
              ? pair.priceChange.h24
              : undefined,
          volume24hUsd: vol > 0 ? vol : undefined,
          iconUrl: pair.info?.imageUrl,
        };
      }
    }
    return updates;
  } catch {
    return {};
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchJupiterPricesV2(
  markets: Record<string, MarketAsset>
): Promise<MultiOracleUpdate['updates']> {
  const mintEntries: Array<{ mint: string; symbol: string }> = [];
  for (const asset of Object.values(markets)) {
    if (asset.mintAddress) {
      mintEntries.push({ mint: asset.mintAddress, symbol: asset.symbol });
    }
  }
  if (mintEntries.length === 0) return {};

  const idsParam = mintEntries
    .slice(0, 50)
    .map((e) => e.mint)
    .join(',');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3200);

  try {
    const res = await fetch(
      `https://api.jup.ag/price/v2?ids=${encodeURIComponent(idsParam)}`,
      { signal: controller.signal, cache: 'no-store' }
    );
    if (!res.ok) return {};
    const json = (await res.json()) as JupiterPriceV2Response;
    const updates: MultiOracleUpdate['updates'] = {};

    for (const entry of mintEntries) {
      const priceStr = json.data?.[entry.mint]?.price;
      const priceNum = priceStr ? Number(priceStr) : NaN;
      if (Number.isFinite(priceNum) && priceNum > 0) {
        updates[entry.symbol] = { price: priceNum };
      }
    }
    return updates;
  } catch {
    return {};
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchMultiSourceSolanaPrices(
  markets: Record<string, MarketAsset>
): Promise<MultiOracleUpdate> {
  const [dexUpdates, jupUpdates, pythUpdates] = await Promise.all([
    fetchDexScreenerSolana(markets),
    fetchJupiterPricesV2(markets),
    fetchPythFeeds(markets),
  ]);

  const merged: MultiOracleUpdate['updates'] = {};

  // Priority: Pyth Hermes -> Jupiter v2 -> DexScreener (while keeping DexScreener 24h change/volume/icons)
  const allKeys = new Set([
    ...Object.keys(dexUpdates),
    ...Object.keys(jupUpdates),
    ...Object.keys(pythUpdates),
  ]);

  for (const sym of allKeys) {
    const dex = dexUpdates[sym];
    const jup = jupUpdates[sym];
    const pyth = pythUpdates[sym];

    const finalPrice = pyth?.price ?? jup?.price ?? dex?.price;
    if (finalPrice && Number.isFinite(finalPrice) && finalPrice > 0) {
      merged[sym] = {
        price: Number(finalPrice.toFixed(inferDecimals(finalPrice))),
        change24h: dex?.change24h,
        volume24hUsd: dex?.volume24hUsd,
        iconUrl: dex?.iconUrl,
      };
    }
  }

  const hasPyth = Object.keys(pythUpdates).length > 0;
  const hasDexOrJup =
    Object.keys(dexUpdates).length > 0 || Object.keys(jupUpdates).length > 0;

  let source: OracleSource = 'PYTH_FALLBACK';
  if (hasPyth && hasDexOrJup) source = 'PYTH_DEX_LIVE';
  else if (hasDexOrJup) source = 'DEXSCREENER_JUP';
  else if (hasPyth) source = 'PYTH_FALLBACK';

  return {
    source,
    updates: merged,
    timestamp: Date.now(),
  };
}
