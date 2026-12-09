import zhText from './fixtures/zh-text.json' with { type: 'json' };
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { localizeComments } from '../demo/src/localize-comments.mjs';
import { localizeStrategy } from '../demo/src/localize-strategy.mjs';
import strings from '../demo/src/strategy-strings.json' with { type: 'json' };
import { simulateDeskRun } from '../demo/src/model.mjs';

test('all three samples translate comments and docstrings and round-trip exactly', () => {
    for (const file of ['sample-strategy.txt', 'sample-5mv.txt', 'sample-random.txt']) {
        const source = readFileSync(new URL(`../demo/src/${file}`, import.meta.url), 'utf8');
        for (const language of ['zh', 'de']) {
            const localized = localizeComments(source, language);
            assert.notEqual(localized, source);
            assert.equal(localized.split('\n').length, source.split('\n').length);
            assert.equal(localizeComments(localized, 'en'), source);
            assert.equal(localizeComments(localized, language), localized);
            assert.equal(localizeComments(localizeComments(source, 'en'), 'de'), localizeComments(source, 'de'));
        }
    }
});

test('code, runtime strings, custom comments and unsaved parameter edits remain intact', () => {
    const source = zhText.customSource;
    const en = localizeComments(source, 'en');
    assert.ok(en.includes('context.short_window = 10   # Short moving average'));
    assert.ok(en.includes(zhText.customLog));
    assert.ok(en.includes(zhText.customString));
    assert.ok(en.includes(zhText.customComments));
    assert.equal(localizeComments(en, 'zh'), source);
});

test('comments and log language do not change the simulated result', () => {
    const source = readFileSync(new URL('../demo/src/sample-strategy.txt', import.meta.url), 'utf8');
    const run = code => simulateDeskRun('simple', 100000, '2023-01-01', '2025-12-31', { source: code });
    for (const language of ['zh', 'de']) {
        assert.deepEqual(run(localizeStrategy(source, language)).equity, run(source).equity);
    }
});

test('every sample log message translates and preserves formatting, edits and round trips', () => {
    const placeholders = text => text.match(/%[-+\d.]*[dfsr]|\{[^{}]*\}/g) || [];
    for (const [en, localized] of Object.entries(strings)) {
        for (const language of ['zh', 'de']) {
            assert.deepEqual(placeholders(localized[language]), placeholders(en));
            const code = `log.info(${JSON.stringify(en)})`;
            assert.equal(localizeStrategy(code, language), `log.info(${JSON.stringify(localized[language])})`);
            assert.equal(localizeStrategy(localizeStrategy(code, language), 'en'), code);
        }
    }
    for (const file of ['sample-strategy.txt', 'sample-5mv.txt', 'sample-random.txt']) {
        const source = readFileSync(new URL(`../demo/src/${file}`, import.meta.url), 'utf8').replace('short_window = 5', 'short_window = 10');
        for (const language of ['zh', 'de']) {
            const localized = localizeStrategy(source, language);
            assert.equal(localized.split('\n').length, source.split('\n').length);
            assert.equal(localizeStrategy(localized, 'en'), source);
            assert.equal(localizeStrategy(localizeStrategy(source, 'zh'), language), localized);
        }
    }
    const custom = 'log.info("User message %d", context.short_window)\nname = "Buy failed {} (order not filled)"\n# log.info("Buy failed {} (order not filled)")\ntext = """log.info("Buy failed {} (order not filled)")"""';
    assert.equal(localizeStrategy(custom, 'de'), custom);
    assert.equal(localizeStrategy("log.warning('Buy failed {} (order not filled)')", 'de'), "log.warning('Kauf fehlgeschlagen {} (Order nicht ausgeführt)')");
});
