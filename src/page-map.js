/**
 * page-map.js — ClaritAI page catalogue
 *
 * All screenshots are taken from a dedicated test account (read-only, never
 * touches real customer data). Event-specific pages use fixed test event IDs
 * that live in this file — agents pick a page by name, no dynamic IDs needed.
 *
 * ─── HOW TO ADD A NEW PAGE ───────────────────────────────────────────────────
 * 1. Add an entry to PAGE_MAP below
 * 2. If it's event-specific, use one of the TEST_EVENT_IDS defined above the map
 * 3. Deploy — the Intercom panel picks it up automatically via /pages
 * No other code changes needed.
 *
 * ─── ENTRY FIELDS ────────────────────────────────────────────────────────────
 *   id:             unique key used in the API request
 *   label:          human-readable name shown in the Intercom panel dropdown
 *   category:       groups entries in the agent UI (Events / Room / Settings / Analytics)
 *   path:           full URL path — NO :eventId placeholders, use TEST_EVENT_IDS
 *   waitFor:        CSS selector that must be visible before we screenshot
 *                   (prevents capturing a blank loading state)
 *   cropSelector:   optional — crop to this element instead of full viewport
 *   waitMs:         optional extra delay (ms) for JS-heavy pages
 *
 * ─── TEST ACCOUNT SETUP GUIDE ────────────────────────────────────────────────
 * The service authenticates as a single dedicated Livestorm test account.
 * Credentials are set via LIVESTORM_EMAIL / LIVESTORM_PASSWORD in .env.
 *
 * This account should be set up ONCE by a Livestorm admin and never touched
 * again. Here's what it needs:
 *
 * Account-level (one-time setup):
 *   □ Organisation name set to something neutral, e.g. "Acme Corp"
 *   □ Logo uploaded (shows in screenshots)
 *   □ At least one integration connected per category (Zapier, HubSpot, etc.)
 *     so the integrations page looks realistic rather than empty
 *   □ 2–3 team members added (fake names are fine: "Alice Demo", "Bob Demo")
 *
 * Events (create one per type your customers commonly use):
 *   □ WEBINAR_EVENT_ID    — a standard webinar with registration open
 *     · Registration form with custom fields filled in
 *     · At least 5 fake registrants (so the people tab isn't empty)
 *     · Email sequence configured (confirmation, reminder, follow-up)
 *     · 2–3 polls created
 *     · 3–5 Q&A questions pre-populated
 *   □ VIRTUAL_EVENT_ID    — a multi-session virtual event
 *   □ MEETING_EVENT_ID    — a small online meeting / demo format
 *
 * Naming convention: prefix all test events with "[TEST]" so they're
 * immediately recognisable if anyone logs into the account manually.
 * e.g. "[TEST] Standard webinar template"
 *
 * Once created, copy the event IDs from the Livestorm URL and paste them
 * into the TEST_EVENT_IDS object below.
 * ─────────────────────────────────────────────────────────────────────────────
 */

// ─── Test account event IDs ───────────────────────────────────────────────────
const TEST_EVENT_IDS = {
  WEBINAR:       '8bb4e0be-a990-420a-a4e5-e6df1c77a031',
  VIRTUAL_EVENT: '8aa1d213-2ce7-4f2d-a15e-6c662dfd20bc',
  MEETING:       '05e2362d-dde0-421b-86e4-ab83ba2ef55a',
};
// ─────────────────────────────────────────────────────────────────────────────

export const PAGE_MAP = [

  // ─── Events ────────────────────────────────────────────────────────────────
  {
    id: 'events-list',
    label: 'Events list',
    category: 'Events',
    path: '/app/events',
    waitFor: '[data-testid="events-list"], .events-list, h1',
  },
  {
    id: 'event-registration',
    label: 'Event registration settings',
    category: 'Events',
    path: `/app/events/${TEST_EVENT_IDS.WEBINAR}/edit/registration`,
    waitFor: '[data-testid="registration-form"], .registration-settings',
    cropSelector: 'main, [role="main"]',
  },
  {
    id: 'event-emails',
    label: 'Event email sequence',
    category: 'Events',
    path: `/app/events/${TEST_EVENT_IDS.WEBINAR}/edit/emails`,
    waitFor: '.email-settings, [data-testid="email-list"]',
  },
  {
    id: 'event-people',
    label: 'Event attendees / people tab',
    category: 'Events',
    path: `/app/events/${TEST_EVENT_IDS.WEBINAR}/people`,
    waitFor: 'table, [data-testid="people-table"]',
  },
  {
    id: 'event-settings-general',
    label: 'Event general settings',
    category: 'Events',
    path: `/app/events/${TEST_EVENT_IDS.WEBINAR}/edit/general`,
    waitFor: '[data-testid="event-settings"], .event-settings',
    cropSelector: 'main, [role="main"]',
  },

  // ─── Virtual event (multi-session) ─────────────────────────────────────────
  {
    id: 'virtual-event-overview',
    label: 'Virtual event overview',
    category: 'Events',
    path: `/app/events/${TEST_EVENT_IDS.VIRTUAL_EVENT}/edit`,
    waitFor: '[data-testid="event-overview"], .event-overview',
  },

  // ─── Webinar room ───────────────────────────────────────────────────────────
  {
    id: 'webinar-room',
    label: 'Webinar room (full view)',
    category: 'Room',
    path: `/app/events/${TEST_EVENT_IDS.WEBINAR}/room`,
    waitFor: '[data-testid="room-container"], .room-layout',
    waitMs: 2500,
  },
  {
    id: 'webinar-polls',
    label: 'Polls panel',
    category: 'Room',
    path: `/app/events/${TEST_EVENT_IDS.WEBINAR}/room`,
    waitFor: '[data-testid="polls-panel"], .polls-tab',
    cropSelector: '[data-testid="polls-panel"], aside',
    waitMs: 2500,
  },
  {
    id: 'webinar-questions',
    label: 'Q&A panel',
    category: 'Room',
    path: `/app/events/${TEST_EVENT_IDS.WEBINAR}/room`,
    waitFor: '[data-testid="qa-panel"], .questions-tab',
    cropSelector: '[data-testid="qa-panel"], aside',
    waitMs: 2500,
  },
  {
    id: 'webinar-chat',
    label: 'Chat panel',
    category: 'Room',
    path: `/app/events/${TEST_EVENT_IDS.WEBINAR}/room`,
    waitFor: '[data-testid="chat-panel"], .chat-tab',
    cropSelector: '[data-testid="chat-panel"], aside',
    waitMs: 2500,
  },

  // ─── Organisation settings ──────────────────────────────────────────────────
  {
    id: 'org-settings-general',
    label: 'Organisation general settings',
    category: 'Settings',
    path: '/app/settings',
    waitFor: '[data-testid="org-settings"], .org-settings',
  },
  {
    id: 'org-integrations',
    label: 'Integrations page',
    category: 'Settings',
    path: '/app/settings/integrations',
    waitFor: '[data-testid="integrations-list"], .integrations-grid',
  },
  {
    id: 'org-team',
    label: 'Team members',
    category: 'Settings',
    path: '/app/settings/team',
    waitFor: 'table, [data-testid="team-table"]',
  },
  {
    id: 'org-branding',
    label: 'Branding settings',
    category: 'Settings',
    path: '/app/settings/branding',
    waitFor: '[data-testid="branding-settings"], .branding-form',
  },

  // ─── Analytics ──────────────────────────────────────────────────────────────
  {
    id: 'analytics-overview',
    label: 'Analytics overview',
    category: 'Analytics',
    path: '/app/analytics',
    waitFor: '[data-testid="analytics-dashboard"], .analytics-overview',
    waitMs: 1500,
  },
  {
    id: 'analytics-event',
    label: 'Event analytics',
    category: 'Analytics',
    path: `/app/events/${TEST_EVENT_IDS.WEBINAR}/analytics`,
    waitFor: '[data-testid="event-analytics"], .event-analytics',
    waitMs: 1500,
  },
];

/**
 * Look up a page entry by id.
 * Returns undefined if not found.
 */
export function getPage(id) {
  return PAGE_MAP.find((p) => p.id === id);
}

/**
 * Build the full URL for a page.
 * Event IDs are already baked into the paths — no dynamic substitution needed.
 */
export function buildUrl(page) {
  const base = process.env.LIVESTORM_BASE_URL ?? 'https://app.livestorm.co';
  return `${base}${page.path}`;
}

/**
 * Validate that all TEST_EVENT_IDS have been filled in.
 * Called at server startup — fails loudly rather than silently screenshotting
 * pages with placeholder IDs.
 */
export function validateTestEventIds() {
  const missing = Object.entries(TEST_EVENT_IDS)
    .filter(([, v]) => v.startsWith('REPLACE_WITH'))
    .map(([k]) => k);

  if (missing.length > 0) {
    throw new Error(
      `ClaritAI: TEST_EVENT_IDS not configured in page-map.js.\n` +
      `Missing: ${missing.join(', ')}\n` +
      `See the setup guide at the top of src/page-map.js.`
    );
  }
}
