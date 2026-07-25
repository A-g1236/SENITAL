// Redux Store Configuration
import { configureStore } from '@reduxjs/toolkit';
import authReducer from './slices/authSlice';
import devicesReducer from './slices/devicesSlice';
import incidentsReducer from './slices/incidentsSlice';
import policiesReducer from './slices/policiesSlice';
import usersReducer from './slices/usersSlice';
import integrationsReducer from './slices/integrationsSlice';
import appReducer from './slices/appSlice';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    devices: devicesReducer,
    incidents: incidentsReducer,
    policies: policiesReducer,
    users: usersReducer,
    integrations: integrationsReducer,
    app: appReducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: ['devices/setSelectedDevices'],
        ignoredPaths: ['devices.selectedDeviceIds'],
      },
    }),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

export default store;
