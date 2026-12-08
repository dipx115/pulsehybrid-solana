import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { LAMPORTS_PER_SOL } from '@solana/web3.js';
import { BarChart3, Briefcase, Compass } from 'lucide-react';
import { ActivePositionsCard } from './components/ActivePositionsCard';
import { HeaderBar } from './components/HeaderBar';
import { MarketSelectorDropdown } from './components/MarketSelectorDropdown';
import { PerpsChart } from './components/PerpsChart';
import { PerpsOrderPanel } from './components/PerpsOrderPanel';
import { PhoenixOrderbook } from './components/PhoenixOrderbook';
import { PortfolioTab } from './components/PortfolioTab';
import { PredictionsTab } from './components/PredictionsTab';
import { ToastContainer } from './components/ToastContainer';
import { WalletModal } from './components/WalletModal';
import { WorldIdModal } from './components/WorldIdModal';
import {
  formatPrice,
  formatUsd,
  INITIAL_CLOSED_TRADES,
  INITIAL_EVENT_PREDICTIONS,
  INITIAL_MARKETS,
  INITIAL_SOCIAL_TRADERS,
} from './data/markets';
import { ALL_MARKET_SYMBOLS, buildHistory, inferDecimals } from './data/solanaTokens';
import { SolanaProvider } from './solana/SolanaProvider';
import { sendSolanaTradeReceipt } from './solana/executeTradeTx';
import { fetchMultiSourceSolanaPrices } from './solana/pythOracle';
import type {
  ClosedTrade,
  EventPrediction,
  MarketAsset,
  MarketSymbol,
  OracleSource,
  PerpPosition,
  PredictionShare,
  SocialTrader,
  ToastItem,
  TradeReceipt,
} from './types/trading';

type MainTab = 'PERPS' | 'PREDICTIONS' | 'PORTFOLIO';

const INITIAL_DEMO_USDC = 10000;

function PulseHybridWorkspace() {
  const { connection } = useConnection();
  const { connected, publicKey, sendTransaction } = useWallet();

  // Mode, Balance & Identity
  const [demoMode, setDemoMode] = useState<boolean>(true);
  const [availableUsdc, setAvailableUsdc] = useState<number>(INITIAL_DEMO_USDC);
  const [devnetBalanceSol, setDevnetBalanceSol] = useState<number | null>(null);
  const [worldVerified, setWorldVerified] = useState<boolean>(false);
  const [nullifierHash, setNullifierHash] = useState<string | null>(null);

  // Modals
  const [worldModalOpen, setWorldModalOpen] = useState<boolean>(false);
  const [walletModalOpen, setWalletModalOpen] = useState<boolean>(false);

  // Navigation & 100+ Live Oracle Markets
  const [activeTab, setActiveTab] = useState<MainTab>('PERPS');
  const [selectedSymbol, setSelectedSymbol] = useState<MarketSymbol>('WIF/USD');
  const [markets, setMarkets] = useState<Record<MarketSymbol, MarketAsset>>(
    INITIAL_MARKETS
  );
  const [oracleSource, setOracleSource] = useState<OracleSource>('CONNECTING');

  // Trading & Prediction State
  const [positions, setPositions] = useState<PerpPosition[]>([]);
  const [closedTrades, setClosedTrades] = useState<ClosedTrade[]>(
    INITIAL_CLOSED_TRADES
  );
  const [events, setEvents] = useState<EventPrediction[]>(
    INITIAL_EVENT_PREDICTIONS
  );
  const [traders, setTraders] = useState<SocialTrader[]>(INITIAL_SOCIAL_TRADERS);
  const [shares, setShares] = useState<PredictionShare[]>([]);
  const [receipts, setReceipts] = useState<TradeReceipt[]>([]);

  // Transaction & Toast State
  const [isSubmittingPerp, setIsSubmittingPerp] = useState<boolean>(false);
  const [submittingPredKey, setSubmittingPredKey] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const prevConnectedRef = useRef<boolean>(false);
  const seededStarterRef = useRef<boolean>(false);
  const marketsRef = useRef<Record<MarketSymbol, MarketAsset>>(markets);
  marketsRef.current = markets;

  const pushToast = useCallback((toast: Omit<ToastItem, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [{ ...toast, id }, ...prev].slice(0, 4));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 8000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshDevnetBalance = useCallback(async () => {
    if (!publicKey) {
      setDevnetBalanceSol(null);
      return null;
    }
    try {
      const lamports = await connection.getBalance(publicKey, 'confirmed');
      const sol = Number(lamports) / LAMPORTS_PER_SOL;
      setDevnetBalanceSol(sol);
      return sol;
    } catch {
      return null;
    }
  }, [connection, publicKey]);

  // Handle Solana wallet connection transitions
  useEffect(() => {
    if (connected && publicKey && !prevConnectedRef.current) {
      refreshDevnetBalance().then((bal) => {
        if (bal !== null && bal >= 0.001) {
          setDemoMode(false);
          pushToast({
            variant: 'info',
            title: 'Solana Devnet Wallet Connected',
            description: `Balance: ${bal.toFixed(4)} SOL. Real Devnet Memo receipts enabled.`,
          });
        } else {
          pushToast({
            variant: 'info',
            title: 'Wallet Connected (0 Devnet SOL)',
            description:
              'Demo Mode ($10,000 USDC) remains active, or airdrop 1 Devnet SOL in the Wallet menu.',
          });
        }
      });
    } else if (!connected && prevConnectedRef.current) {
      setDevnetBalanceSol(null);
      setDemoMode(true);
    }
    prevConnectedRef.current = connected;
  }, [connected, publicKey, refreshDevnetBalance, pushToast]);

  // Poll DexScreener + Jupiter v2 + Pyth Hermes every 3 seconds across all 100+ tokens
  useEffect(() => {
    let active = true;

    const syncMarkets = async () => {
      try {
        const result = await fetchMultiSourceSolanaPrices(marketsRef.current);
        if (!active) return;

        setOracleSource(result.source);
        const now = result.timestamp;

        setMarkets((prev) => {
          const next = { ...prev };
          for (const sym of ALL_MARKET_SYMBOLS) {
            const prevAsset = prev[sym];
            const update = result.updates[sym];

            if (update?.price && update.price > 0) {
              const decimals = inferDecimals(update.price);
              const rounded = Number(update.price.toFixed(decimals));
              const isFirstSync =
                Math.abs(prevAsset.price - INITIAL_MARKETS[sym].price) < 1e-12 &&
                Math.abs(rounded - prevAsset.price) / prevAsset.price > 0.01;

              const nextHistory = isFirstSync
                ? buildHistory(rounded)
                : [...prevAsset.history.slice(-47), { time: now, price: rounded }];

              next[sym] = {
                ...prevAsset,
                price: rounded,
                decimals,
                high24h: isFirstSync
                  ? Number((rounded * 1.03).toFixed(decimals))
                  : Math.max(prevAsset.high24h, rounded),
                low24h: isFirstSync
                  ? Number((rounded * 0.97).toFixed(decimals))
                  : Math.min(prevAsset.low24h, rounded),
                change24h:
                  typeof update.change24h === 'number'
                    ? Number(update.change24h.toFixed(2))
                    : prevAsset.change24h,
                volume24hUsd: update.volume24hUsd ?? prevAsset.volume24hUsd,
                iconUrl: update.iconUrl ?? prevAsset.iconUrl,
                lastUpdated: now,
                history: nextHistory,
              };
            } else {
              // Smooth micro-tick for long-tail SPL tokens between external API updates
              const vol = prevAsset.category === 'SOLANA_MAJORS' ? 0.0008 : 0.0018;
              const delta = (Math.random() - 0.495) * prevAsset.price * vol;
              const nextPrice = Number(
                Math.max(prevAsset.price * 0.5, prevAsset.price + delta).toFixed(
                  prevAsset.decimals
                )
              );
              const pctDelta = ((nextPrice - prevAsset.price) / prevAsset.price) * 100;
              next[sym] = {
                ...prevAsset,
                price: nextPrice,
                change24h: Number((prevAsset.change24h + pctDelta).toFixed(2)),
                lastUpdated: now,
                history: [
                  ...prevAsset.history.slice(-47),
                  { time: now, price: nextPrice },
                ],
              };
            }
          }
          return next;
        });

        // Seed 1 starter WIF-PERP 5x position anchored to live oracle price
        if (!seededStarterRef.current) {
          seededStarterRef.current = true;
          const liveWif = result.updates['WIF/USD']?.price ?? prevWifFallback(marketsRef.current);
          const decimals = inferDecimals(liveWif);
          const entry = Number((liveWif * 0.994).toFixed(decimals));
          setPositions((prev) => {
            if (prev.length > 0) return prev;
            return [
              {
                id: 'starter-wif-long',
                symbol: 'WIF/USD',
                perpSymbol: 'WIF-PERP',
                side: 'LONG',
                entryPrice: entry,
                collateralUsdc: 400,
                leverage: 10,
                sizeUsd: 4000,
                takeProfit: Number((entry * 1.06).toFixed(decimals)),
                stopLoss: null,
                liquidationPrice: Number((entry * (1 - 0.9 / 10)).toFixed(decimals)),
                openedAt: Date.now() - 45000,
                txSignature: null,
                explorerUrl: null,
                isDemo: true,
              },
            ];
          });
        }
      } catch {
        // Keep current prices cleanly
      }
    };

    syncMarkets();
    const timer = setInterval(syncMarkets, 3000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  // Live Unrealized P&L & Total Equity
  const unrealizedPnlUsdc = useMemo(() => {
    return positions.reduce((sum, pos) => {
      const mark = markets[pos.symbol]?.price ?? pos.entryPrice;
      const diffRatio =
        pos.side === 'LONG'
          ? (mark - pos.entryPrice) / pos.entryPrice
          : (pos.entryPrice - mark) / pos.entryPrice;
      return sum + pos.sizeUsd * diffRatio;
    }, 0);
  }, [positions, markets]);

  const lockedCollateralUsdc = useMemo(
    () => positions.reduce((sum, p) => sum + p.collateralUsdc, 0),
    [positions]
  );

  const totalEquityUsdc = availableUsdc + lockedCollateralUsdc + unrealizedPnlUsdc;

  // Settle / Close Perpetual Position
  const settlePosition = useCallback(
    (
      pos: PerpPosition,
      exitPrice: number,
      pnlUsdc: number,
      reason: ClosedTrade['reason']
    ) => {
      const returnedUsdc = Math.max(0, pos.collateralUsdc + pnlUsdc);
      setPositions((prev) => prev.filter((p) => p.id !== pos.id));
      setAvailableUsdc((prev) => Number((prev + returnedUsdc).toFixed(2)));

      setClosedTrades((prev) => [
        {
          id: `cl-${Date.now()}`,
          symbol: pos.symbol,
          side: pos.side,
          entryPrice: pos.entryPrice,
          exitPrice,
          sizeUsd: pos.sizeUsd,
          leverage: pos.leverage,
          pnlUsdc,
          closedAt: Date.now(),
          reason,
        },
        ...prev,
      ]);

      const decimals = markets[pos.symbol]?.decimals ?? 4;
      setReceipts((prev) => [
        {
          id: `rcpt-close-${Date.now()}`,
          category: 'SETTLEMENT',
          summary: `Closed ${pos.perpSymbol} ${pos.side} ${pos.leverage}x (${reason})`,
          memoPayload: `PULSE_HYBRID|CLOSE|${pos.perpSymbol}|${pos.side}|EXIT:${formatPrice(exitPrice, decimals)}|PNL:${pnlUsdc.toFixed(2)}`,
          amountDisplay: formatUsd(pnlUsdc, true),
          timestamp: Date.now(),
          txSignature: null,
          explorerUrl: null,
          isDemo: true,
        },
        ...prev,
      ]);

      pushToast({
        variant: pnlUsdc >= 0 ? 'success' : 'info',
        title: `Closed ${pos.perpSymbol} ${pos.side} (${reason})`,
        description: `Settled ${formatUsd(returnedUsdc)} (${formatUsd(pnlUsdc, true)} P&L) to USDC balance.`,
      });
    },
    [markets, pushToast]
  );

  // Auto-check TP / SL / Liquidation on live oracle ticks
  useEffect(() => {
    if (positions.length === 0) return;

    for (const pos of positions) {
      const mark = markets[pos.symbol]?.price;
      if (!mark) continue;
      const diffRatio =
        pos.side === 'LONG'
          ? (mark - pos.entryPrice) / pos.entryPrice
          : (pos.entryPrice - mark) / pos.entryPrice;
      const pnlUsdc = pos.sizeUsd * diffRatio;

      const hitLiq =
        pos.side === 'LONG'
          ? mark <= pos.liquidationPrice
          : mark >= pos.liquidationPrice;
      const hitTp =
        pos.takeProfit !== null &&
        (pos.side === 'LONG' ? mark >= pos.takeProfit : mark <= pos.takeProfit);
      const hitSl =
        pos.stopLoss !== null &&
        (pos.side === 'LONG' ? mark <= pos.stopLoss : mark >= pos.stopLoss);

      if (hitLiq) {
        settlePosition(pos, mark, -pos.collateralUsdc, 'LIQ');
        break;
      } else if (hitTp) {
        settlePosition(pos, mark, pnlUsdc, 'TP');
        break;
      } else if (hitSl) {
        settlePosition(pos, mark, pnlUsdc, 'SL');
        break;
      }
    }
  }, [markets, positions, settlePosition]);

  // Execute Perp Order (custom leverage 2x-50x)
  const handleExecutePerp = async ({
    side,
    collateralUsdc,
    leverage,
    takeProfit,
    stopLoss,
  }: {
    side: 'LONG' | 'SHORT';
    collateralUsdc: number;
    leverage: number;
    takeProfit: number | null;
    stopLoss: number | null;
  }) => {
    if (!demoMode && (!connected || !publicKey)) {
      setWalletModalOpen(true);
      pushToast({
        variant: 'info',
        title: 'Connect Solflare or Enable Demo Mode',
        description: 'Connect a Devnet wallet for real Memo receipts or toggle Demo Mode.',
      });
      return;
    }

    const safeLeverage = Math.min(50, Math.max(2, Math.round(leverage)));
    const asset = markets[selectedSymbol];
    const entryStr = formatPrice(asset.price, asset.decimals).replace(/,/g, '');
    const worldTag = worldVerified ? '|WORLD_VERIFIED' : '';
    const memoPayload = `PULSE_HYBRID|PERP|${asset.perpSymbol}|${side}|${safeLeverage}x|ENTRY:${entryStr}${worldTag}`;

    setIsSubmittingPerp(true);
    try {
      let txSignature: string | null = null;
      let explorerUrl: string | null = null;

      if (!demoMode && connected && publicKey) {
        const res = await sendSolanaTradeReceipt({
          connection,
          publicKey,
          sendTransaction,
          memoPayload,
        });
        txSignature = res.signature;
        explorerUrl = res.explorerUrl;
        await refreshDevnetBalance();
      }

      setAvailableUsdc((b) => Math.max(0, Number((b - collateralUsdc).toFixed(2))));

      const sizeUsd = collateralUsdc * safeLeverage;
      const liquidationPrice =
        side === 'LONG'
          ? asset.price * (1 - 0.9 / safeLeverage)
          : asset.price * (1 + 0.9 / safeLeverage);

      setPositions((prev) => [
        {
          id: `pos-${Date.now()}`,
          symbol: asset.symbol,
          perpSymbol: asset.perpSymbol,
          side,
          entryPrice: asset.price,
          collateralUsdc,
          leverage: safeLeverage,
          sizeUsd,
          takeProfit,
          stopLoss,
          liquidationPrice,
          openedAt: Date.now(),
          txSignature,
          explorerUrl,
          isDemo: demoMode,
        },
        ...prev,
      ]);

      setReceipts((prev) => [
        {
          id: `rcpt-perp-${Date.now()}`,
          category: 'PERP',
          summary: `Opened ${asset.perpSymbol} ${side} ${safeLeverage}x`,
          memoPayload,
          amountDisplay: formatUsd(sizeUsd),
          timestamp: Date.now(),
          txSignature,
          explorerUrl,
          isDemo: demoMode,
        },
        ...prev,
      ]);

      pushToast({
        variant: 'success',
        title: txSignature
          ? `On-Chain ${side} ${asset.perpSymbol} Confirmed`
          : `${side} ${asset.perpSymbol} (${safeLeverage}x) Opened`,
        description: txSignature
          ? '1,000 lamports self-transfer + Memo logged on Solana Devnet.'
          : `Entry $${formatPrice(asset.price, asset.decimals)} · ${formatUsd(sizeUsd)} size.`,
        explorerUrl,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Transaction failed';
      pushToast({
        variant: 'error',
        title: 'Devnet Transaction Failed',
        description: `${msg}. Airdrop Devnet SOL or switch to Demo Mode.`,
      });
    } finally {
      setIsSubmittingPerp(false);
    }
  };

  // Buy Event Prediction (Tab 2)
  const handleBuyEvent = async ({
    event,
    outcome,
    stakeUsdc,
  }: {
    event: EventPrediction;
    outcome: 'YES' | 'NO';
    stakeUsdc: number;
  }) => {
    if (!demoMode && (!connected || !publicKey)) {
      setWalletModalOpen(true);
      return;
    }

    const memoPayload = `PULSE_HYBRID|PREDICT|${event.id.toUpperCase()}|${outcome}|$${Math.round(stakeUsdc)}${worldVerified ? '|WORLD_VERIFIED' : ''}`;
    setSubmittingPredKey(`${event.id}-${outcome}`);

    try {
      let txSignature: string | null = null;
      let explorerUrl: string | null = null;

      if (!demoMode && connected && publicKey) {
        const res = await sendSolanaTradeReceipt({
          connection,
          publicKey,
          sendTransaction,
          memoPayload,
        });
        txSignature = res.signature;
        explorerUrl = res.explorerUrl;
        await refreshDevnetBalance();
      }

      setAvailableUsdc((b) => Math.max(0, Number((b - stakeUsdc).toFixed(2))));

      const entryPercent = outcome === 'YES' ? event.yesPercent : event.noPercent;
      const issuedShares = stakeUsdc * (100 / Math.max(1, entryPercent));
      const shift = Math.max(1, Math.min(4, Math.round(stakeUsdc / 150)));

      setEvents((prev) =>
        prev.map((e) => {
          if (e.id !== event.id) return e;
          const nextYes =
            outcome === 'YES'
              ? Math.min(96, e.yesPercent + shift)
              : Math.max(4, e.yesPercent - shift);
          return {
            ...e,
            yesPercent: nextYes,
            noPercent: 100 - nextYes,
            poolUsd: e.poolUsd + stakeUsdc,
            volume24hUsd: e.volume24hUsd + stakeUsdc,
            tradesCount: e.tradesCount + 1,
          };
        })
      );

      setShares((prev) => [
        {
          id: `share-${Date.now()}`,
          kind: 'EVENT',
          targetId: event.id,
          title: event.question,
          outcome,
          stakeUsdc,
          entryPercent,
          shares: issuedShares,
          openedAt: Date.now(),
          txSignature,
          explorerUrl,
          isDemo: demoMode,
        },
        ...prev,
      ]);

      setReceipts((prev) => [
        {
          id: `rcpt-ev-${Date.now()}`,
          category: 'PREDICT',
          summary: `Bought ${outcome} · ${event.question.slice(0, 32)}...`,
          memoPayload,
          amountDisplay: formatUsd(stakeUsdc),
          timestamp: Date.now(),
          txSignature,
          explorerUrl,
          isDemo: demoMode,
        },
        ...prev,
      ]);

      pushToast({
        variant: 'success',
        title: txSignature ? `Prediction ${outcome} Confirmed` : `Bought ${outcome} Shares`,
        description: `Staked ${formatUsd(stakeUsdc)} at ${entryPercent}% odds.`,
        explorerUrl,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Transaction failed';
      pushToast({ variant: 'error', title: 'Transaction Failed', description: msg });
    } finally {
      setSubmittingPredKey(null);
    }
  };

  // Back / Fade Social Trader (Tab 2)
  const handleBuyTrader = async ({
    trader,
    outcome,
    stakeUsdc,
  }: {
    trader: SocialTrader;
    outcome: 'BACK' | 'FADE';
    stakeUsdc: number;
  }) => {
    if (!demoMode && (!connected || !publicKey)) {
      setWalletModalOpen(true);
      return;
    }

    const memoPayload = `PULSE_HYBRID|SOCIAL|${trader.handle.toUpperCase()}|${outcome}|$${Math.round(stakeUsdc)}${worldVerified ? '|WORLD_VERIFIED' : ''}`;
    setSubmittingPredKey(`${trader.id}-${outcome}`);

    try {
      let txSignature: string | null = null;
      let explorerUrl: string | null = null;

      if (!demoMode && connected && publicKey) {
        const res = await sendSolanaTradeReceipt({
          connection,
          publicKey,
          sendTransaction,
          memoPayload,
        });
        txSignature = res.signature;
        explorerUrl = res.explorerUrl;
        await refreshDevnetBalance();
      }

      setAvailableUsdc((b) => Math.max(0, Number((b - stakeUsdc).toFixed(2))));

      const entryPercent = outcome === 'BACK' ? trader.backPercent : trader.fadePercent;
      const issuedShares = stakeUsdc * (100 / Math.max(1, entryPercent));
      const shift = Math.max(1, Math.min(4, Math.round(stakeUsdc / 150)));

      setTraders((prev) =>
        prev.map((t) => {
          if (t.id !== trader.id) return t;
          const nextBack =
            outcome === 'BACK'
              ? Math.min(95, t.backPercent + shift)
              : Math.max(5, t.backPercent - shift);
          return {
            ...t,
            backPercent: nextBack,
            fadePercent: 100 - nextBack,
            poolUsd: t.poolUsd + stakeUsdc,
            tradesCount: t.tradesCount + 1,
          };
        })
      );

      setShares((prev) => [
        {
          id: `tshare-${Date.now()}`,
          kind: 'TRADER',
          targetId: trader.id,
          title: `${trader.handle} (${trader.openPositionTag})`,
          outcome,
          stakeUsdc,
          entryPercent,
          shares: issuedShares,
          openedAt: Date.now(),
          txSignature,
          explorerUrl,
          isDemo: demoMode,
        },
        ...prev,
      ]);

      setReceipts((prev) => [
        {
          id: `rcpt-tr-${Date.now()}`,
          category: 'SOCIAL',
          summary: `${outcome} ${trader.handle}`,
          memoPayload,
          amountDisplay: formatUsd(stakeUsdc),
          timestamp: Date.now(),
          txSignature,
          explorerUrl,
          isDemo: demoMode,
        },
        ...prev,
      ]);

      pushToast({
        variant: 'success',
        title: txSignature ? `On-Chain ${outcome} Confirmed` : `${outcome} ${trader.handle}`,
        description: `Staked ${formatUsd(stakeUsdc)} at ${entryPercent}% odds.`,
        explorerUrl,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Transaction failed';
      pushToast({ variant: 'error', title: 'Transaction Failed', description: msg });
    } finally {
      setSubmittingPredKey(null);
    }
  };

  // Cash Out Prediction Share (Tab 3)
  const handleCashOutShare = (share: PredictionShare, payoutUsdc: number) => {
    setShares((prev) => prev.filter((s) => s.id !== share.id));
    setAvailableUsdc((b) => Number((b + payoutUsdc).toFixed(2)));
    setReceipts((prev) => [
      {
        id: `rcpt-cash-${Date.now()}`,
        category: 'SETTLEMENT',
        summary: `Cashed Out ${share.outcome} Shares`,
        memoPayload: `PULSE_HYBRID|CASHOUT|${share.targetId.toUpperCase()}|${share.outcome}|$${payoutUsdc.toFixed(2)}`,
        amountDisplay: formatUsd(payoutUsdc),
        timestamp: Date.now(),
        txSignature: null,
        explorerUrl: null,
        isDemo: true,
      },
      ...prev,
    ]);

    pushToast({
      variant: 'success',
      title: `Cashed Out ${share.outcome}`,
      description: `Credited ${formatUsd(payoutUsdc)} to your USDC balance.`,
    });
  };

  const activeAsset = markets[selectedSymbol] ?? markets['WIF/USD'];

  return (
    <div className="min-h-screen bg-[#06080D] text-slate-100 flex flex-col">
      <HeaderBar
        portfolioEquityUsdc={totalEquityUsdc}
        worldVerified={worldVerified}
        demoMode={demoMode}
        oracleSource={oracleSource}
        onToggleDemoMode={() => setDemoMode((prev) => !prev)}
        onOpenWorldId={() => setWorldModalOpen(true)}
        onOpenWalletModal={() => setWalletModalOpen(true)}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-4 sm:px-6 sm:py-6 space-y-5">
        {/* Mobile Equity + Live Oracle + Demo Switch Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/[0.07] bg-[#0D111A] px-4 py-2.5 md:hidden">
          <div className="flex items-center gap-3">
            <div>
              <span className="text-[10px] text-slate-400 block">Equity</span>
              <span className="font-mono text-sm font-bold text-white tabular-nums">
                {formatUsd(totalEquityUsdc)}
              </span>
            </div>
            <div className="flex items-center gap-1.5 rounded-full border border-[#14F195]/25 bg-[#14F195]/10 px-2 py-0.5 text-[10px] font-mono text-[#14F195]">
              <span className="relative flex h-1.5 w-1.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#14F195] opacity-75" />
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-[#14F195]" />
              </span>
              <span>Pyth Oracle Live</span>
            </div>
          </div>

          <button
            onClick={() => setDemoMode((prev) => !prev)}
            role="switch"
            aria-checked={demoMode}
            className="flex items-center gap-2 rounded-full border border-white/10 bg-[#06080D] px-2.5 py-1 text-[11px] font-medium text-slate-200"
          >
            <span>Demo</span>
            <span
              className={`relative inline-flex h-3.5 w-6 items-center rounded-full transition-colors ${
                demoMode ? 'bg-[#14F195]' : 'bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-2.5 w-2.5 transform rounded-full bg-[#06080D] transition-transform ${
                  demoMode ? 'translate-x-3' : 'translate-x-0.5'
                }`}
              />
            </span>
          </button>
        </div>

        {/* Clean 3-Tab Navigation */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="grid grid-cols-3 sm:inline-flex rounded-xl border border-white/[0.07] bg-[#0D111A] p-1 gap-1">
            <button
              onClick={() => setActiveTab('PERPS')}
              className={`min-h-[40px] flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                activeTab === 'PERPS'
                  ? 'bg-[#14F195] text-[#06080D]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <BarChart3 className="h-4 w-4 shrink-0" />
              <span>Perps</span>
            </button>

            <button
              onClick={() => setActiveTab('PREDICTIONS')}
              className={`min-h-[40px] flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                activeTab === 'PREDICTIONS'
                  ? 'bg-[#14F195] text-[#06080D]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Compass className="h-4 w-4 shrink-0" />
              <span>Predictions</span>
            </button>

            <button
              onClick={() => setActiveTab('PORTFOLIO')}
              className={`min-h-[40px] flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                activeTab === 'PORTFOLIO'
                  ? 'bg-[#14F195] text-[#06080D]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Briefcase className="h-4 w-4 shrink-0" />
              <span>Portfolio</span>
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-xs font-mono text-slate-400 tabular-nums">
            <span>{demoMode ? 'Demo Balance' : 'Trading Margin'}:</span>
            <span className="font-bold text-white">{formatUsd(availableUsdc)} USDC</span>
          </div>
        </div>

        {/* Tab 1: Perps Terminal with Searchable 100+ Market Selector Dropdown */}
        {activeTab === 'PERPS' && (
          <div className="space-y-4">
            <MarketSelectorDropdown
              markets={markets}
              symbols={ALL_MARKET_SYMBOLS}
              selectedSymbol={selectedSymbol}
              onSelectSymbol={setSelectedSymbol}
            />

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-stretch">
              <div className="lg:col-span-5 order-1">
                <PerpsChart
                  asset={activeAsset}
                  openPositions={positions}
                  oracleSource={oracleSource}
                />
              </div>
              <div className="lg:col-span-3 order-3 lg:order-2">
                <PhoenixOrderbook asset={activeAsset} />
              </div>
              <div className="lg:col-span-4 order-2 lg:order-3">
                <PerpsOrderPanel
                  asset={activeAsset}
                  availableUsdc={availableUsdc}
                  worldVerified={worldVerified}
                  demoMode={demoMode}
                  walletConnected={connected}
                  isSubmitting={isSubmittingPerp}
                  onExecuteTrade={handleExecutePerp}
                />
              </div>
            </div>

            <ActivePositionsCard
              positions={positions}
              markets={markets}
              onClosePosition={(pos, pnlUsdc) =>
                settlePosition(
                  pos,
                  markets[pos.symbol]?.price ?? pos.entryPrice,
                  pnlUsdc,
                  'MANUAL'
                )
              }
            />
          </div>
        )}

        {/* Tab 2: Predictions */}
        {activeTab === 'PREDICTIONS' && (
          <PredictionsTab
            events={events}
            traders={traders}
            markets={markets}
            availableUsdc={availableUsdc}
            demoMode={demoMode}
            walletConnected={connected}
            submittingKey={submittingPredKey}
            onBuyEvent={handleBuyEvent}
            onBuyTrader={handleBuyTrader}
          />
        )}

        {/* Tab 3: Portfolio */}
        {activeTab === 'PORTFOLIO' && (
          <PortfolioTab
            totalEquityUsdc={totalEquityUsdc}
            unrealizedPnlUsdc={unrealizedPnlUsdc}
            closedTrades={closedTrades}
            positions={positions}
            shares={shares}
            receipts={receipts}
            markets={markets}
            events={events}
            traders={traders}
            onClosePosition={(pos, pnlUsdc) =>
              settlePosition(
                pos,
                markets[pos.symbol]?.price ?? pos.entryPrice,
                pnlUsdc,
                'MANUAL'
              )
            }
            onCashOutShare={handleCashOutShare}
          />
        )}
      </main>

      <footer className="border-t border-white/[0.07] py-4 px-4 sm:px-6 text-xs text-slate-500">
        <div className="mx-auto max-w-7xl flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>
            PulseHybrid · {ALL_MARKET_SYMBOLS.length} Solana Memecoin & Major Perps
          </span>
          <span>DexScreener + Jupiter v2 + Pyth Hermes · Solana Devnet</span>
        </div>
      </footer>

      <WorldIdModal
        isOpen={worldModalOpen}
        isVerified={worldVerified}
        nullifierHash={nullifierHash}
        onClose={() => setWorldModalOpen(false)}
        onVerify={(hash) => {
          setWorldVerified(true);
          setNullifierHash(hash);
          pushToast({
            variant: 'success',
            title: 'Verified Human · 0% Maker Fees',
            description: `World ID nullifier ${hash} active across all Perp markets.`,
          });
        }}
        onRevoke={() => {
          setWorldVerified(false);
          setNullifierHash(null);
        }}
      />

      <WalletModal
        isOpen={walletModalOpen}
        onClose={() => setWalletModalOpen(false)}
        devnetBalanceSol={devnetBalanceSol}
        onRefreshBalance={async () => {
          await refreshDevnetBalance();
        }}
        onAirdropSuccess={(sig) => {
          setDemoMode(false);
          pushToast({
            variant: 'success',
            title: '1 Devnet SOL Airdropped',
            description: 'Switched to live Solana Devnet Memo receipts.',
            explorerUrl: `https://solscan.io/tx/${sig}?cluster=devnet`,
          });
        }}
        onError={(msg) =>
          pushToast({
            variant: 'error',
            title: 'Wallet Notice',
            description: msg,
          })
        }
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

function prevWifFallback(markets: Record<string, MarketAsset>): number {
  return markets['WIF/USD']?.price ?? 2.45;
}

export default function App() {
  return (
    <SolanaProvider>
      <PulseHybridWorkspace />
    </SolanaProvider>
  );
}
