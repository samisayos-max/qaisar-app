import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { apiRequest } from '../api';
import type { ContestQuestion } from '../types';

interface AiContestStudioProps {
  attachedQuestions: ContestQuestion[];
  onApplyToContest: (payload: {
    title?: string;
    description?: string;
    questions: ContestQuestion[];
  }) => void;
  onFeedback: (fb: { type: 'ok' | 'err'; text: string }) => void;
}

const TOPIC_PRESETS = [
  'الفضاء والمجرات والكواكب',
  'التاريخ العربي والحضارات',
  'الثقافة العامة والعلوم',
  'الألغاز والمنطق الذكي',
  'التقنية والابتكار الحديث',
  'الرياضة والبطولات العالمية',
];

export function AiContestStudio({
  attachedQuestions,
  onApplyToContest,
  onFeedback,
}: AiContestStudioProps) {
  const [topic, setTopic] = useState('الفضاء والمجرات والكواكب');
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard' | 'mixed'>('mixed');
  const [questionType, setQuestionType] = useState<'mcq' | 'short_answer' | 'riddle' | 'mixed'>('mcq');
  const [tone, setTone] = useState<'royal' | 'engaging' | 'academic'>('royal');
  const [count, setCount] = useState('5');
  const [customInstructions, setCustomInstructions] = useState('');

  const [generating, setGenerating] = useState(false);
  const [refiningId, setRefiningId] = useState<string | null>(null);
  const [suggestedTitle, setSuggestedTitle] = useState('');
  const [suggestedDescription, setSuggestedDescription] = useState('');
  const [draftQuestions, setDraftQuestions] = useState<ContestQuestion[]>([]);
  const [copiedAll, setCopiedAll] = useState(false);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    setGenerating(true);
    try {
      const res = await apiRequest<{
        contestTitle: string;
        contestDescription: string;
        questions: ContestQuestion[];
      }>('/api/admin/ai/generate-questions', {
        method: 'POST',
        body: JSON.stringify({
          topic: topic.trim(),
          difficulty,
          questionType,
          tone,
          count: Number(count) || 5,
          customInstructions: customInstructions.trim() || undefined,
        }),
      });
      setSuggestedTitle(res.contestTitle);
      setSuggestedDescription(res.contestDescription);
      setDraftQuestions(res.questions);
      onApplyToContest({
        title: res.contestTitle,
        description: res.contestDescription,
        questions: res.questions,
      });
      onFeedback({
        type: 'ok',
        text: `تم توليد ${res.questions.length} أسئلة احترافية وتجهيزها في نموذج المسابقة بالأسفل.`,
      });
    } catch (err) {
      onFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر توليد الأسئلة بالذكاء الاصطناعي.',
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleRefineQuestion = async (question: ContestQuestion) => {
    setRefiningId(question.id);
    try {
      const res = await apiRequest<{ question: ContestQuestion }>('/api/admin/ai/refine-question', {
        method: 'POST',
        body: JSON.stringify({
          topic: topic.trim(),
          question,
          instruction: 'حسّن صياغة السؤال واجعله أكثر دقة وتشويقاً دون تكرار.',
        }),
      });
      const next = draftQuestions.map((q) => (q.id === question.id ? res.question : q));
      setDraftQuestions(next);
      onApplyToContest({ questions: next });
      onFeedback({ type: 'ok', text: 'تم تحديث السؤال وصياغته بالذكاء الاصطناعي.' });
    } catch (err) {
      onFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر تحسين السؤال حالياً.',
      });
    } finally {
      setRefiningId(null);
    }
  };

  const updateQuestion = (id: string, patch: Partial<ContestQuestion>) => {
    const next = draftQuestions.map((q) => (q.id === id ? { ...q, ...patch } : q));
    setDraftQuestions(next);
    onApplyToContest({ questions: next });
  };

  const removeQuestion = (id: string) => {
    const next = draftQuestions.filter((q) => q.id !== id);
    setDraftQuestions(next);
    onApplyToContest({ questions: next });
  };

  const addManualQuestion = () => {
    const newQ: ContestQuestion = {
      id: `q_manual_${Date.now().toString(36)}`,
      questionText: '',
      questionType: 'mcq',
      difficulty: 'medium',
      options: ['الخيار الأول', 'الخيار الثاني', 'الخيار الثالث', 'الخيار الرابع'],
      correctAnswer: 'الخيار الأول',
      explanation: '',
    };
    const next = [...draftQuestions, newQ];
    setDraftQuestions(next);
    onApplyToContest({ questions: next });
  };

  const handleCopyPackText = async () => {
    if (draftQuestions.length === 0) return;
    const formatted = [
      suggestedTitle ? `العنوان: ${suggestedTitle}` : '',
      suggestedDescription ? `الوصف: ${suggestedDescription}` : '',
      '',
      ...draftQuestions.map((q, i) => {
        const opts = q.options.length > 0 ? `\nالخيارات: ${q.options.join(' | ')}` : '';
        return `${i + 1}. ${q.questionText}${opts}\nالإجابة المعتمدة: ${q.correctAnswer || ''}${q.explanation ? `\nالتفسير: ${q.explanation}` : ''}`;
      }),
    ]
      .filter((line) => line !== undefined)
      .join('\n');

    try {
      await navigator.clipboard.writeText(formatted);
      setCopiedAll(true);
      window.setTimeout(() => setCopiedAll(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <section className="rounded-2xl border border-[#7DD3FC]/35 bg-gradient-to-br from-[#103D6D]/78 via-[#0C2F54]/74 to-[#082240]/80 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(224,242,254,0.22)] p-6 sm:p-7 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-sky-300/15 pb-5">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-[#7DD3FC]">
            <Sparkles className="h-5 w-5 text-[#38BDF8]" />
            <span className="text-xs font-bold">استوديو قيصر الذكي لإعداد المسابقات</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#F0F8FF]">
            كاتب أسئلة المسابقات بالذكاء الاصطناعي
          </h2>
          <p className="text-xs sm:text-sm text-[#C8E1F5]">
            صِغ باقة أسئلة احترافية متكاملة بالإجابات والتفسيرات في ثوانٍ، وعدّلها ثم أرفقها مباشرةً بأي مسابقة جديدة.
          </p>
        </div>

        {attachedQuestions.length > 0 && (
          <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2 text-xs font-bold text-emerald-200">
            <CheckCircle2 className="h-4 w-4" />
            <span>
              مرفق بنموذج المسابقة: <span className="font-mono-num">{attachedQuestions.length}</span> أسئلة جاهزة للنشر
            </span>
          </div>
        )}
      </div>

      <form onSubmit={handleGenerate} className="space-y-4">
        <div className="space-y-2">
          <label className="block text-xs font-medium text-[#C8E1F5]">
            موضوع المسابقة أو المجال المعرفي
          </label>
          <div className="flex flex-wrap gap-2">
            {TOPIC_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setTopic(preset)}
                className={`rounded-lg border px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                  topic === preset
                    ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#BAE6FD] font-bold'
                    : 'border-sky-300/15 bg-[#082240]/80 text-[#8DB2CF] hover:border-sky-300/35 hover:text-[#F0F8FF]'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
          <input
            type="text"
            required
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="أو اكتب موضوعاً مخصصاً للمسابقة (مثال: معالم العالم، الفيزياء الفلكية، السيرة النبوية...)"
            className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3.5 py-2.5 text-sm text-[#F0F8FF] placeholder:text-[#5F86A6] focus:border-[#38BDF8] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="mb-1 block text-xs text-[#8DB2CF]">نوع الأسئلة</label>
            <select
              value={questionType}
              onChange={(e) => setQuestionType(e.target.value as 'mcq' | 'short_answer' | 'riddle' | 'mixed')}
              className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
            >
              <option value="mcq">اختيار من متعدد (4 خيارات)</option>
              <option value="short_answer">سؤال وإجابة مباشرة</option>
              <option value="riddle">ألغاز ذكاء ومنطق</option>
              <option value="mixed">مزيج متنوع</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs text-[#8DB2CF]">مستوى الصعوبة</label>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as 'easy' | 'medium' | 'hard' | 'mixed')}
              className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
            >
              <option value="mixed">متدرج (من السهل للصعب)</option>
              <option value="easy">سهل ومشوق للجميع</option>
              <option value="medium">متوسط</option>
              <option value="hard">صعب (تحدي نخبوي)</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs text-[#8DB2CF]">أسلوب الصياغة</label>
            <select
              value={tone}
              onChange={(e) => setTone(e.target.value as 'royal' | 'engaging' | 'academic')}
              className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
            >
              <option value="royal">ملكي فصيح (هوية قيصر)</option>
              <option value="engaging">حماسي وتشويقي</option>
              <option value="academic">علمي رصين ودقيق</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs text-[#8DB2CF]">عدد الأسئلة (1 - 15)</label>
            <input
              type="number"
              min="1"
              max="15"
              value={count}
              onChange={(e) => setCount(e.target.value)}
              className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 font-mono-num text-sm text-[#F0F8FF]"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={customInstructions}
            onChange={(e) => setCustomInstructions(e.target.value)}
            placeholder="توجيهات إضافية اختيارية (مثال: ركّز على الكواكب الخارجية أو أسئلة بدون تواريخ مكررة...)"
            className="flex-1 rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3.5 py-2.5 text-sm text-[#F0F8FF] placeholder:text-[#5F86A6] focus:border-[#38BDF8] focus:outline-none"
          />
          <button
            type="submit"
            disabled={generating || !topic.trim()}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#38BDF8] px-6 py-2.5 text-sm font-bold text-[#041220] hover:bg-[#7DD3FC] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Wand2 className={`h-4 w-4 ${generating ? 'animate-spin' : ''}`} />
            <span>{generating ? 'جاري تأليف الأسئلة...' : 'توليد الأسئلة بالذكاء الاصطناعي'}</span>
          </button>
        </div>
      </form>

      {/* Draft Workspace */}
      {draftQuestions.length > 0 && (
        <div className="space-y-4 border-t border-sky-300/15 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#BAE6FD]">
                مسودة الأسئلة المولدة ({draftQuestions.length})
              </h3>
              <p className="text-xs text-[#8DB2CF]">
                يمكنك تعديل أي سؤال أو خيار أو إجابة معتمدة قبل نشر المسابقة
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={addManualQuestion}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-sky-300/20 bg-[#082240]/80 px-3 py-1.5 text-xs font-bold text-[#F0F8FF] hover:bg-sky-300/10 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>إضافة سؤال يدوي</span>
              </button>
              <button
                type="button"
                onClick={handleCopyPackText}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-sky-300/20 bg-[#082240]/80 px-3 py-1.5 text-xs font-bold text-[#F0F8FF] hover:bg-sky-300/10 cursor-pointer"
              >
                {copiedAll ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedAll ? 'تم نسخ الأسئلة' : 'نسخ جميع الأسئلة'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onApplyToContest({
                    title: suggestedTitle || undefined,
                    description: suggestedDescription || undefined,
                    questions: draftQuestions,
                  });
                  onFeedback({
                    type: 'ok',
                    text: 'تم اعتماد العنوان والوصف والأسئلة داخل نموذج إنشاء المسابقة.',
                  });
                }}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-[#38BDF8] px-4 py-1.5 text-xs font-bold text-[#041220] hover:bg-[#7DD3FC] cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>اعتماد في نموذج المسابقة</span>
              </button>
            </div>
          </div>

          <div className="space-y-4">
            {draftQuestions.map((q, idx) => (
              <div
                key={q.id}
                className="rounded-xl border border-sky-300/15 bg-[#082240]/80 p-4 sm:p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-mono-num font-bold text-[#38BDF8]">سؤال #{idx + 1}</span>
                    <span className="text-[#7AA3C4]">·</span>
                    <span className="text-[#C8E1F5]">
                      {q.questionType === 'mcq'
                        ? 'اختيار من متعدد'
                        : q.questionType === 'riddle'
                        ? 'لغز ذكاء'
                        : 'إجابة مباشرة'}
                    </span>
                    <span className="text-[#7AA3C4]">·</span>
                    <span className="text-[#BAE6FD]">
                      {q.difficulty === 'easy'
                        ? 'سهل'
                        : q.difficulty === 'hard'
                        ? 'صعب'
                        : 'متوسط'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={refiningId === q.id}
                      onClick={() => handleRefineQuestion(q)}
                      className="inline-flex items-center gap-1 rounded-md border border-[#38BDF8]/40 px-2.5 py-1 text-xs text-[#BAE6FD] hover:bg-[#38BDF8] hover:text-[#041220] disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className={`h-3 w-3 ${refiningId === q.id ? 'animate-spin' : ''}`} />
                      <span>{refiningId === q.id ? 'جاري التحسين...' : 'تحسين بالذكاء'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeQuestion(q.id)}
                      aria-label="حذف السؤال"
                      className="inline-flex items-center gap-1 rounded-md border border-red-500/30 px-2.5 py-1 text-xs text-red-300 hover:bg-red-500/15 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>حذف</span>
                    </button>
                  </div>
                </div>

                <input
                  type="text"
                  value={q.questionText}
                  onChange={(e) => updateQuestion(q.id, { questionText: e.target.value })}
                  placeholder="نص السؤال..."
                  className="w-full rounded-lg border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md px-3 py-2 text-sm font-bold text-[#F0F8FF] focus:border-[#38BDF8] focus:outline-none"
                />

                {q.questionType === 'mcq' && q.options.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {q.options.map((opt, optIdx) => {
                      const isCorrect = q.correctAnswer === opt && opt !== '';
                      return (
                        <div
                          key={`${q.id}-opt-${optIdx}`}
                          className={`flex items-center gap-2 rounded-lg border px-3 py-2 ${
                            isCorrect
                              ? 'border-emerald-500/50 bg-emerald-500/10'
                              : 'border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md'
                          }`}
                        >
                          <input
                            type="radio"
                            name={`correct-${q.id}`}
                            checked={isCorrect}
                            onChange={() => updateQuestion(q.id, { correctAnswer: opt })}
                            title="تعيين كإجابة صحيحة"
                            className="accent-emerald-400 cursor-pointer"
                          />
                          <input
                            type="text"
                            value={opt}
                            onChange={(e) => {
                              const val = e.target.value;
                              const nextOpts = q.options.map((o, i) => (i === optIdx ? val : o));
                              updateQuestion(q.id, {
                                options: nextOpts,
                                correctAnswer: isCorrect ? val : q.correctAnswer,
                              });
                            }}
                            className="flex-1 bg-transparent text-xs text-[#F0F8FF] focus:outline-none"
                          />
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div>
                    <label className="mb-1 block text-xs text-emerald-300">الإجابة الصحيحة المعتمدة:</label>
                    <input
                      type="text"
                      value={q.correctAnswer || ''}
                      onChange={(e) => updateQuestion(q.id, { correctAnswer: e.target.value })}
                      className="w-full rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3 py-2 text-xs text-emerald-200 focus:outline-none"
                    />
                  </div>
                )}

                <input
                  type="text"
                  value={q.explanation || ''}
                  onChange={(e) => updateQuestion(q.id, { explanation: e.target.value })}
                  placeholder="الشرح أو التوضيح العلمي/المعرفي للإجابة (اختياري)..."
                  className="w-full rounded-lg border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md px-3 py-1.5 text-xs text-[#8DB2CF] focus:outline-none"
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
