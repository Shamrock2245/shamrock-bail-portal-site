/**
 * Visible FAQ copy matches the approved answers, and FAQ JSON-LD is tied to a
 * successful render. How Bail Works keeps the transfer-fee sentence and does
 * not emit an empty FAQPage.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { appendFaqHtml, renderVisibleFaqs, visibleFaqItems } from '../src/public/visibleFaq.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

const contact = read('src/pages/Contact.rvjs8.js');
const firstAppearance = read('src/pages/First Appearance.eo050.js');
const bailSchool = read('src/pages/Bail School.i7eev.js');
const howBail = read('src/pages/How Bail Works.sc4i4.js');

const approved = [
    "Shamrock Bail Bonds is at 1528 Broadway, Fort Myers, FL 33901, in downtown Fort Myers across from the Lee County Justice Center. We've been there since 2012. Office walk-in hours Mon–Fri 9–5 · Phones answered 24/7.",
    'If you have an ID, you can start online at paperwork.shamrockbailbonds.biz to scan your license and sign the paperwork electronically. Or call us 24/7 at (239) 332-2245, text (239) 955-0178, or call (727) 295-2245 for Spanish.',
    'Under Florida Rule of Criminal Procedure 3.130, a person who is arrested and held in custody gets a First Appearance hearing within 24 hours of arrest. That applies in all 67 Florida counties. At the hearing a judge reviews the charges and sets or reviews the bond.',
    "Call Shamrock Bail Bonds at (239) 332-2245 once the bond amount is set. In Florida the premium is 10% of the bond amount, with a $100 minimum per charge, and we offer payment plans. Phones are answered 24/7, and we'll start the paperwork with you as soon as you're ready.",
    "First Appearance takes place within 24 hours of arrest and focuses on bond and release conditions. The defendant doesn't enter a plea. Arraignment is a separate, later hearing where the defendant formally answers the charges. The court or the defendant's attorney can confirm when it's scheduled.",
    'Once the judge sets the bond amount at First Appearance, Shamrock Bail Bonds can begin the paperwork with you. Our office is at 1528 Broadway in Fort Myers, across from the Lee County Justice Center. We post the bond once the paperwork and premium are complete, and the jail handles the release on its own timeline.',
    'Yes. Shamrock Bail Bonds serves all 67 Florida counties and writes transfer bonds nationwide. Our Fort Myers office focuses on Southwest Florida (Lee, Collier, Charlotte, Hendry, DeSoto, Sarasota and Manatee), and we handle bonds statewide, including Orange, Hillsborough, Palm Beach, Broward and Miami-Dade. For counties outside Lee and Charlotte, a $100 transfer fee applies. It pays a licensed local agent in that county who posts the bond for us.',
    'Florida licensing starts with a 120-hour pre-licensing course and the Florida Department of Financial Services state exam. Florida dropped the old year-long internship requirement in 2023. Instead, a new agent must be appointed under an already established bail bond agency before they can serve as an agent-in-charge or managing agent at a single location. Our 120-Hour Basic Certification Training is pending course approval. It covers the pre-licensing curriculum and exam prep.',
    'For counties outside Lee and Charlotte, a $100 transfer fee applies. It pays a licensed local agent in that county who posts the bond for us.'
];

const pages = contact + firstAppearance + bailSchool + howBail;
for (const sentence of approved) {
    assert.equal(pages.includes(sentence), true, 'missing approved sentence: ' + sentence.slice(0, 60));
}

const forbidden = [
    'Ortiz Ave Core Facility',
    'call Shannon',
    'entitled to release',
    'within 21 days of arrest',
    'no probable cause',
    'may be waived at our discretion',
    'supervised internship',
    'A $100 transfer fee applies for counties outside Lee and Charlotte County.',
    '239-955-0301',
    '955-0301'
];
for (const phrase of forbidden) {
    assert.equal(pages.includes(phrase), false, 'forbidden phrase still in page copy: ' + phrase);
}

assert.equal(howBail.includes('if (faqSchema) schemas.push(faqSchema)'), true, 'How Bail Works omits an empty FAQPage');
assert.equal(contact.includes('if (faqsVisible) schemas.push(contactFaqSchema(CONTACT_FAQS))'), true);
assert.equal(firstAppearance.includes('if (faqSchema) schemas.splice(1, 0, faqSchema)'), true);
assert.equal(bailSchool.includes('if (faqSchema) schemas.splice(1, 0, faqSchema)'), true);
assert.equal(
    bailSchool.includes('Yes. The 120-Hour Course includes a Bail Mentor AI and State Exam Simulator pass. A standalone simulator pass is also available for $'),
    true,
    'simulator FAQ drops the free 1-year claim and keeps the standalone price'
);
const simulatorAnswer = 'Yes. The 120-Hour Course includes a Bail Mentor AI and State Exam Simulator pass. A standalone simulator pass is also available for $49 if you only need exam practice and flashcards.';
const courseDataAnswer = 'Yes. The 120-Hour Course includes a Bail Mentor AI and State Exam Simulator pass. A standalone simulator pass is also available for $49.';
for (const rel of [
    'src/pages/Bail School.i7eev.js',
    'netlify-embeds/bail-school.html',
    'src/custom-embeds/bail-school-embed.html',
    'src/backend/data/bailSchoolCourses.json'
]) {
    const text = read(rel);
    assert.equal(text.includes('free 1-year'), false, rel + ' still contains free 1-year');
}
assert.equal(read('src/backend/data/bailSchoolCourses.json').includes(courseDataAnswer), true);
for (const rel of ['netlify-embeds/bail-school.html', 'src/custom-embeds/bail-school-embed.html']) {
    const text = read(rel);
    const json = text.match(/"name":"Is the State Exam Simulator included\?","acceptedAnswer":\{"@type":"Answer","text":"([^"]*)"\}/);
    const visible = text.match(/q: 'Is the State Exam Simulator included\?', a: '([^']*)'/);
    assert.ok(json && visible, rel + ' simulator answer missing');
    assert.equal(json[1], simulatorAnswer, rel + ' JSON-LD');
    assert.equal(visible[1], simulatorAnswer, rel + ' visible answer');
}

const items = visibleFaqItems([
    { question: 'Where is Shamrock Bail Bonds located?', answer: 'At <1528 Broadway>.' },
    { question: ' ', answer: 'dropped' }
]);
assert.equal(items.length, 1);
const host = '<p class="font_8 wixui-rich-text__text">Shamrock Bail Bonds is licensed to serve all 67 Florida counties.</p>';
const once = appendFaqHtml(host, items, 'Questions');
const twice = appendFaqHtml(once, items, 'Questions');
assert.equal(twice, once, 'append is idempotent');
assert.equal(once.includes('Where is Shamrock Bail Bonds located?'), true);
assert.equal(once.includes('At &lt;1528 Broadway&gt;.'), true);
assert.equal(once.includes('<script'), false);

const el = {
    id: 'comp-areas',
    text: 'Shamrock Bail Bonds is licensed to serve all 67 Florida counties. No matter where the arrest occurred, we can help.',
    html: host,
    expanded: false,
    expand() { this.expanded = true; }
};
const faqItems = [
    { question: 'Where is Shamrock Bail Bonds located?', answer: "We've been there since 2012." }
];
const faqOpts = {
    textIds: ['#contactFaq'],
    repeaterIds: ['#contactFaqRepeater'],
    anchor: 'Shamrock Bail Bonds is licensed to serve all 67 Florida counties.'
};
const other = {
    id: 'comp-hours',
    text: 'Office walk-in hours Mon–Fri 9–5 · Phones answered 24/7',
    html: '<p class="font_8">Office walk-in hours Mon–Fri 9–5 · Phones answered 24/7</p>'
};
// $w('Text') is an array even for one match, and the array itself has no .id.
const asArray = (sel) => {
    if (sel === 'Text') return [other, el];
    throw new Error('missing ' + sel);
};
assert.equal(renderVisibleFaqs(asArray, faqItems, faqOpts), true);
assert.equal(el.expanded, true);
assert.equal(el.html.includes("We've been there since 2012."), true);
assert.equal(other.html.includes("We've been there since 2012."), false, 'only the anchor paragraph is extended');

el.html = host;
el.expanded = false;
const byIdString = (sel) => {
    if (sel === 'Text') return { id: 'comp-hours, comp-areas' };
    if (sel === '#comp-areas') return el;
    if (sel === '#comp-hours') return other;
    throw new Error('missing ' + sel);
};
assert.equal(renderVisibleFaqs(byIdString, faqItems, faqOpts), true);
assert.equal(el.html.includes("We've been there since 2012."), true);
assert.equal(renderVisibleFaqs(() => { throw new Error('no elements'); }, items, { anchor: 'missing anchor' }), false);

console.log('visible FAQ copy and render checks passed');
