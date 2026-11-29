import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Gift,
  Lock,
  Phone,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { apiRequest, setAuthToken } from '../api';
import type { UserProfile } from '../types';
import { CaesarBrandMark } from './UfoMotif';

interface AuthModalProps {
  isOpen: boolean;
  initialMode?: 'login' | 'register';
  initialReferralCode?: string;
  onClose: () => void;
  onAuthenticated: (user: UserProfile, isAdminElevated: boolean) => void;
}

const COUNTRY_CODES = [
  { code: '+963', label: 'سوريا (+963)' },
  { code: '+961', label: 'لبنان (+961)' },
  { code: '+962', label: 'الأردن (+962)' },
  { code: '+964', label: 'العراق (+964)' },
  { code: '+966', label: 'السعودية (+966)' },
  { code: '+971', label: 'الإمارات (+971)' },
  { code: '+965', label: 'الكويت (+965)' },
  { code: '+974', label: 'قطر (+974)' },
  { code: '+20', label: 'مصر (+20)' },
  { code: '+90', label: 'تركيا (+90)' },
  { code: 'custom', label: 'دولي آخر (+...)' },
] as const;

function toAsciiDigitsClient(val: string): string {
  return val
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

function buildFullPhone(countryCode: string, rawInput: string): string {
  let cleaned = toAsciiDigitsClient(rawInput)
    .trim()
    .replace(/[\s\-()./\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '');

  if (!cleaned) return '';

  if (cleaned.startsWith('00') && cleaned.length > 4) {
    cleaned = `+${cleaned.slice(2)}`;
  }

  if (cleaned.startsWith('+')) {
    return cleaned.replace(
      /^\+(963|961|962|964|966|971|965|974|973|968|20|90)0+([1-9])/,
      '+$1$2'
    );
  }

  if (countryCode === 'custom') {
    return cleaned.startsWith('+') ? cleaned : `+${cleaned.replace(/^0+/, '')}`;
  }

  const dialDigits = countryCode.slice(1);
  if (cleaned.startsWith(dialDigits) && cleaned.length >= dialDigits.length + 7) {
    const rest = cleaned.slice(dialDigits.length).replace(/^0+/, '');
    return `${countryCode}${rest}`;
  }

  const national = cleaned.replace(/^0+/, '');
  return national ? `${countryCode}${national}` : '';
}

export function AuthModal({
  isOpen,
  initialMode = 'login',
  initialReferralCode = '',
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [fullName, setFullName] = useState('');
  const [countryCode, setCountryCode] = useState<string>('+963');
  const [phoneInput, setPhoneInput] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [referralCode, setReferralCode] = useState(initialReferralCode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const computedPhone = useMemo(
    () => buildFullPhone(countryCode, phoneInput),
    [countryCode, phoneInput]
  );

  const isPhoneValid = useMemo(
    () => /^\+?[0-9]{8,15}$/.test(computedPhone),
    [computedPhone]
  );

  const resetFormState = () => {
    setError(null);
    setShowPassword(false);
  };

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setReferralCode(initialReferralCode || '');
      resetFormState();
    }
  }, [isOpen, initialMode, initialReferralCode]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const countWords = (val: string) =>
    val
      .trim()
      .split(/\s+/)
      .filter((w) => w.length >= 2).length;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'register' && countWords(fullName) < 2) {
      setError('يرجى إدخال الاسم الكامل (الاسم الأول واسم العائلة على الأقل).');
      return;
    }

    if (!isPhoneValid) {
      setError('يرجى إدخال رقم هاتف صحيح (8 إلى 15 رقماً مع رمز الدولة أو الرقم المحلي).');
      return;
    }

    if (password.length < 8) {
      setError('كلمة المرور يجب أن لا تقل عن 8 أحرف أو أرقام.');
      return;
    }

    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const res = await apiRequest<{
        token: string;
        user: UserProfile;
        isAdminElevated: boolean;
      }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          fullName: mode === 'register' ? fullName.trim() : undefined,
          phone: computedPhone,
          password,
          referralCode:
            mode === 'register' ? referralCode.trim().toUpperCase() || undefined : undefined,
        }),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user, res.isAdminElevated);
      resetFormState();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : mode === 'login'
          ? 'تعذر تسجيل الدخول.'
          : 'تعذر إنشاء الحساب.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#041428]/75 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-md rounded-xl border border-[#7DD3FC]/40 bg-[#0C2F54]/92 backdrop-blur-xl p-6 sm:p-8 shadow-2xl max-h-[92vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق نافذة تسجيل الدخول"
          className="absolute top-4 left-4 flex h-10 w-10 items-center justify-center rounded-lg text-[#8DB2CF] hover:bg-sky-300/10 hover:text-[#F0F8FF] transition-colors cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mb-6 flex items-center gap-3">
          <CaesarBrandMark className="h-11 w-11" />
          <div>
            <h2 id="auth-modal-title" className="text-xl font-bold text-[#F0F8FF]">
              {mode === 'login' ? 'تسجيل الدخول إلى قيصر' : 'إنشاء حساب لاعب جديد'}
            </h2>
            <p className="text-xs text-[#8DB2CF]">
              {mode === 'login'
                ? 'دخول فوري ومباشر برقم الهاتف وكلمة المرور'
                : 'توثيق رقم الهاتف تلقائياً بخطوة واحدة دون انتظار رسائل SMS'}
            </p>
          </div>
        </div>

        <div className="mb-6 grid grid-cols-2 gap-1 rounded-lg bg-[#082240]/80 p-1 border border-sky-300/10">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              resetFormState();
            }}
            className={`min-h-[40px] rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'login'
                ? 'bg-[#38BDF8] text-[#041220] font-bold'
                : 'text-[#8DB2CF] hover:text-[#F0F8FF]'
            }`}
          >
            تسجيل الدخول
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              resetFormState();
            }}
            className={`min-h-[40px] rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'register'
                ? 'bg-[#38BDF8] text-[#041220] font-bold'
                : 'text-[#8DB2CF] hover:text-[#F0F8FF]'
            }`}
          >
            حساب جديد
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#C8E1F5]">
                الاسم الكامل
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7AA3C4]" />
                <input
                  type="text"
                  required
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="مثال: أحمد محمد السالم"
                  className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 py-2.5 pr-10 pl-3 text-sm text-[#F0F8FF] placeholder:text-[#5F86A6] focus:border-[#38BDF8] focus:outline-none"
                />
              </div>
              <p className="mt-1 text-xs text-[#7AA3C4]">
                أدخل الاسم الأول واسم العائلة (أو الاسم الثلاثي كاملاً)
              </p>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#C8E1F5]">
              رقم الهاتف
            </label>
            <div className="flex gap-2" dir="ltr">
              <select
                aria-label="رمز الدولة"
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value)}
                className="w-[140px] shrink-0 rounded-lg border border-sky-300/15 bg-[#082240]/80 px-2.5 py-2.5 text-xs text-[#F0F8FF] focus:border-[#38BDF8] focus:outline-none"
              >
                {COUNTRY_CODES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
              <div className="relative flex-1">
                <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7AA3C4]" />
                <input
                  type="tel"
                  required
                  autoComplete="tel"
                  dir="ltr"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder={countryCode === 'custom' ? '+9639XXXXXXXX' : '09XXXXXXXX'}
                  className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 py-2.5 pl-9 pr-3 text-left font-mono-num text-sm text-[#F0F8FF] placeholder:text-[#5F86A6] focus:border-[#38BDF8] focus:outline-none"
                />
              </div>
            </div>
            <div className="mt-1 flex items-center justify-between gap-2 text-xs text-[#7AA3C4]">
              <span>يدعم الصيغة المحلية أو الدولية تلقائياً</span>
              {computedPhone && (
                <span
                  dir="ltr"
                  className={`inline-flex items-center gap-1 font-mono-num ${
                    isPhoneValid ? 'text-emerald-300' : 'text-[#38BDF8]'
                  }`}
                >
                  {isPhoneValid && <CheckCircle2 className="h-3.5 w-3.5" />}
                  {computedPhone}
                </span>
              )}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-[#C8E1F5]">
              كلمة المرور
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7AA3C4]" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="8 أحرف أو أرقام على الأقل"
                className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 py-2.5 pr-10 pl-10 text-sm text-[#F0F8FF] placeholder:text-[#5F86A6] focus:border-[#38BDF8] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 text-[#7AA3C4] hover:text-[#F0F8FF] cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {mode === 'register' && (
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#C8E1F5]">
                كود الإحالة / الدعوة (اختياري)
              </label>
              <div className="relative">
                <Gift className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#38BDF8]" />
                <input
                  type="text"
                  dir="ltr"
                  value={referralCode}
                  onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                  placeholder="CSR-XXXXXX"
                  className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 py-2.5 pr-10 pl-3 text-left font-mono-num text-sm uppercase text-[#BAE6FD] placeholder:text-[#5F86A6] focus:border-[#38BDF8] focus:outline-none"
                />
              </div>
              <p className="mt-1 text-xs text-[#7AA3C4]">
                أدخل كود الصديق الذي دعاك للحصول على مكافأة ترحيبية إضافية
              </p>
            </div>
          )}

          <div className="rounded-lg border border-[#38BDF8]/25 bg-[#082240]/70 px-3.5 py-2.5 text-xs leading-relaxed text-[#BAE6FD] flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#38BDF8] mt-0.5" />
            <span>
              {mode === 'login'
                ? 'تم تفعيل الدخول السريع: سجّل دخولك مباشرة برقم الهاتف المسجل وكلمة المرور دون انتظار رمز SMS.'
                : 'التحقق التلقائي الفوري مُفعّل: يتم توثيق رقم هاتفك وتفعيل حسابك فوراً بدون تعطل رسائل SMS.'}
            </span>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-2 w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#38BDF8] px-5 py-2.5 text-sm font-bold text-[#041220] hover:bg-[#7DD3FC] disabled:opacity-50 transition-colors cursor-pointer"
          >
            <ShieldCheck className="h-4 w-4" />
            <span>
              {loading
                ? mode === 'login'
                  ? 'جاري تسجيل الدخول...'
                  : 'جاري توثيق الرقم وإنشاء الحساب...'
                : mode === 'login'
                ? 'تسجيل الدخول فوراً'
                : 'توثيق الرقم وإنشاء الحساب'}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
}
