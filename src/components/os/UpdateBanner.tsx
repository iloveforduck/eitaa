import { RefreshCw, X } from 'lucide-react';
import type { AppUpdateNotice } from '../../types/os';

interface UpdateBannerProps {
  notice: AppUpdateNotice;
  onApply: () => void;
  onDismiss: () => void;
}

export function UpdateBanner({ notice, onApply, onDismiss }: UpdateBannerProps) {
  return (
    <div
      role="alert"
      className="fixed left-1/2 -translate-x-1/2 top-14 sm:top-16 z-[65] w-[min(420px,calc(100vw-24px))] rounded-3xl bg-slate-950/92 backdrop-blur-2xl border border-sky-400/45 shadow-[0_20px_50px_rgba(2,8,24,0.65)] p-3.5 text-white flex items-start gap-3 animate-toast-in"
    >
      <div className="w-10 h-10 rounded-2xl bg-sky-500/25 border border-sky-300/40 flex items-center justify-center shrink-0">
        <RefreshCw className="w-5 h-5 text-sky-300" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-xs font-extrabold truncate">{notice.title}</span>
          <span className="text-[10px] font-mono-num px-1.5 py-0.5 rounded-md bg-sky-500/25 text-sky-200 shrink-0">
            v{notice.version}
          </span>
        </div>
        {notice.changelog && (
          <p className="text-[11px] text-slate-300 mt-1 line-clamp-2 leading-relaxed">
            {notice.changelog}
          </p>
        )}
        <div className="flex items-center gap-2 mt-2.5">
          <button
            type="button"
            onClick={onApply}
            className="px-3.5 py-1.5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 text-[11px] font-extrabold transition-colors"
          >
            {notice.forceReload ? 'دریافت و بازنشانی' : 'اعمال به‌روزرسانی'}
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/18 text-[11px] font-medium text-slate-200 transition-colors"
          >
            بعداً
          </button>
        </div>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="بستن پیام آپدیت"
        className="p-1 rounded-full hover:bg-white/12 text-slate-400 hover:text-white transition-colors"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
