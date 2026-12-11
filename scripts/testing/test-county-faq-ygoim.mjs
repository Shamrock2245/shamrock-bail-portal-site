/**
 * Unit & integration verification for T2: County FAQ repeater on ygoim
 * (`src/pages/Florida Counties (Item).ygoim.js`).
 *
 * Verifies:
 * 1. Reads current FloridaCounties item from dataset.
 * 2. Queries Import22 where isActive = true and (relatedPage = "/florida-bail-bonds/" + countySlug OR relatedCounty = countyName + " County"), sort sortOrder asc, limit 15.
 * 3. Preview of /florida-bail-bonds/miami-dade and /florida-bail-bonds/hillsborough shows only that county's FAQs.
 * 4. County with 0 FAQs collapses #countyFaqRepeater (comp-mvseipzo) and #text65 (comp-mvsebxpk).
 * 5. Editor default items ("Question", "Answer", "Heading 6", "Add paragraph text") never render.
 */

import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Mock global $w before importing the Velo page file
let registeredOnReady = null;
globalThis.$w = Object.assign(
    function () { return null; },
    {
        onReady(fn) {
            registeredOnReady = fn;
        }
    }
);

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === 'wix-data' || specifier === 'wix-location-frontend' || specifier === 'wix-seo-frontend' || specifier === 'wix-window-frontend') {
            return {
                url: `data:text/javascript,export default {};`,
                shortCircuit: true
            };
        }
        if (specifier === 'wix-storage') {
            return {
                url: 'data:text/javascript,export const session = { getItem(){}, setItem(){} }; export const local = { getItem(){}, setItem(){} };',
                shortCircuit: true
            };
        }
        if (specifier === 'public/attribution') {
            return {
                url: 'data:text/javascript,export function trackGa4CustomEvent(){return false;} export function readStoredAttribution(){return {};}',
                shortCircuit: true
            };
        }
        if (specifier === 'backend/county-generator') {
            return {
                url: 'data:text/javascript,export function generateCountyPage(){return Promise.resolve({success:false});}',
                shortCircuit: true
            };
        }
        if (specifier === 'public/cityHeroHeadline') {
            return {
                url: 'data:text/javascript,export function resolvePrimaryHeroH1(){return "";}',
                shortCircuit: true
            };
        }
        if (specifier === 'public/floridaCountyDirectory') {
            return {
                url: 'data:text/javascript,export function buildFloridaCountyDirectoryHtml(){return "";} export function buildLocalLinksHtml(){return "";} export const FLORIDA_CITY_PAGES=[];',
                shortCircuit: true
            };
        }
        if (specifier === 'public/aaButtonFill') {
            return {
                url: 'data:text/javascript,export function applyAaButtonFill(){return 0;} export const AA_BUTTONS={};',
                shortCircuit: true
            };
        }
        if (specifier === 'public/sanitizeLandingCopy') {
            return {
                url: 'data:text/javascript,export function softenLeeCountyPage(c){return c;} export function applyLeeDowntownBooking(v){return v||"";}',
                shortCircuit: true
            };
        }
        if (specifier === 'public/countyPulse') {
            const src = [
                'export function normalizeCountySlug(v){return String(v||"").toLowerCase();}',
                'export function fetchCountyPulse(){return Promise.resolve({ok:false,status:"empty",payload:null,slug:""});}',
                'export function formatCountyPulse(){return {summary:"",heading:"",lines:[],facts:[],bookings24h:{visible:false,text:""},bookings7d:{visible:false,text:""},bondRange:{visible:false,text:""},jail:{visible:false,text:""},courthouse:{visible:false,text:""},firstAppearance:{visible:false,text:""},office:{visible:false,text:""}};}',
                'export function verifiedFacilityFromCountyItem(){return {};}',
                'export function mergePulseFacts(facts){return Array.isArray(facts)?facts:[];}',
                'export const COUNTY_PULSE_OPTIONAL_IDS={section:"#countyPulseSection",heading:"#countyPulseHeading",text:"#countyPulseText",bookings24h:"#countyPulseBookings24h",bookings7d:"#countyPulseBookings7d",bondRange:"#countyPulseBondRange",jail:"#countyPulseJail",courthouse:"#countyPulseCourthouse",firstAppearance:"#countyPulseFirstAppearance",office:"#countyPulseOffice"};'
            ].join('');
            return {
                url: 'data:text/javascript,' + encodeURIComponent(src),
                shortCircuit: true
            };
        }
        return nextResolve(specifier, context);
    }
});

const ygoimModule = await import('../../src/pages/Florida Counties (Item).ygoim.js');
const {
    buildCountyFaqFilterTargets,
    isValidFaqRow,
    queryCountyFaqs,
    bindFaqRepeaterItem,
    initCountyFaqSection,
    refillRepeaterData,
    buildCountyFaqPageSchema
} = ygoimModule;

assert.equal(typeof registeredOnReady, 'function', '$w.onReady must be registered by ygoim page');

// Mock Import22 dataset rows
const MOCK_IMPORT22_ROWS = [
    {
        _id: 'md-2',
        title: 'Where is First Appearance held in Miami-Dade County?',
        answer: 'Under Fla. R. Crim. P. 3.130, First Appearance is held within 24 hours of arrest at the Richard E. Gerstein Justice Building in Miami.',
        isActive: true,
        sortOrder: 2,
        relatedCounty: 'Miami-Dade County',
        relatedPage: '/florida-bail-bonds/miami-dade'
    },
    {
        _id: 'md-1',
        title: 'How much is a bail bond in Miami-Dade County?',
        answer: 'Florida regulates bail bond premiums at 10% of the bond amount, with a $100 minimum per charge.',
        isActive: true,
        sortOrder: 1,
        relatedCounty: 'Miami-Dade County',
        relatedPage: ''
    },
    {
        _id: 'md-inactive',
        title: 'Inactive Miami-Dade question?',
        answer: 'Should never appear.',
        isActive: false,
        sortOrder: 0,
        relatedCounty: 'Miami-Dade County',
        relatedPage: '/florida-bail-bonds/miami-dade'
    },
    {
        _id: 'md-placeholder',
        title: 'Question',
        answer: 'Add paragraph text',
        isActive: true,
        sortOrder: 3,
        relatedCounty: 'Miami-Dade County',
        relatedPage: '/florida-bail-bonds/miami-dade'
    },
    {
        _id: 'hb-1',
        title: 'Where is the Hillsborough County jail located?',
        answer: 'Hillsborough County bookings take place at the Orient Road Jail, 1201 Orient Rd, Tampa, FL 33619.',
        isActive: true,
        sortOrder: 1,
        relatedCounty: '',
        relatedPage: '/florida-bail-bonds/hillsborough'
    },
    {
        _id: 'hb-2',
        title: 'How do I contact Shamrock Bail Bonds for a Hillsborough County arrest?',
        answer: 'Call 239-332-2245 (24/7), Español 727-295-2245, or text 239-955-0178.',
        isActive: true,
        sortOrder: 2,
        relatedCounty: 'Hillsborough County',
        relatedPage: '/florida-bail-bonds/hillsborough'
    }
];

function createMockWixData(rows) {
    class MockQuery {
        constructor(collection, filters = []) {
            this.collection = collection;
            this.filters = filters;
            this.orBranches = [];
            this.sortField = null;
            this.limitCount = 50;
        }
        eq(field, value) {
            this.filters.push({ field, value });
            return this;
        }
        or(otherQuery) {
            this.orBranches.push(otherQuery);
            return this;
        }
        ascending(field) {
            this.sortField = field;
            return this;
        }
        limit(n) {
            this.limitCount = n;
            return this;
        }
        matchesBranch(row, branch) {
            return branch.filters.every((f) => row[f.field] === f.value);
        }
        async find() {
            const branches = [this, ...this.orBranches];
            let matched = rows.filter((row) => branches.some((b) => this.matchesBranch(row, b)));
            if (this.sortField) {
                matched = matched.slice().sort((a, b) => (a[this.sortField] ?? 999) - (b[this.sortField] ?? 999));
            }
            return { items: matched.slice(0, this.limitCount) };
        }
    }
    return {
        query(collection) {
            assert.equal(collection, 'Import22', 'Must query Import22 collection');
            return new MockQuery(collection);
        }
    };
}

function createMockPageEnv(countyItem) {
    const renderedItems = [];
    let itemReadyCallback = null;

    const repeater = {
        id: 'countyFaqRepeater',
        type: '$w.Repeater',
        collapsed: false,
        // Simulate Wix Editor default items initially present
        _data: [
            { _id: 'default-1', title: 'Question', answer: 'Answer' },
            { _id: 'default-2', title: 'Heading 6', answer: 'Add paragraph text' }
        ],
        collapse() { this.collapsed = true; },
        expand() { this.collapsed = false; },
        show() { this.collapsed = false; },
        onItemReady(cb) { itemReadyCallback = cb; },
        get data() { return this._data; },
        set data(items) {
            this._data = items;
            renderedItems.length = 0;
            if (Array.isArray(items) && itemReadyCallback) {
                for (const itemData of items) {
                    const qNode = { id: 'faqQuestion', type: '$w.Text', text: 'Heading 6', collapsed: false };
                    const aNode = { id: 'faqAnswer', type: '$w.Text', text: 'Add paragraph text', collapsed: false };
                    const extraPlaceholder = { id: 'text99', type: '$w.Text', text: 'Question', collapsed: false, collapse() { this.collapsed = true; } };
                    const $item = (sel) => {
                        if (sel === '#faqQuestion') return qNode;
                        if (sel === '#faqAnswer') return aNode;
                        if (sel === 'Text') return [qNode, aNode, extraPlaceholder];
                        return null;
                    };
                    itemReadyCallback($item, itemData);
                    renderedItems.push({ qNode, aNode, extraPlaceholder });
                }
            }
        }
    };

    const heading = {
        id: 'text65',
        type: '$w.Text',
        text: 'Questions families ask',
        collapsed: false,
        collapse() { this.collapsed = true; },
        expand() { this.collapsed = false; },
        show() { this.collapsed = false; }
    };

    const dataset = {
        id: 'dynamicDataset',
        type: 'dataset',
        onReady(cb) { cb(); },
        getCurrentItem() { return countyItem; }
    };

    const $wMock = (selector) => {
        if (selector === '#countyFaqRepeater') return repeater;
        if (selector === '#text65') return heading;
        if (selector === '#dynamicDataset') return dataset;
        return null;
    };

    return { $wMock, repeater, heading, renderedItems };
}

// 1. Test Miami-Dade (/florida-bail-bonds/miami-dade)
{
    const miamiEnv = createMockPageEnv({
        countyName: 'Miami-Dade',
        countySlug: 'miami-dade'
    });
    const faqs = await initCountyFaqSection(
        miamiEnv.$wMock,
        createMockWixData(MOCK_IMPORT22_ROWS),
        { path: ['florida-bail-bonds', 'miami-dade'] }
    );
    assert.equal(faqs.length, 2, 'Miami-Dade should return exactly its 2 active non-placeholder FAQs');
    assert.equal(faqs[0]._id, 'md-1', 'Miami-Dade FAQs must be sorted by sortOrder asc');
    assert.equal(faqs[1]._id, 'md-2');
    assert.equal(miamiEnv.repeater.collapsed, false, '#countyFaqRepeater must be expanded for Miami-Dade');
    assert.equal(miamiEnv.heading.collapsed, false, '#text65 must be expanded for Miami-Dade');
    assert.equal(miamiEnv.renderedItems.length, 2);
    for (const r of miamiEnv.renderedItems) {
        assert.ok(!/^(question|answer|heading\s*\d*|add paragraph text\.?)$/i.test(r.qNode.text));
        assert.ok(!/^(question|answer|heading\s*\d*|add paragraph text\.?)$/i.test(r.aNode.text));
        assert.equal(r.extraPlaceholder.text, 'Question', 'Text outside the FAQ ids (e.g. #leeAnswerQuestion cards) must not be blanked');
    }
}

// 2. Test Hillsborough (/florida-bail-bonds/hillsborough)
{
    const hillsEnv = createMockPageEnv({
        countyName: 'Hillsborough County', // handles trailing " County" without doubling
        countySlug: 'hillsborough'
    });
    const targets = buildCountyFaqFilterTargets({
        countyName: 'Hillsborough County',
        countySlug: 'hillsborough'
    });
    assert.equal(targets.relatedCounty, 'Hillsborough County');
    assert.equal(targets.relatedPage, '/florida-bail-bonds/hillsborough');

    const faqs = await initCountyFaqSection(
        hillsEnv.$wMock,
        createMockWixData(MOCK_IMPORT22_ROWS),
        { path: ['florida-bail-bonds', 'hillsborough'] }
    );
    assert.equal(faqs.length, 2, 'Hillsborough should return only Hillsborough FAQs');
    assert.equal(faqs[0]._id, 'hb-1');
    assert.equal(faqs[1]._id, 'hb-2');
    assert.equal(hillsEnv.repeater.collapsed, false);
    assert.equal(hillsEnv.heading.collapsed, false);
}

// 3. Test county with 0 FAQs (e.g. Liberty County)
{
    const zeroEnv = createMockPageEnv({
        countyName: 'Liberty',
        countySlug: 'liberty'
    });
    const faqs = await initCountyFaqSection(
        zeroEnv.$wMock,
        createMockWixData(MOCK_IMPORT22_ROWS),
        { path: ['florida-bail-bonds', 'liberty'] }
    );
    assert.equal(faqs.length, 0, 'Liberty County should return 0 FAQs');
    assert.equal(zeroEnv.repeater.data.length, 0, 'Editor default items must be cleared on 0-FAQ county');
    assert.equal(zeroEnv.repeater.collapsed, true, '#countyFaqRepeater must be collapsed when 0 items');
    assert.equal(zeroEnv.heading.collapsed, true, '#text65 must be collapsed when 0 items');
    assert.equal(zeroEnv.renderedItems.length, 0, 'No repeater items rendered when 0 FAQs');
}

// Placeholders in the first 15 rows must not hide a later valid FAQ.
{
    const padded = [];
    for (let i = 0; i < 15; i++) {
        padded.push({
            _id: `ph-${i}`,
            title: 'Question',
            answer: 'Answer',
            isActive: true,
            sortOrder: i,
            relatedCounty: 'Liberty County',
            relatedPage: '/florida-bail-bonds/liberty'
        });
    }
    padded.push({
        _id: 'liberty-real',
        title: 'Where do I post a bond in Liberty County?',
        answer: 'Call 239-332-2245. Office walk-in hours are Mon–Fri 9–5.',
        isActive: true,
        sortOrder: 15,
        relatedCounty: 'Liberty County',
        relatedPage: '/florida-bail-bonds/liberty'
    });
    const env = createMockPageEnv({
        countyName: 'Liberty',
        countySlug: 'liberty'
    });
    const faqs = await initCountyFaqSection(
        env.$wMock,
        createMockWixData(padded),
        { path: ['florida-bail-bonds', 'liberty'] }
    );
    assert.equal(faqs.length, 1, 'A valid FAQ after 15 placeholders must still be returned');
    assert.equal(faqs[0]._id, 'liberty-real');
    assert.equal(env.repeater.collapsed, false);
}

// A dataset wipe must be reversible by clearing, then writing the FAQ rows again.
{
    const log = [];
    const repeater = {
        _data: [{ _id: 'dataset-empty' }],
        get data() { return this._data; },
        set data(items) {
            log.push(Array.isArray(items) ? items.length : -1);
            this._data = items;
        }
    };
    const items = [
        { _id: 'fm-1', title: 'Where is someone taken after an arrest in Fort Myers?', answer: 'Lee County Jail Downtown.' },
        { _id: 'fm-2', title: 'Who makes arrests in Fort Myers?', answer: 'Fort Myers Police.' }
    ];
    repeater.data = [];
    assert.equal(refillRepeaterData(repeater, items), true);
    assert.deepEqual(log.slice(-2), [0, 2], 'refill clears the repeater before writing the FAQ rows');
    assert.equal(repeater.data.length, 2);
    assert.equal(repeater.data[0].title, items[0].title);
    assert.equal(buildCountyFaqPageSchema([]), null, 'no FAQPage schema when nothing is visible');
    assert.equal(buildCountyFaqPageSchema(items).mainEntity.length, 2);
}

{
    const q = { id: 'faqQuestion', type: '$w.Text', text: 'Keep me' };
    const a = { id: 'faqAnswer', type: '$w.Text', text: 'Keep answer' };
    bindFaqRepeaterItem((sel) => {
        if (sel === '#faqQuestion') return q;
        if (sel === '#faqAnswer') return a;
        return null;
    }, { countyName: 'Lee' });
    assert.equal(q.text, 'Keep me', 'a non-FAQ dataset row must not blank the question');
    assert.equal(a.text, 'Keep answer');
}

console.log('T2 county FAQ repeater tests passed (miami-dade, hillsborough, 0-FAQ collapse, placeholder guard, no Text sweep, clear-before-refill)');
