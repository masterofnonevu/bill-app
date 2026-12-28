import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileDown,
  MessageCircle,
  Pencil,
  Search,
  Trash2,
  Truck,
} from 'lucide-react';
import { BusinessSettings, InventoryStatus, LedgerEntry } from '../types';
import {
  buildInvoiceWhatsAppUrl,
  formatDateDisplay,
  formatINR,
  formatQty,
} from '../lib/calculations';

type ViewFilter = 'pending' | 'delivered' | 'production' | 'all';

interface EntriesListViewProps {
  entries: LedgerEntry[];
  inventoryStatus: InventoryStatus[];
  settings: BusinessSettings;
  sheetUrl?: string;
  readOnly: boolean;
  onEdit: (entry: LedgerEntry) => void;
  onDelete: (entry: LedgerEntry) => void;
  onMoveToDelivered: (entry: LedgerEntry) => void;
  onMarkPaid: (entry: LedgerEntry) => void;
  onDownloadInvoice: (entry: LedgerEntry) => void;
}

export function EntriesListView({
  entries,
  inventoryStatus,
  settings,
  sheetUrl,
  readOnly,
  onEdit,
  onDelete,
  onMoveToDelivered,
  onMarkPaid,
  onDownloadInvoice,
}: EntriesListViewProps) {
  const [viewFilter, setViewFilter] = useState<ViewFilter>('pending');
  const [search, setSearch] = useState('');

  const counts = useMemo(
    () => ({
      pending: entries.filter((e) => e.entryKind === 'order' && e.orderStatus === 'Pending').length,
      delivered: entries.filter((e) => e.entryKind === 'order' && e.orderStatus === 'Delivered')
        .length,
      production: entries.filter((e) => e.entryKind === 'production').length,
      all: entries.length,
    }),
    [entries]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (viewFilter === 'pending' && !(e.entryKind === 'order' && e.orderStatus === 'Pending'))
        return false;
      if (viewFilter === 'delivered' && !(e.entryKind === 'order' && e.orderStatus === 'Delivered'))
        return false;
      if (viewFilter === 'production' && e.entryKind !== 'production') return false;
      if (!q) return true;
      return (
        e.customerName.toLowerCase().includes(q) ||
        e.customerPhone.toLowerCase().includes(q) ||
        e.customerAddress.toLowerCase().includes(q) ||
        e.productType.toLowerCase().includes(q) ||
        e.packSize.toLowerCase().includes(q) ||
        e.invoiceNo.toLowerCase().includes(q) ||
        e.date.includes(q)
      );
    });
  }, [entries, viewFilter, search]);

  const getStockFor = (entry: LedgerEntry) => {
    return (
      inventoryStatus.find(
        (i) =>
          i.productType.toLowerCase() === entry.productType.toLowerCase() &&
          i.packSize.toLowerCase() === entry.packSize.toLowerCase()
      )?.availableStock ?? 0
    );
  };

  const getWaUrl = (e: LedgerEntry) =>
    buildInvoiceWhatsAppUrl({
      businessName: settings.businessName || 'Shiv Agro Product',
      invoiceNo: e.invoiceNo || 'ORDER',
      invoiceDate: e.date,
      customerName: e.customerName || 'Customer',
      customerPhone: e.customerPhone,
      customerAddress: e.customerAddress,
      items: [
        {
          productType: e.productType,
          packSize: e.packSize,
          qty: e.orderStatus === 'Delivered' ? e.deliveredQty || e.orderQty : e.orderQty,
          unitPrice: e.unitPrice,
          totalAmount: e.taxableAmount + e.cgstAmount + e.sgstAmount + e.igstAmount,
        },
      ],
      additionalChargeLabel: e.additionalChargeLabel,
      additionalCharges: e.additionalCharges,
      grandTotal: e.totalAmount,
      paymentStatus: e.paymentStatus,
    });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F172A] tracking-tight">
            Orders, Delivered &amp; Stock
          </h1>
          <p className="text-sm text-[#64748B] mt-0.5">
            Pending orders, delivered sales, and prepared stock kept separate
          </p>
        </div>
        {sheetUrl && (
          <a
            href={sheetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="self-start sm:self-center min-h-[42px] px-3.5 rounded-xl bg-white border border-[#E2E8F0] hover:border-[#EA580C] text-xs font-semibold text-[#0F172A] inline-flex items-center gap-1.5"
          >
            <ExternalLink className="h-3.5 w-3.5 text-[#EA580C]" />
            Open Google Sheet
          </a>
        )}
      </div>

      {/* Orange Separated Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1.5 bg-[#E2E8F0]/70 rounded-2xl">
        {(
          [
            { id: 'pending', label: `Pending (${counts.pending})` },
            { id: 'delivered', label: `Delivered (${counts.delivered})` },
            { id: 'production', label: `Prepared (${counts.production})` },
            { id: 'all', label: `All (${counts.all})` },
          ] as Array<{ id: ViewFilter; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setViewFilter(tab.id)}
            className={`min-h-[42px] px-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
              viewFilter === tab.id
                ? 'bg-[#EA580C] text-white shadow-sm'
                : 'text-[#334155] hover:text-[#0F172A]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="relative">
        <Search className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search customer, phone, invoice no, product, or date..."
          className="w-full min-h-[46px] pl-10 pr-4 rounded-xl border border-[#CBD5E1] bg-white text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#EA580C]/20 focus:border-[#EA580C]"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-10 text-center text-sm text-[#64748B]">
          No {viewFilter === 'all' ? 'entries' : `${viewFilter} records`} found.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((e) => {
            const isProd = e.entryKind === 'production';
            const isPending = !isProd && e.orderStatus === 'Pending';
            const avail = isPending ? getStockFor(e) : 0;
            const canDeliver = avail >= e.orderQty;

            return (
              <div
                key={e.id}
                className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-5 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <p className="text-sm font-semibold text-[#0F172A]">
                        {e.productType} · {e.packSize}
                      </p>
                      <span
                        className={`text-xs font-semibold ${
                          isProd
                            ? 'text-[#0F172A]'
                            : isPending
                              ? 'text-[#B45309]'
                              : 'text-[#15803D]'
                        }`}
                      >
                        {isProd ? 'Prepared Stock' : isPending ? 'Pending Order' : 'Delivered'}
                      </span>
                    </div>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      {formatDateDisplay(e.date)}
                      {!isProd && ` · ${e.customerName || 'Walk-in'}`}
                      {e.invoiceNo && !isProd ? ` · ${e.invoiceNo}` : ''}
                    </p>
                    {!isProd && (e.customerAddress || e.customerPhone) && (
                      <p className="text-xs text-[#475569] mt-0.5">
                        {e.customerAddress && `${e.customerAddress}`}
                        {e.customerAddress && e.customerPhone ? ' · ' : ''}
                        {e.customerPhone && `Ph: ${e.customerPhone}`}
                      </p>
                    )}
                  </div>

                  <div className="sm:text-right shrink-0">
                    {isProd ? (
                      <p className="font-mono text-base font-bold text-[#EA580C] tabular-nums">
                        +{formatQty(e.preparedQty)} packs
                      </p>
                    ) : (
                      <>
                        <p className="font-mono text-base font-bold text-[#0F172A] tabular-nums">
                          {formatINR(e.totalAmount)}
                        </p>
                        <p className="text-[11px] font-mono text-[#64748B] tabular-nums">
                          Qty: {formatQty(e.orderStatus === 'Delivered' ? e.deliveredQty || e.orderQty : e.orderQty)}
                          {e.additionalCharges > 0
                            ? ` · +${formatINR(e.additionalCharges)} extra`
                            : ''}
                          {' · '}
                          <span
                            className={
                              e.paymentStatus === 'Paid'
                                ? 'text-[#15803D] font-semibold'
                                : e.paymentStatus === 'Partial'
                                  ? 'text-[#B45309] font-semibold'
                                  : 'text-[#B91C1C] font-semibold'
                            }
                          >
                            {e.paymentStatus}
                          </span>
                        </p>
                      </>
                    )}
                  </div>
                </div>

                {/* Live stock check hint for Pending Orders */}
                {isPending && (
                  <p
                    className={`text-xs font-medium ${
                      canDeliver ? 'text-[#15803D]' : 'text-[#B45309]'
                    }`}
                  >
                    {canDeliver
                      ? `Stock available (${formatQty(avail)} packs in stock) — ready to deliver.`
                      : `Short stock (${formatQty(avail)} available, need ${formatQty(e.orderQty)}) — keep Pending until prepared.`}
                  </p>
                )}

                {/* Action buttons */}
                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#F1F5F9]">
                  {isPending && !readOnly && (
                    <button
                      type="button"
                      onClick={() => onMoveToDelivered(e)}
                      className="min-h-[42px] px-4 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Truck className="h-4 w-4" />
                      Move to Delivered
                    </button>
                  )}

                  {!isProd && !isPending && e.paymentStatus !== 'Paid' && !readOnly && (
                    <button
                      type="button"
                      onClick={() => onMarkPaid(e)}
                      className="min-h-[42px] px-3.5 rounded-xl bg-emerald-50 text-[#15803D] hover:bg-emerald-100 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Mark Paid
                    </button>
                  )}

                  {!isProd && (
                    <>
                      <button
                        type="button"
                        onClick={() => onDownloadInvoice(e)}
                        className="min-h-[42px] px-3.5 rounded-xl bg-orange-50 text-[#C2410C] hover:bg-orange-100 text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <FileDown className="h-4 w-4" />
                        PDF
                      </button>
                      <a
                        href={getWaUrl(e)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[42px] px-3.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#15803D] text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <MessageCircle className="h-4 w-4" />
                        WhatsApp
                      </a>
                    </>
                  )}

                  {!readOnly && (
                    <div className="ml-auto flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onEdit(e)}
                        aria-label="Edit"
                        className="min-h-[42px] min-w-[42px] rounded-xl border border-[#E2E8F0] text-[#334155] hover:bg-[#F8FAFC] flex items-center justify-center"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(e)}
                        aria-label="Delete"
                        className="min-h-[42px] min-w-[42px] rounded-xl border border-[#E2E8F0] text-[#B91C1C] hover:bg-red-50 flex items-center justify-center"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
