import React, { useMemo, useState } from 'react';
import { Plus, RotateCcw, Trash2, Wallet } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import {
  InstallmentRow,
  InstallmentStatus,
  PaymentMethod,
} from '../../types/erp';
import { formatPKR, formatShortDate, generateId, getTodayISO } from '../../utils/formatters';
import { Modal } from '../common/Modal';
import { StatusText } from '../common/StatusText';

export const InstallmentsView: React.FC = () => {
  const { data, permissions, recordPayment, reversePayment, updateAgreementSchedule, notify } = useERP();
  const [selectedAgreementId, setSelectedAgreementId] = useState<string>(data.agreements[0]?.id || '');
  const [statusFilter, setStatusFilter] = useState<'All' | InstallmentStatus>('All');

  // Record Payment Modal
  const [payRow, setPayRow] = useState<InstallmentRow | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>(PaymentMethod.Cash);
  const [payRef, setPayRef] = useState('');
  const [payDate, setPayDate] = useState(getTodayISO());
  const [payNotes, setPayNotes] = useState('');

  // Manual Schedule Add Row Modal
  const [showAddRowModal, setShowAddRowModal] = useState(false);
  const [newInstNo, setNewInstNo] = useState('');
  const [newDueDate, setNewDueDate] = useState(getTodayISO());
  const [newAmountDue, setNewAmountDue] = useState('');

  // Reversal Modal
  const [reverseTxId, setReverseTxId] = useState<string | null>(null);
  const [reverseReason, setReverseReason] = useState('');

  const selectedAgreement = useMemo(
    () => data.agreements.find((a) => a.id === selectedAgreementId) || data.agreements[0] || null,
    [data.agreements, selectedAgreementId]
  );

  const visibleSchedule = useMemo(() => {
    if (!selectedAgreement) return [];
    return selectedAgreement.schedule.filter((row) => statusFilter === 'All' || row.status === statusFilter);
  }, [selectedAgreement, statusFilter]);

  const agreementPayments = useMemo(() => {
    if (!selectedAgreement) return [];
    return data.payments.filter((p) => p.agreementId === selectedAgreement.id);
  }, [data.payments, selectedAgreement]);

  const handleOpenPay = (row: InstallmentRow) => {
    setPayRow(row);
    setPayAmount('');
    setPayMethod(PaymentMethod.Cash);
    setPayRef('');
    setPayDate(getTodayISO());
    setPayNotes('');
  };

  const handlePostPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAgreement || !payRow) return;
    const numeric = Number(payAmount);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      notify('error', 'Please manually enter a valid payment amount greater than 0.');
      return;
    }
    recordPayment({
      agreementId: selectedAgreement.id,
      installmentId: payRow.id,
      amount: numeric,
      method: payMethod,
      referenceNo: payRef,
      paymentDate: payDate,
      notes: payNotes,
    });
    setPayRow(null);
  };

  const handleAddManualRow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAgreement) return;
    const num = Number(newInstNo);
    const amt = Number(newAmountDue);
    if (!num || !amt || !newDueDate) return;
    const row: InstallmentRow = {
      id: generateId('INS'),
      installmentNo: num,
      dueDate: newDueDate,
      amountDueManual: amt,
      amountPaid: 0,
      status: InstallmentStatus.Upcoming,
    };
    const nextSchedule = [...selectedAgreement.schedule, row].sort((a, b) => a.installmentNo - b.installmentNo);
    updateAgreementSchedule(selectedAgreement.id, nextSchedule);
    setNewInstNo('');
    setNewAmountDue('');
    setShowAddRowModal(false);
  };

  const handleRemoveUnpaidRow = (row: InstallmentRow) => {
    if (!selectedAgreement || row.amountPaid > 0) return;
    const next = selectedAgreement.schedule.filter((r) => r.id !== row.id);
    updateAgreementSchedule(selectedAgreement.id, next);
  };

  const handleConfirmReversal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reverseTxId || !reverseReason.trim()) return;
    const res = reversePayment(reverseTxId, reverseReason.trim());
    if (!res.ok) {
      notify('error', res.error || 'Could not reverse transaction.');
      return;
    }
    setReverseTxId(null);
    setReverseReason('');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-bold text-[#0A2A66]">
            Installment Schedules &amp; Payment Collection
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Build schedules manually (no auto-generator) · Posted payments are immutable; corrections use reversal entries
          </p>
        </div>
        {selectedAgreement && permissions.canCreateAgreement && (
          <button
            type="button"
            onClick={() => {
              setNewInstNo(String(selectedAgreement.schedule.length + 1));
              setShowAddRowModal(true);
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#0A2A66] text-white text-xs font-semibold hover:bg-[#071E4A] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Manual Row
          </button>
        )}
      </div>

      {/* Agreement Selector + Status Filter */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-3">
        <label className="flex items-center gap-2 flex-1 max-w-lg text-xs font-medium text-slate-600">
          <span className="whitespace-nowrap">Agreement:</span>
          <select
            value={selectedAgreement?.id || ''}
            onChange={(e) => setSelectedAgreementId(e.target.value)}
            className="flex-1 text-sm font-medium text-[#0A2A66] border border-slate-200 rounded-lg px-3 py-2 bg-slate-50"
          >
            {data.agreements.map((a) => (
              <option key={a.id} value={a.id}>
                {a.agreementNo} — {a.customerName} ({a.mode})
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {(['All', InstallmentStatus.Overdue, InstallmentStatus.DueToday, InstallmentStatus.Upcoming, InstallmentStatus.Paid, InstallmentStatus.Partial] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === st ? 'bg-white text-[#0A2A66] shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {selectedAgreement && (
        <>
          {/* Summary Line (Unboxed figures from manual agreement) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 bg-white border border-slate-200 rounded-xl p-4 text-xs">
            <div>
              <div className="text-slate-500">Customer / Product</div>
              <div className="font-semibold text-slate-900 mt-0.5 truncate">{selectedAgreement.customerName}</div>
              <div className="text-slate-500 truncate">{selectedAgreement.productName}</div>
            </div>
            <div>
              <div className="text-slate-500">Agreed Manual Price</div>
              <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5 text-sm">
                {formatPKR(selectedAgreement.agreedPriceManual)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Manual Remaining Balance</div>
              <div className="font-mono tabular-nums font-semibold text-[#0A2A66] mt-0.5 text-sm">
                {formatPKR(selectedAgreement.remainingBalanceManual)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Approved Monthly Installment</div>
              <div className="font-mono tabular-nums font-semibold text-[#0B7A3E] mt-0.5 text-sm">
                {formatPKR(selectedAgreement.monthlyInstallmentManual)}
              </div>
            </div>
          </div>

          {/* Schedule Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-display font-bold text-[#0A2A66]">Manual Installment Schedule</h2>
              <span className="text-xs text-slate-500">{selectedAgreement.schedule.length} scheduled rows</span>
            </div>
            {visibleSchedule.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No installment rows recorded for this filter. Use &ldquo;Add Manual Row&rdquo; to enter due dates and amounts individually.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/60 text-xs text-slate-500 text-left">
                      <th className="py-2.5 px-5 font-medium">#</th>
                      <th className="py-2.5 px-4 font-medium">Due Date</th>
                      <th className="py-2.5 px-4 font-medium text-right">Due (Manual)</th>
                      <th className="py-2.5 px-4 font-medium text-right">Paid</th>
                      <th className="py-2.5 px-4 font-medium">Status</th>
                      <th className="py-2.5 px-4 font-medium">Receipt Ref</th>
                      <th className="py-2.5 px-5 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleSchedule.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-5 font-mono text-xs font-semibold text-slate-700">#{row.installmentNo}</td>
                        <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                          {formatShortDate(row.dueDate)}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-xs font-semibold text-slate-900 text-right whitespace-nowrap">
                          {formatPKR(row.amountDueManual)}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-xs text-[#0B7A3E] text-right whitespace-nowrap">
                          {formatPKR(row.amountPaid)}
                        </td>
                        <td className="py-3 px-4">
                          <StatusText
                            label={row.status}
                            tone={
                              row.status === InstallmentStatus.Paid
                                ? 'emerald'
                                : row.status === InstallmentStatus.Overdue
                                ? 'crimson'
                                : row.status === InstallmentStatus.DueToday || row.status === InstallmentStatus.Partial
                                ? 'amber'
                                : 'royal'
                            }
                          />
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-500 whitespace-nowrap">
                          {row.lastReceiptId || '—'}
                        </td>
                        <td className="py-3 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            {row.status !== InstallmentStatus.Paid && permissions.canRecordPayment && (
                              <button
                                type="button"
                                onClick={() => handleOpenPay(row)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0B7A3E] text-white text-xs font-semibold hover:bg-[#085E2F] cursor-pointer"
                              >
                                <Wallet className="w-3.5 h-3.5" />
                                Collect
                              </button>
                            )}
                            {row.amountPaid === 0 && permissions.canCreateAgreement && (
                              <button
                                type="button"
                                onClick={() => handleRemoveUnpaidRow(row)}
                                aria-label="Delete unpaid schedule row"
                                className="p-1.5 rounded-md border border-slate-200 text-slate-500 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Immutable Payment History for This Agreement */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h2 className="text-sm font-display font-bold text-[#0A2A66]">
                Immutable Payment Transaction History
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Posted receipts cannot be edited or deleted. Corrections require a documented reversal entry.
              </p>
            </div>
            {agreementPayments.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">No payments posted yet for this agreement.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/60 text-xs text-slate-500 text-left">
                      <th className="py-2.5 px-5 font-medium">Receipt #</th>
                      <th className="py-2.5 px-4 font-medium">Date</th>
                      <th className="py-2.5 px-4 font-medium">Inst.</th>
                      <th className="py-2.5 px-4 font-medium">Method / Ref</th>
                      <th className="py-2.5 px-4 font-medium">Collected By</th>
                      <th className="py-2.5 px-4 font-medium text-right">Amount</th>
                      <th className="py-2.5 px-5 font-medium text-right">Reversal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {agreementPayments.map((tx) => {
                      const alreadyReversed = data.payments.some((p) => p.reversesTransactionId === tx.id);
                      return (
                        <tr key={tx.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-5 font-mono text-xs font-semibold text-[#0A2A66] whitespace-nowrap">
                            {tx.receiptNo}
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                            {formatShortDate(tx.paymentDate)}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-slate-600">#{tx.installmentNo}</td>
                          <td className="py-3 px-4 text-xs text-slate-700">
                            {tx.method} · <span className="font-mono text-slate-500">{tx.referenceNo}</span>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">{tx.collectedBy}</td>
                          <td
                            className={`py-3 px-4 font-mono tabular-nums text-xs font-semibold text-right whitespace-nowrap ${
                              tx.type === 'reversal' ? 'text-red-700' : 'text-[#0B7A3E]'
                            }`}
                          >
                            {tx.type === 'reversal' ? `-${formatPKR(Math.abs(tx.amount))}` : formatPKR(tx.amount)}
                          </td>
                          <td className="py-3 px-5 text-right whitespace-nowrap">
                            {tx.type === 'reversal' ? (
                              <span className="text-xs text-red-700 font-medium">Reversal Entry</span>
                            ) : alreadyReversed ? (
                              <span className="text-xs text-slate-400">Reversed</span>
                            ) : permissions.canReversePayment ? (
                              <button
                                type="button"
                                onClick={() => setReverseTxId(tx.id)}
                                className="inline-flex items-center gap-1 text-xs text-red-700 hover:underline cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                Reverse
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">Locked</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* Collect Payment Modal */}
      <Modal
        open={Boolean(payRow)}
        onClose={() => setPayRow(null)}
        title={`Record Payment — Installment #${payRow?.installmentNo || ''}`}
        subtitle={`${selectedAgreement?.agreementNo || ''} · Enter received amount manually`}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handlePostPayment} className="space-y-4">
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs flex justify-between">
            <span className="text-slate-600">Scheduled Due Amount (Manual):</span>
            <span className="font-mono font-semibold text-slate-900">
              {formatPKR(payRow?.amountDueManual || 0)}
            </span>
          </div>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Amount Received Manually (PKR) *</span>
            <input
              type="number"
              required
              min={1}
              placeholder="Type exact amount received"
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Payment Method</span>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {Object.values(PaymentMethod).map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Payment Date</span>
              <input
                type="date"
                required
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Reference / Trx ID</span>
            <input
              type="text"
              placeholder="e.g. JC-8849201 or COUNTER"
              value={payRef}
              onChange={(e) => setPayRef(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Notes</span>
            <textarea
              rows={2}
              value={payNotes}
              onChange={(e) => setPayNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </label>
          <div className="flex justify-end gap-3 pt-2 border-t border-slate-200">
            <button type="button" onClick={() => setPayRow(null)} className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-lg bg-[#0B7A3E] text-white text-xs font-semibold hover:bg-[#085E2F] cursor-pointer">
              Post Immutable Receipt
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Manual Schedule Row Modal */}
      <Modal
        open={showAddRowModal}
        onClose={() => setShowAddRowModal(false)}
        title="Add Manual Installment Row"
        subtitle="No auto-generator is used. Enter exact installment number, due date, and PKR amount."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleAddManualRow} className="space-y-4">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Installment Number *</span>
            <input type="number" min={1} required value={newInstNo} onChange={(e) => setNewInstNo(e.target.value)} className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg" />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Due Date *</span>
            <input type="date" required value={newDueDate} onChange={(e) => setNewDueDate(e.target.value)} className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg" />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Manual Installment Amount (PKR) *</span>
            <input type="number" min={1} required value={newAmountDue} onChange={(e) => setNewAmountDue(e.target.value)} className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg" />
          </label>
          <div className="flex justify-end gap-3 pt-2 border-t border-slate-200">
            <button type="button" onClick={() => setShowAddRowModal(false)} className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#0A2A66] text-white text-xs font-semibold cursor-pointer">
              Add Row
            </button>
          </div>
        </form>
      </Modal>

      {/* Reversal Confirmation Modal */}
      <Modal
        open={Boolean(reverseTxId)}
        onClose={() => setReverseTxId(null)}
        title="Create Reversal Entry"
        subtitle="Original payment remains permanently in the ledger for full audit integrity."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleConfirmReversal} className="space-y-4">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Mandatory Reason for Reversal *</span>
            <textarea
              required
              rows={3}
              placeholder="Explain why this transaction is being reversed..."
              value={reverseReason}
              onChange={(e) => setReverseReason(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </label>
          <div className="flex justify-end gap-3 pt-2 border-t border-slate-200">
            <button type="button" onClick={() => setReverseTxId(null)} className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-red-700 text-white text-xs font-semibold hover:bg-red-800 cursor-pointer">
              Post Reversal Entry
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
