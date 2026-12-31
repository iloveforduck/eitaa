import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface SpEpisodeEntry {
  title?: string;
  description?: string;
  spoiler?: string;
  poster?: string;
  streamUrl?: string;
  streamUrl320?: string;
  streamUrl720?: string;
  subtitleFa?: string;
  subtitleEn?: string;
  watchUrl?: string;
}

export interface SpAnimeEntry {
  title?: string;
  description?: string;
  synopsis?: string;
  categories?: string[];
  genres?: string[];
  status?: string;
  year?: number | null;
  rating?: number | null;
  poster?: string;
  episodes?: Record<string, SpEpisodeEntry>;
}

export interface LocalSpDocument {
  version: number;
  updatedAt: number;
  anime: Record<string, SpAnimeEntry>;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const SP_FILE = path.join(DATA_DIR, 'anime-sp.json');
const MAX_ANIME_ENTRIES = 1000;
const MAX_EPISODES_PER_ANIME = 600;
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,48}$/;
const SAFE_EP_KEY_RE = /^[a-zA-Z0-9_:-]{1,80}$/;

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function atomicWriteJson(filePath: string, data: unknown) {
  ensureDataDir();
  const resolved = path.resolve(filePath);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid storage path');
  }
  const tmp = `${resolved}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmp, resolved);
}

export function isValidAnimeId(id: string): boolean {
  return SAFE_ID_RE.test(id);
}

export function isSafeHttpsUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return '';
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

function safeText(raw: unknown, maxLen: number): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().slice(0, maxLen);
  return trimmed || undefined;
}

function safeCategories(raw: unknown): string[] | undefined {
  if (typeof raw === 'string') {
    const list = raw
      .split(/[،,|]/)
      .map((s) => s.trim().slice(0, 32))
      .filter(Boolean);
    const dedup = Array.from(new Set(list)).slice(0, 12);
    return dedup.length > 0 ? dedup : undefined;
  }
  if (!Array.isArray(raw)) return undefined;
  const out: string[] = [];
  for (const item of raw) {
    const name =
      typeof item === 'string'
        ? item.trim().slice(0, 32)
        : item && typeof item === 'object'
          ? String((item as { title?: unknown; name?: unknown }).title || (item as { name?: unknown }).name || '')
              .trim()
              .slice(0, 32)
          : '';
    if (name && !out.includes(name)) out.push(name);
    if (out.length >= 12) break;
  }
  return out.length > 0 ? out : undefined;
}

function safeYear(raw: unknown): number | undefined {
  if (raw === null || raw === undefined || raw === '') return undefined;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 1950 || n > 2100) return undefined;
  return Math.round(n);
}

function safeRating(raw: unknown): number | undefined {
  if (raw === null || raw === undefined || raw === '') return undefined;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0 || n > 10) return undefined;
  return Number(n.toFixed(1));
}

export function sanitizeSpEpisodeEntry(raw: unknown): SpEpisodeEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  // Never store third-party decryption key fields
  const entry: SpEpisodeEntry = {};
  const title = safeText(obj.title, 120);
  const description = safeText(obj.description, 1000);
  const spoiler = safeText(obj.spoiler, 1000);
  const poster = isSafeHttpsUrl(obj.poster);
  const streamUrl = isSafeHttpsUrl(obj.streamUrl || obj.m3u8);
  const streamUrl320 = isSafeHttpsUrl(obj.streamUrl320);
  const streamUrl720 = isSafeHttpsUrl(obj.streamUrl720);
  const subtitleFa = isSafeHttpsUrl(obj.subtitleFa);
  const subtitleEn = isSafeHttpsUrl(obj.subtitleEn);
  const watchUrl = isSafeHttpsUrl(obj.watchUrl || obj.url);

  if (title) entry.title = title;
  if (description) entry.description = description;
  if (spoiler) entry.spoiler = spoiler;
  if (poster) entry.poster = poster;
  if (streamUrl) entry.streamUrl = streamUrl;
  if (streamUrl320) entry.streamUrl320 = streamUrl320;
  if (streamUrl720) entry.streamUrl720 = streamUrl720;
  if (subtitleFa) entry.subtitleFa = subtitleFa;
  if (subtitleEn) entry.subtitleEn = subtitleEn;
  if (watchUrl) entry.watchUrl = watchUrl;

  return Object.keys(entry).length > 0 ? entry : null;
}

export function sanitizeSpAnimeEntry(raw: unknown): SpAnimeEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const entry: SpAnimeEntry = {};

  const title = safeText(obj.title, 120);
  const description = safeText(obj.description ?? obj.synopsis, 2000);
  const categories = safeCategories(obj.categories ?? obj.genres);
  const status = safeText(obj.status, 40);
  const year = safeYear(obj.year);
  const rating = safeRating(obj.rating);
  const poster = isSafeHttpsUrl(obj.poster);

  if (title) entry.title = title;
  if (description) entry.description = description;
  if (categories) entry.categories = categories;
  if (status) entry.status = status;
  if (year !== undefined) entry.year = year;
  if (rating !== undefined) entry.rating = rating;
  if (poster) entry.poster = poster;

  if (obj.episodes && typeof obj.episodes === 'object' && !Array.isArray(obj.episodes)) {
    const cleanEpisodes: Record<string, SpEpisodeEntry> = {};
    let count = 0;
    for (const [k, v] of Object.entries(obj.episodes as Record<string, unknown>)) {
      if (count >= MAX_EPISODES_PER_ANIME) break;
      const key = k.trim();
      if (!SAFE_EP_KEY_RE.test(key)) continue;
      const cleanEp = sanitizeSpEpisodeEntry(v);
      if (cleanEp) {
        cleanEpisodes[key] = cleanEp;
        count += 1;
      }
    }
    if (count > 0) entry.episodes = cleanEpisodes;
  }

  return Object.keys(entry).length > 0 ? entry : null;
}

let cachedLocalSp: LocalSpDocument | null = null;

export function loadLocalSp(): LocalSpDocument {
  if (cachedLocalSp) return cachedLocalSp;
  try {
    if (fs.existsSync(SP_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SP_FILE, 'utf-8')) as Partial<LocalSpDocument>;
      const anime: Record<string, SpAnimeEntry> = {};
      if (parsed.anime && typeof parsed.anime === 'object') {
        for (const [id, rawEntry] of Object.entries(parsed.anime)) {
          if (!isValidAnimeId(id)) continue;
          const clean = sanitizeSpAnimeEntry(rawEntry);
          if (clean) anime[id] = clean;
        }
      }
      cachedLocalSp = {
        version: Number(parsed.version) || 1,
        updatedAt: Number(parsed.updatedAt) || Date.now(),
        anime,
      };
      return cachedLocalSp;
    }
  } catch {
    // Fallback cleanly to empty SP store
  }
  cachedLocalSp = {
    version: 1,
    updatedAt: Date.now(),
    anime: {},
  };
  return cachedLocalSp;
}

export function upsertLocalSpAnime(id: string, input: unknown): { ok: true; entry: SpAnimeEntry; doc: LocalSpDocument } | { ok: false; error: string } {
  const cleanId = id.trim();
  if (!isValidAnimeId(cleanId)) {
    return { ok: false, error: 'شناسه انیمه نامعتبر است (فقط حروف انگلیسی، اعداد، - و _).' };
  }
  const cleanEntry = sanitizeSpAnimeEntry(input);
  if (!cleanEntry) {
    return { ok: false, error: 'حداقل یک فیلد معتبر (عنوان، پوستر HTTPS، توضیحات، دسته‌بندی یا قسمت) وارد کنید.' };
  }
  const current = loadLocalSp();
  const nextDoc: LocalSpDocument = {
    version: 1,
    updatedAt: Date.now(),
    anime: {
      ...current.anime,
      [cleanId]: cleanEntry,
    },
  };
  if (Object.keys(nextDoc.anime).length > MAX_ANIME_ENTRIES) {
    return { ok: false, error: 'تعداد رکوردهای محلی SP به سقف مجاز رسیده است.' };
  }
  atomicWriteJson(SP_FILE, nextDoc);
  cachedLocalSp = nextDoc;
  return { ok: true, entry: cleanEntry, doc: nextDoc };
}

export function deleteLocalSpAnime(id: string): { ok: true; doc: LocalSpDocument } | { ok: false; error: string } {
  const cleanId = id.trim();
  if (!isValidAnimeId(cleanId)) {
    return { ok: false, error: 'شناسه انیمه نامعتبر است.' };
  }
  const current = loadLocalSp();
  const nextAnime = { ...current.anime };
  delete nextAnime[cleanId];
  const nextDoc: LocalSpDocument = {
    version: 1,
    updatedAt: Date.now(),
    anime: nextAnime,
  };
  atomicWriteJson(SP_FILE, nextDoc);
  cachedLocalSp = nextDoc;
  return { ok: true, doc: nextDoc };
}

export function importLocalSp(rawInput: unknown, mode: 'merge' | 'replace' = 'merge'): { ok: true; importedCount: number; totalCount: number; doc: LocalSpDocument } | { ok: false; error: string } {
  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    return { ok: false, error: 'ساختار فایل JSON نامعتبر است.' };
  }
  const obj = rawInput as { anime?: unknown };
  const sourceMap = obj.anime && typeof obj.anime === 'object' && !Array.isArray(obj.anime)
    ? (obj.anime as Record<string, unknown>)
    : (rawInput as Record<string, unknown>);

  const current = loadLocalSp();
  const nextAnime: Record<string, SpAnimeEntry> = mode === 'replace' ? {} : { ...current.anime };
  let importedCount = 0;

  for (const [id, rawEntry] of Object.entries(sourceMap)) {
    if (importedCount >= MAX_ANIME_ENTRIES) break;
    if (!isValidAnimeId(id)) continue;
    const clean = sanitizeSpAnimeEntry(rawEntry);
    if (!clean) continue;
    nextAnime[id] = clean;
    importedCount += 1;
  }

  if (importedCount === 0) {
    return { ok: false, error: 'هیچ رکورد معتبر انیمه‌ای در فایل SP پیدا نشد.' };
  }

  const nextDoc: LocalSpDocument = {
    version: 1,
    updatedAt: Date.now(),
    anime: nextAnime,
  };
  atomicWriteJson(SP_FILE, nextDoc);
  cachedLocalSp = nextDoc;
  return {
    ok: true,
    importedCount,
    totalCount: Object.keys(nextDoc.anime).length,
    doc: nextDoc,
  };
}

export function exportSpJson(): { version: number; updatedAt: string; anime: Record<string, SpAnimeEntry> } {
  const doc = loadLocalSp();
  return {
    version: doc.version,
    updatedAt: new Date(doc.updatedAt).toISOString(),
    anime: doc.anime,
  };
}
