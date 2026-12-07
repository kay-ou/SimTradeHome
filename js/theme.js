// Resolve the preference before loading CSS to avoid flashing the other theme.
(() => {
    const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
    let preference = 'system';
    try {
        const saved = localStorage.getItem('preferredTheme');
        if (['system', 'light', 'dark'].includes(saved)) preference = saved;
    } catch { /* Follow the system when preference storage is unavailable. */ }

    function applyTheme() {
        const theme = preference === 'system' ? (systemTheme.matches ? 'dark' : 'light') : preference;
        document.documentElement.dataset.theme = theme;
        document.documentElement.dataset.themePreference = preference;
        document.querySelector('meta[name="theme-color"]').content = theme === 'dark' ? '#1a1518' : '#fff8fa';
        document.querySelectorAll('[data-theme-selector]').forEach(selector => { selector.value = preference; });
    }

    applyTheme();
    systemTheme.addEventListener('change', () => { if (preference === 'system') applyTheme(); });
    document.addEventListener('DOMContentLoaded', () => {
        document.querySelectorAll('[data-theme-selector]').forEach(selector => {
            selector.value = preference;
            selector.addEventListener('change', () => {
                preference = selector.value;
                applyTheme();
                try { localStorage.setItem('preferredTheme', preference); } catch { /* Apply the choice for this visit. */ }
            });
        });
    });
})();
