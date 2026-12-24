import React, { useMemo } from 'react';
import {
  ArrowUpRight,
  CalendarClock,
  FilePlus2,
  MapPin,
  Phone,
  ReceiptText,
  UserPlus,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useERP } from '../../context/ERPContext';
import { AgreementStatus, InstallmentStatus, IslamicMode, ModuleId } from '../../types/erp';
import { formatPKR, formatShortDate } from '../../utils/formatters';
import { OwnerAvatar } from '../common/OwnerAvatar';
import { StatusText } from '../common/StatusText';

interface DashboardViewProps {
  onNavigate: (module: ModuleId) => void;
}

const MODE_COLORS: Record<IslamicMode, string> = {
  [IslamicMode.Murabaha]: '#0A2A66',
  [IslamicMode.Ijarah]: '#0B7A3E',
  [IslamicMode.DiminishingMusharakah]: '#D4AF37',
};

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigate }) => {
  const { data } = useERP();

  // Strictly ledger-summed display values (no calculator formulas)
  const metrics = useMemo(() => {
    const activeAgreements = data.agreements.filter((a) => a.status === AgreementStatus.Active);
    const pendingAgreements = data.agreements.filter((a) => a.status === AgreementStatus.PendingReview);

    const totalReceivableLedger = activeAgreements.reduce((sum, a) => sum + a.remainingBalanceManual, 0);
    const totalCollectedLedger = data.payments.reduce((sum, p) => sum + p.amount, 0);

    let overdueCount = 0;
    let overdueAmount = 0;
    let dueTodayCount = 0;
    const dueQueue: {
      agreementId: string;
      agreementNo: string;
      customerName: string;
      installmentNo: number;
      dueDate: string;
      amountDue: number;
      status: InstallmentStatus;
    }[] = [];

    for (const agr of activeAgreements) {
      for (const row of agr.schedule) {
        if (row.status === InstallmentStatus.Overdue) {
          overdueCount += 1;
          overdueAmount += Math.max(0, row.amountDueManual - row.amountPaid);
          dueQueue.push({
            agreementId: agr.id,
            agreementNo: agr.agreementNo,
            customerName: agr.customerName,
            installmentNo: row.installmentNo,
            dueDate: row.dueDate,
            amountDue: Math.max(0, row.amountDueManual - row.amountPaid),
            status: row.status,
          });
        } else if (row.status === InstallmentStatus.DueToday) {
          dueTodayCount += 1;
          dueQueue.push({
            agreementId: agr.id,
            agreementNo: agr.agreementNo,
            customerName: agr.customerName,
            installmentNo: row.installmentNo,
            dueDate: row.dueDate,
            amountDue: Math.max(0, row.amountDueManual - row.amountPaid),
            status: row.status,
          });
        }
      }
    }

    const totalCashIn = data.cashBook
      .filter((e) => e.direction === 'inflow')
      .reduce((s, e) => s + e.amount, 0);
    const totalCashOut = data.cashBook
      .filter((e) => e.direction === 'outflow')
      .reduce((s, e) => s + e.amount, 0);

    return {
      activeCount: activeAgreements.length,
      pendingCount: pendingAgreements.length,
      totalReceivableLedger,
      totalCollectedLedger,
      overdueCount,
      overdueAmount,
      dueTodayCount,
      dueQueue: dueQueue.slice(0, 6),
      netCashBook: totalCashIn - totalCashOut,
      lowStockCount: data.products.filter((p) => p.status !== 'In Stock').length,
    };
  }, [data]);

  const monthlyChartData = useMemo(() => {
    const months: Record<string, { month: string; Collections: number; Expenses: number }> = {
      '2026-09': { month: 'Sep', Collections: 0, Expenses: 0 },
      '2026-10': { month: 'Oct', Collections: 0, Expenses: 0 },
      '2026-11': { month: 'Nov', Collections: 0, Expenses: 0 },
      '2026-12': { month: 'Dec', Collections: 0, Expenses: 0 },
    };
    for (const p of data.payments) {
      const key = p.paymentDate.slice(0, 7);
      if (months[key]) months[key].Collections += p.amount;
    }
    for (const cb of data.cashBook) {
      if (cb.direction === 'outflow') {
        const key = cb.date.slice(0, 7);
        if (months[key]) months[key].Expenses += cb.amount;
      }
    }
    return Object.values(months);
  }, [data.payments, data.cashBook]);

  const modeMixData = useMemo(() => {
    const counts: Record<IslamicMode, number> = {
      [IslamicMode.Murabaha]: 0,
      [IslamicMode.Ijarah]: 0,
      [IslamicMode.DiminishingMusharakah]: 0,
    };
    for (const agr of data.agreements) {
      counts[agr.mode] += 1;
    }
    return Object.entries(counts).map(([name, value]) => ({
      name,
      value,
      color: MODE_COLORS[name as IslamicMode],
    }));
  }, [data.agreements]);

  return (
    <div className="space-y-6">
      {/* Executive Banner */}
      <section className="bg-[#0A2A66] text-white rounded-xl border border-[#071E4A] p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5 min-w-0">
          <OwnerAvatar className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl object-cover object-top border-2 border-[#D4AF37]/70 shrink-0" />
          <div className="min-w-0 space-y-1.5">
            <div className="text-xs text-[#F1D97A] font-medium">
              Executive Overview · Owner: {data.settings.ownerName}
            </div>
            <h1 className="text-xl sm:text-2xl font-display font-bold tracking-tight text-white [text-wrap:balance]">
              {data.settings.businessName}
            </h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-blue-100/85 pt-0.5">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#D4AF37]" />
                {data.settings.location}
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                <Phone className="w-3.5 h-3.5 text-[#D4AF37]" />
                WhatsApp: {data.settings.whatsapp}
              </span>
            </div>
            <p className="font-urdu text-base text-[#F1D97A] pt-1">
              {data.settings.taglineUrdu}
            </p>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="flex flex-wrap lg:flex-col gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate(ModuleId.Customers)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#D4AF37] text-[#071E4A] text-xs font-bold hover:bg-[#E1C154] transition-colors whitespace-nowrap cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            New Customer
          </button>
          <button
            type="button"
            onClick={() => onNavigate(ModuleId.Financing)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-white/12 text-white border border-white/20 text-xs font-semibold hover:bg-white/20 transition-colors whitespace-nowrap cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            Manual Agreement
          </button>
          <button
            type="button"
            onClick={() => onNavigate(ModuleId.Installments)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#0B7A3E] text-white text-xs font-semibold hover:bg-[#085E2F] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Wallet className="w-3.5 h-3.5" />
            Record Payment
          </button>
        </div>
      </section>

      {/* Primary KPI Row — Full-width 4-column balanced strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="text-xs font-medium text-slate-500">Total Posted Collections (DEMO)</div>
          <div className="text-2xl font-mono font-semibold tabular-nums text-[#0B7A3E] mt-2">
            {formatPKR(metrics.totalCollectedLedger)}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            {data.payments.length} ledger transactions · Immutable history
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="text-xs font-medium text-slate-500">Active Financing Balances (Manual)</div>
          <div className="text-2xl font-mono font-semibold tabular-nums text-[#0A2A66] mt-2">
            {formatPKR(metrics.totalReceivableLedger)}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            {metrics.activeCount} active agreements · {metrics.pendingCount} pending review
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="text-xs font-medium text-slate-500">Overdue Installments</div>
          <div className="text-2xl font-mono font-semibold tabular-nums text-red-700 mt-2">
            {formatPKR(metrics.overdueAmount)}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            {metrics.overdueCount} overdue · {metrics.dueTodayCount} due today · Zero Riba penalty
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="text-xs font-medium text-slate-500">Cash Book Net Position</div>
          <div className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-2">
            {formatPKR(metrics.netCashBook)}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            {data.customers.length} customers · {metrics.lowStockCount} low/out stock items
          </div>
        </div>
      </section>

      {/* Analytics Row */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 bg-white rounded-xl border border-slate-200 p-5 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-display font-bold text-[#0A2A66]">
                Monthly Collections vs. Expenses
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Ledger sums from recorded DEMO payments and cash book outflows (PKR)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(ModuleId.Reports)}
              className="text-xs font-medium text-[#0A2A66] hover:underline inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              Open Reports <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-[260px] w-full min-w-0">
            <ResponsiveContainer width="100%" height={260} minWidth={0}>
              <BarChart data={monthlyChartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month" tick={{ fill: '#64748B', fontSize: 12 }} axisLine={{ stroke: '#CBD5E1' }} tickLine={false} />
                <YAxis
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  formatter={(value) => formatPKR(Number(value))}
                  contentStyle={{ borderRadius: 8, border: '1px solid #CBD5E1', fontSize: 12 }}
                />
                <Bar dataKey="Collections" fill="#0B7A3E" radius={[4, 4, 0, 0]} maxBarSize={42} />
                <Bar dataKey="Expenses" fill="#0A2A66" radius={[4, 4, 0, 0]} maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col">
          <div className="mb-3">
            <h2 className="text-base font-display font-bold text-[#0A2A66]">
              Islamic Financing Modes
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Agreement distribution across Shariah contracts
            </p>
          </div>
          <div className="h-[195px] w-full min-w-0">
            <ResponsiveContainer width="100%" height={195} minWidth={0}>
              <PieChart>
                <Pie
                  data={modeMixData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={78}
                  paddingAngle={2}
                >
                  {modeMixData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #CBD5E1', fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-2 mt-2 border-t border-slate-100 pt-3">
            {modeMixData.map((item) => (
              <div key={item.name} className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-2 text-slate-700">
                  <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: item.color }} />
                  {item.name}
                </span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {item.value} agreements
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Operational Queues */}
      <section className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Due Today & Overdue */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-[#0A2A66]" />
              <h2 className="text-base font-display font-bold text-[#0A2A66]">
                Due Today &amp; Overdue Queue
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(ModuleId.Installments)}
              className="text-xs font-medium text-[#0A2A66] hover:underline whitespace-nowrap cursor-pointer"
            >
              Collect Payments
            </button>
          </div>
          {metrics.dueQueue.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No overdue or due-today installments right now.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs text-slate-500 text-left">
                    <th className="py-2.5 px-5 font-medium">Customer</th>
                    <th className="py-2.5 px-3 font-medium">Due Date</th>
                    <th className="py-2.5 px-3 font-medium text-right">Amount</th>
                    <th className="py-2.5 px-5 font-medium">State</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {metrics.dueQueue.map((item) => (
                    <tr key={`${item.agreementId}-${item.installmentNo}`} className="hover:bg-slate-50/70">
                      <td className="py-3 px-5">
                        <div className="font-medium text-slate-900">{item.customerName}</div>
                        <div className="text-xs font-mono text-slate-500">
                          {item.agreementNo} · #{item.installmentNo}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                        {formatShortDate(item.dueDate)}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-xs font-semibold text-slate-900 text-right whitespace-nowrap">
                        {formatPKR(item.amountDue)}
                      </td>
                      <td className="py-3 px-5">
                        <StatusText
                          label={item.status}
                          tone={item.status === InstallmentStatus.Overdue ? 'crimson' : 'amber'}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Recent Immutable Receipts */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ReceiptText className="w-4 h-4 text-[#0B7A3E]" />
              <h2 className="text-base font-display font-bold text-[#0A2A66]">
                Recent Posted Receipts
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(ModuleId.Receipts)}
              className="text-xs font-medium text-[#0A2A66] hover:underline whitespace-nowrap cursor-pointer"
            >
              View All Receipts
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-xs text-slate-500 text-left">
                  <th className="py-2.5 px-5 font-medium">Receipt</th>
                  <th className="py-2.5 px-3 font-medium">Customer</th>
                  <th className="py-2.5 px-3 font-medium">Method</th>
                  <th className="py-2.5 px-5 font-medium text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.payments.slice(0, 6).map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-5 font-mono text-xs font-semibold text-[#0A2A66] whitespace-nowrap">
                      {p.receiptNo}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-slate-900">{p.customerName}</div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums">{formatShortDate(p.paymentDate)}</div>
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap">{p.method}</td>
                    <td
                      className={`py-3 px-5 font-mono tabular-nums text-xs font-semibold text-right whitespace-nowrap ${
                        p.type === 'reversal' ? 'text-red-700' : 'text-[#0B7A3E]'
                      }`}
                    >
                      {p.type === 'reversal' ? `-${formatPKR(Math.abs(p.amount))}` : formatPKR(p.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
};
