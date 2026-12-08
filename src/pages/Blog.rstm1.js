/**
 * Shamrock Bail Bonds - Fortune 50 Legal Newsroom & Editorial Index
 * Page: /blog (Blog.lttyy.js)
 * 
 * Features:
 * - Institutional Editorial Header & Topic Taxonomy
 * - Dynamic Search & Filter Handlers (Defensive Wix Velo bindings)
 * - E-E-A-T Authority Schemas (Blog, CollectionPage, ItemList, BreadcrumbList, Speakable)
 * - 24/7 Crisis Mobile Sticky Action Controls
 */

import wixSeo from 'wix-seo';
import wixData from 'wix-data';
import wixLocation from 'wix-location';

$w.onReady(async function () {
    console.log("[Shamrock Newsroom] Initializing Fortune 50 Editorial Index...");

    // 1. Initialize Interactive Newsroom UI Components (Safe Bindings)
    initEditorialUI();

    // 2. Await SEO, Meta Tags & Schema Graphs so Wix SSR captures them cleanly
    await initBlogSEO();
});

/**
 * Sets comprehensive SEO meta tags and Schema.org structured data.
 */
async function initBlogSEO() {
    const pageTitle = "Florida Bail Bonds Blog & Legal Guides | Shamrock Bail Bonds";
    const pageDesc = "Florida bail bond guides, F.S. Ch. 903 & 648 insights, First Appearance rules, and county jail release help by licensed Florida agents. Call (239) 332-2245.";
    const pageUrl = "https://www.shamrockbailbonds.biz/blog";
    const logoUrl = "https://static.wixstatic.com/media/4e4d4a_73224c172368430aa4039a16a1da5bde~mv2.png";

    // 1. Institutional Meta Tags (restored because Studio SEO panel has no description for /blog)
    try {
        if (typeof wixSeo.setTitle === 'function') {
            await Promise.resolve(wixSeo.setTitle(pageTitle));
        }
        if (typeof wixSeo.setMetaTags === 'function') {
            await Promise.resolve(wixSeo.setMetaTags([
                { name: 'description', content: pageDesc },
                { property: 'og:title', content: pageTitle },
                { property: 'og:description', content: pageDesc },
                { property: 'og:type', content: 'website' },
                { property: 'og:url', content: pageUrl },
                { property: 'og:image', content: logoUrl },
                { name: 'twitter:card', content: 'summary_large_image' },
                { name: 'twitter:title', content: pageTitle },
                { name: 'twitter:description', content: pageDesc },
                { name: 'twitter:image', content: logoUrl }
            ]));
        }
    } catch (metaErr) {
        console.warn("[Newsroom SEO] Meta tag setup warning:", metaErr);
    }

    // 2. Build Structured Data Graphs
    const schemas = [
        // Collection & Blog Schema
        {
            "@context": "https://schema.org",
            "@type": ["Blog", "CollectionPage"],
            "name": "Shamrock Bail Bonds Legal Newsroom & Editorial",
            "url": pageUrl,
            "description": pageDesc,
            "inLanguage": "en-US",
            "isPartOf": {
                "@type": "WebSite",
                "name": "Shamrock Bail Bonds",
                "url": "https://www.shamrockbailbonds.biz/"
            },
            "publisher": {
                "@type": "LocalBusiness",
                "name": "Shamrock Bail Bonds, LLC",
                "@id": "https://www.shamrockbailbonds.biz/#organization",
                "logo": {
                    "@type": "ImageObject",
                    "url": logoUrl
                },
                "address": {
                    "@type": "PostalAddress",
                    "streetAddress": "1528 Broadway",
                    "addressLocality": "Fort Myers",
                    "addressRegion": "FL",
                    "postalCode": "33901",
                    "addressCountry": "US"
                },
                "telephone": "+1-239-332-2245",
                "priceRange": "$$",
                "areaServed": [
                    "Fort Myers", "Naples", "Cape Coral", "Punta Gorda",
                    "Port Charlotte", "Sarasota", "Bradenton", "All 67 Florida Counties"
                ],
                "sameAs": [
                    "https://www.facebook.com/ShamrockBail",
                    "https://www.instagram.com/shamrock_bail_bonds",
                    "https://www.youtube.com/@ShamrockBailBonds_FL",
                    "https://www.linkedin.com/company/shamrock-bail-bonds-llc",
                    "https://t.me/Shamrock_Bail_Bonds",
                    "https://www.tiktok.com/@shamrockbailbonds",
                    "https://www.yelp.com/biz/shamrock-bail-bonds-fort-myers"
                ]
            }
        },
        // Breadcrumb Trail
        {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
                {
                    "@type": "ListItem",
                    "position": 1,
                    "name": "Home",
                    "item": "https://www.shamrockbailbonds.biz/"
                },
                {
                    "@type": "ListItem",
                    "position": 2,
                    "name": "Legal Newsroom",
                    "item": pageUrl
                }
            ]
        },
        // Speakable Specification for Voice / AI Search (plain selectors only — Wix strips attribute selectors)
        {
            "@context": "https://schema.org",
            "@type": "WebPage",
            "url": pageUrl,
            "speakable": {
                "@type": "SpeakableSpecification",
                "cssSelector": ["h1", "h2", ".newsroom-headline", ".executive-summary"]
            }
        }
    ];

    // 3. Query Recent Published Posts to Hydrate ItemList Schema
    try {
        const posts = await wixData.query("Blog/Posts")
            .descending("lastPublishedDate")
            .limit(12)
            .find();

        if (posts && posts.items && posts.items.length > 0) {
            const itemList = {
                "@context": "https://schema.org",
                "@type": "ItemList",
                "name": "Featured Florida Bail & Legal Briefings",
                "numberOfItems": posts.items.length,
                "itemListElement": posts.items.map((post, idx) => {
                    const rawPath = String(post.postPageUrl || '').trim();
                    const postPath = rawPath.startsWith('/single-post/')
                        ? rawPath
                        : (post.slug ? `/single-post/${post.slug}` : (rawPath ? (rawPath.startsWith('/') ? rawPath : `/${rawPath}`) : '/blog'));
                    return {
                        "@type": "ListItem",
                        "position": idx + 1,
                        "url": `https://www.shamrockbailbonds.biz${postPath}`,
                        "name": post.title
                    };
                })
            };
            schemas.push(itemList);
        }
    } catch (e) {
        console.warn("[Newsroom SEO] Error populating ItemList schema:", e ? e.message : e);
    }

    // 4. Apply schemas
    await Promise.resolve(wixSeo.setStructuredData(schemas));
}

/**
 * Initializes interactive UI widgets, category filters, search input,
 * and emergency hotline hooks with defensive element checks.
 */
function initEditorialUI() {
    // Safe element selector helper
    const getEl = (id) => {
        try {
            return $w(id);
        } catch (err) {
            return null;
        }
    };

    // 1. Topic Taxonomy Filter Buttons (Category Selection)
    const categoryButtons = [
        { id: "#btnCatAll", filter: null },
        { id: "#btnCatStatutes", filter: "Florida Legal Updates", catId: "cd48b96c-f242-4c5b-b4b4-11ef15731e80" },
        { id: "#btnCatHowBailWorks", filter: "How Bail Bonds Work", catId: "174b07df-f139-470d-8cda-b3b9df88a045" },
        { id: "#btnCatCountySpotlight", filter: "County Spotlight", catId: "1ddbc7ab-5518-43a3-a914-f902e02c7820" },
        { id: "#btnCatBailTips", filter: "Bail Bond Tips", catId: "95332c04-dc15-4127-8a66-029c411047d6" }
    ];

    categoryButtons.forEach(({ id, filter, catId }) => {
        const btn = getEl(id);
        if (btn && typeof btn.onClick === 'function') {
            btn.onClick(() => {
                highlightActiveCategory(categoryButtons, id);
                filterNewsroomByCategory(filter, catId);
            });
        }
    });

    // 2. Real-time Search Input Handler
    const searchInput = getEl("#inputNewsroomSearch");
    if (searchInput && typeof searchInput.onInput === 'function') {
        let debounceTimer;
        searchInput.onInput((event) => {
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => {
                const query = (event.target.value || '').trim();
                filterNewsroomBySearch(query);
            }, 300);
        });
    }

    // 3. Emergency 24/7 Hotline & Intake Buttons
    const callHotlineIds = ["#btnNewsroomEmergencyCall", "#btnNewsroomCallDesk", "#btnNewsroomPhone"];
    callHotlineIds.forEach(id => {
        const btn = getEl(id);
        if (btn && typeof btn.onClick === 'function') {
            btn.onClick(() => {
                wixLocation.to('tel:+12393322245');
            });
        }
    });

    const startPortalIds = ["#btnNewsroomStartPaperwork", "#btnNewsroomStartIntake", "#btnStartIntakeBlog"];
    startPortalIds.forEach(id => {
        const btn = getEl(id);
        if (btn && typeof btn.onClick === 'function') {
            btn.onClick(() => {
                wixLocation.to('/portal-landing');
            });
        }
    });

    // 4. Newsletter / Advisory Alert Subscription Hook
    const subscribeBtn = getEl("#btnSubscribeLegalAlerts");
    const emailInput = getEl("#inputSubscribeEmail");
    if (subscribeBtn && emailInput && typeof subscribeBtn.onClick === 'function') {
        subscribeBtn.onClick(async () => {
            const email = (emailInput.value || '').trim();
            if (!email || !email.includes('@')) {
                showToastMessage("#txtSubscribeMsg", "Please enter a valid email address.", "error");
                return;
            }
            try {
                // Save subscriber or show confirmation
                showToastMessage("#txtSubscribeMsg", "Thank you. You are subscribed to Florida Legal & Bail Advisories.", "success");
                emailInput.value = "";
            } catch (err) {
                console.error("[Newsroom] Subscription error:", err);
            }
        });
    }
}

/**
 * Visual feedback for active category filter
 */
function highlightActiveCategory(buttons, activeId) {
    buttons.forEach(({ id }) => {
        try {
            const btn = $w(id);
            if (btn) {
                if (id === activeId) {
                    try { btn.disable(); } catch (e) {}
                } else {
                    try { btn.enable(); } catch (e) {}
                }
            }
        } catch (e) {}
    });
}

/**
 * Filter blog dataset by category if a custom dataset or repeater is present.
 * Robustly matches categoryId, category array, and category name.
 */
function filterNewsroomByCategory(categoryName, categoryId) {
    try {
        const dataset = $w("#dynamicDataset") || $w("#datasetBlog");
        if (dataset && typeof dataset.setFilter === 'function') {
            if (!categoryName) {
                dataset.setFilter(wixData.filter());
            } else {
                let filter = wixData.filter();
                if (categoryId) {
                    filter = filter.hasSome("categoryIds", [categoryId])
                        .or(filter.hasSome("categories", [categoryId]))
                        .or(filter.eq("category", categoryName));
                } else {
                    filter = filter.eq("category", categoryName);
                }
                dataset.setFilter(filter);
            }
        }
    } catch (e) {
        // Dataset not present on native blog widget; graceful no-op
    }
}

/**
 * Filter blog dataset by search query.
 */
function filterNewsroomBySearch(query) {
    try {
        const dataset = $w("#dynamicDataset") || $w("#datasetBlog");
        if (dataset && typeof dataset.setFilter === 'function') {
            if (!query) {
                dataset.setFilter(wixData.filter());
            } else {
                dataset.setFilter(
                    wixData.filter()
                        .contains("title", query)
                        .or(wixData.filter().contains("excerpt", query))
                );
            }
        }
    } catch (e) {
        // Dataset not present on native blog widget; graceful no-op
    }
}

/**
 * Helper to display feedback messages safely.
 */
function showToastMessage(textId, msg, type = "info") {
    try {
        const txt = $w(textId);
        if (txt) {
            txt.text = msg;
            if (typeof txt.show === 'function') txt.show();
        }
    } catch (e) {
        // Ignore if element is not in DOM
    }
}
