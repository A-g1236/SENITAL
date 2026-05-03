import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { fetchSession } from './authSlice';

interface AppState {
  initializing: boolean;
  sidebarOpen: boolean;
}

const initialState: AppState = {
  initializing: true,
  sidebarOpen: true,
};

export const initializeApp = createAsyncThunk('app/init', async (_, { dispatch }) => {
  await dispatch(fetchSession());
});

const slice = createSlice({
  name: 'app',
  initialState,
  reducers: {
    setSidebarOpen(state, action: PayloadAction<boolean>) {
      state.sidebarOpen = action.payload;
    },
  },
  extraReducers: (b) => {
    b.addCase(initializeApp.pending, (s) => { s.initializing = true; })
     .addCase(initializeApp.fulfilled, (s) => { s.initializing = false; })
     .addCase(initializeApp.rejected, (s) => { s.initializing = false; });
  },
});

export const { setSidebarOpen } = slice.actions;
export default slice.reducer;
