import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { formatCompactUsd, formatPrice } from '../data/markets';
import type { MarketAsset, MarketSymbol, TokenCategory } from '../types/trading';

interface MarketSelectorDropdownProps {
  markets: Record<MarketSymbol, MarketAsset>;
  symbols: MarketSymbol[];
  selectedSymbol: MarketSymbol;
  onSelectSymbol: (symbol: MarketSymbol) => void;
}

type FilterCategory = 'ALL' | TokenCategory;

function TokenAvatar({ asset }: { asset: MarketAsset }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (asset.iconUrl && !imgFailed) {
    return (
      <img
        src={asset.iconUrl}
        alt={asset.baseTicker}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="h-7 w-7 rounded-full object-cover border border-white/15 shrink-0 bg-[#06080D]"
      />
    );
  }

  return (
    <div
      className="flex h-7 w-7 items-center justify-center rounded-full border border-white/15 text-[10px] font-mono font-bold text-white shrink-0"
      style={{
        background: `linear-gradient(135deg, ${asset.color}44, rgba(13,17,26,0.95))`,
      }}
    >
      {asset.baseTicker.slice(0, 3)}
    </div>
  );
}

export function MarketSelectorDropdown({
  markets,
  symbols,
  selectedSymbol,
  onSelectSymbol,
}: MarketSelectorDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<FilterCategory>('ALL');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const activeAsset = markets[selectedSymbol] ?? markets[symbols[0]];
  const isPos = activeAsset.change24h >= 0;

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => searchInputRef.current?.focus(), 40);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    const onMouseDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onMouseDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onMouseDown);
    };
  }, [isOpen]);

  const filteredTokens = useMemo(() => {
    const q = search.trim().toLowerCase();
    return symbols
      .map((s) => markets[s])
      .filter((asset) => {
        if (categoryFilter !== 'ALL' && asset.category !== categoryFilter) {
          return false;
        }
        if (!q) return true;
        return (
          asset.baseTicker.toLowerCase().includes(q) ||
          asset.perpSymbol.toLowerCase().includes(q) ||
          asset.name.toLowerCase().includes(q)
        );
      });
  }, [symbols, markets, categoryFilter, search]);

  return (
    <div ref={containerRef} className="relative">
      {/* Perps Header Bar with Market Selector Dropdown Trigger */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-[#0D111A] p-3 sm:px-4">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          className="min-h-[44px] flex items-center gap-3 rounded-xl border border-white/[0.1] bg-[#06080D] px-3.5 py-2 hover:border-[#14F195]/50 active:scale-[0.99] transition-all max-w-full"
        >
          <TokenAvatar asset={activeAsset} />

          <div className="flex items-center gap-2.5 min-w-0">
            <div className="text-left">
              <div className="flex items-center gap-1.5">
                <span className="text-sm sm:text-base font-bold text-white whitespace-nowrap">
                  {activeAsset.perpSymbol}
                </span>
                <span className="text-[11px] text-slate-400 hidden sm:inline truncate max-w-[110px]">
                  {activeAsset.name}
                </span>
              </div>
            </div>

            <span className="font-mono text-sm sm:text-base font-bold text-white tabular-nums whitespace-nowrap">
              ${formatPrice(activeAsset.price, activeAsset.decimals)}
            </span>

            <span
              className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums whitespace-nowrap ${
                isPos
                  ? 'bg-[#14F195]/14 text-[#14F195]'
                  : 'bg-[#FF3B69]/14 text-[#FF3B69]'
              }`}
            >
              {isPos ? '+' : ''}
              {activeAsset.change24h.toFixed(2)}%
            </span>

            <ChevronDown
              className={`h-4 w-4 text-slate-400 transition-transform shrink-0 ${
                isOpen ? 'rotate-180 text-[#14F195]' : ''
              }`}
            />
          </div>
        </button>

        {/* Compact Institutional Metrics Strip (Desktop) */}
        <div className="hidden lg:flex items-center gap-6 text-xs font-mono tabular-nums pr-2">
          <div>
            <span className="block text-[10px] font-sans text-slate-400">
              24h Volume
            </span>
            <span className="font-semibold text-slate-200">
              {formatCompactUsd(activeAsset.volume24hUsd)}
            </span>
          </div>
          <div>
            <span className="block text-[10px] font-sans text-slate-400">
              1h Funding
            </span>
            <span className="font-semibold text-[#14F195]">
              +{activeAsset.fundingRate.toFixed(4)}%
            </span>
          </div>
          <div>
            <span className="block text-[10px] font-sans text-slate-400">
              Max Leverage
            </span>
            <span className="font-semibold text-white">50x</span>
          </div>
          <div>
            <span className="block text-[10px] font-sans text-slate-400">
              Markets Available
            </span>
            <span className="font-semibold text-[#9945FF]">
              {symbols.length} Solana Pairs
            </span>
          </div>
        </div>
      </div>

      {/* Searchable 100+ Solana Memecoin Popover / Modal */}
      {isOpen && (
        <div
          className="fixed inset-x-3 top-20 z-50 sm:absolute sm:inset-x-auto sm:left-0 sm:top-full sm:mt-2 sm:w-[540px] max-w-[calc(100vw-24px)] rounded-2xl border border-white/12 bg-[#0D111A] shadow-[0_24px_60px_rgba(0,0,0,0.85)] overflow-hidden"
          role="dialog"
          aria-label="Select Solana Perpetual Market"
        >
          {/* Fast Search Bar */}
          <div className="flex items-center gap-2 border-b border-white/[0.07] bg-[#06080D] px-3.5 py-3">
            <Search className="h-4 w-4 text-slate-400 shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search 100+ Solana tokens..."
              className="w-full bg-transparent text-sm text-white outline-none placeholder:text-slate-500"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="p-1 text-slate-400 hover:text-white"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="sm:hidden ml-1 rounded-lg border border-white/10 px-2 py-1 text-xs text-slate-300"
            >
              Close
            </button>
          </div>

          {/* Category Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar border-b border-white/[0.07] px-3 py-2.5 bg-[#0A0E15]">
            {(
              [
                { id: 'ALL', label: `All (${symbols.length})` },
                { id: 'TRENDING_MEMES', label: 'Trending Memes' },
                { id: 'AI_MEMES', label: 'AI Memes' },
                { id: 'SOLANA_MAJORS', label: 'Solana Majors' },
              ] as const
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`min-h-[32px] rounded-full px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  categoryFilter === cat.id
                    ? 'bg-[#14F195] text-[#06080D]'
                    : 'bg-white/[0.04] text-slate-400 hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* Column Headers */}
          <div className="grid grid-cols-12 px-4 py-2 text-[11px] font-medium text-slate-500 border-b border-white/[0.05]">
            <span className="col-span-6">Market</span>
            <span className="col-span-3 text-right">Price</span>
            <span className="col-span-3 text-right">24h</span>
          </div>

          {/* Scrollable Token List */}
          <div className="max-h-[55vh] sm:max-h-[360px] overflow-y-auto divide-y divide-white/[0.04]">
            {filteredTokens.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-slate-400">
                No Solana tokens match "{search}".
              </div>
            ) : (
              filteredTokens.map((asset) => {
                const selected = asset.symbol === selectedSymbol;
                const pos = asset.change24h >= 0;

                return (
                  <button
                    key={asset.symbol}
                    type="button"
                    onClick={() => {
                      onSelectSymbol(asset.symbol);
                      setIsOpen(false);
                    }}
                    className={`w-full grid grid-cols-12 items-center px-4 py-2.5 text-left transition-colors hover:bg-white/[0.04] ${
                      selected ? 'bg-[#14F195]/10' : ''
                    }`}
                  >
                    <div className="col-span-6 flex items-center gap-2.5 min-w-0 pr-2">
                      <TokenAvatar asset={asset} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs sm:text-sm font-bold text-white truncate">
                            {asset.perpSymbol}
                          </span>
                          {selected && (
                            <span className="h-1.5 w-1.5 rounded-full bg-[#14F195] shrink-0" />
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {asset.name} · {formatCompactUsd(asset.volume24hUsd)} vol
                        </div>
                      </div>
                    </div>

                    <div className="col-span-3 text-right font-mono text-xs font-semibold text-slate-100 tabular-nums">
                      ${formatPrice(asset.price, asset.decimals)}
                    </div>

                    <div className="col-span-3 text-right">
                      <span
                        className={`inline-block rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                          pos
                            ? 'bg-[#14F195]/12 text-[#14F195]'
                            : 'bg-[#FF3B69]/12 text-[#FF3B69]'
                        }`}
                      >
                        {pos ? '+' : ''}
                        {asset.change24h.toFixed(2)}%
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
