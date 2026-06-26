# Livestorm screenshot service

Agent-triggered dashboard screenshot service. Support experts click a button in their Intercom sidebar panel, this service navigates to the real Livestorm dashboard as an authenticated user, takes a screenshot, and returns it for insertion into the customer conversation.

## Architecture

```
Intercom sidebar panel
  → POST /screenshot { pageId, eventId? }
      → Playwright loads saved session from Redis
      → Navigates to app.livestorm.co
      → Screenshots the page
      → Returns PNG buffer
  → Agent previews and sends to customer
```

## Setup

### 1. Prerequisites

- Node.js 20+
- A Redis instance (Render Redis, Upstash, or local)
- A dedicated Livestorm service account (e.g. `support-bot@yourcompany.com`)
- Playwright system dependencies (handled automatically on Render)

### 2. Configure environment

```bash
cp .env.example .env
# Edit .env with your credentials
```

Key variables:

| Variable | Description |
|---|---|
| `LIVESTORM_EMAIL` | Service account email |
| `LIVESTORM_PASSWORD` | Service account password |
| `LIVESTORM_BASE_URL` | Usually `https://app.livestorm.co` |
| `REDIS_URL` | Redis connection string |
| `API_SECRET_KEY` | Secret sent by the Intercom panel in `x-api-key` |
| `SESSION_TTL_MS` | How long a saved session stays valid (default: 4 hours) |

### 3. Seed the initial session (run locally once)

This opens a visible browser so you can complete MFA or SSO if needed:

```bash
npm install
npm run auth:setup
```

After this succeeds, the session is saved in Redis and the service will reuse it automatically.

### 4. Run locally

```bash
npm start
# or for development with auto-reload:
npm run dev
```

### 5. Deploy to Render

1. Push this repo to GitHub
2. Create a new **Web Service** on Render
3. Set the environment variables from `.env.example`
4. Add a **Redis** instance and copy its URL to `REDIS_URL`
5. Build command: `npm install && npx playwright install chromium --with-deps`
6. Start command: `npm start`

After deploying, run `npm run auth:setup` pointing at your Render Redis to seed the production session.

## API

### `GET /health`
Returns service status and session info. No auth required.

```json
{
  "status": "ok",
  "session": {
    "valid": true,
    "savedAt": "2025-01-15T10:00:00.000Z",
    "expiresAt": "2025-01-15T14:00:00.000Z",
    "ttlMinutes": 210
  }
}
```

### `GET /pages`
Returns available pages grouped by category. Used by the Intercom panel to populate its dropdown.

Header: `x-api-key: <API_SECRET_KEY>`

### `POST /screenshot`
Takes and returns a screenshot as a PNG.

Header: `x-api-key: <API_SECRET_KEY>`

Body:
```json
{
  "pageId": "event-registration",
  "eventId": "abc123"
}
```

Returns: `image/png` binary

### `POST /session/reset`
Force-clears the saved session. Use this if the service account password was rotated.

Header: `x-api-key: <API_SECRET_KEY>`

## Adding new pages

Edit `src/page-map.js` and add an entry to `PAGE_MAP`. The Intercom panel picks up new entries automatically via `/pages`.

```js
{
  id: 'my-new-page',
  label: 'My new page label',
  category: 'Settings',
  path: '/app/settings/my-new-page',
  waitFor: '[data-testid="my-page-container"]',
}
```

## Session management

- Sessions are stored as Playwright `storageState` (cookies + localStorage) in Redis
- Default TTL: 4 hours (set via `SESSION_TTL_MS`)
- If a screenshot request is redirected to `/login`, the service automatically clears the stale session and re-authenticates
- The `/health` endpoint shows current session status — connect this to your uptime monitor

## Troubleshooting

**Login selector not found:** Livestorm may have changed their login form. Run `npm run auth:setup` with `headless: false` (already the default for setup) and inspect the selectors. Update `src/auth.js` if needed.

**Screenshots are blank/loading spinners:** Increase `waitMs` for that page entry in `page-map.js`, or tighten the `waitFor` selector to something that only appears when the data is loaded.

**Redis connection refused:** Check `REDIS_URL` in your environment. On Render, make sure the Redis instance is in the same region as the web service.
