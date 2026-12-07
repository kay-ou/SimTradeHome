import assert from 'node:assert/strict';
import test from 'node:test';
import { runSyntheticBacktest, syntheticPrices } from '../js/strategy-demo.mjs';

test('flat prices stay in cash without charging fees', () => {
    const result = runSyntheticBacktest(Array(40).fill(100), 10);
    assert.deepEqual(result.equity, Array(40).fill(1));
    assert.equal(result.totalReturn, 0);
    assert.equal(result.maxDrawdown, 0);
    assert.equal(result.changes.length, 0);
});

test('a previous-bar signal buys at the next close, including the buy fee', () => {
    const prices = Array.from({ length: 40 }, (_, index) => 100 + index);
    const result = runSyntheticBacktest(prices, 10);
    assert.deepEqual(result.changes, [{ index: 10, side: 'buy' }]);
    assert.deepEqual(result.equity.slice(0, 10), Array(10).fill(1));
    assert.ok(Math.abs(result.equity[10] - 1 / 1.001) < 1e-12);
    assert.ok(Math.abs(result.equity.at(-1) - 139 / 110 / 1.001) < 1e-12);
});

test('falling prices do not buy, and changing future prices cannot change earlier decisions', () => {
    const falling = Array.from({ length: 40 }, (_, index) => 100 - index);
    assert.equal(runSyntheticBacktest(falling, 10).changes.length, 0);
    const changed = [...syntheticPrices.slice(0, 50), ...Array(40).fill(1000)];
    const original = runSyntheticBacktest(syntheticPrices, 10);
    const modified = runSyntheticBacktest(changed, 10);
    assert.deepEqual(original.equity.slice(0, 50), modified.equity.slice(0, 50));
    assert.deepEqual(original.changes.filter(change => change.index < 50), modified.changes.filter(change => change.index < 50));
});

test('fees reduce final equity and drawdown matches the worst peak-to-trough loss', () => {
    const charged = runSyntheticBacktest(syntheticPrices, 10);
    const free = runSyntheticBacktest(syntheticPrices, 10, 0);
    assert.ok(charged.changes.some(change => change.side === 'sell'));
    assert.ok(charged.totalReturn < free.totalReturn);
    let peak = 1;
    const drawdowns = charged.equity.map(value => { peak = Math.max(peak, value); return value / peak - 1; });
    assert.equal(charged.maxDrawdown, Math.min(...drawdowns));
});

test('changing the lookback changes the experiment and all outputs remain finite', () => {
    const short = runSyntheticBacktest(syntheticPrices, 5);
    const long = runSyntheticBacktest(syntheticPrices, 30);
    assert.notDeepEqual(short.changes, long.changes);
    assert.notEqual(short.totalReturn, long.totalReturn);
    for (const lookback of [5, 10, 15, 20, 25, 30]) {
        const result = runSyntheticBacktest(syntheticPrices, lookback);
        assert.equal(result.equity.length, 90);
        assert.ok(result.equity.every(value => Number.isFinite(value) && value > 0));
        assert.ok(result.maxDrawdown <= 0);
    }
});
