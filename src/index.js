/**
 * index.js
 *
 * Express server exposing three endpoints:
 *
 *   GET  /health          — liveness check + session status
 *   GET  /pages           — list of all capturable pages (for the Intercom panel)
 *   POST /screenshot      — take and return a screenshot as PNG
 *
 * All non-health routes require the x-api-key header to match API_SECRET_KEY.
 */

import 'dotenv/config';
import express from 'express';
import { takeScreenshot } from './screenshot.js';
import { PAGE_MAP, validateTestEventIds } from './page-map.js';
import { sessionInfo, clearSession } from './session-store.js';

// Fail fast if test event IDs haven't been configured
validateTestEventIds();

const app = express();
app.use(express.json());

// ─── Auth middleware ──────────────────────────────────────────────────────────

function requireApiKey(req, res, next) {
  const key = req.headers['x-api-key'];
  if (!process.env.API_SECRET_KEY) {
    console.warn('[server] API_SECRET_KEY not set — all requests allowed (dev mode)');
    return next();
  }
  if (key !== process.env.API_SECRET_KEY) {
    return res.status(401).json({ error: 'Invalid or missing x-api-key header' });
  }
  next();
}

// ─── Routes ──────────────────────────────────────────────────────────────────

/**
 * GET /health
 * Returns service status and current session info.
 * No auth required — safe for uptime monitors.
 */
app.get('/health', async (_req, res) => {
  try {
    const session = await sessionInfo();
    res.json({ status: 'ok', session });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

/**
 * GET /pages
 * Returns the page map grouped by category.
 * Used by the Intercom canvas app to populate the dropdown.
 */
app.get('/pages', requireApiKey, (_req, res) => {
  const grouped = PAGE_MAP.reduce((acc, page) => {
    const cat = page.category ?? 'Other';
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push({ id: page.id, label: page.label });
    return acc;
  }, {});

  res.json({ pages: grouped });
});

/**
 * POST /screenshot
 *
 * Body: { pageId: string, eventId?: string }
 *
 * Returns: PNG image (Content-Type: image/png)
 *
 * Errors:
 *   400 — missing pageId or unknown page
 *   401 — bad API key
 *   500 — capture failed
 */
app.post('/screenshot', requireApiKey, async (req, res) => {
  const { pageId } = req.body ?? {};

  if (!pageId) {
    return res.status(400).json({ error: 'pageId is required' });
  }

  const start = Date.now();

  try {
    const pngBuffer = await takeScreenshot(pageId);
    const elapsed = Date.now() - start;

    console.log(`[server] /screenshot ${pageId} → ${pngBuffer.length} bytes in ${elapsed}ms`);

    res
      .set('Content-Type', 'image/png')
      .set('X-Capture-Ms', String(elapsed))
      .set('Content-Length', String(pngBuffer.length))
      .send(pngBuffer);
  } catch (err) {
    console.error('[server] Screenshot failed:', err.message);

    if (err.message?.includes('Unknown page id')) {
      return res.status(400).json({ error: err.message });
    }

    res.status(500).json({ error: 'Screenshot capture failed', detail: err.message });
  }
});

/**
 * POST /session/reset
 * Force-clears the Redis session so the next request triggers a fresh login.
 * Useful if the service account password was rotated.
 */
app.post('/session/reset', requireApiKey, async (_req, res) => {
  await clearSession();
  res.json({ ok: true, message: 'Session cleared — next request will re-authenticate' });
});

// ─── Start ────────────────────────────────────────────────────────────────────

const PORT = process.env.PORT ?? 3000;
app.listen(PORT, () => {
  console.log(`[server] Livestorm screenshot service listening on port ${PORT}`);
});
