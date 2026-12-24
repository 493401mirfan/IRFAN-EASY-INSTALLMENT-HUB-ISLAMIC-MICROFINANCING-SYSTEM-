import React, { useState } from 'react';
import { Check, Minus, ShieldCheck, UserPlus } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { StaffRole } from '../../types/erp';
import { getRolePermissions, getTodayISO } from '../../utils/formatters';
import { Modal } from '../common/Modal';
import { StatusText } from '../common/StatusText';

const PERMISSION_LABELS: { key: keyof ReturnType<typeof getRolePermissions>; label: string }[] = [
  { key: 'canViewUnmaskedCnic', label: 'View Unmasked CNIC' },
  { key: 'canViewPrivateDocs', label: 'Open Private KYC Documents' },
  { key: 'canCreateCustomer', label: 'Register Customers' },
  { key: 'canEditInventory', label: 'Manage Inventory Stock' },
  { key: 'canCreateAgreement', label: 'Create Financing Drafts' },
  { key: 'canApproveAgreement', label: 'Approve Financing & Shariah' },
  { key: 'canRecordPayment', label: 'Collect Payments' },
  { key: 'canReversePayment', label: 'Post Reversal Entries' },
  { key: 'canEditAccounting', label: 'Edit Cash Book Ledger' },
  { key: 'canExportReports', label: 'Export Reports (CSV)' },
  { key: 'canManageStaff', label: 'Manage Staff Accounts' },
  { key: 'canRestoreBackup', label: 'Restore JSON Backup' },
];

export const StaffView: React.FC = () => {
  const { data, activeRole, setActiveRole, permissions, addStaffMember, toggleStaffStatus } = useERP();
  const [showAdd, setShowAdd] = useState(false);

  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<StaffRole>(StaffRole.FieldCollector);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [branch, setBranch] = useState('LandaiShah Sardheri (Head Office)');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    addStaffMember({
      fullName: fullName.trim(),
      role,
      phone: phone.trim(),
      email: email.trim(),
      branch: branch.trim(),
      status: 'Active',
      joinedDate: getTodayISO(),
    });
    setFullName('');
    setPhone('');
    setEmail('');
    setShowAdd(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-bold text-[#0A2A66]">
            Staff Accounts, Roles &amp; Permissions
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Local RBAC Preview (Demo Mode) — Real server authentication &amp; encrypted sessions require backend deployment
          </p>
        </div>
        <button
          type="button"
          disabled={!permissions.canManageStaff}
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0A2A66] text-white text-xs font-semibold hover:bg-[#071E4A] disabled:opacity-45 cursor-pointer whitespace-nowrap"
        >
          <UserPlus className="w-4 h-4" />
          Add Staff Account
        </button>
      </div>

      {/* Role Preview Switcher */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-700">
          <ShieldCheck className="w-4 h-4 text-[#0B7A3E] shrink-0" />
          <span>
            Switch active <strong>Role Preview</strong> to test CNIC masking, private document gating, and approval controls across all screens:
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {Object.values(StaffRole).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setActiveRole(r)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                activeRole === r
                  ? 'bg-[#0A2A66] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {/* Staff Directory */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h2 className="text-sm font-display font-bold text-[#0A2A66]">Staff Directory (DEMO Accounts)</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-xs text-slate-500 text-left">
                <th className="py-2.5 px-5 font-medium">Name</th>
                <th className="py-2.5 px-4 font-medium">Role</th>
                <th className="py-2.5 px-4 font-medium">Phone / Email</th>
                <th className="py-2.5 px-4 font-medium">Branch</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                <th className="py-2.5 px-5 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.staff.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-5 font-semibold text-slate-900">
                    {s.fullName} {s.isOwner && <span className="text-xs font-normal text-[#9A7B16]">(Owner)</span>}
                  </td>
                  <td className="py-3 px-4 text-xs text-[#0A2A66] font-medium">{s.role}</td>
                  <td className="py-3 px-4">
                    <div className="font-mono text-xs text-slate-700">{s.phone}</div>
                    <div className="text-[11px] text-slate-500">{s.email}</div>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600">{s.branch}</td>
                  <td className="py-3 px-4">
                    <StatusText label={s.status} tone={s.status === 'Active' ? 'emerald' : 'slate'} />
                  </td>
                  <td className="py-3 px-5 text-right">
                    {!s.isOwner && permissions.canManageStaff ? (
                      <button
                        type="button"
                        onClick={() => toggleStaffStatus(s.id)}
                        className="text-xs font-medium text-[#0A2A66] hover:underline cursor-pointer"
                      >
                        {s.status === 'Active' ? 'Deactivate' : 'Activate'}
                      </button>
                    ) : (
                      <span className="text-xs text-slate-400">{s.isOwner ? 'Protected' : 'Read-only'}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Role Permission Matrix */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h2 className="text-sm font-display font-bold text-[#0A2A66]">Role Permission Matrix</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="py-2.5 px-5 text-left font-medium">Permission</th>
                {Object.values(StaffRole).map((r) => (
                  <th key={r} className={`py-2.5 px-3 text-center font-semibold whitespace-nowrap ${activeRole === r ? 'text-[#0A2A66] bg-[#EEF2F9]' : ''}`}>
                    {r}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {PERMISSION_LABELS.map((perm) => (
                <tr key={perm.key}>
                  <td className="py-2.5 px-5 font-medium text-slate-800 whitespace-nowrap">{perm.label}</td>
                  {Object.values(StaffRole).map((r) => {
                    const allowed = getRolePermissions(r)[perm.key];
                    return (
                      <td key={r} className={`py-2.5 px-3 text-center ${activeRole === r ? 'bg-[#EEF2F9]/60' : ''}`}>
                        {allowed ? (
                          <Check className="w-4 h-4 text-[#0B7A3E] mx-auto" />
                        ) : (
                          <Minus className="w-3.5 h-3.5 text-slate-300 mx-auto" />
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Add Demo Staff Account" maxWidth="max-w-md">
        <form onSubmit={handleAdd} className="space-y-4">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Full Name *</span>
            <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Role</span>
            <select value={role} onChange={(e) => setRole(e.target.value as StaffRole)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
              {Object.values(StaffRole).filter((r) => r !== StaffRole.Owner).map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Phone</span>
            <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg" />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Email</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Branch</span>
            <input type="text" value={branch} onChange={(e) => setBranch(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </label>
          <div className="flex justify-end gap-3 pt-2 border-t border-slate-200">
            <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#0A2A66] text-white text-xs font-semibold cursor-pointer">
              Save Staff Account
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
