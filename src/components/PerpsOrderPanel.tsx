import { useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { formatPrice, formatUsd } from '../data/markets';
import type { MarketAsset } from '../types/trading';

interface PerpsOrderPanelProps {
  asset: MarketAsset;
  availableUsdc: number;
  worldVerified: boolean;
  demoMode: boolean;
  walletConnected: boolean;
  isSubmitting: boolean;
  onExecuteTrade: (params: {
    side: 'LONG' | 'SHORT';
    collateralUsdc: number;
    leverage: number;
    takeProfit: number | null;
    stopLoss: number | null;
  }) => Promise<void>;
}

const MIN_LEVERAGE = 2;
const MAX_LEVERAGE = 50;
const PRESET_LEVERAGES = [2, 5, 10, 25, 50] as const;

export function PerpsOrderPanel({
  asset,
  availableUsdc,
  worldVerified,
  demoMode,
  walletConnected,
  isSubmitting,
  onExecuteTrade,
}: PerpsOrderPanelProps) {
  const [side, setSide] = useState<'LONG' | 'SHORT'>('LONG');
  const [collateralInput, setCollateralInput] = useState<string>('500');
  const [leverage, setLeverage] = useState<number>(10);
  const [leverageInput, setLeverageInput] = useState<string>('10');
  const [showTpSl, setShowTpSl] = useState<boolean>(false);
  const [tpInput, setTpInput] = useState<string>('');
  const [slInput, setSlInput] = useState<string>('');

  const effectiveLeverage = Math.min(
    MAX_LEVERAGE,
    Math.max(MIN_LEVERAGE, Math.round(leverage))
  );
  const isHighRisk = effectiveLeverage > 25;

  const collateralUsdc = Math.max(0, parseFloat(collateralInput) || 0);
  const positionSizeUsd = collateralUsdc * effectiveLeverage;
  const maintenanceMarginUsd = positionSizeUsd * 0.005;
  const assetQty = asset.price > 0 ? positionSizeUsd / asset.price : 0;

  const liquidationPrice =
    side === 'LONG'
      ? asset.price * (1 - 0.9 / effectiveLeverage)
      : asset.price * (1 + 0.9 / effectiveLeverage);

  const feeUsd = worldVerified ? 0 : positionSizeUsd * 0.0005;

  const parsedTp = tpInput.trim() !== '' ? parseFloat(tpInput) : null;
  const parsedSl = slInput.trim() !== '' ? parseFloat(slInput) : null;
  const takeProfit =
    parsedTp !== null && Number.isFinite(parsedTp) && parsedTp > 0 ? parsedTp : null;
  const stopLoss =
    parsedSl !== null && Number.isFinite(parsedSl) && parsedSl > 0 ? parsedSl : null;

  const insufficientBalance = collateralUsdc > availableUsdc;
  const canSubmit = collateralUsdc > 0 && !insufficientBalance && !isSubmitting;

  const applyLeverageValue = (val: number) => {
    const clamped = Math.min(MAX_LEVERAGE, Math.max(MIN_LEVERAGE, Math.round(val)));
    setLeverage(clamped);
    setLeverageInput(String(clamped));
  };

  const handleLeverageTextChange = (raw: string) => {
    setLeverageInput(raw);
    const parsed = parseInt(raw, 10);
    if (Number.isFinite(parsed)) {
      const clamped = Math.min(MAX_LEVERAGE, Math.max(MIN_LEVERAGE, parsed));
      setLeverage(clamped);
    }
  };

  const handleLeverageTextBlur = () => {
    const parsed = parseInt(leverageInput, 10);
    if (!Number.isFinite(parsed)) {
      setLeverageInput(String(effectiveLeverage));
      return;
    }
    applyLeverageValue(parsed);
  };

  const applyPctChip = (pct: number) => {
    const val = Math.max(10, Math.floor(availableUsdc * pct));
    setCollateralInput(String(val));
  };

  const applyAutoTpSl = () => {
    const tp = side === 'LONG' ? asset.price * 1.06 : asset.price * 0.94;
    const sl = side === 'LONG' ? asset.price * 0.97 : asset.price * 1.03;
    setTpInput(tp.toFixed(asset.decimals));
    setSlInput(sl.toFixed(asset.decimals));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    await onExecuteTrade({
      side,
      collateralUsdc,
      leverage: effectiveLeverage,
      takeProfit,
      stopLoss,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-white/[0.07] bg-[#0D111A] p-4 sm:p-5 h-full flex flex-col justify-between space-y-4"
    >
      {/* Segmented Long / Short Toggle */}
      <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/[0.07] bg-[#06080D] p-1">
        <button
          type="button"
          onClick={() => setSide('LONG')}
          className={`min-h-[42px] flex items-center justify-center gap-1.5 rounded-lg text-sm font-bold transition-all ${
            side === 'LONG'
              ? 'bg-[#14F195] text-[#06080D] shadow-sm'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <ArrowUpRight className="h-4 w-4" />
          <span>Long</span>
        </button>
        <button
          type="button"
          onClick={() => setSide('SHORT')}
          className={`min-h-[42px] flex items-center justify-center gap-1.5 rounded-lg text-sm font-bold transition-all ${
            side === 'SHORT'
              ? 'bg-[#FF3B69] text-white shadow-sm'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <ArrowDownRight className="h-4 w-4" />
          <span>Short</span>
        </button>
      </div>

      {/* Collateral USDC Input + 25%/50%/75%/MAX Chips */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <label htmlFor="collateral-usdc" className="text-slate-400 font-medium">
            Collateral (USDC)
          </label>
          <span className="font-mono text-slate-400 tabular-nums">
            Avail {formatUsd(availableUsdc)}
          </span>
        </div>
        <div className="flex items-center rounded-xl border border-white/[0.08] bg-[#06080D] px-3 py-2.5 focus-within:border-[#14F195]/60">
          <span className="text-xs font-mono text-slate-500 mr-1.5">$</span>
          <input
            id="collateral-usdc"
            type="number"
            min="1"
            step="any"
            value={collateralInput}
            onChange={(e) => setCollateralInput(e.target.value)}
            className="w-full bg-transparent font-mono text-base font-bold text-white outline-none tabular-nums"
            placeholder="500"
          />
          <span className="ml-2 text-xs font-mono font-semibold text-slate-400">
            USDC
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {[
            { label: '25%', pct: 0.25 },
            { label: '50%', pct: 0.5 },
            { label: '75%', pct: 0.75 },
            { label: 'MAX', pct: 1 },
          ].map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={() => applyPctChip(chip.pct)}
              className="min-h-[32px] rounded-lg border border-white/[0.07] bg-white/[0.03] text-[11px] font-mono font-semibold text-slate-300 hover:bg-white/[0.08] active:scale-[0.98] transition-all"
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {/* Custom Leverage Controls (2x to 50x): Slider + Direct Input + 5 Presets */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <label htmlFor="perps-leverage" className="text-slate-400 font-medium">
            Custom Leverage (2x – 50x)
          </label>
          {isHighRisk && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300 whitespace-nowrap">
              <AlertTriangle className="h-3 w-3 text-[#FF3B69]" />
              High Liquidation Risk
            </span>
          )}
        </div>

        {/* Slider + Direct Numeric Input Box */}
        <div className="flex items-center gap-3">
          <input
            id="perps-leverage"
            type="range"
            min={MIN_LEVERAGE}
            max={MAX_LEVERAGE}
            step={1}
            value={effectiveLeverage}
            onChange={(e) => applyLeverageValue(Number(e.target.value))}
            className="pulse-slider flex-1"
          />

          <div
            className={`flex items-center rounded-xl border bg-[#06080D] px-2.5 py-1.5 w-20 shrink-0 transition-colors ${
              isHighRisk
                ? 'border-amber-500/50 focus-within:border-[#FF3B69]'
                : 'border-white/[0.1] focus-within:border-[#14F195]/60'
            }`}
          >
            <input
              type="number"
              min={MIN_LEVERAGE}
              max={MAX_LEVERAGE}
              step={1}
              aria-label="Exact leverage multiplier"
              value={leverageInput}
              onChange={(e) => handleLeverageTextChange(e.target.value)}
              onBlur={handleLeverageTextBlur}
              className={`w-full bg-transparent text-right font-mono text-sm font-bold outline-none tabular-nums ${
                isHighRisk ? 'text-amber-300' : 'text-[#14F195]'
              }`}
            />
            <span className="ml-0.5 font-mono text-xs font-bold text-slate-400">
              x
            </span>
          </div>
        </div>

        {/* Quick-Tap Preset Buttons: 2x, 5x, 10x, 25x, 50x */}
        <div className="grid grid-cols-5 gap-1.5">
          {PRESET_LEVERAGES.map((snap) => {
            const active = effectiveLeverage === snap;
            return (
              <button
                key={snap}
                type="button"
                onClick={() => applyLeverageValue(snap)}
                className={`min-h-[30px] rounded-lg border text-[11px] font-mono font-semibold transition-colors ${
                  active
                    ? snap > 25
                      ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                      : 'border-[#14F195]/50 bg-[#14F195]/15 text-[#14F195]'
                    : 'border-white/[0.07] bg-[#06080D] text-slate-400 hover:text-white'
                }`}
              >
                {snap}x
              </button>
            );
          })}
        </div>
      </div>

      {/* Collapsible Optional Take-Profit / Stop-Loss */}
      <div className="rounded-xl border border-white/[0.07] bg-[#06080D]/70 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowTpSl((prev) => !prev)}
          className="w-full flex items-center justify-between px-3 py-2.5 text-xs font-medium text-slate-300 hover:text-white transition-colors"
        >
          <span>Take-Profit / Stop-Loss (Optional)</span>
          {showTpSl ? (
            <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
          )}
        </button>

        {showTpSl && (
          <div className="px-3 pb-3 space-y-2 border-t border-white/[0.06] pt-2.5">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={applyAutoTpSl}
                className="font-mono text-[11px] text-[#9945FF] hover:underline"
              >
                Auto +6% TP / -3% SL
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-white/[0.08] bg-[#0D111A] px-2.5 py-1.5">
                <label htmlFor="tp-usdc" className="block text-[10px] text-[#14F195]">
                  Take-Profit ($)
                </label>
                <input
                  id="tp-usdc"
                  type="number"
                  step="any"
                  value={tpInput}
                  onChange={(e) => setTpInput(e.target.value)}
                  placeholder="Optional"
                  className="w-full bg-transparent font-mono text-xs text-white outline-none tabular-nums placeholder:text-slate-600"
                />
              </div>
              <div className="rounded-lg border border-white/[0.08] bg-[#0D111A] px-2.5 py-1.5">
                <label htmlFor="sl-usdc" className="block text-[10px] text-[#FF3B69]">
                  Stop-Loss ($)
                </label>
                <input
                  id="sl-usdc"
                  type="number"
                  step="any"
                  value={slInput}
                  onChange={(e) => setSlInput(e.target.value)}
                  placeholder="Optional"
                  className="w-full bg-transparent font-mono text-xs text-white outline-none tabular-nums placeholder:text-slate-600"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Live Risk & Execution Summary Row */}
      <div className="space-y-1.5 rounded-xl border border-white/[0.07] bg-[#06080D] p-3 text-xs">
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Position Size ({effectiveLeverage}x)</span>
          <span className="font-mono font-semibold text-white tabular-nums">
            {formatUsd(positionSizeUsd)} (
            {assetQty >= 1000
              ? Math.round(assetQty).toLocaleString()
              : assetQty.toFixed(2)}{' '}
            {asset.baseTicker})
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Entry Price</span>
          <span className="font-mono text-slate-200 tabular-nums">
            ${formatPrice(asset.price, asset.decimals)}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Maintenance Margin (0.5%)</span>
          <span className="font-mono text-slate-200 tabular-nums">
            {formatUsd(maintenanceMarginUsd)}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Est. Liquidation Price</span>
          <span
            className={`font-mono font-semibold tabular-nums ${
              isHighRisk ? 'text-[#FF3B69]' : 'text-amber-400'
            }`}
          >
            ${formatPrice(liquidationPrice, asset.decimals)}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-400 flex items-center gap-1">
            Maker Fee
            {worldVerified && <ShieldCheck className="h-3.5 w-3.5 text-[#14F195]" />}
          </span>
          <span
            className={`font-mono tabular-nums ${
              worldVerified ? 'text-[#14F195] font-semibold' : 'text-slate-200'
            }`}
          >
            {worldVerified ? '$0.00 (World ID)' : `$${feeUsd.toFixed(2)} (0.05%)`}
          </span>
        </div>
      </div>

      {insufficientBalance && (
        <p className="text-xs text-[#FF3B69]">
          Collateral exceeds available balance ({formatUsd(availableUsdc)}).
        </p>
      )}

      {/* Full-Width Glowing CTA */}
      <button
        type="submit"
        disabled={!canSubmit}
        className={`w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition-all active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed ${
          side === 'LONG'
            ? 'bg-[#14F195] text-[#06080D] shadow-[0_0_24px_-6px_rgba(20,241,149,0.65)] hover:brightness-105'
            : 'bg-[#FF3B69] text-white shadow-[0_0_24px_-6px_rgba(255,59,105,0.65)] hover:brightness-105'
        }`}
      >
        {isSubmitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Confirming Devnet Tx...</span>
          </>
        ) : (
          <span>
            {side === 'LONG' ? 'Long' : 'Short'} {asset.perpSymbol} · {effectiveLeverage}x
            {!demoMode && walletConnected ? ' (Devnet Tx)' : ''}
          </span>
        )}
      </button>
    </form>
  );
}
