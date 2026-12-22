const Provider = require('./ProviderService');
const retailers = require('../../../shared/retailers.json');
const LiveBrowserAgent = require('./LiveBrowserAgent');
class WorkflowService {
  constructor(repository) {
    this.repo = repository;
    this.running = new Set();
  }
  async run(id) {
    if (this.running.has(id)) return;
    this.running.add(id);
    const step = (title, description, completed = true) => ({
      title,
      description,
      completed,
    });
    let stage = 'retailer';
    try {
      let item = await this.repo.get(id);
      if (!retailers.some((r) => r.name === item.retailer)) {
        await this.repo.update(id, {
          status: 'action_required',
          actionRequired: 'Only Amazon, Target, and Walmart are supported.',
        });
        return;
      }
      await this.repo.update(
        id,
        {status: 'processing', errorMessage: null, actionRequired: null},
        step(
          'Processing',
          item.mode === 'demo'
            ? 'Demo workflow; no real return will be created.'
            : 'Contacting the retailer.',
        ),
      );
      if (item.mode === 'demo') {
        await this.repo.update(
          id,
          {
            status: 'completed',
            confirmationNumber: `DEMO-${id.slice(0, 8)}`,
            shippingLabelUrl: `/api/returns/${id}/label`,
            returnInstructions:
              'DEMO ONLY — this sample label cannot be used for shipping. No retailer return or courier booking was made.',
          },
          step(
            'Demo complete',
            'Sample return ready. No real-world action occurred.',
          ),
        );
        return;
      }
      if (!item.confirmationNumber) {
        const result = process.env.RETAILER_ADAPTER_URL
          ? await Provider.call(
              'RETAILER',
              'returns',
              {return: item},
              `${id}-return`,
            )
          : await LiveBrowserAgent.processReturn(item, (message) =>
              this.repo.update(
                id,
                {},
                step('Retailer automation', message, false),
              ),
            );
        if (
          typeof result.confirmationNumber === 'string' &&
          result.confirmationNumber.trim()
        ) {
          // Persist the irreversible retailer result before validating shipping metadata.
          await this.repo.update(
            id,
            {
              confirmationNumber: result.confirmationNumber,
              returnInstructions: result.returnInstructions,
            },
            step(
              'Return confirmed',
              `Retailer confirmation: ${result.confirmationNumber}`,
            ),
          );
          stage = 'shipping';
        } else if (!result.actionRequired) {
          throw new Error('Retailer did not confirm the return.');
        }
        if (result.actionRequired) {
          await this.repo.update(
            id,
            {
              status: 'action_required',
              actionRequired: result.actionRequired,
            },
            step('Your attention needed', result.actionRequired, false),
          );
          return;
        }
        const patch = {
          shippingLabelUrl: result.shippingLabelUrl,
          trackingNumber: result.trackingNumber,
          trackingUrl: result.trackingUrl,
          carrier: result.carrier,
        };
        for (const field of ['shippingLabelUrl', 'trackingUrl']) {
          if (patch[field] && !/^https:\/\//.test(patch[field]))
            throw new Error('Retailer returned an unsafe shipping URL.');
        }
        await this.repo.update(id, patch);
      }
      item = await this.repo.get(id);
      stage = 'shipping';
      if (!item.shippingLabelUrl) {
        if (!process.env.SHIPPING_ADAPTER_URL) {
          await this.repo.update(
            id,
            {
              status: 'action_required',
              actionRequired:
                'The return is confirmed. Obtain the retailer label or configure a shipping adapter.',
            },
            step(
              'Label needed',
              'Retailer confirmed; a valid label is still required.',
              false,
            ),
          );
          return;
        }
        await this.repo.update(
          id,
          await Provider.label(item),
          step('Label ready', 'The shipping provider issued a label.'),
        );
      }
      await this.repo.update(
        id,
        {status: 'completed'},
        step(
          'Ready to ship',
          'Print the label and follow the retailer instructions. Pickup is booked separately.',
        ),
      );
    } catch (error) {
      await this.repo.update(
        id,
        {
          status: 'failed',
          errorMessage:
            stage === 'retailer'
              ? `${error.message} Before retrying, check the retailer portal for a submitted return to avoid duplicates.`
              : error.message,
        },
        step('Processing stopped', error.message, false),
      );
    } finally {
      this.running.delete(id);
    }
  }
  async recover() {
    for (const item of await this.repo.all())
      if (item.status === 'processing') {
        await this.repo.update(item.id, {
          status: 'action_required',
          actionRequired:
            'Processing was interrupted. Check the retailer portal before retrying to avoid duplicate returns.',
        });
      }
  }
}
module.exports = WorkflowService;
