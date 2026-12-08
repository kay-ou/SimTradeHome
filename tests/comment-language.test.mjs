import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { localizeComments } from '../demo/src/localize-comments.mjs';
import { simulateDeskRun } from '../demo/src/model.mjs';

test('all three samples translate comments and docstrings and round-trip exactly', () => {
    for (const file of ['sample-strategy.txt', 'sample-5mv.txt', 'sample-random.txt']) {
        const source = readFileSync(new URL(`../demo/src/${file}`, import.meta.url), 'utf8');
        for (const language of ['en', 'de']) {
            const localized = localizeComments(source, language);
            assert.notEqual(localized, source);
            assert.equal(localized.split('\n').length, source.split('\n').length);
            assert.equal(localizeComments(localized, 'zh'), source);
            assert.equal(localizeComments(localized, language), localized);
            assert.equal(localizeComments(localizeComments(source, 'en'), 'de'), localizeComments(source, 'de'));
        }
    }
});

test('code, runtime strings, custom comments and unsaved parameter edits remain intact', () => {
    const source = 'context.short_window = 10   # 短期均线\nlog.info("# 策略参数")\ntext = """\n简单双均线测试策略\n"""\n# my own note\n# 用户自己写的注释\n';
    const en = localizeComments(source, 'en');
    assert.ok(en.includes('context.short_window = 10   # Short moving average'));
    assert.ok(en.includes('log.info("# 策略参数")'));
    assert.ok(en.includes('text = """\n简单双均线测试策略\n"""'));
    assert.ok(en.includes('# my own note\n# 用户自己写的注释'));
    assert.equal(localizeComments(en, 'zh'), source);
});

test('comment language does not change the simulated result', () => {
    const source = readFileSync(new URL('../demo/src/sample-strategy.txt', import.meta.url), 'utf8');
    const run = code => simulateDeskRun('simple', 100000, '2023-01-01', '2025-12-31', { source: code });
    for (const language of ['en', 'de']) {
        assert.deepEqual(run(localizeComments(source, language)).equity, run(source).equity);
    }
});
