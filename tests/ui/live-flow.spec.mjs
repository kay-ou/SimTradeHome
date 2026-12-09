import { test, expect } from '@playwright/test';

for (const profile of [
    { name: 'desktop', viewport: { width: 1440, height: 1000 } },
    { name: 'Android Edge touch', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 EdgA/131.0.0.0' }
]) {
    const { name, ...options } = profile;
    test.describe(name, () => {
        test.use({ ...options, locale: 'zh-CN' });
        test('published homepage opens, edits, saves and runs', async ({ page }) => {
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
            const response = await page.goto('./');
            expect(response.ok()).toBe(true);
            await expect(page).toHaveTitle(/SimTrade/);
            await expect(page.locator('h1')).toBeVisible();
            if (options.hasTouch) await page.locator('.product-preview').tap();
            else await page.locator('.product-preview').click();
            const frame = page.frameLocator('#desk-frame');
            if (options.hasTouch) {
                await expect(frame.locator('.mobile-experiment')).toBeVisible();
                await frame.locator('.strategy-continue').click();
                const input = frame.locator('input[name="short_window"]');
                await input.tap();
                await input.fill('10');
            } else {
                await expect(frame.locator('.guide-step-0')).toBeVisible();
                const line = frame.locator('.view-line').filter({ hasText: 'context.short_window' });
                await line.getByText('5', { exact: true }).click();
                await page.keyboard.press('Home');
                await page.keyboard.press('Shift+End');
                await page.keyboard.insertText('context.short_window = 10');
            }
            await page.locator('#finish-desk-input').click();
            await frame.locator('.demo-save').click();
            await frame.locator('.demo-run').click();
            await expect(frame.locator('.result-comparison')).toBeVisible();
            await expect(frame.locator('.result-next')).toBeVisible();
            expect(errors).toEqual([]);
        });
    });
}
