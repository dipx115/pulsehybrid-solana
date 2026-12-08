import { ExternalLink, Receipt } from 'lucide-react';
import { formatPrice, formatUsd } from '../data/markets';
import type {
  ClosedTrade,
  EventPrediction,
  MarketAsset,
  MarketSymbol,
  PerpPosition,
  PredictionShare,
  SocialTrader,
  TradeReceipt,
} from '../types/trading';

interface PortfolioTabProps {
  totalEquityUsdc: number;
  unrealizedPnlUsdc: number;
  closedTrades: ClosedTrade[];
  positions: PerpPosition[];
  shares: PredictionShare[];
  receipts: TradeReceipt[];
  markets: Record<MarketSymbol, MarketAsset>;
  events: EventPrediction[];
  traders: SocialTrader[];
  onClosePosition: (position: PerpPosition, pnlUsdc: number) => void;
  onCashOutShare: (share: PredictionShare, payoutUsdc: number) => void;
}

export function PortfolioTab({
  totalEquityUsdc,
  unrealizedPnlUsdc,
  closedTrades,
  positions,
  shares,
  receipts,
  markets,
  events,
  traders,
  onClosePosition,
  onCashOutShare,
}: PortfolioTabProps) {
  const wins = closedTrades.filter((t) => t.pnlUsdc > 0).length;
  const winRatePct =
    closedTrades.length > 0 ? (wins / closedTrades.length) * 100 : 0;

  return (
    <div className="space-y-6">
      {/* Portfolio KPI Header */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-white/[0.07] bg-[#0D111A] p-4 sm:p-5 space-y-1">
          <span className="text-xs text-slate-400">Total Equity</span>
          <div className="font-mono text-2xl font-bold text-white tabular-nums">
            {formatUsd(totalEquityUsdc)}
          </div>
          <p className="text-xs text-slate-400">USDC margin + live unrealized P&L</p>
        </div>

        <div className="rounded-2xl border border-white/[0.07] bg-[#0D111A] p-4 sm:p-5 space-y-1">
          <span className="text-xs text-slate-400">Unrealized P&L</span>
          <div
            className={`font-mono text-2xl font-bold tabular-nums ${
              unrealizedPnlUsdc >= 0 ? 'text-[#14F195]' : 'text-[#FF3B69]'
            }`}
          >
            {formatUsd(unrealizedPnlUsdc, true)}
          </div>
          <p className="font-mono text-xs text-slate-400 tabular-nums">
            {positions.length} active perp{positions.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="rounded-2xl border border-white/[0.07] bg-[#0D111A] p-4 sm:p-5 space-y-1">
          <span className="text-xs text-slate-400">Win Rate</span>
          <div className="font-mono text-2xl font-bold text-[#9945FF] tabular-nums">
            {winRatePct.toFixed(1)}%
          </div>
          <p className="font-mono text-xs text-slate-400 tabular-nums">
            {wins} / {closedTrades.length} closed trades
          </p>
        </div>
      </div>

      {/* Active Perp Positions */}
      <div className="rounded-2xl border border-white/[0.07] bg-[#0D111A] overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3.5 sm:px-5 border-b border-white/[0.07]">
          <h3 className="text-sm font-semibold text-white">Active Perp Positions</h3>
          <span className="font-mono text-xs text-slate-400 tabular-nums">
            {positions.length} open
          </span>
        </div>

        {positions.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-slate-400">
            No open perpetual positions.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {positions.map((pos) => {
              const asset = markets[pos.symbol];
              const diffRatio =
                pos.side === 'LONG'
                  ? (asset.price - pos.entryPrice) / pos.entryPrice
                  : (pos.entryPrice - asset.price) / pos.entryPrice;
              const pnlUsdc = pos.sizeUsd * diffRatio;
              const roePct =
                pos.collateralUsdc > 0 ? (pnlUsdc / pos.collateralUsdc) * 100 : 0;

              return (
                <div
                  key={pos.id}
                  className="flex flex-col gap-3 p-4 sm:px-5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-white">{pos.perpSymbol}</span>
                      <span
                        className={`rounded px-2 py-0.5 font-mono text-[11px] font-bold ${
                          pos.side === 'LONG'
                            ? 'bg-[#14F195]/15 text-[#14F195]'
                            : 'bg-[#FF3B69]/15 text-[#FF3B69]'
                        }`}
                      >
                        {pos.side} {pos.leverage}x
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-slate-400 tabular-nums">
                      <span>Entry ${formatPrice(pos.entryPrice, asset.decimals)}</span>
                      <span>Mark ${formatPrice(asset.price, asset.decimals)}</span>
                      <span>Size {formatUsd(pos.sizeUsd)}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 sm:justify-end">
                    <span
                      className={`font-mono text-sm font-bold tabular-nums ${
                        pnlUsdc >= 0 ? 'text-[#14F195]' : 'text-[#FF3B69]'
                      }`}
                    >
                      {formatUsd(pnlUsdc, true)} ({roePct >= 0 ? '+' : ''}
                      {roePct.toFixed(1)}%)
                    </span>
                    <button
                      onClick={() => onClosePosition(pos, pnlUsdc)}
                      className="min-h-[38px] rounded-xl border border-white/15 bg-white/[0.06] px-4 py-1.5 text-xs font-semibold text-white hover:bg-white/[0.14] transition-colors"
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

      {/* Active Prediction Shares */}
      <div className="rounded-2xl border border-white/[0.07] bg-[#0D111A] overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3.5 sm:px-5 border-b border-white/[0.07]">
          <h3 className="text-sm font-semibold text-white">Active Prediction Shares</h3>
          <span className="font-mono text-xs text-slate-400 tabular-nums">
            {shares.length} active
          </span>
        </div>

        {shares.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-slate-400">
            No active prediction shares. Place a YES/NO or Back/Fade position in Predictions.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {shares.map((share) => {
              let livePercent = share.entryPercent;
              if (share.kind === 'EVENT') {
                const ev = events.find((e) => e.id === share.targetId);
                if (ev) {
                  livePercent = share.outcome === 'YES' ? ev.yesPercent : ev.noPercent;
                }
              } else {
                const tr = traders.find((t) => t.id === share.targetId);
                if (tr) {
                  livePercent = share.outcome === 'BACK' ? tr.backPercent : tr.fadePercent;
                }
              }

              const currentValueUsdc =
                share.stakeUsdc * (livePercent / Math.max(1, share.entryPercent));
              const diffUsdc = currentValueUsdc - share.stakeUsdc;

              return (
                <div
                  key={share.id}
                  className="flex flex-col gap-3 p-4 sm:px-5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded px-2 py-0.5 font-mono text-[11px] font-bold ${
                          share.outcome === 'YES' || share.outcome === 'BACK'
                            ? 'bg-[#14F195]/15 text-[#14F195]'
                            : 'bg-[#FF3B69]/15 text-[#FF3B69]'
                        }`}
                      >
                        {share.outcome}
                      </span>
                      <span className="text-sm font-medium text-white">
                        {share.title}
                      </span>
                    </div>
                    <div className="font-mono text-xs text-slate-400 tabular-nums">
                      Shares {share.shares.toFixed(2)} · Entry {share.entryPercent}% · Now{' '}
                      {livePercent}%
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 sm:justify-end">
                    <div className="text-left sm:text-right font-mono tabular-nums">
                      <div className="text-sm font-bold text-white">
                        {formatUsd(currentValueUsdc)}
                      </div>
                      <div
                        className={`text-[11px] ${
                          diffUsdc >= 0 ? 'text-[#14F195]' : 'text-[#FF3B69]'
                        }`}
                      >
                        {formatUsd(diffUsdc, true)}
                      </div>
                    </div>
                    <button
                      onClick={() => onCashOutShare(share, currentValueUsdc)}
                      className="min-h-[38px] rounded-xl border border-[#14F195]/35 bg-[#14F195]/12 px-4 py-1.5 text-xs font-semibold text-[#14F195] hover:bg-[#14F195]/22 transition-colors"
                    >
                      Cash Out
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Verifiable On-Chain History Feed */}
      <div className="rounded-2xl border border-white/[0.07] bg-[#0D111A] overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3.5 sm:px-5 border-b border-white/[0.07]">
          <div className="flex items-center gap-2">
            <Receipt className="h-4 w-4 text-[#9945FF]" />
            <h3 className="text-sm font-semibold text-white">
              Verifiable On-Chain History
            </h3>
          </div>
          <span className="font-mono text-xs text-slate-400 tabular-nums">
            {receipts.length} logged
          </span>
        </div>

        {receipts.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-slate-400">
            No executed trades yet. Every trade logs a Memo receipt with clickable Devnet Solscan verification.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {receipts.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-2.5 p-4 sm:px-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-white">{item.summary}</span>
                    <span aria-hidden="true" className="text-slate-600">
                      ·
                    </span>
                    <span className="font-mono text-slate-400 tabular-nums">
                      {new Date(item.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="truncate font-mono text-[11px] text-slate-400">
                    MEMO: {item.memoPayload}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3 sm:justify-end shrink-0">
                  <span className="font-mono text-xs font-semibold text-slate-200 tabular-nums">
                    {item.amountDisplay}
                  </span>

                  {item.explorerUrl ? (
                    <a
                      href={item.explorerUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#14F195]/35 bg-[#14F195]/10 px-3 py-1.5 text-xs font-semibold text-[#14F195] hover:bg-[#14F195]/20 transition-colors whitespace-nowrap"
                    >
                      <span>View on Solscan (Devnet)</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : (
                    <span className="rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                      Demo Receipt
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
