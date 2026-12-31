import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Download,
  Film,
  Loader2,
  Plus,
  Search,
  Trash2,
  Upload,
  Save,
} from 'lucide-react';
import type { SpAnimeEntry, SpEpisodeEntry } from '../../../server/animeSpStore';
import { apiUrl } from '../../utils/api';

interface Props {
  token: string;
  flash: (text: string, type?: 'ok' | 'err') => void;
}

interface LibraryHit {
  id: string;
  title: string;
  seasonCount: number;
  episodeCount: number;
  hasSpMeta: boolean;
  spSource?: 'local' | 'remote' | 'merged' | 'none';
}

export function AdminAnimeSpEditor({ token, flash }: Props) {
  const [spMap, setSpMap] = useState<Record<string, SpAnimeEntry>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<LibraryHit[]>([]);
  const [searching, setSearching] = useState(false);

  // Selected anime metadata draft
  const [animeId, setAnimeId] = useState('');
  const [title, setTitle] = useState('');
  const [poster, setPoster] = useState('');
  const [categoriesText, setCategoriesText] = useState('');
  const [status, setStatus] = useState('در حال پخش');
  const [year, setYear] = useState('');
  const [rating, setRating] = useState('');
  const [description, setDescription] = useState('');
  const [episodes, setEpisodes] = useState<Record<string, SpEpisodeEntry>>({});

  // Episode editor row
  const [epSeasonSlug, setEpSeasonSlug] = useState('season-1');
  const [epNumber, setEpNumber] = useState('1');
  const [epTitle, setEpTitle] = useState('');
  const [epDesc, setEpDesc] = useState('');
  const [epStream, setEpStream] = useState('');
  const [epStream320, setEpStream320] = useState('');
  const [epStream720, setEpStream720] = useState('');
  const [epSubFa, setEpSubFa] = useState('');

  const fileRef = useRef<HTMLInputElement | null>(null);

  const loadSp = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(apiUrl('/api/admin/anime/sp'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('err');
      const data = await res.json();
      setSpMap(data.anime || {});
    } catch {
      flash('خطا در دریافت داده‌های SP محلی', 'err');
    } finally {
      setLoading(false);
    }
  }, [token, flash]);

  useEffect(() => {
    void loadSp();
  }, [loadSp]);

  const selectAnime = (id: string, fallbackTitle = '') => {
    const existing = spMap[id];
    setAnimeId(id);
    setTitle(existing?.title || fallbackTitle);
    setPoster(existing?.poster || '');
    setCategoriesText((existing?.categories || []).join('، '));
    setStatus(existing?.status || '');
    setYear(existing?.year ? String(existing.year) : '');
    setRating(existing?.rating ? String(existing.rating) : '');
    setDescription(existing?.description || existing?.synopsis || '');
    setEpisodes(existing?.episodes ? { ...existing.episodes } : {});
  };

  const handleSearch = async () => {
    const q = searchQuery.trim();
    if (!q) return;
    setSearching(true);
    try {
      const res = await fetch(apiUrl(`/api/anime/library?q=${encodeURIComponent(q)}&limit=8`));
      const data = await res.json();
      setSearchResults(data.items || []);
    } catch {
      flash('جستجو در کتابخانه ناموفق بود', 'err');
    } finally {
      setSearching(false);
    }
  };

  const addOrUpdateEpisode = () => {
    const slug = epSeasonSlug.trim().replace(/[^a-zA-Z0-9_-]/g, '') || 'season-1';
    const num = Math.max(1, Math.round(Number(epNumber) || 1));
    const key = `${slug}:${num}`;
    const nextEp: SpEpisodeEntry = {
      ...(epTitle.trim() ? { title: epTitle.trim() } : {}),
      ...(epDesc.trim() ? { description: epDesc.trim() } : {}),
      ...(epStream.trim() ? { streamUrl: epStream.trim() } : {}),
      ...(epStream320.trim() ? { streamUrl320: epStream320.trim() } : {}),
      ...(epStream720.trim() ? { streamUrl720: epStream720.trim() } : {}),
      ...(epSubFa.trim() ? { subtitleFa: epSubFa.trim() } : {}),
    };
    if (Object.keys(nextEp).length === 0) {
      flash('حداقل عنوان، توضیحات یا یک لینک HTTPS برای قسمت وارد کنید.', 'err');
      return;
    }
    setEpisodes((prev) => ({ ...prev, [key]: nextEp }));
    setEpTitle('');
    setEpDesc('');
    setEpStream('');
    setEpStream320('');
    setEpStream720('');
    setEpSubFa('');
    setEpNumber(String(num + 1));
    flash(`قسمت ${key} به پیش‌نویس اضافه شد. دکمه ذخیره SP را بزنید.`);
  };

  const handleSave = async () => {
    const cleanId = animeId.trim();
    if (!cleanId) {
      flash('شناسه انیمه (مثلاً ovk8f یا شناسه دلخواه انگلیسی) را وارد کنید.', 'err');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: title.trim() || undefined,
        poster: poster.trim() || undefined,
        categories: categoriesText
          .split(/[،,|]/)
          .map((s) => s.trim())
          .filter(Boolean),
        status: status.trim() || undefined,
        year: year.trim() ? Number(year) : undefined,
        rating: rating.trim() ? Number(rating) : undefined,
        description: description.trim() || undefined,
        episodes,
      };
      const res = await fetch(apiUrl(`/api/admin/anime/sp/${encodeURIComponent(cleanId)}`), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        flash(data.error || 'خطا در ذخیره SP', 'err');
        return;
      }
      setSpMap((prev) => ({ ...prev, [cleanId]: data.entry }));
      flash(`متادیتای «${cleanId}» ذخیره و فوراً در کتابخانه انیمه اعمال شد.`);
    } catch {
      flash('ارتباط با سرور برقرار نشد.', 'err');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const res = await fetch(apiUrl(`/api/admin/anime/sp/${encodeURIComponent(id)}`), {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        flash('حذف رکورد ناموفق بود.', 'err');
        return;
      }
      setSpMap((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      if (animeId === id) {
        setAnimeId('');
        setTitle('');
        setPoster('');
        setDescription('');
        setCategoriesText('');
        setEpisodes({});
      }
      flash(`رکورد SP محلی «${id}» حذف شد.`);
    } catch {
      flash('خطا در حذف رکورد.', 'err');
    }
  };

  const handleExport = async () => {
    try {
      const res = await fetch(apiUrl('/api/admin/anime/sp/export'), {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('err');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'SP.json';
      a.click();
      URL.revokeObjectURL(url);
      flash('فایل SP.json دانلود شد.');
    } catch {
      flash('دانلود فایل SP.json ناموفق بود.', 'err');
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await fetch(apiUrl('/api/admin/anime/sp/import'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ mode: 'merge', data: parsed }),
      });
      const data = await res.json();
      if (!res.ok) {
        flash(data.error || 'ورود فایل SP ناموفق بود.', 'err');
        return;
      }
      await loadSp();
      flash(`${data.importedCount} انیمه از فایل SP.json وارد و ادغام شد.`);
    } catch {
      flash('فایل JSON انتخاب‌شده معتبر نیست.', 'err');
    }
  };

  const savedEntries = Object.entries(spMap);

  return (
    <div className="rounded-2xl bg-slate-900 border border-white/10 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 font-bold text-sm">
            <Film className="w-4 h-4 text-amber-400" />
            <span>مدیریت SP.json و لینک استریم اختصاصی (320p / 720p / HLS)</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            پوستر، توضیحات، دسته‌بندی‌ها و لینک‌های مستقیم HTTPS خودتان را روی کتابخانه اعمال کنید و هر زمان فایل SP.json را خروجی بگیرید.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={handleImportFile}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>ورود SP.json</span>
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="px-3 py-1.5 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 text-amber-200 border border-amber-400/30 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>دانلود SP.json</span>
          </button>
        </div>
      </div>

      {/* Search existing library */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void handleSearch()}
            placeholder="جستجو در کتابخانه (مثلاً دراگون بال یا ناروتو)..."
            className="w-full pr-9 pl-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs"
          />
        </div>
        <button
          type="button"
          onClick={() => void handleSearch()}
          disabled={searching}
          className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
        >
          {searching && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          <span>جستجو</span>
        </button>
      </div>

      {searchResults.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {searchResults.map((hit) => (
            <button
              key={hit.id}
              type="button"
              onClick={() => selectAnime(hit.id, hit.title)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-white/10 text-[11px] flex items-center gap-1.5"
            >
              <span className="font-semibold">{hit.title}</span>
              <span className="text-slate-400 font-mono-num">({hit.id})</span>
            </button>
          ))}
        </div>
      )}

      {/* Editor Form */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2 border-t border-white/10">
        <input
          value={animeId}
          onChange={(e) => setAnimeId(e.target.value)}
          placeholder="شناسه انیمه (انگلیسی، مثلاً ovk8f)"
          dir="ltr"
          className="px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs font-mono-num"
        />
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="عنوان فارسی انیمه..."
          className="px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs"
        />
        <input
          value={poster}
          onChange={(e) => setPoster(e.target.value)}
          placeholder="لینک پوستر (https://...)"
          dir="ltr"
          className="px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs"
        />
        <input
          value={categoriesText}
          onChange={(e) => setCategoriesText(e.target.value)}
          placeholder="دسته‌بندی‌ها (با ویرگول: اکشن، فانتزی)"
          className="px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs"
        />
        <input
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          placeholder="وضعیت (در حال پخش / پایان‌یافته)"
          className="px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs"
        />
        <div className="grid grid-cols-2 gap-2">
          <input
            value={year}
            onChange={(e) => setYear(e.target.value)}
            placeholder="سال (2025)"
            dir="ltr"
            className="px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs font-mono-num"
          />
          <input
            value={rating}
            onChange={(e) => setRating(e.target.value)}
            placeholder="امتیاز (8.9)"
            dir="ltr"
            className="px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs font-mono-num"
          />
        </div>
      </div>

      <textarea
        rows={2}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="توضیحات / خلاصه داستان انیمه..."
        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs"
      />

      {/* Episode Override Sub-editor */}
      <div className="rounded-xl bg-slate-950/70 border border-white/10 p-3 space-y-2.5">
        <div className="text-[11px] font-bold text-slate-300">
          افزودن/ویرایش قسمت و لینک استریم اختصاصی (کلید فصل مثل season-1 یا نام آرک در کتابخانه)
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <input
            value={epSeasonSlug}
            onChange={(e) => setEpSeasonSlug(e.target.value)}
            placeholder="season-1"
            dir="ltr"
            className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/10 text-xs font-mono-num"
          />
          <input
            value={epNumber}
            onChange={(e) => setEpNumber(e.target.value)}
            placeholder="شماره قسمت"
            dir="ltr"
            className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/10 text-xs font-mono-num"
          />
          <input
            value={epTitle}
            onChange={(e) => setEpTitle(e.target.value)}
            placeholder="عنوان قسمت (اختیاری)"
            className="col-span-2 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/10 text-xs"
          />
        </div>
        <input
          value={epDesc}
          onChange={(e) => setEpDesc(e.target.value)}
          placeholder="توضیحات / خلاصه قسمت..."
          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/10 text-xs"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            value={epStream320}
            onChange={(e) => setEpStream320(e.target.value)}
            placeholder="لینک 320p (https://...mp4 یا .m3u8)"
            dir="ltr"
            className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/10 text-xs"
          />
          <input
            value={epStream720}
            onChange={(e) => setEpStream720(e.target.value)}
            placeholder="لینک 720p (https://...mp4 یا .m3u8)"
            dir="ltr"
            className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/10 text-xs"
          />
          <input
            value={epStream}
            onChange={(e) => setEpStream(e.target.value)}
            placeholder="لینک HLS تطبیقی / خودکار (.m3u8)"
            dir="ltr"
            className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/10 text-xs"
          />
          <input
            value={epSubFa}
            onChange={(e) => setEpSubFa(e.target.value)}
            placeholder="لینک زیرنویس فارسی (.vtt)"
            dir="ltr"
            className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/10 text-xs"
          />
        </div>
        <button
          type="button"
          onClick={addOrUpdateEpisode}
          className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-semibold inline-flex items-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>ثبت قسمت در پیش‌نویس</span>
        </button>

        {Object.keys(episodes).length > 0 && (
          <div className="space-y-1 pt-2 border-t border-white/10 max-h-36 overflow-y-auto os-scroll">
            {Object.entries(episodes).map(([key, ep]) => (
              <div key={key} className="flex items-center justify-between gap-2 text-[11px] bg-slate-900 px-2.5 py-1.5 rounded-lg">
                <span className="truncate">
                  <span className="font-mono-num text-amber-300">{key}</span>
                  {ep.title ? ` — ${ep.title}` : ''}
                  {ep.streamUrl720 || ep.streamUrl320 || ep.streamUrl ? ' · دارای استریم' : ''}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setEpisodes((prev) => {
                      const next = { ...prev };
                      delete next[key];
                      return next;
                    })
                  }
                  aria-label="حذف قسمت"
                  className="text-rose-400 hover:text-rose-300 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving}
          className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 disabled:opacity-50"
        >
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          <span>ذخیره در SP محلی و اعمال فوری</span>
        </button>
        <span className="text-[11px] text-slate-400 font-num">
          {loading ? 'در حال بارگذاری...' : `${savedEntries.length} انیمه در SP محلی ثبت شده`}
        </span>
      </div>

      {savedEntries.length > 0 && (
        <div className="space-y-1.5 pt-2 border-t border-white/10 max-h-48 overflow-y-auto os-scroll">
          {savedEntries.map(([id, entry]) => (
            <div key={id} className="flex items-center justify-between gap-2 bg-slate-950 rounded-xl px-3 py-2 text-xs">
              <button
                type="button"
                onClick={() => selectAnime(id)}
                className="text-right min-w-0 flex-1 truncate hover:text-amber-300"
              >
                <span className="font-bold">{entry.title || id}</span>
                <span className="text-slate-400 font-mono-num mr-2">({id})</span>
                {entry.categories && entry.categories.length > 0 && (
                  <span className="text-slate-500 mr-2">· {entry.categories.slice(0, 2).join('، ')}</span>
                )}
              </button>
              <button
                type="button"
                onClick={() => void handleDelete(id)}
                aria-label="حذف رکورد SP"
                className="text-rose-400 hover:text-rose-300 shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
