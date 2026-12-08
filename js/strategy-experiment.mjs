import { scenarioPrices, runScenario } from './strategy-demo.mjs';

const capital = 10000;
const responses = { hold: 'responseHold', trend: 'responseTrend', control: 'responseControl' };
const phaseEnds = { rise: 39, crash: 49, recovery: 119 };
const phaseKeys = { rise: 'storyRise', crash: 'storyCrash', recovery: 'storyRebound' };
const outcomes = Object.fromEntries(Object.keys(responses).map(response => [response, runScenario(scenarioPrices, response)]));
const phaseAt = index => index < 40 ? 'rise' : index < 50 ? 'crash' : 'recovery';
const path = equity => equity.map((value, index) => `${index ? 'L' : 'M'}${(index / 119 * 600).toFixed(2)} ${(240 - (value - .75) * 240).toFixed(2)}`).join(' ');

export function initStrategyExperiment(translate, getLanguage) {
    const root = document.querySelector('.strategy-experiment');
    const translatedContent = [...root.querySelectorAll('[data-lang]')];
    const choices = [...document.querySelectorAll('[data-response]')];
    const phases = [...document.querySelectorAll('[data-phase]')];
    const play = document.getElementById('play-experiment');
    const records = new Map();
    let selected = 'hold';
    let state = 'ready';
    let index = 0;
    let frame;
    const t = (key, params = {}) => Object.entries(params).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, value), translate(`home.${key}`) || key);
    const money = value => new Intl.NumberFormat(getLanguage(), { style: 'currency', currency: 'CNY', maximumFractionDigits: 0 }).format(value);
    const percent = value => new Intl.NumberFormat(getLanguage(), { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value);
    const signedMoney = value => `${value >= 0 ? '+' : '−'}${money(Math.abs(value))}`;

    function renderMoment() {
        const active = state !== 'ready' && state !== 'pending';
        const result = outcomes[selected];
        const phase = phaseAt(index);
        document.querySelector('.story-moment').hidden = state === 'complete' && index === 119;
        document.getElementById('story-money-path').setAttribute('d', active ? path(result.equity.slice(0, state === 'complete' ? 120 : index + 1)) : '');
        const marker = document.getElementById('story-marker');
        marker.toggleAttribute('hidden', !active);
        if (active) {
            marker.setAttribute('cx', (index / 119 * 600).toFixed(2));
            marker.setAttribute('cy', (240 - (result.equity[index] - .75) * 240).toFixed(2));
        }
        phases.forEach(button => button.setAttribute('aria-pressed', String(active && button.dataset.phase === phase)));
        document.getElementById('story-moment-label').textContent = active ? `${t(phaseKeys[phase])} · ${t('storyAtThisMoment')}` : t('storyStart');
        document.getElementById('story-balance').textContent = money(active ? result.equity[index] * capital : capital);
        document.getElementById('story-lesson').textContent = active ? t(`${responses[selected]}${phase[0].toUpperCase() + phase.slice(1)}Lesson`) : t('storyBefore');
    }

    function render() {
        translatedContent.forEach(element => {
            const text = translate(element.dataset.lang);
            if (typeof text === 'string') element.textContent = text;
        });
        root.querySelector('.response-choices').setAttribute('aria-label', t('storyChooseResponse'));
        root.querySelector('.story-phases').setAttribute('aria-label', t('storyReplayStages'));
        choices.forEach(button => {
            button.setAttribute('aria-pressed', String(button.dataset.response === selected));
            button.disabled = state === 'playing';
        });
        phases.forEach(button => { button.disabled = state !== 'complete'; });
        document.getElementById('response-title').textContent = t(responses[selected]);
        document.getElementById('response-rule').textContent = t(`${responses[selected]}Rule`);
        play.textContent = t(state === 'playing' ? 'storyPause' : state === 'paused' ? 'storyContinue' : state === 'complete' ? 'storyReplay' : 'storyPlay');
        play.setAttribute('aria-pressed', String(state === 'playing'));
        document.getElementById('story-status').textContent = t({ ready: 'storyReady', pending: 'storyPending', playing: 'storyPlaying', paused: 'storyPaused', complete: 'storyComplete' }[state]);
        document.getElementById('story-progress').textContent = t('storyTried', { count: records.size });
        document.getElementById('story-chart').setAttribute('aria-label', t('storyChartLabel'));
        document.querySelectorAll('[data-scale]').forEach(label => { label.textContent = money(Number(label.dataset.scale)); });
        document.getElementById('story-market-path').setAttribute('d', path(outcomes.hold.equity));
        document.getElementById('story-result').hidden = state !== 'complete';
        if (state === 'complete') {
            const result = outcomes[selected];
            document.getElementById('story-final').textContent = money(result.equity.at(-1) * capital);
            document.getElementById('story-gain').textContent = t('storyGain', { amount: signedMoney(result.totalReturn * capital), percent: percent(result.totalReturn) });
            document.getElementById('story-drawdown').textContent = percent(Math.abs(result.maxDrawdown));
            document.getElementById('story-takeaway').textContent = t(`${responses[selected]}Takeaway`);
        }
        const comparison = document.getElementById('story-comparison');
        comparison.hidden = !records.size;
        document.getElementById('story-comparison-rows').replaceChildren(...Object.entries(responses).map(([response, key]) => {
            const row = document.createElement('tr');
            const heading = document.createElement('th');
            heading.scope = 'row';
            const button = document.createElement('button');
            button.textContent = t(key);
            button.disabled = state === 'playing';
            button.setAttribute('aria-pressed', String(selected === response));
            button.addEventListener('click', () => select(response));
            heading.append(button); row.append(heading);
            const record = records.get(response);
            for (const value of record ? [money(record.equity.at(-1) * capital), percent(Math.abs(record.maxDrawdown))] : [t('storyNotTried'), '—']) {
                const cell = document.createElement('td'); cell.textContent = value; row.append(cell);
            }
            return row;
        }));
        if (records.size === 3 && state === 'complete') {
            const winner = [...records].reduce((best, entry) => entry[1].maxDrawdown > best[1].maxDrawdown ? entry : best);
            document.getElementById('story-progress').textContent = t('storyAllTried', { response: t(responses[winner[0]]) });
        }
        renderMoment();
    }

    function select(response) {
        cancelAnimationFrame(frame);
        selected = response;
        index = records.has(response) ? 119 : 0;
        state = records.has(response) ? 'complete' : 'pending';
        render();
    }

    function animate() {
        const duration = 3000;
        const start = performance.now() - index / 119 * duration;
        const advance = now => {
            const next = Math.min(119, Math.floor((now - start) / duration * 119));
            if (next !== index) { index = next; renderMoment(); }
            if (index === 119) {
                state = 'complete'; records.set(selected, outcomes[selected]); render();
            } else frame = requestAnimationFrame(advance);
        };
        frame = requestAnimationFrame(advance);
    }

    choices.forEach(button => button.addEventListener('click', () => select(button.dataset.response)));
    phases.forEach(button => button.addEventListener('click', () => { index = phaseEnds[button.dataset.phase]; renderMoment(); }));
    play.addEventListener('click', () => {
        if (state === 'playing') { cancelAnimationFrame(frame); state = 'paused'; render(); return; }
        if (state !== 'paused') index = 0;
        state = 'playing'; render();
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
            index = 119; state = 'complete'; records.set(selected, outcomes[selected]); render();
        } else animate();
    });
    document.addEventListener('visibilitychange', () => {
        if (document.hidden && state === 'playing') { cancelAnimationFrame(frame); state = 'paused'; render(); }
    });
    return render;
}
