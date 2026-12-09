import { runScenario, scenarioPrices } from '../../js/strategy-demo.mjs';

export function snapshotSettings(result) {
    return { strategy: result.strategy, parameters: { ...result.parameters }, capital: result.capital, start: result.start, end: result.end, benchmarkCode: result.benchmarkCode, frequency: result.frequency, broker: result.broker };
}

export function exportDemoCSV(result, note) {
    const single = result.strategy === '5mv' || result.strategy === 'random';
    const escape = value => {
        let text = String(value ?? '');
        if (typeof value === 'string' && /^[=+@\t\r-]/.test(text)) text = "'" + text;
        return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
    };
    const metadata = [result.strategy, single ? '' : result.parameters.shortWindow, single ? '' : result.parameters.window, single ? result.parameters.window : '', result.parameters.exposure, result.capital, result.start, result.end, result.benchmarkCode, result.frequency, result.broker, note];
    const header = 'date,equity,strategy,short_window,long_window,ma_period,exposure,initial_capital,start,end,benchmark,frequency,broker,simulation_note';
    return '\uFEFF' + header + '\n' + result.dates.map((date, index) => [date, (result.equity[index] * result.capital).toFixed(2), ...metadata].map(escape).join(',')).join('\n');
}

export function updateDemoParameter(source, name, value) {
    const assignment = new RegExp(`^(\\s*context\\.${name}\\s*=)[^\\n]*`, 'm');
    if (!assignment.test(source)) return `${source}\ncontext.${name} = ${value}`;
    return source.replace(assignment, (line, prefix) => `${prefix} ${value}${line.includes('#') ? ' ' + line.slice(line.indexOf('#')) : ''}`);
}

export function validateDemoParameters(strategy, source) {
    const names = strategy === '5mv' || strategy === 'random' ? ['ma_period'] : ['short_window', 'long_window'];
    const errors = [];
    const values = {};
    for (const name of names) {
        const declarations = [...source.matchAll(new RegExp(`^\\s*context\\.${name}\\s*=([^\\n]*)`, 'gm'))];
        if (declarations.length !== 1) {
            errors.push({ key: declarations.length ? 'parameterDuplicate' : 'parameterMissing', name });
            continue;
        }
        const literal = declarations[0][1].match(/^\s*(\d+)\s*(?:#.*)?$/);
        const value = literal ? Number(literal[1]) : NaN;
        if (!Number.isInteger(value) || value < 1 || value > 60) errors.push({ key: 'parameterRange', name });
        else values[name] = value;
    }
    if (values.short_window > values.long_window) errors.push({ key: 'parameterOrder' });
    return { errors, parameters: readDemoParameters(strategy, source) };
}

export function readDemoParameters(strategy, source = '', exposure = strategy === 'random' ? .5 : 1) {
    // Read only literal demo parameters; source is never evaluated as Python or JS.
    const parameter = (name, fallback) => {
        const match = source.match(new RegExp(`^\\s*context\\.${name}\\s*=\\s*(\\d+)\\s*(?:#.*)?$`, 'm'));
        const value = match ? Number(match[1]) : fallback;
        return value >= 1 && value <= 60 ? value : fallback;
    };
    const dual = strategy !== '5mv' && strategy !== 'random';
    const window = dual ? parameter('long_window', 20) : parameter('ma_period', 5);
    const shortWindow = dual ? Math.min(parameter('short_window', 5), window) : 1;
    return { window, shortWindow, exposure };
}

// All inputs and outputs belong to the local demonstration, never a real account.
export function simulateDeskRun(strategy, capital, start, end, { source = '', benchmark: benchmarkCode = '000300.SS', frequency = '1d', broker = 'auto', exposure = strategy === 'random' ? .5 : 1 } = {}) {
    const { window, shortWindow } = readDemoParameters(strategy, source, exposure);
    const result = runScenario(scenarioPrices, 'trend', .001, { window, shortWindow, exposure });
    const benchmarkPrices = benchmarkCode === '000905.SS' ? scenarioPrices.map(price => 100 + (price - 100) * 1.15) : scenarioPrices;
    const benchmark = runScenario(benchmarkPrices, 'hold');
    const returns = result.equity.slice(1).map((value, i) => value / result.equity[i] - 1);
    const mean = returns.reduce((sum, value) => sum + value, 0) / returns.length;
    const deviation = Math.sqrt(returns.reduce((sum, value) => sum + (value - mean) ** 2, 0) / returns.length);
    const years = Math.max(1 / 365, (Date.parse(end) - Date.parse(start)) / 86400000 / 365);
    const annualReturn = (1 + result.totalReturn) ** (1 / years) - 1;
    const annualBenchmark = (1 + benchmark.totalReturn) ** (1 / years) - 1;
    const winDays = returns.filter(value => value > 0).length;
    const loseDays = returns.filter(value => value < 0).length;
    const gains = returns.filter(value => value > 0).reduce((sum, value) => sum + value, 0);
    const losses = -returns.filter(value => value < 0).reduce((sum, value) => sum + value, 0);
    const periodsPerYear = returns.length / years;
    const benchReturns = benchmark.equity.slice(1).map((value, i) => value / benchmark.equity[i] - 1);
    const benchMean = benchReturns.reduce((sum, value) => sum + value, 0) / returns.length;
    const benchVariance = benchReturns.reduce((sum, value) => sum + (value - benchMean) ** 2, 0) / returns.length;
    const covariance = returns.reduce((sum, value, i) => sum + (value - mean) * (benchReturns[i] - benchMean), 0) / returns.length;
    const beta = benchVariance ? covariance / benchVariance : 0;
    const excessReturns = returns.map((value, i) => value - benchReturns[i]);
    const excessMean = excessReturns.reduce((sum, value) => sum + value, 0) / returns.length;
    const trackingError = Math.sqrt(excessReturns.reduce((sum, value) => sum + (value - excessMean) ** 2, 0) / returns.length);
    const downside = Math.sqrt(returns.reduce((sum, value) => sum + Math.min(0, value) ** 2, 0) / returns.length);
    const metrics = {
        totalReturn: result.totalReturn, annualReturn, maxDrawdown: result.maxDrawdown,
        sharpe: deviation ? mean / deviation * Math.sqrt(periodsPerYear) : 0,
        alpha: annualReturn - beta * annualBenchmark, beta,
        winRate: winDays / returns.length, excess: result.totalReturn - benchmark.totalReturn,
        winDays, loseDays, plRatio: losses ? gains / losses : 0, infoRatio: trackingError ? excessMean / trackingError * Math.sqrt(periodsPerYear) : 0,
        sortino: downside ? mean / downside * Math.sqrt(periodsPerYear) : 0,
        calmar: result.maxDrawdown ? annualReturn / Math.abs(result.maxDrawdown) : 0,
        volatility: deviation * Math.sqrt(periodsPerYear), benchReturn: benchmark.totalReturn
    };
    let peak = 1;
    const drawdown = result.equity.map(value => { peak = Math.max(peak, value); return (value / peak - 1) * 100; });
    return {
        strategy, capital, start, end, source, benchmarkCode, frequency, broker, parameters: { window, shortWindow, exposure }, metrics, drawdown, ...result,
        finalCapital: capital * result.equity.at(-1), benchmark: benchmark.equity,
        dates: result.equity.map((_, i) => new Date(Date.parse(start) + (Date.parse(end) - Date.parse(start)) * i / (result.equity.length - 1)).toISOString().slice(0, 10)),
        pnl: result.equity.map((value, i) => i ? (value - result.equity[i - 1]) * capital : 0)
    };
}
