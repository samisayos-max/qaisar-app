import React, { useEffect, useState } from 'react';
import { Award, Check, CheckCircle2, Copy, Info, ShieldCheck, Users } from 'lucide-react';
import { apiRequest } from '../api';
import type { DailyDraw, UserProfile } from '../types';

interface DailyDrawScreenProps {
  user: UserProfile | null;
  onOpenAuth: (mode: 'login' | 'register') => void;
}

export function DailyDrawScreen({ user, onOpenAuth }: DailyDrawScreenProps) {
  const [draws, setDraws] = useState<DailyDraw[]>([]);
  const [notice, setNotice] = useState(
    'قد يتم إجراء سحب إضافي عند توفر شروط المشاركة المعلنة، ويُعلن عن نتيجته بشكل مستقل'
  );
  const [loading, setLoading] = useState(true);
  const [joiningId, setJoiningId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedHashId, setCopiedHashId] = useState<number | null>(null);
  const [verifiedDraw, setVerifiedDraw] = useState<DailyDraw | null>(null);

  const loadDraws = async () => {
    try {
      setLoading(true);
      const res = await apiRequest<{ additionalDrawNotice: string; draws: DailyDraw[] }>(
        '/api/games/draws'
      );
      setDraws(res.draws);
      if (res.additionalDrawNotice) setNotice(res.additionalDrawNotice);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر تحميل بيانات قرعة اليوم.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDraws();
  }, [user?.id]);

  const handleEnter = async (drawId: number) => {
    if (!user) {
      onOpenAuth('login');
      return;
    }
    setJoiningId(drawId);
    setFeedback(null);
    try {
      const res = await apiRequest<{ ok: boolean; message: string }>(
        `/api/games/draws/${drawId}/enter`,
        { method: 'POST' }
      );
      setFeedback({ type: 'ok', text: res.message });
      await loadDraws();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر تسجيل المشاركة.',
      });
    } finally {
      setJoiningId(null);
    }
  };

  const openDraws = draws.filter((d) => d.status === 'open');
  const completedDraws = draws.filter((d) => d.status === 'completed');

  return (
    <div className="space-y-8">
      <div className="border-b border-sky-300/15 pb-5">
        <p className="text-xs text-[#7DD3FC]">مشاركة مجانية وسحب عشوائي موثق</p>
        <h1 className="mt-1 text-3xl font-bold text-[#F0F8FF]">قرعة اليوم والسحوبات الإضافية</h1>
      </div>

      {/* Mandatory Additional Draw Notice */}
      <div className="flex items-start gap-3 rounded-xl border border-[#7DD3FC]/40 bg-[#0E365F]/75 backdrop-blur-md px-5 py-4">
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#7DD3FC]" />
        <p className="text-sm leading-relaxed text-[#E0F2FE]">{notice}</p>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'ok'
              ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-100'
              : 'border-red-400/45 bg-red-500/15 text-red-100'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Open Draws */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-[#F0F8FF]">السحوبات المفتوحة للمشاركة</h2>
        {loading ? (
          <p className="text-sm text-[#A6CBE8]">جاري التحميل...</p>
        ) : openDraws.length === 0 ? (
          <div className="rounded-xl border border-sky-200/25 bg-[#0C2F54]/72 backdrop-blur-md p-6 text-sm text-[#A6CBE8]">
            لا توجد سحوبات مفتوحة حالياً. يتم الإعلان عن السحوبات الجديدة فور تفعيلها من الإدارة.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {openDraws.map((draw) => (
              <div
                key={draw.id}
                className="flex flex-col justify-between rounded-2xl border border-[#7DD3FC]/30 bg-[#0C2F54]/74 backdrop-blur-md shadow-[inset_0_1px_0_rgba(224,242,254,0.16)] p-6"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#7DD3FC]">
                    <span>{draw.draw_type === 'additional' ? 'سحب إضافي مستقل' : 'قرعة اليوم'}</span>
                    <span className="font-mono-num text-[#A6CBE8]">{draw.draw_date}</span>
                  </div>
                  <h3 className="text-xl font-bold text-[#F0F8FF]">{draw.title}</h3>
                  <p className="text-sm leading-relaxed text-[#D7ECFC]">{draw.rules}</p>
                  <div className="pt-2 text-sm text-[#D7ECFC]">
                    <span className="text-[#A6CBE8]">الجائزة المعلنة: </span>
                    <span className="font-bold text-[#BAE6FD]">{draw.prize_title}</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-[#A6CBE8]">
                    <Users className="h-4 w-4 text-[#7DD3FC]" />
                    <span className="font-mono-num">
                      عدد المشاركين المسجلين: {draw.entry_count.toLocaleString('en-US')}
                    </span>
                  </div>
                </div>

                <div className="mt-6">
                  {draw.hasEntered ? (
                    <div className="flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-4 py-2 text-sm font-medium text-emerald-100">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>تم تسجيل مشاركتك المجانية</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={joiningId === draw.id}
                      onClick={() => handleEnter(draw.id)}
                      className="min-h-[44px] w-full rounded-lg bg-[#38BDF8] px-5 py-2.5 text-sm font-bold text-[#041220] hover:bg-[#7DD3FC] disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      {joiningId === draw.id
                        ? 'جاري تسجيل المشاركة...'
                        : user
                        ? 'المشاركة المجانية الآن'
                        : 'سجل الدخول للمشاركة مجاناً'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Completed Draws Archive */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-[#F0F8FF]">سجل السحوبات السابقة والنتائج الموثقة</h2>
        {completedDraws.length === 0 ? (
          <div className="rounded-xl border border-sky-200/25 bg-[#0C2F54]/72 backdrop-blur-md p-6 text-sm text-[#A6CBE8]">
            لم يتم تنفيذ سحوبات مكتملة بعد. ستُوثق هنا نتائج كل سحب وتاريخه واسم الفائز ورمز التحقق.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-sky-200/25 bg-[#0C2F54]/72 backdrop-blur-md">
            <table className="w-full text-right text-sm">
              <thead className="border-b border-sky-300/15 text-xs text-[#8DB2CF]">
                <tr>
                  <th className="px-4 py-3 font-medium">السحب</th>
                  <th className="px-4 py-3 font-medium">النوع</th>
                  <th className="px-4 py-3 font-medium">تاريخ السحب</th>
                  <th className="px-4 py-3 font-medium">الجائزة</th>
                  <th className="px-4 py-3 font-medium">الفائز</th>
                  <th className="px-4 py-3 font-medium">رمز التوثيق</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-300/10">
                {completedDraws.map((d) => (
                  <tr key={d.id} className="hover:bg-sky-300/[0.04]">
                    <td className="px-4 py-3 font-medium text-[#F0F8FF]">{d.title}</td>
                    <td className="px-4 py-3 text-xs text-[#C8E1F5]">
                      {d.draw_type === 'additional' ? 'سحب إضافي' : 'قرعة يومية'}
                    </td>
                    <td className="px-4 py-3 font-mono-num text-xs text-[#C8E1F5]">
                      {d.completed_at || d.draw_date}
                    </td>
                    <td className="px-4 py-3 text-[#BAE6FD]">{d.prize_title}</td>
                    <td className="px-4 py-3 font-bold text-[#38BDF8]">
                      <span className="inline-flex items-center gap-1.5">
                        <Award className="h-4 w-4" />
                        <span>{d.winner_username || '—'}</span>
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono-num text-xs text-[#8DB2CF]">
                      {d.draw_seed_hash ? (
                        <div className="inline-flex items-center gap-2">
                          <span className="truncate max-w-[140px]" dir="ltr" title={d.draw_seed_hash}>
                            {d.draw_seed_hash}
                          </span>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(d.draw_seed_hash || '');
                                setCopiedHashId(d.id);
                                window.setTimeout(() => setCopiedHashId(null), 2000);
                              } catch {
                                // ignore clipboard block
                              }
                            }}
                            title="نسخ رمز التوثيق"
                            className="inline-flex items-center gap-1 rounded border border-sky-300/20 px-2 py-1 text-[11px] text-[#BAE6FD] hover:bg-sky-300/10 cursor-pointer"
                          >
                            {copiedHashId === d.id ? (
                              <Check className="h-3 w-3 text-emerald-300" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setVerifiedDraw(d)}
                            className="inline-flex items-center gap-1 rounded border border-[#38BDF8]/40 px-2 py-1 text-[11px] text-[#38BDF8] hover:bg-[#38BDF8] hover:text-[#041220] cursor-pointer whitespace-nowrap"
                          >
                            <ShieldCheck className="h-3 w-3" />
                            <span>تحقق</span>
                          </button>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {verifiedDraw && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#030D1A]/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#38BDF8]/40 bg-[#0B2B4E] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-sky-300/15 pb-3">
              <div className="flex items-center gap-2 text-[#38BDF8]">
                <ShieldCheck className="h-5 w-5" />
                <h3 className="text-lg font-bold text-[#F0F8FF]">توثيق نزاهة السحب</h3>
              </div>
              <button
                type="button"
                onClick={() => setVerifiedDraw(null)}
                className="rounded-lg border border-sky-300/20 px-3 py-1 text-xs text-[#C8E1F5] hover:bg-sky-300/10 cursor-pointer"
              >
                إغلاق
              </button>
            </div>
            <div className="space-y-2.5 text-sm text-[#D7ECFC]">
              <p>
                <span className="text-[#8DB2CF]">اسم السحب: </span>
                <strong className="text-[#F0F8FF]">{verifiedDraw.title}</strong>
              </p>
              <p>
                <span className="text-[#8DB2CF]">الفائز الموثق: </span>
                <strong className="text-[#38BDF8]">{verifiedDraw.winner_username || '—'}</strong>
              </p>
              <p>
                <span className="text-[#8DB2CF]">عدد المشاركين المسجلين: </span>
                <span className="font-mono-num text-[#F0F8FF]">{verifiedDraw.entry_count}</span>
              </p>
              <div className="rounded-xl border border-sky-300/15 bg-[#082240]/85 p-3.5 space-y-1.5">
                <p className="text-xs text-[#8DB2CF]">بصمة التوثيق التشفيرية (SHA-256 Seed Hash)</p>
                <p className="font-mono-num text-xs text-[#BAE6FD] break-all" dir="ltr">
                  {verifiedDraw.draw_seed_hash}
                </p>
              </div>
              <p className="text-xs leading-relaxed text-[#8DB2CF]">
                يُولد هذا التوقيع تلقائياً على الخادم باستخدام مولد الأرقام العشوائي الآمن لحظة إغلاق السحب وتوثيق الفائز، ولا يمكن تعديله بأثر رجعي.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
