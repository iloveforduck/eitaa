import { useEffect, useState, useMemo } from 'react';
import {
  ArrowDownRight,
  ArrowLeftRight,
  ArrowUpRight,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { triggerHaptic } from '../../utils/eitaa';
import { apiUrl } from '../../utils/api';

export interface MarketItem {
  id: string;
  symbol: string;
  name: string;
  category: 'forex' | 'gold' | 'crypto';
  price: number;
  unit: 'تومان' | 'دلار';
  change24h: number;
  spark: number[];
}

interface MarketsResponse {
  source: string;
  updatedAt: number;
  items: MarketItem[];
}

const FILTER_TABS: Array<{ id: 'all' | 'forex' | 'gold' | 'crypto'; label: string }> = [
  { id: 'all', label: 'همه' },
  { id: 'forex', label: 'ارزها' },
  { id: 'gold', label: 'طلا و سکه' },
  { id: 'crypto', label: 'رمزارز' },
];

function formatPrice(val: number): string {
  return new Intl.NumberFormat('fa-IR', {
    maximumFractionDigits: val < 200 ? 2 : 0,
  }).format(val);
}

function Sparkline({ data, positive }: { data: number[]; positive: boolean }) {
  if (data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = Math.max(0.0001, max - min);
  const w = 84;
  const h = 28;
  const points = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * w;
      const y = h - 3 - ((v - min) / span) * (h - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const stroke = positive ? '#10b981' : '#f43f5e';
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="shrink-0">
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}

function AreaChart({ data, positive }: { data: number[]; positive: boolean }) {
  if (data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = Math.max(0.0001, max - min);
  const w = 420;
  const h = 150;
  const pts = data.map((v, i) => ({
    x: (i / (data.length - 1)) * w,
    y: h - 18 - ((v - min) / span) * (h - 36),
  }));
  const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const area = `${line} L ${w} ${h} L 0 ${h} Z`;
  const color = positive ? '#10b981' : '#f43f5e';
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-36 overflow-visible">
      <defs>
        <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0.01" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#areaGrad)" />
      <path d={line} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function MarketsApp() {
  const [data, setData] = useState<MarketsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'forex' | 'gold' | 'crypto'>('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<MarketItem | null>(null);

  // Converter state
  const [convAmount, setConvAmount] = useState('100');
  const [convId, setConvId] = useState('usd');
  const [convReverse, setConvReverse] = useState(false);

  const loadMarkets = async (forceRefresh = false) => {
    setLoading(true);
    try {
      const res = await fetch(apiUrl(forceRefresh ? '/api/markets?refresh=1' : '/api/markets'));
      if (!res.ok) throw new Error('err');
      const json = (await res.json()) as MarketsResponse;
      setData(json);
    } catch {
      // keep previous data if available
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadMarkets(false);
  }, []);

  const filteredItems = useMemo(() => {
    const items = data?.items ?? [];
    return items.filter((item) => {
      if (filter !== 'all' && item.category !== filter) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        return item.name.toLowerCase().includes(q) || item.symbol.toLowerCase().includes(q);
      }
      return true;
    });
  }, [data, filter, query]);

  const usdRate = useMemo(() => {
    return data?.items.find((i) => i.id === 'usd')?.price ?? 82450;
  }, [data]);

  const convItem = useMemo(() => {
    return data?.items.find((i) => i.id === convId) ?? data?.items[0] ?? null;
  }, [data, convId]);

  const convResult = useMemo(() => {
    const num = Number(convAmount) || 0;
    if (!convItem) return 0;
    const priceInToman = convItem.unit === 'تومان' ? convItem.price : convItem.price * usdRate;
    if (convReverse) {
      return priceInToman > 0 ? num / priceInToman : 0;
    }
    return num * priceInToman;
  }, [convAmount, convItem, convReverse, usdRate]);

  const updatedLabel = useMemo(() => {
    if (!data) return '';
    try {
      return new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit' }).format(
        new Date(data.updatedAt)
      );
    } catch {
      return '';
    }
  }, [data]);

  return (
    <div className="min-h-full bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 sm:p-6">
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Header bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">بازار ارز، طلا و رمزارز</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-num">
              {data?.source === 'live-all'
                ? 'نرخ‌های زنده ارز، طلا و رمزارز'
                : data?.source === 'live-tgju'
                  ? 'ارز و طلای زنده + رمزارز مرجع'
                  : data?.source === 'live-crypto'
                    ? 'رمزارز زنده + نرخ مرجع'
                    : 'نرخ‌های مرجع'}{' '}
              · آخرین بروزرسانی {updatedLabel || '—'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="جستجو در نمادها..."
                aria-label="جستجو در بازار"
                className="w-full pr-9 pl-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              />
            </div>
            <button
              onClick={() => void loadMarkets(true)}
              aria-label="بروزرسانی قیمت‌ها"
              className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Segmented filter tabs */}
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
          {FILTER_TABS.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  triggerHaptic('select');
                  setFilter(tab.id);
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-all ${
                  active
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Market list */}
          <div className="lg:col-span-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
            {loading && !data ? (
              <div className="p-12 text-center text-sm text-slate-500">در حال دریافت نرخ‌ها...</div>
            ) : filteredItems.length === 0 ? (
              <div className="p-12 text-center text-sm text-slate-500">موردی با این جستجو پیدا نشد.</div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredItems.map((item) => {
                  const pos = item.change24h >= 0;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        triggerHaptic('light');
                        setSelected(item);
                      }}
                      className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors text-right"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm sm:text-base truncate">{item.name}</span>
                          <span className="font-mono-num text-[11px] text-slate-400">{item.symbol}</span>
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {item.category === 'forex'
                            ? 'بازار ارز'
                            : item.category === 'gold'
                              ? 'طلا و سکه'
                              : 'رمزارز'}
                        </div>
                      </div>

                      <div className="hidden sm:block">
                        <Sparkline data={item.spark} positive={pos} />
                      </div>

                      <div className="text-left shrink-0 font-num">
                        <div className="text-sm sm:text-base font-bold">
                          {formatPrice(item.price)}{' '}
                          <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                            {item.unit}
                          </span>
                        </div>
                        <div
                          className={`inline-flex items-center gap-0.5 text-xs font-medium mt-0.5 ${
                            pos ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {pos ? (
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          ) : (
                            <ArrowDownRight className="w-3.5 h-3.5" />
                          )}
                          <span dir="ltr">{Math.abs(item.change24h).toFixed(2)}%</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Instant Currency Converter */}
          <aside className="lg:col-span-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-base">مبدل سریع ارز</h3>
              <button
                onClick={() => {
                  triggerHaptic('select');
                  setConvReverse((v) => !v);
                }}
                aria-label="جابه‌جایی جهت تبدیل"
                className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs text-slate-500 dark:text-slate-400 block mb-1.5">
                  انتخاب دارایی
                </label>
                <select
                  value={convId}
                  onChange={(e) => setConvId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none"
                >
                  {(data?.items ?? []).map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.name} ({it.symbol})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs text-slate-500 dark:text-slate-400 block mb-1.5">
                  مقدار ({convReverse ? 'تومان' : convItem?.name || 'واحد'})
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  value={convAmount}
                  onChange={(e) => setConvAmount(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-base font-num font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                />
              </div>

              <div className="rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200/70 dark:border-blue-800/60 p-4">
                <div className="text-xs text-blue-700 dark:text-blue-300 mb-1">معادل تقریبی</div>
                <div className="text-xl font-bold font-num text-blue-950 dark:text-blue-50 break-words">
                  {convReverse
                    ? `${convResult.toFixed(convResult < 1 ? 5 : 2)} ${convItem?.symbol || ''}`
                    : `${formatPrice(Math.round(convResult))} تومان`}
                </div>
              </div>
            </div>
          </aside>
        </div>

        {/* Detail sheet modal */}
        {selected && (
          <div
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setSelected(null)}
          >
            <div
              className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5 animate-os-sheet"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-500 font-mono-num">{selected.symbol}</div>
                  <h3 className="text-xl font-bold mt-0.5">{selected.name}</h3>
                </div>
                <button
                  onClick={() => setSelected(null)}
                  aria-label="بستن جزئیات"
                  className="p-2 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-baseline justify-between gap-3 font-num">
                <div className="text-3xl font-bold">
                  {formatPrice(selected.price)}{' '}
                  <span className="text-sm font-normal text-slate-500">{selected.unit}</span>
                </div>
                <div
                  className={`inline-flex items-center gap-1 text-sm font-semibold ${
                    selected.change24h >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {selected.change24h >= 0 ? (
                    <ArrowUpRight className="w-4 h-4" />
                  ) : (
                    <ArrowDownRight className="w-4 h-4" />
                  )}
                  <span dir="ltr">{Math.abs(selected.change24h).toFixed(2)}%</span>
                </div>
              </div>

              <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/60 p-3">
                <AreaChart data={selected.spark} positive={selected.change24h >= 0} />
              </div>

              <div className="grid grid-cols-2 gap-3 font-num text-sm">
                <div className="rounded-xl bg-slate-100 dark:bg-slate-800/70 p-3">
                  <div className="text-xs text-slate-500 dark:text-slate-400">بالاترین دوره</div>
                  <div className="font-bold mt-0.5">{formatPrice(Math.max(...selected.spark))}</div>
                </div>
                <div className="rounded-xl bg-slate-100 dark:bg-slate-800/70 p-3">
                  <div className="text-xs text-slate-500 dark:text-slate-400">پایین‌ترین دوره</div>
                  <div className="font-bold mt-0.5">{formatPrice(Math.min(...selected.spark))}</div>
                </div>
              </div>

              <button
                onClick={() => {
                  setConvId(selected.id);
                  setSelected(null);
                }}
                className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm transition-colors"
              >
                باز کردن در مبدل ارز
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
