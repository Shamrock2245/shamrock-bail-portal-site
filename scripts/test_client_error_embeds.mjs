#!/usr/bin/env node
/**
 * Guard zero-PII client-side error beacons across Netlify embeds and custom embeds.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const EMBED_SURFACES = [
  ['netlify-embeds/bail-school.html', 'embed_bail_school'],
  ['netlify-embeds/first-appearance.html', 'embed_first_appearance'],
  ['netlify-embeds/communication-preferences.html', 'embed_communication_preferences'],
  ['netlify-embeds/defendant-dashboard.html', 'embed_defendant_dashboard'],
  ['netlify-embeds/indemnitor-dashboard.html', 'embed_indemnitor_dashboard'],
  ['netlify-embeds/portal-login.html', 'embed_portal_login'],
  ['src/custom-embeds/bail-school-embed.html', 'embed_bail_school'],
  ['src/custom-embeds/first-appearance-embed.html', 'embed_first_appearance'],
  ['src/custom-embeds/communication-preferences-embed.html', 'embed_communication_preferences'],
];

test('all embeds ship zero-PII error beacon targeting leads.shamrockbailbonds.biz', () => {
  for (const [relPath, surface] of EMBED_SURFACES) {
    const absPath = path.join(root, relPath);
    const html = fs.readFileSync(absPath, 'utf8');
    assert.ok(
      html.includes('https://leads.shamrockbailbonds.biz/api/portal/client-error'),
      `${relPath} missing client-error beacon endpoint`,
    );
    assert.ok(
      html.includes(`surface: '${surface}'`),
      `${relPath} missing expected surface '${surface}'`,
    );
    assert.ok(
      html.includes("window.addEventListener('error'") && html.includes("window.addEventListener('unhandledrejection'"),
      `${relPath} missing global error listeners`,
    );
    // Extract just the beacon snippet to ensure no query/hash leakage
    const idx = html.indexOf('https://leads.shamrockbailbonds.biz/api/portal/client-error');
    const slice = html.slice(Math.max(0, idx - 650), idx + 450);
    assert.ok(!slice.includes('location.search'), `${relPath} beacon must never read location.search`);
    assert.ok(!slice.includes('location.hash'), `${relPath} beacon must never read location.hash`);
  }
});
