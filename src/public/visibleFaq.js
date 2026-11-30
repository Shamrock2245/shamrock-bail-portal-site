/**
 * Render a visible FAQ block into an existing Wix element.
 * Velo cannot create elements. A dedicated text or repeater is used when the
 * editor has added one. Otherwise the block is appended to the rich text that
 * already contains `anchor`, so the answers show on the page that is live today.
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

/**
 * $w('Text') is an array even when one Text matches, and that array has no
 * .id. Walk the elements. A single element, or a comma-separated id string
 * from an older multi-selector, is handled too.
 */
function textElements(scope) {
    const nodes = select(scope, 'Text');
    if (!nodes) return [];
    if (typeof nodes.forEach === 'function' && typeof nodes.html !== 'string') {
        const list = [];
        nodes.forEach((el) => {
            if (el) list.push(el);
        });
        return list;
    }
    if (typeof nodes.html === 'string' || typeof nodes.text === 'string') return [nodes];
    const ids = String(nodes.id || '').split(',').map((id) => id.trim()).filter(Boolean);
    const list = [];
    for (let i = 0; i < ids.length; i++) {
        const el = select(scope, '#' + ids[i].replace(/^#/, ''));
        if (el) list.push(el);
    }
    return list;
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

/**
 * @param {Function} $wFn
 * @param {Array<{question: string, answer: string}>} items
 * @param {{ textIds?: string[], repeaterIds?: string[], anchor?: string, heading?: string }} options
 * @returns {boolean}
 */
export function renderVisibleFaqs($wFn, items, options) {
    const faqs = visibleFaqItems(items);
    const opts = options || {};
    if (!faqs.length || typeof $wFn !== 'function') return false;

    const repeaters = opts.repeaterIds || [];
    for (let i = 0; i < repeaters.length; i++) {
        const repeater = select($wFn, repeaters[i]);
        if (repeater && fillRepeater(repeater, faqs)) return true;
    }

    const dedicated = opts.textIds || [];
    for (let i = 0; i < dedicated.length; i++) {
        const el = select($wFn, dedicated[i]);
        if (!el || typeof el.html !== 'string') continue;
        const next = appendFaqHtml(el.html, faqs, opts.heading);
        if (writeText(el, next)) return true;
    }

    const anchor = String(opts.anchor || '');
    if (!anchor) return false;
    const texts = textElements($wFn);
    for (let i = 0; i < texts.length; i++) {
        const el = texts[i];
        const text = typeof el.text === 'string' ? el.text : '';
        const html = typeof el.html === 'string' ? el.html : '';
        if (text.indexOf(anchor) === -1 && html.indexOf(anchor) === -1) continue;
        if (typeof el.html !== 'string') continue;
        const next = appendFaqHtml(html || ('<p>' + escapeHtml(text) + '</p>'), faqs, opts.heading);
        if (writeText(el, next)) return true;
    }
    return false;
}
