import React, { useState } from 'react';
import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'menu';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const buttonClass =
    variant === 'menu'
      ? 'flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-[#BAE6FD] hover:bg-sky-300/10 cursor-pointer'
      : 'inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#7DD3FC]/45 bg-[#0C335C]/75 px-3 py-2 text-xs font-semibold text-[#E0F2FE] hover:bg-[#38BDF8] hover:text-[#041220] transition-colors whitespace-nowrap shrink-0 cursor-pointer';

  if (isInstallable) {
    return (
      <button type="button" onClick={install} className={buttonClass}>
        <Download className="h-4 w-4 shrink-0" />
        <span>تثبيت</span>
        <span className="hidden sm:inline">التطبيق</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button type="button" onClick={() => setShowIOSGuide(true)} className={buttonClass}>
          <Smartphone className="h-4 w-4 shrink-0" />
          <span>تثبيت على الآيفون</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-2xl border border-sky-200/30 bg-[#0B2E54]/95 backdrop-blur-xl p-6 text-right shadow-2xl">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-display text-lg font-bold text-[#F0F8FF]">
                  تثبيت تطبيق قيصر على جهازك
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="إغلاق"
                  className="rounded-lg p-1 text-[#8DB2CF] hover:bg-sky-300/10 hover:text-white cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <ol className="mt-4 space-y-3 text-sm leading-relaxed text-[#C8E1F5]">
                <li className="flex items-start gap-2">
                  <span className="font-mono-num font-bold text-[#38BDF8]">1.</span>
                  <span>
                    اضغط على زر{' '}
                    <span className="inline-flex items-center gap-1 font-semibold text-white">
                      <Share className="h-3.5 w-3.5 text-[#38BDF8]" />
                      المشاركة (Share)
                    </span>{' '}
                    في شريط متصفح Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-mono-num font-bold text-[#38BDF8]">2.</span>
                  <span>
                    مرّر للأسفل واختر{' '}
                    <strong className="text-white">إضافة إلى الشاشة الرئيسية</strong>.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-xl bg-[#38BDF8] py-2.5 text-sm font-bold text-[#041220] hover:bg-[#7DD3FC] transition-colors cursor-pointer"
              >
                حسناً
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) {
    return null;
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-xl border border-amber-300/40 bg-amber-600/90 backdrop-blur-md px-3.5 py-2 text-xs font-semibold text-white shadow-lg">
      <WifiOff className="h-4 w-4 shrink-0" />
      <span>وضع عدم الاتصال — يتم استخدام البيانات المخزنة مؤقتاً</span>
    </div>
  );
};
