import { formatPrice, formatUsd } from '../data/markets';
import type { MarketAsset, MarketSymbol, PerpPosition } from '../types/trading';

interface ActivePositionsCardProps {
  positions: PerpPosition[];
  markets: Record<MarketSymbol, MarketAsset>;
  onClosePosition: (position: PerpPosition, pnlUsdc: number) => void;
}

export function ActivePositionsCard({
  positions,
  markets,
  onClosePosition,
}: ActivePositionsCardProps) {
  return (
    <div className="rounded-2xl border border-white/[0.07] bg-[#0D111A] overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3.5 sm:px-5 border-b border-white/[0.07]">
        <h3 className="text-sm font-semibold text-white">Active Positions</h3>
        <span className="font-mono text-xs text-slate-400 tabular-nums">
          {positions.length} open
        </span>
      </div>

      {positions.length === 0 ? (
        <div className="px-5 py-8 text-center text-sm text-slate-400">
          No open positions. Place a Long or Short order above to track live Pyth mark P&L.
        </div>
      ) : (
        <div className="divide-y divide-white/[0.06]">
          {positions.map((pos) => {
            const asset = markets[pos.symbol];
            const markPrice = asset.price;
            const diffRatio =
              pos.side === 'LONG'
                ? (markPrice - pos.entryPrice) / pos.entryPrice
                : (pos.entryPrice - markPrice) / pos.entryPrice;
            const pnlUsdc = pos.sizeUsd * diffRatio;
            const roePct =
              pos.collateralUsdc > 0 ? (pnlUsdc / pos.collateralUsdc) * 100 : 0;
            const isProfit = pnlUsdc >= 0;

            return (
              <div
                key={pos.id}
                className="flex flex-col gap-3 p-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between hover:bg-white/[0.015] transition-colors"
              >
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-white">{pos.perpSymbol}</span>
                    <span
                      className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-bold ${
                        pos.side === 'LONG'
                          ? 'bg-[#14F195]/15 text-[#14F195]'
                          : 'bg-[#FF3B69]/15 text-[#FF3B69]'
                      }`}
                    >
                      {pos.side} {pos.leverage}x
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-slate-400 tabular-nums">
                    <span>
                      Size <span className="text-slate-200">{formatUsd(pos.sizeUsd)}</span>
                    </span>
                    <span>
                      Entry{' '}
                      <span className="text-slate-200">
                        ${formatPrice(pos.entryPrice, asset.decimals)}
                      </span>
                    </span>
                    <span>
                      Mark{' '}
                      <span className="text-white">
                        ${formatPrice(markPrice, asset.decimals)}
                      </span>
                    </span>
                    <span>
                      Liq{' '}
                      <span className="text-amber-400">
                        ${formatPrice(pos.liquidationPrice, asset.decimals)}
                      </span>
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 lg:justify-end">
                  <div className="text-left lg:text-right font-mono tabular-nums">
                    <div
                      className={`text-sm font-bold ${
                        isProfit ? 'text-[#14F195]' : 'text-[#FF3B69]'
                      }`}
                    >
                      {formatUsd(pnlUsdc, true)} ({roePct >= 0 ? '+' : ''}
                      {roePct.toFixed(2)}%)
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Collateral {formatUsd(pos.collateralUsdc)}
                    </div>
                  </div>

                  <button
                    onClick={() => onClosePosition(pos, pnlUsdc)}
                    className="min-h-[38px] rounded-xl border border-white/15 bg-white/[0.06] px-4 py-1.5 text-xs font-semibold text-white hover:bg-white/[0.14] active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
                  >
                    Close
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
