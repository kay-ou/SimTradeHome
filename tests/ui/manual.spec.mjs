import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { localizeStrategy } from '../../demo/src/localize-strategy.mjs';

const load = lang => JSON.parse(readFileSync(new URL(`../../docs/content.${lang}.json`, import.meta.url), 'utf8'));
const { ui, chapters } = load('zh');
const overview = chapters.find(c => c.id === 'overview');
const sample = readFileSync(new URL('../../demo/src/sample-strategy.txt', import.meta.url), 'utf8');

test('handbook requests fingerprinted assets and reuses loaded translations', async ({ page }) => {
    const requests = [];
    page.on('request', request => requests.push(new URL(request.url()).pathname));
    await page.goto('/docs/?lang=zh');
    await expect(page.locator('.manual-layout')).toBeVisible();
    for (const lang of ['en', 'zh', 'de', 'en']) {
        await page.locator('#manual-language').selectOption(lang);
        await expect(page.locator('#chapter-title')).toHaveText(load(lang).chapters.find(chapter => chapter.id === 'overview').title);
    }
    expect(requests.some(path => /\/manual-[A-Z0-9]+\.mjs$/.test(path))).toBe(true);
    expect(requests.some(path => /\/manual-[a-f0-9]{12}\.css$/.test(path))).toBe(true);
    for (const lang of ['zh', 'en', 'de']) {
        expect(requests.filter(path => new RegExp(`/content\\.${lang}-[a-f0-9]{12}\\.json$`).test(path))).toHaveLength(1);
    }
    expect(requests).toContain('/docs/version.json');
    await expect(page.locator('#manual-loading')).toBeHidden();
});

for (const lang of ['zh', 'en', 'de']) {
    test(`delayed module keeps a readable ${lang} introduction until the interface is ready`, async ({ page }) => {
        let release;
        const pending = new Promise(resolve => { release = resolve; });
        await page.route('**/docs/manual-*.mjs', async route => { await pending; await route.continue(); });
        await page.goto(`/docs/?lang=${lang}#code/2/tutorial`, { waitUntil: 'commit' });
        try {
            await expect(page.locator('#fallback-title')).toHaveText(`SimTradeDesk — ${load(lang).ui.manual}`);
            await expect(page.locator('#fallback-title .brand-suffix')).toHaveText('Desk');
            await expect(page.locator('#fallback-content')).toContainText(load(lang).chapters.find(chapter => chapter.id === 'overview').parts[0].body);
            await expect(page.locator('#loading-state')).toHaveText(load(lang).ui.loadingManual);
            await expect(page.locator('#manual-language')).toBeDisabled();
            await expect(page.locator('.manual-layout')).toBeHidden();
            if (lang === 'zh') await page.screenshot({ path: '/tmp/simtrade-manual-loading.png', fullPage: true });
        } finally { release(); }
        await expect(page.locator('.manual-layout')).toBeVisible();
        await expect(page.locator('#chapter-title')).toHaveText(load(lang).chapters.find(chapter => chapter.id === 'code').title);
    });
}

test('failed content offers a localized retry and preserves language and lesson', async ({ page }) => {
    await page.route('**/docs/content.de-*.json', route => route.fulfill({ status: 503, body: 'Unavailable' }));
    await page.goto('/docs/?lang=de#code/2/tutorial');
    await expect(page.locator('#loading-state')).toHaveText(load('de').ui.loadFailure);
    await expect(page.locator('#fallback-content article')).toHaveCount(2);
    await expect(page.locator('#manual-retry')).toHaveText(load('de').ui.retryManual);
    await page.unroute('**/docs/content.de-*.json');
    await page.locator('#manual-retry').click();
    await expect(page.locator('.manual-layout')).toBeVisible();
    await expect(page).toHaveURL(/lang=de&refresh=\d+#code\/2\/tutorial$/);
    await expect(page.locator('#step-detail h2')).toHaveText(load('de').chapters.find(chapter => chapter.id === 'code').parts[1].title);
});

test('missing module keeps the introduction and retry usable on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.clock.install();
    await page.route('**/docs/manual-*.mjs', route => route.fulfill({ status: 404, body: 'Missing' }));
    await page.goto('/docs/?lang=zh#data/1/explore');
    await expect(page.locator('#fallback-content')).toContainText(overview.parts[0].body);
    await page.clock.runFor(13000);
    await expect(page.locator('#loading-state')).toHaveText(ui.loadingManualSlow);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: '/tmp/simtrade-manual-loading-mobile.png', fullPage: true });
    await page.unroute('**/docs/manual-*.mjs');
    await page.locator('#manual-retry').click();
    await expect(page.locator('.manual-layout')).toBeVisible();
    await expect(page).toHaveURL(/lang=zh&refresh=\d+#data\/1\/explore$/);
});

test('new release keeps the current lesson and edits until the reader chooses to update', async ({ page }) => {
    let checks = 0;
    let release;
    const pending = new Promise(resolve => { release = resolve; });
    await page.route('**/docs/version.json?*', async route => {
        checks++;
        await pending;
        return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ version: '0123456789ab' }) });
    });
    await page.goto('/docs/?lang=en#code/2/tutorial');
    await expect(page.locator('.manual-layout')).toBeVisible();
    const edited = sample.replace('short_window = 5', 'short_window = 9');
    try { await page.locator('.teaching-code').first().fill(edited); } finally { release(); }
    await expect(page.locator('#manual-update')).toBeVisible();
    await expect(page.locator('#update-state')).toHaveText(load('en').ui.updateAvailable);
    await expect(page).toHaveURL(/lang=en#code\/2\/tutorial$/);
    await expect(page.locator('.teaching-code').first()).toHaveValue(edited);
    await expect(page.locator('#manual-loading')).toBeHidden();
    expect(checks).toBe(1);
    await page.locator('#manual-language').selectOption('de');
    await expect(page.locator('#update-state')).toHaveText(load('de').ui.updateAvailable);
    await page.evaluate(() => { location.hash = '#code/3/tutorial'; });
    await expect(page.locator('#manual-update-link')).toHaveAttribute('href', /lang=de&v=0123456789ab#code\/3\/tutorial$/);
    await page.locator('#manual-update-link').click();
    await expect(page).toHaveURL(/lang=de&v=0123456789ab#code\/3\/tutorial$/);
    await expect(page.locator('.manual-layout')).toBeVisible();
    await expect(page.locator('#manual-update')).toBeHidden();
    expect(checks).toBe(2);
    await expect(page.locator('#step-detail h2')).toHaveText(load('de').chapters.find(chapter => chapter.id === 'code').parts[2].title);
});

for (const failure of [false, true]) {
    test(`language loading retains the current lesson and edits through ${failure ? 'failure' : 'success'}`, async ({ page }) => {
        let release;
        const pending = new Promise(resolve => { release = resolve; });
        await page.route('**/docs/content.en-*.json', async route => {
            await pending;
            if (failure) await route.fulfill({ status: 503, body: 'Unavailable' });
            else await route.continue();
        });
        await page.goto('/docs/?lang=zh#code/2/tutorial');
        const edited = sample.replace('short_window = 5', 'short_window = 9');
        await page.locator('.teaching-code').first().fill(edited);
        try {
            await page.locator('#manual-language').selectOption('en');
            await expect(page.locator('#chapter-title')).toHaveText(chapters.find(chapter => chapter.id === 'code').title);
            await expect(page.locator('.teaching-code').first()).toHaveValue(edited);
            await expect(page.locator('.manual-layout')).toBeVisible();
            await expect(page.locator('#manual-loading')).toBeHidden();
        } finally { release(); }
        await expect(page.locator('#manual-language')).toHaveValue(failure ? 'zh' : 'en');
        if (failure) await expect(page.locator('#notice')).toHaveText(ui.loadFailure);
        else await expect(page.locator('#chapter-title')).toHaveText(load('en').chapters.find(chapter => chapter.id === 'code').title);
        await expect(page.locator('.teaching-code').first()).toHaveValue(failure ? edited : localizeStrategy(edited, 'en'));
        await expect(page).toHaveURL(new RegExp(`lang=${failure ? 'zh' : 'en'}#code/2/tutorial$`));
    });
}

test('unavailable version check does not prevent the handbook from loading', async ({ page }) => {
    await page.route('**/docs/version.json?*', route => route.abort());
    await page.goto('/docs/?lang=zh');
    await expect(page.locator('.manual-layout')).toBeVisible();
    await expect(page.locator('#chapter-title')).toHaveText(overview.title);
});

test('built HTML contains a readable introduction before any JavaScript runs', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    try {
        await page.goto('http://127.0.0.1:8782/docs/');
        await expect(page.locator('#fallback-content')).toContainText(overview.parts[0].body);
        await expect(page.locator('#manual-retry')).toBeVisible();
        await expect(page.locator('.manual-layout')).toBeHidden();
    } finally { await context.close(); }
});

test('stalled content times out with a readable introduction and retry', async ({ page }) => {
    let release;
    const pending = new Promise(resolve => { release = resolve; });
    await page.clock.install();
    await page.route('**/docs/content.en-*.json', async route => { await pending; await route.abort().catch(() => {}); });
    await page.goto('/docs/?lang=en');
    try {
        await expect(page.locator('#loading-state')).toHaveText(load('en').ui.loadingManual);
        await page.clock.runFor(13000);
        await expect(page.locator('#loading-state')).toHaveText(load('en').ui.loadFailure);
        await expect(page.locator('#fallback-content article')).toHaveCount(2);
        await expect(page.locator('#manual-retry')).toBeVisible();
    } finally { release(); }
});

test('handbook navigation, hotspots, references and deep links', async ({ page }) => {
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto('/docs/?lang=zh#overview/1/explore');
    await expect(page.locator('#chapter-title')).toHaveText(overview.title);
    await expect(page.locator('.chapter-link')).toHaveCount(chapters.length);
    await page.locator('[data-region="3"] .hotspot-label').click();
    await expect(page.locator('#step-detail h2')).toHaveText(overview.parts[3].title);
    await page.getByRole('button', { name: ui.tutorial, exact: true }).click();
    await expect(page.locator('#next-step')).toBeDisabled();
    await page.locator('#skip-task').click();
    await page.reload();
    await expect(page.locator('#step-detail h2')).toHaveText(overview.parts[4].title);
    await expect(page.locator('[data-mode="tutorial"]')).toHaveAttribute('aria-pressed', 'true');
    await page.screenshot({ path: '/tmp/simtrade-manual-desktop.png', fullPage: true });
    await page.getByRole('button', { name: ui.referenceMode, exact: true }).click();
    await expect(page.locator('#reference-content article')).toHaveCount(overview.parts.length);
    await expect(page.locator('.preview')).toBeHidden();
    await expect(page.locator('.reference-table')).toBeVisible();
    expect(errors).toEqual([]);
});

test('all languages preserve the chapter, step and edited example', async ({ page }) => {
    await page.goto('/docs/?lang=zh#code/2/tutorial');
    const edited = sample.replace('short_window = 5', 'short_window = 8');
    await page.locator('.teaching-code').first().fill(edited);
    for (const lang of ['en', 'de', 'zh']) {
        await page.locator('#manual-language').selectOption(lang);
        const d = load(lang), c = d.chapters.find(c => c.id === 'code');
        await expect(page.locator('#chapter-title')).toHaveText(c.title);
        await expect(page.locator('#step-detail h2')).toHaveText(c.parts[1].title);
        await expect(page.locator('.teaching-code').first()).toHaveValue(localizeStrategy(edited, lang));
        await expect(page).toHaveURL(new RegExp(`lang=${lang}#code/2/tutorial$`));
        await expect(page.locator('#chapter-reference')).toContainText(d.ui.fieldTitle);
    }
});

test('invalid parameters explain the error; saving and running produce example results', async ({ page }) => {
    await page.goto('/docs/?lang=zh#overview/4/tutorial');
    await page.locator('.teaching-code').first().fill(sample.replace('short_window = 5', 'short_window = 100'));
    await page.getByRole('button', { name: ui.run, exact: true }).click();
    await expect(page.locator('.scene-status')).toHaveText(ui.invalid);
    await page.locator('.teaching-code').first().fill(sample.replace('short_window = 5', 'short_window = 10'));
    await page.locator('.teaching-code').first().press('Control+s');
    await expect(page.locator('.teaching-saved')).toHaveText(ui.saved);
    await page.getByRole('button', { name: ui.run, exact: true }).click();
    await expect(page.locator('.teaching-log')).toContainText(ui.completed);
    await expect(page.locator('.teaching-chart')).toBeVisible();
    await expect(page.locator('.teaching-content')).not.toContainText('NaN');
    await expect(page.locator('[data-region="3"]')).toHaveClass(/active/);
});

test('data states, history comparison and version dialogs are interactive', async ({ page }) => {
    await page.goto('/docs/?lang=zh#data/1/explore');
    await page.getByRole('button', { name: ui.showFailure, exact: true }).click();
    await expect(page.locator('.teaching-content')).toContainText(ui.error);
    await page.getByRole('button', { name: ui.retry, exact: true }).click();
    await page.getByRole('button', { name: ui.update, exact: true }).click();
    await expect(page.locator('progress')).toHaveAttribute('value', '100');
    await page.goto('/docs/?lang=zh#history/1/explore');
    await page.getByRole('checkbox').nth(0).check(); await page.getByRole('checkbox').nth(1).check();
    await page.getByRole('button', { name: ui.compare, exact: true }).click();
    await expect(page.locator('.teaching-chart polyline')).toHaveCount(2);
    await page.goto('/docs/?lang=zh#versions/1/explore');
    await page.getByRole('button', { name: ui.differences, exact: true }).first().click();
    await expect(page.locator('.teaching-modal')).toBeVisible();
    await page.getByRole('button', { name: ui.cancel, exact: true }).click();
    await expect(page.locator('.teaching-modal')).toHaveCount(0);
});

test('search, unavailable modules and mobile layout are clear', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/docs/?lang=zh#data/1/tutorial');
    await expect(page.locator('#chapter-menu')).not.toHaveAttribute('open');
    await page.getByRole('button', { name: ui.next, exact: true }).click();
    await expect(page.locator('#step-detail h2')).toHaveText(chapters.find(c => c.id === 'data').parts[1].title);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: '/tmp/simtrade-manual-mobile.png', fullPage: true });
    await page.locator('#chapter-menu summary').click();
    await page.locator('#search').fill('unknown-term-29377');
    await expect(page.locator('#search-status')).toHaveText(ui.noResults);
    await page.locator('#search').fill('');
    await page.locator('.chapter-link').filter({ hasText: chapters.find(c => c.id === 'lowcode').title }).click();
    await expect(page.locator('#edition-notice')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('offline download contains every chapter without external scripts', async ({ page }) => {
    await page.goto('/docs/?lang=de#install/1/reference');
    const promise = page.waitForEvent('download');
    await page.locator('#download-manual').click();
    const download = await promise;
    expect(download.suggestedFilename()).toBe('SimTradeDesk-handbook-0.8.3-de.html');
    const text = readFileSync(await download.path(), 'utf8');
    for (const c of load('de').chapters) expect(text).toContain(`id="${c.id}"`);
    expect(text).toContain('lang="de"'); expect(text).not.toContain('<script');
});

test('homepage language follows the handbook link and example workspace language', async ({ page }) => {
    await page.goto('/'); await page.locator('#language-selector').selectOption('de');
    await page.locator('[data-lang="footer.manual"]').click();
    await expect(page).toHaveURL(/docs\/\?lang=de/);
    await expect(page.locator('#manual-language')).toHaveValue('de');
    await page.getByRole('button', { name: load('de').ui.openDemo, exact: true }).click();
    await expect(page.locator('#demo-frame')).toHaveAttribute('src', /lang=de/);
    await expect(page.frameLocator('#demo-frame').locator('.app-desktop')).toBeVisible({ timeout: 20000 });
    await page.getByRole('button', { name: load('de').ui.close, exact: true }).click();
    await expect(page.locator('#demo-dialog')).toBeHidden();
});

test('every chapter renders in all languages; example states and printing stay independent', async ({ page }) => {
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto('/docs/?lang=zh#account/1/explore');
    await page.getByLabel(ui.status, { exact: true }).selectOption('expired');
    await page.evaluate(() => { location.hash = '#data/1/explore'; });
    await expect(page.locator('.teaching-content')).not.toContainText(ui.expired);
    await page.getByRole('button', { name: ui.showFailure, exact: true }).click();
    await page.evaluate(() => { location.hash = '#account/1/explore'; });
    await expect(page.getByLabel(ui.status, { exact: true })).toHaveValue('expired');
    for (const lang of ['zh', 'en', 'de']) {
        await page.locator('#manual-language').selectOption(lang);
        const d = load(lang);
        for (const c of d.chapters) {
            await page.evaluate(id => { location.hash = `#${id}/1/explore`; }, c.id);
            await expect(page.locator('#chapter-title')).toHaveText(c.title);
            await expect(page.locator('#scene .teaching-zone').first()).toBeVisible();
            await expect(page.locator('#chapter-reference')).toContainText(d.ui.fieldTitle);
            await expect(page.locator('#scene')).not.toContainText('undefined');
            await expect(page.locator('#scene')).not.toContainText('NaN');
        }
    }
    await page.evaluate(() => { window.print = () => { window.__manualPrintComplete = [...document.querySelectorAll('.issue')].every(issue => issue.open); }; });
    await page.locator('#print-chapter').click();
    expect(await page.evaluate(() => window.__manualPrintComplete)).toBe(true);
    expect(errors).toEqual([]);
});

test('handbook theme persists and updates teaching scenes and the embedded workspace', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto('/docs/?lang=zh#code/2/tutorial');
    const edited = sample.replace('short_window = 5', 'short_window = 9');
    await page.locator('.teaching-code').first().fill(edited);
    await page.locator('#manual-theme').selectOption('dark');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('#scene')).toHaveClass(/scene-dark/);
    await expect(page.locator('.teaching-code').first()).toHaveValue(localizeStrategy(edited, 'zh'));
    await expect(page).toHaveURL(/#code\/2\/tutorial$/);
    expect(await page.evaluate(() => localStorage.getItem('preferredTheme'))).toBe('dark');
    expect(await page.locator('#scene').evaluate(node => getComputedStyle(node).backgroundColor)).toBe('rgb(37, 30, 36)');
    await page.locator('.site-header').scrollIntoViewIfNeeded();
    await page.screenshot({ path: '/tmp/simtrade-manual-dark.png' });
    await page.locator('#manual-language').selectOption('en');
    await expect(page.locator('#manual-theme')).toHaveValue('dark');
    await expect(page.locator('#manual-theme option[value="dark"]')).toHaveText(load('en').ui.dark);
    await expect(page.locator('.teaching-code').first()).toHaveValue(localizeStrategy(edited, 'en'));
    await page.getByRole('button', { name: load('en').ui.openDemo, exact: true }).click();
    await expect(page.frameLocator('#demo-frame').locator('.app-desktop')).toHaveClass(/dark/, { timeout: 20000 });
    await page.getByRole('button', { name: load('en').ui.close, exact: true }).click();
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('#manual-theme')).toHaveValue('dark');
    await page.locator('#manual-theme').selectOption('light');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.locator('#scene')).not.toHaveClass(/scene-dark/);
});

test('system theme follows operating system changes and explicit preferences take priority', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/docs/?lang=zh');
    await expect(page.locator('#manual-theme')).toHaveValue('system');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.getByRole('button', { name: ui.openDemo, exact: true }).click();
    await expect(page.frameLocator('#demo-frame').locator('.app-desktop')).toBeVisible({ timeout: 20000 });
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.frameLocator('#demo-frame').locator('.app-desktop')).toHaveClass(/dark/);
    await page.getByRole('button', { name: ui.close, exact: true }).click();
    await page.locator('#manual-theme').selectOption('light');
    await page.emulateMedia({ colorScheme: 'light' });
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.locator('#manual-theme').selectOption('system');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('mobile teaching theme control stays synchronized and printing remains light', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/docs/?lang=de#settings/1/explore');
    await expect(page.locator('#manual-theme option[value="system"]')).toHaveText(load('de').ui.system);
    await page.locator('#scene select').first().selectOption('light');
    await expect(page.locator('#manual-theme')).toHaveValue('light');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.locator('#scene select').first().selectOption('dark');
    await expect(page.locator('#manual-theme')).toHaveValue('dark');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: '/tmp/simtrade-manual-dark-mobile.png' });
    await page.emulateMedia({ media: 'print' });
    expect(await page.locator('html').evaluate(node => getComputedStyle(node).backgroundColor)).toBe('rgb(255, 255, 255)');
});

for (const lang of ['zh', 'en', 'de']) test(`first backtest tutorial requires real, ordered actions in ${lang}`, async ({ page }) => {
    const d = load(lang), copy = d.ui;
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`/docs/?lang=${lang}#first-backtest/1/tutorial`);
    const target = page.locator('#scene .task-target');
    await expect(page.locator('#next-step')).toBeDisabled();
    await expect(target).toHaveCount(1);
    await expect(target).toHaveAttribute('data-control', 'data-open');
    // A later action cannot complete an earlier task.
    await page.locator('[data-control="strategy-select"]').click();
    await expect(page.locator('#task-checklist .task-complete')).toHaveCount(0);
    await target.click();
    await expect(target).toHaveAttribute('data-control', 'data-close');
    await target.click();
    await expect(target).toHaveAttribute('data-control', 'strategy-select');
    await target.click();
    await expect(page.locator('#task-checklist .task-complete')).toHaveCount(3);
    await expect(page.locator('#next-step')).toBeEnabled();
    await page.locator('#continue-tutorial').click();
    await expect(page).toHaveURL(/#first-backtest\/2\/tutorial$/);
    const editor = page.locator('textarea.teaching-code');
    await expect(target).toHaveAttribute('data-control', 'parameter-edit');
    await page.locator('#locate-task').click();
    await expect(editor).toBeFocused();
    await editor.fill(sample.replace('short_window = 5', 'short_window = 100'));
    await expect(page.locator('#next-step')).toBeDisabled();
    await expect(page.locator('#task-checklist .task-complete')).toHaveCount(0);
    await editor.fill(sample.replace('short_window = 5', 'short_window = 8'));
    await expect(editor).toBeFocused();
    await expect(target).toHaveAttribute('data-control', 'save');
    await page.locator('[data-control="run"]').click();
    await expect(page.locator('.scene-status')).toHaveText(copy.saveFirst);
    await expect(page.locator('#next-step')).toBeDisabled();
    await editor.press('Control+s');
    await expect(target).toHaveAttribute('data-control', 'run');
    // Further edits invalidate the saved status and require saving again.
    await editor.fill(sample.replace('short_window = 5', 'short_window = 9'));
    await expect(target).toHaveAttribute('data-control', 'save');
    await editor.press('Control+s');
    await target.click();
    await expect(page.locator('.teaching-log')).toContainText(copy.completed);
    await expect(page.locator('#next-step')).toBeEnabled();
    await expect(page.locator('#scene .active')).toHaveCount(1);
    await page.locator('#continue-tutorial').click();
    await expect(page).toHaveURL(/#first-backtest\/3\/tutorial$/);
    await target.click();
    await expect(page.locator('.teaching-modal')).toContainText(`${copy.short}: 9`);
    await expect(target).toHaveAttribute('data-control', 'result-close');
    await target.click();
    await expect(page.locator('.teaching-modal')).toHaveCount(0);
    await expect(target).toHaveAttribute('data-control', 'csv-export');
    const downloadPromise = page.waitForEvent('download');
    await target.click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('simtrade-teaching.csv');
    expect(readFileSync(await download.path(), 'utf8')).toContain('9');
    await expect(page.locator('#next-step')).toBeEnabled();
    expect(errors).toEqual([]);
});

test('tutorial progress survives language and theme changes; restarting and skipping stay explicit', async ({ page }) => {
    await page.goto('/docs/?lang=zh#code/2/tutorial');
    await page.locator('textarea.teaching-code').fill(sample.replace('short_window = 5', 'short_window = 8'));
    await expect(page.locator('#next-step')).toBeEnabled();
    await page.locator('#manual-language').selectOption('de');
    await page.locator('#manual-theme').selectOption('dark');
    await expect(page.locator('#next-step')).toBeEnabled();
    await expect(page.locator('#task-status')).toHaveText(load('de').ui.tutorialDone);
    await page.locator('#restart').click();
    await expect(page).toHaveURL(/#code\/1\/tutorial$/);
    await expect(page.locator('#next-step')).toBeDisabled();
    await page.locator('#skip-task').click();
    await expect(page).toHaveURL(/#code\/2\/tutorial$/);
    await expect(page.locator('#task-checklist .task-complete')).toHaveCount(0);
    await expect(page.locator('#next-step')).toBeDisabled();
});

test('a direct result tutorial link requires a run and reading steps explain their boundary', async ({ page }) => {
    await page.goto('/docs/?lang=zh#first-backtest/3/tutorial');
    await page.locator('[data-control="result-review"]').click();
    await expect(page.locator('.scene-status')).toHaveText(ui.noResult);
    await expect(page.locator('#next-step')).toBeDisabled();
    await page.goto('/docs/?lang=zh#install/1/tutorial');
    await expect(page.locator('#task-status')).toHaveText(ui.tutorialReading);
    await expect(page.locator('#next-step')).toBeEnabled();
    await expect(page.locator('#locate-task')).toBeHidden();
});

for (const width of [1440, 390]) test(`handbook typography and tutorial controls fit at ${width}px in both themes`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: false, effectiveType: '4g', downlink: 10 }, configurable: true }));
    await page.goto('/docs/?lang=zh#overview/1/reference');
    await expect(page.locator('html')).toHaveClass(/fonts-ready/, { timeout: 15000 });
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => [...document.fonts].some(face => face.family.includes('HarmonyOS Sans SC') && face.status === 'loaded'))).toBe(true);
    for (const selector of ['body', '.reference-item p', '#manual-language']) {
        expect(await page.locator(selector).first().evaluate(node => getComputedStyle(node).fontFamily)).toMatch(/^"HarmonyOS Sans SC"/);
    }
    for (const theme of ['light', 'dark']) {
        await page.locator('#manual-theme').selectOption(theme);
        await expect(page.locator('.explanation')).toBeHidden();
        expect(await page.locator('.reference-item h2').first().evaluate(n => getComputedStyle(n).fontSize)).toBe('14px');
        expect(await page.locator('.reference-item p').first().evaluate(n => getComputedStyle(n).fontSize)).toBe('13px');
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        await page.screenshot({ path: `/tmp/simtrade-manual-reference-${width}-${theme}.png`, fullPage: true });
    }
    await page.locator('[data-mode="tutorial"]').click();
    expect(await page.locator('textarea.teaching-code').evaluate(node => getComputedStyle(node).fontFamily)).toContain('Consolas');
    await expect(page.locator('#tutorial-task')).toBeVisible();
    expect(await page.locator('#step-detail h2').evaluate(n => getComputedStyle(n).fontSize)).toBe('16px');
    await page.locator('#locate-task').click();
    await expect(page.locator('#scene .task-target')).toBeInViewport();
    await page.locator('#scene .task-target').click();
    await expect(page.locator('#scene .task-target')).toHaveAttribute('data-control', 'data-close');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.locator('#tutorial-task').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `/tmp/simtrade-manual-tutorial-${width}.png` });
});

test('comparison tutorial points to the next unchecked record and validates the selection', async ({ page }) => {
    await page.goto('/docs/?lang=zh#history/2/tutorial');
    const target = page.locator('#scene .task-target');
    await expect(page.locator('#next-step')).toBeDisabled();
    await expect(target).toHaveAttribute('data-control', 'compare-select');
    await target.check();
    await expect(target).not.toBeChecked();
    await target.check();
    await expect(target).toHaveAttribute('data-control', 'compare');
    await target.click();
    await expect(page.locator('.teaching-chart polyline')).toHaveCount(2);
    await expect(page.locator('#next-step')).toBeEnabled();
    await page.getByRole('checkbox').first().uncheck();
    await expect(page.locator('#next-step')).toBeDisabled();
    await expect(page.locator('#task-checklist .task-complete')).toHaveCount(0);
});

test('editing in explore mode invalidates a previously saved and completed tutorial run', async ({ page }) => {
    await page.goto('/docs/?lang=zh#code/3/tutorial');
    await page.locator('[data-control="save"]').click();
    await page.locator('[data-control="run"]').click();
    await expect(page.locator('#next-step')).toBeEnabled();
    await page.locator('[data-mode="explore"]').click();
    await page.locator('textarea.teaching-code').fill(sample.replace('short_window = 5', 'short_window = 8'));
    await page.locator('[data-mode="tutorial"]').click();
    await expect(page.locator('#next-step')).toBeDisabled();
    await expect(page.locator('#task-checklist .task-complete')).toHaveCount(0);
    await expect(page.locator('#scene .task-target')).toHaveAttribute('data-control', 'save');
});

test('handbook editors use the existing localized backtest.py in every language and chapter', async ({ page }) => {
    for (const lang of ['zh', 'en', 'de']) {
        for (const chapter of ['overview', 'first-backtest', 'code', 'versions', 'live']) {
            await page.goto(`/docs/?lang=${lang}#${chapter}/1/explore`);
            await expect(page.locator('textarea.teaching-code')).toHaveValue(localizeStrategy(sample, lang));
            await expect(page.locator('.teaching-saved')).toHaveText(load(lang).ui.saved);
        }
    }
});

test('localized version diffs and restores preserve user edits and the saved status', async ({ page }) => {
    await page.goto('/docs/?lang=zh#versions/1/explore');
    const edited = sample.replace('short_window = 5', 'short_window = 8') + '\n# Reader note: preserve this custom comment\nlog.info("reader custom message")\n';
    await page.locator('textarea.teaching-code').fill(localizeStrategy(edited, 'zh'));
    await page.getByRole('button', { name: ui.save, exact: true }).click();
    await page.getByRole('button', { name: ui.newVersion, exact: true }).click();
    await page.getByLabel(ui.name, { exact: true }).fill('reader version');
    await page.getByRole('button', { name: ui.confirm, exact: true }).click();
    for (const lang of ['en', 'de', 'zh']) {
        const copy = load(lang).ui;
        await page.locator('#manual-language').selectOption(lang);
        await expect(page.locator('textarea.teaching-code')).toHaveValue(localizeStrategy(edited, lang));
        await expect(page.locator('.teaching-saved')).toHaveText(copy.saved);
        await page.locator('[data-control="version-diff"]').nth(2).click();
        await expect(page.locator('.teaching-diff pre').nth(0)).toHaveText(localizeStrategy(edited, lang));
        await expect(page.locator('.teaching-diff pre').nth(1)).toHaveText(localizeStrategy(edited, lang));
        await page.getByRole('button', { name: copy.cancel, exact: true }).click();
    }
    await page.locator('[data-control="version-restore"]').first().click();
    await page.getByRole('button', { name: ui.confirm, exact: true }).click();
    await expect(page.locator('textarea.teaching-code')).toHaveValue(localizeStrategy(sample, 'zh'));
    await expect(page.locator('.teaching-saved')).toHaveText(ui.saved);
});

for (const width of [1440, 390]) test(`low-code exploration shows its interface and links controls to explanations at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.goto('/docs/?lang=zh#lowcode/1/explore');
    for (const lang of ['zh', 'en', 'de']) {
        await page.locator('#manual-language').selectOption(lang);
        const d = load(lang), c = d.chapters.find(c => c.id === 'lowcode');
        for (const theme of ['light', 'dark']) {
            await page.locator('#manual-theme').selectOption(theme);
            await expect(page.locator('#scene')).toHaveClass(/lowcode-preview/);
            await expect(page.locator('.lowcode-section')).toHaveCount(8);
            await expect(page.locator('#scene [data-region]')).toHaveCount(c.scene.groups.length + 3);
            await expect(page.locator('.scene-status')).toContainText(c.scene.notice);
            await expect(page.locator('#edition-notice')).toBeVisible();
            await expect(page.locator('.lowcode-strategies')).toContainText(c.scene.name);
            for (const [groupIndex, group] of c.scene.groups.entries()) {
                const region = page.locator(`#scene [data-lowcode-group="${groupIndex}"]`);
                for (const section of group.sections) await expect(region).toContainText(section.title);
                await region.locator('.lowcode-field').first().click();
                await expect(page.locator('#step-detail h2')).toHaveText(c.parts[group.step].title);
                await expect(region).toHaveClass(/active/);
                await expect(page.locator('#scene .active')).toHaveCount(1);
                if (width === 390) await expect(region.locator('.lowcode-help')).toHaveText(c.parts[group.step].body);
            }
            await page.getByRole('button', { name: c.scene.import, exact: true }).click();
            await expect(page.locator('#step-detail h2')).toHaveText(c.parts[6].title);
            await page.getByRole('button', { name: c.scene.run, exact: true }).click();
            await expect(page.locator('#step-detail h2')).toHaveText(c.parts[7].title);
            await expect(page.locator('[data-lowcode-run]')).toHaveClass(/task-target/);
            await expect(page.locator('#scene [data-region="7"] .primary')).toHaveCount(0);
            await expect(page.locator('#scene .teaching-chart')).toHaveCount(0);
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        }
    }
    await page.locator('#manual-language').selectOption('zh');
    await expect(page.locator('#chapter-title')).toHaveText(chapters.find(c => c.id === 'lowcode').title);
    await page.locator('.lowcode-workbench').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `/tmp/simtrade-lowcode-explore-${width}.png`, fullPage: true });
    await page.locator('[data-mode="reference"]').click();
    await expect(page.locator('.preview')).toBeHidden();
    await expect(page.locator('#reference-content article')).toHaveCount(8);
    expect(errors).toEqual([]);
});

for (const connection of [
    { name: 'data saver', saveData: true, effectiveType: '4g', downlink: 10 },
    { name: '3G', saveData: false, effectiveType: '3g', downlink: 2 },
    { name: 'low bandwidth', saveData: false, effectiveType: '4g', downlink: .5 }
]) test(`handbook skips optional font downloads on ${connection.name} and remains interactive`, async ({ page }) => {
    await page.addInitScript(connection => Object.defineProperty(navigator, 'connection', { value: connection, configurable: true }), connection);
    const fonts = [];
    page.on('request', request => { if (request.url().endsWith('.ttf')) fonts.push(request.url()); });
    await page.goto('/docs/?lang=zh#data/1/explore');
    await page.getByRole('button', { name: ui.update, exact: true }).click();
    await expect(page.locator('progress')).toHaveAttribute('value', '100');
    await page.locator('#manual-theme').selectOption('dark');
    await page.locator('#manual-language').selectOption('de');
    await expect(page.locator('#chapter-title')).toHaveText(load('de').chapters.find(chapter => chapter.id === 'data').title);
    await expect(page.locator('html')).not.toHaveClass(/fonts-ready/);
    expect(await page.locator('body').evaluate(node => getComputedStyle(node).fontFamily)).not.toContain('HarmonyOS');
    expect(fonts).toEqual([]);
});

test('handbook font download failure retains readable system text and working controls', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: false, effectiveType: '4g', downlink: 10 }, configurable: true }));
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.route('**/fonts/*.ttf', route => route.fulfill({ status: 503, body: '' }));
    const requested = page.waitForRequest('**/fonts/*.ttf');
    await page.goto('/docs/?lang=zh#data/1/explore');
    await requested;
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('html')).not.toHaveClass(/fonts-ready/);
    expect(await page.locator('body').evaluate(node => getComputedStyle(node).fontFamily)).not.toContain('HarmonyOS');
    await page.getByRole('button', { name: ui.update, exact: true }).click();
    await expect(page.locator('progress')).toHaveAttribute('value', '100');
    expect(errors).toEqual([]);
});
