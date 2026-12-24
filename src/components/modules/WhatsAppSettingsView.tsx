import React, { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Copy,
  FileText,
  KeyRound,
  Lock,
  RefreshCw,
  Save,
  ShieldCheck,
  Smartphone,
  Webhook,
  AlertTriangle,
} from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { WhatsAppLanguage, WhatsAppReminderTemplate } from '../../types/erp';
import { StatusText } from '../common/StatusText';

interface ServerWhatsAppStatus {
  connected: boolean;
  credentialsComplete: boolean;
  hasAccessToken: boolean;
  hasAppSecret: boolean;
  hasVerifyToken: boolean;
  hasPhoneNumberId: boolean;
  hasWabaId: boolean;
  hasGeminiKey: boolean;
  graphApiVersion: string;
  dryRunMode: boolean;
  webhookPath: string;
  coexistenceStatus: string;
  requiredMetaPermissions: string[];
  webhookFields: string[];
}

interface VerifiedWebhookEvent {
  id: string;
  receivedAt: string;
  kind: 'incoming_message' | 'coexistence_echo' | 'delivery_status' | 'other';
  from?: string;
  waMessageId?: string;
  status?: 'sent' | 'delivered' | 'read' | 'failed';
  preview: string;
}

export const WhatsAppSettingsView: React.FC = () => {
  const {
    data,
    permissions,
    whatsappSettings,
    whatsappTemplates,
    updateWhatsAppSettings,
    updateWhatsAppTemplate,
    notify,
  } = useERP();

  const [serverStatus, setServerStatus] = useState<ServerWhatsAppStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [webhookEvents, setWebhookEvents] = useState<VerifiedWebhookEvent[]>([]);
  const [eventsNote, setEventsNote] = useState<string>('');

  const [form, setForm] = useState(whatsappSettings);
  const [editingTemplate, setEditingTemplate] = useState<WhatsAppReminderTemplate | null>(null);

  useEffect(() => {
    setForm(whatsappSettings);
  }, [whatsappSettings]);

  const loadDiagnostics = useCallback(async () => {
    setStatusLoading(true);
    setStatusError(null);
    try {
      const [statusRes, eventsRes] = await Promise.all([
        fetch('/api/whatsapp/status'),
        fetch('/api/whatsapp/webhook-events'),
      ]);
      if (!statusRes.ok) {
        throw new Error(`Status endpoint returned HTTP ${statusRes.status}`);
      }
      const statusJson = (await statusRes.json()) as ServerWhatsAppStatus;
      setServerStatus(statusJson);

      if (eventsRes.ok) {
        const eventsJson = (await eventsRes.json()) as {
          events?: VerifiedWebhookEvent[];
          note?: string;
        };
        setWebhookEvents(Array.isArray(eventsJson.events) ? eventsJson.events : []);
        setEventsNote(eventsJson.note || '');
      }
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Unable to reach backend status route.');
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDiagnostics();
  }, [loadDiagnostics]);

  const webhookFullUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${serverStatus?.webhookPath || '/api/whatsapp/webhook'}`
      : '/api/whatsapp/webhook';

  const handleCopy = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify('success', `${label} copied to clipboard.`);
    } catch {
      notify('error', `Could not copy ${label}.`);
    }
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (!permissions.canEditSettings) {
      notify('error', 'Only the Owner role can update WhatsApp integration settings.');
      return;
    }
    updateWhatsAppSettings({
      ...form,
      // Keep safety lock enforced when server dry-run is active
      dryRunOnly: serverStatus?.dryRunMode ?? true ? true : form.dryRunOnly,
    });
  };

  const handleSaveTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTemplate) return;
    if (!permissions.canEditSettings && !permissions.canApproveAgreement) {
      notify('error', 'Only Owner or Branch Manager can edit reminder templates.');
      return;
    }
    updateWhatsAppTemplate(editingTemplate);
    setEditingTemplate(null);
  };

  const envRows = [
    {
      name: 'WHATSAPP_ACCESS_TOKEN',
      present: serverStatus?.hasAccessToken,
      purpose: 'System User permanent token with WhatsApp messaging permission',
    },
    {
      name: 'WHATSAPP_APP_SECRET',
      present: serverStatus?.hasAppSecret,
      purpose: 'Used strictly on the server to verify X-Hub-Signature-256 HMAC webhooks',
    },
    {
      name: 'WHATSAPP_VERIFY_TOKEN',
      present: serverStatus?.hasVerifyToken,
      purpose: 'Secret handshake token matched during Meta GET webhook verification',
    },
    {
      name: 'WHATSAPP_PHONE_NUMBER_ID',
      present: serverStatus?.hasPhoneNumberId,
      purpose: 'Meta Cloud API Phone Number ID linked to your approved Business number',
    },
    {
      name: 'WHATSAPP_BUSINESS_ACCOUNT_ID',
      present: serverStatus?.hasWabaId,
      purpose: 'WhatsApp Business Account (WABA) ID for template and webhook routing',
    },
    {
      name: 'GEMINI_API_KEY',
      present: serverStatus?.hasGeminiKey,
      purpose: 'Powers server-side Urdu, Pashto, and English AI support drafts',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-bold text-[#0A2A66]">
            WhatsApp Business Cloud API &amp; AI Settings
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Official Meta Cloud API readiness, Coexistence protection for {data.settings.whatsapp}, webhook verification, and AI guardrails
          </p>
        </div>
        <button
          type="button"
          onClick={loadDiagnostics}
          disabled={statusLoading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-[#0A2A66] hover:bg-slate-50 disabled:opacity-50 cursor-pointer self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${statusLoading ? 'animate-spin' : ''}`} />
          Refresh Readiness
        </button>
      </div>

      {/* Honest Operational Status Banner */}
      <div className="bg-white border border-[#D4AF37]/60 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#FBF8EC] border border-[#D4AF37]/40 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5 text-[#9A7B16]" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-sm font-display font-bold text-[#0A2A66]">
                Integration Status: Not Connected (Live Sending Disabled)
              </span>
              <StatusText label="Dry-Run Safety Lock Active" tone="amber" />
            </div>
            <p className="text-xs text-slate-600 leading-relaxed max-w-3xl">
              No real WhatsApp messages are transmitted during development or testing. All credentials stay server-side only (never stored in browser code or Firestore). Do not mark this integration operational until Meta credentials are added, the webhook handshake succeeds, and a real test message is verified.
            </p>
            {statusError && (
              <p className="text-xs text-red-700 font-medium">
                Diagnostic error: {statusError}
              </p>
            )}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 shrink-0 text-xs border-t lg:border-t-0 lg:border-l border-slate-100 pt-3 lg:pt-0 lg:pl-5">
          <div>
            <div className="text-slate-500">Graph API</div>
            <div className="font-mono font-semibold text-[#0A2A66]">
              {serverStatus?.graphApiVersion || 'v21.0'}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Credentials</div>
            <div className="font-semibold text-[#9A7B16]">
              {serverStatus?.credentialsComplete ? 'Present (Untested)' : 'Incomplete'}
            </div>
          </div>
        </div>
      </div>

      {/* Coexistence + Security Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* WhatsApp Business App Coexistence */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[#0B7A3E]" />
              <h2 className="text-sm font-display font-bold text-[#0A2A66]">
                WhatsApp Business App Coexistence
              </h2>
            </div>
            <StatusText label="Number Protected" tone="emerald" />
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Your existing WhatsApp Business number <strong className="font-mono text-[#0A2A66]">{data.settings.whatsapp}</strong> has{' '}
            <strong>not</strong> been disconnected, migrated, or replaced. The backend webhook is prepared for Meta{' '}
            <strong>Coexistence</strong> (<span className="font-mono">smb_message_echoes</span> and{' '}
            <span className="font-mono">smb_app_state_sync</span>) so replies sent directly from your mobile WhatsApp Business app remain synchronized once eligible onboarding completes.
          </p>
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1.5 text-xs text-slate-700">
            <div className="font-semibold text-[#0A2A66]">Eligibility &amp; Provider Requirements</div>
            <ul className="list-disc pl-4 space-y-1 text-slate-600">
              <li>Subject to Meta Coexistence regional and account eligibility via Embedded Signup.</li>
              <li>Requires Meta Business Manager verification and WhatsApp Business app version supported by Meta.</li>
              <li>Never disconnect your existing Business App before completing verified Coexistence onboarding.</li>
            </ul>
          </div>
        </div>

        {/* Security Boundaries */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#0A2A66]" />
              <h2 className="text-sm font-display font-bold text-[#0A2A66]">
                Zero-Secret Frontend &amp; Policy Safeguards
              </h2>
            </div>
            <StatusText label="Server-Side Only" tone="royal" />
          </div>
          <ul className="space-y-2 text-xs text-slate-700">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#0B7A3E] shrink-0 mt-0.5" />
              <span>Access tokens and app secrets are <strong>never</strong> accepted, displayed, or saved in browser UI forms.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#0B7A3E] shrink-0 mt-0.5" />
              <span>Incoming Meta webhooks require timing-safe <span className="font-mono">X-Hub-Signature-256</span> HMAC-SHA256 verification.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#0B7A3E] shrink-0 mt-0.5" />
              <span>Outside the 24-hour customer service window, free-form messages are blocked; only manually approved Utility templates are permitted.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#0B7A3E] shrink-0 mt-0.5" />
              <span>AI assistant strictly avoids inventing prices, installment quotes, payment statuses, or financing approvals.</span>
            </li>
          </ul>
        </div>
      </div>

      {/* Webhook & External Credentials Checklist */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#0A2A66]" />
            <h2 className="text-sm font-display font-bold text-[#0A2A66]">
              Required Server Credentials &amp; Webhook Setup
            </h2>
          </div>
          <span className="text-[11px] text-slate-500">
            Configure secrets exclusively in <strong>Settings &rarr; Secrets</strong> (environment variables)
          </span>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="border border-slate-200 rounded-lg p-3.5 bg-slate-50/70 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0A2A66]">
                <Webhook className="w-3.5 h-3.5" />
                Meta Callback URL (Webhook Endpoint)
              </div>
              <div className="flex items-center gap-2">
                <code className="flex-1 text-[11px] font-mono bg-white border border-slate-200 rounded px-2.5 py-1.5 text-slate-800 truncate">
                  {webhookFullUrl}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopy('Webhook URL', webhookFullUrl)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-200 bg-white text-[11px] font-medium text-[#0A2A66] hover:bg-slate-50 cursor-pointer shrink-0"
                >
                  <Copy className="w-3 h-3" />
                  Copy
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                Subscribe fields: <span className="font-mono">{(serverStatus?.webhookFields || ['messages', 'smb_message_echoes', 'smb_app_state_sync']).join(', ')}</span>
              </p>
            </div>

            <div className="border border-slate-200 rounded-lg p-3.5 bg-slate-50/70 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0A2A66]">
                <ShieldCheck className="w-3.5 h-3.5" />
                Required Meta App Permissions
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1 pt-0.5">
                {(serverStatus?.requiredMetaPermissions || [
                  'whatsapp_business_messaging',
                  'whatsapp_business_management',
                  'business_management',
                ]).map((perm) => (
                  <span key={perm} className="font-mono text-[11px] text-slate-700 bg-white border border-slate-200 rounded px-2 py-0.5">
                    {perm}
                  </span>
                ))}
              </div>
              <p className="text-[11px] text-slate-500">
                Set <span className="font-mono">WHATSAPP_DRY_RUN=&quot;true&quot;</span> during setup. Change only after real Meta webhook and test verification succeed.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-500">
                  <th className="py-2.5 px-4 font-medium">Environment Variable</th>
                  <th className="py-2.5 px-4 font-medium">Server Status</th>
                  <th className="py-2.5 px-4 font-medium">Purpose</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {envRows.map((row) => (
                  <tr key={row.name}>
                    <td className="py-2.5 px-4 font-mono font-medium text-[#0A2A66] whitespace-nowrap">
                      {row.name}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <StatusText
                        label={row.present ? 'Configured' : 'Missing'}
                        tone={row.present ? 'emerald' : 'amber'}
                      />
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{row.purpose}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Admin Controls & Approved Business Knowledge Base */}
      <form onSubmit={handleSaveSettings} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Bot className="w-4 h-4 text-[#0A2A66]" />
            <h2 className="text-sm font-display font-bold text-[#0A2A66]">
              AI Assistant Controls &amp; Approved Business Knowledge
            </h2>
          </div>
          {!permissions.canEditSettings && (
            <StatusText label="Read-Only (Owner Only)" tone="slate" />
          )}
        </div>

        <div className="p-5 space-y-5">
          {/* Toggles */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="flex items-start gap-2.5 p-3.5 rounded-lg border border-slate-200 bg-slate-50/50 cursor-pointer">
              <input
                type="checkbox"
                checked={form.aiGlobalEnabled}
                disabled={!permissions.canEditSettings}
                onChange={(e) => setForm((f) => ({ ...f, aiGlobalEnabled: e.target.checked }))}
                className="mt-0.5 accent-[#0A2A66]"
              />
              <div className="text-xs">
                <div className="font-semibold text-slate-900">Enable AI Reply Drafts</div>
                <div className="text-slate-500">Global switch for Urdu, Pashto &amp; English draft generation.</div>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-3.5 rounded-lg border border-slate-200 bg-slate-50/50 cursor-pointer">
              <input
                type="checkbox"
                checked={form.autoHandoverOnPriceOrApproval}
                disabled={!permissions.canEditSettings}
                onChange={(e) => setForm((f) => ({ ...f, autoHandoverOnPriceOrApproval: e.target.checked }))}
                className="mt-0.5 accent-[#0A2A66]"
              />
              <div className="text-xs">
                <div className="font-semibold text-slate-900">Force Human Handover</div>
                <div className="text-slate-500">Escalate pricing, payment status, or approval queries to staff.</div>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-3.5 rounded-lg border border-slate-200 bg-slate-50/50 cursor-pointer">
              <input
                type="checkbox"
                checked={form.allowOnlyApprovedTemplatesOutside24h}
                disabled={!permissions.canEditSettings}
                onChange={(e) => setForm((f) => ({ ...f, allowOnlyApprovedTemplatesOutside24h: e.target.checked }))}
                className="mt-0.5 accent-[#0A2A66]"
              />
              <div className="text-xs">
                <div className="font-semibold text-slate-900">Enforce 24-Hour Policy</div>
                <div className="text-slate-500">Require approved Utility templates outside the 24h window.</div>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-3.5 rounded-lg border border-slate-200 bg-slate-50/50 cursor-pointer">
              <input
                type="checkbox"
                checked={form.coexistencePreferred}
                disabled={!permissions.canEditSettings}
                onChange={(e) => setForm((f) => ({ ...f, coexistencePreferred: e.target.checked }))}
                className="mt-0.5 accent-[#0A2A66]"
              />
              <div className="text-xs">
                <div className="font-semibold text-slate-900">Keep Business App Coexistence</div>
                <div className="text-slate-500">Preserve existing mobile WhatsApp Business app alongside Cloud API.</div>
              </div>
            </label>

            <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/50 space-y-1.5">
              <label className="block text-xs font-semibold text-slate-900">Default AI Language</label>
              <select
                value={form.defaultLanguage}
                disabled={!permissions.canEditSettings}
                onChange={(e) =>
                  setForm((f) => ({ ...f, defaultLanguage: e.target.value as 'auto' | WhatsAppLanguage }))
                }
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
              >
                <option value="auto">Auto-Detect (Urdu / Pashto / English)</option>
                <option value="Urdu">Urdu (اردو)</option>
                <option value="Pashto">Pashto (پښتو)</option>
                <option value="English">English</option>
              </select>
            </div>

            <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/50 space-y-1.5">
              <label className="block text-xs font-semibold text-slate-900">Owner Handover Phone</label>
              <input
                type="text"
                value={form.ownerEscalationPhone}
                disabled={!permissions.canEditSettings}
                onChange={(e) => setForm((f) => ({ ...f, ownerEscalationPhone: e.target.value }))}
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
              />
            </div>
          </div>

          {/* Approved Knowledge Base Textareas */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#0A2A66]">
                Approved Business Hours
              </label>
              <textarea
                rows={2}
                value={form.businessHours}
                disabled={!permissions.canEditSettings}
                onChange={(e) => setForm((f) => ({ ...f, businessHours: e.target.value }))}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#0A2A66]">
                Approved Location &amp; Contact Notes
              </label>
              <textarea
                rows={2}
                value={form.approvedLocationNotes}
                disabled={!permissions.canEditSettings}
                onChange={(e) => setForm((f) => ({ ...f, approvedLocationNotes: e.target.value }))}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#0A2A66]">
                Approved Islamic Installment Policy (No Pricing/Calculators)
              </label>
              <textarea
                rows={3}
                value={form.approvedInstallmentPolicy}
                disabled={!permissions.canEditSettings}
                onChange={(e) => setForm((f) => ({ ...f, approvedInstallmentPolicy: e.target.value }))}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#0A2A66]">
                Approved Payment &amp; Receipt Procedures
              </label>
              <textarea
                rows={3}
                value={form.approvedPaymentProcedures}
                disabled={!permissions.canEditSettings}
                onChange={(e) => setForm((f) => ({ ...f, approvedPaymentProcedures: e.target.value }))}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <span className="text-[11px] text-slate-500">
              Changes save to Cloud Firestore (<span className="font-mono">whatsappSettings/default</span>) and local IndexedDB cache.
            </span>
            {permissions.canEditSettings && (
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0A2A66] text-white text-xs font-semibold hover:bg-[#071E4A] cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Save WhatsApp Settings
              </button>
            )}
          </div>
        </div>
      </form>

      {/* Utility Reminder Templates */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#0A2A66]" />
            <h2 className="text-sm font-display font-bold text-[#0A2A66]">
              WhatsApp Utility Payment Reminder Templates (Manual Approval Required)
            </h2>
          </div>
          <span className="text-[11px] text-slate-500">
            Urdu, Pashto &amp; English templates must be submitted for Meta Utility review
          </span>
        </div>

        <div className="divide-y divide-slate-100">
          {whatsappTemplates.map((tpl) => {
            const isEditing = editingTemplate?.id === tpl.id;
            return (
              <div key={tpl.id} className="p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    <span className="font-bold text-[#0A2A66]">{tpl.title}</span>
                    <span className="font-mono text-slate-500">{tpl.metaTemplateName}</span>
                    <span className="text-slate-500">{tpl.language} · {tpl.category}</span>
                    <StatusText
                      label={tpl.approvalStatus}
                      tone={tpl.approvalStatus === 'Approved Locally' ? 'emerald' : 'amber'}
                    />
                  </div>
                  {(permissions.canEditSettings || permissions.canApproveAgreement) && !isEditing && (
                    <button
                      type="button"
                      onClick={() => setEditingTemplate(tpl)}
                      className="px-3 py-1 rounded-md border border-slate-200 text-xs font-medium text-[#0A2A66] hover:bg-slate-50 cursor-pointer"
                    >
                      Edit Template
                    </button>
                  )}
                </div>

                {isEditing ? (
                  <form onSubmit={handleSaveTemplate} className="space-y-3 bg-slate-50 border border-slate-200 rounded-lg p-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-slate-700">Meta Template Name</label>
                        <input
                          type="text"
                          value={editingTemplate.metaTemplateName}
                          onChange={(e) =>
                            setEditingTemplate((prev) =>
                              prev ? { ...prev, metaTemplateName: e.target.value } : prev
                            )
                          }
                          className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-slate-700">Approval Status</label>
                        <select
                          value={editingTemplate.approvalStatus}
                          onChange={(e) =>
                            setEditingTemplate((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    approvalStatus: e.target.value as WhatsAppReminderTemplate['approvalStatus'],
                                  }
                                : prev
                            )
                          }
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                        >
                          <option value="Draft">Draft</option>
                          <option value="Pending Owner Approval">Pending Owner Approval</option>
                          <option value="Approved Locally">Approved Locally</option>
                          <option value="Pending Meta Review">Pending Meta Review</option>
                        </select>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-700">
                        Message Body (variables: {'{{1}}'} Customer, {'{{2}}'} Agreement, {'{{3}}'} Installment #, {'{{4}}'} Amount, {'{{5}}'} Due Date)
                      </label>
                      <textarea
                        rows={3}
                        dir={editingTemplate.language === 'English' ? 'ltr' : 'rtl'}
                        value={editingTemplate.bodyText}
                        onChange={(e) =>
                          setEditingTemplate((prev) =>
                            prev ? { ...prev, bodyText: e.target.value } : prev
                          )
                        }
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingTemplate(null)}
                        className="px-3 py-1.5 rounded-md border border-slate-200 bg-white text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-3.5 py-1.5 rounded-md bg-[#0A2A66] text-white text-xs font-semibold hover:bg-[#071E4A] cursor-pointer"
                      >
                        Save Template
                      </button>
                    </div>
                  </form>
                ) : (
                  <p
                    dir={tpl.language === 'English' ? 'ltr' : 'rtl'}
                    className={`text-xs text-slate-700 leading-relaxed bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 ${
                      tpl.language === 'English' ? '' : 'font-urdu text-[13px] leading-loose'
                    }`}
                  >
                    {tpl.bodyText}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Diagnostic Verified Webhook Events */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Webhook className="w-4 h-4 text-[#0A2A66]" />
            <h2 className="text-sm font-display font-bold text-[#0A2A66]">
              Recent HMAC-Verified Webhook Events
            </h2>
          </div>
          <span className="text-[11px] text-slate-500">In-memory diagnostic feed (masked phone numbers)</span>
        </div>
        {webhookEvents.length === 0 ? (
          <div className="p-8 text-center space-y-1">
            <p className="text-xs font-medium text-slate-700">No verified Meta webhook events received yet.</p>
            <p className="text-[11px] text-slate-500">
              {eventsNote || 'Once Meta verifies your callback URL and delivers a signed event, masked summaries will appear here.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-500">
                  <th className="py-2.5 px-4 font-medium">Received</th>
                  <th className="py-2.5 px-4 font-medium">Event Type</th>
                  <th className="py-2.5 px-4 font-medium">Sender (Masked)</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-4 font-medium">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {webhookEvents.map((ev) => (
                  <tr key={ev.id}>
                    <td className="py-2.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                      {new Date(ev.receivedAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-[#0A2A66] whitespace-nowrap">{ev.kind}</td>
                    <td className="py-2.5 px-4 font-mono text-slate-600 whitespace-nowrap">{ev.from || '—'}</td>
                    <td className="py-2.5 px-4 whitespace-nowrap">{ev.status || '—'}</td>
                    <td className="py-2.5 px-4 text-slate-700">{ev.preview}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
