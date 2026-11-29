import React, { useState } from 'react';
import { ArrowLeft, CalendarCheck, Award, Trophy, Disc3, Ticket, ShieldCheck, Telescope, Flame, Crown, Tv, Film } from 'lucide-react';
import type { OverviewData, ScreenId, UserProfile } from '../types';
import { UfoSaucerIcon } from './UfoMotif';

interface HomeScreenProps {
  overview: OverviewData | null;
  user: UserProfile | null;
  onNavigate: (screen: ScreenId) => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onClaimDaily: () => Promise<void>;
  claimingDaily: boolean;
}

export function HomeScreen({
  overview,
  user,
  onNavigate,
  onOpenAuth,
  onClaimDaily,
  claimingDaily,
}: HomeScreenProps) {
  const [heroImgError, setHeroImgError] = useState(false);
  const [coinImgError, setCoinImgError] = useState(false);
  const [trophyImgError, setTrophyImgError] = useState(false);
  const [cosmosImgError, setCosmosImgError] = useState(false);

  const effectiveToday = overview?.todayUtc || new Date().toISOString().slice(0, 10);
  const alreadyClaimedToday = Boolean(
    user && user.lastDailyClaim && user.lastDailyClaim >= effectiveToday
  );

  return (
    <div className="space-y-12">
      {/* Hero Split Section — Sky-Blue & UFO Stratosphere */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between rounded-2xl border border-[#7DD3FC]/35 bg-gradient-to-br from-[#103D6D]/78 via-[#0C2F54]/74 to-[#082240]/80 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(224,242,254,0.24),0_16px_40px_rgba(14,165,233,0.16)] p-6 sm:p-10">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#BAE6FD]">
              <UfoSaucerIcon className="h-4 w-6 text-[#7DD3FC]" />
              <span>أسطول قيصر السماوي</span>
              <span aria-hidden="true">·</span>
              <span>مشاركة مجانية بالكامل</span>
              <span aria-hidden="true">·</span>
              <span>سحوبات موثقة</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-bold leading-tight text-[#F0F8FF] [text-wrap:balance]">
              قيصر — مدار التنافس السماوي وجوائز مايار كوينز
            </h1>

            <p className="max-w-2xl text-base leading-relaxed text-[#D7ECFC]">
              {overview?.settings.platformAnnouncement ||
                'شارك مجاناً في عجلة قيصر الأفقية، قرعة اليوم، لوتو قيصر، والمسابقات الرسمية. اجمع نقاط مايار كوينز من نشاطك اليومي واستمتع بسحوبات شفافة وموثقة في أجواء سماوية مميزة.'}
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('wheel')}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-[#38BDF8] px-6 py-2.5 text-sm font-bold text-[#041220] shadow-[0_0_24px_rgba(56,189,248,0.35)] hover:bg-[#7DD3FC] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Disc3 className="h-4 w-4" />
                  <span>ادخل عجلة قيصر</span>
                </button>
                <button
                  type="button"
                  disabled={alreadyClaimedToday || claimingDaily}
                  onClick={onClaimDaily}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-[#7DD3FC]/45 bg-[#0E3A66]/75 px-5 py-2.5 text-sm font-medium text-[#E0F2FE] hover:bg-[#144B80]/85 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <CalendarCheck className="h-4 w-4" />
                  <span>
                    {alreadyClaimedToday
                      ? 'تم استلام مكافأة اليوم'
                      : claimingDaily
                      ? 'جاري الاستلام...'
                      : `استلم مكافأتك اليومية (+${overview?.settings.dailyLoginCoins ?? 50} كوينز)`}
                  </span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-[#38BDF8] px-6 py-2.5 text-sm font-bold text-[#041220] shadow-[0_0_24px_rgba(56,189,248,0.35)] hover:bg-[#7DD3FC] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>ابدأ المشاركة مجاناً</span>
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-sky-200/35 bg-[#0C2F54]/55 px-5 py-2.5 text-sm font-medium text-[#F0F8FF] hover:bg-sky-300/20 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>تسجيل الدخول</span>
                </button>
              </>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 relative overflow-hidden rounded-2xl border border-[#7DD3FC]/40 bg-[#0C2F54]/70 backdrop-blur-md shadow-[0_16px_40px_rgba(14,165,233,0.18)] min-h-[280px]">
          {!heroImgError ? (
            <img
              src="/src/assets/images/ufo_sky_hero_1795323639433.jpg"
              alt="صحن طائر فضائي معدني يحلق في سماء زرقاء صافية فوق السحب"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgError(true)}
              className="h-full w-full object-cover brightness-105"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#124273] via-[#0C2E52] to-[#082240] p-8">
              <UfoSaucerIcon className="h-24 w-32 text-[#7DD3FC]/85" />
            </div>
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#071E38]/90 via-[#082442]/15 to-transparent" />
          <div className="absolute bottom-5 right-5 left-5 flex items-end justify-between gap-4">
            <div>
              <p className="text-xs text-[#BAE6FD]">نظام نقاط سماوي مجاني</p>
              <p className="text-lg font-bold text-[#F0F8FF]">مايار كوينز وفرص المركبة</p>
            </div>
            {user && (
              <div className="text-left">
                <p className="text-xs text-[#D7ECFC]">
                  رصيدك الحالي
                  {(user.dailyStreak ?? 0) > 0 && (
                    <span className="inline-flex items-center gap-1 mr-2 text-[#7DD3FC]">
                      · <Flame className="h-3 w-3" /> {user.dailyStreak} أيام
                    </span>
                  )}
                </p>
                <p className="font-mono-num text-xl font-bold text-[#BAE6FD]">
                  {user.mayarCoins.toLocaleString('en-US')}
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Live Real Database Metrics Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-sky-200/25 bg-[#0C2F54]/70 backdrop-blur-md shadow-[inset_0_1px_0_rgba(224,242,254,0.16)] p-5">
          <p className="text-xs text-[#A6CBE8]">الأعضاء المسجلون</p>
          <p className="mt-2 font-mono-num text-2xl sm:text-3xl font-bold text-[#F0F8FF]">
            {(overview?.stats.totalPlayers ?? 0).toLocaleString('en-US')}
          </p>
        </div>
        <div className="rounded-xl border border-sky-200/25 bg-[#0C2F54]/70 backdrop-blur-md shadow-[inset_0_1px_0_rgba(224,242,254,0.16)] p-5">
          <p className="text-xs text-[#A6CBE8]">مايار كوينز المتداولة</p>
          <p className="mt-2 font-mono-num text-2xl sm:text-3xl font-bold text-[#7DD3FC]">
            {(overview?.stats.totalCoinsInCirculation ?? 0).toLocaleString('en-US')}
          </p>
        </div>
        <div className="rounded-xl border border-sky-200/25 bg-[#0C2F54]/70 backdrop-blur-md shadow-[inset_0_1px_0_rgba(224,242,254,0.16)] p-5">
          <p className="text-xs text-[#A6CBE8]">المسابقات النشطة</p>
          <p className="mt-2 font-mono-num text-2xl sm:text-3xl font-bold text-[#F0F8FF]">
            {(overview?.stats.activeContests ?? 0).toLocaleString('en-US')}
          </p>
        </div>
        <div className="rounded-xl border border-sky-200/25 bg-[#0C2F54]/70 backdrop-blur-md shadow-[inset_0_1px_0_rgba(224,242,254,0.16)] p-5">
          <p className="text-xs text-[#A6CBE8]">الفائزون الموثقون</p>
          <p className="mt-2 font-mono-num text-2xl sm:text-3xl font-bold text-[#BAE6FD]">
            {(overview?.stats.totalWinners ?? 0).toLocaleString('en-US')}
          </p>
        </div>
      </section>

      {/* 3 Flagship Games + Contests Grid */}
      <section className="space-y-6">
        <div className="flex items-end justify-between gap-4 border-b border-sky-300/15 pb-4">
          <div>
            <h2 className="text-2xl font-bold text-[#F0F8FF]">ألعاب وفعاليات قيصر</h2>
            <p className="mt-1 text-sm text-[#8DB2CF]">
              جميع الألعاب تعتمد على الفرص المجانية والنشاط داخل المنصة دون أي رسوم أو مدفوعات.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="flex flex-col justify-between rounded-xl border border-sky-200/25 bg-[#0C2F54]/72 backdrop-blur-md shadow-[inset_0_1px_0_rgba(224,242,254,0.16)] p-6">
            <div>
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg border border-[#7DD3FC]/45 bg-[#38BDF8]/15 text-[#7DD3FC]">
                <Disc3 className="h-5 w-5" />
              </div>
              <h3 className="text-lg font-bold text-[#F0F8FF]">عجلة قيصر الأفقية</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#D7ECFC]">
                استخدم فرصك المجانية المكتسبة من الدخول اليومي والمهام لتدوير شريط الجوائز وربح مايار كوينز.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('wheel')}
              className="mt-6 min-h-[42px] w-full rounded-lg border border-[#7DD3FC]/45 bg-[#0A2747]/65 px-4 py-2 text-sm font-medium text-[#E0F2FE] hover:bg-[#38BDF8] hover:text-[#041220] transition-colors cursor-pointer"
            >
              فتح العجلة
            </button>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-sky-200/25 bg-[#0C2F54]/72 backdrop-blur-md shadow-[inset_0_1px_0_rgba(224,242,254,0.16)] p-6">
            <div>
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg border border-[#7DD3FC]/45 bg-[#38BDF8]/15 text-[#7DD3FC]">
                <Award className="h-5 w-5" />
              </div>
              <h3 className="text-lg font-bold text-[#F0F8FF]">قرعة اليوم</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#D7ECFC]">
                {overview?.openDraws[0]
                  ? `${overview.openDraws[0].title} · الجائزة: ${overview.openDraws[0].prize_title}`
                  : 'مشاركة مجانية وسحب عشوائي موثق يعرض نتائجه بشفافية كاملة.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('draw')}
              className="mt-6 min-h-[42px] w-full rounded-lg border border-[#7DD3FC]/45 bg-[#0A2747]/65 px-4 py-2 text-sm font-medium text-[#E0F2FE] hover:bg-[#38BDF8] hover:text-[#041220] transition-colors cursor-pointer"
            >
              دخول القرعة
            </button>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-sky-200/25 bg-[#0C2F54]/72 backdrop-blur-md shadow-[inset_0_1px_0_rgba(224,242,254,0.16)] p-6">
            <div>
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg border border-[#7DD3FC]/45 bg-[#38BDF8]/15 text-[#7DD3FC]">
                <Ticket className="h-5 w-5" />
              </div>
              <h3 className="text-lg font-bold text-[#F0F8FF]">لوتو قيصر</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#D7ECFC]">
                {overview?.openLotto
                  ? `الجولة ${overview.openLotto.round_number} مفتوحة · اختر ${overview.openLotto.pick_count} أرقام من 1 إلى ${overview.openLotto.max_number}.`
                  : 'اختر أرقامك المجانية وتابع سحب الأرقام الفائزة وجوائز المطابقة.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('lotto')}
              className="mt-6 min-h-[42px] w-full rounded-lg border border-[#7DD3FC]/45 bg-[#0A2747]/65 px-4 py-2 text-sm font-medium text-[#E0F2FE] hover:bg-[#38BDF8] hover:text-[#041220] transition-colors cursor-pointer"
            >
              اختيار الأرقام
            </button>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-sky-200/25 bg-[#0C2F54]/72 backdrop-blur-md shadow-[inset_0_1px_0_rgba(224,242,254,0.16)] p-6">
            <div>
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg border border-[#7DD3FC]/45 bg-[#38BDF8]/15 text-[#7DD3FC]">
                <Trophy className="h-5 w-5" />
              </div>
              <h3 className="text-lg font-bold text-[#F0F8FF]">المسابقات</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#D7ECFC]">
                {overview?.activeContests[0]
                  ? `${overview.activeContests[0].title} · مكافأة المشاركة +${overview.activeContests[0].entry_reward_coins} كوينز.`
                  : 'استعرض المسابقات الجارية والمنتهية وتعرف على الجوائز والفائزين.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('contests')}
              className="mt-6 min-h-[42px] w-full rounded-lg border border-[#7DD3FC]/45 bg-[#0A2747]/65 px-4 py-2 text-sm font-medium text-[#E0F2FE] hover:bg-[#38BDF8] hover:text-[#041220] transition-colors cursor-pointer"
            >
              تصفح المسابقات
            </button>
          </div>
        </div>

        {/* Split into 2 Dedicated Options: قيصر TV & مكتبة المسلسلات والأفلام */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="flex flex-col justify-between gap-5 rounded-xl border border-[#7DD3FC]/35 bg-[#0C2F54]/78 backdrop-blur-md p-6">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#7DD3FC]/45 bg-[#38BDF8]/15 text-[#7DD3FC] shrink-0">
                <Tv className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-[#F0F8FF]">
                  قيصر TV — مشاهدة القنوات المباشرة
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-[#D7ECFC]">
                  بث مباشر لمئات القنوات العربية وآلاف القنوات العالمية (الأخبار، الرياضة، الأفلام، الأطفال، الوثائقيات) بجودة عالية HD وFHD.
                </p>
              </div>
            </div>
            <div>
              <button
                type="button"
                onClick={() => onNavigate('tv')}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-[#38BDF8] px-6 py-2.5 text-sm font-bold text-[#041220] shadow-[0_0_20px_rgba(56,189,248,0.3)] hover:bg-[#7DD3FC] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Tv className="h-4 w-4" />
                <span>فتح قيصر TV</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-5 rounded-xl border border-[#7DD3FC]/35 bg-[#0C2F54]/78 backdrop-blur-md p-6">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#7DD3FC]/45 bg-[#38BDF8]/15 text-[#7DD3FC] shrink-0">
                <Film className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-[#F0F8FF]">
                  مكتبة المسلسلات والأفلام
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-[#D7ECFC]">
                  مكتبة سينمائية ضخمة تضم أفلاماً ومسلسلات عربية وأجنبية مترجمة ومدبلجة للعربية، مع دعم المواسم والحلقات والمشاهدة المباشرة.
                </p>
              </div>
            </div>
            <div>
              <button
                type="button"
                onClick={() => onNavigate('cinema')}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-[#7DD3FC]/55 bg-[#0E3A66]/90 px-6 py-2.5 text-sm font-bold text-[#E0F2FE] hover:bg-[#38BDF8] hover:text-[#041220] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Film className="h-4 w-4" />
                <span>فتح مكتبة المسلسلات والأفلام</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Mayar Coins System & Recent Verified Winners */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-6 rounded-2xl border border-sky-200/25 bg-[#0C2F54]/72 backdrop-blur-md shadow-[inset_0_1px_0_rgba(224,242,254,0.16)] p-6 sm:p-8 flex flex-col sm:flex-row gap-6 items-center">
          <div className="h-36 w-36 shrink-0 overflow-hidden rounded-xl border border-[#7DD3FC]/40 bg-[#082240]">
            {!coinImgError ? (
              <img
                src="/src/assets/images/ufo_prize_capsule_1795323639990.jpg"
                alt="كبسولة UFO معدنية مضاءة باللون السماوي"
                referrerPolicy="no-referrer"
                onError={() => setCoinImgError(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-[#38BDF8]">
                <ShieldCheck className="h-12 w-12" />
              </div>
            )}
          </div>
          <div className="space-y-3">
            <h2 className="text-xl font-bold text-[#F0F8FF]">نظام مايار كوينز ومحفظة شام كاش</h2>
            <p className="text-sm leading-relaxed text-[#D7ECFC]">
              مايار كوينز هي عملة منصة قيصر، تُكتسب عبر الدخول اليومي والاستبيانات والمهام والمسابقات، كما يمكن شحنها عبر محفظة شام كاش للشراء داخل التطبيق وتحويل الجوائز المالية.
            </p>
            <button
              type="button"
              onClick={() => (user ? onNavigate('wallet') : onOpenAuth('register'))}
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[#7DD3FC] hover:text-[#BAE6FD] cursor-pointer"
            >
              <span>{user ? 'عرض المحفظة ومتجر التطبيق' : 'سجل الآن وابدأ الجمع'}</span>
              <ArrowLeft className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-2xl border border-sky-200/25 bg-[#0C2F54]/72 backdrop-blur-md shadow-[inset_0_1px_0_rgba(224,242,254,0.16)] p-6 sm:p-8 flex flex-col sm:flex-row gap-6 items-center">
          <div className="h-36 w-36 shrink-0 overflow-hidden rounded-xl border border-[#7DD3FC]/40 bg-[#082240]">
            {!trophyImgError ? (
              <img
                src="/src/assets/images/caesar_royal_trophy_1795309181123.jpg"
                alt="كأس قيصر للجوائز الموثقة"
                referrerPolicy="no-referrer"
                onError={() => setTrophyImgError(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-[#38BDF8]">
                <Trophy className="h-12 w-12" />
              </div>
            )}
          </div>
          <div className="w-full space-y-3">
            <h2 className="text-xl font-bold text-[#F0F8FF]">أحدث الفائزين الموثقين</h2>
            {overview && overview.recentWinners.length > 0 ? (
              <ul className="divide-y divide-sky-200/20 text-sm">
                {overview.recentWinners.slice(0, 3).map((w) => (
                  <li key={w.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#F0F8FF]">{w.username}</p>
                      <p className="truncate text-xs text-[#A6CBE8]">
                        {w.source_title} · {w.prize_title}
                        {w.prize_type ? ` (${w.prize_type})` : ''}
                      </p>
                    </div>
                    {w.coins_awarded > 0 && (
                      <span className="font-mono-num text-xs font-bold text-[#7DD3FC] whitespace-nowrap">
                        +{w.coins_awarded.toLocaleString('en-US')}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-[#A6CBE8]">
                لا توجد نتائج فائزين مسجلة حتى الآن. ستظهر هنا جميع النتائج الموثقة فور إجراء السحوبات الرسمية.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Weekly Leaderboard */}
      <section className="rounded-2xl border border-sky-200/25 bg-[#0C2F54]/72 backdrop-blur-md shadow-[inset_0_1px_0_rgba(224,242,254,0.16)] p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-300/15 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#7DD3FC]/40 bg-[#38BDF8]/15 text-[#7DD3FC]">
              <Crown className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-[#F0F8FF]">متصدرو الأسبوع في مايار كوينز</h2>
              <p className="text-xs text-[#A6CBE8]">
                أعلى اللاعبين جمعاً للنقاط خلال الأيام السبعة الماضية من المسابقات والمهام والعجلة
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => (user ? onNavigate('wallet') : onOpenAuth('register'))}
            className="text-xs font-bold text-[#7DD3FC] hover:text-[#BAE6FD] cursor-pointer whitespace-nowrap"
          >
            {user ? 'اعرض ترتيبك ونقاطك' : 'انضم للمنافسة الآن'}
          </button>
        </div>

        {!overview?.weeklyLeaderboard || overview.weeklyLeaderboard.length === 0 ? (
          <p className="text-sm text-[#A6CBE8]">
            المنافسة الأسبوعية مفتوحة الآن — شارك في الألعاب اليومية واجمع أولى نقاطك لتتصدر القائمة!
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {overview.weeklyLeaderboard.map((leader, idx) => (
              <div
                key={`${leader.username}-${idx}`}
                className={`flex flex-col justify-between rounded-xl border p-4 space-y-2 ${
                  idx === 0
                    ? 'border-[#38BDF8]/60 bg-[#103D6D]/80'
                    : 'border-sky-300/15 bg-[#082240]/75'
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono-num font-bold text-[#7DD3FC]">#{idx + 1}</span>
                  <span className="font-mono-num text-[#8DB2CF]">{leader.txCount} عمليات</span>
                </div>
                <p className="truncate font-bold text-sm text-[#F0F8FF]" title={leader.username}>
                  {leader.username}
                </p>
                <p className="font-mono-num text-base font-bold text-[#BAE6FD]">
                  +{leader.earnedCoins.toLocaleString('en-US')} <span className="text-[11px] font-normal text-[#8DB2CF]">كوينز</span>
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Cosmic Observatory Showcase Portal */}
      <section className="relative overflow-hidden rounded-2xl border border-[#7DD3FC]/35 bg-[#0C2F54]/74 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(224,242,254,0.22),0_16px_40px_rgba(14,165,233,0.14)]">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs text-[#BAE6FD]">
                <Telescope className="h-4 w-4 text-[#7DD3FC]" />
                <span>المرصد السماوي والكوني</span>
                <span aria-hidden="true">·</span>
                <span>معرض فلكي بدقة عالية</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#F0F8FF] [text-wrap:balance]">
                أطلس المجرات والكواكب ومركبات UFO — رحلة بصرية بألوان سماوية
              </h2>
              <p className="text-sm leading-relaxed text-[#D7ECFC] max-w-xl">
                استعرض مجموعة منتقاة من صور المجرات الحلزونية، الحلقات الكوكبية، السدم الكونية، والصحون الطائرة في المدارات السماوية مع معاينة بانورامية كاملة.
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => onNavigate('cosmos')}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-[#38BDF8] px-6 py-2.5 text-sm font-bold text-[#041220] shadow-[0_0_24px_rgba(56,189,248,0.3)] hover:bg-[#7DD3FC] transition-colors cursor-pointer"
              >
                <span>فتح معرض المجرات والكواكب</span>
                <ArrowLeft className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="lg:col-span-5 relative min-h-[220px]">
            {!cosmosImgError ? (
              <img
                src="/src/assets/images/ufo_cosmos_horizon_1795323638525.jpg"
                alt="صحون طائرة تحلق في المدار السماوي فوق كوكب أزرق"
                referrerPolicy="no-referrer"
                onError={() => setCosmosImgError(true)}
                className="h-full w-full object-cover brightness-105"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-[#082240] text-[#38BDF8]">
                <Telescope className="h-14 w-14 opacity-70" />
              </div>
            )}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0C2F54]/85 via-transparent to-transparent hidden lg:block" />
          </div>
        </div>
      </section>
    </div>
  );
}
