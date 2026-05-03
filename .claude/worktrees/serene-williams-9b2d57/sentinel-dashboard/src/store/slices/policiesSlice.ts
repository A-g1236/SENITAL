import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api, { API_PREFIX } from '../../api/client';
import type { RootState } from '../index';
import type { SecurityPolicy } from '../../types';

interface PoliciesState {
  items: SecurityPolicy[];
  loading: boolean;
  error: string | null;
}

const initialState: PoliciesState = { items: [], loading: false, error: null };

export const fetchPolicies = createAsyncThunk(
  'policies/fetch',
  async (_: void, { rejectWithValue }) => {
    try {
      const { data } = await api.get(`${API_PREFIX}/policies`);
      return (data.policies ?? []) as SecurityPolicy[];
    } catch (e: any) {
      return rejectWithValue(e?.message ?? 'Failed to fetch policies');
    }
  },
);

const slice = createSlice({
  name: 'policies',
  initialState,
  reducers: {},
  extraReducers: (b) => {
    b.addCase(fetchPolicies.pending, (s) => { s.loading = true; s.error = null; })
     .addCase(fetchPolicies.fulfilled, (s, a) => { s.loading = false; s.items = a.payload; })
     .addCase(fetchPolicies.rejected, (s, a) => { s.loading = false; s.error = a.payload as string; });
  },
});

export const selectPolicies = (s: RootState) => s.policies.items;
export default slice.reducer;
