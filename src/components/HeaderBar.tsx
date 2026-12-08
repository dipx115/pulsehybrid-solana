import { useWallet } from '@solana/wallet-adapter-react';
import { CheckCircle2, Fingerprint, Wallet } from 'lucide-react';
import { formatUsd } from '../data/markets';
import type { OracleSource } from '../types/trading';

interface HeaderBarProps {
  portfolioEquityUsdc: number;
  worldVerified: boolean;
  demoMode: boolean;
  oracleSource: OracleSource;
  onToggleDemoMode: () => void;
  onOpenWorldId: () => void;
  onOpenWalletModal: () => void;
}

export function HeaderBar({
  portfolioEquityUsdc,
  worldVerified,
  demoMode,
  oracleSource,
  onToggleDemoMode,
  onOpenWorldId,
  onOpenWalletModal,
}: HeaderBarProps) {
  const { connected, publicKey } = useWallet();

  const shortWallet = publicKey
    ? `${publicKey.toBase58().slice(0, 4)}...${publicKey.toBase58().slice(-4)}`
    : '';

  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#06080D]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 sm:gap-4 px-4 py-3 sm:px-6">
        {/* Left: Custom SVG Geometric PulseHybrid Logo + Live Equity + Pyth Status */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <svg
              width="30"
              height="30"
              viewBox="0 0 32 32"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="shrink-0"
            >
              <defs>
                <linearGradient id="phGrad" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#14F195" />
                  <stop offset="100%" stopColor="#9945FF" />
                </linearGradient>
              </defs>
              <rect
                x="1"
                y="1"
                width="30"
                height="30"
                rx="8"
                fill="#0D111A"
                stroke="url(#phGrad)"
                strokeWidth="1.5"
              />
              <path
                d="M7 18.5H11.5L14.5 10L18 22L21 15H25"
                stroke="url(#phGrad)"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="text-base sm:text-lg font-bold tracking-tight text-white whitespace-nowrap">
              PulseHybrid
            </span>
          </div>

          <div className="hidden md:flex items-center gap-2 pl-2 border-l border-white/[0.08]">
            <span className="text-[11px] text-slate-400">Equity</span>
            <span className="font-mono text-xs font-bold text-white tabular-nums">
              {formatUsd(portfolioEquityUsdc)}
            </span>
          </div>

          {/* Live Pyth Oracle Telemetry Badge */}
          <div
            className="hidden lg:flex items-center gap-1.5 rounded-full border border-[#14F195]/25 bg-[#14F195]/10 px-2.5 py-1 text-[11px] font-mono text-[#14F195] whitespace-nowrap"
            title="Real-time market data from Pyth Network Hermes"
          >
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#14F195] opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#14F195]" />
            </span>
            <span>
              {oracleSource === 'PYTH_DEX_LIVE' || oracleSource === 'PYTH_FALLBACK'
                ? 'Pyth Oracle Live'
                : oracleSource === 'DEXSCREENER_JUP'
                ? 'DexScreener Live'
                : 'Connecting Oracle'}
            </span>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Verify Human (World ID) Button */}
          <button
            onClick={onOpenWorldId}
            className={`min-h-[38px] flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
              worldVerified
                ? 'border-[#14F195]/45 bg-[#14F195]/12 text-[#14F195] hover:bg-[#14F195]/20'
                : 'border-white/12 bg-[#0D111A] text-slate-200 hover:border-[#9945FF]/55'
            }`}
          >
            {worldVerified ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">Verified Human · 0% Maker Fees</span>
                <span className="sm:hidden">0% Fees</span>
              </>
            ) : (
              <>
                <Fingerprint className="h-3.5 w-3.5 shrink-0 text-[#9945FF]" />
                <span className="hidden sm:inline">Verify Human (World ID)</span>
                <span className="sm:hidden">World ID</span>
              </>
            )}
          </button>

          {/* Demo Mode Pill Toggle (Desktop) */}
          <button
            onClick={onToggleDemoMode}
            role="switch"
            aria-checked={demoMode}
            className={`hidden md:flex min-h-[38px] items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              demoMode
                ? 'border-[#14F195]/30 bg-[#14F195]/10 text-slate-100'
                : 'border-white/12 bg-[#0D111A] text-slate-400 hover:text-slate-200'
            }`}
          >
            <span>Demo</span>
            <span
              className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                demoMode ? 'bg-[#14F195]' : 'bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-3 w-3 transform rounded-full bg-[#06080D] transition-transform ${
                  demoMode ? 'translate-x-3.5' : 'translate-x-0.5'
                }`}
              />
            </span>
          </button>

          {/* Connect Solflare Button */}
          <button
            onClick={onOpenWalletModal}
            className={`min-h-[38px] flex items-center gap-1.5 rounded-full px-3.5 sm:px-4 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
              connected && publicKey
                ? 'border border-[#9945FF]/50 bg-[#9945FF]/15 text-white hover:bg-[#9945FF]/25'
                : 'bg-gradient-to-r from-[#14F195] to-[#9945FF] text-[#06080D] hover:opacity-95'
            }`}
          >
            <Wallet className="h-3.5 w-3.5 shrink-0" />
            <span>{connected && publicKey ? shortWallet : 'Connect Solflare'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
