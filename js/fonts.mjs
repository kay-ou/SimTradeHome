export function initDeferredFonts() {
    if (!document.fonts) return;
    const load = async () => {
        try {
            const faces = await Promise.all([400, 500].map(weight => document.fonts.load(`${weight} 16px "HarmonyOS Sans SC"`)));
            if (faces.every(loaded => loaded.length)) document.documentElement.classList.add('fonts-ready');
        } catch { /* Keep the system font when the optional download fails. */ }
    };
    const schedule = () => {
        const defer = () => {
            if ('requestIdleCallback' in window) window.requestIdleCallback(load, { timeout: 2000 });
            else setTimeout(load, 0);
        };
        if (window.PerformanceObserver?.supportedEntryTypes.includes('paint')) {
            const observer = new PerformanceObserver(list => {
                if (list.getEntries().some(entry => entry.name === 'first-contentful-paint')) {
                    observer.disconnect();
                    defer();
                }
            });
            observer.observe({ type: 'paint', buffered: true });
        } else requestAnimationFrame(() => requestAnimationFrame(defer));
    };
    if (document.readyState === 'complete') schedule();
    else window.addEventListener('load', schedule, { once: true });
}
