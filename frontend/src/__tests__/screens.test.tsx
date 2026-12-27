import React from 'react';
import {Provider} from 'react-redux';
import {render, fireEvent, waitFor, act} from '@testing-library/react-native';
import {makeStore, refreshReturns} from '../store';
import {api} from '../api/client';
import Dashboard from '../screens/ReturnsDashboardScreen';
import Details from '../screens/ReturnDetailsScreen';
import EmailInput from '../screens/EmailInputScreen';
const mockNavigate = jest.fn();
const mockReplace = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({navigate: mockNavigate, replace: mockReplace}),
  useRoute: () => ({params: {returnId: 'r1'}}),
}));
const item: any = {
  id: 'r1',
  orderId: '12345',
  retailer: 'Amazon',
  productName: 'Headphones',
  status: 'failed',
  mode: 'live',
  instruction: 'return this',
  progressSteps: [],
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
  errorMessage: 'Retailer unavailable',
};
beforeEach(() => {
  jest.useFakeTimers();
  jest.restoreAllMocks();
  mockNavigate.mockClear();
  mockReplace.mockClear();
});
async function withItem(component: React.ReactElement, value = item) {
  const store = makeStore();
  jest.spyOn(api, 'all').mockResolvedValue([value]);
  await store.dispatch(refreshReturns());
  return {store, ...render(<Provider store={store}>{component}</Provider>)};
}
test('dashboard shows saved returns and opens details', async () => {
  const ui = await withItem(<Dashboard />);
  fireEvent.press(ui.getByRole('button', {name: 'View 12345'}));
  expect(mockNavigate).toHaveBeenCalledWith('ReturnDetails', {
    returnId: 'r1',
  });
});
test('failed details show the actual error and offer retry, never success', async () => {
  const ui = await withItem(<Details />);
  expect(ui.getByText('Retailer unavailable')).toBeTruthy();
  expect(ui.queryByText('Ready to ship')).toBeNull();
  jest.spyOn(api, 'action').mockResolvedValue({
    ...item,
    status: 'processing',
    errorMessage: undefined,
  });
  fireEvent.press(ui.getByText('Retry processing'));
  await waitFor(() => expect(ui.getByText('Processing')).toBeTruthy());
});
test('pending returns need explicit confirmation', async () => {
  const ui = await withItem(<Details />, {
    ...item,
    status: 'pending',
    errorMessage: undefined,
  });
  jest.spyOn(api, 'action').mockResolvedValue({...item, status: 'processing'});
  fireEvent.press(ui.getByText('Confirm and start return'));
  await waitFor(() =>
    expect(api.action).toHaveBeenCalledWith('r1', 'confirm', {revision: 0}),
  );
});
test('email parsing failures are shown and manual entry remains available', async () => {
  const target = makeStore();
  const ui = render(
    <Provider store={target}>
      <EmailInput />
    </Provider>,
  );
  jest.spyOn(api, 'parse').mockRejectedValue(new Error('No order found'));
  fireEvent.changeText(
    ui.getByLabelText('Order confirmation email'),
    'bad email',
  );
  fireEvent.press(ui.getByText('Extract order details'));
  await waitFor(() => expect(ui.getByText('No order found')).toBeTruthy());
  fireEvent.press(ui.getByText('Enter order manually'));
  expect(ui.getByLabelText('Order number')).toBeTruthy();
});
test('reviewed order saves a draft before processing', async () => {
  const target = makeStore();
  const ui = render(
    <Provider store={target}>
      <EmailInput />
    </Provider>,
  );
  jest.spyOn(api, 'parse').mockResolvedValue({
    orderId: '12345',
    retailer: 'Amazon',
    customerEmail: 'buyer@example.com',
  });
  jest.spyOn(api, 'create').mockResolvedValue({...item, status: 'pending'});
  fireEvent.changeText(
    ui.getByLabelText('Order confirmation email'),
    'Order #12345',
  );
  fireEvent.press(ui.getByText('Extract order details'));
  await waitFor(() =>
    expect(ui.getByText('Save for confirmation')).toBeTruthy(),
  );
  fireEvent.press(ui.getByText('Save for confirmation'));
  await waitFor(() =>
    expect(mockReplace).toHaveBeenCalledWith('ReturnDetails', {
      returnId: 'r1',
    }),
  );
  expect(api.create).toHaveBeenCalledWith(
    expect.objectContaining({mode: 'live'}),
    expect.any(String),
  );
});

afterEach(async () => {
  await act(async () => {
    jest.runAllTimers();
  });
  jest.useRealTimers();
});

test('forwarded drafts can be corrected before processing', async () => {
  const ui = await withItem(<EmailInput />, {...item, status: 'pending'});
  jest
    .spyOn(api, 'action')
    .mockResolvedValue({...item, status: 'pending', orderId: 'CORRECT-123'});
  fireEvent.changeText(ui.getByLabelText('Order number'), 'CORRECT-123');
  fireEvent.press(ui.getByText('Save updated details'));
  await waitFor(() =>
    expect(api.action).toHaveBeenCalledWith(
      'r1',
      'edit',
      expect.objectContaining({
        orderDetails: expect.objectContaining({orderId: 'CORRECT-123'}),
      }),
    ),
  );
});

test('manual review offers only Amazon, Target, and Walmart', () => {
  const target = makeStore();
  const ui = render(
    <Provider store={target}>
      <EmailInput />
    </Provider>,
  );
  fireEvent.press(ui.getByText('Enter order manually'));
  expect(ui.getByText('Amazon')).toBeTruthy();
  expect(ui.getByText('Target')).toBeTruthy();
  expect(ui.getByText('Walmart')).toBeTruthy();
  expect(ui.queryByText('Nike')).toBeNull();
  expect(ui.queryByLabelText('Search retailers')).toBeNull();
});
test('historical unsupported returns have no processing actions', async () => {
  const ui = await withItem(<Details />, {...item, retailer: 'Nike'});
  expect(ui.getByText('Unsupported retailer')).toBeTruthy();
  expect(ui.queryByText('Retry processing')).toBeNull();
});

test('unchanged retries reuse the draft key and edited orders get a fresh key', async () => {
  const target = makeStore();
  const ui = render(
    <Provider store={target}>
      <EmailInput />
    </Provider>,
  );
  fireEvent.press(ui.getByText('Enter order manually'));
  fireEvent.changeText(ui.getByLabelText('Order number'), 'FIRST-123');
  fireEvent.press(ui.getByText('Amazon'));
  const create = jest
    .spyOn(api, 'create')
    .mockRejectedValueOnce(new Error('Response lost'))
    .mockRejectedValueOnce(new Error('Response lost again'))
    .mockResolvedValueOnce({...item, status: 'pending', orderId: 'SECOND-456'});
  fireEvent.press(ui.getByText('Save for confirmation'));
  await waitFor(() => expect(ui.getByText('Response lost')).toBeTruthy());
  fireEvent.press(ui.getByText('Save for confirmation'));
  await waitFor(() => expect(ui.getByText('Response lost again')).toBeTruthy());
  expect(create.mock.calls[1][1]).toBe(create.mock.calls[0][1]);
  fireEvent.changeText(ui.getByLabelText('Order number'), 'SECOND-456');
  fireEvent.press(ui.getByText('Save for confirmation'));
  await waitFor(() => expect(mockReplace).toHaveBeenCalled());
  expect(create.mock.calls[2][1]).not.toBe(create.mock.calls[0][1]);
  expect(create.mock.calls[2][0].orderDetails.orderId).toBe('SECOND-456');
});
test('background refresh does not hide a failed action in return details', async () => {
  const ui = await withItem(<Details />, {...item, errorMessage: undefined});
  jest.spyOn(api, 'action').mockRejectedValue(new Error('Retry failed'));
  fireEvent.press(ui.getByText('Retry processing'));
  await waitFor(() => expect(ui.getByText('Retry failed')).toBeTruthy());
  await act(async () => {
    await ui.store.dispatch(refreshReturns());
  });
  expect(ui.getByText('Retry failed')).toBeTruthy();
});

test('a retailer label can gain tracking details and enable pickup without new postage', async () => {
  const labelItem = {
    ...item,
    status: 'completed',
    errorMessage: undefined,
    confirmationNumber: 'RET-123',
    shippingLabelUrl: 'https://retailer.example/label.pdf',
  };
  const ui = await withItem(<Details />, labelItem);
  expect(ui.queryByText('Schedule courier pickup')).toBeNull();
  const shipping = {
    carrier: 'UPS',
    trackingNumber: 'TRACK-123',
    trackingUrl: 'https://carrier.example/track/TRACK-123',
  };
  jest.spyOn(api, 'action').mockResolvedValue({...labelItem, ...shipping});
  fireEvent.changeText(ui.getByLabelText('Carrier'), shipping.carrier);
  fireEvent.changeText(
    ui.getByLabelText('Tracking number'),
    shipping.trackingNumber,
  );
  fireEvent.changeText(
    ui.getByLabelText('Tracking URL (HTTPS)'),
    shipping.trackingUrl,
  );
  fireEvent.press(ui.getByText('Save shipping details'));
  await waitFor(() =>
    expect(api.action).toHaveBeenCalledWith('r1', 'shipping-details', shipping),
  );
  await waitFor(() =>
    expect(ui.getByText('Schedule courier pickup')).toBeTruthy(),
  );
  expect(ui.getByText('Track shipment')).toBeTruthy();
  expect(ui.queryByText('Save shipping details')).toBeNull();
});

test('confirmation includes the revision the user reviewed', async () => {
  const ui = await withItem(<Details />, {
    ...item,
    status: 'pending',
    revision: 7,
  });
  jest
    .spyOn(api, 'action')
    .mockResolvedValue({...item, status: 'processing', revision: 8});
  fireEvent.press(ui.getByText('Confirm and start return'));
  await waitFor(() =>
    expect(api.action).toHaveBeenCalledWith('r1', 'confirm', {revision: 7}),
  );
});
