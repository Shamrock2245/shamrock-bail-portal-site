/**
 * Render a visible FAQ block into a dedicated Wix element.
 * Velo cannot create elements. The page fills #contactFaq, #faFaq, or #bsFaq
 * (Text) when that id is on the canvas, and returns false when it is not.
 * A wording search is not used: the live Studio pages do not expose the
 * paragraph text the old anchor scan looked for.
 * Returns true only when the questions and answers were written.
 */

function escapeHtml(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function select(scope, id) {
    try {
        const node = scope(id);
        if (!node || node.valid === false) return null;
        return node;
    } catch (e) {
        return null;
    }
}

function classOf(html, tag) {
    const match = String(html || '').match(new RegExp('<' + tag + '\\b[^>]*class="([^"]+)"', 'i'));
    return match ? match[1] : '';
}

export function visibleFaqItems(items) {
    const list = Array.isArray(items) ? items : [];
    const out = [];
    for (let i = 0; i < list.length; i++) {
        const row = list[i] || {};
        const question = String(row.question || row.title || '').trim();
        const answer = String(row.answer || '').trim();
        if (!question || !answer) continue;
        out.push({ question, answer });
    }
    return out;
}

/**
 * FAQ HTML using the host element's own theme classes.
 * The first question is the idempotency marker: a second call does not append again.
 * @param {string} existingHtml
 * @param {Array<{question: string, answer: string}>} items
 * @param {string} [heading]
 */
export function appendFaqHtml(existingHtml, items, heading) {
    const faqs = visibleFaqItems(items);
    const html = String(existingHtml || '');
    if (!faqs.length) return html;
    if (html.indexOf(faqs[0].question) !== -1) return html;
    const pClass = classOf(html, 'p') || 'font_8 wixui-rich-text__text';
    const hClass = classOf(html, 'h2') || classOf(html, 'h3') || 'font_2 wixui-rich-text__text';
    const title = String(heading || 'Questions').trim();
    let block = '<h2 class="' + hClass + '">' + escapeHtml(title) + '</h2>';
    for (let i = 0; i < faqs.length; i++) {
        block += '<h3 class="' + hClass + '">' + escapeHtml(faqs[i].question) + '</h3>';
        block += '<p class="' + pClass + '">' + escapeHtml(faqs[i].answer) + '</p>';
    }
    return html + block;
}

function expand(el) {
    try { if (typeof el.expand === 'function') el.expand(); } catch (e) { /* noop */ }
    try { if (typeof el.show === 'function') el.show(); } catch (e) { /* noop */ }
}

// Studio sizes an empty Text with a viewport scale and !important, which made
// these FAQs about 5px on a phone. Fixed px with !important opts out of that
// scale. Color stays inherited so dark and light sections both stay readable.
const FAQ_H2_STYLE = 'font-size:24px !important;line-height:1.5 !important;font-weight:700 !important;color:inherit !important;margin:0 0 12px !important;';
const FAQ_H3_STYLE = 'font-size:18px !important;line-height:1.5 !important;font-weight:700 !important;color:inherit !important;margin:16px 0 6px !important;';
const FAQ_P_STYLE = 'font-size:16px !important;line-height:1.5 !important;font-weight:400 !important;color:inherit !important;margin:0 0 16px !important;';

/**
 * FAQ HTML for a dedicated text element. Does not keep the host's old copy.
 * @param {Array<{question: string, answer: string}>} items
 * @param {string} [heading]
 */
export function buildDedicatedFaqHtml(items, heading) {
    const faqs = visibleFaqItems(items);
    if (!faqs.length) return '';
    const title = String(heading || 'Questions').trim();
    let block = '<h2 class="wixui-rich-text__text" style="' + FAQ_H2_STYLE + '">' + escapeHtml(title) + '</h2>';
    for (let i = 0; i < faqs.length; i++) {
        block += '<h3 class="wixui-rich-text__text" style="' + FAQ_H3_STYLE + '">' + escapeHtml(faqs[i].question) + '</h3>';
        block += '<p class="wixui-rich-text__text" style="' + FAQ_P_STYLE + '">' + escapeHtml(faqs[i].answer) + '</p>';
    }
    return block;
}

function plainFaq(faqs, heading) {
    const title = String(heading || 'Questions').trim();
    const lines = [title, ''];
    for (let i = 0; i < faqs.length; i++) {
        lines.push(faqs[i].question, faqs[i].answer, '');
    }
    return lines.join('\n');
}

function writeText(el, html) {
    if (!el || typeof el.html !== 'string') return false;
    try {
        el.html = html;
        if (typeof el.expand === 'function') el.expand();
        if (typeof el.show === 'function') el.show();
        return true;
    } catch (e) {
        return false;
    }
}

function fillRepeater(repeater, items) {
    if (!repeater || typeof repeater.onItemReady !== 'function') return false;
    try {
        repeater.onItemReady(($item, data) => {
            const question = String((data && (data.question || data.title)) || '').trim();
            const answer = String((data && data.answer) || '').trim();
            if (!question || !answer) return;
            const q = select($item, '#faqQuestion') || select($item, '#faqTitle');
            const a = select($item, '#faqAnswer') || select($item, '#faqBody');
            try { if (q) q.text = question; } catch (e) { /* noop */ }
            try { if (a) a.text = answer; } catch (e) { /* noop */ }
        });
        repeater.data = [];
        repeater.data = items.map((row, index) => ({
            _id: 'faq-' + (index + 1),
            question: row.question,
            title: row.question,
            answer: row.answer
        }));
        if (typeof repeater.expand === 'function') repeater.expand();
        if (typeof repeater.show === 'function') repeater.show();
        return true;
    } catch (e) {
        return false;
    }
}

function writeDedicated(el, faqs, heading) {
    const marker = faqs[0].question;
    if (typeof el.html === 'string') {
        const sized = el.html.indexOf('font-size:16px !important') !== -1 && el.html.indexOf(marker) !== -1;
        if (sized) {
            expand(el);
            return true;
        }
        return writeText(el, buildDedicatedFaqHtml(faqs, heading));
    }
    if (typeof el.text === 'string') {
        try {
            if (el.text.indexOf(marker) === -1) el.text = plainFaq(faqs, heading);
            expand(el);
            return true;
        } catch (e) {
            return false;
        }
    }
    return false;
}

/**
 * Fill a dedicated Text or Repeater by id. Options.anchor is ignored.
 * @param {Function} $wFn
 * @param {Array<{question: string, answer: string}>} items
 * @param {{ textIds?: string[], repeaterIds?: string[], heading?: string }} options
 * @returns {boolean}
 */
export function renderVisibleFaqs($wFn, items, options) {
    const faqs = visibleFaqItems(items);
    const opts = options || {};
    if (!faqs.length || typeof $wFn !== 'function') return false;

    const dedicated = opts.textIds || [];
    for (let i = 0; i < dedicated.length; i++) {
        const el = select($wFn, dedicated[i]);
        if (el && writeDedicated(el, faqs, opts.heading)) return true;
    }

    const repeaters = opts.repeaterIds || [];
    for (let i = 0; i < repeaters.length; i++) {
        const repeater = select($wFn, repeaters[i]);
        if (repeater && fillRepeater(repeater, faqs)) return true;
    }
    return false;
}
