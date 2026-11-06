const retailers = require('../../../shared/retailers.json');

class EmailParserService {
  static async parseEmail(content) {
    if (typeof content !== 'string' || !content.trim()) return null;
    if (
      /^MIME-Version:|^Content-Transfer-Encoding:|^Content-Type:.*multipart/im.test(
        content,
      )
    ) {
      const {simpleParser} = require('mailparser');
      const parsed = await simpleParser(content, {
        skipHtmlToText: false,
        skipTextToHtml: true,
        skipImageLinks: true,
      });
      content = `From: ${parsed.from?.text || ''}\nTo: ${parsed.to?.text || ''}\n${parsed.text || parsed.html || ''}`;
    }
    // Plain text and HTML email bodies are both accepted. MIME decoding is handled at ingress.
    const text = content
      .replace(/<([\w.+%-]+@[\w.-]+\.[a-z]{2,})>/gi, '$1')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<br\s*\/?\s*>|<\/(?:p|div|tr|li)>/gi, '\n')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .split('\n')
      .map((line) => line.trim())
      .join('\n');
    const senders = [...text.matchAll(/^From:\s*([^\n]+)/gim)].map(
      (match) => match[1],
    );
    const retailer =
      retailers.find((r) =>
        senders.some((sender) => {
          const domains = [
            ...sender.matchAll(/@([a-z0-9.-]+\.[a-z]{2,})/gi),
          ].map((match) => match[1].toLowerCase());
          return domains.some(
            (domain) => domain === r.domain || domain.endsWith('.' + r.domain),
          );
        }),
      ) ||
      (!senders.length &&
        retailers.find((r) => new RegExp(`\\b${r.name}\\b`, 'i').test(text)));
    const orderId = this.extractOrderId(text);
    if (!orderId || !retailer) return null;
    const customerEmail =
      text.match(
        /^(?:billing\s+email|customer\s+email|email)\s*:\s*(?:[^<\n]*<)?([\w.+%-]+@[\w.-]+\.[a-z]{2,})/im,
      )?.[1] ||
      text.match(/^To:\s*(?:[^<\n]*<)?([\w.+%-]+@[\w.-]+\.[a-z]{2,})/im)?.[1];
    const productName = text
      .match(/^(?:product|item)\s*:\s*(.+)$/im)?.[1]
      ?.trim();
    const total = text.match(
      /^(?:order\s+)?(?:total|amount)\s*:\s*\$?([\d,]+(?:\.\d{1,2})?)/im,
    )?.[1];
    const purchaseDate = text.match(
      /^(?:order date|purchase date)\s*:\s*(.+)$/im,
    )?.[1];
    return {
      orderId,
      retailer: retailer.name,
      productName,
      amount: total ? Number(total.replace(/,/g, '')) : undefined,
      customerEmail,
      purchaseDate:
        purchaseDate && !isNaN(Date.parse(purchaseDate))
          ? new Date(purchaseDate).toISOString()
          : undefined,
      orderUrl: retailer?.portalUrl,
      rawEmailContent: content,
    };
  }
  static extractOrderId(text) {
    // Require a digit so headings such as “Order Confirmation” cannot become an ID.
    const match = text.match(
      /\b(?:order\s+(?:confirmation|number|id)|confirmation(?:\s+number)?|order)\s*[:#]?\s*([a-z0-9-]*\d[a-z0-9-]*)\b/i,
    );
    return match?.[1] || null;
  }
}
module.exports = EmailParserService;
