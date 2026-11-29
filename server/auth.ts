import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { db, type UserRow } from './db.ts';

export interface AuthContext {
  user: UserRow;
  tokenHash: string;
  isAdminElevated: boolean;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hexHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function createSession(userId: number, isAdminElevated = false): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare(
    `INSERT INTO sessions (token_hash, user_id, is_admin_elevated, expires_at)
     VALUES (?, ?, ?, ?)`
  ).run(tokenHash, userId, isAdminElevated ? 1 : 0, expiresAt);
  return rawToken;
}

export function revokeSession(tokenHash: string): void {
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
}

export function setSessionCookie(req: Request, res: Response, rawToken: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.cookie('caesar_session', rawToken, {
    httpOnly: true,
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    sameSite: isHttps ? 'none' : 'lax',
    secure: isHttps,
    ...(isHttps ? ({ partitioned: true } as Record<string, unknown>) : {}),
  });
}

export function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.clearCookie('caesar_session', {
    httpOnly: true,
    path: '/',
    sameSite: isHttps ? 'none' : 'lax',
    secure: isHttps,
    ...(isHttps ? ({ partitioned: true } as Record<string, unknown>) : {}),
  });
}

function parseCookieValue(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return part.slice(idx + 1).trim();
      }
    }
  }
  return null;
}

export function toAsciiDigits(val: string): string {
  return val
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

export function normalizePhone(phone: string): string {
  const ascii = toAsciiDigits(phone);
  let cleaned = ascii
    .trim()
    .replace(/[\s\-()./\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '');

  if (cleaned.startsWith('00') && cleaned.length > 4) {
    cleaned = `+${cleaned.slice(2)}`;
  }

  // Strip redundant trunk '0' immediately following common regional country codes (e.g. +96309... -> +9639...)
  cleaned = cleaned.replace(/^\+(963|961|962|964|966|971|965|974|973|968|20|90)0+([1-9])/, '+$1$2');

  // Canonicalize Syrian numbers into E.164 (+9639XXXXXXXX) so lookups always match
  if (/^09[0-9]{8}$/.test(cleaned)) {
    return `+963${cleaned.slice(1)}`;
  }
  if (/^9[0-9]{8}$/.test(cleaned)) {
    return `+963${cleaned}`;
  }
  if (/^9630?9[0-9]{8}$/.test(cleaned)) {
    return `+963${cleaned.replace(/^9630?/, '')}`;
  }
  if (/^(961|962|964|966|971|965|974|973|968|20|90)[0-9]{7,11}$/.test(cleaned)) {
    return `+${cleaned}`.replace(/^\+(961|962|964|966|971|965|974|973|968|20|90)0+([1-9])/, '+$1$2');
  }

  return cleaned;
}

export function isValidPhone(phone: string): boolean {
  return /^\+?[0-9]{8,15}$/.test(phone);
}

export function arePhonesEquivalent(phoneA: string, phoneB: string): boolean {
  const a = normalizePhone(phoneA);
  const b = normalizePhone(phoneB);
  if (!a || !b) return false;
  if (a === b) return true;
  const digitsA = a.replace(/^\+/, '').replace(/^0+/, '');
  const digitsB = b.replace(/^\+/, '').replace(/^0+/, '');
  if (digitsA === digitsB) return true;
  const tailA = digitsA.length > 9 ? digitsA.slice(-9) : digitsA;
  const tailB = digitsB.length > 9 ? digitsB.slice(-9) : digitsB;
  return tailA.length >= 8 && tailA === tailB;
}

export function findUserByPhone(rawPhone: string): UserRow | undefined {
  const clean = normalizePhone(rawPhone);
  if (!clean) return undefined;

  const candidates = new Set<string>([clean]);
  if (!clean.startsWith('+')) {
    candidates.add(`+${clean}`);
  } else {
    candidates.add(clean.slice(1));
    candidates.add(`00${clean.slice(1)}`);
  }

  // Cross-match Syrian E.164 (+9639XXXXXXXX) <-> local (09XXXXXXXX)
  if (/^\+9639[0-9]{8}$/.test(clean)) {
    candidates.add(`0${clean.slice(4)}`);
    candidates.add(clean.slice(4));
  }

  for (const cand of candidates) {
    const row = db.prepare('SELECT * FROM users WHERE phone = ?').get(cand) as UserRow | undefined;
    if (row) return row;
  }

  // Fallback: match unique user by national subscriber digits (e.g. last 9 digits)
  const digitsOnly = clean.replace(/^\+/, '').replace(/^0+/, '');
  const tailDigits = digitsOnly.length > 9 ? digitsOnly.slice(-9) : digitsOnly;
  if (tailDigits.length >= 8) {
    const matches = db
      .prepare('SELECT * FROM users WHERE phone LIKE ?')
      .all(`%${tailDigits}`) as UserRow[];
    if (matches.length === 1) {
      return matches[0];
    }
  }

  return undefined;
}

export function normalizeArabicName(name: string): string {
  return name
    .trim()
    .replace(/[\u0640\u064B-\u065F\u0670]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase();
}

export function isValidTripleName(name: string): { valid: boolean; cleaned: string; error?: string } {
  const cleaned = name.trim().replace(/\s+/g, ' ');
  if (cleaned.length < 4 || cleaned.length > 60) {
    return { valid: false, cleaned, error: 'يجب أن يتراوح الاسم الكامل بين 4 و60 حرفاً.' };
  }
  if (!/^[\p{L}\s'\-]+$/u.test(cleaned)) {
    return { valid: false, cleaned, error: 'يجب أن يحتوي الاسم الكامل على حروف فقط بدون أرقام أو رموز خاصة.' };
  }
  const parts = cleaned.split(' ').filter((p) => p.length > 0);
  if (parts.length < 2) {
    return { valid: false, cleaned, error: 'يرجى إدخال الاسم الكامل (الاسم الأول واسم العائلة على الأقل).' };
  }
  if (parts.some((p) => p.length < 2)) {
    return { valid: false, cleaned, error: 'كل مقطع من الاسم يجب أن لا يقل عن حرفين.' };
  }
  return { valid: true, cleaned };
}

export function isValidUsername(username: string): boolean {
  const trimmed = username.trim();
  return trimmed.length >= 3 && trimmed.length <= 60 && /^[\p{L}\p{N}_.\-\s]+$/u.test(trimmed);
}

export function maskPhone(phone: string): string {
  if (phone.length <= 4) return '****';
  return `${phone.slice(0, 3)}****${phone.slice(-3)}`;
}

export function sanitizeUser(user: UserRow) {
  return {
    id: user.id,
    username: user.username,
    fullName: user.full_name || user.username,
    phone: user.phone,
    maskedPhone: maskPhone(user.phone),
    phoneVerified: user.phone_verified === 1,
    role: user.role,
    mayarCoins: user.mayar_coins,
    freeSpins: user.free_spins,
    isActive: user.is_active === 1,
    lastDailyClaim: user.last_daily_claim,
    referralCode: user.referral_code || '',
    referredBy: user.referred_by ?? null,
    dailyStreak: user.daily_streak ?? 0,
    adminTitle: user.admin_title || (user.role === 'admin' ? 'مدير عام' : ''),
    adminPermissions: user.admin_permissions || 'all',
    createdAt: user.created_at,
  };
}

export function getEnvAdminPasscode(): string {
  return (process.env.ADMIN_PASSCODE || '').trim();
}

export function verifyAdminPasscode(input: string): boolean {
  const configured = getEnvAdminPasscode();
  if (!configured || !input) return false;
  const a = crypto.createHash('sha256').update(configured).digest();
  const b = crypto.createHash('sha256').update(input.trim()).digest();
  return crypto.timingSafeEqual(a, b);
}

export function attachAuth(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  let rawToken = header && header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!rawToken) {
    rawToken = parseCookieValue(req.headers.cookie, 'caesar_session') || '';
  }

  if (!rawToken) {
    next();
    return;
  }

  const tokenHash = hashToken(rawToken);
  const row = db
    .prepare(
      `SELECT s.token_hash, s.is_admin_elevated, s.expires_at, u.*
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash) as (UserRow & { token_hash: string; is_admin_elevated: number; expires_at: string }) | undefined;

  if (!row) {
    next();
    return;
  }

  if (new Date(row.expires_at).getTime() < Date.now() || row.is_active !== 1) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    next();
    return;
  }

  req.auth = {
    tokenHash: row.token_hash,
    isAdminElevated: row.is_admin_elevated === 1,
    user: {
      id: row.id,
      username: row.username,
      full_name: row.full_name || row.username,
      phone: row.phone,
      phone_verified: row.phone_verified ?? 0,
      password_hash: row.password_hash,
      role: row.role,
      mayar_coins: row.mayar_coins,
      free_spins: row.free_spins,
      is_active: row.is_active,
      last_daily_claim: row.last_daily_claim,
      referral_code: row.referral_code || '',
      referred_by: row.referred_by ?? null,
      daily_streak: row.daily_streak ?? 0,
      last_seen_tx_id: row.last_seen_tx_id ?? 0,
      admin_title: row.admin_title || '',
      admin_permissions: row.admin_permissions || 'all',
      created_at: row.created_at,
    },
  };

  next();
}

export function isFullAdminAuth(req: Request): boolean {
  if (!req.auth) return false;
  if (req.auth.isAdminElevated && req.auth.user.role !== 'admin') return true;
  if (req.auth.user.role !== 'admin') return false;
  const perms = (req.auth.user.admin_permissions || 'all').trim();
  return perms === 'all' || perms === '';
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.auth) {
    res.status(401).json({ error: 'يرجى تسجيل الدخول للمتابعة.' });
    return;
  }
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.auth) {
    res.status(401).json({ error: 'الوصول مقتصر على الإدارة. يرجى تسجيل الدخول أولاً.' });
    return;
  }
  if (req.auth.user.role !== 'admin' && !req.auth.isAdminElevated) {
    res.status(403).json({ error: 'ليست لديك صلاحيات إدارية لتنفيذ هذا الإجراء.' });
    return;
  }
  next();
}

export function requireFullAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.auth) {
    res.status(401).json({ error: 'الوصول مقتصر على الإدارة. يرجى تسجيل الدخول أولاً.' });
    return;
  }
  if (!isFullAdminAuth(req)) {
    res.status(403).json({ error: 'هذا الإجراء متاح للمدير العام أو المشرف ذي الصلاحية الكاملة فقط.' });
    return;
  }
  next();
}

// Simple in-memory rate limiter for auth and game endpoints
const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(keyPrefix: string, maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${keyPrefix}:${ip}`;
    const now = Date.now();
    const existing = buckets.get(key);

    if (!existing || existing.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    if (existing.count >= maxRequests) {
      res.status(429).json({ error: 'عدد المحاولات مرتفع مؤقتاً. يرجى الانتظار قليلاً والمحاولة مجدداً.' });
      return;
    }

    existing.count += 1;
    next();
  };
}
