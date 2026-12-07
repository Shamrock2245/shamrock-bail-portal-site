# Shamrock Bail Bonds — Analytics, UTM Attribution & GA4 Tracking Plan

> **Last Updated:** 2026-12-07  
> **Scope:** `www.shamrockbailbonds.biz` (Wix Studio) → `paperwork.shamrockbailbonds.biz` (PIN / Paperwork App) → `leads.shamrockbailbonds.biz` (ShamrockLeads CRM / MongoDB `intake_queue`)

---

## 1. End-to-End Attribution Architecture

```
Ad / Organic / Referral Click (?utm_source=...&utm_medium=...&utm_campaign=...&gclid=...)
   │
   ▼  (Every page load via src/pages/masterPage.js)
1. Session Attribution Capture (`shamrock_attribution_v1` in wix-storage session)
   - Preserves `first_touch` (landing_path, landing_county, referrer_host, initial UTMs/click IDs)
   - Updates `last_touch` when new campaign/click params arrive
   - Merges into active `current` snapshot (backward-compatible `utm_source` key also kept)
   │
   ├──▶ 2. GA4 / Wix Marketing Integrations (`wixWindow.trackEvent('CustomEvent', { event, ... })`)
   │        - Fired via `trackGa4CustomEvent` (`src/public/attribution.js`) & `masterPage.js`
   │        - Strict PII exclusion (no names, phones, emails, SSNs, GPS lat/lng, booking numbers)
   │
   ├──▶ 3. Paperwork Launchpad Handoff (`buildPaperworkLaunchpadUrl` in `src/public/portal-config.js`)
   │        - Forwards allowlisted attribution params on non-`ht` launches to `paperwork.shamrockbailbonds.biz`
   │        - `pin_portal.py` UI persists into `sessionStorage.sl_portal_attribution`
   │        - Submitted via `/api/portal/send-pin` → `portal_pins.landing` → deferred `intake_queue.landing`
   │
   └──▶ 4. Website Intake Webhooks & CMS (`src/backend/leadsIntake.jsw`, `contact-api.jsw`, `bailSchoolInterest.jsw`)
            - Wizard forms POST sanitized `attribution` + top-level UTMs to `/api/webhooks/wix-intake`
            - Stored on `intake_queue.landing` in MongoDB & surfaced on live CRM `new_intake` events
```

### Hard Security & Architectural Boundaries
- **`src/pages/masterPage.js`**: Never imports from `public/*` or `backend/*` (Wix AMD strict-mode runtime invariant). Uses inline attribution logic synced with `src/public/attribution.js`.
- **Authenticated Token Handoffs (`launchPaperworkWithHandoff`)**: Signed `ht` URLs carry strictly `['case', 'ht', 'role']` (`scripts/test_portal_handoff.mjs`) and never leak session tokens or extra query params.
- **Zero PII in Analytics & Attribution**: Emails, SSNs (`###-##-####`), phone numbers, names, GPS coordinates (`lat`/`lng`), DOBs, and DL numbers are stripped by `sanitizeAttributionValue`, `sanitizeGa4Params`, `wix_wizard_adapter.extract_landing`, and `pin_portal._sanitize_portal_attribution`.

---

## 2. GA4 Event Taxonomy (Lowercase `snake_case`)

All custom events are emitted through `wixWindow.trackEvent('CustomEvent', payload)` where `payload.event` is the GA4 custom event name:

| Event Name | Trigger Location | Non-PII Parameters |
| --- | --- | --- |
| `page_view` | `masterPage.js` (`initAnalytics`) | `page`, `county` (if county route), `utm_*`, `gclid`/`fbclid`/`msclkid`, `referrer_host`, `landing_path`, `landing_county` |
| `contact_click` | `masterPage.js` (`studioLayer`) & page CTAs | `eventAction` (`call_english`, `call_spanish`, `sms_click`, `portal_login`, `start_online`), `eventLabel`, stored UTMs |
| `emergency_call_clicked` | `masterPage.js` mobile sticky CTA | `source`, stored UTMs |
| `payment_link_clicked` | `masterPage.js` footer / mobile menu | `location`, stored UTMs |
| `bail_school_registration_clicked` | `masterPage.js` nav / CTA | `location`, stored UTMs |
| `find_my_jail_routed` | `src/public/siteHeader.js` | `county`, stored UTMs *(GPS `lat`/`lng` intentionally excluded)* |
| `find_my_jail_fallback` | `src/public/siteHeader.js` | `reason`, stored UTMs |
| `footer_phone_click` / `footer_email_click` / `footer_nav_click` / `footer_county_click` / `newsletter_subscribe` | `src/public/siteFooter.js` | `destination` / `county` / `platform` / `source`, stored UTMs |
| `phone_impression` | `src/public/phone-injector.js` | `county`, `source`, `page`, stored UTMs *(no `phoneNumber`)* |
| `emergency_cta_view` / `emergency_cta_call_click` / `emergency_cta_start_click` / `emergency_cta_county_select` | `src/lightboxes/EmergencyCtaLightbox.js` | `page`, `county`, stored UTMs |
| `county_page_viewed` | `src/pages/Florida Counties (Item).ygoim.js` | `county`, stored UTMs |
| `jail_facility_call_clicked` | `src/pages/Florida Counties (Item).ygoim.js` | `county`, stored UTMs |
| `paperwork_launchpad_clicked` | `src/pages/Portal.ak0ws.js` | `role`, `county`, `source`, stored UTMs |
| `wizard_application_submitted` | `Indemnitor Portal` & `Defendant Portal` | `role`, stored UTMs |
| `bail_school_interest_submitted` | `src/pages/Bail School.i7eev.js` | `source`, stored UTMs |
| `home_interaction` / `contact_page_action` / `how_bail_works_interaction` / `bail_school_interaction` | Studio page interaction helpers | `eventAction`, `eventLabel`, stored UTMs |

---

## 3. Standard UTM Conventions

| Parameter | Allowed Examples | Usage |
| --- | --- | --- |
| `utm_source` | `google`, `meta`, `bing`, `telegram`, `qr_office`, `gbp` | Traffic source |
| `utm_medium` | `cpc`, `organic`, `social`, `referral`, `print`, `sms` | Marketing medium |
| `utm_campaign` | `lee_county_24_7`, `collier_dui`, `brand_exact`, `bail_school` | Campaign name (lowercase `snake_case`) |
| `utm_content` | `call_extension`, `spanish_ad`, `hero_cta` | Ad / creative variant |
| `utm_term` | `fort_myers_bail_bonds` | Paid search keyword |
| Click IDs | `gclid`, `fbclid`, `msclkid`, `wbraid`, `gbraid` | Ad platform auto-tagging |

---

## 4. Connected Wix Marketing Integrations & GA4 Setup (Verified Live)

Verified via Wix Marketing Tags API (`GET https://www.wixapis.com/marketing/v1/tags`) on `shamrockbailbonds.biz` (Wix Thunderbolt injects Marketing Integrations dynamically at client runtime rather than in raw SSR HTML):

| Provider | Tag ID | Domain | Status |
| --- | --- | --- | --- |
| **Google Analytics 4 (GA4)** | `G-2GR9NGRNRF` | `shamrockbailbonds.biz` | ✅ Enabled (`ipAnonymization: false`) |
| **Google Tag Manager (GTM)** | `GTM-M5HK4JZ` | `shamrockbailbonds.biz` | ✅ Enabled |
| **Meta / Facebook Pixel** | `878001080070717` | `shamrockbailbonds.biz` | ✅ Enabled |

### Verification & Governance Checklist
1. **Avoid duplicate GA4 pageview counting:** Confirm inside GTM container `GTM-M5HK4JZ` that no second Google Tag / GA4 configuration tag fires `G-2GR9NGRNRF` on Page View while native Wix GA4 is enabled.
2. **Custom Dimensions & Key Events (`G-2GR9NGRNRF`):** In **GA4 Admin → Data display → Custom definitions**, register event-scoped custom dimensions for `landing_county`, `utm_campaign`, `utm_source`, `eventAction`, and `role`, and mark `wizard_application_submitted`, `paperwork_launchpad_clicked`, `emergency_call_clicked`, and `contact_page_action` as **Key events** (conversions).
3. **Realtime / DebugView Smoke Test:** Open `https://www.shamrockbailbonds.biz/florida-bail-bonds/lee?utm_source=test&utm_medium=qa&utm_campaign=verify` and verify `page_view` and `county_page_viewed` appear in GA4 Realtime with `utm_source=test` and `landing_county=lee`.
