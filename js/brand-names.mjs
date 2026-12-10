// Preserve names and accessible text while styling only the product suffix.
export function styleBrandNames(root) {
    const document = root.ownerDocument;
    const filter = document.defaultView.NodeFilter;
    const walker = document.createTreeWalker(root, filter.SHOW_TEXT, {
        acceptNode(node) {
            const parent = node.parentElement;
            if (!parent || parent.closest('script, style, noscript, textarea, code, select, svg, .product-brand, .brand-suffix')) return filter.FILTER_REJECT;
            if (parent.closest('pre') && !parent.closest('pre.teaching-log')) return filter.FILTER_REJECT;
            return /\bSimTrade[A-Z][A-Za-z]*\b/.test(node.data) ? filter.FILTER_ACCEPT : filter.FILTER_REJECT;
        }
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
        const fragment = document.createDocumentFragment();
        let end = 0;
        for (const match of node.data.matchAll(/\bSimTrade([A-Z][A-Za-z]*)\b/g)) {
            fragment.append(document.createTextNode(node.data.slice(end, match.index)));
            const name = document.createElement('span'); name.className = 'product-brand'; name.append(document.createTextNode('SimTrade'));
            const suffix = document.createElement('span'); suffix.className = 'brand-suffix'; suffix.textContent = match[1]; name.append(suffix);
            fragment.append(name); end = match.index + match[0].length;
        }
        fragment.append(document.createTextNode(node.data.slice(end)));
        node.replaceWith(fragment);
    }
}
