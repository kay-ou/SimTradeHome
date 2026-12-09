import { strategyName } from './strategy-name.mjs';

export default function StrategyDescription({ strategy, text }) {
    const kind = strategy === '5mv' ? 'price' : strategy === 'random' ? 'half' : 'dual';
    return <section className="strategy-description" aria-label={text('strategyAbout')}>
        <h3>{strategyName(strategy, text)}</h3>
        <dl>{['rule', 'parameters', 'watch'].map(key => <div key={key}><dt>{text(`strategy.${key}`)}</dt><dd>{text(`strategy.${kind}.${key}`)}</dd></div>)}</dl>
        {kind === 'half' ? <p className="strategy-clarification">{text('strategy.half.note')}</p> : null}
    </section>;
}
