import React, { useState } from 'react';
import { HelpCircle } from 'lucide-react';

interface TooltipProps {
  label: string;
  content: string;
}

export const MetricTooltip: React.FC<TooltipProps> = ({ label, content }) => {
  const [open, setOpen] = useState(false);

  return (
    <span
      className="relative inline-flex items-center gap-1 align-middle"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <span>{label}</span>
      <button
        type="button"
        aria-label={`Explain ${label}`}
        onClick={() => setOpen((o) => !o)}
        className="text-slate-400 hover:text-brand-600 dark:hover:text-brand-400 focus:outline-none"
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>
      {open && (
        <span
          role="tooltip"
          className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-50 w-72 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs font-normal text-slate-700 dark:text-slate-200 shadow-lg leading-relaxed pointer-events-none"
        >
          {content}
        </span>
      )}
    </span>
  );
};
