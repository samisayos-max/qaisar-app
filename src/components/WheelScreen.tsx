import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Coins, Disc3, Eye, ShieldAlert, Sparkles, X } from 'lucide-react';
import { apiRequest } from '../api';
import type { UserProfile, WheelSegment, WheelSpinRow } from '../types';
import { UfoSaucerIcon } from './UfoMotif';

interface WheelScreenProps {
  user: UserProfile | null;
  onUserUpdated: (user: UserProfile) => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
}

const CARD_WIDTH = 196;
const CARD_GAP = 14;
const STEP = CARD_WIDTH + CARD_GAP;
const REPEATS = 10;

function isBetterLuckLabel(label: string): boolean {
  return /حظ\s*أوفر/i.test(label);
}

function getSegmentImageUrl(
  seg: Pick<WheelSegment, 'image_url' | 'coin_reward' | 'spins_reward' | 'label'>
): string {
  if (seg.image_url && seg.image_url.trim()) {
    return seg.image_url.trim();
  }
  if (seg.coin_reward >= 500) return '/src/assets/images/caesar_treasure_vault_1795310463626.jpg';
  if (seg.coin_reward >= 100) return '/src/assets/images/caesar_gold_bullion_1795310463037.jpg';
  if (seg.coin_reward > 0) return '/src/assets/images/prize_one_coin_1795324251749.jpg';
  if (seg.spins_reward > 0) return '/src/assets/images/prize_spin_again_1795324252172.jpg';
  if (isBetterLuckLabel(seg.label)) return '/src/assets/images/prize_better_luck_1795324252291.jpg';
  return '/src/assets/images/ufo_prize_capsule_1795323639990.jpg';
}

function formatRewardText(
  seg: Pick<WheelSegment, 'coin_reward' | 'spins_reward' | 'label'>
): string {
  const parts: string[] = [];
  if (seg.coin_reward > 0) parts.push(`+${seg.coin_reward.toLocaleString('en-US')} كوينز`);
  if (seg.spins_reward > 0) parts.push(`كرر (+${seg.spins_reward} فرصة)`);
  if (parts.length > 0) return parts.join(' · ');
  if (isBetterLuckLabel(seg.label)) return 'حظ أوفر المرة القادمة';
  if (/دولار|ليرة/i.test(seg.label)) return 'جائزة مالية موثقة';
  return 'جائزة كبرى موثقة';
}

function formatSpinHistoryBadge(spin: WheelSpinRow): string {
  if (spin.coins_won > 0) return `+${spin.coins_won.toLocaleString('en-US')} كوينز`;
  if (spin.spins_won > 0) return `كرر (+${spin.spins_won} فرصة)`;
  if (isBetterLuckLabel(spin.segment_label)) return 'حظ أوفر';
  return 'جائزة موثقة';
}

function playWinChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.055, ctx.currentTime + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.08 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.08);
      osc.stop(ctx.currentTime + idx * 0.08 + 0.3);
    });
  } catch {
    // Ignore audio context errors on restricted browsers
  }
}

export function WheelScreen({ user, onUserUpdated, onOpenAuth }: WheelScreenProps) {
  const [segments, setSegments] = useState<WheelSegment[]>([]);
  const [recentSpins, setRecentSpins] = useState<WheelSpinRow[]>([]);
  const [spinCostCoins, setSpinCostCoins] = useState(50);
  const [buyingSpins, setBuyingSpins] = useState(false);
  const [purchaseNotice, setPurchaseNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [spinning, setSpinning] = useState(false);
  const [lastResult, setLastResult] = useState<WheelSegment | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [previewSegment, setPreviewSegment] = useState<WheelSegment | null>(null);

  // Horizontal reel positioning state
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const spinTimerRef = useRef<number | null>(null);
  const [viewportWidth, setViewportWidth] = useState(800);
  const [trackX, setTrackX] = useState(0);
  const [animateTrack, setAnimateTrack] = useState(false);

  const computeCenterX = useCallback((slotGlobalIndex: number, vw: number) => {
    return vw / 2 - (slotGlobalIndex * STEP + CARD_WIDTH / 2);
  }, []);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const updateWidth = () => {
      const w = el.clientWidth;
      if (w > 0) setViewportWidth(w);
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    return () => {
      if (spinTimerRef.current) window.clearTimeout(spinTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!previewSegment) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewSegment(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewSegment]);

  const loadWheel = async () => {
    try {
      setLoading(true);
      const data = await apiRequest<{
        segments: WheelSegment[];
        recentSpins: WheelSpinRow[];
        spinCostCoins?: number;
      }>('/api/games/wheel');
      setSegments(data.segments);
      setRecentSpins(data.recentSpins);
      if (data.spinCostCoins) setSpinCostCoins(data.spinCostCoins);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تحميل بيانات العجلة.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWheel();
  }, [user?.id]);

  // Keep centered on current activeIndex whenever segments or viewportWidth changes while idle
  useEffect(() => {
    if (spinning || segments.length === 0) return;
    const restLoop = 2;
    const safeIdx = Math.min(activeIndex, segments.length - 1);
    setAnimateTrack(false);
    setTrackX(computeCenterX(restLoop * segments.length + safeIdx, viewportWidth));
  }, [segments.length, viewportWidth, activeIndex, spinning, computeCenterX]);

  const handleSpin = async () => {
    if (!user) {
      onOpenAuth('login');
      return;
    }
    if (spinning || segments.length === 0) return;

    setError(null);
    setLastResult(null);
    setSpinning(true);

    try {
      const res = await apiRequest<{
        segmentIndex: number;
        segment: WheelSegment;
        user: UserProfile;
      }>('/api/games/wheel/spin', { method: 'POST' });

      const len = segments.length;
      const startGlobalIndex = 1 * len + (activeIndex % len);
      const targetGlobalIndex = 6 * len + res.segmentIndex;

      setAnimateTrack(false);
      setTrackX(computeCenterX(startGlobalIndex, viewportWidth));

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setAnimateTrack(true);
          setTrackX(computeCenterX(targetGlobalIndex, viewportWidth));
        });
      });

      if (spinTimerRef.current) window.clearTimeout(spinTimerRef.current);
      spinTimerRef.current = window.setTimeout(() => {
        setSpinning(false);
        setAnimateTrack(false);
        setActiveIndex(res.segmentIndex);
        setLastResult(res.segment);
        onUserUpdated(res.user);
        if (!isBetterLuckLabel(res.segment.label)) {
          playWinChime();
        }
        loadWheel();
      }, 3900);
    } catch (err) {
      setSpinning(false);
      setAnimateTrack(false);
      setError(err instanceof Error ? err.message : 'تعذر تنفيذ المحاولة.');
    }
  };

  const handleBuySpins = async (quantity: number) => {
    if (!user) {
      onOpenAuth('login');
      return;
    }
    setError(null);
    setPurchaseNotice(null);
    setBuyingSpins(true);
    try {
      const res = await apiRequest<{ user: UserProfile; message: string }>('/api/store/buy-spins', {
        method: 'POST',
        body: JSON.stringify({ quantity }),
      });
      onUserUpdated(res.user);
      setPurchaseNotice(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر شراء الفرص.');
    } finally {
      setBuyingSpins(false);
    }
  };

  const renderPrizeVisual = (seg: WheelSegment, containerClass: string) => {
    const src = getSegmentImageUrl(seg);
    if (brokenImages[src]) {
      return (
        <div
          className={`${containerClass} w-full flex items-center justify-center bg-[#091A2D] text-[#38BDF8]`}
        >
          <Coins className="h-9 w-9" />
        </div>
      );
    }
    return (
      <img
        src={src}
        alt={seg.label}
        loading="eager"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setBrokenImages((prev) => ({ ...prev, [src]: true }))}
        className={`${containerClass} w-full object-cover transition-transform duration-300 group-hover:scale-105`}
      />
    );
  };

  const repeatedSegments =
    segments.length > 0
      ? Array.from({ length: REPEATS }, (_, loopIdx) =>
          segments.map((seg, segIdx) => ({
            seg,
            loopIdx,
            segIdx,
            globalIdx: loopIdx * segments.length + segIdx,
          }))
        ).flat()
      : [];

  const getResultDescription = (seg: WheelSegment): string => {
    if (isBetterLuckLabel(seg.label)) {
      return 'نتمنى لك حظاً أوفر في المحاولة القادمة — يمكنك التدوير مجدداً متى شئت.';
    }
    if (seg.spins_reward > 0 && seg.coin_reward === 0) {
      return `تمت إضافة +${seg.spins_reward} فرصة مجانية إلى رصيدك للاستمرار فوراً.`;
    }
    if (seg.coin_reward > 0) {
      return `تمت إضافة +${seg.coin_reward.toLocaleString('en-US')} مايار كوينز مباشرة إلى محفظتك.`;
    }
    return `تم توثيق فوزك بجائزة «${seg.label}» بنجاح في سجل الفائزين ومحفظتك.`;
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-sky-300/15 pb-5">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs text-[#7DD3FC]">
            <UfoSaucerIcon className="h-4 w-6 text-[#38BDF8]" />
            <span>شريط الجوائز الأفقي فائق الدقة · عملات، أجهزة، وأموال</span>
          </p>
          <h1 className="mt-1 text-3xl font-bold text-[#F0F8FF]">عجلة قيصر الأفقية للجوائز والمال</h1>
        </div>
        {user && (
          <div className="flex items-center gap-6 text-sm">
            <div>
              <span className="text-[#8DB2CF]">الفرص المتاحة: </span>
              <span className="font-mono-num font-bold text-[#BAE6FD]">{user.freeSpins}</span>
            </div>
            <div>
              <span className="text-[#8DB2CF]">رصيد الكوينز: </span>
              <span className="font-mono-num font-bold text-[#38BDF8]">
                {user.mayarCoins.toLocaleString('en-US')}
              </span>
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-3 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          <ShieldAlert className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {lastResult && (
        <div
          className={`flex flex-wrap items-center justify-between gap-4 rounded-xl border px-5 py-4 ${
            isBetterLuckLabel(lastResult.label)
              ? 'border-sky-300/25 bg-[#0A1E33]'
              : 'border-[#38BDF8]/65 bg-[#0D2742] shadow-[0_0_32px_rgba(56,189,248,0.18)]'
          }`}
        >
          <div className="flex items-center gap-4">
            <img
              src={getSegmentImageUrl(lastResult)}
              alt={lastResult.label}
              referrerPolicy="no-referrer"
              className="h-16 w-20 rounded-lg border border-[#38BDF8]/50 object-cover"
            />
            <div>
              <p className="flex items-center gap-2 text-base font-bold text-[#BAE6FD]">
                <Sparkles className="h-4 w-4 text-[#38BDF8]" />
                <span>نتيجة السحب: {lastResult.label}</span>
              </p>
              <p className="mt-0.5 text-xs text-[#C8E1F5]">{getResultDescription(lastResult)}</p>
            </div>
          </div>
        </div>
      )}

      {/* Horizontal Wheel Reel Stage */}
      <section className="rounded-2xl border border-[#7DD3FC]/35 bg-[#0C2F54]/74 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(224,242,254,0.22),0_16px_40px_rgba(14,165,233,0.16)] p-5 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#F0F8FF]">شريط الحظ الأفقي بصور فائقة الدقة</h2>
            <p className="text-xs text-[#A6CBE8]">
              يتحرك الشريط أفقياً ويستقر تحت شعاع الصحن الطائر المركزي لتحديد الجائزة الفائزة بدقة
            </p>
          </div>
          <span className="font-mono-num text-xs text-[#BAE6FD]">
            {segments.length} جوائز مفعّلة
          </span>
        </div>

        {/* Viewport container: explicit dir="ltr" ensures exact left-to-right pixel translation inside RTL page */}
        <div className="relative pt-7 pb-4">
          {/* Top UFO Craft Beacon Pointer */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center"
          >
            <UfoSaucerIcon className="h-7 w-11 text-[#BAE6FD] drop-shadow-[0_2px_12px_rgba(56,189,248,0.75)]" />
          </div>

          {/* Bottom Sky-Blue Pointer */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 z-30 h-0 w-0 border-x-[12px] border-b-[18px] border-x-transparent border-b-[#7DD3FC] drop-shadow-[0_-4px_12px_rgba(56,189,248,0.65)]"
          />

          <div
            ref={viewportRef}
            dir="ltr"
            className="relative overflow-hidden rounded-xl border border-[#7DD3FC]/45 bg-[#08223F]/82 backdrop-blur-md py-6 shadow-[inset_0_0_32px_rgba(56,189,248,0.12)]"
          >
            {/* Subtle UFO Tractor Beam Overlay + Center Target Frame */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-3 bottom-3 left-1/2 -translate-x-1/2 z-20 w-[206px] rounded-xl border-2 border-[#7DD3FC] shadow-[0_0_30px_rgba(56,189,248,0.32)]"
              style={{
                background:
                  'linear-gradient(180deg, rgba(125, 211, 252, 0.18) 0%, rgba(56, 189, 248, 0.03) 55%, rgba(56, 189, 248, 0.12) 100%)',
              }}
            />

            {/* Edge Fade Vignettes */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 sm:w-28 bg-gradient-to-r from-[#08223F] to-transparent"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 sm:w-28 bg-gradient-to-l from-[#08223F] to-transparent"
            />

            {loading ? (
              <div className="py-16 text-center text-sm text-[#A6CBE8]">جاري تحميل الجوائز والصور...</div>
            ) : segments.length === 0 ? (
              <div className="py-16 text-center text-sm text-[#A6CBE8]">لا توجد جوائز مفعّلة حالياً.</div>
            ) : (
              <div
                className="flex items-stretch will-change-transform"
                style={{
                  gap: `${CARD_GAP}px`,
                  transform: `translate3d(${trackX}px, 0, 0)`,
                  transition: animateTrack
                    ? 'transform 3.85s cubic-bezier(0.10, 0.86, 0.18, 1)'
                    : 'none',
                }}
              >
                {repeatedSegments.map(({ seg, loopIdx, segIdx }) => {
                  const isWinningTarget = !spinning && lastResult?.id === seg.id && loopIdx === 2;
                  return (
                    <div
                      key={`${loopIdx}-${seg.id}-${segIdx}`}
                      dir="rtl"
                      style={{ width: `${CARD_WIDTH}px` }}
                      className={`group shrink-0 overflow-hidden rounded-xl border transition-colors ${
                        isWinningTarget
                          ? 'border-[#BAE6FD] bg-[#144370]'
                          : 'border-sky-200/25 bg-[#0D2E52]/90'
                      }`}
                    >
                      <div className="relative overflow-hidden bg-[#08203B] ring-1 ring-inset ring-sky-200/15">
                        {renderPrizeVisual(seg, 'h-36')}
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[#0D2E52] to-transparent" />
                      </div>
                      <div className="p-3 text-center space-y-1">
                        <p className="truncate text-sm font-bold text-[#F0F8FF]">{seg.label}</p>
                        <p className="font-mono-num text-[11px] font-bold text-[#7DD3FC]">
                          {formatRewardText(seg)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Spin Action Bar + Buy Spins with Coins */}
        <div className="flex flex-col items-center gap-4 pt-1">
          {user ? (
            <>
              <button
                type="button"
                disabled={spinning || loading || user.freeSpins < 1 || segments.length === 0}
                onClick={handleSpin}
                className="min-h-[48px] w-full max-w-sm inline-flex items-center justify-center gap-2 rounded-lg bg-[#38BDF8] px-6 py-3 text-base font-bold text-[#041220] hover:bg-[#7DD3FC] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Disc3 className={`h-5 w-5 ${spinning ? 'animate-spin' : ''}`} />
                <span>
                  {spinning
                    ? 'جاري تدوير شريط الجوائز...'
                    : user.freeSpins > 0
                    ? 'أدر العجلة الأفقية الآن'
                    : 'لا توجد فرص متاحة حالياً'}
                </span>
              </button>

              <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                <span className="text-[#8DB2CF]">شراء فرص بالمايار كوينز:</span>
                {[1, 5, 10].map((qty) => (
                  <button
                    key={qty}
                    type="button"
                    disabled={buyingSpins || spinning || user.mayarCoins < qty * spinCostCoins}
                    onClick={() => handleBuySpins(qty)}
                    className="rounded-lg border border-[#38BDF8]/40 bg-[#0A2036] px-3 py-1.5 font-mono-num font-bold text-[#BAE6FD] hover:bg-[#38BDF8] hover:text-[#041220] disabled:opacity-40 cursor-pointer transition-colors"
                  >
                    +{qty} {qty === 1 ? 'فرصة' : 'فرص'} ({(qty * spinCostCoins).toLocaleString('en-US')} كوينز)
                  </button>
                ))}
              </div>

              {purchaseNotice && (
                <p className="text-xs font-bold text-emerald-300">{purchaseNotice}</p>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="min-h-[48px] w-full max-w-sm rounded-lg bg-[#38BDF8] px-6 py-3 text-base font-bold text-[#041220] hover:bg-[#7DD3FC] transition-colors cursor-pointer"
            >
              سجل الدخول لاستخدام فرصك المجانية
            </button>
          )}
          <p className="text-center text-xs text-[#8DB2CF]">
            يتم تثبيت النتيجة وتوثيقها مباشرة عبر خادم منصة قيصر ولا يمكن تعديل المحاولة بعد تنفيذها.
          </p>
        </div>
      </section>

      {/* Prize Gallery & History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 rounded-xl border border-sky-200/25 bg-[#0C2F54]/72 backdrop-blur-md shadow-[inset_0_1px_0_rgba(224,242,254,0.16)] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-[#F0F8FF]">معرض جوائز العجلة فائق الدقة</h2>
              <p className="mt-1 text-xs text-[#A6CBE8]">
                اضغط على أي جائزة لعرض صورتها بالحجم الكامل والتفاصيل الكاملة
              </p>
            </div>
            <span className="font-mono-num text-xs text-[#BAE6FD]">4:3 HD</span>
          </div>
          {loading ? (
            <p className="text-sm text-[#A6CBE8]">جاري التحميل...</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
              {segments.map((seg) => (
                <button
                  key={seg.id}
                  type="button"
                  onClick={() => setPreviewSegment(seg)}
                  className="group overflow-hidden rounded-xl border border-sky-200/20 bg-[#082341]/85 text-right hover:border-[#7DD3FC]/70 transition-colors cursor-pointer"
                >
                  <div className="relative overflow-hidden">
                    {renderPrizeVisual(seg, 'aspect-[4/3]')}
                    <span
                      aria-hidden="true"
                      className="absolute top-2 left-2 flex h-7 w-7 items-center justify-center rounded-md bg-[#082240]/85 text-[#E0F2FE] opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </span>
                  </div>
                  <div className="p-2.5 space-y-0.5">
                    <p className="truncate text-xs font-bold text-[#F0F8FF]">{seg.label}</p>
                    <p className="font-mono-num text-[11px] text-[#7DD3FC]">
                      {formatRewardText(seg)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 rounded-xl border border-sky-200/25 bg-[#0C2F54]/72 backdrop-blur-md shadow-[inset_0_1px_0_rgba(224,242,254,0.16)] p-6">
          <h2 className="text-lg font-bold text-[#F0F8FF]">سجل محاولاتك الأخيرة</h2>
          {!user ? (
            <p className="mt-3 text-sm text-[#A6CBE8]">سجل الدخول لعرض سجل محاولاتك.</p>
          ) : recentSpins.length === 0 ? (
            <p className="mt-3 text-sm text-[#A6CBE8]">لم تقم بتدوير العجلة بعد.</p>
          ) : (
            <ul className="mt-4 divide-y divide-sky-200/20 text-sm">
              {recentSpins.map((spin) => (
                <li key={spin.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div>
                    <p className="font-medium text-[#F0F8FF]">{spin.segment_label}</p>
                    <p className="font-mono-num text-xs text-[#9CC4E4]">{spin.created_at}</p>
                  </div>
                  <span
                    className={`font-mono-num text-xs font-bold ${
                      isBetterLuckLabel(spin.segment_label) ? 'text-[#A6CBE8]' : 'text-[#7DD3FC]'
                    }`}
                  >
                    {formatSpinHistoryBadge(spin)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Full-Resolution Ultra-HD Preview Modal */}
      {previewSegment && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#041428]/75 p-4 backdrop-blur-md"
          onClick={() => setPreviewSegment(null)}
        >
          <div
            className="relative w-full max-w-2xl overflow-hidden rounded-2xl border border-[#7DD3FC]/45 bg-[#0C3159]/92 backdrop-blur-xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-sky-200/20 px-5 py-3.5">
              <div>
                <h3 className="text-base font-bold text-[#F0F8FF]">{previewSegment.label}</h3>
                <p className="text-xs text-[#7DD3FC]">{formatRewardText(previewSegment)}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewSegment(null)}
                aria-label="إغلاق المعاينة"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-sky-200/25 text-[#D7ECFC] hover:bg-sky-300/15 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="bg-[#071E38]">
              <img
                src={getSegmentImageUrl(previewSegment)}
                alt={previewSegment.label}
                referrerPolicy="no-referrer"
                className="w-full max-h-[70vh] object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
