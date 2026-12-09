const key = 'simtrade.demo.draft.v1';

export function readDemoDraft(storage) {
    try {
        const draft = JSON.parse((storage || globalThis.localStorage).getItem(key));
        if (draft?.version !== 1 || typeof draft.source !== 'string' || typeof draft.selected !== 'string' || !draft.sources || typeof draft.sources !== 'object' || !Object.hasOwn(draft.sources, draft.selected) || !Object.values(draft.sources).every(value => typeof value === 'string')) return null;
        if (![draft.start, draft.end].every(value => value === null || (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value))) || !(draft.capital === null || Number.isFinite(draft.capital))) return null;
        if (!['1d', '1m'].includes(draft.frequency) || !['000300.SS', '000905.SS'].includes(draft.benchmark) || !['auto', 'guosheng', 'dongguan', 'shanxi'].includes(draft.broker)) return null;
        return draft;
    } catch { return null; }
}

export function writeDemoDraft(draft, storage) {
    try { (storage || globalThis.localStorage).setItem(key, JSON.stringify({ ...draft, version: 1 })); return true; } catch { return false; }
}
