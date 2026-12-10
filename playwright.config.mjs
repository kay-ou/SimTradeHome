import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';

const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || (!process.env.CI && existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
const liveURL = process.env.SIMTRADE_LIVE_URL;
if (process.env.npm_lifecycle_event === 'test:live' && !liveURL) throw new Error('Set SIMTRADE_LIVE_URL to the published site URL before running test:live.');

export default defineConfig({
    testDir: './tests/ui',
    testMatch: liveURL ? '**/live-flow.spec.mjs' : ['**/home.spec.mjs', '**/analytics.spec.mjs', '**/manual.spec.mjs'],
    workers: 1,
    timeout: 30000,
    reporter: 'list',
    outputDir: process.env.PLAYWRIGHT_OUTPUT_DIR || '/tmp/simtrade-home-ui',
    use: {
        baseURL: liveURL || 'http://127.0.0.1:8782',
        headless: true,
        launchOptions: { executablePath },
        screenshot: 'only-on-failure'
    },
    webServer: liveURL ? undefined : {
        command: 'python3 -m http.server 8782 --bind 127.0.0.1 --directory _site',
        url: 'http://127.0.0.1:8782',
        stdout: 'ignore',
        stderr: 'ignore',
        reuseExistingServer: false
    }
});
