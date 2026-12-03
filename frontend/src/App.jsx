import { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import MainLayout from './components/layout/MainLayout';
import { ThemeProvider } from './context/ThemeContext';
import DashboardPage from './pages/DashboardPage';
import ModulePlaceholderPage from './pages/ModulePlaceholderPage';

export default function App() {
  const [overallStatus, setOverallStatus] = useState('CHECKING');

  return (
    <ThemeProvider>
      <BrowserRouter>
        <MainLayout overallStatus={overallStatus}>
          <Routes>
            <Route path="/" element={<DashboardPage onStatusUpdate={setOverallStatus} />} />
            <Route
              path="/inventory"
              element={
                <ModulePlaceholderPage
                  title="Inventory Management"
                  phase="Phase 3"
                  description="Centralized product catalog, warehouses, stock transfers, adjustments, and negative-stock prevention."
                  plannedCapabilities={[
                    'Product & Category Catalog (Text-Only)',
                    'Multi-Warehouse Stock Tracking',
                    'Atomic Stock Transfers & Adjustments',
                    'Low Stock Alerts & Stock Valuation',
                  ]}
                />
              }
            />
            <Route
              path="/sales"
              element={
                <ModulePlaceholderPage
                  title="Sales Management"
                  phase="Phase 3"
                  description="Manage quotations, sales orders, fulfillment, invoices, customer sales history, and sales returns."
                  plannedCapabilities={[
                    'Quotations & Sales Orders',
                    'Stock Reservation on Confirmation',
                    'Automated Invoicing & Payments',
                    'Sales Returns & Revenue Reports',
                  ]}
                />
              }
            />
            <Route
              path="/crm"
              element={
                <ModulePlaceholderPage
                  title="Customer Relationship Management (CRM)"
                  phase="Phase 3"
                  description="Track leads, customers, pipeline opportunities, interactions, and text-based support tickets."
                  plannedCapabilities={[
                    'Leads & Lead Conversion',
                    'Customers & Account History',
                    'Sales Pipeline Opportunities',
                    'Support Tickets & Interaction Logs',
                  ]}
                />
              }
            />
            <Route
              path="/purchase"
              element={
                <ModulePlaceholderPage
                  title="Purchase Management"
                  phase="Phase 3"
                  description="Manage suppliers, purchase requests, purchase orders, goods receipts, and supplier invoices."
                  plannedCapabilities={[
                    'Supplier Directory & Performance',
                    'Purchase Requests & Orders',
                    'Goods Receipt Notes (GRN)',
                    'Supplier Invoices & Purchase Returns',
                  ]}
                />
              }
            />
            <Route
              path="/finance"
              element={
                <ModulePlaceholderPage
                  title="Finance Management"
                  phase="Phase 3"
                  description="Double-entry Chart of Accounts, AR/AP, payments, expenses, journal entries, and financial statements."
                  plannedCapabilities={[
                    'Chart of Accounts & Journal Entries',
                    'Accounts Receivable & Payable',
                    'Expenses & Payments Tracking',
                    'Profit & Loss & Cash Flow Reports',
                  ]}
                />
              }
            />
            <Route
              path="/hr"
              element={
                <ModulePlaceholderPage
                  title="Human Resource Management"
                  phase="Phase 3"
                  description="Employee directory, departments, attendance, leave requests, payroll records, and performance."
                  plannedCapabilities={[
                    'Employee & Department Management',
                    'Attendance & Leave Workflows',
                    'Payroll Run Records',
                    'Employee Performance Tracking',
                  ]}
                />
              }
            />
            <Route
              path="/reports"
              element={
                <ModulePlaceholderPage
                  title="Reports & Analytics"
                  phase="Phase 4"
                  description="Cross-domain operational analytics, visual dashboards, and exportable business reports."
                  plannedCapabilities={[
                    'Sales, Inventory & Purchase Analytics',
                    'Financial & Cash Flow Analytics',
                    'Customer & HR Analytics',
                    'CSV / JSON / Text Report Exports',
                  ]}
                />
              }
            />
            <Route
              path="/ai-assistant"
              element={
                <ModulePlaceholderPage
                  title="Multi-Agent AI Assistant"
                  phase="Phase 5"
                  description="LangGraph Orchestrator coordinating 8 specialized agents with human approval workflows."
                  plannedCapabilities={[
                    'Natural-Language ERP Q&A',
                    '9-Agent LangGraph Orchestration',
                    'RBAC-Scoped Authorized Queries',
                    'Human-in-the-Loop Action Approvals',
                  ]}
                />
              }
            />
            <Route
              path="/settings"
              element={
                <ModulePlaceholderPage
                  title="System Settings & RBAC"
                  phase="Phase 2"
                  description="Organization settings, user accounts, 9 ERP roles, permission matrix, and audit policies."
                  plannedCapabilities={[
                    'User & Role Management (9 Roles)',
                    'Granular Permission Assignment',
                    'Password & Session Security Policies',
                    'System Audit Log Viewer',
                  ]}
                />
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </MainLayout>
      </BrowserRouter>
    </ThemeProvider>
  );
}
