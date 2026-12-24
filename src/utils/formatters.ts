import { RolePermissions, StaffRole } from '../types/erp';

export function formatPKR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `PKR ${safe.toLocaleString('en-PK', { maximumFractionDigits: 0 })}`;
}

export function formatShortDate(dateStr?: string): string {
  if (!dateStr) return '—';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function isValidCnic(cnic: string): boolean {
  return /^\d{5}-\d{7}-\d$/.test(cnic.trim());
}

export function normalizeCnicDigits(cnic: string): string {
  return cnic.replace(/\D/g, '');
}

export function formatCnicInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 13);
  if (digits.length <= 5) return digits;
  if (digits.length <= 12) return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
}

export function maskCnic(cnic: string, allowed: boolean): string {
  if (allowed || !cnic) return cnic;
  const parts = cnic.split('-');
  if (parts.length === 3) {
    return `${parts[0]}-*******-${parts[2]}`;
  }
  return '*****-*******-*';
}

export function isValidPakPhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 13;
}

export function buildWhatsAppManualUrl(phone: string, text: string): string {
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('03')) {
    digits = `92${digits.slice(1)}`;
  } else if (digits.startsWith('3') && digits.length === 10) {
    digits = `92${digits}`;
  }
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function downloadCSV(filename: string, headers: string[], rows: (string | number | boolean | undefined | null)[][]): void {
  const escapeCell = (val: string | number | boolean | undefined | null): string => {
    const str = val === undefined || val === null ? '' : String(val);
    if (str.includes('"') || str.includes(',') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ].join('\r\n');

  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function getRolePermissions(role: StaffRole): RolePermissions {
  switch (role) {
    case StaffRole.Owner:
      return {
        canViewUnmaskedCnic: true,
        canViewPrivateDocs: true,
        canCreateCustomer: true,
        canEditInventory: true,
        canCreateAgreement: true,
        canApproveAgreement: true,
        canRecordPayment: true,
        canReversePayment: true,
        canEditAccounting: true,
        canManageStaff: true,
        canEditSettings: true,
        canRestoreBackup: true,
        canExportReports: true,
      };
    case StaffRole.BranchManager:
      return {
        canViewUnmaskedCnic: true,
        canViewPrivateDocs: true,
        canCreateCustomer: true,
        canEditInventory: true,
        canCreateAgreement: true,
        canApproveAgreement: false,
        canRecordPayment: true,
        canReversePayment: false,
        canEditAccounting: true,
        canManageStaff: false,
        canEditSettings: false,
        canRestoreBackup: false,
        canExportReports: true,
      };
    case StaffRole.FieldCollector:
      return {
        canViewUnmaskedCnic: false,
        canViewPrivateDocs: false,
        canCreateCustomer: true,
        canEditInventory: false,
        canCreateAgreement: false,
        canApproveAgreement: false,
        canRecordPayment: true,
        canReversePayment: false,
        canEditAccounting: false,
        canManageStaff: false,
        canEditSettings: false,
        canRestoreBackup: false,
        canExportReports: false,
      };
    case StaffRole.Accountant:
      return {
        canViewUnmaskedCnic: false,
        canViewPrivateDocs: false,
        canCreateCustomer: false,
        canEditInventory: false,
        canCreateAgreement: false,
        canApproveAgreement: false,
        canRecordPayment: true,
        canReversePayment: true,
        canEditAccounting: true,
        canManageStaff: false,
        canEditSettings: false,
        canRestoreBackup: false,
        canExportReports: true,
      };
    case StaffRole.ShariahCompliance:
      return {
        canViewUnmaskedCnic: true,
        canViewPrivateDocs: true,
        canCreateCustomer: false,
        canEditInventory: false,
        canCreateAgreement: false,
        canApproveAgreement: true,
        canRecordPayment: false,
        canReversePayment: false,
        canEditAccounting: false,
        canManageStaff: false,
        canEditSettings: false,
        canRestoreBackup: false,
        canExportReports: true,
      };
  }
}

export function generateId(prefix: string): string {
  const rand = Math.floor(1000 + Math.random() * 9000);
  const stamp = Date.now().toString().slice(-4);
  return `${prefix}-${stamp}${rand}`;
}

export function getTodayISO(): string {
  return new Date().toISOString().slice(0, 10);
}
