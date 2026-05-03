import { createSlice } from '@reduxjs/toolkit';
import type { RootState } from '../index';

export interface IntegrationConfig {
  id: string;
  type: 'siem' | 'identity' | 'ticketing' | 'notification';
  name: string;
  enabled: boolean;
}

interface IntegrationsState {
  items: IntegrationConfig[];
}

const initialState: IntegrationsState = { items: [] };

const slice = createSlice({
  name: 'integrations',
  initialState,
  reducers: {},
});

export const selectIntegrations = (s: RootState) => s.integrations.items;
export default slice.reducer;
