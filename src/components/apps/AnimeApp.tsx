import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bookmark,
  Check,
  Film,
  Layers,
  Loader2,
  Play,
  RefreshCw,
  Search,
  Star,
  Subtitles,
  X,
} from 'lucide-react';
import type {
  AnimeLibraryDetail,
  AnimeLibraryEpisode,
  AnimeLibrarySeason,
  AnimeLibraryStats,
  AnimeLibrarySummary,
} from '../../../server/animeLibraryService';
import type { AnimeSeries } from '../../data/content';
import { apiUrl } from '../../utils/api';
import { triggerHaptic } from '../../utils/eitaa';
import { AnimeVideoPlayer } from './AnimeVideoPlayer';

const WATCHED_KEY = 'eitaaos_anime_lib_watched_v1';
const SAVED_KEY = 'eitaaos_anime_lib_saved_v1';

interface LibraryPageResponse {
  stats: AnimeLibraryStats;
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
  items: AnimeLibrarySummary[];
}

function episodeWatchKey(seasonSlug: string, epNum: number): string {
  return `${seasonSlug}:${epNum}`;
}

function formatEpisodeLabel(epNumber: number, rawTitle?: string): string {
  const title = (rawTitle || '').trim();
  if (!title) return `قسمت ${epNumber}`;
  const normalized = title.replace(/\s+/g, ' ');
  if (
    normalized === `قسمت ${epNumber}` ||
    normalized === `Episode ${epNumber}` ||
    normalized.startsWith(`قسمت ${epNumber} `) ||
    normalized.startsWith(`قسمت ${epNumber}:`) ||
    normalized.startsWith(`قسمت ${epNumber}-`)
  ) {
    return title;
  }
  return `قسمت ${epNumber}: ${title}`;
}

export function AnimeApp({ extraAnime = [] }: { extraAnime?: AnimeSeries[] } = {}) {
  const [stats, setStats] = useState<AnimeLibraryStats | null>(null);
  const [items, setItems] = useState<AnimeLibrarySummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [filterMode, setFilterMode] = useState<'all' | 'multi' | 'saved'>('all');

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<AnimeLibraryDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [activeSeasonSlug, setActiveSeasonSlug] = useState<string>('');

  const [playerState, setPlayerState] = useState<{
    anime: AnimeLibraryDetail;
    season: AnimeLibrarySeason;
    episode: AnimeLibraryEpisode;
  } | null>(null);

  const [savedIds, setSavedIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(SAVED_KEY) || '[]');
    } catch {
      return [];
    }
  });
  const [watched, setWatched] = useState<Record<string, string[]>>(() => {
    try {
      return JSON.parse(localStorage.getItem(WATCHED_KEY) || '{}');
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify(savedIds));
      localStorage.setItem(WATCHED_KEY, JSON.stringify(watched));
    } catch {
      // ignore
    }
  }, [savedIds, watched]);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(query.trim()), 260);
    return () => window.clearTimeout(t);
  }, [query]);

  const fetchLibrary = useCallback(
    async (opts: { nextPage?: number; append?: boolean; forceRefresh?: boolean } = {}) => {
      const targetPage = opts.nextPage ?? 1;
      if (opts.append) setLoadingMore(true);
      else if (opts.forceRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        const qs = new URLSearchParams();
        qs.set('page', String(targetPage));
        qs.set('limit', '24');
        if (debouncedQuery) qs.set('q', debouncedQuery);
        if (category !== 'all') qs.set('category', category);
        if (filterMode === 'multi') qs.set('multi', '1');
        if (opts.forceRefresh) qs.set('refresh', '1');

        const res = await fetch(apiUrl(`/api/anime/library?${qs.toString()}`));
        if (!res.ok) throw new Error('err');
        const json = (await res.json()) as LibraryPageResponse;

        setStats(json.stats);
        setTotal(json.total);
        setPage(json.page);
        setHasMore(json.hasMore);
        setItems((prev) => (opts.append ? [...prev, ...json.items] : json.items));
      } catch {
        setError('دریافت فهرست کتابخانه انیمه ناموفق بود.');
      } finally {
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    },
    [debouncedQuery, category, filterMode]
  );

  useEffect(() => {
    void fetchLibrary({ nextPage: 1, append: false });
  }, [fetchLibrary]);

  const openAnime = async (id: string) => {
    triggerHaptic('light');
    setSelectedId(id);
    setDetail(null);
    setDetailLoading(true);
    try {
      const res = await fetch(apiUrl(`/api/anime/library/${encodeURIComponent(id)}`));
      if (!res.ok) throw new Error('err');
      const json = (await res.json()) as { anime: AnimeLibraryDetail };
      setDetail(json.anime);
      setActiveSeasonSlug(json.anime.seasons[0]?.slug || '');
    } catch {
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const toggleSave = (id: string) => {
    triggerHaptic('light');
    setSavedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleWatched = (animeId: string, seasonSlug: string, epNum: number) => {
    triggerHaptic('success');
    const key = episodeWatchKey(seasonSlug, epNum);
    setWatched((prev) => {
      const list = prev[animeId] || [];
      const next = list.includes(key) ? list.filter((x) => x !== key) : [...list, key];
      return { ...prev, [animeId]: next };
    });
  };

  const visibleItems = useMemo(() => {
    if (filterMode === 'saved') {
      return items.filter((a) => savedIds.includes(a.id));
    }
    return items;
  }, [filterMode, items, savedIds]);

  const activeSeason = useMemo(() => {
    if (!detail) return null;
    return detail.seasons.find((s) => s.slug === activeSeasonSlug) || detail.seasons[0] || null;
  }, [detail, activeSeasonSlug]);

  const featured = useMemo(() => {
    return items.find((a) => a.poster && a.seasonCount > 1) || items.find((a) => a.poster) || null;
  }, [items]);

  return (
    <div className="min-h-full bg-[radial-gradient(ellipse_at_top_right,_rgba(245,158,11,0.12),_transparent_45%),radial-gradient(ellipse_at_bottom_left,_rgba(56,189,248,0.08),_transparent_48%),#060913] text-slate-50 p-4 sm:p-6">
      <div className="max-w-6xl mx-auto space-y-5 pb-8 animate-calm-fade">
        {/* Library Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-2xl font-black tracking-tight">کتابخانه انیمه</h2>
              {stats && (
                <span
                  className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                    stats.spCount > 0
                      ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                      : 'bg-amber-500/15 border-amber-400/30 text-amber-200'
                  }`}
                >
                  {stats.localSpCount > 0
                    ? `SP فعال (محلی: ${stats.localSpCount})`
                    : stats.spCount > 0
                      ? `SP فعال (${stats.spCount})`
                      : 'SP آماده تکمیل در پنل مدیریت'}
                </span>
              )}
            </div>
            <p className="text-xs text-white/55 mt-1 font-num">
              {stats
                ? `${stats.totalAnime.toLocaleString('fa-IR')} انیمه · ${stats.totalSeasons.toLocaleString('fa-IR')} فصل · ${stats.totalEpisodes.toLocaleString('fa-IR')} قسمت`
                : 'در حال اتصال به کتابخانه...'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void fetchLibrary({ nextPage: 1, append: false, forceRefresh: true })}
            disabled={refreshing}
            className="px-3.5 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/12 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>بروزرسانی کتابخانه</span>
          </button>
        </div>

        {/* Featured Hero */}
        {featured && !debouncedQuery && category === 'all' && filterMode === 'all' && (
          <div className="relative rounded-[28px] overflow-hidden min-h-[210px] sm:min-h-[250px] flex items-end border border-white/12 shadow-[0_24px_60px_rgba(0,0,0,0.45)]">
            {featured.poster && (
              <img
                src={featured.poster}
                alt={featured.title}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-l from-slate-950/95 via-slate-950/70 to-slate-950/20" />
            <div className="relative p-5 sm:p-7 max-w-xl space-y-2.5">
              <div className="inline-flex items-center gap-2 text-[11px] text-amber-300 font-semibold font-num">
                <span>منتخب کتابخانه</span>
                <span>·</span>
                <span>{featured.seasonCount} فصل</span>
                <span>·</span>
                <span>{featured.episodeCount} قسمت</span>
              </div>
              <h3 className="text-2xl sm:text-3xl font-black tracking-tight">{featured.title}</h3>
              <p className="text-xs sm:text-sm text-white/75 line-clamp-2 leading-relaxed">
                {featured.description ||
                  'فصل‌بندی کامل قسمت‌ها، زیرنویس فارسی و پخش با کیفیت‌های ۳۲۰ و ۷۲۰ آماده است.'}
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void openAnime(featured.id)}
                  className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs inline-flex items-center gap-2 transition-colors shadow-lg"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>فصل‌ها و پخش</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Toolbar: Search + Quick Filters */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'all', label: 'همه انیمه‌ها' },
                { id: 'multi', label: 'چندفصلی' },
                { id: 'saved', label: `نشان‌شده (${savedIds.length})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilterMode(t.id)}
                className={`px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap shrink-0 border transition-all ${
                  filterMode === t.id
                    ? 'bg-white text-slate-950 border-white'
                    : 'bg-white/[0.05] text-white/70 border-white/10 hover:bg-white/[0.1]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="relative sm:w-72">
            <Search className="w-4 h-4 text-white/40 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="جستجو در نام یا ژانر انیمه..."
              aria-label="جستجوی انیمه"
              className="w-full pr-9 pl-3 py-2.5 rounded-2xl bg-white/[0.06] border border-white/12 text-sm focus:outline-none focus:border-amber-400/50"
            />
          </div>
        </div>

        {/* Dynamic Categories from SP.json */}
        {stats && stats.categories.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setCategory('all')}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                category === 'all'
                  ? 'bg-amber-400/20 border-amber-300/45 text-amber-200'
                  : 'bg-white/[0.04] border-white/10 text-white/65 hover:text-white'
              }`}
            >
              همه دسته‌ها
            </button>
            {stats.categories.map((cat) => (
              <button
                key={cat.name}
                type="button"
                onClick={() => setCategory(cat.name)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold whitespace-nowrap shrink-0 border transition-colors font-num ${
                  category === cat.name
                    ? 'bg-amber-400/20 border-amber-300/45 text-amber-200'
                    : 'bg-white/[0.04] border-white/10 text-white/65 hover:text-white'
                }`}
              >
                {cat.name} ({cat.count})
              </button>
            ))}
          </div>
        )}

        {/* Admin Custom Extras (if present) */}
        {extraAnime.length > 0 && !debouncedQuery && filterMode === 'all' && category === 'all' && (
          <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5 text-xs text-white/70">
            {extraAnime.length} انیمه سفارشی مدیریت نیز در سیستم ثبت است.
          </div>
        )}

        {error && (
          <div className="rounded-2xl bg-rose-500/15 border border-rose-400/30 p-4 text-xs text-rose-200">
            {error}
          </div>
        )}

        {/* Poster Grid */}
        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="rounded-2xl bg-white/[0.04] border border-white/[0.06] overflow-hidden animate-pulse">
                <div className="aspect-[16/10] bg-white/[0.06]" />
                <div className="p-3 space-y-2">
                  <div className="h-3.5 bg-white/10 rounded w-3/4" />
                  <div className="h-3 bg-white/[0.06] rounded w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="rounded-3xl bg-white/[0.04] border border-white/10 p-12 text-center space-y-2">
            <Film className="w-8 h-8 text-white/30 mx-auto" />
            <div className="text-sm font-semibold text-white/75">موردی با این فیلتر پیدا نشد.</div>
            <div className="text-xs text-white/45">جستجو را تغییر دهید یا فیلترها را ریست کنید.</div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
              {visibleItems.map((anime) => {
                const isSaved = savedIds.includes(anime.id);
                const watchedCount = (watched[anime.id] || []).length;
                return (
                  <article
                    key={anime.id}
                    className="group rounded-[22px] bg-white/[0.045] hover:bg-white/[0.075] border border-white/10 hover:border-amber-400/35 overflow-hidden flex flex-col transition-all duration-200"
                  >
                    <button
                      type="button"
                      onClick={() => void openAnime(anime.id)}
                      className="relative aspect-[16/10] w-full overflow-hidden bg-slate-900 text-right"
                    >
                      {anime.poster ? (
                        <img
                          src={anime.poster}
                          alt={anime.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-indigo-900 via-slate-900 to-amber-900/50 p-3 flex flex-col justify-end">
                          <Film className="w-7 h-7 text-white/35 mb-2" />
                          <span className="text-sm font-bold line-clamp-2">{anime.title}</span>
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/20 to-transparent" />
                      <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-full bg-black/65 backdrop-blur-md text-[10px] font-bold font-num text-amber-300 inline-flex items-center gap-1">
                          <Layers className="w-2.5 h-2.5" />
                          {anime.seasonCount} فصل
                        </span>
                      </div>
                      <div className="absolute bottom-2.5 inset-x-2.5 flex items-center justify-between text-[11px] font-num">
                        {anime.rating ? (
                          <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                            <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                            {anime.rating}
                          </span>
                        ) : (
                          <span className="text-white/65">{anime.year || 'انیمه'}</span>
                        )}
                        <span className="text-white/80">
                          {watchedCount > 0 ? `${watchedCount}/` : ''}
                          {anime.episodeCount} قسمت
                        </span>
                      </div>
                    </button>

                    <div className="p-3 flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => void openAnime(anime.id)}
                        className="text-right min-w-0 flex-1"
                      >
                        <h3 className="font-bold text-xs sm:text-sm line-clamp-1">{anime.title}</h3>
                        <p className="text-[11px] text-white/50 mt-0.5 line-clamp-1">
                          {anime.categories.length > 0
                            ? anime.categories.slice(0, 2).join(' · ')
                            : anime.status || 'دارای زیرنویس فارسی'}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSave(anime.id)}
                        aria-label={isSaved ? 'حذف نشان' : 'نشان کردن'}
                        className="p-1.5 rounded-lg hover:bg-white/10 shrink-0"
                      >
                        <Bookmark
                          className={`w-4 h-4 ${isSaved ? 'fill-amber-400 text-amber-400' : 'text-white/45'}`}
                        />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            {hasMore && filterMode !== 'saved' && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() => void fetchLibrary({ nextPage: page + 1, append: true })}
                  className="px-6 py-3 rounded-2xl bg-white/10 hover:bg-white/18 border border-white/15 text-xs font-bold inline-flex items-center gap-2 transition-colors"
                >
                  {loadingMore && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    نمایش بیشتر ({items.length.toLocaleString('fa-IR')} از {total.toLocaleString('fa-IR')})
                  </span>
                </button>
              </div>
            )}
          </>
        )}

        {/* Detail & Seasons Modal */}
        {selectedId &&
          createPortal(
            <div
              className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
              onClick={() => setSelectedId(null)}
            >
            <div
              role="dialog"
              aria-label="جزئیات انیمه"
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden rounded-t-[30px] sm:rounded-[30px] bg-[#0a0f1d] border border-white/15 text-white animate-os-sheet shadow-[0_30px_90px_rgba(0,0,0,0.7)]"
            >
              {/* Modal Top Bar (always visible) */}
              <div className="shrink-0 flex items-center justify-between gap-3 px-5 py-3.5 border-b border-white/10 bg-[#0d1324]/95">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white/90 truncate">
                    {detail ? detail.title : 'جزئیات انیمه'}
                  </div>
                  {detail && (
                    <div className="text-[11px] text-amber-300/90 font-num mt-0.5">
                      {detail.seasonCount} فصل · {detail.episodeCount} قسمت
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  aria-label="بستن جزئیات انیمه"
                  className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto os-scroll">
                {detailLoading ? (
                  <div className="p-16 flex flex-col items-center justify-center gap-3 text-xs text-white/60">
                    <Loader2 className="w-6 h-6 animate-spin text-amber-400" />
                    <span>در حال بارگذاری فصل‌ها و قسمت‌ها...</span>
                  </div>
                ) : !detail ? (
                  <div className="p-12 text-center text-sm text-rose-300">
                    اطلاعات این انیمه دریافت نشد.
                  </div>
                ) : (
                  <div className="space-y-5 pb-6">
                    {/* Detail Header Banner */}
                    <div className="relative p-5 sm:p-6 flex flex-col sm:flex-row gap-5 overflow-hidden border-b border-white/10">
                      {detail.poster && (
                        <div className="w-full sm:w-52 aspect-[16/10] rounded-2xl overflow-hidden shrink-0 border border-white/15 shadow-xl bg-slate-900">
                          <img
                            src={detail.poster}
                            alt={detail.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                      <div className="space-y-2.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-num">
                          <span className="px-2.5 py-0.5 rounded-full bg-amber-400/20 text-amber-200 font-bold">
                            {detail.seasonCount} فصل · {detail.episodeCount} قسمت
                          </span>
                        {detail.year && <span className="text-white/60">{detail.year}</span>}
                        {detail.status && <span className="text-emerald-300">{detail.status}</span>}
                        {detail.rating && (
                          <span className="inline-flex items-center gap-1 text-amber-300 font-bold">
                            <Star className="w-3.5 h-3.5 fill-amber-400" />
                            {detail.rating}
                          </span>
                        )}
                      </div>
                      <h3 className="text-2xl font-black tracking-tight">{detail.title}</h3>
                      {detail.categories.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {detail.categories.map((cat) => (
                            <span
                              key={cat}
                              className="px-2.5 py-0.5 rounded-lg bg-white/10 text-[11px] text-white/80"
                            >
                              {cat}
                            </span>
                          ))}
                        </div>
                      )}
                      <p className="text-xs sm:text-sm text-white/75 leading-7">
                        {detail.description ||
                          'توضیحات این انیمه هنوز در فایل SP.json ثبت نشده است؛ به‌محض تکمیل فایل SP.json به‌صورت خودکار اینجا نمایش داده می‌شود.'}
                      </p>
                    </div>
                  </div>

                  {/* Season Tabs (Properly Sorted) */}
                  <div className="px-5 sm:px-6 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-white/60">فصل‌ها</h4>
                      <span className="text-[11px] text-white/40 font-num">
                        مرتب‌شده بر اساس شماره فصل
                      </span>
                    </div>
                    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                      {detail.seasons.map((s) => {
                        const active = s.slug === activeSeason?.slug;
                        return (
                          <button
                            key={s.slug}
                            type="button"
                            onClick={() => setActiveSeasonSlug(s.slug)}
                            className={`px-3.5 py-2 rounded-2xl text-xs font-bold whitespace-nowrap shrink-0 border transition-all text-right ${
                              active
                                ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-sm'
                                : 'bg-white/[0.06] text-white/75 border-white/10 hover:bg-white/[0.12]'
                            }`}
                          >
                            <span>فصل {s.seasonNumber}</span>
                            <span className="opacity-75 font-num mr-1.5">({s.episodeCount})</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Active Season Episode List */}
                    {activeSeason && (
                      <div className="space-y-2.5 pt-1">
                        <div className="flex items-center justify-between px-1">
                          <div className="text-sm font-extrabold">{activeSeason.title}</div>
                          {activeSeason.year && (
                            <span className="text-xs text-white/45 font-num">{activeSeason.year}</span>
                          )}
                        </div>
                        <div className="divide-y divide-white/[0.08] rounded-2xl bg-white/[0.04] border border-white/10 overflow-hidden max-h-[340px] overflow-y-auto os-scroll">
                          {activeSeason.episodes.map((ep) => {
                            const done = (watched[detail.id] || []).includes(
                              episodeWatchKey(activeSeason.slug, ep.number)
                            );
                            return (
                              <div key={ep.number} className="p-3 flex items-center justify-between gap-3">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPlayerState({
                                      anime: detail,
                                      season: activeSeason,
                                      episode: ep,
                                    })
                                  }
                                  className="flex-1 min-w-0 flex items-center gap-3 text-right group"
                                >
                                  <div className="relative w-16 h-10 rounded-lg overflow-hidden bg-slate-800 shrink-0">
                                    {ep.poster ? (
                                      <img
                                        src={ep.poster}
                                        alt={ep.title}
                                        loading="lazy"
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                      />
                                    ) : (
                                      <div className="w-full h-full flex items-center justify-center text-[11px] font-num text-white/50">
                                        {ep.number}
                                      </div>
                                    )}
                                    <div className="absolute inset-0 bg-black/35 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                      <Play className="w-4 h-4 fill-white text-white" />
                                    </div>
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <div className="text-xs sm:text-sm font-bold truncate flex items-center gap-2">
                                      <span className="truncate">
                                        {formatEpisodeLabel(ep.number, ep.title)}
                                      </span>
                                      {ep.subtitleFa && (
                                        <Subtitles
                                          className="w-3.5 h-3.5 text-sky-300 shrink-0"
                                          aria-label="دارای زیرنویس فارسی"
                                        />
                                      )}
                                    </div>
                                    {ep.description && (
                                      <p className="text-[11px] text-white/55 line-clamp-1 mt-0.5">
                                        {ep.description}
                                      </p>
                                    )}
                                  </div>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => toggleWatched(detail.id, activeSeason.slug, ep.number)}
                                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold shrink-0 inline-flex items-center gap-1 transition-colors ${
                                    done
                                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                                      : 'bg-white/10 text-white/70 hover:bg-white/20'
                                  }`}
                                >
                                  <Check className="w-3 h-3" />
                                  <span>{done ? 'دیده‌شده' : 'ثبت'}</span>
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                  </div>
                )}
              </div>
            </div>
          </div>,
            document.body
          )}

        {/* Built-in Video Player Modal */}
        {playerState && (
          <AnimeVideoPlayer
            anime={playerState.anime}
            season={playerState.season}
            episode={playerState.episode}
            isWatched={(watched[playerState.anime.id] || []).includes(
              episodeWatchKey(playerState.season.slug, playerState.episode.number)
            )}
            onClose={() => setPlayerState(null)}
            onMarkWatched={(sSlug, epNum) =>
              toggleWatched(playerState.anime.id, sSlug, epNum)
            }
            onSelectEpisode={(ep) =>
              setPlayerState({
                anime: playerState.anime,
                season: playerState.season,
                episode: ep,
              })
            }
          />
        )}
      </div>
    </div>
  );
}
