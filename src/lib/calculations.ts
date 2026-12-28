import {
  BusinessSettings,
  InventoryItem,
  InventoryStatus,
  LedgerEntry,
  PeriodMode,
  SmartSuggestion,
  SummaryRow,
  TaxMode,
} from '../types';

export function round2(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

export function formatINR(value: number): string {
  const num = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatINRCompact(value: number): string {
  const num = Number.isFinite(value) ? value : 0;
  if (Math.abs(num) >= 10000000) return `₹${(num / 10000000).toFixed(2)}Cr`;
  if (Math.abs(num) >= 100000) return `₹${(num / 100000).toFixed(2)}L`;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatQty(value: number): string {
  return new Intl.NumberFormat('en-IN').format(Number.isFinite(value) ? value : 0);
}

export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function currentMonthISO(): string {
  return todayISO().slice(0, 7);
}

export function currentYearISO(): string {
  return todayISO().slice(0, 4);
}

export function formatDateDisplay(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || '—';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatMonthDisplay(isoMonth: string): string {
  if (!isoMonth || !/^\d{4}-\d{2}$/.test(isoMonth)) return isoMonth || '—';
  const [y, m] = isoMonth.split('-').map(Number);
  const dt = new Date(y, m - 1, 1);
  return dt.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
}

export function calculateGstBreakdown(params: {
  qty: number;
  unitPrice: number;
  gstRate: number;
  taxMode: TaxMode;
  additionalCharges?: number;
}) {
  const taxableAmount = round2(Math.max(0, params.qty) * Math.max(0, params.unitPrice));
  const gstTotal = round2((taxableAmount * Math.max(0, params.gstRate)) / 100);
  const extra = round2(Math.max(0, params.additionalCharges || 0));
  if (params.taxMode === 'Inter-State') {
    return {
      taxableAmount,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: gstTotal,
      additionalCharges: extra,
      totalAmount: round2(taxableAmount + gstTotal + extra),
    };
  }
  const cgstAmount = round2(gstTotal / 2);
  const sgstAmount = round2(gstTotal - cgstAmount);
  return {
    taxableAmount,
    cgstAmount,
    sgstAmount,
    igstAmount: 0,
    additionalCharges: extra,
    totalAmount: round2(taxableAmount + cgstAmount + sgstAmount + extra),
  };
}

export function generateNextInvoiceNo(entries: LedgerEntry[], prefix = 'SAP', dateIso?: string): string {
  const year = (dateIso || todayISO()).slice(0, 4);
  const safePrefix = (prefix || 'SAP').trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || 'SAP';
  const pattern = new RegExp(`^${safePrefix}-${year}-(\\d+)$`);
  let maxSeq = 0;
  for (const e of entries) {
    const match = (e.invoiceNo || '').trim().match(pattern);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxSeq) maxSeq = n;
    }
  }
  return `${safePrefix}-${year}-${String(maxSeq + 1).padStart(4, '0')}`;
}

export function makeSku(productType: string, packSize: string): string {
  const p = productType.slice(0, 3).toUpperCase().replace(/[^A-Z0-9]/g, 'X');
  const s = packSize.toUpperCase().replace(/\s+/g, '').replace(/[^A-Z0-9]/g, '');
  return `${p}-${s || 'STD'}`;
}

export function computeInventoryStatus(
  inventory: InventoryItem[],
  entries: LedgerEntry[]
): InventoryStatus[] {
  const byKey = new Map<string, InventoryItem>();
  for (const item of inventory) {
    const key = `${item.productType.trim().toLowerCase()}__${item.packSize.trim().toLowerCase()}`;
    byKey.set(key, item);
  }

  for (const entry of entries) {
    const key = `${entry.productType.trim().toLowerCase()}__${entry.packSize.trim().toLowerCase()}`;
    if (!byKey.has(key)) {
      byKey.set(key, {
        sku: makeSku(entry.productType, entry.packSize),
        productType: entry.productType,
        packSize: entry.packSize,
        defaultRate: entry.unitPrice,
        defaultGstRate: entry.gstRate,
        hsnCode: entry.hsnCode || '1902',
        openingStock: 0,
        reorderLevel: 15,
        notes: 'Added from entries',
      });
    }
  }

  const agg = new Map<
    string,
    { ordered: number; pendingOrders: number; prepared: number; delivered: number; sales: number }
  >();
  for (const e of entries) {
    const key = `${e.productType.trim().toLowerCase()}__${e.packSize.trim().toLowerCase()}`;
    const prev = agg.get(key) || {
      ordered: 0,
      pendingOrders: 0,
      prepared: 0,
      delivered: 0,
      sales: 0,
    };
    prev.prepared += e.preparedQty || 0;
    if (e.entryKind === 'order') {
      prev.ordered += e.orderQty || 0;
      if (e.orderStatus === 'Delivered') {
        prev.delivered += e.deliveredQty || e.orderQty || 0;
        prev.sales += e.totalAmount || 0;
      } else {
        prev.pendingOrders += e.orderQty || 0;
      }
    } else {
      // Legacy mixed entries where deliveredQty might be set on a production row
      prev.delivered += e.deliveredQty || 0;
    }
    agg.set(key, prev);
  }

  const rows: InventoryStatus[] = [];
  byKey.forEach((item, key) => {
    const a = agg.get(key) || {
      ordered: 0,
      pendingOrders: 0,
      prepared: 0,
      delivered: 0,
      sales: 0,
    };
    const availableStock = item.openingStock + a.prepared - a.delivered;
    rows.push({
      ...item,
      totalOrdered: a.ordered,
      totalPendingOrders: a.pendingOrders,
      totalPrepared: a.prepared,
      totalDelivered: a.delivered,
      availableStock,
      pendingDispatch: a.pendingOrders,
      totalSales: round2(a.sales),
      isLowStock: availableStock <= item.reorderLevel,
    });
  });

  return rows.sort((a, b) => {
    if (a.productType !== b.productType) return a.productType.localeCompare(b.productType);
    return a.packSize.localeCompare(b.packSize);
  });
}

export function buildSummaries(entries: LedgerEntry[], mode: PeriodMode): SummaryRow[] {
  const map = new Map<string, SummaryRow>();
  for (const e of entries) {
    const period =
      mode === 'day'
        ? e.date
        : mode === 'month'
          ? e.month || e.date.slice(0, 7)
          : e.year || e.date.slice(0, 4);
    const year = e.year || e.date.slice(0, 4);
    const prev: SummaryRow = map.get(period) || {
      period,
      year,
      ordersQty: 0,
      pendingOrdersQty: 0,
      preparedQty: 0,
      deliveredQty: 0,
      taxableSales: 0,
      gstCollected: 0,
      additionalCharges: 0,
      totalSales: 0,
      amountReceived: 0,
      pendingDue: 0,
      entryCount: 0,
    };

    prev.entryCount += 1;
    prev.preparedQty += e.preparedQty || 0;

    if (e.entryKind === 'order') {
      prev.ordersQty += e.orderQty || 0;
      if (e.orderStatus === 'Delivered') {
        const gst = (e.cgstAmount || 0) + (e.sgstAmount || 0) + (e.igstAmount || 0);
        const received =
          e.paymentStatus === 'Paid'
            ? e.totalAmount
            : Math.min(e.totalAmount, Math.max(0, e.amountReceived || 0));
        prev.deliveredQty += e.deliveredQty || e.orderQty || 0;
        prev.taxableSales = round2(prev.taxableSales + (e.taxableAmount || 0));
        prev.gstCollected = round2(prev.gstCollected + gst);
        prev.additionalCharges = round2(prev.additionalCharges + (e.additionalCharges || 0));
        prev.totalSales = round2(prev.totalSales + (e.totalAmount || 0));
        prev.amountReceived = round2(prev.amountReceived + received);
        prev.pendingDue = round2(Math.max(0, prev.totalSales - prev.amountReceived));
      } else {
        prev.pendingOrdersQty += e.orderQty || 0;
      }
    }

    map.set(period, prev);
  }
  return Array.from(map.values()).sort((a, b) => b.period.localeCompare(a.period));
}

export function buildSmartSuggestions(
  entries: LedgerEntry[],
  inventoryStatus: InventoryStatus[],
  settings: BusinessSettings
): SmartSuggestion[] {
  const suggestions: SmartSuggestion[] = [];

  const pendingOrders = entries.filter((e) => e.entryKind === 'order' && e.orderStatus === 'Pending');
  if (pendingOrders.length > 0) {
    const readyCount = pendingOrders.filter((o) => {
      const inv = inventoryStatus.find(
        (i) =>
          i.productType.toLowerCase() === o.productType.toLowerCase() &&
          i.packSize.toLowerCase() === o.packSize.toLowerCase()
      );
      return inv && inv.availableStock >= o.orderQty;
    }).length;
    suggestions.push({
      id: 'pending-orders',
      severity: 'warning',
      title: `${pendingOrders.length} pending ${pendingOrders.length === 1 ? 'order' : 'orders'} waiting for delivery`,
      detail:
        readyCount > 0
          ? `${readyCount} ${readyCount === 1 ? 'order has' : 'orders have'} enough stock ready — move to Delivered.`
          : 'Check inventory and add production before moving orders to Delivered.',
      actionTab: 'entries',
      actionLabel: 'View Pending',
    });
  }

  const lowStock = inventoryStatus.filter(
    (i) => i.isLowStock && (i.totalOrdered > 0 || i.totalPrepared > 0 || i.openingStock > 0)
  );
  if (lowStock.length > 0) {
    const names = lowStock
      .slice(0, 3)
      .map((i) => `${i.productType} ${i.packSize} (${i.availableStock})`)
      .join(', ');
    suggestions.push({
      id: 'low-stock',
      severity: 'danger',
      title: `${lowStock.length} pack ${lowStock.length === 1 ? 'size is' : 'sizes are'} low on stock`,
      detail: `Prepare more soon: ${names}${lowStock.length > 3 ? ` and ${lowStock.length - 3} more` : ''}.`,
      actionTab: 'inventory',
      actionLabel: 'View Stock',
    });
  }

  const deliveredEntries = entries.filter((e) => e.entryKind === 'order' && e.orderStatus === 'Delivered');
  const totalDue = round2(
    deliveredEntries.reduce((sum, e) => {
      const received = e.paymentStatus === 'Paid' ? e.totalAmount : Math.max(0, e.amountReceived || 0);
      return sum + Math.max(0, e.totalAmount - received);
    }, 0)
  );
  if (totalDue > 0) {
    suggestions.push({
      id: 'pending-payments',
      severity: 'warning',
      title: `${formatINR(totalDue)} pending in customer payments`,
      detail: 'Follow up on delivered bills marked Partial or Pending.',
      actionTab: 'entries',
      actionLabel: 'Review Dues',
    });
  }

  if (entries.length > 0 && (!settings.gstin || !settings.phone || !settings.address)) {
    suggestions.push({
      id: 'settings-missing',
      severity: 'info',
      title: 'Complete your default invoice details in Settings',
      detail: 'Add GST No, Address, Email, and Mobile once to print automatically on every bill.',
      actionTab: 'settings',
      actionLabel: 'Open Settings',
    });
  }

  if (entries.length > 0) {
    if (!settings.lastBackupAt) {
      suggestions.push({
        id: 'backup-first',
        severity: 'info',
        title: 'Save your first backup copy',
        detail: 'Create a backup copy in Google Drive or download JSON in Settings.',
        actionTab: 'settings',
        actionLabel: 'Backup Now',
      });
    } else {
      const daysSince = Math.floor(
        (Date.now() - new Date(settings.lastBackupAt).getTime()) / (1000 * 60 * 60 * 24)
      );
      if (daysSince >= 7) {
        suggestions.push({
          id: 'backup-stale',
          severity: 'info',
          title: `Last backup was ${daysSince} days ago`,
          detail: 'Save a fresh Drive backup to protect your sales and accounting records.',
          actionTab: 'settings',
          actionLabel: 'Backup Now',
        });
      }
    }
  }

  return suggestions;
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch) return urlMatch[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) return trimmed;
  return null;
}

export async function hashPin(pin: string): Promise<string> {
  if (!pin) return '';
  const data = new TextEncoder().encode(`legder_pin_v1:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function amountToIndianWords(amount: number): string {
  const num = Math.max(0, round2(amount));
  const rupees = Math.floor(num);
  const paise = Math.round((num - rupees) * 100);

  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen',
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const twoDigits = (n: number): string => {
    if (n === 0) return '';
    if (n < 20) return ones[n];
    return `${tens[Math.floor(n / 10)]}${n % 10 ? ` ${ones[n % 10]}` : ''}`;
  };

  const threeDigits = (n: number): string => {
    const h = Math.floor(n / 100);
    const r = n % 100;
    const parts: string[] = [];
    if (h) parts.push(`${ones[h]} Hundred`);
    if (r) parts.push(twoDigits(r));
    return parts.join(' ');
  };

  const convert = (n: number): string => {
    if (n === 0) return 'Zero';
    const crore = Math.floor(n / 10000000);
    const lakh = Math.floor((n % 10000000) / 100000);
    const thousand = Math.floor((n % 100000) / 1000);
    const rest = n % 1000;
    const parts: string[] = [];
    if (crore) parts.push(`${convert(crore)} Crore`);
    if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
    if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
    if (rest) parts.push(threeDigits(rest));
    return parts.join(' ');
  };

  const rupeeWords = `Rupees ${convert(rupees)}`;
  if (paise > 0) return `${rupeeWords} and ${twoDigits(paise)} Paise Only`;
  return `${rupeeWords} Only`;
}

export function buildInvoiceWhatsAppUrl(params: {
  businessName: string;
  invoiceNo: string;
  invoiceDate: string;
  customerName: string;
  customerPhone?: string;
  customerAddress?: string;
  items: Array<{ productType: string; packSize: string; qty: number; unitPrice: number; totalAmount: number }>;
  additionalChargeLabel?: string;
  additionalCharges?: number;
  grandTotal: number;
  paymentStatus?: string;
}): string {
  const lines: string[] = [];
  lines.push(`*${params.businessName || 'Shiv Agro Product'}*`);
  lines.push(`Invoice: ${params.invoiceNo}`);
  lines.push(`Date: ${formatDateDisplay(params.invoiceDate)}`);
  lines.push(`Customer: ${params.customerName || 'Customer'}`);
  if (params.customerAddress) lines.push(`Address: ${params.customerAddress}`);
  lines.push('');
  lines.push('*Items:*');
  params.items.forEach((it, idx) => {
    lines.push(
      `${idx + 1}. ${it.productType} (${it.packSize}) × ${it.qty} @ ${formatINR(it.unitPrice)} = ${formatINR(it.totalAmount)}`
    );
  });
  if (params.additionalCharges && params.additionalCharges > 0) {
    lines.push(
      `${params.additionalChargeLabel || 'Additional Charges'}: ${formatINR(params.additionalCharges)}`
    );
  }
  lines.push('');
  lines.push(`*Grand Total: ${formatINR(params.grandTotal)}*`);
  if (params.paymentStatus) lines.push(`Payment Status: ${params.paymentStatus}`);
  lines.push('Thank you for your business!');

  const digitsOnly = (params.customerPhone || '').replace(/\D/g, '');
  const waPhone =
    digitsOnly.length === 10 ? `91${digitsOnly}` : digitsOnly.length > 10 ? digitsOnly : '';
  const encoded = encodeURIComponent(lines.join('\n'));
  return waPhone ? `https://wa.me/${waPhone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}
