import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';

const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || (!process.env.CI && existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);

export default defineConfig({
    testDir: './tests/ui',
    workers: 1,
    timeout: 30000,
    reporter: 'list',
    outputDir: process.env.PLAYWRIGHT_OUTPUT_DIR || '/tmp/simtrade-home-ui',
    use: {
        baseURL: 'http://127.0.0.1:8782',
        headless: true,
        launchOptions: { executablePath },
        screenshot: 'only-on-failure'
    },
    webServer: {
        command: 'python3 -m http.server 8782 --bind 127.0.0.1 --directory _site',
        url: 'http://127.0.0.1:8782',
        stdout: 'ignore',
        stderr: 'ignore',
        reuseExistingServer: false
    }
});
