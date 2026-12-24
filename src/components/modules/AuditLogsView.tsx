import React, { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { useERP } from '../../context/ERPContext';
import { downloadCSV, formatDateTime, getTodayISO } from '../../utils/formatters';
import { StatusText } from '../common/StatusText';

export const AuditLogsView: React.FC = () => {
  const { data } = useERP();
  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'all' | 'info' | 'warning' | 'critical'>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.auditLogs.filter((l) => {
      if (severityFilter !== 'all' && l.severity !== severityFilter) return false;
      if (!q) return true;
      return (
        l.summary.toLowerCase().includes(q) ||
        l.actorName.toLowerCase().includes(q) ||
        l.module.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        l.targetId.toLowerCase().includes(q)
      );
    });
  }, [data.auditLogs, search, severityFilter]);

  const handleExport = () => {
    downloadCSV(
      `irfan-audit-logs-${getTodayISO()}.csv`,
      ['ID', 'Timestamp', 'Actor', 'Role', 'Module', 'Action', 'Target ID', 'Severity', 'Summary'],
      filtered.map((l) => [l.id, l.timestamp, l.actorName, l.actorRole, l.module, l.action, l.targetId, l.severity, l.summary])
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-bold text-[#0A2A66]">
            Audit Logs &amp; Activity History
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Append-only log of local ERP operations ({data.auditLogs.length} events stored in IndexedDB)
          </p>
        </div>
        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Export CSV
        </button>
      </div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search actor, module, action, target ID..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0A2A66]/20"
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(['all', 'info', 'warning', 'critical'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSeverityFilter(s)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize cursor-pointer ${
                severityFilter === s ? 'bg-white text-[#0A2A66] shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs text-slate-500 text-left">
                <th className="py-3 px-5 font-medium">Timestamp</th>
                <th className="py-3 px-4 font-medium">Actor / Role</th>
                <th className="py-3 px-4 font-medium">Module / Action</th>
                <th className="py-3 px-4 font-medium">Severity</th>
                <th className="py-3 px-5 font-medium">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((l) => (
                <tr key={l.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-5 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                    {formatDateTime(l.timestamp)}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="text-xs font-semibold text-slate-900">{l.actorName}</div>
                    <div className="text-[11px] text-slate-500">{l.actorRole}</div>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="text-xs font-medium text-[#0A2A66]">{l.module}</div>
                    <div className="font-mono text-[11px] text-slate-500">{l.action}</div>
                  </td>
                  <td className="py-3 px-4">
                    <StatusText
                      label={l.severity}
                      tone={l.severity === 'critical' ? 'crimson' : l.severity === 'warning' ? 'amber' : 'royal'}
                    />
                  </td>
                  <td className="py-3 px-5 text-xs text-slate-700 max-w-md">{l.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
