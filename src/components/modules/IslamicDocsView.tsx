import React, { useMemo, useState } from 'react';
import { Printer, Scale } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { IslamicMode } from '../../types/erp';
import { formatPKR, formatShortDate, maskCnic } from '../../utils/formatters';
import { BrandMark } from '../common/BrandMark';

const MODE_DOCS: Record<IslamicMode, { urduTitle: string; overview: string; clauses: string[] }> = {
  [IslamicMode.Murabaha]: {
    urduTitle: 'مرابحہ (لاگت مع طے شدہ نفع کی خرید و فروخت)',
    overview:
      'In Murabaha, Irfan Easy Installment Hub first purchases and takes ownership/possession of the specified halal asset, then sells it to the customer at a manually disclosed cost plus an agreed fixed price payable in installments.',
    clauses: [
      'Seller holds physical or constructive possession and risk of the asset prior to sale execution.',
      'Cost price and final agreed sale price are disclosed clearly and entered manually — no hidden charges or interest (Riba).',
      'The agreed sale price remains fixed and cannot increase upon delayed payment.',
      'No compounding penalty or interest formula applies to overdue installments.',
    ],
  },
  [IslamicMode.Ijarah]: {
    urduTitle: 'اجارہ (شرعی کرایہ داری مع وعدہ ہبہ)',
    overview:
      'Under Ijarah, the institution retains legal ownership of the equipment/asset and leases its usufruct (right of use) to the customer for manually agreed rental installments, with an optional separate gift (Hibah) promise upon completion.',
    clauses: [
      'Ownership risks and major structural maintenance remain the responsibility of the lessor during the lease term.',
      'Routine operational upkeep and careful usage are performed by the lessee.',
      'Rental schedule amounts and due dates are mutually agreed and entered manually before lease commencement.',
      'Transfer of ownership occurs via a separate independent sale or gift deed at maturity — never automatically merged.',
    ],
  },
  [IslamicMode.DiminishingMusharakah]: {
    urduTitle: 'متناقصہ شرکت (بتدریج ختم ہونے والی شراکت داری)',
    overview:
      'In Diminishing Musharakah, the business and customer jointly co-own an asset (e.g., solar system or vehicle). The customer gradually buys out the institution’s manually scheduled ownership units alongside agreed usage rent.',
    clauses: [
      'Initial equity contributions by both parties are recorded explicitly prior to asset acquisition.',
      'The buyout of units and usage rental schedule are approved manually without interest formulas.',
      'Each party bears asset risk proportional to their remaining ownership share.',
      'Full legal title vests in the customer once the final ownership unit is redeemed.',
    ],
  },
};

export const IslamicDocsView: React.FC = () => {
  const { data, permissions } = useERP();
  const [activeMode, setActiveMode] = useState<IslamicMode>(IslamicMode.Murabaha);
  const [selectedAgreementId, setSelectedAgreementId] = useState<string>(data.agreements[0]?.id || '');

  const linkedAgreement = useMemo(
    () => data.agreements.find((a) => a.id === selectedAgreementId) || null,
    [data.agreements, selectedAgreementId]
  );

  const doc = MODE_DOCS[activeMode];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-xl font-display font-bold text-[#0A2A66]">
            Islamic Financing Documentation Center
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Shariah-aligned contract templates for Murabaha, Ijarah, and Diminishing Musharakah
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0A2A66] text-white text-xs font-semibold hover:bg-[#071E4A] cursor-pointer whitespace-nowrap"
        >
          <Printer className="w-4 h-4" />
          Print / Save PDF Draft
        </button>
      </div>

      {/* Mode Selector + Linked Agreement */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-3 no-print">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {Object.values(IslamicMode).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setActiveMode(m)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                activeMode === m ? 'bg-white text-[#0A2A66] shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-600">
          <span className="whitespace-nowrap">Bind Agreement:</span>
          <select
            value={selectedAgreementId}
            onChange={(e) => setSelectedAgreementId(e.target.value)}
            className="text-xs font-medium text-[#0A2A66] border border-slate-200 rounded-lg px-3 py-2 bg-slate-50"
          >
            {data.agreements.map((a) => (
              <option key={a.id} value={a.id}>
                {a.agreementNo} — {a.customerName} ({a.mode})
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Printable Contract Sheet */}
      <article className="bg-white border border-slate-200 rounded-xl overflow-hidden print-surface">
        <div className="bg-[#0A2A66] text-white px-6 py-5 flex items-start justify-between gap-4 border-b-2 border-[#D4AF37]">
          <div className="flex items-center gap-3.5">
            <BrandMark size={44} className="shrink-0" />
            <div>
              <h2 className="font-display font-bold text-base">{data.settings.businessName}</h2>
              <p className="text-[11px] text-blue-100/85 mt-0.5">{data.settings.location} · WhatsApp {data.settings.whatsapp}</p>
            </div>
          </div>
          <Scale className="w-6 h-6 text-[#D4AF37] shrink-0" />
        </div>

        <div className="p-6 lg:p-8 space-y-6">
          <div className="border-b border-slate-200 pb-4 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
            <div>
              <h3 className="text-lg font-display font-bold text-[#0A2A66]">
                {activeMode} Agreement Template (Draft Reference)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Subject to final review and approval by qualified Shariah advisor &amp; Owner
              </p>
            </div>
            <div className="font-urdu text-base text-[#0B7A3E]">{doc.urduTitle}</div>
          </div>

          <p className="text-sm text-slate-700 leading-relaxed">{doc.overview}</p>

          {linkedAgreement && (
            <div className="bg-[#F4F6FA] border border-slate-200 rounded-lg p-5 space-y-3">
              <div className="text-xs font-semibold text-[#0A2A66]">
                Bound Agreement Data ({linkedAgreement.agreementNo} · DEMO)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-slate-500">Customer:</span>{' '}
                  <strong className="text-slate-900">{linkedAgreement.customerName}</strong>
                </div>
                <div>
                  <span className="text-slate-500">CNIC:</span>{' '}
                  <strong className="font-mono text-slate-900">
                    {maskCnic(linkedAgreement.customerCnic, permissions.canViewUnmaskedCnic)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">Asset:</span>{' '}
                  <strong className="text-slate-900">{linkedAgreement.productName}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Manual Cost:</span>{' '}
                  <strong className="font-mono">{formatPKR(linkedAgreement.costPriceManual)}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Manual Agreed Price:</span>{' '}
                  <strong className="font-mono text-[#0A2A66]">{formatPKR(linkedAgreement.agreedPriceManual)}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Manual Advance:</span>{' '}
                  <strong className="font-mono">{formatPKR(linkedAgreement.advanceManual)}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Remaining (Manual):</span>{' '}
                  <strong className="font-mono">{formatPKR(linkedAgreement.remainingBalanceManual)}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Monthly Installment:</span>{' '}
                  <strong className="font-mono text-[#0B7A3E]">{formatPKR(linkedAgreement.monthlyInstallmentManual)}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Start Date:</span>{' '}
                  <strong className="font-mono">{formatShortDate(linkedAgreement.startDate)}</strong>
                </div>
              </div>
              <div className="text-xs text-slate-600 pt-1">
                <strong>Guarantor (Zamin):</strong> {linkedAgreement.guarantorSummary}
              </div>
            </div>
          )}

          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold text-[#0A2A66]">Core Shariah Compliance Clauses</h4>
            <ol className="space-y-2 text-sm text-slate-700 list-decimal pl-5">
              {doc.clauses.map((c, idx) => (
                <li key={idx} className="leading-relaxed">
                  {c}
                </li>
              ))}
            </ol>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-8 pt-10 text-xs text-slate-600">
            <div>
              <div className="border-b border-slate-400 h-10 mb-1.5" />
              <div className="font-semibold text-slate-900">Owner / Institution</div>
              <div>{data.settings.ownerName}</div>
            </div>
            <div>
              <div className="border-b border-slate-400 h-10 mb-1.5" />
              <div className="font-semibold text-slate-900">Customer Signature / Thumb</div>
              <div>{linkedAgreement?.customerName || '________________'}</div>
            </div>
            <div>
              <div className="border-b border-slate-400 h-10 mb-1.5" />
              <div className="font-semibold text-slate-900">Guarantor (Zamin)</div>
              <div>{linkedAgreement?.guarantorSummary || '________________'}</div>
            </div>
          </div>
        </div>
      </article>
    </div>
  );
};
