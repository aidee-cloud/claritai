/**
 * session-store.js
 *
 * Persists Playwright browser storage state (cookies + localStorage) in Redis
 * so we don't have to re-login on every screenshot request.
 *
 * Storage state shape (what Playwright gives us):
 * {
 *   cookies: [ { name, value, domain, path, expires, httpOnly, secure, sameSite } ],
 *   origins: [ { origin, localStorage: [ { name, value } ] } ]
 * }
 */

import { createClient } from 'redis';

const REDIS_KEY = 'livestorm:session:state';
const REDIS_META_KEY = 'livestorm:session:meta';

let client = null;

export async function getRedisClient() {
  if (client) return client;

  client = createClient({ url: process.env.REDIS_URL });

  client.on('error', (err) => {
    console.error('[session-store] Redis error:', err.message);
  });

  await client.connect();
  console.log('[session-store] Connected to Redis');
  return client;
}

/**
 * Save Playwright storageState to Redis with a TTL.
 * Call this right after a successful login.
 */
export async function saveSession(storageState) {
  const redis = await getRedisClient();
  const ttlMs = parseInt(process.env.SESSION_TTL_MS ?? '14400000', 10);
  const ttlSeconds = Math.floor(ttlMs / 1000);

  await redis.set(REDIS_KEY, JSON.stringify(storageState), { EX: ttlSeconds });
  await redis.set(
    REDIS_META_KEY,
    JSON.stringify({ savedAt: Date.now(), expiresAt: Date.now() + ttlMs }),
    { EX: ttlSeconds }
  );

  console.log(`[session-store] Session saved, TTL ${ttlSeconds}s`);
}

/**
 * Load a previously saved session.
 * Returns null if nothing is stored or the key has expired.
 */
export async function loadSession() {
  const redis = await getRedisClient();
  const raw = await redis.get(REDIS_KEY);
  if (!raw) return null;

  try {
    return JSON.parse(raw);
  } catch {
    console.warn('[session-store] Corrupt session data, discarding');
    await clearSession();
    return null;
  }
}

/**
 * How many milliseconds until the stored session expires.
 * Returns 0 if no session exists.
 */
export async function sessionTTLMs() {
  const redis = await getRedisClient();
  const ttlSeconds = await redis.ttl(REDIS_KEY);
  return ttlSeconds > 0 ? ttlSeconds * 1000 : 0;
}

/**
 * Force-delete the session (e.g. after a 401 from the dashboard).
 */
export async function clearSession() {
  const redis = await getRedisClient();
  await redis.del(REDIS_KEY);
  await redis.del(REDIS_META_KEY);
  console.log('[session-store] Session cleared');
}

/**
 * Session health info for the /health endpoint.
 */
export async function sessionInfo() {
  const redis = await getRedisClient();
  const metaRaw = await redis.get(REDIS_META_KEY);
  if (!metaRaw) return { valid: false };

  const meta = JSON.parse(metaRaw);
  const ttlMs = await sessionTTLMs();
  return {
    valid: ttlMs > 0,
    savedAt: new Date(meta.savedAt).toISOString(),
    expiresAt: new Date(meta.expiresAt).toISOString(),
    ttlMinutes: Math.round(ttlMs / 60000),
  };
}
