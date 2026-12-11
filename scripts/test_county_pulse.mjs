/**
 * County Pulse client: slug normalization, live payload shapes, and
 * facility fallback. No network. The page wiring is checked from source.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import {
    COUNTY_PULSE_BASE_URL,
    COUNTY_PULSE_OPTIONAL_IDS,
    LEE_JAIL_ADDRESS_CLARIFIED,
    OFFICE_HOURS_LINE,
    clarifyLeeApiJailAddress,
    fetchCountyPulse,
    formatCountyPulse,
    mergePulseFacts,
    normalizeCountySlug,
    publicPulsePayload
} from '../src/public/countyPulse.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pageSrc = readFileSync(join(root, 'src/pages/Florida Counties (Item).ygoim.js'), 'utf8');
const ci = readFileSync(join(root, '.github/workflows/ci.yml'), 'utf8');

const RELEASE_WINDOW = 'typically 2 to 6 hours after the bond is posted at the jail, though heavy intake volume, shift changes, or holds can take longer';

const LEE_API = {
    success: true,
    unavailable: false,
    county: 'Lee',
    county_slug: 'lee',
    state: 'FL',
    updated_at: '2026-12-11T12:00:00Z',
    bookings_24h: null,
    bookings_7d: 10,
    counts_suppressed: true,
    bond_range: {
        median_bond: 5000,
        typical_min: 1000,
        typical_max: 6500,
        sample_at_least: 10
    },
    jail_name: 'Lee County Jail (Core Facility / Ortiz Facility)',
    jail_address: '2115 Dr. Martin Luther King Jr. Blvd., Fort Myers, FL 33901 (Core) / 2501 Ortiz Ave., Fort Myers, FL 33905 (Ortiz)',
    jail_phone: '(239) 477-1500',
    courthouse_name: 'Lee County Justice Center',
    courthouse_address: '1700 Monroe St., Fort Myers, FL 33901',
    first_appearance_schedule: 'Usually daily around 1:30 PM at the Lee County Justice Center (within 24 hours of arrest under Florida law)',
    typical_release_window: RELEASE_WINDOW,
    office_phone: '(239) 332-2245',
    available_24_7: true
};

const COLLIER_API = {
    success: true,
    unavailable: false,
    county: 'Collier',
    county_slug: 'collier',
    state: 'FL',
    bookings_24h: 0,
    bookings_7d: 0,
    counts_suppressed: false,
    bond_range: null,
    jail_name: 'Naples Jail Center',
    jail_address: '3347 Tamiami Trail E., Naples, FL 34112',
    jail_phone: '(239) 252-9300',
    courthouse_name: 'Collier County Courthouse',
    courthouse_address: '3315 Tamiami Trail E., Naples, FL 34112',
    first_appearance_schedule: 'First appearance is held within 24 hours of arrest under Florida law',
    typical_release_window: RELEASE_WINDOW,
    office_phone: '(239) 332-2245',
    available_24_7: true
};

const MIAMI_API = {
    success: true,
    unavailable: false,
    county: 'Miami-Dade',
    county_slug: 'miami-dade',
    state: 'FL',
    bookings_24h: 360,
    bookings_7d: 360,
    counts_suppressed: false,
    bond_range: null,
    jail_name: 'Turner Guilford Knight Correctional Center',
    jail_address: '7000 NW 41st St., Miami, FL 33166',
    jail_phone: '(305) 470-7200',
    courthouse_name: 'Richard E. Gerstein Justice Building',
    courthouse_address: '1351 NW 12th St., Miami, FL 33125',
    first_appearance_schedule: 'First appearance hearings are held within 24 hours of arrest pursuant to Rule 3.131.',
    typical_release_window: RELEASE_WINDOW,
    office_phone: '(239) 332-2245',
    available_24_7: true
};

const LEE_VERIFIED = {
    jailName: 'Lee County Jail',
    jailAddress: 'Downtown: 2115 Dr. Martin Luther King Jr. Blvd., Fort Myers, FL 33901. Ortiz / Core: 2501 Ortiz Ave., Fort Myers, FL 33905.',
    jailPhone: '(239) 477-1500',
    courthouseName: 'Lee County Justice Center',
    courthouseAddress: '1700 Monroe St., Fort Myers, FL 33901',
    firstAppearance: 'Monday through Friday at 9:30 AM; Weekends and Holidays at 9:00 AM in Courtroom 2A / Video Courtroom.'
};

function renderedBlob(view) {
    return [
        view.renderedText,
        view.summary,
        view.jail && view.jail.text,
        view.courthouse && view.courthouse.text,
        view.firstAppearance && view.firstAppearance.text,
        view.bookings24h && view.bookings24h.text,
        view.bookings7d && view.bookings7d.text,
        view.bondRange && view.bondRange.text,
        JSON.stringify(view.facts || [])
    ].join('\n');
}

function assertNoReleaseWindow(view) {
    const blob = renderedBlob(view);
    assert.equal(blob.includes('typical_release_window'), false);
    assert.equal(blob.includes('2 to 6'), false);
    assert.equal(blob.includes(RELEASE_WINDOW), false);
    assert.equal(JSON.stringify(view).includes('typical_release_window'), false);
    assert.equal(JSON.stringify(view).includes('2 to 6 hours'), false);
}

function assertNoBannedClaims(view) {
    const blob = JSON.stringify(view);
    assert.equal(blob.includes('239-955-0301'), false);
    assert.equal(blob.includes('2399550301'), false);
    assert.equal(blob.includes('P139768'), false);
    assert.equal(blob.includes('Palmetto Surety'), false);
    assert.equal(/\bOSI\b/.test(blob), false);
    assert.equal(blob.includes('3.131'), false);
}

test('normalizeCountySlug maps names, saint abbreviations, and parent counties', () => {
    assert.equal(normalizeCountySlug('Lee County'), 'lee');
    assert.equal(normalizeCountySlug('  LEE  '), 'lee');
    assert.equal(normalizeCountySlug('lee'), 'lee');
    assert.equal(normalizeCountySlug('lee-county'), 'lee');
    assert.equal(normalizeCountySlug('Miami-Dade County'), 'miami-dade');
    assert.equal(normalizeCountySlug('miami-dade'), 'miami-dade');
    assert.equal(normalizeCountySlug('St. Lucie'), 'st-lucie');
    assert.equal(normalizeCountySlug('St. Lucie County'), 'st-lucie');
    assert.equal(normalizeCountySlug('st-lucie'), 'st-lucie');
    assert.equal(normalizeCountySlug('St. Johns County'), 'st-johns');
    assert.equal(normalizeCountySlug('DeSoto County'), 'desoto');
    assert.equal(normalizeCountySlug('Indian River County'), 'indian-river');
    assert.equal(normalizeCountySlug('Cape Coral Bail Bonds (Lee County)'), 'lee');
    assert.equal(normalizeCountySlug('Lee County Jail'), 'lee');
    assert.equal(normalizeCountySlug('/florida-bail-bonds/st-johns'), 'st-johns');
    assert.equal(normalizeCountySlug('https://www.shamrockbailbonds.biz/florida-bail-bonds/miami-dade'), 'miami-dade');
    assert.equal(normalizeCountySlug(''), '');
    assert.equal(normalizeCountySlug(null), '');
    assert.equal(normalizeCountySlug(undefined), '');
});

test('public payload drops typical_release_window', () => {
    const copy = publicPulsePayload(LEE_API);
    assert.equal(Object.prototype.hasOwnProperty.call(copy, 'typical_release_window'), false);
    assert.equal(JSON.stringify(copy).includes('2 to 6'), false);
    assert.equal(copy.bookings_7d, 10);
    assert.equal(copy.counts_suppressed, true);
});

test('Lee response shows the 7-day count and bond range, hides the null 24-hour count, and keeps verified facilities', () => {
    const view = formatCountyPulse(LEE_API, LEE_VERIFIED, { status: 'ok', countyLabel: 'Lee County', slug: 'lee' });
    assert.equal(view.status, 'ok');
    assert.equal(view.bookings24h.visible, false);
    assert.equal(view.bookings24h.text, '');
    assert.equal(view.bookings24h.value, null);
    assert.equal(view.bookings7d.visible, true);
    assert.equal(view.bookings7d.value, 10);
    assert.match(view.bookings7d.text, /Bookings in the past 7 days: 10/);
    assert.equal(view.bondRange.visible, true);
    assert.match(view.bondRange.text, /\$5,000/);
    assert.match(view.bondRange.text, /\$1,000/);
    assert.match(view.bondRange.text, /\$6,500/);
    assert.equal(view.jail.address, LEE_VERIFIED.jailAddress);
    assert.equal(view.jail.name, 'Lee County Jail');
    assert.equal(view.jail.source, 'verified');
    assert.equal(/\(Core\)/.test(view.jail.address), false);
    assert.equal(view.jail.address.includes('2115 Dr. Martin Luther King Jr. Blvd.'), true);
    assert.equal(view.courthouse.text, 'Lee County Justice Center, 1700 Monroe St., Fort Myers, FL 33901');
    assert.match(view.firstAppearance.text, /9:30 AM/);
    assert.match(view.firstAppearance.text, /3\.130/);
    assert.equal(view.firstAppearance.text.includes('1:30'), false);
    assert.equal(view.firstAppearance.source, 'verified');
    assert.equal(view.jail.phone, '(239) 477-1500');
    assert.equal(renderedBlob(view).includes('null'), false);
    assert.equal(renderedBlob(view).includes('332-2245'), false);
    assert.equal(view.summary.includes('Bookings in the past 24 hours'), false);
    assertNoReleaseWindow(view);
    assertNoBannedClaims(view);

    const cms = [
        { _id: 'qf-jail', question: 'Where are people booked?', answer: 'Lee County Jail, 2115 Dr. Martin Luther King Jr. Blvd., Fort Myers, FL 33901' },
        { _id: 'qf-phone', question: 'Jail phone', answer: '(239) 477-1500 (official county line, not Shamrock)' },
        { _id: 'qf-court', question: 'Court', answer: 'Lee County Justice Center, 1700 Monroe St., Fort Myers, FL 33901' },
        { _id: 'qf-premium', question: 'Bail bond premium', answer: '10% of the bond amount, set by Florida law, with a $100 minimum per charge' }
    ];
    const merged = mergePulseFacts(cms, view);
    assert.equal(merged.find((row) => row._id === 'qf-jail').answer.includes('(Core)'), false);
    assert.equal(merged.find((row) => row._id === 'qf-jail').answer.includes('2115 Dr. Martin Luther King Jr. Blvd.'), true);
    assert.equal(merged.some((row) => row._id === 'qf-pulse-jail'), false);
    assert.equal(merged.some((row) => row._id === 'qf-pulse-24h'), false);
    assert.equal(merged.find((row) => row._id === 'qf-pulse-7d').answer, '10');
    assert.match(merged.find((row) => row._id === 'qf-pulse-bond').answer, /\$5,000/);
    assert.match(merged.find((row) => row._id === 'qf-pulse-fa').answer, /9:30 AM/);
    assert.equal(merged[merged.length - 1]._id, 'qf-premium');
    assert.equal(JSON.stringify(merged).includes('2 to 6'), false);
    assert.equal(JSON.stringify(merged).includes('332-2245'), false);
    assert.equal(JSON.stringify(merged).includes('null'), false);
});

test('a CMS name-only jail or courthouse row gains the API address and keeps the verified name', () => {
    const view = formatCountyPulse(COLLIER_API, {
        jailName: 'Naples Jail Center',
        jailAddress: '',
        courthouseName: 'Collier County Courthouse',
        courthouseAddress: ''
    }, { status: 'ok', countyLabel: 'Collier County' });
    assert.equal(view.jail.nameSource, 'verified');
    assert.equal(view.jail.addressSource, 'pulse');
    assert.equal(view.jail.address, '3347 Tamiami Trail E., Naples, FL 34112');
    assert.equal(view.courthouse.nameSource, 'verified');
    assert.equal(view.courthouse.addressSource, 'pulse');

    const cms = [
        { _id: 'qf-jail', question: 'Where are people booked?', answer: 'Naples Jail Center' },
        { _id: 'qf-court', question: 'Court', answer: 'Collier County Courthouse · 20th Judicial Circuit' },
        { _id: 'qf-premium', question: 'Bail bond premium', answer: '10% of the bond amount, set by Florida law, with a $100 minimum per charge' }
    ];
    const merged = mergePulseFacts(cms, view);
    assert.equal(cms[0].answer, 'Naples Jail Center');
    const jail = merged.find((row) => row._id === 'qf-jail');
    const court = merged.find((row) => row._id === 'qf-court');
    assert.equal(jail.answer, 'Naples Jail Center, 3347 Tamiami Trail E., Naples, FL 34112');
    assert.equal(court.answer, 'Collier County Courthouse, 3315 Tamiami Trail E., Naples, FL 34112 · 20th Judicial Circuit');
    assert.equal(merged.some((row) => row._id === 'qf-pulse-jail'), false);
    assert.equal(merged.some((row) => row._id === 'qf-pulse-court'), false);
    assert.equal(merged.find((row) => row._id === 'qf-pulse-phone').answer.includes('(239) 252-9300'), true);
    assert.equal(merged[merged.length - 1]._id, 'qf-premium');

    const leeNameOnly = formatCountyPulse(LEE_API, {
        jailName: 'Lee County Jail',
        jailAddress: '',
        courthouseName: 'Lee County Justice Center',
        courthouseAddress: '1700 Monroe St., Fort Myers, FL 33901'
    }, { status: 'ok', countyLabel: 'Lee County' });
    const leeMerged = mergePulseFacts([
        { _id: 'qf-jail', question: 'Where are people booked?', answer: 'Lee County Jail' },
        { _id: 'qf-court', question: 'Court', answer: 'Lee County Justice Center, 1700 Monroe St., Fort Myers, FL 33901' }
    ], leeNameOnly);
    const leeJail = leeMerged.find((row) => row._id === 'qf-jail');
    const leeCourt = leeMerged.find((row) => row._id === 'qf-court');
    assert.equal(leeJail.answer.indexOf('Lee County Jail'), 0);
    assert.match(leeJail.answer, /Downtown Jail: 2115 Dr\. Martin Luther King Jr\. Blvd\./);
    assert.equal(/Martin Luther King[^.]{0,80}\(Core\)/.test(leeJail.answer), false);
    assert.equal(leeCourt.answer, 'Lee County Justice Center, 1700 Monroe St., Fort Myers, FL 33901');
    assert.equal(leeCourt.answer.includes('Ortiz'), false);
});

test('Lee API address is clarified only when verified copy is missing', () => {
    const view = formatCountyPulse(LEE_API, {}, { status: 'ok', countyLabel: 'Lee County' });
    assert.equal(view.jail.address, LEE_JAIL_ADDRESS_CLARIFIED);
    assert.equal(view.jail.source, 'pulse');
    assert.equal(/Martin Luther King[^.]{0,80}\(Core\)/.test(view.jail.address), false);
    assert.match(view.jail.address, /Downtown Jail: 2115 Dr\. Martin Luther King Jr\. Blvd\./);
    assert.match(view.jail.address, /Ortiz \/ Core Facility: 2501 Ortiz Ave\./);
    assert.match(view.firstAppearance.text, /1:30 PM/);
    assert.match(view.firstAppearance.text, /3\.130/);
    assert.equal(view.firstAppearance.source, 'pulse');
    assert.equal(view.jail.phone, '(239) 477-1500');
    assert.match(view.jail.text, /official county line, not Shamrock/);
    assert.equal(view.summary.includes('332-2245'), false);
    assertNoReleaseWindow(view);
    assert.equal(clarifyLeeApiJailAddress('3347 Tamiami Trail E., Naples, FL 34112'), '3347 Tamiami Trail E., Naples, FL 34112');
});

test('Collier zeros and a null bond range stay hidden while jail, court, and first appearance stay visible', () => {
    const view = formatCountyPulse(COLLIER_API, {}, { status: 'ok', countyLabel: 'Collier County' });
    assert.equal(view.bookings24h.visible, false);
    assert.equal(view.bookings7d.visible, false);
    assert.equal(view.bondRange.visible, false);
    assert.equal(view.bookings24h.text, '');
    assert.equal(view.bookings7d.text, '');
    assert.equal(view.summary.includes('Bookings in the past'), false);
    assert.equal(renderedBlob(view).includes('null'), false);
    assert.equal(/\b0\b/.test(view.bookings24h.text + view.bookings7d.text + (view.bondRange.text || '')), false);
    assert.match(view.jail.text, /Naples Jail Center/);
    assert.match(view.jail.text, /3347 Tamiami Trail E\./);
    assert.match(view.courthouse.text, /Collier County Courthouse/);
    assert.match(view.firstAppearance.text, /First appearance/);
    assert.match(view.firstAppearance.text, /3\.130/);
    assert.equal(view.firstAppearance.visible, true);
    assert.equal(view.jail.visible, true);
    assert.equal(view.courthouse.visible, true);
    assertNoReleaseWindow(view);
    assert.equal(view.summary.includes('332-2245'), false);
});

test('Miami-Dade shows both positive counts and rewrites Rule 3.131 to 3.130', () => {
    const view = formatCountyPulse(MIAMI_API, {}, { status: 'ok', countyLabel: 'Miami-Dade County' });
    assert.equal(view.bookings24h.visible, true);
    assert.equal(view.bookings24h.value, 360);
    assert.equal(view.bookings7d.visible, true);
    assert.equal(view.bookings7d.value, 360);
    assert.equal(view.bondRange.visible, false);
    assert.match(view.jail.text, /Turner Guilford Knight Correctional Center/);
    assert.match(view.courthouse.text, /Richard E\. Gerstein Justice Building/);
    assert.match(view.firstAppearance.text, /3\.130/);
    assert.equal(view.firstAppearance.text.includes('3.131'), false);
    assert.equal(renderedBlob(view).includes('null'), false);
    assertNoReleaseWindow(view);
    assertNoBannedClaims(view);
});

test('unavailable, missing counts, and non-positive counts never render as 0 or null', () => {
    const unavailable = formatCountyPulse({
        success: true,
        unavailable: true,
        bookings_24h: 5,
        bookings_7d: 9,
        counts_suppressed: true,
        bond_range: { median_bond: 1000, typical_min: 500, typical_max: 2000 },
        jail_name: 'Hendry County Jail',
        jail_address: '266 E Cowboy Way, LaBelle, FL 33935',
        jail_phone: '(863) 675-5261',
        courthouse_name: 'Hendry County Courthouse',
        courthouse_address: '25 E Hickpoochee Ave, LaBelle, FL 33935',
        first_appearance_schedule: 'First appearance is held within 24 hours of arrest.',
        typical_release_window: RELEASE_WINDOW,
        office_phone: '(239) 332-2245'
    }, {}, { countyLabel: 'Hendry County' });
    assert.equal(unavailable.status, 'unavailable');
    assert.equal(unavailable.bookings24h.visible, false);
    assert.equal(unavailable.bookings7d.visible, false);
    assert.equal(unavailable.bondRange.visible, false);
    assert.match(unavailable.jail.text, /Hendry County Jail/);
    assert.match(unavailable.courthouse.text, /Hendry County Courthouse/);
    assert.match(unavailable.firstAppearance.text, /3\.130/);
    assertNoReleaseWindow(unavailable);

    const blanks = formatCountyPulse({
        success: true,
        unavailable: false,
        bookings_24h: undefined,
        bookings_7d: -3,
        counts_suppressed: true,
        bond_range: { median_bond: 0, typical_min: 0, typical_max: null },
        jail_name: 'Glades County Jail',
        jail_address: 'Moore Haven, FL',
        courthouse_name: 'Glades County Courthouse'
    }, {}, { status: 'ok' });
    assert.equal(blanks.bookings24h.visible, false);
    assert.equal(blanks.bookings7d.visible, false);
    assert.equal(blanks.bondRange.visible, false);
    assert.equal(renderedBlob(blanks).includes('null'), false);
    assert.equal(renderedBlob(blanks).includes('undefined'), false);
    assert.match(blanks.jail.text, /Glades County Jail/);
    assert.match(blanks.firstAppearance.text, /3\.130/);
});

test('verified facilities still render when the API is missing, and a blocked jail phone is dropped', () => {
    const verified = {
        jailName: 'Charlotte County Jail',
        jailAddress: '26601 Airport Road, Punta Gorda, FL 33982',
        jailPhone: '(941) 833-6300',
        courthouseName: 'Charlotte County Justice Center',
        courthouseAddress: '350 E Marion Ave, Punta Gorda, FL 33950',
        firstAppearance: 'First appearance is held within 24 hours of arrest under Rule 3.131.'
    };
    const missed = formatCountyPulse(null, verified, { status: 'unknown_county', countyLabel: 'Charlotte County' });
    assert.match(missed.jail.text, /Charlotte County Jail/);
    assert.match(missed.jail.text, /26601 Airport Road/);
    assert.match(missed.courthouse.text, /Charlotte County Justice Center/);
    assert.match(missed.firstAppearance.text, /3\.130/);
    assert.equal(missed.firstAppearance.text.includes('3.131'), false);
    assert.equal(missed.bookings24h.visible, false);
    assert.equal(missed.bondRange.visible, false);
    assertNoReleaseWindow(missed);

    const officeAsJail = formatCountyPulse({
        success: true,
        jail_name: 'Some County Jail',
        jail_address: '1 Main St, Fort Myers, FL 33901',
        jail_phone: '(239) 332-2245',
        courthouse_name: 'Palmetto Surety Court',
        courthouse_address: 'P139768',
        first_appearance_schedule: 'Call 239-955-0301 for instant release. We guarantee the best free bail.',
        typical_release_window: RELEASE_WINDOW,
        office_phone: '(239) 332-2245'
    }, {}, { status: 'ok', countyLabel: 'Lee County' });
    assert.equal(officeAsJail.jail.phone, '');
    assert.equal(officeAsJail.jail.text.includes('332-2245'), false);
    assert.equal(officeAsJail.jail.text.includes('dispatch'), false);
    assert.equal(officeAsJail.courthouse.visible, false);
    assert.match(officeAsJail.firstAppearance.text, /3\.130/);
    assert.equal(officeAsJail.firstAppearance.text.includes('instant'), false);
    assert.equal(officeAsJail.firstAppearance.text.includes('guarantee'), false);
    assert.equal(officeAsJail.firstAppearance.text.includes('955'), false);
    assert.match(officeAsJail.jail.text, /Some County Jail/);
    assert.match(officeAsJail.office.text, new RegExp(OFFICE_HOURS_LINE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.equal(/jail|dispatch/i.test(officeAsJail.office.text), false);
    assertNoReleaseWindow(officeAsJail);
    assertNoBannedClaims(officeAsJail);
});

test('empty verified copy with a failed fetch still states the first appearance rule', () => {
    const view = formatCountyPulse(null, {}, { status: 'network_error', countyLabel: 'Collier County' });
    assert.equal(view.jail.visible, false);
    assert.equal(view.courthouse.visible, false);
    assert.equal(view.bookings24h.visible, false);
    assert.match(view.firstAppearance.text, /Collier County/);
    assert.match(view.firstAppearance.text, /Fla\. R\. Crim\. P\. 3\.130/);
    assert.equal(view.firstAppearance.source, 'statute');
    assertNoReleaseWindow(view);
});

function jsonResponse(status, body) {
    return {
        ok: status >= 200 && status < 300,
        status: status,
        json: async () => body
    };
}

test('fetchCountyPulse talks to the public endpoint and degrades on 404, HTTP errors, bad JSON, network errors, and timeout', async () => {
    const calls = [];
    const lee = await fetchCountyPulse('Lee County', {
        fetch: async (url, init) => {
            calls.push({ url, init });
            return jsonResponse(200, LEE_API);
        }
    });
    assert.equal(lee.ok, true);
    assert.equal(lee.status, 'ok');
    assert.equal(lee.slug, 'lee');
    assert.equal(calls[0].url, COUNTY_PULSE_BASE_URL + 'lee');
    assert.equal(calls[0].init.method, 'GET');
    assert.equal(lee.payload.bookings_7d, 10);
    assert.equal(Object.prototype.hasOwnProperty.call(lee.payload, 'typical_release_window'), false);

    const miami = await fetchCountyPulse('Miami-Dade County', {
        fetch: async (url) => {
            assert.equal(url, COUNTY_PULSE_BASE_URL + 'miami-dade');
            return jsonResponse(200, MIAMI_API);
        }
    });
    assert.equal(miami.ok, true);
    assert.equal(miami.payload.bookings_24h, 360);

    const stLucie = await fetchCountyPulse('St. Lucie', {
        fetch: async (url) => {
            assert.equal(url, COUNTY_PULSE_BASE_URL + 'st-lucie');
            return jsonResponse(404, { success: false, error: 'unknown_county' });
        }
    });
    assert.equal(stLucie.ok, false);
    assert.equal(stLucie.status, 'unknown_county');
    assert.equal(stLucie.payload, null);

    const unknownBody = await fetchCountyPulse('nonexistent-county', {
        fetch: async () => jsonResponse(200, { success: false, error: 'unknown_county' })
    });
    assert.equal(unknownBody.status, 'unknown_county');

    const unavailable = await fetchCountyPulse('collier', {
        fetch: async () => jsonResponse(200, Object.assign({}, COLLIER_API, { unavailable: true, bookings_24h: 4 }))
    });
    assert.equal(unavailable.ok, false);
    assert.equal(unavailable.status, 'unavailable');
    assert.equal(unavailable.payload.jail_name, 'Naples Jail Center');
    assert.equal(Object.prototype.hasOwnProperty.call(unavailable.payload, 'typical_release_window'), false);

    const httpError = await fetchCountyPulse('lee', {
        fetch: async () => jsonResponse(500, { success: false })
    });
    assert.equal(httpError.status, 'http_error');
    assert.equal(httpError.payload, null);

    const malformed = await fetchCountyPulse('lee', {
        fetch: async () => ({
            ok: true,
            status: 200,
            json: async () => { throw new Error('bad json'); }
        })
    });
    assert.equal(malformed.status, 'malformed');

    const notJson = await fetchCountyPulse('lee', {
        fetch: async () => jsonResponse(200, 'nope')
    });
    assert.equal(notJson.status, 'malformed');

    const network = await fetchCountyPulse('lee', {
        fetch: async () => { throw new TypeError('Failed to fetch'); }
    });
    assert.equal(network.status, 'network_error');
    assert.equal(network.ok, false);

    let fetches = 0;
    const empty = await fetchCountyPulse('   ', {
        fetch: async () => { fetches += 1; return jsonResponse(200, LEE_API); }
    });
    assert.equal(empty.status, 'empty');
    assert.equal(fetches, 0);

    const timed = await fetchCountyPulse('lee', {
        timeoutMs: 30,
        fetch: (url, init) => new Promise((resolve, reject) => {
            const signal = init && init.signal;
            if (signal) {
                signal.addEventListener('abort', () => {
                    const err = new Error('aborted');
                    err.name = 'AbortError';
                    reject(err);
                });
            }
        })
    });
    assert.equal(timed.status, 'timeout');
    assert.equal(timed.ok, false);
    assert.equal(timed.payload, null);
});

test('the county page wires pulse into the existing quick facts and guards optional slots', () => {
    assert.match(pageSrc, /from 'public\/countyPulse'/);
    assert.match(pageSrc, /fetchCountyPulse\(/);
    assert.match(pageSrc, /formatCountyPulse\(/);
    assert.match(pageSrc, /mergePulseFacts\(/);
    assert.match(pageSrc, /COUNTY_PULSE_OPTIONAL_IDS/);
    assert.match(pageSrc, /safeSelect\(\$wFn, selector\)/);
    assert.match(pageSrc, /safeSelect\(\$wFn, '#leeAnswersRepeater'\)/);
    assert.match(pageSrc, /safeSelect\(\$item, '#leeAnswerQuestion'\)/);
    assert.match(pageSrc, /safeSelect\(\$item, '#leeAnswerText'\)/);
    assert.match(pageSrc, /safeSelect\(\$wFn, '#leeAnswersSection'\)/);
    assert.match(pageSrc, /safeSelect\(\$wFn, '#text67'\)/);
    assert.match(pageSrc, /safeSelect\(\$wFn, '#countyAboutText'\)/);
    assert.match(pageSrc, /safeSelect\(\$wFn, '#callJailFacilityBtn'\)/);
    assert.match(pageSrc, /#smsBondsmanBtn/);
    assert.match(pageSrc, /#countyFaqRepeater/);
    assert.equal(pageSrc.includes('typical_release_window'), false);

    assert.deepEqual(COUNTY_PULSE_OPTIONAL_IDS, {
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
    });
    assert.match(ci, /node scripts\/test_county_pulse\.mjs/);
});

test('paintLocationSections keeps verified Lee facts and appends only the visible pulse rows', async () => {
    globalThis.$w = Object.assign(function () { return null; }, { onReady: function () {} });
    registerHooks({
        resolve(specifier, context, nextResolve) {
            if (specifier === 'public/countyPulse') {
                return { url: pathToFileURL(join(root, 'src/public/countyPulse.js')).href, shortCircuit: true };
            }
            const mocks = {
                'wix-data': 'export default {};',
                'wix-location-frontend': 'export default { path: [], to() {} };',
                'wix-seo-frontend': 'export default {};',
                'wix-window-frontend': 'export default {};',
                'wix-storage': 'export const session = { getItem() {}, setItem() {} };',
                'backend/county-generator': 'export function generateCountyPage(){ return Promise.resolve({ success: false }); }',
                'public/cityHeroHeadline': 'export function resolvePrimaryHeroH1(){ return ""; }',
                'public/floridaCountyDirectory': 'export function buildFloridaCountyDirectoryHtml(){ return ""; } export function buildLocalLinksHtml(){ return ""; } export const FLORIDA_CITY_PAGES = [];',
                'public/aaButtonFill': 'export function applyAaButtonFill(){ return 0; } export const AA_BUTTONS = {};',
                'public/sanitizeLandingCopy': 'export function softenLeeCountyPage(c){ return c; } export function applyLeeDowntownBooking(v){ return v || ""; }',
                'public/attribution': 'export function trackGa4CustomEvent(){ return false; }'
            };
            if (Object.prototype.hasOwnProperty.call(mocks, specifier)) {
                return { url: 'data:text/javascript,' + encodeURIComponent(mocks[specifier]), shortCircuit: true };
            }
            return nextResolve(specifier, context);
        }
    });

    const page = await import('../src/pages/Florida Counties (Item).ygoim.js');
    const item = {
        countySlug: 'lee',
        countyName: 'Lee',
        jailName: LEE_VERIFIED.jailName,
        jailAddress: 'Downtown Jail: 2115 Dr. Martin Luther King Jr. Blvd., Fort Myers, FL 33901',
        jailPhone: LEE_VERIFIED.jailPhone,
        courthouseName: LEE_VERIFIED.courthouseName,
        courthouseAddress: LEE_VERIFIED.courthouseAddress,
        firstAppearance: LEE_VERIFIED.firstAppearance
    };
    const slots = {};
    function slot(id) {
        if (!slots[id]) slots[id] = { id: id, text: '', collapsed: false, collapse() { this.collapsed = true; }, expand() { this.collapsed = false; }, show() {} };
        return slots[id];
    }
    const seen = [];
    const repeater = {
        id: 'leeAnswersRepeater',
        onItemReady() {},
        set data(rows) { seen.push(rows); this._rows = rows; },
        get data() { return this._rows || []; }
    };
    const dataset = {
        id: 'dynamicDataset',
        onReady(cb) { cb(); },
        getCurrentItem() { return item; }
    };
    const $wFn = (sel) => {
        if (sel === '#dynamicDataset') return dataset;
        if (sel === '#leeAnswersRepeater') return repeater;
        if (sel === '#leeAnswersSection') return slot('leeAnswersSection');
        if (sel === '#text67') return slot('text67');
        const optional = Object.keys(COUNTY_PULSE_OPTIONAL_IDS).map((key) => COUNTY_PULSE_OPTIONAL_IDS[key]);
        if (optional.indexOf(sel) !== -1) return slot(sel);
        return null;
    };

    await page.paintLocationSections($wFn, {}, { path: ['florida-bail-bonds', 'lee'] }, {
        fetch: async (url) => {
            assert.equal(url, COUNTY_PULSE_BASE_URL + 'lee');
            return {
                ok: true,
                status: 200,
                json: async () => LEE_API
            };
        }
    });

    const rows = repeater.data;
    const blob = JSON.stringify(rows);
    assert.equal(rows.find((row) => row._id === 'qf-jail').answer.includes('2115 Dr. Martin Luther King Jr. Blvd.'), true);
    assert.equal(rows.find((row) => row._id === 'qf-jail').answer.includes('(Core)'), false);
    assert.equal(rows.some((row) => row._id === 'qf-pulse-24h'), false);
    assert.equal(rows.find((row) => row._id === 'qf-pulse-7d').answer, '10');
    assert.match(rows.find((row) => row._id === 'qf-pulse-bond').answer, /\$5,000/);
    assert.match(rows.find((row) => row._id === 'qf-pulse-fa').answer, /9:30 AM/);
    assert.equal(rows.find((row) => row._id === 'qf-pulse-fa').answer.includes('1:30'), false);
    assert.equal(rows[rows.length - 1]._id, 'qf-premium');
    assert.equal(blob.includes('typical_release_window'), false);
    assert.equal(blob.includes('2 to 6'), false);
    assert.equal(blob.includes('332-2245'), false);
    assert.equal(blob.includes('null'), false);
    assert.equal(slots['#countyPulseBookings24h'].collapsed, true);
    assert.equal(slots['#countyPulseBookings7d'].collapsed, false);
    assert.match(slots['#countyPulseBookings7d'].text, /10/);
    assert.match(slots['#countyPulseBondRange'].text, /\$5,000/);
    assert.match(slots['#countyPulseFirstAppearance'].text, /9:30 AM/);
    assert.equal(slots['#countyPulseJail'].text.includes('(Core)'), false);
    assert.match(slots['#countyPulseOffice'].text, /Office walk-in hours/);
    assert.equal(/jail|dispatch/i.test(slots['#countyPulseOffice'].text), false);
    assert.equal(seen.length > 0, true);
});
