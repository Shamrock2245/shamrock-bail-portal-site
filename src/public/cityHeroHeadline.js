/**
 * Primary H1 for city landings on the Florida county template.
 * Pattern (Brendan-approved): "{City} Bail Bonds ({County} County)".
 * A city that sits in two counties can pass a second county name:
 * "{City} Bail Bonds ({County} & {Second} Counties)".
 * Jail and county pages keep their CMS headlines after legacy speed copy is rewritten.
 */

import { sanitizeFastReleaseText } from './sanitizeLandingCopy.js';

function countyLabel(countyName) {
    return String(countyName || '').replace(/\s+County$/i, '').trim();
}

/**
 * @param {string} cityName
 * @param {string} countyName County name with or without a trailing " County"
 * @param {string} [secondCountyName] Optional second county for a split city
 * @returns {string} Empty when the city or primary county is missing
 */
export function formatCityHeroHeadline(cityName, countyName, secondCountyName) {
    const city = String(cityName || '').trim();
    const county = countyLabel(countyName);
    const second = countyLabel(secondCountyName);
    if (!city || !county) return '';
    if (second && second.toLowerCase() !== county.toLowerCase()) {
        return `${city} Bail Bonds (${county} & ${second} Counties)`;
    }
    return `${city} Bail Bonds (${county} County)`;
}

/**
 * Document title for a city landing. One county keeps the existing jail title.
 * A split city names both counties and stays within a 60-character title.
 * @param {string} cityName
 * @param {string} countyName
 * @param {string} [secondCountyName]
 * @returns {string}
 */
export function formatCitySeoTitle(cityName, countyName, secondCountyName) {
    const city = String(cityName || '').trim();
    const county = countyLabel(countyName);
    const second = countyLabel(secondCountyName);
    if (!city || !county) return '';
    if (second && second.toLowerCase() !== county.toLowerCase()) {
        const titled = `${city} Bail Bonds | ${county} & ${second} | Shamrock`;
        if (titled.length <= 60) return titled;
        return `${city} Bail Bonds | ${county} & ${second}`;
    }
    return `${city} Bail Bonds | 24/7 ${county} County Jail | Shamrock`;
}

/**
 * CMS seoTitle wins on a one-county page.
 * A split city uses the generated title unless the CMS title already names the second county.
 * @param {string} cmsTitle
 * @param {string} generatedTitle
 * @param {string} [secondCountyName]
 * @returns {string}
 */
export function choosePlaceMetaTitle(cmsTitle, generatedTitle, secondCountyName) {
    const generated = String(generatedTitle || '').trim();
    const cms = String(cmsTitle || '').trim();
    const second = countyLabel(secondCountyName);
    if (!second) return cms || generated;
    if (cms && cms.toLowerCase().includes(second.toLowerCase())) return cms;
    return generated || cms;
}

/**
 * Visible hero H1. City landings always use the city pattern.
 * County and jail landings return the CMS headline after sanitizeFastReleaseText.
 * The empty fallback is "24/7 Bail Help".
 * @param {object} county Page payload from generateCountyPage
 * @returns {string}
 */
export function resolvePrimaryHeroH1(county) {
    if (!county) return '';
    if (county.landing_type === 'city') {
        const cityH1 = formatCityHeroHeadline(
            county.display_name || county.county_name,
            county.parent_county_name,
            county.parent_county_name_2
        );
        if (cityH1) return cityH1;
    }
    const fromContent = county.content && county.content.hero_headline;
    if (fromContent) return sanitizeFastReleaseText(fromContent);
    const label = county.county_name_full || county.county_name || '';
    return label ? `${label} Bail Bonds — 24/7 Bail Help` : '';
}
