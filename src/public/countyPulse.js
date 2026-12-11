/**
 * County Pulse consumer for Florida county pages.
 *
 * Frontend-only GET against the public Shamrock Leads endpoint. The page
 * paints CMS jail, courthouse, and first-appearance copy first. This module
 * fills gaps and adds booking stats. It never throws to the page.
 *
 * typical_release_window is not read, copied, or formatted. Release-time
 * hour ranges are dropped. The office line (239) 332-2245 is never used as
 * a jail or dispatch number.
 *
 * Optional Studio slots (absent on the canvas today; each lookup is guarded):
 *   #countyPulseSection
 *   #countyPulseHeading
 *   #countyPulseText
 *   #countyPulseBookings24h
 *   #countyPulseBookings7d
 *   #countyPulseBondRange
 *   #countyPulseJail
 *   #countyPulseCourthouse
 *   #countyPulseFirstAppearance
 *   #countyPulseOffice
 */

export const COUNTY_PULSE_BASE_URL = 'https://leads.shamrockbailbonds.biz/api/public/county-pulse/';
export const COUNTY_PULSE_TIMEOUT_MS = 4000;

export const OFFICE_PHONE_DISPLAY = '(239) 332-2245';
export const OFFICE_HOURS_LINE = 'Office walk-in hours Mon\u2013Fri 9\u20135 \u00b7 Phones answered 24/7';
export const OFFICE_LINE = 'Shamrock Bail Bonds ' + OFFICE_PHONE_DISPLAY + '. ' + OFFICE_HOURS_LINE;

export const STATUTORY_FIRST_APPEARANCE =
    'First appearance hearings are held within 24 hours of arrest pursuant to Fla. R. Crim. P. 3.130.';

/** Downtown is MLK Blvd. Ortiz / Core is 2501 Ortiz Ave. The live API string swaps those labels. */
export const LEE_JAIL_ADDRESS_CLARIFIED =
    'Downtown Jail: 2115 Dr. Martin Luther King Jr. Blvd., Fort Myers, FL 33901. Ortiz / Core Facility: 2501 Ortiz Ave., Fort Myers, FL 33905.';

export const COUNTY_PULSE_OPTIONAL_IDS = {
    section: '#countyPulseSection',
    heading: '#countyPulseHeading',
    text: '#countyPulseText',
    bookings24h: '#countyPulseBookings24h',
    bookings7d: '#countyPulseBookings7d',
    bondRange: '#countyPulseBondRange',
    jail: '#countyPulseJail',
    courthouse: '#countyPulseCourthouse',
    firstAppearance: '#countyPulseFirstAppearance',
    office: '#countyPulseOffice'
};

const OFFICE_DIGITS = '2393322245';
const RETIRED_DIGITS = '2399550301';

const CLAIM_PATTERNS = [
    /\bfor\s+free\b/i,
    /\bfree\s+(?:consultation|quote|quotes|bail|bond|bonds|service|services|paperwork|help|advice|estimate|call)\b/i,
    /\b100%\s*free\b/i,
    /\b(?:the\s+)?best\s+(?:bail|bond|bonds|bondsman|bondsmen|rates?|prices?|service|company|agency|agent|agents|choice)\b/i,
    /\bguaranteed\b/i,
    /\bguarantee(?:s|d)?\s+(?:release|approval|you|your|fast|same|results|the lowest|the best)\b/i,
    /\binstant(?:ly)?\s+(?:bail|release|jail release|bond)\b/i,
    /\bimmediate(?:ly)?\s+release\b/i,
    /\breleased?\s+immediately\b/i,
    /\bfast[- ]track\b/i,
    /\bsame[- ]hour\b/i,
    /\d+\s*(?:-|–|to)\s*\d+\s*(?:hours?|hrs?|minutes?|mins?)\b/i,
    /typical_release_window/i,
    /239[\s().\-]*955[\s.\-]*0301/,
    /P139768/,
    /\bOSI\b/,
    /Palmetto\s+(?:Surety|Insurance|Casualty|Bail)/
];

function emptyFetch(status, slug) {
    return { ok: false, status: status, payload: null, slug: slug || '' };
}

/**
 * "Lee County" -> "lee", "Miami-Dade County" -> "miami-dade", "St. Lucie" -> "st-lucie".
 * A city or jail title with a parent county in parentheses uses that county.
 * @param {string} input
 * @returns {string}
 */
export function normalizeCountySlug(input) {
    let raw = String(input == null ? '' : input).trim();
    if (!raw) return '';

    const paren = raw.match(/\(([^()]*?)\s+County\)\s*$/i);
    if (paren && paren[1]) raw = paren[1].trim();

    const leadingJail = raw.match(/^(.+?)\s+County\b.+$/i);
    if (leadingJail && leadingJail[1] && /\b(jail|police|department|holding|detention|bail)\b/i.test(raw)) {
        raw = leadingJail[1].trim();
    }

    raw = raw.replace(/^https?:\/\/[^/\s]+/i, '');
    raw = raw.split('?')[0].split('#')[0];
    const parts = raw.split('/').filter(Boolean);
    if (parts.length) raw = parts[parts.length - 1];

    let slug = raw.toLowerCase();
    slug = slug.replace(/\./g, '');
    slug = slug.replace(/['’]/g, '');
    slug = slug.replace(/\s+county$/i, '');
    slug = slug.replace(/-county$/i, '');
    slug = slug.replace(/&/g, ' and ');
    slug = slug.replace(/[_\s]+/g, '-');
    slug = slug.replace(/[^a-z0-9-]/g, '');
    slug = slug.replace(/-+/g, '-').replace(/^-+|-+$/g, '');
    return slug;
}

function phoneDigits(value) {
    const digits = String(value || '').replace(/\D/g, '');
    if (digits.length === 11 && digits.charAt(0) === '1') return digits.slice(1);
    return digits;
}

function isBlockedJailPhone(value, also) {
    const digits = phoneDigits(value);
    if (!digits) return true;
    if (digits === OFFICE_DIGITS || digits === RETIRED_DIGITS) return true;
    if (also && phoneDigits(also) === digits && digits.length === 10) return true;
    return false;
}

function hasClaim(text) {
    for (let i = 0; i < CLAIM_PATTERNS.length; i++) {
        CLAIM_PATTERNS[i].lastIndex = 0;
        if (CLAIM_PATTERNS[i].test(text)) return true;
    }
    return false;
}

function squash(value) {
    return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
}

/** Verified CMS copy: fix a wrong rule number, drop banned phones, sureties, and release-time ranges. */
function cleanVerified(value) {
    let text = squash(value);
    if (!text) return '';
    text = text.replace(/\b3\.131\b/g, '3.130');
    if (hasClaim(text)) return '';
    return text;
}

/** API copy that fails the claim screen is omitted so verified copy or the statutory line can stand in. */
function cleanApi(value) {
    return cleanVerified(value);
}

function withFirstAppearanceRule(text) {
    let next = squash(text).replace(/\b3\.131\b/g, '3.130');
    if (!next) return '';
    if (next.indexOf('3.130') === -1) {
        next = next.replace(/[.\s]+$/, '');
        next += '. Pursuant to Fla. R. Crim. P. 3.130.';
    }
    return next;
}

function statutoryFirstAppearance(label) {
    const name = squash(label);
    const nice = /^[A-Za-z][A-Za-z.\- ']+ County$/.test(name) ? name : '';
    if (!nice) return STATUTORY_FIRST_APPEARANCE;
    return 'First appearance hearings for ' + nice + ' are held within 24 hours of arrest pursuant to Fla. R. Crim. P. 3.130.';
}

/**
 * The live Lee payload puts "(Core)" on the MLK Blvd Downtown address.
 * Downtown stays on Dr. Martin Luther King Jr. Blvd. Ortiz / Core stays on Ortiz Ave.
 * @param {string} address
 * @returns {string}
 */
export function clarifyLeeApiJailAddress(address) {
    const text = squash(address);
    if (!text) return '';
    const mixesCoreOntoMlk = /2115/i.test(text)
        && /martin luther king/i.test(text)
        && /\(core\)/i.test(text)
        && /2501/i.test(text)
        && /ortiz/i.test(text);
    if (!mixesCoreOntoMlk) return text;
    return LEE_JAIL_ADDRESS_CLARIFIED;
}

function positiveCount(value) {
    if (typeof value === 'boolean' || value == null) return null;
    if (typeof value === 'string' && !/^\d+$/.test(value.trim())) return null;
    const n = typeof value === 'number' ? value : Number(String(value).trim());
    if (!Number.isFinite(n) || !Number.isInteger(n) || n <= 0) return null;
    return n;
}

function positiveMoney(value) {
    if (typeof value === 'boolean' || value == null || value === '') return null;
    const n = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(n) || n <= 0) return null;
    return n;
}

function formatDollars(value) {
    const rounded = Math.round(value);
    const digits = String(rounded);
    return '$' + digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function countView(value, label) {
    const n = positiveCount(value);
    if (n === null) return { visible: false, value: null, text: '' };
    return { visible: true, value: n, text: label + ': ' + String(n) };
}

function hiddenCount() {
    return { visible: false, value: null, text: '' };
}

function bondRangeView(range) {
    const hidden = { visible: false, text: '', value: null };
    if (!range || typeof range !== 'object' || Array.isArray(range)) return hidden;
    const median = positiveMoney(range.median_bond);
    const min = positiveMoney(range.typical_min);
    const max = positiveMoney(range.typical_max);
    if (median === null && min === null && max === null) return hidden;
    const parts = [];
    if (median !== null) parts.push('Median bond ' + formatDollars(median) + '.');
    if (min !== null && max !== null && min <= max) {
        parts.push('Typical range ' + formatDollars(min) + ' to ' + formatDollars(max) + '.');
    } else if (min !== null && max === null) {
        parts.push('Typical minimum ' + formatDollars(min) + '.');
    } else if (max !== null && min === null) {
        parts.push('Typical maximum ' + formatDollars(max) + '.');
    }
    const sample = positiveCount(range.sample_at_least);
    if (sample !== null) parts.push('Based on at least ' + String(sample) + ' bonds.');
    const text = cleanApi(parts.join(' '));
    if (!text) return hidden;
    return {
        visible: true,
        text: text,
        value: { median: median, min: min, max: max, sample: sample }
    };
}

function pickText(verifiedValue, apiValue, transformApi) {
    const verified = cleanVerified(verifiedValue);
    if (verified) return { value: verified, source: 'verified' };
    let api = cleanApi(apiValue);
    if (api && typeof transformApi === 'function') api = cleanApi(transformApi(api));
    if (api) return { value: api, source: 'pulse' };
    return { value: '', source: '' };
}

function joinPlace(name, address) {
    if (name && address) return name + ', ' + address;
    return name || address || '';
}

function jailPhoneAnswer(phone) {
    if (!phone) return '';
    if (/not Shamrock/i.test(phone)) return phone;
    return phone + ' (official county line, not Shamrock)';
}

/**
 * Copy only the fields the page is allowed to read.
 * typical_release_window is not among them.
 * @param {object|null} body
 * @returns {object|null}
 */
export function publicPulsePayload(body) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
    const range = body.bond_range && typeof body.bond_range === 'object' && !Array.isArray(body.bond_range)
        ? {
            median_bond: body.bond_range.median_bond,
            typical_min: body.bond_range.typical_min,
            typical_max: body.bond_range.typical_max,
            sample_at_least: body.bond_range.sample_at_least
        }
        : body.bond_range;
    return {
        success: body.success === true,
        unavailable: body.unavailable === true,
        error: typeof body.error === 'string' ? body.error : '',
        county: body.county,
        county_slug: body.county_slug,
        state: body.state,
        bookings_24h: body.bookings_24h,
        bookings_7d: body.bookings_7d,
        counts_suppressed: body.counts_suppressed === true,
        bond_range: range,
        jail_name: body.jail_name,
        jail_address: body.jail_address,
        jail_phone: body.jail_phone,
        courthouse_name: body.courthouse_name,
        courthouse_address: body.courthouse_address,
        first_appearance_schedule: body.first_appearance_schedule,
        office_phone: body.office_phone,
        available_24_7: body.available_24_7 === true
    };
}

function inferredStatus(data) {
    if (!data) return 'empty';
    if (data.success === false && data.error === 'unknown_county') return 'unknown_county';
    if (data.unavailable === true) return 'unavailable';
    if (data.success === true) return 'ok';
    if (!data.success && !data.error && data.jail_name == null && data.bookings_24h == null && data.bookings_7d == null) {
        return 'empty';
    }
    return 'malformed';
}

/**
 * CMS facility fields the county page already trusts.
 * Empty strings are treated as missing so the API can fill that one field.
 * @param {object} item
 */
export function verifiedFacilityFromCountyItem(item) {
    const it = item || {};
    return {
        jailName: it.jailName,
        jailAddress: it.jailAddress,
        jailPhone: it.jailPhone,
        courthouseName: it.courthouseName,
        courthouseAddress: it.courthouseAddress,
        firstAppearance: it.firstAppearance || it.first_appearance || it.firstAppearanceSchedule || it.firstAppearanceText || ''
    };
}

/**
 * Build the visible County Pulse model.
 * Positive booking counts and a valid bond range render only when the payload
 * is available. Null, zero, and suppressed-empty counts render as nothing
 * (not the words "0" or "null"). Verified facility strings win over the API.
 * @param {object|null} payload
 * @param {object} [verified]
 * @param {{status?: string, slug?: string, countyLabel?: string}} [meta]
 */
export function formatCountyPulse(payload, verified, meta) {
    const data = publicPulsePayload(payload);
    const facility = verified || {};
    let status = meta && meta.status ? String(meta.status) : inferredStatus(data);
    if (data && data.unavailable === true) status = 'unavailable';
    if (data && data.success === false && data.error === 'unknown_county') status = 'unknown_county';
    const statsOk = status === 'ok' && !!(data && data.success === true && data.unavailable !== true);

    const bookings24h = statsOk ? countView(data.bookings_24h, 'Bookings in the past 24 hours') : hiddenCount();
    const bookings7d = statsOk ? countView(data.bookings_7d, 'Bookings in the past 7 days') : hiddenCount();
    const bondRange = statsOk ? bondRangeView(data.bond_range) : { visible: false, text: '', value: null };

    const jailName = pickText(facility.jailName, data && data.jail_name);
    const jailAddress = pickText(facility.jailAddress, data && data.jail_address, clarifyLeeApiJailAddress);
    const apiPhoneBlocked = isBlockedJailPhone(data && data.jail_phone, (data && data.office_phone) || OFFICE_PHONE_DISPLAY);
    const phonePick = pickText(facility.jailPhone, apiPhoneBlocked ? '' : data && data.jail_phone);
    const jailPhone = phonePick.value && !isBlockedJailPhone(phonePick.value, OFFICE_PHONE_DISPLAY)
        ? phonePick
        : { value: '', source: '' };

    const courtName = pickText(facility.courthouseName, data && data.courthouse_name);
    const courtAddress = pickText(facility.courthouseAddress, data && data.courthouse_address);

    const label = meta && meta.countyLabel ? meta.countyLabel : '';
    const verifiedFa = cleanVerified(facility.firstAppearance);
    const apiFa = cleanApi(data && data.first_appearance_schedule);
    let firstAppearanceText = '';
    let firstAppearanceSource = '';
    if (verifiedFa) {
        firstAppearanceText = withFirstAppearanceRule(verifiedFa);
        firstAppearanceSource = 'verified';
    } else if (apiFa) {
        firstAppearanceText = withFirstAppearanceRule(apiFa);
        firstAppearanceSource = 'pulse';
    } else {
        firstAppearanceText = statutoryFirstAppearance(label);
        firstAppearanceSource = 'statute';
    }

    const jailLine = joinPlace(jailName.value, jailAddress.value);
    const courtLine = joinPlace(courtName.value, courtAddress.value);
    const phoneLine = jailPhoneAnswer(jailPhone.value);

    const lines = [];
    if (jailLine) lines.push(jailLine);
    if (phoneLine) lines.push('Jail phone: ' + phoneLine);
    if (courtLine) lines.push(courtLine);
    if (firstAppearanceText) lines.push(firstAppearanceText);
    if (bookings24h.visible) lines.push(bookings24h.text);
    if (bookings7d.visible) lines.push(bookings7d.text);
    if (bondRange.visible) lines.push(bondRange.text);

    const facts = [];
    if (jailLine) {
        facts.push({
            _id: 'qf-pulse-jail',
            question: 'Where are people booked?',
            answer: jailLine,
            source: jailName.source || jailAddress.source || 'pulse'
        });
    }
    if (phoneLine) {
        facts.push({
            _id: 'qf-pulse-phone',
            question: 'Jail phone',
            answer: phoneLine,
            source: jailPhone.source || 'pulse'
        });
    }
    if (courtLine) {
        facts.push({
            _id: 'qf-pulse-court',
            question: 'Court',
            answer: courtLine,
            source: courtName.source || courtAddress.source || 'pulse'
        });
    }
    facts.push({
        _id: 'qf-pulse-fa',
        question: 'First appearance',
        answer: firstAppearanceText,
        source: firstAppearanceSource
    });
    if (bookings24h.visible) {
        facts.push({
            _id: 'qf-pulse-24h',
            question: 'Bookings in the past 24 hours',
            answer: String(bookings24h.value)
        });
    }
    if (bookings7d.visible) {
        facts.push({
            _id: 'qf-pulse-7d',
            question: 'Bookings in the past 7 days',
            answer: String(bookings7d.value)
        });
    }
    if (bondRange.visible) {
        facts.push({
            _id: 'qf-pulse-bond',
            question: 'Recent bond amounts',
            answer: bondRange.text
        });
    }

    const summary = lines.join('\n');
    const headingName = cleanVerified(label);
    return {
        status: status,
        slug: (meta && meta.slug) || (data && data.county_slug) || '',
        countsSuppressed: !!(data && data.counts_suppressed),
        heading: headingName ? headingName + ' booking snapshot' : 'Booking snapshot',
        summary: summary,
        renderedText: summary,
        lines: lines,
        facts: facts,
        bookings24h: bookings24h,
        bookings7d: bookings7d,
        bondRange: bondRange,
        jail: {
            visible: !!jailLine || !!phoneLine,
            name: jailName.value,
            nameSource: jailName.source,
            address: jailAddress.value,
            addressSource: jailAddress.source,
            phone: jailPhone.value,
            text: [jailLine, phoneLine].filter(Boolean).join('\n'),
            source: jailName.source || jailAddress.source || ''
        },
        courthouse: {
            visible: !!courtLine,
            name: courtName.value,
            nameSource: courtName.source,
            address: courtAddress.value,
            addressSource: courtAddress.source,
            text: courtLine,
            source: courtName.source || courtAddress.source || ''
        },
        firstAppearance: {
            visible: !!firstAppearanceText,
            text: firstAppearanceText,
            source: firstAppearanceSource
        },
        office: {
            visible: true,
            text: OFFICE_LINE,
            hours: OFFICE_HOURS_LINE,
            phone: OFFICE_PHONE_DISPLAY
        }
    };
}

/**
 * A CMS row that already has a name keeps that name. An API address is added
 * only when the row does not already contain it.
 * @param {string} answer
 * @param {string} name
 * @param {string} address
 * @returns {string}
 */
function enrichFacilityAnswer(answer, name, address) {
    const current = String(answer || '').trim();
    const addr = String(address || '').trim();
    if (!current || !addr || current.indexOf(addr) !== -1) return current;
    const verifiedName = String(name || '').trim();
    if (verifiedName && current.indexOf(verifiedName) === 0) {
        return verifiedName + ', ' + addr + current.slice(verifiedName.length);
    }
    return current + ', ' + addr;
}

/**
 * Keep CMS quick facts. Add pulse rows the page does not already show.
 * When a CMS jail or courthouse row has a name and no address, the API
 * address is written into that same row. A verified address is left as the
 * CMS row wrote it, so a worse API string cannot replace it.
 * Premium stays last.
 * @param {Array<object>} cmsFacts
 * @param {object} view
 * @returns {Array<object>}
 */
export function mergePulseFacts(cmsFacts, view) {
    const facts = Array.isArray(cmsFacts) ? cmsFacts.filter((row) => row && row.answer).map((row) => Object.assign({}, row)) : [];
    const pulseFacts = view && Array.isArray(view.facts) ? view.facts : [];
    const hasId = (id) => facts.some((row) => row._id === id);
    const mentions = (re) => facts.some((row) => re.test(String(row.question || '')) || re.test(String(row.answer || '')));

    function fillMissingAddress(matchId, questionRe, place) {
        if (!place || place.addressSource !== 'pulse' || !place.address) return;
        for (let i = 0; i < facts.length; i++) {
            const row = facts[i];
            const hit = row._id === matchId || questionRe.test(String(row.question || ''));
            if (!hit) continue;
            const next = enrichFacilityAnswer(row.answer, place.name, place.address);
            if (next !== row.answer) facts[i] = Object.assign({}, row, { answer: next });
            return;
        }
    }

    for (let i = 0; i < pulseFacts.length; i++) {
        const fact = pulseFacts[i];
        if (!fact || !fact.answer || !fact._id) continue;
        if (hasId(fact._id)) continue;
        if (fact._id === 'qf-pulse-jail' && (hasId('qf-jail') || mentions(/where are people booked/i))) {
            fillMissingAddress('qf-jail', /where are people booked/i, view && view.jail);
            continue;
        }
        if (fact._id === 'qf-pulse-phone' && (hasId('qf-phone') || mentions(/jail phone/i))) continue;
        if (fact._id === 'qf-pulse-court' && (hasId('qf-court') || mentions(/^court$/i))) {
            fillMissingAddress('qf-court', /^court$/i, view && view.courthouse);
            continue;
        }
        if (fact._id === 'qf-pulse-fa' && mentions(/first appearance/i)) continue;
        facts.push({
            _id: fact._id,
            question: fact.question,
            answer: fact.answer
        });
    }

    const premium = facts.filter((row) => row._id === 'qf-premium');
    const rest = facts.filter((row) => row._id !== 'qf-premium');
    return rest.concat(premium);
}

/**
 * GET /api/public/county-pulse/{slug}. Settles on timeout, HTTP errors, and bad JSON.
 * @param {string} input county name or slug
 * @param {{fetch?: Function, timeoutMs?: number}} [options]
 */
export async function fetchCountyPulse(input, options) {
    const opts = options || {};
    const slug = normalizeCountySlug(input);
    if (!slug) return emptyFetch('empty', '');

    const fetchImpl = typeof opts.fetch === 'function' ? opts.fetch : globalThis.fetch;
    if (typeof fetchImpl !== 'function') return emptyFetch('network_error', slug);

    const timeoutMs = Number.isFinite(opts.timeoutMs) && opts.timeoutMs > 0
        ? opts.timeoutMs
        : COUNTY_PULSE_TIMEOUT_MS;
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    let timedOut = false;

    try {
        const url = COUNTY_PULSE_BASE_URL + encodeURIComponent(slug);
        // Swallow a late abort so a timeout cannot surface as an unhandled rejection.
        const request = Promise.resolve().then(function () {
            return fetchImpl(url, {
                method: 'GET',
                headers: { Accept: 'application/json' },
                signal: controller ? controller.signal : undefined,
                credentials: 'omit'
            });
        }).then(
            function (res) { return res; },
            function (err) { return { requestError: err }; }
        );
        const timeout = new Promise((resolve) => {
            timer = setTimeout(() => {
                timedOut = true;
                try { if (controller) controller.abort(); } catch (e) { /* noop */ }
                resolve({ timedOut: true });
            }, timeoutMs);
        });
        const response = await Promise.race([request, timeout]);
        if (!response || response.timedOut || timedOut) return emptyFetch('timeout', slug);
        if (response.requestError) {
            const name = response.requestError.name || '';
            if (name === 'AbortError' || name === 'TimeoutError') return emptyFetch('timeout', slug);
            return emptyFetch('network_error', slug);
        }
        if (response.status === 404) return emptyFetch('unknown_county', slug);
        if (!response.ok) return emptyFetch('http_error', slug);

        let body;
        try {
            if (typeof response.json !== 'function') return emptyFetch('malformed', slug);
            body = await response.json();
        } catch (e) {
            if (timedOut) return emptyFetch('timeout', slug);
            return emptyFetch('malformed', slug);
        }
        const data = publicPulsePayload(body);
        if (!data) return emptyFetch('malformed', slug);
        if (data.success === false && data.error === 'unknown_county') return emptyFetch('unknown_county', slug);
        if (data.unavailable === true) {
            return { ok: false, status: 'unavailable', payload: data, slug: slug };
        }
        if (data.success !== true) return emptyFetch('malformed', slug);
        return { ok: true, status: 'ok', payload: data, slug: slug };
    } catch (err) {
        const name = err && err.name ? err.name : '';
        if (timedOut || name === 'AbortError' || name === 'TimeoutError') return emptyFetch('timeout', slug);
        return emptyFetch('network_error', slug);
    } finally {
        if (timer) clearTimeout(timer);
    }
}
