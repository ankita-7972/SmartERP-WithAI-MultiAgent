export default function StatCard({ title, value, subtitle, icon: Icon, badge }) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {title}
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">{value}</p>
        </div>
        {Icon && (
          <div className="p-2.5 rounded-lg bg-brand-50 dark:bg-brand-700/20 text-brand-600 dark:text-brand-500">
            <Icon className="w-5 h-5" />
          </div>
        )}
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
        {badge}
      </div>
    </div>
  );
}
