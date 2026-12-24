import React, { useMemo, useState } from 'react';
import { Download, Plus } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { CashBookEntry, PaymentMethod } from '../../types/erp';
import { downloadCSV, formatPKR, formatShortDate, getTodayISO } from '../../utils/formatters';
import { Modal } from '../common/Modal';

const CATEGORIES: CashBookEntry['category'][] = [
  'Installment Collection',
  'Advance Payment',
  'Supplier Purchase',
  'Office Rent',
  'Staff Salary',
  'Utilities',
  'Marketing',
  'Charity / Sadaqah',
  'Other Income',
  'Other Expense',
];

export const AccountingView: React.FC = () => {
  const { data, permissions, addCashBookEntry } = useERP();
  const [dirFilter, setDirFilter] = useState<'all' | 'inflow' | 'outflow'>('all');
  const [showAdd, setShowAdd] = useState(false);

  const [date, setDate] = useState(getTodayISO());
  const [direction, setDirection] = useState<'inflow' | 'outflow'>('outflow');
  const [category, setCategory] = useState<CashBookEntry['category']>('Office Rent');
  const [account, setAccount] = useState<PaymentMethod>(PaymentMethod.Cash);
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');

  const summary = useMemo(() => {
    const inflow = data.cashBook.filter((e) => e.direction === 'inflow').reduce((s, e) => s + e.amount, 0);
    const outflow = data.cashBook.filter((e) => e.direction === 'outflow').reduce((s, e) => s + e.amount, 0);
    const byAccount: Record<PaymentMethod, number> = {
      [PaymentMethod.Cash]: 0,
      [PaymentMethod.BankTransfer]: 0,
      [PaymentMethod.JazzCash]: 0,
      [PaymentMethod.EasyPaisa]: 0,
    };
    for (const e of data.cashBook) {
      byAccount[e.account] += e.direction === 'inflow' ? e.amount : -e.amount;
    }
    return { inflow, outflow, net: inflow - outflow, byAccount };
  }, [data.cashBook]);

  const filtered = useMemo(
    () => data.cashBook.filter((e) => dirFilter === 'all' || e.direction === dirFilter),
    [data.cashBook, dirFilter]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amount);
    if (!Number.isFinite(numeric) || numeric <= 0 || !description.trim()) return;
    addCashBookEntry({
      date,
      direction,
      category,
      account,
      amount: numeric,
      description: description.trim(),
    });
    setAmount('');
    setDescription('');
    setShowAdd(false);
  };

  const handleExport = () => {
    downloadCSV(
      `irfan-cashbook-${getTodayISO()}.csv`,
      ['Entry No', 'Date', 'Direction', 'Category', 'Account', 'Amount (PKR)', 'Description', 'Recorded By'],
      data.cashBook.map((e) => [e.entryNo, e.date, e.direction, e.category, e.account, e.amount, e.description, e.recordedBy])
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-bold text-[#0A2A66]">
            Accounting, Cash Book &amp; Expense Ledger
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            All posted installment payments automatically append as Cash Book inflows
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            disabled={!permissions.canEditAccounting}
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0A2A66] text-white text-xs font-semibold hover:bg-[#071E4A] disabled:opacity-45 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Record Entry
          </button>
        </div>
      </div>

      {/* Balances Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Inflows</div>
          <div className="text-xl font-mono font-semibold tabular-nums text-[#0B7A3E] mt-1">
            {formatPKR(summary.inflow)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Outflows</div>
          <div className="text-xl font-mono font-semibold tabular-nums text-red-700 mt-1">
            {formatPKR(summary.outflow)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Net Cash Book Position</div>
          <div className="text-xl font-mono font-semibold tabular-nums text-[#0A2A66] mt-1">
            {formatPKR(summary.net)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 text-xs space-y-1">
          <div className="text-slate-500 mb-1">By Channel</div>
          {Object.entries(summary.byAccount).map(([acc, bal]) => (
            <div key={acc} className="flex justify-between">
              <span className="text-slate-600">{acc}</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">{formatPKR(bal)}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg w-fit">
        {(['all', 'inflow', 'outflow'] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setDirFilter(f)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer ${
              dirFilter === f ? 'bg-[#0A2A66] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {f === 'all' ? 'All Entries' : f}
          </button>
        ))}
      </div>

      {/* Ledger Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500 text-left">
                <th className="py-3 px-5 font-medium">Entry #</th>
                <th className="py-3 px-4 font-medium">Date</th>
                <th className="py-3 px-4 font-medium">Category</th>
                <th className="py-3 px-4 font-medium">Description</th>
                <th className="py-3 px-4 font-medium">Account</th>
                <th className="py-3 px-4 font-medium text-right">Inflow</th>
                <th className="py-3 px-5 font-medium text-right">Outflow</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((entry) => (
                <tr key={entry.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-5 font-mono text-xs font-semibold text-[#0A2A66] whitespace-nowrap">
                    {entry.entryNo}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                    {formatShortDate(entry.date)}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">{entry.category}</td>
                  <td className="py-3 px-4 text-xs text-slate-700 max-w-xs truncate">{entry.description}</td>
                  <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">{entry.account}</td>
                  <td className="py-3 px-4 font-mono tabular-nums text-xs font-semibold text-[#0B7A3E] text-right whitespace-nowrap">
                    {entry.direction === 'inflow' ? formatPKR(entry.amount) : '—'}
                  </td>
                  <td className="py-3 px-5 font-mono tabular-nums text-xs font-semibold text-red-700 text-right whitespace-nowrap">
                    {entry.direction === 'outflow' ? formatPKR(entry.amount) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Record Cash Book Entry" maxWidth="max-w-lg">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Type</span>
              <select
                value={direction}
                onChange={(e) => setDirection(e.target.value as 'inflow' | 'outflow')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="inflow">Income / Inflow</option>
                <option value="outflow">Expense / Outflow</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Date</span>
              <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg" />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CashBookEntry['category'])}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Account</span>
              <select
                value={account}
                onChange={(e) => setAccount(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {Object.values(PaymentMethod).map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Amount (PKR) *</span>
            <input type="number" min={1} required value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg" />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Description *</span>
            <textarea rows={2} required value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </label>
          <div className="flex justify-end gap-3 pt-2 border-t border-slate-200">
            <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-lg bg-[#0A2A66] text-white text-xs font-semibold cursor-pointer">
              Save Entry
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
