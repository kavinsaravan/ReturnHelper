# ReturnsRunner

A React Native app for managing e-commerce returns on iOS, Android, and web. Paste or upload an order email, review its extracted details, confirm processing, follow progress, download a label, and request a courier pickup.

## Features and integration boundaries

| Feature | Implementation |
| --- | --- |
| Cross-platform app | Shared React Native screens, reusable UI components, React Navigation stack and bottom tabs; Expo native projects |
| State and persistence | Redux Toolkit async state; AsyncStorage cache; durable backend JSON repository with atomic writes |
| Start, track, confirm | Reviewable drafts, explicit confirmation, progress timeline, errors, manual resolution, retries, label download, shipment tracking |
| Email parsing | Deterministic parsing plus optional OpenAI Responses structured extraction; editable results; plain text, HTML and MIME `.eml` uploads |
| Forwarded emails | Authenticated, idempotent inbound webhook creates drafts for confirmation; connect an email provider using the envelope in `backend/README.md` |
| AI navigation and form automation | OpenAI plans actions from a live page’s visible controls; Puppeteer executes bounded actions on approved retailer domains; login/CAPTCHA/2FA and ambiguous cases require manual action |
| Retailers | 60 retailer directory entries. All use the configurable live AI workflow or retailer adapter. Directory coverage is **not** a claim of verified unattended automation on 60 live sites. |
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
npm --prefix backend ci --ignore-scripts
npm run setup:env
# Edit backend/.env.local. ENABLE_DEMO=true enables the optional demonstration workflow.
npm run dev
```

Open http://localhost:3000. The web development server proxies `/api` to port 5000. Backend storage defaults to `backend/data/returns.json` (ignored by Git). No MongoDB is required. Use one API process with this repository; deploy a transactional database repository before using multiple workers.

### Mobile

```bash
npm run native:generate  # generates/refreshes ios and android projects when needed
npm run ios             # requires Xcode and CocoaPods
npm run android         # requires Android SDK / emulator
```

The shared root app is `App.tsx`; `index.web.js` imports it explicitly. `App.web.tsx` re-exports it. In Settings, use your computer’s LAN URL for a physical device, `http://10.0.2.2:5000` for Android emulator, or `http://localhost:5000` for iOS simulator. Bind the backend to your LAN with `HOST=0.0.0.0` only on a trusted development network. Use HTTPS and an API token for remote access.

## Using the app

1. Choose **Start a return**, paste an email or upload a `.txt`, `.html`, or `.eml` file under 1 MB.
2. Choose deterministic extraction or opt into OpenAI parsing. You can enter an order manually after a parsing error.
3. Edit the order number, buyer email, product and return instruction. Select the retailer from the searchable directory.
4. Save the draft, then review and **Confirm and start return**. For a sample run, enable demo mode on both server and form.
5. Open **My returns** for status and timelines. Processing refreshes automatically while the app is foregrounded.
6. Resolve login or other required steps on the retailer’s site. Record an existing confirmation before retrying an uncertain run to avoid duplicate submissions.
7. Download the retailer/carrier label. If carrier tracking is available, refresh shipment status or open the provider tracking URL.
8. Review a pickup address/date and confirm booking. The app shows a scheduled pickup only after the courier acknowledges it.

`completed` means the return is ready to ship; it does not imply receipt by the retailer or that a refund was issued. Other states are `pending`, `processing`, `action_required`, and `failed`.

## Live integrations

Set `OPENAI_API_KEY` and `OPENAI_MODEL` on the backend. Choose a Responses-compatible model with structured output support. The API sends `store: false`. AI email parsing is opt-in; live browser automation sends order details and observed retailer-page content to OpenAI. Email/page content is treated as data rather than trusted instructions.

Optionally configure `RETAILER_PORTALS_JSON` with known return URLs within each retailer’s approved domain. Without it the agent starts at the directory homepage. Browser sessions are isolated per run and closed afterward. Interactive login is completed manually in your own retailer session; the app can record its confirmation.

Alternatively configure `RETAILER_ADAPTER_URL` and `RETAILER_ADAPTER_TOKEN` for a retailer integration gateway. Configure `SHIPPING_ADAPTER_URL` / `SHIPPING_ADAPTER_TOKEN` for labels, pickup and tracking. See [backend adapter contracts](backend/README.md). Integration availability is visible under Settings → Check integrations.

For browser automation, install Chromium once:

```bash
cd backend
npx puppeteer browsers install chrome
```

A shipping adapter must implement the carrier’s API and return real confirmations. The app does not turn an API key into support for every carrier automatically. A 60-retailer live validation campaign and carrier sandbox/account configuration are required before claiming production-wide support.

## Persistence and resilience

- Redux caches return records and the API URL using a versioned AsyncStorage schema. Loading, saving and refresh failures are visible and retryable; a failed refresh retains cached history.
- The API token stays in memory and must be re-entered after restarting. Provider keys never reach the app. Email bodies are excluded from persisted return records.
- Backend writes are serialized and atomic. Restarting changes interrupted processing into a manual-attention state instead of blindly repeating a submission.
- Draft creation, inbound emails, label requests and pickup requests use idempotency keys. Retailer confirmation is saved before requesting shipping, so a label retry does not resubmit the return.
- HTTP requests have timeouts. Background polling stops while the app is inactive. Cached history can be viewed offline; live operations require connectivity.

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
App.tsx                    Shared navigation, Redux provider and foreground polling
src/components/UI.tsx      Reusable accessible controls and states
src/screens/               Home, email/order review, dashboard, details, settings
src/store/                 Redux Toolkit thunks, reducers and AsyncStorage persistence
src/api/                   Typed API client and authenticated label downloads
shared/retailers.json       Shared retailer directory
backend/src/app.js         API and inbound email endpoints
backend/src/services/      Parsing, OpenAI, bounded browser agent, providers, workflow, repository
backend/test/              API and service regression tests
src/__tests__/             State, API and component tests
```

## Deployment scope

This is a personal-backend application, not a multi-tenant account service. `API_TOKEN` is required in production; put the API behind HTTPS, protect the data volume, and restrict inbound adapter secrets. AsyncStorage and the JSON repository are not encrypted databases. Multi-user accounts, OAuth, push notifications, encrypted credential vaults and regulatory compliance require additional deployment-specific work. The app deliberately avoids storing retailer passwords. Existing mock HTML pages are historical fixtures, not live retailer integrations.
