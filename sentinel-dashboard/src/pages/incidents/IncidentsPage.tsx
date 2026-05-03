import React, { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Box, Paper, Typography, Table, TableBody, TableCell, TableHead, TableRow, Chip } from '@mui/material';

import { fetchIncidents, selectIncidents, selectIncidentsLoading } from '../../store/slices/incidentsSlice';
import type { AppDispatch } from '../../store';

const severityColor = (s: string): 'error' | 'warning' | 'info' | 'default' => {
  switch (s) {
    case 'critical':
    case 'high': return 'error';
    case 'medium': return 'warning';
    case 'low': return 'info';
    default: return 'default';
  }
};

export const IncidentsPage: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();
  const incidents = useSelector(selectIncidents);
  const loading = useSelector(selectIncidentsLoading);

  useEffect(() => { dispatch(fetchIncidents()); }, [dispatch]);

  return (
    <Box>
      <Typography variant="h1" sx={{ mb: 3 }}>Incidents</Typography>
      <Paper>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Severity</TableCell>
              <TableCell>Title</TableCell>
              <TableCell>Type</TableCell>
              <TableCell>Device</TableCell>
              <TableCell>Detected</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading && <TableRow><TableCell colSpan={5}>Loading…</TableCell></TableRow>}
            {!loading && incidents.length === 0 && (
              <TableRow><TableCell colSpan={5}>No incidents.</TableCell></TableRow>
            )}
            {incidents.map((i) => (
              <TableRow key={i.id} hover>
                <TableCell><Chip size="small" color={severityColor(i.severity)} label={i.severity} /></TableCell>
                <TableCell>{i.title}</TableCell>
                <TableCell>{i.type}</TableCell>
                <TableCell>{i.deviceHostname}</TableCell>
                <TableCell>{new Date(i.detectedAt).toLocaleString()}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Paper>
    </Box>
  );
};

export default IncidentsPage;
