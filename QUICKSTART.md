# Quick start

See [README.md](README.md) for the supported setup and feature boundaries.

```bash
npm ci
npm --prefix backend ci --ignore-scripts
npm run setup:env
# Set ENABLE_DEMO=true in backend/.env.local for a clearly marked sample run.
npm run dev
```

Open http://localhost:3000, start a return, paste an order email, review its details, choose demo mode, save, and confirm. For live runs, configure OpenAI and your provider adapters as described in [backend/README.md](backend/README.md).
