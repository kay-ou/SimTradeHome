import { strategyName } from './strategy-name.mjs';

export function parameterSummary(result, text) {
    const { window, shortWindow, exposure } = result.parameters;
    return `${result.strategy === '5mv' || result.strategy === 'random' ? `${text('ma_period')}: ${window}` : `${text('short_window')}: ${shortWindow} · ${text('long_window')}: ${window}`} · ${text('allocation')}: ${exposure * 100}%`;
}

export default function RunSettings({ result, text, number, t }) {
    return <dl className="settings-snapshot">
        <div><dt>{t('strategy.title')}</dt><dd>{strategyName(result.strategy, text)}</dd></div>
        <div><dt>{text('snapshotParameters')}</dt><dd>{parameterSummary(result, text)}</dd></div>
        <div><dt>{t('run.capital')}</dt><dd>{number(result.capital)}</dd></div>
        <div><dt>{text('snapshotDates')}</dt><dd>{result.start} → {result.end}</dd></div>
        <div><dt>{t('run.benchmark')}</dt><dd>{t(`run.benchmark.${result.benchmarkCode}`)}</dd></div>
        <div><dt>{text('snapshotConfiguration')}</dt><dd>{t(`run.frequency.${result.frequency}`)} · {t(`run.broker.${result.broker}`)} · {text('configurationOnly')}</dd></div>
    </dl>;
}
