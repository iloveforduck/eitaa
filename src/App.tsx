import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  Check,
  ChevronRight,
  CloudSun,
  Megaphone,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Timer,
  TrendingUp,
  Wrench,
  X,
} from 'lucide-react';
import { GENERATED_ASSETS } from './data/assets';
import { MUSIC_TRACKS, type AnimeSeries } from './data/content';
import type { AppId, CustomModuleApp, SiteConfig, ThemeMode, WallpaperId } from './types/os';
import { PLATFORM_META, type UserProfile } from './types/profile';
import { initEitaaSDK, syncEitaaBackButton, triggerHaptic, type EitaaUser } from './utils/eitaa';
import { apiUrl, webSocketUrl } from './utils/api';
import { getActiveCustomApps } from './data/appRegistry';
import {
  getEffectiveAvatarUrl,
  loadUserProfile,
  saveUserProfile,
  toPublicPlayerProfile,
} from './utils/profileStore';
import { getPasscodeInfo } from './utils/passcodeStore';
import { musicEngine, type MusicTrack } from './utils/musicEngine';
import { playWin, setSfxMuted } from './utils/soundFx';
import { AppIconButton, OS_APPS } from './components/os/AppIcon';
import { IosAppGlyph } from './components/os/IosGlyphs';
import { ControlCenter } from './components/os/ControlCenter';
import { DynamicIsland } from './components/os/DynamicIsland';
import { LockScreen } from './components/os/LockScreen';
import { PlatformAvatar } from './components/os/PlatformAvatar';
import { ProfileOnboarding } from './components/os/ProfileOnboarding';
import { UpdateBanner } from './components/os/UpdateBanner';
import { CustomModuleFrame } from './components/apps/CustomModuleFrame';
import type { SettingsSection } from './components/apps/SettingsApp';

const APP_LOADERS = {
  weather: () => import('./components/apps/WeatherApp'),
  markets: () => import('./components/apps/MarketsApp'),
  clock: () => import('./components/apps/ClockApp'),
  calculator: () => import('./components/apps/CalculatorApp'),
  notes: () => import('./components/apps/NotesApp'),
  settings: () => import('./components/apps/SettingsApp'),
  music: () => import('./components/apps/MusicApp'),
  anime: () => import('./components/apps/AnimeApp'),
  games: () => import('./components/games/GamesHubApp'),
  spy: () => import('./components/games/SpyOnlineApp'),
  hextris: () => import('./components/games/GameHextris'),
  tetris: () => import('./components/games/GameTetris'),
  tower: () => import('./components/games/GameTower'),
  xo: () => import('./components/games/GameXO'),
  breakout: () => import('./components/games/GameBreakout'),
  puzzle2048: () => import('./components/games/Game2048'),
  quiz: () => import('./components/games/QuizApp'),
  dating: () => import('./components/apps/DatingApp'),
  aichat: () => import('./components/apps/AiChatApp'),
  negareno: () => import('./components/games/NegarenoGamesApp'),
  camera: () => import('./components/apps/CameraApp'),
} as const;

const WeatherApp = lazy(() => APP_LOADERS.weather().then((m) => ({ default: m.WeatherApp })));
const MarketsApp = lazy(() => APP_LOADERS.markets().then((m) => ({ default: m.MarketsApp })));
const ClockApp = lazy(() => APP_LOADERS.clock().then((m) => ({ default: m.ClockApp })));
const CalculatorApp = lazy(() => APP_LOADERS.calculator().then((m) => ({ default: m.CalculatorApp })));
const NotesApp = lazy(() => APP_LOADERS.notes().then((m) => ({ default: m.NotesApp })));
const SettingsApp = lazy(() => APP_LOADERS.settings().then((m) => ({ default: m.SettingsApp })));
const MusicApp = lazy(() => APP_LOADERS.music().then((m) => ({ default: m.MusicApp })));
const AnimeApp = lazy(() => APP_LOADERS.anime().then((m) => ({ default: m.AnimeApp })));
const GamesHubApp = lazy(() => APP_LOADERS.games().then((m) => ({ default: m.GamesHubApp })));
const SpyOnlineApp = lazy(() => APP_LOADERS.spy().then((m) => ({ default: m.SpyOnlineApp })));
const GameHextris = lazy(() => APP_LOADERS.hextris().then((m) => ({ default: m.GameHextris })));
const GameTetris = lazy(() => APP_LOADERS.tetris().then((m) => ({ default: m.GameTetris })));
const GameTower = lazy(() => APP_LOADERS.tower().then((m) => ({ default: m.GameTower })));
const GameXO = lazy(() => APP_LOADERS.xo().then((m) => ({ default: m.GameXO })));
const GameBreakout = lazy(() => APP_LOADERS.breakout().then((m) => ({ default: m.GameBreakout })));
const Game2048 = lazy(() => APP_LOADERS.puzzle2048().then((m) => ({ default: m.Game2048 })));
const QuizApp = lazy(() => APP_LOADERS.quiz().then((m) => ({ default: m.QuizApp })));
const DatingApp = lazy(() => APP_LOADERS.dating().then((m) => ({ default: m.DatingApp })));
const AiChatApp = lazy(() => APP_LOADERS.aichat().then((m) => ({ default: m.AiChatApp })));
const NegarenoGamesApp = lazy(() => APP_LOADERS.negareno().then((m) => ({ default: m.NegarenoGamesApp })));
const CameraApp = lazy(() => APP_LOADERS.camera().then((m) => ({ default: m.CameraApp })));

const preloadedApps = new Set<AppId>();
function preloadAppChunk(id: AppId): void {
  if (preloadedApps.has(id)) return;
  preloadedApps.add(id);
  void APP_LOADERS[id]?.().catch(() => {
    preloadedApps.delete(id);
  });
}

const CLOCK_FMT = new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit' });
const DATE_FMT = new Intl.DateTimeFormat('fa-IR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});
const FA_NUM_FMT = new Intl.NumberFormat('fa-IR');

const DEFAULT_DOCK_IDS: AppId[] = ['games', 'spy', 'camera', 'aichat', 'music'];
const DEFAULT_HOME_IDS: AppId[] = [
  'negareno',
  'games',
  'spy',
  'camera',
  'aichat',
  'dating',
  'music',
  'anime',
  'weather',
  'clock',
  'notes',
  'settings',
];
const HOME_ORDER_KEY = 'eitaaos_home_order_v2';
const DOCK_ORDER_KEY = 'eitaaos_dock_order_v2';
const VALID_APP_IDS = new Set<AppId>(OS_APPS.map((a) => a.id));

function readStoredAppOrder(key: string, fallback: AppId[]): AppId[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return fallback;
    const seen = new Set<AppId>();
    const clean: AppId[] = [];
    for (const item of parsed) {
      if (typeof item === 'string' && VALID_APP_IDS.has(item as AppId) && !seen.has(item as AppId)) {
        seen.add(item as AppId);
        clean.push(item as AppId);
      }
    }
    return clean.length > 0 ? clean : fallback;
  } catch {
    return fallback;
  }
}

const INITIAL_SITE_CONFIG: SiteConfig = {
  version: 1,
  updatedAt: Date.now(),
  siteName: 'ایتا او‌اس',
  greetingSubtitle: 'نسخه ویژه با تم شیشه‌ای و بازی‌های منتخب',
  announcementEnabled: false,
  announcementText: '',
  maintenanceMode: false,
  maintenanceMessage: 'سایت در حال به‌روزرسانی است. لطفاً دقایقی دیگر سر بزنید.',
  defaultTheme: 'glass',
  defaultWallpaper: 'glass',
  disabledApps: [],
  appLabelOverrides: {},
  customCss: '',
  featuredSpyBadge: 'آنلاین چندنفره · ویس و چت زنده',
  customMusic: [],
  customAnime: [],
};

export default function App() {
  const [siteConfig, setSiteConfig] = useState<SiteConfig>(INITIAL_SITE_CONFIG);

  // Eitaa Mini App context
  const [eitaaInfo, setEitaaInfo] = useState<{
    inEitaa: boolean;
    user: EitaaUser | null;
    platform: string;
    version: string;
  }>({ inEitaa: false, user: null, platform: 'web', version: '—' });

  const [activeApp, setActiveApp] = useState<AppId | null>(null);
  const [windowClosing, setWindowClosing] = useState(false);
  const [windowContentReady, setWindowContentReady] = useState(false);
  const windowElRef = useRef<HTMLDivElement | null>(null);
  const backdropElRef = useRef<HTMLDivElement | null>(null);
  const windowAnimRef = useRef<Animation | null>(null);
  const backdropAnimRef = useRef<Animation | null>(null);
  const openStartRafRef = useRef<number | null>(null);
  const contentReadyTimerRef = useRef<number | null>(null);
  const windowOriginRef = useRef<{ dx: string; dy: string; s: number }>({
    dx: '0px',
    dy: '18px',
    s: 0.16,
  });
  const closingRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const [deepRoomCode, setDeepRoomCode] = useState<string | undefined>(undefined);

  // Customizable Home & Dock order + iOS jiggle Edit Mode
  const [homeOrder, setHomeOrder] = useState<AppId[]>(() => {
    const saved = readStoredAppOrder(HOME_ORDER_KEY, DEFAULT_HOME_IDS);
    return saved.includes('settings') ? saved : [...saved, 'settings'];
  });
  const [dockOrder, setDockOrder] = useState<AppId[]>(() =>
    readStoredAppOrder(DOCK_ORDER_KEY, DEFAULT_DOCK_IDS).slice(0, 5)
  );
  const [editMode, setEditMode] = useState(false);
  const [draggingId, setDraggingId] = useState<AppId | null>(null);
  const [dropTargetId, setDropTargetId] = useState<AppId | null>(null);
  const draggingIdRef = useRef<AppId | null>(null);

  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem('eitaaos_theme_mode') as ThemeMode | null;
      if (saved === 'dark' || saved === 'light' || saved === 'glass') return saved;
    } catch {}
    return 'glass';
  });

  const [wallpaper, setWallpaper] = useState<WallpaperId>(() => {
    try {
      const saved = localStorage.getItem('eitaaos_wallpaper') as WallpaperId | null;
      if (saved && ['dusk', 'glass', 'ocean', 'desert', 'graphite'].includes(saved)) return saved;
    } catch {}
    return 'glass';
  });

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [brightness, setBrightness] = useState(100);
  const [controlOpen, setControlOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchCategory, setSearchCategory] = useState<'all' | 'games' | 'tools' | 'content'>('all');
  const [islandExpanded, setIslandExpanded] = useState(false);
  const [homeScrolled, setHomeScrolled] = useState(false);
  const [recentApps, setRecentApps] = useState<AppId[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('eitaaos_recent_apps') || '[]');
      if (Array.isArray(saved)) return saved.slice(0, 4) as AppId[];
    } catch {}
    return [];
  });
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  // Unified multi-platform user profile (Eitaa / Telegram / Bale)
  const [profile, setProfile] = useState<UserProfile>(() => loadUserProfile());
  const [settingsInitialSection, setSettingsInitialSection] = useState<SettingsSection>('profile');
  const [customOpenApp, setCustomOpenApp] = useState<CustomModuleApp | null>(null);

  // Passcode & iOS Lock Screen
  const [passcodeState, setPasscodeState] = useState(() => getPasscodeInfo());
  const [isLocked, setIsLocked] = useState(() => getPasscodeInfo().enabled);

  // Live update notification dismissal
  const [dismissedReleaseId, setDismissedReleaseId] = useState<string>(() => {
    try {
      return localStorage.getItem('eitaaos_dismissed_release') || '';
    } catch {
      return '';
    }
  });

  const handleUpdateProfile = useCallback((next: UserProfile) => {
    const saved = saveUserProfile(next);
    setProfile(saved);
  }, []);

  const playerName = profile.displayName;
  const setPlayerName = useCallback(
    (name: string) => {
      setProfile((prev) => saveUserProfile({ ...prev, displayName: name }));
    },
    []
  );

  const publicPlayerProfile = useMemo(() => toPublicPlayerProfile(profile), [profile]);
  const effectiveAvatarUrl = useMemo(() => getEffectiveAvatarUrl(profile), [profile]);

  const refreshPasscodeState = useCallback(() => {
    setPasscodeState(getPasscodeInfo());
  }, []);

  // Live clock state
  const [now, setNow] = useState(() => new Date());

  // Widget summaries
  const [weatherSnap, setWeatherSnap] = useState<{
    city: string;
    temp: number;
    label: string;
    high?: number;
    low?: number;
  }>({
    city: 'تهران',
    temp: 14,
    label: 'نیمه‌ابری',
  });
  const [marketSnap, setMarketSnap] = useState<Array<{ symbol: string; name: string; price: string; change: number }>>([
    { symbol: 'USD', name: 'دلار', price: '۸۲,۴۵۰', change: 1.15 },
    { symbol: 'G18', name: 'طلای ۱۸', price: '۵,۴۸۰,۰۰۰', change: 1.92 },
    { symbol: 'BTC', name: 'بیت‌کوین', price: '$۹۶,۴۲۰', change: 2.34 },
  ]);

  // Global Music Player state (synced with Dynamic Island)
  const extraMusicTracks: MusicTrack[] = useMemo(
    () =>
      siteConfig.customMusic.map((m) => ({
        ...m,
        rootMidi: 60,
        scale: [0, 2, 3, 7, 10],
      })),
    [siteConfig.customMusic]
  );

  const extraAnimeCatalog: AnimeSeries[] = useMemo(
    () =>
      siteConfig.customAnime.map((a) => ({
        ...a,
        characters: [{ name: 'شخصیت اصلی', role: 'نقش اول' }],
        episodes: [{ num: 1, title: 'قسمت اول', duration: '۲۴ دقیقه', subtitleLine: a.synopsis }],
      })),
    [siteConfig.customAnime]
  );

  const allMusicTracks = useMemo(() => [...extraMusicTracks, ...MUSIC_TRACKS], [extraMusicTracks]);

  const [trackIndex, setTrackIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progressSec, setProgressSec] = useState(0);
  const [musicVolume, setMusicVolume] = useState(0.65);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const currentTrack = allMusicTracks[trackIndex % allMusicTracks.length] || MUSIC_TRACKS[0];

  // Global Spy voice indicator in Dynamic Island
  const [spyVoice, setSpyVoice] = useState<{ active: boolean; code?: string }>({ active: false });

  // Global Countdown Timer (synced with ClockApp & Dynamic Island)
  const [timerRemaining, setTimerRemaining] = useState(0);
  const [timerTotal, setTimerTotal] = useState(60);
  const [timerRunning, setTimerRunning] = useState(false);

  // Track last opened app for Dock active dot
  const [lastApp, setLastApp] = useState<AppId | null>(null);

  // Load persisted server SiteConfig + subscribe to live config broadcasts
  useEffect(() => {
    const controller = new AbortController();
    fetch(apiUrl('/api/site/config'), { signal: controller.signal })
      .then((r) => r.json())
      .then((json) => {
        if (json?.config) {
          setSiteConfig(json.config);
          try {
            if (!localStorage.getItem('eitaaos_theme_mode')) setThemeMode(json.config.defaultTheme);
            if (!localStorage.getItem('eitaaos_wallpaper')) setWallpaper(json.config.defaultWallpaper);
          } catch {}
        }
      })
      .catch(() => {});

    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(webSocketUrl());
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === 'site:config' && msg.config) {
            setSiteConfig(msg.config);
          } else if (msg.type === 'welcome' && msg.siteConfig) {
            setSiteConfig(msg.siteConfig);
          }
        } catch {}
      };
    } catch {}
    return () => {
      controller.abort();
      try {
        ws?.close();
      } catch {}
    };
  }, []);

  // Safely inject sanitized Custom CSS from Admin Panel
  useEffect(() => {
    const styleId = 'eitaaos-admin-custom-css';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = siteConfig.customCss || '';
  }, [siteConfig.customCss]);

  // Initialize Eitaa SDK on mount
  useEffect(() => {
    const info = initEitaaSDK();
    setEitaaInfo({
      inEitaa: info.inEitaa,
      user: info.user,
      platform: info.platform,
      version: info.version,
    });
    if (info.user?.first_name) {
      setPlayerName(info.user.first_name);
    }
    if (info.inEitaa && info.colorScheme) {
      setThemeMode(info.colorScheme === 'light' ? 'light' : 'glass');
    }
    if (info.startParam.app) {
      setActiveApp(info.startParam.app);
      if (info.startParam.roomCode) setDeepRoomCode(info.startParam.roomCode);
    }
  }, []);

  // Sync Tailwind dark & Liquid Glass theme classes
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'theme-glass');
    if (themeMode === 'dark') {
      root.classList.add('dark');
    } else if (themeMode === 'glass') {
      root.classList.add('dark', 'theme-glass');
    }
    try {
      localStorage.setItem('eitaaos_theme_mode', themeMode);
    } catch {}
  }, [themeMode]);

  useEffect(() => {
    try {
      localStorage.setItem('eitaaos_wallpaper', wallpaper);
    } catch {}
  }, [wallpaper]);

  useEffect(() => {
    setSfxMuted(!soundEnabled);
  }, [soundEnabled]);

  useEffect(() => {
    try {
      if (playerName.trim()) localStorage.setItem('eitaaos_player_name', playerName.trim());
    } catch {}
  }, [playerName]);

  useEffect(() => {
    try {
      localStorage.setItem(HOME_ORDER_KEY, JSON.stringify(homeOrder));
    } catch {}
  }, [homeOrder]);

  useEffect(() => {
    try {
      localStorage.setItem(DOCK_ORDER_KEY, JSON.stringify(dockOrder));
    } catch {}
  }, [dockOrder]);

  // Eitaa BackButton integration
  useEffect(() => {
    return syncEitaaBackButton(activeApp !== null, () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
  }, [activeApp]);

  // Live clock tick (only re-renders when the minute changes; pauses when hidden)
  useEffect(() => {
    const updateClock = () => {
      const next = new Date();
      setNow((prev) =>
        prev.getMinutes() === next.getMinutes() && prev.getHours() === next.getHours() ? prev : next
      );
    };
    const onVisibility = () => {
      if (!document.hidden) updateClock();
    };
    const id = window.setInterval(() => {
      if (!document.hidden) updateClock();
    }, 10_000);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Fetch initial widget summaries with AbortController cleanup
  useEffect(() => {
    const controller = new AbortController();
    fetch(apiUrl('/api/weather?city=tehran'), { signal: controller.signal })
      .then((r) => r.json())
      .then((json) => {
        const temp = Math.round(json?.data?.current?.temperature_2m ?? 14);
        const code = json?.data?.current?.weather_code ?? 2;
        const label = code === 0 ? 'آفتابی' : code >= 51 ? 'بارانی' : code === 3 ? 'ابری' : 'نیمه‌ابری';
        const rawHigh = json?.data?.daily?.temperature_2m_max?.[0];
        const rawLow = json?.data?.daily?.temperature_2m_min?.[0];
        setWeatherSnap({
          city: json?.cityName || 'تهران',
          temp,
          label,
          high: typeof rawHigh === 'number' ? Math.round(rawHigh) : undefined,
          low: typeof rawLow === 'number' ? Math.round(rawLow) : undefined,
        });
      })
      .catch(() => {});

    fetch(apiUrl('/api/markets'), { signal: controller.signal })
      .then((r) => r.json())
      .then((json) => {
        const items = (json?.items || []) as Array<{ id: string; symbol: string; name: string; price: number; unit: string; change24h: number }>;
        const picked = ['usd', 'gold18', 'btc']
          .map((id) => items.find((x) => x.id === id))
          .filter(Boolean) as typeof items;
        if (picked.length > 0) {
          setMarketSnap(
            picked.map((x) => ({
              symbol: x.symbol,
              name: x.id === 'usd' ? 'دلار' : x.id === 'gold18' ? 'طلای ۱۸' : 'بیت‌کوین',
              price:
                x.unit === 'دلار'
                  ? `$${FA_NUM_FMT.format(Math.round(x.price))}`
                  : FA_NUM_FMT.format(Math.round(x.price)),
              change: x.change24h,
            }))
          );
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  // Music progress ticker
  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      setProgressSec((prev) => {
        if (prev + 1 >= currentTrack.durationSec) {
          if (repeat) {
            musicEngine.start(currentTrack, 0);
            return 0;
          }
          const nextIdx = shuffle
            ? Math.floor(Math.random() * allMusicTracks.length)
            : (trackIndex + 1) % allMusicTracks.length;
          setTrackIndex(nextIdx);
          musicEngine.start(allMusicTracks[nextIdx], 0);
          return 0;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [allMusicTracks, currentTrack, isPlaying, repeat, shuffle, trackIndex]);

  useEffect(() => {
    musicEngine.setVolume(musicVolume);
  }, [musicVolume]);

  useEffect(() => {
    return () => musicEngine.stop();
  }, []);

  // Global timer countdown ticker
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerRemaining((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          playWin();
          triggerHaptic('success');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const handleStartTimer = useCallback((totalSec: number) => {
    const safe = Math.max(1, Math.floor(totalSec));
    setTimerTotal(safe);
    setTimerRemaining(safe);
    setTimerRunning(true);
  }, []);

  const handleToggleTimer = useCallback(() => {
    setTimerRunning((r) => (timerRemaining > 0 ? !r : r));
  }, [timerRemaining]);

  const handleResetTimer = useCallback(() => {
    setTimerRunning(false);
    setTimerRemaining(0);
  }, []);

  const handleSelectTrack = useCallback(
    (track: MusicTrack, autoPlay = true) => {
      const idx = allMusicTracks.findIndex((t) => t.id === track.id);
      if (idx >= 0) setTrackIndex(idx);
      setProgressSec(0);
      if (autoPlay) {
        setIsPlaying(true);
        musicEngine.start(track, 0);
      }
    },
    [allMusicTracks]
  );

  const handleTogglePlay = useCallback(() => {
    setIsPlaying((playing) => {
      if (playing) {
        musicEngine.stop();
        return false;
      }
      musicEngine.start(currentTrack, progressSec);
      return true;
    });
  }, [currentTrack, progressSec]);

  const handleNextTrack = useCallback(() => {
    const nextIdx = shuffle
      ? Math.floor(Math.random() * allMusicTracks.length)
      : (trackIndex + 1) % allMusicTracks.length;
    setTrackIndex(nextIdx);
    setProgressSec(0);
    if (isPlaying) musicEngine.start(allMusicTracks[nextIdx], 0);
  }, [allMusicTracks, isPlaying, shuffle, trackIndex]);

  const handlePrevTrack = useCallback(() => {
    const prevIdx = (trackIndex - 1 + allMusicTracks.length) % allMusicTracks.length;
    setTrackIndex(prevIdx);
    setProgressSec(0);
    if (isPlaying) musicEngine.start(allMusicTracks[prevIdx], 0);
  }, [allMusicTracks, isPlaying, trackIndex]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 1650);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
      if (openStartRafRef.current !== null) cancelAnimationFrame(openStartRafRef.current);
      if (contentReadyTimerRef.current !== null) window.clearTimeout(contentReadyTimerRef.current);
      windowAnimRef.current?.cancel();
      backdropAnimRef.current?.cancel();
    };
  }, []);

  // Quietly preload home app chunks on idle so opening never stalls on a Suspense spinner
  useEffect(() => {
    const t = window.setTimeout(() => {
      DEFAULT_HOME_IDS.forEach((id, i) => {
        window.setTimeout(() => preloadAppChunk(id), i * 160);
      });
    }, 900);
    return () => window.clearTimeout(t);
  }, []);

  // Zero-snap pure GPU WAAPI morph zoom:
  // Start synchronously in useLayoutEffect (before first paint), lock final styles BEFORE canceling fill:'forwards',
  // and cross-fade app content cleanly before settle completes so there is zero jump or stall!
  useLayoutEffect(() => {
    if (!activeApp && !customOpenApp) return;
    const el = windowElRef.current;
    const backdrop = backdropElRef.current;
    if (!el) return;

    if (openStartRafRef.current !== null) {
      cancelAnimationFrame(openStartRafRef.current);
      openStartRafRef.current = null;
    }
    if (contentReadyTimerRef.current !== null) {
      window.clearTimeout(contentReadyTimerRef.current);
      contentReadyTimerRef.current = null;
    }
    windowAnimRef.current?.cancel();
    windowAnimRef.current = null;
    backdropAnimRef.current?.cancel();
    backdropAnimRef.current = null;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.style.transform = 'translate3d(0, 0, 0) scale(1)';
      el.style.opacity = '1';
      if (backdrop) backdrop.style.opacity = '1';
      setWindowContentReady(true);
      return;
    }

    const origin = windowOriginRef.current;
    const startTransform = `translate3d(${origin.dx}, ${origin.dy}, 0) scale(${origin.s})`;
    el.style.transform = startTransform;
    el.style.opacity = '0.25';
    if (backdrop) backdrop.style.opacity = '0';

    const winAnim = el.animate(
      [
        { transform: startTransform, opacity: 0.25 },
        { transform: 'translate3d(0, 0, 0) scale(1)', opacity: 1, offset: 1 },
      ],
      {
        duration: 420,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'forwards',
      }
    );
    windowAnimRef.current = winAnim;

    winAnim.onfinish = () => {
      // Lock final computed values BEFORE canceling fill:'forwards' to prevent any 1-frame snap!
      el.style.transform = 'translate3d(0, 0, 0) scale(1)';
      el.style.opacity = '1';
      if (windowAnimRef.current === winAnim) {
        windowAnimRef.current = null;
        winAnim.cancel();
      }
    };

    if (backdrop) {
      const bgAnim = backdrop.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 340,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'forwards',
      });
      backdropAnimRef.current = bgAnim;
      bgAnim.onfinish = () => {
        backdrop.style.opacity = '1';
        if (backdropAnimRef.current === bgAnim) {
          backdropAnimRef.current = null;
          bgAnim.cancel();
        }
      };
    }

    // Mount & smoothly fade in app body right before zoom settles
    contentReadyTimerRef.current = window.setTimeout(() => {
      if (!closingRef.current) setWindowContentReady(true);
    }, 240);
  }, [activeApp, customOpenApp]);

  const closeApp = useCallback(() => {
    if ((!activeApp && !customOpenApp) || closingRef.current) return;
    triggerHaptic('light');
    closingRef.current = true;
    setWindowClosing(true);

    if (openStartRafRef.current !== null) {
      cancelAnimationFrame(openStartRafRef.current);
      openStartRafRef.current = null;
    }
    if (contentReadyTimerRef.current !== null) {
      window.clearTimeout(contentReadyTimerRef.current);
      contentReadyTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }

    const finishClose = () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      windowAnimRef.current?.cancel();
      windowAnimRef.current = null;
      backdropAnimRef.current?.cancel();
      backdropAnimRef.current = null;
      closingRef.current = false;
      setWindowClosing(false);
      setWindowContentReady(false);
      setActiveApp(null);
      setCustomOpenApp(null);
    };

    const el = windowElRef.current;
    const backdrop = backdropElRef.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      finishClose();
      return;
    }

    const curTransform = window.getComputedStyle(el).transform;
    const curOpacity = parseFloat(window.getComputedStyle(el).opacity || '1');
    const curBgOpacity = backdrop ? parseFloat(window.getComputedStyle(backdrop).opacity || '1') : 1;

    windowAnimRef.current?.cancel();
    backdropAnimRef.current?.cancel();

    const origin = windowOriginRef.current;
    const winAnim = el.animate(
      [
        {
          transform: curTransform && curTransform !== 'none' ? curTransform : 'translate3d(0, 0, 0) scale(1)',
          opacity: Number.isFinite(curOpacity) ? curOpacity : 1,
        },
        {
          transform: `translate3d(${origin.dx}, ${origin.dy}, 0) scale(${origin.s})`,
          opacity: 0,
        },
      ],
      {
        duration: 300,
        easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
        fill: 'forwards',
      }
    );
    windowAnimRef.current = winAnim;
    winAnim.onfinish = finishClose;

    if (backdrop) {
      const bgAnim = backdrop.animate(
        [{ opacity: Number.isFinite(curBgOpacity) ? curBgOpacity : 1 }, { opacity: 0 }],
        {
          duration: 260,
          easing: 'ease-out',
          fill: 'forwards',
        }
      );
      backdropAnimRef.current = bgAnim;
    }

    closeTimerRef.current = window.setTimeout(finishClose, 340);
  }, [activeApp, customOpenApp]);

  const openApp = useCallback((id: AppId, el?: HTMLElement | null) => {
    preloadAppChunk(id);
    triggerHaptic('light');
    if (openStartRafRef.current !== null) {
      cancelAnimationFrame(openStartRafRef.current);
      openStartRafRef.current = null;
    }
    if (contentReadyTimerRef.current !== null) {
      window.clearTimeout(contentReadyTimerRef.current);
      contentReadyTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    windowAnimRef.current?.cancel();
    windowAnimRef.current = null;
    backdropAnimRef.current?.cancel();
    backdropAnimRef.current = null;
    closingRef.current = false;
    setWindowClosing(false);
    setWindowContentReady(false);
    setEditMode(false);

    if (el && typeof window !== 'undefined') {
      const iconEl = el.querySelector('.liquid-icon-ring');
      const rect = (iconEl ?? el).getBoundingClientRect();
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      const pad = vw >= 768 ? 40 : vw >= 640 ? 32 : 0;
      const winW = Math.min(1152, Math.max(1, vw - pad));
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = cx - vw / 2;
      const dy = cy - vh / 2;
      const startScale = Math.max(0.1, Math.min(0.24, (rect.width || 56) / winW));
      windowOriginRef.current = {
        dx: `${dx.toFixed(1)}px`,
        dy: `${dy.toFixed(1)}px`,
        s: Number(startScale.toFixed(3)),
      };
    } else {
      windowOriginRef.current = { dx: '0px', dy: '18px', s: 0.16 };
    }

    setSearchOpen(false);
    setControlOpen(false);
    setIslandExpanded(false);
    setLastApp(id);
    setActiveApp(id);
    setRecentApps((prev) => {
      const next = [id, ...prev.filter((x) => x !== id)].slice(0, 4);
      try {
        localStorage.setItem('eitaaos_recent_apps', JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  // App Manager & Home/Dock Reordering Handlers
  const handleToggleHomeApp = useCallback(
    (id: AppId) => {
      if (id === 'settings') {
        showToast('تنظیمات همیشه در صفحه اصلی می‌ماند');
        return;
      }
      setHomeOrder((prev) => {
        if (prev.includes(id)) {
          showToast('برنامه از صفحه اصلی پنهان شد');
          return prev.filter((x) => x !== id);
        }
        showToast('برنامه به صفحه اصلی اضافه شد');
        return [...prev, id];
      });
    },
    [showToast]
  );

  const handleToggleDockApp = useCallback(
    (id: AppId) => {
      setDockOrder((prev) => {
        if (prev.includes(id)) {
          showToast('برنامه از داک برداشته شد');
          return prev.filter((x) => x !== id);
        }
        if (prev.length >= 5) {
          showToast('داک حداکثر ۵ برنامه می‌پذیرد');
          return prev;
        }
        showToast('برنامه به داک سنجاق شد');
        return [...prev, id];
      });
    },
    [showToast]
  );

  const handleMoveHomeApp = useCallback((id: AppId, dir: -1 | 1) => {
    setHomeOrder((prev) => {
      const idx = prev.indexOf(id);
      if (idx < 0) return prev;
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  }, []);

  const handleMoveDockApp = useCallback((id: AppId, dir: -1 | 1) => {
    setDockOrder((prev) => {
      const idx = prev.indexOf(id);
      if (idx < 0) return prev;
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  }, []);

  const handleResetLayout = useCallback(() => {
    setHomeOrder(DEFAULT_HOME_IDS);
    setDockOrder(DEFAULT_DOCK_IDS);
    showToast('چیدمان پیش‌فرض بازگردانی شد');
  }, [showToast]);

  const handleEnterEditMode = useCallback(() => {
    closeApp();
    window.setTimeout(() => {
      setEditMode(true);
      triggerHaptic('medium');
    }, 260);
  }, [closeApp]);

  const handleLongPressHomeIcon = useCallback(() => {
    triggerHaptic('medium');
    setEditMode(true);
  }, []);

  const handleDragPointerDown = useCallback((id: AppId, e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    draggingIdRef.current = id;
    setDraggingId(id);
    setDropTargetId(null);
    triggerHaptic('light');
  }, []);

  useEffect(() => {
    if (!editMode) {
      draggingIdRef.current = null;
      setDraggingId(null);
      setDropTargetId(null);
      return;
    }
    const onMove = (e: PointerEvent) => {
      const activeId = draggingIdRef.current;
      if (!activeId) return;
      const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-app-slot]');
      const overId = hit?.getAttribute('data-app-slot') as AppId | null;
      if (!overId || overId === activeId) {
        setDropTargetId(null);
        return;
      }
      setDropTargetId(overId);
      setHomeOrder((prev) => {
        const fromIdx = prev.indexOf(activeId);
        const toIdx = prev.indexOf(overId);
        if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return prev;
        const next = [...prev];
        const [item] = next.splice(fromIdx, 1);
        next.splice(toIdx, 0, item);
        return next;
      });
    };
    const onUp = () => {
      if (draggingIdRef.current) {
        draggingIdRef.current = null;
        setDraggingId(null);
        setDropTargetId(null);
      }
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [editMode]);

  const handleOpenClock = useCallback(() => openApp('clock'), [openApp]);
  const handleOpenSpy = useCallback(() => openApp('spy'), [openApp]);
  const handleOpenSettings = useCallback(() => {
    setSettingsInitialSection('appearance');
    openApp('settings');
  }, [openApp]);
  const handleOpenProfile = useCallback(
    (el?: HTMLElement | null) => {
      setSettingsInitialSection('profile');
      openApp('settings', el);
    },
    [openApp]
  );
  const handleLockScreen = useCallback(() => {
    setControlOpen(false);
    setSearchOpen(false);
    setIslandExpanded(false);
    setIsLocked(true);
  }, []);
  const handleVoiceStatusChange = useCallback((active: boolean, code?: string) => {
    setSpyVoice((prev) => (prev.active === active && prev.code === code ? prev : { active, code }));
  }, []);
  const handleToggleExpand = useCallback(() => setIslandExpanded((e) => !e), []);
  const handleCloseExpand = useCallback(() => setIslandExpanded(false), []);
  const handleOpenSearch = useCallback(() => {
    setControlOpen(false);
    setIslandExpanded(false);
    setSearchOpen(true);
  }, []);
  const handleOpenControl = useCallback(() => {
    setSearchOpen(false);
    setIslandExpanded(false);
    setControlOpen(true);
  }, []);
  const handleCloseControl = useCallback(() => setControlOpen(false), []);
  const handleToggleSound = useCallback(() => {
    setSoundEnabled((s) => {
      const next = !s;
      showToast(next ? 'صدای سیستم فعال شد' : 'صدای سیستم بی‌صدا شد');
      return next;
    });
  }, [showToast]);

  // Global keyboard shortcuts: Cmd/Ctrl+K or '/' opens Spotlight, Escape closes topmost layer
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.isContentEditable;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setControlOpen(false);
        setIslandExpanded(false);
        setSearchOpen((prev) => !prev);
        return;
      }

      if (e.key === '/' && !inEditable && !activeApp && !searchOpen && !controlOpen) {
        e.preventDefault();
        setIslandExpanded(false);
        setSearchOpen(true);
        return;
      }

      if (e.key === 'Escape') {
        if (islandExpanded) {
          setIslandExpanded(false);
        } else if (searchOpen) {
          setSearchOpen(false);
        } else if (controlOpen) {
          setControlOpen(false);
        } else if (activeApp) {
          closeApp();
        } else if (editMode) {
          setEditMode(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeApp, closeApp, controlOpen, editMode, islandExpanded, searchOpen]);

  const clockStr = useMemo(() => {
    try {
      return CLOCK_FMT.format(now);
    } catch {
      return '۰۹:۳۰';
    }
  }, [now]);

  const dateStr = useMemo(() => {
    try {
      return DATE_FMT.format(now);
    } catch {
      return '';
    }
  }, [now]);

  const getLabel = useCallback(
    (id: AppId, fallback: string) => siteConfig.appLabelOverrides[id] || fallback,
    [siteConfig.appLabelOverrides]
  );

  const activeApps = useMemo(
    () => OS_APPS.filter((a) => !siteConfig.disabledApps.includes(a.id)),
    [siteConfig.disabledApps]
  );

  const activeMeta = OS_APPS.find((a) => a.id === activeApp);
  const homeApps = useMemo(
    () =>
      homeOrder
        .map((id) => activeApps.find((a) => a.id === id))
        .filter((a): a is NonNullable<typeof a> => Boolean(a)),
    [activeApps, homeOrder]
  );
  const dockApps = useMemo(
    () =>
      dockOrder
        .map((id) => activeApps.find((a) => a.id === id))
        .filter((a): a is NonNullable<typeof a> => Boolean(a)),
    [activeApps, dockOrder]
  );

  const recentAppItems = useMemo(
    () =>
      recentApps
        .map((id) => activeApps.find((a) => a.id === id))
        .filter((a): a is NonNullable<typeof a> => Boolean(a)),
    [activeApps, recentApps]
  );

  const cycleTheme = useCallback(() => {
    triggerHaptic('light');
    setThemeMode((m) => {
      const next = m === 'glass' ? 'dark' : m === 'dark' ? 'light' : 'glass';
      showToast(
        next === 'glass' ? 'پوسته شیشه‌ای (Liquid Glass)' : next === 'dark' ? 'پوسته تیره فعال شد' : 'پوسته روشن فعال شد'
      );
      return next;
    });
  }, [showToast]);

  // rAF-throttled cached-rect specular pointer handler (zero layout thrashing)
  const rectCacheRef = useRef(new WeakMap<HTMLElement, DOMRect>());
  const rafRef = useRef<number | null>(null);
  const pendingRef = useRef<{ el: HTMLElement; x: number; y: number } | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handleGlassPointerEnter = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    rectCacheRef.current.set(e.currentTarget, e.currentTarget.getBoundingClientRect());
  }, []);

  const handleGlassPointerLeave = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    rectCacheRef.current.delete(e.currentTarget);
  }, []);

  const handleGlassPointerMove = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    const el = e.currentTarget;
    let rect = rectCacheRef.current.get(el);
    if (!rect) {
      rect = el.getBoundingClientRect();
      rectCacheRef.current.set(el, rect);
    }
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    pendingRef.current = { el, x, y };
    if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        const p = pendingRef.current;
        if (!p) return;
        p.el.style.setProperty('--mx', `${p.x.toFixed(1)}%`);
        p.el.style.setProperty('--my', `${p.y.toFixed(1)}%`);
      });
    }
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeApps.filter((a) => {
      if (searchCategory !== 'all' && a.category !== searchCategory) return false;
      if (!q) return true;
      const label = getLabel(a.id, a.name).toLowerCase();
      return label.includes(q) || a.keywords.toLowerCase().includes(q);
    });
  }, [activeApps, getLabel, searchCategory, searchQuery]);

  const wallpaperStyle: React.CSSProperties =
    wallpaper === 'ocean'
      ? { background: 'radial-gradient(circle at 20% 20%, #0ea5e9 0%, #0f172a 55%, #020617 100%)' }
      : wallpaper === 'desert'
        ? { background: 'linear-gradient(155deg, #1e293b 0%, #475569 40%, #b45309 100%)' }
        : wallpaper === 'graphite'
          ? { background: 'linear-gradient(145deg, #334155 0%, #0f172a 60%, #020617 100%)' }
          : {};

  // Maintenance Screen (Admin panel is completely external at /admin)
  if (siteConfig.maintenanceMode) {
    return (
      <div className="h-full w-full bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center gap-5">
        <div className="w-16 h-16 rounded-3xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center">
          <Wrench className="w-8 h-8 text-amber-300" />
        </div>
        <div className="space-y-1.5 max-w-md">
          <h1 className="text-2xl font-extrabold">{siteConfig.siteName}</h1>
          <p className="text-sm text-slate-300 leading-relaxed">{siteConfig.maintenanceMessage}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-slate-950 select-none">
      {/* Single Static Full-Bleed Wallpaper Layer (no extra drifting backdrop) */}
      <div
        className="absolute inset-0 pointer-events-none overflow-hidden"
        style={wallpaperStyle}
      >
        {wallpaper === 'glass' && (
          <img
            src={GENERATED_ASSETS.wallpaperGlass}
            alt=""
            aria-hidden="true"
            decoding="sync"
            fetchPriority="high"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center"
          />
        )}
        {wallpaper === 'dusk' && (
          <img
            src={GENERATED_ASSETS.wallpaperDusk}
            alt=""
            aria-hidden="true"
            decoding="sync"
            fetchPriority="high"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center"
          />
        )}
        <div
          className={`absolute inset-0 ${
            themeMode === 'glass'
              ? 'bg-gradient-to-b from-slate-950/24 via-transparent to-slate-950/42'
              : 'bg-gradient-to-b from-slate-950/42 via-slate-950/12 to-slate-950/52'
          }`}
        />
      </div>

      {/* Brightness dimmer overlay */}
      <div
        className="pointer-events-none fixed inset-0 z-[80] bg-black transition-opacity duration-150"
        style={{ opacity: Math.max(0, (100 - brightness) / 140) }}
      />

      {/* Permanent Floating Dynamic Island — Zero flat header strip behind it! */}
      <DynamicIsland
        expanded={islandExpanded}
        onToggleExpand={handleToggleExpand}
        onCloseExpand={handleCloseExpand}
        appOpen={activeApp !== null}
        clockStr={clockStr}
        currentTrack={currentTrack}
        isPlaying={isPlaying}
        onTogglePlay={handleTogglePlay}
        onNextTrack={handleNextTrack}
        timerRemaining={timerRemaining}
        timerTotal={timerTotal}
        timerRunning={timerRunning}
        onToggleTimer={handleToggleTimer}
        onResetTimer={handleResetTimer}
        onOpenClock={handleOpenClock}
        spyVoice={spyVoice}
        onOpenSpy={handleOpenSpy}
        onOpenSearch={handleOpenSearch}
        onOpenControl={handleOpenControl}
        onOpenSettings={handleOpenSettings}
      />

      {/* Live Admin Update Notification Banner */}
      {!isLocked &&
        siteConfig.appUpdateNotice &&
        siteConfig.appUpdateNotice.releaseId !== dismissedReleaseId && (
          <UpdateBanner
            notice={siteConfig.appUpdateNotice}
            onApply={() => {
              const rel = siteConfig.appUpdateNotice!;
              setDismissedReleaseId(rel.releaseId);
              try {
                localStorage.setItem('eitaaos_dismissed_release', rel.releaseId);
              } catch {}
              showToast(`نسخه ${rel.version} با موفقیت اعمال شد`);
              if (rel.forceReload) {
                window.setTimeout(() => window.location.reload(), 450);
              }
            }}
            onDismiss={() => {
              const rel = siteConfig.appUpdateNotice!;
              setDismissedReleaseId(rel.releaseId);
              try {
                localStorage.setItem('eitaaos_dismissed_release', rel.releaseId);
              } catch {}
            }}
          />
        )}

      {/* Subtle Floating Action Feedback Toast (right below Dynamic Island) */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-1/2 top-13 sm:top-14 z-[70] pointer-events-none px-4 py-1.5 rounded-full bg-slate-950/88 backdrop-blur-xl text-white text-xs font-medium border border-white/20 shadow-[0_12px_32px_rgba(0,0,0,0.45)] whitespace-nowrap animate-toast-in"
        >
          {toastMsg}
        </div>
      )}

      {/* Main Seamless Full-Bleed Home Screen Canvas (Floats directly under Dynamic Island with optical fades!) */}
      <main
        onScroll={(e) => {
          const next = e.currentTarget.scrollTop > 10;
          if (next !== homeScrolled) setHomeScrolled(next);
        }}
        onClick={(e) => {
          if (editMode && e.target === e.currentTarget) {
            setEditMode(false);
          }
        }}
        className={`relative z-10 h-full overflow-y-auto overflow-x-hidden no-scrollbar overscroll-y-contain px-4 sm:px-8 home-safe-pt pb-28 sm:pb-24 transition-[opacity,transform] duration-[380ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${
          homeScrolled ? 'scroll-mask-home-scrolled' : 'scroll-mask-home'
        } ${activeApp && !windowClosing ? 'opacity-0 scale-[0.95] pointer-events-none' : 'opacity-100 scale-100'}`}
      >
        <div className="max-w-5xl xl:max-w-6xl mx-auto space-y-3 sm:space-y-6">
          {/* Site Announcement Ribbon (controlled via standalone /admin) */}
          {siteConfig.announcementEnabled && siteConfig.announcementText && (
            <div className="rounded-2xl liquid-card liquid-specular px-4 py-2.5 text-white text-xs sm:text-sm flex items-center gap-2.5 glass-text">
              <Megaphone className="w-4 h-4 text-amber-300 shrink-0 relative z-10" />
              <span className="truncate font-medium relative z-10">{siteConfig.announcementText}</span>
            </div>
          )}

          {/* Clean Borderless Hero Greeting with Compact Circular Profile Avatar + Platform Dot */}
          <div className="flex items-center justify-between gap-3 sm:gap-4 px-0.5 pt-1">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={(e) => handleOpenProfile(e.currentTarget)}
                aria-label="باز کردن پروفایل واحد"
                className="shrink-0 rounded-full focus:outline-none hover:scale-[1.06] active:scale-95 transition-transform"
              >
                <PlatformAvatar
                  name={profile.displayName}
                  avatarUrl={effectiveAvatarUrl}
                  avatarColor={profile.avatarColor}
                  platform={profile.primaryPlatform}
                  size="sm"
                  shape="circle"
                  dotBorderClass="ring-slate-950/90"
                />
              </button>
              <div className="min-w-0">
                <div className="text-[11px] sm:text-xs text-white/80 font-medium glass-text leading-tight">
                  {dateStr}
                </div>
                <h1 className="text-[22px] sm:text-[30px] font-extrabold text-white mt-0.5 leading-tight tracking-tight drop-shadow-[0_2px_18px_rgba(2,10,28,0.52)] truncate">
                  سلام{profile.displayName && profile.displayName !== 'کاربر' ? `، ${profile.displayName}` : eitaaInfo.user?.first_name ? `، ${eitaaInfo.user.first_name}` : ''}
                </h1>
                <p className="text-[11px] text-white/75 flex items-center gap-1.5 truncate glass-text">
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${PLATFORM_META[profile.primaryPlatform].dotClass}`} />
                  <span className="truncate">
                    {PLATFORM_META[profile.primaryPlatform].name}
                    {profile.handle ? ` · @${profile.handle.replace(/^@+/, '')}` : ''}
                    {profile.city ? ` · ${profile.city}` : ''}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 pb-0.5">
              <button
                onClick={() => setSearchOpen(true)}
                aria-label="جستجو در برنامه‌ها"
                className="h-9 sm:h-10 w-9 sm:w-auto sm:px-3.5 rounded-full glass-pill-btn glass-dock text-white text-xs inline-flex items-center justify-center gap-2 transition-all active:scale-95"
              >
                <Search className="w-4 h-4" />
                <span className="hidden sm:inline font-medium">جستجو</span>
              </button>
              <button
                onClick={() => setControlOpen(true)}
                aria-label="باز کردن مرکز کنترل"
                className="h-9 sm:h-10 w-9 sm:w-10 rounded-full glass-pill-btn glass-dock text-white flex items-center justify-center transition-all active:scale-95"
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Real Optical Liquid Glass Widgets Row */}
          <div className="grid grid-cols-2 lg:grid-cols-12 gap-3 sm:gap-4 items-stretch">
            {/* Weather Optical Glass Pane */}
            <button
              onClick={(e) => openApp('weather', e.currentTarget)}
              onPointerEnter={(e) => {
                handleGlassPointerEnter(e);
                preloadAppChunk('weather');
              }}
              onPointerLeave={handleGlassPointerLeave}
              onPointerMove={handleGlassPointerMove}
              className="lg:col-span-4 rounded-[24px] sm:rounded-[26px] liquid-card liquid-card-sky liquid-specular glass-widget-contain bg-gradient-to-br from-sky-500/75 via-blue-600/75 to-indigo-800/80 border border-white/25 p-3.5 sm:p-5 text-white text-right flex flex-col justify-between min-h-[106px] sm:min-h-[146px] hover:scale-[1.015] active:scale-[0.985] transition-transform duration-200"
            >
              <div className="relative z-10 flex items-start justify-between glass-text">
                <div>
                  <div className="text-[11px] sm:text-xs text-white/85 font-medium">{weatherSnap.city}</div>
                  <div className="text-4xl sm:text-5xl font-bold font-num mt-0.5 tracking-tight">{weatherSnap.temp}°</div>
                </div>
                <CloudSun className="w-9 h-9 sm:w-11 sm:h-11 text-amber-200 drop-shadow-[0_4px_12px_rgba(251,191,36,0.45)]" />
              </div>
              <div className="relative z-10 text-[11px] sm:text-xs text-white/90 flex items-center justify-between pt-2 glass-text">
                <span className="font-medium">{weatherSnap.label}</span>
                {typeof weatherSnap.high === 'number' && typeof weatherSnap.low === 'number' ? (
                  <span dir="ltr" className="font-num text-white/90">
                    ↑{weatherSnap.high}° · ↓{weatherSnap.low}°
                  </span>
                ) : (
                  <span className="opacity-75 hidden sm:inline">پیش‌بینی ساعتی</span>
                )}
              </div>
            </button>

            {/* Markets Optical Glass Pane (Sheer translucent — zero ugly navy slab!) */}
            <button
              onClick={(e) => openApp('markets', e.currentTarget)}
              onPointerEnter={(e) => {
                handleGlassPointerEnter(e);
                preloadAppChunk('markets');
              }}
              onPointerLeave={handleGlassPointerLeave}
              onPointerMove={handleGlassPointerMove}
              className="lg:col-span-4 rounded-[24px] sm:rounded-[26px] liquid-card liquid-specular glass-widget-contain bg-slate-900/70 border border-white/20 p-3.5 sm:p-5 text-white text-right flex flex-col justify-between min-h-[106px] sm:min-h-[146px] hover:scale-[1.015] active:scale-[0.985] transition-transform duration-200"
            >
              <div className="relative z-10 flex items-center justify-between text-[11px] sm:text-xs text-white/90 glass-text">
                <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                  <TrendingUp className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-300" />
                  بازار لحظه‌ای
                </span>
                <span className="hidden sm:inline text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-950/38 text-white/95">مبدل ارز</span>
              </div>
              <div className="relative z-10 space-y-1.5 pt-2 font-num glass-text">
                {marketSnap.map((item) => (
                  <div key={item.symbol} className="flex items-center justify-between text-[11px] sm:text-[13px] gap-1.5">
                    <span className="text-white/85 truncate">{item.name}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-bold text-white">{item.price}</span>
                      <span
                        dir="ltr"
                        className={`text-[10px] sm:text-[11px] font-bold hidden sm:inline px-1.5 py-0.5 rounded-md bg-slate-950/38 ${
                          item.change >= 0 ? 'text-emerald-200' : 'text-rose-200'
                        }`}
                      >
                        {item.change >= 0 ? '+' : ''}
                        {item.change.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </button>

            {/* Flagship Spy Online Key-Art Pane */}
            <button
              onClick={(e) => openApp('spy', e.currentTarget)}
              onPointerEnter={(e) => {
                handleGlassPointerEnter(e);
                preloadAppChunk('spy');
              }}
              onPointerLeave={handleGlassPointerLeave}
              onPointerMove={handleGlassPointerMove}
              className="col-span-2 lg:col-span-4 relative rounded-[24px] sm:rounded-[26px] overflow-hidden liquid-specular glass-widget-contain border border-white/35 p-3.5 sm:p-5 text-white text-right flex flex-col justify-end min-h-[92px] sm:min-h-[146px] hover:scale-[1.015] active:scale-[0.985] transition-transform duration-200 shadow-[0_18px_44px_rgba(2,10,28,0.42)]"
            >
              <img
                src={GENERATED_ASSETS.spyKeyArt}
                alt="بازی جاسوس آنلاین"
                decoding="async"
                fetchPriority="high"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent" />
              <div className="relative z-10 space-y-0.5 sm:space-y-1">
                <div className="inline-flex items-center gap-1.5 text-[11px] text-amber-300 font-medium glass-text">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>{siteConfig.featuredSpyBadge}</span>
                </div>
                <div className="text-base sm:text-lg font-extrabold glass-text">بازی جاسوس آنلاین</div>
              </div>
            </button>
          </div>

          {/* Balanced Customizable App Grid (2×6 Desktop/Tablet · 3×4 Mobile — hold any icon to reorder) */}
          <section className="max-w-4xl mx-auto space-y-2.5 sm:space-y-4 pt-1 sm:pt-4">
            {editMode ? (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-slate-950/72 backdrop-blur-xl border border-white/25 text-white shadow-lg">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <span className="w-2 h-2 rounded-full bg-sky-400 animate-pulse" />
                  <span>در حال ویرایش چیدمان · بکشید و رها کنید</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleResetLayout}
                    className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-medium inline-flex items-center gap-1 transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>بازنشانی</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openApp('settings')}
                    className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-medium inline-flex items-center gap-1 transition-colors"
                  >
                    <Settings className="w-3 h-3" />
                    <span>مدیریت</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditMode(false)}
                    className="px-3 py-1 rounded-full bg-white text-slate-950 text-[11px] font-bold inline-flex items-center gap-1 hover:bg-slate-200 transition-colors"
                  >
                    <Check className="w-3 h-3 stroke-[2.5]" />
                    <span>اتمام</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between px-1">
                <h2 className="text-xs font-semibold text-white/95 glass-text">
                  برنامه‌های اصلی
                </h2>
                <button
                  onClick={(e) => openApp('games', e.currentTarget)}
                  className="text-[11px] font-semibold text-white bg-slate-950/42 hover:bg-slate-950/60 backdrop-blur-md border border-white/18 px-3 py-1 rounded-full transition-colors glass-text"
                >
                  همه بازی‌ها در گیم هاب ←
                </button>
              </div>
            )}
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-y-3 sm:gap-y-7 gap-x-2.5 sm:gap-x-6 justify-items-center">
              {homeApps.map((app, idx) => (
                <AppIconButton
                  key={app.id}
                  app={app}
                  displayName={getLabel(app.id, app.name)}
                  onOpen={openApp}
                  onPreload={preloadAppChunk}
                  staggerIndex={idx}
                  editMode={editMode}
                  isDragging={draggingId === app.id}
                  isDropTarget={dropTargetId === app.id && draggingId !== app.id}
                  onLongPress={handleLongPressHomeIcon}
                  onRemoveFromHome={handleToggleHomeApp}
                  onDragPointerDown={handleDragPointerDown}
                  isActive={
                    (app.id === 'music' && isPlaying) ||
                    (app.id === 'spy' && spyVoice.active) ||
                    (app.id === 'clock' && timerRunning)
                  }
                />
              ))}
              {getActiveCustomApps(siteConfig).map((mod) => (
                <button
                  key={mod.id}
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    windowOriginRef.current = {
                      dx: `${(rect.left + rect.width / 2 - window.innerWidth / 2).toFixed(1)}px`,
                      dy: `${(rect.top + rect.height / 2 - window.innerHeight / 2).toFixed(1)}px`,
                      s: 0.14,
                    };
                    setWindowContentReady(false);
                    setActiveApp(null);
                    setCustomOpenApp(mod);
                  }}
                  className="group flex flex-col items-center gap-1.5 focus:outline-none p-1"
                >
                  <div
                    className="w-14 h-14 sm:w-[66px] sm:h-[66px] rounded-[19px] liquid-icon-ring flex items-center justify-center text-white font-black text-xl shadow-[0_12px_28px_rgba(0,0,0,0.36)] ring-1 ring-white/25 group-hover:scale-[1.08] transition-transform"
                    style={{ background: `linear-gradient(145deg, ${mod.iconColor}, #0f172a)` }}
                  >
                    {mod.name.slice(0, 1)}
                  </div>
                  <span className="text-[11px] sm:text-xs font-medium text-white drop-shadow-[0_1px_5px_rgba(0,0,0,0.88)] whitespace-nowrap max-w-[78px] truncate">
                    {mod.name}
                  </span>
                </button>
              ))}
            </div>
          </section>
        </div>
      </main>

      {/* Active App Window or Custom Admin Module (Zero-snap pure GPU WAAPI morph) */}
      {(activeApp || customOpenApp) && (
        <div
          className={`fixed inset-0 z-40 sm:p-4 md:p-5 flex items-center justify-center ${
            windowClosing ? 'pointer-events-none' : ''
          }`}
          role="dialog"
          aria-label={customOpenApp ? customOpenApp.name : activeMeta ? getLabel(activeMeta.id, activeMeta.name) : 'برنامه'}
        >
          <div
            ref={backdropElRef}
            aria-hidden="true"
            className="os-backdrop-layer absolute inset-0 bg-slate-950/60"
          />
          <div
            key={customOpenApp ? customOpenApp.id : activeApp}
            ref={windowElRef}
            style={{ contain: 'layout paint' }}
            className="os-window-shell relative z-10 w-full h-full max-w-6xl bg-[#070b14] liquid-window rounded-none sm:rounded-[30px] overflow-hidden border-0 sm:border border-white/25 shadow-[0_28px_90px_rgba(0,0,0,0.68)] flex flex-col"
          >
            {/* Minimal Floating Glass Window Chrome */}
            <div className="h-13 px-3 sm:px-5 bg-slate-900/90 liquid-window-header border-b border-white/10 flex items-center justify-between gap-3 shrink-0 text-white">
              <button
                onClick={closeApp}
                className="px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-medium inline-flex items-center gap-1 transition-all active:scale-95"
              >
                <ChevronRight className="w-4 h-4" />
                <span>خانه</span>
              </button>
              <span className="text-sm font-bold truncate">
                {customOpenApp ? customOpenApp.name : activeMeta ? getLabel(activeMeta.id, activeMeta.name) : ''}
              </span>
              <div className="flex items-center gap-2">
                {activeApp !== 'music' && isPlaying && (
                  <button
                    onClick={handleTogglePlay}
                    aria-label="توقف یا پخش موزیک"
                    className="p-2 rounded-full bg-white/10 hover:bg-white/20 transition-colors"
                  >
                    {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  </button>
                )}
                <button
                  onClick={closeApp}
                  aria-label="بستن برنامه"
                  title="بازگشت (Esc)"
                  className="p-2 rounded-full hover:bg-white/12 transition-all active:scale-95"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* App Body */}
            <div className="flex-1 overflow-y-auto overflow-x-hidden os-scroll no-scrollbar bg-[#070b14]">
              {!windowContentReady ? (
                <div className="h-full w-full flex flex-col items-center justify-center gap-4 bg-gradient-to-b from-slate-900/70 to-[#070b14]">
                  {customOpenApp ? (
                    <div
                      className="w-20 h-20 rounded-[24px] flex items-center justify-center text-white text-3xl font-black shadow-2xl ring-1 ring-white/25"
                      style={{ background: `linear-gradient(145deg, ${customOpenApp.iconColor}, #0f172a)` }}
                    >
                      {customOpenApp.name.slice(0, 1)}
                    </div>
                  ) : (
                    activeApp && (
                      <div className="w-20 h-20 rounded-[24px] overflow-hidden shadow-2xl ring-1 ring-white/25">
                        <IosAppGlyph id={activeApp} />
                      </div>
                    )
                  )}
                  <div className="text-base font-bold text-white/90">
                    {customOpenApp ? customOpenApp.name : activeMeta ? getLabel(activeMeta.id, activeMeta.name) : ''}
                  </div>
                </div>
              ) : customOpenApp ? (
                <div className="h-full w-full animate-calm-fade">
                  <CustomModuleFrame app={customOpenApp} />
                </div>
              ) : (
                <div className="h-full w-full animate-calm-fade">
                  <Suspense
                    fallback={
                      <div className="h-full min-h-[260px] flex items-center justify-center bg-slate-950/60">
                        <div className="w-7 h-7 rounded-full border-2 border-white/15 border-t-sky-400 animate-spin" />
                      </div>
                    }
                  >
                {activeApp === 'weather' && <WeatherApp />}
                {activeApp === 'markets' && <MarketsApp />}
                {activeApp === 'clock' && (
                  <ClockApp
                    timerRemaining={timerRemaining}
                    timerTotal={timerTotal}
                    timerRunning={timerRunning}
                    onStartTimer={handleStartTimer}
                    onToggleTimer={handleToggleTimer}
                    onResetTimer={handleResetTimer}
                  />
                )}
                {activeApp === 'calculator' && <CalculatorApp />}
                {activeApp === 'notes' && <NotesApp />}
                {activeApp === 'settings' && (
                  <SettingsApp
                    initialSection={settingsInitialSection}
                    themeMode={themeMode}
                    onChangeTheme={setThemeMode}
                    wallpaper={wallpaper}
                    onChangeWallpaper={setWallpaper}
                    soundEnabled={soundEnabled}
                    onToggleSound={setSoundEnabled}
                    brightness={brightness}
                    onChangeBrightness={setBrightness}
                    eitaaInfo={eitaaInfo}
                    profile={profile}
                    onUpdateProfile={handleUpdateProfile}
                    passcodeEnabled={passcodeState.enabled}
                    passcodeLength={passcodeState.length}
                    onPasscodeChanged={refreshPasscodeState}
                    onLockScreen={handleLockScreen}
                    siteConfig={siteConfig}
                    updateNotice={siteConfig.appUpdateNotice}
                    onApplyUpdate={() => {
                      const rel = siteConfig.appUpdateNotice;
                      if (!rel) return;
                      setDismissedReleaseId(rel.releaseId);
                      try {
                        localStorage.setItem('eitaaos_dismissed_release', rel.releaseId);
                      } catch {}
                      showToast(`نسخه ${rel.version} اعمال شد`);
                      if (rel.forceReload) window.setTimeout(() => window.location.reload(), 450);
                    }}
                    homeOrder={homeOrder}
                    dockOrder={dockOrder}
                    disabledApps={siteConfig.disabledApps}
                    labelOverrides={siteConfig.appLabelOverrides}
                    customApps={getActiveCustomApps(siteConfig)}
                    onToggleHomeApp={handleToggleHomeApp}
                    onToggleDockApp={handleToggleDockApp}
                    onMoveHomeApp={handleMoveHomeApp}
                    onMoveDockApp={handleMoveDockApp}
                    onResetLayout={handleResetLayout}
                    onEnterEditMode={handleEnterEditMode}
                    onOpenApp={(id) => openApp(id)}
                    onOpenCustomApp={(mod) => {
                      setActiveApp(null);
                      setCustomOpenApp(mod);
                    }}
                  />
                )}
                {activeApp === 'music' && (
                  <MusicApp
                    currentTrack={currentTrack}
                    isPlaying={isPlaying}
                    progressSec={progressSec}
                    volume={musicVolume}
                    shuffle={shuffle}
                    repeat={repeat}
                    extraTracks={extraMusicTracks}
                    onSelectTrack={handleSelectTrack}
                    onTogglePlay={handleTogglePlay}
                    onSeek={(sec) => {
                      setProgressSec(sec);
                      if (isPlaying) musicEngine.start(currentTrack, sec);
                    }}
                    onNext={handleNextTrack}
                    onPrev={handlePrevTrack}
                    onVolumeChange={setMusicVolume}
                    onToggleShuffle={() => setShuffle((s) => !s)}
                    onToggleRepeat={() => setRepeat((r) => !r)}
                  />
                )}
                {activeApp === 'anime' && <AnimeApp extraAnime={extraAnimeCatalog} />}
                {activeApp === 'games' && (
                  <GamesHubApp
                    onLaunch={openApp}
                    disabledApps={siteConfig.disabledApps}
                    playerProfile={publicPlayerProfile}
                  />
                )}
                {activeApp === 'spy' && (
                  <SpyOnlineApp
                    playerName={playerName}
                    playerProfile={publicPlayerProfile}
                    onChangePlayerName={setPlayerName}
                    initialRoomCode={deepRoomCode}
                    onVoiceStatusChange={handleVoiceStatusChange}
                  />
                )}
                {activeApp === 'hextris' && <GameHextris />}
                {activeApp === 'tetris' && <GameTetris />}
                {activeApp === 'tower' && <GameTower />}
                {activeApp === 'xo' && (
                  <GameXO initialRoomCode={deepRoomCode} playerProfile={publicPlayerProfile} />
                )}
                {activeApp === 'breakout' && <GameBreakout />}
                {activeApp === 'puzzle2048' && <Game2048 />}
                {activeApp === 'quiz' && (
                  <QuizApp
                    playerName={playerName}
                    playerProfile={publicPlayerProfile}
                    onChangePlayerName={setPlayerName}
                  />
                )}
                {activeApp === 'dating' && <DatingApp defaultName={playerName} />}
                {activeApp === 'aichat' && <AiChatApp />}
                {activeApp === 'negareno' && <NegarenoGamesApp />}
                {activeApp === 'camera' && <CameraApp />}
                  </Suspense>
                </div>
              )}
            </div>

            {/* iOS Home Indicator Bar */}
            <button
              onClick={closeApp}
              aria-label="بازگشت به صفحه اصلی"
              className="h-5 bg-slate-950/90 flex items-center justify-center shrink-0 safe-pb group focus:outline-none"
            >
              <span className="w-32 h-1 rounded-full bg-white/35 group-hover:bg-white/75 group-hover:w-36 transition-all duration-200" />
            </button>
          </div>
        </div>
      )}

      {/* Floating Optical iOS 26 Liquid Glass Dock + Soft Ambient Bottom Scrim */}
      {!activeApp && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-x-0 bottom-0 h-28 z-20 bg-gradient-to-t from-slate-950/38 via-slate-950/10 to-transparent"
          />
          <nav
            aria-label="داک برنامه‌های اصلی"
            className="fixed bottom-3 sm:bottom-5 left-1/2 -translate-x-1/2 z-30 safe-pb"
          >
            <div
              onPointerEnter={handleGlassPointerEnter}
              onPointerLeave={handleGlassPointerLeave}
              onPointerMove={handleGlassPointerMove}
              className="glass-dock liquid-specular dock-liquid-glass rounded-[32px] px-3.5 py-2.5 flex items-center gap-2 sm:gap-3"
            >
              {dockApps.map((app, idx) => (
                <AppIconButton
                  key={app.id}
                  app={app}
                  displayName={getLabel(app.id, app.name)}
                  onOpen={openApp}
                  onPreload={preloadAppChunk}
                  hideLabel
                  size="sm"
                  staggerIndex={idx}
                  isActive={
                    (app.id === 'music' && isPlaying) ||
                    (app.id === 'spy' && spyVoice.active) ||
                    app.id === lastApp
                  }
                />
              ))}
            </div>
          </nav>
        </>
      )}

      {/* Spotlight Search Overlay v2 (Category filters, recent apps, Enter launch, empty state) */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/42 backdrop-blur-md flex items-start justify-center pt-14 sm:pt-20 p-4"
          onClick={() => setSearchOpen(false)}
        >
          <div
            role="dialog"
            aria-label="جستجو در برنامه‌ها"
            className="w-full max-w-md rounded-[28px] glass-surface liquid-specular border border-white/30 p-4 space-y-3.5 shadow-2xl animate-os-sheet text-slate-900 dark:text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative z-10 flex items-center gap-2.5 border-b border-black/10 dark:border-white/15 pb-3">
              <Search className="w-5 h-5 opacity-60 shrink-0" />
              <input
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && searchResults.length > 0) {
                    openApp(searchResults[0].id);
                  }
                }}
                placeholder="جستجوی برنامه یا بازی..."
                className="flex-1 bg-transparent text-base focus:outline-none min-w-0"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  aria-label="پاک کردن عبارت جستجو"
                  className="px-2 py-0.5 rounded-full bg-white/12 hover:bg-white/22 text-[10px] font-medium transition-colors"
                >
                  پاک
                </button>
              )}
              <button
                onClick={() => setSearchOpen(false)}
                aria-label="بستن جستجو"
                title="بستن (Esc)"
                className="p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/15 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Category filter tabs */}
            <div className="relative z-10 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {([
                { id: 'all', label: 'همه' },
                { id: 'games', label: 'بازی‌ها' },
                { id: 'tools', label: 'ابزارها' },
                { id: 'content', label: 'محتوا' },
              ] as const).map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setSearchCategory(cat.id)}
                  className={`px-3 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-all ${
                    searchCategory === cat.id
                      ? 'bg-white text-slate-950 font-bold shadow-sm'
                      : 'bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/20 opacity-85'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Quick Actions Row */}
            <div className="relative z-10 flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              <button
                onClick={cycleTheme}
                className="px-3 py-1.5 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/20 text-[11px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-sky-300" />
                <span>تغییر تم ({themeMode === 'glass' ? 'شیشه‌ای' : themeMode === 'dark' ? 'تیره' : 'روشن'})</span>
              </button>
              <button
                onClick={() => {
                  triggerHaptic('light');
                  handleTogglePlay();
                }}
                className="px-3 py-1.5 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/20 text-[11px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5 text-rose-400" /> : <Play className="w-3.5 h-3.5 text-emerald-400" />}
                <span>{isPlaying ? 'توقف موزیک' : 'پخش موزیک'}</span>
              </button>
              <button
                onClick={() => {
                  handleStartTimer(60);
                  showToast('تایمر ۱ دقیقه شروع شد');
                  openApp('clock');
                }}
                className="px-3 py-1.5 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/20 text-[11px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Timer className="w-3.5 h-3.5 text-amber-400" />
                <span>تایمر ۱ دقیقه</span>
              </button>
            </div>

            {/* Recent Apps Strip (when query is empty and user has opened apps) */}
            {!searchQuery.trim() && searchCategory === 'all' && recentAppItems.length > 0 && (
              <div className="relative z-10 space-y-2 border-t border-black/5 dark:border-white/10 pt-2.5">
                <div className="text-[11px] font-medium opacity-70 px-1">باز شده اخیر</div>
                <div className="grid grid-cols-4 gap-2">
                  {recentAppItems.map((app) => (
                    <button
                      key={`recent-${app.id}`}
                      onClick={() => openApp(app.id)}
                      onPointerEnter={() => preloadAppChunk(app.id)}
                      className="flex flex-col items-center gap-1 p-1 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                    >
                      <div className="w-11 h-11 rounded-[13px] overflow-hidden shadow-md ring-1 ring-white/20">
                        <IosAppGlyph id={app.id} />
                      </div>
                      <span className="text-[10px] font-medium truncate w-full text-center">
                        {getLabel(app.id, app.name)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Filtered App Results or Friendly Empty State */}
            {searchResults.length > 0 ? (
              <div className="relative z-10 grid grid-cols-4 gap-3 max-h-[48vh] overflow-y-auto os-scroll py-1">
                {searchResults.map((app) => (
                  <button
                    key={app.id}
                    onClick={() => openApp(app.id)}
                    onPointerEnter={() => preloadAppChunk(app.id)}
                    className="flex flex-col items-center gap-1.5 p-1 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                  >
                    <div className="w-12 h-12 rounded-[14px] overflow-hidden shadow-md ring-1 ring-white/20">
                      <IosAppGlyph id={app.id} />
                    </div>
                    <span className="text-[11px] font-medium truncate w-full text-center">
                      {getLabel(app.id, app.name)}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="relative z-10 py-8 text-center space-y-2.5">
                <div className="text-sm font-semibold opacity-90">برنامه‌ای با این نام پیدا نشد</div>
                <p className="text-xs opacity-65">عبارت دیگری امتحان کنید یا فیلتر دسته‌بندی را تغییر دهید.</p>
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setSearchCategory('all');
                  }}
                  className="px-4 py-1.5 rounded-full bg-white text-slate-950 text-xs font-bold hover:bg-slate-200 transition-colors"
                >
                  پاک کردن جستجو
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Control Center Drawer */}
      <ControlCenter
        open={controlOpen}
        onClose={handleCloseControl}
        themeMode={themeMode}
        onChangeTheme={(mode) => {
          setThemeMode(mode);
          showToast(
            mode === 'glass' ? 'پوسته شیشه‌ای (Liquid Glass)' : mode === 'dark' ? 'پوسته تیره فعال شد' : 'پوسته روشن فعال شد'
          );
        }}
        soundEnabled={soundEnabled}
        onToggleSound={handleToggleSound}
        brightness={brightness}
        onChangeBrightness={setBrightness}
        musicVolume={musicVolume}
        onChangeMusicVolume={setMusicVolume}
        track={currentTrack}
        isPlaying={isPlaying}
        onTogglePlay={handleTogglePlay}
        onNextTrack={handleNextTrack}
        onOpenSettings={handleOpenSettings}
        onLockScreen={handleLockScreen}
        inEitaa={eitaaInfo.inEitaa}
      />

      {/* First-Time Unified Profile Onboarding */}
      {!isLocked && !profile.onboardingCompleted && (
        <ProfileOnboarding
          initialProfile={profile}
          onComplete={(next) => {
            handleUpdateProfile(next);
            showToast(`خوش آمدید، ${next.displayName}!`);
          }}
          onSkip={() => {
            handleUpdateProfile({ ...profile, onboardingCompleted: true });
          }}
        />
      )}

      {/* iOS-Style Lock Screen */}
      {isLocked && (
        <LockScreen
          wallpaper={wallpaper}
          now={now}
          profile={profile}
          passcodeEnabled={passcodeState.enabled}
          passcodeLength={passcodeState.length}
          updateNotice={siteConfig.appUpdateNotice}
          onUnlock={() => setIsLocked(false)}
        />
      )}
    </div>
  );
}
