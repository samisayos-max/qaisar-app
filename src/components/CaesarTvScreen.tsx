import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Film,
  Layers,
  Maximize2,
  Pause,
  PictureInPicture2,
  Play,
  Radio,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { apiRequest, apiUrl } from '../api';
import type { TvCategoryItem, TvChannelItem, UserProfile, VodTitleItem } from '../types';
import { CaesarVodTheater, PosterImage } from './CaesarVodTheater';

interface CaesarTvScreenProps {
  user: UserProfile | null;
  sectionMode?: 'live' | 'cinema';
  onSwitchSection?: (next: 'live' | 'cinema') => void;
}

type TvHubMode = 'live' | 'all_vod' | 'movies' | 'series' | 'watchlist';

interface ChannelsResponse {
  channels: TvChannelItem[];
  total: number;
  page: number;
  totalPages: number;
  countsByScope: { arabic: number; all: number; featured: number };
  countsByCategory: Record<string, number>;
  categories: TvCategoryItem[];
  lastUpdatedAt: string | null;
}

interface VodListResponse {
  items: VodTitleItem[];
  featured: VodTitleItem[];
  total: number;
  page: number;
  totalPages: number;
  countsByKind: { all: number; movie: number; series: number };
  countsByOrigin: { all: number; arabic: number; foreign: number; dubbed: number };
  countsByGenre: Record<string, number>;
  genres: Array<{ key: string; label: string }>;
  origins: Array<{ key: string; label: string }>;
}

interface VodProgressRow {
  vod_id: number;
  episode_id: number | null;
  season_number: number;
  episode_number: number;
  position_seconds: number;
  duration_seconds: number;
  updated_at: string;
  title_ar: string;
  kind: 'movie' | 'series';
  origin_label: string;
  poster_url: string;
  quality: string;
}

const HERO_CINEMA_IMG = '/src/assets/images/caesar_tv_hero_cinema_1795538028222.jpg';

function ChannelLogo({
  src,
  name,
  className = 'h-10 w-12',
}: {
  src: string;
  name: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`${className} flex items-center justify-center rounded-lg border border-sky-300/20 bg-[#082240] text-[#7DD3FC] shrink-0`}
      >
        <Tv className="h-5 w-5" />
      </div>
    );
  }

  return (
    <div
      className={`${className} flex items-center justify-center overflow-hidden rounded-lg border border-sky-300/20 bg-[#06182E] p-1 shrink-0`}
    >
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="max-h-full max-w-full object-contain"
      />
    </div>
  );
}

export function CaesarTvScreen({
  user,
  sectionMode = 'live',
  onSwitchSection,
}: CaesarTvScreenProps) {
  const [hubMode, setHubMode] = useState<TvHubMode>(sectionMode === 'cinema' ? 'all_vod' : 'live');
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  useEffect(() => {
    setSelectedVod(null);
    setHubMode(sectionMode === 'cinema' ? 'all_vod' : 'live');
    setVodPage(1);
  }, [sectionMode]);

  // Live Satellite Channels State
  const [scope, setScope] = useState<'arabic' | 'all' | 'featured' | 'favorites'>('arabic');
  const [qualityFilter, setQualityFilter] = useState<'all' | 'hd'>('all');
  const [category, setCategory] = useState<string>('all');
  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedQuery, setDebouncedQuery] = useState<string>('');
  const [page, setPage] = useState<number>(1);

  const [channels, setChannels] = useState<TvChannelItem[]>([]);
  const [categories, setCategories] = useState<TvCategoryItem[]>([
    { key: 'all', label: 'كل التصنيفات' },
  ]);
  const [countsByScope, setCountsByScope] = useState({ arabic: 0, all: 0, featured: 0 });
  const [countsByCategory, setCountsByCategory] = useState<Record<string, number>>({});
  const [total, setTotal] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [loadingList, setLoadingList] = useState<boolean>(true);
  const [listError, setListError] = useState<string | null>(null);

  const [favorites, setFavorites] = useState<TvChannelItem[]>([]);
  const favoriteIds = useMemo(() => new Set(favorites.map((f) => f.id)), [favorites]);

  const [activeChannel, setActiveChannel] = useState<TvChannelItem | null>(null);
  const [useProxy, setUseProxy] = useState<boolean>(false);
  const [streamStatus, setStreamStatus] = useState<'idle' | 'loading' | 'playing' | 'error'>('idle');
  const [streamErrorText, setStreamErrorText] = useState<string>('');
  const [autoMutedByBrowser, setAutoMutedByBrowser] = useState<boolean>(false);

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [volume, setVolume] = useState<number>(0.85);
  const [levels, setLevels] = useState<Array<{ index: number; label: string }>>([]);
  const [currentLevel, setCurrentLevel] = useState<number>(-1);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const proxyTriedRef = useRef<boolean>(false);
  const proxyHostsRef = useRef<Set<string>>(new Set());
  const listReqSeqRef = useRef<number>(0);

  // VOD Movies & Series State
  const [vodOrigin, setVodOrigin] = useState<'all' | 'arabic' | 'foreign' | 'dubbed'>('all');
  const [vodGenre, setVodGenre] = useState<string>('all');
  const [vodSort, setVodSort] = useState<'featured' | 'rating' | 'latest' | 'views'>('featured');
  const [vodSearchInput, setVodSearchInput] = useState<string>('');
  const [vodDebouncedQuery, setVodDebouncedQuery] = useState<string>('');
  const [vodPage, setVodPage] = useState<number>(1);
  const [vodData, setVodData] = useState<VodListResponse | null>(null);
  const [vodFeatured, setVodFeatured] = useState<VodTitleItem[]>([]);
  const [loadingVod, setLoadingVod] = useState<boolean>(false);
  const [vodError, setVodError] = useState<string | null>(null);

  const [watchlist, setWatchlist] = useState<VodTitleItem[]>([]);
  const [watchProgress, setWatchProgress] = useState<VodProgressRow[]>([]);
  const watchlistIds = useMemo(() => new Set(watchlist.map((w) => w.id)), [watchlist]);

  // Selected VOD Theater View
  const [selectedVod, setSelectedVod] = useState<{
    vodId: number;
    episodeId?: number | null;
    positionSeconds?: number;
  } | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setVodDebouncedQuery(vodSearchInput.trim());
      setVodPage(1);
    }, 250);
    return () => window.clearTimeout(t);
  }, [vodSearchInput]);

  // Load user channel favorites & VOD watchlist/progress
  useEffect(() => {
    if (!user?.id) {
      setFavorites([]);
      setWatchlist([]);
      setWatchProgress([]);
      return;
    }
    let cancelled = false;
    apiRequest<{ favorites: TvChannelItem[] }>('/api/tv/favorites')
      .then((res) => {
        if (!cancelled && Array.isArray(res.favorites)) setFavorites(res.favorites);
      })
      .catch(() => {});

    apiRequest<{ watchlist: VodTitleItem[]; progress: VodProgressRow[] }>('/api/tv/vod/user/library')
      .then((res) => {
        if (!cancelled) {
          setWatchlist(Array.isArray(res.watchlist) ? res.watchlist : []);
          setWatchProgress(Array.isArray(res.progress) ? res.progress : []);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  // Fetch featured VOD spotlight once for Hero & Live tab preview
  useEffect(() => {
    apiRequest<VodListResponse>('/api/tv/vod?kind=all&limit=12')
      .then((res) => {
        setVodFeatured(res.featured?.length ? res.featured : res.items.slice(0, 6));
      })
      .catch(() => {});
  }, []);

  const loadChannels = useCallback(
    async (targetPage: number, append = false) => {
      const reqId = ++listReqSeqRef.current;
      if (scope === 'favorites') {
        setLoadingList(false);
        setListError(null);
        return;
      }
      setLoadingList(true);
      setListError(null);
      try {
        const params = new URLSearchParams({
          scope,
          category,
          quality: qualityFilter,
          q: debouncedQuery,
          page: String(targetPage),
          limit: '100',
        });
        const data = await apiRequest<ChannelsResponse>(`/api/tv/channels?${params.toString()}`);
        if (reqId !== listReqSeqRef.current) return;
        setChannels((prev) => (append ? [...prev, ...data.channels] : data.channels));
        setCategories(data.categories);
        setCountsByScope(data.countsByScope);
        setCountsByCategory(data.countsByCategory);
        setTotal(data.total);
        setTotalPages(data.totalPages);
        setActiveChannel((prevActive) => {
          if (prevActive) return prevActive;
          const first = data.channels[0] ?? null;
          if (first) {
            let firstHost = '';
            try {
              firstHost = new URL(first.streamUrl).hostname.toLowerCase();
            } catch {
              firstHost = '';
            }
            const shouldProxy =
              Boolean(first.requiresProxy) || (firstHost !== '' && proxyHostsRef.current.has(firstHost));
            proxyTriedRef.current = shouldProxy;
            setUseProxy(shouldProxy);
          }
          return first;
        });
      } catch (err) {
        if (reqId !== listReqSeqRef.current) return;
        setListError(err instanceof Error ? err.message : 'تعذر تحميل القنوات الفضائية.');
      } finally {
        if (reqId === listReqSeqRef.current) {
          setLoadingList(false);
        }
      }
    },
    [scope, category, qualityFilter, debouncedQuery]
  );

  useEffect(() => {
    void loadChannels(page, page > 1);
  }, [loadChannels, page]);

  // Fetch VOD catalog when in cinema library tabs
  const loadVod = useCallback(async () => {
    if (hubMode !== 'all_vod' && hubMode !== 'movies' && hubMode !== 'series') return;
    setLoadingVod(true);
    setVodError(null);
    try {
      const kind = hubMode === 'movies' ? 'movie' : hubMode === 'series' ? 'series' : 'all';
      const params = new URLSearchParams({
        kind,
        origin: vodOrigin,
        genre: vodGenre,
        sort: vodSort,
        q: vodDebouncedQuery,
        page: String(vodPage),
        limit: '36',
      });
      const res = await apiRequest<VodListResponse>(`/api/tv/vod?${params.toString()}`);
      setVodData(res);
    } catch (err) {
      setVodError(err instanceof Error ? err.message : 'تعذر تحميل مكتبة الأفلام والمسلسلات.');
    } finally {
      setLoadingVod(false);
    }
  }, [hubMode, vodOrigin, vodGenre, vodSort, vodDebouncedQuery, vodPage]);

  useEffect(() => {
    void loadVod();
  }, [loadVod]);

  const displayedChannels = useMemo(() => {
    if (scope !== 'favorites') return channels;
    const q = debouncedQuery.toLowerCase();
    return favorites.filter((ch) => {
      if (category !== 'all' && ch.category !== category) return false;
      if (q && !ch.name.toLowerCase().includes(q) && !ch.categoryLabel.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [scope, channels, favorites, category, debouncedQuery]);

  const getStreamHost = useCallback((url: string): string => {
    try {
      return new URL(url).hostname.toLowerCase();
    } catch {
      return '';
    }
  }, []);

  const selectChannel = useCallback(
    (ch: TvChannelItem) => {
      const host = getStreamHost(ch.streamUrl);
      const shouldProxy = Boolean(ch.requiresProxy) || (host !== '' && proxyHostsRef.current.has(host));
      proxyTriedRef.current = shouldProxy;
      setActiveChannel(ch);
      setUseProxy(shouldProxy);
      setLevels([]);
      setCurrentLevel(-1);
      setStreamErrorText('');
      setStreamStatus('loading');
      setAutoMutedByBrowser(false);
    },
    [getStreamHost]
  );

  const buildPlaybackUrl = useCallback((ch: TvChannelItem, proxyMode: boolean): string => {
    if (!proxyMode) return ch.streamUrl;
    const params = new URLSearchParams({ url: ch.streamUrl, ch: ch.id });
    return apiUrl(`/api/tv/proxy?${params.toString()}`);
  }, []);

  // Attach Live Satellite Video Playback (only when in Live mode & not in VOD Theater)
  useEffect(() => {
    if (hubMode !== 'live' || selectedVod) return;
    const video = videoRef.current;
    if (!video || !activeChannel) return;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const playbackUrl = buildPlaybackUrl(activeChannel, useProxy);
    const streamHost = getStreamHost(activeChannel.streamUrl);
    setStreamStatus('loading');
    setStreamErrorText('');

    let hasStartedPlaying = false;
    let waitingTimer: number | null = null;
    let mediaRecoverCount = 0;
    let networkRetryCount = 0;

    const attemptPlay = () => {
      video.play().catch(() => {
        if (!video.muted) {
          video.muted = true;
          setIsMuted(true);
          setAutoMutedByBrowser(true);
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

    const onPlayState = () => {
      setIsPlaying(!video.paused);
      if (!video.paused) {
        hasStartedPlaying = true;
        if (waitingTimer !== null) {
          window.clearTimeout(waitingTimer);
          waitingTimer = null;
        }
        setStreamStatus('playing');
      }
    };
    const onWaiting = () => {
      if (video.paused) return;
      if (!hasStartedPlaying) {
        setStreamStatus('loading');
        return;
      }
      if (waitingTimer === null) {
        waitingTimer = window.setTimeout(() => {
          waitingTimer = null;
          if (!video.paused && video.readyState < 3) {
            setStreamStatus('loading');
          }
        }, 850);
      }
    };
    const onPlaying = () => {
      hasStartedPlaying = true;
      if (waitingTimer !== null) {
        window.clearTimeout(waitingTimer);
        waitingTimer = null;
      }
      setIsPlaying(true);
      setStreamStatus('playing');
    };

    video.addEventListener('play', onPlayState);
    video.addEventListener('pause', onPlayState);
    video.addEventListener('waiting', onWaiting);
    video.addEventListener('playing', onPlaying);
    video.volume = volume;
    video.muted = isMuted;

    if (Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        startLevel: -1,
        capLevelToPlayerSize: true,
        abrEwmaDefaultEstimate: 1_500_000,
        abrBandWidthFactor: 0.85,
        abrBandWidthUpFactor: 0.7,
        maxBufferLength: 24,
        maxMaxBufferLength: 48,
        maxBufferSize: 60 * 1000 * 1000,
        maxBufferHole: 0.5,
        backBufferLength: 20,
        liveSyncDurationCount: 3,
        liveMaxLatencyDurationCount: 10,
        liveDurationInfinity: true,
        highBufferWatchdogPeriod: 2,
        nudgeOffset: 0.15,
        nudgeMaxRetry: 6,
        manifestLoadingTimeOut: useProxy ? 8000 : 4500,
        manifestLoadingMaxRetry: useProxy ? 3 : 1,
        manifestLoadingRetryDelay: 350,
        levelLoadingTimeOut: 6000,
        levelLoadingMaxRetry: 3,
        levelLoadingRetryDelay: 450,
        fragLoadingTimeOut: 12000,
        fragLoadingMaxRetry: 4,
        fragLoadingRetryDelay: 500,
      });
      hlsRef.current = hls;

      hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
        const parsedLevels = (data.levels || []).map((lvl, idx) => ({
          index: idx,
          label: lvl.height ? `${lvl.height}p` : `جودة ${idx + 1}`,
        }));
        setLevels(parsedLevels);
        setCurrentLevel(-1);
        attemptPlay();
      });

      hls.on(Hls.Events.LEVEL_SWITCHED, (_event, data) => {
        if (hls.autoLevelEnabled) {
          setCurrentLevel(-1);
        } else {
          setCurrentLevel(data.level);
        }
      });

      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) {
          if (data.details === Hls.ErrorDetails.BUFFER_STALLED_ERROR && hlsRef.current) {
            hlsRef.current.startLoad();
          }
          return;
        }
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          if (!useProxy && !proxyTriedRef.current) {
            if (streamHost) proxyHostsRef.current.add(streamHost);
            proxyTriedRef.current = true;
            setUseProxy(true);
            return;
          }
          if (networkRetryCount < 1) {
            networkRetryCount += 1;
            window.setTimeout(() => {
              if (hlsRef.current === hls) {
                hls.startLoad();
              }
            }, 450);
            return;
          }
        }
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRecoverCount < 2) {
          mediaRecoverCount += 1;
          if (mediaRecoverCount === 2) {
            hls.swapAudioCodec();
          }
          hls.recoverMediaError();
          return;
        }
        hls.destroy();
        hlsRef.current = null;
        setStreamStatus('error');
        setStreamErrorText(
          'تعذر تحميل البث المباشر لهذه القناة حالياً. يمكنك التجربة عبر خادم قيصر أو اختيار قناة أخرى.'
        );
      });

      hls.loadSource(playbackUrl);
      hls.attachMedia(video);
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = playbackUrl;
      attemptPlay();
    } else {
      video.src = playbackUrl;
      attemptPlay();
    }

    return () => {
      if (waitingTimer !== null) {
        window.clearTimeout(waitingTimer);
      }
      video.removeEventListener('play', onPlayState);
      video.removeEventListener('pause', onPlayState);
      video.removeEventListener('waiting', onWaiting);
      video.removeEventListener('playing', onPlaying);
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [activeChannel, useProxy, buildPlaybackUrl, getStreamHost, hubMode, selectedVod]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.volume = volume;
      videoRef.current.muted = isMuted;
    }
  }, [volume, isMuted]);

  const togglePlayPause = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) void video.play().catch(() => {});
    else video.pause();
  };

  const handleQualityChange = (lvlIndex: number) => {
    setCurrentLevel(lvlIndex);
    if (hlsRef.current) hlsRef.current.currentLevel = lvlIndex;
  };

  const handleFullscreen = () => {
    const el = playerContainerRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.();
  };

  const handlePiP = async () => {
    const video = videoRef.current;
    if (!video || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await video.requestPictureInPicture();
    } catch {
      // ignore
    }
  };

  const zapChannel = (delta: number) => {
    if (displayedChannels.length === 0) return;
    const idx = activeChannel ? displayedChannels.findIndex((c) => c.id === activeChannel.id) : -1;
    const nextIdx =
      idx === -1
        ? 0
        : (idx + delta + displayedChannels.length) % displayedChannels.length;
    selectChannel(displayedChannels[nextIdx]);
  };

  const toggleFavorite = async (ch: TvChannelItem) => {
    const currentlyFav = favoriteIds.has(ch.id);
    setFavorites((prev) => (currentlyFav ? prev.filter((f) => f.id !== ch.id) : [ch, ...prev]));
    if (user) {
      try {
        await apiRequest('/api/tv/favorites/toggle', {
          method: 'POST',
          body: JSON.stringify({ channel: ch }),
        });
      } catch {
        setFavorites((prev) =>
          currentlyFav ? [ch, ...prev] : prev.filter((f) => f.id !== ch.id)
        );
      }
    }
  };

  const toggleWatchlist = async (item: VodTitleItem | number) => {
    const vodId = typeof item === 'number' ? item : item.id;
    const currentlySaved = watchlistIds.has(vodId);
    if (typeof item !== 'number') {
      setWatchlist((prev) => (currentlySaved ? prev.filter((w) => w.id !== vodId) : [item, ...prev]));
    } else if (currentlySaved) {
      setWatchlist((prev) => prev.filter((w) => w.id !== vodId));
    }
    if (user) {
      try {
        await apiRequest('/api/tv/vod/watchlist/toggle', {
          method: 'POST',
          body: JSON.stringify({ vodId }),
        });
        if (typeof item === 'number' && !currentlySaved) {
          const lib = await apiRequest<{ watchlist: VodTitleItem[]; progress: VodProgressRow[] }>(
            '/api/tv/vod/user/library'
          );
          setWatchlist(lib.watchlist);
        }
      } catch {
        // revert silently
      }
    }
  };

  const openVodItem = (
    vodId: number,
    opts?: { episodeId?: number | null; positionSeconds?: number }
  ) => {
    setSelectedVod({
      vodId,
      episodeId: opts?.episodeId ?? null,
      positionSeconds: opts?.positionSeconds ?? 0,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // If user is inside the VOD Cinema Theater view
  if (selectedVod) {
    return (
      <CaesarVodTheater
        vodId={selectedVod.vodId}
        initialEpisodeId={selectedVod.episodeId}
        initialPositionSeconds={selectedVod.positionSeconds}
        user={user}
        isInWatchlist={watchlistIds.has(selectedVod.vodId)}
        onToggleWatchlist={(id) => void toggleWatchlist(id)}
        onSelectRelated={(id) => openVodItem(id)}
        onBack={() => setSelectedVod(null)}
      />
    );
  }

  const spotlightVod = vodFeatured[0] ?? null;

  return (
    <div className="space-y-8">
      {/* Cinematic Caesar TV Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-[#7DD3FC]/35 bg-[#082240] shadow-[0_20px_50px_rgba(2,12,27,0.65)]">
        <div className="absolute inset-0">
          {!heroImgFailed ? (
            <img
              src={HERO_CINEMA_IMG}
              alt="قاعة سينما قيصر واستوديو البث الفضائي السماوي"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="h-full w-full object-cover opacity-55"
            />
          ) : (
            <div className="h-full w-full bg-gradient-to-br from-[#0F3966] via-[#082240] to-[#041220]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-l from-[#041220]/95 via-[#071D36]/82 to-[#041220]/70" />
        </div>

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6 p-6 sm:p-8">
          <div className="space-y-3 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#7DD3FC]">
              <Radio className="h-3.5 w-3.5" />
              {sectionMode === 'live' ? (
                <>
                  <span>بث فضائي مباشر HD / FHD</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">
                    {countsByScope.arabic.toLocaleString('en-US')} قناة عربية
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">
                    {countsByScope.all.toLocaleString('en-US')} قناة عالمية
                  </span>
                </>
              ) : (
                <>
                  <span>مكتبة قيصر السينمائية</span>
                  <span aria-hidden="true">·</span>
                  <span>أفلام ومسلسلات عربية</span>
                  <span aria-hidden="true">·</span>
                  <span>أجنبية مترجمة ومدبلجة للعربية</span>
                </>
              )}
            </div>

            <h1 className="text-3xl sm:text-4xl font-bold text-[#F0F8FF] [text-wrap:balance]">
              {sectionMode === 'live'
                ? 'قيصر TV — مشاهدة القنوات الفضائية المباشرة'
                : 'قيصر سينما — مكتبة المسلسلات والأفلام العربية والأجنبية'}
            </h1>

            <p className="text-sm sm:text-base leading-relaxed text-[#D7ECFC]">
              {sectionMode === 'live'
                ? 'شاهد القنوات الفضائية العربية والعالمية بجودة عالية HD وFHD مع التبديل السريع بين القنوات، دعم خادم قيصر السحابي، وقائمة المفضلة.'
                : 'تصفح مكتبة ضخمة من الأفلام والمسلسلات العربية والأجنبية المترجمة والأعمال المدبلجة للعربية بدقة عالية مع مواسم وحلقات كاملة.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {sectionMode === 'cinema' && spotlightVod && (
              <button
                type="button"
                onClick={() => openVodItem(spotlightVod.id)}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#38BDF8] px-5 py-2.5 text-xs font-bold text-[#041220] shadow-[0_0_24px_rgba(56,189,248,0.35)] hover:bg-[#7DD3FC] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>شاهد الآن: {spotlightVod.titleAr}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (sectionMode === 'live') {
                  onSwitchSection?.('cinema');
                } else {
                  onSwitchSection?.('live');
                }
              }}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-[#7DD3FC]/40 bg-[#0C2F54]/85 px-4 py-2.5 text-xs font-bold text-[#E0F2FE] hover:border-[#38BDF8] transition-colors cursor-pointer whitespace-nowrap"
            >
              {sectionMode === 'live' ? (
                <>
                  <Film className="h-4 w-4 text-[#7DD3FC]" />
                  <span>فتح مكتبة المسلسلات والأفلام</span>
                </>
              ) : (
                <>
                  <Tv className="h-4 w-4 text-[#7DD3FC]" />
                  <span>العودة إلى قيصر TV (القنوات المباشرة)</span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Section Toolbar Switcher */}
      {sectionMode === 'cinema' && (
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-sky-300/15 pb-4">
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-sky-300/20 bg-[#082240]/90 p-1.5">
            {(
              [
                ['all_vod', 'الكل (أفلام ومسلسلات)', Sparkles],
                ['movies', 'الأفلام', Film],
                ['series', 'المسلسلات', Clapperboard],
                ['watchlist', 'قائمتي والمتابعة', Bookmark],
              ] as const
            ).map(([modeKey, label, Icon]) => {
              const active = hubMode === modeKey;
              return (
                <button
                  key={modeKey}
                  type="button"
                  onClick={() => {
                    setHubMode(modeKey);
                    setVodPage(1);
                  }}
                  className={`min-h-[40px] inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#38BDF8] text-[#041220]'
                      : 'text-[#9CC0DF] hover:text-[#F0F8FF]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <div className="text-xs text-[#8DB2CF]">
            {hubMode === 'all_vod' && (
              <span>جميع الأفلام والمسلسلات العربية والأجنبية والمدبلجة بدقة 4K &amp; FHD</span>
            )}
            {hubMode === 'movies' && (
              <span>أفلام عربية · أجنبية مترجمة · مدبلجة للعربية بدقة 4K &amp; FHD</span>
            )}
            {hubMode === 'series' && (
              <span>مسلسلات عربية وخليجية وشامية · أجنبية · تركية وكورية مدبلجة</span>
            )}
            {hubMode === 'watchlist' && (
              <span>الأعمال المحفوظة وسجل متابعة المشاهدة</span>
            )}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 1: LIVE SATELLITE TV CHANNELS                                   */}
      {/* ==================================================================== */}
      {hubMode === 'live' && (
        <div className="space-y-8">
          {/* Scope & High Quality Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-sky-300/20 bg-[#082240]/85 p-1">
              {(
                [
                  ['arabic', `القنوات العربية (${countsByScope.arabic})`],
                  ['all', `كل القنوات العالمية (${countsByScope.all.toLocaleString('en-US')})`],
                  ['featured', `باقة HD المميزة (${countsByScope.featured})`],
                  ['favorites', `المفضلة (${favorites.length})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setScope(key);
                    setPage(1);
                  }}
                  className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    scope === key
                      ? 'bg-[#38BDF8] text-[#041220] font-bold'
                      : 'text-[#8DB2CF] hover:text-[#F0F8FF]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 rounded-xl border border-sky-300/20 bg-[#082240]/85 p-1">
              <button
                type="button"
                onClick={() => {
                  setQualityFilter('all');
                  setPage(1);
                }}
                className={`min-h-[36px] rounded-lg px-3 py-1 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  qualityFilter === 'all'
                    ? 'bg-[#124273] text-[#F0F8FF] font-bold'
                    : 'text-[#8DB2CF] hover:text-[#F0F8FF]'
                }`}
              >
                جميع الجودات
              </button>
              <button
                type="button"
                onClick={() => {
                  setQualityFilter('hd');
                  setPage(1);
                }}
                className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  qualityFilter === 'hd'
                    ? 'bg-[#38BDF8] text-[#041220] font-bold'
                    : 'text-[#8DB2CF] hover:text-[#F0F8FF]'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>HD / FHD عالية الجودة</span>
              </button>
            </div>
          </div>

          {/* Main Broadcast Workspace: 8-Col Player + 4-Col Directory */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Video Broadcast Stage */}
            <div className="lg:col-span-8 space-y-4">
              <div
                ref={playerContainerRef}
                className="relative aspect-video w-full overflow-hidden rounded-2xl border border-[#7DD3FC]/35 bg-[#020914] shadow-[0_20px_50px_rgba(2,12,27,0.75)]"
              >
                <video
                  ref={videoRef}
                  playsInline
                  controls
                  className="h-full w-full object-contain bg-black"
                />

                {autoMutedByBrowser && isMuted && streamStatus === 'playing' && (
                  <button
                    type="button"
                    onClick={() => {
                      if (videoRef.current) {
                        videoRef.current.muted = false;
                        if (volume === 0) setVolume(0.85);
                      }
                      setIsMuted(false);
                      setAutoMutedByBrowser(false);
                    }}
                    className="absolute top-3 left-3 z-20 inline-flex items-center gap-1.5 rounded-lg border border-[#38BDF8]/50 bg-[#041220]/90 px-3 py-2 text-xs font-bold text-[#BAE6FD] hover:bg-[#38BDF8] hover:text-[#041220] transition-colors cursor-pointer"
                  >
                    <Volume2 className="h-4 w-4" />
                    <span>اضغط لتشغيل الصوت</span>
                  </button>
                )}

                {streamStatus === 'loading' && activeChannel && (
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-[#020914]/75 backdrop-blur-xs p-6 text-center">
                    <RefreshCw className="h-9 w-9 text-[#38BDF8] animate-spin" />
                    <p className="mt-3 text-sm font-bold text-[#F0F8FF]">
                      جاري الاتصال ببث «{activeChannel.name}»...
                    </p>
                    <p className="mt-1 text-xs text-[#8DB2CF]">
                      {useProxy ? 'عبر خادم قيصر السريع المستقر' : 'اتصال مباشر فائق السرعة'}
                    </p>
                  </div>
                )}

                {streamStatus === 'error' && activeChannel && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#041220]/92 p-6 text-center space-y-4">
                    <ChannelLogo
                      src={activeChannel.logoUrl}
                      name={activeChannel.name}
                      className="h-14 w-20"
                    />
                    <div className="max-w-md space-y-1.5">
                      <p className="text-base font-bold text-[#F0F8FF]">{activeChannel.name}</p>
                      <p className="text-xs leading-relaxed text-red-200">{streamErrorText}</p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          proxyTriedRef.current = true;
                          setUseProxy((prev) => !prev);
                          setStreamStatus('loading');
                        }}
                        className="min-h-[40px] rounded-lg bg-[#38BDF8] px-4 py-2 text-xs font-bold text-[#041220] hover:bg-[#7DD3FC] cursor-pointer whitespace-nowrap"
                      >
                        {useProxy ? 'إعادة المحاولة بالبث المباشر' : 'تشغيل عبر خادم قيصر TV'}
                      </button>
                      <button
                        type="button"
                        onClick={() => zapChannel(1)}
                        className="min-h-[40px] rounded-lg border border-sky-300/25 bg-[#0C2F54] px-4 py-2 text-xs font-semibold text-[#E0F2FE] hover:bg-[#134273] cursor-pointer whitespace-nowrap"
                      >
                        القناة التالية
                      </button>
                    </div>
                  </div>
                )}

                {!activeChannel && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#041220] p-6 text-center">
                    <Tv className="h-12 w-12 text-[#38BDF8]/70" />
                    <p className="mt-3 text-sm text-[#C8E1F5]">
                      اختر قناة من القائمة لبدء المشاهدة المباشرة.
                    </p>
                  </div>
                )}
              </div>

              {activeChannel && (
                <div className="rounded-xl border border-sky-200/25 bg-[#0C2F54]/72 backdrop-blur-md p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <ChannelLogo src={activeChannel.logoUrl} name={activeChannel.name} />
                      <div className="min-w-0">
                        <h2 className="text-base sm:text-lg font-bold text-[#F0F8FF] truncate">
                          {activeChannel.name}
                        </h2>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#8DB2CF]">
                          <span>{activeChannel.categoryLabel}</span>
                          {activeChannel.country && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-num">{activeChannel.country}</span>
                            </>
                          )}
                          {activeChannel.quality && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-num text-[#7DD3FC]">
                                {activeChannel.quality}
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{useProxy ? 'وضع الخادم الوسيط' : 'بث مباشر'}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleFavorite(activeChannel)}
                        className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                          favoriteIds.has(activeChannel.id)
                            ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
                            : 'border-sky-300/20 bg-[#082240]/80 text-[#C8E1F5] hover:border-[#38BDF8]'
                        }`}
                      >
                        <Star
                          className={`h-3.5 w-3.5 ${
                            favoriteIds.has(activeChannel.id) ? 'fill-amber-300 text-amber-300' : ''
                          }`}
                        />
                        <span>{favoriteIds.has(activeChannel.id) ? 'في المفضلة' : 'مفضلة'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setUseProxy((v) => !v)}
                        className="min-h-[38px] rounded-lg border border-sky-300/20 bg-[#082240]/80 px-3 py-1.5 text-xs font-semibold text-[#BAE6FD] hover:border-[#38BDF8] cursor-pointer whitespace-nowrap"
                      >
                        {useProxy ? 'التحويل للبث المباشر' : 'تفعيل خادم الوسيط'}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-sky-300/15 pt-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => zapChannel(-1)}
                        aria-label="القناة السابقة"
                        className="min-h-[38px] inline-flex items-center gap-1 rounded-lg border border-sky-300/20 bg-[#082240] px-3 py-1.5 text-xs font-semibold text-[#E0F2FE] hover:border-[#38BDF8] cursor-pointer"
                      >
                        <ChevronRight className="h-4 w-4" />
                        <span>السابقة</span>
                      </button>

                      <button
                        type="button"
                        onClick={togglePlayPause}
                        className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-[#38BDF8] px-4 py-1.5 text-xs font-bold text-[#041220] hover:bg-[#7DD3FC] cursor-pointer"
                      >
                        {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                        <span>{isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => zapChannel(1)}
                        aria-label="القناة التالية"
                        className="min-h-[38px] inline-flex items-center gap-1 rounded-lg border border-sky-300/20 bg-[#082240] px-3 py-1.5 text-xs font-semibold text-[#E0F2FE] hover:border-[#38BDF8] cursor-pointer"
                      >
                        <span>التالية</span>
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setIsMuted((m) => !m)}
                          aria-label={isMuted ? 'إلغاء كتم الصوت' : 'كتم الصوت'}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-sky-300/20 bg-[#082240] text-[#BAE6FD] cursor-pointer"
                        >
                          {isMuted || volume === 0 ? (
                            <VolumeX className="h-4 w-4" />
                          ) : (
                            <Volume2 className="h-4 w-4" />
                          )}
                        </button>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={isMuted ? 0 : volume}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setVolume(val);
                            setIsMuted(val === 0);
                          }}
                          className="w-20 accent-[#38BDF8] cursor-pointer"
                        />
                      </div>

                      {levels.length > 0 && (
                        <select
                          value={currentLevel}
                          onChange={(e) => handleQualityChange(Number(e.target.value))}
                          aria-label="دقة البث"
                          className="min-h-[38px] rounded-lg border border-sky-300/20 bg-[#082240] px-2.5 py-1 text-xs font-mono-num text-[#E0F2FE] cursor-pointer"
                        >
                          <option value={-1}>تلقائي</option>
                          {levels.map((lvl) => (
                            <option key={lvl.index} value={lvl.index}>
                              {lvl.label}
                            </option>
                          ))}
                        </select>
                      )}

                      {typeof document !== 'undefined' &&
                        Boolean(document.pictureInPictureEnabled) && (
                          <button
                            type="button"
                            onClick={handlePiP}
                            aria-label="صورة داخل صورة"
                            className="flex h-9 w-9 items-center justify-center rounded-lg border border-sky-300/20 bg-[#082240] text-[#BAE6FD] hover:border-[#38BDF8] cursor-pointer"
                          >
                            <PictureInPicture2 className="h-4 w-4" />
                          </button>
                        )}

                      <button
                        type="button"
                        onClick={handleFullscreen}
                        aria-label="ملء الشاشة"
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-sky-300/20 bg-[#082240] text-[#BAE6FD] hover:border-[#38BDF8] cursor-pointer"
                      >
                        <Maximize2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Channel Directory Sidebar */}
            <aside className="lg:col-span-4 rounded-2xl border border-sky-200/25 bg-[#0C2F54]/72 backdrop-blur-md p-4 space-y-4">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8DB2CF]" />
                  <input
                    type="search"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="ابحث عن قناة (الجزيرة، العربية، رياضة...)"
                    className="w-full rounded-lg border border-sky-300/20 bg-[#082240]/85 pr-9 pl-3 py-2 text-xs text-[#F0F8FF] placeholder:text-[#7AA3C4] focus:border-[#38BDF8] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPage(1);
                    void loadChannels(1, false);
                  }}
                  aria-label="تحديث القنوات"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-sky-300/20 bg-[#082240] text-[#BAE6FD] hover:border-[#38BDF8] cursor-pointer shrink-0"
                >
                  <RefreshCw className={`h-4 w-4 ${loadingList ? 'animate-spin' : ''}`} />
                </button>
              </div>

              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {categories.map((cat) => {
                  const cnt =
                    scope === 'favorites'
                      ? cat.key === 'all'
                        ? favorites.length
                        : favorites.filter((f) => f.category === cat.key).length
                      : countsByCategory[cat.key] ?? 0;
                  if (cat.key !== 'all' && cnt === 0) return null;
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => {
                        setCategory(cat.key);
                        setPage(1);
                      }}
                      className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        category === cat.key
                          ? 'bg-[#38BDF8] text-[#041220] font-bold'
                          : 'border border-sky-300/20 bg-[#082240]/75 text-[#C8E1F5] hover:border-[#38BDF8]'
                      }`}
                    >
                      {cat.label} ({cnt.toLocaleString('en-US')})
                    </button>
                  );
                })}
              </div>

              {listError && (
                <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
                  {listError}
                </div>
              )}

              <div className="max-h-[540px] overflow-y-auto space-y-1.5 pl-1">
                {loadingList && displayedChannels.length === 0 ? (
                  <div className="py-12 text-center text-xs text-[#8DB2CF]">
                    جاري جلب القنوات الفضائية المباشرة...
                  </div>
                ) : displayedChannels.length === 0 ? (
                  <div className="py-12 text-center text-xs text-[#8DB2CF]">
                    لا توجد قنوات مطابقة للبحث الحالي.
                  </div>
                ) : (
                  displayedChannels.map((ch) => {
                    const isSelected = activeChannel?.id === ch.id;
                    const isFav = favoriteIds.has(ch.id);
                    return (
                      <div
                        key={ch.id}
                        className={`flex items-center gap-2.5 rounded-xl border p-2 transition-colors ${
                          isSelected
                            ? 'border-[#38BDF8] bg-[#103E6E]/90'
                            : 'border-sky-300/15 bg-[#082240]/70 hover:border-sky-300/35'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => selectChannel(ch)}
                          className="flex flex-1 items-center gap-3 min-w-0 text-right cursor-pointer"
                        >
                          <ChannelLogo src={ch.logoUrl} name={ch.name} className="h-9 w-11" />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-[#F0F8FF] truncate">{ch.name}</p>
                            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#8DB2CF]">
                              <span className="truncate">{ch.categoryLabel}</span>
                              {ch.country && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono-num">{ch.country}</span>
                                </>
                              )}
                              {ch.quality && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono-num text-[#7DD3FC]">{ch.quality}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => toggleFavorite(ch)}
                          aria-label={isFav ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-[#8DB2CF] hover:text-amber-300 cursor-pointer shrink-0"
                        >
                          <Star
                            className={`h-3.5 w-3.5 ${isFav ? 'fill-amber-300 text-amber-300' : ''}`}
                          />
                        </button>
                      </div>
                    );
                  })
                )}

                {scope !== 'favorites' && page < totalPages && (
                  <button
                    type="button"
                    disabled={loadingList}
                    onClick={() => setPage((p) => p + 1)}
                    className="w-full min-h-[40px] rounded-xl border border-sky-300/25 bg-[#082240] py-2 text-xs font-bold text-[#BAE6FD] hover:border-[#38BDF8] disabled:opacity-50 cursor-pointer"
                  >
                    {loadingList
                      ? 'جاري التحميل...'
                      : `تحميل المزيد (${displayedChannels.length} / ${total.toLocaleString('en-US')})`}
                  </button>
                )}
              </div>
            </aside>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2 & 3: MOVIES & SERIES CINEMA LIBRARY                            */}
      {/* ==================================================================== */}
      {(hubMode === 'all_vod' || hubMode === 'movies' || hubMode === 'series') && (
        <div className="space-y-6">
          {/* Origin (Arabic / Foreign / Dubbed) + Search + Sort Bar */}
          <div className="rounded-2xl border border-sky-200/25 bg-[#0C2F54]/72 backdrop-blur-md p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Origin Filter Tabs */}
              <div className="flex flex-wrap items-center gap-1 rounded-xl border border-sky-300/20 bg-[#082240]/85 p-1">
                {(
                  [
                    ['all', `الكل (${vodData?.countsByOrigin.all ?? 0})`],
                    ['arabic', `عربية (${vodData?.countsByOrigin.arabic ?? 0})`],
                    ['foreign', `أجنبية مترجمة (${vodData?.countsByOrigin.foreign ?? 0})`],
                    ['dubbed', `مدبلجة للعربية (${vodData?.countsByOrigin.dubbed ?? 0})`],
                  ] as const
                ).map(([originKey, label]) => (
                  <button
                    key={originKey}
                    type="button"
                    onClick={() => {
                      setVodOrigin(originKey);
                      setVodPage(1);
                    }}
                    className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      vodOrigin === originKey
                        ? 'bg-[#38BDF8] text-[#041220] font-bold'
                        : 'text-[#8DB2CF] hover:text-[#F0F8FF]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Search + Sort */}
              <div className="flex flex-wrap items-center gap-2 flex-1 sm:flex-initial justify-end">
                <div className="relative min-w-[220px] flex-1 sm:flex-initial">
                  <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8DB2CF]" />
                  <input
                    type="search"
                    value={vodSearchInput}
                    onChange={(e) => setVodSearchInput(e.target.value)}
                    placeholder={
                      hubMode === 'movies'
                        ? 'ابحث عن فيلم، مخرج، ممثل...'
                        : 'ابحث عن مسلسل، مخرج، ممثل...'
                    }
                    className="w-full rounded-lg border border-sky-300/20 bg-[#082240]/90 pr-9 pl-3 py-2 text-xs text-[#F0F8FF] placeholder:text-[#7AA3C4] focus:border-[#38BDF8] focus:outline-none"
                  />
                </div>

                <select
                  value={vodSort}
                  onChange={(e) => {
                    setVodSort(e.target.value as typeof vodSort);
                    setVodPage(1);
                  }}
                  aria-label="ترتيب النتائج"
                  className="min-h-[38px] rounded-lg border border-sky-300/20 bg-[#082240] px-3 py-1.5 text-xs text-[#E0F2FE] cursor-pointer"
                >
                  <option value="featured">المميزة أولاً</option>
                  <option value="rating">الأعلى تقييماً</option>
                  <option value="latest">الأحدث إصداراً</option>
                  <option value="views">الأكثر مشاهدة</option>
                </select>
              </div>
            </div>

            {/* Genre Filter Bar */}
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {(vodData?.genres || []).map((g) => {
                const cnt = vodData?.countsByGenre[g.key] ?? 0;
                if (g.key !== 'all' && cnt === 0) return null;
                return (
                  <button
                    key={g.key}
                    type="button"
                    onClick={() => {
                      setVodGenre(g.key);
                      setVodPage(1);
                    }}
                    className={`min-h-[36px] rounded-lg px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      vodGenre === g.key
                        ? 'bg-[#38BDF8] text-[#041220] font-bold'
                        : 'border border-sky-300/20 bg-[#082240]/75 text-[#C8E1F5] hover:border-[#38BDF8]'
                    }`}
                  >
                    {g.label} ({cnt.toLocaleString('en-US')})
                  </button>
                );
              })}
            </div>
          </div>

          {vodError && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-xs text-red-200">
              {vodError}
            </div>
          )}

          {loadingVod && !vodData ? (
            <div className="rounded-2xl border border-sky-300/20 bg-[#0C2F54]/60 p-12 text-center space-y-3">
              <RefreshCw className="h-8 w-8 text-[#38BDF8] animate-spin mx-auto" />
              <p className="text-xs text-[#BAE6FD]">جاري تحميل المكتبة السينمائية...</p>
            </div>
          ) : (vodData?.items || []).length === 0 ? (
            <div className="rounded-2xl border border-sky-300/20 bg-[#0C2F54]/60 p-12 text-center space-y-3">
              <Film className="h-10 w-10 text-[#38BDF8]/70 mx-auto" />
              <p className="text-sm text-[#D7ECFC]">لا توجد أعمال مطابقة لخيارات التصفية الحالية.</p>
              <button
                type="button"
                onClick={() => {
                  setVodOrigin('all');
                  setVodGenre('all');
                  setVodSearchInput('');
                }}
                className="min-h-[38px] rounded-lg bg-[#38BDF8] px-4 py-2 text-xs font-bold text-[#041220] cursor-pointer"
              >
                عرض جميع الأعمال
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
              {(vodData?.items || []).map((item) => (
                <VodPosterCard
                  key={item.id}
                  item={item}
                  inWatchlist={watchlistIds.has(item.id)}
                  onOpen={() => openVodItem(item.id)}
                  onToggleWatchlist={() => void toggleWatchlist(item)}
                />
              ))}
            </div>
          )}

          {vodData && vodPage < vodData.totalPages && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setVodPage((p) => p + 1)}
                className="min-h-[42px] rounded-xl border border-sky-300/25 bg-[#082240] px-6 py-2 text-xs font-bold text-[#BAE6FD] hover:border-[#38BDF8] cursor-pointer"
              >
                عرض المزيد
              </button>
            </div>
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 4: WATCHLIST & CONTINUE WATCHING                                 */}
      {/* ==================================================================== */}
      {hubMode === 'watchlist' && (
        <div className="space-y-8">
          {/* Continue Watching */}
          <section className="space-y-4">
            <h2 className="text-xl font-bold text-[#F0F8FF]">متابعة المشاهدة</h2>
            {!user ? (
              <div className="rounded-xl border border-sky-300/20 bg-[#0C2F54]/70 p-6 text-sm text-[#C8E1F5]">
                سجّل الدخول لحفظ تقدم المشاهدة وقائمة أفلامك وقنواتك المفضلة عبر جميع أجهزتك.
              </div>
            ) : watchProgress.length === 0 ? (
              <div className="rounded-xl border border-sky-300/20 bg-[#0C2F54]/70 p-6 text-sm text-[#8DB2CF]">
                لم تبدأ بمشاهدة أي فيلم أو مسلسل بعد. اختر عملاً من مكتبة السينما ليظهر هنا تلقائياً.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {watchProgress.map((p) => {
                  const pct =
                    p.duration_seconds > 0
                      ? Math.min(100, Math.round((p.position_seconds / p.duration_seconds) * 100))
                      : 10;
                  return (
                    <button
                      key={p.vod_id}
                      type="button"
                      onClick={() =>
                        openVodItem(p.vod_id, {
                          episodeId: p.episode_id,
                          positionSeconds: p.position_seconds,
                        })
                      }
                      className="flex items-center gap-4 rounded-xl border border-sky-300/20 bg-[#082240]/85 p-3 text-right hover:border-[#38BDF8] cursor-pointer"
                    >
                      <div className="w-16 shrink-0 overflow-hidden rounded-lg">
                        <PosterImage src={p.poster_url} title={p.title_ar} />
                      </div>
                      <div className="min-w-0 flex-1 space-y-2">
                        <p className="text-sm font-bold text-[#F0F8FF] truncate">{p.title_ar}</p>
                        <p className="text-xs text-[#8DB2CF]">
                          {p.kind === 'series'
                            ? `الموسم ${p.season_number} · الحلقة ${p.episode_number}`
                            : p.origin_label}
                        </p>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#041220]">
                          <div
                            className="h-full bg-[#38BDF8]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Saved Watchlist Movies & Series */}
          <section className="space-y-4">
            <h2 className="text-xl font-bold text-[#F0F8FF]">
              الأفلام والمسلسلات المحفوظة ({watchlist.length})
            </h2>
            {watchlist.length === 0 ? (
              <p className="text-sm text-[#8DB2CF]">
                لا توجد أعمال محفوظة في قائمتك بعد. اضغط على أيقونة الحفظ على أي فيلم أو مسلسل لإضافته هنا.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                {watchlist.map((item) => (
                  <VodPosterCard
                    key={item.id}
                    item={item}
                    inWatchlist
                    onOpen={() => openVodItem(item.id)}
                    onToggleWatchlist={() => void toggleWatchlist(item)}
                  />
                ))}
              </div>
            )}
          </section>

          {/* Favorite Channels */}
          <section className="space-y-4">
            <h2 className="text-xl font-bold text-[#F0F8FF]">
              القنوات الفضائية المفضلة ({favorites.length})
            </h2>
            {favorites.length === 0 ? (
              <p className="text-sm text-[#8DB2CF]">
                لا توجد قنوات مفضلة محفوظة بعد.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {favorites.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      selectChannel(ch);
                      setHubMode('live');
                      onSwitchSection?.('live');
                    }}
                    className="flex items-center gap-3 rounded-xl border border-sky-300/20 bg-[#082240]/85 p-3 text-right hover:border-[#38BDF8] cursor-pointer"
                  >
                    <ChannelLogo src={ch.logoUrl} name={ch.name} />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-[#F0F8FF] truncate">{ch.name}</p>
                      <p className="mt-0.5 text-[11px] text-[#8DB2CF] truncate">
                        {ch.categoryLabel} {ch.quality ? `· ${ch.quality}` : ''}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function VodPosterCard({
  item,
  inWatchlist,
  onOpen,
  onToggleWatchlist,
}: {
  item: VodTitleItem;
  inWatchlist: boolean;
  onOpen: () => void;
  onToggleWatchlist: () => void;
}) {
  return (
    <div className="group flex flex-col overflow-hidden rounded-xl border border-sky-300/20 bg-[#082240]/85 transition-transform duration-200 hover:-translate-y-0.5 hover:border-[#38BDF8]">
      <div className="relative overflow-hidden">
        <button
          type="button"
          onClick={onOpen}
          className="block w-full text-right cursor-pointer"
          aria-label={`مشاهدة ${item.titleAr}`}
        >
          <PosterImage src={item.posterUrl} title={item.titleAr} originLabel={item.originLabel} />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#041220]/95 via-transparent to-transparent" />
          <div className="pointer-events-none absolute bottom-2.5 right-2.5 left-2.5 flex items-center justify-between gap-2 text-[11px]">
            <span className="font-mono-num font-bold text-[#7DD3FC]">{item.quality}</span>
            <span className="inline-flex items-center gap-1 font-mono-num font-bold text-amber-300">
              <Star className="h-3 w-3 fill-amber-300" />
              {item.rating.toFixed(1)}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={onToggleWatchlist}
          aria-label={inWatchlist ? 'إزالة من قائمتي' : 'حفظ في قائمتي'}
          className="absolute top-2 left-2 flex h-9 w-9 items-center justify-center rounded-lg bg-[#041220]/80 text-[#E0F2FE] hover:text-amber-300 cursor-pointer"
        >
          {inWatchlist ? (
            <BookmarkCheck className="h-4 w-4 text-amber-300" />
          ) : (
            <Bookmark className="h-4 w-4" />
          )}
        </button>
      </div>

      <button
        type="button"
        onClick={onOpen}
        className="flex flex-1 flex-col justify-between p-3 text-right cursor-pointer space-y-1.5"
      >
        <h3 className="text-xs sm:text-sm font-bold text-[#F0F8FF] line-clamp-1 group-hover:text-[#7DD3FC] transition-colors">
          {item.titleAr}
        </h3>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#8DB2CF]">
          <span>{item.originLabel}</span>
          <span aria-hidden="true">·</span>
          <span>{item.genreLabel}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-num">{item.year}</span>
        </div>
        {item.kind === 'series' && (item.seasonsCount ?? 0) > 0 && (
          <div className="flex items-center gap-1 text-[11px] text-[#7DD3FC]">
            <Layers className="h-3 w-3" />
            <span className="font-mono-num">
              {item.seasonsCount} مواسم · {item.episodesCount} حلقات
            </span>
          </div>
        )}
      </button>
    </div>
  );
}
