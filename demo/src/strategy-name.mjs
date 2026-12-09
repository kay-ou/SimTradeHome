const kinds = { simple: 'dual', '5mv': 'price', random: 'half' };

export function strategyName(strategy, text) {
    return Object.hasOwn(kinds, strategy) ? text(`strategy.${kinds[strategy]}.title`) : strategy;
}
