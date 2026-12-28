import { useMemo, useState } from 'react';
import {
  FileDown,
  MessageCircle,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  Share2,
  Trash2,
} from 'lucide-react';
import {
  BusinessSettings,
  CHARGE_PRESETS,
  GST_RATE_OPTIONS,
  INDIAN_STATES,
  PACK_SIZE_PRESETS,
  TaxMode,
} from '../types';
import {
  buildInvoiceWhatsAppUrl,
  calculateGstBreakdown,
  formatINR,
  round2,
  todayISO,
} from '../lib/calculations';
import {
  downloadGstInvoicePdf,
  InvoiceLineItem,
  shareInvoicePdfNative,
} from '../lib/invoicePdf';

interface QuickLine {
  key: string;
  productType: string;
  packSize: string;
  hsnCode: string;
  qty: number;
  unitPrice: number;
  gstRate: number;
}

interface QuickBillViewProps {
  defaultSettings: BusinessSettings;
}

function blankQuickLine(defaultGst = 5): QuickLine {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    productType: 'Pasta',
    packSize: '500g',
    hsnCode: '1902',
    qty: 1,
    unitPrice: 65,
    gstRate: defaultGst,
  };
}

export function QuickBillView({ defaultSettings }: QuickBillViewProps) {
  // Editable biller details (NOT saved to Google Sheets)
  const [billerName, setBillerName] = useState(defaultSettings.businessName || 'Shiv Agro Product');
  const [billerGstin, setBillerGstin] = useState(defaultSettings.gstin || '');
  const [billerPhone, setBillerPhone] = useState(defaultSettings.phone || '');
  const [billerEmail, setBillerEmail] = useState(defaultSettings.email || '');
  const [billerAddress, setBillerAddress] = useState(defaultSettings.address || '');
  const [billerState, setBillerState] = useState(defaultSettings.state || 'Maharashtra');

  // Bill & Customer details
  const [invoiceLabel, setInvoiceLabel] = useState('TAX INVOICE');
  const [invoiceNo, setInvoiceNo] = useState(
    `QB-${todayISO().replace(/-/g, '').slice(2)}-${String(Math.floor(Math.random() * 90 + 10))}`
  );
  const [invoiceDate, setInvoiceDate] = useState(todayISO());
  const [taxMode, setTaxMode] = useState<TaxMode>('Intra-State');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [customerGst, setCustomerGst] = useState('');

  // Lines & Extra Charges
  const [lines, setLines] = useState<QuickLine[]>([
    blankQuickLine(defaultSettings.defaultGstRate ?? 5),
  ]);
  const [chargeLabel, setChargeLabel] = useState('Delivery Cost');
  const [chargeAmount, setChargeAmount] = useState(0);
  const [notes, setNotes] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const computedItems: InvoiceLineItem[] = useMemo(() => {
    return lines.map((l) => {
      const calc = calculateGstBreakdown({
        qty: l.qty,
        unitPrice: l.unitPrice,
        gstRate: l.gstRate,
        taxMode,
      });
      return {
        productType: l.productType.trim() || 'Item',
        packSize: l.packSize.trim() || 'Std',
        hsnCode: l.hsnCode.trim() || '1902',
        qty: l.qty,
        unitPrice: l.unitPrice,
        gstRate: l.gstRate,
        taxableAmount: calc.taxableAmount,
        cgstAmount: calc.cgstAmount,
        sgstAmount: calc.sgstAmount,
        igstAmount: calc.igstAmount,
        totalAmount: calc.totalAmount,
      };
    });
  }, [lines, taxMode]);

  const totals = useMemo(() => {
    const taxable = round2(computedItems.reduce((s, i) => s + i.taxableAmount, 0));
    const cgst = round2(computedItems.reduce((s, i) => s + i.cgstAmount, 0));
    const sgst = round2(computedItems.reduce((s, i) => s + i.sgstAmount, 0));
    const igst = round2(computedItems.reduce((s, i) => s + i.igstAmount, 0));
    const extra = round2(Math.max(0, chargeAmount));
    return {
      taxable,
      cgst,
      sgst,
      igst,
      extra,
      grandTotal: round2(taxable + cgst + sgst + igst + extra),
    };
  }, [computedItems, chargeAmount]);

  const buildPdfPayload = () => ({
    invoiceNo: invoiceNo.trim() || 'QUICK-BILL',
    invoiceDate,
    invoiceLabel,
    customerName: customerName.trim() || 'Walk-in Customer',
    customerGst: customerGst.trim().toUpperCase(),
    customerAddress: customerAddress.trim(),
    customerPhone: customerPhone.trim(),
    taxMode,
    items: computedItems,
    additionalChargeLabel: chargeAmount > 0 ? chargeLabel.trim() || 'Additional Charges' : '',
    additionalCharges: chargeAmount,
    notes: notes.trim(),
    settings: {
      ...defaultSettings,
      businessName: billerName.trim() || 'Business',
      gstin: billerGstin.trim().toUpperCase(),
      phone: billerPhone.trim(),
      email: billerEmail.trim(),
      address: billerAddress.trim(),
      state: billerState,
    },
  });

  const waUrl = buildInvoiceWhatsAppUrl({
    businessName: billerName.trim() || 'Shiv Agro Product',
    invoiceNo: invoiceNo.trim() || 'QUICK-BILL',
    invoiceDate,
    customerName: customerName.trim() || 'Customer',
    customerPhone: customerPhone.trim(),
    customerAddress: customerAddress.trim(),
    items: computedItems.map((i) => ({
      productType: i.productType,
      packSize: i.packSize,
      qty: i.qty,
      unitPrice: i.unitPrice,
      totalAmount: i.totalAmount,
    })),
    additionalChargeLabel: chargeLabel.trim(),
    additionalCharges: chargeAmount,
    grandTotal: totals.grandTotal,
  });

  const handleUseDifferentBusiness = () => {
    setBillerName('');
    setBillerGstin('');
    setBillerPhone('');
    setBillerEmail('');
    setBillerAddress('');
  };

  const handleResetToMyBusiness = () => {
    setBillerName(defaultSettings.businessName || 'Shiv Agro Product');
    setBillerGstin(defaultSettings.gstin || '');
    setBillerPhone(defaultSettings.phone || '');
    setBillerEmail(defaultSettings.email || '');
    setBillerAddress(defaultSettings.address || '');
    setBillerState(defaultSettings.state || 'Maharashtra');
  };

  const handleNativeShare = async () => {
    const result = await shareInvoicePdfNative(buildPdfPayload());
    setStatusMsg(result === 'shared' ? 'Ready to share PDF.' : 'Quick Bill PDF downloaded.');
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0F172A] tracking-tight">
          Quick Bill (Raw Invoice)
        </h1>
        <p className="text-sm text-[#64748B] mt-0.5">
          Generate a bill in a hurry — <strong>NOT saved</strong> to your main Google Sheet or inventory
        </p>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-orange-200 bg-orange-50 px-4 py-2.5 text-xs font-medium text-[#9A3412]">
          {statusMsg}
        </div>
      )}

      {/* Biller / Sender Details (for another business if needed) */}
      <section className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#0F172A]">1. Biller Details (From)</h2>
            <p className="text-xs text-[#64748B]">
              Edit these if generating a bill for a different business
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleUseDifferentBusiness}
              className="min-h-[36px] px-3 rounded-lg border border-[#CBD5E1] text-xs font-medium text-[#334155] hover:bg-[#F8FAFC]"
            >
              Clear for Other Business
            </button>
            <button
              type="button"
              onClick={handleResetToMyBusiness}
              className="min-h-[36px] px-3 rounded-lg bg-orange-50 text-[#C2410C] text-xs font-semibold inline-flex items-center gap-1"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              My Default
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Business Name</label>
            <input
              type="text"
              value={billerName}
              onChange={(e) => setBillerName(e.target.value)}
              placeholder="e.g., Shiv Agro Product"
              className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">GSTIN</label>
            <input
              type="text"
              value={billerGstin}
              onChange={(e) => setBillerGstin(e.target.value.toUpperCase())}
              placeholder="Optional"
              className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] font-mono text-sm uppercase"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Mobile / Phone</label>
            <input
              type="tel"
              value={billerPhone}
              onChange={(e) => setBillerPhone(e.target.value)}
              placeholder="Optional"
              className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Email ID</label>
            <input
              type="email"
              value={billerEmail}
              onChange={(e) => setBillerEmail(e.target.value)}
              placeholder="Optional"
              className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Address</label>
            <input
              type="text"
              value={billerAddress}
              onChange={(e) => setBillerAddress(e.target.value)}
              placeholder="Business address"
              className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">State</label>
            <select
              value={billerState}
              onChange={(e) => setBillerState(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm bg-white"
            >
              {INDIAN_STATES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Customer & Invoice Meta */}
      <section className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#0F172A]">2. Bill To &amp; Invoice Info</h2>
          <div className="flex items-center gap-1.5">
            {(['TAX INVOICE', 'ESTIMATE / BILL'] as const).map((lbl) => (
              <button
                key={lbl}
                type="button"
                onClick={() => setInvoiceLabel(lbl)}
                className={`min-h-[34px] px-3 rounded-lg text-[11px] font-semibold border ${
                  invoiceLabel === lbl
                    ? 'bg-[#EA580C] border-[#EA580C] text-white'
                    : 'bg-white border-[#CBD5E1] text-[#334155]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Customer Name</label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Shop / Party Name"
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
              placeholder="For WhatsApp share"
              className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">
              Customer GSTIN (optional)
            </label>
            <input
              type="text"
              value={customerGst}
              onChange={(e) => setCustomerGst(e.target.value.toUpperCase())}
              className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] font-mono text-sm uppercase"
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-1">
            <label className="block text-xs font-medium text-[#475569] mb-1">
              Delivery Address (optional)
            </label>
            <input
              type="text"
              value={customerAddress}
              onChange={(e) => setCustomerAddress(e.target.value)}
              placeholder="City, street, PIN"
              className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Invoice No</label>
            <input
              type="text"
              value={invoiceNo}
              onChange={(e) => setInvoiceNo(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] font-mono text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Date</label>
            <input
              type="date"
              value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm tabular-nums"
            />
          </div>
        </div>
      </section>

      {/* Items */}
      <section className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#0F172A]">3. Items ({lines.length})</h2>
          <div className="flex items-center gap-1.5">
            {(['Intra-State', 'Inter-State'] as TaxMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setTaxMode(m)}
                className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold border ${
                  taxMode === m
                    ? 'bg-[#0F172A] border-[#0F172A] text-white'
                    : 'bg-white border-[#CBD5E1] text-[#334155]'
                }`}
              >
                {m === 'Intra-State' ? 'CGST+SGST' : 'IGST'}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          {lines.map((l, idx) => (
            <div
              key={l.key}
              className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] grid grid-cols-2 sm:grid-cols-12 gap-2.5 items-end"
            >
              <div className="col-span-2 sm:col-span-3">
                <label className="block text-[11px] font-medium text-[#64748B] mb-1">
                  Product #{idx + 1}
                </label>
                <input
                  type="text"
                  list="qb-products"
                  value={l.productType}
                  onChange={(e) =>
                    setLines((prev) =>
                      prev.map((x) => (x.key === l.key ? { ...x, productType: e.target.value } : x))
                    )
                  }
                  placeholder="Pasta / Macaroni / Custom"
                  className="w-full min-h-[42px] px-3 rounded-lg border border-[#CBD5E1] bg-white text-sm"
                />
                <datalist id="qb-products">
                  <option value="Pasta" />
                  <option value="Macaroni" />
                </datalist>
              </div>
              <div className="col-span-1 sm:col-span-2">
                <label className="block text-[11px] font-medium text-[#64748B] mb-1">Pack</label>
                <input
                  type="text"
                  list="qb-packs"
                  value={l.packSize}
                  onChange={(e) =>
                    setLines((prev) =>
                      prev.map((x) => (x.key === l.key ? { ...x, packSize: e.target.value } : x))
                    )
                  }
                  className="w-full min-h-[42px] px-2.5 rounded-lg border border-[#CBD5E1] bg-white text-sm"
                />
                <datalist id="qb-packs">
                  {PACK_SIZE_PRESETS.map((p) => (
                    <option key={p} value={p} />
                  ))}
                </datalist>
              </div>
              <div className="col-span-1 sm:col-span-2">
                <label className="block text-[11px] font-medium text-[#64748B] mb-1">Qty</label>
                <div className="flex items-center border border-[#CBD5E1] rounded-lg overflow-hidden bg-white">
                  <button
                    type="button"
                    onClick={() =>
                      setLines((prev) =>
                        prev.map((x) => (x.key === l.key ? { ...x, qty: Math.max(1, x.qty - 1) } : x))
                      )
                    }
                    className="min-h-[40px] min-w-[30px] flex items-center justify-center"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    value={l.qty}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((x) =>
                          x.key === l.key ? { ...x, qty: Math.max(1, Number(e.target.value) || 1) } : x
                        )
                      )
                    }
                    className="w-full min-h-[40px] text-center font-mono text-xs font-bold tabular-nums focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setLines((prev) =>
                        prev.map((x) => (x.key === l.key ? { ...x, qty: x.qty + 1 } : x))
                      )
                    }
                    className="min-h-[40px] min-w-[30px] flex items-center justify-center"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
              </div>
              <div className="col-span-1 sm:col-span-2">
                <label className="block text-[11px] font-medium text-[#64748B] mb-1">Rate (₹)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={l.unitPrice}
                  onChange={(e) =>
                    setLines((prev) =>
                      prev.map((x) =>
                        x.key === l.key ? { ...x, unitPrice: Math.max(0, Number(e.target.value) || 0) } : x
                      )
                    )
                  }
                  className="w-full min-h-[42px] px-2.5 rounded-lg border border-[#CBD5E1] bg-white font-mono text-sm tabular-nums"
                />
              </div>
              <div className="col-span-1 sm:col-span-2">
                <label className="block text-[11px] font-medium text-[#64748B] mb-1">GST %</label>
                <select
                  value={l.gstRate}
                  onChange={(e) =>
                    setLines((prev) =>
                      prev.map((x) => (x.key === l.key ? { ...x, gstRate: Number(e.target.value) } : x))
                    )
                  }
                  className="w-full min-h-[42px] px-2 rounded-lg border border-[#CBD5E1] bg-white text-sm"
                >
                  {GST_RATE_OPTIONS.map((r) => (
                    <option key={r} value={r}>
                      {r}%
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2 sm:col-span-1 flex justify-end">
                {lines.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setLines((prev) => prev.filter((x) => x.key !== l.key))}
                    aria-label="Remove item"
                    className="min-h-[42px] min-w-[42px] rounded-lg text-[#B91C1C] hover:bg-red-50 flex items-center justify-center"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() =>
            setLines((prev) => [...prev, blankQuickLine(defaultSettings.defaultGstRate ?? 5)])
          }
          className="min-h-[42px] px-4 rounded-xl border border-dashed border-[#EA580C] text-[#C2410C] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-orange-50"
        >
          <Plus className="h-4 w-4" />
          Add Item
        </button>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-[#E2E8F0]">
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">
              Extra Charge Label
            </label>
            <input
              type="text"
              list="qb-charges"
              value={chargeLabel}
              onChange={(e) => setChargeLabel(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm"
            />
            <datalist id="qb-charges">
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
              value={chargeAmount === 0 ? '' : chargeAmount}
              placeholder="0"
              onChange={(e) => setChargeAmount(Math.max(0, Number(e.target.value) || 0))}
              className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] font-mono text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Note (optional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm"
            />
          </div>
        </div>

        {/* Summary & Actions */}
        <div className="pt-4 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="text-xs font-mono tabular-nums text-[#64748B] space-y-0.5">
            <p>Taxable: {formatINR(totals.taxable)}</p>
            <p>
              {taxMode === 'Intra-State'
                ? `CGST: ${formatINR(totals.cgst)} · SGST: ${formatINR(totals.sgst)}`
                : `IGST: ${formatINR(totals.igst)}`}
            </p>
            {totals.extra > 0 && (
              <p>
                {chargeLabel}: {formatINR(totals.extra)}
              </p>
            )}
          </div>
          <div className="sm:text-right">
            <p className="text-xs font-medium text-[#64748B]">Grand Total</p>
            <p className="font-mono text-2xl font-bold text-[#EA580C] tabular-nums">
              {formatINR(totals.grandTotal)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => {
              downloadGstInvoicePdf(buildPdfPayload());
              setStatusMsg('Quick Bill PDF downloaded (not saved to main sheet).');
            }}
            className="min-h-[48px] px-4 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            <FileDown className="h-4 w-4" />
            Download PDF
          </button>
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[48px] px-4 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#15803D] text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            <MessageCircle className="h-4 w-4" />
            Share WhatsApp
          </a>
          <button
            type="button"
            onClick={handleNativeShare}
            className="min-h-[48px] px-4 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            <Share2 className="h-4 w-4" />
            Share PDF File
          </button>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="w-full min-h-[42px] rounded-xl border border-[#E2E8F0] text-xs font-medium text-[#475569] hover:bg-[#F8FAFC] inline-flex items-center justify-center gap-1.5 no-print"
        >
          <Printer className="h-4 w-4" />
          Print Quick Bill
        </button>
      </section>
    </div>
  );
}
