export function parameterSummary(result) {
    const { window, shortWindow, exposure } = result.parameters;
    return `${result.strategy === '5mv' || result.strategy === 'random' ? `ma_period=${window}` : `short_window=${shortWindow} · long_window=${window}`} · ${exposure * 100}%`;
}

export default function RunSettings({ result, text, number, t }) {
    return <dl className="settings-snapshot">
        <div><dt>{t('strategy.title')}</dt><dd>{result.strategy}</dd></div>
        <div><dt>{text('snapshotParameters')}</dt><dd>{parameterSummary(result)}</dd></div>
        <div><dt>{t('run.capital')}</dt><dd>{number(result.capital)}</dd></div>
        <div><dt>{text('snapshotDates')}</dt><dd>{result.start} → {result.end}</dd></div>
        <div><dt>{t('run.benchmark')}</dt><dd>{result.benchmarkCode === '000905.SS' ? 'CSI 500' : 'CSI 300'}</dd></div>
        <div><dt>{text('snapshotConfiguration')}</dt><dd>{result.frequency} · {t(`run.broker.${result.broker}`)} · {text('configurationOnly')}</dd></div>
    </dl>;
}
