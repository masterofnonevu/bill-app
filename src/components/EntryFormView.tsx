import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  FileDown,
  Minus,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  BusinessSettings,
  CHARGE_PRESETS,
  CustomerRecord,
  EntryKind,
  GST_RATE_OPTIONS,
  InventoryStatus,
  LedgerEntry,
  OrderStatus,
  PACK_SIZE_PRESETS,
  PaymentStatus,
  PRODUCT_PRESETS,
  TaxMode,
} from '../types';
import {
  calculateGstBreakdown,
  formatINR,
  formatQty,
  generateNextInvoiceNo,
  round2,
  todayISO,
} from '../lib/calculations';

interface OrderLineDraft {
  key: string;
  productChoice: 'Pasta' | 'Macaroni' | 'Custom';
  customProductName: string;
  packChoice: string;
  customPackSize: string;
  qty: number;
  unitPrice: number;
  gstRate: number;
  hsnCode: string;
}

interface EntryFormViewProps {
  entries: LedgerEntry[];
  inventoryStatus: InventoryStatus[];
  customers: CustomerRecord[];
  settings: BusinessSettings;
  sheetUrl?: string;
  userEmail: string;
  editingEntry: LedgerEntry | null;
  isSaving: boolean;
  readOnly: boolean;
  onBack: () => void;
  onSubmitBatch: (newEntries: LedgerEntry[], isEdit: boolean, downloadPdfAfter: boolean) => Promise<void>;
}

function makeBlankLine(defaultGst = 5, invList: InventoryStatus[] = []): OrderLineDraft {
  const match = invList.find(
    (i) => i.productType.toLowerCase() === 'pasta' && i.packSize.toLowerCase() === '500g'
  );
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    productChoice: 'Pasta',
    customProductName: '',
    packChoice: '500g',
    customPackSize: '',
    qty: 1,
    unitPrice: match ? match.defaultRate : 65,
    gstRate: match ? match.defaultGstRate : defaultGst,
    hsnCode: match?.hsnCode || '1902',
  };
}

export function EntryFormView({
  entries,
  inventoryStatus,
  customers,
  settings,
  sheetUrl,
  userEmail,
  editingEntry,
  isSaving,
  readOnly,
  onBack,
  onSubmitBatch,
}: EntryFormViewProps) {
  const [entryKind, setEntryKind] = useState<EntryKind>('order');
  const [date, setDate] = useState(todayISO());

  // Sales Order fields
  const [lines, setLines] = useState<OrderLineDraft[]>(() => [
    makeBlankLine(settings.defaultGstRate, inventoryStatus),
  ]);
  const [orderStatus, setOrderStatus] = useState<OrderStatus>('Pending');
  const [taxMode, setTaxMode] = useState<TaxMode>('Intra-State');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [customerGst, setCustomerGst] = useState('');
  const [invoiceNo, setInvoiceNo] = useState('');
  const [additionalChargeLabel, setAdditionalChargeLabel] = useState('Delivery Cost');
  const [additionalCharges, setAdditionalCharges] = useState(0);
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('Pending');
  const [amountReceived, setAmountReceived] = useState(0);
  const [downloadPdfAfter, setDownloadPdfAfter] = useState(false);

  // Production fields (simple!)
  const [prodChoice, setProdChoice] = useState<'Pasta' | 'Macaroni' | 'Custom'>('Pasta');
  const [prodCustomName, setProdCustomName] = useState('');
  const [prodPackChoice, setProdPackChoice] = useState('500g');
  const [prodCustomPack, setProdCustomPack] = useState('');
  const [prodQty, setProdQty] = useState(10);

  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (editingEntry) {
      setDate(editingEntry.date);
      setNotes(editingEntry.notes || '');
      if (editingEntry.entryKind === 'production') {
        setEntryKind('production');
        const isPreset = PRODUCT_PRESETS.includes(editingEntry.productType);
        setProdChoice(isPreset ? (editingEntry.productType as 'Pasta' | 'Macaroni') : 'Custom');
        setProdCustomName(isPreset ? '' : editingEntry.productType);
        const isPackPreset = PACK_SIZE_PRESETS.includes(editingEntry.packSize);
        setProdPackChoice(isPackPreset ? editingEntry.packSize : 'Custom');
        setProdCustomPack(isPackPreset ? '' : editingEntry.packSize);
        setProdQty(editingEntry.preparedQty);
      } else {
        setEntryKind('order');
        setOrderStatus(editingEntry.orderStatus);
        setTaxMode(editingEntry.taxMode);
        setCustomerName(editingEntry.customerName);
        setCustomerPhone(editingEntry.customerPhone);
        setCustomerAddress(editingEntry.customerAddress);
        setCustomerGst(editingEntry.customerGst);
        setInvoiceNo(editingEntry.invoiceNo);
        setAdditionalChargeLabel(editingEntry.additionalChargeLabel || 'Delivery Cost');
        setAdditionalCharges(editingEntry.additionalCharges || 0);
        setPaymentStatus(editingEntry.paymentStatus);
        setAmountReceived(editingEntry.amountReceived);
        const isPreset = PRODUCT_PRESETS.includes(editingEntry.productType);
        const isPackPreset = PACK_SIZE_PRESETS.includes(editingEntry.packSize);
        setLines([
          {
            key: editingEntry.id,
            productChoice: isPreset ? (editingEntry.productType as 'Pasta' | 'Macaroni') : 'Custom',
            customProductName: isPreset ? '' : editingEntry.productType,
            packChoice: isPackPreset ? editingEntry.packSize : 'Custom',
            customPackSize: isPackPreset ? '' : editingEntry.packSize,
            qty: editingEntry.orderStatus === 'Delivered'
              ? editingEntry.deliveredQty || editingEntry.orderQty
              : editingEntry.orderQty,
            unitPrice: editingEntry.unitPrice,
            gstRate: editingEntry.gstRate,
            hsnCode: editingEntry.hsnCode || '1902',
          },
        ]);
      }
      setFormError(null);
      setSuccessMsg(null);
    } else {
      setInvoiceNo(generateNextInvoiceNo(entries, settings.invoicePrefix, date));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingEntry]);

  const getEffectiveProduct = (choice: string, customName: string) =>
    choice === 'Custom' ? customName.trim() : choice;

  const getEffectivePack = (choice: string, customPack: string) =>
    choice === 'Custom' ? customPack.trim() : choice;

  const findStock = (productType: string, packSize: string) => {
    return inventoryStatus.find(
      (i) =>
        i.productType.trim().toLowerCase() === productType.trim().toLowerCase() &&
        i.packSize.trim().toLowerCase() === packSize.trim().toLowerCase()
    );
  };

  const updateLine = (key: string, patch: Partial<OrderLineDraft>) => {
    setLines((prev) =>
      prev.map((l) => {
        if (l.key !== key) return l;
        const updated = { ...l, ...patch };
        if (patch.productChoice !== undefined || patch.packChoice !== undefined) {
          const pName = getEffectiveProduct(updated.productChoice, updated.customProductName);
          const pSize = getEffectivePack(updated.packChoice, updated.customPackSize);
          const match = pName && pSize ? findStock(pName, pSize) : undefined;
          if (match && !editingEntry) {
            updated.unitPrice = match.defaultRate;
            updated.gstRate = match.defaultGstRate;
            updated.hsnCode = match.hsnCode || '1902';
          }
        }
        return updated;
      })
    );
  };

  const orderTotals = useMemo(() => {
    let taxable = 0;
    let cgst = 0;
    let sgst = 0;
    let igst = 0;
    let hasShortage = false;
    for (const l of lines) {
      const calc = calculateGstBreakdown({
        qty: l.qty,
        unitPrice: l.unitPrice,
        gstRate: l.gstRate,
        taxMode,
      });
      taxable += calc.taxableAmount;
      cgst += calc.cgstAmount;
      sgst += calc.sgstAmount;
      igst += calc.igstAmount;
      const pName = getEffectiveProduct(l.productChoice, l.customProductName);
      const pSize = getEffectivePack(l.packChoice, l.customPackSize);
      const stock = findStock(pName, pSize);
      const avail = stock ? stock.availableStock : 0;
      const editingCredit =
        editingEntry &&
        editingEntry.entryKind === 'order' &&
        editingEntry.orderStatus === 'Delivered' &&
        editingEntry.productType.toLowerCase() === pName.toLowerCase() &&
        editingEntry.packSize.toLowerCase() === pSize.toLowerCase()
          ? editingEntry.deliveredQty || editingEntry.orderQty
          : 0;
      if (avail + editingCredit < l.qty) hasShortage = true;
    }
    const extra = round2(Math.max(0, additionalCharges));
    const grandTotal = round2(taxable + cgst + sgst + igst + extra);
    return {
      taxable: round2(taxable),
      cgst: round2(cgst),
      sgst: round2(sgst),
      igst: round2(igst),
      extra,
      grandTotal,
      hasShortage,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, taxMode, additionalCharges, inventoryStatus, editingEntry]);

  const handleCustomerChange = (val: string) => {
    setCustomerName(val);
    const match = customers.find((c) => c.name.toLowerCase() === val.trim().toLowerCase());
    if (match) {
      if (match.phone) setCustomerPhone(match.phone);
      if (match.address) setCustomerAddress(match.address);
      if (match.gstin) setCustomerGst(match.gstin);
      if (match.state && settings.state) {
        setTaxMode(
          match.state.toLowerCase() === settings.state.toLowerCase() ? 'Intra-State' : 'Inter-State'
        );
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccessMsg(null);

    if (readOnly) {
      setFormError('Read-only lock is ON. Turn it off in Settings to save changes.');
      return;
    }

    if (entryKind === 'production') {
      const pName = getEffectiveProduct(prodChoice, prodCustomName);
      const pSize = getEffectivePack(prodPackChoice, prodCustomPack);
      if (!pName) {
        setFormError('Enter your custom product name.');
        return;
      }
      if (!pSize) {
        setFormError('Select or enter a pack size.');
        return;
      }
      if (prodQty <= 0) {
        setFormError('Enter prepared quantity greater than 0.');
        return;
      }
      const entry: LedgerEntry = {
        id: editingEntry?.id || `PRD-${Date.now().toString(36).toUpperCase()}`,
        date,
        month: date.slice(0, 7),
        year: date.slice(0, 4),
        entryKind: 'production',
        orderStatus: 'Delivered',
        customerName: '',
        customerPhone: '',
        customerAddress: '',
        customerGst: '',
        productType: pName,
        packSize: pSize,
        orderQty: 0,
        preparedQty: Math.round(prodQty),
        deliveredQty: 0,
        unitPrice: 0,
        gstRate: 0,
        taxMode: 'Intra-State',
        taxableAmount: 0,
        cgstAmount: 0,
        sgstAmount: 0,
        igstAmount: 0,
        additionalChargeLabel: '',
        additionalCharges: 0,
        totalAmount: 0,
        paymentStatus: 'Paid',
        amountReceived: 0,
        invoiceNo: '',
        hsnCode: '1902',
        notes: notes.trim(),
        updatedAt: new Date().toISOString(),
        createdBy: editingEntry?.createdBy || userEmail,
      };
      try {
        await onSubmitBatch([entry], Boolean(editingEntry), false);
        if (!editingEntry) {
          setProdQty(10);
          setNotes('');
          setSuccessMsg(`Added ${entry.preparedQty} packs of ${pName} (${pSize}) to inventory!`);
        }
      } catch (err) {
        setFormError(err instanceof Error ? err.message : 'Failed to save production.');
      }
      return;
    }

    // Sales Order mode (1 or more product/pack lines)
    for (const l of lines) {
      if (!getEffectiveProduct(l.productChoice, l.customProductName)) {
        setFormError('Please enter a product name for every custom item.');
        return;
      }
      if (!getEffectivePack(l.packChoice, l.customPackSize)) {
        setFormError('Please choose or enter a pack size for every item.');
        return;
      }
      if (l.qty <= 0) {
        setFormError('Each item must have a quantity greater than 0.');
        return;
      }
    }

    const invNo = invoiceNo.trim() || generateNextInvoiceNo(entries, settings.invoicePrefix, date);
    const nowIso = new Date().toISOString();
    const extraTotal = round2(Math.max(0, additionalCharges));

    // Distribute received payment cleanly across order lines (extra charge attached to first line)
    let remainingReceived =
      paymentStatus === 'Paid'
        ? orderTotals.grandTotal
        : paymentStatus === 'Pending'
          ? 0
          : Math.min(orderTotals.grandTotal, Math.max(0, amountReceived));

    const batch: LedgerEntry[] = lines.map((l, idx) => {
      const pName = getEffectiveProduct(l.productChoice, l.customProductName);
      const pSize = getEffectivePack(l.packChoice, l.customPackSize);
      const lineExtra = idx === 0 ? extraTotal : 0;
      const calc = calculateGstBreakdown({
        qty: l.qty,
        unitPrice: l.unitPrice,
        gstRate: l.gstRate,
        taxMode,
        additionalCharges: lineExtra,
      });
      const lineReceived = round2(Math.min(calc.totalAmount, Math.max(0, remainingReceived)));
      remainingReceived = round2(Math.max(0, remainingReceived - lineReceived));

      return {
        id:
          editingEntry && idx === 0
            ? editingEntry.id
            : `ORD-${Date.now().toString(36).toUpperCase()}-${idx + 1}`,
        date,
        month: date.slice(0, 7),
        year: date.slice(0, 4),
        entryKind: 'order',
        orderStatus,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerAddress: customerAddress.trim(),
        customerGst: customerGst.trim().toUpperCase(),
        productType: pName,
        packSize: pSize,
        orderQty: Math.round(l.qty),
        preparedQty: 0,
        deliveredQty: orderStatus === 'Delivered' ? Math.round(l.qty) : 0,
        unitPrice: Math.max(0, l.unitPrice),
        gstRate: l.gstRate,
        taxMode,
        taxableAmount: calc.taxableAmount,
        cgstAmount: calc.cgstAmount,
        sgstAmount: calc.sgstAmount,
        igstAmount: calc.igstAmount,
        additionalChargeLabel: lineExtra > 0 ? additionalChargeLabel.trim() || 'Additional Charges' : '',
        additionalCharges: lineExtra,
        totalAmount: calc.totalAmount,
        paymentStatus,
        amountReceived: paymentStatus === 'Paid' ? calc.totalAmount : lineReceived,
        invoiceNo: invNo,
        hsnCode: l.hsnCode.trim() || '1902',
        notes: notes.trim(),
        updatedAt: nowIso,
        createdBy: editingEntry?.createdBy || userEmail,
      };
    });

    try {
      await onSubmitBatch(batch, Boolean(editingEntry), downloadPdfAfter);
      if (!editingEntry) {
        setLines([makeBlankLine(settings.defaultGstRate, inventoryStatus)]);
        setAdditionalCharges(0);
        setAmountReceived(0);
        setNotes('');
        setInvoiceNo(generateNextInvoiceNo([...entries, ...batch], settings.invoicePrefix, date));
        setSuccessMsg(
          orderStatus === 'Delivered'
            ? `Saved Delivered Sale (${invNo}) & updated Accounting sheet.`
            : `Saved Pending Order (${invNo}) in Sales Orders sheet.`
        );
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save entry.');
    }
  };

  const prodEffectiveName = getEffectiveProduct(prodChoice, prodCustomName);
  const prodEffectivePack = getEffectivePack(prodPackChoice, prodCustomPack);
  const prodCurrentStock = findStock(prodEffectiveName, prodEffectivePack)?.availableStock ?? 0;

  return (
    <div className="max-w-3xl mx-auto">
      {/* Top Bar with BACK ARROW + Google Sheets button */}
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Go back"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] flex items-center justify-center text-[#0F172A] shrink-0"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0F172A] truncate">
              {editingEntry
                ? editingEntry.entryKind === 'production'
                  ? 'Edit Production'
                  : 'Edit Order / Sale'
                : 'New Entry'}
            </h1>
            <p className="text-xs text-[#64748B] truncate">
              {settings.businessName || 'Shiv Agro Product'}
            </p>
          </div>
        </div>

        {sheetUrl ? (
          <a
            href={sheetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[42px] px-3.5 rounded-xl bg-white border border-[#E2E8F0] hover:border-[#EA580C] text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <ExternalLink className="h-3.5 w-3.5 text-[#EA580C]" />
            <span className="hidden sm:inline">Open Google Sheet</span>
            <span className="sm:hidden">Sheets</span>
          </a>
        ) : (
          <span className="text-xs font-medium text-[#64748B] whitespace-nowrap shrink-0">
            Saved on phone
          </span>
        )}
      </div>

      {/* Separate Workflow Tabs: Sales Order vs Add Production */}
      {!editingEntry && (
        <div className="grid grid-cols-2 gap-1.5 p-1.5 bg-[#E2E8F0]/70 rounded-2xl mb-5">
          <button
            type="button"
            onClick={() => {
              setEntryKind('order');
              setFormError(null);
              setSuccessMsg(null);
            }}
            className={`min-h-[46px] rounded-xl text-sm font-semibold transition-colors ${
              entryKind === 'order'
                ? 'bg-[#EA580C] text-white shadow-sm'
                : 'text-[#334155] hover:text-[#0F172A]'
            }`}
          >
            Sales Order / Bill
          </button>
          <button
            type="button"
            onClick={() => {
              setEntryKind('production');
              setFormError(null);
              setSuccessMsg(null);
            }}
            className={`min-h-[46px] rounded-xl text-sm font-semibold transition-colors ${
              entryKind === 'production'
                ? 'bg-[#EA580C] text-white shadow-sm'
                : 'text-[#334155] hover:text-[#0F172A]'
            }`}
          >
            Add Prepared Stock
          </button>
        </div>
      )}

      {readOnly && (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Read-only lock is active. Disable it in Settings to add or edit entries.
        </div>
      )}

      {successMsg && (
        <div className="mb-4 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-[#9A3412] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#EA580C]" />
          <span>{successMsg}</span>
        </div>
      )}

      {formError && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-[#991B1B]">
          {formError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {entryKind === 'production' ? (
          /* ========== PRODUCTION (PREPARED STOCK) FORM ========== */
          <section className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-[#0F172A]">Record Prepared Stock</p>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                aria-label="Production date"
                className="min-h-[40px] px-3 rounded-lg border border-[#CBD5E1] text-xs font-medium tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-2">Product</label>
              <div className="grid grid-cols-3 gap-2">
                {(['Pasta', 'Macaroni', 'Custom'] as const).map((choice) => (
                  <button
                    key={choice}
                    type="button"
                    onClick={() => setProdChoice(choice)}
                    className={`min-h-[48px] rounded-xl text-sm font-semibold border transition-colors ${
                      prodChoice === choice
                        ? 'bg-[#EA580C] border-[#EA580C] text-white'
                        : 'bg-white border-[#CBD5E1] text-[#0F172A]'
                    }`}
                  >
                    {choice}
                  </button>
                ))}
              </div>
              {prodChoice === 'Custom' && (
                <input
                  type="text"
                  value={prodCustomName}
                  onChange={(e) => setProdCustomName(e.target.value)}
                  placeholder="Enter product name (e.g., Vermicelli, Noodles)"
                  className="mt-2.5 w-full min-h-[46px] px-3.5 rounded-xl border border-[#CBD5E1] text-sm"
                />
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-2">Pack Size</label>
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                {PACK_SIZE_PRESETS.map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setProdPackChoice(size)}
                    className={`min-h-[42px] px-2 rounded-xl text-xs font-semibold border ${
                      prodPackChoice === size
                        ? 'bg-[#0F172A] border-[#0F172A] text-white'
                        : 'bg-white border-[#CBD5E1] text-[#334155]'
                    }`}
                  >
                    {size}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setProdPackChoice('Custom')}
                  className={`min-h-[42px] px-2 rounded-xl text-xs font-semibold border ${
                    prodPackChoice === 'Custom'
                      ? 'bg-[#0F172A] border-[#0F172A] text-white'
                      : 'bg-white border-[#CBD5E1] text-[#334155]'
                  }`}
                >
                  Custom
                </button>
              </div>
              {prodPackChoice === 'Custom' && (
                <input
                  type="text"
                  value={prodCustomPack}
                  onChange={(e) => setProdCustomPack(e.target.value)}
                  placeholder="Enter custom pack size (e.g., 250g, 2 kg)"
                  className="mt-2.5 w-full min-h-[46px] px-3.5 rounded-xl border border-[#CBD5E1] text-sm"
                />
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#475569] mb-2">
                Prepared Quantity (packs)
              </label>
              <div className="flex items-center border border-[#CBD5E1] rounded-xl overflow-hidden max-w-xs">
                <button
                  type="button"
                  onClick={() => setProdQty(Math.max(1, prodQty - 1))}
                  className="min-h-[50px] min-w-[50px] flex items-center justify-center bg-[#F8FAFC] border-r border-[#E2E8F0]"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <input
                  type="number"
                  min={1}
                  inputMode="numeric"
                  value={prodQty === 0 ? '' : prodQty}
                  onChange={(e) => setProdQty(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full min-h-[50px] text-center font-mono text-lg font-bold tabular-nums focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setProdQty(prodQty + 1)}
                  className="min-h-[50px] min-w-[50px] flex items-center justify-center bg-[#F8FAFC] border-l border-[#E2E8F0]"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-2 text-xs text-[#475569] font-mono tabular-nums">
                In stock now: <strong>{formatQty(prodCurrentStock)}</strong> → After saving:{' '}
                <strong className="text-[#EA580C]">
                  {formatQty(prodCurrentStock + (editingEntry ? prodQty - editingEntry.preparedQty : prodQty))}
                </strong>{' '}
                packs
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">
                Batch Note (optional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., Morning batch, Machine 1"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#CBD5E1] text-sm"
              />
            </div>
          </section>
        ) : (
          /* ========== SALES ORDER / DELIVERED FORM ========== */
          <>
            {/* Customer & Delivery Details */}
            <section className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[#0F172A]">1. Customer &amp; Invoice</p>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  aria-label="Order date"
                  className="min-h-[40px] px-3 rounded-lg border border-[#CBD5E1] text-xs font-medium tabular-nums"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">
                    Customer / Shop Name
                  </label>
                  <input
                    type="text"
                    list="legder-customers-list"
                    value={customerName}
                    onChange={(e) => handleCustomerChange(e.target.value)}
                    placeholder="e.g., Sharma Kirana Store"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#CBD5E1] text-sm"
                  />
                  <datalist id="legder-customers-list">
                    {customers.map((c) => (
                      <option key={c.id} value={c.name} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">
                    Customer Phone (optional)
                  </label>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="10-digit mobile for WhatsApp"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#CBD5E1] text-sm tabular-nums"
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
                    placeholder="Shop no, street, city, PIN"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#CBD5E1] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">
                    Invoice Number
                  </label>
                  <input
                    type="text"
                    value={invoiceNo}
                    onChange={(e) => setInvoiceNo(e.target.value)}
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#CBD5E1] font-mono text-sm"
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
                    placeholder="27ABCDE1234F1Z5"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#CBD5E1] font-mono text-sm uppercase"
                  />
                </div>
              </div>
            </section>

            {/* Multi-Pack Line Items */}
            <section className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <p className="text-sm font-semibold text-[#0F172A]">
                  2. Order Items ({lines.length})
                </p>
                <div className="flex items-center gap-1.5">
                  {(['Intra-State', 'Inter-State'] as TaxMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setTaxMode(mode)}
                      className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold border ${
                        taxMode === mode
                          ? 'bg-[#0F172A] border-[#0F172A] text-white'
                          : 'bg-white border-[#CBD5E1] text-[#334155]'
                      }`}
                    >
                      {mode === 'Intra-State' ? 'CGST+SGST' : 'IGST'}
                    </button>
                  ))}
                </div>
              </div>

              {lines.map((line, idx) => {
                const pName = getEffectiveProduct(line.productChoice, line.customProductName);
                const pSize = getEffectivePack(line.packChoice, line.customPackSize);
                const stockInfo = pName && pSize ? findStock(pName, pSize) : undefined;
                const avail = stockInfo ? stockInfo.availableStock : 0;
                const hasEnough = avail >= line.qty;
                const lineCalc = calculateGstBreakdown({
                  qty: line.qty,
                  unitPrice: line.unitPrice,
                  gstRate: line.gstRate,
                  taxMode,
                });

                return (
                  <div
                    key={line.key}
                    className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-5 space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#475569]">
                        Item #{idx + 1}
                      </span>
                      {lines.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setLines((prev) => prev.filter((x) => x.key !== line.key))}
                          className="min-h-[34px] px-2 text-xs font-medium text-[#B91C1C] hover:bg-red-50 rounded-lg inline-flex items-center gap-1"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Remove
                        </button>
                      )}
                    </div>

                    {/* Product Choice */}
                    <div>
                      <div className="grid grid-cols-3 gap-2">
                        {(['Pasta', 'Macaroni', 'Custom'] as const).map((choice) => (
                          <button
                            key={choice}
                            type="button"
                            onClick={() => updateLine(line.key, { productChoice: choice })}
                            className={`min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold border transition-colors ${
                              line.productChoice === choice
                                ? 'bg-[#EA580C] border-[#EA580C] text-white'
                                : 'bg-white border-[#CBD5E1] text-[#0F172A]'
                            }`}
                          >
                            {choice}
                          </button>
                        ))}
                      </div>
                      {line.productChoice === 'Custom' && (
                        <input
                          type="text"
                          value={line.customProductName}
                          onChange={(e) =>
                            updateLine(line.key, { customProductName: e.target.value })
                          }
                          placeholder="Type custom product name (e.g., Vermicelli, Noodles)"
                          className="mt-2 w-full min-h-[44px] px-3.5 rounded-xl border border-[#CBD5E1] text-sm"
                        />
                      )}
                    </div>

                    {/* Pack Size */}
                    <div>
                      <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                        {PACK_SIZE_PRESETS.map((sz) => (
                          <button
                            key={sz}
                            type="button"
                            onClick={() => updateLine(line.key, { packChoice: sz })}
                            className={`min-h-[40px] px-1.5 rounded-lg text-xs font-semibold border ${
                              line.packChoice === sz
                                ? 'bg-[#0F172A] border-[#0F172A] text-white'
                                : 'bg-white border-[#CBD5E1] text-[#334155]'
                            }`}
                          >
                            {sz}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => updateLine(line.key, { packChoice: 'Custom' })}
                          className={`min-h-[40px] px-1.5 rounded-lg text-xs font-semibold border ${
                            line.packChoice === 'Custom'
                              ? 'bg-[#0F172A] border-[#0F172A] text-white'
                              : 'bg-white border-[#CBD5E1] text-[#334155]'
                          }`}
                        >
                          Custom
                        </button>
                      </div>
                      {line.packChoice === 'Custom' && (
                        <input
                          type="text"
                          value={line.customPackSize}
                          onChange={(e) =>
                            updateLine(line.key, { customPackSize: e.target.value })
                          }
                          placeholder="Enter pack size (e.g., 250g, 2 kg)"
                          className="mt-2 w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm"
                        />
                      )}
                    </div>

                    {/* Quantity, Rate, GST */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
                      <div className="col-span-2 sm:col-span-1">
                        <label className="block text-xs font-medium text-[#475569] mb-1">
                          Quantity (packs)
                        </label>
                        <div className="flex items-center border border-[#CBD5E1] rounded-xl overflow-hidden">
                          <button
                            type="button"
                            onClick={() => updateLine(line.key, { qty: Math.max(1, line.qty - 1) })}
                            className="min-h-[44px] min-w-[40px] flex items-center justify-center bg-[#F8FAFC] border-r border-[#E2E8F0]"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <input
                            type="number"
                            min={1}
                            inputMode="numeric"
                            value={line.qty === 0 ? '' : line.qty}
                            onChange={(e) =>
                              updateLine(line.key, { qty: Math.max(0, Number(e.target.value) || 0) })
                            }
                            className="w-full min-h-[44px] text-center font-mono text-sm font-bold tabular-nums focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => updateLine(line.key, { qty: line.qty + 1 })}
                            className="min-h-[44px] min-w-[40px] flex items-center justify-center bg-[#F8FAFC] border-l border-[#E2E8F0]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#475569] mb-1">
                          Rate / pack (₹)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          inputMode="decimal"
                          value={line.unitPrice === 0 ? '' : line.unitPrice}
                          onChange={(e) =>
                            updateLine(line.key, {
                              unitPrice: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] font-mono text-sm font-semibold tabular-nums"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#475569] mb-1">
                          GST %
                        </label>
                        <select
                          value={line.gstRate}
                          onChange={(e) =>
                            updateLine(line.key, { gstRate: Number(e.target.value) })
                          }
                          className="w-full min-h-[44px] px-2.5 rounded-xl border border-[#CBD5E1] text-sm bg-white"
                        >
                          {GST_RATE_OPTIONS.map((r) => (
                            <option key={r} value={r}>
                              {r}% GST
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="col-span-2 sm:col-span-1 text-right">
                        <span className="block text-[11px] text-[#64748B]">Line Total</span>
                        <span className="font-mono text-base font-bold text-[#0F172A] tabular-nums">
                          {formatINR(lineCalc.totalAmount)}
                        </span>
                      </div>
                    </div>

                    {/* Live stock check */}
                    <div
                      className={`flex items-center gap-2 text-xs font-medium pt-2 border-t border-[#F1F5F9] ${
                        hasEnough ? 'text-[#15803D]' : 'text-[#B45309]'
                      }`}
                    >
                      {hasEnough ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>
                        Stock check: {formatQty(avail)} packs available
                        {!hasEnough && ` — short by ${formatQty(line.qty - avail)} (keep Pending)`}
                      </span>
                    </div>
                  </div>
                );
              })}

              {!editingEntry && (
                <button
                  type="button"
                  onClick={() =>
                    setLines((prev) => [
                      ...prev,
                      makeBlankLine(settings.defaultGstRate, inventoryStatus),
                    ])
                  }
                  className="w-full min-h-[46px] rounded-2xl border border-dashed border-[#EA580C] bg-orange-50/40 hover:bg-orange-50 text-[#C2410C] text-sm font-semibold flex items-center justify-center gap-2"
                >
                  <Plus className="h-4 w-4" />
                  Add Another Product / Pack Size
                </button>
              )}
            </section>

            {/* Additional Charges, Status & Totals */}
            <section className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-4">
              <p className="text-sm font-semibold text-[#0F172A]">
                3. Extra Charges, Status &amp; Payment
              </p>

              {/* Optional Additional Charges */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">
                    Additional Charge Type (optional)
                  </label>
                  <input
                    type="text"
                    list="charge-presets"
                    value={additionalChargeLabel}
                    onChange={(e) => setAdditionalChargeLabel(e.target.value)}
                    placeholder="Delivery Cost, Packing Charges..."
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] text-sm"
                  />
                  <datalist id="charge-presets">
                    {CHARGE_PRESETS.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">
                    Charge Amount (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    inputMode="decimal"
                    value={additionalCharges === 0 ? '' : additionalCharges}
                    placeholder="0"
                    onChange={(e) =>
                      setAdditionalCharges(Math.max(0, Number(e.target.value) || 0))
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] font-mono text-sm tabular-nums"
                  />
                </div>
              </div>

              {/* Order Status: Pending vs Delivered */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <span className="block text-xs font-medium text-[#475569] mb-1.5">
                    Order Status
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setOrderStatus('Pending')}
                      className={`min-h-[46px] rounded-xl text-xs font-semibold border ${
                        orderStatus === 'Pending'
                          ? 'bg-amber-600 border-amber-600 text-white'
                          : 'bg-white border-[#CBD5E1] text-[#334155]'
                      }`}
                    >
                      Keep Pending
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrderStatus('Delivered')}
                      className={`min-h-[46px] rounded-xl text-xs font-semibold border ${
                        orderStatus === 'Delivered'
                          ? 'bg-[#EA580C] border-[#EA580C] text-white'
                          : 'bg-white border-[#CBD5E1] text-[#334155]'
                      }`}
                    >
                      Mark Delivered
                    </button>
                  </div>
                  {orderStatus === 'Delivered' && orderTotals.hasShortage && (
                    <p className="mt-1.5 text-[11px] text-[#B45309] font-medium">
                      Stock is lower than order quantity — you may want to keep this Pending until prepared.
                    </p>
                  )}
                </div>

                <div>
                  <span className="block text-xs font-medium text-[#475569] mb-1.5">
                    Payment Status
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['Pending', 'Partial', 'Paid'] as PaymentStatus[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setPaymentStatus(st)}
                        className={`min-h-[46px] rounded-xl text-xs font-semibold border ${
                          paymentStatus === st
                            ? 'bg-[#0F172A] border-[#0F172A] text-white'
                            : 'bg-white border-[#CBD5E1] text-[#334155]'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {paymentStatus === 'Partial' && (
                <div>
                  <label className="block text-xs font-medium text-[#475569] mb-1">
                    Amount Received (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    inputMode="decimal"
                    value={amountReceived === 0 ? '' : amountReceived}
                    onChange={(e) => setAmountReceived(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full sm:max-w-xs min-h-[44px] px-3.5 rounded-xl border border-[#CBD5E1] font-mono text-sm tabular-nums"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  Notes (optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Transport, delivery instructions, or remarks"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#CBD5E1] text-sm"
                />
              </div>

              <label className="flex items-center gap-2.5 text-sm text-[#334155] cursor-pointer min-h-[40px]">
                <input
                  type="checkbox"
                  checked={downloadPdfAfter}
                  onChange={(e) => setDownloadPdfAfter(e.target.checked)}
                  className="h-4 w-4 accent-[#EA580C] rounded"
                />
                <FileDown className="h-4 w-4 text-[#64748B]" />
                <span>Download GST Invoice PDF after saving</span>
              </label>

              {/* Grand Total Footer */}
              <div className="pt-4 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <div className="text-xs font-mono tabular-nums text-[#64748B] space-y-0.5">
                  <p>Taxable: {formatINR(orderTotals.taxable)}</p>
                  <p>
                    {taxMode === 'Intra-State'
                      ? `CGST: ${formatINR(orderTotals.cgst)} · SGST: ${formatINR(orderTotals.sgst)}`
                      : `IGST: ${formatINR(orderTotals.igst)}`}
                  </p>
                  {orderTotals.extra > 0 && (
                    <p>
                      {additionalChargeLabel || 'Extra Charges'}: {formatINR(orderTotals.extra)}
                    </p>
                  )}
                </div>
                <div className="sm:text-right">
                  <p className="text-xs font-medium text-[#64748B]">Grand Total</p>
                  <p className="font-mono text-2xl font-bold text-[#EA580C] tabular-nums">
                    {formatINR(orderTotals.grandTotal)}
                  </p>
                </div>
              </div>
            </section>
          </>
        )}

        <button
          type="submit"
          disabled={isSaving || readOnly}
          className="w-full min-h-[54px] px-6 py-3 bg-[#EA580C] hover:bg-[#C2410C] text-white text-base font-semibold rounded-2xl transition-colors disabled:opacity-55 active:scale-[0.99]"
        >
          {isSaving
            ? 'Saving to Google Sheets...'
            : editingEntry
              ? 'Save Changes'
              : entryKind === 'production'
                ? 'Add to Inventory Stock'
                : orderStatus === 'Delivered'
                  ? 'Submit Delivered Sale'
                  : 'Submit Pending Order'}
        </button>
      </form>
    </div>
  );
}
