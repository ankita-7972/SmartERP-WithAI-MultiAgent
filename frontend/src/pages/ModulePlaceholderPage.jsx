import { Layers } from 'lucide-react';
import StatusBadge from '../components/ui/StatusBadge';

export default function ModulePlaceholderPage({ title, phase, description, plannedCapabilities }) {
  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="p-3 rounded-xl bg-brand-50 dark:bg-brand-700/20 text-brand-600 dark:text-brand-500">
              <Layers className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">{title}</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{description}</p>
            </div>
          </div>
          <StatusBadge status="PLANNED" />
        </div>

        <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Scheduled Delivery: {phase}
          </p>
          <ul className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm text-slate-700 dark:text-slate-300">
            {plannedCapabilities.map((item) => (
              <li
                key={item}
                className="px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800"
              >
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
