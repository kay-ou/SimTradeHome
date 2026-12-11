import { resolveLanguage } from '../js/language.mjs';
import { styleBrandNames } from '../js/brand-names.mjs';
import { initDeferredFonts } from '../js/fonts.mjs';
import { createExampleState, mountScene } from './manual-scenes.mjs';

initDeferredFonts();

const contentPaths = typeof __MANUAL_CONTENT_PATHS__ === 'undefined'
    ? { zh: 'content.zh.json', en: 'content.en.json', de: 'content.de.json' }
    : __MANUAL_CONTENT_PATHS__;
const $ = selector => document.querySelector(selector);
const element = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
};
const escapeHTML = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const brandHTML = value => escapeHTML(value).replace(/\bSimTrade([A-Z][A-Za-z]*)\b/g, 'SimTrade<span class="brand-suffix">$1</span>');

async function start() {
    let ui, chapters, chapter, language, request = 0, step = 0, mode = 'explore', noticeTimer, mountedKey, scene;
    const example = createExampleState();
    const completedTasks = new Map();
    const languageCache = new Map();
    example.theme = document.documentElement.dataset.theme || 'light';
    example.themePreference = document.documentElement.dataset.themePreference || 'system';
    const changeTheme = preference => {
        const selector = $('#manual-theme');
        selector.value = preference;
        selector.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const format = (key, values = {}) => Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, value), ui[key]);
    const notify = message => {
        clearTimeout(noticeTimer); $('#notice').textContent = message; $('#notice').hidden = false;
        noticeTimer = setTimeout(() => { $('#notice').hidden = true; }, 3500);
    };
    const go = (nextChapter, nextStep = 0, nextMode = mode) => {
        const hash = `#${nextChapter.id}/${nextStep + 1}/${nextMode}`;
        if (location.hash === hash) readRoute(); else location.hash = hash;
    };
    const readRoute = () => {
        const [id, rawStep, rawMode] = location.hash.slice(1).split('/');
        chapter = chapters.find(item => item.id === id) || chapters.find(item => item.id === 'overview');
        const n = Number(rawStep);
        step = Number.isInteger(n) ? Math.max(0, Math.min(chapter.parts.length - 1, n - 1)) : 0;
        mode = ['explore', 'tutorial', 'reference'].includes(rawMode) ? rawMode : 'explore';
        render();
    };
    const renderNavigation = () => {
        const query = $('#search').value.trim().toLocaleLowerCase(), nav = $('#chapter-list');
        nav.replaceChildren(); let count = 0;
        ui.groups.forEach((group, groupIndex) => {
            const matches = chapters.filter(item => item.group === groupIndex && (!query || JSON.stringify(item).toLocaleLowerCase().includes(query)));
            if (!matches.length) return;
            nav.append(element('p', 'nav-group', group));
            for (const item of matches) {
                const link = element('a', 'chapter-link'); link.href = `#${item.id}/1/${mode}`;
                if (item.id === chapter.id) link.setAttribute('aria-current', 'page');
                link.append(element('span', 'chapter-number', String(chapters.indexOf(item) + 1).padStart(2, '0')), element('span', '', item.title));
                link.addEventListener('click', () => { if (matchMedia('(max-width: 720px)').matches) $('#chapter-menu').open = false; });
                nav.append(link); count++;
            }
        });
        $('#search-status').textContent = count ? format(query ? 'searchCount' : 'allChapters', { count }) : ui.noResults;
    };
    const referenceSection = (title, contents) => {
        const section = element('section', 'reference-section'); section.append(element('h2', '', title), ...contents); return section;
    };
    const taskKey = () => `${chapter.id}/${step}`;
    const taskProgress = () => completedTasks.get(taskKey()) || new Set();
    const currentTask = () => chapter.parts[step].tasks.find(task => !taskProgress().has(task.event));
    const renderTasks = () => {
        const tasks = chapter.parts[step].tasks, done = taskProgress();
        const pending = currentTask();
        $('#tutorial-task').hidden = mode !== 'tutorial';
        $('#task-title').textContent = `${ui.tutorialTask} · ${format('stepCounter', { current: step + 1, total: chapter.parts.length })} · ${chapter.parts[step].title}`;
        $('#task-status').textContent = tasks.length ? (pending ? ui.tutorialPending : ui.tutorialDone) : ui.tutorialReading;
        $('#task-checklist').replaceChildren(...tasks.map(task => {
            const li = element('li', done.has(task.event) ? 'task-complete' : '', task.label);
            if (task === pending) li.setAttribute('aria-current', 'step');
            return li;
        }));
        $('#next-step').disabled = mode === 'tutorial' && !!pending;
        $('#continue-tutorial').disabled = !!pending;
        $('#locate-task').hidden = !pending;
        $('#skip-task').hidden = !pending;
        scene?.select(step, mode === 'tutorial' ? pending?.selector : undefined);
    };
    const onAction = (event, valid = true) => {
        if (event === 'reset') {
            completedTasks.clear();
            renderTasks(); return;
        }
        if (!valid) {
            chapter.parts.forEach((part, index) => {
                const done = completedTasks.get(`${chapter.id}/${index}`), from = part.tasks.findIndex(task => task.event === event);
                if (done && from >= 0) part.tasks.slice(from).forEach(task => done.delete(task.event));
            });
        } else {
            if (mode !== 'tutorial') return;
            const done = taskProgress();
            if (currentTask()?.event === event) done.add(event);
            completedTasks.set(taskKey(), done);
        }
        renderTasks();
    };
    const render = () => {
        const index = chapters.indexOf(chapter), part = chapter.parts[step];
        document.title = `${chapter.title} — SimTradeDesk ${ui.manual}`;
        $('#chapter-position').textContent = format('chapterPosition', { current: index + 1, total: chapters.length });
        $('#chapter-title').textContent = chapter.title; $('#chapter-intro').textContent = chapter.intro; $('#chapter-scope').textContent = chapter.scope;
        $('#scene-name').textContent = chapter.title;
        $('#mode-hint').textContent = ui[`hint${mode[0].toUpperCase()}${mode.slice(1)}`];
        $('#explanation-label').textContent = ui[`explanation${mode[0].toUpperCase()}${mode.slice(1)}`];
        $('.preview').hidden = mode === 'reference'; $('#reference-content').hidden = mode !== 'reference';
        $('.manual-layout').dataset.readingMode = mode;
        $('.explanation').hidden = mode === 'reference';
        for (const button of document.querySelectorAll('[data-mode]')) button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
        $('#step-list').replaceChildren();
        chapter.parts.forEach((p, i) => {
            const li = element('li'), button = element('button');
            if (i === step) button.setAttribute('aria-current', 'step');
            button.append(element('span', 'hotspot-number', i + 1), element('span', '', p.title));
            button.addEventListener('click', () => go(chapter, i)); li.append(button); $('#step-list').append(li);
        });
        $('#state-list').replaceChildren(...chapter.states.map(s => element('span', '', s)));
        const articles = chapter.parts.map((p, i) => {
            const article = element('article', 'reference-item');
            article.append(element('h2', '', `${i + 1}. ${p.title}`), element('p', '', p.body));
            if (p.expected !== p.body) article.append(element('p', '', `${ui.expected}: ${p.expected}`));
            article.append(element('p', '', `${ui.caution}: ${p.caution}`)); return article;
        });
        $('#reference-content').replaceChildren(...articles);
        const fields = element('table', 'reference-table');
        const head = element('tr'); head.append(element('th', '', ui.fieldName), element('th', '', ui.fieldMeaning)); fields.append(head);
        chapter.fields.forEach(f => { const row = element('tr'); row.append(element('th', '', f.name), element('td', '', f.meaning)); fields.append(row); });
        const issues = chapter.issues.map(issue => { const details = element('details', 'issue'); details.append(element('summary', '', issue.title), element('p', '', issue.body)); return details; });
        $('#chapter-reference').replaceChildren(referenceSection(ui.fieldTitle, [fields]), referenceSection(ui.troubleshooting, issues));
        const links = element('div', 'related-links');
        chapter.related.forEach(id => { const c = chapters.find(c => c.id === id); if (!c) return; const a = element('a', '', c.title); a.href = `#${id}/1/${mode}`; links.append(a); });
        if (chapter.id === 'ptrade') { const a = element('a', '', ui.referenceLink); a.href = 'https://github.com/kay-ou/SimTradeLab/blob/main/docs/PTrade_Backtest_API_Support_Matrix.md'; a.target = '_blank'; a.rel = 'noopener noreferrer'; links.append(a); }
        $('#chapter-reference').append(referenceSection(ui.related, [links]));
        $('#edition-notice').hidden = chapter.availability !== 'disabled'; $('#edition-notice').textContent = ui.editionNotice;
        const detail = $('#step-detail'); detail.replaceChildren(element('span', 'detail-counter', format('stepCounter', { current: step + 1, total: chapter.parts.length })), element('h2', '', part.title), element('p', '', part.body));
        for (const [key, className, content] of [['expected', 'expected', part.expected], ['caution', 'caution', part.caution]]) {
            if (content === part.body) continue;
            const block = element('div', className); block.append(element('h3', '', ui[key]), element('p', '', content)); detail.append(block);
        }
        $('#previous-step').disabled = step === 0; $('#next-step').textContent = step === chapter.parts.length - 1 ? ui.finish : ui.next;
        $('#progress-label').textContent = format('progress', { current: step + 1, total: chapter.parts.length });
        $('#previous-chapter').disabled = index === 0; $('#next-chapter').disabled = index === chapters.length - 1;
        $('#previous-chapter').textContent = index ? ui.previousChapter + chapters[index - 1].title : ui.firstChapter;
        $('#next-chapter').textContent = index < chapters.length - 1 ? ui.nextChapter + chapters[index + 1].title : ui.lastChapter;
        renderNavigation(); example.step = step;
        const key = `${chapter.id}/${language}`;
        if (key !== mountedKey) { scene = mountScene($('#scene'), chapter, ui, example, i => go(chapter, i), changeTheme, onAction); mountedKey = key; }
        renderTasks();
        styleBrandNames(document.body);
    };
    const configureDemo = () => {
        const frame = $('#demo-frame');
        frame.contentWindow?.postMessage({ type: 'desk-demo-command', command: 'configure', language, theme: document.documentElement.dataset.theme || 'light', visible: $('#demo-dialog').open, view: innerWidth <= 720 ? 'compact' : 'full' }, location.origin);
        frame.contentWindow?.postMessage({ type: 'desk-demo-command', command: 'skip-guide' }, location.origin);
    };
    const loadLanguage = async lang => {
        const ticket = ++request;
        let data = languageCache.get(lang);
        if (!data) {
            const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 12000);
            try {
                const response = await fetch(new URL(contentPaths[lang], import.meta.url), { signal: controller.signal });
                if (!response.ok) throw new Error('Unable to load handbook content');
                data = await response.json(); languageCache.set(lang, data);
            } finally { clearTimeout(timeout); }
        }
        if (ticket !== request) return;
        ui = data.ui; chapters = data.chapters; language = lang;
        document.documentElement.lang = lang === 'zh' ? 'zh-CN' : lang;
        for (const node of document.querySelectorAll('[data-copy]')) node.textContent = ui[node.dataset.copy];
        $('#manual-language').value = lang; $('#manual-language').setAttribute('aria-label', ui.language);
        $('#manual-theme').setAttribute('aria-label', ui.theme);
        for (const option of $('#manual-language').options) option.textContent = ui.languageNames[option.value];
        $('#search').placeholder = ui.searchPlaceholder; $('.skip-link').textContent = ui.skip;
        $('#chapter-list').setAttribute('aria-label', ui.contents); $('.reading-modes').setAttribute('aria-label', ui.manual);
        $('.preview').setAttribute('aria-label', ui.preview); $('.explanation').setAttribute('aria-label', ui.explanationExplore); $('#demo-frame').title = ui.demoTitle;
        const url = new URL(location.href); url.searchParams.set('lang', lang); history.replaceState(null, '', url);
        try { localStorage.setItem('simtrade.manual.language', lang); } catch {}
        mountedKey = null; readRoute(); configureDemo();
        dispatchEvent(new CustomEvent('manual-language-ready', { detail: { language: lang } }));
    };
    const download = () => {
        const paragraph = s => `<p>${brandHTML(s)}</p>`;
        const body = chapters.map(c => `<section id="${c.id}"><h2>${brandHTML(c.title)}</h2>${paragraph(c.intro)}${c.availability === 'disabled' ? paragraph(ui.editionNotice) : ''}${c.parts.map((p, i) => `<h3>${i + 1}. ${brandHTML(p.title)}</h3>${paragraph(p.body)}${p.expected !== p.body ? paragraph(ui.expected + ': ' + p.expected) : ''}${paragraph(ui.caution + ': ' + p.caution)}`).join('')}<h3>${escapeHTML(ui.fieldTitle)}</h3><table>${c.fields.map(f => `<tr><th>${brandHTML(f.name)}</th><td>${brandHTML(f.meaning)}</td></tr>`).join('')}</table><h3>${escapeHTML(ui.troubleshooting)}</h3>${c.issues.map(i => `<h4>${brandHTML(i.title)}</h4>${paragraph(i.body)}`).join('')}</section>`).join('');
        const html = `<!doctype html><html lang="${language}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHTML(ui.offlineTitle)}</title><style>body{max-width:900px;margin:40px auto;padding:0 24px;font:16px/1.8 system-ui;color:#24262c}section{border-top:1px solid #ddd;margin-top:32px}a{color:#b51a57}table{border-collapse:collapse;width:100%}th,td{border:1px solid #ddd;padding:8px;text-align:left}nav a{display:block}.brand-suffix{color:#a24d6b}@media print{nav{display:none}section{break-before:page}}</style><h1>${brandHTML(ui.offlineTitle)}</h1>${paragraph(ui.version)}${paragraph(ui.updated)}${paragraph(ui.offlineNote)}<nav>${chapters.map(c => `<a href="#${c.id}">${brandHTML(c.title)}</a>`).join('')}</nav>${body}</html>`;
        const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' })), a = element('a');
        a.href = url; a.download = `SimTradeDesk-handbook-0.8.3-${language}.html`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    $('#search').addEventListener('input', renderNavigation);
    document.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => go(chapter, step, b.dataset.mode)));
    $('#previous-step').addEventListener('click', () => go(chapter, Math.max(0, step - 1)));
    const advance = () => { if (step < chapter.parts.length - 1) go(chapter, step + 1); else if (chapters.indexOf(chapter) < chapters.length - 1) go(chapters[chapters.indexOf(chapter) + 1]); else notify(ui.finished); };
    $('#next-step').addEventListener('click', advance);
    $('#continue-tutorial').addEventListener('click', advance);
    $('#skip-task').addEventListener('click', advance);
    $('#locate-task').addEventListener('click', () => scene.reveal(currentTask()?.selector));
    $('#restart').addEventListener('click', () => {
        for (const key of completedTasks.keys()) if (key.startsWith(`${chapter.id}/`)) completedTasks.delete(key);
        go(chapter, 0, 'tutorial');
    });
    $('#previous-chapter').addEventListener('click', () => go(chapters[Math.max(0, chapters.indexOf(chapter) - 1)]));
    $('#next-chapter').addEventListener('click', () => go(chapters[Math.min(chapters.length - 1, chapters.indexOf(chapter) + 1)]));
    $('#copy-link').addEventListener('click', async () => { const url = new URL(location.href); url.hash = `${chapter.id}/${step + 1}/${mode}`; try { await navigator.clipboard.writeText(url.href); notify(ui.copied); } catch { notify(ui.copyFailed); } });
    $('#manual-language').addEventListener('change', event => loadLanguage(event.target.value).catch(error => { console.error(error); $('#manual-language').value = language; notify(ui.loadFailure); }));
    $('#download-manual').addEventListener('click', download);
    $('#print-chapter').addEventListener('click', () => {
        const issues = [...document.querySelectorAll('.issue')], opened = issues.map(issue => issue.open);
        issues.forEach(issue => { issue.open = true; });
        try { window.print(); } finally { issues.forEach((issue, i) => { issue.open = opened[i]; }); }
    });
    const dialog = $('#demo-dialog'), frame = $('#demo-frame');
    $('#open-demo').addEventListener('click', () => { dialog.showModal(); if (!frame.getAttribute('src')) frame.src = new URL(`../demo/desk.html?lang=${language}&view=${innerWidth <= 720 ? 'compact' : 'full'}`, location.href).href; else configureDemo(); });
    $('#close-demo').addEventListener('click', () => dialog.close()); dialog.addEventListener('close', configureDemo);
    addEventListener('message', e => { if (e.origin !== location.origin || e.source !== frame.contentWindow) return; if (['desk-demo-ready', 'desk-demo-view-ready'].includes(e.data?.type)) configureDemo(); if (e.data?.type === 'desk-demo-close' && dialog.open) dialog.close(); });
    addEventListener('hashchange', () => { if (chapters) readRoute(); });
    new MutationObserver(() => {
        example.theme = document.documentElement.dataset.theme || 'light';
        example.themePreference = document.documentElement.dataset.themePreference || 'system';
        if (ui) { mountedKey = null; render(); configureDemo(); }
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    if (matchMedia('(max-width: 720px)').matches) $('#chapter-menu').open = false;
    let saved; try { saved = localStorage.getItem('simtrade.manual.language') || localStorage.getItem('preferredLanguage'); } catch {}
    const query = new URL(location.href).searchParams.get('lang');
    await loadLanguage(resolveLanguage(['zh', 'en', 'de'].includes(query) ? query : saved, navigator.languages || [navigator.language]));
    dispatchEvent(new Event('manual-ready'));
}
start().catch(error => { console.error(error); dispatchEvent(new Event('manual-load-error')); $('#notice').textContent = 'Unable to load the handbook. Please refresh and retry.'; $('#notice').hidden = false; });
