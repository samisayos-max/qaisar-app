import React, { useMemo, useState } from 'react';
import { Award, Crown, Sparkles, Trophy, X } from 'lucide-react';
import type { OverviewData, ScreenId } from '../types';
import { CaesarBrandMark } from './UfoMotif';

interface RoyalWinnersBoardProps {
  winners: OverviewData['recentWinners'];
  totalWinnersCount: number;
  onNavigate: (screen: ScreenId) => void;
}

type WinnerFilterKey = 'all' | 'contest' | 'draw' | 'lotto' | 'wheel';

const FILTER_OPTIONS: Array<{ id: WinnerFilterKey; label: string }> = [
  { id: 'all', label: 'الكل' },
  { id: 'contest', label: 'المسابقات' },
  { id: 'draw', label: 'القرعة' },
  { id: 'lotto', label: 'اللوتو' },
  { id: 'wheel', label: 'العجلة' },
];

function matchesWinnerFilter(sourceType: string | undefined, filter: WinnerFilterKey): boolean {
  if (filter === 'all') return true;
  const normalized = (sourceType || '').toLowerCase();
  if (filter === 'contest') return normalized === 'contest' || normalized === 'manual' || normalized === 'raffle';
  if (filter === 'draw') return normalized === 'daily_draw' || normalized === 'draw' || normalized === 'raffle';
  if (filter === 'lotto') return normalized === 'lotto';
  if (filter === 'wheel') return normalized === 'wheel';
  return true;
}

function getSourceArabicLabel(sourceType?: string): string {
  switch ((sourceType || '').toLowerCase()) {
    case 'contest':
      return 'مسابقة رسمية';
    case 'daily_draw':
    case 'draw':
      return 'قرعة اليوم';
    case 'lotto':
      return 'لوتو قيصر';
    case 'wheel':
      return 'عجلة قيصر';
    case 'raffle':
      return 'قرعة قيصر الكبرى';
    case 'manual':
      return 'تتويج موثق';
    default:
      return 'فعالية قيصر';
  }
}

interface ChromaticTheme {
  label: string;
  borderClass: string;
  topBeamClass: string;
  glowStyle: string;
  nameGradientClass: string;
  accentTextClass: string;
  iconBgClass: string;
}

const PODIUM_THEMES: ChromaticTheme[] = [
  {
    label: 'التاج الذهبي',
    borderClass: 'border-amber-300/60',
    topBeamClass: 'from-amber-200 via-yellow-400 to-cyan-300',
    glowStyle:
      'radial-gradient(ellipse 85% 65% at 50% 0%, rgba(251, 191, 36, 0.28), rgba(56, 189, 248, 0.08) 55%, transparent 80%)',
    nameGradientClass: 'from-[#FFF8D6] via-[#FDE047] to-[#F59E0B]',
    accentTextClass: 'text-[#FDE68A]',
    iconBgClass: 'border-amber-300/60 bg-amber-400/15 text-[#FDE047] shadow-[0_0_22px_rgba(251,191,36,0.35)]',
  },
  {
    label: 'الطيف السماوي',
    borderClass: 'border-sky-300/55',
    topBeamClass: 'from-sky-300 via-cyan-400 to-indigo-400',
    glowStyle:
      'radial-gradient(ellipse 85% 65% at 50% 0%, rgba(56, 189, 248, 0.28), rgba(129, 140, 248, 0.10) 55%, transparent 80%)',
    nameGradientClass: 'from-[#F0F9FF] via-[#7DD3FC] to-[#38BDF8]',
    accentTextClass: 'text-[#7DD3FC]',
    iconBgClass: 'border-sky-300/55 bg-sky-400/15 text-[#7DD3FC] shadow-[0_0_22px_rgba(56,189,248,0.35)]',
  },
  {
    label: 'طيف الزمرد والأرجوان',
    borderClass: 'border-violet-300/50',
    topBeamClass: 'from-violet-400 via-fuchsia-400 to-emerald-400',
    glowStyle:
      'radial-gradient(ellipse 85% 65% at 50% 0%, rgba(167, 139, 250, 0.25), rgba(52, 211, 153, 0.10) 55%, transparent 80%)',
    nameGradientClass: 'from-[#F5F3FF] via-[#C4B5FD] to-[#6EE7B7]',
    accentTextClass: 'text-[#DDD6FE]',
    iconBgClass: 'border-violet-300/55 bg-violet-400/15 text-[#C4B5FD] shadow-[0_0_22px_rgba(167,139,250,0.35)]',
  },
];

const GALLERY_ACCENTS = [
  {
    beam: 'from-amber-300 via-yellow-400 to-orange-400',
    border: 'hover:border-amber-300/55 border-amber-200/25',
    aura: 'rgba(251, 191, 36, 0.13)',
    accent: 'text-[#FDE68A]',
  },
  {
    beam: 'from-cyan-300 via-sky-400 to-blue-500',
    border: 'hover:border-sky-300/55 border-sky-200/25',
    aura: 'rgba(56, 189, 248, 0.14)',
    accent: 'text-[#7DD3FC]',
  },
  {
    beam: 'from-violet-300 via-purple-400 to-fuchsia-400',
    border: 'hover:border-violet-300/55 border-violet-200/25',
    aura: 'rgba(167, 139, 250, 0.14)',
    accent: 'text-[#DDD6FE]',
  },
  {
    beam: 'from-emerald-300 via-teal-400 to-cyan-400',
    border: 'hover:border-emerald-300/55 border-emerald-200/25',
    aura: 'rgba(52, 211, 153, 0.13)',
    accent: 'text-[#6EE7B7]',
  },
  {
    beam: 'from-rose-300 via-pink-400 to-amber-300',
    border: 'hover:border-rose-300/55 border-rose-200/25',
    aura: 'rgba(251, 113, 133, 0.13)',
    accent: 'text-[#FECDD3]',
  },
];

function formatDateAr(isoDate: string): string {
  try {
    return new Date(isoDate).toLocaleDateString('ar-SY', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return isoDate.slice(0, 10);
  }
}

export function RoyalWinnersBoard({
  winners,
  totalWinnersCount,
  onNavigate,
}: RoyalWinnersBoardProps) {
  const [filter, setFilter] = useState<WinnerFilterKey>('all');
  const [selectedWinnerId, setSelectedWinnerId] = useState<number | null>(null);

  const filteredWinners = useMemo(
    () => winners.filter((w) => matchesWinnerFilter(w.source_type, filter)),
    [winners, filter]
  );

  const podiumWinners = filteredWinners.slice(0, 3);
  const gridWinners = filteredWinners.slice(3, 15);
  const selectedWinner = useMemo(
    () => filteredWinners.find((w) => w.id === selectedWinnerId) ?? null,
    [filteredWinners, selectedWinnerId]
  );

  return (
    <section
      aria-label="لوحة الشرف الملكية لفائزي قيصر"
      className="relative overflow-hidden rounded-3xl border border-amber-300/35 bg-gradient-to-br from-[#030B18] via-[#061830] to-[#030D20] shadow-[0_24px_64px_rgba(2,8,23,0.75),inset_0_1px_0_rgba(253,230,138,0.22)]"
    >
      {/* Top Chromatic Royal Light Prism */}
      <div
        aria-hidden="true"
        className="h-[3px] w-full bg-gradient-to-r from-amber-300 via-sky-400 via-violet-400 to-emerald-400"
      />

      {/* Multi-Spectrum Luminous Ambient Backdrop (subtle, vibrant, high-tech royal glow) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 right-[8%] h-72 w-72 rounded-full opacity-45 blur-3xl"
        style={{ background: 'radial-gradient(circle, rgba(251,191,36,0.34), transparent 70%)' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-[12%] h-72 w-72 rounded-full opacity-45 blur-3xl"
        style={{ background: 'radial-gradient(circle, rgba(56,189,248,0.34), transparent 70%)' }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 left-[42%] h-64 w-80 rounded-full opacity-35 blur-3xl"
        style={{ background: 'radial-gradient(circle, rgba(167,139,250,0.30), rgba(52,211,153,0.18), transparent 72%)' }}
      />

      {/* Precision Geometric Circuit Hairlines */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(125,211,252,0.5) 1px, transparent 1px), linear-gradient(to bottom, rgba(253,230,138,0.45) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />

      <div className="relative z-10 p-6 sm:p-10 space-y-8">
        {/* Royal Board Header + Interactive Filter Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5 border-b border-sky-200/15 pb-6">
          <div className="flex items-start sm:items-center gap-4">
            <CaesarBrandMark className="h-12 w-12" />
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#BAE6FD]">
                <span className="font-semibold text-[#FDE68A]">قاعة الشرف الملكية</span>
                <span aria-hidden="true">·</span>
                <span>توثيق فني مضيء</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">
                  {totalWinnersCount.toLocaleString('en-US')} فائز موثق
                </span>
              </div>
              <h2 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight bg-gradient-to-l from-[#FFF8D6] via-[#FDE68A] to-[#7DD3FC] bg-clip-text text-transparent [text-wrap:balance]">
                لوحة الفائزين الملكية المضيئة
              </h2>
            </div>
          </div>

          {/* Interactive Filter Controls */}
          <div
            role="tablist"
            aria-label="تصفية لوحة الفائزين"
            className="flex flex-wrap items-center gap-1.5 rounded-xl border border-sky-300/20 bg-[#041024]/85 p-1.5 backdrop-blur-md self-start lg:self-auto"
          >
            {FILTER_OPTIONS.map((opt) => {
              const active = filter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setFilter(opt.id);
                    setSelectedWinnerId(null);
                  }}
                  className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-gradient-to-l from-[#F5C451] to-[#38BDF8] text-[#041024] shadow-[0_0_18px_rgba(56,189,248,0.35)]'
                      : 'text-[#B6D9F2] hover:text-[#F0F8FF] hover:bg-sky-300/10'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Winner Spotlight Banner */}
        {selectedWinner && (
          <div className="relative overflow-hidden rounded-2xl border border-amber-300/50 bg-[#05142B]/90 p-5 sm:p-6 shadow-[0_0_32px_rgba(245,196,81,0.18)]">
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-amber-300 via-cyan-300 to-violet-400"
            />
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[#FDE68A]">
                  بطاقة التتويج المضيئة · {getSourceArabicLabel(selectedWinner.source_type)}
                </p>
                <h3 className="text-2xl font-bold text-[#F8FAFC]">{selectedWinner.username}</h3>
                <p className="text-sm text-[#BAE6FD]">
                  {selectedWinner.source_title} · الجائزة:{' '}
                  <span className="font-bold text-[#FFF8D6]">{selectedWinner.prize_title}</span>
                  {selectedWinner.prize_type ? ` (${selectedWinner.prize_type})` : ''}
                </p>
              </div>
              <div className="flex items-center gap-4">
                {selectedWinner.coins_awarded > 0 && (
                  <div className="text-left">
                    <p className="text-[11px] text-[#8DB2CF]">المكافأة الموثقة</p>
                    <p className="font-mono-num text-xl font-bold text-[#FDE047]">
                      +{selectedWinner.coins_awarded.toLocaleString('en-US')} كوينز
                    </p>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedWinnerId(null)}
                  aria-label="إغلاق بطاقة التتويج"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-sky-300/20 text-[#93C5FD] hover:bg-sky-300/10 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Podium & Illuminated Gallery */}
        {filteredWinners.length === 0 ? (
          <div className="relative overflow-hidden rounded-2xl border border-sky-300/25 bg-[#05142C]/80 px-6 py-12 text-center space-y-5">
            <div className="mx-auto flex justify-center">
              <CaesarBrandMark className="h-16 w-16" />
            </div>
            <div className="space-y-2 max-w-lg mx-auto">
              <h3 className="text-xl font-bold text-[#F0F8FF]">
                المنصة الملكية بانتظار نقش أسماء الفائزين
              </h3>
              <p className="text-sm leading-relaxed text-[#A6CBE8]">
                {filter === 'all'
                  ? 'فور إتمام أول قرعة أو مسابقة أو إضافة فائز من لوحة الإدارة، سيُضاء اسمه هنا على لوحة الشرف الملكية.'
                  : 'لا توجد نتائج مسجلة ضمن هذا التصنيف حالياً. جرّب عرض جميع التصنيفات أو شارك في الفعاليات المفتوحة.'}
              </p>
            </div>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('contests')}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-gradient-to-l from-[#F5C451] to-[#38BDF8] px-6 py-2.5 text-sm font-bold text-[#041024] shadow-[0_0_24px_rgba(56,189,248,0.3)] hover:brightness-110 transition cursor-pointer whitespace-nowrap"
              >
                <Trophy className="h-4 w-4" />
                <span>المشاركة في المسابقات</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('draw')}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-sky-300/35 bg-[#0A274A]/80 px-5 py-2.5 text-sm font-semibold text-[#E0F2FE] hover:bg-sky-400/15 transition cursor-pointer whitespace-nowrap"
              >
                <Award className="h-4 w-4" />
                <span>دخول قرعة اليوم</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Stage 1: Illuminated Royal Podium (Top 1-3) */}
            <div
              className={`grid grid-cols-1 gap-5 ${
                podiumWinners.length === 1
                  ? 'md:grid-cols-1 max-w-2xl mx-auto'
                  : podiumWinners.length === 2
                  ? 'md:grid-cols-2'
                  : 'lg:grid-cols-3'
              }`}
            >
              {podiumWinners.map((w, idx) => {
                const theme = PODIUM_THEMES[idx % PODIUM_THEMES.length];
                const isSelected = selectedWinnerId === w.id;
                const RankIcon = idx === 0 ? Crown : idx === 1 ? Sparkles : Trophy;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setSelectedWinnerId(isSelected ? null : w.id)}
                    className={`group relative overflow-hidden rounded-2xl border bg-[#06152B]/88 p-6 text-right transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer ${
                      theme.borderClass
                    } ${isSelected ? 'ring-2 ring-amber-300/70' : ''}`}
                    style={{
                      boxShadow:
                        idx === 0
                          ? '0 16px 40px rgba(251,191,36,0.14), inset 0 1px 0 rgba(255,248,214,0.22)'
                          : idx === 1
                          ? '0 16px 40px rgba(56,189,248,0.14), inset 0 1px 0 rgba(186,230,253,0.22)'
                          : '0 16px 40px rgba(167,139,250,0.14), inset 0 1px 0 rgba(221,214,254,0.20)',
                    }}
                  >
                    {/* Chromatic Top Prism Strip */}
                    <div
                      aria-hidden="true"
                      className={`absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r ${theme.topBeamClass}`}
                    />
                    {/* Focused Spotlight Wash */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0"
                      style={{ background: theme.glowStyle }}
                    />

                    <div className="relative z-10 flex flex-col justify-between h-full space-y-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className={`flex h-12 w-12 items-center justify-center rounded-xl border ${theme.iconBgClass}`}>
                          <RankIcon className="h-6 w-6" />
                        </div>
                        <div className="text-left">
                          <span className={`text-xs font-bold ${theme.accentTextClass}`}>
                            #{idx + 1} · {theme.label}
                          </span>
                          <p className="mt-0.5 font-mono-num text-[11px] text-[#8DB2CF]">
                            {formatDateAr(w.created_at)}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <p className="text-xs text-[#93C5FD]">
                          {w.source_title} · {getSourceArabicLabel(w.source_type)}
                        </p>
                        <h3
                          className={`text-xl sm:text-2xl font-bold leading-snug bg-gradient-to-l ${theme.nameGradientClass} bg-clip-text text-transparent`}
                        >
                          {w.username}
                        </h3>
                      </div>

                      <div className="flex items-end justify-between gap-3 border-t border-white/10 pt-3.5">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#F0F8FF]">
                            {w.prize_title}
                          </p>
                          {w.prize_type && (
                            <p className="truncate text-xs text-[#A6CBE8] mt-0.5">
                              النوع: {w.prize_type}
                            </p>
                          )}
                        </div>
                        {w.coins_awarded > 0 && (
                          <span className={`font-mono-num text-sm font-bold whitespace-nowrap shrink-0 ${theme.accentTextClass}`}>
                            +{w.coins_awarded.toLocaleString('en-US')} كوينز
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Stage 2: Luminous Prismatic Grid (Winners #4+) */}
            {gridWinners.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {gridWinners.map((w, idx) => {
                  const accent = GALLERY_ACCENTS[idx % GALLERY_ACCENTS.length];
                  const isSelected = selectedWinnerId === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setSelectedWinnerId(isSelected ? null : w.id)}
                      className={`group relative overflow-hidden rounded-xl border bg-[#06162E]/82 p-4 text-right transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer ${
                        accent.border
                      } ${isSelected ? 'ring-2 ring-sky-300/70' : ''}`}
                    >
                      <div
                        aria-hidden="true"
                        className={`absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r ${accent.beam} opacity-85`}
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0"
                        style={{
                          background: `radial-gradient(circle at 50% 0%, ${accent.aura}, transparent 70%)`,
                        }}
                      />

                      <div className="relative z-10 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className={`font-mono-num font-bold ${accent.accent}`}>
                            #{(idx + 4).toLocaleString('en-US')}
                          </span>
                          <span className="font-mono-num text-[#8DB2CF]">
                            {formatDateAr(w.created_at)}
                          </span>
                        </div>

                        <p className="truncate text-base font-bold text-[#F8FAFC] group-hover:text-white">
                          {w.username}
                        </p>

                        <p className="truncate text-xs text-[#BAE6FD]">
                          {w.prize_title}
                          {w.prize_type ? ` · ${w.prize_type}` : ''}
                        </p>

                        <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-2 text-xs">
                          <span className="truncate text-[#8DB2CF]">{w.source_title}</span>
                          {w.coins_awarded > 0 && (
                            <span className={`font-mono-num font-bold whitespace-nowrap shrink-0 ${accent.accent}`}>
                              +{w.coins_awarded.toLocaleString('en-US')}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
