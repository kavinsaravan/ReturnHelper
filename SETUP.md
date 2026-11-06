# Setup

The authoritative setup, native build commands, integration boundaries and environment variables are in [README.md](README.md) and [backend/README.md](backend/README.md). The old frontend-only simulated workflows have been replaced by a shared API-backed application.

Use `npm run setup:env` to copy examples without overwriting existing configuration. Keep credentials in `backend/.env.local` and use Settings for the API URL and personal access token. No MongoDB is needed.
