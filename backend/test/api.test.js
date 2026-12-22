const request = require('supertest');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const {createApp} = require('../src/app');
const Repository = require('../src/services/ReturnRepository');
const Workflow = require('../src/services/WorkflowService');
const Provider = require('../src/services/ProviderService');
const LiveBrowserAgent = require('../src/services/LiveBrowserAgent');
let dir, repo, workflow, app;
beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'returns-test-'));
  repo = new Repository(path.join(dir, 'returns.json'));
  workflow = new Workflow(repo);
  app = createApp({repository: repo, workflow});
  process.env.ENABLE_DEMO = 'true';
  delete process.env.API_TOKEN;
  delete process.env.SHIPPING_ADAPTER_URL;
  delete process.env.RETAILER_ADAPTER_URL;
});
afterEach(async () => {
  jest.restoreAllMocks();
  delete process.env.INBOUND_EMAIL_SECRET;
  await fs.rm(dir, {recursive: true, force: true});
});
const details = {
  orderId: '112-1234567-1234567',
  retailer: 'Amazon',
  customerEmail: 'buyer@example.com',
  productName: 'Headphones',
};
const draft = () =>
  request(app).post('/api/returns').send({
    orderDetails: details,
    mode: 'demo',
    instruction: 'return headphones',
  });
test('creates a draft and idempotent retries do not duplicate it', async () => {
  const first = await request(app)
    .post('/api/returns')
    .set('Idempotency-Key', 'one')
    .send({orderDetails: details});
  const second = await request(app)
    .post('/api/returns')
    .set('Idempotency-Key', 'one')
    .send({orderDetails: details});
  expect(first.status).toBe(201);
  expect(first.body.data.status).toBe('pending');
  expect(second.body.data.id).toBe(first.body.data.id);
  expect(await repo.all()).toHaveLength(1);
});
test('demo completes without MongoDB and produces a real, clearly marked PDF', async () => {
  const {body} = await draft();
  await workflow.run(body.data.id);
  const item = await repo.get(body.data.id);
  expect(item.status).toBe('completed');
  expect(item.pickupScheduled).toBeUndefined();
  const result = await request(app).get(item.shippingLabelUrl);
  expect(result.status).toBe(200);
  expect(result.headers['content-type']).toContain('application/pdf');
  expect(result.body.subarray(0, 4).toString()).toBe('%PDF');
});
test('missing live setup requires action instead of fabricating success', async () => {
  jest
    .spyOn(LiveBrowserAgent, 'processReturn')
    .mockResolvedValue({actionRequired: 'Retailer login required'});
  const item = await repo.create(details, 'return this', 'live');
  await workflow.run(item.id);
  const result = await repo.get(item.id);
  expect(result.status).toBe('action_required');
  expect(result.confirmationNumber).toBeUndefined();
  expect(result.shippingLabelUrl).toBeUndefined();
});
test('retailer confirmation persists; retrying shipping never submits a second retailer return', async () => {
  const automate = jest
    .spyOn(LiveBrowserAgent, 'processReturn')
    .mockResolvedValue({confirmationNumber: 'REAL-123'});
  const item = await repo.create(details, 'return this', 'live');
  await workflow.run(item.id);
  expect((await repo.get(item.id)).status).toBe('action_required');
  process.env.SHIPPING_ADAPTER_URL = 'https://adapter.example';
  jest
    .spyOn(Provider, 'label')
    .mockRejectedValueOnce(new Error('Carrier unavailable'))
    .mockResolvedValue({
      shippingLabelUrl: 'https://carrier.example/label.pdf',
      trackingNumber: 'T1',
      trackingUrl: 'https://carrier.example/T1',
      carrier: 'UPS',
    });
  await workflow.run(item.id);
  expect((await repo.get(item.id)).status).toBe('failed');
  await workflow.run(item.id);
  expect((await repo.get(item.id)).status).toBe('completed');
  expect(automate).toHaveBeenCalledTimes(1);
});
test('uncertain retailer failure is visible and does not create a label', async () => {
  jest
    .spyOn(LiveBrowserAgent, 'processReturn')
    .mockRejectedValue(new Error('Timeout'));
  const item = await repo.create(details, 'return this', 'live');
  await workflow.run(item.id);
  const result = await repo.get(item.id);
  expect(result.status).toBe('failed');
  expect(result.errorMessage).toContain('avoid duplicates');
  expect(result.shippingLabelUrl).toBeUndefined();
});
test('restart restores records and flags interrupted processing', async () => {
  const item = await repo.create(details, 'return this', 'live');
  await repo.update(item.id, {status: 'processing'});
  const restored = new Repository(repo.filename);
  await new Workflow(restored).recover();
  expect((await restored.get(item.id)).status).toBe('action_required');
});
test('concurrent updates preserve every progress step', async () => {
  const item = await repo.create(details, 'return this', 'live');
  await Promise.all(
    Array.from({length: 10}, (_, i) =>
      repo.update(
        item.id,
        {},
        {title: String(i), description: 'step', completed: true},
      ),
    ),
  );
  expect((await repo.get(item.id)).progressSteps).toHaveLength(10);
});
test('pickup is stored only when the courier returns confirmation', async () => {
  const item = await repo.create(details, 'return this', 'live');
  await repo.update(item.id, {
    shippingLabelUrl: 'https://carrier.example/label.pdf',
    trackingNumber: 'T1',
  });
  jest
    .spyOn(Provider, 'pickup')
    .mockRejectedValueOnce(new Error('Courier unavailable'))
    .mockResolvedValue({
      pickupConfirmation: 'P1',
      pickupScheduled: '2030-01-01T10:00:00Z',
    });
  const payload = {address: '123 Main St', date: '2030-01-01T10:00:00Z'};
  expect(
    (await request(app).post(`/api/returns/${item.id}/pickup`).send(payload))
      .status,
  ).toBe(502);
  expect((await repo.get(item.id)).pickupScheduled).toBeUndefined();
  const result = await request(app)
    .post(`/api/returns/${item.id}/pickup`)
    .send(payload);
  expect(result.body.data.pickupConfirmation).toBe('P1');
});
test('inbound email authenticates, deduplicates, and creates a reviewable draft', async () => {
  process.env.INBOUND_EMAIL_SECRET = 'test-secret';
  const payload = {
    eventId: 'mail-1',
    text: 'Amazon\nOrder #12345\nEmail: buyer@example.com',
  };
  expect(
    (await request(app).post('/api/email/inbound').send(payload)).status,
  ).toBe(401);
  const result = await request(app)
    .post('/api/email/inbound')
    .set('X-Inbound-Secret', 'test-secret')
    .send(payload);
  await request(app)
    .post('/api/email/inbound')
    .set('X-Inbound-Secret', 'test-secret')
    .send(payload);
  expect(result.body.data.status).toBe('pending');
  expect(await repo.all()).toHaveLength(1);
});
test('personal API token protects history and label downloads', async () => {
  process.env.API_TOKEN = 'private';
  expect((await request(app).get('/api/returns')).status).toBe(401);
  expect(
    (
      await request(app)
        .get('/api/returns')
        .set('Authorization', 'Bearer private')
    ).status,
  ).toBe(200);
});
test('invalid fields and unsafe manual label URLs are rejected', async () => {
  expect(
    (
      await request(app)
        .post('/api/returns')
        .send({orderDetails: {orderId: '1', retailer: 'Unknown'}})
    ).status,
  ).toBe(400);
  const {body} = await draft();
  expect(
    (
      await request(app).post(`/api/returns/${body.data.id}/received`).send({
        confirmationNumber: 'C1',
        shippingLabelUrl: 'javascript:alert(1)',
      })
    ).status,
  ).toBe(400);
});
test('demo mode must be explicitly enabled', async () => {
  delete process.env.ENABLE_DEMO;
  expect((await draft()).status).toBe(400);
});

test('forwarded draft details can be corrected before confirmation', async () => {
  const {body} = await draft();
  const result = await request(app)
    .post(`/api/returns/${body.data.id}/edit`)
    .send({
      orderDetails: {...details, orderId: 'CORRECT-123'},
      instruction: 'return the headphones',
    });
  expect(result.status).toBe(200);
  expect(result.body.data.orderId).toBe('CORRECT-123');
  await workflow.run(body.data.id);
  expect(
    (
      await request(app)
        .post(`/api/returns/${body.data.id}/edit`)
        .send({orderDetails: details, instruction: 'change'})
    ).status,
  ).toBe(409);
});

test.each(['Amazon', 'Target', 'Walmart'])(
  'accepts a draft for %s',
  async (retailer) => {
    const result = await request(app)
      .post('/api/returns')
      .send({orderDetails: {...details, retailer}});
    expect(result.status).toBe(201);
    expect(result.body.data.retailer).toBe(retailer);
  },
);
test('exposes exactly the three supported retailers and rejects all others', async () => {
  const result = await request(app).get('/api/retailers');
  expect(result.body.data.map((r) => r.name).sort()).toEqual([
    'Amazon',
    'Target',
    'Walmart',
  ]);
  expect(
    (
      await request(app)
        .post('/api/returns')
        .send({orderDetails: {...details, retailer: 'Nike'}})
    ).status,
  ).toBe(400);
});
test('rejects forwarded emails from unsupported retailers without creating drafts', async () => {
  process.env.INBOUND_EMAIL_SECRET = 'test-secret';
  const result = await request(app)
    .post('/api/email/inbound')
    .set('X-Inbound-Secret', 'test-secret')
    .send({
      eventId: 'unsupported',
      text: 'From: orders@nike.com\nOrder #12345',
    });
  expect(result.status).toBe(422);
  expect(await repo.all()).toHaveLength(0);
});
test.each(['confirm', 'retry', 'pickup', 'tracking', 'received'])(
  'blocks %s for historical unsupported returns',
  async (operation) => {
    const item = await repo.create(
      {...details, retailer: 'Nike'},
      'return this',
      'live',
    );
    const result = await request(app)
      .post(`/api/returns/${item.id}/${operation}`)
      .send({});
    expect(result.status).toBe(422);
    expect(result.body.error).toContain('Only Amazon, Target, and Walmart');
    expect((await request(app).get(`/api/returns/${item.id}`)).status).toBe(
      200,
    );
  },
);
test('workflow cannot bypass the retailer restriction through an adapter or demo', async () => {
  const automate = jest.spyOn(LiveBrowserAgent, 'processReturn');
  const provider = jest.spyOn(Provider, 'call');
  const item = await repo.create(
    {...details, retailer: 'Nike'},
    'return this',
    'demo',
  );
  await workflow.run(item.id);
  expect((await repo.get(item.id)).status).toBe('action_required');
  expect(automate).not.toHaveBeenCalled();
  expect(provider).not.toHaveBeenCalled();
});

test('rejects a reused request key for changed details instead of returning the wrong draft', async () => {
  const first = await request(app)
    .post('/api/returns')
    .set('Idempotency-Key', 'same')
    .send({orderDetails: details});
  const changed = await request(app)
    .post('/api/returns')
    .set('Idempotency-Key', 'same')
    .send({
      orderDetails: {...details, retailer: 'Target', orderId: 'OTHER-123'},
    });
  expect(changed.status).toBe(409);
  expect(await repo.all()).toHaveLength(1);
  expect((await repo.get(first.body.data.id)).retailer).toBe('Amazon');
});
test('the original creation request can be retried after a draft is edited', async () => {
  const first = await request(app)
    .post('/api/returns')
    .set('Idempotency-Key', 'edit-retry')
    .send({orderDetails: details});
  await repo.update(first.body.data.id, {productName: 'Corrected product'});
  const retry = await request(app)
    .post('/api/returns')
    .set('Idempotency-Key', 'edit-retry')
    .send({orderDetails: details});
  expect(retry.status).toBe(201);
  expect(retry.body.data.id).toBe(first.body.data.id);
  expect(retry.body.data.productName).toBe('Corrected product');
});
test('legacy request keys still deduplicate equivalent payloads and reject changes', async () => {
  const item = await repo.create(details, 'return this', 'live', 'legacy-key');
  await repo.update(item.id, {requestFingerprint: undefined});
  const retry = await repo.create(
    Object.fromEntries(Object.entries(details).reverse()),
    'return this',
    'live',
    'legacy-key',
  );
  expect(retry.id).toBe(item.id);
  await expect(
    repo.create(
      {...details, orderId: 'DIFFERENT-123'},
      'return this',
      'live',
      'legacy-key',
    ),
  ).rejects.toMatchObject({status: 409});
});
test('only order fields are persisted even if a caller supplies an email body or unused fields', async () => {
  const item = await repo.create(
    {
      ...details,
      rawEmailContent: 'PRIVATE EMAIL BODY',
      orderUrl: 'https://unused.example',
    },
    'return this',
    'live',
  );
  expect(item).not.toHaveProperty('rawEmailContent');
  expect(item).not.toHaveProperty('orderUrl');
  expect(await fs.readFile(repo.filename, 'utf8')).not.toContain(
    'PRIVATE EMAIL BODY',
  );
});
test('parsed email responses contain order fields without echoing the email or unused URL', async () => {
  const response = await request(app).post('/api/email/parse').send({
    emailContent:
      'From: orders@amazon.com\nOrder #12345\nProduct: Headphones\nEmail: buyer@example.com',
  });
  expect(response.status).toBe(200);
  expect(response.body.data.orderId).toBe('12345');
  expect(response.body.data).not.toHaveProperty('rawEmailContent');
  expect(response.body.data).not.toHaveProperty('orderUrl');
});

// Hold both route lookups until they have read the same pending revision.
async function raceOnSnapshot(item, operations) {
  const get = repo.get.bind(repo);
  let release;
  const ready = new Promise((resolve) => {
    release = resolve;
  });
  let readers = 0;
  jest.spyOn(repo, 'get').mockImplementation(async (id) => {
    const snapshot = await get(id);
    if (id === item.id && readers < operations.length) {
      readers += 1;
      if (readers === operations.length) release();
      await ready;
    }
    return snapshot;
  });
  return Promise.all(
    operations.map(({operation, body = {}}) =>
      request(app).post(`/api/returns/${item.id}/${operation}`).send(body),
    ),
  );
}

test.each([false, true])(
  'concurrent editing and confirmation cannot both succeed (edit first: %s)',
  async (editFirst) => {
    const item = await repo.create(details, 'return headphones', 'live');
    const run = jest.spyOn(workflow, 'run').mockResolvedValue();
    const edit = {
      operation: 'edit',
      body: {
        orderDetails: {...details, productName: 'Changed item'},
        instruction: 'return changed item',
      },
    };
    const confirm = {operation: 'confirm', body: {revision: item.revision}};
    const operations = editFirst ? [edit, confirm] : [confirm, edit];
    const results = await raceOnSnapshot(item, operations);
    expect(results.filter((result) => result.status === 409)).toHaveLength(1);
    const saved = await repo.get(item.id);
    if (saved.status === 'processing') {
      expect(saved.productName).toBe(details.productName);
      expect(run).toHaveBeenCalledTimes(1);
    } else {
      expect(saved.status).toBe('pending');
      expect(saved.productName).toBe('Changed item');
      expect(run).not.toHaveBeenCalled();
    }
  },
);

test('a confirmation for an earlier reviewed revision is rejected after an edit', async () => {
  const item = await repo.create(details, 'return headphones', 'live');
  const run = jest.spyOn(workflow, 'run').mockResolvedValue();
  await request(app)
    .post(`/api/returns/${item.id}/edit`)
    .send({
      orderDetails: {...details, productName: 'Changed item'},
      instruction: 'return changed item',
    })
    .expect(200);
  const stale = await request(app)
    .post(`/api/returns/${item.id}/confirm`)
    .send({revision: item.revision});
  expect(stale.status).toBe(409);
  expect(run).not.toHaveBeenCalled();
  const current = await repo.get(item.id);
  await request(app)
    .post(`/api/returns/${item.id}/confirm`)
    .send({revision: current.revision})
    .expect(202);
  expect(run).toHaveBeenCalledTimes(1);
});

test('concurrent confirmations start only one workflow', async () => {
  const item = await repo.create(details, 'return headphones', 'live');
  const run = jest.spyOn(workflow, 'run').mockResolvedValue();
  const results = await raceOnSnapshot(item, [
    {operation: 'confirm'},
    {operation: 'confirm'},
  ]);
  expect(results.map((result) => result.status).sort()).toEqual([202, 409]);
  expect(run).toHaveBeenCalledTimes(1);
});

test('an invalid shipping URL never loses a retailer confirmation or resubmits on retry', async () => {
  const automate = jest
    .spyOn(LiveBrowserAgent, 'processReturn')
    .mockResolvedValue({
      confirmationNumber: 'REAL-123',
      shippingLabelUrl: 'http://retailer.example/label.pdf',
    });
  const item = await repo.create(details, 'return headphones', 'live');
  await workflow.run(item.id);
  const failed = await repo.get(item.id);
  expect(failed.status).toBe('failed');
  expect(failed.confirmationNumber).toBe('REAL-123');
  expect(failed.shippingLabelUrl).toBeUndefined();
  process.env.SHIPPING_ADAPTER_URL = 'https://shipping.example';
  const label = jest.spyOn(Provider, 'label').mockResolvedValue({
    shippingLabelUrl: 'https://carrier.example/label.pdf',
    trackingNumber: 'TRACK-123',
    trackingUrl: 'https://carrier.example/track',
    carrier: 'UPS',
  });
  // Simulate a restart: the confirmation must survive outside the original workflow instance.
  const restored = new Repository(repo.filename);
  await new Workflow(restored).run(item.id);
  expect(automate).toHaveBeenCalledTimes(1);
  expect(label).toHaveBeenCalledTimes(1);
  expect((await restored.get(item.id)).status).toBe('completed');
});

test('confirmation is retained when the retailer also requests manual action', async () => {
  const automate = jest
    .spyOn(LiveBrowserAgent, 'processReturn')
    .mockResolvedValue({
      confirmationNumber: 'REAL-123',
      actionRequired: 'Collect the label manually.',
    });
  const item = await repo.create(details, 'return headphones', 'live');
  await workflow.run(item.id);
  expect((await repo.get(item.id)).confirmationNumber).toBe('REAL-123');
  await workflow.run(item.id);
  expect(automate).toHaveBeenCalledTimes(1);
});

const shippingDetails = {
  carrier: 'UPS',
  trackingNumber: 'TRACK-123',
  trackingUrl: 'https://carrier.example/track/TRACK-123',
};
async function retailerLabel() {
  const item = await repo.create(details, 'return headphones', 'live');
  await repo.update(item.id, {
    status: 'completed',
    confirmationNumber: 'REAL-123',
    shippingLabelUrl: 'https://retailer.example/prepaid.pdf',
  });
  return item;
}

test('adding tracking to an existing prepaid label enables pickup without buying another label', async () => {
  const item = await retailerLabel();
  const label = jest.spyOn(Provider, 'label');
  const result = await request(app)
    .post(`/api/returns/${item.id}/shipping-details`)
    .send(shippingDetails);
  expect(result.status).toBe(200);
  expect(result.body.data).toMatchObject(shippingDetails);
  expect(result.body.data.shippingLabelUrl).toBe(
    'https://retailer.example/prepaid.pdf',
  );
  expect(label).not.toHaveBeenCalled();
  const pickup = jest.spyOn(Provider, 'pickup').mockResolvedValue({
    pickupConfirmation: 'PICKUP-123',
    pickupScheduled: '2030-01-01T10:00:00Z',
  });
  await request(app)
    .post(`/api/returns/${item.id}/pickup`)
    .send({
      address: '123 Main St',
      date: '2030-01-01T10:00:00Z',
    })
    .expect(200);
  expect(pickup).toHaveBeenCalledWith(
    expect.objectContaining(shippingDetails),
    '123 Main St',
    '2030-01-01T10:00:00Z',
  );
  expect(
    (await new Repository(repo.filename).get(item.id)).pickupConfirmation,
  ).toBe('PICKUP-123');
});

test.each([
  {carrier: ''},
  {trackingNumber: 123},
  {trackingUrl: 'http://carrier.example/track'},
  {trackingUrl: 'https://user:password@carrier.example/track'},
  {trackingUrl: 'https://'},
])('invalid manual tracking details are rejected: %j', async (patch) => {
  const item = await retailerLabel();
  await request(app)
    .post(`/api/returns/${item.id}/shipping-details`)
    .send({...shippingDetails, ...patch})
    .expect(400);
  expect((await repo.get(item.id)).trackingNumber).toBeUndefined();
});

test.each([
  {status: 'processing'},
  {mode: 'demo'},
  {shippingLabelUrl: undefined},
  {confirmationNumber: undefined},
  {pickupConfirmation: 'PICKUP-123'},
])(
  'manual shipping details cannot overwrite an ineligible return: %j',
  async (patch) => {
    const item = await retailerLabel();
    await repo.update(item.id, patch);
    await request(app)
      .post(`/api/returns/${item.id}/shipping-details`)
      .send(shippingDetails)
      .expect(409);
    expect((await repo.get(item.id)).trackingNumber).toBeUndefined();
  },
);
