import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AppId,
  AppModuleOverride,
  AppUpdateNotice,
  CustomAnimeItem,
  CustomModuleApp,
  CustomMusicItem,
  SiteConfig,
  ThemeMode,
  WallpaperId,
} from '../src/types/os';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const CONFIG_FILE = path.join(DATA_DIR, 'site-config.json');
const AUTH_FILE = path.join(DATA_DIR, 'admin-auth.json');

const ALLOWED_THEMES: ThemeMode[] = ['dark', 'light', 'glass'];
const ALLOWED_WALLPAPERS: WallpaperId[] = ['dusk', 'glass', 'ocean', 'desert', 'graphite'];
const ALLOWED_APPS: AppId[] = [
  'weather', 'markets', 'games', 'spy', 'xo', 'hextris', 'tetris', 'tower',
  'breakout', 'puzzle2048', 'music', 'anime', 'calculator', 'notes', 'clock', 'settings',
  'quiz', 'dating', 'aichat', 'negareno', 'camera',
];

export const DEFAULT_SITE_CONFIG: SiteConfig = {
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
  appModuleOverrides: {},
  customApps: [],
  appUpdateNotice: null,
  customCss: '',
  featuredSpyBadge: 'آنلاین چندنفره · ویس و چت زنده',
  customMusic: [],
  customAnime: [],
};

// Session signing key (never persisted or put in .env.example)
const SESSION_SECRET = process.env.ADMIN_SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours
const revokedJtis = new Set<string>();

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function atomicWriteJson(filePath: string, data: unknown) {
  ensureDataDir();
  const tmp = `${filePath}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmp, filePath);
}

export function sanitizeCustomCss(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let css = raw.slice(0, 12_000);
  // Strip HTML tag breakouts and dangerous CSS directives
  css = css.replace(/[<>]/g, '');
  css = css.replace(/@import\b[^;]*;?/gi, '');
  css = css.replace(/expression\s*\([^)]*\)/gi, '');
  css = css.replace(/behavior\s*:[^;]*;?/gi, '');
  css = css.replace(/-moz-binding\s*:[^;]*;?/gi, '');
  css = css.replace(/javascript\s*:/gi, '');
  css = css.replace(/vbscript\s*:/gi, '');
  css = css.replace(/url\s*\(\s*(['"]?)(.*?)\1\s*\)/gi, (_m, _q, inner: string) => {
    const trimmed = inner.trim();
    if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('https://')) {
      return `url("${trimmed.replace(/["'()]/g, '')}")`;
    }
    return 'none';
  });
  return css.trim();
}

export function isSafeMediaUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const t = url.trim();
  if (!t) return false;
  if (t.startsWith('/src/assets/')) return true;
  try {
    const parsed = new URL(t);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function sanitizeSiteConfig(input: unknown, fallback: SiteConfig = DEFAULT_SITE_CONFIG): SiteConfig {
  const src = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const safeStr = (v: unknown, def: string, max = 200) =>
    typeof v === 'string' ? v.trim().slice(0, max) : def;

  const defaultTheme = ALLOWED_THEMES.includes(src.defaultTheme as ThemeMode)
    ? (src.defaultTheme as ThemeMode)
    : fallback.defaultTheme;

  const defaultWallpaper = ALLOWED_WALLPAPERS.includes(src.defaultWallpaper as WallpaperId)
    ? (src.defaultWallpaper as WallpaperId)
    : fallback.defaultWallpaper;

  const rawDisabled = Array.isArray(src.disabledApps) ? src.disabledApps : fallback.disabledApps;
  // Never allow disabling 'settings' so users always retain theme/audio controls
  const disabledApps = Array.from(
    new Set(
      rawDisabled.filter(
        (id): id is AppId =>
          typeof id === 'string' &&
          ALLOWED_APPS.includes(id as AppId) &&
          id !== 'settings'
      )
    )
  );

  const rawOverrides =
    src.appLabelOverrides && typeof src.appLabelOverrides === 'object'
      ? (src.appLabelOverrides as Record<string, unknown>)
      : fallback.appLabelOverrides;
  const appLabelOverrides: Partial<Record<AppId, string>> = {};
  for (const [k, v] of Object.entries(rawOverrides || {})) {
    if (ALLOWED_APPS.includes(k as AppId) && typeof v === 'string' && v.trim()) {
      appLabelOverrides[k as AppId] = v.trim().slice(0, 24);
    }
  }

  const rawMusic = Array.isArray(src.customMusic) ? src.customMusic : fallback.customMusic;
  const customMusic: CustomMusicItem[] = rawMusic
    .slice(0, 40)
    .map((item) => {
      const m = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const id = safeStr(m.id, `cm-${crypto.randomUUID().slice(0, 6)}`, 40).replace(/[^a-zA-Z0-9_-]/g, '');
      const title = safeStr(m.title, '', 60);
      if (!title || !id) return null;
      const accent = typeof m.accent === 'string' && /^#[0-9a-fA-F]{6}$/.test(m.accent) ? m.accent : '#38bdf8';
      return {
        id,
        title,
        artist: safeStr(m.artist, 'هنرمند ایتا او‌اس', 60),
        album: safeStr(m.album, 'مجموعه اختصاصی', 60),
        genre: safeStr(m.genre, 'لوفای آرام', 40),
        durationSec: Math.max(60, Math.min(600, Math.round(Number(m.durationSec) || 195))),
        bpm: Math.max(50, Math.min(160, Math.round(Number(m.bpm) || 78))),
        mood: safeStr(m.mood, 'آرام', 40),
        accent,
        noteLine: safeStr(m.noteLine, 'افزوده‌شده از پنل مدیریت', 180),
      };
    })
    .filter((x): x is CustomMusicItem => x !== null);

  const rawAnime = Array.isArray(src.customAnime) ? src.customAnime : fallback.customAnime;
  const customAnime: CustomAnimeItem[] = rawAnime
    .slice(0, 40)
    .map((item): CustomAnimeItem | null => {
      const a = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const id = safeStr(a.id, `ca-${crypto.randomUUID().slice(0, 6)}`, 40).replace(/[^a-zA-Z0-9_-]/g, '');
      const title = safeStr(a.title, '', 80);
      if (!title || !id) return null;
      const status: 'در حال پخش' | 'پایان‌یافته' =
        a.status === 'پایان‌یافته' ? 'پایان‌یافته' : 'در حال پخش';
      const cover = isSafeMediaUrl(a.cover) ? a.cover.trim() : undefined;
      return {
        id,
        title,
        originalTitle: safeStr(a.originalTitle, title, 80),
        year: Math.max(1980, Math.min(2035, Math.round(Number(a.year) || 2026))),
        rating: Math.max(1, Math.min(10, Number((Number(a.rating) || 8.8).toFixed(1)))),
        studio: safeStr(a.studio, 'استودیو مستقل', 60),
        genre: safeStr(a.genre, 'ماجراجویی · فانتزی', 60),
        status,
        airDay: safeStr(a.airDay, 'جمعه', 24),
        ...(cover ? { cover } : {}),
        gradient: safeStr(a.gradient, 'from-indigo-700 via-sky-700 to-cyan-600', 80).replace(/[^a-zA-Z0-9\-\s]/g, ''),
        synopsis: safeStr(a.synopsis, 'توضیحات ثبت‌شده توسط مدیر سایت.', 400),
      };
    })
    .filter((x): x is CustomAnimeItem => x !== null);

  const rawModOverrides =
    src.appModuleOverrides && typeof src.appModuleOverrides === 'object'
      ? (src.appModuleOverrides as Record<string, unknown>)
      : fallback.appModuleOverrides;
  const appModuleOverrides: Partial<Record<AppId, AppModuleOverride>> = {};
  for (const [k, v] of Object.entries(rawModOverrides || {})) {
    if (ALLOWED_APPS.includes(k as AppId) && v && typeof v === 'object') {
      const ov = v as Record<string, unknown>;
      appModuleOverrides[k as AppId] = {
        ...(typeof ov.version === 'string' && ov.version.trim() ? { version: ov.version.trim().slice(0, 16) } : {}),
        ...(typeof ov.badge === 'string' && ov.badge.trim() ? { badge: ov.badge.trim().slice(0, 16) } : {}),
        ...(typeof ov.description === 'string' && ov.description.trim()
          ? { description: ov.description.trim().slice(0, 120) }
          : {}),
      };
    }
  }

  const rawCustomApps = Array.isArray(src.customApps) ? src.customApps : fallback.customApps || [];
  const customApps: CustomModuleApp[] = rawCustomApps
    .slice(0, 24)
    .map((item): CustomModuleApp | null => {
      const c = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const id = safeStr(c.id, `mod-${crypto.randomUUID().slice(0, 6)}`, 36).replace(/[^a-zA-Z0-9_-]/g, '');
      const name = safeStr(c.name, '', 32);
      const url = typeof c.url === 'string' ? c.url.trim() : '';
      if (!id || !name || !isSafeMediaUrl(url) || !url.startsWith('https://')) return null;
      const category: CustomModuleApp['category'] =
        c.category === 'games' || c.category === 'content' ? c.category : 'tools';
      const iconColor =
        typeof c.iconColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(c.iconColor) ? c.iconColor : '#0ea5e9';
      return {
        id,
        name,
        category,
        version: safeStr(c.version, '1.0.0', 16) || '1.0.0',
        description: safeStr(c.description, 'ماژول افزوده‌شده از پنل مدیریت', 120),
        iconColor,
        url,
        enabled: c.enabled !== false,
      };
    })
    .filter((x): x is CustomModuleApp => x !== null);

  let appUpdateNotice: AppUpdateNotice | null = fallback.appUpdateNotice || null;
  if (src.appUpdateNotice === null) {
    appUpdateNotice = null;
  } else if (src.appUpdateNotice && typeof src.appUpdateNotice === 'object') {
    const u = src.appUpdateNotice as Record<string, unknown>;
    const title = safeStr(u.title, '', 80);
    const version = safeStr(u.version, '', 20);
    if (title && version) {
      appUpdateNotice = {
        releaseId: safeStr(u.releaseId, `rel-${Date.now()}`, 40).replace(/[^a-zA-Z0-9_-]/g, '') || `rel-${Date.now()}`,
        version,
        title,
        changelog: safeStr(u.changelog, '', 360),
        forceReload: Boolean(u.forceReload),
        publishedAt: Number(u.publishedAt) || Date.now(),
      };
    }
  }

  return {
    version: (Number(fallback.version) || 1) + 1,
    updatedAt: Date.now(),
    siteName: safeStr(src.siteName, fallback.siteName, 40) || DEFAULT_SITE_CONFIG.siteName,
    greetingSubtitle: safeStr(src.greetingSubtitle, fallback.greetingSubtitle, 100),
    announcementEnabled: Boolean(src.announcementEnabled),
    announcementText: safeStr(src.announcementText, fallback.announcementText, 180),
    maintenanceMode: Boolean(src.maintenanceMode),
    maintenanceMessage: safeStr(src.maintenanceMessage, fallback.maintenanceMessage, 240),
    defaultTheme,
    defaultWallpaper,
    disabledApps,
    appLabelOverrides,
    appModuleOverrides,
    customApps,
    appUpdateNotice,
    customCss: sanitizeCustomCss(src.customCss),
    featuredSpyBadge: safeStr(src.featuredSpyBadge, fallback.featuredSpyBadge, 64),
    customMusic,
    customAnime,
  };
}

let cachedConfig: SiteConfig | null = null;

export function loadSiteConfig(): SiteConfig {
  if (cachedConfig) return cachedConfig;
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'));
      const sanitized = sanitizeSiteConfig(parsed, DEFAULT_SITE_CONFIG);
      sanitized.version = Number(parsed.version) || 1;
      sanitized.updatedAt = Number(parsed.updatedAt) || Date.now();
      cachedConfig = sanitized;
      return sanitized;
    }
  } catch {
    // Fallback cleanly to default config
  }
  cachedConfig = { ...DEFAULT_SITE_CONFIG };
  return cachedConfig;
}

export function saveSiteConfig(input: unknown): SiteConfig {
  const current = loadSiteConfig();
  const next = sanitizeSiteConfig(input, current);
  atomicWriteJson(CONFIG_FILE, next);
  cachedConfig = next;
  return next;
}

export function resetSiteConfig(): SiteConfig {
  const current = loadSiteConfig();
  const next: SiteConfig = {
    ...DEFAULT_SITE_CONFIG,
    version: current.version + 1,
    updatedAt: Date.now(),
  };
  atomicWriteJson(CONFIG_FILE, next);
  cachedConfig = next;
  return next;
}

// ---------------------------------------------------------------------------
// Secure Admin Password Auth (scrypt + HMAC Bearer Session Tokens)
// ---------------------------------------------------------------------------
interface StoredAuth {
  salt: string;
  hash: string;
  createdAt: number;
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function getStoredAuth(): StoredAuth | null {
  try {
    if (fs.existsSync(AUTH_FILE)) {
      const data = JSON.parse(fs.readFileSync(AUTH_FILE, 'utf-8')) as StoredAuth;
      if (data?.salt && data?.hash) return data;
    }
  } catch {}
  return null;
}

export function getAdminAuthStatus(): { configured: boolean; source: 'env' | 'claimed' | 'none' } {
  const envPass = process.env.ADMIN_PASSWORD?.trim();
  if (envPass) return { configured: true, source: 'env' };
  if (getStoredAuth()) return { configured: true, source: 'claimed' };
  return { configured: false, source: 'none' };
}

export function claimFirstAdminPassword(password: string): { ok: true } | { ok: false; error: string } {
  const status = getAdminAuthStatus();
  if (status.configured) {
    return { ok: false, error: 'رمز عبور مدیر قبلاً تنظیم شده است.' };
  }
  const clean = typeof password === 'string' ? password.trim() : '';
  if (clean.length < 6) {
    return { ok: false, error: 'رمز عبور باید حداقل ۶ کاراکتر باشد.' };
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPassword(clean, salt);
  atomicWriteJson(AUTH_FILE, { salt, hash, createdAt: Date.now() } satisfies StoredAuth);
  return { ok: true };
}

export function verifyAdminPassword(password: string): boolean {
  const clean = typeof password === 'string' ? password.trim() : '';
  if (!clean) return false;
  const envPass = process.env.ADMIN_PASSWORD?.trim();
  if (envPass) {
    const a = Buffer.from(crypto.createHash('sha256').update(clean).digest());
    const b = Buffer.from(crypto.createHash('sha256').update(envPass).digest());
    return crypto.timingSafeEqual(a, b);
  }
  const stored = getStoredAuth();
  if (!stored) return false;
  const computed = Buffer.from(hashPassword(clean, stored.salt), 'hex');
  const expected = Buffer.from(stored.hash, 'hex');
  return computed.length === expected.length && crypto.timingSafeEqual(computed, expected);
}

export function issueAdminToken(): { token: string; expiresAt: number } {
  const now = Date.now();
  const payload = {
    iat: now,
    exp: now + TOKEN_TTL_MS,
    jti: crypto.randomUUID(),
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return { token: `${encoded}.${sig}`, expiresAt: payload.exp };
}

export function verifyAdminToken(token: string | undefined): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as {
      exp: number;
      jti: string;
    };
    if (!payload?.exp || Date.now() > payload.exp) return false;
    if (revokedJtis.has(payload.jti)) return false;
    return true;
  } catch {
    return false;
  }
}

export function revokeAdminToken(token: string | undefined): void {
  if (!token || typeof token !== 'string') return;
  const parts = token.split('.');
  if (parts.length !== 2) return;
  try {
    const payload = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf-8')) as { jti?: string };
    if (payload?.jti) revokedJtis.add(payload.jti);
  } catch {}
}
