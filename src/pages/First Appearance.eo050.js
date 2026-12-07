/**
 * Shamrock Bail Bonds — First Appearance Page (FULL page code)
 * File: first-appearance.h4fpl.js
 * URL:  /first-appearance  (router hub). /first-appearance-hub is a 404 alias.
 *
 * County pSEO pages: /first-appearance/{county-slug} (same page, slug in router data)
 *
 * This is the complete Velo page for the First Appearance hub.
 * UI is an HtmlComponent embed; this file owns routing of the embed,
 * analytics, and all crawlable SEO (title/meta/canonical/JSON-LD).
 *
 * ARCHITECTURE:
 *  Embed: https://shamrock-embeds.netlify.app/first-appearance.html
 *  Element: #firstAppearanceEmbed (HtmlComponent, URL mode)
 *
 *  Backend (backend/first-appearance-api.jsw):
 *    getFirstAppearanceSchedules({ lat, lon })
 *    trackFirstAppearanceAction(type, context)
 *    trackFirstAppearancePageView(data)
 *
 *  Router note (backend/first-appearance-router.js):
 *    Bare /first-appearance and /first-appearance/{county} ok("first-appearance", data).
 *    The thunderbolt id "h4fpl" and a third HeadOptions argument both
 *    UserCodeError on the live dispatcher (PR #39). Page code sets the title.
 *
 * postMessage from embed:
 *    setHeight | RESIZE | CTA_CLICK | FAQ_EXPAND | COUNTY_SEARCH | SCROLL_DEPTH
 */

import wixSeo from 'wix-seo';
import wixWindow from 'wix-window';
import wixLocation from 'wix-location';
import { session } from 'wix-storage';
import { readStoredAttribution } from 'public/attribution';
import { buildPaperworkLaunchpadUrl } from 'public/portal-config';
import {
    resolveFirstAppearancePath,
    faSegmentsFromFullPath,
    getFaCountyContent,
    faMarkdownToHtml,
    FA_MOBILE_HEADING_PX,
    buildFirstAppearanceSeo
} from 'public/first-appearance-seo';
import {
    getFirstAppearanceSchedules,
    trackFirstAppearanceAction,
    trackFirstAppearancePageView
} from 'backend/first-appearance-api';
import { renderVisibleFaqs } from 'public/visibleFaq';

// ─── CONSTANTS ────────────────────────────────────────────────────────────────

const EMBED_VERSION = '2026-08-06-fa-v6-focus';
const EMBED_ID = '#firstAppearanceEmbed';
// Wix Studio layout (Oct 2026): schedules-only embed. Live has no element with this
// ID, so live keeps binding #firstAppearanceEmbed and loading first-appearance.html.
const STUDIO_SCHEDULE_EMBED_ID = '#faScheduleEmbed';
const STUDIO_SCHEDULE_EMBED_FILE = 'first-appearance-schedules.html';

function isStudioScheduleEmbed(embed) {
    try { return !!embed && `#${embed.id}` === STUDIO_SCHEDULE_EMBED_ID; } catch (_) { return false; }
}

/** Build embed URL; pass ?county= when deep-linked so the iframe focuses that card. */
function buildEmbedUrl(focusSlug, embed) {
    const file = isStudioScheduleEmbed(embed) ? STUDIO_SCHEDULE_EMBED_FILE : 'first-appearance.html';
    let url = `https://shamrock-embeds.netlify.app/${file}?v=${encodeURIComponent(EMBED_VERSION)}`;
    if (focusSlug) {
        url += `&county=${encodeURIComponent(focusSlug)}`;
    }
    return url;
}

const PAGE_TITLE = 'First Appearance Hearing in Florida | Live Court Schedules | Shamrock Bail Bonds';
const PAGE_DESC =
    'Your loved one has a court date in 24 hours. Learn what happens at a First Appearance hearing in Florida, watch live court streams, and get 24/7 bail help. Serving all 67 Florida counties 24/7. Call (239) 332-2245.';
/**
 * Canonical public hub URL. The Editor SEO slug first-appearance-hub is not
 * a public route; /first-appearance-hub 404s outside this router prefix.
 */
const PAGE_URL = 'https://www.shamrockbailbonds.biz/first-appearance';
const LOGO_URL = 'https://static.wixstatic.com/media/4e4d4a_73224c172368430aa4039a16a1da5bde~mv2.png';
const OG_IMAGE = LOGO_URL;

// ─── FAQ DATA (SEO schema — mirrored inside the embed) ───────────────────────

const FAQ_DATA = [
    {
        question: 'How long after arrest is the First Appearance held in Florida?',
        answer:
            'Under Florida Rule of Criminal Procedure 3.130, a person who is arrested and held in custody gets a First Appearance hearing within 24 hours of arrest. That applies in all 67 Florida counties. At the hearing a judge reviews the charges and sets or reviews the bond.'
    },
    {
        question: "Can I attend my loved one's First Appearance hearing?",
        answer:
            'Yes. First Appearance hearings are public court proceedings. Many Florida counties — including Lee, Collier, and Hillsborough — now broadcast them live via Zoom or online streaming. Family members are encouraged to watch so they know the bond amount and can call Shamrock at (239) 332-2245.'
    },
    {
        question: 'What should the defendant say at First Appearance?',
        answer:
            'At First Appearance, the defendant should say very little. Confirm your name, state you understand your rights, and request a public defender if you cannot afford an attorney. Do NOT explain the facts of the case, offer excuses, or argue with the judge. Anything said in court can be used against you at trial.'
    },
    {
        question: 'What factors does the judge consider when setting bail at First Appearance?',
        answer:
            "Florida judges weigh multiple factors when setting bail: the nature and severity of charges, the defendant's prior criminal record, ties to the community (family, employment, length of residency), flight risk indicators, and whether the defendant poses a danger to the public. Defendants with strong local ties and no prior record typically receive lower bond amounts."
    },
    {
        question: 'What if the judge sets a high bond amount at First Appearance?',
        answer:
            "Call Shamrock Bail Bonds at (239) 332-2245 once the bond amount is set. In Florida the premium is 10% of the bond amount or $100 per charge, whichever is higher, and we offer payment plans. Phones are answered 24/7, and we'll start the paperwork with you as soon as you're ready."
    },
    {
        question: 'What is the difference between First Appearance and Arraignment?',
        answer:
            "First Appearance takes place within 24 hours of arrest and focuses on bond and release conditions. The defendant doesn't enter a plea. Arraignment is a separate, later hearing where the defendant formally answers the charges. The court or the defendant's attorney can confirm when it's scheduled."
    },
    {
        question: 'Can the bond amount be changed after First Appearance?',
        answer:
            'Yes. A defense attorney can file a Motion for Bond Reduction or Modification at any time after First Appearance. The court will schedule a bond hearing where the attorney can argue for a lower amount. While the motion is pending, Shamrock can post the current bond to avoid additional jail time.'
    },
    {
        question: "How do I find out if my loved one has a First Appearance scheduled?",
        answer:
            "Call the county jail directly where your loved one is being held — they can confirm if a First Appearance is scheduled and when. You can also search the county clerk's online docket. Shamrock Bail Bonds can look up your loved one's booking record — call (239) 332-2245 with their name and county."
    },
    {
        question: 'When can Shamrock Bail Bonds post bail after First Appearance?',
        answer:
            'Once the judge sets the bond amount at First Appearance, Shamrock Bail Bonds can begin the paperwork with you. Our office is at 1528 Broadway in Fort Myers, across from the Lee County Justice Center. We post the bond once the paperwork and premium are complete, and the jail handles the release on its own timeline.'
    },
    {
        question: 'What happens if someone misses their First Appearance?',
        answer:
            'If a defendant is in custody and misses First Appearance, it typically means the hearing was rescheduled or delayed by the facility. If the defendant is out on bail and fails to appear at any scheduled court date, the judge will issue a Failure to Appear warrant, revoke the bond, and the defendant will be re-arrested.'
    },
    {
        question: 'Does Shamrock Bail Bonds handle all Florida counties?',
        answer:
            'Yes. Shamrock Bail Bonds serves all 67 Florida counties and writes transfer bonds nationwide. Our Fort Myers office focuses on Southwest Florida (Lee, Collier, Charlotte, Hendry, DeSoto, Sarasota and Manatee), and we handle bonds statewide, including Orange, Hillsborough, Palm Beach, Broward and Miami-Dade. For counties outside Lee and Charlotte, a $100 transfer fee applies. It pays a licensed local agent in that county who posts the bond for us.'
    }
];

// ─── PAGE INIT ────────────────────────────────────────────────────────────────

$w.onReady(function () {
    console.log('🟢 First Appearance hub (h4fpl) loading…');

    // SSR: Wix renders onReady on the server (rendering cycle 1) and waits for
    // the promise onReady returns. Every wix-seo call below is collected into
    // that promise so canonical/robots/title/JSON-LD are in the raw HTML.
    const route = resolvePathRoute();
    const focusSlug = route.kind === 'unknown' ? '' : resolveFocusSlug(route);
    const shownContent = renderCountyContent(route);
    const faqsVisible = renderVisibleFaqs($w, FAQ_DATA, {
        textIds: ['#faFaq'],
        repeaterIds: ['#faFaqRepeater'],
        heading: 'Questions'
    });
    const seoWork = [setupSEO(focusSlug, faqsVisible ? FAQ_DATA : []), applyCountyUrlSeo(route, shownContent)];
    injectCrawlableCopy(focusSlug);
    setupEmbed(focusSlug);
    sendCountyData(focusSlug);
    trackPageView();

    console.log('✅ First Appearance hub ready', focusSlug ? `(focus: ${focusSlug})` : '');
    return Promise.all(seoWork);
});

/**
 * County deep-link: /first-appearance/polk  OR  /first-appearance?county=polk
 * Router only has one page (hub + embed); slug focuses that county in the grid.
 */
/**
 * Classify /first-appearance/<segment> with the shared rules.
 * Studio serves this static page for any trailing path, so page code is
 * where unknown slugs and county duplicates get their SEO tags.
 */
function resolvePathRoute() {
    try {
        // wixLocation.path is the full path, including the page slug.
        // Drop only that leading segment. Router request.path is relative
        // and is classified in first-appearance-router.js without this step.
        return resolveFirstAppearancePath(faSegmentsFromFullPath(wixLocation.path || []));
    } catch (_) {
        return resolveFirstAppearancePath([]);
    }
}

/**
 * Enabled county (FA_OWN_CONTENT_COUNTIES): put Writer's text into the
 * Studio text element #faCountyContent (and #faCountyHeading if present).
 * Synchronous in onReady so SSR includes it. Returns true only when the
 * county text is actually on the page.
 */
function isMobileFormFactor() {
    try { return wixWindow.formFactor === 'Mobile'; } catch (_) { return false; }
}

/** First Studio theme class on a tag in an element's current .html (keeps page styles). */
function themeClass(el, tagRe) {
    try {
        const html = el && typeof el.html === 'string' ? el.html : '';
        const m = html.match(new RegExp(`<(?:${tagRe})\\b[^>]*class="([^"]+)"`, 'i'));
        return m ? m[1] : '';
    } catch (_) { return ''; }
}

/**
 * Shows an enabled county's own text on the static page.
 * #faCountyContent gets Writer's body as formatted HTML (.html);
 * #faCountyHeading gets the h1 text (an H2-styled Studio element, not a true H1).
 * Returns the content object when the body was shown, else null.
 */
function renderCountyContent(route) {
    if (!route || route.kind !== 'county' || !route.inSitemap) return null;
    const content = getFaCountyContent(route.slug);
    if (!content) return null;
    let shown = false;
    let headingEl = null;
    try { headingEl = $w('#faCountyHeading'); } catch (_) { headingEl = null; }
    try {
        const body = $w('#faCountyContent');
        if (body && typeof body.html === 'string') {
            const pClass = themeClass(body, 'p');
            const hClass = themeClass(headingEl, 'h1|h2|h3|h4|h5|h6|p');
            const opts = { pClass, hClass };
            if (isMobileFormFactor()) {
                opts.h2Px = FA_MOBILE_HEADING_PX.h2;
                opts.h3Px = FA_MOBILE_HEADING_PX.h3;
            }
            body.html = faMarkdownToHtml(content.body, opts);
            if (typeof body.expand === 'function') body.expand();
            shown = true;
        }
    } catch (_) { /* element not on the Studio page */ }
    if (shown && content.h1 && headingEl && typeof headingEl.text === 'string') {
        try {
            headingEl.text = content.h1; // .text keeps the element's Studio H2 style
            if (typeof headingEl.expand === 'function') headingEl.expand();
        } catch (_) { /* optional */ }
    }
    if (!shown) console.warn('[FA] county content not shown: add text element #faCountyContent in Studio');
    return shown ? content : null;
}

function settle(p, label) {
    if (!p || typeof p.then !== 'function') return Promise.resolve();
    return p.catch((err) => console.error(`❌ SEO ${label} error:`, err));
}

/**
 * Path URLs only (/first-appearance/<segment>). The bare hub keeps the
 * Studio SEO panel title, description and canonical untouched.
 *   county, not enabled      -> canonical /first-appearance, index
 *   county, enabled + shown  -> self canonical, index, Writer's SEO title/description
 *   unknown slug             -> noindex, follow + canonical /first-appearance
 * Returns a promise that onReady returns, so SSR waits for it.
 */
function applyCountyUrlSeo(route, shownContent) {
    const seo = buildFirstAppearanceSeo(route, !!shownContent, shownContent || null);
    if (!seo) return Promise.resolve();
    try {
        const tags = [{ name: 'robots', content: seo.robots }];
        const work = [settle(wixSeo.setLinks([{ rel: 'canonical', href: seo.canonical }]), 'setLinks')];
        if (seo.title) {
            work.push(settle(wixSeo.setTitle(seo.title), 'setTitle'));
            tags.push(
                { name: 'description', content: seo.description },
                { property: 'og:title', content: seo.title },
                { property: 'og:description', content: seo.description },
                { property: 'og:url', content: seo.canonical }
            );
        }
        work.push(settle(wixSeo.setMetaTags(tags), 'setMetaTags'));
        return Promise.all(work);
    } catch (err) {
        console.error('❌ County URL SEO error:', err);
        return Promise.resolve();
    }
}

function resolveFocusSlug(route) {
    if (route && route.kind === 'county' && route.slug) return route.slug;

    try {
        const q = (wixLocation.query && (wixLocation.query.county || wixLocation.query.c)) || '';
        if (q) {
            return String(q)
                .toLowerCase()
                .trim()
                .replace(/-county$/i, '')
                .replace(/\s+county$/i, '')
                .replace(/\s+/g, '-');
        }
    } catch (_) { /* ignore */ }

    try {
        // Under custom router, path is usually ['polk'] for /first-appearance/polk
        const segs = faSegmentsFromFullPath(wixLocation.path || [])
            .map((s) => s.toLowerCase());
        if (segs.length === 1) {
            return segs[0].replace(/-county$/i, '');
        }
    } catch (_) { /* ignore */ }

    return '';
}

// ─── HTML EMBED SETUP ─────────────────────────────────────────────────────────

function firstValid(ids) {
    for (let i = 0; i < ids.length; i++) {
        try {
            const el = $w(ids[i]);
            if (el && el.valid !== false && typeof el.src !== 'undefined') return el;
        } catch (e) { /* next */ }
    }
    return null;
}

function getEmbed() {
    const studio = firstValid([STUDIO_SCHEDULE_EMBED_ID]);
    if (studio) return studio;
    const named = firstValid([
        EMBED_ID,
        '#html1',
        '#html2',
        '#htmlComponent1',
        '#htmlEmbed'
    ]);
    if (named) return named;
    try {
        const html = $w('HtmlComponent');
        if (html && html.valid !== false && typeof html.src !== 'undefined') {
            console.log('[firstAppearanceEmbed] Bound via HtmlComponent id=', html.id);
            return html;
        }
    } catch (_) { /* no HtmlComponent on page */ }
    return null;
}

function setupEmbed(focusSlug) {
    const embed = getEmbed();
    if (!embed) {
        console.warn(
            '[firstAppearanceEmbed] Not found — add HtmlComponent with ID firstAppearanceEmbed on this page'
        );
        return;
    }

    try {
        try {
            embed.style.height = isStudioScheduleEmbed(embed) ? '1200px' : '2200px';
        } catch (_) { /* style may be locked */ }

        const embedUrl = buildEmbedUrl(focusSlug, embed);
        embed.src = embedUrl;
        console.log('🔗 Embed URL set:', embedUrl);

        if (typeof embed.onMessage !== 'function') {
            console.warn('[firstAppearanceEmbed] onMessage unavailable');
            return;
        }

        embed.onMessage((event) => {
            const msg = normalizeMessage(event && event.data);
            if (!msg || !msg.type) return;

            switch (msg.type) {
                case 'setHeight':
                case 'RESIZE':
                    handleResize(msg.height);
                    break;
                case 'CTA_CLICK':
                    handleCtaClick(msg);
                    break;
                case 'FAQ_EXPAND':
                    handleFaqExpand(msg);
                    break;
                case 'COUNTY_SEARCH':
                    handleCountySearch(msg);
                    break;
                case 'SCROLL_DEPTH':
                    handleScrollDepth(msg);
                    break;
                default:
                    break;
            }
        });
    } catch (e) {
        console.warn('[firstAppearanceEmbed] setup failed:', e.message || e);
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
    if (raw.type) return raw;
    if (raw.data && typeof raw.data === 'object' && raw.data.type) return raw.data;
    return raw;
}

// ─── EMBED AUTO-RESIZE ───────────────────────────────────────────────────────

function handleResize(height) {
    const h = typeof height === 'string' ? parseFloat(height) : Number(height);
    if (!h || !isFinite(h) || h < 100) return;

    const embed = getEmbed();
    if (!embed) return;

    const px = Math.min(Math.max(Math.ceil(h), 600), 14000);
    try {
        embed.style.height = `${px}px`;
    } catch (e) {
        console.warn('Resize error:', e.message);
    }
}

// ─── SEND COUNTY DATA TO EMBED ──────────────────────────────────────────────

/**
 * Try browser geolocation so nearest counties sort first.
 * Fails soft (permission denied / timeout) → catalog falls back to tier order.
 */
async function getVisitorLocation() {
    try {
        if (typeof wixWindow.getCurrentGeolocation !== 'function') return null;
        const geo = await Promise.race([
            wixWindow.getCurrentGeolocation(),
            new Promise((_, reject) => setTimeout(() => reject(new Error('geo timeout')), 6000))
        ]);
        const lat = geo && (geo.coords ? geo.coords.latitude : geo.latitude);
        const lon = geo && (geo.coords ? geo.coords.longitude : geo.longitude);
        if (lat != null && lon != null && isFinite(Number(lat)) && isFinite(Number(lon))) {
            return { lat: Number(lat), lon: Number(lon) };
        }
    } catch (e) {
        console.log('📍 Geolocation unavailable (using SWFL-first order):', e.message || e);
    }
    return null;
}

function postCountiesToEmbed(result) {
    try {
        const embed = getEmbed();
        if (!embed || typeof embed.postMessage !== 'function') return;
        embed.postMessage({
            type: 'updateCounties',
            data: result.counties,
            sortedBy: result.sortedBy || 'tier',
            userLocation: result.userLocation || null,
            totalCounties: result.totalCounties || result.counties.length
        });
        console.log(
            `📊 Sent ${result.counties.length} county schedules to embed (sortedBy=${result.sortedBy || 'tier'})`
        );
    } catch (e) {
        console.warn('Failed to post county data to embed:', e.message);
    }
}

/** Focus a county card in the embed (query, path slug, or explicit). */
function focusCountyInEmbed(slug) {
    if (!slug) return;
    const push = () => {
        try {
            const embed = getEmbed();
            if (!embed || typeof embed.postMessage !== 'function') return;
            embed.postMessage({ type: 'focusCounty', slug });
        } catch (e) {
            console.warn('focusCounty post failed:', e.message);
        }
    };
    setTimeout(push, 800);
    setTimeout(push, 1800);
    setTimeout(push, 3200);
}

async function sendCountyData(focusSlug) {
    try {
        // 1) Immediate fetch without geo so embed gets all 67 quickly
        const initial = await getFirstAppearanceSchedules({});
        if (initial && initial.success && Array.isArray(initial.counties) && initial.counties.length > 0) {
            setTimeout(() => postCountiesToEmbed(initial), 600);
            setTimeout(() => postCountiesToEmbed(initial), 1800);
        }

        focusCountyInEmbed(focusSlug);

        // 2) Re-sort nearest-first once location is available (skip re-sort if user deep-linked a county)
        const loc = await getVisitorLocation();
        if (!loc) return;

        const near = await getFirstAppearanceSchedules({ lat: loc.lat, lon: loc.lon });
        if (near && near.success && Array.isArray(near.counties) && near.counties.length > 0) {
            postCountiesToEmbed(near);
            setTimeout(() => postCountiesToEmbed(near), 500);
            focusCountyInEmbed(focusSlug);
        }
    } catch (e) {
        console.warn('County data fetch failed (embed will use fallback data):', e.message);
    }
}

// ─── EVENT HANDLERS (from embed postMessage) ────────────────────────────────

async function handleCtaClick(msg) {
    const actionMap = {
        phone: 'phone_click',
        online: 'start_online',
        zoom: 'zoom_join',
        livestream: 'livestream_watch',
        courthouse: 'courthouse_info',
        directory: 'directory_click'
    };

    const actionType = actionMap[msg.action] || msg.action;
    console.log(`📞 CTA Click: ${actionType}`, msg.county || '');

    try {
        const attr = readStoredAttribution(session);
        await trackFirstAppearanceAction(actionType, {
            county: msg.county || null,
            buttonId: msg.buttonId || null,
            device: wixWindow.formFactor || 'Unknown',
            attribution: attr
        });

        // Educational CTA Hook: "Scan your ID and we’ll fill the forms."
        if (msg.action === 'online' || msg.action === 'paperwork' || msg.action === 'start') {
            wixLocation.to(buildPaperworkLaunchpadUrl({
                county: msg.county || '',
                source: 'wix-first-appearance',
                attribution: attr
            }));
        } else if (msg.action === 'phone') {
            wixLocation.to('tel:+12393322245');
        }
    } catch (e) {
        console.warn('CTA tracking failed:', e.message);
    }
}

async function handleFaqExpand(msg) {
    try {
        await trackFirstAppearanceAction('faq_expand', {
            question: msg.question || null,
            device: wixWindow.formFactor || 'Unknown'
        });
    } catch (e) {
        // Non-critical
    }
}

async function handleCountySearch(msg) {
    try {
        await trackFirstAppearanceAction('county_search', {
            searchTerm: msg.term || null,
            resultsCount: msg.resultsCount || 0,
            device: wixWindow.formFactor || 'Unknown'
        });
    } catch (e) {
        // Non-critical
    }
}

async function handleScrollDepth(msg) {
    try {
        await trackFirstAppearanceAction('page_scroll_depth', {
            depth: msg.depth || 0,
            device: wixWindow.formFactor || 'Unknown'
        });
    } catch (e) {
        // Non-critical
    }
}

// ─── PAGE VIEW TRACKING ──────────────────────────────────────────────────────

async function trackPageView() {
    try {
        await trackFirstAppearancePageView({
            device: wixWindow.formFactor || 'Unknown',
            referrer: wixWindow.referrer || null
        });
    } catch (e) {
        console.warn('Page view tracking failed:', e.message);
    }
}

function injectCrawlableCopy(focusSlug) {
    const pretty = focusSlug
        ? focusSlug.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
        : 'Florida';
    const intro = focusSlug
        ? `${pretty} County First Appearance is held within 24 hours of arrest under Florida Rule of Criminal Procedure 3.130. Shamrock Bail Bonds posts the bond 24/7 at (239) 332-2245.`
        : 'Florida First Appearance hearings must occur within 24 hours of arrest. Shamrock Bail Bonds covers all 67 counties. Call (239) 332-2245 once bond is set. Phones are answered 24/7.';
    const faqText = FAQ_DATA.map((f) => `${f.question} ${f.answer}`).join(' ');
    const ids = ['#seoBody', '#crawlableCopy', '#faIntro', '#pageIntro', '#textSEO'];
    for (const id of ids) {
        try {
            const el = $w(id);
            if (el && typeof el.text === 'string') {
                el.text = `${intro} ${faqText}`;
                el.expand();
                return;
            }
        } catch (e) { /* optional SEO block */ }
    }
}

// ─── SEO ──────────────────────────────────────────────────────────────────────
// Full SEO stack for Google: title, meta, canonical, OG, Twitter, JSON-LD.
// Called from onReady; the returned promise is part of what onReady returns,
// so SSR waits for it (rendering cycle 1).

function setupSEO(focusSlug, visibleFaqs) {
    try {
        let title = PAGE_TITLE;
        let desc = PAGE_DESC;
        let url = PAGE_URL;
        if (focusSlug) {
            const name = focusSlug
                .split('-')
                .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
                .join(' ');
            title = `First Appearance Hearing in ${name} County, FL | Shamrock Bail Bonds`;
            desc = `${name} County First Appearance schedule, location, and live feed if available. Serving all 67 Florida counties. Call (239) 332-2245.`;
            url = `${PAGE_URL}/${encodeURIComponent(focusSlug)}`;
        }

        

        

        

        const schemas = [
            buildBreadcrumbSchema(),
            buildArticleSchema(),
            buildBailBondServiceSchema(),
            buildLocalBusinessSchema()
        ];
        const faqSchema = buildFaqSchema(visibleFaqs);
        if (faqSchema) schemas.splice(1, 0, faqSchema);
        return wixSeo
            .setStructuredData(schemas)
            .then(() => console.log('✅ SEO: Full structured data set (h4fpl hub)', focusSlug || ''))
            .catch((err) => console.error('❌ SEO setStructuredData error:', err));
    } catch (err) {
        console.error('❌ SEO setup error:', err);
        return Promise.resolve();
    }
}

// ─── SCHEMA BUILDERS ─────────────────────────────────────────────────────────

function buildBreadcrumbSchema() {
    return {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
            {
                '@type': 'ListItem',
                position: 1,
                name: 'Home',
                item: 'https://www.shamrockbailbonds.biz/'
            },
            {
                '@type': 'ListItem',
                position: 2,
                name: 'First Appearance Hearing Guide',
                item: PAGE_URL
            }
        ]
    };
}

function buildFaqSchema(items) {
    const list = Array.isArray(items)
        ? items.filter((f) => f && String(f.question || '').trim() && String(f.answer || '').trim())
        : [];
    if (!list.length) return null;
    return {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: list.map((f) => ({
            '@type': 'Question',
            name: f.question,
            acceptedAnswer: {
                '@type': 'Answer',
                text: f.answer
            }
        }))
    };
}

function buildArticleSchema() {
    return {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: 'Florida First Appearance Hearing Guide: What Families Need to Know',
        description:
            'A complete guide to First Appearance hearings in Florida — what happens, how bail is set, and how to help get your loved one released. Includes live court stream links for multiple counties.',
        url: PAGE_URL,
        datePublished: '2024-01-15',
        dateModified: '2026-11-21',
        wordCount: 4200,
        author: {
            '@type': 'Organization',
            name: 'Shamrock Bail Bonds',
            '@id': 'https://www.shamrockbailbonds.biz/#organization'
        },
        reviewedBy: {
            '@type': 'Person',
            name: "Brendan O'Neal",
            jobTitle: 'Founder & Licensed Florida Bail Bond Agent',
            url: 'https://www.shamrockbailbonds.biz/about',
            hasCredential: {
                '@type': 'EducationalOccupationalCredential',
                credentialCategory: 'License',
                name: 'Florida Bail Bond Agent License #P139768',
                recognizedBy: {
                    '@type': 'GovernmentOrganization',
                    name: 'Florida Department of Financial Services'
                }
            }
        },
        publisher: {
            '@type': 'Organization',
            name: 'Shamrock Bail Bonds',
            logo: {
                '@type': 'ImageObject',
                url: LOGO_URL
            }
        },
        speakable: {
            '@type': 'SpeakableSpecification',
            cssSelector: ['h1', 'h2', '.section-subtitle', '.hero .subtitle']
        },
        about: [
            {
                '@type': 'Thing',
                name: 'First Appearance Hearing',
                description:
                    'The initial court proceeding within 24 hours of arrest where bail is set under Florida Rule of Criminal Procedure 3.130'
            },
            {
                '@type': 'Thing',
                name: 'Bail Bonds',
                description: "Surety bonds used to secure a defendant's release from jail pending trial"
            }
        ],
        mentions: [
            {
                '@type': 'LocalBusiness',
                '@id': 'https://www.shamrockbailbonds.biz/#organization',
                name: 'Shamrock Bail Bonds',
                url: 'https://www.shamrockbailbonds.biz/'
            },
            { '@type': 'Thing', name: 'Florida Rule of Criminal Procedure 3.130' },
            { '@type': 'Thing', name: 'Florida Statute 903' }
        ]
    };
}

function buildBailBondServiceSchema() {
    return {
        '@context': 'https://schema.org',
        '@type': 'Service',
        name: 'Shamrock Bail Bonds — First Appearance Bond Services',
        url: PAGE_URL,
        description:
            "Surety bail bond services for defendants attending First Appearance hearings across all 67 Florida counties. Phones answered 24/7. 10% statutory premium. Payment plans available.",
        provider: {
            '@type': 'LocalBusiness',
            '@id': 'https://www.shamrockbailbonds.biz/#organization',
            name: 'Shamrock Bail Bonds, LLC'
        },
        image: LOGO_URL,
        areaServed: {
            '@type': 'State',
            name: 'Florida',
            containedInPlace: { '@type': 'Country', name: 'United States' }
        },
        serviceType: 'Surety Bail Bond Service'
    };
}

function buildLocalBusinessSchema() {
    return {
        '@context': 'https://schema.org',
        '@type': 'LocalBusiness',
        '@id': 'https://www.shamrockbailbonds.biz/#organization',
        name: 'Shamrock Bail Bonds, LLC',
        image: LOGO_URL,
        logo: { '@type': 'ImageObject', url: LOGO_URL },
        telephone: '+1-239-332-2245',
        url: 'https://www.shamrockbailbonds.biz/',
        priceRange: '$$',
        openingHours: 'Mo-Fr 09:00-17:00',
        openingHoursSpecification: {
            '@type': 'OpeningHoursSpecification',
            dayOfWeek: [
                'Monday',
                'Tuesday',
                'Wednesday',
                'Thursday',
                'Friday'
            ],
            opens: '09:00',
            closes: '17:00'
        },
        contactPoint: [
            {
                '@type': 'ContactPoint',
                telephone: '+1-239-332-2245',
                contactType: 'customer service',
                availableLanguage: ['en', 'es'],
                hoursAvailable: {
                    '@type': 'OpeningHoursSpecification',
                    dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
                    opens: '00:00',
                    closes: '23:59'
                }
            },
            {
                '@type': 'ContactPoint',
                telephone: '+1-727-295-2245',
                contactType: 'customer service',
                availableLanguage: 'es',
                hoursAvailable: {
                    '@type': 'OpeningHoursSpecification',
                    dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
                    opens: '00:00',
                    closes: '23:59'
                }
            }
        ],
        address: {
            '@type': 'PostalAddress',
            streetAddress: '1528 Broadway',
            addressLocality: 'Fort Myers',
            addressRegion: 'FL',
            postalCode: '33901',
            addressCountry: 'US'
        },
        geo: {
            '@type': 'GeoCoordinates',
            latitude: 26.6406,
            longitude: -81.8723
        },
        areaServed: [
            { '@type': 'State', name: 'Florida' },
            { '@type': 'AdministrativeArea', name: 'Lee County' },
            { '@type': 'AdministrativeArea', name: 'Collier County' },
            { '@type': 'AdministrativeArea', name: 'Charlotte County' },
            { '@type': 'AdministrativeArea', name: 'Hendry County' },
            { '@type': 'AdministrativeArea', name: 'DeSoto County' },
            { '@type': 'AdministrativeArea', name: 'Manatee County' },
            { '@type': 'AdministrativeArea', name: 'Sarasota County' }
        ],
        sameAs: [
            'https://www.facebook.com/ShamrockBail',
            'https://www.instagram.com/shamrock_bail_bonds',
            'https://www.youtube.com/@ShamrockBailBonds_FL',
            'https://www.linkedin.com/company/shamrock-bail-bonds-llc',
            'https://t.me/Shamrock_Bail_Bonds',
            'https://www.tiktok.com/@shamrockbailbonds',
            'https://www.yelp.com/biz/shamrock-bail-bonds-fort-myers'
        ]
    };
}

// =============================================================================
// WIX STUDIO LAYER (Oct 2026) — source: Studio cutover ready/velo/first-appearance.js
// Element IDs from the Studio design. Every lookup is guarded (a missing ID skips
// that feature), so this is inert on the current live layout and the code above
// keeps running unchanged. Scoped in an IIFE so helper names never collide.
// Copy rules: no release-time/speed claims; Spanish line (727) 295-2245;
// "Office walk-in hours Mon–Fri 9–5 · Phones answered 24/7".
// =============================================================================
(function studioLayer() {
    /**
     * first-appearance.js — First Appearance schedules (/first-appearance)
     * Paste in Wix Studio: First Appearance page > Code panel > page code.
     *
     * Loads the statewide list from backend/first-appearance-api.jsw (unchanged).
     * Changes: every lookup guarded; repeater _id values sanitized; the watch button gets a
     * real link that opens in a new tab (openModal cannot open outside URLs); optional
     * #scheduleSpinner shows while the list loads (spinner only, no loading text).
     */


    let scheduleRows = [];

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

    function safeId(value, index) {
        const id = String(value || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
        return id || `county-${index + 1}`;
    }

    function toRepeaterRow(county, index) {
        const name = county.name || 'Florida county';
        const circuit = county.circuit ? `${county.circuit} · ${name}` : name;
        return {
            _id: safeId(county.slug || name, index),
            circuit: circuit,
            counties: name,
            weekdays: county.schedule || 'Call (239) 332-2245 for today’s courtroom time.',
            weekends: 'Weekend and holiday times are listed when the court publishes them. Call (239) 332-2245 to confirm.',
            location: county.location || '',
            zoomLink: /^https?:\/\//i.test(county.liveUrl || '') ? county.liveUrl : '',
            notes: county.notes || ''
        };
    }

    $w.onReady(async function () {
        const repeater = el('#repeaterSchedules');
        const searchInput = el('#searchCountyInput');
        const spinner = el('#scheduleSpinner');
        if (!repeater) return;

        call(spinner, 'show');
        try {
            const result = await getFirstAppearanceSchedules();
            const counties = result && result.success && Array.isArray(result.counties) ? result.counties : [];
            const seen = {};
            scheduleRows = counties.map(toRepeaterRow).map((row) => {
                // _id must be unique
                if (seen[row._id]) row._id = `${row._id}-${++seen[row._id]}`; else seen[row._id] = 1;
                return row;
            });
        } catch (err) {
            console.error('First appearance list failed:', err);
            scheduleRows = [];
        } finally {
            call(spinner, 'hide');
        }

        // onItemReady is registered once, before the first data assignment.
        repeater.onItemReady(($item, itemData) => {
            setText(itemEl($item, '#textCircuitTitle'), itemData.circuit);
            setText(itemEl($item, '#textCountiesList'), itemData.counties);
            setText(itemEl($item, '#textWeekdaysTime'), itemData.weekdays);
            setText(itemEl($item, '#textWeekendsTime'), itemData.weekends);
            setText(itemEl($item, '#textCourtLocation'), itemData.location);
            setText(itemEl($item, '#textScheduleNotes'), itemData.notes);

            const watchBtn = itemEl($item, '#btnOpenZoomLink');
            if (watchBtn) {
                if (itemData.zoomLink) {
                    setLink(watchBtn, itemData.zoomLink, '_blank');
                    call(watchBtn, 'expand');
                } else {
                    call(watchBtn, 'collapse');
                }
            }
        });

        function populateRepeater(data) {
            try { repeater.data = data; } catch (e) { console.warn('Schedule repeater skipped:', e.message); }
            const noResultsBox = el('#noResultsBox');
            call(noResultsBox, data.length === 0 ? 'expand' : 'collapse');
        }

        populateRepeater(scheduleRows);

        if (searchInput) {
            on(searchInput, 'onInput', () => {
                const query = String(searchInput.value || '').toLowerCase().trim();
                if (!query) {
                    populateRepeater(scheduleRows);
                    return;
                }
                populateRepeater(scheduleRows.filter((item) =>
                    item.circuit.toLowerCase().includes(query) ||
                    item.counties.toLowerCase().includes(query) ||
                    item.location.toLowerCase().includes(query) ||
                    item.weekdays.toLowerCase().includes(query)
                ));
            });
            on('#clearFilterBtn', 'onClick', () => {
                try { searchInput.value = ''; } catch (e) { /* noop */ }
                populateRepeater(scheduleRows);
            });
        }
    });
})();
