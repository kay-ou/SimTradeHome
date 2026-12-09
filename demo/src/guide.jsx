import { useEffect, useState } from 'react';

export default function Guide({ step, text, scale, viewport }) {
    const [bounds, setBounds] = useState(null);
    useEffect(() => {
        const root = document.querySelector('.app-desktop');
        let pending;
        const update = () => {
            pending = undefined;
            const targets = [...root.querySelectorAll(step === 0 ? '.guide-parameter-line' : step === 1 ? '.demo-save' : step === 2 ? '.demo-run' : '.result-panel')];
            let next = null;
            if (targets.length && !targets[0].hidden) {
                const rectangles = targets.map(target => target.getBoundingClientRect()).sort((a, b) => a.top - b.top);
                const first = rectangles[0];
                const last = rectangles.at(-1);
                const origin = root.getBoundingClientRect();
                const editor = root.querySelector('.python-editor')?.getBoundingClientRect();
                if (first.width && (step !== 0 || (editor && first.top >= editor.top && last.bottom <= editor.bottom))) {
                    const padding = step === 3 ? -3 : 3;
                    const parameterWidth = Math.min(first.width / scale, 280, viewport ? Math.max(0, (viewport.width - 24) / scale - 6) : 280);
                    next = { left: (first.left - origin.left) / scale - padding, top: (first.top - origin.top) / scale - padding, width: (step === 0 ? parameterWidth : first.width / scale) + padding * 2, height: (last.bottom - first.top) / scale + padding * 2 };
                    if (step === 3 && viewport) {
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
    useEffect(() => { if (bounds) document.querySelector('.app-desktop').dispatchEvent(new Event('desk-guide-layout', { bubbles: true })); }, [bounds, text]);
    const copyWidth = Math.min(step === 0 || step === 3 ? 320 : 280, viewport ? Math.max(0, (viewport.width - 24) / scale) : 320);
    return bounds ? <div className={`guide-frame guide-step-${step}`} style={{ ...bounds, '--guide-copy-width': `${copyWidth}px` }}>{step !== 3 ? <span key={step} className="guide-copy" role="status">{text}</span> : null}</div> : null;
}
