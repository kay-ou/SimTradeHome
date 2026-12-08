export function initDeskDemo(translate, getLanguage) {
    const dialog = document.getElementById('desk-dialog');
    const frame = document.getElementById('desk-frame');
    const viewport = dialog.querySelector('.desk-viewport');
    const entries = [...document.querySelectorAll('[data-open-desk]')];
    const previews = [...document.querySelectorAll('[data-preview-image]')];
    const language = document.getElementById('desk-language-selector');
    const loading = document.getElementById('desk-loading');
    let loaded = false;
    let ready = false;
    const configure = (revealGuide = true) => {
        if (ready) frame.contentWindow.postMessage({ type: 'desk-demo-command', command: 'configure', language: getLanguage(), theme: document.documentElement.dataset.theme, revealGuide, guideViewport: { left: viewport.scrollLeft, top: viewport.scrollTop, width: viewport.clientWidth, height: viewport.clientHeight } }, location.origin);
    };
    viewport.addEventListener('scroll', () => configure(false), { passive: true });
    new ResizeObserver(() => configure(false)).observe(viewport);
    function render() {
        const source = `img/desk-demo-${document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'}.webp`;
        previews.forEach(preview => {
            if (preview.getAttribute('src') !== source) preview.src = source;
            preview.alt = translate('home.previewAlt') || 'SimTradeDesk strategy editor and backtest results';
        });
        entries.forEach(entry => entry.setAttribute('aria-label', translate('home.deskOpen') || 'Open the interactive workspace'));
        frame.title = translate('home.deskIframeTitle') || 'SimTradeDesk interactive demo';
        language.value = getLanguage();
        language.setAttribute('aria-label', translate('home.language') || 'Language');
        configure();
    }
    entries.forEach(entry => entry.addEventListener('click', event => {
        event.preventDefault();
        dialog.showModal();
        dialog.focus({ preventScroll: true });
        viewport.scrollTo({ left: 0, top: 0, behavior: 'instant' });
        if (!loaded) {
            const url = new URL(frame.dataset.src, location.href);
            url.searchParams.set('lang', getLanguage());
            url.searchParams.set('theme', document.documentElement.dataset.theme || 'light');
            frame.src = url.href;
            loaded = true;
        }
        configure();
    }));
    document.getElementById('close-desk').addEventListener('click', () => dialog.close());
    language.addEventListener('change', () => {
        const siteLanguage = document.getElementById('language-selector');
        siteLanguage.value = language.value;
        siteLanguage.dispatchEvent(new Event('change', { bubbles: true }));
    });
    addEventListener('message', event => {
        if (event.source !== frame.contentWindow || event.origin !== location.origin) return;
        if (event.data?.type === 'desk-demo-ready') { ready = true; loading.hidden = true; render(); }
        if (event.data?.type === 'desk-demo-guide-target' && dialog.open && frame.clientWidth > viewport.clientWidth) {
            const { left, width } = event.data;
            if (!Number.isFinite(left) || !Number.isFinite(width)) return;
            viewport.scrollTo({ left: Math.max(0, left - (viewport.clientWidth - Math.min(width, viewport.clientWidth - 32)) / 2), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
        }
        if (event.data?.type === 'desk-demo-close' && dialog.open) dialog.close();
    });
    new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return render;
}
