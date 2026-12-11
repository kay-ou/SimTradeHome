import { resolveLanguage } from '../js/language.mjs';
import { styleBrandNames } from '../js/brand-names.mjs';

export function initManualShell(version, locales) {
    const $ = selector => document.querySelector(selector);
    const url = new URL(location.href);
    let saved;
    try { saved = localStorage.getItem('simtrade.manual.language') || localStorage.getItem('preferredLanguage'); } catch {}
    const language = resolveLanguage(url.searchParams.get('lang') || saved, navigator.languages || [navigator.language]);
    const copy = locales[language];
    document.documentElement.lang = language === 'zh' ? 'zh-CN' : language;
    $('#fallback-title').textContent = copy.title;
    $('#fallback-intro').textContent = copy.intro;
    $('#loading-state').textContent = copy.loading;
    $('#manual-retry').textContent = copy.retry;
    $('#fallback-content').replaceChildren(...copy.parts.map(part => {
        const article = document.createElement('article'), heading = document.createElement('h2'), body = document.createElement('p');
        heading.textContent = part.title; body.textContent = part.body; article.append(heading, body); return article;
    }));
    styleBrandNames(document.body);
    const retryURL = () => {
        const next = new URL(location.href);
        next.searchParams.set('refresh', String(Date.now()));
        return next.href;
    };
    $('#manual-retry').href = retryURL();
    $('#manual-retry').addEventListener('click', event => { event.preventDefault(); location.assign(retryURL()); });
    const slowTimer = setTimeout(() => { $('#loading-state').textContent = copy.slow; }, 12000);
    addEventListener('manual-ready', () => {
        clearTimeout(slowTimer);
        $('#manual-loading').hidden = true;
        $('.manual-layout').hidden = false;
        $('#manual-language').disabled = false;
    }, { once: true });
    addEventListener('manual-load-error', () => { clearTimeout(slowTimer); $('#loading-state').textContent = copy.failure; });
    const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 4000);
    const checkURL = new URL('version.json', location.href);
    checkURL.searchParams.set('t', String(Date.now()));
    fetch(checkURL, { cache: 'no-store', signal: controller.signal }).then(async response => {
        if (!response.ok) return;
        const current = await response.json();
        if (!/^[a-f0-9]{12}$/.test(current.version) || current.version === version || url.searchParams.get('v') === current.version) return;
        const next = new URL(location.href);
        next.searchParams.set('v', current.version);
        location.replace(next.href);
    }).catch(() => {}).finally(() => clearTimeout(timeout));
}
