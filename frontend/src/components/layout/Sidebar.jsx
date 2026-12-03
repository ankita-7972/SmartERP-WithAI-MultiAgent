import {
  BarChart3,
  Bot,
  Boxes,
  Briefcase,
  DollarSign,
  LayoutDashboard,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Users,
  X,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';

export const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/inventory', label: 'Inventory', icon: Boxes },
  { to: '/sales', label: 'Sales', icon: ShoppingCart },
  { to: '/crm', label: 'CRM', icon: Users },
  { to: '/purchase', label: 'Purchase', icon: ShoppingBag },
  { to: '/finance', label: 'Finance', icon: DollarSign },
  { to: '/hr', label: 'Human Resources', icon: Briefcase },
  { to: '/reports', label: 'Reports & Analytics', icon: BarChart3 },
  { to: '/ai-assistant', label: 'AI Assistant', icon: Bot },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export default function Sidebar({ isOpen, onClose }) {
  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/50 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 transform transition-transform duration-200 lg:translate-x-0 lg:static lg:inset-auto flex flex-col ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-brand-600 text-white flex items-center justify-center font-bold text-sm">
              SE
            </div>
            <div>
              <span className="font-bold text-slate-900 dark:text-white tracking-tight">SmartERP AI</span>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-none mt-0.5">
                Multi-Agent ERP
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              onClick={onClose}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-brand-50 text-brand-700 dark:bg-brand-700/20 dark:text-brand-100'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800">
          <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 p-3">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">Phase 1: Foundation</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Core API + PostgreSQL + Redis + FastAPI AI Engine
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}
