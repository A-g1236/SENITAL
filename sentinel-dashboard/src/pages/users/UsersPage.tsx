import React, { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Box, Paper, Typography, Table, TableBody, TableCell, TableHead, TableRow } from '@mui/material';

import { fetchUsers, selectUsers } from '../../store/slices/usersSlice';
import type { AppDispatch } from '../../store';

export const UsersPage: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();
  const users = useSelector(selectUsers);

  useEffect(() => { dispatch(fetchUsers()); }, [dispatch]);

  return (
    <Box>
      <Typography variant="h1" sx={{ mb: 3 }}>Users</Typography>
      <Paper>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Username</TableCell>
              <TableCell>Email</TableCell>
              <TableCell>Department</TableCell>
              <TableCell>Role</TableCell>
              <TableCell>Risk</TableCell>
              <TableCell>Incidents</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {users.map((u) => (
              <TableRow key={u.id} hover>
                <TableCell>{u.username}</TableCell>
                <TableCell>{u.email}</TableCell>
                <TableCell>{u.department ?? '—'}</TableCell>
                <TableCell>{u.role}</TableCell>
                <TableCell>{u.riskScore ?? 0}</TableCell>
                <TableCell>{u.incidentCount ?? 0}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Paper>
    </Box>
  );
};

export default UsersPage;
