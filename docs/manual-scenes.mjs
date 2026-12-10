import { simulateDeskRun, validateDemoParameters, updateDemoParameter, exportDemoCSV } from '../demo/src/model.mjs';
import sampleSource from '../demo/src/sample-strategy.txt';
import { localizeStrategy } from '../demo/src/localize-strategy.mjs';
import { styleBrandNames } from '../js/brand-names.mjs';

const make = (tag, text, className = '') => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    node.className = className;
    return node;
};
const defaults = () => ({ source: sampleSource, saved: sampleSource, start: '2023-01-01', end: '2025-12-31', capital: 100000, frequency: '1d', broker: 'auto', result: null, history: [], versions: [], phase: 'ready', dataPhase: 'ready', accountPhase: 'ready', theme: 'light', selected: new Set(), logFilter: 'all' });
export const createExampleState = defaults;

export function mountScene(root, chapter, ui, state, onSelect, onThemeChange, onAction = () => {}) {
    const language = document.documentElement.lang.split('-')[0];
    const localized = source => localizeStrategy(source, language);
    root.replaceChildren();
    root.dataset.layout = 'interactive';
    root.className = `teaching-scene ${state.theme === 'dark' ? 'scene-dark' : ''}`;
    const button = (text, action, primary = false) => {
        const node = make('button', text, primary ? 'primary' : 'secondary');
        node.type = 'button'; node.addEventListener('click', action); return node;
    };
    const control = (node, id) => { (node.matches('label') ? node.querySelector('input, select') : node).dataset.control = id; return node; };
    const field = (label, value, type = 'text', change, attrs = {}) => {
        const wrap = make('label', undefined, 'teaching-field');
        wrap.append(make('span', label));
        if (!change && type !== 'password') { wrap.append(make('output', String(value), 'teaching-field-output')); return wrap; }
        const input = make('input'); input.type = type; input.value = String(value); input.setAttribute('aria-label', label);
        Object.assign(input, attrs);
        if (change) input.addEventListener('input', () => change(input.value)); else input.readOnly = true;
        wrap.append(input); return wrap;
    };
    const select = (label, value, options, change) => {
        const wrap = make('label', undefined, 'teaching-field'); wrap.append(make('span', label));
        const input = make('select'); input.setAttribute('aria-label', label);
        for (const [id, text] of options) { const option = make('option', text); option.value = id; input.append(option); }
        input.value = value; input.addEventListener('change', () => change(input.value)); wrap.append(input); return wrap;
    };
    const zone = (index, title, ...children) => {
        const box = make('section', undefined, 'teaching-zone');
        index = Math.min(index, chapter.parts.length - 1);
        box.dataset.region = index;
        const label = button(`${index + 1} · ${title}`, () => onSelect(index)); label.className = 'hotspot-label';
        label.setAttribute('aria-label', chapter.parts[index].title);
        box.append(label, ...children); return box;
    };
    const table = (headers, rows) => {
        const wrap = make('div', undefined, 'teaching-table-scroll'), t = make('table');
        const head = make('thead'), hr = make('tr'); headers.forEach(x => hr.append(make('th', x))); head.append(hr); t.append(head);
        const body = make('tbody');
        rows.forEach(row => { const tr = make('tr'); row.forEach(value => { const td = make('td'); td.append(value instanceof Node ? value : document.createTextNode(String(value))); tr.append(td); }); body.append(tr); });
        t.append(body); wrap.append(t); return wrap;
    };
    const bar = make('div', undefined, 'desk-bar'); bar.append(make('strong', 'SimTradeDesk'));
    const tabs = make('div', undefined, 'desk-tabs'); tabs.append(make('span', ui.backtest, 'selected'), make('span', ui.optimizer));
    bar.append(tabs); root.append(bar);
    const status = make('p', ui.schematic, 'scene-status'); status.setAttribute('role', 'status'); root.append(status);
    const message = text => { status.textContent = text; };
    const redraw = () => mountScene(root, chapter, ui, state, onSelect, onThemeChange, onAction).select(state.step || 0, state.taskSelector);
    const dialog = (title, content, action, closeEvent = 'dialog-close', confirmEvent) => {
        const modal = make('dialog', undefined, 'teaching-modal');
        modal.append(make('h3', title), content);
        const actions = make('div', undefined, 'teaching-actions');
        actions.append(control(button(ui.cancel, () => modal.close()), closeEvent), control(button(ui.confirm, () => { if (action() !== false) { if (confirmEvent) onAction(confirmEvent); modal.close(); } }, true), confirmEvent || closeEvent));
        modal.append(actions); root.append(modal); modal.addEventListener('close', () => { modal.remove(); onAction(closeEvent); }); styleBrandNames(modal); modal.showModal();
    };
    const percent = value => `${(value * 100).toFixed(2)}%`;
    const run = () => {
        const valid = validateDemoParameters('simple', state.source);
        if (valid.errors.length || !Number.isFinite(state.capital) || state.capital < 1000 || !state.start || !state.end || state.start > state.end) { message(ui.invalid); onAction('run', false); return; }
        if (state.saved !== state.source) { message(ui.saveFirst); onAction('run', false); return; }
        state.result = simulateDeskRun('simple', state.capital, state.start, state.end, { source: state.source, frequency: state.frequency, broker: state.broker });
        state.history.push({ ...state.result, id: state.history.length + 1 });
        state.phase = 'completed'; redraw(); onAction('run');
    };
    const chart = results => {
        const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('viewBox', '0 0 500 150'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', ui.chartLabel); svg.classList.add('teaching-chart');
        const series = results.length === 1 && results[0].benchmark ? [...results, { equity: results[0].benchmark }] : results;
        const values = series.flatMap(r => r.equity), min = Math.min(...values), max = Math.max(...values);
        series.forEach((r, k) => { const line = document.createElementNS(ns, 'polyline'); line.setAttribute('points', r.equity.map((v, i) => `${10 + i / (r.equity.length - 1) * 480},${140 - (v - min) / (max - min || 1) * 125}`).join(' ')); line.setAttribute('fill', 'none'); line.setAttribute('stroke', k ? '#648aa4' : '#f63b83'); line.setAttribute('stroke-width', '2'); svg.append(line); });
        return svg;
    };
    const resultPanel = index => {
        const result = state.result || simulateDeskRun('simple', state.capital, state.start, state.end, { source: state.source });
        const body = make('div');
        body.append(table([ui.totalReturn, ui.annualReturn, ui.maxDrawdown], [[percent(result.totalReturn), percent(result.metrics.annualReturn), percent(result.maxDrawdown)]]), chart([result]));
        body.append(control(button(ui.resultDetails, () => {
            if (chapter.id === 'first-backtest' && !state.result) { message(ui.noResult); return; }
            const details = make('div');
            details.append(make('p', `${ui.sample} · backtest.py`), make('p', `${result.start} — ${result.end}`), make('p', `${ui.capital}: ${result.capital} · ${ui.short}: ${result.parameters.shortWindow} · ${ui.long}: ${result.parameters.window}`));
            dialog(ui.resultDetails, details, () => true, 'result-close'); onAction('result-review');
        }), 'result-review'));
        body.append(control(button('CSV', () => {
            if (chapter.id === 'first-backtest' && !state.result) { message(ui.noResult); return; }
            const blob = new Blob([exportDemoCSV(result, ui.schematic)], { type: 'text/csv;charset=utf-8' });
            const url = URL.createObjectURL(blob), a = make('a'); a.href = url; a.download = 'simtrade-teaching.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
            onAction('csv-export');
        }), 'csv-export'));
        return zone(index, ui.result, body);
    };
    const editorPanel = index => {
        const text = make('textarea', undefined, 'teaching-code'); text.value = localized(state.source); text.spellcheck = false; text.setAttribute('aria-label', ui.editor);
        control(text, 'parameter-edit');
        const saved = make('span', state.source === state.saved ? ui.saved : ui.dirty, 'teaching-saved');
        text.addEventListener('input', () => {
            state.source = localizeStrategy(text.value, 'en'); saved.textContent = state.source === state.saved ? ui.saved : ui.dirty;
            const valid = validateDemoParameters('simple', state.source);
            const changed = validateDemoParameters('simple', sampleSource);
            onAction('parameter-edit', !valid.errors.length && (valid.parameters.shortWindow !== changed.parameters.shortWindow || valid.parameters.window !== changed.parameters.window));
            onAction('save', false); onAction('run', false);
        });
        const save = () => { if (validateDemoParameters('simple', state.source).errors.length) { message(ui.invalid); onAction('save', false); return; } state.saved = state.source; saved.textContent = ui.saved; message(ui.saved); onAction('save'); };
        text.addEventListener('keydown', event => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); save(); } });
        const actions = make('div', undefined, 'teaching-actions');
        actions.append(make('span', 'backtest.py'), saved, control(button(ui.save, save), 'save'), button(ui.newVersion, () => {
            const input = field(ui.name, '', 'text', () => {}); const control = input.querySelector('input');
            dialog(ui.newVersion, input, () => { if (!control.value.trim()) { control.focus(); return false; } state.versions.push({ name: control.value.trim(), source: state.source }); save(); redraw(); });
        }));
        return zone(index, ui.editor, actions, text);
    };
    const settingsPanel = index => {
        const fields = make('div', undefined, 'teaching-fields');
        const changed = () => { onAction('settings-change', !!state.start && !!state.end && state.start <= state.end && Number.isFinite(state.capital) && state.capital >= 1000); onAction('run', false); };
        fields.append(control(field(ui.start, state.start, 'date', v => { state.start = v; changed(); }), 'settings-change'), control(field(ui.end, state.end, 'date', v => { state.end = v; changed(); }), 'settings-change'), control(field(ui.capital, state.capital, 'number', v => { state.capital = Number(v); changed(); }, { min: 1000, step: 10000 }), 'settings-change'), control(select(ui.frequency, state.frequency, [['1d', ui.daily], ['1m', ui.minute]], v => { state.frequency = v; changed(); }), 'settings-change'), field(ui.benchmark, '000300.SS'), control(select(ui.broker, state.broker, [['auto', 'auto'], ['guosheng', 'guosheng'], ['dongguan', 'dongguan'], ['shanxi', 'shanxi']], v => { state.broker = v; changed(); }), 'settings-change'));
        const actions = make('div', undefined, 'teaching-actions'); actions.append(control(button(ui.run, run, true), 'run'), button(ui.showFailure, () => message(ui.invalid)));
        if (chapter.id === 'run-settings') actions.append(control(button(ui.data, () => { state.drawer = true; redraw(); onAction('data-open'); }), 'data-open'));
        return zone(index, ui.backtest, fields, actions);
    };
    const logsPanel = index => {
        const lines = make('pre', `[INFO] ${ui.sample}\n${state.phase === 'completed' ? `[INFO] ${ui.completed}` : `[INFO] ${ui.ready}`}\n[ERROR] ${ui.error}`, 'teaching-log');
        const filter = control(select(ui.log, state.logFilter, [['all', 'INFO / WARN / ERROR'], ['error', 'ERROR']], value => { state.logFilter = value; lines.textContent = value === 'error' ? `[ERROR] ${ui.error}` : `[INFO] ${ui.sample}\n[INFO] ${ui[state.phase] || ui.ready}\n[ERROR] ${ui.error}`; onAction('log-filter', value === 'error'); }), 'log-filter');
        return zone(index, ui.log, filter, lines);
    };
    const content = make('div', undefined, 'teaching-content'); root.append(content);
    if (chapter.id === 'lowcode') {
        const preview = chapter.scene;
        root.classList.add('lowcode-preview');
        tabs.replaceChildren(make('span', ui.lowcode, 'selected'), make('span', ui.code));
        message(`${ui.unsupported} · ${preview.notice}`);
        const parameters = make('div', undefined, 'teaching-fields');
        parameters.append(field(ui.start, state.start), field(ui.end, state.end), field(ui.capital, state.capital), field(ui.frequency, ui.daily), field(ui.benchmark, '000300.SS'));
        const runSettings = zone(7, ui.backtest, parameters);
        runSettings.addEventListener('click', () => { state.lowcodeRunSelected = false; }, { capture: true });
        content.append(runSettings);
        const workbench = make('div', undefined, 'lowcode-workbench');
        const strategies = zone(0, preview.modeTitle, make('p', preview.strategyList), button(preview.name, () => onSelect(0)));
        strategies.classList.add('lowcode-strategies');
        const editor = make('div', undefined, 'lowcode-editor');
        for (const [groupIndex, group] of preview.groups.entries()) {
            const sections = group.sections.map(section => {
                const panel = make('div', undefined, 'lowcode-section');
                if (section.title !== group.title) panel.append(make('h3', section.title));
                const fields = make('div', undefined, 'lowcode-fields');
                for (const f of section.fields) {
                    const input = button('', () => onSelect(group.step));
                    input.className = 'lowcode-field';
                    input.append(make('span', f.label, 'lowcode-field-label'), make('span', `${f.kind === 'check' ? '☑ ' : f.kind === 'check-off' ? '☐ ' : ''}${f.value}`, 'lowcode-field-value'));
                    fields.append(input);
                }
                panel.append(fields); return panel;
            });
            const box = zone(group.step, group.title, ...sections);
            box.dataset.lowcodeGroup = groupIndex;
            box.querySelector('.hotspot-label').textContent = group.title;
            box.addEventListener('click', () => { state.lowcodeGroup = groupIndex; state.lowcodeRunSelected = false; }, { capture: true });
            editor.append(box);
        }
        const actions = make('div', undefined, 'teaching-actions');
        const runButton = button(preview.run, () => { state.lowcodeRunSelected = true; onSelect(7); }, true);
        runButton.dataset.lowcodeRun = '';
        actions.append(button(ui.save, () => onSelect(6)), button(preview.reset, () => onSelect(6)), runButton, button(preview.import, () => onSelect(6)), button(preview.export, () => onSelect(6)));
        const name = button(`${preview.strategyName}: ${preview.name}`, () => onSelect(6));
        name.className = 'lowcode-name';
        editor.append(zone(6, preview.actionsTitle, name, actions));
        workbench.append(strategies, editor); content.append(workbench);
    } else if (['overview', 'first-backtest', 'code', 'run-settings', 'logs', 'results', 'live'].includes(chapter.id)) {
        if (chapter.id === 'run-settings') content.append(settingsPanel(1));
        else if (chapter.id === 'logs') content.append(logsPanel(1), settingsPanel(0));
        else if (chapter.id === 'results') content.append(resultPanel(0));
        else {
            const isOverview = chapter.id === 'overview';
            const navigation = make('div', undefined, 'teaching-actions'); navigation.append(control(button(ui.data, () => { state.drawer = true; redraw(); onAction('data-open'); }), 'data-open'), button(ui.reset, () => { const { theme, themePreference } = state; Object.assign(state, defaults(), { theme, themePreference }); redraw(); onAction('reset'); }));
            content.append(zone(0, ui.data, navigation), settingsPanel(isOverview ? 1 : 1));
            const workbench = make('div', undefined, 'teaching-workbench');
            const list = make('div'); list.append(control(button(ui.strategy + ' 01', () => { message(`${ui.strategy} 01 · backtest.py`); onAction('strategy-select'); }), 'strategy-select')); workbench.append(zone(isOverview ? 2 : 0, ui.strategy, list));
            const center = make('div'); center.append(editorPanel(isOverview ? 3 : 1), logsPanel(isOverview ? 4 : 2)); workbench.append(center, resultPanel(isOverview ? 5 : 2)); content.append(workbench);
        }
        if (chapter.id === 'results') {
            const r = state.result || simulateDeskRun('simple', state.capital, state.start, state.end, { source: state.source });
            content.append(zone(1, ui.trades, table([ui.date, ui.side, ui.equity], r.changes.slice(0, 8).map(row => [r.dates[row.index], ui[row.side], (r.equity[row.index] * r.capital).toFixed(2)]))));
        }
        if (state.drawer) {
            const drawer = make('div', undefined, 'teaching-drawer');
            drawer.append(make('h3', ui.data), field(ui.versionLabel, 'example-v1'), field(ui.dateRange, `${state.start} — ${state.end}`), button(ui.update, () => { message(ui.completed); drawer.querySelector('h3').textContent = `${ui.data} · ${ui.completed}`; }), control(button(ui.close, () => { state.drawer = false; redraw(); onAction('data-close'); }), 'data-close')); content.append(drawer);
        }
    } else if (chapter.id === 'data') {
        content.append(zone(0, ui.data, field(ui.versionLabel, state.dataPhase === 'empty' ? '—' : 'example-v1'), field(ui.dateRange, `${state.start} — ${state.end}`)));
        const progress = make('progress'); progress.max = 100; progress.value = state.dataPhase === 'completed' ? 100 : 0;
        content.append(zone(1, ui.update, progress, control(button(ui.update, () => { state.dataPhase = 'completed'; redraw(); onAction('data-update'); }, true), 'data-update'), control(button(ui.showFailure, () => { state.dataPhase = 'error'; redraw(); onAction('data-failure'); onAction('data-update', false); }), 'data-failure')));
        content.append(zone(2, ui.status, make('p', ui[state.dataPhase]), control(button(ui.retry, () => { const failed = state.dataPhase === 'error'; state.dataPhase = 'ready'; redraw(); onAction('data-retry', failed); }), 'data-retry'), button(ui.cancel, () => { state.dataPhase = 'ready'; redraw(); })));
    } else if (['history', 'versions', 'optimization'].includes(chapter.id)) {
        if (!state.history.length) for (const window of [20, 30]) state.history.push({ ...simulateDeskRun('simple', 100000, state.start, state.end, { source: updateDemoParameter(sampleSource, 'long_window', window) }), id: state.history.length + 1 });
        if (chapter.id === 'versions') {
            if (!state.versions.length) state.versions.push({ name: `${ui.sample} A`, source: sampleSource }, { name: `${ui.sample} B`, source: updateDemoParameter(sampleSource, 'long_window', 30) });
            const rows = state.versions.map(v => [v.name, control(button(ui.differences, () => { const diff = make('div', undefined, 'teaching-diff'); diff.append(make('pre', localized(v.source), 'teaching-code'), make('pre', localized(state.source), 'teaching-code')); dialog(ui.differences, diff, () => true); onAction('version-diff'); }), 'version-diff'), control(button(ui.restore, () => { dialog(ui.restore, make('p', v.name), () => { state.source = v.source; state.saved = v.source; redraw(); }, 'dialog-close', 'restore-confirm'); onAction('version-restore'); }), 'version-restore')]);
            content.append(zone(0, ui.newVersion, table([ui.name, ui.differences, ui.restore], rows)), editorPanel(1));
        } else {
            if (chapter.id === 'optimization') content.append(zone(0, ui.optimizer, field(ui.periodOptimization, '2019-01-01 — 2024-12-31'), field(ui.periodHoldout, '2025-01-01 — 2025-12-31'), make('p', ui.trialNote)));
            const rows = state.history.map(r => {
                const check = control(make('input'), 'compare-select'); check.type = 'checkbox'; check.checked = state.selected.has(r.id); check.setAttribute('aria-label', `${ui.history} ${r.id}`); check.addEventListener('change', () => { if (check.checked) state.selected.add(r.id); else state.selected.delete(r.id); onAction('compare-select', state.selected.size >= 2 && state.selected.size <= 5); onAction('compare', false); });
                return [check, `${ui.sample} ${r.id}`, r.parameters.window, percent(r.totalReturn), percent(r.maxDrawdown), control(button(ui.result, () => { state.result = r; dialog(`${ui.sample} ${r.id}`, resultPanel(2), () => true, 'result-close'); onAction('result-review'); }), 'result-review')];
            });
            content.append(zone(1, ui.history, table(['', ui.name, ui.long, ui.totalReturn, ui.maxDrawdown, ui.result], rows)));
            const compare = make('div');
            content.append(zone(2, ui.compare, control(button(ui.compare, () => { const selected = state.history.filter(r => state.selected.has(r.id)); if (selected.length < 2 || selected.length > 5) { message(`${ui.compare}: 2–5`); onAction('compare', false); return; } compare.replaceChildren(chart(selected)); onAction('compare'); }), 'compare'), compare));
        }
    } else if (chapter.id === 'settings') {
        content.append(zone(0, ui.theme, control(select(ui.theme, state.themePreference || state.theme, [['system', ui.system], ['light', ui.light], ['dark', ui.dark]], v => { if (onThemeChange) onThemeChange(v); else { state.theme = v; redraw(); } onAction('theme-change'); }), 'theme-change'), field(ui.font, 13, 'number', v => root.style.setProperty('--teaching-font', `${Math.max(12, Math.min(24, Number(v) || 13))}px`), { min: 12, max: 24 })));
        content.append(zone(1, ui.benchmark, field(ui.benchmark, '000300.SS'), make('p', 'CN · T+1 / US · T+0')));
        content.append(zone(2, ui.path, field(ui.data, './data', 'text', () => {}), field(ui.strategy, './strategies', 'text', () => {}), button(ui.save, () => message(ui.saved))));
    } else if (chapter.id === 'terminal') {
        const output = make('pre', ui.shellNote, 'teaching-log');
        const command = control(field(ui.terminal, '', 'text', () => {}), 'terminal-command'), input = command.querySelector('input');
        input.addEventListener('keydown', e => { if (e.key === 'Enter') { const value = input.value.trim(); output.textContent += `\n$ ${value}\n${value === 'version' ? 'SimTradeDesk 0.8.3' : ui.shellNote}`; styleBrandNames(output); input.value = ''; onAction('terminal-command', ['help', 'version'].includes(value)); } });
        content.append(zone(0, ui.terminal, output), zone(1, ui.terminal, command), zone(2, ui.editor, make('p', ui.shellNote)));
    } else if (['account', 'permissions'].includes(chapter.id)) {
        content.append(zone(0, ui.login, field(ui.email, 'reader@example.com'), field(ui.password, '', 'password'), make('p', ui.consent), make('p', 'GitHub / Google')));
        content.append(zone(1, ui.accountState, control(select(ui.status, state.accountPhase, [['ready', ui.ready], ['expired', ui.expired], ['device', ui.device], ['verification', ui.verification]], value => { state.accountPhase = value; message(ui[value]); onAction('account-state'); }), 'account-state'), make('p', 'Basic / Premium')));
        content.append(zone(2, ui.support, make('p', 'kayou@duck.com · WeChat: _kayou · QQ: 3185289532'), make('p', ui.noUpload)));
    } else if (chapter.id === 'support') {
        content.append(zone(0, ui.versionLabel, field(ui.versionLabel, '0.8.3'), button(ui.showSuccess, () => message(ui.ready)), button(ui.showFailure, () => message(ui.error))));
        const description = make('textarea'); description.maxLength = 500; description.setAttribute('aria-label', ui.description);
        content.append(zone(1, ui.diagnostic, make('p', ui.description), description, control(button(ui.previewReport, () => { if (!description.value.trim()) { description.focus(); return; } dialog(ui.diagnostic, make('p', `${ui.noUpload}\n${description.value}`), () => true); onAction('diagnostic-preview'); }), 'diagnostic-preview')));
        content.append(zone(2, ui.support, make('p', 'kayou@duck.com · WeChat: _kayou · QQ: 3185289532')));
    } else {
        chapter.parts.forEach((part, index) => {
            const items = make('div'); part.items.forEach(item => items.append(make('p', item)));
            content.append(zone(index, part.title, items));
        });
        if (chapter.availability === 'disabled') message(ui.editionNotice);
        if (chapter.id === 'install' || chapter.id === 'ptrade') {
            const link = make('a', chapter.id === 'install' ? 'SimTradeDesk Releases ↗' : ui.referenceLink, 'secondary');
            link.href = chapter.id === 'install' ? 'https://github.com/kay-ou/SimTradeDesk/releases/latest' : 'https://github.com/kay-ou/SimTradeLab/blob/main/docs/PTrade_Backtest_API_Support_Matrix.md'; link.target = '_blank'; link.rel = 'noopener noreferrer'; content.append(link);
        }
    }
    styleBrandNames(root);
    return {
        select(index, selector) {
            if (chapter.id === 'lowcode' && index === 7 && state.lowcodeRunSelected) selector = '[data-lowcode-run]';
            state.taskSelector = selector;
            const target = selector?.includes('compare-select')
                ? [...root.querySelectorAll(selector)].find(node => state.selected.size > 5 ? node.checked : !node.checked)
                : selector ? root.querySelector(selector) : null;
            const selectedGroup = chapter.id === 'lowcode' ? root.querySelector(`[data-region="${index}"][data-lowcode-group="${state.lowcodeGroup}"]`) : null;
            const region = target?.closest('.teaching-zone, .teaching-drawer, dialog') || selectedGroup || root.querySelector(`[data-region="${index}"]`);
            if (chapter.id === 'lowcode' && region) {
                const help = root.querySelector('.lowcode-help') || make('p', undefined, 'lowcode-help');
                help.textContent = chapter.parts[index].body;
                region.append(help);
            }
            root.querySelectorAll('.task-target').forEach(node => node.classList.remove('task-target'));
            target?.classList.add('task-target');
            for (const node of root.querySelectorAll('[data-region], .teaching-drawer, dialog')) { const selected = node === region; node.classList.toggle('active', selected); node.querySelector('.hotspot-label')?.setAttribute('aria-pressed', String(selected)); }
        },
        reveal(selector) {
            const target = root.querySelector('.task-target') || (selector ? root.querySelector(selector) : null);
            if (!target) return;
            target.scrollIntoView({ block: 'center', inline: 'nearest' });
            if (target.matches('textarea.teaching-code')) {
                const position = target.value.indexOf('context.short_window');
                target.focus({ preventScroll: true }); target.setSelectionRange(position, position);
                target.scrollTop = Math.max(0, target.value.slice(0, position).split('\n').length - 3) * 18;
            } else target.focus({ preventScroll: true });
        }
    };
}
