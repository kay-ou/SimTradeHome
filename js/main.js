import { resolveLanguage } from './language.mjs';
import { initDeskDemo } from './desk-demo.mjs?v=strategy-entry-v8';
import { initDeferredFonts } from './fonts.mjs?v=strategy-entry-v8';

initDeferredFonts();

const menuToggle = document.getElementById('menu-toggle');
const mobileMenu = document.getElementById('mobile-menu');
const languageSelector = document.getElementById('language-selector');
let currentLanguage = 'en';
let translations = {};
const languageCache = new Map();
let languageRequest = 0;
let copied = false;
mobileMenu.inert = mobileMenu.hidden;

function getTranslation(key) {
    return key.split('.').reduce((value, part) => value?.[part], translations);
}
const renderDeskDemo = initDeskDemo(getTranslation, () => currentLanguage);

function setMenu(open) {
    mobileMenu.hidden = !open;
    mobileMenu.inert = !open;
    menuToggle.setAttribute('aria-expanded', String(open));
    menuToggle.setAttribute('aria-label', getTranslation(open ? 'home.closeMenu' : 'home.openMenu') || (open ? 'Close menu' : 'Open menu'));
}
menuToggle.addEventListener('click', () => setMenu(mobileMenu.hidden));
mobileMenu.querySelectorAll('a').forEach(link => link.addEventListener('click', () => setMenu(false)));
document.addEventListener('click', event => {
    if (!mobileMenu.hidden && !event.target.closest('#navbar')) setMenu(false);
});
document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !mobileMenu.hidden) {
        setMenu(false);
        menuToggle.focus();
    }
});
window.matchMedia('(min-width: 901px)').addEventListener('change', event => { if (event.matches) setMenu(false); });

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

async function changeLanguage(lang, savePreference = false) {
    if (!['en', 'zh', 'de'].includes(lang)) lang = 'en';
    const request = ++languageRequest;
    try {
        let data = languageCache.get(lang);
        if (!data) {
            const response = await fetch(`lang/${lang}.json`, { cache: 'no-store' });
            if (!response.ok) throw new Error(`Translation request failed: ${response.status}`);
            data = await response.json();
            languageCache.set(lang, data);
        }
        if (request !== languageRequest) return;
        translations = data;
        currentLanguage = lang;
        document.documentElement.lang = lang;
        document.querySelectorAll('[data-lang]').forEach(element => {
            const value = getTranslation(element.dataset.lang);
            if (typeof value === 'string') element.textContent = value;
        });
        languageSelector.value = lang;
        document.querySelector('meta[name="description"]').content = getTranslation('home.heroDescription');
        copyButton.setAttribute('aria-label', getTranslation('home.copyCommand'));
        renderDeskDemo();
        setMenu(!mobileMenu.hidden);
        if (copied) {
            copyButton.textContent = getTranslation('home.copied');
            document.getElementById('copy-status').textContent = getTranslation('home.copySuccess');
        }
        if (savePreference) {
            try { localStorage.setItem('preferredLanguage', lang); } catch { /* Preferences are optional. */ }
        }
    } catch (error) {
        if (request !== languageRequest) return;
        languageSelector.value = currentLanguage;
        console.error('Unable to load site language:', error);
    }
}
languageSelector.addEventListener('change', event => changeLanguage(event.target.value, true));
let savedLanguage;
try { savedLanguage = localStorage.getItem('preferredLanguage'); } catch { /* Follow browser preferences when storage is unavailable. */ }
changeLanguage(resolveLanguage(savedLanguage, navigator.languages?.length ? navigator.languages : [navigator.language]));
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
