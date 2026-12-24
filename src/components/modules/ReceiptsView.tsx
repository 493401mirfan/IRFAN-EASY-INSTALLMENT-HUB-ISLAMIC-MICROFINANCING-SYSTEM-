import React, { useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, Printer, Search } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { buildWhatsAppManualUrl, formatPKR, formatShortDate } from '../../utils/formatters';
import { BrandMark } from '../common/BrandMark';

export const ReceiptsView: React.FC = () => {
  const { data, updatePaymentShareStatus, notify } = useERP();
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(data.payments[0]?.id || '');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.payments.filter(
      (p) =>
        !q ||
        p.receiptNo.toLowerCase().includes(q) ||
        p.customerName.toLowerCase().includes(q) ||
        p.agreementNo.toLowerCase().includes(q)
    );
  }, [data.payments, search]);

  const active = useMemo(
    () => data.payments.find((p) => p.id === selectedId) || filtered[0] || null,
    [data.payments, selectedId, filtered]
  );

  const buildReceiptText = () => {
    if (!active) return '';
    return [
      `*${data.settings.businessName}*`,
      `${data.settings.taglineUrdu}`,
      `Receipt #: ${active.receiptNo}`,
      `Date: ${active.paymentDate}`,
      `Customer: ${active.customerName}`,
      `Agreement: ${active.agreementNo} (Installment #${active.installmentNo})`,
      `Amount: ${active.type === 'reversal' ? '-' : ''}${formatPKR(Math.abs(active.amount))}`,
      `Method: ${active.method} (${active.referenceNo})`,
      `Collected By: ${active.collectedBy}`,
      `Status: ${active.type === 'reversal' ? 'Reversal Entry' : 'Received (DEMO Record)'}`,
      ``,
      `Branch: ${data.settings.location}`,
      `WhatsApp: ${data.settings.whatsapp}`,
    ].join('\n');
  };

  const handleCopy = async () => {
    if (!active) return;
    try {
      await navigator.clipboard.writeText(buildReceiptText());
      setCopiedId(active.id);
      updatePaymentShareStatus(active.id, 'Copied');
      notify('success', 'Receipt summary copied. Paste into WhatsApp to send manually.');
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      notify('error', 'Clipboard access blocked. Please select and copy manually.');
    }
  };

  const handleOpenWhatsApp = () => {
    if (!active) return;
    updatePaymentShareStatus(active.id, 'Prepared Manually');
    notify('info', 'Opening WhatsApp Web/App with prefilled text. Send manually — no API transmission.');
  };

  return (
    <div className="space-y-5">
      <div className="no-print">
        <h1 className="text-xl font-display font-bold text-[#0A2A66]">
          Digital Receipts &amp; WhatsApp Sharing
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Print official receipts to PDF or open prefilled WhatsApp messages manually (WhatsApp Cloud API is not connected)
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Receipt List */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden no-print">
          <div className="p-3 border-b border-slate-200">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search receipt #, customer, agreement..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
              />
            </div>
          </div>
          <div className="divide-y divide-slate-100 max-h-[560px] overflow-y-auto">
            {filtered.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">No receipts found.</div>
            ) : (
              filtered.map((p) => {
                const isSel = active?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedId(p.id)}
                    className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                      isSel ? 'bg-[#EEF2F9]' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-[#0A2A66]">{p.receiptNo}</span>
                      <span
                        className={`font-mono tabular-nums text-xs font-semibold ${
                          p.type === 'reversal' ? 'text-red-700' : 'text-[#0B7A3E]'
                        }`}
                      >
                        {p.type === 'reversal' ? `-${formatPKR(Math.abs(p.amount))}` : formatPKR(p.amount)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-1 text-xs">
                      <span className="font-medium text-slate-800 truncate">{p.customerName}</span>
                      <span className="text-slate-500 font-mono whitespace-nowrap">{formatShortDate(p.paymentDate)}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {p.method} · Share: {p.whatsappShareStatus}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Receipt Preview */}
        <div className="xl:col-span-7 space-y-4">
          {!active ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              Select a payment transaction to preview the official digital receipt.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-end gap-2 no-print">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-[#0A2A66] hover:bg-slate-50 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print / Save PDF
                </button>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                >
                  {copiedId === active.id ? <Check className="w-3.5 h-3.5 text-[#0B7A3E]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedId === active.id ? 'Copied' : 'Copy Text'}
                </button>
                <a
                  href={buildWhatsAppManualUrl(active.customerPhone || data.settings.whatsapp, buildReceiptText())}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleOpenWhatsApp}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B7A3E] text-white text-xs font-semibold hover:bg-[#085E2F]"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open WhatsApp (Manual Send)
                </a>
              </div>

              {/* Printable Banking Receipt Card */}
              <article className="bg-white border border-slate-200 rounded-xl overflow-hidden print-surface">
                <div className="bg-[#0A2A66] text-white px-6 py-5 flex items-start justify-between gap-4 border-b-2 border-[#D4AF37]">
                  <div className="flex items-center gap-3.5">
                    <BrandMark size={44} className="shrink-0" />
                    <div>
                      <h2 className="font-display font-bold text-base tracking-tight leading-snug">
                        {data.settings.businessName}
                      </h2>
                      <p className="text-[11px] text-blue-100/85 mt-0.5">{data.settings.location}</p>
                      <p className="font-urdu text-sm text-[#F1D97A]">{data.settings.taglineUrdu}</p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[11px] text-[#F1D97A] font-medium">
                      {active.type === 'reversal' ? 'Reversal Voucher' : 'Official Receipt'}
                    </div>
                    <div className="font-mono text-sm font-semibold mt-0.5">{active.receiptNo}</div>
                    <div className="text-[11px] text-blue-200/80 font-mono mt-0.5">
                      {formatShortDate(active.paymentDate)}
                    </div>
                  </div>
                </div>

                <div className="p-6 space-y-5">
                  <div className="flex items-center justify-between text-xs text-slate-500 pb-3 border-b border-slate-100">
                    <span>Record Mode: DEMO (Local IndexedDB Ledger)</span>
                    <span className="font-mono">WhatsApp: {data.settings.whatsapp}</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                    <div>
                      <div className="text-xs text-slate-500">Received From</div>
                      <div className="font-semibold text-slate-900 mt-0.5">{active.customerName}</div>
                      <div className="text-xs font-mono text-slate-500">{active.customerPhone || '—'}</div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Linked Agreement</div>
                      <div className="font-mono font-semibold text-[#0A2A66] mt-0.5">{active.agreementNo}</div>
                      <div className="text-xs text-slate-500">Installment #{active.installmentNo}</div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Payment Method &amp; Reference</div>
                      <div className="font-medium text-slate-900 mt-0.5">{active.method}</div>
                      <div className="text-xs font-mono text-slate-500">Ref: {active.referenceNo}</div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Collected By</div>
                      <div className="font-medium text-slate-900 mt-0.5">{active.collectedBy}</div>
                      <div className="text-xs text-slate-500">Immutable ledger entry</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between px-5 py-4 rounded-lg bg-[#F4F6FA] border border-slate-200">
                    <span className="text-xs font-semibold text-slate-700">
                      {active.type === 'reversal' ? 'Reversed Amount' : 'Total Amount Received'}
                    </span>
                    <span
                      className={`text-2xl font-mono font-bold tabular-nums ${
                        active.type === 'reversal' ? 'text-red-700' : 'text-[#0B7A3E]'
                      }`}
                    >
                      {active.type === 'reversal' ? `-${formatPKR(Math.abs(active.amount))}` : formatPKR(active.amount)}
                    </span>
                  </div>

                  {active.notes && (
                    <div className="text-xs text-slate-600">
                      <strong>Notes:</strong> {active.notes}
                    </div>
                  )}

                  <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                    <div className="space-y-1 text-[11px] text-slate-500 max-w-sm">
                      <p>{data.settings.receiptFooterNote}</p>
                      <p className="font-mono text-slate-400">Internal Reference ID: {active.id}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="w-40 border-b border-slate-400 mb-1.5 ml-auto" />
                      <div className="text-xs font-semibold text-[#0A2A66]">{data.settings.ownerName}</div>
                      <div className="text-[11px] text-slate-500">Authorized Signatory</div>
                    </div>
                  </div>
                </div>
              </article>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
