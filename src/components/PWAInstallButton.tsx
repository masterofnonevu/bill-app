import { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          compact
            ? 'min-h-[38px] px-3 rounded-xl bg-orange-50 hover:bg-orange-100 text-[#C2410C] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap'
            : 'w-full sm:w-auto min-h-[46px] px-5 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap'
        }
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>{compact ? 'Install App' : 'Install on Phone (Offline)'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="min-h-[38px] px-3 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155] inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5" />
          Install App
        </button>
        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 border border-[#E2E8F0] shadow-xl">
              <h3 className="text-base font-bold text-[#0F172A]">Install Legder on iPhone / iPad</h3>
              <p className="mt-2 text-sm text-[#475569] leading-relaxed">
                1. Tap the <strong>Share</strong> button in Safari.
                <br />
                2. Scroll down and tap <strong>Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-xl bg-[#EA580C] text-white text-sm font-semibold"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
