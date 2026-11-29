import React, { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarCheck,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Download,
  Flame,
  Gift,
  KeyRound,
  LogOut,
  Search,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Ticket,
  Trophy,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { apiRequest } from '../api';
import type {
  ReferralDashboardData,
  ShamCashConfig,
  ShamCashRequestItem,
  StoreItem,
  StoreOrder,
  SurveyItem,
  TaskItem,
  UserProfile,
  WalletHistory,
} from '../types';
import { WalletAnalyticsCharts } from './WalletAnalyticsCharts';
import { UfoSaucerIcon } from './UfoMotif';

interface WalletProfileScreenProps {
  user: UserProfile | null;
  todayUtc: string;
  onUserUpdated: (user: UserProfile) => void;
  onLogout: () => Promise<void>;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onClaimDaily: () => Promise<void>;
  claimingDaily: boolean;
}

export function WalletProfileScreen({
  user,
  todayUtc,
  onUserUpdated,
  onLogout,
  onOpenAuth,
  onClaimDaily,
  claimingDaily,
}: WalletProfileScreenProps) {
  const [history, setHistory] = useState<WalletHistory | null>(null);
  const [surveys, setSurveys] = useState<SurveyItem[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [activeSurvey, setActiveSurvey] = useState<SurveyItem | null>(null);
  const [surveyAnswers, setSurveyAnswers] = useState<Record<string, string>>({});
  const [activeTab, setActiveTab] = useState<
    'earn' | 'referrals' | 'store' | 'shamcash' | 'transactions' | 'activity' | 'security'
  >('earn');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Referral Program State
  const [referralData, setReferralData] = useState<ReferralDashboardData | null>(null);
  const [copiedRefCode, setCopiedRefCode] = useState(false);
  const [copiedRefLink, setCopiedRefLink] = useState(false);

  // In-App Store State
  const [spinCostCoins, setSpinCostCoins] = useState(50);
  const [storeItems, setStoreItems] = useState<StoreItem[]>([]);
  const [storeOrders, setStoreOrders] = useState<StoreOrder[]>([]);
  const [spinQtyInput, setSpinQtyInput] = useState('5');
  const [buyingStore, setBuyingStore] = useState(false);

  // Sham Cash Wallet State
  const [shamConfig, setShamConfig] = useState<ShamCashConfig | null>(null);
  const [shamRequests, setShamRequests] = useState<ShamCashRequestItem[]>([]);
  const [copiedWallet, setCopiedWallet] = useState(false);

  const [buyAccount, setBuyAccount] = useState('');
  const [buyMoney, setBuyMoney] = useState('10');
  const [buyCustomCoins, setBuyCustomCoins] = useState('');
  const [buyReference, setBuyReference] = useState('');
  const [buyNotes, setBuyNotes] = useState('');

  const [withdrawAccount, setWithdrawAccount] = useState('');
  const [withdrawCoins, setWithdrawCoins] = useState('500');
  const [withdrawNotes, setWithdrawNotes] = useState('');
  const [submittingSham, setSubmittingSham] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // Promo Code Redemption State
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [redeemingPromo, setRedeemingPromo] = useState(false);

  // Transaction Search & Filter State
  const [txSearch, setTxSearch] = useState('');
  const [txFilter, setTxFilter] = useState<'all' | 'credit' | 'debit' | 'shamcash' | 'promo_ref'>('all');

  const loadWalletData = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [hRes, sRes, tRes, scRes, stRes, refRes] = await Promise.all([
        apiRequest<WalletHistory>('/api/wallet/history'),
        apiRequest<{ surveys: SurveyItem[] }>('/api/earn/surveys'),
        apiRequest<{ tasks: TaskItem[] }>('/api/earn/tasks'),
        apiRequest<{ config: ShamCashConfig; requests: ShamCashRequestItem[] }>('/api/wallet/sham-cash'),
        apiRequest<{ spinCostCoins: number; items: StoreItem[]; orders: StoreOrder[] }>('/api/store'),
        apiRequest<ReferralDashboardData>('/api/wallet/referrals'),
      ]);
      setHistory(hRes);
      setSurveys(sRes.surveys);
      setTasks(tRes.tasks);
      setShamConfig(scRes.config);
      setShamRequests(scRes.requests);
      setSpinCostCoins(stRes.spinCostCoins);
      setStoreItems(stRes.items);
      setStoreOrders(stRes.orders);
      setReferralData(refRes);
      if (scRes.config.minWithdrawCoins) {
        setWithdrawCoins((prev) =>
          Number(prev) < scRes.config.minWithdrawCoins ? String(scRes.config.minWithdrawCoins) : prev
        );
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر تحميل بيانات المحفظة.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setActiveSurvey(null);
    setSurveyAnswers({});
    setFeedback(null);
    setTxSearch('');
    setTxFilter('all');
    loadWalletData();
  }, [user?.id]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-8 text-center space-y-5">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl border border-[#38BDF8]/40 bg-[#38BDF8]/10 text-[#38BDF8]">
          <Wallet className="h-7 w-7" />
        </div>
        <h1 className="text-2xl font-bold text-[#F0F8FF]">المحفظة والملف الشخصي</h1>
        <p className="text-sm leading-relaxed text-[#8DB2CF]">
          قم بتسجيل الدخول أو إنشاء حساب مجاني لعرض رصيد مايار كوينز، سجل مشاركاتك وجوائزك، وإكمال المهام والاستبيانات.
        </p>
        <div className="flex justify-center gap-3">
          <button
            type="button"
            onClick={() => onOpenAuth('login')}
            className="min-h-[44px] rounded-lg bg-[#38BDF8] px-6 py-2.5 text-sm font-bold text-[#041220] hover:bg-[#7DD3FC] cursor-pointer"
          >
            تسجيل الدخول
          </button>
          <button
            type="button"
            onClick={() => onOpenAuth('register')}
            className="min-h-[44px] rounded-lg border border-sky-300/20 px-6 py-2.5 text-sm font-medium text-[#F0F8FF] hover:bg-sky-300/10 cursor-pointer"
          >
            حساب جديد
          </button>
        </div>
      </div>
    );
  }

  const alreadyClaimedToday = Boolean(user.lastDailyClaim && user.lastDailyClaim >= todayUtc);

  const handleClaimTask = async (taskId: number) => {
    setFeedback(null);
    try {
      const res = await apiRequest<{ user: UserProfile; message: string }>(
        `/api/earn/tasks/${taskId}/claim`,
        { method: 'POST' }
      );
      onUserUpdated(res.user);
      setFeedback({ type: 'ok', text: res.message });
      await loadWalletData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر المطالبة بمكافأة المهمة.',
      });
    }
  };

  const handleSubmitSurvey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSurvey) return;
    setFeedback(null);
    try {
      const res = await apiRequest<{ user: UserProfile; message: string }>(
        `/api/earn/surveys/${activeSurvey.id}/submit`,
        {
          method: 'POST',
          body: JSON.stringify({ answers: surveyAnswers }),
        }
      );
      onUserUpdated(res.user);
      setFeedback({ type: 'ok', text: res.message });
      setActiveSurvey(null);
      setSurveyAnswers({});
      await loadWalletData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر إرسال الاستبيان.',
      });
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setFeedback({ type: 'ok', text: res.message });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر تحديث كلمة المرور.',
      });
    }
  };

  const handleCopyWalletAddress = async () => {
    if (!shamConfig?.walletAddress) return;
    try {
      await navigator.clipboard.writeText(shamConfig.walletAddress);
      setCopiedWallet(true);
      window.setTimeout(() => setCopiedWallet(false), 2500);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const activeReferralCode = referralData?.referralCode || user?.referralCode || '';
  const referralShareLink =
    typeof window !== 'undefined' && activeReferralCode
      ? `${window.location.origin}/?ref=${encodeURIComponent(activeReferralCode)}`
      : '';

  const handleCopyReferralCode = async () => {
    if (!activeReferralCode) return;
    try {
      await navigator.clipboard.writeText(activeReferralCode);
      setCopiedRefCode(true);
      window.setTimeout(() => setCopiedRefCode(false), 2500);
    } catch {
      // Ignore clipboard permission failure
    }
  };

  const handleCopyReferralLink = async () => {
    if (!referralShareLink) return;
    try {
      await navigator.clipboard.writeText(referralShareLink);
      setCopiedRefLink(true);
      window.setTimeout(() => setCopiedRefLink(false), 2500);
    } catch {
      // Ignore clipboard permission failure
    }
  };

  const handleNativeShareInvite = async () => {
    if (!referralShareLink) return;
    const shareText = `انضم معي إلى منصة قيصر (CAESAR) للمسابقات والجوائز عبر رابط الدعوة واحصل على مكافأة ترحيبية إضافية من مايار كوينز: ${referralShareLink}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'دعوة للانضمام إلى منصة قيصر (CAESAR)',
          text: shareText,
          url: referralShareLink,
        });
        return;
      } catch {
        // Fallback to clipboard if user cancels or share fails
      }
    }
    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedRefLink(true);
      setFeedback({ type: 'ok', text: 'تم نسخ رسالة الدعوة ورابط الإحالة لمشاركتهما مع أصدقائك.' });
      window.setTimeout(() => setCopiedRefLink(false), 2500);
    } catch {
      // Ignore
    }
  };

  const handleShamBuySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmittingSham(true);
    try {
      const customCoinsNum = Number(buyCustomCoins);
      const res = await apiRequest<{ message: string }>('/api/wallet/sham-cash/buy', {
        method: 'POST',
        body: JSON.stringify({
          shamCashAccount: buyAccount,
          amountMoney: Number(buyMoney),
          coinsAmount:
            buyCustomCoins.trim() && Number.isSafeInteger(customCoinsNum) && customCoinsNum > 0
              ? customCoinsNum
              : undefined,
          transferReference: buyReference,
          notes: buyNotes,
        }),
      });
      setBuyReference('');
      setBuyNotes('');
      setBuyCustomCoins('');
      setFeedback({ type: 'ok', text: res.message });
      await loadWalletData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر إرسال طلب شراء الكوينز.',
      });
    } finally {
      setSubmittingSham(false);
    }
  };

  const handleShamWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmittingSham(true);
    try {
      const res = await apiRequest<{ user: UserProfile; message: string }>(
        '/api/wallet/sham-cash/withdraw',
        {
          method: 'POST',
          body: JSON.stringify({
            shamCashAccount: withdrawAccount,
            coinsAmount: Number(withdrawCoins),
            notes: withdrawNotes,
          }),
        }
      );
      onUserUpdated(res.user);
      setWithdrawNotes('');
      setFeedback({ type: 'ok', text: res.message });
      await loadWalletData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر إرسال طلب تحويل الجائزة المالية.',
      });
    } finally {
      setSubmittingSham(false);
    }
  };

  const handleBuySpinsInStore = async (quantity: number) => {
    setFeedback(null);
    setBuyingStore(true);
    try {
      const res = await apiRequest<{ user: UserProfile; message: string }>('/api/store/buy-spins', {
        method: 'POST',
        body: JSON.stringify({ quantity }),
      });
      onUserUpdated(res.user);
      setFeedback({ type: 'ok', text: res.message });
      await loadWalletData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر شراء فرص العجلة.',
      });
    } finally {
      setBuyingStore(false);
    }
  };

  const handleBuyPrizeInStore = async (prizeId: number) => {
    setFeedback(null);
    setBuyingStore(true);
    try {
      const res = await apiRequest<{ user: UserProfile; message: string }>('/api/store/buy-prize', {
        method: 'POST',
        body: JSON.stringify({ prizeId, quantity: 1 }),
      });
      onUserUpdated(res.user);
      setFeedback({ type: 'ok', text: res.message });
      await loadWalletData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر إتمام الشراء بالكوينز.',
      });
    } finally {
      setBuyingStore(false);
    }
  };

  const handleRedeemPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoCodeInput.trim()) return;
    setFeedback(null);
    setRedeemingPromo(true);
    try {
      const res = await apiRequest<{ user: UserProfile; message: string }>(
        '/api/wallet/promo/redeem',
        {
          method: 'POST',
          body: JSON.stringify({ code: promoCodeInput.trim() }),
        }
      );
      onUserUpdated(res.user);
      setPromoCodeInput('');
      setFeedback({ type: 'ok', text: res.message });
      await loadWalletData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر تفعيل كود الهدية.',
      });
    } finally {
      setRedeemingPromo(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Profile Header */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between rounded-2xl border border-[#38BDF8]/30 bg-[#0C2F54]/72 backdrop-blur-md p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="inline-flex items-center gap-2 text-xs text-[#38BDF8]">
                <UfoSaucerIcon className="h-3.5 w-6 text-[#7DD3FC]" />
                <span>
                  {user.role === 'admin' ? 'حساب إداري موثق' : 'حساب لاعب'} ·{' '}
                  {user.phoneVerified ? 'هاتف موثق · ' : ''}
                  انضم في <span className="font-mono-num">{user.createdAt.slice(0, 10)}</span>
                </span>
              </p>
              <h1 className="mt-1 text-3xl font-bold text-[#F0F8FF]">
                {user.fullName || user.username}
              </h1>
              <p className="mt-1 font-mono-num text-sm text-[#8DB2CF]" dir="ltr">
                {user.phone}
              </p>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[40px] inline-flex items-center gap-2 rounded-lg border border-sky-300/20 px-4 py-2 text-xs font-medium text-[#C8E1F5] hover:bg-sky-300/10 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>تسجيل الخروج</span>
            </button>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-sky-300/15 pt-5">
            <button
              type="button"
              disabled={alreadyClaimedToday || claimingDaily}
              onClick={onClaimDaily}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-[#38BDF8] px-5 py-2.5 text-sm font-bold text-[#041220] hover:bg-[#7DD3FC] disabled:opacity-50 cursor-pointer"
            >
              <CalendarCheck className="h-4 w-4" />
              <span>
                {alreadyClaimedToday
                  ? 'تم استلام مكافأة الدخول اليومي'
                  : claimingDaily
                  ? 'جاري الإضافة...'
                  : 'استلم مكافأة الدخول اليومي'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('store')}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-[#38BDF8]/50 bg-[#0E2640] px-5 py-2.5 text-sm font-bold text-[#BAE6FD] hover:bg-[#38BDF8] hover:text-[#041220] transition-colors cursor-pointer"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>الشراء بالكوينز داخل التطبيق</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('shamcash')}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-sky-300/20 bg-[#082240]/80 px-5 py-2.5 text-sm font-bold text-[#F0F8FF] hover:bg-sky-300/10 transition-colors cursor-pointer"
            >
              <Wallet className="h-4 w-4" />
              <span>محفظة شام كاش (شحن / سحب)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('referrals')}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border border-sky-300/20 bg-[#082240]/80 px-5 py-2.5 text-sm font-bold text-[#BAE6FD] hover:bg-sky-300/10 transition-colors cursor-pointer"
            >
              <Share2 className="h-4 w-4 text-[#38BDF8]" />
              <span>دعوة الأصدقاء (الإحالات)</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 grid grid-cols-2 gap-4">
          <div className="flex flex-col justify-between rounded-2xl border border-[#38BDF8]/30 bg-[#0C2F54]/72 backdrop-blur-md p-6">
            <p className="text-xs text-[#8DB2CF]">رصيد مايار كوينز</p>
            <div>
              <p className="font-mono-num text-3xl sm:text-4xl font-bold text-[#38BDF8]">
                {user.mayarCoins.toLocaleString('en-US')}
              </p>
              <p className="mt-1 text-xs text-[#8DB2CF]">شحن شام كاش ومكافآت مجانية</p>
            </div>
          </div>
          <div className="flex flex-col justify-between rounded-2xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6">
            <p className="text-xs text-[#8DB2CF]">فرص عجلة قيصر</p>
            <div>
              <p className="font-mono-num text-3xl sm:text-4xl font-bold text-[#F0F8FF]">
                {user.freeSpins.toLocaleString('en-US')}
              </p>
              <p className="mt-1 text-xs text-[#8DB2CF]">فرص مجانية مكتسبة</p>
            </div>
          </div>
          <div className="col-span-2 flex flex-col justify-between rounded-2xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Flame className="h-4 w-4 text-[#38BDF8]" />
                <span className="text-xs font-bold text-[#F0F8FF]">سلسلة الدخول اليومي</span>
              </div>
              <span className="font-mono-num text-xs font-bold text-[#BAE6FD]">
                {user.dailyStreak ?? 0} {(user.dailyStreak ?? 0) === 1 ? 'يوم' : 'أيام'} متتالية
              </span>
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {[1, 2, 3, 4, 5, 6, 7].map((dayStep) => {
                const modStreak = (user.dailyStreak ?? 0) === 0 ? 0 : ((user.dailyStreak - 1) % 7) + 1;
                const filled = dayStep <= modStreak;
                return (
                  <div
                    key={dayStep}
                    className={`flex flex-col items-center justify-center rounded-lg border py-1.5 text-[11px] font-mono-num ${
                      filled
                        ? 'border-[#38BDF8]/60 bg-[#38BDF8]/20 text-[#BAE6FD] font-bold'
                        : 'border-sky-300/15 bg-[#082240]/70 text-[#7AA3C4]'
                    }`}
                  >
                    <span>ي{dayStep}</span>
                    {dayStep === 3 && <span className="text-[10px] text-[#38BDF8]">+25</span>}
                    {dayStep === 7 && <span className="text-[10px] text-emerald-300">+100</span>}
                  </div>
                );
              })}
            </div>
            <p className="text-[11px] text-[#8DB2CF]">
              حافظ على الدخول اليومي: مكافأة إضافية متصاعدة كل يوم، وقفزة +25 في اليوم 3 و+100 كوينز + فرصة عجلة في اليوم 7.
            </p>
          </div>
        </div>
      </section>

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

      {/* Visual Analytics Section */}
      <WalletAnalyticsCharts analytics={history?.analytics} loading={loading} />

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-1">
        {(
          [
            ['earn', 'كسب مايار كوينز'],
            ['referrals', 'الإحالات ونشر التطبيق'],
            ['store', 'متجر التطبيق (الشراء بالكوينز)'],
            ['shamcash', 'محفظة شام كاش'],
            ['transactions', 'سجل المعاملات'],
            ['activity', 'سجل المشاركات والجوائز'],
            ['security', 'أمان الحساب'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`min-h-[40px] rounded-lg px-4 py-2 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === id
                ? 'bg-[#38BDF8] text-[#041220] font-bold'
                : 'text-[#8DB2CF] hover:text-[#F0F8FF]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab: In-App Store (Spend Mayar Coins) */}
      {activeTab === 'store' && (
        <div className="space-y-8">
          <div className="rounded-2xl border border-[#38BDF8]/40 bg-[#0F3963]/76 backdrop-blur-md p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-[#BAE6FD]">شراء فرص عجلة قيصر بالمايار كوينز</h2>
                <p className="mt-1 text-xs text-[#C8E1F5]">
                  سعر الفرصة الواحدة:{' '}
                  <span className="font-mono-num font-bold text-[#38BDF8]">
                    {spinCostCoins.toLocaleString('en-US')}
                  </span>{' '}
                  مايار كوينز · تُضاف الفرص فورياً لرصيدك للاستخدام داخل عجلة قيصر الأفقية
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {[1, 5, 10, 25].map((qty) => (
                  <button
                    key={qty}
                    type="button"
                    disabled={buyingStore || user.mayarCoins < qty * spinCostCoins}
                    onClick={() => handleBuySpinsInStore(qty)}
                    className="min-h-[40px] rounded-lg border border-[#38BDF8]/50 bg-[#082240]/80 px-3.5 py-2 font-mono-num text-xs font-bold text-[#BAE6FD] hover:bg-[#38BDF8] hover:text-[#041220] disabled:opacity-40 cursor-pointer"
                  >
                    +{qty} فرص ({(qty * spinCostCoins).toLocaleString('en-US')})
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 border-t border-sky-300/15 pt-4">
              <label className="text-xs text-[#C8E1F5]">أو أدخل أي عدد مخصص:</label>
              <input
                type="number"
                min="1"
                max="10000"
                value={spinQtyInput}
                onChange={(e) => setSpinQtyInput(e.target.value)}
                className="w-28 rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 font-mono-num text-sm text-[#F0F8FF]"
              />
              <button
                type="button"
                disabled={
                  buyingStore ||
                  !Number.isSafeInteger(Number(spinQtyInput)) ||
                  Number(spinQtyInput) < 1 ||
                  user.mayarCoins < Number(spinQtyInput) * spinCostCoins
                }
                onClick={() => handleBuySpinsInStore(Number(spinQtyInput))}
                className="min-h-[40px] rounded-lg bg-[#38BDF8] px-5 py-2 text-xs font-bold text-[#041220] hover:bg-[#7DD3FC] disabled:opacity-40 cursor-pointer"
              >
                شراء مقابل {((Number(spinQtyInput) || 0) * spinCostCoins).toLocaleString('en-US')} كوينز
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-5">
            <div>
              <h3 className="text-lg font-bold text-[#F0F8FF]">متجر الجوائز والباقات داخل التطبيق</h3>
              <p className="mt-1 text-xs text-[#8DB2CF]">
                اشترِ الجوائز والباقات المتاحة مباشرة باستخدام رصيد مايار كوينز في محفظتك
              </p>
            </div>
            {storeItems.length === 0 ? (
              <p className="text-sm text-[#8DB2CF]">لا توجد عروض متاحة في المتجر حالياً.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {storeItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between rounded-xl border border-sky-300/15 bg-[#082240]/80 p-5 space-y-4"
                  >
                    <div>
                      <p className="font-bold text-[#F0F8FF]">{item.title}</p>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#8DB2CF]">
                        {item.description}
                      </p>
                    </div>
                    <div className="flex items-center justify-between border-t border-sky-300/15 pt-3">
                      <span className="font-mono-num text-sm font-bold text-[#38BDF8]">
                        {item.coin_value.toLocaleString('en-US')} كوينز
                      </span>
                      <button
                        type="button"
                        disabled={buyingStore || user.mayarCoins < item.coin_value}
                        onClick={() => handleBuyPrizeInStore(item.id)}
                        className="min-h-[38px] rounded-lg bg-[#38BDF8] px-4 py-1.5 text-xs font-bold text-[#041220] hover:bg-[#7DD3FC] disabled:opacity-40 cursor-pointer"
                      >
                        شراء بالكوينز
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-4">
            <h3 className="text-lg font-bold text-[#F0F8FF]">سجل مشترياتك داخل التطبيق</h3>
            {storeOrders.length === 0 ? (
              <p className="text-sm text-[#8DB2CF]">لم تقم بأي عمليات شراء من متجر التطبيق بعد.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead className="border-b border-sky-300/15 text-xs text-[#8DB2CF]">
                    <tr>
                      <th className="px-3 py-2">الجائزة / الباقة</th>
                      <th className="px-3 py-2">الكمية</th>
                      <th className="px-3 py-2">الكوينز المدفوعة</th>
                      <th className="px-3 py-2">الحالة</th>
                      <th className="px-3 py-2">التاريخ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-300/10">
                    {storeOrders.map((ord) => (
                      <tr key={ord.id}>
                        <td className="px-3 py-2.5 font-medium text-[#F0F8FF]">{ord.prize_title}</td>
                        <td className="px-3 py-2.5 font-mono-num">{ord.quantity}</td>
                        <td className="px-3 py-2.5 font-mono-num text-[#38BDF8]">
                          {ord.coins_paid.toLocaleString('en-US')}
                        </td>
                        <td className="px-3 py-2.5 text-xs text-emerald-300">
                          {ord.status === 'delivered' ? 'تم التسليم' : 'مكتمل'}
                        </td>
                        <td className="px-3 py-2.5 font-mono-num text-xs text-[#7AA3C4]">
                          {ord.created_at}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab: Sham Cash Wallet */}
      {activeTab === 'shamcash' && (
        <div className="space-y-8">
          {/* Official Sham Cash Receiving Info */}
          <div className="rounded-2xl border border-[#38BDF8]/40 bg-[#0F3963]/76 backdrop-blur-md p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs text-[#38BDF8]">حساب التحويل الرسمي المعتمد لشراء الكوينز</p>
                <h2 className="text-xl font-bold text-[#F0F8FF]">
                  {shamConfig?.walletName || 'محفظة قيصر الرسمية - شام كاش'}
                </h2>
                <p className="text-xs text-[#8DB2CF]">
                  سعر التحويل المعتمد: كل <span className="font-mono-num text-[#BAE6FD]">1</span>{' '}
                  {shamConfig?.currencyLabel || 'دولار ($)'} ={' '}
                  <span className="font-mono-num font-bold text-[#38BDF8]">
                    {(shamConfig?.coinsPerUnit ?? 100).toLocaleString('en-US')}
                  </span>{' '}
                  مايار كوينز · بدون حد أقصى للشحن
                </p>
              </div>
              <div className="flex max-w-full items-center gap-2 rounded-xl border border-sky-300/15 bg-[#082240]/80 px-4 py-3">
                <span className="font-mono-num text-xs sm:text-sm font-bold text-[#BAE6FD] break-all" dir="ltr">
                  {shamConfig?.walletAddress || '444e0ec632fff4aa0e7a9577178b323c'}
                </span>
                <button
                  type="button"
                  onClick={handleCopyWalletAddress}
                  className="shrink-0 inline-flex items-center gap-1 rounded-md border border-[#38BDF8]/40 px-2.5 py-1 text-xs font-bold text-[#38BDF8] hover:bg-[#38BDF8] hover:text-[#041220] cursor-pointer whitespace-nowrap"
                >
                  {copiedWallet ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedWallet ? 'تم النسخ' : 'نسخ'}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Buy Coins via Sham Cash */}
            <form
              onSubmit={handleShamBuySubmit}
              className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-4"
            >
              <div className="flex items-center gap-2">
                <ArrowDownLeft className="h-5 w-5 text-[#38BDF8]" />
                <div>
                  <h3 className="text-lg font-bold text-[#F0F8FF]">شراء وشحن مايار كوينز</h3>
                  <p className="text-xs text-[#8DB2CF]">
                    حوّل المبلغ إلى محفظة شام كاش الرسمية ثم وثّق رقم الحوالة لاستلام الكوينز بدون حدود
                  </p>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#C8E1F5]">رقم/كود محفظتك في شام كاش</label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={buyAccount}
                  onChange={(e) => setBuyAccount(e.target.value)}
                  placeholder="SC-XXXXXX"
                  className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2.5 text-left font-mono-num text-sm text-[#F0F8FF]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs text-[#C8E1F5]">
                    المبلغ المحوَّل ({shamConfig?.currencyLabel || 'دولار ($)'})
                  </label>
                  <input
                    type="number"
                    required
                    min="0.1"
                    step="0.01"
                    value={buyMoney}
                    onChange={(e) => setBuyMoney(e.target.value)}
                    className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2.5 font-mono-num text-sm text-[#F0F8FF]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#C8E1F5]">
                    كمية الكوينز المطلوبة (اختياري/مفتوح)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={buyCustomCoins}
                    onChange={(e) => setBuyCustomCoins(e.target.value)}
                    placeholder={String(
                      Math.max(
                        1,
                        Math.round((Number(buyMoney) || 0) * (shamConfig?.coinsPerUnit ?? 100))
                      )
                    )}
                    className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2.5 font-mono-num text-sm text-[#38BDF8]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#C8E1F5]">رقم عملية / إشعار التحويل في شام كاش</label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={buyReference}
                  onChange={(e) => setBuyReference(e.target.value)}
                  placeholder="مثال: TRX-984512"
                  className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2.5 text-left font-mono-num text-sm text-[#F0F8FF]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#C8E1F5]">ملاحظات إضافية (اختياري)</label>
                <input
                  type="text"
                  value={buyNotes}
                  onChange={(e) => setBuyNotes(e.target.value)}
                  placeholder="أي تفاصيل تخص الحوالة..."
                  className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2.5 text-sm text-[#F0F8FF]"
                />
              </div>

              <button
                type="submit"
                disabled={submittingSham}
                className="min-h-[44px] w-full rounded-lg bg-[#38BDF8] px-5 py-2.5 text-sm font-bold text-[#041220] hover:bg-[#7DD3FC] disabled:opacity-50 cursor-pointer"
              >
                {submittingSham ? 'جاري الإرسال...' : 'تأكيد إرسال طلب شراء الكوينز'}
              </button>
            </form>

            {/* Withdraw Financial Prizes to Sham Cash */}
            <form
              onSubmit={handleShamWithdrawSubmit}
              className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-4"
            >
              <div className="flex items-center gap-2">
                <ArrowUpRight className="h-5 w-5 text-[#38BDF8]" />
                <div>
                  <h3 className="text-lg font-bold text-[#F0F8FF]">تحويل الجوائز المالية إلى شام كاش</h3>
                  <p className="text-xs text-[#8DB2CF]">
                    استبدل رصيد مايار كوينز الخاص بك بتحويل مالي مباشر إلى محفظتك في شام كاش
                  </p>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#C8E1F5]">عنوان / رقم محفظة شام كاش المستلمة</label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={withdrawAccount}
                  onChange={(e) => setWithdrawAccount(e.target.value)}
                  placeholder="SC-YYYYYY"
                  className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2.5 text-left font-mono-num text-sm text-[#F0F8FF]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#C8E1F5]">
                  كمية مايار كوينز للتحويل (الحد الأدنى{' '}
                  <span className="font-mono-num">{shamConfig?.minWithdrawCoins ?? 500}</span>)
                </label>
                <input
                  type="number"
                  required
                  min={shamConfig?.minWithdrawCoins ?? 500}
                  max={Math.max(shamConfig?.minWithdrawCoins ?? 500, user.mayarCoins)}
                  value={withdrawCoins}
                  onChange={(e) => setWithdrawCoins(e.target.value)}
                  className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2.5 font-mono-num text-sm text-[#F0F8FF]"
                />
                <p className="mt-1.5 text-xs text-[#38BDF8]">
                  القيمة المالية المستحقة:{' '}
                  <span className="font-mono-num font-bold">
                    {((Number(withdrawCoins) || 0) / (shamConfig?.coinsPerUnit || 100)).toFixed(2)}
                  </span>{' '}
                  {shamConfig?.currencyLabel || 'دولار ($)'}
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#C8E1F5]">اسم المستلم أو ملاحظة (اختياري)</label>
                <input
                  type="text"
                  value={withdrawNotes}
                  onChange={(e) => setWithdrawNotes(e.target.value)}
                  placeholder="اسم صاحب المحفظة أو رقم التواصل"
                  className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2.5 text-sm text-[#F0F8FF]"
                />
              </div>

              <button
                type="submit"
                disabled={submittingSham || user.mayarCoins < (shamConfig?.minWithdrawCoins ?? 500)}
                className="min-h-[44px] w-full rounded-lg border border-[#38BDF8] bg-[#0E2640] px-5 py-2.5 text-sm font-bold text-[#BAE6FD] hover:bg-[#38BDF8] hover:text-[#041220] disabled:opacity-40 cursor-pointer transition-colors"
              >
                {submittingSham ? 'جاري التسجيل...' : 'طلب تحويل الجائزة المالية'}
              </button>
            </form>
          </div>

          {/* Sham Cash Requests History */}
          <div className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-4">
            <h3 className="text-lg font-bold text-[#F0F8FF]">سجل طلبات شام كاش</h3>
            {shamRequests.length === 0 ? (
              <p className="text-sm text-[#8DB2CF]">لا توجد طلبات شحن أو سحب مسجلة حتى الآن.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead className="border-b border-sky-300/15 text-xs text-[#8DB2CF]">
                    <tr>
                      <th className="px-3 py-2">النوع</th>
                      <th className="px-3 py-2">حساب شام كاش</th>
                      <th className="px-3 py-2">المبلغ</th>
                      <th className="px-3 py-2">الكوينز</th>
                      <th className="px-3 py-2">مرجع التحويل</th>
                      <th className="px-3 py-2">الحالة</th>
                      <th className="px-3 py-2">ملاحظة الإدارة</th>
                      <th className="px-3 py-2">التاريخ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-300/10">
                    {shamRequests.map((req) => (
                      <tr key={req.id}>
                        <td className="px-3 py-2.5 font-medium text-[#F0F8FF]">
                          {req.request_type === 'buy_coins' ? 'شراء كوينز' : 'تحويل جائزة مالية'}
                        </td>
                        <td className="px-3 py-2.5 font-mono-num text-xs text-[#C8E1F5]" dir="ltr">
                          {req.sham_cash_account}
                        </td>
                        <td className="px-3 py-2.5 font-mono-num text-[#BAE6FD]">
                          {req.amount_money} {shamConfig?.currencyLabel || '$'}
                        </td>
                        <td className="px-3 py-2.5 font-mono-num text-[#38BDF8]">
                          {req.coins_amount.toLocaleString('en-US')}
                        </td>
                        <td className="px-3 py-2.5 font-mono-num text-xs text-[#8DB2CF]">
                          {req.transfer_reference || '—'}
                        </td>
                        <td className="px-3 py-2.5 text-xs">
                          <span
                            className={
                              req.status === 'approved'
                                ? 'text-emerald-300 font-bold'
                                : req.status === 'rejected'
                                ? 'text-red-300 font-bold'
                                : 'text-[#BAE6FD]'
                            }
                          >
                            {req.status === 'approved'
                              ? 'معتمد ومُنفذ'
                              : req.status === 'rejected'
                              ? 'مرفوض'
                              : 'قيد المراجعة'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-xs text-[#8DB2CF]">{req.admin_note || '—'}</td>
                        <td className="px-3 py-2.5 font-mono-num text-xs text-[#7AA3C4]">
                          {req.created_at}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab: Referrals & App Sharing */}
      {activeTab === 'referrals' && (
        <div className="space-y-8">
          <div className="rounded-2xl border border-[#38BDF8]/40 bg-[#0F3963]/76 backdrop-blur-md p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-[#38BDF8]">
                  <UserPlus className="h-5 w-5" />
                  <span className="text-xs font-bold">برنامج الإحالات الموثق لنشر تطبيق قيصر</span>
                </div>
                <h2 className="text-2xl font-bold text-[#F0F8FF]">
                  ادعُ أصدقاءك واكسب مايار كوينز وفرص عجلة مجانية
                </h2>
                <p className="max-w-2xl text-sm text-[#C8E1F5]">
                  شارك كود الإحالة أو رابط الدعوة الخاص بك. عند تسجيل أي صديق جديد وتوثيق حسابه عبر رابطك أو كودك، تُضاف المكافآت تلقائياً إلى رصيدكما.
                </p>
              </div>
              <button
                type="button"
                onClick={handleNativeShareInvite}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-[#38BDF8] px-5 py-2.5 text-sm font-bold text-[#041220] hover:bg-[#7DD3FC] cursor-pointer whitespace-nowrap"
              >
                <Share2 className="h-4 w-4" />
                <span>مشاركة رابط الدعوة</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-sky-300/15 bg-[#082240]/80 p-4 space-y-2">
                <p className="text-xs text-[#8DB2CF]">كود الإحالة الخاص بك</p>
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono-num text-xl font-bold tracking-wider text-[#BAE6FD]" dir="ltr">
                    {activeReferralCode || '—'}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyReferralCode}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-[#38BDF8]/40 px-3 py-1.5 text-xs font-bold text-[#BAE6FD] hover:bg-[#38BDF8] hover:text-[#041220] transition-colors cursor-pointer"
                  >
                    {copiedRefCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedRefCode ? 'تم النسخ' : 'نسخ الكود'}</span>
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-sky-300/15 bg-[#082240]/80 p-4 space-y-2">
                <p className="text-xs text-[#8DB2CF]">رابط الدعوة المباشر</p>
                <div className="flex items-center justify-between gap-3">
                  <span
                    className="truncate font-mono-num text-xs text-[#C8E1F5]"
                    dir="ltr"
                    title={referralShareLink}
                  >
                    {referralShareLink || '—'}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyReferralLink}
                    className="min-h-[38px] shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-sky-300/20 px-3 py-1.5 text-xs font-bold text-[#F0F8FF] hover:bg-sky-300/10 transition-colors cursor-pointer"
                  >
                    {copiedRefLink ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedRefLink ? 'تم النسخ' : 'نسخ الرابط'}</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-4">
                <p className="text-xs text-[#8DB2CF]">مكافأتك لكل صديق يسجل</p>
                <p className="mt-1 font-mono-num text-xl font-bold text-[#38BDF8]">
                  +{(referralData?.rewards.referrerCoins ?? 150).toLocaleString('en-US')} مايار كوينز
                </p>
                <p className="mt-0.5 font-mono-num text-xs text-[#C8E1F5]">
                  +{(referralData?.rewards.referrerSpins ?? 2).toLocaleString('en-US')} فرص عجلة مجانية
                </p>
              </div>
              <div className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-4">
                <p className="text-xs text-[#8DB2CF]">مكافأة الصديق المسجل عبرك</p>
                <p className="mt-1 font-mono-num text-xl font-bold text-[#BAE6FD]">
                  +{(referralData?.rewards.referredCoins ?? 50).toLocaleString('en-US')} مايار كوينز
                </p>
                <p className="mt-0.5 text-xs text-[#8DB2CF]">تضاف فوق مكافأة الترحيب الأساسية</p>
              </div>
              <div className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-4">
                <p className="text-xs text-[#8DB2CF]">إحصائيات إحالاتك</p>
                <p className="mt-1 font-mono-num text-xl font-bold text-[#F0F8FF]">
                  {(referralData?.stats.totalInvited ?? 0).toLocaleString('en-US')} مدعوين
                </p>
                <p className="mt-0.5 font-mono-num text-xs text-[#38BDF8]">
                  +{(referralData?.stats.totalCoinsEarned ?? 0).toLocaleString('en-US')} كوينز · +
                  {(referralData?.stats.totalSpinsEarned ?? 0).toLocaleString('en-US')} فرص
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Gift className="h-5 w-5 text-[#38BDF8]" />
              <h3 className="text-lg font-bold text-[#F0F8FF]">سجل الأصدقاء المنضمين عبر إحالتك</h3>
            </div>
            {!referralData || referralData.referrals.length === 0 ? (
              <p className="text-sm text-[#8DB2CF]">
                لم يسجل أي صديق عبر رابط إحالتك بعد. انسخ رابطك وشاركه للبدء بكسب المكافآت.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead className="border-b border-sky-300/15 text-xs text-[#8DB2CF]">
                    <tr>
                      <th className="px-4 py-3 font-medium">اللاعب المنضم</th>
                      <th className="px-4 py-3 font-medium">كوينز المُحيل</th>
                      <th className="px-4 py-3 font-medium">فرص العجلة</th>
                      <th className="px-4 py-3 font-medium">تاريخ التسجيل</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-300/10">
                    {referralData.referrals.map((item) => (
                      <tr key={item.id}>
                        <td className="px-4 py-3 font-bold text-[#F0F8FF]">{item.referred_username}</td>
                        <td className="px-4 py-3 font-mono-num font-bold text-[#38BDF8]">
                          +{item.referrer_coins_awarded.toLocaleString('en-US')}
                        </td>
                        <td className="px-4 py-3 font-mono-num text-[#BAE6FD]">
                          +{item.referrer_spins_awarded}
                        </td>
                        <td className="px-4 py-3 font-mono-num text-xs text-[#7AA3C4]">
                          {item.created_at}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab Contents */}
      {activeTab === 'earn' && (
        <div className="space-y-8">
          {/* Promo Code Redemption Card */}
          <form
            onSubmit={handleRedeemPromo}
            className="rounded-xl border border-[#38BDF8]/35 bg-[#0F3963]/76 backdrop-blur-md p-6 flex flex-col md:flex-row md:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#38BDF8]/40 bg-[#38BDF8]/15 text-[#38BDF8]">
                <Ticket className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#F0F8FF]">استرداد كود هدية ترويجي</h2>
                <p className="mt-0.5 text-xs text-[#8DB2CF]">
                  أدخل أي كود هدية من الإدارة أو فعاليات قيصر للحصول على مايار كوينز أو فرص عجلة فورية
                </p>
              </div>
            </div>
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 w-full md:w-auto">
              <input
                type="text"
                dir="ltr"
                value={promoCodeInput}
                onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
                placeholder="CAESAR2026"
                className="min-h-[42px] w-full sm:w-52 rounded-lg border border-sky-300/20 bg-[#082240]/85 px-3.5 py-2 text-left font-mono-num text-sm font-bold text-[#BAE6FD] uppercase tracking-wider"
              />
              <button
                type="submit"
                disabled={redeemingPromo || !promoCodeInput.trim()}
                className="min-h-[42px] shrink-0 rounded-lg bg-[#38BDF8] px-5 py-2 text-xs font-bold text-[#041220] hover:bg-[#7DD3FC] disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                {redeemingPromo ? 'جاري التحقق...' : 'تفعيل الكود'}
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Tasks */}
          <div className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#38BDF8]" />
              <h2 className="text-lg font-bold text-[#F0F8FF]">المهام المتاحة</h2>
            </div>
            {tasks.length === 0 ? (
              <p className="text-sm text-[#8DB2CF]">لا توجد مهام متاحة حالياً.</p>
            ) : (
              <div className="divide-y divide-sky-300/15">
                {tasks.map((t) => (
                  <div key={t.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="font-bold text-[#F0F8FF]">{t.title}</p>
                      <p className="mt-1 text-xs text-[#8DB2CF]">{t.description}</p>
                      <p className="mt-1 font-mono-num text-xs text-[#38BDF8]">
                        +{t.rewardCoins} كوينز · +{t.rewardSpins} فرص
                      </p>
                    </div>
                    {t.alreadyClaimed ? (
                      <span className="inline-flex items-center gap-1 text-xs text-emerald-300 whitespace-nowrap">
                        <CheckCircle2 className="h-4 w-4" />
                        <span>مكتملة</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={!t.eligible}
                        onClick={() => handleClaimTask(t.id)}
                        className="min-h-[40px] rounded-lg bg-[#38BDF8] px-4 py-2 text-xs font-bold text-[#041220] hover:bg-[#7DD3FC] disabled:opacity-40 cursor-pointer whitespace-nowrap"
                      >
                        {t.eligible ? 'استلام المكافأة' : 'أنجز الشرط أولاً'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Surveys */}
          <div className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-4">
            <div className="flex items-center gap-2">
              <ClipboardList className="h-5 w-5 text-[#38BDF8]" />
              <h2 className="text-lg font-bold text-[#F0F8FF]">الاستبيانات</h2>
            </div>
            {surveys.length === 0 ? (
              <p className="text-sm text-[#8DB2CF]">لا توجد استبيانات نشطة حالياً.</p>
            ) : (
              <div className="divide-y divide-sky-300/15">
                {surveys.map((s) => (
                  <div key={s.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="font-bold text-[#F0F8FF]">{s.title}</p>
                      <p className="mt-1 text-xs text-[#8DB2CF]">{s.description}</p>
                      <p className="mt-1 font-mono-num text-xs text-[#38BDF8]">
                        +{s.rewardCoins} مايار كوينز
                      </p>
                    </div>
                    {s.alreadySubmitted ? (
                      <span className="inline-flex items-center gap-1 text-xs text-emerald-300 whitespace-nowrap">
                        <CheckCircle2 className="h-4 w-4" />
                        <span>تم الإرسال</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSurvey(s);
                          setSurveyAnswers({});
                        }}
                        className="min-h-[40px] rounded-lg border border-[#38BDF8]/50 px-4 py-2 text-xs font-bold text-[#BAE6FD] hover:bg-[#38BDF8] hover:text-[#041220] cursor-pointer whitespace-nowrap"
                      >
                        بدء الاستبيان
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {activeSurvey && (
              <form
                onSubmit={handleSubmitSurvey}
                className="mt-4 rounded-xl border border-[#38BDF8]/30 bg-[#082240]/80 p-5 space-y-4"
              >
                <h3 className="font-bold text-[#BAE6FD]">{activeSurvey.title}</h3>
                {activeSurvey.questions.map((q) => (
                  <div key={q.id} className="space-y-2">
                    <p className="text-sm font-medium text-[#F0F8FF]">{q.question}</p>
                    <div className="space-y-1.5">
                      {q.options.map((opt) => (
                        <label
                          key={opt}
                          className="flex items-center gap-2 text-sm text-[#C8E1F5] cursor-pointer"
                        >
                          <input
                            type="radio"
                            name={q.id}
                            value={opt}
                            checked={surveyAnswers[q.id] === opt}
                            onChange={() => setSurveyAnswers({ ...surveyAnswers, [q.id]: opt })}
                            className="accent-[#38BDF8]"
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
                <div className="flex gap-3">
                  <button
                    type="submit"
                    className="min-h-[40px] rounded-lg bg-[#38BDF8] px-4 py-2 text-xs font-bold text-[#041220] cursor-pointer"
                  >
                    إرسال واستلام {activeSurvey.rewardCoins} كوينز
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSurvey(null)}
                    className="min-h-[40px] rounded-lg border border-sky-300/20 px-4 py-2 text-xs text-[#8DB2CF] cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              </form>
            )}
          </div>
          </div>
        </div>
      )}

      {activeTab === 'transactions' && (() => {
        const allTx = history?.transactions ?? [];
        const q = txSearch.trim().toLowerCase();
        const filteredTx = allTx.filter((tx) => {
          if (q && !tx.description.toLowerCase().includes(q) && !tx.type.toLowerCase().includes(q)) {
            return false;
          }
          if (txFilter === 'credit') return tx.amount > 0;
          if (txFilter === 'debit') return tx.amount < 0;
          if (txFilter === 'shamcash') return tx.type.startsWith('sham_cash');
          if (txFilter === 'promo_ref') {
            return tx.type === 'promo_code' || tx.type.startsWith('referral');
          }
          return true;
        });

        const totalIn = filteredTx.reduce((s, t) => (t.amount > 0 ? s + t.amount : s), 0);
        const totalOut = filteredTx.reduce((s, t) => (t.amount < 0 ? s + Math.abs(t.amount) : s), 0);

        const handleExportCsv = () => {
          if (filteredTx.length === 0) return;
          const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
          const header = ['المعرف', 'الوصف', 'النوع', 'التغير بالكوينز', 'فرص العجلة', 'الرصيد بعد', 'التاريخ'];
          const rows = filteredTx.map((t) => [
            t.id,
            t.description,
            t.type,
            t.amount,
            t.spins_delta,
            t.balance_after,
            t.created_at,
          ]);
          const csv = '\uFEFF' + [header, ...rows].map((r) => r.map(esc).join(',')).join('\n');
          const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `caesar-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
        };

        return (
          <div className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-[#F0F8FF]">سجل المعاملات المالي والنقاط</h2>
                <p className="mt-0.5 text-xs text-[#8DB2CF]">
                  المعروض: <span className="font-mono-num text-[#F0F8FF]">{filteredTx.length}</span> · الوارد:{' '}
                  <span className="font-mono-num font-bold text-[#38BDF8]">+{totalIn.toLocaleString('en-US')}</span> · الصادر:{' '}
                  <span className="font-mono-num font-bold text-[#FB7185]">-{totalOut.toLocaleString('en-US')}</span>
                </p>
              </div>
              <button
                type="button"
                disabled={filteredTx.length === 0}
                onClick={handleExportCsv}
                className="min-h-[40px] inline-flex items-center gap-2 rounded-lg border border-[#38BDF8]/45 bg-[#082240]/80 px-4 py-2 text-xs font-bold text-[#BAE6FD] hover:bg-[#38BDF8] hover:text-[#041220] disabled:opacity-40 cursor-pointer whitespace-nowrap transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                <span>تصدير CSV</span>
              </button>
            </div>

            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="relative w-full lg:w-72">
                <Search className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#7AA3C4]" />
                <input
                  type="search"
                  value={txSearch}
                  onChange={(e) => setTxSearch(e.target.value)}
                  placeholder="ابحث في وصف المعاملات..."
                  className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 pr-9 pl-3 py-2 text-sm text-[#F0F8FF]"
                />
              </div>
              <div className="flex flex-wrap items-center gap-1 rounded-lg border border-sky-300/15 bg-[#082240]/80 p-1">
                {(
                  [
                    ['all', 'الكل'],
                    ['credit', 'الوارد (+)'],
                    ['debit', 'الصادر (-)'],
                    ['shamcash', 'شام كاش'],
                    ['promo_ref', 'إحالات وأكواد'],
                  ] as const
                ).map(([fid, flabel]) => (
                  <button
                    key={fid}
                    type="button"
                    onClick={() => setTxFilter(fid)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      txFilter === fid
                        ? 'bg-[#38BDF8] text-[#041220] font-bold'
                        : 'text-[#8DB2CF] hover:text-[#F0F8FF]'
                    }`}
                  >
                    {flabel}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <p className="py-4 text-sm text-[#8DB2CF]">جاري التحميل...</p>
            ) : filteredTx.length === 0 ? (
              <p className="py-4 text-sm text-[#8DB2CF]">لا توجد معاملات مطابقة لخيارات البحث الحالية.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead className="border-b border-sky-300/15 text-xs text-[#8DB2CF]">
                    <tr>
                      <th className="px-4 py-3 font-medium">الوصف</th>
                      <th className="px-4 py-3 font-medium">الكوينز</th>
                      <th className="px-4 py-3 font-medium">الفرص</th>
                      <th className="px-4 py-3 font-medium">الرصيد بعد</th>
                      <th className="px-4 py-3 font-medium">التاريخ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-300/10">
                    {filteredTx.map((tx) => (
                      <tr key={tx.id}>
                        <td className="px-4 py-3 text-[#F0F8FF]">{tx.description}</td>
                        <td
                          className={`px-4 py-3 font-mono-num font-bold ${
                            tx.amount > 0
                              ? 'text-[#38BDF8]'
                              : tx.amount < 0
                              ? 'text-red-300'
                              : 'text-[#8DB2CF]'
                          }`}
                        >
                          {tx.amount > 0
                            ? `+${tx.amount.toLocaleString('en-US')}`
                            : tx.amount.toLocaleString('en-US')}
                        </td>
                        <td className="px-4 py-3 font-mono-num text-[#C8E1F5]">
                          {tx.spins_delta > 0 ? `+${tx.spins_delta}` : tx.spins_delta}
                        </td>
                        <td className="px-4 py-3 font-mono-num text-[#F0F8FF]">
                          {tx.balance_after.toLocaleString('en-US')}
                        </td>
                        <td className="px-4 py-3 font-mono-num text-xs text-[#7AA3C4]">
                          {tx.created_at}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })()}

      {activeTab === 'activity' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Trophy className="h-5 w-5 text-[#38BDF8]" />
              <h2 className="text-lg font-bold text-[#F0F8FF]">الجوائز الموثقة</h2>
            </div>
            {!history || history.wonPrizes.length === 0 ? (
              <p className="text-sm text-[#8DB2CF]">لم تسجل جوائز فوز كبرى في حسابك بعد.</p>
            ) : (
              <ul className="divide-y divide-sky-300/15 text-sm">
                {history.wonPrizes.map((w) => (
                  <li key={w.id} className="py-3 flex items-center justify-between">
                    <div>
                      <p className="font-bold text-[#BAE6FD]">{w.prize_title}</p>
                      <p className="text-xs text-[#8DB2CF]">
                        {w.source_title} · <span className="font-mono-num">{w.created_at}</span>
                      </p>
                    </div>
                    <span className="font-mono-num font-bold text-[#38BDF8]">
                      +{w.coins_awarded.toLocaleString('en-US')}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-4">
            <h2 className="text-lg font-bold text-[#F0F8FF]">ملخص مشاركاتك</h2>
            {!history ? (
              <p className="text-sm text-[#8DB2CF]">جاري التحميل...</p>
            ) : (
              <div className="space-y-3 text-sm text-[#C8E1F5]">
                <div className="flex justify-between border-b border-sky-300/15 pb-2">
                  <span>دورات عجلة قيصر</span>
                  <span className="font-mono-num font-bold">{history.wheelSpins.length}</span>
                </div>
                <div className="flex justify-between border-b border-sky-300/15 pb-2">
                  <span>مشاركات قرعة اليوم</span>
                  <span className="font-mono-num font-bold">{history.drawEntries.length}</span>
                </div>
                <div className="flex justify-between border-b border-sky-300/15 pb-2">
                  <span>تذاكر لوتو قيصر</span>
                  <span className="font-mono-num font-bold">{history.lottoTickets.length}</span>
                </div>
                <div className="flex justify-between pb-1">
                  <span>المسابقات المنضم إليها</span>
                  <span className="font-mono-num font-bold">{history.contestEntries.length}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'security' && (
        <div className="max-w-md rounded-xl border border-sky-300/15 bg-[#0C2F54]/72 backdrop-blur-md p-6 space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-[#38BDF8]" />
            <h2 className="text-lg font-bold text-[#F0F8FF]">تغيير كلمة المرور</h2>
          </div>
          <form onSubmit={handleChangePassword} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs text-[#C8E1F5]">كلمة المرور الحالية</label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#C8E1F5]">
                كلمة المرور الجديدة (8 أحرف على الأقل)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-lg border border-sky-300/15 bg-[#082240]/80 px-3 py-2 text-sm text-[#F0F8FF]"
              />
            </div>
            <button
              type="submit"
              className="min-h-[42px] rounded-lg bg-[#38BDF8] px-5 py-2 text-sm font-bold text-[#041220] hover:bg-[#7DD3FC] cursor-pointer"
            >
              تحديث كلمة المرور
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
