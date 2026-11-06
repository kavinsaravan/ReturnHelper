# Testing

```bash
npm run typecheck
npm run lint
npm test
npm run test:backend
npm run build:web
```

Frontend tests use Jest and React Native Testing Library to exercise Redux persistence, refresh recovery, API error handling, dashboard navigation, failed return retry, parsing failures and order confirmation. Backend tests cover parsing regressions, durable progress, restart recovery, idempotency, sample PDFs, adapter validation, incoming email authentication and provider failures.

Automated tests mock external services and use temporary repositories. They never purchase labels, book pickups, or submit live retailer returns. Live acceptance testing requires real credentials, provider sandboxes, and appropriate test orders. Test each retailer separately before claiming unattended support.

Manual checks: create and confirm a demo; download its sample PDF; reload and verify history; disconnect the API and verify cached history/error/retry; try a live return without configured services and verify a manual-action state; resume after restoring the connection. iOS/Android simulator builds require local Xcode/CocoaPods or Android SDK.
