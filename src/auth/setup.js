/**
 * setup.js
 *
 * Run this ONCE from your local machine (or a Render shell) to perform the
 * initial Livestorm login and seed the Redis session.
 *
 * Usage:
 *   cp .env.example .env        # fill in your credentials
 *   npm run auth:setup
 *
 * What it does:
 *   1. Opens a visible (non-headless) browser so you can watch/intervene
 *   2. Navigates to the Livestorm login page
 *   3. Fills in credentials from .env
 *   4. If Livestorm uses SSO or MFA, pauses here so you can complete it manually
 *   5. Saves the resulting session to Redis
 *   6. Closes the browser
 *
 * After this runs successfully, the main service will reuse the saved session
 * and only re-login when it expires (default: 4 hours).
 */

import 'dotenv/config';
import { chromium } from 'playwright';
import { saveSession } from '../session-store.js';

const BASE_URL = process.env.LIVESTORM_BASE_URL ?? 'https://app.livestorm.co';
const LOGIN_URL = process.env.LIVESTORM_LOGIN_URL ?? `${BASE_URL}/#/login`;
const EMAIL = process.env.LIVESTORM_EMAIL;
const PASSWORD = process.env.LIVESTORM_PASSWORD;

if (!EMAIL || !PASSWORD) {
  console.error('Error: LIVESTORM_EMAIL and LIVESTORM_PASSWORD must be set in .env');
  process.exit(1);
}

console.log('─────────────────────────────────────────────');
console.log('Livestorm session setup');
console.log('─────────────────────────────────────────────');
console.log('Account:', EMAIL);
console.log('Target: ', BASE_URL);
console.log('');
console.log('A browser window will open. If MFA or SSO is required,');
console.log('complete it manually. The script will wait up to 2 minutes.');
console.log('─────────────────────────────────────────────');

const browser = await chromium.launch({
  headless: false, // visible so you can intervene for MFA/SSO
  slowMo: 200,     // slight slowdown makes the flow easier to follow
});

const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
});

const page = await context.newPage();

try {
  await page.goto(LOGIN_URL, { waitUntil: 'load' });
  await page.waitForSelector('input[type="email"], input[name="email"]', { timeout: 10000 });
  console.log('Navigated to login page');

  await page.fill('input[type="email"], input[name="email"]', EMAIL);
  await page.fill('input[type="password"], input[name="password"]', PASSWORD);
  console.log('Credentials entered — submitting…');
  await page.click('button[type="submit"]');

  // Wait for redirect away from /login — with a generous timeout for MFA
  console.log('Waiting for login to complete (up to 2 minutes for MFA/SSO)…');
  await page.waitForURL((url) => !url.href.includes('/login'), { timeout: 120000 });

  const finalUrl = page.url();
  if (finalUrl.includes('/login')) {
    throw new Error('Still on login page — check credentials or complete MFA manually');
  }

  console.log('Login successful! Landed on:', finalUrl);

  // Save session
  const storageState = await context.storageState();
  await saveSession(storageState);

  console.log('');
  console.log('Session saved to Redis successfully.');
  console.log('The screenshot service will now use this session.');
  console.log('─────────────────────────────────────────────');
} catch (err) {
  console.error('Setup failed:', err.message);
  process.exit(1);
} finally {
  await browser.close();
}
