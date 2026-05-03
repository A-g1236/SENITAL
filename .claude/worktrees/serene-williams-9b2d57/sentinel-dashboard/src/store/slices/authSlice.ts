import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import api, { AUTH_PREFIX } from '../../api/client';
import type { RootState } from '../index';

export interface SessionUser {
  id: string;
  email: string;
  username: string;
  role: string;
  orgName?: string;
}

interface AuthState {
  user: SessionUser | null;
  loading: boolean;
  error: string | null;
}

const initialState: AuthState = {
  user: null,
  loading: false,
  error: null,
};

export const login = createAsyncThunk(
  'auth/login',
  async (creds: { email: string; password: string }, { rejectWithValue }) => {
    try {
      const { data } = await api.post(`${AUTH_PREFIX}/login`, creds);
      return data as SessionUser;
    } catch (e: any) {
      return rejectWithValue(e?.response?.data?.detail ?? 'Login failed');
    }
  },
);

export const logout = createAsyncThunk('auth/logout', async () => {
  try {
    await api.post(`${AUTH_PREFIX}/logout`);
  } catch {
    /* swallow — local logout always succeeds */
  }
  localStorage.removeItem('sentinel_token');
});

export const fetchSession = createAsyncThunk(
  'auth/me',
  async (_: void, { rejectWithValue }) => {
    try {
      const { data } = await api.get(`${AUTH_PREFIX}/me`);
      return data as SessionUser;
    } catch (e: any) {
      return rejectWithValue('not authenticated');
    }
  },
);

const slice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setUser(state, action: PayloadAction<SessionUser | null>) {
      state.user = action.payload;
    },
  },
  extraReducers: (b) => {
    b.addCase(login.pending, (s) => { s.loading = true; s.error = null; })
     .addCase(login.fulfilled, (s, a) => { s.loading = false; s.user = a.payload; })
     .addCase(login.rejected, (s, a) => { s.loading = false; s.error = a.payload as string; })
     .addCase(logout.fulfilled, (s) => { s.user = null; })
     .addCase(fetchSession.fulfilled, (s, a) => { s.user = a.payload; })
     .addCase(fetchSession.rejected, (s) => { s.user = null; });
  },
});

export const { setUser } = slice.actions;

export const selectUser = (s: RootState) => s.auth.user;
export const selectAuthLoading = (s: RootState) => s.auth.loading;
export const selectAuthError = (s: RootState) => s.auth.error;
export const selectIsAuthenticated = (s: RootState) => Boolean(s.auth.user);

export default slice.reducer;
