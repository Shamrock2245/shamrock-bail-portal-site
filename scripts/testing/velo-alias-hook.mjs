/**
 * Resolve Velo `backend/` and `public/` imports for Node tests.
 * Wix does not use this hook.
 */
import { readFile } from 'node:fs/promises';

export async function resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('backend/') || specifier.startsWith('public/')) {
        const base = specifier.startsWith('backend/') ? 'backend' : 'public';
        const rel = specifier.slice(base.length + 1);
        const file = /\.[a-z0-9]+$/i.test(rel) ? rel : `${rel}.js`;
        const url = new URL(`../../src/${base}/${file}`, import.meta.url);
        return { url: url.href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
    if (url.endsWith('.json')) {
        const source = await readFile(new URL(url), 'utf8');
        return {
            format: 'module',
            source: `export default ${source};\n`,
            shortCircuit: true
        };
    }
    return nextLoad(url, context);
}
