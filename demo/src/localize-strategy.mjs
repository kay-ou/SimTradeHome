import strings from './strategy-strings.json' with { type: 'json' };
import { localizeComments } from './localize-comments.mjs';

const variants = new Map();
Object.entries(strings).forEach(([en, localized]) => {
    const entry = { en, ...localized };
    Object.values(entry).forEach(value => variants.set(value, entry));
});

// Localize recognized sample log messages without changing identifiers or formatting.
export function localizeStrategy(source, language) {
    const code = localizeComments(source, language);
    return code.replace(
        /#[^\n]*|"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\r\n])*"|'(?:\\.|[^'\\\r\n])*'/g,
        (match, offset) => {
            if (match.startsWith('#') || match.startsWith('"""') || match.startsWith("'''")) return match;
            if (!/\blog\.(?:debug|info|warning|error|critical)\(\s*$/.test(code.slice(0, offset))) return match;
            const quote = match[0];
            const value = match.slice(1, -1);
            const entry = variants.get(value.replace(/\\(["'\\])/g, '$1'));
            if (!entry) return match;
            const text = (entry[language] || entry.en).replaceAll('\\', '\\\\').replaceAll(quote, '\\' + quote);
            return quote + text + quote;
        }
    );
}
