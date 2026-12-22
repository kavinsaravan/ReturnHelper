const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const Parser = require('./services/EmailParserService');
const AI = require('./services/AIService');
const Repository = require('./services/ReturnRepository');
const Workflow = require('./services/WorkflowService');
const Provider = require('./services/ProviderService');
const retailers = require('../../shared/retailers.json');
const asyncRoute = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
function requireState(item, statuses, message) {
  if (!statuses.includes(item.status)) {
    const error = new Error(message);
    error.status = 409;
    throw error;
  }
}
function requireRevision(item, revision) {
  if ((item.revision || 0) !== revision) {
    const error = new Error(
      'This return changed. Refresh and review it before continuing.',
    );
    error.status = 409;
    throw error;
  }
}
function equal(a, b) {
  return (
    typeof a === 'string' &&
    typeof b === 'string' &&
    a.length === b.length &&
    crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b))
  );
}
function createApp({
  repository = new Repository(),
  workflow = new Workflow(repository),
} = {}) {
  const app = express();
  app.locals.repository = repository;
  app.locals.workflow = workflow;
  if (process.env.NODE_ENV === 'production' && !process.env.API_TOKEN)
    throw new Error('API_TOKEN is required in production.');
  app.use(
    cors({
      origin: process.env.FRONTEND_URL || 'http://localhost:3000',
      allowedHeaders: [
        'Content-Type',
        'Authorization',
        'Idempotency-Key',
        'X-Inbound-Secret',
      ],
    }),
  );
  app.use(express.json({limit: '1mb'}));
  app.get('/api/health', (_req, res) =>
    res.json({success: true, data: {status: 'ok'}}),
  );
  // An email provider maps its verified inbound event into this documented envelope.
  app.post(
    '/api/email/inbound',
    asyncRoute(async (req, res) => {
      if (
        !process.env.INBOUND_EMAIL_SECRET ||
        !equal(
          req.headers['x-inbound-secret'],
          process.env.INBOUND_EMAIL_SECRET,
        )
      )
        return res
          .status(401)
          .json({error: 'Invalid inbound email signature.'});
      const {text, eventId} = req.body;
      if (
        typeof text !== 'string' ||
        !text.trim() ||
        typeof eventId !== 'string' ||
        !eventId
      )
        return res.status(400).json({error: 'text and eventId are required.'});
      const details = await Parser.parseEmail(text);
      if (!details)
        return res.status(422).json({
          error:
            'Could not extract an order. Paste it into the app for review.',
        });
      const item = await repository.create(
        details,
        'return this',
        'live',
        `inbound-${eventId}`,
      );
      res.status(201).json({success: true, data: item}); // Draft only: user confirms extracted data before processing.
    }),
  );
  app.use('/api', (req, res, next) => {
    if (
      process.env.API_TOKEN &&
      !equal(req.headers.authorization, `Bearer ${process.env.API_TOKEN}`)
    )
      return res
        .status(401)
        .json({error: 'Enter the API access token in Settings.'});
    next();
  });
  app.get('/api/capabilities', (_req, res) =>
    res.json({
      success: true,
      data: {
        demo: process.env.ENABLE_DEMO === 'true',
        ai: !!(process.env.OPENAI_API_KEY && process.env.OPENAI_MODEL),
        shipping: !!process.env.SHIPPING_ADAPTER_URL,
        inbound: !!process.env.INBOUND_EMAIL_SECRET,
      },
    }),
  );
  app.get('/api/retailers', (_req, res) =>
    res.json({success: true, data: retailers}),
  );
  app.post(
    '/api/email/parse',
    asyncRoute(async (req, res) => {
      const {emailContent, useAI} = req.body;
      if (typeof emailContent !== 'string' || !emailContent.trim())
        return res.status(400).json({error: 'Email content is required.'});
      const data = useAI
        ? await AI.parseEmail(emailContent)
        : await Parser.parseEmail(emailContent);
      if (!data)
        return res.status(422).json({
          error:
            'Only Amazon, Target, and Walmart are supported. If detection failed, enter your order details manually.',
        });
      res.json({success: true, data});
    }),
  );
  app.get(
    '/api/returns',
    asyncRoute(async (_req, res) =>
      res.json({success: true, data: await repository.all()}),
    ),
  );
  app.post(
    '/api/returns',
    asyncRoute(async (req, res) => {
      const {
        orderDetails,
        instruction = 'return this',
        mode = 'live',
      } = req.body;
      if (
        !orderDetails ||
        typeof orderDetails.orderId !== 'string' ||
        !orderDetails.orderId.trim() ||
        !retailers.some((r) => r.name === orderDetails.retailer)
      )
        return res.status(400).json({
          error:
            'A valid order number and retailer from the directory are required.',
        });
      if (
        !['live', 'demo'].includes(mode) ||
        (mode === 'demo' && process.env.ENABLE_DEMO !== 'true')
      )
        return res.status(400).json({error: 'Demo mode is disabled.'});
      if (
        typeof instruction !== 'string' ||
        !instruction.trim() ||
        instruction.length > 2000
      )
        return res.status(400).json({
          error: 'Provide a return instruction under 2,000 characters.',
        });
      const details = Object.fromEntries(
        [
          'orderId',
          'retailer',
          'productName',
          'amount',
          'customerEmail',
          'purchaseDate',
        ]
          .filter((k) => orderDetails[k] !== undefined)
          .map((k) => [k, orderDetails[k]]),
      );
      for (const [key, value] of Object.entries(details))
        if (
          key === 'amount'
            ? typeof value !== 'number' || !Number.isFinite(value) || value < 0
            : typeof value !== 'string' || value.length > 500
        )
          return res.status(400).json({error: `Invalid ${key}.`});
      const data = await repository.create(
        details,
        instruction,
        mode,
        req.headers['idempotency-key'],
      );
      res.status(201).json({success: true, data});
    }),
  );
  app.use(
    '/api/returns/:id',
    asyncRoute(async (req, res, next) => {
      const item = await repository.get(req.params.id);
      if (!item) return res.status(404).json({error: 'Return not found.'});
      if (
        req.method === 'POST' &&
        req.path !== '/edit' &&
        !retailers.some((r) => r.name === item.retailer)
      )
        return res
          .status(422)
          .json({error: 'Only Amazon, Target, and Walmart are supported.'});
      req.returnItem = item;
      next();
    }),
  );
  app.get('/api/returns/:id', (req, res) =>
    res.json({success: true, data: req.returnItem}),
  );
  const start = (retry) =>
    asyncRoute(async (req, res) => {
      const item = req.returnItem;
      if (
        !['pending', ...(retry ? ['failed', 'action_required'] : [])].includes(
          item.status,
        )
      )
        return res.status(409).json({
          error: 'This return cannot be processed in its current state.',
        });
      if (workflow.running.has(item.id))
        return res.status(409).json({error: 'Processing is already running.'});
      await repository.update(
        item.id,
        {
          confirmedAt: new Date().toISOString(),
          status: 'processing',
        },
        undefined,
        (current) => {
          requireState(
            current,
            ['pending', ...(retry ? ['failed', 'action_required'] : [])],
            'This return cannot be processed in its current state.',
          );
          requireRevision(current, req.body.revision ?? (item.revision || 0));
        },
      );
      workflow
        .run(item.id)
        .catch((error) =>
          console.error('Workflow persistence error:', error.message),
        );
      res
        .status(202)
        .json({success: true, data: await repository.get(item.id)});
    });
  app.post('/api/returns/:id/confirm', start(false));
  app.post('/api/returns/:id/retry', start(true));
  app.post(
    '/api/returns/:id/edit',
    asyncRoute(async (req, res) => {
      if (req.returnItem.status !== 'pending')
        return res
          .status(409)
          .json({error: 'Only unconfirmed drafts can be edited.'});
      const {orderDetails: order, instruction} = req.body;
      if (
        !order ||
        typeof order.orderId !== 'string' ||
        !order.orderId.trim() ||
        !retailers.some((r) => r.name === order.retailer) ||
        typeof instruction !== 'string' ||
        !instruction.trim() ||
        instruction.length > 2000
      )
        return res.status(400).json({
          error: 'A valid order, retailer and return instruction are required.',
        });
      const patch = {instruction};
      for (const key of [
        'orderId',
        'retailer',
        'productName',
        'customerEmail',
      ]) {
        if (
          order[key] !== undefined &&
          (typeof order[key] !== 'string' || order[key].length > 500)
        )
          return res.status(400).json({error: `Invalid ${key}.`});
        if (order[key] !== undefined) patch[key] = order[key];
      }
      const data = await repository.update(
        req.returnItem.id,
        patch,
        undefined,
        (current) => {
          requireState(
            current,
            ['pending'],
            'Only unconfirmed drafts can be edited.',
          );
          requireRevision(current, req.returnItem.revision || 0);
        },
      );
      res.json({success: true, data});
    }),
  );
  app.post(
    '/api/returns/:id/received',
    asyncRoute(async (req, res) => {
      if (req.returnItem.status === 'processing')
        return res.status(409).json({error: 'Wait for processing to stop.'});
      if (
        typeof req.body.confirmationNumber !== 'string' ||
        !req.body.confirmationNumber.trim()
      )
        return res
          .status(400)
          .json({error: 'Retailer confirmation number is required.'});
      const url = req.body.shippingLabelUrl;
      if (url && !/^https:\/\//.test(url))
        return res.status(400).json({error: 'Label URL must use HTTPS.'});
      const data = await repository.update(
        req.returnItem.id,
        {
          confirmationNumber: req.body.confirmationNumber,
          shippingLabelUrl: url || req.returnItem.shippingLabelUrl,
          status:
            url || req.returnItem.shippingLabelUrl
              ? 'completed'
              : 'action_required',
          actionRequired: url
            ? null
            : 'Return confirmed. Add a shipping label or retry label generation.',
        },
        undefined,
        (current) => {
          requireState(
            current,
            ['pending', 'failed', 'action_required', 'completed'],
            'Wait for processing to stop.',
          );
          requireRevision(current, req.returnItem.revision || 0);
        },
      );
      res.json({success: true, data});
    }),
  );
  app.post(
    '/api/returns/:id/shipping-details',
    asyncRoute(async (req, res) => {
      const {trackingNumber, carrier, trackingUrl} = req.body;
      if (
        [trackingNumber, carrier, trackingUrl].some(
          (value) =>
            typeof value !== 'string' || !value.trim() || value.length > 2000,
        )
      )
        return res
          .status(400)
          .json({
            error:
              'Provide the carrier, tracking number and HTTPS tracking URL from your label.',
          });
      let url;
      try {
        url = new URL(trackingUrl);
      } catch {
        /* Rejected below. */
      }
      if (!url || url.protocol !== 'https:' || url.username || url.password)
        return res
          .status(400)
          .json({error: 'Tracking URL must use HTTPS without credentials.'});
      const data = await repository.update(
        req.returnItem.id,
        {
          trackingNumber: trackingNumber.trim(),
          carrier: carrier.trim(),
          trackingUrl: url.href,
        },
        {
          title: 'Shipping details saved',
          description:
            'Tracking details recorded from your existing retailer or carrier label.',
          completed: true,
        },
        (current) => {
          requireState(
            current,
            ['completed', 'action_required', 'failed'],
            'Wait for return processing to finish.',
          );
          if (
            current.mode !== 'live' ||
            !current.confirmationNumber ||
            !current.shippingLabelUrl ||
            current.pickupConfirmation
          ) {
            const error = new Error(
              'An existing live return and shipping label without a booked pickup are required.',
            );
            error.status = 409;
            throw error;
          }
          requireRevision(current, req.returnItem.revision || 0);
        },
      );
      res.json({success: true, data});
    }),
  );
  app.post(
    '/api/returns/:id/pickup',
    asyncRoute(async (req, res) => {
      const item = req.returnItem;
      if (item.mode === 'demo')
        return res
          .status(400)
          .json({error: 'Demo returns cannot book pickups.'});
      if (item.pickupConfirmation) return res.json({success: true, data: item});
      if (!item.shippingLabelUrl || !item.trackingNumber)
        return res.status(409).json({
          error: 'A carrier-issued label and tracking number are required.',
        });
      const {address, date} = req.body;
      if (
        typeof address !== 'string' ||
        !address.trim() ||
        typeof date !== 'string' ||
        isNaN(Date.parse(date)) ||
        Date.parse(date) < Date.now()
      )
        return res
          .status(400)
          .json({error: 'Provide a pickup address and future date.'});
      const data = await repository.update(
        item.id,
        await Provider.pickup(item, address, date),
        {
          title: 'Pickup confirmed',
          description: 'Courier accepted your pickup booking.',
          completed: true,
        },
      );
      res.json({success: true, data});
    }),
  );
  app.post(
    '/api/returns/:id/tracking',
    asyncRoute(async (req, res) => {
      if (!req.returnItem.trackingNumber || req.returnItem.mode === 'demo')
        return res
          .status(409)
          .json({error: 'No live tracking number available.'});
      const result = await Provider.call(
        'SHIPPING',
        'tracking',
        {return: req.returnItem},
        `${req.returnItem.id}-tracking`,
      );
      if (typeof result.status !== 'string')
        throw new Error('Provider returned no shipment status.');
      const data = await repository.update(
        req.returnItem.id,
        {shipmentStatus: result.status},
        {
          title: 'Shipment update',
          description: result.status,
          completed: true,
        },
      );
      res.json({success: true, data});
    }),
  );
  app.get(
    '/api/returns/:id/label',
    asyncRoute(async (req, res) => {
      if (req.returnItem.mode !== 'demo')
        return res
          .status(400)
          .json({error: 'Use the carrier label URL for this return.'});
      const PDF = require('pdfkit');
      const doc = new PDF();
      res.set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="demo-label.pdf"',
      });
      doc.pipe(res);
      doc.fontSize(28).text('DEMO — NOT VALID FOR SHIPPING');
      doc
        .moveDown()
        .fontSize(14)
        .text(
          `ReturnsRunner sample\nOrder: ${req.returnItem.orderId}\nRetailer: ${req.returnItem.retailer}\nNo postage paid. No courier pickup booked.`,
        );
      doc.end();
    }),
  );
  app.delete(
    '/api/returns/:id',
    asyncRoute(async (req, res) => {
      if (req.returnItem.status === 'processing')
        return res
          .status(409)
          .json({error: 'Cannot delete a processing return.'});
      await repository.delete(req.returnItem.id, (current) => {
        requireState(
          current,
          ['pending', 'failed', 'action_required', 'completed'],
          'Cannot delete a processing return.',
        );
        requireRevision(current, req.returnItem.revision || 0);
      });
      res.json({success: true, data: {id: req.returnItem.id}});
    }),
  );
  app.use((error, _req, res, _next) => {
    const status = error.code === 'SETUP_REQUIRED' ? 503 : error.status || 502;
    res.status(status).json({
      error: error.response
        ? 'An external provider request failed. Check configuration or retry.'
        : error.message,
    });
  });
  return app;
}
module.exports = {createApp};
