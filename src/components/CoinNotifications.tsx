import React, { useEffect, useRef } from 'react';
import { Bell, CheckCheck, Coins, CreditCard, Gift, Sparkles, Trophy, X } from 'lucide-react';
import type { CoinNotificationItem } from '../types';

export interface ActiveCoinAlert {
  alertId: string;
  category: 'win' | 'gift' | 'recharge' | 'spend';
  title: string;
  description: string;
  coinsDelta: number;
  spinsDelta: number;
  balanceAfter: number;
}

interface CoinNotificationBellProps {
  notifications: CoinNotificationItem[];
  unreadCount: number;
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  onMarkAllRead: () => Promise<void>;
  onOpenWallet: () => void;
}

export function CoinNotificationBell({
  notifications,
  unreadCount,
  isOpen,
  onToggle,
  onClose,
  onMarkAllRead,
  onOpenWallet,
}: CoinNotificationBellProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen, onClose]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={onToggle}
        aria-label="إشعارات رصيد مايار كوينز"
        aria-expanded={isOpen}
        className="relative flex h-10 w-10 items-center justify-center rounded-lg border border-[#7DD3FC]/35 bg-[#0E3A66]/80 text-[#E0F2FE] hover:bg-[#38BDF8] hover:text-[#041220] transition-colors cursor-pointer shrink-0"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -left-1.5 flex h-5 min-w-[20px] items-center justify-center rounded-md bg-[#38BDF8] px-1 font-mono-num text-[11px] font-bold text-[#041220] shadow-[0_0_12px_rgba(56,189,248,0.6)]">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          className="absolute left-0 mt-2 w-80 sm:w-96 rounded-xl border border-[#7DD3FC]/40 bg-[#0A2747]/95 backdrop-blur-xl shadow-[0_20px_50px_rgba(4,18,32,0.75)] z-50 overflow-hidden"
          role="dialog"
          aria-label="مركز إشعارات مايار كوينز"
        >
          <div className="flex items-center justify-between gap-2 border-b border-sky-300/15 px-4 py-3">
            <div className="flex items-center gap-2">
              <Coins className="h-4 w-4 text-[#38BDF8]" />
              <h3 className="text-sm font-bold text-[#F0F8FF]">إشعارات مايار كوينز</h3>
              {unreadCount > 0 && (
                <span className="rounded bg-[#38BDF8]/20 px-1.5 py-0.5 font-mono-num text-[11px] font-bold text-[#7DD3FC]">
                  {unreadCount} جديد
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void onMarkAllRead()}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#7DD3FC] hover:text-[#BAE6FD] cursor-pointer"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>تحديد كمقروء</span>
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-sky-300/10">
            {notifications.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-[#8DB2CF]">
                لا توجد إشعارات رصيد حتى الآن. ستظهر هنا فور الفوز أو استلام الهدايا.
              </div>
            ) : (
              notifications.slice(0, 15).map((item) => {
                const isPositive = item.amount > 0 || item.spinsDelta > 0;
                return (
                  <div
                    key={item.id}
                    className={`px-4 py-3 transition-colors ${
                      item.isUnread ? 'bg-[#38BDF8]/10' : 'hover:bg-sky-300/5'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div
                          className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                            item.category === 'win'
                              ? 'border-amber-400/40 bg-amber-400/15 text-amber-300'
                              : item.category === 'gift'
                              ? 'border-[#38BDF8]/40 bg-[#38BDF8]/15 text-[#7DD3FC]'
                              : item.category === 'recharge'
                              ? 'border-emerald-400/40 bg-emerald-400/15 text-emerald-300'
                              : 'border-sky-300/20 bg-sky-300/10 text-[#8DB2CF]'
                          }`}
                        >
                          {item.category === 'win' ? (
                            <Trophy className="h-3.5 w-3.5" />
                          ) : item.category === 'gift' ? (
                            <Gift className="h-3.5 w-3.5" />
                          ) : item.category === 'recharge' ? (
                            <CreditCard className="h-3.5 w-3.5" />
                          ) : (
                            <Coins className="h-3.5 w-3.5" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs leading-relaxed text-[#F0F8FF] break-words">
                            {item.description}
                          </p>
                          <p className="mt-1 font-mono-num text-[11px] text-[#8DB2CF]">
                            الرصيد بعد العملية: {item.balanceAfter.toLocaleString('en-US')} · {item.createdAt}
                          </p>
                        </div>
                      </div>
                      <div className="text-left shrink-0 font-mono-num text-xs font-bold">
                        {item.amount !== 0 && (
                          <p className={isPositive ? 'text-[#38BDF8]' : 'text-red-300'}>
                            {item.amount > 0
                              ? `+${item.amount.toLocaleString('en-US')}`
                              : item.amount.toLocaleString('en-US')}
                          </p>
                        )}
                        {item.spinsDelta > 0 && (
                          <p className="text-[11px] text-[#BAE6FD]">+{item.spinsDelta} فرص</p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="border-t border-sky-300/15 bg-[#082240]/80 px-4 py-2.5 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenWallet();
              }}
              className="text-xs font-bold text-[#38BDF8] hover:text-[#BAE6FD] cursor-pointer"
            >
              عرض سجل المحفظة الكامل
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-xs text-[#8DB2CF] hover:text-[#F0F8FF] cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

interface CoinAlertBannerStackProps {
  alerts: ActiveCoinAlert[];
  onDismiss: (alertId: string) => void;
  onOpenWallet: () => void;
}

export function CoinAlertBannerStack({
  alerts,
  onDismiss,
  onOpenWallet,
}: CoinAlertBannerStackProps) {
  if (alerts.length === 0) return null;

  return (
    <div
      className="fixed top-20 left-4 right-4 sm:right-auto sm:w-96 z-50 space-y-2.5 pointer-events-none"
      aria-live="polite"
    >
      {alerts.map((alert) => {
        const isWin = alert.category === 'win';
        return (
          <div
            key={alert.alertId}
            className={`pointer-events-auto rounded-xl border backdrop-blur-xl p-4 shadow-[0_16px_40px_rgba(4,18,32,0.75)] transition-all ${
              isWin
                ? 'border-amber-400/55 bg-[#0C335C]/95'
                : 'border-[#38BDF8]/55 bg-[#0C335C]/95'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${
                    isWin
                      ? 'border-amber-400/50 bg-amber-400/15 text-amber-300'
                      : 'border-[#38BDF8]/50 bg-[#38BDF8]/15 text-[#38BDF8]'
                  }`}
                >
                  {isWin ? <Trophy className="h-5 w-5" /> : <Sparkles className="h-5 w-5" />}
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-bold text-[#BAE6FD]">{alert.title}</p>
                    {alert.coinsDelta > 0 && (
                      <span className="rounded bg-[#38BDF8]/20 px-2 py-0.5 font-mono-num text-xs font-bold text-[#38BDF8]">
                        +{alert.coinsDelta.toLocaleString('en-US')} مايار كوينز
                      </span>
                    )}
                    {alert.spinsDelta > 0 && (
                      <span className="rounded bg-emerald-400/20 px-2 py-0.5 font-mono-num text-xs font-bold text-emerald-200">
                        +{alert.spinsDelta} فرص عجلة
                      </span>
                    )}
                  </div>
                  <p className="text-xs leading-relaxed text-[#E0F2FE]">{alert.description}</p>
                  <div className="flex items-center justify-between pt-1">
                    <p className="font-mono-num text-[11px] text-[#8DB2CF]">
                      الرصيد الحالي: {alert.balanceAfter.toLocaleString('en-US')} كوينز
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        onDismiss(alert.alertId);
                        onOpenWallet();
                      }}
                      className="text-[11px] font-bold text-[#7DD3FC] hover:text-[#BAE6FD] cursor-pointer"
                    >
                      المحفظة
                    </button>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onDismiss(alert.alertId)}
                aria-label="إغلاق الإشعار"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#8DB2CF] hover:bg-sky-300/10 hover:text-[#F0F8FF] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
