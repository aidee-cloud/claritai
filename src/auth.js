/**
 * auth.js
 *
 * Manages the Livestorm browser session lifecycle:
 *   1. Try to reuse a saved session from Redis
 *   2. If none / expired → run a fresh Playwright login
 *   3. Detect mid-session expiry (redirected to /login) and re-auth transparently
 *
 * All screenshot code should call `getAuthenticatedContext()` rather than
 * managing its own browser / auth logic.
 */

import { chromium } from 'playwright';
import { saveSession, loadSession, clearSession } from './session-store.js';

const BASE_URL = process.env.LIVESTORM_BASE_URL ?? 'https://app.livestorm.co';
const LOGIN_URL = process.env.LIVESTORM_LOGIN_URL ?? `${BASE_URL}/#/login`;
const EMAIL = process.env.LIVESTORM_EMAIL;
const PASSWORD = process.env.LIVESTORM_PASSWORD;

// Singleton browser instance — reused across requests
let browser = null;

async function getBrowser() {
  if (browser && browser.isConnected()) return browser;

  console.log('[auth] Launching headless Chromium');
  browser = await chromium.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage', // important for containerised environments
    ],
  });

  browser.on('disconnected', () => {
    console.warn('[auth] Browser disconnected — will relaunch on next request');
    browser = null;
  });

  return browser;
}

/**
 * Perform a full login flow and return a new BrowserContext
 * with the session saved to Redis.
 */
export async function freshLogin() {
  if (!EMAIL || !PASSWORD) {
    throw new Error('LIVESTORM_EMAIL and LIVESTORM_PASSWORD must be set in env');
  }

  console.log('[auth] Starting fresh login for', EMAIL);
  const b = await getBrowser();
  const context = await b.newContext({
    viewport: { width: 1440, height: 900 },
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 ' +
      '(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  });

  const page = await context.newPage();

  try {
    // Navigate to login — hash route (#/login) is a SPA navigation,
    // so we use 'load' rather than 'networkidle' to avoid hanging
    await page.goto(LOGIN_URL, { waitUntil: 'load' });

    // Wait for the login form to appear (SPA may still be mounting)
    await page.waitForSelector('input[type="email"], input[name="email"]', { timeout: 10000 });

    // Fill credentials
    // NOTE: If Livestorm changes its login selectors, update these.
    // Use page.pause() locally to inspect if they break.
    await page.fill('input[type="email"], input[name="email"]', EMAIL);
    await page.fill('input[type="password"], input[name="password"]', PASSWORD);
    await page.click('button[type="submit"]');

    // Wait until we land somewhere that isn't the login page
    await page.waitForURL((url) => !url.href.includes('/login'), {
      timeout: 15000,
    });

    // Verify we're actually authenticated
    const currentUrl = page.url();
    if (currentUrl.includes('/login')) {
      throw new Error('Still on login page after submit — check credentials');
    }

    console.log('[auth] Login successful, landed on:', currentUrl);

    // Persist the session
    const storageState = await context.storageState();
    await saveSession(storageState);

    return context;
  } catch (err) {
    await page.close().catch(() => {});
    await context.close().catch(() => {});
    throw err;
  }
}

/**
 * Returns a Playwright BrowserContext that is authenticated.
 *
 * Strategy:
 *   - Load saved cookies from Redis
 *   - If none → fresh login
 *   - If found → create context with those cookies (no network call needed)
 *
 * The context is closed by the caller after use.
 */
export async function getAuthenticatedContext() {
  const saved = await loadSession();

  const b = await getBrowser();
  const contextOptions = {
    viewport: { width: 1440, height: 900 },
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 ' +
      '(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  };

  if (saved) {
    console.log('[auth] Reusing saved session from Redis');
    return b.newContext({ ...contextOptions, storageState: saved });
  }

  console.log('[auth] No valid session in Redis — performing fresh login');
  return freshLogin();
}

/**
 * Check whether a page is the Livestorm login page (session expired mid-use).
 * Handles both hash-based (#/login) and path-based (/login) routes.
 */
export function isLoginPage(page) {
  const url = page.url();
  return url.includes('#/login') || url.includes('/login');
}

/**
 * Used by the screenshot service when it detects a redirect to /login.
 * Clears the stale session and re-auths.
 */
export async function refreshSession() {
  console.log('[auth] Session expired mid-request — clearing and re-logging in');
  await clearSession();
  return freshLogin();
}
