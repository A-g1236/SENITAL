// Devices Management Page
import React, { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  Container,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  TextField,
  Select,
  MenuItem,
  Box,
  Button,
  Chip,
  IconButton,
  Typography,
  CircularProgress,
  Alert,
  Link,
  Checkbox,
} from '@mui/material';
import { styled } from '@mui/material/styles';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import type { RootState, AppDispatch } from '../../store';
import {
  fetchDevices,
  assignPolicy,
  sendCommand,
  setFilters,
  selectAllDevices,
  selectTotal,
  selectLoading,
  selectError,
  selectFilters,
} from '../../store/slices/devicesSlice';
import type { Device, DeviceFilters, DeviceCommand } from '../../types';

const StyledTableCell = styled(TableCell)(({ theme }) => ({
  fontWeight: 500,
  backgroundColor: theme.palette.grey[100],
}));

const StyledTableRow = styled(TableRow)(({ theme }) => ({
  '&:hover': {
    backgroundColor: theme.palette.grey[50],
  },
  '&.selected': {
    backgroundColor: theme.palette.primary.light,
    opacity: 0.7,
  },
}));

const getStatusColor = (status: Device['status']): 'success' | 'error' | 'info' | 'default' => {
  switch (status) {
    case 'online':
      return 'success';
    case 'offline':
      return 'error';
    case 'updating':
      return 'info';
    default:
      return 'default';
  }
};

const getPlatformIcon = (platform: string) => {
  switch (platform) {
    case 'windows':
      return '🪟';
    case 'macos':
      return '🍎';
    case 'linux':
      return '🐧';
    default:
      return '💻';
  }
};

const formatDate = (dateString: string) => {
  const date = new Date(dateString);
  return date.toLocaleString();
};

export const DevicesPage: React.FC = () => {
  const dispatch = useDispatch<AppDispatch>();
  const devices = useSelector(selectAllDevices);
  const total = useSelector(selectTotal);
  const isLoading = useSelector(selectLoading);
  const error = useSelector(selectError);
  const filters = useSelector(selectFilters);

  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [selectedDevices, setSelectedDevices] = useState<Set<string>>(new Set());
  const [commandDialogOpen, setCommandDialogOpen] = useState(false);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | undefined>();

  useEffect(() => {
    dispatch(fetchDevices({ filters, page, pageSize: rowsPerPage }));
  }, [dispatch, filters, page, rowsPerPage]);

  const handleFilterChange = (key: keyof DeviceFilters, value: any) => {
    dispatch(setFilters({ [key]: value }));
    setPage(0);
  };

  const handlePageChange = (_event: unknown, newPage: number) => {
    setPage(newPage);
  };

  const handleRowsPerPageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setRowsPerPage(parseInt(event.target.value, 10));
    setPage(0);
  };

  const handleSelectAll = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.checked) {
      setSelectedDevices(new Set(devices.map((d) => d.id)));
    } else {
      setSelectedDevices(new Set());
    }
  };

  const handleSelectDevice = (deviceId: string) => {
    const newSelected = new Set(selectedDevices);
    if (newSelected.has(deviceId)) {
      newSelected.delete(deviceId);
    } else {
      newSelected.add(deviceId);
    }
    setSelectedDevices(newSelected);
  };

  const handleSendCommand = (deviceId: string, command: DeviceCommand) => {
    dispatch(sendCommand({ deviceId, command }));
    setCommandDialogOpen(false);
  };

  if (error) {
    return (
      <Container>
        <Alert severity="error" sx={{ mt: 3 }}>
          {error}
        </Alert>
      </Container>
    );
  }

  const onlineCount = devices.filter((d) => d.status === 'online').length;

  return (
    <Container maxWidth="xl">
      <Box mb={3} mt={3}>
        <Typography variant="h4" mb={2}>
          Devices Management
        </Typography>
        <Typography color="textSecondary" mb={3}>
          {total} devices managed • {onlineCount} online
        </Typography>
      </Box>

      {/* Filters */}
      <Paper sx={{ p: 2, mb: 3 }} elevation={0}>
        <Box display="grid" gridTemplateColumns="repeat(auto-fit, minmax(250px, 1fr))" gap={2}>
          <TextField
            placeholder="Search by hostname, IP, or username..."
            variant="outlined"
            size="small"
            value={filters.search}
            onChange={(e) => handleFilterChange('search', e.target.value)}
            fullWidth
          />
          <Select
            value={filters.status}
            onChange={(e) => handleFilterChange('status', e.target.value)}
            size="small"
            fullWidth
          >
            <MenuItem value="all">All Statuses</MenuItem>
            <MenuItem value="online">Online</MenuItem>
            <MenuItem value="offline">Offline</MenuItem>
            <MenuItem value="updating">Updating</MenuItem>
            <MenuItem value="error">Error</MenuItem>
          </Select>
          <Select
            value={filters.platform}
            onChange={(e) => handleFilterChange('platform', e.target.value)}
            size="small"
            fullWidth
          >
            <MenuItem value="all">All Platforms</MenuItem>
            <MenuItem value="windows">Windows</MenuItem>
            <MenuItem value="macos">macOS</MenuItem>
            <MenuItem value="linux">Linux</MenuItem>
          </Select>
        </Box>
      </Paper>

      {/* Devices Table */}
      <TableContainer component={Paper} elevation={0} sx={{ border: '1px solid #e0e0e0' }}>
        <Table>
          <TableHead>
            <TableRow>
              <StyledTableCell padding="checkbox">
                <Checkbox
                  indeterminate={selectedDevices.size > 0 && selectedDevices.size < devices.length}
                  checked={devices.length > 0 && selectedDevices.size === devices.length}
                  onChange={handleSelectAll}
                />
              </StyledTableCell>
              <StyledTableCell>Hostname</StyledTableCell>
              <StyledTableCell>Platform</StyledTableCell>
              <StyledTableCell>Status</StyledTableCell>
              <StyledTableCell>User</StyledTableCell>
              <StyledTableCell>IP Address</StyledTableCell>
              <StyledTableCell>Last Seen</StyledTableCell>
              <StyledTableCell>Policy</StyledTableCell>
              <StyledTableCell>Actions</StyledTableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={9} align="center" sx={{ py: 4 }}>
                  <CircularProgress />
                </TableCell>
              </TableRow>
            ) : devices.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} align="center" sx={{ py: 4 }}>
                  <Typography color="textSecondary">No devices found</Typography>
                </TableCell>
              </TableRow>
            ) : (
              devices.map((device) => (
                <StyledTableRow
                  key={device.id}
                  className={selectedDevices.has(device.id) ? 'selected' : ''}
                >
                  <TableCell padding="checkbox">
                    <Checkbox
                      checked={selectedDevices.has(device.id)}
                      onChange={() => handleSelectDevice(device.id)}
                    />
                  </TableCell>
                  <TableCell>
                    <Link href={`/devices/${device.id}`} underline="hover">
                      {device.hostname}
                    </Link>
                  </TableCell>
                  <TableCell>
                    {getPlatformIcon(device.platform)} {device.platform}
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={device.status}
                      color={getStatusColor(device.status)}
                      variant="outlined"
                      size="small"
                    />
                  </TableCell>
                  <TableCell>{device.username}</TableCell>
                  <TableCell>{device.ipAddress}</TableCell>
                  <TableCell>{formatDate(device.lastSeen)}</TableCell>
                  <TableCell>
                    <Select
                      value={device.policyId}
                      onChange={(e) =>
                        dispatch(assignPolicy({ deviceId: device.id, policyId: e.target.value }))
                      }
                      size="small"
                      sx={{ minWidth: 150 }}
                    >
                      <MenuItem value="">No Policy</MenuItem>
                      <MenuItem value="policy-1">Default Policy</MenuItem>
                      <MenuItem value="policy-2">Strict Policy</MenuItem>
                      <MenuItem value="policy-3">Monitoring Only</MenuItem>
                    </Select>
                  </TableCell>
                  <TableCell>
                    <IconButton
                      size="small"
                      onClick={() => {
                        setSelectedDeviceId(device.id);
                        setCommandDialogOpen(true);
                      }}
                      title="Send Command"
                    >
                      <MoreVertIcon />
                    </IconButton>
                  </TableCell>
                </StyledTableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Pagination */}
      <TablePagination
        rowsPerPageOptions={[10, 25, 50, 100]}
        component="div"
        count={total}
        rowsPerPage={rowsPerPage}
        page={page}
        onPageChange={handlePageChange}
        onRowsPerPageChange={handleRowsPerPageChange}
      />
    </Container>
  );
};

export default DevicesPage;
