jest.mock('axios');
const axios = require('axios');
const Provider = require('../src/services/ProviderService');
const AI = require('../src/services/AIService');
afterEach(() => {
  jest.resetAllMocks();
  delete process.env.SHIPPING_ADAPTER_URL;
  delete process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_MODEL;
});
test('label adapter requires carrier-issued tracking, not generated values', async () => {
  process.env.SHIPPING_ADAPTER_URL = 'https://shipping.example';
  axios.post.mockResolvedValue({
    data: {labelUrl: 'https://carrier.example/label'},
  });
  await expect(Provider.label({id: 'r1'})).rejects.toThrow('incomplete');
});
test('adapter forwards idempotency keys and validates pickup confirmation', async () => {
  process.env.SHIPPING_ADAPTER_URL = 'https://shipping.example';
  axios.post.mockResolvedValue({
    data: {confirmationId: 'P1', scheduledAt: '2030-01-01T10:00:00Z'},
  });
  expect(
    (await Provider.pickup({id: 'r1'}, 'Address', '2030-01-01'))
      .pickupConfirmation,
  ).toBe('P1');
  expect(axios.post.mock.calls[0][2].headers['Idempotency-Key']).toBe(
    'r1-pickup',
  );
});
test('OpenAI uses Responses structured output and disables server-side storage', async () => {
  process.env.OPENAI_API_KEY = 'test';
  process.env.OPENAI_MODEL = 'configured-model';
  axios.post.mockResolvedValue({
    data: {
      status: 'completed',
      output: [
        {
          content: [
            {
              type: 'output_text',
              text: '{"orderId":"123","retailer":"Amazon","amount":null}',
            },
          ],
        },
      ],
    },
  });
  expect((await AI.parseEmail('order email')).orderId).toBe('123');
  const payload = axios.post.mock.calls[0][1];
  expect(payload.store).toBe(false);
  expect(payload.text.format.type).toBe('json_schema');
});
test('OpenAI incomplete responses and missing keys are errors', async () => {
  await expect(AI.parseEmail('email')).rejects.toThrow('Configure');
  process.env.OPENAI_API_KEY = 'test';
  process.env.OPENAI_MODEL = 'configured-model';
  axios.post.mockResolvedValue({data: {status: 'incomplete'}});
  await expect(AI.parseEmail('email')).rejects.toThrow('did not complete');
});

test('AI cannot return an unsupported retailer even if it ignores its schema', async () => {
  process.env.OPENAI_API_KEY = 'test';
  process.env.OPENAI_MODEL = 'configured-model';
  axios.post.mockResolvedValue({
    data: {
      status: 'completed',
      output: [
        {
          content: [
            {type: 'output_text', text: '{"orderId":"123","retailer":"Nike"}'},
          ],
        },
      ],
    },
  });
  await expect(AI.parseEmail('Nike order')).rejects.toMatchObject({
    status: 422,
  });
});
