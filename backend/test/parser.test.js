const Parser = require('../src/services/EmailParserService');
test.each([
  [
    'From: auto-confirm@amazon.com\nSubject: Your Amazon.com order of headphones\nOrder Confirmation #112-9876543-2109876\nEmail: john@example.com',
    '112-9876543-2109876',
    'john@example.com',
  ],
  [
    'From: noreply@walmart.com\nSubject: Walmart Order Confirmation\nOrder Confirmation\nOrder ID: 7890123456\nEmail: mike@example.com',
    '7890123456',
    'mike@example.com',
  ],
  [
    'From: orders@target.com\nOrder Number: TGT-45678912\nBilling Email: sarah@example.com',
    'TGT-45678912',
    'sarah@example.com',
  ],
])(
  'extracts the actual ID and buyer instead of a heading or sender',
  async (text, id, email) => {
    const result = await Parser.parseEmail(text);
    expect(result.orderId).toBe(id);
    expect(result.customerEmail).toBe(email);
  },
);
test('does not confuse Items Ordered with a product', async () => {
  const result = await Parser.parseEmail(
    'Target\nOrder #123\nItems Ordered:\nItem: JBL speaker\nOrder Total: $49.99',
  );
  expect(result.productName).toBe('JBL speaker');
  expect(result.amount).toBe(49.99);
  expect(result.purchaseDate).toBeUndefined();
});
test('rejects empty emails and headings without order numbers', async () => {
  expect(await Parser.parseEmail('')).toBeNull();
  expect(await Parser.parseEmail('Order Confirmation')).toBeNull();
});
test('parses plain HTML email', async () => {
  expect(
    (
      await Parser.parseEmail(
        '<p>Amazon</p><p>Order #12345</p><p>Product: Headphones</p>',
      )
    ).productName,
  ).toBe('Headphones');
});
test('directory contains exactly Amazon, Target, and Walmart', () => {
  const list = require('../../shared/retailers.json');
  expect(list.map((r) => r.name).sort()).toEqual([
    'Amazon',
    'Target',
    'Walmart',
  ]);
});

test('prefers explicitly identified buyer email over forwarding recipient', async () => {
  const result = await Parser.parseEmail(
    'From: orders@amazon.com\nTo: returns@personal.example\nOrder #12345\nCustomer Email: buyer@example.com',
  );
  expect(result.customerEmail).toBe('buyer@example.com');
});
test('decodes MIME transfer encoding in uploaded email files', async () => {
  const text = Buffer.from(
    'Order #12345\nProduct: Headphones\nEmail: buyer@example.com',
  ).toString('base64');
  const result = await Parser.parseEmail(
    `From: orders@amazon.com\r\nTo: buyer@example.com\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${text}`,
  );
  expect(result.orderId).toBe('12345');
  expect(result.customerEmail).toBe('buyer@example.com');
});

test.each([
  'From: orders@nike.com\nOrder #12345\nProduct: Shoes',
  'From: orders@nike.com\nOrder #12345\nCompare with Amazon',
  'From: orders@amazon.com.evil.example\nOrder #12345\nAmazon',
])(
  'rejects unsupported senders even when a supported brand is mentioned',
  async (text) => {
    expect(await Parser.parseEmail(text)).toBeNull();
  },
);
test('recognizes supported retailer domains inside named sender headers', async () => {
  expect(
    (await Parser.parseEmail('From: Amazon <orders@amazon.com>\nOrder #12345'))
      .retailer,
  ).toBe('Amazon');
});
