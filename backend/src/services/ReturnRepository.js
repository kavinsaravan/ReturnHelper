const fs = require('fs/promises');
const path = require('path');
const {randomUUID, createHash} = require('crypto');
const orderFields = [
  'orderId',
  'retailer',
  'productName',
  'amount',
  'customerEmail',
  'purchaseDate',
];
const orderData = (details) =>
  Object.fromEntries(
    orderFields
      .filter((key) => details[key] !== undefined)
      .map((key) => [key, details[key]]),
  );
const fingerprint = (details, instruction, mode) =>
  createHash('sha256')
    .update(
      JSON.stringify({orderDetails: orderData(details), instruction, mode}),
    )
    .digest('hex');
class ReturnRepository {
  constructor(
    filename = process.env.DATA_FILE ||
      path.join(__dirname, '../../data/returns.json'),
  ) {
    this.filename = filename;
    this.queue = Promise.resolve();
  }
  async read() {
    try {
      return JSON.parse(await fs.readFile(this.filename, 'utf8'));
    } catch (error) {
      if (error.code === 'ENOENT') return [];
      throw error;
    }
  }
  async all() {
    await this.queue;
    return (await this.read()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
  }
  async get(id) {
    return (await this.all()).find((item) => item.id === id);
  }
  mutate(fn) {
    const next = this.queue.then(async () => {
      const items = await this.read();
      const result = fn(items);
      await fs.mkdir(path.dirname(this.filename), {
        recursive: true,
        mode: 0o700,
      });
      const temp = this.filename + '.tmp';
      await fs.writeFile(temp, JSON.stringify(items, null, 2), {mode: 0o600});
      await fs.rename(temp, this.filename);
      return result;
    });
    this.queue = next.catch(() => {});
    return next;
  }
  create(details, instruction, mode, key) {
    return this.mutate((items) => {
      const existing = key && items.find((item) => item.idempotencyKey === key);
      const requestFingerprint = fingerprint(details, instruction, mode);
      if (existing) {
        const originalFingerprint =
          existing.requestFingerprint ||
          fingerprint(existing, existing.instruction, existing.mode);
        if (originalFingerprint !== requestFingerprint) {
          const error = new Error(
            'This request key belongs to a different return. Submit changed details with a new request key.',
          );
          error.status = 409;
          throw error;
        }
        existing.requestFingerprint = originalFingerprint;
        return existing;
      }
      const now = new Date().toISOString();
      const item = {
        ...orderData(details),
        requestFingerprint,
        id: randomUUID(),
        idempotencyKey: key,
        instruction,
        mode,
        status: 'pending',
        revision: 0,
        createdAt: now,
        updatedAt: now,
        progressSteps: [],
      };
      items.unshift(item);
      return item;
    });
  }
  update(id, patch, step, validate = () => {}) {
    return this.mutate((items) => {
      const item = items.find((value) => value.id === id);
      if (!item) throw new Error('Return not found');
      validate(item);
      Object.assign(item, patch, {
        updatedAt: new Date().toISOString(),
        revision: (item.revision || 0) + 1,
      });
      if (step)
        item.progressSteps.push({
          ...step,
          timestamp: new Date().toISOString(),
        });
      return {...item};
    });
  }
  delete(id, validate = () => {}) {
    return this.mutate((items) => {
      const i = items.findIndex((r) => r.id === id);
      if (i >= 0) {
        validate(items[i]);
        items.splice(i, 1);
      }
    });
  }
}
module.exports = ReturnRepository;
