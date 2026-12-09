import translations from './comment-translations.json' with { type: 'json' };

const variants = new Map();
Object.entries(translations).forEach(([en, localized]) => {
    const entry = { en, ...localized };
    Object.values(entry).forEach(value => variants.set(value, entry));
});

// Translate known sample comments and docstrings, leaving code and user text intact.
export function localizeComments(source, language) {
    const translate = text => {
        const entry = variants.get(text.trim());
        return entry ? text.replace(text.trim(), entry[language] || entry.en) : text;
    };
    let block;
    return source.split('\n').map(line => {
        if (block) {
            const end = line.indexOf(block.quote);
            const content = end < 0 ? line : line.slice(0, end);
            const translated = block.docstring ? translate(content) : content;
            if (end < 0) return translated;
            block = undefined;
            return translated + line.slice(end);
        }
        const text = line.trim();
        if (text.startsWith('"""') || text.startsWith("'''")) {
            const quote = text.slice(0, 3);
            if (text.indexOf(quote, 3) >= 0) return translate(line);
            block = { quote, docstring: true };
            return line;
        }
        let quote;
        for (let index = 0; index < line.length; index++) {
            const char = line[index];
            if (quote) {
                if (char === '\\') index++;
                else if (char === quote) quote = undefined;
            } else if (char === '#') {
                return line.slice(0, index) + translate(line.slice(index));
            } else if (char === '"' || char === "'") {
                if (line.slice(index, index + 3) === char.repeat(3)) {
                    const end = line.indexOf(char.repeat(3), index + 3);
                    if (end < 0) { block = { quote: char.repeat(3), docstring: false }; break; }
                    index = end + 2;
                } else quote = char;
            }
        }
        return line;
    }).join('\n');
}
