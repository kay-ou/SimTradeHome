import { scenarioPrices, marketPhases, runScenario, compareStrategies } from './strategy-demo.mjs';

const menuToggle = document.getElementById('menu-toggle');
const mobileMenu = document.getElementById('mobile-menu');
const languageSelector = document.getElementById('language-selector');
const viewTabs = [...document.querySelectorAll('[data-view]')];
const screenshotDialog = document.getElementById('screenshot-dialog');
const productImage = document.getElementById('product-image');
const fullProductImage = document.getElementById('full-product-image');
const strategyChoices = [...document.querySelectorAll('input[name="strategy"]')];
const strategyNames = { hold: 'strategyHold', trend: 'strategyTrend', control: 'strategyControl' };
const scenarioResults = Object.fromEntries(Object.keys(strategyNames).map(strategy => [strategy, runScenario(scenarioPrices, strategy)]));
const runButton = document.getElementById('run-demo');
const resultsPanel = document.querySelector('.experiment-results');
let currentLanguage = 'en';
let translations = {};
let languageRequest = 0;
let selectedView = 'workspace';
let activeStrategy = 'hold';
let demoState = 'demoReady';
let copied = false;
let demoTimer;

function getTranslation(key) {
    return key.split('.').reduce((value, part) => value?.[part], translations);
}

function setMenu(open) {
    mobileMenu.hidden = !open;
    menuToggle.setAttribute('aria-expanded', String(open));
    menuToggle.setAttribute('aria-label', getTranslation(open ? 'home.closeMenu' : 'home.openMenu') || (open ? 'Close menu' : 'Open menu'));
}
menuToggle.addEventListener('click', () => setMenu(mobileMenu.hidden));
mobileMenu.querySelectorAll('a').forEach(link => link.addEventListener('click', () => setMenu(false)));
document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !mobileMenu.hidden) {
        setMenu(false);
        menuToggle.focus();
    }
});
window.matchMedia('(min-width: 901px)').addEventListener('change', event => { if (event.matches) setMenu(false); });

function selectView(view) {
    selectedView = view;
    viewTabs.forEach(tab => {
        const selected = tab.dataset.view === view;
        tab.setAttribute('aria-selected', String(selected));
        tab.tabIndex = selected ? 0 : -1;
    });
    document.getElementById('product-panel').setAttribute('aria-labelledby', `view-${view}`);
    productImage.src = view === 'workspace' ? 'img/desk-rules.webp' : 'img/desk-analysis.webp';
    productImage.alt = getTranslation(view === 'workspace' ? 'home.workspaceAlt' : 'home.comparisonAlt') || 'SimTradeDesk product screenshot';
    fullProductImage.src = `img/desk-${view}.webp`;
    fullProductImage.alt = getTranslation('home.fullScreenshotAlt') || 'Full SimTradeDesk product screenshot';
    const detail = document.getElementById('product-detail-copy');
    detail.dataset.lang = view === 'workspace' ? 'home.workspaceDetail' : 'home.comparisonDetail';
    detail.textContent = getTranslation(detail.dataset.lang) || 'Explore the strategy and its results.';
}
viewTabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectView(tab.dataset.view));
    tab.addEventListener('keydown', event => {
        let next;
        if (event.key === 'ArrowRight') next = (index + 1) % viewTabs.length;
        if (event.key === 'ArrowLeft') next = (index - 1 + viewTabs.length) % viewTabs.length;
        if (event.key === 'Home') next = 0;
        if (event.key === 'End') next = viewTabs.length - 1;
        if (next !== undefined) {
            event.preventDefault();
            selectView(viewTabs[next].dataset.view);
            viewTabs[next].focus();
        }
    });
});
document.getElementById('enlarge-product').addEventListener('click', () => screenshotDialog.showModal());
document.getElementById('close-screenshot').addEventListener('click', () => screenshotDialog.close());
screenshotDialog.addEventListener('click', event => {
    if (event.target === screenshotDialog) {
        const rect = screenshotDialog.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) screenshotDialog.close();
    }
});

function setDemoStatus(key) {
    demoState = key;
    const status = document.getElementById('demo-status');
    status.dataset.lang = `home.${key}`;
    status.textContent = getTranslation(`home.${key}`) || { demoReady: 'Ready to explore', demoPending: 'Parameters changed · run to compare', demoRunning: 'Calculating…', demoComplete: 'Experiment complete' }[key];
}

function formatPercent(value) {
    return new Intl.NumberFormat(currentLanguage, { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

function formatRecovery(result) {
    if (result.recoveryBars === null) return getTranslation('home.notRecovered') || 'Not recovered';
    if (result.recoveryBars === 0) return getTranslation('home.noDrawdown') || 'No drawdown';
    return (getTranslation('home.recoveryBars') || '{value} bars').replace('{value}', result.recoveryBars);
}

function renderDemo() {
    const result = scenarioResults[activeStrategy];
    document.querySelector('.experiment').dataset.strategy = activeStrategy;
    const title = document.getElementById('active-strategy-title');
    title.dataset.lang = `home.${strategyNames[activeStrategy]}`;
    title.textContent = getTranslation(title.dataset.lang) || 'Stay invested';
    document.getElementById('metric-return').textContent = formatPercent(result.totalReturn);
    document.getElementById('metric-drawdown').textContent = formatPercent(result.maxDrawdown);
    document.getElementById('metric-recovery').textContent = formatRecovery(result);
    const values = Object.values(scenarioResults).flatMap(item => item.equity);
    const min = Math.min(...values) - .04;
    const max = Math.max(...values) + .04;
    const x = index => 44 + index / (scenarioPrices.length - 1) * 666;
    const y = value => 216 - (value - min) / (max - min) * 196;
    const points = values => values.map((value, index) => `${index === 0 ? 'M' : 'L'}${x(index).toFixed(2)} ${y(value).toFixed(2)}`).join(' ');
    Object.entries(scenarioResults).forEach(([strategy, item]) => {
        const curve = document.getElementById(`curve-${strategy}`);
        curve.setAttribute('d', points(item.equity));
        curve.classList.toggle('selected-curve', strategy === activeStrategy);
    });
    document.getElementById('demo-area').setAttribute('d', `${points(result.equity)} L710 216 L44 216 Z`);
    // This SVG markup contains only numeric scenario data and fixed class names.
    document.getElementById('scenario-phases').innerHTML = marketPhases.map(phase => {
        const left = x(Math.max(0, phase.start - .5));
        const right = x(Math.min(scenarioPrices.length - 1, phase.end + .5));
        return `<rect class="phase-${phase.key}" x="${left}" y="20" width="${right - left}" height="196"/>`;
    }).join('');
    document.querySelector('.demo-grid').innerHTML = Array.from({ length: 5 }, (_, index) => {
        const value = min + index / 4 * (max - min);
        const position = y(value).toFixed(2);
        return `<line x1="44" y1="${position}" x2="710" y2="${position}"/><text x="0" y="${Number(position) + 3}">${value.toFixed(2)}</text>`;
    }).join('') + '<text x="44" y="244">01</text><text x="678" y="244">120</text>';
    document.getElementById('demo-markers').innerHTML = result.changes.map(change => `<circle cx="${x(change.index).toFixed(2)}" cy="${y(result.equity[change.index]).toFixed(2)}" r="3"/>`).join('');
    const recoveryMarker = document.getElementById('recovery-marker');
    recoveryMarker.replaceChildren();
    if (result.recoveryIndex !== null && result.recoveryBars > 0) {
        const position = x(result.recoveryIndex).toFixed(2);
        recoveryMarker.innerHTML = `<line x1="${position}" y1="${y(result.equity[result.recoveryIndex]).toFixed(2)}" x2="${position}" y2="216"/><circle cx="${position}" cy="${y(result.equity[result.recoveryIndex]).toFixed(2)}" r="4"/><text x="${position}" y="231" text-anchor="${result.recoveryIndex > 90 ? 'end' : 'middle'}"></text>`;
        recoveryMarker.querySelector('text').textContent = getTranslation('home.recoveryMarker') || 'High regained';
    }
    document.getElementById('demo-chart').setAttribute('aria-label', getTranslation('home.chartDescription') || 'Three strategies across a synthetic rise, crash and recovery');
    document.getElementById('scenario-comparison').replaceChildren(...Object.entries(scenarioResults).map(([strategy, item]) => {
        const row = document.createElement('tr');
        row.classList.toggle('active-response', strategy === activeStrategy);
        const name = document.createElement('th');
        name.scope = 'row';
        name.textContent = getTranslation(`home.${strategyNames[strategy]}`) || strategy;
        row.appendChild(name);
        [formatPercent(item.totalReturn), formatPercent(item.maxDrawdown), formatRecovery(item)].forEach(text => {
            const cell = document.createElement('td');
            cell.textContent = text;
            row.appendChild(cell);
        });
        return row;
    }));
    renderInsight();
}

function renderInsight() {
    const result = scenarioResults[activeStrategy];
    const baseline = scenarioResults.hold;
    const comparison = compareStrategies(result, baseline);
    const explanation = { hold: 'holdExplanation', trend: 'trendExplanation', control: 'controlExplanation' }[activeStrategy];
    document.getElementById('strategy-explanation').textContent = getTranslation(`home.${explanation}`) || '';
    document.getElementById('comparison-caption').hidden = activeStrategy === 'hold';
    const observations = document.getElementById('comparison-observations');
    observations.hidden = activeStrategy === 'hold';
    if (activeStrategy === 'hold') return;
    const number = value => new Intl.NumberFormat(currentLanguage, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Math.abs(value));
    const difference = (value, lower, equal, higher) => (getTranslation(`home.${value < 0 ? lower : value > 0 ? higher : equal}`) || '').replace('{value}', number(value));
    const recovery = result.recoveryBars === null ? getTranslation('home.recoveryUnfinished') : baseline.recoveryBars === null ? getTranslation('home.recoverySucceeded') : (getTranslation(`home.${comparison.recoveryBars < 0 ? 'recoveryFaster' : comparison.recoveryBars > 0 ? 'recoverySlower' : 'recoverySame'}`) || '').replace('{value}', Math.abs(comparison.recoveryBars));
    observations.replaceChildren(...[
        difference(comparison.returnPoints, 'returnLess', 'returnSame', 'returnMore'),
        difference(comparison.drawdownPoints, 'drawdownMore', 'drawdownSame', 'drawdownLess'),
        recovery
    ].map(text => {
        const item = document.createElement('li');
        item.textContent = text;
        return item;
    }));
}

strategyChoices.forEach(choice => choice.addEventListener('change', () => {
    setDemoStatus(choice.value === activeStrategy ? 'demoComplete' : 'demoPending');
}));
runButton.addEventListener('click', () => {
    clearTimeout(demoTimer);
    activeStrategy = strategyChoices.find(choice => choice.checked).value;
    runButton.disabled = true;
    strategyChoices.forEach(choice => { choice.disabled = true; });
    resultsPanel.setAttribute('aria-busy', 'true');
    setDemoStatus('demoRunning');
    renderDemo();
    resultsPanel.classList.add('is-running');
    demoTimer = setTimeout(() => {
        runButton.disabled = false;
        strategyChoices.forEach(choice => { choice.disabled = false; });
        resultsPanel.setAttribute('aria-busy', 'false');
        resultsPanel.classList.remove('is-running');
        setDemoStatus('demoComplete');
    }, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 550);
});

const copyButton = document.getElementById('copy-install');
copyButton.addEventListener('click', async () => {
    try {
        await navigator.clipboard.writeText('pip install simtradelab');
        copied = true;
        copyButton.textContent = getTranslation('home.copied') || 'Copied';
        document.getElementById('copy-status').textContent = getTranslation('home.copySuccess') || 'Installation command copied.';
    } catch {
        document.getElementById('copy-status').textContent = getTranslation('home.copyFallback') || 'Select the command and copy it manually.';
    }
});

async function changeLanguage(lang) {
    if (!['en', 'zh', 'de'].includes(lang)) lang = 'en';
    const request = ++languageRequest;
    try {
        const response = await fetch(`lang/${lang}.json`);
        if (!response.ok) throw new Error(`Translation request failed: ${response.status}`);
        const data = await response.json();
        if (request !== languageRequest) return;
        translations = data;
        currentLanguage = lang;
        document.documentElement.lang = lang;
        document.querySelectorAll('[data-lang]').forEach(element => {
            const value = getTranslation(element.dataset.lang);
            if (typeof value === 'string') element.textContent = value;
        });
        languageSelector.value = lang;
        selectView(selectedView);
        setMenu(!mobileMenu.hidden);
        setDemoStatus(demoState);
        renderDemo();
        if (copied) {
            copyButton.textContent = getTranslation('home.copied');
            document.getElementById('copy-status').textContent = getTranslation('home.copySuccess');
        }
        try { localStorage.setItem('preferredLanguage', lang); } catch { /* Preferences are optional. */ }
    } catch (error) {
        if (request !== languageRequest) return;
        languageSelector.value = currentLanguage;
        console.error('Unable to load site language:', error);
    }
}
languageSelector.addEventListener('change', event => changeLanguage(event.target.value));
let savedLanguage = 'en';
try { savedLanguage = localStorage.getItem('preferredLanguage') || 'en'; } catch { /* Use English when storage is unavailable. */ }
changeLanguage(savedLanguage);
renderDemo();
document.getElementById('year').textContent = new Date().getFullYear();

const navLinks = document.querySelectorAll('.desktop-links a');
const sectionObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
        if (entry.isIntersecting) {
            navLinks.forEach(link => {
                const active = link.hash === `#${entry.target.id}`;
                link.classList.toggle('active', active);
                if (active) link.setAttribute('aria-current', 'location');
                else link.removeAttribute('aria-current');
            });
        }
    });
}, { rootMargin: '-15% 0px -60% 0px' });
document.querySelectorAll('section[id]').forEach(section => sectionObserver.observe(section));
