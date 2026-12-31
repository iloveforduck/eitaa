import 'dotenv/config';
import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { Readable } from 'node:stream';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { SPY_LOCATIONS } from './src/data/spyLocations';
import {
  assignSpyRoles,
  generateRoomCode,
  resolveSpyGuess,
  resolveVoteOutcome,
  tallyVotes,
} from './src/games/spyLogic';
import { checkWinnerXO, type BoardXO } from './src/games/tictactoe';
import {
  claimFirstAdminPassword,
  getAdminAuthStatus,
  issueAdminToken,
  loadSiteConfig,
  resetSiteConfig,
  revokeAdminToken,
  saveSiteConfig,
  verifyAdminPassword,
  verifyAdminToken,
} from './server/adminStore';
import {
  fetchTrackStream,
  getAhangifyStatus,
  getArtistTracks,
  getNewTracks,
  getTopArtists,
  getTopTracks,
  getTrackDetail,
  searchAhangifyTracks,
  startAhangifySessionKeeper,
} from './server/ahangifyService';
import { getAiCapabilities, runAiChat, streamAiChat, synthesizeSpeech } from './server/aiProxy';
import { getMarketsData } from './server/marketsService';
import {
  getAnimeLibraryDetail,
  invalidateAnimeLibraryCache,
  queryAnimeLibrary,
} from './server/animeLibraryService';
import {
  deleteLocalSpAnime,
  exportSpJson,
  importLocalSp,
  isValidAnimeId,
  loadLocalSp,
  upsertLocalSpAnime,
} from './server/animeSpStore';
import {
  DEFAULT_QUIZ_CATEGORIES,
  DEFAULT_QUIZ_QUESTIONS,
  type QuizCategory,
  type QuizQuestion,
} from './src/data/quizQuestions';

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

// ---------------------------------------------------------------------------
// Types for authoritative server state
// ---------------------------------------------------------------------------
type PlayerPlatform = 'eitaa' | 'telegram' | 'bale';

interface SpyPlayerServer {
  id: string;
  name: string;
  handle: string;
  platform: PlayerPlatform;
  avatarColor: string;
  avatarUrl?: string;
  ws: WebSocket;
  isHost: boolean;
  isSpy: boolean;
  role: string;
  voiceJoined: boolean;
  isMuted: boolean;
  isSpeaking: boolean;
  voteTarget: string | null;
}

interface SpyChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderColor: string;
  text: string;
  timestamp: number;
  kind: 'chat' | 'system';
}

interface SpyRoomServer {
  code: string;
  title: string;
  hostId: string;
  phase: 'lobby' | 'playing' | 'voting' | 'ended';
  spyCount: number;
  durationSec: number;
  pack: 'all' | 'public' | 'travel' | 'iran' | 'work';
  locationId: string | null;
  locationName: string | null;
  startedAt: number | null;
  endsAt: number | null;
  players: Map<string, SpyPlayerServer>;
  messages: SpyChatMessage[];
  roundNumber: number;
  result: {
    winner: 'spy' | 'citizens';
    reason: 'spy_caught' | 'wrong_accusal' | 'no_consensus' | 'spy_guessed' | 'spy_failed_guess' | 'time_up';
    spyNames: string[];
    spyIds: string[];
    locationName: string;
    guessedLocationName?: string;
    accusedName?: string;
  } | null;
  timer?: NodeJS.Timeout;
  createdAt: number;
}

interface XoRoomServer {
  code: string;
  board: BoardXO;
  turn: 'X' | 'O';
  players: Array<{
    id: string;
    name: string;
    handle: string;
    platform: PlayerPlatform;
    avatarColor: string;
    avatarUrl?: string;
    mark: 'X' | 'O';
    ws: WebSocket;
  }>;
  scores: { X: number; O: number; draw: number };
  winner: 'X' | 'O' | 'draw' | null;
  winLine: number[] | null;
  isRandomMatch?: boolean;
}

interface ClientMeta {
  clientId: string;
  name: string;
  handle: string;
  platform: PlayerPlatform;
  avatarColor: string;
  avatarUrl?: string;
  spyRoomCode: string | null;
  xoRoomCode: string | null;
  quizRoomCode: string | null;
  datingProfile: {
    id: string;
    name: string;
    gender: 'male' | 'female';
    age: number;
    province: string;
    city: string;
    education: string;
    job: string;
    goal: 'friendship' | 'marriage' | 'business';
    interests: string[];
    bio: string;
    avatarColor: string;
    avatarEmoji: string;
    status: 'online' | 'searching' | 'chatting';
  } | null;
}

interface QuizPlayerServer {
  id: string;
  name: string;
  handle: string;
  platform: PlayerPlatform;
  avatarColor: string;
  avatarUrl?: string;
  ws: WebSocket | null;
  score: number;
  streak: number;
  answeredIndex: number | null;
  answeredAt: number | null;
  lastCorrect: boolean | null;
}

interface QuizRoomServer {
  code: string;
  title: string;
  hostId: string;
  categoryId: string;
  questionCount: number;
  timePerQuestion: number;
  phase: 'lobby' | 'question' | 'reveal' | 'ended';
  questions: QuizQuestion[];
  currentIndex: number;
  questionStartedAt: number | null;
  players: Map<string, QuizPlayerServer>;
  timer?: NodeJS.Timeout;
  isRandomMatch?: boolean;
}

const quizCategories: QuizCategory[] = [...DEFAULT_QUIZ_CATEGORIES];
const quizQuestions: QuizQuestion[] = [...DEFAULT_QUIZ_QUESTIONS];
const quizRooms = new Map<string, QuizRoomServer>();
const datingClients = new Map<string, { ws: WebSocket; meta: ClientMeta }>();

const AVATAR_COLORS = [
  '#2563eb', '#0d9488', '#d97706', '#e11d48', '#4f46e5', '#059669', '#ea580c', '#0284c7',
];

const spyRooms = new Map<string, SpyRoomServer>();
const xoRooms = new Map<string, XoRoomServer>();
const clientMap = new Map<WebSocket, ClientMeta>();

function applyClientProfile(meta: ClientMeta, msg: Record<string, any>): void {
  const p = msg?.profile && typeof msg.profile === 'object' ? msg.profile : null;
  const candidateName = typeof p?.name === 'string' ? p.name : msg?.name;
  if (typeof candidateName === 'string' && candidateName.trim()) {
    meta.name = candidateName.trim().slice(0, 28);
  }
  if (typeof p?.handle === 'string') {
    const clean = p.handle.trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9._]/g, '').slice(0, 24);
    meta.handle = clean ? `@${clean.toLowerCase()}` : '';
  }
  if (p?.platform === 'bale' || p?.platform === 'telegram' || p?.platform === 'eitaa') {
    meta.platform = p.platform;
  }
  if (typeof p?.avatarColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(p.avatarColor)) {
    meta.avatarColor = p.avatarColor;
  }
  if (typeof p?.avatarUrl === 'string' && p.avatarUrl.length <= 20_000) {
    if (p.avatarUrl.startsWith('https://') || p.avatarUrl.startsWith('data:image/')) {
      meta.avatarUrl = p.avatarUrl;
    }
  }
}

function safeSend(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // ignore closed socket race
    }
  }
}

function getPackLocations(pack: SpyRoomServer['pack']) {
  if (pack === 'all') return SPY_LOCATIONS;
  return SPY_LOCATIONS.filter((l) => l.pack === pack);
}

function buildSpyPublicRooms() {
  const list: Array<{
    code: string;
    title: string;
    playerCount: number;
    phase: SpyRoomServer['phase'];
    pack: SpyRoomServer['pack'];
    spyCount: number;
    voiceCount: number;
  }> = [];
  for (const room of spyRooms.values()) {
    let voiceCount = 0;
    for (const p of room.players.values()) if (p.voiceJoined) voiceCount++;
    list.push({
      code: room.code,
      title: room.title,
      playerCount: room.players.size,
      phase: room.phase,
      pack: room.pack,
      spyCount: room.spyCount,
      voiceCount,
    });
  }
  return list.sort((a, b) => b.playerCount - a.playerCount);
}

function broadcastSpyRoomList() {
  const rooms = buildSpyPublicRooms();
  for (const ws of clientMap.keys()) {
    safeSend(ws, { type: 'spy:rooms', rooms });
  }
}

function sanitizeRoomForPlayer(room: SpyRoomServer, viewerId: string) {
  const viewer = room.players.get(viewerId);
  const revealAll = room.phase === 'ended';
  const showRoleSecret = room.phase === 'playing' || room.phase === 'voting' || room.phase === 'ended';

  const players = Array.from(room.players.values()).map((p) => ({
    id: p.id,
    name: p.name,
    handle: p.handle || '',
    platform: p.platform || 'eitaa',
    avatarColor: p.avatarColor,
    ...(p.avatarUrl ? { avatarUrl: p.avatarUrl } : {}),
    isHost: p.isHost,
    voiceJoined: p.voiceJoined,
    isMuted: p.isMuted,
    isSpeaking: p.isSpeaking,
    hasVoted: p.voteTarget !== null,
    isSpy: revealAll ? p.isSpy : undefined,
    role: revealAll ? p.role : undefined,
  }));

  const voteCounts: Record<string, number> = {};
  if (room.phase === 'voting' || room.phase === 'ended') {
    for (const p of room.players.values()) {
      if (p.voteTarget && p.voteTarget !== 'skip') {
        voteCounts[p.voteTarget] = (voteCounts[p.voteTarget] || 0) + 1;
      }
    }
  }

  return {
    code: room.code,
    title: room.title,
    hostId: room.hostId,
    phase: room.phase,
    spyCount: room.spyCount,
    durationSec: room.durationSec,
    pack: room.pack,
    roundNumber: room.roundNumber,
    startedAt: room.startedAt,
    endsAt: room.endsAt,
    players,
    messages: room.messages.slice(-80),
    voteCounts,
    result: room.result,
    self: viewer
      ? {
          id: viewer.id,
          name: viewer.name,
          isHost: viewer.isHost,
          isSpy: showRoleSecret ? viewer.isSpy : false,
          role: showRoleSecret ? viewer.role : null,
          locationId: showRoleSecret && !viewer.isSpy ? room.locationId : revealAll ? room.locationId : null,
          locationName: showRoleSecret && !viewer.isSpy ? room.locationName : revealAll ? room.locationName : null,
          voteTarget: viewer.voteTarget,
          voiceJoined: viewer.voiceJoined,
          isMuted: viewer.isMuted,
        }
      : null,
    packLocations: getPackLocations(room.pack).map((l) => ({ id: l.id, name: l.name, pack: l.pack })),
  };
}

function broadcastSpyState(room: SpyRoomServer) {
  for (const player of room.players.values()) {
    safeSend(player.ws, {
      type: 'spy:state',
      room: sanitizeRoomForPlayer(room, player.id),
    });
  }
}

function appendSystemMessage(room: SpyRoomServer, text: string) {
  room.messages.push({
    id: `sys-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    senderId: 'system',
    senderName: 'سیستم',
    senderColor: '#64748b',
    text,
    timestamp: Date.now(),
    kind: 'system',
  });
}

function clearRoomTimer(room: SpyRoomServer) {
  if (room.timer) {
    clearTimeout(room.timer);
    room.timer = undefined;
  }
}

function finishSpyRound(
  room: SpyRoomServer,
  winner: 'spy' | 'citizens',
  reason: NonNullable<SpyRoomServer['result']>['reason'],
  extra?: { guessedLocationName?: string; accusedName?: string }
) {
  clearRoomTimer(room);
  room.phase = 'ended';
  const spies = Array.from(room.players.values()).filter((p) => p.isSpy);
  room.result = {
    winner,
    reason,
    spyIds: spies.map((s) => s.id),
    spyNames: spies.map((s) => s.name),
    locationName: room.locationName || 'نامشخص',
    guessedLocationName: extra?.guessedLocationName,
    accusedName: extra?.accusedName,
  };
  const winLabel = winner === 'spy' ? 'جاسوس برنده شد' : 'شهروندان برنده شدند';
  appendSystemMessage(room, `پایان دور ${room.roundNumber}: ${winLabel} (مکان: ${room.locationName}).`);
  broadcastSpyState(room);
  broadcastSpyRoomList();
}

function removePlayerFromSpyRoom(ws: WebSocket, meta: ClientMeta) {
  const code = meta.spyRoomCode;
  if (!code) return;
  const room = spyRooms.get(code);
  meta.spyRoomCode = null;
  if (!room) return;

  const leaving = room.players.get(meta.clientId);
  if (!leaving) return;
  const wasVoice = leaving.voiceJoined;
  room.players.delete(meta.clientId);

  if (room.players.size === 0) {
    clearRoomTimer(room);
    spyRooms.delete(code);
    broadcastSpyRoomList();
    return;
  }

  // Transfer host if needed
  if (room.hostId === meta.clientId) {
    const nextHost = room.players.values().next().value;
    if (nextHost) {
      nextHost.isHost = true;
      room.hostId = nextHost.id;
      appendSystemMessage(room, `${nextHost.name} میزبان جدید اتاق شد.`);
    }
  }

  appendSystemMessage(room, `${leaving.name} اتاق را ترک کرد.`);

  if (wasVoice) {
    for (const p of room.players.values()) {
      safeSend(p.ws, { type: 'voice:peer_left', peerId: leaving.id });
    }
  }

  broadcastSpyState(room);
  broadcastSpyRoomList();
}

function broadcastXoState(room: XoRoomServer) {
  const summary = {
    code: room.code,
    board: room.board,
    turn: room.turn,
    scores: room.scores,
    winner: room.winner,
    winLine: room.winLine,
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      handle: p.handle || '',
      platform: p.platform || 'eitaa',
      avatarColor: p.avatarColor || '#2563eb',
      ...(p.avatarUrl ? { avatarUrl: p.avatarUrl } : {}),
      mark: p.mark,
    })),
  };
  for (const p of room.players) {
    safeSend(p.ws, { type: 'xo:state', room: summary, selfMark: p.mark });
  }
}

function removePlayerFromXoRoom(meta: ClientMeta) {
  const code = meta.xoRoomCode;
  if (!code) return;
  const room = xoRooms.get(code);
  meta.xoRoomCode = null;
  if (!room) return;
  room.players = room.players.filter((p) => p.id !== meta.clientId);
  if (room.players.length === 0) {
    xoRooms.delete(code);
  } else {
    broadcastXoState(room);
  }
}

// ---------------------------------------------------------------------------
// Express App & Real API Proxy Routes
// ---------------------------------------------------------------------------
async function bootstrap() {
  const app = express();
  const allowedOrigins = new Set(
    (process.env.FRONTEND_ORIGINS || '')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean)
  );
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    }
    if (req.method === 'OPTIONS') {
      if (origin && !allowedOrigins.has(origin)) {
        res.sendStatus(403);
        return;
      }
      res.sendStatus(204);
      return;
    }
    next();
  });
  app.use(express.json());

  // 1) Eitaa initData HMAC-SHA256 verification route
  app.post('/api/eitaa/verify', (req, res) => {
    const { initData } = req.body as { initData?: string };
    const botToken = process.env.EITAA_BOT_TOKEN;
    if (!initData || typeof initData !== 'string') {
      res.json({ verified: false, mode: 'browser' });
      return;
    }
    if (!botToken) {
      res.json({ verified: false, mode: 'unconfigured' });
      return;
    }
    try {
      const params = new URLSearchParams(initData);
      const hash = params.get('hash');
      if (!hash) {
        res.status(400).json({ verified: false, error: 'missing_hash' });
        return;
      }
      params.delete('hash');
      const dataCheckString = Array.from(params.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k}=${v}`)
        .join('\n');

      const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
      const computedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

      const match =
        computedHash.length === hash.length &&
        crypto.timingSafeEqual(Buffer.from(computedHash), Buffer.from(hash));

      res.json({ verified: match, mode: 'eitaa' });
    } catch {
      res.status(500).json({ verified: false, error: 'verify_failed' });
    }
  });

  // 2) Live Weather Proxy (Open-Meteo — no API key needed)
  const CITY_COORDS: Record<string, { name: string; lat: number; lon: number; fallbackTemp: number; fallbackCode: number }> = {
    tehran: { name: 'تهران', lat: 35.6892, lon: 51.389, fallbackTemp: 14, fallbackCode: 2 },
    mashhad: { name: 'مشهد', lat: 36.2605, lon: 59.6168, fallbackTemp: 11, fallbackCode: 3 },
    isfahan: { name: 'اصفهان', lat: 32.6546, lon: 51.668, fallbackTemp: 15, fallbackCode: 0 },
    shiraz: { name: 'شیراز', lat: 29.5918, lon: 52.5837, fallbackTemp: 18, fallbackCode: 1 },
    tabriz: { name: 'تبریز', lat: 38.0962, lon: 46.2738, fallbackTemp: 6, fallbackCode: 61 },
    rasht: { name: 'رشت', lat: 37.2808, lon: 49.5832, fallbackTemp: 13, fallbackCode: 61 },
    ahvaz: { name: 'اهواز', lat: 31.3183, lon: 48.6706, fallbackTemp: 24, fallbackCode: 0 },
    bandar: { name: 'بندرعباس', lat: 27.1865, lon: 56.2808, fallbackTemp: 26, fallbackCode: 1 },
  };

  const WEATHER_TTL_MS = 5 * 60_000;
  const weatherCache = new Map<string, { expiresAt: number; payload: unknown }>();
  const weatherInFlight = new Map<string, Promise<unknown>>();

  app.get('/api/weather', async (req, res) => {
    const cityKey = String(req.query.city || 'tehran').toLowerCase();
    const city = CITY_COORDS[cityKey] || CITY_COORDS.tehran;
    const normalizedKey = CITY_COORDS[cityKey] ? cityKey : 'tehran';
    const cached = weatherCache.get(normalizedKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.setHeader('Cache-Control', 'public, max-age=120');
      res.json(cached.payload);
      return;
    }
    try {
      let pending = weatherInFlight.get(normalizedKey);
      if (!pending) {
        pending = (async () => {
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 4500);
          try {
            const url =
              `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}` +
              `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,pressure_msl` +
              `&hourly=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,uv_index_max,sunrise,sunset` +
              `&timezone=Asia%2FTehran&forecast_days=7`;
            const response = await fetch(url, { signal: controller.signal });
            if (!response.ok) throw new Error('upstream_error');
            const data = await response.json();
            const payload = {
              source: 'live',
              cityKey: normalizedKey,
              cityName: city.name,
              updatedAt: Date.now(),
              data,
            };
            weatherCache.set(normalizedKey, { expiresAt: Date.now() + WEATHER_TTL_MS, payload });
            return payload;
          } finally {
            clearTimeout(timeout);
            weatherInFlight.delete(normalizedKey);
          }
        })();
        weatherInFlight.set(normalizedKey, pending);
      }
      const payload = await pending;
      res.setHeader('Cache-Control', 'public, max-age=120');
      res.json(payload);
    } catch {
      // Deterministic realistic fallback when container has no external internet
      const now = new Date();
      const base = city.fallbackTemp;
      const hourlyTimes: string[] = [];
      const hourlyTemps: number[] = [];
      const hourlyCodes: number[] = [];
      for (let i = 0; i < 24; i++) {
        const d = new Date(now.getTime() + i * 3600_000);
        hourlyTimes.push(d.toISOString());
        const curve = Math.sin(((d.getHours() - 6) / 24) * Math.PI * 2);
        hourlyTemps.push(Math.round((base + curve * 5) * 10) / 10);
        hourlyCodes.push(city.fallbackCode);
      }
      const dailyTimes: string[] = [];
      const dailyMax: number[] = [];
      const dailyMin: number[] = [];
      const dailyCodes: number[] = [];
      const dailyUv: number[] = [];
      const sunrises: string[] = [];
      const sunsets: string[] = [];
      for (let i = 0; i < 7; i++) {
        const d = new Date(now.getTime() + i * 86400_000);
        const isoDate = d.toISOString().slice(0, 10);
        dailyTimes.push(isoDate);
        dailyMax.push(base + 5 + ((i * 2) % 4) - 1);
        dailyMin.push(base - 4 + (i % 3));
        dailyCodes.push(i === 2 ? 2 : i === 4 ? 61 : city.fallbackCode);
        dailyUv.push(Math.max(2, 6 - (i % 3)));
        sunrises.push(`${isoDate}T06:48`);
        sunsets.push(`${isoDate}T17:16`);
      }

      res.json({
        source: 'cached',
        cityKey,
        cityName: city.name,
        updatedAt: Date.now(),
        data: {
          current: {
            temperature_2m: base,
            apparent_temperature: base - 1,
            relative_humidity_2m: cityKey === 'rasht' ? 78 : cityKey === 'bandar' ? 68 : 42,
            weather_code: city.fallbackCode,
            wind_speed_10m: cityKey === 'tehran' ? 14 : 11,
            pressure_msl: 1016,
          },
          hourly: { time: hourlyTimes, temperature_2m: hourlyTemps, weather_code: hourlyCodes },
          daily: {
            time: dailyTimes,
            weather_code: dailyCodes,
            temperature_2m_max: dailyMax,
            temperature_2m_min: dailyMin,
            uv_index_max: dailyUv,
            sunrise: sunrises,
            sunset: sunsets,
          },
        },
      });
    }
  });

  // 3) Live Markets Proxy (CoinGecko public API + 60s TTL cache & in-flight deduplication)
  app.get('/api/markets', async (req, res) => {
    const forceRefresh = req.query.refresh === '1';
    try {
      const payload = await getMarketsData(forceRefresh);
      res.setHeader('Cache-Control', forceRefresh ? 'no-store' : 'public, max-age=30');
      res.json(payload);
    } catch {
      res.status(502).json({ error: 'خطا در دریافت نرخ‌های بازار' });
    }
  });

  // 3b) Anime Library & SP.json metadata reader (no decryption keys exposed)
  app.get('/api/anime/library', async (req, res) => {
    try {
      const result = await queryAnimeLibrary({
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        category: typeof req.query.category === 'string' ? req.query.category : undefined,
        multiSeasonOnly: req.query.multi === '1',
        page: req.query.page ? Number(req.query.page) : 1,
        limit: req.query.limit ? Number(req.query.limit) : 24,
        forceRefresh: req.query.refresh === '1',
      });
      res.setHeader('Cache-Control', req.query.refresh === '1' ? 'no-store' : 'public, max-age=60');
      res.json(result);
    } catch {
      res.status(502).json({ error: 'خطا در خواندن کتابخانه انیمه' });
    }
  });

  app.get('/api/anime/library/:id', async (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!id || id.length > 64 || !/^[a-zA-Z0-9_-]+$/.test(id)) {
      res.status(400).json({ error: 'شناسه انیمه نامعتبر است.' });
      return;
    }
    try {
      const detail = await getAnimeLibraryDetail(id);
      if (!detail) {
        res.status(404).json({ error: 'انیمه مورد نظر در کتابخانه پیدا نشد.' });
        return;
      }
      res.setHeader('Cache-Control', 'public, max-age=60');
      res.json({ anime: detail });
    } catch {
      res.status(502).json({ error: 'خطا در دریافت جزئیات انیمه' });
    }
  });

  app.post('/api/anime/library/refresh', async (_req, res) => {
    try {
      const result = await queryAnimeLibrary({ page: 1, limit: 24, forceRefresh: true });
      res.json({ ok: true, stats: result.stats });
    } catch {
      res.status(502).json({ ok: false, error: 'بروزرسانی کتابخانه ناموفق بود.' });
    }
  });

  // 4) Public Spy rooms list endpoint
  app.get('/api/spy/rooms', (_req, res) => {
    res.json({ rooms: buildSpyPublicRooms() });
  });

  // 5) Public Site Configuration (read-only safe config)
  app.get('/api/site/config', (_req, res) => {
    res.json({ config: loadSiteConfig() });
  });

  // 6) Admin Panel Auth & Management Routes (Bearer token required on mutations)
  const extractBearer = (req: express.Request): string | undefined => {
    const auth = req.headers.authorization;
    if (!auth || !auth.startsWith('Bearer ')) return undefined;
    return auth.slice(7).trim();
  };

  const requireAdmin: express.RequestHandler = (req, res, next) => {
    const token = extractBearer(req);
    if (!verifyAdminToken(token)) {
      res.status(401).json({ error: 'unauthorized', message: 'نشست مدیریت معتبر نیست. لطفاً دوباره وارد شوید.' });
      return;
    }
    next();
  };

  const broadcastSiteConfig = () => {
    const config = loadSiteConfig();
    for (const ws of clientMap.keys()) {
      safeSend(ws, { type: 'site:config', config });
    }
  };

  app.get('/api/admin/status', (_req, res) => {
    res.json(getAdminAuthStatus());
  });

  app.post('/api/admin/setup', (req, res) => {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const result = claimFirstAdminPassword(password);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    const session = issueAdminToken();
    res.json({ token: session.token, expiresAt: session.expiresAt, status: getAdminAuthStatus() });
  });

  app.post('/api/admin/login', (req, res) => {
    const status = getAdminAuthStatus();
    if (!status.configured) {
      res.status(409).json({ error: 'ابتدا باید رمز عبور مدیر تنظیم شود.' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!verifyAdminPassword(password)) {
      res.status(401).json({ error: 'رمز عبور نادرست است.' });
      return;
    }
    const session = issueAdminToken();
    res.json({ token: session.token, expiresAt: session.expiresAt, status });
  });

  app.post('/api/admin/logout', (req, res) => {
    revokeAdminToken(extractBearer(req));
    res.json({ ok: true });
  });

  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    const config = loadSiteConfig();
    res.json({
      config,
      metrics: {
        onlineClients: clientMap.size,
        spyRoomsCount: spyRooms.size,
        xoRoomsCount: xoRooms.size,
        uptimeSec: Math.round(process.uptime()),
        authSource: getAdminAuthStatus().source,
      },
      spyRooms: buildSpyPublicRooms(),
      xoRooms: Array.from(xoRooms.values()).map((r) => ({
        code: r.code,
        playerCount: r.players.length,
        winner: r.winner,
      })),
    });
  });

  app.put('/api/admin/config', requireAdmin, (req, res) => {
    try {
      const next = saveSiteConfig(req.body?.config ?? req.body);
      broadcastSiteConfig();
      res.json({ config: next });
    } catch {
      res.status(400).json({ error: 'ساختار تنظیمات نامعتبر است.' });
    }
  });

  app.post('/api/admin/reset', requireAdmin, (_req, res) => {
    const next = resetSiteConfig();
    broadcastSiteConfig();
    res.json({ config: next });
  });

  app.delete('/api/admin/spy/:code', requireAdmin, (req, res) => {
    const code = String(req.params.code || '').toUpperCase();
    const room = spyRooms.get(code);
    if (!room) {
      res.status(404).json({ error: 'اتاق پیدا نشد.' });
      return;
    }
    clearRoomTimer(room);
    for (const p of room.players.values()) {
      safeSend(p.ws, { type: 'spy:left' });
      const meta = clientMap.get(p.ws);
      if (meta) meta.spyRoomCode = null;
    }
    spyRooms.delete(code);
    broadcastSpyRoomList();
    res.json({ ok: true });
  });

  // 6b) Admin SP.json & self-hosted Anime stream management
  app.get('/api/admin/anime/sp', requireAdmin, (_req, res) => {
    const doc = loadLocalSp();
    res.json({
      count: Object.keys(doc.anime).length,
      updatedAt: doc.updatedAt,
      anime: doc.anime,
    });
  });

  app.get('/api/admin/anime/sp/export', requireAdmin, (_req, res) => {
    const payload = exportSpJson();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="SP.json"');
    res.send(JSON.stringify(payload, null, 2));
  });

  app.post('/api/admin/anime/sp/import', requireAdmin, express.json({ limit: '2mb' }), (req, res) => {
    const mode = req.body?.mode === 'replace' ? 'replace' : 'merge';
    const data = req.body?.data ?? req.body;
    const result = importLocalSp(data, mode);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    invalidateAnimeLibraryCache();
    res.json({
      ok: true,
      importedCount: result.importedCount,
      totalCount: result.totalCount,
      updatedAt: result.doc.updatedAt,
    });
  });

  app.put('/api/admin/anime/sp/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!isValidAnimeId(id)) {
      res.status(400).json({ error: 'شناسه انیمه نامعتبر است.' });
      return;
    }
    const result = upsertLocalSpAnime(id, req.body);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    invalidateAnimeLibraryCache();
    res.json({
      ok: true,
      id,
      entry: result.entry,
      count: Object.keys(result.doc.anime).length,
      updatedAt: result.doc.updatedAt,
    });
  });

  app.delete('/api/admin/anime/sp/:id', requireAdmin, (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!isValidAnimeId(id)) {
      res.status(400).json({ error: 'شناسه انیمه نامعتبر است.' });
      return;
    }
    const result = deleteLocalSpAnime(id);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    invalidateAnimeLibraryCache();
    res.json({
      ok: true,
      count: Object.keys(result.doc.anime).length,
      updatedAt: result.doc.updatedAt,
    });
  });

  // -------------------------------------------------------------------------
  // 7) Ahangify Music Proxy (graceful fallback when credentials absent)
  // -------------------------------------------------------------------------
  startAhangifySessionKeeper();

  app.get('/api/music/status', (_req, res) => {
    res.json(getAhangifyStatus());
  });

  app.get('/api/music/new', async (_req, res) => {
    try {
      const result = await getNewTracks();
      res.setHeader('Cache-Control', 'public, max-age=120');
      res.json({ ...result, configured: getAhangifyStatus().configured });
    } catch {
      res.status(502).json({
        source: 'unavailable',
        configured: getAhangifyStatus().configured,
        tracks: [],
        error: 'ارتباط با سرویس آهنگیفای برقرار نشد.',
      });
    }
  });

  app.get('/api/music/top-tracks', async (req, res) => {
    try {
      const week = String(req.query.week || '').replace(/[^a-zA-Z0-9_-]/g, '');
      const result = await getTopTracks(week);
      res.setHeader('Cache-Control', 'public, max-age=120');
      res.json({ ...result, configured: getAhangifyStatus().configured });
    } catch {
      res.status(502).json({
        source: 'unavailable',
        configured: getAhangifyStatus().configured,
        prevWeek: null,
        tracks: [],
        error: 'دریافت چارت داغ‌ترین آهنگ‌ها ناموفق بود.',
      });
    }
  });

  app.get('/api/music/top-artists', async (req, res) => {
    try {
      const week = String(req.query.week || '').replace(/[^a-zA-Z0-9_-]/g, '');
      const result = await getTopArtists(week);
      res.setHeader('Cache-Control', 'public, max-age=180');
      res.json({ ...result, configured: getAhangifyStatus().configured });
    } catch {
      res.status(502).json({
        source: 'unavailable',
        configured: getAhangifyStatus().configured,
        prevWeek: null,
        artists: [],
        error: 'دریافت هنرمندان برتر ناموفق بود.',
      });
    }
  });

  app.get('/api/music/search', async (req, res) => {
    try {
      const q = String(req.query.q || '').trim();
      const result = await searchAhangifyTracks(q);
      res.json({ ...result, configured: getAhangifyStatus().configured });
    } catch {
      res.status(502).json({
        source: 'unavailable',
        configured: getAhangifyStatus().configured,
        tracks: [],
        error: 'جستجو در آهنگیفای با خطا مواجه شد.',
      });
    }
  });

  app.get('/api/music/track/:id', async (req, res) => {
    try {
      const detail = await getTrackDetail(String(req.params.id || ''));
      res.json(detail);
    } catch {
      res.status(502).json({ error: 'دریافت جزئیات آهنگ ناموفق بود.' });
    }
  });

  app.get('/api/music/artist/:id', async (req, res) => {
    try {
      const detail = await getArtistTracks(String(req.params.id || ''));
      res.json(detail);
    } catch {
      res.status(502).json({ error: 'دریافت آثار هنرمند ناموفق بود.' });
    }
  });

  app.get('/api/music/stream/:id', async (req, res) => {
    try {
      const range = typeof req.headers.range === 'string' ? req.headers.range : undefined;
      const result = await fetchTrackStream(String(req.params.id || ''), range);
      if (!result || !result.response.body) {
        res.status(404).json({ error: 'فایل صوتی این قطعه در دسترس نیست.' });
        return;
      }
      const { response: upstream, filename } = result;
      const isDownload = req.query.download === '1';
      res.status(upstream.status);
      const rawCt = (upstream.headers.get('content-type') || '').toLowerCase();
      const ct = !rawCt || rawCt.includes('octet-stream') ? 'audio/mpeg' : upstream.headers.get('content-type')!;
      const cl = upstream.headers.get('content-length');
      const cr = upstream.headers.get('content-range');
      res.setHeader('Content-Type', ct);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('X-Accel-Buffering', 'no');
      res.setHeader('Cache-Control', 'private, max-age=300');
      if (cl) res.setHeader('Content-Length', cl);
      if (cr) res.setHeader('Content-Range', cr);
      const asciiName = filename.replace(/[^\x20-\x7E]/g, '_') || 'track.mp3';
      res.setHeader(
        'Content-Disposition',
        isDownload
          ? `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(filename)}`
          : `inline; filename="${asciiName}"`
      );
      const nodeStream = Readable.fromWeb(upstream.body as unknown as import('node:stream/web').ReadableStream);
      const cleanup = () => {
        if (!nodeStream.destroyed) nodeStream.destroy();
      };
      req.on('close', cleanup);
      nodeStream.on('error', () => {
        if (!res.headersSent) {
          res.status(502).json({ error: 'قطع ارتباط هنگام پخش فایل صوتی.' });
        } else {
          res.end();
        }
      });
      nodeStream.pipe(res);
    } catch {
      if (!res.headersSent) {
        res.status(502).json({ error: 'پخش یا دانلود فایل صوتی با خطا مواجه شد.' });
      }
    }
  });

  // -------------------------------------------------------------------------
  // 8) Quiz Question Bank & Custom Categories API
  // -------------------------------------------------------------------------
  app.get('/api/quiz/bank', (_req, res) => {
    res.json({
      categories: quizCategories,
      questionCount: quizQuestions.length,
      countsByCategory: quizCategories.reduce<Record<string, number>>((acc, c) => {
        acc[c.id] = quizQuestions.filter((q) => q.categoryId === c.id).length;
        return acc;
      }, {}),
      questions: quizQuestions.slice(-120),
    });
  });

  app.post('/api/quiz/categories', (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 40) : '';
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 100) : 'دسته‌بندی دلخواه کاربران';
    const accent =
      typeof req.body?.accent === 'string' && /^#[0-9a-fA-F]{6}$/.test(req.body.accent)
        ? req.body.accent
        : '#38bdf8';
    if (!name) {
      res.status(400).json({ error: 'نام دسته‌بندی الزامی است.' });
      return;
    }
    const id = `cat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    const cat: QuizCategory = { id, name, description, accent };
    quizCategories.push(cat);
    res.json({ category: cat, categories: quizCategories });
  });

  app.post('/api/quiz/questions', (req, res) => {
    const categoryId = typeof req.body?.categoryId === 'string' ? req.body.categoryId.trim() : '';
    const question = typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 220) : '';
    const rawOpts = Array.isArray(req.body?.options) ? req.body.options : [];
    const options = rawOpts.map((o: unknown) => String(o || '').trim().slice(0, 80));
    const correctIndex = Number(req.body?.correctIndex);
    const difficulty = ['easy', 'medium', 'hard'].includes(req.body?.difficulty) ? req.body.difficulty : 'medium';
    if (!quizCategories.some((c) => c.id === categoryId)) {
      res.status(400).json({ error: 'دسته‌بندی انتخاب‌شده معتبر نیست.' });
      return;
    }
    if (!question || options.length !== 4 || options.some((o: string) => !o)) {
      res.status(400).json({ error: 'متن سوال و ۴ گزینه کامل الزامی است.' });
      return;
    }
    if (![0, 1, 2, 3].includes(correctIndex)) {
      res.status(400).json({ error: 'گزینه صحیح نامعتبر است.' });
      return;
    }
    const item: QuizQuestion = {
      id: `q-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      categoryId,
      question,
      options: [options[0], options[1], options[2], options[3]],
      correctIndex: correctIndex as 0 | 1 | 2 | 3,
      difficulty,
    };
    quizQuestions.push(item);
    res.json({ question: item, totalQuestions: quizQuestions.length });
  });

  // -------------------------------------------------------------------------
  // 9) Server-side Gemini Interactions API Chatbot (SSE streaming + JSON)
  // -------------------------------------------------------------------------
  app.get('/api/ai/capabilities', (_req, res) => {
    res.json({ capabilities: getAiCapabilities() });
  });

  app.post('/api/ai/tts', async (req, res) => {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!text) {
      res.status(400).json({ error: 'متنی برای تبدیل به صدا ارسال نشده است.' });
      return;
    }
    try {
      const audioBuffer = await synthesizeSpeech(text);
      res.setHeader('Content-Type', 'audio/pcm');
      res.setHeader('Cache-Control', 'no-store');
      res.send(Buffer.from(audioBuffer));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطا در سرویس صوتی.';
      const statusCode = message.includes('غیرفعال') ? 403 : message.includes('تنظیم نشده') ? 503 : 500;
      res.status(statusCode).json({ error: message });
    }
  });

  app.post('/api/chat', async (req, res) => {
    const wantsStream = req.headers.accept?.includes('text/event-stream') || req.body?.stream === true;
    if (!wantsStream) {
      try {
        const result = await runAiChat(req.body?.messages);
        res.json(result);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'خطا در ارتباط با دستیار هوشمند.';
        const statusCode = message.includes('غیرفعال') ? 403 : message.includes('تنظیم نشده') ? 503 : 500;
        res.status(statusCode).json({ error: message });
      }
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const writeEvent = (event: string, data: unknown) => {
      if (!res.writableEnded) {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      }
    };

    try {
      const result = await streamAiChat(req.body?.messages, (chunk) => {
        writeEvent('delta', { text: chunk });
      });
      writeEvent('done', { reply: result.reply, model: result.model });
      res.end();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطا در دریافت پاسخ هوشمند.';
      writeEvent('error', { error: message });
      res.end();
    }
  });

  app.post('/api/ai/chat', async (req, res) => {
    try {
      const result = await runAiChat(req.body?.messages);
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطا در ارتباط با دستیار هوشمند.';
      const statusCode = message.includes('غیرفعال') ? 403 : message.includes('تنظیم نشده') ? 503 : 500;
      res.status(statusCode).json({ error: message });
    }
  });

  // -------------------------------------------------------------------------
  // Vite dev middleware or production static serve
  // -------------------------------------------------------------------------
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      const staticHandler = express.static(distDir, {
        maxAge: '1h',
        setHeaders: (res, filePath) => {
          if (filePath.includes(`${path.sep}assets${path.sep}`) && !filePath.includes(`${path.sep}src${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (filePath.endsWith('.jpg') || filePath.endsWith('.png') || filePath.endsWith('.webp')) {
            res.setHeader('Cache-Control', 'public, max-age=604800');
          }
        },
      });
      app.use('/eitaa', staticHandler);
      app.use(staticHandler);
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  // -------------------------------------------------------------------------
  // HTTP Server + WebSocket Server (/ws)
  // -------------------------------------------------------------------------
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const clientId = `u-${crypto.randomUUID().slice(0, 8)}`;
    const meta: ClientMeta = {
      clientId,
      name: `بازیکن ${Math.floor(Math.random() * 89 + 10)}`,
      handle: '',
      platform: 'eitaa',
      avatarColor: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
      spyRoomCode: null,
      xoRoomCode: null,
      quizRoomCode: null,
      datingProfile: null,
    };
    clientMap.set(ws, meta);

    safeSend(ws, {
      type: 'welcome',
      clientId,
      name: meta.name,
      avatarColor: meta.avatarColor,
      rooms: buildSpyPublicRooms(),
      siteConfig: loadSiteConfig(),
    });

    ws.on('message', (raw) => {
      let msg: Record<string, any>;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      switch (msg.type) {
        case 'profile:update': {
          if (typeof msg.name === 'string' && msg.name.trim()) {
            meta.name = msg.name.trim().slice(0, 24);
          }
          if (typeof msg.avatarColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(msg.avatarColor)) {
            meta.avatarColor = msg.avatarColor;
          }
          if (meta.spyRoomCode) {
            const room = spyRooms.get(meta.spyRoomCode);
            const p = room?.players.get(meta.clientId);
            if (room && p) {
              p.name = meta.name;
              p.avatarColor = meta.avatarColor;
              broadcastSpyState(room);
            }
          }
          break;
        }

        case 'spy:list_rooms': {
          safeSend(ws, { type: 'spy:rooms', rooms: buildSpyPublicRooms() });
          break;
        }

        case 'spy:create': {
          removePlayerFromSpyRoom(ws, meta);
          applyClientProfile(meta, msg);
          let code = generateRoomCode(4);
          while (spyRooms.has(code)) code = generateRoomCode(4);

          const pack = (['all', 'public', 'travel', 'iran', 'work'].includes(msg.pack)
            ? msg.pack
            : 'all') as SpyRoomServer['pack'];
          const durationSec = [180, 300, 480].includes(Number(msg.durationSec))
            ? Number(msg.durationSec)
            : 300;
          const spyCount = Number(msg.spyCount) === 2 ? 2 : 1;
          const title = typeof msg.title === 'string' && msg.title.trim()
            ? msg.title.trim().slice(0, 32)
            : `اتاق ${meta.name}`;

          const room: SpyRoomServer = {
            code,
            title,
            hostId: meta.clientId,
            phase: 'lobby',
            spyCount,
            durationSec,
            pack,
            locationId: null,
            locationName: null,
            startedAt: null,
            endsAt: null,
            players: new Map(),
            messages: [],
            roundNumber: 0,
            result: null,
            createdAt: Date.now(),
          };
          room.players.set(meta.clientId, {
            id: meta.clientId,
            name: meta.name,
            handle: meta.handle,
            platform: meta.platform,
            avatarColor: meta.avatarColor,
            avatarUrl: meta.avatarUrl,
            ws,
            isHost: true,
            isSpy: false,
            role: 'شهروند',
            voiceJoined: false,
            isMuted: false,
            isSpeaking: false,
            voteTarget: null,
          });
          appendSystemMessage(room, `${meta.name} اتاق ${code} را ساخت.`);
          spyRooms.set(code, room);
          meta.spyRoomCode = code;
          broadcastSpyState(room);
          broadcastSpyRoomList();
          break;
        }

        case 'spy:random_match': {
          removePlayerFromSpyRoom(ws, meta);
          applyClientProfile(meta, msg);
          const pack = (['all', 'public', 'travel', 'iran', 'work'].includes(msg.pack)
            ? msg.pack
            : 'all') as SpyRoomServer['pack'];
          const durationSec = [180, 300, 480].includes(Number(msg.durationSec))
            ? Number(msg.durationSec)
            : 300;
          const spyCount = Number(msg.spyCount) === 2 ? 2 : 1;

          // Prefer an open lobby room with matching pack, else any open lobby room with free seats
          const openRooms = Array.from(spyRooms.values()).filter(
            (r) => r.phase === 'lobby' && r.players.size < 12
          );
          const target =
            openRooms.find((r) => pack === 'all' || r.pack === pack) || openRooms[0] || null;

          if (target) {
            target.players.set(meta.clientId, {
              id: meta.clientId,
              name: meta.name,
              handle: meta.handle,
              platform: meta.platform,
              avatarColor: meta.avatarColor,
              avatarUrl: meta.avatarUrl,
              ws,
              isHost: false,
              isSpy: false,
              role: 'شهروند',
              voiceJoined: false,
              isMuted: false,
              isSpeaking: false,
              voteTarget: null,
            });
            meta.spyRoomCode = target.code;
            appendSystemMessage(target, `${meta.name} از طریق بازی تصادفی به اتاق پیوست.`);
            safeSend(ws, { type: 'spy:matched', code: target.code, isNew: false });
            broadcastSpyState(target);
            broadcastSpyRoomList();
          } else {
            let code = generateRoomCode(4);
            while (spyRooms.has(code)) code = generateRoomCode(4);
            const room: SpyRoomServer = {
              code,
              title: 'اتاق عمومی تصادفی',
              hostId: meta.clientId,
              phase: 'lobby',
              spyCount,
              durationSec,
              pack,
              locationId: null,
              locationName: null,
              startedAt: null,
              endsAt: null,
              players: new Map(),
              messages: [],
              roundNumber: 0,
              result: null,
              createdAt: Date.now(),
            };
            room.players.set(meta.clientId, {
              id: meta.clientId,
              name: meta.name,
              handle: meta.handle,
              platform: meta.platform,
              avatarColor: meta.avatarColor,
              avatarUrl: meta.avatarUrl,
              ws,
              isHost: true,
              isSpy: false,
              role: 'شهروند',
              voiceJoined: false,
              isMuted: false,
              isSpeaking: false,
              voteTarget: null,
            });
            appendSystemMessage(room, `${meta.name} اتاق عمومی ${code} را برای بازی تصادفی باز کرد.`);
            spyRooms.set(code, room);
            meta.spyRoomCode = code;
            safeSend(ws, { type: 'spy:matched', code, isNew: true });
            broadcastSpyState(room);
            broadcastSpyRoomList();
          }
          break;
        }

        case 'spy:join': {
          const code = String(msg.code || '').trim().toUpperCase();
          const room = spyRooms.get(code);
          if (!room) {
            safeSend(ws, { type: 'spy:error', message: 'اتاقی با این کد پیدا نشد.' });
            return;
          }
          if (room.players.size >= 12) {
            safeSend(ws, { type: 'spy:error', message: 'ظرفیت این اتاق تکمیل است.' });
            return;
          }
          removePlayerFromSpyRoom(ws, meta);
          applyClientProfile(meta, msg);
          room.players.set(meta.clientId, {
            id: meta.clientId,
            name: meta.name,
            handle: meta.handle,
            platform: meta.platform,
            avatarColor: meta.avatarColor,
            avatarUrl: meta.avatarUrl,
            ws,
            isHost: false,
            isSpy: false,
            role: 'شهروند',
            voiceJoined: false,
            isMuted: false,
            isSpeaking: false,
            voteTarget: null,
          });
          meta.spyRoomCode = code;
          appendSystemMessage(room, `${meta.name} به اتاق پیوست.`);
          broadcastSpyState(room);
          broadcastSpyRoomList();
          break;
        }

        case 'spy:leave': {
          removePlayerFromSpyRoom(ws, meta);
          safeSend(ws, { type: 'spy:left' });
          break;
        }

        case 'spy:update_settings': {
          if (!meta.spyRoomCode) return;
          const room = spyRooms.get(meta.spyRoomCode);
          if (!room || room.hostId !== meta.clientId || room.phase !== 'lobby') return;
          if (['all', 'public', 'travel', 'iran', 'work'].includes(msg.pack)) {
            room.pack = msg.pack;
          }
          if ([180, 300, 480].includes(Number(msg.durationSec))) {
            room.durationSec = Number(msg.durationSec);
          }
          if (Number(msg.spyCount) === 1 || Number(msg.spyCount) === 2) {
            room.spyCount = Number(msg.spyCount);
          }
          broadcastSpyState(room);
          broadcastSpyRoomList();
          break;
        }

        case 'spy:start': {
          if (!meta.spyRoomCode) return;
          const room = spyRooms.get(meta.spyRoomCode);
          if (!room || room.hostId !== meta.clientId) return;
          if (room.players.size < 2) {
            safeSend(ws, { type: 'spy:error', message: 'برای شروع بازی حداقل ۲ بازیکن لازم است.' });
            return;
          }
          const pool = getPackLocations(room.pack);
          const location = pool[Math.floor(Math.random() * pool.length)] || SPY_LOCATIONS[0];
          const playerList = Array.from(room.players.values()).map((p) => ({ id: p.id, name: p.name }));
          const assignments = assignSpyRoles(playerList, room.spyCount, location);

          room.locationId = location.id;
          room.locationName = location.name;
          room.phase = 'playing';
          room.roundNumber += 1;
          room.result = null;
          room.startedAt = Date.now();
          room.endsAt = room.startedAt + room.durationSec * 1000;

          for (const a of assignments) {
            const p = room.players.get(a.playerId);
            if (p) {
              p.isSpy = a.isSpy;
              p.role = a.role;
              p.voteTarget = null;
            }
          }

          clearRoomTimer(room);
          room.timer = setTimeout(() => {
            if (room.phase === 'playing' || room.phase === 'voting') {
              finishSpyRound(room, 'spy', 'time_up');
            }
          }, room.durationSec * 1000);

          appendSystemMessage(room, `دور ${room.roundNumber} شروع شد! کارت نقش خود را مخفیانه ببینید.`);
          broadcastSpyState(room);
          broadcastSpyRoomList();
          break;
        }

        case 'spy:chat': {
          if (!meta.spyRoomCode) return;
          const room = spyRooms.get(meta.spyRoomCode);
          if (!room) return;
          const text = String(msg.text || '').trim().slice(0, 260);
          if (!text) return;
          const id = typeof msg.id === 'string' && msg.id.length <= 64 ? msg.id : `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          // Idempotency check
          if (room.messages.some((m) => m.id === id)) return;
          const sender = room.players.get(meta.clientId);
          if (!sender) return;
          room.messages.push({
            id,
            senderId: sender.id,
            senderName: sender.name,
            senderColor: sender.avatarColor,
            text,
            timestamp: Date.now(),
            kind: 'chat',
          });
          if (room.messages.length > 150) room.messages.splice(0, room.messages.length - 150);
          broadcastSpyState(room);
          break;
        }

        case 'spy:start_vote': {
          if (!meta.spyRoomCode) return;
          const room = spyRooms.get(meta.spyRoomCode);
          if (!room || room.phase !== 'playing') return;
          room.phase = 'voting';
          for (const p of room.players.values()) p.voteTarget = null;
          appendSystemMessage(room, `${meta.name} درخواست رای‌گیری داد! مشکوک‌ترین نفر را انتخاب کنید.`);
          broadcastSpyState(room);
          break;
        }

        case 'spy:vote': {
          if (!meta.spyRoomCode) return;
          const room = spyRooms.get(meta.spyRoomCode);
          if (!room || room.phase !== 'voting') return;
          const voter = room.players.get(meta.clientId);
          if (!voter) return;
          const targetId = String(msg.targetId || '');
          if (targetId !== 'skip' && !room.players.has(targetId)) return;
          voter.voteTarget = targetId;

          const allVoted = Array.from(room.players.values()).every((p) => p.voteTarget !== null);
          if (allVoted) {
            const votes: Record<string, string> = {};
            for (const p of room.players.values()) {
              if (p.voteTarget) votes[p.id] = p.voteTarget;
            }
            const tally = tallyVotes(votes);
            const spyIds = Array.from(room.players.values())
              .filter((p) => p.isSpy)
              .map((p) => p.id);
            const outcome = resolveVoteOutcome(tally.accusedId, spyIds);
            const accusedName = tally.accusedId ? room.players.get(tally.accusedId)?.name : undefined;
            finishSpyRound(room, outcome.winner, outcome.reason, { accusedName });
          } else {
            broadcastSpyState(room);
          }
          break;
        }

        case 'spy:guess': {
          if (!meta.spyRoomCode) return;
          const room = spyRooms.get(meta.spyRoomCode);
          if (!room || (room.phase !== 'playing' && room.phase !== 'voting')) return;
          const player = room.players.get(meta.clientId);
          if (!player || !player.isSpy || !room.locationId) return;
          const guessedId = String(msg.locationId || '');
          const guessedLoc = SPY_LOCATIONS.find((l) => l.id === guessedId);
          const winner = resolveSpyGuess(guessedId, room.locationId);
          finishSpyRound(
            room,
            winner,
            winner === 'spy' ? 'spy_guessed' : 'spy_failed_guess',
            { guessedLocationName: guessedLoc?.name || 'نامشخص' }
          );
          break;
        }

        case 'spy:next_round': {
          if (!meta.spyRoomCode) return;
          const room = spyRooms.get(meta.spyRoomCode);
          if (!room || room.hostId !== meta.clientId) return;
          clearRoomTimer(room);
          room.phase = 'lobby';
          room.locationId = null;
          room.locationName = null;
          room.startedAt = null;
          room.endsAt = null;
          room.result = null;
          for (const p of room.players.values()) {
            p.isSpy = false;
            p.role = 'شهروند';
            p.voteTarget = null;
          }
          appendSystemMessage(room, 'اتاق برای دور جدید آماده شد.');
          broadcastSpyState(room);
          broadcastSpyRoomList();
          break;
        }

        // -------------------------------------------------------------------
        // WebRTC Live Voice Signaling inside Spy rooms
        // -------------------------------------------------------------------
        case 'spy:voice_join': {
          if (!meta.spyRoomCode) return;
          const room = spyRooms.get(meta.spyRoomCode);
          const player = room?.players.get(meta.clientId);
          if (!room || !player) return;
          player.voiceJoined = true;
          player.isMuted = Boolean(msg.isMuted);
          const existingPeers = Array.from(room.players.values())
            .filter((p) => p.id !== player.id && p.voiceJoined)
            .map((p) => p.id);
          safeSend(ws, { type: 'voice:peers', peers: existingPeers });
          for (const other of room.players.values()) {
            if (other.id !== player.id && other.voiceJoined) {
              safeSend(other.ws, { type: 'voice:peer_joined', peerId: player.id });
            }
          }
          broadcastSpyState(room);
          broadcastSpyRoomList();
          break;
        }

        case 'spy:voice_leave': {
          if (!meta.spyRoomCode) return;
          const room = spyRooms.get(meta.spyRoomCode);
          const player = room?.players.get(meta.clientId);
          if (!room || !player) return;
          player.voiceJoined = false;
          player.isSpeaking = false;
          for (const other of room.players.values()) {
            if (other.id !== player.id) {
              safeSend(other.ws, { type: 'voice:peer_left', peerId: player.id });
            }
          }
          broadcastSpyState(room);
          broadcastSpyRoomList();
          break;
        }

        case 'spy:voice_mute': {
          if (!meta.spyRoomCode) return;
          const room = spyRooms.get(meta.spyRoomCode);
          const player = room?.players.get(meta.clientId);
          if (!room || !player) return;
          player.isMuted = Boolean(msg.isMuted);
          if (player.isMuted) player.isSpeaking = false;
          broadcastSpyState(room);
          break;
        }

        case 'spy:voice_speaking': {
          if (!meta.spyRoomCode) return;
          const room = spyRooms.get(meta.spyRoomCode);
          const player = room?.players.get(meta.clientId);
          if (!room || !player) return;
          const nextSpeaking = Boolean(msg.speaking) && !player.isMuted && player.voiceJoined;
          if (player.isSpeaking !== nextSpeaking) {
            player.isSpeaking = nextSpeaking;
            broadcastSpyState(room);
          }
          break;
        }

        case 'webrtc:offer':
        case 'webrtc:answer':
        case 'webrtc:ice': {
          if (!meta.spyRoomCode) return;
          const room = spyRooms.get(meta.spyRoomCode);
          if (!room) return;
          const target = room.players.get(String(msg.targetId || ''));
          if (target) {
            safeSend(target.ws, {
              type: msg.type,
              fromId: meta.clientId,
              data: msg.data,
            });
          }
          break;
        }

        // -------------------------------------------------------------------
        // Online Multiplayer Tic-Tac-Toe (XO)
        // -------------------------------------------------------------------
        case 'xo:create': {
          removePlayerFromXoRoom(meta);
          applyClientProfile(meta, msg);
          let code = generateRoomCode(4);
          while (xoRooms.has(code)) code = generateRoomCode(4);
          const room: XoRoomServer = {
            code,
            board: Array(9).fill(null),
            turn: 'X',
            players: [
              {
                id: meta.clientId,
                name: meta.name,
                handle: meta.handle,
                platform: meta.platform,
                avatarColor: meta.avatarColor,
                avatarUrl: meta.avatarUrl,
                mark: 'X',
                ws,
              },
            ],
            scores: { X: 0, O: 0, draw: 0 },
            winner: null,
            winLine: null,
          };
          xoRooms.set(code, room);
          meta.xoRoomCode = code;
          broadcastXoState(room);
          break;
        }

        case 'xo:random_match': {
          removePlayerFromXoRoom(meta);
          applyClientProfile(meta, msg);
          const waiting = Array.from(xoRooms.values()).find(
            (r) => r.isRandomMatch && r.players.length === 1 && !r.winner
          );
          if (waiting) {
            const mark = waiting.players.some((p) => p.mark === 'X') ? 'O' : 'X';
            waiting.players.push({
              id: meta.clientId,
              name: meta.name,
              handle: meta.handle,
              platform: meta.platform,
              avatarColor: meta.avatarColor,
              avatarUrl: meta.avatarUrl,
              mark,
              ws,
            });
            meta.xoRoomCode = waiting.code;
            broadcastXoState(waiting);
            break;
          }
          let code = generateRoomCode(4);
          while (xoRooms.has(code)) code = generateRoomCode(4);
          const room: XoRoomServer = {
            code,
            board: Array(9).fill(null),
            turn: 'X',
            players: [
              {
                id: meta.clientId,
                name: meta.name,
                handle: meta.handle,
                platform: meta.platform,
                avatarColor: meta.avatarColor,
                avatarUrl: meta.avatarUrl,
                mark: 'X',
                ws,
              },
            ],
            scores: { X: 0, O: 0, draw: 0 },
            winner: null,
            winLine: null,
            isRandomMatch: true,
          };
          xoRooms.set(code, room);
          meta.xoRoomCode = code;
          broadcastXoState(room);
          break;
        }

        case 'xo:join': {
          const code = String(msg.code || '').trim().toUpperCase();
          const room = xoRooms.get(code);
          if (!room) {
            safeSend(ws, { type: 'xo:error', message: 'اتاق دوز پیدا نشد.' });
            return;
          }
          if (room.players.length >= 2) {
            safeSend(ws, { type: 'xo:error', message: 'این اتاق پر است.' });
            return;
          }
          removePlayerFromXoRoom(meta);
          applyClientProfile(meta, msg);
          const mark = room.players.some((p) => p.mark === 'X') ? 'O' : 'X';
          room.players.push({
            id: meta.clientId,
            name: meta.name,
            handle: meta.handle,
            platform: meta.platform,
            avatarColor: meta.avatarColor,
            avatarUrl: meta.avatarUrl,
            mark,
            ws,
          });
          meta.xoRoomCode = code;
          broadcastXoState(room);
          break;
        }

        case 'xo:move': {
          if (!meta.xoRoomCode) return;
          const room = xoRooms.get(meta.xoRoomCode);
          if (!room || room.winner || room.players.length < 2) return;
          const player = room.players.find((p) => p.id === meta.clientId);
          if (!player || player.mark !== room.turn) return;
          const index = Number(msg.index);
          if (index < 0 || index > 8 || room.board[index] !== null) return;
          room.board[index] = player.mark;
          const check = checkWinnerXO(room.board);
          if (check.winner) {
            room.winner = check.winner;
            room.winLine = check.line;
            room.scores[check.winner] += 1;
          } else {
            room.turn = room.turn === 'X' ? 'O' : 'X';
          }
          broadcastXoState(room);
          break;
        }

        case 'xo:rematch': {
          if (!meta.xoRoomCode) return;
          const room = xoRooms.get(meta.xoRoomCode);
          if (!room) return;
          room.board = Array(9).fill(null);
          room.winner = null;
          room.winLine = null;
          room.turn = 'X';
          broadcastXoState(room);
          break;
        }

        case 'xo:leave': {
          removePlayerFromXoRoom(meta);
          safeSend(ws, { type: 'xo:left' });
          break;
        }

        // -------------------------------------------------------------------
        // Online Multiplayer Quiz Challenge
        // -------------------------------------------------------------------
        case 'quiz:list_rooms': {
          safeSend(ws, { type: 'quiz:rooms', rooms: buildQuizPublicRooms() });
          break;
        }

        case 'quiz:create': {
          removePlayerFromQuizRoom(meta);
          applyClientProfile(meta, msg);
          let code = generateRoomCode(4);
          while (quizRooms.has(code)) code = generateRoomCode(4);
          const categoryId =
            typeof msg.categoryId === 'string' &&
            (msg.categoryId === 'random' || quizCategories.some((c) => c.id === msg.categoryId))
              ? msg.categoryId
              : 'random';
          const questionCount = [5, 10, 15].includes(Number(msg.questionCount)) ? Number(msg.questionCount) : 5;
          const timePerQuestion = [10, 15, 20, 30].includes(Number(msg.timePerQuestion))
            ? Number(msg.timePerQuestion)
            : 15;
          const title =
            typeof msg.title === 'string' && msg.title.trim() ? msg.title.trim().slice(0, 32) : `مسابقه ${meta.name}`;
          const qRoom: QuizRoomServer = {
            code,
            title,
            hostId: meta.clientId,
            categoryId,
            questionCount,
            timePerQuestion,
            phase: 'lobby',
            questions: [],
            currentIndex: 0,
            questionStartedAt: null,
            players: new Map(),
          };
          qRoom.players.set(meta.clientId, {
            id: meta.clientId,
            name: meta.name,
            handle: meta.handle,
            platform: meta.platform,
            avatarColor: meta.avatarColor,
            avatarUrl: meta.avatarUrl,
            ws,
            score: 0,
            streak: 0,
            answeredIndex: null,
            answeredAt: null,
            lastCorrect: null,
          });
          quizRooms.set(code, qRoom);
          meta.quizRoomCode = code;
          broadcastQuizState(qRoom);
          broadcastQuizRoomList();
          break;
        }

        case 'quiz:join': {
          const code = String(msg.code || '').trim().toUpperCase();
          const qRoom = quizRooms.get(code);
          if (!qRoom) {
            safeSend(ws, { type: 'quiz:error', message: 'اتاق کوییز پیدا نشد.' });
            return;
          }
          if (qRoom.players.size >= 12) {
            safeSend(ws, { type: 'quiz:error', message: 'ظرفیت این اتاق تکمیل است.' });
            return;
          }
          removePlayerFromQuizRoom(meta);
          applyClientProfile(meta, msg);
          qRoom.players.set(meta.clientId, {
            id: meta.clientId,
            name: meta.name,
            handle: meta.handle,
            platform: meta.platform,
            avatarColor: meta.avatarColor,
            avatarUrl: meta.avatarUrl,
            ws,
            score: 0,
            streak: 0,
            answeredIndex: null,
            answeredAt: null,
            lastCorrect: null,
          });
          meta.quizRoomCode = code;
          broadcastQuizState(qRoom);
          broadcastQuizRoomList();
          break;
        }

        case 'quiz:random_match': {
          removePlayerFromQuizRoom(meta);
          applyClientProfile(meta, msg);
          const categoryId =
            typeof msg.categoryId === 'string' &&
            (msg.categoryId === 'random' || quizCategories.some((c) => c.id === msg.categoryId))
              ? msg.categoryId
              : 'random';
          const questionCount = [5, 10, 15].includes(Number(msg.questionCount)) ? Number(msg.questionCount) : 5;
          const timePerQuestion = [10, 15, 20, 30].includes(Number(msg.timePerQuestion))
            ? Number(msg.timePerQuestion)
            : 15;
          const waiting = Array.from(quizRooms.values()).find(
            (r) => r.isRandomMatch && r.phase === 'lobby' && r.players.size < 4 && r.categoryId === categoryId
          );
          if (waiting) {
            waiting.players.set(meta.clientId, {
              id: meta.clientId,
              name: meta.name,
              handle: meta.handle,
              platform: meta.platform,
              avatarColor: meta.avatarColor,
              avatarUrl: meta.avatarUrl,
              ws,
              score: 0,
              streak: 0,
              answeredIndex: null,
              answeredAt: null,
              lastCorrect: null,
            });
            meta.quizRoomCode = waiting.code;
            startQuizRoom(waiting);
            break;
          }
          let code = generateRoomCode(4);
          while (quizRooms.has(code)) code = generateRoomCode(4);
          const qRoom: QuizRoomServer = {
            code,
            title: 'رقابت تصادفی سریع',
            hostId: meta.clientId,
            categoryId,
            questionCount,
            timePerQuestion,
            phase: 'lobby',
            questions: [],
            currentIndex: 0,
            questionStartedAt: null,
            players: new Map(),
            isRandomMatch: true,
          };
          qRoom.players.set(meta.clientId, {
            id: meta.clientId,
            name: meta.name,
            handle: meta.handle,
            platform: meta.platform,
            avatarColor: meta.avatarColor,
            avatarUrl: meta.avatarUrl,
            ws,
            score: 0,
            streak: 0,
            answeredIndex: null,
            answeredAt: null,
            lastCorrect: null,
          });
          qRoom.players.set('bot-quiz', {
            id: 'bot-quiz',
            name: 'حریف رباتی',
            handle: 'quizbot',
            platform: 'telegram',
            avatarColor: '#6366f1',
            ws: null,
            score: 0,
            streak: 0,
            answeredIndex: null,
            answeredAt: null,
            lastCorrect: null,
          });
          quizRooms.set(code, qRoom);
          meta.quizRoomCode = code;
          startQuizRoom(qRoom);
          break;
        }

        case 'quiz:start': {
          if (!meta.quizRoomCode) return;
          const qRoom = quizRooms.get(meta.quizRoomCode);
          if (!qRoom || qRoom.hostId !== meta.clientId) return;
          startQuizRoom(qRoom);
          break;
        }

        case 'quiz:answer': {
          if (!meta.quizRoomCode) return;
          const qRoom = quizRooms.get(meta.quizRoomCode);
          if (!qRoom || qRoom.phase !== 'question') return;
          const p = qRoom.players.get(meta.clientId);
          if (!p || p.answeredIndex !== null) return;
          const idx = Number(msg.optionIndex);
          if (![0, 1, 2, 3].includes(idx)) return;
          applyQuizAnswer(qRoom, p, idx);
          break;
        }

        case 'quiz:leave': {
          removePlayerFromQuizRoom(meta);
          safeSend(ws, { type: 'quiz:left' });
          break;
        }

        // -------------------------------------------------------------------
        // Dating / Friends Real-Time Presence & Chat Requests
        // -------------------------------------------------------------------
        case 'dating:join': {
          const prof = msg.profile;
          if (!prof || typeof prof !== 'object' || Number(prof.age) < 18) {
            safeSend(ws, { type: 'dating:error', message: 'ورود فقط برای کاربران بالای ۱۸ سال مجاز است.' });
            return;
          }
          meta.datingProfile = {
            id: meta.clientId,
            name: String(prof.name || meta.name).trim().slice(0, 28),
            gender: prof.gender === 'female' ? 'female' : 'male',
            age: Math.max(18, Math.min(85, Math.round(Number(prof.age)))),
            province: String(prof.province || 'تهران').trim().slice(0, 40),
            city: String(prof.city || 'تهران').trim().slice(0, 40),
            education: String(prof.education || 'کارشناسی').trim().slice(0, 40),
            job: String(prof.job || '').trim().slice(0, 50),
            goal: ['friendship', 'marriage', 'business'].includes(prof.goal) ? prof.goal : 'friendship',
            interests: Array.isArray(prof.interests)
              ? prof.interests.slice(0, 8).map((x: unknown) => String(x).slice(0, 30))
              : [],
            bio: String(prof.bio || '').trim().slice(0, 220),
            avatarColor: /^#[0-9a-fA-F]{6}$/.test(String(prof.avatarColor || ''))
              ? String(prof.avatarColor)
              : meta.avatarColor,
            avatarEmoji: String(prof.avatarEmoji || prof.name?.[0] || 'ک').slice(0, 2),
            status: ['online', 'searching', 'chatting'].includes(prof.status) ? prof.status : 'online',
          };
          datingClients.set(meta.clientId, { ws, meta });
          safeSend(ws, { type: 'dating:self', id: meta.clientId });
          broadcastDatingUsers();
          break;
        }

        case 'dating:update_status': {
          if (!meta.datingProfile) return;
          if (['online', 'searching', 'chatting'].includes(msg.status)) {
            meta.datingProfile.status = msg.status;
            broadcastDatingUsers();
          }
          break;
        }

        case 'dating:request_chat': {
          if (!meta.datingProfile) return;
          const targetId = String(msg.targetId || '');
          const target = datingClients.get(targetId);
          if (target) {
            safeSend(target.ws, {
              type: 'dating:incoming_request',
              from: meta.datingProfile,
              timestamp: Date.now(),
            });
          }
          break;
        }

        case 'dating:respond_chat': {
          if (!meta.datingProfile) return;
          const targetId = String(msg.targetId || '');
          const accepted = Boolean(msg.accepted);
          const target = datingClients.get(targetId);
          if (target) {
            safeSend(target.ws, {
              type: 'dating:request_result',
              from: meta.datingProfile,
              accepted,
              timestamp: Date.now(),
            });
          }
          break;
        }

        case 'dating:like': {
          if (!meta.datingProfile) return;
          const targetId = String(msg.targetId || '');
          const target = datingClients.get(targetId);
          if (target) {
            safeSend(target.ws, {
              type: 'dating:liked_you',
              from: meta.datingProfile,
              timestamp: Date.now(),
            });
          }
          break;
        }

        case 'dating:message': {
          if (!meta.datingProfile) return;
          const targetId = String(msg.targetId || '');
          const text = String(msg.text || '').trim().slice(0, 500);
          if (!text) return;
          const target = datingClients.get(targetId);
          if (target) {
            safeSend(target.ws, {
              type: 'dating:message',
              fromId: meta.clientId,
              fromName: meta.datingProfile.name,
              text,
              timestamp: Date.now(),
            });
          }
          break;
        }

        case 'dating:leave': {
          meta.datingProfile = null;
          datingClients.delete(meta.clientId);
          broadcastDatingUsers();
          break;
        }
      }
    });

    ws.on('close', () => {
      removePlayerFromSpyRoom(ws, meta);
      removePlayerFromXoRoom(meta);
      removePlayerFromQuizRoom(meta);
      if (meta.datingProfile) {
        datingClients.delete(meta.clientId);
        broadcastDatingUsers();
      }
      clientMap.delete(ws);
    });
  });

  function buildQuizPublicRooms() {
    return Array.from(quizRooms.values())
      .filter((r) => !r.isRandomMatch)
      .map((r) => ({
        code: r.code,
        title: r.title,
        categoryId: r.categoryId,
        playerCount: r.players.size,
        questionCount: r.questionCount,
        timePerQuestion: r.timePerQuestion,
        phase: r.phase,
      }));
  }

  function broadcastQuizRoomList() {
    const rooms = buildQuizPublicRooms();
    for (const ws of clientMap.keys()) {
      safeSend(ws, { type: 'quiz:rooms', rooms });
    }
  }

  function sanitizeQuizRoom(room: QuizRoomServer, viewerId: string) {
    const q = room.questions[room.currentIndex] || null;
    const hideAnswer = room.phase === 'question';
    const players = Array.from(room.players.values())
      .map((p) => ({
        id: p.id,
        name: p.name,
        handle: p.handle || '',
        platform: p.platform || 'eitaa',
        avatarColor: p.avatarColor,
        ...(p.avatarUrl ? { avatarUrl: p.avatarUrl } : {}),
        score: p.score,
        streak: p.streak,
        answered: p.answeredIndex !== null,
        lastCorrect: hideAnswer ? null : p.lastCorrect,
        isHost: p.id === room.hostId,
        isBot: p.ws === null,
      }))
      .sort((a, b) => b.score - a.score);
    const self = room.players.get(viewerId);
    return {
      code: room.code,
      title: room.title,
      hostId: room.hostId,
      categoryId: room.categoryId,
      questionCount: room.questions.length || room.questionCount,
      timePerQuestion: room.timePerQuestion,
      phase: room.phase,
      currentIndex: room.currentIndex,
      questionStartedAt: room.questionStartedAt,
      endsAt:
        room.questionStartedAt && room.phase === 'question'
          ? room.questionStartedAt + room.timePerQuestion * 1000
          : null,
      currentQuestion: q
        ? {
            id: q.id,
            categoryId: q.categoryId,
            categoryName: quizCategories.find((c) => c.id === q.categoryId)?.name || 'عمومی',
            question: q.question,
            options: q.options,
            correctIndex: hideAnswer ? null : q.correctIndex,
          }
        : null,
      selfAnsweredIndex: self?.answeredIndex ?? null,
      players,
    };
  }

  function broadcastQuizState(room: QuizRoomServer) {
    for (const p of room.players.values()) {
      if (p.ws) {
        safeSend(p.ws, { type: 'quiz:state', room: sanitizeQuizRoom(room, p.id) });
      }
    }
  }

  function clearQuizTimer(room: QuizRoomServer) {
    if (room.timer) {
      clearTimeout(room.timer);
      room.timer = undefined;
    }
  }

  function startQuizRoom(room: QuizRoomServer) {
    const pool =
      room.categoryId === 'random'
        ? [...quizQuestions]
        : quizQuestions.filter((q) => q.categoryId === room.categoryId);
    const source = pool.length > 0 ? pool : [...quizQuestions];
    for (let i = source.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [source[i], source[j]] = [source[j], source[i]];
    }
    room.questions = source.slice(0, Math.min(room.questionCount, source.length));
    room.currentIndex = 0;
    for (const p of room.players.values()) {
      p.score = 0;
      p.streak = 0;
      p.answeredIndex = null;
      p.answeredAt = null;
      p.lastCorrect = null;
    }
    launchQuizQuestion(room);
    broadcastQuizRoomList();
  }

  function launchQuizQuestion(room: QuizRoomServer) {
    clearQuizTimer(room);
    if (room.currentIndex >= room.questions.length) {
      room.phase = 'ended';
      broadcastQuizState(room);
      broadcastQuizRoomList();
      return;
    }
    room.phase = 'question';
    room.questionStartedAt = Date.now();
    for (const p of room.players.values()) {
      p.answeredIndex = null;
      p.answeredAt = null;
      p.lastCorrect = null;
    }
    broadcastQuizState(room);
    for (const p of room.players.values()) {
      if (p.ws === null) {
        const delayMs = 2200 + Math.floor(Math.random() * Math.max(1500, (room.timePerQuestion - 4) * 1000));
        setTimeout(() => {
          if (room.phase === 'question' && p.answeredIndex === null) {
            const currentQ = room.questions[room.currentIndex];
            const isCorrect = Math.random() < 0.68;
            const pick = isCorrect
              ? currentQ.correctIndex
              : (currentQ.correctIndex + 1 + Math.floor(Math.random() * 3)) % 4;
            applyQuizAnswer(room, p, pick);
          }
        }, delayMs);
      }
    }
    room.timer = setTimeout(() => {
      if (room.phase === 'question') {
        revealQuizAnswer(room);
      }
    }, room.timePerQuestion * 1000);
  }

  function applyQuizAnswer(room: QuizRoomServer, player: QuizPlayerServer, optionIndex: number) {
    const q = room.questions[room.currentIndex];
    if (!q || !room.questionStartedAt) return;
    player.answeredIndex = optionIndex;
    player.answeredAt = Date.now();
    const correct = optionIndex === q.correctIndex;
    player.lastCorrect = correct;
    if (correct) {
      const elapsedSec = Math.max(0, (player.answeredAt - room.questionStartedAt) / 1000);
      const timeBonus = Math.max(0, Math.round(((room.timePerQuestion - elapsedSec) / room.timePerQuestion) * 100));
      player.streak += 1;
      const streakBonus = Math.min(60, (player.streak - 1) * 20);
      player.score += 100 + timeBonus + streakBonus;
    } else {
      player.streak = 0;
    }
    const allAnswered = Array.from(room.players.values()).every((p) => p.answeredIndex !== null);
    if (allAnswered) {
      revealQuizAnswer(room);
    } else {
      broadcastQuizState(room);
    }
  }

  function revealQuizAnswer(room: QuizRoomServer) {
    clearQuizTimer(room);
    room.phase = 'reveal';
    broadcastQuizState(room);
    room.timer = setTimeout(() => {
      room.currentIndex += 1;
      launchQuizQuestion(room);
    }, 2800);
  }

  function removePlayerFromQuizRoom(meta: ClientMeta) {
    const code = meta.quizRoomCode;
    if (!code) return;
    meta.quizRoomCode = null;
    const room = quizRooms.get(code);
    if (!room) return;
    room.players.delete(meta.clientId);
    const hasHuman = Array.from(room.players.values()).some((p) => p.ws !== null);
    if (!hasHuman) {
      clearQuizTimer(room);
      quizRooms.delete(code);
    } else {
      if (room.hostId === meta.clientId) {
        const nextHuman = Array.from(room.players.values()).find((p) => p.ws !== null);
        if (nextHuman) room.hostId = nextHuman.id;
      }
      broadcastQuizState(room);
    }
    broadcastQuizRoomList();
  }

  function broadcastDatingUsers() {
    const users = Array.from(datingClients.values())
      .map((entry) => entry.meta.datingProfile)
      .filter((p): p is NonNullable<typeof p> => p !== null);
    for (const entry of datingClients.values()) {
      safeSend(entry.ws, { type: 'dating:users', users });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`EitaaOS server listening on http://localhost:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
