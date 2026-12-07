/**
 * Isomorphic UTM, click-ID, landing-context, and GA4 CustomEvent helper.
 *
 * Pure ESM JavaScript with zero Wix runtime imports so Node tests, public
 * modules, lightboxes, and Studio pages can all share one source of truth.
 * Never imports from `wix-*` or `backend/*`.
 *
 * Security / Privacy rules:
 * - Strict parameter allowlist (`utm_*`, `gclid`, `fbclid`, `msclkid`,
 *   `wbraid`, `gbraid`, `referrer_host`, `landing_path`, `landing_county`).
 * - Rejects emails, SSNs, and standalone 10+ digit phone numbers from
 *   attribution values while keeping alphanumeric ad click IDs intact.
 * - Strips PII keys before calling `wixWindow.trackEvent('CustomEvent', ...)`.
 * - Note: `src/pages/masterPage.js` MUST NOT import from `public/*` due to
 *   Wix AMD strict-mode chunking; `masterPage.js` uses matching inline logic
 *   and writes to the same `shamrock_attribution_v1` session key.
 */

export const ATTRIBUTION_STORAGE_KEY = 'shamrock_attribution_v1';

export const ATTRIBUTION_QUERY_KEYS = [
    'utm_source',
    'utm_medium',
    'utm_campaign',
    'utm_content',
    'utm_term',
    'gclid',
    'fbclid',
    'msclkid',
    'wbraid',
    'gbraid'
];

export const LAUNCHPAD_ATTRIBUTION_KEYS = [
    'utm_source',
    'utm_medium',
    'utm_campaign',
    'utm_content',
    'utm_term',
    'gclid',
    'fbclid',
    'msclkid',
    'landing_page',
    'landing_county'
];

export const PII_KEY_BLOCKLIST = new Set([
    'email',
    'phone',
    'phonenumber',
    'phone_number',
    'name',
    'fullname',
    'full_name',
    'firstname',
    'lastname',
    'ssn',
    'dob',
    'dl',
    'dlnumber',
    'dl_number',
    'address',
    'street',
    'lat',
    'lng',
    'latitude',
    'longitude',
    'bookingnumber',
    'booking_number',
    'casenumber',
    'case_number'
]);

const CAMPAIGN_SHARE_KEYS = [
    'utm_source',
    'utm_medium',
    'utm_campaign',
    'utm_content',
    'utm_term',
    'landing_county',
    'referrer_host'
];

const ALL_ATTRIBUTION_KEYS = [
    ...ATTRIBUTION_QUERY_KEYS,
    'referrer_host',
    'landing_path',
    'landing_county'
];

/**
 * Sanitize a single scalar attribution or analytics string.
 * Rejects obvious PII patterns (email, SSN, phone-only digits) while keeping
 * alphanumeric click IDs (`gclid`, `fbclid`, etc.) intact.
 *
 * @param {unknown} val
 * @param {number} [maxLen=128]
 * @returns {string}
 */
export function sanitizeAttributionValue(val, maxLen = 128) {
    if (val === null || val === undefined) return '';
    if (typeof val === 'object') return '';
    const cleaned = String(val)
        .replace(/[\u0000-\u001f\u007f]/g, '')
        .trim();
    if (!cleaned) return '';
    if (/[^\s@]+@[^\s@]+\.[^\s@]+/.test(cleaned)) return '';
    if (/\b\d{3}-\d{2}-\d{4}\b/.test(cleaned)) return '';
    if (/^\+?[\d\s().-]{10,}$/.test(cleaned)) {
        const digits = cleaned.replace(/\D/g, '');
        if (digits.length >= 10 && digits.length <= 15) return '';
    }
    return cleaned.slice(0, maxLen);
}

/**
 * Extract external referrer hostname (lowercase, without `www.`), dropping
 * empty, malformed, and first-party `shamrockbailbonds.biz` hosts.
 * Never preserves paths or query strings that could carry PII tokens.
 *
 * @param {string} referrer
 * @returns {string}
 */
export function extractReferrerHost(referrer) {
    if (!referrer || typeof referrer !== 'string') return '';
    try {
        const parsed = new URL(referrer.trim());
        const host = String(parsed.hostname || '').toLowerCase().replace(/^www\./, '');
        if (!host) return '';
        if (host === 'shamrockbailbonds.biz' || host.endsWith('.shamrockbailbonds.biz')) {
            return '';
        }
        return host.slice(0, 128);
    } catch (e) {
        return '';
    }
}

/**
 * Normalize a pathname (strips scheme/host/query/hash and caps at 200 chars).
 *
 * @param {string} pathStr
 * @returns {string}
 */
export function normalizePath(pathStr) {
    if (!pathStr || typeof pathStr !== 'string') return '/';
    let raw = pathStr.trim();
    if (!raw) return '/';
    if (/^https?:\/\//i.test(raw)) {
        try {
            raw = new URL(raw).pathname || '/';
        } catch (e) {
            return '/';
        }
    }
    raw = raw.split('?')[0].split('#')[0].replace(/[\u0000-\u001f\u007f]/g, '').trim();
    if (!raw) return '/';
    if (!raw.startsWith('/')) raw = '/' + raw;
    return raw.slice(0, 200);
}

/**
 * Extract canonical county slug from county/city landing routes.
 *
 * @param {string} pathStr
 * @returns {string}
 */
export function extractCountyFromPath(pathStr) {
    const cleanPath = normalizePath(pathStr).toLowerCase();
    const patterns = [
        /^\/florida-bail-bonds\/([a-z0-9-]+)(?:\/|$)/,
        /^\/bail-bonds\/[a-z0-9-]+\/([a-z0-9-]+)(?:\/|$)/,
        /^\/county\/([a-z0-9-]+)(?:\/|$)/
    ];
    for (let i = 0; i < patterns.length; i++) {
        const match = cleanPath.match(patterns[i]);
        if (match && match[1]) {
            return match[1].slice(0, 64);
        }
    }
    return '';
}

/**
 * Parse allowlisted UTM / click-ID / landing context from a query map.
 *
 * @param {Record<string, unknown>} query
 * @param {{ referrer?: string, path?: string }} [opts]
 * @returns {Record<string, string>}
 */
export function extractAttributionFromQuery(query, opts = {}) {
    const src = query && typeof query === 'object' ? query : {};
    const out = {};

    for (let i = 0; i < ATTRIBUTION_QUERY_KEYS.length; i++) {
        const key = ATTRIBUTION_QUERY_KEYS[i];
        const clean = sanitizeAttributionValue(src[key], 128);
        if (clean) out[key] = clean;
    }

    const refHost = extractReferrerHost(opts.referrer || '');
    if (refHost) out.referrer_host = refHost;

    if (opts.path !== undefined) {
        const landingPath = normalizePath(opts.path);
        if (landingPath) out.landing_path = landingPath;
        const county = extractCountyFromPath(landingPath);
        if (county) out.landing_county = county;
    }

    return out;
}

function pickCleanAttribution(raw) {
    if (!raw || typeof raw !== 'object') return {};
    const out = {};
    for (let i = 0; i < ALL_ATTRIBUTION_KEYS.length; i++) {
        const key = ALL_ATTRIBUTION_KEYS[i];
        const maxLen = key === 'landing_path' ? 200 : 128;
        const clean = key === 'landing_path' && raw[key]
            ? normalizePath(String(raw[key]))
            : sanitizeAttributionValue(raw[key], maxLen);
        if (clean) out[key] = clean;
    }
    if (raw.captured_at) {
        const ts = sanitizeAttributionValue(raw.captured_at, 64);
        if (ts) out.captured_at = ts;
    }
    return out;
}

function hasCampaignOrClickParams(record) {
    if (!record || typeof record !== 'object') return false;
    for (let i = 0; i < ATTRIBUTION_QUERY_KEYS.length; i++) {
        if (record[ATTRIBUTION_QUERY_KEYS[i]]) return true;
    }
    return false;
}

/**
 * Merge stored attribution with an incoming page visit, preserving `first_touch`
 * and updating `last_touch` only when new campaign or click IDs arrive.
 *
 * @param {object|null} existingRecord
 * @param {Record<string, unknown>} incomingQuery
 * @param {{ referrer?: string, path?: string, nowIso?: string }} [opts]
 * @returns {{ first_touch: Record<string, string>, last_touch: Record<string, string>, current: Record<string, string> }}
 */
export function mergeAttribution(existingRecord, incomingQuery, opts = {}) {
    const incoming = extractAttributionFromQuery(incomingQuery, opts);
    const nowIso = opts.nowIso || new Date().toISOString();

    const prev = existingRecord && typeof existingRecord === 'object' ? existingRecord : {};
    const prevFirst = pickCleanAttribution(prev.first_touch || (prev.utm_source ? prev : null));
    const prevLast = pickCleanAttribution(prev.last_touch);

    const hasPrevFirst = Object.keys(prevFirst).length > 0;
    const firstTouch = hasPrevFirst
        ? prevFirst
        : { ...incoming, captured_at: nowIso };

    const incomingCampaign = hasCampaignOrClickParams(incoming);
    let lastTouch;
    if (incomingCampaign) {
        lastTouch = { ...incoming, captured_at: nowIso };
    } else if (Object.keys(prevLast).length > 0) {
        lastTouch = prevLast;
    } else {
        lastTouch = { ...firstTouch };
    }

    const current = { ...firstTouch };
    for (let i = 0; i < ATTRIBUTION_QUERY_KEYS.length; i++) {
        const key = ATTRIBUTION_QUERY_KEYS[i];
        if (lastTouch[key]) current[key] = lastTouch[key];
    }
    if (!current.landing_path && lastTouch.landing_path) {
        current.landing_path = lastTouch.landing_path;
    }
    if (!current.landing_county && lastTouch.landing_county) {
        current.landing_county = lastTouch.landing_county;
    }
    if (!current.referrer_host && lastTouch.referrer_host) {
        current.referrer_host = lastTouch.referrer_host;
    }

    return {
        first_touch: firstTouch,
        last_touch: lastTouch,
        current
    };
}

/**
 * Safely read the active `current` attribution snapshot from `wix-storage`
 * (`session`) or any `{ getItem }` storage implementation.
 *
 * @param {{ getItem?: (k: string) => string|null }|null} storage
 * @returns {Record<string, string>}
 */
export function readStoredAttribution(storage) {
    if (!storage || typeof storage.getItem !== 'function') return {};
    try {
        const raw = storage.getItem(ATTRIBUTION_STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') {
                const candidate = parsed.current || parsed.last_touch || parsed.first_touch || parsed;
                const clean = pickCleanAttribution(candidate);
                if (Object.keys(clean).length > 0) return clean;
            }
        }
    } catch (e) {
        /* ignore corrupt session JSON */
    }
    try {
        const legacySource = sanitizeAttributionValue(storage.getItem('utm_source'), 128);
        if (legacySource) return { utm_source: legacySource };
    } catch (e) {
        /* ignore storage error */
    }
    return {};
}

function unwrapCurrentAttribution(attribution) {
    if (!attribution || typeof attribution !== 'object') return {};
    if (attribution.current && typeof attribution.current === 'object') {
        return pickCleanAttribution(attribution.current);
    }
    return pickCleanAttribution(attribution);
}

/**
 * Convert stored attribution into query params safe for `paperwork.shamrockbailbonds.biz`.
 *
 * @param {object} attribution
 * @returns {Record<string, string>}
 */
export function toLaunchpadAttributionParams(attribution) {
    const clean = unwrapCurrentAttribution(attribution);
    const out = {};
    for (let i = 0; i < LAUNCHPAD_ATTRIBUTION_KEYS.length; i++) {
        const key = LAUNCHPAD_ATTRIBUTION_KEYS[i];
        if (key === 'landing_page') {
            const lp = normalizePath(String(attribution?.landing_page || clean.landing_path || ''));
            if (lp && lp !== '/') out.landing_page = lp.slice(0, 128);
            continue;
        }
        if (clean[key]) out[key] = clean[key];
    }
    return out;
}

/**
 * Convert stored attribution into the `meta.attribution` object posted to
 * `shamrock-leads` `/api/webhooks/wix-intake`.
 *
 * @param {object} attribution
 * @param {string} [pageUrl='']
 * @returns {Record<string, string>}
 */
export function toLeadsWebhookAttribution(attribution, pageUrl = '') {
    const clean = unwrapCurrentAttribution(attribution);
    const out = { ...clean };
    delete out.captured_at;
    const pagePath = clean.landing_path || (pageUrl ? normalizePath(pageUrl) : '');
    if (pagePath) {
        if (!out.landing_path) out.landing_path = pagePath;
        out.page = pagePath;
    }
    if (clean.landing_county) {
        out.county_hint = clean.landing_county;
    }
    return out;
}

/**
 * Strip PII fields and enrich analytics event properties with active campaign attribution.
 *
 * @param {Record<string, unknown>} [params={}]
 * @param {object} [attribution={}]
 * @returns {Record<string, string|number|boolean>}
 */
export function sanitizeGa4Params(params = {}, attribution = {}) {
    const out = {};
    const src = params && typeof params === 'object' ? params : {};
    const keys = Object.keys(src);

    for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        const lower = String(key).toLowerCase();
        if (PII_KEY_BLOCKLIST.has(lower) || lower === 'attribution') continue;
        const val = src[key];
        if (val === null || val === undefined) continue;
        if (typeof val === 'number') {
            if (Number.isFinite(val)) out[key] = val;
            continue;
        }
        if (typeof val === 'boolean') {
            out[key] = val;
            continue;
        }
        const cleaned = key === 'page' || key === 'destination' || key === 'landing_path'
            ? (String(val).startsWith('/') ? normalizePath(String(val)) : sanitizeAttributionValue(val, 128))
            : sanitizeAttributionValue(val, 128);
        if (cleaned) out[key] = cleaned;
    }

    const cleanAttr = unwrapCurrentAttribution(attribution);
    for (let i = 0; i < CAMPAIGN_SHARE_KEYS.length; i++) {
        const key = CAMPAIGN_SHARE_KEYS[i];
        if (!out[key] && cleanAttr[key]) {
            out[key] = cleanAttr[key];
        }
    }

    return out;
}

/**
 * Normalize event names to GA4 lowercase `snake_case` (<= 40 chars).
 *
 * @param {string} rawName
 * @returns {string}
 */
export function normalizeGa4EventName(rawName) {
    let s = String(rawName || 'custom_event').trim();
    s = s
        .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
        .replace(/[^a-zA-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .toLowerCase();
    if (!s) s = 'custom_event';
    if (/^[0-9]/.test(s)) s = 'e_' + s;
    return s.slice(0, 40);
}

/**
 * Fire a Wix Marketing Integrations `CustomEvent` with normalized GA4 event name,
 * strict PII removal, and active session attribution attached.
 *
 * @param {{ trackEvent?: Function }|null} wixWindowObj
 * @param {string} eventName
 * @param {Record<string, unknown>} [params={}]
 * @param {{ getItem?: Function }|null} [storage=null]
 * @returns {boolean}
 */
export function trackGa4CustomEvent(wixWindowObj, eventName, params = {}, storage = null) {
    try {
        if (!wixWindowObj || typeof wixWindowObj.trackEvent !== 'function') return false;
        const attr = storage ? readStoredAttribution(storage) : {};
        const payload = sanitizeGa4Params(params, attr);
        payload.event = normalizeGa4EventName(eventName);
        wixWindowObj.trackEvent('CustomEvent', payload);
        return true;
    } catch (e) {
        return false;
    }
}
