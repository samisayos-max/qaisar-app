import React, { useEffect, useState } from 'react';
import { CheckCircle2, Shuffle, Ticket, Trophy } from 'lucide-react';
import { apiRequest } from '../api';
import type { LottoRound, UserProfile } from '../types';

interface LottoScreenProps {
  user: UserProfile | null;
  onOpenAuth: (mode: 'login' | 'register') => void;
}

export function LottoScreen({ user, onOpenAuth }: LottoScreenProps) {
  const [rounds, setRounds] = useState<LottoRound[]>([]);
  const [lottoWinners, setLottoWinners] = useState<
    Array<{
      id: number;
      source_title: string;
      username: string;
      prize_title: string;
      coins_awarded: number;
      created_at: string;
    }>
  >([]);
  const [selectedNumbers, setSelectedNumbers] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadLotto = async () => {
    try {
      setLoading(true);
      const data = await apiRequest<{
        rounds: LottoRound[];
        lottoWinners: typeof lottoWinners;
      }>('/api/games/lotto');
      setRounds(data.rounds);
      setLottoWinners(data.lottoWinners);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر تحميل بيانات لوتو قيصر.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLotto();
  }, [user?.id]);

  const activeRound = rounds.find((r) => r.status === 'open') || null;
  const completedRounds = rounds.filter((r) => r.status === 'completed');

  useEffect(() => {
    setSelectedNumbers([]);
  }, [activeRound?.id]);

  const toggleNumber = (num: number) => {
    if (!activeRound || activeRound.myTicket) return;
    if (selectedNumbers.includes(num)) {
      setSelectedNumbers(selectedNumbers.filter((n) => n !== num));
    } else if (selectedNumbers.length < activeRound.pick_count) {
      setSelectedNumbers([...selectedNumbers, num].sort((a, b) => a - b));
    }
  };

  const pickRandomNumbers = () => {
    if (!activeRound || activeRound.myTicket) return;
    const pool = Array.from({ length: activeRound.max_number }, (_, i) => i + 1);
    const chosen: number[] = [];
    while (chosen.length < activeRound.pick_count && pool.length > 0) {
      const idx = Math.floor(Math.random() * pool.length);
      chosen.push(pool[idx]);
      pool.splice(idx, 1);
    }
    setSelectedNumbers(chosen.sort((a, b) => a - b));
  };

  const handleSubmitTicket = async () => {
    if (!user) {
      onOpenAuth('login');
      return;
    }
    if (!activeRound) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ ok: boolean; message: string }>(
        `/api/games/lotto/${activeRound.id}/ticket`,
        {
          method: 'POST',
          body: JSON.stringify({ numbers: selectedNumbers }),
        }
      );
      setFeedback({ type: 'ok', text: res.message });
      setSelectedNumbers([]);
      await loadLotto();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر تسجيل التذكرة.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-sky-300/15 pb-5">
        <p className="text-xs text-[#7DD3FC]">مشاركة مجانية · سحب رسمي للأرقام الفائزة</p>
        <h1 className="mt-1 text-3xl font-bold text-[#F0F8FF]">لوتو قيصر</h1>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'ok'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
              : 'border-red-500/40 bg-red-500/10 text-red-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-[#8DB2CF]">جاري التحميل...</p>
      ) : activeRound ? (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Number Selection Board */}
          <div className="lg:col-span-7 rounded-2xl border border-[#7DD3FC]/35 bg-[#0C2F54]/74 backdrop-blur-md shadow-[inset_0_1px_0_rgba(224,242,254,0.18)] p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs text-[#BAE6FD]">
                  الجولة رقم {activeRound.round_number} · موعد السحب {activeRound.draw_date || 'قريباً'}
                </p>
                <h2 className="mt-1 text-2xl font-bold text-[#F0F8FF]">{activeRound.title}</h2>
                <p className="mt-1 text-sm text-[#D7ECFC]">
                  اختر {activeRound.pick_count} أرقام مختلفة من 1 إلى {activeRound.max_number} مجاناً.
                </p>
              </div>
              <div className="text-left text-xs text-[#A6CBE8]">
                <span>التذاكر المسجلة</span>
                <p className="font-mono-num text-lg font-bold text-[#F0F8FF]">
                  {activeRound.ticket_count.toLocaleString('en-US')}
                </p>
              </div>
            </div>

            {activeRound.myTicket ? (
              <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/15 p-5 space-y-3">
                <div className="flex items-center gap-2 text-emerald-100 font-bold text-sm">
                  <CheckCircle2 className="h-5 w-5" />
                  <span>تذكرتك المجانية مسجلة لهذه الجولة</span>
                </div>
                <div className="flex flex-wrap gap-2" dir="ltr">
                  {activeRound.myTicket.numbers.map((n) => (
                    <span
                      key={n}
                      className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#7DD3FC] bg-[#0E3A66]/85 font-mono-num text-base font-bold text-[#E0F2FE]"
                    >
                      {n}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-6 sm:grid-cols-9 gap-2" dir="ltr">
                  {Array.from({ length: activeRound.max_number }, (_, idx) => idx + 1).map((num) => {
                    const isSelected = selectedNumbers.includes(num);
                    return (
                      <button
                        key={num}
                        type="button"
                        onClick={() => toggleNumber(num)}
                        className={`min-h-[44px] rounded-lg border font-mono-num text-sm font-bold transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-[#7DD3FC] bg-[#38BDF8] text-[#041220]'
                            : 'border-sky-200/20 bg-[#082240]/80 text-[#D7ECFC] hover:border-[#7DD3FC]/60'
                        }`}
                      >
                        {num}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 border-t border-sky-300/15 pt-5">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={pickRandomNumbers}
                      className="min-h-[42px] inline-flex items-center gap-2 rounded-lg border border-sky-300/20 bg-transparent px-4 py-2 text-sm font-medium text-[#F0F8FF] hover:bg-sky-300/10 transition-colors cursor-pointer"
                    >
                      <Shuffle className="h-4 w-4 text-[#38BDF8]" />
                      <span>اختيار عشوائي</span>
                    </button>
                    <span className="font-mono-num text-xs text-[#8DB2CF]">
                      {selectedNumbers.length} / {activeRound.pick_count}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={submitting || (Boolean(user) && selectedNumbers.length !== activeRound.pick_count)}
                    onClick={handleSubmitTicket}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-[#38BDF8] px-6 py-2.5 text-sm font-bold text-[#041220] hover:bg-[#7DD3FC] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <Ticket className="h-4 w-4" />
                    <span>
                      {submitting
                        ? 'جاري التسجيل...'
                        : user
                        ? 'تأكيد التذكرة المجانية'
                        : 'سجل الدخول للمشاركة'}
                    </span>
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Prize Tiers & Rules */}
          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-xl border border-sky-200/25 bg-[#0C2F54]/72 backdrop-blur-md shadow-[inset_0_1px_0_rgba(224,242,254,0.16)] p-6">
              <h3 className="text-lg font-bold text-[#F0F8FF]">جوائز مطابقة الأرقام</h3>
              <p className="mt-1 text-xs text-[#A6CBE8]">{activeRound.jackpot_description}</p>
              <ul className="mt-4 divide-y divide-sky-200/20 text-sm">
                <li className="flex items-center justify-between py-2.5">
                  <span className="text-[#F0F8FF]">مطابقة 6 أرقام (الجائزة الكبرى)</span>
                  <span className="font-mono-num font-bold text-[#7DD3FC]">
                    {activeRound.match6_coins.toLocaleString('en-US')} كوينز
                  </span>
                </li>
                <li className="flex items-center justify-between py-2.5">
                  <span className="text-[#D7ECFC]">مطابقة 5 أرقام</span>
                  <span className="font-mono-num font-bold text-[#BAE6FD]">
                    {activeRound.match5_coins.toLocaleString('en-US')} كوينز
                  </span>
                </li>
                <li className="flex items-center justify-between py-2.5">
                  <span className="text-[#D7ECFC]">مطابقة 4 أرقام</span>
                  <span className="font-mono-num font-bold text-[#BAE6FD]">
                    {activeRound.match4_coins.toLocaleString('en-US')} كوينز
                  </span>
                </li>
                <li className="flex items-center justify-between py-2.5">
                  <span className="text-[#D7ECFC]">مطابقة 3 أرقام</span>
                  <span className="font-mono-num font-bold text-[#BAE6FD]">
                    {activeRound.match3_coins.toLocaleString('en-US')} كوينز
                  </span>
                </li>
              </ul>
            </div>

            <div className="rounded-xl border border-sky-200/25 bg-[#0C2F54]/72 backdrop-blur-md shadow-[inset_0_1px_0_rgba(224,242,254,0.16)] p-6">
              <h3 className="text-lg font-bold text-[#F0F8FF]">أحدث فائزي اللوتو</h3>
              {lottoWinners.length === 0 ? (
                <p className="mt-3 text-sm text-[#A6CBE8]">
                  لا توجد نتائج فائزين مسجلة حتى الآن. ستظهر هنا نتائج الجولات بعد سحبها.
                </p>
              ) : (
                <ul className="mt-4 divide-y divide-sky-200/20 text-sm">
                  {lottoWinners.slice(0, 6).map((w) => (
                    <li key={w.id} className="flex items-center justify-between py-2.5">
                      <div>
                        <p className="font-semibold text-[#F0F8FF]">{w.username}</p>
                        <p className="text-xs text-[#A6CBE8]">{w.prize_title}</p>
                      </div>
                      <span className="font-mono-num text-xs font-bold text-[#7DD3FC]">
                        +{w.coins_awarded.toLocaleString('en-US')}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      ) : (
        <div className="rounded-xl border border-sky-200/25 bg-[#0C2F54]/72 backdrop-blur-md p-6 text-sm text-[#A6CBE8]">
          لا توجد جولة لوتو مفتوحة حالياً. يتم فتح الجولات الجديدة من لوحة الإدارة.
        </div>
      )}

      {/* Past Lotto Rounds */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-[#F0F8FF]">النتائج السابقة للوتو قيصر</h2>
        {completedRounds.length === 0 ? (
          <div className="rounded-xl border border-sky-200/25 bg-[#0C2F54]/72 backdrop-blur-md p-6 text-sm text-[#A6CBE8]">
            لم يتم سحب أي جولة سابقة بعد.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {completedRounds.map((r) => (
              <div key={r.id} className="rounded-xl border border-sky-200/25 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-4">
                <div className="flex items-center justify-between text-xs text-[#8DB2CF]">
                  <span>الجولة {r.round_number}</span>
                  <span className="font-mono-num">{r.completed_at || r.draw_date}</span>
                </div>
                <h3 className="text-lg font-bold text-[#F0F8FF]">{r.title}</h3>
                {r.winningNumbers && (
                  <div className="flex flex-wrap gap-2" dir="ltr">
                    {r.winningNumbers.map((num) => (
                      <span
                        key={num}
                        className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#38BDF8] bg-[#0B2239] font-mono-num text-sm font-bold text-[#BAE6FD]"
                      >
                        {num}
                      </span>
                    ))}
                  </div>
                )}
                {r.myTicket && (
                  <div className="border-t border-sky-300/15 pt-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#C8E1F5]">
                      <span>تذكرتك في هذه الجولة:</span>
                      <span className="inline-flex items-center gap-1 text-[#38BDF8] font-bold">
                        <Trophy className="h-3.5 w-3.5" />
                        <span>
                          مطابقة {r.myTicket.matched_count} ({r.myTicket.coins_won.toLocaleString('en-US')} كوينز)
                        </span>
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5" dir="ltr">
                      {r.myTicket.numbers.map((num) => {
                        const matched = r.winningNumbers?.includes(num);
                        return (
                          <span
                            key={num}
                            className={`flex h-8 w-8 items-center justify-center rounded-md border font-mono-num text-xs font-bold ${
                              matched
                                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                                : 'border-sky-300/20 bg-[#082240]/75 text-[#8DB2CF]'
                            }`}
                          >
                            {num}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
