import { useRef, useState } from 'react';
import {
  CloudUpload,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Lock,
  RefreshCw,
  Save,
  Share2,
  Shield,
  Smartphone,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import {
  AuditLogRow,
  BusinessSettings,
  DriveFileSummary,
  DrivePermission,
  GST_RATE_OPTIONS,
  INDIAN_STATES,
  LedgerData,
  SheetMetadata,
} from '../types';
import { currentMonthISO, currentYearISO, formatMonthDisplay, hashPin } from '../lib/calculations';
import { downloadAccountingExcel } from '../lib/excelExport';
import { PWAInstallButton } from './PWAInstallButton';

interface BackupShareViewProps {
  isLocalMode: boolean;
  sheetMeta: SheetMetadata | null;
  ledgerData: LedgerData;
  permissions: DrivePermission[];
  backupFiles: DriveFileSummary[];
  auditLog: AuditLogRow[];
  readOnly: boolean;
  isBusy: boolean;
  onToggleReadOnly: (next: boolean) => void;
  onRefreshData: () => void;
  onSwitchSheet: () => void;
  onConnectGoogleSheets?: () => void;
  onShareEmail: (email: string, role: 'reader' | 'writer') => void;
  onRevokePermission: (perm: DrivePermission) => void;
  onCreateDriveBackup: () => void;
  onDownloadJsonBackup: () => void;
  onDownloadCsv: () => void;
  onRestoreJson: (data: LedgerData, fileName: string) => void;
  onSaveSettings: (nextSettings: BusinessSettings) => Promise<void>;
}

export function BackupShareView({
  isLocalMode,
  sheetMeta,
  ledgerData,
  permissions,
  backupFiles,
  auditLog,
  readOnly,
  isBusy,
  onToggleReadOnly,
  onRefreshData,
  onSwitchSheet,
  onConnectGoogleSheets,
  onShareEmail,
  onRevokePermission,
  onCreateDriveBackup,
  onDownloadJsonBackup,
  onDownloadCsv,
  onRestoreJson,
  onSaveSettings,
}: BackupShareViewProps) {
  const [settingsForm, setSettingsForm] = useState<BusinessSettings>(ledgerData.settings);
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);
  const [exportMonth, setExportMonth] = useState(currentMonthISO());
  const [exportYear, setExportYear] = useState(currentYearISO());

  const [shareEmail, setShareEmail] = useState('');
  const [shareRole, setShareRole] = useState<'reader' | 'writer'>('reader');

  const [newPin, setNewPin] = useState('');
  const [pinMsg, setPinMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsMsg(null);
    await onSaveSettings(settingsForm);
    setSettingsMsg(
      isLocalMode
        ? 'Default invoice details saved on this phone.'
        : 'Default invoice details saved to Google Sheets.'
    );
  };

  const handleShareSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const email = shareEmail.trim();
    if (!email || !email.includes('@')) return;
    onShareEmail(email, shareRole);
    setShareEmail('');
  };

  const handleSetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinMsg(null);
    if (!/^\d{4}$/.test(newPin)) {
      setPinMsg('Enter exactly 4 digits for your PIN.');
      return;
    }
    const hashed = await hashPin(newPin);
    await onSaveSettings({ ...ledgerData.settings, pinHash: hashed });
    setSettingsForm((prev) => ({ ...prev, pinHash: hashed }));
    setNewPin('');
    setPinMsg('4-digit PIN lock enabled.');
  };

  const handleRemovePin = async () => {
    await onSaveSettings({ ...ledgerData.settings, pinHash: '' });
    setSettingsForm((prev) => ({ ...prev, pinHash: '' }));
    setPinMsg('PIN lock removed.');
  };

  const handleJsonUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || !Array.isArray(parsed.entries)) {
          setPinMsg('Invalid backup file format. Choose a Legder JSON backup.');
          return;
        }
        onRestoreJson(
          {
            entries: parsed.entries,
            inventory: Array.isArray(parsed.inventory) ? parsed.inventory : ledgerData.inventory,
            customers: Array.isArray(parsed.customers) ? parsed.customers : ledgerData.customers,
            settings: parsed.settings || ledgerData.settings,
            auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : [],
          },
          file.name
        );
      } catch {
        setPinMsg('Could not read that JSON file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0F172A] tracking-tight">
          Settings, Accounting &amp; Backup
        </h1>
        <p className="text-sm text-[#64748B] mt-0.5">
          Set your default invoice details once, export accounting Excel reports, share &amp; protect data
        </p>
      </div>

      {/* 1. One-time Default Invoice Settings */}
      <form
        onSubmit={handleSaveProfile}
        className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              Default Invoice Company Details
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Printed automatically on every GST bill PDF you download
            </p>
          </div>
          {settingsMsg && (
            <span className="text-xs font-semibold text-[#EA580C]">{settingsMsg}</span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Company Name</label>
            <input
              type="text"
              value={settingsForm.businessName}
              onChange={(e) => setSettingsForm({ ...settingsForm, businessName: e.target.value })}
              placeholder="Shiv Agro Product"
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">GST No (GSTIN)</label>
            <input
              type="text"
              value={settingsForm.gstin}
              onChange={(e) =>
                setSettingsForm({ ...settingsForm, gstin: e.target.value.toUpperCase() })
              }
              placeholder="27ABCDE1234F1Z5"
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] font-mono text-sm uppercase"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">
              Mobile / Phone No
            </label>
            <input
              type="tel"
              value={settingsForm.phone}
              onChange={(e) => setSettingsForm({ ...settingsForm, phone: e.target.value })}
              placeholder="10-digit mobile number"
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Email ID</label>
            <input
              type="email"
              value={settingsForm.email}
              onChange={(e) => setSettingsForm({ ...settingsForm, email: e.target.value })}
              placeholder="company@email.com"
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-[#475569] mb-1">
              Business Address
            </label>
            <input
              type="text"
              value={settingsForm.address}
              onChange={(e) => setSettingsForm({ ...settingsForm, address: e.target.value })}
              placeholder="Plot / shop, road, city, state, PIN"
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">State</label>
            <select
              value={settingsForm.state}
              onChange={(e) => setSettingsForm({ ...settingsForm, state: e.target.value })}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] text-sm bg-white"
            >
              {INDIAN_STATES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Invoice Prefix</label>
            <input
              type="text"
              value={settingsForm.invoicePrefix}
              onChange={(e) =>
                setSettingsForm({ ...settingsForm, invoicePrefix: e.target.value.toUpperCase() })
              }
              placeholder="SAP"
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] font-mono text-sm uppercase"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Default GST %</label>
            <select
              value={settingsForm.defaultGstRate}
              onChange={(e) =>
                setSettingsForm({ ...settingsForm, defaultGstRate: Number(e.target.value) })
              }
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] text-sm bg-white"
            >
              {GST_RATE_OPTIONS.map((r) => (
                <option key={r} value={r}>
                  {r}% GST
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Bank Name</label>
            <input
              type="text"
              value={settingsForm.bankName}
              onChange={(e) => setSettingsForm({ ...settingsForm, bankName: e.target.value })}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Account Number</label>
            <input
              type="text"
              value={settingsForm.accountNo}
              onChange={(e) => setSettingsForm({ ...settingsForm, accountNo: e.target.value })}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] font-mono text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">IFSC &amp; UPI ID</label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={settingsForm.ifsc}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, ifsc: e.target.value.toUpperCase() })
                }
                placeholder="IFSC"
                className="w-full min-h-[44px] px-2.5 rounded-xl border border-[#CBD5E1] font-mono text-xs uppercase"
              />
              <input
                type="text"
                value={settingsForm.upiId}
                onChange={(e) => setSettingsForm({ ...settingsForm, upiId: e.target.value })}
                placeholder="name@upi"
                className="w-full min-h-[44px] px-2.5 rounded-xl border border-[#CBD5E1] text-xs"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isBusy || readOnly}
            className="min-h-[46px] px-5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            Save Default Invoice Details
          </button>
        </div>
      </form>

      {/* 2. Separate Excel Accounting Downloads + Google Sheets Link */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-[#EA580C]" />
            <h2 className="text-base font-semibold text-[#0F172A]">
              Accounting Excel Reports (.xlsx)
            </h2>
          </div>
          <p className="text-xs text-[#64748B]">
            Download clean Excel files for your CA or GST filing.
            {!isLocalMode && (
              <>
                {' '}
                Also synced inside the <strong>Accounting</strong> tab of your Google Sheet.
              </>
            )}
          </p>

          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <input
                type="month"
                value={exportMonth}
                onChange={(e) => setExportMonth(e.target.value)}
                className="flex-1 min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] text-sm tabular-nums"
              />
              <button
                type="button"
                onClick={() =>
                  downloadAccountingExcel({
                    entries: ledgerData.entries,
                    mode: 'month',
                    period: exportMonth,
                    businessName: settingsForm.businessName,
                  })
                }
                className="min-h-[44px] px-4 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold whitespace-nowrap"
              >
                Download {formatMonthDisplay(exportMonth)}
              </button>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={2020}
                max={2035}
                value={exportYear}
                onChange={(e) => setExportYear(e.target.value)}
                className="flex-1 min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] font-mono text-sm tabular-nums"
              />
              <button
                type="button"
                onClick={() =>
                  downloadAccountingExcel({
                    entries: ledgerData.entries,
                    mode: 'year',
                    period: exportYear,
                    businessName: settingsForm.businessName,
                  })
                }
                className="min-h-[44px] px-4 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-semibold whitespace-nowrap"
              >
                Download Year {exportYear}
              </button>
            </div>
          </div>
        </section>

        {isLocalMode || !sheetMeta ? (
          <section className="bg-white border border-[#E2E8F0] rounded-2xl p-5 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <Smartphone className="h-5 w-5 text-[#EA580C]" />
                <h2 className="text-base font-semibold text-[#0F172A]">
                  Stored on This Phone (Offline)
                </h2>
              </div>
              <p className="text-xs text-[#64748B] mt-2 leading-relaxed">
                No hosting or internet needed. All {ledgerData.entries.length} records,{' '}
                {ledgerData.inventory.length} products, and invoice settings are saved privately in
                this device&apos;s browser storage.
              </p>
              <p className="text-xs text-[#B45309] mt-2 leading-relaxed font-medium">
                Important: Download a JSON or Excel backup regularly so you can restore your data if
                you clear browser storage or change phones.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <PWAInstallButton compact />
              {onConnectGoogleSheets && (
                <button
                  type="button"
                  onClick={onConnectGoogleSheets}
                  className="min-h-[44px] px-4 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  Connect Google Sheets (Optional)
                </button>
              )}
            </div>
          </section>
        ) : (
          <section className="bg-white border border-[#E2E8F0] rounded-2xl p-5 flex flex-col justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">Connected Google Sheet</h2>
              <p className="text-sm font-medium text-[#334155] mt-2 truncate">{sheetMeta.title}</p>
              <p className="text-xs text-[#64748B] mt-1">
                {ledgerData.entries.length} total records · {sheetMeta.tabs.length} tabs (including
                Sales Orders, Delivered Sales, Production &amp; Accounting)
              </p>
              <p className="text-xs text-[#64748B] mt-1">
                Last backup:{' '}
                {ledgerData.settings.lastBackupAt
                  ? new Date(ledgerData.settings.lastBackupAt).toLocaleString('en-IN')
                  : 'Not yet backed up'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href={sheetMeta.sheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-4 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open in Google Sheets
              </a>
              <button
                type="button"
                onClick={onRefreshData}
                disabled={isBusy}
                className="min-h-[44px] px-3.5 rounded-xl border border-[#CBD5E1] text-xs font-semibold text-[#334155] inline-flex items-center gap-1.5"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                Sync
              </button>
              <button
                type="button"
                onClick={onSwitchSheet}
                className="min-h-[44px] px-3.5 rounded-xl border border-[#CBD5E1] text-xs font-medium text-[#334155]"
              >
                Switch Sheet
              </button>
            </div>
          </section>
        )}
      </div>

      {/* 3. Share & Backup Grid */}
      <div className={`grid grid-cols-1 ${!isLocalMode && sheetMeta ? 'lg:grid-cols-2' : ''} gap-6`}>
        {!isLocalMode && sheetMeta && (
          <section className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Share2 className="h-5 w-5 text-[#EA580C]" />
              <h2 className="text-base font-semibold text-[#0F172A]">Share Google Sheet</h2>
            </div>
            <form onSubmit={handleShareSubmit} className="flex flex-col sm:flex-row gap-2">
              <input
                type="email"
                required
                value={shareEmail}
                onChange={(e) => setShareEmail(e.target.value)}
                placeholder="name@gmail.com"
                className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-[#CBD5E1] text-sm"
              />
              <select
                value={shareRole}
                onChange={(e) => setShareRole(e.target.value as 'reader' | 'writer')}
                className="min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] text-sm bg-white"
              >
                <option value="reader">Viewer</option>
                <option value="writer">Editor</option>
              </select>
              <button
                type="submit"
                disabled={isBusy || !shareEmail.trim()}
                className="min-h-[44px] px-4 rounded-xl bg-[#0F172A] text-white text-xs font-semibold disabled:opacity-50"
              >
                Share
              </button>
            </form>

            <div className="pt-3 border-t border-[#F1F5F9] space-y-2">
              {permissions.length === 0 ? (
                <p className="text-xs text-[#64748B]">Only you have access right now.</p>
              ) : (
                permissions.map((perm) => (
                  <div key={perm.id} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-[#0F172A] truncate">
                        {perm.emailAddress || perm.displayName || perm.type}
                      </p>
                      <p className="text-[#64748B] capitalize">
                        {perm.role === 'writer' ? 'Editor' : perm.role === 'reader' ? 'Viewer' : perm.role}
                      </p>
                    </div>
                    {perm.role !== 'owner' && (
                      <button
                        type="button"
                        onClick={() => onRevokePermission(perm)}
                        className="min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center text-[#B91C1C] hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>
        )}

        <section className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <CloudUpload className="h-5 w-5 text-[#EA580C]" />
            <h2 className="text-base font-semibold text-[#0F172A]">Backup &amp; Recovery</h2>
          </div>
          <div className={`grid grid-cols-1 ${isLocalMode ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-2.5`}>
            {!isLocalMode && sheetMeta && (
              <button
                type="button"
                disabled={isBusy}
                onClick={onCreateDriveBackup}
                className="min-h-[46px] px-4 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold inline-flex items-center justify-center gap-2"
              >
                <CloudUpload className="h-4 w-4" />
                Save Drive Backup
              </button>
            )}
            <button
              type="button"
              onClick={onDownloadJsonBackup}
              className={`min-h-[46px] px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 ${
                isLocalMode
                  ? 'bg-[#EA580C] hover:bg-[#C2410C] text-white'
                  : 'border border-[#CBD5E1] text-[#0F172A]'
              }`}
            >
              <Download className="h-4 w-4" />
              Download JSON
            </button>
            <button
              type="button"
              onClick={onDownloadCsv}
              className="min-h-[46px] px-4 rounded-xl border border-[#CBD5E1] text-[#0F172A] text-xs font-semibold inline-flex items-center justify-center gap-2"
            >
              <Download className="h-4 w-4" />
              Export CSV
            </button>
            <button
              type="button"
              disabled={isBusy || readOnly}
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[46px] px-4 rounded-xl border border-[#CBD5E1] text-[#0F172A] text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Upload className="h-4 w-4" />
              Restore JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleJsonUpload}
              className="hidden"
            />
          </div>
          {!isLocalMode && backupFiles.length > 0 && (
            <div className="pt-2 border-t border-[#F1F5F9] space-y-1 max-h-32 overflow-y-auto">
              {backupFiles.slice(0, 6).map((bf) => (
                <a
                  key={bf.id}
                  href={bf.webViewLink || `https://docs.google.com/spreadsheets/d/${bf.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-2 p-2 rounded-lg hover:bg-[#F8FAFC] text-xs"
                >
                  <span className="font-medium text-[#0F172A] truncate">{bf.name}</span>
                  <span className="text-[#64748B] shrink-0 tabular-nums">
                    {new Date(bf.modifiedTime).toLocaleDateString('en-IN')}
                  </span>
                </a>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* 4. Data Protection */}
      <section className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="h-5 w-5 text-[#EA580C]" />
          <h2 className="text-base font-semibold text-[#0F172A]">Data Protection</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-[#0F172A]">Read-Only Lock</p>
              <p className="text-xs text-[#64748B] mt-0.5">
                Prevent accidental edits while viewing data on mobile.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onToggleReadOnly(!readOnly)}
              className={`min-h-[42px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                readOnly
                  ? 'bg-amber-600 text-white'
                  : 'bg-white border border-[#CBD5E1] text-[#0F172A]'
              }`}
            >
              {readOnly ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
              {readOnly ? 'Locked' : 'Unlocked'}
            </button>
          </div>

          <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2">
            <p className="text-sm font-semibold text-[#0F172A]">4-Digit App PIN Lock</p>
            <form onSubmit={handleSetPin} className="flex items-center gap-2">
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="4-digit PIN"
                className="w-32 min-h-[40px] px-3 rounded-lg border border-[#CBD5E1] bg-white font-mono text-sm tracking-widest"
              />
              <button
                type="submit"
                disabled={isBusy || readOnly || newPin.length !== 4}
                className="min-h-[40px] px-3.5 rounded-lg bg-[#0F172A] text-white text-xs font-semibold disabled:opacity-50"
              >
                {ledgerData.settings.pinHash ? 'Change' : 'Set PIN'}
              </button>
              {ledgerData.settings.pinHash && (
                <button
                  type="button"
                  disabled={isBusy || readOnly}
                  onClick={handleRemovePin}
                  className="min-h-[40px] px-3 rounded-lg text-xs font-medium text-[#B91C1C]"
                >
                  Remove
                </button>
              )}
            </form>
            {pinMsg && <p className="text-xs text-[#EA580C] font-medium">{pinMsg}</p>}
          </div>
        </div>
      </section>

      {auditLog.length > 0 && (
        <section className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E2E8F0]">
            <h2 className="text-sm font-semibold text-[#0F172A]">Recent Activity Log</h2>
          </div>
          <div className="divide-y divide-[#F1F5F9] max-h-56 overflow-y-auto">
            {auditLog.slice(0, 20).map((log, i) => (
              <div
                key={`${log.timestamp}-${i}`}
                className="px-5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
              >
                <div>
                  <span className="font-semibold text-[#0F172A]">{log.action}</span>
                  <span className="text-[#64748B]"> · {log.summary}</span>
                </div>
                <span className="font-mono text-[#64748B] tabular-nums shrink-0">
                  {log.timestamp ? new Date(log.timestamp).toLocaleString('en-IN') : ''}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
