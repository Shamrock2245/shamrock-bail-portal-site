#!/usr/bin/env node
/**
 * Attribution pipeline, GA4 CustomEvent normalization, PII safety,
 * launchpad forwarding, and masterPage import-isolation contract tests.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    ATTRIBUTION_STORAGE_KEY,
    sanitizeAttributionValue,
    extractReferrerHost,
    extractCountyFromPath,
    extractAttributionFromQuery,
    mergeAttribution,
    readStoredAttribution,
    toLaunchpadAttributionParams,
    toLeadsWebhookAttribution,
    sanitizeGa4Params,
    normalizeGa4EventName,
    trackGa4CustomEvent
} from '../src/public/attribution.js';
import { buildPaperworkLaunchpadUrl, launchPaperworkWithHandoff } from '../src/public/portal-config.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

function memoryStorage(initial = {}) {
    const map = new Map(Object.entries(initial));
    return {
        getItem(k) { return map.has(k) ? map.get(k) : null; },
        setItem(k, v) { map.set(k, String(v)); }
    };
}

test('sanitizeAttributionValue blocks email, SSN, and phone numbers while preserving click IDs', () => {
    assert.equal(sanitizeAttributionValue('jane@example.com'), '');
    assert.equal(sanitizeAttributionValue('123-45-6789'), '');
    assert.equal(sanitizeAttributionValue('(239) 555-0199'), '');
    assert.equal(sanitizeAttributionValue('2395550199'), '');
    assert.equal(sanitizeAttributionValue('EAIaIQobChMI9999999999'), 'EAIaIQobChMI9999999999');
    assert.equal(sanitizeAttributionValue('google\n\r\t'), 'google');
});

test('extractReferrerHost strips query PII and first-party domains', () => {
    assert.equal(extractReferrerHost('https://www.google.com/search?q=john+doe+2395550101'), 'google.com');
    assert.equal(extractReferrerHost('https://www.shamrockbailbonds.biz/florida-bail-bonds/lee'), '');
    assert.equal(extractReferrerHost('https://paperwork.shamrockbailbonds.biz/?st=secret'), '');
    assert.equal(extractReferrerHost('not-a-url'), '');
});

test('extractCountyFromPath resolves county slug cleanly', () => {
    assert.equal(extractCountyFromPath('/florida-bail-bonds/lee'), 'lee');
    assert.equal(extractCountyFromPath('/florida-bail-bonds/miami-dade/'), 'miami-dade');
    assert.equal(extractCountyFromPath('/bail-bonds/fl/collier'), 'collier');
    assert.equal(extractCountyFromPath('/how-bail-works'), '');
});

test('mergeAttribution preserves first_touch and updates last_touch on new campaign params', () => {
    const first = mergeAttribution(null, {
        utm_source: 'google',
        utm_medium: 'cpc',
        utm_campaign: 'lee_24_7',
        gclid: 'GCLID_123456'
    }, {
        referrer: 'https://www.google.com/search?q=bail',
        path: '/florida-bail-bonds/lee',
        nowIso: '2026-12-07T10:00:00Z'
    });
    assert.equal(first.first_touch.landing_county, 'lee');
    assert.equal(first.first_touch.utm_source, 'google');
    assert.equal(first.current.gclid, 'GCLID_123456');

    // Internal navigation without UTMs keeps first_touch and last_touch intact.
    const nav = mergeAttribution(first, {}, {
        path: '/portal-landing',
        nowIso: '2026-12-07T10:01:00Z'
    });
    assert.equal(nav.first_touch.landing_path, '/florida-bail-bonds/lee');
    assert.equal(nav.current.utm_source, 'google');
    assert.equal(nav.current.landing_county, 'lee');

    // New campaign click updates last_touch while preserving original landing_county / first_touch.
    const retargeted = mergeAttribution(nav, {
        utm_source: 'facebook',
        utm_medium: 'paid_social',
        utm_campaign: 'retarget_bail',
        fbclid: 'FB_98765'
    }, {
        path: '/how-bail-works',
        nowIso: '2026-12-07T10:05:00Z'
    });
    assert.equal(retargeted.first_touch.utm_source, 'google');
    assert.equal(retargeted.last_touch.utm_source, 'facebook');
    assert.equal(retargeted.current.utm_source, 'facebook');
    assert.equal(retargeted.current.fbclid, 'FB_98765');
    assert.equal(retargeted.current.landing_county, 'lee');
});

test('readStoredAttribution parses structured key and falls back to legacy utm_source', () => {
    const legacy = readStoredAttribution(memoryStorage({ utm_source: 'bing' }));
    assert.deepEqual(legacy, { utm_source: 'bing' });

    const full = readStoredAttribution(memoryStorage({
        [ATTRIBUTION_STORAGE_KEY]: JSON.stringify({
            current: { utm_source: 'google', landing_county: 'collier', email: 'leak@example.com' }
        })
    }));
    assert.deepEqual(full, { utm_source: 'google', landing_county: 'collier' });
});

test('normalizeGa4EventName and sanitizeGa4Params enforce snake_case and strip PII', () => {
    assert.equal(normalizeGa4EventName('Footer_Phone_Click'), 'footer_phone_click');
    assert.equal(normalizeGa4EventName('Emergency_CTA_View'), 'emergency_cta_view');
    const calls = [];
    const mockWindow = { trackEvent: (type, payload) => calls.push({ type, payload }) };
    const storage = memoryStorage({
        [ATTRIBUTION_STORAGE_KEY]: JSON.stringify({
            current: { utm_source: 'google', utm_campaign: 'lee_bail', landing_county: 'lee' }
        })
    });
    const ok = trackGa4CustomEvent(mockWindow, 'Find_My_Jail_Routed', {
        county: 'lee',
        lat: 26.64,
        lng: -81.87,
        phoneNumber: '2395550101',
        email: 'user@example.com'
    }, storage);
    assert.equal(ok, true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].type, 'CustomEvent');
    assert.equal(calls[0].payload.event, 'find_my_jail_routed');
    assert.equal(calls[0].payload.county, 'lee');
    assert.equal(calls[0].payload.utm_source, 'google');
    assert.equal('lat' in calls[0].payload, false);
    assert.equal('lng' in calls[0].payload, false);
    assert.equal('phoneNumber' in calls[0].payload, false);
    assert.equal('email' in calls[0].payload, false);
});

test('toLeadsWebhookAttribution maps clean fields for shamrock-leads', () => {
    const out = toLeadsWebhookAttribution({
        utm_source: 'google',
        utm_medium: 'cpc',
        gclid: 'GCLID_999',
        landing_path: '/florida-bail-bonds/charlotte',
        landing_county: 'charlotte'
    });
    assert.deepEqual(out, {
        utm_source: 'google',
        utm_medium: 'cpc',
        gclid: 'GCLID_999',
        landing_path: '/florida-bail-bonds/charlotte',
        landing_county: 'charlotte',
        page: '/florida-bail-bonds/charlotte',
        county_hint: 'charlotte'
    });
});

test('buildPaperworkLaunchpadUrl forwards sanitized attribution when ht is absent and preserves handoff contract', () => {
    const url = new URL(buildPaperworkLaunchpadUrl({
        role: 'indemnitor',
        county: 'lee',
        source: 'wix-portal-landing',
        attribution: toLaunchpadAttributionParams({
            utm_source: 'google',
            utm_medium: 'cpc',
            utm_campaign: 'swfl_24_7',
            gclid: 'GCLID_ABC',
            landing_path: '/florida-bail-bonds/lee',
            landing_county: 'lee',
            email: 'bad@example.com'
        })
    }));
    assert.equal(url.searchParams.get('utm_source'), 'google');
    assert.equal(url.searchParams.get('utm_campaign'), 'swfl_24_7');
    assert.equal(url.searchParams.get('gclid'), 'GCLID_ABC');
    assert.equal(url.searchParams.get('landing_page'), '/florida-bail-bonds/lee');
    assert.equal(url.searchParams.get('landing_county'), 'lee');
    assert.equal(url.searchParams.get('email'), null);

    const handoffUrl = new URL(launchPaperworkWithHandoff({
        caseId: 'CASE-1',
        role: 'indemnitor',
        handoff: {
            ok: true,
            token: 'v1.eyJhdWQiOiJwYXBlcndvcmsifQ.c2lnbmF0dXJl',
            role: 'indemnitor',
            case_id: 'CASE-1'
        }
    }));
    assert.deepEqual([...handoffUrl.searchParams.keys()].sort(), ['case', 'ht', 'role']);
});

test('masterPage.js keeps zero public/backend imports and avoids duplicate studio initAnalytics', () => {
    const master = read('src/pages/masterPage.js');
    const codeOnly = master.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(codeOnly, /\bimport\b[\s\S]*?\bfrom\s+['"](?:public|backend)\//);
    assert.match(master, /shamrock_attribution_v1/);
    const initMatches = master.match(/function initAnalytics\s*\(/g) || [];
    assert.equal(initMatches.length, 1, 'masterPage.js must only define initAnalytics once');
});

test('public trackers use trackGa4CustomEvent and omit GPS lat/lng and phoneNumber', () => {
    const header = read('src/public/siteHeader.js');
    const footer = read('src/public/siteFooter.js');
    const phoneInj = read('src/public/phone-injector.js');
    const emergency = read('src/lightboxes/EmergencyCtaLightbox.js');

    for (const [name, src] of [
        ['siteHeader.js', header],
        ['siteFooter.js', footer],
        ['phone-injector.js', phoneInj],
        ['EmergencyCtaLightbox.js', emergency]
    ]) {
        assert.match(src, /trackGa4CustomEvent/, `${name} must use trackGa4CustomEvent`);
        assert.doesNotMatch(src, /wixWindow\.trackEvent\(/, `${name} must not call bare wixWindow.trackEvent directly`);
    }
    assert.doesNotMatch(header, /lat:\s*userLat/);
    assert.doesNotMatch(header, /lng:\s*userLng/);
    const phoneImpCall = phoneInj.slice(phoneInj.indexOf("trackGa4CustomEvent(wixWindow, 'phone_impression'"));
    assert.doesNotMatch(phoneImpCall, /phoneNumber/);
});

test('leadsIntake.jsw forwards attribution and top-level UTM keys', () => {
    const leads = read('src/backend/leadsIntake.jsw');
    assert.match(leads, /export function sanitizeAttribution/);
    assert.match(leads, /body\.attribution = attr/);
    assert.match(leads, /ATTRIBUTION_ALLOWLIST/);
});

test('contact CRM forward fails closed without putting secrets or CRM errors on the client', async () => {
    const { contactDeliveryResult, CONTACT_SAFE_ERROR, CONTACT_QUEUED_META } = await import('../src/backend/contactDelivery.js');
    const leads = read('src/backend/leadsIntake.jsw');
    const contactApi = read('src/backend/contact-api.jsw');
    const page = read('src/pages/Contact.rvjs8.js');

    assert.equal(contactDeliveryResult({ queued: false, crmOk: false, gasOk: false }).success, false);
    assert.equal(contactDeliveryResult({ queued: false, crmOk: false, gasOk: false }).error, CONTACT_SAFE_ERROR);
    assert.equal(contactDeliveryResult({ queued: true, crmOk: false, gasOk: false }).meta, CONTACT_QUEUED_META);
    assert.equal(contactDeliveryResult({ queued: false, crmOk: false, gasOk: true }).success, true);
    assert.equal(contactDeliveryResult({ queued: false, crmOk: true, gasOk: false, intakeId: 'IN-1' }).intakeId, 'IN-1');
    assert.doesNotMatch(CONTACT_SAFE_ERROR, /secret|webhook|HTTP|crm_unavailable/i);

    const forward = leads.slice(leads.indexOf('export async function submitContactToLeads'));
    assert.match(forward, /return \{ success: false, error: 'crm_unavailable' \}/);
    assert.doesNotMatch(forward, /error: \(data && data\.error\)/);
    assert.doesNotMatch(forward, /error: \(err && err\.message\)/);
    assert.match(forward, /redactSecret/);
    assert.match(contactApi, /contactDeliveryResult/);
    assert.doesNotMatch(contactApi, /crmResult\.error/);
    assert.doesNotMatch(contactApi, /gasResult\.error/);

    assert.doesNotMatch(page, /X-Wix-Webhook-Secret|LEADS_WEBHOOK_SECRET/);
    assert.doesNotMatch(page, /showError\(\(result/);
    assert.doesNotMatch(page, /res\?\.error|result\.error/);
    for (const rel of ['src/pages', 'src/public', 'src/lightboxes']) {
        const dir = path.join(root, rel);
        if (!fs.existsSync(dir)) continue;
        for (const name of fs.readdirSync(dir)) {
            if (!/\.(js|html)$/.test(name)) continue;
            const src = fs.readFileSync(path.join(dir, name), 'utf8');
            assert.doesNotMatch(src, /X-Wix-Webhook-Secret|LEADS_WEBHOOK_SECRET/, `${rel}/${name} exposes the CRM webhook secret`);
        }
    }
});
