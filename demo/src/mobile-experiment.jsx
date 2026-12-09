import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import ResultSummary from './result-summary.jsx';
import NextActions from './next-actions.jsx';
import { localizeStrategy } from './localize-strategy.mjs';
import StrategyDescription from './strategy-description.jsx';
import RunSettings, { parameterSummary } from './run-settings.jsx';
import { reportExperimentEvent } from './analytics.mjs';
import { strategyName } from './strategy-name.mjs';

const Chart = lazy(() => import('./chart.jsx'));

export default function MobileExperiment({ onReady, draftMessage, strategyReady, onConfirmStrategy, language, dark, selected, sources, source, onStrategy, onParameter, onEditing, dirty, validation, save, run, cancel, start, end, setStart, setEnd, capital, setCapital, benchmark, setBenchmark, running, progress, result, resultState, history, onHistory, exportResult, step, guiding, session, t, text, number, invalid }) {
    const [tab, setTab] = useState(() => !strategyReady ? 0 : step <= 1 ? 1 : step === 2 ? 2 : 3);
    const [charts, setCharts] = useState(false);
    const root = useRef(null);
    useEffect(() => { setTab(!strategyReady ? 0 : step <= 1 ? 1 : step === 2 ? 2 : 3); }, [step, session, strategyReady]);
    useEffect(() => {
        onReady('compact');
        const node = root.current;
        const observer = new ResizeObserver(() => {
            if (!node.isConnected) return;
            parent.postMessage({ type: 'desk-demo-height', height: node.scrollHeight }, location.origin);
            dispatchEvent(new Event('desk-guide-layout'));
        });
        observer.observe(node);
        return () => observer.disconnect();
    }, [onReady]);
    const names = selected === '5mv' || selected === 'random' ? ['ma_period'] : ['short_window', 'long_window'];
    const activeTab = strategyReady ? tab : 0;
    useEffect(() => { if (activeTab === 3 && !running && resultState !== 'example') reportExperimentEvent('result_view', result.strategy); }, [activeTab, running, resultState, result.key, result.strategy]);
    const highlight = target => guiding && !running && step === target ? ' mobile-guide-target' : '';
    return <main ref={root} className={`mobile-experiment ${dark ? 'dark' : ''}`} data-step={step} data-guiding={guiding}>
        <nav className="experiment-tabs" aria-label={text('experimentSteps')}>{['strategyTab', 'parametersTab', 'runTab', 'resultsTab'].map((key, index) => <button type="button" key={key} disabled={!strategyReady && index > 0} aria-current={activeTab === index ? 'step' : undefined} onClick={() => setTab(index)}>{index + 1}. {text(key)}</button>)}</nav>
        <p className="experiment-note">{text('mobileIntro')}</p>
        <section hidden={activeTab !== 0}>
            <h2 className="strategy-heading">{text('chooseStrategy')}</h2>
            <div className={`strategy-choices${!strategyReady ? highlight(0) : ''}`} role="group" aria-label={t('strategy.title')}>{Object.keys(sources).map(strategy => <button type="button" key={strategy} data-strategy={strategy} disabled={running} className={`strategy-choice${selected === strategy ? ' selected' : ''}`} aria-pressed={selected === strategy} onClick={() => { if (strategy !== selected) onStrategy(strategy); }}><strong>{strategyName(strategy, text)}</strong></button>)}</div>
            <StrategyDescription strategy={selected} text={text} />
            <button className="experiment-primary strategy-continue" disabled={running} onClick={() => { reportExperimentEvent('strategy_confirm', selected); onConfirmStrategy(); setTab(1); }}>{text('continueParameters')}</button>
        </section>
        <section hidden={activeTab !== 1}>
            <p className="experiment-note" role="status">{draftMessage}</p>
            <p className="selected-strategy">{text('selectedStrategy')}: {strategyName(selected, text)}</p>
            <div className={`mobile-parameters${highlight(0)}`}>
                {names.map(name => <label className="experiment-field" key={name}>{text(name)}<input name={name} type="number" inputMode="numeric" min="1" max="60" step="1" disabled={running} value={source.match(new RegExp(`^\\s*context\\.${name}\\s*=\\s*([^#\\n]*)`, 'm'))?.[1].trim() || ''} onFocus={() => onEditing(true)} onBlur={() => onEditing(false)} onChange={event => onParameter(name, event.target.value)} /></label>)}
                <p>{text(names.length === 1 ? 'parameterHelpMA' : 'parameterHelp')}</p>
            </div>
            {validation.errors.length ? <ul className="parameter-errors" role="alert">{validation.errors.map((error, index) => <li key={index}>{text(error.key).replace('{name}', error.name || '')}</li>)}</ul> : null}
            <button className={`experiment-primary demo-save${highlight(1)}`} disabled={running || !dirty || validation.errors.length > 0} onClick={save}>{t('editor.btn.save')}</button>
            {!dirty ? <button className="experiment-secondary" onClick={() => setTab(2)}>{text('goRun')}</button> : null}
            <details className="result-details"><summary>{text('readonlyCode')}</summary><pre className="experiment-code">{localizeStrategy(source, language)}</pre></details>
        </section>
        <section hidden={activeTab !== 2}>
            <label className="experiment-field">{t('run.startDate')}<input type="date" value={start?.format('YYYY-MM-DD') || ''} max={end?.format('YYYY-MM-DD')} disabled={running} onChange={event => setStart(event.target.value)} /></label>
            <label className="experiment-field">{t('run.endDate')}<input type="date" value={end?.format('YYYY-MM-DD') || ''} min={start?.format('YYYY-MM-DD')} disabled={running} onChange={event => setEnd(event.target.value)} /></label>
            <p className="setting-help">{text('dateHelp')}</p>
            <label className="experiment-field">{t('run.capital')}<input type="number" min="10000" step="10000" inputMode="numeric" disabled={running} value={capital ?? ''} onChange={event => setCapital(event.target.value === '' ? null : Number(event.target.value))} /></label>
            <p className="setting-help">{text('capitalHelp')}</p>
            <label className="experiment-field">{t('run.benchmark')}<select disabled={running} value={benchmark} onChange={event => setBenchmark(event.target.value)}>{['000300.SS', '000905.SS'].map(value => <option key={value} value={value}>{t(`run.benchmark.${value}`)}</option>)}</select></label>
            <p className="setting-help">{text('benchmarkHelp')}</p>
            <p className="experiment-note">{text('configurationHelp')}</p>
            {dirty ? <p role="status">{text('saveBeforeRun')}</p> : null}
            {invalid ? <p className="parameter-errors" role="alert">{text('invalid')}</p> : null}
            <button className={`experiment-primary demo-run${highlight(2)}`} disabled={running || dirty || validation.errors.length > 0} onClick={() => run()}>{running ? `${text('deskRunning')} ${progress}%` : t('run.btn.run')}</button>
            {running ? <button className="experiment-secondary" onClick={cancel}>{t('run.btn.cancel')}</button> : null}
        </section>
        <section className="result-panel" hidden={activeTab !== 3} aria-busy={running}>
            <p className="selected-strategy">{text('selectedStrategy')}: {strategyName(result.strategy, text)}</p>
            <p className="result-status" role="status">{text(running ? 'deskRunning' : resultState)}</p>
            <p>{result.start} → {result.end} · {text('deskData')}</p>
            <div className="result-rating"><span>{text('simulatedBalance')}</span><strong>{number(result.finalCapital)}</strong></div>
            <ResultSummary result={result} t={t} text={text} number={number} highlight={guiding && !running && step === 3} />
            {resultState !== 'example' && !running ? <NextActions text={text} onEdit={() => setTab(1)} /> : null}
            <details className="result-details" onToggle={event => setCharts(event.currentTarget.open)}><summary>{text('showCharts')}</summary>{charts ? <Suspense fallback={<p role="status">{text('loadingCharts')}</p>}><h3>{t('result.chart.nav', { benchmark: t(`run.benchmark.${result.benchmarkCode}`) })}</h3><Chart result={result} dark={dark} buy sell t={t} /><h3>{t('result.chart.pnl')}</h3><Chart result={result} kind="pnl" dark={dark} t={t} /><h3>{t('result.chart.drawdown')}</h3><Chart result={result} kind="drawdown" dark={dark} t={t} /></Suspense> : null}</details>
            <details className="result-details"><summary>{t('result.table.trades')}</summary><div className="experiment-table"><table><thead><tr><th>{t('result.table.date')}</th><th>{t('result.table.side')}</th><th>{t('result.series.strategyNav')}</th></tr></thead><tbody>{result.changes.map(change => <tr key={change.index}><td>{result.dates[change.index]}</td><td>{t(`result.series.${change.side}`)}</td><td>{number(result.equity[change.index])}</td></tr>)}</tbody></table></div></details>
            {history.length ? <details className="result-details history-list"><summary>{text('historyTitle')}</summary>{history.map(entry => <section className="history-entry" key={entry.key}><button className="experiment-secondary" onClick={() => onHistory(entry)}>{strategyName(entry.strategy, text)} · {entry.time} · {number(entry.totalReturn * 100)}%</button><p>{parameterSummary(entry, text)}</p><details><summary>{text('snapshotTitle')}</summary><RunSettings result={entry} text={text} number={number} t={t} /></details></section>)}</details> : null}
            <button className="experiment-secondary" onClick={exportResult}>{t('result.export.btn')}</button>
            <p className="simulation-note">{text('simulationNote')}</p>
        </section>
    </main>;
}
