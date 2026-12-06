import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  arePhonesEquivalent,
  attachAuth,
  clearSessionCookie,
  createSession,
  findUserByPhone,
  getEnvAdminPasscode,
  hashPassword,
  hashToken,
  isValidPhone,
  isValidTripleName,
  normalizeArabicName,
  normalizePhone,
  rateLimit,
  requireAdmin,
  requireAuth,
  requireFullAdmin,
  revokeSession,
  sanitizeUser,
  setSessionCookie,
  toAsciiDigits,
  verifyAdminPasscode,
  verifyPassword,
} from './auth.ts';
import { db, generateUniqueReferralCode, getSetting, getSettingInt, logAudit, type UserRow } from './db.ts';
import {
  AiServiceError,
  generateContestQuestionsWithAi,
  refineContestQuestionWithAi,
  type GeneratedContestQuestion,
  type QuestionDifficulty,
  type QuestionKind,
  type QuestionTone,
} from './ai.ts';
import { generateExcelReport, generateWordReport } from './exports.ts';
import {
  TV_CATEGORIES,
  assertSafePublicHttpUrl,
  handleTvStreamProxy,
  invalidateTvCatalogCache,
  isBasicSafeHttpUrl,
  queryTvChannels,
  refreshTvCatalog,
} from './tv.ts';
import {
  buildVodArabicVtt,
  createVodTitleAdmin,
  ensureVodSeeded,
  getVodTitleDetail,
  queryVodCatalog,
} from './vod.ts';

export const apiRouter = express.Router();

const defaultCorsOrigins = new Set([
  'capacitor://localhost',
  'https://localhost',
  'http://localhost',
  'http://127.0.0.1:3000',
  'http://localhost:3000',
]);
const configuredCorsOrigins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean);
for (const origin of configuredCorsOrigins) {
  defaultCorsOrigins.add(origin);
}

apiRouter.use((req: Request, res: Response, next: NextFunction) => {
  const origin = req.headers.origin;
  if (origin && defaultCorsOrigins.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Requested-With');
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

apiRouter.use(express.json({ limit: '1mb' }));
apiRouter.use(attachAuth);

const authLimiter = rateLimit('auth', 50, 60 * 1000);
const gameLimiter = rateLimit('game', 40, 60 * 1000);

apiRouter.get('/health', (_req: Request, res: Response) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

type AsyncRouteHandler = (req: Request, res: Response, next: NextFunction) => Promise<void>;
function asyncHandler(fn: AsyncRouteHandler) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function parseNonNegInt(raw: unknown, fallback: number): number {
  if (raw === undefined || raw === null || raw === '') return Math.max(0, fallback);
  const parsed = Number.parseInt(String(raw), 10);
  return Number.isFinite(parsed) ? Math.max(0, parsed) : Math.max(0, fallback);
}

function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

// ============================================================================
// AUTHENTICATION ROUTES
// ============================================================================

function isSafeExternalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '169.254.169.254' ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

type SmsProviderKind = 'webhook' | 'twilio' | 'vonage' | 'textbelt' | 'none';

function getSmsConfig() {
  const webhookUrl = (process.env.SMS_WEBHOOK_URL || '').trim();
  const webhookToken = (process.env.SMS_WEBHOOK_TOKEN || '').trim();
  const twilioSid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
  const twilioToken = (process.env.TWILIO_AUTH_TOKEN || '').trim();
  const twilioFrom = (process.env.TWILIO_FROM_NUMBER || '').trim();
  const hasTwilio = Boolean(twilioSid && twilioToken && twilioFrom);
  const vonageKey = (process.env.VONAGE_API_KEY || '').trim();
  const vonageSecret = (process.env.VONAGE_API_SECRET || '').trim();
  const vonageFrom = (process.env.VONAGE_FROM || 'Caesar').trim();
  const hasVonage = Boolean(vonageKey && vonageSecret);
  const textbeltKey = (process.env.TEXTBELT_API_KEY || '').trim();
  const hasTextbelt = Boolean(textbeltKey);

  const activeProvider: SmsProviderKind = webhookUrl
    ? 'webhook'
    : hasTwilio
    ? 'twilio'
    : hasVonage
    ? 'vonage'
    : hasTextbelt
    ? 'textbelt'
    : 'none';

  return {
    webhookUrl,
    webhookToken,
    hasTwilio,
    twilioSid,
    twilioToken,
    twilioFrom,
    hasVonage,
    vonageKey,
    vonageSecret,
    vonageFrom,
    hasTextbelt,
    textbeltKey,
    activeProvider,
    configured: activeProvider !== 'none',
  };
}

async function dispatchSmsOtp(
  phone: string,
  code: string,
  purpose: 'register' | 'login'
): Promise<{ configured: boolean; delivered: boolean; provider: SmsProviderKind; errorDetail?: string }> {
  const cfg = getSmsConfig();
  if (!cfg.configured) {
    return { configured: false, delivered: false, provider: 'none' };
  }

  const e164Phone = normalizePhone(phone);
  const smsText = `رمز التحقق الخاص بك في منصة قيصر: ${code}`;

  if (cfg.webhookUrl) {
    if (!isSafeExternalUrl(cfg.webhookUrl)) {
      console.error('SMS_WEBHOOK_URL rejected: invalid or restricted URL host.');
      return { configured: true, delivered: false, provider: 'webhook', errorDetail: 'عنوان Webhook غير صالح أو محظور.' };
    }
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (cfg.webhookToken) {
        headers.Authorization = `Bearer ${cfg.webhookToken}`;
      }
      const hookRes = await fetch(cfg.webhookUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          phone: e164Phone,
          code,
          purpose,
          message: smsText,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!hookRes.ok) {
        console.error(`SMS webhook failed with HTTP status ${hookRes.status}`);
        return { configured: true, delivered: false, provider: 'webhook', errorDetail: `HTTP ${hookRes.status}` };
      }
      return { configured: true, delivered: true, provider: 'webhook' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'unknown error';
      console.error('SMS webhook request error:', msg);
      return { configured: true, delivered: false, provider: 'webhook', errorDetail: 'تعذر الاتصال بخادم Webhook.' };
    }
  }

  if (cfg.hasTwilio) {
    try {
      const twilioUrl = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(cfg.twilioSid)}/Messages.json`;
      const formBody = new URLSearchParams({
        To: e164Phone.startsWith('+') ? e164Phone : `+${e164Phone}`,
        From: cfg.twilioFrom,
        Body: smsText,
      });
      const basicAuth = Buffer.from(`${cfg.twilioSid}:${cfg.twilioToken}`).toString('base64');
      const twilioRes = await fetch(twilioUrl, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: formBody.toString(),
        signal: AbortSignal.timeout(8000),
      });
      if (!twilioRes.ok) {
        const twilioErr = (await twilioRes.json().catch(() => null)) as { message?: string } | null;
        console.error(`Twilio SMS failed with HTTP status ${twilioRes.status}`);
        return {
          configured: true,
          delivered: false,
          provider: 'twilio',
          errorDetail: twilioErr?.message || `Twilio HTTP ${twilioRes.status}`,
        };
      }
      return { configured: true, delivered: true, provider: 'twilio' };
    } catch (err) {
      console.error('Twilio SMS request error:', err instanceof Error ? err.message : 'unknown error');
      return { configured: true, delivered: false, provider: 'twilio', errorDetail: 'تعذر الاتصال بخدمة Twilio.' };
    }
  }

  if (cfg.hasVonage) {
    try {
      const vonageRes = await fetch('https://rest.nexmo.com/sms/json', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: cfg.vonageKey,
          api_secret: cfg.vonageSecret,
          from: cfg.vonageFrom,
          to: e164Phone.replace(/^\+/, ''),
          text: smsText,
          type: 'unicode',
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!vonageRes.ok) {
        console.error(`Vonage SMS failed with HTTP status ${vonageRes.status}`);
        return { configured: true, delivered: false, provider: 'vonage', errorDetail: `Vonage HTTP ${vonageRes.status}` };
      }
      const vonageJson = (await vonageRes.json().catch(() => null)) as
        | { messages?: Array<{ status?: string; 'error-text'?: string }> }
        | null;
      const msgStatus = vonageJson?.messages?.[0]?.status;
      if (msgStatus !== '0') {
        const errText = vonageJson?.messages?.[0]?.['error-text'];
        console.error(`Vonage SMS rejected with status ${msgStatus || 'unknown'}`);
        return {
          configured: true,
          delivered: false,
          provider: 'vonage',
          errorDetail: errText || `Vonage status ${msgStatus || 'unknown'}`,
        };
      }
      return { configured: true, delivered: true, provider: 'vonage' };
    } catch (err) {
      console.error('Vonage SMS request error:', err instanceof Error ? err.message : 'unknown error');
      return { configured: true, delivered: false, provider: 'vonage', errorDetail: 'تعذر الاتصال بخدمة Vonage.' };
    }
  }

  if (cfg.hasTextbelt) {
    try {
      const tbRes = await fetch('https://textbelt.com/text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: e164Phone.startsWith('+') ? e164Phone : `+${e164Phone}`,
          message: smsText,
          key: cfg.textbeltKey,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!tbRes.ok) {
        console.error(`Textbelt SMS failed with HTTP status ${tbRes.status}`);
        return { configured: true, delivered: false, provider: 'textbelt', errorDetail: `Textbelt HTTP ${tbRes.status}` };
      }
      const tbJson = (await tbRes.json().catch(() => null)) as { success?: boolean; error?: string } | null;
      if (!tbJson?.success) {
        console.error('Textbelt SMS reported delivery failure.');
        return {
          configured: true,
          delivered: false,
          provider: 'textbelt',
          errorDetail: tbJson?.error || 'رفض Textbelt الإرسال لهذا الرقم أو تم استهلاك الحصة.',
        };
      }
      return { configured: true, delivered: true, provider: 'textbelt' };
    } catch (err) {
      console.error('Textbelt SMS request error:', err instanceof Error ? err.message : 'unknown error');
      return { configured: true, delivered: false, provider: 'textbelt', errorDetail: 'تعذر الاتصال بخدمة Textbelt.' };
    }
  }

  return { configured: false, delivered: false, provider: 'none' };
}

function verifyChallengeCode(
  challengeId: string,
  phone: string,
  purpose: 'register' | 'login',
  code: string
): { ok: true } | { ok: false; error: string } {
  const row = db
    .prepare('SELECT * FROM verification_challenges WHERE id = ? AND purpose = ?')
    .get(challengeId, purpose) as
    | {
        id: string;
        phone: string;
        code_hash: string;
        attempts: number;
        expires_at: string;
        consumed: number;
      }
    | undefined;

  if (!row || !arePhonesEquivalent(row.phone, phone) || row.consumed === 1) {
    return { ok: false, error: 'رمز التحقق غير صالح أو تم استخدامه مسبقاً. اطلب رمزاً جديداً.' };
  }
  if (new Date(row.expires_at).getTime() < Date.now()) {
    return { ok: false, error: 'انتهت صلاحية رمز التحقق. يرجى طلب رمز جديد.' };
  }
  if (row.attempts >= 5) {
    return { ok: false, error: 'تم تجاوز الحد الأقصى لمحاولات التحقق. اطلب رمزاً جديداً.' };
  }

  const normalizedCode = toAsciiDigits(code).trim();
  const expectedHash = hashToken(normalizedCode);
  const a = Buffer.from(row.code_hash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  const matched = a.length === b.length && crypto.timingSafeEqual(a, b);

  if (!matched) {
    db.prepare('UPDATE verification_challenges SET attempts = attempts + 1 WHERE id = ?').run(row.id);
    return { ok: false, error: 'رمز التحقق المدخل غير صحيح.' };
  }

  db.prepare('UPDATE verification_challenges SET consumed = 1 WHERE id = ?').run(row.id);
  return { ok: true };
}

apiRouter.get('/auth/verification-status', (_req: Request, res: Response) => {
  const cfg = getSmsConfig();
  res.json({
    smsGatewayConfigured: cfg.configured,
    activeProvider: cfg.activeProvider,
  });
});

apiRouter.post('/auth/request-verification', authLimiter, asyncHandler(async (req: Request, res: Response) => {
  const { purpose, fullName, phone, password, referralCode } = req.body ?? {};
  if (purpose !== 'register' && purpose !== 'login') {
    res.status(400).json({ error: 'نوع التحقق غير صالح.' });
    return;
  }

  if (typeof phone !== 'string') {
    res.status(400).json({ error: 'يرجى إدخال رقم هاتف صحيح.' });
    return;
  }
  const cleanPhone = normalizePhone(phone);
  if (!isValidPhone(cleanPhone)) {
    res.status(400).json({ error: 'صيغة رقم الهاتف غير صحيحة (8 إلى 15 رقماً).' });
    return;
  }

  if (typeof password !== 'string' || password.length < 8) {
    res.status(400).json({ error: 'كلمة المرور يجب أن لا تقل عن 8 أحرف أو أرقام.' });
    return;
  }

  let challengePhone = cleanPhone;

  if (purpose === 'register') {
    const nameCheck = typeof fullName === 'string' ? isValidTripleName(fullName) : { valid: false, cleaned: '', error: 'يرجى إدخال الاسم الثلاثي.' };
    if (!nameCheck.valid) {
      res.status(400).json({ error: nameCheck.error || 'الاسم الثلاثي غير صالح.' });
      return;
    }

    const existingPhone = findUserByPhone(cleanPhone);
    if (existingPhone) {
      res.status(409).json({ error: 'رقم الهاتف مسجل مسبقاً. يرجى تسجيل الدخول.' });
      return;
    }
    const cleanRef = typeof referralCode === 'string' ? referralCode.trim().toUpperCase() : '';
    if (cleanRef) {
      const refOwner = db
        .prepare('SELECT id FROM users WHERE UPPER(referral_code) = ? AND is_active = 1')
        .get(cleanRef);
      if (!refOwner) {
        res.status(400).json({ error: 'كود الإحالة المدخل غير صحيح أو غير مفعل.' });
        return;
      }
    }
  } else {
    const user = findUserByPhone(cleanPhone);
    if (!user || !verifyPassword(password, user.password_hash)) {
      res.status(401).json({ error: 'رقم الهاتف أو كلمة المرور غير صحيحة.' });
      return;
    }
    if (typeof fullName === 'string' && fullName.trim().length > 0) {
      const storedName = normalizeArabicName(user.full_name || user.username);
      if (storedName !== normalizeArabicName(fullName)) {
        res.status(401).json({ error: 'الاسم المدخل لا يطابق الاسم المسجل لهذا الحساب.' });
        return;
      }
    }
    if (user.is_active !== 1) {
      res.status(403).json({ error: 'تم تعليق هذا الحساب من قبل الإدارة.' });
      return;
    }
    challengePhone = user.phone;
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const challengeId = crypto.randomBytes(16).toString('hex');
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();

  db.prepare(
    'DELETE FROM verification_challenges WHERE phone = ? AND purpose = ? AND consumed = 0'
  ).run(challengePhone, purpose);

  db.prepare(
    `INSERT INTO verification_challenges (id, phone, purpose, code_hash, expires_at)
     VALUES (?, ?, ?, ?, ?)`
  ).run(challengeId, challengePhone, purpose, hashToken(code), expiresAt);

  const smsResult = await dispatchSmsOtp(challengePhone, code, purpose);
  if (smsResult.configured && !smsResult.delivered) {
    console.warn(
      `SMS OTP delivery failed via ${smsResult.provider} for ${challengePhone}: ${smsResult.errorDetail || 'unknown'}. Falling back to instant on-screen verification.`
    );
  }

  res.json({
    challengeId,
    normalizedPhone: challengePhone,
    expiresInSeconds: 300,
    deliveredViaSms: smsResult.delivered,
    smsGatewayConfigured: smsResult.configured,
    smsFallback: smsResult.configured && !smsResult.delivered,
    previewCode: smsResult.delivered ? undefined : code,
    message: smsResult.delivered
      ? `تم إرسال رمز التحقق برسالة SMS إلى الرقم ${challengePhone}.`
      : `تم إصدار رمز التحقق الفوري للرقم ${challengePhone} — تم تفعيل التحقق المباشر بدون انتظار SMS.`,
  });
}));

apiRouter.post('/auth/register', authLimiter, (req: Request, res: Response) => {
  const { fullName, username, phone, password, challengeId, verificationCode, referralCode } = req.body ?? {};
  const rawName = typeof fullName === 'string' ? fullName : typeof username === 'string' ? username : '';
  const nameCheck = isValidTripleName(rawName);
  if (!nameCheck.valid) {
    res.status(400).json({ error: nameCheck.error || 'يرجى إدخال الاسم الكامل.' });
    return;
  }
  if (typeof phone !== 'string') {
    res.status(400).json({ error: 'يرجى إدخال رقم هاتف صحيح.' });
    return;
  }
  const cleanPhone = normalizePhone(phone);
  if (!isValidPhone(cleanPhone)) {
    res.status(400).json({ error: 'صيغة رقم الهاتف غير صحيحة (8 إلى 15 رقماً مع رمز الدولة أو المحلي).' });
    return;
  }
  if (typeof password !== 'string' || password.length < 8) {
    res.status(400).json({ error: 'كلمة المرور يجب أن لا تقل عن 8 أحرف أو أرقام.' });
    return;
  }

  const cleanReferralCode = typeof referralCode === 'string' ? referralCode.trim().toUpperCase() : '';
  let referrer:
    | { id: number; username: string; referral_code: string }
    | undefined;
  if (cleanReferralCode) {
    referrer = db
      .prepare('SELECT id, username, referral_code FROM users WHERE UPPER(referral_code) = ? AND is_active = 1')
      .get(cleanReferralCode) as { id: number; username: string; referral_code: string } | undefined;
    if (!referrer) {
      res.status(400).json({ error: 'كود الإحالة المدخل غير صحيح أو غير مفعل.' });
      return;
    }
  }

  // If challengeId & verificationCode are provided (2-step flow), verify them;
  // otherwise support frictionless 1-step direct phone verification & registration.
  if (
    typeof challengeId === 'string' &&
    challengeId.trim().length > 0 &&
    typeof verificationCode === 'string' &&
    verificationCode.trim().length > 0
  ) {
    const verif = verifyChallengeCode(challengeId.trim(), cleanPhone, 'register', verificationCode);
    if (verif.ok === false) {
      res.status(400).json({ error: verif.error });
      return;
    }
  }

  const existingPhone = findUserByPhone(cleanPhone);
  if (existingPhone) {
    res.status(409).json({ error: 'رقم الهاتف مسجل مسبقاً. يمكنك تسجيل الدخول مباشرة.' });
    return;
  }

  // Ensure unique display username even if two players share name + last 4 phone digits
  let displayUsername = nameCheck.cleaned;
  if (db.prepare('SELECT id FROM users WHERE username = ?').get(displayUsername)) {
    displayUsername = `${nameCheck.cleaned} (${cleanPhone.slice(-4)})`;
    let suffixCounter = 2;
    while (db.prepare('SELECT id FROM users WHERE username = ?').get(displayUsername)) {
      displayUsername = `${nameCheck.cleaned} (${cleanPhone.slice(-4)}-${suffixCounter})`;
      suffixCounter += 1;
    }
  }

  const welcomeCoins = getSettingInt('welcome_coins', 100);
  const welcomeSpins = getSettingInt('welcome_spins', 2);
  const referrerCoins = Math.max(0, getSettingInt('referral_referrer_coins', 150));
  const referrerSpins = Math.max(0, getSettingInt('referral_referrer_spins', 2));
  const referredCoins = Math.max(0, getSettingInt('referral_referred_coins', 50));
  const newUserReferralCode = generateUniqueReferralCode();
  const passwordHash = hashPassword(password);

  const createdUser = db.transaction(() => {
    const initialCoins = welcomeCoins + (referrer ? referredCoins : 0);
    const info = db
      .prepare(
        `INSERT INTO users (username, full_name, phone, phone_verified, password_hash, role, mayar_coins, free_spins, referral_code, referred_by)
         VALUES (?, ?, ?, 1, ?, 'player', ?, ?, ?, ?)`
      )
      .run(
        displayUsername,
        nameCheck.cleaned,
        cleanPhone,
        passwordHash,
        initialCoins,
        welcomeSpins,
        newUserReferralCode,
        referrer ? referrer.id : null
      );

    const userId = Number(info.lastInsertRowid);
    if (welcomeCoins > 0 || welcomeSpins > 0) {
      db.prepare(
        `INSERT INTO transactions (user_id, type, amount, spins_delta, balance_after, description)
         VALUES (?, 'welcome_bonus', ?, ?, ?, ?)`
      ).run(
        userId,
        welcomeCoins,
        welcomeSpins,
        welcomeCoins,
        'مكافأة الترحيب عند إنشاء الحساب في منصة قيصر'
      );
    }

    if (referrer) {
      if (referredCoins > 0) {
        db.prepare(
          `INSERT INTO transactions (user_id, type, amount, spins_delta, balance_after, description, reference_type, reference_id)
           VALUES (?, 'referral_welcome', ?, 0, ?, ?, 'referral', ?)`
        ).run(
          userId,
          referredCoins,
          initialCoins,
          `مكافأة إضافية للتسجيل عبر كود إحالة (${referrer.referral_code})`,
          referrer.id
        );
      }

      db.prepare(
        'UPDATE users SET mayar_coins = mayar_coins + ?, free_spins = free_spins + ? WHERE id = ?'
      ).run(referrerCoins, referrerSpins, referrer.id);

      const updatedReferrer = db
        .prepare('SELECT mayar_coins FROM users WHERE id = ?')
        .get(referrer.id) as { mayar_coins: number };

      if (referrerCoins > 0 || referrerSpins > 0) {
        db.prepare(
          `INSERT INTO transactions (user_id, type, amount, spins_delta, balance_after, description, reference_type, reference_id)
           VALUES (?, 'referral_bonus', ?, ?, ?, ?, 'referral', ?)`
        ).run(
          referrer.id,
          referrerCoins,
          referrerSpins,
          updatedReferrer.mayar_coins,
          `مكافأة إحالة صديق جديد (${displayUsername})`,
          userId
        );
      }

      db.prepare(
        `INSERT INTO referrals (referrer_user_id, referred_user_id, referral_code, referrer_coins_awarded, referrer_spins_awarded, referred_coins_awarded)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(referrer.id, userId, referrer.referral_code, referrerCoins, referrerSpins, referredCoins);

      logAudit({
        actorUserId: userId,
        actorUsername: displayUsername,
        action: 'USER_REFERRAL_REWARD',
        targetType: 'user',
        targetId: referrer.id,
        details: `إحالة ناجحة عبر ${referrer.referral_code}: منح ${referrer.username} (${referrerCoins} كوينز، ${referrerSpins} فرص) ومنح ${displayUsername} (${referredCoins} كوينز إضافية)`,
      });
    }

    logAudit({
      actorUserId: userId,
      actorUsername: displayUsername,
      action: 'USER_REGISTER',
      targetType: 'user',
      targetId: userId,
      details: `تسجيل حساب موثق (${nameCheck.cleaned}) ومنح مكافأة الترحيب (${welcomeCoins} كوينز، ${welcomeSpins} فرص)`,
    });

    return db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as UserRow;
  })();

  const token = createSession(createdUser.id, false);
  setSessionCookie(req, res, token);
  res.status(201).json({
    token,
    user: sanitizeUser(createdUser),
    isAdminElevated: false,
  });
});

apiRouter.post('/auth/login', authLimiter, (req: Request, res: Response) => {
  const { fullName, phone, password, challengeId, verificationCode } = req.body ?? {};
  if (typeof phone !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'يرجى إدخال رقم الهاتف وكلمة المرور.' });
    return;
  }

  const cleanPhone = normalizePhone(phone);
  if (!isValidPhone(cleanPhone)) {
    res.status(400).json({ error: 'صيغة رقم الهاتف غير صحيحة.' });
    return;
  }

  const user = findUserByPhone(cleanPhone);
  if (!user || !verifyPassword(password, user.password_hash)) {
    res.status(401).json({ error: 'رقم الهاتف أو كلمة المرور غير صحيحة.' });
    return;
  }

  if (typeof fullName === 'string' && fullName.trim().length > 0) {
    if (normalizeArabicName(user.full_name || user.username) !== normalizeArabicName(fullName)) {
      res.status(401).json({ error: 'الاسم المدخل لا يطابق الاسم المسجل لهذا الهاتف.' });
      return;
    }
  }

  if (user.is_active !== 1) {
    res.status(403).json({ error: 'تم تعليق هذا الحساب من قبل الإدارة.' });
    return;
  }

  // Optional 2-step verification only if challenge parameters were explicitly provided
  if (
    typeof challengeId === 'string' &&
    challengeId.trim().length > 0 &&
    typeof verificationCode === 'string' &&
    verificationCode.trim().length > 0
  ) {
    const verif = verifyChallengeCode(challengeId.trim(), user.phone, 'login', verificationCode);
    if (verif.ok === false) {
      res.status(400).json({ error: verif.error });
      return;
    }
  }

  if (user.phone_verified !== 1) {
    db.prepare('UPDATE users SET phone_verified = 1 WHERE id = ?').run(user.id);
    user.phone_verified = 1;
  }

  const token = createSession(user.id, user.role === 'admin');
  setSessionCookie(req, res, token);
  res.json({
    token,
    user: sanitizeUser(user),
    isAdminElevated: user.role === 'admin',
  });
});

apiRouter.post('/auth/logout', (req: Request, res: Response) => {
  if (req.auth) {
    revokeSession(req.auth.tokenHash);
  }
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

apiRouter.get('/auth/me', (req: Request, res: Response) => {
  if (!req.auth) {
    res.json({ user: null, isAdminElevated: false });
    return;
  }
  res.json({
    user: sanitizeUser(req.auth.user),
    isAdminElevated: req.auth.isAdminElevated || req.auth.user.role === 'admin',
  });
});

apiRouter.post('/auth/change-password', requireAuth, (req: Request, res: Response) => {
  const { currentPassword, newPassword } = req.body ?? {};
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string') {
    res.status(400).json({ error: 'يرجى إدخال كلمة المرور الحالية والجديدة.' });
    return;
  }
  if (newPassword.length < 8) {
    res.status(400).json({ error: 'كلمة المرور الجديدة يجب أن لا تقل عن 8 أحرف.' });
    return;
  }

  const user = req.auth!.user;
  if (!verifyPassword(currentPassword, user.password_hash)) {
    res.status(400).json({ error: 'كلمة المرور الحالية غير صحيحة.' });
    return;
  }

  const newHash = hashPassword(newPassword);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, user.id);
  logAudit({
    actorUserId: user.id,
    actorUsername: user.username,
    action: 'USER_PASSWORD_CHANGE',
    targetType: 'user',
    targetId: user.id,
    details: 'تحديث كلمة المرور من الملف الشخصي',
  });

  res.json({ ok: true, message: 'تم تحديث كلمة المرور بنجاح.' });
});

// ============================================================================
// PUBLIC OVERVIEW & SETTINGS
// ============================================================================

apiRouter.get('/overview', (req: Request, res: Response) => {
  const stats = {
    totalPlayers: (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c,
    activeContests: (db.prepare("SELECT COUNT(*) as c FROM contests WHERE status = 'active'").get() as { c: number }).c,
    completedDraws: (db.prepare("SELECT COUNT(*) as c FROM daily_draws WHERE status = 'completed'").get() as { c: number }).c,
    totalWinners: (db.prepare('SELECT COUNT(*) as c FROM winners').get() as { c: number }).c,
    totalCoinsInCirculation: (db.prepare('SELECT COALESCE(SUM(mayar_coins), 0) as s FROM users').get() as { s: number }).s,
  };

  const settings = {
    platformName: getSetting('platform_name', 'قيصر'),
    currencyName: getSetting('currency_name', 'مايار كوينز'),
    dailyLoginCoins: getSettingInt('daily_login_coins', 50),
    dailyLoginSpins: getSettingInt('daily_login_spins', 1),
    contestJoinCoins: getSettingInt('contest_join_coins', 25),
    additionalDrawNotice: getSetting(
      'additional_draw_notice',
      'قد يتم إجراء سحب إضافي عند توفر شروط المشاركة المعلنة، ويُعلن عن نتيجته بشكل مستقل'
    ),
    platformAnnouncement: getSetting('platform_announcement', ''),
  };

  const recentWinners = db
    .prepare(
      `SELECT id, source_type, source_title, username, prize_title, prize_type, coins_awarded, created_at
       FROM winners ORDER BY id DESC LIMIT 10`
    )
    .all();

  const openDraws = db
    .prepare(
      `SELECT d.id, d.title, d.draw_type, d.prize_title, d.prize_coins, d.draw_date,
              (SELECT COUNT(*) FROM daily_draw_entries e WHERE e.draw_id = d.id) as entry_count
       FROM daily_draws d WHERE d.status = 'open' ORDER BY d.id DESC LIMIT 3`
    )
    .all();

  const activeContests = db
    .prepare(
      `SELECT c.id, c.title, c.description, c.start_date, c.end_date, c.prize_description,
              c.prize_coins, c.entry_reward_coins,
              (SELECT COUNT(*) FROM contest_entries e WHERE e.contest_id = c.id) as participant_count
       FROM contests c WHERE c.status = 'active' ORDER BY c.id DESC LIMIT 4`
    )
    .all();

  const openLotto = db
    .prepare(
      `SELECT r.id, r.round_number, r.title, r.max_number, r.pick_count, r.jackpot_description, r.draw_date,
              (SELECT COUNT(*) FROM lotto_tickets t WHERE t.round_id = r.id) as ticket_count
       FROM lotto_rounds r WHERE r.status = 'open' ORDER BY r.id DESC LIMIT 1`
    )
    .get();

  const weeklyLeaderboard = db
    .prepare(
      `SELECT u.username,
              COALESCE(SUM(t.amount), 0) AS earnedCoins,
              COUNT(t.id) AS txCount
       FROM transactions t
       JOIN users u ON u.id = t.user_id
       WHERE u.is_active = 1
         AND t.amount > 0
         AND t.created_at >= datetime('now', '-7 days')
       GROUP BY u.id
       ORDER BY earnedCoins DESC, txCount DESC
       LIMIT 5`
    )
    .all() as Array<{ username: string; earnedCoins: number; txCount: number }>;

  res.json({
    stats,
    settings,
    recentWinners,
    openDraws,
    activeContests,
    openLotto: openLotto || null,
    weeklyLeaderboard,
    todayUtc: new Date().toISOString().slice(0, 10),
    isAuthenticated: Boolean(req.auth),
  });
});

// ============================================================================
// WALLET, DAILY LOGIN, SURVEYS, TASKS
// ============================================================================

apiRouter.post('/wallet/daily-claim', requireAuth, (req: Request, res: Response) => {
  const user = req.auth!.user;
  const nowDate = new Date();
  const today = nowDate.toISOString().slice(0, 10);
  const yesterday = new Date(Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate() - 1))
    .toISOString()
    .slice(0, 10);

  const dailyCoins = getSettingInt('daily_login_coins', 50);
  const dailySpins = getSettingInt('daily_login_spins', 1);

  const result = db.transaction(() => {
    const fresh = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as UserRow;
    if (fresh.last_daily_claim && fresh.last_daily_claim >= today) {
      return null;
    }

    const prevStreak = fresh.daily_streak ?? 0;
    const nextStreak = fresh.last_daily_claim === yesterday ? Math.max(1, prevStreak) + 1 : 1;

    let streakBonusCoins = 0;
    let streakBonusSpins = 0;
    if (nextStreak === 3) {
      streakBonusCoins = 25;
    } else if (nextStreak === 7) {
      streakBonusCoins = 100;
      streakBonusSpins = 1;
    } else if (nextStreak === 14) {
      streakBonusCoins = 200;
      streakBonusSpins = 2;
    } else if (nextStreak === 30) {
      streakBonusCoins = 500;
      streakBonusSpins = 3;
    } else if (nextStreak >= 2) {
      streakBonusCoins = Math.min(nextStreak - 1, 6) * 5;
    }

    const totalCoins = dailyCoins + streakBonusCoins;
    const totalSpins = dailySpins + streakBonusSpins;

    const update = db
      .prepare(
        `UPDATE users
         SET mayar_coins = mayar_coins + ?,
             free_spins = free_spins + ?,
             last_daily_claim = ?,
             daily_streak = ?
         WHERE id = ? AND (last_daily_claim IS NULL OR last_daily_claim < ?)`
      )
      .run(totalCoins, totalSpins, today, nextStreak, user.id, today);

    if (update.changes === 0) {
      return null;
    }

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as UserRow;
    const descSuffix =
      streakBonusCoins > 0 || streakBonusSpins > 0
        ? ` · سلسلة يوم ${nextStreak} (+${streakBonusCoins} كوينز إضافية)`
        : '';

    db.prepare(
      `INSERT INTO transactions (user_id, type, amount, spins_delta, balance_after, description)
       VALUES (?, 'daily_login', ?, ?, ?, ?)`
    ).run(
      user.id,
      totalCoins,
      totalSpins,
      updated.mayar_coins,
      `مكافأة تسجيل الدخول اليومي (${today})${descSuffix}`
    );

    logAudit({
      actorUserId: user.id,
      actorUsername: user.username,
      action: 'DAILY_CLAIM',
      targetType: 'user',
      targetId: user.id,
      details: `استلام مكافأة الدخول اليومي (اليوم ${nextStreak} في السلسلة): ${totalCoins} كوينز و ${totalSpins} فرص`,
    });

    return { updated, nextStreak, totalCoins, totalSpins, streakBonusCoins, streakBonusSpins };
  })();

  if (!result) {
    res.status(409).json({ error: 'تم استلام مكافأة تسجيل الدخول اليومي لهذا اليوم بالفعل.' });
    return;
  }

  const streakMsg =
    result.nextStreak > 1
      ? ` (سلسلة ${result.nextStreak} أيام متتالية${result.streakBonusCoins > 0 ? ` — شاملة +${result.streakBonusCoins} مكافأة استمرارية` : ''})`
      : '';

  res.json({
    user: sanitizeUser(result.updated),
    coinsAwarded: result.totalCoins,
    spinsAwarded: result.totalSpins,
    streak: result.nextStreak,
    streakBonusCoins: result.streakBonusCoins,
    streakBonusSpins: result.streakBonusSpins,
    message: `تمت إضافة ${result.totalCoins} مايار كوينز و${result.totalSpins} فرصة عجلة إلى حسابك${streakMsg}.`,
  });
});

apiRouter.get('/wallet/history', requireAuth, (req: Request, res: Response) => {
  const userId = req.auth!.user.id;
  const transactions = db
    .prepare('SELECT * FROM transactions WHERE user_id = ? ORDER BY id DESC LIMIT 100')
    .all(userId);
  const wheelSpins = db
    .prepare('SELECT * FROM wheel_spins WHERE user_id = ? ORDER BY id DESC LIMIT 50')
    .all(userId);
  const drawEntries = db
    .prepare(
      `SELECT e.id, e.created_at, d.title, d.draw_type, d.draw_date, d.status, d.prize_title, d.winner_user_id
       FROM daily_draw_entries e
       JOIN daily_draws d ON d.id = e.draw_id
       WHERE e.user_id = ? ORDER BY e.id DESC LIMIT 50`
    )
    .all(userId);
  const lottoTickets = db
    .prepare(
      `SELECT t.*, r.round_number, r.title, r.winning_numbers, r.status
       FROM lotto_tickets t
       JOIN lotto_rounds r ON r.id = t.round_id
       WHERE t.user_id = ? ORDER BY t.id DESC LIMIT 50`
    )
    .all(userId);
  const contestEntries = db
    .prepare(
      `SELECT e.*, c.title, c.status, c.prize_description, c.winner_user_id
       FROM contest_entries e
       JOIN contests c ON c.id = e.contest_id
       WHERE e.user_id = ? ORDER BY e.id DESC LIMIT 50`
    )
    .all(userId);
  const wonPrizes = db
    .prepare('SELECT * FROM winners WHERE user_id = ? ORDER BY id DESC LIMIT 50')
    .all(userId);

  // Build 6-month calendar window (oldest -> newest)
  const monthKeys: string[] = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    monthKeys.push(d.toISOString().slice(0, 7));
  }
  const earliestMonth = `${monthKeys[0]}-01`;

  const monthlyTxRows = db
    .prepare(
      `SELECT substr(created_at, 1, 7) as ym,
              COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END), 0) as earned,
              COALESCE(SUM(CASE WHEN amount < 0 THEN ABS(amount) ELSE 0 END), 0) as deducted,
              COUNT(*) as tx_count
       FROM transactions
       WHERE user_id = ? AND created_at >= ?
       GROUP BY ym`
    )
    .all(userId, earliestMonth) as Array<{
    ym: string;
    earned: number;
    deducted: number;
    tx_count: number;
  }>;
  const txByMonth = new Map(monthlyTxRows.map((r) => [r.ym, r]));

  const monthlyCoins = monthKeys.map((ym) => {
    const row = txByMonth.get(ym);
    return {
      month: ym,
      earned: row?.earned ?? 0,
      deducted: row?.deducted ?? 0,
      txCount: row?.tx_count ?? 0,
    };
  });

  const sourceLabels: Record<string, string> = {
    welcome_bonus: 'مكافأة الترحيب',
    daily_login: 'تسجيل الدخول اليومي',
    wheel_win: 'عجلة قيصر الملكية',
    survey: 'الاستبيانات',
    task: 'المهام',
    contest_entry: 'المشاركة في المسابقات',
    contest_win: 'جوائز المسابقات',
    draw_win: 'جوائز قرعة اليوم',
    lotto_win: 'جوائز لوتو قيصر',
    admin_credit: 'المكافآت والمنح الإدارية',
    admin_recharge: 'الشحن المباشر من الإدارة',
    sham_cash_purchase: 'شراء وشحن عبر شام كاش',
    sham_cash_refund: 'استرداد سحب شام كاش',
    referral_bonus: 'مكافآت الإحالات',
    referral_welcome: 'مكافأة التسجيل عبر إحالة',
    promo_code: 'أكواد الهدايا الترويجية',
  };

  const sourceRows = db
    .prepare(
      `SELECT type,
              COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END), 0) as coins,
              COUNT(*) as count
       FROM transactions
       WHERE user_id = ? AND amount > 0
       GROUP BY type
       ORDER BY coins DESC`
    )
    .all(userId) as Array<{ type: string; coins: number; count: number }>;

  const coinsBySource = sourceRows.map((r) => ({
    source: r.type,
    label: sourceLabels[r.type] || r.type,
    coins: r.coins,
    count: r.count,
  }));

  const countByMonth = (table: string) => {
    const rows = db
      .prepare(
        `SELECT substr(created_at, 1, 7) as ym, COUNT(*) as c
         FROM ${table}
         WHERE user_id = ? AND created_at >= ?
         GROUP BY ym`
      )
      .all(userId, earliestMonth) as Array<{ ym: string; c: number }>;
    return new Map(rows.map((r) => [r.ym, r.c]));
  };

  const wheelByMonth = countByMonth('wheel_spins');
  const drawsByMonth = countByMonth('daily_draw_entries');
  const lottoByMonth = countByMonth('lotto_tickets');
  const contestsByMonth = countByMonth('contest_entries');

  const monthlyParticipations = monthKeys.map((ym) => {
    const wheel = wheelByMonth.get(ym) ?? 0;
    const draws = drawsByMonth.get(ym) ?? 0;
    const lotto = lottoByMonth.get(ym) ?? 0;
    const contests = contestsByMonth.get(ym) ?? 0;
    return {
      month: ym,
      wheel,
      draws,
      lotto,
      contests,
      total: wheel + draws + lotto + contests,
    };
  });

  const totalEarnedCoins = sourceRows.reduce((sum, r) => sum + r.coins, 0);

  // Build 7-day UTC calendar window (oldest -> newest) for Mayar Coins movement
  const dayKeys: string[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
    dayKeys.push(d.toISOString().slice(0, 10));
  }
  const earliestDay = dayKeys[0];

  const priorBalanceRow = db
    .prepare(
      `SELECT balance_after
       FROM transactions
       WHERE user_id = ? AND substr(created_at, 1, 10) < ?
       ORDER BY id DESC
       LIMIT 1`
    )
    .get(userId, earliestDay) as { balance_after: number } | undefined;

  const daily7Rows = db
    .prepare(
      `SELECT substr(created_at, 1, 10) as day,
              COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END), 0) as earned,
              COALESCE(SUM(CASE WHEN amount < 0 THEN ABS(amount) ELSE 0 END), 0) as spent,
              COALESCE(SUM(amount), 0) as net,
              COUNT(*) as tx_count
       FROM transactions
       WHERE user_id = ? AND substr(created_at, 1, 10) >= ?
       GROUP BY day`
    )
    .all(userId, earliestDay) as Array<{
    day: string;
    earned: number;
    spent: number;
    net: number;
    tx_count: number;
  }>;

  const dailyClosingRows = db
    .prepare(
      `SELECT substr(created_at, 1, 10) as day, balance_after
       FROM transactions
       WHERE id IN (
         SELECT MAX(id)
         FROM transactions
         WHERE user_id = ? AND substr(created_at, 1, 10) >= ?
         GROUP BY substr(created_at, 1, 10)
       )`
    )
    .all(userId, earliestDay) as Array<{ day: string; balance_after: number }>;

  const dailyAggMap = new Map(daily7Rows.map((r) => [r.day, r]));
  const dailyClosingMap = new Map(dailyClosingRows.map((r) => [r.day, r.balance_after]));

  let runningBalance = priorBalanceRow?.balance_after ?? 0;
  const daily7DaysCoins = dayKeys.map((day) => {
    const row = dailyAggMap.get(day);
    const explicitClosing = dailyClosingMap.get(day);
    if (explicitClosing !== undefined) {
      runningBalance = explicitClosing;
    } else if (row) {
      runningBalance += row.net;
    }
    return {
      date: day,
      earned: row?.earned ?? 0,
      spent: row?.spent ?? 0,
      net: row?.net ?? 0,
      closingBalance: runningBalance,
      txCount: row?.tx_count ?? 0,
    };
  });

  res.json({
    transactions,
    wheelSpins,
    drawEntries,
    lottoTickets,
    contestEntries,
    wonPrizes,
    analytics: {
      totalEarnedCoins,
      monthlyCoins,
      coinsBySource,
      monthlyParticipations,
      daily7DaysCoins,
    },
  });
});

// ============================================================================
// PROMO CODES (USER REDEMPTION)
// ============================================================================

apiRouter.post('/wallet/promo/redeem', requireAuth, gameLimiter, (req: Request, res: Response) => {
  const user = req.auth!.user;
  const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
  if (!rawCode || rawCode.length < 3 || rawCode.length > 32) {
    res.status(400).json({ error: 'يرجى إدخال كود هدية صالح (3 إلى 32 حرفاً أو رقماً).' });
    return;
  }

  const outcome = db.transaction(() => {
    const promo = db
      .prepare('SELECT * FROM promo_codes WHERE UPPER(code) = ?')
      .get(rawCode) as
      | {
          id: number;
          code: string;
          title: string;
          reward_coins: number;
          reward_spins: number;
          max_uses: number;
          used_count: number;
          expires_at: string | null;
          is_active: number;
        }
      | undefined;

    if (!promo || promo.is_active !== 1) {
      return { status: 404, error: 'كود الهدية غير صحيح أو غير مفعل حالياً.' };
    }

    const today = new Date().toISOString().slice(0, 10);
    if (promo.expires_at && promo.expires_at < today) {
      return { status: 400, error: 'انتهت صلاحية هذا الكود الترويجي.' };
    }

    const alreadyRedeemed = db
      .prepare('SELECT id FROM promo_redemptions WHERE promo_id = ? AND user_id = ?')
      .get(promo.id, user.id);
    if (alreadyRedeemed) {
      return { status: 409, error: 'لقد قمت باستخدام هذا الكود مسبقاً في حسابك.' };
    }

    const incUsage = db
      .prepare(
        'UPDATE promo_codes SET used_count = used_count + 1 WHERE id = ? AND is_active = 1 AND used_count < max_uses'
      )
      .run(promo.id);
    if (incUsage.changes === 0) {
      return { status: 409, error: 'تم استنفاد الحد الأقصى لاستخدامات هذا الكود.' };
    }

    db.prepare(
      'UPDATE users SET mayar_coins = mayar_coins + ?, free_spins = free_spins + ? WHERE id = ?'
    ).run(promo.reward_coins, promo.reward_spins, user.id);

    const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as UserRow;

    db.prepare(
      `INSERT INTO promo_redemptions (promo_id, user_id, coins_awarded, spins_awarded)
       VALUES (?, ?, ?, ?)`
    ).run(promo.id, user.id, promo.reward_coins, promo.reward_spins);

    db.prepare(
      `INSERT INTO transactions (user_id, type, amount, spins_delta, balance_after, description, reference_type, reference_id)
       VALUES (?, 'promo_code', ?, ?, ?, ?, 'promo_code', ?)`
    ).run(
      user.id,
      promo.reward_coins,
      promo.reward_spins,
      updatedUser.mayar_coins,
      `استرداد كود هدية: ${promo.code} (${promo.title})`,
      promo.id
    );

    logAudit({
      actorUserId: user.id,
      actorUsername: user.username,
      action: 'PROMO_REDEEM',
      targetType: 'promo_code',
      targetId: promo.id,
      details: `استخدام كود الهدية ${promo.code}: +${promo.reward_coins} كوينز و +${promo.reward_spins} فرص`,
    });

    return {
      status: 200,
      user: sanitizeUser(updatedUser),
      coinsAwarded: promo.reward_coins,
      spinsAwarded: promo.reward_spins,
      message: `تم تفعيل الكود ${promo.code} بنجاح وإضافة ${promo.reward_coins} مايار كوينز${
        promo.reward_spins > 0 ? ` و${promo.reward_spins} فرص عجلة` : ''
      } إلى محفظتك.`,
    };
  })();

  if (outcome.status !== 200) {
    res.status(outcome.status).json({ error: outcome.error });
    return;
  }

  res.json({
    user: outcome.user,
    coinsAwarded: outcome.coinsAwarded,
    spinsAwarded: outcome.spinsAwarded,
    message: outcome.message,
  });
});

// ============================================================================
// IN-APP COIN & GIFT NOTIFICATIONS
// ============================================================================

function classifyNotificationCategory(type: string, amount: number): 'win' | 'gift' | 'recharge' | 'spend' {
  if (amount < 0) return 'spend';
  if (['wheel_win', 'draw_win', 'lotto_win', 'contest_win'].includes(type)) return 'win';
  if (type === 'sham_cash_purchase' || type === 'admin_recharge') return 'recharge';
  return 'gift';
}

apiRouter.get('/wallet/notifications', requireAuth, (req: Request, res: Response) => {
  const user = req.auth!.user;
  const lastSeenTxId = user.last_seen_tx_id ?? 0;

  const rows = db
    .prepare(
      `SELECT id, type, amount, spins_delta, balance_after, description, created_at
       FROM transactions
       WHERE user_id = ? AND (amount != 0 OR spins_delta != 0)
       ORDER BY id DESC
       LIMIT 25`
    )
    .all(user.id) as Array<{
    id: number;
    type: string;
    amount: number;
    spins_delta: number;
    balance_after: number;
    description: string;
    created_at: string;
  }>;

  const notifications = rows.map((row) => ({
    id: row.id,
    type: row.type,
    category: classifyNotificationCategory(row.type, row.amount),
    amount: row.amount,
    spinsDelta: row.spins_delta,
    balanceAfter: row.balance_after,
    description: row.description,
    createdAt: row.created_at,
    isUnread: row.id > lastSeenTxId && (row.amount > 0 || row.spins_delta > 0),
  }));

  const unreadCount = notifications.filter((n) => n.isUnread).length;

  res.json({
    user: sanitizeUser(user),
    lastSeenTxId,
    unreadCount,
    notifications,
  });
});

apiRouter.post('/wallet/notifications/read', requireAuth, (req: Request, res: Response) => {
  const user = req.auth!.user;
  const maxRow = db
    .prepare('SELECT COALESCE(MAX(id), 0) as maxId FROM transactions WHERE user_id = ?')
    .get(user.id) as { maxId: number };

  const requestedId = req.body?.upToTxId !== undefined ? Number.parseInt(String(req.body.upToTxId), 10) : NaN;
  const targetId = Number.isFinite(requestedId) && requestedId > 0 ? Math.min(requestedId, maxRow.maxId) : maxRow.maxId;

  db.prepare('UPDATE users SET last_seen_tx_id = MAX(COALESCE(last_seen_tx_id, 0), ?) WHERE id = ?').run(
    targetId,
    user.id
  );

  const updated = db.prepare('SELECT last_seen_tx_id FROM users WHERE id = ?').get(user.id) as {
    last_seen_tx_id: number;
  };

  res.json({ ok: true, lastSeenTxId: updated.last_seen_tx_id ?? targetId });
});

// ============================================================================
// REFERRAL PROGRAM (INVITE LINKS & REWARD TRACKING)
// ============================================================================

apiRouter.get('/wallet/referrals', requireAuth, (req: Request, res: Response) => {
  const user = req.auth!.user;
  let referralCode = user.referral_code;
  if (!referralCode) {
    referralCode = generateUniqueReferralCode();
    db.prepare('UPDATE users SET referral_code = ? WHERE id = ?').run(referralCode, user.id);
  }

  const referrerCoins = Math.max(0, getSettingInt('referral_referrer_coins', 150));
  const referrerSpins = Math.max(0, getSettingInt('referral_referrer_spins', 2));
  const referredCoins = Math.max(0, getSettingInt('referral_referred_coins', 50));

  const referrals = db
    .prepare(
      `SELECT r.id,
              u.username AS referred_username,
              r.referrer_coins_awarded,
              r.referrer_spins_awarded,
              r.referred_coins_awarded,
              r.created_at
       FROM referrals r
       JOIN users u ON u.id = r.referred_user_id
       WHERE r.referrer_user_id = ?
       ORDER BY r.id DESC
       LIMIT 100`
    )
    .all(user.id) as Array<{
    id: number;
    referred_username: string;
    referrer_coins_awarded: number;
    referrer_spins_awarded: number;
    referred_coins_awarded: number;
    created_at: string;
  }>;

  const totals = db
    .prepare(
      `SELECT COUNT(*) as totalInvited,
              COALESCE(SUM(referrer_coins_awarded), 0) as totalCoinsEarned,
              COALESCE(SUM(referrer_spins_awarded), 0) as totalSpinsEarned
       FROM referrals
       WHERE referrer_user_id = ?`
    )
    .get(user.id) as {
    totalInvited: number;
    totalCoinsEarned: number;
    totalSpinsEarned: number;
  };

  res.json({
    referralCode,
    rewards: {
      referrerCoins,
      referrerSpins,
      referredCoins,
    },
    stats: totals,
    referrals,
  });
});

// ============================================================================
// SHAM CASH WALLET (BUY COINS & WITHDRAW FINANCIAL PRIZES)
// ============================================================================

function getShamCashConfig() {
  const walletAddress = getSetting('sham_cash_wallet_address', '444e0ec632fff4aa0e7a9577178b323c');
  const walletName = getSetting('sham_cash_wallet_name', 'محفظة قيصر الرسمية - شام كاش');
  const coinsPerUnit = Math.max(1, getSettingInt('coins_per_currency_unit', 100));
  const currencyLabel = getSetting('sham_cash_currency_label', 'دولار ($)');
  const minWithdrawCoins = Math.max(1, getSettingInt('min_withdraw_coins', 500));
  return { walletAddress, walletName, coinsPerUnit, currencyLabel, minWithdrawCoins };
}

apiRouter.get('/wallet/sham-cash', requireAuth, (req: Request, res: Response) => {
  const userId = req.auth!.user.id;
  const config = getShamCashConfig();
  const requests = db
    .prepare('SELECT * FROM sham_cash_requests WHERE user_id = ? ORDER BY id DESC LIMIT 50')
    .all(userId);
  res.json({ config, requests });
});

apiRouter.post('/wallet/sham-cash/buy', requireAuth, (req: Request, res: Response) => {
  const user = req.auth!.user;
  const shamCashAccount = typeof req.body?.shamCashAccount === 'string' ? req.body.shamCashAccount.trim() : '';
  const transferReference =
    typeof req.body?.transferReference === 'string' ? req.body.transferReference.trim() : '';
  const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';
  const amountMoney = Number(req.body?.amountMoney);
  const requestedCoinsRaw = req.body?.coinsAmount !== undefined ? Number(req.body.coinsAmount) : NaN;

  if (shamCashAccount.length < 4) {
    res.status(400).json({ error: 'يرجى إدخال رقم أو عنوان حساب شام كاش المحوَّل منه بشكل صحيح.' });
    return;
  }
  if (!Number.isFinite(amountMoney) || amountMoney <= 0 || amountMoney > 1_000_000_000) {
    res.status(400).json({ error: 'يرجى إدخال المبلغ المالي المحوَّل بشكل صحيح.' });
    return;
  }
  if (transferReference.length < 3) {
    res.status(400).json({ error: 'يرجى إدخال رقم عملية أو إشعار التحويل في شام كاش.' });
    return;
  }

  const config = getShamCashConfig();
  const coinsAmount =
    Number.isSafeInteger(requestedCoinsRaw) && requestedCoinsRaw > 0
      ? requestedCoinsRaw
      : Math.max(1, Math.round(amountMoney * config.coinsPerUnit));

  if (!Number.isSafeInteger(coinsAmount) || coinsAmount <= 0) {
    res.status(400).json({ error: 'كمية الكوينز المطلوبة غير صالحة.' });
    return;
  }

  const info = db
    .prepare(
      `INSERT INTO sham_cash_requests
        (user_id, request_type, sham_cash_account, amount_money, coins_amount, transfer_reference, notes, status)
       VALUES (?, 'buy_coins', ?, ?, ?, ?, ?, 'pending')`
    )
    .run(user.id, shamCashAccount, Number(amountMoney.toFixed(2)), coinsAmount, transferReference, notes);

  logAudit({
    actorUserId: user.id,
    actorUsername: user.username,
    action: 'SHAM_CASH_BUY_REQUEST',
    targetType: 'sham_cash_request',
    targetId: Number(info.lastInsertRowid),
    details: `طلب شراء ${coinsAmount.toLocaleString('en-US')} مايار كوينز مقابل ${amountMoney} ${config.currencyLabel} عبر شام كاش (مرجع: ${transferReference})`,
  });

  res.status(201).json({
    ok: true,
    message: `تم إرسال طلب شحن ${coinsAmount.toLocaleString('en-US')} مايار كوينز بنجاح. سيتم اعتماد الكوينز في حسابك فور مراجعة التحويل.`,
  });
});

apiRouter.post('/wallet/sham-cash/withdraw', requireAuth, (req: Request, res: Response) => {
  const user = req.auth!.user;
  const shamCashAccount = typeof req.body?.shamCashAccount === 'string' ? req.body.shamCashAccount.trim() : '';
  const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';
  const coinsAmount = Number(req.body?.coinsAmount);

  if (shamCashAccount.length < 4) {
    res.status(400).json({ error: 'يرجى إدخال رقم أو عنوان محفظة شام كاش المستلمة للجائزة.' });
    return;
  }

  const config = getShamCashConfig();
  if (!Number.isSafeInteger(coinsAmount) || coinsAmount < config.minWithdrawCoins) {
    res.status(400).json({
      error: `الحد الأدنى لتحويل الجائزة المالية هو ${config.minWithdrawCoins.toLocaleString('en-US')} مايار كوينز.`,
    });
    return;
  }

  const amountMoney = Number((coinsAmount / config.coinsPerUnit).toFixed(2));
  if (amountMoney <= 0) {
    res.status(400).json({ error: 'قيمة التحويل المالي يجب أن تكون أكبر من صفر.' });
    return;
  }

  const outcome = db.transaction(() => {
    const debit = db
      .prepare('UPDATE users SET mayar_coins = mayar_coins - ? WHERE id = ? AND mayar_coins >= ?')
      .run(coinsAmount, user.id, coinsAmount);

    if (debit.changes === 0) {
      return { error: 'رصيد مايار كوينز لديك غير كافٍ لإتمام طلب التحويل المالي.' };
    }

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as UserRow;
    const reqInfo = db
      .prepare(
        `INSERT INTO sham_cash_requests
          (user_id, request_type, sham_cash_account, amount_money, coins_amount, transfer_reference, notes, status)
         VALUES (?, 'withdraw_prize', ?, ?, ?, '', ?, 'pending')`
      )
      .run(user.id, shamCashAccount, amountMoney, coinsAmount, notes);

    db.prepare(
      `INSERT INTO transactions
        (user_id, type, amount, spins_delta, balance_after, description, reference_type, reference_id)
       VALUES (?, 'sham_cash_withdraw', ?, 0, ?, ?, 'sham_cash_request', ?)`
    ).run(
      user.id,
      -coinsAmount,
      updated.mayar_coins,
      `طلب تحويل جائزة مالية (${amountMoney} ${config.currencyLabel}) إلى محفظة شام كاش: ${shamCashAccount}`,
      Number(reqInfo.lastInsertRowid)
    );

    logAudit({
      actorUserId: user.id,
      actorUsername: user.username,
      action: 'SHAM_CASH_WITHDRAW_REQUEST',
      targetType: 'sham_cash_request',
      targetId: Number(reqInfo.lastInsertRowid),
      details: `طلب تحويل جائزة ${amountMoney} ${config.currencyLabel} (${coinsAmount} كوينز) إلى حساب شام كاش ${shamCashAccount}`,
    });

    return { user: sanitizeUser(updated), amountMoney };
  })();

  if ('error' in outcome) {
    res.status(400).json({ error: outcome.error });
    return;
  }

  res.status(201).json({
    ok: true,
    user: outcome.user,
    message: `تم تسجيل طلب تحويل جائزة مالية بقيمة ${outcome.amountMoney} ${config.currencyLabel} إلى محفظتك في شام كاش.`,
  });
});

// ============================================================================
// IN-APP STORE (SPEND MAYAR COINS INSIDE THE APP)
// ============================================================================

apiRouter.get('/store', (req: Request, res: Response) => {
  const spinCostCoins = Math.max(1, getSettingInt('spin_cost_coins', 50));
  const items = db
    .prepare('SELECT id, title, description, coin_value, category FROM prizes WHERE is_active = 1 AND coin_value > 0 ORDER BY coin_value ASC, id DESC')
    .all();

  const orders = req.auth
    ? db
        .prepare('SELECT * FROM store_orders WHERE user_id = ? ORDER BY id DESC LIMIT 50')
        .all(req.auth.user.id)
    : [];

  res.json({ spinCostCoins, items, orders });
});

apiRouter.post('/store/buy-spins', requireAuth, (req: Request, res: Response) => {
  const user = req.auth!.user;
  const quantity = Number(req.body?.quantity ?? 1);
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 10000) {
    res.status(400).json({ error: 'يرجى تحديد عدد صحيح من الفرص (من 1 إلى 10,000).' });
    return;
  }

  const spinCostCoins = Math.max(1, getSettingInt('spin_cost_coins', 50));
  const totalCost = quantity * spinCostCoins;

  const outcome = db.transaction(() => {
    const debit = db
      .prepare(
        'UPDATE users SET mayar_coins = mayar_coins - ?, free_spins = free_spins + ? WHERE id = ? AND mayar_coins >= ?'
      )
      .run(totalCost, quantity, user.id, totalCost);

    if (debit.changes === 0) {
      return { error: `رصيدك غير كافٍ. تحتاج إلى ${totalCost.toLocaleString('en-US')} مايار كوينز.` };
    }

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as UserRow;
    db.prepare(
      `INSERT INTO transactions
        (user_id, type, amount, spins_delta, balance_after, description, reference_type, reference_id)
       VALUES (?, 'in_app_buy_spins', ?, ?, ?, ?, 'store', ?)`
    ).run(
      user.id,
      -totalCost,
      quantity,
      updated.mayar_coins,
      `شراء ${quantity} فرص عجلة قيصر داخل التطبيق مقابل ${totalCost.toLocaleString('en-US')} كوينز`,
      quantity
    );

    logAudit({
      actorUserId: user.id,
      actorUsername: user.username,
      action: 'IN_APP_BUY_SPINS',
      targetType: 'user',
      targetId: user.id,
      details: `شراء ${quantity} فرص عجلة داخل التطبيق بقيمة ${totalCost.toLocaleString('en-US')} مايار كوينز`,
    });

    return { user: sanitizeUser(updated) };
  })();

  if ('error' in outcome) {
    res.status(400).json({ error: outcome.error });
    return;
  }

  res.status(201).json({
    ok: true,
    user: outcome.user,
    message: `تم شراء ${quantity} ${quantity === 1 ? 'فرصة' : 'فرص'} لعجلة قيصر بنجاح مقابل ${totalCost.toLocaleString('en-US')} مايار كوينز.`,
  });
});

apiRouter.post('/store/buy-prize', requireAuth, (req: Request, res: Response) => {
  const user = req.auth!.user;
  const prizeId = Number.parseInt(String(req.body?.prizeId ?? ''), 10);
  const quantity = req.body?.quantity !== undefined ? Number(req.body.quantity) : 1;
  const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';

  if (!Number.isFinite(prizeId) || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 100) {
    res.status(400).json({ error: 'بيانات الشراء غير صالحة.' });
    return;
  }

  const outcome = db.transaction(() => {
    const prize = db
      .prepare('SELECT id, title, coin_value, is_active FROM prizes WHERE id = ? AND is_active = 1')
      .get(prizeId) as { id: number; title: string; coin_value: number; is_active: number } | undefined;

    if (!prize || prize.coin_value <= 0) {
      return { status: 404, error: 'هذا العنصر غير متاح للشراء حالياً.' };
    }

    const totalCost = prize.coin_value * quantity;
    const debit = db
      .prepare('UPDATE users SET mayar_coins = mayar_coins - ? WHERE id = ? AND mayar_coins >= ?')
      .run(totalCost, user.id, totalCost);

    if (debit.changes === 0) {
      return {
        status: 400,
        error: `رصيد مايار كوينز غير كافٍ. التكلفة المطلوبة ${totalCost.toLocaleString('en-US')} كوينز.`,
      };
    }

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as UserRow;
    const orderInfo = db
      .prepare(
        `INSERT INTO store_orders (user_id, prize_id, prize_title, coins_paid, quantity, status, note)
         VALUES (?, ?, ?, ?, ?, 'completed', ?)`
      )
      .run(user.id, prize.id, prize.title, totalCost, quantity, note);

    db.prepare(
      `INSERT INTO transactions
        (user_id, type, amount, spins_delta, balance_after, description, reference_type, reference_id)
       VALUES (?, 'in_app_purchase', ?, 0, ?, ?, 'store_order', ?)`
    ).run(
      user.id,
      -totalCost,
      updated.mayar_coins,
      `شراء داخل التطبيق: ${prize.title} (×${quantity})`,
      Number(orderInfo.lastInsertRowid)
    );

    logAudit({
      actorUserId: user.id,
      actorUsername: user.username,
      action: 'IN_APP_STORE_PURCHASE',
      targetType: 'store_order',
      targetId: Number(orderInfo.lastInsertRowid),
      details: `شراء "${prize.title}" (×${quantity}) داخل التطبيق مقابل ${totalCost.toLocaleString('en-US')} كوينز`,
    });

    const order = db.prepare('SELECT * FROM store_orders WHERE id = ?').get(Number(orderInfo.lastInsertRowid));
    return { status: 201, user: sanitizeUser(updated), order };
  })();

  if ('error' in outcome) {
    res.status(outcome.status).json({ error: outcome.error });
    return;
  }

  res.status(201).json({
    ok: true,
    user: outcome.user,
    order: outcome.order,
    message: `تم شراء "${(outcome.order as { prize_title: string }).prize_title}" بنجاح باستخدام مايار كوينز!`,
  });
});

apiRouter.get('/earn/surveys', (req: Request, res: Response) => {
  const userId = req.auth?.user.id ?? null;
  const rows = db
    .prepare('SELECT * FROM surveys WHERE is_active = 1 ORDER BY id DESC')
    .all() as Array<{
    id: number;
    title: string;
    description: string;
    questions_json: string;
    reward_coins: number;
    created_at: string;
  }>;

  const submittedIds = new Set<number>();
  if (userId) {
    const subs = db
      .prepare('SELECT survey_id FROM survey_submissions WHERE user_id = ?')
      .all(userId) as Array<{ survey_id: number }>;
    for (const s of subs) submittedIds.add(s.survey_id);
  }

  res.json({
    surveys: rows.map((r) => ({
      id: r.id,
      title: r.title,
      description: r.description,
      questions: safeParseJson<Array<{ id: string; question: string; options: string[] }>>(r.questions_json, []),
      rewardCoins: r.reward_coins,
      alreadySubmitted: submittedIds.has(r.id),
      createdAt: r.created_at,
    })),
  });
});

apiRouter.post('/earn/surveys/:id/submit', requireAuth, (req: Request, res: Response) => {
  const surveyId = Number.parseInt(String(req.params.id), 10);
  if (!Number.isFinite(surveyId)) {
    res.status(400).json({ error: 'معرف الاستبيان غير صالح.' });
    return;
  }

  const survey = db
    .prepare('SELECT * FROM surveys WHERE id = ? AND is_active = 1')
    .get(surveyId) as
    | { id: number; title: string; questions_json: string; reward_coins: number }
    | undefined;

  if (!survey) {
    res.status(404).json({ error: 'الاستبيان غير متاح.' });
    return;
  }

  const answers = req.body?.answers;
  if (!answers || typeof answers !== 'object') {
    res.status(400).json({ error: 'يرجى الإجابة على جميع أسئلة الاستبيان.' });
    return;
  }

  const questions = safeParseJson<Array<{ id: string }>>(survey.questions_json, []);
  for (const q of questions) {
    if (!answers[q.id] || typeof answers[q.id] !== 'string') {
      res.status(400).json({ error: 'يرجى استكمال جميع الإجابات قبل الإرسال.' });
      return;
    }
  }

  const user = req.auth!.user;
  try {
    const updatedUser = db.transaction(() => {
      db.prepare(
        'INSERT INTO survey_submissions (survey_id, user_id, answers_json) VALUES (?, ?, ?)'
      ).run(surveyId, user.id, JSON.stringify(answers));

      db.prepare('UPDATE users SET mayar_coins = mayar_coins + ? WHERE id = ?').run(
        survey.reward_coins,
        user.id
      );

      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as UserRow;
      db.prepare(
        `INSERT INTO transactions (user_id, type, amount, spins_delta, balance_after, description, reference_type, reference_id)
         VALUES (?, 'survey', ?, 0, ?, ?, 'survey', ?)`
      ).run(
        user.id,
        survey.reward_coins,
        updated.mayar_coins,
        `مكافأة إكمال استبيان: ${survey.title}`,
        survey.id
      );

      return updated;
    })();

    res.json({
      user: sanitizeUser(updatedUser),
      coinsAwarded: survey.reward_coins,
      message: `شكراً لمشاركتك! تمت إضافة ${survey.reward_coins} مايار كوينز.`,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      res.status(409).json({ error: 'لقد قمت بإكمال هذا الاستبيان مسبقاً.' });
      return;
    }
    throw err;
  }
});

apiRouter.get('/earn/tasks', (req: Request, res: Response) => {
  const userId = req.auth?.user.id ?? null;
  const rows = db.prepare('SELECT * FROM tasks WHERE is_active = 1 ORDER BY id DESC').all() as Array<{
    id: number;
    title: string;
    description: string;
    task_code: string;
    reward_coins: number;
    reward_spins: number;
  }>;

  const claimedIds = new Set<number>();
  let hasDraw = false;
  let hasLotto = false;
  let hasContest = false;

  if (userId) {
    const claims = db
      .prepare('SELECT task_id FROM task_claims WHERE user_id = ?')
      .all(userId) as Array<{ task_id: number }>;
    for (const c of claims) claimedIds.add(c.task_id);

    hasDraw = Boolean(db.prepare('SELECT 1 FROM daily_draw_entries WHERE user_id = ? LIMIT 1').get(userId));
    hasLotto = Boolean(db.prepare('SELECT 1 FROM lotto_tickets WHERE user_id = ? LIMIT 1').get(userId));
    hasContest = Boolean(db.prepare('SELECT 1 FROM contest_entries WHERE user_id = ? LIMIT 1').get(userId));
  }

  res.json({
    tasks: rows.map((t) => {
      let eligible = true;
      if (t.task_code === 'join_draw') eligible = hasDraw;
      else if (t.task_code === 'play_lotto') eligible = hasLotto;
      else if (t.task_code === 'join_contest') eligible = hasContest;

      return {
        id: t.id,
        title: t.title,
        description: t.description,
        taskCode: t.task_code,
        rewardCoins: t.reward_coins,
        rewardSpins: t.reward_spins,
        alreadyClaimed: claimedIds.has(t.id),
        eligible: userId ? eligible : false,
      };
    }),
  });
});

apiRouter.post('/earn/tasks/:id/claim', requireAuth, (req: Request, res: Response) => {
  const taskId = Number.parseInt(String(req.params.id), 10);
  if (!Number.isFinite(taskId)) {
    res.status(400).json({ error: 'معرف المهمة غير صالح.' });
    return;
  }

  const task = db.prepare('SELECT * FROM tasks WHERE id = ? AND is_active = 1').get(taskId) as
    | {
        id: number;
        title: string;
        task_code: string;
        reward_coins: number;
        reward_spins: number;
      }
    | undefined;

  if (!task) {
    res.status(404).json({ error: 'المهمة غير متاحة.' });
    return;
  }

  const user = req.auth!.user;
  if (task.task_code === 'join_draw') {
    const ok = db.prepare('SELECT 1 FROM daily_draw_entries WHERE user_id = ? LIMIT 1').get(user.id);
    if (!ok) {
      res.status(400).json({ error: 'يرجى المشاركة في قرعة اليوم أولاً لإتمام هذه المهمة.' });
      return;
    }
  } else if (task.task_code === 'play_lotto') {
    const ok = db.prepare('SELECT 1 FROM lotto_tickets WHERE user_id = ? LIMIT 1').get(user.id);
    if (!ok) {
      res.status(400).json({ error: 'يرجى تقديم تذكرة في لوتو قيصر أولاً لإتمام هذه المهمة.' });
      return;
    }
  } else if (task.task_code === 'join_contest') {
    const ok = db.prepare('SELECT 1 FROM contest_entries WHERE user_id = ? LIMIT 1').get(user.id);
    if (!ok) {
      res.status(400).json({ error: 'يرجى الانضمام لإحدى المسابقات النشطة أولاً لإتمام هذه المهمة.' });
      return;
    }
  }

  try {
    const updatedUser = db.transaction(() => {
      db.prepare('INSERT INTO task_claims (task_id, user_id) VALUES (?, ?)').run(taskId, user.id);

      db.prepare(
        'UPDATE users SET mayar_coins = mayar_coins + ?, free_spins = free_spins + ? WHERE id = ?'
      ).run(task.reward_coins, task.reward_spins, user.id);

      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as UserRow;
      db.prepare(
        `INSERT INTO transactions (user_id, type, amount, spins_delta, balance_after, description, reference_type, reference_id)
         VALUES (?, 'task', ?, ?, ?, ?, 'task', ?)`
      ).run(
        user.id,
        task.reward_coins,
        task.reward_spins,
        updated.mayar_coins,
        `مكافأة إنجاز مهمة: ${task.title}`,
        task.id
      );

      return updated;
    })();

    res.json({
      user: sanitizeUser(updatedUser),
      message: `تم إتمام المهمة ومنحك ${task.reward_coins} مايار كوينز و${task.reward_spins} فرص.`,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      res.status(409).json({ error: 'تم استلام مكافأة هذه المهمة مسبقاً.' });
      return;
    }
    throw err;
  }
});

// ============================================================================
// GAMES: ROYAL CAESAR WHEEL
// ============================================================================

apiRouter.get('/games/wheel', (req: Request, res: Response) => {
  const segments = db
    .prepare('SELECT * FROM wheel_segments WHERE is_active = 1 ORDER BY sort_order ASC, id ASC')
    .all();

  const recentSpins = req.auth
    ? db
        .prepare('SELECT * FROM wheel_spins WHERE user_id = ? ORDER BY id DESC LIMIT 15')
        .all(req.auth.user.id)
    : [];

  const spinCostCoins = Math.max(1, getSettingInt('spin_cost_coins', 50));

  res.json({ segments, recentSpins, spinCostCoins });
});

function isAllowedWheelStopSegment(seg: {
  label: string;
  coin_reward: number;
  spins_reward: number;
}): boolean {
  return (
    seg.coin_reward > 0 ||
    seg.spins_reward > 0 ||
    /حظ\s*أوفر/i.test(seg.label) ||
    /(تكرار|كرر)/i.test(seg.label)
  );
}

function isMotorcycleWheelSegment(seg: { label: string }): boolean {
  return /موتور|متور|دراجة\s*نارية/i.test(seg.label);
}

function isScreenWheelSegment(seg: { label: string }): boolean {
  return /شاشة|شاشه|تلفاز|تلفزيون/i.test(seg.label);
}

function isLaptopWheelSegment(seg: { label: string }): boolean {
  return /لابتوب|لاب\s*توب|حاسوب|كمبيوتر/i.test(seg.label);
}

function isPhoneWheelSegment(seg: { label: string }): boolean {
  return /هاتف|شاومي|موبايل|جوال|xiaomi/i.test(seg.label);
}

function isDollarWheelSegment(seg: { label: string }): boolean {
  return /دولار|\$|usd/i.test(seg.label);
}

interface CustomWheelMode {
  id: string;
  name: string;
  segmentIds: number[];
}

function getCustomWheelModes(): CustomWheelMode[] {
  const raw = getSetting('wheel_custom_modes_v1', '[]');
  const parsed = safeParseJson<unknown>(raw, []);
  if (!Array.isArray(parsed)) return [];
  const modes: CustomWheelMode[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const id = typeof rec.id === 'string' ? rec.id.trim() : '';
    const name = typeof rec.name === 'string' ? rec.name.trim() : '';
    const segIds = Array.isArray(rec.segmentIds)
      ? Array.from(
          new Set(
            rec.segmentIds
              .map((v) => Number.parseInt(String(v), 10))
              .filter((n) => Number.isFinite(n) && n > 0)
          )
        )
      : [];
    if (/^[a-zA-Z0-9_-]{2,48}$/.test(id) && name && segIds.length > 0) {
      modes.push({ id, name, segmentIds: segIds });
    }
  }
  return modes;
}

function saveCustomWheelModes(modes: CustomWheelMode[]): void {
  db.prepare(
    "INSERT OR REPLACE INTO app_settings (key, value, label, updated_at) VALUES ('wheel_custom_modes_v1', ?, 'أوضاع التوقف المخصصة لعجلة قيصر', datetime('now'))"
  ).run(JSON.stringify(modes));
}

apiRouter.post('/games/wheel/spin', requireAuth, gameLimiter, (req: Request, res: Response) => {
  const user = req.auth!.user;

  const outcome = db.transaction(() => {
    const consumeSpin = db
      .prepare('UPDATE users SET free_spins = free_spins - 1 WHERE id = ? AND free_spins >= 1')
      .run(user.id);

    if (consumeSpin.changes === 0) {
      return { error: 'لا توجد فرص مجانية متاحة حالياً. يمكنك كسب الفرص من الدخول اليومي والمهام.' };
    }

    const segments = db
      .prepare('SELECT * FROM wheel_segments WHERE is_active = 1 ORDER BY sort_order ASC, id ASC')
      .all() as Array<{
      id: number;
      label: string;
      coin_reward: number;
      spins_reward: number;
      weight: number;
      color: string;
    }>;

    if (segments.length === 0) {
      throw new Error('لا توجد جوائز مفعلة في العجلة حالياً.');
    }

    const allowedSegments = segments.filter(isAllowedWheelStopSegment);
    const safePool = allowedSegments.length > 0 ? allowedSegments : segments;

    const forcedMode = getSetting('wheel_forced_segment_id', 'safe_pool').trim();
    let chosenIndex = -1;

    if (forcedMode === 'better_luck') {
      chosenIndex = segments.findIndex((s) => /حظ\s*أوفر/i.test(s.label));
    } else if (forcedMode === 'motorcycle') {
      chosenIndex = segments.findIndex((s) => isMotorcycleWheelSegment(s));
    } else if (forcedMode === 'screen') {
      chosenIndex = segments.findIndex((s) => isScreenWheelSegment(s));
    } else if (forcedMode === 'laptop') {
      chosenIndex = segments.findIndex((s) => isLaptopWheelSegment(s));
    } else if (forcedMode === 'phone') {
      chosenIndex = segments.findIndex((s) => isPhoneWheelSegment(s));
    } else if (forcedMode === 'dollar') {
      chosenIndex = segments.findIndex((s) => isDollarWheelSegment(s));
    } else if (forcedMode.startsWith('custom:')) {
      const modeId = forcedMode.slice('custom:'.length).trim();
      const customMode = getCustomWheelModes().find((m) => m.id === modeId);
      if (customMode) {
        const customPool = segments.filter((s) => customMode.segmentIds.includes(s.id));
        if (customPool.length > 0) {
          const totalWeight = customPool.reduce((sum, s) => sum + Math.max(1, s.weight), 0);
          let roll = crypto.randomInt(0, totalWeight);
          let picked = customPool[0];
          for (let i = 0; i < customPool.length; i++) {
            roll -= Math.max(1, customPool[i].weight);
            if (roll < 0) {
              picked = customPool[i];
              break;
            }
          }
          chosenIndex = segments.findIndex((s) => s.id === picked.id);
        }
      }
    } else if (/^\d+$/.test(forcedMode)) {
      const targetId = Number.parseInt(forcedMode, 10);
      const targetIdx = segments.findIndex((s) => s.id === targetId);
      if (targetIdx >= 0) {
        chosenIndex = targetIdx;
      }
    }

    if (chosenIndex < 0) {
      const totalWeight = safePool.reduce((sum, s) => sum + Math.max(1, s.weight), 0);
      let roll = crypto.randomInt(0, totalWeight);
      let picked = safePool[0];
      for (let i = 0; i < safePool.length; i++) {
        roll -= Math.max(1, safePool[i].weight);
        if (roll < 0) {
          picked = safePool[i];
          break;
        }
      }
      chosenIndex = Math.max(
        0,
        segments.findIndex((s) => s.id === picked.id)
      );
    }

    const chosen = segments[chosenIndex];
    db.prepare(
      'UPDATE users SET mayar_coins = mayar_coins + ?, free_spins = free_spins + ? WHERE id = ?'
    ).run(chosen.coin_reward, chosen.spins_reward, user.id);

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as UserRow;

    db.prepare(
      `INSERT INTO wheel_spins (user_id, segment_id, segment_label, coins_won, spins_won)
       VALUES (?, ?, ?, ?, ?)`
    ).run(user.id, chosen.id, chosen.label, chosen.coin_reward, chosen.spins_reward);

    db.prepare(
      `INSERT INTO transactions (user_id, type, amount, spins_delta, balance_after, description, reference_type, reference_id)
       VALUES (?, 'wheel_win', ?, ?, ?, ?, 'wheel_segment', ?)`
    ).run(
      user.id,
      chosen.coin_reward,
      chosen.spins_reward - 1,
      updated.mayar_coins,
      `نتيجة عجلة قيصر: ${chosen.label}`,
      chosen.id
    );

    const isBetterLuck = /حظ\s*أوفر/i.test(chosen.label);
    if (chosen.coin_reward === 0 && chosen.spins_reward === 0 && !isBetterLuck) {
      db.prepare(
        `INSERT INTO winners (source_type, source_id, source_title, user_id, username, prize_title, coins_awarded)
         VALUES ('wheel', ?, 'عجلة قيصر الأفقية', ?, ?, ?, 0)`
      ).run(chosen.id, user.id, user.username, chosen.label);
    }

    logAudit({
      actorUserId: user.id,
      actorUsername: user.username,
      action: 'WHEEL_SPIN',
      targetType: 'wheel_segment',
      targetId: chosen.id,
      details: `دوران عجلة قيصر -> ${chosen.label} (${chosen.coin_reward} كوينز، ${chosen.spins_reward} فرص)`,
    });

    return {
      segmentIndex: chosenIndex,
      segment: chosen,
      user: sanitizeUser(updated),
    };
  })();

  if ('error' in outcome) {
    res.status(400).json({ error: outcome.error });
    return;
  }

  res.json(outcome);
});

// ============================================================================
// GAMES: DAILY DRAW & ADDITIONAL DRAW
// ============================================================================

apiRouter.get('/games/draws', (req: Request, res: Response) => {
  const userId = req.auth?.user.id ?? null;
  const draws = db
    .prepare(
      `SELECT d.*,
              (SELECT COUNT(*) FROM daily_draw_entries e WHERE e.draw_id = d.id) as entry_count
       FROM daily_draws d ORDER BY CASE WHEN d.status = 'open' THEN 0 ELSE 1 END, d.id DESC LIMIT 30`
    )
    .all() as Array<{
    id: number;
    title: string;
    draw_type: string;
    rules: string;
    prize_title: string;
    prize_coins: number;
    draw_date: string;
    status: string;
    winner_user_id: number | null;
    winner_username: string | null;
    draw_seed_hash: string | null;
    completed_at: string | null;
    entry_count: number;
  }>;

  const enteredSet = new Set<number>();
  if (userId) {
    const entries = db
      .prepare('SELECT draw_id FROM daily_draw_entries WHERE user_id = ?')
      .all(userId) as Array<{ draw_id: number }>;
    for (const e of entries) enteredSet.add(e.draw_id);
  }

  res.json({
    additionalDrawNotice: getSetting(
      'additional_draw_notice',
      'قد يتم إجراء سحب إضافي عند توفر شروط المشاركة المعلنة، ويُعلن عن نتيجته بشكل مستقل'
    ),
    draws: draws.map((d) => ({
      ...d,
      hasEntered: enteredSet.has(d.id),
    })),
  });
});

apiRouter.post('/games/draws/:id/enter', requireAuth, (req: Request, res: Response) => {
  const drawId = Number.parseInt(String(req.params.id), 10);
  if (!Number.isFinite(drawId)) {
    res.status(400).json({ error: 'معرف السحب غير صالح.' });
    return;
  }

  const draw = db.prepare('SELECT * FROM daily_draws WHERE id = ?').get(drawId) as
    | { id: number; title: string; status: string }
    | undefined;
  if (!draw) {
    res.status(404).json({ error: 'السحب غير موجود.' });
    return;
  }
  if (draw.status !== 'open') {
    res.status(400).json({ error: 'هذا السحب مغلق أو مكتمل بالفعل.' });
    return;
  }

  const user = req.auth!.user;
  try {
    db.prepare('INSERT INTO daily_draw_entries (draw_id, user_id) VALUES (?, ?)').run(drawId, user.id);
    logAudit({
      actorUserId: user.id,
      actorUsername: user.username,
      action: 'DAILY_DRAW_ENTER',
      targetType: 'daily_draw',
      targetId: drawId,
      details: `تسجيل مشاركة مجانية في: ${draw.title}`,
    });
    res.json({ ok: true, message: 'تم تسجيل مشاركتك المجانية في القرعة بنجاح.' });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      res.status(409).json({ error: 'أنت مسجل بالفعل في هذه القرعة.' });
      return;
    }
    throw err;
  }
});

// ============================================================================
// GAMES: CAESAR LOTTO
// ============================================================================

apiRouter.get('/games/lotto', (req: Request, res: Response) => {
  const userId = req.auth?.user.id ?? null;
  const rounds = db
    .prepare(
      `SELECT r.id, r.round_number, r.title, r.max_number, r.pick_count, r.jackpot_description,
              r.match6_coins, r.match5_coins, r.match4_coins, r.match3_coins,
              r.winning_numbers, r.status, r.draw_date, r.completed_at, r.created_at,
              (SELECT COUNT(*) FROM lotto_tickets t WHERE t.round_id = r.id) as ticket_count
       FROM lotto_rounds r ORDER BY CASE WHEN r.status = 'open' THEN 0 ELSE 1 END, r.round_number DESC LIMIT 20`
    )
    .all() as Array<{
    id: number;
    round_number: number;
    title: string;
    max_number: number;
    pick_count: number;
    jackpot_description: string;
    match6_coins: number;
    match5_coins: number;
    match4_coins: number;
    match3_coins: number;
    winning_numbers: string | null;
    status: string;
    draw_date: string | null;
    completed_at: string | null;
    ticket_count: number;
  }>;

  const userTickets = new Map<number, { numbers: number[]; matched_count: number; coins_won: number }>();
  if (userId) {
    const tRows = db
      .prepare('SELECT round_id, numbers, matched_count, coins_won FROM lotto_tickets WHERE user_id = ?')
      .all(userId) as Array<{ round_id: number; numbers: string; matched_count: number; coins_won: number }>;
    for (const t of tRows) {
      userTickets.set(t.round_id, {
        numbers: safeParseJson<number[]>(t.numbers, []),
        matched_count: t.matched_count,
        coins_won: t.coins_won,
      });
    }
  }

  const lottoWinners = db
    .prepare(
      `SELECT id, source_id, source_title, username, prize_title, coins_awarded, created_at
       FROM winners WHERE source_type = 'lotto' ORDER BY id DESC LIMIT 20`
    )
    .all();

  res.json({
    rounds: rounds.map((r) => ({
      ...r,
      winningNumbers: r.winning_numbers ? safeParseJson<number[] | null>(r.winning_numbers, null) : null,
      myTicket: userTickets.get(r.id) ?? null,
    })),
    lottoWinners,
  });
});

apiRouter.post('/games/lotto/:id/ticket', requireAuth, (req: Request, res: Response) => {
  const roundId = Number.parseInt(String(req.params.id), 10);
  if (!Number.isFinite(roundId)) {
    res.status(400).json({ error: 'معرف جولة اللوتو غير صالح.' });
    return;
  }

  const round = db.prepare('SELECT * FROM lotto_rounds WHERE id = ?').get(roundId) as
    | { id: number; title: string; max_number: number; pick_count: number; status: string }
    | undefined;
  if (!round) {
    res.status(404).json({ error: 'جولة اللوتو غير موجودة.' });
    return;
  }
  if (round.status !== 'open') {
    res.status(400).json({ error: 'تم إغلاق هذه الجولة ولا يمكن تسجيل تذاكر جديدة.' });
    return;
  }

  const rawNumbers = req.body?.numbers;
  if (!Array.isArray(rawNumbers) || rawNumbers.length !== round.pick_count) {
    res.status(400).json({ error: `يجب اختيار ${round.pick_count} أرقام بالضبط.` });
    return;
  }

  const parsed = rawNumbers.map((n) => Number(n));
  const unique = new Set<number>();
  for (const n of parsed) {
    if (!Number.isInteger(n) || n < 1 || n > round.max_number) {
      res.status(400).json({ error: `كل رقم يجب أن يكون صحيحاً بين 1 و ${round.max_number}.` });
      return;
    }
    unique.add(n);
  }
  if (unique.size !== round.pick_count) {
    res.status(400).json({ error: 'يجب أن تكون جميع الأرقام المختارة غير مكررة.' });
    return;
  }

  const sorted = Array.from(unique).sort((a, b) => a - b);
  const user = req.auth!.user;

  try {
    db.prepare('INSERT INTO lotto_tickets (round_id, user_id, numbers) VALUES (?, ?, ?)').run(
      roundId,
      user.id,
      JSON.stringify(sorted)
    );
    logAudit({
      actorUserId: user.id,
      actorUsername: user.username,
      action: 'LOTTO_TICKET',
      targetType: 'lotto_round',
      targetId: roundId,
      details: `تسجيل تذكرة لوتو مجانية بالأرقام: ${sorted.join(', ')}`,
    });
    res.status(201).json({ ok: true, numbers: sorted, message: 'تم تسجيل تذكرتك المجانية في لوتو قيصر بنجاح.' });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      res.status(409).json({ error: 'لديك تذكرة مسجلة بالفعل في هذه الجولة.' });
      return;
    }
    throw err;
  }
});

// ============================================================================
// CONTESTS
// ============================================================================

function parseContestQuestions(raw: unknown): GeneratedContestQuestion[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as GeneratedContestQuestion[]) : [];
  } catch {
    return [];
  }
}

function normalizeAnswerText(val: string): string {
  return val
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase();
}

apiRouter.get('/contests', (req: Request, res: Response) => {
  const userId = req.auth?.user.id ?? null;
  const contests = db
    .prepare(
      `SELECT c.*,
              (SELECT COUNT(*) FROM contest_entries e WHERE e.contest_id = c.id) as participant_count
       FROM contests c ORDER BY CASE WHEN c.status = 'active' THEN 0 ELSE 1 END, c.id DESC`
    )
    .all() as Array<{
    id: number;
    title: string;
    description: string;
    start_date: string;
    end_date: string;
    prize_description: string;
    prize_coins: number;
    entry_reward_coins: number;
    status: string;
    questions_json: string;
    winner_user_id: number | null;
    winner_username: string | null;
    result_notes: string | null;
    participant_count: number;
    created_at: string;
  }>;

  const entryMap = new Map<number, { answers: Record<string, string>; autoScore: number; totalGradable: number }>();
  if (userId) {
    const entries = db
      .prepare('SELECT contest_id, answers_json, auto_score, total_gradable FROM contest_entries WHERE user_id = ?')
      .all(userId) as Array<{
      contest_id: number;
      answers_json: string;
      auto_score: number;
      total_gradable: number;
    }>;
    for (const e of entries) {
      let answers: Record<string, string> = {};
      try {
        answers = JSON.parse(e.answers_json || '{}');
      } catch {
        answers = {};
      }
      entryMap.set(e.contest_id, {
        answers,
        autoScore: e.auto_score ?? 0,
        totalGradable: e.total_gradable ?? 0,
      });
    }
  }

  res.json({
    contests: contests.map((c) => {
      const parsedQuestions = parseContestQuestions(c.questions_json);
      const safeQuestions = parsedQuestions.map((q) =>
        c.status === 'closed'
          ? q
          : {
              id: q.id,
              questionText: q.questionText,
              questionType: q.questionType,
              difficulty: q.difficulty,
              options: q.options,
            }
      );
      return {
        ...c,
        questions: safeQuestions,
        hasJoined: entryMap.has(c.id),
        myEntry: entryMap.get(c.id) ?? null,
      };
    }),
  });
});

apiRouter.post('/contests/:id/join', requireAuth, (req: Request, res: Response) => {
  const contestId = Number.parseInt(String(req.params.id), 10);
  if (!Number.isFinite(contestId)) {
    res.status(400).json({ error: 'معرف المسابقة غير صالح.' });
    return;
  }

  const contest = db.prepare('SELECT * FROM contests WHERE id = ?').get(contestId) as
    | {
        id: number;
        title: string;
        status: string;
        entry_reward_coins: number;
        questions_json: string;
      }
    | undefined;

  if (!contest) {
    res.status(404).json({ error: 'المسابقة غير موجودة.' });
    return;
  }
  if (contest.status !== 'active') {
    res.status(400).json({ error: 'تم إغلاق هذه المسابقة.' });
    return;
  }

  const questions = parseContestQuestions(contest.questions_json);
  const rawAnswers = req.body?.answers;
  const cleanAnswers: Record<string, string> = {};
  let autoScore = 0;
  const totalGradable = questions.length;

  if (questions.length > 0) {
    if (!rawAnswers || typeof rawAnswers !== 'object') {
      res.status(400).json({ error: 'يرجى الإجابة على جميع أسئلة المسابقة قبل إرسال المشاركة.' });
      return;
    }
    const answerObj = rawAnswers as Record<string, unknown>;
    for (const q of questions) {
      const val = typeof answerObj[q.id] === 'string' ? answerObj[q.id] as string : '';
      const trimmed = val.trim();
      if (!trimmed) {
        res.status(400).json({ error: 'يرجى الإجابة على جميع أسئلة المسابقة قبل إرسال المشاركة.' });
        return;
      }
      cleanAnswers[q.id] = trimmed.slice(0, 300);
      if (q.correctAnswer && normalizeAnswerText(trimmed) === normalizeAnswerText(q.correctAnswer)) {
        autoScore += 1;
      }
    }
  }

  const submissionNote = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 500) : '';
  const user = req.auth!.user;

  try {
    const updatedUser = db.transaction(() => {
      db.prepare(
        'INSERT INTO contest_entries (contest_id, user_id, submission_note, answers_json, auto_score, total_gradable) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(contestId, user.id, submissionNote, JSON.stringify(cleanAnswers), autoScore, totalGradable);

      if (contest.entry_reward_coins > 0) {
        db.prepare('UPDATE users SET mayar_coins = mayar_coins + ? WHERE id = ?').run(
          contest.entry_reward_coins,
          user.id
        );
      }

      const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as UserRow;

      if (contest.entry_reward_coins > 0) {
        db.prepare(
          `INSERT INTO transactions (user_id, type, amount, spins_delta, balance_after, description, reference_type, reference_id)
           VALUES (?, 'contest_entry', ?, 0, ?, ?, 'contest', ?)`
        ).run(
          user.id,
          contest.entry_reward_coins,
          updated.mayar_coins,
          `مكافأة المشاركة في مسابقة: ${contest.title}`,
          contest.id
        );
      }

      logAudit({
        actorUserId: user.id,
        actorUsername: user.username,
        action: 'CONTEST_JOIN',
        targetType: 'contest',
        targetId: contest.id,
        details: `مشاركة في مسابقة "${contest.title}" (+${contest.entry_reward_coins} كوينز)`,
      });

      return updated;
    })();

    res.status(201).json({
      user: sanitizeUser(updatedUser),
      coinsAwarded: contest.entry_reward_coins,
      message: `تم تسجيل مشاركتك في المسابقة ومنحك ${contest.entry_reward_coins} مايار كوينز.`,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      res.status(409).json({ error: 'أنت مشارك في هذه المسابقة بالفعل.' });
      return;
    }
    throw err;
  }
});

// ============================================================================
// ADMIN BOOTSTRAP & ELEVATION
// ============================================================================

apiRouter.get('/admin/bootstrap-status', (_req: Request, res: Response) => {
  const adminCount = (db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'admin'").get() as { c: number }).c;
  const envPasscodeConfigured = getEnvAdminPasscode().length > 0;
  const needsBootstrap = !envPasscodeConfigured && adminCount === 0;
  res.json({
    needsBootstrap,
    envPasscodeConfigured,
    hasAdminUser: adminCount > 0,
  });
});

apiRouter.post('/admin/bootstrap', authLimiter, (req: Request, res: Response) => {
  if (getEnvAdminPasscode().length > 0) {
    res.status(403).json({ error: 'تم تكوين رمز الإدارة عبر متغيرات البيئة، الإعداد الأولي مغلق.' });
    return;
  }

  const { fullName, username, phone, password } = req.body ?? {};
  const rawName = typeof fullName === 'string' ? fullName : typeof username === 'string' ? username : '';
  const nameCheck = isValidTripleName(rawName);
  if (!nameCheck.valid) {
    res.status(400).json({ error: nameCheck.error || 'يرجى إدخال الاسم الثلاثي للمدير.' });
    return;
  }
  if (typeof phone !== 'string' || !isValidPhone(normalizePhone(phone))) {
    res.status(400).json({ error: 'رقم هاتف المدير غير صالح.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 8) {
    res.status(400).json({ error: 'كلمة مرور المدير يجب أن لا تقل عن 8 أحرف.' });
    return;
  }

  const cleanUsername = nameCheck.cleaned;
  const cleanPhone = normalizePhone(phone);

  const outcome = db.transaction(() => {
    const adminCount = (db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'admin'").get() as { c: number }).c;
    if (adminCount > 0) {
      return { status: 403 as const, error: 'تم إعداد حساب الإدارة مسبقاً ولا يمكن تكرار هذه العملية.' };
    }

    const conflict = db
      .prepare('SELECT id FROM users WHERE username = ? OR phone = ?')
      .get(cleanUsername, cleanPhone);
    if (conflict) {
      return { status: 409 as const, error: 'اسم المستخدم أو رقم الهاتف مسجل مسبقاً في المنصة.' };
    }

    const info = db
      .prepare(
        `INSERT INTO users (username, full_name, phone, phone_verified, password_hash, role, mayar_coins, free_spins, referral_code)
         VALUES (?, ?, ?, 1, ?, 'admin', 0, 0, ?)`
      )
      .run(cleanUsername, cleanUsername, cleanPhone, hashPassword(password), generateUniqueReferralCode());

    const adminId = Number(info.lastInsertRowid);
    logAudit({
      actorUserId: adminId,
      actorUsername: cleanUsername,
      action: 'ADMIN_BOOTSTRAP',
      targetType: 'user',
      targetId: adminId,
      details: 'إعداد وتعيين حساب المدير الأول للمنصة',
    });

    return {
      status: 201 as const,
      user: db.prepare('SELECT * FROM users WHERE id = ?').get(adminId) as UserRow,
    };
  })();

  if (outcome.status !== 201) {
    res.status(outcome.status).json({ error: outcome.error });
    return;
  }

  const token = createSession(outcome.user.id, true);
  setSessionCookie(req, res, token);
  res.status(201).json({
    token,
    user: sanitizeUser(outcome.user),
    isAdminElevated: true,
  });
});

apiRouter.post('/admin/passcode-login', authLimiter, requireAuth, (req: Request, res: Response) => {
  const { passcode } = req.body ?? {};
  if (typeof passcode !== 'string' || !verifyAdminPasscode(passcode)) {
    res.status(403).json({ error: 'رمز الوصول الإداري غير صحيح أو غير مضبوط.' });
    return;
  }

  db.prepare('UPDATE sessions SET is_admin_elevated = 1 WHERE token_hash = ?').run(req.auth!.tokenHash);
  logAudit({
    actorUserId: req.auth!.user.id,
    actorUsername: req.auth!.user.username,
    action: 'ADMIN_PASSCODE_ELEVATION',
    targetType: 'session',
    targetId: req.auth!.user.id,
    details: 'تفعيل صلاحيات الإدارة للجلسة عبر رمز الإدارة السري',
  });

  res.json({ ok: true, isAdminElevated: true });
});

// ============================================================================
// PROTECTED ADMIN MANAGEMENT ROUTES
// ============================================================================

apiRouter.get('/admin/dashboard', requireAdmin, (_req: Request, res: Response) => {
  const stats = {
    totalPlayers: (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c,
    activePlayers: (db.prepare('SELECT COUNT(*) as c FROM users WHERE is_active = 1').get() as { c: number }).c,
    totalCoins: (db.prepare('SELECT COALESCE(SUM(mayar_coins), 0) as s FROM users').get() as { s: number }).s,
    totalFreeSpins: (db.prepare('SELECT COALESCE(SUM(free_spins), 0) as s FROM users').get() as { s: number }).s,
    totalWheelSpins: (db.prepare('SELECT COUNT(*) as c FROM wheel_spins').get() as { c: number }).c,
    totalDrawEntries: (db.prepare('SELECT COUNT(*) as c FROM daily_draw_entries').get() as { c: number }).c,
    totalLottoTickets: (db.prepare('SELECT COUNT(*) as c FROM lotto_tickets').get() as { c: number }).c,
    totalContests: (db.prepare('SELECT COUNT(*) as c FROM contests').get() as { c: number }).c,
    totalWinners: (db.prepare('SELECT COUNT(*) as c FROM winners').get() as { c: number }).c,
    totalReferrals: (db.prepare('SELECT COUNT(*) as c FROM referrals').get() as { c: number }).c,
  };

  const players = db
    .prepare(
      `SELECT id, username, full_name, phone, role, admin_title, admin_permissions, mayar_coins, free_spins, is_active, last_daily_claim, created_at
       FROM users ORDER BY id DESC`
    )
    .all();

  const wheelSegments = db
    .prepare('SELECT * FROM wheel_segments ORDER BY sort_order ASC, id ASC')
    .all();

  const draws = db
    .prepare(
      `SELECT d.*,
              (SELECT COUNT(*) FROM daily_draw_entries e WHERE e.draw_id = d.id) as entry_count
       FROM daily_draws d ORDER BY d.id DESC`
    )
    .all();

  const lottoRoundsRaw = db
    .prepare(
      `SELECT r.*,
              (SELECT COUNT(*) FROM lotto_tickets t WHERE t.round_id = r.id) as ticket_count
       FROM lotto_rounds r ORDER BY r.round_number DESC`
    )
    .all() as Array<{ preset_winning_numbers?: string | null } & Record<string, unknown>>;

  const lottoRounds = lottoRoundsRaw.map((r) => ({
    ...r,
    presetWinningNumbers: r.preset_winning_numbers
      ? safeParseJson<number[] | null>(r.preset_winning_numbers, null)
      : null,
  }));

  const contests = db
    .prepare(
      `SELECT c.*,
              (SELECT COUNT(*) FROM contest_entries e WHERE e.contest_id = c.id) as participant_count
       FROM contests c ORDER BY c.id DESC`
    )
    .all() as Array<{ id: number } & Record<string, unknown>>;

  const contestParticipants = db
    .prepare(
      `SELECT e.contest_id, e.user_id, u.username, e.submission_note, e.answers_json, e.auto_score, e.total_gradable, e.created_at
       FROM contest_entries e
       JOIN users u ON u.id = e.user_id
       ORDER BY e.auto_score DESC, e.id DESC`
    )
    .all() as Array<{
    contest_id: number;
    user_id: number;
    username: string;
    submission_note: string;
    answers_json: string;
    auto_score: number;
    total_gradable: number;
    created_at: string;
  }>;

  const participantsByContest = new Map<
    number,
    Array<{
      contest_id: number;
      user_id: number;
      username: string;
      submission_note: string;
      answers: Record<string, string>;
      auto_score: number;
      total_gradable: number;
      created_at: string;
    }>
  >();
  for (const p of contestParticipants) {
    const arr = participantsByContest.get(p.contest_id) ?? [];
    let answers: Record<string, string> = {};
    try {
      answers = JSON.parse(p.answers_json || '{}');
    } catch {
      answers = {};
    }
    arr.push({
      contest_id: p.contest_id,
      user_id: p.user_id,
      username: p.username,
      submission_note: p.submission_note,
      answers,
      auto_score: p.auto_score ?? 0,
      total_gradable: p.total_gradable ?? 0,
      created_at: p.created_at,
    });
    participantsByContest.set(p.contest_id, arr);
  }

  const prizes = db.prepare('SELECT * FROM prizes WHERE is_active = 1 ORDER BY id DESC').all();
  const surveys = db.prepare('SELECT * FROM surveys ORDER BY id DESC').all();
  const tasks = db.prepare('SELECT * FROM tasks ORDER BY id DESC').all();
  const settings = db.prepare('SELECT * FROM app_settings ORDER BY key ASC').all();
  const auditLogs = db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 120').all();
  const winners = db.prepare('SELECT * FROM winners ORDER BY id DESC LIMIT 80').all();
  const shamCashRequests = db
    .prepare(
      `SELECT r.*, u.username, u.full_name, u.phone
       FROM sham_cash_requests r
       JOIN users u ON u.id = r.user_id
       ORDER BY CASE WHEN r.status = 'pending' THEN 0 ELSE 1 END, r.id DESC
       LIMIT 100`
    )
    .all();

  const recentReferrals = db
    .prepare(
      `SELECT r.id,
              r.referral_code,
              r.referrer_coins_awarded,
              r.referrer_spins_awarded,
              r.referred_coins_awarded,
              r.created_at,
              ref_u.username AS referrer_username,
              new_u.username AS referred_username
       FROM referrals r
       JOIN users ref_u ON ref_u.id = r.referrer_user_id
       JOIN users new_u ON new_u.id = r.referred_user_id
       ORDER BY r.id DESC
       LIMIT 60`
    )
    .all();

  const wheelControlMode = getSetting('wheel_forced_segment_id', 'safe_pool');
  const wheelCustomModes = getCustomWheelModes();
  const promoCodes = db.prepare('SELECT * FROM promo_codes ORDER BY id DESC').all();
  const tvChannels = db
    .prepare('SELECT * FROM tv_channels ORDER BY is_featured DESC, sort_order ASC, id DESC')
    .all();
  ensureVodSeeded();
  const vodTitles = db
    .prepare('SELECT id, title_ar, kind, origin, origin_label, genre_label, year, quality, stream_url FROM vod_titles WHERE is_active = 1 ORDER BY id DESC LIMIT 120')
    .all();

  res.json({
    stats,
    players,
    wheelSegments,
    wheelControlMode,
    wheelCustomModes,
    draws,
    lottoRounds,
    contests: contests.map((c) => ({
      ...c,
      questions: parseContestQuestions(c.questions_json),
      participants: participantsByContest.get(c.id) ?? [],
    })),
    prizes,
    surveys,
    tasks,
    promoCodes,
    tvChannels,
    vodTitles,
    settings,
    auditLogs,
    winners,
    shamCashRequests,
    recentReferrals,
  });
});

apiRouter.post('/admin/sham-cash/:id/review', requireAdmin, (req: Request, res: Response) => {
  const reqId = Number.parseInt(String(req.params.id), 10);
  const decision = req.body?.decision === 'approved' ? 'approved' : req.body?.decision === 'rejected' ? 'rejected' : null;
  const adminNote = typeof req.body?.adminNote === 'string' ? req.body.adminNote.trim() : '';
  const overrideCoinsRaw = req.body?.overrideCoins !== undefined ? Number(req.body.overrideCoins) : NaN;
  const actor = req.auth!.user;

  if (!Number.isFinite(reqId) || !decision) {
    res.status(400).json({ error: 'طلب المراجعة أو القرار غير صالح.' });
    return;
  }

  const outcome = db.transaction(() => {
    const row = db
      .prepare('SELECT * FROM sham_cash_requests WHERE id = ?')
      .get(reqId) as
      | {
          id: number;
          user_id: number;
          request_type: 'buy_coins' | 'withdraw_prize';
          sham_cash_account: string;
          amount_money: number;
          coins_amount: number;
          transfer_reference: string;
          status: string;
        }
      | undefined;

    if (!row) return { status: 404, error: 'الطلب غير موجود.' };
    if (row.status !== 'pending') return { status: 409, error: 'تمت معالجة هذا الطلب مسبقاً.' };

    const target = db.prepare('SELECT * FROM users WHERE id = ?').get(row.user_id) as UserRow | undefined;
    if (!target) return { status: 404, error: 'حساب اللاعب غير موجود.' };

    const config = getShamCashConfig();

    if (row.request_type === 'buy_coins') {
      const grantedCoins =
        decision === 'approved' && Number.isSafeInteger(overrideCoinsRaw) && overrideCoinsRaw > 0
          ? overrideCoinsRaw
          : row.coins_amount;

      if (decision === 'approved') {
        db.prepare('UPDATE users SET mayar_coins = mayar_coins + ? WHERE id = ?').run(grantedCoins, target.id);
        const updated = db.prepare('SELECT mayar_coins FROM users WHERE id = ?').get(target.id) as {
          mayar_coins: number;
        };
        db.prepare(
          `INSERT INTO transactions
            (user_id, type, amount, spins_delta, balance_after, description, reference_type, reference_id, created_by)
           VALUES (?, 'sham_cash_purchase', ?, 0, ?, ?, 'sham_cash_request', ?, ?)`
        ).run(
          target.id,
          grantedCoins,
          updated.mayar_coins,
          `شحن مايار كوينز بعد تحويل شام كاش (${row.amount_money} ${config.currencyLabel} · مرجع ${row.transfer_reference})`,
          row.id,
          actor.id
        );
      }

      db.prepare(
        `UPDATE sham_cash_requests
         SET status = ?, coins_amount = ?, admin_note = ?, reviewed_by = ?, reviewed_at = datetime('now')
         WHERE id = ?`
      ).run(
        decision,
        decision === 'approved' ? grantedCoins : row.coins_amount,
        adminNote || (decision === 'approved' ? 'تم التحقق من التحويل ومنح الكوينز' : 'تعذر التحقق من الحوالة'),
        actor.id,
        row.id
      );

      logAudit({
        actorUserId: actor.id,
        actorUsername: actor.username,
        action: decision === 'approved' ? 'SHAM_CASH_BUY_APPROVED' : 'SHAM_CASH_BUY_REJECTED',
        targetType: 'sham_cash_request',
        targetId: row.id,
        details: `${decision === 'approved' ? 'اعتماد شحن' : 'رفض شحن'} ${grantedCoins.toLocaleString('en-US')} كوينز للاعب ${target.username} (${row.amount_money} ${config.currencyLabel})`,
      });
    } else {
      // withdraw_prize
      if (decision === 'rejected') {
        db.prepare('UPDATE users SET mayar_coins = mayar_coins + ? WHERE id = ?').run(row.coins_amount, target.id);
        const updated = db.prepare('SELECT mayar_coins FROM users WHERE id = ?').get(target.id) as {
          mayar_coins: number;
        };
        db.prepare(
          `INSERT INTO transactions
            (user_id, type, amount, spins_delta, balance_after, description, reference_type, reference_id, created_by)
           VALUES (?, 'sham_cash_refund', ?, 0, ?, ?, 'sham_cash_request', ?, ?)`
        ).run(
          target.id,
          row.coins_amount,
          updated.mayar_coins,
          `استرداد كوينز طلب تحويل مالي مرفوض (${adminNote || 'مرفوض من الإدارة'})`,
          row.id,
          actor.id
        );
      }

      db.prepare(
        `UPDATE sham_cash_requests
         SET status = ?, admin_note = ?, reviewed_by = ?, reviewed_at = datetime('now')
         WHERE id = ?`
      ).run(
        decision,
        adminNote || (decision === 'approved' ? 'تم تحويل الجائزة المالية إلى شام كاش' : 'تم رفض الطلب واسترداد الرصيد'),
        actor.id,
        row.id
      );

      logAudit({
        actorUserId: actor.id,
        actorUsername: actor.username,
        action: decision === 'approved' ? 'SHAM_CASH_WITHDRAW_APPROVED' : 'SHAM_CASH_WITHDRAW_REJECTED',
        targetType: 'sham_cash_request',
        targetId: row.id,
        details: `${decision === 'approved' ? 'تم تحويل جائزة مالية' : 'رفض واسترداد'} ${row.amount_money} ${config.currencyLabel} (${row.coins_amount} كوينز) للاعب ${target.username} إلى ${row.sham_cash_account}`,
      });
    }

    return { status: 200 };
  })();

  if ('error' in outcome) {
    res.status(outcome.status).json({ error: outcome.error });
    return;
  }

  res.json({ ok: true });
});

const ALLOWED_ADMIN_SECTIONS = new Set([
  'overview',
  'players',
  'shamcash',
  'games',
  'contests',
  'settings',
  'reports',
]);

function sanitizeAdminPermissions(raw: unknown): string {
  if (raw === 'all' || raw === undefined || raw === null) return 'all';
  if (Array.isArray(raw)) {
    const filtered = raw
      .map((s) => String(s).trim())
      .filter((s) => ALLOWED_ADMIN_SECTIONS.has(s));
    return filtered.length > 0 ? Array.from(new Set(filtered)).join(',') : 'overview,shamcash';
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed || trimmed === 'all') return 'all';
    const filtered = trimmed
      .split(',')
      .map((s) => s.trim())
      .filter((s) => ALLOWED_ADMIN_SECTIONS.has(s));
    return filtered.length > 0 ? Array.from(new Set(filtered)).join(',') : 'overview,shamcash';
  }
  return 'all';
}

function parseSafeArabicInt(raw: unknown, fallback = 0): number {
  if (raw === undefined || raw === null || raw === '') return fallback;
  const normalized = toAsciiDigits(String(raw)).replace(/[,\s]/g, '').trim();
  if (!/^-?\d+$/.test(normalized)) return NaN;
  const n = Number(normalized);
  return Number.isSafeInteger(n) ? n : NaN;
}

apiRouter.post('/admin/coins/direct-recharge', requireAdmin, (req: Request, res: Response) => {
  const targetId = Number.parseInt(String(req.body?.userId ?? ''), 10);
  const coinsAmount = parseSafeArabicInt(req.body?.coinsAmount);
  const spinsAmount = parseSafeArabicInt(req.body?.spinsAmount, 0);
  const paymentAmount = typeof req.body?.paymentAmount === 'string' ? req.body.paymentAmount.trim() : '';
  const paymentMethod =
    typeof req.body?.paymentMethod === 'string' && req.body.paymentMethod.trim()
      ? req.body.paymentMethod.trim()
      : 'بيع وشحن مباشر';
  const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';

  if (!Number.isFinite(targetId)) {
    res.status(400).json({ error: 'يرجى اختيار حساب اللاعب المستفيد من الشحن.' });
    return;
  }
  if (!Number.isSafeInteger(coinsAmount) || coinsAmount <= 0) {
    res.status(400).json({ error: 'يرجى إدخال كمية كوينز صحيحة موجبة لمنحها للمستخدم.' });
    return;
  }
  if (!Number.isSafeInteger(spinsAmount) || spinsAmount < 0) {
    res.status(400).json({ error: 'عدد الفرص المجانية المرافقة غير صالح.' });
    return;
  }

  const actor = req.auth!.user;
  const outcome = db.transaction(() => {
    const target = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId) as UserRow | undefined;
    if (!target) return { status: 404, error: 'اللاعب المحدد غير موجود.' };

    const nextCoins = target.mayar_coins + coinsAmount;
    const nextSpins = target.free_spins + spinsAmount;
    if (!Number.isSafeInteger(nextCoins) || !Number.isSafeInteger(nextSpins)) {
      return { status: 400, error: 'القيمة الإجمالية تتجاوز الحد الحسابي الآمن.' };
    }

    db.prepare('UPDATE users SET mayar_coins = ?, free_spins = ? WHERE id = ?').run(
      nextCoins,
      nextSpins,
      targetId
    );

    const descParts = [
      `شحن وبيع مايار كوينز (${paymentMethod})`,
      paymentAmount ? `المقابل: ${paymentAmount}` : '',
      notes ? `ملاحظة: ${notes}` : '',
    ].filter(Boolean);

    db.prepare(
      `INSERT INTO transactions
        (user_id, type, amount, spins_delta, balance_after, description, reference_type, created_by)
       VALUES (?, 'admin_recharge', ?, ?, ?, ?, 'direct_sale', ?)`
    ).run(targetId, coinsAmount, spinsAmount, nextCoins, descParts.join(' · '), actor.id);

    logAudit({
      actorUserId: actor.id,
      actorUsername: actor.username,
      action: 'ADMIN_DIRECT_COIN_SALE',
      targetType: 'user',
      targetId,
      details: `منح وشحن مفتوح للاعب ${target.username}: +${coinsAmount.toLocaleString('en-US')} كوينز${spinsAmount > 0 ? ` و+${spinsAmount} فرص` : ''} (${paymentMethod}${paymentAmount ? ' - ' + paymentAmount : ''})`,
    });

    return { status: 200, nextCoins, nextSpins, targetUsername: target.username };
  })();

  if ('error' in outcome) {
    res.status(outcome.status).json({ error: outcome.error });
    return;
  }

  res.status(201).json({
    ok: true,
    nextCoins: outcome.nextCoins,
    nextSpins: outcome.nextSpins,
    message: `تم شحن ومنح ${coinsAmount.toLocaleString('en-US')} مايار كوينز لحساب ${outcome.targetUsername} بنجاح.`,
  });
});

apiRouter.post('/admin/players/:id/adjust-coins', requireAdmin, (req: Request, res: Response) => {
  const targetId = Number.parseInt(String(req.params.id), 10);
  const coinsDelta = parseSafeArabicInt(req.body?.coinsDelta, 0);
  const spinsDelta = parseSafeArabicInt(req.body?.spinsDelta, 0);
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

  if (!Number.isFinite(targetId)) {
    res.status(400).json({ error: 'معرف اللاعب غير صالح.' });
    return;
  }
  if (
    !Number.isSafeInteger(coinsDelta) ||
    !Number.isSafeInteger(spinsDelta) ||
    (coinsDelta === 0 && spinsDelta === 0)
  ) {
    res.status(400).json({ error: 'يجب تحديد قيمة صحيحة للتعديل للكوينز أو الفرص.' });
    return;
  }
  if (reason.length < 3) {
    res.status(400).json({ error: 'يرجى كتابة سبب واضح للتعديل لتوثيقه في سجل التدقيق.' });
    return;
  }

  const actor = req.auth!.user;
  const result = db.transaction(() => {
    const target = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId) as UserRow | undefined;
    if (!target) return { status: 404, error: 'اللاعب غير موجود.' };

    const nextCoins = target.mayar_coins + coinsDelta;
    const nextSpins = target.free_spins + spinsDelta;
    if (nextCoins < 0 || nextSpins < 0) {
      return { status: 400, error: 'لا يمكن أن يصبح رصيد اللاعب أو فرصه أقل من صفر.' };
    }

    db.prepare('UPDATE users SET mayar_coins = ?, free_spins = ? WHERE id = ?').run(
      nextCoins,
      nextSpins,
      targetId
    );

    const txType = coinsDelta >= 0 ? 'admin_credit' : 'admin_debit';
    db.prepare(
      `INSERT INTO transactions (user_id, type, amount, spins_delta, balance_after, description, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(targetId, txType, coinsDelta, spinsDelta, nextCoins, `تعديل إداري: ${reason}`, actor.id);

    logAudit({
      actorUserId: actor.id,
      actorUsername: actor.username,
      action: 'ADMIN_ADJUST_BALANCE',
      targetType: 'user',
      targetId,
      details: `تعديل رصيد ${target.username}: (${coinsDelta >= 0 ? '+' : ''}${coinsDelta} كوينز، ${spinsDelta >= 0 ? '+' : ''}${spinsDelta} فرص) — الرصيد الجديد: ${nextCoins} — السبب: ${reason}`,
    });

    return { status: 200, nextCoins, nextSpins };
  })();

  if ('error' in result) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({ ok: true, ...result });
});

apiRouter.post('/admin/players/:id/toggle-status', requireAdmin, (req: Request, res: Response) => {
  const targetId = Number.parseInt(String(req.params.id), 10);
  if (!Number.isFinite(targetId)) {
    res.status(400).json({ error: 'معرف اللاعب غير صالح.' });
    return;
  }
  if (targetId === req.auth!.user.id) {
    res.status(400).json({ error: 'لا يمكنك إيقاف حسابك الحالي.' });
    return;
  }

  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId) as UserRow | undefined;
  if (!target) {
    res.status(404).json({ error: 'المستخدم غير موجود.' });
    return;
  }

  const nextActive = target.is_active === 1 ? 0 : 1;
  db.prepare('UPDATE users SET is_active = ? WHERE id = ?').run(nextActive, targetId);
  if (nextActive === 0) {
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(targetId);
  }

  logAudit({
    actorUserId: req.auth!.user.id,
    actorUsername: req.auth!.user.username,
    action: 'ADMIN_TOGGLE_USER_STATUS',
    targetType: 'user',
    targetId,
    details: `${nextActive === 1 ? 'تفعيل' : 'تعليق'} حساب المستخدم ${target.username}`,
  });

  res.json({ ok: true, isActive: nextActive === 1 });
});

apiRouter.post('/admin/supervisors', requireFullAdmin, (req: Request, res: Response) => {
  const { fullName, phone, password, adminTitle, permissions } = req.body ?? {};
  const nameCheck = typeof fullName === 'string' ? isValidTripleName(fullName) : { valid: false, cleaned: '', error: 'يرجى إدخال الاسم الثلاثي للمشرف.' };
  if (!nameCheck.valid) {
    res.status(400).json({ error: nameCheck.error || 'الاسم الثلاثي للمشرف غير صالح.' });
    return;
  }

  if (typeof phone !== 'string') {
    res.status(400).json({ error: 'يرجى إدخال رقم هاتف المشرف.' });
    return;
  }
  const cleanPhone = normalizePhone(phone);
  if (!isValidPhone(cleanPhone)) {
    res.status(400).json({ error: 'صيغة رقم الهاتف غير صحيحة (8 إلى 15 رقماً).' });
    return;
  }

  if (typeof password !== 'string' || password.length < 8) {
    res.status(400).json({ error: 'كلمة مرور المشرف يجب أن لا تقل عن 8 أحرف أو أرقام.' });
    return;
  }

  const existingPhone = findUserByPhone(cleanPhone);
  if (existingPhone) {
    res.status(409).json({
      error: 'رقم الهاتف مسجل مسبقاً في التطبيق. يمكنك ترقية الحساب الحالي إلى مشرف من القائمة أدناه.',
    });
    return;
  }

  const cleanTitle =
    typeof adminTitle === 'string' && adminTitle.trim()
      ? adminTitle.trim().slice(0, 40)
      : 'مشرف في البرنامج';
  const cleanPerms = sanitizeAdminPermissions(permissions);

  let displayUsername = nameCheck.cleaned;
  const existingName = db.prepare('SELECT id FROM users WHERE username = ?').get(displayUsername);
  if (existingName) {
    displayUsername = `${nameCheck.cleaned} (${cleanPhone.slice(-4)})`;
  }

  const refCode = generateUniqueReferralCode();
  const pwHash = hashPassword(password);

  const info = db
    .prepare(
      `INSERT INTO users
        (username, full_name, phone, phone_verified, password_hash, role, admin_title, admin_permissions, mayar_coins, free_spins, referral_code)
       VALUES (?, ?, ?, 1, ?, 'admin', ?, ?, 0, 0, ?)`
    )
    .run(displayUsername, nameCheck.cleaned, cleanPhone, pwHash, cleanTitle, cleanPerms, refCode);

  const createdId = Number(info.lastInsertRowid);
  const created = db.prepare('SELECT * FROM users WHERE id = ?').get(createdId) as UserRow;

  logAudit({
    actorUserId: req.auth!.user.id,
    actorUsername: req.auth!.user.username,
    action: 'ADMIN_CREATE_SUPERVISOR',
    targetType: 'user',
    targetId: createdId,
    details: `إضافة مشرف جديد: ${displayUsername} (${cleanTitle} · الصلاحيات: ${cleanPerms})`,
  });

  res.status(201).json({
    ok: true,
    supervisor: sanitizeUser(created),
    message: `تمت إضافة المشرف "${displayUsername}" بصلاحية (${cleanTitle}) بنجاح.`,
  });
});

apiRouter.patch('/admin/supervisors/:id', requireFullAdmin, (req: Request, res: Response) => {
  const targetId = Number.parseInt(String(req.params.id), 10);
  if (!Number.isFinite(targetId)) {
    res.status(400).json({ error: 'معرف المشرف غير صالح.' });
    return;
  }
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId) as UserRow | undefined;
  if (!target || target.role !== 'admin') {
    res.status(404).json({ error: 'المشرف غير موجود.' });
    return;
  }

  const cleanTitle =
    typeof req.body?.adminTitle === 'string' && req.body.adminTitle.trim()
      ? req.body.adminTitle.trim().slice(0, 40)
      : target.admin_title || 'مشرف';
  const cleanPerms = sanitizeAdminPermissions(req.body?.permissions);

  const wasFull = (target.admin_permissions || 'all') === 'all';
  if (wasFull && cleanPerms !== 'all') {
    const fullAdmins = (
      db
        .prepare(
          "SELECT COUNT(*) as c FROM users WHERE role = 'admin' AND is_active = 1 AND (admin_permissions = 'all' OR admin_permissions = '')"
        )
        .get() as { c: number }
    ).c;
    if (fullAdmins <= 1) {
      res.status(400).json({ error: 'لا يمكن تقليص صلاحيات المدير العام الوحيد في البرنامج.' });
      return;
    }
  }

  db.prepare('UPDATE users SET admin_title = ?, admin_permissions = ? WHERE id = ?').run(
    cleanTitle,
    cleanPerms,
    targetId
  );

  logAudit({
    actorUserId: req.auth!.user.id,
    actorUsername: req.auth!.user.username,
    action: 'ADMIN_UPDATE_SUPERVISOR',
    targetType: 'user',
    targetId,
    details: `تحديث بيانات المشرف ${target.username}: ${cleanTitle} (${cleanPerms})`,
  });

  res.json({ ok: true, message: `تم تحديث صلاحيات المشرف ${target.username} بنجاح.` });
});

apiRouter.post('/admin/players/:id/role', requireFullAdmin, (req: Request, res: Response) => {
  const targetId = Number.parseInt(String(req.params.id), 10);
  if (!Number.isFinite(targetId)) {
    res.status(400).json({ error: 'معرف اللاعب غير صالح.' });
    return;
  }
  const role = req.body?.role === 'admin' ? 'admin' : 'player';
  const cleanTitle =
    role === 'admin'
      ? typeof req.body?.adminTitle === 'string' && req.body.adminTitle.trim()
        ? req.body.adminTitle.trim().slice(0, 40)
        : 'مشرف'
      : '';
  const cleanPerms = role === 'admin' ? sanitizeAdminPermissions(req.body?.permissions) : 'all';

  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId) as UserRow | undefined;
  if (!target) {
    res.status(404).json({ error: 'المستخدم غير موجود.' });
    return;
  }

  if (target.role === 'admin' && role === 'player') {
    const adminCount = (db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'admin'").get() as { c: number }).c;
    if (adminCount <= 1) {
      res.status(400).json({ error: 'لا يمكن إزالة صلاحية المدير الوحيد في المنصة.' });
      return;
    }
    const wasFull = (target.admin_permissions || 'all') === 'all';
    if (wasFull) {
      const fullAdmins = (
        db
          .prepare(
            "SELECT COUNT(*) as c FROM users WHERE role = 'admin' AND is_active = 1 AND (admin_permissions = 'all' OR admin_permissions = '')"
          )
          .get() as { c: number }
      ).c;
      if (fullAdmins <= 1) {
        res.status(400).json({ error: 'لا يمكن سحب الإشراف من المدير العام الوحيد في البرنامج.' });
        return;
      }
    }
  }

  db.prepare('UPDATE users SET role = ?, admin_title = ?, admin_permissions = ? WHERE id = ?').run(
    role,
    cleanTitle,
    cleanPerms,
    targetId
  );

  if (role === 'player') {
    db.prepare('UPDATE sessions SET is_admin_elevated = 0 WHERE user_id = ?').run(targetId);
  }

  logAudit({
    actorUserId: req.auth!.user.id,
    actorUsername: req.auth!.user.username,
    action: 'ADMIN_CHANGE_ROLE',
    targetType: 'user',
    targetId,
    details: `تغيير صلاحية ${target.username} إلى ${role === 'admin' ? `${cleanTitle} (${cleanPerms})` : 'لاعب'}`,
  });

  res.json({ ok: true, role });
});

function sanitizeSegmentImageUrl(raw: unknown, cReward: number, sReward: number): string | null {
  if (typeof raw === 'string' && raw.trim()) {
    const trimmed = raw.trim();
    const isAssetPath = /^\/src\/assets\/images\/[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp)$/i.test(trimmed);
    const isSafeDataUri =
      trimmed.length <= 650_000 &&
      /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed);
    if (!isAssetPath && !isSafeDataUri) {
      return null;
    }
    return trimmed;
  }
  if (cReward >= 500) return '/src/assets/images/caesar_treasure_vault_1795310463626.jpg';
  if (cReward >= 100) return '/src/assets/images/caesar_gold_bullion_1795310463037.jpg';
  if (cReward > 0) return '/src/assets/images/caesar_mayar_coin_1795309180717.jpg';
  if (sReward > 0) return '/src/assets/images/caesar_spin_token_1795310464011.jpg';
  return '/src/assets/images/caesar_royal_trophy_1795309181123.jpg';
}

// Wheel stop control (Admin override: safe_pool | better_luck | motorcycle | screen | laptop | phone | custom:<id> | active segment ID)
apiRouter.put('/admin/wheel/control', requireAdmin, (req: Request, res: Response) => {
  let rawMode = String(req.body?.mode ?? '').trim();
  if (!rawMode) {
    res.status(400).json({ error: 'يرجى تحديد وضع التوقف المطلوب.' });
    return;
  }

  if (rawMode === 'random') {
    rawMode = 'safe_pool';
  }

  let resolvedLabel = '';
  if (rawMode === 'safe_pool') {
    resolvedLabel = 'التوقف فقط على (تكرار أو كوينزات أو حظ أوفر)';
  } else if (rawMode === 'better_luck') {
    resolvedLabel = 'التوقف دائماً على «حظ أوفر»';
  } else if (rawMode === 'motorcycle') {
    const activeSegments = db
      .prepare('SELECT id, label FROM wheel_segments WHERE is_active = 1 ORDER BY sort_order ASC, id ASC')
      .all() as Array<{ id: number; label: string }>;
    const motoSeg = activeSegments.find((s) => isMotorcycleWheelSegment(s));
    if (!motoSeg) {
      res.status(400).json({ error: 'لا توجد خانة «موتور» مفعلة حالياً في العجلة.' });
      return;
    }
    resolvedLabel = `التوقف دائماً على «${motoSeg.label}» فقط`;
  } else if (rawMode === 'screen') {
    const activeSegments = db
      .prepare('SELECT id, label FROM wheel_segments WHERE is_active = 1 ORDER BY sort_order ASC, id ASC')
      .all() as Array<{ id: number; label: string }>;
    const screenSeg = activeSegments.find((s) => isScreenWheelSegment(s));
    if (!screenSeg) {
      res.status(400).json({ error: 'لا توجد خانة «شاشة» مفعلة حالياً في العجلة.' });
      return;
    }
    resolvedLabel = `التوقف دائماً على «${screenSeg.label}» فقط`;
  } else if (rawMode === 'laptop') {
    const activeSegments = db
      .prepare('SELECT id, label FROM wheel_segments WHERE is_active = 1 ORDER BY sort_order ASC, id ASC')
      .all() as Array<{ id: number; label: string }>;
    const laptopSeg = activeSegments.find((s) => isLaptopWheelSegment(s));
    if (!laptopSeg) {
      res.status(400).json({ error: 'لا توجد خانة «لابتوب» مفعلة حالياً في العجلة.' });
      return;
    }
    resolvedLabel = `التوقف دائماً على «${laptopSeg.label}» فقط`;
  } else if (rawMode === 'phone') {
    const activeSegments = db
      .prepare('SELECT id, label FROM wheel_segments WHERE is_active = 1 ORDER BY sort_order ASC, id ASC')
      .all() as Array<{ id: number; label: string }>;
    const phoneSeg = activeSegments.find((s) => isPhoneWheelSegment(s));
    if (!phoneSeg) {
      res.status(400).json({ error: 'لا توجد خانة «هاتف شاومي» مفعلة حالياً في العجلة.' });
      return;
    }
    resolvedLabel = `التوقف دائماً على «${phoneSeg.label}» فقط`;
  } else if (rawMode === 'dollar') {
    const activeSegments = db
      .prepare('SELECT id, label FROM wheel_segments WHERE is_active = 1 ORDER BY sort_order ASC, id ASC')
      .all() as Array<{ id: number; label: string }>;
    const dollarSeg = activeSegments.find((s) => isDollarWheelSegment(s));
    if (!dollarSeg) {
      res.status(400).json({ error: 'لا توجد خانة «دولار» مفعلة حالياً في العجلة.' });
      return;
    }
    resolvedLabel = `التوقف دائماً على «${dollarSeg.label}» فقط`;
  } else if (rawMode.startsWith('custom:')) {
    const modeId = rawMode.slice('custom:'.length).trim();
    const customMode = getCustomWheelModes().find((m) => m.id === modeId);
    if (!customMode) {
      res.status(400).json({ error: 'وضع التوقف المخصص غير موجود.' });
      return;
    }
    const activeIds = new Set(
      (db.prepare('SELECT id FROM wheel_segments WHERE is_active = 1').all() as Array<{ id: number }>).map(
        (r) => r.id
      )
    );
    const activeSelected = customMode.segmentIds.filter((id) => activeIds.has(id));
    if (activeSelected.length === 0) {
      res.status(400).json({ error: 'لا توجد هدايا مفعلة ضمن هذا الوضع المخصص حالياً.' });
      return;
    }
    resolvedLabel = `الوضع المخصص: «${customMode.name}»`;
  } else if (/^\d+$/.test(rawMode)) {
    const segId = Number.parseInt(rawMode, 10);
    const seg = db
      .prepare('SELECT id, label, is_active FROM wheel_segments WHERE id = ?')
      .get(segId) as { id: number; label: string; is_active: number } | undefined;
    if (!seg || seg.is_active !== 1) {
      res.status(400).json({ error: 'الخانة المختارة غير موجودة أو غير مفعلة حالياً.' });
      return;
    }
    resolvedLabel = `تثبيت التوقف دائماً على «${seg.label}»`;
  } else {
    res.status(400).json({ error: 'قيمة التحكم غير صالحة.' });
    return;
  }

  db.prepare(
    "INSERT OR REPLACE INTO app_settings (key, value, label, updated_at) VALUES ('wheel_forced_segment_id', ?, 'التحكم بتوقف العجلة (safe_pool / better_luck / motorcycle / screen / laptop / phone / custom:<id> / ID الخانة)', datetime('now'))"
  ).run(rawMode);

  logAudit({
    actorUserId: req.auth!.user.id,
    actorUsername: req.auth!.user.username,
    action: 'WHEEL_CONTROL_UPDATE',
    targetType: 'app_settings',
    targetId: 'wheel_forced_segment_id',
    details: `تعديل برمجة توقف العجلة: ${resolvedLabel}`,
  });

  res.json({ ok: true, mode: rawMode, message: `تم تفعيل: ${resolvedLabel}` });
});

// Custom wheel stop modes CRUD
apiRouter.post('/admin/wheel/modes', requireAdmin, (req: Request, res: Response) => {
  const { name, segmentIds, activateNow } = req.body ?? {};
  const cleanName = typeof name === 'string' ? name.trim() : '';
  if (cleanName.length < 2 || cleanName.length > 60) {
    res.status(400).json({ error: 'يرجى إدخال اسم واضح لوضع التوقف (من 2 إلى 60 حرفاً).' });
    return;
  }

  const rawIds = Array.isArray(segmentIds) ? segmentIds : [];
  const parsedIds = Array.from(
    new Set(rawIds.map((v) => Number.parseInt(String(v), 10)).filter((n) => Number.isFinite(n) && n > 0))
  );
  const activeIds = new Set(
    (db.prepare('SELECT id FROM wheel_segments WHERE is_active = 1').all() as Array<{ id: number }>).map(
      (r) => r.id
    )
  );
  const validIds = parsedIds.filter((id) => activeIds.has(id));
  if (validIds.length === 0) {
    res.status(400).json({ error: 'يرجى اختيار هدية مفعلة واحدة على الأقل لهذا الوضع.' });
    return;
  }

  const existing = getCustomWheelModes();
  const newMode: CustomWheelMode = {
    id: `m_${crypto.randomBytes(4).toString('hex')}`,
    name: cleanName,
    segmentIds: validIds,
  };
  const updated = [...existing, newMode];
  saveCustomWheelModes(updated);

  if (activateNow === true) {
    db.prepare(
      "INSERT OR REPLACE INTO app_settings (key, value, label, updated_at) VALUES ('wheel_forced_segment_id', ?, 'التحكم بتوقف العجلة (safe_pool / better_luck / motorcycle / screen / laptop / phone / custom:<id> / ID الخانة)', datetime('now'))"
    ).run(`custom:${newMode.id}`);
  }

  logAudit({
    actorUserId: req.auth!.user.id,
    actorUsername: req.auth!.user.username,
    action: 'WHEEL_CUSTOM_MODE_CREATE',
    targetType: 'app_settings',
    targetId: newMode.id,
    details: `إنشاء وضع توقف جديد للعجلة: ${cleanName} (${validIds.length} هدايا)`,
  });

  res.status(201).json({ ok: true, mode: newMode, modes: updated });
});

apiRouter.put('/admin/wheel/modes/:modeId', requireAdmin, (req: Request, res: Response) => {
  const modeId = String(req.params.modeId || '').trim();
  const { name, segmentIds } = req.body ?? {};
  const cleanName = typeof name === 'string' ? name.trim() : '';
  if (!modeId || cleanName.length < 2 || cleanName.length > 60) {
    res.status(400).json({ error: 'بيانات وضع التوقف غير صالحة.' });
    return;
  }

  const rawIds = Array.isArray(segmentIds) ? segmentIds : [];
  const parsedIds = Array.from(
    new Set(rawIds.map((v) => Number.parseInt(String(v), 10)).filter((n) => Number.isFinite(n) && n > 0))
  );
  const activeIds = new Set(
    (db.prepare('SELECT id FROM wheel_segments WHERE is_active = 1').all() as Array<{ id: number }>).map(
      (r) => r.id
    )
  );
  const validIds = parsedIds.filter((id) => activeIds.has(id));
  if (validIds.length === 0) {
    res.status(400).json({ error: 'يرجى اختيار هدية مفعلة واحدة على الأقل لهذا الوضع.' });
    return;
  }

  const existing = getCustomWheelModes();
  const idx = existing.findIndex((m) => m.id === modeId);
  if (idx < 0) {
    res.status(404).json({ error: 'وضع التوقف غير موجود.' });
    return;
  }

  existing[idx] = { id: modeId, name: cleanName, segmentIds: validIds };
  saveCustomWheelModes(existing);

  logAudit({
    actorUserId: req.auth!.user.id,
    actorUsername: req.auth!.user.username,
    action: 'WHEEL_CUSTOM_MODE_UPDATE',
    targetType: 'app_settings',
    targetId: modeId,
    details: `تعديل وضع التوقف المخصص: ${cleanName}`,
  });

  res.json({ ok: true, mode: existing[idx], modes: existing });
});

apiRouter.delete('/admin/wheel/modes/:modeId', requireAdmin, (req: Request, res: Response) => {
  const modeId = String(req.params.modeId || '').trim();
  const existing = getCustomWheelModes();
  const target = existing.find((m) => m.id === modeId);
  if (!target) {
    res.status(404).json({ error: 'وضع التوقف غير موجود.' });
    return;
  }

  const updated = existing.filter((m) => m.id !== modeId);
  saveCustomWheelModes(updated);

  if (getSetting('wheel_forced_segment_id', 'safe_pool').trim() === `custom:${modeId}`) {
    db.prepare(
      "INSERT OR REPLACE INTO app_settings (key, value, label, updated_at) VALUES ('wheel_forced_segment_id', 'safe_pool', 'التحكم بتوقف العجلة (safe_pool / better_luck / motorcycle / screen / laptop / phone / custom:<id> / ID الخانة)', datetime('now'))"
    ).run();
  }

  logAudit({
    actorUserId: req.auth!.user.id,
    actorUsername: req.auth!.user.username,
    action: 'WHEEL_CUSTOM_MODE_DELETE',
    targetType: 'app_settings',
    targetId: modeId,
    details: `حذف وضع التوقف المخصص: ${target.name}`,
  });

  res.json({ ok: true, modes: updated });
});

// Wheel segments management
apiRouter.post('/admin/wheel/segments', requireAdmin, (req: Request, res: Response) => {
  const { label, coinReward, spinsReward, weight, color, imageUrl, activateStopMode } = req.body ?? {};
  if (typeof label !== 'string' || !label.trim()) {
    res.status(400).json({ error: 'يرجى إدخال عنوان الخانة.' });
    return;
  }
  const cleanLabel = label.trim();
  const cReward = Math.max(0, Number.parseInt(String(coinReward ?? 0), 10) || 0);
  const sReward = Math.max(0, Number.parseInt(String(spinsReward ?? 0), 10) || 0);
  const w = Math.max(1, Number.parseInt(String(weight ?? 10), 10) || 10);
  const clr = typeof color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(color) ? color : '#0D2137';
  const safeImg = sanitizeSegmentImageUrl(imageUrl, cReward, sReward);
  if (!safeImg) {
    res.status(400).json({ error: 'صيغة أو مسار صورة الجائزة غير مسموح به.' });
    return;
  }

  const maxSortRow = db.prepare('SELECT COALESCE(MAX(sort_order), 0) as max_sort FROM wheel_segments').get() as {
    max_sort: number;
  };
  const nextSort = (maxSortRow?.max_sort ?? 0) + 1;

  const info = db
    .prepare(
      'INSERT INTO wheel_segments (label, coin_reward, spins_reward, weight, color, image_url, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .run(cleanLabel, cReward, sReward, w, clr, safeImg, nextSort);

  const newId = Number(info.lastInsertRowid);
  const shouldActivate = activateStopMode === true;
  if (shouldActivate) {
    db.prepare(
      "INSERT OR REPLACE INTO app_settings (key, value, label, updated_at) VALUES ('wheel_forced_segment_id', ?, 'التحكم بتوقف العجلة (safe_pool / better_luck / motorcycle / screen / laptop / phone / custom:<id> / ID الخانة)', datetime('now'))"
    ).run(String(newId));
  }

  logAudit({
    actorUserId: req.auth!.user.id,
    actorUsername: req.auth!.user.username,
    action: 'WHEEL_SEGMENT_CREATE',
    targetType: 'wheel_segment',
    targetId: newId,
    details: `إضافة خانة جديدة لعجلة قيصر: ${cleanLabel}${shouldActivate ? ' (مع تفعيل التوقف عليها فوراً)' : ''}`,
  });

  res.status(201).json({ ok: true, id: newId, label: cleanLabel, activatedStopMode: shouldActivate });
});

apiRouter.put('/admin/wheel/segments/:id', requireAdmin, (req: Request, res: Response) => {
  const id = Number.parseInt(String(req.params.id), 10);
  const { label, coinReward, spinsReward, weight, isActive, imageUrl } = req.body ?? {};
  if (!Number.isFinite(id) || typeof label !== 'string' || !label.trim()) {
    res.status(400).json({ error: 'بيانات الخانة غير صالحة.' });
    return;
  }
  const existingSeg = db.prepare('SELECT id FROM wheel_segments WHERE id = ?').get(id);
  if (!existingSeg) {
    res.status(404).json({ error: 'الهدية غير موجودة.' });
    return;
  }
  const cReward = Math.max(0, Number.parseInt(String(coinReward ?? 0), 10) || 0);
  const sReward = Math.max(0, Number.parseInt(String(spinsReward ?? 0), 10) || 0);
  const w = Math.max(1, Number.parseInt(String(weight ?? 10), 10) || 10);
  const active = isActive === false || isActive === 0 ? 0 : 1;
  const safeImg = sanitizeSegmentImageUrl(imageUrl, cReward, sReward);
  if (!safeImg) {
    res.status(400).json({ error: 'صيغة أو مسار صورة الجائزة غير مسموح به.' });
    return;
  }

  db.prepare(
    'UPDATE wheel_segments SET label = ?, coin_reward = ?, spins_reward = ?, weight = ?, is_active = ?, image_url = ? WHERE id = ?'
  ).run(label.trim(), cReward, sReward, w, active, safeImg, id);

  if (active === 0 && getSetting('wheel_forced_segment_id', 'safe_pool').trim() === String(id)) {
    db.prepare(
      "INSERT OR REPLACE INTO app_settings (key, value, label, updated_at) VALUES ('wheel_forced_segment_id', 'safe_pool', 'التحكم بتوقف العجلة (safe_pool / better_luck / motorcycle / screen / laptop / phone / custom:<id> / ID الخانة)', datetime('now'))"
    ).run();
  }

  logAudit({
    actorUserId: req.auth!.user.id,
    actorUsername: req.auth!.user.username,
    action: 'WHEEL_SEGMENT_UPDATE',
    targetType: 'wheel_segment',
    targetId: id,
    details: `تحديث هدية عجلة قيصر: ${label.trim()} (${cReward} كوينز، ${sReward} فرص، وزن ${w}، ${active ? 'مفعلة' : 'معطلة'})`,
  });

  res.json({ ok: true });
});

apiRouter.delete('/admin/wheel/segments/:id', requireAdmin, (req: Request, res: Response) => {
  const id = Number.parseInt(String(req.params.id), 10);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: 'معرف الخانة غير صالح.' });
    return;
  }
  const used = db.prepare('SELECT 1 FROM wheel_spins WHERE segment_id = ? LIMIT 1').get(id);
  if (used) {
    db.prepare('UPDATE wheel_segments SET is_active = 0 WHERE id = ?').run(id);
  } else {
    db.prepare('DELETE FROM wheel_segments WHERE id = ?').run(id);
  }

  const currentForced = getSetting('wheel_forced_segment_id', 'safe_pool').trim();
  if (currentForced === String(id)) {
    db.prepare(
      "INSERT OR REPLACE INTO app_settings (key, value, label, updated_at) VALUES ('wheel_forced_segment_id', 'safe_pool', 'التحكم بتوقف العجلة (safe_pool / better_luck / motorcycle / screen / laptop / phone / custom:<id> / ID الخانة)', datetime('now'))"
    ).run();
  }

  const customModes = getCustomWheelModes();
  let customModesChanged = false;
  const cleanedModes: CustomWheelMode[] = [];
  for (const m of customModes) {
    if (m.segmentIds.includes(id)) {
      customModesChanged = true;
      const nextIds = m.segmentIds.filter((segId) => segId !== id);
      if (nextIds.length > 0) {
        cleanedModes.push({ ...m, segmentIds: nextIds });
      } else if (currentForced === `custom:${m.id}`) {
        db.prepare(
          "INSERT OR REPLACE INTO app_settings (key, value, label, updated_at) VALUES ('wheel_forced_segment_id', 'safe_pool', 'التحكم بتوقف العجلة (safe_pool / better_luck / motorcycle / screen / laptop / phone / custom:<id> / ID الخانة)', datetime('now'))"
        ).run();
      }
    } else {
      cleanedModes.push(m);
    }
  }
  if (customModesChanged) {
    saveCustomWheelModes(cleanedModes);
  }

  logAudit({
    actorUserId: req.auth!.user.id,
    actorUsername: req.auth!.user.username,
    action: 'WHEEL_SEGMENT_REMOVE',
    targetType: 'wheel_segment',
    targetId: id,
    details: `تعطيل أو حذف خانة عجلة قيصر رقم ${id}`,
  });
  res.json({ ok: true });
});

// Daily Draws Management
apiRouter.post('/admin/draws', requireAdmin, (req: Request, res: Response) => {
  const { title, drawType, rules, prizeTitle, prizeCoins, drawDate } = req.body ?? {};
  if (typeof title !== 'string' || !title.trim() || typeof prizeTitle !== 'string' || !prizeTitle.trim()) {
    res.status(400).json({ error: 'يرجى إدخال عنوان السحب ووصف الجائزة.' });
    return;
  }
  const type = drawType === 'additional' ? 'additional' : 'daily';
  const cleanRules =
    typeof rules === 'string' && rules.trim()
      ? rules.trim()
      : 'المشاركة مجانية لمرة واحدة لكل لاعب مسجل.';
  const coins = Math.max(0, Number.parseInt(String(prizeCoins ?? 0), 10) || 0);
  const date = typeof drawDate === 'string' && drawDate.trim() ? drawDate.trim() : new Date().toISOString().slice(0, 10);

  const info = db
    .prepare(
      `INSERT INTO daily_draws (title, draw_type, rules, prize_title, prize_coins, draw_date, status)
       VALUES (?, ?, ?, ?, ?, ?, 'open')`
    )
    .run(title.trim(), type, cleanRules, prizeTitle.trim(), coins, date);

  logAudit({
    actorUserId: req.auth!.user.id,
    actorUsername: req.auth!.user.username,
    action: 'DRAW_CREATE',
    targetType: 'daily_draw',
    targetId: Number(info.lastInsertRowid),
    details: `إنشاء ${type === 'additional' ? 'سحب إضافي' : 'قرعة يومية'}: ${title.trim()}`,
  });

  res.status(201).json({ ok: true });
});

apiRouter.post('/admin/draws/:id/execute', requireAdmin, (req: Request, res: Response) => {
  const drawId = Number.parseInt(String(req.params.id), 10);
  if (!Number.isFinite(drawId)) {
    res.status(400).json({ error: 'معرف السحب غير صالح.' });
    return;
  }
  const actor = req.auth!.user;

  const result = db.transaction(() => {
    const draw = db.prepare('SELECT * FROM daily_draws WHERE id = ?').get(drawId) as
      | {
          id: number;
          title: string;
          draw_type: string;
          prize_title: string;
          prize_coins: number;
          status: string;
        }
      | undefined;

    if (!draw) return { status: 404, error: 'السحب غير موجود.' };
    if (draw.status !== 'open') return { status: 400, error: 'تم تنفيذ هذا السحب مسبقاً.' };

    const entries = db
      .prepare(
        `SELECT e.user_id, u.username
         FROM daily_draw_entries e
         JOIN users u ON u.id = e.user_id
         WHERE e.draw_id = ? AND u.is_active = 1`
      )
      .all(drawId) as Array<{ user_id: number; username: string }>;

    if (entries.length === 0) {
      return { status: 400, error: 'لا يوجد مشاركون في هذا السحب لاختيار فائز.' };
    }

    const winnerIdx = crypto.randomInt(0, entries.length);
    const winner = entries[winnerIdx];
    const seedHash = crypto
      .createHash('sha256')
      .update(`${draw.id}:${winner.user_id}:${Date.now()}:${crypto.randomBytes(16).toString('hex')}`)
      .digest('hex')
      .slice(0, 16)
      .toUpperCase();

    db.prepare(
      `UPDATE daily_draws
       SET status = 'completed', winner_user_id = ?, winner_username = ?, draw_seed_hash = ?, completed_at = datetime('now')
       WHERE id = ?`
    ).run(winner.user_id, winner.username, seedHash, drawId);

    if (draw.prize_coins > 0) {
      db.prepare('UPDATE users SET mayar_coins = mayar_coins + ? WHERE id = ?').run(
        draw.prize_coins,
        winner.user_id
      );
      const updatedWinner = db.prepare('SELECT mayar_coins FROM users WHERE id = ?').get(winner.user_id) as {
        mayar_coins: number;
      };
      db.prepare(
        `INSERT INTO transactions (user_id, type, amount, spins_delta, balance_after, description, reference_type, reference_id, created_by)
         VALUES (?, 'draw_win', ?, 0, ?, ?, 'daily_draw', ?, ?)`
      ).run(
        winner.user_id,
        draw.prize_coins,
        updatedWinner.mayar_coins,
        `جائزة الفوز في ${draw.title} (${seedHash})`,
        drawId,
        actor.id
      );
    }

    db.prepare(
      `INSERT INTO winners (source_type, source_id, source_title, user_id, username, prize_title, coins_awarded, documented_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      draw.draw_type === 'additional' ? 'additional_draw' : 'daily_draw',
      drawId,
      draw.title,
      winner.user_id,
      winner.username,
      draw.prize_title,
      draw.prize_coins,
      actor.id
    );

    logAudit({
      actorUserId: actor.id,
      actorUsername: actor.username,
      action: 'DRAW_EXECUTE',
      targetType: 'daily_draw',
      targetId: drawId,
      details: `تنفيذ السحب "${draw.title}" — الفائز الموثق: ${winner.username} — مرجع التوثيق: ${seedHash}`,
    });

    return { status: 200, winnerUsername: winner.username, seedHash };
  })();

  if ('error' in result) {
    res.status(result.status).json({ error: result.error });
    return;
  }

  res.json({ ok: true, ...result });
});

// Lotto Management (Open-permissions for all Admin Console staff)
function validateLottoWinningNumbers(
  raw: unknown,
  maxNumber: number,
  pickCount: number
): { ok: true; numbers: number[] } | { ok: false; error: string } {
  if (!Array.isArray(raw) || raw.length !== pickCount) {
    return { ok: false, error: `يجب تحديد ${pickCount} أرقام بالضبط للوتو قيصر.` };
  }
  const unique = new Set<number>();
  for (const item of raw) {
    const num = Number(toAsciiDigits(String(item)).trim());
    if (!Number.isInteger(num) || num < 1 || num > maxNumber) {
      return { ok: false, error: `جميع الأرقام الفائزة يجب أن تكون أعداداً صحيحة بين 1 و ${maxNumber}.` };
    }
    unique.add(num);
  }
  if (unique.size !== pickCount) {
    return { ok: false, error: 'يجب أن تكون الأرقام الفائزة المختارة غير مكررة.' };
  }
  return { ok: true, numbers: Array.from(unique).sort((a, b) => a - b) };
}

apiRouter.post('/admin/lotto', requireAdmin, (req: Request, res: Response) => {
  const { title, jackpotDescription, match6Coins, match5Coins, match4Coins, match3Coins, drawDate, presetNumbers } =
    req.body ?? {};
  if (typeof title !== 'string' || !title.trim()) {
    res.status(400).json({ error: 'يرجى إدخال عنوان جولة اللوتو.' });
    return;
  }

  const lastRound = db
    .prepare('SELECT COALESCE(MAX(round_number), 0) as m FROM lotto_rounds')
    .get() as { m: number };
  const nextNumber = lastRound.m + 1;
  const maxNum = getSettingInt('lotto_max_number', 36);
  const pickCnt = getSettingInt('lotto_pick_count', 6);

  let presetJson: string | null = null;
  if (Array.isArray(presetNumbers) && presetNumbers.length > 0) {
    const validated = validateLottoWinningNumbers(presetNumbers, maxNum, pickCnt);
    if (validated.ok === false) {
      res.status(400).json({ error: validated.error });
      return;
    }
    presetJson = JSON.stringify(validated.numbers);
  }

  const info = db
    .prepare(
      `INSERT INTO lotto_rounds (round_number, title, max_number, pick_count, jackpot_description, match6_coins, match5_coins, match4_coins, match3_coins, preset_winning_numbers, draw_date, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open')`
    )
    .run(
      nextNumber,
      title.trim(),
      maxNum,
      pickCnt,
      typeof jackpotDescription === 'string' && jackpotDescription.trim()
        ? jackpotDescription.trim()
        : 'جوائز متدرجة لمطابقة 3 إلى 6 أرقام',
      parseNonNegInt(match6Coins, 5000),
      parseNonNegInt(match5Coins, 1500),
      parseNonNegInt(match4Coins, 400),
      parseNonNegInt(match3Coins, 100),
      presetJson,
      typeof drawDate === 'string' && drawDate.trim() ? drawDate.trim() : new Date().toISOString().slice(0, 10)
    );

  logAudit({
    actorUserId: req.auth!.user.id,
    actorUsername: req.auth!.user.username,
    action: 'LOTTO_ROUND_CREATE',
    targetType: 'lotto_round',
    targetId: Number(info.lastInsertRowid),
    details: `فتح جولة لوتو جديدة رقم ${nextNumber}: ${title.trim()}${presetJson ? ` (أرقام فائزة مضبوطة مسبقاً: ${presetJson})` : ''}`,
  });

  res.status(201).json({ ok: true, id: Number(info.lastInsertRowid) });
});

apiRouter.put('/admin/lotto/:id/preset-numbers', requireAdmin, (req: Request, res: Response) => {
  const roundId = Number.parseInt(String(req.params.id), 10);
  if (!Number.isFinite(roundId)) {
    res.status(400).json({ error: 'معرف جولة اللوتو غير صالح.' });
    return;
  }

  const round = db.prepare('SELECT * FROM lotto_rounds WHERE id = ?').get(roundId) as
    | {
        id: number;
        round_number: number;
        title: string;
        max_number: number;
        pick_count: number;
        status: string;
      }
    | undefined;

  if (!round) {
    res.status(404).json({ error: 'جولة اللوتو غير موجودة.' });
    return;
  }
  if (round.status !== 'open') {
    res.status(400).json({ error: 'لا يمكن تعديل الأرقام الفائزة لجولة مكتملة تم سحبها مسبقاً.' });
    return;
  }

  const rawNumbers = req.body?.numbers;
  if (rawNumbers === null || (Array.isArray(rawNumbers) && rawNumbers.length === 0)) {
    db.prepare('UPDATE lotto_rounds SET preset_winning_numbers = NULL WHERE id = ?').run(roundId);
    logAudit({
      actorUserId: req.auth!.user.id,
      actorUsername: req.auth!.user.username,
      action: 'LOTTO_PRESET_CLEAR',
      targetType: 'lotto_round',
      targetId: roundId,
      details: `إعادة سحب لوتو قيصر (الجولة #${round.round_number}) إلى الوضع العشوائي التلقائي`,
    });
    res.json({ ok: true, presetWinningNumbers: null });
    return;
  }

  const validated = validateLottoWinningNumbers(rawNumbers, round.max_number, round.pick_count);
  if (validated.ok === false) {
    res.status(400).json({ error: validated.error });
    return;
  }

  db.prepare('UPDATE lotto_rounds SET preset_winning_numbers = ? WHERE id = ?').run(
    JSON.stringify(validated.numbers),
    roundId
  );

  logAudit({
    actorUserId: req.auth!.user.id,
    actorUsername: req.auth!.user.username,
    action: 'LOTTO_PRESET_SET',
    targetType: 'lotto_round',
    targetId: roundId,
    details: `تثبيت الأرقام الفائزة المبرمجة لجولة لوتو قيصر #${round.round_number}: [${validated.numbers.join(', ')}]`,
  });

  res.json({ ok: true, presetWinningNumbers: validated.numbers });
});

apiRouter.post('/admin/lotto/:id/execute', requireAdmin, (req: Request, res: Response) => {
  const roundId = Number.parseInt(String(req.params.id), 10);
  if (!Number.isFinite(roundId)) {
    res.status(400).json({ error: 'معرف جولة اللوتو غير صالح.' });
    return;
  }
  const actor = req.auth!.user;
  const bodyWinningNumbers = req.body?.winningNumbers;

  const result = db.transaction(() => {
    const round = db.prepare('SELECT * FROM lotto_rounds WHERE id = ?').get(roundId) as
      | {
          id: number;
          round_number: number;
          title: string;
          max_number: number;
          pick_count: number;
          match6_coins: number;
          match5_coins: number;
          match4_coins: number;
          match3_coins: number;
          preset_winning_numbers: string | null;
          status: string;
        }
      | undefined;

    if (!round) return { status: 404, error: 'الجولة غير موجودة.' };
    if (round.status !== 'open') return { status: 400, error: 'تم سحب هذه الجولة مسبقاً.' };

    let winningNumbers: number[];
    let usedProgrammed = false;

    if (Array.isArray(bodyWinningNumbers) && bodyWinningNumbers.length > 0) {
      const validated = validateLottoWinningNumbers(bodyWinningNumbers, round.max_number, round.pick_count);
      if (validated.ok === false) {
        return { status: 400, error: validated.error };
      }
      winningNumbers = validated.numbers;
      usedProgrammed = true;
    } else if (round.preset_winning_numbers) {
      const parsedPreset = safeParseJson<number[] | null>(round.preset_winning_numbers, null);
      const validatedPreset = parsedPreset
        ? validateLottoWinningNumbers(parsedPreset, round.max_number, round.pick_count)
        : { ok: false as const, error: '' };
      if (validatedPreset.ok) {
        winningNumbers = validatedPreset.numbers;
        usedProgrammed = true;
      } else {
        const winningSet = new Set<number>();
        while (winningSet.size < round.pick_count) {
          winningSet.add(crypto.randomInt(1, round.max_number + 1));
        }
        winningNumbers = Array.from(winningSet).sort((a, b) => a - b);
      }
    } else {
      const winningSet = new Set<number>();
      while (winningSet.size < round.pick_count) {
        winningSet.add(crypto.randomInt(1, round.max_number + 1));
      }
      winningNumbers = Array.from(winningSet).sort((a, b) => a - b);
    }

    const winningSet = new Set<number>(winningNumbers);

    db.prepare(
      `UPDATE lotto_rounds
       SET winning_numbers = ?, preset_winning_numbers = ?, status = 'completed', completed_at = datetime('now')
       WHERE id = ?`
    ).run(JSON.stringify(winningNumbers), usedProgrammed ? JSON.stringify(winningNumbers) : null, roundId);

    const tickets = db
      .prepare(
        `SELECT t.id, t.user_id, t.numbers, u.username
         FROM lotto_tickets t
         JOIN users u ON u.id = t.user_id
         WHERE t.round_id = ?`
      )
      .all(roundId) as Array<{ id: number; user_id: number; numbers: string; username: string }>;

    let winnersCount = 0;
    for (const ticket of tickets) {
      const picks = safeParseJson<number[]>(ticket.numbers, []);
      const matched = picks.filter((n) => winningSet.has(n)).length;

      let prizeCoins = 0;
      if (matched >= 6) prizeCoins = round.match6_coins;
      else if (matched === 5) prizeCoins = round.match5_coins;
      else if (matched === 4) prizeCoins = round.match4_coins;
      else if (matched === 3) prizeCoins = round.match3_coins;

      db.prepare('UPDATE lotto_tickets SET matched_count = ?, coins_won = ? WHERE id = ?').run(
        matched,
        prizeCoins,
        ticket.id
      );

      if (prizeCoins > 0) {
        winnersCount += 1;
        db.prepare('UPDATE users SET mayar_coins = mayar_coins + ? WHERE id = ?').run(
          prizeCoins,
          ticket.user_id
        );
        const updatedUser = db.prepare('SELECT mayar_coins FROM users WHERE id = ?').get(ticket.user_id) as {
          mayar_coins: number;
        };
        db.prepare(
          `INSERT INTO transactions (user_id, type, amount, spins_delta, balance_after, description, reference_type, reference_id, created_by)
           VALUES (?, 'lotto_win', ?, 0, ?, ?, 'lotto_round', ?, ?)`
        ).run(
          ticket.user_id,
          prizeCoins,
          updatedUser.mayar_coins,
          `فوز في لوتو قيصر (مطابقة ${matched} أرقام — الجولة ${round.round_number})`,
          roundId,
          actor.id
        );

        db.prepare(
          `INSERT INTO winners (source_type, source_id, source_title, user_id, username, prize_title, coins_awarded, documented_by)
           VALUES ('lotto', ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          roundId,
          round.title,
          ticket.user_id,
          ticket.username,
          `مطابقة ${matched} أرقام في لوتو قيصر`,
          prizeCoins,
          actor.id
        );
      }
    }

    logAudit({
      actorUserId: actor.id,
      actorUsername: actor.username,
      action: 'LOTTO_EXECUTE',
      targetType: 'lotto_round',
      targetId: roundId,
      details: `سحب لوتو قيصر (${round.title}) [${usedProgrammed ? 'أرقام محددة مسبقاً' : 'عشوائي'}]: الأرقام الفائزة [${winningNumbers.join(', ')}] — إجمالي الفائزين: ${winnersCount}`,
    });

    return {
      status: 200,
      winningNumbers,
      winnersCount,
      mode: usedProgrammed ? ('programmed' as const) : ('random' as const),
    };
  })();

  if ('error' in result) {
    res.status(result.status).json({ error: result.error });
    return;
  }

  res.json({ ok: true, ...result });
});

// AI Contest Question Generator (Server-Side Gemini)
const aiLimiter = rateLimit('ai_gen', 15, 60 * 1000);

apiRouter.post('/admin/ai/generate-questions', requireAdmin, aiLimiter, async (req: Request, res: Response) => {
  const { topic, difficulty, questionType, count, tone, customInstructions } = req.body ?? {};
  const cleanTopic = typeof topic === 'string' ? topic.trim() : '';
  if (cleanTopic.length < 2 || cleanTopic.length > 120) {
    res.status(400).json({ error: 'يرجى تحديد موضوع المسابقة (من 2 إلى 120 حرفاً).' });
    return;
  }

  const validDifficulty: QuestionDifficulty =
    difficulty === 'easy' || difficulty === 'medium' || difficulty === 'hard' || difficulty === 'mixed'
      ? difficulty
      : 'mixed';
  const validKind: QuestionKind =
    questionType === 'mcq' || questionType === 'short_answer' || questionType === 'riddle' || questionType === 'mixed'
      ? questionType
      : 'mcq';
  const validTone: QuestionTone =
    tone === 'royal' || tone === 'engaging' || tone === 'academic' ? tone : 'royal';
  const safeCount = Math.min(15, Math.max(1, Number.parseInt(String(count ?? 5), 10) || 5));
  const cleanInstructions =
    typeof customInstructions === 'string' ? customInstructions.trim().slice(0, 400) : undefined;

  try {
    const pack = await generateContestQuestionsWithAi({
      topic: cleanTopic,
      difficulty: validDifficulty,
      questionType: validKind,
      count: safeCount,
      tone: validTone,
      customInstructions: cleanInstructions,
    });

    logAudit({
      actorUserId: req.auth!.user.id,
      actorUsername: req.auth!.user.username,
      action: 'AI_GENERATE_CONTEST_QUESTIONS',
      targetType: 'ai',
      details: `توليد ${pack.questions.length} أسئلة مسابقة بالذكاء الاصطناعي حول "${cleanTopic}" (${validDifficulty}/${validKind})`,
    });

    res.json(pack);
  } catch (err) {
    if (err instanceof AiServiceError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    res.status(502).json({ error: 'تعذر توليد أسئلة المسابقة بالذكاء الاصطناعي حالياً.' });
  }
});

apiRouter.post('/admin/ai/refine-question', requireAdmin, aiLimiter, async (req: Request, res: Response) => {
  const { topic, question, instruction } = req.body ?? {};
  const cleanTopic = typeof topic === 'string' && topic.trim() ? topic.trim() : 'ثقافة عامة';
  if (!question || typeof question !== 'object' || typeof question.questionText !== 'string') {
    res.status(400).json({ error: 'بيانات السؤال المراد تحسينه غير صالحة.' });
    return;
  }

  try {
    const updated = await refineContestQuestionWithAi({
      topic: cleanTopic,
      currentQuestion: question as GeneratedContestQuestion,
      instruction: typeof instruction === 'string' ? instruction.trim().slice(0, 300) : undefined,
    });
    res.json({ question: updated });
  } catch (err) {
    if (err instanceof AiServiceError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    res.status(502).json({ error: 'تعذر تحسين السؤال حالياً.' });
  }
});

// Contests Management
apiRouter.post('/admin/contests', requireAdmin, (req: Request, res: Response) => {
  const { title, description, startDate, endDate, prizeDescription, prizeCoins, entryRewardCoins, questions } =
    req.body ?? {};

  if (
    typeof title !== 'string' ||
    !title.trim() ||
    typeof description !== 'string' ||
    !description.trim() ||
    typeof prizeDescription !== 'string' ||
    !prizeDescription.trim()
  ) {
    res.status(400).json({ error: 'يرجى استكمال عنوان ووصف المسابقة ووصف الجائزة.' });
    return;
  }

  const sanitizedQuestions: GeneratedContestQuestion[] = Array.isArray(questions)
    ? questions
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((q, i) => {
          const questionType: 'mcq' | 'short_answer' | 'riddle' =
            q.questionType === 'short_answer' || q.questionType === 'riddle' ? q.questionType : 'mcq';
          const difficulty: 'easy' | 'medium' | 'hard' =
            q.difficulty === 'easy' || q.difficulty === 'hard' ? q.difficulty : 'medium';
          return {
            id: typeof q.id === 'string' && q.id.trim() ? q.id.trim() : `q${i + 1}`,
            questionText: typeof q.questionText === 'string' ? q.questionText.trim() : '',
            questionType,
            difficulty,
            options: Array.isArray(q.options) ? q.options.map((o) => String(o).trim()).filter(Boolean).slice(0, 6) : [],
            correctAnswer: typeof q.correctAnswer === 'string' ? q.correctAnswer.trim() : '',
            explanation: typeof q.explanation === 'string' ? q.explanation.trim() : '',
          };
        })
        .filter((q) => q.questionText.length > 0)
    : [];

  const start = typeof startDate === 'string' && startDate.trim() ? startDate.trim() : new Date().toISOString().slice(0, 10);
  const end = typeof endDate === 'string' && endDate.trim() ? endDate.trim() : start;
  const pCoins = parseNonNegInt(prizeCoins, 0);
  const eCoins = parseNonNegInt(entryRewardCoins, getSettingInt('contest_join_coins', 25));

  const info = db
    .prepare(
      `INSERT INTO contests (title, description, start_date, end_date, prize_description, prize_coins, entry_reward_coins, status, questions_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?)`
    )
    .run(
      title.trim(),
      description.trim(),
      start,
      end,
      prizeDescription.trim(),
      pCoins,
      eCoins,
      JSON.stringify(sanitizedQuestions)
    );

  logAudit({
    actorUserId: req.auth!.user.id,
    actorUsername: req.auth!.user.username,
    action: 'CONTEST_CREATE',
    targetType: 'contest',
    targetId: Number(info.lastInsertRowid),
    details: `إنشاء مسابقة جديدة: ${title.trim()}${sanitizedQuestions.length > 0 ? ` (${sanitizedQuestions.length} أسئلة)` : ''}`,
  });

  res.status(201).json({ ok: true });
});

apiRouter.post('/admin/contests/:id/select-winner', requireAdmin, (req: Request, res: Response) => {
  const contestId = Number.parseInt(String(req.params.id), 10);
  if (!Number.isFinite(contestId)) {
    res.status(400).json({ error: 'معرف المسابقة غير صالح.' });
    return;
  }
  const winnerUserIdRaw = req.body?.winnerUserId ? Number.parseInt(String(req.body.winnerUserId), 10) : null;
  const winnerUserId = winnerUserIdRaw !== null && Number.isFinite(winnerUserIdRaw) ? winnerUserIdRaw : null;
  const resultNotes = typeof req.body?.resultNotes === 'string' ? req.body.resultNotes.trim() : '';
  const actor = req.auth!.user;

  const result = db.transaction(() => {
    const contest = db.prepare('SELECT * FROM contests WHERE id = ?').get(contestId) as
      | {
          id: number;
          title: string;
          prize_description: string;
          prize_coins: number;
          status: string;
        }
      | undefined;
    if (!contest) return { status: 404, error: 'المسابقة غير موجودة.' };
    if (contest.status !== 'active') {
      return { status: 409, error: 'تم إغلاق هذه المسابقة وتوثيق نتيجتها مسبقاً.' };
    }

    const entries = db
      .prepare(
        `SELECT e.user_id, u.username
         FROM contest_entries e
         JOIN users u ON u.id = e.user_id
         WHERE e.contest_id = ?`
      )
      .all(contestId) as Array<{ user_id: number; username: string }>;

    if (entries.length === 0) {
      return { status: 400, error: 'لا يوجد مشاركون في هذه المسابقة لاختيار فائز.' };
    }

    let chosen = winnerUserId ? entries.find((e) => e.user_id === winnerUserId) : undefined;
    if (!chosen) {
      chosen = entries[crypto.randomInt(0, entries.length)];
    }

    db.prepare(
      `UPDATE contests
       SET status = 'closed', winner_user_id = ?, winner_username = ?, result_notes = ?
       WHERE id = ?`
    ).run(chosen.user_id, chosen.username, resultNotes || 'تم توثيق النتيجة وإغلاق المسابقة من لوحة الإدارة.', contestId);

    if (contest.prize_coins > 0) {
      db.prepare('UPDATE users SET mayar_coins = mayar_coins + ? WHERE id = ?').run(
        contest.prize_coins,
        chosen.user_id
      );
      const updated = db.prepare('SELECT mayar_coins FROM users WHERE id = ?').get(chosen.user_id) as {
        mayar_coins: number;
      };
      db.prepare(
        `INSERT INTO transactions (user_id, type, amount, spins_delta, balance_after, description, reference_type, reference_id, created_by)
         VALUES (?, 'contest_win', ?, 0, ?, ?, 'contest', ?, ?)`
      ).run(
        chosen.user_id,
        contest.prize_coins,
        updated.mayar_coins,
        `جائزة الفوز في مسابقة: ${contest.title}`,
        contestId,
        actor.id
      );
    }

    db.prepare(
      `INSERT INTO winners (source_type, source_id, source_title, user_id, username, prize_title, coins_awarded, documented_by)
       VALUES ('contest', ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      contestId,
      contest.title,
      chosen.user_id,
      chosen.username,
      contest.prize_description,
      contest.prize_coins,
      actor.id
    );

    logAudit({
      actorUserId: actor.id,
      actorUsername: actor.username,
      action: 'CONTEST_WINNER_DOCUMENTED',
      targetType: 'contest',
      targetId: contestId,
      details: `توثيق فوز ${chosen.username} في مسابقة "${contest.title}" وإغلاقها`,
    });

    return { status: 200, winnerUsername: chosen.username };
  })();

  if ('error' in result) {
    res.status(result.status).json({ error: result.error });
    return;
  }

  res.json({ ok: true, ...result });
});

apiRouter.post('/admin/contests/:id/close', requireAdmin, (req: Request, res: Response) => {
  const contestId = Number.parseInt(String(req.params.id), 10);
  if (!Number.isFinite(contestId)) {
    res.status(400).json({ error: 'معرف المسابقة غير صالح.' });
    return;
  }
  const existing = db.prepare('SELECT id, status FROM contests WHERE id = ?').get(contestId) as
    | { id: number; status: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'المسابقة غير موجودة.' });
    return;
  }
  if (existing.status !== 'active') {
    res.status(409).json({ error: 'هذه المسابقة مغلقة بالفعل.' });
    return;
  }

  const notes = typeof req.body?.resultNotes === 'string' ? req.body.resultNotes.trim() : 'تم إغلاق المسابقة من قبل الإدارة.';
  db.prepare("UPDATE contests SET status = 'closed', result_notes = COALESCE(result_notes, ?) WHERE id = ?").run(
    notes,
    contestId
  );
  logAudit({
    actorUserId: req.auth!.user.id,
    actorUsername: req.auth!.user.username,
    action: 'CONTEST_CLOSE',
    targetType: 'contest',
    targetId: contestId,
    details: `إغلاق المسابقة رقم ${contestId}`,
  });
  res.json({ ok: true });
});

// Prizes Management
apiRouter.post('/admin/prizes', requireAdmin, (req: Request, res: Response) => {
  const { title, description, coinValue, category, addToWheel, imageUrl, activateStopMode } = req.body ?? {};
  if (typeof title !== 'string' || !title.trim()) {
    res.status(400).json({ error: 'يرجى إدخال اسم الجائزة.' });
    return;
  }
  const cleanTitle = title.trim();
  const cVal = parseNonNegInt(coinValue, 0);
  const cat = typeof category === 'string' && category.trim() ? category.trim() : 'general';
  const info = db
    .prepare('INSERT INTO prizes (title, description, coin_value, category) VALUES (?, ?, ?, ?)')
    .run(cleanTitle, typeof description === 'string' ? description.trim() : '', cVal, cat);

  let wheelSegmentId: number | null = null;
  let activatedStopMode = false;

  if (addToWheel !== false) {
    const safeImg =
      sanitizeSegmentImageUrl(imageUrl, 0, 0) ||
      '/src/assets/images/caesar_royal_trophy_1795309181123.jpg';
    const existingSeg = db
      .prepare('SELECT id FROM wheel_segments WHERE is_active = 1 AND label = ?')
      .get(cleanTitle) as { id: number } | undefined;

    if (existingSeg) {
      wheelSegmentId = existingSeg.id;
    } else {
      const maxSortRow = db
        .prepare('SELECT COALESCE(MAX(sort_order), 0) as max_sort FROM wheel_segments')
        .get() as { max_sort: number };
      const segInfo = db
        .prepare(
          'INSERT INTO wheel_segments (label, coin_reward, spins_reward, weight, color, image_url, sort_order) VALUES (?, 0, 0, 3, ?, ?, ?)'
        )
        .run(cleanTitle, '#0D2137', safeImg, (maxSortRow?.max_sort ?? 0) + 1);
      wheelSegmentId = Number(segInfo.lastInsertRowid);
    }

    if (activateStopMode === true && wheelSegmentId) {
      db.prepare(
        "INSERT OR REPLACE INTO app_settings (key, value, label, updated_at) VALUES ('wheel_forced_segment_id', ?, 'التحكم بتوقف العجلة (safe_pool / better_luck / motorcycle / screen / laptop / phone / custom:<id> / ID الخانة)', datetime('now'))"
      ).run(String(wheelSegmentId));
      activatedStopMode = true;
    }
  }

  logAudit({
    actorUserId: req.auth!.user.id,
    actorUsername: req.auth!.user.username,
    action: 'PRIZE_CREATE',
    targetType: 'prize',
    targetId: Number(info.lastInsertRowid),
    details: `إضافة جائزة: ${cleanTitle} (${cVal} كوينز)${wheelSegmentId ? ' + إضافتها لخيارات توقف العجلة' : ''}`,
  });
  res.status(201).json({
    ok: true,
    id: Number(info.lastInsertRowid),
    wheelSegmentId,
    activatedStopMode,
  });
});

apiRouter.put('/admin/prizes/:id', requireAdmin, (req: Request, res: Response) => {
  const id = Number.parseInt(String(req.params.id), 10);
  const { title, description, coinValue, category } = req.body ?? {};
  if (!Number.isFinite(id) || typeof title !== 'string' || !title.trim()) {
    res.status(400).json({ error: 'بيانات الجائزة غير صالحة.' });
    return;
  }
  const existing = db.prepare('SELECT id FROM prizes WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'الجائزة غير موجودة.' });
    return;
  }
  const cVal = parseNonNegInt(coinValue, 0);
  const cat = typeof category === 'string' && category.trim() ? category.trim() : 'general';
  db.prepare('UPDATE prizes SET title = ?, description = ?, coin_value = ?, category = ? WHERE id = ?').run(
    title.trim(),
    typeof description === 'string' ? description.trim() : '',
    cVal,
    cat,
    id
  );

  logAudit({
    actorUserId: req.auth!.user.id,
    actorUsername: req.auth!.user.username,
    action: 'PRIZE_UPDATE',
    targetType: 'prize',
    targetId: id,
    details: `تحديث الجائزة رقم ${id}: ${title.trim()} (${cVal} كوينز)`,
  });
  res.json({ ok: true });
});

apiRouter.delete('/admin/prizes/:id', requireAdmin, (req: Request, res: Response) => {
  const id = Number.parseInt(String(req.params.id), 10);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: 'معرف الجائزة غير صالح.' });
    return;
  }
  const prize = db.prepare('SELECT id FROM prizes WHERE id = ?').get(id);
  if (!prize) {
    res.status(404).json({ error: 'الجائزة غير موجودة.' });
    return;
  }

  const hasOrders = db.prepare('SELECT 1 FROM store_orders WHERE prize_id = ? LIMIT 1').get(id);
  if (hasOrders) {
    db.prepare('UPDATE prizes SET is_active = 0 WHERE id = ?').run(id);
  } else {
    db.prepare('DELETE FROM prizes WHERE id = ?').run(id);
  }

  logAudit({
    actorUserId: req.auth!.user.id,
    actorUsername: req.auth!.user.username,
    action: 'PRIZE_DELETE',
    targetType: 'prize',
    targetId: id,
    details: `${hasOrders ? 'تعطيل' : 'حذف'} الجائزة رقم ${id}`,
  });
  res.json({ ok: true });
});

// Delete a contest from Admin Console
apiRouter.delete('/admin/contests/:id', requireAdmin, (req: Request, res: Response) => {
  const contestId = Number.parseInt(String(req.params.id), 10);
  if (!Number.isFinite(contestId)) {
    res.status(400).json({ error: 'معرف المسابقة غير صالح.' });
    return;
  }
  const existing = db.prepare('SELECT id, title FROM contests WHERE id = ?').get(contestId) as
    | { id: number; title: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'المسابقة غير موجودة.' });
    return;
  }
  db.prepare('DELETE FROM contests WHERE id = ?').run(contestId);
  logAudit({
    actorUserId: req.auth!.user.id,
    actorUsername: req.auth!.user.username,
    action: 'CONTEST_DELETE',
    targetType: 'contest',
    targetId: contestId,
    details: `حذف المسابقة: ${existing.title}`,
  });
  res.json({ ok: true });
});

// Manual Winners Management (registered player OR custom winner name)
apiRouter.post('/admin/winners', requireAdmin, (req: Request, res: Response) => {
  const { userId, winnerName, sourceTitle, prizeTitle, prizeType, coinsAwarded, creditToWallet } =
    req.body ?? {};
  const cleanSourceTitle = typeof sourceTitle === 'string' ? sourceTitle.trim() : '';
  const cleanPrizeTitle = typeof prizeTitle === 'string' ? prizeTitle.trim() : '';
  const cleanPrizeType = typeof prizeType === 'string' ? prizeType.trim() : '';
  const cleanWinnerName = typeof winnerName === 'string' ? winnerName.trim() : '';
  const coins = parseNonNegInt(coinsAwarded, 0);
  const parsedUserId =
    userId !== undefined && userId !== null && String(userId).trim() !== ''
      ? Number.parseInt(String(userId), 10)
      : null;

  if (!cleanSourceTitle || !cleanPrizeTitle) {
    res.status(400).json({ error: 'يرجى إدخال اسم المسابقة/الحدث واسم الجائزة.' });
    return;
  }
  if (!parsedUserId && !cleanWinnerName) {
    res.status(400).json({ error: 'يرجى اختيار لاعب مسجل أو كتابة اسم الفائز.' });
    return;
  }

  const actor = req.auth!.user;
  const result = db.transaction(() => {
    let targetUserId: number | null = null;
    let finalUsername = cleanWinnerName;

    if (parsedUserId && Number.isFinite(parsedUserId)) {
      const player = db
        .prepare('SELECT id, username, mayar_coins FROM users WHERE id = ?')
        .get(parsedUserId) as { id: number; username: string; mayar_coins: number } | undefined;
      if (!player) {
        return { status: 404, error: 'اللاعب المحدد غير موجود.' };
      }
      targetUserId = player.id;
      finalUsername = cleanWinnerName || player.username;

      if (creditToWallet !== false && coins > 0) {
        db.prepare('UPDATE users SET mayar_coins = mayar_coins + ? WHERE id = ?').run(coins, player.id);
        const updated = db
          .prepare('SELECT mayar_coins FROM users WHERE id = ?')
          .get(player.id) as { mayar_coins: number };
        db.prepare(
          `INSERT INTO transactions (user_id, type, amount, spins_delta, balance_after, description, reference_type, reference_id, created_by)
           VALUES (?, 'contest_win', ?, 0, ?, ?, 'manual_winner', 0, ?)`
        ).run(
          player.id,
          coins,
          updated.mayar_coins,
          `جائزة فائز موثق (${cleanSourceTitle}): ${cleanPrizeTitle}`,
          actor.id
        );
      }
    }

    const info = db
      .prepare(
        `INSERT INTO winners (source_type, source_id, source_title, user_id, username, prize_title, prize_type, coins_awarded, documented_by)
         VALUES ('manual', 0, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        cleanSourceTitle,
        targetUserId,
        finalUsername,
        cleanPrizeTitle,
        cleanPrizeType,
        coins,
        actor.id
      );

    logAudit({
      actorUserId: actor.id,
      actorUsername: actor.username,
      action: 'WINNER_MANUAL_ADD',
      targetType: 'winner',
      targetId: Number(info.lastInsertRowid),
      details: `إضافة فائز إلى السجل: ${finalUsername} — ${cleanSourceTitle} — الجائزة: ${cleanPrizeTitle}${cleanPrizeType ? ` (${cleanPrizeType})` : ''}${coins > 0 ? ` (${coins} كوينز)` : ''}`,
    });

    return {
      status: 201,
      winner: {
        id: Number(info.lastInsertRowid),
        username: finalUsername,
        sourceTitle: cleanSourceTitle,
        prizeTitle: cleanPrizeTitle,
        prizeType: cleanPrizeType,
        coinsAwarded: coins,
      },
    };
  })();

  if ('error' in result) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.status(201).json({ ok: true, winner: result.winner });
});

apiRouter.delete('/admin/winners/:id', requireAdmin, (req: Request, res: Response) => {
  const id = Number.parseInt(String(req.params.id), 10);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: 'معرف الفائز غير صالح.' });
    return;
  }
  const existing = db.prepare('SELECT id, username, source_title FROM winners WHERE id = ?').get(id) as
    | { id: number; username: string; source_title: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'سجل الفائز غير موجود.' });
    return;
  }
  db.prepare('DELETE FROM winners WHERE id = ?').run(id);
  logAudit({
    actorUserId: req.auth!.user.id,
    actorUsername: req.auth!.user.username,
    action: 'WINNER_DELETE',
    targetType: 'winner',
    targetId: id,
    details: `حذف سجل الفائز: ${existing.username} (${existing.source_title})`,
  });
  res.json({ ok: true });
});

// Universal Admin Raffle Draw Endpoint ("سحب القرعة لاختيار الفائزين")
apiRouter.post('/admin/raffle/draw', requireAdmin, (req: Request, res: Response) => {
  const {
    sourceMode,
    sourceId,
    customNames,
    eventTitle,
    prizeTitle,
    prizeType,
    coinsAwarded,
    winnerCount,
    creditCoins,
    closeSourceAfterDraw,
    fallbackToAllPlayersIfEmpty,
  } = req.body ?? {};

  const mode: 'contest' | 'draw' | 'all_players' | 'custom_names' =
    sourceMode === 'contest' ||
    sourceMode === 'draw' ||
    sourceMode === 'custom_names'
      ? sourceMode
      : 'all_players';

  const requestedCount = Math.min(Math.max(parseNonNegInt(winnerCount, 1), 1), 20);
  const coins = parseNonNegInt(coinsAwarded, 0);
  const cleanPrizeType = typeof prizeType === 'string' ? prizeType.trim() : '';
  const shouldCredit = creditCoins !== false;
  const shouldCloseSource = closeSourceAfterDraw !== false;
  const actor = req.auth!.user;

  const result = db.transaction(() => {
    let resolvedTitle = typeof eventTitle === 'string' ? eventTitle.trim() : '';
    let resolvedPrizeTitle = typeof prizeTitle === 'string' ? prizeTitle.trim() : '';
    let resolvedCoins = coins;
    let sourceTypeTag = 'raffle';
    let targetSourceId = 0;

    let candidates: Array<{ userId: number | null; username: string }> = [];

    if (mode === 'contest') {
      const cId = Number.parseInt(String(sourceId ?? ''), 10);
      if (!Number.isFinite(cId)) {
        return { status: 400, error: 'يرجى اختيار المسابقة المراد سحب القرعة لها.' };
      }
      const contest = db.prepare('SELECT * FROM contests WHERE id = ?').get(cId) as
        | {
            id: number;
            title: string;
            prize_description: string;
            prize_coins: number;
            status: string;
          }
        | undefined;
      if (!contest) {
        return { status: 404, error: 'المسابقة المحددة غير موجودة.' };
      }
      targetSourceId = contest.id;
      sourceTypeTag = 'contest';
      if (!resolvedTitle) resolvedTitle = contest.title;
      if (!resolvedPrizeTitle) resolvedPrizeTitle = contest.prize_description;
      if (coinsAwarded === undefined || coinsAwarded === null || String(coinsAwarded).trim() === '') {
        resolvedCoins = contest.prize_coins;
      }

      const contestEntries = db
        .prepare(
          `SELECT e.user_id AS userId, u.username
           FROM contest_entries e
           JOIN users u ON u.id = e.user_id
           WHERE e.contest_id = ? AND u.is_active = 1`
        )
        .all(contest.id) as Array<{ userId: number; username: string }>;

      if (contestEntries.length > 0) {
        candidates = contestEntries;
      } else if (fallbackToAllPlayersIfEmpty) {
        candidates = db
          .prepare("SELECT id AS userId, username FROM users WHERE is_active = 1 AND role = 'player'")
          .all() as Array<{ userId: number; username: string }>;
        if (candidates.length === 0) {
          candidates = db
            .prepare('SELECT id AS userId, username FROM users WHERE is_active = 1')
            .all() as Array<{ userId: number; username: string }>;
        }
      } else {
        return {
          status: 400,
          error: 'لا يوجد مشاركون منضمون في هذه المسابقة بعد. فعّل خيار السحب من جميع اللاعبين أو اختر مصدراً آخر.',
        };
      }
    } else if (mode === 'draw') {
      const dId = Number.parseInt(String(sourceId ?? ''), 10);
      if (!Number.isFinite(dId)) {
        return { status: 400, error: 'يرجى اختيار القرعة المراد سحبها.' };
      }
      const draw = db.prepare('SELECT * FROM daily_draws WHERE id = ?').get(dId) as
        | {
            id: number;
            title: string;
            draw_type: string;
            prize_title: string;
            prize_coins: number;
            status: string;
          }
        | undefined;
      if (!draw) {
        return { status: 404, error: 'القرعة المحددة غير موجودة.' };
      }
      targetSourceId = draw.id;
      sourceTypeTag = draw.draw_type === 'additional' ? 'additional_draw' : 'daily_draw';
      if (!resolvedTitle) resolvedTitle = draw.title;
      if (!resolvedPrizeTitle) resolvedPrizeTitle = draw.prize_title;
      if (coinsAwarded === undefined || coinsAwarded === null || String(coinsAwarded).trim() === '') {
        resolvedCoins = draw.prize_coins;
      }

      const drawEntries = db
        .prepare(
          `SELECT e.user_id AS userId, u.username
           FROM daily_draw_entries e
           JOIN users u ON u.id = e.user_id
           WHERE e.draw_id = ? AND u.is_active = 1`
        )
        .all(draw.id) as Array<{ userId: number; username: string }>;

      if (drawEntries.length > 0) {
        candidates = drawEntries;
      } else if (fallbackToAllPlayersIfEmpty) {
        candidates = db
          .prepare("SELECT id AS userId, username FROM users WHERE is_active = 1 AND role = 'player'")
          .all() as Array<{ userId: number; username: string }>;
        if (candidates.length === 0) {
          candidates = db
            .prepare('SELECT id AS userId, username FROM users WHERE is_active = 1')
            .all() as Array<{ userId: number; username: string }>;
        }
      } else {
        return {
          status: 400,
          error: 'لا يوجد مشاركون في هذه القرعة بعد. فعّل خيار السحب من جميع اللاعبين أو اختر مصدراً آخر.',
        };
      }
    } else if (mode === 'all_players') {
      candidates = db
        .prepare("SELECT id AS userId, username FROM users WHERE is_active = 1 AND role = 'player'")
        .all() as Array<{ userId: number; username: string }>;
      if (candidates.length === 0) {
        candidates = db
          .prepare('SELECT id AS userId, username FROM users WHERE is_active = 1')
          .all() as Array<{ userId: number; username: string }>;
      }
      if (!resolvedTitle) resolvedTitle = 'قرعة قيصر العامة';
    } else {
      const rawNames = Array.isArray(customNames)
        ? customNames.map((n) => String(n).trim()).filter(Boolean)
        : [];
      const uniqueNames = Array.from(new Set(rawNames));
      candidates = uniqueNames.map((name) => ({ userId: null, username: name }));
      if (!resolvedTitle) resolvedTitle = 'قرعة خاصة من لوحة التحكم';
    }

    if (!resolvedTitle) resolvedTitle = 'قرعة قيصر الرسمية';
    if (!resolvedPrizeTitle) resolvedPrizeTitle = 'جائزة مسابقة قيصر';

    if (candidates.length === 0) {
      return { status: 400, error: 'لا يوجد مشاركون مؤهلون لإجراء القرعة.' };
    }

    // Cryptographically fair Fisher-Yates selection
    const pool = [...candidates];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = crypto.randomInt(0, i + 1);
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const chosenList = pool.slice(0, Math.min(requestedCount, pool.length));
    const seedHash = crypto
      .createHash('sha256')
      .update(`${mode}:${targetSourceId}:${Date.now()}:${crypto.randomBytes(16).toString('hex')}`)
      .digest('hex')
      .slice(0, 16)
      .toUpperCase();

    const recordedWinners: Array<{
      id: number;
      userId: number | null;
      username: string;
      prizeTitle: string;
      prizeType: string;
      coinsAwarded: number;
    }> = [];

    for (const chosen of chosenList) {
      if (chosen.userId && shouldCredit && resolvedCoins > 0) {
        db.prepare('UPDATE users SET mayar_coins = mayar_coins + ? WHERE id = ?').run(
          resolvedCoins,
          chosen.userId
        );
        const updated = db
          .prepare('SELECT mayar_coins FROM users WHERE id = ?')
          .get(chosen.userId) as { mayar_coins: number };
        db.prepare(
          `INSERT INTO transactions (user_id, type, amount, spins_delta, balance_after, description, reference_type, reference_id, created_by)
           VALUES (?, 'draw_win', ?, 0, ?, ?, ?, ?, ?)`
        ).run(
          chosen.userId,
          resolvedCoins,
          updated.mayar_coins,
          `فوز بالقرعة (${resolvedTitle} - ${seedHash})`,
          sourceTypeTag,
          targetSourceId,
          actor.id
        );
      }

      const wInfo = db
        .prepare(
          `INSERT INTO winners (source_type, source_id, source_title, user_id, username, prize_title, prize_type, coins_awarded, documented_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          sourceTypeTag,
          targetSourceId,
          resolvedTitle,
          chosen.userId,
          chosen.username,
          resolvedPrizeTitle,
          cleanPrizeType,
          resolvedCoins,
          actor.id
        );

      recordedWinners.push({
        id: Number(wInfo.lastInsertRowid),
        userId: chosen.userId,
        username: chosen.username,
        prizeTitle: resolvedPrizeTitle,
        prizeType: cleanPrizeType,
        coinsAwarded: resolvedCoins,
      });
    }

    if (mode === 'contest' && shouldCloseSource && targetSourceId > 0) {
      const winnerSummary = chosenList.map((c) => c.username).join('، ');
      db.prepare(
        `UPDATE contests
         SET status = 'closed',
             winner_user_id = COALESCE(?, winner_user_id),
             winner_username = ?,
             result_notes = ?
         WHERE id = ?`
      ).run(
        chosenList[0]?.userId ?? null,
        winnerSummary,
        `تم اختيار الفائزين بسحب القرعة (${seedHash})`,
        targetSourceId
      );
    }

    if (mode === 'draw' && shouldCloseSource && targetSourceId > 0) {
      const winnerSummary = chosenList.map((c) => c.username).join('، ');
      db.prepare(
        `UPDATE daily_draws
         SET status = 'completed',
             winner_user_id = COALESCE(?, winner_user_id),
             winner_username = ?,
             draw_seed_hash = ?,
             completed_at = datetime('now')
         WHERE id = ?`
      ).run(chosenList[0]?.userId ?? null, winnerSummary, seedHash, targetSourceId);
    }

    logAudit({
      actorUserId: actor.id,
      actorUsername: actor.username,
      action: 'RAFFLE_DRAW_EXECUTED',
      targetType: sourceTypeTag,
      targetId: targetSourceId,
      details: `سحب قرعة "${resolvedTitle}" (${seedHash}) — الجائزة: ${resolvedPrizeTitle} — الفائزون (${chosenList.length}): ${chosenList.map((c) => c.username).join('، ')}`,
    });

    return {
      status: 200,
      seedHash,
      eventTitle: resolvedTitle,
      prizeTitle: resolvedPrizeTitle,
      prizeType: cleanPrizeType,
      coinsAwarded: resolvedCoins,
      totalPoolCount: candidates.length,
      winners: recordedWinners,
    };
  })();

  if ('error' in result) {
    res.status(result.status).json({ error: result.error });
    return;
  }

  res.json({ ok: true, ...result });
});

// Surveys & Tasks Management
apiRouter.post('/admin/surveys', requireAdmin, (req: Request, res: Response) => {
  const { title, description, rewardCoins, questionText, options } = req.body ?? {};
  if (typeof title !== 'string' || !title.trim() || typeof questionText !== 'string' || !questionText.trim()) {
    res.status(400).json({ error: 'يرجى إدخال عنوان الاستبيان ونص السؤال.' });
    return;
  }
  const opts = Array.isArray(options)
    ? options.map((o) => String(o).trim()).filter(Boolean)
    : String(options || '')
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

  if (opts.length < 2) {
    res.status(400).json({ error: 'يجب توفير خيارين على الأقل للاستبيان.' });
    return;
  }

  const coins = parseNonNegInt(rewardCoins, 40);
  const questions = [{ id: 'q1', question: questionText.trim(), options: opts }];
  const info = db
    .prepare(
      'INSERT INTO surveys (title, description, questions_json, reward_coins, is_active) VALUES (?, ?, ?, ?, 1)'
    )
    .run(title.trim(), typeof description === 'string' ? description.trim() : '', JSON.stringify(questions), coins);

  logAudit({
    actorUserId: req.auth!.user.id,
    actorUsername: req.auth!.user.username,
    action: 'SURVEY_CREATE',
    targetType: 'survey',
    targetId: Number(info.lastInsertRowid),
    details: `إنشاء استبيان: ${title.trim()} (${coins} كوينز)`,
  });
  res.status(201).json({ ok: true });
});

apiRouter.patch('/admin/surveys/:id', requireAdmin, (req: Request, res: Response) => {
  const id = Number.parseInt(String(req.params.id), 10);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: 'معرف الاستبيان غير صالح.' });
    return;
  }
  const current = db.prepare('SELECT is_active FROM surveys WHERE id = ?').get(id) as { is_active: number } | undefined;
  if (!current) {
    res.status(404).json({ error: 'الاستبيان غير موجود.' });
    return;
  }
  db.prepare('UPDATE surveys SET is_active = ? WHERE id = ?').run(current.is_active === 1 ? 0 : 1, id);
  res.json({ ok: true });
});

apiRouter.post('/admin/tasks', requireAdmin, (req: Request, res: Response) => {
  const { title, description, rewardCoins, rewardSpins } = req.body ?? {};
  if (typeof title !== 'string' || !title.trim()) {
    res.status(400).json({ error: 'يرجى إدخال عنوان المهمة.' });
    return;
  }
  const coins = parseNonNegInt(rewardCoins, 30);
  const spins = parseNonNegInt(rewardSpins, 1);
  if (coins === 0 && spins === 0) {
    res.status(400).json({ error: 'يجب تحديد مكافأة كوينز أو فرص عجلة أكبر من صفر للمهمة.' });
    return;
  }
  const info = db
    .prepare(
      "INSERT INTO tasks (title, description, task_code, reward_coins, reward_spins, is_active) VALUES (?, ?, 'custom', ?, ?, 1)"
    )
    .run(title.trim(), typeof description === 'string' ? description.trim() : '', coins, spins);

  logAudit({
    actorUserId: req.auth!.user.id,
    actorUsername: req.auth!.user.username,
    action: 'TASK_CREATE',
    targetType: 'task',
    targetId: Number(info.lastInsertRowid),
    details: `إنشاء مهمة جديدة: ${title.trim()} (${coins} كوينز، ${spins} فرص)`,
  });
  res.status(201).json({ ok: true });
});

apiRouter.patch('/admin/tasks/:id', requireAdmin, (req: Request, res: Response) => {
  const id = Number.parseInt(String(req.params.id), 10);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: 'معرف المهمة غير صالح.' });
    return;
  }
  const current = db.prepare('SELECT is_active FROM tasks WHERE id = ?').get(id) as { is_active: number } | undefined;
  if (!current) {
    res.status(404).json({ error: 'المهمة غير موجودة.' });
    return;
  }
  db.prepare('UPDATE tasks SET is_active = ? WHERE id = ?').run(current.is_active === 1 ? 0 : 1, id);
  res.json({ ok: true });
});

// Admin Promo Codes Management
apiRouter.post('/admin/promo-codes', requireAdmin, (req: Request, res: Response) => {
  const { code, title, rewardCoins, rewardSpins, maxUses, expiresAt } = req.body ?? {};
  const cleanCode = typeof code === 'string' ? code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '') : '';
  if (!cleanCode || cleanCode.length < 3 || cleanCode.length > 32) {
    res.status(400).json({ error: 'يجب أن يتكون الكود من 3 إلى 32 حرفاً أو رقماً إنجليزياً (A-Z, 0-9).' });
    return;
  }
  const cleanTitle = typeof title === 'string' && title.trim() ? title.trim() : `كود ${cleanCode}`;
  const coins = parseNonNegInt(rewardCoins, 50);
  const spins = parseNonNegInt(rewardSpins, 0);
  const maxU = Math.max(1, parseNonNegInt(maxUses, 100));
  const exp = typeof expiresAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(expiresAt.trim()) ? expiresAt.trim() : null;

  if (coins === 0 && spins === 0) {
    res.status(400).json({ error: 'يجب تحديد مكافأة كوينز أو فرص عجلة أكبر من صفر.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM promo_codes WHERE UPPER(code) = ?').get(cleanCode);
  if (existing) {
    res.status(409).json({ error: 'هذا الكود مسجل مسبقاً. اختر كوداً مختلفاً.' });
    return;
  }

  const info = db
    .prepare(
      `INSERT INTO promo_codes (code, title, reward_coins, reward_spins, max_uses, expires_at, is_active, created_by)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
    )
    .run(cleanCode, cleanTitle, coins, spins, maxU, exp, req.auth!.user.id);

  logAudit({
    actorUserId: req.auth!.user.id,
    actorUsername: req.auth!.user.username,
    action: 'PROMO_CREATE',
    targetType: 'promo_code',
    targetId: Number(info.lastInsertRowid),
    details: `إنشاء كود هدية ${cleanCode} (${coins} كوينز، ${spins} فرص، حد أقصى ${maxU})`,
  });

  res.status(201).json({ ok: true });
});

apiRouter.patch('/admin/promo-codes/:id', requireAdmin, (req: Request, res: Response) => {
  const id = Number.parseInt(String(req.params.id), 10);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: 'معرف الكود الترويجي غير صالح.' });
    return;
  }
  const current = db.prepare('SELECT is_active FROM promo_codes WHERE id = ?').get(id) as
    | { is_active: number }
    | undefined;
  if (!current) {
    res.status(404).json({ error: 'كود الهدية غير موجود.' });
    return;
  }
  db.prepare('UPDATE promo_codes SET is_active = ? WHERE id = ?').run(current.is_active === 1 ? 0 : 1, id);
  res.json({ ok: true });
});

// App Settings
apiRouter.put('/admin/settings', requireAdmin, (req: Request, res: Response) => {
  const updates = req.body?.settings;
  if (!updates || typeof updates !== 'object') {
    res.status(400).json({ error: 'بيانات الإعدادات غير صالحة.' });
    return;
  }

  const updateStmt = db.prepare(
    "UPDATE app_settings SET value = ?, updated_at = datetime('now') WHERE key = ?"
  );

  db.transaction(() => {
    for (const [key, val] of Object.entries(updates)) {
      if (typeof val === 'string' || typeof val === 'number') {
        updateStmt.run(String(val).trim(), key);
      }
    }
    logAudit({
      actorUserId: req.auth!.user.id,
      actorUsername: req.auth!.user.username,
      action: 'ADMIN_UPDATE_SETTINGS',
      targetType: 'app_settings',
      details: `تحديث إعدادات المنصة وقيم المكافآت (${Object.keys(updates).join(', ')})`,
    });
  })();

  res.json({ ok: true, message: 'تم حفظ إعدادات المنصة بنجاح.' });
});

apiRouter.get('/admin/sms-status', requireAdmin, (_req: Request, res: Response) => {
  const cfg = getSmsConfig();
  res.json({
    configured: cfg.configured,
    activeProvider: cfg.activeProvider,
    supportedProviders: [
      { id: 'webhook', label: 'Webhook مخصص', envVars: ['SMS_WEBHOOK_URL', 'SMS_WEBHOOK_TOKEN'] },
      { id: 'twilio', label: 'Twilio', envVars: ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_FROM_NUMBER'] },
      { id: 'vonage', label: 'Vonage (Nexmo)', envVars: ['VONAGE_API_KEY', 'VONAGE_API_SECRET', 'VONAGE_FROM'] },
      { id: 'textbelt', label: 'Textbelt', envVars: ['TEXTBELT_API_KEY'] },
    ],
  });
});

apiRouter.post('/admin/sms-test', requireAdmin, asyncHandler(async (req: Request, res: Response) => {
  const rawPhone = typeof req.body?.phone === 'string' ? req.body.phone : '';
  const cleanPhone = normalizePhone(rawPhone);
  if (!isValidPhone(cleanPhone)) {
    res.status(400).json({ error: 'يرجى إدخال رقم هاتف دولي أو محلي صالح (8 إلى 15 رقماً).' });
    return;
  }

  const cfg = getSmsConfig();
  if (!cfg.configured) {
    res.status(400).json({
      error: 'لم يتم ضبط أي مزود SMS في متغيرات بيئة الخادم (Secrets) بعد.',
    });
    return;
  }

  const testCode = String(crypto.randomInt(100000, 1000000));
  const result = await dispatchSmsOtp(cleanPhone, testCode, 'login');
  if (!result.delivered) {
    res.status(502).json({
      error: `تعذر إرسال رسالة الاختبار عبر المزود المُعد (${result.provider})${
        result.errorDetail ? `: ${result.errorDetail}` : '. تأكد من صحة بيانات الاتصال ورصيد المزود.'
      }`,
    });
    return;
  }

  logAudit({
    actorUserId: req.auth!.user.id,
    actorUsername: req.auth!.user.username,
    action: 'ADMIN_SMS_TEST',
    targetType: 'sms_gateway',
    details: `إرسال رسالة SMS تجريبية بنجاح عبر (${result.provider})`,
  });

  res.json({
    ok: true,
    provider: result.provider,
    message: `تم إرسال رسالة SMS تجريبية بنجاح إلى ${cleanPhone}.`,
  });
}));

// Word & Excel Exports
apiRouter.get('/admin/export/excel', requireAdmin, async (req: Request, res: Response) => {
  try {
    const buffer = await generateExcelReport();
    logAudit({
      actorUserId: req.auth!.user.id,
      actorUsername: req.auth!.user.username,
      action: 'EXPORT_EXCEL',
      targetType: 'report',
      details: 'تصدير التقرير الإداري بصيغة Excel (.xlsx)',
    });
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="caesar-report-${new Date().toISOString().slice(0, 10)}.xlsx"`
    );
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: 'تعذر إنشاء ملف Excel حالياً.' });
  }
});

apiRouter.get('/admin/export/word', requireAdmin, async (req: Request, res: Response) => {
  try {
    const buffer = await generateWordReport();
    logAudit({
      actorUserId: req.auth!.user.id,
      actorUsername: req.auth!.user.username,
      action: 'EXPORT_WORD',
      targetType: 'report',
      details: 'تصدير التقرير الإداري بصيغة Word (.docx)',
    });
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="caesar-report-${new Date().toISOString().slice(0, 10)}.docx"`
    );
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: 'تعذر إنشاء ملف Word حالياً.' });
  }
});

// ============================================================================
// CAESAR TV: LIVE SATELLITE CHANNELS & SAFE HLS PROXY
// ============================================================================

apiRouter.get('/tv/channels', async (req: Request, res: Response) => {
  try {
    const scope = typeof req.query.scope === 'string' ? req.query.scope : 'arabic';
    const category = typeof req.query.category === 'string' ? req.query.category : 'all';
    const quality = typeof req.query.quality === 'string' ? req.query.quality : 'all';
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const page = Number.parseInt(String(req.query.page ?? '1'), 10) || 1;
    const limit = Number.parseInt(String(req.query.limit ?? '120'), 10) || 120;

    const result = await queryTvChannels({ scope, category, quality, q, page, limit });
    res.json({
      ...result,
      categories: TV_CATEGORIES,
    });
  } catch (err) {
    res.status(500).json({ error: 'تعذر تحميل قائمة القنوات الفضائية حالياً.' });
  }
});

apiRouter.get('/tv/proxy', asyncHandler(async (req: Request, res: Response) => {
  await handleTvStreamProxy(req, res);
}));

apiRouter.get('/tv/favorites', requireAuth, (req: Request, res: Response) => {
  const rows = db
    .prepare('SELECT channel_key, channel_json FROM tv_favorites WHERE user_id = ? ORDER BY id DESC')
    .all(req.auth!.user.id) as Array<{ channel_key: string; channel_json: string }>;

  const favorites = rows
    .map((r) => safeParseJson<Record<string, unknown> | null>(r.channel_json, null))
    .filter(Boolean);

  res.json({ favorites });
});

apiRouter.post('/tv/favorites/toggle', requireAuth, (req: Request, res: Response) => {
  const ch = req.body?.channel;
  if (!ch || typeof ch !== 'object' || typeof ch.id !== 'string' || typeof ch.streamUrl !== 'string') {
    res.status(400).json({ error: 'بيانات القناة غير صالحة.' });
    return;
  }
  if (!isBasicSafeHttpUrl(ch.streamUrl)) {
    res.status(400).json({ error: 'رابط البث غير صالح.' });
    return;
  }

  const channelKey = String(ch.id).slice(0, 64);
  const userId = req.auth!.user.id;
  const existing = db
    .prepare('SELECT id FROM tv_favorites WHERE user_id = ? AND channel_key = ?')
    .get(userId, channelKey) as { id: number } | undefined;

  if (existing) {
    db.prepare('DELETE FROM tv_favorites WHERE id = ?').run(existing.id);
    res.json({ ok: true, isFavorite: false });
    return;
  }

  const sanitized = {
    id: channelKey,
    name: typeof ch.name === 'string' ? ch.name.slice(0, 120) : 'قناة فضائية',
    category: typeof ch.category === 'string' ? ch.category.slice(0, 40) : 'general',
    categoryLabel: typeof ch.categoryLabel === 'string' ? ch.categoryLabel.slice(0, 40) : 'عامة',
    language: ch.language === 'global' ? 'global' : 'ara',
    country: typeof ch.country === 'string' ? ch.country.slice(0, 12) : '',
    quality: typeof ch.quality === 'string' ? ch.quality.slice(0, 16) : '',
    logoUrl: typeof ch.logoUrl === 'string' && isBasicSafeHttpUrl(ch.logoUrl) ? ch.logoUrl : '',
    streamUrl: ch.streamUrl,
    requiresProxy: Boolean(ch.requiresProxy),
    isFeatured: Boolean(ch.isFeatured),
    isCustom: Boolean(ch.isCustom),
  };

  db.prepare(
    'INSERT OR IGNORE INTO tv_favorites (user_id, channel_key, channel_json) VALUES (?, ?, ?)'
  ).run(userId, channelKey, JSON.stringify(sanitized));
  res.json({ ok: true, isFavorite: true });
});

apiRouter.post('/admin/tv/channels', requireAdmin, asyncHandler(async (req: Request, res: Response) => {
  const { name, category, language, country, logoUrl, streamUrl, isFeatured } = req.body ?? {};
  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanStreamUrl = typeof streamUrl === 'string' ? streamUrl.trim() : '';
  const cleanLogoUrl = typeof logoUrl === 'string' ? logoUrl.trim() : '';

  if (!cleanName || cleanName.length > 100) {
    res.status(400).json({ error: 'يرجى إدخال اسم القناة الفضائية.' });
    return;
  }

  try {
    await assertSafePublicHttpUrl(cleanStreamUrl);
    if (cleanLogoUrl) {
      await assertSafePublicHttpUrl(cleanLogoUrl);
    }
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'رابط بث القناة غير صالح.',
    });
    return;
  }

  const validCat = TV_CATEGORIES.some((c) => c.key === category && c.key !== 'all')
    ? String(category)
    : 'general';
  const lang = language === 'global' ? 'global' : 'ara';
  const cleanCountry = typeof country === 'string' ? country.trim().toUpperCase().slice(0, 8) : '';

  try {
    const info = db
      .prepare(
        `INSERT INTO tv_channels (name, category, language, country, logo_url, stream_url, is_featured, is_active, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0)`
      )
      .run(cleanName, validCat, lang, cleanCountry, cleanLogoUrl, cleanStreamUrl, isFeatured ? 1 : 0);

    invalidateTvCatalogCache();

    logAudit({
      actorUserId: req.auth!.user.id,
      actorUsername: req.auth!.user.username,
      action: 'TV_CHANNEL_ADD',
      targetType: 'tv_channel',
      targetId: Number(info.lastInsertRowid),
      details: `إضافة قناة فضائية إلى قيصر TV: ${cleanName}`,
    });
    res.status(201).json({ ok: true, id: Number(info.lastInsertRowid) });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      res.status(409).json({ error: 'رابط البث الخاص بهذه القناة مضاف مسبقاً.' });
      return;
    }
    throw err;
  }
}));

apiRouter.delete('/admin/tv/channels/:id', requireAdmin, (req: Request, res: Response) => {
  const id = Number.parseInt(String(req.params.id), 10);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: 'معرف القناة غير صالح.' });
    return;
  }
  const row = db.prepare('SELECT name FROM tv_channels WHERE id = ?').get(id) as
    | { name: string }
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'القناة غير موجودة.' });
    return;
  }
  db.prepare('DELETE FROM tv_channels WHERE id = ?').run(id);
  invalidateTvCatalogCache();
  logAudit({
    actorUserId: req.auth!.user.id,
    actorUsername: req.auth!.user.username,
    action: 'TV_CHANNEL_DELETE',
    targetType: 'tv_channel',
    targetId: id,
    details: `حذف قناة من قيصر TV: ${row.name}`,
  });
  res.json({ ok: true });
});

apiRouter.post('/admin/tv/refresh', requireAdmin, asyncHandler(async (_req: Request, res: Response) => {
  await refreshTvCatalog(true);
  res.json({ ok: true, message: 'تم تحديث قائمة القنوات الفضائية المباشرة بنجاح.' });
}));

// ============================================================================
// CAESAR TV VOD: MOVIES & SERIES LIBRARY (ARABIC, FOREIGN, DUBBED)
// ============================================================================

apiRouter.get('/tv/vod', (req: Request, res: Response) => {
  const kind = typeof req.query.kind === 'string' ? req.query.kind : 'all';
  const origin = typeof req.query.origin === 'string' ? req.query.origin : 'all';
  const genre = typeof req.query.genre === 'string' ? req.query.genre : 'all';
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  const sort = typeof req.query.sort === 'string' ? req.query.sort : 'featured';
  const page = Number.parseInt(String(req.query.page ?? '1'), 10) || 1;
  const limit = Number.parseInt(String(req.query.limit ?? '36'), 10) || 36;

  const data = queryVodCatalog({ kind, origin, genre, q, sort, page, limit });
  res.json(data);
});

apiRouter.get('/tv/vod/subtitles/:slug.vtt', (req: Request, res: Response) => {
  const slug = String(req.params.slug || '').trim();
  const s = typeof req.query.s === 'string' ? req.query.s : undefined;
  const e = typeof req.query.e === 'string' ? req.query.e : undefined;
  const vtt = buildVodArabicVtt(slug, s, e);
  res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(vtt);
});

apiRouter.get('/tv/vod/user/library', requireAuth, (req: Request, res: Response) => {
  ensureVodSeeded();
  const userId = req.auth!.user.id;
  const watchlistRows = db
    .prepare(
      `SELECT v.*,
              (SELECT COUNT(DISTINCT e.season_number) FROM vod_episodes e WHERE e.vod_id = v.id) as seasons_count,
              (SELECT COUNT(*) FROM vod_episodes e WHERE e.vod_id = v.id) as episodes_count
       FROM vod_watchlist w
       JOIN vod_titles v ON v.id = w.vod_id
       WHERE w.user_id = ? AND v.is_active = 1
       ORDER BY w.id DESC`
    )
    .all(userId) as Array<Record<string, unknown>>;

  const progressRows = db
    .prepare(
      `SELECT p.vod_id, p.episode_id, p.season_number, p.episode_number, p.position_seconds, p.duration_seconds, p.updated_at,
              v.title_ar, v.kind, v.origin_label, v.poster_url, v.quality
       FROM vod_progress p
       JOIN vod_titles v ON v.id = p.vod_id
       WHERE p.user_id = ? AND v.is_active = 1
       ORDER BY p.updated_at DESC
       LIMIT 24`
    )
    .all(userId);

  const watchlist = watchlistRows.map((row) => ({
    id: row.id,
    slug: row.slug,
    titleAr: row.title_ar,
    titleOrig: row.title_orig,
    kind: row.kind,
    origin: row.origin,
    originLabel: row.origin_label,
    genre: row.genre,
    genreLabel: row.genre_label,
    year: row.year,
    durationMins: row.duration_mins,
    rating: Number(row.rating),
    quality: row.quality,
    country: row.country,
    languageLabel: row.language_label,
    dubbingOrSub: row.dubbing_or_sub,
    director: row.director,
    castText: row.cast_text,
    synopsis: row.synopsis,
    posterUrl: row.poster_url,
    backdropUrl: row.backdrop_url,
    streamUrl: row.stream_url,
    subtitleUrl: row.subtitle_url,
    isFeatured: row.is_featured === 1,
    viewsCount: row.views_count,
    seasonsCount: row.seasons_count ?? 0,
    episodesCount: row.episodes_count ?? 0,
  }));

  res.json({ watchlist, progress: progressRows });
});

apiRouter.post('/tv/vod/watchlist/toggle', requireAuth, (req: Request, res: Response) => {
  const vodId = Number.parseInt(String(req.body?.vodId ?? ''), 10);
  if (!Number.isFinite(vodId)) {
    res.status(400).json({ error: 'معرف العمل غير صالح.' });
    return;
  }
  const userId = req.auth!.user.id;
  const exists = db
    .prepare('SELECT id FROM vod_watchlist WHERE user_id = ? AND vod_id = ?')
    .get(userId, vodId) as { id: number } | undefined;

  if (exists) {
    db.prepare('DELETE FROM vod_watchlist WHERE id = ?').run(exists.id);
    res.json({ ok: true, inWatchlist: false });
    return;
  }

  const titleExists = db.prepare('SELECT id FROM vod_titles WHERE id = ? AND is_active = 1').get(vodId);
  if (!titleExists) {
    res.status(404).json({ error: 'العمل غير موجود.' });
    return;
  }

  db.prepare('INSERT OR IGNORE INTO vod_watchlist (user_id, vod_id) VALUES (?, ?)').run(userId, vodId);
  res.json({ ok: true, inWatchlist: true });
});

apiRouter.post('/tv/vod/progress', requireAuth, (req: Request, res: Response) => {
  const vodId = Number.parseInt(String(req.body?.vodId ?? ''), 10);
  if (!Number.isFinite(vodId)) {
    res.status(400).json({ error: 'معرف العمل غير صالح.' });
    return;
  }
  const episodeId = req.body?.episodeId ? Number.parseInt(String(req.body.episodeId), 10) : null;
  const seasonNumber = Math.max(1, Number.parseInt(String(req.body?.seasonNumber ?? '1'), 10) || 1);
  const episodeNumber = Math.max(1, Number.parseInt(String(req.body?.episodeNumber ?? '1'), 10) || 1);
  const positionSeconds = Math.max(0, Math.floor(Number(req.body?.positionSeconds ?? 0) || 0));
  const durationSeconds = Math.max(0, Math.floor(Number(req.body?.durationSeconds ?? 0) || 0));

  db.prepare(
    `INSERT INTO vod_progress (user_id, vod_id, episode_id, season_number, episode_number, position_seconds, duration_seconds, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(user_id, vod_id) DO UPDATE SET
       episode_id = excluded.episode_id,
       season_number = excluded.season_number,
       episode_number = excluded.episode_number,
       position_seconds = excluded.position_seconds,
       duration_seconds = excluded.duration_seconds,
       updated_at = datetime('now')`
  ).run(
    req.auth!.user.id,
    vodId,
    Number.isFinite(episodeId) ? episodeId : null,
    seasonNumber,
    episodeNumber,
    positionSeconds,
    durationSeconds
  );

  res.json({ ok: true });
});

apiRouter.get('/tv/vod/:idOrSlug', (req: Request, res: Response) => {
  const detail = getVodTitleDetail(String(req.params.idOrSlug || '').trim());
  if (!detail) {
    res.status(404).json({ error: 'العمل المطلوب غير موجود في مكتبة قيصر.' });
    return;
  }
  res.json(detail);
});

apiRouter.post('/admin/tv/vod', requireAdmin, asyncHandler(async (req: Request, res: Response) => {
  const {
    titleAr,
    titleOrig,
    kind,
    origin,
    genre,
    year,
    durationMins,
    rating,
    quality,
    country,
    director,
    castText,
    synopsis,
    posterUrl,
    streamUrl,
    isFeatured,
  } = req.body ?? {};

  const cleanTitle = typeof titleAr === 'string' ? titleAr.trim() : '';
  const cleanStream = typeof streamUrl === 'string' ? streamUrl.trim() : '';
  if (!cleanTitle) {
    res.status(400).json({ error: 'يرجى إدخال عنوان الفيلم أو المسلسل.' });
    return;
  }
  try {
    await assertSafePublicHttpUrl(cleanStream);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'رابط الفيديو غير صالح.' });
    return;
  }

  const validKind = kind === 'series' ? 'series' : 'movie';
  const validOrigin = origin === 'foreign' || origin === 'dubbed' ? origin : 'arabic';
  const id = createVodTitleAdmin({
    titleAr: cleanTitle,
    titleOrig: typeof titleOrig === 'string' ? titleOrig : '',
    kind: validKind,
    origin: validOrigin,
    genre: typeof genre === 'string' ? genre : 'drama',
    year: Number(year) || undefined,
    durationMins: Number(durationMins) || undefined,
    rating: Number(rating) || undefined,
    quality: typeof quality === 'string' ? quality : '1080p FHD',
    country: typeof country === 'string' ? country : 'SY',
    director: typeof director === 'string' ? director : '',
    castText: typeof castText === 'string' ? castText : '',
    synopsis: typeof synopsis === 'string' ? synopsis : '',
    posterUrl: typeof posterUrl === 'string' ? posterUrl : '',
    streamUrl: cleanStream,
    isFeatured: Boolean(isFeatured),
  });

  logAudit({
    actorUserId: req.auth!.user.id,
    actorUsername: req.auth!.user.username,
    action: 'VOD_TITLE_ADD',
    targetType: 'vod_title',
    targetId: id,
    details: `إضافة ${validKind === 'series' ? 'مسلسل' : 'فيلم'} إلى مكتبة قيصر TV: ${cleanTitle}`,
  });

  res.status(201).json({ ok: true, id });
}));

apiRouter.post('/admin/tv/vod/:id/episodes', requireAdmin, asyncHandler(async (req: Request, res: Response) => {
  const vodId = Number.parseInt(String(req.params.id), 10);
  if (!Number.isFinite(vodId)) {
    res.status(400).json({ error: 'معرف المسلسل غير صالح.' });
    return;
  }
  const { seasonNumber, episodeNumber, titleAr, durationMins, synopsis, streamUrl } = req.body ?? {};
  const cleanTitle = typeof titleAr === 'string' ? titleAr.trim() : '';
  const cleanStream = typeof streamUrl === 'string' ? streamUrl.trim() : '';
  if (!cleanTitle || !cleanStream) {
    res.status(400).json({ error: 'يرجى إدخال عنوان الحلقة ورابط البث.' });
    return;
  }
  try {
    await assertSafePublicHttpUrl(cleanStream);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'رابط الفيديو غير صالح.' });
    return;
  }

  const parent = db.prepare('SELECT slug, backdrop_url, quality FROM vod_titles WHERE id = ?').get(vodId) as
    | { slug: string; backdrop_url: string; quality: string }
    | undefined;
  if (!parent) {
    res.status(404).json({ error: 'المسلسل غير موجود.' });
    return;
  }

  const sNum = Math.max(1, Number.parseInt(String(seasonNumber ?? '1'), 10) || 1);
  const eNum = Math.max(1, Number.parseInt(String(episodeNumber ?? '1'), 10) || 1);

  db.prepare(
    `INSERT OR REPLACE INTO vod_episodes (
      vod_id, season_number, episode_number, title_ar, duration_mins,
      synopsis, stream_url, subtitle_url, thumbnail_url, quality
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    vodId,
    sNum,
    eNum,
    cleanTitle.slice(0, 140),
    Math.max(5, Number.parseInt(String(durationMins ?? '45'), 10) || 45),
    typeof synopsis === 'string' ? synopsis.slice(0, 400) : '',
    cleanStream,
    `/api/tv/vod/subtitles/${parent.slug}.vtt?s=${sNum}&e=${eNum}`,
    parent.backdrop_url,
    parent.quality || '1080p FHD'
  );

  res.status(201).json({ ok: true });
}));

apiRouter.delete('/admin/tv/vod/:id', requireAdmin, (req: Request, res: Response) => {
  const id = Number.parseInt(String(req.params.id), 10);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: 'معرف العمل غير صالح.' });
    return;
  }
  const row = db.prepare('SELECT title_ar FROM vod_titles WHERE id = ?').get(id) as
    | { title_ar: string }
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'العمل غير موجود.' });
    return;
  }
  db.prepare('DELETE FROM vod_titles WHERE id = ?').run(id);
  logAudit({
    actorUserId: req.auth!.user.id,
    actorUsername: req.auth!.user.username,
    action: 'VOD_TITLE_DELETE',
    targetType: 'vod_title',
    targetId: id,
    details: `حذف عمل من مكتبة قيصر TV: ${row.title_ar}`,
  });
  res.json({ ok: true });
});

apiRouter.use((_req: Request, res: Response) => {
  res.status(404).json({ error: 'نقطة النهاية غير موجودة.' });
});

apiRouter.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (res.headersSent) return;
  const errObj = err as { type?: string; status?: number; statusCode?: number } | null;
  if (errObj?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'صيغة بيانات JSON غير صالحة.' });
    return;
  }
  const status =
    typeof errObj?.status === 'number'
      ? errObj.status
      : typeof errObj?.statusCode === 'number'
      ? errObj.statusCode
      : 500;
  console.error('[api-error]', err);
  res.status(status >= 400 && status < 600 ? status : 500).json({
    error: status < 500 && err instanceof Error ? err.message : 'حدث خطأ داخلي في الخادم.',
  });
});
