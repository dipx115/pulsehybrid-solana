import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { formatPrice } from '../data/markets';
import {
  fetchRealHistoricalCandles,
  generateFallbackCandles,
  roundChartPrice,
  type ChartTimeframe,
  type HistoricalSource,
  type OhlcCandle,
} from '../solana/historicalCandles';
import type { MarketAsset, OracleSource, PerpPosition } from '../types/trading';

interface PerpsChartProps {
  asset: MarketAsset;
  openPositions: PerpPosition[];
  oracleSource: OracleSource;
}

const TIMEFRAMES: readonly ChartTimeframe[] = ['1H', '1D', '7D', '30D', '1Y'];
const LIVE_1H_CANDLE_SPAWN_MS = 15_000;

function formatXAxisDate(ts: number, timeframe: ChartTimeframe): string {
  const date = new Date(ts);
  if (timeframe === '1H') {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  if (timeframe === '1D') {
    const monDay = date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
    const hrMin = date.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    return `${monDay} ${hrMin}`;
  }
  if (timeframe === '7D' || timeframe === '30D') {
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  const mon = date.toLocaleDateString('en-US', { month: 'short' });
  const yr = String(date.getFullYear()).slice(-2);
  return `${mon} '${yr}`;
}

function formatTooltipDate(ts: number, timeframe: ChartTimeframe): string {
  const date = new Date(ts);
  if (timeframe === '1H' || timeframe === '1D') {
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  if (timeframe === '7D') {
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function PerpsChart({ asset, openPositions, oracleSource }: PerpsChartProps) {
  const [timeframe, setTimeframe] = useState<ChartTimeframe>('7D');
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [historySource, setHistorySource] =
    useState<HistoricalSource>('ANCHORED_FALLBACK');
  const [isLoadingHistory, setIsLoadingHistory] = useState<boolean>(false);

  const [candles, setCandles] = useState<OhlcCandle[]>(() =>
    generateFallbackCandles({
      symbol: asset.symbol,
      livePrice: asset.price,
      change24h: asset.change24h,
      decimals: asset.decimals,
      timeframe: '7D',
    })
  );

  const latestPriceRef = useRef<number>(asset.price);
  const latestDecimalsRef = useRef<number>(asset.decimals);
  const activeTimeframeRef = useRef<ChartTimeframe>(timeframe);
  const activeCandleSpawnedAtRef = useRef<number>(Date.now());
  const loadedRealHistoryRef = useRef<boolean>(false);

  latestPriceRef.current = asset.price;
  latestDecimalsRef.current = asset.decimals;
  activeTimeframeRef.current = timeframe;

  // Fetch real historical prices (CoinGecko / GeckoTerminal) on token or timeframe change
  useEffect(() => {
    const controller = new AbortController();
    loadedRealHistoryRef.current = false;
    activeCandleSpawnedAtRef.current = Date.now();
    setHoverIndex(null);
    setIsLoadingHistory(true);

    // Instant anchored candles so UI never flickers while fetching
    setCandles(
      generateFallbackCandles({
        symbol: asset.symbol,
        livePrice: asset.price,
        change24h: asset.change24h,
        decimals: asset.decimals,
        timeframe,
      })
    );
    setHistorySource('ANCHORED_FALLBACK');

    fetchRealHistoricalCandles({
      symbol: asset.symbol,
      ticker: asset.baseTicker,
      mintAddress: asset.mintAddress,
      livePrice: asset.price,
      change24h: asset.change24h,
      decimals: asset.decimals,
      timeframe,
      signal: controller.signal,
    })
      .then((res) => {
        if (controller.signal.aborted) return;
        loadedRealHistoryRef.current = res.source !== 'ANCHORED_FALLBACK';
        setHistorySource(res.source);

        // Sync rightmost candle to latest live price at moment of resolution
        const liveP = latestPriceRef.current;
        const dec = latestDecimalsRef.current;
        const nextCandles = [...res.candles];
        if (nextCandles.length > 0 && Number.isFinite(liveP) && liveP > 0) {
          const last = nextCandles[nextCandles.length - 1];
          const roundedClose = roundChartPrice(liveP, dec);
          nextCandles[nextCandles.length - 1] = {
            ...last,
            close: roundedClose,
            high: roundChartPrice(Math.max(last.high, last.open, roundedClose), dec),
            low: roundChartPrice(Math.min(last.low, last.open, roundedClose), dec),
          };
        }
        setCandles(nextCandles);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingHistory(false);
        }
      });

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asset.symbol, asset.mintAddress, asset.baseTicker, timeframe]);

  // Keep rightmost active candle synced live whenever Pyth / DexScreener ticks
  useEffect(() => {
    const livePrice = asset.price;
    const decimals = asset.decimals;
    if (!Number.isFinite(livePrice) || livePrice <= 0) return;

    setCandles((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];

      // If fallback history was anchored to stale initial seed and live price jumped >8% on first sync, re-anchor fallback
      if (
        !loadedRealHistoryRef.current &&
        Math.abs(livePrice - last.close) / Math.max(1e-12, last.close) > 0.08
      ) {
        return generateFallbackCandles({
          symbol: asset.symbol,
          livePrice,
          change24h: asset.change24h,
          decimals,
          timeframe,
        });
      }

      const roundedClose = roundChartPrice(livePrice, decimals);
      const nextHigh = roundChartPrice(Math.max(last.high, roundedClose), decimals);
      const nextLow = roundChartPrice(Math.min(last.low, roundedClose), decimals);

      if (
        last.close === roundedClose &&
        last.high === nextHigh &&
        last.low === nextLow
      ) {
        return prev;
      }

      const updated = [...prev];
      updated[updated.length - 1] = {
        ...last,
        high: nextHigh,
        low: nextLow,
        close: roundedClose,
      };
      return updated;
    });
  }, [asset.price, asset.decimals, asset.symbol, asset.change24h, timeframe]);

  // 2s live candle ticker (updates rightmost candle; on intraday 1H also rolls forward every 15s)
  useEffect(() => {
    const intervalId = setInterval(() => {
      const now = Date.now();
      const livePrice = latestPriceRef.current;
      const decimals = latestDecimalsRef.current;
      if (!Number.isFinite(livePrice) || livePrice <= 0) return;

      const roundedClose = roundChartPrice(livePrice, decimals);
      const shouldSpawn1H =
        activeTimeframeRef.current === '1H' &&
        now - activeCandleSpawnedAtRef.current >= LIVE_1H_CANDLE_SPAWN_MS;

      setCandles((prev) => {
        if (prev.length === 0) return prev;
        const last = prev[prev.length - 1];

        if (shouldSpawn1H) {
          activeCandleSpawnedAtRef.current = now;
          const nextOpen = last.close;
          const newCandle: OhlcCandle = {
            time: now,
            open: nextOpen,
            high: roundChartPrice(Math.max(nextOpen, roundedClose), decimals),
            low: roundChartPrice(Math.min(nextOpen, roundedClose), decimals),
            close: roundedClose,
          };
          return [...prev.slice(-(prev.length - 1)), newCandle];
        }

        const nextHigh = roundChartPrice(Math.max(last.high, roundedClose), decimals);
        const nextLow = roundChartPrice(Math.min(last.low, roundedClose), decimals);
        if (
          last.close === roundedClose &&
          last.high === nextHigh &&
          last.low === nextLow
        ) {
          return prev;
        }

        const updated = [...prev];
        updated[updated.length - 1] = {
          ...last,
          high: nextHigh,
          low: nextLow,
          close: roundedClose,
        };
        return updated;
      });
    }, 2000);

    return () => clearInterval(intervalId);
  }, []);

  const activeSymbolPositions = useMemo(
    () => openPositions.filter((p) => p.symbol === asset.symbol),
    [openPositions, asset.symbol]
  );

  // Chart SVG dimensions
  const chartWidth = 680;
  const chartHeight = 276;
  const padLeft = 8;
  const padRight = asset.decimals >= 7 ? 94 : asset.decimals >= 5 ? 84 : 74;
  const padTop = 16;
  const padBottom = 26;
  const innerWidth = chartWidth - padLeft - padRight;
  const innerHeight = chartHeight - padTop - padBottom;

  const { minPrice, maxPrice, slotWidth, bodyWidth } = useMemo(() => {
    const prices: number[] = [];
    candles.forEach((c) => {
      prices.push(c.high, c.low);
    });

    activeSymbolPositions.forEach((p) => {
      prices.push(p.entryPrice);
      if (p.takeProfit) prices.push(p.takeProfit);
      const liqDist = Math.abs(p.liquidationPrice - p.entryPrice) / p.entryPrice;
      if (liqDist < 0.35) {
        prices.push(p.liquidationPrice);
      }
    });

    const rawMin = prices.length > 0 ? Math.min(...prices) : asset.price * 0.99;
    const rawMax = prices.length > 0 ? Math.max(...prices) : asset.price * 1.01;
    const span = Math.max(rawMax - rawMin, asset.price * 0.0025);
    const minP = rawMin - span * 0.13;
    const maxP = rawMax + span * 0.13;

    const count = Math.max(1, candles.length);
    const slotW = innerWidth / count;
    const bodyW = Math.max(3.5, Math.min(13, slotW * 0.64));

    return {
      minPrice: minP,
      maxPrice: maxP,
      slotWidth: slotW,
      bodyWidth: bodyW,
    };
  }, [candles, activeSymbolPositions, asset.price, innerWidth]);

  const priceToY = (price: number) => {
    const denom = Math.max(1e-12, maxPrice - minPrice);
    return padTop + ((maxPrice - price) / denom) * innerHeight;
  };

  const clampPlotY = (y: number) =>
    Math.max(padTop + 2, Math.min(padTop + innerHeight - 2, y));

  const gridPrices = useMemo(
    () =>
      [0.12, 0.34, 0.56, 0.78, 0.92].map(
        (ratio) => maxPrice - (maxPrice - minPrice) * ratio
      ),
    [maxPrice, minPrice]
  );

  // Pick 4 evenly distributed historical date ticks along the bottom X-axis
  const xAxisTickIndices = useMemo(() => {
    if (candles.length < 6) return [];
    const ratios = [0.12, 0.38, 0.64, 0.9];
    const indices = ratios.map((r) =>
      Math.max(0, Math.min(candles.length - 1, Math.round(r * (candles.length - 1))))
    );
    return Array.from(new Set(indices));
  }, [candles.length]);

  const activeCandle = candles[candles.length - 1] ?? null;
  const hoveredCandle =
    hoverIndex !== null && candles[hoverIndex] ? candles[hoverIndex] : null;
  const inspectedCandle = hoveredCandle ?? activeCandle;
  const inspectedBullish = inspectedCandle
    ? inspectedCandle.close >= inspectedCandle.open
    : true;
  const liveBullish = activeCandle ? activeCandle.close >= activeCandle.open : true;

  // Compute timeframe period % change from first historical candle open to current live price
  const periodChangePct = useMemo(() => {
    if (timeframe === '1D') return asset.change24h;
    const first = candles[0];
    if (!first || first.open <= 0) return asset.change24h;
    return ((asset.price - first.open) / first.open) * 100;
  }, [timeframe, asset.change24h, asset.price, candles]);

  const isPeriodPositive = periodChangePct >= 0;

  const updateHoverFromClientX = (clientX: number, svgEl: SVGSVGElement) => {
    if (candles.length === 0) return;
    const rect = svgEl.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = ((clientX - rect.left) / rect.width) * chartWidth;
    const clampedX = Math.max(padLeft, Math.min(padLeft + innerWidth - 1, relX));
    const idx = Math.floor((clampedX - padLeft) / slotWidth);
    setHoverIndex(Math.max(0, Math.min(candles.length - 1, idx)));
  };

  const liveLineY = clampPlotY(priceToY(asset.price));
  const hoveredX =
    hoverIndex !== null ? padLeft + (hoverIndex + 0.5) * slotWidth : null;
  const hoveredY = hoveredCandle ? clampPlotY(priceToY(hoveredCandle.close)) : null;

  const sourceLabel =
    historySource === 'COINGECKO'
      ? 'CoinGecko History'
      : historySource === 'GECKOTERMINAL'
      ? 'GeckoTerminal OHLCV'
      : 'Live Anchored';

  return (
    <div className="rounded-2xl border border-white/[0.07] bg-[#0D111A] p-4 sm:p-5 h-full flex flex-col justify-between">
      {/* Asset Price Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-white/[0.07]">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-white">{asset.perpSymbol}</span>
            <span className="text-xs text-slate-400">{asset.name}</span>
          </div>
          <div className="mt-1 flex items-baseline gap-2.5">
            <span className="text-xl sm:text-2xl font-bold font-mono text-white tabular-nums">
              ${formatPrice(asset.price, asset.decimals)}
            </span>
            <span
              className={`text-xs font-mono font-semibold tabular-nums ${
                isPeriodPositive ? 'text-[#14F195]' : 'text-[#FF3B69]'
              }`}
            >
              {isPeriodPositive ? '+' : ''}
              {periodChangePct.toFixed(2)}% ({timeframe})
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-400 tabular-nums">
            <span>
              Live:{' '}
              <span className="text-[#14F195] font-mono">
                {oracleSource === 'PYTH_DEX_LIVE'
                  ? 'DexScreener + Pyth'
                  : oracleSource === 'DEXSCREENER_JUP'
                  ? 'DexScreener + Jup'
                  : 'Pyth Hermes'}
              </span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-slate-300">{sourceLabel}</span>
            <span aria-hidden="true">·</span>
            <span>24h H ${formatPrice(asset.high24h, asset.decimals)}</span>
            <span aria-hidden="true">·</span>
            <span>L ${formatPrice(asset.low24h, asset.decimals)}</span>
          </div>
        </div>
      </div>

      {/* Top-Left Historical Timeframe Pills (1H, 1D, 7D, 30D, 1Y) + Live/Hovered OHLC */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div
          className="inline-flex items-center gap-1 rounded-xl border border-white/[0.07] bg-[#06080D] p-1"
          role="group"
          aria-label="Historical candlestick timeframe"
        >
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf}
              type="button"
              onClick={() => setTimeframe(tf)}
              className={`min-h-[30px] px-2.5 py-1 rounded-lg text-xs font-mono font-semibold transition-colors whitespace-nowrap ${
                timeframe === tf
                  ? 'bg-[#14F195]/15 text-[#14F195] border border-[#14F195]/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              {tf}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums">
          {isLoadingHistory && (
            <span className="inline-flex items-center gap-1 text-slate-400">
              <Loader2 className="h-3 w-3 animate-spin text-[#14F195]" />
              <span>Syncing</span>
            </span>
          )}
          {inspectedCandle && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="text-slate-500">
                O{' '}
                <span className="text-slate-200">
                  {formatPrice(inspectedCandle.open, asset.decimals)}
                </span>
              </span>
              <span className="text-slate-500">
                H{' '}
                <span className="text-[#14F195]">
                  {formatPrice(inspectedCandle.high, asset.decimals)}
                </span>
              </span>
              <span className="text-slate-500">
                L{' '}
                <span className="text-[#FF3B69]">
                  {formatPrice(inspectedCandle.low, asset.decimals)}
                </span>
              </span>
              <span className="text-slate-500">
                C{' '}
                <span className={inspectedBullish ? 'text-[#14F195]' : 'text-[#FF3B69]'}>
                  {formatPrice(inspectedCandle.close, asset.decimals)}
                </span>
              </span>
            </div>
          )}
        </div>
      </div>

      {/* TradingView-Style Japanese Candlestick SVG Chart */}
      <div className="relative mt-2 w-full select-none flex-1 flex flex-col justify-center">
        {/* Hover / Tap Crosshair Tooltip (Exact Date + OHLC) */}
        {hoveredCandle && hoverIndex !== null && (
          <div
            className={`pointer-events-none absolute top-2 z-10 rounded-xl border border-white/15 bg-[#06080D]/95 px-2.5 py-2 text-[11px] font-mono shadow-xl backdrop-blur-sm tabular-nums ${
              hoverIndex > candles.length * 0.55 ? 'left-3' : 'right-20 sm:right-24'
            }`}
          >
            <div className="text-[10px] font-semibold text-slate-300 mb-1">
              {formatTooltipDate(hoveredCandle.time, timeframe)}
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[10px]">
              <span className="text-slate-400">
                O{' '}
                <span className="text-white">
                  ${formatPrice(hoveredCandle.open, asset.decimals)}
                </span>
              </span>
              <span className="text-slate-400">
                H{' '}
                <span className="text-[#14F195]">
                  ${formatPrice(hoveredCandle.high, asset.decimals)}
                </span>
              </span>
              <span className="text-slate-400">
                L{' '}
                <span className="text-[#FF3B69]">
                  ${formatPrice(hoveredCandle.low, asset.decimals)}
                </span>
              </span>
              <span className="text-slate-400">
                C{' '}
                <span
                  className={
                    hoveredCandle.close >= hoveredCandle.open
                      ? 'text-[#14F195]'
                      : 'text-[#FF3B69]'
                  }
                >
                  ${formatPrice(hoveredCandle.close, asset.decimals)}
                </span>
              </span>
            </div>
          </div>
        )}

        <svg
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          className="w-full h-[230px] sm:h-[276px] overflow-visible touch-pan-y"
          onMouseLeave={() => setHoverIndex(null)}
          onMouseMove={(e) => updateHoverFromClientX(e.clientX, e.currentTarget)}
          onTouchStart={(e) => {
            if (e.touches[0]) {
              updateHoverFromClientX(e.touches[0].clientX, e.currentTarget);
            }
          }}
          onTouchMove={(e) => {
            if (e.touches[0]) {
              updateHoverFromClientX(e.touches[0].clientX, e.currentTarget);
            }
          }}
          onTouchEnd={() => setHoverIndex(null)}
        >
          {/* Plot Background & Axis Dividers */}
          <rect
            x={padLeft}
            y={padTop}
            width={innerWidth}
            height={innerHeight}
            fill="rgba(6, 8, 13, 0.45)"
            rx={4}
          />
          <line
            x1={chartWidth - padRight}
            y1={padTop}
            x2={chartWidth - padRight}
            y2={padTop + innerHeight}
            stroke="rgba(255,255,255,0.08)"
          />
          <line
            x1={padLeft}
            y1={padTop + innerHeight}
            x2={chartWidth - padRight}
            y2={padTop + innerHeight}
            stroke="rgba(255,255,255,0.08)"
          />

          {/* Horizontal Gridlines & Right-Side Price Axis */}
          {gridPrices.map((gp, idx) => {
            const y = priceToY(gp);
            return (
              <g key={idx}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={chartWidth - padRight}
                  y2={y}
                  stroke="rgba(255,255,255,0.05)"
                  strokeDasharray="3 3"
                />
                <text
                  x={chartWidth - padRight + 7}
                  y={y + 3.5}
                  fill="#64748B"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {formatPrice(gp, asset.decimals)}
                </text>
              </g>
            );
          })}

          {/* Vertical Gridlines & Real Historical Dates on Bottom X-Axis */}
          {xAxisTickIndices.map((idx) => {
            const x = padLeft + (idx + 0.5) * slotWidth;
            const candle = candles[idx];
            if (!candle) return null;
            return (
              <g key={idx}>
                <line
                  x1={x}
                  y1={padTop}
                  x2={x}
                  y2={padTop + innerHeight}
                  stroke="rgba(255,255,255,0.04)"
                  strokeDasharray="3 3"
                />
                <text
                  x={x}
                  y={padTop + innerHeight + 16}
                  textAnchor="middle"
                  fill="#64748B"
                  fontSize="9.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {formatXAxisDate(candle.time, timeframe)}
                </text>
              </g>
            );
          })}

          {/* Japanese Candlesticks (Open, High, Low, Close Wicks & Bodies) */}
          {candles.map((candle, idx) => {
            const cx = padLeft + (idx + 0.5) * slotWidth;
            const isBull = candle.close >= candle.open;
            const color = isBull ? '#14F195' : '#FF3B69';
            const yHigh = clampPlotY(priceToY(candle.high));
            const yLow = clampPlotY(priceToY(candle.low));
            const yOpen = clampPlotY(priceToY(candle.open));
            const yClose = clampPlotY(priceToY(candle.close));
            const bodyTop = Math.min(yOpen, yClose);
            const bodyHeight = Math.max(2, Math.abs(yClose - yOpen));
            const isHovered = hoverIndex === idx;

            return (
              <g key={`${candle.time}-${idx}`}>
                {isHovered && (
                  <rect
                    x={padLeft + idx * slotWidth}
                    y={padTop}
                    width={slotWidth}
                    height={innerHeight}
                    fill="rgba(255,255,255,0.04)"
                  />
                )}
                <line
                  x1={cx}
                  y1={yHigh}
                  x2={cx}
                  y2={yLow}
                  stroke={color}
                  strokeWidth={isHovered ? 1.75 : 1.25}
                  strokeLinecap="round"
                />
                <rect
                  x={cx - bodyWidth / 2}
                  y={bodyTop}
                  width={bodyWidth}
                  height={bodyHeight}
                  rx={1}
                  fill={color}
                  fillOpacity={isHovered ? 1 : 0.92}
                />
              </g>
            );
          })}

          {/* Live Rightmost Price Dotted Line + Right-Axis Highlight Pill */}
          <g>
            <line
              x1={padLeft}
              y1={liveLineY}
              x2={chartWidth - padRight}
              y2={liveLineY}
              stroke={liveBullish ? '#14F195' : '#FF3B69'}
              strokeOpacity={0.55}
              strokeWidth="1"
              strokeDasharray="2 3"
            />
            <rect
              x={chartWidth - padRight + 3}
              y={liveLineY - 9}
              width={padRight - 5}
              height={18}
              rx={4}
              fill={liveBullish ? '#14F195' : '#FF3B69'}
            />
            <text
              x={chartWidth - padRight + 7}
              y={liveLineY + 3.5}
              fill={liveBullish ? '#06080D' : '#FFFFFF'}
              fontSize="10"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
            >
              {formatPrice(asset.price, asset.decimals)}
            </text>
          </g>

          {/* Trader Active Position Lines: Entry (Blue/White), TP (Violet), Liquidation (Red) */}
          {activeSymbolPositions.map((pos, posIdx) => {
            const entryY = clampPlotY(priceToY(pos.entryPrice));
            const tpY = pos.takeProfit ? clampPlotY(priceToY(pos.takeProfit)) : null;

            const liqInBounds =
              pos.liquidationPrice >= minPrice && pos.liquidationPrice <= maxPrice;
            const liqY = liqInBounds
              ? clampPlotY(priceToY(pos.liquidationPrice))
              : pos.side === 'LONG'
              ? padTop + innerHeight - 6
              : padTop + 6;

            const labelOffsetY = posIdx * 18;

            return (
              <g key={pos.id}>
                <line
                  x1={padLeft}
                  y1={entryY}
                  x2={chartWidth - padRight}
                  y2={entryY}
                  stroke="#38BDF8"
                  strokeWidth="1.25"
                  strokeDasharray="5 4"
                />
                <rect
                  x={padLeft + 6}
                  y={Math.max(padTop + 2, entryY - 17 - labelOffsetY)}
                  width={176}
                  height={16}
                  rx={4}
                  fill="#06080D"
                  fillOpacity={0.92}
                  stroke="#38BDF8"
                  strokeOpacity={0.75}
                />
                <text
                  x={padLeft + 12}
                  y={Math.max(padTop + 13, entryY - 6 - labelOffsetY)}
                  fill="#F8FAFC"
                  fontSize="9.5"
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                >
                  ENTRY {pos.side} · ${formatPrice(pos.entryPrice, asset.decimals)}
                </text>

                {tpY !== null && pos.takeProfit !== null && (
                  <>
                    <line
                      x1={padLeft}
                      y1={tpY}
                      x2={chartWidth - padRight}
                      y2={tpY}
                      stroke="#9945FF"
                      strokeWidth="1.1"
                      strokeDasharray="4 4"
                    />
                    <rect
                      x={padLeft + 188}
                      y={Math.max(padTop + 2, tpY - 16)}
                      width={118}
                      height={15}
                      rx={4}
                      fill="#06080D"
                      fillOpacity={0.92}
                      stroke="#9945FF"
                      strokeOpacity={0.7}
                    />
                    <text
                      x={padLeft + 194}
                      y={Math.max(padTop + 12.5, tpY - 5.5)}
                      fill="#C49BFF"
                      fontSize="9"
                      fontWeight="600"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      TP ${formatPrice(pos.takeProfit, asset.decimals)}
                    </text>
                  </>
                )}

                <line
                  x1={padLeft}
                  y1={liqY}
                  x2={chartWidth - padRight}
                  y2={liqY}
                  stroke="#FF3B69"
                  strokeWidth="1.2"
                  strokeDasharray="3 4"
                />
                <rect
                  x={padLeft + 6}
                  y={
                    liqY + 18 > padTop + innerHeight
                      ? liqY - 18
                      : liqY + 3
                  }
                  width={136}
                  height={15}
                  rx={4}
                  fill="#06080D"
                  fillOpacity={0.92}
                  stroke="#FF3B69"
                  strokeOpacity={0.75}
                />
                <text
                  x={padLeft + 12}
                  y={
                    liqY + 18 > padTop + innerHeight
                      ? liqY - 7.5
                      : liqY + 13.5
                  }
                  fill="#FF3B69"
                  fontSize="9"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  LIQ ${formatPrice(pos.liquidationPrice, asset.decimals)}
                  {!liqInBounds ? (pos.side === 'LONG' ? ' ↓' : ' ↑') : ''}
                </text>
              </g>
            );
          })}

          {/* Hover Crosshair + Right Price Axis Readout */}
          {hoveredX !== null && hoveredY !== null && hoveredCandle && (
            <g>
              <line
                x1={hoveredX}
                y1={padTop}
                x2={hoveredX}
                y2={padTop + innerHeight}
                stroke="rgba(148,163,184,0.4)"
                strokeDasharray="2 2"
              />
              <line
                x1={padLeft}
                y1={hoveredY}
                x2={chartWidth - padRight}
                y2={hoveredY}
                stroke="rgba(148,163,184,0.3)"
                strokeDasharray="2 2"
              />
              <rect
                x={chartWidth - padRight + 3}
                y={hoveredY - 8.5}
                width={padRight - 5}
                height={17}
                rx={4}
                fill="#1E293B"
                stroke="rgba(148,163,184,0.45)"
              />
              <text
                x={chartWidth - padRight + 7}
                y={hoveredY + 3}
                fill="#F8FAFC"
                fontSize="9.5"
                fontWeight="600"
                fontFamily="JetBrains Mono, monospace"
              >
                {formatPrice(hoveredCandle.close, asset.decimals)}
              </text>
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}
