import React, { useMemo, useState } from 'react';
import {
  Eye,
  FileText,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  Upload,
  UserCheck,
} from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { Customer, CustomerDocument } from '../../types/erp';
import {
  formatCnicInput,
  formatShortDate,
  isValidCnic,
  isValidPakPhone,
  maskCnic,
} from '../../utils/formatters';
import { Modal } from '../common/Modal';
import { SignaturePad } from '../common/SignaturePad';
import { StatusText } from '../common/StatusText';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

export const CustomersView: React.FC = () => {
  const { data, permissions, addCustomer, updateCustomer, notify } = useERP();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | Customer['status']>('All');
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // New Customer Form State
  const [fullName, setFullName] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [cnic, setCnic] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [address, setAddress] = useState('');
  const [villageArea, setVillageArea] = useState('Sardheri, Charsadda');
  const [occupation, setOccupation] = useState('');
  const [monthlyIncomeText, setMonthlyIncomeText] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | undefined>(undefined);
  const [gName, setGName] = useState('');
  const [gFather, setGFather] = useState('');
  const [gCnic, setGCnic] = useState('');
  const [gPhone, setGPhone] = useState('');
  const [gRelation, setGRelation] = useState('');
  const [gAddress, setGAddress] = useState('');
  const [gOccupation, setGOccupation] = useState('');
  const [notes, setNotes] = useState('');

  const selectedCustomer = useMemo(
    () => data.customers.find((c) => c.id === selectedCustomerId) || null,
    [data.customers, selectedCustomerId]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.customers.filter((c) => {
      if (statusFilter !== 'All' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.fatherName.toLowerCase().includes(q) ||
        c.cnic.includes(q) ||
        c.phone.includes(q) ||
        c.villageArea.toLowerCase().includes(q)
      );
    });
  }, [data.customers, search, statusFilter]);

  const resetForm = () => {
    setFullName('');
    setFatherName('');
    setCnic('');
    setPhone('');
    setWhatsapp('');
    setAddress('');
    setVillageArea('Sardheri, Charsadda');
    setOccupation('');
    setMonthlyIncomeText('');
    setPhotoDataUrl(undefined);
    setSignatureDataUrl(undefined);
    setGName('');
    setGFather('');
    setGCnic('');
    setGPhone('');
    setGRelation('');
    setGAddress('');
    setGOccupation('');
    setNotes('');
    setFormError(null);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_500_000) {
      setFormError('Customer photo must be under 1.5 MB for local offline storage.');
      return;
    }
    try {
      const url = await readFileAsDataUrl(file);
      setPhotoDataUrl(url);
      setFormError(null);
    } catch {
      setFormError('Failed to process selected image.');
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!fullName.trim() || !fatherName.trim()) {
      setFormError('Full name and father/husband name are required.');
      return;
    }
    if (!isValidCnic(cnic)) {
      setFormError('Customer CNIC must follow Pakistan format: XXXXX-XXXXXXX-X (13 digits).');
      return;
    }
    if (!isValidPakPhone(phone)) {
      setFormError('Please enter a valid mobile number (10–13 digits).');
      return;
    }
    if (!gName.trim() || !isValidCnic(gCnic)) {
      setFormError('Guarantor full name and valid CNIC (XXXXX-XXXXXXX-X) are required.');
      return;
    }

    const res = addCustomer({
      fullName: fullName.trim(),
      fatherName: fatherName.trim(),
      cnic: cnic.trim(),
      phone: phone.trim(),
      whatsapp: whatsapp.trim() || phone.trim(),
      address: address.trim(),
      villageArea: villageArea.trim(),
      occupation: occupation.trim() || 'Not specified',
      monthlyIncomeText: monthlyIncomeText.trim() || 'Declared manually',
      status: 'Pending KYC',
      photoDataUrl,
      signatureDataUrl,
      guarantor: {
        fullName: gName.trim(),
        fatherName: gFather.trim(),
        cnic: gCnic.trim(),
        phone: gPhone.trim(),
        relation: gRelation.trim() || 'Guarantor',
        address: gAddress.trim(),
        occupation: gOccupation.trim(),
      },
      documents: [],
      notes: notes.trim(),
    });

    if (!res.ok) {
      setFormError(res.error || 'Could not save customer.');
      return;
    }

    resetForm();
    setShowAddModal(false);
  };

  const handleAttachDoc = async (
    customer: Customer,
    docType: CustomerDocument['type'],
    label: string,
    file?: File
  ) => {
    if (!file) return;
    if (file.size > 1_500_000) {
      notify('error', 'Document size must be under 1.5 MB for IndexedDB demo storage.');
      return;
    }
    const dataUrl = await readFileAsDataUrl(file);
    const newDoc: CustomerDocument = {
      id: `DOC-${Date.now()}`,
      label,
      type: docType,
      fileName: file.name,
      dataUrl,
      uploadedAt: new Date().toISOString().slice(0, 10),
    };
    updateCustomer(customer.id, { documents: [...customer.documents, newDoc] });
  };

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-bold text-[#0A2A66]">
            Customer Directory &amp; KYC Vault
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {data.customers.length} total records · Duplicate CNIC &amp; mobile protection enabled · DEMO data
          </p>
        </div>
        <button
          type="button"
          disabled={!permissions.canCreateCustomer}
          onClick={() => {
            resetForm();
            setShowAddModal(true);
          }}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#0A2A66] text-white text-xs font-semibold hover:bg-[#071E4A] disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Register Customer
        </button>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, CNIC, mobile, or village..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {(['All', 'Verified', 'Pending KYC', 'Restricted'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === st ? 'bg-white text-[#0A2A66] shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Privacy Notice when restricted role active */}
      {!permissions.canViewUnmaskedCnic && (
        <div className="flex items-center gap-2 text-xs text-[#9A7B16] bg-[#FBF8EC] border border-[#D4AF37]/40 rounded-lg px-4 py-2.5">
          <Lock className="w-4 h-4 shrink-0" />
          <span>
            Privacy Mode active for current role preview: Full CNIC digits and private KYC documents are masked/locked.
          </span>
        </div>
      )}

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-slate-600">No customers match your current search or filter.</p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setStatusFilter('All');
              }}
              className="mt-3 text-xs font-medium text-[#0A2A66] hover:underline cursor-pointer"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500 text-left">
                  <th className="py-3 px-5 font-medium">Customer</th>
                  <th className="py-3 px-4 font-medium">CNIC</th>
                  <th className="py-3 px-4 font-medium">Phone / Area</th>
                  <th className="py-3 px-4 font-medium">Guarantor</th>
                  <th className="py-3 px-4 font-medium">Docs</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-5">
                      <div className="flex items-center gap-3">
                        {c.photoDataUrl ? (
                          <img
                            src={c.photoDataUrl}
                            alt={c.fullName}
                            className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-lg bg-[#0A2A66]/10 text-[#0A2A66] font-display font-bold text-xs flex items-center justify-center shrink-0">
                            {c.fullName
                              .split(' ')
                              .map((w) => w[0])
                              .slice(0, 2)
                              .join('')
                              .toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">{c.fullName}</div>
                          <div className="text-xs text-slate-500 truncate">S/D of {c.fatherName}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                      {maskCnic(c.cnic, permissions.canViewUnmaskedCnic)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-mono tabular-nums text-xs text-slate-800 whitespace-nowrap">{c.phone}</div>
                      <div className="text-xs text-slate-500 truncate max-w-[180px]">{c.villageArea}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-xs font-medium text-slate-800">{c.guarantor.fullName}</div>
                      <div className="text-[11px] text-slate-500">{c.guarantor.relation}</div>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600">
                      {c.documents.length} files
                    </td>
                    <td className="py-3 px-4">
                      <StatusText
                        label={c.status}
                        tone={c.status === 'Verified' ? 'emerald' : c.status === 'Pending KYC' ? 'amber' : 'crimson'}
                      />
                    </td>
                    <td className="py-3 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedCustomerId(c.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 text-xs font-medium text-[#0A2A66] hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Open KYC
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Customer Modal */}
      <Modal
        open={showAddModal}
        onClose={() => setShowAddModal(false)}
        title="Register New Customer & Guarantor"
        subtitle="CNIC format and duplicate records are validated before saving locally."
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleCreate} className="space-y-5">
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Customer Full Name *</span>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Father / Husband Name *</span>
              <input
                type="text"
                required
                value={fatherName}
                onChange={(e) => setFatherName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">CNIC (XXXXX-XXXXXXX-X) *</span>
              <input
                type="text"
                required
                placeholder="17101-1234567-1"
                value={cnic}
                onChange={(e) => setCnic(formatCnicInput(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Mobile Number *</span>
              <input
                type="text"
                required
                placeholder="0300-1234567"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">WhatsApp Number</span>
              <input
                type="text"
                placeholder="Same as mobile if blank"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Village / Area</span>
              <input
                type="text"
                value={villageArea}
                onChange={(e) => setVillageArea(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
              />
            </label>
            <label className="block space-y-1 sm:col-span-2">
              <span className="text-xs font-medium text-slate-700">Full Street Address</span>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Occupation</span>
              <input
                type="text"
                value={occupation}
                onChange={(e) => setOccupation(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Declared Monthly Income (Text)</span>
              <input
                type="text"
                placeholder="e.g. PKR 60,000 (Business)"
                value={monthlyIncomeText}
                onChange={(e) => setMonthlyIncomeText(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
              />
            </label>
          </div>

          {/* Photo Upload */}
          <div className="pt-3 border-t border-slate-200">
            <div className="text-xs font-semibold text-[#0A2A66] mb-2">Customer Photograph (Optional)</div>
            <div className="flex items-center gap-4">
              {photoDataUrl ? (
                <img src={photoDataUrl} alt="Preview" className="w-14 h-14 rounded-lg object-cover border border-slate-200" />
              ) : (
                <div className="w-14 h-14 rounded-lg bg-slate-100 border border-dashed border-slate-300 flex items-center justify-center text-slate-400">
                  <Upload className="w-5 h-5" />
                </div>
              )}
              <input type="file" accept="image/*" onChange={handlePhotoUpload} className="text-xs text-slate-600" />
            </div>
          </div>

          {/* Guarantor Section */}
          <div className="pt-3 border-t border-slate-200 space-y-3">
            <div className="text-sm font-display font-bold text-[#0A2A66]">Guarantor (Zamin) Information</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Guarantor Full Name *</span>
                <input
                  type="text"
                  required
                  value={gName}
                  onChange={(e) => setGName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Guarantor CNIC *</span>
                <input
                  type="text"
                  required
                  placeholder="17101-1234567-1"
                  value={gCnic}
                  onChange={(e) => setGCnic(formatCnicInput(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Guarantor Phone</span>
                <input
                  type="text"
                  value={gPhone}
                  onChange={(e) => setGPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Relationship</span>
                <input
                  type="text"
                  placeholder="e.g. Brother, Neighbor, Colleague"
                  value={gRelation}
                  onChange={(e) => setGRelation(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Guarantor Father Name</span>
                <input
                  type="text"
                  value={gFather}
                  onChange={(e) => setGFather(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Guarantor Occupation</span>
                <input
                  type="text"
                  value={gOccupation}
                  onChange={(e) => setGOccupation(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
                />
              </label>
              <label className="block space-y-1 sm:col-span-2">
                <span className="text-xs font-medium text-slate-700">Guarantor Address</span>
                <input
                  type="text"
                  value={gAddress}
                  onChange={(e) => setGAddress(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
                />
              </label>
            </div>
          </div>

          {/* Signature Capture */}
          <div className="pt-3 border-t border-slate-200 space-y-2">
            <div className="text-sm font-display font-bold text-[#0A2A66]">Customer Digital Signature</div>
            <SignaturePad
              initialDataUrl={signatureDataUrl}
              onSave={(url) => {
                setSignatureDataUrl(url);
                notify('info', 'Signature captured on form.');
              }}
              onClear={() => setSignatureDataUrl(undefined)}
            />
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Internal Notes</span>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
            />
          </label>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowAddModal(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg bg-[#0A2A66] text-white text-xs font-semibold hover:bg-[#071E4A] cursor-pointer"
            >
              Save Customer Profile
            </button>
          </div>
        </form>
      </Modal>

      {/* Customer KYC Detail Modal */}
      <Modal
        open={Boolean(selectedCustomer)}
        onClose={() => setSelectedCustomerId(null)}
        title={selectedCustomer?.fullName || 'Customer Details'}
        subtitle={
          selectedCustomer
            ? `${selectedCustomer.id} · Registered ${formatShortDate(selectedCustomer.createdAt)} · ${selectedCustomer.villageArea}`
            : ''
        }
        maxWidth="max-w-3xl"
      >
        {selectedCustomer && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-slate-200">
              <div className="flex items-center gap-4">
                {selectedCustomer.photoDataUrl ? (
                  <img
                    src={selectedCustomer.photoDataUrl}
                    alt={selectedCustomer.fullName}
                    className="w-16 h-16 rounded-xl object-cover border border-slate-200"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-xl bg-[#0A2A66] text-[#D4AF37] font-display font-bold text-lg flex items-center justify-center">
                    {selectedCustomer.fullName
                      .split(' ')
                      .map((w) => w[0])
                      .slice(0, 2)
                      .join('')
                      .toUpperCase()}
                  </div>
                )}
                <div className="space-y-0.5 text-sm">
                  <div className="font-mono text-xs text-slate-600">
                    CNIC: {maskCnic(selectedCustomer.cnic, permissions.canViewUnmaskedCnic)}
                  </div>
                  <div className="font-mono text-xs text-slate-600">
                    Mobile: {selectedCustomer.phone} · WhatsApp: {selectedCustomer.whatsapp}
                  </div>
                  <div className="text-xs text-slate-600">{selectedCustomer.occupation} · {selectedCustomer.monthlyIncomeText}</div>
                  <StatusText
                    label={selectedCustomer.status}
                    tone={selectedCustomer.status === 'Verified' ? 'emerald' : selectedCustomer.status === 'Pending KYC' ? 'amber' : 'crimson'}
                  />
                </div>
              </div>

              {permissions.canApproveAgreement && selectedCustomer.status !== 'Verified' && (
                <button
                  type="button"
                  onClick={() => updateCustomer(selectedCustomer.id, { status: 'Verified' })}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B7A3E] text-white text-xs font-semibold hover:bg-[#085E2F] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  Mark KYC Verified
                </button>
              )}
            </div>

            {/* Guarantor */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-[#0A2A66]">Customer Address &amp; Notes</h3>
                <p className="text-sm text-slate-700">{selectedCustomer.address || '—'}</p>
                <p className="text-xs text-slate-500">{selectedCustomer.notes || 'No notes recorded.'}</p>
              </div>
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-[#0A2A66]">Guarantor (Zamin)</h3>
                <div className="text-sm font-medium text-slate-900">
                  {selectedCustomer.guarantor.fullName} ({selectedCustomer.guarantor.relation})
                </div>
                <div className="text-xs font-mono text-slate-600">
                  CNIC: {maskCnic(selectedCustomer.guarantor.cnic, permissions.canViewUnmaskedCnic)} · {selectedCustomer.guarantor.phone}
                </div>
                <div className="text-xs text-slate-500">{selectedCustomer.guarantor.address}</div>
              </div>
            </div>

            {/* Signature */}
            <div className="pt-4 border-t border-slate-200 space-y-2">
              <h3 className="text-xs font-semibold text-[#0A2A66]">Recorded Signature</h3>
              {selectedCustomer.signatureDataUrl ? (
                <img
                  src={selectedCustomer.signatureDataUrl}
                  alt="Customer Signature"
                  className="h-24 border border-slate-200 rounded-lg bg-white p-2"
                />
              ) : (
                <SignaturePad
                  onSave={(url) => updateCustomer(selectedCustomer.id, { signatureDataUrl: url })}
                />
              )}
            </div>

            {/* Private Documents Vault */}
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-[#0A2A66] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#0B7A3E]" />
                  Private Documents Vault (CNIC, Utility Bills, Scans)
                </h3>
                {permissions.canViewPrivateDocs && (
                  <label className="text-xs font-medium text-[#0A2A66] hover:underline cursor-pointer">
                    + Attach Document
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      className="hidden"
                      onChange={(e) => handleAttachDoc(selectedCustomer, 'other', 'Supporting Document', e.target.files?.[0])}
                    />
                  </label>
                )}
              </div>

              {!permissions.canViewPrivateDocs ? (
                <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-600 flex items-center gap-2">
                  <Lock className="w-4 h-4 text-slate-500 shrink-0" />
                  <span>Your active Role Preview does not have permission to view private customer documents.</span>
                </div>
              ) : selectedCustomer.documents.length === 0 ? (
                <p className="text-xs text-slate-500">No documents attached yet. Use &ldquo;+ Attach Document&rdquo; to upload CNIC scans locally.</p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {selectedCustomer.documents.map((doc) => (
                    <div key={doc.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="w-4 h-4 text-[#0A2A66] shrink-0" />
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 truncate">{doc.label}</div>
                          <div className="text-slate-500 font-mono truncate">
                            {doc.fileName} · {doc.uploadedAt}
                          </div>
                        </div>
                      </div>
                      {doc.dataUrl ? (
                        <a
                          href={doc.dataUrl}
                          download={doc.fileName}
                          className="text-[#0A2A66] font-medium hover:underline whitespace-nowrap"
                        >
                          Download
                        </a>
                      ) : (
                        <span className="text-slate-400 whitespace-nowrap">Demo placeholder</span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
