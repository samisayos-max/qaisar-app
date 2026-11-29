import { GoogleGenAI, Type } from '@google/genai';

export type QuestionDifficulty = 'easy' | 'medium' | 'hard' | 'mixed';
export type QuestionKind = 'mcq' | 'short_answer' | 'riddle' | 'mixed';
export type QuestionTone = 'royal' | 'engaging' | 'academic';

export interface GeneratedContestQuestion {
  id: string;
  questionText: string;
  questionType: 'mcq' | 'short_answer' | 'riddle';
  difficulty: 'easy' | 'medium' | 'hard';
  options: string[];
  correctAnswer: string;
  explanation: string;
}

export interface GenerateQuestionsInput {
  topic: string;
  difficulty: QuestionDifficulty;
  questionType: QuestionKind;
  count: number;
  tone: QuestionTone;
  customInstructions?: string;
}

export interface GeneratedContestPack {
  contestTitle: string;
  contestDescription: string;
  questions: GeneratedContestQuestion[];
}

export class AiServiceError extends Error {
  status: number;

  constructor(message: string, status = 500) {
    super(message);
    this.name = 'AiServiceError';
    this.status = status;
  }
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new AiServiceError(
      'مفتاح Gemini API غير مهيأ على الخادم. يرجى إضافته في إعدادات البيئة (Settings > Secrets).',
      503
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function mapGeminiError(err: unknown): AiServiceError {
  if (err instanceof AiServiceError) return err;
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const upper = raw.toUpperCase();

  if (upper.includes('PERMISSION_DENIED') || upper.includes('API_KEY_INVALID') || upper.includes('API KEY')) {
    return new AiServiceError(
      'تعذر المصادقة مع خدمة الذكاء الاصطناعي. يرجى التحقق من صلاحية مفتاح Gemini API في Settings > Secrets.',
      403
    );
  }
  if (upper.includes('RESOURCE_EXHAUSTED') || upper.includes('429') || upper.includes('QUOTA')) {
    return new AiServiceError(
      'تم تجاوز حد الطلبات المؤقت لخدمة الذكاء الاصطناعي. يرجى الانتظار قليلاً ثم المحاولة مجدداً.',
      429
    );
  }
  if (upper.includes('NOT_FOUND') || upper.includes('404')) {
    return new AiServiceError(
      'النموذج المطلوب غير متاح حالياً في واجهة Gemini API.',
      502
    );
  }
  return new AiServiceError(
    'تعذر توليد الأسئلة من خدمة الذكاء الاصطناعي حالياً. يرجى المحاولة مرة أخرى.',
    502
  );
}

async function withRetry<T>(fn: () => Promise<T>, attempts = 2): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i += 1) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message.toUpperCase() : '';
      const isNonRetryable =
        msg.includes('API_KEY_INVALID') ||
        msg.includes('PERMISSION_DENIED') ||
        msg.includes('NOT_FOUND');
      if (isNonRetryable || i === attempts - 1) {
        throw mapGeminiError(err);
      }
      await new Promise((r) => setTimeout(r, 400 * (i + 1)));
    }
  }
  throw mapGeminiError(lastError);
}

const difficultyLabels: Record<QuestionDifficulty, string> = {
  easy: 'سهل وممتع ومناسب للجميع',
  medium: 'متوسط الصعوبة يتطلب معرفة وثقافة جيدة',
  hard: 'صعب وتحدي نخبوي دقيق',
  mixed: 'متدرج الصعوبة (يبدأ بأسئلة ميسرة وينتهي بتحديات قوية)',
};

const typeLabels: Record<QuestionKind, string> = {
  mcq: 'اختيار من متعدد (4 خيارات واضحة لكل سؤال، أحدها فقط صحيح)',
  short_answer: 'أسئلة إجابة مباشرة قصيرة (بدون خيارات، تتطلب كتابة الإجابة الدقيقة)',
  riddle: 'ألغاز ذكاء وتفكير منطقي باللغة العربية الفصيحة (مع إجابة محددة)',
  mixed: 'مزيج متنوع بين الاختيار من متعدد والأسئلة المباشرة وألغاز الذكاء',
};

const toneLabels: Record<QuestionTone, string> = {
  royal: 'رسمي فخم وراقٍ يليق بهوية منصة قيصر الملكية',
  engaging: 'مشوق وحماسي وتفاعلي يحفز المشاركين على التحدي',
  academic: 'علمي رصين ودقيق المعلومات',
};

function sanitizeGeneratedQuestions(rawQuestions: unknown[]): GeneratedContestQuestion[] {
  return rawQuestions.map((item, idx) => {
    const q = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const qTypeRaw = typeof q.questionType === 'string' ? q.questionType.trim() : 'mcq';
    const questionType: 'mcq' | 'short_answer' | 'riddle' =
      qTypeRaw === 'short_answer' || qTypeRaw === 'riddle' ? qTypeRaw : 'mcq';

    const diffRaw = typeof q.difficulty === 'string' ? q.difficulty.trim() : 'medium';
    const difficulty: 'easy' | 'medium' | 'hard' =
      diffRaw === 'easy' || diffRaw === 'hard' ? diffRaw : 'medium';

    const questionText = typeof q.questionText === 'string' ? q.questionText.trim() : '';
    let correctAnswer = typeof q.correctAnswer === 'string' ? q.correctAnswer.trim() : '';
    const explanation = typeof q.explanation === 'string' ? q.explanation.trim() : '';

    let options = Array.isArray(q.options)
      ? q.options.map((o) => String(o).trim()).filter(Boolean)
      : [];

    if (questionType === 'mcq') {
      if (correctAnswer && !options.includes(correctAnswer)) {
        if (options.length >= 4) {
          options[0] = correctAnswer;
        } else {
          options.unshift(correctAnswer);
        }
      }
      options = Array.from(new Set(options)).slice(0, 4);
      if (!correctAnswer && options.length > 0) {
        correctAnswer = options[0];
      }
    } else {
      options = [];
    }

    return {
      id: `q${idx + 1}_${Date.now().toString(36).slice(-4)}`,
      questionText,
      questionType,
      difficulty,
      options,
      correctAnswer,
      explanation,
    };
  }).filter((q) => q.questionText.length > 4 && q.correctAnswer.length > 0);
}

export async function generateContestQuestionsWithAi(
  input: GenerateQuestionsInput
): Promise<GeneratedContestPack> {
  const ai = getGeminiClient();
  const safeCount = Math.min(15, Math.max(1, Math.round(input.count)));

  const prompt = [
    `المطلوب إعداد باقة أسئلة احترافية لمسابقة في منصة «قيصر (CAESAR)».`,
    `موضوع المسابقة ومجالها: ${input.topic}`,
    `عدد الأسئلة المطلوبة بدقة: ${safeCount}`,
    `نوع الأسئلة: ${typeLabels[input.questionType]}`,
    `مستوى الصعوبة: ${difficultyLabels[input.difficulty]}`,
    `أسلوب الصياغة والنبرة: ${toneLabels[input.tone]}`,
    input.customInstructions ? `توجيهات إضافية من الإدارة: ${input.customInstructions}` : '',
    '',
    'الشروط الصارمة:',
    '1. اكتب جميع النصوص باللغة العربية الفصيحة السليمة والواضحة دون أخطاء إملائية أو علمية.',
    '2. تأكد من صحة المعلومات التاريخية والعلمية والجغرافية بنسبة 100%.',
    '3. في أسئلة الاختيار من متعدد (mcq): قدّم 4 خيارات متقاربة ومعقولة في array الحقل options، وتأكد أن correctAnswer يطابق نصياً أحد الخيارات الأربعة تماماً دون زيادة أو نقصان.',
    '4. في الأسئلة المباشرة (short_answer) والألغاز (riddle): اجعل مصفوفة options فارغة [] واكتب إجابة دقيقة وموجزة في correctAnswer.',
    '5. أضف شرحاً مفيداً ومختصراً في explanation يوضح سبب صحة الإجابة.',
  ]
    .filter(Boolean)
    .join('\n');

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          'أنت محرر ومعدّ مسابقات محترف لمنصة قيصر الملكية العربية. مهمتك صياغة أسئلة مسابقات مبتكرة ودقيقة وموثوقة علمياً ومعرفياً بصيغة JSON منظمة.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            contestTitle: {
              type: Type.STRING,
              description: 'عنوان عربي جذاب واحترافي للمسابقة.',
            },
            contestDescription: {
              type: Type.STRING,
              description: 'وصف موجز واحترافي للمسابقة وشروطها بأسلوب مشوق.',
            },
            questions: {
              type: Type.ARRAY,
              description: 'قائمة الأسئلة المولدة.',
              items: {
                type: Type.OBJECT,
                properties: {
                  questionText: {
                    type: Type.STRING,
                    description: 'نص السؤال واضحاً ومصاغاً باحترافية.',
                  },
                  questionType: {
                    type: Type.STRING,
                    description: 'mcq أو short_answer أو riddle',
                  },
                  difficulty: {
                    type: Type.STRING,
                    description: 'easy أو medium أو hard',
                  },
                  options: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                    description: '4 خيارات للاختيار من متعدد، أو قائمة فارغة لغيره.',
                  },
                  correctAnswer: {
                    type: Type.STRING,
                    description: 'الإجابة الصحيحة الدقيقة.',
                  },
                  explanation: {
                    type: Type.STRING,
                    description: 'تفسير موجز للمعلومة الصحيحة.',
                  },
                },
                required: ['questionText', 'questionType', 'difficulty', 'options', 'correctAnswer', 'explanation'],
              },
            },
          },
          required: ['contestTitle', 'contestDescription', 'questions'],
        },
      },
    })
  );

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new AiServiceError('لم يُرجع نموذج الذكاء الاصطناعي أي محتوى.', 502);
  }

  let parsed: { contestTitle?: string; contestDescription?: string; questions?: unknown[] };
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new AiServiceError('تعذر قراءة صيغة الاستجابة من الذكاء الاصطناعي. يرجى المحاولة مرة أخرى.', 502);
  }

  const questions = sanitizeGeneratedQuestions(Array.isArray(parsed.questions) ? parsed.questions : []);
  if (questions.length === 0) {
    throw new AiServiceError('لم يتم توليد أسئلة مكتملة، يرجى تعديل الموضوع والمحاولة مجدداً.', 502);
  }

  return {
    contestTitle:
      typeof parsed.contestTitle === 'string' && parsed.contestTitle.trim()
        ? parsed.contestTitle.trim()
        : `مسابقة ${input.topic}`,
    contestDescription:
      typeof parsed.contestDescription === 'string' && parsed.contestDescription.trim()
        ? parsed.contestDescription.trim()
        : `شارك في تحدي ${input.topic} وأجب عن الأسئلة بدقة للفوز بجوائز مايار كوينز.`,
    questions,
  };
}

export async function refineContestQuestionWithAi(input: {
  topic: string;
  currentQuestion: GeneratedContestQuestion;
  instruction?: string;
}): Promise<GeneratedContestQuestion> {
  const ai = getGeminiClient();

  const prompt = [
    `أعد صياغة أو استبدل سؤال المسابقة التالي بسؤال عربي أكثر احترافية ودقة ضمن موضوع: ${input.topic}`,
    `السؤال الحالي: ${input.currentQuestion.questionText}`,
    `النوع المطلوب: ${input.currentQuestion.questionType}`,
    `مستوى الصعوبة: ${input.currentQuestion.difficulty}`,
    input.instruction ? `توجيه التعديل من المدير: ${input.instruction}` : 'اجعل السؤال مبتكراً وغير مكرر مع وضوح التمييز بين الخيارات.',
  ].join('\n');

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          'أنت محرر مسابقات محترف. حسّن أو بدّل السؤال الفردي المطلوب باللغة العربية الفصيحة وأرجعه ككائن JSON واحد مطابق.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            questionText: { type: Type.STRING },
            questionType: { type: Type.STRING },
            difficulty: { type: Type.STRING },
            options: { type: Type.ARRAY, items: { type: Type.STRING } },
            correctAnswer: { type: Type.STRING },
            explanation: { type: Type.STRING },
          },
          required: ['questionText', 'questionType', 'difficulty', 'options', 'correctAnswer', 'explanation'],
        },
      },
    })
  );

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new AiServiceError('تعذر تحسين السؤال حالياً.', 502);
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new AiServiceError('تعذر تحليل السؤال المحسن من الذكاء الاصطناعي.', 502);
  }

  const sanitized = sanitizeGeneratedQuestions([parsed]);
  if (sanitized.length === 0) {
    throw new AiServiceError('لم يتم إنتاج سؤال صالح، يرجى المحاولة مرة أخرى.', 502);
  }

  return {
    ...sanitized[0],
    id: input.currentQuestion.id,
  };
}
