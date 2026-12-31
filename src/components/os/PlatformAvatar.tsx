import { PLATFORM_META, type MessengerPlatform } from '../../types/profile';

interface PlatformAvatarProps {
  name: string;
  avatarUrl?: string;
  avatarColor?: string;
  platform: MessengerPlatform;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  shape?: 'circle' | 'rounded';
  className?: string;
  dotBorderClass?: string;
}

const SIZE_MAP = {
  xs: { box: 'w-7 h-7 text-[11px]', rounded: 'rounded-xl', dotCircle: 'w-2.5 h-2.5 bottom-0 left-0 ring-[1.5px]', dotRounded: 'w-2.5 h-2.5 -bottom-0.5 -left-0.5 ring-[1.5px]' },
  sm: { box: 'w-9 h-9 text-sm', rounded: 'rounded-[13px]', dotCircle: 'w-2.5 h-2.5 bottom-0 left-0 ring-2', dotRounded: 'w-3 h-3 -bottom-0.5 -left-0.5 ring-2' },
  md: { box: 'w-11 h-11 text-base', rounded: 'rounded-[15px]', dotCircle: 'w-3 h-3 bottom-0 left-0 ring-2', dotRounded: 'w-3.5 h-3.5 -bottom-0.5 -left-0.5 ring-2' },
  lg: { box: 'w-14 h-14 text-xl', rounded: 'rounded-[19px]', dotCircle: 'w-3.5 h-3.5 bottom-0.5 left-0.5 ring-2', dotRounded: 'w-4 h-4 -bottom-0.5 -left-0.5 ring-2' },
  xl: { box: 'w-20 h-20 text-3xl', rounded: 'rounded-[24px]', dotCircle: 'w-4.5 h-4.5 bottom-0.5 left-0.5 ring-[3px]', dotRounded: 'w-5 h-5 -bottom-0.5 -left-0.5 ring-[3px]' },
} as const;

export function PlatformAvatar({
  name,
  avatarUrl,
  avatarColor = '#2563eb',
  platform,
  size = 'md',
  shape = 'circle',
  className = '',
  dotBorderClass = 'ring-slate-950',
}: PlatformAvatarProps) {
  const meta = PLATFORM_META[platform] || PLATFORM_META.eitaa;
  const s = SIZE_MAP[size];
  const initial = (name || 'ک').trim().slice(0, 1).toUpperCase();
  const radiusClass = shape === 'circle' ? 'rounded-full' : s.rounded;
  const dotClass = shape === 'circle' ? s.dotCircle : s.dotRounded;

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      <div
        className={`${s.box} ${radiusClass} overflow-hidden flex items-center justify-center font-black text-white shadow-md ring-1 ring-white/25 select-none`}
        style={
          avatarUrl
            ? undefined
            : {
                background: `linear-gradient(145deg, ${avatarColor}, #0f172a)`,
              }
        }
      >
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt={name}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        ) : (
          <span>{initial}</span>
        )}
      </div>
      <span
        title={`پلتفرم: ${meta.name}`}
        aria-label={`پلتفرم ${meta.name}`}
        className={`absolute ${dotClass} rounded-full ${meta.dotClass} ${dotBorderClass} shadow-sm`}
      />
    </div>
  );
}
