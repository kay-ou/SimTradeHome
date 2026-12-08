// An explicit choice wins; otherwise use the first supported browser preference.
export function resolveLanguage(savedLanguage, browserLanguages) {
    const supported = ['en', 'zh', 'de'];
    if (supported.includes(savedLanguage)) return savedLanguage;
    for (const language of browserLanguages) {
        const base = language?.toLowerCase().split(/[-_]/)[0];
        if (supported.includes(base)) return base;
    }
    return 'en';
}
