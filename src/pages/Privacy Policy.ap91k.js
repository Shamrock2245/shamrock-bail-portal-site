// Privacy Policy — SEO-Enhanced
import wixSeo from 'wix-seo';

$w.onReady(function () {
    setupPageMeta();
    setTimeout(() => { setupStructuredData(); }, 0);
});

function setupPageMeta() {
    const title = 'Privacy Policy | Shamrock Bail Bonds';
    const desc = 'Shamrock Bail Bonds Privacy Policy. Learn how we collect, use, and protect your personal information. We are committed to maintaining the confidentiality of all client data.';
    const url = 'https://www.shamrockbailbonds.biz/privacy-policy';

    
    
    
}

function setupStructuredData() {
    wixSeo.setStructuredData([
        {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
                { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://www.shamrockbailbonds.biz/" },
                { "@type": "ListItem", "position": 2, "name": "Privacy Policy", "item": "https://www.shamrockbailbonds.biz/privacy-policy" }
            ]
        },
        {
            "@context": "https://schema.org",
            "@type": "WebPage",
            "name": "Privacy Policy",
            "url": "https://www.shamrockbailbonds.biz/privacy-policy",
            "description": "Privacy Policy for Shamrock Bail Bonds LLC. Details on data collection, usage, storage, and client confidentiality practices.",
            "publisher": {
                "@type": "Organization",
                "@id": "https://www.shamrockbailbonds.biz/#organization",
                "name": "Shamrock Bail Bonds"
            },
            "inLanguage": "en-US",
            "lastReviewed": "2026-03-01"
        },
        {
            "@context": "https://schema.org",
            "@type": "LocalBusiness",
            "@id": "https://www.shamrockbailbonds.biz/#organization",
            "name": "Shamrock Bail Bonds",
            "url": "https://www.shamrockbailbonds.biz",
            "logo": "https://static.wixstatic.com/media/4e4d4a_73224c172368430aa4039a16a1da5bde~mv2.png",
            "telephone": "+1-239-332-2245",
            "priceRange": "$$",
            "address": {
                "@type": "PostalAddress",
                "streetAddress": "1528 Broadway",
                "addressLocality": "Fort Myers",
                "addressRegion": "FL",
                "postalCode": "33901",
                "addressCountry": "US"
            },
            "geo": { "@type": "GeoCoordinates", "latitude": "26.6406", "longitude": "-81.8723" },
            "openingHours": "Mo-Fr 09:00-17:00",
            "openingHoursSpecification": {
                "@type": "OpeningHoursSpecification",
                "dayOfWeek": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
                "opens": "09:00", "closes": "17:00"
            },
            "contactPoint": [
                {
                    "@type": "ContactPoint",
                    "telephone": "+1-239-332-2245",
                    "contactType": "customer service",
                    "availableLanguage": ["en", "es"],
                    "hoursAvailable": {
                        "@type": "OpeningHoursSpecification",
                        "dayOfWeek": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
                        "opens": "00:00", "closes": "23:59"
                    }
                },
                {
                    "@type": "ContactPoint",
                    "telephone": "+1-727-295-2245",
                    "contactType": "customer service",
                    "availableLanguage": "es",
                    "hoursAvailable": {
                        "@type": "OpeningHoursSpecification",
                        "dayOfWeek": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
                        "opens": "00:00", "closes": "23:59"
                    }
                }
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
    ]).catch(function(e) { console.error('[SEO] Privacy Policy schema error:', e); });
}
