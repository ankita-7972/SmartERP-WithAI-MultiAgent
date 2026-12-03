import { Activity, Bot, Database, RefreshCw, Server, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import DataTable from '../components/ui/DataTable';
import Modal from '../components/ui/Modal';
import StatCard from '../components/ui/StatCard';
import StatusBadge from '../components/ui/StatusBadge';
import { fetchHealthStatus, fetchSystemOverview } from '../services/api';

export default function DashboardPage({ onStatusUpdate }) {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [diagModalOpen, setDiagModalOpen] = useState(false);
  const [diagResult, setDiagResult] = useState(null);
  const [diagLoading, setDiagLoading] = useState(false);

  async function loadOverview() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchSystemOverview();
      setOverview(res.data);
      onStatusUpdate?.(res.data?.health?.overallStatus || 'UNKNOWN');
    } catch (err) {
      const message = err.response?.data?.error?.message || err.message || 'Unable to reach Core ERP Backend.';
      setError(message);
      onStatusUpdate?.('DOWN');
    } finally {
      setLoading(false);
    }
  }

  async function runDiagnostics() {
    setDiagModalOpen(true);
    setDiagLoading(true);
    try {
      const res = await fetchHealthStatus();
      setDiagResult(res);
    } catch (err) {
      setDiagResult(err.response?.data || { success: false, error: { message: err.message } });
    } finally {
      setDiagLoading(false);
    }
  }

  useEffect(() => {
    loadOverview();
  }, []);

  const deps = overview?.health?.dependencies;
  const latencyChartData = deps
    ? [
        { name: 'PostgreSQL', latencyMs: deps.postgresql?.latencyMs ?? 0 },
        { name: 'Redis', latencyMs: deps.redis?.latencyMs ?? 0 },
        { name: 'AI Engine', latencyMs: deps.aiEngine?.latencyMs ?? 0 },
      ]
    : [];

  const agentColumns = [
    { key: 'name', label: 'AI Agent' },
    { key: 'domain', label: 'ERP Domain' },
    { key: 'role', label: 'Responsibilities' },
    { key: 'phase', label: 'Target Phase' },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status} />,
    },
  ];

  const moduleColumns = [
    { key: 'name', label: 'ERP Module' },
    { key: 'phase', label: 'Roadmap Phase' },
    {
      key: 'status',
      label: 'Readiness',
      render: (row) => <StatusBadge status={row.status} />,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            SmartERP AI — Foundation Control Center
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Live connectivity across React Frontend, Express Core API, PostgreSQL, Redis, and Python LangGraph AI Engine.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={loadOverview}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={runDiagnostics}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium bg-brand-600 text-white hover:bg-brand-700"
          >
            <Activity className="w-4 h-4" />
            Run Diagnostics
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 p-4 text-sm text-rose-800 dark:text-rose-200">
          <strong>Backend Connection Error:</strong> {error}. Ensure Express Core API is running on port 5000.
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          title="Core ERP Backend"
          value={overview ? `${overview.health.uptimeSeconds}s uptime` : loading ? 'Checking...' : 'Offline'}
          subtitle={`Env: ${overview?.health?.environment || 'unknown'}`}
          icon={Server}
          badge={<StatusBadge status={overview ? 'UP' : 'DOWN'} />}
        />
        <StatCard
          title="PostgreSQL (Prisma)"
          value={deps?.postgresql?.status === 'UP' ? `${deps.postgresql.latencyMs} ms` : 'Disconnected'}
          subtitle={`Orgs: ${overview?.databaseMetrics?.organizations ?? 0} | Users: ${overview?.databaseMetrics?.users ?? 0}`}
          icon={Database}
          badge={<StatusBadge status={deps?.postgresql?.status || 'DOWN'} />}
        />
        <StatCard
          title="Redis & BullMQ"
          value={deps?.redis?.status === 'UP' ? `${deps.redis.latencyMs} ms` : 'Disconnected'}
          subtitle="Cache & Async Queue Broker"
          icon={ShieldCheck}
          badge={<StatusBadge status={deps?.redis?.status || 'DOWN'} />}
        />
        <StatCard
          title="Python AI Engine"
          value={
            deps?.aiEngine?.status === 'UP'
              ? `${overview?.aiIntegration?.agentCount ?? 0} Agents`
              : 'Disconnected'
          }
          subtitle={
            deps?.aiEngine?.status === 'UP'
              ? `Ping: ${deps.aiEngine.latencyMs} ms | LangGraph: ${deps.aiEngine.details?.langgraphReady ? 'Ready' : 'Missing'}`
              : 'FastAPI Service Offline'
          }
          icon={Bot}
          badge={<StatusBadge status={deps?.aiEngine?.status || 'DOWN'} />}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Real-Time Service Latency (ms)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Measured directly from Core ERP API to PostgreSQL, Redis, and FastAPI AI Engine
              </p>
            </div>
          </div>

          <div className="h-64">
            {latencyChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={latencyChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.2} />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis unit="ms" tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="latencyMs" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">
                Waiting for live backend telemetry...
              </div>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-sm flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              PostgreSQL Foundation Tables
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Live row counts queried via Prisma ORM
            </p>

            <dl className="mt-4 space-y-3 text-sm">
              {[
                ['Organizations', overview?.databaseMetrics?.organizations],
                ['RBAC Roles', overview?.databaseMetrics?.roles],
                ['Users', overview?.databaseMetrics?.users],
                ['Audit Logs', overview?.databaseMetrics?.auditLogs],
                ['AI Activity Logs', overview?.databaseMetrics?.aiActivityLogs],
              ].map(([label, count]) => (
                <div key={label} className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                  <dt className="text-slate-600 dark:text-slate-400">{label}</dt>
                  <dd className="font-semibold text-slate-900 dark:text-white">
                    {overview?.databaseMetrics?.connected ? count : '—'}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400 mt-4">
            Phase 2 will seed the 9 ERP roles, permissions, and JWT authentication endpoints.
          </p>
        </div>
      </div>

      <DataTable
        title="Registered Multi-Agent AI Layer (Fetched from FastAPI AI Engine)"
        columns={agentColumns}
        rows={overview?.aiIntegration?.agents || []}
        searchPlaceholder="Filter AI agents..."
      />

      <DataTable
        title="ERP Domain Implementation Status"
        columns={moduleColumns}
        rows={overview?.domainModules || []}
        searchPlaceholder="Filter ERP modules..."
      />

      <Modal isOpen={diagModalOpen} onClose={() => setDiagModalOpen(false)} title="Live Health Diagnostics">
        {diagLoading ? (
          <p className="text-sm text-slate-500">Probing Express API, PostgreSQL, Redis, and FastAPI AI Engine...</p>
        ) : (
          <pre className="text-xs bg-slate-950 text-emerald-300 p-4 rounded-lg overflow-x-auto max-h-96">
            {JSON.stringify(diagResult, null, 2)}
          </pre>
        )}
      </Modal>
    </div>
  );
}
