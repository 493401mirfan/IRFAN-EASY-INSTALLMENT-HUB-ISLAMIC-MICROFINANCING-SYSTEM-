import React, { useMemo, useState } from 'react';
import { CheckCircle2, Eye, FilePlus2, Search, ShieldAlert } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { AgreementStatus, FinancingAgreement, IslamicMode } from '../../types/erp';
import { formatPKR, formatShortDate, getTodayISO, maskCnic } from '../../utils/formatters';
import { Modal } from '../common/Modal';
import { StatusText } from '../common/StatusText';

export const FinancingView: React.FC = () => {
  const { data, permissions, addAgreement, approveAgreement } = useERP();
  const [search, setSearch] = useState('');
  const [modeFilter, setModeFilter] = useState<'All' | IslamicMode>('All');
  const [showNewModal, setShowNewModal] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Strictly manual numeric string fields — zero auto-calculation or derived formulas!
  const [customerId, setCustomerId] = useState('');
  const [productId, setProductId] = useState('');
  const [mode, setMode] = useState<IslamicMode>(IslamicMode.Murabaha);
  const [costPriceManual, setCostPriceManual] = useState('');
  const [agreedPriceManual, setAgreedPriceManual] = useState('');
  const [advanceManual, setAdvanceManual] = useState('');
  const [remainingBalanceManual, setRemainingBalanceManual] = useState('');
  const [tenureMonthsManual, setTenureMonthsManual] = useState('');
  const [monthlyInstallmentManual, setMonthlyInstallmentManual] = useState('');
  const [startDate, setStartDate] = useState(getTodayISO());
  const [firstDueDate, setFirstDueDate] = useState(getTodayISO());
  const [purpose, setPurpose] = useState('');
  const [manualTermsNote, setManualTermsNote] = useState('');

  // Approval dialog state
  const [chkShariah, setChkShariah] = useState(false);
  const [chkPossession, setChkPossession] = useState(false);

  const selectedAgreement: FinancingAgreement | null = useMemo(
    () => data.agreements.find((a) => a.id === selectedId) || null,
    [data.agreements, selectedId]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.agreements.filter((a) => {
      if (modeFilter !== 'All' && a.mode !== modeFilter) return false;
      if (!q) return true;
      return (
        a.agreementNo.toLowerCase().includes(q) ||
        a.customerName.toLowerCase().includes(q) ||
        a.productName.toLowerCase().includes(q)
      );
    });
  }, [data.agreements, search, modeFilter]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const customer = data.customers.find((c) => c.id === customerId);
    const product = data.products.find((p) => p.id === productId);
    if (!customer || !product) {
      setFormError('Please select both a registered customer and a product.');
      return;
    }

    // All amounts MUST be typed directly by the administrator
    if (
      !costPriceManual.trim() ||
      !agreedPriceManual.trim() ||
      !advanceManual.trim() ||
      !remainingBalanceManual.trim() ||
      !tenureMonthsManual.trim() ||
      !monthlyInstallmentManual.trim()
    ) {
      setFormError('Every financing figure must be entered manually. No automatic formulas are used.');
      return;
    }

    addAgreement({
      customerId: customer.id,
      customerName: customer.fullName,
      customerCnic: customer.cnic,
      productId: product.id,
      productName: product.name,
      mode,
      status: AgreementStatus.PendingReview,
      costPriceManual: Number(costPriceManual),
      agreedPriceManual: Number(agreedPriceManual),
      advanceManual: Number(advanceManual),
      remainingBalanceManual: Number(remainingBalanceManual),
      tenureMonthsManual: Number(tenureMonthsManual),
      monthlyInstallmentManual: Number(monthlyInstallmentManual),
      startDate,
      firstDueDate,
      purpose: purpose.trim() || 'Asset acquisition',
      guarantorSummary: `${customer.guarantor.fullName} (${customer.guarantor.relation})`,
      shariahChecklistVerified: false,
      possessionDelivered: false,
      schedule: [],
      manualTermsNote: manualTermsNote.trim() || 'All amounts manually entered and pending Owner approval.',
    });

    setCustomerId('');
    setProductId('');
    setCostPriceManual('');
    setAgreedPriceManual('');
    setAdvanceManual('');
    setRemainingBalanceManual('');
    setTenureMonthsManual('');
    setMonthlyInstallmentManual('');
    setPurpose('');
    setManualTermsNote('');
    setShowNewModal(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-bold text-[#0A2A66]">
            Financing Applications &amp; Agreements
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {data.agreements.length} records · Strictly manual entry &amp; Owner approval (No calculator or auto formulas)
          </p>
        </div>
        <button
          type="button"
          disabled={!permissions.canCreateAgreement}
          onClick={() => {
            setFormError(null);
            setShowNewModal(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#0A2A66] text-white text-xs font-semibold hover:bg-[#071E4A] disabled:opacity-45 cursor-pointer whitespace-nowrap"
        >
          <FilePlus2 className="w-4 h-4" />
          New Manual Application
        </button>
      </div>

      {/* Strict Governance Notice */}
      <div className="flex items-start gap-2.5 px-4 py-3 rounded-lg bg-[#FBF8EC] border border-[#D4AF37]/45 text-xs text-slate-800">
        <ShieldAlert className="w-4 h-4 text-[#9A7B16] shrink-0 mt-0.5" />
        <span>
          <strong className="text-[#0A2A66]">Manual Financial Entry Policy:</strong> This system intentionally contains no automatic installment calculator, profit/markup calculator, interest (Riba) engine, or schedule generator. Administrators must manually type and approve every financing price, advance, remaining balance, and monthly installment amount.
        </span>
      </div>

      {/* Search & Mode Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search agreement #, customer, or product..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {(['All', IslamicMode.Murabaha, IslamicMode.Ijarah, IslamicMode.DiminishingMusharakah] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setModeFilter(m)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                modeFilter === m ? 'bg-white text-[#0A2A66] shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {/* Agreements Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500 text-left">
                <th className="py-3 px-5 font-medium">Agreement / Mode</th>
                <th className="py-3 px-4 font-medium">Customer &amp; Asset</th>
                <th className="py-3 px-4 font-medium text-right">Agreed Price</th>
                <th className="py-3 px-4 font-medium text-right">Advance</th>
                <th className="py-3 px-4 font-medium text-right">Remaining (Manual)</th>
                <th className="py-3 px-4 font-medium text-right">Installment</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-5 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-5">
                    <div className="font-mono text-xs font-semibold text-[#0A2A66] whitespace-nowrap">{a.agreementNo}</div>
                    <div className="text-xs text-slate-500">{a.mode}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900">{a.customerName}</div>
                    <div className="text-xs text-slate-500 truncate max-w-[200px]">{a.productName}</div>
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-xs text-right text-slate-900 whitespace-nowrap">
                    {formatPKR(a.agreedPriceManual)}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-xs text-right text-slate-600 whitespace-nowrap">
                    {formatPKR(a.advanceManual)}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-xs text-right font-semibold text-[#0A2A66] whitespace-nowrap">
                    {formatPKR(a.remainingBalanceManual)}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-xs text-right text-slate-800 whitespace-nowrap">
                    {formatPKR(a.monthlyInstallmentManual)} × {a.tenureMonthsManual}
                  </td>
                  <td className="py-3 px-4">
                    <StatusText
                      label={a.status}
                      tone={
                        a.status === AgreementStatus.Active || a.status === AgreementStatus.Approved || a.status === AgreementStatus.Completed
                          ? 'emerald'
                          : a.status === AgreementStatus.PendingReview
                          ? 'amber'
                          : 'crimson'
                      }
                    />
                  </td>
                  <td className="py-3 px-5 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(a.id);
                        setChkShariah(a.shariahChecklistVerified);
                        setChkPossession(a.possessionDelivered);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-[#0A2A66] hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Review
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* New Manual Application Modal */}
      <Modal
        open={showNewModal}
        onClose={() => setShowNewModal(false)}
        title="New Manual Financing Application"
        subtitle="Admin must manually type EVERY financial value below — zero automatic calculation is performed."
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">{formError}</div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Customer *</span>
              <select
                required
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Select customer...</option>
                {data.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} — {maskCnic(c.cnic, permissions.canViewUnmaskedCnic)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Product / Asset *</span>
              <select
                required
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Select inventory asset...</option>
                {data.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.sku})
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1 sm:col-span-2">
              <span className="text-xs font-medium text-slate-700">Islamic Financing Mode *</span>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as IslamicMode)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {Object.values(IslamicMode).map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>

            {/* STRICTLY MANUAL INPUTS — NO AUTO-COMPUTE ON CHANGE */}
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Manual Cost Price (PKR) *</span>
              <input
                type="number"
                required
                min={0}
                placeholder="Type manually"
                value={costPriceManual}
                onChange={(e) => setCostPriceManual(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Manual Agreed Price / Total (PKR) *</span>
              <input
                type="number"
                required
                min={0}
                placeholder="Type manually"
                value={agreedPriceManual}
                onChange={(e) => setAgreedPriceManual(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Manual Advance / Down Payment (PKR) *</span>
              <input
                type="number"
                required
                min={0}
                placeholder="Type manually"
                value={advanceManual}
                onChange={(e) => setAdvanceManual(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Manual Remaining Balance (PKR) *</span>
              <input
                type="number"
                required
                min={0}
                placeholder="Type manually"
                value={remainingBalanceManual}
                onChange={(e) => setRemainingBalanceManual(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Manual Tenure (No. of Months) *</span>
              <input
                type="number"
                required
                min={1}
                placeholder="e.g. 10"
                value={tenureMonthsManual}
                onChange={(e) => setTenureMonthsManual(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Manual Monthly Installment (PKR) *</span>
              <input
                type="number"
                required
                min={0}
                placeholder="Type manually"
                value={monthlyInstallmentManual}
                onChange={(e) => setMonthlyInstallmentManual(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Agreement Start Date</span>
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg" />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">First Due Date</span>
              <input type="date" value={firstDueDate} onChange={(e) => setFirstDueDate(e.target.value)} className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg" />
            </label>
            <label className="block space-y-1 sm:col-span-2">
              <span className="text-xs font-medium text-slate-700">Purpose</span>
              <input type="text" value={purpose} onChange={(e) => setPurpose(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </label>
            <label className="block space-y-1 sm:col-span-2">
              <span className="text-xs font-medium text-slate-700">Manual Terms &amp; Approval Note</span>
              <textarea rows={2} value={manualTermsNote} onChange={(e) => setManualTermsNote(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </label>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setShowNewModal(false)} className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-lg bg-[#0A2A66] text-white text-xs font-semibold hover:bg-[#071E4A] cursor-pointer">
              Submit for Manual Review
            </button>
          </div>
        </form>
      </Modal>

      {/* Review & Approval Modal */}
      <Modal
        open={Boolean(selectedAgreement)}
        onClose={() => setSelectedId(null)}
        title={selectedAgreement?.agreementNo || 'Agreement Review'}
        subtitle={selectedAgreement ? `${selectedAgreement.mode} · ${selectedAgreement.customerName}` : ''}
        maxWidth="max-w-2xl"
      >
        {selectedAgreement && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pb-4 border-b border-slate-200 text-xs">
              <div>
                <div className="text-slate-500">Manual Cost Price</div>
                <div className="font-mono font-semibold text-slate-900 mt-0.5">{formatPKR(selectedAgreement.costPriceManual)}</div>
              </div>
              <div>
                <div className="text-slate-500">Manual Agreed Price</div>
                <div className="font-mono font-semibold text-[#0A2A66] mt-0.5">{formatPKR(selectedAgreement.agreedPriceManual)}</div>
              </div>
              <div>
                <div className="text-slate-500">Manual Advance</div>
                <div className="font-mono font-semibold text-slate-900 mt-0.5">{formatPKR(selectedAgreement.advanceManual)}</div>
              </div>
              <div>
                <div className="text-slate-500">Manual Remaining Balance</div>
                <div className="font-mono font-semibold text-[#0A2A66] mt-0.5">{formatPKR(selectedAgreement.remainingBalanceManual)}</div>
              </div>
              <div>
                <div className="text-slate-500">Manual Installment</div>
                <div className="font-mono font-semibold text-[#0B7A3E] mt-0.5">{formatPKR(selectedAgreement.monthlyInstallmentManual)}</div>
              </div>
              <div>
                <div className="text-slate-500">Manual Tenure</div>
                <div className="font-mono font-semibold text-slate-900 mt-0.5">{selectedAgreement.tenureMonthsManual} months</div>
              </div>
            </div>

            <div className="text-xs text-slate-600 space-y-1">
              <div><strong>Asset:</strong> {selectedAgreement.productName}</div>
              <div><strong>Guarantor:</strong> {selectedAgreement.guarantorSummary}</div>
              <div><strong>Dates:</strong> Start {formatShortDate(selectedAgreement.startDate)} · First due {formatShortDate(selectedAgreement.firstDueDate)}</div>
              <div><strong>Terms Note:</strong> {selectedAgreement.manualTermsNote}</div>
              {selectedAgreement.approvedBy && (
                <div className="text-[#0B7A3E] font-medium pt-1">
                  Approved by {selectedAgreement.approvedBy} on {formatShortDate(selectedAgreement.approvedAt)}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="text-xs font-semibold text-[#0A2A66]">Shariah Governance &amp; Approval Checklist</div>
              <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={chkShariah}
                  onChange={(e) => setChkShariah(e.target.checked)}
                  className="mt-0.5 accent-[#0B7A3E]"
                />
                <span>
                  I verify that asset ownership, cost disclosure, and zero-interest (Riba-free) {selectedAgreement.mode} terms have been manually reviewed and agreed.
                </span>
              </label>
              <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={chkPossession}
                  onChange={(e) => setChkPossession(e.target.checked)}
                  className="mt-0.5 accent-[#0B7A3E]"
                />
                <span>Asset possession has been physically delivered to the customer (activates agreement).</span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Close
              </button>
              {permissions.canApproveAgreement && (
                <button
                  type="button"
                  onClick={() => {
                    approveAgreement(selectedAgreement.id, chkShariah, chkPossession);
                    setSelectedId(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B7A3E] text-white text-xs font-semibold hover:bg-[#085E2F] cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Save Manual Approval
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
