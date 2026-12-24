import React, { useMemo, useState } from 'react';
import { Minus, PackagePlus, Plus, Search } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { Product } from '../../types/erp';
import { formatPKR } from '../../utils/formatters';
import { Modal } from '../common/Modal';
import { StatusText } from '../common/StatusText';

const CATEGORIES: Product['category'][] = [
  'Motorcycles',
  'Solar Systems',
  'Home Appliances',
  'Mobile Phones',
  'Machinery',
  'Other',
];

export const ProductsView: React.FC = () => {
  const { data, permissions, addProduct, adjustStock } = useERP();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | Product['category']>('All');
  const [showAddModal, setShowAddModal] = useState(false);

  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<Product['category']>('Motorcycles');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [serialOrImei, setSerialOrImei] = useState('');
  const [supplier, setSupplier] = useState('');
  const [stockQty, setStockQty] = useState('1');
  const [reorderLevel, setReorderLevel] = useState('2');
  const [unitCostManual, setUnitCostManual] = useState('');
  const [cashPriceManual, setCashPriceManual] = useState('');
  const [description, setDescription] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.products.filter((p) => {
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.supplier.toLowerCase().includes(q)
      );
    });
  }, [data.products, search, categoryFilter]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !sku.trim()) return;
    addProduct({
      sku: sku.trim().toUpperCase(),
      name: name.trim(),
      category,
      brand: brand.trim() || 'Standard',
      model: model.trim() || '—',
      serialOrImei: serialOrImei.trim() || undefined,
      supplier: supplier.trim() || 'Local Supplier',
      stockQty: Math.max(0, Number(stockQty) || 0),
      reorderLevel: Math.max(0, Number(reorderLevel) || 0),
      unitCostManual: Math.max(0, Number(unitCostManual) || 0),
      cashPriceManual: Math.max(0, Number(cashPriceManual) || 0),
      description: description.trim(),
    });
    setSku('');
    setName('');
    setBrand('');
    setModel('');
    setSerialOrImei('');
    setSupplier('');
    setStockQty('1');
    setReorderLevel('2');
    setUnitCostManual('');
    setCashPriceManual('');
    setDescription('');
    setShowAddModal(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-bold text-[#0A2A66]">
            Products &amp; Inventory Catalog
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {data.products.length} catalog items · Manual purchase cost &amp; cash reference prices (no installment calculator)
          </p>
        </div>
        <button
          type="button"
          disabled={!permissions.canEditInventory}
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#0A2A66] text-white text-xs font-semibold hover:bg-[#071E4A] disabled:opacity-45 cursor-pointer whitespace-nowrap"
        >
          <PackagePlus className="w-4 h-4" />
          Add Product
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search SKU, product name, brand, or supplier..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {(['All', ...CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                categoryFilter === cat ? 'bg-white text-[#0A2A66] shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Inventory Grid Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No products match your filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500 text-left">
                  <th className="py-3 px-5 font-medium">Product</th>
                  <th className="py-3 px-4 font-medium">Category / Supplier</th>
                  <th className="py-3 px-4 font-medium text-right">Purchase Cost</th>
                  <th className="py-3 px-4 font-medium text-right">Cash Ref. Price</th>
                  <th className="py-3 px-4 font-medium text-center">Stock</th>
                  <th className="py-3 px-4 font-medium">Availability</th>
                  <th className="py-3 px-5 font-medium text-right">Adjust</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-5">
                      <div className="font-semibold text-slate-900">{p.name}</div>
                      <div className="text-xs font-mono text-slate-500">
                        {p.sku} · {p.brand} {p.model}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-xs font-medium text-slate-800">{p.category}</div>
                      <div className="text-xs text-slate-500">{p.supplier}</div>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-700 text-right whitespace-nowrap">
                      {formatPKR(p.unitCostManual)}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs font-semibold text-[#0A2A66] text-right whitespace-nowrap">
                      {formatPKR(p.cashPriceManual)}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-sm font-semibold text-slate-900 text-center">
                      {p.stockQty}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText
                        label={p.status}
                        tone={p.status === 'In Stock' ? 'emerald' : p.status === 'Low Stock' ? 'amber' : 'crimson'}
                      />
                    </td>
                    <td className="py-3 px-5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={!permissions.canEditInventory || p.stockQty <= 0}
                          onClick={() => adjustStock(p.id, -1, 'Manual dispatch / adjustment')}
                          aria-label={`Decrease stock for ${p.name}`}
                          className="p-1.5 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={!permissions.canEditInventory}
                          onClick={() => adjustStock(p.id, 1, 'Manual stock intake')}
                          aria-label={`Increase stock for ${p.name}`}
                          className="p-1.5 rounded-md border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={showAddModal}
        onClose={() => setShowAddModal(false)}
        title="Add Inventory Product"
        subtitle="Enter cost and cash reference prices manually."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">SKU Code *</span>
              <input
                type="text"
                required
                placeholder="MOTO-CD70-26"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as Product['category'])}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 sm:col-span-2">
              <span className="text-xs font-medium text-slate-700">Product Name *</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Brand</span>
              <input type="text" value={brand} onChange={(e) => setBrand(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Model</span>
              <input type="text" value={model} onChange={(e) => setModel(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Supplier</span>
              <input type="text" value={supplier} onChange={(e) => setSupplier(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Serial / IMEI / Engine #</span>
              <input type="text" value={serialOrImei} onChange={(e) => setSerialOrImei(e.target.value)} className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg" />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Manual Purchase Cost (PKR)</span>
              <input
                type="number"
                min={0}
                required
                value={unitCostManual}
                onChange={(e) => setUnitCostManual(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Manual Cash Reference Price (PKR)</span>
              <input
                type="number"
                min={0}
                required
                value={cashPriceManual}
                onChange={(e) => setCashPriceManual(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Opening Stock Qty</span>
              <input
                type="number"
                min={0}
                value={stockQty}
                onChange={(e) => setStockQty(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Reorder Threshold</span>
              <input
                type="number"
                min={0}
                value={reorderLevel}
                onChange={(e) => setReorderLevel(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Description</span>
            <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </label>
          <div className="flex justify-end gap-3 pt-2 border-t border-slate-200">
            <button type="button" onClick={() => setShowAddModal(false)} className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-lg bg-[#0A2A66] text-white text-xs font-semibold hover:bg-[#071E4A] cursor-pointer">
              Save Product
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
