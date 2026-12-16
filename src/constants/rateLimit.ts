/**
 * The API server rejects callers that send too much (HTTP 503, observed
 * 2026-12-16): more than 5 calls a second, or 200 an hour. The app stays one
 * below the per-second limit; the hourly one can only be respected by asking
 * less often.
 */
export const API_MAX_REQUESTS_PER_WINDOW = 4
/** Slightly over a second, so network jitter cannot squeeze two windows into one on the server. */
export const API_RATE_WINDOW_MS = 1100
