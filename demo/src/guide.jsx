import { useEffect, useState } from 'react';

export default function Guide({ step, text, scale, viewport }) {
    const [bounds, setBounds] = useState(null);
    useEffect(() => {
        const root = document.querySelector('.app-desktop');
        let pending;
        const update = () => {
            pending = undefined;
            const targets = [...root.querySelectorAll(step === 0 ? '.guide-parameter-line' : step === 1 ? '.demo-run' : '.result-panel')];
            let next = null;
            if (targets.length && !targets[0].hidden) {
                const first = targets[0].getBoundingClientRect();
                const last = targets.at(-1).getBoundingClientRect();
                const origin = root.getBoundingClientRect();
                const editor = root.querySelector('.python-editor')?.getBoundingClientRect();
                if (first.width && (step !== 0 || (editor && first.top >= editor.top && last.bottom <= editor.bottom))) {
                    const padding = step === 2 ? -3 : 3;
                    next = { left: (first.left - origin.left) / scale - padding, top: (first.top - origin.top) / scale - padding, width: (step === 0 ? Math.min(first.width / scale, 340) : first.width / scale) + padding * 2, height: (last.bottom - first.top) / scale + padding * 2 };
                    if (step === 2 && viewport) {
                        const right = Math.min(next.left + next.width, (viewport.left + viewport.width) / scale - 3);
                        const bottom = Math.min(next.top + next.height, (viewport.top + viewport.height) / scale - 3);
                        next.left = Math.max(next.left, viewport.left / scale + 3);
                        next.top = Math.max(next.top, viewport.top / scale + 3);
                        next.width = Math.max(0, right - next.left);
                        next.height = Math.max(0, bottom - next.top);
                    }
                }
            }
            setBounds(current => JSON.stringify(current) === JSON.stringify(next) ? current : next);
        };
        const schedule = () => { if (pending === undefined) pending = requestAnimationFrame(update); };
        const observer = new MutationObserver(schedule);
        observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
        root.addEventListener('scroll', schedule, true);
        root.addEventListener('desk-guide-layout', schedule);
        window.addEventListener('resize', schedule);
        schedule();
        return () => { observer.disconnect(); cancelAnimationFrame(pending); root.removeEventListener('scroll', schedule, true); root.removeEventListener('desk-guide-layout', schedule); window.removeEventListener('resize', schedule); };
    }, [step, scale, viewport]);
    return bounds ? <div className={`guide-frame guide-step-${step}`} style={bounds}><span className="guide-copy" role="status">{text}</span></div> : null;
}
