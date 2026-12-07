import { syntheticPrices, runSyntheticBacktest } from './strategy-demo.mjs';

const menuToggle = document.getElementById('menu-toggle');
const mobileMenu = document.getElementById('mobile-menu');
const languageSelector = document.getElementById('language-selector');
const viewTabs = [...document.querySelectorAll('[data-view]')];
const screenshotDialog = document.getElementById('screenshot-dialog');
const productImage = document.getElementById('product-image');
const fullProductImage = document.getElementById('full-product-image');
const lookback = document.getElementById('lookback');
const runButton = document.getElementById('run-demo');
const resultsPanel = document.querySelector('.experiment-results');
let currentLanguage = 'en';
let translations = {};
let languageRequest = 0;
let selectedView = 'workspace';
let demoLookback = 10;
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
    productImage.src = `img/desk-${view}.webp`;
    productImage.alt = getTranslation(view === 'workspace' ? 'home.workspaceAlt' : 'home.comparisonAlt') || 'SimTradeDesk product screenshot';
    fullProductImage.src = productImage.src;
    fullProductImage.alt = productImage.alt;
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

function renderDemo() {
    const result = runSyntheticBacktest(syntheticPrices, demoLookback);
    const percent = value => new Intl.NumberFormat(currentLanguage, { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
    document.getElementById('metric-return').textContent = percent(result.totalReturn);
    document.getElementById('metric-drawdown').textContent = percent(result.maxDrawdown);
    document.getElementById('metric-trades').textContent = result.changes.length;
    const allValues = [...result.equity, ...result.benchmark];
    const min = Math.min(...allValues) - .02;
    const max = Math.max(...allValues) + .02;
    const x = index => 44 + index / (syntheticPrices.length - 1) * 666;
    const y = value => 216 - (value - min) / (max - min) * 196;
    const points = values => values.map((value, index) => `${index === 0 ? 'M' : 'L'}${x(index).toFixed(2)} ${y(value).toFixed(2)}`).join(' ');
    const path = points(result.equity);
    document.getElementById('demo-equity').setAttribute('d', path);
    document.getElementById('demo-hold').setAttribute('d', points(result.benchmark));
    document.getElementById('demo-area').setAttribute('d', `${path} L710 216 L44 216 Z`);
    // SVG markup is generated only from numeric demo values, never from user text.
    document.querySelector('.demo-grid').innerHTML = Array.from({ length: 5 }, (_, index) => {
        const value = min + index / 4 * (max - min);
        const position = y(value).toFixed(2);
        return `<line x1="44" y1="${position}" x2="710" y2="${position}"/><text x="0" y="${Number(position) + 3}">${value.toFixed(2)}</text>`;
    }).join('') + '<text x="44" y="244">01</text><text x="680" y="244">90</text>';
    document.getElementById('demo-markers').innerHTML = result.changes.map(change => `<circle cx="${x(change.index).toFixed(2)}" cy="${y(result.equity[change.index]).toFixed(2)}" r="3"/>`).join('');
    document.getElementById('demo-chart').setAttribute('aria-label', `${getTranslation('home.chartDescription') || 'Synthetic strategy and buy-and-hold equity curves'}, ${demoLookback}`);
}
lookback.addEventListener('input', () => {
    document.getElementById('lookback-value').value = lookback.value;
    setDemoStatus(Number(lookback.value) === demoLookback ? 'demoComplete' : 'demoPending');
});
runButton.addEventListener('click', () => {
    clearTimeout(demoTimer);
    demoLookback = Number(lookback.value);
    runButton.disabled = true;
    lookback.disabled = true;
    resultsPanel.setAttribute('aria-busy', 'true');
    setDemoStatus('demoRunning');
    renderDemo();
    resultsPanel.classList.add('is-running');
    demoTimer = setTimeout(() => {
        runButton.disabled = false;
        lookback.disabled = false;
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
