# quotations-ui

Customer-facing quotations app for Love Laundry. It reads quotations,
garment tags and related records from the quotation-service and renders
quotations, tags, print/export actions and related screens.

## Setup

```bash
npm install
npm run dev
```

## Environment

Copy `.env.example` to `.env` and fill in the values (the AI service URL is
required for the AI features). The default API bases are same-origin
(`/api`, `/api/bills`, `/api/user`, `/api/workers`, `/api/mgmt`).

## Tests

```bash
npm test
```

## Docker & VPS deployment

`Dockerfile`, `.dockerignore`, `docker-compose.yml` and `.env.example` are
provided. The nginx image proxies `/api/*` to the `ai-backend`,
`quotation-backend`, `bills-backend`, `user-backend`, `workers-backend` and
`mgmt-backend` containers on the shared `lovelaundry` Docker network.

```bash
docker compose up -d --build
```

The app binds `127.0.0.1:${HTTP_PORT:-8082}` → `80`; front it with a host
reverse proxy for TLS. `VITE_*` values are build-time — override them with
`docker compose build --build-arg VITE_...=...` or a `compose.override.yml`
on the server. GitHub Actions deploys on push to `main`:

- **Vercel** — when `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`
  secrets are configured.
- **Any VPS** (Hostinger, AWS EC2, ...) — when `VPS_HOST`, `VPS_USER` and
  `VPS_SSH_KEY` secrets are set (`VPS_PORT` optional, default 22). The
  workflow rsyncs the repository to `VPS_DEPLOY_PATH` (variable, default
  `/opt/<repo>`) and runs `docker compose up -d --build --wait`. The server
  needs Docker Engine + the Compose plugin.

---
BEYOND Software Creation by T.D Rasindu Dulshan Siriwardhana
