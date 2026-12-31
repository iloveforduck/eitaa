import { useEffect, useState } from 'react';
import {
  Activity,
  Code2,
  Download,
  Eye,
  EyeOff,
  Film,
  LayoutGrid,
  Lock,
  LogOut,
  Music,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AppId,
  CustomAnimeItem,
  CustomModuleApp,
  CustomMusicItem,
  SiteConfig,
  ThemeMode,
  WallpaperId,
} from '../../types/os';
import { apiUrl } from '../../utils/api';
import { CORE_APP_REGISTRY } from '../../data/appRegistry';
import { OS_APPS } from '../os/AppIcon';
import { AdminAnimeSpEditor } from './AdminAnimeSpEditor';

interface AdminPanelAppProps {
  siteConfig: SiteConfig;
  onConfigUpdated: (next: SiteConfig) => void;
}

type AdminTab = 'overview' | 'appearance' | 'apps' | 'content' | 'code' | 'rooms';

interface OverviewMetrics {
  onlineClients: number;
  spyRoomsCount: number;
  xoRoomsCount: number;
  uptimeSec: number;
  authSource: 'env' | 'claimed' | 'none';
}

interface SpyRoomSummary {
  code: string;
  title: string;
  playerCount: number;
  phase: string;
  voiceCount: number;
}

interface XoRoomSummary {
  code: string;
  playerCount: number;
  winner: string | null;
}

const THEME_LABELS: Array<{ id: ThemeMode; label: string }> = [
  { id: 'glass', label: 'شیشه‌ای (Liquid Glass)' },
  { id: 'dark', label: 'تیره' },
  { id: 'light', label: 'روشن' },
];

const WALLPAPER_LABELS: Array<{ id: WallpaperId; label: string }> = [
  { id: 'glass', label: 'شیشه مایع (Liquid)' },
  { id: 'dusk', label: 'شفق ابریشمی' },
  { id: 'ocean', label: 'اقیانوس شب' },
  { id: 'desert', label: 'کویر طلایی' },
  { id: 'graphite', label: 'گرافیت مینیمال' },
];

export function AdminPanelApp({ siteConfig, onConfigUpdated }: AdminPanelAppProps) {
  const [authStatus, setAuthStatus] = useState<{ configured: boolean; source: 'env' | 'claimed' | 'none' } | null>(null);
  // Bearer token stays strictly in React memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [authError, setAuthError] = useState('');
  const [busy, setBusy] = useState(false);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [draft, setDraft] = useState<SiteConfig>(siteConfig);
  const [jsonText, setJsonText] = useState(() => JSON.stringify(siteConfig, null, 2));
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [metrics, setMetrics] = useState<OverviewMetrics | null>(null);
  const [spyRooms, setSpyRooms] = useState<SpyRoomSummary[]>([]);
  const [xoRooms, setXoRooms] = useState<XoRoomSummary[]>([]);

  // New content drafts
  const [newMusicTitle, setNewMusicTitle] = useState('');
  const [newMusicArtist, setNewMusicArtist] = useState('');
  const [newMusicGenre, setNewMusicGenre] = useState('لوفای آرام');
  const [newAnimeTitle, setNewAnimeTitle] = useState('');
  const [newAnimeStudio, setNewAnimeStudio] = useState('');
  const [newAnimeGenre, setNewAnimeGenre] = useState('ماجراجویی · فانتزی');
  const [newAnimeSynopsis, setNewAnimeSynopsis] = useState('');

  // Live update notification & modular app template drafts
  const [updVersion, setUpdVersion] = useState('3.1.0');
  const [updTitle, setUpdTitle] = useState('به‌روزرسانی جدید آماده است');
  const [updChangelog, setUpdChangelog] = useState('');
  const [updForceReload, setUpdForceReload] = useState(false);

  const [modName, setModName] = useState('');
  const [modUrl, setModUrl] = useState('');
  const [modCategory, setModCategory] = useState<'tools' | 'games' | 'content'>('tools');
  const [modVersion, setModVersion] = useState('1.0.0');
  const [modDesc, setModDesc] = useState('');
  const [modColor, setModColor] = useState('#0ea5e9');

  const flash = (text: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ text, type });
    window.setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    fetch(apiUrl('/api/admin/status'))
      .then((r) => r.json())
      .then((s) => setAuthStatus(s))
      .catch(() => setAuthStatus({ configured: false, source: 'none' }));
  }, []);

  useEffect(() => {
    setDraft(siteConfig);
    setJsonText(JSON.stringify(siteConfig, null, 2));
  }, [siteConfig]);

  const loadOverview = async (activeToken = token) => {
    if (!activeToken) return;
    try {
      const res = await fetch(apiUrl('/api/admin/overview'), {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      if (res.status === 401) {
        setToken(null);
        return;
      }
      const data = await res.json();
      setMetrics(data.metrics);
      setSpyRooms(data.spyRooms || []);
      setXoRooms(data.xoRooms || []);
      if (data.config) {
        setDraft(data.config);
        setJsonText(JSON.stringify(data.config, null, 2));
        onConfigUpdated(data.config);
      }
    } catch {
      flash('خطا در دریافت وضعیت سرور', 'err');
    }
  };

  useEffect(() => {
    if (token) {
      loadOverview(token);
      const id = window.setInterval(() => loadOverview(token), 8000);
      return () => window.clearInterval(id);
    }
  }, [token]);

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (password.trim().length < 6) {
      setAuthError('رمز عبور باید حداقل ۶ کاراکتر باشد.');
      return;
    }
    if (password !== confirmPassword) {
      setAuthError('تکرار رمز عبور مطابقت ندارد.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(apiUrl('/api/admin/setup'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'خطا در ثبت رمز عبور');
        return;
      }
      setToken(data.token);
      setAuthStatus(data.status);
      setPassword('');
      setConfirmPassword('');
      flash('رمز مدیریت با موفقیت ثبت شد.');
    } catch {
      setAuthError('ارتباط با سرور برقرار نشد.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setBusy(true);
    try {
      const res = await fetch(apiUrl('/api/admin/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'رمز عبور نادرست است.');
        return;
      }
      setToken(data.token);
      setPassword('');
      flash('خوش آمدید! وارد پنل مدیریت شدید.');
    } catch {
      setAuthError('ارتباط با سرور برقرار نشد.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    if (token) {
      await fetch(apiUrl('/api/admin/logout'), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    setToken(null);
    flash('از پنل مدیریت خارج شدید.');
  };

  const saveConfig = async (nextConfig: SiteConfig) => {
    if (!token) return;
    setBusy(true);
    try {
      const res = await fetch(apiUrl('/api/admin/config'), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ config: nextConfig }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) setToken(null);
        flash(data.error || 'ذخیره تنظیمات ناموفق بود.', 'err');
        return;
      }
      setDraft(data.config);
      setJsonText(JSON.stringify(data.config, null, 2));
      onConfigUpdated(data.config);
      flash('تغییرات روی کل سایت ذخیره و به‌صورت زنده اعمال شد!');
    } catch {
      flash('خطا در ذخیره تنظیمات روی سرور.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    if (!token) return;
    setBusy(true);
    try {
      const res = await fetch(apiUrl('/api/admin/reset'), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.config) {
        setDraft(data.config);
        setJsonText(JSON.stringify(data.config, null, 2));
        onConfigUpdated(data.config);
        flash('تنظیمات به حالت پیش‌فرض بازنشانی شد.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCloseSpyRoom = async (code: string) => {
    if (!token) return;
    const res = await fetch(apiUrl(`/api/admin/spy/${encodeURIComponent(code)}`), {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      flash(`اتاق ${code} بسته شد.`);
      loadOverview(token);
    }
  };

  const handleToggleApp = (id: AppId) => {
    if (id === 'settings') return;
    const exists = draft.disabledApps.includes(id);
    const nextDisabled = exists
      ? draft.disabledApps.filter((x) => x !== id)
      : [...draft.disabledApps, id];
    setDraft({ ...draft, disabledApps: nextDisabled });
  };

  const handleAddMusic = () => {
    if (!newMusicTitle.trim()) return;
    const item: CustomMusicItem = {
      id: `cm-${Date.now().toString(36)}`,
      title: newMusicTitle.trim(),
      artist: newMusicArtist.trim() || 'هنرمند ایتا او‌اس',
      album: 'مجموعه مدیریت',
      genre: newMusicGenre,
      durationSec: 196,
      bpm: 78,
      mood: 'مدرن',
      accent: '#38bdf8',
      noteLine: 'افزوده‌شده از پنل مدیریت',
    };
    const next = { ...draft, customMusic: [item, ...draft.customMusic] };
    setDraft(next);
    setNewMusicTitle('');
    setNewMusicArtist('');
    saveConfig(next);
  };

  const handleAddAnime = () => {
    if (!newAnimeTitle.trim()) return;
    const item: CustomAnimeItem = {
      id: `ca-${Date.now().toString(36)}`,
      title: newAnimeTitle.trim(),
      originalTitle: newAnimeTitle.trim(),
      year: 2026,
      rating: 8.9,
      studio: newAnimeStudio.trim() || 'استودیو مستقل',
      genre: newAnimeGenre,
      status: 'در حال پخش',
      airDay: 'جمعه',
      gradient: 'from-cyan-700 via-blue-700 to-indigo-900',
      synopsis: newAnimeSynopsis.trim() || 'توضیحات ثبت‌شده توسط مدیر سایت.',
    };
    const next = { ...draft, customAnime: [item, ...draft.customAnime] };
    setDraft(next);
    setNewAnimeTitle('');
    setNewAnimeStudio('');
    setNewAnimeSynopsis('');
    saveConfig(next);
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `eitaaos-config-v${draft.version}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        setJsonText(JSON.stringify(parsed, null, 2));
        saveConfig(parsed);
      } catch {
        flash('فایل JSON نامعتبر است.', 'err');
      }
    };
    reader.readAsText(file);
  };

  const handleApplyRawJson = () => {
    try {
      const parsed = JSON.parse(jsonText);
      saveConfig(parsed);
    } catch {
      flash('خطای سینتکس در JSON! لطفاً براکت‌ها و کاماها را بررسی کنید.', 'err');
    }
  };

  // --- Auth Gate (First-run Claim or Login) ---
  if (!token) {
    const isSetup = authStatus && !authStatus.configured;
    return (
      <div className="min-h-[70vh] bg-transparent text-white p-4 sm:p-10 flex items-center justify-center">
        <div className="w-full max-w-md rounded-3xl bg-white/[0.06] backdrop-blur-2xl border border-white/20 p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="flex flex-col items-center text-center gap-2.5">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 flex items-center justify-center shadow-lg">
              {isSetup ? <ShieldCheck className="w-7 h-7 text-white" /> : <Lock className="w-7 h-7 text-white" />}
            </div>
            <h2 className="text-xl font-extrabold">
              {isSetup ? 'راه‌اندازی اولیه پنل مدیریت' : 'ورود به پنل مدیریت'}
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              {isSetup
                ? 'هنوز رمز مدیریتی تنظیم نشده است. یک رمز عبور امن انتخاب کنید تا کنترل کامل تنظیمات، تم، بازی‌ها، محتوا و کد استایل سایت قفل شود.'
                : 'برای تغییر ظاهر، برنامه‌ها، محتوا، اتاق‌های زنده و ویرایشگر کد، رمز عبور مدیر را وارد کنید.'}
            </p>
          </div>

          <form onSubmit={isSetup ? handleSetup : handleLogin} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs text-slate-300">رمز عبور مدیر</label>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="حداقل ۶ کاراکتر..."
                  className="w-full px-4 py-2.5 pl-10 rounded-xl bg-slate-950 border border-white/15 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((s) => !s)}
                  aria-label="نمایش یا مخفی‌کردن رمز"
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {isSetup && (
              <div className="space-y-1.5">
                <label className="text-xs text-slate-300">تکرار رمز عبور</label>
                <input
                  type={showPass ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="رمز را دوباره وارد کنید..."
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-white/15 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/50"
                />
              </div>
            )}

            {authError && (
              <div className="text-xs text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-xl px-3 py-2">
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 font-bold text-sm hover:opacity-95 disabled:opacity-60 transition-opacity"
            >
              {busy ? 'در حال بررسی...' : isSetup ? 'ثبت رمز و ورود به پنل' : 'ورود'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const tabs: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'داشبورد', icon: <Activity className="w-4 h-4" /> },
    { id: 'appearance', label: 'ظاهر و سایت', icon: <Palette className="w-4 h-4" /> },
    { id: 'apps', label: 'برنامه‌ها و بازی‌ها', icon: <LayoutGrid className="w-4 h-4" /> },
    { id: 'content', label: 'محتوا', icon: <Film className="w-4 h-4" /> },
    { id: 'code', label: 'کد و پوسته', icon: <Code2 className="w-4 h-4" /> },
    { id: 'rooms', label: 'اتاق‌های زنده', icon: <ShieldCheck className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-full bg-transparent text-white p-4 sm:p-6">
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold flex items-center gap-2">
              <span>پنل مدیریت ایتا او‌اس</span>
              <span className="text-[11px] font-mono-num px-2 py-0.5 rounded-lg bg-sky-500/20 text-sky-300 border border-sky-400/30">
                v{draft.version}
              </span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              تغییرات بلافاصله روی سرور ذخیره و برای تمام کاربران به‌روزرسانی می‌شوند.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => saveConfig(draft)}
              disabled={busy}
              className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>ذخیره و انتشار</span>
            </button>
            <button
              onClick={handleLogout}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs inline-flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>خروج</span>
            </button>
          </div>
        </div>

        {toast && (
          <div
            className={`rounded-xl px-4 py-2.5 text-xs font-medium border ${
              toast.type === 'ok'
                ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-200'
                : 'bg-rose-500/15 border-rose-400/30 text-rose-200'
            }`}
          >
            {toast.text}
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                tab === t.id
                  ? 'bg-white text-slate-950 font-bold'
                  : 'bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        {/* OVERVIEW */}
        {tab === 'overview' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 font-num">
              <div className="rounded-2xl bg-slate-900 border border-white/10 p-4">
                <div className="text-[11px] text-slate-400">کاربران متصل</div>
                <div className="text-2xl font-extrabold mt-1 text-sky-300">{metrics?.onlineClients ?? '—'}</div>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-white/10 p-4">
                <div className="text-[11px] text-slate-400">اتاق‌های جاسوس</div>
                <div className="text-2xl font-extrabold mt-1 text-amber-300">{metrics?.spyRoomsCount ?? 0}</div>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-white/10 p-4">
                <div className="text-[11px] text-slate-400">برنامه‌های فعال</div>
                <div className="text-2xl font-extrabold mt-1 text-emerald-300">
                  {OS_APPS.length - draft.disabledApps.length} / {OS_APPS.length}
                </div>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-white/10 p-4">
                <div className="text-[11px] text-slate-400">نسخه تنظیمات</div>
                <div className="text-2xl font-extrabold mt-1 text-purple-300">v{draft.version}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-2xl bg-slate-900 border border-white/10 p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="font-bold text-sm">حالت به‌روزرسانی (تعمیرات)</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    صفحه موقت به‌روزرسانی را برای بازدیدکنندگان فعال می‌کند.
                  </div>
                </div>
                <button
                  onClick={() => {
                    const next = { ...draft, maintenanceMode: !draft.maintenanceMode };
                    setDraft(next);
                    saveConfig(next);
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold ${
                    draft.maintenanceMode ? 'bg-rose-500 text-white' : 'bg-white/10 text-slate-200'
                  }`}
                >
                  {draft.maintenanceMode ? 'فعال' : 'خاموش'}
                </button>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-white/10 p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="font-bold text-sm">نوار اطلاعیه سراسری</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    نمایش اعلان کوتاه در بالای صفحه اصلی برای همه کاربران
                  </div>
                </div>
                <button
                  onClick={() => {
                    const next = { ...draft, announcementEnabled: !draft.announcementEnabled };
                    setDraft(next);
                    saveConfig(next);
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold ${
                    draft.announcementEnabled ? 'bg-emerald-500 text-slate-950' : 'bg-white/10 text-slate-200'
                  }`}
                >
                  {draft.announcementEnabled ? 'روشن' : 'خاموش'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* APPEARANCE & SITE */}
        {tab === 'appearance' && (
          <div className="rounded-2xl bg-slate-900 border border-white/10 p-5 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs text-slate-300">نام سیستم‌عامل / سایت</label>
                <input
                  value={draft.siteName}
                  onChange={(e) => setDraft({ ...draft, siteName: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-white/15 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-slate-300">زیرعنوان صفحه اصلی</label>
                <input
                  value={draft.greetingSubtitle}
                  onChange={(e) => setDraft({ ...draft, greetingSubtitle: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-white/15 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-slate-300">پوسته پیش‌فرض</label>
                <select
                  value={draft.defaultTheme}
                  onChange={(e) => setDraft({ ...draft, defaultTheme: e.target.value as ThemeMode })}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-white/15 text-sm"
                >
                  {THEME_LABELS.map((t) => (
                    <option key={t.id} value={t.id}>{t.label}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-slate-300">تصویر پس‌زمینه پیش‌فرض</label>
                <select
                  value={draft.defaultWallpaper}
                  onChange={(e) => setDraft({ ...draft, defaultWallpaper: e.target.value as WallpaperId })}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-white/15 text-sm"
                >
                  {WALLPAPER_LABELS.map((w) => (
                    <option key={w.id} value={w.id}>{w.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-slate-300">متن نوار اطلاعیه بالای صفحه</label>
              <input
                value={draft.announcementText}
                onChange={(e) => setDraft({ ...draft, announcementText: e.target.value })}
                placeholder="مثال: بازی‌های جدید هگستریس و تتریس پرو اضافه شدند!"
                className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-white/15 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-slate-300">برچسب بنر بازی جاسوس</label>
              <input
                value={draft.featuredSpyBadge}
                onChange={(e) => setDraft({ ...draft, featuredSpyBadge: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-white/15 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-slate-300">پیام حالت به‌روزرسانی</label>
              <textarea
                rows={2}
                value={draft.maintenanceMessage}
                onChange={(e) => setDraft({ ...draft, maintenanceMessage: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-white/15 text-sm"
              />
            </div>
          </div>
        )}

        {/* APPS & GAMES MANAGER (Modular Registry + Live Update Publisher) */}
        {tab === 'apps' && (
          <div className="space-y-4">
            {/* Live Update Notification Publisher */}
            <div className="rounded-2xl bg-gradient-to-l from-sky-500/15 via-indigo-500/10 to-slate-900 border border-sky-400/30 p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-sm text-sky-200">ارسال اعلان به‌روزرسانی زنده به همه کاربران</div>
                  <p className="text-[11px] text-slate-300 mt-0.5">
                    به‌محض انتشار، پیام آپدیت همراه با تغییرات نسخه برای تمام کاربران آنلاین نمایش داده می‌شود.
                  </p>
                </div>
                {draft.appUpdateNotice && (
                  <button
                    onClick={() => {
                      const next = { ...draft, appUpdateNotice: null };
                      setDraft(next);
                      saveConfig(next);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] text-slate-200"
                  >
                    حذف اعلان فعلی
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  value={updVersion}
                  onChange={(e) => setUpdVersion(e.target.value)}
                  placeholder="نسخه (مثلاً 3.1.0)"
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs font-mono-num"
                  dir="ltr"
                />
                <input
                  value={updTitle}
                  onChange={(e) => setUpdTitle(e.target.value)}
                  placeholder="عنوان پیام آپدیت"
                  className="sm:col-span-2 px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs"
                />
              </div>
              <textarea
                rows={2}
                value={updChangelog}
                onChange={(e) => setUpdChangelog(e.target.value)}
                placeholder="توضیحات کوتاه تغییرات نسخه جدید..."
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={updForceReload}
                    onChange={(e) => setUpdForceReload(e.target.checked)}
                    className="accent-sky-400"
                  />
                  <span>درخواست بارگذاری مجدد پس از تأیید کاربر</span>
                </label>
                <button
                  onClick={() => {
                    if (!updVersion.trim() || !updTitle.trim()) {
                      flash('نسخه و عنوان آپدیت را وارد کنید.', 'err');
                      return;
                    }
                    const next: SiteConfig = {
                      ...draft,
                      appUpdateNotice: {
                        releaseId: `rel-${Date.now()}`,
                        version: updVersion.trim(),
                        title: updTitle.trim(),
                        changelog: updChangelog.trim() || 'بهبود سرعت، ظاهر و امکانات جدید اعمال شد.',
                        forceReload: updForceReload,
                        publishedAt: Date.now(),
                      },
                    };
                    setDraft(next);
                    saveConfig(next);
                  }}
                  className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>انتشار آپدیت زنده</span>
                </button>
              </div>
            </div>

            {/* Add New Modular App Template */}
            <div className="rounded-2xl bg-slate-900 border border-white/10 p-4 sm:p-5 space-y-3">
              <div className="font-bold text-sm">افزودن برنامه ماژولار جدید (قالب استاندارد)</div>
              <p className="text-[11px] text-slate-400">
                برنامه‌های جدید با قالب امن HTTPS اضافه می‌شوند و بلافاصله در لیست برنامه‌های کاربران قرار می‌گیرند.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  value={modName}
                  onChange={(e) => setModName(e.target.value)}
                  placeholder="نام برنامه..."
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs"
                />
                <input
                  value={modUrl}
                  onChange={(e) => setModUrl(e.target.value)}
                  placeholder="https://example.com/module"
                  className="sm:col-span-2 px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs font-mono-num"
                  dir="ltr"
                />
                <select
                  value={modCategory}
                  onChange={(e) => setModCategory(e.target.value as 'tools' | 'games' | 'content')}
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs"
                >
                  <option value="tools">دسته: ابزار</option>
                  <option value="games">دسته: بازی</option>
                  <option value="content">دسته: محتوا</option>
                </select>
                <input
                  value={modVersion}
                  onChange={(e) => setModVersion(e.target.value)}
                  placeholder="نسخه (1.0.0)"
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs font-mono-num"
                  dir="ltr"
                />
                <input
                  value={modColor}
                  onChange={(e) => setModColor(e.target.value)}
                  type="color"
                  aria-label="رنگ آیکون"
                  className="h-9 w-full rounded-xl bg-slate-950 border border-white/15 p-1 cursor-pointer"
                />
              </div>
              <input
                value={modDesc}
                onChange={(e) => setModDesc(e.target.value)}
                placeholder="توضیح کوتاه ماژول..."
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs"
              />
              <button
                onClick={() => {
                  if (!modName.trim() || !modUrl.trim().startsWith('https://')) {
                    flash('نام و نشانی امن HTTPS را وارد کنید.', 'err');
                    return;
                  }
                  const item: CustomModuleApp = {
                    id: `mod-${Date.now().toString(36)}`,
                    name: modName.trim(),
                    category: modCategory,
                    version: modVersion.trim() || '1.0.0',
                    description: modDesc.trim() || 'ماژول افزوده‌شده از پنل مدیریت',
                    iconColor: modColor,
                    url: modUrl.trim(),
                    enabled: true,
                  };
                  const next = { ...draft, customApps: [...(draft.customApps || []), item] };
                  setDraft(next);
                  saveConfig(next);
                  setModName('');
                  setModUrl('');
                  setModDesc('');
                }}
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>ثبت ماژول جدید</span>
              </button>

              {(draft.customApps || []).length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-white/10">
                  {(draft.customApps || []).map((c) => (
                    <div key={c.id} className="flex items-center justify-between gap-2 text-xs bg-slate-950 rounded-xl px-3 py-2 border border-white/10">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-3 h-3 rounded-full shrink-0" style={{ background: c.iconColor }} />
                        <span className="font-bold truncate">{c.name}</span>
                        <span className="text-[10px] text-slate-400 font-mono-num">v{c.version}</span>
                      </div>
                      <button
                        onClick={() => {
                          const next = { ...draft, customApps: (draft.customApps || []).filter((x) => x.id !== c.id) };
                          setDraft(next);
                          saveConfig(next);
                        }}
                        className="text-rose-400 hover:text-rose-300"
                        aria-label={`حذف ${c.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Core Modular Apps Registry */}
            <div className="rounded-2xl bg-slate-900 border border-white/10 p-4 sm:p-5 space-y-3">
              <p className="text-xs text-slate-400">
                هر برنامه یا بازی با شناسه، نسخه و قالب مشخص ثبت شده است؛ می‌توانید به‌صورت زنده فعال/غیرفعال، تغییر نام یا نسخه‌گذاری کنید.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {OS_APPS.map((app) => {
                  const manifest = CORE_APP_REGISTRY.find((m) => m.id === app.id);
                  const ov = draft.appModuleOverrides?.[app.id];
                  const locked = app.id === 'settings';
                  const disabled = draft.disabledApps.includes(app.id);
                  return (
                    <div
                      key={app.id}
                      className={`rounded-xl border p-3 space-y-2 ${
                        disabled ? 'bg-slate-950/60 border-white/5 opacity-60' : 'bg-slate-950 border-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2.5">
                        <input
                          value={draft.appLabelOverrides[app.id] ?? app.name}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              appLabelOverrides: { ...draft.appLabelOverrides, [app.id]: e.target.value },
                            })
                          }
                          aria-label={`نام برنامه ${app.name}`}
                          className="flex-1 bg-transparent text-sm font-bold focus:outline-none border-b border-transparent focus:border-sky-400/60 pb-0.5 min-w-0"
                        />
                        <button
                          disabled={locked}
                          onClick={() => handleToggleApp(app.id)}
                          className={`px-3 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
                            locked
                              ? 'bg-slate-800 text-slate-400 cursor-not-allowed'
                              : disabled
                                ? 'bg-rose-500/20 text-rose-300'
                                : 'bg-emerald-500/20 text-emerald-300'
                          }`}
                        >
                          {locked ? 'قفل' : disabled ? 'غیرفعال' : 'فعال'}
                        </button>
                      </div>
                      <div className="flex items-center gap-2 text-[10px] text-slate-400">
                        <span className="font-mono-num">id: {app.id}</span>
                        <input
                          value={ov?.version ?? manifest?.version ?? '1.0.0'}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              appModuleOverrides: {
                                ...(draft.appModuleOverrides || {}),
                                [app.id]: { ...(ov || {}), version: e.target.value },
                              },
                            })
                          }
                          aria-label={`نسخه ${app.name}`}
                          className="w-16 px-1.5 py-0.5 rounded bg-slate-900 border border-white/10 font-mono-num text-sky-300"
                          dir="ltr"
                        />
                        <input
                          value={ov?.badge ?? manifest?.defaultBadge ?? ''}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              appModuleOverrides: {
                                ...(draft.appModuleOverrides || {}),
                                [app.id]: { ...(ov || {}), badge: e.target.value },
                              },
                            })
                          }
                          placeholder="برچسب..."
                          className="flex-1 px-1.5 py-0.5 rounded bg-slate-900 border border-white/10 text-amber-200 min-w-0"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* CONTENT (MUSIC, SP.JSON ANIME LIBRARY & CUSTOM ITEMS) */}
        {tab === 'content' && (
          <div className="space-y-4">
            {token && <AdminAnimeSpEditor token={token} flash={flash} />}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-slate-900 border border-white/10 p-4 space-y-3">
              <div className="flex items-center gap-2 font-bold text-sm">
                <Music className="w-4 h-4 text-rose-400" />
                <span>افزودن موزیک سفارشی</span>
              </div>
              <input
                value={newMusicTitle}
                onChange={(e) => setNewMusicTitle(e.target.value)}
                placeholder="نام قطعه..."
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={newMusicArtist}
                  onChange={(e) => setNewMusicArtist(e.target.value)}
                  placeholder="نام هنرمند..."
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs"
                />
                <input
                  value={newMusicGenre}
                  onChange={(e) => setNewMusicGenre(e.target.value)}
                  placeholder="سبک..."
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs"
                />
              </div>
              <button
                onClick={handleAddMusic}
                className="px-4 py-2 rounded-xl bg-rose-500/90 hover:bg-rose-500 text-xs font-bold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>افزودن به پلی‌لیست</span>
              </button>

              {draft.customMusic.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-white/10">
                  {draft.customMusic.map((m) => (
                    <div key={m.id} className="flex items-center justify-between text-xs bg-slate-950 rounded-lg px-3 py-2">
                      <span>{m.title} — <span className="text-slate-400">{m.artist}</span></span>
                      <button
                        onClick={() => {
                          const next = { ...draft, customMusic: draft.customMusic.filter((x) => x.id !== m.id) };
                          setDraft(next);
                          saveConfig(next);
                        }}
                        aria-label="حذف موزیک"
                        className="text-rose-400 hover:text-rose-300"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-slate-900 border border-white/10 p-4 space-y-3">
              <div className="flex items-center gap-2 font-bold text-sm">
                <Film className="w-4 h-4 text-sky-400" />
                <span>افزودن انیمه جدید</span>
              </div>
              <input
                value={newAnimeTitle}
                onChange={(e) => setNewAnimeTitle(e.target.value)}
                placeholder="عنوان انیمه..."
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={newAnimeStudio}
                  onChange={(e) => setNewAnimeStudio(e.target.value)}
                  placeholder="استودیو..."
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs"
                />
                <input
                  value={newAnimeGenre}
                  onChange={(e) => setNewAnimeGenre(e.target.value)}
                  placeholder="ژانر..."
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs"
                />
              </div>
              <textarea
                rows={2}
                value={newAnimeSynopsis}
                onChange={(e) => setNewAnimeSynopsis(e.target.value)}
                placeholder="خلاصه داستان..."
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs"
              />
              <button
                onClick={handleAddAnime}
                className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>افزودن به کاتالوگ</span>
              </button>

              {draft.customAnime.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-white/10">
                  {draft.customAnime.map((a) => (
                    <div key={a.id} className="flex items-center justify-between text-xs bg-slate-950 rounded-lg px-3 py-2">
                      <span>{a.title} — <span className="text-slate-400">{a.studio}</span></span>
                      <button
                        onClick={() => {
                          const next = { ...draft, customAnime: draft.customAnime.filter((x) => x.id !== a.id) };
                          setDraft(next);
                          saveConfig(next);
                        }}
                        aria-label="حذف انیمه"
                        className="text-rose-400 hover:text-rose-300"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            </div>
          </div>
        )}

        {/* LIVE CODE & CSS OVERRIDE EDITOR */}
        {tab === 'code' && (
          <div className="space-y-4">
            {/* Custom CSS Override */}
            <div className="rounded-2xl bg-slate-900 border border-white/10 p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold text-sm">ویرایشگر زنده استایل (Custom CSS)</h3>
                  <p className="text-[11px] text-slate-400">
                    کدهای CSS ایمن‌شده را مستقیماً روی تم کل سایت اعمال کنید (مثلاً تغییر میزان بلور شیشه، رنگ‌ها یا گوشه‌ها).
                  </p>
                </div>
                <button
                  onClick={() => saveConfig(draft)}
                  className="px-3.5 py-1.5 rounded-xl bg-sky-500 text-slate-950 text-xs font-bold shrink-0"
                >
                  اعمال CSS
                </button>
              </div>
              <textarea
                dir="ltr"
                rows={7}
                value={draft.customCss}
                onChange={(e) => setDraft({ ...draft, customCss: e.target.value })}
                placeholder={`/* Example: customize glass dock or accent */\n.glass-dock {\n  border-radius: 32px;\n}`}
                className="w-full rounded-xl bg-slate-950 border border-white/15 p-3 font-mono-num text-xs text-cyan-200 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              />
            </div>

            {/* Full Site JSON Schema Editor */}
            <div className="rounded-2xl bg-slate-900 border border-white/10 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-sm">ویرایشگر کد پیکربندی سایت (JSON)</h3>
                  <p className="text-[11px] text-slate-400">
                    ویرایش کامل ساختار سایت، دانلود پشتیبان و بازگردانی یکپارچه.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleExportJson}
                    className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] inline-flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>دانلود</span>
                  </button>
                  <label className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] inline-flex items-center gap-1 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>بارگذاری</span>
                    <input
                      type="file"
                      accept="application/json"
                      className="hidden"
                      onChange={(e) => handleImportJson(e.target.files?.[0])}
                    />
                  </label>
                  <button
                    onClick={handleApplyRawJson}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 text-[11px] font-bold"
                  >
                    اجرای JSON
                  </button>
                </div>
              </div>
              <textarea
                dir="ltr"
                rows={10}
                value={jsonText}
                onChange={(e) => setJsonText(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-white/15 p-3 font-mono-num text-[11px] text-emerald-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
              <div className="flex justify-end">
                <button
                  onClick={handleReset}
                  className="px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>بازنشانی کل تنظیمات به پیش‌فرض</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* LIVE ROOMS */}
        {tab === 'rooms' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm">اتاق‌های فعال جاسوس و دوز</h3>
              <button
                onClick={() => loadOverview()}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs inline-flex items-center gap-1"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>بروزرسانی</span>
              </button>
            </div>
            <div className="rounded-2xl bg-slate-900 border border-white/10 p-4 space-y-2.5">
              {spyRooms.length === 0 ? (
                <div className="text-xs text-slate-400 text-center py-6">
                  در حال حاضر هیچ اتاق جاسوس فعالی باز نیست.
                </div>
              ) : (
                spyRooms.map((r) => (
                  <div key={r.code} className="flex items-center justify-between bg-slate-950 rounded-xl p-3 text-xs">
                    <div>
                      <div className="font-bold">{r.title} <span className="font-mono-num text-amber-300">({r.code})</span></div>
                      <div className="text-slate-400 mt-0.5">{r.playerCount} بازیکن · {r.voiceCount} در ویس · {r.phase}</div>
                    </div>
                    <button
                      onClick={() => handleCloseSpyRoom(r.code)}
                      className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 text-rose-300 font-bold"
                    >
                      بستن اتاق
                    </button>
                  </div>
                ))
              )}
            </div>
            {xoRooms.length > 0 && (
              <div className="rounded-2xl bg-slate-900 border border-white/10 p-4 space-y-2">
                <div className="text-xs font-bold text-slate-300">اتاق‌های دوز آنلاین</div>
                {xoRooms.map((r) => (
                  <div key={r.code} className="flex items-center justify-between bg-slate-950 rounded-xl p-3 text-xs">
                    <span className="font-mono-num">{r.code}</span>
                    <span className="text-slate-400">{r.playerCount} / 2 بازیکن</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
