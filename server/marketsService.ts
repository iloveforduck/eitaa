export interface MarketItem {
  id: string;
  symbol: string;
  name: string;
  category: 'forex' | 'gold' | 'crypto';
  price: number;
  unit: 'تومان' | 'دلار';
  change24h: number;
  spark: number[];
}

export interface MarketsResponse {
  source: 'live-all' | 'live-crypto' | 'live-tgju' | 'reference';
  updatedAt: number;
  items: MarketItem[];
}

const CACHE_TTL_MS = 3 * 60 * 1000;
const ERROR_CACHE_TTL_MS = 20 * 1000;
const FETCH_TIMEOUT_MS = 7000;

let cachedResponse: MarketsResponse | null = null;
let cacheExpiresAt = 0;
let inFlight: Promise<MarketsResponse> | null = null;

const TGJU_SOURCES: Array<{
  id: string;
  symbol: string;
  name: string;
  category: 'forex' | 'gold';
  url: string;
  fallback: number;
  fallbackChange: number;
}> = [
  { id: 'usd', symbol: 'USD', name: 'دلار آمریکا', category: 'forex', url: 'https://www.tgju.org/profile/price_dollar_rl', fallback: 82450, fallbackChange: 1.15 },
  { id: 'eur', symbol: 'EUR', name: 'یورو اروپا', category: 'forex', url: 'https://www.tgju.org/profile/price_eur', fallback: 89300, fallbackChange: 0.84 },
  { id: 'aed', symbol: 'AED', name: 'درهم امارات', category: 'forex', url: 'https://www.tgju.org/profile/price_aed', fallback: 22480, fallbackChange: 1.05 },
  { id: 'gbp', symbol: 'GBP', name: 'پوند انگلیس', category: 'forex', url: 'https://www.tgju.org/profile/price_gbp', fallback: 104600, fallbackChange: -0.32 },
  { id: 'try', symbol: 'TRY', name: 'لیر ترکیه', category: 'forex', url: 'https://www.tgju.org/profile/price_try', fallback: 2300, fallbackChange: 0 },
  { id: 'iqd', symbol: 'IQD', name: 'دینار عراق', category: 'forex', url: 'https://www.tgju.org/profile/price_iqd', fallback: 63, fallbackChange: 0 },
  { id: 'rub', symbol: 'RUB', name: 'روبل روسیه', category: 'forex', url: 'https://www.tgju.org/profile/price_rub', fallback: 850, fallbackChange: 0 },
  { id: 'afn', symbol: 'AFN', name: 'افغانی', category: 'forex', url: 'https://www.tgju.org/profile/price_afn', fallback: 1120, fallbackChange: 0 },

  { id: 'gold18', symbol: 'G18', name: 'طلای ۱۸ عیار', category: 'gold', url: 'https://www.tgju.org/profile/geram18', fallback: 5480000, fallbackChange: 1.92 },
  { id: 'gold24', symbol: 'G24', name: 'طلای ۲۴ عیار', category: 'gold', url: 'https://www.tgju.org/profile/geram24', fallback: 7300000, fallbackChange: 0 },
  { id: 'mesghal', symbol: 'MESGHAL', name: 'مثقال طلا', category: 'gold', url: 'https://www.tgju.org/profile/mesghal', fallback: 23740000, fallbackChange: 0 },
  { id: 'emami', symbol: 'COIN', name: 'سکه امامی', category: 'gold', url: 'https://www.tgju.org/profile/sekee', fallback: 59850000, fallbackChange: 1.48 },
  { id: 'sekeb', symbol: 'SEKE-B', name: 'سکه بهار آزادی', category: 'gold', url: 'https://www.tgju.org/profile/sekeb', fallback: 56900000, fallbackChange: 0 },
  { id: 'rob', symbol: 'ROB', name: 'ربع سکه', category: 'gold', url: 'https://www.tgju.org/profile/rob', fallback: 18500000, fallbackChange: 0 },
  { id: 'gerami', symbol: 'GERAMI', name: 'سکه گرمی', category: 'gold', url: 'https://www.tgju.org/profile/gerami', fallback: 9400000, fallbackChange: 0 },
];

const CRYPTO_SOURCES: Array<{
  id: string;
  symbol: string;
  coingeckoId: string;
  name: string;
  fallbackUsd: number;
  fallbackChange: number;
}> = [
  { id: 'btc', symbol: 'BTC', coingeckoId: 'bitcoin', name: 'بیت‌کوین', fallbackUsd: 96420, fallbackChange: 2.34 },
  { id: 'eth', symbol: 'ETH', coingeckoId: 'ethereum', name: 'اتریوم', fallbackUsd: 3418, fallbackChange: 1.74 },
  { id: 'sol', symbol: 'SOL', coingeckoId: 'solana', name: 'سولانا', fallbackUsd: 196.4, fallbackChange: -1.18 },
  { id: 'ton', symbol: 'TON', coingeckoId: 'the-open-network', name: 'تون‌کوین', fallbackUsd: 5.74, fallbackChange: 3.12 },
  { id: 'trx', symbol: 'TRX', coingeckoId: 'tron', name: 'ترون', fallbackUsd: 0.24, fallbackChange: 0 },
  { id: 'doge', symbol: 'DOGE', coingeckoId: 'dogecoin', name: 'دوج‌کوین', fallbackUsd: 0.32, fallbackChange: 0 },
  { id: 'xrp', symbol: 'XRP', coingeckoId: 'ripple', name: 'ریپل', fallbackUsd: 2.4, fallbackChange: 0 },
  { id: 'bnb', symbol: 'BNB', coingeckoId: 'binancecoin', name: 'بایننس‌کوین', fallbackUsd: 680, fallbackChange: 0 },
];

async function fetchWithTimeout(url: string, timeoutMs = FETCH_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: 'application/json, text/html',
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

function buildSpark(basePrice: number, change24h: number, prevSpark?: number[]): number[] {
  if (prevSpark && prevSpark.length >= 2) {
    if (prevSpark[prevSpark.length - 1] === basePrice) return prevSpark;
    return [...prevSpark.slice(1), basePrice];
  }
  const points = 7;
  const start = basePrice / (1 + change24h / 100);
  const arr: number[] = [];
  for (let i = 0; i < points; i++) {
    const t = i / (points - 1);
    const wave = Math.sin(t * Math.PI * 2) * (basePrice * 0.004);
    const val = start + (basePrice - start) * t + (i === points - 1 ? 0 : wave);
    arr.push(Number(val.toFixed(basePrice < 10 ? 3 : 0)));
  }
  return arr;
}

function parseTgjuToman(html: string): number | null {
  const match = html.match(/<td class="text-left">([\s\S]*?)<\/td>/i);
  if (!match?.[1]) return null;
  const digits = match[1].replace(/[^\d]/g, '');
  if (!digits) return null;
  const rials = Number(digits);
  if (!Number.isFinite(rials) || rials <= 0) return null;
  return Math.round(rials / 10);
}

async function fetchTgjuItems(): Promise<{ items: MarketItem[]; liveCount: number }> {
  let liveCount = 0;
  const prevMap = new Map((cachedResponse?.items ?? []).map((i) => [i.id, i]));

  const items = await Promise.all(
    TGJU_SOURCES.map(async (entry) => {
      const prev = prevMap.get(entry.id);
      let price = prev?.price ?? entry.fallback;
      let isLive = false;

      try {
        const res = await fetchWithTimeout(entry.url);
        if (res.ok) {
          const html = await res.text();
          const parsed = parseTgjuToman(html);
          if (parsed && parsed > 0) {
            price = parsed;
            isLive = true;
          }
        }
      } catch {
        // fallback to previous/reference
      }

      if (isLive) liveCount += 1;

      const change24h =
        prev && prev.price > 0 && isLive && prev.price !== price
          ? Number((((price - prev.price) / prev.price) * 100).toFixed(2))
          : (prev?.change24h ?? entry.fallbackChange);

      return {
        id: entry.id,
        symbol: entry.symbol,
        name: entry.name,
        category: entry.category,
        price,
        unit: 'تومان' as const,
        change24h,
        spark: buildSpark(price, change24h, prev?.spark),
      };
    })
  );

  return { items, liveCount };
}

async function fetchCryptoPair(symbol: string): Promise<{ usd: number; change24h: number } | null> {
  // 1) Binance
  try {
    const res = await fetchWithTimeout(`https://api.binance.com/api/v3/ticker/24hr?symbol=${symbol}USDT`);
    if (res.ok) {
      const json = (await res.json()) as { lastPrice?: string; priceChangePercent?: string };
      const usd = Number(json.lastPrice);
      if (usd > 0) {
        return { usd, change24h: Number((Number(json.priceChangePercent) || 0).toFixed(2)) };
      }
    }
  } catch {
    // try next provider
  }

  // 2) Bybit
  try {
    const res = await fetchWithTimeout(
      `https://api.bybit.com/v5/market/tickers?category=spot&symbol=${symbol}USDT`
    );
    if (res.ok) {
      const json = (await res.json()) as {
        result?: { list?: Array<{ lastPrice?: string; price24hPcnt?: string }> };
      };
      const row = json.result?.list?.[0];
      const usd = Number(row?.lastPrice);
      if (usd > 0) {
        return { usd, change24h: Number(((Number(row?.price24hPcnt) || 0) * 100).toFixed(2)) };
      }
    }
  } catch {
    // try next provider
  }

  return null;
}

async function fetchCryptoItems(): Promise<{ items: MarketItem[]; liveCount: number }> {
  let liveCount = 0;
  const prevMap = new Map((cachedResponse?.items ?? []).map((i) => [i.id, i]));

  let kucoinMap: Map<string, { usd: number; change24h: number }> | null = null;
  const getKucoinMap = async () => {
    if (kucoinMap) return kucoinMap;
    kucoinMap = new Map();
    try {
      const res = await fetchWithTimeout('https://api.kucoin.com/api/v1/market/allTickers');
      if (res.ok) {
        const json = (await res.json()) as {
          data?: { ticker?: Array<{ symbol?: string; last?: string; changeRate?: string }> };
        };
        for (const row of json.data?.ticker ?? []) {
          if (row.symbol && row.last) {
            const usd = Number(row.last);
            if (usd > 0) {
              kucoinMap.set(row.symbol, {
                usd,
                change24h: Number(((Number(row.changeRate) || 0) * 100).toFixed(2)),
              });
            }
          }
        }
      }
    } catch {
      // fallback to CoinGecko
    }
    return kucoinMap;
  };

  let coingeckoMap: Map<string, { usd: number; change24h: number }> | null = null;
  const getCoingeckoMap = async () => {
    if (coingeckoMap) return coingeckoMap;
    coingeckoMap = new Map();
    try {
      const ids = CRYPTO_SOURCES.map((c) => c.coingeckoId).join(',');
      const url = `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd&include_24hr_change=true`;
      const res = await fetchWithTimeout(url);
      if (res.ok) {
        const data = (await res.json()) as Record<string, { usd?: number; usd_24h_change?: number }>;
        for (const coin of CRYPTO_SOURCES) {
          const row = data[coin.coingeckoId];
          if (row?.usd && row.usd > 0) {
            coingeckoMap.set(coin.symbol, {
              usd: row.usd,
              change24h: Number((row.usd_24h_change ?? 0).toFixed(2)),
            });
          }
        }
      }
    } catch {
      // fallback to previous/reference
    }
    return coingeckoMap;
  };

  const items = await Promise.all(
    CRYPTO_SOURCES.map(async (coin) => {
      const prev = prevMap.get(coin.id);
      let live = await fetchCryptoPair(coin.symbol);
      if (!live) {
        const kc = await getKucoinMap();
        live = kc.get(`${coin.symbol}-USDT`) ?? null;
      }
      if (!live) {
        const cg = await getCoingeckoMap();
        live = cg.get(coin.symbol) ?? null;
      }

      const price = live
        ? Number(live.usd.toFixed(live.usd < 10 ? 3 : 0))
        : (prev?.price ?? coin.fallbackUsd);
      const change24h = live ? live.change24h : (prev?.change24h ?? coin.fallbackChange);
      if (live) liveCount += 1;

      return {
        id: coin.id,
        symbol: coin.symbol,
        name: coin.name,
        category: 'crypto' as const,
        price,
        unit: 'دلار' as const,
        change24h,
        spark: buildSpark(price, change24h, prev?.spark),
      };
    })
  );

  return { items, liveCount };
}

export async function getMarketsData(forceRefresh = false): Promise<MarketsResponse> {
  if (!forceRefresh && cachedResponse && cacheExpiresAt > Date.now()) {
    return cachedResponse;
  }
  if (inFlight) return inFlight;

  inFlight = (async () => {
    try {
      const [tgju, crypto] = await Promise.all([fetchTgjuItems(), fetchCryptoItems()]);
      let source: MarketsResponse['source'] = 'reference';
      if (tgju.liveCount > 0 && crypto.liveCount > 0) source = 'live-all';
      else if (crypto.liveCount > 0) source = 'live-crypto';
      else if (tgju.liveCount > 0) source = 'live-tgju';

      const payload: MarketsResponse = {
        source,
        updatedAt: Date.now(),
        items: [...tgju.items, ...crypto.items],
      };

      cachedResponse = payload;
      cacheExpiresAt = Date.now() + (source === 'reference' ? ERROR_CACHE_TTL_MS : CACHE_TTL_MS);
      return payload;
    } finally {
      inFlight = null;
    }
  })();

  return inFlight;
}
