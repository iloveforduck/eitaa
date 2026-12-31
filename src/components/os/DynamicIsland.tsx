import { memo, useEffect } from 'react';
import {
  Mic,
  Pause,
  Play,
  RotateCcw,
  Search,
  Settings,
  SkipForward,
  SlidersHorizontal,
  Timer,
} from 'lucide-react';
import type { MusicTrack } from '../../utils/musicEngine';

interface DynamicIslandProps {
  expanded: boolean;
  onToggleExpand: () => void;
  onCloseExpand: () => void;
  appOpen: boolean;
  clockStr: string;
  // Music
  currentTrack: MusicTrack;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onNextTrack: () => void;
  // Timer
  timerRemaining: number;
  timerTotal: number;
  timerRunning: boolean;
  onToggleTimer: () => void;
  onResetTimer: () => void;
  onOpenClock: () => void;
  // Spy Voice
  spyVoice: { active: boolean; code?: string };
  onOpenSpy: () => void;
  // Quick Actions
  onOpenSearch: () => void;
  onOpenControl: () => void;
  onOpenSettings?: () => void;
}

function formatSec(sec: number): string {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export const DynamicIsland = memo(function DynamicIsland({
  expanded,
  onToggleExpand,
  onCloseExpand,
  appOpen,
  clockStr,
  currentTrack,
  isPlaying,
  onTogglePlay,
  onNextTrack,
  timerRemaining,
  timerTotal,
  timerRunning,
  onToggleTimer,
  onResetTimer,
  onOpenClock,
  spyVoice,
  onOpenSpy,
  onOpenSearch,
  onOpenControl,
  onOpenSettings,
}: DynamicIslandProps) {
  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseExpand();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded, onCloseExpand]);

  const hasTimer = timerRunning || timerRemaining > 0;
  const hasLiveActivity = spyVoice.active || isPlaying || hasTimer;
  const hiddenBehindApp = appOpen && !hasLiveActivity && !expanded;
  const timerPct = timerTotal > 0 ? Math.max(0, Math.min(100, (timerRemaining / timerTotal) * 100)) : 0;

  return (
    <>
      {/* Quiet click-away scrim when Island is expanded */}
      {expanded && (
        <div
          aria-hidden="true"
          onClick={onCloseExpand}
          className="fixed inset-0 z-40 bg-black/25 backdrop-blur-[2px] transition-opacity"
        />
      )}

      {/* Floating Dynamic Island — NO flat header bar behind it */}
      <div
        className={`fixed left-1/2 -translate-x-1/2 top-2.5 sm:top-3 z-50 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          hiddenBehindApp ? 'opacity-0 -translate-y-6 pointer-events-none scale-90' : 'opacity-100 translate-y-0 scale-100'
        }`}
      >
        <div
          role="button"
          tabIndex={0}
          aria-label="داینامیک آیلند"
          aria-expanded={expanded}
          onClick={onToggleExpand}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onToggleExpand();
            }
          }}
          className={`relative bg-black/94 backdrop-blur-2xl text-white border border-white/15 shadow-[0_14px_40px_rgba(0,0,0,0.58),0_0_0_0.5px_rgba(255,255,255,0.1),inset_0_1px_0_rgba(255,255,255,0.2)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] overflow-hidden cursor-pointer select-none ${
            expanded
              ? 'w-[min(344px,calc(100vw-24px))] rounded-[30px] p-4'
              : hasLiveActivity
                ? 'h-[36px] min-w-[164px] max-w-[238px] rounded-full px-3.5 hover:scale-[1.03] active:scale-[0.97]'
                : 'h-[34px] w-[128px] rounded-full px-3 hover:w-[138px] hover:scale-[1.02] active:scale-[0.97]'
          }`}
        >
          {/* Specular top glint inside obsidian pill */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent"
          />

          {!expanded ? (
            <div className="h-full w-full flex items-center justify-between gap-2.5">
              {spyVoice.active ? (
                <>
                  <div className="flex items-center gap-1.5 text-emerald-400 text-[11px] font-bold">
                    <Mic className="w-3.5 h-3.5 shrink-0" />
                    <span>ویس زنده</span>
                  </div>
                  <span className="text-[11px] font-mono-num text-white/85">{spyVoice.code || 'اتاق'}</span>
                </>
              ) : hasTimer ? (
                <>
                  <div className="flex items-center gap-1.5 text-amber-400">
                    <Timer className="w-3.5 h-3.5 shrink-0" />
                    <span className="text-[11px] font-medium">{timerRunning ? 'تایمر' : 'توقف'}</span>
                  </div>
                  <span className="text-xs font-bold font-mono-num text-amber-300">{formatSec(timerRemaining)}</span>
                </>
              ) : isPlaying ? (
                <>
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-4 h-4 rounded-full shrink-0 shadow-inner ring-1 ring-white/25"
                      style={{ background: currentTrack.accent }}
                    />
                    <span className="text-[11px] font-medium truncate text-white/95">{currentTrack.title}</span>
                  </div>
                  <div className="flex items-end gap-0.5 h-3 shrink-0">
                    <span className="w-0.5 h-full bg-amber-400 rounded-full animate-eq-bar" />
                    <span className="w-0.5 h-full bg-amber-400 rounded-full animate-eq-bar" style={{ animationDelay: '0.22s' }} />
                    <span className="w-0.5 h-full bg-amber-400 rounded-full animate-eq-bar" style={{ animationDelay: '0.44s' }} />
                  </div>
                </>
              ) : (
                <>
                  {/* TrueDepth optical lens accent */}
                  <span
                    aria-hidden="true"
                    className="w-3 h-3 rounded-full bg-slate-900 ring-1 ring-white/10 shadow-[inset_0_0_4px_rgba(56,189,248,0.55)] shrink-0"
                  />
                  <span className="text-[11px] font-semibold font-num text-white/85 tracking-tight">{clockStr}</span>
                </>
              )}
            </div>
          ) : (
            <div className="space-y-3.5">
              {/* Primary Live Context Card inside Island */}
              {spyVoice.active ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/35 flex items-center justify-center shrink-0">
                      <Mic className="w-5 h-5 text-emerald-300" />
                    </div>
                    <div className="min-w-0 text-right">
                      <div className="text-sm font-bold truncate">ویس اتاق {spyVoice.code || ''}</div>
                      <div className="text-[11px] text-emerald-300/90">میکروفون متصل و فعال</div>
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseExpand();
                      onOpenSpy();
                    }}
                    className="px-3.5 py-2 rounded-full bg-emerald-400 text-slate-950 text-xs font-bold shrink-0 hover:bg-emerald-300 transition-colors"
                  >
                    بازگشت
                  </button>
                </div>
              ) : hasTimer ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-400/35 flex items-center justify-center shrink-0">
                        <Timer className="w-5 h-5 text-amber-300" />
                      </div>
                      <div className="text-right">
                        <div className="text-xl font-extrabold font-mono-num text-amber-300 leading-none">
                          {formatSec(timerRemaining)}
                        </div>
                        <div className="text-[11px] text-white/60 mt-1">
                          {timerRunning ? 'در حال شمارش معکوس' : 'متوقف شده'}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={onToggleTimer}
                        className="px-3 py-1.5 rounded-full bg-amber-400 text-slate-950 text-xs font-bold hover:bg-amber-300 transition-colors"
                      >
                        {timerRunning ? 'توقف' : 'ادامه'}
                      </button>
                      <button
                        onClick={onResetTimer}
                        aria-label="بازنشانی تایمر"
                        className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-400 transition-all duration-700"
                      style={{ width: `${timerPct}%` }}
                    />
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-11 h-11 rounded-2xl shrink-0 shadow-lg ring-1 ring-white/20 flex items-center justify-center"
                      style={{ background: `linear-gradient(135deg, ${currentTrack.accent}, #0f172a)` }}
                    >
                      <div className="flex items-end gap-0.5 h-4">
                        <span className={`w-1 rounded-full bg-white/90 ${isPlaying ? 'h-full animate-eq-bar' : 'h-1.5'}`} />
                        <span
                          className={`w-1 rounded-full bg-white/90 ${isPlaying ? 'h-full animate-eq-bar' : 'h-3'}`}
                          style={{ animationDelay: '0.2s' }}
                        />
                        <span
                          className={`w-1 rounded-full bg-white/90 ${isPlaying ? 'h-full animate-eq-bar' : 'h-2'}`}
                          style={{ animationDelay: '0.4s' }}
                        />
                      </div>
                    </div>
                    <div className="min-w-0 text-right">
                      <div className="text-sm font-bold truncate">{currentTrack.title}</div>
                      <div className="text-[11px] text-white/60 truncate">{currentTrack.artist}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0" dir="ltr" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={onTogglePlay}
                      aria-label={isPlaying ? 'توقف موسیقی' : 'پخش موسیقی'}
                      className="w-9 h-9 rounded-full bg-white text-slate-950 flex items-center justify-center hover:scale-105 active:scale-95 transition-transform"
                    >
                      {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
                    </button>
                    <button
                      onClick={onNextTrack}
                      aria-label="آهنگ بعدی"
                      className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* Quick Actions Strip inside Expanded Island */}
              <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-white/10" onClick={(e) => e.stopPropagation()}>
                <button
                  onClick={() => {
                    onCloseExpand();
                    onOpenSettings?.();
                  }}
                  className="py-2 rounded-2xl bg-white/8 hover:bg-white/15 text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Settings className="w-3.5 h-3.5 text-sky-300" />
                  <span>تنظیمات</span>
                </button>
                <button
                  onClick={() => {
                    onCloseExpand();
                    onOpenSearch();
                  }}
                  className="py-2 rounded-2xl bg-white/8 hover:bg-white/15 text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Search className="w-3.5 h-3.5 text-white/80" />
                  <span>جستجو</span>
                </button>
                <button
                  onClick={() => {
                    onCloseExpand();
                    if (hasTimer) onOpenClock();
                    else onOpenControl();
                  }}
                  className="py-2 rounded-2xl bg-white/8 hover:bg-white/15 text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors"
                >
                  {hasTimer ? (
                    <>
                      <Timer className="w-3.5 h-3.5 text-amber-300" />
                      <span>ساعت</span>
                    </>
                  ) : (
                    <>
                      <SlidersHorizontal className="w-3.5 h-3.5 text-white/80" />
                      <span>کنترل</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
});
