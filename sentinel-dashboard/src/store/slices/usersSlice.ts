import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api, { API_PREFIX } from '../../api/client';
import type { RootState } from '../index';

export interface UserRow {
  id: string;
  username: string;
  email: string;
  role: string;
  department?: string;
  riskScore?: number;
  incidentCount?: number;
  status?: string;
}

interface UsersState {
  items: UserRow[];
  loading: boolean;
  error: string | null;
}

const initialState: UsersState = { items: [], loading: false, error: null };

export const fetchUsers = createAsyncThunk(
  'users/fetch',
  async (_: void, { rejectWithValue }) => {
    try {
      const { data } = await api.get(`${API_PREFIX}/users`);
      return (data.users ?? []) as UserRow[];
    } catch (e: any) {
      return rejectWithValue(e?.message ?? 'Failed to fetch users');
    }
  },
);

const slice = createSlice({
  name: 'users',
  initialState,
  reducers: {},
  extraReducers: (b) => {
    b.addCase(fetchUsers.pending, (s) => { s.loading = true; s.error = null; })
     .addCase(fetchUsers.fulfilled, (s, a) => { s.loading = false; s.items = a.payload; })
     .addCase(fetchUsers.rejected, (s, a) => { s.loading = false; s.error = a.payload as string; });
  },
});

export const selectUsers = (s: RootState) => s.users.items;
export default slice.reducer;
