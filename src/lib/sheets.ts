import {
  AuditLogRow,
  BusinessSettings,
  CustomerRecord,
  DEFAULT_INVENTORY_STARTER,
  DEFAULT_SETTINGS,
  DriveFileSummary,
  DrivePermission,
  EntryKind,
  InventoryItem,
  LedgerData,
  LedgerEntry,
  OrderStatus,
  PaymentStatus,
  SheetMetadata,
  SummaryRow,
  TaxMode,
} from '../types';
import { buildSummaries, round2 } from './calculations';
import { isNativeAndroidApp, saveAndShareTextNative } from './nativeDownload';

export class SheetsApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'SheetsApiError';
    this.status = status;
  }
}

export const TABS = {
  ENTRIES: 'Entries',
  ORDERS: 'Sales Orders',
  DELIVERED: 'Delivered Sales',
  PRODUCTION: 'Production',
  ACCOUNTING: 'Accounting',
  INVENTORY: 'Inventory',
  DAILY: 'Daily Summary',
  MONTHLY: 'Monthly Summary',
  YEARLY: 'Yearly Summary',
  CUSTOMERS: 'Customers',
  SETTINGS: 'Settings',
  AUDIT: 'Audit Log',
} as const;

const ENTRIES_HEADERS = [
  'ID',
  'Date',
  'Month',
  'Year',
  'Customer Name',
  'Customer GSTIN',
  'Product',
  'Pack Size',
  'Order Qty',
  'Prepared Qty',
  'Delivered Qty',
  'Unit Price (INR)',
  'GST %',
  'Tax Mode',
  'Taxable Amount',
  'CGST',
  'SGST',
  'IGST',
  'Total Sale',
  'Payment Status',
  'Amount Received',
  'Invoice No',
  'HSN Code',
  'Notes',
  'Updated At',
  'Created By',
  'Entry Kind',
  'Order Status',
  'Customer Phone',
  'Delivery Address',
  'Extra Charge Label',
  'Extra Charges (INR)',
];

const ORDERS_HEADERS = [
  'Date',
  'Invoice No',
  'Status',
  'Customer Name',
  'Phone',
  'Delivery Address',
  'Customer GSTIN',
  'Product',
  'Pack Size',
  'Order Qty',
  'Rate (INR)',
  'GST %',
  'Extra Charge Label',
  'Extra Charges (INR)',
  'Total Amount (INR)',
  'Notes',
];

const PRODUCTION_HEADERS = [
  'Date',
  'Product',
  'Pack Size',
  'Prepared Qty (Packs)',
  'Notes',
  'Added By',
];

const ACCOUNTING_HEADERS = [
  'Date',
  'Invoice No',
  'Status',
  'Customer Name',
  'Phone',
  'Delivery Address',
  'Customer GSTIN',
  'Product',
  'Pack Size',
  'HSN',
  'Qty',
  'Rate (INR)',
  'Tax Mode',
  'Taxable Value (INR)',
  'GST %',
  'CGST (INR)',
  'SGST (INR)',
  'IGST (INR)',
  'Total GST (INR)',
  'Extra Charge Label',
  'Extra Charges (INR)',
  'Invoice Total (INR)',
  'Payment Status',
  'Amount Received (INR)',
  'Balance Due (INR)',
  'Notes',
];

const INVENTORY_HEADERS = [
  'SKU',
  'Product',
  'Pack Size',
  'Default Rate (INR)',
  'Default GST %',
  'HSN Code',
  'Opening Stock',
  'Reorder Level',
  'Notes',
];

const SUMMARY_HEADERS = [
  'Period',
  'Year',
  'Entries',
  'Orders Qty',
  'Pending Orders Qty',
  'Prepared Qty',
  'Delivered Qty',
  'Taxable Sales (INR)',
  'GST Collected (INR)',
  'Additional Charges (INR)',
  'Total Sales (INR)',
  'Amount Received (INR)',
  'Pending Due (INR)',
];

const CUSTOMERS_HEADERS = [
  'ID',
  'Customer Name',
  'Phone',
  'Address',
  'GSTIN',
  'State',
  'Notes',
];

const SETTINGS_HEADERS = ['Key', 'Value'];
const AUDIT_HEADERS = ['Timestamp', 'User Email', 'Action', 'Record ID', 'Summary'];

const ALL_TAB_DEFS = [
  { title: TABS.ENTRIES, headers: ENTRIES_HEADERS, protectedSummary: false },
  { title: TABS.ORDERS, headers: ORDERS_HEADERS, protectedSummary: true },
  { title: TABS.DELIVERED, headers: ACCOUNTING_HEADERS, protectedSummary: true },
  { title: TABS.PRODUCTION, headers: PRODUCTION_HEADERS, protectedSummary: true },
  { title: TABS.ACCOUNTING, headers: ACCOUNTING_HEADERS, protectedSummary: true },
  { title: TABS.INVENTORY, headers: INVENTORY_HEADERS, protectedSummary: false },
  { title: TABS.DAILY, headers: SUMMARY_HEADERS, protectedSummary: true },
  { title: TABS.MONTHLY, headers: SUMMARY_HEADERS, protectedSummary: true },
  { title: TABS.YEARLY, headers: SUMMARY_HEADERS, protectedSummary: true },
  { title: TABS.CUSTOMERS, headers: CUSTOMERS_HEADERS, protectedSummary: false },
  { title: TABS.SETTINGS, headers: SETTINGS_HEADERS, protectedSummary: false },
  { title: TABS.AUDIT, headers: AUDIT_HEADERS, protectedSummary: true },
];

async function apiFetch<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    let msg = `Google API error (${res.status})`;
    try {
      const errBody = await res.json();
      if (errBody?.error?.message) msg = errBody.error.message;
    } catch {
      // ignore json parse error
    }
    throw new SheetsApiError(msg, res.status);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

function num(v: unknown): number {
  const n = Number(String(v ?? '').replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : 0;
}

function str(v: unknown): string {
  return String(v ?? '').trim();
}

function entryToRow(e: LedgerEntry): (string | number)[] {
  return [
    e.id,
    e.date,
    e.month || e.date.slice(0, 7),
    e.year || e.date.slice(0, 4),
    e.customerName,
    e.customerGst,
    e.productType,
    e.packSize,
    e.orderQty,
    e.preparedQty,
    e.deliveredQty,
    round2(e.unitPrice),
    e.gstRate,
    e.taxMode,
    round2(e.taxableAmount),
    round2(e.cgstAmount),
    round2(e.sgstAmount),
    round2(e.igstAmount),
    round2(e.totalAmount),
    e.paymentStatus,
    round2(e.amountReceived),
    e.invoiceNo,
    e.hsnCode || '1902',
    e.notes,
    e.updatedAt,
    e.createdBy,
    e.entryKind,
    e.orderStatus,
    e.customerPhone,
    e.customerAddress,
    e.additionalChargeLabel,
    round2(e.additionalCharges || 0),
  ];
}

function rowToEntry(row: string[]): LedgerEntry | null {
  const id = str(row[0]);
  const date = str(row[1]);
  if (!id && !date) return null;
  const rawPay = str(row[19]);
  const paymentStatus: PaymentStatus =
    rawPay === 'Paid' ? 'Paid' : rawPay === 'Partial' ? 'Partial' : 'Pending';
  const rawTaxMode = str(row[13]);
  const taxMode: TaxMode = rawTaxMode === 'Inter-State' ? 'Inter-State' : 'Intra-State';
  const orderQty = num(row[8]);
  const preparedQty = num(row[9]);
  const deliveredQty = num(row[10]);
  const totalAmount = num(row[18]);
  const rawKind = str(row[26]);
  const entryKind: EntryKind =
    rawKind === 'production'
      ? 'production'
      : rawKind === 'order'
        ? 'order'
        : preparedQty > 0 && orderQty === 0 && deliveredQty === 0
          ? 'production'
          : 'order';
  const rawOrderStatus = str(row[27]);
  const orderStatus: OrderStatus =
    rawOrderStatus === 'Delivered'
      ? 'Delivered'
      : rawOrderStatus === 'Pending'
        ? 'Pending'
        : deliveredQty > 0
          ? 'Delivered'
          : 'Pending';

  return {
    id: id || `row-${Math.random().toString(36).slice(2, 9)}`,
    date,
    month: str(row[2]) || date.slice(0, 7),
    year: str(row[3]) || date.slice(0, 4),
    entryKind,
    orderStatus,
    customerName: str(row[4]),
    customerGst: str(row[5]),
    productType: str(row[6]) || 'Pasta',
    packSize: str(row[7]) || '500g',
    orderQty,
    preparedQty,
    deliveredQty,
    unitPrice: num(row[11]),
    gstRate: num(row[12]),
    taxMode,
    taxableAmount: num(row[14]),
    cgstAmount: num(row[15]),
    sgstAmount: num(row[16]),
    igstAmount: num(row[17]),
    totalAmount,
    paymentStatus,
    amountReceived: paymentStatus === 'Paid' && num(row[20]) === 0 ? totalAmount : num(row[20]),
    invoiceNo: str(row[21]),
    hsnCode: str(row[22]) || '1902',
    notes: str(row[23]),
    updatedAt: str(row[24]),
    createdBy: str(row[25]),
    customerPhone: str(row[28]),
    customerAddress: str(row[29]),
    additionalChargeLabel: str(row[30]),
    additionalCharges: num(row[31]),
  };
}

function orderToSeparatedRow(e: LedgerEntry): (string | number)[] {
  return [
    e.date,
    e.invoiceNo,
    e.orderStatus,
    e.customerName,
    e.customerPhone,
    e.customerAddress,
    e.customerGst,
    e.productType,
    e.packSize,
    e.orderQty,
    round2(e.unitPrice),
    e.gstRate,
    e.additionalChargeLabel,
    round2(e.additionalCharges || 0),
    round2(e.totalAmount),
    e.notes,
  ];
}

function accountingRow(e: LedgerEntry): (string | number)[] {
  const gst = round2((e.cgstAmount || 0) + (e.sgstAmount || 0) + (e.igstAmount || 0));
  const received =
    e.paymentStatus === 'Paid'
      ? e.totalAmount
      : Math.min(e.totalAmount, Math.max(0, e.amountReceived || 0));
  const due = round2(Math.max(0, e.totalAmount - received));
  return [
    e.date,
    e.invoiceNo,
    e.orderStatus,
    e.customerName,
    e.customerPhone,
    e.customerAddress,
    e.customerGst,
    e.productType,
    e.packSize,
    e.hsnCode || '1902',
    e.orderStatus === 'Delivered' ? e.deliveredQty || e.orderQty : e.orderQty,
    round2(e.unitPrice),
    e.taxMode,
    round2(e.taxableAmount),
    e.gstRate,
    round2(e.cgstAmount),
    round2(e.sgstAmount),
    round2(e.igstAmount),
    gst,
    e.additionalChargeLabel,
    round2(e.additionalCharges || 0),
    round2(e.totalAmount),
    e.paymentStatus,
    round2(received),
    due,
    e.notes,
  ];
}

function inventoryToRow(i: InventoryItem): (string | number)[] {
  return [
    i.sku,
    i.productType,
    i.packSize,
    round2(i.defaultRate),
    i.defaultGstRate,
    i.hsnCode || '1902',
    i.openingStock,
    i.reorderLevel,
    i.notes,
  ];
}

function rowToInventory(row: string[]): InventoryItem | null {
  const sku = str(row[0]);
  const packSize = str(row[2]);
  if (!sku && !packSize) return null;
  const productType = str(row[1]) || 'Pasta';
  return {
    sku: sku || `${productType.slice(0, 3).toUpperCase()}-${packSize.toUpperCase()}`,
    productType,
    packSize: packSize || '500g',
    defaultRate: num(row[3]),
    defaultGstRate: num(row[4]),
    hsnCode: str(row[5]) || '1902',
    openingStock: num(row[6]),
    reorderLevel: num(row[7]) || 15,
    notes: str(row[8]),
  };
}

function summaryToRow(s: SummaryRow): (string | number)[] {
  return [
    s.period,
    s.year,
    s.entryCount,
    s.ordersQty,
    s.pendingOrdersQty,
    s.preparedQty,
    s.deliveredQty,
    round2(s.taxableSales),
    round2(s.gstCollected),
    round2(s.additionalCharges),
    round2(s.totalSales),
    round2(s.amountReceived),
    round2(s.pendingDue),
  ];
}

function customerToRow(c: CustomerRecord): string[] {
  return [c.id, c.name, c.phone, c.address, c.gstin, c.state, c.notes];
}

function rowToCustomer(row: string[]): CustomerRecord | null {
  const name = str(row[1]);
  if (!name) return null;
  return {
    id: str(row[0]) || `cust-${name.toLowerCase().replace(/\s+/g, '-')}`,
    name,
    phone: str(row[2]),
    address: str(row[3]),
    gstin: str(row[4]),
    state: str(row[5]) || 'Maharashtra',
    notes: str(row[6]),
  };
}

function settingsToRows(s: BusinessSettings): string[][] {
  return [
    ['businessName', s.businessName],
    ['ownerName', s.ownerName],
    ['address', s.address],
    ['phone', s.phone],
    ['email', s.email],
    ['gstin', s.gstin],
    ['state', s.state],
    ['bankName', s.bankName],
    ['accountNo', s.accountNo],
    ['ifsc', s.ifsc],
    ['upiId', s.upiId],
    ['invoicePrefix', s.invoicePrefix],
    ['defaultGstRate', String(s.defaultGstRate)],
    ['lastBackupAt', s.lastBackupAt],
    ['pinHash', s.pinHash],
  ];
}

function rowsToSettings(rows: string[][]): BusinessSettings {
  const map = new Map<string, string>();
  for (const r of rows) {
    if (r[0]) map.set(str(r[0]), str(r[1]));
  }
  return {
    businessName: map.get('businessName') || DEFAULT_SETTINGS.businessName,
    ownerName: map.get('ownerName') ?? '',
    address: map.get('address') ?? '',
    phone: map.get('phone') ?? '',
    email: map.get('email') ?? '',
    gstin: map.get('gstin') ?? '',
    state: map.get('state') ?? DEFAULT_SETTINGS.state,
    bankName: map.get('bankName') ?? '',
    accountNo: map.get('accountNo') ?? '',
    ifsc: map.get('ifsc') ?? '',
    upiId: map.get('upiId') ?? '',
    invoicePrefix: map.get('invoicePrefix') || 'SAP',
    defaultGstRate: num(map.get('defaultGstRate') ?? '5'),
    lastBackupAt: map.get('lastBackupAt') ?? '',
    pinHash: map.get('pinHash') ?? '',
  };
}

function rowToAudit(row: string[]): AuditLogRow | null {
  if (!row[0] && !row[2]) return null;
  return {
    timestamp: str(row[0]),
    userEmail: str(row[1]),
    action: str(row[2]),
    recordId: str(row[3]),
    summary: str(row[4]),
  };
}

export async function getSpreadsheetMetadata(
  spreadsheetId: string,
  token: string
): Promise<SheetMetadata> {
  const data = await apiFetch<{
    spreadsheetId: string;
    properties: { title: string };
    spreadsheetUrl: string;
    sheets: Array<{ properties: { sheetId: number; title: string } }>;
  }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=spreadsheetId,properties.title,spreadsheetUrl,sheets(properties(sheetId,title))`,
    token
  );
  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || 'Legder Spreadsheet',
    sheetUrl:
      data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}`,
    tabs: (data.sheets || []).map((s) => s.properties.title),
  };
}

async function applyHeaderStylingAndProtection(
  spreadsheetId: string,
  sheets: Array<{ sheetId: number; title: string }>,
  token: string
) {
  const requests: Record<string, unknown>[] = [];
  for (const s of sheets) {
    const def = ALL_TAB_DEFS.find((d) => d.title === s.title);
    if (!def) continue;
    // Orange header row (#C2410C)
    requests.push({
      repeatCell: {
        range: {
          sheetId: s.sheetId,
          startRowIndex: 0,
          endRowIndex: 1,
          startColumnIndex: 0,
          endColumnIndex: def.headers.length,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 0.761, green: 0.255, blue: 0.047 },
            textFormat: {
              foregroundColor: { red: 1, green: 1, blue: 1 },
              bold: true,
              fontSize: 10,
            },
            horizontalAlignment: 'LEFT',
            verticalAlignment: 'MIDDLE',
            wrapStrategy: 'WRAP',
          },
        },
        fields:
          'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment,wrapStrategy)',
      },
    });
    requests.push({
      addProtectedRange: {
        protectedRange: {
          range: def.protectedSummary
            ? { sheetId: s.sheetId }
            : { sheetId: s.sheetId, startRowIndex: 0, endRowIndex: 1 },
          description: def.protectedSummary
            ? `Auto-managed ${s.title} tab — edit via Legder app`
            : 'Header row protected by Legder',
          warningOnly: true,
        },
      },
    });
  }
  if (requests.length > 0) {
    try {
      await apiFetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
        token,
        {
          method: 'POST',
          body: JSON.stringify({ requests }),
        }
      );
    } catch {
      // Non-fatal
    }
  }
}

export async function createLegderSpreadsheet(
  title: string,
  ownerEmail: string,
  businessName: string,
  token: string
): Promise<SheetMetadata> {
  const created = await apiFetch<{
    spreadsheetId: string;
    properties: { title: string };
    spreadsheetUrl: string;
    sheets: Array<{ properties: { sheetId: number; title: string } }>;
  }>('https://sheets.googleapis.com/v4/spreadsheets', token, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title: title.trim() || 'Shiv Agro Product — Legder' },
      sheets: ALL_TAB_DEFS.map((def, index) => ({
        properties: {
          sheetId: index + 1,
          title: def.title,
          gridProperties: {
            rowCount: 250,
            columnCount: Math.max(def.headers.length, 10),
            frozenRowCount: 1,
          },
        },
      })),
    }),
  });

  const initialSettings: BusinessSettings = {
    ...DEFAULT_SETTINGS,
    businessName: businessName.trim() || DEFAULT_SETTINGS.businessName,
    email: ownerEmail || '',
  };

  await apiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${created.spreadsheetId}/values:batchUpdate`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: ALL_TAB_DEFS.map((def) => {
          if (def.title === TABS.INVENTORY) {
            return {
              range: `'${TABS.INVENTORY}'!A1`,
              values: [INVENTORY_HEADERS, ...DEFAULT_INVENTORY_STARTER.map(inventoryToRow)],
            };
          }
          if (def.title === TABS.SETTINGS) {
            return {
              range: `'${TABS.SETTINGS}'!A1`,
              values: [SETTINGS_HEADERS, ...settingsToRows(initialSettings)],
            };
          }
          if (def.title === TABS.AUDIT) {
            return {
              range: `'${TABS.AUDIT}'!A1`,
              values: [
                AUDIT_HEADERS,
                [
                  new Date().toISOString(),
                  ownerEmail,
                  'CREATE_SHEET',
                  created.spreadsheetId,
                  `Initialized ${title}`,
                ],
              ],
            };
          }
          return { range: `'${def.title}'!A1`, values: [def.headers] };
        }),
      }),
    }
  );

  await applyHeaderStylingAndProtection(
    created.spreadsheetId,
    created.sheets.map((s) => ({ sheetId: s.properties.sheetId, title: s.properties.title })),
    token
  );

  return {
    spreadsheetId: created.spreadsheetId,
    title: created.properties.title,
    sheetUrl: created.spreadsheetUrl,
    tabs: created.sheets.map((s) => s.properties.title),
  };
}

export async function ensureLegderTabs(
  spreadsheetId: string,
  ownerEmail: string,
  token: string
): Promise<SheetMetadata> {
  const meta = await getSpreadsheetMetadata(spreadsheetId, token);
  const existingSet = new Set(meta.tabs);
  const missing = ALL_TAB_DEFS.filter((d) => !existingSet.has(d.title));

  if (missing.length > 0) {
    const addRes = await apiFetch<{
      replies: Array<{ addSheet?: { properties: { sheetId: number; title: string } } }>;
    }>(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, token, {
      method: 'POST',
      body: JSON.stringify({
        requests: missing.map((def) => ({
          addSheet: {
            properties: {
              title: def.title,
              gridProperties: {
                rowCount: 250,
                columnCount: Math.max(def.headers.length, 10),
                frozenRowCount: 1,
              },
            },
          },
        })),
      }),
    });

    const dataPayload = missing.map((def) => {
      if (def.title === TABS.INVENTORY) {
        return {
          range: `'${TABS.INVENTORY}'!A1`,
          values: [INVENTORY_HEADERS, ...DEFAULT_INVENTORY_STARTER.map(inventoryToRow)],
        };
      }
      if (def.title === TABS.SETTINGS) {
        return {
          range: `'${TABS.SETTINGS}'!A1`,
          values: [
            SETTINGS_HEADERS,
            ...settingsToRows({ ...DEFAULT_SETTINGS, email: ownerEmail }),
          ],
        };
      }
      if (def.title === TABS.AUDIT) {
        return {
          range: `'${TABS.AUDIT}'!A1`,
          values: [
            AUDIT_HEADERS,
            [
              new Date().toISOString(),
              ownerEmail,
              'INIT_TABS',
              spreadsheetId,
              'Initialized missing Legder tabs (Orders, Delivered, Production, Accounting)',
            ],
          ],
        };
      }
      return { range: `'${def.title}'!A1`, values: [def.headers] };
    });

    await apiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
      token,
      {
        method: 'POST',
        body: JSON.stringify({ valueInputOption: 'USER_ENTERED', data: dataPayload }),
      }
    );

    const addedSheets = addRes.replies
      .map((r) => r.addSheet?.properties)
      .filter((p): p is { sheetId: number; title: string } => Boolean(p));
    await applyHeaderStylingAndProtection(spreadsheetId, addedSheets, token);
  }

  return getSpreadsheetMetadata(spreadsheetId, token);
}

export async function loadLedgerData(
  spreadsheetId: string,
  token: string
): Promise<LedgerData> {
  const ranges = [
    `'${TABS.ENTRIES}'!A2:AF`,
    `'${TABS.INVENTORY}'!A2:I`,
    `'${TABS.CUSTOMERS}'!A2:G`,
    `'${TABS.SETTINGS}'!A2:B`,
    `'${TABS.AUDIT}'!A2:E`,
  ];
  const qs = ranges.map((r) => `ranges=${encodeURIComponent(r)}`).join('&');
  const res = await apiFetch<{
    valueRanges: Array<{ values?: string[][] }>;
  }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchGet?${qs}`,
    token
  );

  const [entryRange, invRange, custRange, setRange, auditRange] = res.valueRanges || [];
  const entries = (entryRange?.values || [])
    .map(rowToEntry)
    .filter((e): e is LedgerEntry => e !== null)
    .sort((a, b) => (b.date + b.updatedAt).localeCompare(a.date + a.updatedAt));
  const inventory = (invRange?.values || [])
    .map(rowToInventory)
    .filter((i): i is InventoryItem => i !== null);
  const customers = (custRange?.values || [])
    .map(rowToCustomer)
    .filter((c): c is CustomerRecord => c !== null);
  const settings = rowsToSettings(setRange?.values || []);
  const auditLog = (auditRange?.values || [])
    .map(rowToAudit)
    .filter((a): a is AuditLogRow => a !== null)
    .reverse();

  return { entries, inventory, customers, settings, auditLog };
}

async function clearRanges(spreadsheetId: string, ranges: string[], token: string) {
  await apiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchClear`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({ ranges }),
    }
  );
}

export async function syncEntriesAndSummaries(
  spreadsheetId: string,
  entries: LedgerEntry[],
  token: string
): Promise<void> {
  const daily = buildSummaries(entries, 'day');
  const monthly = buildSummaries(entries, 'month');
  const yearly = buildSummaries(entries, 'year');

  const pendingOrders = entries.filter(
    (e) => e.entryKind === 'order' && e.orderStatus === 'Pending'
  );
  const deliveredSales = entries.filter(
    (e) => e.entryKind === 'order' && e.orderStatus === 'Delivered'
  );
  const productionRows = entries.filter((e) => e.entryKind === 'production');

  await clearRanges(
    spreadsheetId,
    [
      `'${TABS.ENTRIES}'!A1:AF`,
      `'${TABS.ORDERS}'!A1:P`,
      `'${TABS.DELIVERED}'!A1:Z`,
      `'${TABS.PRODUCTION}'!A1:F`,
      `'${TABS.ACCOUNTING}'!A1:Z`,
      `'${TABS.DAILY}'!A1:M`,
      `'${TABS.MONTHLY}'!A1:M`,
      `'${TABS.YEARLY}'!A1:M`,
    ],
    token
  );

  await apiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          {
            range: `'${TABS.ENTRIES}'!A1`,
            values: [ENTRIES_HEADERS, ...entries.map(entryToRow)],
          },
          {
            range: `'${TABS.ORDERS}'!A1`,
            values: [ORDERS_HEADERS, ...pendingOrders.map(orderToSeparatedRow)],
          },
          {
            range: `'${TABS.DELIVERED}'!A1`,
            values: [ACCOUNTING_HEADERS, ...deliveredSales.map(accountingRow)],
          },
          {
            range: `'${TABS.PRODUCTION}'!A1`,
            values: [
              PRODUCTION_HEADERS,
              ...productionRows.map((p) => [
                p.date,
                p.productType,
                p.packSize,
                p.preparedQty,
                p.notes,
                p.createdBy,
              ]),
            ],
          },
          {
            range: `'${TABS.ACCOUNTING}'!A1`,
            values: [ACCOUNTING_HEADERS, ...deliveredSales.map(accountingRow)],
          },
          {
            range: `'${TABS.DAILY}'!A1`,
            values: [SUMMARY_HEADERS, ...daily.map(summaryToRow)],
          },
          {
            range: `'${TABS.MONTHLY}'!A1`,
            values: [SUMMARY_HEADERS, ...monthly.map(summaryToRow)],
          },
          {
            range: `'${TABS.YEARLY}'!A1`,
            values: [SUMMARY_HEADERS, ...yearly.map(summaryToRow)],
          },
        ],
      }),
    }
  );
}

export async function syncInventory(
  spreadsheetId: string,
  inventory: InventoryItem[],
  token: string
): Promise<void> {
  await clearRanges(spreadsheetId, [`'${TABS.INVENTORY}'!A1:I`], token);
  await apiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          {
            range: `'${TABS.INVENTORY}'!A1`,
            values: [INVENTORY_HEADERS, ...inventory.map(inventoryToRow)],
          },
        ],
      }),
    }
  );
}

export async function syncCustomers(
  spreadsheetId: string,
  customers: CustomerRecord[],
  token: string
): Promise<void> {
  await clearRanges(spreadsheetId, [`'${TABS.CUSTOMERS}'!A1:G`], token);
  await apiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          {
            range: `'${TABS.CUSTOMERS}'!A1`,
            values: [CUSTOMERS_HEADERS, ...customers.map(customerToRow)],
          },
        ],
      }),
    }
  );
}

export async function syncSettings(
  spreadsheetId: string,
  settings: BusinessSettings,
  token: string
): Promise<void> {
  await clearRanges(spreadsheetId, [`'${TABS.SETTINGS}'!A1:B`], token);
  await apiFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          {
            range: `'${TABS.SETTINGS}'!A1`,
            values: [SETTINGS_HEADERS, ...settingsToRows(settings)],
          },
        ],
      }),
    }
  );
}

export async function appendAuditLog(
  spreadsheetId: string,
  entry: AuditLogRow,
  token: string
): Promise<void> {
  try {
    await apiFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/'${encodeURIComponent(TABS.AUDIT)}'!A1:append?valueInputOption=USER_ENTERED`,
      token,
      {
        method: 'POST',
        body: JSON.stringify({
          values: [[entry.timestamp, entry.userEmail, entry.action, entry.recordId, entry.summary]],
        }),
      }
    );
  } catch {
    // Non-fatal
  }
}

export async function syncFullBackupRestore(
  spreadsheetId: string,
  data: LedgerData,
  token: string
): Promise<void> {
  await syncEntriesAndSummaries(spreadsheetId, data.entries, token);
  await syncInventory(spreadsheetId, data.inventory, token);
  await syncCustomers(spreadsheetId, data.customers, token);
  await syncSettings(spreadsheetId, data.settings, token);
}

export async function listAppSpreadsheets(token: string): Promise<DriveFileSummary[]> {
  const q = encodeURIComponent(
    "mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false"
  );
  const fields = encodeURIComponent('files(id,name,modifiedTime,webViewLink)');
  const res = await apiFetch<{ files?: DriveFileSummary[] }>(
    `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime%20desc&pageSize=30&fields=${fields}`,
    token
  );
  return res.files || [];
}

export async function createDriveBackupCopy(
  spreadsheetId: string,
  sourceTitle: string,
  token: string
): Promise<DriveFileSummary> {
  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
  return apiFetch<DriveFileSummary>(
    `https://www.googleapis.com/drive/v3/files/${spreadsheetId}/copy?fields=id,name,modifiedTime,webViewLink`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        name: `${sourceTitle} — Backup (${stamp})`,
      }),
    }
  );
}

export async function listFilePermissions(
  spreadsheetId: string,
  token: string
): Promise<DrivePermission[]> {
  const fields = encodeURIComponent('permissions(id,emailAddress,displayName,role,type)');
  const res = await apiFetch<{ permissions?: DrivePermission[] }>(
    `https://www.googleapis.com/drive/v3/files/${spreadsheetId}/permissions?fields=${fields}`,
    token
  );
  return res.permissions || [];
}

export async function shareSpreadsheet(
  spreadsheetId: string,
  email: string,
  role: 'reader' | 'writer',
  token: string
): Promise<DrivePermission> {
  return apiFetch<DrivePermission>(
    `https://www.googleapis.com/drive/v3/files/${spreadsheetId}/permissions?sendNotificationEmail=true`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        type: 'user',
        role,
        emailAddress: email.trim(),
      }),
    }
  );
}

export async function revokeSpreadsheetPermission(
  spreadsheetId: string,
  permissionId: string,
  token: string
): Promise<void> {
  await apiFetch(
    `https://www.googleapis.com/drive/v3/files/${spreadsheetId}/permissions/${permissionId}`,
    token,
    { method: 'DELETE' }
  );
}

export function exportEntriesToCsv(entries: LedgerEntry[]): string {
  const escape = (val: string | number) => {
    const s = String(val ?? '');
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const lines = [
    ENTRIES_HEADERS.map(escape).join(','),
    ...entries.map((e) => entryToRow(e).map(escape).join(',')),
  ];
  return lines.join('\n');
}

export function triggerFileDownload(content: string, filename: string, mimeType: string) {
  if (isNativeAndroidApp()) {
    void saveAndShareTextNative(content, filename, mimeType);
    return;
  }
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
