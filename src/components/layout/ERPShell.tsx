import React, { useState } from 'react';
import {
  Bell,
  BookOpen,
  ClipboardList,
  FileCheck2,
  FileSpreadsheet,
  LayoutDashboard,
  ListTodo,
  Menu,
  MessageSquareText,
  Package,
  Receipt,
  Scale,
  Settings,
  Settings2,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { ModuleId, StaffRole } from '../../types/erp';
import { BrandMark } from '../common/BrandMark';
import { OwnerAvatar } from '../common/OwnerAvatar';

interface NavGroup {
  label: string;
  items: { id: ModuleId; label: string; icon: React.ComponentType<{ className?: string }> }[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Core Operations',
    items: [
      { id: ModuleId.Dashboard, label: 'Dashboard', icon: LayoutDashboard },
      { id: ModuleId.Customers, label: 'Customers', icon: Users },
      { id: ModuleId.Products, label: 'Products & Stock', icon: Package },
      { id: ModuleId.Financing, label: 'Financing', icon: FileCheck2 },
      { id: ModuleId.Installments, label: 'Installments', icon: Wallet },
      { id: ModuleId.Receipts, label: 'Digital Receipts', icon: Receipt },
    ],
  },
  {
    label: 'Communications',
    items: [
      { id: ModuleId.WhatsAppSupport, label: 'WhatsApp Support', icon: MessageSquareText },
      { id: ModuleId.WhatsAppSettings, label: 'WhatsApp Settings', icon: Settings2 },
      { id: ModuleId.Reminders, label: 'Reminders', icon: Bell },
      { id: ModuleId.GoogleTasks, label: 'Google Tasks', icon: ListTodo },
    ],
  },
  {
    label: 'Finance & Governance',
    items: [
      { id: ModuleId.Accounting, label: 'Cash Book', icon: BookOpen },
      { id: ModuleId.Reports, label: 'Reports & Export', icon: FileSpreadsheet },
      { id: ModuleId.IslamicDocs, label: 'Islamic Docs', icon: Scale },
      { id: ModuleId.Staff, label: 'Staff & Roles', icon: ShieldCheck },
      { id: ModuleId.AuditLogs, label: 'Audit Logs', icon: ClipboardList },
      { id: ModuleId.Settings, label: 'Settings & Backup', icon: Settings },
    ],
  },
];

const MODULE_TITLES: Record<ModuleId, string> = {
  [ModuleId.Dashboard]: 'Executive Dashboard',
  [ModuleId.Customers]: 'Customer Management & KYC',
  [ModuleId.Products]: 'Products & Inventory',
  [ModuleId.Financing]: 'Financing Applications & Agreements',
  [ModuleId.Installments]: 'Installment Schedules & Collection',
  [ModuleId.Receipts]: 'Digital Receipts & Sharing',
  [ModuleId.WhatsAppSupport]: 'WhatsApp AI Support & Handover',
  [ModuleId.WhatsAppSettings]: 'WhatsApp Integration Settings',
  [ModuleId.Reminders]: 'Payment Reminders & Notifications',
  [ModuleId.GoogleTasks]: 'Google Tasks',
  [ModuleId.Accounting]: 'Accounting & Cash Book',
  [ModuleId.Reports]: 'Reports, Analytics & Export',
  [ModuleId.Staff]: 'Staff Accounts, Roles & Permissions',
  [ModuleId.IslamicDocs]: 'Islamic Financing Documentation',
  [ModuleId.AuditLogs]: 'Audit Logs & Activity History',
  [ModuleId.Settings]: 'Business Settings, Backup & Restore',
};

interface ERPShellProps {
  activeModule: ModuleId;
  onNavigate: (module: ModuleId) => void;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}

export const ERPShell: React.FC<ERPShellProps> = ({ activeModule, onNavigate, headerAction, children }) => {
  const {
    activeRole,
    setActiveRole,
    data,
    toasts,
    dismissToast,
    dbError,
    firebaseUser,
    userProfile,
    setOfflineDemoMode,
    connectionStatus,
    isCloudSynced,
    firestoreSyncing,
    cloudSaving,
    refreshFromFirestore,
    signOutUser,
  } = useERP();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSelect = (id: ModuleId) => {
    onNavigate(id);
    setMobileMenuOpen(false);
  };

  const unreadThreads = data.supportThreads.filter((t) => t.unread).length;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0A2A66] text-white">
      {/* Brand Lockup */}
      <div className="px-5 py-5 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3">
          <BrandMark size={40} className="shrink-0" />
          <div className="min-w-0">
            <div className="font-display font-bold text-sm tracking-tight text-white leading-tight truncate">
              IRFAN HUB ERP
            </div>
            <div className="text-[11px] text-[#D4AF37] font-medium truncate mt-0.5">
              Islamic Microfinancing
            </div>
          </div>
        </div>
        <div className="font-urdu text-[13px] text-[#F1D97A] text-right mt-2 leading-loose">
          {data.settings.taglineUrdu}
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Main Navigation">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <div className="px-3 mb-1.5 text-[11px] font-medium text-blue-200/70">
              {group.label}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeModule === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer text-left ${
                      isActive
                        ? 'bg-white/14 text-white border border-[#D4AF37]/50'
                        : 'text-blue-100/80 hover:bg-white/8 hover:text-white border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#D4AF37]' : 'text-blue-200/75'}`} />
                      <span className="truncate whitespace-nowrap">{item.label}</span>
                    </span>
                    {item.id === ModuleId.WhatsAppSupport && unreadThreads > 0 && (
                      <span className="text-[11px] font-mono tabular-nums text-[#D4AF37] shrink-0">
                        {unreadThreads}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Owner Profile Footer in Sidebar */}
      <div className="px-4 py-3.5 border-t border-white/10 shrink-0 bg-[#071E4A]/70">
        <div className="flex items-center gap-2.5">
          <OwnerAvatar className="w-9 h-9 rounded-lg object-cover object-top shrink-0 border border-[#D4AF37]/40" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white truncate">
              {firebaseUser && userProfile ? userProfile.displayName : data.settings.ownerName}
            </div>
            <div className="text-[11px] text-blue-200/75 truncate">
              {firebaseUser && userProfile ? `${userProfile.role} · Cloud` : `Sardheri · ${data.settings.whatsapp}`}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F4F6FA] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[264px] shrink-0 h-screen sticky top-0 no-print border-r border-[#071E4A]">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-out Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden no-print flex">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-[272px] max-w-[82vw] h-full z-10 flex flex-col">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="absolute top-3 right-3 z-20 p-2 rounded-lg text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 lg:px-7 h-16 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#0A2A66] hover:bg-slate-100 cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-500 whitespace-nowrap">
                <span className="hidden sm:inline">Irfan Easy Installment Hub</span>
                <span className="hidden sm:inline" aria-hidden="true">/</span>
                <span className="text-[#0A2A66] font-semibold truncate">{MODULE_TITLES[activeModule]}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {firebaseUser && userProfile ? (
              <>
                <span className="hidden md:inline text-xs font-medium text-[#0B7A3E] whitespace-nowrap">
                  {userProfile.role}
                </span>
                <button
                  type="button"
                  disabled={firestoreSyncing}
                  onClick={refreshFromFirestore}
                  className="px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-md text-[#0A2A66] hover:bg-slate-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {firestoreSyncing ? 'Syncing...' : 'Sync Cloud'}
                </button>
                <button
                  type="button"
                  onClick={signOutUser}
                  className="px-2.5 py-1.5 text-xs font-medium bg-[#0A2A66] text-white rounded-md hover:bg-[#071E4A] cursor-pointer whitespace-nowrap"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <>
                <label className="hidden md:flex items-center gap-2 text-xs text-slate-500 whitespace-nowrap shrink-0">
                  <span>Role Preview:</span>
                  <select
                    value={activeRole}
                    onChange={(e) => setActiveRole(e.target.value as StaffRole)}
                    className="text-xs font-medium text-[#0A2A66] bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20 cursor-pointer"
                  >
                    {Object.values(StaffRole).map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={() => setOfflineDemoMode(false)}
                  className="px-3 py-1.5 text-xs font-semibold bg-[#0A2A66] text-white rounded-md hover:bg-[#071E4A] cursor-pointer whitespace-nowrap"
                >
                  Firebase Login
                </button>
              </>
            )}
            {headerAction}
          </div>
        </header>

        {/* Honest Environment Notice Strip */}
        <div className="bg-[#EEF2F9] border-b border-slate-200/90 px-4 lg:px-7 py-1.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] text-slate-700 no-print">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            {firebaseUser && isCloudSynced ? (
              <span className="font-semibold text-[#0B7A3E]">
                {cloudSaving ? 'Saving to Cloud Firestore...' : 'Cloud Firestore Connected & Verified'}
              </span>
            ) : (
              <span className="font-semibold text-[#9A7B16]">
                {firebaseUser ? `Firebase Auth Active (${connectionStatus})` : 'Local Offline Mode (IndexedDB DEMO)'}
              </span>
            )}
            <span aria-hidden="true">·</span>
            <span>Manual Entry Only (No Automatic Calculator)</span>
          </div>
          <div className="text-slate-600">
            WhatsApp Cloud API &amp; Auto-Backup Scheduler: <span className="font-medium text-[#9A7B16]">Not Connected</span>
          </div>
        </div>

        {dbError && (
          <div className="mx-4 lg:mx-7 mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 no-print">
            Database / Sync notice: {dbError}
          </div>
        )}

        {/* Viewport */}
        <main className="flex-1 p-4 lg:p-7 max-w-[1440px] w-full mx-auto">
          {children}
        </main>

        {/* Quiet Institutional Footer */}
        <footer className="px-4 lg:px-7 py-4 border-t border-slate-200 bg-white text-xs text-slate-500 flex flex-col sm:flex-row sm:items-center justify-between gap-2 no-print">
          <span>
            {data.settings.businessName} — {data.settings.location}
          </span>
          <span className="font-mono tabular-nums">
            WhatsApp: {data.settings.whatsapp} · Owner: {data.settings.ownerName}
          </span>
        </footer>
      </div>

      {/* Toast Notifications */}
      <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-full pointer-events-none no-print px-4 sm:px-0">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start justify-between gap-3 px-4 py-3 rounded-lg border text-xs font-medium shadow-lg bg-white ${
              t.type === 'success'
                ? 'border-[#0B7A3E]/30 text-[#0B7A3E]'
                : t.type === 'error'
                ? 'border-red-300 text-red-800'
                : 'border-[#0A2A66]/25 text-[#0A2A66]'
            }`}
          >
            <span>{t.text}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
