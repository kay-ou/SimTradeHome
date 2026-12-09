import zhText from '../fixtures/zh-text.json' with { type: 'json' };
import { test, expect } from '@playwright/test';

const websiteId = '38c3401f-b56f-4d08-a206-d88a154b325c';
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'zh-CN' });

async function productionPage(page, allowStatistics = true) {
    await page.addInitScript(allow => {
        if (allow) Object.defineProperty(navigator, 'webdriver', { get: () => false });
        Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true });
    }, allowStatistics);
    await page.route('https://mrko.de5.net/**', route => {
        const path = new URL(route.request().url()).pathname;
        return route.fulfill({ path: `_site/${path === '/' ? 'index.html' : path.slice(1)}` });
    });
}

test('provided Umami ID loads asynchronously and queues the experiment funnel without private values', async ({ page }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await productionPage(page);
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    await page.route('https://cloud.umami.is/script.js', async route => {
        await gate;
        await route.fulfill({ contentType: 'application/javascript', body: 'window.__events=[]; window.umami={track:(name,data)=>{window.__events.push({name,data});return Promise.resolve();}};' });
    });
    try {
        await page.goto('https://mrko.de5.net/', { waitUntil: 'domcontentloaded' });
        await expect(page.locator('script[data-website-id]')).toHaveAttribute('data-website-id', websiteId);
        await expect(page.locator('script[data-website-id]')).toHaveJSProperty('async', true);
        await page.locator('.product-preview').tap();
        const frame = page.frameLocator('#desk-frame');
        await frame.locator('.strategy-continue').tap();
        release();
        await expect.poll(() => page.evaluate(() => window.__events?.map(event => event.name) || [])).toContain('strategy_confirm');
        await frame.locator('input[name="short_window"]').tap();
        await frame.locator('input[name="short_window"]').fill('10');
        await page.locator('#finish-desk-input').tap();
        await frame.locator('.demo-save').tap();
        await frame.locator('.demo-run').tap();
        await expect(frame.locator('.result-comparison')).toBeVisible();
        await expect.poll(() => page.evaluate(() => window.__events.map(event => event.name))).toEqual(expect.arrayContaining(['workspace_open', 'strategy_confirm', 'strategy_save', 'simulation_start', 'simulation_complete', 'result_view']));
        const download = frame.locator('[data-analytics-event="download_desktop"]');
        await download.evaluate(element => element.addEventListener('click', event => event.preventDefault(), { once: true }));
        await download.tap();
        await expect.poll(() => page.evaluate(() => window.__events.find(event => event.name === 'download_desktop')?.data.source)).toBe('experiment');
        const events = await page.evaluate(() => window.__events);
        expect(events.every(event => Object.keys(event.data).every(key => ['template', 'view', 'language', 'source'].includes(key)))).toBe(true);
        expect(events.filter(event => event.data.template).every(event => ['simple', '5mv', 'random', 'custom'].includes(event.data.template))).toBe(true);
        expect(errors).toEqual([]);
    } finally { release(); }
});

test('automation and local previews do not load the statistics script', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('script[data-website-id]')).toHaveCount(0);
    await productionPage(page, false);
    await page.goto('https://mrko.de5.net/');
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('script[data-website-id]')).toHaveCount(0);
});

test('statistics exceptions do not prevent editing and running the experiment', async ({ page }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await productionPage(page);
    await page.route('https://cloud.umami.is/script.js', route => route.fulfill({ contentType: 'application/javascript', body: 'window.umami={track:()=>{throw new Error("statistics unavailable")}};' }));
    await page.goto('https://mrko.de5.net/');
    await page.locator('.product-preview').tap();
    const frame = page.frameLocator('#desk-frame');
    await frame.locator('.strategy-continue').tap();
    await frame.getByRole('button', { name: zhText.runStep, exact: true }).tap();
    await frame.locator('.demo-run').tap();
    await expect(frame.locator('.result-comparison')).toBeVisible();
    expect(errors).toEqual([]);
});
