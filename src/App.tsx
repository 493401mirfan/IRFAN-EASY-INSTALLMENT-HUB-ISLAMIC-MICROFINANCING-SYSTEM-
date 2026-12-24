/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { LogOut, ShieldAlert } from 'lucide-react';
import { LoginGate } from './components/auth/LoginGate';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { ERPShell } from './components/layout/ERPShell';
import { AccountingView } from './components/modules/AccountingView';
import { AuditLogsView } from './components/modules/AuditLogsView';
import { CustomersView } from './components/modules/CustomersView';
import { DashboardView } from './components/modules/DashboardView';
import { FinancingView } from './components/modules/FinancingView';
import { GoogleTasksView } from './components/modules/GoogleTasksView';
import { InstallmentsView } from './components/modules/InstallmentsView';
import { IslamicDocsView } from './components/modules/IslamicDocsView';
import { ProductsView } from './components/modules/ProductsView';
import { ReceiptsView } from './components/modules/ReceiptsView';
import { RemindersView } from './components/modules/RemindersView';
import { ReportsView } from './components/modules/ReportsView';
import { SettingsBackupView } from './components/modules/SettingsBackupView';
import { StaffView } from './components/modules/StaffView';
import { WhatsAppSettingsView } from './components/modules/WhatsAppSettingsView';
import { WhatsAppSupportView } from './components/modules/WhatsAppSupportView';
import { ERPProvider, useERP } from './context/ERPContext';
import { ModuleId } from './types/erp';

function ERPAppContent() {
  const {
    isLoading,
    authReady,
    firebaseUser,
    userProfile,
    offlineDemoMode,
    setOfflineDemoMode,
    connectionStatus,
    connectionError,
    signOutUser,
  } = useERP();
  const [activeModule, setActiveModule] = useState<ModuleId>(ModuleId.Dashboard);

  if (isLoading || !authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F6FA] p-6">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-[#0A2A66] border-t-[#D4AF37] rounded-full animate-spin mx-auto" />
          <div className="text-sm font-display font-semibold text-[#0A2A66]">
            Loading Irfan Easy Installment Hub ERP...
          </div>
          <div className="text-xs text-slate-500">
            Checking Firebase Auth, Cloud Firestore &amp; local IndexedDB
          </div>
        </div>
      </div>
    );
  }

  // Real Firebase Auth gate (unless user explicitly chooses Local Offline Demo Mode)
  if (!firebaseUser && !offlineDemoMode) {
    return (
      <LoginGate
        connectionStatus={connectionStatus}
        connectionError={connectionError}
        onContinueOffline={() => setOfflineDemoMode(true)}
      />
    );
  }

  // Authenticated user awaiting Owner role approval
  if (firebaseUser && userProfile && (userProfile.role === 'Pending' || userProfile.status !== 'Active')) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F6FA] p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-7 text-center space-y-4">
          <ShieldAlert className="w-10 h-10 text-[#9A7B16] mx-auto" />
          <h1 className="text-lg font-display font-bold text-[#0A2A66]">
            Staff Approval Pending
          </h1>
          <p className="text-xs text-slate-600 leading-relaxed">
            Your Firebase account (<strong>{firebaseUser.email}</strong>) is authenticated with status <strong>{userProfile.status}</strong> and role <strong>{userProfile.role}</strong>.
            For security, customer CNICs and financial ledgers remain locked until the Owner approves your role in Cloud Firestore (<span className="font-mono">users/{firebaseUser.uid}</span>).
          </p>
          <div className="flex flex-col sm:flex-row gap-2 justify-center pt-2">
            <button
              type="button"
              onClick={signOutUser}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#0A2A66] text-white text-xs font-semibold hover:bg-[#071E4A] cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const renderModule = () => {
    switch (activeModule) {
      case ModuleId.Dashboard:
        return <DashboardView onNavigate={setActiveModule} />;
      case ModuleId.Customers:
        return <CustomersView />;
      case ModuleId.Products:
        return <ProductsView />;
      case ModuleId.Financing:
        return <FinancingView />;
      case ModuleId.Installments:
        return <InstallmentsView />;
      case ModuleId.Receipts:
        return <ReceiptsView />;
      case ModuleId.WhatsAppSupport:
        return <WhatsAppSupportView onOpenSettings={() => setActiveModule(ModuleId.WhatsAppSettings)} />;
      case ModuleId.WhatsAppSettings:
        return <WhatsAppSettingsView />;
      case ModuleId.Reminders:
        return <RemindersView />;
      case ModuleId.GoogleTasks:
        return <GoogleTasksView />;
      case ModuleId.Accounting:
        return <AccountingView />;
      case ModuleId.Reports:
        return <ReportsView />;
      case ModuleId.IslamicDocs:
        return <IslamicDocsView />;
      case ModuleId.Staff:
        return <StaffView />;
      case ModuleId.AuditLogs:
        return <AuditLogsView />;
      case ModuleId.Settings:
        return <SettingsBackupView />;
      default:
        return <DashboardView onNavigate={setActiveModule} />;
    }
  };

  return (
    <ERPShell activeModule={activeModule} onNavigate={setActiveModule}>
      {renderModule()}
    </ERPShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ERPProvider>
        <ERPAppContent />
      </ERPProvider>
    </ErrorBoundary>
  );
}
