# ReturnsRunner

A React Native app for managing e-commerce returns on iOS, Android, and web. Paste or upload an order email, review its extracted details, confirm processing, follow progress, download a label, and request a courier pickup.

## Features and integration boundaries

| Feature | Implementation |
| --- | --- |
| Cross-platform app | Shared React Native screens, reusable UI components, React Navigation stack and bottom tabs; Expo native projects |
| State and persistence | Redux Toolkit async state with separate refresh/action errors and connection-scoped responses; AsyncStorage cache; durable backend JSON repository with atomic writes |
| Start, track, confirm | Reviewable drafts, explicit confirmation, progress timeline, errors, manual resolution, retries, label download, shipment tracking |
| Email parsing | Deterministic parsing plus optional OpenAI Responses structured extraction; editable results; plain text, HTML and MIME `.eml` uploads |
| Forwarded emails | Authenticated, idempotent inbound webhook creates drafts for confirmation; connect an email provider using the envelope in `docs/integrations.md` |
| AI navigation and form automation | OpenAI plans actions from a live page’s visible controls; Puppeteer executes bounded actions on approved retailer domains; login/CAPTCHA/2FA and ambiguous cases require manual action |
| Retailers | Amazon, Target, and Walmart only. Live automation uses the configurable AI workflow or retailer adapter and requires retailer-specific validation. |
| Shipping labels | Capture a retailer-issued label or request one from your configured shipping adapter. Labels are not fabricated. |
| Courier pickup | Explicit address/date review; adapter booking; scheduled status requires a courier confirmation ID |
| Progress | Active polling, foreground refresh, durable timeline, shipment refresh through the shipping adapter |
| Demo | Explicit opt-in on server and client; valid sample PDF marked NOT VALID FOR SHIPPING; no real returns or bookings |
| Tests | Jest unit/API tests and React Native Testing Library component tests for state, API failures, and key screens |

OpenAI keys, adapter tokens, carrier accounts, and an inbound email provider are deployment configuration, not bundled credentials. Retailer policies, sessions and access controls vary. The app reports missing setup and required manual steps instead of claiming a return succeeded. No CAPTCHA bypass, retailer credential storage, or automatic 2FA handling is included.

## Run locally

Use Node.js 20+ (Node 22 LTS recommended).

```bash
npm ci
npm --prefix frontend ci
npm --prefix backend ci --ignore-scripts
npm run setup:env
# Edit backend/.env.local. ENABLE_DEMO=true enables the optional demonstration workflow.
npm run dev
```

Open http://localhost:3000. The web development server proxies `/api` to port 5000. Backend storage defaults to `backend/data/returns.json` (ignored by Git). No MongoDB is required. Use one API process with this repository; deploy a transactional database repository before using multiple workers.

### Mobile

```bash
npm run native:generate  # generates frontend/ios/ and frontend/android/ from frontend/app.json
npm run ios             # requires Xcode and CocoaPods
npm run android         # requires Android SDK / emulator
```

The shared app is `frontend/App.tsx`; `frontend/index.web.js` imports it explicitly. Root npm commands forward to the frontend or backend. In Settings, use your computer’s LAN URL for a physical device, `http://10.0.2.2:5000` for Android emulator, or `http://localhost:5000` for iOS simulator. Bind the backend to your LAN with `HOST=0.0.0.0` only on a trusted development network. Use HTTPS and an API token for remote access.

## Using the app

1. Choose **Start a return**, paste an email or upload a `.txt`, `.html`, or `.eml` file under 1 MB.
2. Choose deterministic extraction or opt into OpenAI parsing. You can enter an order manually after a parsing error.
3. Edit the order number, buyer email, product and return instruction. Choose Amazon, Target, or Walmart.
4. Save the draft, then review and **Confirm and start return**. For a sample run, enable demo mode on both server and form.
5. Open **My returns** for status and timelines. Processing refreshes automatically while the app is foregrounded.
6. Resolve login or other required steps on the retailer’s site. Record an existing confirmation before retrying an uncertain run to avoid duplicate submissions.
7. Download the retailer/carrier label. If its tracking details are missing, enter the carrier, tracking number and HTTPS tracking URL from that existing label. You can then refresh shipment status or open the provider tracking URL.
8. Review a pickup address/date and confirm booking. The app shows a scheduled pickup only after the courier acknowledges it.

`completed` means the return is ready to ship; it does not imply receipt by the retailer or that a refund was issued. Other states are `pending`, `processing`, `action_required`, and `failed`.

## Live integrations

Set `OPENAI_API_KEY` and `OPENAI_MODEL` on the backend. Choose a Responses-compatible model with structured output support. The API sends `store: false`. AI email parsing is opt-in; live browser automation sends order details and observed retailer-page content to OpenAI. Email/page content is treated as data rather than trusted instructions.

Optionally configure `RETAILER_PORTALS_JSON` with known return URLs within each retailer’s approved domain. Without it the agent starts at the directory homepage. Browser sessions are isolated per run and closed afterward. Interactive login is completed manually in your own retailer session; the app can record its confirmation.

Alternatively configure `RETAILER_ADAPTER_URL` and `RETAILER_ADAPTER_TOKEN` for a retailer integration gateway. Configure `SHIPPING_ADAPTER_URL` / `SHIPPING_ADAPTER_TOKEN` for labels, pickup and tracking. See [backend adapter contracts](docs/integrations.md). Integration availability is visible under Settings → Check integrations.

For browser automation, install Chromium once:

```bash
cd backend
npx puppeteer browsers install chrome
```

A shipping adapter must implement the carrier’s API and return real confirmations. The app does not turn an API key into support for every carrier automatically. Live workflows for Amazon, Target, and Walmart require retailer-specific validation and carrier sandbox/account configuration before production use.

## Development and tests

```bash
npm run typecheck
npm run lint
npm test
npm run test:backend
npm run build:web
```

Tests exercise parser regressions, Redux persistence and recovery, API/network errors, draft review and confirmation, failed-return UI, duplicate requests, interrupted processing, real PDF output, provider validation, inbound authentication and carrier failures. Provider/AI calls are mocked in automated tests; passing them does not certify live retailer compatibility. Native builds require the platform toolchains.

## Project structure

```text
frontend/
  App.tsx                  Shared navigation and foreground polling
  src/                     Screens, components, Redux state, API client and tests
  public/                  Web HTML shell
  package.json             Frontend dependencies and commands
  *config.js               Webpack, Metro, Babel and Jest configuration
backend/
  src/                     API, parsing, OpenAI, automation, providers and storage
  test/                    Backend regression tests
  package.json             Backend dependencies and commands
shared/retailers.json       Amazon, Target, and Walmart configuration
docs/integrations.md       API endpoints and provider adapter contracts
scripts/setup-env.js       Creates private backend configuration
package.json               Root development command shortcuts
```

## Repository conventions

Commit source code, tests, configuration and lockfiles. Generated `frontend/ios/`, `frontend/android/`, `frontend/dist/`, screenshots, private environment files and return data stay local and are ignored. Expo generates native projects from `frontend/app.json` and installed packages; put future native configuration in Expo config/plugins so it survives regeneration. `npm run build:web` recreates the web distribution.

For a demo, enable `ENABLE_DEMO=true` in `backend/.env.local` and choose demo mode in the form. Example email:

```text
From: orders@amazon.com
Order Confirmation #112-1234567-7654321
Product: Wireless headphones
Email: buyer@example.com
Total: $49.99
```

Regression tests cover frontend screens/state and backend APIs/workflows, including concurrent confirmation/editing, confirmation recovery, and tracking entry for retailer-issued labels. The demo workflow and restored browser history have been checked; native Hermes exports pass. Live retailer/provider acceptance tests and native simulator/device builds still require their accounts and toolchains.
