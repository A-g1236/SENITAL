import { createTheme } from '@mui/material/styles';

// Sentinel brand palette: deep enterprise blue with neutral greys. Tuned for
// long-form security ops dashboards (high information density, low chrome).
export const sentinelTheme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: '#0b3d91', dark: '#082b66', light: '#3a64b3' },
    secondary: { main: '#0fa3a3' },
    error: { main: '#c0392b' },
    warning: { main: '#d97706' },
    success: { main: '#0f7b3d' },
    background: { default: '#f5f7fa', paper: '#ffffff' },
    text: { primary: '#1a1f2c', secondary: '#5b6477' },
  },
  typography: {
    fontFamily:
      '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    h1: { fontSize: '1.75rem', fontWeight: 600 },
    h2: { fontSize: '1.5rem', fontWeight: 600 },
    h3: { fontSize: '1.25rem', fontWeight: 600 },
    button: { textTransform: 'none', fontWeight: 500 },
  },
  shape: { borderRadius: 6 },
  components: {
    MuiButton: { defaultProps: { disableElevation: true } },
    MuiPaper: { defaultProps: { elevation: 0 }, styleOverrides: { root: { border: '1px solid #e3e7ee' } } },
  },
});
