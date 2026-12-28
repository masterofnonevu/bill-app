import { useMemo, useState } from 'react';
import { FileDown, FileText, MessageCircle, Printer, Share2 } from 'lucide-react';
import { BusinessSettings, CHARGE_PRESETS, CustomerRecord, LedgerEntry, TaxMode } from '../types';
import {
  amountToIndianWords,
  buildInvoiceWhatsAppUrl,
  formatDateDisplay,
  formatINR,
  generateNextInvoiceNo,
  round2,
  todayISO,
} from '../lib/calculations';
import { downloadGstInvoicePdf, InvoiceLineItem, shareInvoicePdfNative } from '../lib/invoicePdf';

interface InvoicesViewProps {
  entries: LedgerEntry[];
  customers: CustomerRecord[];
  settings: BusinessSettings;
}

export function InvoicesView({ entries, customers, settings }: InvoicesViewProps) {
  // Only Sales Order & Delivered rows need invoices (NOT Prepared Stock rows)
  const billableEntries = useMemo(
    () => entries.filter((e) => e.entryKind === 'order'),
    [entries]
  );

  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    billableEntries.length > 0 ? [billableEntries[0].id] : []
  );
  const [customInvoiceNo, setCustomInvoiceNo] = useState('');
  const [customDate, setCustomDate] = useState(todayISO());
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerGst, setCustomerGst] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [extraLabel, setExtraLabel] = useState('Delivery Cost');
  const [extraAmount, setExtraAmount] = useState(0);
  const [taxMode, setTaxMode] = useState<TaxMode>('Intra-State');

  const selectedEntries = useMemo(
    () => billableEntries.filter((e) => selectedIds.includes(e.id)),
    [billableEntries, selectedIds]
  );

  const toggleSelect = (entry: LedgerEntry) => {
    setSelectedIds((prev) => {
      const next = prev.includes(entry.id)
        ? prev.filter((id) => id !== entry.id)
        : [...prev, entry.id];
      if (next.length === 1) {
        const single = billableEntries.find((e) => e.id === next[0]);
        if (single) {
          setCustomInvoiceNo(
            single.invoiceNo || generateNextInvoiceNo(entries, settings.invoicePrefix, single.date)
          );
          setCustomDate(single.date);
          setCustomerName(single.customerName);
          setCustomerGst(single.customerGst);
          setTaxMode(single.taxMode);
          const cust = customers.find(
            (c) => c.name.toLowerCase() === single.customerName.toLowerCase()
          );
          setCustomerAddress(single.customerAddress || cust?.address || '');
          setCustomerPhone(single.customerPhone || cust?.phone || '');
          setExtraLabel(single.additionalChargeLabel || 'Delivery Cost');
          setExtraAmount(single.additionalCharges || 0);
        }
      }
      return next;
    });
  };

  const effectiveInvoiceNo =
    customInvoiceNo.trim() ||
    selectedEntries[0]?.invoiceNo ||
    generateNextInvoiceNo(entries, settings.invoicePrefix, customDate);
  const effectiveCustomer =
    customerName.trim() || selectedEntries[0]?.customerName || 'Walk-in Customer';
  const effectivePhone = customerPhone.trim() || selectedEntries[0]?.customerPhone || '';
  const effectiveAddress = customerAddress.trim() || selectedEntries[0]?.customerAddress || '';
  const effectiveGst =
    customerGst.trim().toUpperCase() || selectedEntries[0]?.customerGst || '';

  const invoiceItems: InvoiceLineItem[] = useMemo(
    () =>
      selectedEntries.map((e) => ({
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
    [selectedEntries]
  );

  const totals = useMemo(() => {
    const taxable = round2(invoiceItems.reduce((s, e) => s + e.taxableAmount, 0));
    const cgst = round2(invoiceItems.reduce((s, e) => s + e.cgstAmount, 0));
    const sgst = round2(invoiceItems.reduce((s, e) => s + e.sgstAmount, 0));
    const igst = round2(invoiceItems.reduce((s, e) => s + e.igstAmount, 0));
    const extra = round2(Math.max(0, extraAmount));
    return {
      taxable,
      cgst,
      sgst,
      igst,
      extra,
      grand: round2(taxable + cgst + sgst + igst + extra),
    };
  }, [invoiceItems, extraAmount]);

  const pdfPayload = {
    invoiceNo: effectiveInvoiceNo,
    invoiceDate: customDate,
    customerName: effectiveCustomer,
    customerGst: effectiveGst,
    customerAddress: effectiveAddress,
    customerPhone: effectivePhone,
    taxMode,
    items: invoiceItems,
    additionalChargeLabel: extraAmount > 0 ? extraLabel.trim() || 'Additional Charges' : '',
    additionalCharges: extraAmount,
    settings,
  };

  const waUrl = buildInvoiceWhatsAppUrl({
    businessName: settings.businessName || 'Shiv Agro Product',
    invoiceNo: effectiveInvoiceNo,
    invoiceDate: customDate,
    customerName: effectiveCustomer,
    customerPhone: effectivePhone,
    customerAddress: effectiveAddress,
    items: invoiceItems.map((i) => ({
      productType: i.productType,
      packSize: i.packSize,
      qty: i.qty,
      unitPrice: i.unitPrice,
      totalAmount: i.totalAmount,
    })),
    additionalChargeLabel: extraLabel.trim(),
    additionalCharges: extraAmount,
    grandTotal: totals.grand,
  });

  if (billableEntries.length === 0) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-10 text-center">
        <div className="mx-auto h-12 w-12 rounded-2xl bg-orange-50 text-[#EA580C] flex items-center justify-center">
          <FileText className="h-6 w-6" />
        </div>
        <h1 className="mt-4 font-display text-xl font-semibold text-[#0F172A]">
          No sales orders to bill yet
        </h1>
        <p className="mt-2 text-sm text-[#64748B] max-w-md mx-auto">
          Add a Sales Order first, or use the Quick Bill tab to create an instant raw invoice without saving it to your sheet.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0F172A] tracking-tight">
          GST Tax Invoices
        </h1>
        <p className="text-sm text-[#64748B] mt-0.5">
          Only Sales Orders &amp; Delivered Sales appear here — download PDF or share on WhatsApp
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Picker */}
        <div className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden no-print">
          <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Select Orders ({selectedIds.length})
            </h2>
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="text-xs font-medium text-[#64748B] hover:text-[#0F172A]"
              >
                Clear
              </button>
            )}
          </div>
          <div className="divide-y divide-[#F1F5F9] max-h-[480px] overflow-y-auto">
            {billableEntries.slice(0, 60).map((e) => {
              const checked = selectedIds.includes(e.id);
              return (
                <label
                  key={e.id}
                  className={`flex items-start gap-3 p-3.5 cursor-pointer min-h-[56px] ${
                    checked ? 'bg-orange-50/70' : 'hover:bg-[#F8FAFC]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleSelect(e)}
                    className="mt-1 h-4 w-4 accent-[#EA580C] rounded shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-[#0F172A] truncate">
                      {e.productType} · {e.packSize}{' '}
                      <span className="text-[#64748B] font-normal">
                        ({e.orderStatus === 'Delivered' ? e.deliveredQty || e.orderQty : e.orderQty} packs)
                      </span>
                    </p>
                    <p className="text-xs text-[#64748B] truncate">
                      {formatDateDisplay(e.date)} · {e.customerName || 'Walk-in'} · {e.orderStatus}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#0F172A] tabular-nums shrink-0 mt-0.5">
                    {formatINR(e.totalAmount)}
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Details & Preview */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-3 no-print">
            <h2 className="text-sm font-semibold text-[#0F172A]">Invoice &amp; Delivery Details</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">Invoice No</label>
                <input
                  type="text"
                  value={customInvoiceNo}
                  onChange={(e) => setCustomInvoiceNo(e.target.value)}
                  placeholder={effectiveInvoiceNo}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">Invoice Date</label>
                <input
                  type="date"
                  value={customDate}
                  onChange={(e) => setCustomDate(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">Bill To Name</label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={effectiveCustomer}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  Phone No (optional)
                </label>
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder={effectivePhone || 'For WhatsApp share'}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  Delivery Address (optional)
                </label>
                <input
                  type="text"
                  value={customerAddress}
                  onChange={(e) => setCustomerAddress(e.target.value)}
                  placeholder={effectiveAddress || 'Shop address, city, PIN'}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  Customer GSTIN
                </label>
                <input
                  type="text"
                  value={customerGst}
                  onChange={(e) => setCustomerGst(e.target.value.toUpperCase())}
                  placeholder={effectiveGst || 'Optional'}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] font-mono text-sm uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">Tax Type</label>
                <select
                  value={taxMode}
                  onChange={(e) => setTaxMode(e.target.value as TaxMode)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm bg-white"
                >
                  <option value="Intra-State">CGST + SGST (Same State)</option>
                  <option value="Inter-State">IGST (Other State)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  Extra Charge Label
                </label>
                <input
                  type="text"
                  list="inv-charges"
                  value={extraLabel}
                  onChange={(e) => setExtraLabel(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm"
                />
                <datalist id="inv-charges">
                  {CHARGE_PRESETS.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  Extra Charge (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={extraAmount === 0 ? '' : extraAmount}
                  placeholder="0"
                  onChange={(e) => setExtraAmount(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] font-mono text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                disabled={selectedEntries.length === 0}
                onClick={() => downloadGstInvoicePdf(pdfPayload)}
                className="min-h-[48px] px-4 bg-[#EA580C] hover:bg-[#C2410C] text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <FileDown className="h-4 w-4" />
                Download PDF
              </button>
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`min-h-[48px] px-4 bg-white border border-[#CBD5E1] hover:bg-[#F8FAFC] text-[#15803D] text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 ${
                  selectedEntries.length === 0 ? 'pointer-events-none opacity-50' : ''
                }`}
              >
                <MessageCircle className="h-4 w-4" />
                Share on WhatsApp
              </a>
              <button
                type="button"
                disabled={selectedEntries.length === 0}
                onClick={() => shareInvoicePdfNative(pdfPayload)}
                className="min-h-[44px] px-4 bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Share2 className="h-4 w-4" />
                Share PDF File
              </button>
              <button
                type="button"
                disabled={selectedEntries.length === 0}
                onClick={() => window.print()}
                className="min-h-[44px] px-4 bg-white border border-[#CBD5E1] text-[#334155] text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Printer className="h-4 w-4" />
                Print Invoice
              </button>
            </div>
          </div>

          {/* Live Orange Preview */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
            <div className="bg-[#C2410C] text-white px-6 py-3.5 flex items-center justify-between">
              <span className="font-display text-sm font-bold tracking-wide">TAX INVOICE</span>
              <span className="text-xs opacity-90">Original for Recipient</span>
            </div>

            <div className="p-6 space-y-5 text-sm">
              <div className="flex flex-col sm:flex-row sm:justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
                <div>
                  <p className="font-display text-base font-bold text-[#0F172A]">
                    {settings.businessName || 'Shiv Agro Product'}
                  </p>
                  {settings.address && <p className="text-xs text-[#475569] mt-0.5">{settings.address}</p>}
                  {settings.phone && <p className="text-xs text-[#475569]">Mobile: {settings.phone}</p>}
                  {settings.email && <p className="text-xs text-[#475569]">Email: {settings.email}</p>}
                  {settings.gstin && (
                    <p className="text-xs font-mono font-semibold text-[#0F172A] mt-1">
                      GSTIN: {settings.gstin}
                    </p>
                  )}
                </div>
                <div className="sm:text-right text-xs space-y-1 font-mono tabular-nums">
                  <p className="text-[#64748B]">
                    Invoice: <strong className="text-[#0F172A]">{effectiveInvoiceNo}</strong>
                  </p>
                  <p className="text-[#64748B]">
                    Date: <strong className="text-[#0F172A]">{formatDateDisplay(customDate)}</strong>
                  </p>
                  <p className="text-[#64748B]">
                    Supply: <strong className="text-[#0F172A]">{taxMode}</strong>
                  </p>
                </div>
              </div>

              <div>
                <p className="text-[11px] font-semibold text-[#64748B]">Bill To / Delivery Details</p>
                <p className="font-semibold text-[#0F172A] mt-0.5">{effectiveCustomer}</p>
                {effectiveAddress && <p className="text-xs text-[#475569]">{effectiveAddress}</p>}
                {effectivePhone && <p className="text-xs text-[#475569]">Phone: {effectivePhone}</p>}
                {effectiveGst && (
                  <p className="text-xs font-mono text-[#334155] mt-0.5">GSTIN: {effectiveGst}</p>
                )}
              </div>

              {selectedEntries.length === 0 ? (
                <p className="text-xs text-[#64748B] py-6 text-center border border-dashed border-[#CBD5E1] rounded-xl">
                  Tick one or more orders on the left to preview the invoice.
                </p>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-[#FFF7ED] border-y border-[#FED7AA] text-left font-semibold text-[#0F172A]">
                          <th className="py-2 px-2.5">Item</th>
                          <th className="py-2 px-2 text-right">Qty</th>
                          <th className="py-2 px-2 text-right">Rate</th>
                          <th className="py-2 px-2 text-right">GST</th>
                          <th className="py-2 px-2.5 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9]">
                        {invoiceItems.map((e, i) => (
                          <tr key={`${e.productType}-${i}`}>
                            <td className="py-2.5 px-2.5 text-[#0F172A]">
                              {e.productType} ({e.packSize})
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono tabular-nums">{e.qty}</td>
                            <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                              {formatINR(e.unitPrice)}
                            </td>
                            <td className="py-2.5 px-2 text-right font-mono tabular-nums">
                              {e.gstRate}%
                            </td>
                            <td className="py-2.5 px-2.5 text-right font-mono font-semibold tabular-nums">
                              {formatINR(e.totalAmount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-3 border-t border-[#E2E8F0]">
                    <p className="text-xs text-[#475569] max-w-sm">
                      <span className="block text-[11px] font-semibold text-[#64748B] mb-0.5">
                        Amount in Words
                      </span>
                      {amountToIndianWords(totals.grand)}
                    </p>
                    <div className="sm:w-60 space-y-1 text-xs font-mono tabular-nums">
                      <div className="flex justify-between text-[#475569]">
                        <span>Taxable</span>
                        <span>{formatINR(totals.taxable)}</span>
                      </div>
                      {taxMode === 'Inter-State' ? (
                        <div className="flex justify-between text-[#475569]">
                          <span>IGST</span>
                          <span>{formatINR(totals.igst)}</span>
                        </div>
                      ) : (
                        <>
                          <div className="flex justify-between text-[#475569]">
                            <span>CGST</span>
                            <span>{formatINR(totals.cgst)}</span>
                          </div>
                          <div className="flex justify-between text-[#475569]">
                            <span>SGST</span>
                            <span>{formatINR(totals.sgst)}</span>
                          </div>
                        </>
                      )}
                      {totals.extra > 0 && (
                        <div className="flex justify-between text-[#475569]">
                          <span>{extraLabel || 'Extra Charges'}</span>
                          <span>{formatINR(totals.extra)}</span>
                        </div>
                      )}
                      <div className="flex justify-between pt-2 border-t border-[#E2E8F0] text-sm font-bold text-[#EA580C]">
                        <span>Grand Total</span>
                        <span>{formatINR(totals.grand)}</span>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
