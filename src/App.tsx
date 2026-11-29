import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Menu, Shield, X } from 'lucide-react';
import { apiRequest, setAuthToken } from './api';
import { AuthModal } from './components/AuthModal';
import {
  CoinAlertBannerStack,
  CoinNotificationBell,
  type ActiveCoinAlert,
} from './components/CoinNotifications';
import { HomeScreen } from './components/HomeScreen';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallControls';
import { CaesarBrandMark, SkyAtmosphereBackdrop } from './components/UfoMotif';

const AdminConsoleScreen = lazy(() =>
  import('./components/AdminConsoleScreen').then((m) => ({ default: m.AdminConsoleScreen }))
);
const CaesarTvScreen = lazy(() =>
  import('./components/CaesarTvScreen').then((m) => ({ default: m.CaesarTvScreen }))
);
const ContestsScreen = lazy(() =>
  import('./components/ContestsScreen').then((m) => ({ default: m.ContestsScreen }))
);
const CosmosGalleryScreen = lazy(() =>
  import('./components/CosmosGalleryScreen').then((m) => ({ default: m.CosmosGalleryScreen }))
);
const DailyDrawScreen = lazy(() =>
  import('./components/DailyDrawScreen').then((m) => ({ default: m.DailyDrawScreen }))
);
const LottoScreen = lazy(() =>
  import('./components/LottoScreen').then((m) => ({ default: m.LottoScreen }))
);
const WalletProfileScreen = lazy(() =>
  import('./components/WalletProfileScreen').then((m) => ({ default: m.WalletProfileScreen }))
);
const WheelScreen = lazy(() =>
  import('./components/WheelScreen').then((m) => ({ default: m.WheelScreen }))
);
import type {
  CoinNotificationItem,
  CoinNotificationsResponse,
  OverviewData,
  ScreenId,
  UserProfile,
} from './types';

const NAV_ITEMS: Array<{ id: ScreenId; label: string }> = [
  { id: 'home', label: 'الرئيسية' },
  { id: 'wheel', label: 'عجلة قيصر' },
  { id: 'draw', label: 'قرعة اليوم' },
  { id: 'lotto', label: 'لوتو قيصر' },
  { id: 'contests', label: 'المسابقات' },
  { id: 'tv', label: 'قيصر TV' },
  { id: 'cinema', label: 'مكتبة المسلسلات والأفلام' },
  { id: 'cosmos', label: 'المجرات والكواكب' },
  { id: 'wallet', label: 'المحفظة' },
];

export default function App() {
  const [screen, setScreen] = useState<ScreenId>('home');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isAdminElevated, setIsAdminElevated] = useState(false);
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [authModal, setAuthModal] = useState<{ open: boolean; mode: 'login' | 'register' }>({
    open: false,
    mode: 'login',
  });
  const [pendingReferralCode, setPendingReferralCode] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [claimingDaily, setClaimingDaily] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // In-app Mayar Coins notification state
  const [notifications, setNotifications] = useState<CoinNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const [coinAlerts, setCoinAlerts] = useState<ActiveCoinAlert[]>([]);
  const poppedTxIdsRef = useRef<Set<number>>(new Set());
  const userRef = useRef<UserProfile | null>(null);
  userRef.current = user;

  const pushCoinAlert = useCallback((alert: Omit<ActiveCoinAlert, 'alertId'>) => {
    const alertId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setCoinAlerts((prev) => [{ ...alert, alertId }, ...prev].slice(0, 3));
    window.setTimeout(() => {
      setCoinAlerts((prev) => prev.filter((item) => item.alertId !== alertId));
    }, 6000);
  }, []);

  const dismissCoinAlert = useCallback((alertId: string) => {
    setCoinAlerts((prev) => prev.filter((item) => item.alertId !== alertId));
  }, []);

  const loadOverview = useCallback(async () => {
    try {
      const data = await apiRequest<OverviewData>('/api/overview');
      setOverview(data);
    } catch {
      // Ignore transient network errors on initial overview poll
    }
  }, []);

  const syncNotifications = useCallback(
    async (announceUnread = true) => {
      if (!userRef.current) return;
      try {
        const res = await apiRequest<CoinNotificationsResponse>('/api/wallet/notifications');
        setNotifications(res.notifications);
        setUnreadCount(res.unreadCount);
        setUser((prev) => {
          if (!prev || prev.id !== res.user.id) return res.user;
          if (
            prev.mayarCoins === res.user.mayarCoins &&
            prev.freeSpins === res.user.freeSpins &&
            prev.dailyStreak === res.user.dailyStreak
          ) {
            return prev;
          }
          return res.user;
        });

        if (announceUnread) {
          const freshUnread = res.notifications
            .filter((n) => n.isUnread && !poppedTxIdsRef.current.has(n.id))
            .slice(0, 2);

          for (const item of freshUnread) {
            poppedTxIdsRef.current.add(item.id);
            const title =
              item.category === 'win'
                ? 'تهانينا! فوز جديد في مايار كوينز'
                : item.category === 'recharge'
                ? 'تم شحن رصيد مايار كوينز'
                : 'هدية ومكافأة في مايار كوينز';
            pushCoinAlert({
              category: item.category,
              title,
              description: item.description,
              coinsDelta: item.amount > 0 ? item.amount : 0,
              spinsDelta: item.spinsDelta > 0 ? item.spinsDelta : 0,
              balanceAfter: item.balanceAfter,
            });
          }
        } else {
          for (const item of res.notifications) {
            if (item.isUnread) poppedTxIdsRef.current.add(item.id);
          }
        }
      } catch {
        // Ignore transient polling errors
      }
    },
    [pushCoinAlert]
  );

  const handleMarkAllNotificationsRead = useCallback(async () => {
    try {
      await apiRequest('/api/wallet/notifications/read', { method: 'POST', body: '{}' });
      setNotifications((prev) => prev.map((n) => ({ ...n, isUnread: false })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadOverview();
    apiRequest<{ user: UserProfile | null; isAdminElevated: boolean }>('/api/auth/me')
      .then((res) => {
        if (res.user) {
          setUser(res.user);
          setIsAdminElevated(Boolean(res.isAdminElevated));
        }
      })
      .catch(() => {
        // ignore unauthenticated state
      });

    try {
      const params = new URLSearchParams(window.location.search);
      const ref = params.get('ref');
      if (ref && ref.trim()) {
        const cleaned = ref.trim().toUpperCase().slice(0, 32);
        setPendingReferralCode(cleaned);
        setAuthModal({ open: true, mode: 'register' });
        params.delete('ref');
        const nextSearch = params.toString();
        const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
        window.history.replaceState({}, '', nextUrl);
      }
    } catch {
      // ignore URL parsing errors
    }
  }, [loadOverview]);

  useEffect(() => {
    if (!user?.id) {
      setNotifications([]);
      setUnreadCount(0);
      setNotifOpen(false);
      poppedTxIdsRef.current.clear();
      return;
    }

    void syncNotifications(true);
    const interval = window.setInterval(() => {
      void syncNotifications(true);
    }, 15000);
    return () => window.clearInterval(interval);
  }, [user?.id, syncNotifications]);

  const showToast = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const applyUserBalanceUpdate = (nextUser: UserProfile, defaultDescription?: string) => {
    const prev = userRef.current;
    if (prev && prev.id === nextUser.id) {
      const coinsDelta = nextUser.mayarCoins - prev.mayarCoins;
      const spinsDelta = nextUser.freeSpins - prev.freeSpins;
      if (coinsDelta > 0 || spinsDelta > 0) {
        pushCoinAlert({
          category: 'win',
          title: coinsDelta > 0 ? 'تحديث رصيد مايار كوينز!' : 'فرص عجلة جديدة في حسابك!',
          description:
            defaultDescription ||
            'تمت إضافة مكافأة مايار كوينز جديدة إلى محفظتك بعد عمليتك الأخيرة.',
          coinsDelta: coinsDelta > 0 ? coinsDelta : 0,
          spinsDelta: spinsDelta > 0 ? spinsDelta : 0,
          balanceAfter: nextUser.mayarCoins,
        });
      }
    }
    setUser(nextUser);
    void loadOverview();
    window.setTimeout(() => {
      void syncNotifications(false);
    }, 250);
  };

  const handleAuthenticated = (nextUser: UserProfile, elevated: boolean) => {
    poppedTxIdsRef.current.clear();
    setUser(nextUser);
    setIsAdminElevated(elevated);
    setPendingReferralCode('');
    void loadOverview();
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAuthToken(null);
    setUser(null);
    setIsAdminElevated(false);
    setNotifications([]);
    setUnreadCount(0);
    setNotifOpen(false);
    setCoinAlerts([]);
    if (screen === 'admin') setScreen('home');
    showToast('ok', 'تم تسجيل الخروج بنجاح.');
  };

  const handleClaimDaily = async () => {
    if (!user) {
      setAuthModal({ open: true, mode: 'login' });
      return;
    }
    setClaimingDaily(true);
    try {
      const res = await apiRequest<{ user: UserProfile; message: string }>(
        '/api/wallet/daily-claim',
        { method: 'POST' }
      );
      applyUserBalanceUpdate(res.user, res.message);
      showToast('ok', res.message);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'تعذر استلام المكافأة اليومية.');
    } finally {
      setClaimingDaily(false);
    }
  };

  const navigate = (next: ScreenId) => {
    setScreen(next);
    setMobileMenuOpen(false);
    setNotifOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="relative min-h-screen flex flex-col bg-transparent text-[#F0F8FF]">
      <SkyAtmosphereBackdrop />

      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 border-b border-sky-200/25 bg-[#0A2F57]/72 backdrop-blur-xl shadow-[0_4px_28px_rgba(14,165,233,0.16)]">
        <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-8 px-4 sm:px-6 h-16">
          {/* Zone 1: Single-line Brand Wordmark + Sovereign Crest emblem */}
          <button
            type="button"
            onClick={() => navigate('home')}
            className="inline-flex items-center gap-2.5 font-display text-2xl font-bold tracking-tight text-[#BAE6FD] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CaesarBrandMark className="h-9 w-9" />
            <span>قيصر</span>
          </button>

          {/* Zone 2: Clean Single-Line Text Navigation */}
          <nav className="hidden lg:flex items-center gap-3.5 text-[13px] font-medium">
            {NAV_ITEMS.map((item) => {
              const active = screen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                    active
                      ? 'border-[#38BDF8] text-[#BAE6FD] font-bold'
                      : 'border-transparent text-[#8DB2CF] hover:text-[#F0F8FF]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary Action + Notification Bell + Conditional PWA Install + Mobile Menu Trigger */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="header" />
            {user && (
              <CoinNotificationBell
                notifications={notifications}
                unreadCount={unreadCount}
                isOpen={notifOpen}
                onToggle={() => setNotifOpen((v) => !v)}
                onClose={() => setNotifOpen(false)}
                onMarkAllRead={handleMarkAllNotificationsRead}
                onOpenWallet={() => navigate('wallet')}
              />
            )}
            {user ? (
              <button
                type="button"
                onClick={() => navigate('wallet')}
                className="min-h-[40px] rounded-lg border border-[#7DD3FC]/55 bg-[#0E3A66]/80 px-4 py-2 font-mono-num text-xs font-bold text-[#E0F2FE] hover:bg-[#38BDF8] hover:text-[#041220] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {user.mayarCoins.toLocaleString('en-US')} مايار كوينز
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModal({ open: true, mode: 'login' })}
                className="min-h-[40px] rounded-lg bg-[#38BDF8] px-4 py-2 text-xs font-bold text-[#041220] shadow-[0_0_20px_rgba(56,189,248,0.35)] hover:bg-[#7DD3FC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                دخول / تسجيل
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="قائمة التنقل"
              className="lg:hidden flex h-10 w-10 items-center justify-center rounded-lg border border-sky-200/25 bg-[#0C3159]/70 text-[#F0F8FF] cursor-pointer"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer Navigation */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-sky-200/20 bg-[#0B3057]/92 backdrop-blur-xl px-4 py-3 space-y-1">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`block w-full text-right rounded-lg px-3 py-2.5 text-sm font-medium ${
                  screen === item.id
                    ? 'bg-[#38BDF8]/15 text-[#BAE6FD] font-bold'
                    : 'text-[#C8E1F5] hover:bg-sky-300/10'
                }`}
              >
                {item.label}
              </button>
            ))}
            <PWAInstallButton variant="menu" />
            <button
              type="button"
              onClick={() => navigate('admin')}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-[#38BDF8] hover:bg-sky-300/10"
            >
              <Shield className="h-4 w-4" />
              <span>لوحة الإدارة</span>
            </button>
          </div>
        )}
      </header>

      {/* Live Mayar Coins Win/Gift Notifications */}
      <CoinAlertBannerStack
        alerts={coinAlerts}
        onDismiss={dismissCoinAlert}
        onOpenWallet={() => navigate('wallet')}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 left-5 z-50 max-w-sm rounded-xl border border-[#7DD3FC]/50 bg-[#0C335C]/92 backdrop-blur-xl px-5 py-3.5 text-sm shadow-2xl">
          <p className={toast.type === 'ok' ? 'text-[#E0F2FE]' : 'text-red-200'}>{toast.text}</p>
        </div>
      )}

      {/* Main Content */}
      <main className="relative z-10 mx-auto w-full max-w-[1280px] flex-1 px-4 sm:px-6 py-8 sm:py-10">
        <Suspense
          fallback={
            <div className="rounded-2xl border border-sky-300/15 bg-[#0C2F54]/60 backdrop-blur-md p-8 text-center text-sm text-[#BAE6FD]">
              جاري تحميل القسم...
            </div>
          }
        >
          {screen === 'home' && (
            <HomeScreen
              overview={overview}
              user={user}
              onNavigate={navigate}
              onOpenAuth={(mode) => setAuthModal({ open: true, mode })}
              onClaimDaily={handleClaimDaily}
              claimingDaily={claimingDaily}
            />
          )}
          {screen === 'wheel' && (
            <WheelScreen
              user={user}
              onUserUpdated={(next) =>
                applyUserBalanceUpdate(next, 'نتيجة تدوير عجلة قيصر الملكية.')
              }
              onOpenAuth={(mode) => setAuthModal({ open: true, mode })}
            />
          )}
          {screen === 'draw' && (
            <DailyDrawScreen
              user={user}
              onOpenAuth={(mode) => setAuthModal({ open: true, mode })}
            />
          )}
          {screen === 'lotto' && (
            <LottoScreen
              user={user}
              onOpenAuth={(mode) => setAuthModal({ open: true, mode })}
            />
          )}
          {screen === 'contests' && (
            <ContestsScreen
              user={user}
              onUserUpdated={(next) =>
                applyUserBalanceUpdate(next, 'مكافأة المشاركة في مسابقة قيصر.')
              }
              onOpenAuth={(mode) => setAuthModal({ open: true, mode })}
            />
          )}
          {screen === 'tv' && (
            <CaesarTvScreen
              user={user}
              sectionMode="live"
              onSwitchSection={(next) => navigate(next === 'cinema' ? 'cinema' : 'tv')}
            />
          )}
          {screen === 'cinema' && (
            <CaesarTvScreen
              user={user}
              sectionMode="cinema"
              onSwitchSection={(next) => navigate(next === 'cinema' ? 'cinema' : 'tv')}
            />
          )}
          {screen === 'cosmos' && <CosmosGalleryScreen />}
          {screen === 'wallet' && (
            <WalletProfileScreen
              user={user}
              todayUtc={overview?.todayUtc || new Date().toISOString().slice(0, 10)}
              onUserUpdated={(next) =>
                applyUserBalanceUpdate(next, 'تم تحديث رصيد مايار كوينز في محفظتك.')
              }
              onLogout={handleLogout}
              onOpenAuth={(mode) => setAuthModal({ open: true, mode })}
              onClaimDaily={handleClaimDaily}
              claimingDaily={claimingDaily}
            />
          )}
          {screen === 'admin' && (
            <AdminConsoleScreen
              user={user}
              isAdminElevated={isAdminElevated}
              onAuthenticated={handleAuthenticated}
              onOpenAuth={(mode) => setAuthModal({ open: true, mode })}
              onRefreshGlobal={async () => {
                await loadOverview();
                await syncNotifications(true);
              }}
            />
          )}
        </Suspense>
      </main>

      {/* Clean Editorial Footer with Admin Console Link */}
      <footer className="relative z-10 border-t border-sky-200/20 bg-[#092747]/72 backdrop-blur-xl py-6">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-4 sm:px-6 text-xs text-[#B6D9F2]">
          <p className="inline-flex items-center gap-2.5">
            <CaesarBrandMark className="h-7 w-7" />
            <span>
              منصة قيصر (CAESAR) — مسابقات وجوائز بنقاط مايار كوينز · دعم شحن وتحويل الجوائز عبر محفظة شام كاش.
            </span>
          </p>
          <button
            type="button"
            onClick={() => navigate('admin')}
            className="inline-flex items-center gap-1.5 text-[#38BDF8] hover:text-[#BAE6FD] transition-colors cursor-pointer"
          >
            <Shield className="h-3.5 w-3.5" />
            <span>لوحة الإدارة</span>
          </button>
        </div>
      </footer>

      <OfflineIndicator />

      <AuthModal
        isOpen={authModal.open}
        initialMode={authModal.mode}
        initialReferralCode={pendingReferralCode}
        onClose={() => setAuthModal({ ...authModal, open: false })}
        onAuthenticated={handleAuthenticated}
      />
    </div>
  );
}
