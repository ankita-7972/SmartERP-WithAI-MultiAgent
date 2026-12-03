import crypto from 'node:crypto';
import axios from 'axios';
import { prisma } from '../../config/prisma.js';
import { env } from '../../config/env.js';
import { getSystemHealth } from '../health/health.service.js';

function signInternalRequest(method, path) {
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const payload = `${method.toUpperCase()}:${path}:${timestamp}`;
  const signature = crypto
    .createHmac('sha256', env.INTERNAL_SERVICE_SECRET)
    .update(payload)
    .digest('hex');
  return {
    'X-Service-Timestamp': timestamp,
    'X-Service-Signature': signature,
  };
}

const ERP_DOMAIN_MODULES = [
  { key: 'dashboard', name: 'Business Dashboard', phase: 'Phase 1', status: 'ACTIVE' },
  { key: 'auth_rbac', name: 'Authentication & RBAC', phase: 'Phase 2', status: 'PLANNED' },
  { key: 'inventory', name: 'Inventory Management', phase: 'Phase 3', status: 'PLANNED' },
  { key: 'crm', name: 'Customer Relationship Management (CRM)', phase: 'Phase 3', status: 'PLANNED' },
  { key: 'sales', name: 'Sales Management', phase: 'Phase 3', status: 'PLANNED' },
  { key: 'purchase', name: 'Purchase Management', phase: 'Phase 3', status: 'PLANNED' },
  { key: 'finance', name: 'Finance Management', phase: 'Phase 3', status: 'PLANNED' },
  { key: 'hr', name: 'Human Resource Management', phase: 'Phase 3', status: 'PLANNED' },
  { key: 'reports', name: 'Reports & Analytics', phase: 'Phase 4', status: 'PLANNED' },
  { key: 'ai_assistant', name: 'Multi-Agent AI Assistant', phase: 'Phase 5', status: 'PLANNED' },
];

export async function getSystemOverview(traceId) {
  const health = await getSystemHealth(traceId);

  let dbMetrics = {
    connected: false,
    organizations: 0,
    roles: 0,
    users: 0,
    auditLogs: 0,
    aiActivityLogs: 0,
  };

  if (health.dependencies.postgresql.status === 'UP') {
    const [organizations, roles, users, auditLogs, aiActivityLogs] = await Promise.all([
      prisma.organization.count(),
      prisma.role.count(),
      prisma.user.count(),
      prisma.auditLog.count(),
      prisma.aIActivityLog.count(),
    ]);
    dbMetrics = {
      connected: true,
      organizations,
      roles,
      users,
      auditLogs,
      aiActivityLogs,
    };
  }

  let aiAgents = [];
  let aiRegistryConnected = false;
  try {
    const path = '/internal/v1/agents';
    const response = await axios.get(`${env.AI_ENGINE_URL}${path}`, {
      headers: {
        ...signInternalRequest('GET', path),
        'X-Trace-Id': traceId,
      },
      timeout: 3000,
    });
    aiAgents = response.data?.agents || [];
    aiRegistryConnected = true;
  } catch {
    aiAgents = [];
    aiRegistryConnected = false;
  }

  return {
    phase: 'PHASE_1_FOUNDATION',
    health,
    databaseMetrics: dbMetrics,
    domainModules: ERP_DOMAIN_MODULES,
    aiIntegration: {
      connected: aiRegistryConnected,
      agentCount: aiAgents.length,
      agents: aiAgents,
    },
  };
}
