import assert from 'node:assert/strict';
import test from 'node:test';
import { scenarioPrices, marketPhases, analyzeEquity, runScenario, compareStrategies } from '../js/strategy-demo.mjs';

test('the synthetic path has the specified rise, crash and recovery boundaries', () => {
    assert.equal(scenarioPrices.length, 120);
    assert.deepEqual([scenarioPrices[0], scenarioPrices[39], scenarioPrices[49], scenarioPrices[119]], [100, 125, 85, 132]);
    assert.deepEqual(marketPhases.map(phase => [phase.start, phase.end]), [[0, 39], [40, 49], [50, 119]]);
    assert.ok(scenarioPrices.slice(40, 50).every((price, index) => price < scenarioPrices[index + 39]));
});

test('hold invests once and control keeps half of the starting capital in cash', () => {
    const prices = [100, 120, 80, 130];
    const hold = runScenario(prices, 'hold');
    const control = runScenario(prices, 'control');
    assert.deepEqual(hold.changes, [{ index: 0, side: 'buy' }]);
    assert.deepEqual(control.changes, hold.changes);
    assert.ok(Math.abs(hold.equity[0] - 1 / 1.001) < 1e-12);
    hold.equity.forEach((value, index) => assert.ok(Math.abs(control.equity[index] - (.5 + value * .5)) < 1e-12));
    assert.ok(Math.abs(control.totalReturn - hold.totalReturn / 2) < 1e-12);
});

test('trend signals use previous closes and execute at the next close', () => {
    const prices = Array.from({ length: 40 }, (_, index) => 100 + index);
    const result = runScenario(prices, 'trend');
    assert.deepEqual(result.changes, [{ index: 10, side: 'buy' }]);
    assert.deepEqual(result.equity.slice(0, 10), Array(10).fill(1));
    assert.ok(Math.abs(result.equity[10] - 1 / 1.001) < 1e-12);
    const changed = [...scenarioPrices.slice(0, 60), ...Array(60).fill(1000)];
    assert.deepEqual(runScenario(changed, 'trend').equity.slice(0, 60), runScenario(scenarioPrices, 'trend').equity.slice(0, 60));
});

test('recovery measures from the peak before the worst drawdown to regaining that peak', () => {
    const result = analyzeEquity([1, 1.2, .9, 1, 1.2, 1.3]);
    assert.equal(result.maxDrawdown, -.25);
    assert.equal(result.peakIndex, 1);
    assert.equal(result.troughIndex, 2);
    assert.equal(result.recoveryIndex, 4);
    assert.equal(result.recoveryBars, 3);
});

test('unrecovered equity returns null, and a path without a drawdown needs no recovery', () => {
    assert.equal(analyzeEquity([1, 1.2, .8, 1.1]).recoveryBars, null);
    assert.equal(analyzeEquity([1, 1.1, 1.2]).recoveryBars, 0);
    assert.equal(analyzeEquity([1, 1.1, 1.2]).maxDrawdown, 0);
});

test('fees reduce each response result and all curves remain finite', () => {
    for (const strategy of ['hold', 'trend', 'control']) {
        const result = runScenario(scenarioPrices, strategy);
        assert.equal(result.equity.length, 120);
        assert.ok(result.equity.every(value => Number.isFinite(value) && value > 0));
        assert.ok(result.totalReturn < runScenario(scenarioPrices, strategy, 0).totalReturn);
        assert.ok(result.maxDrawdown <= 0);
    }
});

test('comparisons reconcile displayed percentages and do not invent recovery when unfinished', () => {
    const hold = runScenario(scenarioPrices, 'hold');
    const control = runScenario(scenarioPrices, 'control');
    const comparison = compareStrategies(control, hold);
    assert.equal(comparison.returnPoints, -15.94);
    assert.equal(comparison.drawdownPoints, 14.23);
    assert.equal(comparison.recoveryBars, 0);
    assert.equal(compareStrategies({ ...control, recoveryBars: null }, hold).recoveryBars, null);
});
