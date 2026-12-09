import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { updateDemoParameter, validateDemoParameters } from '../demo/src/model.mjs';

const source = 'context.short_window = 5\ncontext.long_window = 20';

test('shipped strategies have valid supported parameters', async () => {
    for (const [strategy, file] of [['simple', 'sample-strategy.txt'], ['5mv', 'sample-5mv.txt'], ['random', 'sample-random.txt']]) {
        const code = await readFile(new URL(`../demo/src/${file}`, import.meta.url), 'utf8');
        assert.deepEqual(validateDemoParameters(strategy, code).errors, []);
    }
});

test('invalid literals report the parameter instead of silently using a fallback', () => {
    for (const value of ['0', '61', '-1', '1.5', '5 + 5', 'window']) {
        const validation = validateDemoParameters('simple', source.replace('= 5', `= ${value}`));
        assert.deepEqual(validation.errors, [{ key: 'parameterRange', name: 'short_window' }]);
    }
});

test('missing and duplicate assignments identify ambiguous edits', () => {
    assert.deepEqual(validateDemoParameters('simple', 'context.long_window = 20').errors, [{ key: 'parameterMissing', name: 'short_window' }]);
    assert.deepEqual(validateDemoParameters('simple', source + '\ncontext.short_window = 10').errors, [{ key: 'parameterDuplicate', name: 'short_window' }]);
});

test('period order is checked and ordinary comments do not become assignments', () => {
    assert.deepEqual(validateDemoParameters('simple', source.replace('= 5', '= 30')).errors, [{ key: 'parameterOrder' }]);
    assert.deepEqual(validateDemoParameters('simple', source + '\n# context.short_window = 999').errors, []);
    assert.deepEqual(validateDemoParameters('5mv', 'context.ma_period = 10 # demo').errors, []);
});

test('mobile parameter edits preserve other code and comments and expose invalid values', () => {
    const code = '# context.short_window = 999\n    context.short_window = 5 # short MA\n    context.long_window = 20\nrun_custom_code()';
    const updated = updateDemoParameter(code, 'short_window', '10');
    assert.equal(updated, code.replace('= 5 #', '= 10 #'));
    assert.deepEqual(validateDemoParameters('simple', updated).errors, []);
    assert.deepEqual(validateDemoParameters('simple', updateDemoParameter(code, 'short_window', '')).errors, [{ key: 'parameterRange', name: 'short_window' }]);
    assert.deepEqual(validateDemoParameters('simple', updateDemoParameter('context.long_window = 20', 'short_window', '5')).errors, []);
});
