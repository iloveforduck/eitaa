import { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  FolderPlus,
  LogOut,
  Play,
  Plus,
  Radar,
  Shuffle,
  Trophy,
  Users,
  XCircle,
} from 'lucide-react';
import { apiUrl } from '../../utils/api';
import { useSocket } from '../../hooks/useSocket';
import { playPoint, playTap, playWin } from '../../utils/soundFx';
import { triggerHaptic } from '../../utils/eitaa';
import type { QuizCategory } from '../../data/quizQuestions';
import { PlatformAvatar } from '../os/PlatformAvatar';
import { PLATFORM_META, type MessengerPlatform, type PublicPlayerProfile } from '../../types/profile';
import { GameArtworkIcon } from './GameIcons';

interface QuizRoomPublic {
  code: string;
  title: string;
  categoryId: string;
  playerCount: number;
  questionCount: number;
  timePerQuestion: number;
  phase: string;
}

interface QuizPlayerView {
  id: string;
  name: string;
  handle?: string;
  platform?: MessengerPlatform;
  avatarColor: string;
  avatarUrl?: string;
  score: number;
  streak: number;
  answered: boolean;
  lastCorrect: boolean | null;
  isHost: boolean;
  isBot: boolean;
}

interface QuizRoomState {
  code: string;
  title: string;
  hostId: string;
  categoryId: string;
  questionCount: number;
  timePerQuestion: number;
  phase: 'lobby' | 'question' | 'reveal' | 'ended';
  currentIndex: number;
  endsAt: number | null;
  currentQuestion: {
    id: string;
    categoryId: string;
    categoryName: string;
    question: string;
    options: [string, string, string, string];
    correctIndex: number | null;
  } | null;
  selfAnsweredIndex: number | null;
  players: QuizPlayerView[];
}

interface QuizAppProps {
  playerName: string;
  onChangePlayerName: (name: string) => void;
  playerProfile?: PublicPlayerProfile;
}

export function QuizApp({ playerName, onChangePlayerName, playerProfile }: QuizAppProps) {
  const [view, setView] = useState<'hub' | 'bank'>('hub');
  const [categories, setCategories] = useState<QuizCategory[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [totalQuestions, setTotalQuestions] = useState(0);

  const [rooms, setRooms] = useState<QuizRoomPublic[]>([]);
  const [room, setRoom] = useState<QuizRoomState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [timeLeft, setTimeLeft] = useState(0);
  const [searching, setSearching] = useState(false);
  const [searchSec, setSearchSec] = useState(0);
  const [copied, setCopied] = useState(false);
  const pendingMatchRef = useRef<number | null>(null);

  const searchMessages = [
    'در حال جستجوی حریفان آنلاین...',
    'آماده‌سازی سوالات استودیو...',
    'چینش صندلی‌های رقابت زنده...',
  ];

  // Room setup state
  const [selectedCat, setSelectedCat] = useState<string>('random');
  const [questionCount, setQuestionCount] = useState<number>(5);
  const [timePerQuestion, setTimePerQuestion] = useState<number>(15);
  const [roomTitle, setRoomTitle] = useState('');
  const [joinCode, setJoinCode] = useState('');

  // Custom Category & Question drafts
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [newQCat, setNewQCat] = useState('general');
  const [newQText, setNewQText] = useState('');
  const [newQOpts, setNewQOpts] = useState(['', '', '', '']);
  const [newQCorrect, setNewQCorrect] = useState(0);
  const [bankNotice, setBankNotice] = useState<string | null>(null);

  const loadBank = async () => {
    try {
      const res = await fetch(apiUrl('/api/quiz/bank'));
      const data = await res.json();
      setCategories(data.categories || []);
      setCounts(data.countsByCategory || {});
      setTotalQuestions(data.questionCount || 0);
      if (data.categories?.length && !data.categories.some((c: QuizCategory) => c.id === newQCat)) {
        setNewQCat(data.categories[0].id);
      }
    } catch {}
  };

  useEffect(() => {
    void loadBank();
  }, []);

  const { send, socket } = useSocket((msg) => {
    switch (msg.type) {
      case 'quiz:rooms':
        setRooms(msg.rooms || []);
        break;
      case 'quiz:state': {
        const next = msg.room as QuizRoomState;
        setError(null);
        setSearching(false);
        if (next.phase === 'ended' && room?.phase !== 'ended') playWin();
        if (next.phase === 'reveal' && room?.phase === 'question') {
          const me = next.players.find((p) => p.id === socket.clientId);
          if (me?.lastCorrect) playPoint();
        }
        setRoom(next);
        break;
      }
      case 'quiz:left':
        setRoom(null);
        setSearching(false);
        break;
      case 'quiz:error':
        setSearching(false);
        setError(String(msg.message || 'خطا در اتاق کوییز'));
        break;
    }
  });

  useEffect(() => {
    send({ type: 'quiz:list_rooms' });
  }, [send]);

  useEffect(() => {
    if (!room?.endsAt || room.phase !== 'question') {
      setTimeLeft(0);
      return;
    }
    const update = () => {
      setTimeLeft(Math.max(0, Math.ceil((room.endsAt! - Date.now()) / 1000)));
    };
    update();
    const id = window.setInterval(update, 250);
    return () => window.clearInterval(id);
  }, [room?.endsAt, room?.phase]);

  useEffect(() => {
    if (!searching) {
      setSearchSec(0);
      return;
    }
    const id = window.setInterval(() => setSearchSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [searching]);

  useEffect(() => {
    return () => {
      if (pendingMatchRef.current) window.clearTimeout(pendingMatchRef.current);
    };
  }, []);

  const startQuickMatch = () => {
    playTap();
    triggerHaptic('light');
    setError(null);
    setSearching(true);
    if (pendingMatchRef.current) window.clearTimeout(pendingMatchRef.current);
    pendingMatchRef.current = window.setTimeout(() => {
      send({
        type: 'quiz:random_match',
        name: playerName,
        profile: playerProfile ? { ...playerProfile, name: playerName.trim() || playerProfile.name } : undefined,
        categoryId: selectedCat,
        questionCount,
        timePerQuestion,
      });
    }, 850);
  };

  const cancelQuickMatch = () => {
    if (pendingMatchRef.current) {
      window.clearTimeout(pendingMatchRef.current);
      pendingMatchRef.current = null;
    }
    setSearching(false);
  };

  const copyQuizInvite = (code: string) => {
    const url = `${window.location.origin}?tgWebAppStartParam=quiz_${code}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    setBankNotice(null);
    const res = await fetch(apiUrl('/api/quiz/categories'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newCatName.trim(),
        description: newCatDesc.trim(),
        accent: '#38bdf8',
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setNewCatName('');
      setNewCatDesc('');
      setBankNotice('دسته‌بندی جدید اضافه شد.');
      await loadBank();
      setNewQCat(data.category.id);
    } else {
      setBankNotice(data.error || 'خطا در ثبت دسته‌بندی');
    }
  };

  const handleCreateQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQText.trim() || newQOpts.some((o) => !o.trim())) {
      setBankNotice('لطفاً متن سوال و هر ۴ گزینه را کامل کنید.');
      return;
    }
    const res = await fetch(apiUrl('/api/quiz/questions'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        categoryId: newQCat,
        question: newQText.trim(),
        options: newQOpts.map((o) => o.trim()),
        correctIndex: newQCorrect,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setNewQText('');
      setNewQOpts(['', '', '', '']);
      setBankNotice('سوال جدید به بانک سوالات اضافه شد.');
      await loadBank();
    } else {
      setBankNotice(data.error || 'خطا در افزودن سوال');
    }
  };

  // Active Game Room View
  if (room) {
    const isHost = room.hostId === socket.clientId;
    const q = room.currentQuestion;
    const winner = room.players[0];

    return (
      <div className="min-h-full bg-gradient-to-b from-indigo-950 via-slate-950 to-slate-950 text-white p-4 sm:p-6">
        <div className="max-w-4xl mx-auto space-y-5">
          {/* Top Bar */}
          <div className="rounded-2xl bg-white/[0.06] border border-white/10 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-extrabold">{room.title}</h2>
                <span className="font-mono-num text-xs px-2.5 py-0.5 rounded-lg bg-indigo-500/25 text-indigo-200">
                  {room.code}
                </span>
              </div>
              <div className="text-xs text-slate-400 mt-0.5 font-num">
                سوال {Math.min(room.currentIndex + 1, room.questionCount)} از {room.questionCount} ·{' '}
                {room.categoryId === 'random'
                  ? 'دسته‌بندی تصادفی'
                  : categories.find((c) => c.id === room.categoryId)?.name || 'عمومی'}
              </div>
            </div>

            <div className="flex items-center gap-2">
              {room.phase === 'question' && (
                <div
                  className={`px-3.5 py-1.5 rounded-xl font-mono-num font-bold text-sm inline-flex items-center gap-1.5 ${
                    timeLeft <= 5 ? 'bg-rose-500/25 text-rose-300' : 'bg-white/10 text-amber-300'
                  }`}
                >
                  <Clock className="w-4 h-4" />
                  <span>{timeLeft} ثانیه</span>
                </div>
              )}
              <button
                onClick={() => send({ type: 'quiz:leave' })}
                className="px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <LogOut className="w-4 h-4" />
                <span>خروج</span>
              </button>
            </div>
          </div>

          {/* Lobby */}
          {room.phase === 'lobby' && (
            <div className="rounded-[30px] bg-white/[0.05] border border-white/12 p-6 sm:p-8 space-y-6 text-center shadow-[0_24px_60px_rgba(0,0,0,0.4)]">
              <div className="space-y-2">
                <GameArtworkIcon id="quiz" className="w-16 h-16 mx-auto drop-shadow-[0_14px_30px_rgba(168,85,247,0.35)]" />
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-fuchsia-500/15 border border-fuchsia-400/30 text-[11px] font-semibold text-fuchsia-200">
                  <Users className="w-3.5 h-3.5" />
                  <span className="font-num">لابی مسابقه · {room.players.length}/۴ صندلی</span>
                </div>
                <h3 className="text-xl font-black tracking-tight">در انتظار شروع مسابقه گروهی</h3>
                <p className="text-xs text-slate-300/80">
                  کد اتاق <strong className="text-amber-300 font-mono-num tracking-wider">{room.code}</strong> را برای دوستانتان بفرستید تا روی صندلی‌های خالی بنشینند.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-2xl mx-auto">
                {room.players.map((p) => (
                  <div key={p.id} className="rounded-2xl bg-slate-900/90 border border-fuchsia-400/25 p-3.5 flex flex-col items-center gap-2 shadow-sm">
                    <PlatformAvatar
                      name={p.name}
                      avatarUrl={p.avatarUrl}
                      avatarColor={p.avatarColor}
                      platform={p.platform || 'eitaa'}
                      size="md"
                      dotBorderClass="ring-slate-900"
                    />
                    <div className="text-xs font-bold truncate w-full flex items-center justify-center gap-1">
                      {p.isHost && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                      <span className="truncate">{p.name}</span>
                    </div>
                    <div className="text-[10px] text-white/45 truncate w-full text-center" dir="ltr">
                      {p.handle ? `@${p.handle.replace(/^@+/, '')}` : p.isBot ? 'ربات هوشمند' : PLATFORM_META[p.platform || 'eitaa'].name}
                    </div>
                  </div>
                ))}
                {Array.from({ length: Math.max(0, 4 - room.players.length) }).map((_, idx) => (
                  <div
                    key={`empty-${idx}`}
                    className="rounded-2xl bg-white/[0.025] border border-dashed border-white/15 p-3.5 flex flex-col items-center justify-center gap-2 min-h-[118px]"
                  >
                    <div className="w-11 h-11 rounded-full bg-white/[0.04] border border-dashed border-white/20 flex items-center justify-center text-white/30">
                      <Users className="w-4 h-4" />
                    </div>
                    <div className="text-[11px] font-medium text-white/40">در انتظار بازیکن...</div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  onClick={() => copyQuizInvite(room.code)}
                  className="px-5 py-3 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/12 text-white font-bold text-xs inline-flex items-center gap-1.5 transition-all active:scale-95"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-300" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? 'لینک کپی شد' : 'کپی لینک دعوت'}</span>
                </button>
                {isHost && (
                  <button
                    onClick={() => send({ type: 'quiz:start' })}
                    className="px-8 py-3 rounded-2xl bg-gradient-to-l from-amber-300 to-amber-400 hover:brightness-105 text-slate-950 font-black text-sm inline-flex items-center gap-2 shadow-[0_12px_28px_rgba(251,191,36,0.28)] active:scale-95 transition-all"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>شروع چالش</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Question & Reveal */}
          {(room.phase === 'question' || room.phase === 'reveal') && q && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-8 rounded-3xl bg-white/[0.06] border border-white/10 p-5 sm:p-7 space-y-5">
                <div className="flex items-center justify-between text-xs text-sky-300">
                  <span>{q.categoryName}</span>
                  <span className="font-num">{room.timePerQuestion} ثانیه برای هر سوال</span>
                </div>
                {room.phase === 'question' && (
                  <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-l from-amber-400 to-sky-400 transition-all duration-300"
                      style={{ width: `${Math.min(100, (timeLeft / Math.max(1, room.timePerQuestion)) * 100)}%` }}
                    />
                  </div>
                )}
                <h3 className="text-lg sm:text-2xl font-extrabold leading-relaxed">{q.question}</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {q.options.map((opt, idx) => {
                    const chosen = room.selfAnsweredIndex === idx;
                    const isReveal = room.phase === 'reveal';
                    const isCorrect = isReveal && q.correctIndex === idx;
                    const isWrong = isReveal && chosen && q.correctIndex !== idx;
                    return (
                      <button
                        key={idx}
                        disabled={room.phase !== 'question' || room.selfAnsweredIndex !== null}
                        onClick={() => {
                          playTap();
                          triggerHaptic('select');
                          send({ type: 'quiz:answer', optionIndex: idx });
                        }}
                        className={`p-4 rounded-2xl text-right text-sm font-semibold border transition-all min-h-[56px] flex items-center justify-between gap-2 ${
                          isCorrect
                            ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100'
                            : isWrong
                              ? 'bg-rose-500/25 border-rose-400 text-rose-100'
                              : chosen
                                ? 'bg-sky-500/30 border-sky-400 text-white'
                                : 'bg-slate-900/90 border-white/10 hover:border-amber-400/50 text-slate-100'
                        }`}
                      >
                        <span>{opt}</span>
                        {isCorrect && <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />}
                        {isWrong && <XCircle className="w-5 h-5 text-rose-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Live Scoreboard */}
              <div className="lg:col-span-4 rounded-3xl bg-white/[0.05] border border-white/10 p-5 space-y-3">
                <h4 className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                  <Trophy className="w-4 h-4 text-amber-400" />
                  <span>جدول امتیاز زنده</span>
                </h4>
                <div className="space-y-2">
                  {room.players.map((p, idx) => (
                    <div
                      key={p.id}
                      className="p-3 rounded-2xl bg-slate-900/90 border border-white/10 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-xs font-num font-bold text-amber-300 w-5">{idx + 1}</span>
                        <PlatformAvatar
                          name={p.name}
                          avatarUrl={p.avatarUrl}
                          avatarColor={p.avatarColor}
                          platform={p.platform || 'eitaa'}
                          size="sm"
                          dotBorderClass="ring-slate-900"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{p.name}</div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {p.answered ? 'پاسخ داد' : p.handle ? `@${p.handle.replace(/^@+/, '')}` : 'در حال فکر کردن...'}
                          </div>
                        </div>
                      </div>
                      <span className="text-sm font-extrabold font-num text-emerald-300">{p.score}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Ended Winner Podium */}
          {room.phase === 'ended' && (
            <div className="rounded-3xl bg-gradient-to-b from-amber-500/20 to-slate-900 border border-amber-400/35 p-6 sm:p-8 text-center space-y-5">
              <Trophy className="w-14 h-14 text-amber-400 mx-auto" />
              <div>
                <div className="text-xs text-amber-200 font-medium">برنده مسابقه</div>
                <h3 className="text-3xl font-extrabold mt-1">{winner?.name || '—'}</h3>
                <div className="text-sm text-slate-300 mt-1 font-num">امتیاز نهایی: {winner?.score ?? 0}</div>
              </div>

              <div className="max-w-md mx-auto space-y-2 text-right">
                {room.players.map((p, idx) => (
                  <div
                    key={p.id}
                    className="px-4 py-3 rounded-2xl bg-slate-950/70 border border-white/10 flex items-center justify-between"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-num font-bold text-amber-300">#{idx + 1}</span>
                      <PlatformAvatar
                        name={p.name}
                        avatarUrl={p.avatarUrl}
                        avatarColor={p.avatarColor}
                        platform={p.platform || 'eitaa'}
                        size="xs"
                        dotBorderClass="ring-slate-950"
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-sm truncate">{p.name}</div>
                        {p.handle && (
                          <div className="text-[10px] text-white/45 truncate" dir="ltr">
                            @{p.handle.replace(/^@+/, '')}
                          </div>
                        )}
                      </div>
                    </div>
                    <span className="font-num font-extrabold text-emerald-300">{p.score}</span>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3">
                {isHost && (
                  <button
                    onClick={() => send({ type: 'quiz:start' })}
                    className="px-6 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm"
                  >
                    بازی مجدد
                  </button>
                )}
                <button
                  onClick={() => send({ type: 'quiz:leave' })}
                  className="px-6 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white font-semibold text-sm"
                >
                  بازگشت به لابی
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Lobby / Bank Management View
  return (
    <div className="min-h-full bg-[radial-gradient(ellipse_at_top,_rgba(139,92,246,0.22),_transparent_52%),radial-gradient(ellipse_at_bottom_right,_rgba(236,72,153,0.14),_transparent_48%),#070815] text-white p-4 sm:p-6">
      <div className="max-w-5xl mx-auto space-y-6 animate-calm-fade">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="text-[10px] font-mono-num tracking-widest text-fuchsia-300/80 uppercase">LIVE QUIZ SHOW</div>
            <h2 className="text-2xl font-extrabold tracking-tight mt-0.5">کوییز چالش آنلاین</h2>
            <p className="text-xs text-white/60 mt-1 font-num">
              {categories.length} دسته‌بندی · {totalQuestions} سوال فعال · رقابت زنده و امتیازی
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-full bg-white/[0.06] border border-white/10">
            <button
              onClick={() => setView('hub')}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
                view === 'hub' ? 'bg-gradient-to-l from-indigo-400 to-fuchsia-400 text-slate-950 shadow-sm' : 'text-white/65 hover:text-white'
              }`}
            >
              استودیوی مسابقه
            </button>
            <button
              onClick={() => setView('bank')}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
                view === 'bank' ? 'bg-gradient-to-l from-indigo-400 to-fuchsia-400 text-slate-950 shadow-sm' : 'text-white/65 hover:text-white'
              }`}
            >
              بانک سوالات
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-2xl bg-rose-500/15 border border-rose-400/30 p-3 text-sm text-rose-200">{error}</div>
        )}

        {view === 'hub' ? (
          <div className="space-y-5">
            {/* Broadcast Game-Show Hero Stage */}
            <section className="relative overflow-hidden rounded-[30px] bg-[radial-gradient(ellipse_at_top_left,_rgba(217,70,239,0.28),_transparent_48%),radial-gradient(ellipse_at_bottom_right,_rgba(251,191,36,0.18),_transparent_48%),linear-gradient(135deg,rgba(30,27,75,0.95),rgba(46,16,101,0.85),rgba(74,4,78,0.8))] border border-fuchsia-300/25 p-5 sm:p-7 shadow-[0_24px_70px_rgba(0,0,0,0.45)]">
              <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                <div className="flex items-start sm:items-center gap-4">
                  <GameArtworkIcon id="quiz" className="w-14 h-14 sm:w-16 sm:h-16 shrink-0 drop-shadow-[0_12px_28px_rgba(251,191,36,0.28)]" />
                  <div className="space-y-1.5 min-w-0">
                    <div className="inline-flex items-center gap-1.5 text-[10px] font-mono-num tracking-widest text-amber-200/90 bg-white/10 px-2.5 py-0.5 rounded-full">
                      <span>ON AIR</span>
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      <span>{totalQuestions} سوال فعال</span>
                    </div>
                    <h3 className="text-lg sm:text-2xl font-black tracking-tight">استودیوی رقابت زنده اطلاعات عمومی</h3>
                    <p className="text-xs text-white/70">
                      موضوع را از نوار پایین انتخاب کنید و با یک لمس وارد مسابقه سرعتی شوید یا گروه بسازید.
                    </p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
                  <div className="flex items-center gap-2">
                    {playerProfile && (
                      <PlatformAvatar
                        name={playerName.trim() || playerProfile.name}
                        avatarUrl={playerProfile.avatarUrl}
                        avatarColor={playerProfile.avatarColor}
                        platform={playerProfile.platform}
                        size="sm"
                        dotBorderClass="ring-indigo-950"
                      />
                    )}
                    <input
                      value={playerName}
                      onChange={(e) => onChangePlayerName(e.target.value)}
                      placeholder="نام نمایشی شما"
                      className="px-4 py-3 rounded-2xl bg-slate-950/60 border border-white/15 text-sm font-medium focus:outline-none focus:border-amber-300/60 sm:w-44 flex-1"
                    />
                  </div>
                  <button
                    onClick={startQuickMatch}
                    className="px-6 py-3 rounded-2xl bg-gradient-to-l from-amber-300 via-amber-400 to-orange-400 text-slate-950 font-black text-sm inline-flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.985] transition-all shadow-[0_12px_28px_rgba(251,191,36,0.3)] whitespace-nowrap"
                  >
                    <Shuffle className="w-4 h-4" />
                    <span>شروع رقابت سریع</span>
                  </button>
                </div>
              </div>
            </section>

            {/* Visual Category Chips Strip */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h4 className="text-xs font-bold text-white/80">انتخاب موضوع مسابقه</h4>
                <div className="flex items-center gap-2 text-[11px] font-num">
                  <select
                    value={questionCount}
                    onChange={(e) => setQuestionCount(Number(e.target.value))}
                    className="px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/10 text-white/90 focus:outline-none"
                  >
                    <option value={5} className="bg-slate-900">۵ سوال</option>
                    <option value={10} className="bg-slate-900">۱۰ سوال</option>
                    <option value={15} className="bg-slate-900">۱۵ سوال</option>
                  </select>
                  <select
                    value={timePerQuestion}
                    onChange={(e) => setTimePerQuestion(Number(e.target.value))}
                    className="px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/10 text-white/90 focus:outline-none"
                  >
                    <option value={10} className="bg-slate-900">۱۰ ثانیه</option>
                    <option value={15} className="bg-slate-900">۱۵ ثانیه</option>
                    <option value={20} className="bg-slate-900">۲۰ ثانیه</option>
                    <option value={30} className="bg-slate-900">۳۰ ثانیه</option>
                  </select>
                </div>
              </div>
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                <button
                  onClick={() => {
                    playTap();
                    setSelectedCat('random');
                  }}
                  className={`px-4 py-2.5 rounded-2xl text-xs font-bold whitespace-nowrap shrink-0 border transition-all ${
                    selectedCat === 'random'
                      ? 'bg-gradient-to-l from-fuchsia-500 to-indigo-500 text-white border-fuchsia-300/60 shadow-[0_8px_22px_rgba(192,38,211,0.3)]'
                      : 'bg-white/[0.05] text-white/75 border-white/10 hover:bg-white/[0.1]'
                  }`}
                >
                  ترکیبی تصادفی ({totalQuestions})
                </button>
                {categories.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => {
                      playTap();
                      setSelectedCat(c.id);
                    }}
                    className={`px-4 py-2.5 rounded-2xl text-xs font-bold whitespace-nowrap shrink-0 border transition-all ${
                      selectedCat === c.id
                        ? 'bg-gradient-to-l from-fuchsia-500 to-indigo-500 text-white border-fuchsia-300/60 shadow-[0_8px_22px_rgba(192,38,211,0.3)]'
                        : 'bg-white/[0.05] text-white/75 border-white/10 hover:bg-white/[0.1]'
                    }`}
                  >
                    {c.name} <span className="opacity-70 font-num">({counts[c.id] || 0})</span>
                  </button>
                ))}
              </div>
            </section>

            {/* Distinct 3-Column Studio Action Deck */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
              {/* Create Group Show */}
              <section className="rounded-[26px] bg-white/[0.045] border border-white/10 p-5 flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <h3 className="text-sm font-extrabold flex items-center gap-2 text-indigo-200">
                    <Plus className="w-4 h-4 text-fuchsia-400" />
                    <span>ساخت اتاق گروهی</span>
                  </h3>
                  <p className="text-[11px] text-white/55">دوستانتان را با کد اختصاصی دعوت کنید.</p>
                </div>
                <div className="space-y-2.5">
                  <input
                    value={roomTitle}
                    onChange={(e) => setRoomTitle(e.target.value)}
                    placeholder="نام اتاق (اختیاری)"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/70 border border-white/10 text-xs focus:outline-none focus:border-fuchsia-400/50"
                  />
                  <button
                    onClick={() => {
                      playTap();
                      send({
                        type: 'quiz:create',
                        name: playerName,
                        profile: playerProfile ? { ...playerProfile, name: playerName.trim() || playerProfile.name } : undefined,
                        title: roomTitle.trim() || undefined,
                        categoryId: selectedCat,
                        questionCount,
                        timePerQuestion,
                      });
                    }}
                    className="w-full py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>ایجاد اتاق مسابقه</span>
                  </button>
                </div>
              </section>

              {/* Join by Room Code */}
              <section className="rounded-[26px] bg-white/[0.045] border border-white/10 p-5 flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <h3 className="text-sm font-extrabold text-amber-200">ورود با کد دعوت</h3>
                  <p className="text-[11px] text-white/55">کد ۴ تا ۶ حرفی اتاق دوستان را وارد کنید.</p>
                </div>
                <div className="space-y-2.5">
                  <input
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    maxLength={6}
                    dir="ltr"
                    placeholder="QUIZ"
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-950/70 border border-white/10 font-mono-num text-center tracking-[0.3em] uppercase text-sm focus:outline-none focus:border-amber-300/60"
                  />
                  <button
                    onClick={() =>
                      send({
                        type: 'quiz:join',
                        code: joinCode,
                        name: playerName,
                        profile: playerProfile ? { ...playerProfile, name: playerName.trim() || playerProfile.name } : undefined,
                      })
                    }
                    className="w-full py-2.5 rounded-xl bg-white text-slate-950 font-bold text-xs hover:bg-white/90 transition-all active:scale-[0.98]"
                  >
                    ورود به استودیو
                  </button>
                </div>
              </section>

              {/* Live Public Rooms */}
              <section className="rounded-[26px] bg-white/[0.045] border border-white/10 p-5 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold flex items-center gap-1.5 text-sky-200">
                    <Users className="w-4 h-4 text-sky-400" />
                    <span>اتاق‌های زنده ({rooms.length})</span>
                  </h3>
                </div>
                {rooms.length === 0 ? (
                  <p className="text-[11px] text-white/45 py-4 text-center leading-relaxed my-auto">
                    در حال حاضر اتاقی باز نیست. دکمه رقابت سریع بالا را بزنید یا اتاق بسازید!
                  </p>
                ) : (
                  <div className="space-y-2 max-h-36 overflow-y-auto no-scrollbar">
                    {rooms.map((r) => (
                      <div key={r.code} className="p-2.5 rounded-xl bg-slate-950/70 border border-white/10 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-xs truncate">{r.title}</div>
                          <div className="text-[10px] text-white/50 font-num">
                            {r.code} · {r.playerCount} نفر · {r.questionCount} سوال
                          </div>
                        </div>
                        <button
                          onClick={() =>
                            send({
                              type: 'quiz:join',
                              code: r.code,
                              name: playerName,
                              profile: playerProfile ? { ...playerProfile, name: playerName.trim() || playerProfile.name } : undefined,
                            })
                          }
                          className="px-3 py-1.5 rounded-lg bg-fuchsia-500 hover:bg-fuchsia-400 text-[11px] font-bold shrink-0"
                        >
                          ورود
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Add Category */}
            <form onSubmit={handleCreateCategory} className="rounded-3xl bg-white/[0.06] border border-white/10 p-5 space-y-3">
              <h3 className="text-base font-bold flex items-center gap-2">
                <FolderPlus className="w-5 h-5 text-sky-400" />
                <span>افزودن دسته‌بندی جدید</span>
              </h3>
              <input
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="نام دسته‌بندی (مثلاً تکنولوژی روز)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-white/10 text-sm"
              />
              <input
                value={newCatDesc}
                onChange={(e) => setNewCatDesc(e.target.value)}
                placeholder="توضیح کوتاه (اختیاری)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-white/10 text-sm"
              />
              <button type="submit" className="px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-sm">
                ثبت دسته‌بندی
              </button>
            </form>

            {/* Add Question */}
            <form onSubmit={handleCreateQuestion} className="rounded-3xl bg-white/[0.06] border border-white/10 p-5 space-y-3">
              <h3 className="text-base font-bold flex items-center gap-2">
                <Plus className="w-5 h-5 text-amber-400" />
                <span>افزودن سوال جدید</span>
              </h3>
              <select
                value={newQCat}
                onChange={(e) => setNewQCat(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-900 border border-white/10 text-sm"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <textarea
                value={newQText}
                onChange={(e) => setNewQText(e.target.value)}
                rows={2}
                placeholder="متن سوال..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-white/10 text-sm"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {newQOpts.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="correctOpt"
                      checked={newQCorrect === idx}
                      onChange={() => setNewQCorrect(idx)}
                      aria-label={`گزینه ${idx + 1} صحیح است`}
                      className="accent-emerald-400"
                    />
                    <input
                      value={opt}
                      onChange={(e) =>
                        setNewQOpts((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                      }
                      placeholder={`گزینه ${idx + 1}`}
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-xs"
                    />
                  </div>
                ))}
              </div>
              <button type="submit" className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm">
                افزودن سوال به بانک
              </button>
              {bankNotice && <div className="text-xs text-emerald-300">{bankNotice}</div>}
            </form>
          </div>
        )}
      </div>

      {/* Studio Matchmaking Radar Overlay */}
      {searching && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xl flex items-center justify-center p-4 animate-calm-fade">
          <div className="w-full max-w-sm rounded-[32px] bg-[radial-gradient(ellipse_at_top,_rgba(217,70,239,0.22),_transparent_60%),#121226] border border-fuchsia-300/25 p-7 text-center space-y-5 shadow-[0_30px_80px_rgba(0,0,0,0.65)]">
            <div className="relative w-28 h-28 mx-auto flex items-center justify-center">
              <span className="absolute inset-0 rounded-full border border-fuchsia-400/35 animate-ping" />
              <span className="absolute inset-3 rounded-full border border-amber-300/35 animate-pulse" />
              <PlatformAvatar
                name={playerName.trim() || playerProfile?.name || 'بازیکن'}
                avatarUrl={playerProfile?.avatarUrl}
                avatarColor={playerProfile?.avatarColor || '#8b5cf6'}
                platform={playerProfile?.platform || 'eitaa'}
                size="lg"
                dotBorderClass="ring-[#121226]"
              />
            </div>

            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-300/30 text-[11px] font-semibold text-amber-200">
                <Radar className="w-3.5 h-3.5 animate-pulse" />
                <span>اتصال به استودیو مسابقه</span>
              </div>
              <h3 className="text-base font-black">{searchMessages[searchSec % searchMessages.length]}</h3>
              <p className="text-xs text-white/55 font-mono-num tabular-nums">
                {String(Math.floor(searchSec / 60)).padStart(2, '0')}:{String(searchSec % 60).padStart(2, '0')} · {questionCount} سوال · {timePerQuestion} ثانیه
              </p>
            </div>

            <button
              onClick={cancelQuickMatch}
              className="w-full py-2.5 rounded-2xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white/90 transition-colors"
            >
              لغو جستجو
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
