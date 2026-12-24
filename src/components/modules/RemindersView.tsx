import React, { useMemo, useState } from 'react';
import { Bell, CheckCircle2, Copy, ExternalLink, Plus, ShieldCheck, XCircle } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { InstallmentStatus, ReminderRecord } from '../../types/erp';
import { buildWhatsAppManualUrl, formatPKR, formatShortDate } from '../../utils/formatters';
import { StatusText } from '../common/StatusText';

export const RemindersView: React.FC = () => {
  const {
    data,
    permissions,
    whatsappTemplates,
    addReminder,
    updateReminderStatus,
    approveReminder,
    notify,
  } = useERP();
  const [language, setLanguage] = useState<'Bilingual' | 'Urdu' | 'Pashto' | 'English'>('Bilingual');
  const [checkingId, setCheckingId] = useState<string | null>(null);

  const canApprove = permissions.canApproveAgreement || permissions.canCreateAgreement;

  const dueItems = useMemo(() => {
    const list: {
      agreementNo: string;
      customerName: string;
      phone: string;
      dueDate: string;
      amountDue: number;
      installmentNo: number;
      status: InstallmentStatus;
    }[] = [];
    for (const agr of data.agreements) {
      const cust = data.customers.find((c) => c.id === agr.customerId);
      for (const row of agr.schedule) {
        if (
          row.status === InstallmentStatus.Overdue ||
          row.status === InstallmentStatus.DueToday ||
          row.status === InstallmentStatus.Upcoming
        ) {
          list.push({
            agreementNo: agr.agreementNo,
            customerName: agr.customerName,
            phone: cust?.whatsapp || cust?.phone || '',
            dueDate: row.dueDate,
            amountDue: Math.max(0, row.amountDueManual - row.amountPaid),
            installmentNo: row.installmentNo,
            status: row.status,
          });
        }
      }
    }
    return list.sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 12);
  }, [data.agreements, data.customers]);

  const buildTemplate = (item: (typeof dueItems)[number]) => {
    if (language === 'Urdu') {
      return `السلام علیکم ${item.customerName} صاحب! عرفان ایزی انسٹالمنٹ ہب میں معاہدہ ${item.agreementNo} کی قسط #${item.installmentNo} (${formatPKR(item.amountDue)}) تاریخ ${item.dueDate} واجب الادا ہے۔ اسلامی اصولوں کے مطابق کوئی لیٹ فیس نہیں۔ شکریہ! ${data.settings.whatsapp}`;
    }
    if (language === 'Pashto') {
      return `السلام علیکم ${item.customerName} صیب! د عرفان ایزي انسٹالمنٹ هب لخوا د معاہدې ${item.agreementNo} قسط #${item.installmentNo} (${formatPKR(item.amountDue)}) په تاریخ ${item.dueDate} واجب الادا دی. د اسلامي اصولو له مخې هیڅ اضافي جریمه نشته. مننه! ${data.settings.whatsapp}`;
    }
    if (language === 'English') {
      return `Assalam o Alaikum ${item.customerName}, gentle reminder that installment #${item.installmentNo} (${formatPKR(item.amountDue)}) for ${item.agreementNo} is due on ${item.dueDate}. No late penalty applies under Islamic terms. — ${data.settings.ownerName}, ${data.settings.whatsapp}`;
    }
    return `Assalam o Alaikum ${item.customerName}! Installment #${item.installmentNo} (${formatPKR(item.amountDue)}) for ${item.agreementNo} is due on ${item.dueDate}. قسط کی یاد دہانی — ${data.settings.location} | ${data.settings.whatsapp}`;
  };

  const getMetaTemplateName = (lang: ReminderRecord['language']): string => {
    const matched = whatsappTemplates.find(
      (t) => t.language === (lang === 'Bilingual' ? 'Urdu' : lang)
    );
    return matched?.metaTemplateName || 'irfan_installment_reminder_ur';
  };

  const handleQueueReminder = (item: (typeof dueItems)[number]) => {
    addReminder({
      agreementNo: item.agreementNo,
      customerName: item.customerName,
      phone: item.phone,
      dueDate: item.dueDate,
      amountDue: item.amountDue,
      channel: 'WhatsApp Manual Link',
      language,
      templateText: buildTemplate(item),
      status: 'Queued',
      approvalStatus: 'Pending Approval',
      deliveryStatus: 'Draft',
      metaTemplateName: getMetaTemplateName(language),
    });
  };

  const handleCopyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      updateReminderStatus(id, 'Copied / Opened');
      notify('success', 'Reminder message copied for manual WhatsApp sending.');
    } catch {
      notify('error', 'Could not copy to clipboard.');
    }
  };

  const handleDryRunCheck = async (r: ReminderRecord) => {
    setCheckingId(r.id);
    try {
      const res = await fetch('/api/whatsapp/send-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          toPhone: r.phone,
          messageType: 'template',
          templateName: r.metaTemplateName || getMetaTemplateName(r.language),
          templateLanguage: r.language === 'Bilingual' ? 'Urdu' : r.language,
          manualApproved: r.approvalStatus === 'Approved',
        }),
      });
      const result = await res.json();
      if (!res.ok) {
        updateReminderStatus(r.id, r.status, 'Failed');
        notify('error', result.error || 'Reminder blocked by policy check.');
      } else {
        updateReminderStatus(r.id, r.status, 'Queued (Dry Run)');
        notify('success', 'Template policy check passed — Queued (Dry Run). No real message was sent.');
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to run policy check.');
    } finally {
      setCheckingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-bold text-[#0A2A66]">
            Payment Reminders &amp; Notification Center
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Prepare Urdu, Pashto &amp; English Utility reminders with mandatory manual approval before sending (Dry-Run locked)
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg overflow-x-auto max-w-full">
          {(['Bilingual', 'Urdu', 'Pashto', 'English'] as const).map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => setLanguage(lang)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                language === lang ? 'bg-[#0A2A66] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {lang}
            </button>
          ))}
        </div>
      </div>

      {/* Upcoming / Overdue Candidates */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center gap-2">
          <Bell className="w-4 h-4 text-[#0A2A66]" />
          <h2 className="text-sm font-display font-bold text-[#0A2A66]">Upcoming &amp; Overdue Installments</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60 text-xs text-slate-500 text-left">
                <th className="py-2.5 px-5 font-medium">Customer</th>
                <th className="py-2.5 px-4 font-medium">Agreement / #</th>
                <th className="py-2.5 px-4 font-medium">Due Date</th>
                <th className="py-2.5 px-4 font-medium text-right">Amount</th>
                <th className="py-2.5 px-4 font-medium">State</th>
                <th className="py-2.5 px-5 font-medium text-right">Prepare</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dueItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-slate-500">
                    No upcoming or overdue installments found.
                  </td>
                </tr>
              ) : (
                dueItems.map((item) => (
                  <tr key={`${item.agreementNo}-${item.installmentNo}`} className="hover:bg-slate-50/70">
                    <td className="py-3 px-5">
                      <div className="font-medium text-slate-900">{item.customerName}</div>
                      <div className="text-xs font-mono text-slate-500">{item.phone}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {item.agreementNo} · #{item.installmentNo}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                      {formatShortDate(item.dueDate)}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs font-semibold text-slate-900 text-right whitespace-nowrap">
                      {formatPKR(item.amountDue)}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText
                        label={item.status}
                        tone={
                          item.status === InstallmentStatus.Overdue
                            ? 'crimson'
                            : item.status === InstallmentStatus.DueToday
                            ? 'amber'
                            : 'royal'
                        }
                      />
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleQueueReminder(item)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-[#0A2A66] hover:bg-slate-50 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Queue ({language})
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Prepared Reminder Queue with Manual Approval Workflow */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-display font-bold text-[#0A2A66]">
            Prepared Reminder Queue (Manual Approval Gate)
          </h2>
          <span className="text-[11px] text-slate-500">
            Owner/Manager approval required before Dry-Run check or WhatsApp link opens
          </span>
        </div>
        <div className="divide-y divide-slate-100">
          {data.reminders.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">No reminders queued yet.</div>
          ) : (
            data.reminders.map((r) => {
              const approval = r.approvalStatus || 'Pending Approval';
              const isApproved = approval === 'Approved';
              const isRtl = r.language === 'Urdu' || r.language === 'Pashto';
              return (
                <div key={r.id} className="p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      <span className="font-semibold text-slate-900">{r.customerName}</span>
                      <span className="font-mono text-slate-500">{r.agreementNo}</span>
                      <span className="text-slate-500">{r.language}</span>
                      <StatusText
                        label={approval}
                        tone={isApproved ? 'emerald' : approval === 'Rejected' ? 'crimson' : 'amber'}
                      />
                      {r.deliveryStatus && (
                        <StatusText
                          label={`Delivery: ${r.deliveryStatus}`}
                          tone={
                            r.deliveryStatus === 'Failed'
                              ? 'crimson'
                              : r.deliveryStatus === 'Queued (Dry Run)'
                              ? 'royal'
                              : r.deliveryStatus === 'Read' || r.deliveryStatus === 'Delivered'
                              ? 'emerald'
                              : 'slate'
                          }
                        />
                      )}
                      {r.approvedBy && (
                        <span className="text-[11px] text-slate-500">
                          Approved by {r.approvedBy}
                        </span>
                      )}
                    </div>
                    <p
                      dir={isRtl ? 'rtl' : 'ltr'}
                      className={`text-sm text-slate-700 leading-relaxed bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2 ${
                        isRtl ? 'font-urdu text-[15px] leading-loose' : ''
                      }`}
                    >
                      {r.templateText}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {canApprove && approval !== 'Approved' && (
                      <button
                        type="button"
                        onClick={() => approveReminder(r.id, 'Approved')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0A2A66] text-white text-xs font-semibold hover:bg-[#071E4A] cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve
                      </button>
                    )}
                    {canApprove && approval === 'Pending Approval' && (
                      <button
                        type="button"
                        onClick={() => approveReminder(r.id, 'Rejected')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={checkingId === r.id}
                      onClick={() => handleDryRunCheck(r)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D4AF37]/60 bg-[#FBF8EC] text-xs font-semibold text-[#7A5F0A] hover:bg-[#F5EED2] disabled:opacity-50 cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {checkingId === r.id ? 'Checking...' : 'Dry-Run Check'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyText(r.id, r.templateText)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Copy
                    </button>
                    {isApproved ? (
                      <a
                        href={buildWhatsAppManualUrl(r.phone, r.templateText)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => updateReminderStatus(r.id, 'Copied / Opened')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B7A3E] text-white text-xs font-semibold hover:bg-[#085E2F]"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Open WhatsApp
                      </a>
                    ) : (
                      <span
                        title="Approve reminder before opening manual WhatsApp link"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 text-slate-400 text-xs font-semibold cursor-not-allowed"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Approval Required
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
