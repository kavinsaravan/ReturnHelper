import {
  configureStore,
  createAsyncThunk,
  createSlice,
  PayloadAction,
} from '@reduxjs/toolkit';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {api, configureApi, defaultBaseUrl} from '../api/client';
import type {
  ReturnInitiationRequest,
  ReturnRequest,
} from '../types/ReturnRequest';
export const STORAGE_KEY = '@ReturnsRunner:state:v2';
export interface ReturnsState {
  items: ReturnRequest[];
  hydrated: boolean;
  loading: boolean;
  busy: boolean;
  error: string | null;
  refreshError: string | null;
  connectionRevision: number;
  actionRequestId?: string;
  storageError: string | null;
  settings: {baseUrl: string; token: string};
  requestId?: string;
}
const initialState: ReturnsState = {
  items: [],
  hydrated: false,
  loading: false,
  busy: false,
  error: null,
  refreshError: null,
  connectionRevision: 0,
  storageError: null,
  settings: {baseUrl: defaultBaseUrl, token: ''},
};
export const hydrate = createAsyncThunk('returns/hydrate', async () => {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return null;
  }
  const data = JSON.parse(raw);
  if (
    data.version !== 2 ||
    !Array.isArray(data.items) ||
    !data.items.every(
      (r: any) => typeof r.id === 'string' && typeof r.status === 'string',
    ) ||
    typeof data.settings?.baseUrl !== 'string'
  ) {
    throw new Error(
      'Saved data could not be read. Your server history is still available.',
    );
  }
  return data as {items: ReturnRequest[]; settings: {baseUrl: string}};
});
type StateReader = () => unknown;
const currentState = (getState: StateReader) =>
  (getState() as {returns: ReturnsState}).returns;
async function onCurrentConnection<T>(
  getState: StateReader,
  operation: () => Promise<T>,
): Promise<T> {
  const revision = currentState(getState).connectionRevision;
  const result = await operation();
  if (currentState(getState).connectionRevision !== revision) {
    throw new Error('The connection changed. Retry on the current server.');
  }
  return result;
}
const canMutate = (_: unknown, {getState}: {getState: StateReader}) =>
  !currentState(getState).busy;
export const refreshReturns = createAsyncThunk(
  'returns/refresh',
  (_, {getState}) => onCurrentConnection(getState, () => api.all()),
  {
    condition: (_, {getState}) => !currentState(getState).loading,
  },
);
export const createReturn = createAsyncThunk(
  'returns/create',
  (
    {payload, key}: {payload: ReturnInitiationRequest; key: string},
    {getState},
  ) => onCurrentConnection(getState, () => api.create(payload, key)),
  {condition: canMutate},
);
export const performAction = createAsyncThunk(
  'returns/action',
  (
    {id, operation, payload}: {id: string; operation: string; payload?: object},
    {getState},
  ) => onCurrentConnection(getState, () => api.action(id, operation, payload)),
  {condition: canMutate},
);
const slice = createSlice({
  name: 'returns',
  initialState,
  reducers: {
    storageFailed(state, action: PayloadAction<string | null>) {
      state.storageError = action.payload;
    },
    settingsChanged(
      state,
      action: PayloadAction<{baseUrl: string; token: string}>,
    ) {
      if (
        state.settings.baseUrl === action.payload.baseUrl &&
        state.settings.token === action.payload.token
      ) {
        return;
      }
      state.settings = action.payload;
      state.connectionRevision += 1;
      state.items = [];
      state.loading = false;
      state.busy = false;
      state.requestId = undefined;
      state.actionRequestId = undefined;
      state.error = null;
      state.refreshError = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(hydrate.fulfilled, (state, action) => {
        state.hydrated = true;
        if (action.payload) {
          state.items = action.payload.items;
          state.settings = {
            ...state.settings,
            ...action.payload.settings,
            token: '',
          };
        }
      })
      .addCase(hydrate.rejected, (state, action) => {
        state.hydrated = true;
        state.storageError =
          action.error.message || 'Unable to restore local history.';
      })
      .addCase(refreshReturns.pending, (state, action) => {
        state.loading = true;
        state.requestId = action.meta.requestId;
      })
      .addCase(refreshReturns.fulfilled, (state, action) => {
        if (state.requestId !== action.meta.requestId) {
          return;
        }
        state.loading = false;
        state.items = action.payload;
        state.refreshError = null;
      })
      .addCase(refreshReturns.rejected, (state, action) => {
        if (state.requestId !== action.meta.requestId) {
          return;
        }
        state.loading = false;
        state.refreshError = action.error.message || 'Unable to load returns.';
      });
    for (const thunk of [createReturn, performAction]) {
      builder
        .addCase(thunk.pending, (state, action) => {
          state.busy = true;
          state.actionRequestId = action.meta.requestId;
          state.error = null;
        })
        .addCase(thunk.fulfilled, (state, action) => {
          if (state.actionRequestId !== action.meta.requestId) {
            return;
          }
          state.actionRequestId = undefined;
          state.busy = false;
          const index = state.items.findIndex(
            (r) => r.id === action.payload.id,
          );
          if (index >= 0) {
            state.items[index] = action.payload;
          } else {
            state.items.unshift(action.payload);
          }
        })
        .addCase(thunk.rejected, (state, action) => {
          if (state.actionRequestId !== action.meta.requestId) {
            return;
          }
          state.actionRequestId = undefined;
          state.busy = false;
          state.error = action.error.message || 'Request failed. Try again.';
        });
    }
  },
});
export const {settingsChanged, storageFailed} = slice.actions;
export const returnsReducer = slice.reducer;
export function makeStore() {
  return configureStore({reducer: {returns: returnsReducer}});
}
export const store = makeStore();
export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
export function connectPersistence(target: ReturnType<typeof makeStore>) {
  let last = '';
  let queued = Promise.resolve();
  const unsubscribe = target.subscribe(() => {
    const state = target.getState().returns;
    configureApi(state.settings);
    if (!state.hydrated) {
      return;
    }
    const value = JSON.stringify({
      version: 2,
      items: state.items,
      settings: {baseUrl: state.settings.baseUrl},
    });
    if (last === value) {
      return;
    }
    last = value;
    queued = queued
      .then(() => AsyncStorage.setItem(STORAGE_KEY, value))
      .then(() => {
        if (target.getState().returns.storageError) {
          target.dispatch(storageFailed(null));
        }
      })
      .catch(() => {
        target.dispatch(
          storageFailed(
            'Could not save on this device. Keep the app open and retry storage.',
          ),
        );
      });
  });
  return {
    unsubscribe,
    flush: () => queued,
    retry: () => {
      last = '';
      target.dispatch(storageFailed(null));
    },
  };
}
