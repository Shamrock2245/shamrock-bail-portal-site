/**
 * Shamrock Bail Bonds — Bail School Page
 * URL: /bail-school
 *
 * ARCHITECTURE:
 *  Public UI lives in the Netlify HtmlComponent embed:
 *    https://shamrock-embeds.netlify.app/bail-school.html
 *
 *  This Velo file:
 *    1. Points #bailSchoolEmbed at the cache-busted embed URL
 *    2. Auto-resizes the iframe from embed height postMessages
 *    3. Handles newsletter interest signups from the embed
 *    4. Injects full page SEO (title/meta/OG) + Course/FAQ/Breadcrumb schema
 *
 * ELEMENT IDs (Wix Editor):
 *    #bailSchoolEmbed — HtmlComponent (URL mode)
 *
 * CATALOG SOURCE OF TRUTH:
 *    shamrock-bail-school/lib/courses.ts
 *    netlify-embeds/bail-school.html (COURSES + PROGRAMS_CONFIG)
 *
 * postMessage contract (embed → page):
 *    { type: 'setHeight'|'RESIZE', height: number }
 *    { type: 'SUBSCRIBE_EMAIL'|'bailSchoolNotify', email: string, name?: string }
 *    { type: 'EXPLORE_PROGRAMS' }
 *
 * postMessage contract (page → embed):
 *    { type: 'SUBSCRIBE_SUCCESS', email }
 *    { type: 'SUBSCRIBE_ERROR', message }
 *    { type: 'scrollToSection', sectionId }
 */

import wixSeo from 'wix-seo';
import { submitBailSchoolInterest } from 'backend/bailSchoolInterest';
import wixLocationFrontend from 'wix-location-frontend';
import wixWindowFrontend from 'wix-window-frontend';
import { session } from 'wix-storage';
import { readStoredAttribution, trackGa4CustomEvent } from 'public/attribution';
import { applyAaButtonFill, AA_BUTTONS } from 'public/aaButtonFill';
import { renderVisibleFaqs } from 'public/visibleFaq';

// ─── EMBED CONFIG ─────────────────────────────────────────────────────────────
// Bump EMBED_VERSION after every Netlify redeploy of bail-school.html
const EMBED_VERSION = '2026-10-26-20hr-pending';
const EMBED_BASE = 'https://shamrock-embeds.netlify.app/bail-school.html';
const EMBED_URL = `${EMBED_BASE}?v=${encodeURIComponent(EMBED_VERSION)}`;
const EMBED_ID = '#bailSchoolEmbed';

const PAGE_URL = 'https://www.shamrockbailbonds.biz/bail-school';
const PAGE_TITLE = 'Shamrock Bail School | 20-Hour & 120-Hour Florida Pre-Licensing';
const PAGE_DESC =
    'Florida bail bond pre-licensing is pending course approval. No price is listed for the 120-hour or 20-hour course. Call (239) 332-2245.';
const LOGO_URL = 'https://static.wixstatic.com/media/4e4d4a_73224c172368430aa4039a16a1da5bde~mv2.png';
const SCHOOL_ORIGIN = 'https://school.shamrockbailbonds.biz';

/**
 * Canonical catalog — must stay in lockstep with shamrock-bail-school/lib/courses.ts
 */
const COURSES = {
    '20hr': {
        id: '20hr',
        name: '20-Hour Correspondence Pre-Licensing',
        shortName: '20-Hour Course',
        // Pending course approval: no price, no list price, no checkout until approved.
        price: null,
        listPrice: null,
        status: 'Pending course approval',
        dashboardPath: '/dashboard/correspondence',
        paymentUrl: '',
        mode: 'online',
        workload: 'PT20H'
    },
    '120hr': {
        id: '120hr',
        name: '120-Hour Basic Certification Training',
        shortName: '120-Hour Course',
        // Pending course approval: no price, no list price, no checkout until approved.
        price: null,
        listPrice: null,
        status: 'Pending course approval',
        dashboardPath: '/dashboard/120hr',
        paymentUrl: '',
        mode: 'blended',
        workload: 'PT120H',
        scheduleUrl: `${SCHOOL_ORIGIN}/schedule`
    },
    simulator: {
        id: 'simulator',
        name: 'Bail School Flashcards & State Test Simulator Access',
        shortName: 'Simulator & Flashcard Pass',
        price: 49,
        listPrice: 99,
        dashboardPath: '/dashboard/simulator',
        paymentUrl: 'https://swipesimple.com/links/lnk_25a615b543a1260805bbbe3001a24dea',
        mode: 'online',
        workload: undefined
    }
};

// Back-compat alias used by older snippets
const COURSE_PRICES = {
    '20hr': { price: '', listPrice: '', status: COURSES['20hr'].status, paymentUrl: '' },
    '120hr': { price: '', listPrice: '', status: COURSES['120hr'].status, paymentUrl: '' },
    simulator: { price: String(COURSES.simulator.price), listPrice: String(COURSES.simulator.listPrice), paymentUrl: COURSES.simulator.paymentUrl }
};

// ─── FAQ (SEO schema — keep aligned with embed FAQ_DATA) ─────────────────────

const FAQ_DATA = [
    {
        question: 'What is Shamrock Bail School?',
        answer: 'Shamrock Bail School is the education division of Shamrock Bail Bonds. We offer Florida pre-licensing programs: a 20-Hour Correspondence Course (pending course approval) and a 120-Hour Basic Certification Training (pending course approval). The 120-hour program includes a 1-year State Exam Simulator and Bail Mentor AI pass. This page does not list a price for either course.'
    },
    {
        question: 'Do I need any prior experience?',
        answer: 'No prior industry experience is required. Both programs are designed for new students. Florida licensure still requires age 18+, a high school diploma or GED, U.S. citizenship or legal residency, and a clean background check.'
    },
    {
        question: 'How much does the 120-hour course cost?',
        answer: 'The 120-Hour Pre-Licensing Course is pending course approval. This page does not list a price. Cohort dates are at school.shamrockbailbonds.biz/schedule.'
    },
    {
        question: 'How much is the 20-Hour Correspondence Course?',
        answer: `The 20-Hour Correspondence Pre-Licensing Course is pending course approval. Pricing will be posted once the course is approved. It will be fully online and self-paced with automated FLDFS statutory time tracking.`
    },
    {
        question: 'Do I get a certificate?',
        answer: 'Yes. Completing either pre-licensing course provides an official digital certificate. The 120-Hour program prepares you to sit for the Florida DFS state licensing exam.'
    },
    {
        question: 'Can I take courses from anywhere in Florida?',
        answer: 'Yes. The 20-Hour Correspondence Course is fully online and self-paced. The 120-Hour Course uses live interactive webinars and hybrid cohorts.'
    },
    {
        question: 'Is the State Exam Simulator included?',
        answer: `Yes. The 120-Hour Course includes a Bail Mentor AI and State Exam Simulator pass. A standalone simulator pass is also available for $${COURSES.simulator.price}.`
    },
    {
        question: 'How do I become a licensed bail bondsman in Florida?',
        answer: 'Florida licensing starts with a 120-hour pre-licensing course and the Florida Department of Financial Services state exam. Florida dropped the old year-long internship requirement in 2023. Instead, a new agent must be appointed under an already established bail bond agency before they can serve as an agent-in-charge or managing agent at a single location. Our 120-Hour Basic Certification Training is pending course approval. It covers the pre-licensing curriculum and exam prep.'
    }
];

// ─── PAGE INIT ────────────────────────────────────────────────────────────────

$w.onReady(function () {
    console.log('🟢 Bail School page loading…');

    setupSeoMeta();
    setupEmbed();
    const faqsVisible = renderVisibleFaqs($w, FAQ_DATA, {
        textIds: ['#bsFaq'],
        repeaterIds: ['#bsFaqRepeater'],
        heading: 'Questions'
    });
    injectSeoSchema(faqsVisible ? FAQ_DATA : []);

    console.log('✅ Bail School page ready');
});

// ─── SEO META (page-level, not just JSON-LD) ──────────────────────────────────

function setupSeoMeta() {
    // Studio page SEO owns the title, description, canonical, and social tags.
}

// ─── EMBED SETUP ─────────────────────────────────────────────────────────────

function getEmbed() {
    try {
        return $w(EMBED_ID);
    } catch (_) {
        return null;
    }
}

function setupEmbed() {
    const embed = getEmbed();
    if (!embed) {
        console.warn(`⚠️ ${EMBED_ID} not found — add an HtmlComponent with this ID in the Wix Editor`);
        return;
    }

    try {
        // Initial height so page is usable before first postMessage
        try {
            embed.style.height = '2400px';
        } catch (_) { /* style may be locked in some contexts */ }

        embed.src = EMBED_URL;
        console.log('🔗 Bail School embed URL:', EMBED_URL);

        if (typeof embed.onMessage === 'function') {
            embed.onMessage((event) => {
                const data = normalizeMessage(event && event.data);
                if (!data || !data.type) return;

                console.log('📨 embed → page:', data.type);

                switch (data.type) {
                    case 'setHeight':
                    case 'RESIZE':
                        handleResize(data.height);
                        break;
                    case 'SUBSCRIBE_EMAIL':
                    case 'bailSchoolNotify':
                        handleEmailSubscription(data.email, data.name);
                        break;
                    case 'EXPLORE_PROGRAMS':
                        postToEmbed({ type: 'scrollToSection', sectionId: 'programs' });
                        break;
                    default:
                        // Ignore unknown types quietly (forward-compat)
                        break;
                }
            });
        } else {
            console.warn('⚠️ embed.onMessage unavailable on this HtmlComponent');
        }

    } catch (err) {
        console.error('❌ Embed setup failed:', err);
    }
}

function normalizeMessage(raw) {
    if (raw == null) return null;

    if (typeof raw === 'string') {
        try {
            return JSON.parse(raw);
        } catch (_) {
            return null;
        }
    }

    // HtmlComponent sometimes nests: { data: { type, ... } }
    if (raw.type) return raw;
    if (raw.data && typeof raw.data === 'object') {
        if (raw.data.type) return raw.data;
        // Some hosts: { data: "{\"type\":...}" }
        if (typeof raw.data === 'string') {
            try {
                return JSON.parse(raw.data);
            } catch (_) {
                return null;
            }
        }
    }
    return raw;
}

// ─── RESIZE ──────────────────────────────────────────────────────────────────

function handleResize(height) {
    const h = typeof height === 'string' ? parseFloat(height) : Number(height);
    if (!h || !isFinite(h) || h < 100) return;

    const embed = getEmbed();
    if (!embed) return;

    // Clamp: min usable viewport, max prevents runaway FAQ expansion bugs
    const px = Math.min(Math.max(Math.ceil(h), 600), 14000);

    try {
        embed.style.height = `${px}px`;
    } catch (err) {
        console.error('❌ Resize error:', err);
    }
}

// ─── EMAIL / INTEREST ────────────────────────────────────────────────────────

function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

let _subscribeInFlight = false;

async function handleEmailSubscription(email, name) {
    const cleaned = String(email || '').trim().toLowerCase();
    if (!isValidEmail(cleaned)) {
        postToEmbed({ type: 'SUBSCRIBE_ERROR', message: 'Please enter a valid email address' });
        return;
    }
    if (_subscribeInFlight) return;
    _subscribeInFlight = true;

    console.log('📧 Bail School interest:', cleaned);

    try {
        const attr = readStoredAttribution(session);
        const result = await submitBailSchoolInterest({
            email: cleaned,
            name: name || '',
            source: 'Bail School page embed',
            attribution: attr
        });
        const payload = result || {};
        const ok = payload.success === true || payload.ok === true;

        if (ok) {
            trackGa4CustomEvent(wixWindowFrontend, 'bail_school_interest_submitted', { source: 'bail-school-embed' }, session);
            postToEmbed({ type: 'SUBSCRIBE_SUCCESS', email: cleaned });
            console.log('✅ Interest saved');
        } else {
            postToEmbed({
                type: 'SUBSCRIBE_ERROR',
                message: payload.message || 'Unable to subscribe right now. Call (239) 332-2245.'
            });
        }
    } catch (err) {
        console.error('❌ Subscription error:', err);
        postToEmbed({
            type: 'SUBSCRIBE_ERROR',
            message: 'Server error. Please try again or call (239) 332-2245.'
        });
    } finally {
        _subscribeInFlight = false;
    }
}

function postToEmbed(msg) {
    const embed = getEmbed();
    if (!embed || typeof embed.postMessage !== 'function') return;
    try {
        embed.postMessage(msg);
    } catch (err) {
        console.error('❌ postMessage to embed failed:', err);
    }
}

// ─── STRUCTURED DATA ─────────────────────────────────────────────────────────

function injectSeoSchema(visibleFaqs) {
    try {
        const org = {
            '@type': 'Organization',
            name: 'Shamrock Bail Bonds',
            url: 'https://www.shamrockbailbonds.biz',
            logo: LOGO_URL,
            telephone: '+1-239-332-2245',
            sameAs: [
                'https://www.shamrockbailbonds.biz',
                SCHOOL_ORIGIN
            ]
        };

        const faqList = Array.isArray(visibleFaqs)
            ? visibleFaqs.filter((item) => item && String(item.question || '').trim() && String(item.answer || '').trim())
            : [];
        const faqSchema = faqList.length ? {
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: faqList.map((item) => ({
                '@type': 'Question',
                name: item.question,
                acceptedAnswer: {
                    '@type': 'Answer',
                    text: item.answer
                }
            }))
        } : null;

        const course20hrSchema = {
            '@context': 'https://schema.org',
            '@type': 'Course',
            name: COURSES['20hr'].name,
            description:
                'Self-paced Florida pre-licensing correspondence course with statutory time tracking, quizzes, final exam, and digital certificate. FLDFS Provider #648-FL (pending course approval).',
            provider: org,
            // No offers: the 20-Hour course is pending course approval and has no price.
            hasCourseInstance: [
                {
                    '@type': 'CourseInstance',
                    courseMode: COURSES['20hr'].mode,
                    courseWorkload: COURSES['20hr'].workload
                }
            ]
        };

        const course120hrSchema = {
            '@context': 'https://schema.org',
            '@type': 'Course',
            name: COURSES['120hr'].name,
            description:
                '120-hour Florida bail bond pre-licensing with live webinars, hybrid cohorts, and a bundled 1-year State Exam Simulator and Bail Mentor AI pass. Pending course approval. No price is listed. FLDFS Provider #648-FL (pending course approval).',
            provider: org,
            // No offers: the 120-Hour course is pending course approval and has no price or checkout.
            hasCourseInstance: [
                {
                    '@type': 'CourseInstance',
                    courseMode: COURSES['120hr'].mode,
                    courseWorkload: COURSES['120hr'].workload,
                    location: {
                        '@type': 'Place',
                        name: 'Shamrock Bail Bonds — Fort Myers',
                        address: {
                            '@type': 'PostalAddress',
                            streetAddress: '1528 Broadway',
                            addressLocality: 'Fort Myers',
                            addressRegion: 'FL',
                            postalCode: '33901',
                            addressCountry: 'US'
                        }
                    }
                }
            ]
        };

        const simulatorSchema = {
            '@context': 'https://schema.org',
            '@type': 'Course',
            name: COURSES.simulator.name,
            description:
                'Standalone 1-year pass for Bail Mentor AI, Pearson VUE–style state exam simulator, and master flashcards. Included free with 120-Hour enrollment.',
            provider: org
        };

        const eduOrgSchema = {
            '@context': 'https://schema.org',
            '@type': 'EducationalOrganization',
            name: 'Shamrock Bail School',
            url: PAGE_URL,
            description: PAGE_DESC,
            parentOrganization: org,
            address: {
                '@type': 'PostalAddress',
                streetAddress: '1528 Broadway',
                addressLocality: 'Fort Myers',
                addressRegion: 'FL',
                postalCode: '33901',
                addressCountry: 'US'
            },
            telephone: '+1-239-332-2245'
        };

        const breadcrumbSchema = {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://www.shamrockbailbonds.biz' },
                { '@type': 'ListItem', position: 2, name: 'Bail School', item: PAGE_URL }
            ]
        };

        const schemas = [
            eduOrgSchema,
            course20hrSchema,
            course120hrSchema,
            simulatorSchema,
            breadcrumbSchema
        ];
        if (faqSchema) schemas.splice(1, 0, faqSchema);
        wixSeo.setStructuredData(schemas);
        console.log('✅ Structured data injected (EduOrg, FAQ, Courses, Breadcrumb)');
    } catch (err) {
        console.error('❌ SEO schema injection error:', err);
    }
}

// Trigger Wix CLI Sync: 3
// Expose for debugging in Preview console if needed
// eslint-disable-next-line no-unused-vars
const _BAIL_SCHOOL_DEBUG = { COURSES, COURSE_PRICES, EMBED_URL, FAQ_DATA };

// =============================================================================
// WIX STUDIO LAYER (Oct 2026) — source: Studio cutover ready/velo/bail-school.js
// Element IDs from the Studio design. Every lookup is guarded (a missing ID skips
// that feature), so this is inert on the current live layout and the code above
// keeps running unchanged. Scoped in an IIFE so helper names never collide.
// Copy rules: no release-time/speed claims; Spanish line (727) 295-2245;
// "Office walk-in hours Mon–Fri 9–5 · Phones answered 24/7".
// =============================================================================
(function studioLayer() {
    /**
     * bail-school.js — Bail School (/bail-school)  [new, minimal]
     * Paste in Wix Studio: Bail School page > Code panel > page code.
     * Wires the call / text / Start Online buttons and sets both courses to
     * pending course approval with no price. Course JSON-LD has no Offer for
     * the 20-hour or 120-hour course. Missing IDs are skipped.
     * NOTE: setStructuredData replaces any structured data set in the page SEO panel.
     */


    const PHONE_MAIN = 'tel:+12393322245';
    const PHONE_SPANISH = 'tel:+17272952245';
    const SMS_TEXT = 'sms:+12399550178';

    $w.onReady(function () {
        initCtas();
        initCourses();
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

    function initCtas() {
        const callEnglish = el('#bsCallEnglish');
        setLink(callEnglish, PHONE_MAIN, '_self');
        on(callEnglish, 'onClick', () => trackEvent('call_english', 'bail-school'));

        const callSpanish = el('#bsCallSpanish');
        setLink(callSpanish, PHONE_SPANISH, '_self');
        on(callSpanish, 'onClick', () => trackEvent('call_spanish', 'bail-school'));

        const textSms = el('#bsTextSMS');
        setLink(textSms, SMS_TEXT, '_self');
        on(textSms, 'onClick', () => trackEvent('sms_click', 'bail-school'));

        on('#bsStartOnline', 'onClick', () => {
            trackEvent('start_online_click', 'bail-school');
            wixLocationFrontend.to('/portal-landing');
        });
    }

    // Neither pre-licensing course shows a price or a checkout link.
    function initCourses() {
        setText(el('#course120Price'), 'Pending course approval');
        setText(el('#course20Status'), 'Pending course approval');
        on('#course120EnrollBtn', 'onClick', () => trackEvent('course_120_interest', 'bail-school'));
        // Course JSON-LD comes from injectSeoSchema() above (single JSON-LD call per page).
    }

    function trackEvent(action, label) {
        try {
            if (wixWindowFrontend.trackEvent) {
                const payload = Object.assign({}, readStoredAttribution(session), {
                    event: 'bail_school_interaction',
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
    try { applyAaButtonFill($w, AA_BUTTONS.bailSchool); } catch (e) { /* noop */ }
});
