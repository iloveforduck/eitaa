import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Hls from 'hls.js';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Maximize2,
  Pause,
  Play,
  Subtitles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { AnimeLibraryDetail, AnimeLibraryEpisode, AnimeLibrarySeason } from '../../../server/animeLibraryService';

type QualityPreset = 'auto' | '720' | '320';

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '00:00';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function isSafeHttps(url?: string): boolean {
  if (!url) return false;
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

function formatEpisodeLabel(epNumber: number, rawTitle?: string): string {
  const title = (rawTitle || '').trim();
  if (!title) return `قسمت ${epNumber}`;
  const normalized = title.replace(/\s+/g, ' ');
  if (
    normalized === `قسمت ${epNumber}` ||
    normalized === `Episode ${epNumber}` ||
    normalized.startsWith(`قسمت ${epNumber} `) ||
    normalized.startsWith(`قسمت ${epNumber}:`) ||
    normalized.startsWith(`قسمت ${epNumber}-`)
  ) {
    return title;
  }
  return `قسمت ${epNumber}: ${title}`;
}

export function AnimeVideoPlayer({
  anime,
  season,
  episode,
  isWatched,
  onClose,
  onMarkWatched,
  onSelectEpisode,
}: {
  anime: AnimeLibraryDetail;
  season: AnimeLibrarySeason;
  episode: AnimeLibraryEpisode;
  isWatched: boolean;
  onClose: () => void;
  onMarkWatched: (seasonSlug: string, epNum: number) => void;
  onSelectEpisode: (ep: AnimeLibraryEpisode) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);

  const [quality, setQuality] = useState<QualityPreset>('720');
  const [levels, setLevels] = useState<Array<{ index: number; height: number }>>([]);
  const [activeResolution, setActiveResolution] = useState<string>('');
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [showSub, setShowSub] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffering, setBuffering] = useState(true);
  const [streamError, setStreamError] = useState<string | null>(null);

  const progressKey = `eitaaos_anime_pos_${anime.id}_${season.slug}_${episode.number}`;
  const epIndex = season.episodes.findIndex((e) => e.number === episode.number);
  const prevEp = epIndex > 0 ? season.episodes[epIndex - 1] : null;
  const nextEp = epIndex >= 0 && epIndex < season.episodes.length - 1 ? season.episodes[epIndex + 1] : null;

  const hasExplicitQualityUrls = Boolean(isSafeHttps(episode.streamUrl320) || isSafeHttps(episode.streamUrl720));
  const resolvedStreamUrl = (() => {
    const s320 = isSafeHttps(episode.streamUrl320) ? episode.streamUrl320! : '';
    const s720 = isSafeHttps(episode.streamUrl720) ? episode.streamUrl720! : '';
    const auto = isSafeHttps(episode.streamUrl) ? episode.streamUrl : '';
    if (quality === '320' && s320) return s320;
    if (quality === '720' && s720) return s720;
    return auto || s720 || s320;
  })();

  const pendingSeekRef = useRef<number | null>(null);
  const lastEpisodeKeyRef = useRef<string>('');

  const applyQuality = (hls: Hls | null, avail: Array<{ index: number; height: number }>, preset: QualityPreset) => {
    if (!hls || avail.length === 0) return;
    if (preset === 'auto') {
      hls.currentLevel = -1;
      setActiveResolution('خودکار');
      return;
    }
    const sorted = [...avail].sort((a, b) => a.height - b.height);
    if (preset === '320') {
      const target = sorted.find((l) => l.height <= 400) || sorted[0];
      hls.currentLevel = target.index;
      setActiveResolution(`${target.height}p`);
    } else {
      const target = sorted.find((l) => l.height >= 600 && l.height <= 800) || sorted[sorted.length - 1];
      hls.currentLevel = target.index;
      setActiveResolution(`${target.height}p`);
    }
  };

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const epIdentity = `${anime.id}:${season.slug}:${episode.number}`;
    if (lastEpisodeKeyRef.current === epIdentity && video.currentTime > 1) {
      pendingSeekRef.current = video.currentTime;
    } else {
      pendingSeekRef.current = null;
      lastEpisodeKeyRef.current = epIdentity;
    }

    setStreamError(null);
    setBuffering(true);
    setPlaying(false);
    if (pendingSeekRef.current === null) {
      setCurrentTime(0);
      setDuration(0);
    }
    setLevels([]);
    if (hasExplicitQualityUrls) {
      setActiveResolution(quality === '320' && episode.streamUrl320 ? '320p' : quality === '720' && episode.streamUrl720 ? '720p' : 'خودکار');
    } else {
      setActiveResolution('');
    }

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const url = resolvedStreamUrl;
    if (!isSafeHttps(url)) {
      setBuffering(false);
      setStreamError('لینک استریم مستقیم برای این قسمت ثبت نشده است. می‌توانید از پنل مدیریت → مدیریت SP لینک HTTPS (320p / 720p / HLS) خود را اضافه کنید.');
      return;
    }

    const restorePos = () => {
      try {
        const resumeAt = pendingSeekRef.current ?? Number(localStorage.getItem(progressKey) || 0);
        if (resumeAt > 2 && Number.isFinite(video.duration) && resumeAt < video.duration - 10) {
          video.currentTime = resumeAt;
        }
        pendingSeekRef.current = null;
      } catch {
        // ignore storage errors
      }
    };

    const isM3u8 = url.includes('.m3u8');
    if (isM3u8 && Hls.isSupported()) {
      let abortedForCustomKey = false;
      const failWithCustomKeyMessage = () => {
        if (abortedForCustomKey) return;
        abortedForCustomKey = true;
        setBuffering(false);
        setStreamError(
          'این قسمت روی سرور منبع با رمزنگاری اختصاصی منتشر شده و بدون کلید/پخش‌کننده اصلی مستقیماً در مرورگر قابل پخش نیست. می‌توانید زیرنویس فارسی را دریافت کنید یا از صفحه اصلی منبع مشاهده نمایید.'
        );
        if (hlsRef.current) {
          hlsRef.current.destroy();
          hlsRef.current = null;
        }
      };

      const noRetryPolicy = {
        default: {
          maxTimeToFirstByteMs: 5000,
          maxLoadTimeMs: 6000,
          timeoutRetry: null,
          errorRetry: null,
        },
      };

      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        maxBufferLength: 30,
        keyLoadPolicy: noRetryPolicy,
        manifestLoadPolicy: noRetryPolicy,
        playlistLoadPolicy: noRetryPolicy,
        fragLoadPolicy: noRetryPolicy,
        xhrSetup: (_xhr, reqUrl) => {
          if (reqUrl && !reqUrl.startsWith('https://') && !reqUrl.startsWith('http://')) {
            // Avoid browser XHR/CORS console errors for custom URI schemes like animeninja-key://
            failWithCustomKeyMessage();
            throw new Error('unsupported-scheme');
          }
        },
      });
      hlsRef.current = hls;

      hls.loadSource(url);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
        if (abortedForCustomKey) return;
        const avail = data.levels
          .map((lvl, index) => ({ index, height: lvl.height || 0 }))
          .filter((l) => l.height > 0);
        setLevels(avail);
        applyQuality(hls, avail, quality);
        setBuffering(false);
        restorePos();
        video.play().catch(() => {
          setPlaying(false);
        });
      });

      hls.on(Hls.Events.LEVEL_LOADED, (_event, data) => {
        if (abortedForCustomKey) return;
        const hasUnsupportedKey = data.details.fragments?.some((f) => {
          const keyUri = f.decryptdata?.uri;
          return Boolean(keyUri && !isSafeHttps(keyUri));
        });
        if (hasUnsupportedKey) {
          failWithCustomKeyMessage();
        }
      });

      hls.on(Hls.Events.LEVEL_SWITCHED, (_event, data) => {
        if (abortedForCustomKey) return;
        const lvl = hls.levels[data.level];
        if (lvl?.height) setActiveResolution(`${lvl.height}p`);
      });

      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (abortedForCustomKey || !data.fatal) return;
        setBuffering(false);
        if (data.details === Hls.ErrorDetails.KEY_LOAD_ERROR) {
          failWithCustomKeyMessage();
          return;
        }
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          setStreamError(
            'این ویدیو از سرور خارجی با رمزنگاری یا محدودیت دسترسی (CORS) پخش می‌شود و به‌صورت مستقیم در مرورگر قابل بازگشایی نیست.'
          );
        } else {
          setStreamError('پخش مستقیم این قسمت در مرورگر با خطا مواجه شد.');
        }
        hls.destroy();
        hlsRef.current = null;
      });
    } else if (video.canPlayType('application/vnd.apple.mpegurl') || !isM3u8) {
      video.src = url;
      video.addEventListener('loadedmetadata', () => {
        setBuffering(false);
        restorePos();
        video.play().catch(() => setPlaying(false));
      }, { once: true });
      video.addEventListener('error', () => {
        setBuffering(false);
        setStreamError('پخش مستقیم این قسمت در مرورگر امکان‌پذیر نشد.');
      }, { once: true });
    } else {
      setBuffering(false);
      setStreamError('مرورگر شما از پخش فرمت HLS پشتیبانی نمی‌کند.');
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      video.removeAttribute('src');
    };
  }, [resolvedStreamUrl, progressKey, anime.id, season.slug, episode.number]);

  useEffect(() => {
    if (!hasExplicitQualityUrls) {
      applyQuality(hlsRef.current, levels, quality);
    }
  }, [quality, levels, hasExplicitQualityUrls]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !video.textTracks || video.textTracks.length === 0) return;
    for (let i = 0; i < video.textTracks.length; i++) {
      video.textTracks[i].mode = showSub ? 'showing' : 'hidden';
    }
  }, [showSub, episode.subtitleFa]);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v || streamError) return;
    if (v.paused) {
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  };

  const toggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
  };

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      el.requestFullscreen?.().catch(() => {});
    }
  };

  const handleTimeUpdate = () => {
    const v = videoRef.current;
    if (!v) return;
    setCurrentTime(v.currentTime);
    if (Number.isFinite(v.duration) && v.duration > 0) setDuration(v.duration);
    if (v.currentTime > 5 && Math.floor(v.currentTime) % 5 === 0) {
      try {
        localStorage.setItem(progressKey, String(Math.floor(v.currentTime)));
      } catch {
        // ignore
      }
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[130] bg-black/90 backdrop-blur-md flex items-center justify-center p-2 sm:p-5"
      onClick={onClose}
    >
      <div
        ref={containerRef}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl rounded-[28px] bg-[#070b14] border border-white/15 overflow-hidden shadow-[0_30px_90px_rgba(0,0,0,0.8)] animate-os-window flex flex-col max-h-[94vh]"
      >
        {/* Video Viewport */}
        <div className="relative aspect-video bg-black overflow-hidden shrink-0">
          <video
            ref={videoRef}
            poster={episode.poster || anime.poster || undefined}
            playsInline
            crossOrigin="anonymous"
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onWaiting={() => setBuffering(true)}
            onCanPlay={() => setBuffering(false)}
            onTimeUpdate={handleTimeUpdate}
            onClick={togglePlay}
            className="w-full h-full object-contain bg-black cursor-pointer"
          >
            {isSafeHttps(episode.subtitleFa) && (
              <track
                kind="subtitles"
                src={episode.subtitleFa}
                srcLang="fa"
                label="فارسی"
                default={showSub}
              />
            )}
          </video>

          {/* Top Bar Overlay */}
          <div className="absolute top-0 inset-x-0 z-20 p-3.5 sm:p-4 bg-gradient-to-b from-black/85 via-black/40 to-transparent flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] text-amber-300 font-medium truncate">
                {anime.title} · فصل {season.seasonNumber} ({season.title})
              </div>
              <h3 className="text-sm sm:text-base font-bold text-white truncate mt-0.5">
                {formatEpisodeLabel(episode.number, episode.title)}
              </h3>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {activeResolution && !streamError && (
                <span className="px-2.5 py-1 rounded-full bg-white/15 text-[10px] font-mono-num text-white/90">
                  {activeResolution}
                </span>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="بستن پخش‌کننده"
                className="w-9 h-9 rounded-full bg-black/55 hover:bg-black/80 text-white flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Buffering Spinner */}
          {buffering && !streamError && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="w-11 h-11 rounded-full border-2 border-amber-400/30 border-t-amber-400 animate-spin" />
            </div>
          )}

          {/* Friendly Fallback / Stream Error */}
          {streamError && (
            <div className="absolute inset-0 z-10 bg-black/80 backdrop-blur-sm flex items-center justify-center p-5">
              <div className="max-w-md text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-400/30 text-amber-300 flex items-center justify-center mx-auto">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <p className="text-xs sm:text-sm text-white/90 leading-relaxed">{streamError}</p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  {isSafeHttps(episode.subtitleFa) && (
                    <a
                      href={episode.subtitleFa}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-2 rounded-xl bg-white/12 hover:bg-white/20 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Subtitles className="w-3.5 h-3.5 text-sky-300" />
                      <span>دانلود زیرنویس فارسی</span>
                    </a>
                  )}
                  {isSafeHttps(episode.watchUrl) && (
                    <a
                      href={episode.watchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>مشاهده در صفحه اصلی</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Bottom Controls */}
          <div className="absolute bottom-0 inset-x-0 z-20 px-3.5 sm:px-4 pb-3 pt-6 bg-gradient-to-t from-black/90 via-black/55 to-transparent space-y-2">
            <input
              type="range"
              min={0}
              max={duration || 100}
              value={Math.min(currentTime, duration || 100)}
              onChange={(e) => {
                const v = videoRef.current;
                if (!v || !duration) return;
                v.currentTime = Number(e.target.value);
                setCurrentTime(v.currentTime);
              }}
              aria-label="پیشرفت پخش قسمت"
              className="w-full accent-amber-400 h-1.5 cursor-pointer"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/90">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={playing ? 'توقف' : 'پخش'}
                  className="w-8 h-8 rounded-full bg-white text-slate-950 flex items-center justify-center shrink-0"
                >
                  {playing ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current ml-0.5" />}
                </button>
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={muted ? 'وصل صدا' : 'بی‌صدا'}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0"
                >
                  {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
                <span className="font-mono-num text-[11px] text-white/75 tabular-nums">
                  {formatTime(currentTime)} / {formatTime(duration)}
                </span>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {/* Quality Switcher: 320 / 720 / Auto */}
                <div className="inline-flex items-center p-0.5 rounded-lg bg-white/10 border border-white/10">
                  {(
                    [
                      { id: '320', label: '320p' },
                      { id: '720', label: '720p' },
                      { id: 'auto', label: 'خودکار' },
                    ] as const
                  ).map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setQuality(q.id)}
                      className={`px-2 py-1 rounded-md text-[11px] font-mono-num transition-colors ${
                        quality === q.id
                          ? 'bg-amber-400 text-slate-950 font-bold'
                          : 'text-white/75 hover:text-white'
                      }`}
                    >
                      {q.label}
                    </button>
                  ))}
                </div>

                {isSafeHttps(episode.subtitleFa) && (
                  <button
                    type="button"
                    onClick={() => setShowSub((s) => !s)}
                    title="زیرنویس فارسی"
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] inline-flex items-center gap-1 transition-colors ${
                      showSub ? 'bg-sky-500/25 text-sky-200 border border-sky-400/40' : 'bg-white/10 text-white/65'
                    }`}
                  >
                    <Subtitles className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">زیرنویس</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onMarkWatched(season.slug, episode.number)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition-colors ${
                    isWatched ? 'bg-emerald-500 text-white' : 'bg-white/10 hover:bg-emerald-500/30 text-white'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{isWatched ? 'دیده‌شده' : 'ثبت'}</span>
                </button>

                <button
                  type="button"
                  onClick={toggleFullscreen}
                  aria-label="تمام‌صفحه"
                  className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Description + Prev/Next Episode Footer */}
        <div className="p-4 space-y-3 border-t border-white/10 overflow-y-auto os-scroll">
          {episode.description && (
            <p className="text-xs text-white/70 leading-relaxed">{episode.description}</p>
          )}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={!prevEp}
              onClick={() => prevEp && onSelectEpisode(prevEp)}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/18 disabled:opacity-35 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
              <span>قسمت قبلی</span>
            </button>
            <div className="text-[11px] text-white/45 font-num">
              {epIndex + 1} از {season.episodes.length} قسمت فصل {season.seasonNumber}
            </div>
            <button
              type="button"
              disabled={!nextEp}
              onClick={() => nextEp && onSelectEpisode(nextEp)}
              className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-35 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <span>قسمت بعدی</span>
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
