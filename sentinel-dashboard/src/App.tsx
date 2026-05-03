import React, { useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Box, CircularProgress, Typography } from '@mui/material';

import AppLayout from './components/AppLayout';
import LoginPage from './pages/auth/LoginPage';
import DashboardPage from './pages/dashboard/DashboardPage';
import DevicesPage from './pages/devices/DevicesPage';
import IncidentsPage from './pages/incidents/IncidentsPage';
import PoliciesPage from './pages/policies/PoliciesPage';
import UsersPage from './pages/users/UsersPage';
import PlaceholderPage from './pages/PlaceholderPage';

import { initializeApp } from './store/slices/appSlice';
import { selectIsAuthenticated } from './store/slices/authSlice';
import type { AppDispatch, RootState } from './store';

const App: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();
  const initializing = useSelector((s: RootState) => s.app.initializing);
  const isAuthenticated = useSelector(selectIsAuthenticated);

  useEffect(() => { dispatch(initializeApp()); }, [dispatch]);

  if (initializing) {
    return (
      <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
        <CircularProgress />
        <Typography color="text.secondary">Initializing Sentinel…</Typography>
      </Box>
    );
  }

  if (!isAuthenticated) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/devices" element={<DevicesPage />} />
        <Route path="/incidents" element={<IncidentsPage />} />
        <Route path="/policies" element={<PoliciesPage />} />
        <Route path="/users" element={<UsersPage />} />
        <Route path="/integrations" element={<PlaceholderPage title="Integrations" description="SIEM, identity, ticketing, and notification connectors." />} />
        <Route path="/reports" element={<PlaceholderPage title="Reports" description="Compliance, executive summary, and ad-hoc reporting." />} />
        <Route path="/settings" element={<PlaceholderPage title="Settings" description="Tenant configuration, RBAC, and audit log retention." />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
};

export default App;
