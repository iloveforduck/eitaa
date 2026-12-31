import type {
  LinkedSession,
  MessengerPlatform,
  PublicPlayerProfile,
  UserProfile,
} from '../types/profile';

const PROFILE_KEY = 'eitaaos_unified_profile_v1';

export const IRAN_CITIES = [
  'تهران',
  'مشهد',
  'اصفهان',
  'شیراز',
  'تبریز',
  'کرج',
  'اهواز',
  'قم',
  'رشت',
  'یزد',
  'کرمانشاه',
  'ارومیه',
  'زاهدان',
  'همدان',
  'ساری',
  'بندرعباس',
];

export const AVATAR_GRADIENTS = [
  '#2563eb',
  '#0d9488',
  '#d97706',
  '#e11d48',
  '#4f46e5',
  '#059669',
  '#0284c7',
  '#7c3aed',
];

export type DetectionSource = 'sdk' | 'query' | 'referrer' | 'userAgent' | 'default';

export interface DetectedMessengerContext {
  platform: MessengerPlatform;
  inMessenger: boolean;
  autoDetected: boolean;
  source: DetectionSource;
  sourceLabel: string;
  displayName?: string;
  handle?: string;
  avatarUrl?: string;
}

const PLATFORM_NAMES: Record<MessengerPlatform, string> = {
  bale: 'بله',
  telegram: 'تلگرام',
  eitaa: 'ایتا',
};

type MiniAppUser = {
  first_name?: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
};

type MiniAppSdk = {
  initData?: string;
  initDataUnsafe?: { user?: MiniAppUser };
  platform?: string;
  version?: string;
};

function extractUserFields(sdk?: MiniAppSdk) {
  const u = sdk?.initDataUnsafe?.user;
  if (!u) return { displayName: undefined, handle: undefined, avatarUrl: undefined };
  const displayName = `${u.first_name || ''} ${u.last_name || ''}`.trim() || undefined;
  const handle = u.username ? `@${u.username.replace(/^@+/, '')}` : undefined;
  const avatarUrl = u.photo_url || undefined;
  return { displayName, handle, avatarUrl };
}

export function detectMessengerContext(): DetectedMessengerContext {
  if (typeof window === 'undefined') {
    return {
      platform: 'eitaa',
      inMessenger: false,
      autoDetected: false,
      source: 'default',
      sourceLabel: 'محیط پیش‌فرض',
    };
  }

  const win = window as unknown as {
    Eitaa?: { WebApp?: MiniAppSdk };
    Telegram?: { WebApp?: MiniAppSdk };
    Bale?: { WebApp?: MiniAppSdk };
  };

  // 1. Live SDK detection with initData / user payload (highest confidence)
  if (win.Bale?.WebApp && (win.Bale.WebApp.initData || win.Bale.WebApp.initDataUnsafe?.user)) {
    return {
      platform: 'bale',
      inMessenger: Boolean(win.Bale.WebApp.initData),
      autoDetected: true,
      source: 'sdk',
      sourceLabel: 'تشخیص خودکار از بله',
      ...extractUserFields(win.Bale.WebApp),
    };
  }
  if (win.Telegram?.WebApp && (win.Telegram.WebApp.initData || win.Telegram.WebApp.initDataUnsafe?.user)) {
    return {
      platform: 'telegram',
      inMessenger: Boolean(win.Telegram.WebApp.initData),
      autoDetected: true,
      source: 'sdk',
      sourceLabel: 'تشخیص خودکار از تلگرام',
      ...extractUserFields(win.Telegram.WebApp),
    };
  }
  if (win.Eitaa?.WebApp && (win.Eitaa.WebApp.initData || win.Eitaa.WebApp.initDataUnsafe?.user)) {
    return {
      platform: 'eitaa',
      inMessenger: Boolean(win.Eitaa.WebApp.initData),
      autoDetected: true,
      source: 'sdk',
      sourceLabel: 'تشخیص خودکار از ایتا',
      ...extractUserFields(win.Eitaa.WebApp),
    };
  }

  // 2. Query / Hash parameters injected by messenger webviews
  try {
    const search = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const rawPlatform = (
      search.get('platform') ||
      search.get('messenger') ||
      search.get('source') ||
      hashParams.get('platform') ||
      ''
    ).toLowerCase();

    if (rawPlatform === 'bale' || rawPlatform === 'telegram' || rawPlatform === 'eitaa') {
      const sdk =
        rawPlatform === 'bale'
          ? win.Bale?.WebApp
          : rawPlatform === 'telegram'
            ? win.Telegram?.WebApp
            : win.Eitaa?.WebApp;
      return {
        platform: rawPlatform,
        inMessenger: Boolean(sdk?.initData),
        autoDetected: true,
        source: 'query',
        sourceLabel: `تشخیص خودکار از ${PLATFORM_NAMES[rawPlatform]}`,
        ...extractUserFields(sdk),
      };
    }

    if (search.has('tgWebAppStartParam') || search.has('tgWebAppPlatform') || hashParams.has('tgWebAppData')) {
      return {
        platform: 'telegram',
        inMessenger: true,
        autoDetected: true,
        source: 'query',
        sourceLabel: 'تشخیص خودکار از تلگرام',
        ...extractUserFields(win.Telegram?.WebApp),
      };
    }
  } catch {}

  // 3. Referrer host check (when launched from web.eitaa.com, web.bale.ai, web.telegram.org)
  try {
    const ref = (document.referrer || '').toLowerCase();
    if (ref.includes('bale.ai') || ref.includes('ble.ir')) {
      return {
        platform: 'bale',
        inMessenger: true,
        autoDetected: true,
        source: 'referrer',
        sourceLabel: 'تشخیص خودکار از بله',
        ...extractUserFields(win.Bale?.WebApp),
      };
    }
    if (ref.includes('telegram.org') || ref.includes('t.me')) {
      return {
        platform: 'telegram',
        inMessenger: true,
        autoDetected: true,
        source: 'referrer',
        sourceLabel: 'تشخیص خودکار از تلگرام',
        ...extractUserFields(win.Telegram?.WebApp),
      };
    }
    if (ref.includes('eitaa.com') || ref.includes('eitaayar.ir')) {
      return {
        platform: 'eitaa',
        inMessenger: true,
        autoDetected: true,
        source: 'referrer',
        sourceLabel: 'تشخیص خودکار از ایتا',
        ...extractUserFields(win.Eitaa?.WebApp),
      };
    }
  } catch {}

  // 4. User-Agent check (in-app WebView)
  try {
    const ua = (navigator.userAgent || '').toLowerCase();
    if (ua.includes('bale')) {
      return {
        platform: 'bale',
        inMessenger: true,
        autoDetected: true,
        source: 'userAgent',
        sourceLabel: 'تشخیص خودکار از بله',
        ...extractUserFields(win.Bale?.WebApp),
      };
    }
    if (ua.includes('telegram')) {
      return {
        platform: 'telegram',
        inMessenger: true,
        autoDetected: true,
        source: 'userAgent',
        sourceLabel: 'تشخیص خودکار از تلگرام',
        ...extractUserFields(win.Telegram?.WebApp),
      };
    }
    if (ua.includes('eitaa')) {
      return {
        platform: 'eitaa',
        inMessenger: true,
        autoDetected: true,
        source: 'userAgent',
        sourceLabel: 'تشخیص خودکار از ایتا',
        ...extractUserFields(win.Eitaa?.WebApp),
      };
    }
  } catch {}

  // 5. Standalone web browser fallback (Eitaa OS default, clearly marked)
  return {
    platform: 'eitaa',
    inMessenger: false,
    autoDetected: false,
    source: 'default',
    sourceLabel: 'مرورگر وب · پیش‌فرض ایتا',
  };
}

export function normalizeHandle(raw: string): string {
  const cleaned = raw.trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9._]/g, '').slice(0, 24);
  return cleaned ? `@${cleaned.toLowerCase()}` : '';
}

function buildDefaultSessions(
  platform: MessengerPlatform,
  displayName: string,
  handle: string,
  avatarUrl?: string
): LinkedSession[] {
  const now = Date.now();
  return (['eitaa', 'telegram', 'bale'] as MessengerPlatform[]).map((p) => ({
    platform: p,
    connected: p === platform,
    displayName: p === platform ? displayName : '',
    handle: p === platform ? handle : '',
    avatarUrl: p === platform ? avatarUrl : undefined,
    lastActiveAt: p === platform ? now : 0,
  }));
}

export function createInitialProfile(): UserProfile {
  const ctx = detectMessengerContext();
  const displayName = ctx.displayName || 'کاربر';
  const handle = ctx.handle || '';
  return {
    displayName,
    handle,
    age: null,
    city: 'تهران',
    bio: '',
    avatarUrl: ctx.avatarUrl,
    avatarColor: AVATAR_GRADIENTS[0],
    useMessengerAvatar: Boolean(ctx.avatarUrl),
    primaryPlatform: ctx.platform,
    sessions: buildDefaultSessions(ctx.platform, displayName, handle, ctx.avatarUrl),
    onboardingCompleted: false,
    updatedAt: Date.now(),
  };
}

export function loadUserProfile(): UserProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UserProfile>;
      const detected = detectMessengerContext();
      // Always trust live auto-detected platform when inside a messenger or explicit source
      const primaryPlatform: MessengerPlatform = detected.autoDetected
        ? detected.platform
        : parsed.primaryPlatform === 'bale' ||
            parsed.primaryPlatform === 'telegram' ||
            parsed.primaryPlatform === 'eitaa'
          ? parsed.primaryPlatform
          : detected.platform;

      const displayName = (parsed.displayName || detected.displayName || 'کاربر').slice(0, 32);
      const handle = normalizeHandle(parsed.handle || detected.handle || '');
      const now = Date.now();
      const sessions: LinkedSession[] =
        Array.isArray(parsed.sessions) && parsed.sessions.length > 0
          ? (['eitaa', 'telegram', 'bale'] as MessengerPlatform[]).map((p) => {
              const existing = parsed.sessions?.find((s) => s.platform === p);
              if (p === primaryPlatform && detected.autoDetected) {
                return {
                  platform: p,
                  connected: true,
                  displayName: existing?.displayName || detected.displayName || displayName,
                  handle: existing?.handle || detected.handle || handle,
                  avatarUrl: detected.avatarUrl || existing?.avatarUrl,
                  lastActiveAt: now,
                };
              }
              return (
                existing || {
                  platform: p,
                  connected: p === primaryPlatform,
                  displayName: p === primaryPlatform ? displayName : '',
                  handle: p === primaryPlatform ? handle : '',
                  lastActiveAt: p === primaryPlatform ? now : 0,
                }
              );
            })
          : buildDefaultSessions(primaryPlatform, displayName, handle, parsed.avatarUrl || detected.avatarUrl);

      return {
        displayName,
        handle,
        age:
          typeof parsed.age === 'number' && parsed.age >= 13 && parsed.age <= 99
            ? Math.round(parsed.age)
            : null,
        city: typeof parsed.city === 'string' && parsed.city.trim() ? parsed.city.trim().slice(0, 32) : 'تهران',
        bio: typeof parsed.bio === 'string' ? parsed.bio.slice(0, 140) : '',
        avatarUrl: typeof parsed.avatarUrl === 'string' ? parsed.avatarUrl : detected.avatarUrl,
        avatarColor:
          typeof parsed.avatarColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(parsed.avatarColor)
            ? parsed.avatarColor
            : AVATAR_GRADIENTS[0],
        useMessengerAvatar: Boolean(parsed.useMessengerAvatar),
        primaryPlatform,
        sessions,
        onboardingCompleted: Boolean(parsed.onboardingCompleted),
        updatedAt: Number(parsed.updatedAt) || now,
      };
    }
  } catch {}
  return createInitialProfile();
}

export function saveUserProfile(profile: UserProfile): UserProfile {
  const next: UserProfile = {
    ...profile,
    displayName: (profile.displayName || 'کاربر').trim().slice(0, 32) || 'کاربر',
    handle: normalizeHandle(profile.handle || ''),
    city: (profile.city || 'تهران').trim().slice(0, 32),
    bio: (profile.bio || '').trim().slice(0, 140),
    updatedAt: Date.now(),
  };
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(next));
    localStorage.setItem('eitaaos_player_name', next.displayName);
  } catch {}
  return next;
}

export function getEffectiveAvatarUrl(profile: UserProfile): string | undefined {
  if (profile.useMessengerAvatar) {
    const activeSession = profile.sessions.find(
      (s) => s.platform === profile.primaryPlatform && s.avatarUrl
    );
    if (activeSession?.avatarUrl) return activeSession.avatarUrl;
    const detected = detectMessengerContext();
    if (detected.avatarUrl) return detected.avatarUrl;
  }
  return profile.avatarUrl;
}

export function toPublicPlayerProfile(profile: UserProfile): PublicPlayerProfile {
  const avatarUrl = getEffectiveAvatarUrl(profile);
  // Skip sending oversized base64 images over WebSocket; only send short URLs or compact thumbs
  const safeAvatarUrl =
    avatarUrl && avatarUrl.length <= 16_000 ? avatarUrl : undefined;
  return {
    name: profile.displayName || 'کاربر',
    handle: profile.handle || '',
    platform: profile.primaryPlatform,
    avatarColor: profile.avatarColor || AVATAR_GRADIENTS[0],
    ...(safeAvatarUrl ? { avatarUrl: safeAvatarUrl } : {}),
  };
}

export async function compressAvatarFile(file: File, maxSize = 160): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('خواندن تصویر ناموفق بود.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('فرمت تصویر پشتیبانی نمی‌شود.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(maxSize / img.width, maxSize / img.height, 1);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('خطا در پردازش تصویر.'));
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
