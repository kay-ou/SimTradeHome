// Visual contracts: SimTradeDeskX App.tsx, RunPanel, StrategyPanel, EditorPanel,
// LogConsole and ResultPanel. Only demonstration state is implemented here.
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import dayjs from 'dayjs';
import 'dayjs/locale/zh-cn';
import 'dayjs/locale/de';
import labels from './labels.json';
import sampleSource from './sample-strategy.txt';
import sample5mv from './sample-5mv.txt';
import sampleRandom from './sample-random.txt';
import demoLabels from './demo-labels.json';
import { exportDemoCSV, readDemoParameters, simulateDeskRun, snapshotSettings, updateDemoParameter, validateDemoParameters } from './model.mjs';
import { readDemoDraft, writeDemoDraft } from './draft.mjs';
import UnsavedDialog from './unsaved-dialog.jsx';
import MobileExperiment from './mobile-experiment.jsx';
import LoadBoundary from './load-boundary.jsx';

const DesktopWorkspace = lazy(() => import('./desktop-workspace.jsx'));
const query = new URLSearchParams(location.search);
const initialLanguage = ['en', 'zh', 'de'].includes(query.get('lang')) ? query.get('lang') : 'en';
const post = data => { if (parent !== window) parent.postMessage(data, location.origin); };
const sampleSources = { simple: sampleSource, '5mv': sample5mv, random: sampleRandom };

function DeskDemo() {
    const [draft] = useState(() => readDemoDraft());
    const [storageReady, setStorageReady] = useState(true);
    const [pendingSwitch, setPendingSwitch] = useState(null);
    const [language, setLanguage] = useState(initialLanguage);
    const [dark, setDark] = useState(query.get('theme') === 'dark');
    const [scale, setScale] = useState(innerWidth / 1280);
    const [compact, setCompact] = useState(query.get('view') === 'compact');
    const [strategyReady, setStrategyReady] = useState(false);
    const [charts, setCharts] = useState(false);
    const [selected, setSelected] = useState(draft?.selected || 'simple');
    const [sources, setSources] = useState(draft?.sources || sampleSources);
    const [source, setSource] = useState(draft?.source ?? sampleSource);
    const [dirty, setDirty] = useState(Boolean(draft && draft.source !== draft.sources[draft.selected]));
    const [editing, setEditing] = useState(false);
    const [fontSize, setFontSize] = useState(13);
    const [start, setStart] = useState(() => draft ? draft.start ? dayjs(draft.start) : null : dayjs('2023-01-01'));
    const [end, setEnd] = useState(() => draft ? draft.end ? dayjs(draft.end) : null : dayjs('2025-12-31'));
    const [capital, setCapital] = useState(draft ? draft.capital : 100000);
    const [frequency, setFrequency] = useState(draft?.frequency || '1d');
    const [benchmark, setBenchmark] = useState(draft?.benchmark || '000300.SS');
    const [broker, setBroker] = useState(draft?.broker || 'auto');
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
    const announceReady = useCallback(view => post({ type: 'desk-demo-view-ready', view }), []);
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
        if (!guiding || running || pendingSwitch) return;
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
    const applyStrategy = (strategy, create = false, manual = true) => {
        if (create) setSources(current => ({ ...current, [strategy]: sampleSource }));
        setSelected(strategy); setSource(create ? sampleSource : sources[strategy]); setDirty(false); setCreating(false);
        if (manual) { setStrategyReady(!compact); interact(0); setStep(0); setGuideSession(current => current + 1); }
    };
    const chooseStrategy = (strategy, manual = true) => {
        if (manual && strategy === selected) return;
        if (manual && dirty) { setPendingSwitch({ strategy, create: false }); return; }
        applyStrategy(strategy, false, manual);
    };
    const createStrategy = () => {
        const strategy = name.trim();
        if (!strategy || sources[strategy]) return;
        if (dirty) { setPendingSwitch({ strategy, create: true }); return; }
        applyStrategy(strategy, true);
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
        const comparison = { kind: previous ? 'previous' : 'example', totalReturn: reference.totalReturn, maxDrawdown: reference.maxDrawdown, settings: snapshotSettings(reference) };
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
        overlayOpen: modal !== null || dataOpen || pendingSwitch !== null,
        revealGuide,
        userInput: () => { if (guiding) post({ type: 'desk-demo-user-input', step, session: guideSession }); },
        skipGuide: () => setGuiding(false),
        restartGuide,
        configure: data => {
            if (['en', 'zh', 'de'].includes(data.language)) setLanguage(data.language);
            setDark(data.theme === 'dark');
            if (data.view && (data.view === 'compact') !== compact) { setCompact(data.view === 'compact'); setEditing(false); }
            if (data.view === 'compact' && (!compact || data.startAtStrategy)) {
                setStrategyReady(false); setStep(0); setEditing(false); setPendingSwitch(null); setModal(null); setDataOpen(false);
                setGuideSession(current => current + 1);
            }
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
        if (!guiding || running || pendingSwitch || step === 3 || validation.errors.length || (compact && !strategyReady) || (editing && matchMedia('(pointer: coarse)').matches)) return;
        const before = readDemoParameters(selected, sources[selected]);
        const after = readDemoParameters(selected, source);
        const changed = after.window !== before.window || after.shortWindow !== before.shortWindow;
        if (!changed) { if (step === 1) setStep(0); return; }
        if (step === 0 || step === 2) {
            const timer = setTimeout(() => setStep(1), 600);
            return () => clearTimeout(timer);
        }
    }, [source, sources, selected, guiding, running, step, validation, editing, compact, strategyReady, pendingSwitch]);
    useEffect(() => { setStorageReady(writeDemoDraft({ selected, sources, source, start: start?.format('YYYY-MM-DD') || null, end: end?.format('YYYY-MM-DD') || null, capital, frequency, benchmark, broker })); }, [selected, sources, source, start, end, capital, frequency, benchmark, broker]);
    useEffect(() => { requestAnimationFrame(() => handlers.current.revealGuide()); }, [step, guiding, scale, selected, guideSession, compact, strategyReady]);
    useEffect(() => { post({ type: 'desk-demo-guide-step', step, session: guideSession, guiding, running, choosing: compact && !strategyReady }); }, [step, guideSession, guiding, running, compact, strategyReady]);
    useEffect(() => { logLines.current?.scrollTo({ top: logLines.current.scrollHeight }); }, [logs, logTab]);
    const number = value => new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(value);
    const resultWidth = guideViewport ? Math.max(0, (guideViewport.width - 24) / scale) : undefined;
    const toggle = key => { interact(step); setPanels(current => ({ ...current, [key]: !current[key] })); };
    const exportResult = () => {
        const csv = exportDemoCSV(result, demoText('simulationNote'));
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
        const link = document.createElement('a'); link.href = url; link.download = 'simtradedesk-demo.csv'; link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    const draftMessage = demoText(!storageReady ? 'draftUnavailable' : draft ? 'draftRestored' : 'draftAutosave');
    const compactView = compact ? <MobileExperiment onReady={announceReady} draftMessage={draftMessage} strategyReady={strategyReady} onConfirmStrategy={() => { setStrategyReady(true); setStep(0); }} language={language} dark={dark} selected={selected} sources={sources} source={source} onStrategy={chooseStrategy} onParameter={(name, value) => { if (step === 3) setStep(0); setSource(current => updateDemoParameter(current, name, value)); setDirty(true); }} onEditing={setEditing} dirty={dirty} validation={validation} save={save} run={run} cancel={cancel} start={start} end={end} setStart={value => setStart(value ? dayjs(value) : null)} setEnd={value => setEnd(value ? dayjs(value) : null)} capital={capital} setCapital={setCapital} benchmark={benchmark} setBenchmark={setBenchmark} running={running} progress={progress} result={result} resultState={resultState} history={history} onHistory={entry => { setResult(entry); setActiveHistory(entry.key); setResultState('history'); }} exportResult={exportResult} step={step} guiding={guiding} session={guideSession} t={t} text={demoText} number={number} invalid={modal === 'invalid'} /> : null;
    return <>{compactView || <Suspense fallback={<p className="workspace-loading" role="status">{demoText('workspaceLoading')}</p>}><DesktopWorkspace onReady={announceReady} {...{ language, dark, scale, charts, setCharts, selected, sources, source, setSource, dirty, setDirty, setEditing, fontSize, setFontSize, start, setStart, end, setEnd, capital, setCapital, frequency, setFrequency, benchmark, setBenchmark, broker, setBroker, result, setResult, running, progress, logs, setLogs, logTab, setLogTab, history, buy, setBuy, sell, setSell, panels, step, guiding, setGuiding, guideSession, guideViewport, modal, setModal, name, setName, creating, setCreating, dataOpen, setDataOpen, resultState, setResultState, activeHistory, setActiveHistory, resultPanel, logLines, t, demoText, number, chooseStrategy, createStrategy, save, run, cancel, exportResult, restartGuide, interact, toggle, validation, resultWidth, draftMessage }} /></Suspense>}{pendingSwitch ? <UnsavedDialog text={demoText} dark={dark} viewport={guideViewport} invalid={validation.errors.length > 0} onCancel={() => setPendingSwitch(null)} onSave={() => { save(); applyStrategy(pendingSwitch.strategy, pendingSwitch.create); setPendingSwitch(null); }} onDiscard={() => { applyStrategy(pendingSwitch.strategy, pendingSwitch.create); setPendingSwitch(null); }} /> : null}</>;
}

createRoot(document.getElementById('root')).render(<LoadBoundary message={demoLabels[initialLanguage].workspaceFailed}><DeskDemo /></LoadBoundary>);
