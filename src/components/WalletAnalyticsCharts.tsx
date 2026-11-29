import React, { useState } from 'react';
import { Activity, BarChart3, TrendingUp } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { WalletHistory } from '../types';

interface WalletAnalyticsChartsProps {
  analytics: WalletHistory['analytics'] | undefined;
  loading: boolean;
}

const ARABIC_MONTHS: Record<string, string> = {
  '01': 'يناير',
  '02': 'فبراير',
  '03': 'مارس',
  '04': 'أبريل',
  '05': 'مايو',
  '06': 'يونيو',
  '07': 'يوليو',
  '08': 'أغسطس',
  '09': 'سبتمبر',
  '10': 'أكتوبر',
  '11': 'نوفمبر',
  '12': 'ديسمبر',
};

const ARABIC_WEEKDAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

function formatShortDay(ymd: string): string {
  const parts = ymd.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return ymd;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const weekday = ARABIC_WEEKDAYS[d.getUTCDay()] || '';
  return `${weekday} ${parts[2]}/${parts[1]}`;
}

function formatFullDay(ymd: string): string {
  const parts = ymd.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return ymd;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const weekday = ARABIC_WEEKDAYS[d.getUTCDay()] || '';
  return `${weekday} · ${ymd}`;
}

function formatMonthLabel(ym: string): string {
  const [year, month] = ym.split('-');
  const mName = ARABIC_MONTHS[month] || month;
  return `${mName} ${year}`;
}

function formatShortMonth(ym: string): string {
  const [, month] = ym.split('-');
  return ARABIC_MONTHS[month] || month;
}

interface Daily7ChartDatum {
  date: string;
  shortLabel: string;
  fullLabel: string;
  earned: number;
  spent: number;
  net: number;
  closingBalance: number;
  txCount: number;
}

function DailyCoinsTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: Daily7ChartDatum }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const d = payload[0].payload;
  return (
    <div
      dir="rtl"
      className="min-w-[210px] rounded-xl border border-sky-300/30 bg-[#06182C]/95 backdrop-blur-md p-3.5 text-xs shadow-2xl space-y-2"
    >
      <p className="border-b border-sky-300/15 pb-1.5 font-bold text-[#BAE6FD]">
        {d.fullLabel}
      </p>
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#8DB2CF]">المكتسب:</span>
          <span className="font-mono-num font-bold text-[#38BDF8]">
            +{d.earned.toLocaleString('en-US')}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#8DB2CF]">المصروف / المسحوب:</span>
          <span className="font-mono-num font-bold text-[#FB7185]">
            -{d.spent.toLocaleString('en-US')}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#8DB2CF]">صافي الحركة:</span>
          <span
            className={`font-mono-num font-bold ${
              d.net > 0 ? 'text-emerald-300' : d.net < 0 ? 'text-[#FB7185]' : 'text-[#C8E1F5]'
            }`}
          >
            {d.net > 0 ? `+${d.net.toLocaleString('en-US')}` : d.net.toLocaleString('en-US')}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-sky-300/15 pt-1">
          <span className="text-[#8DB2CF]">الرصيد بنهاية اليوم:</span>
          <span className="font-mono-num font-bold text-[#F0F8FF]">
            {d.closingBalance.toLocaleString('en-US')}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#8DB2CF]">عدد العمليات:</span>
          <span className="font-mono-num text-[#C8E1F5]">{d.txCount}</span>
        </div>
      </div>
    </div>
  );
}

export function WalletAnalyticsCharts({ analytics, loading }: WalletAnalyticsChartsProps) {
  const [weeklyMode, setWeeklyMode] = useState<'flow' | 'balance'>('flow');
  const [coinsMode, setCoinsMode] = useState<'trend' | 'sources'>('trend');
  const [hoveredCoinIdx, setHoveredCoinIdx] = useState<number | null>(null);
  const [hoveredPartIdx, setHoveredPartIdx] = useState<number | null>(null);

  if (loading && !analytics) {
    return (
      <section className="space-y-6">
        <div className="h-[360px] rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-[340px] rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6" />
          <div className="h-[340px] rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6" />
        </div>
      </section>
    );
  }

  if (!analytics) return null;

  const { totalEarnedCoins, monthlyCoins, coinsBySource, monthlyParticipations, daily7DaysCoins = [] } =
    analytics;

  const weeklyChartData: Daily7ChartDatum[] = daily7DaysCoins.map((d) => ({
    ...d,
    shortLabel: formatShortDay(d.date),
    fullLabel: formatFullDay(d.date),
  }));

  const weeklyEarned = weeklyChartData.reduce((sum, d) => sum + d.earned, 0);
  const weeklySpent = weeklyChartData.reduce((sum, d) => sum + d.spent, 0);
  const weeklyNet = weeklyEarned - weeklySpent;
  const weeklyTxCount = weeklyChartData.reduce((sum, d) => sum + d.txCount, 0);

  const avgMonthlyCoins =
    monthlyCoins.length > 0
      ? Math.round(monthlyCoins.reduce((sum, m) => sum + m.earned, 0) / monthlyCoins.length)
      : 0;
  const maxCoins = Math.max(100, ...monthlyCoins.map((m) => m.earned));

  const totalParticipations = monthlyParticipations.reduce((sum, m) => sum + m.total, 0);
  const maxParticipations = Math.max(4, ...monthlyParticipations.map((m) => m.total));
  const peakMonth = monthlyParticipations.reduce(
    (best, cur) => (cur.total > best.total ? cur : best),
    monthlyParticipations[0] || { month: '', total: 0 }
  );

  const svgW = 540;
  const svgH = 220;
  const padL = 44;
  const padR = 20;
  const padT = 18;
  const padB = 34;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const coinPoints = monthlyCoins.map((m, idx) => {
    const x =
      monthlyCoins.length > 1
        ? padL + (idx / (monthlyCoins.length - 1)) * plotW
        : padL + plotW / 2;
    const y = padT + plotH - (m.earned / maxCoins) * plotH;
    return { x, y, ...m };
  });

  const linePath = coinPoints.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const areaPath =
    coinPoints.length > 0
      ? `${linePath} L ${coinPoints[coinPoints.length - 1].x} ${padT + plotH} L ${coinPoints[0].x} ${padT + plotH} Z`
      : '';

  const activeCoinPoint =
    hoveredCoinIdx !== null ? coinPoints[hoveredCoinIdx] : coinPoints[coinPoints.length - 1];

  const activePartMonth =
    hoveredPartIdx !== null
      ? monthlyParticipations[hoveredPartIdx]
      : monthlyParticipations[monthlyParticipations.length - 1];

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-[#F0F8FF]">الإحصائيات المرئية للأداء</h2>
          <p className="text-xs text-[#8DB2CF]">
            متابعة حركة نقاط مايار كوينز خلال آخر 7 أيام وتحليل أدائك خلال الأشهر الستة الأخيرة
          </p>
        </div>
      </div>

      {/* Recharts 7-Day Mayar Coins Movement Card */}
      <div className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#38BDF8]/35 bg-[#38BDF8]/10 text-[#38BDF8]">
              <Activity className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#F0F8FF]">
                حركة نقاط مايار كوينز خلال الـ 7 أيام الماضية
              </h3>
              <p className="mt-0.5 text-xs text-[#8DB2CF]">
                المكتسب:{' '}
                <span className="font-mono-num font-bold text-[#38BDF8]">
                  +{weeklyEarned.toLocaleString('en-US')}
                </span>{' '}
                · المصروف:{' '}
                <span className="font-mono-num font-bold text-[#FB7185]">
                  -{weeklySpent.toLocaleString('en-US')}
                </span>{' '}
                · الصافي:{' '}
                <span
                  className={`font-mono-num font-bold ${
                    weeklyNet > 0
                      ? 'text-emerald-300'
                      : weeklyNet < 0
                      ? 'text-[#FB7185]'
                      : 'text-[#BAE6FD]'
                  }`}
                >
                  {weeklyNet > 0
                    ? `+${weeklyNet.toLocaleString('en-US')}`
                    : weeklyNet.toLocaleString('en-US')}
                </span>{' '}
                · العمليات:{' '}
                <span className="font-mono-num font-bold text-[#F0F8FF]">
                  {weeklyTxCount.toLocaleString('en-US')}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-[#082240]/80 p-1 border border-sky-300/10">
            <button
              type="button"
              onClick={() => setWeeklyMode('flow')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                weeklyMode === 'flow'
                  ? 'bg-[#38BDF8] text-[#041220] font-bold'
                  : 'text-[#8DB2CF] hover:text-[#F0F8FF]'
              }`}
            >
              التدفق اليومي
            </button>
            <button
              type="button"
              onClick={() => setWeeklyMode('balance')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                weeklyMode === 'balance'
                  ? 'bg-[#38BDF8] text-[#041220] font-bold'
                  : 'text-[#8DB2CF] hover:text-[#F0F8FF]'
              }`}
            >
              تطور الرصيد
            </button>
          </div>
        </div>

        <div className="h-[260px] sm:h-[280px] w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            {weeklyMode === 'flow' ? (
              <ComposedChart
                data={weeklyChartData}
                margin={{ top: 10, right: 16, left: 4, bottom: 4 }}
              >
                <CartesianGrid stroke="rgba(186,230,253,0.10)" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="shortLabel"
                  tick={{ fill: '#8DB2CF', fontSize: 11 }}
                  axisLine={{ stroke: 'rgba(186,230,253,0.18)' }}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="flow"
                  tick={{ fill: '#7AA3C4', fontSize: 11, fontFamily: 'IBM Plex Mono, monospace' }}
                  axisLine={false}
                  tickLine={false}
                  width={48}
                />
                <YAxis
                  yAxisId="bal"
                  orientation="right"
                  tick={{ fill: '#BAE6FD', fontSize: 11, fontFamily: 'IBM Plex Mono, monospace' }}
                  axisLine={false}
                  tickLine={false}
                  width={52}
                />
                <Tooltip
                  content={<DailyCoinsTooltip />}
                  cursor={{ fill: 'rgba(56,189,248,0.08)' }}
                />
                <Bar
                  yAxisId="flow"
                  dataKey="earned"
                  name="المكتسب"
                  fill="#38BDF8"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={26}
                />
                <Bar
                  yAxisId="flow"
                  dataKey="spent"
                  name="المصروف"
                  fill="#FB7185"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={26}
                />
                <Line
                  yAxisId="bal"
                  type="monotone"
                  dataKey="closingBalance"
                  name="الرصيد التراكمي"
                  stroke="#BAE6FD"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#BAE6FD', stroke: '#061220', strokeWidth: 2 }}
                  activeDot={{ r: 6, fill: '#38BDF8', stroke: '#F0F8FF', strokeWidth: 2 }}
                />
              </ComposedChart>
            ) : (
              <AreaChart
                data={weeklyChartData}
                margin={{ top: 10, right: 16, left: 4, bottom: 4 }}
              >
                <defs>
                  <linearGradient id="caesarWeeklyBalanceGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.42} />
                    <stop offset="95%" stopColor="#38BDF8" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(186,230,253,0.10)" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="shortLabel"
                  tick={{ fill: '#8DB2CF', fontSize: 11 }}
                  axisLine={{ stroke: 'rgba(186,230,253,0.18)' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#7AA3C4', fontSize: 11, fontFamily: 'IBM Plex Mono, monospace' }}
                  axisLine={false}
                  tickLine={false}
                  width={54}
                />
                <Tooltip
                  content={<DailyCoinsTooltip />}
                  cursor={{ stroke: 'rgba(56,189,248,0.4)', strokeWidth: 1 }}
                />
                <Area
                  type="monotone"
                  dataKey="closingBalance"
                  name="الرصيد بنهاية اليوم"
                  stroke="#38BDF8"
                  strokeWidth={2.5}
                  fill="url(#caesarWeeklyBalanceGrad)"
                  dot={{ r: 4, fill: '#BAE6FD', stroke: '#061220', strokeWidth: 2 }}
                  activeDot={{ r: 6, fill: '#38BDF8', stroke: '#F0F8FF', strokeWidth: 2 }}
                />
              </AreaChart>
            )}
          </ResponsiveContainer>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-sky-300/15 pt-3 text-xs text-[#C8E1F5]">
          <div className="flex flex-wrap items-center gap-5">
            {weeklyMode === 'flow' ? (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[#38BDF8]" />
                  <span>كوينز مكتسبة</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-xs bg-[#FB7185]" />
                  <span>كوينز مصروفة / مسحوبة</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-4 bg-[#BAE6FD]" />
                  <span>الرصيد بنهاية اليوم</span>
                </span>
              </>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#38BDF8]" />
                <span>الرصيد التراكمي بنهاية كل يوم (مايار كوينز)</span>
              </span>
            )}
          </div>
          {weeklyTxCount === 0 && (
            <span className="text-[#8DB2CF]">
              لا توجد حركات نقاط مسجلة خلال الأيام السبعة الماضية بعد.
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: Mayar Coins Earning Rate */}
        <div className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 flex flex-col justify-between space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#38BDF8]/35 bg-[#38BDF8]/10 text-[#38BDF8]">
                <TrendingUp className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#F0F8FF]">معدل كسب مايار كوينز</h3>
                <p className="text-xs text-[#8DB2CF]">
                  الإجمالي:{' '}
                  <span className="font-mono-num font-bold text-[#38BDF8]">
                    {totalEarnedCoins.toLocaleString('en-US')}
                  </span>{' '}
                  · المتوسط الشهري:{' '}
                  <span className="font-mono-num font-bold text-[#BAE6FD]">
                    {avgMonthlyCoins.toLocaleString('en-US')}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-[#082240]/80 p-1 border border-sky-300/10">
              <button
                type="button"
                onClick={() => setCoinsMode('trend')}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  coinsMode === 'trend'
                    ? 'bg-[#38BDF8] text-[#041220] font-bold'
                    : 'text-[#8DB2CF] hover:text-[#F0F8FF]'
                }`}
              >
                الاتجاه الشهري
              </button>
              <button
                type="button"
                onClick={() => setCoinsMode('sources')}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  coinsMode === 'sources'
                    ? 'bg-[#38BDF8] text-[#041220] font-bold'
                    : 'text-[#8DB2CF] hover:text-[#F0F8FF]'
                }`}
              >
                مصادر الكسب
              </button>
            </div>
          </div>

          {coinsMode === 'trend' ? (
            <div className="space-y-3">
              {activeCoinPoint && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-y border-sky-300/15 py-2 text-xs">
                  <span className="text-[#C8E1F5] font-medium">
                    {formatMonthLabel(activeCoinPoint.month)}
                  </span>
                  <div className="flex items-center gap-4">
                    <span className="text-[#8DB2CF]">
                      المكتسب:{' '}
                      <span className="font-mono-num font-bold text-[#38BDF8]">
                        +{activeCoinPoint.earned.toLocaleString('en-US')}
                      </span>
                    </span>
                    <span className="text-[#8DB2CF]">
                      العمليات:{' '}
                      <span className="font-mono-num font-bold text-[#F0F8FF]">
                        {activeCoinPoint.txCount}
                      </span>
                    </span>
                  </div>
                </div>
              )}

              <div className="w-full" dir="ltr">
                <svg
                  viewBox={`0 0 ${svgW} ${svgH}`}
                  className="w-full h-auto overflow-visible"
                  role="img"
                  aria-label="رسم بياني لمعدل كسب مايار كوينز الشهري"
                >
                  <defs>
                    <linearGradient id="caesarSkyArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.38" />
                      <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>

                  {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                    const y = padT + plotH - ratio * plotH;
                    const tickVal = Math.round(maxCoins * ratio);
                    return (
                      <g key={ratio}>
                        <line
                          x1={padL}
                          y1={y}
                          x2={svgW - padR}
                          y2={y}
                          stroke="rgba(186,230,253,0.10)"
                          strokeDasharray={ratio === 0 ? undefined : '3 3'}
                        />
                        <text
                          x={padL - 8}
                          y={y + 4}
                          textAnchor="end"
                          fill="#7AA3C4"
                          fontSize="10"
                          fontFamily="IBM Plex Mono, monospace"
                        >
                          {tickVal}
                        </text>
                      </g>
                    );
                  })}

                  {areaPath && <path d={areaPath} fill="url(#caesarSkyArea)" />}
                  {linePath && (
                    <path
                      d={linePath}
                      fill="none"
                      stroke="#38BDF8"
                      strokeWidth="2.5"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                  )}

                  {coinPoints.map((pt, idx) => {
                    const isActive =
                      hoveredCoinIdx !== null
                        ? hoveredCoinIdx === idx
                        : idx === coinPoints.length - 1;
                    return (
                      <g
                        key={pt.month}
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredCoinIdx(idx)}
                        onMouseLeave={() => setHoveredCoinIdx(null)}
                      >
                        <rect
                          x={pt.x - 28}
                          y={padT}
                          width={56}
                          height={plotH + padB}
                          fill="transparent"
                        />
                        {isActive && (
                          <line
                            x1={pt.x}
                            y1={padT}
                            x2={pt.x}
                            y2={padT + plotH}
                            stroke="rgba(56,189,248,0.4)"
                            strokeWidth="1"
                          />
                        )}
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={isActive ? 5.5 : 4}
                          fill={isActive ? '#BAE6FD' : '#38BDF8'}
                          stroke="#061220"
                          strokeWidth="2"
                        />
                        <text
                          x={pt.x}
                          y={svgH - 8}
                          textAnchor="middle"
                          fill={isActive ? '#BAE6FD' : '#8DB2CF'}
                          fontSize="11"
                          fontWeight={isActive ? '700' : '400'}
                        >
                          {formatShortMonth(pt.month)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>
          ) : (
            <div className="space-y-3 pt-1">
              {coinsBySource.length === 0 ? (
                <p className="py-12 text-center text-sm text-[#8DB2CF]">
                  لا توجد نقاط مكتسبة مسجلة بعد لعرض توزيع المصادر.
                </p>
              ) : (
                coinsBySource.map((src) => {
                  const pct =
                    totalEarnedCoins > 0 ? Math.round((src.coins / totalEarnedCoins) * 100) : 0;
                  return (
                    <div key={src.source} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#F0F8FF]">{src.label}</span>
                        <span className="font-mono-num text-[#C8E1F5]">
                          {src.coins.toLocaleString('en-US')} كوينز ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#082240]/80">
                        <div
                          className="h-full rounded-full bg-[#38BDF8] transition-all duration-300"
                          style={{ width: `${Math.max(3, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Chart 2: Monthly Participation History */}
        <div className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 flex flex-col justify-between space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#38BDF8]/35 bg-[#38BDF8]/10 text-[#38BDF8]">
                <BarChart3 className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#F0F8FF]">تاريخ المشاركات الشهرية</h3>
                <p className="text-xs text-[#8DB2CF]">
                  إجمالي المشاركات:{' '}
                  <span className="font-mono-num font-bold text-[#BAE6FD]">
                    {totalParticipations.toLocaleString('en-US')}
                  </span>
                  {peakMonth.total > 0 && (
                    <>
                      {' '}
                      · الذروة: <span>{formatShortMonth(peakMonth.month)}</span>
                    </>
                  )}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {activePartMonth && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-y border-sky-300/15 py-2 text-xs">
                <span className="font-medium text-[#C8E1F5]">
                  {formatMonthLabel(activePartMonth.month)}
                </span>
                <div className="flex flex-wrap items-center gap-3 font-mono-num text-[#8DB2CF]">
                  <span>عجلة: {activePartMonth.wheel}</span>
                  <span>قرعة: {activePartMonth.draws}</span>
                  <span>لوتو: {activePartMonth.lotto}</span>
                  <span>مسابقات: {activePartMonth.contests}</span>
                </div>
              </div>
            )}

            <div className="w-full" dir="ltr">
              <svg
                viewBox={`0 0 ${svgW} ${svgH}`}
                className="w-full h-auto overflow-visible"
                role="img"
                aria-label="رسم بياني لتاريخ المشاركات الشهرية في الألعاب والمسابقات"
              >
                {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                  const y = padT + plotH - ratio * plotH;
                  const tickVal = Math.round(maxParticipations * ratio);
                  return (
                    <g key={ratio}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={svgW - padR}
                        y2={y}
                        stroke="rgba(186,230,253,0.10)"
                        strokeDasharray={ratio === 0 ? undefined : '3 3'}
                      />
                      <text
                        x={padL - 8}
                        y={y + 4}
                        textAnchor="end"
                        fill="#7AA3C4"
                        fontSize="10"
                        fontFamily="IBM Plex Mono, monospace"
                      >
                        {tickVal}
                      </text>
                    </g>
                  );
                })}

                {monthlyParticipations.map((m, idx) => {
                  const colStep = plotW / Math.max(1, monthlyParticipations.length);
                  const cx = padL + colStep * idx + colStep / 2;
                  const barW = Math.min(34, colStep * 0.52);
                  const isActive =
                    hoveredPartIdx !== null
                      ? hoveredPartIdx === idx
                      : idx === monthlyParticipations.length - 1;

                  const segments = [
                    { key: 'wheel', value: m.wheel, color: '#38BDF8' },
                    { key: 'draws', value: m.draws, color: '#BAE6FD' },
                    { key: 'lotto', value: m.lotto, color: '#0284C7' },
                    { key: 'contests', value: m.contests, color: '#64748B' },
                  ];

                  let runningY = padT + plotH;

                  return (
                    <g
                      key={m.month}
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredPartIdx(idx)}
                      onMouseLeave={() => setHoveredPartIdx(null)}
                    >
                      <rect
                        x={cx - colStep / 2}
                        y={padT}
                        width={colStep}
                        height={plotH + padB}
                        fill="transparent"
                      />
                      {isActive && (
                        <rect
                          x={cx - barW / 2 - 4}
                          y={padT}
                          width={barW + 8}
                          height={plotH}
                          rx={4}
                          fill="rgba(56,189,248,0.08)"
                        />
                      )}
                      {segments.map((seg) => {
                        if (seg.value <= 0) return null;
                        const h = (seg.value / maxParticipations) * plotH;
                        runningY -= h;
                        return (
                          <rect
                            key={seg.key}
                            x={cx - barW / 2}
                            y={runningY}
                            width={barW}
                            height={Math.max(2, h)}
                            fill={seg.color}
                            rx={2}
                          />
                        );
                      })}
                      {m.total > 0 && (
                        <text
                          x={cx}
                          y={runningY - 6}
                          textAnchor="middle"
                          fill="#BAE6FD"
                          fontSize="10"
                          fontWeight="700"
                          fontFamily="IBM Plex Mono, monospace"
                        >
                          {m.total}
                        </text>
                      )}
                      <text
                        x={cx}
                        y={svgH - 8}
                        textAnchor="middle"
                        fill={isActive ? '#BAE6FD' : '#8DB2CF'}
                        fontSize="11"
                        fontWeight={isActive ? '700' : '400'}
                      >
                        {formatShortMonth(m.month)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[#C8E1F5]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#38BDF8]" />
                <span>عجلة قيصر</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#BAE6FD]" />
                <span>قرعة اليوم</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#0284C7]" />
                <span>لوتو قيصر</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#64748B]" />
                <span>المسابقات</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
