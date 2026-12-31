import { useEffect, useState } from 'react';
import { ChevronUp, Delete, Lock, Unlock, RefreshCw } from 'lucide-react';
import { GENERATED_ASSETS } from '../../data/assets';
import type { AppUpdateNotice, WallpaperId } from '../../types/os';
import type { UserProfile } from '../../types/profile';
import { getEffectiveAvatarUrl } from '../../utils/profileStore';
import { triggerHaptic } from '../../utils/eitaa';
import { verifyPasscode } from '../../utils/passcodeStore';
import { PlatformAvatar } from './PlatformAvatar';

interface LockScreenProps {
  wallpaper: WallpaperId;
  now: Date;
  profile: UserProfile;
  passcodeEnabled: boolean;
  passcodeLength: 4 | 6;
  updateNotice?: AppUpdateNotice | null;
  onUnlock: () => void;
}

const KEYPAD_ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['', '0', 'del'],
];

const CLOCK_FMT = new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit' });
const DATE_FMT = new Intl.DateTimeFormat('fa-IR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

export function LockScreen({
  wallpaper,
  now,
  profile,
  passcodeEnabled,
  passcodeLength,
  updateNotice,
  onUnlock,
}: LockScreenProps) {
  const [showPad, setShowPad] = useState(false);
  const [pin, setPin] = useState('');
  const [errorShake, setErrorShake] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [touchStartY, setTouchStartY] = useState<number | null>(null);

  const wallpaperStyle: React.CSSProperties =
    wallpaper === 'ocean'
      ? { background: 'radial-gradient(circle at 20% 20%, #0ea5e9 0%, #0f172a 55%, #020617 100%)' }
      : wallpaper === 'desert'
        ? { background: 'linear-gradient(155deg, #1e293b 0%, #475569 40%, #b45309 100%)' }
        : wallpaper === 'graphite'
          ? { background: 'linear-gradient(145deg, #334155 0%, #0f172a 60%, #020617 100%)' }
          : {};

  const completeUnlock = () => {
    setUnlocking(true);
    triggerHaptic('medium');
    window.setTimeout(() => onUnlock(), 240);
  };

  const handleOpenUnlock = () => {
    triggerHaptic('light');
    if (!passcodeEnabled) {
      completeUnlock();
    } else {
      setShowPad(true);
    }
  };

  useEffect(() => {
    if (!passcodeEnabled || pin.length !== passcodeLength) return;
    let cancelled = false;
    verifyPasscode(pin).then((ok) => {
      if (cancelled) return;
      if (ok) {
        completeUnlock();
      } else {
        triggerHaptic('warning');
        setErrorShake(true);
        window.setTimeout(() => {
          setErrorShake(false);
          setPin('');
        }, 420);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [pin, passcodeEnabled, passcodeLength]);

  useEffect(() => {
    if (!showPad) return;
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) {
        setPin((prev) => (prev.length < passcodeLength ? prev + e.key : prev));
      } else if (e.key === 'Backspace') {
        setPin((prev) => prev.slice(0, -1));
      } else if (e.key === 'Escape') {
        setShowPad(false);
        setPin('');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showPad, passcodeLength]);

  const avatarUrl = getEffectiveAvatarUrl(profile);

  return (
    <div
      className={`fixed inset-0 z-[100] overflow-hidden select-none text-white transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        unlocking ? 'opacity-0 scale-[1.06] pointer-events-none' : 'opacity-100 scale-100'
      }`}
      onTouchStart={(e) => setTouchStartY(e.touches[0]?.clientY ?? null)}
      onTouchEnd={(e) => {
        if (touchStartY === null) return;
        const endY = e.changedTouches[0]?.clientY ?? touchStartY;
        if (touchStartY - endY > 55) handleOpenUnlock();
        setTouchStartY(null);
      }}
      role="dialog"
      aria-label="صفحه قفل"
    >
      {/* Matching Static Wallpaper */}
      <div className="absolute inset-0" style={wallpaperStyle}>
        {wallpaper === 'glass' && (
          <img
            src={GENERATED_ASSETS.wallpaperGlass}
            alt=""
            aria-hidden="true"
            decoding="sync"
            className="w-full h-full object-cover object-center"
          />
        )}
        {wallpaper === 'dusk' && (
          <img
            src={GENERATED_ASSETS.wallpaperDusk}
            alt=""
            aria-hidden="true"
            decoding="sync"
            className="w-full h-full object-cover object-center"
          />
        )}
        <div
          className={`absolute inset-0 transition-all duration-300 ${
            showPad ? 'bg-slate-950/62 backdrop-blur-2xl' : 'bg-gradient-to-b from-slate-950/40 via-slate-950/20 to-slate-950/65'
          }`}
        />
      </div>

      {/* Main Content */}
      <div className="relative z-10 h-full w-full flex flex-col items-center justify-between px-6 py-10 sm:py-12 safe-pt safe-pb">
        {/* Top Lock Indicator + Clock */}
        <div className={`flex flex-col items-center text-center transition-all duration-300 ${showPad ? 'scale-90 -translate-y-2' : ''}`}>
          <div className="w-9 h-9 rounded-full bg-white/12 backdrop-blur-md border border-white/20 flex items-center justify-center mb-3">
            {unlocking ? <Unlock className="w-4 h-4 text-emerald-300" /> : <Lock className="w-4 h-4 text-white/90" />}
          </div>
          <div className="text-sm sm:text-base font-semibold text-white/90 drop-shadow">
            {DATE_FMT.format(now)}
          </div>
          <div
            dir="ltr"
            className="text-[72px] sm:text-[98px] leading-none font-extrabold tracking-[-0.03em] font-num mt-1.5 drop-shadow-[0_6px_30px_rgba(0,0,0,0.48)]"
          >
            {CLOCK_FMT.format(now)}
          </div>
        </div>

        {/* Center: Either Passcode Keypad OR Profile + Notifications */}
        {!showPad ? (
          <div className="w-full max-w-sm space-y-3 my-auto pt-8">
            <div className="rounded-3xl bg-slate-950/42 backdrop-blur-2xl border border-white/22 px-4 py-3.5 flex items-center gap-3 shadow-[0_20px_50px_rgba(0,0,0,0.35)]">
              <PlatformAvatar
                name={profile.displayName}
                avatarUrl={avatarUrl}
                avatarColor={profile.avatarColor}
                platform={profile.primaryPlatform}
                size="md"
                dotBorderClass="ring-slate-950"
              />
              <div className="min-w-0 text-right flex-1">
                <div className="text-sm font-bold text-white truncate">{profile.displayName}</div>
                <div className="text-[11px] text-white/75 truncate">
                  {profile.handle ? (profile.handle.startsWith('@') ? profile.handle : `@${profile.handle}`) : 'خوش آمدید'} · {profile.city || 'آنلاین'}
                </div>
              </div>
              <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-white/15 border border-white/15 text-white shrink-0">
                {passcodeEnabled ? 'قفل با رمز' : 'آماده باز شدن'}
              </span>
            </div>

            {updateNotice && (
              <div className="rounded-3xl bg-sky-500/20 backdrop-blur-xl border border-sky-300/35 px-4 py-3 flex items-start gap-3 shadow-xl text-right">
                <span className="w-8 h-8 rounded-2xl bg-sky-400/25 flex items-center justify-center shrink-0 mt-0.5">
                  <RefreshCw className="w-4 h-4 text-sky-200" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-white">{updateNotice.title}</div>
                  <div className="text-[11px] text-sky-100/85 line-clamp-2 mt-0.5">
                    نسخه {updateNotice.version} · {updateNotice.changelog}
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="w-full max-w-[290px] flex flex-col items-center gap-5 my-auto animate-calm-fade">
            <div className="text-center space-y-2">
              <div className="text-sm font-bold text-white/95">
                {errorShake ? 'رمز اشتباه است، دوباره تلاش کنید' : 'رمز عبور را وارد کنید'}
              </div>
              <div
                className={`flex items-center justify-center gap-3.5 ${
                  errorShake ? 'animate-[os-jiggle_120ms_ease-in-out_3]' : ''
                }`}
                dir="ltr"
              >
                {Array.from({ length: passcodeLength }).map((_, idx) => {
                  const filled = idx < pin.length;
                  return (
                    <span
                      key={idx}
                      className={`w-3.5 h-3.5 rounded-full border transition-all duration-150 ${
                        filled
                          ? errorShake
                            ? 'bg-rose-400 border-rose-300 scale-110'
                            : 'bg-white border-white scale-110 shadow-[0_0_12px_rgba(255,255,255,0.6)]'
                          : 'border-white/55 bg-white/10'
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            <div className="w-full grid grid-cols-3 gap-3.5" dir="ltr">
              {KEYPAD_ROWS.flat().map((key, i) => {
                if (!key) return <div key={`empty-${i}`} />;
                if (key === 'del') {
                  return (
                    <button
                      key="del"
                      type="button"
                      onClick={() => {
                        triggerHaptic('light');
                        setPin((prev) => prev.slice(0, -1));
                      }}
                      aria-label="حذف رقم"
                      className="h-[68px] w-[68px] mx-auto rounded-full bg-white/10 hover:bg-white/20 active:scale-92 transition-all flex items-center justify-center text-white"
                    >
                      <Delete className="w-5 h-5" />
                    </button>
                  );
                }
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      setPin((prev) => (prev.length < passcodeLength ? prev + key : prev));
                    }}
                    className="h-[68px] w-[68px] mx-auto rounded-full bg-white/16 hover:bg-white/28 backdrop-blur-md border border-white/15 active:scale-92 transition-all flex items-center justify-center text-2xl font-semibold font-num text-white shadow-lg"
                  >
                    {key}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                setShowPad(false);
                setPin('');
              }}
              className="text-xs font-semibold text-white/80 hover:text-white px-4 py-1.5 rounded-full hover:bg-white/10 transition-colors"
            >
              بازگشت
            </button>
          </div>
        )}

        {/* Bottom Swipe/Tap Unlock Bar */}
        {!showPad && (
          <div className="flex flex-col items-center gap-2.5 w-full">
            <button
              type="button"
              onClick={handleOpenUnlock}
              className="px-5 py-2.5 rounded-full bg-white/16 hover:bg-white/24 backdrop-blur-xl border border-white/25 text-xs font-bold inline-flex items-center gap-1.5 active:scale-95 transition-all shadow-lg"
            >
              <ChevronUp className="w-4 h-4" />
              <span>{passcodeEnabled ? 'باز کردن با رمز' : 'ورود به صفحه اصلی'}</span>
            </button>
            <button
              type="button"
              onClick={handleOpenUnlock}
              aria-label="باز کردن قفل"
              className="w-32 h-1.5 rounded-full bg-white/75 hover:bg-white transition-colors"
            />
          </div>
        )}
      </div>
    </div>
  );
}
