/**
 * masterPage.js - Shamrock Bail Bonds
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
 * ELEMENT IDs — CONFIRMED FROM LIVE DOM INSPECTION 2026-03-10
 * ============================================================
 * Find My Jail button: comp-ml15h39u
 * (Dropdown + Get Started are in HOME.c1dmp.js)
 * ============================================================
 */

import wixLocation from 'wix-location';
import wixWindow from 'wix-window';
import { session } from 'wix-storage';
import wixLocationFrontend from 'wix-location-frontend';
import wixWindowFrontend from 'wix-window-frontend';

// Inlined payment link to comply with strict zero-public-import rule in masterPage AMD scope
const BOND_PAYMENT_LINK = 'https://swipesimple.com/links/lnk_b6bf996f4c57bb340a150e297e769abd';

// ---------------------------------------------------------------------------
// Inline county coordinates for Find My Jail geolocation
// ---------------------------------------------------------------------------

const COUNTY_COORDS = {
    "alachua": { lat: 29.67, lon: -82.35 },
    "baker": { lat: 30.33, lon: -82.29 },
    "bay": { lat: 30.26, lon: -85.63 },
    "bradford": { lat: 29.95, lon: -82.16 },
    "brevard": { lat: 28.30, lon: -80.70 },
    "broward": { lat: 26.15, lon: -80.45 },
    "calhoun": { lat: 30.41, lon: -85.20 },
    "charlotte": { lat: 26.90, lon: -81.92 },
    "citrus": { lat: 28.85, lon: -82.47 },
    "clay": { lat: 29.98, lon: -81.86 },
    "collier": { lat: 26.10, lon: -81.39 },
    "columbia": { lat: 30.22, lon: -82.63 },
    "desoto": { lat: 27.20, lon: -81.81 },
    "dixie": { lat: 29.60, lon: -83.15 },
    "duval": { lat: 30.33, lon: -81.67 },
    "escambia": { lat: 30.65, lon: -87.35 },
    "flagler": { lat: 29.47, lon: -81.30 },
    "franklin": { lat: 29.80, lon: -84.80 },
    "gadsden": { lat: 30.56, lon: -84.63 },
    "gilchrist": { lat: 29.72, lon: -82.78 },
    "glades": { lat: 26.95, lon: -81.18 },
    "gulf": { lat: 29.93, lon: -85.22 },
    "hamilton": { lat: 30.51, lon: -82.95 },
    "hardee": { lat: 27.49, lon: -81.79 },
    "hendry": { lat: 26.54, lon: -81.14 },
    "hernando": { lat: 28.56, lon: -82.46 },
    "highlands": { lat: 27.35, lon: -81.35 },
    "hillsborough": { lat: 27.91, lon: -82.35 },
    "holmes": { lat: 30.86, lon: -85.81 },
    "indian-river": { lat: 27.67, lon: -80.49 },
    "jackson": { lat: 30.79, lon: -85.22 },
    "jefferson": { lat: 30.41, lon: -83.90 },
    "lafayette": { lat: 30.07, lon: -83.18 },
    "lake": { lat: 28.75, lon: -81.72 },
    "lee": { lat: 26.58, lon: -81.85 },
    "leon": { lat: 30.46, lon: -84.27 },
    "levy": { lat: 29.27, lon: -82.61 },
    "liberty": { lat: 30.25, lon: -84.86 },
    "madison": { lat: 30.45, lon: -83.47 },
    "manatee": { lat: 27.49, lon: -82.35 },
    "marion": { lat: 29.19, lon: -82.13 },
    "martin": { lat: 27.08, lon: -80.42 },
    "miami-dade": { lat: 25.61, lon: -80.56 },
    "monroe": { lat: 25.10, lon: -81.10 },
    "nassau": { lat: 30.61, lon: -81.76 },
    "okaloosa": { lat: 30.66, lon: -86.58 },
    "okeechobee": { lat: 27.25, lon: -80.89 },
    "orange": { lat: 28.51, lon: -81.32 },
    "osceola": { lat: 28.06, lon: -81.15 },
    "palm-beach": { lat: 26.63, lon: -80.44 },
    "pasco": { lat: 28.30, lon: -82.46 },
    "pinellas": { lat: 27.90, lon: -82.74 },
    "polk": { lat: 27.96, lon: -81.87 },
    "putnam": { lat: 29.62, lon: -81.73 },
    "santa-rosa": { lat: 30.69, lon: -87.01 },
    "sarasota": { lat: 27.18, lon: -82.35 },
    "seminole": { lat: 28.72, lon: -81.21 },
    "st-johns": { lat: 29.93, lon: -81.42 },
    "st-lucie": { lat: 27.38, lon: -80.43 },
    "sumter": { lat: 28.71, lon: -82.08 },
    "suwannee": { lat: 30.19, lon: -83.00 },
    "taylor": { lat: 30.05, lon: -83.61 },
    "union": { lat: 30.04, lon: -82.37 },
    "volusia": { lat: 29.03, lon: -81.07 },
    "wakulla": { lat: 30.15, lon: -84.37 },
    "walton": { lat: 30.64, lon: -86.17 },
    "washington": { lat: 30.61, lon: -85.66 }
};

// ---------------------------------------------------------------------------
// Element ID constants -- confirmed from live DOM inspection 2026-03-10
// ---------------------------------------------------------------------------
const FIND_JAIL_IDS = ['#comp-ml15h39u', '#navFindJail', '#findMyJailBtn'];

// Header brand wordmark. Prefer the Velo nickname; #comp- and older IDs are
// fallbacks. Editor set this Rich Text to <h1>, which creates a second H1
// on every page. $w('#comp-…') is a Thunderbolt stub without .html.
const SITE_LOGO_TEXT_IDS = ['#headerTxtShamrock', '#comp-mjimunqt', '#siteLogoText', '#headerBrandText'];

// Header "Bail School" nav button — RETIRED 2026-04-22
// Link now set directly in the Wix Editor nav menu. JS override no longer needed.
const BAIL_SCHOOL_NAV_IDS = ['#navBailSchool', '#headerBailSchoolBtn', '#bailSchoolNavLink'];

// Header "First Appearance" nav button — RETIRED 2026-04-22
// Link now set directly in the Wix Editor nav menu. JS override no longer needed.
const FIRST_APPEARANCE_NAV_IDS = ['#navFirstAppearance', '#headerFirstAppearanceBtn', '#button19'];

// ---------------------------------------------------------------------------
// onReady
// ---------------------------------------------------------------------------

$w.onReady(function () {
    const isMobile = wixWindow.formFactor === 'Mobile';

    // Alias: /first-appearance-hub → working router hub (soft 404 fix)
    try {
        redirectFirstAppearanceHubAlias();
    } catch (e) {
        /* non-fatal */
    }

    // 1. Immediate Critical Setup (Universal)
    initCriticalUI();

    // 2. Mobile-Specific Optimization Path
    if (isMobile) {
        setupMobileMenu();
        deferNonCriticalOperations(true);
    } else {
        deferNonCriticalOperations(false);
    }
});

// ---------------------------------------------------------------------------
// Critical UI
// ---------------------------------------------------------------------------

function initCriticalUI() {
    try { setupStickyHeader(); } catch (e) { /* non-fatal */ }
    try { demoteSiteLogoHeading(); } catch (e) { /* non-fatal */ }
    try { fillEmptyImageAlts(); } catch (e) { /* non-fatal */ }
    setupPortalModeHeaderFooter();
    setupEmergencyCallButton();
    setupStickyMobileCallBar();
    setupFindJailButton();
    setupBailSchoolNavLink();
    setupFirstAppearanceNavLink();
    checkAuthStatus();
    softenMarketingLoginButton();
    setupFooterPaymentLink();
    setupBailSchoolRegistrationBtn();
    setupMobilePaymentBtn();
    setupFooterDynamic();
}

/**
 * Portal Mode — Strips marketing banners/popups on authenticated portal pages
 * while preserving identical dark-theme header, footer, and emergency NAP.
 */
function setupPortalModeHeaderFooter() {
    try {
        const path = (wixLocation.path || []).join('/').toLowerCase();
        const isPortal = path.startsWith('portal') || path.startsWith('sign');

        if (isPortal) {
            const marketingIds = [
                '#marketingBanner',
                '#promoTicker',
                '#headerSalesCta',
                '#leadPopupTrigger',
                '#salesAnnouncement'
            ];
            marketingIds.forEach(function(id) {
                try {
                    const el = $w(id);
                    if (el && typeof el.collapse === 'function') el.collapse();
                } catch (e) { /* non-fatal */ }
            });
        }
    } catch (e) { /* non-fatal */ }
}

/**
 * Mobile Sticky Emergency Call Bar
 * Ensures 1-tap dialer for panicked users on mobile devices (>=44px tap target).
 */
function setupStickyMobileCallBar() {
    const stickyCallIds = [
        '#mobileStickyCallBar',
        '#mobileStickyCallBtn',
        '#stickyCallBtn',
        '#stickyEmergencyBtn',
        '#mobileBottomCallBtn'
    ];
    stickyCallIds.forEach(function(id) {
        try {
            const btn = $w(id);
            if (btn && btn.id) {
                if (typeof btn.onClick === 'function') {
                    btn.onClick(function() {
                        trackEvent('emergency_call_clicked', { source: 'mobile_sticky_bar' });
                        wixLocation.to('tel:+12393322245');
                    });
                }
            }
        } catch (e) { /* non-fatal */ }
    });
}

function setupFooterPaymentLink() {
    try {
        const link = $w('#footerPaymentLink');
        if (link && link.id) {
            // Had no destination at all (audit 2026-09-27)
            try { link.link = BOND_PAYMENT_LINK; link.target = '_blank'; } catch (e) { /* non-fatal */ }
            link.onClick(function() {
                trackEvent('payment_link_clicked', { location: 'footer' });
            });
        }
    } catch (e) { /* non-fatal */ }
}

/**
 * Footer "Bail School Registration" — live LMS schedule + enroll.
 * Editor ID: #bailSchoolRegistrationBtn
 */
function setupBailSchoolRegistrationBtn() {
    const REGISTER_URL = 'https://school.shamrockbailbonds.biz/schedule#register';
    const ids = [
        '#bailSchoolRegistrationBtn',
        '#footerBailSchoolBtn',
        '#footerLinkBailSchool'
    ];
    ids.forEach(function (id) {
        try {
            const el = $w(id);
            if (!el || typeof el.onClick !== 'function') return;
            try { el.link = ''; } catch (e) { /* may be button not link */ }
            el.onClick(function () {
                try {
                    trackEvent('bail_school_registration_clicked', {
                        location: 'footer',
                        selector: id,
                        destination: REGISTER_URL
                    });
                } catch (e) { /* non-fatal */ }
                wixLocation.to(REGISTER_URL);
            });
            console.log('[Footer] Wired ' + id + ' → ' + REGISTER_URL);
        } catch (e) { /* element not on this page */ }
    });
}

function setupMobilePaymentBtn() {
    try {
        const link = $w('#mobileMakePaymentBtn');
        if (link && link.id) {
            link.onClick(function() {
                trackEvent('payment_link_clicked', { location: 'mobile_menu' });
            });
        }
    } catch (e) { /* non-fatal */ }
}

/**
 * Dynamic footer updates — copyright year + link corrections.
 * NOTE: siteFooter.js exists in public/ but CANNOT be imported into masterPage.js
 * (public/* imports crash Wix Velo — see header comment). These updates are
 * inlined here instead.
 */
function setupFooterDynamic() {
    // 1. Dynamic copyright year (never stale)
    try {
        const copyrightEl = $w('#copyrightText');
        if (copyrightEl && copyrightEl.id) {
            const year = new Date().getFullYear();
            copyrightEl.text = `© ${year} Shamrock Bail Bonds, LLC. All rights reserved.`;
        }
    } catch (e) { /* non-fatal */ }

    // 2. Fix footer county directory links → homepage county selector
    try {
        const countyDirLink = $w('#footerLinkCounties');
        if (countyDirLink && countyDirLink.id) {
            countyDirLink.link = '/#counties';
        }
    } catch (e) { /* non-fatal */ }

    try {
        const dirLink = $w('#footerLinkDirectory');
        if (dirLink && dirLink.id) {
            dirLink.link = '/#counties';
        }
    } catch (e) { /* non-fatal */ }

    // 3. Fix footer Terms & Conditions links → /terms-and-conditions
    try {
        const termsLinkIds = ['#footerLinkTerms', '#footerTerms', '#linkTerms', '#termsLink'];
        termsLinkIds.forEach(id => {
            try {
                const el = $w(id);
                if (el && el.id) el.link = '/terms-and-conditions';
            } catch (err) {}
        });
    } catch (e) { /* non-fatal */ }

    // 4. Fix footer Privacy Policy links → /privacy-policy
    try {
        const privacyLinkIds = ['#footerLinkPrivacy', '#footerPrivacy', '#linkPrivacy', '#privacyLink'];
        privacyLinkIds.forEach(id => {
            try {
                const el = $w(id);
                if (el && el.id) el.link = '/privacy-policy';
            } catch (err) {}
        });
    } catch (e) { /* non-fatal */ }
}

function setupMobileMenu() {
    try {
        const mobileMenuBtn = $w('#mobileMenuButton');
        const mobileMenu = $w('#mobileMenu');
        if (mobileMenuBtn && mobileMenuBtn.id && mobileMenu && mobileMenu.id) {
            mobileMenuBtn.onClick(function() { mobileMenu.expand(); });
        }
    } catch (e) { /* non-fatal */ }
}

/**
 * Redirect the header "Bail School" nav button to the new /bail-school page.
 *
 * HOW TO WIRE IN WIX EDITOR (one-time):
 *   1. Open the Header in the Wix Editor.
 *   2. Click the "Bail School" menu item / button.
 *   3. In the Properties panel, set the Velo Nickname to: navBailSchool
 *   4. Publish the site.
 *
 * This code handles the redirect once the Velo ID is set.
 * Fallback: the Editor menu link should also be set to /bail-school directly.
 */
/**
 * Override the Wix Editor nav menu link for Bail School.
 * The editor currently maps this to the old page (y8dfc.js), so we force
 * the routing to the new /bail-school page via JS.
 */
function setupBailSchoolNavLink() {
    const btn = resolveElement(BAIL_SCHOOL_NAV_IDS);
    if (btn) {
        try { btn.link = ''; } catch (e) { /* read-only in some contexts */ }
        btn.onClick(() => {
            wixLocation.to('/bail-school');
        });
    }
}

/**
 * Force First Appearance nav targets to the working hub URL.
 * Canonical hub is /first-appearance (router page name "first-appearance"). /first-appearance-hub
 * is an alias that should redirect; keep links pointed at the live hub.
 */
const FA_HUB_PATH = '/first-appearance';
const FA_NAV_IDS = [
    '#navFirstAppearance',
    '#firstAppearanceNav',
    '#menuFirstAppearance',
    '#headerFirstAppearance',
    '#footerFirstAppearance',
    '#footerLinkFirstAppearance',
    '#btnFirstAppearance'
];

function redirectFirstAppearanceHubAlias() {
    try {
        const path = (wixLocation.path || []).join('/').toLowerCase();
        const url = String(wixLocation.url || '').toLowerCase();
        const isHubAlias =
            path === 'first-appearance-hub' ||
            path.endsWith('/first-appearance-hub') ||
            url.indexOf('/first-appearance-hub') !== -1;
        if (!isHubAlias) return;

        const q = wixLocation.query || {};
        const params = Object.keys(q)
            .map((k) => encodeURIComponent(k) + '=' + encodeURIComponent(q[k]))
            .join('&');
        const dest = params ? FA_HUB_PATH + '?' + params : FA_HUB_PATH;
        console.log('[FA] Redirecting hub alias →', dest);
        wixLocation.to(dest);
    } catch (e) {
        /* non-fatal */
    }
}

function setupFirstAppearanceNavLink() {
    FA_NAV_IDS.forEach(function (id) {
        try {
            const el = $w(id);
            if (!el) return;
            try {
                el.link = FA_HUB_PATH;
            } catch (e) {
                /* may be button */
            }
            if (typeof el.onClick === 'function') {
                el.onClick(function () {
                    wixLocation.to(FA_HUB_PATH);
                });
            }
        } catch (e) {
            /* element not on this page variant */
        }
    });
}

function deferNonCriticalOperations(isMobile) {
    const baseDelay = isMobile ? 1500 : 500;
    setTimeout(function() { initAnalytics(); }, baseDelay);
    setTimeout(function() { initGeolocation(); }, baseDelay + 500);
}

function setupStickyHeader() {
    // Wix native fixed header handles this -- no custom logic needed
}

function setupEmergencyCallButton() {
    try {
        const btn = $w('#emergencyCallButton');
        if (btn && btn.id) {
            btn.onClick(function() { trackEvent('emergency_call_clicked'); });
            try { btn.customClassList.add('voice-trigger'); } catch (e) {}
        }
    } catch (e) { /* non-fatal */ }
}

// ---------------------------------------------------------------------------
// Find My Jail -- INLINE GEOLOCATION, NO BACKEND CALL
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
 * Setup "Find My Jail" button.
 *
 * Primary: comp-ml15h39u (real DOM ID confirmed 2026-03-10)
 * Fallback: Velo nicknames #navFindJail, #findMyJailBtn
 */
function setupFindJailButton() {
    const btn = resolveElement(FIND_JAIL_IDS);

    if (!btn) {
        console.warn('[FindMyJail] Button not found. Tried: ' + FIND_JAIL_IDS.join(', '));
        return;
    }

    // Override any static Editor link so our onClick is the sole handler
    try { btn.link = ''; } catch (e) { /* read-only in some contexts */ }

    btn.onClick(function() { handleFindJailClick(btn); });
}

/**
 * Handle "Find My Jail" click.
 *
 * Uses wixWindow.getCurrentGeolocation() and inline COUNTY_COORDS table
 * to find the nearest Florida county. Falls back to FIND_JAIL_FALLBACK
 * if geolocation is denied or unavailable.
 */
// /florida-bail-bonds (the bare prefix) returns 404 live (audit 2026-09-27).
// Until a county directory page exists in the Editor, fall back to the flagship hub.
const FIND_JAIL_FALLBACK = '/florida-bail-bonds/lee';

function handleFindJailClick(btn) {
    const originalLabel = (btn && btn.label) || 'Find My Jail';

    // --- Try the pre-warmed session cache first (set by initGeolocation) ---
    try {
        const cachedLat = session.getItem('geo_lat');
        const cachedLon = session.getItem('geo_lon');
        const cachedTs  = session.getItem('geo_ts');
        const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

        if (cachedLat && cachedLon && cachedTs && (Date.now() - Number(cachedTs)) < CACHE_TTL_MS) {
            const lat = parseFloat(cachedLat);
            const lon = parseFloat(cachedLon);
            const nearestSlug = findNearestCounty(lat, lon);
            console.log('[FindMyJail] Using cached geo coords → instant response');
            wixLocation.to(nearestSlug ? '/florida-bail-bonds/' + nearestSlug : FIND_JAIL_FALLBACK);
            return; // Done — no GPS wait
        }
    } catch (e) { /* cache read non-fatal, fall through to live call */ }

    // --- Cache miss or stale: live geolocation request ---
    try { if (btn) btn.label = 'Locating...'; } catch (e) { /* non-fatal */ }

    wixWindow.getCurrentGeolocation()
        .then(function(location) {
            const lat = location.coords.latitude;
            const lon = location.coords.longitude;

            // Refresh the cache for next time
            try {
                session.setItem('geo_lat', String(lat));
                session.setItem('geo_lon', String(lon));
                session.setItem('geo_ts', String(Date.now()));
            } catch (e) { /* non-fatal */ }

            const nearestSlug = findNearestCounty(lat, lon);
            try { if (btn) btn.label = originalLabel; } catch (e) { /* non-fatal */ }

            if (nearestSlug) {
                wixLocation.to('/florida-bail-bonds/' + nearestSlug);
            } else {
                wixLocation.to(FIND_JAIL_FALLBACK);
            }
        })
        .catch(function(error) {
            try { if (btn) btn.label = originalLabel; } catch (e) { /* non-fatal */ }
            const errMsg = (error && error.message) || String(error);
            console.warn('[FindMyJail] Geolocation failed:', errMsg);
            wixLocation.to(FIND_JAIL_FALLBACK);
        });
}

/**
 * Find the nearest Florida county slug using Haversine distance.
 */
function findNearestCounty(lat, lon) {
    let nearestSlug = null;
    let minDist = Infinity;

    const slugs = Object.keys(COUNTY_COORDS);
    for (let i = 0; i < slugs.length; i++) {
        const slug = slugs[i];
        const coords = COUNTY_COORDS[slug];
        const dist = haversineDistance(lat, lon, coords.lat, coords.lon);
        if (dist < minDist) {
            minDist = dist;
            nearestSlug = slug;
        }
    }

    return nearestSlug;
}

/**
 * Haversine distance in km between two lat/lon points.
 */
function haversineDistance(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ---------------------------------------------------------------------------
// Auth check
// ---------------------------------------------------------------------------

/**
 * De-emphasize Login on marketing pages for first-time bond seekers.
 * Returning clients still see a quiet "Client login" entry — never remove it.
 * Does not touch logo H1 demote or empty-alt fillers from the Bing SEO pass.
 */
function softenMarketingLoginButton() {
    try {
        const path = (wixLocation.path || []).join('/').toLowerCase();
        const isPortal = path.startsWith('portal') || path.startsWith('sign') || path.startsWith('members');
        if (isPortal) return;

        const loginIds = ['#loginButton', '#loginBtn', '#headerLoginBtn', '#btnLogin'];
        loginIds.forEach(function (id) {
            try {
                const btn = $w(id);
                if (!btn || !btn.id) return;
                try { btn.label = 'Client login'; } catch (e) { /* may be text link */ }
                try {
                    if (typeof btn.text === 'string' && /login/i.test(btn.text)) {
                        btn.text = 'Client login';
                    }
                } catch (e) { /* non-fatal */ }
            } catch (e) { /* optional id */ }
        });
    } catch (e) { /* non-fatal */ }
}

function checkAuthStatus() {
    try {
        const isLoggedIn = session.getItem('isLoggedIn');
        if (isLoggedIn === 'true') {
            try {
                const loginBtn = $w('#loginButton');
                if (loginBtn && loginBtn.id) loginBtn.hide();
            } catch (e) { /* non-fatal */ }
            try {
                const portalBtn = $w('#portalButton');
                if (portalBtn && portalBtn.id) portalBtn.show();
            } catch (e) { /* non-fatal */ }
        }
    } catch (error) { /* non-fatal */ }
}

// ---------------------------------------------------------------------------
// Deferred operations
// ---------------------------------------------------------------------------

/**
 * initAnalytics — captures first/last-touch UTM + click-ID attribution into
 * session storage (`shamrock_attribution_v1`) and fires `page_view`.
 *
 * Inline implementation (no public/* imports allowed in masterPage.js AMD scope).
 */
const ATTR_STORAGE_KEY = 'shamrock_attribution_v1';
const ATTR_QUERY_KEYS = [
    'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term',
    'gclid', 'fbclid', 'msclkid', 'wbraid', 'gbraid'
];
const ATTR_SHARE_KEYS = [
    'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term',
    'landing_county', 'referrer_host'
];

function cleanAttrVal(val, maxLen) {
    if (val === null || val === undefined || typeof val === 'object') return '';
    const cleaned = String(val).replace(/[\u0000-\u001f\u007f]/g, '').trim();
    if (!cleaned) return '';
    if (/[^\s@]+@[^\s@]+\.[^\s@]+/.test(cleaned)) return '';
    if (/\b\d{3}-\d{2}-\d{4}\b/.test(cleaned)) return '';
    if (/^\+?[\d\s().-]{10,}$/.test(cleaned)) {
        const digits = cleaned.replace(/\D/g, '');
        if (digits.length >= 10 && digits.length <= 15) return '';
    }
    return cleaned.slice(0, maxLen || 128);
}

function getExternalReferrerHost(rawRef) {
    if (!rawRef || typeof rawRef !== 'string') return '';
    try {
        const host = String(new URL(rawRef.trim()).hostname || '').toLowerCase().replace(/^www\./, '');
        if (!host || host === 'shamrockbailbonds.biz' || host.endsWith('.shamrockbailbonds.biz')) {
            return '';
        }
        return host.slice(0, 128);
    } catch (e) {
        return '';
    }
}

function countyFromPath(pathStr) {
    const clean = String(pathStr || '/').toLowerCase().split('?')[0].split('#')[0];
    const m = clean.match(/^\/(?:florida-bail-bonds|bail-bonds\/[a-z0-9-]+|county)\/([a-z0-9-]+)(?:\/|$)/);
    return m && m[1] ? m[1].slice(0, 64) : '';
}

function readSessionAttribution() {
    try {
        const raw = session.getItem(ATTR_STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') {
                return parsed.current || parsed.last_touch || parsed.first_touch || parsed;
            }
        }
    } catch (e) { /* non-fatal */ }
    return {};
}

function initAnalytics() {
    try {
        const rawPath = wixLocation.path && wixLocation.path.length
            ? '/' + wixLocation.path.join('/')
            : '/';
        const path = rawPath.split('?')[0].split('#')[0].slice(0, 200) || '/';
        const query = wixLocation.query || {};
        const incoming = {};

        for (let i = 0; i < ATTR_QUERY_KEYS.length; i++) {
            const k = ATTR_QUERY_KEYS[i];
            const v = cleanAttrVal(query[k], 128);
            if (v) incoming[k] = v;
        }
        const refHost = getExternalReferrerHost((typeof document !== 'undefined' && document.referrer) || '');
        if (refHost) incoming.referrer_host = refHost;
        incoming.landing_path = path;
        const county = countyFromPath(path);
        if (county) incoming.landing_county = county;

        let prev = {};
        try {
            const existingRaw = session.getItem(ATTR_STORAGE_KEY);
            if (existingRaw) prev = JSON.parse(existingRaw) || {};
        } catch (e) { prev = {}; }

        const nowIso = new Date().toISOString();
        const prevFirst = prev.first_touch && typeof prev.first_touch === 'object' ? prev.first_touch : null;
        const firstTouch = prevFirst && Object.keys(prevFirst).length > 0
            ? prevFirst
            : Object.assign({}, incoming, { captured_at: nowIso });

        let hasNewCampaign = false;
        for (let i = 0; i < ATTR_QUERY_KEYS.length; i++) {
            if (incoming[ATTR_QUERY_KEYS[i]]) {
                hasNewCampaign = true;
                break;
            }
        }
        const prevLast = prev.last_touch && typeof prev.last_touch === 'object' ? prev.last_touch : null;
        const lastTouch = hasNewCampaign
            ? Object.assign({}, incoming, { captured_at: nowIso })
            : (prevLast && Object.keys(prevLast).length > 0 ? prevLast : Object.assign({}, firstTouch));

        const current = Object.assign({}, firstTouch);
        for (let i = 0; i < ATTR_QUERY_KEYS.length; i++) {
            const k = ATTR_QUERY_KEYS[i];
            if (lastTouch[k]) current[k] = lastTouch[k];
        }
        if (!current.landing_path && lastTouch.landing_path) current.landing_path = lastTouch.landing_path;
        if (!current.landing_county && lastTouch.landing_county) current.landing_county = lastTouch.landing_county;
        if (!current.referrer_host && lastTouch.referrer_host) current.referrer_host = lastTouch.referrer_host;

        try {
            session.setItem(ATTR_STORAGE_KEY, JSON.stringify({
                first_touch: firstTouch,
                last_touch: lastTouch,
                current: current
            }));
            if (current.utm_source) {
                session.setItem('utm_source', current.utm_source);
            }
        } catch (e) { /* non-fatal */ }

        const analyticsPayload = { page: path };
        if (county) analyticsPayload.county = county;
        for (let i = 0; i < ATTR_QUERY_KEYS.length; i++) {
            const k = ATTR_QUERY_KEYS[i];
            if (current[k]) analyticsPayload[k] = current[k];
        }
        if (current.referrer_host) analyticsPayload.referrer_host = current.referrer_host;
        if (current.landing_path) analyticsPayload.landing_path = current.landing_path;
        if (current.landing_county) analyticsPayload.landing_county = current.landing_county;

        trackEvent('page_view', analyticsPayload);
        console.log('[Analytics] page_view tracked →', path, current.utm_source ? '(utm: ' + current.utm_source + ')' : '');
    } catch (e) {
        // Never let analytics failures surface to the user
    }
}

/**
 * initGeolocation — silently pre-warms the browser's geolocation permission
 * and caches the result in wix-storage session.
 *
 * WHY: wixWindow.getCurrentGeolocation() on "Find My Jail" click is cold
 * (user waits ~1-2s for the permission prompt + GPS acquisition). If we
 * pre-warm here on page load and the user has already granted permission,
 * the cached coords make the button feel instant.
 *
 * SAFE: We only call this if permission was already granted — browsers
 * will NOT show a permission prompt for a non-user-gesture geolocation
 * call, they just silently fail. No UX harm either way.
 */
function initGeolocation() {
    try {
        // Only proceed if the Permissions API is available
        if (typeof navigator === 'undefined' || !navigator.permissions) return;

        navigator.permissions.query({ name: 'geolocation' }).then(function(result) {
            if (result.state !== 'granted') return; // Not granted — don't prompt

            // Permission already granted: silently cache coordinates
            wixWindow.getCurrentGeolocation()
                .then(function(location) {
                    const lat = location.coords.latitude;
                    const lon = location.coords.longitude;
                    try {
                        session.setItem('geo_lat', String(lat));
                        session.setItem('geo_lon', String(lon));
                        session.setItem('geo_ts', String(Date.now()));
                        console.log('[Geolocation] Pre-warmed → ' + lat.toFixed(4) + ', ' + lon.toFixed(4));
                    } catch (e) { /* session write non-fatal */ }
                })
                .catch(function() { /* silent — user may have moved or GPS unavailable */ });
        }).catch(function() { /* Permissions API may be restricted in some contexts */ });
    } catch (e) {
        // Never block page load for geolocation pre-warming
    }
}

// ---------------------------------------------------------------------------
// Analytics
// ---------------------------------------------------------------------------

function trackEvent(eventName, eventData) {
    try {
        const payload = Object.assign({}, eventData || {});
        const stored = readSessionAttribution();
        for (let i = 0; i < ATTR_SHARE_KEYS.length; i++) {
            const k = ATTR_SHARE_KEYS[i];
            if (!payload[k] && stored[k]) payload[k] = stored[k];
        }
        payload.event = eventName;
        wixWindow.trackEvent('CustomEvent', payload);
    } catch (e) {
        // Fail silently to not impact user
    }
}

/**
 * Bing SEO: site header brand text must not be an <h1> when the page already
 * has a content H1. Keep existing link/copy; demote <h1> → <p> via RichText .html.
 * Prefer #headerTxtShamrock ("Shamrock Bail Bonds"). #comp-mjimunqt and the
 * other SITE_LOGO_TEXT_IDS stay as fallbacks.
 * Thunderbolt: el.valid is undefined, so a .valid gate always skips the logo.
 * Gate on typeof el.html === 'string' instead.
 * If the logo is the only H1 (embed-only pages), leave it so the page is not H1-less.
 */
function demoteSiteLogoHeading() {
    let logoEl = null;
    let logoHtml = '';
    for (let i = 0; i < SITE_LOGO_TEXT_IDS.length; i++) {
        try {
            const el = $w(SITE_LOGO_TEXT_IDS[i]);
            if (!el || typeof el.html !== 'string' || !el.html) continue;
            if (!/<h1\b/i.test(el.html)) continue;
            logoEl = el;
            logoHtml = el.html;
            break;
        } catch (e) { /* try next id */ }
    }
    if (!logoEl) return;

    // Count other H1-bearing Rich Text on the page (exclude the logo itself).
    let otherH1 = 0;
    try {
        const texts = $w('Text');
        const list = texts && typeof texts.forEach === 'function'
            ? texts
            : (texts && typeof texts.html === 'string' ? [texts] : []);
        if (typeof list.forEach === 'function') {
            list.forEach(function (el) {
                try {
                    if (!el || typeof el.html !== 'string' || !el.html) return;
                    if (el.id && SITE_LOGO_TEXT_IDS.indexOf('#' + el.id) !== -1) return;
                    if (/<h1\b/i.test(el.html)) otherH1 += 1;
                } catch (e) { /* skip */ }
            });
        }
    } catch (e) { /* Text selector unavailable */ }

    if (otherH1 < 1) {
        console.log('[SEO] Keeping logo H1 — no other content H1 found on page');
        return;
    }

    logoEl.html = logoHtml
        .replace(/<h1\b/gi, '<p')
        .replace(/<\/h1>/gi, '</p>');
    console.log('[SEO] Demoted site logo heading to <p> (other H1 count=' + otherH1 + ')');
}

/**
 * Bing SEO: fill empty alt on Wix Image components (content images).
 * Page-background <img alt=""> is Editor-managed and is not an Image component —
 * that remains an Editor/page-background setting.
 */
function fillEmptyImageAlts() {
    const fallbackAlt = 'Shamrock Bail Bonds — Fort Myers, Florida bail bonds office';
    try {
        const images = $w('Image');
        if (!images || typeof images.forEach !== 'function') return;
        images.forEach(function (img) {
            try {
                if (!img || !img.valid) return;
                const current = typeof img.alt === 'string' ? img.alt.trim() : '';
                if (!current) {
                    img.alt = fallbackAlt;
                }
            } catch (e) { /* non-fatal per image */ }
        });
    } catch (e) { /* $w("Image") unavailable */ }
}

// =============================================================================
// WIX STUDIO LAYER (Oct 2026) — source: Studio cutover ready/velo/masterPage.js
// Element IDs from the Studio design. Every lookup is guarded (a missing ID skips
// that feature), so this is inert on the current live layout and the code above
// keeps running unchanged. Scoped in an IIFE so helper names never collide.
// Copy rules: no release-time/speed claims; Spanish line (727) 295-2245;
// "Office walk-in hours Mon–Fri 9–5 · Phones answered 24/7".
// =============================================================================
(function studioLayer() {
    /**
     * masterPage.js — Global site code (Wix Studio: Code panel > Page Code > "Global (masterPage.js)")
     * Shamrock Bail Bonds · shamrockbailbonds.biz
     *
     * Header / footer phone + text links, portal routing, optional mobile drawer,
     * optional dismissible banner, footer year, page-view + UTM tracking.
     * Every element lookup is guarded: if an ID is not on the canvas, that feature is skipped.
     */


    const PHONE_MAIN = 'tel:+12393322245';    // (239) 332-2245
    const PHONE_SPANISH = 'tel:+17272952245'; // (727) 295-2245 — public Spanish line
    const SMS_TEXT = 'sms:+12399550178';      // (239) 955-0178 — text line

    // ─── Safe element helpers ($w throws on a missing ID) ────────────────────────
    function el(id) {
        try {
            const node = $w(id);
            if (!node || (typeof node.id !== 'string' && typeof node.type !== 'string')) return null;
            return node;
        } catch (e) {
            return null;
        }
    }
    function on(id, eventName, handler) {
        const node = el(id);
        if (node && typeof node[eventName] === 'function') {
            try { node[eventName](handler); } catch (e) { /* element does not support this event */ }
        }
        return node;
    }
    function setLink(id, url, target) {
        const node = el(id);
        if (!node || !url) return null;
        if (String(url).startsWith('sms:')) {
            if (typeof node.onClick === 'function') {
                try { node.onClick(() => wixLocationFrontend.to(url)); } catch (e) { /* noop */ }
            }
            return node;
        }
        try {
            node.link = url;
            if (target) node.target = target;
        } catch (e) { /* element has no link property */ }
        return node;
    }

    $w.onReady(function () {
        initHeader();
        initMobileNav();
        initFooter();
        // page_view + UTM capture: handled once by initAnalytics() in the code above.
    });

    function initHeader() {
        setLink('#headerCallEnglish', PHONE_MAIN, '_self');
        setLink('#headerCallSpanish', PHONE_SPANISH, '_self');
        setLink('#headerTextLink', SMS_TEXT, '_self');

        on('#headerCallEnglish', 'onClick', () => trackContactEvent('call_english', 'header'));
        on('#headerCallSpanish', 'onClick', () => trackContactEvent('call_spanish', 'header'));
        on('#headerTextLink', 'onClick', () => trackContactEvent('sms_click', 'header'));

        on('#headerPortalLogin', 'onClick', () => {
            trackContactEvent('portal_login', 'header');
            wixLocationFrontend.to('/portal-landing');
        });
        on('#headerStartOnline', 'onClick', () => {
            trackContactEvent('start_online', 'header');
            wixLocationFrontend.to('/portal-landing');
        });

        const banner = el('#emergencyBanner');
        if (banner) {
            on('#closeBannerBtn', 'onClick', () => {
                try { banner.collapse(); } catch (e) { /* noop */ }
            });
        }
    }

    /** Optional custom drawer. Skip these IDs if you use the native Studio hamburger menu. */
    function initMobileNav() {
        const drawer = el('#mobileNavDrawer');
        if (!drawer) return;
        on('#mobileMenuBtn', 'onClick', () => drawer.show('fade', { duration: 250 }));
        on('#closeNavBtn', 'onClick', () => drawer.hide('fade', { duration: 200 }));
    }

    function initFooter() {
        const year = el('#footerYear');
        if (year) {
            try { year.text = String(new Date().getFullYear()); } catch (e) { /* noop */ }
        }

        setLink('#footerCallEnglish', PHONE_MAIN, '_self');
        setLink('#footerCallSpanish', PHONE_SPANISH, '_self');
        setLink('#footerTextLink', SMS_TEXT, '_self');

        on('#footerCallEnglish', 'onClick', () => trackContactEvent('call_english', 'footer'));
        on('#footerCallSpanish', 'onClick', () => trackContactEvent('call_spanish', 'footer'));
        on('#footerTextLink', 'onClick', () => trackContactEvent('sms_click', 'footer'));
    }

    function trackContactEvent(action, location) {
        try {
            if (wixWindowFrontend.trackEvent) {
                const payload = {
                    event: 'contact_click',
                    eventCategory: 'Lead Dispatch',
                    eventAction: action,
                    eventLabel: location
                };
                try {
                    const raw = session.getItem('shamrock_attribution_v1');
                    if (raw) {
                        const parsed = JSON.parse(raw);
                        const cur = (parsed && (parsed.current || parsed)) || {};
                        ['utm_source', 'utm_medium', 'utm_campaign', 'landing_county'].forEach((k) => {
                            if (cur[k] && !payload[k]) payload[k] = cur[k];
                        });
                    }
                } catch (e) { /* non-fatal */ }
                wixWindowFrontend.trackEvent('CustomEvent', payload);
            }
        } catch (err) {
            console.warn('Analytics tracking suppressed:', err.message);
        }
    }
})();
