// Visual contracts: SimTradeDeskX App.tsx, RunPanel, StrategyPanel, EditorPanel,
// LogConsole and ResultPanel. Only demonstration state is implemented here.
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import ConfigProvider from 'antd/es/config-provider';
import theme from 'antd/es/theme';
import Button from 'antd/es/button';
import Input from 'antd/es/input';
import InputNumber from 'antd/es/input-number';
import Select from 'antd/es/select';
import DatePicker from 'antd/es/date-picker';
import Segmented from 'antd/es/segmented';
import Space from 'antd/es/space';
import Tooltip from 'antd/es/tooltip';
import Divider from 'antd/es/divider';
import Checkbox from 'antd/es/checkbox';
import Table from 'antd/es/table';
import Dropdown from 'antd/es/dropdown';
import Modal from 'antd/es/modal';
import Drawer from 'antd/es/drawer';
import Alert from 'antd/es/alert';
import Tag from 'antd/es/tag';
import Spin from 'antd/es/spin';
import PlayCircleOutlined from '@ant-design/icons/es/icons/PlayCircleOutlined';
import ExperimentOutlined from '@ant-design/icons/es/icons/ExperimentOutlined';
import MenuFoldOutlined from '@ant-design/icons/es/icons/MenuFoldOutlined';
import EditOutlined from '@ant-design/icons/es/icons/EditOutlined';
import CodeOutlined from '@ant-design/icons/es/icons/CodeOutlined';
import BarChartOutlined from '@ant-design/icons/es/icons/BarChartOutlined';
import UserOutlined from '@ant-design/icons/es/icons/UserOutlined';
import PlusOutlined from '@ant-design/icons/es/icons/PlusOutlined';
import SaveOutlined from '@ant-design/icons/es/icons/SaveOutlined';
import TagOutlined from '@ant-design/icons/es/icons/TagOutlined';
import DownloadOutlined from '@ant-design/icons/es/icons/DownloadOutlined';
import StopOutlined from '@ant-design/icons/es/icons/StopOutlined';
import dayjs from 'dayjs';
import zhCN from 'antd/es/locale/zh_CN';
import enUS from 'antd/es/locale/en_US';
import deDE from 'antd/es/locale/de_DE';
import 'dayjs/locale/zh-cn';
import 'dayjs/locale/de';
import labels from './labels.json';
import sampleSource from './sample-strategy.txt';
import sample5mv from './sample-5mv.txt';
import sampleRandom from './sample-random.txt';
import demoLabels from './demo-labels.json';
import { readDemoParameters, simulateDeskRun, updateDemoParameter, validateDemoParameters } from './model.mjs';
import MobileExperiment from './mobile-experiment.jsx';
import ResultSummary from './result-summary.jsx';
import NextActions from './next-actions.jsx';
import LoadBoundary from './load-boundary.jsx';
import StrategyDescription from './strategy-description.jsx';
import Guide from './guide.jsx';
import { localizeComments } from './localize-comments.mjs';
import 'antd/dist/reset.css';

const Editor = lazy(() => import('./editor.jsx'));
const Chart = lazy(() => import('./chart.jsx'));
const query = new URLSearchParams(location.search);
const initialLanguage = ['en', 'zh', 'de'].includes(query.get('lang')) ? query.get('lang') : 'en';
const post = data => { if (parent !== window) parent.postMessage(data, location.origin); };
const popupContainer = () => document.querySelector('.app-desktop');
const sampleSources = { simple: sampleSource, '5mv': sample5mv, random: sampleRandom };

function DeskDemo() {
    const [language, setLanguage] = useState(initialLanguage);
    const [dark, setDark] = useState(query.get('theme') === 'dark');
    const [scale, setScale] = useState(innerWidth / 1280);
    const [compact, setCompact] = useState(query.get('view') === 'compact');
    const [strategyReady, setStrategyReady] = useState(query.get('view') !== 'compact');
    const [charts, setCharts] = useState(false);
    const [selected, setSelected] = useState('simple');
    const [sources, setSources] = useState(sampleSources);
    const [source, setSource] = useState(sampleSource);
    const [dirty, setDirty] = useState(false);
    const [editing, setEditing] = useState(false);
    const [fontSize, setFontSize] = useState(13);
    const [start, setStart] = useState(dayjs('2023-01-01'));
    const [end, setEnd] = useState(dayjs('2025-12-31'));
    const [capital, setCapital] = useState(100000);
    const [frequency, setFrequency] = useState('1d');
    const [benchmark, setBenchmark] = useState('000300.SS');
    const [broker, setBroker] = useState('auto');
    const [result, setResult] = useState(() => simulateDeskRun('simple', 100000, '2023-01-01', '2025-12-31'));
    const [running, setRunning] = useState(false);
    const [progress, setProgress] = useState(0);
    const [logs, setLogs] = useState([{ level: 'SYSTEM', key: 'deskPreview' }]);
    const [logTab, setLogTab] = useState('all');
    const [history, setHistory] = useState([]);
    const [buy, setBuy] = useState(true);
    const [sell, setSell] = useState(true);
    const [panels, setPanels] = useState({ left: true, editor: true, log: true, right: true });
    const [step, setStep] = useState(0);
    const [guiding, setGuiding] = useState(true);
    const [guideSession, setGuideSession] = useState(0);
    const [guideViewport, setGuideViewport] = useState(null);
    const [modal, setModal] = useState(null);
    const [name, setName] = useState('');
    const [creating, setCreating] = useState(false);
    const [dataOpen, setDataOpen] = useState(false);
    const [resultState, setResultState] = useState('example');
    const [activeHistory, setActiveHistory] = useState(null);
    const resultPanel = useRef(null);
    const logLines = useRef(null);
    const timers = useRef([]);
    const handlers = useRef({});
    const lastGuideTarget = useRef('');
    const validation = useMemo(() => validateDemoParameters(selected, source), [selected, source]);
    const t = useCallback((key, params = {}) => {
        let text = labels[language][key] || labels.en[key] || key;
        Object.entries(params).forEach(([name, value]) => { text = text.replaceAll(`{{${name}}}`, value); });
        return text;
    }, [language]);
    const demoText = key => ({
        zh: { deskPreview: '示例结果', deskRunning: '正在模拟回测…', deskComplete: '模拟回测完成', deskSaved: '策略已保存（演示）', deskData: '示例行情 · 120 个数据点', invalid: '请检查起止日期和初始资金。', data: '数据管理', version: '版本说明', terminal: '模拟终端：输入 help 查看说明', terminalReply: '演示模式：Python 命令不会在此执行。' },
        en: { deskPreview: 'Example result', deskRunning: 'Simulating backtest…', deskComplete: 'Simulation complete', deskSaved: 'Strategy saved (demo)', deskData: 'Sample market · 120 points', invalid: 'Check dates and initial capital.', data: 'Data Management', version: 'Version message', terminal: 'Demo terminal: type help', terminalReply: 'Demo mode: Python commands are not executed here.' },
        de: { deskPreview: 'Beispielergebnis', deskRunning: 'Backtest wird simuliert…', deskComplete: 'Simulation abgeschlossen', deskSaved: 'Strategie gespeichert (Demo)', deskData: 'Beispielmarkt · 120 Punkte', invalid: 'Zeitraum und Startkapital prüfen.', data: 'Datenverwaltung', version: 'Versionsbeschreibung', terminal: 'Demo-Terminal: help eingeben', terminalReply: 'Demo-Modus: Python-Befehle werden hier nicht ausgeführt.' }
    }[language][key] || demoLabels[language][key]);
    const interact = nextStep => { post({ type: 'desk-demo-interaction', step: nextStep }); };
    const revealGuide = (force = false) => {
        if (!guiding || running) return;
        const targets = [...document.querySelectorAll(compact && !strategyReady ? '.strategy-choices' : step === 0 ? (compact ? '.mobile-parameters' : '.guide-parameter-line') : step === 1 ? '.demo-save' : step === 2 ? '.demo-run' : (compact ? '.result-overview' : '.result-panel'))];
        if (!targets.length) return;
        const bounds = targets[0].getBoundingClientRect();
        const last = targets.at(-1).getBoundingClientRect();
        if (!bounds.width) return;
        const copy = document.querySelector(`.guide-step-${step} .guide-copy`)?.getBoundingClientRect();
        const copyHeight = copy?.height || 72 * scale;
        const copyWidth = copy?.width || (step === 0 ? 320 : 280) * scale;
        let target;
        if (compact) {
            target = { left: bounds.left, top: bounds.top, width: bounds.width, height: Math.min(bounds.height, 280) };
        } else if (step === 0) {
            const editor = document.querySelector('.python-editor').getBoundingClientRect();
            if (bounds.top < editor.top || last.bottom > editor.bottom) return;
            target = { left: bounds.left, top: bounds.top - copyHeight - 8 * scale, width: Math.max(Math.min(bounds.width, 286 * scale), copyWidth), height: last.bottom - bounds.top + copyHeight + 8 * scale };
        } else if (step === 1 || step === 2) {
            target = { left: bounds.left + bounds.width / 2 - copyWidth / 2, top: bounds.top - 3 * scale, width: copyWidth, height: bounds.height + copyHeight + 16 * scale };
        } else {
            target = { left: bounds.left + 3 * scale, top: bounds.top, width: bounds.width - 6 * scale, height: Math.min(bounds.height, 360 * scale) };
        }
        const key = JSON.stringify([guideSession, step, target]);
        if (!force && key === lastGuideTarget.current) return;
        lastGuideTarget.current = key;
        post({ type: 'desk-demo-guide-target', view: compact ? 'compact' : 'full', choosing: compact && !strategyReady, step, session: guideSession, force, ...target });
    };
    const chooseStrategy = (strategy, manual = true) => {
        setSelected(strategy); setSource(sources[strategy]); setDirty(false);
        if (manual) { setStrategyReady(!compact); interact(0); setStep(0); setGuideSession(current => current + 1); }
    };
    const save = () => {
        if (validation.errors.length) return;
        const before = readDemoParameters(selected, sources[selected]);
        const after = readDemoParameters(selected, source);
        if (guiding && step <= 2 && (after.window !== before.window || after.shortWindow !== before.shortWindow)) setStep(2);
        setSources(current => ({ ...current, [selected]: source })); setDirty(false);
        setLogs(current => [...current, { level: 'SYSTEM', key: 'deskSaved' }]);
    };
    const cancel = () => {
        timers.current.forEach(clearTimeout); timers.current = [];
        setRunning(false); setProgress(0);
        setLogs(current => [...current, { level: 'SYSTEM', text: language === 'zh' ? '模拟回测已取消' : language === 'de' ? 'Simulation abgebrochen' : 'Simulation cancelled' }]);
    };
    const run = (manual = true) => {
        if (running || validation.errors.length) return;
        if (!start?.isValid() || !end?.isValid() || start.isAfter(end) || !Number.isFinite(capital) || capital < 10000) {
            setModal('invalid'); return;
        }
        if (manual) { interact(1); setStep(2); }
        setModal(null);
        setRunning(true); setProgress(0);
        const snapshot = simulateDeskRun(selected, capital, start.format('YYYY-MM-DD'), end.format('YYYY-MM-DD'), { source, benchmark, frequency, broker });
        const previous = history.find(entry => entry.strategy === selected);
        const reference = previous || simulateDeskRun(selected, capital, start.format('YYYY-MM-DD'), end.format('YYYY-MM-DD'), { source: sampleSources[selected] || sampleSource, benchmark, frequency, broker });
        const comparison = { kind: previous ? 'previous' : 'example', totalReturn: reference.totalReturn, maxDrawdown: reference.maxDrawdown };
        setLogs([{ level: 'SYSTEM', key: 'deskRunning' }, { level: 'INFO', text: `${demoText('parameters')}: ${snapshot.parameters.shortWindow} / ${snapshot.parameters.window} · ${snapshot.parameters.exposure * 100}%` }, { level: 'SYSTEM', key: 'simulationNote' }]);
        [25, 50, 75, 100].forEach((value, index) => {
            timers.current.push(setTimeout(() => {
                setProgress(value);
                setLogs(current => [...current, { level: 'INFO', text: `${snapshot.strategy} · ${value}% · ${snapshot.start} → ${snapshot.end}` }]);
                if (value === 100) {
                    const entry = { ...snapshot, comparison, key: Date.now(), time: new Date().toLocaleTimeString() };
                    timers.current = [];
                    setRunning(false); setResult(entry); setResultState('complete'); setActiveHistory(entry.key);
                    setHistory(current => [entry, ...current].slice(0, 8));
                    resultPanel.current?.scrollTo({ top: 0 });
                    setLogs(current => [...current, { level: 'SYSTEM', key: 'deskComplete' }]);
                    if (manual) setStep(3);
                    post({ type: 'desk-demo-result', strategy: snapshot.strategy, finalCapital: snapshot.finalCapital });
                }
            }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : (index + 1) * 300));
        });
    };
    const restartGuide = () => {
        if (compact) setStrategyReady(false);
        setPanels({ left: true, editor: true, log: true, right: true });
        setGuideSession(current => current + 1); setStep(0); setGuiding(true);
    };
    handlers.current = {
        overlayOpen: modal !== null || dataOpen,
        revealGuide,
        userInput: () => { if (guiding) post({ type: 'desk-demo-user-input', step, session: guideSession }); },
        skipGuide: () => setGuiding(false),
        restartGuide,
        configure: data => {
            if (['en', 'zh', 'de'].includes(data.language)) setLanguage(data.language);
            setDark(data.theme === 'dark');
            if (data.view && (data.view === 'compact') !== compact) { setCompact(data.view === 'compact'); setEditing(false); }
            if (data.guideViewport) setGuideViewport(data.guideViewport);
            if (data.revealGuide) requestAnimationFrame(() => handlers.current.revealGuide(true));
        },
        guide: data => {
            if (Number.isInteger(data.step) && data.step >= 0 && data.step <= 2) setStep([0, 2, 3][data.step]);
            setGuiding(Boolean(data.playing || data.focus));
            if (data.playing || data.focus) {
                setPanels(current => ({ ...current, ...(data.step === 0 ? { left: true, editor: true } : data.step === 2 ? { right: true } : {}) }));
                if (data.step === 2) resultPanel.current?.scrollTo({ top: 0 });
            }
            if (data.action === 'prepare') {
                if (running) cancel();
                chooseStrategy('simple', false); setCapital(100000); setStart(dayjs('2023-01-01')); setEnd(dayjs('2025-12-31'));
                setBenchmark('000300.SS'); setFrequency('1d'); setBroker('auto');
                setSource(sampleSource.replace('short_window = 5', 'short_window = 10')); setDirty(true);
            }
            if (data.action === 'run') { save(); run(false); }
        }
    };
    useEffect(() => {
        const resize = () => setScale(innerWidth / 1280);
        const reveal = () => handlers.current.revealGuide();
        const input = () => handlers.current.userInput();
        const receive = event => {
            if (event.source !== parent || event.origin !== location.origin || event.data?.type !== 'desk-demo-command') return;
            if (event.data.command === 'configure') handlers.current.configure(event.data);
            if (event.data.command === 'guide') handlers.current.guide(event.data);
            if (event.data.command === 'skip-guide') handlers.current.skipGuide();
            if (event.data.command === 'restart-guide') handlers.current.restartGuide();
        };
        const escape = event => {
            if (event.key === 'Escape' && !event.defaultPrevented && !handlers.current.overlayOpen) post({ type: 'desk-demo-close' });
        };
        addEventListener('resize', resize); addEventListener('message', receive); addEventListener('keydown', escape); addEventListener('desk-guide-layout', reveal);
        addEventListener('pointerdown', input, true); addEventListener('keydown', input, true);
        post({ type: 'desk-demo-ready' });
        return () => { removeEventListener('resize', resize); removeEventListener('message', receive); removeEventListener('keydown', escape); removeEventListener('desk-guide-layout', reveal); removeEventListener('pointerdown', input, true); removeEventListener('keydown', input, true); timers.current.forEach(clearTimeout); };
    }, []);
    useEffect(() => { document.documentElement.lang = language; dayjs.locale(language === 'zh' ? 'zh-cn' : language); }, [language]);
    useEffect(() => {
        if (!guiding || running || step === 3 || validation.errors.length || (compact && !strategyReady) || (editing && matchMedia('(pointer: coarse)').matches)) return;
        const before = readDemoParameters(selected, sources[selected]);
        const after = readDemoParameters(selected, source);
        const changed = after.window !== before.window || after.shortWindow !== before.shortWindow;
        if (!changed) { if (step === 1) setStep(0); return; }
        if (step === 0 || step === 2) {
            const timer = setTimeout(() => setStep(1), 600);
            return () => clearTimeout(timer);
        }
    }, [source, sources, selected, guiding, running, step, validation, editing, compact, strategyReady]);
    useEffect(() => { requestAnimationFrame(() => handlers.current.revealGuide()); }, [step, guiding, scale, selected, guideSession, compact, strategyReady]);
    useEffect(() => { post({ type: 'desk-demo-guide-step', step, session: guideSession, guiding, running, choosing: compact && !strategyReady }); }, [step, guideSession, guiding, running, compact, strategyReady]);
    useEffect(() => { logLines.current?.scrollTo({ top: logLines.current.scrollHeight }); }, [logs, logTab]);
    const number = value => new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(value);
    const resultWidth = guideViewport ? Math.max(0, (guideViewport.width - 24) / scale) : undefined;
    const toggle = key => { interact(step); setPanels(current => ({ ...current, [key]: !current[key] })); };
    const exportResult = () => {
        const csv = 'date,equity\n' + result.dates.map((date, i) => `${date},${(result.equity[i] * result.capital).toFixed(2)}`).join('\n');
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
        const link = document.createElement('a'); link.href = url; link.download = 'simtradedesk-demo.csv'; link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    if (compact) return <MobileExperiment strategyReady={strategyReady} onConfirmStrategy={() => setStrategyReady(true)} language={language} dark={dark} selected={selected} sources={sources} source={source} onStrategy={chooseStrategy} onParameter={(name, value) => { setSource(current => updateDemoParameter(current, name, value)); setDirty(true); }} onEditing={setEditing} dirty={dirty} validation={validation} save={save} run={run} cancel={cancel} start={start} end={end} setStart={value => setStart(value ? dayjs(value) : null)} setEnd={value => setEnd(value ? dayjs(value) : null)} capital={capital} setCapital={setCapital} benchmark={benchmark} setBenchmark={setBenchmark} running={running} progress={progress} result={result} resultState={resultState} history={history} onHistory={entry => { setResult(entry); setActiveHistory(entry.key); setResultState('history'); }} exportResult={exportResult} step={step} guiding={guiding} session={guideSession} t={t} text={demoText} number={number} invalid={modal === 'invalid'} />;
    return <ConfigProvider locale={language === 'zh' ? zhCN : language === 'de' ? deDE : enUS} getPopupContainer={popupContainer} theme={{
        algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
        token: { colorPrimary: '#f63b83', colorBgLayout: '#f5f5f5', borderRadius: 6, fontSize: 13, controlHeight: 32, controlHeightSM: 24 },
        components: { Segmented: { trackBg: dark ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.04)', itemSelectedBg: dark ? 'rgba(255,255,255,.18)' : '#fff' } }
    }}>
        <div className={`app-desktop ${dark ? 'dark' : ''}`} data-step={step} data-guiding={guiding} style={{ transform: `scale(${scale})` }}>
            <header className="app-header"><div className="guide-controls"><strong>SimTradeDesk</strong>{guiding ? <Button className="guide-skip" size="small" type="text" onClick={() => setGuiding(false)}>{demoText('guideSkip')}</Button> : null}<Button className="guide-restart" size="small" type="text" disabled={running} onClick={restartGuide}>{demoText('guideRestart')}</Button></div><Segmented size="small" value="backtest" options={[{ label: t('tab.backtest'), value: 'backtest', icon: <PlayCircleOutlined /> }, { label: t('tab.optimizer'), value: 'optimizer', icon: <ExperimentOutlined />, disabled: true }]} /><Space size={8} className="header-actions">
                {[[MenuFoldOutlined, 'left', 'strategy'], [EditOutlined, 'editor', 'editor'], [CodeOutlined, 'log', 'log'], [BarChartOutlined, 'right', 'result']].map(([Icon, key, label]) => <Tooltip key={key} title={t(`panel.${label}.collapse`)}><Button size="small" type="text" icon={<Icon />} style={{ color: panels[key] ? '#f63b83' : undefined }} onClick={() => toggle(key)} aria-label={t(`panel.${label}.collapse`)} /></Tooltip>)}
                <Dropdown placement="bottomRight" trigger={['click']} menu={{ items: [{ key: 'data', label: demoText('data'), onClick: () => { interact(step); setDataOpen(true); } }] }}><Button size="small" type="text" icon={<UserOutlined />} aria-label={demoText('data')} /></Dropdown>
            </Space></header>
            <div className="run-panel"><ConfigProvider theme={{ token: { fontSize: 12 } }}><Space size={6} wrap>
                <label>{t('run.startDate')} <DatePicker size="small" value={start} format="YYYY-M-D" style={{ width: 114 }} allowClear={false} disabled={running} disabledDate={date => end && date.isAfter(end)} onChange={value => { interact(1); setStart(value); }} /></label>
                <label>{t('run.endDate')} <DatePicker size="small" value={end} format="YYYY-M-D" style={{ width: 114 }} allowClear={false} disabled={running} disabledDate={date => start && date.isBefore(start)} onChange={value => { interact(1); setEnd(value); }} /></label>
                <label>{t('run.capital')} <InputNumber aria-label={t('run.capital')} size="small" min={10000} step={10000} value={capital} disabled={running} style={{ width: 90 }} onChange={value => { interact(1); setCapital(value); }} /></label>
                <label>{t('run.frequency')} ({demoText('configurationOnly')}) <Select size="small" value={frequency} style={{ width: 80 }} disabled={running} options={[{ value: '1d', label: language === 'zh' ? '日线' : language === 'de' ? 'Täglich' : 'Daily' }, { value: '1m', label: '1 min' }]} onChange={value => { interact(1); setFrequency(value); }} /></label>
                <label>{t('run.benchmark')} <Select size="small" value={benchmark} style={{ width: 105 }} disabled={running} options={[{ value: '000300.SS', label: language === 'zh' ? '沪深300' : 'CSI 300' }, { value: '000905.SS', label: language === 'zh' ? '中证500' : 'CSI 500' }]} onChange={value => { interact(1); setBenchmark(value); }} /></label>
                <label>{t('run.brokerProfile')} ({demoText('configurationOnly')}) <Select size="small" value={broker} style={{ width: 87 }} disabled={running} options={['auto', 'guosheng', 'dongguan', 'shanxi'].map(value => ({ value, label: t(`run.broker.${value}`) }))} onChange={value => { interact(1); setBroker(value); }} /></label>
                <Button className="demo-run" disabled={validation.errors.length > 0} type="primary" size="small" icon={<PlayCircleOutlined />} loading={running} onClick={() => run()}>{t('run.btn.run')}</Button>
                {running ? <Button danger size="small" icon={<StopOutlined />} onClick={() => { interact(1); cancel(); }}>{t('run.btn.cancel')}</Button> : null}
            </Space></ConfigProvider><details className="setting-notes"><summary>{demoText('settingsTitle')}</summary><p>{demoText('dateHelp')}</p><p>{demoText('capitalHelp')}</p><p>{demoText('benchmarkHelp')}</p><p>{demoText('configurationHelp')}</p></details></div>
            <main className="workbench" style={{ gridTemplateColumns: `${panels.left ? '220px' : '0px'} ${panels.editor || panels.log ? 'minmax(0,1fr)' : '0px'} ${panels.right ? '36%' : '0px'}` }}>
                <aside className="left-pane" hidden={!panels.left}><section className="strategy-panel"><div className="pane-heading"><strong>{t('strategy.title')}</strong><Button size="small" icon={<PlusOutlined />} onClick={() => { interact(0); setName(''); setCreating(!creating); }} aria-label={t('strategy.btn.create')} /></div>
                    {creating ? <Input.Search size="small" style={{ marginBottom: 8 }} value={name} placeholder={t('strategy.namePlaceholder')} enterButton={t('strategy.btn.create')} onChange={event => setName(event.target.value)} onSearch={() => {
                        const strategy = name.trim();
                        if (!strategy || sources[strategy]) return;
                        setSources(current => ({ ...current, [strategy]: sampleSource })); setSelected(strategy); setSource(sampleSource); setDirty(false); setCreating(false);
                    }} /> : null}
                    {Object.keys(sources).map(strategy => <button className={`strategy-item ${selected === strategy ? 'selected' : ''}`} key={strategy} disabled={running} onClick={() => chooseStrategy(strategy)} aria-pressed={selected === strategy}>{strategy}</button>)}
                    <StrategyDescription strategy={selected} text={demoText} />
                </section><section className="multi-panel"><strong>{t('multiStrategy.title')}</strong>{Object.keys(sources).map((strategy, i) => <label key={strategy}><Checkbox disabled>{strategy}</Checkbox><InputNumber size="small" value={i === 0 ? 100 : 0} disabled style={{ width: 58 }} /> %</label>)}<Button size="small" disabled>{t('multiStrategy.btn.run')}</Button></section>
                <section className="terminal-panel"><div className="pane-heading"><span>{t('terminal.title')}</span><span className="terminal-dot" /></div><div className="terminal-text">Python 3.12.0<br />SimTradeDesk — demo<br /><br />{demoText('terminal')}</div><Input size="small" variant="borderless" prefix="$" onPressEnter={event => { interact(0); setLogs(current => [...current, { level: 'SYSTEM', text: demoText('terminalReply') }]); event.currentTarget.value = ''; }} aria-label={t('terminal.title')} /></section></aside>
                <div className="center-pane" hidden={!panels.editor && !panels.log} style={{ gridTemplateRows: `${panels.editor ? (panels.log ? '75%' : '100%') : '0px'} ${panels.log ? '1fr' : '0px'}` }}>
                    <section className="editor-panel" hidden={!panels.editor}><div className="editor-toolbar"><Space size={8}><strong>{selected}</strong><span className="secondary">backtest.py</span><Button type="text" size="small" icon={<PlusOutlined />} disabled>live.py</Button>{dirty ? <Tag color="orange">{t('editor.unsaved')}</Tag> : null}</Space><Space size={8}><label>{t('editor.fontSize')} <InputNumber size="small" min={10} max={24} value={fontSize} style={{ width: 48 }} onChange={value => value && setFontSize(value)} /></label><Button className="demo-version" disabled={validation.errors.length > 0} size="small" icon={<TagOutlined />} onClick={() => { interact(0); setName(''); setModal('version'); }}>{t('version.btn.create')}</Button><Button className="demo-save" disabled={validation.errors.length > 0} size="small" type={dirty ? 'primary' : 'default'} icon={<SaveOutlined />} onClick={() => { interact(0); save(); }}>{t('editor.btn.save')}</Button></Space></div>
                    <div className="parameter-help"><p>{demoText(selected === '5mv' || selected === 'random' ? 'parameterHelpMA' : 'parameterHelp')}</p>{validation.errors.length ? <ul className="parameter-errors" role="alert">{validation.errors.map((error, index) => <li key={index}>{demoText(error.key).replace('{name}', error.name || '')}</li>)}</ul> : dirty && JSON.stringify(validation.parameters) === JSON.stringify(readDemoParameters(selected, sources[selected])) ? <p className="parameter-note" role="status">{demoText('parameterUnchanged')}</p> : null}</div>
                    <Suspense fallback={<div className="loading-editor"><Spin size="small" /></div>}><Editor onEditingChange={setEditing} strategy={selected} guideSession={guideSession} value={localizeComments(source, language)} dark={dark} fontSize={fontSize} guiding={guiding && step === 0} onSave={() => { interact(0); save(); }} onChange={value => {
                        interact(0);
                        const updated = localizeComments(value, 'zh');
                        setSource(updated); setDirty(true);
                    }} /></Suspense></section>
                    <section className="log-panel" hidden={!panels.log}><div className="log-tabs"><button className={logTab === 'all' ? 'active' : ''} onClick={() => setLogTab('all')}>{t('log.tab.all')}</button><button className={logTab === 'errors' ? 'active' : ''} onClick={() => setLogTab('errors')}>{t('log.tab.errors')}</button>{running ? <span>{progress}% · {Math.round(progress * 1.2)}/120</span> : null}</div>{running ? <div className="run-progress"><span style={{ width: `${progress}%` }} /></div> : null}<div ref={logLines} className="log-lines">{logs.filter(log => logTab === 'all' || log.level === 'ERROR').map((log, i) => <div className={`log-${log.level}`} key={i}>[{log.level}] {log.key ? demoText(log.key) : log.text}</div>)}</div></section>
                </div>
                <section ref={resultPanel} className="result-panel" hidden={!panels.right} aria-busy={running} onPointerDown={() => { if (step === 3) setGuiding(false); }} onFocusCapture={() => { if (step === 3) setGuiding(false); }}>{guiding && step === 3 ? <p className="result-guide-message" role="status" style={{ maxWidth: resultWidth }}>{demoText('guideResult')}</p> : null}<div className="result-export"><span className="result-status" role="status" aria-live="polite">{demoText(running ? 'deskRunning' : resultState)}</span><Button size="small" icon={<DownloadOutlined />} onClick={exportResult}>{t('result.export.btn')}</Button></div><Alert type="info" showIcon title={`${result.start} → ${result.end} · ${demoText('deskData')}`} style={{ marginBottom: 6, padding: '3px 8px', fontSize: 11 }} /><div className="result-rating"><span className="secondary">{demoText('simulatedBalance')}</span><strong>{result.strategy} · {number(result.finalCapital)}</strong></div>
                    <ResultSummary result={result} t={t} text={demoText} number={number} maxWidth={resultWidth} />
                    {resultState !== 'example' && !running ? <NextActions text={demoText} onEdit={() => { restartGuide(); }} /> : null}
                    <details className="result-details" onToggle={event => setCharts(event.currentTarget.open)}><summary>{demoText('showCharts')}</summary>{charts ? <>
                    <Divider style={{ margin: '10px 0', fontSize: 12 }}>{t('result.chart.nav', { benchmark: result.benchmarkCode })}</Divider><div className="trade-toggles"><Checkbox checked={buy} onChange={event => setBuy(event.target.checked)}><span style={{ color: '#ef5350' }}>{t('result.series.buy')}</span></Checkbox><Checkbox checked={sell} onChange={event => setSell(event.target.checked)}><span style={{ color: '#26a69a' }}>{t('result.series.sell')}</span></Checkbox></div>
                    <Suspense fallback={<div className="result-chart" />}><Chart result={result} dark={dark} buy={buy} sell={sell} t={t} /></Suspense><Divider style={{ margin: '10px 0', fontSize: 12 }}>{t('result.chart.pnl')}</Divider><Suspense fallback={<div className="result-chart" />}><Chart result={result} kind="pnl" dark={dark} t={t} /></Suspense>
                    <Divider style={{ margin: '10px 0', fontSize: 12 }}>{t('result.chart.drawdown')}</Divider><Suspense fallback={<div className="result-chart" />}><Chart result={result} kind="drawdown" dark={dark} t={t} /></Suspense>
                    </> : null}</details>
                    <Divider style={{ margin: '10px 0', fontSize: 12 }}>{t('result.table.trades')}</Divider><Table className="trade-table" size="small" rowKey="index" pagination={{ pageSize: 5, size: 'small', hideOnSinglePage: true }} dataSource={result.changes} columns={[{ title: t('result.table.date'), render: (_, row) => result.dates[row.index] }, { title: t('result.table.side'), render: (_, row) => <Tag color={row.side === 'buy' ? 'red' : 'cyan'}>{t(`result.series.${row.side}`)}</Tag> }, { title: t('result.series.strategyNav'), render: (_, row) => number(result.equity[row.index]) }]} />
                    <Divider style={{ margin: '10px 0', fontSize: 12 }}>{t('result.history.scope.all')}</Divider><Table className="history-table" size="small" pagination={false} dataSource={history} rowClassName={row => row.key === activeHistory ? 'history-active' : ''} columns={[{ title: t('strategy.title'), dataIndex: 'strategy', render: (_, row) => <Button type="link" size="small" aria-pressed={row.key === activeHistory} onClick={() => { interact(2); setResult(row); setActiveHistory(row.key); setResultState('history'); }}>{row.strategy}</Button> }, { title: t('result.table.time'), dataIndex: 'time' }, { title: t('result.metric.totalReturn'), render: (_, row) => `${number(row.totalReturn * 100)}%` }, { title: t('result.metric.maxDrawdown'), render: (_, row) => `${number(row.maxDrawdown * 100)}%` }]} />
                    <p className="simulation-note">{demoText('simulationNote')}</p>
                </section>
            </main>
            {guiding && !running ? <Guide step={step} scale={scale} viewport={guideViewport} text={demoText(step === 0 ? (selected === '5mv' || selected === 'random' ? 'guideEditMA' : 'guideEdit') : step === 1 ? 'guideSave' : step === 2 ? 'guideRun' : 'guideResult')} /> : null}
            <Modal open={modal !== null} getContainer={popupContainer} title={modal === 'invalid' ? demoText('invalid') : t('version.btn.create')} onCancel={() => setModal(null)} onOk={() => {
                if (modal === 'version') { save(); setLogs(current => [...current, { level: 'SYSTEM', text: `${demoText('versionSaved')}: ${name.trim() || selected}` }]); } setModal(null);
            }}>{modal !== 'invalid' ? <Input value={name} onChange={event => setName(event.target.value)} placeholder={demoText('version')} /> : null}</Modal>
            <Drawer open={dataOpen} getContainer={popupContainer} title={demoText('data')} onClose={() => setDataOpen(false)} width={520}><Alert type="info" showIcon title={demoText('deskData')} /><Table size="small" pagination={{ pageSize: 12 }} dataSource={result.dates.map((date, i) => ({ key: i, date, close: (result.benchmark[i] * 100).toFixed(2) }))} columns={[{ title: t('result.table.date'), dataIndex: 'date' }, { title: t('result.table.close'), dataIndex: 'close' }]} /></Drawer>
        </div>
    </ConfigProvider>;
}

createRoot(document.getElementById('root')).render(<LoadBoundary message={demoLabels[initialLanguage].workspaceFailed}><DeskDemo /></LoadBoundary>);
