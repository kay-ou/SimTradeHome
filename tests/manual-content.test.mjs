import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('handbook locales cover the same chapters, steps and controls without missing translations', () => {
    const locales = ['zh', 'en', 'de'].map(l => JSON.parse(readFileSync(new URL(`../docs/content.${l}.json`, import.meta.url), 'utf8')));
    const [base] = locales;
    assert.equal(base.chapters.length, 20);
    for (const d of locales) {
        assert.deepEqual(Object.keys(d.ui).sort(), Object.keys(base.ui).sort());
        assert.deepEqual(d.chapters.map(c => c.id), base.chapters.map(c => c.id));
        for (const [index, c] of d.chapters.entries()) {
            assert.equal(c.parts.length, base.chapters[index].parts.length);
            assert.ok(c.fields.length && c.issues.length);
            for (const id of c.related) assert.ok(d.chapters.some(c => c.id === id));
            for (const [partIndex, p] of c.parts.entries()) {
                for (const key of ['title', 'body', 'expected', 'caution']) assert.ok(p[key]?.trim());
                assert.deepEqual(p.tasks.map(({ event, selector }) => ({ event, selector })), base.chapters[index].parts[partIndex].tasks.map(({ event, selector }) => ({ event, selector })));
                for (const task of p.tasks) assert.ok(task.label?.trim());
            }
        }
        for (const id of ['lowcode', 'market']) assert.equal(d.chapters.find(c => c.id === id).availability, 'disabled');
    }
    for (const d of locales.slice(1)) assert.doesNotMatch(JSON.stringify(d.chapters), /\p{Script=Han}/u);
});
