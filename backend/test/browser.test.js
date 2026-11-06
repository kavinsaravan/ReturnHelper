jest.mock('puppeteer', () => ({launch: jest.fn()}));
jest.mock('dns/promises', () => ({
  lookup: jest.fn().mockResolvedValue([{address: '8.8.8.8'}]),
}));
const puppeteer = require('puppeteer');
const AI = require('../src/services/AIService');
const Agent = require('../src/services/LiveBrowserAgent');
let page, close;
beforeEach(() => {
  process.env.OPENAI_API_KEY = 'test';
  process.env.OPENAI_MODEL = 'test';
  page = {
    setRequestInterception: jest.fn(),
    on: jest.fn(),
    goto: jest.fn(),
    url: () => 'https://www.amazon.com/',
    evaluate: jest.fn(),
    click: jest.fn(),
  };
  close = jest.fn();
  puppeteer.launch.mockResolvedValue({newPage: async () => page, close});
});
afterEach(() => {
  jest.restoreAllMocks();
  delete process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_MODEL;
});
const item = {
  retailer: 'Amazon',
  orderId: '12345',
  instruction: 'return headphones',
};
test('requires manual action for login and always closes its browser', async () => {
  page.evaluate.mockResolvedValue({text: 'Sign in', fields: []});
  jest.spyOn(AI, 'structured').mockResolvedValue({
    action: 'manual',
    message: 'Sign in on the retailer site.',
  });
  expect((await Agent.processReturn(item)).actionRequired).toContain('Sign in');
  expect(close).toHaveBeenCalled();
});
test('a fabricated confirmation cannot finish the return', async () => {
  page.evaluate.mockResolvedValue({text: 'Order details 12345', fields: []});
  jest.spyOn(AI, 'structured').mockResolvedValue({
    action: 'done',
    confirmationNumber: 'FAKE',
    message: 'done',
  });
  expect((await Agent.processReturn(item)).confirmationNumber).toBeUndefined();
});
test('order page text alone cannot prove that a return was submitted', async () => {
  page.evaluate.mockResolvedValue({text: 'Order details 12345', fields: []});
  jest.spyOn(AI, 'structured').mockResolvedValue({
    action: 'done',
    confirmationNumber: '12345',
    message: 'done',
  });
  expect((await Agent.processReturn(item)).actionRequired).toBeTruthy();
});
test('accepts a confirmation only when it is present on a confirmed return page', async () => {
  page.evaluate
    .mockResolvedValueOnce({
      text: 'Return confirmed. Confirmation number RET123',
      fields: [],
    })
    .mockResolvedValueOnce(undefined);
  jest.spyOn(AI, 'structured').mockResolvedValue({
    action: 'done',
    confirmationNumber: 'RET123',
    message: 'Pack your item.',
  });
  expect((await Agent.processReturn(item)).confirmationNumber).toBe('RET123');
  expect(close).toHaveBeenCalled();
});
test('rejects credentials or invented field values', async () => {
  page.evaluate.mockResolvedValue({
    text: 'Return form',
    fields: [{index: 0, type: 'text', label: 'Address'}],
  });
  jest.spyOn(AI, 'structured').mockResolvedValue({
    action: 'fill',
    index: 0,
    value: 'Invented address',
    message: 'Fill address',
  });
  expect((await Agent.processReturn(item)).actionRequired).toContain(
    'not supplied',
  );
  expect(close).toHaveBeenCalled();
});
