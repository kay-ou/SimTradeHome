import { useEffect, useRef } from 'react';

export default function UnsavedDialog({ text, dark, viewport, invalid, onSave, onDiscard, onCancel }) {
    const dialog = useRef(null);
    useEffect(() => { dialog.current.showModal(); dialog.current.querySelector('[data-cancel-switch]').focus({ preventScroll: true }); }, []);
    return <dialog ref={dialog} className={`unsaved-dialog ${dark ? 'dark' : ''}`} aria-labelledby="unsaved-title" onCancel={event => { event.preventDefault(); onCancel(); }} style={viewport ? { width: Math.min(400, viewport.width - 24), left: viewport.left + viewport.width / 2, top: viewport.top + viewport.height / 2 } : undefined}>
        <h2 id="unsaved-title">{text('unsavedTitle')}</h2><p>{text('unsavedHelp')}</p>
        {invalid ? <p className="parameter-errors">{text('unsavedInvalid')}</p> : null}
        <div className="unsaved-actions"><button type="button" disabled={invalid} onClick={onSave}>{text('saveAndSwitch')}</button><button type="button" onClick={onDiscard}>{text('discardAndSwitch')}</button><button type="button" data-cancel-switch onClick={onCancel}>{text('cancelSwitch')}</button></div>
    </dialog>;
}
