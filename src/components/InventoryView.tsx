import { useMemo, useState } from 'react';
import { Pencil, Plus, Save, X } from 'lucide-react';
import {
  GST_RATE_OPTIONS,
  InventoryItem,
  InventoryStatus,
  PACK_SIZE_PRESETS,
  PRODUCT_PRESETS,
} from '../types';
import { formatINR, formatQty, makeSku } from '../lib/calculations';

interface InventoryViewProps {
  inventory: InventoryItem[];
  inventoryStatus: InventoryStatus[];
  readOnly: boolean;
  isSaving: boolean;
  onSaveInventory: (nextInventory: InventoryItem[], actionSummary: string) => Promise<void>;
}

export function InventoryView({
  inventory,
  inventoryStatus,
  readOnly,
  isSaving,
  onSaveInventory,
}: InventoryViewProps) {
  const [filterType, setFilterType] = useState<string>('All');
  const [editingSku, setEditingSku] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  const [productChoice, setProductChoice] = useState<'Pasta' | 'Macaroni' | 'Custom'>('Pasta');
  const [customProductName, setCustomProductName] = useState('');
  const [packSize, setPackSize] = useState('500g');
  const [defaultRate, setDefaultRate] = useState(65);
  const [defaultGstRate, setDefaultGstRate] = useState(5);
  const [hsnCode, setHsnCode] = useState('1902');
  const [openingStock, setOpeningStock] = useState(0);
  const [reorderLevel, setReorderLevel] = useState(20);
  const [notes, setNotes] = useState('');

  const productTabs = useMemo(() => {
    const set = new Set<string>(['All', ...PRODUCT_PRESETS]);
    inventoryStatus.forEach((i) => set.add(i.productType));
    return Array.from(set);
  }, [inventoryStatus]);

  const filtered = inventoryStatus.filter(
    (item) => filterType === 'All' || item.productType === filterType
  );

  const openEdit = (item: InventoryStatus) => {
    setShowAddForm(false);
    setEditingSku(item.sku);
    const isPreset = PRODUCT_PRESETS.includes(item.productType);
    setProductChoice(isPreset ? (item.productType as 'Pasta' | 'Macaroni') : 'Custom');
    setCustomProductName(isPreset ? '' : item.productType);
    setPackSize(item.packSize);
    setDefaultRate(item.defaultRate);
    setDefaultGstRate(item.defaultGstRate);
    setHsnCode(item.hsnCode || '1902');
    setOpeningStock(item.openingStock);
    setReorderLevel(item.reorderLevel);
    setNotes(item.notes || '');
  };

  const openAdd = () => {
    setEditingSku(null);
    setShowAddForm(true);
    setProductChoice('Pasta');
    setCustomProductName('');
    setPackSize('200g');
    setDefaultRate(30);
    setDefaultGstRate(5);
    setHsnCode('1902');
    setOpeningStock(0);
    setReorderLevel(20);
    setNotes('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const productType =
      productChoice === 'Custom' ? customProductName.trim() : productChoice;
    const cleanPack = packSize.trim();
    if (!productType || !cleanPack) return;
    const sku = editingSku || makeSku(productType, cleanPack);
    const updatedItem: InventoryItem = {
      sku,
      productType,
      packSize: cleanPack,
      defaultRate: Math.max(0, defaultRate),
      defaultGstRate,
      hsnCode: hsnCode.trim() || '1902',
      openingStock: Math.max(0, Math.round(openingStock)),
      reorderLevel: Math.max(0, Math.round(reorderLevel)),
      notes: notes.trim(),
    };

    const exists = inventory.some((i) => i.sku === sku);
    const next = exists
      ? inventory.map((i) => (i.sku === sku ? updatedItem : i))
      : [...inventory, updatedItem];

    await onSaveInventory(next, `${exists ? 'Updated' : 'Added'} ${productType} ${cleanPack}`);
    setEditingSku(null);
    setShowAddForm(false);
  };

  const isEditing = showAddForm || editingSku !== null;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F172A] tracking-tight">
            Inventory Available
          </h1>
          <p className="text-sm text-[#64748B] mt-0.5">
            Opening Stock + Prepared − Delivered = Available Packs
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!readOnly && (
            <button
              type="button"
              onClick={openAdd}
              className="min-h-[44px] px-4 bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Add Product / Pack
            </button>
          )}
        </div>
      </div>

      {/* Product Filter Tabs (Orange Active) */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#E2E8F0]/70 rounded-xl w-fit">
        {productTabs.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setFilterType(t)}
            className={`min-h-[38px] px-3.5 text-xs font-semibold rounded-lg whitespace-nowrap ${
              filterType === t ? 'bg-[#EA580C] text-white shadow-sm' : 'text-[#334155]'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {isEditing && !readOnly && (
        <form
          onSubmit={handleSave}
          className="bg-white border border-[#EA580C]/40 rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#0F172A]">
              {editingSku ? 'Update Inventory Item' : 'Add Product / Pack Size'}
            </h2>
            <button
              type="button"
              onClick={() => {
                setEditingSku(null);
                setShowAddForm(false);
              }}
              aria-label="Cancel"
              className="min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center text-[#64748B] hover:bg-[#F1F5F9]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">Product</label>
              <select
                value={productChoice}
                disabled={Boolean(editingSku)}
                onChange={(e) => setProductChoice(e.target.value as 'Pasta' | 'Macaroni' | 'Custom')}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] text-sm bg-white disabled:bg-[#F8FAFC]"
              >
                <option value="Pasta">Pasta</option>
                <option value="Macaroni">Macaroni</option>
                <option value="Custom">Custom Product</option>
              </select>
            </div>
            {productChoice === 'Custom' && (
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  Custom Product Name
                </label>
                <input
                  type="text"
                  disabled={Boolean(editingSku)}
                  value={customProductName}
                  onChange={(e) => setCustomProductName(e.target.value)}
                  placeholder="e.g., Vermicelli"
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] text-sm disabled:bg-[#F8FAFC]"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">Pack Size</label>
              <input
                type="text"
                list="pack-size-suggestions"
                disabled={Boolean(editingSku)}
                value={packSize}
                onChange={(e) => setPackSize(e.target.value)}
                placeholder="e.g., 500g, 1 kg"
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] text-sm disabled:bg-[#F8FAFC]"
              />
              <datalist id="pack-size-suggestions">
                {PACK_SIZE_PRESETS.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">
                Opening Stock (packs)
              </label>
              <input
                type="number"
                min={0}
                inputMode="numeric"
                value={openingStock}
                onChange={(e) => setOpeningStock(Math.max(0, Number(e.target.value) || 0))}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] font-mono text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">
                Low Stock Alert At
              </label>
              <input
                type="number"
                min={0}
                inputMode="numeric"
                value={reorderLevel}
                onChange={(e) => setReorderLevel(Math.max(0, Number(e.target.value) || 0))}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] font-mono text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">
                Default Rate / pack (₹)
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                inputMode="decimal"
                value={defaultRate}
                onChange={(e) => setDefaultRate(Math.max(0, Number(e.target.value) || 0))}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] font-mono text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">Default GST %</label>
              <select
                value={defaultGstRate}
                onChange={(e) => setDefaultGstRate(Number(e.target.value))}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] text-sm bg-white"
              >
                {GST_RATE_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}% GST
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">HSN Code</label>
              <input
                type="text"
                value={hsnCode}
                onChange={(e) => setHsnCode(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#CBD5E1] font-mono text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => {
                setEditingSku(null);
                setShowAddForm(false);
              }}
              className="min-h-[42px] px-4 rounded-xl border border-[#CBD5E1] text-xs font-semibold text-[#334155]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="min-h-[42px] px-5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {isSaving ? 'Saving...' : 'Save to Sheet'}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((item) => (
          <div
            key={`${item.productType}-${item.packSize}`}
            className="bg-white border border-[#E2E8F0] rounded-2xl p-5 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-base font-semibold text-[#0F172A]">
                    {item.productType} · {item.packSize}
                  </p>
                  <p className="text-xs text-[#64748B] font-mono mt-0.5 tabular-nums">
                    {formatINR(item.defaultRate)} / pack · {item.defaultGstRate}% GST
                  </p>
                </div>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    aria-label={`Edit ${item.productType} ${item.packSize}`}
                    className="min-h-[38px] min-w-[38px] -mr-1.5 -mt-1.5 rounded-lg flex items-center justify-center text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="mt-4 flex items-baseline justify-between">
                <span className="text-xs font-medium text-[#64748B]">Available Stock</span>
                <span
                  className={`font-mono text-2xl font-bold tabular-nums ${
                    item.availableStock < 0
                      ? 'text-[#B91C1C]'
                      : item.isLowStock
                        ? 'text-[#B45309]'
                        : 'text-[#EA580C]'
                  }`}
                >
                  {formatQty(item.availableStock)}
                </span>
              </div>
              {item.totalPendingOrders > 0 && (
                <p className="mt-1 text-right text-[11px] font-medium text-[#B45309]">
                  {formatQty(item.totalPendingOrders)} packs reserved in Pending Orders
                </p>
              )}
              {item.isLowStock && (
                <p className="mt-0.5 text-right text-[11px] font-medium text-[#B91C1C]">
                  Low stock (alert at {item.reorderLevel})
                </p>
              )}
            </div>

            <div className="mt-4 pt-3 border-t border-[#F1F5F9] grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
              <div>
                <span className="block font-sans text-[11px] text-[#64748B]">Opening</span>
                <strong className="text-[#0F172A]">{formatQty(item.openingStock)}</strong>
              </div>
              <div>
                <span className="block font-sans text-[11px] text-[#64748B]">Prepared</span>
                <strong className="text-[#0F172A]">{formatQty(item.totalPrepared)}</strong>
              </div>
              <div>
                <span className="block font-sans text-[11px] text-[#64748B]">Delivered</span>
                <strong className="text-[#0F172A]">{formatQty(item.totalDelivered)}</strong>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
