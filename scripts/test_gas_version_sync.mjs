#!/usr/bin/env node
/**
 * Guard that backend-gas/Code.js ?action=health version constant stays
 * synchronized with .gas-config.json so live health probes verify deployments.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

test('GAS_DEPLOY_VERSION matches .gas-config.json and both health handlers use it', () => {
    const gasConfig = JSON.parse(fs.readFileSync(path.join(root, '.gas-config.json'), 'utf8'));
    const versionMatch = String(gasConfig.version || '').match(/@(\d+)\b/);
    assert.ok(versionMatch, `Expected @<number> in .gas-config.json version, got: ${gasConfig.version}`);
    const expectedVersion = `V${versionMatch[1]}`;

    const codeJs = fs.readFileSync(path.join(root, 'backend-gas/Code.js'), 'utf8');
    const constMatch = codeJs.match(/var\s+GAS_DEPLOY_VERSION\s*=\s*'([^']+)'/);
    assert.ok(constMatch, 'Missing var GAS_DEPLOY_VERSION in backend-gas/Code.js');
    assert.equal(constMatch[1], expectedVersion, 'GAS_DEPLOY_VERSION in Code.js does not match .gas-config.json');

    assert.ok(!codeJs.includes("'V470'"), 'Found stale hardcoded V470 version string in backend-gas/Code.js');
    assert.match(codeJs, /if\s*\(action === 'health'\)\s*return\s*\{\s*success:\s*true,\s*version:\s*GAS_DEPLOY_VERSION\b/);
    assert.match(codeJs, /if\s*\(action === 'health'\s*\|\|\s*action === 'healthCheck'\)\s*\{\s*return createResponse\(\{\s*success:\s*true,\s*version:\s*GAS_DEPLOY_VERSION\b/);
});
