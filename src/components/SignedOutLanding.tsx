import { useState } from 'react';
import { FileSpreadsheet, FileText, ShieldCheck, Smartphone } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface SignedOutLandingProps {
  onSignIn: () => void;
  onUseOffline: () => void;
  isSigningIn: boolean;
  notice: string | null;
}

const HERO_IMAGE = './src/assets/images/legder_pasta_hero_1798479141471.jpg';

export function SignedOutLanding({
  onSignIn,
  onUseOffline,
  isSigningIn,
  notice,
}: SignedOutLandingProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex flex-col">
      <header className="w-full border-b border-[#E5E7EB] bg-white">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <span className="font-display text-xl font-bold tracking-tight text-[#EA580C] whitespace-nowrap shrink-0">
            Legder
          </span>
          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs font-medium text-[#64748B] whitespace-nowrap">
              Shiv Agro Product · Pasta &amp; Macaroni
            </span>
            <PWAInstallButton compact />
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-5 py-10 lg:py-16">
        <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-semibold text-[#C2410C] tracking-normal">
              Shiv Agro Product · Offline Phone Mode &amp; Optional Google Sheets
            </p>
            <h1 className="mt-3 font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-bold text-[#0F172A] leading-[1.15] tracking-tight text-balance">
              Simple sales and stock tracking for your Pasta &amp; Macaroni business.
            </h1>
            <p className="mt-4 text-base text-[#4B5563] leading-relaxed max-w-xl">
              Use Legder directly on your Android phone with no hosting and no sign-in required. Track orders, prepared stock, deliveries, GST invoice PDFs, and Excel reports offline—or optionally connect Google Sheets anytime for cloud backup and sharing.
            </p>

            <div className="mt-8 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <button
                  type="button"
                  onClick={onUseOffline}
                  className="w-full sm:w-auto min-h-[48px] px-6 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Smartphone className="h-4 w-4 shrink-0" />
                  Use Offline on This Phone (No Sign-In)
                </button>
                <PWAInstallButton />
              </div>

              <div className="pt-1 flex flex-col sm:flex-row sm:items-center gap-3">
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={isSigningIn}
                  className="gsi-material-button"
                >
                  <div className="gsi-material-button-content-wrapper">
                    <div className="gsi-material-button-icon">
                      <svg
                        version="1.1"
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 48 48"
                        style={{ display: 'block' }}
                      >
                        <path
                          fill="#EA4335"
                          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                        />
                        <path
                          fill="#4285F4"
                          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                        />
                        <path
                          fill="#34A853"
                          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                        />
                        <path fill="none" d="M0 0h48v48H0z" />
                      </svg>
                    </div>
                    <span className="gsi-material-button-contents">
                      {isSigningIn ? 'Connecting...' : 'Sign in with Google'}
                    </span>
                  </div>
                </button>
              </div>

              <p className="pt-1 text-xs text-[#6B7280] max-w-md leading-relaxed">
                Offline mode saves all records directly on this phone with zero hosting fees. Download JSON or Excel backups anytime in Settings, or sign in with Google to sync with your own Google Sheets.
              </p>

              {notice && (
                <div className="mt-2 max-w-md rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                  {notice}
                </div>
              )}
            </div>

            <div className="mt-10 pt-8 border-t border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="flex items-start gap-3">
                <FileSpreadsheet className="h-5 w-5 text-[#EA580C] shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-semibold text-[#0F172A]">Live Google Sheets Sync</h2>
                  <p className="mt-0.5 text-xs text-[#64748B] leading-relaxed">
                    Separate tabs for Sales Orders, Delivered, Production, Accounting, and Summaries.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <FileText className="h-5 w-5 text-[#EA580C] shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-semibold text-[#0F172A]">GST Bills &amp; Quick Invoice</h2>
                  <p className="mt-0.5 text-xs text-[#64748B] leading-relaxed">
                    Download PDFs, share via WhatsApp, or create fast raw bills for any business.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Smartphone className="h-5 w-5 text-[#EA580C] shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-semibold text-[#0F172A]">Built for Android &amp; Laptop</h2>
                  <p className="mt-0.5 text-xs text-[#64748B] leading-relaxed">
                    Multi-pack orders, custom products, back arrow navigation, and Excel exports.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <ShieldCheck className="h-5 w-5 text-[#EA580C] shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-semibold text-[#0F172A]">Protected &amp; Backed Up</h2>
                  <p className="mt-0.5 text-xs text-[#64748B] leading-relaxed">
                    Audit log, optional PIN lock, read-only mode, Drive &amp; JSON backups.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 flex">
            <div className="w-full rounded-2xl overflow-hidden border border-[#E5E7EB] bg-white flex flex-col">
              {!imgError ? (
                <img
                  src={HERO_IMAGE}
                  alt="Kraft retail pouches of golden penne pasta and elbow macaroni on a stone surface"
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="w-full h-64 sm:h-80 lg:h-full object-cover"
                />
              ) : (
                <div className="w-full h-64 sm:h-80 lg:h-full bg-gradient-to-br from-[#F3F4F6] to-[#E5E7EB] flex flex-col items-center justify-center p-8 text-center">
                  <FileSpreadsheet className="h-12 w-12 text-[#EA580C] mb-3" />
                  <p className="text-sm font-medium text-[#334155]">Shiv Agro Product</p>
                  <p className="text-xs text-[#64748B] mt-1">Pasta · Macaroni · Custom</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
