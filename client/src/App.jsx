import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import { Loading } from './components/Ui.jsx';
import DashboardLayout from './layouts/DashboardLayout.jsx';
import { LoginPage, RegisterPage } from './pages/AuthPages.jsx';
const OverviewPage = lazy(() => import('./pages/OverviewPage.jsx'));
const EndpointsPage = lazy(() => import('./pages/EndpointPages.jsx').then((module) => ({ default: module.EndpointsPage })));
const EndpointFormPage = lazy(() => import('./pages/EndpointPages.jsx').then((module) => ({ default: module.EndpointFormPage })));
const EndpointDetailPage = lazy(() => import('./pages/EndpointPages.jsx').then((module) => ({ default: module.EndpointDetailPage })));
const LogsPage = lazy(() => import('./pages/TelemetryPages.jsx').then((module) => ({ default: module.LogsPage })));
const AnalyticsPage = lazy(() => import('./pages/TelemetryPages.jsx').then((module) => ({ default: module.AnalyticsPage })));
const HealthPage = lazy(() => import('./pages/TelemetryPages.jsx').then((module) => ({ default: module.HealthPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage.jsx'));

export default function App() {
  return <Suspense fallback={<div className="route-loading"><Loading label="Loading workspace" /></div>}><Routes>
    <Route path="/login" element={<LoginPage />} />
    <Route path="/register" element={<RegisterPage />} />
    <Route element={<ProtectedRoute />}>
      <Route element={<DashboardLayout />}>
        <Route index element={<OverviewPage />} />
        <Route path="endpoints" element={<EndpointsPage />} />
        <Route path="endpoints/new" element={<EndpointFormPage />} />
        <Route path="endpoints/:id" element={<EndpointDetailPage />} />
        <Route path="endpoints/:id/edit" element={<EndpointFormPage />} />
        <Route path="logs" element={<LogsPage />} />
        <Route path="analytics" element={<AnalyticsPage />} />
        <Route path="health" element={<HealthPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></Suspense>;
}
