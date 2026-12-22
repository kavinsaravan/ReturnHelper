# API and integrations

Express API for a personal returns workspace. See the [project README](../README.md) for installation and startup. The default listener is `127.0.0.1:5000`. `DATA_FILE` selects the JSON repository file. File permissions are restricted and writes are atomic; use one process per file. A storage failure stops startup instead of silently discarding history.

`API_TOKEN` protects `/api` using `Authorization: Bearer TOKEN`; production requires it. `/api/health` exposes only liveness. Incoming email has a separate secret. Terminate TLS at a trusted reverse proxy for remote use. This is a single-user workspace; do not distribute its token to unrelated users.

## Endpoints

Only Amazon, Target, and Walmart are accepted for parsing, forwarded emails, and return processing. Historical records for other retailers remain readable, but cannot be processed; pending drafts can be corrected to a supported retailer.

Responses use `{success: true, data: ...}` or `{error: "message"}`. Validation failures return 400/422, missing records 404, state conflicts 409, unavailable configuration 503 and provider failures 502.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/capabilities` | Configured integration availability |
| GET | `/api/retailers` | Amazon, Target, and Walmart |
| POST | `/api/email/parse` | `{emailContent, useAI: false}` → editable order |
| POST | `/api/email/inbound` | Authenticated forwarded email → pending draft |
| GET | `/api/returns` | History |
| POST | `/api/returns` | `{orderDetails, instruction, mode: "live"}` → draft; optional `Idempotency-Key` header |
| GET | `/api/returns/:id` | Status, timeline, label and shipping metadata |
| POST | `/api/returns/:id/edit` | Correct a pending draft’s `{orderDetails, instruction}` |
| POST | `/api/returns/:id/confirm` | Confirm draft and start asynchronous processing |
| POST | `/api/returns/:id/retry` | Retry failed/action-required processing |
| POST | `/api/returns/:id/received` | Record an existing `{confirmationNumber, shippingLabelUrl?}` from manual retailer processing |
| POST | `/api/returns/:id/shipping-details` | Add `{carrier, trackingNumber, trackingUrl}` from an existing live shipping label |
| POST | `/api/returns/:id/pickup` | `{address, date}` → provider-confirmed pickup |
| POST | `/api/returns/:id/tracking` | Refresh carrier shipment status |
| GET | `/api/returns/:id/label` | Clearly marked demo PDF; live labels use their carrier URLs |
| DELETE | `/api/returns/:id` | Delete a non-processing local record, not the retailer return |

A draft creation `Idempotency-Key` is bound to the original order fields, instruction, and mode. Identical retries return the same draft; reusing the key for different details returns HTTP 409. The app generates a new key when the reviewed request changes and retains it for unchanged retries.

Each record includes a numeric `revision` (treat missing revisions in older records as `0`). Confirmation accepts `{revision}` for the record the user reviewed. A stale revision returns HTTP 409; refresh and review the changed draft before confirming again. Draft edits and processing transitions validate the latest saved state within the repository write queue, so concurrent edits and confirmation cannot both succeed. Clients that omit `revision` confirm the revision read by that API request.

Retailer confirmations are persisted before validating shipping metadata. A rejected label URL does not discard the confirmation; retries resume the shipping step without another retailer submission.

For a retailer-issued prepaid label without tracking metadata, use `shipping-details` to record the carrier, tracking number, and HTTPS tracking URL from that label. This does not buy postage or book pickup. The return must be live, confirmed, have an existing label, and have stopped processing; tracking details cannot be changed after a pickup is booked. Then request pickup through the existing pickup endpoint.

## Configurable provider gateway contracts

Adapter URLs and tokens are configured only by the server administrator. Each adapter POST uses a bearer token, JSON, a stable `Idempotency-Key`, a timeout, and no redirects. Production adapter URLs must be HTTPS. Secrets and upstream error bodies are not returned to the client.

### Retailer adapter

`POST ${RETAILER_ADAPTER_URL}/returns` receives `{return: record}` including reviewed order fields and user instruction. Return either:

```json
{"confirmationNumber":"ACTUAL-RETAILER-ID","shippingLabelUrl":"https://retailer.example/label.pdf","returnInstructions":"Pack the item and use this prepaid label."}
```

or `{ "actionRequired": "Complete account verification on the retailer site." }`. Confirmation must come from a successful retailer submission, never a generated fallback. A missing label triggers the configured shipping adapter or a manual label step. The built-in live browser agent is used when this adapter is absent.

### Shipping adapter

Implement these vendor-independent gateway operations using your chosen carrier APIs:

- `POST /labels`, body `{return: record}`. Return `{labelUrl, trackingNumber, carrier, trackingUrl}`. Both URLs must use HTTPS; all four fields are required. The gateway must determine valid origin/destination, package dimensions and retailer postage policy or reject with a useful error. Never buy unnecessary postage when the retailer supplies a prepaid label.
- `POST /pickups`, body `{return: record, address, date}`. Return `{confirmationId, scheduledAt}` only after the carrier books the pickup. `scheduledAt` must be a valid timestamp. Enforce idempotency before charging/booking.
- `POST /tracking`, body `{return: record}`. Return `{status: "In transit"}` from actual carrier tracking data.

Non-2xx upstream responses stop that step. Shipping retries reuse the persisted retailer confirmation; they do not submit another retailer return. If a browser run fails after a possibly submitted return, verify the retailer’s state manually before retrying.

### Incoming email adapter

Configure an inbound email provider to verify its own webhook signature, decode its payload, and POST this envelope:

```http
POST /api/email/inbound
X-Inbound-Secret: YOUR_SHARED_SECRET
Content-Type: application/json
```

```json
{"eventId":"provider-unique-message-id","text":"From: orders@retailer.example\nTo: buyer@example.com\nOrder #12345\n..."}
```

The backend verifies `INBOUND_EMAIL_SECRET`, deduplicates by event ID, parses the order, and creates a pending draft. It does not execute instructions embedded in email or start an unreviewed return. Use a dedicated personal inbound address. Provider signature verification belongs in the provider-specific adapter; the envelope secret authenticates that adapter to this API.

## Tests

`npm run test:backend` from the repository root runs API integration, parser, provider and workflow tests. Test repositories use isolated temporary directories. No paid OpenAI, shipping, or retailer operations are invoked. Native clients and web share the API.
