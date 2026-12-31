import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  Clock,
  Mic,
  Play,
  ShieldAlert,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { GENERATED_ASSETS } from '../../data/assets';
import type { AppId } from '../../types/os';
import { PLATFORM_META, type PublicPlayerProfile } from '../../types/profile';
import { PlatformAvatar } from '../os/PlatformAvatar';
import { GameArtworkIcon } from './GameIcons';

interface GamesHubProps {
  onLaunch: (id: AppId) => void;
  disabledApps?: AppId[];
  playerProfile?: PublicPlayerProfile;
}

type HubCategory = 'all' | 'online' | 'party' | 'arcade';

interface GameCardItem {
  id: AppId;
  title: string;
  subtitle: string;
  tag: string;
  category: Exclude<HubCategory, 'all'>;
  players: string;
  duration: string;
  accent: string;
  glow: string;
  bestKey?: string;
  highlights: string[];
  ctaLabel: string;
}

const ALL_GAMES: GameCardItem[] = [
  {
    id: 'spy',
    title: 'بازی جاسوس آنلاین',
    subtitle: 'همه مکان را می‌دانند جز جاسوس — با ویس و چت زنده مچ را ببرید.',
    tag: 'پرچم‌دار · آنلاین',
    category: 'online',
    players: '۲ تا ۱۲ نفر',
    duration: '۳ تا ۸ دقیقه',
    accent: 'from-amber-400 to-orange-500',
    glow: 'rgba(245,158,11,0.28)',
    highlights: [
      'چت صوتی زنده WebRTC و پیام‌رسان لحظه‌ای داخل اتاق',
      'پیدا کردن حریف تصادفی با رادار یا ساخت اتاق خصوصی با کد',
      'بسته‌های مکان ایرانی، سفر، کار و عمومی با رای‌گیری زنده',
    ],
    ctaLabel: 'ورود به لابی جاسوس',
  },
  {
    id: 'quiz',
    title: 'کوییز چالش آنلاین',
    subtitle: 'استودیوی زنده اطلاعات عمومی با تایمر سرعت، رقابت تصادفی و بانک سوالات سفارشی.',
    tag: 'استودیو زنده',
    category: 'online',
    players: '۲ تا ۴ نفر',
    duration: '۲ تا ۵ دقیقه',
    accent: 'from-indigo-400 to-pink-500',
    glow: 'rgba(168,85,247,0.28)',
    highlights: [
      'مسابقه سرعتی تصادفی یا اتاق گروهی با دوستان',
      'امتیاز مضاعف برای پاسخ سریع و زنجیره جواب درست',
      'امکان ساخت دسته‌بندی و سوال اختصاصی داخل بانک سوالات',
    ],
    ctaLabel: 'ورود به استودیو کوییز',
  },
  {
    id: 'xo',
    title: 'دوئل دوز (XO)',
    subtitle: 'میدان رقابت دو نفره آنلاین با بازی تصادفی، کد اختصاصی یا ربات حرفه‌ای.',
    tag: 'دوئل آنلاین',
    category: 'online',
    players: '۲ نفر / ربات',
    duration: '۱ دقیقه',
    accent: 'from-cyan-400 to-rose-500',
    glow: 'rgba(34,211,238,0.26)',
    highlights: [
      'جستجوی خودکار حریف آنلاین با صفحه انتظار دوئل (VS)',
      'ساخت کد دعوت اختصاصی برای رقابت با دوستان',
      'حالت آفلاین در برابر هوش مصنوعی آسان و حرفه‌ای',
    ],
    ctaLabel: 'ورود به میدان دوئل',
  },
  {
    id: 'negareno',
    title: 'نگارنو گیمز (۸ بازی فارسی)',
    subtitle: 'وردل فارسی، پانتومیم، اسم فامیل، مین‌روب، سودوکو، نقطه بازی، فال حافظ و گردونه شانس.',
    tag: 'مجموعه دورهمی',
    category: 'party',
    players: '۱ تا ۸ نفر',
    duration: 'آزاد',
    accent: 'from-teal-400 to-amber-400',
    glow: 'rgba(20,184,166,0.26)',
    highlights: [
      '۸ بازی محبوب و کاملاً فارسی در یک مجموعه سریع',
      'مناسب جمع‌های دوستانه، خانوادگی و سرگرمی روزانه',
      'بدون نیاز به نصب اضافه با اجرای آنی',
    ],
    ctaLabel: 'باز کردن مجموعه بازی‌ها',
  },
  {
    id: 'hextris',
    title: 'هگستریس (Hextris)',
    subtitle: 'بازی شش‌ضلعی سریع با چرخش هوشمند و کمبوهای زنجیره‌ای.',
    tag: 'آرکید سریع',
    category: 'arcade',
    players: 'تک‌نفره',
    duration: '۲ تا ۵ دقیقه',
    accent: 'from-sky-400 to-indigo-500',
    glow: 'rgba(56,189,248,0.24)',
    bestKey: 'eitaaos_hextris_best',
    highlights: [
      'چرخش چپ و راست برای چفت‌کردن سه رنگ مشابه',
      'کمبوهای متوالی برای امتیاز چندبرابری',
      'ذخیره خودکار رکورد شخصی روی دستگاه',
    ],
    ctaLabel: 'شروع هگستریس',
  },
  {
    id: 'tetris',
    title: 'تتریس پرو',
    subtitle: 'سایه راهنما، ذخیره قطعه، صف بعدی و سقوط فوری.',
    tag: 'پازل کلاسیک',
    category: 'arcade',
    players: 'تک‌نفره',
    duration: 'آزاد',
    accent: 'from-purple-400 to-cyan-400',
    glow: 'rgba(168,85,247,0.24)',
    bestKey: 'eitaaos_tetris_best',
    highlights: [
      'پیش‌نمایش سایه محل فرود و امکان نگه داشتن قطعه',
      'کنترل‌های لمسی روان و مناسب موبایل و کیبورد',
      'افزایش تدریجی سرعت با ثبت رکورد شخصی',
    ],
    ctaLabel: 'شروع تتریس پرو',
  },
  {
    id: 'tower',
    title: 'برج تعادل سه‌بعدی',
    subtitle: 'برج‌سازی ایزومتریک با برش دقیق قطعات و آسمان پویا.',
    tag: 'مهارتی',
    category: 'arcade',
    players: 'تک‌نفره',
    duration: '۱ تا ۳ دقیقه',
    accent: 'from-amber-400 to-violet-500',
    glow: 'rgba(251,191,36,0.24)',
    bestKey: 'eitaaos_tower_best',
    highlights: [
      'ضربه دقیق برای قرارگیری کامل و بزرگ‌تر شدن کمبو',
      'تغییر رنگ و اتمسفر پویا با بالا رفتن ارتفاع برج',
      'ثبت بهترین ارتفاع شما به‌صورت محلی',
    ],
    ctaLabel: 'شروع برج تعادل',
  },
  {
    id: 'puzzle2048',
    title: 'پازل ۲۰۴۸',
    subtitle: 'کاشی‌های هم‌عدد را ترکیب کنید و به ۲۰۴۸ برسید.',
    tag: 'فکری',
    category: 'arcade',
    players: 'تک‌نفره',
    duration: '۳ تا ۱۰ دقیقه',
    accent: 'from-amber-400 to-rose-500',
    glow: 'rgba(249,115,22,0.24)',
    bestKey: 'eitaaos_2048_best',
    highlights: [
      'پشتیبانی از سوایپ لمسی و کلیدهای جهت‌نما',
      'قابلیت بازگشت حرکت (Undo) برای استراتژی بهتر',
      'ذخیره خودکار بالاترین امتیاز',
    ],
    ctaLabel: 'شروع پازل ۲۰۴۸',
  },
  {
    id: 'breakout',
    title: 'آجرشکن کلاسیک',
    subtitle: '۳ مرحله دست‌ساز با آجرهای زرهی و آیتم‌های ویژه.',
    tag: 'آرکید نوستالژی',
    category: 'arcade',
    players: 'تک‌نفره',
    duration: '۳ تا ۷ دقیقه',
    accent: 'from-emerald-400 to-teal-500',
    glow: 'rgba(16,185,129,0.24)',
    bestKey: 'eitaaos_breakout_best',
    highlights: [
      'کنترل روان پدال با لمس صفحه یا ماوس',
      'آجرهای چندضربه‌ای و ریتم بازی پرهیجان',
      'ثبت رکورد شخصی در هر مرحله',
    ],
    ctaLabel: 'شروع آجرشکن',
  },
];

const CATEGORY_TABS: Array<{ id: HubCategory; label: string }> = [
  { id: 'all', label: 'همه بازی‌ها' },
  { id: 'online', label: 'آنلاین چندنفره' },
  { id: 'party', label: 'دورهمی' },
  { id: 'arcade', label: 'آرکید و فکری' },
];

function readBestScore(key?: string): number {
  if (!key) return 0;
  try {
    return Number(localStorage.getItem(key) || 0) || 0;
  } catch {
    return 0;
  }
}

export function GamesHubApp({ onLaunch, disabledApps = [], playerProfile }: GamesHubProps) {
  const [filter, setFilter] = useState<HubCategory>('all');
  const [lobbyGame, setLobbyGame] = useState<GameCardItem | null>(null);

  const available = useMemo(
    () => ALL_GAMES.filter((g) => !disabledApps.includes(g.id)),
    [disabledApps]
  );

  const spyGame = available.find((g) => g.id === 'spy');
  const onlineGames = available.filter((g) => g.category === 'online' && g.id !== 'spy');
  const partyGames = available.filter((g) => g.category === 'party');
  const arcadeGames = available.filter((g) => g.category === 'arcade');

  const showOnline = filter === 'all' || filter === 'online';
  const showParty = filter === 'all' || filter === 'party';
  const showArcade = filter === 'all' || filter === 'arcade';

  const bestScore = lobbyGame ? readBestScore(lobbyGame.bestKey) : 0;

  return (
    <div className="min-h-full bg-[radial-gradient(ellipse_at_top_right,_rgba(56,189,248,0.12),_transparent_45%),radial-gradient(ellipse_at_bottom_left,_rgba(168,85,247,0.1),_transparent_48%),#050811] text-white p-4 sm:p-6">
      <div className="max-w-5xl mx-auto space-y-6 animate-calm-fade pb-6">
        {/* Top Hub Header with Player Badge */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-black tracking-tight">گیم هاب</h2>
            <p className="text-xs sm:text-sm text-white/55 mt-0.5">
              هر بازی لابی، آیکون اختصاصی و فضای خودش را دارد.
            </p>
          </div>
          {playerProfile && (
            <div className="inline-flex items-center gap-2.5 pl-3.5 pr-1.5 py-1.5 rounded-full bg-white/[0.06] border border-white/12">
              <PlatformAvatar
                name={playerProfile.name}
                avatarUrl={playerProfile.avatarUrl}
                avatarColor={playerProfile.avatarColor}
                platform={playerProfile.platform}
                size="xs"
                shape="circle"
                dotBorderClass="ring-[#0b1020]"
              />
              <div className="text-right leading-tight">
                <div className="text-xs font-bold">{playerProfile.name}</div>
                <div className="text-[10px] text-white/50">
                  {PLATFORM_META[playerProfile.platform].name}
                  {playerProfile.handle ? ` · @${playerProfile.handle.replace(/^@+/, '')}` : ''}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Category Filter Strip */}
        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {CATEGORY_TABS.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 sm:px-4 sm:py-2 rounded-full text-[11px] sm:text-xs font-bold whitespace-nowrap shrink-0 transition-all border ${
                  active
                    ? 'bg-white text-slate-950 border-white shadow-sm'
                    : 'bg-white/[0.05] text-white/70 border-white/10 hover:bg-white/[0.1] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Flagship Hero: Spyfall Online */}
        {showOnline && spyGame && (
          <button
            type="button"
            onClick={() => setLobbyGame(spyGame)}
            className="group relative w-full text-right rounded-[30px] overflow-hidden border border-amber-400/30 min-h-[215px] sm:min-h-[250px] flex items-end shadow-[0_24px_65px_rgba(0,0,0,0.5)] transition-transform duration-300 active:scale-[0.99]"
          >
            <img
              src={GENERATED_ASSETS.spyKeyArt}
              alt="بازی جاسوس آنلاین"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-700 ease-out"
            />
            <div className="absolute inset-0 bg-gradient-to-l from-slate-950/96 via-slate-950/68 to-slate-950/15" />
            <div className="relative w-full p-5 sm:p-7 flex items-end justify-between gap-4">
              <div className="max-w-lg space-y-2.5">
                <div className="flex items-center gap-3">
                  <GameArtworkIcon id="spy" className="w-12 h-12 sm:w-14 sm:h-14 drop-shadow-xl shrink-0" />
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 text-[11px] text-amber-300 font-semibold">
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>پرچم‌دار آنلاین</span>
                      <span aria-hidden="true">·</span>
                      <Mic className="w-3.5 h-3.5" />
                      <span>ویس زنده</span>
                    </div>
                    <h3 className="text-2xl sm:text-3xl font-black leading-none">جاسوس آنلاین</h3>
                  </div>
                </div>
                <p className="text-xs sm:text-sm text-white/75 leading-relaxed">
                  {spyGame.subtitle}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-amber-400 text-slate-950 font-extrabold text-xs group-hover:bg-amber-300 transition-colors shadow-lg">
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>ورود به لابی</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-[11px] text-white/85">
                    <Users className="w-3 h-3 text-amber-300" />
                    {spyGame.players}
                  </span>
                </div>
              </div>
            </div>
          </button>
        )}

        {/* Online Multiplayer Games */}
        {showOnline && onlineGames.length > 0 && (
          <section className="space-y-3">
            <h3 className="text-xs font-bold text-white/60 px-1">بازی‌های آنلاین چندنفره</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {onlineGames.map((game) => (
                <button
                  key={game.id}
                  type="button"
                  onClick={() => setLobbyGame(game)}
                  className="group relative overflow-hidden rounded-[28px] bg-white/[0.045] hover:bg-white/[0.08] border border-white/10 hover:border-white/25 p-5 text-right flex items-center gap-4 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.985]"
                >
                  <div
                    className="absolute -left-10 -top-10 w-36 h-36 rounded-full blur-2xl opacity-35 group-hover:opacity-55 transition-opacity pointer-events-none"
                    style={{ background: game.glow }}
                  />
                  <GameArtworkIcon id={game.id} className="w-16 h-16 shrink-0 drop-shadow-xl group-hover:scale-105 transition-transform duration-200 relative z-10" />
                  <div className="min-w-0 flex-1 space-y-1.5 relative z-10">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-extrabold text-base truncate">{game.title}</h4>
                      <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-white/10 text-white/85 shrink-0">
                        {game.tag}
                      </span>
                    </div>
                    <p className="text-xs text-white/60 leading-relaxed line-clamp-2">{game.subtitle}</p>
                    <div className="flex items-center gap-3 text-[11px] text-white/50 pt-0.5">
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3 h-3" />
                        {game.players}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {game.duration}
                      </span>
                    </div>
                  </div>
                  <ChevronLeft className="w-4 h-4 text-white/35 group-hover:text-white/80 shrink-0 relative z-10" />
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Party Collection */}
        {showParty && partyGames.length > 0 && (
          <section className="space-y-3">
            <h3 className="text-xs font-bold text-white/60 px-1">دورهمی و کلمات فارسی</h3>
            {partyGames.map((game) => (
              <button
                key={game.id}
                type="button"
                onClick={() => setLobbyGame(game)}
                className="group w-full rounded-[28px] bg-gradient-to-l from-teal-950/75 via-slate-950/60 to-amber-950/40 hover:from-teal-900/75 border border-teal-400/25 hover:border-teal-300/40 p-5 text-right flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all duration-200 active:scale-[0.99]"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <GameArtworkIcon id={game.id} className="w-16 h-16 shrink-0 drop-shadow-xl group-hover:scale-105 transition-transform duration-200" />
                  <div className="min-w-0">
                    <h4 className="font-extrabold text-base">{game.title}</h4>
                    <p className="text-xs text-white/65 mt-0.5 leading-relaxed">{game.subtitle}</p>
                    <div className="flex items-center gap-3 text-[11px] text-teal-200/75 mt-1.5">
                      <span>{game.players}</span>
                      <span>·</span>
                      <span>۸ بازی در یک مجموعه</span>
                    </div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/12 group-hover:bg-white/20 text-xs font-bold shrink-0 self-start sm:self-center">
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>مشاهده لابی</span>
                </span>
              </button>
            ))}
          </section>
        )}

        {/* Arcade & Puzzle Grid */}
        {showArcade && arcadeGames.length > 0 && (
          <section className="space-y-3">
            <h3 className="text-xs font-bold text-white/60 px-1">آرکید و پازل کلاسیک</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {arcadeGames.map((game) => {
                const best = readBestScore(game.bestKey);
                return (
                  <button
                    key={game.id}
                    type="button"
                    onClick={() => setLobbyGame(game)}
                    className="group rounded-[24px] bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.09] hover:border-white/22 p-4 text-right flex items-center gap-3.5 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.985]"
                  >
                    <GameArtworkIcon id={game.id} className="w-14 h-14 shrink-0 drop-shadow-lg group-hover:scale-105 transition-transform duration-200" />
                    <div className="min-w-0 flex-1 space-y-1">
                      <h4 className="font-bold text-sm truncate">{game.title}</h4>
                      <p className="text-[11px] text-white/55 line-clamp-2 leading-relaxed">{game.subtitle}</p>
                      <div className="flex items-center gap-2 text-[10px] pt-0.5">
                        <span className="text-white/45">{game.tag}</span>
                        {best > 0 && (
                          <span className="inline-flex items-center gap-1 text-amber-300 font-num font-bold">
                            <Trophy className="w-3 h-3" />
                            {best.toLocaleString('fa-IR')}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {/* Bespoke Pre-Game Lobby Sheet */}
      {lobbyGame && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xl flex items-center justify-center p-4 animate-os-backdrop-in"
          onClick={() => setLobbyGame(null)}
        >
          <div
            role="dialog"
            aria-label={`لابی ${lobbyGame.title}`}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md rounded-[34px] bg-[#0b101d]/96 border border-white/18 text-white shadow-[0_32px_90px_rgba(0,0,0,0.7)] overflow-hidden animate-os-sheet"
          >
            {/* Ambient game glow */}
            <div
              className="absolute -top-20 inset-x-0 h-52 blur-3xl opacity-60 pointer-events-none"
              style={{ background: lobbyGame.glow }}
            />

            <button
              type="button"
              onClick={() => setLobbyGame(null)}
              aria-label="بستن لابی"
              className="absolute top-4 left-4 z-20 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="relative z-10 p-6 space-y-5">
              {/* Hero Icon + Title */}
              <div className="flex flex-col items-center text-center gap-3 pt-1">
                <GameArtworkIcon id={lobbyGame.id} className="w-24 h-24 drop-shadow-[0_18px_36px_rgba(0,0,0,0.5)]" />
                <div className="space-y-1">
                  <span className="inline-block text-[11px] font-bold px-3 py-0.5 rounded-full bg-white/10 border border-white/15 text-white/85">
                    {lobbyGame.tag}
                  </span>
                  <h3 className="text-2xl font-black tracking-tight">{lobbyGame.title}</h3>
                  <p className="text-xs text-white/65 max-w-xs mx-auto leading-relaxed">
                    {lobbyGame.subtitle}
                  </p>
                </div>
              </div>

              {/* Stats Strip */}
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-2xl bg-white/[0.06] border border-white/10 py-2.5 px-2">
                  <div className="text-[10px] text-white/45">بازیکنان</div>
                  <div className="text-xs font-bold mt-0.5">{lobbyGame.players}</div>
                </div>
                <div className="rounded-2xl bg-white/[0.06] border border-white/10 py-2.5 px-2">
                  <div className="text-[10px] text-white/45">مدت بازی</div>
                  <div className="text-xs font-bold mt-0.5">{lobbyGame.duration}</div>
                </div>
                <div className="rounded-2xl bg-white/[0.06] border border-white/10 py-2.5 px-2">
                  <div className="text-[10px] text-white/45">
                    {lobbyGame.bestKey ? 'رکورد شما' : 'نوع'}
                  </div>
                  <div className="text-xs font-bold mt-0.5 text-amber-300 font-num">
                    {lobbyGame.bestKey
                      ? bestScore > 0
                        ? bestScore.toLocaleString('fa-IR')
                        : 'بدون رکورد'
                      : lobbyGame.category === 'online'
                        ? 'چندنفره زنده'
                        : 'آفلاین سریع'}
                  </div>
                </div>
              </div>

              {/* Key Features / Rules */}
              <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 space-y-2.5">
                {lobbyGame.highlights.map((line, i) => (
                  <div key={i} className="flex items-start gap-2.5 text-xs text-white/80 leading-relaxed">
                    <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
                    <span>{line}</span>
                  </div>
                ))}
              </div>

              {/* Player Entry Badge for Online Games */}
              {lobbyGame.category === 'online' && playerProfile && (
                <div className="rounded-2xl bg-white/[0.05] border border-white/10 px-3.5 py-2.5 flex items-center gap-3">
                  <PlatformAvatar
                    name={playerProfile.name}
                    avatarUrl={playerProfile.avatarUrl}
                    avatarColor={playerProfile.avatarColor}
                    platform={playerProfile.platform}
                    size="sm"
                    shape="circle"
                    dotBorderClass="ring-[#0b101d]"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold truncate">ورود با پروفایل {playerProfile.name}</div>
                    <div className="text-[10px] text-white/50 truncate" dir="ltr">
                      {playerProfile.handle ? `@${playerProfile.handle.replace(/^@+/, '')} · ` : ''}
                      {PLATFORM_META[playerProfile.platform].name}
                    </div>
                  </div>
                  <span className="text-[10px] font-bold text-emerald-300">آماده</span>
                </div>
              )}

              {/* Primary Launch CTA */}
              <button
                type="button"
                onClick={() => {
                  const target = lobbyGame.id;
                  setLobbyGame(null);
                  onLaunch(target);
                }}
                className={`w-full py-3.5 rounded-2xl bg-gradient-to-l ${lobbyGame.accent} text-slate-950 font-black text-sm inline-flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.985] transition-all shadow-xl`}
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{lobbyGame.ctaLabel}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
