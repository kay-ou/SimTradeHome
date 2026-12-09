const events = new Set(['workspace_open', 'workspace_retry', 'workspace_load_failed', 'workspace_view_switch', 'strategy_confirm', 'strategy_save', 'simulation_start', 'simulation_complete', 'result_view', 'download_desktop', 'open_docs']);
const waiting = [];
let enabled = false;
let failed = false;

export function trackEvent(name, data = {}) {
    if (!enabled || failed || !events.has(name)) return;
    if (typeof window.umami?.track !== 'function') { waiting.push({ name, data }); return; }
    try { Promise.resolve(window.umami.track(name, data)).catch(() => {}); } catch { /* Statistics must not interrupt the experiment. */ }
}

export function handleAnalyticsClick(event) {
    const target = event.target.closest?.('[data-analytics-event]');
    if (target) trackEvent(target.dataset.analyticsEvent, { source: target.ownerDocument === document ? 'homepage' : 'experiment', language: document.documentElement.lang });
}

export function initAnalytics() {
    if (enabled || location.hostname !== 'mrko.de5.net' || navigator.webdriver) return;
    enabled = true;
    document.addEventListener('click', handleAnalyticsClick);
    const script = document.createElement('script');
    script.src = 'https://cloud.umami.is/script.js';
    script.async = true;
    script.defer = true;
    script.dataset.websiteId = '38c3401f-b56f-4d08-a206-d88a154b325c';
    script.dataset.domains = 'mrko.de5.net';
    script.onload = () => {
        if (typeof window.umami?.track !== 'function') { failed = true; waiting.length = 0; return; }
        waiting.splice(0).forEach(({ name, data }) => trackEvent(name, data));
    };
    script.onerror = () => { failed = true; waiting.length = 0; };
    document.head.append(script);
}
