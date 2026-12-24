import React from 'react';
import { AlertCircle, CheckCircle2, Clock, Info, ShieldAlert } from 'lucide-react';

type StatusTone = 'emerald' | 'amber' | 'crimson' | 'royal' | 'slate';

const toneMap: Record<StatusTone, { text: string; icon: React.ReactNode }> = {
  emerald: { text: 'text-[#0B7A3E]', icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> },
  amber: { text: 'text-[#9A7B16]', icon: <Clock className="w-3.5 h-3.5 shrink-0" /> },
  crimson: { text: 'text-red-700', icon: <AlertCircle className="w-3.5 h-3.5 shrink-0" /> },
  royal: { text: 'text-[#0A2A66]', icon: <Info className="w-3.5 h-3.5 shrink-0" /> },
  slate: { text: 'text-slate-600', icon: <ShieldAlert className="w-3.5 h-3.5 shrink-0" /> },
};

export const StatusText: React.FC<{ label: string; tone: StatusTone; className?: string }> = ({
  label,
  tone,
  className = '',
}) => {
  const cfg = toneMap[tone];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${cfg.text} ${className}`}>
      {cfg.icon}
      <span>{label}</span>
    </span>
  );
};
