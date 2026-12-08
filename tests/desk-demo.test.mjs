import test from 'node:test';
import assert from 'node:assert/strict';
import { readDemoParameters, simulateDeskRun } from '../demo/src/model.mjs';

test('guided edits use the same supported parameter values as the simulation', () => {
    const baseline = readDemoParameters('simple');
    for (const source of ['# context.short_window = 10', 'context.short_window = 999', 'context.short_window = 2 + 3', 'context.max_stocks = 10']) {
        assert.deepEqual(readDemoParameters('simple', source), baseline);
    }
    for (const [strategy, source] of [['simple', 'context.short_window = 10\ncontext.long_window = 30'], ['5mv', 'context.ma_period = 10'], ['random', 'context.ma_period = 15']]) {
        const parameters = readDemoParameters(strategy, source);
        assert.notDeepEqual(parameters, readDemoParameters(strategy));
        assert.deepEqual(parameters, simulateDeskRun(strategy, 100000, '2023-01-01', '2025-12-31', { source }).parameters);
    }
});

test('capital changes simulated balances and P&L without changing percentage returns', () => {
    const small = simulateDeskRun('simple', 100000, '2023-01-01', '2025-12-31');
    const large = simulateDeskRun('simple', 200000, '2023-01-01', '2025-12-31');
    assert.equal(large.finalCapital, small.finalCapital * 2);
    assert.equal(large.pnl[42], small.pnl[42] * 2);
    assert.equal(large.totalReturn, small.totalReturn);
    assert.equal(small.finalCapital, small.equity.at(-1) * small.capital);
});

test('strategy selection changes the sample curve and requested dates label the result', () => {
    const trend = simulateDeskRun('simple', 100000, '2023-01-01', '2025-12-31');
    const exposure = simulateDeskRun('5mv', 100000, '2024-01-01', '2024-12-31');
    assert.notDeepEqual(trend.equity, exposure.equity);
    assert.equal(exposure.dates[0], '2024-01-01');
    assert.equal(exposure.dates.at(-1), '2024-12-31');
    assert.equal(exposure.equity.length, exposure.dates.length);
    assert.equal(exposure.drawdown.length, exposure.equity.length);
    assert.ok(Math.abs(Math.min(...exposure.drawdown) / 100 - exposure.maxDrawdown) < 1e-12);
    assert.ok(Object.values(exposure.metrics).every(Number.isFinite));
});

test('literal MA edits change the simulation without executing source', () => {
    const original = simulateDeskRun('simple', 100000, '2023-01-01', '2025-12-31');
    const edited = simulateDeskRun('simple', 100000, '2023-01-01', '2025-12-31', { source: 'context.short_window = 10\ncontext.long_window = 30 # demo\nthrow new Error("must not execute")' });
    assert.deepEqual(edited.parameters, { window: 30, shortWindow: 10, exposure: 1 });
    assert.notDeepEqual(edited.equity, original.equity);
    assert.ok(edited.changes.every(change => change.index >= 30));
    const invalid = simulateDeskRun('simple', 100000, '2023-01-01', '2025-12-31', { source: '# context.long_window = 40\ncontext.short_window = 0\ncontext.long_window = 999' });
    assert.deepEqual(invalid.equity, original.equity);
});

test('benchmark changes its comparison curve and snapshot retains selected settings', () => {
    const csi300 = simulateDeskRun('simple', 100000, '2023-01-01', '2025-12-31');
    const csi500 = simulateDeskRun('simple', 100000, '2023-01-01', '2025-12-31', { benchmark: '000905.SS', frequency: '1m', broker: 'guosheng' });
    assert.deepEqual(csi500.equity, csi300.equity);
    assert.notDeepEqual(csi500.benchmark, csi300.benchmark);
    assert.notEqual(csi500.metrics.excess, csi300.metrics.excess);
    assert.equal(csi500.benchmarkCode, '000905.SS');
    assert.equal(csi500.frequency, '1m');
    assert.equal(csi500.broker, 'guosheng');
});

test('partial exposure preserves cash across buy and sell transitions', () => {
    const full = simulateDeskRun('5mv', 100000, '2023-01-01', '2025-12-31');
    const partial = simulateDeskRun('random', 100000, '2023-01-01', '2025-12-31');
    assert.deepEqual(partial.changes, full.changes);
    assert.ok(partial.equity.every(value => value > .5));
    assert.ok(partial.maxDrawdown > full.maxDrawdown);
    assert.ok(partial.totalReturn > 0 && partial.totalReturn < full.totalReturn);
    assert.ok(Object.values(partial.metrics).every(Number.isFinite));
});

test('the mobile exposure experiment changes allocation while preserving trend signals', () => {
    const source = 'context.short_window = 5\ncontext.long_window = 20';
    const full = simulateDeskRun('simple', 100000, '2023-01-01', '2025-12-31', { source });
    const half = simulateDeskRun('simple', 100000, '2023-01-01', '2025-12-31', { source, exposure: .5 });
    assert.deepEqual(half.changes, full.changes);
    assert.equal(half.parameters.window, full.parameters.window);
    assert.equal(half.parameters.shortWindow, full.parameters.shortWindow);
    assert.equal(half.parameters.exposure, .5);
    assert.ok(half.maxDrawdown > full.maxDrawdown);
    assert.notEqual(half.totalReturn, full.totalReturn);
});
