import {Platform} from 'react-native';
import {shareLabel} from '../services/shareLabel';
import type {
  OrderDetails,
  ReturnRequest,
  ReturnInitiationRequest,
} from '../types/ReturnRequest';
export const defaultBaseUrl =
  Platform.OS === 'web'
    ? typeof window !== 'undefined' && window.location.port === '3000'
      ? ''
      : 'http://localhost:5000'
    : Platform.OS === 'android'
      ? 'http://10.0.2.2:5000'
      : 'http://localhost:5000';
let config = {baseUrl: defaultBaseUrl, token: ''};
export function configureApi(next: typeof config) {
  config = next;
}
export function apiUrl(path: string) {
  return `${config.baseUrl}${path}`;
}
export async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 65000);
  try {
    const response = await fetch(apiUrl(`/api${path}`), {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(config.token ? {Authorization: `Bearer ${config.token}`} : {}),
        ...options.headers,
      },
    });
    const body = await response
      .json()
      .catch(() => ({error: 'Server returned an invalid response.'}));
    if (!response.ok) {
      throw new Error(
        typeof body.error === 'string'
          ? body.error
          : body.error?.message || `Request failed (${response.status})`,
      );
    }
    if (!body || !Object.prototype.hasOwnProperty.call(body, 'data')) {
      throw new Error('Server returned an invalid response.');
    }
    return body.data;
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('The request timed out. Refresh before retrying.');
    }
    if (error instanceof TypeError) {
      throw new Error(
        'Cannot reach the API. Check your connection and API URL in Settings.',
      );
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
export const api = {
  all: () => request<ReturnRequest[]>('/returns'),
  parse: (emailContent: string, useAI: boolean) =>
    request<OrderDetails>('/email/parse', {
      method: 'POST',
      body: JSON.stringify({emailContent, useAI}),
    }),
  create: (payload: ReturnInitiationRequest, key: string) =>
    request<ReturnRequest>('/returns', {
      method: 'POST',
      headers: {'Idempotency-Key': key},
      body: JSON.stringify(payload),
    }),
  action: (id: string, operation: string, payload: object = {}) =>
    request<ReturnRequest>(`/returns/${encodeURIComponent(id)}/${operation}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  capabilities: () =>
    request<{
      demo: boolean;
      ai: boolean;
      shipping: boolean;
      inbound: boolean;
    }>('/capabilities'),
};
export async function openLabel(item: ReturnRequest) {
  if (!item.shippingLabelUrl) {
    throw new Error('No shipping label available.');
  }
  if (item.shippingLabelUrl.startsWith('/api/')) {
    await shareLabel(apiUrl(item.shippingLabelUrl), config.token);
    return;
  }
  if (!item.shippingLabelUrl.startsWith('https://')) {
    throw new Error('Label URL must use HTTPS.');
  }
  const {Linking} = await import('react-native');
  await Linking.openURL(item.shippingLabelUrl);
}
