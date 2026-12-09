import { useEffect, useRef } from 'react';
import * as monaco from 'monaco-editor/esm/vs/editor/editor.api.js';
import 'monaco-editor/esm/vs/basic-languages/python/python.contribution.js';

self.MonacoEnvironment = { getWorker: () => new Worker(new URL('./editor.worker.js', import.meta.url), { type: 'module' }) };

export default function Editor({ value, onChange, onSave, onEditingChange, dark, fontSize, guiding, strategy, guideSession }) {
    const container = useRef(null);
    const instance = useRef(null);
    const revealed = useRef(null);
    const callbacks = useRef({ onChange, onSave, onEditingChange });
    callbacks.current = { onChange, onSave, onEditingChange };
    useEffect(() => {
        const editor = monaco.editor.create(container.current, {
            value, language: 'python', theme: dark ? 'vs-dark' : 'vs-light', fontSize,
            minimap: { enabled: false }, automaticLayout: true, scrollBeyondLastLine: false,
            wordWrap: 'on', scrollbar: { verticalScrollbarSize: 6, horizontalScrollbarSize: 6, useShadows: false }
        });
        instance.current = editor;
        const reportCaret = () => {
            const node = container.current;
            if (!node) return;
            const position = editor.getScrolledVisiblePosition(editor.getPosition());
            const bounds = node.getBoundingClientRect();
            const ratio = bounds.width / node.clientWidth;
            const visible = position && position.top >= 0 && position.top + position.height <= editor.getLayoutInfo().height;
            node.dispatchEvent(new CustomEvent('desk-editor-caret', { bubbles: true, detail: visible ? { left: bounds.left + position.left * ratio, top: bounds.top + position.top * ratio, width: 8 * ratio, height: position.height * ratio } : null }));
        };
        const listener = editor.onDidChangeModelContent(event => { if (!event.isFlush) callbacks.current.onChange(editor.getValue()); });
        const focus = editor.onDidFocusEditorText(() => { callbacks.current.onEditingChange(true); reportCaret(); });
        const blur = editor.onDidBlurEditorText(() => callbacks.current.onEditingChange(false));
        const cursor = editor.onDidChangeCursorPosition(reportCaret);
        const caretScroll = editor.onDidScrollChange(reportCaret);
        const caretLayout = editor.onDidLayoutChange(reportCaret);
        editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => callbacks.current.onSave());
        return () => { listener.dispose(); focus.dispose(); blur.dispose(); cursor.dispose(); caretScroll.dispose(); caretLayout.dispose(); editor.getModel()?.dispose(); editor.dispose(); };
    }, []);
    useEffect(() => { if (instance.current && instance.current.getValue() !== value) instance.current.setValue(value); }, [value]);
    useEffect(() => { monaco.editor.setTheme(dark ? 'vs-dark' : 'vs-light'); }, [dark]);
    useEffect(() => { instance.current?.updateOptions({ fontSize }); }, [fontSize]);
    useEffect(() => {
        if (!guiding || !instance.current) return;
        const lines = value.split('\n').flatMap((text, index) => /^\s*context\.(short_window|long_window|ma_period)\s*=/.test(text) ? [index + 1] : []);
        const decorations = instance.current.createDecorationsCollection(lines.map(line => ({
            range: new monaco.Range(line, 1, line, 1),
            options: { isWholeLine: true, className: 'guide-parameter-line' }
        })));
        const key = `${strategy}:${guideSession}`;
        if (lines.length && revealed.current !== key) {
            revealed.current = key;
            instance.current.revealLineInCenter(lines[0]);
        }
        const notify = () => container.current?.dispatchEvent(new Event('desk-guide-layout', { bubbles: true }));
        const scroll = instance.current.onDidScrollChange(notify);
        const layout = instance.current.onDidLayoutChange(notify);
        notify();
        return () => { decorations.clear(); scroll.dispose(); layout.dispose(); };
    }, [guiding, value, strategy, guideSession]);
    return <div className="python-editor" ref={container} />;
}
