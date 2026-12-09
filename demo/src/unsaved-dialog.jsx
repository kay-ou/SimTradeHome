import { useEffect, useRef } from 'react';

export default function UnsavedDialog({ text, dark, viewport, invalid, onSave, onDiscard, onCancel }) {
    const dialog = useRef(null);
    const closing = useRef(false);
    useEffect(() => {
        const node = dialog.current;
        node.showModal(); node.querySelector('[data-cancel-switch]').focus({ preventScroll: true });
        return () => node.getAnimations?.().forEach(animation => animation.cancel());
    }, []);
    const close = action => {
        if (closing.current) return;
        closing.current = true;
        const node = dialog.current;
        if (matchMedia('(prefers-reduced-motion: reduce)').matches || !node.animate) { action(); return; }
        const style = getComputedStyle(node);
        const from = { opacity: style.opacity, scale: style.scale };
        node.getAnimations?.().filter(animation => animation.effect?.target === node && !animation.effect.pseudoElement).forEach(animation => animation.cancel());
        node.inert = true; node.dataset.closing = 'true';
        node.animate([from, { opacity: 0, scale: .985 }], { duration: 160, easing: 'cubic-bezier(.22, 1, .36, 1)', fill: 'forwards' }).finished.then(() => { if (node.isConnected) action(); }).catch(() => {});
    };
    return <dialog ref={dialog} className={`unsaved-dialog ${dark ? 'dark' : ''}`} aria-labelledby="unsaved-title" onCancel={event => { event.preventDefault(); close(onCancel); }} style={viewport ? { width: Math.min(400, viewport.width - 24), left: viewport.left + viewport.width / 2, top: viewport.top + viewport.height / 2 } : undefined}>
        <h2 id="unsaved-title">{text('unsavedTitle')}</h2><p>{text('unsavedHelp')}</p>
        {invalid ? <p className="parameter-errors">{text('unsavedInvalid')}</p> : null}
        <div className="unsaved-actions"><button type="button" disabled={invalid} onClick={() => close(onSave)}>{text('saveAndSwitch')}</button><button type="button" onClick={() => close(onDiscard)}>{text('discardAndSwitch')}</button><button type="button" data-cancel-switch onClick={() => close(onCancel)}>{text('cancelSwitch')}</button></div>
    </dialog>;
}
