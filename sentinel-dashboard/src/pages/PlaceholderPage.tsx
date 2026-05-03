import React from 'react';
import { Box, Paper, Typography } from '@mui/material';

interface Props { title: string; description?: string }

export const PlaceholderPage: React.FC<Props> = ({ title, description }) => (
  <Box>
    <Typography variant="h1" sx={{ mb: 3 }}>{title}</Typography>
    <Paper sx={{ p: 3 }}>
      <Typography color="text.secondary">
        {description ?? 'This module is reserved for the upcoming release.'}
      </Typography>
    </Paper>
  </Box>
);

export default PlaceholderPage;
