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
  fireEvent.press(ui.getByText('View 12345'));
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
    expect(api.action).toHaveBeenCalledWith('r1', 'confirm', undefined),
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
