export type AppId =
  | 'weather'
  | 'markets'
  | 'games'
  | 'spy'
  | 'xo'
  | 'hextris'
  | 'tetris'
  | 'tower'
  | 'breakout'
  | 'puzzle2048'
  | 'music'
  | 'anime'
  | 'calculator'
  | 'notes'
  | 'clock'
  | 'settings'
  | 'quiz'
  | 'dating'
  | 'aichat'
  | 'negareno'
  | 'camera';

export type ThemeMode = 'dark' | 'light' | 'glass';

export type WallpaperId = 'dusk' | 'glass' | 'ocean' | 'desert' | 'graphite';

export interface OSNotification {
  id: string;
  title: string;
  body: string;
}

export interface NowPlayingState {
  trackId: string;
  title: string;
  artist: string;
  isPlaying: boolean;
  progressSec: number;
  durationSec: number;
}

export interface CustomMusicItem {
  id: string;
  title: string;
  artist: string;
  album: string;
  genre: string;
  durationSec: number;
  bpm: number;
  mood: string;
  accent: string;
  noteLine: string;
}

export interface CustomAnimeItem {
  id: string;
  title: string;
  originalTitle: string;
  year: number;
  rating: number;
  studio: string;
  genre: string;
  status: 'در حال پخش' | 'پایان‌یافته';
  airDay: string;
  cover?: string;
  gradient: string;
  synopsis: string;
}

export interface AppUpdateNotice {
  releaseId: string;
  version: string;
  title: string;
  changelog: string;
  forceReload: boolean;
  publishedAt: number;
}

export interface AppModuleOverride {
  version?: string;
  badge?: string;
  description?: string;
}

export interface CustomModuleApp {
  id: string;
  name: string;
  category: 'tools' | 'games' | 'content';
  version: string;
  description: string;
  iconColor: string;
  url: string;
  enabled: boolean;
}

export interface SiteConfig {
  version: number;
  updatedAt: number;
  siteName: string;
  greetingSubtitle: string;
  announcementEnabled: boolean;
  announcementText: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  defaultTheme: ThemeMode;
  defaultWallpaper: WallpaperId;
  disabledApps: AppId[];
  appLabelOverrides: Partial<Record<AppId, string>>;
  appModuleOverrides?: Partial<Record<AppId, AppModuleOverride>>;
  customApps?: CustomModuleApp[];
  appUpdateNotice?: AppUpdateNotice | null;
  customCss: string;
  featuredSpyBadge: string;
  customMusic: CustomMusicItem[];
  customAnime: CustomAnimeItem[];
}
