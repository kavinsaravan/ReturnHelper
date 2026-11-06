const axios = require('axios');
// A gateway adapter lets a deployment choose its carrier/retailer vendor without client secrets.
class ProviderService {
  static async call(kind, operation, payload, key) {
    const base = process.env[`${kind}_ADAPTER_URL`];
    if (!base) {
      const error = new Error(
        `${kind.toLowerCase()} integration is not configured.`,
      );
      error.code = 'SETUP_REQUIRED';
      throw error;
    }
    const url = new URL(base);
    if (url.protocol !== 'https:' && process.env.NODE_ENV === 'production')
      throw new Error('Provider adapters require HTTPS.');
    const {data} = await axios.post(
      `${base.replace(/\/$/, '')}/${operation}`,
      payload,
      {
        timeout: 45000,
        maxRedirects: 0,
        headers: {
          Authorization: `Bearer ${process.env[`${kind}_ADAPTER_TOKEN`] || ''}`,
          'Idempotency-Key': key,
        },
      },
    );
    return data;
  }
  static async label(item) {
    const data = await this.call(
      'SHIPPING',
      'labels',
      {return: item},
      `${item.id}-label`,
    );
    if (
      !data.labelUrl ||
      !data.trackingNumber ||
      !data.carrier ||
      !data.trackingUrl
    )
      throw new Error('Shipping provider returned an incomplete label.');
    for (const field of ['labelUrl', 'trackingUrl'])
      if (!/^https:\/\//.test(data[field]))
        throw new Error('Shipping provider returned an unsafe URL.');
    return {
      shippingLabelUrl: data.labelUrl,
      trackingNumber: data.trackingNumber,
      carrier: data.carrier,
      trackingUrl: data.trackingUrl,
    };
  }
  static async pickup(item, address, date) {
    const data = await this.call(
      'SHIPPING',
      'pickups',
      {return: item, address, date},
      `${item.id}-pickup`,
    );
    if (
      !data.confirmationId ||
      !data.scheduledAt ||
      isNaN(Date.parse(data.scheduledAt))
    )
      throw new Error('Courier did not confirm a pickup.');
    return {
      pickupConfirmation: data.confirmationId,
      pickupScheduled: data.scheduledAt,
    };
  }
}
module.exports = ProviderService;
