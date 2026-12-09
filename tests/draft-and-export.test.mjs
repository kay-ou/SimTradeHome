import test from 'node:test';
import assert from 'node:assert/strict';
import { readDemoDraft, writeDemoDraft } from '../demo/src/draft.mjs';
import { exportDemoCSV, simulateDeskRun, snapshotSettings } from '../demo/src/model.mjs';

const code = 'context.short_window = 5\ncontext.long_window = 20';
const draft = { selected: 'simple', sources: { simple: code }, source: code.replace('= 5', '= 10'), strategyReady: true, start: '2023-01-01', end: '2025-12-31', capital: 250000, benchmark: '000905.SS', frequency: '1d', broker: 'auto' };

test('drafts restore unsaved code separately from the saved strategy and retain run settings', () => {
    let value;
    const storage = { setItem: (_, next) => { value = next; }, getItem: () => value };
    writeDemoDraft(draft, storage);
    assert.deepEqual(readDemoDraft(storage), { ...draft, version: 1 });
    assert.notEqual(readDemoDraft(storage).source, readDemoDraft(storage).sources.simple);
});

test('corrupt drafts and unavailable browser storage do not prevent editing', () => {
    for (const value of ['{', 'null', JSON.stringify({ ...draft, version: 99 }), JSON.stringify({ ...draft, version: 1, selected: 'missing' }), JSON.stringify({ ...draft, version: 1, capital: 'many' })]) assert.equal(readDemoDraft({ getItem: () => value }), null);
    const blocked = { getItem: () => { throw Error('blocked'); }, setItem: () => { throw Error('quota'); } };
    assert.equal(readDemoDraft(blocked), null);
    assert.doesNotThrow(() => writeDemoDraft(draft, blocked));
});

test('run setting snapshots freeze parameters without copying curves or comparison history', () => {
    const result = simulateDeskRun('simple', 250000, draft.start, draft.end, { source: draft.source, benchmark: draft.benchmark });
    const snapshot = snapshotSettings(result);
    assert.equal(snapshot.parameters.shortWindow, 10);
    result.parameters.shortWindow = 50;
    assert.equal(snapshot.parameters.shortWindow, 10);
    assert.equal(snapshot.capital, 250000);
    assert.equal(snapshot.benchmarkCode, '000905.SS');
    assert.equal(snapshot.equity, undefined);
    assert.equal(snapshot.comparison, undefined);
});

test('CSV preserves date and balance columns and repeats the exact run metadata', () => {
    const result = simulateDeskRun('simple', 250000, draft.start, draft.end, { source: draft.source, benchmark: draft.benchmark });
    const rows = exportDemoCSV(result, 'Synthetic sample only').slice(1).split('\n');
    assert.ok(rows[0].startsWith('date,equity,strategy,short_window,long_window,ma_period,exposure,initial_capital'));
    assert.equal(rows.length, 121);
    for (let i = 1; i < rows.length; i++) {
        const row = rows[i].split(',');
        assert.equal(row[0], result.dates[i - 1]);
        assert.equal(row[1], (result.equity[i - 1] * result.capital).toFixed(2));
        assert.deepEqual(row.slice(2), ['simple', '10', '20', '', '1', '250000', draft.start, draft.end, '000905.SS', '1d', 'auto', 'Synthetic sample only']);
    }
});

test('CSV quotes commas, quotes and line breaks and keeps strategy names as literal text', () => {
    const result = simulateDeskRun('random', 100000, draft.start, draft.end, { source: 'context.ma_period = 7' });
    assert.ok(exportDemoCSV(result, 'Synthetic, "sample"\nNo Python').includes('random,,,7,0.5,100000'));
    assert.ok(exportDemoCSV(result, 'Synthetic, "sample"\nNo Python').includes('"Synthetic, ""sample""\nNo Python"'));
    result.strategy = '=SUM(1,2)';
    assert.ok(exportDemoCSV(result, 'Demo').includes('"\'=SUM(1,2)"'));
});
