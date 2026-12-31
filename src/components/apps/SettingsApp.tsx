import { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  LayoutGrid,
  Lock,
  Moon,
  Palette,
  Pin,
  RotateCcw,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GENERATED_ASSETS } from '../../data/assets';
import { CORE_APP_REGISTRY } from '../../data/appRegistry';
import type { AppId, AppUpdateNotice, CustomModuleApp, SiteConfig, ThemeMode, WallpaperId } from '../../types/os';
import { PLATFORM_META, type MessengerPlatform, type UserProfile } from '../../types/profile';
import type { EitaaUser } from '../../utils/eitaa';
import {
  AVATAR_GRADIENTS,
  IRAN_CITIES,
  compressAvatarFile,
  detectMessengerContext,
  getEffectiveAvatarUrl,
  normalizeHandle,
} from '../../utils/profileStore';
import { removePasscode, savePasscode } from '../../utils/passcodeStore';
import { OS_APPS } from '../os/AppIcon';
import { IosAppGlyph } from '../os/IosGlyphs';
import { PlatformAvatar } from '../os/PlatformAvatar';

export type SettingsSection = 'profile' | 'security' | 'appearance' | 'apps' | 'system';

interface SettingsAppProps {
  initialSection?: SettingsSection;
  themeMode: ThemeMode;
  onChangeTheme: (mode: ThemeMode) => void;
  wallpaper: WallpaperId;
  onChangeWallpaper: (id: WallpaperId) => void;
  soundEnabled: boolean;
  onToggleSound: (enabled: boolean) => void;
  brightness: number;
  onChangeBrightness: (v: number) => void;
  eitaaInfo: {
    inEitaa: boolean;
    user: EitaaUser | null;
    platform: string;
    version: string;
  };
  profile: UserProfile;
  onUpdateProfile: (next: UserProfile) => void;
  passcodeEnabled: boolean;
  passcodeLength: 4 | 6;
  onPasscodeChanged: () => void;
  onLockScreen: () => void;
  siteConfig?: SiteConfig;
  updateNotice?: AppUpdateNotice | null;
  onApplyUpdate?: () => void;
  homeOrder: AppId[];
  dockOrder: AppId[];
  disabledApps: AppId[];
  labelOverrides: Partial<Record<AppId, string>>;
  customApps?: CustomModuleApp[];
  onToggleHomeApp: (id: AppId) => void;
  onToggleDockApp: (id: AppId) => void;
  onMoveHomeApp: (id: AppId, dir: -1 | 1) => void;
  onMoveDockApp: (id: AppId, dir: -1 | 1) => void;
  onResetLayout: () => void;
  onEnterEditMode: () => void;
  onOpenApp: (id: AppId) => void;
  onOpenCustomApp?: (app: CustomModuleApp) => void;
}

const WALLPAPERS: Array<{ id: WallpaperId; label: string; preview: string; style?: React.CSSProperties }> = [
  { id: 'glass', label: 'شیشه مایع', preview: GENERATED_ASSETS.wallpaperGlass },
  { id: 'dusk', label: 'شفق ابریشمی', preview: GENERATED_ASSETS.wallpaperDusk },
  {
    id: 'ocean',
    label: 'اقیانوس شب',
    preview: '',
    style: { background: 'radial-gradient(circle at 20% 20%, #0ea5e9 0%, #0f172a 55%, #020617 100%)' },
  },
  {
    id: 'desert',
    label: 'کویر طلایی',
    preview: '',
    style: { background: 'linear-gradient(155deg, #1e293b 0%, #475569 40%, #b45309 100%)' },
  },
  {
    id: 'graphite',
    label: 'گرافیت مینیمال',
    preview: '',
    style: { background: 'linear-gradient(145deg, #334155 0%, #0f172a 60%, #020617 100%)' },
  },
];

const SECTION_TITLE: Record<SettingsSection, string> = {
  profile: 'حساب واحد',
  security: 'صفحه قفل و رمز عبور',
  appearance: 'نمایشگر و ظاهر',
  apps: 'برنامه‌ها و چیدمان',
  system: 'عمومی و سیستم',
};

const CATEGORY_LABEL: Record<string, string> = {
  games: 'بازی',
  tools: 'ابزار',
  content: 'محتوا',
  system: 'سیستم',
};

const THEME_LABEL: Record<ThemeMode, string> = {
  glass: 'شیشه‌ای',
  dark: 'تیره',
  light: 'روشن',
};

/** Authentic iOS Green Pill Switch */
function IosSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative w-[48px] h-[28px] rounded-full transition-colors duration-200 shrink-0 focus:outline-none focus:ring-2 focus:ring-sky-400/50 ${
        checked ? 'bg-[#34c759]' : 'bg-slate-300 dark:bg-white/20'
      }`}
    >
      <span
        className={`absolute top-[2px] w-[24px] h-[24px] rounded-full bg-white shadow-md transition-transform duration-200 ${
          checked ? 'left-[2px]' : 'left-[22px]'
        }`}
      />
    </button>
  );
}

/** Authentic iOS Settings Squircle Icon */
function IosSettingIcon({ bg, icon: Icon }: { bg: string; icon: typeof User }) {
  return (
    <span className={`w-[29px] h-[29px] rounded-[8px] ${bg} text-white flex items-center justify-center shrink-0 shadow-sm`}>
      <Icon className="w-[16px] h-[16px] stroke-[2.2]" />
    </span>
  );
}

export function SettingsApp({
  initialSection = 'profile',
  themeMode,
  onChangeTheme,
  wallpaper,
  onChangeWallpaper,
  soundEnabled,
  onToggleSound,
  brightness,
  onChangeBrightness,
  profile,
  onUpdateProfile,
  passcodeEnabled,
  passcodeLength,
  onPasscodeChanged,
  onLockScreen,
  siteConfig,
  updateNotice,
  onApplyUpdate,
  homeOrder,
  dockOrder,
  disabledApps,
  labelOverrides,
  customApps = [],
  onToggleHomeApp,
  onToggleDockApp,
  onMoveHomeApp,
  onMoveDockApp,
  onResetLayout,
  onEnterEditMode,
  onOpenApp,
  onOpenCustomApp,
}: SettingsAppProps) {
  const [section, setSection] = useState<SettingsSection>(initialSection);
  // Mobile authentic iOS drill-down: show grouped root list first, tap row to enter detail
  const [mobileView, setMobileView] = useState<'list' | 'detail'>('list');
  const [globalQuery, setGlobalQuery] = useState('');
  const [appQuery, setAppQuery] = useState('');
  const [confirmResetData, setConfirmResetData] = useState(false);
  const [resetDone, setResetDone] = useState(false);
  const [savedTick, setSavedTick] = useState(false);

  // Passcode setup state
  const [pinModeLen, setPinModeLen] = useState<4 | 6>(passcodeLength || 4);
  const [pinDraft, setPinDraft] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinMsg, setPinMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const fileRef = useRef<HTMLInputElement | null>(null);
  const detected = useMemo(() => detectMessengerContext(), []);
  const activePlatform: MessengerPlatform = detected.autoDetected
    ? detected.platform
    : profile.primaryPlatform;
  const primaryMeta = PLATFORM_META[activePlatform];
  const effectiveAvatar = getEffectiveAvatarUrl(profile);

  const availableApps = useMemo(
    () => OS_APPS.filter((a) => !disabledApps.includes(a.id)),
    [disabledApps]
  );

  const homeVisibleCount = useMemo(
    () => homeOrder.filter((id) => !disabledApps.includes(id)).length,
    [homeOrder, disabledApps]
  );

  const orderedForManager = useMemo(() => {
    const q = appQuery.trim().toLowerCase();
    const inHome = homeOrder
      .map((id) => availableApps.find((a) => a.id === id))
      .filter((a): a is NonNullable<typeof a> => Boolean(a));
    const rest = availableApps.filter((a) => !homeOrder.includes(a.id));
    const all = [...inHome, ...rest];
    if (!q) return all;
    return all.filter((a) => {
      const lbl = (labelOverrides[a.id] || a.name).toLowerCase();
      return lbl.includes(q) || a.keywords.toLowerCase().includes(q);
    });
  }, [appQuery, availableApps, homeOrder, labelOverrides]);

  const dockAppsList = useMemo(
    () =>
      dockOrder
        .map((id) => availableApps.find((a) => a.id === id))
        .filter((a): a is NonNullable<typeof a> => Boolean(a)),
    [availableApps, dockOrder]
  );

  const openSection = (target: SettingsSection) => {
    setSection(target);
    setMobileView('detail');
  };

  const patchProfile = (patch: Partial<UserProfile>) => {
    onUpdateProfile({
      ...profile,
      ...patch,
      primaryPlatform: activePlatform,
      updatedAt: Date.now(),
    });
    setSavedTick(true);
    window.setTimeout(() => setSavedTick(false), 1200);
  };

  const handleAvatarUpload = async (file?: File) => {
    if (!file) return;
    try {
      const dataUrl = await compressAvatarFile(file, 160);
      patchProfile({ avatarUrl: dataUrl, useMessengerAvatar: false });
    } catch {}
  };

  const handleSavePasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = pinDraft.replace(/\D/g, '');
    if (clean.length !== pinModeLen) {
      setPinMsg({ type: 'err', text: `رمز باید دقیقاً ${pinModeLen} رقم باشد.` });
      return;
    }
    if (clean !== pinConfirm.replace(/\D/g, '')) {
      setPinMsg({ type: 'err', text: 'تکرار رمز مطابقت ندارد.' });
      return;
    }
    const ok = await savePasscode(clean);
    if (ok) {
      setPinDraft('');
      setPinConfirm('');
      onPasscodeChanged();
      setPinMsg({ type: 'ok', text: 'رمز ورود با موفقیت فعال شد.' });
    } else {
      setPinMsg({ type: 'err', text: 'ذخیره رمز ناموفق بود.' });
    }
  };

  const handleDisablePasscode = () => {
    removePasscode();
    onPasscodeChanged();
    setPinMsg({ type: 'ok', text: 'رمز ورود غیرفعال شد.' });
  };

  const handleClearLocalData = () => {
    try {
      const keys = Object.keys(localStorage).filter((k) => k.startsWith('eitaaos_'));
      keys.forEach((k) => localStorage.removeItem(k));
    } catch {}
    onResetLayout();
    onPasscodeChanged();
    setConfirmResetData(false);
    setResetDone(true);
    window.setTimeout(() => setResetDone(false), 2000);
  };

  const q = globalQuery.trim().toLowerCase();
  const matches = (keywords: string) => !q || keywords.toLowerCase().includes(q);

  const showProfileRow = matches('پروفایل حساب آیدی اسم سن شهر عکس بله تلگرام ایتا نشست');
  const showSecurityRow = matches('قفل رمز عبور امنیت پسورد pin lock');
  const showAppearanceRow = matches('ظاهر تم پوسته شیشه تیره روشن والپیپر پس زمینه رنگ');
  const showAppsRow = matches('برنامه ها چیدمان داک صفحه اصلی ماژول ترتیب');
  const showSystemRow = matches('صدا افکت روشنایی نور حافظه آپدیت نسخه سیستم عمومی');

  // Authentic iOS Inset Grouped Sidebar / Root List
  const renderRootList = () => (
    <div className="space-y-5 pb-6">
      {/* iOS Large Title & Search */}
      <div className="space-y-3 px-0.5">
        <h1 className="text-[28px] font-extrabold tracking-tight leading-none">تنظیمات</h1>
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={globalQuery}
            onChange={(e) => setGlobalQuery(e.target.value)}
            placeholder="جستجو در تنظیمات"
            aria-label="جستجو در تنظیمات"
            className="w-full pr-9 pl-3 py-2 rounded-[12px] bg-slate-200/75 dark:bg-white/[0.09] text-sm placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40 transition-shadow"
          />
        </div>
      </div>

      {/* Apple Account / Unified Profile Inset Card */}
      {showProfileRow && (
        <button
          type="button"
          onClick={() => openSection('profile')}
          className={`w-full rounded-[16px] px-3.5 py-3 flex items-center gap-3.5 text-right transition-colors ${
            section === 'profile'
              ? 'bg-white dark:bg-[#1c1c1e] ring-1 ring-sky-500/40 lg:bg-sky-500/12 lg:dark:bg-sky-500/18'
              : 'bg-white dark:bg-[#1c1c1e] hover:bg-slate-50 dark:hover:bg-[#252528]'
          } shadow-[0_1px_2px_rgba(0,0,0,0.04)]`}
        >
          <PlatformAvatar
            name={profile.displayName}
            avatarUrl={effectiveAvatar}
            avatarColor={profile.avatarColor}
            platform={activePlatform}
            size="lg"
            shape="circle"
            dotBorderClass="ring-white dark:ring-[#1c1c1e]"
          />
          <div className="min-w-0 flex-1">
            <div className="text-[16px] font-bold leading-snug truncate">{profile.displayName}</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
              حساب واحد · {detected.autoDetected ? detected.sourceLabel : `پلتفرم ${primaryMeta.name}`}
            </div>
          </div>
          <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" />
        </button>
      )}

      {/* Group 1: Security & Quick Lock */}
      {showSecurityRow && (
        <div className="rounded-[16px] bg-white dark:bg-[#1c1c1e] divide-y divide-slate-200/75 dark:divide-white/[0.08] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <button
            type="button"
            onClick={() => openSection('security')}
            className={`w-full px-3.5 py-2.5 flex items-center gap-3 text-right transition-colors ${
              section === 'security'
                ? 'lg:bg-sky-500/12 lg:dark:bg-sky-500/18'
                : 'hover:bg-slate-50 dark:hover:bg-[#252528]'
            }`}
          >
            <IosSettingIcon bg="bg-rose-500" icon={Lock} />
            <span className="text-[14px] font-medium flex-1">قفل و رمز عبور</span>
            <span className="text-[12px] text-slate-400">
              {passcodeEnabled ? `${passcodeLength} رقمی` : 'خاموش'}
            </span>
            <ChevronLeft className="w-4 h-4 text-slate-400/80 shrink-0" />
          </button>
          <button
            type="button"
            onClick={onLockScreen}
            className="w-full px-3.5 py-2.5 flex items-center gap-3 text-right hover:bg-slate-50 dark:hover:bg-[#252528] transition-colors"
          >
            <IosSettingIcon bg="bg-slate-600" icon={ShieldCheck} />
            <span className="text-[14px] font-medium flex-1">قفل کردن فوری صفحه</span>
            <ChevronLeft className="w-4 h-4 text-slate-400/80 shrink-0" />
          </button>
        </div>
      )}

      {/* Group 2: Display, Wallpaper & Apps */}
      {(showAppearanceRow || showAppsRow) && (
        <div className="rounded-[16px] bg-white dark:bg-[#1c1c1e] divide-y divide-slate-200/75 dark:divide-white/[0.08] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          {showAppearanceRow && (
            <button
              type="button"
              onClick={() => openSection('appearance')}
              className={`w-full px-3.5 py-2.5 flex items-center gap-3 text-right transition-colors ${
                section === 'appearance'
                  ? 'lg:bg-sky-500/12 lg:dark:bg-sky-500/18'
                  : 'hover:bg-slate-50 dark:hover:bg-[#252528]'
              }`}
            >
              <IosSettingIcon bg="bg-indigo-500" icon={Palette} />
              <span className="text-[14px] font-medium flex-1">نمایشگر و ظاهر</span>
              <span className="text-[12px] text-slate-400">{THEME_LABEL[themeMode]}</span>
              <ChevronLeft className="w-4 h-4 text-slate-400/80 shrink-0" />
            </button>
          )}
          {showAppsRow && (
            <>
              <button
                type="button"
                onClick={() => openSection('apps')}
                className={`w-full px-3.5 py-2.5 flex items-center gap-3 text-right transition-colors ${
                  section === 'apps'
                    ? 'lg:bg-sky-500/12 lg:dark:bg-sky-500/18'
                    : 'hover:bg-slate-50 dark:hover:bg-[#252528]'
                }`}
              >
                <IosSettingIcon bg="bg-emerald-500" icon={LayoutGrid} />
                <span className="text-[14px] font-medium flex-1">صفحه اصلی و برنامه‌ها</span>
                <span className="text-[12px] text-slate-400 font-num">{homeVisibleCount}</span>
                <ChevronLeft className="w-4 h-4 text-slate-400/80 shrink-0" />
              </button>
              <button
                type="button"
                onClick={onEnterEditMode}
                className="w-full px-3.5 py-2.5 flex items-center gap-3 text-right hover:bg-slate-50 dark:hover:bg-[#252528] transition-colors"
              >
                <IosSettingIcon bg="bg-sky-500" icon={Sparkles} />
                <span className="text-[14px] font-medium flex-1">چیدمان زنده آیکون‌ها</span>
                <ChevronLeft className="w-4 h-4 text-slate-400/80 shrink-0" />
              </button>
            </>
          )}
        </div>
      )}

      {/* Group 3: Sound & General System */}
      {showSystemRow && (
        <div className="rounded-[16px] bg-white dark:bg-[#1c1c1e] divide-y divide-slate-200/75 dark:divide-white/[0.08] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          <div className="w-full px-3.5 py-2 flex items-center gap-3 text-right">
            <IosSettingIcon bg="bg-orange-500" icon={soundEnabled ? Volume2 : VolumeX} />
            <span className="text-[14px] font-medium flex-1">افکت‌های صوتی</span>
            <IosSwitch checked={soundEnabled} onChange={onToggleSound} label="افکت‌های صوتی" />
          </div>
          <button
            type="button"
            onClick={() => openSection('system')}
            className={`w-full px-3.5 py-2.5 flex items-center gap-3 text-right transition-colors ${
              section === 'system'
                ? 'lg:bg-sky-500/12 lg:dark:bg-sky-500/18'
                : 'hover:bg-slate-50 dark:hover:bg-[#252528]'
            }`}
          >
            <IosSettingIcon bg="bg-slate-500" icon={Info} />
            <span className="text-[14px] font-medium flex-1">عمومی و سیستم</span>
            <span className="text-[12px] text-slate-400 font-mono-num">OS 3.0</span>
            <ChevronLeft className="w-4 h-4 text-slate-400/80 shrink-0" />
          </button>
        </div>
      )}

      {!showProfileRow && !showSecurityRow && !showAppearanceRow && !showAppsRow && !showSystemRow && (
        <div className="text-center py-8 text-xs text-slate-400">
          موردی برای «{globalQuery}» پیدا نشد.
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-full h-full bg-[#f2f2f7] dark:bg-[#090b10] text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row overflow-hidden">
      {/* Desktop Split Sidebar (RTL Right Column) */}
      <aside className="hidden lg:flex flex-col w-[320px] shrink-0 border-l border-slate-200/90 dark:border-white/[0.08] bg-[#f2f2f7] dark:bg-[#0d1017] p-4 overflow-y-auto no-scrollbar">
        {renderRootList()}
      </aside>

      {/* Mobile Root List View */}
      {mobileView === 'list' && (
        <div className="lg:hidden flex-1 overflow-y-auto no-scrollbar px-4 pt-5">
          {renderRootList()}
        </div>
      )}

      {/* Detail Pane (Always visible on desktop, drill-down on mobile) */}
      <div
        className={`flex-1 min-h-0 overflow-y-auto no-scrollbar ${
          mobileView === 'list' ? 'hidden lg:block' : 'block'
        }`}
      >
        {/* Mobile iOS Back Bar */}
        <div className="lg:hidden sticky top-0 z-10 px-3 py-2.5 bg-[#f2f2f7]/90 dark:bg-[#090b10]/90 backdrop-blur-xl border-b border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between">
          <button
            type="button"
            onClick={() => setMobileView('list')}
            className="inline-flex items-center gap-0.5 text-sm font-semibold text-sky-500 active:opacity-60"
          >
            <ChevronRight className="w-5 h-5" />
            <span>تنظیمات</span>
          </button>
          <span className="text-sm font-bold">{SECTION_TITLE[section]}</span>
          <span className="w-16" aria-hidden="true" />
        </div>

        <div className="max-w-2xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6 pb-10">
          {/* Desktop Section Header */}
          <div className="hidden lg:flex items-center justify-between gap-3">
            <h2 className="text-2xl font-extrabold tracking-tight">{SECTION_TITLE[section]}</h2>
            {section === 'profile' && savedTick && (
              <span className="text-xs font-semibold text-emerald-500 inline-flex items-center gap-1">
                <Check className="w-4 h-4" />
                ذخیره شد
              </span>
            )}
            {section === 'apps' && (
              <button
                type="button"
                onClick={onResetLayout}
                className="h-8 px-3 rounded-full bg-slate-200/80 dark:bg-white/10 hover:bg-slate-300/80 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>بازنشانی چیدمان</span>
              </button>
            )}
          </div>

          {/* ================= 1. APPLE ACCOUNT / UNIFIED PROFILE ================= */}
          {section === 'profile' && (
            <div className="space-y-5">
              {/* Centered Apple Account Hero */}
              <div className="flex flex-col items-center text-center gap-2.5 pt-1 pb-2">
                <PlatformAvatar
                  name={profile.displayName}
                  avatarUrl={effectiveAvatar}
                  avatarColor={profile.avatarColor}
                  platform={activePlatform}
                  size="xl"
                  shape="circle"
                  dotBorderClass="ring-[#f2f2f7] dark:ring-[#090b10]"
                />
                <div className="space-y-0.5">
                  <div className="text-xl font-extrabold">{profile.displayName}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center justify-center gap-1.5">
                    {profile.handle && (
                      <span className="font-mono-num" dir="ltr">
                        @{profile.handle.replace(/^@+/, '')}
                      </span>
                    )}
                    {profile.handle && <span>·</span>}
                    <span className="inline-flex items-center gap-1">
                      <span className={`w-2 h-2 rounded-full ${primaryMeta.dotClass}`} />
                      {detected.sourceLabel}
                    </span>
                  </div>
                </div>

                {/* Photo actions + Color Dots */}
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="px-3.5 py-1.5 rounded-full bg-sky-500/12 hover:bg-sky-500/20 text-sky-600 dark:text-sky-300 text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>تغییر عکس</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => patchProfile({ useMessengerAvatar: !profile.useMessengerAvatar })}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                      profile.useMessengerAvatar
                        ? 'bg-emerald-500/18 text-emerald-600 dark:text-emerald-300'
                        : 'bg-slate-200/80 dark:bg-white/10 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>{profile.useMessengerAvatar ? `عکس ${primaryMeta.name} فعال` : `عکس ${primaryMeta.name}`}</span>
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleAvatarUpload(e.target.files?.[0])}
                  />
                </div>
                <div className="flex items-center gap-2 pt-1">
                  {AVATAR_GRADIENTS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label="رنگ آواتار"
                      onClick={() => patchProfile({ avatarColor: c, avatarUrl: undefined, useMessengerAvatar: false })}
                      className={`w-5 h-5 rounded-full transition-transform ${
                        !effectiveAvatar && profile.avatarColor === c ? 'scale-125 ring-2 ring-sky-400' : 'hover:scale-110'
                      }`}
                      style={{ background: c }}
                    />
                  ))}
                </div>
              </div>

              {/* Inset Grouped Profile Fields */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-3">
                  اطلاعات هویتی
                </div>
                <div className="rounded-[16px] bg-white dark:bg-[#1c1c1e] divide-y divide-slate-200/75 dark:divide-white/[0.08] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                  <label className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className="text-[13px] font-medium text-slate-600 dark:text-slate-300 shrink-0">نام نمایشی</span>
                    <input
                      value={profile.displayName}
                      onChange={(e) => patchProfile({ displayName: e.target.value })}
                      maxLength={28}
                      className="flex-1 min-w-0 text-left bg-transparent text-[13px] font-semibold focus:outline-none"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className="text-[13px] font-medium text-slate-600 dark:text-slate-300 shrink-0">آیدی (Handle)</span>
                    <input
                      value={profile.handle}
                      onChange={(e) => patchProfile({ handle: normalizeHandle(e.target.value) })}
                      maxLength={24}
                      dir="ltr"
                      placeholder="@your_id"
                      className="flex-1 min-w-0 text-left bg-transparent text-[13px] font-mono-num text-sky-600 dark:text-sky-400 focus:outline-none"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className="text-[13px] font-medium text-slate-600 dark:text-slate-300 shrink-0">سن</span>
                    <input
                      type="number"
                      min={13}
                      max={99}
                      value={profile.age ?? ''}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        patchProfile({ age: Number.isFinite(n) && n >= 13 && n <= 99 ? Math.round(n) : null });
                      }}
                      placeholder="اختیاری"
                      className="w-24 text-left bg-transparent text-[13px] font-num focus:outline-none"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className="text-[13px] font-medium text-slate-600 dark:text-slate-300 shrink-0">محدوده / شهر</span>
                    <select
                      value={profile.city}
                      onChange={(e) => patchProfile({ city: e.target.value })}
                      className="bg-transparent text-[13px] font-semibold focus:outline-none text-left"
                    >
                      {IRAN_CITIES.map((c) => (
                        <option key={c} value={c} className="bg-white dark:bg-slate-900">
                          {c}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="px-4 py-3 space-y-1">
                    <span className="text-[13px] font-medium text-slate-600 dark:text-slate-300">درباره من</span>
                    <textarea
                      rows={2}
                      maxLength={140}
                      value={profile.bio}
                      onChange={(e) => patchProfile({ bio: e.target.value })}
                      placeholder="یک توضیح کوتاه..."
                      className="w-full bg-transparent text-[13px] resize-none focus:outline-none placeholder:text-slate-400"
                    />
                  </div>
                </div>
              </div>

              {/* Auto-Detected Multi-Messenger Sessions (Read-only detection, no manual badge picker) */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-3">
                  نشست‌های متصل (تشخیص خودکار)
                </div>
                <div className="rounded-[16px] bg-white dark:bg-[#1c1c1e] divide-y divide-slate-200/75 dark:divide-white/[0.08] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                  {(['eitaa', 'telegram', 'bale'] as MessengerPlatform[]).map((p) => {
                    const meta = PLATFORM_META[p];
                    const isCurrent = activePlatform === p;
                    const session = profile.sessions.find((s) => s.platform === p);
                    const connected = isCurrent || Boolean(session?.connected);
                    return (
                      <div key={p} className="px-4 py-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className={`w-3 h-3 rounded-full ${meta.dotClass} shrink-0 shadow-sm`} />
                          <div className="min-w-0">
                            <div className="text-[14px] font-semibold">{meta.name}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {isCurrent
                                ? detected.autoDetected
                                  ? 'شناسایی‌شده به‌صورت خودکار'
                                  : 'نشست پیش‌فرض مرورگر'
                                : connected
                                  ? 'متصل'
                                  : 'با ورود از این پیام‌رسان خودکار متصل می‌شود'}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`text-[11px] font-bold px-2.5 py-1 rounded-full shrink-0 ${
                            isCurrent
                              ? meta.badgeClass + ' border'
                              : connected
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                                : 'text-slate-400'
                          }`}
                        >
                          {isCurrent ? 'فعال' : connected ? 'متصل' : '—'}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 px-3 leading-relaxed">
                  رنگ دایره کنار آواتار شما به‌صورت خودکار بر اساس پیام‌رسانی که مینی‌اپ را از داخل آن باز کرده‌اید (زرد ایتا، آبی تلگرام، سبز بله) تنظیم می‌شود.
                </p>
              </div>
            </div>
          )}

          {/* ================= 2. SECURITY & PASSCODE ================= */}
          {section === 'security' && (
            <div className="space-y-5">
              <div className="rounded-[16px] bg-white dark:bg-[#1c1c1e] divide-y divide-slate-200/75 dark:divide-white/[0.08] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                <div className="px-4 py-3.5 flex items-center gap-3">
                  <IosSettingIcon bg="bg-rose-500" icon={ShieldCheck} />
                  <div className="flex-1 min-w-0">
                    <div className="text-[14px] font-semibold">وضعیت قفل مینی‌اپ</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {passcodeEnabled ? `رمز ${passcodeLength} رقمی (ذخیره‌سازی هش‌شده SHA-256)` : 'فعلاً رمز عبوری تنظیم نشده است'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onLockScreen}
                    className="px-3 py-1.5 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-[11px] font-bold shrink-0"
                  >
                    پیش‌نمایش قفل
                  </button>
                </div>
              </div>

              <form onSubmit={handleSavePasscode} className="space-y-2">
                <div className="flex items-center justify-between px-3">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {passcodeEnabled ? 'تغییر رمز عبور' : 'تنظیم رمز عبور جدید'}
                  </span>
                  <div className="inline-flex p-0.5 rounded-lg bg-slate-200/80 dark:bg-white/10 text-[11px] font-bold">
                    {([4, 6] as const).map((len) => (
                      <button
                        key={len}
                        type="button"
                        onClick={() => {
                          setPinModeLen(len);
                          setPinDraft('');
                          setPinConfirm('');
                        }}
                        className={`px-2.5 py-0.5 rounded-md transition-colors ${
                          pinModeLen === len ? 'bg-white dark:bg-sky-500 text-slate-950 shadow-sm' : 'text-slate-500'
                        }`}
                      >
                        {len} رقمی
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-[16px] bg-white dark:bg-[#1c1c1e] divide-y divide-slate-200/75 dark:divide-white/[0.08] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                  <label className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className="text-[13px] font-medium flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-sky-500" />
                      <span>رمز جدید</span>
                    </span>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={pinModeLen}
                      value={pinDraft}
                      onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, '').slice(0, pinModeLen))}
                      placeholder={`${pinModeLen} رقم`}
                      dir="ltr"
                      className="w-28 text-left bg-transparent text-base font-mono-num tracking-[0.35em] focus:outline-none"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className="text-[13px] font-medium">تکرار رمز</span>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={pinModeLen}
                      value={pinConfirm}
                      onChange={(e) => setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, pinModeLen))}
                      placeholder={`${pinModeLen} رقم`}
                      dir="ltr"
                      className="w-28 text-left bg-transparent text-base font-mono-num tracking-[0.35em] focus:outline-none"
                    />
                  </label>
                </div>

                {pinMsg && (
                  <div className={`text-xs font-semibold px-3 ${pinMsg.type === 'ok' ? 'text-emerald-500' : 'text-rose-500'}`}>
                    {pinMsg.text}
                  </div>
                )}

                <div className="rounded-[16px] bg-white dark:bg-[#1c1c1e] divide-y divide-slate-200/75 dark:divide-white/[0.08] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                  <button
                    type="submit"
                    className="w-full px-4 py-3 text-[14px] font-bold text-sky-500 hover:bg-slate-50 dark:hover:bg-[#252528] text-right transition-colors"
                  >
                    ذخیره و فعال‌سازی رمز
                  </button>
                  {passcodeEnabled && (
                    <button
                      type="button"
                      onClick={handleDisablePasscode}
                      className="w-full px-4 py-3 text-[14px] font-bold text-rose-500 hover:bg-slate-50 dark:hover:bg-[#252528] text-right transition-colors"
                    >
                      غیرفعال کردن رمز ورود
                    </button>
                  )}
                </div>
              </form>
            </div>
          )}

          {/* ================= 3. APPEARANCE & DISPLAY ================= */}
          {section === 'appearance' && (
            <div className="space-y-5">
              {/* Theme Picker (Authentic iOS Appearance Cards) */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-3">ظاهر</div>
                <div className="rounded-[16px] bg-white dark:bg-[#1c1c1e] p-4 grid grid-cols-3 gap-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                  {(
                    [
                      { id: 'light' as ThemeMode, label: 'روشن', icon: Sun, preview: 'from-sky-100 via-slate-50 to-white' },
                      { id: 'dark' as ThemeMode, label: 'تیره', icon: Moon, preview: 'from-slate-800 via-slate-900 to-black' },
                      { id: 'glass' as ThemeMode, label: 'شیشه‌ای', icon: Sparkles, preview: 'from-cyan-400/55 via-indigo-500/50 to-slate-950' },
                    ]
                  ).map((t) => {
                    const Icon = t.icon;
                    const active = themeMode === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onChangeTheme(t.id)}
                        className="flex flex-col items-center gap-2 group"
                      >
                        <div
                          className={`w-full aspect-[4/3] rounded-[14px] bg-gradient-to-br ${t.preview} border-2 p-2 flex flex-col justify-between transition-all ${
                            active ? 'border-sky-500 scale-[1.03] shadow-md' : 'border-slate-200 dark:border-white/10'
                          }`}
                        >
                          <Icon className={`w-4 h-4 ${t.id === 'light' ? 'text-amber-500' : 'text-white'}`} />
                          <div className={`h-2 w-10 rounded-full ${t.id === 'light' ? 'bg-slate-900/15' : 'bg-white/30'}`} />
                        </div>
                        <span className={`text-xs font-semibold ${active ? 'text-sky-500' : 'text-slate-600 dark:text-slate-300'}`}>
                          {t.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Brightness Slider Inset Row */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-3">روشنایی</div>
                <div className="rounded-[16px] bg-white dark:bg-[#1c1c1e] px-4 py-3.5 flex items-center gap-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                  <Sun className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type="range"
                    min={50}
                    max={100}
                    value={brightness}
                    onChange={(e) => onChangeBrightness(Number(e.target.value))}
                    aria-label="روشنایی صفحه"
                    className="ios-slider flex-1"
                  />
                  <span className="text-xs font-mono-num text-slate-500 w-9 text-left">{brightness}%</span>
                </div>
              </div>

              {/* Wallpaper Picker */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-3">تصویر پس‌زمینه</div>
                <div className="rounded-[16px] bg-white dark:bg-[#1c1c1e] p-4 grid grid-cols-2 sm:grid-cols-3 gap-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                  {WALLPAPERS.map((wp) => {
                    const active = wp.id === wallpaper;
                    return (
                      <button
                        key={wp.id}
                        type="button"
                        onClick={() => onChangeWallpaper(wp.id)}
                        className={`relative rounded-[14px] overflow-hidden aspect-[4/3] border-2 transition-all ${
                          active ? 'border-sky-500 scale-[1.02] shadow-md' : 'border-transparent hover:border-slate-300 dark:hover:border-white/25'
                        }`}
                        style={wp.style}
                      >
                        {wp.preview && (
                          <img
                            src={wp.preview}
                            alt={wp.label}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        )}
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-2 text-right">
                          <span className="text-[11px] font-semibold text-white">{wp.label}</span>
                        </div>
                        {active && (
                          <span className="absolute top-2 left-2 w-5 h-5 rounded-full bg-sky-500 text-white flex items-center justify-center shadow">
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ================= 4. HOME SCREEN & APPS ================= */}
          {section === 'apps' && (
            <div className="space-y-5">
              {/* Quick Actions Group */}
              <div className="rounded-[16px] bg-white dark:bg-[#1c1c1e] divide-y divide-slate-200/75 dark:divide-white/[0.08] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                <button
                  type="button"
                  onClick={onEnterEditMode}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 text-right hover:bg-slate-50 dark:hover:bg-[#252528]"
                >
                  <span className="text-[14px] font-semibold text-sky-500">شروع جابه‌جایی زنده روی صفحه اصلی</span>
                  <ChevronLeft className="w-4 h-4 text-slate-400" />
                </button>
                <button
                  type="button"
                  onClick={onResetLayout}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 text-right hover:bg-slate-50 dark:hover:bg-[#252528]"
                >
                  <span className="text-[14px] font-medium">بازنشانی چیدمان به حالت پیش‌فرض</span>
                  <RotateCcw className="w-4 h-4 text-slate-400" />
                </button>
              </div>

              {/* Custom Modular Apps from Admin */}
              {customApps.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-3">
                    ماژول‌های افزوده‌شده توسط مدیر
                  </div>
                  <div className="rounded-[16px] bg-white dark:bg-[#1c1c1e] divide-y divide-slate-200/75 dark:divide-white/[0.08] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                    {customApps.map((mod) => (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => onOpenCustomApp?.(mod)}
                        className="w-full px-4 py-2.5 flex items-center gap-3 text-right hover:bg-slate-50 dark:hover:bg-[#252528]"
                      >
                        <span
                          className="w-8 h-8 rounded-[9px] flex items-center justify-center text-white text-xs font-black shrink-0"
                          style={{ background: mod.iconColor }}
                        >
                          {mod.name.slice(0, 1)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-[13px] font-semibold truncate">{mod.name}</div>
                          <div className="text-[11px] text-slate-500 truncate">v{mod.version} · {mod.description}</div>
                        </div>
                        <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Dock Group */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between px-3">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">داک پایین صفحه</span>
                  <span className="text-[11px] text-slate-400 font-num">{dockAppsList.length} از ۵</span>
                </div>
                <div className="rounded-[16px] bg-white dark:bg-[#1c1c1e] divide-y divide-slate-200/75 dark:divide-white/[0.08] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                  {dockAppsList.map((app, idx) => (
                    <div key={app.id} className="px-3.5 py-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-[9px] overflow-hidden shrink-0">
                          <IosAppGlyph id={app.id} />
                        </div>
                        <span className="text-[13px] font-medium truncate">{labelOverrides[app.id] || app.name}</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onMoveDockApp(app.id, -1)}
                          disabled={idx === 0}
                          aria-label="حرکت به بالا"
                          className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-white/[0.08] flex items-center justify-center disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onMoveDockApp(app.id, 1)}
                          disabled={idx === dockAppsList.length - 1}
                          aria-label="حرکت به پایین"
                          className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-white/[0.08] flex items-center justify-center disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleDockApp(app.id)}
                          disabled={dockAppsList.length <= 1}
                          className="h-7 px-2.5 rounded-lg text-rose-500 text-[11px] font-bold disabled:opacity-30 hover:bg-rose-500/10"
                        >
                          حذف
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* All Apps Inset List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between px-3">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">همه برنامه‌ها</span>
                  <span className="text-[11px] text-slate-400 font-num">{homeVisibleCount} فعال</span>
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    value={appQuery}
                    onChange={(e) => setAppQuery(e.target.value)}
                    placeholder="جستجو در برنامه‌ها..."
                    className="w-full pr-9 pl-3 py-2 rounded-[12px] bg-slate-200/75 dark:bg-white/[0.09] text-xs focus:outline-none"
                  />
                </div>
                <div className="rounded-[16px] bg-white dark:bg-[#1c1c1e] divide-y divide-slate-200/75 dark:divide-white/[0.08] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                  {orderedForManager.map((app) => {
                    const manifest = CORE_APP_REGISTRY.find((m) => m.id === app.id);
                    const modVer = siteConfig?.appModuleOverrides?.[app.id]?.version || manifest?.version || '1.0.0';
                    const homeIdx = homeOrder.indexOf(app.id);
                    const inHome = homeIdx >= 0;
                    const inDock = dockOrder.includes(app.id);
                    const label = labelOverrides[app.id] || app.name;
                    return (
                      <div key={app.id} className="px-3.5 py-2 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenApp(app.id)}
                          className="flex items-center gap-2.5 min-w-0 text-right flex-1"
                        >
                          <div className="w-8 h-8 rounded-[9px] overflow-hidden shrink-0">
                            <IosAppGlyph id={app.id} />
                          </div>
                          <div className="min-w-0">
                            <div className="text-[13px] font-medium truncate">{label}</div>
                            <div className="text-[10px] text-slate-400 flex items-center gap-1">
                              <span>{CATEGORY_LABEL[app.category] || 'برنامه'}</span>
                              <span>·</span>
                              <span className="font-mono-num">v{modVer}</span>
                            </div>
                          </div>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          {inHome && !appQuery.trim() && (
                            <>
                              <button
                                type="button"
                                onClick={() => onMoveHomeApp(app.id, -1)}
                                disabled={homeIdx <= 0}
                                aria-label={`بالا بردن ${label}`}
                                className="w-6 h-6 rounded-md bg-slate-100 dark:bg-white/[0.08] flex items-center justify-center disabled:opacity-25"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onMoveHomeApp(app.id, 1)}
                                disabled={homeIdx === homeOrder.length - 1}
                                aria-label={`پایین آوردن ${label}`}
                                className="w-6 h-6 rounded-md bg-slate-100 dark:bg-white/[0.08] flex items-center justify-center disabled:opacity-25"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => onToggleDockApp(app.id)}
                            title={inDock ? 'حذف از داک' : 'افزودن به داک'}
                            className={`h-6 px-1.5 rounded-md text-[10px] font-bold inline-flex items-center gap-0.5 ${
                              inDock ? 'bg-amber-400/20 text-amber-600 dark:text-amber-300' : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-white/[0.08]'
                            }`}
                          >
                            <Pin className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleHomeApp(app.id)}
                            disabled={app.id === 'settings' && inHome}
                            title={inHome ? 'پنهان از صفحه اصلی' : 'نمایش در صفحه اصلی'}
                            className={`h-6 px-2 rounded-md text-[10px] font-bold inline-flex items-center gap-1 disabled:opacity-30 ${
                              inHome
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                                : 'bg-slate-200/70 dark:bg-white/[0.08] text-slate-500'
                            }`}
                          >
                            {inHome ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ================= 5. GENERAL & SYSTEM ================= */}
          {section === 'system' && (
            <div className="space-y-5">
              {updateNotice && (
                <div className="rounded-[16px] bg-sky-500/12 border border-sky-400/30 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-bold text-sky-600 dark:text-sky-300">
                      {updateNotice.title} (v{updateNotice.version})
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{updateNotice.changelog}</p>
                  </div>
                  {onApplyUpdate && (
                    <button
                      type="button"
                      onClick={onApplyUpdate}
                      className="px-4 py-1.5 rounded-full bg-sky-500 text-white text-xs font-bold"
                    >
                      به‌روزرسانی
                    </button>
                  )}
                </div>
              )}

              {/* About Inset Group */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 px-3">درباره سیستم</div>
                <div className="rounded-[16px] bg-white dark:bg-[#1c1c1e] divide-y divide-slate-200/75 dark:divide-white/[0.08] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04)] text-[13px]">
                  <div className="px-4 py-3 flex items-center justify-between">
                    <span className="font-medium">نسخه سیستم‌عامل</span>
                    <span className="font-mono-num text-slate-500 dark:text-slate-400">OS 3.0</span>
                  </div>
                  <div className="px-4 py-3 flex items-center justify-between">
                    <span className="font-medium">شماره ساخت (Build)</span>
                    <span className="font-mono-num text-slate-500 dark:text-slate-400">{siteConfig?.version ?? 1}</span>
                  </div>
                  <div className="px-4 py-3 flex items-center justify-between">
                    <span className="font-medium">پلتفرم شناسایی‌شده</span>
                    <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                      <span className={`w-2 h-2 rounded-full ${primaryMeta.dotClass}`} />
                      {detected.sourceLabel}
                    </span>
                  </div>
                </div>
              </div>

              {/* Sound & Display Quick Rows */}
              <div className="rounded-[16px] bg-white dark:bg-[#1c1c1e] divide-y divide-slate-200/75 dark:divide-white/[0.08] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                  <span className="text-[13px] font-medium">افکت‌های صوتی</span>
                  <IosSwitch checked={soundEnabled} onChange={onToggleSound} label="افکت‌های صوتی" />
                </div>
                <div className="px-4 py-3 flex items-center gap-3">
                  <span className="text-[13px] font-medium shrink-0">روشنایی</span>
                  <input
                    type="range"
                    min={50}
                    max={100}
                    value={brightness}
                    onChange={(e) => onChangeBrightness(Number(e.target.value))}
                    aria-label="روشنایی صفحه"
                    className="ios-slider flex-1"
                  />
                  <span className="text-xs font-mono-num text-slate-400 w-9 text-left">{brightness}%</span>
                </div>
              </div>

              {/* Reset Data Inset Group */}
              <div className="rounded-[16px] bg-white dark:bg-[#1c1c1e] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                {resetDone ? (
                  <div className="px-4 py-3 text-[13px] font-semibold text-emerald-500 inline-flex items-center gap-1.5">
                    <Check className="w-4 h-4" />
                    تنظیمات و چیدمان بازنشانی شد
                  </div>
                ) : confirmResetData ? (
                  <div className="px-4 py-3 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={handleClearLocalData}
                      className="px-3.5 py-1.5 rounded-full bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      تأیید بازنشانی
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResetData(false)}
                      className="px-3 py-1.5 rounded-full bg-slate-200 dark:bg-white/10 text-xs font-semibold"
                    >
                      انصراف
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmResetData(true)}
                    className="w-full px-4 py-3 text-[14px] font-semibold text-rose-500 hover:bg-slate-50 dark:hover:bg-[#252528] text-right transition-colors"
                  >
                    بازنشانی کامل تنظیمات محلی
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
