// A deterministic teaching scenario, not historical market data.
export const marketPhases = [
    { key: 'rise', start: 0, end: 39 },
    { key: 'crash', start: 40, end: 49 },
    { key: 'recovery', start: 50, end: 119 }
];
export const scenarioPrices = Array.from({ length: 120 }, (_, index) => {
    let price;
    if (index < 40) price = 100 + index * 25 / 39 + .7 * Math.sin(index * .55) * Math.sin(Math.PI * index / 39);
    else if (index < 50) price = 125 - (index - 39) * 4;
    else {
        const progress = index - 49;
        price = 85 + progress * 47 / 70 + 1.1 * Math.sin(progress * .28) * Math.sin(Math.PI * progress / 70);
    }
    return Math.round(price * 100) / 100;
});

export function analyzeEquity(equity) {
    let peak = 1;
    let peakIndex = 0;
    let maxDrawdown = 0;
    let lossPeak = 1;
    let lossPeakIndex = 0;
    let troughIndex = 0;
    equity.forEach((value, index) => {
        if (value >= peak) { peak = value; peakIndex = index; }
        const drawdown = value / peak - 1;
        if (drawdown < maxDrawdown) {
            maxDrawdown = drawdown;
            lossPeak = peak;
            lossPeakIndex = peakIndex;
            troughIndex = index;
        }
    });
    const recoveryIndex = maxDrawdown === 0 ? 0 : equity.findIndex((value, index) => index > troughIndex && value >= lossPeak - 1e-12);
    return {
        totalReturn: equity.at(-1) - 1,
        maxDrawdown,
        recoveryBars: recoveryIndex < 0 ? null : recoveryIndex - lossPeakIndex,
        recoveryIndex: recoveryIndex < 0 ? null : recoveryIndex,
        peakIndex: lossPeakIndex,
        troughIndex
    };
}

export function runScenario(prices, strategy, fee = .001, { window = 10, shortWindow = 1, exposure = 1 } = {}) {
    // Hold/control buy once at the first close; control retains 50% in cash.
    const allocation = strategy === 'hold' ? 1 : strategy === 'control' ? .5 : 0;
    let cash = 1 - allocation;
    let shares = allocation / (prices[0] * (1 + fee));
    const equity = [cash + shares * prices[0]];
    const changes = allocation > 0 ? [{ index: 0, side: 'buy' }] : [];
    for (let index = 1; index < prices.length; index++) {
        if (strategy === 'trend' && index >= window) {
            const average = prices.slice(index - window, index).reduce((sum, price) => sum + price, 0) / window;
            const signal = prices.slice(index - shortWindow, index).reduce((sum, price) => sum + price, 0) / shortWindow;
            const shouldHold = signal > average;
            // A previous-close signal executes at the next close, without lookahead.
            if (shouldHold && shares === 0) {
                shares = cash * exposure / (prices[index] * (1 + fee));
                cash *= 1 - exposure;
                changes.push({ index, side: 'buy' });
            } else if (!shouldHold && shares > 0) {
                cash += shares * prices[index] * (1 - fee);
                shares = 0;
                changes.push({ index, side: 'sell' });
            }
        }
        equity.push(cash + shares * prices[index]);
    }
    return { equity, changes, ...analyzeEquity(equity) };
}

export function compareStrategies(current, baseline) {
    const percent = new Intl.NumberFormat('en', { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false });
    const points = (next, before) => Number((parseFloat(percent.format(next)) - parseFloat(percent.format(before))).toFixed(2)) || 0;
    const returnPoints = points(current.totalReturn, baseline.totalReturn);
    const drawdownPoints = points(current.maxDrawdown, baseline.maxDrawdown);
    return { returnPoints, drawdownPoints, recoveryBars: current.recoveryBars === null || baseline.recoveryBars === null ? null : current.recoveryBars - baseline.recoveryBars };
}
