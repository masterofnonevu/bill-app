import * as XLSX from 'xlsx';
import { LedgerEntry } from '../types';
import { buildSummaries, round2 } from './calculations';
import { isNativeAndroidApp, saveAndShareBlobNative } from './nativeDownload';

function mapEntryForAccounting(e: LedgerEntry) {
  const gstTotal = round2((e.cgstAmount || 0) + (e.sgstAmount || 0) + (e.igstAmount || 0));
  const received =
    e.paymentStatus === 'Paid'
      ? e.totalAmount
      : Math.min(e.totalAmount, Math.max(0, e.amountReceived || 0));
  const due = round2(Math.max(0, e.totalAmount - received));
  return {
    Date: e.date,
    'Invoice No': e.invoiceNo || '',
    Status: e.orderStatus,
    'Customer Name': e.customerName || 'Walk-in',
    Phone: e.customerPhone || '',
    'Delivery Address': e.customerAddress || '',
    'Customer GSTIN': e.customerGst || '',
    Product: e.productType,
    'Pack Size': e.packSize,
    HSN: e.hsnCode || '1902',
    'Order Qty': e.orderQty || 0,
    'Delivered Qty': e.orderStatus === 'Delivered' ? e.deliveredQty || e.orderQty : 0,
    'Rate (INR)': round2(e.unitPrice),
    'Tax Mode': e.taxMode,
    'Taxable Value (INR)': round2(e.taxableAmount),
    'GST %': e.gstRate,
    'CGST (INR)': round2(e.cgstAmount),
    'SGST (INR)': round2(e.sgstAmount),
    'IGST (INR)': round2(e.igstAmount),
    'Total GST (INR)': gstTotal,
    'Extra Charge Label': e.additionalChargeLabel || '',
    'Extra Charges (INR)': round2(e.additionalCharges || 0),
    'Invoice Total (INR)': round2(e.totalAmount),
    'Payment Status': e.paymentStatus,
    'Amount Received (INR)': round2(received),
    'Balance Due (INR)': due,
    Notes: e.notes || '',
  };
}

export function downloadAccountingExcel(params: {
  entries: LedgerEntry[];
  mode: 'month' | 'year';
  period: string; // YYYY-MM or YYYY
  businessName: string;
}) {
  const { entries, mode, period, businessName } = params;
  const scopedOrders = entries.filter((e) => {
    if (e.entryKind !== 'order') return false;
    return mode === 'month'
      ? (e.month || e.date.slice(0, 7)) === period
      : (e.year || e.date.slice(0, 4)) === period;
  });

  const delivered = scopedOrders.filter((e) => e.orderStatus === 'Delivered');
  const pending = scopedOrders.filter((e) => e.orderStatus === 'Pending');

  const accountingRows = delivered.map(mapEntryForAccounting);
  const pendingRows = pending.map(mapEntryForAccounting);

  // Totals row for Accounting sheet
  const totals = {
    taxable: round2(delivered.reduce((s, e) => s + e.taxableAmount, 0)),
    cgst: round2(delivered.reduce((s, e) => s + e.cgstAmount, 0)),
    sgst: round2(delivered.reduce((s, e) => s + e.sgstAmount, 0)),
    igst: round2(delivered.reduce((s, e) => s + e.igstAmount, 0)),
    extra: round2(delivered.reduce((s, e) => s + (e.additionalCharges || 0), 0)),
    grand: round2(delivered.reduce((s, e) => s + e.totalAmount, 0)),
    received: round2(
      delivered.reduce(
        (s, e) =>
          s + (e.paymentStatus === 'Paid' ? e.totalAmount : Math.min(e.totalAmount, e.amountReceived || 0)),
        0
      )
    ),
  };

  const gstSummaryRows = [
    { Metric: 'Business Name', Value: businessName || 'Shiv Agro Product' },
    { Metric: 'Report Period', Value: mode === 'month' ? `Month: ${period}` : `Year: ${period}` },
    { Metric: 'Delivered Invoices Count', Value: delivered.length },
    { Metric: 'Pending Orders Count', Value: pending.length },
    { Metric: 'Total Taxable Value (INR)', Value: totals.taxable },
    { Metric: 'Total CGST (INR)', Value: totals.cgst },
    { Metric: 'Total SGST (INR)', Value: totals.sgst },
    { Metric: 'Total IGST (INR)', Value: totals.igst },
    { Metric: 'Total GST Collected (INR)', Value: round2(totals.cgst + totals.sgst + totals.igst) },
    { Metric: 'Total Additional Charges (INR)', Value: totals.extra },
    { Metric: 'Grand Total Sales (INR)', Value: totals.grand },
    { Metric: 'Total Payment Received (INR)', Value: totals.received },
    { Metric: 'Total Pending Due (INR)', Value: round2(Math.max(0, totals.grand - totals.received)) },
  ];

  const wb = XLSX.utils.book_new();

  const summarySheet = XLSX.utils.json_to_sheet(gstSummaryRows);
  XLSX.utils.book_append_sheet(wb, summarySheet, 'GST Summary');

  const accSheet = XLSX.utils.json_to_sheet(
    accountingRows.length > 0
      ? accountingRows
      : [{ Info: `No delivered sales recorded for ${period}` }]
  );
  XLSX.utils.book_append_sheet(wb, accSheet, 'Delivered Sales');

  if (mode === 'year') {
    const monthlySummaries = buildSummaries(scopedOrders, 'month').map((s) => ({
      Month: s.period,
      'Orders Qty': s.ordersQty,
      'Pending Orders Qty': s.pendingOrdersQty,
      'Delivered Qty': s.deliveredQty,
      'Taxable Sales (INR)': s.taxableSales,
      'GST Collected (INR)': s.gstCollected,
      'Additional Charges (INR)': s.additionalCharges,
      'Total Sales (INR)': s.totalSales,
      'Amount Received (INR)': s.amountReceived,
      'Pending Due (INR)': s.pendingDue,
    }));
    const msSheet = XLSX.utils.json_to_sheet(
      monthlySummaries.length > 0 ? monthlySummaries : [{ Info: 'No monthly data' }]
    );
    XLSX.utils.book_append_sheet(wb, msSheet, 'Monthly Summary');
  }

  const pendSheet = XLSX.utils.json_to_sheet(
    pendingRows.length > 0 ? pendingRows : [{ Info: `No pending orders for ${period}` }]
  );
  XLSX.utils.book_append_sheet(wb, pendSheet, 'Pending Orders');

  const safeBiz = (businessName || 'Shiv_Agro_Product').replace(/[^a-zA-Z0-9]+/g, '_');
  const fileName = `${safeBiz}_Accounting_${period}.xlsx`;
  if (isNativeAndroidApp()) {
    const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
    const blob = new Blob([out], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    void saveAndShareBlobNative(blob, fileName, fileName);
    return;
  }
  XLSX.writeFile(wb, fileName);
}
