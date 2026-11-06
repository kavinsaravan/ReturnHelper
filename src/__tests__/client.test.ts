import {request, configureApi} from '../api/client';
afterEach(() => jest.restoreAllMocks());
test('API errors keep the server message and attach access credentials', async () => {
  configureApi({baseUrl: 'https://personal.example', token: 'secret'});
  globalThis.fetch = jest.fn().mockResolvedValue({
    ok: false,
    status: 401,
    json: async () => ({error: 'Access denied'}),
  });
  await expect(request('/returns')).rejects.toThrow('Access denied');
  expect(
    (globalThis.fetch as jest.Mock).mock.calls[0][1].headers.Authorization,
  ).toBe('Bearer secret');
});
test('network errors provide recovery instructions', async () => {
  globalThis.fetch = jest
    .fn()
    .mockRejectedValue(new TypeError('Failed to fetch'));
  await expect(request('/returns')).rejects.toThrow('Check your connection');
});
test('invalid server responses cannot masquerade as successful data', async () => {
  globalThis.fetch = jest.fn().mockResolvedValue({
    ok: false,
    status: 502,
    json: async () => {
      throw new Error('invalid JSON');
    },
  });
  await expect(request('/returns')).rejects.toThrow('invalid response');
});
