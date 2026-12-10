import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

test('Chinese text belongs in language resources or fixtures, never source code', () => {
    const root = new URL('../', import.meta.url);
    const files = ['index.html', 'demo/desk.html'];
    const scan = directory => {
        for (const entry of readdirSync(new URL(directory + '/', root), { withFileTypes: true })) {
            const path = join(directory, entry.name);
            if (entry.isDirectory()) scan(path);
            else if (/\.(?:[cm]?js|jsx|ts|tsx|py|html|css|txt)$/.test(entry.name)) files.push(path);
        }
    };
    ['js', 'css', 'demo/src', 'docs', 'scripts', 'tests'].forEach(scan);
    for (const file of files) {
        assert.doesNotMatch(readFileSync(new URL(file, root), 'utf8'), /\p{Script=Han}/u, file);
    }
});
