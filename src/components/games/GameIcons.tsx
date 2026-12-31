import type { AppId } from '../../types/os';

interface GameArtworkIconProps {
  id: AppId;
  className?: string;
}

/**
 * Bespoke Apple Arcade–inspired layered SVG squircle game icons.
 * Keeps crisp silhouette readability from 44px cards up to 96px lobby heroes.
 */
export function GameArtworkIcon({ id, className = 'w-14 h-14' }: GameArtworkIconProps) {
  switch (id) {
    case 'spy':
      return (
        <svg viewBox="0 0 96 96" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="gi-spy-bg" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#1e293b" />
              <stop offset="55%" stopColor="#0f172a" />
              <stop offset="100%" stopColor="#451a03" />
            </linearGradient>
            <radialGradient id="gi-spy-glow" cx="50%" cy="48%" r="48%">
              <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="gi-spy-gold" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fde68a" />
              <stop offset="100%" stopColor="#d97706" />
            </linearGradient>
          </defs>
          <rect width="96" height="96" rx="24" fill="url(#gi-spy-bg)" />
          <circle cx="48" cy="48" r="40" fill="url(#gi-spy-glow)" />
          {/* Radar rings */}
          <circle cx="48" cy="48" r="32" fill="none" stroke="#fbbf24" strokeOpacity="0.22" strokeWidth="1.5" strokeDasharray="4 4" />
          <circle cx="48" cy="48" r="22" fill="none" stroke="#fbbf24" strokeOpacity="0.3" strokeWidth="1.2" />
          <path d="M48,48 L48,16 A32,32 0 0,1 76,34 Z" fill="#f59e0b" fillOpacity="0.25" />
          {/* Fedora hat */}
          <path d="M23 47 C23 45 34 42 48 42 C62 42 73 45 73 47 C73 50 61 52 48 52 C35 52 23 50 23 47 Z" fill="#090d16" stroke="url(#gi-spy-gold)" strokeWidth="1.6" />
          <path d="M33 43 L37 26 C38 23 43 22 48 25 C53 22 58 23 59 26 L63 43 Z" fill="#0f172a" stroke="url(#gi-spy-gold)" strokeWidth="1.6" />
          <rect x="35" y="38" width="26" height="4.5" rx="2" fill="url(#gi-spy-gold)" />
          {/* Glowing stealth visor eyes */}
          <ellipse cx="38" cy="61" rx="7" ry="3.2" fill="#fbbf24" />
          <ellipse cx="58" cy="61" rx="7" ry="3.2" fill="#fbbf24" />
          <circle cx="38" cy="61" r="1.6" fill="#0f172a" />
          <circle cx="58" cy="61" r="1.6" fill="#0f172a" />
          {/* Top glass sheen */}
          <path d="M24 2 H72 C84 2 94 12 94 24 V30 C76 22 20 22 2 30 V24 C2 12 12 2 24 2 Z" fill="#ffffff" fillOpacity="0.07" />
        </svg>
      );

    case 'quiz':
      return (
        <svg viewBox="0 0 96 96" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="gi-quiz-bg" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#6366f1" />
              <stop offset="50%" stopColor="#a855f7" />
              <stop offset="100%" stopColor="#ec4899" />
            </linearGradient>
            <linearGradient id="gi-quiz-gold" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
          </defs>
          <rect width="96" height="96" rx="24" fill="url(#gi-quiz-bg)" />
          {/* Studio spotlight rays */}
          <polygon points="48,0 16,96 42,96" fill="#ffffff" fillOpacity="0.09" />
          <polygon points="48,0 54,96 82,96" fill="#ffffff" fillOpacity="0.09" />
          {/* Center glowing medal */}
          <circle cx="48" cy="50" r="28" fill="#1e1b4b" fillOpacity="0.45" stroke="#fde047" strokeWidth="2.4" />
          {/* Question Mark */}
          <path
            d="M39 40 C39 33 43 29 49 29 C55 29 59 33 59 39 C59 44 55 46 51.5 48.5 C49.5 50 48.5 51.5 48.5 54.5"
            fill="none"
            stroke="url(#gi-quiz-gold)"
            strokeWidth="7.5"
            strokeLinecap="round"
          />
          <circle cx="48.5" cy="65" r="4.5" fill="url(#gi-quiz-gold)" />
          {/* Sparkles */}
          <path d="M74 20 L76 26 L82 28 L76 30 L74 36 L72 30 L66 28 L72 26 Z" fill="#fef08a" />
          <circle cx="22" cy="26" r="3" fill="#ffffff" fillOpacity="0.7" />
          <circle cx="76" cy="68" r="2.6" fill="#fbcfe8" />
          {/* Top sheen */}
          <path d="M24 2 H72 C84 2 94 12 94 24 V28 C72 20 24 20 2 28 V24 C2 12 12 2 24 2 Z" fill="#ffffff" fillOpacity="0.16" />
        </svg>
      );

    case 'xo':
      return (
        <svg viewBox="0 0 96 96" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="gi-xo-bg" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#082f49" />
              <stop offset="50%" stopColor="#090d1a" />
              <stop offset="100%" stopColor="#4c0519" />
            </linearGradient>
            <linearGradient id="gi-xo-x" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#67e8f9" />
              <stop offset="100%" stopColor="#0284c7" />
            </linearGradient>
            <linearGradient id="gi-xo-o" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fda4af" />
              <stop offset="100%" stopColor="#e11d48" />
            </linearGradient>
          </defs>
          <rect width="96" height="96" rx="24" fill="url(#gi-xo-bg)" />
          {/* Hash Grid */}
          <line x1="48" y1="16" x2="48" y2="80" stroke="#ffffff" strokeOpacity="0.16" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="16" y1="48" x2="80" y2="48" stroke="#ffffff" strokeOpacity="0.16" strokeWidth="2.5" strokeLinecap="round" />
          {/* Top-left Cyan X */}
          <path d="M23 23 L40 40 M40 23 L23 40" stroke="url(#gi-xo-x)" strokeWidth="6.5" strokeLinecap="round" />
          {/* Bottom-right Cyan X */}
          <path d="M56 56 L73 73 M73 56 L56 73" stroke="url(#gi-xo-x)" strokeWidth="6.5" strokeLinecap="round" />
          {/* Top-right Rose O */}
          <circle cx="64.5" cy="31.5" r="9" fill="none" stroke="url(#gi-xo-o)" strokeWidth="6" />
          {/* Bottom-left Rose O */}
          <circle cx="31.5" cy="64.5" r="9" fill="none" stroke="url(#gi-xo-o)" strokeWidth="6" opacity="0.55" />
          {/* Winning diagonal spark line */}
          <line x1="19" y1="19" x2="77" y2="77" stroke="#67e8f9" strokeOpacity="0.32" strokeWidth="2" strokeLinecap="round" />
          <path d="M24 2 H72 C84 2 94 12 94 24 V28 C72 19 24 19 2 28 V24 C2 12 12 2 24 2 Z" fill="#ffffff" fillOpacity="0.09" />
        </svg>
      );

    case 'negareno':
      return (
        <svg viewBox="0 0 96 96" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="gi-neg-bg" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#0f766e" />
              <stop offset="55%" stopColor="#0d9488" />
              <stop offset="100%" stopColor="#d97706" />
            </linearGradient>
          </defs>
          <rect width="96" height="96" rx="24" fill="url(#gi-neg-bg)" />
          {/* Tilted Party Tile Back */}
          <rect x="34" y="18" width="40" height="40" rx="11" transform="rotate(12 54 38)" fill="#fef3c7" fillOpacity="0.92" />
          <circle cx="56" cy="34" r="3.2" fill="#b45309" />
          <circle cx="64" cy="43" r="3.2" fill="#b45309" />
          <circle cx="48" cy="43" r="3.2" fill="#b45309" />
          {/* Front Word Tile */}
          <rect x="18" y="34" width="44" height="44" rx="12" transform="rotate(-7 40 56)" fill="#ffffff" />
          <rect x="23" y="39" width="34" height="34" rx="8" transform="rotate(-7 40 56)" fill="#0f766e" />
          <text x="40" y="64" textAnchor="middle" fill="#fde68a" fontSize="22" fontWeight="900" fontFamily="sans-serif">
            ن
          </text>
          {/* Floating Spark */}
          <circle cx="72" cy="70" r="6" fill="#fbbf24" />
          <circle cx="72" cy="70" r="2.6" fill="#fffbeb" />
          <path d="M24 2 H72 C84 2 94 12 94 24 V28 C72 20 24 20 2 28 V24 C2 12 12 2 24 2 Z" fill="#ffffff" fillOpacity="0.16" />
        </svg>
      );

    case 'hextris':
      return (
        <svg viewBox="0 0 96 96" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="gi-hex-bg" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#0c4a6e" />
              <stop offset="55%" stopColor="#1e1b4b" />
              <stop offset="100%" stopColor="#312e81" />
            </linearGradient>
          </defs>
          <rect width="96" height="96" rx="24" fill="url(#gi-hex-bg)" />
          {/* Outer colored hex segments */}
          <polygon points="48,14 77,31 77,65 48,82 19,65 19,31" fill="none" stroke="#38bdf8" strokeWidth="6" strokeLinejoin="round" strokeOpacity="0.9" />
          <line x1="48" y1="14" x2="77" y2="31" stroke="#f43f5e" strokeWidth="6.5" strokeLinecap="round" />
          <line x1="77" y1="31" x2="77" y2="65" stroke="#fbbf24" strokeWidth="6.5" strokeLinecap="round" />
          <line x1="19" y1="65" x2="48" y2="82" stroke="#34d399" strokeWidth="6.5" strokeLinecap="round" />
          {/* Inner glossy hexagon core */}
          <polygon points="48,29 64,38.5 64,57.5 48,67 32,57.5 32,38.5" fill="#0f172a" stroke="#e2e8f0" strokeWidth="2.5" strokeLinejoin="round" />
          <polygon points="48,37 57,42.5 57,53.5 48,59 39,53.5 39,42.5" fill="#38bdf8" fillOpacity="0.32" />
          <path d="M24 2 H72 C84 2 94 12 94 24 V26 C70 19 26 19 2 26 V24 C2 12 12 2 24 2 Z" fill="#ffffff" fillOpacity="0.12" />
        </svg>
      );

    case 'tetris':
      return (
        <svg viewBox="0 0 96 96" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="gi-tet-bg" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#3b0764" />
              <stop offset="55%" stopColor="#1e1b4b" />
              <stop offset="100%" stopColor="#083344" />
            </linearGradient>
          </defs>
          <rect width="96" height="96" rx="24" fill="url(#gi-tet-bg)" />
          {/* Grid cells background */}
          <g stroke="#ffffff" strokeOpacity="0.07" strokeWidth="1">
            <rect x="16" y="16" width="64" height="64" rx="8" fill="#020617" fillOpacity="0.55" />
          </g>
          {/* Purple T-piece */}
          <g>
            <rect x="39" y="21" width="18" height="18" rx="4" fill="#c084fc" stroke="#f3e8ff" strokeWidth="1.2" />
            <rect x="21" y="39" width="18" height="18" rx="4" fill="#a855f7" stroke="#f3e8ff" strokeWidth="1.2" />
            <rect x="39" y="39" width="18" height="18" rx="4" fill="#a855f7" stroke="#f3e8ff" strokeWidth="1.2" />
            <rect x="57" y="39" width="18" height="18" rx="4" fill="#9333ea" stroke="#f3e8ff" strokeWidth="1.2" />
          </g>
          {/* Cyan bottom line */}
          <rect x="21" y="59" width="18" height="17" rx="4" fill="#22d3ee" />
          <rect x="39" y="59" width="18" height="17" rx="4" fill="#06b6d4" />
          {/* Amber block */}
          <rect x="57" y="59" width="18" height="17" rx="4" fill="#fbbf24" />
          <path d="M24 2 H72 C84 2 94 12 94 24 V26 C70 19 26 19 2 26 V24 C2 12 12 2 24 2 Z" fill="#ffffff" fillOpacity="0.11" />
        </svg>
      );

    case 'tower':
      return (
        <svg viewBox="0 0 96 96" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="gi-tow-bg" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#1e1b4b" />
              <stop offset="55%" stopColor="#6d28d9" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
          </defs>
          <rect width="96" height="96" rx="24" fill="url(#gi-tow-bg)" />
          {/* Bottom isometric slab */}
          <polygon points="48,54 78,66 48,79 18,66" fill="#06b6d4" />
          <polygon points="18,66 48,79 48,87 18,74" fill="#0e7490" />
          <polygon points="78,66 48,79 48,87 78,74" fill="#0891b2" />
          {/* Middle isometric slab */}
          <polygon points="48,39 74,50 48,61 22,50" fill="#f472b6" />
          <polygon points="22,50 48,61 48,69 22,58" fill="#be185d" />
          <polygon points="74,50 48,61 48,69 74,58" fill="#db2777" />
          {/* Top sunlit slab */}
          <polygon points="48,22 68,31 48,40 28,31" fill="#fde047" />
          <polygon points="28,31 48,40 48,48 28,39" fill="#d97706" />
          <polygon points="68,31 48,40 48,48 68,39" fill="#f59e0b" />
          <path d="M24 2 H72 C84 2 94 12 94 24 V26 C70 19 26 19 2 26 V24 C2 12 12 2 24 2 Z" fill="#ffffff" fillOpacity="0.14" />
        </svg>
      );

    case 'puzzle2048':
      return (
        <svg viewBox="0 0 96 96" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="gi-2048-bg" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#f59e0b" />
              <stop offset="55%" stopColor="#ea580c" />
              <stop offset="100%" stopColor="#e11d48" />
            </linearGradient>
          </defs>
          <rect width="96" height="96" rx="24" fill="url(#gi-2048-bg)" />
          {/* 2x2 Rounded Tiles */}
          <rect x="14" y="14" width="31" height="31" rx="8" fill="#fef3c7" fillOpacity="0.95" />
          <text x="29.5" y="36" textAnchor="middle" fill="#92400e" fontSize="18" fontWeight="900" fontFamily="sans-serif">2</text>

          <rect x="51" y="14" width="31" height="31" rx="8" fill="#fdba74" fillOpacity="0.95" />
          <text x="66.5" y="36" textAnchor="middle" fill="#7c2d12" fontSize="18" fontWeight="900" fontFamily="sans-serif">4</text>

          <rect x="14" y="51" width="31" height="31" rx="8" fill="#fb7185" fillOpacity="0.92" />
          <text x="29.5" y="73" textAnchor="middle" fill="#ffffff" fontSize="18" fontWeight="900" fontFamily="sans-serif">8</text>

          <rect x="51" y="51" width="31" height="31" rx="8" fill="#1c1917" fillOpacity="0.88" stroke="#fde68a" strokeWidth="1.5" />
          <text x="66.5" y="72" textAnchor="middle" fill="#fde047" fontSize="12.5" fontWeight="900" fontFamily="sans-serif">2048</text>

          <path d="M24 2 H72 C84 2 94 12 94 24 V26 C70 19 26 19 2 26 V24 C2 12 12 2 24 2 Z" fill="#ffffff" fillOpacity="0.16" />
        </svg>
      );

    case 'breakout':
      return (
        <svg viewBox="0 0 96 96" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="gi-brk-bg" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#064e3b" />
              <stop offset="55%" stopColor="#042f2e" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
          </defs>
          <rect width="96" height="96" rx="24" fill="url(#gi-brk-bg)" />
          {/* Beveled brick rows */}
          <rect x="14" y="18" width="21" height="10" rx="3" fill="#f43f5e" />
          <rect x="38" y="18" width="20" height="10" rx="3" fill="#fbbf24" />
          <rect x="61" y="18" width="21" height="10" rx="3" fill="#f43f5e" />
          <rect x="14" y="32" width="21" height="10" rx="3" fill="#34d399" />
          <rect x="38" y="32" width="20" height="10" rx="3" fill="#38bdf8" />
          <rect x="61" y="32" width="21" height="10" rx="3" fill="#34d399" />
          {/* Glowing ball trail */}
          <line x1="48" y1="68" x2="62" y2="48" stroke="#fef08a" strokeOpacity="0.45" strokeWidth="4" strokeLinecap="round" strokeDasharray="3 5" />
          <circle cx="62" cy="48" r="6.5" fill="#fef08a" />
          <circle cx="60" cy="46" r="2" fill="#ffffff" />
          {/* Glossy paddle */}
          <rect x="26" y="70" width="44" height="10" rx="5" fill="#e2e8f0" />
          <rect x="30" y="72" width="36" height="3.5" rx="1.75" fill="#34d399" />
          <path d="M24 2 H72 C84 2 94 12 94 24 V26 C70 19 26 19 2 26 V24 C2 12 12 2 24 2 Z" fill="#ffffff" fillOpacity="0.12" />
        </svg>
      );

    default:
      return (
        <svg viewBox="0 0 96 96" className={className} aria-hidden="true">
          <rect width="96" height="96" rx="24" fill="#334155" />
          <circle cx="48" cy="48" r="20" fill="#38bdf8" />
        </svg>
      );
  }
}
