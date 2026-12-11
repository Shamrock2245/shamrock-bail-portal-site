#!/usr/bin/env node
/**
 * Shannon KB refresh must compare document text. A longer live copy that
 * still has the release heading is not "current" — that skip left removed
 * hour ranges in the attached ElevenLabs document.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const push = fs.readFileSync(path.join(root, 'scripts/push_shannon_agent.py'), 'utf8');

test('knowledge base refresh compares content instead of length', () => {
    assert.equal(push.includes('len(live_text) >= len(text) - 200'), false);
    assert.equal(push.includes('_kb_same_content(text, live_text)'), true);
    execFileSync('python3', ['-c', `
import importlib.util
from pathlib import Path
root = Path(${JSON.stringify(root)})
spec = importlib.util.spec_from_file_location("push_shannon_agent", root / "scripts" / "push_shannon_agent.py")
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
local = (root / "docs" / "shannon-knowledge-base.txt").read_text(encoding="utf-8")
stale = local.replace(
    "How long that takes depends on the jail and its booking process.",
    "typically 1 to 4 hours after arrest. " * 40,
    1,
)
assert "WHEN WILL MY LOVED ONE BE RELEASED?" in stale
assert len(stale) >= len(local) - 200
assert mod._kb_same_content(local, stale) is False
assert mod._kb_same_content(local, local) is True
assert mod._kb_same_content(local, "<p>" + local.replace("\\n", "<br>") + "</p>") is True
assert mod._kb_same_content(local, "") is False
print("kb content compare ok")
`], { cwd: root, stdio: 'inherit' });
});
