import { useState } from 'react';
import { FilePlus2, FileSpreadsheet, Link2, LogOut, RefreshCw } from 'lucide-react';
import { DriveFileSummary } from '../types';
import { extractSpreadsheetId } from '../lib/calculations';

interface SheetSetupProps {
  userEmail: string;
  userName: string;
  existingFiles: DriveFileSummary[];
  isLoadingFiles: boolean;
  isConnecting: boolean;
  error: string | null;
  onCreateNew: (title: string, businessName: string) => void;
  onConnectExisting: (spreadsheetId: string) => void;
  onRefreshFiles: () => void;
  onLogout: () => void;
}

export function SheetSetup({
  userEmail,
  userName,
  existingFiles,
  isLoadingFiles,
  isConnecting,
  error,
  onCreateNew,
  onConnectExisting,
  onRefreshFiles,
  onLogout,
}: SheetSetupProps) {
  const [title, setTitle] = useState('Shiv Agro Product — Legder');
  const [businessName, setBusinessName] = useState('Shiv Agro Product');
  const [sheetUrl, setSheetUrl] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    onCreateNew(title.trim() || 'Shiv Agro Product — Legder', businessName.trim() || 'Shiv Agro Product');
  };

  const handleConnectUrl = (e: React.FormEvent) => {
    e.preventDefault();
    setUrlError(null);
    const id = extractSpreadsheetId(sheetUrl);
    if (!id) {
      setUrlError('Please paste a valid Google Sheet URL or spreadsheet ID.');
      return;
    }
    onConnectExisting(id);
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex flex-col">
      <header className="w-full border-b border-[#E5E7EB] bg-white">
        <div className="max-w-5xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <span className="font-display text-xl font-bold tracking-tight text-[#EA580C] whitespace-nowrap">
            Legder
          </span>
          <div className="flex items-center gap-3 min-w-0">
            <span className="hidden sm:inline text-xs text-[#6B7280] truncate max-w-[220px]">
              {userEmail}
            </span>
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-[#374151] border border-[#D1D5DB] rounded-lg hover:bg-[#F9FAFB] flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-5 py-8 sm:py-12">
        <div>
          <p className="text-xs font-semibold text-[#C2410C]">Welcome, {userName || userEmail}</p>
          <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-[#111827] tracking-tight">
            Connect your Google Sheet
          </h1>
          <p className="mt-2 text-sm text-[#4B5563] max-w-2xl">
            Legder stores every order, prepared batch, delivery, GST sale, customer, and summary directly inside your Google Sheets file so you always own and control your data.
          </p>
        </div>

        {error && (
          <div className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-[#991B1B]">
            {error}
          </div>
        )}

        <div className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Option 1: Create new Google Sheet */}
          <form
            onSubmit={handleCreate}
            className="bg-white border border-[#E5E7EB] rounded-2xl p-6 flex flex-col justify-between"
          >
            <div>
              <div className="h-10 w-10 rounded-xl bg-orange-50 text-[#EA580C] flex items-center justify-center">
                <FilePlus2 className="h-5 w-5" />
              </div>
              <h2 className="mt-4 text-lg font-semibold text-[#0F172A]">Create a new Legder Sheet</h2>
              <p className="mt-1 text-sm text-[#64748B]">
                Sets up tabs for Sales Orders, Delivered Sales, Production, Accounting, Inventory, Daily/Monthly/Yearly Summary, Customers, Settings, and Audit Log.
              </p>

              <div className="mt-5 space-y-4">
                <div>
                  <label htmlFor="sheet-title" className="block text-xs font-medium text-[#374151] mb-1.5">
                    Spreadsheet Name
                  </label>
                  <input
                    id="sheet-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Legder — Pasta & Macaroni Sales"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#D1D5DB] text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#14532D]/20 focus:border-[#14532D]"
                  />
                </div>
                <div>
                  <label htmlFor="biz-name" className="block text-xs font-medium text-[#374151] mb-1.5">
                    Your Business Name (shown on GST invoices)
                  </label>
                  <input
                    id="biz-name"
                    type="text"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="e.g., Shree Ganesh Pasta Foods"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#D1D5DB] text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#14532D]/20 focus:border-[#14532D]"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={isConnecting}
              className="mt-6 w-full min-h-[48px] px-5 py-2.5 bg-[#EA580C] hover:bg-[#C2410C] text-white text-sm font-semibold rounded-xl transition-colors disabled:opacity-60"
            >
              {isConnecting ? 'Setting up Google Sheet...' : 'Create New Legder Sheet'}
            </button>
          </form>

          {/* Option 2: Connect existing sheet */}
          <div className="bg-white border border-[#E5E7EB] rounded-2xl p-6 flex flex-col">
            <div className="h-10 w-10 rounded-xl bg-[#F3F4F6] text-[#374151] flex items-center justify-center">
              <Link2 className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-[#111827]">Connect an existing Sheet</h2>
            <p className="mt-1 text-sm text-[#6B7280]">
              Paste the URL or ID of a Google Sheet shared with you, or pick a Legder file from your Drive below.
            </p>

            <form onSubmit={handleConnectUrl} className="mt-5 space-y-3">
              <div>
                <label htmlFor="sheet-url" className="block text-xs font-medium text-[#374151] mb-1.5">
                  Google Sheet Link or ID
                </label>
                <input
                  id="sheet-url"
                  type="text"
                  value={sheetUrl}
                  onChange={(e) => {
                    setSheetUrl(e.target.value);
                    setUrlError(null);
                  }}
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#D1D5DB] text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#14532D]/20 focus:border-[#14532D]"
                />
                {urlError && <p className="mt-1.5 text-xs text-[#B91C1C]">{urlError}</p>}
              </div>
              <button
                type="submit"
                disabled={isConnecting || !sheetUrl.trim()}
                className="w-full min-h-[46px] px-4 py-2 bg-[#111827] hover:bg-[#1F2937] text-white text-sm font-medium rounded-xl transition-colors disabled:opacity-50"
              >
                {isConnecting ? 'Connecting...' : 'Connect Sheet'}
              </button>
            </form>

            <div className="mt-6 pt-5 border-t border-[#E5E7EB] flex-1 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-semibold text-[#374151]">Your Legder Sheets in Drive</h3>
                <button
                  type="button"
                  onClick={onRefreshFiles}
                  disabled={isLoadingFiles}
                  className="text-xs font-medium text-[#EA580C] hover:underline flex items-center gap-1 min-h-[32px]"
                >
                  <RefreshCw className={`h-3 w-3 ${isLoadingFiles ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>

              {isLoadingFiles ? (
                <div className="space-y-2">
                  <div className="h-12 rounded-xl bg-[#F3F4F6] animate-pulse" />
                  <div className="h-12 rounded-xl bg-[#F3F4F6] animate-pulse" />
                </div>
              ) : existingFiles.length === 0 ? (
                <p className="text-xs text-[#6B7280] py-4">
                  No Legder spreadsheets found in your Drive yet. Create one on the left to get started.
                </p>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {existingFiles.map((file) => (
                    <button
                      key={file.id}
                      type="button"
                      disabled={isConnecting}
                      onClick={() => onConnectExisting(file.id)}
                      className="w-full text-left flex items-center gap-3 p-3 rounded-xl border border-[#E2E8F0] hover:border-[#EA580C] hover:bg-orange-50/40 transition-colors min-h-[48px]"
                    >
                      <FileSpreadsheet className="h-4 w-4 text-[#EA580C] shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-[#111827] truncate">{file.name}</p>
                        <p className="text-[11px] text-[#6B7280] tabular-nums">
                          Modified {new Date(file.modifiedTime).toLocaleDateString('en-IN')}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
