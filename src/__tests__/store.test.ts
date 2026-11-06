import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  makeStore,
  connectPersistence,
  hydrate,
  refreshReturns,
  performAction,
  settingsChanged,
  STORAGE_KEY,
} from '../store';
import {api} from '../api/client';
const item: any = {
  id: 'r1',
  orderId: '123',
  retailer: 'Amazon',
  status: 'processing',
  mode: 'live',
  progressSteps: [],
  updatedAt: '2026-01-01',
  createdAt: '2026-01-01',
};
beforeEach(() => {
  jest.restoreAllMocks();
  (AsyncStorage.clear as jest.Mock)();
});
test('restores return progress across sessions without persisting API credentials', async () => {
  const first = makeStore();
  const persistence = connectPersistence(first);
  await first.dispatch(hydrate());
  jest.spyOn(api, 'all').mockResolvedValue([item]);
  await first.dispatch(refreshReturns());
  first.dispatch(
    settingsChanged({baseUrl: 'https://personal.example', token: 'private'}),
  );
  await persistence.flush();
  persistence.unsubscribe();
  expect(await AsyncStorage.getItem(STORAGE_KEY)).not.toContain('private');
  const next = makeStore();
  await next.dispatch(hydrate());
  expect(next.getState().returns.items[0].status).toBe('processing');
  expect(next.getState().returns.settings.token).toBe('');
});
test('failed refresh preserves cached history and can be retried', async () => {
  const target = makeStore();
  jest
    .spyOn(api, 'all')
    .mockResolvedValueOnce([item])
    .mockRejectedValueOnce(new Error('Offline'))
    .mockResolvedValueOnce([{...item, status: 'completed'}]);
  await target.dispatch(refreshReturns());
  await target.dispatch(refreshReturns());
  expect(target.getState().returns.items).toHaveLength(1);
  expect(target.getState().returns.error).toBe('Offline');
  await target.dispatch(refreshReturns());
  expect(target.getState().returns.error).toBeNull();
  expect(target.getState().returns.items[0].status).toBe('completed');
});
test('failed processing remains failed, then retry updates state', async () => {
  const target = makeStore();
  jest
    .spyOn(api, 'action')
    .mockRejectedValueOnce(new Error('Carrier unavailable'))
    .mockResolvedValueOnce({...item, status: 'completed'});
  await target.dispatch(performAction({id: 'r1', operation: 'retry'}));
  expect(target.getState().returns.busy).toBe(false);
  expect(target.getState().returns.error).toBe('Carrier unavailable');
  await target.dispatch(performAction({id: 'r1', operation: 'retry'}));
  expect(target.getState().returns.items[0].status).toBe('completed');
});
test('malformed local cache exposes a recoverable storage error', async () => {
  await AsyncStorage.setItem(STORAGE_KEY, 'not json');
  const target = makeStore();
  await target.dispatch(hydrate());
  expect(target.getState().returns.hydrated).toBe(true);
  expect(target.getState().returns.storageError).toBeTruthy();
});
test('AsyncStorage write failure is visible and retry saves again', async () => {
  const target = makeStore();
  const connection = connectPersistence(target);
  (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(
    new Error('disk full'),
  );
  await target.dispatch(hydrate());
  await connection.flush();
  expect(target.getState().returns.storageError).toContain('Could not save');
  connection.retry();
  await connection.flush();
  expect(target.getState().returns.storageError).toBeNull();
  connection.unsubscribe();
});
