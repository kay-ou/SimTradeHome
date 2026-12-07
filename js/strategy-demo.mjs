// Educational prices, generated deterministically; no market data or trading API.
export const syntheticPrices = Array.from({ length: 90 }, (_, index) => {
    const regime = index > 35 && index < 60 ? -(index - 35) * .32 : index >= 60 ? -8 + (index - 60) * .45 : 0;
    return Math.round((100 + index * .08 + 5 * Math.sin(index * .19) + 2.3 * Math.sin(index * .61) + regime) * 100) / 100;
});

export function runSyntheticBacktest(prices, lookback, fee = .001) {
    let cash = 1;
    let shares = 0;
    let peak = 1;
    let maxDrawdown = 0;
    const equity = [1];
    const changes = [];

    for (let index = 1; index < prices.length; index++) {
        // The signal uses only previous closes. Execution is at this bar's close.
        if (index >= lookback) {
            const history = prices.slice(index - lookback, index);
            const average = history.reduce((sum, price) => sum + price, 0) / lookback;
            const shouldHold = prices[index - 1] > average;
            if (shouldHold && shares === 0) {
                shares = cash / (prices[index] * (1 + fee));
                cash = 0;
                changes.push({ index, side: 'buy' });
            } else if (!shouldHold && shares > 0) {
                cash = shares * prices[index] * (1 - fee);
                shares = 0;
                changes.push({ index, side: 'sell' });
            }
        }
        const value = cash + shares * prices[index];
        equity.push(value);
        peak = Math.max(peak, value);
        maxDrawdown = Math.min(maxDrawdown, value / peak - 1);
    }
    return {
        equity,
        benchmark: prices.map(price => price / prices[0]),
        changes,
        totalReturn: equity.at(-1) - 1,
        maxDrawdown
    };
}
