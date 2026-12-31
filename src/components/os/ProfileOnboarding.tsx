import { useMemo, useRef, useState } from 'react';
import { Camera, Check, ChevronLeft, ChevronRight, MapPin, ShieldCheck, Sparkles, User } from 'lucide-react';
import { PLATFORM_META, type MessengerPlatform, type UserProfile } from '../../types/profile';
import {
  AVATAR_GRADIENTS,
  IRAN_CITIES,
  compressAvatarFile,
  detectMessengerContext,
  normalizeHandle,
} from '../../utils/profileStore';
import { PlatformAvatar } from './PlatformAvatar';

interface ProfileOnboardingProps {
  initialProfile: UserProfile;
  onComplete: (profile: UserProfile) => void;
  onSkip: () => void;
}

export function ProfileOnboarding({ initialProfile, onComplete, onSkip }: ProfileOnboardingProps) {
  const detected = useMemo(() => detectMessengerContext(), []);
  const platform: MessengerPlatform = detected.autoDetected
    ? detected.platform
    : initialProfile.primaryPlatform;
  const platformMeta = PLATFORM_META[platform];

  const fileRef = useRef<HTMLInputElement | null>(null);
  const [step, setStep] = useState<1 | 2>(1);
  const [displayName, setDisplayName] = useState(
    initialProfile.displayName === 'کاربر' ? detected.displayName || '' : initialProfile.displayName
  );
  const [handle, setHandle] = useState(initialProfile.handle || detected.handle || '');
  const [age, setAge] = useState(initialProfile.age ? String(initialProfile.age) : '');
  const [city, setCity] = useState(initialProfile.city || 'تهران');
  const [avatarColor, setAvatarColor] = useState(initialProfile.avatarColor || AVATAR_GRADIENTS[0]);
  const [avatarUrl, setAvatarUrl] = useState<string | undefined>(initialProfile.avatarUrl || detected.avatarUrl);
  const [useMessengerAvatar, setUseMessengerAvatar] = useState(
    Boolean(detected.avatarUrl) || initialProfile.useMessengerAvatar
  );
  const [uploadError, setUploadError] = useState('');

  const handleFileChange = async (file?: File) => {
    if (!file) return;
    setUploadError('');
    try {
      const dataUrl = await compressAvatarFile(file, 160);
      setAvatarUrl(dataUrl);
      setUseMessengerAvatar(false);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'خطا در بارگذاری تصویر');
    }
  };

  const handleFinish = () => {
    const parsedAge = Number(age);
    const validAge = Number.isFinite(parsedAge) && parsedAge >= 13 && parsedAge <= 99 ? Math.round(parsedAge) : null;
    const cleanName = displayName.trim() || detected.displayName || 'کاربر';
    const cleanHandle = normalizeHandle(handle);
    const now = Date.now();
    const finalAvatar = useMessengerAvatar ? detected.avatarUrl || avatarUrl : avatarUrl;

    const sessions = (['eitaa', 'telegram', 'bale'] as MessengerPlatform[]).map((p) => {
      const prev = initialProfile.sessions.find((s) => s.platform === p);
      if (p === platform) {
        return {
          platform: p,
          connected: true,
          displayName: cleanName,
          handle: cleanHandle,
          avatarUrl: finalAvatar,
          lastActiveAt: now,
        };
      }
      return (
        prev || {
          platform: p,
          connected: false,
          displayName: '',
          handle: '',
          lastActiveAt: 0,
        }
      );
    });

    onComplete({
      ...initialProfile,
      displayName: cleanName,
      handle: cleanHandle,
      age: validAge,
      city: city.trim() || 'تهران',
      avatarColor,
      avatarUrl: finalAvatar,
      useMessengerAvatar,
      primaryPlatform: platform,
      sessions,
      onboardingCompleted: true,
      updatedAt: now,
    });
  };

  const previewAvatar = useMessengerAvatar ? detected.avatarUrl || avatarUrl : avatarUrl;

  return (
    <div className="fixed inset-0 z-[90] bg-slate-950/60 backdrop-blur-2xl flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-label="ساخت پروفایل واحد"
        className="w-full max-w-[400px] rounded-[34px] bg-slate-900/88 border border-white/20 text-white shadow-[0_32px_90px_rgba(0,0,0,0.6)] p-5 sm:p-6 space-y-5 animate-os-sheet max-h-[92vh] overflow-y-auto no-scrollbar"
      >
        {/* Clean iOS-style Sheet Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-2xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-sky-300" />
            </span>
            <div>
              <h2 className="text-[15px] font-extrabold leading-tight">پروفایل واحد شما</h2>
              <p className="text-[11px] text-white/55">
                {step === 1 ? 'قدم ۱ از ۲ · تصویر پروفایل' : 'قدم ۲ از ۲ · مشخصات پایه'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSkip}
            className="text-xs font-semibold text-white/65 hover:text-white px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] transition-colors"
          >
            بعداً
          </button>
        </div>

        {/* Auto-detected Platform Status Banner (No manual selector!) */}
        <div
          className={`rounded-2xl bg-gradient-to-l ${platformMeta.softBg} border border-white/15 px-3.5 py-2.5 flex items-center justify-between gap-3`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${platformMeta.dotClass} opacity-60`} />
              <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${platformMeta.dotClass}`} />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">
                {detected.sourceLabel}
              </div>
              <div className="text-[10px] text-white/65 truncate">
                {detected.autoDetected
                  ? 'پلتفرم شما به‌صورت خودکار شناسایی شد'
                  : 'با ورود از بله، تلگرام یا ایتا خودکار تشخیص داده می‌شود'}
              </div>
            </div>
          </div>
          <ShieldCheck className="w-4 h-4 text-white/75 shrink-0" />
        </div>

        {step === 1 ? (
          <div className="space-y-5">
            {/* Circular Avatar Preview */}
            <div className="flex flex-col items-center gap-3.5 py-2">
              <PlatformAvatar
                name={displayName || 'کاربر'}
                avatarUrl={previewAvatar}
                avatarColor={avatarColor}
                platform={platform}
                size="xl"
                shape="circle"
                dotBorderClass="ring-slate-900"
              />

              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="px-3.5 py-2 rounded-full bg-white/12 hover:bg-white/20 border border-white/15 text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>آپلود عکس</span>
                </button>
                <button
                  type="button"
                  onClick={() => setUseMessengerAvatar((v) => !v)}
                  className={`px-3.5 py-2 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                    useMessengerAvatar
                      ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                      : 'bg-white/[0.06] border-white/15 text-white/80 hover:bg-white/[0.12]'
                  }`}
                >
                  <User className="w-3.5 h-3.5" />
                  <span>{useMessengerAvatar ? `عکس ${platformMeta.name} فعال` : `عکس ${platformMeta.name}`}</span>
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleFileChange(e.target.files?.[0])}
                />
              </div>

              {uploadError && <div className="text-[11px] text-rose-300">{uploadError}</div>}

              {/* Clean Color Swatch Strip */}
              <div className="flex items-center gap-2.5 pt-1">
                {AVATAR_GRADIENTS.map((c) => {
                  const selected = !previewAvatar && avatarColor === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      aria-label="رنگ آواتار"
                      onClick={() => {
                        setAvatarColor(c);
                        setAvatarUrl(undefined);
                        setUseMessengerAvatar(false);
                      }}
                      className={`w-6 h-6 rounded-full transition-all ${
                        selected ? 'scale-125 ring-2 ring-white ring-offset-2 ring-offset-slate-900' : 'opacity-85 hover:opacity-100 hover:scale-110'
                      }`}
                      style={{ background: c }}
                    />
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setStep(2)}
              className="w-full py-3.5 rounded-2xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-sm inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] shadow-[0_10px_28px_rgba(14,165,233,0.3)]"
            >
              <span>ادامه</span>
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              handleFinish();
            }}
          >
            {/* iOS Inset Grouped Inputs */}
            <div className="rounded-2xl bg-white/[0.06] border border-white/12 divide-y divide-white/10 overflow-hidden">
              <label className="flex items-center gap-3 px-4 py-3">
                <span className="text-xs font-semibold text-white/65 w-16 shrink-0">نام</span>
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={28}
                  autoFocus
                  placeholder="نام نمایشی شما"
                  className="flex-1 min-w-0 bg-transparent text-sm font-medium text-white placeholder:text-white/35 focus:outline-none"
                />
              </label>
              <label className="flex items-center gap-3 px-4 py-3">
                <span className="text-xs font-semibold text-white/65 w-16 shrink-0">آیدی</span>
                <input
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  maxLength={24}
                  dir="ltr"
                  placeholder="@username"
                  className="flex-1 min-w-0 bg-transparent text-sm font-mono-num text-white placeholder:text-white/35 focus:outline-none text-left"
                />
              </label>
              <label className="flex items-center gap-3 px-4 py-3">
                <span className="text-xs font-semibold text-white/65 w-16 shrink-0">سن</span>
                <input
                  type="number"
                  min={13}
                  max={99}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="اختیاری (مثلاً ۲۲)"
                  className="flex-1 min-w-0 bg-transparent text-sm font-num text-white placeholder:text-white/35 focus:outline-none"
                />
              </label>
            </div>

            {/* City Selection */}
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-semibold text-white/75 inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-sky-400" />
                  <span>محدوده / شهر</span>
                </span>
                <span className="text-[10px] text-white/45">برای بازی‌ها و دوستیابی</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {IRAN_CITIES.slice(0, 10).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCity(c)}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-semibold transition-all ${
                      city === c
                        ? 'bg-sky-500 text-slate-950 shadow-sm'
                        : 'bg-white/[0.08] text-white/80 hover:bg-white/[0.15]'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-4 py-3 rounded-2xl bg-white/[0.09] hover:bg-white/[0.16] text-sm font-bold inline-flex items-center gap-1 transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
                <span>قبلی</span>
              </button>
              <button
                type="submit"
                className="flex-1 py-3 rounded-2xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-extrabold text-sm inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
              >
                <Check className="w-4 h-4 stroke-[2.5]" />
                <span>شروع استفاده</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
