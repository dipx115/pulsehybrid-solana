import { useState } from 'react';
import { Flame, Loader2, TrendingDown, TrendingUp } from 'lucide-react';
import { formatPrice, formatUsd } from '../data/markets';
import type {
  EventPrediction,
  MarketAsset,
  MarketSymbol,
  SocialTrader,
} from '../types/trading';

interface PredictionsTabProps {
  events: EventPrediction[];
  traders: SocialTrader[];
  markets: Record<MarketSymbol, MarketAsset>;
  availableUsdc: number;
  demoMode: boolean;
  walletConnected: boolean;
  submittingKey: string | null;
  onBuyEvent: (params: {
    event: EventPrediction;
    outcome: 'YES' | 'NO';
    stakeUsdc: number;
  }) => Promise<void>;
  onBuyTrader: (params: {
    trader: SocialTrader;
    outcome: 'BACK' | 'FADE';
    stakeUsdc: number;
  }) => Promise<void>;
}

type SubFilter = 'ALL' | 'MEMECOINS' | 'SOLANA_ECOSYSTEM' | 'TOP_TRADERS';

export function PredictionsTab({
  events,
  traders,
  markets,
  availableUsdc,
  demoMode,
  walletConnected,
  submittingKey,
  onBuyEvent,
  onBuyTrader,
}: PredictionsTabProps) {
  const [filter, setFilter] = useState<SubFilter>('ALL');
  const [eventStakes, setEventStakes] = useState<Record<string, string>>({
    'wif-flip-5': '100',
    'bonk-flip-shib': '100',
    'sol-break-300': '100',
    'phoenix-5b-monthly': '100',
  });
  const [traderStakes, setTraderStakes] = useState<Record<string, string>>({
    'trader-sol-degen': '100',
    'trader-wif-whale': '100',
    'trader-bonk-sniper': '100',
  });

  const filteredEvents = events.filter((ev) => {
    if (filter === 'ALL') return true;
    if (filter === 'MEMECOINS') return ev.category === 'MEMECOINS';
    if (filter === 'SOLANA_ECOSYSTEM') return ev.category === 'SOLANA_ECOSYSTEM';
    return false;
  });

  const showEvents = filter !== 'TOP_TRADERS';
  const showTraders = filter === 'ALL' || filter === 'TOP_TRADERS';

  return (
    <div className="space-y-6">
      {/* Sub-filter Segmented Pills */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {(
          [
            { id: 'ALL', label: 'All Markets' },
            { id: 'MEMECOINS', label: 'Memecoins' },
            { id: 'SOLANA_ECOSYSTEM', label: 'Solana Ecosystem' },
            { id: 'TOP_TRADERS', label: 'Top Traders (Back/Fade)' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            onClick={() => setFilter(tab.id)}
            className={`min-h-[38px] rounded-full border px-4 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
              filter === tab.id
                ? 'border-[#14F195]/50 bg-[#14F195]/15 text-[#14F195]'
                : 'border-white/[0.07] bg-[#0D111A] text-slate-400 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Event Prediction Cards */}
      {showEvents && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredEvents.map((ev) => {
            const stakeUsdc = Math.max(0, parseFloat(eventStakes[ev.id] ?? '100') || 0);
            const insufficient = stakeUsdc > availableUsdc;
            const yesMult = 100 / Math.max(1, ev.yesPercent);
            const noMult = 100 / Math.max(1, ev.noPercent);
            const linkedAsset = ev.linkedSymbol ? markets[ev.linkedSymbol] : null;
            const isYesBusy = submittingKey === `${ev.id}-YES`;
            const isNoBusy = submittingKey === `${ev.id}-NO`;
            const isBusy = submittingKey !== null;

            return (
              <div
                key={ev.id}
                className="flex flex-col justify-between rounded-2xl border border-white/[0.07] bg-[#0D111A] p-5 space-y-4"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                    <div className="flex items-center gap-2">
                      <span>{ev.categoryLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>Resolves {ev.resolutionDate}</span>
                    </div>
                    {linkedAsset && (
                      <span className="font-mono text-[11px] font-semibold text-[#14F195] tabular-nums">
                        Live Pyth {linkedAsset.baseTicker}: $
                        {formatPrice(linkedAsset.price, linkedAsset.decimals)}
                      </span>
                    )}
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-white leading-snug">
                    {ev.question}
                  </h3>
                </div>

                {/* Probability Bar */}
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between font-mono tabular-nums">
                    <span className="text-lg font-bold text-[#14F195]">
                      {ev.yesPercent}% YES
                    </span>
                    <span className="text-lg font-bold text-[#FF3B69]">
                      {ev.noPercent}% NO
                    </span>
                  </div>
                  <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                    <div
                      className="h-full bg-[#14F195] transition-all duration-300"
                      style={{ width: `${ev.yesPercent}%` }}
                    />
                    <div
                      className="h-full bg-[#FF3B69] transition-all duration-300"
                      style={{ width: `${ev.noPercent}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs font-mono text-slate-400 tabular-nums">
                    <span>24h Vol {formatUsd(ev.volume24hUsd)}</span>
                    <span>Pool {formatUsd(ev.poolUsd)}</span>
                  </div>
                </div>

                {/* Stake & 1-Tap Buy YES / NO */}
                <div className="space-y-2.5 pt-2 border-t border-white/[0.06]">
                  <div className="flex items-center gap-2">
                    <div className="flex flex-1 items-center rounded-xl border border-white/[0.08] bg-[#06080D] px-3 py-2 focus-within:border-[#14F195]/60">
                      <span className="text-xs font-mono text-slate-500 mr-1">$</span>
                      <input
                        type="number"
                        min="1"
                        step="25"
                        value={eventStakes[ev.id] ?? '100'}
                        onChange={(e) =>
                          setEventStakes((prev) => ({ ...prev, [ev.id]: e.target.value }))
                        }
                        className="w-full bg-transparent font-mono text-sm font-bold text-white outline-none tabular-nums"
                      />
                      <span className="text-[11px] font-mono text-slate-400">USDC</span>
                    </div>
                    {[50, 100, 250].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() =>
                          setEventStakes((prev) => ({
                            ...prev,
                            [ev.id]: String(preset),
                          }))
                        }
                        className="min-h-[38px] rounded-xl border border-white/[0.07] bg-white/[0.03] px-2.5 text-xs font-mono text-slate-300 hover:bg-white/[0.08]"
                      >
                        ${preset}
                      </button>
                    ))}
                  </div>

                  {insufficient && (
                    <p className="text-xs text-[#FF3B69]">
                      Insufficient USDC ({formatUsd(availableUsdc)} available).
                    </p>
                  )}

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={stakeUsdc <= 0 || insufficient || isBusy}
                      onClick={() => onBuyEvent({ event: ev, outcome: 'YES', stakeUsdc })}
                      className="min-h-[48px] flex flex-col items-center justify-center rounded-xl border border-[#14F195]/40 bg-[#14F195]/14 px-3 py-2 text-[#14F195] hover:bg-[#14F195]/24 active:scale-[0.99] transition-all disabled:opacity-45"
                    >
                      {isYesBusy ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <>
                          <span className="text-xs font-bold">
                            Buy YES {!demoMode && walletConnected ? '· Tx' : ''}
                          </span>
                          <span className="font-mono text-[10px] tabular-nums">
                            {yesMult.toFixed(2)}x · {formatUsd(stakeUsdc * yesMult)}
                          </span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={stakeUsdc <= 0 || insufficient || isBusy}
                      onClick={() => onBuyEvent({ event: ev, outcome: 'NO', stakeUsdc })}
                      className="min-h-[48px] flex flex-col items-center justify-center rounded-xl border border-[#FF3B69]/40 bg-[#FF3B69]/14 px-3 py-2 text-[#FF3B69] hover:bg-[#FF3B69]/24 active:scale-[0.99] transition-all disabled:opacity-45"
                    >
                      {isNoBusy ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <>
                          <span className="text-xs font-bold">
                            Buy NO {!demoMode && walletConnected ? '· Tx' : ''}
                          </span>
                          <span className="font-mono text-[10px] tabular-nums">
                            {noMult.toFixed(2)}x · {formatUsd(stakeUsdc * noMult)}
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Social Trader Back / Fade Cards */}
      {showTraders && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-[#9945FF]" />
              <h3 className="text-base font-bold text-white">
                Top Solana Traders · Back or Fade
              </h3>
            </div>
            <span className="text-xs text-slate-400">Live PnL pools</span>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {traders.map((trader) => {
              const stakeUsdc = Math.max(
                0,
                parseFloat(traderStakes[trader.id] ?? '100') || 0
              );
              const insufficient = stakeUsdc > availableUsdc;
              const backMult = 100 / Math.max(1, trader.backPercent);
              const fadeMult = 100 / Math.max(1, trader.fadePercent);
              const isBacking = submittingKey === `${trader.id}-BACK`;
              const isFading = submittingKey === `${trader.id}-FADE`;
              const isBusy = submittingKey !== null;
              const roiPositive = trader.roi7dPct >= 0;

              return (
                <div
                  key={trader.id}
                  className="flex flex-col justify-between rounded-2xl border border-white/[0.07] bg-[#0D111A] p-5 space-y-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-base font-bold text-white font-mono">
                        {trader.handle}
                      </h4>
                      <div className="mt-1 flex items-center gap-2">
                        <span
                          className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold ${
                            trader.openSide === 'LONG'
                              ? 'bg-[#14F195]/15 text-[#14F195]'
                              : 'bg-[#FF3B69]/15 text-[#FF3B69]'
                          }`}
                        >
                          {trader.openPositionTag}
                        </span>
                      </div>
                    </div>

                    <div className="text-right font-mono tabular-nums">
                      <div
                        className={`text-sm font-bold ${
                          roiPositive ? 'text-[#14F195]' : 'text-[#FF3B69]'
                        }`}
                      >
                        {roiPositive ? '+' : ''}
                        {trader.roi7dPct}% (7d)
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Win {trader.winRatePct}%
                      </div>
                    </div>
                  </div>

                  {/* Back / Fade Odds Bar */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                      <span className="text-[#14F195] font-semibold">
                        {trader.backPercent}% Back
                      </span>
                      <span className="text-slate-400">
                        Pool {formatUsd(trader.poolUsd)}
                      </span>
                      <span className="text-[#FF3B69] font-semibold">
                        {trader.fadePercent}% Fade
                      </span>
                    </div>
                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-white/[0.07]">
                      <div
                        className="h-full bg-[#14F195] transition-all duration-300"
                        style={{ width: `${trader.backPercent}%` }}
                      />
                      <div
                        className="h-full bg-[#FF3B69] transition-all duration-300"
                        style={{ width: `${trader.fadePercent}%` }}
                      />
                    </div>
                  </div>

                  {/* Stake Input + Back / Fade Buttons */}
                  <div className="space-y-2.5 pt-2 border-t border-white/[0.06]">
                    <div className="flex items-center gap-2">
                      <div className="flex flex-1 items-center rounded-xl border border-white/[0.08] bg-[#06080D] px-3 py-1.5">
                        <span className="text-xs font-mono text-slate-500 mr-1">$</span>
                        <input
                          type="number"
                          min="1"
                          step="25"
                          value={traderStakes[trader.id] ?? '100'}
                          onChange={(e) =>
                            setTraderStakes((prev) => ({
                              ...prev,
                              [trader.id]: e.target.value,
                            }))
                          }
                          className="w-full bg-transparent font-mono text-xs font-bold text-white outline-none tabular-nums"
                        />
                        <span className="text-[10px] font-mono text-slate-400">USDC</span>
                      </div>
                      {[50, 250].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() =>
                            setTraderStakes((prev) => ({
                              ...prev,
                              [trader.id]: String(preset),
                            }))
                          }
                          className="min-h-[34px] rounded-xl border border-white/[0.07] bg-white/[0.03] px-2.5 text-[11px] font-mono text-slate-300 hover:bg-white/[0.08]"
                        >
                          ${preset}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={stakeUsdc <= 0 || insufficient || isBusy}
                        onClick={() =>
                          onBuyTrader({ trader, outcome: 'BACK', stakeUsdc })
                        }
                        className="min-h-[46px] flex flex-col items-center justify-center rounded-xl border border-[#14F195]/40 bg-[#14F195]/14 px-2 py-1.5 text-[#14F195] hover:bg-[#14F195]/24 active:scale-[0.99] transition-all disabled:opacity-45"
                      >
                        {isBacking ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <>
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold">
                              <TrendingUp className="h-3 w-3" />
                              BACK (Profit)
                            </span>
                            <span className="font-mono text-[10px] tabular-nums">
                              {backMult.toFixed(2)}x · {formatUsd(stakeUsdc * backMult)}
                            </span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={stakeUsdc <= 0 || insufficient || isBusy}
                        onClick={() =>
                          onBuyTrader({ trader, outcome: 'FADE', stakeUsdc })
                        }
                        className="min-h-[46px] flex flex-col items-center justify-center rounded-xl border border-[#FF3B69]/40 bg-[#FF3B69]/14 px-2 py-1.5 text-[#FF3B69] hover:bg-[#FF3B69]/24 active:scale-[0.99] transition-all disabled:opacity-45"
                      >
                        {isFading ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <>
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold">
                              <TrendingDown className="h-3 w-3" />
                              FADE (Liquidated)
                            </span>
                            <span className="font-mono text-[10px] tabular-nums">
                              {fadeMult.toFixed(2)}x · {formatUsd(stakeUsdc * fadeMult)}
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
