import { handleAnalyticsClick, trackEvent } from './analytics.mjs';
import { isSlowConnection } from './network.mjs';

export function initDeskDemo(translate, getLanguage) {
    const dialog = document.getElementById('desk-dialog');
    const frame = document.getElementById('desk-frame');
    const viewport = dialog.querySelector('.desk-viewport');
    const entries = [...document.querySelectorAll('[data-open-desk]')];
    const previews = [...document.querySelectorAll('[data-preview-image]')];
    const language = document.getElementById('desk-language-selector');
    const loading = document.getElementById('desk-loading');
    const mobileHint = dialog.querySelector('.desk-mobile-hint');
    const skipGuide = document.getElementById('skip-desk-guide');
    const restartGuide = document.getElementById('restart-desk-guide');
    const finishInput = document.getElementById('finish-desk-input');
    const changeView = document.getElementById('change-desk-view');
    const retry = document.getElementById('retry-desk');
    let view = matchMedia('(max-width: 900px)').matches || isSlowConnection() ? 'compact' : 'full';
    dialog.dataset.view = view;
    let loadTimer;
    let viewLoaded = false;
    const loadFailed = () => { clearTimeout(loadTimer); loading.hidden = false; loading.textContent = translate('home.deskLoadFailed'); retry.hidden = false; trackEvent('workspace_load_failed', { view, language: getLanguage() }); };
    const watchLoading = () => { clearTimeout(loadTimer); retry.hidden = true; loading.hidden = false; loading.textContent = translate('home.deskLoading'); loadTimer = setTimeout(loadFailed, 20000); };
    let inputFocused = false;
    let inputDocument;
    let inputPosition;
    let caret;
    let caretFrame;
    let pointerStart;
    let panning = false;
    const captureInputPosition = () => { inputPosition = { left: viewport.scrollLeft, top: viewport.scrollTop }; };
    const keepCaretVisible = () => {
        cancelAnimationFrame(caretFrame);
        if (!inputFocused || !caret || panning || !inputPosition) return;
        caretFrame = requestAnimationFrame(() => {
            if (!inputFocused || !caret || panning) return;
            const align = (current, extent, start, size) => {
                if (start < current + 12) return Math.max(0, start - 12);
                if (start + size > current + extent - 12) return Math.max(0, start + size - extent + 12);
                return current;
            };
            inputPosition = { left: align(inputPosition.left, viewport.clientWidth, caret.left, caret.width), top: align(inputPosition.top, viewport.clientHeight, caret.top, caret.height) };
            viewport.scrollTo({ ...inputPosition, behavior: 'instant' });
        });
    };
    let guideState;
    let lastNavigation;
    let interactedStep;
    let pendingTarget;
    let navigationTimer;
    const cancelNavigation = () => {
        clearTimeout(navigationTimer);
        pendingTarget = null;
    };
    const pauseNavigation = state => {
        const current = Number.isInteger(state?.step) ? state : guideState;
        interactedStep = current ? `${view}:${current.session || 0}:${current.step}:${Boolean(current.choosing)}` : undefined;
        cancelNavigation();
        viewport.scrollTo({ left: viewport.scrollLeft, top: viewport.scrollTop, behavior: 'instant' });
    };
    const offset = (current, extent, start, size) => {
        if (size + 24 >= extent) return Math.max(0, start - 12);
        if (start - 12 < current || start + size + 12 > current + extent) return Math.max(0, start - (extent - size) / 2);
        return current;
    };
    const scheduleNavigation = () => {
        clearTimeout(navigationTimer);
        if (inputFocused) return;
        navigationTimer = setTimeout(() => {
            if (!pendingTarget || !dialog.open || inputFocused) return;
            const target = pendingTarget;
            pendingTarget = null;
            lastNavigation = target.key;
            viewport.scrollTo({ left: offset(viewport.scrollLeft, viewport.clientWidth, target.left, target.width), top: offset(viewport.scrollTop, viewport.clientHeight, target.top, target.height), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
        }, 80);
    };
    const editable = element => element?.matches('input, textarea, select, [contenteditable="true"], [role="textbox"]');
    const refreshInputFocus = () => {
        inputFocused = Boolean(inputDocument?.hasFocus() && editable(inputDocument.activeElement));
        renderHint();
        if (!inputFocused) scheduleNavigation();
    };
    viewport.addEventListener('pointerdown', pauseNavigation);
    let loaded = false;
    let ready = false;
    let startAtStrategy = false;
    const configure = (revealGuide = false) => {
        if (revealGuide) { lastNavigation = undefined; interactedStep = undefined; }
        if (ready) {
            frame.contentWindow.postMessage({ type: 'desk-demo-command', command: 'configure', language: getLanguage(), theme: document.documentElement.dataset.theme, view, visible: dialog.open, revealGuide, startAtStrategy, guideViewport: { left: viewport.scrollLeft, top: viewport.scrollTop, width: viewport.clientWidth, height: viewport.clientHeight } }, location.origin);
            startAtStrategy = false;
        }
    };
    viewport.addEventListener('scroll', () => { if (panning) captureInputPosition(); configure(false); }, { passive: true });
    let viewportWidth = 0;
    new ResizeObserver(() => {
        const rotated = viewportWidth > 0 && viewportWidth !== viewport.clientWidth;
        viewportWidth = viewport.clientWidth;
        configure(rotated);
        keepCaretVisible();
    }).observe(viewport);
    const renderHint = () => {
        const key = inputFocused ? 'deskMobileEditing' : view === 'compact' && guideState?.choosing ? 'deskChooseStrategy' : guideState && (guideState.guiding || guideState.step === 3) ? (guideState.running ? 'deskMobileRunning' : [view === 'compact' ? 'deskCompactEdit' : 'deskMobileEdit', view === 'compact' ? 'deskCompactSave' : 'deskMobileSave', 'deskMobileRun', 'deskMobileResult'][guideState.step]) : 'deskExplore';
        const hint = translate(`home.${key}`) || translate('home.deskPan') || 'Swipe to explore the workspace.';
        if (mobileHint.textContent !== hint) {
            mobileHint.textContent = hint;
            if (!matchMedia('(prefers-reduced-motion: reduce)').matches && mobileHint.animate) { mobileHint.getAnimations?.().forEach(animation => animation.cancel()); mobileHint.animate([{ opacity: .45 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' }); }
        }
        finishInput.disabled = !inputFocused;
        skipGuide.disabled = !guideState?.guiding;
        restartGuide.disabled = Boolean(guideState?.running);
    };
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
        changeView.textContent = translate(view === 'compact' ? 'home.deskFullView' : 'home.deskCompactView');
        renderHint();
        configure();
    }
    entries.forEach(entry => entry.addEventListener('click', event => {
        event.preventDefault();
        startAtStrategy = true;
        trackEvent('workspace_open', { view, language: getLanguage() });
        dialog.showModal();
        dialog.focus({ preventScroll: true });
        viewport.scrollTo({ left: 0, top: 0, behavior: 'instant' });
        if (!loaded) {
            const url = new URL(frame.dataset.src, location.href);
            url.searchParams.set('lang', getLanguage());
            url.searchParams.set('theme', document.documentElement.dataset.theme || 'light');
            url.searchParams.set('view', view);
            watchLoading();
            frame.src = url.href;
            loaded = true;
        }
        lastNavigation = undefined;
        interactedStep = undefined;
        configure(true);
        if (!viewLoaded) watchLoading();
    }));
    document.getElementById('close-desk').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => { clearTimeout(loadTimer); inputFocused = false; cancelAnimationFrame(caretFrame); cancelNavigation(); renderHint(); configure(); });
    frame.addEventListener('error', loadFailed);
    retry.addEventListener('click', () => { trackEvent('workspace_retry', { view, language: getLanguage() }); ready = false; viewLoaded = false; watchLoading(); const url = new URL(frame.src); url.searchParams.set('view', view); url.searchParams.set('retry', Date.now()); frame.src = url.href; });
    changeView.addEventListener('click', () => {
        cancelNavigation(); inputDocument?.activeElement?.blur(); inputFocused = false;
        view = view === 'compact' ? 'full' : 'compact'; dialog.dataset.view = view;
        trackEvent('workspace_view_switch', { view, language: getLanguage() });
        viewLoaded = false; watchLoading();
        frame.style.height = ''; lastNavigation = undefined; interactedStep = undefined;
        viewport.scrollTo({ left: 0, top: 0, behavior: 'instant' }); render(); configure(true);
    });
    finishInput.addEventListener('pointerdown', event => event.preventDefault());
    finishInput.addEventListener('click', () => {
        cancelNavigation();
        inputDocument?.activeElement?.blur();
        inputFocused = false;
        renderHint();
        scheduleNavigation();
    });
    skipGuide.addEventListener('click', () => {
        pauseNavigation();
        if (ready) frame.contentWindow.postMessage({ type: 'desk-demo-command', command: 'skip-guide' }, location.origin);
    });
    restartGuide.addEventListener('click', () => {
        cancelNavigation(); lastNavigation = undefined; interactedStep = undefined;
        if (ready) frame.contentWindow.postMessage({ type: 'desk-demo-command', command: 'restart-guide' }, location.origin);
    });
    language.addEventListener('change', () => {
        const siteLanguage = document.getElementById('language-selector');
        siteLanguage.value = language.value;
        siteLanguage.dispatchEvent(new Event('change', { bubbles: true }));
    });
    addEventListener('message', event => {
        if (event.source !== frame.contentWindow || event.origin !== location.origin) return;
        if (event.data?.type === 'desk-demo-analytics' && (event.data.event !== 'result_view' || dialog.open)) trackEvent(event.data.event, { template: ['simple', '5mv', 'random'].includes(event.data.template) ? event.data.template : 'custom', view, language: getLanguage() });
        if (event.data?.type === 'desk-demo-load-error') { ready = false; viewLoaded = false; clearTimeout(loadTimer); loadFailed(); }
        if (event.data?.type === 'desk-demo-view-ready' && event.data.view === view) { viewLoaded = true; clearTimeout(loadTimer); loading.hidden = true; retry.hidden = true; }
        if (event.data?.type === 'desk-demo-ready') {
            ready = true;
            inputDocument = frame.contentDocument;
            inputDocument.addEventListener('click', handleAnalyticsClick);
            inputDocument.addEventListener('focusin', event => {
                if (editable(event.target)) {
                    inputFocused = true;
                    if (!event.target.closest('.python-editor')) caret = event.target.getBoundingClientRect();
                    pauseNavigation(); renderHint(); keepCaretVisible();
                }
            }, true);
            inputDocument.addEventListener('focusout', () => setTimeout(refreshInputFocus, 0), true);
            inputDocument.addEventListener('desk-editor-caret', event => { caret = event.detail; keepCaretVisible(); });
            inputDocument.addEventListener('pointerdown', event => {
                captureInputPosition(); panning = false; pointerStart = { x: event.clientX, y: event.clientY };
                pauseNavigation(event);
            }, true);
            inputDocument.addEventListener('pointermove', event => {
                if (pointerStart && (Math.abs(event.clientX - pointerStart.x) > 8 || Math.abs(event.clientY - pointerStart.y) > 8)) panning = true;
            }, true);
            const endPointer = () => { if (panning) captureInputPosition(); pointerStart = null; panning = false; };
            inputDocument.addEventListener('pointerup', endPointer, true);
            inputDocument.addEventListener('pointercancel', endPointer, true);
            inputDocument.addEventListener('keydown', event => { captureInputPosition(); pauseNavigation(event); }, true);
            render();
        }
        if (event.data?.type === 'desk-demo-height' && view === 'compact' && Number.isFinite(event.data.height)) frame.style.height = `${Math.ceil(event.data.height)}px`;
        if (event.data?.type === 'desk-demo-guide-step' && Number.isInteger(event.data.step) && event.data.step >= 0 && event.data.step <= 3) {
            guideState = event.data;
            if (!guideState.guiding) pauseNavigation();
            renderHint();
        }
        if (event.data?.type === 'desk-demo-guide-target' && event.data.view === view && dialog.open && (frame.clientWidth > viewport.clientWidth || frame.clientHeight > viewport.clientHeight)) {
            const { left, top, width, height } = event.data;
            if (![left, top, width, height].every(Number.isFinite)) return;
            const key = `${view}:${event.data.session || 0}:${event.data.step}:${Boolean(event.data.choosing)}`;
            if (lastNavigation === key || interactedStep === key) return;
            pendingTarget = { key, left, top, width, height };
            scheduleNavigation();
        }
        if (event.data?.type === 'desk-demo-user-input') pauseNavigation(event.data);
        if (event.data?.type === 'desk-demo-close' && dialog.open) dialog.close();
    });
    new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return render;
}
