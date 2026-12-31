export type MessengerPlatform = 'eitaa' | 'telegram' | 'bale';

export interface PlatformMeta {
  id: MessengerPlatform;
  name: string;
  dotClass: string;
  hex: string;
  ringClass: string;
  badgeClass: string;
  softBg: string;
}

export const PLATFORM_META: Record<MessengerPlatform, PlatformMeta> = {
  bale: {
    id: 'bale',
    name: 'بله',
    dotClass: 'bg-emerald-400',
    hex: '#10b981',
    ringClass: 'ring-emerald-400/50',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35',
    softBg: 'from-emerald-500/25 to-teal-600/15',
  },
  telegram: {
    id: 'telegram',
    name: 'تلگرام',
    dotClass: 'bg-sky-400',
    hex: '#229ed9',
    ringClass: 'ring-sky-400/50',
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-400/35',
    softBg: 'from-sky-500/25 to-blue-600/15',
  },
  eitaa: {
    id: 'eitaa',
    name: 'ایتا',
    dotClass: 'bg-amber-400',
    hex: '#f59e0b',
    ringClass: 'ring-amber-400/50',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-400/35',
    softBg: 'from-amber-500/25 to-orange-600/15',
  },
};

export interface LinkedSession {
  platform: MessengerPlatform;
  connected: boolean;
  displayName: string;
  handle: string;
  avatarUrl?: string;
  lastActiveAt: number;
}

export interface UserProfile {
  displayName: string;
  handle: string;
  age: number | null;
  city: string;
  bio: string;
  avatarUrl?: string;
  avatarColor: string;
  useMessengerAvatar: boolean;
  primaryPlatform: MessengerPlatform;
  sessions: LinkedSession[];
  onboardingCompleted: boolean;
  updatedAt: number;
}

export interface PublicPlayerProfile {
  name: string;
  handle: string;
  platform: MessengerPlatform;
  avatarColor: string;
  avatarUrl?: string;
}
