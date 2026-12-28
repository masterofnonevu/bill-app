import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, ArrowRight, FileSpreadsheet, Plus, TrendingUp } from 'lucide-react';
import {
  ActiveTab,
  BusinessSettings,
  InventoryStatus,
  LedgerEntry,
  PeriodMode,
} from '../types';
import {
  buildSmartSuggestions,
  buildSummaries,
  currentMonthISO,
  currentYearISO,
  formatDateDisplay,
  formatINR,
  formatINRCompact,
  formatMonthDisplay,
  formatQty,
  todayISO,
} from '../lib/calculations';
import { downloadAccountingExcel } from '../lib/excelExport';

interface DashboardViewProps {
  entries: LedgerEntry[];
  inventoryStatus: InventoryStatus[];
  settings: BusinessSettings;
  onNavigate: (tab: ActiveTab) => void;
  readOnly: boolean;
}

export function DashboardView({
  entries,
  inventoryStatus,
  settings,
  onNavigate,
  readOnly,
}: DashboardViewProps) {
  const [periodMode, setPeriodMode] = useState<PeriodMode>('month');
  const [selectedDay, setSelectedDay] = useState(todayISO());
  const [selectedMonth, setSelectedMonth] = useState(currentMonthISO());
  const [selectedYear, setSelectedYear] = useState(currentYearISO());

  const availableYears = useMemo(() => {
    const set = new Set<string>([currentYearISO()]);
    entries.forEach((e) => set.add(e.year || e.date.slice(0, 4)));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [entries]);

  const filteredEntries = useMemo(() => {
    return entries.filter((e) => {
      if (periodMode === 'day') return e.date === selectedDay;
      if (periodMode === 'month') return (e.month || e.date.slice(0, 7)) === selectedMonth;
      return (e.year || e.date.slice(0, 4)) === selectedYear;
    });
  }, [entries, periodMode, selectedDay, selectedMonth, selectedYear]);

  const periodTotals = useMemo(() => {
    let orders = 0;
    let pendingOrders = 0;
    let prepared = 0;
    let delivered = 0;
    let gst = 0;
    let sales = 0;
    let received = 0;
    for (const e of filteredEntries) {
      prepared += e.preparedQty || 0;
      if (e.entryKind === 'order') {
        orders += e.orderQty || 0;
        if (e.orderStatus === 'Delivered') {
          delivered += e.deliveredQty || e.orderQty || 0;
          gst += (e.cgstAmount || 0) + (e.sgstAmount || 0) + (e.igstAmount || 0);
          sales += e.totalAmount || 0;
          received +=
            e.paymentStatus === 'Paid'
              ? e.totalAmount
              : Math.min(e.totalAmount, Math.max(0, e.amountReceived || 0));
        } else {
          pendingOrders += e.orderQty || 0;
        }
      }
    }
    return {
      orders,
      pendingOrders,
      prepared,
      delivered,
      gst,
      sales,
      received,
      due: Math.max(0, sales - received),
    };
  }, [filteredEntries]);

  const totalAvailableStock = useMemo(
    () => inventoryStatus.reduce((s, i) => s + i.availableStock, 0),
    [inventoryStatus]
  );

  const lowStockCount = useMemo(
    () => inventoryStatus.filter((i) => i.isLowStock).length,
    [inventoryStatus]
  );

  const summaries = useMemo(() => buildSummaries(entries, periodMode), [entries, periodMode]);

  const chartData = useMemo(() => {
    return summaries
      .slice(0, 12)
      .reverse()
      .map((s) => ({
        label:
          periodMode === 'day'
            ? s.period.slice(5)
            : periodMode === 'month'
              ? formatMonthDisplay(s.period).split(' ')[0]
              : s.period,
        fullLabel:
          periodMode === 'day'
            ? formatDateDisplay(s.period)
            : periodMode === 'month'
              ? formatMonthDisplay(s.period)
              : s.period,
        sales: s.totalSales,
      }));
  }, [summaries, periodMode]);

  // Dynamic product breakdown supporting custom products too!
  const productMix = useMemo(() => {
    const map = new Map<string, { sales: number; packs: number; stock: number }>();
    for (const e of filteredEntries) {
      if (e.entryKind === 'order' && e.orderStatus === 'Delivered') {
        const key = e.productType || 'Other';
        const prev = map.get(key) || { sales: 0, packs: 0, stock: 0 };
        prev.sales += e.totalAmount || 0;
        prev.packs += e.deliveredQty || e.orderQty || 0;
        map.set(key, prev);
      }
    }
    for (const inv of inventoryStatus) {
      const prev = map.get(inv.productType) || { sales: 0, packs: 0, stock: 0 };
      prev.stock += inv.availableStock;
      map.set(inv.productType, prev);
    }
    const list = Array.from(map.entries())
      .map(([type, data]) => ({ type, ...data }))
      .sort((a, b) => b.sales - a.sales)
      .slice(0, 6);
    const maxSales = Math.max(...list.map((t) => t.sales), 1);
    return list.map((t) => ({ ...t, pct: Math.round((t.sales / maxSales) * 100) }));
  }, [filteredEntries, inventoryStatus]);

  const suggestions = useMemo(
    () => buildSmartSuggestions(entries, inventoryStatus, settings),
    [entries, inventoryStatus, settings]
  );

  const periodHeading =
    periodMode === 'day'
      ? formatDateDisplay(selectedDay)
      : periodMode === 'month'
        ? formatMonthDisplay(selectedMonth)
        : `Year ${selectedYear}`;

  return (
    <div className="space-y-6">
      {/* Toolbar: Day / Month / Year + Excel Accounting Export */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F172A] tracking-tight">
            {settings.businessName || 'Shiv Agro Product'}
          </h1>
          <p className="mt-0.5 text-sm text-[#64748B]">
            {periodHeading} · Delivered sales &amp; inventory overview
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-1 bg-[#E2E8F0]/70 rounded-xl">
            {(['day', 'month', 'year'] as PeriodMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setPeriodMode(mode)}
                className={`min-h-[38px] px-3.5 text-xs font-semibold rounded-lg capitalize transition-colors whitespace-nowrap ${
                  periodMode === mode
                    ? 'bg-[#EA580C] text-white shadow-sm'
                    : 'text-[#334155] hover:text-[#0F172A]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          {periodMode === 'day' && (
            <input
              type="date"
              value={selectedDay}
              onChange={(e) => setSelectedDay(e.target.value)}
              aria-label="Select day"
              className="min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] bg-white text-xs font-medium tabular-nums"
            />
          )}
          {periodMode === 'month' && (
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              aria-label="Select month"
              className="min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] bg-white text-xs font-medium tabular-nums"
            />
          )}
          {periodMode === 'year' && (
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              aria-label="Select year"
              className="min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] bg-white text-xs font-medium tabular-nums"
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Dedicated Monthly & Yearly Excel Accounting Download Buttons */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-[#0F172A]">Accounting Excel Export</p>
          <p className="text-xs text-[#64748B]">
            Download separate Excel (.xlsx) reports with GST summary, delivered sales, and pending orders
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              downloadAccountingExcel({
                entries,
                mode: 'month',
                period: selectedMonth,
                businessName: settings.businessName,
              })
            }
            className="min-h-[42px] px-3.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-[#C2410C] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Month Excel ({formatMonthDisplay(selectedMonth)})
          </button>
          <button
            type="button"
            onClick={() =>
              downloadAccountingExcel({
                entries,
                mode: 'year',
                period: selectedYear,
                businessName: settings.businessName,
              })
            }
            className="min-h-[42px] px-3.5 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Year Excel ({selectedYear})
          </button>
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8 sm:p-12 text-center">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-orange-50 text-[#EA580C] flex items-center justify-center">
            <TrendingUp className="h-6 w-6" />
          </div>
          <h2 className="mt-4 font-display text-xl font-semibold text-[#0F172A]">
            Ready to track Shiv Agro Product
          </h2>
          <p className="mt-2 text-sm text-[#64748B] max-w-md mx-auto leading-relaxed">
            Start by adding Prepared Stock or your first Sales Order. Pending Orders, Delivered Sales, Accounting, and Day/Month/Year summaries sync directly to Google Sheets.
          </p>
          {!readOnly && (
            <button
              type="button"
              onClick={() => onNavigate('entry')}
              className="mt-6 inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-2.5 bg-[#EA580C] hover:bg-[#C2410C] text-white text-sm font-semibold rounded-xl"
            >
              <Plus className="h-4 w-4" />
              Add First Entry
            </button>
          )}
        </div>
      ) : (
        <>
          {/* 4-column KPI Strip */}
          <div className="bg-white border border-[#E2E8F0] rounded-2xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#E2E8F0]">
            <div className="p-4 sm:p-5 border-r border-[#E2E8F0] lg:border-r-0">
              <p className="text-xs font-medium text-[#64748B]">Delivered Sales</p>
              <p className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-[#0F172A] tabular-nums">
                {formatINRCompact(periodTotals.sales)}
              </p>
              <p className="mt-1 text-xs text-[#64748B] tabular-nums">
                GST {formatINR(periodTotals.gst)} · Due {formatINRCompact(periodTotals.due)}
              </p>
            </div>
            <div className="p-4 sm:p-5">
              <p className="text-xs font-medium text-[#64748B]">Pending Orders</p>
              <p className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-[#B45309] tabular-nums">
                {formatQty(periodTotals.pendingOrders)}
              </p>
              <p className="mt-1 text-xs text-[#64748B] tabular-nums">
                Out of {formatQty(periodTotals.orders)} ordered packs
              </p>
            </div>
            <div className="p-4 sm:p-5 border-r border-[#E2E8F0] lg:border-r-0">
              <p className="text-xs font-medium text-[#64748B]">Delivered / Prepared</p>
              <p className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-[#0F172A] tabular-nums">
                {formatQty(periodTotals.delivered)}{' '}
                <span className="text-[#94A3B8] font-normal">/</span>{' '}
                {formatQty(periodTotals.prepared)}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">Packs in {periodHeading}</p>
            </div>
            <div className="p-4 sm:p-5">
              <p className="text-xs font-medium text-[#64748B]">Available Inventory</p>
              <p className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-[#EA580C] tabular-nums">
                {formatQty(totalAvailableStock)}
              </p>
              <p
                className={`mt-1 text-xs tabular-nums ${
                  lowStockCount > 0 ? 'text-[#B91C1C] font-medium' : 'text-[#64748B]'
                }`}
              >
                {lowStockCount > 0
                  ? `${lowStockCount} pack ${lowStockCount === 1 ? 'size' : 'sizes'} low`
                  : 'Stock levels healthy'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 bg-white border border-[#E2E8F0] rounded-2xl p-5">
              <h2 className="text-base font-semibold text-[#0F172A]">
                Delivered Sales by {periodMode === 'day' ? 'Day' : periodMode === 'month' ? 'Month' : 'Year'}
              </h2>
              <p className="text-xs text-[#64748B] mb-4">
                Matches your Google Sheets {periodMode === 'day' ? 'Daily' : periodMode === 'month' ? 'Monthly' : 'Yearly'} Summary &amp; Accounting tabs
              </p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: '#64748B', fontSize: 12 }}
                      axisLine={{ stroke: '#E2E8F0' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#64748B', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => formatINRCompact(Number(v))}
                      width={64}
                    />
                    <Tooltip
                      formatter={(val: unknown) => [formatINR(Number(val)), 'Delivered Sales']}
                      labelFormatter={(_label, payload) => payload?.[0]?.payload?.fullLabel || ''}
                      contentStyle={{
                        borderRadius: '10px',
                        border: '1px solid #E2E8F0',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="sales" fill="#EA580C" radius={[6, 6, 0, 0]} maxBarSize={44} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-4 bg-white border border-[#E2E8F0] rounded-2xl p-5 flex flex-col justify-between">
              <div>
                <h2 className="text-base font-semibold text-[#0F172A]">Product Breakdown</h2>
                <p className="text-xs text-[#64748B] mt-0.5">{periodHeading}</p>
                <div className="mt-5 space-y-4">
                  {productMix.map((p, idx) => (
                    <div key={p.type}>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-sm font-semibold text-[#0F172A] truncate">
                          {p.type}
                        </span>
                        <span className="font-mono text-sm font-medium text-[#0F172A] tabular-nums">
                          {formatINRCompact(p.sales)}
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 w-full bg-[#F1F5F9] rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            idx === 0 ? 'bg-[#EA580C]' : idx === 1 ? 'bg-[#F97316]' : 'bg-[#64748B]'
                          }`}
                          style={{ width: `${p.sales > 0 ? Math.max(4, p.pct) : 0}%` }}
                        />
                      </div>
                      <p className="mt-1 text-xs text-[#64748B] tabular-nums">
                        {formatQty(p.packs)} delivered · {formatQty(p.stock)} in stock
                      </p>
                    </div>
                  ))}
                </div>
              </div>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => onNavigate('entry')}
                  className="mt-6 w-full min-h-[44px] px-4 bg-orange-50 hover:bg-orange-100 text-[#C2410C] text-sm font-semibold rounded-xl flex items-center justify-center gap-2"
                >
                  <Plus className="h-4 w-4" />
                  New Order / Stock
                </button>
              )}
            </div>
          </div>

          {suggestions.length > 0 && (
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
              <h2 className="text-base font-semibold text-[#0F172A]">Suggestions &amp; Alerts</h2>
              <div className="mt-3 divide-y divide-[#F1F5F9]">
                {suggestions.map((s) => (
                  <div
                    key={s.id}
                    className="py-3 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3">
                      <AlertCircle
                        className={`h-4 w-4 shrink-0 mt-0.5 ${
                          s.severity === 'danger'
                            ? 'text-[#B91C1C]'
                            : s.severity === 'warning'
                              ? 'text-[#B45309]'
                              : 'text-[#EA580C]'
                        }`}
                      />
                      <div>
                        <p className="text-sm font-medium text-[#0F172A]">{s.title}</p>
                        <p className="text-xs text-[#64748B] mt-0.5">{s.detail}</p>
                      </div>
                    </div>
                    {s.actionTab && s.actionLabel && (
                      <button
                        type="button"
                        onClick={() => onNavigate(s.actionTab!)}
                        className="self-start sm:self-center inline-flex items-center gap-1 min-h-[38px] px-3 text-xs font-semibold text-[#EA580C] hover:bg-orange-50 rounded-lg whitespace-nowrap shrink-0"
                      >
                        {s.actionLabel}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#0F172A]">
                {periodMode === 'day' ? 'Daily' : periodMode === 'month' ? 'Monthly' : 'Yearly'} Summary
              </h2>
              <span className="text-xs text-[#64748B] tabular-nums">{summaries.length} rows</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-[#FFF7ED] border-b border-[#FED7AA] text-left text-xs font-semibold text-[#0F172A]">
                    <th className="py-3 px-4 whitespace-nowrap">Period</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Pending</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Prepared</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Delivered</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">GST</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Total Sales</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Due</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {summaries.slice(0, 15).map((row) => (
                    <tr key={row.period} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 px-4 font-medium text-[#0F172A] whitespace-nowrap">
                        {periodMode === 'day'
                          ? formatDateDisplay(row.period)
                          : periodMode === 'month'
                            ? formatMonthDisplay(row.period)
                            : row.period}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#B45309]">
                        {formatQty(row.pendingOrdersQty)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#334155]">
                        {formatQty(row.preparedQty)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#334155]">
                        {formatQty(row.deliveredQty)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#64748B]">
                        {formatINR(row.gstCollected)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-[#0F172A]">
                        {formatINR(row.totalSales)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono tabular-nums ${
                          row.pendingDue > 0 ? 'text-[#B45309] font-medium' : 'text-[#64748B]'
                        }`}
                      >
                        {formatINR(row.pendingDue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
