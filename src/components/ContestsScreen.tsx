import React, { useEffect, useState } from 'react';
import { Award, Calendar, CheckCircle2, HelpCircle, Trophy, Users } from 'lucide-react';
import { apiRequest } from '../api';
import type { ContestItem, UserProfile } from '../types';

interface ContestsScreenProps {
  user: UserProfile | null;
  onUserUpdated: (user: UserProfile) => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
}

export function ContestsScreen({ user, onUserUpdated, onOpenAuth }: ContestsScreenProps) {
  const [contests, setContests] = useState<ContestItem[]>([]);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [answersByContest, setAnswersByContest] = useState<Record<number, Record<string, string>>>({});
  const [loading, setLoading] = useState(true);
  const [joiningId, setJoiningId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadContests = async () => {
    try {
      setLoading(true);
      const data = await apiRequest<{ contests: ContestItem[] }>('/api/contests');
      setContests(data.contests);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر تحميل المسابقات.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadContests();
  }, [user?.id]);

  const setQuestionAnswer = (contestId: number, questionId: string, value: string) => {
    setAnswersByContest((prev) => ({
      ...prev,
      [contestId]: {
        ...(prev[contestId] || {}),
        [questionId]: value,
      },
    }));
  };

  const handleJoin = async (contest: ContestItem) => {
    if (!user) {
      onOpenAuth('login');
      return;
    }

    const questions = contest.questions || [];
    const userAnswers = answersByContest[contest.id] || {};
    if (questions.length > 0) {
      const missing = questions.some((q) => !(userAnswers[q.id] || '').trim());
      if (missing) {
        setFeedback({
          type: 'err',
          text: 'يرجى الإجابة على جميع أسئلة المسابقة قبل إرسال مشاركتك.',
        });
        return;
      }
    }

    setJoiningId(contest.id);
    setFeedback(null);
    try {
      const res = await apiRequest<{
        user: UserProfile;
        message: string;
      }>(`/api/contests/${contest.id}/join`, {
        method: 'POST',
        body: JSON.stringify({
          note: notes[contest.id] || '',
          answers: questions.length > 0 ? userAnswers : undefined,
        }),
      });
      onUserUpdated(res.user);
      setFeedback({ type: 'ok', text: res.message });
      await loadContests();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر الانضمام للمسابقة.',
      });
    } finally {
      setJoiningId(null);
    }
  };

  const activeContests = contests.filter((c) => c.status === 'active');
  const closedContests = contests.filter((c) => c.status === 'closed');

  return (
    <div className="space-y-8">
      <div className="border-b border-sky-300/15 pb-5">
        <p className="text-xs text-[#7DD3FC]">تنافس حر · أسئلة تفاعلية ومكافآت موثقة</p>
        <h1 className="mt-1 text-3xl font-bold text-[#F0F8FF]">المسابقات</h1>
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

      {/* Active Contests */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-[#F0F8FF]">المسابقات النشطة</h2>
        {loading ? (
          <p className="text-sm text-[#8DB2CF]">جاري التحميل...</p>
        ) : activeContests.length === 0 ? (
          <div className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 text-sm text-[#8DB2CF]">
            لا توجد مسابقات نشطة حالياً.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {activeContests.map((contest) => {
              const questions = contest.questions || [];
              const currentAnswers = answersByContest[contest.id] || {};
              return (
                <div
                  key={contest.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#38BDF8]/25 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-5"
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#8DB2CF]">
                      <span className="inline-flex items-center gap-1 text-[#7DD3FC]">
                        <Calendar className="h-3.5 w-3.5" />
                        <span className="font-mono-num">
                          {contest.start_date} — {contest.end_date}
                        </span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-mono-num">
                        <Users className="h-3.5 w-3.5" />
                        <span>{contest.participant_count.toLocaleString('en-US')} مشارك</span>
                      </span>
                      {questions.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-mono-num text-[#BAE6FD]">
                            <HelpCircle className="h-3.5 w-3.5" />
                            <span>{questions.length} أسئلة تحدي</span>
                          </span>
                        </>
                      )}
                    </div>

                    <h3 className="text-xl font-bold text-[#F0F8FF]">{contest.title}</h3>
                    <p className="text-sm leading-relaxed text-[#C8E1F5]">{contest.description}</p>

                    <div className="grid grid-cols-2 gap-3 border-t border-sky-300/15 pt-3 text-sm">
                      <div>
                        <p className="text-xs text-[#8DB2CF]">الجائزة الكبرى</p>
                        <p className="mt-0.5 font-bold text-[#BAE6FD]">{contest.prize_description}</p>
                      </div>
                      <div>
                        <p className="text-xs text-[#8DB2CF]">مكافأة المشاركة الفورية</p>
                        <p className="mt-0.5 font-mono-num font-bold text-[#38BDF8]">
                          +{contest.entry_reward_coins.toLocaleString('en-US')} كوينز
                        </p>
                      </div>
                    </div>
                  </div>

                  <div>
                    {contest.hasJoined ? (
                      <div className="space-y-2">
                        <div className="flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm font-medium text-emerald-200">
                          <CheckCircle2 className="h-4 w-4" />
                          <span>تم تسجيل مشاركتك وإجاباتك في هذه المسابقة</span>
                        </div>
                        {contest.myEntry && contest.myEntry.totalGradable > 0 && (
                          <p className="text-center text-xs text-[#8DB2CF]">
                            تم حفظ إجاباتك على {contest.myEntry.totalGradable} أسئلة؛ تُعلن النتيجة الرسمية عند إغلاق المسابقة.
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {questions.length > 0 && (
                          <div className="space-y-3 border-t border-sky-300/15 pt-4">
                            {questions.map((q, qIdx) => (
                              <div
                                key={q.id}
                                className="rounded-xl border border-sky-300/15 bg-[#082240]/80 p-3.5 space-y-2.5"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <p className="text-sm font-bold text-[#F0F8FF]">
                                    <span className="font-mono-num text-[#38BDF8] ml-1.5">
                                      {qIdx + 1}.
                                    </span>
                                    {q.questionText}
                                  </p>
                                </div>
                                {q.questionType === 'mcq' && q.options.length > 0 ? (
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {q.options.map((opt) => {
                                      const selected = currentAnswers[q.id] === opt;
                                      return (
                                        <button
                                          key={opt}
                                          type="button"
                                          onClick={() => setQuestionAnswer(contest.id, q.id, opt)}
                                          className={`min-h-[38px] rounded-lg border px-3 py-2 text-right text-xs font-medium transition-colors cursor-pointer ${
                                            selected
                                              ? 'border-[#38BDF8] bg-[#102E4C] text-[#BAE6FD] font-bold'
                                              : 'border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md text-[#C8E1F5] hover:border-sky-300/35'
                                          }`}
                                        >
                                          {opt}
                                        </button>
                                      );
                                    })}
                                  </div>
                                ) : (
                                  <input
                                    type="text"
                                    value={currentAnswers[q.id] || ''}
                                    onChange={(e) =>
                                      setQuestionAnswer(contest.id, q.id, e.target.value)
                                    }
                                    placeholder="اكتب إجابتك هنا..."
                                    className="w-full rounded-lg border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md px-3 py-2 text-xs text-[#F0F8FF] placeholder:text-[#7AA3C4] focus:border-[#38BDF8] focus:outline-none"
                                  />
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        <input
                          type="text"
                          value={notes[contest.id] || ''}
                          onChange={(e) => setNotes({ ...notes, [contest.id]: e.target.value })}
                          placeholder="ملاحظة أو مشاركة اختيارية للمسابقة..."
                          className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF] placeholder:text-[#7AA3C4] focus:border-[#38BDF8] focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={joiningId === contest.id}
                          onClick={() => handleJoin(contest)}
                          className="min-h-[44px] w-full rounded-lg bg-[#38BDF8] px-5 py-2.5 text-sm font-bold text-[#041220] hover:bg-[#7DD3FC] disabled:opacity-50 transition-colors cursor-pointer"
                        >
                          {joiningId === contest.id
                            ? 'جاري إرسال المشاركة...'
                            : user
                            ? questions.length > 0
                              ? 'إرسال الإجابات والمشاركة مجاناً'
                              : 'المشاركة في المسابقة مجاناً'
                            : 'سجل الدخول للمشاركة'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Closed Contests & Winners Archive */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-[#F0F8FF]">سجل المسابقات المنتهية والفائزين</h2>
        {closedContests.length === 0 ? (
          <div className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 text-sm text-[#8DB2CF]">
            لا توجد مسابقات منتهية حتى الآن.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {closedContests.map((c) => (
              <div key={c.id} className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-3">
                <div className="flex items-center justify-between text-xs text-[#8DB2CF]">
                  <span className="font-mono-num">
                    {c.start_date} — {c.end_date}
                  </span>
                  <span className="font-mono-num">{c.participant_count} مشارك</span>
                </div>
                <h3 className="text-lg font-bold text-[#F0F8FF]">{c.title}</h3>
                <p className="text-sm text-[#C8E1F5]">{c.prize_description}</p>
                {c.questions && c.questions.length > 0 && (
                  <details className="rounded-lg border border-sky-300/15 bg-[#082240]/80 p-3 text-xs">
                    <summary className="cursor-pointer font-bold text-[#BAE6FD]">
                      عرض الأسئلة والإجابات المعتمدة ({c.questions.length})
                    </summary>
                    <ul className="mt-3 space-y-2 border-t border-sky-300/15 pt-2">
                      {c.questions.map((q, idx) => (
                        <li key={q.id} className="space-y-0.5 text-[#C8E1F5]">
                          <p className="font-bold text-[#F0F8FF]">
                            {idx + 1}. {q.questionText}
                          </p>
                          {q.correctAnswer && (
                            <p className="text-emerald-300">الإجابة: {q.correctAnswer}</p>
                          )}
                          {q.explanation && <p className="text-[#8DB2CF]">{q.explanation}</p>}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                <div className="border-t border-sky-300/15 pt-3 flex items-center justify-between text-sm">
                  <span className="inline-flex items-center gap-1.5 text-[#38BDF8] font-bold">
                    <Trophy className="h-4 w-4" />
                    <span>الفائز: {c.winner_username || 'لم يحدد بعد'}</span>
                  </span>
                  {c.result_notes && (
                    <span className="inline-flex items-center gap-1 text-xs text-[#8DB2CF]">
                      <Award className="h-3.5 w-3.5" />
                      <span>{c.result_notes}</span>
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

