/**
 * HOME.c1dmp.js - Shamrock Bail Bonds Home Page
 *
 * ============================================================
 * IMPORT RULES — READ BEFORE EDITING
 * ============================================================
 * ALLOWED:   import from 'wix-*'  (compile to $ns lookups, safe)
 * FORBIDDEN: import from 'backend/*'  (creates dynamic chunk → crash)
 * FORBIDDEN: import from 'public/*'   (creates dynamic chunk → crash)
 *
 * Root cause (confirmed 2026-03-10):
 * backend/* and public/* imports inject a webpack JSONP runtime
 * INSIDE the strict-mode inner function where `this` is undefined.
 * wix-* imports compile to $ns["wix-location"] etc. in the OUTER
 * AMD factory scope — no crash.
 *
 * ============================================================
 * ELEMENT IDs — Wix Studio Home, page id c1dmp
 * Layers panel 2026-11-02. Code adapts to these IDs.
 * Do not assume Studio will rename them.
 * ============================================================
 * On the page: #countyDropdown, #heroCallEnglish, #heroStartOnline,
 *   #startBondButton, #heroTitle, #heroSubtitle, #startPanelTitle,
 *   #panelCallBtn, #stickyMobileCTA, #featuredCountiesRepeater,
 *   #faqWidget1
 * Header (site-wide): #headerCallEnglish, #headerCallSpanish,
 *   #mobileCallSpanish, #headerTextLink
 * masterPage.js already binds #headerCallEnglish, #headerCallSpanish,
 *   and #headerTextLink. This page does not bind those three again.
 *   #mobileCallSpanish is not bound in masterPage.js.
 * Not on this page: testimonial repeater, calculator inputs, Telegram
 *   elements, HtmlComponent / embed. Those lookups stay guarded no-ops.
 * Studio SEO panel owns title, meta, canonical, and JSON-LD.
 * Classic comp- IDs (comp-mjiotw4a, comp-mjip0apd) are not on Studio.
 * ============================================================
 */

import wixLocation from 'wix-location';
import wixWindow from 'wix-window';
import { session } from 'wix-storage';
import wixLocationFrontend from 'wix-location-frontend';
import wixWindowFrontend from 'wix-window-frontend';
import { applyAaButtonFill, AA_BUTTONS } from 'public/aaButtonFill';

// ---------------------------------------------------------------------------
// Inline county data -- no backend call, no dynamic chunk
// ---------------------------------------------------------------------------
const FLORIDA_COUNTIES = [
    { name: 'Alachua', slug: 'alachua' },
    { name: 'Baker', slug: 'baker' },
    { name: 'Bay', slug: 'bay' },
    { name: 'Bradford', slug: 'bradford' },
    { name: 'Brevard', slug: 'brevard' },
    { name: 'Broward', slug: 'broward' },
    { name: 'Calhoun', slug: 'calhoun' },
    { name: 'Charlotte', slug: 'charlotte' },
    { name: 'Citrus', slug: 'citrus' },
    { name: 'Clay', slug: 'clay' },
    { name: 'Collier', slug: 'collier' },
    { name: 'Columbia', slug: 'columbia' },
    { name: 'DeSoto', slug: 'desoto' },
    { name: 'Dixie', slug: 'dixie' },
    { name: 'Duval', slug: 'duval' },
    { name: 'Escambia', slug: 'escambia' },
    { name: 'Flagler', slug: 'flagler' },
    { name: 'Franklin', slug: 'franklin' },
    { name: 'Gadsden', slug: 'gadsden' },
    { name: 'Gilchrist', slug: 'gilchrist' },
    { name: 'Glades', slug: 'glades' },
    { name: 'Gulf', slug: 'gulf' },
    { name: 'Hamilton', slug: 'hamilton' },
    { name: 'Hardee', slug: 'hardee' },
    { name: 'Hendry', slug: 'hendry' },
    { name: 'Hernando', slug: 'hernando' },
    { name: 'Highlands', slug: 'highlands' },
    { name: 'Hillsborough', slug: 'hillsborough' },
    { name: 'Holmes', slug: 'holmes' },
    { name: 'Indian River', slug: 'indian-river' },
    { name: 'Jackson', slug: 'jackson' },
    { name: 'Jefferson', slug: 'jefferson' },
    { name: 'Lafayette', slug: 'lafayette' },
    { name: 'Lake', slug: 'lake' },
    { name: 'Lee', slug: 'lee' },
    { name: 'Leon', slug: 'leon' },
    { name: 'Levy', slug: 'levy' },
    { name: 'Liberty', slug: 'liberty' },
    { name: 'Madison', slug: 'madison' },
    { name: 'Manatee', slug: 'manatee' },
    { name: 'Marion', slug: 'marion' },
    { name: 'Martin', slug: 'martin' },
    { name: 'Miami-Dade', slug: 'miami-dade' },
    { name: 'Monroe', slug: 'monroe' },
    { name: 'Nassau', slug: 'nassau' },
    { name: 'Okaloosa', slug: 'okaloosa' },
    { name: 'Okeechobee', slug: 'okeechobee' },
    { name: 'Orange', slug: 'orange' },
    { name: 'Osceola', slug: 'osceola' },
    { name: 'Palm Beach', slug: 'palm-beach' },
    { name: 'Pasco', slug: 'pasco' },
    { name: 'Pinellas', slug: 'pinellas' },
    { name: 'Polk', slug: 'polk' },
    { name: 'Putnam', slug: 'putnam' },
    { name: 'Santa Rosa', slug: 'santa-rosa' },
    { name: 'Sarasota', slug: 'sarasota' },
    { name: 'Seminole', slug: 'seminole' },
    { name: 'St. Johns', slug: 'st-johns' },
    { name: 'St. Lucie', slug: 'st-lucie' },
    { name: 'Sumter', slug: 'sumter' },
    { name: 'Suwannee', slug: 'suwannee' },
    { name: 'Taylor', slug: 'taylor' },
    { name: 'Union', slug: 'union' },
    { name: 'Volusia', slug: 'volusia' },
    { name: 'Wakulla', slug: 'wakulla' },
    { name: 'Walton', slug: 'walton' },
    { name: 'Washington', slug: 'washington' }
];

// ---------------------------------------------------------------------------
// Element IDs. #countyDropdown is the Studio control. #countySelector is a
// guarded classic alias. comp-mjiotw4a / comp-mjip0apd are classic-only and
// are not queried.
// ---------------------------------------------------------------------------
const DROPDOWN_IDS = ['#countyDropdown', '#countySelector'];

/** Canonical destinations — keep labels and URLs honest. */
const DEST = {
    phone: 'tel:+12393322245',
    phoneSpanish: 'tel:+17272952245',
    sms: 'sms:+12399550178',
    /** Open bot INSIDE Telegram (Mini Apps launch from the bot menu, not the public web). */
    telegramBot: 'https://t.me/ShamrockBail_bot',
    telegramStart: function (payload) {
        const p = String(payload || '').replace(/[^a-zA-Z0-9_]/g, '').slice(0, 64);
        return p ? 'https://t.me/ShamrockBail_bot?start=' + encodeURIComponent(p) : DEST.telegramBot;
    },
    bailSchool: '/bail-school',
    bailSchoolSchedule: 'https://school.shamrockbailbonds.biz/schedule#calendar',
    bailSchoolRegister: 'https://school.shamrockbailbonds.biz/schedule#register',
    becomeBondsman: '/how-to-become-a-bondsman',
    howBailWorks: '/how-bail-works',
    /** Canonical FA hub (all 67 counties, nearest-first search). */
    firstAppearance: '/first-appearance',
    firstAppearanceCounty: function (slug) {
        const s = String(slug || '')
            .toLowerCase()
            .trim()
            .replace(/-county$/i, '')
            .replace(/\s+/g, '-');
        return s ? '/first-appearance/' + s : '/first-appearance';
    },
    contact: '/contact',
    portal: '/portal-landing',
    blog: '/blog'
};

// ---------------------------------------------------------------------------
// onReady
// ---------------------------------------------------------------------------

$w.onReady(function () {
    const isMobile = wixWindow.formFactor === 'Mobile';

    // Studio page SEO is authoritative. Live Home already publishes
    // "Fort Myers Bail Bonds | Shamrock Bail Bonds" plus LocalBusiness and WebSite JSON-LD.
    const structuredDataReady = Promise.resolve();

    // Above-the-fold setup
    setupHeroSection();
    setupCTAButtons();
    setupBailSchoolButtons();

    // Load county dropdown immediately -- data is inline, no async needed.
    // All 67 counties stay in this dropdown. Do not paint an equal-weight
    // anchor list here; that flattens SWFL homepage priority. Crawlable
    // anchors live on the Florida county hub and county pages.
    loadCountyDropdown();

    // Testimonials: register viewport trigger; data loads on scroll, not on page load
    setTimeout(() => { initTestimonials(); }, isMobile ? 1500 : 800);

    // Telegram Hub analytics + height + Mini-App deep-link policy
    initTelegramHubSection();
    return structuredDataReady;
});

// ---------------------------------------------------------------------------
// Safe helpers
// ---------------------------------------------------------------------------

function safeOnClick(selector, handler) {
    try {
        const el = $w(selector);
        if (!el || typeof el.onClick !== 'function') return false;
        el.onClick(function () {
            try { handler(el); } catch (err) {
                console.error('[Home] click failed for ' + selector, err);
            }
        });
        return true;
    } catch (e) {
        return false;
    }
}

/**
 * Set a tel/sms link when the element can hold one, and record the click.
 * Call wixLocation only when the element has no link, so the editor link
 * and this handler do not both navigate. Does not change the visible label.
 */
function bindLinkedDestination(selector, url, eventName, eventData) {
    try {
        const node = $w(selector);
        if (!node || typeof node.onClick !== 'function') return false;
        let linked = false;
        try {
            node.link = url;
            node.target = '_self';
            linked = true;
        } catch (e) { /* not a link element */ }
        node.onClick(function () {
            try {
                if (linked) trackEvent(eventName, eventData || {});
                else goTo(url, eventName, eventData || {});
            } catch (err) {
                console.error('[Home] click failed for ' + selector, err);
            }
        });
        return true;
    } catch (e) {
        return false;
    }
}

/**
 * County for a portal start: the dropdown selection, otherwise the stored slug.
 */
function readPortalCountySlug() {
    let raw = '';
    try {
        const dropdown = resolveElement(DROPDOWN_IDS);
        if (dropdown && dropdown.value) raw = String(dropdown.value);
    } catch (e) { raw = ''; }
    if (!String(raw || '').trim()) {
        try { raw = session.getItem('last_county_slug') || ''; } catch (e) { raw = ''; }
    }
    return slugFromCountyChoice(raw);
}

/** Relative/internal links, and any link whose path is /portal-landing. */
function linkAcceptsCounty(url) {
    const value = String(url || '').trim();
    if (!value || value.charAt(0) === '#') return false;
    if (value.charAt(0) === '/' && value.charAt(1) !== '/') return true;
    if (value.charAt(0) === '?' || value.charAt(0) === '.') return true;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(value)) return true;
    try {
        const parsed = new URL(value, 'https://www.shamrockbailbonds.biz');
        let path = parsed.pathname || '';
        if (path.length > 1 && path.charAt(path.length - 1) === '/') path = path.slice(0, -1);
        return path === '/portal-landing';
    } catch (e) {
        return false;
    }
}

/** Add county= once. Leave an existing query string and hash in place. */
function appendCountyParam(url, slug) {
    const value = String(url);
    const hashAt = value.indexOf('#');
    const hash = hashAt === -1 ? '' : value.slice(hashAt);
    const before = hashAt === -1 ? value : value.slice(0, hashAt);
    const qAt = before.indexOf('?');
    const path = qAt === -1 ? before : before.slice(0, qAt);
    const query = qAt === -1 ? '' : before.slice(qAt + 1);
    const parts = query ? query.split('&') : [];
    for (let i = 0; i < parts.length; i++) {
        const key = parts[i].split('=')[0] || '';
        let decoded = key;
        try { decoded = decodeURIComponent(key.replace(/\+/g, ' ')); } catch (e) { decoded = key; }
        if (decoded.toLowerCase() === 'county') return value;
    }
    const nextQuery = query
        ? (query + '&county=' + encodeURIComponent(slug))
        : ('county=' + encodeURIComponent(slug));
    return path + '?' + nextQuery + hash;
}

function portalStartUrl(editorLink, slug) {
    if (editorLink) {
        if (slug && linkAcceptsCounty(editorLink)) return appendCountyParam(editorLink, slug);
        return editorLink;
    }
    return DEST.portal + (slug ? ('?county=' + encodeURIComponent(slug)) : '');
}

/**
 * Portal start. An editor link stays the destination. A selected or stored
 * county is added to relative/internal links and to /portal-landing.
 * The live link is cleared so this click navigates once.
 */
function bindPortalStart(selector, eventName) {
    try {
        const node = $w(selector);
        if (!node || typeof node.onClick !== 'function') return false;
        let editorLink = '';
        try {
            editorLink = typeof node.link === 'string' ? node.link : '';
        } catch (e) { editorLink = ''; }
        let cleared = !editorLink;
        if (editorLink) {
            try {
                node.link = '';
                cleared = !node.link;
            } catch (e) { cleared = false; }
        }
        node.onClick(function () {
            try {
                const slug = readPortalCountySlug();
                const data = { location: 'home', selector: selector, county: slug || null };
                const url = portalStartUrl(editorLink, slug);
                if (editorLink && !cleared) {
                    if (url !== editorLink) {
                        try { node.link = url; } catch (e2) { /* editor link stays */ }
                    }
                    trackEvent(eventName, data);
                    return;
                }
                goTo(url, eventName, data);
            } catch (err) {
                console.error('[Home] click failed for ' + selector, err);
            }
        });
        return true;
    } catch (e) {
        return false;
    }
}

function goTo(url, eventName, eventData) {
    if (eventName) trackEvent(eventName, eventData || {});
    if (!url) return;
    wixLocation.to(url);
}

// ---------------------------------------------------------------------------
// Hero + CTA
// ---------------------------------------------------------------------------

function setupHeroSection() {
    // Classic hero control. Not on Studio Home. Scrolls to the county dropdown.
    if (!safeOnClick('#heroCallBtn', function () {
        trackEvent('hero_cta_clicked', { location: 'hero', action: 'scroll_to_county' });
        scrollToCountySelector();
    })) { /* optional */ }

    // Studio English call controls. #headerCallEnglish is bound in masterPage.js.
    ['#heroCallEnglish', '#panelCallBtn', '#stickyMobileCTA'].forEach(function (id) {
        bindLinkedDestination(id, DEST.phone, 'phone_click', { location: 'home', selector: id });
    });

    // Classic phone aliases. Missing on Studio Home; guarded no-ops.
    ['#callNowBtn', '#heroPhoneBtn', '#headerCallBtn', '#stickyCallBtn', '#phoneCtaBtn'].forEach(function (id) {
        safeOnClick(id, function () {
            goTo(DEST.phone, 'phone_click', { location: 'home', selector: id });
        });
    });
}

function setupCTAButtons() {
    // Studio Spanish header control. masterPage.js does not bind this ID.
    // #headerCallSpanish is already bound there and is not bound again here.
    bindLinkedDestination('#mobileCallSpanish', DEST.phoneSpanish, 'spanish_call_clicked', {
        location: 'header',
        selector: '#mobileCallSpanish'
    });

    // Classic Spanish aliases. Not on Studio Home.
    ['#callNowSpanishBtn', '#heroCallSpanish'].forEach(function (id) {
        safeOnClick(id, function () {
            goTo(DEST.phoneSpanish, 'spanish_call_clicked', { location: 'hero_section', selector: id });
        });
    });

    // #heroTextSMS is not on Studio Home. #headerTextLink is bound in masterPage.js.
    bindLinkedDestination('#heroTextSMS', DEST.sms, 'sms_click', { location: 'home', selector: '#heroTextSMS' });

    // Studio start controls, then classic aliases. Destination stays /portal-landing.
    ['#heroStartOnline', '#startOnlineBtn', '#getStartedBtn', '#getStartedButton'].forEach(function (id) {
        bindPortalStart(id, 'start_online_clicked');
    });
    ['#startBondButton', '#startBondBtn', '#btnStartBond'].forEach(function (id) {
        bindPortalStart(id, 'start_bond_clicked');
    });

    // Telegram bot — MUST open Telegram (Mini Apps live only inside the bot).
    // None of these IDs are on Studio Home.
    safeOnClick('#telegramBotBtn', function () {
        goTo(DEST.telegramBot, 'telegram_bot_clicked', { location: 'home_page' });
    });
    safeOnClick('#openTelegramBtn', function () {
        goTo(DEST.telegramBot, 'telegram_bot_clicked', { location: 'home_page' });
    });
    safeOnClick('#telegramCtaBtn', function () {
        goTo(DEST.telegramBot, 'telegram_bot_clicked', { location: 'home_page' });
    });

    // Other common homepage CTAs. These IDs are not on Studio Home.
    safeOnClick('#howBailWorksBtn', function () {
        goTo(DEST.howBailWorks, 'how_bail_works_clicked', { location: 'home' });
    });
    safeOnClick('#firstAppearanceBtn', function () {
        goTo(DEST.firstAppearance, 'first_appearance_clicked', { location: 'home' });
    });
    safeOnClick('#contactUsBtn', function () {
        goTo(DEST.contact, 'contact_clicked', { location: 'home' });
    });
    safeOnClick('#blogBtn', function () {
        goTo(DEST.blog, 'blog_clicked', { location: 'home' });
    });
}

/**
 * Bail School CTAs on the homepage + any local registration control.
 * Footer #bailSchoolRegistrationBtn is also wired in masterPage.js (global).
 */
function setupBailSchoolButtons() {
    // Explicit registration / schedule CTAs → live LMS schedule (upcoming cohorts + enroll)
    const scheduleIds = [
        '#bailSchoolRegistrationBtn',
        '#bailSchoolScheduleBtn',
        '#bailSchoolRegisterBtn',
        '#viewBailSchoolScheduleBtn'
    ];
    scheduleIds.forEach(function (id) {
        safeOnClick(id, function () {
            goTo(DEST.bailSchoolRegister, 'bail_school_registration_clicked', {
                location: 'home',
                selector: id,
                destination: DEST.bailSchoolRegister
            });
        });
    });

    // Marketing / hub page
    ['#bailSchoolBtn', '#goToBailSchoolBtn', '#navBailSchool'].forEach(function (id) {
        safeOnClick(id, function () {
            goTo(DEST.bailSchool, 'bail_school_clicked', { location: 'home', selector: id });
        });
    });

    safeOnClick('#becomeBondsmanBtn', function () {
        goTo(DEST.becomeBondsman, 'become_bondsman_clicked', { location: 'home' });
    });
}

// ---------------------------------------------------------------------------
// County Dropdown -- INLINE DATA, NO BACKEND CALL
// ---------------------------------------------------------------------------

/**
 * Resolve a Wix element by trying multiple IDs in order.
 * Returns the first element found, or null.
 */
function resolveElement(ids) {
    for (let i = 0; i < ids.length; i++) {
        try {
            const el = $w(ids[i]);
            if (el && el.uniqueId) return el;
        } catch (e) { /* try next */ }
    }
    return null;
}

/**
 * Load county dropdown using inline FLORIDA_COUNTIES data.
 * No backend import, no dynamic chunk.
 * Studio Home uses #countyDropdown. Do not write its options.
 */
function loadCountyDropdown() {
    // Studio already fills #countyDropdown (Lee, Collier, Charlotte, …).
    // Do not replace its options, placeholder, or label.
    const dropdown = resolveElement(['#countyDropdown']);

    // #countyGoBtn is not on Studio Home. Guarded so an extra Go button
    // still opens /florida-bail-bonds/{slug}. Missing dropdown: no-op.
    safeOnClick('#countyGoBtn', function () {
        handleGetStarted(dropdown);
    });

    if (!dropdown) {
        console.warn('[County Dropdown] #countyDropdown not found.');
        return;
    }

    try {
        if (typeof dropdown.onChange === 'function') {
            dropdown.onChange(function () { handleCountySelection(dropdown); });
        }
    } catch (error) {
        console.error('[County Dropdown] Setup error:', error);
    }
}

// ---------------------------------------------------------------------------
// County selection handlers
// ---------------------------------------------------------------------------

let _countySelectTimer = null;

function handleCountySelection(dropdownEl) {
    const dropdown = dropdownEl || resolveElement(DROPDOWN_IDS);
    if (!dropdown) return;
    const selectedCounty = dropdown.value;
    if (selectedCounty) {
        trackEvent('county_selected', { county: selectedCounty });
        clearTimeout(_countySelectTimer);
        _countySelectTimer = setTimeout(function() { navigateToCounty(selectedCounty); }, 200);
    }
}

function handleGetStarted(dropdownEl) {
    const dropdown = dropdownEl || resolveElement(DROPDOWN_IDS);
    if (!dropdown) return;
    const selectedCounty = dropdown.value;
    if (!selectedCounty) return;
    trackEvent('get_started_clicked', { county: selectedCounty });
    navigateToCounty(selectedCounty);
}

function slugFromCountyChoice(selectedCounty) {
    const raw = String(selectedCounty || '').trim();
    if (!raw) return '';
    const lower = raw.toLowerCase();
    for (let i = 0; i < FLORIDA_COUNTIES.length; i++) {
        const county = FLORIDA_COUNTIES[i];
        if (county.slug === lower || county.name.toLowerCase() === lower) return county.slug;
        if ((county.name + ' county').toLowerCase() === lower) return county.slug;
    }
    return lower.replace(/\./g, '').replace(/-county$/i, '').replace(/\s+county$/i, '').replace(/\s+/g, '-');
}

function navigateToCounty(selectedCounty) {
    if (!selectedCounty) {
        console.warn('[County Nav] navigateToCounty called with empty value -- aborting.');
        return;
    }
    // Studio county item pages are /florida-bail-bonds/{slug} (Lee -> lee).
    const cleanSlug = slugFromCountyChoice(selectedCounty);

    if (!cleanSlug) return;

    // Primary destination: that county’s bail bonds page (all 67 slugs).
    // FA hub deep-link is available from the county page + /first-appearance/{slug}.
    const dest = '/florida-bail-bonds/' + cleanSlug;
    console.log('[County Nav] Navigating to', dest);
    try {
        session.setItem('last_county_slug', cleanSlug);
    } catch (e) {
        /* non-fatal */
    }
    wixLocation.to(dest);
}

function scrollToCountySelector() {
    const el = resolveElement(DROPDOWN_IDS);
    if (el) { try { el.scrollTo(); } catch (e) { /* non-fatal */ } }
}

// ---------------------------------------------------------------------------
// Testimonials
// ---------------------------------------------------------------------------

function initTestimonials() {
    try {
        const repeater = $w('#testimonialRepeater');
        if (!repeater || !repeater.id) return;
        repeater.onViewportEnter(function() { loadTestimonials(); });
    } catch (e) { /* non-fatal */ }
}

function loadTestimonials() {
    try {
        const repeater = $w('#testimonialRepeater');
        if (!repeater || !repeater.id) return;
        if (repeater.data && repeater.data.length > 0) return;

        repeater.data = [
            { _id: '2', name: 'Brian C.', text: 'Calm, respectful, and professional when we needed it most. They handled everything.', rating: 5 },
            { _id: '3', name: 'Ana E.', text: 'They picked up late at night and never rushed us off the phone.', rating: 5 },
            { _id: '4', name: 'Rafael I.', text: 'They treated us like people, not a number. That mattered more than anything.', rating: 5 }
        ];

        repeater.onItemReady(function($item, itemData) {
            try {
                const nameTxt = $item('#testimonialName') || $item('#authorName');
                if (nameTxt && nameTxt.id) nameTxt.text = itemData.name;
            } catch (e) { /* non-fatal */ }
            try {
                const bodyTxt = $item('#testimonialText') || $item('#quoteText');
                if (bodyTxt && bodyTxt.id) bodyTxt.text = itemData.text;
            } catch (e) { /* non-fatal */ }
        });
    } catch (e) { /* non-fatal */ }
}



// ---------------------------------------------------------------------------
// Telegram Hub Section — analytics + iframe height + Telegram-only Mini Apps
// ---------------------------------------------------------------------------
// Mini Apps must open INSIDE Telegram (via t.me deep links). Public browsers
// never open shamrock-telegram.netlify.app directly from this hub.
// ---------------------------------------------------------------------------

function initTelegramHubSection() {
    try {
        const embed = $w('#telegramHubEmbed');
        if (embed && embed.onMessage) {
            embed.onMessage(handleTelegramHubMessage);
        }
        // Ensure embed points at the hub HTML (if URL mode is used)
        try {
            if (embed && typeof embed.src === 'string') {
                // Leave editor-configured src if already set; only log
                console.log('[TelegramHub] embed ready');
            }
        } catch (e) { /* non-fatal */ }
    } catch (e) { /* #telegramHubEmbed not on page */ }

    try {
        $w('#telegramHubSection').onViewportEnter(function () {
            trackEvent('TelegramHub_SectionVisible', { section: 'telegram_hub' });
        });
    } catch (e) { /* element may not exist */ }
}

function handleTelegramHubMessage(event) {
    let data;
    try {
        data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
    } catch (e) {
        return;
    }
    if (!data || !data.type) return;

    // Auto-resize HtmlComponent to content height
    if (
        (data.type === 'shamrock_iframe_height' || data.type === 'setHeight' || data.type === 'RESIZE') &&
        data.height
    ) {
        const h = Number(data.height);
        if (h && isFinite(h)) {
            try {
                const embed = $w('#telegramHubEmbed');
                if (embed) {
                    embed.style.height = Math.min(Math.max(Math.ceil(h), 400), 12000) + 'px';
                }
            } catch (e) { /* non-fatal */ }
        }
        return;
    }

    // Embed requests open Mini App — always via Telegram deep link (never bare Netlify URL)
    if (data.type === 'open_telegram_miniapp' || data.type === 'OPEN_TELEGRAM_MINIAPP') {
        const app = String(data.app || data.label || 'hub').toLowerCase();
        const startMap = {
            hub: 'miniapps',
            miniapps: 'miniapps',
            intake: 'intake',
            documents: 'documents',
            docs: 'documents',
            payment: 'payment',
            payments: 'payment',
            status: 'status',
            checkin: 'updates',
            updates: 'updates',
            defendant: 'defendant'
        };
        const start = startMap[app] || 'miniapps';
        goTo(DEST.telegramStart(start), 'TelegramHub_open_miniapp', { app: start });
        return;
    }

    if (data.type === 'open_telegram_bot' || data.type === 'OPEN_TELEGRAM_BOT') {
        goTo(DEST.telegramBot, 'TelegramHub_open_bot', {});
        return;
    }

    if (data.type !== 'shamrock_analytics') return;

    const evtName = data.event || 'unknown';
    const label = data.label || '';
    const section = data.section || 'telegram_hub';

    trackEvent('TelegramHub_' + evtName, { label: label, section: section });
}

// ---------------------------------------------------------------------------
// Analytics
// ---------------------------------------------------------------------------

function readHomeAttribution() {
    try {
        const raw = session.getItem('shamrock_attribution_v1');
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        const cur = (parsed && (parsed.current || parsed.last_touch || parsed.first_touch || parsed)) || {};
        const out = {};
        ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'landing_county', 'referrer_host'].forEach((k) => {
            if (typeof cur[k] === 'string' && cur[k]) out[k] = cur[k];
        });
        return out;
    } catch (e) {
        return {};
    }
}

function trackEvent(eventName, eventData) {
    try {
        const payload = Object.assign({}, readHomeAttribution(), eventData || {});
        payload.event = eventName;
        wixWindow.trackEvent('CustomEvent', payload);
    } catch (e) { /* fail silently */ }
}

// =============================================================================
// WIX STUDIO LAYER (Oct 2026) — source: Studio cutover ready/velo/home.js
// Element IDs from the Studio design. Every lookup is guarded (a missing ID skips
// that feature), so this is inert on the current live layout and the code above
// keeps running unchanged. Scoped in an IIFE so helper names never collide.
// Copy rules: no release-time/speed claims; Spanish line (727) 295-2245;
// "Office walk-in hours Mon–Fri 9–5 · Phones answered 24/7".
// =============================================================================
(function studioLayer() {
    /**
     * home.js — Home page (/)
     * Paste in Wix Studio: Home page > Code panel > page code.
     *
     * 1. Hero CTAs: call (English / Spanish), text, Start Online.
     * 2. 67-county selector → /florida-bail-bonds/{county}.
     * 3. Florida premium calculator: 10% of the bond, $100 minimum per charge.
     * 4. Analytics.
     * The home FAQ uses the native Wix FAQ app, so no FAQ code here.
     * Every element lookup is guarded: a missing ID skips that feature instead of breaking the page.
     */


    const PHONE_MAIN = 'tel:+12393322245';
    const PHONE_SPANISH = 'tel:+17272952245';
    const SMS_TEXT = 'sms:+12399550178';

    const FLORIDA_COUNTIES = [
        { label: "Lee County (Fort Myers / Cape Coral)", value: "lee" },
        { label: "Collier County (Naples / Immokalee)", value: "collier" },
        { label: "Charlotte County (Punta Gorda / Port Charlotte)", value: "charlotte" },
        { label: "Sarasota County (Sarasota / Venice)", value: "sarasota" },
        { label: "Hendry County (LaBelle / Clewiston)", value: "hendry" },
        { label: "Glades County (Moore Haven)", value: "glades" },
        { label: "DeSoto County (Arcadia)", value: "desoto" },
        { label: "Alachua County (Gainesville)", value: "alachua" },
        { label: "Baker County (Macclenny)", value: "baker" },
        { label: "Bay County (Panama City)", value: "bay" },
        { label: "Bradford County (Starke)", value: "bradford" },
        { label: "Brevard County (Titusville / Melbourne)", value: "brevard" },
        { label: "Broward County (Fort Lauderdale)", value: "broward" },
        { label: "Calhoun County (Blountstown)", value: "calhoun" },
        { label: "Citrus County (Inverness)", value: "citrus" },
        { label: "Clay County (Green Cove Springs)", value: "clay" },
        { label: "Columbia County (Lake City)", value: "columbia" },
        { label: "Dixie County (Cross City)", value: "dixie" },
        { label: "Duval County (Jacksonville)", value: "duval" },
        { label: "Escambia County (Pensacola)", value: "escambia" },
        { label: "Flagler County (Bunnell / Palm Coast)", value: "flagler" },
        { label: "Franklin County (Apalachicola)", value: "franklin" },
        { label: "Gadsden County (Quincy)", value: "gadsden" },
        { label: "Gilchrist County (Trenton)", value: "gilchrist" },
        { label: "Gulf County (Port St. Joe)", value: "gulf" },
        { label: "Hamilton County (Jasper)", value: "hamilton" },
        { label: "Hardee County (Wauchula)", value: "hardee" },
        { label: "Hernando County (Brooksville)", value: "hernando" },
        { label: "Highlands County (Sebring)", value: "highlands" },
        { label: "Hillsborough County (Tampa)", value: "hillsborough" },
        { label: "Holmes County (Bonifay)", value: "holmes" },
        { label: "Indian River County (Vero Beach)", value: "indian-river" },
        { label: "Jackson County (Marianna)", value: "jackson" },
        { label: "Jefferson County (Monticello)", value: "jefferson" },
        { label: "Lafayette County (Mayo)", value: "lafayette" },
        { label: "Lake County (Tavares)", value: "lake" },
        { label: "Leon County (Tallahassee)", value: "leon" },
        { label: "Levy County (Bronson)", value: "levy" },
        { label: "Liberty County (Bristol)", value: "liberty" },
        { label: "Madison County (Madison)", value: "madison" },
        { label: "Manatee County (Bradenton)", value: "manatee" },
        { label: "Marion County (Ocala)", value: "marion" },
        { label: "Martin County (Stuart)", value: "martin" },
        { label: "Miami-Dade County (Miami)", value: "miami-dade" },
        { label: "Monroe County (Key West)", value: "monroe" },
        { label: "Nassau County (Fernandina Beach)", value: "nassau" },
        { label: "Okaloosa County (Crestview)", value: "okaloosa" },
        { label: "Okeechobee County (Okeechobee)", value: "okeechobee" },
        { label: "Orange County (Orlando)", value: "orange" },
        { label: "Osceola County (Kissimmee)", value: "osceola" },
        { label: "Palm Beach County (West Palm Beach)", value: "palm-beach" },
        { label: "Pasco County (Dade City / New Port Richey)", value: "pasco" },
        { label: "Pinellas County (Clearwater)", value: "pinellas" },
        { label: "Polk County (Bartow / Lakeland)", value: "polk" },
        { label: "Putnam County (Palatka)", value: "putnam" },
        { label: "Santa Rosa County (Milton)", value: "santa-rosa" },
        { label: "Seminole County (Sanford)", value: "seminole" },
        { label: "St. Johns County (St. Augustine)", value: "st-johns" },
        { label: "St. Lucie County (Fort Pierce)", value: "st-lucie" },
        { label: "Sumter County (Bushnell)", value: "sumter" },
        { label: "Suwannee County (Live Oak)", value: "suwannee" },
        { label: "Taylor County (Perry)", value: "taylor" },
        { label: "Union County (Lake Butler)", value: "union" },
        { label: "Volusia County (DeLand / Daytona)", value: "volusia" },
        { label: "Wakulla County (Crawfordville)", value: "wakulla" },
        { label: "Walton County (DeFuniak Springs)", value: "walton" },
        { label: "Washington County (Chipley)", value: "washington" }
    ];

    $w.onReady(function () {
        initHeroActions();
        initCountySelector();
        initBailCalculator();
    });

    // ─── Safe element helpers ($w throws on a missing ID; `if ($w('#x'))` does not protect) ──
    function el(id) {
        try {
            const node = $w(id);
            if (!node || (typeof node.id !== 'string' && typeof node.type !== 'string')) return null;
            return node;
        } catch (e) {
            return null;
        }
    }
    function itemEl($item, id) {
        try {
            const node = $item(id);
            if (!node || (typeof node.id !== 'string' && typeof node.type !== 'string')) return null;
            return node;
        } catch (e) {
            return null;
        }
    }
    function on(id, event, handler) {
        const node = typeof id === 'string' ? el(id) : id;
        if (!node) return null;
        try { node[event](handler); } catch (e) { /* element has no such event */ }
        return node;
    }
    function setText(node, value) {
        if (!node) return;
        try { node.text = String(value == null ? '' : value); } catch (e) { /* not a text element */ }
    }
    function setLink(node, url, target) {
        if (!node || !url) return false;
        if (String(url).startsWith('sms:')) {
            try {
                if (typeof node.onClick === 'function') {
                    node.onClick(() => { try { wixLocationFrontend.to(url); } catch (e) { /* noop */ } });
                    return true;
                }
            } catch (e) { /* noop */ }
            return false;
        }
        try {
            node.link = url;
            node.target = target || '_self';
            return true;
        } catch (e) {
            return false;
        }
    }
    function valueOf(id) {
        const node = el(id);
        if (!node) return '';
        try { return typeof node.value === 'string' ? node.value.trim() : (node.value || ''); } catch (e) { return ''; }
    }
    function call(node, method) {
        if (!node) return;
        try { node[method](); } catch (e) { /* noop */ }
    }

    function initHeroActions() {
        // setupHeroSection() and setupCTAButtons() already bind
        // #heroCallEnglish, #panelCallBtn, #stickyMobileCTA,
        // #mobileCallSpanish, #heroStartOnline, and #startBondButton.
        // Do not bind them again here, and do not bind the header IDs
        // masterPage.js already owns (#headerCallEnglish,
        // #headerCallSpanish, #headerTextLink).
        // #heroTitle, #heroSubtitle, #startPanelTitle, #featuredCountiesRepeater,
        // and #faqWidget1 are editor-owned. This page does not write them.
        // SMS stays sms:+12399550178 on #headerTextLink via masterPage.js.
    }

    function initCountySelector() {
        // #countyDropdown onChange and the guarded #countyGoBtn click are
        // wired once in loadCountyDropdown(). Do not add a second handler.
    }

    function navigateToCounty(slug) {
        trackEvent('county_navigate', slug);
        wixLocationFrontend.to(`/florida-bail-bonds/${slug}`);
    }

    function initBailCalculator() {
        const input = el('#calcBailInput');
        const chargesInput = el('#calcChargesInput'); // optional: number of charges
        const resultBox = el('#calcResultBox');
        const premiumText = el('#calcPremiumAmount');
        const noteText = el('#calcStatutoryNote');
        if (!input || !premiumText) return;

        const calculate = () => {
            const bond = parseFloat(String(input.value || '').replace(/[^0-9.]/g, '')) || 0;
            if (bond <= 0) {
                call(resultBox, 'collapse');
                return;
            }
            let charges = 1;
            if (chargesInput) {
                charges = Math.max(1, parseInt(String(chargesInput.value || '1').replace(/[^0-9]/g, ''), 10) || 1);
            }
            // Florida premium: 10% of the bond, with a $100 minimum per charge.
            const premium = Math.max(100 * charges, bond * 0.10);
            setText(premiumText, `$${premium.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
            setText(noteText, 'Florida sets the premium at 10% of the bond, with a $100 minimum per charge. This is an estimate; we confirm the exact premium before you sign.');
            call(resultBox, 'expand');
            trackEvent('calculator_used', `amount_${bond}`);
        };

        on('#calcSubmitBtn', 'onClick', calculate);
        on(input, 'onKeyPress', (event) => { if (event && event.key === 'Enter') calculate(); });
    }

    function trackEvent(action, label) {
        try {
            if (wixWindowFrontend.trackEvent) {
                const payload = Object.assign({}, readHomeAttribution(), {
                    event: 'home_interaction',
                    eventCategory: 'User Engagement',
                    eventAction: action,
                    eventLabel: label
                });
                wixWindowFrontend.trackEvent('CustomEvent', payload);
            }
        } catch (e) {
            console.warn('Analytics suppressed:', e.message);
        }
    }
})();

// WCAG AA green button fills: global.css targets the custom class (Wix rewrites #comp- selectors).
$w.onReady(function () {
    try { applyAaButtonFill($w, AA_BUTTONS.home); } catch (e) { /* noop */ }
});
