import { useMemo } from 'react';
import { formatCompactSize, formatPrice, generateOrderbook } from '../data/markets';
import type { MarketAsset } from '../types/trading';

interface PhoenixOrderbookProps {
  asset: MarketAsset;
}

export function PhoenixOrderbook({ asset }: PhoenixOrderbookProps) {
  const { asks, bids, spreadUsd, spreadPct } = useMemo(
    () => generateOrderbook(asset.price, asset.decimals),
    [asset.price, asset.decimals]
  );

  return (
    <div className="rounded-2xl border border-white/[0.07] bg-[#0D111A] p-4 h-full flex flex-col justify-between">
      <div className="flex items-center justify-between pb-3 border-b border-white/[0.07]">
        <div>
          <h3 className="text-sm font-semibold text-white">Phoenix CLOB</h3>
          <p className="text-[11px] text-slate-400">Live Pyth-anchored depth</p>
        </div>
        <span className="text-[11px] font-mono text-[#9945FF] tabular-nums">
          {asset.baseTicker}
        </span>
      </div>

      {/* Column Headers */}
      <div className="mt-2.5 grid grid-cols-3 text-[11px] font-medium text-slate-500 pb-1.5">
        <span>Price (USD)</span>
        <span className="text-right">Size</span>
        <span className="text-right">Total</span>
      </div>

      {/* Asks (Crimson #FF3B69) */}
      <div className="space-y-0.5">
        {asks.map((ask, idx) => (
          <div
            key={`ask-${idx}`}
            className="relative grid grid-cols-3 items-center px-1.5 py-1 rounded text-xs font-mono tabular-nums overflow-hidden"
          >
            <div
              className="absolute inset-y-0 right-0 bg-[#FF3B69]/14 pointer-events-none"
              style={{ width: `${ask.depthPct}%` }}
            />
            <span className="relative z-10 text-[#FF3B69]">
              {formatPrice(ask.price, asset.decimals)}
            </span>
            <span className="relative z-10 text-right text-slate-200">
              {formatCompactSize(ask.size)}
            </span>
            <span className="relative z-10 text-right text-slate-400">
              {formatCompactSize(ask.total)}
            </span>
          </div>
        ))}
      </div>

      {/* Spread Row */}
      <div className="my-2 flex items-center justify-between rounded-lg border border-white/[0.07] bg-[#06080D] px-2.5 py-1.5 text-[11px] font-mono tabular-nums">
        <span className="text-slate-400">Spread</span>
        <span className="text-slate-200">
          ${formatPrice(spreadUsd, asset.decimals)} ({spreadPct}%)
        </span>
      </div>

      {/* Bids (Solana Green #14F195) */}
      <div className="space-y-0.5">
        {bids.map((bid, idx) => (
          <div
            key={`bid-${idx}`}
            className="relative grid grid-cols-3 items-center px-1.5 py-1 rounded text-xs font-mono tabular-nums overflow-hidden"
          >
            <div
              className="absolute inset-y-0 right-0 bg-[#14F195]/14 pointer-events-none"
              style={{ width: `${bid.depthPct}%` }}
            />
            <span className="relative z-10 text-[#14F195]">
              {formatPrice(bid.price, asset.decimals)}
            </span>
            <span className="relative z-10 text-right text-slate-200">
              {formatCompactSize(bid.size)}
            </span>
            <span className="relative z-10 text-right text-slate-400">
              {formatCompactSize(bid.total)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
