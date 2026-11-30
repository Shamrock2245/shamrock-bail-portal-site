/**
 * City landing H1 pattern: "{City} Bail Bonds ({County} County)".
 * County and jail headlines keep CMS copy, with "24/7 Fast Release"
 * rewritten to "24/7 Bail Help". Empty fallbacks use that phrase.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
    choosePlaceMetaTitle,
    formatCityHeroHeadline,
    formatCitySeoTitle,
    resolvePrimaryHeroH1
} from '../../src/public/cityHeroHeadline.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const landings = JSON.parse(
    readFileSync(join(root, 'src/backend/data/florida-city-landings.json'), 'utf8')
).landings;

const fortMyers = landings.find((item) => item.slug === 'fort-myers');
assert.equal(fortMyers.type, 'city');
assert.equal(
    formatCityHeroHeadline(fortMyers.name, fortMyers.countyName),
    'Fort Myers Bail Bonds (Lee County)'
);
assert.equal(
    formatCityHeroHeadline('Fort Myers', 'Lee County'),
    'Fort Myers Bail Bonds (Lee County)'
);

const cities = landings.filter((item) => item.type === 'city');
assert.ok(cities.length > 1, 'expected more than one city landing');
const splitCities = cities.filter((city) => city.countyName2);
assert.deepEqual(splitCities.map((city) => city.slug), ['englewood']);
for (const city of cities) {
    const h1 = formatCityHeroHeadline(city.name, city.countyName, city.countyName2);
    const expected = city.countyName2
        ? `${city.name} Bail Bonds (${city.countyName} & ${city.countyName2} Counties)`
        : `${city.name} Bail Bonds (${city.countyName} County)`;
    assert.equal(h1, expected);
    assert.equal(h1.includes('24/7'), false);
    assert.equal(h1.includes('County County'), false);
    if (!city.countyName2) {
        assert.equal(formatCityHeroHeadline(city.name, city.countyName), expected);
        assert.equal(
            formatCitySeoTitle(city.name, city.countyName),
            `${city.name} Bail Bonds | 24/7 ${city.countyName} County Jail | Shamrock`
        );
    }
}

const englewood = cities.find((city) => city.slug === 'englewood');
assert.equal(englewood.countySlug, 'charlotte');
assert.equal(englewood.countySlug2, 'sarasota');
assert.equal(englewood.countyName2, 'Sarasota');
assert.equal(
    formatCityHeroHeadline(englewood.name, englewood.countyName, englewood.countyName2),
    'Englewood Bail Bonds (Charlotte & Sarasota Counties)'
);
assert.equal(
    formatCitySeoTitle(englewood.name, englewood.countyName),
    'Englewood Bail Bonds | 24/7 Charlotte County Jail | Shamrock'
);
const englewoodTitle = formatCitySeoTitle(
    englewood.name,
    englewood.countyName,
    englewood.countyName2
);
assert.equal(englewoodTitle, 'Englewood Bail Bonds | Charlotte & Sarasota | Shamrock');
assert.ok(englewoodTitle.length <= 60, `title length ${englewoodTitle.length}`);
assert.equal(
    choosePlaceMetaTitle(
        'Englewood Bail Bonds | 24/7 Charlotte County Jail | Shamrock',
        englewoodTitle,
        'Sarasota'
    ),
    englewoodTitle
);
assert.equal(
    choosePlaceMetaTitle(
        'Englewood Bail Bonds | Charlotte & Sarasota | Shamrock',
        englewoodTitle,
        'Sarasota'
    ),
    'Englewood Bail Bonds | Charlotte & Sarasota | Shamrock'
);
assert.equal(
    choosePlaceMetaTitle('Port Charlotte Bail Bonds | Custom', 'generated', ''),
    'Port Charlotte Bail Bonds | Custom'
);
assert.equal(choosePlaceMetaTitle('', 'generated', ''), 'generated');

assert.equal(
    resolvePrimaryHeroH1({
        landing_type: 'city',
        display_name: 'Englewood',
        county_name: 'Englewood',
        parent_county_name: 'Charlotte',
        parent_county_name_2: 'Sarasota',
        content: { hero_headline: 'Englewood Bail Bonds (Charlotte County)' }
    }),
    'Englewood Bail Bonds (Charlotte & Sarasota Counties)'
);

assert.equal(
    resolvePrimaryHeroH1({
        landing_type: 'city',
        display_name: 'Fort Myers',
        county_name: 'Fort Myers',
        parent_county_name: 'Lee',
        content: { hero_headline: 'Fort Myers Bail Bonds — 24/7 Fast Release' }
    }),
    'Fort Myers Bail Bonds (Lee County)'
);

assert.equal(
    resolvePrimaryHeroH1({
        landing_type: 'city',
        display_name: 'Cape Coral',
        parent_county_name: 'Lee',
        content: { hero_headline: 'Cape Coral Bail Bonds — 24/7 Fast Release' }
    }),
    'Cape Coral Bail Bonds (Lee County)'
);

const countyH1 = 'Lee County Bail Bonds: 24/7 Help for Families';
assert.equal(
    resolvePrimaryHeroH1({
        landing_type: 'county',
        county_name: 'Lee',
        county_name_full: 'Lee County',
        parent_county_name: 'Lee',
        content: { hero_headline: countyH1 }
    }),
    countyH1
);

const jails = landings.filter((item) => item.type === 'jail');
assert.ok(jails.length > 0, 'expected jail landings');
for (const jail of jails) {
    const jailH1 = `${jail.name} Bail Bonds — 24/7 Fast Release`;
    assert.equal(
        resolvePrimaryHeroH1({
            landing_type: 'jail',
            display_name: jail.name,
            county_name: jail.name,
            parent_county_name: jail.countyName,
            content: { hero_headline: jailH1 }
        }),
        `${jail.name} Bail Bonds — 24/7 Bail Help`
    );
}

assert.equal(
    resolvePrimaryHeroH1({
        landing_type: 'county',
        county_name: 'Collier',
        county_name_full: 'Collier County',
        content: {}
    }),
    'Collier County Bail Bonds — 24/7 Bail Help'
);

const generator = readFileSync(join(root, 'src/backend/county-generator.jsw'), 'utf8');
assert.match(generator, /landing\.type === 'city'/);
assert.match(generator, /formatCityHeroHeadline\(displayName, countyName, splitCountyName\)/);
assert.match(generator, /choosePlaceMetaTitle\(cleanValue\(cmsPlace\.seoTitle\), landingCopy\.metaTitle, splitCountyName\)/);
assert.match(generator, /parent_county_name_2: splitCountyName/);
assert.match(generator, /county\.h1Headline && \/bail\/i\.test\(county\.h1Headline\)/);

const landingsSource = readFileSync(join(root, 'src/backend/local-landings.js'), 'utf8');
assert.match(landingsSource, /formatCityHeroHeadline\(name, county, secondCounty\)/);
assert.match(landingsSource, /formatCitySeoTitle\(name, county, secondCounty\)/);
assert.match(landingsSource, /\$\{name\} Bail Bonds — 24\/7 Bail Help/);

const page = readFileSync(join(root, 'src/pages/Florida Counties (Item).ygoim.js'), 'utf8');
assert.match(page, /resolvePrimaryHeroH1\(county\)/);
assert.match(page, /resolvePrimaryHeroH1\(generatedCounty\)/);
assert.match(page, /demoteHeadingTag\(/);
assert.match(page, /county\.parent_county_name_2 && county\.seo && county\.seo\.meta_title/);
assert.match(page, /wixSeoFrontend\.setTitle\(county\.seo\.meta_title\)/);

await register('./velo-alias-hook.mjs', import.meta.url);

const { buildLandingCopy } = await import('../../src/backend/local-landings.js');
for (const city of cities) {
    const copy = buildLandingCopy(city);
    assert.equal(copy.heroHeadline, formatCityHeroHeadline(city.name, city.countyName, city.countyName2));
    assert.equal(copy.metaTitle, formatCitySeoTitle(city.name, city.countyName, city.countyName2));
    if (city.slug !== 'englewood') {
        assert.equal(copy.metaTitle.includes(city.countyName2 || '___none___'), false);
        assert.equal(copy.about.includes('split between'), false);
    }
}
const englewoodCopy = buildLandingCopy(englewood);
assert.equal(englewoodCopy.heroHeadline, 'Englewood Bail Bonds (Charlotte & Sarasota Counties)');
assert.equal(englewoodCopy.metaTitle, 'Englewood Bail Bonds | Charlotte & Sarasota | Shamrock');
assert.equal(englewoodCopy.about.includes('the rest of Charlotte County'), true);
assert.equal(englewoodCopy.about.includes('Sarasota'), false);
const portCharlotte = cities.find((city) => city.slug === 'port-charlotte');
const portCopy = buildLandingCopy(portCharlotte);
assert.equal(portCopy.heroHeadline, 'Port Charlotte Bail Bonds (Charlotte County)');
assert.equal(portCopy.metaTitle, 'Port Charlotte Bail Bonds | 24/7 Charlotte County Jail | Shamrock');
const leeJail = landings.find((item) => item.slug === 'lee-county-jail');
const jailCopy = buildLandingCopy(leeJail);
assert.equal(jailCopy.heroHeadline, 'Lee County Jail Bail Bonds — 24/7 Bail Help');
assert.equal(jailCopy.metaTitle, 'Lee County Jail Bail Bonds | 24/7 Lee County | Shamrock');

console.log(`city H1 pattern ok (${cities.length} cities, ${jails.length} jails)`);
