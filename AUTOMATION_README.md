# Automation

See [README.md](README.md#live-integrations) and [backend adapter contracts](backend/README.md#configurable-provider-gateway-contracts).

The active workflow uses `LiveBrowserAgent` (OpenAI Responses + Puppeteer) or a configured retailer adapter. It never defaults to fake retailer pages. Browser actions are restricted to the selected retailer domain, have a step limit, and stop for login, CAPTCHA, 2FA or missing data. An observed confirmation is required before shipping processing.

Historical `backend/src/mock-pages/` fixtures remain for reference. Demo mode uses an explicit sample workflow and produces a valid PDF clearly marked NOT VALID FOR SHIPPING. Demo mode never books courier pickups or submits real returns.
