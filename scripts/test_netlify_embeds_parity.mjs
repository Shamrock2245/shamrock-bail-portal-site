#!/usr/bin/env node
/**
 * Guard Netlify embeds parity with src/custom-embeds/* and required
 * noindex / no-store / no-referrer / nosniff headers on private embeds.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const MIRRORED_EMBEDS = [
    ['netlify-embeds/bail-school.html', 'src/custom-embeds/bail-school-embed.html'],
    ['netlify-embeds/first-appearance.html', 'src/custom-embeds/first-appearance-embed.html'],
    ['netlify-embeds/communication-preferences.html', 'src/custom-embeds/communication-preferences-embed.html'],
];

const PRIVATE_PATHS = [
    '/defendant-dashboard.html',
    '/defendant-dashboard',
    '/indemnitor-dashboard.html',
    '/indemnitor-dashboard',
    '/portal-login.html',
    '/portal-login',
    '/communication-preferences.html',
    '/communication-preferences',
];

const REQUIRED_HEADERS = {
    'x-robots-tag': 'noindex, nofollow',
    'cache-control': 'no-store',
    'referrer-policy': 'no-referrer',
    'x-content-type-options': 'nosniff',
};

function parseNetlifyHeaders(raw) {
    const sections = new Map();
    let currentPath = null;
    for (const line of raw.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        if (!line.startsWith(' ') && !line.startsWith('\t')) {
            currentPath = trimmed;
            if (!sections.has(currentPath)) sections.set(currentPath, {});
            continue;
        }
        if (currentPath && trimmed.includes(':')) {
            const idx = trimmed.indexOf(':');
            const name = trimmed.slice(0, idx).trim().toLowerCase();
            const value = trimmed.slice(idx + 1).trim();
            sections.get(currentPath)[name] = value;
        }
    }
    return sections;
}

test('mirrored netlify-embeds stay byte-identical to src/custom-embeds', () => {
    for (const [netlifyRel, customRel] of MIRRORED_EMBEDS) {
        const netlifyBytes = fs.readFileSync(path.join(root, netlifyRel));
        const customBytes = fs.readFileSync(path.join(root, customRel));
        assert.ok(
            netlifyBytes.equals(customBytes),
            `${netlifyRel} differs from ${customRel} — sync both copies before deploying`
        );
    }
});

test('all private/auth embeds enforce noindex, no-store, no-referrer, and nosniff', () => {
    const raw = fs.readFileSync(path.join(root, 'netlify-embeds/_headers'), 'utf8');
    const sections = parseNetlifyHeaders(raw);
    for (const routePath of PRIVATE_PATHS) {
        assert.ok(sections.has(routePath), `Missing _headers section for ${routePath}`);
        const headers = sections.get(routePath);
        for (const [headerName, expectedValue] of Object.entries(REQUIRED_HEADERS)) {
            assert.equal(
                headers[headerName],
                expectedValue,
                `${routePath} header ${headerName} must equal ${expectedValue}`
            );
        }
    }
});
