import React, { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Box, Paper, Typography, List, ListItem, ListItemText } from '@mui/material';

import { fetchPolicies, selectPolicies } from '../../store/slices/policiesSlice';
import type { AppDispatch } from '../../store';

export const PoliciesPage: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();
  const policies = useSelector(selectPolicies);

  useEffect(() => { dispatch(fetchPolicies()); }, [dispatch]);

  return (
    <Box>
      <Typography variant="h1" sx={{ mb: 3 }}>Policies</Typography>
      <Paper>
        <List>
          {policies.length === 0 && <ListItem><ListItemText primary="No policies configured." /></ListItem>}
          {policies.map((p) => (
            <ListItem key={p.id}>
              <ListItemText primary={p.name} secondary={p.description} />
            </ListItem>
          ))}
        </List>
      </Paper>
    </Box>
  );
};

export default PoliciesPage;
