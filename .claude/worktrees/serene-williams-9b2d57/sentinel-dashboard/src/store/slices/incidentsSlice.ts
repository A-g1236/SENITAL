import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api, { API_PREFIX } from '../../api/client';
import type { RootState } from '../index';
import type { Incident } from '../../types';

interface IncidentsState {
  items: Incident[];
  total: number;
  loading: boolean;
  error: string | null;
}

const initialState: IncidentsState = { items: [], total: 0, loading: false, error: null };

export const fetchIncidents = createAsyncThunk(
  'incidents/fetch',
  async (_: void, { rejectWithValue }) => {
    try {
      const { data } = await api.get(`${API_PREFIX}/incidents`);
      return { items: (data.incidents ?? []) as Incident[], total: data.total ?? 0 };
    } catch (e: any) {
      return rejectWithValue(e?.message ?? 'Failed to fetch incidents');
    }
  },
);

const slice = createSlice({
  name: 'incidents',
  initialState,
  reducers: {},
  extraReducers: (b) => {
    b.addCase(fetchIncidents.pending, (s) => { s.loading = true; s.error = null; })
     .addCase(fetchIncidents.fulfilled, (s, a) => {
       s.loading = false;
       s.items = a.payload.items;
       s.total = a.payload.total;
     })
     .addCase(fetchIncidents.rejected, (s, a) => { s.loading = false; s.error = a.payload as string; });
  },
});

export const selectIncidents = (s: RootState) => s.incidents.items;
export const selectIncidentsLoading = (s: RootState) => s.incidents.loading;
export default slice.reducer;
