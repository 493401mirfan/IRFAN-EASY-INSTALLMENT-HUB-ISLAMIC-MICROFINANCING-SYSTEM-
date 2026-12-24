import React, { useMemo } from 'react';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useERP } from '../../context/ERPContext';
import { InstallmentStatus, PaymentMethod } from '../../types/erp';
import { downloadCSV, formatPKR, getTodayISO, maskCnic } from '../../utils/formatters';

export const ReportsView: React.FC = () => {
  const { data, permissions, notify } = useERP();

  const methodData = useMemo(() => {
    const totals: Record<PaymentMethod, number> = {
      [PaymentMethod.Cash]: 0,
      [PaymentMethod.JazzCash]: 0,
      [PaymentMethod.EasyPaisa]: 0,
      [PaymentMethod.BankTransfer]: 0,
    };
    for (const p of data.payments) {
      totals[p.method] += p.amount;
    }
    return Object.entries(totals).map(([method, amount]) => ({ method, amount }));
  }, [data.payments]);

  const agingRows = useMemo(() => {
    const list: {
      agreementNo: string;
      customerName: string;
      dueDate: string;
      amount: number;
      status: InstallmentStatus;
    }[] = [];
    for (const agr of data.agreements) {
      for (const row of agr.schedule) {
        if (row.status === InstallmentStatus.Overdue || row.status === InstallmentStatus.DueToday) {
          list.push({
            agreementNo: agr.agreementNo,
            customerName: agr.customerName,
            dueDate: row.dueDate,
            amount: Math.max(0, row.amountDueManual - row.amountPaid),
            status: row.status,
          });
        }
      }
    }
    return list;
  }, [data.agreements]);

  const guardExport = (fn: () => void) => {
    if (!permissions.canExportReports) {
      notify('error', 'Your active Role Preview does not have export permission.');
      return;
    }
    fn();
  };

  const exports = [
    {
      title: 'Customers & Guarantors Register',
      count: `${data.customers.length} rows`,
      action: () =>
        downloadCSV(
          `irfan-customers-${getTodayISO()}.csv`,
          ['ID', 'Name', 'Father Name', 'CNIC', 'Phone', 'Area', 'Status', 'Guarantor', 'Guarantor Phone'],
          data.customers.map((c) => [
            c.id,
            c.fullName,
            c.fatherName,
            maskCnic(c.cnic, permissions.canViewUnmaskedCnic),
            c.phone,
            c.villageArea,
            c.status,
            c.guarantor.fullName,
            c.guarantor.phone,
          ])
        ),
    },
    {
      title: 'Products & Inventory Report',
      count: `${data.products.length} rows`,
      action: () =>
        downloadCSV(
          `irfan-inventory-${getTodayISO()}.csv`,
          ['SKU', 'Name', 'Category', 'Brand', 'Stock', 'Cost (PKR)', 'Cash Ref Price (PKR)', 'Status'],
          data.products.map((p) => [p.sku, p.name, p.category, p.brand, p.stockQty, p.unitCostManual, p.cashPriceManual, p.status])
        ),
    },
    {
      title: 'Financing Agreements Register',
      count: `${data.agreements.length} rows`,
      action: () =>
        downloadCSV(
          `irfan-agreements-${getTodayISO()}.csv`,
          ['Agreement #', 'Mode', 'Customer', 'Product', 'Cost', 'Agreed Price', 'Advance', 'Remaining (Manual)', 'Monthly (Manual)', 'Tenure', 'Status'],
          data.agreements.map((a) => [
            a.agreementNo,
            a.mode,
            a.customerName,
            a.productName,
            a.costPriceManual,
            a.agreedPriceManual,
            a.advanceManual,
            a.remainingBalanceManual,
            a.monthlyInstallmentManual,
            a.tenureMonthsManual,
            a.status,
          ])
        ),
    },
    {
      title: 'Immutable Payments Ledger',
      count: `${data.payments.length} rows`,
      action: () =>
        downloadCSV(
          `irfan-payments-${getTodayISO()}.csv`,
          ['Receipt #', 'Type', 'Date', 'Agreement #', 'Customer', 'Installment #', 'Method', 'Reference', 'Amount (PKR)', 'Collected By'],
          data.payments.map((p) => [
            p.receiptNo,
            p.type,
            p.paymentDate,
            p.agreementNo,
            p.customerName,
            p.installmentNo,
            p.method,
            p.referenceNo,
            p.amount,
            p.collectedBy,
          ])
        ),
    },
    {
      title: 'Cash Book Ledger',
      count: `${data.cashBook.length} rows`,
      action: () =>
        downloadCSV(
          `irfan-cashbook-${getTodayISO()}.csv`,
          ['Entry #', 'Date', 'Direction', 'Category', 'Account', 'Amount (PKR)', 'Description', 'Recorded By'],
          data.cashBook.map((e) => [e.entryNo, e.date, e.direction, e.category, e.account, e.amount, e.description, e.recordedBy])
        ),
    },
    {
      title: 'Audit Activity Log',
      count: `${data.auditLogs.length} rows`,
      action: () =>
        downloadCSV(
          `irfan-audit-logs-${getTodayISO()}.csv`,
          ['Log ID', 'Timestamp', 'Actor', 'Role', 'Module', 'Action', 'Target', 'Summary'],
          data.auditLogs.map((l) => [l.id, l.timestamp, l.actorName, l.actorRole, l.module, l.action, l.targetId, l.summary])
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-xl font-display font-bold text-[#0A2A66]">
            Reports, Analytics &amp; Export
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Download Excel-compatible CSV spreadsheets or print formatted PDF summaries directly from browser
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0A2A66] text-white text-xs font-semibold hover:bg-[#071E4A] cursor-pointer whitespace-nowrap"
        >
          <Printer className="w-4 h-4" />
          Print / Save PDF Summary
        </button>
      </div>

      {/* Printable Header */}
      <div className="hidden print-only border-b-2 border-[#0A2A66] pb-3 mb-4">
        <h2 className="text-lg font-display font-bold text-[#0A2A66]">{data.settings.businessName}</h2>
        <p className="text-xs text-slate-600">
          {data.settings.location} · Portfolio Report ({getTodayISO()}) · DEMO Dataset
        </p>
      </div>

      {/* Export Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 no-print">
        {exports.map((ex) => (
          <div key={ex.title} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-[#0A2A66]">
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                <h2 className="text-sm font-display font-bold">{ex.title}</h2>
              </div>
              <p className="text-xs text-slate-500 mt-1 font-mono">{ex.count} · UTF-8 CSV (Excel ready)</p>
            </div>
            <button
              type="button"
              onClick={() => guardExport(ex.action)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-[#0A2A66] hover:bg-slate-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download CSV
            </button>
          </div>
        ))}
      </section>

      {/* Channel Collection Chart */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 print-surface">
        <h2 className="text-base font-display font-bold text-[#0A2A66] mb-1">
          Net Posted Collections by Payment Channel
        </h2>
        <p className="text-xs text-slate-500 mb-4">Sum of immutable payment and reversal entries stored locally</p>
        <div className="h-[250px] w-full min-w-0">
          <ResponsiveContainer width="100%" height={250} minWidth={0}>
            <BarChart data={methodData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="method" tick={{ fill: '#475569', fontSize: 12 }} axisLine={{ stroke: '#CBD5E1' }} tickLine={false} />
              <YAxis tick={{ fill: '#64748B', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
              <Tooltip formatter={(value) => formatPKR(Number(value))} />
              <Bar dataKey="amount" fill="#0A2A66" radius={[4, 4, 0, 0]} maxBarSize={56} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Overdue / Aging Summary */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden print-surface">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h2 className="text-sm font-display font-bold text-[#0A2A66]">Due Today &amp; Overdue Aging Snapshot</h2>
        </div>
        {agingRows.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">Zero overdue installments in ledger.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-xs text-slate-500 text-left">
                  <th className="py-2.5 px-5 font-medium">Agreement</th>
                  <th className="py-2.5 px-4 font-medium">Customer</th>
                  <th className="py-2.5 px-4 font-medium">Due Date</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-5 font-medium text-right">Remaining Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {agingRows.map((row, idx) => (
                  <tr key={`${row.agreementNo}-${idx}`}>
                    <td className="py-2.5 px-5 font-mono text-xs text-[#0A2A66]">{row.agreementNo}</td>
                    <td className="py-2.5 px-4 text-xs text-slate-900">{row.customerName}</td>
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-600">{row.dueDate}</td>
                    <td className="py-2.5 px-4 text-xs font-medium text-red-700">{row.status}</td>
                    <td className="py-2.5 px-5 font-mono tabular-nums text-xs font-semibold text-right text-slate-900">
                      {formatPKR(row.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
