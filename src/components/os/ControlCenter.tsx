import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Settings,
  SkipForward,
  Sun,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import type { MusicTrack } from '../../utils/musicEngine';
import type { ThemeMode } from '../../types/os';

interface ControlCenterProps {
  open: boolean;
  onClose: () => void;
  themeMode: ThemeMode;
  onChangeTheme: (mode: ThemeMode) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  brightness: number;
  onChangeBrightness: (v: number) => void;
  musicVolume: number;
  onChangeMusicVolume: (v: number) => void;
  track: MusicTrack;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onNextTrack: () => void;
  onOpenSettings: () => void;
  onLockScreen?: () => void;
  inEitaa: boolean;
}

export function ControlCenter({
  open,
  onClose,
  themeMode,
  onChangeTheme,
  soundEnabled,
  onToggleSound,
  brightness,
  onChangeBrightness,
  musicVolume,
  onChangeMusicVolume,
  track,
  isPlaying,
  onTogglePlay,
  onNextTrack,
  onOpenSettings,
  onLockScreen,
  inEitaa,
}: ControlCenterProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setIsFullscreen(Boolean(document.fullscreenElement));
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, [open]);

  if (!open) return null;

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.();
      } else {
        await document.exitFullscreen?.();
      }
    } catch {
      // ignore if blocked by iframe/browser policy
    }
  };

  const brightnessPct = Math.round(((brightness - 50) / 50) * 100);
  const volumePct = Math.round(musicVolume * 100);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/28 backdrop-blur-sm flex items-start justify-end p-4 pt-14 sm:p-6 sm:pt-16"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="مرکز کنترل"
        className="w-full max-w-[332px] rounded-[28px] glass-surface liquid-specular text-slate-900 dark:text-white border border-white/30 shadow-2xl p-4 space-y-4 animate-os-window"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative z-10 flex items-center justify-between px-1">
          <span className="text-sm font-bold glass-text">مرکز کنترل</span>
          <button
            onClick={onClose}
            aria-label="بستن مرکز کنترل"
            title="بستن (Esc)"
            className="p-1.5 rounded-full hover:bg-black/10 dark:hover:bg-white/15 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Distinct one-tap quick toggles */}
        <div className="relative z-10 grid grid-cols-3 gap-2.5">
          <button
            onClick={onToggleSound}
            aria-pressed={soundEnabled}
            className={`rounded-2xl p-3 flex flex-col items-center gap-1.5 text-xs font-medium transition-all active:scale-95 ${
              soundEnabled
                ? 'bg-sky-500/85 text-white ring-1 ring-white/35 shadow-md'
                : 'bg-black/10 dark:bg-white/10 text-slate-800 dark:text-slate-100'
            }`}
          >
            {soundEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
            <span>{soundEnabled ? 'صدای سیستم' : 'بی‌صدا'}</span>
          </button>

          <button
            onClick={toggleFullscreen}
            aria-pressed={isFullscreen}
            className={`rounded-2xl p-3 flex flex-col items-center gap-1.5 text-xs font-medium transition-all active:scale-95 ${
              isFullscreen
                ? 'bg-indigo-500/85 text-white ring-1 ring-white/35 shadow-md'
                : 'bg-black/10 dark:bg-white/10 text-slate-800 dark:text-slate-100 hover:bg-white/18'
            }`}
          >
            {isFullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
            <span>{isFullscreen ? 'عادی' : 'تمام‌صفحه'}</span>
          </button>

          <div className="rounded-2xl p-3 flex flex-col items-center gap-1.5 text-xs font-medium bg-emerald-500/80 text-white ring-1 ring-white/25">
            <Wifi className="w-5 h-5" />
            <span>{inEitaa ? 'ایتا' : 'آنلاین'}</span>
          </div>
        </div>

        {/* Theme switcher segmented control */}
        <div
          role="radiogroup"
          aria-label="پوسته سیستم‌عامل"
          className="relative z-10 grid grid-cols-3 gap-1 p-1 rounded-2xl bg-black/15 dark:bg-white/10 text-[11px] font-medium"
        >
          {(['glass', 'dark', 'light'] as ThemeMode[]).map((m) => (
            <button
              key={m}
              role="radio"
              aria-checked={themeMode === m}
              onClick={() => onChangeTheme(m)}
              className={`py-1.5 rounded-xl transition-all ${
                themeMode === m ? 'bg-white text-slate-950 font-bold shadow-sm' : 'opacity-80 hover:opacity-100'
              }`}
            >
              {m === 'glass' ? 'شیشه‌ای' : m === 'dark' ? 'تیره' : 'روشن'}
            </button>
          ))}
        </div>

        {/* Mini Music Module */}
        <div className="relative z-10 rounded-2xl bg-black/12 dark:bg-white/10 border border-white/15 p-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              aria-hidden="true"
              className="w-9 h-9 rounded-xl shrink-0 ring-1 ring-white/20 shadow-inner"
              style={{ background: `linear-gradient(135deg, ${track.accent}, #0f172a)` }}
            />
            <div className="min-w-0">
              <div className="text-sm font-semibold truncate">{track.title}</div>
              <div className="text-[11px] opacity-70 truncate">{track.artist}</div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0" dir="ltr">
            <button
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'توقف موسیقی' : 'پخش موسیقی'}
              className="w-9 h-9 rounded-full bg-white text-slate-950 flex items-center justify-center shadow-sm active:scale-95 transition-transform"
            >
              {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
            </button>
            <button
              onClick={onNextTrack}
              aria-label="آهنگ بعدی"
              className="w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center transition-colors"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tactile iOS Sliders */}
        <div className="relative z-10 space-y-3.5 px-1">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Sun className="w-3.5 h-3.5 text-amber-300" />
                روشنایی صفحه
              </span>
              <span className="font-num opacity-80">{brightness}%</span>
            </div>
            <input
              type="range"
              min={50}
              max={100}
              value={brightness}
              onChange={(e) => onChangeBrightness(Number(e.target.value))}
              aria-label="تنظیم روشنایی"
              className="ios-slider w-full"
              style={{
                background: `linear-gradient(to left, #38bdf8 ${brightnessPct}%, rgba(255,255,255,0.22) ${brightnessPct}%)`,
              }}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Volume2 className="w-3.5 h-3.5 text-rose-300" />
                صدای موزیک
              </span>
              <span className="font-num opacity-80">{volumePct}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={musicVolume}
              onChange={(e) => onChangeMusicVolume(Number(e.target.value))}
              aria-label="تنظیم صدای موزیک"
              className="ios-slider w-full"
              style={{
                background: `linear-gradient(to left, #fb7185 ${volumePct}%, rgba(255,255,255,0.22) ${volumePct}%)`,
              }}
            />
          </div>
        </div>

        {/* Quick shortcuts: Lock Screen & full Settings */}
        <div className="relative z-10 grid grid-cols-1 gap-2">
          {onLockScreen && (
            <button
              onClick={() => {
                onClose();
                onLockScreen();
              }}
              className="w-full rounded-2xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/30 px-3.5 py-2.5 text-xs font-semibold flex items-center justify-between transition-colors active:scale-[0.99]"
            >
              <span className="inline-flex items-center gap-2">
                <Lock className="w-4 h-4 text-sky-300" />
                قفل کردن صفحه
              </span>
              <ChevronLeft className="w-4 h-4 opacity-70" />
            </button>
          )}
          <button
            onClick={() => {
              onClose();
              onOpenSettings();
            }}
            className="w-full rounded-2xl bg-white/10 hover:bg-white/18 border border-white/15 px-3.5 py-2.5 text-xs font-medium flex items-center justify-between transition-colors active:scale-[0.99]"
          >
            <span className="inline-flex items-center gap-2">
              <Settings className="w-4 h-4 opacity-85" />
              تنظیمات کامل سیستم‌عامل
            </span>
            <ChevronLeft className="w-4 h-4 opacity-70" />
          </button>
        </div>
      </div>
    </div>
  );
}
