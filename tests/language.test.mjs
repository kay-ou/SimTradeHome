import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveLanguage } from '../js/language.mjs';

test('explicit supported preference takes priority over browser languages', () => {
    assert.equal(resolveLanguage('de', ['zh-CN', 'en-US']), 'de');
});

test('regional variants resolve to the first supported browser language', () => {
    assert.equal(resolveLanguage(null, ['fr-FR', 'zh-TW', 'en-US']), 'zh');
    assert.equal(resolveLanguage(null, ['DE-at', 'zh-CN']), 'de');
    assert.equal(resolveLanguage(null, ['en-GB', 'de-DE']), 'en');
});

test('invalid stored choice follows the browser and unsupported languages fall back to English', () => {
    assert.equal(resolveLanguage('fr', ['de-DE']), 'de');
    assert.equal(resolveLanguage(null, ['fr-FR', 'ja-JP']), 'en');
    assert.equal(resolveLanguage(null, []), 'en');
});
