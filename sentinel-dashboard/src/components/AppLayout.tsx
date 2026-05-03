import React from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  AppBar, Box, Drawer, IconButton, List, ListItem, ListItemButton, ListItemText,
  Toolbar, Typography, Button,
} from '@mui/material';
import { useDispatch, useSelector } from 'react-redux';

import { logout, selectUser } from '../store/slices/authSlice';
import type { AppDispatch } from '../store';

const DRAWER_WIDTH = 240;

const NAV: Array<{ label: string; path: string }> = [
  { label: 'Dashboard', path: '/' },
  { label: 'Devices', path: '/devices' },
  { label: 'Incidents', path: '/incidents' },
  { label: 'Policies', path: '/policies' },
  { label: 'Users', path: '/users' },
  { label: 'Integrations', path: '/integrations' },
  { label: 'Reports', path: '/reports' },
  { label: 'Settings', path: '/settings' },
];

export const AppLayout: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const user = useSelector(selectUser);

  const handleLogout = async () => {
    await dispatch(logout());
    navigate('/login');
  };

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      <AppBar position="fixed" sx={{ zIndex: (t) => t.zIndex.drawer + 1 }}>
        <Toolbar>
          <Typography variant="h6" sx={{ flexGrow: 1, fontWeight: 700 }}>
            Sentinel · Endpoint Protection
          </Typography>
          {user && (
            <>
              <Typography variant="body2" sx={{ mr: 2 }}>{user.email}</Typography>
              <Button color="inherit" onClick={handleLogout}>Sign out</Button>
            </>
          )}
        </Toolbar>
      </AppBar>

      <Drawer
        variant="permanent"
        sx={{
          width: DRAWER_WIDTH, flexShrink: 0,
          '& .MuiDrawer-paper': { width: DRAWER_WIDTH, boxSizing: 'border-box' },
        }}
      >
        <Toolbar />
        <List>
          {NAV.map((item) => (
            <ListItem key={item.path} disablePadding>
              <ListItemButton component={NavLink} to={item.path} end>
                <ListItemText primary={item.label} />
              </ListItemButton>
            </ListItem>
          ))}
        </List>
      </Drawer>

      <Box component="main" sx={{ flexGrow: 1, bgcolor: 'background.default', p: 3 }}>
        <Toolbar />
        <Outlet />
      </Box>
    </Box>
  );
};

export default AppLayout;
