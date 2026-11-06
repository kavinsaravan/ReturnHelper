import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  makeStore,
  connectPersistence,
  hydrate,
  refreshReturns,
  performAction,
  createReturn,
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
  first.dispatch(
    settingsChanged({baseUrl: 'https://personal.example', token: 'private'}),
  );
  jest.spyOn(api, 'all').mockResolvedValue([item]);
  await first.dispatch(refreshReturns());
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
  expect(target.getState().returns.refreshError).toBe('Offline');
  await target.dispatch(refreshReturns());
  expect(target.getState().returns.refreshError).toBeNull();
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

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return {promise, resolve, reject};
}
test.each(['resolve', 'reject'] as const)(
  'old-server refresh cannot affect the new server after it %s',
  async (outcome) => {
    const target = makeStore();
    const old = deferred<(typeof item)[]>();
    const current = {...item, id: 'new-server', retailer: 'Target'};
    const all = jest
      .spyOn(api, 'all')
      .mockReturnValueOnce(old.promise)
      .mockResolvedValueOnce([current]);
    const previous = target.dispatch(refreshReturns());
    target.dispatch(
      settingsChanged({baseUrl: 'https://new.example', token: 'new'}),
    );
    await target.dispatch(refreshReturns());
    expect(all).toHaveBeenCalledTimes(2);
    if (outcome === 'resolve') {
      old.resolve([item]);
    } else {
      old.reject(new Error('Old server offline'));
    }
    await previous;
    expect(target.getState().returns.items).toEqual([current]);
    expect(target.getState().returns.loading).toBe(false);
    expect(target.getState().returns.refreshError).toBeNull();
  },
);
test('switching away and back still invalidates the original connection', async () => {
  const target = makeStore();
  const original = target.getState().returns.settings;
  const old = deferred<(typeof item)[]>();
  jest.spyOn(api, 'all').mockReturnValue(old.promise);
  const request = target.dispatch(refreshReturns());
  target.dispatch(
    settingsChanged({baseUrl: 'https://other.example', token: ''}),
  );
  target.dispatch(settingsChanged(original));
  old.resolve([item]);
  await request;
  expect(target.getState().returns.items).toEqual([]);
});
test.each(['resolve', 'reject'] as const)(
  'an old action cannot change current data, errors or busy state after it %s',
  async (outcome) => {
    const target = makeStore();
    const old = deferred<typeof item>();
    const current = deferred<typeof item>();
    jest
      .spyOn(api, 'action')
      .mockReturnValueOnce(old.promise)
      .mockReturnValueOnce(current.promise);
    const first = target.dispatch(
      performAction({id: 'r1', operation: 'retry'}),
    );
    target.dispatch(
      settingsChanged({baseUrl: 'https://new.example', token: ''}),
    );
    const second = target.dispatch(
      performAction({id: 'r2', operation: 'retry'}),
    );
    if (outcome === 'resolve') {
      old.resolve(item);
    } else {
      old.reject(new Error('Old action failed'));
    }
    await first;
    expect(target.getState().returns.busy).toBe(true);
    expect(target.getState().returns.error).toBeNull();
    current.resolve({...item, id: 'r2'});
    await second;
    expect(target.getState().returns.items.map((r) => r.id)).toEqual(['r2']);
  },
);
test('a stale draft response rejects unwrap so it cannot navigate to an old-server return', async () => {
  const target = makeStore();
  const old = deferred<typeof item>();
  jest.spyOn(api, 'create').mockReturnValue(old.promise);
  const request = target.dispatch(
    createReturn({
      payload: {
        orderDetails: {orderId: '123', retailer: 'Amazon'},
        instruction: 'return this',
      },
      key: 'key',
    }),
  );
  target.dispatch(settingsChanged({baseUrl: 'https://new.example', token: ''}));
  old.resolve(item);
  await expect(request.unwrap()).rejects.toMatchObject({
    message: expect.stringContaining('connection changed'),
  });
  expect(target.getState().returns.items).toEqual([]);
});
test('polling failures and recovery preserve the last action error until the action is retried', async () => {
  const target = makeStore();
  jest
    .spyOn(api, 'action')
    .mockRejectedValueOnce(new Error('Pickup rejected'))
    .mockResolvedValueOnce(item);
  jest
    .spyOn(api, 'all')
    .mockRejectedValueOnce(new Error('Offline'))
    .mockResolvedValueOnce([item]);
  await target.dispatch(performAction({id: 'r1', operation: 'pickup'}));
  await target.dispatch(refreshReturns());
  expect(target.getState().returns.error).toBe('Pickup rejected');
  expect(target.getState().returns.refreshError).toBe('Offline');
  await target.dispatch(refreshReturns());
  expect(target.getState().returns.refreshError).toBeNull();
  expect(target.getState().returns.error).toBe('Pickup rejected');
  await target.dispatch(performAction({id: 'r1', operation: 'pickup'}));
  expect(target.getState().returns.error).toBeNull();
});
test('connection changes clear cached records before saving the new server identity', async () => {
  const target = makeStore();
  const persistence = connectPersistence(target);
  await target.dispatch(hydrate());
  jest.spyOn(api, 'all').mockResolvedValue([item]);
  await target.dispatch(refreshReturns());
  target.dispatch(settingsChanged({baseUrl: 'https://new.example', token: ''}));
  await persistence.flush();
  const saved = JSON.parse((await AsyncStorage.getItem(STORAGE_KEY))!);
  expect(saved.items).toEqual([]);
  expect(saved.settings.baseUrl).toBe('https://new.example');
  persistence.unsubscribe();
});
test('saving unchanged connection settings keeps an active refresh valid', async () => {
  const target = makeStore();
  const old = deferred<(typeof item)[]>();
  jest.spyOn(api, 'all').mockReturnValue(old.promise);
  const pending = target.dispatch(refreshReturns());
  target.dispatch(settingsChanged({...target.getState().returns.settings}));
  old.resolve([item]);
  await pending;
  expect(target.getState().returns.items).toEqual([item]);
});
