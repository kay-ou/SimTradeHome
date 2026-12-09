import RunSettings from './run-settings.jsx';

const primaryMetrics = ['totalReturn', 'maxDrawdown', 'excess'];
const otherMetrics = ['annualReturn', 'sharpe', 'alpha', 'beta', 'winRate', 'winDays', 'loseDays', 'plRatio', 'infoRatio', 'sortino', 'calmar', 'volatility', 'benchReturn'];
const percentageMetrics = new Set(['totalReturn', 'annualReturn', 'maxDrawdown', 'alpha', 'winRate', 'excess', 'volatility', 'benchReturn']);

export default function ResultSummary({ result, t, text, number, maxWidth, highlight = false }) {
    const metrics = (keys, className = '') => <dl className={`summary-metrics ${className}`}>{keys.map(key => <div key={key}><dt><details className="metric-explanation"><summary>{t(`result.metric.${key}`)}</summary><p>{text(`metricHelp.${key}`)}</p></details></dt><dd>{number(result.metrics[key] * (percentageMetrics.has(key) ? 100 : 1))}{percentageMetrics.has(key) ? '%' : ''}</dd></div>)}</dl>;
    return <>
        {metrics(primaryMetrics, `result-overview${highlight ? ' mobile-guide-target' : ''}`)}
        {result.comparison ? <section className="result-comparison" aria-label={text('comparisonTitle')} style={{ maxWidth }}><h3>{text('comparisonTitle')}</h3><table><thead><tr><th></th><th>{text(result.comparison.kind === 'previous' ? 'comparisonPrevious' : 'comparisonExample')}</th><th>{text('comparisonCurrent')}</th><th>{text('comparisonDelta')}</th></tr></thead><tbody>{['totalReturn', 'maxDrawdown'].map(key => <tr key={key}><th scope="row">{t(`result.metric.${key}`)}</th><td>{number(result.comparison[key] * 100)}%</td><td>{number(result[key] * 100)}%</td><td>{result[key] > result.comparison[key] ? '+' : ''}{number((result[key] - result.comparison[key]) * 100)}</td></tr>)}</tbody></table><p>{text('comparisonHelp')}</p></section> : null}
        <details className="result-details snapshot-current"><summary>{text('snapshotTitle')}</summary><RunSettings result={result} text={text} number={number} t={t} /></details>
        {result.comparison?.settings ? <details className="result-details comparison-settings"><summary>{text('comparisonSettings')}</summary><h4>{text(result.comparison.kind === 'previous' ? 'comparisonPrevious' : 'comparisonExample')}</h4><RunSettings result={result.comparison.settings} text={text} number={number} t={t} /><h4>{text('comparisonCurrent')}</h4><RunSettings result={result} text={text} number={number} t={t} />{['capital', 'start', 'end', 'benchmarkCode'].some(key => result[key] !== result.comparison.settings[key]) ? <p>{text('comparisonDifferent')}</p> : null}</details> : null}
        <details className="result-details"><summary>{text('moreMetrics')}</summary>{metrics(otherMetrics)}</details>
    </>;
}
