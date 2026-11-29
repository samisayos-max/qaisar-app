import React, { useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  Captions,
  ChevronLeft,
  Film,
  Layers,
  Maximize2,
  Pause,
  PictureInPicture2,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { apiRequest, apiUrl } from '../api';
import type { UserProfile, VodEpisodeItem, VodTitleItem } from '../types';

interface CaesarVodTheaterProps {
  vodId: number;
  initialEpisodeId?: number | null;
  initialPositionSeconds?: number;
  user: UserProfile | null;
  isInWatchlist: boolean;
  onToggleWatchlist: (vodId: number) => void;
  onSelectRelated: (vodId: number) => void;
  onBack: () => void;
}

interface VodDetailResponse {
  item: VodTitleItem & { episodes: VodEpisodeItem[] };
  related: VodTitleItem[];
}

export function PosterImage({
  src,
  title,
  originLabel,
  className = 'aspect-[3/4] w-full',
}: {
  src: string;
  title: string;
  originLabel?: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`${className} flex flex-col items-center justify-center bg-gradient-to-br from-[#103D6D] via-[#092442] to-[#041220] p-4 text-center`}
      >
        <Film className="h-9 w-9 text-[#38BDF8]/80" />
        <p className="mt-2 text-xs font-bold text-[#E0F2FE] line-clamp-2">{title}</p>
        {originLabel && <p className="mt-1 text-[11px] text-[#8DB2CF]">{originLabel}</p>}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={title}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} object-cover`}
    />
  );
}

export function CaesarVodTheater({
  vodId,
  initialEpisodeId = null,
  initialPositionSeconds = 0,
  user,
  isInWatchlist,
  onToggleWatchlist,
  onSelectRelated,
  onBack,
}: CaesarVodTheaterProps) {
  const [detail, setDetail] = useState<VodDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedSeason, setSelectedSeason] = useState<number>(1);
  const [activeEpisode, setActiveEpisode] = useState<VodEpisodeItem | null>(null);

  const [streamStatus, setStreamStatus] = useState<'loading' | 'playing' | 'error'>('loading');
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.85);
  const [subtitlesEnabled, setSubtitlesEnabled] = useState(true);
  const [levels, setLevels] = useState<Array<{ index: number; label: string }>>([]);
  const [currentLevel, setCurrentLevel] = useState(-1);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playerBoxRef = useRef<HTMLDivElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const resumeAppliedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    resumeAppliedRef.current = false;

    apiRequest<VodDetailResponse>(`/api/tv/vod/${vodId}`)
      .then((res) => {
        if (cancelled) return;
        setDetail(res);
        const eps = res.item.episodes || [];
        if (eps.length > 0) {
          const preferred =
            (initialEpisodeId ? eps.find((e) => e.id === initialEpisodeId) : undefined) || eps[0];
          setActiveEpisode(preferred);
          setSelectedSeason(preferred.seasonNumber);
        } else {
          setActiveEpisode(null);
          setSelectedSeason(1);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'تعذر تحميل تفاصيل العمل.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [vodId, initialEpisodeId]);

  const item = detail?.item || null;
  const episodes = item?.episodes || [];

  const seasons = useMemo(() => {
    const nums = Array.from(new Set(episodes.map((e) => e.seasonNumber))).sort((a, b) => a - b);
    return nums.length > 0 ? nums : [1];
  }, [episodes]);

  const seasonEpisodes = useMemo(
    () => episodes.filter((e) => e.seasonNumber === selectedSeason),
    [episodes, selectedSeason]
  );

  const nextEpisode = useMemo(() => {
    if (!activeEpisode || episodes.length === 0) return null;
    const idx = episodes.findIndex((e) => e.id === activeEpisode.id);
    return idx >= 0 && idx + 1 < episodes.length ? episodes[idx + 1] : null;
  }, [activeEpisode, episodes]);

  const activeStreamUrl = activeEpisode?.streamUrl || item?.streamUrl || '';
  const activeSubtitleUrl = activeEpisode?.subtitleUrl || item?.subtitleUrl || '';

  // Attach HLS or MP4 stream
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !activeStreamUrl) return;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    setStreamStatus('loading');
    setLevels([]);
    setCurrentLevel(-1);

    const onPlay = () => {
      setIsPlaying(true);
      setStreamStatus('playing');
    };
    const onPause = () => setIsPlaying(false);
    const onWaiting = () => {
      if (!video.paused) setStreamStatus('loading');
    };
    const onCanPlay = () => {
      setStreamStatus('playing');
      if (!resumeAppliedRef.current && initialPositionSeconds > 5 && video.duration > initialPositionSeconds) {
        resumeAppliedRef.current = true;
        video.currentTime = initialPositionSeconds;
      }
    };
    const onError = () => {
      setStreamStatus('error');
    };

    video.addEventListener('play', onPlay);
    video.addEventListener('pause', onPause);
    video.addEventListener('waiting', onWaiting);
    video.addEventListener('canplay', onCanPlay);
    video.addEventListener('error', onError);
    video.volume = volume;
    video.muted = isMuted;

    const isHls = activeStreamUrl.toLowerCase().includes('.m3u8');

    let mediaRecoverCount = 0;
    let networkRetryCount = 0;

    const attemptVodPlay = () => {
      video.play().catch(() => {
        if (!video.muted) {
          video.muted = true;
          setIsMuted(true);
          video.play().catch(() => {
            setStreamStatus('playing');
            setIsPlaying(false);
          });
        } else {
          setStreamStatus('playing');
          setIsPlaying(false);
        }
      });
    };

    if (isHls && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        capLevelToPlayerSize: true,
        abrEwmaDefaultEstimate: 1_500_000,
        maxBufferLength: 30,
        maxMaxBufferLength: 60,
        maxBufferHole: 0.5,
        backBufferLength: 30,
        nudgeOffset: 0.15,
        nudgeMaxRetry: 6,
        fragLoadingTimeOut: 14000,
        fragLoadingMaxRetry: 4,
        manifestLoadingTimeOut: 8000,
        manifestLoadingMaxRetry: 3,
      });
      hlsRef.current = hls;
      hls.on(Hls.Events.MANIFEST_PARSED, (_ev, data) => {
        setLevels(
          (data.levels || []).map((lvl, idx) => ({
            index: idx,
            label: lvl.height ? `${lvl.height}p` : `جودة ${idx + 1}`,
          }))
        );
        attemptVodPlay();
      });
      hls.on(Hls.Events.ERROR, (_ev, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRecoverCount < 2) {
          mediaRecoverCount += 1;
          if (mediaRecoverCount === 2) hls.swapAudioCodec();
          hls.recoverMediaError();
          return;
        }
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR && networkRetryCount < 1) {
          networkRetryCount += 1;
          window.setTimeout(() => {
            if (hlsRef.current === hls) hls.startLoad();
          }, 500);
          return;
        }
        setStreamStatus('error');
      });
      hls.loadSource(activeStreamUrl);
      hls.attachMedia(video);
    } else {
      video.src = activeStreamUrl;
      attemptVodPlay();
    }

    return () => {
      video.removeEventListener('play', onPlay);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('waiting', onWaiting);
      video.removeEventListener('canplay', onCanPlay);
      video.removeEventListener('error', onError);
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [activeStreamUrl, initialPositionSeconds]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = volume;
    video.muted = isMuted;
  }, [volume, isMuted]);

  // Toggle WebVTT subtitle track mode
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !video.textTracks) return;
    for (let i = 0; i < video.textTracks.length; i += 1) {
      video.textTracks[i].mode = subtitlesEnabled ? 'showing' : 'hidden';
    }
  }, [subtitlesEnabled, activeSubtitleUrl]);

  // Periodic watch progress save for authenticated users
  useEffect(() => {
    if (!user?.id || !item) return;
    const timer = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || video.paused || !Number.isFinite(video.currentTime)) return;
      void apiRequest('/api/tv/vod/progress', {
        method: 'POST',
        body: JSON.stringify({
          vodId: item.id,
          episodeId: activeEpisode?.id ?? null,
          seasonNumber: activeEpisode?.seasonNumber ?? 1,
          episodeNumber: activeEpisode?.episodeNumber ?? 1,
          positionSeconds: Math.floor(video.currentTime),
          durationSeconds: Math.floor(video.duration || 0),
        }),
      }).catch(() => {});
    }, 8000);
    return () => window.clearInterval(timer);
  }, [user?.id, item, activeEpisode]);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) void v.play().catch(() => {});
    else v.pause();
  };

  const skipBy = (delta: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Math.max(0, v.currentTime + delta);
  };

  const handleFullscreen = () => {
    const el = playerBoxRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.();
  };

  const handlePiP = async () => {
    const v = videoRef.current;
    if (!v || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await v.requestPictureInPicture();
    } catch {
      // ignore
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-sky-300/20 bg-[#0C2F54]/72 p-12 text-center space-y-3">
        <RefreshCw className="h-8 w-8 text-[#38BDF8] animate-spin mx-auto" />
        <p className="text-sm text-[#BAE6FD]">جاري تجهيز قاعة العرض السماوية...</p>
      </div>
    );
  }

  if (error || !item) {
    return (
      <div className="rounded-2xl border border-red-400/30 bg-[#0C2F54]/80 p-8 text-center space-y-4">
        <p className="text-sm text-red-200">{error || 'تعذر العثور على هذا العمل.'}</p>
        <button
          type="button"
          onClick={onBack}
          className="min-h-[40px] rounded-lg bg-[#38BDF8] px-5 py-2 text-xs font-bold text-[#041220] cursor-pointer"
        >
          العودة إلى المكتبة
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Top Breadcrumb Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[40px] inline-flex items-center gap-2 rounded-lg border border-sky-300/25 bg-[#082240]/85 px-4 py-2 text-xs font-bold text-[#BAE6FD] hover:border-[#38BDF8] cursor-pointer whitespace-nowrap"
        >
          <ArrowRight className="h-4 w-4" />
          <span>العودة إلى مكتبة قيصر TV</span>
        </button>

        <div className="flex items-center gap-2 text-xs text-[#8DB2CF]">
          <span>{item.kind === 'series' ? 'مسلسل' : 'فيلم'}</span>
          <span aria-hidden="true">·</span>
          <span>{item.originLabel}</span>
          <span aria-hidden="true">·</span>
          <span>{item.genreLabel}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-num text-[#7DD3FC]">{item.quality}</span>
        </div>
      </div>

      {/* Main Theater Player + Metadata Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Video Player Column */}
        <div className="lg:col-span-8 space-y-4">
          <div
            ref={playerBoxRef}
            className="relative aspect-video w-full overflow-hidden rounded-2xl border border-[#7DD3FC]/35 bg-[#020914] shadow-[0_24px_60px_rgba(2,12,27,0.8)]"
          >
            <video
              ref={videoRef}
              playsInline
              controls
              crossOrigin="anonymous"
              poster={item.backdropUrl || item.posterUrl}
              className="h-full w-full object-contain bg-black"
            >
              {activeSubtitleUrl && (
                <track
                  kind="subtitles"
                  src={apiUrl(activeSubtitleUrl)}
                  srcLang="ar"
                  label="العربية"
                  default
                />
              )}
            </video>

            {streamStatus === 'loading' && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-[#020914]/70 backdrop-blur-xs p-6 text-center">
                <RefreshCw className="h-9 w-9 text-[#38BDF8] animate-spin" />
                <p className="mt-3 text-sm font-bold text-[#F0F8FF]">
                  جاري تشغيل «{activeEpisode ? `${item.titleAr} — ${activeEpisode.titleAr}` : item.titleAr}»...
                </p>
              </div>
            )}

            {streamStatus === 'error' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#041220]/90 p-6 text-center space-y-3">
                <Film className="h-10 w-10 text-[#38BDF8]" />
                <p className="text-sm font-bold text-[#F0F8FF]">تعذر تحميل ملف الفيديو حالياً</p>
                <p className="text-xs text-[#8DB2CF] max-w-md">
                  تأكد من اتصال الإنترنت أو جرّب إعادة التحميل.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (videoRef.current) {
                      setStreamStatus('loading');
                      videoRef.current.load();
                      void videoRef.current.play().catch(() => {});
                    }
                  }}
                  className="min-h-[40px] rounded-lg bg-[#38BDF8] px-4 py-2 text-xs font-bold text-[#041220] cursor-pointer"
                >
                  إعادة المحاولة
                </button>
              </div>
            )}
          </div>

          {/* Player Controls Strip */}
          <div className="rounded-xl border border-sky-200/25 bg-[#0C2F54]/75 backdrop-blur-md p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={togglePlay}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-[#38BDF8] px-4 py-2 text-xs font-bold text-[#041220] hover:bg-[#7DD3FC] cursor-pointer whitespace-nowrap"
              >
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                <span>{isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}</span>
              </button>

              <button
                type="button"
                onClick={() => skipBy(-10)}
                aria-label="ترجيع 10 ثوان"
                className="min-h-[40px] inline-flex items-center gap-1 rounded-lg border border-sky-300/20 bg-[#082240] px-3 py-2 text-xs font-medium text-[#E0F2FE] hover:border-[#38BDF8] cursor-pointer whitespace-nowrap"
              >
                <RotateCw className="h-3.5 w-3.5" />
                <span className="font-mono-num">10-</span>
              </button>

              <button
                type="button"
                onClick={() => skipBy(10)}
                aria-label="تقديم 10 ثوان"
                className="min-h-[40px] inline-flex items-center gap-1 rounded-lg border border-sky-300/20 bg-[#082240] px-3 py-2 text-xs font-medium text-[#E0F2FE] hover:border-[#38BDF8] cursor-pointer whitespace-nowrap"
              >
                <span className="font-mono-num">10+</span>
                <RotateCcw className="h-3.5 w-3.5" />
              </button>

              {nextEpisode && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveEpisode(nextEpisode);
                    setSelectedSeason(nextEpisode.seasonNumber);
                  }}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-[#7DD3FC]/40 bg-[#103D6D] px-3.5 py-2 text-xs font-bold text-[#E0F2FE] hover:bg-[#17518E] cursor-pointer whitespace-nowrap"
                >
                  <span>الحلقة التالية ({nextEpisode.episodeNumber})</span>
                  <ChevronLeft className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsMuted((m) => !m)}
                  aria-label="الصوت"
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-sky-300/20 bg-[#082240] text-[#BAE6FD] cursor-pointer"
                >
                  {isMuted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={isMuted ? 0 : volume}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setVolume(v);
                    setIsMuted(v === 0);
                  }}
                  className="w-20 accent-[#38BDF8] cursor-pointer"
                />
              </div>

              <button
                type="button"
                onClick={() => setSubtitlesEnabled((s) => !s)}
                className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  subtitlesEnabled
                    ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#BAE6FD]'
                    : 'border-sky-300/20 bg-[#082240] text-[#8DB2CF]'
                }`}
              >
                <Captions className="h-4 w-4" />
                <span>الترجمة</span>
              </button>

              {levels.length > 0 && (
                <select
                  value={currentLevel}
                  onChange={(e) => {
                    const idx = Number(e.target.value);
                    setCurrentLevel(idx);
                    if (hlsRef.current) hlsRef.current.currentLevel = idx;
                  }}
                  aria-label="دقة العرض"
                  className="min-h-[40px] rounded-lg border border-sky-300/20 bg-[#082240] px-2.5 py-1.5 text-xs font-mono-num text-[#E0F2FE] cursor-pointer"
                >
                  <option value={-1}>تلقائي</option>
                  {levels.map((l) => (
                    <option key={l.index} value={l.index}>
                      {l.label}
                    </option>
                  ))}
                </select>
              )}

              {typeof document !== 'undefined' && Boolean(document.pictureInPictureEnabled) && (
                <button
                  type="button"
                  onClick={handlePiP}
                  aria-label="صورة داخل صورة"
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-sky-300/20 bg-[#082240] text-[#BAE6FD] hover:border-[#38BDF8] cursor-pointer"
                >
                  <PictureInPicture2 className="h-4 w-4" />
                </button>
              )}

              <button
                type="button"
                onClick={handleFullscreen}
                aria-label="ملء الشاشة"
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-sky-300/20 bg-[#082240] text-[#BAE6FD] hover:border-[#38BDF8] cursor-pointer"
              >
                <Maximize2 className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Series Seasons & Episodes Panel */}
          {item.kind === 'series' && episodes.length > 0 && (
            <div className="rounded-2xl border border-sky-200/25 bg-[#0C2F54]/72 backdrop-blur-md p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-300/15 pb-3">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-[#38BDF8]" />
                  <h3 className="text-base font-bold text-[#F0F8FF]">المواسم والحلقات</h3>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {seasons.map((sNum) => (
                    <button
                      key={sNum}
                      type="button"
                      onClick={() => setSelectedSeason(sNum)}
                      className={`min-h-[36px] rounded-lg px-3.5 py-1.5 text-xs font-bold whitespace-nowrap cursor-pointer ${
                        selectedSeason === sNum
                          ? 'bg-[#38BDF8] text-[#041220]'
                          : 'border border-sky-300/20 bg-[#082240] text-[#C8E1F5] hover:border-[#38BDF8]'
                      }`}
                    >
                      الموسم {sNum}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {seasonEpisodes.map((ep) => {
                  const isCurrent = activeEpisode?.id === ep.id;
                  return (
                    <button
                      key={ep.id}
                      type="button"
                      onClick={() => setActiveEpisode(ep)}
                      className={`flex items-start gap-3 rounded-xl border p-3.5 text-right transition-colors cursor-pointer ${
                        isCurrent
                          ? 'border-[#38BDF8] bg-[#103E6E]/90'
                          : 'border-sky-300/15 bg-[#082240]/75 hover:border-sky-300/40'
                      }`}
                    >
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#041220]/70 font-mono-num text-sm font-bold text-[#7DD3FC] shrink-0">
                        {ep.episodeNumber}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-bold text-[#F0F8FF] truncate">{ep.titleAr}</p>
                          <span className="font-mono-num text-[11px] text-[#8DB2CF] shrink-0">
                            {ep.durationMins} د
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-[#A6CBE8] line-clamp-2">{ep.synopsis}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Title Info Card */}
        <aside className="lg:col-span-4 rounded-2xl border border-sky-200/25 bg-[#0C2F54]/75 backdrop-blur-md p-5 space-y-5">
          <div className="flex gap-4 items-start">
            <div className="w-24 shrink-0 overflow-hidden rounded-xl border border-sky-300/25">
              <PosterImage src={item.posterUrl} title={item.titleAr} originLabel={item.originLabel} />
            </div>
            <div className="min-w-0 flex-1 space-y-1.5">
              <h2 className="text-xl font-bold text-[#F0F8FF] [text-wrap:balance]">{item.titleAr}</h2>
              {item.titleOrig && (
                <p className="text-xs text-[#8DB2CF] truncate" dir="ltr">
                  {item.titleOrig}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#BAE6FD]">
                <span className="inline-flex items-center gap-1 font-mono-num font-bold text-amber-300">
                  <Star className="h-3.5 w-3.5 fill-amber-300" />
                  {item.rating.toFixed(1)}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">{item.year}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">{item.durationMins} د</span>
              </div>
              <p className="text-xs text-[#7DD3FC] font-semibold">
                {item.dubbingOrSub || item.originLabel}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onToggleWatchlist(item.id)}
            className={`w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold cursor-pointer transition-colors ${
              isInWatchlist
                ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
                : 'border-sky-300/25 bg-[#082240] text-[#E0F2FE] hover:border-[#38BDF8]'
            }`}
          >
            {isInWatchlist ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
            <span>{isInWatchlist ? 'مضاف إلى قائمتي' : 'أضف إلى قائمتي للمشاهدة'}</span>
          </button>

          <p className="text-sm leading-relaxed text-[#D7ECFC]">{item.synopsis}</p>

          <dl className="space-y-2.5 border-t border-sky-300/15 pt-4 text-xs">
            <div className="flex justify-between gap-3">
              <dt className="text-[#8DB2CF]">التصنيف</dt>
              <dd className="font-semibold text-[#F0F8FF]">{item.genreLabel}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[#8DB2CF]">اللغة / العرض</dt>
              <dd className="font-semibold text-[#F0F8FF]">{item.languageLabel || item.originLabel}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[#8DB2CF]">الدقة</dt>
              <dd className="font-mono-num font-bold text-[#7DD3FC]">{item.quality}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[#8DB2CF]">الإخراج</dt>
              <dd className="font-semibold text-[#F0F8FF] text-left">{item.director}</dd>
            </div>
            <div className="space-y-1 pt-1">
              <dt className="text-[#8DB2CF]">طاقم التمثيل</dt>
              <dd className="text-[#D7ECFC] leading-relaxed">{item.castText}</dd>
            </div>
          </dl>
        </aside>
      </div>

      {/* Related / Recommended Titles */}
      {detail?.related && detail.related.length > 0 && (
        <section className="space-y-4">
          <h3 className="text-lg font-bold text-[#F0F8FF]">أعمال مشابهة قد تعجبك</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {detail.related.map((rel) => (
              <button
                key={rel.id}
                type="button"
                onClick={() => onSelectRelated(rel.id)}
                className="group overflow-hidden rounded-xl border border-sky-300/20 bg-[#082240]/80 text-right transition-transform hover:-translate-y-0.5 hover:border-[#38BDF8] cursor-pointer"
              >
                <div className="relative overflow-hidden">
                  <PosterImage src={rel.posterUrl} title={rel.titleAr} originLabel={rel.originLabel} />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#041220]/90 via-transparent to-transparent" />
                  <span className="absolute bottom-2 right-2 font-mono-num text-[11px] font-bold text-[#7DD3FC]">
                    {rel.quality}
                  </span>
                </div>
                <div className="p-2.5 space-y-1">
                  <p className="text-xs font-bold text-[#F0F8FF] truncate">{rel.titleAr}</p>
                  <p className="text-[11px] text-[#8DB2CF] truncate">
                    {rel.originLabel} · {rel.year}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
