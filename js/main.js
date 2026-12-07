// Navigation, illustrative module preview, and the existing three-language site.
const menuToggle = document.getElementById('menu-toggle');
const mobileMenu = document.getElementById('mobile-menu');
const languageSelector = document.getElementById('language-selector');
const moduleTabs = [...document.querySelectorAll('[data-module]')];
let currentLanguage = 'en';
let translations = {};
let selectedModule = 'lab';
let languageRequest = 0;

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

function selectModule(module) {
    selectedModule = module;
    moduleTabs.forEach(tab => {
        const selected = tab.dataset.module === module;
        tab.setAttribute('aria-selected', String(selected));
        tab.tabIndex = selected ? 0 : -1;
    });
    document.getElementById('module-preview').setAttribute('aria-labelledby', `tab-${module}`);
    document.getElementById('preview-title').textContent = { data: 'SimTradeData', lab: 'SimTradeLab', ml: 'SimTradeML', desk: 'SimTradeDesk' }[module];
    const keys = { 'preview-badge': `modules.${module}.badge`, 'preview-feature1': `modules.${module}.feature1`, 'preview-feature2': `modules.${module}.feature4` };
    Object.entries(keys).forEach(([id, key]) => {
        const element = document.getElementById(id);
        element.dataset.lang = key;
        const value = getTranslation(key);
        if (value) element.textContent = value;
    });
}

moduleTabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectModule(tab.dataset.module));
    tab.addEventListener('keydown', event => {
        let next;
        if (event.key === 'ArrowRight') next = (index + 1) % moduleTabs.length;
        if (event.key === 'ArrowLeft') next = (index - 1 + moduleTabs.length) % moduleTabs.length;
        if (event.key === 'Home') next = 0;
        if (event.key === 'End') next = moduleTabs.length - 1;
        if (next !== undefined) {
            event.preventDefault();
            selectModule(moduleTabs[next].dataset.module);
            moduleTabs[next].focus();
        }
    });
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
        selectModule(selectedModule);
        setMenu(!mobileMenu.hidden);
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
selectModule(selectedModule);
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
