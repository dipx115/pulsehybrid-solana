import { useMemo, useState } from 'react';
import { formatPrice } from '../data/markets';
import type { MarketAsset, OracleSource, PerpPosition } from '../types/trading';

interface PerpsChartProps {
  asset: MarketAsset;
  openPositions: PerpPosition[];
  oracleSource: OracleSource;
}

type Timeframe = '1M' | '5M' | '15M' | '1H';

export function PerpsChart({ asset, openPositions, oracleSource }: PerpsChartProps) {
  const [timeframe, setTimeframe] = useState<Timeframe>('5M');
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  const visibleHistory = useMemo(() => {
    const countMap: Record<Timeframe, number> = {
      '1M': 18,
      '5M': 28,
      '15M': 38,
      '1H': asset.history.length,
    };
    return asset.history.slice(-countMap[timeframe]);
  }, [asset.history, timeframe]);

  const activeSymbolPositions = useMemo(
    () => openPositions.filter((p) => p.symbol === asset.symbol),
    [openPositions, asset.symbol]
  );

  const chartWidth = 680;
  const chartHeight = 255;
  const padLeft = 10;
  const padRight = asset.decimals >= 7 ? 94 : 78;
  const padTop = 20;
  const padBottom = 24;
  const innerWidth = chartWidth - padLeft - padRight;
  const innerHeight = chartHeight - padTop - padBottom;

  const { minPrice, maxPrice, pathD, areaD, points } = useMemo(() => {
    const prices = visibleHistory.map((h) => h.price);
    activeSymbolPositions.forEach((p) => {
      prices.push(p.entryPrice);
      if (p.takeProfit) prices.push(p.takeProfit);
      // Include liquidation price if within reasonable chart range so chart doesn't flatten
      const liqDist = Math.abs(p.liquidationPrice - p.entryPrice) / p.entryPrice;
      if (liqDist < 0.25) prices.push(p.liquidationPrice);
    });

    const rawMin = Math.min(...prices);
    const rawMax = Math.max(...prices);
    const range = Math.max(rawMax - rawMin, asset.price * 0.0022);
    const minP = rawMin - range * 0.16;
    const maxP = rawMax + range * 0.16;

    const coords = visibleHistory.map((pt, idx) => {
      const x =
        padLeft +
        (visibleHistory.length > 1
          ? (idx / (visibleHistory.length - 1)) * innerWidth
          : innerWidth / 2);
      const y = padTop + ((maxP - pt.price) / (maxP - minP)) * innerHeight;
      return { x, y, price: pt.price, time: pt.time };
    });

    const line = coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');
    const area =
      coords.length > 0
        ? `${line} L ${coords[coords.length - 1].x.toFixed(1)} ${(
            padTop + innerHeight
          ).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + innerHeight).toFixed(
            1
          )} Z`
        : '';

    return {
      minPrice: minP,
      maxPrice: maxP,
      pathD: line,
      areaD: area,
      points: coords,
    };
  }, [visibleHistory, activeSymbolPositions, asset.price, innerWidth, innerHeight]);

  const yToPrice = (price: number) =>
    padTop + ((maxPrice - price) / (maxPrice - minPrice)) * innerHeight;

  const gridPrices = useMemo(
    () => [0.2, 0.5, 0.8].map((ratio) => maxPrice - (maxPrice - minPrice) * ratio),
    [maxPrice, minPrice]
  );

  const hoveredPoint = hoverIndex !== null ? points[hoverIndex] : null;
  const displayPrice = hoveredPoint ? hoveredPoint.price : asset.price;
  const isPositive = asset.change24h >= 0;

  return (
    <div className="rounded-2xl border border-white/[0.07] bg-[#0D111A] p-4 sm:p-5 h-full flex flex-col justify-between">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.07]">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-white">{asset.perpSymbol}</span>
            <span className="text-xs text-slate-400">{asset.name}</span>
          </div>
          <div className="mt-1 flex items-baseline gap-2.5">
            <span className="text-xl sm:text-2xl font-bold font-mono text-white tabular-nums">
              ${formatPrice(displayPrice, asset.decimals)}
            </span>
            <span
              className={`text-xs font-mono font-semibold tabular-nums ${
                isPositive ? 'text-[#14F195]' : 'text-[#FF3B69]'
              }`}
            >
              {isPositive ? '+' : ''}
              {asset.change24h.toFixed(2)}%
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400 tabular-nums">
            <span>
              Feed:{' '}
              <span className="text-[#14F195] font-mono">
                {oracleSource === 'PYTH_DEX_LIVE'
                  ? 'DexScreener + Pyth'
                  : oracleSource === 'DEXSCREENER_JUP'
                  ? 'DexScreener + Jup'
                  : 'Pyth Hermes'}
              </span>
            </span>
            <span aria-hidden="true">·</span>
            <span>24h H ${formatPrice(asset.high24h, asset.decimals)}</span>
            <span aria-hidden="true">·</span>
            <span>L ${formatPrice(asset.low24h, asset.decimals)}</span>
          </div>
        </div>

        {/* Timeframe Segmented Switch */}
        <div className="flex items-center gap-1 rounded-xl border border-white/[0.07] bg-[#06080D] p-1">
          {(['1M', '5M', '15M', '1H'] as Timeframe[]).map((tf) => (
            <button
              key={tf}
              onClick={() => setTimeframe(tf)}
              className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-mono font-medium transition-colors ${
                timeframe === tf
                  ? 'bg-white/12 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tf}
            </button>
          ))}
        </div>
      </div>

      {/* SVG Live Pyth Price Chart */}
      <div className="relative mt-3 w-full select-none flex-1 flex flex-col justify-center">
        <svg
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          className="w-full h-[215px] sm:h-[260px] overflow-visible"
          onMouseLeave={() => setHoverIndex(null)}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * chartWidth;
            const clamped = Math.max(padLeft, Math.min(padLeft + innerWidth, relX));
            const idx = Math.round(
              ((clamped - padLeft) / innerWidth) * (points.length - 1)
            );
            setHoverIndex(Math.max(0, Math.min(points.length - 1, idx)));
          }}
        >
          <defs>
            <linearGradient id="pulseHybridArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#14F195" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#14F195" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Gridlines + Y-axis labels */}
          {gridPrices.map((gp, idx) => {
            const y = yToPrice(gp);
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
                  x={chartWidth - padRight + 8}
                  y={y + 4}
                  fill="#64748B"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {formatPrice(gp, asset.decimals)}
                </text>
              </g>
            );
          })}

          {areaD && <path d={areaD} fill="url(#pulseHybridArea)" />}
          {pathD && (
            <path
              d={pathD}
              fill="none"
              stroke="#14F195"
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}

          {/* Horizontal Dashed Lines: Entry, Take-Profit, Liquidation */}
          {activeSymbolPositions.map((pos) => {
            const entryY = Math.max(
              padTop,
              Math.min(padTop + innerHeight, yToPrice(pos.entryPrice))
            );
            const entryColor = pos.side === 'LONG' ? '#14F195' : '#FF3B69';

            const tpY = pos.takeProfit
              ? Math.max(padTop, Math.min(padTop + innerHeight, yToPrice(pos.takeProfit)))
              : null;

            const liqInBounds =
              pos.liquidationPrice >= minPrice && pos.liquidationPrice <= maxPrice;
            const liqY = liqInBounds ? yToPrice(pos.liquidationPrice) : null;

            return (
              <g key={pos.id}>
                {/* Entry Price Line */}
                <line
                  x1={padLeft}
                  y1={entryY}
                  x2={chartWidth - padRight}
                  y2={entryY}
                  stroke={entryColor}
                  strokeWidth="1.25"
                  strokeDasharray="5 4"
                />
                <rect
                  x={padLeft + 6}
                  y={entryY - 17}
                  width={168}
                  height={16}
                  rx={4}
                  fill="#06080D"
                  stroke={entryColor}
                  strokeOpacity={0.65}
                />
                <text
                  x={padLeft + 12}
                  y={entryY - 6}
                  fill={entryColor}
                  fontSize="9.5"
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                >
                  ENTRY {pos.side} · ${formatPrice(pos.entryPrice, asset.decimals)}
                </text>

                {/* Take-Profit Line */}
                {tpY !== null && pos.takeProfit !== null && (
                  <>
                    <line
                      x1={padLeft}
                      y1={tpY}
                      x2={chartWidth - padRight}
                      y2={tpY}
                      stroke="#9945FF"
                      strokeWidth="1.15"
                      strokeDasharray="4 4"
                    />
                    <rect
                      x={padLeft + 182}
                      y={tpY - 16}
                      width={118}
                      height={15}
                      rx={4}
                      fill="#06080D"
                      stroke="#9945FF"
                      strokeOpacity={0.65}
                    />
                    <text
                      x={padLeft + 188}
                      y={tpY - 5.5}
                      fill="#C49BFF"
                      fontSize="9"
                      fontWeight="600"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      TP ${formatPrice(pos.takeProfit, asset.decimals)}
                    </text>
                  </>
                )}

                {/* Liquidation Price Line */}
                {liqY !== null && (
                  <>
                    <line
                      x1={padLeft}
                      y1={liqY}
                      x2={chartWidth - padRight}
                      y2={liqY}
                      stroke="#F59E0B"
                      strokeWidth="1"
                      strokeDasharray="2 4"
                    />
                    <rect
                      x={padLeft + 6}
                      y={liqY + 3}
                      width={126}
                      height={15}
                      rx={4}
                      fill="#06080D"
                      stroke="#F59E0B"
                      strokeOpacity={0.55}
                    />
                    <text
                      x={padLeft + 12}
                      y={liqY + 13}
                      fill="#FBBF24"
                      fontSize="9"
                      fontWeight="600"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      LIQ ${formatPrice(pos.liquidationPrice, asset.decimals)}
                    </text>
                  </>
                )}
              </g>
            );
          })}

          {/* Live Pyth Mark Price Tip */}
          {points.length > 0 && (
            <g>
              <circle
                cx={points[points.length - 1].x}
                cy={points[points.length - 1].y}
                r="4"
                fill="#14F195"
              />
              <circle
                cx={points[points.length - 1].x}
                cy={points[points.length - 1].y}
                r="8.5"
                fill="#14F195"
                fillOpacity="0.22"
              />
              <rect
                x={chartWidth - padRight + 4}
                y={points[points.length - 1].y - 9}
                width={padRight - 6}
                height={18}
                rx={4}
                fill="#14F195"
              />
              <text
                x={chartWidth - padRight + 8}
                y={points[points.length - 1].y + 3.5}
                fill="#06080D"
                fontSize="10"
                fontWeight="700"
                fontFamily="JetBrains Mono, monospace"
              >
                {formatPrice(asset.price, asset.decimals)}
              </text>
            </g>
          )}

          {/* Hover Crosshair */}
          {hoveredPoint && (
            <g>
              <line
                x1={hoveredPoint.x}
                y1={padTop}
                x2={hoveredPoint.x}
                y2={padTop + innerHeight}
                stroke="rgba(148,163,184,0.35)"
                strokeDasharray="2 2"
              />
              <circle
                cx={hoveredPoint.x}
                cy={hoveredPoint.y}
                r="4.5"
                fill="#FFFFFF"
                stroke="#06080D"
                strokeWidth="2"
              />
            </g>
          )}
        </svg>

        {hoveredPoint && (
          <div className="mt-1 flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
            <span>Point: ${formatPrice(hoveredPoint.price, asset.decimals)}</span>
            <span>
              {new Date(hoveredPoint.time).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
