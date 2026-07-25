import React, { useEffect, useState } from 'react';
import { Box, Grid, Paper, Typography, CircularProgress } from '@mui/material';

import api, { API_PREFIX } from '../../api/client';

interface Stats {
  total: number;
  online: number;
  offline: number;
  stale: number;
  totalIncidents: number;
  byPlatform?: Array<{ platform: string; count: number }>;
}

const StatCard: React.FC<{ label: string; value: number | string; tone?: 'primary' | 'error' }>
  = ({ label, value, tone = 'primary' }) => (
  <Paper sx={{ p: 2, minHeight: 110, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
    <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'uppercase', letterSpacing: 0.5 }}>
      {label}
    </Typography>
    <Typography variant="h2" sx={{ color: tone === 'error' ? 'error.main' : 'primary.main', fontWeight: 700 }}>
      {value}
    </Typography>
  </Paper>
);

export const DashboardPage: React.FC = () => {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const fetchOnce = async () => {
      try {
        const { data } = await api.get(`${API_PREFIX}/devices/stats`);
        if (!cancelled) {
          setStats(data);
          setLoading(false);
        }
      } catch (e: any) {
        if (!cancelled) {
          setError(e?.response?.data?.detail ?? e?.message ?? 'Failed to load');
          setLoading(false);
        }
      }
    };
    fetchOnce();
    const id = setInterval(fetchOnce, 30_000);
    return () => { cancelled = true; clearInterval(id); };
  }, []);

  if (loading) return <Box sx={{ display: 'flex', justifyContent: 'center', mt: 8 }}><CircularProgress /></Box>;

  return (
    <Box>
      <Typography variant="h1" sx={{ mb: 3 }}>Dashboard</Typography>
      {error && <Typography color="error" sx={{ mb: 2 }}>{error}</Typography>}
      <Grid container spacing={2}>
        <Grid item xs={12} sm={6} md={3}><StatCard label="Active Devices" value={stats?.total ?? 0} /></Grid>
        <Grid item xs={12} sm={6} md={3}><StatCard label="Online" value={stats?.online ?? 0} /></Grid>
        <Grid item xs={12} sm={6} md={3}><StatCard label="Offline" value={stats?.offline ?? 0} /></Grid>
        <Grid item xs={12} sm={6} md={3}><StatCard label="Incidents" value={stats?.totalIncidents ?? 0} tone="error" /></Grid>
      </Grid>

      <Paper sx={{ mt: 3, p: 2 }}>
        <Typography variant="h3" sx={{ mb: 1 }}>Devices by platform</Typography>
        {(stats?.byPlatform ?? []).map((row) => (
          <Box key={row.platform} sx={{ display: 'flex', justifyContent: 'space-between', py: 0.5 }}>
            <Typography>{row.platform}</Typography>
            <Typography color="text.secondary">{row.count}</Typography>
          </Box>
        ))}
      </Paper>
    </Box>
  );
};

export default DashboardPage;
