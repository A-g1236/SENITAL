// Devices Redux Slice with RTK Query
import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import type { RootState } from '../index';
import type { Device, DeviceFilters, DeviceCommand } from '../../types';

interface DevicesState {
  devices: Device[];
  selectedDeviceIds: Set<string>;
  filters: DeviceFilters;
  pagination: {
    page: number;
    pageSize: number;
    total: number;
  };
  loading: boolean;
  error: string | null;
  lastUpdated: string | null;
}

const initialState: DevicesState = {
  devices: [],
  selectedDeviceIds: new Set(),
  filters: {
    status: 'all',
    platform: 'all',
    search: '',
  },
  pagination: {
    page: 0,
    pageSize: 25,
    total: 0,
  },
  loading: false,
  error: null,
  lastUpdated: null,
};

// Async thunks
export const fetchDevices = createAsyncThunk(
  'devices/fetchDevices',
  async (params: { filters?: Partial<DeviceFilters>; page?: number; pageSize?: number }, { rejectWithValue }) => {
    try {
      const queryParams = new URLSearchParams();
      if (params.filters?.status && params.filters.status !== 'all') {
        queryParams.append('status', params.filters.status);
      }
      if (params.filters?.platform && params.filters.platform !== 'all') {
        queryParams.append('platform', params.filters.platform);
      }
      if (params.filters?.search) {
        queryParams.append('search', params.filters.search);
      }
      if (params.page !== undefined) {
        queryParams.append('page', params.page.toString());
      }
      if (params.pageSize !== undefined) {
        queryParams.append('pageSize', params.pageSize.toString());
      }

      const response = await fetch(`/api/devices?${queryParams.toString()}`, {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch devices');
      }

      const data = await response.json();
      return data;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const sendCommand = createAsyncThunk(
  'devices/sendCommand',
  async (payload: { deviceId: string; command: DeviceCommand }, { rejectWithValue }) => {
    try {
      const response = await fetch(`/api/devices/${payload.deviceId}/command`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
        },
        body: JSON.stringify(payload.command),
      });

      if (!response.ok) {
        throw new Error('Failed to send command');
      }

      return { deviceId: payload.deviceId, command: payload.command };
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const assignPolicy = createAsyncThunk(
  'devices/assignPolicy',
  async (payload: { deviceId: string; policyId: string }, { rejectWithValue }) => {
    try {
      const response = await fetch(`/api/devices/${payload.deviceId}/policy`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
        },
        body: JSON.stringify({ policyId: payload.policyId }),
      });

      if (!response.ok) {
        throw new Error('Failed to assign policy');
      }

      return payload;
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

const devicesSlice = createSlice({
  name: 'devices',
  initialState,
  reducers: {
    setFilters(state, action: PayloadAction<Partial<DeviceFilters>>) {
      state.filters = { ...state.filters, ...action.payload };
      state.pagination.page = 0;
    },
    setSelectedDevices(state, action: PayloadAction<Set<string>>) {
      state.selectedDeviceIds = action.payload;
    },
    clearSelection(state) {
      state.selectedDeviceIds = new Set();
    },
    updateDeviceStatus(state, action: PayloadAction<{ deviceId: string; status: Device['status'] }>) {
      const device = state.devices.find(d => d.id === action.payload.deviceId);
      if (device) {
        device.status = action.payload.status;
        device.lastSeen = new Date().toISOString();
      }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchDevices.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchDevices.fulfilled, (state, action) => {
        state.loading = false;
        state.devices = action.payload.devices;
        state.pagination.total = action.payload.total;
        state.lastUpdated = new Date().toISOString();
      })
      .addCase(fetchDevices.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      .addCase(sendCommand.pending, (state) => {
        state.loading = true;
      })
      .addCase(sendCommand.fulfilled, (state) => {
        state.loading = false;
      })
      .addCase(sendCommand.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload as string;
      })
      .addCase(assignPolicy.fulfilled, (state, action) => {
        const device = state.devices.find(d => d.id === action.payload.deviceId);
        if (device) {
          device.policyId = action.payload.policyId;
        }
      });
  },
});

export const {
  setFilters,
  setSelectedDevices,
  clearSelection,
  updateDeviceStatus,
} = devicesSlice.actions;

// Selectors
export const selectAllDevices = (state: RootState) => state.devices.devices;
export const selectTotal = (state: RootState) => state.devices.pagination.total;
export const selectLoading = (state: RootState) => state.devices.loading;
export const selectError = (state: RootState) => state.devices.error;
export const selectFilters = (state: RootState) => state.devices.filters;
export const selectSelectedDevices = (state: RootState) => state.devices.selectedDeviceIds;

export default devicesSlice.reducer;
