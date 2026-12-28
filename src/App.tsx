/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Boxes,
  ExternalLink,
  FileText,
  LayoutDashboard,
  ListOrdered,
  Lock,
  LogOut,
  PlusCircle,
  RefreshCw,
  Settings,
  Zap,
} from 'lucide-react';
import {
  ActiveTab,
  BusinessSettings,
  ConfirmDialogState,
  DEFAULT_SETTINGS,
  DriveFileSummary,
  DrivePermission,
  InventoryItem,
  LedgerData,
  LedgerEntry,
  SheetMetadata,
} from './types';
import { clearCachedToken, googleSignIn, initAuth, logout } from './lib/auth';
import {
  appendAuditLog,
  createDriveBackupCopy,
  createLegderSpreadsheet,
  ensureLegderTabs,
  exportEntriesToCsv,
  listAppSpreadsheets,
  listFilePermissions,
  loadLedgerData,
  revokeSpreadsheetPermission,
  shareSpreadsheet,
  SheetsApiError,
  syncCustomers,
  syncEntriesAndSummaries,
  syncFullBackupRestore,
  syncInventory,
  syncSettings,
  triggerFileDownload,
} from './lib/sheets';
import { computeInventoryStatus, round2, todayISO } from './lib/calculations';
import { downloadGstInvoicePdf } from './lib/invoicePdf';
import {
  getSavedStorageMode,
  loadLocalLedgerData,
  saveLocalLedgerData,
  setSavedStorageMode,
  StorageMode,
} from './lib/localStorageDb';
import { SignedOutLanding } from './components/SignedOutLanding';
import { SheetSetup } from './components/SheetSetup';
import { ConfirmDialog } from './components/ConfirmDialog';
import { PinLockOverlay } from './components/PinLockOverlay';
import { DashboardView } from './components/DashboardView';
import { EntryFormView } from './components/EntryFormView';
import { EntriesListView } from './components/EntriesListView';
import { InventoryView } from './components/InventoryView';
import { InvoicesView } from './components/InvoicesView';
import { QuickBillView } from './components/QuickBillView';
import { BackupShareView } from './components/BackupShareView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

const LAST_SHEET_KEY = 'legder_last_sheet_id';
const READ_ONLY_KEY = 'legder_read_only';

const EMPTY_DATA: LedgerData = {
  entries: [],
  inventory: [],
  customers: [],
  settings: DEFAULT_SETTINGS,
  auditLog: [],
};

const CLOSED_CONFIRM: ConfirmDialogState = {
  open: false,
  title: '',
  message: '',
  confirmLabel: 'Confirm',
  variant: 'default',
  onConfirm: () => {},
};

export default function App() {
  const initialStorageMode = getSavedStorageMode();
  const [storageMode, setStorageMode] = useState<StorageMode>(initialStorageMode);
  const [isCheckingAuth, setIsCheckingAuth] = useState(initialStorageMode === 'sheets');
  const [needsAuth, setNeedsAuth] = useState(initialStorageMode !== 'local');
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [sheetMeta, setSheetMeta] = useState<SheetMetadata | null>(null);
  const [existingFiles, setExistingFiles] = useState<DriveFileSummary[]>([]);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [isConnectingSheet, setIsConnectingSheet] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);

  const [ledgerData, setLedgerData] = useState<LedgerData>(() =>
    initialStorageMode === 'local' ? loadLocalLedgerData() : EMPTY_DATA
  );
  const [permissions, setPermissions] = useState<DrivePermission[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [prevTab, setPrevTab] = useState<ActiveTab>('dashboard');
  const [editingEntry, setEditingEntry] = useState<LedgerEntry | null>(null);
  const [readOnly, setReadOnly] = useState<boolean>(() => {
    try {
      return localStorage.getItem(READ_ONLY_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [pinUnlocked, setPinUnlocked] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmDialogState>(CLOSED_CONFIRM);

  const navigateTo = useCallback(
    (tab: ActiveTab) => {
      if (tab !== activeTab) {
        if (activeTab !== 'entry') setPrevTab(activeTab);
        if (tab !== 'entry') setEditingEntry(null);
        setActiveTab(tab);
        window.scrollTo({ top: 0 });
      }
    },
    [activeTab]
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  const handleApiError = useCallback((err: unknown, fallback: string) => {
    if (err instanceof SheetsApiError && err.status === 401) {
      clearCachedToken();
      setToken(null);
      setNeedsAuth(true);
      setAuthNotice('Your Google session expired. Please sign in again to continue syncing.');
      return;
    }
    const message = err instanceof Error ? err.message : fallback;
    setWorkspaceError(message);
    setSheetError(message);
  }, []);

  const isLocalMode = storageMode === 'local';

  useEffect(() => {
    if (storageMode !== 'sheets') {
      setIsCheckingAuth(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setIsCheckingAuth(false);
    }, 1500);
    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        window.clearTimeout(timer);
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setStorageMode('sheets');
        setSavedStorageMode('sheets');
        setIsCheckingAuth(false);
      },
      () => {
        window.clearTimeout(timer);
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return () => {
      window.clearTimeout(timer);
      unsubscribe();
    };
  }, [storageMode]);

  const fetchDriveFiles = useCallback(
    async (activeToken: string) => {
      setIsLoadingFiles(true);
      try {
        const files = await listAppSpreadsheets(activeToken);
        setExistingFiles(files);
      } catch (err) {
        handleApiError(err, 'Could not load your Google Sheets list.');
      } finally {
        setIsLoadingFiles(false);
      }
    },
    [handleApiError]
  );

  const loadWorkspace = useCallback(
    async (spreadsheetId: string, activeToken: string, ownerEmail: string) => {
      setIsLoadingData(true);
      setWorkspaceError(null);
      setSheetError(null);
      try {
        const meta = await ensureLegderTabs(spreadsheetId, ownerEmail, activeToken);
        const [data, perms] = await Promise.all([
          loadLedgerData(spreadsheetId, activeToken),
          listFilePermissions(spreadsheetId, activeToken).catch(() => []),
        ]);
        setSheetMeta(meta);
        setLedgerData(data);
        setPermissions(perms);
        try {
          localStorage.setItem(LAST_SHEET_KEY, spreadsheetId);
        } catch {
          // ignore
        }
        listAppSpreadsheets(activeToken)
          .then(setExistingFiles)
          .catch(() => {});
      } catch (err) {
        handleApiError(
          err,
          'Could not connect to that Google Sheet. Check the link and permissions.'
        );
      } finally {
        setIsLoadingData(false);
      }
    },
    [handleApiError]
  );

  useEffect(() => {
    if (storageMode !== 'sheets' || !token || needsAuth) return;
    fetchDriveFiles(token);
    let lastId: string | null = null;
    try {
      lastId = localStorage.getItem(LAST_SHEET_KEY);
    } catch {
      lastId = null;
    }
    if (lastId && !sheetMeta) {
      loadWorkspace(lastId, token, user?.email || '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, needsAuth, storageMode]);

  const handleUseOffline = () => {
    const data = loadLocalLedgerData();
    setLedgerData(data);
    setStorageMode('local');
    setSavedStorageMode('local');
    setNeedsAuth(false);
    setIsCheckingAuth(false);
    setWorkspaceError(null);
    setAuthNotice(null);
    setActiveTab('dashboard');
    showToast('Offline phone mode ready — no hosting required.');
  };

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      if (result) {
        setUser(result.user);
        setToken(result.accessToken);
        setStorageMode('sheets');
        setSavedStorageMode('sheets');
        setNeedsAuth(false);
      }
    } catch {
      setAuthNotice('Sign-in was cancelled or blocked. Please allow pop-ups and try again.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleConnectGoogleSheetsFromLocal = () => {
    setStorageMode('none');
    setSavedStorageMode('none');
    setNeedsAuth(true);
    setAuthNotice('Sign in with Google to sync with Sheets. Your phone data stays safely saved.');
  };

  const handleLogout = async () => {
    if (storageMode === 'local') {
      setStorageMode('none');
      setSavedStorageMode('none');
      setPinUnlocked(false);
      setNeedsAuth(true);
      setActiveTab('dashboard');
      return;
    }
    await logout();
    setUser(null);
    setToken(null);
    setSheetMeta(null);
    setLedgerData(EMPTY_DATA);
    setStorageMode('none');
    setSavedStorageMode('none');
    setPinUnlocked(false);
    setNeedsAuth(true);
  };

  const maybeOfferLocalImport = useCallback(
    (spreadsheetId: string, title: string, activeToken: string) => {
      const localData = loadLocalLedgerData();
      if (localData.entries.length === 0) return;
      setConfirmState({
        open: true,
        title: 'Import your offline phone records?',
        message: `Found ${localData.entries.length} records saved on this phone. Copy them into "${title}" now?`,
        confirmLabel: 'Copy to Sheet',
        variant: 'default',
        onConfirm: async () => {
          setIsBusy(true);
          try {
            await syncFullBackupRestore(spreadsheetId, localData, activeToken);
            setLedgerData(localData);
            setConfirmState(CLOSED_CONFIRM);
            showToast('Phone records copied to Google Sheets.');
          } catch (err) {
            handleApiError(err, 'Could not copy offline records.');
          } finally {
            setIsBusy(false);
          }
        },
      });
    },
    [handleApiError, showToast]
  );

  const handleCreateNewSheet = async (title: string, businessName: string) => {
    if (!token) return;
    setIsConnectingSheet(true);
    setSheetError(null);
    try {
      const meta = await createLegderSpreadsheet(
        title,
        user?.email || '',
        businessName || 'Shiv Agro Product',
        token
      );
      await loadWorkspace(meta.spreadsheetId, token, user?.email || '');
      showToast('Created your new Legder Google Sheet.');
      maybeOfferLocalImport(meta.spreadsheetId, meta.title, token);
    } catch (err) {
      handleApiError(err, 'Failed to create Google Sheet.');
    } finally {
      setIsConnectingSheet(false);
    }
  };

  const handleConnectExisting = async (spreadsheetId: string) => {
    if (!token) return;
    setIsConnectingSheet(true);
    setSheetError(null);
    try {
      await loadWorkspace(spreadsheetId, token, user?.email || '');
      showToast('Connected to Google Sheet.');
    } finally {
      setIsConnectingSheet(false);
    }
  };

  const handleSwitchSheet = () => {
    setSheetMeta(null);
    setLedgerData(EMPTY_DATA);
    try {
      localStorage.removeItem(LAST_SHEET_KEY);
    } catch {
      // ignore
    }
    if (token) fetchDriveFiles(token);
  };

  const handleToggleReadOnly = (next: boolean) => {
    setReadOnly(next);
    try {
      localStorage.setItem(READ_ONLY_KEY, String(next));
    } catch {
      // ignore
    }
    showToast(next ? 'Read-only lock enabled.' : 'Read-only lock turned off.');
  };

  const inventoryStatus = useMemo(
    () => computeInventoryStatus(ledgerData.inventory, ledgerData.entries),
    [ledgerData.inventory, ledgerData.entries]
  );

  const handleSubmitBatch = async (
    newEntries: LedgerEntry[],
    isEdit: boolean,
    downloadPdfAfter: boolean
  ) => {
    if (!isLocalMode && (!token || !sheetMeta)) {
      throw new Error('Not connected to Google Sheets.');
    }
    setIsBusy(true);
    setWorkspaceError(null);
    try {
      const editedIds = new Set(newEntries.map((x) => x.id));
      const nextEntries = isEdit
        ? ledgerData.entries.map((e) => (editedIds.has(e.id) ? newEntries.find((n) => n.id === e.id)! : e))
        : [...newEntries, ...ledgerData.entries];
      nextEntries.sort((a, b) => (b.date + b.updatedAt).localeCompare(a.date + a.updatedAt));

      if (!isLocalMode && token && sheetMeta) {
        await syncEntriesAndSummaries(sheetMeta.spreadsheetId, nextEntries, token);
      }

      // Save customer phone / delivery address / GSTIN automatically
      const sample = newEntries[0];
      let nextCustomers = ledgerData.customers;
      let customersChanged = false;
      if (sample.entryKind === 'order' && sample.customerName) {
        const existingIdx = ledgerData.customers.findIndex(
          (c) => c.name.toLowerCase() === sample.customerName.toLowerCase()
        );
        if (existingIdx === -1) {
          nextCustomers = [
            ...ledgerData.customers,
            {
              id: `CUST-${Date.now().toString(36).toUpperCase()}`,
              name: sample.customerName,
              phone: sample.customerPhone,
              address: sample.customerAddress,
              gstin: sample.customerGst,
              state: ledgerData.settings.state || 'Maharashtra',
              notes: '',
            },
          ];
          customersChanged = true;
        } else {
          const prev = ledgerData.customers[existingIdx];
          if (
            (sample.customerPhone && !prev.phone) ||
            (sample.customerAddress && !prev.address) ||
            (sample.customerGst && !prev.gstin)
          ) {
            nextCustomers = ledgerData.customers.map((c, idx) =>
              idx === existingIdx
                ? {
                    ...c,
                    phone: sample.customerPhone || c.phone,
                    address: sample.customerAddress || c.address,
                    gstin: sample.customerGst || c.gstin,
                  }
                : c
            );
            customersChanged = true;
          }
        }
      }

      if (customersChanged && !isLocalMode && token && sheetMeta) {
        await syncCustomers(sheetMeta.spreadsheetId, nextCustomers, token);
      }

      const summaryText =
        sample.entryKind === 'production'
          ? `Prepared ${sample.preparedQty} packs of ${sample.productType} (${sample.packSize})`
          : `${sample.orderStatus} ${sample.invoiceNo}: ${newEntries.length} item(s) for ${sample.customerName || 'Walk-in'}`;
      const auditRow = {
        timestamp: new Date().toISOString(),
        userEmail: isLocalMode ? 'Local Device' : user?.email || '',
        action: isEdit
          ? 'EDIT_ENTRY'
          : sample.entryKind === 'production'
            ? 'ADD_PRODUCTION'
            : sample.orderStatus === 'Delivered'
              ? 'ADD_DELIVERED_SALE'
              : 'ADD_SALES_ORDER',
        recordId: sample.invoiceNo || sample.id,
        summary: summaryText,
      };
      if (!isLocalMode && token && sheetMeta) {
        await appendAuditLog(sheetMeta.spreadsheetId, auditRow, token);
      }

      const nextData: LedgerData = {
        ...ledgerData,
        entries: nextEntries,
        customers: nextCustomers,
        auditLog: [auditRow, ...ledgerData.auditLog],
      };
      if (isLocalMode) saveLocalLedgerData(nextData);
      setLedgerData(nextData);

      if (downloadPdfAfter && sample.entryKind === 'order') {
        const extraTotal = round2(
          newEntries.reduce((s, e) => s + (e.additionalCharges || 0), 0)
        );
        const extraLabel = newEntries.find((e) => e.additionalChargeLabel)?.additionalChargeLabel || '';
        downloadGstInvoicePdf({
          invoiceNo: sample.invoiceNo,
          invoiceDate: sample.date,
          customerName: sample.customerName || 'Walk-in Customer',
          customerGst: sample.customerGst,
          customerPhone: sample.customerPhone,
          customerAddress: sample.customerAddress,
          taxMode: sample.taxMode,
          items: newEntries.map((e) => ({
            productType: e.productType,
            packSize: e.packSize,
            hsnCode: e.hsnCode || '1902',
            qty: e.orderStatus === 'Delivered' ? e.deliveredQty || e.orderQty : e.orderQty,
            unitPrice: e.unitPrice,
            gstRate: e.gstRate,
            taxableAmount: e.taxableAmount,
            cgstAmount: e.cgstAmount,
            sgstAmount: e.sgstAmount,
            igstAmount: e.igstAmount,
            totalAmount: round2(e.taxableAmount + e.cgstAmount + e.sgstAmount + e.igstAmount),
          })),
          additionalChargeLabel: extraLabel,
          additionalCharges: extraTotal,
          paymentStatus: sample.paymentStatus,
          amountReceived: newEntries.reduce((s, e) => s + e.amountReceived, 0),
          settings: ledgerData.settings,
        });
      }

      if (isEdit) {
        setEditingEntry(null);
        setActiveTab('entries');
        showToast(isLocalMode ? 'Updated on this phone.' : 'Updated in Google Sheets.');
      } else {
        showToast(isLocalMode ? 'Saved on this phone.' : 'Saved & synced to Google Sheets.');
      }
    } catch (err) {
      handleApiError(err, isLocalMode ? 'Could not save locally.' : 'Could not save to Google Sheets.');
      throw err;
    } finally {
      setIsBusy(false);
    }
  };

  const handleMoveToDelivered = (entry: LedgerEntry) => {
    if (!isLocalMode && (!token || !sheetMeta)) return;
    const avail =
      inventoryStatus.find(
        (i) =>
          i.productType.toLowerCase() === entry.productType.toLowerCase() &&
          i.packSize.toLowerCase() === entry.packSize.toLowerCase()
      )?.availableStock ?? 0;
    const shortageNote =
      avail < entry.orderQty
        ? ` Warning: only ${avail} packs currently in stock (short by ${entry.orderQty - avail}).`
        : ` Current stock: ${avail} packs available.`;

    setConfirmState({
      open: true,
      title: `Move ${entry.invoiceNo || 'order'} to Delivered?`,
      message: `${entry.productType} (${entry.packSize}) × ${entry.orderQty} packs for ${entry.customerName || 'Walk-in'} will be moved to Delivered Sales & Accounting.${shortageNote}`,
      confirmLabel: 'Move to Delivered',
      variant: 'default',
      onConfirm: async () => {
        setIsBusy(true);
        try {
          const updated: LedgerEntry = {
            ...entry,
            orderStatus: 'Delivered',
            deliveredQty: entry.orderQty,
            updatedAt: new Date().toISOString(),
          };
          const nextEntries = ledgerData.entries.map((e) => (e.id === entry.id ? updated : e));
          if (!isLocalMode && token && sheetMeta) {
            await syncEntriesAndSummaries(sheetMeta.spreadsheetId, nextEntries, token);
          }
          const auditRow = {
            timestamp: new Date().toISOString(),
            userEmail: isLocalMode ? 'Local Device' : user?.email || '',
            action: 'MARK_DELIVERED',
            recordId: entry.invoiceNo || entry.id,
            summary: `Moved ${entry.productType} ${entry.packSize} × ${entry.orderQty} to Delivered`,
          };
          if (!isLocalMode && token && sheetMeta) {
            await appendAuditLog(sheetMeta.spreadsheetId, auditRow, token);
          }
          const nextData: LedgerData = {
            ...ledgerData,
            entries: nextEntries,
            auditLog: [auditRow, ...ledgerData.auditLog],
          };
          if (isLocalMode) saveLocalLedgerData(nextData);
          setLedgerData(nextData);
          setConfirmState(CLOSED_CONFIRM);
          showToast(
            isLocalMode
              ? 'Moved to Delivered Sales.'
              : 'Moved to Delivered Sales & Accounting sheet.'
          );
        } catch (err) {
          handleApiError(err, 'Could not move order to Delivered.');
        } finally {
          setIsBusy(false);
        }
      },
    });
  };

  const handleMarkPaid = (entry: LedgerEntry) => {
    if (!isLocalMode && (!token || !sheetMeta)) return;
    setConfirmState({
      open: true,
      title: 'Mark payment as Paid?',
      message: `Update ${entry.invoiceNo || 'invoice'} for ${entry.customerName || 'Walk-in'} to Paid in full.`,
      confirmLabel: 'Mark Paid',
      variant: 'default',
      onConfirm: async () => {
        setIsBusy(true);
        try {
          const updated: LedgerEntry = {
            ...entry,
            paymentStatus: 'Paid',
            amountReceived: entry.totalAmount,
            updatedAt: new Date().toISOString(),
          };
          const nextEntries = ledgerData.entries.map((e) => (e.id === entry.id ? updated : e));
          if (!isLocalMode && token && sheetMeta) {
            await syncEntriesAndSummaries(sheetMeta.spreadsheetId, nextEntries, token);
          }
          const nextData: LedgerData = { ...ledgerData, entries: nextEntries };
          if (isLocalMode) saveLocalLedgerData(nextData);
          setLedgerData(nextData);
          setConfirmState(CLOSED_CONFIRM);
          showToast(isLocalMode ? 'Marked as Paid.' : 'Marked as Paid & synced.');
        } catch (err) {
          handleApiError(err, 'Failed to update payment status.');
        } finally {
          setIsBusy(false);
        }
      },
    });
  };

  const handleRequestDeleteEntry = (entry: LedgerEntry) => {
    if (!isLocalMode && (!token || !sheetMeta)) return;
    setConfirmState({
      open: true,
      title: isLocalMode ? 'Delete this record?' : 'Delete this record from Google Sheets?',
      message: `This will remove ${entry.productType} (${entry.packSize}) from ${entry.date} and recalculate your totals.`,
      confirmLabel: 'Delete Record',
      variant: 'danger',
      onConfirm: async () => {
        setIsBusy(true);
        try {
          const nextEntries = ledgerData.entries.filter((e) => e.id !== entry.id);
          if (!isLocalMode && token && sheetMeta) {
            await syncEntriesAndSummaries(sheetMeta.spreadsheetId, nextEntries, token);
          }
          const auditRow = {
            timestamp: new Date().toISOString(),
            userEmail: isLocalMode ? 'Local Device' : user?.email || '',
            action: 'DELETE_ENTRY',
            recordId: entry.id,
            summary: `Deleted ${entry.productType} ${entry.packSize} (${entry.date})`,
          };
          if (!isLocalMode && token && sheetMeta) {
            await appendAuditLog(sheetMeta.spreadsheetId, auditRow, token);
          }
          const nextData: LedgerData = {
            ...ledgerData,
            entries: nextEntries,
            auditLog: [auditRow, ...ledgerData.auditLog],
          };
          if (isLocalMode) saveLocalLedgerData(nextData);
          setLedgerData(nextData);
          setConfirmState(CLOSED_CONFIRM);
          showToast('Record deleted.');
        } catch (err) {
          handleApiError(err, 'Failed to delete record.');
        } finally {
          setIsBusy(false);
        }
      },
    });
  };

  const handleSaveInventory = async (nextInventory: InventoryItem[], actionSummary: string) => {
    if (!isLocalMode && (!token || !sheetMeta)) return;
    setIsBusy(true);
    try {
      if (!isLocalMode && token && sheetMeta) {
        await syncInventory(sheetMeta.spreadsheetId, nextInventory, token);
      }
      const auditRow = {
        timestamp: new Date().toISOString(),
        userEmail: isLocalMode ? 'Local Device' : user?.email || '',
        action: 'UPDATE_INVENTORY',
        recordId: 'INVENTORY',
        summary: actionSummary,
      };
      if (!isLocalMode && token && sheetMeta) {
        await appendAuditLog(sheetMeta.spreadsheetId, auditRow, token);
      }
      const nextData: LedgerData = {
        ...ledgerData,
        inventory: nextInventory,
        auditLog: [auditRow, ...ledgerData.auditLog],
      };
      if (isLocalMode) saveLocalLedgerData(nextData);
      setLedgerData(nextData);
      showToast(
        isLocalMode ? 'Inventory saved on this phone.' : 'Inventory updated in Google Sheets.'
      );
    } catch (err) {
      handleApiError(err, 'Failed to update inventory.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSaveSettings = async (nextSettings: BusinessSettings) => {
    if (!isLocalMode && (!token || !sheetMeta)) return;
    setIsBusy(true);
    try {
      if (!isLocalMode && token && sheetMeta) {
        await syncSettings(sheetMeta.spreadsheetId, nextSettings, token);
      }
      const nextData: LedgerData = { ...ledgerData, settings: nextSettings };
      if (isLocalMode) saveLocalLedgerData(nextData);
      setLedgerData(nextData);
      showToast(
        isLocalMode ? 'Settings saved on this phone.' : 'Settings saved to Google Sheets.'
      );
    } catch (err) {
      handleApiError(err, 'Failed to save settings.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleShareEmail = (email: string, role: 'reader' | 'writer') => {
    if (!token || !sheetMeta) return;
    const roleLabel = role === 'writer' ? 'Editor' : 'Viewer';
    setConfirmState({
      open: true,
      title: `Share sheet with ${email}?`,
      message: `${email} will get ${roleLabel} access to "${sheetMeta.title}" in Google Drive.`,
      confirmLabel: `Grant ${roleLabel} Access`,
      variant: 'default',
      onConfirm: async () => {
        setIsBusy(true);
        try {
          await shareSpreadsheet(sheetMeta.spreadsheetId, email, role, token);
          const perms = await listFilePermissions(sheetMeta.spreadsheetId, token);
          setPermissions(perms);
          setConfirmState(CLOSED_CONFIRM);
          showToast(`Shared with ${email} as ${roleLabel}.`);
        } catch (err) {
          handleApiError(err, 'Could not share the spreadsheet.');
        } finally {
          setIsBusy(false);
        }
      },
    });
  };

  const handleRevokePermission = (perm: DrivePermission) => {
    if (!token || !sheetMeta) return;
    const label = perm.emailAddress || perm.displayName || perm.type;
    setConfirmState({
      open: true,
      title: `Remove access for ${label}?`,
      message: `${label} will no longer be able to access "${sheetMeta.title}".`,
      confirmLabel: 'Remove Access',
      variant: 'danger',
      onConfirm: async () => {
        setIsBusy(true);
        try {
          await revokeSpreadsheetPermission(sheetMeta.spreadsheetId, perm.id, token);
          setPermissions((prev) => prev.filter((p) => p.id !== perm.id));
          setConfirmState(CLOSED_CONFIRM);
          showToast(`Removed access for ${label}.`);
        } catch (err) {
          handleApiError(err, 'Could not remove access.');
        } finally {
          setIsBusy(false);
        }
      },
    });
  };

  const handleCreateDriveBackup = () => {
    if (!token || !sheetMeta) return;
    setConfirmState({
      open: true,
      title: 'Create a backup copy in Google Drive?',
      message: `A timestamped copy of "${sheetMeta.title}" will be saved in your Google Drive.`,
      confirmLabel: 'Create Backup',
      variant: 'default',
      onConfirm: async () => {
        setIsBusy(true);
        try {
          const copy = await createDriveBackupCopy(sheetMeta.spreadsheetId, sheetMeta.title, token);
          const nowIso = new Date().toISOString();
          const nextSettings = { ...ledgerData.settings, lastBackupAt: nowIso };
          await syncSettings(sheetMeta.spreadsheetId, nextSettings, token);
          setLedgerData((prev) => ({ ...prev, settings: nextSettings }));
          setExistingFiles((prev) => [copy, ...prev]);
          setConfirmState(CLOSED_CONFIRM);
          showToast('Backup copy saved to Google Drive.');
        } catch (err) {
          handleApiError(err, 'Backup copy failed.');
        } finally {
          setIsBusy(false);
        }
      },
    });
  };

  const handleDownloadJsonBackup = () => {
    const payload = {
      app: 'Legder',
      exportedAt: new Date().toISOString(),
      spreadsheetTitle: sheetMeta?.title || 'Shiv Agro Product',
      ...ledgerData,
    };
    triggerFileDownload(
      JSON.stringify(payload, null, 2),
      `shiv-agro-backup-${todayISO()}.json`,
      'application/json'
    );
    showToast('JSON backup downloaded.');
  };

  const handleDownloadCsv = () => {
    triggerFileDownload(
      exportEntriesToCsv(ledgerData.entries),
      `shiv-agro-entries-${todayISO()}.csv`,
      'text/csv;charset=utf-8;'
    );
    showToast('Entries exported as CSV.');
  };

  const handleRestoreJson = (restoredData: LedgerData, fileName: string) => {
    if (!isLocalMode && (!token || !sheetMeta)) return;
    setConfirmState({
      open: true,
      title: isLocalMode
        ? 'Restore backup onto this phone?'
        : 'Restore backup into current Google Sheet?',
      message: isLocalMode
        ? `Replace current phone data with ${restoredData.entries.length} records from "${fileName}".`
        : `Replace current data in "${sheetMeta?.title}" with ${restoredData.entries.length} records from "${fileName}".`,
      confirmLabel: 'Restore & Overwrite',
      variant: 'danger',
      onConfirm: async () => {
        setIsBusy(true);
        try {
          if (!isLocalMode && token && sheetMeta) {
            await syncFullBackupRestore(sheetMeta.spreadsheetId, restoredData, token);
          } else {
            saveLocalLedgerData(restoredData);
          }
          setLedgerData(restoredData);
          setConfirmState(CLOSED_CONFIRM);
          showToast(
            isLocalMode
              ? 'Backup restored on this phone.'
              : 'Backup restored to Google Sheets.'
          );
        } catch (err) {
          handleApiError(err, 'Could not restore backup file.');
        } finally {
          setIsBusy(false);
        }
      },
    });
  };

  const handleDownloadSingleInvoice = (entry: LedgerEntry) => {
    const cust = ledgerData.customers.find(
      (c) => c.name.toLowerCase() === entry.customerName.toLowerCase()
    );
    downloadGstInvoicePdf({
      invoiceNo: entry.invoiceNo || `SAP-${entry.date.replace(/-/g, '')}`,
      invoiceDate: entry.date,
      customerName: entry.customerName || 'Walk-in Customer',
      customerGst: entry.customerGst,
      customerAddress: entry.customerAddress || cust?.address || '',
      customerPhone: entry.customerPhone || cust?.phone || '',
      taxMode: entry.taxMode,
      items: [
        {
          productType: entry.productType,
          packSize: entry.packSize,
          hsnCode: entry.hsnCode || '1902',
          qty: entry.orderStatus === 'Delivered' ? entry.deliveredQty || entry.orderQty : entry.orderQty,
          unitPrice: entry.unitPrice,
          gstRate: entry.gstRate,
          taxableAmount: entry.taxableAmount,
          cgstAmount: entry.cgstAmount,
          sgstAmount: entry.sgstAmount,
          igstAmount: entry.igstAmount,
          totalAmount: round2(entry.taxableAmount + entry.cgstAmount + entry.sgstAmount + entry.igstAmount),
        },
      ],
      additionalChargeLabel: entry.additionalChargeLabel,
      additionalCharges: entry.additionalCharges,
      paymentStatus: entry.paymentStatus,
      amountReceived: entry.amountReceived,
      notes: entry.notes,
      settings: ledgerData.settings,
    });
    showToast('GST Invoice PDF downloaded.');
  };

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="text-center">
          <div className="mx-auto h-8 w-8 rounded-full border-2 border-[#E2E8F0] border-t-[#EA580C] animate-spin" />
          <p className="mt-3 text-sm text-[#64748B]">Loading Legder...</p>
        </div>
      </div>
    );
  }

  if (!isLocalMode && needsAuth) {
    return (
      <>
        <SignedOutLanding
          onSignIn={handleLogin}
          onUseOffline={handleUseOffline}
          isSigningIn={isLoggingIn}
          notice={authNotice}
        />
        <OfflineIndicator />
      </>
    );
  }

  if (!isLocalMode && !sheetMeta) {
    return (
      <>
        <SheetSetup
          userEmail={user?.email || ''}
          userName={user?.displayName || ''}
          existingFiles={existingFiles}
          isLoadingFiles={isLoadingFiles}
          isConnecting={isConnectingSheet || isLoadingData}
          error={sheetError}
          onCreateNew={handleCreateNewSheet}
          onConnectExisting={handleConnectExisting}
          onRefreshFiles={() => token && fetchDriveFiles(token)}
          onLogout={handleLogout}
        />
        <ConfirmDialog
          state={confirmState}
          isBusy={isBusy}
          onCancel={() => !isBusy && setConfirmState(CLOSED_CONFIRM)}
        />
        <OfflineIndicator />
      </>
    );
  }

  if (ledgerData.settings.pinHash && !pinUnlocked) {
    return (
      <>
        <PinLockOverlay
          expectedPinHash={ledgerData.settings.pinHash}
          onUnlock={() => setPinUnlocked(true)}
          onLogout={handleLogout}
        />
        <OfflineIndicator />
      </>
    );
  }

  const backupFiles = sheetMeta
    ? existingFiles.filter(
        (f) => f.id !== sheetMeta.spreadsheetId && f.name.toLowerCase().includes('backup')
      )
    : [];

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    mobileLabel: string;
    icon: typeof LayoutDashboard;
  }> = [
    { id: 'dashboard', label: 'Dashboard', mobileLabel: 'Home', icon: LayoutDashboard },
    { id: 'entry', label: 'New Entry', mobileLabel: 'Add', icon: PlusCircle },
    { id: 'entries', label: 'Orders & Sales', mobileLabel: 'Orders', icon: ListOrdered },
    { id: 'inventory', label: 'Inventory', mobileLabel: 'Stock', icon: Boxes },
    { id: 'invoices', label: 'GST Invoices', mobileLabel: 'Bills', icon: FileText },
    { id: 'quickbill', label: 'Quick Bill', mobileLabel: 'Quick', icon: Zap },
    { id: 'settings', label: 'Settings & Backup', mobileLabel: 'Settings', icon: Settings },
  ];

  // Bottom thumb-zone bar (5 primary mobile tabs; Quick Bill & Settings in compact top bar)
  const mobileTabs = navItems.slice(0, 5);

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-[#E2E8F0] z-30 no-print">
        <div className="h-16 px-5 flex flex-col justify-center border-b border-[#E2E8F0]">
          <span className="font-display text-xl font-bold tracking-tight text-[#EA580C] leading-none">
            Legder
          </span>
          <span className="text-[11px] text-[#64748B] truncate mt-0.5">
            {ledgerData.settings.businessName || 'Shiv Agro Product'}
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`w-full min-h-[44px] px-3.5 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#EA580C] text-white font-semibold shadow-sm'
                    : 'text-[#334155] hover:bg-orange-50 hover:text-[#C2410C]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#E2E8F0] space-y-1">
          {!isLocalMode && sheetMeta ? (
            <a
              href={sheetMeta.sheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[40px] px-3.5 rounded-xl text-xs font-semibold text-[#C2410C] bg-orange-50 hover:bg-orange-100 flex items-center gap-2.5"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open Google Sheets
            </a>
          ) : (
            <div className="px-3.5 pb-1">
              <PWAInstallButton compact />
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="w-full min-h-[40px] px-3.5 rounded-xl text-xs font-medium text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] flex items-center gap-2.5"
          >
            <LogOut className="h-3.5 w-3.5" />
            {isLocalMode ? 'Switch Mode' : 'Sign Out'}
          </button>
          <p className="px-3.5 pt-1 text-[11px] text-[#64748B] truncate">
            {isLocalMode ? 'Offline phone storage' : user?.email}
          </p>
        </div>
      </aside>

      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 h-[52px] lg:h-16 bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0] px-4 lg:px-8 flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="lg:hidden font-display text-lg font-bold text-[#EA580C] whitespace-nowrap shrink-0">
              Legder
            </span>
            <span className="hidden lg:inline text-sm font-medium text-[#334155] truncate max-w-md">
              {isLocalMode ? `${ledgerData.settings.businessName || 'Shiv Agro Product'} · Offline` : sheetMeta?.title}
            </span>
            {readOnly && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B45309] shrink-0">
                <Lock className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Read-Only</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="hidden sm:block">
              <PWAInstallButton compact />
            </div>

            {!isLocalMode && sheetMeta && (
              <>
                <a
                  href={sheetMeta.sheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open Google Sheets"
                  className="hidden sm:inline-flex min-h-[38px] px-3 rounded-xl border border-[#E2E8F0] hover:border-[#EA580C] text-xs font-semibold text-[#0F172A] items-center gap-1.5 whitespace-nowrap"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-[#EA580C]" />
                  Google Sheets
                </a>

                <button
                  type="button"
                  onClick={() =>
                    token && loadWorkspace(sheetMeta.spreadsheetId, token, user?.email || '')
                  }
                  disabled={isLoadingData || isBusy}
                  aria-label="Sync"
                  className="min-h-[40px] min-w-[40px] lg:px-3 rounded-xl text-xs font-medium text-[#334155] hover:bg-[#F1F5F9] flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className={`h-4 w-4 ${isLoadingData || isBusy ? 'animate-spin' : ''}`} />
                  <span className="hidden lg:inline">Sync</span>
                </button>
              </>
            )}

            {/* Mobile quick access to Quick Bill */}
            <button
              type="button"
              onClick={() => navigateTo('quickbill')}
              aria-label="Quick Bill"
              className={`lg:hidden min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center ${
                activeTab === 'quickbill'
                  ? 'bg-[#EA580C] text-white'
                  : 'text-[#334155] hover:bg-orange-50'
              }`}
            >
              <Zap className="h-5 w-5" />
            </button>

            {/* Mobile quick access to Settings */}
            <button
              type="button"
              onClick={() => navigateTo('settings')}
              aria-label="Settings and Backup"
              className={`lg:hidden min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center ${
                activeTab === 'settings'
                  ? 'bg-[#EA580C] text-white'
                  : 'text-[#334155] hover:bg-orange-50'
              }`}
            >
              <Settings className="h-5 w-5" />
            </button>

            {!readOnly && activeTab !== 'entry' && (
              <button
                type="button"
                onClick={() => navigateTo('entry')}
                className="hidden lg:inline-flex min-h-[40px] px-4 bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold rounded-xl items-center gap-1.5 whitespace-nowrap"
              >
                <PlusCircle className="h-4 w-4" />
                New Entry
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-7xl mx-auto px-4 lg:px-8 pt-5 pb-24 lg:pb-12">
          {workspaceError && (
            <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-[#991B1B] flex items-center justify-between gap-3">
              <span>{workspaceError}</span>
              <button
                type="button"
                onClick={() => setWorkspaceError(null)}
                className="text-xs font-semibold underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {toast && (
            <div
              role="status"
              className="fixed top-16 lg:top-20 left-1/2 -translate-x-1/2 z-40 px-4 py-2.5 rounded-xl bg-[#0F172A] text-white text-xs font-medium shadow-lg whitespace-nowrap"
            >
              {toast}
            </div>
          )}

          {isLoadingData ? (
            <div className="space-y-4">
              <div className="h-8 w-48 rounded-lg bg-[#E2E8F0] animate-pulse" />
              <div className="h-28 rounded-2xl bg-white border border-[#E2E8F0] animate-pulse" />
              <div className="h-64 rounded-2xl bg-white border border-[#E2E8F0] animate-pulse" />
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardView
                  entries={ledgerData.entries}
                  inventoryStatus={inventoryStatus}
                  settings={ledgerData.settings}
                  onNavigate={navigateTo}
                  readOnly={readOnly}
                />
              )}

              {activeTab === 'entry' && (
                <EntryFormView
                  entries={ledgerData.entries}
                  inventoryStatus={inventoryStatus}
                  customers={ledgerData.customers}
                  settings={ledgerData.settings}
                  sheetUrl={isLocalMode ? undefined : sheetMeta?.sheetUrl}
                  userEmail={isLocalMode ? 'Local Device' : user?.email || ''}
                  editingEntry={editingEntry}
                  isSaving={isBusy}
                  readOnly={readOnly}
                  onBack={() => {
                    setEditingEntry(null);
                    setActiveTab(prevTab === 'entry' ? 'dashboard' : prevTab);
                  }}
                  onSubmitBatch={handleSubmitBatch}
                />
              )}

              {activeTab === 'entries' && (
                <EntriesListView
                  entries={ledgerData.entries}
                  inventoryStatus={inventoryStatus}
                  settings={ledgerData.settings}
                  sheetUrl={isLocalMode ? undefined : sheetMeta?.sheetUrl}
                  readOnly={readOnly}
                  onEdit={(entry) => {
                    setPrevTab('entries');
                    setEditingEntry(entry);
                    setActiveTab('entry');
                  }}
                  onDelete={handleRequestDeleteEntry}
                  onMoveToDelivered={handleMoveToDelivered}
                  onMarkPaid={handleMarkPaid}
                  onDownloadInvoice={handleDownloadSingleInvoice}
                />
              )}

              {activeTab === 'inventory' && (
                <InventoryView
                  inventory={ledgerData.inventory}
                  inventoryStatus={inventoryStatus}
                  readOnly={readOnly}
                  isSaving={isBusy}
                  onSaveInventory={handleSaveInventory}
                />
              )}

              {activeTab === 'invoices' && (
                <InvoicesView
                  entries={ledgerData.entries}
                  customers={ledgerData.customers}
                  settings={ledgerData.settings}
                />
              )}

              {activeTab === 'quickbill' && (
                <QuickBillView defaultSettings={ledgerData.settings} />
              )}

              {activeTab === 'settings' && (
                <BackupShareView
                  isLocalMode={isLocalMode}
                  sheetMeta={sheetMeta}
                  ledgerData={ledgerData}
                  permissions={permissions}
                  backupFiles={backupFiles}
                  auditLog={ledgerData.auditLog}
                  readOnly={readOnly}
                  isBusy={isBusy || isLoadingData}
                  onToggleReadOnly={handleToggleReadOnly}
                  onRefreshData={() =>
                    token &&
                    sheetMeta &&
                    loadWorkspace(sheetMeta.spreadsheetId, token, user?.email || '')
                  }
                  onSwitchSheet={handleSwitchSheet}
                  onConnectGoogleSheets={handleConnectGoogleSheetsFromLocal}
                  onShareEmail={handleShareEmail}
                  onRevokePermission={handleRevokePermission}
                  onCreateDriveBackup={handleCreateDriveBackup}
                  onDownloadJsonBackup={handleDownloadJsonBackup}
                  onDownloadCsv={handleDownloadCsv}
                  onRestoreJson={handleRestoreJson}
                  onSaveSettings={handleSaveSettings}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Android Mobile Fixed Bottom Tab Bar (Orange Active Tabs) */}
      <nav
        aria-label="Primary navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E2E8F0] grid grid-cols-5 h-[62px] pb-safe no-print px-1 gap-0.5 items-center"
      >
        {mobileTabs.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              className={`min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
                active
                  ? 'bg-[#EA580C] text-white'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.mobileLabel}</span>
            </button>
          );
        })}
      </nav>

      <ConfirmDialog
        state={confirmState}
        isBusy={isBusy}
        onCancel={() => !isBusy && setConfirmState(CLOSED_CONFIRM)}
      />
      <OfflineIndicator />
    </div>
  );
}
