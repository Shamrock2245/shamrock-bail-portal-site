/**
 * Crawlable parent/child links between county, city and jail pages.
 */
import assert from 'node:assert/strict';
import {
    FLORIDA_CITY_PAGES,
    FLORIDA_COUNTY_DIRECTORY,
    buildLocalLinksHtml,
    buildHubCityDirectoryHtml
} from '../src/public/floridaCountyDirectory.js';

const countySlugs = new Set(FLORIDA_COUNTY_DIRECTORY.map((c) => c.slug));
assert.ok(FLORIDA_CITY_PAGES.length >= 36, 'city and jail pages listed');
for (const page of FLORIDA_CITY_PAGES) {
    assert.ok(countySlugs.has(page.county), `${page.slug}: parent county exists`);
    const html = buildLocalLinksHtml(page.slug);
    assert.ok(html.includes(`href="/florida-bail-bonds/${page.county}"`), `${page.slug}: links to parent county`);
    assert.ok(!html.includes(`href="/florida-bail-bonds/${page.slug}"`), `${page.slug}: no self link`);
}
const lee = buildLocalLinksHtml('lee');
for (const slug of ['cape-coral', 'fort-myers', 'lee-county-jail', 'cape-coral-pd']) {
    assert.ok(lee.includes(`/florida-bail-bonds/${slug}"`), `lee links to ${slug}`);
}
assert.equal(buildLocalLinksHtml('baker'), '', 'county without city pages returns empty');
assert.equal(buildLocalLinksHtml('not-a-page'), '');
const hub = buildHubCityDirectoryHtml();
for (const page of FLORIDA_CITY_PAGES) {
    assert.ok(hub.includes(`/florida-bail-bonds/${page.slug}"`), `hub links ${page.slug}`);
}
assert.ok(hub.indexOf('/florida-bail-bonds/fort-myers"') < hub.indexOf('/florida-bail-bonds/tampa"'), 'SWFL first');

const splitPages = FLORIDA_CITY_PAGES.filter((page) => page.county2);
assert.deepEqual(splitPages.map((page) => page.slug), ['englewood']);
assert.equal(splitPages[0].county, 'charlotte');
assert.equal(splitPages[0].county2, 'sarasota');

for (const page of FLORIDA_CITY_PAGES) {
    const html = buildLocalLinksHtml(page.slug);
    const county = FLORIDA_COUNTY_DIRECTORY.find((item) => item.slug === page.county);
    if (page.county2) continue;
    const expectedStart = `<p>${page.name} is in ${county.name} County. See <a href="/florida-bail-bonds/${page.county}">${county.name} County bail bonds</a> for county-wide jail, court and bond information.</p>`;
    assert.ok(html.startsWith(expectedStart), `${page.slug} sentence changed`);
    assert.equal(html.includes('split between'), false, page.slug);
}

const englewoodLinks = buildLocalLinksHtml('englewood');
assert.ok(englewoodLinks.startsWith(
    '<p>Englewood is split between Charlotte and Sarasota counties. See <a href="/florida-bail-bonds/charlotte">Charlotte County bail bonds</a> or <a href="/florida-bail-bonds/sarasota">Sarasota County bail bonds</a> for county-wide jail, court and bond information.</p>'
));
assert.ok(englewoodLinks.includes('<p>Other Charlotte County pages:</p>'));
assert.ok(englewoodLinks.includes('/florida-bail-bonds/port-charlotte"'));
assert.equal(englewoodLinks.includes('/florida-bail-bonds/englewood"'), false);
assert.ok(buildLocalLinksHtml('charlotte').includes('/florida-bail-bonds/englewood"'));
assert.equal(buildLocalLinksHtml('sarasota').includes('englewood'), false);
assert.ok(hub.includes('>Englewood bail bonds</a> (Charlotte County)'));

const englewoodPage = FLORIDA_CITY_PAGES.find((page) => page.slug === 'englewood');
const savedCounty2 = englewoodPage.county2;
try {
    englewoodPage.county2 = 'not-a-county';
    assert.match(buildLocalLinksHtml('englewood'), /Englewood is in Charlotte County\./);
    englewoodPage.county2 = 'charlotte';
    assert.match(buildLocalLinksHtml('englewood'), /Englewood is in Charlotte County\./);
    assert.equal(buildLocalLinksHtml('englewood').includes('split between'), false);
} finally {
    englewoodPage.county2 = savedCounty2;
}
console.log('local page links ok');
