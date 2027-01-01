// helpers/exprt-settle.js
// "Wait until EXPRT's API calls have finished", used instead of fixed waitForTimeout() pauses.
//
// Measured on demo (2 Jan 2027): the old pauses were 1 to 4 s, while the request they were covering answered in
// 0.3 to 0.6 s (uploads: POST /api/upload_file; Save as Draft / Save: POST /api/ap/<id>/expat-details). Waiting
// for the API instead is faster on a normal day and safer on a slow one, because a slow request is waited for.
//
// How it decides (isSettled, pure and unit tested): at least `minMs` have passed since the wait began (so a
// request the last click triggers has time to start), no /api/ request is in flight, and none has started or
// finished in the last `quietMs`. It gives up after `maxMs` and carries on, like the old pause did.

const DEFAULTS = { minMs: 250, quietMs: 150, maxMs: 15000 };
const STALE_MS = 8000;

function isSettled({ now, startedAt, inFlight, lastActivityAt, minMs = DEFAULTS.minMs, quietMs = DEFAULTS.quietMs }) {
  if (now - startedAt < minMs) return false;
  if (inFlight > 0) return false;
  return now - (lastActivityAt || 0) >= quietMs;
}

const isApiRequest = request => /\/api\//.test(request.url());

// One tracker per browser context: counts the /api/ requests in flight and when the last one started or ended.
const trackers = new WeakMap();
function trackerFor(context) {
  let tracker = trackers.get(context);
  if (tracker) return tracker;
  tracker = { inFlight: new Map(), lastActivityAt: 0 };
  const start = request => { if (isApiRequest(request)) { tracker.inFlight.set(request, Date.now()); tracker.lastActivityAt = Date.now(); } };
  const end = request => { if (tracker.inFlight.delete(request)) tracker.lastActivityAt = Date.now(); };
  context.on('request', start);
  context.on('requestfinished', end);
  context.on('requestfailed', end);
  trackers.set(context, tracker);
  return tracker;
}

// Starts counting a page's API requests. Call it once when the page opens, so requests that are already
// running are known when settle() is first used.
function trackApi(page) {
  trackerFor(page.context());
  return page;
}

// Waits until the page's API calls have finished (see isSettled). Returns how long it waited, in ms.
async function settle(page, options = {}) {
  const { minMs, quietMs, maxMs } = { ...DEFAULTS, ...options };
  const tracker = trackerFor(page.context());
  const startedAt = Date.now();
  for (;;) {
    const now = Date.now();
    // A request open for longer than STALE_MS (a keepalive or long poll) would otherwise never let it settle.
    const inFlight = [...tracker.inFlight.values()].filter(since => now - since < STALE_MS).length;
    if (isSettled({ now, startedAt, inFlight, lastActivityAt: tracker.lastActivityAt, minMs, quietMs })) return now - startedAt;
    if (now - startedAt >= maxMs) return now - startedAt;
    await page.waitForTimeout(50);
  }
}

module.exports = { isSettled, settle, trackApi, DEFAULTS };
