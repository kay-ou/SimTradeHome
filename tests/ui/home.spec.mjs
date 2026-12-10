import zhText from '../fixtures/zh-text.json' with { type: 'json' };
import { test, expect } from '@playwright/test';
import { readFile, readdir } from 'node:fs/promises';
import { localizeStrategy } from '../../demo/src/localize-strategy.mjs';
import strategyStrings from '../../demo/src/strategy-strings.json' with { type: 'json' };

const sample = await readFile(new URL('../../demo/src/sample-strategy.txt', import.meta.url), 'utf8');
const samples = { simple: sample, '5mv': await readFile(new URL('../../demo/src/sample-5mv.txt', import.meta.url), 'utf8'), random: await readFile(new URL('../../demo/src/sample-random.txt', import.meta.url), 'utf8') };

async function openWorkspace(page, touch = false, compact = false, confirmStrategy = true) {
    await page.goto('/');
    await expect(page.locator('h1')).toBeVisible();
    if (touch) await page.locator('.product-preview').tap();
    else await page.locator('.product-preview').click();
    const frame = page.frameLocator('#desk-frame');
    if (!compact && await page.locator('#desk-dialog').getAttribute('data-view') === 'compact') {
        await expect(frame.locator('.mobile-experiment')).toBeVisible();
        await page.locator('#change-desk-view').click();
    }
    await expect(frame.locator(compact ? '.mobile-experiment' : '.guide-step-0')).toBeVisible();
    if (compact && confirmStrategy) await frame.locator('.strategy-continue').click();
    return frame;
}

async function visibleTarget(page, selector) {
    let previous;
    let settled = 0;
    await expect.poll(() => page.locator('#desk-frame').evaluate((iframe, selector) => {
        const viewport = document.querySelector('.desk-viewport');
        const target = iframe.contentDocument.querySelector(selector);
        if (!target) return false;
        const bounds = target.getBoundingClientRect();
        return { position: `${viewport.scrollLeft}:${viewport.scrollTop}`, visible: bounds.left >= viewport.scrollLeft - 1 && bounds.top >= viewport.scrollTop - 1 && bounds.right <= viewport.scrollLeft + viewport.clientWidth + 1 && bounds.bottom <= viewport.scrollTop + viewport.clientHeight + 1 };
    }, selector).then(state => {
        if (!state) return false;
        settled = state.position === previous ? settled + 1 : 0;
        previous = state.position;
        return state.visible && settled >= 2;
    })).toBe(true);
}

async function replaceSource(page, frame, source) {
    await frame.locator('.monaco-editor').click();
    await page.keyboard.press('Control+a');
    await page.keyboard.insertText(source);
}

async function visibleGuideControls(page) {
    for (const id of ['finish-desk-input', 'skip-desk-guide', 'restart-desk-guide']) {
        const button = page.locator(`#${id}`);
        await expect(button).toBeVisible();
        const bounds = await button.boundingBox();
        const viewport = page.viewportSize();
        expect(bounds.height).toBeGreaterThanOrEqual(44);
        expect(bounds.x).toBeGreaterThanOrEqual(0);
        expect(bounds.y).toBeGreaterThanOrEqual(0);
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width);
        expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height);
    }
}

async function saveAndRun(frame) {
    await expect(frame.locator('.guide-step-1')).toBeVisible();
    await frame.locator('.demo-save').click();
    await expect(frame.locator('.guide-step-2')).toBeVisible();
    await frame.locator('.demo-run').click();
    await expect(frame.locator('.guide-step-3')).toBeVisible();
    await expect(frame.locator('.result-comparison')).toBeVisible();
}

test.beforeEach(async ({ page }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
    page.errors = errors;
});
test.afterEach(async ({ page }) => { expect(page.errors).toEqual([]); });

test.describe('desktop', () => {
    test.use({ viewport: { width: 1440, height: 1000 }, locale: 'en-US' });

    test('invalid parameters explain the problem; runs compare with example and previous run', async ({ page }) => {
        const frame = await openWorkspace(page);
        await expect(frame.locator('.parameter-help')).toContainText('not executed');
        await replaceSource(page, frame, sample.replace('short_window = 5', 'short_window = 61'));
        await expect(frame.locator('.parameter-errors')).toContainText('short_window');
        await expect(frame.locator('.demo-save')).toBeDisabled();
        await expect(frame.locator('.demo-version')).toBeDisabled();
        await expect(frame.locator('.demo-run')).toBeDisabled();
        await replaceSource(page, frame, sample.replace('short_window = 5', 'short_window = 10'));
        await expect(frame.locator('.parameter-errors')).toHaveCount(0);
        await saveAndRun(frame);
        const firstCells = await frame.locator('.result-comparison tbody tr').first().locator('td').allTextContents();
        const [reference, current, delta] = firstCells.map(parseFloat);
        expect(reference).not.toBe(current);
        expect(Math.abs(current - reference - delta)).toBeLessThan(0.02);
        await expect(frame.locator('.result-comparison')).toContainText('Example');
        await replaceSource(page, frame, sample.replace('short_window = 5', 'short_window = 12'));
        // A new edit after the first run can be saved and run independently of the completed tour.
        await frame.locator('.demo-save').click();
        await frame.locator('.demo-run').click();
        await expect(frame.locator('.result-comparison')).toContainText('Previous');
        const secondCells = await frame.locator('.result-comparison tbody tr').first().locator('td').allTextContents();
        expect(parseFloat(secondCells[0])).toBe(current);
    });

    test('skip and replay preserve the strategy and restart the guide', async ({ page }) => {
        const frame = await openWorkspace(page);
        await visibleGuideControls(page);
        await page.locator('#skip-desk-guide').click();
        await expect(frame.locator('.guide-frame')).toHaveCount(0);
        await expect(page.locator('.desk-mobile-hint')).toContainText('Explore');
        await page.locator('#restart-desk-guide').click();
        await expect(frame.locator('.guide-step-0')).toBeVisible();
        await expect(frame.locator('.strategy-item.selected')).toHaveAttribute('data-strategy', 'simple');
        const line = frame.locator('.view-line').filter({ hasText: 'context.short_window' });
        await line.getByText('5', { exact: true }).click();
        await page.keyboard.press('Home');
        await page.keyboard.press('Shift+End');
        await page.keyboard.insertText('context.short_window = 10');
        await expect(page.locator('#finish-desk-input')).toBeEnabled();
        await page.screenshot({ path: '/tmp/guide-controls-desktop.png' });
        await page.locator('#finish-desk-input').click();
        await expect(page.locator('#finish-desk-input')).toBeDisabled();
        await expect(frame.locator('.guide-step-1')).toBeVisible();
    });

    test('editor guide retains its full height after scrolling away and back', async ({ page }) => {
        const frame = await openWorkspace(page);
        const guide = frame.locator('.guide-step-0');
        const initial = await guide.boundingBox();
        await frame.locator('.monaco-editor').click();
        for (let cycle = 0; cycle < 3; cycle++) {
            await page.keyboard.press('Control+End');
            await expect(guide).toHaveCount(0);
            await page.keyboard.press('Control+Home');
            await expect(guide).toBeVisible();
            // Monaco recycles absolutely positioned decorations without preserving DOM order.
            await frame.locator('.guide-parameter-line').evaluateAll(nodes => nodes[0].parentElement.parentNode.append(nodes[0].parentElement));
            await expect.poll(async () => {
                const bounds = await guide.boundingBox();
                const lines = await frame.locator('.guide-parameter-line').evaluateAll(nodes => nodes.map(node => {
                    const bounds = node.getBoundingClientRect();
                    return { top: bounds.top, bottom: bounds.bottom };
                }));
                const iframe = await page.locator('#desk-frame').boundingBox();
                return bounds && Math.abs(bounds.height - initial.height) < 1 && bounds.y <= iframe.y + Math.min(...lines.map(line => line.top)) && bounds.y + bounds.height >= iframe.y + Math.max(...lines.map(line => line.bottom));
            }).toBe(true);
        }
        await page.screenshot({ path: '/tmp/simtrade-editor-guide-scroll-desktop.png' });
    });

    test('first switch from desktop to simple experiment starts at strategy selection', async ({ page }) => {
        const frame = await openWorkspace(page);
        await expect(frame.locator('.multi-panel')).toHaveCount(0);
        await expect(frame.getByText('Multi-strategy', { exact: true })).toHaveCount(0);
        await page.locator('#change-desk-view').click();
        await expect(frame.locator('.strategy-choices')).toBeVisible();
        await expect(frame.locator('.experiment-tabs button').first()).toHaveAttribute('aria-current', 'step');
        await expect(frame.locator('.mobile-parameters')).toBeHidden();
        await expect(frame.locator('.experiment-tabs button').nth(1)).toBeDisabled();
        await page.locator('#desk-language-selector').selectOption('zh');
        await expect(frame.locator('.strategy-heading')).toHaveText(zhText.chooseStrategy);
        await expect(frame.locator('.mobile-parameters')).toBeHidden();
        await frame.locator('.strategy-continue').click();
        await expect(frame.locator('.mobile-parameters')).toBeVisible();
        await page.locator('#change-desk-view').click();
        await expect(frame.locator('.monaco-editor')).toBeVisible();
        await expect(frame.locator('.multi-panel')).toHaveCount(0);
        await page.screenshot({ path: '/tmp/simtrade-workspace-without-combination.png' });
        await page.locator('#change-desk-view').click();
        await expect(frame.locator('.strategy-choices')).toBeVisible();
        await frame.locator('.strategy-continue').click();
        await expect(frame.locator('.mobile-parameters')).toBeVisible();
    });

    test('desktop switching and creating strategies protect unsaved code and invalid edits', async ({ page }) => {
        const frame = await openWorkspace(page);
        await replaceSource(page, frame, sample.replace('short_window = 5', 'short_window = 11'));
        await frame.locator('.strategy-item[data-strategy="5mv"]').click();
        await frame.getByRole('button', { name: 'Save and switch', exact: true }).click();
        await expect(frame.locator('.strategy-item.selected')).toHaveAttribute('data-strategy', '5mv');
        await frame.locator('.strategy-item[data-strategy="simple"]').click();
        await expect(frame.locator('.view-line').filter({ hasText: 'context.short_window' })).toContainText('11');
        await replaceSource(page, frame, sample.replace('short_window = 5', 'short_window = 61'));
        await frame.locator('.strategy-item[data-strategy="5mv"]').click();
        await expect(frame.getByRole('button', { name: 'Save and switch', exact: true })).toBeDisabled();
        await frame.getByRole('button', { name: 'Cancel switch', exact: true }).click();
        await expect(frame.locator('.unsaved-dialog')).toBeHidden();
        await expect(frame.locator('.parameter-errors')).toContainText('short_window');
        await frame.locator('.strategy-panel .pane-heading button').click();
        await frame.locator('.strategy-panel input').fill('my-draft');
        await frame.locator('.strategy-panel input').press('Enter');
        await expect(frame.locator('.unsaved-dialog')).toBeVisible();
        await frame.getByRole('button', { name: 'Discard and switch', exact: true }).click();
        await expect(frame.locator('.strategy-item.selected')).toHaveText('my-draft');
        await expect(frame.locator('.parameter-errors')).toHaveCount(0);
    });
});

test.describe('strategy localization', () => {
    test.use({ viewport: { width: 1440, height: 1000 }, locale: 'zh-CN' });

    test('built-in names, settings and logs follow language in both experiment views', async ({ page }) => {
        const frame = await openWorkspace(page);
        await expect(frame.locator('.strategy-item')).toHaveText([zhText.dualStrategy, zhText.priceStrategy, zhText.halfStrategy]);
        await expect(frame.locator('.terminal-panel')).toContainText(zhText.terminal);
        await replaceSource(page, frame, sample.replace('short_window = 5', 'short_window = 31'));
        await expect(frame.locator('.parameter-errors')).toContainText(zhText.parameterOrder);
        await replaceSource(page, frame, sample.replace('short_window = 5', 'short_window = 10'));
        await saveAndRun(frame);
        await expect(frame.locator('.log-lines')).toContainText(zhText.completedLog);
        await page.locator('#skip-desk-guide').click();
        await expect(frame.locator('.guide-frame')).toHaveCount(0);
        await frame.locator('.snapshot-current > summary').click();
        await expect(frame.locator('.snapshot-current .settings-snapshot')).toBeVisible();
        await expect(frame.locator('.snapshot-current')).toContainText(zhText.shortPeriod10);
        await expect(frame.locator('.snapshot-current')).toContainText(zhText.benchmark);
        await expect(frame.locator('.snapshot-current')).toContainText(zhText.frequency);
        await page.screenshot({ path: '/tmp/simtrade-strategy-localized-desktop.png' });
        await page.locator('#desk-language-selector').selectOption('en');
        await expect(frame.locator('.strategy-item')).toHaveText(['Dual moving averages', 'Price versus MA', 'Half-allocation MA']);
        await expect(frame.locator('.log-lines')).toContainText('[Info] Dual moving averages · 100%');
        await expect(frame.locator('.snapshot-current')).toContainText('Short MA period: 10');
        await page.locator('#change-desk-view').click();
        await expect(frame.locator('.strategy-choice strong')).toHaveText(['Dual moving averages', 'Price versus MA', 'Half-allocation MA']);
        await page.locator('#desk-language-selector').selectOption('zh');
        await expect(frame.locator('.strategy-choice strong')).toHaveText([zhText.dualStrategy, zhText.priceStrategy, zhText.halfStrategy]);
        await frame.locator('.strategy-continue').click();
        await expect(frame.locator('input[name="short_window"]')).toHaveValue('10');
        await expect(frame.locator('.experiment-code')).toContainText('context.short_window = 10');
        await expect(frame.locator('.selected-strategy').first()).toHaveText(zhText.selectedStrategy);
        await frame.getByRole('button', { name: zhText.resultsStep, exact: true }).click();
        await frame.locator('.snapshot-current > summary').click();
        await expect(frame.locator('.snapshot-current .settings-snapshot')).toBeVisible();
        await expect(frame.locator('.snapshot-current')).toContainText(zhText.shortPeriod10);
        await page.setViewportSize({ width: 390, height: 844 });
        await page.screenshot({ path: '/tmp/simtrade-strategy-localized-mobile.png' });
    });

    test('all template logs follow language, including restored Chinese drafts', async ({ page }) => {
        await page.addInitScript(sources => localStorage.setItem('simtrade.demo.draft.v1', JSON.stringify({ version: 1, selected: 'simple', sources, source: sources.simple.replace('short_window = 5', 'short_window = 10'), start: '2023-01-01', end: '2025-12-31', capital: 100000, frequency: '1d', benchmark: '000300.SS', broker: 'auto' })), Object.fromEntries(Object.entries(samples).map(([name, code]) => [name, localizeStrategy(code, 'zh')])));
        await page.goto('/');
        await page.locator('.product-preview').click();
        const frame = page.frameLocator('#desk-frame');
        if (await page.locator('#desk-dialog').getAttribute('data-view') === 'compact') await page.locator('#change-desk-view').click();
        await expect(frame.locator('.monaco-editor')).toBeVisible();
        await page.locator('#desk-language-selector').selectOption('en');
        await frame.locator('.monaco-editor').click();
        await page.keyboard.press('Control+End');
        await expect(frame.locator('.view-line').filter({ hasText: 'End-of-day assets:' })).toBeVisible();
        await page.screenshot({ path: '/tmp/simtrade-log-code-desktop.png' });
        await page.locator('#change-desk-view').click();
        await frame.locator('.strategy-continue').click();
        await expect(frame.locator('input[name="short_window"]')).toHaveValue('10');
        const code = frame.locator('.experiment-code');
        for (const strategy of ['simple', '5mv', 'random']) {
            if (strategy !== 'simple') {
                await frame.locator('.experiment-tabs button').first().click();
                await frame.locator(`.strategy-choice[data-strategy="${strategy}"]`).click();
                await frame.locator('.strategy-continue').click();
            }
            const message = strategy === 'simple' ? 'Short moving average: %d days' : 'Buy failed {} (order not filled)';
            for (const language of ['en', 'de', 'zh', 'en']) {
                await page.locator('#desk-language-selector').selectOption(language);
                await expect(code).toContainText(language === 'en' ? message : strategyStrings[message][language]);
                if (language !== 'zh') expect(await code.textContent()).not.toMatch(/\p{Script=Han}/u);
            }
            if (strategy === 'simple') {
                await expect(code).toContainText('context.short_window = 10');
                await frame.locator('.demo-save').click();
            }
        }
    });
});

test.describe('slow network loading', () => {
    test.use({ viewport: { width: 1440, height: 1000 }, locale: 'en-US' });

    test('fast desktop connections still open the full workspace with its stylesheet', async ({ page }) => {
        await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: false, effectiveType: '4g', downlink: 10 }, configurable: true }));
        await page.goto('/');
        await page.locator('.product-preview').click();
        await expect(page.locator('#desk-dialog')).toHaveAttribute('data-view', 'full');
        const frame = page.frameLocator('#desk-frame');
        await expect(frame.locator('.monaco-editor')).toBeVisible();
        await expect(frame.locator('#desktop-style')).toHaveAttribute('href', /app\.css\?v=[a-f0-9]+/);
        await expect(page.locator('#desk-loading')).toBeHidden();
    });

    test('slow desktop connections open a working simple experiment and defer desktop styles', async ({ page }) => {
        test.setTimeout(45000);
        await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true, effectiveType: '3g', downlink: .5 }, configurable: true }));
        const client = await page.context().newCDPSession(page);
        await client.send('Network.enable');
        await client.send('Network.setCacheDisabled', { cacheDisabled: true });
        await client.send('Network.emulateNetworkConditions', { offline: false, latency: 200, downloadThroughput: 64 * 1024, uploadThroughput: 32 * 1024, connectionType: 'cellular3g' });
        const requests = [];
        page.on('request', request => requests.push(new URL(request.url()).pathname));
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        await page.locator('.product-preview').click();
        const frame = page.frameLocator('#desk-frame');
        await expect(frame.locator('.strategy-choices')).toBeVisible({ timeout: 15000 });
        expect(requests.some(path => path.endsWith('/app.css') || /codicon|\.ttf$/.test(path))).toBe(false);
        const resources = await frame.locator('.mobile-experiment').evaluate(() => performance.getEntriesByType('resource').filter(entry => /\.(?:css|js)$/.test(new URL(entry.name).pathname)).map(entry => ({ bytes: entry.decodedBodySize, start: entry.startTime })));
        expect(resources.reduce((sum, entry) => sum + entry.bytes, 0)).toBeLessThan(330000);
        await frame.locator('.strategy-continue').click();
        await frame.locator('input[name="short_window"]').fill('10');
        await page.locator('#finish-desk-input').click();
        await frame.locator('.demo-save').click();
        await frame.locator('.demo-run').click();
        await expect(frame.locator('.result-comparison')).toBeVisible();
        await page.screenshot({ path: '/tmp/simtrade-slow-network-experiment.png' });
        await client.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
        let release;
        const gate = new Promise(resolve => { release = resolve; });
        await page.route('**/assets/app.css?*', async route => { await gate; await route.continue(); });
        try {
            await page.locator('#change-desk-view').click();
            await expect.poll(() => requests.some(path => path.endsWith('/app.css'))).toBe(true);
            await expect(page.locator('#desk-loading')).toBeVisible();
            await expect(frame.locator('.app-desktop')).toHaveCount(0);
            release();
            await expect(frame.locator('.monaco-editor')).toBeVisible();
            await expect(page.locator('#desk-loading')).toBeHidden();
            await expect(frame.locator('.result-comparison')).toBeVisible();
        } finally { release(); }
    });
});

test.describe('mobile focus regression', () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'zh-CN' });

    test('touch focus keeps the viewport and editing waits for Done editing', async ({ page }) => {
        const frame = await openWorkspace(page, true);
        await visibleTarget(page, '.guide-frame');
        await visibleTarget(page, '.guide-copy');
        const before = await page.locator('.desk-viewport').evaluate(element => element.scrollLeft);
        const line = frame.locator('.view-line').filter({ hasText: 'context.short_window' });
        await line.getByText('5', { exact: true }).tap();
        await page.waitForTimeout(300);
        expect(await page.locator('.desk-viewport').evaluate(element => element.scrollLeft)).toBe(before);
        await page.keyboard.press('Home');
        await page.keyboard.press('Shift+End');
        await page.keyboard.insertText('context.short_window = 10');
        const editingPosition = await page.locator('.desk-viewport').evaluate(element => element.scrollLeft);
        await page.waitForTimeout(900);
        await expect(frame.locator('.app-desktop')).toHaveAttribute('data-step', '0');
        expect(await page.locator('.desk-viewport').evaluate(element => element.scrollLeft)).toBe(editingPosition);
        await expect(page.locator('#finish-desk-input')).toBeEnabled();
        await visibleGuideControls(page);
        await page.screenshot({ path: '/tmp/guide-controls-mobile.png' });
        // Simulate the smaller viewport available when the software keyboard opens.
        await page.setViewportSize({ width: 390, height: 420 });
        await visibleGuideControls(page);
        await expect.poll(() => line.getByText('10', { exact: true }).evaluate(element => {
            const bounds = element.getBoundingClientRect();
            const viewport = parent.document.querySelector('.desk-viewport');
            return bounds.top >= viewport.scrollTop - 1 && bounds.bottom <= viewport.scrollTop + viewport.clientHeight + 1;
        })).toBe(true);
        await expect(frame.locator('.app-desktop')).toHaveAttribute('data-step', '0');
        await page.setViewportSize({ width: 390, height: 844 });
        await page.locator('#finish-desk-input').tap();
        await expect(frame.locator('.guide-step-1')).toBeVisible();
        await visibleTarget(page, '.demo-save');
    });


    test('first editor highlight does not take the view back while typing or when fonts finish', async ({ page }) => {
        await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: false, effectiveType: '4g', downlink: 10 }, configurable: true }));
        let release;
        const fontGate = new Promise(resolve => { release = resolve; });
        await page.route('**/fonts/*.ttf', async route => { await fontGate; await route.continue(); });
        try {
            const frame = await openWorkspace(page, true);
            await visibleGuideControls(page);
            await visibleTarget(page, '.guide-frame');
            await visibleTarget(page, '.guide-copy');
            const line = frame.locator('.view-line').filter({ hasText: 'context.short_window' });
            await line.getByText('5', { exact: true }).tap();
            await page.keyboard.press('Control+Home');
            await page.keyboard.insertText('# note\n');
            await expect.poll(() => frame.locator('.view-line').filter({ hasText: '# note' }).evaluate(element => {
                const note = element.getBoundingClientRect();
                const editor = document.querySelector('.python-editor').getBoundingClientRect();
                return note.top >= editor.top - 1 && note.bottom <= editor.bottom + 1;
            })).toBe(true);
            // Include the drag events: changing scrollLeft alone does not represent manual panning.
            await page.locator('#desk-frame').evaluate(iframe => {
                const document = iframe.contentDocument;
                document.dispatchEvent(new PointerEvent('pointerdown', { clientX: 50, clientY: 300 }));
                document.dispatchEvent(new PointerEvent('pointermove', { clientX: 266, clientY: 300 }));
                parent.document.querySelector('.desk-viewport').scrollLeft = 0;
                document.dispatchEvent(new PointerEvent('pointerup', { clientX: 266, clientY: 300 }));
            });
            await page.locator('.desk-mobile-hint').evaluate(element => { element.style.paddingBottom = '35px'; });
            release();
            await expect(page.locator('html')).toHaveClass(/fonts-ready/);
            await page.waitForTimeout(700);
            await expect.poll(() => frame.locator('.view-line').filter({ hasText: '# note' }).evaluate(element => {
                const note = element.getBoundingClientRect();
                const editor = document.querySelector('.python-editor').getBoundingClientRect();
                return note.top >= editor.top - 1 && note.bottom <= editor.bottom + 1;
            })).toBe(true);
            expect(await page.locator('.desk-viewport').evaluate(element => element.scrollLeft)).toBe(0);
            await page.locator('#restart-desk-guide').click();
            await visibleTarget(page, '.guide-frame');
            await visibleTarget(page, '.guide-copy');
        } finally { release(); }
    });
});

for (const profile of [
    { name: 'narrow phone', viewport: { width: 320, height: 740 }, locale: 'en-US' },
    { name: 'landscape phone', viewport: { width: 844, height: 390 }, locale: 'de-DE' }
]) {
    test.describe(profile.name, () => {
        test.use({ viewport: profile.viewport, locale: profile.locale, isMobile: true, hasTouch: true });
        test('four steps locate targets; mobile controls skip and replay without losing results', async ({ page }) => {
            const frame = await openWorkspace(page, true);
            await visibleGuideControls(page);
            await visibleTarget(page, '.guide-frame');
            await visibleTarget(page, '.guide-copy');
            const line = frame.locator('.view-line').filter({ hasText: 'context.short_window' });
            await line.getByText('5', { exact: true }).tap();
            await page.keyboard.press('Home');
            await page.keyboard.press('Shift+End');
            await page.keyboard.insertText('context.short_window = 10');
            await page.waitForTimeout(800);
            await expect(frame.locator('.app-desktop')).toHaveAttribute('data-step', '0');
            await page.locator('#finish-desk-input').tap();
            await expect(frame.locator('.guide-step-1')).toBeVisible();
            await visibleTarget(page, '.demo-save');
            await visibleTarget(page, '.guide-copy');
            await frame.locator('.demo-save').click();
            await expect(frame.locator('.guide-step-2')).toBeVisible();
            await visibleTarget(page, '.demo-run');
            await frame.locator('.demo-run').click();
            await expect(frame.locator('.guide-step-3')).toBeVisible();
            await visibleTarget(page, '.guide-frame');
            await visibleTarget(page, '.result-guide-message');
            await expect(frame.locator('.result-comparison')).toBeVisible();
            await page.locator('#skip-desk-guide').click();
            await expect(frame.locator('.guide-frame')).toHaveCount(0);
            await expect(frame.locator('.result-comparison')).toBeVisible();
            await page.locator('#restart-desk-guide').click();
            await expect(frame.locator('.guide-step-0')).toBeVisible();
            await visibleTarget(page, '.guide-frame');
            await expect(frame.locator('.result-comparison')).toBeVisible();
        });
    });
}

test('published artifact uses hashed entry and versioned workspace assets', async () => {
    const html = await readFile('_site/index.html', 'utf8');
    expect(html).toMatch(/src="js\/main-[^"]+\.js"/);
    expect(html).toMatch(/data-src="demo\/desk\.html\?v=[a-f0-9]+"/);
    const desk = await readFile('_site/demo/desk.html', 'utf8');
    expect(desk).toMatch(/src="assets\/app\.js\?v=[a-f0-9]+"/);
    expect(desk).toMatch(/href="style\.css\?v=[a-f0-9]+"/);
    expect((await readFile('_site/CNAME', 'utf8')).trim()).toBe((await readFile('CNAME', 'utf8')).trim());
});

test.describe('simple phone experiment', () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'zh-CN' });

    test('strategy explanations precede parameters and selection controls the simulation', async ({ page }) => {
        const frame = await openWorkspace(page, true, true, false);
        await expect(frame.getByRole('button', { name: zhText.parametersStep, exact: true })).toBeDisabled();
        await expect(frame.locator('.mobile-parameters')).toBeHidden();
        await expect(page.locator('.desk-mobile-hint')).toContainText(zhText.chooseHint);
        const description = frame.locator('.strategy-description');
        await expect(description).toContainText(zhText.dualRule);
        await frame.locator('.strategy-choice[data-strategy="5mv"]').tap();
        await expect(description).toContainText(zhText.priceRule);
        await expect(description).toContainText(zhText.maPeriod);
        await frame.locator('.strategy-continue').tap();
        await expect(frame.locator('input[name="ma_period"]')).toHaveValue('5');
        await expect(frame.locator('input[name="short_window"]')).toHaveCount(0);
        await frame.getByRole('button', { name: zhText.strategyStep, exact: true }).tap();
        await frame.locator('.strategy-choice[data-strategy="random"]').tap();
        await expect(description).toContainText('50%');
        await expect(description).toContainText(zhText.halfNote);
        await expect(frame.getByRole('button', { name: zhText.runStep, exact: true })).toBeDisabled();
        await page.screenshot({ path: '/tmp/simtrade-strategy-choice.png' });
        await frame.locator('.strategy-continue').tap();
        const period = frame.locator('input[name="ma_period"]');
        await period.tap();
        await period.fill('7');
        await page.locator('#finish-desk-input').tap();
        await frame.getByRole('button', { name: zhText.strategyStep, exact: true }).tap();
        await frame.locator('.strategy-choice[data-strategy="random"]').tap();
        await frame.locator('.strategy-continue').tap();
        await expect(period).toHaveValue('7');
        await frame.locator('.demo-save').tap();
        await frame.locator('.demo-run').tap();
        await expect(frame.locator('.result-panel')).toContainText(zhText.halfStrategy);
        await expect(frame.locator('.result-comparison')).toBeVisible();
        await page.locator('#restart-desk-guide').click();
        await expect(description).toContainText(zhText.halfStrategy);
        await frame.locator('.strategy-continue').tap();
        await expect(period).toHaveValue('7');
    });

    test('legacy drafts, reopen and view switches always start at strategy without losing work', async ({ page }) => {
        await page.addInitScript(code => {
            localStorage.setItem('simtrade.demo.draft.v1', JSON.stringify({ version: 1, selected: 'simple', sources: { simple: code }, source: code.replace('short_window = 5', 'short_window = 12'), strategyReady: true, start: '2023-01-01', end: '2025-12-31', capital: 250000, frequency: '1d', benchmark: '000300.SS', broker: 'auto' }));
        }, sample);
        const frame = await openWorkspace(page, true, true, false);
        await expect(frame.locator('.strategy-choices')).toBeVisible();
        await expect(frame.locator('.mobile-parameters')).toBeHidden();
        await expect(frame.locator('.experiment-tabs button').first()).toHaveAttribute('aria-current', 'step');
        await frame.locator('.strategy-continue').tap();
        const input = frame.locator('input[name="short_window"]');
        await expect(input).toHaveValue('12');
        await input.tap(); await input.fill('14');
        await page.locator('#finish-desk-input').tap();
        await frame.locator('.demo-save').tap();
        await frame.locator('.demo-run').tap();
        await expect(frame.locator('.result-comparison')).toBeVisible();
        const balance = await frame.locator('.result-rating > strong').textContent();
        await page.locator('#close-desk').tap();
        await expect(page.locator('#desk-dialog')).toBeHidden();
        await page.locator('.product-preview').tap();
        await expect(frame.locator('.strategy-choices')).toBeVisible();
        await expect(frame.locator('.mobile-parameters')).toBeHidden();
        await frame.locator('.strategy-continue').tap();
        await expect(input).toHaveValue('14');
        await frame.getByRole('button', { name: zhText.resultsStep, exact: true }).tap();
        await expect(frame.locator('.result-rating > strong')).toHaveText(balance);
        await page.locator('#change-desk-view').click();
        await expect(frame.locator('.monaco-editor')).toBeVisible();
        await page.locator('#change-desk-view').click();
        await expect(frame.locator('.strategy-choices')).toBeVisible();
        await frame.locator('.strategy-continue').tap();
        await expect(input).toHaveValue('14');
        await page.locator('#desk-language-selector').selectOption('en');
        await expect(frame.locator('.mobile-parameters')).toBeVisible();
        await expect(input).toHaveValue('14');
    });

    test('native parameters save and run; views share state and results load details on demand', async ({ page }) => {
        const frame = await openWorkspace(page, true, true);
        await visibleGuideControls(page);
        await expect(frame.locator('.monaco-editor')).toHaveCount(0);
        await expect(frame.locator('.result-chart')).toHaveCount(0);
        const input = frame.locator('input[name="short_window"]');
        await input.tap();
        await input.fill('10');
        await page.waitForTimeout(800);
        await expect(frame.locator('.mobile-experiment')).toHaveAttribute('data-step', '0');
        expect(await page.locator('.desk-viewport').evaluate(element => element.scrollLeft)).toBe(0);
        await page.setViewportSize({ width: 390, height: 420 });
        await visibleGuideControls(page);
        await page.setViewportSize({ width: 390, height: 844 });
        await page.locator('#finish-desk-input').tap();
        await expect(frame.locator('.mobile-experiment')).toHaveAttribute('data-step', '1');
        await frame.locator('.demo-save').tap();
        await expect(frame.locator('.demo-run')).toBeVisible();
        await frame.locator('input[type="number"]').filter({ visible: true }).fill('');
        await frame.locator('.demo-run').tap();
        await expect(frame.locator('[role="alert"]')).toContainText(zhText.capital);
        await frame.locator('input[type="number"]').filter({ visible: true }).fill('100000');
        await frame.locator('.demo-run').tap();
        await expect(frame.locator('.result-comparison')).toBeVisible();
        await expect(frame.locator('.result-next')).toBeVisible();
        await expect(frame.locator('.summary-metrics:visible > div')).toHaveCount(3);
        await page.screenshot({ path: '/tmp/simtrade-simple-results.png' });
        await expect(frame.locator('.result-chart')).toHaveCount(0);
        await frame.getByText(zhText.moreMetrics, { exact: true }).tap();
        await expect(frame.locator('.summary-metrics:visible > div')).toHaveCount(16);
        expect(await frame.locator('.result-panel').evaluate(panel => {
            const reference = getComputedStyle(panel.querySelector('.result-rating > strong'));
            return [...panel.querySelectorAll('.summary-metrics dd')].every(value => { const style = getComputedStyle(value); return style.fontSize === reference.fontSize && style.fontWeight === reference.fontWeight; });
        })).toBe(true);
        await frame.getByText(zhText.showCharts, { exact: true }).tap();
        await expect(frame.locator('.result-chart')).toHaveCount(3);
        await page.screenshot({ path: '/tmp/simtrade-simple-charts.png' });
        await frame.getByText(zhText.editAgain, { exact: true }).tap();
        await expect(input).toHaveValue('10');
        await page.locator('#change-desk-view').click();
        await expect(frame.locator('.monaco-editor')).toBeVisible();
        await expect(frame.locator('.view-line').filter({ hasText: 'context.short_window' })).toContainText('10');
        await page.locator('#change-desk-view').click();
        await expect(frame.locator('.strategy-choices')).toBeVisible();
        await frame.locator('.strategy-continue').click();
        await expect(input).toHaveValue('10');
        await page.locator('#skip-desk-guide').click();
        await expect(frame.locator('.mobile-guide-target')).toHaveCount(0);
        await page.locator('#restart-desk-guide').click();
        await expect(frame.locator('.strategy-choices')).toHaveClass(/mobile-guide-target/);
        await frame.locator('.strategy-continue').click();
        await expect(frame.locator('.mobile-parameters')).toHaveClass(/mobile-guide-target/);
        await page.screenshot({ path: '/tmp/simtrade-simple-parameters.png' });
    });

    test('weak connections keep system fonts and loading failures offer a working retry', async ({ page }) => {
        await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true, effectiveType: '3g' }, configurable: true }));
        const fonts = [];
        page.on('request', request => { if (request.url().endsWith('.ttf')) fonts.push(request.url()); });
        await page.clock.install();
        await page.route('**/demo/desk.html?*', route => route.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>Loading…</body></html>' }));
        await page.goto('/');
        await page.locator('.product-preview').tap();
        await page.clock.fastForward(21000);
        await expect(page.locator('#retry-desk')).toBeVisible();
        await page.unroute('**/demo/desk.html?*');
        await page.locator('#retry-desk').click();
        await expect(page.frameLocator('#desk-frame').locator('.mobile-experiment')).toBeVisible();
        await expect(page.locator('#retry-desk')).toBeHidden();
        expect(fonts).toEqual([]);
        await expect(page.locator('html')).not.toHaveClass(/fonts-ready/);
    });
});

test.describe('narrow simple phone experiment', () => {
    test.use({ viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true, locale: 'en-US' });
    test('parameter inputs and navigation fit without horizontal panning', async ({ page }) => {
        const frame = await openWorkspace(page, true, true);
        await visibleGuideControls(page);
        const input = frame.locator('input[name="short_window"]');
        await input.tap();
        await input.fill('30');
        await expect(frame.locator('.parameter-errors')).toContainText('cannot exceed');
        await expect(frame.locator('.demo-save')).toBeDisabled();
        await input.fill('10');
        await page.locator('#finish-desk-input').tap();
        await frame.locator('.demo-save').tap();
        await frame.locator('.demo-run').tap();
        await expect(frame.locator('.result-comparison')).toBeVisible();
        expect(await page.locator('.desk-viewport').evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    });
});

test.describe('drafts, snapshots and lightweight loading', () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'zh-CN' });

    test('switching protects edits and a refresh restores the draft and settings', async ({ page }) => {
        let frame = await openWorkspace(page, true, true);
        const period = frame.locator('input[name="short_window"]');
        await period.tap();
        await period.fill('10');
        await page.locator('#finish-desk-input').tap();
        await frame.getByRole('button', { name: zhText.strategyStep, exact: true }).tap();
        await frame.locator('.strategy-choice[data-strategy="5mv"]').tap();
        await expect(frame.locator('.unsaved-dialog')).toBeVisible();
        await frame.getByRole('button', { name: zhText.cancelSwitch, exact: true }).tap();
        await frame.locator('.strategy-continue').tap();
        await expect(period).toHaveValue('10');
        await frame.getByRole('button', { name: zhText.strategyStep, exact: true }).tap();
        await frame.locator('.strategy-choice[data-strategy="5mv"]').tap();
        await frame.getByRole('button', { name: zhText.saveAndSwitch, exact: true }).tap();
        await expect(frame.locator('.strategy-description')).toContainText(zhText.priceStrategy);
        await frame.locator('.strategy-choice[data-strategy="simple"]').tap();
        await frame.locator('.strategy-continue').tap();
        await expect(period).toHaveValue('10');
        await period.tap();
        await period.fill('12');
        await page.locator('#finish-desk-input').tap();
        await frame.getByRole('button', { name: zhText.runStep, exact: true }).tap();
        await frame.locator('input[type="number"]').filter({ visible: true }).fill('250000');
        await page.reload();
        await page.locator('.product-preview').tap();
        frame = page.frameLocator('#desk-frame');
        await expect(frame.locator('.strategy-choices')).toBeVisible();
        await expect(frame.locator('.mobile-parameters')).toBeHidden();
        await frame.locator('.strategy-continue').tap();
        await expect(frame.locator('input[name="short_window"]')).toHaveValue('12');
        await expect(frame.getByText(zhText.draftRestored, { exact: true })).toBeVisible();
        await frame.getByRole('button', { name: zhText.runStep, exact: true }).tap();
        await expect(frame.locator('input[type="number"]').filter({ visible: true })).toHaveValue('250000');
        await expect(frame.locator('.demo-run')).toBeDisabled();
        await frame.getByRole('button', { name: zhText.strategyStep, exact: true }).tap();
        await frame.locator('.strategy-choice[data-strategy="5mv"]').tap();
        await frame.getByRole('button', { name: zhText.discardAndSwitch, exact: true }).tap();
        await frame.locator('.strategy-choice[data-strategy="simple"]').tap();
        await frame.locator('.strategy-continue').tap();
        await expect(frame.locator('input[name="short_window"]')).toHaveValue('10');
    });

    test('results, history and CSV use the frozen settings of the selected run', async ({ page }) => {
        const frame = await openWorkspace(page, true, true);
        const period = frame.locator('input[name="short_window"]');
        await period.tap(); await period.fill('10');
        await page.locator('#finish-desk-input').tap();
        await frame.locator('.demo-save').tap();
        await expect(frame.locator('.demo-run')).toBeVisible();
        await frame.locator('input[type="number"]').filter({ visible: true }).fill('250000');
        await frame.locator('.demo-run').tap();
        await expect(frame.locator('.result-comparison')).toBeVisible();
        await frame.locator('.snapshot-current > summary').tap();
        await expect(frame.locator('.snapshot-current')).toContainText(zhText.shortPeriod10);
        await expect(frame.locator('.snapshot-current')).toContainText('250,000');
        await frame.locator('.comparison-settings > summary').tap();
        await expect(frame.locator('.comparison-settings')).toContainText(zhText.shortPeriod5);
        await frame.getByText(zhText.moreMetrics, { exact: true }).tap();
        await expect(frame.getByText(zhText.positiveRate, { exact: true })).toBeVisible();
        await expect(frame.getByText(zhText.positiveIntervals, { exact: true })).toBeVisible();
        await frame.getByText(zhText.editAgain, { exact: true }).tap();
        await period.tap(); await period.fill('12');
        await page.locator('#finish-desk-input').tap();
        await frame.locator('.demo-save').tap();
        await expect(frame.locator('.demo-run')).toBeVisible();
        await frame.locator('input[type="number"]').filter({ visible: true }).fill('300000');
        await frame.locator('.demo-run').tap();
        await expect(frame.locator('.result-comparison')).toContainText(zhText.previous);
        if (!await frame.locator('.comparison-settings').evaluate(element => element.open)) await frame.locator('.comparison-settings > summary').tap();
        await expect(frame.locator('.comparison-settings')).toContainText(zhText.shortPeriod10);
        await expect(frame.locator('.comparison-settings')).toContainText(zhText.shortPeriod12);
        await expect(frame.locator('.comparison-settings')).toContainText(zhText.differentSettings);
        await frame.locator('.history-list > summary').tap();
        const old = frame.locator('.history-entry').filter({ hasText: zhText.shortPeriod10 });
        await old.locator('button').tap();
        await expect(frame.locator('.result-rating')).toBeVisible();
        if (!await frame.locator('.snapshot-current').evaluate(element => element.open)) await frame.locator('.snapshot-current > summary').tap();
        await expect(frame.locator('.snapshot-current')).toContainText('250,000');
        const downloading = page.waitForEvent('download');
        await frame.getByRole('button', { name: zhText.export, exact: true }).tap();
        const download = await downloading;
        const csv = await readFile(await download.path(), 'utf8');
        expect(csv).toContain('date,equity,strategy,short_window,long_window');
        expect(csv).toContain('simple,10,20,,1,250000');
        expect(csv).toContain(zhText.syntheticPoints);
        await page.screenshot({ path: '/tmp/simtrade-run-snapshots.png' });
    });

    test('simple experiment stays below 400KB of JavaScript until the desktop view is opened', async ({ page }) => {
        const frame = await openWorkspace(page, true, true, false);
        const bytes = await frame.locator('.mobile-experiment').evaluate(() => performance.getEntriesByType('resource').filter(entry => new URL(entry.name).pathname.endsWith('.js')).reduce((total, entry) => total + entry.decodedBodySize, 0));
        expect(bytes).toBeGreaterThan(0);
        expect(bytes).toBeLessThan(400000);
        await page.locator('#change-desk-view').click();
        await expect(frame.locator('.monaco-editor')).toBeVisible();
        const fullBytes = await frame.locator('.app-desktop').evaluate(() => performance.getEntriesByType('resource').filter(entry => new URL(entry.name).pathname.endsWith('.js')).reduce((total, entry) => total + entry.decodedBodySize, 0));
        expect(fullBytes).toBeGreaterThan(bytes + 800000);
    });

    test('loading completion waits for the desktop chunk and keeps recovery available while it is delayed', async ({ page }) => {
        const assets = await readdir('_site/demo/assets');
        const contents = await Promise.all(assets.filter(file => file.endsWith('.js')).map(async file => ({ file, code: await readFile(`_site/demo/assets/${file}`, 'utf8') })));
        const desktop = contents.find(asset => asset.code.includes('app-desktop '));
        expect(desktop).toBeTruthy();
        let release;
        const gate = new Promise(resolve => { release = resolve; });
        await page.clock.install();
        await page.route(`**/demo/assets/${desktop.file}`, async route => { await gate; await route.continue(); });
        try {
            await page.goto('/');
            // Switching views must keep recovery available while the desktop component loads.
            await page.locator('.product-preview').tap();
            await page.locator('#change-desk-view').click();
            const frame = page.frameLocator('#desk-frame');
            await expect(frame.locator('.workspace-loading')).toBeVisible();
            await page.clock.fastForward(21000);
            await expect(page.locator('#retry-desk')).toBeVisible();
            release();
            await expect(frame.locator('.app-desktop')).toBeVisible();
            await expect(page.locator('#retry-desk')).toBeHidden();
        } finally { release(); }
    });

    test('FAQ explains simulation limits and saving through keyboard-accessible disclosure controls', async ({ page }) => {
        await page.goto('/');
        await expect(page.locator('#faq-title')).toHaveText(zhText.faq);
        const question = key => page.locator('#faq details').filter({ has: page.locator(`[data-lang="home.${key}"]`) });
        for (const key of ['faqPythonQuestion', 'faqMarketQuestion', 'faqToolsQuestion', 'faqSaveQuestion', 'faqPTradeQuestion', 'faqPTradeSpeedQuestion']) await expect(question(key)).toHaveCount(1);
        const python = question('faqPythonQuestion');
        const market = question('faqMarketQuestion');
        const save = question('faqSaveQuestion');
        await python.locator('summary').tap();
        await expect(python.locator('p')).toContainText(zhText.noPython);
        await market.locator('summary').tap();
        await expect(market.locator('p')).toContainText(zhText.noUpload);
        await save.locator('summary').focus();
        await page.keyboard.press('Enter');
        await expect(save.locator('p')).toBeVisible();
        await expect(save.locator('p')).toContainText(zhText.exportCSV);
    });
});

test.describe('interaction motion', () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'zh-CN' });
    test('menu animations can be interrupted and Escape restores focus', async ({ page }) => {
        await page.goto('/');
        const toggle = page.locator('#menu-toggle');
        const menu = page.locator('#mobile-menu');
        await toggle.tap();
        await expect(toggle).toHaveAttribute('aria-expanded', 'true');
        await toggle.tap();
        await expect(menu).toHaveJSProperty('inert', true);
        await toggle.tap();
        await expect(toggle).toHaveAttribute('aria-expanded', 'true');
        await expect(menu).toHaveJSProperty('inert', false);
        await expect(menu).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(menu).toBeHidden();
        await expect(toggle).toBeFocused();
        await toggle.tap();
        await expect(menu).toBeVisible();
        await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    });
    test('accordion content expands and contracts without losing keyboard interaction', async ({ page }) => {
        await page.goto('/');
        const details = page.locator('#faq details').first();
        const summary = details.locator('summary');
        const closedHeight = (await details.boundingBox()).height;
        await summary.tap();
        await expect(details.locator('p')).toBeVisible();
        await expect.poll(async () => (await details.boundingBox()).height).toBeGreaterThan(closedHeight + 20);
        await summary.focus();
        await page.keyboard.press('Enter');
        await expect(details).toHaveJSProperty('open', false);
        await expect.poll(async () => Math.abs((await details.boundingBox()).height - closedHeight)).toBeLessThan(1);
    });
});

test.describe('reduced motion', () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'zh-CN', reducedMotion: 'reduce' });
    test('menu, dialog and experiment keep working with no running visual animations', async ({ page }) => {
        await page.goto('/');
        await page.locator('#menu-toggle').tap();
        expect(await page.locator('#mobile-menu').evaluate(element => element.getAnimations().length)).toBe(0);
        await page.keyboard.press('Escape');
        await expect(page.locator('#mobile-menu')).toBeHidden();
        await page.locator('.product-preview').tap();
        const frame = page.frameLocator('#desk-frame');
        await frame.locator('.strategy-continue').tap();
        await frame.getByRole('button', { name: zhText.runStep, exact: true }).tap();
        await frame.locator('.demo-run').tap();
        await expect(frame.locator('.result-comparison')).toBeVisible();
        await frame.getByText(zhText.moreMetrics, { exact: true }).tap();
        expect(await frame.locator('.mobile-experiment').evaluate(element => element.getAnimations({ subtree: true }).filter(animation => animation.playState === 'running').length)).toBe(0);
        expect(await page.locator('#desk-dialog').evaluate(element => element.getAnimations().length)).toBe(0);
        await page.locator('#close-desk').tap();
        await expect(page.locator('#desk-dialog')).toBeHidden();
    });
});
