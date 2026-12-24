import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  Info,
  Plus,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { MessageDeliveryStatus, SupportMessage, WhatsAppLanguage } from '../../types/erp';
import { generateId } from '../../utils/formatters';
import { Modal } from '../common/Modal';
import { StatusText } from '../common/StatusText';

interface WhatsAppSupportViewProps {
  onOpenSettings?: () => void;
}

interface ServerStatusSummary {
  connected: boolean;
  dryRunMode: boolean;
  hasGeminiKey: boolean;
  credentialsComplete: boolean;
}

function isWithin24Hours(iso?: string): boolean {
  if (!iso) return false;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return false;
  return Date.now() - t <= 24 * 60 * 60 * 1000;
}

function renderDeliveryStatus(status?: MessageDeliveryStatus, isDark?: boolean) {
  if (!status) return null;
  const baseCls = `inline-flex items-center gap-1 text-[10px] font-medium whitespace-nowrap`;
  if (status === 'Read') {
    return (
      <span className={`${baseCls} ${isDark ? 'text-sky-300' : 'text-sky-700'}`}>
        <CheckCheck className="w-3 h-3" /> Read
      </span>
    );
  }
  if (status === 'Delivered') {
    return (
      <span className={`${baseCls} ${isDark ? 'text-blue-200' : 'text-slate-600'}`}>
        <CheckCheck className="w-3 h-3" /> Delivered
      </span>
    );
  }
  if (status === 'Sent') {
    return (
      <span className={`${baseCls} ${isDark ? 'text-blue-200' : 'text-slate-600'}`}>
        <Check className="w-3 h-3" /> Sent
      </span>
    );
  }
  if (status === 'Queued (Dry Run)') {
    return (
      <span className={`${baseCls} ${isDark ? 'text-[#F1D97A]' : 'text-[#9A7B16]'}`}>
        <Clock className="w-3 h-3" /> Queued (Dry Run)
      </span>
    );
  }
  if (status === 'Failed') {
    return (
      <span className={`${baseCls} ${isDark ? 'text-red-300' : 'text-red-700'}`}>
        <XCircle className="w-3 h-3" /> Failed
      </span>
    );
  }
  return (
    <span className={`${baseCls} ${isDark ? 'text-blue-200/80' : 'text-slate-500'}`}>
      Draft
    </span>
  );
}

function sourceLabel(source?: SupportMessage['source']): string | null {
  switch (source) {
    case 'business_app_echo':
      return 'Mobile App Echo';
    case 'ai_draft':
      return 'AI Draft';
    case 'local_test':
      return 'Local Test';
    case 'cloud_api':
      return 'Cloud API';
    case 'erp_operator':
      return 'ERP Staff';
    default:
      return null;
  }
}

export const WhatsAppSupportView: React.FC<WhatsAppSupportViewProps> = ({ onOpenSettings }) => {
  const {
    data,
    whatsappSettings,
    takeOverThread,
    resolveThread,
    toggleThreadAI,
    addThreadMessage,
    addStaffThreadReply,
    createSupportThread,
    updateThreadMessageStatus,
    notify,
  } = useERP();

  const [filter, setFilter] = useState<'All' | 'AI Draft Queue' | 'Human Handover' | 'Resolved'>('All');
  const [selectedId, setSelectedId] = useState<string>(data.supportThreads[0]?.id || '');
  const [replyText, setReplyText] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [previewSending, setPreviewSending] = useState(false);
  const [serverStatus, setServerStatus] = useState<ServerStatusSummary | null>(null);
  const [draftLanguage, setDraftLanguage] = useState<'auto' | WhatsAppLanguage>(
    whatsappSettings.defaultLanguage
  );
  const [handoverAlert, setHandoverAlert] = useState<string | null>(null);

  // Local test thread modal
  const [newThreadOpen, setNewThreadOpen] = useState(false);
  const [testName, setTestName] = useState('');
  const [testPhone, setTestPhone] = useState('0300-0000000');
  const [testLang, setTestLang] = useState<WhatsAppLanguage>('Urdu');
  const [testMessage, setTestMessage] = useState('');

  useEffect(() => {
    setDraftLanguage(whatsappSettings.defaultLanguage);
  }, [whatsappSettings.defaultLanguage]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await fetch('/api/whatsapp/status');
        if (res.ok && mounted) {
          const json = await res.json();
          setServerStatus(json);
        }
      } catch {
        // Leave null if unreachable
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const filtered = useMemo(
    () => data.supportThreads.filter((t) => filter === 'All' || t.status === filter),
    [data.supportThreads, filter]
  );

  const activeThread = useMemo(
    () => data.supportThreads.find((t) => t.id === selectedId) || filtered[0] || null,
    [data.supportThreads, selectedId, filtered]
  );

  const windowOpen = activeThread ? isWithin24Hours(activeThread.lastCustomerMessageAt) : false;
  const threadAiEnabled = activeThread?.aiEnabled ?? true;

  useEffect(() => {
    setHandoverAlert(null);
  }, [activeThread?.id]);

  const handleCreateTestThread = (e: React.FormEvent) => {
    e.preventDefault();
    if (!testName.trim() || !testMessage.trim()) return;
    const thread = createSupportThread(
      testName.trim(),
      testPhone.trim() || '0300-0000000',
      testLang,
      testMessage.trim(),
      true
    );
    setSelectedId(thread.id);
    setFilter('All');
    setTestName('');
    setTestMessage('');
    setNewThreadOpen(false);
  };

  const handleGenerateAiDraft = async () => {
    if (!activeThread) return;
    if (!whatsappSettings.aiGlobalEnabled) {
      notify('error', 'Global AI replies are disabled in WhatsApp Settings.');
      return;
    }
    if (!threadAiEnabled) {
      notify('error', 'AI replies are disabled for this conversation.');
      return;
    }

    const lastCustomerMsg = [...activeThread.messages].reverse().find((m) => m.sender === 'customer');
    if (!lastCustomerMsg) {
      notify('info', 'No customer message found in this conversation to reply to.');
      return;
    }

    setAiLoading(true);
    setHandoverAlert(null);
    try {
      // Strictly send approved product names & categories ONLY — NEVER prices!
      const approvedCatalogNames = data.products.map((p) => `${p.name} (${p.category})`);

      const res = await fetch('/api/whatsapp/ai-draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerMessage: lastCustomerMsg.text,
          requestedLanguage: draftLanguage,
          conversationHistory: activeThread.messages.slice(-6).map((m) => ({
            role: m.sender === 'customer' ? 'customer' : 'staff',
            text: m.text,
          })),
          approvedBusinessInfo: {
            businessName: data.settings.businessName,
            ownerName: data.settings.ownerName,
            location: whatsappSettings.approvedLocationNotes || data.settings.location,
            whatsapp: data.settings.whatsapp,
            taglineUrdu: data.settings.taglineUrdu,
            businessHours: whatsappSettings.businessHours,
            installmentPolicy: whatsappSettings.approvedInstallmentPolicy,
            paymentProcedures: whatsappSettings.approvedPaymentProcedures,
            approvedCatalogNames,
          },
        }),
      });

      const payload = await res.json();
      if (!res.ok) {
        notify('error', payload.error || 'Could not generate AI draft.');
        return;
      }

      const aiMsg: SupportMessage = {
        id: generateId('MSG'),
        sender: 'ai_draft',
        authorName: 'AI Assistant Draft',
        text: payload.replyText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        language: payload.detectedLanguage,
        source: 'ai_draft',
        deliveryStatus: 'Draft',
        note: `${payload.confidenceNote}${
          payload.needsHumanHandover
            ? ` · Handover recommended: ${payload.handoverReason || 'Manual verification needed.'}`
            : ''
        }`,
      };

      addThreadMessage(activeThread.id, aiMsg, {
        language: payload.detectedLanguage,
        ...(payload.needsHumanHandover && whatsappSettings.autoHandoverOnPriceOrApproval
          ? { handoverReason: payload.handoverReason || 'Price, payment status, or approval inquiry' }
          : {}),
      });

      if (payload.needsHumanHandover) {
        setHandoverAlert(
          payload.handoverReason ||
            'This question requires manual review by Muhammad Irfan or authorized staff before sending.'
        );
        notify('info', 'AI draft created and flagged for Human Handover.');
      } else {
        notify('success', `AI draft generated in ${payload.detectedLanguage} (not sent externally).`);
      }
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Network error calling AI draft service.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSaveReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !replyText.trim()) return;
    addStaffThreadReply(
      activeThread.id,
      replyText.trim(),
      'Draft',
      'erp_operator',
      'Saved in Firestore as local operator draft (not sent externally).'
    );
    setReplyText('');
  };

  const handleDryRunSendPreview = async () => {
    if (!activeThread || !replyText.trim()) return;
    setPreviewSending(true);
    try {
      const saved = addStaffThreadReply(
        activeThread.id,
        replyText.trim(),
        'Draft',
        'erp_operator',
        'Running WhatsApp 24-hour policy & Dry-Run safety check...'
      );
      const res = await fetch('/api/whatsapp/send-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          toPhone: activeThread.phone,
          messageType: 'text',
          text: replyText.trim(),
          within24HourWindow: windowOpen,
        }),
      });
      const result = await res.json();
      if (saved) {
        if (!res.ok) {
          updateThreadMessageStatus(activeThread.id, saved.id, 'Failed', result.error || 'Policy blocked');
          notify('error', result.error || 'Blocked by WhatsApp messaging policy.');
        } else {
          updateThreadMessageStatus(activeThread.id, saved.id, 'Queued (Dry Run)');
          notify('success', 'Policy check passed — Queued (Dry Run). No real WhatsApp message was sent.');
        }
      }
      setReplyText('');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to validate send preview.');
    } finally {
      setPreviewSending(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-display font-bold text-[#0A2A66]">
            WhatsApp AI Customer Support &amp; Human Handover
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Urdu, Pashto &amp; English AI draft assistant grounded in approved business info · History saved in Firestore
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setNewThreadOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-[#0A2A66] hover:bg-slate-50 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Test Chat
          </button>
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0A2A66] text-white text-xs font-semibold hover:bg-[#071E4A] cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5" />
              WhatsApp Settings
            </button>
          )}
        </div>
      </div>

      {/* Honest Integration & Dry-Run Status Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-4 py-3 rounded-lg bg-[#EEF2F9] border border-[#0A2A66]/20 text-xs text-slate-700">
        <div className="flex items-start gap-2.5">
          <Info className="w-4 h-4 text-[#0A2A66] shrink-0 mt-0.5" />
          <span>
            <strong>Integration Status: Not Connected.</strong> No live WhatsApp messages are sent during development/testing. Your existing Business App number{' '}
            <strong className="font-mono">{data.settings.whatsapp}</strong> remains active and untouched (Coexistence-ready).
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 shrink-0 pl-6 lg:pl-0">
          <StatusText
            label={whatsappSettings.aiGlobalEnabled ? 'Global AI: On' : 'Global AI: Off'}
            tone={whatsappSettings.aiGlobalEnabled ? 'emerald' : 'slate'}
          />
          <StatusText
            label={serverStatus?.dryRunMode === false ? 'Dry-Run Off (Check Env)' : 'Dry-Run Lock Active'}
            tone="amber"
          />
          <StatusText
            label={serverStatus?.hasGeminiKey ? 'AI Server Ready' : 'AI Key Missing'}
            tone={serverStatus?.hasGeminiKey ? 'royal' : 'amber'}
          />
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg w-fit max-w-full overflow-x-auto">
        {(['All', 'AI Draft Queue', 'Human Handover', 'Resolved'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
              filter === tab ? 'bg-[#0A2A66] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Two-pane Inbox */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Thread List */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden max-h-[640px] overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">No conversations in this queue.</div>
          ) : (
            filtered.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedId(t.id)}
                className={`w-full text-left p-4 transition-colors cursor-pointer ${
                  activeThread?.id === t.id ? 'bg-[#EEF2F9]' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 truncate">{t.customerName}</span>
                  <span className="text-[11px] text-slate-500 whitespace-nowrap">{t.lastUpdated}</span>
                </div>
                <div className="text-xs text-slate-600 truncate mt-0.5">{t.topic}</div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <StatusText
                    label={t.status}
                    tone={t.status === 'Resolved' ? 'emerald' : t.status === 'Human Handover' ? 'royal' : 'amber'}
                  />
                  <span className="text-[11px] font-mono text-slate-400">
                    {t.language ? `${t.language} · ` : ''}
                    {t.phone}
                  </span>
                </div>
              </button>
            ))
          )}
        </div>

        {/* Active Conversation */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl flex flex-col min-h-[580px] overflow-hidden">
          {!activeThread ? (
            <div className="p-12 text-center text-sm text-slate-500 my-auto">
              Select a support conversation to inspect messages and handle handover.
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="px-5 py-4 border-b border-slate-200 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-display font-bold text-[#0A2A66]">
                        {activeThread.customerName}
                      </h2>
                      {activeThread.language && (
                        <span className="text-[11px] font-medium text-[#0A2A66] bg-[#EEF2F9] px-2 py-0.5 rounded">
                          {activeThread.language}
                        </span>
                      )}
                      {activeThread.coexistenceMode && (
                        <span className="text-[11px] font-medium text-[#0B7A3E] bg-emerald-50 px-2 py-0.5 rounded">
                          Coexistence
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 font-mono">
                      {activeThread.phone} · Assigned: {activeThread.assignedTo}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleThreadAI(activeThread.id, !threadAiEnabled)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium cursor-pointer whitespace-nowrap ${
                        threadAiEnabled
                          ? 'border-[#0B7A3E]/30 text-[#0B7A3E] bg-emerald-50/50'
                          : 'border-slate-200 text-slate-600 bg-slate-50'
                      }`}
                    >
                      <Bot className="w-3.5 h-3.5" />
                      AI: {threadAiEnabled ? 'Enabled' : 'Paused'}
                    </button>
                    {activeThread.status !== 'Human Handover' && activeThread.status !== 'Resolved' && (
                      <button
                        type="button"
                        onClick={() => takeOverThread(activeThread.id, 'Manual operator takeover')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0A2A66] text-white text-xs font-semibold hover:bg-[#071E4A] cursor-pointer whitespace-nowrap"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        Take Over
                      </button>
                    )}
                    {activeThread.status !== 'Resolved' && (
                      <button
                        type="button"
                        onClick={() => resolveThread(activeThread.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-[#0B7A3E] hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Resolve
                      </button>
                    )}
                  </div>
                </div>

                {/* Policy window & AI Draft bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
                    <StatusText
                      label={windowOpen ? '24h Customer Window Open' : '24h Window Closed (Template Required)'}
                      tone={windowOpen ? 'emerald' : 'amber'}
                    />
                    {activeThread.handoverReason && (
                      <span className="text-[#9A7B16]">Reason: {activeThread.handoverReason}</span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      aria-label="AI Draft Language"
                      value={draftLanguage}
                      onChange={(e) => setDraftLanguage(e.target.value as 'auto' | WhatsAppLanguage)}
                      className="px-2 py-1 text-[11px] bg-white border border-slate-200 rounded-md text-slate-700"
                    >
                      <option value="auto">Auto Lang</option>
                      <option value="Urdu">Urdu (اردو)</option>
                      <option value="Pashto">Pashto (پښتو)</option>
                      <option value="English">English</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleGenerateAiDraft}
                      disabled={aiLoading || !whatsappSettings.aiGlobalEnabled || !threadAiEnabled}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#FBF8EC] border border-[#D4AF37]/60 text-[#7A5F0A] text-xs font-semibold hover:bg-[#F5EED2] disabled:opacity-45 cursor-pointer whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {aiLoading ? 'Drafting...' : 'Generate AI Draft'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Handover Alert */}
              {handoverAlert && (
                <div className="mx-5 mt-4 p-3 rounded-lg bg-[#FBF8EC] border border-[#D4AF37]/60 flex flex-wrap items-center justify-between gap-3 text-xs text-[#7A5F0A]">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      <strong>Human Handover Recommended:</strong> {handoverAlert}
                    </span>
                  </div>
                  {activeThread.status !== 'Human Handover' && (
                    <button
                      type="button"
                      onClick={() => {
                        takeOverThread(activeThread.id, handoverAlert);
                        setHandoverAlert(null);
                      }}
                      className="px-2.5 py-1 rounded bg-[#0A2A66] text-white text-[11px] font-semibold cursor-pointer"
                    >
                      Assign to Owner/Staff
                    </button>
                  )}
                </div>
              )}

              {/* Messages */}
              <div className="flex-1 p-5 space-y-4 overflow-y-auto bg-[#F9FAFC] max-h-[420px]">
                {activeThread.messages.map((m) => {
                  const isStaff = m.sender === 'staff';
                  const isRtl = m.language === 'Urdu' || m.language === 'Pashto';
                  const src = sourceLabel(m.source);
                  return (
                    <div
                      key={m.id}
                      className={`max-w-[85%] rounded-xl p-3.5 border text-sm ${
                        m.sender === 'customer'
                          ? 'bg-white border-slate-200 text-slate-900 mr-auto'
                          : m.sender === 'ai_draft'
                          ? 'bg-[#FBF8EC] border-[#D4AF37]/45 text-slate-900 ml-auto'
                          : 'bg-[#0A2A66] border-[#0A2A66] text-white ml-auto'
                      }`}
                    >
                      <div
                        className={`text-[11px] font-medium mb-1 flex flex-wrap items-center justify-between gap-3 ${
                          isStaff ? 'text-blue-200' : 'text-slate-500'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <span>{m.authorName}</span>
                          {src && <span className="opacity-80">· {src}</span>}
                          {m.language && <span className="opacity-80">· {m.language}</span>}
                        </span>
                        <span className="font-mono">{m.timestamp}</span>
                      </div>
                      <p
                        dir={isRtl ? 'rtl' : 'ltr'}
                        className={`leading-relaxed whitespace-pre-wrap ${isRtl ? 'font-urdu text-[15px] leading-loose' : ''}`}
                      >
                        {m.text}
                      </p>
                      {(m.note || m.deliveryStatus || m.failureReason) && (
                        <div
                          className={`text-[11px] mt-2 pt-1.5 border-t flex flex-wrap items-center justify-between gap-2 ${
                            isStaff
                              ? 'border-white/15 text-blue-200/90'
                              : m.sender === 'ai_draft'
                              ? 'border-[#D4AF37]/30 text-[#9A7B16]'
                              : 'border-slate-100 text-slate-500'
                          }`}
                        >
                          <span className="flex-1 min-w-[140px]">
                            {m.failureReason ? `Error: ${m.failureReason}` : m.note || ''}
                          </span>
                          {renderDeliveryStatus(m.deliveryStatus, isStaff)}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Manual Reply Composer */}
              <form onSubmit={handleSaveReply} className="p-4 border-t border-slate-200 bg-white space-y-2.5">
                <textarea
                  rows={2}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write manual reply in Urdu, Pashto, or English (no real message is transmitted in dry-run mode)..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500">
                    Dry-Run mode enforces WhatsApp 24h policy before queueing any outbound preview.
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={!replyText.trim()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-[#0A2A66] hover:bg-slate-50 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Save Draft
                    </button>
                    <button
                      type="button"
                      disabled={!replyText.trim() || previewSending}
                      onClick={handleDryRunSendPreview}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0A2A66] text-white text-xs font-semibold hover:bg-[#071E4A] disabled:opacity-40 cursor-pointer whitespace-nowrap"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {previewSending ? 'Checking...' : 'Validate & Queue (Dry Run)'}
                    </button>
                  </div>
                </div>
              </form>
            </>
          )}
        </div>
      </div>

      {/* Local Test Conversation Modal */}
      <Modal
        open={newThreadOpen}
        onClose={() => setNewThreadOpen(false)}
        title="New Local Test Conversation"
        subtitle="Safely test Urdu, Pashto, or English AI drafts without sending real WhatsApp messages"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleCreateTestThread} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Customer Name</label>
              <input
                type="text"
                required
                value={testName}
                onChange={(e) => setTestName(e.target.value)}
                placeholder="e.g., Bilal Ahmad"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">Phone Number</label>
              <input
                type="text"
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
                placeholder="0300-1234567"
                className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Language</label>
            <select
              value={testLang}
              onChange={(e) => setTestLang(e.target.value as WhatsAppLanguage)}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
            >
              <option value="Urdu">Urdu (اردو)</option>
              <option value="Pashto">Pashto (پښتو)</option>
              <option value="English">English</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700">Simulated Customer Message</label>
            <textarea
              rows={3}
              required
              dir={testLang === 'English' ? 'ltr' : 'rtl'}
              value={testMessage}
              onChange={(e) => setTestMessage(e.target.value)}
              placeholder={
                testLang === 'Pashto'
                  ? 'سلام، ستاسو دفتر چیرته دی او ادائیګي څنګه کیږي؟'
                  : testLang === 'Urdu'
                  ? 'السلام علیکم، آپ کا دفتر کہاں ہے اور قسطوں کا طریقہ کار کیا ہے؟'
                  : 'Assalam o Alaikum, where is your office located and what payment methods do you accept?'
              }
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setNewThreadOpen(false)}
              className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#0A2A66] text-white text-xs font-semibold hover:bg-[#071E4A] cursor-pointer"
            >
              Create Test Chat
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
