/**
 * screenshot.js
 *
 * Core screenshot logic. Handles:
 *   - Getting an authenticated Playwright context
 *   - Navigating to the target page
 *   - Detecting mid-session expiry and retrying with a fresh login
 *   - Waiting for the page to fully render
 *   - Cropping to a specific element if configured
 *   - Returning a PNG buffer
 */

import { getAuthenticatedContext, isLoginPage, refreshSession } from './auth.js';
import { getPage, buildUrl } from './page-map.js';

/**
 * Take a screenshot of a Livestorm dashboard page.
 * Event IDs are pre-baked into the page map — no dynamic params needed.
 *
 * @param {string} pageId   - Key from PAGE_MAP (e.g. "event-registration")
 * @returns {Buffer}        - PNG image buffer
 */
export async function takeScreenshot(pageId) {
  const pageDef = getPage(pageId);
  if (!pageDef) throw new Error(`Unknown page id: "${pageId}"`);

  const url = buildUrl(pageDef);
  console.log(`[screenshot] Capturing "${pageId}" → ${url}`);

  // First attempt
  try {
    return await _capture(pageDef, url, false);
  } catch (err) {
    if (err.code === 'SESSION_EXPIRED') {
      // Session expired mid-flight — re-auth and try once more
      console.warn('[screenshot] Session expired, retrying after fresh login');
      return await _capture(pageDef, url, true);
    }
    throw err;
  }
}

/**
 * Internal capture logic.
 * @param {boolean} forceNewSession - Skip saved session and do a fresh login
 */
async function _capture(pageDef, url, forceNewSession) {
  let context;
  let page;

  try {
    if (forceNewSession) {
      context = await refreshSession();
    } else {
      context = await getAuthenticatedContext();
    }

    page = await context.newPage();

    // Navigate
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });

    // Check if we got bounced to login (expired session)
    if (isLoginPage(page)) {
      const err = new Error('Redirected to login page — session expired');
      err.code = 'SESSION_EXPIRED';
      throw err;
    }

    // Wait for the meaningful content selector
    if (pageDef.waitFor) {
      await page.waitForSelector(pageDef.waitFor, { timeout: 15000 }).catch(() => {
        console.warn(`[screenshot] waitFor selector "${pageDef.waitFor}" not found — proceeding anyway`);
      });
    }

    // Optional extra delay for JS-heavy pages (e.g. the webinar room)
    if (pageDef.waitMs) {
      await page.waitForTimeout(pageDef.waitMs);
    }

    // Hide any cookie banners / live chat widgets that would obscure the UI
    await _hideChatWidgets(page);

    // Capture
    let buffer;
    if (pageDef.cropSelector) {
      const element = await page.$(pageDef.cropSelector);
      if (element) {
        buffer = await element.screenshot({ type: 'png' });
      } else {
        console.warn(`[screenshot] cropSelector "${pageDef.cropSelector}" not found — full viewport`);
        buffer = await page.screenshot({ type: 'png', fullPage: false });
      }
    } else {
      buffer = await page.screenshot({ type: 'png', fullPage: false });
    }

    console.log(`[screenshot] Captured ${buffer.length} bytes for "${pageDef.id}"`);
    return buffer;
  } finally {
    // Always clean up
    await page?.close().catch(() => {});
    await context?.close().catch(() => {});
  }
}

/**
 * Hide common third-party widgets that can appear over the UI.
 * Intercom's own messenger, cookie banners, etc.
 */
async function _hideChatWidgets(page) {
  await page.evaluate(() => {
    const selectors = [
      '#intercom-frame',
      '#intercom-container',
      '.intercom-lightweight-app',
      '[id^="intercom-"]',
      '[class*="cookie-banner"]',
      '[class*="cookie-notice"]',
      '[id="cookiebanner"]',
    ];
    selectors.forEach((sel) => {
      document.querySelectorAll(sel).forEach((el) => {
        el.style.display = 'none';
      });
    });
  }).catch(() => {}); // non-fatal if page context is gone
}
