export type ProductType = string;

export type PaymentStatus = 'Paid' | 'Partial' | 'Pending';

export type OrderStatus = 'Pending' | 'Delivered';

export type EntryKind = 'order' | 'production';

export type TaxMode = 'Intra-State' | 'Inter-State';

export type PeriodMode = 'day' | 'month' | 'year';

export type ActiveTab =
  | 'dashboard'
  | 'entry'
  | 'entries'
  | 'inventory'
  | 'invoices'
  | 'quickbill'
  | 'settings';

export const PRODUCT_PRESETS: string[] = ['Pasta', 'Macaroni'];

export const PACK_SIZE_PRESETS = ['100g', '200g', '400g', '500g', '1 kg', '5 kg', '10 kg'];

export const GST_RATE_OPTIONS = [0, 5, 12, 18];

export const CHARGE_PRESETS = ['Delivery Cost', 'Packing Charges', 'Loading Charges', 'Other Charge'];

export const INDIAN_STATES = [
  'Andhra Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Tamil Nadu',
  'Telangana',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Other',
];

export interface LedgerEntry {
  id: string;
  date: string; // YYYY-MM-DD
  month: string; // YYYY-MM
  year: string; // YYYY
  entryKind: EntryKind; // 'order' (sales order / delivered) vs 'production' (prepared stock)
  orderStatus: OrderStatus; // 'Pending' | 'Delivered' (for entryKind === 'order')
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  customerGst: string;
  productType: ProductType; // 'Pasta', 'Macaroni', or custom product name
  packSize: string;
  orderQty: number;
  preparedQty: number;
  deliveredQty: number;
  unitPrice: number;
  gstRate: number;
  taxMode: TaxMode;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  additionalChargeLabel: string;
  additionalCharges: number;
  totalAmount: number;
  paymentStatus: PaymentStatus;
  amountReceived: number;
  invoiceNo: string;
  hsnCode: string;
  notes: string;
  updatedAt: string;
  createdBy: string;
}

export interface InventoryItem {
  sku: string;
  productType: ProductType;
  packSize: string;
  defaultRate: number;
  defaultGstRate: number;
  hsnCode: string;
  openingStock: number;
  reorderLevel: number;
  notes: string;
}

export interface InventoryStatus extends InventoryItem {
  totalOrdered: number;
  totalPendingOrders: number;
  totalPrepared: number;
  totalDelivered: number;
  availableStock: number;
  pendingDispatch: number;
  totalSales: number;
  isLowStock: boolean;
}

export interface CustomerRecord {
  id: string;
  name: string;
  phone: string;
  address: string;
  gstin: string;
  state: string;
  notes: string;
}

export interface BusinessSettings {
  businessName: string;
  ownerName: string;
  address: string;
  phone: string;
  email: string;
  gstin: string;
  state: string;
  bankName: string;
  accountNo: string;
  ifsc: string;
  upiId: string;
  invoicePrefix: string;
  defaultGstRate: number;
  lastBackupAt: string;
  pinHash: string;
}

export interface SummaryRow {
  period: string;
  year: string;
  ordersQty: number;
  pendingOrdersQty: number;
  preparedQty: number;
  deliveredQty: number;
  taxableSales: number;
  gstCollected: number;
  additionalCharges: number;
  totalSales: number;
  amountReceived: number;
  pendingDue: number;
  entryCount: number;
}

export interface AuditLogRow {
  timestamp: string;
  userEmail: string;
  action: string;
  recordId: string;
  summary: string;
}

export interface SheetMetadata {
  spreadsheetId: string;
  title: string;
  sheetUrl: string;
  tabs: string[];
}

export interface DriveFileSummary {
  id: string;
  name: string;
  modifiedTime: string;
  webViewLink?: string;
}

export interface DrivePermission {
  id: string;
  emailAddress?: string;
  displayName?: string;
  role: string;
  type: string;
}

export interface LedgerData {
  entries: LedgerEntry[];
  inventory: InventoryItem[];
  customers: CustomerRecord[];
  settings: BusinessSettings;
  auditLog: AuditLogRow[];
}

export interface ConfirmDialogState {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  variant?: 'default' | 'danger';
  onConfirm: () => Promise<void> | void;
}

export interface SmartSuggestion {
  id: string;
  severity: 'warning' | 'info' | 'danger';
  title: string;
  detail: string;
  actionTab?: ActiveTab;
  actionLabel?: string;
}

export const DEFAULT_SETTINGS: BusinessSettings = {
  businessName: 'Shiv Agro Product',
  ownerName: '',
  address: '',
  phone: '',
  email: '',
  gstin: '',
  state: 'Maharashtra',
  bankName: '',
  accountNo: '',
  ifsc: '',
  upiId: '',
  invoicePrefix: 'SAP',
  defaultGstRate: 5,
  lastBackupAt: '',
  pinHash: '',
};

export const DEFAULT_INVENTORY_STARTER: InventoryItem[] = [
  { sku: 'PAS-200G', productType: 'Pasta', packSize: '200g', defaultRate: 30, defaultGstRate: 5, hsnCode: '1902', openingStock: 0, reorderLevel: 20, notes: '' },
  { sku: 'PAS-500G', productType: 'Pasta', packSize: '500g', defaultRate: 65, defaultGstRate: 5, hsnCode: '1902', openingStock: 0, reorderLevel: 20, notes: '' },
  { sku: 'PAS-1KG', productType: 'Pasta', packSize: '1 kg', defaultRate: 120, defaultGstRate: 5, hsnCode: '1902', openingStock: 0, reorderLevel: 15, notes: '' },
  { sku: 'MAC-200G', productType: 'Macaroni', packSize: '200g', defaultRate: 28, defaultGstRate: 5, hsnCode: '1902', openingStock: 0, reorderLevel: 20, notes: '' },
  { sku: 'MAC-500G', productType: 'Macaroni', packSize: '500g', defaultRate: 60, defaultGstRate: 5, hsnCode: '1902', openingStock: 0, reorderLevel: 20, notes: '' },
  { sku: 'MAC-1KG', productType: 'Macaroni', packSize: '1 kg', defaultRate: 110, defaultGstRate: 5, hsnCode: '1902', openingStock: 0, reorderLevel: 15, notes: '' },
];
